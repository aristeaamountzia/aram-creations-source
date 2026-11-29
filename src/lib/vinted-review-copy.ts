import { isGreekText, type PublicLocale } from './public-locale';
import type { VintedReview } from '../types/vinted-reviews';

const englishReviews: Record<string, string> = {
  '4632468837': 'The products arrived in perfect condition, beautifully packaged, with instructions on how to care for them.',
  '4455775848': 'The necklace is truly beautiful! The flower makes it very special, and it looks even lovelier in person. Very careful work and attention to detail.',
  '4377762386': 'Everything was perfect, thank you!',
  '4364751101': 'The necklace is perfect, and the packaging was lovely.',
  '4346608968': 'Fast shipping, a beautiful necklace, and a keychain as a gift! I will definitely shop again.',
  '4257860663': 'Beautiful orchid earrings! They are even more impressive in person, very elegant and unique. I love them!',
  '3985066423': 'A very beautiful necklace and packaging.',
};

export function localizedVintedReview(review: Pick<VintedReview, 'id' | 'feedback'>, locale: PublicLocale) {
  const translation = locale === 'en' ? englishReviews[String(review.id)] : undefined;
  const text = translation || review.feedback;
  const language = isGreekText(text) ? 'el' : 'en';
  return { text, language, translated: Boolean(translation), showOriginalLanguage: locale === 'en' && language !== 'en' };
}
