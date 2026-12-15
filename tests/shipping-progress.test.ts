import assert from 'node:assert/strict';
import test from 'node:test';
import { freeShippingRemaining, normalizeShippingSettings } from '../src/lib/shipping';

test('shipping progress follows the selected method and configured thresholds', () => {
  const settings = normalizeShippingSettings({
    boxnowPrice: 2, boxnowFreeThreshold: 45,
    courierPrice: 4, courierFreeThreshold: 50,
  });
  assert.equal(freeShippingRemaining(3250, settings.boxnowFreeThreshold), 1250);
  assert.equal(freeShippingRemaining(3250, settings.courierFreeThreshold), 1750);
  assert.equal(freeShippingRemaining(4500, settings.boxnowFreeThreshold), 0);
  assert.equal(freeShippingRemaining(6000, settings.courierFreeThreshold), 0);
  assert.equal(freeShippingRemaining(3250, 0), null);
});
