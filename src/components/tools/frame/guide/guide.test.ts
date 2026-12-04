import { describe, it, expect } from 'vitest';
import { computePlan, type FramePlan } from '../../../../utils/frame/plan';
import { DEFAULTS, type FrameInputs } from '../../../../utils/frame/inputs';
import { renderMessages, renderSummary } from './summary';
import { renderMatSection } from './mat';
import { renderLayouts, renderSteps } from './cutting';
import { renderRebate } from './rebate';
import { renderAssembly, renderLeftovers, renderWhatIUse } from './finish';

function planFor(over: Partial<FrameInputs> = {}): FramePlan {
  const r = computePlan({ ...DEFAULTS, ...over });
  if (!r.ok) throw new Error(r.errors.map((e) => e.text).join(' '));
  return r.plan;
}

const sections = (plan: FramePlan) => ({
  messages: renderMessages(plan.messages),
  summary: renderSummary(plan),
  mat: renderMatSection(plan),
  layouts: renderLayouts(plan),
  steps: renderSteps(plan),
  rebate: renderRebate(plan),
  assembly: renderAssembly(plan),
  leftovers: renderLeftovers(plan),
});

const PLANS: Record<string, Partial<FrameInputs>> = {
  default: {},
  moulding: { profile: 'moulding' },
  mat: { mode: 'mat', artW: 300, artH: 400 },
  'mat moulding inch': { mode: 'mat', profile: 'moulding', unit: 'in', artW: 203.2, artH: 254 },
  'small panel with filler': { artW: 120, artH: 180, fillerT: 5 },
};

describe('frame guide', () => {
  const plan = planFor();

  it('walks through every cut with its slot and length', () => {
    const steps = renderSteps(plan);
    expect(steps).toContain('Piece A');
    expect(steps).toContain('slot 2');
    expect(steps).toContain('36.8 cm');
    expect(steps).toContain('/tools/mitre-sanding-jig');
  });

  it('cuts flat slat pieces in alternating slots along the long edge', () => {
    const steps = renderSteps(plan);
    const cut = (letter: string) =>
      new RegExp(`<strong>Piece ${letter}, in slot (\\d)\\.</strong>[^]*?along the (\\w+) edge and make a tick`).exec(steps);
    expect(cut('A')?.slice(1)).toEqual(['2', 'front']);
    expect(cut('B')?.slice(1)).toEqual(['1', 'back']);
  });

  it('starts every moulding piece in slot 2 and ends it in slot 1, along the back edge', () => {
    const m = planFor({ profile: 'moulding' });
    const steps = renderSteps(m);
    const letters = m.stocks.flatMap((s) => s.pieces.map((p) => p.letter));
    expect(letters).toHaveLength(4);
    for (const letter of letters) {
      const piece = new RegExp(
        `<strong>Piece ${letter}[^<]*, start cut in slot (\\d)\\.</strong>[^]*?<strong>End cut in slot (\\d)\\.</strong>[^]*?along the (\\w+) edge and make a tick`,
      ).exec(steps);
      expect(piece?.slice(1)).toEqual(['2', '1', 'back']);
    }
    const afterMitre = steps.match(/after the mitred end of the last piece/g) ?? [];
    expect(afterMitre).toHaveLength(letters.length - m.stocks.length);
  });

  it('explains the moulding opening from the rebate and the play', () => {
    const layouts = renderLayouts(planFor({ profile: 'moulding' }));
    expect(layouts).toContain('With 5 mm of frame overlapping each edge (the 6 mm rebate less 1 mm of play)');
    expect(layouts).toContain('<strong>29.0 cm</strong>');
    expect(layouts).toContain('<strong>37.0 cm</strong>');
  });

  it('keeps the safety margin out of a leftover piece', () => {
    const at = (safety: number) => /up to about ([^<]+?) outside/.exec(renderLeftovers(planFor({ safety })))?.[1];
    expect(at(5)).not.toBe(at(15));
  });

  it('measures moulding along the back edge', () => {
    const steps = renderSteps(planFor({ profile: 'moulding' }));
    expect(steps).toContain('back edge');
    expect(steps).not.toContain('front edge');
  });

  it('adds the mat section only in mat mode', () => {
    expect(renderMatSection(plan)).toBe('');
    expect(renderMatSection(planFor({ mode: 'mat' }))).toContain('bevel');
  });

  it('places the sticks for flat slats and skips them for moulding', () => {
    expect(renderRebate(plan)).toContain('7 mm');
    expect(renderRebate(planFor({ profile: 'moulding' }))).not.toContain('Glue the sticks');
  });

  it('renders each message with its level and nothing for none', () => {
    expect(renderMessages([])).toBe('');
    const html = renderMessages([
      { level: 'error', text: 'a' },
      { level: 'warn', text: 'b' },
      { level: 'ok', text: 'c' },
    ]);
    expect(html).toContain('<p class="msg-error">a</p>');
    expect(html).toContain('<p class="msg-warn">b</p>');
    expect(html).toContain('<p class="msg-ok">c</p>');
  });

  it('starts each section with a heading', () => {
    const { messages, ...rest } = sections(planFor({ mode: 'mat' }));
    for (const html of [...Object.values(rest), renderWhatIUse()]) {
      expect(html.startsWith('<h2>')).toBe(true);
    }
  });

  it('names brands only in the list of what I use', () => {
    for (const over of Object.values(PLANS)) {
      for (const html of Object.values(sections(planFor(over)))) {
        expect(html).not.toMatch(/Stanley|Vinavil|Aguaplast|Olfa|Logan/);
      }
    }
    expect(renderWhatIUse()).toContain('Stanley');
  });

  it('uses no em dashes and no NaN', () => {
    for (const over of Object.values(PLANS)) {
      for (const html of Object.values(sections(planFor(over)))) {
        expect(html).not.toContain('—');
        expect(html).not.toContain('NaN');
        expect(html).not.toContain('undefined');
      }
    }
    expect(renderWhatIUse()).not.toContain('—');
  });
});
