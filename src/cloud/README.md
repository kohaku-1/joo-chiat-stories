
# Firebase

The app saves progress locally in the browser using `localStorage`. Firebase provides two optional features:

- **Username saves:** Save and load a Passport across devices using a username.
- **Shared stats:** Track visits, stamps, event interest, check-ins and vouchers across all users. View them on event pages or at `#/stats`.

Both features are disabled if Firebase is not configured. The rest of the app works normally.

## Setup

1. Copy `.env.example` to `.env.local` and fill in the three Firebase values. Get them from the team or Firebase Console > Project Settings > Your Apps.
2. Restart the dev server with `npm run dev`.

For deployment, add the same three `VITE_FIREBASE_*` variables under Vercel > Settings > Environment Variables (Production and Preview), then redeploy.

Firebase config values are exposed to the browser, so access is controlled through `firestore.rules`.

## Files

| File | Purpose |
| --- | --- |
| `src/cloud/index.js` | Enables Firebase when configured and loads it when needed |
| `src/cloud/firebase.js` | Handles anonymous sign-in, saves and counters |
| `src/sync.js` | Syncs saves and tracks each device's contributions |
| `firestore.rules` | Defines database access permissions |

## Data Structure

- `progress/{username}` stores `{ stamps, badges, interested, vouchers, savedAt }`.
- `counters/{name}` stores `{ n }`, with one document per counter.

| Counter | Tracks |
| --- | --- |
| `visitors` | Devices that opened the app |
| `stamp.<spot>` | Stamps collected, e.g. `stamp.koon-seng` |
| `checkin.<badge>` | Event check-ins |
| `interest.<event>` | Event interest (decreases when unticked) |
| `voucher-claimed.<reward>` | Vouchers claimed |
| `voucher-used.<reward>` | Vouchers used |

Each device counts an action only once. Tracked actions are stored in `localStorage` under `jcs-counted`.

To adjust demo stats, edit the `n` value in Firebase Console. Changes appear after reloading, and the app continues counting from the updated value.

## Firestore Rules

Publish `firestore.rules` in Firebase Console > Firestore Database > Rules. Republish whenever the file changes.

New counter names must also be allowed by `validCounter` in the rules, otherwise writes will be rejected.

## Limitations

- Usernames have no password. Anyone who knows a username can access or overwrite its save. 
- Shared counters are publicly readable.
- The app uses Firebase's free Spark plan (50,000 reads and 20,000 writes per day). 