
# Firebase

The app saves progress locally in the browser using `localStorage`. Firebase provides two optional features:

- **Username saves:** Save and load a Passport across devices using a username.
- **Shared stats:** Track visits, stamps, event interest, calendar adds, check-ins and vouchers across all users. View them on event pages or at `#/stats`.
- **Event schedule:** Change, add or cancel events in Firestore without a new release. The app and the season calendar feed both read it.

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
| `src/calendar/merge.js` | Lays Firestore `events` over the built-in events |
| `src/calendar/useEvents.js` | Gives screens the merged event list |
| `src/calendar/ics.js` | Builds Google Calendar links and `.ics` calendar files |
| `api/calendar.js` | The season feed at `/api/calendar` (a Vercel function) |
| `firestore.rules` | Defines database access permissions |

## Data Structure

- `progress/{username}` stores `{ stamps, badges, interested, vouchers, calendar, savedAt }`. `calendar` holds the events added to a calendar (`season` once the feed is subscribed).
- `events/{id}` holds schedule changes and new events (below).
- `counters/{name}` stores `{ n }`, with one document per counter.

| Counter | Tracks |
| --- | --- |
| `visitors` | Devices that opened the app |
| `stamp.<spot>` | Stamps collected, e.g. `stamp.koon-seng` |
| `checkin.<badge>` | Event check-ins |
| `interest.<event>` | Event interest (decreases when unticked) |
| `added.<event>` | Events added to a calendar; `added.season` counts feed subscriptions |
| `voucher-claimed.<reward>` | Vouchers claimed |
| `voucher-used.<reward>` | Vouchers used |

Each device counts an action only once. Tracked actions are stored in `localStorage` under `jcs-counted`.

To adjust demo stats, edit the `n` value in Firebase Console. Changes appear after reloading, and the app continues counting from the updated value.

## Events

Events live in `src/content.js` with their text in the four languages. A document in the `events` collection, added in Firebase Console, changes them without a release:

- **Change an event:** use its id (for example `food-trail`) as the document id and set only the fields that change, such as `date: "2027-01-02"` or `time: "16:00 – 19:00"`.
- **Cancel an event:** set `cancelled: true`. It leaves the app, and subscribed calendars mark it cancelled.
- **Add an event:** use a new id and set `date` (`YYYY-MM-DD`), `time` (`HH:MM – HH:MM`), `kindId` (`workshop`, `craft`, `food-trail`, `feast`, `market` or `walk`), `spot` and `title`. Optional: `place`, `host`, `blurb`, `offer`, `price` and `doList` (a list).

Text fields take a plain string, or a map with one string per language: `{ en: "...", zh: "...", ms: "...", ta: "..." }`. A missing language shows the English.

Times are Singapore time. Documents without a valid `date`, `time` or `title` are ignored.

### Calendar feed

`/api/calendar` serves every event as an iCalendar feed, with Firestore changes applied. "Add the whole season to my calendar" subscribes to it, so subscribers' calendars update by themselves: Apple Calendar within hours, Google Calendar within about a day. It reads Firestore with the same `VITE_FIREBASE_*` variables, so set them in Vercel for both the build and the functions. `npm run dev` serves the feed too.

## Firestore Rules

Publish `firestore.rules` in Firebase Console > Firestore Database > Rules. Republish whenever the file changes.

New counter names must also be allowed by `validCounter` in the rules, otherwise writes will be rejected.

The rules let anyone read `events` and nobody write it from the app: edit events in Firebase Console.

## Limitations

- Usernames have no password. Anyone who knows a username can access or overwrite its save. 
- Shared counters are publicly readable.
- The app uses Firebase's free Spark plan (50,000 reads and 20,000 writes per day). 