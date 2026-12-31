import { localizedDescription, localizedName } from './public-copy';
import { localizedArt } from './portfolio-copy';
import { catalogLabelKey } from './catalog-labels';
import { isAvailableForSale, isOrderableForSale, isSoldItem } from './stock-edit';
import { isPublicCollectionSlug, PUBLIC_SHOP_LANDINGS, publicCollectionPath, publicPath, type PublicCollectionSlug, type PublicLocale } from './public-locale';
import { wixImageFitUrl, wixImagePreview } from './wix-image-url';
import { formatEuro, moneyFromCents, moneyToCents } from './money';
import { compatibleVideoUrl } from './video-links';

export const SITE_URL = 'https://aramcreationsofficial.netlify.app';

export interface PublicSeoItem extends Record<string, any> {
  id: string;
  description?: string;
  notes?: string;
  status?: string;
  stock?: number | string | null;
  stockCount?: number | string | null;
}

export function mergePublicPortfolio(seed: PublicSeoItem[], remote: PublicSeoItem[]) {
  const merged = new Map(seed.map(item => [item.id, { ...item }]));
  const deleted = new Set<string>();
  for (const item of remote) {
    if (!item.id) continue;
    if (item.isDeleted || item.deletedAt) {
      deleted.add(item.id);
      continue;
    }
    merged.set(item.id, { ...merged.get(item.id), ...item });
  }
  for (const id of deleted) merged.delete(id);
  return [...merged.values()].filter(item => !item.isDeleted && !item.deletedAt);
}

const escapeXml = (value: string) => value.replace(/[<>&'\"]/g, character => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[character]!));
const escapeHtml = (value: unknown) => String(value ?? '').replace(/[<>&'\"]/g, character => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&#39;', '"': '&quot;' }[character]!));
const jsonForScript = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');

function safeHttpUrl(value: unknown) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
  } catch { return ''; }
}

