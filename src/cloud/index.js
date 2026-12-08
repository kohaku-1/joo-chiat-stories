// Handles Firebase username storage and shared progress counters
// User progress and totals are synced and stored in Firebase
const env = import.meta.env ?? {};
const configured = Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID);
const firebase = () => import('./firebase.js');

export const cloud = configured
  ? {
      load: (username) => firebase().then((f) => f.load(username)),
      save: (username, data) => firebase().then((f) => f.save(username, data)),
      bump: (name, by) => firebase().then((f) => f.bump(name, by)),
      counters: () => firebase().then((f) => f.counters()),
    }
  : null;
