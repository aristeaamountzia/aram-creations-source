import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CatalogPhoto, normalizeObjectPosition } from '../src/components/content/CatalogPhoto';
import {
  CollectionCircles, chooseRepresentativeImage, selectCollectionCircles,
} from '../src/components/content/CollectionCircles';
import { CollectionHero } from '../src/components/content/CollectionHero';
import { ContentCard } from '../src/components/content/ContentCard';
import { FilterBar } from '../src/components/content/FilterBar';
import { MediaGallery } from '../src/components/content/MediaGallery';
import { StatusBadge } from '../src/components/content/StatusBadge';

const occurrences = (html: string, needle: string) => html.split(needle).length - 1;

test('focal points normalise to safe object-position values only', () => {
  assert.equal(normalizeObjectPosition({ x: 50, y: 35 }), '50% 35%');
  assert.equal(normalizeObjectPosition({ x: 140, y: -5 }), '100% 0%');
  assert.equal(normalizeObjectPosition('50% 35%'), '50% 35%');
  assert.equal(normalizeObjectPosition('center top'), 'center top');
  assert.equal(normalizeObjectPosition('url(javascript:alert(1))'), undefined);
  assert.equal(normalizeObjectPosition({ x: Number.NaN, y: 10 }), undefined);
  const html = renderToStaticMarkup(React.createElement(CatalogPhoto, {
    source: '/real.jpg', alt: 'Piece', fit: 'cover', focalPoint: { x: 50, y: 30 },
  }));
  assert.match(html, /object-fit:cover/);
  assert.match(html, /object-position:50% 30%/);
});

test('circles show exactly the selected collections, never silent substitutes', () => {
  const items = [
    { id: 'flowers', label: 'Flowers', image: '/flowers.jpg' },
    { id: 'butterflies', label: 'Butterflies', image: '/butterflies.jpg' },
    { id: 'vintage', label: 'Vintage', image: '' },
    { id: 'other', label: 'Other', image: '/other.jpg' },
    { id: 'extra', label: 'Extra', image: '/extra.jpg' },
  ];
  const { circles, missingIds } = selectCollectionCircles(
    items, ['flowers', 'missing-collection', 'vintage', 'butterflies'],
  );
  assert.deepEqual(circles.map(({ item }) => item.id), ['flowers', 'butterflies']);
  assert.deepEqual(missingIds, ['missing-collection', 'vintage']);

  const html = renderToStaticMarkup(React.createElement(CollectionCircles, {
    id: 'shop-collections', catalogId: 'shop-catalog', selected: 'flowers',
    items, selectedIds: ['flowers', 'butterflies', 'other', 'extra', 'fifth'],
    onSelect: () => {},
  }));
  assert.equal(occurrences(html, 'collection-circle"'), 4);
  assert.match(html, /collection-circles-grid--count-4 collection-circles-grid--balanced/);
  assert.doesNotMatch(html, /Vintage/);
});

test('representative circle photo is deterministic, curated first, with focal point', () => {
  const item = {
    id: 'flowers', label: 'Flowers', image: '/first-in-catalog.jpg',
    candidates: [
      { id: 'b', image: '/b.jpg', representativeScore: 40 },
      { id: 'a', image: '/a.jpg', representativeScore: 40 },
      { id: 'c', image: '/c.jpg', representativeScore: 99, curated: true, focalPoint: { x: 50, y: 25 } },
    ],
  };
  assert.equal(chooseRepresentativeImage(item)?.image, '/c.jpg');
  assert.equal(
    chooseRepresentativeImage({ ...item, candidates: item.candidates.slice(0, 2) })?.image,
    '/a.jpg',
  );
  const html = renderToStaticMarkup(React.createElement(CollectionCircles, {
    id: 'c', catalogId: 'catalog', selected: '', items: [item], onSelect: () => {},
  }));
  assert.match(html, /src="\/c\.jpg"/);
  assert.match(html, /object-position:50% 25%/);
  assert.match(html, /object-fit:cover/);
});

test('public hero does not duplicate the header brand and Portfolio has no contact', () => {
  const html = renderToStaticMarkup(React.createElement(
    CollectionHero,
    { collection: 'portfolio', title: 'Portfolio', description: 'Work' },
    React.createElement('button', { type: 'button' }, 'Contact'),
  ));
  assert.doesNotMatch(html, />Contact</);
  assert.doesNotMatch(html, /public-scene-brand/);
  assert.doesNotMatch(html, />aramcreations</);

  const shop = renderToStaticMarkup(React.createElement(
    CollectionHero,
    { collection: 'shop', title: 'Shop', description: 'Jewelry' },
    React.createElement('a', { href: '#shop-catalog' }, 'Browse'),
  ));
  assert.match(shop, />Browse</);
  assert.doesNotMatch(shop, /public-scene-brand/);

  const preview = renderToStaticMarkup(React.createElement(
    CollectionHero,
    { collection: 'portfolio', title: 'Portfolio', description: 'Work', preview: true },
  ));
  assert.match(preview, /public-scene-brand/);
  assert.match(preview, /logo-portfolio\.png/);
  assert.match(preview, />aramcreations</);
});

