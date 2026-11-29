import assert from 'node:assert/strict';
import test from 'node:test';
import { compareShopPrice } from '../src/lib/shop-price-sort';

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

test('zero, blank and invalid values stay after priced products as unpriced', () => {
  const values = [
    { id: 'blank', price: '' }, { id: 'zero', price: 0 }, { id: 'invalid', price: 'nope' }, { id: 'cheap', price: 1 },
  ];
  assert.deepEqual(values.sort((a, b) => compareShopPrice(a, b, 'asc')).map(item => item.id), ['cheap', 'blank', 'zero', 'invalid']);
});
