export type Unit = 'cm' | 'in';
export type Kind = 'length' | 'thin';

const MM_PER_INCH = 25.4;
const DECIMAL = /^-?(\d+[.,]?\d*|[.,]\d+)$/;
const FRACTION = /^(-?)(?:(\d+)\s+)?(\d+)\/(\d+)$/;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

function formatInches(mm: number, denominator: number): string {
  const sign = mm < 0 ? '-' : '';
  const units = Math.round((Math.abs(mm) / MM_PER_INCH) * denominator);
  const whole = Math.floor(units / denominator);
  const rest = units % denominator;
  if (rest === 0) return `${sign}${whole}`;
  const divisor = gcd(rest, denominator);
  const fraction = `${rest / divisor}/${denominator / divisor}`;
  return `${sign}${whole > 0 ? `${whole} ` : ''}${fraction}`;
}

/** Number text for an input field, without the unit suffix. */
export function formatInput(mm: number, unit: Unit, kind: Kind): string {
  if (unit === 'in') return formatInches(mm, kind === 'length' ? 16 : 32);
  if (kind === 'length') return (mm / 10).toFixed(1);
  return String(Number(mm.toFixed(1)));
}

/** Display text for a length (cm or 1/16") including the unit. */
export function formatLength(mm: number, unit: Unit): string {
  const text = formatInput(mm, unit, 'length');
  return unit === 'in' ? `${text}"` : `${text} cm`;
}

/** Display text for a thin dimension (mm or 1/32") including the unit. */
export function formatThin(mm: number, unit: Unit): string {
  const text = formatInput(mm, unit, 'thin');
  return unit === 'in' ? `${text}"` : `${text} mm`;
}

/** Parses user input in the given unit and returns millimetres, or null if invalid. */
export function parseInput(text: string, unit: Unit, kind: Kind): number | null {
  const value = text.trim();
  if (unit === 'in') {
    const match = FRACTION.exec(value);
    if (match) {
      const denominator = Number(match[4]);
      if (denominator === 0) return null;
      const inches = Number(match[2] ?? 0) + Number(match[3]) / denominator;
      return (match[1] ? -inches : inches) * MM_PER_INCH;
    }
  }
  if (!DECIMAL.test(value)) return null;
  const number = Number(value.replace(',', '.'));
  if (unit === 'in') return number * MM_PER_INCH;
  return kind === 'length' ? number * 10 : number;
}
