import { formatLength, formatThin } from './units';
import type { FrameInputs, NumericKey } from './inputs';
import { coverage, framePieces, pocketSize, stickInset, stickLengths, type Piece, type Size } from './geometry';
import { fitsOnStock, packFrame, packSticks, type PackOptions, type StockPlan } from './packing';
import {
  matOuter,
  matWindow,
  snapToStandard,
  suggestBorders,
  visibleBorders,
  type Borders,
} from './mat';
import { borderMessages, stackCheck, turnButtons, validateInputs, type Message } from './checks';

export interface FramePlan {
  inputs: FrameInputs;
  closes: Size;
  /** How much of the art or mat edge the frame hides on each side. */
  cover: number;
  pieces: { w: Piece; h: Piece };
  stocks: StockPlan[];
  pocket: Size;
  diagonal: number;
  mat: {
    window: Size;
    borders: Borders;
    outer: Size;
    visible: Borders;
    standard: [number, number] | null;
  } | null;
  sticks: { inset: number; side: number; topBottom: number; bins: number[][] } | null;
  stack: ReturnType<typeof stackCheck>;
  buttons: ReturnType<typeof turnButtons>;
  messages: Message[];
}

const error = (text: string, field?: NumericKey): { ok: false; errors: Message[] } => ({
  ok: false,
  errors: [{ level: 'error', text, ...(field && { field }) }],
});

/** Builds the full frame plan, or the errors that prevent one. */
export function computePlan(i: FrameInputs): { ok: true; plan: FramePlan } | { ok: false; errors: Message[] } {
  const errors = validateInputs(i);
  if (errors.length) return { ok: false, errors };

  const art: Size = { w: i.artW, h: i.artH };
  const cover = coverage(i.lip, i.play, i.profile);
  const what = i.mode === 'mat' ? 'passepartout' : 'painting';
  let closes = art;
  let mat: FramePlan['mat'] = null;

  if (i.mode === 'mat') {
    const window = matWindow(art, i.matOverlap);
    if (window.w <= 0 || window.h <= 0) return error('The mat overlap is larger than the art.', 'matOverlap');
    const base: Borders =
      i.borderMode === 'suggested'
        ? suggestBorders(window, i.bottomWeight)
        : { top: i.borderTop, side: i.borderSide, bottom: i.borderBottom };
    const snapped = i.snap
      ? snapToStandard(window, base, i.unit)
      : { borders: base, outer: matOuter(window, base), standard: null };
    closes = snapped.outer;
    mat = {
      window,
      borders: snapped.borders,
      outer: snapped.outer,
      visible: visibleBorders(snapped.borders, cover),
      standard: snapped.standard,
    };
  }

  const pieces = framePieces(closes, i.lip, i.faceW, i.play, i.profile);
  if (pieces.w.inner <= 0 || pieces.h.inner <= 0) {
    return error(
      `This leaves no opening, because the frame covers ${formatThin(cover, i.unit)} on each side of a ${formatLength(Math.min(closes.w, closes.h), i.unit)} ${what}. Use a smaller ${i.profile === 'slat' ? 'overlap' : 'rebate width'}.`,
      'lip',
    );
  }
  const options: PackOptions = {
    profile: i.profile,
    stock: i.stockL,
    face: i.faceW,
    kerf: i.kerf,
    safety: i.safety,
  };

  const tooLong = [pieces.w, pieces.h].find((p) => !fitsOnStock(p, options));
  if (tooLong) {
    const longest = tooLong.role === 'w' ? closes.w : closes.h;
    const largest = i.stockL - i.safety - 2 * i.faceW + 2 * cover;
    return error(
      `A ${formatLength(longest, i.unit)} side needs a piece ${formatLength(tooLong.outer, i.unit)} long, which will not fit on ${formatLength(i.stockL, i.unit)} stock. The largest ${what} side this stock can frame is about ${formatLength(largest, i.unit)}.`,
    );
  }

  const stocks = packFrame(pieces.w, pieces.h, options);

  let sticks: FramePlan['sticks'] = null;
  if (i.profile === 'slat') {
    const { side, topBottom } = stickLengths(closes, i.play, i.stickW);
    sticks = {
      inset: stickInset(i.lip, i.play),
      side,
      topBottom,
      bins: packSticks([side, side, topBottom, topBottom], i.stockL, i.kerf, i.safety),
    };
  }

  const stack = stackCheck(i);
  const buttons = turnButtons(i, closes);
  const messages = [
    ...(mat ? borderMessages(mat.borders, cover, i.unit) : []),
    stack.message,
    ...buttons.messages,
  ];

  return {
    ok: true,
    plan: {
      inputs: i,
      closes,
      cover,
      pieces,
      stocks,
      pocket: pocketSize(closes, i.play),
      diagonal: Math.hypot(pieces.w.outer, pieces.h.outer),
      mat,
      sticks,
      stack,
      buttons,
      messages,
    },
  };
}
