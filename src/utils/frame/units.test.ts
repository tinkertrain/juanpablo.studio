import { describe, it, expect } from 'vitest';
import { formatLength, formatThin, formatInput, parseInput } from './units';

describe('formatLength', () => {
  it('shows cm with one decimal', () => {
    expect(formatLength(368, 'cm')).toBe('36.8 cm');
    expect(formatLength(300, 'cm')).toBe('30.0 cm');
  });

  it('shows inches rounded to 1/16 as reduced fractions', () => {
    expect(formatLength(368, 'in')).toBe('14 1/2"');
    expect(formatLength(254, 'in')).toBe('10"');
    expect(formatLength(1000, 'in')).toBe('39 3/8"');
  });
});

describe('formatThin', () => {
  it('shows mm without a trailing .0 in cm mode', () => {
    expect(formatThin(1.4, 'cm')).toBe('1.4 mm');
    expect(formatThin(5, 'cm')).toBe('5 mm');
  });

  it('shows inches rounded to 1/32', () => {
    expect(formatThin(1.4, 'in')).toBe('1/16"');
  });
});

describe('formatInput', () => {
  it('matches the display format without the unit suffix', () => {
    expect(formatInput(368, 'cm', 'length')).toBe('36.8');
    expect(formatInput(1.4, 'cm', 'thin')).toBe('1.4');
    expect(formatInput(368, 'in', 'length')).toBe('14 1/2');
  });
});

describe('parseInput', () => {
  it('accepts a comma decimal separator', () => {
    expect(parseInput('36,8', 'cm', 'length')).toBeCloseTo(368);
    expect(parseInput('1.4', 'cm', 'thin')).toBeCloseTo(1.4);
  });

  it('accepts inch fractions and mixed numbers', () => {
    expect(parseInput('11 3/8', 'in', 'length')).toBeCloseTo(288.925);
    expect(parseInput('3/32', 'in', 'thin')).toBeCloseTo(2.38125);
  });

  it('trims whitespace', () => {
    expect(parseInput('  36,8 ', 'cm', 'length')).toBeCloseTo(368);
  });

  it('rejects anything else', () => {
    expect(parseInput('abc', 'cm', 'length')).toBeNull();
    expect(parseInput('', 'cm', 'length')).toBeNull();
    expect(parseInput('1/0', 'in', 'length')).toBeNull();
  });
});

describe('round trip', () => {
  it('does not drift', () => {
    const text = formatInput(368, 'in', 'length');
    const mm = parseInput(text, 'in', 'length')!;
    expect(Math.abs(mm - 368)).toBeLessThan(0.8);
    expect(formatInput(mm, 'in', 'length')).toBe(text);
  });
});
