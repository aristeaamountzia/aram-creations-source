import { sendGmailReceipt } from './gmail-receipts';
import { lockerLabel } from '../src/lib/locker';
import { ORDER_STATUSES, type OrderStatus } from './orders-core';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';

export const OWNER_EMAIL = 'aristeaamnta@gmail.com';
export const CANONICAL_SITE_URL = 'https://aramcreationsofficial.netlify.app';

export function resolveAdminUrl(candidate?: string): string {
  const raw = (candidate || process.env.PUBLIC_SITE_URL || process.env.URL || CANONICAL_SITE_URL).trim().replace(/\/$/, '');
  if (!raw) {
    return `${CANONICAL_SITE_URL}/#admin`;
  }
  return `${raw}/#admin`;
}

export async function sendOrderEmail(id: string, payload: any, send = fetch) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error('MAIL_NOT_CONFIGURED');
  const adminUrl = resolveAdminUrl(payload?.siteOrigin);
  const customer = payload.customer || {};
  const items = Array.isArray(payload.items) ? payload.items : [];
  const itemsText = items.map((it: any) => `• ${it.name || 'Χειροποίητο κόσμημα'} (x${it.quantity || 1}) — €${Number(it.price || 0).toFixed(2)}${it.customInscription ? ` [Χάραξη: ${it.customInscription}]` : ''}`).join('\n');
  const shippingLabel = payload.shippingMethod === 'boxnow' ? 'BoxNow Locker 24/7' : payload.shippingMethod === 'courier' ? 'Courier (ACS / Speedex)' : payload.shippingMethod === 'acs-locker' ? 'ACS Smartpoint Locker' : (payload.shippingMethod || 'Standard');
  const paymentLabel = payload.paymentMethod === 'stripe' ? 'Stripe (Κάρτα / Apple Pay / Google Pay / Revolut)' : payload.paymentMethod === 'iris' ? 'IRIS Payments' : payload.paymentMethod === 'bank' ? 'Τραπεζική Κατάθεση' : (payload.paymentMethod || '-');

  const textLines = [
    `ΝΕΑ ΠΑΡΑΓΓΕΛΙΑ ΣΤΟ ARAM CREATIONS`,
    `====================================================`,
    `Κωδικός Παραγγελίας: ${payload.number}`,
    `Σύνολο: €${Number(payload.total || 0).toFixed(2)}` + (payload.shippingCost !== undefined ? ` (Μεταφορικά: €${Number(payload.shippingCost).toFixed(2)})` : ''),
    `Τρόπος Πληρωμής: ${paymentLabel}`,
    `Τρόπος Αποστολής: ${shippingLabel}`,
    payload.locker ? lockerLabel(payload.locker) : '',
    `Κατάσταση: ${Object.hasOwn(ORDER_STATUSES, payload.status) ? ORDER_STATUSES[payload.status as OrderStatus] : 'Άγνωστη κατάσταση'}`,
    ``,
    `ΣΤΟΙΧΕΙΑ ΠΕΛΑΤΗ`,
    `----------------------------------------------------`,
    `Ονοματεπώνυμο: ${customer.name || '-'}`,
    `Τηλέφωνο: ${customer.phone || '-'}`,
    `Email: ${customer.email || '-'}`,
    `Διεύθυνση: ${customer.address || '-'}, ${customer.city || '-'} ${customer.postalCode || ''}`,
    customer.notes ? `Σημειώσεις πελάτη: ${customer.notes}` : '',
    ``,
    `ΕΙΔΗ ΠΑΡΑΓΓΕΛΙΑΣ`,
    `----------------------------------------------------`,
    itemsText || 'Δεν καταγράφηκαν επιμέρους είδη',
    ``,
    `====================================================`,
    `Διαχειριστείτε την παραγγελία στο Back Office:`,
    adminUrl,
    `====================================================`
  ].filter(Boolean);

  return deliverEmail(key, `order-notification/${id}`, {
    from: `Aram Creations <${process.env.ORDER_NOTIFICATION_FROM || 'onboarding@resend.dev'}>`,
    to: [OWNER_EMAIL],
    subject: `Νέα παραγγελία ${payload.number} (€${Number(payload.total).toFixed(2)})`,
    text: textLines.join('\n')
  }, send);
}

export async function deliverEmail(key: string, idempotencyKey: string, message: { from: string; to: string[]; subject: string; text: string }, send: typeof fetch) {
  const response = await send('https://api.resend.com/emails', {
    method: 'POST', signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(message)
  });
  if (!response.ok) throw new Error(`MAIL_HTTP_${response.status}`);
  const result = await response.json();
  if (!result.id) throw new Error('MAIL_RESPONSE_INVALID');
  return String(result.id);
}

