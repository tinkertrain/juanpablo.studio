import type { FramePlan } from '../../../../utils/frame/plan';
import type { PlacedPiece, StockPlan } from '../../../../utils/frame/packing';
import type { Profile } from '../../../../utils/frame/inputs';
import { formatLength } from '../../../../utils/frame/units';
import { circle, d, faceDepth, line, path, poly, rect, svg, text, textWidth, type Point } from './util';

/** Leftovers at least this long (mm) are worth keeping. */
export const USEFUL_LEFTOVER = 120;

/** One stock to scale, with every piece, its saw cuts, waste and the leftover. */
export function stockLayoutSVG(stock: StockPlan, index: number, plan: FramePlan): string {
  const { stockL, faceW: F, profile, unit } = plan.inputs;
  const slat = profile === 'slat';
  const [backName, frontName] = slat ? ['back', 'front'] : ['back (outer)', 'inner'];
  const W = 1000;
  const left = Math.max(70, 16 + textWidth(backName, 'tm'));
  const sc = (W - 30 - left) / stockL;
  const X = (mm: number) => left + mm * sc;
  const T = 80;
  const B = T + Math.min(60, Math.max(34, F * sc));
  const title = `${slat ? 'Slat' : 'Moulding'} ${index + 1}`;
  const P = (list: Point[]) => list.map(([mm, y]): Point => [X(mm), y]);
  const o: string[] = [text('tb', left, 24, title)];

  const dimRow = (a: number, b: number, edge: 'front' | 'back', label: string) => {
    const [tickA, tickB, bar, ty] = edge === 'front' ? [B + 8, B + 24, B + 20, B + 40] : [T - 8, T - 24, T - 20, T - 30];
    o.push(path('dim', d`M${X(a)} ${tickA} V${tickB} M${X(b)} ${tickA} V${tickB} M${X(a)} ${bar} H${X(b)}`));
    o.push(text('t', X((a + b) / 2), ty, label, 'middle', W));
  };
  const pieceLabel = (p: PlacedPiece) => {
    const len = formatLength(p.outer, unit);
    const full = `${len} along the ${p.longEdge} edge`;
    return textWidth(full, 't') + 12 < p.outer * sc ? full : len;
  };

  if (slat) o.push(poly('waste', P([[0, T], [F, T], [0, B]])));
  else o.push(poly('waste', P([[0, T], [F, B], [0, B]])));

  stock.pieces.forEach((p, j) => {
    const a = p.start;
    const L = p.outer;
    const front = p.longEdge === 'front';
    const shape: Point[] = front
      ? [[a + F, T], [a + L - F, T], [a + L, B], [a, B]]
      : [[a, T], [a + L, T], [a + L - F, B], [a + F, B]];
    o.push(poly('wood', P(shape)));
    o.push(text('tb', X(a + L / 2), (T + B) / 2 + 6, p.letter, 'middle'));
    dimRow(a, a + L, p.longEdge, pieceLabel(p));
    if (front) o.push(line('cutl', X(a + L), B, X(a + L - F), T));
    else o.push(line('cutl', X(a + L), T, X(a + L - F), B));
    if (!slat) {
      o.push(line('cutl', X(a), T, X(a + F), B));
      const next = stock.pieces[j + 1];
      if (next) o.push(poly('waste', P([[a + L, T], [next.start, T], [next.start + F, B], [a + L - F, B]])));
    }
  });
  if (slat) o.push(line('cutl', X(0), B, X(F), T));

  const ls = stock.leftoverStart;
  if (stock.leftover > F + 5) {
    const edge = !slat || stock.pieces.length % 2 === 1 ? 'back' : 'front';
    const shape: Point[] = !slat
      ? [[ls, T], [stockL, T], [stockL, B], [ls - F, B]]
      : edge === 'front'
        ? [[ls + F, T], [stockL, T], [stockL, B], [ls, B]]
        : [[ls, T], [stockL, T], [stockL, B], [ls + F, B]];
    o.push(poly('waste', P(shape)));
    const label = stock.leftover >= USEFUL_LEFTOVER ? `leftover, about ${formatLength(stock.leftover, unit)}` : 'offcut';
    const bar = edge === 'front' ? B + 20 : T - 20;
    o.push(path('dim', d`M${X(ls)} ${bar} H${X(stockL)}`));
    o.push(text('tm', X(ls + stock.leftover / 2), edge === 'front' ? B + 40 : T - 30, label, 'middle', W));
  }

  o.push(text('tm', left - 6, T + 13, backName, 'end'), text('tm', left - 6, B - 3, frontName, 'end'));
  o.push(path('dim', d`M${X(0)} ${B + 54} H${X(stockL)} M${X(0)} ${B + 49} V${B + 59} M${X(stockL)} ${B + 49} V${B + 59}`));
  return svg(W, B + 62, `Cutting layout for ${title.toLowerCase()}`, o);
}

