import { describe, it, expect } from 'vitest';
import { coverage, framePieces, pocketSize, stickInset, stickLengths } from './geometry';

describe('geometry', () => {
  it('computes piece, pocket, inset and stick sizes', () => {
    const sq = framePieces({ w: 300, h: 300 }, 6, 40, 1, 'slat');
    expect(sq.w).toEqual({ role: 'w', outer: 368, inner: 288 });
    expect(pocketSize({ w: 300, h: 300 }, 1)).toEqual({ w: 302, h: 302 });
    expect(stickInset(6, 1)).toBe(7);
    expect(stickLengths({ w: 300, h: 300 }, 1, 10)).toEqual({ side: 322, topBottom: 302 });
  });

  it('opens a moulding rebate to the pocket size', () => {
    const pocket = pocketSize({ w: 300, h: 300 }, 1);
    const mo = framePieces({ w: 300, h: 300 }, 6, 40, 1, 'moulding');
    expect(mo.w).toEqual({ role: 'w', outer: 370, inner: 290 });
    expect(mo.w.inner + 2 * 6).toBe(pocket.w);
    expect(coverage(6, 1, 'moulding')).toBe(5);
    expect(coverage(6, 1, 'slat')).toBe(6);
  });

  it('keeps width and height apart on a rectangle', () => {
    const s = { w: 400, h: 300 };
    expect(framePieces(s, 6, 40, 1, 'slat')).toEqual({
      w: { role: 'w', outer: 468, inner: 388 },
      h: { role: 'h', outer: 368, inner: 288 },
    });
    expect(pocketSize(s, 1)).toEqual({ w: 402, h: 302 });
    expect(stickLengths(s, 1, 10)).toEqual({ side: 322, topBottom: 402 });
  });
});