type CustomerProvider = 'gmail' | 'resend';

export function customerProvider(): CustomerProvider {
  const selected = process.env.CUSTOMER_MAIL_PROVIDER;
  if (selected === 'resend' || selected === 'gmail') return selected;
  return process.env.CUSTOMER_GMAIL_APP_PASSWORD || process.env.CUSTOMER_GMAIL_USER ? 'gmail' : 'resend';
}

export async function sendCustomerConfirmation(id: string, order: any, send = fetch, provider = customerProvider()) {
  const email = order.customer?.email;
  if (typeof email !== 'string' || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) throw new Error('MAIL_CUSTOMER_ADDRESS_INVALID');
  const en = order.checkoutLocale === 'en';
  const money = new Intl.NumberFormat(en ? 'en-IE' : 'el-GR', { style: 'currency', currency: 'EUR' });
  const title = en ? 'Order confirmation' : 'Επιβεβαίωση παραγγελίας';
  const paid = order.paymentMethod === 'stripe';
  const payment = paid ? 'Stripe' : order.paymentMethod === 'iris' ? 'IRIS' : en ? 'Bank transfer' : 'Τραπεζική κατάθεση';
  const shipping = order.shippingMethod === 'boxnow' ? 'BOX NOW' : order.shippingMethod === 'acs-locker' ? 'ACS Smartpoint Locker' : 'Courier';
  const lines = [
    en ? 'Thank you for your order from Aram Creations.' : 'Ευχαριστούμε για την παραγγελία σου στο Aram Creations.',
    en ? `Order number: ${order.number}` : `Αριθμός παραγγελίας: ${order.number}`,
    paid ? (en ? 'Your payment has been confirmed.' : 'Η πληρωμή σου επιβεβαιώθηκε.')
      : (en ? 'We have received your order. Payment confirmation is pending.' : 'Λάβαμε την παραγγελία σου. Εκκρεμεί η επιβεβαίωση πληρωμής.'),
    '', ...(order.items || []).map((item: any) => `${item.quantity} × ${(en && item.titleEn) || item.name} — ${money.format(item.quantity * item.price)}`),
    '', `${en ? 'Subtotal' : 'Υποσύνολο'}: ${money.format(order.subtotal)}`,
    `${en ? 'Shipping' : 'Μεταφορικά'} (${shipping}): ${money.format(order.shippingCost)}`,
    `${en ? 'Total' : 'Σύνολο'}: ${money.format(order.total)}`,
    `${en ? 'Payment method' : 'Τρόπος πληρωμής'}: ${payment}`,
    ...(order.locker ? [lockerLabel(order.locker)] : []), '', 'Aram Creations'
  ];
  const message = { to: email, subject: `${title} ${order.number} | Aram Creations`, text: lines.join('\n') };
  if (provider === 'gmail') {
    const sender = process.env.CUSTOMER_GMAIL_USER?.trim() || OWNER_EMAIL;
    return sendGmailReceipt(id, { ...message, sender });
  }
  const key = process.env.RESEND_API_KEY;
  const from = (process.env.CUSTOMER_ORDER_FROM || process.env.ORDER_NOTIFICATION_FROM || '').trim();
  if (!key || !from || /@resend\.dev$/i.test(from)) throw new Error('MAIL_CUSTOMER_SENDER_NOT_CONFIGURED');
  return deliverEmail(key, `customer-order-confirmation/${id}`, {
    ...message, from: `Aram Creations <${from}>`, to: [email],
  }, send);
}

type Audience = 'owner' | 'customer';
type MailSender = (id: string, payload: any, provider?: CustomerProvider) => Promise<string>;
const sendOwner: MailSender = (id, payload) => sendOrderEmail(id, payload);
const sendCustomer: MailSender = (id, payload, provider) => sendCustomerConfirmation(id, payload, fetch, provider);

