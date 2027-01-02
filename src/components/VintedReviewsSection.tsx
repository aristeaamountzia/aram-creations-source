import { usePublicLanguage } from "../lib/use-public-language";
import { localizedVintedReview, sortVintedReviews } from '../lib/vinted-review-copy';
import { isAuthenticVintedReview, sanitizeVintedDescription } from '../lib/vinted-sanitizer';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Star,
  BadgeCheck,
  ExternalLink
} from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { VintedReview, VintedReviewsStats, VintedReviewsPayload } from '../types/vinted-reviews';

interface VintedReviewsSectionProps {
  className?: string;
  theme?: import('../lib/design-studio').VisualTheme;
  sectionId?: string;
}

// Fallback dataset guarantees zero layout shift while Firestore/API connects
const INITIAL_STATS: VintedReviewsStats = {
  memberId: '231329281',
  login: 'aramcreations',
  feedbackCount: 10,
  positiveFeedbackCount: 10,
  neutralFeedbackCount: 0,
  negativeFeedbackCount: 0,
  feedbackReputation: 1,
  ratingScore: 5.0,
  itemCount: 106,
  lastUpdated: '2026-10-27T16:18:36+01:00'
};

const INITIAL_REVIEWS: VintedReview[] = [
  {
    id: 4632468837,
    date: '2026-10-27T16:18:36+01:00',
    formattedDate: '27 Οκτωβρίου 2026',
    rating: 5,
    feedback: 'Τα προϊόντα έφτασαν σε τέλεια κατάσταση, η συσκευασία τους πολύ προσεγμένη και με οδηγίες χρήσης για το πώς να τα προσέξω.',
    systemFeedback: false,
    userLogin: 'vasileiasefer',
    sellerReply: 'Σας ευχαριστώ πολύ!',
    feedbackUserId: 3196233919
  },
  {
    id: 4455775848,
    date: '2026-09-26T10:01:30+02:00',
    formattedDate: '26 Σεπτεμβρίου 2026',
    rating: 5,
    feedback: 'Το κολιέ είναι πραγματικά πανέμορφο! Το λουλούδι το κάνει πολύ ξεχωριστό και φαίνεται ακόμη πιο όμορφο από κοντά. Πολύ προσεγμένη δουλειά και λεπτομέρεια.',
    systemFeedback: false,
    userLogin: 'piscesismysign',
    sellerReply: 'Ευχαριστώ πολύ!',
    feedbackUserId: 228941783
  },
  {
    id: 4377762386,
    date: '2026-09-10T14:25:19+02:00',
    formattedDate: '10 Σεπτεμβρίου 2026',
    rating: 5,
    feedback: 'Ολα τέλεια, ευχαριστώ!',
    systemFeedback: false,
    userLogin: 'zoioulia',
    sellerReply: 'Εγώ ευχαριστώ πολύ!',
    feedbackUserId: 219842104
  },
  {
    id: 4364751101,
    date: '2026-09-07T19:37:32+02:00',
    formattedDate: '7 Σεπτεμβρίου 2026',
    rating: 5,
    feedback: 'Τέλειο το κολιέ και πολύ καλή συσκευασία',
    systemFeedback: false,
    userLogin: 'alkistisgln',
    sellerReply: 'Ευχαριστώ πάρα πολύ!',
    feedbackUserId: 216743912
  },
  {
    id: 4346608968,
    date: '2026-09-03T17:28:19+02:00',
    formattedDate: '3 Σεπτεμβρίου 2026',
    rating: 5,
    feedback: 'Άμεση αποστολή, τέλειο κολιέ και μου έβαλε και δωράκι ένα μπρελόκ! θα ξαναπάρω σίγουρα.',
    systemFeedback: false,
    userLogin: 'dosdosss',
    sellerReply: 'Ευχαριστώ πάρα πολύ!',
    feedbackUserId: 211094381
  },
  {
    id: 4257860663,
    date: '2026-08-12T14:40:58+02:00',
    formattedDate: '12 Αυγούστου 2026',
    rating: 5,
    feedback: 'Πανέμορφα σκουλαρίκια σε σχέδιο ορχιδέας! Είναι ακόμα πιο εντυπωσιακά από κοντά, πολύ κομψά και ξεχωριστά. Τα λάτρεψα!',
    systemFeedback: false,
    userLogin: 'mariiaakatt',
    sellerReply: null,
    feedbackUserId: 205631980
  },
  {
    id: 4243842153,
    date: '2026-08-08T16:18:09+02:00',
    formattedDate: '8 Αυγούστου 2026',
    rating: 5,
    feedback: 'Beautiful necklace, highly recommend.',
    systemFeedback: false,
    userLogin: 'mihaelaf86',
    sellerReply: 'Thank you so much!',
    feedbackUserId: 198734120
  },
  {
    id: 3985066423,
    date: '2026-05-27T16:15:40+02:00',
    formattedDate: '27 Μαΐου 2026',
    rating: 5,
    feedback: 'Πολύ όμορφο κολιέ και packaging',
    systemFeedback: false,
    userLogin: 'katclos',
    sellerReply: 'Σας ευχαριστώ πολύ!',
    feedbackUserId: 184523910
  }
];

