import { describe, it, expect } from 'vitest';
import { DEFAULTS, FIELDS, STORAGE_KEY, applicableFields, hintFor, labelFor, toQuery, fromQuery, type NumericKey } from './inputs';

describe('frame inputs', () => {
  it('uses defaults for an empty query and omits defaults except the unit', () => {
    expect(fromQuery(new URLSearchParams(''))).toEqual(DEFAULTS);
    expect(toQuery(DEFAULTS)).toBe('unit=cm');
    expect(fromQuery(new URLSearchParams(toQuery(DEFAULTS)))).toEqual(DEFAULTS);
  });

  it('round-trips non-default values', () => {
    const i = { ...DEFAULTS, artW: 400, mode: 'mat' as const, unit: 'in' as const };
    expect(fromQuery(new URLSearchParams(toQuery(i)))).toEqual(i);
  });

  it('falls back per key on bad values', () => {
    expect(
      fromQuery(new URLSearchParams('artW=abc&artH=-5&mode=boat&kerf=&faceW=Infinity&woodT=NaN&lip=1e3')),
    ).toEqual(DEFAULTS);
    expect(fromQuery(new URLSearchParams(`stockL=${'9'.repeat(400)}`)).stockL).toBe(DEFAULTS.stockL);
    expect(fromQuery(new URLSearchParams('artW=400&mode=boat')).artW).toBe(400);
  });

  it('keeps out-of-range numbers so the range error shows again', () => {
    const i = fromQuery(new URLSearchParams('kerf=99&artW=10&stickW=0'));
    expect(i).toMatchObject({ kerf: 99, artW: 10, stickW: 0 });
  });

  it('ignores unknown keys', () => {
    expect(fromQuery(new URLSearchParams('artW=400&unknown=1')).artW).toBe(400);
  });

  it('round-trips the standard size list and rejects unknown ones', () => {
    expect(DEFAULTS.standardSizes).toBe('metric');
    expect(fromQuery(new URLSearchParams('standardSizes=imperial')).standardSizes).toBe('imperial');
    expect(fromQuery(new URLSearchParams('standardSizes=paper')).standardSizes).toBe('metric');
  });

  it('parses booleans as 1 or 0 only', () => {
    expect(fromQuery(new URLSearchParams('snap=1')).snap).toBe(true);
    expect(fromQuery(new URLSearchParams('bottomWeight=0')).bottomWeight).toBe(false);
    expect(fromQuery(new URLSearchParams('snap=true')).snap).toBe(false);
  });

  it('round-trips the glass option as 1 or 0, written only when off', () => {
    expect(DEFAULTS.glass).toBe(true);
    const i = { ...DEFAULTS, mode: 'mat' as const, glass: false };
    expect(toQuery(i)).toBe('unit=cm&mode=mat&glass=0');
    expect(fromQuery(new URLSearchParams(toQuery(i)))).toEqual(i);
    expect(fromQuery(new URLSearchParams('glass=1')).glass).toBe(true);
    expect(fromQuery(new URLSearchParams('glass=no')).glass).toBe(true);
  });

  it('serializes in interface order with one decimal and no trailing .0', () => {
    const i = { ...DEFAULTS, kerf: 2.25, artW: 400, mode: 'mat' as const, snap: true };
    expect(toQuery(i)).toBe('unit=cm&mode=mat&snap=1&artW=400&kerf=2.3');
  });

  it('exposes the storage key and field metadata', () => {
    expect(STORAGE_KEY).toBe('tools.frame.v1');
    expect(FIELDS.artW).toMatchObject({ kind: 'length', min: 50, max: 3000 });
    expect(FIELDS.kerf).toMatchObject({ kind: 'thin', min: 0, max: 20 });
  });

  it('lists the fields that apply to the current setup', () => {
    const panel = applicableFields(DEFAULTS);
    expect(panel).toEqual(expect.arrayContaining(['artW', 'panelT', 'fillerT', 'stickW', 'stickT', 'lip', 'kerf', 'screwL']));
    for (const key of ['rebateD', 'matOverlap', 'glassT', 'borderTop'] as const) expect(panel).not.toContain(key);

    const mat = applicableFields({ ...DEFAULTS, mode: 'mat', profile: 'moulding' });
    expect(mat).toEqual(expect.arrayContaining(['matOverlap', 'glassT', 'matT', 'mountT', 'backingT', 'rebateD']));
    for (const key of ['panelT', 'fillerT', 'stickW', 'stickT', 'borderTop'] as const) expect(mat).not.toContain(key);

    const manual = applicableFields({ ...DEFAULTS, mode: 'mat', borderMode: 'manual' });
    expect(manual).toEqual(expect.arrayContaining(['borderTop', 'borderSide', 'borderBottom']));
    expect(applicableFields({ ...DEFAULTS, borderMode: 'manual' })).not.toContain('borderTop');

    const noGlass = applicableFields({ ...DEFAULTS, mode: 'mat', glass: false });
    expect(noGlass).not.toContain('glassT');
    expect(noGlass).toEqual(expect.arrayContaining(['matT', 'mountT', 'backingT']));
    expect(applicableFields({ ...DEFAULTS, glass: false })).toEqual(panel);
  });

  it('has a one-line hint for every field, and the lip label and hint follow the profile', () => {
    for (const key of Object.keys(FIELDS) as NumericKey[]) {
      for (const profile of ['slat', 'moulding'] as const) {
        expect(hintFor(key, profile)).toMatch(/^[A-Z0-9].+\.$/);
        expect(hintFor(key, profile)).not.toMatch(/[\u2013\u2014\n]/);
      }
    }
    expect(hintFor('bottomWeight', 'slat')).toContain('bottom border');
    expect(hintFor('glass', 'slat')).toBe('Untick it for a varnished painting that needs no glass in front.');
    expect(labelFor('lip', 'slat')).toBe('Overlap on the art');
    expect(labelFor('lip', 'moulding')).toBe('Rebate width');
    expect(hintFor('lip', 'slat')).not.toBe(hintFor('lip', 'moulding'));
    expect(hintFor('faceW', 'slat')).toBe(hintFor('faceW', 'moulding'));
  });
});
