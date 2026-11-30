import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SHOP_SETTINGS, normalizeShopSettings } from '../src/shopSettings';
import { DEFAULT_SHOP_SETTINGS as editorDefaults, MINIMAL_SHOP_SETTINGS } from '../src/components/backoffice/catalog-config';
import { FALLBACK_HERO_SNAPSHOT, pickHeroSnapshot, SHOP_HERO_VIDEO_PATH } from '../src/lib/hero-media';
import { DEFAULT_SHIPPING_SETTINGS, normalizeShippingSettings } from '../src/lib/shipping';

test('editor and public settings share defaults while minimal remains an explicit preset', () => {
  assert.equal(editorDefaults, DEFAULT_SHOP_SETTINGS);
  assert.deepEqual(normalizeShopSettings(undefined), DEFAULT_SHOP_SETTINGS);
  assert.equal(MINIMAL_SHOP_SETTINGS.bgColor, '#ffffff');
  assert.equal(MINIMAL_SHOP_SETTINGS.portfolioDesign, DEFAULT_SHOP_SETTINGS.portfolioDesign);
});

test('modern theme survives normalization and an unselected Shop hero remains free of packaged media', () => {
  for (const visualTheme of ['modern', 'classic', 'atelier'] as const) {
    assert.equal(normalizeShopSettings({ visualTheme }).visualTheme, visualTheme);
    assert.equal(pickHeroSnapshot({ visualTheme }).visualTheme, visualTheme);
  }
  assert.equal(FALLBACK_HERO_SNAPSHOT.heroImageUrl, '');
  assert.equal(FALLBACK_HERO_SNAPSHOT.heroVideoUrl, '');
  assert.equal(pickHeroSnapshot({}).heroVideoUrl, '');
  assert.equal(pickHeroSnapshot({ heroVideoUrl: '', portfolioHeroVideoUrl: '' }).heroVideoUrl, '');
  assert.equal(pickHeroSnapshot({ heroVideoUrl: '', portfolioHeroVideoUrl: '' }).portfolioHeroVideoUrl, '');
  assert.equal(pickHeroSnapshot({ heroVideoUrl: SHOP_HERO_VIDEO_PATH }).heroVideoUrl, '');
  assert.equal(pickHeroSnapshot({ heroVideoUrl: 'https://firebasestorage.googleapis.com/v0/b/example/o/jewelry%2F1111111111.mp4?alt=media' }).heroVideoUrl, '');
  assert.equal(pickHeroSnapshot({ heroVideoUrl: 'https://example.com/owner-selected.mp4' }).heroVideoUrl, 'https://example.com/owner-selected.mp4');
});

test('partial legacy settings preserve saved appearance, false flags, empty links and free shipping', () => {
  const result = normalizeShopSettings({ heroTitle: 'Saved title', announcementEnabled: false,
    borderRadius: 0, fallbackLinks: { Vinted: '' }, categoryOrder: [],
    shippingSettings: { boxnowPrice: 0, boxnowFreeThreshold: 0 },
    portfolioHeroVideoUrl: 'https://example.test/hero.mp4',
    portfolioDesign: { title: 'Saved portfolio', labels: { ...DEFAULT_SHOP_SETTINGS.portfolioDesign.labels, medium: 'Technique' } },
    designStudio: { accent: '#123456' }
  });
  assert.equal(result.heroTitle, 'Saved title');
  assert.equal(result.borderRadius, 0);
  assert.equal(result.fallbackLinks.Vinted, '');
  assert.deepEqual(result.categoryOrder, []);
  assert.equal(result.shippingSettings.boxnowPrice, 0);
  assert.equal(result.shippingSettings.boxnowFreeThreshold, 0);
  assert.equal(result.shippingSettings.courierPrice, DEFAULT_SHOP_SETTINGS.shippingSettings.courierPrice);
  assert.equal(result.portfolioDesign.title, 'Saved portfolio');
  assert.equal(result.portfolioDesign.labels.medium, 'Technique');
  assert.equal(result.portfolioHeroVideoUrl, 'https://example.test/hero.mp4');
  assert.equal(result.designStudio.accent, '#123456');
  assert.equal(result.designStudio.heroMinHeight, DEFAULT_SHOP_SETTINGS.designStudio.heroMinHeight);
});

test('shipping settings reject coercible values and round decimal amounts consistently', () => {
  const normalized = normalizeShippingSettings({ boxnowPrice: true as any, courierFreeThreshold: '0x32' as any, courierPrice: 1.005 });
  assert.equal(normalized.boxnowPrice, DEFAULT_SHIPPING_SETTINGS.boxnowPrice);
  assert.equal(normalized.courierFreeThreshold, DEFAULT_SHIPPING_SETTINGS.courierFreeThreshold);
  assert.equal(normalized.courierPrice, 1.01);
});
