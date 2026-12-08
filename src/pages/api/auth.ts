import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { OAUTH_STATE_COOKIE } from '../../utils/oauth';

// Server-rendered so it can read secrets and redirect at request time.
export const prerender = false;

// Kicks off the GitHub OAuth flow for Decap CMS. Decap opens this endpoint
// (base_url + auth_endpoint in config.yml); we bounce the user to GitHub's
// authorize screen, which will call /api/callback when they approve.
export const GET: APIRoute = ({ request, cookies, redirect }) => {
  const { origin } = new URL(request.url);
  const state = crypto.randomUUID();

  cookies.set(OAUTH_STATE_COOKIE, state, {
    path: '/api',
    httpOnly: true,
    secure: origin.startsWith('https:'),
    sameSite: 'lax',
    maxAge: 600,
  });

  const authorize = new URL('https://github.com/login/oauth/authorize');
  authorize.searchParams.set('client_id', env.GITHUB_CLIENT_ID);
  authorize.searchParams.set('redirect_uri', `${origin}/api/callback`);
  // The content repo is public. If it ever goes private, Decap needs `repo`,
  // which grants access to every private repo the account can see.
  authorize.searchParams.set('scope', 'public_repo,read:user');
  authorize.searchParams.set('state', state);

  return redirect(authorize.href, 302);
};
