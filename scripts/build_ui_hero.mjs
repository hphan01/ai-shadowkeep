import fs from 'fs';
import sharp from 'sharp';

const mBase = JSON.parse(fs.readFileSync('assets/atlas_meta.json', 'utf8'));
const mExt = JSON.parse(fs.readFileSync('assets/atlas_ext_meta.json', 'utf8'));
const bImg = await sharp('assets/atlas.webp').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const eImg = await sharp('assets/atlas_ext.webp').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const bMask = fs.existsSync('/tmp/sword_mask_base.png')
  ? await sharp('/tmp/sword_mask_base.png').raw().toBuffer({ resolveWithObject: true })
  : null;
const eMask = fs.existsSync('/tmp/sword_mask_ext.png')
  ? await sharp('/tmp/sword_mask_ext.png').raw().toBuffer({ resolveWithObject: true })
  : null;

const GROUPS = [
  'idle', 'run', 'jump', 'atk1', 'atk2', 'atk3', 'dash', 'spell', 'hurt', 'die',
  'hero_uppercut', 'hero_parry', 'hero_crouch', 'crouch_slash', 'plunge', 'portrait'
];

function isSkin(r, g, b, a) {
  if (a < 160) return false;
  return r >= 145 && r <= 248 && g >= 82 && g <= 198 && b >= 45 && b <= 160 && (r - g) >= 16 && (g - b) >= 6;
}

// Hair vs cloak/outline/flame/orb classifier
function isHairCandidate(r, g, b, a, allowVioletTint = false) {
  if (a < 128) return false;
  if (isSkin(r, g, b, a)) return false;
  const maxC = Math.max(r, g, b);
  if (maxC > (allowVioletTint ? 165 : 138)) return false;
  if (r - b > 14) return false;
  if (!allowVioletTint && (b - r > 42 && maxC > 75)) return false;
  if (allowVioletTint && (b - r > 85 && maxC > 130)) return false;
  return (b >= r - 6) && (maxC >= 18);
}

function findFaceCluster(pixels, w, h, group, idx, swordMask = null) {
  let sx0 = 0, sx1 = w - 1, sy0 = 0, sy1 = Math.floor(h * 0.72);
  if (group === 'dash' && idx === 1) { sx0 = Math.floor(w * 0.55); sy1 = Math.floor(h * 0.65); }
  if (group === 'hero_uppercut') {
    if (idx === 3) {
      sx0 = Math.floor(w * 0.45); sx1 = w - 1;
      sy0 = 0; sy1 = Math.floor(h * 0.45);
    } else {
      sx0 = Math.floor(w * 0.30); sx1 = Math.floor(w * 0.78);
      sy0 = Math.floor(h * 0.05); sy1 = Math.floor(h * 0.58);
    }
  }
  if (group === 'atk2' || group === 'atk3' || group === 'spell' || group === 'hero_parry' || group === 'plunge' || group === 'crouch_slash') sy1 = h - 1;
  if (group === 'die') sy1 = h - 1;
  if (group === 'portrait') { sx0 = 24; sx1 = 72; sy0 = 26; sy1 = 76; }

  const visited = new Uint8Array(w * h);
  let best = null;
  for (let y = sy0; y <= sy1; y++) {
    for (let x = sx0; x <= sx1; x++) {
      const i = y * w + x;
      if (visited[i]) continue;
      if (swordMask && swordMask[i]) continue;
      const p = i * 4;
      if (!isSkin(pixels[p], pixels[p+1], pixels[p+2], pixels[p+3])) continue;
      const q = [[x, y]];
      visited[i] = 1;
      let minX = x, maxX = x, minY = y, maxY = y, cnt = 0, sumX = 0, sumY = 0;
      while (q.length) {
        const [cx, cy] = q.pop();
        cnt++; sumX += cx; sumY += cy;
        if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;
        for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < sx0 || nx > sx1 || ny < sy0 || ny > sy1) continue;
          const ni = ny * w + nx;
          if (visited[ni] || (swordMask && swordMask[ni])) continue;
          const np = ni * 4;
          if (isSkin(pixels[np], pixels[np+1], pixels[np+2], pixels[np+3])) {
            visited[ni] = 1;
            q.push([nx, ny]);
          }
        }
      }
      const bw = maxX - minX + 1, bh = maxY - minY + 1;
      if (group !== 'portrait' && (bw > 24 || bh > 24 || cnt < 10)) continue;
      const score = cnt - (group === 'die' ? 0 : minY * 1.5);
      if (!best || score > best.score) {
        best = { minX, maxX, minY, maxY, cnt, cx: sumX / cnt, cy: sumY / cnt, score };
      }
    }
  }
  return best;
}

