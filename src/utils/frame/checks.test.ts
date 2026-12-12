import { describe, it, expect } from 'vitest';
import { validateInputs, stackCheck, stackLayers, turnButtons, borderMessages } from './checks';
import { DEFAULTS } from './inputs';

describe('validateInputs', () => {
  it('reports range and fit errors', () => {
    expect(validateInputs(DEFAULTS)).toEqual([]);
    expect(validateInputs({ ...DEFAULTS, artW: 10 })[0]).toMatchObject({ level: 'error', field: 'artW' });
    expect(validateInputs({ ...DEFAULTS, faceW: 14 }).some((m) => m.text.includes('stick'))).toBe(true);
    expect(validateInputs({ ...DEFAULTS, profile: 'moulding', faceW: 15 })).toEqual([]);
  });

  it('errors when the moulding rebate is as deep as the wood', () => {
    expect(validateInputs({ ...DEFAULTS, profile: 'moulding', rebateD: 20 })).toContainEqual(
      expect.objectContaining({ level: 'error', field: 'rebateD' }),
    );
    expect(validateInputs({ ...DEFAULTS, rebateD: 20 })).toEqual([]);
  });

  it('errors when the moulding rebate is no wider than the play', () => {
    expect(validateInputs({ ...DEFAULTS, profile: 'moulding', lip: 6, play: 6 })).toContainEqual(
      expect.objectContaining({ level: 'error', field: 'lip' }),
    );
    expect(validateInputs({ ...DEFAULTS, profile: 'moulding', lip: 6, play: 5 })).toEqual([]);
    expect(validateInputs({ ...DEFAULTS, lip: 6, play: 8 })).toEqual([]);
  });

  it('errors when a flat slat has no overlap', () => {
    expect(validateInputs({ ...DEFAULTS, lip: 0 })).toContainEqual({
      level: 'error',
      field: 'lip',
      text: 'The overlap must be larger than 0, or the frame will not hold the work.',
    });
    expect(validateInputs({ ...DEFAULTS, lip: 0.5 })).toEqual([]);
  });

  it('errors when the lip covers the face', () => {
    expect(validateInputs({ ...DEFAULTS, lip: 40 })).toContainEqual(
      expect.objectContaining({ level: 'error', field: 'lip' }),
    );
  });
});

describe('stackLayers', () => {
  it('lists the sheets in the pocket front first', () => {
    const keys = (over: Partial<typeof DEFAULTS>) => stackLayers({ ...DEFAULTS, ...over }).map((l) => l.key);
    expect(stackLayers({ ...DEFAULTS, mode: 'mat' }).map((l) => l.name)).toEqual([
      'glass',
      'passepartout',
      'mounting board',
      'backing',
    ]);
    expect(keys({ mode: 'mat', glass: false })).toEqual(['matT', 'mountT', 'backingT']);
    expect(keys({ fillerT: 0 })).toEqual(['panelT']);
    expect(stackLayers({ ...DEFAULTS, fillerT: 3 })[1]).toEqual({ key: 'fillerT', name: 'filler', t: 3 });
  });
});

describe('stackCheck', () => {
  it('classifies the stack against the pocket', () => {
    const panel = stackCheck(DEFAULTS);
    expect(panel).toMatchObject({ total: 5, pocket: 10, outcome: 'low', filler: 5 });
    expect(panel.message.text).toBe(
      'Add about 5 mm of foam board or card behind the panel, so the turn buttons press on it.',
    );
    expect(stackCheck({ ...DEFAULTS, fillerT: 5 }).outcome).toBe('flush');
    expect(stackCheck({ ...DEFAULTS, mode: 'mat' })).toMatchObject({ outcome: 'flush' });
    expect(stackCheck({ ...DEFAULTS, mode: 'mat', backingT: 6 }).outcome).toBe('proud');
    expect(stackCheck({ ...DEFAULTS, mode: 'mat', profile: 'moulding', rebateD: 15 }).outcome).toBe('low');
  });

  it('leaves the glass out of a passepartout stack without it', () => {
    const noGlass = stackCheck({ ...DEFAULTS, mode: 'mat', glass: false });
    expect(noGlass.total).toBeCloseTo(7.8, 5);
    expect(noGlass.outcome).toBe('low');
    expect(noGlass.message.text).toContain('The stack is 7.8 mm');
    expect(noGlass.message.text).toContain('Add a spacer behind the foam');
    const proud = stackCheck({ ...DEFAULTS, mode: 'mat', glass: false, backingT: 2, mountT: 9 });
    expect(proud.outcome).toBe('proud');
    expect(proud.message.text).not.toMatch(/glass/i);
    expect(stackCheck({ ...DEFAULTS, glass: false })).toEqual(stackCheck(DEFAULTS));
  });

  it('suggests a fix for a proud panel that fits its setup', () => {
    const fix = (over: Partial<typeof DEFAULTS>) => stackCheck({ ...DEFAULTS, panelT: 12, ...over }).message.text;
    expect(fix({ fillerT: 2 })).toContain('Use a thinner filler or none.');
    expect(fix({})).toContain('Use thicker sticks.');
    expect(fix({ profile: 'moulding' })).toContain('Use a moulding with a deeper rebate.');
    expect(fix({ profile: 'moulding' })).not.toContain('filler');
  });
});

describe('turnButtons', () => {
  it('counts buttons and flags short reach or long screws', () => {
    const tb = turnButtons(DEFAULTS, { w: 300, h: 300 });
    expect(tb).toMatchObject({ reach: 15.5, overlap: 10.5, pilot: 1.5, perTopBottom: 1, perSide: 1, total: 4, messages: [] });
    expect(turnButtons(DEFAULTS, { w: 900, h: 300 }).perTopBottom).toBe(3);
    expect(tb.pivot).toBe(DEFAULTS.lip + DEFAULTS.play + DEFAULTS.stickW / 2);
    expect(turnButtons({ ...DEFAULTS, profile: 'moulding' }, { w: 300, h: 300 }).pivot).toBe(DEFAULTS.lip + DEFAULTS.buttonHead / 2 + 1);
    expect(turnButtons({ ...DEFAULTS, buttonL: 12 }, { w: 300, h: 300 }).messages[0].level).toBe('warn');
    expect(turnButtons({ ...DEFAULTS, profile: 'moulding', screwL: 25 }, { w: 300, h: 300 }).messages[0].level).toBe('warn');
  });
});

describe('borderMessages', () => {
  it('warns about borders hidden by the frame', () => {
    expect(borderMessages({ top: 6, side: 65, bottom: 75 }, 6, 'cm')).toHaveLength(1);
    expect(borderMessages({ top: 65, side: 65, bottom: 75 }, 6, 'cm')).toEqual([]);
  });
});
