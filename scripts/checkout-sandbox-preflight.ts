// This process accepts a key only over a private stdin pipe. Never log provider
// responses, request headers, or exceptions that could contain credential data.
import assert from 'node:assert/strict';
import { requireStripeCheckoutKey } from '../server/stripe-service';
import { sendOrderEmail } from '../server/order-notifications';

const sandbox = 'acct_1UVBu2HhvB5Qrswi';
const localHost = '127.0.0.1:18381';
type Identity = { id?: string; livemode?: boolean };
type Read = (path: string, key: string) => Promise<Identity>;

function checkIsolation(host: string | undefined, mail: string | undefined) {
  if (host !== localHost || mail !== undefined) throw new Error('isolation');
}

async function verify(key: string, read: Read) {
  if (!/^rk_test_[a-zA-Z0-9]+$/.test(key)) throw new Error('restricted test key required');
  if ((await read('/v1/account', key)).id !== sandbox) throw new Error('sandbox account mismatch');
  if ((await read('/v1/balance', key)).livemode !== false) throw new Error('sandbox mode mismatch');
}

const stripeRead: Read = async (path, key) => {
  const response = await fetch('https://api.stripe.com' + path, {
    headers: { Authorization: 'Bearer ' + key }, redirect: 'error', signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Stripe identity read failed (HTTP ' + response.status + ')');
  return response.json();
};

async function main() {
  checkIsolation(process.env.FIRESTORE_EMULATOR_HOST, process.env.RESEND_API_KEY);
  // Exercise the real sender's disabled path before the isolated checkout
  // test injects its in-memory sender and verifies its notification count.
  await assert.rejects(sendOrderEmail('qa', {}, async () => { throw new Error('unexpected email transport'); }), /MAIL_NOT_CONFIGURED/);
  const endpoint = 'http://' + localHost + '/v1/projects/demo-aram-qa/databases/(default)/documents/orders';
  const response = await fetch(endpoint, { redirect: 'error', signal: AbortSignal.timeout(5000) });
  if (!response.ok || ((await response.json()).documents ?? []).length) throw new Error('expected fresh emulator');
  process.stdin.setEncoding('utf8');
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  process.env.STRIPE_SECRET_KEY = input;
  try {
    if (process.argv[2] === '--self-test') {
      assert.equal(requireStripeCheckoutKey(), 'rk_test_SyntheticOnly');
      const fixture = (id: string, livemode?: boolean): Read => async path => path === '/v1/account' ? { id } : { livemode };
      await verify(input, fixture(sandbox, false));
      await assert.rejects(verify(input, fixture('wrong', false)));
      await assert.rejects(verify(input, fixture(sandbox, true)));
      await assert.rejects(verify(input, fixture(sandbox)));
      await assert.rejects(verify('sk_test_fixture', fixture(sandbox, false)));
      assert.throws(() => checkIsolation('example.invalid:8080', undefined));
      assert.throws(() => checkIsolation(localHost, 'fixture'));
      console.log('PASS synthetic identity and isolation guards');
    } else {
      await verify(requireStripeCheckoutKey(), stripeRead);
      console.log('PASS restricted key belongs to the expected sandbox, livemode=false');
    }
  } finally {
    delete process.env.STRIPE_SECRET_KEY;
  }
}
main().catch(error => {
  // Only our own fixed diagnostics are safe to print.
  const message = String(error?.message);
  const safe = /^(sandbox (account|mode) mismatch|restricted test key required|Stripe identity read failed \(HTTP \d{3}\))$/.test(message);
  console.error(safe ? message : 'Sandbox preflight failed. No checkout started.');
  process.exitCode = 1;
});
