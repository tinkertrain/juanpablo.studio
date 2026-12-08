import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { OAUTH_STATE_COOKIE, renderOAuthResult } from '../../utils/oauth';

export const prerender = false;

const htmlHeaders = { 'content-type': 'text/html;charset=UTF-8' };

// GitHub redirects here with a `code` after the user authorizes. We exchange
// it for an access token (using the client secret, server-side only) and pass
// the token back to the CMS.
export const GET: APIRoute = async ({ request, cookies }) => {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const expected = cookies.get(OAUTH_STATE_COOKIE)?.value;
  cookies.delete(OAUTH_STATE_COOKIE, { path: '/api' });

  const respond = (status: 'success' | 'error', content: unknown, httpStatus: number) =>
    new Response(renderOAuthResult(url.origin, status, content), {
      status: httpStatus,
      headers: htmlHeaders,
    });

  if (!code || !state || state !== expected) {
    return respond('error', { message: 'Login expired or was not started here. Try again.' }, 400);
  }

  try {
    const response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'decap-cms-github-oauth',
        accept: 'application/json',
      },
      body: JSON.stringify({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
      }),
    });

    const result = (await response.json()) as {
      access_token?: string;
      error?: string;
    };

    if (result.error || !result.access_token) {
      return respond('error', result, 401);
    }

    return respond('success', { token: result.access_token, provider: 'github' }, 200);
  } catch (error) {
    return respond('error', { message: (error as Error).message }, 500);
  }
};
