import type { FramePlan } from '../../../../utils/frame/plan';
import type { PlacedPiece, StockPlan } from '../../../../utils/frame/packing';
import type { Profile } from '../../../../utils/frame/inputs';
import { TOOLS_URL } from '../../../../config/tools';
import { USEFUL_LEFTOVER, cutSVG, sawSVG, stockLayoutSVG, trimSVG } from '../svg/cutting';
import { foldSVG, frontSVG, pieceSVG, pinSVG } from '../svg/frame';
import { circle, line, rect, svg, text } from '../svg/util';
import { fig, isSlat, isSquare, noun, plural, stockName, stockTitle, units } from './summary';

const JIG_URL = `${TOOLS_URL}/mitre-sanding-jig`;

const round5 = (mm: number) => Math.round(mm / 5) * 5;

/** Top view of the mitre box with the stock against the back wall. */
function mitreBoxSVG(profile: Profile): string {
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
    text('tc', 500, 74, '45° slots'),
    text('tc', 254, 214, 'slot 1', 'end'),
    text('tc', 386, 214, 'slot 2'),
    text('tm', 320, 240, 'dashed grey: 90° slot', 'middle'),
    text('t', 24, 76, `${slat ? 'slat' : 'moulding'}, face up`),
    ...back.map((s, k) => text('tm', 24, 140 + k * 15, s)),
    text('tm', 456, 160, 'pins or a clamp'),
    text('tm', 456, 175, 'hold it in place'),
  ];
  if (!slat) o.push(...['inner edge,', 'rebate side,', 'faces you'].map((s, k) => text('tm', 24, 192 + k * 15, s)));
  return svg(640, 250, `Top view of the mitre box with the ${slat ? 'slat' : 'moulding'} lying flat against the back wall`, o);
}

/** Stock layouts to scale and where the piece lengths come from. */
export function renderLayouts(plan: FramePlan): string {
  const { fl, ft } = units(plan);
  const i = plan.inputs;
  const { w, h } = plan.pieces;
  const square = isSquare(plan);
  const n = noun(plan);
  const o: string[] = ['<h2>Cutting layouts</h2>'];

  plan.stocks.forEach((s, k) => o.push(fig(stockLayoutSVG(s, k, plan))));
  const waste = isSlat(plan) ? '' : ' Grey triangles between pieces are waste.';
  o.push(
    `<p class="cap">Drawn to scale on ${fl(i.stockL)} ${stockName(plan, 2)}. Letters show the cutting order. Red lines are saw cuts.${waste}</p>`,
  );

  const lips = fl(2 * i.lip);
  const opening = square
    ? `${fl(plan.closes.w)} − ${lips} = <strong>${fl(w.inner)}</strong>`
    : `${fl(plan.closes.w)} − ${lips} = <strong>${fl(w.inner)}</strong> wide and ${fl(plan.closes.h)} − ${lips} = <strong>${fl(h.inner)}</strong> tall`;
  const outer = square
    ? `<strong>${fl(w.outer)}</strong>`
    : `<strong>${fl(w.outer)}</strong> for the top and bottom and <strong>${fl(h.outer)}</strong> for the sides`;
  o.push(
    '<h3>Where these numbers come from</h3>',
    `<p>The ${n} sits behind the frame, so the opening is a little smaller than the ${n}. With ${ft(i.lip)} of frame overlapping each edge, the opening is ${opening}. That is the inner edge of each piece. Each mitre adds the ${fl(i.faceW)} face width at both ends, so the outer edge is ${fl(2 * i.faceW)} longer: ${outer}.</p>`,
  );
  if (plan.mat) {
    o.push(
      `<p>Because the frame overlaps the passepartout by ${ft(i.lip)}, that much of each border is hidden. The ${fl(plan.mat.borders.top)} top border shows as ${fl(Math.max(0, plan.mat.visible.top))}.</p>`,
    );
  }
  o.push(fig(frontSVG(plan), `The dashed line is the edge of the ${n}, tucked ${ft(i.lip)} under the frame on each side.`, true));
  o.push(fig(pieceSVG(w, plan, square ? 'All 4' : 'Top & bottom')));
  if (!square) o.push(fig(pieceSVG(h, plan, 'Sides')));
  return o.join('');
}

