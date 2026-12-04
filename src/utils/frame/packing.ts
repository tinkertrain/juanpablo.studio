import type { Piece } from './geometry';
import type { Profile } from './inputs';

export interface PlacedPiece extends Piece {
  letter: string;
  start: number;
  longEdge: 'front' | 'back';
  startSlot: 1 | 2;
  endSlot: 1 | 2;
}

export interface StockPlan {
  pieces: PlacedPiece[];
  leftover: number;
  leftoverStart: number;
}

export interface PackOptions {
  profile: Profile;
  stock: number;
  face: number;
  kerf: number;
  safety: number;
}

/** Whether a single piece fits on one stock, leaving the safety margin. */
export function fitsOnStock(piece: Piece, o: PackOptions): boolean {
  return piece.outer <= o.stock - o.safety;
}

function usage(pieces: Piece[], o: PackOptions): number {
  if (!pieces.length) return 0;
  const sum = pieces.reduce((s, p) => s + p.outer, 0);
  const n = pieces.length;
  return o.profile === 'slat' ? sum - (n - 1) * (o.face - o.kerf) : sum + (n - 1) * o.kerf;
}

function groupGreedy(order: Piece[], o: PackOptions): Piece[][] {
  const groups: Piece[][] = [];
  let cur: Piece[] = [];
  for (const piece of order) {
    const next = [...cur, piece];
    if (usage(next, o) <= o.stock - o.safety) {
      cur = next;
    } else {
      if (cur.length) groups.push(cur);
      cur = [piece];
    }
  }
  if (cur.length) groups.push(cur);
  return groups;
}

function place(groups: Piece[][], o: PackOptions): StockPlan[] {
  let code = 0;
  return groups.map((group) => {
    let start = 0;
    const pieces: PlacedPiece[] = [];
    group.forEach((piece, j) => {
      const letter = String.fromCharCode(65 + code++);
      if (o.profile === 'slat') {
        const longEdge = j % 2 === 0 ? 'front' : 'back';
        const startSlot = j === 0 ? 1 : pieces[j - 1].endSlot;
        pieces.push({
          ...piece,
          letter,
          start,
          longEdge,
          startSlot,
          endSlot: longEdge === 'front' ? 2 : 1,
        });
        start += piece.outer - o.face + o.kerf;
      } else {
        // Each mitre is cut separately, so moulding pieces never share a cut.
        pieces.push({ ...piece, letter, start, longEdge: 'back', startSlot: 2, endSlot: 1 });
        start += piece.outer + o.kerf;
      }
    });
    const leftoverStart =
      o.profile === 'slat'
        ? start
        : group.reduce((s, p) => s + p.outer, 0) + group.length * o.kerf;
    return { pieces, leftover: o.stock - leftoverStart, leftoverStart };
  });
}

/** Packs two w and two h pieces onto the fewest stocks, trying four orders. */
export function packFrame(w: Piece, h: Piece, o: PackOptions): StockPlan[] {
  const orders = [
    [w, h, w, h],
    [w, w, h, h],
    [h, h, w, w],
    [h, w, h, w],
  ];
  let best: StockPlan[] | null = null;
  let bestMax = 0;
  for (const order of orders) {
    const plan = place(groupGreedy(order, o), o);
    const max = Math.max(...plan.map((s) => s.leftover));
    if (
      !best ||
      plan.length < best.length ||
      (plan.length === best.length && max > bestMax + 0.5)
    ) {
      best = plan;
      bestMax = max;
    }
  }
  return best as StockPlan[];
}

/** Packs stick lengths, longest first, into the first stock with room. */
export function packSticks(
  lengths: number[],
  stock: number,
  kerf: number,
  safety: number,
): number[][] {
  const stocks: { items: number[]; used: number }[] = [];
  for (const length of [...lengths].sort((a, b) => b - a)) {
    const target = stocks.find((s) => s.used + kerf + length <= stock - safety);
    if (target) {
      target.items.push(length);
      target.used += kerf + length;
    } else {
      stocks.push({ items: [length], used: length });
    }
  }
  return stocks.map((s) => s.items);
}
