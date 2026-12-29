import assert from 'node:assert/strict';
import test from 'node:test';
import { setShopStatistics, trackShopMetric } from '../src/lib/shop-metrics';

test('a shop-metrics 429 persists the view pause and skips further view requests', async () => {
  const originalFetch = globalThis.fetch;
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map<string, string>();
  let requests = 0;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => values.delete(key),
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
  globalThis.fetch = async () => {
    requests += 1;
    return new Response(null, { status: 429, headers: { 'Retry-After': '120' } });
  };

  try {
    await trackShopMetric('unconsented-item', 'view');
    assert.equal(requests, 0);
    assert.equal(values.has('aram_shop_visitor'), false);
    assert.equal(setShopStatistics(true), true);
    await trackShopMetric('limited-item', 'view');
    const pausedUntil = Number(values.get('aram_shop_views_paused_until'));
    assert.ok(pausedUntil > Date.now(), 'the retry window should be stored for later page loads');

    await trackShopMetric('another-item', 'view');
    assert.equal(requests, 1, 'a rate-limited browser should not send another view request');
    const queued = trackShopMetric('later-item', 'favorite', true);
    setShopStatistics(false);
    await queued;
    assert.equal(requests, 1);
    assert.equal(values.has('aram_shop_visitor'), false);
    assert.equal(values.has('aram_shop_views_paused_until'), false);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
