# Joo Chiat Stories

Prototype web app for Team High5's PROID solution pitch (URA Identity Nodes, Katong-Joo Chiat).

- **Heritage Lens**: point the phone camera at the pink Peranakan house on the printed card (`#/print`) and the 1930s version appears over it, with tappable facts. "Try the demo" works without a camera.
- **Cultural seasons**: Season 1 (Peranakan) is live; Season 2 (Eurasian) is a preview screen.
- **Events**: sample biweekly Saturday activities run with local stakeholders, linked from each Lens spot ("Happening here").
- **Heritage Passport**: scanning a spot collects a stamp. Set `WALLET_PASS_URL` in `src/config.js` to link the Apple Wallet card.

## Run locally

```
npm install
npm run dev
```

Add `?debug` to the Lens URL (`#/lens?debug`) to see what the tracker detects.

Heritage text is drafted from public sources (see `src/content.js`) and must be checked by the team. Illustrations were made for this prototype; all events are samples.
