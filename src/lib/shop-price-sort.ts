import { compareSoldLast, isOrderableForSale } from './stock-edit';
import { moneyToCents } from './money';

export type ShopPriceDirection = 'asc' | 'desc';

function validShopPrice(value: unknown) {
  const cents = moneyToCents(value);
  return Number.isFinite(cents) && cents >= 0 ? cents : null;
}

export function hasShopPrice(value: unknown) {
  return validShopPrice(value) !== null;
}

/** An empty limit does not filter; invalid limits never broaden results. */
export function withinShopPriceLimit(price: unknown, limit: string) {
  if (!limit.trim()) return true;
  const maximum = validShopPrice(limit.trim().replace(',', '.'));
  const amount = validShopPrice(price);
  return maximum !== null && amount !== null && amount <= maximum;
}

function validPrice(item: { price?: unknown }) {
  return validShopPrice(item.price);
}

export function compareShopPrice<T extends { price?: unknown; status?: string; stock?: number | string | null; stockCount?: number | string | null }>(
  a: T,
  b: T,
  direction: ShopPriceDirection,
) {
  const purchaseOrder = Number(isOrderableForSale(b)) - Number(isOrderableForSale(a));
  if (purchaseOrder) return purchaseOrder;

  const soldOrder = compareSoldLast(a, b);
  if (soldOrder) return soldOrder;

  const priceA = validPrice(a);
  const priceB = validPrice(b);
  if (priceA == null && priceB != null) return 1;
  if (priceA != null && priceB == null) return -1;
  if (priceA == null || priceB == null) return 0;

  return direction === 'asc' ? priceA - priceB : priceB - priceA;
}
