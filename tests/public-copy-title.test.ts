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
