import assert from 'node:assert/strict';
import test from 'node:test';
import { getItemViews, vintedFavoriteCount } from '../src/components/ShopView';

test('Vinted favorites remain distinct from shop favorites, including zero and unknown', () => {
  const item = { vintedFavorites: 37, shopFavorites: 99 };
  assert.equal(vintedFavoriteCount(item), 37);
  const updatedShopStats = { ...item, shopFavorites: 100 };
  assert.equal(vintedFavoriteCount(updatedShopStats), 37);
  assert.equal(vintedFavoriteCount({ vintedFavorites: 0 }), 0);
  assert.equal(vintedFavoriteCount({}), null);
  assert.equal(vintedFavoriteCount({ vintedFavorites: -1 }), null);
});
import { getItemMediaList } from '../src/lib/shop-media';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MediaGallery } from '../src/components/content/MediaGallery';
import { PublicLanguage } from '../src/lib/use-public-language';
import { portfolioMediaCaption } from '../src/lib/portfolio-media-copy';
import { WIX_MIGRATED_ART_ITEMS } from '../src/wix_migrated_items';

test('Shop views include imported Vinted views without losing a higher Shop count', () => {
  assert.equal(getItemViews({ id: 'item', price: 18, views: 10, vintedViews: 23 }), 23);
  assert.equal(getItemViews({ id: 'item', price: 18, views: 30, vintedViews: 23 }), 30);
});

test('a product without public media uses the brand placeholder', () => {
  assert.deepEqual(getItemMediaList({ id: 'without-media', price: 10 }), [
    { url: '/logo.svg', type: 'image' },
  ]);
});

test('a video-first Shop listing preserves its photos as images', () => {
  const result = getItemMediaList({
    id: 'mixed-media', price: 18,
    fileType: 'video',
    src: '/primary-video',
    mediaList: [{ url: '/primary-video', type: 'video' }, { url: '/typed-photo', type: 'image' }],
    images: ['/extra-photo.jpg'],
  });
  assert.deepEqual(result, [
    { url: '/primary-video', type: 'video' },
    { url: '/typed-photo', type: 'image' },
    { url: '/extra-photo.jpg', type: 'image' },
  ]);
});

test('media gallery uses Greek previous/next labels for mixed image and video media', () => {
  const markup = renderToStaticMarkup(React.createElement(
    PublicLanguage.Provider,
    { value: 'el' },
    React.createElement(MediaGallery, {
      media: [
        { url: '/synthetic-image.jpg', type: 'image' },
        { url: '/synthetic-video.mp4', type: 'video' },
      ],
      activeIndex: 1,
      onActiveIndex: () => {},
      title: 'Synthetic gallery',
      autoPlayVideo: false,
    }),
  ));

  assert.match(markup, /aria-label="Προηγούμενο πολυμέσο"/);
  assert.match(markup, /aria-label="Επόμενο πολυμέσο"/);
  assert.match(markup, /<img\b/);
  assert.match(markup, /<video\b/);
});

test('media gallery keeps its English previous/next labels unchanged', () => {
  const markup = renderToStaticMarkup(React.createElement(
    PublicLanguage.Provider,
    { value: 'en' },
    React.createElement(MediaGallery, {
      media: [{ url: '/synthetic-image.jpg', type: 'image' }, { url: '/synthetic-video.mp4', type: 'video' }],
      activeIndex: 0,
      onActiveIndex: () => {},
      title: 'Synthetic gallery',
      autoPlayVideo: false,
    }),
  ));

  assert.match(markup, /aria-label="Previous media"/);
  assert.match(markup, /aria-label="Next media"/);
});

test('known portfolio media captions use the selected language', () => {
  assert.equal(portfolioMediaCaption('Cycladic figurine (Κυκλαδικό ειδώλιο)', 'en'), 'Cycladic figurine');
  const markup = renderToStaticMarkup(React.createElement(PublicLanguage.Provider, { value: 'en' },
    React.createElement(MediaGallery, { media: [{ url: '/photo.jpg', title: 'Λεπτομέρεια μοτίβου' }], activeIndex: 0, onActiveIndex: () => {}, title: 'Phone cases' })));
  assert.match(markup, /Pattern detail/);
  assert.doesNotMatch(markup, /Λεπτομέρεια μοτίβου/);
});

test('raw media filenames are hidden while descriptive captions remain visible', () => {
  for (const locale of ['el', 'en'] as const) {
    assert.equal(portfolioMediaCaption('lv_0_20261030083505.mp4', locale), '');
    assert.equal(portfolioMediaCaption('Boat with books', locale), 'Boat with books');
    const markup = renderToStaticMarkup(React.createElement(PublicLanguage.Provider, { value: locale },
      React.createElement(MediaGallery, { media: [{ url: '/film.mp4', type: 'video', title: 'lv_0_20261030083505.mp4' }], activeIndex: 0, onActiveIndex: () => {}, title: 'Pandemic Days', autoPlayVideo: false })));
    assert.doesNotMatch(markup, /lv_0_20261030083505/);
  }
});

test('all Greek captions in the existing Portfolio seed have English translations', () => {
  const captions = WIX_MIGRATED_ART_ITEMS.flatMap(item => (item.mediaList || []).map(media => media.title || ''))
    .filter(caption => /\p{Script=Greek}/u.test(caption));
  assert.ok(captions.length > 0);
  for (const caption of captions) {
    assert.doesNotMatch(portfolioMediaCaption(caption, 'en'), /\p{Script=Greek}/u, caption);
    assert.equal(portfolioMediaCaption(caption, 'el'), caption);
  }
});

test('explicitly hidden photos stay out of public Shop media even when repeated in legacy fields', () => {
  const hidden = '/hidden.jpg';
  const visible = '/visible.jpg';
  assert.deepEqual(getItemMediaList({
    id: 'public-photo', price: 18,
    imageUrl: hidden,
    images: [hidden, visible],
    mediaList: [{ url: hidden, type: 'image', showInShop: false }, { url: visible, type: 'image' }],
  }), [{ url: visible, type: 'image' }]);
});
