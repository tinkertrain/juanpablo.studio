import type { FramePlan } from '../../../../utils/frame/plan';
import { USEFUL_LEFTOVER } from '../svg/cutting';
import { hasGlass, isSlat, noun, stockName, stockTitle, units } from './summary';

const step = (title: string, body: string) => `<li><h3>${title}</h3><p>${body}</p></li>`;

/** Putting the stack or the panel into the frame. */
export function renderAssembly(plan: FramePlan): string {
  const { fl, ft } = units(plan);
  const i = plan.inputs;
  const size = `${fl(plan.closes.w)} × ${fl(plan.closes.h)}`;

  if (plan.mat) {
    const glass = hasGlass(plan);
    return [
      '<h2>Assembly</h2>',
      `<p>The ${glass ? 'glass, mounting board and backing must all' : 'mounting board and backing must both'} be exactly ${size}, the same as the passepartout.</p>`,
      '<ol class="steps">',
      step(
        'Attach the art',
        'Open the hinged passepartout like a book. Place the art face up on the mounting board and close the mat over it to check its position in the window. Attach the art to the mounting board with acid-free tape along the top edge only, so the paper can move with humidity.',
      ),
      glass ? step('Clean the glass', 'Clean both sides of the glass with a lint-free cloth. Hold it by the edges from now on.') : '',
      step(
        'Stack it',
        `Lay the frame face down on a soft cloth. ${glass ? 'Drop in the glass, then the closed passepartout' : 'Drop in the closed passepartout'} and mounting board with the art between them, then the backing. Lift the frame and check the front for dust before you close it.`,
      ),
      step('Close the back', 'Swivel the turn buttons over the backing. They should press the stack snugly, so nothing rattles.'),
      '</ol>',
    ].join('');
  }

  const filler = i.fillerT > 0;
  return [
    '<h2>Assembly</h2>',
    '<ol class="steps">',
    step(
      'Put the painting in',
      `Lay the frame face down on a soft cloth and drop in the painting, face down.${filler ? ` Put the ${ft(i.fillerT)} filler behind it, cut to ${size}.` : ''}`,
    ),
    step(
      'Close the back',
      `Swivel the turn buttons over the ${filler ? 'filler' : 'back of the panel'}. They should press it snugly, so nothing rattles.`,
    ),
    '</ol>',
  ].join('');
}

/** What the leftovers are good for. */
export function renderLeftovers(plan: FramePlan): string {
  const { fl } = units(plan);
  const i = plan.inputs;
  const slat = isSlat(plan);
  const useful = plan.stocks
    .map((s, k) => ({ title: stockTitle(plan, k), left: s.leftover }))
    .filter((s) => s.left >= USEFUL_LEFTOVER);
  const o: string[] = ['<h2>Using the leftovers</h2>'];

  if (!useful.length) {
    o.push(
      `<p>This size uses the ${stockName(plan, 2)} almost completely, leaving only short offcuts. They are handy for practice cuts and for testing glue and paint.</p>`,
    );
    return o.join('');
  }

  const list = useful.map((s) => `${s.title} leaves about <strong>${fl(s.left)}</strong>`).join('. ');
  o.push(
    slat
      ? `<p>${list}. Each leftover already has one end mitred in the right direction.</p>`
      : `<p>${list}. ${useful.length > 1 ? 'Their mitred ends point' : 'Its mitred end points'} the wrong way for moulding, so start the next piece with a fresh cut in slot 2.</p>`,
  );
  const maxOuter = Math.max(...useful.map((s) => s.left)) - i.safety;
  const maxSide = maxOuter - 2 * i.faceW + 2 * plan.cover;
  if (maxSide > 0) {
    o.push(
      `<p>A piece cut from a leftover can be up to about ${fl(maxOuter)} outside, which suits a ${noun(plan)} side up to about ${fl(maxSide)}. Collect them from a few frames to make a smaller one. Enter that size at the top to check it.</p>`,
    );
  }
  return o.join('');
}

/** The tools and materials in my own workshop. */
export function renderWhatIUse(): string {
  const list = (items: string[]) => `<ul class="tools">${items.map((s) => `<li>${s}</li>`).join('')}</ul>`;
  return [
    '<h2>What I use</h2>',
    '<p>These are the tools and materials in my own workshop. Any of the same kind will do.</p>',
    '<h3>Wood and tools</h3>',
    list([
      'Ayous slats, 100 × 4 × 2 cm',
      'Stanley 1-20-600 mitre box',
      'Stanley strap clamp',
      'Olfa MC-45 mat cutter',
    ]),
    '<h3>Supplies</h3>',
    list([
      'Vinavil Legno Extra wood glue',
      'Aguaplast filler',
      '1.4 mm boards for the passepartout and the mounting board',
      'Kapa Graph foam board, 5 mm',
      '20 mm turn buttons with 2.5 × 8 mm screws',
    ]),
  ].join('');
}
