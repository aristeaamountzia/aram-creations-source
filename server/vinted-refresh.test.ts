import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseRefreshPatch, refreshBaseline, vintedRefreshPatch, vintedSourceUrl, vintedRetryDelayMs } from '../src/lib/vinted-refresh';
import { extractListingState } from './vinted-listing';
const current = { price: 12, status: 'Διαθέσιμο', stock: 2, shopFavorites: 8, name: 'Local title' };
test('missing metrics, invalid price and unknown availability do not erase local data', () => {
  const result = vintedRefreshPatch(current, { price: null, vintedFavorites: null, availabilityKnown: false });
  assert.deepEqual(result.patch, {});
  assert.ok(result.notes.some(note => note.includes('αγαπημένα Vinted')));
  assert.ok(result.notes.some(note => note.includes('προβολές Vinted')));
  const coercible = vintedRefreshPatch(current, { price: '0x10', priceKnown: true, currency: 'EUR' });
  assert.equal(coercible.patch.price, undefined);
});
test('explicit Vinted sale updates stock, but an order reservation protects it', () => {
  const row = { price: 10, priceKnown: true, currency: 'EUR', isSold: true, availabilityKnown: true };
  const normal = vintedRefreshPatch(current, row);
  assert.equal(normal.patch.stock, 0); assert.equal(normal.patch.status, 'Πουλήθηκε'); assert.equal(normal.patch.price, 10);
  const reserved = vintedRefreshPatch({ ...current, checkoutReservations: { order: 1 } }, row);
  assert.equal(reserved.patch.stock, undefined); assert.equal(reserved.patch.status, undefined);
});
test('availability only releases a hold previously made by Vinted, never recreates sold stock', () => {
  const row = { availabilityKnown: true, availability: 'available' };
  assert.equal(vintedRefreshPatch({ ...current, status: 'Κρατημένο', lastVintedAvailability: 'reserved' }, row).patch.status, 'Διαθέσιμο');
  assert.equal(vintedRefreshPatch({ ...current, status: 'Πουλήθηκε', stock: 0 }, row).patch.stock, undefined);
  assert.equal(vintedRefreshPatch({ ...current, status: 'Κρατημένο' }, row).patch.status, undefined);
});
test('zero metrics are valid, shop favorites and descriptions remain untouched', () => {
  const patch = vintedRefreshPatch(current, { price: 10, priceKnown: true, currency: 'USD', vintedFavorites: 0, vintedViews: 0 }).patch;
  assert.deepEqual(patch, { vintedFavorites: 0, vintedViews: 0 });
});
test('new Vinted photos are previewed as additions without replacing curated media', () => {
  const local = { ...current, imageUrl: 'https://local.example/cover.jpg', mediaList: [{ url: 'https://local.example/cover.jpg', type: 'image', showInShop: true }, { url: 'https://local.example/detail.jpg', type: 'image', showInShop: true }] };
  const { patch } = vintedRefreshPatch(local, { mediaList: [{ url: 'https://local.example/cover.jpg' }, { url: 'https://images1.vinted.net/new-photo.jpg' }] });
  assert.deepEqual(patch.__vintedNewMediaUrls, ['https://images1.vinted.net/new-photo.jpg']);
  assert.deepEqual(patch.mediaList.map((media: any) => media.url), ['https://local.example/cover.jpg', 'https://local.example/detail.jpg', 'https://images1.vinted.net/new-photo.jpg']);
});
test('baseline detects new orders and price changes before applying preview', () => {
  assert.notEqual(refreshBaseline(current), refreshBaseline({ ...current, checkoutReservations: { newOrder: 1 } }));
  assert.notEqual(refreshBaseline(current), refreshBaseline({ ...current, price: 20 }));
});
test('a non-Vinted source does not hide a valid Vinted purchase link', () => {
  assert.equal(vintedSourceUrl({ sourceUrl: 'https://wix.com/item', purchaseLinks: [{ site: 'Αγορά', url: 'https://www.vinted.gr/items/123-test' }] }), 'https://www.vinted.gr/items/123-test');
  assert.equal(vintedSourceUrl({ sourceUrl: 'https://vinted.gr.evil.com/items/123-test' }), '');
});
test('map key order does not create a false concurrent-edit conflict', () => {
  assert.equal(refreshBaseline({ purchaseLinks: [{ site: 'Vinted', url: 'link' }] }), refreshBaseline({ purchaseLinks: [{ url: 'link', site: 'Vinted' }] }));
});


test('verified seller base excludes estimated protection/shipping and preserves manually set Shop prices', () => {
  const quote = { price: '24,01', priceKnown: true, currency: 'EUR' };
  const auto = vintedRefreshPatch(current, quote).patch;
  assert.equal(auto.price, 24.01); assert.equal(auto.vintedBasePrice, 24.01);
  assert.equal(auto.vintedPricing.shippingMin, 0); assert.equal(auto.vintedPricing.rounding, 'none');
  assert.equal(vintedRefreshPatch(current, { ...quote, priceKnown: false }).patch.price, undefined);
  assert.equal(vintedRefreshPatch({ ...current, vintedPricing: { manuallyEdited: true } }, quote).patch.price, undefined);
  assert.equal(vintedRefreshPatch({ ...current, vintedPricing: { mode: 'manual' } }, quote).patch.price, undefined);
});


test('rate-limit retry honours Retry-After within bounds and otherwise backs off', () => {
  assert.equal(vintedRetryDelayMs(0, 45), 45_000);
  assert.equal(vintedRetryDelayMs(0, 2), 15_000);
  assert.equal(vintedRetryDelayMs(0, 9999), 300_000);
  assert.equal(vintedRetryDelayMs(0, null), 30_000);
  assert.equal(vintedRetryDelayMs(1, undefined), 60_000);
  assert.equal(vintedRetryDelayMs(5, undefined), 120_000);
});

test('a reported zero view count never erases a known Vinted view count', () => {
  const result = vintedRefreshPatch({ ...current, vintedViews: 42 }, { vintedViews: 0, vintedFavorites: 13 });
  assert.equal(result.patch.vintedViews, undefined);
  assert.equal(result.patch.vintedFavorites, 13);
  assert.ok(result.notes.some(note => note.includes('προηγούμενος αριθμός διατηρείται')));
});

test('matching hidden and closed listings never propose shop inventory or re-stock an archived listing', () => {
  const fixture = (flags: object) => extractListingState(JSON.stringify({id: 123, ...flags}), '123');
  for (const flags of [{is_hidden: true}, {is_closed: true}, {status: 'unavailable'}]) {
    const remote = fixture(flags)!;
    for (const item of [current, {...current, checkoutReservations:{order:1}}]) {
      const proposed = vintedRefreshPatch(item, {...remote, availabilityKnown:true});
      assert.deepEqual(proposed.patch, {});
      const choices = {price:false, availability:false, favorites:false, views:false, images:false, priceValue:'12', statusValue:item.status, stockValue:'2'};
      assert.deepEqual(chooseRefreshPatch(item, proposed.patch, choices), {});
    }
  }
  const returning = fixture({status:'active'})!;
  const withdrawn = {...current, status:'Μη διαθέσιμο', stock:0, lastVintedAvailability:'unavailable'};
  assert.equal(vintedRefreshPatch(withdrawn,{...returning,availabilityKnown:true}).patch.stock,undefined);
  assert.equal(vintedRefreshPatch(withdrawn,{...returning,availabilityKnown:true}).patch.status,undefined);
});
