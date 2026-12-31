import React, { useState, useEffect, useRef } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { DISMISS_BAG_NOTIFICATIONS, type NotificationPayload } from '../lib/sound-notifications';
import { usePublicLanguage } from '../lib/use-public-language';

const MAX_QUEUED = 4;

/**
 * One toast is visible at a time; the rest wait in a short queue.
 * Errors move ahead of queued non-errors (but never interrupt the visible
 * toast), identical queued messages are coalesced, and the queue is capped so
 * a burst of events cannot stack notifications over the page.
 */
export function enqueueNotification(queue: NotificationPayload[], item: NotificationPayload): NotificationPayload[] {
  if (queue.some(entry => entry.id === item.id)) return queue;
  if (queue.some(entry => entry.title === item.title && entry.message === item.message)) return queue;
  const next = [...queue];
  if (item.type === 'error' && next.length > 1) {
    const firstQueuedNonError = next.findIndex((entry, index) => index > 0 && entry.type !== 'error');
    if (firstQueuedNonError > 0) next.splice(firstQueuedNonError, 0, item);
    else next.push(item);
  } else {
    next.push(item);
  }
  while (next.length > MAX_QUEUED) {
    const drop = next.findIndex((entry, index) => index > 0 && entry.type !== 'error');
    next.splice(drop > 0 ? drop : 1, 1);
  }
  return next;
}

export const GlobalNotificationToast: React.FC<{ suppressBag?: boolean }> = ({ suppressBag = false }) => {
  const { t } = usePublicLanguage();
  const [queue, setQueue] = useState<NotificationPayload[]>([]);
  const suppressBagRef = useRef(suppressBag);
  suppressBagRef.current = suppressBag;

  useEffect(() => {
    const handleNotification = (e: Event) => {
      const item = (e as CustomEvent<NotificationPayload>).detail;
      if (!item) return;
      if (suppressBagRef.current && item.scope === 'bag') return;
      setQueue(prev => enqueueNotification(prev, item));
    };
    const dismissBag = () => setQueue(prev => prev.filter(item => item.scope !== 'bag'));
    window.addEventListener('aram-notification', handleNotification);
    window.addEventListener(DISMISS_BAG_NOTIFICATIONS, dismissBag);
    return () => {
      window.removeEventListener('aram-notification', handleNotification);
      window.removeEventListener(DISMISS_BAG_NOTIFICATIONS, dismissBag);
    };
  }, []);

  useEffect(() => {
    if (suppressBag) setQueue(prev => prev.filter(item => item.scope !== 'bag'));
  }, [suppressBag]);

  const visible = queue[0];
  const visibleId = visible?.id;
  const visibleDuration = visible?.duration;
  useEffect(() => {
    if (!visibleId) return;
    const timer = setTimeout(() => {
      setQueue(prev => prev.filter(item => item.id !== visibleId));
    }, visibleDuration || 4500);
    return () => clearTimeout(timer);
  }, [visibleId, visibleDuration]);

  if (!visible) return null;
  const isSuccess = visible.type === 'success';
  const isError = visible.type === 'error';

  return (
    <div
      aria-live="polite"
      className="global-toast-region fixed top-20 right-5 z-[99999] flex flex-col gap-3 w-[calc(100vw-2.5rem)] max-w-sm pointer-events-none"
      data-toast-queue={queue.length}
    >
      <div
        key={visible.id}
        role={isError ? 'alert' : 'status'}
        data-toast-type={visible.type}
        className="global-toast pointer-events-auto transform transition-all duration-300 ease-out animate-slide-in-down rounded-2xl bg-white border border-stone-200/90 shadow-2xl p-4 flex items-start gap-3 relative overflow-hidden"
        style={{
          boxShadow: '0 20px 40px -15px rgba(0, 0, 0, 0.15), 0 0 0 1px rgba(0,0,0,0.05)'
        }}
      >
        <div
          aria-hidden="true"
          className={`absolute top-0 left-0 bottom-0 w-1.5 ${
            isSuccess ? 'bg-emerald-500' : isError ? 'bg-rose-500' : 'bg-stone-900'
          }`}
        />

        <div className="shrink-0 mt-0.5" aria-hidden="true">
          {isSuccess && (
            <div className="w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600 border border-emerald-100">
              <CheckCircle2 className="w-4 h-4 stroke-[2.2]" />
            </div>
          )}
          {isError && (
            <div className="w-8 h-8 rounded-full bg-rose-50 flex items-center justify-center text-rose-600 border border-rose-100">
              <AlertCircle className="w-4 h-4 stroke-[2.2]" />
            </div>
          )}
          {!isSuccess && !isError && (
            <div className="w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center text-stone-700 border border-stone-200">
              <Info className="w-4 h-4 stroke-[2.2]" />
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 pr-2">
          <h4 className="global-toast-title text-sm font-bold text-stone-900 mb-0.5">
            {visible.title}
          </h4>
          <p className="global-toast-message text-xs text-stone-600 leading-relaxed break-words font-medium">
            {visible.message}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setQueue(prev => prev.filter(item => item.id !== visible.id))}
          className="global-toast-close inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition"
          aria-label={t('Κλείσιμο ειδοποίησης', 'Dismiss notification')}
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
