let favoritesQueue = Promise.resolve();
let pauseViewsUntil = 0;
const viewPauseKey = 'aram_shop_views_paused_until';
export function trackShopMetric(itemId: string, action: 'view' | 'favorite', liked?: boolean) {
  const send = async () => {
    if (action === 'view') {
      const storedPause = Number(localStorage.getItem(viewPauseKey)) || 0;
      if (Date.now() < Math.max(pauseViewsUntil, storedPause)) return;
    }
    let visitorId = localStorage.getItem('aram_shop_visitor');
    if (!visitorId) { visitorId = crypto.randomUUID(); localStorage.setItem('aram_shop_visitor', visitorId); }
    const response = await fetch('/api/shop-metrics', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemId, visitorId, action, ...(liked !== undefined ? { liked } : {}) }), signal: AbortSignal.timeout(15_000) });
    if (response.status === 429) {
      const seconds = Number(response.headers.get('Retry-After')) || 60;
      pauseViewsUntil = Date.now() + Math.min(3600, Math.max(1, seconds)) * 1000;
      try { localStorage.setItem(viewPauseKey, String(pauseViewsUntil)); } catch {}
      if (action === 'view') return;
    }
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || `HTTP ${response.status}`);
  };
  if (action === 'favorite') { favoritesQueue = favoritesQueue.then(send, send); return favoritesQueue; }
  return send();
}
