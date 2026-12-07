import { formatLength, formatThin, type Unit } from './units';
import { FIELDS, applicableFields, type FrameInputs, type NumericKey } from './inputs';
import { stickInset, type Size } from './geometry';
import type { Borders } from './mat';

export type Level = 'error' | 'warn' | 'ok';
export interface Message {
  level: Level;
  text: string;
  field?: NumericKey;
}

const fmt = (kind: 'length' | 'thin') => (kind === 'length' ? formatLength : formatThin);
const round05 = (n: number) => Math.round(n / 0.5) * 0.5;

/** Errors only: out-of-range fields in use and geometry that cannot be built. */
export function validateInputs(i: FrameInputs): Message[] {
  const out: Message[] = [];
  for (const key of applicableFields(i)) {
    const { kind, min, max } = FIELDS[key];
    const v = i[key];
    if (v < min || v > max) {
      const f = fmt(kind);
      out.push({
        level: 'error',
        field: key,
        text: `Enter a value between ${f(min, i.unit)} and ${f(max, i.unit)}.`,
      });
    }
  }
  if (i.profile === 'slat') {
    const needed = stickInset(i.lip, i.play) + i.stickW;
    if (needed > i.faceW) {
      out.push({
        level: 'error',
        field: 'stickW',
        text: `The stick needs ${formatThin(needed, i.unit)} of face width but the face is ${formatThin(i.faceW, i.unit)}. Use a thinner stick or a wider face.`,
      });
    }
  }
  if (i.lip >= i.faceW) {
    out.push({
      level: 'error',
      field: 'lip',
      text: 'The overlap must be smaller than the face width.',
    });
  }
  if (i.profile === 'slat' && i.lip <= 0) {
    out.push({
      level: 'error',
      field: 'lip',
      text: 'The overlap must be larger than 0, or the frame will not hold the work.',
    });
  }
  if (i.profile === 'moulding' && i.lip <= i.play) {
    out.push({
      level: 'error',
      field: 'lip',
      text: `The rebate width must be larger than the ${formatThin(i.play, i.unit)} of play, or the frame will not overlap the work.`,
    });
  }
  if (i.profile === 'moulding' && i.rebateD >= i.woodT) {
    out.push({
      level: 'error',
      field: 'rebateD',
      text: `The rebate must be shallower than the ${formatThin(i.woodT, i.unit)} wood thickness.`,
    });
  }
  return out;
}

export type LayerKey = 'glassT' | 'matT' | 'mountT' | 'backingT' | 'panelT' | 'fillerT';
export interface Layer {
  key: LayerKey;
  name: string;
  t: number;
}

const LAYER_NAMES: Record<LayerKey, string> = {
  glassT: 'glass',
  matT: 'passepartout',
  mountT: 'mounting board',
  backingT: 'backing',
  panelT: 'panel',
  fillerT: 'filler',
};

/** The sheets in the pocket, front first. */
export function stackLayers(i: FrameInputs): Layer[] {
  const keys: LayerKey[] =
    i.mode === 'mat'
      ? [...(i.glass ? (['glassT'] as const) : []), 'matT', 'mountT', 'backingT']
      : ['panelT', ...(i.fillerT > 0 ? (['fillerT'] as const) : [])];
  return keys.map((key) => ({ key, name: LAYER_NAMES[key], t: i[key] }));
}

