// Builds a portrait 720x1280 Y4M "camera feed" showing the facade card
// face-on, for Chrome's --use-file-for-fake-video-capture.
// Usage: node make-y4m.cjs <facade.jpg> <out.y4m>  -> prints the card's pixel rect.
const sharp = require('sharp') // npm i -D sharp (or run where @8thwall/image-target-cli is installed);
const fs = require('fs');

const [, , src, out] = process.argv;
const W = 720, H = +(process.argv[4] || 960);
const CARD_W = 300, CARD_H = Math.round(300 * 470 / 1120);
const X = 170, Y = 300;

(async () => {
  const card = await sharp(src).resize(CARD_W, CARD_H, { fit: 'fill' }).toBuffer();
  const white = await sharp({ create: { width: CARD_W + 28, height: CARD_H + 28, channels: 3, background: '#f4f1ea' } }).png().toBuffer();
  const rgb = await sharp({ create: { width: W, height: H, channels: 3, background: '#6f6a63' } })
    .composite([{ input: white, left: X - 14, top: Y - 14 }, { input: card, left: X, top: Y }])
    .removeAlpha().raw().toBuffer();
  await sharp(rgb, { raw: { width: W, height: H, channels: 3 } }).png().toFile(out.replace(/\.y4m$/, '.png'));

  const Yp = Buffer.alloc(W * H), U = Buffer.alloc(W * H / 4), V = Buffer.alloc(W * H / 4);
  for (let i = 0; i < W * H; i++) {
    const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
    Yp[i] = Math.max(0, Math.min(255, Math.round(0.299 * r + 0.587 * g + 0.114 * b)));
  }
  for (let y = 0; y < H / 2; y++) for (let x = 0; x < W / 2; x++) {
    let r = 0, g = 0, b = 0;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const i = ((y * 2 + dy) * W + x * 2 + dx) * 3;
      r += rgb[i]; g += rgb[i + 1]; b += rgb[i + 2];
    }
    r /= 4; g /= 4; b /= 4;
    U[y * W / 2 + x] = Math.max(0, Math.min(255, Math.round(-0.1687 * r - 0.3313 * g + 0.5 * b + 128)));
    V[y * W / 2 + x] = Math.max(0, Math.min(255, Math.round(0.5 * r - 0.4187 * g - 0.0813 * b + 128)));
  }
  const frame = Buffer.concat([Buffer.from('FRAME\n'), Yp, U, V]);
  fs.writeFileSync(out, Buffer.concat([Buffer.from(`YUV4MPEG2 W${W} H${H} F30:1 Ip A1:1 C420jpeg\n`), frame, frame]));
  const meta = JSON.stringify({ video: [W, H], card: { x: X, y: Y, w: CARD_W, h: CARD_H } });
  fs.writeFileSync(out.replace(/.y4m$/, ".json"), meta);
  console.log(meta);
})();