function isGeomSword() {
  return false;
}

const FACE_OVERRIDE = {};

const processedFrames = {};
let auditWarnings = [];

for (const group of GROUPS) {
  const isExt = !!mExt[group];
  const frames = isExt ? mExt[group] : mBase[group];
  const src = isExt ? eImg : bImg;
  const srcMask = isExt ? eMask : bMask;
  processedFrames[group] = [];

  for (let idx = 0; idx < frames.length; idx++) {
    const f = frames[idx];
    const w = f.w, h = f.h;
    const buf = Buffer.alloc(w * h * 4);
    const swordMask = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const si = ((f.y + y) * src.info.width + (f.x + x)) * 4;
        const di = (y * w + x) * 4;
        buf[di] = src.data[si];
        buf[di+1] = src.data[si+1];
        buf[di+2] = src.data[si+2];
        buf[di+3] = src.data[si+3];
        if (srcMask) {
          const mCh = srcMask.info.channels;
          swordMask[y * w + x] = srcMask.data[((f.y + y) * srcMask.info.width + (f.x + x)) * mCh] > 120 ? 1 : 0;
        }
        if (isGeomSword(group, idx, x, y)) {
          swordMask[y * w + x] = 1;
        }
      }
    }

    const face = FACE_OVERRIDE[`${group}:${idx}`] || findFaceCluster(buf, w, h, group, idx, swordMask);
    const hairMask = new Uint8Array(w * h);
    let hairCount = 0;

    if (group === 'portrait') {
      // Revert to 100% original portrait pixels and convert ONLY the black hair silhouette to crisp white,
      // stopping cleanly at the artist's dark ink outline separating hair from shoulders/cloak/background!
      const inLeftEyeBrow = (x, y) => x >= 36 && x <= 47 && y >= 47 && y <= 57;
      const inRightEyeBrow = (x, y) => x >= 56 && x <= 68 && y >= 47 && y <= 57;
      const isBlackHairPixel = (r, g, b, a) => {
        if (a < 180) return false;
        if (isSkin(r, g, b, a)) return false;
        const maxC = Math.max(r, g, b);
        if (r - b > 10) return false;          // exclude warm bronze rim & skin shadows
        if (b - r > 32 && b > 95) return false; // exclude blue eye iris
        if (maxC > 118) return false;          // exclude metallic/white highlights
        return maxC >= 28;                     // stop at dark ink outline lines (<= 27) separating hair from cloak/shoulders!
      };

      const q = [];
      // Seed strictly inside the center/top spiky crown (x=28..66, y=12..40), away from outer cloak & shoulders
      for (let y = 12; y <= 40; y++) {
        for (let x = 28; x <= 66; x++) {
          if (inLeftEyeBrow(x, y) || inRightEyeBrow(x, y)) continue;
          const i = y * w + x;
          const p = i * 4;
          if (isBlackHairPixel(buf[p], buf[p+1], buf[p+2], buf[p+3]) && Math.max(buf[p], buf[p+1], buf[p+2]) >= 34) {
            hairMask[i] = 1; q.push([x, y]);
          }
        }
      }
      // Also seed the two forehead bangs cleanly above nose bridge (x=47..55, y=40..51)
      for (let y = 40; y <= 51; y++) {
        for (let x = 47; x <= 55; x++) {
          if (inLeftEyeBrow(x, y) || inRightEyeBrow(x, y)) continue;
          const i = y * w + x;
          const p = i * 4;
          if (!hairMask[i] && isBlackHairPixel(buf[p], buf[p+1], buf[p+2], buf[p+3])) {
            hairMask[i] = 1; q.push([x, y]);
          }
        }
      }

      while (q.length) {
        const [cx, cy] = q.pop();
        for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          const nx = cx + dx, ny = cy + dy;
          // Strict head hair bounds: never spill down onto shoulder cloak (y >= 54 on edges, y >= 57 center)
          if (nx < 16 || nx > 78 || ny < 10 || ny > 54) continue;
          if (ny >= 45 && (nx < 23 || nx > 73)) continue;
          if (ny >= 49 && (nx < 27 || nx > 69)) continue;
          if (inLeftEyeBrow(nx, ny) || inRightEyeBrow(nx, ny)) continue;
          if (ny >= 51 && nx >= 33 && nx <= 64) continue;
          const ni = ny * w + nx;
          if (hairMask[ni]) continue;
          const np = ni * 4;
          if (isBlackHairPixel(buf[np], buf[np+1], buf[np+2], buf[np+3])) {
            hairMask[ni] = 1; q.push([nx, ny]);
          }
        }
      }

      // Close 3-4 tiny interior highlight pinholes inside the hair crown
      const pCopy = new Uint8Array(hairMask);
      for (let y = 14; y <= 44; y++) {
        for (let x = 22; x <= 70; x++) {
          const i = y * w + x;
          if (pCopy[i]) continue;
          const p = i * 4;
          if (buf[p+3] < 180 || isSkin(buf[p], buf[p+1], buf[p+2], buf[p+3])) continue;
          let nc = 0;
          if (pCopy[i-1]) nc++; if (pCopy[i+1]) nc++;
          if (pCopy[i-w]) nc++; if (pCopy[i+w]) nc++;
          if (nc >= 3) hairMask[i] = 1;
        }
      }

      // Subtle glowing silver-white eye glints in portrait (keep original face untouched)
      for (let y = 49; y <= 54; y++) {
        for (let x = 38; x <= 66; x++) {
          const p = (y * w + x) * 4;
          const r = buf[p], g = buf[p+1], b = buf[p+2], a = buf[p+3];
          if (a > 180 && !isSkin(r, g, b, a) && b > r + 12 && b >= 90) {
            buf[p] = 220; buf[p+1] = 242; buf[p+2] = 255;
          }
        }
      }
    } else if (face) {
      const isDieFlat = (group === 'die' && idx >= 2);
      const isSpellGlow = (group === 'spell' && (idx === 2 || idx === 3));
      const headCx = face.cx - 4;
      const headCy = face.minY - 9;
      const maxLeft = Math.max(0, Math.floor(face.minX - (isDieFlat ? 16 : 19)));
      const maxRight = Math.min(w - 1, Math.ceil(face.maxX + (isDieFlat ? 9 : (group === "jump" && idx === 2) ? 18 : 13)));
      const maxTop = Math.max(0, Math.floor(face.minY - 26));
      const maxBottom = isDieFlat ? Math.min(h - 1, Math.ceil(face.maxY + 4)) : Math.min(h - 1, Math.ceil(face.maxY + 1));

      const q = [];
      // Seed across entire upper dome above face (catches separated dark locks at crown top!)
      const seedX0 = Math.max(0, Math.floor(face.minX - 11));
      const seedX1 = Math.min(w - 1, Math.ceil(face.maxX + ((group === "jump" && idx === 2) ? 16 : 10)));
      const seedY0 = Math.max(0, Math.floor(face.minY - 24));
      const seedY1 = Math.min(h - 1, Math.ceil(face.minY + 1));

      for (let y = seedY0; y <= seedY1; y++) {
        for (let x = seedX0; x <= seedX1; x++) {
          if (group === 'hero_uppercut' && x < face.minX - 9) continue;
          const i = y * w + x;
          if (swordMask && swordMask[i]) continue;
          const p = i * 4;
          const ex = (x - headCx) / 18.0;
          const ey = (y - headCy) / 19.0;
          if (ex * ex + ey * ey > 1.25) continue;
          if (isHairCandidate(buf[p], buf[p+1], buf[p+2], buf[p+3], isSpellGlow && y <= face.minY + 1)) {
            hairMask[i] = 1; q.push([x, y]);
          }
        }
      }
      if (group === 'hero_parry' && idx === 2) {
        for (let y = 74; y <= 96; y++) {
          for (let x = 48; x <= Math.min(w - 1, 70); x++) {
            const i = y * w + x;
            if (swordMask && swordMask[i]) continue;
            const p = i * 4;
            if (!hairMask[i] && isHairCandidate(buf[p], buf[p+1], buf[p+2], buf[p+3], false)) {
              hairMask[i] = 1; q.push([x, y]);
            }
          }
        }
      }
      if (q.length < 8) {
        for (let y = Math.max(0, Math.floor(face.minY - 6)); y <= Math.min(h - 1, Math.floor(face.maxY)); y++) {
          for (let x = Math.max(0, Math.floor(face.minX - 10)); x <= Math.min(w - 1, Math.floor(face.maxX)); x++) {
            const i = y * w + x;
            if (swordMask && swordMask[i]) continue;
            const p = i * 4;
            if (!hairMask[i] && isHairCandidate(buf[p], buf[p+1], buf[p+2], buf[p+3], isSpellGlow)) {
              hairMask[i] = 1; q.push([x, y]);
            }
          }
        }
      }

      while (q.length) {
        const [cx, cy] = q.pop();
        for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,-1],[-1,-1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < maxLeft || nx > maxRight || ny < maxTop || ny > maxBottom) continue;
          const rx = (group === "jump" && idx === 2) ? 24.5 : 18.5;
          const ry = (group === "jump" && idx === 2) ? 21.5 : 19.0;
          const ex = (nx - headCx) / rx;
          const ey = (ny - headCy) / ry;
          if (ex * ex + ey * ey > 1.22) continue;
          if (!isDieFlat && ny >= face.maxY - 2 && nx < face.minX - 3) continue;
          if (!isDieFlat && group !== "jump" && ny >= face.minY && nx > face.maxX + 6) continue;
          if (!isDieFlat && ny >= face.maxY && nx > face.maxX) continue;
          if (group === 'hero_uppercut' && nx < face.minX - 9) continue;

          const ni = ny * w + nx;
          if (hairMask[ni] || (swordMask && swordMask[ni])) continue;
          const np = ni * 4;
          const allowV = isSpellGlow && ny <= face.minY + 1 && nx <= face.maxX + 5;
          if (isHairCandidate(buf[np], buf[np+1], buf[np+2], buf[np+3], allowV)) {
            hairMask[ni] = 1; q.push([nx, ny]);
          }
        }
      }

      // Silver-cyan glowing eyes inside face box
      for (let y = Math.max(0, face.minY + 1); y <= Math.min(h - 1, face.maxY - 1); y++) {
        for (let x = Math.max(0, face.minX + 1); x <= Math.min(w - 1, face.maxX); x++) {
          const p = (y * w + x) * 4;
          const r = buf[p], g = buf[p+1], b = buf[p+2], a = buf[p+3];
          if (a > 180 && !isSkin(r, g, b, a) && b > r + 10 && b >= 90) {
            buf[p] = 205; buf[p+1] = 246; buf[p+2] = 255;
          }
        }
      }
    } else {
      auditWarnings.push(`${group}[${idx}]: NO FACE FOUND`);
    }

    let minL = 255, maxL = 0;
    for (let i = 0; i < w * h; i++) {
      if (!hairMask[i]) continue;
      hairCount++;
      const p = i * 4;
      const l = 0.299 * buf[p] + 0.587 * buf[p+1] + 0.114 * buf[p+2];
      if (l < minL) minL = l;
      if (l > maxL) maxL = l;
    }

    const span = Math.max(14, maxL - minL);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!hairMask[i]) continue;
        const p = i * 4;
        const l = 0.299 * buf[p] + 0.587 * buf[p+1] + 0.114 * buf[p+2];
        const t = Math.max(0, Math.min(1, (l - minL) / span));
        if (group === 'portrait') {
          // Pure crisp neutral white / silver-grey shading directly mapped from original black hair luminance!
          const u = Math.max(0, Math.min(1, Math.pow(t, 0.75)));
          const v = Math.round(148 + u * 107); // #9498a2 deep strand shadow -> #ffffff bright tip
          buf[p] = Math.min(255, v);
          buf[p+1] = Math.min(255, v + 1);
          buf[p+2] = Math.min(255, v + 5);
        } else {
          const normY = face ? Math.max(0, Math.min(1, 1 - (y - (face.minY - 12)) / 20)) : 0.5;
          const v = t * 0.78 + normY * 0.22;
          let nr, ng, nb;
          if (v >= 0.76) { nr = 255; ng = 255; nb = 255; }
          else if (v >= 0.50) { nr = 224; ng = 238; nb = 254; }
          else if (v >= 0.26) { nr = 176; ng = 202; nb = 234; }
          else { nr = 122; ng = 152; nb = 194; }
          buf[p] = nr; buf[p+1] = ng; buf[p+2] = nb;
        }
      }
    }

    if (group !== 'portrait') for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (hairMask[i] || (swordMask && swordMask[i])) continue;
        const p = i * 4;
        if (buf[p+3] < 160) continue;
        const lum = 0.299 * buf[p] + 0.587 * buf[p+1] + 0.114 * buf[p+2];
        if (lum >= 38) continue;
        if (hairMask[i-1] || hairMask[i+1] || hairMask[i-w] || hairMask[i+w]) {
          buf[p] = 44; buf[p+1] = 60; buf[p+2] = 92;
        }
      }
    }

    if (hairCount < 180 && group !== 'die') {
      auditWarnings.push(`${group}[${idx}]: low hairCount=${hairCount} face=${face ? `${face.minX}..${face.maxX},${face.minY}..${face.maxY}` : 'null'}`);
    }
    processedFrames[group].push({ f, w, h, buf, hairCount });
  }
}