async function notifyRecipient(db: Firestore, id: string, audience: Audience, send: MailSender) {
  const ref = db.doc(`orderNotifications/${id}`);
  const orderRef = db.doc(`orders/${id}`);
  const customer = audience === 'customer';
  const orderField = customer ? 'customerEmailNotification' : 'emailNotification';
  const fields = (patch: Record<string, unknown>) => customer
    ? Object.fromEntries(Object.entries(patch).map(([key, value]) => ['customerReceipt.' + key, value])) : patch;
  const claim = await db.runTransaction(async tx => {
    const data = (await tx.get(ref)).data();
    const delivery = customer ? data?.customerReceipt : data;
    const now = Date.now();
    if (!delivery || !['pending','awaiting_payment'].includes(delivery.state) || delivery.leaseUntil > now) return null;
    if (customer && delivery.nextAttemptAt > now) return null;
    const order = (await tx.get(orderRef)).data();
    if (!order) return null;
    if (order.status === 'cancelled' || (order.paymentMethod === 'stripe' && !['paid','shipped','delivered'].includes(order.status))) return null;
    // Old in-flight receipts used Resend. Retrying them must keep its idempotency key on the same provider.
    const missingSender = ['MAIL_CUSTOMER_SENDER_NOT_CONFIGURED', 'MAIL_GMAIL_NOT_CONFIGURED'].includes(delivery.error);
    let provider: CustomerProvider = 'resend';
    if (customer) {
      provider = missingSender || !delivery.firstAttemptAt ? customerProvider() : delivery.provider || 'resend';
    }
    if (delivery.gmailInFlight || (delivery.firstAttemptAt && now - delivery.firstAttemptAt > 23 * 3600000)) {
      tx.update(ref, fields({ state: 'review_required', error: 'MAIL_REVIEW_REQUIRED', ...(customer ? { nextAttemptAt: FieldValue.delete() } : {}) }));
      tx.update(orderRef, { [orderField]: 'review_required' });
      return null;
    }
    // Reuse the same provider payload through ambiguous timeouts.
    let payload = data.payload || {};
    if (!payload.customer) {
      const { number, total, subtotal, shippingCost, shippingMethod, paymentMethod, customer, items, status, locker, checkoutLocale } = order;
      payload = Object.fromEntries(Object.entries({ number, total, subtotal, shippingCost, shippingMethod, paymentMethod, customer, items, status, locker, checkoutLocale }).filter(([,v]) => v !== undefined));
    } else if (!delivery.firstAttemptAt) {
      payload = { ...payload, status: order.status };
    }
    const attempt = (delivery.attempts || 0) + 1;
    const leaseUntil = now + (provider === 'gmail' ? 120000 : 60000);
    tx.update(ref, { ...fields({ state: 'pending', attempts: attempt, firstAttemptAt: delivery.firstAttemptAt || now, leaseUntil,
      ...(customer ? { nextAttemptAt: leaseUntil, provider } : {}),
      ...(provider === 'gmail' ? { gmailInFlight: true } : {}) }), ...(!customer ? { payload } : {}) });
    return { payload, attempt, provider };
  });
  if (!claim) return;
  let result: Record<string, unknown>;
  try {
    const emailId = await send(id, claim.payload, claim.provider);
    result = { state: 'sent', emailId, sentAt: new Date().toISOString(), error: '', ...(customer ? { nextAttemptAt: FieldValue.delete() } : {}) };
  } catch (error) {
    const code = error instanceof Error && /^MAIL_[A-Z_0-9]+$/.test(error.message) ? error.message : 'MAIL_RETRY_PENDING';
    const uncertain = claim.provider === 'gmail' && ![
      'MAIL_GMAIL_NOT_CONFIGURED', 'MAIL_GMAIL_AUTH', 'MAIL_GMAIL_REJECTED', 'MAIL_GMAIL_CONNECTION', 'MAIL_CUSTOMER_ADDRESS_INVALID',
    ].includes(code);
    result = { state: uncertain ? 'review_required' : 'pending', error: code,
      ...(customer ? { nextAttemptAt: uncertain ? FieldValue.delete() : Date.now() + 10 * 60000 } : {}) };
  }
  await db.runTransaction(async tx => {
    const data = (await tx.get(ref)).data();
    const delivery = customer ? data?.customerReceipt : data;
    if (delivery?.state !== 'pending' || delivery.attempts !== claim.attempt) return;
    tx.update(ref, fields({ ...result, leaseUntil: 0, ...(claim.provider === 'gmail' ? { gmailInFlight: FieldValue.delete() } : {}) }));
    tx.update(orderRef, { [orderField]: result.state });
  });
}

export async function notifyOrder(db: Firestore, id: string, ownerSend = sendOwner, customerSend = sendCustomer) {
  await Promise.all([notifyRecipient(db, id, 'owner', ownerSend), notifyRecipient(db, id, 'customer', customerSend)]);
}

export async function retryNotifications(db: Firestore, ownerSend = sendOwner, customerSend = sendCustomer) {
  const queue = db.collection('orderNotifications');
  const [owners, customers] = await Promise.all([
    queue.where('state', '==', 'pending').limit(2).get(),
    queue.where('customerReceipt.nextAttemptAt', '<=', Date.now()).limit(10).get(),
  ]);
  for (const row of customers.docs) await notifyRecipient(db, row.id, 'customer', customerSend);
  for (const row of owners.docs) await notifyRecipient(db, row.id, 'owner', ownerSend);
}
