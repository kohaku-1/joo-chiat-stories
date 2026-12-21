# Wallet Card Artwork

Artwork for the Heritage Passport. `preview.png` shows the design. Run `npm run wallet-art` to regenerate the images.

## Apple Wallet

Hosted on PassBuddy. Links are in `src/config.js`:

- [Share page](https://www.passbuddy.xyz/share/pass/share-d1ecb924-ab06-49b2-a2ac-fd5ee1d5b0d0)
- [Add to Wallet](https://dashing-akita-270.convex.site/add/joo-chiat-heritage-passport-mx519gkv)

| Setting | Value |
| --- | --- |
| Logo | `apple/icon@3x.png`, "Joo Chiat Stories" |
| Banner | `apple/banner-titled@2x.png` |
| Fields | Season 1, Koon Seng Road, Dec 2026 – Feb 2027 |
| QR code | App link |
| Colours | `#0F5E57`, `#FFF3E3`, `#E1B24C` |

To update the card, edit it in PassBuddy and select **Save & Push Update**. Existing Wallet cards will update too.

## Google Wallet (In Progress)

On Android, the Passport button opens the share page with the card and QR code.

Artwork is in `google/`. [WalletPassBuilder](https://walletpassbuilder.com) will be used to create the Google Wallet pass. The new share link will be added to `src/config.js` as `WALLET_PASS_URL` once ready.

## Files

- `apple/`: Icons, logos, thumbnails, strips (98, 123 and 144 pt) at @1x–@3x, and banners at @2x–@3x.
- `google/`: Hero (1032 × 336) and logo (660 × 660).

All artwork is original to this prototype.
