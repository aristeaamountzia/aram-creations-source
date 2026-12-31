import assert from 'node:assert/strict';
import test from 'node:test';
import { closeProductHistory, openProductHistory } from '../src/lib/shop-product-history';
import { languageSwitchPath, productIdFromPath } from '../src/lib/public-locale';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DetailView } from '../src/components/content/DetailView';

test('product dialog has a close control without a repeated language selector', () => {
  const markup = renderToStaticMarkup(React.createElement(DetailView, {
    title: 'Product', onClose: () => {}, children: 'Details',
  }));
  assert.match(markup, /role="dialog"/);
  assert.ok(markup.includes('data-detail-close'));
  assert.doesNotMatch(markup, /hreflang=/i);
});

test('switching languages from a product dialog reopens the same product in the Shop', () => {
  assert.equal(productIdFromPath('/en/product/flower%20one'), 'flower one');
  assert.equal(productIdFromPath('/product/one%2Ftwo'), null);
  assert.equal(productIdFromPath('/product/%E0%A4%A'), null);
  assert.equal(languageSwitchPath('en', 'shop', '', '', '/product/flower%20one'), '/en/?product=flower+one');
  assert.equal(languageSwitchPath('el', 'shop', '', '', '/en/product/flower%20one'), '/?product=flower+one');
  assert.equal(languageSwitchPath('el', 'shop', '?product=flower+one', '', '/en/'), '/?product=flower+one');
  assert.equal(languageSwitchPath('en', 'shop', '?product=one%2Ftwo', '', '/'), '/en/');
  assert.equal(languageSwitchPath('en', 'shop', '', '', '/product/%E0%A4%A'), '/en/');
  assert.equal(languageSwitchPath('en', 'shop', '', '', '/product/one%2Ftwo'), '/en/');
  assert.equal(languageSwitchPath('en', 'shop', '?session_id=abc', '#order-success', '/product/one'), '/en/?session_id=abc#order-success');
});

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
