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

  it('returns errors', () => {
    const big = computePlan({ ...DEFAULTS, artW: 1000 });
    expect(big.ok).toBe(false);
    expect(computePlan({ ...DEFAULTS, mode: 'mat', artW: 60, matOverlap: 30 }).ok).toBe(false);
  });

  it('skips sticks for moulding', () => {
    const mo = computePlan({ ...DEFAULTS, profile: 'moulding' });
    expect(mo.ok && mo.plan.sticks).toBeNull();
  });
});
