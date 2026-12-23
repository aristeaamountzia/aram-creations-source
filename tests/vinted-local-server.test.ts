import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LOCAL_VINTED_BASE,
  LOCAL_VINTED_START_MESSAGE,
  isHostedAdminLocation,
  resolveVintedApiBase,
} from '../src/lib/vinted-local-server';

test('hosted Back Office is detected, local origins are not', () => {
  assert.equal(isHostedAdminLocation({ protocol: 'https:', hostname: 'aramcreationsofficial.netlify.app' }), true);
  assert.equal(isHostedAdminLocation({ protocol: 'http:', hostname: 'localhost' }), false);
  assert.equal(isHostedAdminLocation({ protocol: 'http:', hostname: '127.0.0.1' }), false);
  assert.equal(isHostedAdminLocation({ protocol: 'file:', hostname: '' }), false);
});

test('hosted Back Office explains how to start the local server when it is off', async () => {
  await assert.rejects(
    resolveVintedApiBase(
      { protocol: 'https:', hostname: 'example.netlify.app' },
      async () => { throw new TypeError('fetch failed'); },
    ),
    (error: Error) => error.message === LOCAL_VINTED_START_MESSAGE,
  );
});

test('hosted Back Office uses the local server when it answers', async () => {
  const base = await resolveVintedApiBase(
    { protocol: 'https:', hostname: 'aramcreationsofficial.netlify.app' },
    async () => new Response('{"status":"ok"}', { status: 200 }),
  );
  assert.equal(base, LOCAL_VINTED_BASE);
});

test('local Back Office stays same-origin', async () => {
  const base = await resolveVintedApiBase({ protocol: 'http:', hostname: 'localhost' });
  assert.equal(base, '');
});
