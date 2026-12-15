/** Convert an amount to the nearest cent using the same rounding as checkout. */
export function moneyToCents(value: unknown): number {
  if (typeof value !== 'number' && typeof value !== 'string') return Number.NaN;
  const decimal = typeof value === 'string' ? value.trim() : String(value);
  if (!decimal) return Number.NaN;
  const match = decimal.match(/^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i);
  if (!match || (!match[2] && !match[3])) return Number.NaN;
  const amount = Number(decimal);
  if (!Number.isFinite(amount)) return Number.NaN;
  if (amount === 0) return 0;

  // Parse the number's decimal representation so half-cent values such as
  // 1.005 do not drift below the rounding boundary in binary floating point.
  const negative = match[1] === '-';
  const integer = match[2] || '0';
  const fraction = match[3] || '';
  const exponent = Number(match[4] || 0);
  if (!Number.isSafeInteger(exponent)) return Number.NaN;
  if (exponent < -1000) return 0;
  const digits = BigInt(`${integer}${fraction}`);
  const centsShift = 2 + exponent - fraction.length;
  let cents: bigint;
  if (centsShift >= 0) {
    cents = digits * (10n ** BigInt(centsShift));
  } else {
    const divisor = 10n ** BigInt(-centsShift);
    const quotient = digits / divisor;
    const remainder = digits % divisor;
    cents = quotient + (remainder * 2n >= divisor ? 1n : 0n);
  }
  const signedCents = negative ? -cents : cents;
  const result = Number(signedCents);
  return Number.isSafeInteger(result) ? result : Number.NaN;
}

export function moneyFromCents(cents: number): number {
  return cents / 100;
}

export function hasChargeablePrice(value: unknown): boolean {
  const cents = moneyToCents(value);
  return Number.isFinite(cents) && cents > 0;
}

export function discountPercentage(price: unknown, originalPrice: unknown): number | null {
  const cents = moneyToCents(price);
  const originalCents = moneyToCents(originalPrice);
  if (!Number.isFinite(cents) || cents <= 0 || !Number.isFinite(originalCents) || originalCents <= cents) return null;
  return Math.round((originalCents - cents) / originalCents * 100);
}

export function formatMoney(value: unknown): string {
  const cents = moneyToCents(value);
  return Number.isFinite(cents) ? moneyFromCents(cents).toFixed(2) : '0.00';
}

/** Use the site's locale convention while retaining checkout's cent rounding. */
export function formatEuro(value: unknown, locale: 'el' | 'en'): string {
  const amount = formatMoney(value);
  return locale === 'el' ? `${amount.replace('.', ',')} €` : `€${amount}`;
}
