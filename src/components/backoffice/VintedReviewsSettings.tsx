import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, BadgeCheck, Check, ExternalLink, RefreshCw, Save, Star, X } from 'lucide-react';
import { curatedReviewTranslations } from '../../lib/vinted-review-copy';
import type { VintedReview } from '../../types/vinted-reviews';
import type { VintedReviewsController } from './useVintedReviews';

export function VintedReviewsSettings({ vintedReviewsData, isSyncingVintedReviews, vintedSyncStep, vintedSyncPercent, vintedSyncError, vintedSyncSuccess, handleSyncVintedReviews, isSavingReviewPresentation, reviewPresentationStatus, handleSaveReviewPresentation }: VintedReviewsController) {
    const [draft, setDraft] = useState<VintedReview[]>([]);
    const draftIdsRef = useRef('');
    // Seed the draft from stored reviews (with curated translations prefilled).
    // Re-seed only when the set of reviews changes, so typing is never clobbered
    // by the Firestore subscription echoing our own save back.
    useEffect(() => {
        const ids = vintedReviewsData.reviews.map(review => String(review.id)).join(',');
        if (ids === draftIdsRef.current) return;
        draftIdsRef.current = ids;
        setDraft(vintedReviewsData.reviews.map(review => ({
            ...review,
            translations: curatedReviewTranslations(review),
        })));
    }, [vintedReviewsData.reviews]);
    const move = (index: number, direction: -1 | 1) => setDraft(prev => {
        const next = [...prev];
        const target = index + direction;
        if (target < 0 || target >= next.length) return prev;
        [next[index], next[target]] = [next[target], next[index]];
        return next;
    });
    const setTranslation = (index: number, locale: 'el' | 'en', value: string) => setDraft(prev =>
        prev.map((review, i) => i === index ? { ...review, translations: { ...review.translations, [locale]: value } } : review));
    const save = async () => {
        try { await handleSaveReviewPresentation(draft); draftIdsRef.current = draft.map(review => String(review.id)).join(','); }
        catch { /* status message already shown */ }
    };
    return (
    <div className="animate-fade-in space-y-6">
        <div className="rounded-2xl border border-teal-200 bg-linear-to-r from-teal-50 to-emerald-50 p-4.5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-2xs">
            <div className="space-y-1">
                <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-teal-600"></span>
                    <h3 className="text-sm font-black text-teal-950 uppercase tracking-wider">Αξιολογήσεις & Φήμη Vinted</h3>
                </div>
                <p className="text-xs text-teal-800 leading-relaxed max-w-2xl">
                    Διαχείριση και αυτόματος συγχρονισμός των αξιολογήσεων από το επίσημο προφίλ <strong>aramcreations</strong> στο Vinted. Οι κριτικές προβάλλονται αυτόματα στη βιτρίνα του καταστήματος.
                </p>
            </div>

            <button
                type="button"
                onClick={handleSyncVintedReviews}
                disabled={isSyncingVintedReviews}
                className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs uppercase tracking-wider transition flex items-center gap-2 shadow-xs disabled:opacity-50 shrink-0"
            >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingVintedReviews ? 'animate-spin' : ''}`} />
                <span>{isSyncingVintedReviews ? 'Συγχρονισμός...' : 'Συγχρονισμός Vinted'}</span>
            </button>
        </div>

        {/* Progress or Status Feedback (Rule 2) */}
        {isSyncingVintedReviews && (
            <div className="p-4 bg-teal-50/80 border border-teal-200 rounded-2xl space-y-2 animate-fade-in">
                <div className="flex items-center justify-between text-xs font-bold text-teal-950">
                    <span>{vintedSyncStep}</span>
                    <span>{vintedSyncPercent}%</span>
                </div>
                <div className="w-full bg-teal-100 rounded-full h-2 overflow-hidden">
                    <div
                        className="bg-teal-600 h-full transition-all duration-300 rounded-full"
                        style={{ width: `${vintedSyncPercent}%` }}
                    />
                </div>
            </div>
        )}

        {vintedSyncError && (
            <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl text-xs space-y-1 animate-fade-in">
                <div className="font-bold flex items-center gap-2">
                    <X className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>Σφάλμα συγχρονισμού Vinted:</span>
                </div>
                <p className="font-mono text-[11px] text-rose-900 bg-white/70 p-2 rounded-lg border border-rose-200">
                    {vintedSyncError}
                </p>
            </div>
        )}

        {vintedSyncSuccess && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl text-xs font-bold flex items-center gap-2 shadow-xs animate-fade-in">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{vintedSyncSuccess}</span>
            </div>
        )}

        {/* Metrics Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-stone-200 rounded-2xl p-4 shadow-2xs">
                <span className="text-[10px] uppercase font-bold text-stone-400 block mb-1">Βαθμολογία</span>
                <div className="flex items-center gap-1.5">
                    <span className="text-2xl font-bold font-mono text-stone-900">{vintedReviewsData.stats.ratingScore ?? '—'}</span>
                    {vintedReviewsData.stats.ratingScore != null && <span className="text-sm text-stone-600">/5</span>}
                </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-2xl p-4 shadow-2xs">
                <span className="text-[10px] uppercase font-bold text-stone-400 block mb-1">Σύνολο στο Vinted</span>
                <span className="text-2xl font-bold font-mono text-stone-900">{vintedReviewsData.stats.feedbackCount ?? '—'}</span>
            </div>

            <div className="bg-white border border-stone-200 rounded-2xl p-4 shadow-2xs">
                <span className="text-[10px] uppercase font-bold text-stone-400 block mb-1">Ενεργά Προϊόντα</span>
                <span className="text-2xl font-bold font-mono text-stone-900">{vintedReviewsData.stats.itemCount ?? '—'}</span>
                <span className="text-[10px] text-stone-500 block">Κατάλογος Vinted</span>
            </div>

            <div className="bg-white border border-stone-200 rounded-2xl p-4 shadow-2xs">
                <span className="text-[10px] uppercase font-bold text-stone-400 block mb-1">Προφίλ Vinted</span>
                <a
                    href={`https://www.vinted.gr/member/${vintedReviewsData.stats.memberId || '231329281'}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-teal-700 hover:text-teal-900 flex items-center gap-1 mt-1 truncate"
                >
                    <span>@{vintedReviewsData.stats.login || 'aramcreations'}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
            </div>
        </div>

        {/* Reviews List: owner-chosen order + translations */}
        <section className="bg-white border border-stone-200 rounded-2xl p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3">
                <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-stone-900">
                        Σειρά & μεταφράσεις αξιολογήσεων ({draft.length})
                    </h4>
                    <p className="text-[11px] text-stone-500 max-w-xl">
                        Με τα βελάκια διαλέγεις με ποια σειρά φαίνονται στο site. Γράψε τη μετάφραση στα Ελληνικά και στα Αγγλικά· το πρωτότυπο κείμενο μένει πάντα διαθέσιμο στον επισκέπτη. Ο συγχρονισμός Vinted δεν σβήνει σειρά και μεταφράσεις.
                    </p>
                </div>
                <button type="button" onClick={save} disabled={isSavingReviewPresentation || draft.length === 0}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-stone-800 disabled:opacity-50">
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    {isSavingReviewPresentation ? 'Αποθήκευση…' : 'Αποθήκευση σειράς & μεταφράσεων'}
                </button>
            </div>
            {reviewPresentationStatus && <p role="status" className="text-xs font-semibold text-stone-700">{reviewPresentationStatus}</p>}
            <div className="space-y-3 max-h-[36rem] overflow-y-auto pr-1">
                {draft.length === 0 && <p className="text-sm text-stone-700">Δεν υπάρχουν αποθηκευμένες αξιολογήσεις.</p>}
                {draft.map((rev, idx) => (
                    <div key={rev.id || idx} className="p-3.5 rounded-xl border border-stone-100 bg-stone-50/60 text-xs space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-stone-400">{idx + 1}.</span>
                                <span className="font-bold text-stone-900">{rev.userLogin}</span>
                                <BadgeCheck className="w-3.5 h-3.5 text-teal-600" />
                                <span className="text-[10px] text-stone-400">{rev.formattedDate}</span>
                                <span className="flex text-amber-500" aria-label={`Βαθμολογία ${rev.rating ?? '—'} από 5`}>
                                    {Array.from({ length: Number.isInteger(rev.rating) && rev.rating != null && rev.rating >= 1 && rev.rating <= 5 ? rev.rating : 0 }, (_, i) => (
                                        <Star key={i} className="w-3 h-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                                    ))}
                                </span>
                            </div>
                            <div className="flex gap-1.5">
                                <button type="button" onClick={() => move(idx, -1)} disabled={idx === 0}
                                    aria-label={`Μετακίνηση αξιολόγησης ${rev.userLogin} προς τα πάνω`}
                                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 transition hover:bg-stone-100 disabled:opacity-35">
                                    <ArrowUp className="w-4 h-4" aria-hidden="true" />
                                </button>
                                <button type="button" onClick={() => move(idx, 1)} disabled={idx === draft.length - 1}
                                    aria-label={`Μετακίνηση αξιολόγησης ${rev.userLogin} προς τα κάτω`}
                                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 transition hover:bg-stone-100 disabled:opacity-35">
                                    <ArrowDown className="w-4 h-4" aria-hidden="true" />
                                </button>
                            </div>
                        </div>
                        <p className="text-stone-700"><span className="font-bold text-stone-500">Πρωτότυπο:</span> “{rev.feedback}”</p>
                        <div className="grid gap-2 sm:grid-cols-2">
                            <label className="block">
                                <span className="mb-1 block font-bold text-stone-500">Κείμενο στα Ελληνικά</span>
                                <textarea value={rev.translations?.el || ''} onChange={event => setTranslation(idx, 'el', event.target.value)}
                                    rows={2} placeholder="Μετάφραση στα Ελληνικά (αν το πρωτότυπο είναι σε άλλη γλώσσα)"
                                    className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs leading-relaxed outline-none focus:border-stone-400" />
                            </label>
                            <label className="block">
                                <span className="mb-1 block font-bold text-stone-500">Text in English</span>
                                <textarea value={rev.translations?.en || ''} onChange={event => setTranslation(idx, 'en', event.target.value)}
                                    rows={2} placeholder="English translation (if the original is in another language)"
                                    className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs leading-relaxed outline-none focus:border-stone-400" />
                            </label>
                        </div>
                    </div>
                ))}
            </div>
        </section>
    </div>
    );
}
