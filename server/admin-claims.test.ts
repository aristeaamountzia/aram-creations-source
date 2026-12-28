import assert from 'node:assert/strict';
import test from 'node:test';
import { hasAdminAccess } from './admin-claims';

test('email-based admin access requires a verified matching address', () => {
  const email = 'owner@example.test';
  assert.equal(hasAdminAccess({ email }, email), false);
  assert.equal(hasAdminAccess({ email, email_verified: false }, email), false);
  assert.equal(hasAdminAccess({ email, email_verified: true }, 'other@example.test'), false);
  assert.equal(hasAdminAccess({ email, email_verified: true }, email.toUpperCase()), true);
  assert.equal(hasAdminAccess({ admin: true }, email), true);
  assert.equal(hasAdminAccess(null, email), false);
});
