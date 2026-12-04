import type { Profile } from './inputs';

export type Size = { w: number; h: number };

export interface Piece {
  role: 'w' | 'h';
  outer: number;
  inner: number;
}

/** How much of the art or mat edge the frame hides on each side. */
export function coverage(lip: number, play: number, profile: Profile): number {
  // A moulding's rebate is the pocket, so the play comes out of the lip instead of adding to it.
  return profile === 'moulding' ? lip - play : lip;
}

/** Outer and inner lengths of the width and height pieces. */
export function framePieces(
  s: Size,
  lip: number,
  face: number,
  play: number,
  profile: Profile,
): { w: Piece; h: Piece } {
  const cover = coverage(lip, play, profile);
  const make = (role: 'w' | 'h', side: number): Piece => {
    const inner = side - 2 * cover;
    return { role, outer: inner + 2 * face, inner };
  };
  return { w: make('w', s.w), h: make('h', s.h) };
}

/** Pocket size: the artwork plus play on every side. */
export function pocketSize(s: Size, play: number): Size {
  return { w: s.w + 2 * play, h: s.h + 2 * play };
}

/** Distance from the inner (sight) edge of the frame to the inner face of a backing stick. */
export function stickInset(lip: number, play: number): number {
  return lip + play;
}

/** Lengths of the side and top/bottom backing sticks. */
export function stickLengths(
  s: Size,
  play: number,
  stickW: number,
): { side: number; topBottom: number } {
  return { side: s.h + 2 * play + 2 * stickW, topBottom: s.w + 2 * play };
}
