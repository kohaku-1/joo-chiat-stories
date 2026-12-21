import { initializeApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, signInAnonymously } from 'firebase/auth';
import { getFirestore, doc, getDoc, setDoc, collection, getDocs, increment } from 'firebase/firestore/lite';

const env = import.meta.env;
const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
});
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
const db = getFirestore(app);

// Each device signs in anonymously once and keeps that user across visits.
let signingIn;
const signedIn = () =>
  (signingIn ??= auth
    .authStateReady()
    .then(() => auth.currentUser || signInAnonymously(auth))
    .catch((err) => {
      signingIn = null;
      throw err;
    }));

const progress = (username) => doc(db, 'progress', username);

export async function load(username) {
  await signedIn();
  const snap = await getDoc(progress(username));
  return snap.exists() ? snap.data() : null;
}

export async function save(username, data) {
  await signedIn();
  await setDoc(progress(username), data);
}

export async function bump(name, by) {
  await signedIn();
  await setDoc(doc(db, 'counters', name), { n: increment(by) }, { merge: true });
}

export async function events() {
  const snap = await getDocs(collection(db, 'events'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function counters() {
  const snap = await getDocs(collection(db, 'counters'));
  return Object.fromEntries(snap.docs.map((d) => [d.id, d.data().n]));
}
