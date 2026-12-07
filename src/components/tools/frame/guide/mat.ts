import type { FramePlan } from '../../../../utils/frame/plan';
import { matBackSVG, matFrontSVG } from '../svg/mat';
import { fig, hasGlass, units } from './summary';

const step = (title: string, body: string) => `<li><h3>${title}</h3>${body}</li>`;

/** The passepartout size and window, then the steps to cut it with a bevel cutter. Empty in panel mode. */
export function renderMatSection(plan: FramePlan): string {
  if (!plan.mat) return '';
  const { fl, ft } = units(plan);
  const i = plan.inputs;
  const { outer, window, borders, visible, standard } = plan.mat;
  const size = `${fl(outer.w)} × ${fl(outer.h)}`;
  const shows = (mm: number) => (mm > 0 ? fl(mm) : 'nothing');
  const weighted = borders.bottom > borders.top + 0.5;
  const o: string[] = ['<h2>The passepartout</h2>'];

  o.push(
    `<p>The board is <strong>${size}</strong>, and the window is <strong>${fl(window.w)} × ${fl(window.h)}</strong>. The window overlaps the art by ${ft(i.matOverlap)} on each side, so the mat holds the edges of the paper. The borders are ${fl(borders.top)} at the top, ${fl(borders.side)} at the sides and ${fl(borders.bottom)} at the bottom.${weighted ? ' The bottom border is a little wider, so the art does not look as if it slides down.' : ''}</p>`,
    `<p>The frame covers ${ft(plan.cover)} of each border. That leaves ${shows(visible.top)} showing at the top, ${shows(visible.side)} at the sides and ${shows(visible.bottom)} at the bottom.</p>`,
  );
  if (standard) {
    o.push(
      `<p>The board is grown to a standard size, so ${hasGlass(plan) ? 'glass and boards' : 'boards'} can be bought ready cut. The extra goes evenly into the borders.</p>`,
    );
  } else if (i.snap) {
    o.push(`<p>No standard size fits this passepartout, so the size above is not snapped.</p>`);
  }
  o.push(fig(matFrontSVG(plan), 'To scale. The shaded rim is the part the frame covers.', true));

  o.push(
    '<h3>Cutting the window</h3>',
    '<p>These steps are for a handheld 45° bevel mat cutter that slides along a straightedge. Fit the blade as your cutter’s own instructions show.</p>',
    '<ol class="steps">',
    step(
      'Cut the board to size',
      `<p>Cut a piece <strong>${size}</strong> from a larger sheet, with straight 90° cuts. Use a craft knife against a metal ruler, or the straight blade of a mat cutter. Check that the corners are square.</p>`,
    ),
    step(
      'Mark the back',
      `<p>Lay the board face down. On the back, draw a line ${fl(borders.top)} from the top edge, ${fl(borders.bottom)} from the bottom edge and ${fl(borders.side)} from each side edge. Draw each line right across the board, so the lines cross at the four corners of the window. Pencil a large X in the window, because that part is waste.</p>` +
        fig(
          matBackSVG(plan),
          'The back of the board. Cut along the red lines from dot to dot, in the order left, bottom, right, top. The arrows show one possible direction. Follow the direction your cutter’s instructions give.',
        ),
    ),
    step(
      'Set up',
      '<p>Put a scrap sheet of mat board under the board. It must be larger than the board. The blade cuts into it, which gives a clean bevel and protects the table. Do not use a self-healing cutting mat. Lay the straightedge along the outside of the left line, on the border, so the cutter runs on the window side. Tape fine sandpaper under the straightedge, or use non-slip pads, so it does not slide.</p>',
    ),
    step(
      'Set the blade',
      '<p>Set the blade so it just passes through the board and only scores the scrap sheet. Too much blade cuts past the corners and can hook them. Make a test cut on an offcut first, and check the bevel and the corners. If your cutter has no depth setting, make a light first pass and go deeper with each stroke.</p>',
    ),
    step(
      'Cut the four sides',
      '<p>Keep the straightedge on the border side of every line, never on the window. Then the bevel faces into the window and shows on the front, and a slip runs into the waste. Hold the cutter against the straightedge as its instructions show. Line up the start mark on the cutter with the corner dot where the cut begins, and push the blade in. Slide the cutter along the straightedge in one steady stroke, in the direction your cutter’s instructions give. Stop when the mark reaches the other corner dot, then take the blade out.</p>' +
        '<p>Cut the left line first, then the bottom line, the right line and the top line. After each cut, turn the board a quarter turn clockwise and move the straightedge to the border side of the next line. That line then lies where the last one did, so every cut is made the same way.</p>',
    ),
    step(
      'Check the corners',
      '<p>Look at each corner from the front before you lift the window out. A clean corner meets exactly, and the window drops out. A small overcut on the back does not matter, but it must not show on the front. If the cuts run past the corners, start and stop a little earlier on the next mat. If the window holds at a corner, free it as the next step shows, and run a little further on the next mat.</p>',
    ),
    step(
      'Free a stuck corner',
      '<p>Do not pull the window out, because the face paper tears. Turn the board face up. Slide a new single-edge razor blade into the cut at the corner, tilted at the same angle as the bevel, and cut only the bit that still holds. Then rub any fuzz on the corner smooth with a fingernail or a bone folder.</p>',
    ),
    step(
      'Hinge the mat to the mounting board',
      `<p>Cut the mounting board to ${size} as well. Lay it face up, and lay the mat face down just above it, with the top edges touching. Run a strip of acid-free tape or gummed linen tape along the joint, then fold the mat over like a book cover. The art goes between the two, as the assembly steps show.</p>`,
    ),
    '</ol>',
    '<p><strong>With a straight craft knife.</strong> You can cut the window with a craft knife against a metal ruler, from the back and on the same lines. The edge comes out square instead of bevelled. Keep the ruler on the border, so a slip runs into the waste. Hold the knife upright and make several light passes instead of one hard one, and stop exactly at the corners.</p>',
  );
  return o.join('');
}
