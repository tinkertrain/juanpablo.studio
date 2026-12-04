import type { FramePlan } from '../../../../utils/frame/plan';
import { formatLength } from '../../../../utils/frame/units';
import { arrow, circle, d, line, path, rect, svg, text } from './util';

const W = 640;

/** Board and window placed to scale in the middle 300 px of the drawing. */
function layout(plan: FramePlan) {
  const mat = plan.mat!;
  const sc = Math.min(300 / mat.outer.w, 340 / mat.outer.h);
  const ow = mat.outer.w * sc;
  const oh = mat.outer.h * sc;
  const x0 = 180 + (300 - ow) / 2;
  const y0 = 50;
  const wx = x0 + mat.borders.side * sc;
  const wy = y0 + mat.borders.top * sc;
  return { mat, sc, ow, oh, x0, y0, wx, wy, ww: mat.window.w * sc, wh: mat.window.h * sc };
}

const vDim = (x: number, y1: number, y2: number) =>
  path('dim', d`M${x} ${y1} V${y2} M${x - 6} ${y1} H${x + 6} M${x - 6} ${y2} H${x + 6}`);

const hDim = (y: number, x1: number, x2: number) =>
  path('dim', d`M${x1} ${y} H${x2} M${x1} ${y - 6} V${y + 6} M${x2} ${y - 6} V${y + 6}`);

/** The passepartout from the front: board, window, art outline and the part the frame hides. */
export function matFrontSVG(plan: FramePlan): string {
  if (!plan.mat) return '';
  const { mat, sc, ow, oh, x0, y0, wx, wy, ww, wh } = layout(plan);
  const i = plan.inputs;
  const fl = (mm: number) => formatLength(mm, i.unit);
  const shows = (mm: number) => (mm > 0 ? `${fl(mm)} shows` : 'hidden by the frame');
  const lip = plan.cover * sc;
  const o: string[] = [text('tm', W / 2, 26, 'front of the passepartout', 'middle')];

  o.push(rect('matb', x0, y0, ow, oh));
  o.push(rect('panelf', wx, wy, ww, wh));
  const aw = i.artW * sc;
  const ah = i.artH * sc;
  o.push(rect('dash', wx + ww / 2 - aw / 2, wy + wh / 2 - ah / 2, aw, ah));
  const ring = d`M${x0} ${y0} h${ow} v${oh} h${-ow} z M${x0 + lip} ${y0 + lip} h${ow - 2 * lip} v${oh - 2 * lip} h${-(ow - 2 * lip)} z`;
  o.push(path('wood', ring, ' fill-rule="evenodd"'));

  const by = y0 + oh;
  const wb = wy + wh;
  const topMid = (y0 + wy) / 2;
  const bottomMid = (wb + by) / 2;
  const sideMid = wy + wh / 2;
  o.push(vDim(x0 - 14, y0, wy), vDim(x0 - 14, wb, by), hDim(sideMid, wx + ww, x0 + ow));
  o.push(text('t', x0 - 24, topMid - 2, `top ${fl(mat.borders.top)}`, 'end'));
  o.push(text('tm', x0 - 24, topMid + 14, shows(mat.visible.top), 'end'));
  o.push(text('t', x0 - 24, bottomMid - 2, `bottom ${fl(mat.borders.bottom)}`, 'end'));
  o.push(text('tm', x0 - 24, bottomMid + 14, shows(mat.visible.bottom), 'end'));
  o.push(text('t', x0 + ow + 12, sideMid - 2, `side ${fl(mat.borders.side)}`, 'start', W));
  o.push(text('tm', x0 + ow + 12, sideMid + 14, shows(mat.visible.side), 'start', W));

  o.push(text('t', W / 2, by + 28, `board ${fl(mat.outer.w)} × ${fl(mat.outer.h)}`, 'middle', W));
  o.push(text('tm', W / 2, by + 46, `window ${fl(mat.window.w)} × ${fl(mat.window.h)}`, 'middle', W));
  o.push(text('tm', W / 2, by + 64, 'dashed: the edge of the art. Shaded rim: under the frame.', 'middle', W));
  return svg(W, by + 76, 'Front of the passepartout with the window, the edge of the art and the borders', o);
}

/** The back of the board with the pencil lines, the start and stop corners and one possible cutting direction. */
export function matBackSVG(plan: FramePlan): string {
  if (!plan.mat) return '';
  const { mat, ow, oh, x0, y0, wx, wy, ww, wh } = layout(plan);
  const fl = (mm: number) => formatLength(mm, plan.inputs.unit);
  const by = y0 + oh;
  const rx = x0 + ow;
  const wr = wx + ww;
  const wb = wy + wh;
  const o: string[] = [];

  o.push(rect('matb', x0, y0, ow, oh));
  o.push(line('dim', x0, wy, rx, wy), line('dim', x0, wb, rx, wb));
  o.push(line('dim', wx, y0, wx, by), line('dim', wr, y0, wr, by));
  o.push(line('cutl', wx, wy, wx, wb), line('cutl', wx, wb, wr, wb));
  o.push(line('cutl', wr, wb, wr, wy), line('cutl', wr, wy, wx, wy));
  o.push(circle('dot', wx, wy, 4), circle('dot', wx, wb, 4), circle('dot', wr, wb, 4), circle('dot', wr, wy, 4));

  const cx = wx + ww / 2;
  const cy = wy + wh / 2;
  const ax = Math.min(30, ww / 4);
  const ay = Math.min(30, wh / 4);
  o.push(arrow(wx + 12, cy - ay, wx + 12, cy + ay));
  o.push(arrow(cx - ax, wb - 12, cx + ax, wb - 12));
  o.push(arrow(wr - 12, cy + ay, wr - 12, cy - ay));
  o.push(arrow(cx + ax, wy + 12, cx - ax, wy + 12));

  o.push(vDim(x0 - 14, y0, wy), vDim(x0 - 14, wb, by));
  o.push(text('t', x0 - 24, (y0 + wy) / 2 + 5, fl(mat.borders.top), 'end'));
  o.push(text('t', x0 - 24, (wb + by) / 2 + 5, fl(mat.borders.bottom), 'end'));
  o.push(hDim(y0 - 14, x0, wx), hDim(y0 - 14, wr, rx));
  o.push(text('t', (x0 + wx) / 2, y0 - 22, fl(mat.borders.side), 'middle', W));
  o.push(text('t', (wr + rx) / 2, y0 - 22, fl(mat.borders.side), 'middle', W));
  o.push(text('tm', cx, (y0 + wy) / 2 + 4, 'top', 'middle'));
  o.push(text('tm', cx, (wb + by) / 2 + 4, 'bottom', 'middle'));

  o.push(text('t', W / 2, by + 28, 'back of the board: cut left, bottom, right, top', 'middle', W));
  o.push(text('tm', W / 2, by + 46, 'start and stop each cut at the dots', 'middle', W));
  return svg(W, by + 60, 'Back of the passepartout board with the four pencil lines, the corner marks and one possible cutting direction', o);
}
