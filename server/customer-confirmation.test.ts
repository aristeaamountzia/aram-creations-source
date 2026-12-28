import test from 'node:test';
import assert from 'node:assert/strict';
import { sendCustomerConfirmation } from './order-notifications';

test('customer receives a localized receipt with the saved totals, quantities and independent provider key', async () => {
  const keys = ['RESEND_API_KEY', 'CUSTOMER_ORDER_FROM', 'ORDER_NOTIFICATION_FROM', 'CUSTOMER_MAIL_PROVIDER'] as const;
  const prior = keys.map(key => process.env[key]);
  process.env.CUSTOMER_MAIL_PROVIDER = 'resend';
  process.env.RESEND_API_KEY = 'synthetic-mail-test';
  process.env.CUSTOMER_ORDER_FROM = 'orders@example.test';
  try {
    const order = {
      customer: { email: 'shopper@example.test' }, number: 'QA-1', items: [{name:'Άνθος',titleEn:'Flower',quantity:2,price:8}],
      subtotal:16, shippingCost:2.5, total:18.5, shippingMethod:'boxnow', checkoutLocale:'en', paymentMethod:'stripe'
    };
    for (const locale of ['en','el']) {
      const en = locale === 'en';
      const send: typeof fetch = async (_url, init) => {
        const message = JSON.parse(String(init?.body));
        assert.deepEqual(message.to, ['shopper@example.test']);
        assert.equal(new Headers(init?.headers).get('idempotency-key'), 'customer-order-confirmation/order-id');
        assert.match(message.subject, en ? /Order confirmation QA-1/ : /Επιβεβαίωση παραγγελίας QA-1/);
        assert.match(message.text, en ? /2 × Flower/ : /2 × Άνθος/);
        assert.match(message.text, en ? /Total: €18.50/ : /Σύνολο: 18,50/);
        assert.match(message.text, en ? /payment has been confirmed/ : /Εκκρεμεί η επιβεβαίωση πληρωμής/);
        assert.doesNotMatch(message.text, /#admin|cancel_token|Back Office/);
        return Response.json({ id: 'qa-provider-id' });
      };
      assert.equal(await sendCustomerConfirmation('order-id', { ...order, checkoutLocale:locale, paymentMethod:en?'stripe':'bank' }, send), 'qa-provider-id');
    }
    process.env.CUSTOMER_ORDER_FROM='onboarding@resend.dev';
    await assert.rejects(sendCustomerConfirmation('id',order,()=>{throw new Error('unexpected transport');}), /SENDER_NOT_CONFIGURED/);
  } finally {
    keys.forEach((key,i)=>{ if(prior[i]===undefined) delete process.env[key]; else process.env[key]=prior[i]; });
  }
});
