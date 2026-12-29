import type { VintedReviewsStats } from '../types/vinted-reviews';

export function reportedValue(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : null;
}

export function vintedReviewSummary(stats: VintedReviewsStats) {
  const total = stats.feedbackCount;
  const positive = stats.positiveFeedbackCount;
  const positivePercent = total > 0 && positive != null && Number.isInteger(positive) && positive >= 0 && positive <= total
    ? Math.round(100 * positive / total)
    : null;
  return { total, positivePercent, rating: stats.ratingScore, lastUpdated: stats.lastUpdated };
}
