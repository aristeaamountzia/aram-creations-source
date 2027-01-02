export interface VintedReview {
  id: string | number;
  date: string;
  formattedDate: string;
  rating: number | null;
  feedback: string;
  systemFeedback: boolean;
  userLogin: string;
  sellerReply?: string | null;
  feedbackUserId?: string | number;
  /** Owner-chosen public display position (lower first). */
  displayOrder?: number;
  /** Owner-maintained translations; `feedback` always stays the original. */
  translations?: { el?: string; en?: string };
}

export interface VintedReviewsStats {
  memberId: string;
  login: string;
  feedbackCount: number;
  positiveFeedbackCount: number | null;
  neutralFeedbackCount: number;
  negativeFeedbackCount: number;
  feedbackReputation: number | null;
  ratingScore: number | null;
  itemCount: number;
  lastUpdated: string;
}

export interface VintedReviewsPayload {
  ok: boolean;
  stats: VintedReviewsStats;
  reviews: VintedReview[];
  source: 'live' | 'cache' | 'firestore' | 'bundle';
  cachedAt?: string;
  error?: string;
}

