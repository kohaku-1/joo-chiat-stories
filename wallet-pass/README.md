# Heritage Passport: Wallet card artwork

`preview.png` shows the finished card (use it in the slides). Regenerate everything with `npm run wallet-art`.

## Live card: PassBuddy (free plan, Apple Wallet)

- Share page (any device): https://www.passbuddy.xyz/share/pass/share-d1ecb924-ab06-49b2-a2ac-fd5ee1d5b0d0
- Direct add (iPhone opens Wallet): https://dashing-akita-270.convex.site/add/joo-chiat-heritage-passport-mx519gkv
- Uploaded: `apple/icon@3x.png` as the logo (logo text "Joo Chiat Stories") and `apple/banner-titled@2x.png` as the banner. PassBuddy has no big title field, so the title is drawn into the banner.
- Fields: Edition = Season 1 · Spot = Koon Seng Road · Valid = Dec 2026 – Feb 2027 · QR = app link. Colours #0F5E57 / #FFF3E3.
- Edit it in the PassBuddy dashboard; "Save & Push Update" refreshes cards already in people's Wallets.
- The links are set in `src/config.js`.

## Alternative: WalletPassBuilder (Apple + Google)

Its builder was broken when we tried it (2 Dec 2026), and the free plan allows only 20 saves in total.

[walletpassbuilder.com](https://walletpassbuilder.com) makes the Apple Wallet **and** Google Wallet pass from one design and gives you one share link + QR code (it shows the right button on iPhone or Android). Free credits are limited, so make one pass and test it on an iPhone and an Android phone before the pitch.

1. Sign up (email confirmation).
2. New pass → **Loyalty / Membership** style with a hero image.
3. Upload:
   | Their field | File |
   |---|---|
   | Logo (rectangle, ~16:5) | `apple/logo@3x.png` |
   | Hero image (Apple) | `apple/strip@3x.png` (375×123 pt). Use `apple/strip-event@3x.png` if you pick Event Ticket, `apple/strip-coupon@3x.png` for Coupon |
   | Hero image (Google) | `google/hero.png` (1032×336) |
   | Google logo (circle) | `google/logo.png` |
   | Icon | `apple/icon@3x.png` |
   | Thumbnail (if asked) | `apple/thumbnail@3x.png` |
4. Colours: background `#0F5E57`, text `#FFF3E3`, labels `#E1B24C`.
5. Fields:
   - Header: **Edition** → `Season 1`
   - Primary: **Heritage Passport** → `Peranakan`
   - Secondary: **Spot** → `Koon Seng Road`; **Valid** → `Dec 2026 – Feb 2027`
   - Barcode: QR code → `https://joo-chiat-stories-app.vercel.app`
   - Back of pass: "Point the Heritage Lens at Katong-Joo Chiat's Peranakan houses and see them in the 1930s. New stories, events and stamps every season."
6. Publish, copy the share link, and paste it into `src/config.js` as `WALLET_PASS_URL`. The app's Passport screen then shows **Add to Apple Wallet**.

## Other options

- **PassSource**: free public templates only; uploading your own images needs a paid account. Apple Wallet only.
- **PassBuddy**: 1 free pass with a share page; Apple Wallet only.

## Files

- `apple/` icon (29 pt), logo (160×50 pt), thumbnail (90 pt), strip in three heights (98 / 123 / 144 pt), each at @1x, @2x, @3x.
- `google/` hero (1032×336) and circular-safe logo (660×660).
- All artwork is original illustration made for this prototype.
