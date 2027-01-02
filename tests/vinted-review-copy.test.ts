import assert from 'node:assert/strict';
import test from 'node:test';
import {
  localizedVintedReview,
  mergeVintedReviewPresentation,
  sortVintedReviews,
} from '../src/lib/vinted-review-copy';
import type { VintedReview } from '../src/types/vinted-reviews';

const review = (patch: Partial<VintedReview>): VintedReview => ({
  id: 'r1', date: '2026-01-01', formattedDate: '1 Ιανουαρίου 2026', rating: 5,
  feedback: 'Πολύ όμορφο.', systemFeedback: false, userLogin: 'buyer', ...patch,
});

test('English review cards use curated translations for bundled Greek feedback', () => {
  const copy = localizedVintedReview({ id: 4632468837, feedback: 'Τα προϊόντα έφτασαν σε τέλεια κατάσταση.' }, 'en');
  assert.equal(copy.text, 'The products arrived in perfect condition, beautifully packaged, with instructions on how to care for them.');
  assert.equal(copy.language, 'en');
  assert.equal(copy.translated, true);
  assert.equal(copy.originalText, 'Τα προϊόντα έφτασαν σε τέλεια κατάσταση.');
  assert.equal(copy.showOriginalLanguage, false);
});

test('Greek page translates the bundled English review, original preserved', () => {
  const copy = localizedVintedReview({ id: 4243842153, feedback: 'Beautiful necklace, highly recommend.' }, 'el');
  assert.equal(copy.text, 'Πανέμορφο κολιέ, το συστήνω ανεπιφύλακτα.');
  assert.equal(copy.translated, true);
  assert.equal(copy.originalText, 'Beautiful necklace, highly recommend.');
  assert.equal(copy.originalLanguage, 'en');
});

test('owner-maintained translations win, both directions', () => {
  const stored = review({ feedback: 'Très beau collier!', translations: { el: 'Πολύ όμορφο κολιέ!', en: 'Very beautiful necklace!' } });
  assert.equal(localizedVintedReview(stored, 'el').text, 'Πολύ όμορφο κολιέ!');
  assert.equal(localizedVintedReview(stored, 'en').text, 'Very beautiful necklace!');
});

test('untranslated foreign feedback stays labelled as original', () => {
  const copy = localizedVintedReview({ id: 'future-review', feedback: 'Πολύ όμορφο κόσμημα.' }, 'en');
  assert.equal(copy.text, 'Πολύ όμορφο κόσμημα.');
  assert.equal(copy.language, 'el');
  assert.equal(copy.translated, false);
  assert.equal(copy.showOriginalLanguage, true);
});

test('Greek review text remains unchanged on the Greek page', () => {
  assert.equal(localizedVintedReview({ id: 4632468837, feedback: 'Πολύ όμορφο.' }, 'el').text, 'Πολύ όμορφο.');
});

test('owner display order wins; unordered reviews keep incoming order after', () => {
  const sorted = sortVintedReviews([
    review({ id: 'a' }),
    review({ id: 'b', displayOrder: 1 }),
    review({ id: 'c', displayOrder: 0 }),
    review({ id: 'd' }),
  ]);
  assert.deepEqual(sorted.map(r => r.id), ['c', 'b', 'a', 'd']);
});

test('sync merge preserves order and translations; new reviews append last', () => {
  const existing = [
    review({ id: 'b', displayOrder: 0, translations: { en: 'Lovely!' } }),
    review({ id: 'a', displayOrder: 1 }),
  ];
  const incoming = [
    review({ id: 'new', feedback: 'Νέα αξιολόγηση' }),
    review({ id: 'a' }),
    review({ id: 'b' }),
  ];
  const merged = mergeVintedReviewPresentation(existing, incoming);
  assert.deepEqual(merged.map(r => r.id), ['b', 'a', 'new']);
  assert.equal(merged[0].translations?.en, 'Lovely!');
  assert.equal(merged[2].displayOrder, 2);
});

test('sync merge without owner order keeps incoming order untouched', () => {
  const merged = mergeVintedReviewPresentation(
    [review({ id: 'a' })],
    [review({ id: 'b' }), review({ id: 'a' })],
  );
  assert.deepEqual(merged.map(r => r.id), ['b', 'a']);
  assert.equal(merged[0].displayOrder, undefined);
});
