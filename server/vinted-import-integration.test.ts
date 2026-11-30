import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { deleteApp, initializeApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, doc, getDocFromServer, getDocsFromServer, getFirestore, query, updateDoc, where } from 'firebase/firestore';
import { loadHistory } from '../src/lib/catalog-history';
import { saveVintedImport } from '../src/lib/vinted-import-store';

const endpoint = /^127\.0\.0\.1:(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST || '');
if (!endpoint) throw new Error('Set FIRESTORE_EMULATOR_HOST to the local emulator (127.0.0.1:port).');

const config = { projectId: 'demo-aram-qa', apiKey: 'demo-key', appId: 'demo-app' };
const apps = [initializeApp(config, 'vinted-tab-a'), initializeApp(config, 'vinted-tab-b')];
const clients = apps.map((app, index) => {
    const db = getFirestore(app);
    connectFirestoreEmulator(db, '127.0.0.1', Number(endpoint[1]), { mockUserToken: { sub: `vinted-qa-${index}`, admin: true } });
    return db;
});
const [db, otherTab] = clients;
const sourceId = String(randomInt(10_000_000_000, 99_999_999_999));
const id = `vinted-${sourceId}`;
const listing = {
    name: 'CODEX QA — Vinted import', price: 19.5, status: 'Διαθέσιμο', stock: 1,
    sourcePlatform: 'vinted', sourceId, sourceUrl: `https://www.vinted.gr/items/${sourceId}-fixture`,
    mediaList: [{ url: 'https://images1.vinted.net/t/qa-fixture.jpg', type: 'image', showInShop: true }]
};

try {
    const results = await Promise.all([
        saveVintedImport(db, listing),
        saveVintedImport(otherTab, { ...listing, name: 'CODEX QA — corrected preview', price: 21 }),
    ]);
    assert.equal(results.filter(result => result.created).length, 1);
    assert.deepEqual(results.map(result => result.id), [id, id]);
    const record = doc(otherTab, 'jewelry', id);
    const original = (await getDocFromServer(record)).data()!;
    assert.equal(original.price, results[0].created ? 19.5 : 21);
    const history = query(collection(otherTab, 'catalogHistory'), where('id', '==', id));
    const entries = await getDocsFromServer(history);
    assert.equal(entries.size, 1);
    const revision = await loadHistory(otherTab, entries.docs[0].data());
    assert.deepEqual(revision.after.mediaList, original.mediaList);
    assert.equal(revision.after.price, original.price);
    await updateDoc(record, { isDeleted: true });
    assert.deepEqual(await saveVintedImport(db, { ...listing, name: 'CODEX QA — retry' }), { id, created: false });
    const reopened = (await getDocFromServer(record)).data()!;
    assert.equal(reopened.isDeleted, true);
    assert.equal(reopened.name, original.name);
    assert.equal((await getDocsFromServer(history)).size, 1);
    console.log(JSON.stringify({ result: 'PASS', archivedProduct: id, importRevision: entries.docs[0].id }));
} finally {
    await Promise.all(apps.map(app => deleteApp(app)));
}
