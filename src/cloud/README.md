# Cloud saves

`src/sync.js` keeps progress in localStorage and, if a visitor picks a username,
mirrors it to whatever backend `src/cloud/index.js` exports as `cloud`.
It is `null` for now (Supabase was disconnected on 4 Dec 2026; Firebase is next),
so the username card on the Passport screen is hidden.

## Connecting Firebase (sketch)

1. `npm install firebase`
2. Create `src/cloud/firebase.js`:

```js
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';

// The web config is public by design; security comes from Firestore rules.
const app = initializeApp({
  apiKey: '…',
  authDomain: '….firebaseapp.com',
  projectId: '…',
  appId: '…',
});
const db = getFirestore(app);

export const firebaseCloud = {
  async load(username) {
    const snap = await getDoc(doc(db, 'progress', username));
    return snap.exists() ? snap.data() : null;
  },
  async save(username, data) {
    await setDoc(doc(db, 'progress', username), data);
  },
};
```

3. In `src/cloud/index.js`: `export { firebaseCloud as cloud } from './firebase.js';`

## Rules to think about

Usernames have no password, so anyone who knows one can load or overwrite it.
Before real use, either sign visitors in anonymously (Firebase Anonymous Auth) and
store `uid` with the save, or route writes through a Cloud Function that checks them.
At minimum, Firestore rules should only allow reads and writes of single documents
in `progress/{username}` with the expected fields, never listing the collection.
