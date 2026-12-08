import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { catalogImagePreview, mobileHeroPoster } from '../src/lib/catalog-image-preview';

const SITE = 'aramold.netlify.app';
const STORAGE = 'https://firebasestorage.googleapis.com/v0/b/aramcreations-e1529.firebasestorage.app/o/';
const TOKEN = '?alt=media&token=00000000-0000-4000-8000-000000000000';
const SIZES = '(max-width: 767px) 50vw, 22vw';
const config = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8');
const remotePattern = config.match(/remote_images = \['([^']+)'\]/);
assert.ok(remotePattern);
const remoteImage = new RegExp(remotePattern[1]);

test('public catalog thumbnails preserve the source URL and offer constrained widths', () => {
  for (const object of ['jewelry%2Fflower%20ring.jpg', 'jewelry%2Fvinted-imports%2Forchid.webp']) {
    const source = STORAGE + object + TOKEN;
    const preview = catalogImagePreview(source, SIZES, SITE);
    assert.ok(remoteImage.test(source));
    assert.equal(preview.sizes, SIZES);
    assert.ok(preview.src && preview.srcSet);
    const candidates = preview.srcSet.split(', ').map(candidate => candidate.split(' '));
    assert.deepEqual(candidates.map(([, width]) => width), ['240w', '384w', '576w', '768w', '1024w']);
    for (const [candidate, width] of candidates) {
      const transformed = new URL(candidate, 'https://' + SITE);
      assert.equal(transformed.pathname, '/.netlify/images');
      assert.equal(transformed.searchParams.get('url'), source);
      assert.equal(transformed.searchParams.get('w') + 'w', width);
    }
    const fallback = new URL(preview.src, 'https://' + SITE);
    assert.equal(fallback.searchParams.get('w'), '384');
  }
});

test('other hosts, archives, backups, videos, and unexpected queries retain their existing preview', () => {
  const product = STORAGE + 'jewelry%2Fpublic.jpg' + TOKEN;
  assert.deepEqual(catalogImagePreview(product, SIZES, 'aramcreationsofficial.netlify.app'), {});
  assert.deepEqual(catalogImagePreview(product, SIZES, 'localhost'), {});
  for (const source of [
    STORAGE + 'jewelry%2Fportfolio%2Farchive.jpg' + TOKEN,
    STORAGE + 'jewelry%2Frecovered%2Frecovered.jpg' + TOKEN,
    STORAGE + 'jewelry%2Foriginals%2Fraw.jpg' + TOKEN,
    STORAGE + 'jewelry%2Fhero%2Fportfolio%2Fposter.jpg' + TOKEN,
    STORAGE + 'jewelry%2Fvinted-imports%2F..%2Frecovered%2Fx.jpg' + TOKEN,
    STORAGE + 'jewelry%2Ffilm.mp4' + TOKEN,
    product + '&other=1',
    product.replace('aramcreations-e1529', 'another-project'),
    'https://static.wixstatic.com/media/original.jpg',
  ]) {
    assert.equal(remoteImage.test(source), false);
    assert.deepEqual(catalogImagePreview(source, SIZES, SITE), {});
  }
});

test('only the approved mobile hero posters receive variants', () => {
  const shop = STORAGE + 'jewelry%2Fhero%2Fshop%2Fposter.jpg' + TOKEN;
  const portfolio = '/assets/hero/portfolio-hero-v1.jpg';
  assert.ok(remoteImage.test(shop));
  for (const [source, width] of [[shop, '1280'], [portfolio, '640']]) {
    const preview = mobileHeroPoster(source, SITE);
    assert.ok(preview);
    const transformed = new URL(preview, 'https://' + SITE);
    assert.equal(transformed.searchParams.get('url'), source);
    assert.equal(transformed.searchParams.get('w'), width);
    assert.equal(mobileHeroPoster(source, 'aramcreationsofficial.netlify.app'), undefined);
  }
  assert.equal(mobileHeroPoster('/other-image.jpg', SITE), undefined);
});
