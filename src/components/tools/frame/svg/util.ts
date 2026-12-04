export type TextClass = 't' | 'tm' | 'tb' | 'tc';
export type Anchor = 'start' | 'middle' | 'end';
export type Point = [number, number];

/** Rounds to 0.1 for SVG coordinates. */
export const r = (n: number) => Math.round(n * 10) / 10;

/** Template tag that rounds every interpolated number, for path data. */
export const d = (parts: TemplateStringsArray, ...values: number[]) =>
  parts.reduce((out, part, i) => out + part + (i < values.length ? r(values[i]) : ''), '');

const escText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s: string) => escText(s).replace(/"/g, '&quot;');

/** Estimated label width in the site font, generous so labels never clip. */
const CHAR: Record<TextClass, number> = { t: 8.5, tc: 8.5, tm: 7.8, tb: 11.5 };
export const textWidth = (s: string, cls: TextClass) => s.length * CHAR[cls];

const MARGIN = 4;

/** Moves an anchor x so the estimated text span stays inside [0, width]. */
function fit(x: number, s: string, cls: TextClass, anchor: Anchor, width: number): number {
  const w = textWidth(s, cls);
  const before = anchor === 'start' ? 0 : anchor === 'middle' ? w / 2 : w;
  const min = MARGIN + before;
  const max = width - MARGIN - (w - before);
  return min > max ? width / 2 - w / 2 + before : Math.min(Math.max(x, min), max);
}

/** A text label; pass the viewBox width to keep it inside. */
export function text(
  cls: TextClass,
  x: number,
  y: number,
  s: string,
  anchor: Anchor = 'start',
  within?: number,
): string {
  const at = within === undefined ? x : fit(x, s, cls, anchor, within);
  const a = anchor === 'start' ? '' : ` text-anchor="${anchor}"`;
  return `<text class="${cls}" x="${r(at)}" y="${r(y)}"${a}>${escText(s)}</text>`;
}

export const pts = (list: Point[]) => list.map(([x, y]) => `${r(x)},${r(y)}`).join(' ');

export const poly = (cls: string, list: Point[], extra = '') =>
  `<polygon class="${cls}" points="${pts(list)}"${extra}/>`;

export const path = (cls: string, data: string, extra = '') => `<path class="${cls}" d="${data}"${extra}/>`;

export const line = (cls: string, x1: number, y1: number, x2: number, y2: number, extra = '') =>
  `<line class="${cls}" x1="${r(x1)}" y1="${r(y1)}" x2="${r(x2)}" y2="${r(y2)}"${extra}/>`;

export const rect = (cls: string, x: number, y: number, w: number, h: number, extra = '') =>
  `<rect class="${cls}" x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}"${extra}/>`;

export const circle = (cls: string, cx: number, cy: number, radius: number) =>
  `<circle class="${cls}" cx="${r(cx)}" cy="${r(cy)}" r="${r(radius)}"/>`;

/** A straight arrow from (x1, y1) with its head at (x2, y2). */
export function arrow(x1: number, y1: number, x2: number, y2: number, head = 10): string {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const bx = x2 - ux * head;
  const by = y2 - uy * head;
  const half = head / 2;
  return (
    path('arrow', d`M${x1} ${y1} L${bx} ${by}`) +
    poly('arrowhead', [
      [x2, y2],
      [bx - uy * half, by + ux * half],
      [bx + uy * half, by - ux * half],
    ])
  );
}

/** Drawn face width in px: to scale, but thick enough for a piece letter on long pieces. */
export const faceDepth = (face: number, sc: number, lengthPx: number) =>
  Math.max(face * sc, Math.min(24, 0.4 * lengthPx));

/** A complete SVG element. */
export function svg(width: number, height: number, label: string, body: string[]): string {
  return `<svg viewBox="0 0 ${r(width)} ${r(height)}" role="img" aria-label="${escAttr(label)}">${body.join('')}</svg>`;
}
