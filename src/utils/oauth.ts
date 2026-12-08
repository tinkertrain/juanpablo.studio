export const OAUTH_STATE_COOKIE = 'decap_oauth_state';

/**
 * The page that hands the OAuth result back to the Decap window that opened
 * the popup, using the postMessage handshake Decap expects. It only ever
 * talks to `origin`, so a page elsewhere that opens the popup gets nothing.
 */
export function renderOAuthResult(
  origin: string,
  status: 'success' | 'error',
  content: unknown,
): string {
  const message = `authorization:github:${status}:${JSON.stringify(content)}`;
  // Inlined into a <script>, so `<` must not be able to close the tag.
  const js = (value: string) => JSON.stringify(value).replace(/</g, '\\u003c');

  return `<!doctype html>
<html>
  <body>
    <script>
      const origin = ${js(origin)};
      const receiveMessage = (event) => {
        if (event.origin !== origin) return;
        window.opener.postMessage(${js(message)}, origin);
        window.removeEventListener('message', receiveMessage);
      };
      window.addEventListener('message', receiveMessage);
      window.opener.postMessage('authorizing:github', origin);
    </script>
  </body>
</html>`;
}
