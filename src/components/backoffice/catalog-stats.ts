import { isAvailableItem, isUnavailableItem, getEffectiveQty } from './catalog-config';
import { inventoryStock, isArchivedJewelry, isSoldItem } from '../../lib/stock-edit';
import { moneyFromCents, moneyToCents } from '../../lib/money';

export type CatalogStatsFilter = 'all' | 'available' | 'unavailable' | 'sold' | 'archived';

export function calculateDashboardStats(jewelryList: any[], statsFilter: CatalogStatsFilter) {
    let count = 0;
    let valueCents = 0;
    let profitCents = 0;
    let valueIsComplete = true;
    let profitIsComplete = true;

    jewelryList.forEach(item => {
        if (isArchivedJewelry(item)) return;
        if (statsFilter === 'available' && !isAvailableItem(item)) return;
        if (statsFilter === 'unavailable' && !isUnavailableItem(item)) return;
        if (statsFilter === 'sold' && !isSoldItem(item)) return;

        const qty = statsFilter === 'available' ? inventoryStock(item) : getEffectiveQty(item);
        const price = moneyToCents(item.price);
        const cost = moneyToCents(item.cost);
        count += qty;
        if (!Number.isSafeInteger(price) || price < 0 || !Number.isSafeInteger(price * qty) || !Number.isSafeInteger(valueCents + price * qty)) {
            valueIsComplete = false;
            profitIsComplete = false;
        } else {
            valueCents += price * qty;
        }

        // A missing/zero cost means the editor has no recorded material cost.
        // Do not report revenue as profit for those items.
        if (!valueIsComplete || !Number.isSafeInteger(price) || !Number.isSafeInteger(cost) || cost <= 0 || !Number.isSafeInteger(profitCents + (price - cost) * qty)) {
            profitIsComplete = false;
        } else {
            profitCents += (price - cost) * qty;
        }
    });

    return {
        count,
        value: valueIsComplete ? moneyFromCents(valueCents) : null,
        profit: profitIsComplete ? moneyFromCents(profitCents) : null,
    };
}
