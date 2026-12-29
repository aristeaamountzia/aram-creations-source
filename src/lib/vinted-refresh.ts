import { isVintedHost } from './vinted-url';
import { moneyFromCents, moneyToCents } from './money';
import { verifiedVintedSellerPrice, vintedSellerPricing } from './vinted-pricing';
export function vintedRefreshPatch(current: any, row: any) {
  const patch: Record<string, any> = {};
  const notes: string[] = [];
  const sellerPrice = verifiedVintedSellerPrice(row);
  if (sellerPrice === null) notes.push('Δεν βρέθηκε επιβεβαιωμένη τιμή πωλητή σε ευρώ· η τιμή μένει ίδια.');
  else if (current.vintedPricing?.manuallyEdited === true || current.vintedPricing?.mode === 'manual') {
    notes.push('Η χειροκίνητη τιμή Shop διατηρήθηκε.');
  } else addSellerPrice(sellerPrice, 'vinted', patch);
  for (const [target, value] of Object.entries({ vintedFavorites: row.vintedFavorites, vintedViews: row.vintedViews })) {
    // Vinted does not show view counts to visitors; its public payload can
    // report 0 for a listing that has views. Never erase a known count with 0.
    if (target === 'vintedViews' && Number(value) === 0 && Number(current.vintedViews) > 0) {
      notes.push('Το Vinted δεν έδειξε προβολές αυτή τη φορά· ο προηγούμενος αριθμός διατηρείται.');
    }
    else if (value !== null && value !== undefined && value !== '' && Number.isInteger(Number(value)) && Number(value) >= 0) patch[target] = Number(value);
    else notes.push(target === 'vintedFavorites' ? 'Τα αγαπημένα Vinted δεν ήταν διαθέσιμα· ο προηγούμενος αριθμός διατηρείται.' : 'Οι προβολές Vinted δεν ήταν διαθέσιμες· ο προηγούμενος αριθμός διατηρείται.');
  }
  // Images are opt-in during refresh. Keep the existing curated gallery and append
  // only photos newly found on Vinted; a later Vinted photo must never erase a
  // locally uploaded one.
  const remoteMedia = Array.isArray(row.mediaList) ? row.mediaList
    .filter((media: any) => media?.url && media.type !== 'video')
    .map((media: any) => ({ url: String(media.url), type: 'image', showInShop: true })) : [];
  if (remoteMedia.length) {
    const currentMedia = Array.isArray(current.mediaList) && current.mediaList.length
      ? current.mediaList.filter((media: any) => media?.url)
      : current.imageUrl ? [{ url: String(current.imageUrl), type: current.fileType || 'image', showInShop: true }] : [];
    const knownUrls = new Set(currentMedia.map((media: any) => String(media.url)));
    const newlyFoundMedia = remoteMedia.filter(media => !knownUrls.has(media.url));
    if (newlyFoundMedia.length) {
      patch.mediaList = [...currentMedia, ...newlyFoundMedia];
      patch.imageUrl = current.imageUrl || patch.mediaList[0]?.url;
      patch.fileType = current.fileType || 'image';
      (patch as any).__vintedNewMediaUrls = newlyFoundMedia.map(media => media.url);
    }
  }
  const reserved = Object.values(current.checkoutReservations || {}).some(q => Number(q) > 0);
  if (reserved) notes.push('Υπάρχει δέσμευση παραγγελίας· η κατάσταση και το απόθεμα προστατεύονται.');
  else if (row.availabilityKnown === true && ['hidden', 'closed', 'unavailable'].includes(row.availability) && row.isSold !== true) {
    notes.push('Η αγγελία Vinted δεν είναι δημόσια ενεργή. Η κατάσταση και το απόθεμα του ARAM παραμένουν ίδια.');
  } else if (row.availabilityKnown === true && (row.isSold === true || row.isReserved === true || row.availability === 'available')) {
    if (row.isSold === true) { patch.status = 'Πουλήθηκε'; patch.stock = 0; }
    else if (row.isReserved === true) patch.status = 'Κρατημένο';
    else if (row.availability === 'available' && current.status === 'Κρατημένο' && current.lastVintedAvailability === 'reserved') patch.status = 'Διαθέσιμο';
    else if (row.availability === 'available' && current.status !== 'Διαθέσιμο') notes.push('Το Vinted είναι διαθέσιμο· η τοπική κατάσταση δεν επαναφέρεται χωρίς έλεγχο.');
    patch.lastVintedAvailability = row.isSold ? 'sold' : row.isReserved ? 'reserved' : row.availability;
  } else notes.push('Δεν επιβεβαιώθηκε διαθεσιμότητα· κατάσταση και απόθεμα μένουν ίδια.');
  for (const key of Object.keys(patch)) if (JSON.stringify(current[key]) === JSON.stringify(patch[key])) delete patch[key];
  if (!('status' in patch) && !('stock' in patch)) delete patch.lastVintedAvailability;
  return { patch, notes };
}

