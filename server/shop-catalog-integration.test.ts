import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { deleteApp, initializeApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, doc, getDocFromServer, getDocsFromServer, setDoc } from 'firebase/firestore';
import type { createProductActions as ProductActionFactory } from '../src/components/backoffice/createProductActions';

const endpoint = /^127\.0\.0\.1:(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST || '');
if (!endpoint) throw new Error('Set FIRESTORE_EMULATOR_HOST to the local emulator (127.0.0.1:port).');

const app = initializeApp({ projectId: 'demo-aram-qa', apiKey: 'demo-key', appId: 'demo-app', storageBucket: 'demo-aram-qa.invalid' });
const { db } = await import('../src/firebase');
connectFirestoreEmulator(db, '127.0.0.1', Number(endpoint[1]), { mockUserToken: { sub: 'shop-catalog-qa', admin: true } });
const { createProductActions } = await import('../src/components/backoffice/createProductActions');
const { loadHistory } = await import('../src/lib/catalog-history');
const { publicJewelryRecord } = await import('../src/lib/public-catalog');

type Dependencies = Parameters<typeof ProductActionFactory>[0];
const name = `CODEX QA — Shop fixture ${randomUUID()}`;
const product = doc(collection(db, 'jewelry'));
const publicImage = '/qa-public.jpg';
const unspecifiedImage = '/qa-unspecified.jpg';
const privateImage = '/qa-private.jpg';
const noOp = () => {};
// These callbacks stand in for React state and notifications. Firestore writes use the real actions.
const state: Partial<Dependencies> = {
    isEditMode: true, isSaving: false, mediaPreparing: false,
    customStatuses: [], customCategories: [],
    rememberCustomValues: noOp, ensureShopCategoryOrder: async () => [],
    closeItemEditor: noOp, pushUndoAction: noOp, refreshSmartSuggestionsFromMain: async () => ({ description: '', colors: [], category: '', source: 'fixture' }),
};
const dependencies = new Proxy(state, {
    get(target, key) {
        if (key in target) return Reflect.get(target, key);
        if (typeof key === 'string' && key.startsWith('setForm')) {
            const field = key.slice(3);
            return (value: unknown) => Reflect.set(target, field[0].toLowerCase() + field.slice(1), value);
        }
        return noOp;
    }
}) as Dependencies;
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { removeItem: noOp } });
Object.defineProperty(globalThis, 'alert', { configurable: true, value: (message: string) => { throw new Error(message); } });
try {
    await setDoc(product, {
        name, category: 'Κολιέ', price: 20, status: 'Διαθέσιμο', stock: 1, isDeleted: true,
        imageUrl: publicImage, mediaList: [
            { url: publicImage, type: 'image', showInShop: true },
            { url: unspecifiedImage, type: 'image' },
            { url: privateImage, type: 'image', showInShop: false }
        ]
    });
    const reopened = async (): Promise<import('firebase/firestore').DocumentData> => ({ id: product.id, ...(await getDocFromServer(product)).data() });
    const original = await reopened();
    state.currentItem = original;
    createProductActions(dependencies).handleOpenEdit(original);
    state.formName = `${name} edited`;
    await createProductActions(dependencies).handleSaveItem({ preventDefault: noOp });
    const edited = await reopened();
    assert.equal(edited.name, state.formName);
    assert.equal(edited.isDeleted, true);
    assert.deepEqual(publicJewelryRecord(edited).images, [publicImage]);
    const history = await getDocsFromServer(collection(db, 'catalogHistory'));
    const entries = history.docs.filter(entry => entry.data().id === product.id);
    assert.equal(entries.length, 1);
    const revision = await loadHistory(db, entries[0].data());
    assert.equal(revision.after.name, state.formName);
    console.log(JSON.stringify({ result: 'PASS', archivedProduct: product.id, revision: entries[0].id }));
} finally {
    await deleteApp(app);
}
