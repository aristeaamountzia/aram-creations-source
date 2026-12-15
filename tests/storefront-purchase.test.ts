import assert from 'node:assert/strict';
import test from 'node:test';
import { discountPercentage, formatEuro, hasChargeablePrice, moneyToCents } from '../src/lib/money';

test('public prices use Greek and English euro conventions with checkout rounding', () => {
  assert.equal(formatEuro(32.5, 'el'), '32,50 €');
  assert.equal(formatEuro(32.5, 'en'), '€32.50');
  assert.equal(formatEuro(1.005, 'el'), '1,01 €');
});
import { isOrderableForSale } from '../src/lib/stock-edit';

test('decimal half-cent prices round consistently without binary floating-point drift', () => {
  assert.equal(moneyToCents(1.005), 101);
  assert.equal(moneyToCents('1.005'), 101);
  assert.equal(moneyToCents(2.675), 268);
  assert.equal(moneyToCents(0.015), 2);
  assert.equal(moneyToCents(1e-2), 1);
  assert.equal(moneyToCents('.5'), 50);
  for (const invalid of [true, false, '0x10', {}, []]) assert.equal(Number.isNaN(moneyToCents(invalid)), true);
  assert.equal(moneyToCents(Number.MAX_VALUE), Number.NaN);
});

test('checkout only treats prices that round to at least one cent as chargeable', () => {
  for (const price of [0, 0.001, 0.004, undefined, null, '', 'invalid', Number.POSITIVE_INFINITY]) {
    assert.equal(hasChargeablePrice(price), false);
  }
  assert.equal(hasChargeablePrice(0.01), true);
  assert.equal(hasChargeablePrice(0.014), true);
});

test('discount labels use the same rounded cents as prices and reject invalid amounts', () => {
  assert.equal(discountPercentage(20, 25), 20);
  assert.equal(discountPercentage(2.675, 3.005), 11);
  for (const [price, originalPrice] of [[true, 20], ['0x10', 20], [0, 20], [20, 20], [25, 20]] as const) {
    assert.equal(discountPercentage(price, originalPrice), null);
  }
});

test('storefront purchase eligibility matches checkout price rules', () => {
  const available = { status: 'Διαθέσιμο', stock: 1 };

  assert.equal(isOrderableForSale({ ...available, price: 0.01 }), true);
  assert.equal(isOrderableForSale({ ...available, price: 0.004 }), false);
  assert.equal(isOrderableForSale({ ...available, price: 0 }), false);
  assert.equal(isOrderableForSale({ ...available, price: undefined }), false);
  assert.equal(isOrderableForSale({ status: 'Πουλήθηκε', stock: 0, price: 10 }), false);
});