function addSellerPrice(price: number, verifiedBy: 'vinted' | 'seller', patch: Record<string, any>) {
  patch.price = price;
  patch.vintedBasePrice = price;
  patch.vintedPricing = vintedSellerPricing(price, verifiedBy);
}

export function refreshBaseline(item: any) {
  const stable = (value: any): any => Array.isArray(value) ? value.map(stable) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
  return JSON.stringify(stable([item.price ?? null, item.status ?? null, item.stock ?? null, item.checkoutReservations ?? {}, item.lastVintedRefreshAt ?? null, item.sourceUrl ?? null, item.vintedUrl ?? null, item.purchaseLinks ?? null, item.productLinks ?? null, item.postedPlatforms ?? null, item.vintedPricing ?? null, item.vintedBasePrice ?? null, item.vintedFavorites ?? null, item.vintedViews ?? null, item.lastVintedAvailability ?? null, item.mediaList ?? null, item.imageUrl ?? null]));
}

export type RefreshChoice = { price: boolean; availability: boolean; favorites: boolean; views: boolean; images: boolean; priceValue: string; statusValue: string; stockValue: string };
export function chooseRefreshPatch(item: any, proposed: any, choices: RefreshChoice) {
  const patch: Record<string, any> = {};
  if (choices.price) {
    const priceCents = moneyToCents(choices.priceValue);
    if (!choices.priceValue.trim() || !Number.isSafeInteger(priceCents) || priceCents <= 0 || priceCents > 10_000_000) throw new Error('Συμπλήρωσε θετική τιμή έως 100.000 €.');
    patch.price = moneyFromCents(priceCents);
    if (proposed.vintedBasePrice !== undefined) patch.vintedBasePrice = proposed.vintedBasePrice;
    patch.vintedPricing = patch.price === (proposed.price ?? proposed.vintedBasePrice) ? proposed.vintedPricing || item.vintedPricing || { sitePrice: patch.price } : { ...(proposed.vintedPricing || item.vintedPricing || {}), sitePrice: patch.price, mode: 'manual' };
  }
  if (choices.availability) {
    if (Object.values(item.checkoutReservations || {}).some(q => Number(q) > 0)) throw new Error('Η καταχώρηση έχει ενεργή παραγγελία.');
    const stock = Number(choices.stockValue);
    if (!choices.statusValue || !/^\d+$/.test(choices.stockValue) || !Number.isSafeInteger(stock)) throw new Error('Έλεγξε την κατάσταση και τον αριθμό τεμαχίων.');
    patch.status = choices.statusValue; patch.stock = ['Πουλήθηκε','Μη διαθέσιμο','Δωρίστηκε'].includes(patch.status) ? 0 : stock;
    if (proposed.lastVintedAvailability) patch.lastVintedAvailability = proposed.lastVintedAvailability;
  }
  for (const [enabled, key] of [[choices.favorites, 'vintedFavorites'], [choices.views, 'vintedViews']] as const) if (enabled && proposed[key] !== undefined) patch[key] = proposed[key];
  if (choices.images && Array.isArray(proposed.mediaList)) {
    patch.mediaList = proposed.mediaList;
    patch.imageUrl = proposed.imageUrl || proposed.mediaList[0]?.url || item.imageUrl;
    patch.fileType = proposed.fileType || 'image';
  }
  // Preview-only metadata must never be written to Firestore.
  delete proposed.__vintedNewMediaUrls;
  for (const key of Object.keys(patch)) if (JSON.stringify(item[key]) === JSON.stringify(patch[key])) delete patch[key];
  return patch;
}

export function vintedSourceUrl(item: any) {
  const links = [...(Array.isArray(item?.purchaseLinks) ? item.purchaseLinks : []), ...(Array.isArray(item?.productLinks) ? item.productLinks : []), ...(Array.isArray(item?.postedPlatforms) ? item.postedPlatforms : [])];
  const candidates = [item?.vintedUrl, item?.sourceUrl, ...links.map(link => link?.url)];
  for (const raw of candidates) { try { const url = new URL(String(raw || '').trim()); if (url.protocol === 'https:' && !url.username && !url.password && !url.port && isVintedHost(url.hostname) && /^\/items\/\d+(?:-|\/|$)/.test(url.pathname)) return url.href; } catch {} }
  return '';
}

/** Pause before retrying a rate-limited Vinted check: honour Retry-After, else back off. */
export function vintedRetryDelayMs(attempt: number, retryAfterSeconds?: unknown): number {
  const retryAfter = Number(retryAfterSeconds);
  if (Number.isFinite(retryAfter) && retryAfter > 0) return Math.min(Math.max(retryAfter, 15), 300) * 1000;
  return [30_000, 60_000, 120_000][Math.min(Math.max(attempt, 0), 2)];
}
export const VINTED_REFRESH_DELAY_MS = 3500;
export const VINTED_REFRESH_MAX_RETRIES = 3;
