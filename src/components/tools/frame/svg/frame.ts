import type { FramePlan } from '../../../../utils/frame/plan';
import type { Piece } from '../../../../utils/frame/geometry';
import { formatLength } from '../../../../utils/frame/units';
import { circle, d, faceDepth, line, path, poly, rect, svg, text, textWidth } from './util';

export interface FrameGeom {
  sc: number;
  ow: number;
  oh: number;
  x0: number;
  y0: number;
  f: number;
}

/** Scale and position of the whole frame so its longer side is maxSide px. */
export function frameGeom(plan: FramePlan, vw: number, maxSide: number, top: number, shift = 0): FrameGeom {
  const { w, h } = plan.pieces;
  const sc = maxSide / Math.max(w.outer, h.outer);
  const ow = w.outer * sc;
  const oh = h.outer * sc;
  return { sc, ow, oh, x0: (vw - ow) / 2 - shift, y0: top, f: plan.inputs.faceW * sc };
}

/** The four mitred pieces of the frame. */
export function framePolys(g: FrameGeom): string {
  const { x0, y0, f } = g;
  const x1 = x0 + g.ow;
  const y1 = y0 + g.oh;
  return [
    poly('wood', [[x0, y0], [x1, y0], [x1 - f, y0 + f], [x0 + f, y0 + f]]),
    poly('wood', [[x1, y0], [x1, y1], [x1 - f, y1 - f], [x1 - f, y0 + f]]),
    poly('wood', [[x0, y1], [x1, y1], [x1 - f, y1 - f], [x0 + f, y1 - f]]),
    poly('wood', [[x0, y0], [x0 + f, y0 + f], [x0 + f, y1 - f], [x0, y1]]),
  ].join('');
}

export const noun = (plan: FramePlan) => (plan.inputs.mode === 'mat' ? 'passepartout' : 'painting');

const isSquare = (plan: FramePlan) => Math.abs(plan.closes.w - plan.closes.h) < 0.5;

/** The frame from the front, with the opening, the art outline and the outer sizes. */
export function frontSVG(plan: FramePlan): string {
  const { unit } = plan.inputs;
  const fl = (mm: number) => formatLength(mm, unit);
  const square = isSquare(plan);
  const vw = 480;
  const g = frameGeom(plan, vw, 300, 40, square ? 0 : 40);
  const cx = g.x0 + g.ow / 2;
  const cy = g.y0 + g.oh / 2;
  const by = g.y0 + g.oh;
  const o: string[] = [text('tm', vw / 2, 26, 'front view', 'middle')];

  o.push(rect('panelf', g.x0 + g.f, g.y0 + g.f, g.ow - 2 * g.f, g.oh - 2 * g.f));
  o.push(framePolys(g));
  const pw = plan.closes.w * g.sc;
  const ph = plan.closes.h * g.sc;
  o.push(rect('dash', cx - pw / 2, cy - ph / 2, pw, ph));
  o.push(path('dim', d`M${g.x0 + g.f} ${cy} H${g.x0 + g.ow - g.f}`));
  const opening = `${fl(plan.pieces.w.inner)} opening`;
  const art = `${noun(plan)} ${fl(plan.closes.w)} × ${fl(plan.closes.h)} (dashed)`;
  const innerW = g.ow - 2 * g.f - 12;
  const roomy = g.oh - 2 * g.f >= 64;
  const below: Array<['t' | 'tm', string]> = [];
  if (roomy && textWidth(opening, 't') <= innerW) o.push(text('t', cx, cy - 8, opening, 'middle', vw));
  else below.push(['t', opening]);
  if (roomy && textWidth(art, 'tm') <= innerW) o.push(text('tm', cx, cy + 20, art, 'middle', vw));
  else below.push(['tm', art]);
  o.push(path('dim', d`M${g.x0} ${by + 10} V${by + 26} M${g.x0 + g.ow} ${by + 10} V${by + 26} M${g.x0} ${by + 20} H${g.x0 + g.ow}`));
  o.push(text('t', cx, by + 42, `${fl(plan.pieces.w.outer)} outside`, 'middle', vw));
  below.forEach(([cls, label], k) => o.push(text(cls, cx, by + 64 + 20 * k, label, 'middle', vw)));
  if (!square) {
    const rx = g.x0 + g.ow;
    o.push(path('dim', d`M${rx + 8} ${g.y0} H${rx + 22} M${rx + 8} ${by} H${rx + 22} M${rx + 16} ${g.y0} V${by}`));
    o.push(text('t', rx + 26, cy + 5, fl(plan.pieces.h.outer), 'start', vw));
  }
  return svg(vw, by + 60 + 20 * below.length, `Front view of the frame with the ${noun(plan)} behind it`, o);
}

