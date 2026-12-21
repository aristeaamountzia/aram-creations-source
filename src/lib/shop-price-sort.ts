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
export function withinShopPriceLimit(price: unknown, limit: string, floor = '') {
  if (!limit.trim() && !floor.trim()) return true;
  const maximum = limit.trim() ? validShopPrice(limit.trim().replace(',', '.')) : Infinity;
  const minimum = floor.trim() ? validShopPrice(floor.trim().replace(',', '.')) : 0;
  const amount = validShopPrice(price);
  return maximum !== null && minimum !== null && amount !== null && amount >= minimum && amount <= maximum;
}

function validPrice(item: { price?: unknown }) {
  return validShopPrice(item.price);
}

export function compareShopPurchasePriority<T extends { price?: unknown; status?: string; stock?: number | string | null; stockCount?: number | string | null }>(a: T, b: T) {
  return Number(isOrderableForSale(b)) - Number(isOrderableForSale(a)) || compareSoldLast(a, b);
}

export function compareShopPrice<T extends { price?: unknown; status?: string; stock?: number | string | null; stockCount?: number | string | null }>(
  a: T,
  b: T,
  direction: ShopPriceDirection,
) {
  const purchaseOrder = compareShopPurchasePriority(a, b);
  if (purchaseOrder) return purchaseOrder;

  const priceA = validPrice(a);
  const priceB = validPrice(b);
  if (priceA == null && priceB != null) return 1;
  if (priceA != null && priceB == null) return -1;
  if (priceA == null || priceB == null) return 0;

  return direction === 'asc' ? priceA - priceB : priceB - priceA;
}
