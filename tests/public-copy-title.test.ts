import assert from 'node:assert/strict';
import test from 'node:test';
import { englishProductName, localizedName, localizedTerm } from '../src/lib/public-copy';

test('missing English title is flagged without presenting Greek as English', () => {
  const item = { id: 'unknown', name: 'Χειροποίητη δημιουργία' };
  assert.equal(englishProductName(item), null);
  assert.equal(localizedName(item, 'en'), 'Creation (translation pending)');
  assert.equal(localizedName(item, 'el'), item.name);
  assert.equal(localizedName({ ...item, titleEn: 'Handmade creation' }, 'en'), 'Handmade creation');
  assert.equal(englishProductName({ ...item, titleEn: 'Ελληνικά' }), null);
});

test('Portfolio exhibition availability is translated in English', () => {
  assert.equal(localizedTerm('Διαθέσιμο για Έκθεση', 'en'), 'Available for exhibition');
});

test('saved English category is presented in Greek without changing unknown labels', () => {
  assert.equal(localizedTerm('Ribbon Flower Bouquets', 'el'), 'Ανθοδέσμες με κορδέλες');
  assert.equal(localizedTerm('Κολιέ', 'el'), 'Κολιέ');
  assert.equal(localizedTerm('Unrecognized category', 'el'), 'Unrecognized category');
});

test('verified English titles apply only to their unchanged Greek product names', () => {
  const necklace = { id: 'vinted-11134548062', name: 'Κολιέ με αληθινή ορχιδέα και πέρλες' };
  const earrings = { id: 'vinted-11134633378', name: 'Σκουλαρίκια με αληθινές ορχιδέες' };
  assert.equal(localizedName(necklace, 'en'), 'Necklace with real orchid and pearls');
  assert.equal(localizedName({ ...necklace, titleEn: necklace.name }, 'en'), 'Necklace with real orchid and pearls');
  assert.equal(localizedName(earrings, 'en'), 'Earrings with real orchids');
  assert.equal(englishProductName({ ...necklace, name: 'Διαφορετικό κολιέ' }), null);
});