console.log('Audit warnings:', auditWarnings.length ? auditWarnings : 'NONE! All 60 frames clean.');
for (const g of GROUPS) {
  console.log(g.padEnd(15), processedFrames[g].map(x => x.hairCount).join(', '));
}

const ATLAS_W = 1280;
const PAD = 2;
let cx = PAD, cy = PAD, rowH = 0;
const placements = [];
for (const g of GROUPS) {
  for (let idx = 0; idx < processedFrames[g].length; idx++) {
    const item = processedFrames[g][idx];
    if (cx + item.w + PAD > ATLAS_W) { cx = PAD; cy += rowH + PAD; rowH = 0; }
    placements.push({ g, idx, x: cx, y: cy, item });
    cx += item.w + PAD;
    if (item.h > rowH) rowH = item.h;
  }
}
const ATLAS_H = cy + rowH + PAD;
const atlasBuf = Buffer.alloc(ATLAS_W * ATLAS_H * 4, 0);
const metaOut = {};

for (const pl of placements) {
  const { g, x, y, item } = pl;
  if (!metaOut[g]) metaOut[g] = [];
  metaOut[g].push({ x, y, w: item.w, h: item.h, ax: item.f.ax, ay: item.f.ay });
  for (let py = 0; py < item.h; py++) {
    for (let px = 0; px < item.w; px++) {
      const si = (py * item.w + px) * 4;
      const di = ((y + py) * ATLAS_W + (x + px)) * 4;
      atlasBuf[di] = item.buf[si]; atlasBuf[di+1] = item.buf[si+1];
      atlasBuf[di+2] = item.buf[si+2]; atlasBuf[di+3] = item.buf[si+3];
    }
  }
}