/** Compares the stack behind the frame with the pocket depth. */
export function stackCheck(i: FrameInputs): {
  layers: Layer[];
  total: number;
  pocket: number;
  diff: number;
  outcome: 'flush' | 'proud' | 'low';
  filler: number;
  message: Message;
} {
  const layers = stackLayers(i);
  const total = layers.reduce((sum, layer) => sum + layer.t, 0);
  const slat = i.profile === 'slat';
  const pocket = slat ? i.stickT : i.rebateD;
  const diff = total - pocket;
  const outcome = diff > 0.5 ? 'proud' : diff >= -1 ? 'flush' : 'low';
  const filler = round05(Math.max(0, -diff));
  const part = slat ? 'sticks' : 'rebate';
  const u = i.unit;
  let message: Message;

  if (outcome === 'proud') {
    const fix =
      i.mode === 'mat'
        ? i.backingT > 3
          ? 'Switch to thinner foam board.'
          : i.glass
            ? 'Use thinner boards or glass.'
            : 'Use thinner boards.'
        : i.fillerT > 0
          ? 'Use a thinner filler or none.'
          : slat
            ? 'Use thicker sticks.'
            : 'Use a moulding with a deeper rebate.';
    message = {
      level: 'warn',
      text: `The stack is ${formatThin(total, u)}, so it sticks out ${formatThin(diff, u)} past the ${part} and the frame will not hang flat against the wall. ${fix}`,
    };
  } else if (outcome === 'flush') {
    message = {
      level: 'ok',
      text: `The stack is ${formatThin(total, u)} in a ${formatThin(pocket, u)} pocket, so it sits flush with the ${part}. The turn buttons lie flat and press it snugly.`,
    };
  } else if (i.mode === 'mat') {
    message = {
      level: 'warn',
      text: `The stack is ${formatThin(total, u)}, so it sits ${formatThin(-diff, u)} below the top of the ${part} and the turn buttons will not press on it. Add a spacer behind the foam, such as a leftover piece of mat board, or use thicker foam.`,
    };
  } else {
    message = {
      level: 'warn',
      text: `Add about ${formatThin(filler, u)} of foam board or card behind the panel, so the turn buttons press on it.`,
    };
  }
  return { layers, total, pocket, diff, outcome, filler, message };
}

/** Turn button reach, pilot hole size, counts and warnings. */
export function turnButtons(
  i: FrameInputs,
  s: Size,
): {
  reach: number;
  /** From the inner edge of the frame out to each button's screw. */
  pivot: number;
  overlap: number;
  pilot: number;
  perTopBottom: number;
  perSide: number;
  total: number;
  messages: Message[];
} {
  const slat = i.profile === 'slat';
  const reach = i.buttonL - i.buttonHead / 2;
  const pivotToEdge = slat ? i.stickW / 2 : i.buttonHead / 2 + 1;
  const pivot = (slat ? stickInset(i.lip, i.play) : i.lip) + pivotToEdge;
  const overlap = reach - pivotToEdge;
  const pilot = round05(0.6 * i.screwD);
  const count = (len: number) => Math.max(1, Math.round(len / 300));
  const perTopBottom = count(s.w);
  const perSide = count(s.h);
  const messages: Message[] = [];

  if (overlap < 5) {
    messages.push({
      level: 'warn',
      field: 'buttonL',
      text: `The turn buttons reach only ${formatThin(overlap, i.unit)} over the pocket edge. Use longer buttons for a secure hold.`,
    });
  }
  const wood = slat ? i.stickT + i.woodT : i.woodT;
  if (i.screwL > wood) {
    messages.push({
      level: 'warn',
      field: 'screwL',
      text: `The screw is longer than the wood behind it, so the tip can come out of the frame face. The longest screw that fits is ${formatThin(wood, i.unit)}.`,
    });
  }
  return {
    reach,
    pivot,
    overlap,
    pilot,
    perTopBottom,
    perSide,
    total: 2 * perTopBottom + 2 * perSide,
    messages,
  };
}

/** Warns about each border the frame lip covers completely. */
export function borderMessages(b: Borders, lip: number, unit: Unit): Message[] {
  const out: Message[] = [];
  for (const name of ['top', 'side', 'bottom'] as const) {
    if (b[name] <= lip) {
      out.push({
        level: 'warn',
        text: `The ${name} border is ${formatLength(b[name], unit)}, and the frame hides it completely (overlap ${formatThin(lip, unit)}).`,
      });
    }
  }
  return out;
}
