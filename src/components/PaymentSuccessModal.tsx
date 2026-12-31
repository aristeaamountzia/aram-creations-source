import { usePublicLanguage } from "../lib/use-public-language";
import { formatEuro } from '../lib/money';
import { ARAM_BRAND_NAME } from '../lib/public-copy';
import { useDialogKeyboard } from '../lib/use-dialog-keyboard';
import React, { useState } from 'react';
import { CheckCircle2, ShieldCheck, Package, Copy, Check } from 'lucide-react';

export interface ConfirmationItem { name: string; price?: number }
export interface ConfirmationDelivery { method: string; lockerName?: string; lockerAddress?: string }

/**
 * Reads the delivery snapshot saved with the checkout request before the
 * shopper left for Stripe. Returns null unless it belongs to this order, so a
 * stale snapshot from another checkout is never shown as this order's delivery.
 */
export function checkoutDeliveryFromSavedRequest(saved: string | null, orderId: string | null): ConfirmationDelivery | null {
  if (!saved || !orderId) return null;
  try {
    const request = JSON.parse(saved);
    if (request?.requestId !== orderId) return null;
    const delivery = request.delivery;
    if (!delivery || typeof delivery.method !== 'string' || !delivery.method.trim()) return null;
    const text = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim().slice(0, 250) : undefined;
    return { method: delivery.method.trim().slice(0, 80), lockerName: text(delivery.lockerName), lockerAddress: text(delivery.lockerAddress) };
  } catch {
    return null;
  }
}

interface PaymentSuccessModalProps {
  orderNumber: string;
  total?: number;
  items?: ConfirmationItem[];
  delivery?: ConfirmationDelivery | null;
  onClose: () => void;
}

export const PaymentSuccessModal: React.FC<PaymentSuccessModalProps> = ({
  orderNumber,
  total,
  items,
  delivery,
  onClose
}) => {
  const { locale, t } = usePublicLanguage();
  const dialog = useDialogKeyboard(true, onClose);
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    try {
      navigator.clipboard.writeText(orderNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  return (
    <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="payment-title" tabIndex={-1} className="studio-overlay fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="studio-dialog payment-confirmation bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-stone-200 text-center space-y-6" data-confirmation="stripe">
        <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto border border-emerald-200 shadow-xs">
          <CheckCircle2 className="w-8 h-8" />
        </div>

        <div className="space-y-1.5">
          <h3 id="payment-title" className="studio-dialog-title">{t("Η πληρωμή ολοκληρώθηκε!", "Payment complete!")}</h3>
          <p className="text-xs uppercase tracking-widest text-stone-500 font-bold">{t("Επιβεβαιωμένη συναλλαγή μέσω Stripe", "Payment confirmed by Stripe")}</p>
        </div>

        <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200 space-y-2">
          <div className="flex justify-between items-center text-xs text-stone-600">
            <span>{t("Αριθμός παραγγελίας:", "Order number:")}</span>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-stone-900 font-mono">#{orderNumber}</span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md hover:bg-stone-200 text-stone-600 transition"
                aria-label={t("Αντιγραφή κωδικού", "Copy order number")}
                title={t("Αντιγραφή κωδικού", "Copy order number")}
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
          {typeof total === 'number' && (
            <div className="flex justify-between items-center text-xs text-stone-600 pt-2 border-t border-stone-200">
              <span>{t("Σύνολο πληρωμής:", "Payment total:")}</span>
              <span className="payment-confirmation-total font-bold text-stone-900 text-sm">{formatEuro(total, locale)}</span>
            </div>
          )}
        </div>

        {items && items.length > 0 && (
          <div className="payment-confirmation-items text-left">
            <h4 className="text-xs font-bold text-stone-900">{t("Προϊόντα", "Items")}</h4>
            <ul className="mt-1.5 space-y-1 text-xs text-stone-700">
              {items.map((item, index) => (
                <li key={index} className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 [overflow-wrap:anywhere]">{item.name}</span>
                  {typeof item.price === 'number' && <span className="shrink-0 font-semibold text-stone-900">{formatEuro(item.price, locale)}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}

        {delivery && (
          <div className="payment-confirmation-delivery text-left text-xs text-stone-700">
            <h4 className="text-xs font-bold text-stone-900">{t("Παράδοση", "Delivery")}</h4>
            <p className="mt-1.5">{delivery.method}</p>
            {delivery.lockerName && <p className="font-semibold text-stone-900">{delivery.lockerName}</p>}
            {delivery.lockerAddress && <p>{delivery.lockerAddress}</p>}
          </div>
        )}

        <div className="space-y-2 text-xs text-stone-600 leading-relaxed text-left bg-stone-50/50 p-3.5 rounded-xl border border-stone-100">
          <div className="flex items-start gap-2">
            <Package className="w-4 h-4 text-stone-700 shrink-0 mt-0.5" />
            <span>{t("Η παραγγελία σας καταχωρήθηκε και οι δημιουργίες δεσμεύτηκαν αποκλειστικά για εσάς.", "Your order has been placed and the pieces are reserved for you.")}</span>
          </div>
          <div className="flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{t(`Θα ετοιμαστούν με προσοχή σε συσκευασία δώρου και θα παραδοθούν στη θυρίδα που επιλέξατε. Η επιβεβαίωση αποστέλλεται στο email της παραγγελίας από το ${ARAM_BRAND_NAME}.`, `Your items will be prepared with care and delivered to your selected locker. Confirmation is sent to the email address on the order by ${ARAM_BRAND_NAME}.`)}</span>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full py-3.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition flex items-center justify-center gap-2 shadow-sm"
        >
          <span>{t("Συνέχεια στο κατάστημα", "Continue shopping")}</span>
        </button>
      </div>
    </div>
  );
};
