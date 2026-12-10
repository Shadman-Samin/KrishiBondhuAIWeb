import { initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";

const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN;
const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
const appId = import.meta.env.VITE_FIREBASE_APP_ID;

export const isFirebaseConfigured = Boolean(apiKey && authDomain && projectId && appId);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;

export function getFirebaseAuth(): Auth {
  if (!isFirebaseConfigured) throw new Error("Firebase authentication is not configured");
  if (!app) {
    app = initializeApp({ apiKey, authDomain, projectId, appId });
  }
  if (!auth) {
    auth = getAuth(app);
    const emulatorUrl = import.meta.env.DEV
      ? import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_URL
      : undefined;
    if (emulatorUrl) {
      connectAuthEmulator(auth, emulatorUrl, { disableWarnings: true });
    }
  }
  return auth;
}
