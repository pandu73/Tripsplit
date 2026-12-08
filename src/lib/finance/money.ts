import type { CurrencyCode } from '@/types/domain';

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AED: 'د.إ',
  SGD: 'S$',
};

/**
 * Asserts that a monetary value is a safe integer in paise/cents.
 */
export function assertSafePaise(value: number, label = 'amountPaise'): void {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${label} must be a safe integer in smallest currency unit (paise). Received: ${value}`);
  }
}

type ParsedCurrencyAmount =
  | { success: true; paise: number }
  | { success: false; message: string };

function parseCurrencyAmount(input: number | string): ParsedCurrencyAmount {
  const raw = typeof input === 'number' ? input.toFixed(2) : String(input).trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(raw)) {
    return {
      success: false,
      message: `Invalid currency amount: "${input}". Expected up to 2 decimal places.`,
    };
  }
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [wholeStr, fracStr = ''] = unsigned.split('.');
  const paddedFrac = fracStr.padEnd(2, '0');
  const paise = Number(wholeStr) * 100 + Number(paddedFrac);
  if (!Number.isSafeInteger(paise)) {
    return {
      success: false,
      message: `Currency amount exceeds safe integer range: "${input}"`,
    };
  }
  return { success: true, paise: negative ? -paise : paise };
}

/**
 * Converts a major-unit currency input (e.g. "1234.56" or 9000) to exact integer paise
 * using string parsing to eliminate IEEE-754 floating-point drift.
 */
export function rupeesToPaise(input: number | string): number {
  const result = parseCurrencyAmount(input);
  if (!result.success) throw new Error(result.message);
  return result.paise;
}

/**
 * Parses user-entered currency without throwing while a form value is incomplete.
 */
export function tryRupeesToPaise(input: number | string): number | null {
  const result = parseCurrencyAmount(input);
  return result.success ? result.paise : null;
}

/**
 * Converts integer paise to a numeric major-unit value (for chart axes only, never for arithmetic).
 */
export function paiseToRupees(paise: number): number {
  assertSafePaise(paise, 'paise');
  return paise / 100;
}

/**
 * Formats integer paise for human display (e.g. 900000 -> "₹9,000", 33333 -> "₹333.33").
 */
export function formatMoney(
  paise: number,
  currency: CurrencyCode = 'INR',
  options?: { showSign?: boolean; alwaysShowDecimals?: boolean }
): string {
  assertSafePaise(paise, 'paise');
  const symbol = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
  const sign = paise < 0 ? '-' : options?.showSign && paise > 0 ? '+' : '';
  const abs = Math.abs(paise);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  const formattedWhole = whole.toLocaleString(locale);
  if (frac === 0 && !options?.alwaysShowDecimals) {
    return `${sign}${symbol}${formattedWhole}`;
  }
  return `${sign}${symbol}${formattedWhole}.${String(frac).padStart(2, '0')}`;
}
