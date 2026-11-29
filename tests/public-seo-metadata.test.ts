import assert from 'node:assert/strict';
import test from 'node:test';
import { renderPublicProduct } from '../src/lib/public-seo';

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
});
