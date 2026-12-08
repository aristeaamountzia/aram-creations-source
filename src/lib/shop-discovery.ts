import type { JewelryItem } from '../types';
import { catalogLabelKey, publicProductDescription } from './catalog-labels';
import { storefrontLink, type PublicLocale } from './public-locale';
import { isVintedHost } from './vinted-url';

export type ShopCollectionShortcut = 'orchids' | 'gifts';

export function matchesShopCollectionShortcut(item: JewelryItem, shortcut: ShopCollectionShortcut) {
  const words = catalogLabelKey([
    item.name, item.title, item.titleEn, item.collection, item.category,
    publicProductDescription(item), item.descriptionEn, ...(item.materials || []),
  ].filter(Boolean).join(' '));
  return shortcut === 'orchids'
    ? /(?:^|[^\p{L}])(?:orchids?|ορχιδ\p{L}*)(?=$|[^\p{L}])/u.test(words)
    : /(?:^|[^\p{L}])(?:gifts?|δωρ(?:ο|α|ου|ων|ακι|ακια))(?=$|[^\p{L}])/u.test(words);
}

// The 8 December audit and targeted recheck both recorded HTTP 404 for these exact listings.
const unavailableVintedListings = new Set([
  '9109682429', '9110327195', '8728449448', '8718742140',
  '8705804101', '9940998345', '9567580117', '9567523392',
]);

// Apply only at render time so restoring a listing needs no catalog edit.
export function publicMarketplaceLink(value: unknown, locale: PublicLocale, origin: string) {
  const href = storefrontLink(value, locale, origin);
  if (!href) return '';
  const destination = new URL(href, origin);
  const listing = isVintedHost(destination.hostname) && /^\/items\/(\d+)(?:[-/]|$)/.exec(destination.pathname);
  return listing && unavailableVintedListings.has(listing[1]) ? '' : href;
}
