import assert from 'node:assert/strict';
import test from 'node:test';
import { createPublicContentHandler } from '../netlify/functions/public-content';
import { projectPublicPortfolio } from '../server/public-portfolio-catalog';

const fixtures: Record<string, Record<string, Record<string, unknown>>> = {
    shopCatalog: {
        'qa-necklace': {
            name: 'Δοκιμαστικό κολιέ', titleEn: 'QA necklace', category: ' ΚΟΛΙΕ ', price: 20, stock: 1, status: 'Διαθέσιμο'
        },
        'qa-archived-product': { name: 'QA archived product', category: 'Κολιέ', isDeleted: true },
    },
    portfolio: {
        'qa-artwork': { title: 'Δοκιμαστικό έργο', titleEn: 'QA artwork', adminNote: 'QA private metadata' },
        'qa-archived-artwork': { title: 'QA archived artwork', deletedAt: '2026-11-30' },
    },
};
const document = (id: string, fields?: Record<string, unknown>) => ({ id, exists: Boolean(fields), data: () => fields });
const db = {
    collection(name: string) {
        const rows = fixtures[name];
        assert.ok(rows, `Unexpected collection: ${name}`);
        return {
            get: async () => ({ docs: Object.entries(rows).map(([id, fields]) => document(id, fields)) }),
            doc: (id: string) => ({ get: async () => document(id, rows[id]) })
        };
    },
};
type Connect = NonNullable<Parameters<typeof createPublicContentHandler>[0]>;
const handler = createPublicContentHandler(() => ({ db } as unknown as ReturnType<Connect>));
const origin = 'https://aramcreationsofficial.netlify.app';
const request = (path: string, method = 'GET') => handler(new Request(origin + path, { method }));

test('product SEO response includes the matching storefront entry and retains crawlable metadata and fallback', async () => {
    const withApp = createPublicContentHandler(() => ({ db } as unknown as ReturnType<Connect>), { script: '/assets/index-qa.js', styles: ['/assets/index-qa.css'] });
    const response = await withApp(new Request(origin + '/en/product/qa-necklace'));
    const page = await response.text();
    assert.match(page, /<div id="root" data-seo-product-shell>/);
    assert.match(page, /<script type="module" src="\/assets\/index-qa\.js"><\/script>/);
    assert.match(page, /<link rel="stylesheet" href="\/assets\/index-qa\.css">/);
    assert.match(page, /rel="canonical" href="https:\/\/aramcreationsofficial\.netlify\.app\/en\/product\/qa-necklace"/);
    assert.match(page, /"@type":"Product"/);
    assert.match(page, /QA necklace/);
    const art = await withApp(new Request(origin + '/en/portfolio/qa-artwork'));
    assert.doesNotMatch(await art.text(), /data-seo-product-shell/);
});

test('public Function responses carry the same browser protections as the static storefront', async () => {
    for (const [path, method, status] of [
        ['/en/product/qa-necklace', 'GET', 200],
        ['/portfolio/qa-artwork', 'GET', 200],
        ['/en/collection/necklaces', 'GET', 200],
        ['/sitemap.xml', 'HEAD', 200],
        ['/product/missing', 'GET', 404]
    ] as const) {
        const response = await request(path, method);
        assert.equal(response.status, status, path);
        assert.equal(response.headers.get('x-content-type-options'), 'nosniff', path);
        assert.equal(response.headers.get('x-frame-options'), 'DENY', path);
        assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin', path);
        assert.equal(response.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()', path);
    }
});

test('sitemap and localized collection handler agree on normalized catalog labels', async () => {
    const sitemap = await request('/sitemap.xml');
    assert.equal(sitemap.status, 200);
    assert.match(sitemap.headers.get('content-type')!, /application\/xml/);
    const xml = await sitemap.text();
    assert.ok(xml.includes(`<loc>${origin}/en/collection/necklaces</loc>`));
    assert.doesNotMatch(xml, /qa-archived/);
    for (const prefix of ['', '/en']) {
        const path = `${prefix}/collection/necklaces`;
        const response = await request(path);
        assert.equal(response.status, 200);
        const page = await response.text();
        assert.ok(page.includes(`rel="canonical" href="${origin}${path}"`));
        assert.ok(page.includes(`href="${prefix}/product/qa-necklace?from=necklaces"`));
        const product = await request(`${prefix}/product/qa-necklace?from=necklaces`);
        assert.equal(product.status, 200);
        assert.ok((await product.text()).includes(`href="${path}">`));
        assert.doesNotMatch(page, /qa-archived/);
    }
});

test('public paths control resource, identity and locale while the old function endpoint still resolves', async () => {
    const product = await request('/en/product/qa-necklace?resource=sitemap&id=qa-archived-product&locale=el');
    assert.equal(product.status, 200);
    const page = await product.text();
    assert.match(page, /<html lang="en">/);
    assert.match(page, /"@type":"Product"/);
    assert.ok(page.includes(`rel="canonical" href="${origin}/en/product/qa-necklace"`));
    assert.match(page, /hreflang="el"/);
    const artwork = await request('/en/portfolio/qa-artwork');
    assert.match(await artwork.text(), /"@type":"CreativeWork"/);
    assert.equal((await request('/.netlify/functions/public-content?resource=product&id=qa-necklace&locale=en')).status, 200);
});

test('archived, missing and malformed routes stay uncacheable and HEAD has no body', async () => {
    for (const path of ['/en/portfolio/qa-archived-artwork', '/product/qa-archived-product', '/product/missing',
        '/en/product/qa-necklace/extra', '/collection/bogus?resource=product&id=qa-necklace']) {
        const response = await request(path);
        assert.equal(response.status, 404, path);
        assert.equal(response.headers.get('cache-control'), 'no-store', path);
        assert.equal(response.headers.get('netlify-cdn-cache-control'), 'no-store', path);
    }
    const head = await request('/sitemap.xml', 'HEAD');
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
    assert.equal((await request('/sitemap.xml', 'POST')).status, 405);
    const offline = createPublicContentHandler(() => { throw new Error('fixture database unavailable'); });
    const response = await offline(new Request(origin + '/sitemap.xml'));
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('netlify-cdn-cache-control'), 'no-store');
});

