import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, collection, doc, getDocFromServer, getDocsFromServer, query, where } from 'firebase/firestore';
import type { createPortfolioActions as PortfolioActionFactory } from '../src/components/portfolio/createPortfolioActions';
import type { PortfolioRecord } from '../src/components/portfolio/portfolio-model';

const endpoint = /^127\.0\.0\.1:(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST || '');
if (!endpoint) throw new Error('Set FIRESTORE_EMULATOR_HOST to the local emulator (127.0.0.1:port).');

const app = initializeApp({ projectId: 'demo-aram-qa', apiKey: 'demo-key', appId: 'demo-app' });
const { db } = await import('../src/firebase');
connectFirestoreEmulator(db, '127.0.0.1', Number(endpoint[1]), { mockUserToken: { sub: 'portfolio-qa', admin: true } });
const { createPortfolioActions } = await import('../src/components/portfolio/createPortfolioActions');
const { loadHistory } = await import('../src/lib/catalog-history');
const { mergePublicPortfolio } = await import('../src/lib/public-seo');

type Dependencies = Parameters<typeof PortfolioActionFactory>[0];
const noOp = () => {};
const title = `CODEX QA — Portfolio ${randomUUID()}`;
const dependencies: Dependencies = {
  allItems: [], items: [], statsFilter: 'active', reordering: false, saving: false, uploading: false,
  formBaseline: { current: null }, pendingUploads: { current: new Map() }, selectedItems: [],
  setDraggedId: noOp, setOrderMessage: noOp, setReordering: noOp, setAiSuggestion: noOp,
  setEditorTab: noOp, setForm: noOp, setVideoProgress: noOp, setSaving: noOp, setSelectedIds: noOp,
  setError: message => { if (message) throw new Error(String(message)); },
  discardPendingUpload: async () => {},
  form: {
    id: '',
    title, titleEn: '', descriptionEn: '', mediumEn: '', category: 'sculpture', year: '', medium: '',
    dimensions: '', origin: '', status: 'Διαθέσιμο', description: '', detailsText: '', featured: false,
    inquiryOnly: true, mediaList: [{ url: '/qa-fixture.png', type: 'image' }]
  },
};
const event = { preventDefault: noOp } as Parameters<ReturnType<typeof createPortfolioActions>['save']>[0];
Object.defineProperty(globalThis, 'window', { configurable: true, value: { confirm: () => true, dispatchEvent: noOp } });
try {
  await createPortfolioActions(dependencies).save(event);
  const matches = await getDocsFromServer(query(collection(db, 'portfolio'), where('title', '==', title)));
  assert.equal(matches.size, 1);
  const ref = doc(db, 'portfolio', matches.docs[0].id);
  const reopened = async () => ({ ...(await getDocFromServer(ref)).data(), id: ref.id } as PortfolioRecord);
  const created = await reopened();
  assert.equal(created.isDeleted, false);
  await createPortfolioActions(dependencies).remove(created);
  const archived = await reopened();
  assert.equal(archived.isDeleted, true);
  assert.ok(archived.deletedAt);

  const form = { ...dependencies.form!, id: ref.id, title: `${title} edited in archive` };
  await createPortfolioActions({ ...dependencies, form, formBaseline: { current: archived } }).save(event);
  const edited = await reopened();
  assert.equal(edited.title, form.title);
  assert.equal(edited.isDeleted, true, 'Saving artwork details must preserve its archived state');
  assert.deepEqual(edited.deletedAt, archived.deletedAt);
  assert.equal(mergePublicPortfolio([], [edited]).length, 0);

  await createPortfolioActions(dependencies).restore(edited);
  const restored = await reopened();
  assert.equal(restored.isDeleted, false);
  assert.equal(restored.deletedAt, null);
  assert.equal(mergePublicPortfolio([], [restored]).length, 1);
  await createPortfolioActions(dependencies).remove(restored);
  assert.equal((await reopened()).isDeleted, true);

  const history = await getDocsFromServer(query(collection(db, 'catalogHistory'), where('id', '==', ref.id)));
  assert.equal(history.size, 5);
  const revisions = await Promise.all(history.docs.map(entry => loadHistory(db, entry.data())));
  assert.ok(revisions.some(entry => entry.before?.isDeleted && entry.after?.isDeleted && entry.after.title === form.title));
  console.log(JSON.stringify({ result: 'PASS', archivedArtwork: ref.id, revisions: history.size }));
} finally {
  await deleteApp(app);
}
