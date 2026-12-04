import { describe, it, expect } from 'vitest';
import { framePieces } from './geometry';
import { fitsOnStock, packFrame, packSticks } from './packing';

const flat = { profile: 'slat', stock: 1000, face: 40, kerf: 1.5, safety: 5 } as const;
const mould = { ...flat, profile: 'moulding' } as const;
const sq = framePieces({ w: 300, h: 300 }, 6, 40, 1, 'slat');
const mo = framePieces({ w: 300, h: 300 }, 6, 40, 1, 'moulding');

describe('packFrame', () => {
  it('shares mitres on flat slats', () => {
    const a = packFrame(sq.w, sq.h, flat);
    expect(a).toHaveLength(2);
    expect(a[0].pieces.map((p) => p.letter)).toEqual(['A', 'B']);
    expect(a[0].pieces[1].start).toBeCloseTo(329.5);
    expect(a[0].leftover).toBeCloseTo(341);
    expect(a[0].pieces.map((p) => p.longEdge)).toEqual(['front', 'back']);
  });

  it('groups equal sides for rectangles', () => {
    const rect = framePieces({ w: 400, h: 300 }, 6, 40, 1, 'slat');
    const b = packFrame(rect.w, rect.h, flat);
    expect(b.map((s) => s.pieces.map((p) => p.role))).toEqual([['w', 'w'], ['h', 'h']]);
    expect(b.map((s) => s.leftover)).toEqual([141, 341].map((x) => expect.closeTo(x)));
  });

  it('does not share mitres on moulding', () => {
    const c = packFrame(mo.w, mo.h, mould);
    expect(c).toHaveLength(2);
    expect(c[0].pieces[1].start).toBeCloseTo(371.5);
    expect(c[0].leftover).toBeCloseTo(257);
    expect(c.flatMap((s) => s.pieces.map((p) => [p.longEdge, p.startSlot, p.endSlot]))).toEqual(
      Array(4).fill(['back', 2, 1]),
    );
  });

  it('chains slots across shared cuts and numbers letters across stocks', () => {
    const a = packFrame(sq.w, sq.h, flat);
    expect(a[0].pieces.map((p) => [p.startSlot, p.endSlot])).toEqual([[1, 2], [2, 1]]);
    expect(a[1].pieces[0].letter).toBe('C');
    expect(a[1].pieces[0].startSlot).toBe(1);
  });
});

describe('fitsOnStock', () => {
  it('uses stock minus safety as the limit', () => {
    expect(fitsOnStock({ role: 'w', outer: 995, inner: 915 }, flat)).toBe(true);
    expect(fitsOnStock({ role: 'w', outer: 996, inner: 916 }, flat)).toBe(false);
  });
});

describe('packSticks', () => {
  it('packs longest first with a kerf between sticks', () => {
    expect(packSticks([322, 322, 302, 302], 1000, 1.5, 5)).toEqual([[322, 322, 302], [302]]);
  });
});
