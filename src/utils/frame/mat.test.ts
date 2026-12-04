import { describe, it, expect } from 'vitest';
import { matWindow, suggestBorders, matOuter, snapToStandard, visibleBorders } from './mat';

describe('mat', () => {
  it('suggests borders and outer size', () => {
    const win = matWindow({ w: 300, h: 400 }, 4);
    expect(win).toEqual({ w: 292, h: 392 });
    expect(suggestBorders(win, true)).toEqual({ top: 65, side: 65, bottom: 75 });
    expect(suggestBorders(win, false)).toEqual({ top: 65, side: 65, bottom: 65 });
    expect(suggestBorders(matWindow({ w: 100, h: 150 }, 4), true)).toEqual({
      top: 40,
      side: 40,
      bottom: 45,
    });
    expect(matOuter(win, { top: 65, side: 65, bottom: 75 })).toEqual({ w: 422, h: 532 });
  });

  it('snaps to the smallest fitting standard size', () => {
    const win = matWindow({ w: 300, h: 400 }, 4);
    const s = snapToStandard(win, { top: 65, side: 65, bottom: 75 }, 'metric');
    expect(s.standard).toEqual([500, 600]);
    expect(s.outer).toEqual({ w: 500, h: 600 });
    expect(s.borders).toEqual({ top: 99, side: 104, bottom: 109 });
  });

  it('keeps landscape orientation and reports no fit', () => {
    const land = snapToStandard({ w: 392, h: 292 }, { top: 65, side: 65, bottom: 75 }, 'metric');
    expect(land.outer).toEqual({ w: 600, h: 500 });
    expect(
      snapToStandard({ w: 800, h: 1100 }, { top: 65, side: 65, bottom: 75 }, 'metric').standard,
    ).toBeNull();
  });

  it('snaps an exact fit despite float rounding', () => {
    const IN = 25.4;
    const s = snapToStandard({ w: 7 * IN, h: 10 * IN }, { top: 2 * IN, side: 2 * IN, bottom: 2 * IN }, 'imperial');
    expect(s.standard?.[0]).toBeCloseTo(279.4);
    expect(s.standard?.[1]).toBeCloseTo(355.6);
  });

  it('subtracts the cover from visible borders', () => {
    expect(visibleBorders({ top: 65, side: 65, bottom: 75 }, 6)).toEqual({
      top: 59,
      side: 59,
      bottom: 69,
    });
  });
});
