import assert from 'node:assert/strict';
import { deleteApp, initializeApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, doc, getDocFromServer, getDocsFromServer, getFirestore, query, where } from 'firebase/firestore';
import { saveShopSettingsChanges } from '../src/lib/shop-settings-store';
import { loadHistory } from '../src/lib/catalog-history';
import { pickHeroSnapshot } from '../src/lib/hero-media';
import { settingsChanges } from '../src/lib/settings-changes';

const endpoint = /^127\.0\.0\.1:(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST || '');
if (!endpoint) throw new Error('Set FIRESTORE_EMULATOR_HOST to the local emulator (127.0.0.1:port).');

const config = { projectId: 'demo-aram-qa', apiKey: 'demo-key', appId: 'demo-app' };
const admin = initializeApp(config, 'settings-qa-admin');
const publicApp = initializeApp(config, 'settings-qa-public');
const db = getFirestore(admin);
const publicDb = getFirestore(publicApp);
const port = Number(endpoint[1]);
connectFirestoreEmulator(db, '127.0.0.1', port, { mockUserToken: { sub: 'settings-qa', admin: true } });
connectFirestoreEmulator(publicDb, '127.0.0.1', port);

const first = 'https://qa.example.invalid/shop-hero-first.jpg';
const second = 'https://qa.example.invalid/shop-hero-replacement.jpg';
const settingsRef = doc(publicDb, 'settings', 'shop');
const historyQuery = query(collection(db, 'catalogHistory'), where('id', '==', 'settings/shop'));

try {
    const before = (await getDocFromServer(settingsRef)).data() || {};
    await assert.rejects(saveShopSettingsChanges(publicDb, { heroImageUrl: first }), { code: 'permission-denied' });
    assert.deepEqual((await getDocFromServer(settingsRef)).data() || {}, before);
    const oldHistory = new Set((await getDocsFromServer(historyQuery)).docs.map(entry => entry.id));
    let current = before;
    for (const heroImageUrl of [first, second, '']) {
        const changes = settingsChanges(current, { ...current, heroImageUrl });
        assert.deepEqual(changes, { heroImageUrl });
        await saveShopSettingsChanges(db, changes);
        current = (await getDocFromServer(settingsRef)).data()!;
        assert.deepEqual(current, { ...before, heroImageUrl });
        assert.equal(pickHeroSnapshot(current).heroImageUrl, heroImageUrl);
    }
    const rows = (await getDocsFromServer(historyQuery)).docs.filter(entry => !oldHistory.has(entry.id));
    const revisions = await Promise.all(rows.map(entry => loadHistory(db, entry.data())));
    assert.equal(rows.length, 3);
    assert.ok(revisions.some(entry => entry.before.heroImageUrl === first && entry.after.heroImageUrl === second));
    assert.ok(revisions.some(entry => entry.before.heroImageUrl === second && entry.after.heroImageUrl === ''));
    console.log(JSON.stringify({ result: 'PASS', fixture: 'demo-aram-qa/settings/shop', revisionIds: rows.map(entry => entry.id) }));
} finally {
    await Promise.all([deleteApp(admin), deleteApp(publicApp)]);
}
