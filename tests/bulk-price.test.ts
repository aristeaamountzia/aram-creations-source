import assert from 'node:assert/strict';
import test from 'node:test';
import { adjustedBulkPriceCents, bulkPriceCents } from '../src/lib/bulk-price';

test('bulk prices use checkout cents and reject invalid input', () => {
    assert.equal(bulkPriceCents('1.005'), 101);
    assert.equal(bulkPriceCents('0'), 0);
    for (const value of ['0x10', '-0.001', '', Infinity, true, null]) {
        assert.ok(Number.isNaN(bulkPriceCents(value)));
    }
});

test('fixed and percentage bulk adjustments preserve cent precision', () => {
    assert.equal(adjustedBulkPriceCents(2200, 1, 'fixed_increase'), 2201);
    assert.equal(adjustedBulkPriceCents(2200, 1, 'fixed_decrease'), 2199);
    assert.equal(adjustedBulkPriceCents(1005, 1000, 'percent_increase'), 1106);
    assert.equal(adjustedBulkPriceCents(1005, 1000, 'percent_decrease'), 905);
    assert.equal(adjustedBulkPriceCents(1005, 12000, 'percent_decrease'), 0);
    assert.ok(Number.isNaN(adjustedBulkPriceCents(Number.MAX_SAFE_INTEGER, 1, 'fixed_increase')));
});
