import type { FramePlan } from '../../../../utils/frame/plan';
import { partsFrontSVG, partsSectionSVG } from '../svg/parts';
import { fig, isSlat, noun } from './summary';

/** The cross-section and the front corner, each part named after its field in the form. */
export function renderParts(plan: FramePlan): string {
  const edge = isSlat(plan)
    ? `The dashed line is the edge of the ${noun(plan)}, hidden behind the frame.`
    : `The dashed line is the rebate wall, hidden behind the frame. The ${noun(plan)} stops short of it by the play.`;
  return (
    fig(partsSectionSVG(plan), 'One edge, cut through, to scale. The frame lies face down, so its front is at the bottom.') +
    fig(partsFrontSVG(plan), `The top left corner from the front. ${edge}`, true)
  );
}
