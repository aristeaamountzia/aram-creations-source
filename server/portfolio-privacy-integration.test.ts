import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { deleteApp, initializeApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, deleteDoc, doc, getDocFromServer, getDocsFromServer, getFirestore, setDoc, updateDoc } from 'firebase/firestore';

const endpoint = /^127\.0\.0\.1:(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST || '');
const port = Number(endpoint?.[1]);
if (!endpoint || port < 1 || port > 65535) throw new Error('A loopback Firestore emulator is required.');

const config = { projectId: 'demo-aram-qa', apiKey: 'synthetic-qa-key', appId: 'synthetic-qa-app' };
const ownerApp = initializeApp(config, 'portfolio-rules-owner');
const visitorApp = initializeApp(config, 'portfolio-rules-visitor');
const owner = getFirestore(ownerApp);
const visitor = getFirestore(visitorApp);
connectFirestoreEmulator(owner, '127.0.0.1', port, { mockUserToken: { sub: 'synthetic-owner', admin: true } });
connectFirestoreEmulator(visitor, '127.0.0.1', port);

const id = `qa-portfolio-rules-${randomUUID()}`;
const ownerRecord = doc(owner, 'portfolio', id);
const visitorRecord = doc(visitor, 'portfolio', id);
const denied = { code: 'permission-denied' };
let created = false;
try {
  await setDoc(ownerRecord, { title: 'Synthetic QA work', isDeleted: false, deletedAt: null });
  created = true;
  assert.equal((await getDocFromServer(ownerRecord)).data()?.isDeleted, false);
  await assert.rejects(getDocFromServer(visitorRecord), denied);
  await updateDoc(ownerRecord, { isDeleted: true, deletedAt: '2026-12-08' });
  assert.equal((await getDocFromServer(ownerRecord)).data()?.isDeleted, true);
  await assert.rejects(getDocFromServer(visitorRecord), denied);
  await assert.rejects(getDocsFromServer(collection(visitor, 'portfolio')), denied);
  await updateDoc(ownerRecord, { isDeleted: false, deletedAt: null });
  assert.equal((await getDocFromServer(ownerRecord)).data()?.isDeleted, false);
  console.log('Portfolio rules: synthetic owner can create, archive and restore; anonymous raw reads are denied.');
} finally {
  try {
    if (created) await deleteDoc(ownerRecord);
  } finally {
    await Promise.all([deleteApp(ownerApp), deleteApp(visitorApp)]);
  }
}
