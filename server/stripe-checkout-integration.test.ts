import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { createOrdersHandler } from '../netlify/functions/orders';
import { notifyOrder } from './order-notifications';

if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')) {
    throw new Error('Set FIRESTORE_EMULATOR_HOST to the local emulator (127.0.0.1:port).');
}
const app = initializeApp({ projectId: 'demo-aram-qa' }, 'stripe-checkout-qa');
const db = getFirestore(app);
const productId = `stripe-qa-${randomUUID()}`;
const product = db.doc(`jewelry/${productId}`);
const cancelledId = randomUUID();
const paidId = randomUUID();
const originalFetch = globalThis.fetch;
const originalKey = process.env.STRIPE_SECRET_KEY;
process.env.STRIPE_SECRET_KEY = 'qa-fixture-not-a-real-key';

const checkoutPath = '/v1/checkout/sessions';
const sessions = new Map<string, { id: string; status: string; payment_status: string; client_reference_id: string; url: string }>();
const cancelTokens = new Map<string, string>();
let expiredCount = 0;
let notifications = 0;
let customerReceipts = 0;
// Every provider call is simulated. Unknown URLs fail closed.
globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin, 'https://api.stripe.com');
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer qa-fixture-not-a-real-key');
    if (url.pathname === checkoutPath && init?.method === 'POST') {
        const fields = new URLSearchParams(String(init.body));
        const orderId = fields.get('client_reference_id')!;
        assert.equal(fields.get('line_items[0][price_data][unit_amount]'), '2000');
        assert.equal(fields.get('line_items[1][price_data][unit_amount]'), '250');
        assert.equal(fields.get('locale'), 'en');
        assert.equal(new Headers(init.headers).get('idempotency-key'), `aram-checkout-${orderId}`);
        assert.equal(new URL(fields.get('success_url')!).pathname, '/en/');
        cancelTokens.set(orderId, new URL(fields.get('cancel_url')!).searchParams.get('cancel_token')!);
        const id = `cs_test_qa_${orderId}`;
        assert.ok(!sessions.has(id), 'Checkout retry attempted to create another Stripe session');
        const session = { id, status: 'open', payment_status: 'unpaid', client_reference_id: orderId, amount_total: 2250, currency: 'eur', url: `https://checkout.stripe.invalid/${id}` };
        sessions.set(id, session);
        return Response.json(session);
    }
    const match = /^\/v1\/checkout\/sessions\/([^/]+)(\/expire)?$/.exec(url.pathname);
    assert.ok(match, `Unexpected Stripe fixture request: ${url.pathname}`);
    const session = sessions.get(match[1]);
    assert.ok(session);
    if (match[2]) {
        assert.equal(init?.method, 'POST');
        assert.equal(session.status, 'open');
        expiredCount++;
        session.status = 'expired';
    }
    return Response.json(session);
};

const handler = createOrdersHandler(() => ({ db, auth: getAuth(app) }),
    (database, id) => notifyOrder(database, id, async () => { notifications++; return 'qa-email-fixture'; },
      async () => { customerReceipts++; return 'qa-customer-receipt'; }));
const payload = (id: string) => ({
    requestId: id, locale: 'en', expectedTotal: 22.5, locker: { id: '4' }, shippingMethod: 'boxnow', paymentMethod: 'stripe',
    items: [{ id: productId, quantity: 1 }],
    customer: { name: 'CODEX QA — Stripe checkout', email: 'test@example.invalid', phone: '6900000000',
        address: 'QA locker', city: 'QA', postalCode: '', notes: 'Local fixture only' }
});
const send = (body: unknown) => handler(new Request('http://127.0.0.1/api/orders', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:8888' },
    body: JSON.stringify(body)
}), { ip: productId });
const reopen = async (id: string) => (await db.doc(`orders/${id}`).get()).data()!;

try {
    await product.set({ name: 'CODEX QA — Stripe item', price: 20, stock: 1, status: 'Διαθέσιμο' });
    for (const missingKey of [undefined, '   ']) {
        if (missingKey === undefined) delete process.env.STRIPE_SECRET_KEY;
        else process.env.STRIPE_SECRET_KEY = missingKey;
        const unavailableId = randomUUID();
        const unavailable = await send(payload(unavailableId));
        assert.equal((await product.get()).data()?.stock, 1);
        assert.equal(unavailable.status, 503);
        assert.equal((await db.doc(`orders/${unavailableId}`).get()).exists, false);
        assert.equal((await db.doc(`orderNotifications/${unavailableId}`).get()).exists, false);
        assert.equal(sessions.size, 0);
        assert.equal(notifications, 0);
    }
    process.env.STRIPE_SECRET_KEY = 'qa-fixture-not-a-real-key';
    const first = await send(payload(cancelledId));
    assert.equal(first.status, 201);
    const checkout = await first.json();
    assert.match(checkout.checkoutUrl, /^https:\/\/checkout\.stripe\.invalid\//);
    assert.equal((await reopen(cancelledId)).status, 'waiting_payment');
    assert.equal((await product.get()).data()?.stock, 0);
    assert.equal(notifications, 0);
    assert.equal((await send(payload(cancelledId))).status, 201);
    const cancel = { action: 'cancel_unpaid', orderId: cancelledId, cancelToken: cancelTokens.get(cancelledId) };
    assert.equal((await send(cancel)).status, 200);
    assert.equal((await send(cancel)).status, 200);
    assert.equal(expiredCount, 1);
    assert.deepEqual((await reopen(cancelledId)).history.map(entry => entry.status), ['waiting_payment', 'cancelled']);
    assert.equal((await product.get()).data()?.stock, 1);

    assert.equal((await send(payload(paidId))).status, 201);
    const session = sessions.get(`cs_test_qa_${paidId}`)!;
    session.status = 'complete';
    session.payment_status = 'paid';
    for (let attempt = 0; attempt < 2; attempt++) {
        const retry = await send(payload(paidId));
        assert.equal(retry.status, 200);
        assert.equal((await retry.json()).order.status, 'paid');
    }
    assert.deepEqual((await reopen(paidId)).history.map(entry => entry.status), ['waiting_payment', 'paid']);
    assert.equal((await product.get()).data()?.stock, 0);
    assert.equal((await product.get()).data()?.status, 'Πουλήθηκε');
    assert.equal(notifications, 1);
    assert.equal(customerReceipts, 1);
    assert.equal(sessions.size, 2);
    console.log(JSON.stringify({ result: 'PASS', productId, cancelledId, paidId }));
} finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = originalKey;
    await deleteApp(app);
}
