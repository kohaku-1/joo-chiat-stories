# Firebase Setup

Firebase is optional. Without it, the app works normally, but progress stays on the current device. Enabling Firebase adds:

- **Cloud Saves:** Access your Heritage Passport across devices using a username.
- **Shared Stats:** Track visits, stamps, event interest, check-ins and vouchers.
- **Live Events:** Add, update or cancel events without redeploying.

## Setup

1. Copy `.env.example` to `.env.local` and add the three `VITE_FIREBASE_*` values from Firebase Console → Project settings → Your apps.
2. Restart the dev server: `npm run dev`.
3. Publish `firestore.rules` in Firebase Console → Firestore → Rules. Republish whenever the file changes.

For Vercel, add the same variables under Production and Preview.

Firebase config values are public by design. Access is controlled by `firestore.rules`.

## Managing Events

Events are defined in `src/content.js`. Firestore's `events` collection supports live updates.

| Action | Document ID | Fields |
| --- | --- | --- |
| Update | Existing event ID | Fields to change, e.g. `date`, `time` |
| Cancel | Existing event ID | `cancelled: true` |
| Add | New ID | `date`, `time`, `kindId`, `spot`, `title` |

Optional fields: `place`, `host`, `blurb`, `offer`, `price`, `doList`.

- `date`: `YYYY-MM-DD`
- `time`: `HH:MM – HH:MM` (Singapore time)
- `kindId`: `workshop`, `craft`, `food-trail`, `feast`, `market` or `walk`
- Text supports strings or `{ en, zh, ms, ta }`, with English as the fallback.

Invalid event documents are ignored. App updates appear on reload; the `/api/calendar` feed updates within 15 minutes.

## Firestore Data

| Collection | Contents |
| --- | --- |
| `progress/{username}` | Passport stamps, badges, interests, vouchers and saved progress |
| `events/{id}` | Event updates (read-only from the app) |
| `counters/{name}` | Shared totals stored as `{ n }` |

Counter names include `visitors`, `stamp.<spot>`, `checkin.<badge>`, `interest.<event>`, `added.<event>`, `voucher-claimed.<reward>` and `voucher-used.<reward>`.

Each device counts an action once. To edit a demo total, update its `n` value in Firebase. New counter names must also be allowed in `validCounter` in `firestore.rules`.

## Code Structure

- `src/cloud/`: Firebase setup, saves, counters and events.
- `src/sync.js`: Progress syncing and counter updates.
- `src/calendar/`: Calendar links and `.ics` generation.
- `api/calendar.js`: Calendar feed, served locally and on Vercel.
