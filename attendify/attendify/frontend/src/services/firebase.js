import { initializeApp, getApps } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = () => Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);

function getFirebaseAuth() {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase is not configured. Add VITE_FIREBASE_* keys to frontend/.env.');
  }
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  return getAuth(app);
}

export async function firebaseSignInEmail(email, password) {
  const auth = getFirebaseAuth();
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  return user.getIdToken();
}

export async function firebaseRegisterEmail(name, email, password) {
  const auth = getFirebaseAuth();
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  if (name) await updateProfile(user, { displayName: name });
  return user.getIdToken(true);
}

export async function firebaseSignInGoogle() {
  const auth = getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  const { user } = await signInWithPopup(auth, provider);
  return user.getIdToken();
}

export async function firebaseResetPassword(email) {
  const auth = getFirebaseAuth();
  await sendPasswordResetEmail(auth, email);
}

export async function firebaseSignOut() {
  if (!isFirebaseConfigured() || !getApps().length) return;
  await signOut(getAuth(getApps()[0]));
}
