import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { projectPublicPortfolio } from '../server/public-portfolio-catalog';
import { LegalModal } from '../src/components/LegalModal';
import { PublicLanguage } from '../src/lib/use-public-language';

test('public projection hides archived rows, private metadata and original media', () => {
  const current = projectPublicPortfolio([
    { id: 'fixture-archived', deletedAt: '2026-01-01' },
    { id: 'fixture-active', name: 'Synthetic work', notes: 'QA internal note', src: 'https://example.test/art.jpg' },
    {
      id: 'fixture-media', title: 'Synthetic gallery', imageUrl: 'https://example.test/private-fallback.jpg',
      mediaList: [
        { url: 'https://example.test/art.jpg', originalUrl: 'https://example.test/private-original.jpg', type: 'image' },
        { url: 'https://example.test/private-hidden.jpg', showInShop: false },
      ],
    },
  ]);
  assert.equal(current.some(item => item.id === 'fixture-archived'), false);
  assert.deepEqual(current.find(item => item.id === 'fixture-active')?.mediaList,
    [{ url: 'https://example.test/art.jpg', type: 'image', title: 'Synthetic work' }]);
  assert.deepEqual(current.find(item => item.id === 'fixture-media')?.mediaList,
    [{ url: 'https://example.test/art.jpg', type: 'image', title: 'Synthetic gallery' }]);
  assert.doesNotMatch(JSON.stringify(current), /QA internal note|private-(fallback|original|hidden)|isDeleted|deletedAt/);
});

test('missing archive override cannot restore the curated record', () => {
  assert.deepEqual(projectPublicPortfolio([], 'drw-02'), []);
  assert.deepEqual(projectPublicPortfolio([{ id: 'drw-02', title: 'Incomplete override' }], 'drw-02'), []);
  const restored = projectPublicPortfolio([{ id: 'drw-02', isDeleted: false, deletedAt: null, title: 'QA restored' }], 'drw-02');
  assert.equal(restored[0]?.title, 'QA restored');
});

test('legal close button and related dialog labels use the selected language for every policy', () => {
  for (const type of ['terms', 'privacy', 'returns'] as const) {
    const render = (locale: 'el' | 'en') => renderToStaticMarkup(
      React.createElement(PublicLanguage.Provider, { value: locale },
        React.createElement(LegalModal, { type, onClose() {}, onSelectType() {} })),
    );
    const english = render('en'), greek = render('el');
    for (const markup of [english, greek]) {
      assert.equal((markup.match(/aria-pressed="true"/g) || []).length, 1);
      assert.equal((markup.match(/aria-pressed="false"/g) || []).length, 2);
    }
    assert.match(english, />Close<\/button>/);
    assert.match(english, /Close dialog/);
    assert.match(english, /Terms of Use/);
    assert.doesNotMatch(english, /[\u0370-\u03ff\u1f00-\u1fff]/u);
    assert.match(greek, />Κλείσιμο<\/button>/);
    assert.doesNotMatch(greek, /OK, got it/);
  }
});