function needList(plan: FramePlan): string {
  const { fl, ft } = units(plan);
  const i = plan.inputs;
  const n = plan.stocks.length;
  const size = `${fl(plan.closes.w)} × ${fl(plan.closes.h)}`;
  const brads = bradSizes(plan);
  const items = [
    isSlat(plan)
      ? `${plural(n, 'straight slat', 'straight slats')}, ${fl(i.stockL)} long, ${ft(i.faceW)} × ${ft(i.woodT)}`
      : `${plural(n, 'straight length', 'straight lengths')} of rebated moulding, ${fl(i.stockL)} long, with a ${ft(i.faceW)} face`,
    'A mitre box and saw',
    'A clamp to hold the box to the table',
    'A combination square and a sharp pencil',
    'PVA wood glue and a damp cloth',
    'Masking tape',
    'A strap clamp with four corner pieces',
    `8 lost-head brads, about ${ft(1.4)} thick and ${ft(brads.short)} to ${ft(brads.long)} long`,
    `A drill with a ${ft(1)} bit`,
    'A small hammer and a nail set',
    'Sandpaper, 120 and 180 grit',
    'Wood filler',
  ];
  if (plan.sticks) {
    const s = plan.sticks.bins.length;
    items.push(`${plural(s, 'stick', 'sticks')}, ${ft(i.stickW)} × ${ft(i.stickT)}, ${fl(i.stockL)} long`);
  }
  items.push(
    `${plan.buttons.total} turn buttons, ${ft(i.buttonL)} long, with ${ft(i.screwD)} × ${ft(i.screwL)} screws`,
    `A ${ft(plan.buttons.pilot)} drill bit for the turn button screws`,
  );
  if (plan.mat) {
    items.push(
      `Glass, ${size}, ${ft(i.glassT)} thick`,
      `Mat board for the passepartout, ${ft(i.matT)} thick, at least ${size}`,
      `Mounting board, ${ft(i.mountT)} thick, ${size}`,
      `Backing board, such as foam board, ${ft(i.backingT)} thick, ${size}`,
      'A handheld 45° bevel mat cutter, a metal straightedge and a scrap sheet of mat board',
      'Acid-free tape or gummed linen tape',
    );
  } else if (i.fillerT > 0) {
    items.push(`Foam board or card, ${ft(i.fillerT)} thick, ${size}, to fill behind the panel`);
  }
  return `<ul class="tools">${items.map((s) => `<li>${s}</li>`).join('')}</ul>`;
}

/** Brad length range and pilot depth, scaled from a 25 to 30 mm brad for a 40 mm face. */
function bradSizes(plan: FramePlan) {
  const { faceW, woodT } = plan.inputs;
  const short = Math.max(15, round5(0.6 * faceW));
  return {
    short,
    long: Math.max(short + 5, round5(0.75 * faceW)),
    flag: short - 3,
    mark: Math.round(0.3 * faceW),
    near: Math.round(0.35 * woodT),
    far: Math.round(0.65 * woodT),
  };
}

function setup(plan: FramePlan): string {
  const caption = isSlat(plan)
    ? 'Clamp the box to the table first. Lay the slat flat with its best face up and its back edge pressed against the back wall, then lock it with the pins or a clamp. “Front edge” in this guide means the edge facing you. Slot 1 runs from the back right to the front left. Slot 2 runs from the back left to the front right. Write “1” and “2” on the box with a marker.'
    : 'Clamp the box to the table first. Lay the moulding flat with its face up. Its back (outer) edge goes against the back wall, and the inner edge, with the rebate underneath, faces you. Lock it with the pins or a clamp. Slot 1 runs from the back right to the front left. Slot 2 runs from the back left to the front right. Write “1” and “2” on the box with a marker.';
  return `<h2>Setting up the mitre box</h2>${fig(mitreBoxSVG(plan.inputs.profile), caption)}`;
}

function roleOf(plan: FramePlan, p: PlacedPiece): string {
  if (isSquare(plan)) return '';
  return p.role === 'w' ? ' (top or bottom)' : ' (side)';
}

function leftoverStep(plan: FramePlan, s: StockPlan): string {
  const { fl } = units(plan);
  if (s.leftover < USEFUL_LEFTOVER) return '<li><p>What is left is a short offcut, useful for test cuts.</p></li>';
  const note = isSlat(plan) ? ', one mitre' : '';
  return `<li><p>Write “${fl(s.leftover)}${note}” on the leftover in pencil and keep it.</p></li>`;
}

