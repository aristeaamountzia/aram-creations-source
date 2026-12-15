import type { PublicLocale } from './public-locale';

/** Preserve the catalog history entry so closing a detail returns to its position. */
export function openProductHistory(history: Pick<History, 'state' | 'pushState' | 'replaceState'>, locale: PublicLocale, id: string) {
  const path = `${locale === 'en' ? '/en' : ''}/product/${encodeURIComponent(id)}`;
  const state = { ...(history.state || {}), aramProductModal: id };
  if (history.state?.aramProductModal) history.replaceState(state, '', path);
  else history.pushState(state, '', path);
}

export function closeProductHistory(history: Pick<History, 'state' | 'back'>) {
  if (history.state?.aramProductModal) history.back();
}
