// Generates Apple Wallet + Google Wallet artwork for the Heritage Passport card.
// Run: npm run wallet-art   (writes PNGs into ./wallet-pass)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import QRCode from 'qrcode';
import { walletHeroSvg, walletThumbSvg } from '../src/art/art.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'wallet-pass');
const APP_URL = 'https://joo-chiat-stories-app.vercel.app';
const C = { jade: '#0F5E57', cream: '#FFF3E3', pink: '#E9579B', gold: '#E1B24C', paper: '#FFFDF9' };

function png(svg, file, width) {
  const out = join(ROOT, file);
  mkdirSync(dirname(out), { recursive: true });
  const r = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    font: { loadSystemFonts: true, defaultFontFamily: 'Georgia' },
  });
  writeFileSync(out, r.render().asPng());
  console.log('wrote', file);
}

// The arch-house mark without its jade tile, for use on the jade pass.
const mark = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s / 64})">
  <path d="M17 51V30a15 15 0 0 1 30 0v21z" fill="${C.pink}"/>
  <path d="M24 51V32a8 8 0 0 1 16 0v19z" fill="${C.cream}"/>
  <path d="M28.5 51V41h7v10z" fill="${C.gold}"/>
  <rect x="13" y="49" width="38" height="4" rx="2" fill="${C.cream}"/></g>`;

const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><rect width="64" height="64" rx="14" fill="${C.jade}"/>${mark(0, 0, 64)}</svg>`;

// 160x50pt rectangle logo: mark + stacked wordmark (about 16:5).
const logoBody = `${mark(-4, -2, 54)}
  <text x="50" y="22" font-family="Georgia" font-weight="700" font-size="17" fill="${C.cream}">Joo Chiat</text>
  <text x="50" y="42" font-family="Georgia" font-weight="700" font-size="17" fill="${C.gold}">Stories</text>`;
const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 50" width="160" height="50">${logoBody}</svg>`;

// Google Wallet masks the logo into a circle: keep the mark well inside it.
const googleLogoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><circle cx="32" cy="32" r="32" fill="${C.jade}"/>${mark(9, 8, 46)}</svg>`;

function qrPath(text, x, y, size) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size;
  const cell = size / n;
  let d = '';
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (qr.modules.get(r, c)) d += `M${(x + c * cell).toFixed(2)} ${(y + r * cell).toFixed(2)}h${cell.toFixed(2)}v${cell.toFixed(2)}h-${cell.toFixed(2)}z`;
  return `<path d="${d}" fill="#23191D"/>`;
}

const embed = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

// What the finished pass looks like in Wallet (for slides and README).
function previewSvg() {
  const W = 375;
  const sans = "Segoe UI, Arial, sans-serif";
  const label = (x, y, t, anchor = 'start') => `<text x="${x}" y="${y}" font-family="${sans}" font-size="10" font-weight="600" letter-spacing="0.6" fill="${C.gold}" text-anchor="${anchor}">${t}</text>`;
  const value = (x, y, t, size = 16, anchor = 'start') => `<text x="${x}" y="${y}" font-family="${sans}" font-size="${size}" font-weight="500" fill="${C.cream}" text-anchor="${anchor}">${t}</text>`;
  const stripY = 66;
  const qrY = 290;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -20 ${W + 40} 520" width="${W + 40}" height="520">
    <defs><clipPath id="card"><rect width="${W}" height="480" rx="14"/></clipPath>
      <filter id="sh" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#23191D" flood-opacity="0.25"/></filter></defs>
    <rect x="-20" y="-20" width="${W + 40}" height="520" fill="#EFE4D3"/>
    <rect width="${W}" height="480" rx="14" fill="${C.jade}" filter="url(#sh)"/>
    <g clip-path="url(#card)">
      <g transform="translate(16 12) scale(0.8)">${logoBody}</g>
      ${label(W - 16, 26, 'EDITION', 'end')}${value(W - 16, 46, 'Season 1', 18, 'end')}
      <image href="${embed(walletHeroSvg(1125, 369))}" x="0" y="${stripY}" width="${W}" height="123"/>
      ${label(16, stripY + 34, 'HERITAGE PASSPORT')}
      <text x="16" y="${stripY + 72}" font-family="Georgia" font-weight="700" font-size="34" fill="${C.cream}">Peranakan</text>
      ${label(16, stripY + 150, 'SPOT')}${value(16, stripY + 170, 'Koon Seng Road')}
      ${label(W - 16, stripY + 150, 'VALID', 'end')}${value(W - 16, stripY + 170, 'Dec 2026 – Feb 2027', 16, 'end')}
      <rect x="${W / 2 - 75}" y="${qrY}" width="150" height="150" rx="10" fill="#FFFFFF"/>
      ${qrPath(APP_URL, W / 2 - 63, qrY + 12, 126)}
      <text x="${W / 2}" y="${qrY + 170}" font-family="${sans}" font-size="11" fill="${C.cream}" opacity="0.85" text-anchor="middle">Scan to open Joo Chiat Stories</text>
    </g>
  </svg>`;
}

