import assert from 'node:assert/strict';
import test from 'node:test';
import { renderPublicArtwork, renderPublicCollection, renderPublicProduct } from '../src/lib/public-seo';

test('public detail navigation links to the correct localized favorites and bag', () => {
  const product = renderPublicProduct({ id: 'p-nav', name: 'Test' }, 'en');
  assert.match(product, /href="\/en\/\?favorites=1"/);
  assert.match(product, /href="\/en\/\?bag=1"/);
  const artwork = renderPublicArtwork({ id: 'a-nav', title: 'Test' }, 'el');
  assert.match(artwork, /href="\/portfolio\/\?favorites=1"/);
  assert.match(artwork, /href="\/portfolio\/\?bag=1"/);
});

test('generated product metadata uses product Open Graph type and localized image hints', () => {
  const html = renderPublicProduct({
    id: 'sample-product',
    name: 'Χειροποίητο Κολιέ',
    titleEn: 'Handmade Necklace',
    description: 'Χειροποίητο κολιέ με αληθινό άνθος.',
    descriptionEn: 'A handmade necklace with a real flower.',
    status: 'Διαθέσιμο',
    stock: 1,
    price: 25,
    imageUrl: 'https://example.com/sample.jpg',
  }, 'en');

  assert.match(html, /<html lang="en">/);
  assert.match(html, /<meta property="og:type" content="product">/);
  assert.match(html, /<meta property="og:locale" content="en_GB">/);
  assert.match(html, /<meta property="og:image:alt" content="Handmade Necklace">/);
  assert.match(html, /<meta name="twitter:image:alt" content="Handmade Necklace">/);
  assert.match(html, /<link rel="canonical" href="https:\/\/aramcreationsofficial\.netlify\.app\/en\/product\/sample-product">/);
  assert.match(html, /href="\/en\/\?addToBag=sample-product"/);
  assert.match(html, /Add to bag<\/a>/);
});

test('unavailable product detail pages return to the shop without an add-to-bag action', () => {
  const html = renderPublicProduct({
    id: 'sold-product',
    name: 'Sold Necklace',
    status: 'Πουλήθηκε',
    stock: 0,
    price: 25,
  }, 'en');

  assert.match(html, /href="\/en\/\?product=sold-product"/);
  assert.match(html, /View item in shop<\/a>/);
  assert.doesNotMatch(html, /addToBag=sold-product/);
});

test('only products with a real displayed price emit Product offer markup', () => {
  const schema = (html: string) => JSON.parse(html.match(/<script[^>]*type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]);
  for (const locale of ['el', 'en'] as const) {
    for (const item of [
      { id: 'sold', name: 'Sold item', status: 'Πουλήθηκε', stock: 0, price: 25 },
      { id: 'unpriced', name: 'Unpriced item', status: 'Διαθέσιμο', stock: 1, price: 0 },
    ]) {
      const html = renderPublicProduct(item, locale);
      const data = schema(html);
      assert.equal(data['@type'], 'WebPage');
      assert.equal(data.inLanguage, locale);
      assert.equal(data.offers, undefined);
      assert.doesNotMatch(html, /"@type":"Product"/);
      assert.doesNotMatch(html, /addToBag=/);
    }
    for (const [status, stock, expected] of [['Διαθέσιμο', 1, 'InStock'], ['Μη διαθέσιμο', 0, 'OutOfStock']] as const) {
      const data = schema(renderPublicProduct({ id: 'priced', name: 'Priced item', status, stock, price: 25 }, locale));
      assert.equal(data['@type'], 'Product');
      assert.equal(data.offers.price, '25.00');
      assert.equal(data.offers.availability, `https://schema.org/${expected}`);
      assert.equal(data.review, undefined);
      assert.equal(data.aggregateRating, undefined);
    }
  }
});

test('products without a positive price are not shown as free or offered for direct purchase', () => {
  for (const price of [undefined, null, '', 'not-a-price', 0, -1, 0.001, 0.004]) {
    const html = renderPublicProduct({
      id: 'unpriced-product',
      name: 'Unpriced Necklace',
      status: 'Διαθέσιμο',
      stock: 1,
      price,
    }, 'en');

    assert.doesNotMatch(html, /€0\.00/);
    assert.doesNotMatch(html, /"price":"0\.00"/);
    assert.doesNotMatch(html, /addToBag=unpriced-product/);
    assert.match(html, /\?product=unpriced-product/);
  }
});

test('a price that rounds below one cent is not offered for direct purchase', () => {
  const html = renderPublicProduct({
    id: 'sub-cent-product',
    name: 'Sub-cent Necklace',
    status: 'Διαθέσιμο',
    stock: 1,
    price: 0.004,
  }, 'en');

  assert.match(html, /\?product=sub-cent-product/);
  assert.doesNotMatch(html, /addToBag=sub-cent-product/);
  assert.doesNotMatch(html, /€0\.00/);
});

test('product page price text and structured data use checkout cents', () => {
  const html = renderPublicProduct({ id: 'rounding-product', name: 'Rounding product', price: 2.675, status: 'Διαθέσιμο', stock: 1 }, 'en');
  assert.match(html, /<p class="price">€2\.68<\/p>/);
  assert.match(html, /"price":"2\.68"/);
});

test('collection cards omit invalid prices and use checkout-cent rounding', () => {
  const shared = { collection: 'Real Flowers Collection', status: 'Διαθέσιμο', stock: 1 };
  const html = renderPublicCollection([
    { ...shared, id: 'zero-price', name: 'Zero price', price: 0 },
    { ...shared, id: 'sub-cent-price', name: 'Sub-cent price', price: 0.004 },
    { ...shared, id: 'rounded-price', name: 'Rounded price', price: 2.675 },
  ], 'en', 'real-flowers');
  assert.match(html, /Rounded price/);
  assert.match(html, /€2\.68/);
  assert.doesNotMatch(html, /€0\.00/);
});

