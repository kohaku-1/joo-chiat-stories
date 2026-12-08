# Joo Chiat Stories

Prototype web app for Team High5's PROID solution pitch (URA Identity Nodes, Katong-Joo Chiat).

- **Heritage Lens**: point the phone at the Koon Seng Road houses (or the printed card at `#/print`) and a 3D street from five eras grows out of them. Tap people for stories, tap a door to step into a family home. No camera? Walk the street in 3D.
- **Cultural seasons**: Season 1 (Peranakan) is live; Season 2 (Eurasian) is a preview screen.
- **Events**: sample biweekly Saturday activities run with local stakeholders, linked from each Lens spot ("Happening here").
- **Heritage Passport**: scanning a spot collects a stamp; event check-ins give badges; both together unlock a concept voucher.
- **Shared totals**: visits, stamps, check-ins and event interest are added up across everyone in Firebase. Event pages show interest and check-ins; `#/stats` shows everything.

## Run locally

```
npm install
npm run dev
```

Username saves and shared totals need the Firebase settings in `.env.local` (see
[src/cloud/README.md](src/cloud/README.md)). Everything else works without them.

`npm run check` runs the self-tests. See [CONTRIBUTING.md](CONTRIBUTING.md) for branches and pull requests.

Heritage text is drafted from public sources (see `src/content.js`) and must be checked by the team. Illustrations were made for this prototype; all events are samples.
