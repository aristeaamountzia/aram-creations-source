import test from 'node:test';
import assert from 'node:assert/strict';
import { findVintedImportDuplicate, vintedImportAvailability, vintedImportIdentityKeys, vintedImportMetrics } from '../src/lib/vinted-import';

test('import keeps listing counts and distinguishes zero from unavailable', () => {
  assert.deepEqual(vintedImportMetrics({ vintedFavorites: 47, vintedViews: 201 }), { vintedFavorites: 47, vintedViews: 201 });
  assert.deepEqual(vintedImportMetrics({ vintedFavorites: 0, vintedViews: null }), { vintedFavorites: 0, vintedViews: null });
  assert.deepEqual(vintedImportMetrics({ favoritesCount: 9, viewCount: 0 }), { vintedFavorites: 9, vintedViews: 0 });
});

test('import keeps unverified Vinted availability unavailable until the seller confirms it', () => {
  assert.deepEqual(vintedImportAvailability({ status: 'Διαθέσιμο', availabilityKnown: false, stock: 1 }), {
    availabilityKnown: false,
    status: 'Μη διαθέσιμο',
    stock: 0,
  });
  assert.deepEqual(vintedImportAvailability({ status: 'Πουλήθηκε', availabilityKnown: true, stock: 1 }), {
    availabilityKnown: true,
    status: 'Πουλήθηκε',
    stock: 0,
  });
  assert.deepEqual(vintedImportAvailability({ status: 'Διαθέσιμο', availabilityKnown: true, stock: 2 }), {
    availabilityKnown: true,
    status: 'Διαθέσιμο',
    stock: 2,
  });
});

test('matches the same Vinted listing across slugs, query strings and legacy link fields', () => {
  const existing = {
    id: 'local-1',
    purchaseLinks: [{ site: 'Vinted', url: 'https://www.vinted.gr/items/123-old-title?referrer=catalog' }],
  };
  const incoming = {
    sourcePlatform: 'vinted',
    sourceId: '123',
    sourceUrl: 'https://vinted.gr/items/123-new-title',
  };
  const match = findVintedImportDuplicate(incoming, [existing]);
  assert.equal(match?.item.id, 'local-1');
  assert.equal(match?.key, 'listing:123');
  assert.equal(match?.reason, 'listing');
});

test('matches legacy records by an exact Vinted media asset when the listing id is missing', () => {
  const existing = { id: 'legacy', imageUrl: 'https://images1.vinted.net/t/01_abc/file.jpeg?s=800x800' };
  const incoming = { mediaList: [{ url: 'https://images1.vinted.net/t/01_abc/file.jpeg?s=1200x1200' }] };
  assert.equal(findVintedImportDuplicate(incoming, [existing])?.reason, 'media');
});

test('does not treat an equal title and price or an untrusted URL as a duplicate', () => {
  const existing = { id: 'other', name: 'Χειροποίητο κολιέ', price: 20 };
  const incoming = {
    name: 'Χειροποίητο κολιέ',
    price: 20,
    sourceUrl: 'https://vinted.gr.evil.example/items/123-title',
    imageUrl: 'https://example.com/photo.jpg',
  };
  assert.equal(findVintedImportDuplicate(incoming, [existing]), null);
  assert.deepEqual(vintedImportIdentityKeys(incoming), []);
});

test('does not confuse an unrelated numeric source id with a Vinted id', () => {
  assert.deepEqual(vintedImportIdentityKeys({ sourcePlatform: 'wix', sourceId: '123' }), []);
});