export const VintedReviewsSection: React.FC<VintedReviewsSectionProps> = ({
  className = '',
  sectionId = 'customer-reviews',
}) => {
  const { locale, t } = usePublicLanguage();
  const [stats, setStats] = useState<VintedReviewsStats>(INITIAL_STATS);
  const [reviews, setReviews] = useState<VintedReview[]>(INITIAL_REVIEWS);
  const [visibleCount, setVisibleCount] = useState<number>(6);
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(new Set());
  const [originalIds, setOriginalIds] = useState<ReadonlySet<string>>(new Set());
  const toggleId = (setter: React.Dispatch<React.SetStateAction<ReadonlySet<string>>>, id: string) =>
    setter(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  // 1. Subscribe to Firestore for live real-time synchronization
  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, 'settings', 'vinted_reviews'),
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          if (data?.stats) setStats(data.stats);
          if (Array.isArray(data?.reviews)) {
            setReviews(data.reviews);
          }
        }
      },
      () => {
        // Fallback dataset and /api/vinted-reviews endpoint remain active when Firestore rules restrict direct client subscription
      }
    );

    return () => unsubscribe();
  }, []);

  // 2. Initial fetch from API if needed
  useEffect(() => {
    let isMounted = true;
    async function loadApi() {
      try {
        const res = await fetch('/api/vinted-reviews');
        if (res.ok) {
          const payload: VintedReviewsPayload = await res.json();
          if (isMounted && payload.ok) {
            if (payload.stats) setStats(payload.stats);
            if (Array.isArray(payload.reviews)) {
              setReviews(payload.reviews);
            }
          }
        }
      } catch (err: any) {
        console.warn('Vinted reviews fetch warning:', err.message);
      }
    }

    loadApi();
    return () => {
      isMounted = false;
    };
  }, []);

  // Only display authentic customer reviews with actual feedback text, filtering out automated system confirmations
  const authenticReviews = useMemo(() => {
    return sortVintedReviews(reviews.filter(isAuthenticVintedReview));
  }, [reviews]);

  const displayedReviews = authenticReviews.slice(0, visibleCount);
  const filledSummaryStars = stats.ratingScore != null && Number.isFinite(stats.ratingScore)
    ? Math.min(5, Math.max(0, Math.round(stats.ratingScore)))
    : 0;
  const hasMore = visibleCount < authenticReviews.length;
  const totalReviewCount = Math.max(Number(stats.feedbackCount) || 0, reviews.length);
  const ratingScore = stats.ratingScore != null && Number.isFinite(stats.ratingScore) && stats.ratingScore >= 0 && stats.ratingScore <= 5 && totalReviewCount > 0
    ? new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(stats.ratingScore)
    : null;

  return (
    <section
      id={sectionId}
      tabIndex={-1}
      aria-label={t("Αξιολογήσεις", "Reviews")}
      className={`scroll-mt-20 py-14 sm:py-20 border-t border-stone-200/80 transition-colors ${className}`}
    >
      <div id="reviews" className="sr-only" aria-hidden="true" />
      <div id="vinted-reviews" className="sr-only" aria-hidden="true" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Sleek Luxury Header & Trust Summary */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-10 pb-6 border-b border-stone-200/70">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900">{t("Αξιολογήσεις", "Reviews")}</h2>

          {/* Inline Rating & Boutique Link */}
          <div className="reviews-summary flex min-w-0 flex-wrap items-center gap-4 sm:gap-6 bg-stone-50 border border-stone-200/80 rounded-2xl px-5 py-3.5 shadow-2xs">
            <div className="reviews-summary-score flex flex-wrap items-center gap-3">
              {ratingScore !== null && (
                <span className="inline-flex items-center gap-2 whitespace-nowrap text-xl font-bold tabular-nums text-stone-900">
                  <span role="img" aria-label={t(`Συνολική βαθμολογία ${ratingScore} από 5`, `Overall rating ${ratingScore} out of 5`)} className="reviews-summary-stars inline-flex items-center gap-0.5">
                    {Array.from({ length: 5 }, (_, i) => (
                      <Star key={i} aria-hidden="true" size={18} className={i < filledSummaryStars ? 'fill-amber-500 text-amber-600' : 'text-stone-300'} strokeWidth={1.5} />
                    ))}
                  </span>
                  <span>{ratingScore}<span className="text-sm font-normal text-stone-600">/5</span></span>
                </span>
              )}
              <span className="reviews-summary-count text-xs font-medium text-stone-600">{totalReviewCount}{' '}{t("αξιολογήσεις Vinted", "Vinted ratings")}</span>
            </div>

            <div className="h-8 w-px bg-stone-200 hidden sm:block" />

            <a
              href={`https://www.vinted.gr/member/${stats.memberId || '231329281'}`}
              target="_blank"
              rel="noopener noreferrer"
              className="reviews-source-link inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-stone-700 hover:text-stone-950 transition group"
            >
              <span>{t("Δείτε τις αξιολογήσεις στο Vinted", "See reviews on Vinted")}</span>
              <ExternalLink className="w-3.5 h-3.5 text-stone-400 group-hover:text-stone-900 transition-colors" strokeWidth={1.5} />
            </a>
          </div>
        </div>

        <h3 className="sr-only">{t("Γραπτά σχόλια πελατών", "Written customer reviews")}</h3>
        <p className="mb-4 text-sm text-stone-600">{t(`Εμφανίζονται ${displayedReviews.length} από ${authenticReviews.length} διαθέσιμα γραπτά σχόλια.`, `Showing ${displayedReviews.length} of ${authenticReviews.length} available written reviews.`)}</p>
        {/* Authentic Reviews Grid */}
        <div className="reviews-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6 items-stretch">
          {displayedReviews.map((review) => {
            const initialLetter = (review.userLogin?.[0] || 'A').toUpperCase();
            const reviewCopy = localizedVintedReview(review, locale);
            const reviewKey = String(review.id);
            const showingOriginal = reviewCopy.translated && originalIds.has(reviewKey);
            const shownText = showingOriginal ? reviewCopy.originalText : reviewCopy.text;
            const shownLanguage = showingOriginal ? reviewCopy.originalLanguage : reviewCopy.language;
            const isLong = shownText.length > 240;
            const isExpanded = expandedIds.has(reviewKey);

            return (
              <div
                key={review.id}
                className="review-card h-full min-h-[17.5rem] bg-white border border-stone-200/90 rounded-2xl p-5 sm:p-6 shadow-2xs hover:shadow-sm hover:border-stone-300 transition-all flex flex-col relative group"
              >
                <div>
                  {/* Top user bar */}
                  <div className="flex items-center justify-between gap-3 mb-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-full bg-stone-100 border border-stone-200 flex items-center justify-center font-bold text-stone-700 text-xs font-mono shrink-0">
                        {initialLetter}
                      </div>

                      <div className="leading-tight">
                        <div className="flex items-center gap-1">
                          <span className="font-bold text-xs text-stone-900">
                            {review.userLogin}
                          </span>
                          <span title={t("Αξιολόγηση από το Vinted", "Review from Vinted")}>
                            <BadgeCheck
                              className="w-3.5 h-3.5 text-emerald-600 shrink-0"
                              strokeWidth={1.5}
                            />
                          </span>
                        </div>
                        <span className="review-date text-xs text-stone-600 font-sans">
                          {locale === 'en' && Number.isFinite(Date.parse(review.date)) ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Europe/Athens' }).format(new Date(review.date)) : review.formattedDate}
                        </span>
                      </div>
                    </div>

                  </div>

                  {/* Rating Stars */}
                  {review.rating != null && Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5 && <div role="img" aria-label={t(`Βαθμολογία ${review.rating} από 5`, `Rated ${review.rating} out of 5`)} className="flex items-center gap-0.5 mb-2.5">
                    {Array.from({ length: 5 }, (_, i) => (
                      <Star
                        key={i}
                        aria-hidden="true"
                        className={`review-star w-4 h-4 ${i < Number(review.rating) ? 'fill-amber-500 text-amber-600' : 'text-stone-300'}`}
                        strokeWidth={1.5}
                      />
                    ))}
                  </div>}

                  {/* Review Text */}
                  <p lang={shownLanguage} className={`review-text text-sm sm:text-base text-stone-700 leading-relaxed font-sans font-normal ${isLong && !isExpanded ? 'line-clamp-6' : ''}`}>
                    {sanitizeVintedDescription(shownText)}
                  </p>
                  {reviewCopy.showOriginalLanguage && !showingOriginal && <span className="review-original-note mt-2 block text-xs text-stone-500">{reviewCopy.originalLanguage === 'el' ? t("Πρωτότυπο κείμενο στα Ελληνικά", "Original review in Greek") : t("Πρωτότυπο κείμενο στα Αγγλικά", "Original review in English")}</span>}
                </div>
                {(isLong || reviewCopy.translated) && (
                  <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-4">
                    {isLong && <button type="button" aria-expanded={isExpanded} onClick={() => toggleId(setExpandedIds, reviewKey)} className="inline-flex min-h-11 items-center text-xs font-bold text-stone-700 underline-offset-4 hover:underline">{isExpanded ? t("Λιγότερα", "Show less") : t("Διαβάστε περισσότερα", "Read more")}</button>}
                    {reviewCopy.translated && <button type="button" aria-pressed={showingOriginal} onClick={() => toggleId(setOriginalIds, reviewKey)} className="inline-flex min-h-11 items-center text-xs font-semibold text-stone-500 underline-offset-4 hover:text-stone-800 hover:underline">{showingOriginal ? t("Δείτε τη μετάφραση", "See translation") : t("Δείτε το πρωτότυπο", "See original")}</button>}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Load More Button if reviews > visibleCount */}
        {hasMore && (
          <div className="mt-8 text-center">
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + 6)}
              className="reviews-show-more inline-flex min-h-11 items-center px-5 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-bold transition shadow-2xs"
            >{t("Προβολή περισσότερων κριτικών", "Show more reviews")} ({authenticReviews.length - visibleCount}{' '}{t("απομένουν", "remaining")})</button>
          </div>
        )}
      </div>
    </section>
  );
};