test('explicitly private product media never leaks through legacy image fields', () => {
  const privateUrl = 'https://private.example.test/original.jpg';
  const html = renderPublicProduct({
    id: 'private-media-product',
    name: 'Private media product',
    mediaList: [{ url: privateUrl, type: 'image', showInShop: false }],
    imageUrl: privateUrl,
    src: privateUrl,
    images: [privateUrl],
  }, 'en');

  assert.doesNotMatch(html, /private\.example\.test/);
  assert.match(html, /application\/ld\+json/);
  assert.match(html, /https:\/\/aramcreationsofficial\.netlify\.app\/logo\.png/);
});

test('explicit empty media lists keep legacy images private on product and artwork pages', () => {
  const privateUrl = 'https://private.example.test/legacy-original.jpg';
  const product = renderPublicProduct({ id: 'empty-media-product', name: 'Private', mediaList: [], imageUrl: privateUrl, images: [privateUrl] }, 'en');
  const artwork = renderPublicArtwork({ id: 'empty-media-artwork', title: 'Private', mediaList: [], image: privateUrl, images: [privateUrl] }, 'en');
  assert.doesNotMatch(product, /private\.example\.test/);
  assert.doesNotMatch(artwork, /private\.example\.test/);
});

test('SEO product and artwork pages retain default-visible media and exclude explicit private media', () => {
  const hiddenUrl = 'https://private.example.test/hidden.jpg';
  const unspecifiedUrl = 'https://legacy.example.test/unspecified.jpg';
  const publicUrl = 'https://cdn.example.test/public.jpg';
  const product = renderPublicProduct({
    id: 'visibility-product', name: 'Visibility product', imageUrl: hiddenUrl,
    mediaList: [
      { url: hiddenUrl, type: 'image', showInShop: false },
      { url: unspecifiedUrl, type: 'image' },
      { url: publicUrl, type: 'image', showInShop: true },
    ],
  }, 'en');
  const artwork = renderPublicArtwork({
    id: 'visibility-artwork', title: 'Visibility artwork', image: hiddenUrl,
    mediaList: [
      { url: hiddenUrl, type: 'image', showInShop: false },
      { url: unspecifiedUrl, type: 'image' },
      { url: publicUrl, type: 'image', showInShop: true },
    ],
  }, 'en');

  for (const html of [product, artwork]) {
    assert.doesNotMatch(html, /private\.example\.test/);
    assert.match(html, /legacy\.example\.test\/unspecified\.jpg/);
    assert.match(html, /cdn\.example\.test\/public\.jpg/);
  }
});

test('SEO artwork pages retain migrated Portfolio media without a storefront visibility flag', () => {
  const unapprovedUrl = 'https://legacy.example.test/unapproved.jpg';
  const artwork = renderPublicArtwork({ id: 'unapproved-artwork', title: 'Unapproved', mediaList: [{ url: unapprovedUrl }] }, 'en');

  assert.match(artwork, /legacy\.example\.test\/unapproved\.jpg/);
});

test('collection products keep a localized collection return link and an early buy action', () => {
  const product = { id: 'real-flower', name: 'Orchid necklace', description: 'Long catalog description', price: 32, status: 'Διαθέσιμο', stock: 1, collection: 'Real Flowers Collection' };
  const collection = renderPublicCollection([product], 'en', 'real-flowers');
  assert.match(collection, /href="\/en\/product\/real-flower\?from=real-flowers"/);
  const detail = renderPublicProduct(product, 'en', 'real-flowers');
  assert.match(detail, /href="\/en\/collection\/real-flowers">Real flowers<\/a>/);
  assert.match(detail, /href="\/product\/real-flower\?from=real-flowers" hreflang="el"/);
  assert.match(detail, /rel="canonical" href="[^"]+\/en\/product\/real-flower"/);
  const heading = detail.indexOf('<h1>Orchid necklace</h1>');
  const purchase = detail.indexOf('">Add to bag</a>');
  const description = detail.indexOf('<p class="product-description">');
  assert.ok(heading > 0 && heading < purchase && purchase < description);
  assert.doesNotMatch(renderPublicProduct(product, 'en', 'butterflies'), /href="\/en\/collection\/butterflies"/);
});

test('direct product prices show a separate localized checkout shipping note', () => {
  const item = { id: 'shipping-note-item', name: 'Test item', status: 'Διαθέσιμο', stock: 1, price: 24 };
  const en = renderPublicProduct(item, 'en');
  const el = renderPublicProduct(item, 'el');
  assert.match(en, /<p class="price">€24\.00<\/p>\s*<p>Shipping is added at checkout\.<\/p>/);
  assert.match(el, /<p class="price">24,00 €<\/p>\s*<p>Τα μεταφορικά προστίθενται στο ταμείο\.<\/p>/);
  assert.doesNotMatch(renderPublicProduct({ ...item, status: 'Πουλήθηκε', stock: 0 }, 'en'), /Shipping is added at checkout/);
});

test('a video-only product shows a playable public video and keeps hidden clips private', () => {
  const page = renderPublicProduct({
    id: 'video-only',
    name: 'Necklace',
    mediaList: [
      { type: 'video', url: 'https://example.com/public.mp4' },
      { type: 'video', url: 'https://example.com/private.mp4', showInShop: false },
    ],
  }, 'en');
  assert.match(page, /<video controls playsinline preload="none"/);
  assert.match(page, /public\.mp4/);
  assert.doesNotMatch(page, /private\.mp4/);
  assert.doesNotMatch(page, /No photo available/);
});
