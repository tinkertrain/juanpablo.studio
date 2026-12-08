import { describe, it, expect } from 'vitest';
import { TOOLS, toolUrl, isToolsPath } from './tools';

describe('tools config', () => {
  it('lists the tools in order', () => {
    expect(TOOLS.map((t) => t.slug)).toEqual(['frame', 'mitre-sanding-jig']);
  });

  it('builds tool URLs', () => {
    expect(toolUrl(TOOLS[0])).toBe('/tools/frame/');
  });

  it('recognises the tools index and its pages', () => {
    expect(isToolsPath('/tools')).toBe(true);
    expect(isToolsPath('/tools/')).toBe(true);
    expect(isToolsPath('/tools/frame')).toBe(true);
    expect(isToolsPath('/toolshed')).toBe(false);
    expect(isToolsPath('/')).toBe(false);
  });
});