/** One frame piece with its inner and outer edge lengths. */
export function pieceSVG(piece: Piece, plan: FramePlan, name: string): string {
  const { faceW: F, unit } = plan.inputs;
  const fl = (mm: number) => formatLength(mm, unit);
  const W = 640;
  const maxL = Math.max(plan.pieces.w.outer, plan.pieces.h.outer);
  const sc = Math.min(1.4, 500 / maxL);
  const L = piece.outer * sc;
  const x0 = W / 2 - L / 2;
  const x1 = x0 + L;
  const f = faceDepth(F, sc, L);
  const T = 46;
  const B = T + f;
  const o: string[] = [];

  o.push(poly('wood', [[x0 + f, T], [x1 - f, T], [x1, B], [x0, B]]));
  o.push(path('dim', d`M${x0 + f} ${T - 6} V${T - 22} M${x1 - f} ${T - 6} V${T - 22} M${x0 + f} ${T - 16} H${x1 - f}`));
  o.push(text('t', W / 2, T - 24, `${fl(piece.inner)} inner edge (faces the ${noun(plan)})`, 'middle', W));
  o.push(path('dim', d`M${x0} ${B + 8} V${B + 26} M${x1} ${B + 8} V${B + 26} M${x0} ${B + 20} H${x1}`));
  o.push(text('t', W / 2, B + 42, `${fl(piece.outer)} outer edge, long point to long point`, 'middle', W));
  o.push(text('tb', W / 2, T + f / 2 + 6, name, 'middle', W));
  return svg(W, B + 56, `${name} piece with dimensions`, o);
}

/** The four pieces face down in a line, taped at the joints, ready to fold. */
export function foldSVG(plan: FramePlan): string {
  const placed = plan.stocks.flatMap((s) => s.pieces);
  const wp = placed.filter((p) => p.role === 'w');
  const hp = placed.filter((p) => p.role === 'h');
  const list = [wp[0], hp[0], wp[1], hp[1]];
  const W = 940;
  const total = list.reduce((s, p) => s + p.outer, 0);
  const sc = Math.min(0.6, 880 / total);
  const T = 50;
  const f = faceDepth(plan.inputs.faceW, sc, Math.min(...list.map((p) => p.outer)) * sc);
  const B = T + f;
  const o: string[] = [];
  let x = 30;

  list.forEach((p, i) => {
    const L = p.outer * sc;
    o.push(poly('wood', [[x + f, T], [x + L - f, T], [x + L, B], [x, B]]));
    o.push(text('tb', x + L / 2, T + f / 2 + 6, p.letter, 'middle'));
    x += L;
    if (i < list.length - 1) o.push(rect('tape', x - 14, B - 8, 28, 12, ' rx="2"'));
  });
  o.push(text('t', W / 2, B + 28, 'tape across each joint at the outer edge', 'middle'));
  o.push(text('tm', W / 2, B + 48, 'pieces face down, long edges in one straight line, tips touching', 'middle'));
  o.push(text('tm', W / 2, 36, 'the V-shaped gaps close up when you fold', 'middle'));
  return svg(W, B + 70, 'Four frame pieces in a line, taped at the joints', o);
}

/** Close-up of one corner with the two brads, marked from the face width. */
export function pinSVG(plan: FramePlan): string {
  const { faceW, unit } = plan.inputs;
  const FACE = 40;
  const ARM = 65;
  const mark = Math.round(0.3 * faceW);
  const m = (mark / faceW) * FACE;
  const depth = 0.65 * FACE;
  const X = (mm: number) => 150 + mm * 4;
  const Y = (mm: number) => 50 + mm * 4;
  const o: string[] = [];

  o.push(poly('wood', [[X(0), Y(0)], [X(ARM), Y(0)], [X(ARM), Y(FACE)], [X(FACE), Y(FACE)]]));
  o.push(poly('wood', [[X(0), Y(0)], [X(FACE), Y(FACE)], [X(FACE), Y(ARM)], [X(0), Y(ARM)]]));
  o.push(line('dash', X(0), Y(0), X(FACE), Y(FACE)));
  o.push(line('btnl', X(m), Y(0), X(m), Y(depth), ' stroke-width="4"'), circle('dot', X(m), Y(0), 5));
  o.push(line('btnl', X(0), Y(m), X(depth), Y(m), ' stroke-width="4"'), circle('dot', X(0), Y(m), 5));
  o.push(path('dim', d`M${X(0)} ${Y(-2.5)} V${Y(-6.5)} M${X(m)} ${Y(-2.5)} V${Y(-6.5)} M${X(0)} ${Y(-4.5)} H${X(m)}`));
  o.push(text('t', X(m / 2), Y(-7), formatLength(mark, unit), 'middle', 560));
  o.push(text('tm', X(31), Y(28), 'mitre'));
  o.push(text('tm', X(ARM), Y(-7), 'front view of one corner', 'end'));
  ['two brads per corner,', 'one from each outer edge,', 'at different depths so', 'they pass each other'].forEach(
    (t, i) => o.push(text('t', X(44), Y(47) + i * 20, t)),
  );
  return svg(
    560,
    330,
    'Close-up of one corner from the front, with two brads driven in from the outer edges across the mitre',
    o,
  );
}
