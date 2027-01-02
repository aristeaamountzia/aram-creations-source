import { getVintedReviews, fetchLiveVintedReviews, persistVintedReviewsToFirestore } from '../../server/vinted-reviews';
import { requireAdmin } from '../../server/admin-database';

export default async function handler(request: Request): Promise<Response> {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Private-Network': 'true',
    'Cache-Control': 'no-store'
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }
  if (!['GET', 'POST'].includes(request.method)) return Response.json({ error: 'Method not allowed' }, { status: 405, headers });

  try {
    const url = new URL(request.url);
    const isSync = request.method === 'POST';
    const memberId = url.searchParams.get('member_id') || undefined;
    const forceRefresh = ['1', 'true'].includes(url.searchParams.get('refresh') || '');
    // On the owner's computer (ARAM_LOCAL_VINTED) there is no Firebase
    // service account to verify the admin token or persist results; the
    // signed-in Back Office saves what this fetch returns. Netlify never
    // sets this flag, so production keeps requiring an admin.
    const localMode = process.env.ARAM_LOCAL_VINTED === 'true';
    if (!localMode && (request.method === 'POST' || forceRefresh)) {
      if (!request.headers.get('authorization')?.match(/^Bearer\s+\S+$/i)) {
        return Response.json({ ok: false, error: 'Απαιτείται σύνδεση διαχειριστή.' }, { status: 401, headers });
      }
      await requireAdmin(request);
    }

    if (isSync) {
      const live = await fetchLiveVintedReviews(memberId);
      const reviews = localMode ? live.reviews : await persistVintedReviewsToFirestore(live.stats, live.reviews);
      return Response.json({
        ok: true,
        stats: live.stats,
        reviews,
        source: 'live',
        cachedAt: new Date().toISOString()
      }, { headers });
    }

    const payload = await getVintedReviews({ forceRefresh, memberId });
    // Public reads are cacheable for a few minutes so each Shop visit does not
    // invoke the function and re-read the Firestore reviews document. Admin
    // sync/refresh (POST or refresh=1) stays no-store above.
    return Response.json(payload, {
      headers: forceRefresh ? headers : {
        ...headers,
        'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600',
        'Netlify-CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
      },
    });
  } catch (error: any) {
    if (error.message === 'ADMIN_REQUIRED') return Response.json({ ok: false, error: 'Δεν επιτρέπεται η πρόσβαση.' }, { status: 403, headers });
    return Response.json({
      ok: false,
      error: error.message || 'Αποτυχία φόρτωσης αξιολογήσεων Vinted',
      code: 'VINTED_REVIEWS_ERROR'
    }, { status: 502, headers });
  }
}
