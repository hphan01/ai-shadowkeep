import fs from 'node:fs';
import sharp from 'sharp';

const W = 1200;
const H = 630;

async function extractSprite(atlasPath, f, scale, { flop = false, opacity = 1 } = {}) {
  let pipe = sharp(atlasPath).extract({ left: f.x, top: f.y, width: f.w, height: f.h });
  if (flop) pipe = pipe.flop();
  const rw = Math.round(f.w * scale);
  const rh = Math.round(f.h * scale);
  const raw = await pipe
    .resize(rw, rh, { kernel: 'nearest' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  if (opacity < 1) {
    const d = raw.data;
    for (let i = 3; i < d.length; i += 4) {
      d[i] = Math.round(d[i] * opacity);
    }
  }
  const buf = await sharp(raw.data, { raw: { width: raw.info.width, height: raw.info.height, channels: 4 } })
    .png()
    .toBuffer();

  const ax = flop ? (f.w - f.ax) * scale : f.ax * scale;
  const ay = f.ay * scale;
  return { buf, w: rw, h: rh, ax, ay };
}

async function main() {
  const baseMeta = JSON.parse(fs.readFileSync('assets/atlas_meta.json', 'utf8'));
  const extMeta = JSON.parse(fs.readFileSync('assets/atlas_ext_meta.json', 'utf8'));
  const uiMeta = JSON.parse(fs.readFileSync('assets/atlas_hero_ui_meta.json', 'utf8'));

  // 1. Background: gothic cathedral & rose moon bridge cropped cleanly to 1200x630
  const bg = await sharp('assets/bg_bridge.jpg')
    .resize(W, H, { fit: 'cover', position: 'right' })
    .png()
    .toBuffer();

  // 2. Left atmospheric scrim, crimson moon ambient glow, blade clash glow, gothic gold double frame, and typography
  const backdropSvg = Buffer.from(`
  <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="leftScrim" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#07050e" stop-opacity="0.93"/>
        <stop offset="38%" stop-color="#090714" stop-opacity="0.82"/>
        <stop offset="62%" stop-color="#0b0816" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="#0b0816" stop-opacity="0.06"/>
      </linearGradient>
      <radialGradient id="clashGlow" cx="0.69" cy="0.68" r="0.22">
        <stop offset="0%" stop-color="#ffe588" stop-opacity="0.42"/>
        <stop offset="45%" stop-color="#76d8ff" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="moonRim" cx="0.82" cy="0.42" r="0.30">
        <stop offset="0%" stop-color="#e84a68" stop-opacity="0.26"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="goldText" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fff4d2"/>
        <stop offset="45%" stop-color="#ebd08f"/>
        <stop offset="100%" stop-color="#a87c38"/>
      </linearGradient>
      <linearGradient id="ruleGrad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#d6b26e" stop-opacity="0.95"/>
        <stop offset="75%" stop-color="#d6b26e" stop-opacity="0.85"/>
        <stop offset="100%" stop-color="#d6b26e" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="floorShadow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0%" stop-color="#040208" stop-opacity="0.72"/>
        <stop offset="65%" stop-color="#040208" stop-opacity="0.32"/>
        <stop offset="100%" stop-color="#040208" stop-opacity="0"/>
      </radialGradient>
      <filter id="textShadow" x="-10%" y="-10%" width="120%" height="120%">
        <feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#040208" flood-opacity="0.95"/>
      </filter>
    </defs>

    <!-- Contrast gradient & dramatic lighting -->
    <rect width="${W}" height="${H}" fill="url(#leftScrim)"/>
    <rect width="${W}" height="${H}" fill="url(#moonRim)"/>
    <rect width="${W}" height="${H}" fill="url(#clashGlow)"/>

    <!-- Feathered ground shadows on stone bridge walkway -->
    <ellipse cx="708" cy="498" rx="86" ry="15" fill="url(#floorShadow)"/>
    <ellipse cx="642" cy="498" rx="64" ry="12" fill="url(#floorShadow)"/>
    <ellipse cx="1018" cy="499" rx="108" ry="17" fill="url(#floorShadow)"/>
  </svg>`);

  // 3. Extract freshly drawn hero + Ultra echo + Lord Malakor + Crest icon
  const heroSmash = await extractSprite('assets/atlas_ext.webp', extMeta.hero_fsmash[5], 2.05);
  const heroUltraEcho = await extractSprite('assets/atlas_hero_ui.webp', uiMeta.hero_fsmash[4], 2.05, { opacity: 0.42 });
  const malakor = await extractSprite('assets/atlas_ext.webp', extMeta.malakor_idle[0], 1.72);
  const badgeIcon = await sharp('assets/apple-touch-icon.png').resize(56, 56).png().toBuffer();

  const floorY = 500;

  // 4. Foreground border frame + typography SVG
  const overlaySvg = Buffer.from(`
  <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="goldTitle" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fff5d6"/>
        <stop offset="48%" stop-color="#edd192"/>
        <stop offset="100%" stop-color="#b4863c"/>
      </linearGradient>
      <linearGradient id="ruleGrad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#d6b26e" stop-opacity="0.95"/>
        <stop offset="78%" stop-color="#d6b26e" stop-opacity="0.68"/>
        <stop offset="100%" stop-color="#d6b26e" stop-opacity="0"/>
      </linearGradient>
      <filter id="drop" x="-15%" y="-15%" width="130%" height="130%">
        <feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#05030a" flood-opacity="0.95"/>
      </filter>
    </defs>

    <!-- Ornate gothic border with corner triangles matching game UI & original og-share -->
    <rect x="14" y="14" width="${W - 28}" height="${H - 28}" fill="none" stroke="#d6b26e" stroke-width="2.5" stroke-opacity="0.92"/>
    <rect x="22" y="22" width="${W - 44}" height="${H - 44}" fill="none" stroke="#8a2838" stroke-width="1.2" stroke-opacity="0.72"/>
    <polygon points="14,14 42,14 14,42" fill="#d6b26e"/>
    <polygon points="${W - 14},14 ${W - 42},14 ${W - 14},42" fill="#d6b26e"/>
    <polygon points="14,${H - 14} 42,${H - 14} 14,${H - 42}" fill="#d6b26e"/>
    <polygon points="${W - 14},${H - 14} ${W - 42},${H - 14} ${W - 14},${H - 42}" fill="#d6b26e"/>

    <!-- Eyebrow next to icon -->
    <text x="134" y="191" fill="#eab3c4" font-family="Liberation Serif, DejaVu Serif, serif" font-size="18" font-weight="700" letter-spacing="5.5" filter="url(#drop)">SYMPHONY OF THE ROSE MOON</text>

    <!-- Heroic Title -->
    <text x="64" y="290" fill="url(#goldTitle)" font-family="Liberation Serif, DejaVu Serif, serif" font-size="88" font-weight="700" letter-spacing="10" filter="url(#drop)">SHADOW</text>
    <text x="64" y="378" fill="url(#goldTitle)" font-family="Liberation Serif, DejaVu Serif, serif" font-size="88" font-weight="700" letter-spacing="14" filter="url(#drop)">KEEP</text>

    <!-- Divider with Crimson Diamond -->
    <rect x="66" y="413" width="474" height="2" fill="url(#ruleGrad)"/>
    <polygon points="292,404 302,414 292,424 282,414" fill="#d42b42" stroke="#f7e3ad" stroke-width="1.5"/>

    <!-- Subheadline & feature callout -->
    <text x="66" y="460" fill="#f7efe0" font-family="Liberation Sans, Noto Sans, sans-serif" font-size="21" font-weight="700" letter-spacing="2.4" filter="url(#drop)">16-ROOM GOTHIC ACTION PLATFORMER</text>
    <text x="66" y="497" fill="#cbc0dc" font-family="Liberation Serif, DejaVu Serif, serif" font-style="italic" font-size="19" letter-spacing="0.6" filter="url(#drop)">30 FPS Pixel Art · 7 Relics · 3 Voiced Bosses</text>
  </svg>`);

  const heroLeft = Math.round(706 - heroSmash.ax);
  const heroTop = Math.round(floorY - heroSmash.ay);

  const echoLeft = Math.round(634 - heroUltraEcho.ax);
  const echoTop = Math.round(floorY - heroUltraEcho.ay);

  const malLeft = Math.round(1018 - malakor.ax);
  const malTop = Math.round(floorY - malakor.ay);

  await sharp(bg)
    .composite([
      { input: backdropSvg, left: 0, top: 0 },
      { input: heroUltraEcho.buf, left: echoLeft, top: echoTop },
      { input: malakor.buf, left: malLeft, top: malTop },
      { input: heroSmash.buf, left: heroLeft, top: heroTop },
      { input: badgeIcon, left: 66, top: 154 },
      { input: overlaySvg, left: 0, top: 0 },
    ])
    .jpeg({ quality: 93, mozjpeg: true })
    .toFile('assets/og-share.jpg');

  console.log('Generated updated 1200x630 assets/og-share.jpg');
}

main().catch((err) => { console.error(err); process.exit(1); });
