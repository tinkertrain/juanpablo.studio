import type { FramePlan } from '../../../../utils/frame/plan';
import { backViewSVG, crossSectionSVG } from '../svg/rebate';
import { fig, hasGlass, plural, renderMessages, units } from './summary';

/** The layer that goes into the pocket first, to test the fit. */
const fitItem = (plan: FramePlan) => (plan.inputs.mode === 'panel' ? 'panel' : hasGlass(plan) ? 'glass' : 'passepartout');

function crossSection(plan: FramePlan): string {
  const cap =
    plan.inputs.mode === 'mat'
      ? 'One edge in cross-section, to scale, with the frame lying face down. The art sits between the passepartout and the mounting board.'
      : 'One edge in cross-section, to scale, with the frame lying face down.';
  return fig(crossSectionSVG(plan), cap) + renderMessages([plan.stack.message]);
}

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const word = (n: number) => WORDS[n] ?? String(n);

function buttonsStep(plan: FramePlan, where: string, pilotReason: string): string {
  const { ft } = units(plan);
  const i = plan.inputs;
  const b = plan.buttons;
  return `<li><h3>Fit the turn buttons</h3>${fig(backViewSVG(plan))}<p>Put ${word(b.perTopBottom)} on the top and bottom and ${word(b.perSide)} on each side, ${b.total} in all, ${where}. Drill a ${ft(b.pilot)} pilot hole first${pilotReason}. Use ${ft(i.screwD)} × ${ft(i.screwL)} screws. Tighten each screw just enough that the button still swivels with a firm push.</p></li>`;
}

/** Sticks for flat slats, or a check of the moulding rebate, then the turn buttons. */
export function renderRebate(plan: FramePlan): string {
  const { fl, ft } = units(plan);
  const i = plan.inputs;
  const pocket = `${fl(plan.pocket.w)} × ${fl(plan.pocket.h)}`;
  const mat = i.mode === 'mat';
  const o: string[] = ['<h2>The rebate</h2>'];

  if (plan.sticks) {
    const { inset, side, topBottom, bins } = plan.sticks;
    const rests = mat
      ? `The ${fitItem(plan)} rests on the bare strip of wood inside the sticks, and the rest of the stack sits on top of it.`
      : 'The panel rests on the bare strip of wood inside the sticks.';
    o.push(
      `<p>Glue ${ft(i.stickW)} × ${ft(i.stickT)} sticks to the back, ${ft(inset)} in from the inner edge. That makes a pocket ${ft(i.stickT)} deep and ${pocket}, so the ${mat ? 'stack' : 'panel'} drops in with about ${ft(i.play)} of play on each side. ${rests} Turn buttons screwed into the top of the sticks hold everything in. The sticks can go on any time after the frame is built and pinned.</p>`,
      crossSection(plan),
      '<ol class="steps">',
      `<li><h3>Cut the sticks</h3><p>Use the 90° slot of the mitre box. Cut two side sticks of <strong>${fl(side)}</strong>, which run the full height, and two top and bottom sticks of <strong>${fl(topBottom)}</strong>, which fit between them. All four come out of ${plural(bins.length, 'stick', 'sticks')}.</p></li>`,
      `<li><h3>Mark the line</h3><p>With the frame face down, set the combination square to ${ft(inset)} and draw a line ${ft(inset)} from the inner edge on all four sides. The inner face of each stick goes on this line.</p></li>`,
      `<li><h3>Glue the sticks</h3><p>Glue the two side sticks first, then the top and bottom sticks between them, and hold them with masking tape while the glue grabs. After about ten minutes, try the ${fitItem(plan)} in the pocket. It should drop in with a little play all round. If it is tight, nudge a stick outward before the glue sets. Leave it overnight.</p></li>`,
      buttonsStep(
        plan,
        'in the middle of the stick',
        `, because a ${ft(i.stickW)} stick splits easily${i.screwL > i.stickT ? '. The screw goes through the stick into the frame, which also anchors the stick' : ''}`,
      ),
      '</ol>',
    );
    return o.join('');
  }

  o.push(
    `<p>The moulding already has its rebate, ${ft(i.lip)} wide and ${ft(i.rebateD)} deep. The pocket behind the lip is ${pocket}, so the ${mat ? 'stack' : 'panel'} drops in with about ${ft(i.play)} of play on each side. Measure the rebate on an offcut, and change the numbers at the top if it is different.</p>`,
    crossSection(plan),
    '<ol class="steps">',
    `<li><h3>Check the pocket</h3><p>With the frame face down, drop the ${fitItem(plan)} into the rebate. It should go in with a little play all round. If it is tight, sand or pare the rebate wall, not the ${fitItem(plan)}.</p></li>`,
    buttonsStep(plan, `screwed into the back of the moulding, with the pivot about ${ft(i.buttonHead / 2 + 1)} behind the rebate edge`, ''),
    '</ol>',
  );
  return o.join('');
}
