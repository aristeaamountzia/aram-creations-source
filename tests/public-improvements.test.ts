import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PublicLanguage } from '../src/lib/use-public-language';
import { ARAM_IDENTITY_EL, PRODUCT_CARE_EL } from '../src/lib/public-copy';
import { PaymentSuccessModal, checkoutDeliveryFromSavedRequest } from '../src/components/PaymentSuccessModal';
import { LegalModal } from '../src/components/LegalModal';
import { CartDrawer } from '../src/components/CartDrawer';
import { LockerPicker } from '../src/components/LockerPicker';
import { VintedReviewsSection } from '../src/components/VintedReviewsSection';
import { enqueueNotification } from '../src/components/GlobalNotificationToast';
import type { NotificationPayload } from '../src/lib/sound-notifications';

const render = (locale: 'el' | 'en', element: React.ReactElement) =>
  renderToStaticMarkup(React.createElement(PublicLanguage.Provider, { value: locale }, element));

test('approved identity leads with multidisciplinary creator and keeps handmade jewelry', () => {
  assert.equal(ARAM_IDENTITY_EL, 'Δημιουργός πολλαπλών μέσων — γραφιστική, φωτογραφία, κατασκευή αντικειμένων και χειροποίητα κοσμήματα');
  assert.doesNotMatch(ARAM_IDENTITY_EL, /εικαστικ|εργαστήρ|ατελιέ|από τον Βόλο/i);
  // Generic care only: no product-specific material or durability claims.
  assert.doesNotMatch(PRODUCT_CARE_EL, /ρητίνη|ασημί|925|αδιάβροχ/i);
});

test('Stripe confirmation shows products, delivery locker and locale price format', () => {
  const props = {
    orderNumber: 'ARAM-1',
    total: 22,
    items: [{ name: 'Κολιέ με ορχιδέα', price: 20 }],
    delivery: { method: 'BOX NOW Locker 24/7', lockerName: 'BOX NOW Test', lockerAddress: 'Οδός 1, Αθήνα 11111' },
    onClose() {},
  };
  const greek = render('el', React.createElement(PaymentSuccessModal, props));
  assert.match(greek, /Αριθμός παραγγελίας:/);
  assert.match(greek, /22,00 €/);
  assert.doesNotMatch(greek, /€22\.00/);
  assert.match(greek, /Κολιέ με ορχιδέα/);
  assert.match(greek, /20,00 €/);
  assert.match(greek, /BOX NOW Locker 24\/7/);
  assert.match(greek, /BOX NOW Test/);
  const english = render('en', React.createElement(PaymentSuccessModal, props));
  assert.match(english, /€22\.00/);
});

test('saved checkout delivery snapshot is only used for its own order', () => {
  const saved = JSON.stringify({ requestId: 'order-1', delivery: { method: 'ACS Smart Locker', lockerName: 'ACS Test', lockerAddress: 'Οδός 2, Αθήνα 22222' } });
  assert.deepEqual(checkoutDeliveryFromSavedRequest(saved, 'order-1'), {
    method: 'ACS Smart Locker', lockerName: 'ACS Test', lockerAddress: 'Οδός 2, Αθήνα 22222',
  });
  assert.equal(checkoutDeliveryFromSavedRequest(saved, 'order-2'), null);
  assert.equal(checkoutDeliveryFromSavedRequest('not json', 'order-1'), null);
  assert.equal(checkoutDeliveryFromSavedRequest(null, 'order-1'), null);
});

test('legal identity uses the approved presentation and sentence-case Greek tabs', () => {
  const greek = render('el', React.createElement(LegalModal, { type: 'terms', onClose() {}, onSelectType() {} }));
  assert.match(greek, /aram\.creations/);
  assert.match(greek, /δημιουργός πολλαπλών μέσων — γραφιστική, φωτογραφία, κατασκευή αντικειμένων και χειροποίητα κοσμήματα/);
  assert.match(greek, /Όροι χρήσης/);
  assert.doesNotMatch(greek, /Όροι Χρήσης|Aram Creations|εργαστήριο|ατελιέ|από τον Βόλο/);
  const returns = render('el', React.createElement(LegalModal, { type: 'returns', onClose() {}, onSelectType() {} }));
  assert.match(returns, /BOX NOW Locker 24\/7/);
  assert.match(returns, /ACS Smart Locker/);
  assert.doesNotMatch(returns, /ACS Courier|IRIS/);
});

test('bag offers only BOX NOW and ACS Smart Locker with distinct icons and a check', () => {
  const item = {
    item: { id: 'p1', name: 'Κολιέ', price: 20, status: 'Διαθέσιμο', stock: 1, category: 'Κολιέ', imageUrl: '' },
    quantity: 1,
  } as any;
  const markup = render('el', React.createElement(CartDrawer, {
    isOpen: true, onClose() {}, items: [item], onRemoveItem() {}, onCompleted() {},
  }));
  assert.match(markup, /Επιλογή τρόπου αποστολής/);
  assert.match(markup, /data-shipping-method="boxnow"/);
  assert.match(markup, /data-shipping-method="acs-locker"/);
  assert.match(markup, /data-icon="boxnow-locker"/);
  assert.match(markup, /data-icon="acs-locker"/);
  assert.match(markup, /shipping-option-check/);
  assert.match(markup, /role="radio"[^>]*aria-checked="true"|aria-checked="true"[^>]*role="radio"/);
  assert.doesNotMatch(markup, /ACS Courier|IRIS|ΔΩΡΕΑΝ/);
});

test('selected locker shows name and address without a technical ID', () => {
  const locker = { id: '4242', name: 'BOX NOW Test', address: 'Οδός 1', city: 'Αθήνα', postalCode: '11111' };
  const markup = render('el', React.createElement(LockerPicker, { method: 'boxnow', value: locker, onChange() {} }));
  assert.match(markup, /BOX NOW Test/);
  assert.match(markup, /Οδός 1, Αθήνα 11111/);
  assert.doesNotMatch(markup, /4242/);
});

test('reviews summary shows a full five-star row with score and count together', () => {
  const markup = render('el', React.createElement(VintedReviewsSection, {}));
  assert.match(markup, /reviews-summary-stars/);
  assert.match(markup, /Συνολική βαθμολογία 5,0 από 5/);
  assert.match(markup, /reviews-summary-count/);
  assert.match(markup, /review-card/);
});

test('toast queue keeps one visible, coalesces duplicates and prioritises errors', () => {
  const note = (id: string, type: NotificationPayload['type'] = 'success'): NotificationPayload =>
    ({ id, type, title: `Τίτλος ${id}`, message: `Μήνυμα ${id}` });
  let queue: NotificationPayload[] = [];
  queue = enqueueNotification(queue, note('a'));
  queue = enqueueNotification(queue, note('b'));
  queue = enqueueNotification(queue, note('b'));
  assert.deepEqual(queue.map(entry => entry.id), ['a', 'b']);
  queue = enqueueNotification(queue, note('c', 'error'));
  // Error jumps ahead of queued non-errors but does not interrupt the visible toast.
  assert.deepEqual(queue.map(entry => entry.id), ['a', 'c', 'b']);
  queue = enqueueNotification(queue, note('d'));
  queue = enqueueNotification(queue, note('e'));
  assert.equal(queue.length, 4);
  assert.equal(queue[0].id, 'a');
});
