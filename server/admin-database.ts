import { hasAdminAccess } from './admin-claims';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { getStorage } from 'firebase-admin/storage';
import { firebaseCredentials } from './firebase-credentials';

export function adminDatabase() {
  const credentials = firebaseCredentials();
  const app = getApps().find(a => a.name === 'catalog-services') || initializeApp({ credential: cert(credentials), projectId: credentials.projectId, storageBucket: 'aramcreations-e1529.firebasestorage.app' }, 'catalog-services');
  return { db: getFirestore(app), auth: getAuth(app), bucket: getStorage(app).bucket() };
}

export async function requireAdmin(request: Request) {
  const services = adminDatabase();
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  const user = token ? await services.auth.verifyIdToken(token).catch(() => null) : null;
  const adminEmail = (process.env.ADMIN_EMAIL || 'aristeaamnta@gmail.com').toLowerCase();
  if (!hasAdminAccess(user, adminEmail)) throw new Error('ADMIN_REQUIRED');
  return services;
}
