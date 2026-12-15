import assert from 'node:assert/strict';
import test from 'node:test';
import { closeProductHistory, openProductHistory } from '../src/lib/shop-product-history';

test('opening a product preserves the catalog entry; next product replaces the dialog entry', () => {
  const calls: Array<{ action: string; state: any; url: string }> = [];
  const history = {
    state: { aramShop: true } as any,
    pushState(state: any, _unused: string, url?: string | URL | null) { this.state = state; calls.push({ action: 'push', state, url: String(url) }); },
    replaceState(state: any, _unused: string, url?: string | URL | null) { this.state = state; calls.push({ action: 'replace', state, url: String(url) }); },
  };
  openProductHistory(history, 'el', 'first item');
  openProductHistory(history, 'en', 'second');
  assert.deepEqual(calls.map(call => [call.action, call.url]), [['push', '/product/first%20item'], ['replace', '/en/product/second']]);
  assert.equal(history.state.aramShop, true);
  assert.equal(history.state.aramProductModal, 'second');
});

test('closing a product returns to the catalog entry only for a product dialog', () => {
  let backCalls = 0;
  const history = { state: { aramProductModal: 'one' } as any, back() { backCalls++; } };
  closeProductHistory(history);
  assert.equal(backCalls, 1);
  history.state = { aramShop: true };
  closeProductHistory(history);
  assert.equal(backCalls, 1);
});
