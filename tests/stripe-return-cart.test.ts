import test from 'node:test';
import assert from 'node:assert/strict';
import { pendingCheckoutItems } from '../src/lib/stripe-confirmation';

test('a paid return affects only its own pending items and preserves later purchases', () => {
  const saved = JSON.stringify({ requestId: 'order-a', itemIds: ['paid-item'] });
  assert.deepEqual(pendingCheckoutItems(saved, 'order-a'), new Set(['paid-item']));
  assert.equal(pendingCheckoutItems(saved, 'other-order'), null);
  assert.equal(pendingCheckoutItems(null, 'order-a'), null);
  assert.equal(pendingCheckoutItems(saved, null), null);
  assert.equal(pendingCheckoutItems('{', 'order-a'), null);
  assert.deepEqual(pendingCheckoutItems('{"requestId":"order-a"}', 'order-a'), new Set());
});
