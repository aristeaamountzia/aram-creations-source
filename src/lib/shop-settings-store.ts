import { doc, runTransaction, type Firestore } from 'firebase/firestore';
import { stageHistory } from './catalog-history';
import { mergeSettings } from './settings-changes';

export async function saveShopSettingsChanges(db: Firestore, changes: Record<string, unknown>) {
    const ref = doc(db, 'settings', 'shop');
    await runTransaction(db, async transaction => {
        const before = (await transaction.get(ref)).data() || {};
        transaction.set(ref, changes, { merge: true });
        stageHistory(db, transaction, {
            type: 'SETTINGS_UPDATE',
            id: 'settings/shop',
            name: 'Ρυθμίσεις Συστήματος',
            message: 'Ενημέρωση ρυθμίσεων συστήματος και εμφάνισης.',
            collection: 'settings',
            timestamp: new Date().toISOString(),
            before,
            after: mergeSettings(before, changes)
        });
    });
}
