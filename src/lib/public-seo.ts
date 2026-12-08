import { localizedDescription, localizedName } from './public-copy';
import { localizedArt } from './portfolio-copy';
import { catalogLabelKey } from './catalog-labels';
import { isAvailableForSale, isOrderableForSale } from './stock-edit';
import { isPublicCollectionSlug, PUBLIC_SHOP_LANDINGS, publicCollectionPath, type PublicCollectionSlug, type PublicLocale } from './public-locale';
import { wixImageFitUrl, wixImagePreview } from './wix-image-url';
import { moneyFromCents, moneyToCents } from './money';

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

function htmlPage({ locale, path, title, description, image, imageAlt, schema, body, type = 'website' }: {
  locale: PublicLocale; path: string; title: string; description: string; image: string; imageAlt: string; schema: unknown; body: string; type?: 'website' | 'product';
}) {
  const elPath = path.replace(/^\/en(?=\/)/, '');
  const enPath = `/en${elPath}`;
  const alternateLocale = locale === 'en' ? 'el' : 'en';
  const alternatePath = locale === 'en' ? elPath : enPath;
  const languageLabel = locale === 'en' ? 'Language' : 'Γλώσσα';
  const alternateLabel = locale === 'en' ? 'Ελληνικά' : 'English';
  const languageNav = `<nav class="locale-nav" aria-label="${languageLabel}"><a href="${escapeHtml(alternatePath)}" hreflang="${alternateLocale}" lang="${alternateLocale}">${alternateLabel}</a></nav>`;
  const imageUrl = image || `${SITE_URL}/logo.png`;
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="index,follow,max-image-preview:large"><title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}"><link rel="canonical" href="${escapeHtml(SITE_URL + path)}"><link rel="alternate" hreflang="el" href="${escapeHtml(SITE_URL + elPath)}"><link rel="alternate" hreflang="en" href="${escapeHtml(SITE_URL + enPath)}"><link rel="alternate" hreflang="x-default" href="${escapeHtml(SITE_URL + elPath)}"><meta property="og:type" content="${type}"><meta property="og:locale" content="${locale === 'en' ? 'en_GB' : 'el_GR'}"><meta property="og:site_name" content="Aram Creations"><meta property="og:url" content="${escapeHtml(SITE_URL + path)}"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:image" content="${escapeHtml(imageUrl)}"><meta property="og:image:alt" content="${escapeHtml(imageAlt)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapeHtml(title)}"><meta name="twitter:description" content="${escapeHtml(description)}"><meta name="twitter:image" content="${escapeHtml(imageUrl)}"><meta name="twitter:image:alt" content="${escapeHtml(imageAlt)}"><script type="application/ld+json">${jsonForScript(schema)}</script><style>:root{font-family:Arial,sans-serif;color:#181818;background:#fafafa}*{box-sizing:border-box}body{margin:0}.wrap{max-width:980px;margin:auto;padding:clamp(1rem,4vw,3rem)}.locale-nav{max-width:980px;margin:0 auto;padding:1rem clamp(1rem,4vw,3rem) 0;display:flex;justify-content:flex-end}.locale-nav a{display:inline-flex;min-height:44px;align-items:center;padding:.55rem .8rem;border:1px solid #d6d3d1;border-radius:.5rem;background:#fff;font-weight:600;text-decoration:none}.locale-nav a:focus-visible{outline:2px solid #181818;outline-offset:2px}a{color:inherit;text-underline-offset:.2em}.back{display:inline-block;margin-bottom:1.5rem}.card{display:grid;grid-template-columns:minmax(0,1fr) minmax(16rem,.9fr);gap:clamp(1.5rem,5vw,4rem);align-items:start;background:white;border:1px solid #e4e4e4;border-radius:1rem;padding:clamp(1rem,4vw,2.5rem)}img{display:block;width:100%;height:auto;max-height:70vh;object-fit:contain;background:#f4f4f4;border-radius:.5rem}h1{font-size:clamp(1.75rem,4vw,2.6rem);line-height:1.15;margin:.25rem 0 1rem}p{line-height:1.7;color:#555}.price{font-size:1.25rem;font-weight:700;margin:1.5rem 0}.cta{display:inline-block;padding:.8rem 1.1rem;border-radius:.5rem;background:#181818;color:white;text-decoration:none}.gallery{display:grid;grid-template-columns:repeat(auto-fit,minmax(7rem,1fr));gap:.75rem;margin-top:1rem}.gallery img{height:8rem;object-fit:cover}@media(max-width:680px){.card{grid-template-columns:1fr}}</style></head><body>${languageNav}<main class="wrap">${body}</main></body></html>`;
}

