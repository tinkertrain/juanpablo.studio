import type { FramePlan } from '../../../../utils/frame/plan';
import { labelFor, type NumericKey } from '../../../../utils/frame/inputs';
import { d, line, path, poly, rect, svg, text, textWidth } from './util';
import { sectionGeom, sectionShapes } from './rebate';
import { noun } from './frame';

/** A field's form label in lowercase, so each part in the drawing matches its input. */
const field = (plan: FramePlan, key: NumericKey) => labelFor(key, plan.inputs.profile).toLowerCase();

/** The layer a thickness field describes: "Panel thickness" draws as "panel". */
const layerName = (plan: FramePlan, key: NumericKey) => field(plan, key).replace(/ thickness$/, '');

const ROW = 18;

/** Baselines for labels stacked in one column, each at least a row below the one above. */
function spread(ys: number[]): number[] {
  const out: number[] = [];
  for (const y of ys) out.push(out.length ? Math.max(y, out[out.length - 1] + ROW) : y);
  return out;
}

/** A horizontal dimension with end ticks and its label centred below. */
function hDim(x1: number, x2: number, y: number, label: string, W: number): string {
  return (
    path('dim', d`M${x1} ${y - 6} V${y + 6} M${x2} ${y - 6} V${y + 6} M${x1} ${y} H${x2}`) +
    text('t', (x1 + x2) / 2, y + 22, label, 'middle', W)
  );
}

const vDim = (x: number, y1: number, y2: number) =>
  path('dim', d`M${x} ${y1} V${y2} M${x - 6} ${y1} H${x + 6} M${x - 6} ${y2} H${x + 6}`);

/** One frame edge in cross-section, face down and to scale, with each part named after its field. */
export function partsSectionSVG(plan: FramePlan): string {
  const i = plan.inputs;
  const slat = i.profile === 'slat';
  const noFiller = i.mode === 'panel' && i.fillerT <= 0;
  const boards: NumericKey[] = ['matT', 'mountT', 'backingT'];
  const keys: NumericKey[] = i.mode === 'panel' ? ['panelT', 'fillerT'] : i.glass ? ['glassT', ...boards] : boards;
  const nameOf = (key: NumericKey) => `${layerName(plan, key)}${key === 'fillerT' && noFiller ? ' (none)' : ''}`;
  const left = 12 + Math.max(...keys.map((key) => textWidth(nameOf(key), 't')));
  const g = sectionGeom(plan, { left, xi: left + 44, maxFace: 160, maxDepth: 180, rows: keys.length });
  const { s, xi, xr, xw, sx1, yRest, yF, yTop } = g;
  const o = sectionShapes(g);

  const stack = g.layers.map((l) => ({ name: nameOf(l.key), y: l.y + l.h / 2 }));
  if (noFiller) {
    const top = g.layers[0].y;
    const h = Math.max(4, top - yTop);
    o.push(rect('dash', left, top - h, g.se - left, h));
    stack.push({ name: nameOf('fillerT'), y: top - h / 2 });
  }
  stack.forEach((part, k) => {
    const ly = yRest - 6 - k * 26;
    o.push(path('dim', d`M${left - 4} ${ly - 4} L${left + 16} ${part.y}`));
    o.push(text('t', left - 8, ly, part.name, 'end'));
  });

  const stickLabel = 'stick';
  const rebateLabel = field(plan, 'rebateD');
  const xd = slat ? Math.max(xr + 14, sx1 + 8 + textWidth(stickLabel, 't') + 14) : xr + 14;
  const xLast = slat ? xd : xd + 12 + textWidth(rebateLabel, 't') + 16;
  const rightLabels = slat ? [field(plan, 'stickT'), field(plan, 'woodT')] : [field(plan, 'woodT')];
  const W = Math.ceil(xLast + 16 + Math.max(...rightLabels.map((label) => textWidth(label, 't'))));
  if (slat) {
    o.push(text('t', sx1 + 8, (yTop + yRest) / 2 + 5, stickLabel));
    o.push(path('dash', d`M${sx1} ${yTop} H${xd + 6} M${xr} ${yRest} H${xd + 6} M${xr} ${yF} H${xd + 6}`));
    o.push(vDim(xd, yTop, yRest), vDim(xd, yRest, yF));
    const ys = spread([(yTop + yRest) / 2 + 5, (yRest + yF) / 2 + 5]);
    rightLabels.forEach((label, k) => o.push(text('t', xLast + 12, ys[k], label, 'start', W)));
  } else {
    o.push(path('dash', d`M${xw} ${yRest} H${xd + 6} M${xr} ${yTop} H${xLast + 6} M${xr} ${yF} H${xLast + 6}`));
    o.push(vDim(xd, yTop, yRest), vDim(xLast, yTop, yF));
    o.push(text('t', xd + 12, (yTop + yRest) / 2 + 5, rebateLabel, 'start', W));
    o.push(text('t', xLast + 12, (yTop + yF) / 2 + 5, rightLabels[0], 'start', W));
  }

  o.push(text('t', g.px, g.by - 14, 'turn button', 'middle', W));

  const xl = xi + i.lip * s;
  o.push(line('dash', xl, yRest, xl, yF + 8));
  o.push(hDim(xi, xl, yF + 14, field(plan, 'lip'), W));
  o.push(hDim(xi, xr, yF + 50, field(plan, 'faceW'), W));

  const names = stack.map((p) => p.name).join(', ');
  return svg(W, yF + 84, `Cross-section of one frame edge lying face down, with its parts named: ${names}`, o);
}

/** The top left corner from the front, with the work behind it and the face width and overlap marked. */
export function partsFrontSVG(plan: FramePlan): string {
  const i = plan.inputs;
  const W = 380;
  const sc = Math.min(4, 110 / i.faceW);
  const f = i.faceW * sc;
  const ox = 30;
  const oy = 40;
  const xEnd = W - 20;
  const yEnd = oy + 200;
  const xi = ox + f;
  const yi = oy + f;
  const xl = xi - i.lip * sc;
  const yl = yi - i.lip * sc;
  const cover = plan.cover * sc;
  const o: string[] = [text('tm', ox, 24, 'front of one corner')];

  o.push(rect('panelf', xi - cover, yi - cover, xEnd - xi + cover, yEnd - yi + cover));
  o.push(poly('wood', [[ox, oy], [xEnd, oy], [xEnd, yi], [xi, yi]]));
  o.push(poly('wood', [[ox, oy], [xi, yi], [xi, yEnd], [ox, yEnd]]));
  o.push(path('dash', d`M${xl} ${yEnd + 8} V${yl} H${xEnd}`));
  o.push(text('tm', (xi + xEnd) / 2, (yi + yEnd) / 2 + 5, `${noun(plan)} behind the frame`, 'middle', W));

  o.push(hDim(xl, xi, yEnd + 14, field(plan, 'lip'), W));
  o.push(hDim(ox, xi, yEnd + 50, field(plan, 'faceW'), W));

  return svg(
    W,
    yEnd + 84,
    `Front of one frame corner with the ${noun(plan)} behind it, marking the ${field(plan, 'faceW')} and the ${field(plan, 'lip')}`,
    o,
  );
}
