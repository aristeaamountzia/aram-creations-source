import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { app } from './firebase';

export const auth = getAuth(app);

const emulatorState = globalThis as typeof globalThis & { __aramFirebaseAuthEmulatorConnected?: boolean };
const viteEnv = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
if (viteEnv.VITE_FIREBASE_EMULATORS === 'true' && !emulatorState.__aramFirebaseAuthEmulatorConnected) {
  const host = viteEnv.VITE_FIREBASE_EMULATOR_HOST || '127.0.0.1';
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
  emulatorState.__aramFirebaseAuthEmulatorConnected = true;
}