export function renderPublicProduct(item: PublicSeoItem, locale: PublicLocale) {
  const path = publicProductPath(locale, item.id);
  const { name, description } = localizedProduct(item, locale);
  const images = mediaUrls(item, true);
  const image = images[0] || '';
  const rawPrice = item.price;
  const priceCents = rawPrice === null || rawPrice === undefined || (typeof rawPrice === 'string' && !rawPrice.trim())
    ? Number.NaN
    : moneyToCents(rawPrice);
  const price = Number.isFinite(priceCents) ? moneyFromCents(priceCents) : Number.NaN;
  // Checkout rejects free/zero-priced products, so don't advertise them as buyable here.
  const hasPrice = Number.isFinite(priceCents) && priceCents > 0;
  const inStock = isAvailableForSale(item);
  const schema = { '@context': 'https://schema.org', '@type': 'Product', '@id': SITE_URL + path + '#product', name, description, image: images, sku: item.id, url: SITE_URL + path, offers: hasPrice ? { '@type': 'Offer', url: SITE_URL + path, priceCurrency: 'EUR', price: price.toFixed(2), availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', seller: { '@type': 'OnlineStore', name: 'Aram Creations', url: SITE_URL } } : undefined };
  const shopPath = locale === 'en' ? '/en/' : '/';
  const canAddToBag = isOrderableForSale(item) && hasPrice;
  const itemPath = `${shopPath}?${canAddToBag ? 'addToBag' : 'product'}=${encodeURIComponent(item.id)}`;
  const actionText = canAddToBag
    ? (locale === 'en' ? 'Add to bag' : 'Προσθήκη στην τσάντα')
    : (locale === 'en' ? 'View item in shop' : 'Προβολή στο Shop');
  const body = `<a class="back" href="${shopPath}">${locale === 'en' ? '← Back to Shop' : '← Επιστροφή στο Shop'}</a><article class="card">${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(name)}">` : '<div aria-hidden="true"></div>'}<div><h1>${escapeHtml(name)}</h1>${description ? `<p>${escapeHtml(description)}</p>` : ''}${hasPrice ? `<p class="price">€${price.toFixed(2)}</p>` : ''}<a class="cta" href="${escapeHtml(itemPath)}">${actionText}</a></div></article>${images.length > 1 ? `<div class="gallery">${images.slice(1).map(url => `<img src="${escapeHtml(url)}" alt="${escapeHtml(name)}">`).join('')}</div>` : ''}`;
  return htmlPage({ locale, path, title: `${name} | Aram Creations`, description: description || name, image, imageAlt: name, schema, body, type: 'product' });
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
    const priceText = Number.isFinite(priceCents) && priceCents > 0
      ? `<p>${new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'el-GR', { style: 'currency', currency: 'EUR' }).format(moneyFromCents(priceCents))}</p>`
      : '';
    return `<li><a href="${escapeHtml(publicProductPath(locale, item.id))}" style="display:block;padding:.75rem;border:1px solid #e4e4e4;border-radius:.75rem;background:#fff;text-decoration:none">${image ? `<img src="${escapeHtml(cardImage)}" alt="${escapeHtml(name)}" loading="lazy" decoding="async" style="width:100%;height:14rem;object-fit:cover;border-radius:.5rem">` : ''}<h2 style="font-size:1rem;line-height:1.35;margin:.75rem 0 .25rem">${escapeHtml(name)}</h2>${priceText}</a></li>`;
  }).join('');
  const body = `<a class="back" href="${shopPath}">${locale === 'en' ? '← Back to Shop' : '← Επιστροφή στο Shop'}</a><h1>${escapeHtml(title.replace(' | Aram Creations', ''))}</h1><p style="max-width:48rem;line-height:1.7;color:#555">${escapeHtml(description)}</p><a class="cta" href="${escapeHtml(collectionPath)}">${locale === 'en' ? 'Shop the full collection' : 'Δες όλη τη συλλογή'}</a><ul style="list-style:none;padding:0;margin:2rem 0;display:grid;grid-template-columns:repeat(auto-fit,minmax(12rem,1fr));gap:1rem">${cards}</ul>`;
  const image = products.map(item => mediaUrls(item, true)[0]).find(Boolean) || '/logo.png';
  return htmlPage({ locale, path, title, description, image, imageAlt: title, schema, body });
}

function artworkPreview(url: string, alt: string, dimension: number, desktopDimension?: number) {
  const { src, srcSet } = wixImagePreview(url, dimension);
  const desktop = desktopDimension ? wixImagePreview(url, desktopDimension).srcSet : undefined;
  const image = `<img src="${escapeHtml(src)}"${srcSet ? ` srcset="${escapeHtml(srcSet)}"` : ''} alt="${escapeHtml(alt)}"${desktopDimension ? ' loading="lazy" decoding="async"' : ''}>`;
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
  const body = `<a class="back" href="${portfolioPath}">${locale === 'en' ? '← Back to Portfolio' : '← Επιστροφή στο Portfolio'}</a><article class="card">${image ? artworkPreview(image, title, 480) : '<div aria-hidden="true"></div>'}<div><h1>${escapeHtml(title)}</h1>${description ? `<p>${escapeHtml(description)}</p>` : ''}${medium ? `<p>${escapeHtml(medium)}${item.year ? ` · ${escapeHtml(item.year)}` : ''}</p>` : item.year ? `<p>${escapeHtml(item.year)}</p>` : ''}</div></article>${media.length > 1 ? `<div class="gallery">${media.slice(1).map((entry: any) => artworkPreview(safeHttpUrl(entry.url), entry.title || title, 240, 560)).join('')}</div>` : ''}`;
  return htmlPage({ locale, path, title: `${title} | Portfolio | Aram Creations`, description: description || title, image, imageAlt: title, schema, body });
}

export function buildBaseSitemapPages() {
  return [
    { path: '/', alt: '/en/' }, { path: '/en/', alt: '/' },
    { path: '/portfolio/', alt: '/en/portfolio/' }, { path: '/en/portfolio/', alt: '/portfolio/' },
  ];
}
