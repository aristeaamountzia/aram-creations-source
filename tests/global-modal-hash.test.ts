import assert from 'node:assert/strict';
import test from 'node:test';
import { globalModalForHash } from '../src/lib/global-modal-hash';

test('recognized modal hashes select one modal and other hashes leave state unchanged', () => {
  assert.deepEqual(['#terms', '#contact', '#about', '#terms'].map(globalModalForHash), ['terms', 'contact', 'about', 'terms']);
  for (const hash of ['', '#portfolio/item', '#portfolio', '#admin']) assert.equal(globalModalForHash(hash), null);
  assert.equal(globalModalForHash('#artist-profile'), 'about');
  assert.equal(globalModalForHash('#privacy'), 'privacy');
  assert.equal(globalModalForHash('#returns'), 'returns');
});
