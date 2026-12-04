import type { Unit, Kind } from './units';

export type Mode = 'panel' | 'mat';
export type Profile = 'slat' | 'moulding';
export type BorderMode = 'suggested' | 'manual';
export type SizeSystem = 'metric' | 'imperial';

export interface FrameInputs {
  unit: Unit;
  mode: Mode;
  profile: Profile;
  borderMode: BorderMode;
  bottomWeight: boolean;
  snap: boolean;
  standardSizes: SizeSystem;
  artW: number;
  artH: number;
  panelT: number;
  fillerT: number;
  stockL: number;
  faceW: number;
  woodT: number;
  lip: number;
  rebateD: number;
  stickW: number;
  stickT: number;
  kerf: number;
  play: number;
  safety: number;
  matOverlap: number;
  borderTop: number;
  borderSide: number;
  borderBottom: number;
  glassT: number;
  matT: number;
  mountT: number;
  backingT: number;
  buttonL: number;
  buttonHead: number;
  screwD: number;
  screwL: number;
}

export type NumericKey = {
  [K in keyof FrameInputs]: FrameInputs[K] extends number ? K : never;
}[keyof FrameInputs];

interface Field {
  label: string;
  kind: Kind;
  min: number;
  max: number;
}

const length = (label: string, min = 0, max = 5000): Field => ({ label, kind: 'length', min, max });
const thin = (label: string, max = 100): Field => ({ label, kind: 'thin', min: 0, max });

/** Label, unit kind and allowed range (mm) for every numeric input. */
export const FIELDS: Record<NumericKey, Field> = {
  artW: length('Width', 50, 3000),
  artH: length('Height', 50, 3000),
  panelT: thin('Panel thickness'),
  fillerT: thin('Filler thickness'),
  stockL: length('Stock length'),
  faceW: length('Face width', 10, 200),
  woodT: thin('Wood thickness'),
  lip: thin('Overlap'),
  rebateD: thin('Rebate depth'),
  stickW: thin('Stick width'),
  stickT: thin('Stick thickness'),
  kerf: thin('Saw kerf', 20),
  play: thin('Play', 20),
  safety: thin('Safety', 20),
  matOverlap: thin('Mat overlap'),
  borderTop: length('Top border'),
  borderSide: length('Side border'),
  borderBottom: length('Bottom border'),
  glassT: thin('Glass'),
  matT: thin('Mat board'),
  mountT: thin('Mounting board'),
  backingT: thin('Backing'),
  buttonL: thin('Button length'),
  buttonHead: thin('Button head'),
  screwD: thin('Screw diameter'),
  screwL: thin('Screw length'),
};

const panel = (i: FrameInputs) => i.mode === 'panel';
const mat = (i: FrameInputs) => i.mode === 'mat';
const manual = (i: FrameInputs) => i.mode === 'mat' && i.borderMode === 'manual';
const slat = (i: FrameInputs) => i.profile === 'slat';
const moulding = (i: FrameInputs) => i.profile === 'moulding';

const ONLY: Partial<Record<NumericKey, (i: FrameInputs) => boolean>> = {
  panelT: panel,
  fillerT: panel,
  rebateD: moulding,
  stickW: slat,
  stickT: slat,
  matOverlap: mat,
  borderTop: manual,
  borderSide: manual,
  borderBottom: manual,
  glassT: mat,
  matT: mat,
  mountT: mat,
  backingT: mat,
};

/** The numeric fields the current mode, profile and border mode use, in FIELDS order. The form shows only these. */
export function applicableFields(i: FrameInputs): NumericKey[] {
  return (Object.keys(FIELDS) as NumericKey[]).filter((key) => ONLY[key]?.(i) ?? true);
}

export const DEFAULTS: FrameInputs = {
  unit: 'cm',
  mode: 'panel',
  profile: 'slat',
  borderMode: 'suggested',
  bottomWeight: true,
  snap: false,
  standardSizes: 'metric',
  artW: 300,
  artH: 300,
  panelT: 5,
  fillerT: 0,
  stockL: 1000,
  faceW: 40,
  woodT: 20,
  lip: 6,
  rebateD: 10,
  stickW: 10,
  stickT: 10,
  kerf: 1.5,
  play: 1,
  safety: 5,
  matOverlap: 4,
  borderTop: 65,
  borderSide: 65,
  borderBottom: 75,
  glassT: 2,
  matT: 1.4,
  mountT: 1.4,
  backingT: 5,
  buttonL: 20,
  buttonHead: 9,
  screwD: 2.5,
  screwL: 8,
};

export const STORAGE_KEY = 'tools.frame.v1';

const ENUMS: Record<string, readonly string[]> = {
  unit: ['cm', 'in'],
  mode: ['panel', 'mat'],
  profile: ['slat', 'moulding'],
  borderMode: ['suggested', 'manual'],
  standardSizes: ['metric', 'imperial'],
};

const BOOLEANS = new Set<string>(['bottomWeight', 'snap']);

const KEYS = Object.keys(DEFAULTS) as (keyof FrameInputs)[];

const round1 = (n: number) => Math.round(n * 10) / 10;

function serialize(value: FrameInputs[keyof FrameInputs]): string {
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (typeof value === 'number') return String(round1(value));
  return value;
}

/**
 * Query string (no leading "?") holding the unit and the values that differ from DEFAULTS.
 * The unit is always written so that a link to a default frame still overrides the recipient's saved frame.
 */
export function toQuery(i: FrameInputs): string {
  const params = new URLSearchParams();
  for (const key of KEYS) {
    const value = key in FIELDS ? round1(i[key] as number) : i[key];
    if (key === 'unit' || value !== DEFAULTS[key]) params.set(key, serialize(value));
  }
  return params.toString();
}

function parseValue(key: keyof FrameInputs, raw: string): FrameInputs[keyof FrameInputs] | undefined {
  if (BOOLEANS.has(key)) {
    if (raw === '1') return true;
    if (raw === '0') return false;
    return undefined;
  }
  if (key in ENUMS) return ENUMS[key].includes(raw) ? (raw as FrameInputs[typeof key]) : undefined;
  if (!/^\d+(\.\d+)?$/.test(raw)) return undefined;
  const n = round1(Number(raw));
  return Number.isFinite(n) ? n : undefined;
}

/**
 * Inputs from a query, with unknown keys ignored and unreadable values defaulted per key.
 * Out-of-range numbers are kept, so validateInputs reports them again after a reload.
 */
export function fromQuery(q: URLSearchParams): FrameInputs {
  const result: Record<string, unknown> = { ...DEFAULTS };
  for (const key of KEYS) {
    const raw = q.get(key);
    if (raw === null) continue;
    const parsed = parseValue(key, raw);
    if (parsed !== undefined) result[key] = parsed;
  }
  return result as unknown as FrameInputs;
}
