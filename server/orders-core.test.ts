import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeOrder, priceOrder, nextStatus } from './orders-core';
const makeInput = (extra: Record<string, unknown> = {}) => ({ requestId: '00000000-0000-4000-8000-000000000001', expectedTotal: 22.5, customer: { name: 'Δοκιμή', email: 'test@example.com', phone: '6900000000', address: 'Test 1', city: 'Test', postalCode: '12345' }, items: [{ id: 'test_product', quantity: 1, price: 0.01 }], locker: { id: '4' }, shippingMethod: 'boxnow', paymentMethod: 'iris', ...extra });
const product = { id: 'test_product', name: 'Test', status: 'Διαθέσιμο', stock: 1, price: 20 };
test('ACS lockers use the configured courier rate and threshold; home delivery keeps its address', () => {
  const options = { courier: { cents: 530, free: 5000 } };
  const order = normalizeOrder(makeInput({ shippingMethod:'acs-locker', locker:{id:'ΑΑ-401', address:'ignored'} }));
  assert.notEqual(order.locker?.address,'ignored');
  assert.equal(priceOrder(order,[product],options).shippingCost,5.3);
  assert.equal(priceOrder(order,[{...product,price:50}],options).shippingCost,0);
  assert.throws(()=>normalizeOrder(makeInput({ locker:{id:'invalid'} })),/θυρίδα/);
  const home=normalizeOrder(makeInput({ shippingMethod:'courier' }));
  assert.equal(home.customer.address,'Test 1');
  assert.equal(home.locker,undefined);
});
test('server prices ignore client-supplied prices and totals', () => {
  assert.equal(priceOrder(normalizeOrder(makeInput({ total: 0.01 })), [product]).total, 22.5);
});
test('reject quantities exceeding stock or unavailable products', () => {
  assert.throws(() => priceOrder(normalizeOrder(makeInput({ items: [{ id: 'test_product', quantity: 2 }] })), [product]));
  for (const changed of [{ ...product, stock: 0 }, { ...product, status: 'Κρατημένο' }, { ...product, isDeleted: true }, null]) assert.throws(() => priceOrder(normalizeOrder(makeInput()), [changed]));
});
test('reject duplicate IDs, invalid quantities and database path injection', () => {
  for (const items of [[{ id: 'x', quantity: 1 }, { id: 'x', quantity: 1 }], [{ id: '../x', quantity: 1 }], [{ id: 'x', quantity: -1 }], [{ id: 'x', quantity: 0.5 }], []]) assert.throws(() => normalizeOrder(makeInput({ items })));
});
test('validate customer, honeypot and payment method', () => {
  assert.throws(() => normalizeOrder(makeInput({ customer: { email: 'bad' } })));
  assert.throws(() => normalizeOrder(makeInput({ website: 'spam' })));
  assert.throws(() => normalizeOrder(makeInput({ paymentMethod: 'cod' })));
  assert.throws(() => normalizeOrder(makeInput({ shippingMethod: 'courier', paymentMethod: 'cod' })));
  assert.doesNotThrow(() => normalizeOrder(makeInput({ paymentMethod: 'stripe' })));
});
test('shipping threshold uses exact cents, and removed pickup is rejected', () => {
  assert.equal(priceOrder(normalizeOrder(makeInput()), [{ ...product, price: 45 }]).shippingCost, 0);
  assert.equal(priceOrder(normalizeOrder(makeInput()), [{ ...product, price: 44.99 }]).shippingCost, 2.5);
  assert.equal(priceOrder(normalizeOrder(makeInput({ shippingMethod: 'courier' })), [{ ...product, price: 50 }]).shippingCost, 0);
  const raw = makeInput({ shippingMethod: 'pickup' }); raw.customer.address = ''; raw.customer.city = '';
  assert.throws(() => normalizeOrder(raw));
});
test('fractional-cent catalog prices are rounded once and checkout totals use those cents', () => {
  const priced = priceOrder(normalizeOrder(makeInput({ expectedTotal: 5.18 })), [{ ...product, price: 2.675 }]);
  assert.equal(priced.items[0].price, 2.68);
  assert.equal(priced.subtotal, 2.68);
  assert.equal(priced.total, 5.18);
  assert.equal(normalizeOrder(makeInput({ expectedTotal: 5.18 })).expectedTotalCents, 518);
});
test('reject zero or invalid catalog price', () => {
  for (const price of [0, -1, NaN, undefined]) assert.throws(() => priceOrder(normalizeOrder(makeInput()), [{ ...product, price }]));
});
test('rejects unsafe order totals rather than losing cent precision', () => {
  const hugeItem = { id: 'huge_item', quantity: 1 };
  const input = normalizeOrder(makeInput({ expectedTotal: 90071992547409.91, items: [hugeItem, { ...hugeItem, id: 'huge_item_2' }] }));
  assert.throws(() => priceOrder(input, [
    { ...product, id: 'huge_item', price: 90071992547409.91 },
    { ...product, id: 'huge_item_2', price: 90071992547409.91 },
  ]));
  assert.throws(() => normalizeOrder(makeInput({ expectedTotal: Number.MAX_VALUE })));
});
test('status transitions prevent reopening cancelled orders or shipping unpaid orders', () => {
  assert.doesNotThrow(() => nextStatus('pending', 'paid'));
  assert.doesNotThrow(() => nextStatus('paid', 'cancelled'));
  assert.throws(() => nextStatus('pending', 'shipped'));
  assert.doesNotThrow(() => nextStatus('pending', 'shipped', 'cod'));
  assert.throws(() => nextStatus('cancelled', 'paid'));
  assert.throws(() => nextStatus('delivered', 'cancelled'));
});

test('Stripe orders require the verified payment path while offline payments remain manual', () => {
  assert.throws(() => nextStatus('waiting_payment', 'paid', 'stripe'), /δεν επιτρέπεται/);
  assert.doesNotThrow(() => nextStatus('waiting_payment', 'paid', 'iris'));
  assert.doesNotThrow(() => nextStatus('paid', 'shipped', 'stripe'));
});
