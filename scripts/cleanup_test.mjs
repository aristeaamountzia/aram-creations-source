import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')) {
  throw new Error('This fixture cleanup requires a loopback Firestore emulator.');
}
const app = initializeApp({ projectId: 'demo-aram-qa' }, 'cleanup');
const db = getFirestore(app);

const testOrderId = "77777777-1234-4234-8234-1234567890aa";
const productId = "0688CEqpVUNrYL78OUeb";

console.log('Cleaning up test order:', testOrderId);
const batch = db.batch();
batch.delete(db.doc(`orders/${testOrderId}`));
batch.delete(db.doc(`orderNotifications/${testOrderId}`));
batch.update(db.doc(`jewelry/${productId}`), {
  stock: 1,
  status: 'Διαθέσιμο',
  [`checkoutReservations.${testOrderId}`]: FieldValue.delete()
});
await batch.commit();

console.log('Restored product', productId, 'to Διαθέσιμο, stock: 1');

