import { describe, it, expect } from 'vitest';
import { computePlan } from './plan';
import { DEFAULTS } from './inputs';

describe('computePlan', () => {
  it('plans a panel frame', () => {
    const r = computePlan(DEFAULTS);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.plan.stocks).toHaveLength(2);
      expect(r.plan.diagonal).toBeCloseTo(520.43, 1);
      expect(r.plan.mat).toBeNull();
      expect(r.plan.sticks?.bins).toHaveLength(2);
      expect(r.plan.messages.some((m) => m.text.startsWith('Add about 5 mm'))).toBe(true);
    }
  });

  it('closes on the mat outer size in mat mode', () => {
    const m = computePlan({ ...DEFAULTS, mode: 'mat', artW: 300, artH: 400 });
    expect(m.ok).toBe(true);
    if (m.ok) expect(m.plan.closes).toEqual({ w: 422, h: 532 });
    const manual = computePlan({
      ...DEFAULTS,
      mode: 'mat',
      borderMode: 'manual',
      borderTop: 50,
      borderSide: 50,
      borderBottom: 60,
    });
    expect(manual.ok).toBe(true);
    if (manual.ok) expect(manual.plan.closes).toEqual({ w: 392, h: 402 });
  });

  it('plans a passepartout without glass and never mentions it', () => {
    const r = computePlan({ ...DEFAULTS, mode: 'mat', glass: false });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.plan.stack.total).toBeCloseTo(7.8, 5);
      expect(r.plan.messages.map((m) => m.text).join(' ')).not.toMatch(/glass/i);
    }
    expect(computePlan({ ...DEFAULTS, mode: 'mat', glass: false, glassT: 200 }).ok).toBe(true);
  });

  it('returns errors', () => {
    const big = computePlan({ ...DEFAULTS, artW: 1000 });
    expect(big.ok).toBe(false);
    expect(computePlan({ ...DEFAULTS, mode: 'mat', artW: 60, matOverlap: 30 }).ok).toBe(false);
  });

  it('skips sticks for moulding', () => {
    const mo = computePlan({ ...DEFAULTS, profile: 'moulding' });
    expect(mo.ok && mo.plan.sticks).toBeNull();
  });

  it('leaves play in the moulding rebate', () => {
    const mo = computePlan({ ...DEFAULTS, profile: 'moulding' });
    expect(mo.ok).toBe(true);
    if (mo.ok) {
      expect(mo.plan.pieces.w).toMatchObject({ inner: 290, outer: 370 });
      expect(mo.plan.pieces.w.inner + 2 * DEFAULTS.lip).toBe(mo.plan.pocket.w);
      expect(mo.plan.cover).toBe(5);
    }
  });

  it('keeps the pocket, pieces and sticks consistent for both profiles', () => {
    const over = { artW: 400, artH: 300 };
    const slat = computePlan({ ...DEFAULTS, ...over });
    const mo = computePlan({ ...DEFAULTS, ...over, profile: 'moulding' });
    if (!slat.ok || !mo.ok) throw new Error('expected plans');
    const inset = slat.plan.sticks!.inset;
    expect(slat.plan.pieces.w.inner + 2 * inset).toBe(slat.plan.pocket.w);
    expect(slat.plan.pieces.h.inner + 2 * inset).toBe(slat.plan.pocket.h);
    expect(mo.plan.pieces.w.inner + 2 * DEFAULTS.lip).toBe(mo.plan.pocket.w);
    expect(mo.plan.pieces.h.inner + 2 * DEFAULTS.lip).toBe(mo.plan.pocket.h);
  });

  it('subtracts the moulding play from the largest side and the visible borders', () => {
    const big = computePlan({ ...DEFAULTS, profile: 'moulding', artW: 1000 });
    expect(!big.ok && big.errors[0].text).toContain('about 92.5 cm');
    const mat = computePlan({ ...DEFAULTS, profile: 'moulding', mode: 'mat', artW: 300, artH: 400 });
    expect(mat.ok && mat.plan.mat?.visible).toEqual({ top: 60, side: 60, bottom: 70 });
  });

  it('errors when the frame hides the whole opening', () => {
    const r = computePlan({ ...DEFAULTS, artW: 50, artH: 50, faceW: 100, lip: 30, stickW: 5 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatchObject({ level: 'error', field: 'lip' });
  });

  it('ignores out-of-range values in fields the current setup does not use', () => {
    expect(computePlan({ ...DEFAULTS, profile: 'moulding', stickW: 150 }).ok).toBe(true);
    expect(computePlan({ ...DEFAULTS, mode: 'panel', glassT: 200 }).ok).toBe(true);
    expect(computePlan({ ...DEFAULTS, mode: 'mat', panelT: 200, fillerT: 200 }).ok).toBe(true);
    expect(computePlan({ ...DEFAULTS, rebateD: 200 }).ok).toBe(true);
    expect(computePlan({ ...DEFAULTS, mode: 'mat', borderTop: 9000 }).ok).toBe(true);
  });

  it('still rejects those values where they apply', () => {
    const field = (over: Partial<typeof DEFAULTS>) => {
      const r = computePlan({ ...DEFAULTS, ...over });
      return r.ok ? null : r.errors[0].field;
    };
    expect(field({ stickW: 150 })).toBe('stickW');
    expect(field({ mode: 'mat', glassT: 200 })).toBe('glassT');
    expect(field({ panelT: 200 })).toBe('panelT');
    expect(field({ profile: 'moulding', rebateD: 200 })).toBe('rebateD');
    expect(field({ mode: 'mat', borderMode: 'manual', borderTop: 9000 })).toBe('borderTop');
  });

  it('snaps to the same standard size whichever unit is shown', () => {
    const at = (unit: 'cm' | 'in') => {
      const r = computePlan({ ...DEFAULTS, mode: 'mat', snap: true, unit });
      if (!r.ok) throw new Error('expected a plan');
      return { closes: r.plan.closes, w: r.plan.pieces.w.outer, h: r.plan.pieces.h.outer };
    };
    expect(at('in')).toEqual(at('cm'));
    const inches = computePlan({ ...DEFAULTS, mode: 'mat', snap: true, standardSizes: 'imperial' });
    expect(inches.ok && inches.plan.mat?.standard).toEqual([18 * 25.4, 24 * 25.4]);
  });
});
