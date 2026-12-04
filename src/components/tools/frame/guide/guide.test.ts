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
