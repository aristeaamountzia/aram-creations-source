import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { createOrdersHandler } from '../netlify/functions/orders';
import { notifyOrder, retryNotifications, sendOrderEmail } from './order-notifications';
import acsLockers from '../src/data/acs-lockers.json';
import boxLockers from '../src/data/boxnow-lockers.json';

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
let customerAttempts = 0;
const customerSend = async () => {
  customerAttempts++;
  if (customerAttempts === 1) throw new Error('MAIL_HTTP_429');
  return 'fixture-receipt';
};
const ownerSend = async () => { sentCount++; return 'fixture-email'; };
const handler = createOrdersHandler(() => ({ db: scopedDb as any, auth: fixtureAuth }), (db, id) => notifyOrder(db, id, ownerSend, customerSend));
const first = randomUUID(), second = randomUUID();
const payload = (id: string) => ({ requestId: id, expectedTotal: 22.5, locker: { id: '4' }, shippingMethod: 'boxnow', paymentMethod: 'iris', items: [{ id: 'fixture', quantity: 1 }], customer: { name: 'CODEX QA — Order verification', email: 'test@example.invalid', phone: '6900000000', address: 'Test 1', city: 'Test', postalCode: '', notes: 'Automated isolated verification' } });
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
  const outbox = scopedDb.doc(`orderNotifications/${winner}`);
  assert.equal((await outbox.get()).data()?.customerReceipt.state, 'pending');
  await outbox.update({ 'customerReceipt.nextAttemptAt': Date.now() - 1000 });
  await Promise.all([retryNotifications(scopedDb as any, ownerSend, customerSend), retryNotifications(scopedDb as any, ownerSend, customerSend)]);
  assert.equal((await outbox.get()).data()?.customerReceipt.state, 'sent');
  assert.equal(customerAttempts, 2);
  // SMTP can accept a message before the worker records success. A stale claim must never resend it.
  await outbox.update({
    'customerReceipt.state': 'pending', 'customerReceipt.provider': 'gmail',
    'customerReceipt.gmailInFlight': true, 'customerReceipt.leaseUntil': 0,
    'customerReceipt.nextAttemptAt': Date.now() - 1
  });
  await retryNotifications(scopedDb as any, ownerSend, customerSend);
  assert.equal((await outbox.get()).data()?.customerReceipt.state, 'review_required');
  assert.equal(customerAttempts, 2);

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
  for (const [method, point] of [['boxnow', boxLockers.find(r=>r.id==='4')!], ['acs-locker', acsLockers[0]]] as const) {
    await product.set({ name:'QA Locker', price:20, stock:1, status:'Διαθέσιμο' });
    const id = randomUUID();
    const fee = method==='boxnow' ? 2.5 : 4;
    const input = { ...payload(id), shippingMethod:method, expectedTotal:20+fee, locker:{id:point.id} };
    assert.equal((await send('POST', { ...input, locker:undefined })).status,400);
    let ownerMessage = '';
    const previousKey=process.env.RESEND_API_KEY;
    process.env.RESEND_API_KEY='qa-synthetic';
    try {
      const fixtureHandler=createOrdersHandler(()=>({db:scopedDb as any,auth:fixtureAuth}),
        (db, id)=>notifyOrder(db,id,(id,record)=>sendOrderEmail(id,record,async (_url,init)=>{
          ownerMessage=JSON.parse(String(init?.body)).text;
          return Response.json({id:'qa-only'});
        }),async ()=>'qa-customer'));
      const result=await fixtureHandler(new Request('http://127.0.0.1/api/orders',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(input)}),{ip:id});
      assert.equal(result.status,201);
      assert.deepEqual((await scopedDb.doc('orders/'+id).get()).data()?.locker,point);
      const adminRows=(await (await send('GET',undefined,true)).json()).orders;
      assert.deepEqual(adminRows.find((r:any)=>r.id===id).locker,point);
      for (const field of Object.values(point)) assert.ok(ownerMessage.includes(field),field);
      console.log('QA checkout, admin order and owner email:',method,JSON.stringify(point));
    } finally { if(previousKey===undefined)delete process.env.RESEND_API_KEY;else process.env.RESEND_API_KEY=previousKey; }
  }
  console.log(JSON.stringify({ result: 'PASS', fixture: prefix, cancelled: winner, delivered: finished }));
} finally {
  await deleteApp(app);
}