/** The trim cut that gives the stock a clean mitre. `mitred` (moulding only): the stock already ends in a slot 1 mitre. */
export function trimSVG(profile: Profile, mitred = false): string {
  const W = 640;
  const x0 = 140;
  const T = 70;
  const B = 110;
  const F = 40;
  const X = (mm: number) => x0 + mm;
  const slat = profile === 'slat';
  const slot = slat ? 1 : 2;
  const corner = slat ? 'front' : 'back';
  const o: string[] = [];

  if (slat) {
    o.push(poly('wood', [[X(F), T], [X(480), T], [X(480), B], [X(0), B]]));
    o.push(poly('waste', [[X(0), T], [X(F), T], [X(0), B]]));
    o.push(line('cutl', X(0), B, X(F), T));
    o.push(circle('dot', X(0), B, 4));
    o.push(text('tm', x0 - 8, T + 12, 'waste', 'end'));
    o.push(text('t', x0 - 8, B + 22, 'start exactly', 'end'), text('t', x0 - 8, B + 38, 'at this corner', 'end'));
    o.push(text('tc', X(F) + 8, T - 8, `slot ${slot}`));
  } else {
    o.push(poly('wood', [[X(0), T], [X(480), T], [X(480), B], [X(F), B]]));
    o.push(poly('waste', [[X(0), T], [X(F), B], [X(mitred ? -F : 0), B]]));
    o.push(line('cutl', X(0), T, X(F), B));
    o.push(circle('dot', X(0), T, 4));
    o.push(mitred ? text('tm', X(0), B + 20, 'waste', 'middle') : text('tm', x0 - 8, B - 2, 'waste', 'end'));
    o.push(text('t', x0 - 8, T - 26, 'start exactly', 'end'), text('t', x0 - 8, T - 10, 'at this corner', 'end'));
    o.push(text('tc', X(F) + 8, B + 20, `slot ${slot}`));
  }
  const [back, front] = slat
    ? ['back edge (against the back wall)', 'front edge (facing you)']
    : ['back (outer) edge, against the back wall', 'inner edge, with the rebate, facing you'];
  o.push(text('tm', X(260), T - 8, back, 'middle'));
  o.push(text('tm', X(260), B + 20, front, 'middle'));
  o.push(text('tm', X(260), (T + B) / 2 + 5, `rest of the ${slat ? 'slat' : 'moulding'}, face up`, 'middle'));
  const after = !slat && mitred ? ', after the mitred end of the last piece' : '';
  return svg(W, 160, `Trim cut in slot ${slot} starting at the ${corner} corner${after}`, o);
}

