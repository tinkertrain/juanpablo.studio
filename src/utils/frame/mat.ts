import type { Size } from './geometry';
import type { Unit } from './units';

export const BORDER_FACTOR = 0.22;
export const BOTTOM_FACTOR = 1.15;
export const MIN_BORDER = 40;
export const BORDER_STEP = 5;

const IN = 25.4;

/** Standard outer sizes in mm, short side first. */
export const STANDARD_SIZES: Record<Unit, Array<[number, number]>> = {
  cm: [
    [130, 180],
    [180, 240],
    [200, 250],
    [240, 300],
    [300, 400],
    [400, 500],
    [500, 600],
    [500, 700],
    [600, 800],
    [700, 1000],
  ],
  in: (
    [
      [5, 7],
      [8, 10],
      [11, 14],
      [16, 20],
      [18, 24],
      [24, 36],
    ] as Array<[number, number]>
  ).map(([a, b]): [number, number] => [a * IN, b * IN]),
};

export interface Borders {
  top: number;
  side: number;
  bottom: number;
}

const roundStep = (x: number) => Math.round(x / BORDER_STEP) * BORDER_STEP;

/** Mat window: the art minus the overlap on each side. */
export function matWindow(art: Size, overlap: number): Size {
  return { w: art.w - 2 * overlap, h: art.h - 2 * overlap };
}

export function suggestBorders(window: Size, bottomWeight: boolean): Borders {
  const base = Math.max(MIN_BORDER, roundStep(BORDER_FACTOR * Math.min(window.w, window.h)));
  const bottom = bottomWeight ? roundStep(base * BOTTOM_FACTOR) : base;
  return { top: base, side: base, bottom };
}

export function matOuter(window: Size, b: Borders): Size {
  return { w: window.w + 2 * b.side, h: window.h + b.top + b.bottom };
}

/** Grows the outer size to the smallest standard size that fits, same orientation. */
export function snapToStandard(
  window: Size,
  b: Borders,
  unit: Unit,
): { borders: Borders; outer: Size; standard: [number, number] | null } {
  const outer = matOuter(window, b);
  const portrait = outer.w <= outer.h;
  let best: [number, number] | null = null;
  for (const [short, long] of STANDARD_SIZES[unit]) {
    const fit: Size = portrait ? { w: short, h: long } : { w: long, h: short };
    if (fit.w < outer.w || fit.h < outer.h) continue;
    if (!best || short * long < best[0] * best[1]) best = [short, long];
  }
  if (!best) return { borders: b, outer, standard: null };
  const snapped: Size = portrait ? { w: best[0], h: best[1] } : { w: best[1], h: best[0] };
  const dw = (snapped.w - outer.w) / 2;
  const dh = (snapped.h - outer.h) / 2;
  return {
    borders: { top: b.top + dh, side: b.side + dw, bottom: b.bottom + dh },
    outer: snapped,
    standard: best,
  };
}

/** Borders that show once the frame lip covers part of each. May be zero or negative. */
export function visibleBorders(b: Borders, lip: number): Borders {
  return { top: b.top - lip, side: b.side - lip, bottom: b.bottom - lip };
}
