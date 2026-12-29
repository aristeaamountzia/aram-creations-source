// Vinted refuses requests from the Netlify server (HTTP 403, anti-bot), so
// Back Office Vinted actions run through the local ARAM server on the
// owner's computer, where requests leave from her home connection.
export const LOCAL_VINTED_BASE = 'http://127.0.0.1:3000';

export const LOCAL_VINTED_START_MESSAGE =
  'Ο τοπικός server ARAM δεν τρέχει. Ξεκίνα τον στον υπολογιστή σου με διπλό κλικ στο αρχείο start-aram-local.bat (ή με την εντολή npm run dev στον φάκελο του project), άφησε το παράθυρο ανοιχτό και δοκίμασε ξανά.';

export function isHostedAdminLocation(location: Pick<Location, 'protocol' | 'hostname'>): boolean {
  return location.protocol !== 'file:' && !/^(127\.0\.0\.1|localhost)$/i.test(location.hostname);
}

export function vintedImagePreviewUrl(url: string, location: Pick<Location, 'protocol' | 'hostname'>): string {
  if (!/^https:\/\/images\d*\.vinted\.net\//i.test(url)) return url;
  const base = location.protocol === 'file:' || isHostedAdminLocation(location) ? LOCAL_VINTED_BASE : '';
  return `${base}/api/image-proxy?url=${encodeURIComponent(url)}`;
}

let localServerConfirmedAt = 0;

export async function assertLocalVintedServer(fetchImpl: typeof fetch = fetch): Promise<string> {
  if (Date.now() - localServerConfirmedAt < 30_000) return LOCAL_VINTED_BASE;
  try {
    const response = await fetchImpl(`${LOCAL_VINTED_BASE}/api/health`, {
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) throw new Error(`health ${response.status}`);
  } catch {
    throw new Error(LOCAL_VINTED_START_MESSAGE);
  }
  localServerConfirmedAt = Date.now();
  return LOCAL_VINTED_BASE;
}

/**
 * Base URL for Vinted API calls from Back Office. On the hosted site this
 * is the local server on the owner's computer; when Back Office itself
 * runs locally, same-origin already is that server.
 */
export async function resolveVintedApiBase(
  location: Pick<Location, 'protocol' | 'hostname'> = window.location,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  if (!isHostedAdminLocation(location)) {
    return location.protocol === 'file:' ? LOCAL_VINTED_BASE : '';
  }
  return assertLocalVintedServer(fetchImpl);
}