/** Top view of the mitre box with the stock lying against the back wall. */
export function mitreBoxSVG(profile: Profile): string {
  const slat = profile === 'slat';
  const back = slat ? ['back edge', 'touches the', 'back wall'] : ['back (outer)', 'edge touches', 'the back wall'];
  const o = [
    rect('base', 150, 60, 340, 140),
    rect('wood', 20, 82, 600, 40),
    rect('wall', 150, 60, 340, 22),
    rect('wall', 150, 178, 340, 22),
    line('dash', 320, 56, 320, 204),
    line('cutl', 250, 62, 380, 198, ' stroke-dasharray="7 5"'),
    line('cutl', 390, 62, 260, 198, ' stroke-dasharray="7 5"'),
    circle('steel', 210, 136, 9),
    circle('steel', 440, 136, 9),
    text('t', 320, 48, 'back wall', 'middle'),
    text('t', 320, 222, 'front wall', 'middle'),
    text('t', 20, 48, `${slat ? 'slat' : 'moulding'}, face up`),
    text('tc', 500, 74, '45° slots'),
    text('tc', 254, 214, 'slot 1', 'end'),
    text('tc', 386, 214, 'slot 2'),
    text('tm', 320, 240, 'dashed grey: 90° slot', 'middle'),
    ...back.map((s, k) => text('tm', 24, 140 + k * 15, s)),
    text('tm', 500, 140, 'pins or a clamp'),
    text('tm', 500, 155, 'hold it in place'),
  ];
  if (!slat) o.push(...['inner edge,', 'rebate side,', 'faces you'].map((s, k) => text('tm', 24, 192 + k * 15, s)));
  return svg(640, 250, `Top view of the mitre box with the ${slat ? 'slat' : 'moulding'} lying flat against the back wall`, o);
}

/** One piece in the mitre box, measured from its long point to the tick. */
export function cutSVG(piece: PlacedPiece, plan: FramePlan): string {
  const { faceW: F, unit } = plan.inputs;
  const W = 680;
  const L = piece.outer;
  const sc = Math.min(1, 420 / L);
  const x0 = 60;
  const X = (mm: number) => x0 + mm * sc;
  const T = 78;
  const end = X(L);
  const m = faceDepth(F, sc, L * sc);
  const B = T + m;
  const front = piece.longEdge === 'front';
  const E = front ? B : T;
  const O = front ? T : B;
  const restEnd = end + 130;
  const mid = (T + B) / 2;
  const slot = piece.endSlot;
  const o: string[] = [];

  o.push(poly('wood', [[X(0), E], [end, E], [end - m, O], [X(0) + m, O]]));
  o.push(poly('rest', [[end, E], [restEnd, E], [restEnd, O], [end - m, O]]));
  o.push(line('cutl', end, E, end - m, O));
  o.push(line('tick', end, E, end, E + (front ? -10 : 10)));
  o.push(circle('dot', X(0), E, 4));
  o.push(text('tb', X(L / 2), mid + 6, piece.letter, 'middle'));
  o.push(text('tc', end + 12, mid + 5, `slot ${slot}`));
  o.push(text('tm', restEnd + 6, mid + 5, 'rest'));

  const my = front ? B + 16 : T - 16;
  const ty = front ? B + 36 : T - 26;
  o.push(path('dim', d`M${X(0)} ${my} H${end} M${X(0)} ${my - 5} V${my + 5} M${end} ${my - 5} V${my + 5}`));
  const measure = `measure ${formatLength(L, unit)} along the ${piece.longEdge} edge, dot to tick`;
  o.push(text('t', X(L / 2), ty, measure, 'middle', W));
  const other = `this edge ends up ${formatLength(piece.inner, unit)}`;
  o.push(text('tm', X(L / 2), front ? T - 10 : B + 22, other, 'middle', W));
  o.push(text('tm', x0 - 10, E + 4, piece.longEdge, 'end'));
  return svg(W, B + 64, `Cutting piece ${piece.letter} in slot ${slot}`, o);
}

/** Close-up of where the saw blade sits against the pencil tick. */
export function sawSVG(): string {
  return svg(640, 200, 'Close-up: the saw blade sits just to the right of the pencil tick', [
    rect('wood', 40, 50, 560, 100),
    poly('steel', [[303, 150], [315, 150], [215, 50], [203, 50]], ' opacity=".85"'),
    line('tick', 300, 150, 300, 128),
    text('t', 120, 105, 'piece', 'middle'),
    text('tm', 120, 123, 'the tick stays on this side', 'middle'),
    text('t', 470, 105, 'rest of the stock', 'middle'),
    text('t', 300, 172, 'pencil tick', 'middle'),
    text('tc', 326, 40, 'saw teeth just right of the tick'),
    text('tm', 40, 190, 'close-up, seen from above'),
  ]);
}
