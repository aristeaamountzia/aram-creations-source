import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ShopCatalogGrid } from '../src/components/ShopCatalogGrid';

const items = Array.from({ length: 49 }, (_, index) => index + 1);

function renderCatalog(showAll = false, products: number[] = items) {
  const rendered: number[] = [];
  const html = renderToStaticMarkup(createElement(ShopCatalogGrid<number>, {
    items: products,
    density: 'compact',
    showAll,
    loadMoreLabel: 'Load more products',
    children: (item) => {
      rendered.push(item);
      return createElement('article', { key: item }, 'Product ' + item);
    },
  }));
  return { html, rendered };
}

test('the first render contains only the first sixteen sorted products and a keyboard-operable load button', () => {
  const { html, rendered } = renderCatalog();
  assert.deepEqual(rendered, items.slice(0, 16));
  assert.match(html, /<button type="button"[^>]*>Load more products \(16\/49\)<\/button>/);
});

test('filter results smaller than one batch render in order without a redundant load control', () => {
  const results = [48, 46, 45];
  const { html, rendered } = renderCatalog(false, results);
  assert.deepEqual(rendered, results);
  assert.doesNotMatch(html, /Load more products/);
});

test('a direct reviews jump can materialize the full catalog before scrolling', () => {
  const { html, rendered } = renderCatalog(true);
  assert.deepEqual(rendered, items);
  assert.doesNotMatch(html, /Load more products/);
});
