import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldRequestHeroScene } from '../src/lib/hero-scene';

test('public heroes request their 3D scene by default', () => {
  assert.equal(shouldRequestHeroScene(null, false, false), true);
});

test('Back Office previews only request their 3D scene while visible', () => {
  assert.equal(shouldRequestHeroScene(null, true, false), false);
  assert.equal(shouldRequestHeroScene(null, true, true), true);
});

test('an explicit viewer choice can close and retry the 3D scene', () => {
  assert.equal(shouldRequestHeroScene(false, false, true), false);
  assert.equal(shouldRequestHeroScene(true, false, false), true);
});
