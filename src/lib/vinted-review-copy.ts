import { isGreekText, type PublicLocale } from './public-locale';
import type { VintedReview } from '../types/vinted-reviews';

// Curated translations for the bundled reviews. Newer reviews carry
// owner-maintained `translations.el/en` from the Back Office instead; the
// original `feedback` text is never overwritten.
const curatedTranslations: Record<string, { el?: string; en?: string }> = {
  '4632468837': { en: 'The products arrived in perfect condition, beautifully packaged, with instructions on how to care for them.' },
  '4455775848': { en: 'The necklace is truly beautiful! The flower makes it very special, and it looks even lovelier in person. Very careful work and attention to detail.' },
  '4377762386': { en: 'Everything was perfect, thank you!' },
  '4364751101': { en: 'The necklace is perfect, and the packaging was lovely.' },
  '4346608968': { en: 'Fast shipping, a beautiful necklace, and a keychain as a gift! I will definitely shop again.' },
  '4257860663': { en: 'Beautiful orchid earrings! They are even more impressive in person, very elegant and unique. I love them!' },
  '4243842153': { el: 'Πανέμορφο κολιέ, το συστήνω ανεπιφύλακτα.' },
  '3985066423': { en: 'A very beautiful necklace and packaging.' },
};

export function curatedReviewTranslations(review: Pick<VintedReview, 'id' | 'translations'>) {
  return { ...curatedTranslations[String(review.id)], ...review.translations };
}

export function localizedVintedReview(
  review: Pick<VintedReview, 'id' | 'feedback' | 'translations'>,
  locale: PublicLocale,
) {
  const originalText = review.feedback;
  const originalLanguage = isGreekText(originalText) ? 'el' : 'en';
  const stored = curatedReviewTranslations(review)[locale]?.trim();
  const translated = Boolean(stored && stored !== originalText.trim());
  const text = translated ? stored! : originalText;
  const language = translated ? locale : originalLanguage;
  return {
    text,
    language,
    translated,
    originalText,
    originalLanguage,
    // True when the card cannot yet show the site's language: the original is
    // shown and labelled, and the owner can add the translation in Back Office.
    showOriginalLanguage: language !== locale,
  };
}

/** Owner-chosen order first; reviews without a position keep their incoming
 * (newest-first) order after the positioned ones. Stable and non-mutating. */
export function sortVintedReviews<T extends Pick<VintedReview, 'displayOrder'>>(reviews: readonly T[]): T[] {
  return reviews
    .map((review, index) => ({ review, index }))
    .sort((a, b) => {
      const ao = Number.isFinite(a.review.displayOrder) ? Number(a.review.displayOrder) : null;
      const bo = Number.isFinite(b.review.displayOrder) ? Number(b.review.displayOrder) : null;
      if (ao !== null && bo !== null && ao !== bo) return ao - bo;
      if (ao !== null && bo === null) return -1;
      if (ao === null && bo !== null) return 1;
      return a.index - b.index;
    })
    .map(({ review }) => review);
}

/** Merge a fresh Vinted sync over the stored reviews without losing the
 * owner's display order or translations. Brand-new reviews are appended
 * after the owner's chosen order so a sync never reshuffles her layout. */
export function mergeVintedReviewPresentation(
  existing: readonly VintedReview[],
  incoming: readonly VintedReview[],
): VintedReview[] {
  const byId = new Map(existing.map(review => [String(review.id), review]));
  const maxOrder = existing.reduce(
    (max, review) => (Number.isFinite(review.displayOrder) ? Math.max(max, Number(review.displayOrder)) : max),
    -1,
  );
  let nextOrder = maxOrder + 1;
  const merged = incoming.map(review => {
    const previous = byId.get(String(review.id));
    if (!previous) {
      return maxOrder >= 0 ? { ...review, displayOrder: nextOrder++ } : review;
    }
    return {
      ...review,
      ...(Number.isFinite(previous.displayOrder) ? { displayOrder: previous.displayOrder } : {}),
      ...(previous.translations ? { translations: previous.translations } : {}),
    };
  });
  return sortVintedReviews(merged);
}