await sharp(atlasBuf, { raw: { width: ATLAS_W, height: ATLAS_H, channels: 4 } })
  .webp({ lossless: true, effort: 6 })
  .toFile('assets/atlas_hero_ui.webp');
fs.writeFileSync('assets/atlas_hero_ui_meta.json', JSON.stringify(metaOut));
console.log(`Wrote assets/atlas_hero_ui.webp (${ATLAS_W}x${ATLAS_H})`);

const QA_W = 1280;
let qx = 8, qy = 8, qRowH = 0;
const qaItems = [];
for (const g of GROUPS) {
  for (const item of processedFrames[g]) {
    if (qx + item.w + 6 > QA_W) { qx = 8; qy += qRowH + 8; qRowH = 0; }
    qaItems.push({ x: qx, y: qy, item });
    qx += item.w + 6;
    if (item.h > qRowH) qRowH = item.h;
  }
}
const QA_H = qy + qRowH + 12;
const qaBuf = Buffer.alloc(QA_W * QA_H * 4);
for (let i = 0; i < QA_W * QA_H; i++) {
  qaBuf[i*4] = 20; qaBuf[i*4+1] = 19; qaBuf[i*4+2] = 31; qaBuf[i*4+3] = 255;
}
for (const qi of qaItems) {
  const { x, y, item } = qi;
  for (let py = 0; py < item.h; py++) {
    for (let px = 0; px < item.w; px++) {
      const si = (py * item.w + px) * 4;
      const a = item.buf[si+3];
      if (!a) continue;
      const af = a / 255;
      const di = ((y + py) * QA_W + (x + px)) * 4;
      qaBuf[di] = Math.round(qaBuf[di]*(1-af) + item.buf[si]*af);
      qaBuf[di+1] = Math.round(qaBuf[di+1]*(1-af) + item.buf[si+1]*af);
      qaBuf[di+2] = Math.round(qaBuf[di+2]*(1-af) + item.buf[si+2]*af);
      qaBuf[di+3] = 255;
    }
  }
}
await sharp(qaBuf, { raw: { width: QA_W, height: QA_H, channels: 4 } }).png().toFile('assets/_qa_ui_55_skip.png');
console.log('Wrote assets/_qa_ui_55_skip.png');
