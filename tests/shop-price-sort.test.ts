import assert from 'node:assert/strict';
import test from 'node:test';
import { compareShopPrice, compareShopPurchasePriority, hasShopPrice, withinShopPriceLimit } from '../src/lib/shop-price-sort';

test('default, liked and viewed sorting can put purchasable products before unavailable and sold pieces', () => {
  const items = [
    { id: 'unavailable', status: 'Υπό κατασκευή', stock: 1, price: 0 },
    { id: 'sold', status: 'Πουλήθηκε', stock: 0, price: 0 },
    { id: 'available', status: 'Διαθέσιμο', stock: 1, price: 12 },
  ];
  assert.deepEqual([...items].sort(compareShopPurchasePriority).map(item => item.id), ['available', 'unavailable', 'sold']);
});

test('maximum price accepts both decimal conventions and excludes missing or invalid values', () => {
  assert.equal(withinShopPriceLimit(32.5, '32,50'), true);
  assert.equal(withinShopPriceLimit(32.51, '32.50'), false);
  assert.equal(withinShopPriceLimit(undefined, ''), true);
  assert.equal(withinShopPriceLimit(undefined, '45'), false);
  assert.equal(withinShopPriceLimit(10, '-1'), false);
  assert.equal(withinShopPriceLimit(10, 'invalid'), false);
});

const items = [
  { id: 'no-price', status: 'Ιδιωτική Συλλογή', price: undefined },
  { id: 'expensive', status: 'Διαθέσιμο', stock: 1, price: 12 },
  { id: 'sold', status: 'Πουλήθηκε', stock: 0, price: 1 },
  { id: 'cheap', status: 'Διαθέσιμο', stock: 1, price: 2 },
];

test('price sorts keep unpriced items after priced items and sold items last', () => {
  assert.deepEqual([...items].sort((a, b) => compareShopPrice(a, b, 'asc')).map(item => item.id), [
    'cheap', 'expensive', 'no-price', 'sold',
  ]);
  assert.deepEqual([...items].sort((a, b) => compareShopPrice(a, b, 'desc')).map(item => item.id), [
    'expensive', 'cheap', 'no-price', 'sold',
  ]);
});

test('zero is a valid price while blank and invalid values are unpriced', () => {
  const values = [
    { id: 'blank', price: '' }, { id: 'zero', price: 0 }, { id: 'invalid', price: 'nope' },
    { id: 'hex', price: '0x10' }, { id: 'boolean', price: true },
  ];
  assert.deepEqual(values.sort((a, b) => compareShopPrice(a, b, 'asc')).map(item => item.id), ['zero', 'blank', 'invalid', 'hex', 'boolean']);
});

test('purchasable pieces come first in either price direction while zero still renders as a price', () => {
  const items = [
    { id: 'unpriced-collection', status: 'Προσωπική Συλλογή', stock: 1, price: undefined },
    { id: 'expensive', status: 'Διαθέσιμο', stock: 1, price: 10 },
    { id: 'zero-collection', status: 'Προσωπική Συλλογή', stock: 1, price: 0 },
    { id: 'cheap', status: 'Διαθέσιμο', stock: 1, price: 2 },
  ];

  assert.equal(hasShopPrice(items[2].price), true);
  assert.equal(hasShopPrice(items[0].price), false);
  items.push({ id: 'zero-available', status: 'Διαθέσιμο', stock: 1, price: 0 });
  assert.deepEqual([...items].sort((a, b) => compareShopPrice(a, b, 'asc')).map(item => item.id), [
    'cheap', 'expensive', 'zero-collection', 'zero-available', 'unpriced-collection',
  ]);
  assert.deepEqual([...items].sort((a, b) => compareShopPrice(a, b, 'desc')).map(item => item.id), [
    'expensive', 'cheap', 'zero-collection', 'zero-available', 'unpriced-collection',
  ]);
});
