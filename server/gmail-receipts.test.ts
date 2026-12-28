import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type AddressInfo } from 'node:net';
import { createTransport } from 'nodemailer';
import { sendGmailReceipt } from './gmail-receipts';

test('customer receipt travels through SMTP; Gmail settings stay server-side', async () => {
  let message = '';
  const server = createServer(socket => {
    socket.setEncoding('utf8');
    socket.write('220 localhost QA SMTP\r\n');
    let buffer = '', inData = false;
    socket.on('data', chunk => {
      buffer += chunk;
      let end: number;
      while ((end = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (inData && line !== '.') {
          message += line + '\n';
        } else if (line === '.') {
          inData = false;
          socket.write('250 queued\r\n');
        } else if (line === 'DATA') {
          inData = true;
          socket.write('354 send message\r\n');
        } else if (line === 'QUIT') {
          socket.end('221 bye\r\n');
        } else {
          socket.write('250 OK\r\n');
        }
      }
    });
  });
  const password = process.env.CUSTOMER_GMAIL_APP_PASSWORD;
  process.env.CUSTOMER_GMAIL_APP_PASSWORD = 'test only';
  try {
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    const id = await sendGmailReceipt('qa-order', {
      sender: 'shop@gmail.com', to: 'qa@example.invalid', subject: 'Order QA', text: 'Locker 4, postal code 15234',
    }, options => {
      assert.equal(options.host, 'smtp.gmail.com');
      assert.equal(options.port, 465);
      assert.equal(options.secure, true);
      assert.equal(options.auth.user, 'shop@gmail.com');
      return createTransport({ host: '127.0.0.1', port, secure: false, ignoreTLS: true });
    });
    assert.equal(id, '<aram-order-qa-order@gmail.com>');
    assert.match(message, /From: Aram Creations <shop@gmail\.com>/i);
    assert.match(message, /To: qa@example\.invalid/i);
    assert.match(message, /Locker 4, postal code 15234/);
    assert.doesNotMatch(message, /testonly/);
  } finally {
    if (password === undefined) delete process.env.CUSTOMER_GMAIL_APP_PASSWORD;
    else process.env.CUSTOMER_GMAIL_APP_PASSWORD = password;
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});

test('a disconnect after SMTP DATA requires review while an authentication denial can be retried', async () => {
  const prior = process.env.CUSTOMER_GMAIL_APP_PASSWORD;
  process.env.CUSTOMER_GMAIL_APP_PASSWORD = 'synthetic';
  const message = { sender: 'shop@gmail.com', to: 'qa@example.invalid', subject: 'QA', text: 'QA' };
  try {
    for (const [failure, expected] of [
      [{ code: 'ECONNECTION', command: 'CONN' }, /DELIVERY_UNCERTAIN/],
      [{ code: 'EAUTH', responseCode: 535 }, /GMAIL_AUTH/],
    ] as const) {
      await assert.rejects(sendGmailReceipt('qa', message, () => ({
        sendMail: async () => { throw failure; }, close() {},
      })), expected);
    }
  } finally {
    if (prior === undefined) delete process.env.CUSTOMER_GMAIL_APP_PASSWORD;
    else process.env.CUSTOMER_GMAIL_APP_PASSWORD = prior;
  }
});
