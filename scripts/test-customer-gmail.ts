import { randomUUID } from 'node:crypto';
import { OWNER_EMAIL, sendCustomerConfirmation } from '../server/order-notifications';
import lockers from '../src/data/boxnow-lockers.json';

// Send one labelled receipt to the owner without creating an order or charging a card.
if (!process.env.CUSTOMER_GMAIL_APP_PASSWORD) throw new Error('MAIL_GMAIL_NOT_CONFIGURED');
const id = randomUUID();
const reference = 'ARAM-QA-' + id.slice(0, 8);
try {
  await sendCustomerConfirmation(id, {
    number: reference, customer: { email: OWNER_EMAIL }, checkoutLocale: 'el', status: 'paid',
    paymentMethod: 'stripe', shippingMethod: 'boxnow', locker: lockers.find(row => row.id === '4'),
    items: [{ name: 'Δοκιμή επιβεβαίωσης email — εικονικό προϊόν', quantity: 1, price: 18 }],
    subtotal: 18, shippingCost: 2.5, total: 20.5,
  }, fetch, 'gmail');
  console.log(`Gmail accepted test receipt ${reference} for ${OWNER_EMAIL}.`);
} catch (error) {
  console.error(`Test ${reference}: ${error instanceof Error && /^MAIL_[A-Z_]+$/.test(error.message) ? error.message : 'MAIL_TEST_FAILED'}`);
  process.exitCode = 1;
}
