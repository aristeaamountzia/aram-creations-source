import { usePublicLanguage } from "../../lib/use-public-language";
import React, { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { shopProductDialogPath, type PublicLocale } from '../../lib/public-locale';

interface DetailViewProps {
  title: string;
  onClose: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  previousLabel?: string;
  nextLabel?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  headerAction?: React.ReactNode;
  className?: string;
}

export function DetailView({
  title,
  onClose,
  onPrevious,
  onNext,
  previousLabel,
  nextLabel,
  children,
  footer,
  headerAction,
  className = ''
}: DetailViewProps) {
  const { t } = usePublicLanguage();
  const dialogRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const navigate = (action: () => void) => {
    action();
    bodyRef.current?.scrollTo({ top: 0, behavior: 'instant' });
    dialogRef.current?.querySelector<HTMLElement>('[data-detail-close]')?.focus({ preventScroll: true });
  };

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    const frame = window.requestAnimationFrame(() => {
      const initialFocus = dialogRef.current?.querySelector<HTMLElement>('[data-detail-close]')
        || dialogRef.current?.querySelector<HTMLElement>('button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])');
      (initialFocus || dialogRef.current)?.focus({ preventScroll: true });
    });
    document.body.style.overflow = 'hidden';

    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      const modalDialogs = [...document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]')];
      if (modalDialogs[modalDialogs.length - 1] !== dialog) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        onClose();
        return;
      }
      if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight')
        && !(event.target as HTMLElement | null)?.closest('input, textarea, select, video, .media-gallery, [contenteditable="true"]')) {
        const action = event.key === 'ArrowLeft' ? onPrevious : onNext;
        if (action) {
          event.preventDefault();
          event.stopImmediatePropagation();
          navigate(action);
        }
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = [...dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
      )].filter(element => !element.hidden && element.getAttribute('aria-hidden') !== 'true' && element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        dialog.focus();
      } else if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose, onNext, onPrevious]);

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      className="detail-view fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-black/80 p-2 backdrop-blur-sm sm:p-4"
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={`detail-view-panel relative my-auto flex w-full max-w-4xl flex-col overflow-hidden border bg-white text-stone-900 ${className}`} onClick={event => event.stopPropagation()}>
        <button data-detail-close type="button" onClick={onClose} aria-label={t("Κλείσιμο παραθύρου", "Close dialog")} title={t("Κλείσιμο (Esc)", "Close (Esc)")}
          className="absolute top-3 right-3 z-40 flex h-11 w-11 items-center justify-center rounded-full border border-stone-300 bg-white text-stone-600 shadow-sm transition hover:bg-stone-100 hover:text-stone-900">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        {headerAction}
        <div ref={bodyRef} className="detail-view-body">{children}</div>
        {(onPrevious || onNext) && (
          <nav className="detail-view-navigation" aria-label={t('Περιήγηση στον κατάλογο', 'Browse the catalog')}>
            {onPrevious && (
              <button type="button" className="detail-view-nav" onClick={() => navigate(onPrevious)}>
                <ChevronLeft aria-hidden="true" />
                {previousLabel ?? t('Προηγούμενο', 'Previous')}
              </button>
            )}
            {onNext && (
              <button type="button" className="detail-view-nav detail-view-nav--next" onClick={() => navigate(onNext)}>
                {nextLabel ?? t('Επόμενο', 'Next')}
                <ChevronRight aria-hidden="true" />
              </button>
            )}
          </nav>
        )}
        {footer}
      </div>
    </div>
  );
}

/** Shop-only language control stays inside the modal focus trap. */
export function ProductLanguageLink({ locale, productId }: { locale: PublicLocale; productId: string }) {
  const alternate = locale === 'el' ? 'en' : 'el';
  return <a href={shopProductDialogPath(alternate, productId)} hrefLang={alternate} lang={alternate}
    aria-label={locale === 'el' ? 'Προβολή προϊόντος στα αγγλικά' : 'View this product in Greek'}
    className="absolute top-3 right-16 z-40 flex h-11 min-w-11 items-center justify-center rounded-full border border-stone-300 bg-white px-2 text-sm font-semibold text-stone-900 shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
    {alternate === 'en' ? 'EN' : 'ΕΛ'}
  </a>;
}
