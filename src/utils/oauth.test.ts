import { describe, expect, it } from 'vitest';
import { renderOAuthResult } from './oauth';

describe('renderOAuthResult', () => {
  const origin = 'https://juanpablo.studio';

  it('only answers and posts to the given origin', () => {
    const html = renderOAuthResult(origin, 'success', { token: 't' });
    expect(html).toContain('if (event.origin !== origin) return;');
    expect(html).toContain(`const origin = "${origin}";`);
    expect(html).not.toContain("'*'");
  });

  it('cannot be broken out of the script tag by the payload', () => {
    const html = renderOAuthResult(origin, 'error', { message: '</script><script>alert(1)' });
    expect(html.match(/<\/script>/g)).toHaveLength(1);
  });
});
