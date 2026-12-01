import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ART_ITEMS } from '../src/data';
import { PUBLIC_PORTFOLIO_SEED, publicPortfolioSnapshot } from '../src/lib/public-portfolio-catalog';
import { LegalModal } from '../src/components/LegalModal';
import { PublicLanguage } from '../src/lib/use-public-language';

test('public bootstrap stays populated without the confirmed archived seed', () => {
  assert.ok(PUBLIC_PORTFOLIO_SEED.length > 0);
  assert.equal(PUBLIC_PORTFOLIO_SEED.some(item => item.id === 'drw-02'), false);
  assert.ok(ART_ITEMS.some(item => item.id === 'drw-02'), 'management/recovery seed is retained');
  assert.equal(publicPortfolioSnapshot([{ id: 'drw-02', title: 'Stale cached copy' }], true, 'Untitled'), null);
  assert.equal(publicPortfolioSnapshot([], true, 'Untitled'), null);
});

test('server snapshot excludes archives, accepts explicit restoration and preserves media/defaults', () => {
  const current = publicPortfolioSnapshot([
    { id: 'drw-02', isDeleted: true },
    { id: 'fixture-archived', deletedAt: '2026-01-01' },
    { id: 'fixture-active', name: 'Synthetic work', src: 'https://example.test/art.jpg' },
  ], false, 'Untitled')!;
  assert.equal(current.some(item => ['drw-02', 'fixture-archived'].includes(item.id)), false);
  assert.deepEqual(current.find(item => item.id === 'fixture-active')?.mediaList,
    [{ url: 'https://example.test/art.jpg', type: 'image', title: 'Synthetic work' }]);
  const restored = publicPortfolioSnapshot([{ id: 'drw-02', isDeleted: false, deletedAt: null }], false, 'Untitled')!;
  assert.equal(restored.find(item => item.id === 'drw-02')?.image, ART_ITEMS.find(item => item.id === 'drw-02')?.image);
  assert.ok(publicPortfolioSnapshot([], false, 'Untitled')!.length > 0, 'empty remote retains curated fallback');
});

test('legal acknowledgement and related dialog labels use the selected language for every policy', () => {
  for (const type of ['terms', 'privacy', 'returns'] as const) {
    const render = (locale: 'el' | 'en') => renderToStaticMarkup(
      React.createElement(PublicLanguage.Provider, { value: locale },
        React.createElement(LegalModal, { type, onClose() {}, onSelectType() {} })),
    );
    const english = render('en'), greek = render('el');
    assert.match(english, /OK, got it/);
    assert.match(english, /Close dialog/);
    assert.match(english, /Terms of Use/);
    assert.doesNotMatch(english, /[\u0370-\u03ff\u1f00-\u1fff]/u);
    assert.match(greek, /Εντάξει, κατάλαβα/);
    assert.doesNotMatch(greek, /OK, got it/);
  }
});
