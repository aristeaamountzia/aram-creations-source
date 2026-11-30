import { doc, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore';
import { stageHistory } from './catalog-history';
import { vintedImportIdentityKeys } from './vinted-import';

export function vintedImportProductId(item: Record<string, unknown>) {
    const key = vintedImportIdentityKeys(item).find(value => value.startsWith('listing:'));
    return key ? `vinted-${key.slice('listing:'.length)}` : null;
}

export async function saveVintedImport(db: Firestore, item: Record<string, unknown>) {
    const id = vintedImportProductId(item);
    if (!id) throw new Error('Δεν βρέθηκε έγκυρο αναγνωριστικό καταχώρησης Vinted.');
    const ref = doc(db, 'jewelry', id);
    return runTransaction(db, async transaction => {
        if ((await transaction.get(ref)).exists()) return { id, created: false };
        transaction.set(ref, { ...item, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        stageHistory(db, transaction, {
            type: 'ADD',
            id,
            name: item.name || 'Vinted προϊόν',
            message: 'Εισαγωγή από Vinted',
            timestamp: new Date().toISOString(),
            before: null,
            after: { ...item, id }
        });
        return { id, created: true };
    });
}
