import type { FramePlan } from '../../../../utils/frame/plan';
import type { NumericKey } from '../../../../utils/frame/inputs';
import { stickInset } from '../../../../utils/frame/geometry';
import { formatThin } from '../../../../utils/frame/units';
import { circle, d, line, path, poly, r, rect, svg, text } from './util';
import { frameGeom, framePolys } from './frame';

type Layer = { cls: string; name: string; key: NumericKey; t: number };

function stackLayers(plan: FramePlan): Layer[] {
  const i = plan.inputs;
  if (i.mode === 'mat') {
    const glass: Layer[] = i.glass ? [{ cls: 'glass', name: 'glass', key: 'glassT', t: i.glassT }] : [];
    return [
      ...glass,
      { cls: 'matb', name: 'passepartout', key: 'matT', t: i.matT },
      { cls: 'matb', name: 'mounting board', key: 'mountT', t: i.mountT },
      { cls: 'foam', name: 'backing', key: 'backingT', t: i.backingT },
    ];
  }
  const panel: Layer = { cls: 'panelf', name: 'panel', key: 'panelT', t: i.panelT };
  return i.fillerT > 0 ? [panel, { cls: 'foam', name: 'filler', key: 'fillerT', t: i.fillerT }] : [panel];
}

/** What shows at the back of the stack, and the class to draw it with. */
function backOfStack(plan: FramePlan): { name: string; cls: string } {
  if (plan.inputs.mode === 'mat') return { name: 'backing', cls: 'foam' };
  if (plan.inputs.fillerT > 0) return { name: 'filler', cls: 'foam' };
  return { name: 'back of the panel', cls: 'panelf' };
}

interface SectionBox {
  /** Left end of the stack, which runs out into the opening. */
  left: number;
  /** Inner edge of the frame. */
  xi: number;
  maxFace: number;
  maxDepth: number;
  /** How many stack labels stand above the back of the frame, one row each. */
  rows: number;
}

/** Positions of one frame edge in cross-section, face down, to scale. */
export function sectionGeom(plan: FramePlan, box: SectionBox) {
  const i = plan.inputs;
  const slat = i.profile === 'slat';
  const { total, pocket } = plan.stack;
  const wall = slat ? stickInset(i.lip, i.play) : i.lip;
  const rest = slat ? i.woodT : Math.max(1, i.woodT - i.rebateD);
  const up = Math.max(pocket, total);
  const s = Math.min(7, box.maxFace / i.faceW, box.maxDepth / (rest + up));
  const { left, xi } = box;
  const xr = xi + i.faceW * s;
  const xw = xi + wall * s;
  const sx1 = slat ? xw + i.stickW * s : xw;
  const yRest = Math.max(70 + up * s, 30 + (box.rows - 1) * 26);
  const yF = yRest + rest * s;
  const yTop = yRest - pocket * s;
  const se = xi + plan.cover * s;
  let y = yRest;
  const layers = stackLayers(plan).map((layer) => {
    const h = layer.t * s;
    y -= h;
    return { ...layer, y, h };
  });
  const px = slat ? (xw + sx1) / 2 : xw + (i.buttonHead / 2 + 1) * s;
  return { i, slat, s, wall, left, xi, xr, xw, sx1, yRest, yF, yTop, se, layers, px, by: Math.min(yTop, y) };
}

export type SectionGeom = ReturnType<typeof sectionGeom>;

/** The wood, the stack and the turn button, without labels. */
export function sectionShapes(g: SectionGeom): string[] {
  const { i, s } = g;
  const o: string[] = [];
  if (g.slat) {
    o.push(rect('wood', g.xi, g.yRest, i.faceW * s, i.woodT * s));
    o.push(rect('wood', g.xw, g.yTop, g.sx1 - g.xw, g.yRest - g.yTop));
  } else {
    o.push(poly('wood', [[g.xi, g.yF], [g.xr, g.yF], [g.xr, g.yTop], [g.xw, g.yTop], [g.xw, g.yRest], [g.xi, g.yRest]]));
  }
  for (const layer of g.layers) o.push(rect(layer.cls, g.left, layer.y, g.se - g.left, layer.h));
  const reach = (i.buttonL - i.buttonHead / 2) * s;
  o.push(line('screw', g.px, g.by - 6, g.px, g.by - 6 + i.screwL * s));
  o.push(rect('steel', g.px - reach, g.by - 6, i.buttonL * s, 6, ' rx="2"'));
  return o;
}

