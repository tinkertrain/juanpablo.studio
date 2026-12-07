import { describe, it, expect } from 'vitest';
import { computePlan, type FramePlan } from '../../../../utils/frame/plan';
import { DEFAULTS, type FrameInputs } from '../../../../utils/frame/inputs';
import { stockLayoutSVG, trimSVG, cutSVG, sawSVG, mitreBoxSVG } from './cutting';
import { frontSVG, pieceSVG, foldSVG, pinSVG } from './frame';
import { crossSectionSVG, backViewSVG } from './rebate';
import { matFrontSVG, matBackSVG } from './mat';
import { partsSectionSVG, partsFrontSVG } from './parts';

const IN = 25.4;

function planFor(over: Partial<FrameInputs> = {}): FramePlan {
  const r = computePlan({ ...DEFAULTS, ...over });
  if (!r.ok) throw new Error(r.errors.map((e) => e.text).join(' '));
  return r.plan;
}

function allSVGs(plan: FramePlan): string[] {
  const placed = plan.stocks.flatMap((s) => s.pieces);
  return [
    ...plan.stocks.map((s, i) => stockLayoutSVG(s, i, plan)),
    trimSVG(plan.inputs.profile),
    trimSVG(plan.inputs.profile, true),
    mitreBoxSVG(plan.inputs.profile),
    ...placed.map((p) => cutSVG(p, plan)),
    sawSVG(),
    frontSVG(plan),
    pieceSVG(plan.pieces.w, plan, 'Top & bottom'),
    pieceSVG(plan.pieces.h, plan, 'Sides'),
    foldSVG(plan),
    pinSVG(plan),
    crossSectionSVG(plan),
    backViewSVG(plan),
    matFrontSVG(plan),
    matBackSVG(plan),
    partsSectionSVG(plan),
    partsFrontSVG(plan),
  ].filter(Boolean);
}

const isSVG = (s: string) => {
  expect(s.startsWith('<svg')).toBe(true);
  expect(s).toContain('role="img"');
  expect(s).toMatch(/aria-label="[^"]+"/);
  expect(s.endsWith('</svg>')).toBe(true);
};

