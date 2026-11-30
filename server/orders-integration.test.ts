import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { createOrdersHandler } from '../netlify/functions/orders';
import { notifyOrder } from './order-notifications';

// Require a loopback Firestore emulator. The fixture sends no mail and never calls Stripe.
if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')) {
  throw new Error('Set FIRESTORE_EMULATOR_HOST to the local emulator (127.0.0.1:port).');
}
const app = initializeApp({ projectId: 'demo-aram-qa' }, 'order-integration');
const realDb = getFirestore(app);
const prefix = `checkout_test_${randomUUID().replaceAll('-', '')}_`;
const scopedDb = {
  doc: (path: string) => realDb.doc(prefix + path),
  collection: (path: string) => realDb.collection(prefix + path),
  runTransaction: realDb.runTransaction.bind(realDb),
};
const realAuth = getAuth(app);
// Token decoding is independently provided by Firebase; this fixture exercises authorized order transitions.
const fixtureAuth = Object.assign(Object.create(realAuth), {
  verifyIdToken: async (token: string) => token === 'fixture-admin' ? { uid: 'fixture-admin', admin: true } : null,
});
let sentCount = 0;
const handler = createOrdersHandler(() => ({ db: scopedDb as any, auth: fixtureAuth }), (db, id) => notifyOrder(db, id, async () => { sentCount++; return 'fixture-email'; }));
const first = randomUUID(), second = randomUUID();
const payload = (id: string) => ({ requestId: id, expectedTotal: 22.5, shippingMethod: 'boxnow', paymentMethod: 'iris', items: [{ id: 'fixture', quantity: 1 }], customer: { name: 'CODEX QA — Order verification', email: 'test@example.invalid', phone: '6900000000', address: 'Test 1', city: 'Test', postalCode: '', notes: 'Automated isolated verification' } });
const send = (method: string, body?: any, admin = false) => handler(new Request('http://127.0.0.1/api/orders', { method, headers: { 'content-type': 'application/json', ...(admin ? { authorization: 'Bearer fixture-admin' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }), { ip: prefix });
try {
  const product = scopedDb.doc('jewelry/fixture');
  await product.set({ name: 'CODEX QA — Order fixture', price: 20, stock: 1, status: 'Διαθέσιμο' });
  assert.equal((await send('GET')).status, 401);
  const attempts = await Promise.all([send('POST', payload(first)), send('POST', payload(second))]);
  assert.deepEqual(attempts.map(r => r.status).sort(), [201, 409]);
  const winner = attempts[0].status === 201 ? first : second;
  assert.equal((await scopedDb.doc('jewelry/fixture').get()).data()?.stock, 0);
  assert.equal((await send('POST', payload(winner))).status, 201);
  assert.equal((await scopedDb.collection('orders').get()).size, 1);
  assert.equal(sentCount, 1);
  assert.equal((await scopedDb.doc(`orderNotifications/${winner}`).get()).data()?.state, 'sent');
  await scopedDb.doc(`orderNotifications/${winner}`).set({ state: 'pending', payload: { number: 'TEST', total: 22.5 } });
  await notifyOrder(scopedDb as any, winner, async () => { throw new Error('MAIL_HTTP_429'); });
  assert.equal((await scopedDb.doc(`orderNotifications/${winner}`).get()).data()?.state, 'pending');
  await notifyOrder(scopedDb as any, winner, async () => 'fixture-retry');
  assert.equal((await scopedDb.doc(`orderNotifications/${winner}`).get()).data()?.state, 'sent');
  assert.equal((await scopedDb.doc('jewelry/fixture').get()).data()?.stock, 0);
  assert.equal((await send('PATCH', { id: winner, status: 'cancelled' }, true)).status, 200);
  assert.equal((await scopedDb.doc('jewelry/fixture').get()).data()?.stock, 1);
  assert.equal((await send('PATCH', { id: winner, status: 'cancelled' }, true)).status, 200);
  assert.equal((await scopedDb.doc('jewelry/fixture').get()).data()?.stock, 1);
  assert.equal((await send('PATCH', { id: winner, status: 'paid' }, true)).status, 409);
  const finished = randomUUID();
  const placed = await send('POST', payload(finished));
  assert.equal(placed.status, 201);
  const { order } = await placed.json();
  assert.equal(order.total, 22.5);
  assert.equal(order.shippingCost, 2.5);
  for (const status of ['waiting_payment', 'paid', 'shipped', 'delivered']) {
    const change = await send('PATCH', { id: finished, status, tracking: 'CODEX-QA-TRACKING' }, true);
    assert.equal(change.status, 200);
  }
  const reopened = await send('GET', undefined, true);
  assert.equal(reopened.status, 200);
  const orders = (await reopened.json()).orders;
  const cancelled = orders.find(order => order.id === winner);
  assert.deepEqual(cancelled.history.map(entry => entry.status), ['pending', 'cancelled']);
  const delivered = orders.find(order => order.id === finished);
  assert.equal(delivered.status, 'delivered');
  assert.equal(delivered.tracking, 'CODEX-QA-TRACKING');
  assert.deepEqual(delivered.history.map(entry => entry.status), ['pending', 'waiting_payment', 'paid', 'shipped', 'delivered']);
  const stock = (await product.get()).data();
  assert.equal(stock?.stock, 0);
  assert.equal(stock?.status, 'Πουλήθηκε');
  assert.equal(stock?.checkoutReservations?.[finished], undefined);
  assert.equal(sentCount, 2);
  console.log(JSON.stringify({ result: 'PASS', fixture: prefix, cancelled: winner, delivered: finished }));
} finally {
  await app.delete();
}
