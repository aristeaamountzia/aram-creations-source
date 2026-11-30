import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateVintedAdjustedPrice, parseVintedMoney } from '../src/lib/vinted-pricing';

test('Vinted prices parse euro and decimal-comma values without accepting hex coercion', () => {
  assert.equal(parseVintedMoney('€ 12,50'), 12.5);
  assert.equal(parseVintedMoney('12.50 EUR'), 12.5);
  assert.equal(parseVintedMoney('0x10'), 0);
  assert.equal(parseVintedMoney(true), 0);
});

test('Vinted price calculations use exact cents and round upward in fifty-cent steps', () => {
  const settings = { buyerFixed: 0, buyerPercent: 0, shippingMin: 0, rounding: 'none' };
  assert.equal(calculateVintedAdjustedPrice('1,005', settings), 1.01);
  assert.equal(calculateVintedAdjustedPrice(10.01, { ...settings, buyerPercent: 5 }), 10.51);
  assert.equal(calculateVintedAdjustedPrice(1.01, { ...settings, rounding: 'up_050' }), 1.5);
  assert.equal(calculateVintedAdjustedPrice(0, settings), 0);
});
