import { describe, it, expect } from 'vitest';
import { computePlan, type FramePlan } from '../../../../utils/frame/plan';
import { DEFAULTS, type FrameInputs } from '../../../../utils/frame/inputs';
import { renderMessages, renderSummary } from './summary';
import { renderMatSection } from './mat';
import { renderLayouts, renderSteps } from './cutting';
import { renderRebate } from './rebate';
import { renderAssembly, renderLeftovers, renderWhatIUse } from './finish';
import { renderParts } from './parts';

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
  parts: renderParts(plan),
});

const PLANS: Record<string, Partial<FrameInputs>> = {
  default: {},
  moulding: { profile: 'moulding' },
  mat: { mode: 'mat', artW: 300, artH: 400 },
  'mat moulding inch': { mode: 'mat', profile: 'moulding', unit: 'in', artW: 203.2, artH: 254 },
  'small panel with filler': { artW: 120, artH: 180, fillerT: 5 },
  'mat without glass': { mode: 'mat', glass: false },
  'mat moulding without glass': { mode: 'mat', profile: 'moulding', glass: false, snap: true },
};

describe('frame guide', () => {
  const plan = planFor();

  it('walks through every cut with its slot and length', () => {
    const steps = renderSteps(plan);
    expect(steps).toContain('Piece A');
    expect(steps).toContain('slot 2');
    expect(steps).toContain('37.2 cm');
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
    expect(layouts).toContain('With 3 mm of frame overlapping each edge (the 4 mm rebate less 1 mm of play)');
    expect(layouts).toContain('<strong>29.4 cm</strong>');
    expect(layouts).toContain('<strong>37.4 cm</strong>');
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
    expect(renderRebate(plan)).toContain('5 mm in from the inner edge');
    expect(renderRebate(planFor({ profile: 'moulding' }))).not.toContain('Glue the sticks');
  });

  it('leaves the glass out of a passepartout without it', () => {
    for (const profile of ['slat', 'moulding'] as const) {
      const all = Object.values(sections(planFor({ mode: 'mat', profile, glass: false, snap: true }))).join('');
      expect(all).not.toMatch(/glass/i);
    }
    const noGlass = planFor({ mode: 'mat', glass: false });
    expect(renderSteps(noGlass)).toContain('Mounting board, 1.4 mm thick');
    expect(renderAssembly(noGlass)).toContain('Drop in the closed passepartout and mounting board');
    expect(renderAssembly(noGlass)).toContain('The mounting board and backing');
    expect(renderRebate(noGlass)).toContain('The passepartout rests on the bare strip');

    const glass = Object.values(sections(planFor({ mode: 'mat', snap: true }))).join('');
    for (const text of ['Glass, ', 'Clean the glass', 'Drop in the glass', 'The glass rests', 'so glass and boards']) {
      expect(glass).toContain(text);
    }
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
    const { messages, parts, ...rest } = sections(planFor({ mode: 'mat' }));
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
