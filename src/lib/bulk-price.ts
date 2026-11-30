import { moneyToCents } from './money';

export function bulkPriceCents(value: unknown) {
    const cents = moneyToCents(value);
    return Number.isSafeInteger(cents) && Number(value) >= 0 ? cents : Number.NaN;
}

export function adjustedBulkPriceCents(price: number, adjustment: number, mode: string) {
    if (![price, adjustment].every(Number.isSafeInteger) || price < 0 || adjustment <= 0) return Number.NaN;
    const base = BigInt(price);
    const amount = BigInt(adjustment);
    let next: bigint;
    switch (mode) {
        case 'fixed_increase': next = base + amount; break;
        case 'fixed_decrease': next = base - amount; break;
        case 'percent_increase': next = (base * (10000n + amount) + 5000n) / 10000n; break;
        case 'percent_decrease': next = (base * (10000n - amount) + 5000n) / 10000n; break;
        default: return Number.NaN;
    }
    const cents = Number(next < 0n ? 0n : next);
    return Number.isSafeInteger(cents) ? cents : Number.NaN;
}
