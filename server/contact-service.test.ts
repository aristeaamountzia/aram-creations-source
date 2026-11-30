import assert from 'node:assert/strict';
import test from 'node:test';
import { sendContactEmail } from './contact-service';

test('contact email escapes submitted HTML and keeps subject fields on one line', async (t) => {
  const previousKey = process.env.RESEND_API_KEY;
  process.env.RESEND_API_KEY = 'offline-test-key';
  t.after(() => {
    if (previousKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previousKey;
  });

  let payload: Record<string, any> | undefined;
  const result = await sendContactEmail({
    name: '<img src=x onerror="alert(1)"> & Customer',
    email: 'qa+&test@example.test',
    interest: '<script>alert(1)</script>\r\nBcc: attacker@example.test',
    message: '</div><img src=x onerror="alert(1)">&',
  }, async (input, init) => {
    assert.equal(input, 'https://api.resend.com/emails');
    payload = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ id: 'offline-test-id' }), { status: 200 });
  });

  assert.deepEqual(result, { id: 'offline-test-id' });
  assert.ok(payload);
  assert.doesNotMatch(payload.subject, /[\r\n]/);
  assert.match(payload.subject, /Bcc: attacker@example\.test/);
  assert.match(payload.html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt; &amp; Customer/);
  assert.match(payload.html, /mailto:qa\+&amp;test@example\.test/);
  assert.match(payload.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt; Bcc: attacker@example\.test/);
  assert.match(payload.html, /&lt;\/div&gt;&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;&amp;/);
  assert.doesNotMatch(payload.html, /<img src=x onerror=/i);
  assert.doesNotMatch(payload.html, /<script>/i);
});

test('contact messages that exceed the bound are rejected before calling the email provider', async (t) => {
  const previousKey = process.env.RESEND_API_KEY;
  process.env.RESEND_API_KEY = 'offline-test-key';
  t.after(() => {
    if (previousKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previousKey;
  });

  let providerCalled = false;
  await assert.rejects(sendContactEmail({
    name: 'QA',
    email: 'qa@example.test',
    message: 'x'.repeat(5001),
  }, async () => {
    providerCalled = true;
    return new Response('{}', { status: 200 });
  }), /5\.000/);
  assert.equal(providerCalled, false);
});
