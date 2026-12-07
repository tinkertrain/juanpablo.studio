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
  glass: boolean;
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
  matT: thin('Passepartout board'),
  mountT: thin('Mounting board'),
  backingT: thin('Backing'),
  buttonL: thin('Button length'),
  buttonHead: thin('Button head'),
  screwD: thin('Screw diameter'),
  screwL: thin('Screw length'),
};

/** The form label, which for the lip depends on the profile. */
export function labelFor(key: NumericKey, profile: Profile): string {
  if (key !== 'lip') return FIELDS[key].label;
  return profile === 'slat' ? 'Overlap on the art' : 'Rebate width';
}

export type Toggle = 'bottomWeight' | 'snap' | 'glass';

/** The one-line explanation shown under each input. The lip has one per profile. */
export const HINTS: Record<Exclude<NumericKey, 'lip'> | Toggle, string> & { lip: Record<Profile, string> } = {
  artW: 'Measure the work itself, not the size it was sold as.',
  artH: 'Measure the work itself, not the size it was sold as.',
  panelT: 'How thick the painted panel is.',
  fillerT: 'Foam board or card behind the panel, so the turn buttons press on it. 0 if you add none.',
  stockL: 'The length of each slat or moulding you buy.',
  faceW: 'How wide the wood looks from the front.',
  woodT: 'How deep the wood is, from front to back.',
  lip: {
    slat: 'How far the frame covers the edge of the work on each side.',
    moulding: 'The width of the step cut into the back of the moulding. The frame covers the work by this much, less the play.',
  },
  rebateD: 'The depth of that step. The work and its boards sit in it.',
  stickW: 'Square sticks glued to the back make the pocket that holds the work.',
  stickT: 'This sets how deep the pocket is.',
  kerf: 'How much wood the saw blade removes in each cut.',
  play: 'The gap around the work, so it drops in easily.',
  safety: 'Wood kept spare on each stock, in case of a bad end or a slip.',
  matOverlap: 'How far the passepartout window covers the art on each side.',
  bottomWeight: 'Makes the bottom border a little wider, which looks balanced on the wall.',
  snap: 'Grows the board to a size that ready-made glass and boards come in.',
  glass: 'Untick it for a varnished painting that needs no glass in front.',
  borderTop: 'The width of this border of the passepartout.',
  borderSide: 'The width of this border of the passepartout.',
  borderBottom: 'The width of this border of the passepartout.',
  glassT: 'The glass or acrylic sheet in front of the work.',
  matT: 'The board with the window cut out of it.',
  mountT: 'The board the artwork is taped to.',
  backingT: 'Stiff foam board at the back that closes the frame.',
  buttonL: 'Turn buttons are small metal tabs screwed to the back. They swivel over the backing or panel to hold it in.',
  buttonHead: 'The width of the round end with the screw hole.',
  screwD: 'The small screws that hold each turn button.',
  screwL: 'The small screws that hold each turn button.',
};

export function hintFor(key: NumericKey | Toggle, profile: Profile): string {
  return key === 'lip' ? HINTS.lip[profile] : HINTS[key];
}

const panel = (i: FrameInputs) => i.mode === 'panel';
const mat = (i: FrameInputs) => i.mode === 'mat';
const manual = (i: FrameInputs) => i.mode === 'mat' && i.borderMode === 'manual';
const glass = (i: FrameInputs) => i.mode === 'mat' && i.glass;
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
  glassT: glass,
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
  glass: true,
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

const BOOLEANS = new Set<string>(['bottomWeight', 'snap', 'glass']);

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