function slatCuts(plan: FramePlan, s: StockPlan): string {
  const { fl, ft } = units(plan);
  const F = fl(plan.inputs.faceW);
  const o: string[] = [
    `<li><p><strong>Trim the end in slot 1.</strong> Line the saw up so the cut starts exactly at the front corner and comes out about ${F} along the back edge. If the end is chipped, start ${ft(5)} in.</p>${fig(trimSVG('slat'))}</li>`,
  ];
  s.pieces.forEach((p, j) => {
    const other = p.longEdge === 'front' ? 'back' : 'front';
    const tip =
      j > 0
        ? `The slat now starts with a mitre, and its long point (the sharp tip) is on the <strong>${p.longEdge} edge</strong>. `
        : 'The long point (the sharp tip) is on the <strong>front edge</strong>. ';
    o.push(
      `<li><p><strong>Piece ${p.letter}${roleOf(plan, p)}, in slot ${p.endSlot}.</strong> ${tip}Put the end of your ruler exactly on that tip, measure <strong>${fl(p.outer)}</strong> along the ${p.longEdge} edge and make a tick. Move the slat until the tick lines up with slot ${p.endSlot}, with the piece on the left. Lock it and saw with the teeth just right of the tick.</p>` +
        fig(cutSVG(p, plan)) +
        `<p class="check">Check: the ${p.longEdge} edge measures ${fl(p.outer)} and the ${other} edge ${fl(p.inner)}. Write “${p.letter}” on the back of the piece in pencil.</p></li>`,
    );
  });
  o.push(leftoverStep(plan, s));
  return o.join('');
}

function mouldingCuts(plan: FramePlan, s: StockPlan): string {
  const { fl, ft } = units(plan);
  const F = fl(plan.inputs.faceW);
  const o: string[] = [];
  s.pieces.forEach((p, j) => {
    const start =
      j === 0
        ? `Line the saw up in slot ${p.startSlot} so the cut starts exactly at the back corner and comes out about ${F} along the inner edge. If the end is chipped, start ${ft(5)} in.`
        : `The last cut left the long point on the inner edge, which is the wrong way round for moulding. Line the saw up in slot ${p.startSlot} so the new cut starts exactly at the back corner. The small triangle between the two cuts is waste.`;
    o.push(
      `<li><p><strong>Piece ${p.letter}${roleOf(plan, p)}, start cut in slot ${p.startSlot}.</strong> ${start}</p>${fig(trimSVG('moulding'))}` +
        `<p><strong>End cut in slot ${p.endSlot}.</strong> The long point (the sharp tip) is on the <strong>back edge</strong>. Put the end of your ruler exactly on that tip, measure <strong>${fl(p.outer)}</strong> along the back edge and make a tick. Move the moulding until the tick lines up with slot ${p.endSlot}, with the piece on the left. Lock it and saw with the teeth just right of the tick.</p>` +
        fig(cutSVG(p, plan)) +
        `<p class="check">Check: the back edge measures ${fl(p.outer)} and the inner edge ${fl(p.inner)}. Write “${p.letter}” on the back of the piece in pencil.</p></li>`,
    );
  });
  o.push(leftoverStep(plan, s));
  return o.join('');
}

function cutStep(plan: FramePlan): string {
  const slat = isSlat(plan);
  const habits = slat
    ? [
        'Keep the slat face up, back edge against the back wall, and the piece you are cutting on the <strong>left</strong> of the box.',
        'The slot alternates with every cut. Each piece below tells you which one.',
        'Always measure along the edge with the sharp tip, and saw just to the right of your tick, never on it.',
      ]
    : [
        'Keep the moulding face up, the back (outer) edge against the back wall, and the piece you are cutting on the <strong>left</strong> of the box.',
        'Every piece starts with a cut in slot 2 and ends with a cut in slot 1. Moulding pieces cannot share a cut, because the rebate must stay on the inner edge. The small triangle between two pieces is waste.',
        'Always measure along the back edge, from the sharp tip, and saw just to the right of your tick, never on it.',
      ];
  const stocks = plan.stocks
    .map(
      (s, k) =>
        `<h4>${stockTitle(plan, k)}</h4><ol class="cuts">${slat ? slatCuts(plan, s) : mouldingCuts(plan, s)}</ol>`,
    )
    .join('');
  return (
    `<li><h3>Cut the pieces</h3><p>Three habits prevent almost every mistake:</p><ul>${habits.map((h) => `<li>${h}</li>`).join('')}</ul>` +
    fig(sawSVG()) +
    '<p>Saw with light strokes and let the saw do the work. Start with a couple of gentle pull strokes to make a groove, then saw normally. With a power mitre saw, skip the slot instructions and cut to the same marks.</p>' +
    `${stocks}</li>`
  );
}

