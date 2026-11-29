import assert from 'node:assert/strict';
import test from 'node:test';
import { localizedVintedReview } from '../src/lib/vinted-review-copy';

test('English review cards use curated translations for bundled Greek feedback', () => {
  assert.deepEqual(localizedVintedReview({ id: 4632468837, feedback: 'Τα προϊόντα έφτασαν σε τέλεια κατάσταση.' }, 'en'), {
    text: 'The products arrived in perfect condition, beautifully packaged, with instructions on how to care for them.',
    language: 'en', translated: true, showOriginalLanguage: false,
  });
});

test('unknown Greek feedback stays marked as Greek in the English page', () => {
  assert.deepEqual(localizedVintedReview({ id: 'future-review', feedback: 'Πολύ όμορφο κόσμημα.' }, 'en'), {
    text: 'Πολύ όμορφο κόσμημα.', language: 'el', translated: false, showOriginalLanguage: true,
  });
});

test('Greek review text remains unchanged on the Greek page', () => {
  assert.equal(localizedVintedReview({ id: 4632468837, feedback: 'Πολύ όμορφο.' }, 'el').text, 'Πολύ όμορφο.');
});