test('filter panel holds categories once, separated groups, toolbar layout switch, no repeated counts', () => {
  const html = renderToStaticMarkup(React.createElement(FilterBar, {
    label: 'Shop filters',
    search: '',
    onSearch: () => {},
    placeholder: 'Search products',
    categories: [
      { id: 'all', label: 'All categories', count: 92 },
      { id: 'necklaces', label: 'Necklaces', count: 31 },
    ],
    selectedCategory: 'necklaces',
    onCategory: () => {},
    activeFilterCount: 1,
    onClear: () => {},
    sortControl: React.createElement('select', { 'aria-label': 'Sort' }),
    layoutControl: React.createElement('button', { type: 'button', 'aria-label': 'Grid view' }, 'Grid'),
    actions: React.createElement(React.Fragment, null,
      React.createElement('label', { key: 'fav' },
        React.createElement('input', { type: 'checkbox' }),
        React.createElement('span', null, 'Favorites (3)')),
      React.createElement('fieldset', { key: 'quick' },
        React.createElement('legend', null, 'Quick filters'),
        React.createElement('label', null,
          React.createElement('input', { type: 'checkbox' }), 'Available')),
      React.createElement('label', { key: 'min' },
        React.createElement('span', null, 'From (€)'),
        React.createElement('input', { type: 'text' })),
      React.createElement('label', { key: 'max' },
        React.createElement('span', null, 'Up to (€)'),
        React.createElement('input', { type: 'text' })),
    ),
  }));
  // Categories appear in the panel only — no duplicated category row.
  assert.equal(occurrences(html, '>Necklaces<'), 1);
  assert.doesNotMatch(html, /public-filter-category-row/);
  assert.doesNotMatch(html, /\(92\)|\(31\)/);
  // One sidebar/drawer panel with heading, clear at top, separated groups.
  assert.match(html, /data-layout="sidebar-drawer"/);
  assert.match(html, /public-filter-panel public-filter-fields/);
  assert.match(html, /public-filter-clear/);
  assert.doesNotMatch(html, /More filters|Περισσότερα φίλτρα/);
  for (const group of ['category', 'filter-0', 'filter-1', 'price']) {
    assert.match(html, new RegExp(`public-filter-group--${group}`));
  }
  assert.match(html, /<summary>Price<\/summary>|<summary>Τιμή<\/summary>/);
  // Active count on the toggle (1 extra + selected category), layout in toolbar.
  assert.match(html, /public-filter-count">\(2\)</);
  const toolbar = html.slice(html.indexOf('public-filter-toolbar'), html.indexOf('public-filter-panel'));
  assert.match(toolbar, /public-filter-layout/);
  assert.match(toolbar, /Grid view/);
  assert.match(toolbar, /public-filter-sort/);
});

test('explicit filterGroups render as their own collapsible sections', () => {
  const html = renderToStaticMarkup(React.createElement(FilterBar, {
    label: 'Filters', search: '', onSearch: () => {}, placeholder: 'Search',
    categories: [], selectedCategory: '', onCategory: () => {},
    actions: null,
    filterGroups: [
      { id: 'colour', label: 'Colour', content: React.createElement('span', null, 'Purple') },
      { id: 'empty', label: 'Empty', content: null },
    ],
  }));
  assert.match(html, /data-filter-group="colour"/);
  assert.doesNotMatch(html, /data-filter-group="empty"/);
});

test('gallery fills the frame edge to edge with focal positioning and dots', () => {
  const html = renderToStaticMarkup(React.createElement(MediaGallery, {
    media: [
      { url: '/one.jpg', focalPoint: { x: 50, y: 20 } },
      { url: '/two.jpg' },
      { url: '/clip.mp4', type: 'video' },
    ],
    activeIndex: 0,
    onActiveIndex: () => {},
    title: 'Piece',
  }));
  assert.match(html, /object-cover/);
  assert.doesNotMatch(html, /object-contain/);
  assert.match(html, /media-gallery-dots/);
  assert.equal(occurrences(html, 'media-gallery-thumbnail-image'), 3);
  assert.match(html, /object-position:50% 20%/);
  assert.match(html, /role="group"[^>]*aria-label="[^"]*media/i);
});

test('card and badge expose presentation hooks without button-like badge styling', () => {
  const card = renderToStaticMarkup(React.createElement(
    ContentCard, { muted: true, onClick: () => {} }, 'Piece',
  ));
  assert.match(card, /content-card--muted/);
  assert.match(card, /data-interactive="true"/);
  assert.match(card, /duration-200/);
  const badge = renderToStaticMarkup(React.createElement(StatusBadge, null, 'Πουλήθηκε'));
  assert.match(badge, /status-badge--neutral/);
  assert.match(badge, /data-tone="neutral"/);
  assert.doesNotMatch(badge, /rounded-full|text-\[10px\]|uppercase/);
});
