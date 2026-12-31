export type PublicLocale = 'el' | 'en';
export type PublicSection = 'shop' | 'portfolio';

export const localeFromPath = (path: string): PublicLocale => /^\/en(?:\/|$)/.test(path) ? 'en' : 'el';
export const sectionFromPath = (path: string): PublicSection => /^\/(?:en\/)?portfolio(?:\/|$)/.test(path) ? 'portfolio' : 'shop';
export const publicPath = (locale: PublicLocale, section: PublicSection = 'shop') =>
  (locale === 'en' ? '/en' : '') + (section === 'portfolio' ? '/portfolio/' : '/');

export const PUBLIC_SHOP_LANDINGS = [
  { slug: 'real-flowers', filterField: 'collection', filterValue: 'Real Flowers Collection', labelEl: 'Αληθινά άνθη', labelEn: 'Real flowers' },
  { slug: 'butterflies', filterField: 'collection', filterValue: 'Butterflies Collection', labelEl: 'Πεταλούδες', labelEn: 'Butterflies' },
  { slug: 'vintage', filterField: 'collection', filterValue: 'Vintage Collection', labelEl: 'Vintage', labelEn: 'Vintage' },
  { slug: 'custom-made', filterField: 'collection', filterValue: 'Custom Made', labelEl: 'Κατά παραγγελία', labelEn: 'Custom made' },
  { slug: 'laser-cut-wood', filterField: 'collection', filterValue: 'Ξύλινες δημιουργίες (laser cut)', labelEl: 'Ξύλινες δημιουργίες', labelEn: 'Laser-cut wood' },
  { slug: '3d-printed', filterField: 'collection', filterValue: '3D Printed Collection', labelEl: '3D εκτυπώσεις', labelEn: '3D printed' },
  { slug: 'necklaces', filterField: 'category', filterValue: 'Κολιέ', labelEl: 'Κολιέ', labelEn: 'Necklaces' },
  { slug: 'earrings', filterField: 'category', filterValue: 'Σκουλαρίκια', labelEl: 'Σκουλαρίκια', labelEn: 'Earrings' },
] as const;

export type PublicCollectionSlug = typeof PUBLIC_SHOP_LANDINGS[number]['slug'];

export const isPublicCollectionSlug = (slug: string): slug is PublicCollectionSlug =>
  PUBLIC_SHOP_LANDINGS.some(landing => landing.slug === slug);

export const publicCollectionPath = (locale: PublicLocale, slug: PublicCollectionSlug = PUBLIC_SHOP_LANDINGS[0].slug) =>
  `${locale === 'en' ? '/en' : ''}/collection/${encodeURIComponent(slug)}`;

const portfolioItemPrefix = '#portfolio/';

export function portfolioItemId(hash: string) {
  if (!hash.startsWith(portfolioItemPrefix)) return null;
  try {
    const id = decodeURIComponent(hash.slice(portfolioItemPrefix.length));
    return id && !id.includes('/') ? id : null;
  } catch {
    return null;
  }
}

export const portfolioItemPath = (locale: PublicLocale, id: string) =>
  publicPath(locale, 'portfolio') + portfolioItemPrefix + encodeURIComponent(id);

export const shopProductDialogPath = (locale: PublicLocale, id: string) =>
  `${publicPath(locale)}?${new URLSearchParams({ product: id })}`;

export function productIdFromPath(path: string): string | null {
  const match = path.match(/^\/(?:en\/)?product\/([^/]+)\/?$/);
  if (!match) return null;
  try { const id = decodeURIComponent(match[1]); return id && !id.includes('/') ? id : null; }
  catch { return null; }
}

export function modeFromLocation(path: string, hash: string): PublicSection | 'admin' {
  if (hash === '#admin') return 'admin';
  if (hash === '#shop') return 'shop';
  return hash === '#portfolio' || hash.startsWith(portfolioItemPrefix) ? 'portfolio' : sectionFromPath(path);
}

export function languageSwitchPath(locale: PublicLocale, section: PublicSection, search: string, hash: string, pathname = '') {
  const path = publicPath(locale, section);
  if (section === 'portfolio') {
    const id = portfolioItemId(hash);
    return id ? portfolioItemPath(locale, id) : path;
  }
  const params = new URLSearchParams(search);
  if (params.has('session_id') || params.has('order_cancelled')) return path + search + hash;
  const product = pathname.match(/^\/(?:en\/)?product\/([^/]+)\/?$/);
  if (product) {
    try {
      const id = decodeURIComponent(product[1]);
      if (id && !id.includes('/')) return shopProductDialogPath(locale, id);
    } catch { /* Invalid routes keep the normal Shop destination. */ }
  }
  const dialogId = params.get('product');
  if (dialogId && !dialogId.includes('/')) return shopProductDialogPath(locale, dialogId);
  return hash === '#customer-reviews' ? path + hash : path;
}

export function storefrontLink(value: unknown, locale: PublicLocale, origin: string) {
  if (typeof value !== 'string') return '';
  const href = value.trim();
  if (!href || /^[#?]/.test(href)) return href;
  try {
    const url = new URL(href, origin + '/');
    if (!['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol)) return '';
    if (url.origin !== origin) return url.href;
    if (/^\/(?:en\/?|(?:en\/)?portfolio\/?)?$/.test(url.pathname)) {
      return publicPath(locale, modeFromLocation(url.pathname, url.hash) === 'portfolio' ? 'portfolio' : 'shop') + url.search + url.hash;
    }
    return url.pathname + url.search + url.hash;
  } catch {
    return '';
  }
}

export const isGreekText = (text: string) => /\p{Script=Greek}/u.test(text);