// Apple Wallet (points x1/x2/x3)
for (const [suffix, k] of [['', 1], ['@2x', 2], ['@3x', 3]]) {
  png(iconSvg, `apple/icon${suffix}.png`, 29 * k);
  png(logoSvg, `apple/logo${suffix}.png`, 160 * k);
  png(walletThumbSvg(270), `apple/thumbnail${suffix}.png`, 90 * k);
  png(walletHeroSvg(1125, 294), `apple/strip-event${suffix}.png`, 375 * k); // event ticket 375x98
  png(walletHeroSvg(1125, 369), `apple/strip${suffix}.png`, 375 * k); // store card / loyalty 375x123
  png(walletHeroSvg(1125, 432), `apple/strip-coupon${suffix}.png`, 375 * k); // coupon / gift 375x144
}

// Banner with the title drawn in, for services without a primary text field (PassBuddy).
const titled = (W, H) =>
  walletHeroSvg(W, H).replace(
    /<\/svg>\s*$/,
    // Text starts ~14% in: share pages crop the banner's sides on narrow phones.
    `<filter id="ts" x="-10%" y="-30%" width="120%" height="160%"><feDropShadow dx="0" dy="${H * 0.01}" stdDeviation="${H * 0.025}" flood-color="#0A4540" flood-opacity="0.85"/></filter>
     <g filter="url(#ts)">
     <text x="${W * 0.145}" y="${H * 0.42}" font-family="Segoe UI, Arial, sans-serif" font-weight="700" font-size="${H * 0.068}" letter-spacing="${H * 0.006}" fill="${C.gold}">HERITAGE PASSPORT</text>
     <text x="${W * 0.14}" y="${H * 0.68}" font-family="Georgia" font-weight="700" font-size="${H * 0.2}" fill="${C.cream}">Peranakan</text></g></svg>`,
  );
png(titled(1125, 432), 'apple/banner-titled@3x.png', 1125);
png(titled(1125, 432), 'apple/banner-titled@2x.png', 750);

// Gold edition banner: deep jade, gold-foil lettering and rules, card number.
const GOLD_BG = '#0B3B36';
const gold = (W, H) =>
  walletHeroSvg(W, H, { bg: GOLD_BG }).replace(
    /<\/svg>\s*$/,
    `<defs><linearGradient id="foil" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F6D98A"/><stop offset="0.45" stop-color="#C9962E"/><stop offset="0.6" stop-color="#F8E6A8"/><stop offset="1" stop-color="#B07A1E"/></linearGradient>
       <filter id="ts" x="-10%" y="-30%" width="120%" height="160%"><feDropShadow dx="0" dy="${H * 0.01}" stdDeviation="${H * 0.025}" flood-color="#06221F" flood-opacity="0.9"/></filter></defs>
     <rect x="0" y="${H * 0.03}" width="${W}" height="${H * 0.012}" fill="url(#foil)"/>
     <rect x="0" y="${H * 0.958}" width="${W}" height="${H * 0.012}" fill="url(#foil)"/>
     <g filter="url(#ts)">
       <text x="${W * 0.145}" y="${H * 0.36}" font-family="Segoe UI, Arial, sans-serif" font-weight="700" font-size="${H * 0.064}" letter-spacing="${H * 0.008}" fill="url(#foil)">GOLD EDITION · SEASON 1</text>
       <text x="${W * 0.14}" y="${H * 0.62}" font-family="Georgia" font-weight="700" font-size="${H * 0.2}" fill="url(#foil)">Peranakan</text>
       <text x="${W * 0.145}" y="${H * 0.8}" font-family="Georgia" font-style="italic" font-size="${H * 0.075}" fill="#F8E7B5">No. 0067 of Season 1</text>
     </g></svg>`,
  );
png(gold(1125, 432), 'apple/banner-gold@3x.png', 1125);
png(gold(1125, 432), 'apple/banner-gold@2x.png', 750);

// Google Wallet
png(walletHeroSvg(1032, 336), 'google/hero.png', 1032);
png(googleLogoSvg, 'google/logo.png', 660);

// Preview mock-up
png(previewSvg(), 'preview.png', 830);
