import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { resolveVintedApiBase } from '../../lib/vinted-local-server';
import { auth } from '../../firebase-auth';
import { db } from '../../firebase';
import { vintedReviewSummary } from '../../lib/vinted-ratings';
import { mergeVintedReviewPresentation, sortVintedReviews } from '../../lib/vinted-review-copy';
import { notifyOperationError, notifyOperationSuccess } from '../../lib/sound-notifications';
import type { VintedReview, VintedReviewsStats } from '../../types/vinted-reviews';

export interface VintedReviewsData {
    stats: Partial<Pick<VintedReviewsStats, 'memberId' | 'login' | 'feedbackCount' | 'positiveFeedbackCount' | 'ratingScore' | 'itemCount' | 'lastUpdated'>>;
    reviews: VintedReview[];
}

/** Keep this subscription mounted with Back Office, independently of its settings tab. */
export function useVintedReviews() {
    const [vintedReviewsData, setVintedReviewsData] = useState<VintedReviewsData>({
        stats: {
            memberId: '231329281',
            login: 'aramcreations'
        },
        reviews: []
    });
    const [isSyncingVintedReviews, setIsSyncingVintedReviews] = useState(false);
    const [vintedSyncStep, setVintedSyncStep] = useState('');
    const [vintedSyncPercent, setVintedSyncPercent] = useState(0);
    const [vintedSyncError, setVintedSyncError] = useState<string | null>(null);
    const [vintedSyncSuccess, setVintedSyncSuccess] = useState<string | null>(null);
    const [isSavingReviewPresentation, setIsSavingReviewPresentation] = useState(false);
    const [reviewPresentationStatus, setReviewPresentationStatus] = useState<string | null>(null);

    useEffect(() => {
        const unsubscribe = onSnapshot(doc(db, 'settings', 'vinted_reviews'), (snapshot) => {
            if (snapshot.exists()) {
                const data = snapshot.data();
                setVintedReviewsData(prev => ({
                    stats: data.stats || prev.stats,
                    reviews: Array.isArray(data.reviews) ? sortVintedReviews(data.reviews) : prev.reviews
                }));
            }
        }, () => {});
        return () => unsubscribe();
    }, []);

    const handleSyncVintedReviews = async () => {
        setIsSyncingVintedReviews(true);
        setVintedSyncError(null);
        setVintedSyncSuccess(null);
        setVintedSyncPercent(15);
        setVintedSyncStep('1/3: Σύνδεση με Vinted (@aramcreations)...');

        try {
            setVintedSyncPercent(45);
            setVintedSyncStep('2/3: Ανάκτηση κριτικών και βαθμολογιών...');

            if (!auth.currentUser) throw new Error('Συνδέσου ξανά στο Back Office.');
            const vintedApiBase = await resolveVintedApiBase();
            const response = await fetch(`${vintedApiBase}/api/vinted-reviews/sync`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser.getIdToken()}` },
                body: JSON.stringify({ memberId: '231329281' })
            });

            const payload = await response.json().catch(() => null);

            if (!response.ok || !payload?.ok) {
                throw new Error(payload?.error || `Σφάλμα απόκρισης server (${response.status})`);
            }

            setVintedSyncPercent(85);
            setVintedSyncStep('3/3: Ενημέρωση και αποθήκευση στο Firestore...');

            // The local server only fetches from Vinted; saving happens here
            // with the signed-in admin account.
            const mergedReviews = mergeVintedReviewPresentation(vintedReviewsData.reviews, payload.reviews);
            await setDoc(doc(db, 'settings', 'vinted_reviews'), {
                stats: payload.stats,
                reviews: mergedReviews,
                updatedAt: new Date().toISOString()
            }, { merge: true });
            await setDoc(doc(db, 'settings', 'shop'), {
                vintedReviewsSummary: vintedReviewSummary(payload.stats)
            }, { merge: true });
            setVintedReviewsData({
                stats: payload.stats,
                reviews: mergedReviews
            });

            setVintedSyncPercent(100);
            setVintedSyncStep('Ολοκληρώθηκε επιτυχώς!');
            const message = `Συγχρονίστηκαν ${mergedReviews.length} αξιολογήσεις. Η σειρά και οι μεταφράσεις σου διατηρήθηκαν.`;
            setVintedSyncSuccess(message);
            notifyOperationSuccess('Συγχρονισμός Vinted', message);
        } catch (err) {
            setVintedSyncError(err.message || 'Αποτυχία συγχρονισμού αξιολογήσεων Vinted');
            notifyOperationError('Σφάλμα Συγχρονισμού Vinted', err.message || 'Αποτυχία συγχρονισμού αξιολογήσεων Vinted');
        } finally {
            setIsSyncingVintedReviews(false);
        }
    };

    /** Persist owner-chosen order + EL/EN translations (original text untouched). */
    const handleSaveReviewPresentation = async (reviews: VintedReview[]) => {
        setIsSavingReviewPresentation(true);
        setReviewPresentationStatus(null);
        try {
            if (!auth.currentUser) throw new Error('Συνδέσου ξανά στο Back Office.');
            const ordered = reviews.map((review, index) => ({ ...review, displayOrder: index }));
            await setDoc(doc(db, 'settings', 'vinted_reviews'), {
                reviews: ordered,
                updatedAt: new Date().toISOString()
            }, { merge: true });
            setVintedReviewsData(prev => ({ ...prev, reviews: ordered }));
            setReviewPresentationStatus('Αποθηκεύτηκαν η σειρά και οι μεταφράσεις των αξιολογήσεων.');
            notifyOperationSuccess('Αξιολογήσεις', 'Η σειρά και οι μεταφράσεις αποθηκεύτηκαν.');
        } catch (err) {
            setReviewPresentationStatus(err.message || 'Δεν αποθηκεύτηκαν η σειρά και οι μεταφράσεις.');
            notifyOperationError('Αξιολογήσεις', err.message || 'Δεν αποθηκεύτηκαν η σειρά και οι μεταφράσεις.');
            throw err;
        } finally {
            setIsSavingReviewPresentation(false);
        }
    };

    return { vintedReviewsData, isSavingReviewPresentation, reviewPresentationStatus, handleSaveReviewPresentation, isSyncingVintedReviews, vintedSyncStep, vintedSyncPercent, vintedSyncError, vintedSyncSuccess, handleSyncVintedReviews };
}
export type VintedReviewsController = ReturnType<typeof useVintedReviews>;
