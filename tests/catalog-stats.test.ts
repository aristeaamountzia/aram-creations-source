import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateDashboardStats } from '../src/components/backoffice/catalog-stats';

test('catalog profit is withheld when material cost is missing instead of counting the sale price as profit', () => {
  const stats = calculateDashboardStats([
    { id: 'known-cost', status: 'Διαθέσιμο', stock: 2, price: 25, cost: 10 },
    { id: 'missing-cost', status: 'Διαθέσιμο', stock: 1, price: 30, cost: 0 },
  ], 'all');

  assert.equal(stats.count, 3);
  assert.equal(stats.value, 80);
  assert.equal(stats.profit, null);
});

test('catalog profit is calculated when all included items have a positive recorded material cost', () => {
  const stats = calculateDashboardStats([
    { id: 'known-cost', status: 'Διαθέσιμο', stock: 2, price: 25, cost: 10 },
  ], 'all');

  assert.equal(stats.count, 2);
  assert.equal(stats.value, 50);
  assert.equal(stats.profit, 30);
});

test('catalog totals are withheld for coercible or unsafe stored prices', () => {
  for (const price of [true, '0x10', Number.MAX_VALUE, -1]) {
    const stats = calculateDashboardStats([{ id: 'bad-price', status: 'Διαθέσιμο', stock: 1, price, cost: 2 }], 'all');
    assert.equal(stats.value, null);
    assert.equal(stats.profit, null);
  }
});
