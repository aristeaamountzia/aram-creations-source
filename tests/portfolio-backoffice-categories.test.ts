import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PortfolioCatalogPanel } from '../src/components/portfolio/PortfolioCatalogPanel';
import { DEFAULT_PORTFOLIO_DESIGN } from '../src/lib/portfolio-settings';

test('Back Office Portfolio category labels are Greek in both layouts without changing identifiers', () => {
  const design = { ...DEFAULT_PORTFOLIO_DESIGN, categories: DEFAULT_PORTFOLIO_DESIGN.categories.map(category =>
    category.id === 'drawings' ? { ...category, title: 'Owner custom label' } : category) };
  const record = { id: 'qa-artwork', title: 'QA artwork', category: 'sculptures', status: 'Διαθέσιμο' };
  for (const view of ['grid', 'list']) {
    const props = {
      changes: [], showHistory: false, error: '', form: null, orderMessage: '', metrics: {},
      statsFilter: 'active', categoryFilter: 'sculptures', design, query: '', sortBy: 'portfolio_order', view,
      items: [record], selectedIds: [], selectedItems: [], loading: false, summaryReady: false,
      reordering: false, lassoRect: null, portfolioGridRef: React.createRef(), getStatusColor: () => '',
    } as any;
    const markup = renderToStaticMarkup(React.createElement(PortfolioCatalogPanel, props));
    assert.ok((markup.match(/Γλυπτική/g) || []).length >= 2, `${view}: filter and card`);
    assert.doesNotMatch(markup, />Sculptures</);
    assert.match(markup, /Owner custom label/);
    assert.equal(record.category, 'sculptures');
  }
});