/** One frame edge in cross-section, face down, with the pocket and the stack to scale. */
export function crossSectionSVG(plan: FramePlan): string {
  const i = plan.inputs;
  const ft = (mm: number) => formatThin(mm, i.unit);
  const W = 760;
  const g = sectionGeom(plan, { left: 210, xi: 370, maxFace: 280, maxDepth: 210, rows: stackLayers(plan).length });
  const { slat, left, xi, xr, xw, sx1, yRest, yF, yTop } = g;
  const { pocket } = plan.stack;
  const o = sectionShapes(g);

  if (slat) {
    o.push(text('t', sx1 + 20, (yTop + yRest) / 2 + 5, `${ft(i.stickW)} × ${ft(i.stickT)} stick`, 'start', W));
    o.push(path('dash', d`M${sx1} ${yTop} H${xr + 36} M${xr} ${yRest} H${xr + 36}`));
  } else {
    o.push(path('dash', d`M${xr} ${yTop} H${xr + 36} M${xw} ${yRest} H${xr + 36}`));
  }
  o.push(text('t', (xi + xr) / 2, (yRest + yF) / 2 + 5, `${slat ? 'slat' : 'moulding'}, ${ft(i.faceW)} × ${ft(i.woodT)}`, 'middle', W));

  g.layers.forEach((layer, k) => {
    const ly = yRest - 6 - k * 26;
    o.push(path('dim', d`M${left - 4} ${ly - 4} L${left + 16} ${layer.y + layer.h / 2}`));
    o.push(text('t', left - 8, ly, `${layer.name}, ${ft(layer.t)}`, 'end'));
  });

  o.push(text('t', g.px, g.by - 14, `turn button, screwed into the ${slat ? 'stick' : 'back'}`, 'middle', W));

  const mid = (yTop + yRest) / 2;
  o.push(path('dim', d`M${xr + 26} ${yTop} V${yRest} M${xr + 20} ${yTop} H${xr + 32} M${xr + 20} ${yRest} H${xr + 32}`));
  o.push(text('t', xr + 40, mid - 2, ft(pocket), 'start', W), text('tm', xr + 40, mid + 14, 'deep', 'start', W));

  o.push(path('dim', d`M${xi} ${yF + 8} V${yF + 20} M${xw} ${yF + 8} V${yF + 20} M${xi} ${yF + 14} H${xw}`));
  o.push(text('t', (xi + xw) / 2, yF + 34, ft(g.wall), 'middle', W));
  const openY = (yRest + yF) / 2;
  o.push(text('tm', (left + xi) / 2, openY - 2, 'the opening:', 'middle'));
  o.push(text('tm', (left + xi) / 2, openY + 14, 'the art shows here', 'middle'));
  o.push(text('tm', (xi + xr) / 2, yF + 58, 'front of the frame, face down on the table', 'middle', W));

  const names = g.layers.map((l) => l.name);
  const listed = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  return svg(W, yF + 70, `Cross-section of one frame edge lying face down, with the ${listed} in the pocket`, o);
}

/** The back of the frame with the stack, the sticks and the turn buttons. */
export function backViewSVG(plan: FramePlan): string {
  const i = plan.inputs;
  const slat = i.profile === 'slat';
  const vw = 560;
  const g = frameGeom(plan, vw, 400, 40);
  const sc = g.sc;
  const ix0 = g.x0 + g.f;
  const iy0 = g.y0 + g.f;
  const iw = g.ow - 2 * g.f;
  const ih = g.oh - 2 * g.f;
  const R = (off: number): [number, number, number, number] => {
    const e = off * sc;
    return [ix0 - e, iy0 - e, iw + 2 * e, ih + 2 * e];
  };
  const sub = ([x, y, w, h]: [number, number, number, number]) => d`M${x} ${y} h${w} v${h} h${-w} z`;
  const stack = backOfStack(plan);
  const o: string[] = [text('tm', vw / 2, 26, 'back view', 'middle')];

  o.push(framePolys(g));
  o.push(rect(stack.cls, ...R(plan.cover)));
  const wall = slat ? stickInset(i.lip, i.play) : i.lip;
  if (slat) o.push(path('wood', `${sub(R(wall + i.stickW))} ${sub(R(wall))}`, ' fill-rule="evenodd"'));
  else o.push(rect('dash', ...R(wall)));

  const m = (slat ? wall + i.stickW / 2 : wall + i.buttonHead / 2 + 1) * sc;
  const back = (i.buttonHead / 2) * sc;
  const fwd = (i.buttonL - i.buttonHead / 2) * sc;
  const width = ` stroke-width="${r(Math.max(3, i.buttonHead * sc))}"`;
  const dot = Math.max(1.4, 0.9 * i.screwD * sc);
  const button = (x: number, y: number, dx: number, dy: number) =>
    line('btnl', x - dx * back, y - dy * back, x + dx * fwd, y + dy * fwd, width) + circle('dot', x, y, dot);
  const { perTopBottom: nT, perSide: nS, total } = plan.buttons;
  for (let k = 0; k < nT; k++) {
    const x = ix0 + (iw * (k + 0.5)) / nT;
    o.push(button(x, iy0 - m, 0, 1), button(x, iy0 + ih + m, 0, -1));
  }
  for (let k = 0; k < nS; k++) {
    const y = iy0 + (ih * (k + 0.5)) / nS;
    o.push(button(ix0 - m, y, 1, 0), button(ix0 + iw + m, y, -1, 0));
  }

  const by = g.y0 + g.oh;
  o.push(text('t', vw / 2, g.y0 + g.oh / 2 + 5, stack.name, 'middle', vw));
  o.push(text('t', vw / 2, by + 30, `${total} turn buttons, swivelled over the ${stack.name}`, 'middle', vw));
  const label = `Back view with ${slat ? 'the sticks, ' : ''}the ${stack.name} and the turn buttons`;
  return svg(vw, by + 46, label, o);
}
