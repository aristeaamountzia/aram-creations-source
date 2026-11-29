import { connectStorageEmulator, getStorage } from 'firebase/storage';
import { app } from './firebase';

export const storage = getStorage(app);

const emulatorState = globalThis as typeof globalThis & { __aramFirebaseStorageEmulatorConnected?: boolean };
const viteEnv = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
if (viteEnv.VITE_FIREBASE_EMULATORS === 'true' && !emulatorState.__aramFirebaseStorageEmulatorConnected) {
  const host = viteEnv.VITE_FIREBASE_EMULATOR_HOST || '127.0.0.1';
  connectStorageEmulator(storage, host, 9199);
  emulatorState.__aramFirebaseStorageEmulatorConnected = true;
}
