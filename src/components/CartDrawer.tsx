import { isAvailableForSale } from '../lib/stock-edit';
import { LockerPicker } from './LockerPicker';
import type { Locker } from '../lib/locker';
import { CatalogPhoto } from './content/CatalogPhoto';
import { getItemMediaList } from '../lib/shop-media';
import { localizedName, publicTextLanguage } from '../lib/public-copy';
import { usePublicLanguage } from "../lib/use-public-language";
import { useDialogKeyboard } from '../lib/use-dialog-keyboard';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CartItem, OrderCustomerInfo } from '../types';
import { ShippingSettings } from '../shopSettings';
import { normalizeShippingSettings } from '../lib/shipping';
import { formatEuro, hasChargeablePrice, moneyFromCents, moneyToCents } from '../lib/money';
import { DISMISS_BAG_NOTIFICATIONS, notifyOperationSuccess } from '../lib/sound-notifications';
import {
  X,
  Trash2,
  CheckCircle2,
  Package,
  CreditCard,
  ChevronLeft,
  AlertTriangle,
  Loader2,
  Copy,
  Check,
  Grid2x2,
  DoorClosed,
  ShieldCheck,
} from 'lucide-react';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onRemoveItem: (itemId: string) => void;
  onCompleted: () => void;
  onOpenLegal?: (type: 'terms' | 'privacy' | 'returns') => void;
  shippingSettings?: ShippingSettings;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  onRemoveItem,
  onCompleted,
  onOpenLegal,
  shippingSettings,
}) => {
  const { locale, t } = usePublicLanguage();
  const shippingOptions = useMemo(() => {
    const settings = normalizeShippingSettings(shippingSettings);
    return [
    {
      id: 'boxnow',
      label: 'BOX NOW Locker 24/7',
      price: settings.boxnowPrice,
      freeThreshold: settings.boxnowFreeThreshold
    },
    {
      id: 'acs-locker', label: 'ACS Smart Locker', price: settings.courierPrice, freeThreshold: settings.courierFreeThreshold
    }
    ];
  }, [shippingSettings]);

  const [selectedShipping, setSelectedShipping] = useState('boxnow');
  const [isCheckoutStep, setIsCheckoutStep] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittingStep, setSubmittingStep] = useState('');
  const [completedOrderNumber, setCompletedOrderNumber] = useState<string | null>(null);
  const [orderError, setOrderError] = useState('');
  const [savedTotal, setSavedTotal] = useState<number | null>(null);
  const [completedItems, setCompletedItems] = useState<Array<{ name: string; price?: number }>>([]);
  const [completedDelivery, setCompletedDelivery] = useState<{ method: string; lockerName?: string; lockerAddress?: string } | null>(null);
  const [website, setWebsite] = useState('');
  const [copiedField, setCopiedField] = useState<'number' | 'phone' | null>(null);
  const [locker, setLocker] = useState<Locker | null>(null);
  const [lockerError, setLockerError] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<'name' | 'phone' | 'email', string>>>({});

  // Customer form state
  const [customer, setCustomer] = useState<OrderCustomerInfo>({
    name: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    postalCode: '',
    notes: ''
  });
  const paymentMethod = 'stripe';
  // Delivery is locker-only: BOX NOW or ACS Smart Locker. There is no courier
  // or door-delivery option, and no free-text delivery address is collected.
  const isLocker = true;

  const handleClose = () => {
    if (isSubmitting) return;
    setIsCheckoutStep(false);
    setCompletedOrderNumber(null);
    setOrderError('');
    setLockerError(false);
    setFieldErrors({});
    onClose();
  };
  const dialog = useDialogKeyboard(isOpen, handleClose);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const markInvalid = (field: 'name' | 'phone' | 'email', input: HTMLInputElement) => {
    const message = field === 'name' ? t('Συμπλήρωσε το ονοματεπώνυμό σου.', 'Enter your full name.')
      : field === 'phone' ? t('Συμπλήρωσε το τηλέφωνό σου.', 'Enter your phone number.')
      : input.validity.valueMissing ? t('Συμπλήρωσε το email σου.', 'Enter your email address.')
      : t('Συμπλήρωσε έγκυρη διεύθυνση email.', 'Enter a valid email address.');
    setFieldErrors(previous => ({ ...previous, [field]: message }));
  };
  const handleFieldInvalid = (field: 'name' | 'phone' | 'email', event: React.FormEvent<HTMLInputElement>) => {
    event.preventDefault(); // Keep the inline message visible instead of a browser tooltip covering it.
    const input = event.currentTarget;
    markInvalid(field, input);
    if (input.form?.querySelector(':invalid') === input) requestAnimationFrame(() => input.focus());
  };
  const clearFieldError = (field: 'name' | 'phone' | 'email') => {
    setFieldErrors(previous => previous[field] ? { ...previous, [field]: undefined } : previous);
  };
  useEffect(() => {
    if (!isOpen || !lockerError) return;
    const frame = requestAnimationFrame(() => document.getElementById('checkout-locker-error')?.focus());
    return () => cancelAnimationFrame(frame);
  }, [isOpen, lockerError]);

  useEffect(() => {
    if (!isOpen) return;
    panelRef.current?.scrollTo({ top: 0, behavior: 'instant' });
    contentRef.current?.scrollTo({ top: 0, behavior: 'instant' });
    titleRef.current?.focus({ preventScroll: true });
  }, [isOpen, isCheckoutStep, completedOrderNumber]);

  if (!isOpen) return null;

  const subtotalCents = items.reduce((sum, entry) => {
    const cents = moneyToCents(entry.item.price);
    return sum + (Number.isFinite(cents) && cents > 0 ? cents : 0) * entry.quantity;
  }, 0);
  const activeShippingObj = shippingOptions.find((s) => s.id === selectedShipping) || shippingOptions[0];
  const freeThresholdCents = moneyToCents(activeShippingObj.freeThreshold);
  const shippingCents = activeShippingObj.freeThreshold > 0 && subtotalCents >= freeThresholdCents ? 0 : moneyToCents(activeShippingObj.price);
  const resolvedShippingCents = Number.isFinite(shippingCents) ? shippingCents : 0;
  const totalCents = subtotalCents + resolvedShippingCents;
  const subtotal = moneyFromCents(subtotalCents);
  const shippingCost = moneyFromCents(resolvedShippingCents);
  const total = moneyFromCents(totalCents);
  const hasUnpricedItem = items.some(({ item }) => !hasChargeablePrice(item.price));

  const hasUnavailableItem = items.some(({ item }) => !isAvailableForSale(item));
  const checkoutBlock = hasUnavailableItem
    ? t('Αφαίρεσε από το καλάθι τα προϊόντα που δεν είναι πια διαθέσιμα.', 'Remove items that are no longer available from your bag.')
    : hasUnpricedItem ? t('Αφαίρεσε τα προϊόντα χωρίς έγκυρη τιμή για να συνεχίσεις.', 'Remove items without a valid price to continue.') : '';

  const handleCopy = (text: string, field: 'number' | 'phone') => {
    try {
      navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2500);
    } catch {
      // Fallback
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !items.length) return;
    if (checkoutBlock) {
      setOrderError(checkoutBlock);
      return;
    }
    if (isLocker && !locker) {
      setOrderError('');
      setLockerError(true);
      return;
    }
    const deliveryCustomer = isLocker && locker ? { ...customer, address: locker.address, city: locker.city, postalCode: locker.postalCode } : customer;
    if (!customer.name.trim() || !customer.phone.trim() || !customer.email.trim() || !deliveryCustomer.address.trim() || !deliveryCustomer.city.trim()) {
      setOrderError(t('Συμπλήρωσε τα στοιχεία επικοινωνίας και αποστολής.', 'Complete your contact and delivery details.'));
      return;
    }

    setIsSubmitting(true);
    setOrderError('');
    setSubmittingStep(t("1/3 Έλεγχος διαθεσιμότητας & στοιχείων...", "1/3 Checking availability and details…"));
    try {
      const payload = {
        customer: deliveryCustomer,
        ...(isLocker ? { locker } : {}),
        expectedTotal: total,
        shippingMethod: selectedShipping,
        paymentMethod,
        website,
        items: items.map(({ item, quantity, customInscription }) => ({
          id: item.id,
          quantity,
          customInscription: customInscription || item.customInscription || ''
        }))
      };

      const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(payload))))).map(n => n.toString(16).padStart(2, '0')).join('');
      let requestId = crypto.randomUUID();
      try {
        const prior = JSON.parse(localStorage.getItem('aram_checkout_request') || 'null');
        if (prior?.hash === hash && prior?.requestId) requestId = prior.requestId;
        localStorage.setItem('aram_checkout_request', JSON.stringify({
          hash,
          requestId,
          itemIds: payload.items.map(item => item.id),
          // Snapshot for the post-Stripe confirmation screen only; the order
          // itself is validated and stored server-side as before.
          delivery: {
            method: activeShippingObj.label,
            lockerName: locker?.name,
            lockerAddress: locker ? `${locker.address}, ${locker.city} ${locker.postalCode}` : undefined,
          },
        }));
      } catch { /* Browser storage is optional. */ }

      setSubmittingStep(t("2/3 Καταχώρηση παραγγελίας…", "2/3 Creating your order…"));
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, requestId, locale })
      });
      const result = await response.json().catch(() => ({ ok: false, error: t("Ο διακομιστής δεν επέστρεψε έγκυρη απάντηση JSON.", "The server returned an invalid response.") }));

      if (!response.ok || !result.ok) {
        if (result.code === 'ORDER_CANCELLED') {
          try {
            const previous = JSON.parse(localStorage.getItem('aram_checkout_request') || 'null');
            if (previous?.requestId === requestId) localStorage.removeItem('aram_checkout_request');
          } catch { /* optional */ }
        }
        const errMessage = result.error || result.message || t("Η παραγγελία δεν μπόρεσε να καταχωρηθεί.", "The order could not be placed.");
        const errReason = result.reason ? ` (${result.reason})` : '';
        throw new Error(t(`${errMessage}${errReason}`, result.code === 'ORDER_CANCELLED' ? 'This checkout was cancelled. Please try again.' : 'The order could not be placed. Check your details and try again.'));
      }

      if (result.checkoutUrl) {
        setSubmittingStep(t("3/3 Μετάβαση στην ασφαλή πύλη Stripe (Apple Pay, Google Pay, Κάρτες)...", "3/3 Opening secure Stripe checkout…"));
        window.location.href = result.checkoutUrl;
        return;
      }

      setSubmittingStep(t("3/3 Επιβεβαίωση παραγγελίας...", "3/3 Confirming your order…"));
      setCompletedItems(items.map(({ item }) => ({
        name: localizedName(item, locale),
        price: hasChargeablePrice(item.price) ? Number(item.price) : undefined,
      })));
      setCompletedDelivery({
        method: activeShippingObj.label,
        lockerName: locker?.name,
        lockerAddress: locker ? `${locker.address}, ${locker.city} ${locker.postalCode}` : undefined,
      });
      setCompletedOrderNumber(result.order.number);
      notifyOperationSuccess(t("Ολοκλήρωση παραγγελίας", "Order complete"), t(`Η παραγγελία σας #${result.order.number} καταχωρήθηκε επιτυχώς!`, `Your order #${result.order.number} was placed.`));
      setSavedTotal(result.order.total);
      onCompleted();
      setCustomer({ name: '', email: '', phone: '', address: '', city: '', postalCode: '', notes: '' });
      try { localStorage.removeItem('aram_checkout_request'); } catch { /* Optional storage. */ }
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : t("Η σύνδεση διακόπηκε. Δοκιμάστε ξανά.", "Connection lost. Please try again.");
      setOrderError(errMsg);
    } finally {
      setIsSubmitting(false);
      setSubmittingStep('');
    }
  };



  return (
    <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="drawer-title" tabIndex={-1} className="studio-overlay fixed inset-0 z-50 flex justify-end" onClick={event => { if (event.target === event.currentTarget) handleClose(); }}>
      <div
        ref={panelRef}
        className="studio-dialog studio-drawer cart-drawer w-full max-w-lg bg-white border-l border-stone-200 text-stone-900 h-full flex flex-col justify-between shadow-2xl animate-in slide-in-from-right duration-300"
      >
        {/* Drawer Header */}
        <div className="drawer-head p-6 border-b border-stone-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {isCheckoutStep && !completedOrderNumber && (
              <button
                onClick={() => setIsCheckoutStep(false)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-stone-500 hover:text-stone-900"
                title={t("Επιστροφή στο καλάθι", "Back to bag")}
                aria-label={t("Επιστροφή στο καλάθι", "Back to bag")}
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <div>
              <h2 ref={titleRef} id="drawer-title" tabIndex={-1} className="drawer-title">
                {completedOrderNumber
                  ? t("Επιβεβαίωση παραγγελίας", "Order confirmation")
                  : isCheckoutStep
                  ? t("Στοιχεία αποστολής", "Delivery details")
                  : t("Καλάθι", "Bag")}
              </h2>
              {items.length > 0 && !completedOrderNumber && <p className="drawer-step">{isCheckoutStep ? t("Βήμα 2 από 2 · Ολοκλήρωση", "Step 2 of 2 · Checkout") : t("Βήμα 1 από 2 · Προϊόντα", "Step 1 of 2 · Items")}</p>}
            </div>
          </div>
          <button
            onClick={handleClose}
            aria-label={t("Κλείσιμο καλαθιού", "Close bag")}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-stone-400 hover:text-stone-900 hover:bg-stone-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Content */}
        <div ref={contentRef} className="drawer-content flex-1 overflow-y-auto p-6 space-y-6">
          {completedOrderNumber ? (
            /* Success confirmation view */
            <div className="py-6 space-y-5">
              <div className="w-16 h-16 bg-emerald-50 text-emerald-700 rounded-full flex items-center justify-center mx-auto border border-emerald-200 shadow-xs">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="text-center space-y-1">
                <h3 className="text-2xl font-bold text-stone-900" style={{ fontFamily: 'inherit' }}>{t("Η παραγγελία καταχωρήθηκε!", "Order placed!")}</h3>
              </div>

              {/* Order reference box */}
              <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200 space-y-3">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-stone-500 font-medium">{t("Αριθμός παραγγελίας:", "Order number:")}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-stone-900 text-sm">#{completedOrderNumber}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(completedOrderNumber, 'number')}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md hover:bg-stone-200 text-stone-600 transition"
                      title={t("Αντιγραφή κωδικού", "Copy order number")}
                    >
                      {copiedField === 'number' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                {savedTotal !== null && (
                  <div className="flex justify-between items-center text-xs pt-2 border-t border-stone-200">
                    <span className="text-stone-500 font-medium">{t("Σύνολο πληρωμής:", "Payment total:")}</span>
                    <span className="font-bold text-stone-900 text-base" style={{ fontFamily: 'inherit' }}>
                      {formatEuro(savedTotal, locale)}
                    </span>
                  </div>
                )}
              </div>

              {completedItems.length > 0 && (
                <div className="order-confirmation-items rounded-2xl border border-stone-200 bg-stone-50 p-4">
                  <h4 className="text-xs font-bold text-stone-900">{t("Προϊόντα", "Items")}</h4>
                  <ul className="mt-1.5 space-y-1 text-xs text-stone-700">
                    {completedItems.map((item, index) => (
                      <li key={index} className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 [overflow-wrap:anywhere]">{item.name}</span>
                        {typeof item.price === 'number' && <span className="shrink-0 font-semibold text-stone-900">{formatEuro(item.price, locale)}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {completedDelivery && (
                <div className="order-confirmation-delivery rounded-2xl border border-stone-200 bg-stone-50 p-4 text-xs text-stone-700">
                  <h4 className="text-xs font-bold text-stone-900">{t("Παράδοση", "Delivery")}</h4>
                  <p className="mt-1.5">{completedDelivery.method}</p>
                  {completedDelivery.lockerName && <p className="font-semibold text-stone-900">{completedDelivery.lockerName}</p>}
                  {completedDelivery.lockerAddress && <p>{completedDelivery.lockerAddress}</p>}
                </div>
              )}

              {/* Payment confirmation */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 space-y-2">
                <div className="flex items-center gap-2 font-bold text-xs text-stone-900">
                  <CreditCard className="w-4 h-4 text-emerald-600" />
                  <span>{t("Πληρωμή μέσω Stripe", "Pay with Stripe")}</span>
                </div>
                <p className="text-xs text-stone-600 leading-relaxed">{t("Η πληρωμή διεκπεραιώθηκε μέσω Stripe. Η επιβεβαίωση αποστέλλεται στο email της παραγγελίας.", "Stripe processed your payment. Confirmation is sent to the email address on the order.")}</p>
              </div>

              <div className="pt-2">
                <button
                  onClick={handleClose}
                  className="w-full py-3.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition shadow-sm"
                >{t("Συνέχεια περιήγησης", "Continue browsing")}</button>
              </div>
            </div>
          ) : isCheckoutStep ? (
            /* Checkout Form */
            <form id="order-form" onSubmit={handleSubmitOrder} className="space-y-4">
              <div>
                <label htmlFor="checkout-name" className="block text-xs uppercase tracking-wider text-stone-500 mb-1 font-bold">{t("Ονοματεπώνυμο *", "Full name *")}</label>
                <input
                  type="text"
                  required
                  id="checkout-name" autoComplete="name" value={customer.name}
                  pattern=".*\S.*"
                  aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? 'checkout-name-error' : undefined}
                  onInvalid={e => handleFieldInvalid('name', e)}
                  onChange={(e) => { setCustomer({ ...customer, name: e.target.value }); clearFieldError('name'); }}
                  placeholder={t("π.χ. Μαρία Παπαδοπούλου", "e.g. Maria Smith")}
                  className="checkout-field w-full bg-stone-50 border border-stone-200 rounded-xl px-3.5 py-2.5 text-xs text-stone-900 outline-none focus:border-stone-900 focus:bg-white transition"
                />
                {fieldErrors.name && <p id="checkout-name-error" className="checkout-field-error mt-1 text-sm">{fieldErrors.name}</p>}
              </div>

              <div className="checkout-contact-grid grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="checkout-phone" className="block text-xs uppercase tracking-wider text-stone-500 mb-1 font-bold">{t("Τηλέφωνο *", "Phone *")}</label>
                  <input
                    type="tel"
                    required
                    id="checkout-phone" autoComplete="tel" value={customer.phone}
                    pattern=".*\S.*"
                    aria-invalid={Boolean(fieldErrors.phone)} aria-describedby={fieldErrors.phone ? 'checkout-phone-error' : undefined}
                    onInvalid={e => handleFieldInvalid('phone', e)}
                    onChange={(e) => { setCustomer({ ...customer, phone: e.target.value }); clearFieldError('phone'); }}
                    placeholder="69XXXXXXXX"
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3.5 py-2.5 text-xs text-stone-900 outline-none focus:border-stone-900 focus:bg-white transition"
                  />
                  {fieldErrors.phone && <p id="checkout-phone-error" className="checkout-field-error mt-1 text-sm">{fieldErrors.phone}</p>}
                </div>
                <div>
                  <label htmlFor="checkout-email" className="block text-xs uppercase tracking-wider text-stone-500 mb-1 font-bold">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    id="checkout-email" autoComplete="email" value={customer.email}
                    aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? 'checkout-email-error' : undefined}
                    onInvalid={e => handleFieldInvalid('email', e)}
                    onChange={(e) => { setCustomer({ ...customer, email: e.target.value }); clearFieldError('email'); }}
                    placeholder="name@example.com"
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3.5 py-2.5 text-xs text-stone-900 outline-none focus:border-stone-900 focus:bg-white transition"
                  />
                  {fieldErrors.email && <p id="checkout-email-error" className="checkout-field-error mt-1 text-sm">{fieldErrors.email}</p>}
                </div>
              </div>

              <LockerPicker key={selectedShipping} method={selectedShipping} value={locker} errorId={lockerError ? 'checkout-locker-error' : undefined} onChange={row=>{setLocker(row);setLockerError(false);setOrderError('');}} />
              {lockerError && <p id="checkout-locker-error" role="alert" tabIndex={-1} className="checkout-field-error text-sm font-semibold">{t('Επίλεξε συγκεκριμένη θυρίδα πριν συνεχίσεις στην πληρωμή.', 'Select a locker before continuing to payment.')}</p>}
              <div>
                <label htmlFor="checkout-notes" className="block text-xs uppercase tracking-wider text-stone-500 mb-1 font-bold">{t("Σημειώσεις / οδηγίες παράδοσης", "Delivery notes")}</label>
                <textarea
                  maxLength={1000}
                  id="checkout-notes" value={customer.notes}
                  onChange={(e) => setCustomer({ ...customer, notes: e.target.value })}
                  placeholder={isLocker ? t("Προαιρετικές οδηγίες", "Optional instructions") : t("π.χ. Κουδούνι ή όροφος", "e.g. buzzer or floor")}
                  rows={2}
                  className="checkout-field checkout-notes w-full bg-stone-50 border border-stone-200 rounded-xl px-3.5 py-2 text-xs text-stone-900 outline-none focus:border-stone-900"
                />
              </div>
              <label className="hidden" aria-hidden="true">Website<input value={website} onChange={e => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" /></label>
              <p className="text-xs text-stone-500 leading-relaxed">{t("Τα στοιχεία σας χρησιμοποιούνται αποκλειστικά για την εκτέλεση της παραγγελίας σας.", "We use your information to fulfill your order.")}</p>
            </form>
          ) : items.length === 0 ? (
            /* Empty Cart */
            <div className="cart-empty-state py-24 text-center text-stone-400" data-state="empty">
              <p className="text-base font-bold text-stone-700">{t("Το καλάθι σας είναι άδειο.", "Your bag is empty.")}</p>
              <p className="text-xs text-stone-500 mt-2 max-w-xs mx-auto">{t("Εξερευνήστε τη συλλογή χειροποίητων κοσμημάτων.", "Explore the handmade jewelry collection.")}</p>
              <button type="button" onClick={handleClose} className="mt-5 inline-flex min-h-11 items-center justify-center bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white">{t("Συνέχεια στο Shop", "Continue shopping")}</button>
            </div>
          ) : (
            /* Items List */
            <div className="space-y-4">
              {items.map(({ item, quantity, customInscription }) => {
                const itemName = localizedName(item, locale);
                const removeLabel = itemName ? t(`Αφαίρεση ${itemName} από το καλάθι`, `Remove ${itemName} from bag`) : t("Αφαίρεση προϊόντος από το καλάθι", "Remove item from bag");
                const photo = getItemMediaList(item).find(media => media.type === 'image')?.url;
                return (
                  <div
                    key={item.id}
                    className="flex items-center gap-3.5 p-3.5 bg-stone-50 rounded-2xl border border-stone-200 shadow-sm"
                  >
                    <div className="h-24 w-20 shrink-0 overflow-hidden rounded-xl border border-stone-200 bg-stone-100">
                      <CatalogPhoto source={photo} alt="" decorativePlaceholder className="h-full w-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-bold leading-snug text-stone-900 [overflow-wrap:anywhere]">
                        <span lang={publicTextLanguage(itemName, locale)}>{itemName}</span>
                      </h4>
                      {customInscription && (
                        <p className="text-[11px] text-stone-500 truncate italic">
                          {t('Εξατομίκευση', 'Personalization')}: {customInscription}
                        </p>
                      )}
                      <div className="text-xs font-bold text-stone-900 mt-0.5" style={{ fontFamily: 'inherit' }}>
                        {hasChargeablePrice(item.price) ? formatEuro(item.price, locale) : t("Τιμή μη διαθέσιμη", "Price unavailable")}
                      </div>

                      {!isAvailableForSale(item) && <p className="font-semibold text-amber-900">{t('Μη διαθέσιμο', 'Unavailable')}</p>}
                      <p className="mt-1 text-xs text-stone-500">{t("Μοναδικό κομμάτι · 1 τεμάχιο", "One-of-a-kind piece · 1 item")}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      aria-label={removeLabel}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center text-stone-400 hover:text-rose-600 transition"
                      title={removeLabel}
                    >
                      <Trash2 aria-hidden="true" className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}



              {/* Shipping method selector */}
              <div className="pt-4 border-t border-stone-200">
                <label className="text-xs uppercase tracking-wider text-stone-500 font-bold mb-2.5 block flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-stone-800" />
                  <span>{t("Επιλογή τρόπου αποστολής", "Delivery method")}</span>
                </label>
                <div className="shipping-options space-y-2" role="radiogroup" aria-label={t("Τρόπος αποστολής", "Delivery method")}>
                  {shippingOptions.map((opt) => {
                    const isFree = opt.freeThreshold > 0 && subtotalCents >= moneyToCents(opt.freeThreshold);
                    const optionCents = moneyToCents(opt.price);
                    const priceLabel = isFree || optionCents === 0 ? t("Δωρεάν", "Free") : `+${formatEuro(opt.price, locale)}`;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={opt.id === selectedShipping}
                        data-shipping-method={opt.id}
                        onClick={() => { if (opt.id !== selectedShipping) { setSelectedShipping(opt.id); setLocker(null); setLockerError(false); setOrderError(''); } }}
                        className={`shipping-option w-full p-2.5 rounded-xl border text-sm flex items-center justify-between gap-2 transition ${
                          selectedShipping === opt.id
                            ? 'border-stone-900 bg-stone-100 text-stone-900 font-bold'
                            : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {opt.id === 'boxnow'
                            ? <Grid2x2 aria-hidden="true" size={18} className="shipping-option-icon" data-icon="boxnow-locker" />
                            : <DoorClosed aria-hidden="true" size={18} className="shipping-option-icon" data-icon="acs-locker" />}
                          <span className="text-left">{opt.label}
                            <span className="block text-xs font-normal text-stone-600">{t('Παραλαβή από θυρίδα', 'Collect from a locker')}</span>
                            {opt.freeThreshold > 0 && <span className="block text-xs font-normal text-stone-600">
                              {t(`Δωρεάν για παραγγελίες από ${formatEuro(opt.freeThreshold, locale)}`, `Free for orders from ${formatEuro(opt.freeThreshold, locale)}`)}
                            </span>}
                          </span>
                        </div>
                        <span className="shipping-option-end flex items-center gap-2">
                          <span className={`shipping-option-price font-bold ${isFree || opt.price === 0 ? 'text-emerald-700' : 'text-stone-900'}`}>
                            {priceLabel}
                          </span>
                          <span aria-hidden="true" className={`shipping-option-check inline-flex h-5 w-5 items-center justify-center rounded-full border ${selectedShipping === opt.id ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300 text-transparent'}`}>
                            <Check size={12} strokeWidth={3} />
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                {shippingSettings?.customNotes ? (
                  <p className="text-xs text-amber-800 bg-amber-50/70 p-2.5 rounded-lg border border-amber-200/80 mt-2 leading-relaxed">
                    {shippingSettings.customNotes}
                  </p>
                ) : (
                  <p className="text-xs text-stone-600 mt-2 leading-relaxed">{t("*Τα αναγραφόμενα κόστη αφορούν βασικές διαστάσεις δεμάτων/θυρίδων. Για ογκώδη αντικείμενα ή μεγαλύτερες θυρίδες ενδέχεται να υπάρξει ειδική συνεννόηση.", "*Rates apply to standard parcels and lockers. Larger parcels or lockers may require a separate arrangement.")}</p>
                )}
              </div>
            </div>
          )}
        </div>

        {checkoutBlock && !completedOrderNumber && (
          <p role="alert" className="mx-6 my-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
            {checkoutBlock}
          </p>
        )}
        {orderError && (
          <div role="alert" className="mx-6 my-3 flex shrink-0 items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-900">
            <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="text-sm leading-relaxed">{orderError}</p>
          </div>
        )}

        {/* Drawer Footer */}
        {!completedOrderNumber && items.length > 0 && (
          <div className="cart-drawer-footer shrink-0 p-5 sm:p-6 border-t border-stone-200 bg-stone-50/95 backdrop-blur-md shadow-[0_-4px_20px_rgba(0,0,0,0.06)] space-y-4">
            <div className="space-y-1.5 text-xs text-stone-600">
              <div className="flex justify-between">
                <span>{t("Υποσύνολο:", "Subtotal:")}</span>
                <span className="font-bold text-stone-900">{formatEuro(subtotal, locale)}</span>
              </div>
              <div className="flex justify-between">
                <span>{t("Μεταφορικά", "Shipping")} · {activeShippingObj.label}</span>
                <span className="font-bold text-stone-900">
                  {shippingCost === 0 ? t("Δωρεάν", "Free") : formatEuro(shippingCost, locale)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-stone-900 pt-2 border-t border-stone-200">
                <span>{t("Τελικό σύνολο:", "Total:")}</span>
                <span className="text-xl font-bold text-stone-900" style={{ fontFamily: 'inherit' }}>
                  {formatEuro(total, locale)}
                </span>
              </div>
            </div>

            {isCheckoutStep ? (
              <div className="space-y-2">
                {isSubmitting && submittingStep && (
                  <div className="space-y-1.5 bg-stone-100 p-2.5 rounded-xl border border-stone-200">
                    <div className="flex justify-between items-center text-xs font-bold text-stone-700">
                      <span>{submittingStep}</span>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-stone-700" />
                    </div>
                  </div>
                )}
                {onOpenLegal && (
                  <p className="text-[13px] text-stone-700 text-center leading-relaxed">{t("Με την παραγγελία αποδέχεστε τους", "By placing your order, you agree to the")}{' '}
                    <button
                      type="button"
                      onClick={() => onOpenLegal('terms')}
                      className="inline-flex min-h-11 items-center underline underline-offset-2 text-stone-800 hover:text-stone-950 font-semibold cursor-pointer"
                    >{t("Όρους χρήσης", "Terms of Use")}</button>
                    {', '}
                    <button
                      type="button"
                      onClick={() => onOpenLegal('privacy')}
                      className="inline-flex min-h-11 items-center underline underline-offset-2 text-stone-800 hover:text-stone-950 font-semibold cursor-pointer"
                    >{t("Πολιτική απορρήτου", "Privacy Policy")}</button>
                    {' & '}
                    <button
                      type="button"
                      onClick={() => onOpenLegal('returns')}
                      className="inline-flex min-h-11 items-center underline underline-offset-2 text-stone-800 hover:text-stone-950 font-semibold cursor-pointer"
                    >{t("Επιστροφών", "Returns Policy")}</button>
                    .
                  </p>
                )}
                <a className="flex min-h-11 items-center justify-center text-center text-xs font-semibold underline underline-offset-2"
                  href={`/legal/legal-guarantee-${locale}.jpg`} target="_blank" rel="noopener">
                  {t('Νόμιμη εγγύηση ΕΕ · τουλάχιστον 2 έτη', 'EU legal guarantee · at least 2 years')}
                </a>
                <p className="payment-security-note flex items-start gap-2 text-xs leading-relaxed text-stone-600">
                  <ShieldCheck aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-emerald-700" />
                  <span>{t("Η πληρωμή ολοκληρώνεται με ασφάλεια μέσω Stripe. Τα στοιχεία της κάρτας σου εισάγονται στη Stripe και δεν αποθηκεύονται στο aram.creations.", "Payment is completed securely through Stripe. Your card details are entered on Stripe and are not stored by aram.creations.")}</span>
                </p>
                <button
                  type="submit"
                  form="order-form"
                disabled={isSubmitting || Boolean(checkoutBlock)}
                  className="w-full py-3.5 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all"
                >
                  {isSubmitting ? (
                    <span>{t("Καταχώρηση παραγγελίας σε εξέλιξη...", "Placing your order…")}</span>
                  ) : paymentMethod === 'stripe' ? (
                    <>
                      <span>{t("Πληρωμή μέσω Stripe", "Pay with Stripe")} · {formatEuro(total, locale)}</span>
                    </>
                  ) : (
                    <>
                      <span>{t("Καταχώρηση παραγγελίας", "Place order")}</span>
                      </>
                  )}
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  window.dispatchEvent(new Event(DISMISS_BAG_NOTIFICATIONS));
                  setIsCheckoutStep(true);
                }}
                disabled={Boolean(checkoutBlock)}
                className="w-full py-3.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all disabled:cursor-not-allowed disabled:bg-stone-300"
              >
                <span>{t("Συνέχεια στην παραγγελία", "Continue to checkout")}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