test('missing public pages provide a localized return while retaining 404', async () => {
    for (const [prefix, label] of [['', 'Επιστροφή στο Shop'], ['/en', 'Return to Shop']] as const) {
        for (const path of ['/product/missing', '/portfolio/missing', '/collection/bogus']) {
            const response = await request(prefix + path);
            const body = await response.text();
            assert.equal(response.status, 404);
            assert.ok(body.includes(label));
            assert.ok(body.includes(`href="${prefix || ''}/"`));
            assert.match(body, /name="robots" content="noindex"/);
        }
    }
});

test('Portfolio JSON and SEO share the active allowlist and cache the gallery response briefly', async () => {
    const response = await request('/api/public-portfolio');
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control')!, /s-maxage=300/);
    const catalog = await response.text();
    assert.match(catalog, /QA artwork/);
    assert.doesNotMatch(catalog, /qa-archived-artwork|QA private metadata|drw-02/);
    assert.equal((await request('/portfolio/drw-02')).status, 404);
    assert.doesNotMatch(await (await request('/sitemap.xml')).text(), /drw-02/);
    assert.doesNotMatch(await (await request('/en/portfolio/qa-artwork')).text(), /QA private metadata/);
    assert.equal((await request('/api/public-portfolio', 'POST')).status, 405);
});

test('Portfolio artwork keeps its real photos when legacy media contains demo footage', () => {
    const artworkIds = ['artp-02', 'artp-03'];
    const demo = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4';
    const artwork = projectPublicPortfolio([]).filter(item => artworkIds.includes(item.id));
    assert.equal(artwork.length, artworkIds.length);
    for (const item of artwork) {
        assert.ok(item.image);
        assert.equal(item.mediaList?.length, 4);
        assert.ok(item.mediaList?.every(media => media.type === 'image'));
        const [overridden] = projectPublicPortfolio([{
            id: item.id,
            mediaList: [{ url: demo, type: 'video' }, ...item.mediaList!],
        }], item.id);
        assert.deepEqual(overridden.mediaList, item.mediaList);
    }

    const [legacy] = projectPublicPortfolio([{
        id: 'qa-artwork',
        image: 'https://example.com/artwork.jpg',
        videoUrl: demo,
    }], 'qa-artwork');
    assert.deepEqual(legacy.mediaList?.map(media => media.type), ['image']);
});

test('public catalog JSON excludes archived items and repeated requests reuse one collection read', async () => {
    const reads: Record<string, number> = {};
    const countingDb = {
        collection(name: string) {
            const rows = fixtures[name];
            assert.ok(rows, `Unexpected collection: ${name}`);
            return {
                get: async () => {
                    reads[name] = (reads[name] || 0) + 1;
                    return { docs: Object.entries(rows).map(([id, fields]) => document(id, fields)) };
                },
                doc: (id: string) => ({ get: async () => document(id, rows[id]) })
            };
        },
    };
    const cachedHandler = createPublicContentHandler(() => ({ db: countingDb } as unknown as ReturnType<Connect>));
    const get = (path: string) => cachedHandler(new Request(origin + path));

    const first = await get('/api/public-catalog');
    assert.equal(first.status, 200);
    assert.match(first.headers.get('cache-control')!, /s-maxage=300/);
    const catalog = await first.json() as Array<{ id: string }>;
    assert.deepEqual(catalog.map(item => item.id), ['qa-necklace']);

    // Repeat catalog, portfolio, sitemap and collection requests inside the
    // TTL window must not re-read whole Firestore collections per visitor.
    assert.equal((await get('/api/public-catalog')).status, 200);
    assert.equal((await get('/api/public-portfolio')).status, 200);
    assert.equal((await get('/api/public-portfolio')).status, 200);
    assert.equal((await get('/sitemap.xml')).status, 200);
    assert.equal((await get('/collection/necklaces')).status, 200);
    assert.deepEqual(reads, { shopCatalog: 1, portfolio: 1 });
});
