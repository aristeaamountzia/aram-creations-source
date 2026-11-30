import { compareSoldLast } from './stock-edit';
import { moneyToCents } from './money';

export type ShopPriceDirection = 'asc' | 'desc';

function validPrice(item: { price?: unknown }) {
  const cents = moneyToCents(item.price);
  return Number.isFinite(cents) && cents >= 0 ? cents : null;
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
