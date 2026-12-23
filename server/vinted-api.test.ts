import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../api-server';

test('refresh endpoint uses listing metadata and distinguishes unknown availability and missing metrics', async () => {
  const original = globalThis.fetch;
  let fixture = '';
  let upstreamStatus = 200;
  let upstreamCalls = 0;
  const listing = 'https://www.vinted.gr/items/12345-test';
  globalThis.fetch = (async (input: any, init: any) => {
    if (String(input).startsWith('https://www.vinted.gr')) {
      upstreamCalls++;
      const response = new Response(fixture, { status: upstreamStatus });
      Object.defineProperty(response, 'url', { value: listing }); return response;
    }
    return original(input, init);
  }) as typeof fetch;
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address() as any;
  async function inspect(refresh = true) { return (await original(`http://127.0.0.1:${address.port}/api/vinted-link?${refresh ? 'refresh=1&' : ''}url=${encodeURIComponent(listing)}`)).json(); }
  try {
    fixture = `<script type="application/ld+json">${JSON.stringify({ '@type': 'Product', url: listing, name: 'Listing', offers: { price: '20.00', priceCurrency: 'EUR', availability: 'https://schema.org/InStock' } })}</script>`;
    let data = await inspect();
    assert.equal(data.ok, true); assert.equal(data.item.price, 20); assert.equal(data.item.priceKnown, true);
    assert.equal(data.item.availability, 'available'); assert.equal(data.item.availabilityKnown, true); assert.equal(data.item.vintedFavorites, null);
    data = await inspect(false);
    assert.equal(data.item.vintedFavorites, null); assert.equal(data.item.vintedViews, null);
    fixture = `<script type="application/ld+json">${JSON.stringify({ '@type': 'Product', name: 'Unidentified product', interactionStatistic: [{ interactionType: { '@type': 'LikeAction' }, userInteractionCount: 999 }] })}</script>`;
    data = await inspect();
    assert.equal(data.item.vintedFavorites, null);
    fixture = '<meta property="og:title" content="Listing"><span>Recommended: 10.00 €</span>';
    data = await inspect();
    assert.equal(data.item.priceKnown, false); assert.equal(data.item.price, null); assert.equal(data.item.availabilityKnown, false);
    fixture = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { item: { id: 12345, total_item_price: '16.30' } } } })}</script>`;
    data = await inspect();
    assert.equal(data.item.priceKnown, false); assert.equal(data.item.price, null);
    fixture = `<script type="application/ld+json">${JSON.stringify({ '@graph': [
      { '@type': 'Product', name: 'Unidentified product', offers: { price: '999.99', priceCurrency: 'EUR' } },
      { '@type': 'Product', url: listing, offers: { price: '16.30', priceCurrency: 'EUR' } }
    ] })}</script>"value":${JSON.stringify({ id: '12345', price: { amount: '15.00', currency_code: 'EUR' } })}`;
    data = await inspect();
    assert.equal(data.item.price, 15); assert.equal(data.item.priceKnown, true);
    fixture = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { item: { id: 12345, title: 'Listing', price: { amount: '12', currency_code: 'EUR' }, is_sold: true, is_reserved: false } } } })}</script>`;
    data = await inspect();
    assert.equal(data.item.isSold, true); assert.equal(data.item.availabilityKnown, true); assert.equal(data.item.priceKnown, true);
    fixture = `"value":${JSON.stringify({ id: '12345', title: 'Listing', favourite_count: 7, view_count: 23 })}`;
    data = await inspect();
    assert.equal(data.item.vintedFavorites, 7); assert.equal(data.item.vintedViews, 23);
    fixture = `"value":${JSON.stringify({ id: '12345', title: 'Listing', favourite_count: 0, view_count: 0 })}`;
    data = await inspect(false);
    assert.equal(data.item.vintedFavorites, 0); assert.equal(data.item.vintedViews, 0);
    upstreamCalls = 0; upstreamStatus = 403;
    data = await inspect();
    assert.equal(data.ok, false); assert.match(data.error, /403/); assert.equal(upstreamCalls, 1);
    console.log('Verified listing-specific prices, unknown data and explicit sale metadata.');
  } finally { globalThis.fetch = original; await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});