function mediaUrls(item: PublicSeoItem, imageOnly = false) {
  const list = Array.isArray(item.mediaList) ? item.mediaList : [];
  const isVideo = (url: string) => /\.(mp4|webm|ogg|mov)(\?|#|$)/i.test(url);
  // Product pages read the already-sanitized public catalog, which strips its
  // visibility flag after filtering. Portfolio seed media is public by default.
  // Keep explicit false authoritative without dropping either trusted source.
  const urls = list.filter((media: any) => media && media.showInShop !== false && (!imageOnly || media.type !== 'video'))
    .map((media: any) => safeHttpUrl(media.url)).filter((url: string) => url && (!imageOnly || !isVideo(url)));
  // An explicit media list is the source of truth for visibility. Falling back
  // to legacy image fields when all listed media is private can leak originals.
  if (Array.isArray(item.mediaList)) return [...new Set(urls)];
  const fallback = [item.imageUrl, item.image, item.src, ...(Array.isArray(item.images) ? item.images : [])]
    .map(safeHttpUrl).filter((url: string) => url && (!imageOnly || (url !== item.videoUrl && !isVideo(url) && !(item.fileType === 'video' && (url === item.imageUrl || url === item.src)))));
  return [...new Set(fallback)];
}

const encodedId = (id: string) => encodeURIComponent(id);
export const publicProductPath = (locale: PublicLocale, id: string) => `${locale === 'en' ? '/en' : ''}/product/${encodedId(id)}`;
export const publicArtworkPath = (locale: PublicLocale, id: string) => `${locale === 'en' ? '/en' : ''}/portfolio/${encodedId(id)}`;
function collectionLanding(slug: string) {
  return PUBLIC_SHOP_LANDINGS.find(landing => landing.slug === slug);
}

export function matchesPublicSeoLanding(item: PublicSeoItem, slug: string) {
  const landing = collectionLanding(slug);
  return Boolean(landing && catalogLabelKey(String(item[landing.filterField] || '')) === catalogLabelKey(landing.filterValue));
}

export function publicContentRoute(pathname: string, routeId = '') {
  const parts = pathname.split('/').filter(Boolean);
  if (pathname === '/sitemap.xml') return { resource: 'sitemap', id: '', locale: 'el' as PublicLocale };
  const locale: PublicLocale = parts[0] === 'en' ? 'en' : 'el';
  const offset = locale === 'en' ? 1 : 0;
  if (parts.length > offset + 2) return null;
  const section = parts[offset];
  if (section === 'collection') {
    const slug = parts[offset + 1] || routeId;
    return isPublicCollectionSlug(slug) ? { resource: 'collection', id: slug, locale } : null;
  }
  if (section !== 'product' && section !== 'portfolio') return null;
  let id = parts[offset + 1] || routeId;
  if (parts[offset + 1]) {
    try { id = decodeURIComponent(id); } catch { return null; }
  }
  if (!id || id.includes('/')) return null;
  return { resource: section === 'product' ? 'product' : 'artwork', id, locale };
}

function alternates(elUrl: string, enUrl: string) {
  return `<xhtml:link rel="alternate" hreflang="el" href="${escapeXml(SITE_URL + elUrl)}"/><xhtml:link rel="alternate" hreflang="en" href="${escapeXml(SITE_URL + enUrl)}"/><xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(SITE_URL + elUrl)}"/>`;
}

function sitemapUrl(path: string, alt?: { el: string; en: string }, images: string[] = []) {
  const links = alt ? alternates(alt.el, alt.en) : '';
  const imageTags = images.map(url => `<image:image><image:loc>${escapeXml(url)}</image:loc></image:image>`).join('');
  return `<url><loc>${escapeXml(SITE_URL + path)}</loc>${links}${imageTags}</url>`;
}

export function buildPublicSitemap({ products, artworks }: { products: PublicSeoItem[]; artworks: PublicSeoItem[] }) {
  const pages = [
    sitemapUrl('/', { el: '/', en: '/en/' }),
    sitemapUrl('/en/', { el: '/', en: '/en/' }),
    sitemapUrl('/portfolio/', { el: '/portfolio/', en: '/en/portfolio/' }),
    sitemapUrl('/en/portfolio/', { el: '/portfolio/', en: '/en/portfolio/' }),
  ];
  for (const item of products.filter(item => item.id && !item.isDeleted && !item.deletedAt)) {
    const el = publicProductPath('el', item.id), en = publicProductPath('en', item.id);
    const images = mediaUrls(item, true);
    pages.push(sitemapUrl(el, { el, en }, images), sitemapUrl(en, { el, en }, images));
  }
  for (const item of artworks.filter(item => item.id && !item.isDeleted && !item.deletedAt)) {
    const el = publicArtworkPath('el', item.id), en = publicArtworkPath('en', item.id);
    const images = mediaUrls(item, true);
    pages.push(sitemapUrl(el, { el, en }, images), sitemapUrl(en, { el, en }, images));
  }
  for (const landing of PUBLIC_SHOP_LANDINGS) {
    if (!products.some(item => !item.isDeleted && !item.deletedAt && matchesPublicSeoLanding(item, landing.slug))) continue;
    const el = publicCollectionPath('el', landing.slug), en = publicCollectionPath('en', landing.slug);
    pages.push(sitemapUrl(el, { el, en }), sitemapUrl(en, { el, en }));
  }
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${pages.join('')}</urlset>`;
}

function localizedProduct(item: PublicSeoItem, locale: PublicLocale) {
  return {
    name: localizedName(item, locale) || (locale === 'en' ? 'Handmade jewelry' : 'Χειροποίητο κόσμημα'),
    description: localizedDescription(item, locale),
  };
}

function localizedArtwork(item: PublicSeoItem, locale: PublicLocale) {
  const copy = localizedArt({
    id: item.id,
    title: String(item.title || item.name || item.titleEn || ''),
    description: String(item.description || ''),
    medium: String(item.medium || ''),
    titleEn: typeof item.titleEn === 'string' ? item.titleEn : undefined,
    descriptionEn: typeof item.descriptionEn === 'string' ? item.descriptionEn : undefined,
    mediumEn: typeof item.mediumEn === 'string' ? item.mediumEn : undefined,
  }, locale);
  return {
    ...copy,
    title: copy.title || (locale === 'en' ? 'Artwork' : 'Έργο τέχνης'),
    description: copy.description || (locale === 'el' ? copy.descriptionEn || '' : ''),
  };
}

export type ProductAppAssets = { script: string; styles: string[] };

function htmlPage({ locale, path, title, description, image, imageAlt, schema, body, alternateQuery = '', type = 'website', appAssets }: {
  locale: PublicLocale; path: string; title: string; description: string; image: string; imageAlt: string; schema: unknown; body: string; alternateQuery?: string; type?: 'website' | 'product'; appAssets?: ProductAppAssets;
}) {
  const elPath = path.replace(/^\/en(?=\/)/, '');
  const enPath = `/en${elPath}`;
  const alternateLocale = locale === 'en' ? 'el' : 'en';
  const alternatePath = locale === 'en' ? elPath : enPath;
  const languageLabel = locale === 'en' ? 'Language' : 'Γλώσσα';
  const alternateLabel = locale === 'en' ? 'ΕΛ' : 'EN';
  const isPortfolio = elPath.startsWith('/portfolio/');
  const home = publicPath(locale, isPortfolio ? 'portfolio' : undefined);
  const nav = `<header class="site-header"><div class="header-inner">
    <a class="brand" href="${publicPath(locale)}" aria-label="Aram Creations"><img src="/logo.svg" alt="" width="32" height="32"><span>aramcreations</span></a>
    <nav aria-label="${locale === 'en' ? 'Main navigation' : 'Κεντρική πλοήγηση'}">
      <a href="${publicPath(locale)}#shop-catalog"${isPortfolio ? '' : ' aria-current="true"'}>Shop</a>
      <a href="${publicPath(locale, 'portfolio')}#portfolio-catalog"${isPortfolio ? ' aria-current="true"' : ''}>Portfolio</a>
    </nav>
    <nav class="locale-nav" aria-label="${languageLabel}"><a href="${escapeHtml(alternatePath + alternateQuery)}" hreflang="${alternateLocale}" lang="${alternateLocale}" aria-label="${locale === 'en' ? 'Ελληνικά' : 'English'}">${alternateLabel}</a><a href="${home}?favorites=1" aria-label="${locale === 'en' ? 'Favorites' : 'Αγαπημένα'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg></a><a href="${home}?bag=1" aria-label="${locale === 'en' ? 'Shopping bag' : 'Τσάντα αγορών'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16l-1 13H5L4 8Zm4 0V6a4 4 0 0 1 8 0v2"/></svg></a></nav>
  </div></header>`;
  const imageUrl = image || `${SITE_URL}/logo.png`;
  const validAsset = (value: string) => /^\/assets\/[A-Za-z0-9._-]+\.(?:js|css)$/.test(value);
  const app = appAssets && validAsset(appAssets.script) && appAssets.styles.length && appAssets.styles.every(validAsset) ? appAssets : undefined;
  const appHead = app ? `${app.styles.map(href => `<link rel="stylesheet" href="${escapeHtml(href)}">`).join('')}<script type="module" src="${escapeHtml(app.script)}"></script>` : '';
  const rootStart = app ? '<div id="root" data-seo-product-shell>' : '';
  const rootEnd = app ? '</div>' : '';
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="index,follow,max-image-preview:large"><title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}"><link rel="canonical" href="${escapeHtml(SITE_URL + path)}"><link rel="alternate" hreflang="el" href="${escapeHtml(SITE_URL + elPath)}"><link rel="alternate" hreflang="en" href="${escapeHtml(SITE_URL + enPath)}"><link rel="alternate" hreflang="x-default" href="${escapeHtml(SITE_URL + elPath)}"><meta property="og:type" content="${type}"><meta property="og:locale" content="${locale === 'en' ? 'en_GB' : 'el_GR'}"><meta property="og:site_name" content="Aram Creations"><meta property="og:url" content="${escapeHtml(SITE_URL + path)}"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:image" content="${escapeHtml(imageUrl)}"><meta property="og:image:alt" content="${escapeHtml(imageAlt)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapeHtml(title)}"><meta name="twitter:description" content="${escapeHtml(description)}"><meta name="twitter:image" content="${escapeHtml(imageUrl)}"><meta name="twitter:image:alt" content="${escapeHtml(imageAlt)}"><script id="aram-schema-jsonld" type="application/ld+json">${jsonForScript(schema)}</script><link id="public-detail-style" rel="stylesheet" href="/assets/public-detail.css"><script defer src="/assets/public-detail-media.js"></script>${appHead}</head><body>${rootStart}${nav}<main class="wrap">${body}</main><footer class="wrap public-policy-links"><a href="${publicPath(locale)}#returns">${locale === 'en' ? 'Shipping and returns' : 'Αποστολές και επιστροφές'}</a><a href="${publicPath(locale)}#withdrawal">${locale === 'en' ? 'Withdraw from contract here' : 'Υπαναχώρηση από τη σύμβαση εδώ'}</a><a href="${publicPath(locale)}#privacy">${locale === 'en' ? 'Privacy policy' : 'Πολιτική απορρήτου'}</a></footer>${rootEnd}</body></html>`;
}

function noPhoto(locale: PublicLocale, hidden = false) {
  return `<div class="no-photo"${hidden ? ' data-photo-unavailable hidden' : ''}>${locale === 'en' ? 'No photo available' : 'Δεν υπάρχει φωτογραφία'}</div>`;
}

function publicPhoto(markup: string, locale: PublicLocale) {
  return markup ? `<div class="public-photo">${markup}${noPhoto(locale, true)}</div>` : noPhoto(locale);
}

function purchaseStatus(item: PublicSeoItem, locale: PublicLocale) {
  if (isSoldItem(item)) return locale === 'en' ? 'Sold' : 'Πουλήθηκε';
  if (isOrderableForSale(item)) return locale === 'en' ? 'Available' : 'Διαθέσιμο';
  return locale === 'en' ? 'Unavailable' : 'Μη διαθέσιμο';
}

export function renderPublicProduct(item: PublicSeoItem, locale: PublicLocale, fromCollection?: string | null, appAssets?: ProductAppAssets) {
  const path = publicProductPath(locale, item.id);
  const { name, description } = localizedProduct(item, locale);
  const images = mediaUrls(item, true);
  const image = images[0] || '';
  const videos = (Array.isArray(item.mediaList) ? item.mediaList : [])
    .filter(entry => entry?.type === 'video' && entry.showInShop !== false)
    .map(entry => safeHttpUrl(entry.url)).filter(Boolean);
  const videoLabel = locale === 'en' ? 'Product video' : 'Βίντεο προϊόντος';
  const videoMarkup = (url: string) => `<video controls playsinline preload="none" aria-label="${videoLabel}"><source src="${escapeHtml(compatibleVideoUrl(url))}">${videoLabel}</video>`;
  const rawPrice = item.price;
  const priceCents = rawPrice === null || rawPrice === undefined || (typeof rawPrice === 'string' && !rawPrice.trim())
    ? Number.NaN
    : moneyToCents(rawPrice);
  const price = Number.isFinite(priceCents) ? moneyFromCents(priceCents) : Number.NaN;
  // Checkout rejects free/zero-priced products, so don't advertise them as buyable here.
  const hasPrice = Number.isFinite(priceCents) && priceCents > 0 && !isSoldItem(item);
  const inStock = isAvailableForSale(item);
  // A Product snippet needs a real offer, review, or aggregate rating. Sold or
  // unpriced pieces have none, so describe their page without inventing one.
  const schema = hasPrice
    ? { '@context': 'https://schema.org', '@type': 'Product', '@id': SITE_URL + path + '#product', name, description, image: images, sku: item.id, url: SITE_URL + path, offers: { '@type': 'Offer', url: SITE_URL + path, priceCurrency: 'EUR', price: price.toFixed(2), availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', seller: { '@type': 'OnlineStore', name: 'Aram Creations', url: SITE_URL } } }
    : { '@context': 'https://schema.org', '@type': 'WebPage', '@id': SITE_URL + path + '#webpage', name, description: description || name, url: SITE_URL + path, inLanguage: locale };
  const shopPath = locale === 'en' ? '/en/' : '/';
  const canAddToBag = isOrderableForSale(item) && hasPrice;
  const itemPath = `${shopPath}?${canAddToBag ? 'addToBag' : 'product'}=${encodeURIComponent(item.id)}`;
  const actionText = canAddToBag
    ? (locale === 'en' ? 'Add to bag' : 'Προσθήκη στο καλάθι')
    : (locale === 'en' ? 'View item in shop' : 'Προβολή στο Shop');
  const collection = fromCollection && matchesPublicSeoLanding(item, fromCollection) ? collectionLanding(fromCollection) : undefined;
  const collectionName = collection && (locale === 'en' ? collection.labelEn : collection.labelEl);
  const status = purchaseStatus(item, locale);
  const body = `<nav class="breadcrumbs" aria-label="${locale === 'en' ? 'Breadcrumb' : 'Διαδρομή'}">
    <a href="${shopPath}#shop-catalog">Shop</a>
    ${collection ? `<span aria-hidden="true">/</span><a href="${escapeHtml(publicCollectionPath(locale, collection.slug))}">${escapeHtml(collectionName)}</a>` : ''}
  </nav>
  <article class="card product-card">
    <div class="product-intro"><h1>${escapeHtml(name)}</h1>
      <div class="buy"><div class="purchase-summary">
        ${hasPrice ? `<p class="price">${formatEuro(price, locale)}</p>` : ''}
    ${canAddToBag ? `<p>${locale === 'en' ? 'Shipping is added at checkout.' : 'Τα μεταφορικά προστίθενται στο ταμείο.'}</p>` : ''}
        <span class="availability">${status}</span>
      </div>
      <a class="cta${canAddToBag ? '' : ' cta-secondary'}" href="${escapeHtml(itemPath)}">${actionText}</a></div>
    </div>
    <div class="product-image">${image ? publicPhoto(`<img src="${escapeHtml(image)}" alt="${escapeHtml(name)}">`, locale) : videos.length ? videoMarkup(videos[0]) : noPhoto(locale)}</div>
    ${description ? `<p class="product-description">${escapeHtml(description)}</p>` : ''}
  </article>
  ${images.length > 1 || videos.length > (image ? 0 : 1) ? `<div class="gallery">${images.slice(1).map(url => publicPhoto(`<img src="${escapeHtml(url)}" alt="${escapeHtml(name)}" loading="lazy" decoding="async">`, locale)).join('')}${videos.slice(image ? 0 : 1).map(videoMarkup).join('')}</div>` : ''}`;
  return htmlPage({ locale, path, title: `${name} | Aram Creations`, description: description || name, image, imageAlt: name, schema, body, alternateQuery: collection ? `?from=${collection.slug}` : '', type: 'product', appAssets });
}

const collectionCopy: Record<string, { titleEl: string; titleEn: string; descriptionEl: string; descriptionEn: string }> = {
  'real-flowers': {
    titleEl: 'Κοσμήματα με Αληθινά Άνθη | Aram Creations', titleEn: 'Real Flower Jewelry | Aram Creations',
    descriptionEl: 'Ανακάλυψε χειροποίητα κολιέ, σκουλαρίκια και άλλα κοσμήματα με αληθινά άνθη. Δες τις φωτογραφίες, τις λεπτομέρειες και τη διαθεσιμότητα κάθε δημιουργίας.',
    descriptionEn: 'Explore handmade necklaces, earrings, and other jewelry featuring real flowers. Open each piece for its photos, details, and current availability.',
  },
  butterflies: {
    titleEl: 'Χειροποίητα Κοσμήματα με Πεταλούδες | Aram Creations', titleEn: 'Butterfly Jewelry | Aram Creations',
    descriptionEl: 'Δες χειροποίητα κοσμήματα με σχέδια πεταλούδας και άνοιξε κάθε δημιουργία για φωτογραφίες και λεπτομέρειες.',
    descriptionEn: 'Browse handmade jewelry with butterfly designs. Open each piece to see its photos and details.',
  },
  vintage: {
    titleEl: 'Vintage Χειροποίητα Κοσμήματα | Aram Creations', titleEn: 'Vintage Handmade Jewelry | Aram Creations',
    descriptionEl: 'Ανακάλυψε τη συλλογή vintage κοσμημάτων και δες τις φωτογραφίες, την περιγραφή και τη διαθεσιμότητα κάθε κομματιού.',
    descriptionEn: 'Explore the vintage jewelry collection and check each piece for photos, description, and current availability.',
  },
  'custom-made': {
    titleEl: 'Χειροποίητα Κοσμήματα κατά Παραγγελία | Aram Creations', titleEn: 'Custom Handmade Jewelry | Aram Creations',
    descriptionEl: 'Δες δημιουργίες κατά παραγγελία και επικοινώνησε με το ατελιέ για να συζητήσεις μια ιδέα ή ένα προσωποποιημένο έργο.',
    descriptionEn: 'Explore made-to-order work and contact the atelier to discuss a custom idea or project.',
  },
  'laser-cut-wood': {
    titleEl: 'Ξύλινες Δημιουργίες Laser Cut | Aram Creations', titleEn: 'Laser-Cut Wood Creations | Aram Creations',
    descriptionEl: 'Ανακάλυψε ξύλινες δημιουργίες με κοπή laser. Κάθε σελίδα προϊόντος περιλαμβάνει φωτογραφίες και διαθέσιμες λεπτομέρειες.',
    descriptionEn: 'Explore wooden creations made with laser cutting. Each product page includes photos and available details.',
  },
  '3d-printed': {
    titleEl: 'Δημιουργίες 3D Εκτύπωσης | Aram Creations', titleEn: '3D-Printed Creations | Aram Creations',
    descriptionEl: 'Δες επιλεγμένες δημιουργίες 3D εκτύπωσης και άνοιξε κάθε προϊόν για φωτογραφίες και διαθέσιμες πληροφορίες.',
    descriptionEn: 'Browse selected 3D-printed creations and open each product for photos and available details.',
  },
  necklaces: {
    titleEl: 'Χειροποίητα Κολιέ | Aram Creations', titleEn: 'Handmade Necklaces | Aram Creations',
    descriptionEl: 'Ανακάλυψε χειροποίητα κολιέ με αληθινά άνθη, ρητίνη, vintage σχέδια και άλλα υλικά. Δες φωτογραφίες, λεπτομέρειες και διαθεσιμότητα ανά κομμάτι.',
    descriptionEn: 'Explore handmade necklaces with real flowers, resin, vintage designs, and other materials. Check each piece for photos, details, and current availability.',
  },
  earrings: {
    titleEl: 'Χειροποίητα Σκουλαρίκια | Aram Creations', titleEn: 'Handmade Earrings | Aram Creations',
    descriptionEl: 'Δες χειροποίητα σκουλαρίκια με αληθινά άνθη, πεταλούδες, vintage σχέδια και άλλες δημιουργίες. Κάθε προϊόν έχει φωτογραφίες και διαθέσιμες λεπτομέρειες.',
    descriptionEn: 'Browse handmade earrings featuring real flowers, butterflies, vintage designs, and other styles. Each product page includes photos and available details.',
  },
};

export function renderPublicCollection(items: PublicSeoItem[], locale: PublicLocale, slug: PublicCollectionSlug) {
  const landing = collectionLanding(slug);
  const copy = collectionCopy[slug];
  if (!landing || !copy) return '';
  const path = publicCollectionPath(locale, slug);
  const title = locale === 'en' ? copy.titleEn : copy.titleEl;
  const description = locale === 'en' ? copy.descriptionEn : copy.descriptionEl;
  const products = items
    .filter(item => item.id && !item.isDeleted && !item.deletedAt && matchesPublicSeoLanding(item, slug))
    .sort((a, b) => Number(!isAvailableForSale(a)) - Number(!isAvailableForSale(b)) || localizedName(a, locale).localeCompare(localizedName(b, locale), locale))
    .slice(0, 12);
  const itemList = products.map((item, index) => {
    const name = localizedName(item, locale) || (locale === 'en' ? 'Handmade jewelry' : 'Χειροποίητο κόσμημα');
    const url = SITE_URL + publicProductPath(locale, item.id);
    return { '@type': 'ListItem', position: index + 1, url, name };
  });
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: title,
    description,
    url: SITE_URL + path,
    inLanguage: locale === 'en' ? 'en' : 'el',
    mainEntity: { '@type': 'ItemList', itemListElement: itemList },
  };
  const shopPath = locale === 'en' ? '/en/' : '/';
  const collectionPath = `${shopPath}?${landing.filterField}=${encodeURIComponent(landing.filterValue)}`;
  const cards = products.map(item => {
    const name = localizedName(item, locale) || (locale === 'en' ? 'Handmade jewelry' : 'Χειροποίητο κόσμημα');
    const image = mediaUrls(item, true)[0];
    const cardImage = wixImageFitUrl(image);
    const priceCents = moneyToCents(item.price);
    const priceText = Number.isFinite(priceCents) && priceCents > 0 && !isSoldItem(item)
      ? `<span class="collection-card-price">${formatEuro(moneyFromCents(priceCents), locale)}</span>`
      : '';
    const productPath = `${publicProductPath(locale, item.id)}?from=${encodeURIComponent(slug)}`;
    return `<li><a href="${escapeHtml(productPath)}"><div class="collection-card-media">${publicPhoto(image ? `<img src="${escapeHtml(cardImage)}"${cardImage !== image ? ` data-original-src="${escapeHtml(image)}"` : ''} alt="" loading="lazy" decoding="async">` : '', locale)}</div><h2>${escapeHtml(name)}</h2><div class="collection-card-meta">${priceText}<span class="collection-card-status">${purchaseStatus(item, locale)}</span></div></a></li>`;
  }).join('');
  const body = `<a class="back" href="${shopPath}#shop-catalog">${locale === 'en' ? '← Back to Shop' : '← Επιστροφή στο Shop'}</a><h1>${escapeHtml(title.replace(' | Aram Creations', ''))}</h1><p class="collection-intro">${escapeHtml(description)}</p><a class="cta" href="${escapeHtml(collectionPath)}#shop-catalog">${locale === 'en' ? 'Shop the full collection' : 'Δες όλη τη συλλογή'}</a><ul class="collection-grid">${cards}</ul>`;
  const image = products.map(item => mediaUrls(item, true)[0]).find(Boolean) || '/logo.png';
  return htmlPage({ locale, path, title, description, image, imageAlt: title, schema, body });
}

function artworkPreview(url: string, alt: string, dimension: number, desktopDimension?: number) {
  const { src, srcSet } = wixImagePreview(url, dimension);
  const desktop = desktopDimension ? wixImagePreview(url, desktopDimension).srcSet : undefined;
  const image = `<img src="${escapeHtml(src)}"${src !== url ? ` data-original-src="${escapeHtml(url)}"` : ''}${srcSet ? ` srcset="${escapeHtml(srcSet)}"` : ''} alt="${escapeHtml(alt)}"${desktopDimension ? ' loading="lazy" decoding="async"' : ''}>`;
  return desktop ? `<picture><source media="(min-width: 681px)" srcset="${escapeHtml(desktop)}">${image}</picture>` : image;
}

export function renderPublicArtwork(item: PublicSeoItem, locale: PublicLocale) {
  const path = publicArtworkPath(locale, item.id);
  const { title, description, medium } = localizedArtwork(item, locale);
  const images = mediaUrls(item, true);
  const media = (Array.isArray(item.mediaList) ? item.mediaList : []).filter((entry: any) => entry?.showInShop !== false && safeHttpUrl(entry?.url) && entry.type !== 'video' && !/\.(mp4|webm|ogg|mov)(\?|#|$)/i.test(entry.url));
  const image = images[0] || '';
  const schema = { '@context': 'https://schema.org', '@type': 'CreativeWork', '@id': SITE_URL + path + '#work', name: title, description, image: images, url: SITE_URL + path, creator: { '@type': 'Organization', name: 'Aram Creations', url: SITE_URL } };
  const portfolioPath = locale === 'en' ? '/en/portfolio/' : '/portfolio/';
  const body = `<a class="back" href="${portfolioPath}#portfolio-catalog">${locale === 'en' ? '← Back to Portfolio' : '← Επιστροφή στο Portfolio'}</a><article class="card">${publicPhoto(image ? artworkPreview(image, title, 480) : '', locale)}<div><h1>${escapeHtml(title)}</h1>${description ? `<p>${escapeHtml(description)}</p>` : ''}${medium ? `<p>${escapeHtml(medium)}${item.year ? ` · ${escapeHtml(item.year)}` : ''}</p>` : item.year ? `<p>${escapeHtml(item.year)}</p>` : ''}</div></article>${media.length > 1 ? `<div class="gallery">${media.slice(1).map((entry: any) => publicPhoto(artworkPreview(safeHttpUrl(entry.url), entry.title || title, 240, 560), locale)).join('')}</div>` : ''}`;
  return htmlPage({ locale, path, title: `${title} | Portfolio | Aram Creations`, description: description || title, image, imageAlt: title, schema, body });
}

export function buildBaseSitemapPages() {
  return [
    { path: '/', alt: '/en/' }, { path: '/en/', alt: '/' },
    { path: '/portfolio/', alt: '/en/portfolio/' }, { path: '/en/portfolio/', alt: '/portfolio/' },
  ];
}
