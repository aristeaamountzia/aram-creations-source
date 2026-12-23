import { moneyFromCents, moneyToCents } from './money';

function valueCents(value: unknown): number {
  const normalized = typeof value === 'string'
    ? value.trim().replace(/€/g, '').replace(/EUR/gi, '').replace(/\s/g, '').replace(',', '.')
    : value;
  const cents = moneyToCents(normalized);
  return Number.isSafeInteger(cents) && cents >= 0 ? cents : 0;
}

export function parseVintedMoney(value: unknown): number {
  return moneyFromCents(valueCents(value));
}

export function calculateVintedAdjustedPrice(
  basePrice: unknown,
  settings: { buyerFixed?: unknown; buyerPercent?: unknown; shippingMin?: unknown; rounding?: unknown },
): number {
  const baseCents = valueCents(basePrice);
  if (baseCents <= 0) return 0;
  const fixedCents = valueCents(settings.buyerFixed);
  const shippingCents = valueCents(settings.shippingMin);
  const percentCents = valueCents(settings.buyerPercent);
  const percentFeeCents = Number((BigInt(baseCents) * BigInt(percentCents) + 5000n) / 10000n);
  const totalCents = baseCents + fixedCents + percentFeeCents + shippingCents;
  if (!Number.isSafeInteger(totalCents)) return 0;
  const finalCents = settings.rounding === 'none' ? totalCents : Math.ceil(totalCents / 50) * 50;
  return Number.isSafeInteger(finalCents) ? moneyFromCents(finalCents) : 0;
}

/** An exact positive seller price in euros, not the buyer total or a rounded estimate. */
export function parseVintedSellerPrice(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const amount = String(value).trim();
  if (!/^\d{1,6}(?:[.,]\d{1,2})?$/.test(amount)) return null;
  const cents = moneyToCents(amount.replace(',', '.'));
  return Number.isSafeInteger(cents) && cents > 0 && cents <= 10_000_000 ? moneyFromCents(cents) : null;
}

export function verifiedVintedSellerPrice(item: { price?: unknown; priceKnown?: unknown; currency?: unknown } | null | undefined) {
  return item?.priceKnown === true && item.currency === 'EUR' ? parseVintedSellerPrice(item.price) : null;
}

export function vintedSellerPricing(base: number, verifiedBy: 'vinted' | 'seller' = 'vinted') {
  return { vintedBasePrice: base, sitePrice: base, mode: 'seller_base', verifiedBy, buyerFixed: 0, buyerPercent: 0, shippingMin: 0, rounding: 'none' };
}