/** What you need, the mitre box setup, then every step from measuring to finishing. */
export function renderSteps(plan: FramePlan): string {
  const { fl, ft } = units(plan);
  const i = plan.inputs;
  const n = plan.stocks.length;
  const square = isSquare(plan);
  const slat = isSlat(plan);
  const art = `${fl(i.artW)} × ${fl(i.artH)}`;
  const size = `${fl(plan.closes.w)} × ${fl(plan.closes.h)}`;
  const placed = plan.stocks.flatMap((s) => s.pieces);
  const letters = (role: 'w' | 'h') =>
    placed
      .filter((p) => p.role === role)
      .map((p) => p.letter)
      .join(' and ');
  const brads = bradSizes(plan);
  const o: string[] = ['<h2>What you need</h2>', needList(plan), setup(plan), '<h2>Step by step</h2><ol class="steps">'];

  o.push(
    plan.mat
      ? `<li><h3>Measure the art and the passepartout</h3><p>This guide is set for art of ${art} and a passepartout of ${size}. Cut and measure the passepartout before you cut the frame. The glass, mounting board and backing must be exactly the same size. If anything is a few millimetres different, change the numbers at the top and everything here updates.</p></li>`
      : `<li><h3>Measure the painting</h3><p>This guide is set for ${size}. Measure the panel itself, not the size it was sold as. If it is a few millimetres different, change the numbers at the top and everything here updates.</p></li>`,
  );

  const pick = n > 1 ? `the ${n} straightest ${stockName(plan, 2)}` : `the straightest ${stockName(plan)}`;
  o.push(
    slat
      ? `<li><h3>Choose and mark the ${stockName(plan, n)}</h3><p>Pick ${pick}: sight down each one like a rifle barrel. Decide which face looks best and write a small “F” near the end on that face. That face stays up in the mitre box for every cut.</p></li>`
      : `<li><h3>Choose the moulding</h3><p>Pick ${pick}: sight down each one like a rifle barrel. Check the face for dents and splits. The face stays up in the mitre box for every cut, with the rebate underneath.</p></li>`,
  );

  o.push(cutStep(plan));

  const pairs = square
    ? 'the pieces face to face in pairs'
    : `the two top and bottom pieces (${letters('w')}) face to face, then the two sides (${letters('h')})`;
  o.push(
    `<li><h3>Compare and dry-fit</h3><p>Hold ${pairs}: their outer edges should match exactly. If one is up to about 1 mm longer, take a few strokes off that mitre on a <a href="${JIG_URL}">mitre sanding jig</a>, or on sandpaper taped to a flat surface, keeping the piece upright against a square block. Then put the four pieces together on the table without glue and look at the corners.</p><p class="msg-warn">Matching lengths matter more than perfect angles. Most gaps come from opposite sides that differ by a millimetre.</p></li>`,
  );

  o.push(
    `<li><h3>Tape, glue and fold</h3>${fig(foldSVG(plan))}<p>Lay the pieces face down in the order shown${square ? '' : ', alternating top and bottom pieces with sides'}, long edges together and tips touching, and tape across the three joints. Turn the line over. Brush a thin coat of PVA wood glue on every mitre face, wait a minute, then add a second thin coat, because end grain soaks up the first one. Fold the pieces into a ${square ? 'square' : 'rectangle'} and tape the last corner.</p></li>`,
  );

  o.push(
    `<li><h3>Clamp and check</h3><p>Put the strap clamp around the frame with a corner piece at each corner, and tighten until the joints just close. Measure both diagonals from outer corner to outer corner. They should match, at about <strong>${fl(plan.diagonal)}</strong>. If one is longer, push gently on its corners until they are equal. Run a finger over each joint and nudge the faces flush, then wipe away squeeze-out with a damp cloth.</p><p>Leave it clamped for at least an hour, and let it cure overnight before you pin the corners.</p></li>`,
  );

  o.push(
    `<li><h3>Pin the corners</h3>${fig(pinSVG(plan))}<p>Each corner gets two lost-head brads, about ${ft(1.4)} thick and ${ft(brads.short)} to ${ft(brads.long)} long, driven in from the outer edges across the mitre. Mark each one ${fl(brads.mark)} from the outer corner. Put one about ${ft(brads.near)} from the front face and the other about ${ft(brads.far)}, so they pass each other instead of colliding where they cross.</p><p>Drill a ${ft(1)} pilot hole straight in, square to the edge, with a flag of tape on the bit ${ft(brads.flag)} from the tip, so the hole stops just short of the brad’s length. Brace the far side of the corner against a wall or a heavy block, so the hammering does not push the joint apart. Tap the brad in and sink its head about ${ft(1)} below the surface with the nail set.</p></li>`,
  );

  o.push(
    `<li><h3>Finish</h3><p>Fill the brad holes and any small gaps with wood filler and let it dry. Sand with 120, then 180 grit. Wipe with a damp cloth, let it dry, and sand lightly again, so water-based paint goes on smooth. Then prime and paint.${slat ? '' : ' If the moulding is already finished, fill the holes with a wax filler stick in a matching color instead.'}</p></li>`,
    '</ol>',
  );
  return o.join('');
}
