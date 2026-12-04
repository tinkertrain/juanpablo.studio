import { describe, it, expect } from 'vitest';
import { framePieces, pocketSize, stickInset, stickLengths } from './geometry';

describe('geometry', () => {
  it('computes piece, pocket, inset and stick sizes', () => {
    const sq = framePieces({ w: 300, h: 300 }, 6, 40);
    expect(sq.w).toEqual({ role: 'w', outer: 368, inner: 288 });
    expect(pocketSize({ w: 300, h: 300 }, 1)).toEqual({ w: 302, h: 302 });
    expect(stickInset(6, 1)).toBe(7);
    expect(stickLengths({ w: 300, h: 300 }, 1, 10)).toEqual({ side: 322, topBottom: 302 });
  });
});
