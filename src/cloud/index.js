// Backend for the optional "save under a username" feature. Progress always lives
// in localStorage; this only adds load(username) -> data | null and save(username, data).
// It is null until the Firebase settings are in .env.local (see .env.example),
// and Firebase is only downloaded the first time a save is used.
const env = import.meta.env ?? {};
const configured = Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID);
const firebase = () => import('./firebase.js');

export const cloud = configured
  ? {
      load: (username) => firebase().then((f) => f.load(username)),
      save: (username, data) => firebase().then((f) => f.save(username, data)),
    }
  : null;
