import { compareSoldLast } from './stock-edit';

export type ShopPriceDirection = 'asc' | 'desc';

function validPrice(item: { price?: unknown }) {
  if (item.price == null || item.price === '') return null;
  const price = Number(item.price);
  // The storefront renders zero as “-”, so treat it as unpriced for sorting too.
  return Number.isFinite(price) && price > 0 ? price : null;
}

export function compareShopPrice<T extends { price?: unknown; status?: string; stock?: number | string | null; stockCount?: number | string | null }>(
  a: T,
  b: T,
  direction: ShopPriceDirection,
) {
  const soldOrder = compareSoldLast(a, b);
  if (soldOrder) return soldOrder;

  const priceA = validPrice(a);
  const priceB = validPrice(b);
  if (priceA == null && priceB != null) return 1;
  if (priceA != null && priceB == null) return -1;
  if (priceA == null || priceB == null) return 0;

  return direction === 'asc' ? priceA - priceB : priceB - priceA;
}
