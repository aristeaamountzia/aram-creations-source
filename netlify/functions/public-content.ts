import { previewCspHeader, previewCspValue } from '../../src/lib/preview-csp';
import { adminDatabase } from '../../server/admin-database';
import { projectPublicPortfolio } from '../../server/public-portfolio-catalog';
import {
  buildPublicSitemap,
  matchesPublicSeoLanding,
  publicContentRoute,
  renderPublicArtwork,
  renderPublicCollection,
  renderPublicProduct,
  type PublicSeoItem,
} from '../../src/lib/public-seo';
import { isPublicCollectionSlug } from '../../src/lib/public-locale';

// Functions return their own headers. Keep these aligned with the static routes in netlify.toml.
const reportOnly = previewCspValue(process.env.CONTEXT);
const headers = {
  ...(reportOnly ? { [previewCspHeader]: reportOnly } : {}),
  'Cache-Control': 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

// Bind public SEO URLs directly to this function. Rewrites can lose to the
// site's existing SPA fallback, so sitemap and item routes must be explicit.
export const config = {
  path: ['/sitemap.xml', '/product/:id', '/en/product/:id', '/portfolio/:id', '/en/portfolio/:id', '/collection/:id', '/en/collection/:id', '/api/public-portfolio'],
};

function html(body: string, status = 200) {
  return new Response(body, { status, headers: {
    ...headers, ...(status >= 400 ? { 'Cache-Control': 'no-store' } : {}), 'Content-Type': 'text/html; charset=utf-8'
  } });
}

function xml(body: string) {
  return new Response(body, { headers: { ...headers, 'Content-Type': 'application/xml; charset=utf-8' } });
}

function missingPage(locale: 'el' | 'en') {
  const en = locale === 'en';
  return html(`<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${en ? 'Page not found' : 'Η σελίδα δεν βρέθηκε'} | Aram Creations</title></head><body><main><h1>${en ? 'Page not found' : 'Η σελίδα δεν βρέθηκε'}</h1><p>${en ? 'This page is unavailable.' : 'Αυτή η σελίδα δεν είναι διαθέσιμη.'}</p><a href="${en ? '/en/' : '/'}">${en ? 'Return to Shop' : 'Επιστροφή στο Shop'}</a></main></body></html>`, 404);
}

type PublicContentDatabase = ReturnType<typeof adminDatabase>['db'];

async function readPublicCatalog(db: PublicContentDatabase) {
  const productSnapshot = await db.collection('shopCatalog').get();
  return productSnapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })) as PublicSeoItem[];
}

async function readPublicArtworks(db: PublicContentDatabase) {
  const snapshot = await db.collection('portfolio').get();
  return projectPublicPortfolio(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })));
}

async function readPublicItem(db: PublicContentDatabase, resource: string, id: string): Promise<PublicSeoItem | null> {
  const collection = resource === 'product' ? 'shopCatalog' : 'portfolio';
  const snapshot = await db.collection(collection).doc(id).get();
  const remote = snapshot.exists ? [{ ...snapshot.data(), id: snapshot.id } as PublicSeoItem] : [];
  if (resource === 'product') return remote[0] || null;
  return projectPublicPortfolio(remote, id)[0] || null;
}

export function createPublicContentHandler(connect: () => { db: PublicContentDatabase } = adminDatabase) {
  async function respond(request: Request, context?: { params?: Record<string, string> }) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return html('Method not allowed', 405);
    try {
      const url = new URL(request.url);
      if (url.pathname === '/api/public-portfolio') {
        return Response.json(await readPublicArtworks(connect().db), {
          headers: { ...headers, 'Cache-Control': 'no-store' },
        });
      }
      const route = publicContentRoute(url.pathname, context?.params?.id || '');
      const legacy = url.pathname === '/.netlify/functions/public-content' ? url.searchParams : null;
      const resource = route?.resource || legacy?.get('resource');
      if (resource === 'sitemap') {
        const { db } = connect();
        const [products, artworks] = await Promise.all([readPublicCatalog(db), readPublicArtworks(db)]);
        return xml(buildPublicSitemap({ products, artworks }));
      }

      const locale = route?.locale || (legacy?.get('locale') === 'en' || url.pathname.startsWith('/en/') ? 'en' : 'el');
      const id = route?.id || legacy?.get('id') || '';
      if (!id || id.includes('/')) return missingPage(locale);

      if (resource === 'product' || resource === 'artwork') {
        const item = await readPublicItem(connect().db, resource, id);
        if (!item || item.isDeleted || item.deletedAt) return missingPage(locale);
        return html(resource === 'product' ? renderPublicProduct(item, locale, url.searchParams.get('from')) : renderPublicArtwork(item, locale));
      }
      if (resource === 'collection' && isPublicCollectionSlug(id)) {
        const catalog = await readPublicCatalog(connect().db);
        const items = catalog.filter(item => !item.isDeleted && !item.deletedAt && matchesPublicSeoLanding(item, id));
        return items.length ? html(renderPublicCollection(items, locale, id)) : missingPage(locale);
      }
      return missingPage(locale);
    } catch {
      // Never return an incomplete sitemap: a data read failure is an explicit 503.
      return new Response('Public content is temporarily unavailable.', {
        status: 503,
        headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
  }

  return async (request: Request, context?: { params?: Record<string, string> }) => {
    const response = await respond(request, context);
    return request.method === 'HEAD' ? new Response(null, response) : response;
  };
}

export default createPublicContentHandler();