describe('frame drawings', () => {
  const plan = planFor();
  const mat = planFor({ mode: 'mat', artW: 300, artH: 400 });

  it('returns complete SVGs from every builder', () => {
    const piece = plan.stocks[0].pieces[0];
    [
      stockLayoutSVG(plan.stocks[0], 0, plan),
      trimSVG('slat'),
      trimSVG('moulding'),
      trimSVG('moulding', true),
      mitreBoxSVG('slat'),
      mitreBoxSVG('moulding'),
      cutSVG(piece, plan),
      sawSVG(),
      frontSVG(plan),
      pieceSVG(plan.pieces.w, plan, 'All 4'),
      foldSVG(plan),
      pinSVG(plan),
      crossSectionSVG(plan),
      backViewSVG(plan),
      crossSectionSVG(mat),
      backViewSVG(mat),
      matFrontSVG(mat),
      matBackSVG(mat),
      partsSectionSVG(plan),
      partsFrontSVG(plan),
      partsSectionSVG(mat),
      partsFrontSVG(mat),
    ].forEach(isSVG);
  });

  it('skips the mat drawings without a mat', () => {
    expect(matFrontSVG(plan)).toBe('');
    expect(matBackSVG(plan)).toBe('');
  });

  it('labels the stock layout in the display unit', () => {
    expect(stockLayoutSVG(plan.stocks[0], 0, plan)).toContain('36.8 cm');
    const inch = planFor({ unit: 'in' });
    expect(stockLayoutSVG(inch.stocks[0], 0, inch)).toContain('14 1/2"');
  });

  it('draws moulding pieces with waste between them', () => {
    const m = planFor({ profile: 'moulding' });
    const svg = stockLayoutSVG(m.stocks[0], 0, m);
    expect(svg.match(/class="waste"/g)?.length).toBeGreaterThanOrEqual(2);
    expect(svg).toContain('along the back edge');
    expect(svg).not.toContain('front edge');
  });

  it('draws a waste triangle two face widths wide after a mitred end', () => {
    const square = /class="waste" points="([^"]+)"/.exec(trimSVG('moulding'))![1].split(' ');
    const mitred = /class="waste" points="([^"]+)"/.exec(trimSVG('moulding', true))![1].split(' ');
    const xs = (pts: string[]) => pts.map((p) => Number(p.split(',')[0]));
    const span = (pts: string[]) => Math.max(...xs(pts)) - Math.min(...xs(pts));
    expect(span(mitred)).toBe(2 * span(square));
    expect(trimSVG('moulding', true)).not.toContain('front edge');
  });

  it('labels the stack in the cross-section', () => {
    expect(crossSectionSVG(mat)).toContain('glass, 2 mm');
    const noGlass = crossSectionSVG(planFor({ mode: 'mat', glass: false }));
    expect(noGlass).toContain('passepartout, 1.4 mm');
    expect(noGlass).not.toMatch(/glass/i);
  });

  it('marks the border distances on the back of the mat', () => {
    const svg = matBackSVG(mat);
    expect(svg).toContain('6.5 cm');
    expect(svg).toContain('7.5 cm');
  });

  it('moves the front view labels below a frame too narrow to hold them', () => {
    const labelY = (svg: string, end: string) => Number(new RegExp(`y="([\\d.]+)"[^>]*>[^<]*${end}<`).exec(svg)![1]);
    const wide = frontSVG(plan);
    expect(labelY(wide, 'opening')).toBeLessThan(labelY(wide, 'outside'));
    const narrow = frontSVG(planFor({ artW: 100, artH: 600 }));
    expect(labelY(narrow, 'opening')).toBeGreaterThan(labelY(narrow, 'outside'));
    expect(labelY(narrow, '\\(dashed\\)')).toBeGreaterThan(labelY(narrow, 'outside'));
  });

  it('draws the moulding rebate wall at the rebate width and the stick at lip plus play', () => {
    expect(crossSectionSVG(planFor({ profile: 'moulding' }))).toMatch(/>6 mm<\/text>/);
    expect(crossSectionSVG(planFor({ profile: 'moulding' }))).not.toMatch(/>7 mm<\/text>/);
    expect(crossSectionSVG(plan)).toMatch(/>7 mm<\/text>/);
  });

  it('labels the moulding rows and measures its leftover on the back edge', () => {
    const svg = stockLayoutSVG(planFor({ profile: 'moulding' }).stocks[0], 0, planFor({ profile: 'moulding' }));
    expect(svg).toContain('>back (outer)<');
    expect(svg).toContain('>inner<');
    const leftoverY = Number(/y="([\d.]+)"[^>]*>leftover, about 25.7 cm</.exec(svg)![1]);
    const letterY = Number(/class="tb" x="[\d.]+" y="([\d.]+)"[^>]*>A</.exec(svg)![1]);
    expect(leftoverY).toBeLessThan(letterY);
  });

  it('describes the mat cutting direction as one option', () => {
    expect(matBackSVG(mat)).toContain('one possible cutting direction');
  });

  it('draws one turn button per count', () => {
    const svg = backViewSVG(plan);
    expect(svg.match(/class="btnl"/g)).toHaveLength(plan.buttons.total);
  });
});

describe('parts of the frame', () => {
  const labels = (svg: string) => Array.from(svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g), (m) => m[1]);
  const both = (over: Partial<FrameInputs>) => [...labels(partsSectionSVG(planFor(over))), ...labels(partsFrontSVG(planFor(over)))];

  it('names the flat slat parts after their fields', () => {
    expect(both({})).toEqual(
      expect.arrayContaining(['face width', 'wood thickness', 'overlap on the art', 'stick', 'stick thickness', 'turn button']),
    );
    expect(both({})).not.toContain('rebate width');
  });

  it('names the moulding rebate instead of the stick', () => {
    const all = both({ profile: 'moulding' });
    expect(all).toEqual(expect.arrayContaining(['face width', 'wood thickness', 'rebate width', 'rebate depth']));
    expect(all).not.toContain('stick');
    expect(all).not.toContain('overlap on the art');
  });

  it('shows where the filler would go when there is none', () => {
    expect(both({})).toEqual(expect.arrayContaining(['panel', 'filler (none)']));
    const filled = both({ fillerT: 3 });
    expect(filled).toContain('filler');
    expect(filled).not.toContain('filler (none)');
  });

  it('names the passepartout stack', () => {
    for (const profile of ['slat', 'moulding'] as const) {
      const all = both({ mode: 'mat', profile, artW: 300, artH: 400 });
      expect(all).toEqual(expect.arrayContaining(['glass', 'passepartout board', 'mounting board', 'backing', 'turn button']));
      expect(all).not.toContain('panel');
    }
  });

  it('leaves the glass out of a passepartout stack without it', () => {
    for (const profile of ['slat', 'moulding'] as const) {
      const plan = planFor({ mode: 'mat', profile, glass: false });
      const all = both({ mode: 'mat', profile, glass: false });
      expect(all).toEqual(expect.arrayContaining(['passepartout board', 'mounting board', 'backing']));
      expect(partsSectionSVG(plan) + partsFrontSVG(plan)).not.toMatch(/glass/i);
    }
  });
});

