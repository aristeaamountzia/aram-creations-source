import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchBackup, waitForBackup } from '../src/lib/catalog-backup-request';

test('backup polling honours Retry-After without retrying a request to create a backup', async () => {
  const waits: number[] = [];
  let reads = 0;
  const wait = async (ms: number) => { waits.push(ms); };
  const send = async () => ++reads === 1 ? new Response(null, {status:429, headers:{'Retry-After':'4'}}) : new Response(null, {status:200});
  assert.equal((await fetchBackup('/api/catalog-backups?job=qa', {method:'GET'}, send, wait)).status, 200);
  assert.deepEqual(waits,[4000]);
  reads = 0;
  assert.equal((await fetchBackup('/api/catalog-backups', {method:'POST'}, send, wait)).status, 429);
  assert.equal(reads,1);
});

test('backup polling bounds retries and responds to cancellation', async () => {
  let reads = 0;
  const send = async () => { reads++; return new Response(null,{status:429}); };
  const delays: number[] = [];
  const response = await fetchBackup('/api/catalog-backups?job=qa', {}, send, async ms => { delays.push(ms); });
  assert.equal(response.status,429);
  assert.equal(reads,4);
  assert.deepEqual(delays,[4000,8000,16000]);
  const controller = new AbortController();
  const waiting = waitForBackup(5000,controller.signal);
  controller.abort();
  await assert.rejects(waiting,{name:'AbortError'});
});
