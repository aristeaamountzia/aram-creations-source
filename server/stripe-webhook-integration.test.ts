import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createStripeWebhookHandler } from '../netlify/functions/stripe-webhook';
import { notifyOrder } from './order-notifications';

if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')) {
  throw new Error('Set FIRESTORE_EMULATOR_HOST to the local emulator (127.0.0.1:port).');
}
const app = initializeApp({ projectId: 'demo-aram-qa' }, 'stripe-webhook-qa');
const db = getFirestore(app);
const secret = 'local-qa-webhook-fixture';
const completed: string = randomUUID();
const expired: string = randomUUID();
const sessions = new Map([
  [completed, { id: completed, client_reference_id: completed, status: 'open', payment_status: 'unpaid' }],
  [expired, { id: expired, client_reference_id: expired, status: 'expired', payment_status: 'unpaid' }]
]);
let notifications = 0;
let customerReceipts = 0;
const handler = createStripeWebhookHandler({
  connect: () => ({ db }),
  retrieve: async id => {
    assert.ok(sessions.has(id));
    return sessions.get(id);
  },
  notify: (database, id) => notifyOrder(database, id, async (_id, payload) => {
    assert.equal(payload.status, 'paid');
    assert.equal(Object.hasOwn(payload, 'subtotal'), false);
    notifications++;
    return 'local-mail-fixture';
  }, async () => { customerReceipts++; return 'qa-receipt'; }),
  secret: () => secret
});
const send = (type: string, id: string) => {
  const payload = JSON.stringify({ type, data: { object: { id, client_reference_id: id } } });
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
  return handler(new Request('http://127.0.0.1/api/stripe-webhook', {
    method: 'POST', body: payload, headers: { 'stripe-signature': `t=${timestamp},v1=${signature}` }
  }));
};
const order = (id: string) => db.doc(`orders/${id}`);
const item = (id: string) => db.doc(`jewelry/webhook-qa-${id}`);
const notification = (id: string) => db.doc(`orderNotifications/${id}`);

try {
  const batch = db.batch();
  for (const id of [completed, expired]) {
    batch.set(order(id), {
      number: `CODEX QA ${id.slice(0, 8)}`, total: 18, paymentMethod: 'stripe', status: 'waiting_payment', customerEmailNotification: 'awaiting_payment',
      stripeSessionId: id, items: [{ id: item(id).id, quantity: 1 }], history: [{ status: 'waiting_payment' }]
    });
    batch.set(item(id), { name: 'CODEX QA — Webhook stock', price: 18, stock: 0, status: 'Κρατημένο', checkoutReservations: { [id]: 1 } });
    batch.set(notification(id), { state: 'awaiting_payment', customerReceipt: { state: 'awaiting_payment' }, payload: {} });
  }
  await batch.commit();

  const unpaid = await send('checkout.session.completed', completed);
  assert.equal(unpaid.status, 200);
  assert.equal((await unpaid.json()).ignored, true);
  assert.equal((await order(completed).get()).data()?.status, 'waiting_payment');
  assert.equal(notifications, 0);
  assert.equal(customerReceipts, 0);

  Object.assign(sessions.get(completed)!, { payment_status: 'paid', status: 'complete', amount_total: 1800, currency: 'eur' });
  assert.equal((await send('checkout.session.completed', completed)).status, 200);
  assert.equal((await send('checkout.session.completed', completed)).status, 200);
  assert.equal((await send('checkout.session.async_payment_failed', completed)).status, 200);
  assert.deepEqual((await order(completed).get()).data()?.history.map(entry => entry.status), ['waiting_payment', 'paid']);
  assert.equal((await item(completed).get()).data()?.stock, 0);
  assert.equal((await item(completed).get()).data()?.status, 'Πουλήθηκε');
  assert.equal((await notification(completed).get()).data()?.state, 'sent');
  assert.equal(notifications, 1);

  assert.equal((await send('checkout.session.expired', expired)).status, 200);
  assert.equal((await send('checkout.session.expired', expired)).status, 200);
  assert.deepEqual((await order(expired).get()).data()?.history.map(entry => entry.status), ['waiting_payment', 'cancelled']);
  assert.equal((await item(expired).get()).data()?.stock, 1);
  assert.equal((await notification(expired).get()).exists, false);
  assert.equal(customerReceipts, 1);
  assert.equal(notifications, 1);
  console.log(JSON.stringify({ result: 'PASS', completedOrder: completed, expiredOrder: expired }));
} finally {
  await deleteApp(app);
}