const CHAR: Record<string, number> = { t: 8.5, tc: 8.5, tm: 7.8, tb: 11.5 };
const SIZE: Record<string, number> = { t: 14, tc: 14, tm: 13, tb: 18 };

function textOutside(svg: string): string[] {
  const [, , w, h] = /viewBox="([^"]+)"/.exec(svg)![1].split(' ').map(Number);
  const out: string[] = [];
  for (const m of svg.matchAll(/<text ([^>]*)>([^<]*)<\/text>/g)) {
    const attr = (name: string) => new RegExp(`${name}="([^"]*)"`).exec(m[1])?.[1];
    const x = Number(attr('x'));
    const y = Number(attr('y'));
    const cls = attr('class') ?? 't';
    const anchor = attr('text-anchor') ?? 'start';
    const width = m[2].replace(/&\w+;/g, '_').length * CHAR[cls];
    const left = anchor === 'start' ? x : anchor === 'middle' ? x - width / 2 : x - width;
    const fits =
      x >= 0 && x <= w && left >= 0 && left + width <= w && y - 0.75 * SIZE[cls] >= 0 && y <= h;
    if (!fits) out.push(`${m[2]} (x ${x}, y ${y}, in ${w} × ${h})`);
  }
  return out;
}

type Box = { label: string; x0: number; x1: number; y0: number; y1: number };

function textBoxes(svg: string): Box[] {
  return Array.from(svg.matchAll(/<text ([^>]*)>([^<]*)<\/text>/g), (m) => {
    const attr = (name: string) => new RegExp(`${name}="([^"]*)"`).exec(m[1])?.[1];
    const x = Number(attr('x'));
    const y = Number(attr('y'));
    const cls = attr('class') ?? 't';
    const anchor = attr('text-anchor') ?? 'start';
    const width = m[2].replace(/&\w+;/g, '_').length * CHAR[cls];
    const x0 = anchor === 'start' ? x : anchor === 'middle' ? x - width / 2 : x - width;
    return { label: m[2], x0, x1: x0 + width, y0: y - 0.75 * SIZE[cls], y1: y + 0.25 * SIZE[cls] };
  });
}

function textOverlaps(svg: string): string[] {
  const boxes = textBoxes(svg);
  const out: string[] = [];
  boxes.forEach((a, k) =>
    boxes.slice(k + 1).forEach((b) => {
      if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) out.push(`${a.label} / ${b.label}`);
    }),
  );
  return out;
}

describe('frame drawing labels', () => {
  const plans: Record<string, Partial<FrameInputs>> = {
    default: {},
    'inch 40 × 30': { unit: 'in', artW: 400, artH: 300 },
    'inch 40" × 30" on 8 ft stock': { unit: 'in', artW: 40 * IN, artH: 30 * IN, stockL: 96 * IN },
    'mat 30 × 40': { mode: 'mat', artW: 300, artH: 400 },
    'mat inch moulding': { mode: 'mat', unit: 'in', profile: 'moulding', artW: 8 * IN, artH: 10 * IN },
    'moulding wide face': { profile: 'moulding', faceW: 80, woodT: 35, rebateD: 15 },
    'small panel': { artW: 60, artH: 90, panelT: 3, fillerT: 2 },
    'narrow slat, wide stick': { faceW: 25, lip: 5, stickW: 18, stickT: 15 },
    'wide slat, thin wood': { faceW: 200, woodT: 10, stickT: 5, fillerT: 4 },
    'mat moulding wide face': { mode: 'mat', profile: 'moulding', faceW: 120, woodT: 40, rebateD: 25 },
    'mat without glass': { mode: 'mat', glass: false, artW: 300, artH: 400 },
    'mat inch moulding without glass': { mode: 'mat', unit: 'in', profile: 'moulding', glass: false, artW: 8 * IN, artH: 10 * IN },
  };

  for (const [name, over] of Object.entries(plans)) {
    it(`fit inside the viewBox: ${name}`, () => {
      for (const svg of allSVGs(planFor(over))) {
        expect(svg).not.toContain('NaN');
        expect(textOutside(svg)).toEqual([]);
      }
      const plan = planFor(over);
      for (const svg of [partsSectionSVG(plan), partsFrontSVG(plan)]) expect(textOverlaps(svg)).toEqual([]);
    });
  }
});
