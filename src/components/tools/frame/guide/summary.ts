import type { FramePlan } from '../../../../utils/frame/plan';
import type { Message } from '../../../../utils/frame/checks';
import { formatLength, formatThin } from '../../../../utils/frame/units';
import { USEFUL_LEFTOVER } from '../svg/cutting';

/** A drawing with an optional caption. */
export function fig(svg: string, cap = '', small = false): string {
  const c = cap ? `<p class="cap">${cap}</p>` : '';
  return `<div class="fig${small ? ' small' : ''}">${svg}${c}</div>`;
}

/** Formatters for lengths (cm or inches) and thin sizes (mm or inches) in the plan's unit. */
export function units(plan: FramePlan) {
  const u = plan.inputs.unit;
  return { fl: (mm: number) => formatLength(mm, u), ft: (mm: number) => formatThin(mm, u) };
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const isSquare = (plan: FramePlan) => Math.abs(plan.closes.w - plan.closes.h) < 0.5;

export const isSlat = (plan: FramePlan) => plan.inputs.profile === 'slat';

export const hasGlass = (plan: FramePlan) => plan.inputs.mode === 'mat' && plan.inputs.glass;

export { noun } from '../svg/frame';

/** Name of one stock: "slat" or "length of moulding". */
export const stockName = (plan: FramePlan, n = 1) =>
  isSlat(plan) ? (n === 1 ? 'slat' : 'slats') : n === 1 ? 'length of moulding' : 'lengths of moulding';

/** Title of one stock in the layouts and cutting steps. */
export const stockTitle = (plan: FramePlan, index: number) => `${isSlat(plan) ? 'Slat' : 'Moulding'} ${index + 1}`;

export const usefulLeftovers = (plan: FramePlan) =>
  plan.stocks.map((s) => s.leftover).filter((x) => x >= USEFUL_LEFTOVER);

/** Validation and check messages, one paragraph each. */
export function renderMessages(messages: Message[]): string {
  return messages.map((m) => `<p class="msg-${m.level}">${m.text}</p>`).join('');
}

const num = (value: string, label: string) => `<div><b>${value}</b><span>${label}</span></div>`;

/** Stock count, piece lengths, leftovers and, in mat mode, the board and window. */
export function renderSummary(plan: FramePlan): string {
  const { fl } = units(plan);
  const { w, h } = plan.pieces;
  const n = plan.stocks.length;
  const cells = [num(plural(n, stockName(plan), stockName(plan, 2)), 'for 4 pieces')];

  if (isSquare(plan)) {
    cells.push(num(fl(w.outer), 'outer edge of every piece'), num(fl(w.inner), 'inner edge of every piece'));
  } else {
    cells.push(
      num(`${fl(w.outer)} / ${fl(w.inner)}`, 'top and bottom pieces, outer / inner'),
      num(`${fl(h.outer)} / ${fl(h.inner)}`, 'side pieces, outer / inner'),
    );
  }

  const lefts = usefulLeftovers(plan);
  cells.push(
    lefts.length
      ? num(plural(lefts.length, 'leftover', 'leftovers'), lefts.map((x) => `about ${fl(x)}`).join(', '))
      : num('No leftovers', 'only small offcuts'),
  );

  if (plan.mat) {
    const { outer, window } = plan.mat;
    cells.push(
      num(`${fl(outer.w)} × ${fl(outer.h)}`, 'passepartout board'),
      num(`${fl(window.w)} × ${fl(window.h)}`, 'window'),
    );
  }
  return `<h2>The numbers</h2><div class="nums">${cells.join('')}</div>`;
}
