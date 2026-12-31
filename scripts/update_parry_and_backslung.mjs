import fs from 'fs';
import sharp from 'sharp';

const SRC_DIR = '/tmp/backup_atlases';
const mBaseSrc = JSON.parse(fs.readFileSync(`${SRC_DIR}/atlas_meta.json`, 'utf8'));
const mExtSrc = JSON.parse(fs.readFileSync(`${SRC_DIR}/atlas_ext_meta.json`, 'utf8'));
const baseImg = await sharp(`${SRC_DIR}/atlas.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const extImg = await sharp(`${SRC_DIR}/atlas_ext.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

function extractFrame(src, f) {
  const data = new Uint8Array(f.w * f.h * 4);
  for (let y = 0; y < f.h; y++) {
    for (let x = 0; x < f.w; x++) {
      const si = ((f.y + y) * src.info.width + (f.x + x)) * 4;
      const di = (y * f.w + x) * 4;
      data[di] = src.data[si];
      data[di + 1] = src.data[si + 1];
      data[di + 2] = src.data[si + 2];
      data[di + 3] = src.data[si + 3];
    }
  }
  return { data, swordMask: new Uint8Array(f.w * f.h), w: f.w, h: f.h, ax: f.ax, ay: f.ay };
}

function padFrame(fr, padL, padR, padT, padB) {
  const nw = fr.w + padL + padR;
  const nh = fr.h + padT + padB;
  const out = new Uint8Array(nw * nh * 4);
  const outMask = new Uint8Array(nw * nh);
  for (let y = 0; y < fr.h; y++) {
    for (let x = 0; x < fr.w; x++) {
      const si = (y * fr.w + x) * 4;
      const di = ((y + padT) * nw + (x + padL)) * 4;
      out[di] = fr.data[si];
      out[di + 1] = fr.data[si + 1];
      out[di + 2] = fr.data[si + 2];
      out[di + 3] = fr.data[si + 3];
      if (fr.swordMask) outMask[(y + padT) * nw + (x + padL)] = fr.swordMask[y * fr.w + x];
    }
  }
  return {
    data: out,
    swordMask: outMask,
    w: nw,
    h: nh,
    ax: fr.ax + padL,
    ay: fr.ay + padT,
    origOffsetX: padL,
    origOffsetY: padT,
  };
}

function trimFrame(fr) {
  let minX = fr.w, maxX = -1, minY = fr.h, maxY = -1;
  for (let y = 0; y < fr.h; y++) {
    for (let x = 0; x < fr.w; x++) {
      if (fr.data[(y * fr.w + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return fr;
  const tw = maxX - minX + 1;
  const th = maxY - minY + 1;
  const out = new Uint8Array(tw * th * 4);
  const outMask = new Uint8Array(tw * th);
  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      const si = ((minY + y) * fr.w + (minX + x)) * 4;
      const di = (y * tw + x) * 4;
      out[di] = fr.data[si];
      out[di + 1] = fr.data[si + 1];
      out[di + 2] = fr.data[si + 2];
      out[di + 3] = fr.data[si + 3];
      if (fr.swordMask) outMask[y * tw + x] = fr.swordMask[(minY + y) * fr.w + (minX + x)];
    }
  }
  return {
    data: out,
    swordMask: outMask,
    w: tw,
    h: th,
    ax: Math.round((fr.ax - minX) * 10) / 10,
    ay: Math.round((fr.ay - minY) * 10) / 10,
  };
}

function flipFrameX(fr) {
  const out = new Uint8Array(fr.w * fr.h * 4);
  const outMask = new Uint8Array(fr.w * fr.h);
  for (let y = 0; y < fr.h; y++) {
    for (let x = 0; x < fr.w; x++) {
      const sx = fr.w - 1 - x;
      const si = (y * fr.w + sx) * 4;
      const di = (y * fr.w + x) * 4;
      out[di] = fr.data[si];
      out[di + 1] = fr.data[si + 1];
      out[di + 2] = fr.data[si + 2];
      out[di + 3] = fr.data[si + 3];
      if (fr.swordMask) outMask[y * fr.w + x] = fr.swordMask[y * fr.w + sx];
    }
  }
  return { ...fr, data: out, swordMask: outMask, ax: fr.w - fr.ax };
}

function isSkin(r, g, b, a) {
  if (a < 150) return false;
  return r >= 145 && r <= 248 && g >= 82 && g <= 198 && b >= 45 && b <= 160 && (r - g) >= 16 && (g - b) >= 6;
}

function findFace(fr, group, idx) {
  let sx0 = 0, sx1 = fr.w - 1, sy0 = 0, sy1 = Math.floor(fr.h * 0.72);
  if (group === 'dash' && idx === 1) { sx0 = Math.floor(fr.w * 0.55); sy1 = Math.floor(fr.h * 0.65); }
  const vis = new Uint8Array(fr.w * fr.h);
  let best = null;
  for (let y = sy0; y <= sy1; y++) {
    for (let x = sx0; x <= sx1; x++) {
      const i = y * fr.w + x;
      if (vis[i]) continue;
      const p = i * 4;
      if (!isSkin(fr.data[p], fr.data[p + 1], fr.data[p + 2], fr.data[p + 3])) continue;
      const q = [[x, y]];
      vis[i] = 1;
      let minX = x, maxX = x, minY = y, maxY = y, cnt = 0, sumX = 0, sumY = 0;
      while (q.length) {
        const [cx, cy] = q.pop();
        cnt++; sumX += cx; sumY += cy;
        if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < sx0 || nx > sx1 || ny < sy0 || ny > sy1) continue;
          const ni = ny * fr.w + nx;
          if (vis[ni]) continue;
          const np = ni * 4;
          if (isSkin(fr.data[np], fr.data[np + 1], fr.data[np + 2], fr.data[np + 3])) {
            vis[ni] = 1;
            q.push([nx, ny]);
          }
        }
      }
      const bw = maxX - minX + 1, bh = maxY - minY + 1;
      if (bw > 24 || bh > 24 || cnt < 10) continue;
      const score = cnt - minY * 1.5;
      if (!best || score > best.score) best = { minX, maxX, minY, maxY, cnt, cx: sumX / cnt, cy: sumY / cnt, score };
    }
  }
  return best;
}

// Erase ONLY the old upside-down back-slung Buster Sword blade from the backup atlas frames
function eraseOldBackSword(fr, group, idx) {
  const out = new Uint8Array(fr.data);
  const { w, h } = fr;
  const face = findFace(fr, group, idx);
  if (!face) return { ...fr, data: out };
  let anchorX = face.cx - 7;
  let anchorY = face.minY + 15;
  let angle = -2.40;
  let bladeLen = 62;
  if (group === 'run') { angle = -2.62; bladeLen = 64; anchorX -= 2; }
  else if (group === 'jump') { angle = -2.52; bladeLen = 62; }
  else if (group === 'dash') { angle = idx === 1 ? -2.84 : -2.66; bladeLen = 64; anchorY += idx === 1 ? 3 : 1; }
  else if (group === 'spell') { angle = -2.38; bladeLen = 62; }
  else if (group === 'hurt') { angle = -2.26; bladeLen = 60; }
  else if (group === 'die') { angle = -2.18; bladeLen = 58; }

  const ca = Math.cos(angle), sa = Math.sin(angle);
  const nx = -sa, ny = ca;
  const maxU = 9.5 + bladeLen + 3.0;
  const minXGuard = Math.max(0, face.minX - 9);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      if (out[p + 3] === 0) continue;
      if (x >= minXGuard && y >= face.minY - 18) continue;
      const dx = x - anchorX, dy = y - anchorY;
      const u = dx * ca + dy * sa;
      const v = Math.abs(dx * nx + dy * ny);
      if (u >= 2 && u <= maxU && v <= 9.0) {
        const r = out[p], g = out[p + 1], b = out[p + 2];
        const isOutline = Math.abs(r - 23) <= 8 && Math.abs(g - 19) <= 8 && Math.abs(b - 32) <= 8;
        const isSilver = r >= 165 && g >= 180 && b >= 200;
        const isSteel = r >= 26 && r <= 135 && g >= 30 && g <= 145 && b >= 42 && b <= 168 && (b - r) >= 12 && (b - r) <= 42;
        const isHole = r <= 28 && g <= 34 && b <= 46;
        const isCollar = u <= 11 && r >= 140 && g >= 95 && b <= 95;
        if (isOutline || isSilver || isSteel || isHole || isCollar) {
          out[p] = 0; out[p + 1] = 0; out[p + 2] = 0; out[p + 3] = 0;
        }
      }
    }
  }
  // Clean 1-2px isolated dark outline specks left over from old blade
  const out2 = new Uint8Array(out);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < Math.min(w - 1, minXGuard); x++) {
      const p = (y * w + x) * 4;
      if (out[p + 3] === 0) continue;
      const dx = x - anchorX, dy = y - anchorY;
      const u = dx * ca + dy * sa;
      const v = Math.abs(dx * nx + dy * ny);
      if (u < 6 || u > maxU + 2 || v > 10.5) continue;
      let liveN = 0;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (out[((y + oy) * w + (x + ox)) * 4 + 3] > 20) liveN++;
      }
      if (liveN <= 1) { out2[p] = 0; out2[p + 1] = 0; out2[p + 2] = 0; out2[p + 3] = 0; }
    }
  }
  // Inpaint erased sword hole inside dash[1]'s horizontal purple motion blur!
  if (group === 'dash' && idx === 1) {
    const inp = new Uint8Array(out2);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < Math.min(w, minXGuard); x++) {
        const p = (y * w + x) * 4;
        if (out2[p + 3] > 20) continue;
        // Only fill if it was originally opaque in the source frame (part of the old blade overlapping the trail)
        if (fr.data[p + 3] < 200) continue;
        // Find nearest surviving horizontal neighbor (prefer left/right speed-line color!)
        let lx = -1, rx = -1;
        for (let k = x - 1; k >= 0 && x - k <= 60; k--) {
          if (out2[(y * w + k) * 4 + 3] > 180) { lx = k; break; }
        }
        for (let k = x + 1; k < Math.min(w, minXGuard) && k - x <= 40; k++) {
          if (out2[(y * w + k) * 4 + 3] > 180) { rx = k; break; }
        }
        if (lx >= 0 && rx >= 0) {
          const t = (x - lx) / (rx - lx);
          const lp = (y * w + lx) * 4, rp = (y * w + rx) * 4;
          inp[p] = Math.round(out2[lp] * (1 - t) + out2[rp] * t);
          inp[p + 1] = Math.round(out2[lp + 1] * (1 - t) + out2[rp + 1] * t);
          inp[p + 2] = Math.round(out2[lp + 2] * (1 - t) + out2[rp + 2] * t);
          inp[p + 3] = Math.round(out2[lp + 3] * (1 - t) + out2[rp + 3] * t);
        } else if (lx >= 0) {
          const lp = (y * w + lx) * 4;
          inp[p] = out2[lp]; inp[p + 1] = out2[lp + 1]; inp[p + 2] = out2[lp + 2]; inp[p + 3] = out2[lp + 3];
        } else if (rx >= 0) {
          const rp = (y * w + rx) * 4;
          inp[p] = out2[rp]; inp[p + 1] = out2[rp + 1]; inp[p + 2] = out2[rp + 2]; inp[p + 3] = out2[rp + 3];
        }
      }
    }
    return { ...fr, data: inp };
  }
  return { ...fr, data: out2 };
}

// Erase old weapon pixels inside parry/attack body donor frames
function eraseParryBodyWeapon(fr, donorName) {
  const ox = fr.origOffsetX || 0;
  const oy = fr.origOffsetY || 0;
  const { w, h, data } = fr;
  const erase = (pred) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      if (data[p + 3] === 0) continue;
      if (pred(x - ox, y - oy, data[p], data[p + 1], data[p + 2], data[p + 3])) {
        data[p] = 0; data[p + 1] = 0; data[p + 2] = 0; data[p + 3] = 0;
      }
    }
  };
  if (donorName === 'parry0') {
    erase((rx, ry, r, g, b) => {
      if (rx >= 58 && ry <= 86) return true;
      if (rx >= 54 && rx < 58 && ry <= 58 && (r >= 135 || (r < 60 && g < 65 && b < 82))) return true;
      return false;
    });
  } else if (donorName === 'crouch0') {
    erase((rx, ry) => rx >= 47 && ry >= 48);
    erase((rx, ry, r, g, b) => rx >= 38 && ry >= 56 && (r > 130 || (r >= 40 && r <= 75 && b - r >= 10)));
  } else if (donorName === 'atk1_1') {
    erase((rx, ry) => rx >= 48);
    erase((rx, ry, r, g, b) => rx >= 40 && ry >= 14 && ry <= 46 && (r > 160 || (b - r >= 14 && r < 110)));
  } else if (donorName === 'atk3_1') {
    erase((rx, ry) => rx >= 47 && ry >= 10 && ry <= 95);
  } else if (donorName === 'atk3_2') {
    erase((rx, ry) => rx >= 42 && ry >= 38);
    erase((rx, ry, r, g, b) => rx >= 38 && ry >= 26 && (b > 95 || r > 155));
    // Remove leftover purple/lavender motion smear AND bright white arc specks above head/shoulders
    erase((rx, ry, r, g, b) => ry <= 48 && b >= r + 14 && (b > 110 || (r > 70 && g < b - 18)));
    erase((rx, ry, r, g, b) => rx >= 48 && ry <= 56 && b > r + 10);
    erase((rx, ry, r, g, b) => rx >= 38 && ry <= 48 && r > 140 && g > 135 && b > 165);
    erase((rx, ry) => rx >= 54 && ry <= 46);
  } else if (donorName === 'atk2_2') {
    erase((rx, ry) => rx >= 44 && ry <= 86);
    erase((rx, ry, r, g, b) => ry <= 72 && rx <= 48 && b > r + 15);
    // Remove small dark leftover arc fragment under sword/chest
    erase((rx, ry) => rx >= 54 && ry >= 68 && ry <= 130);
  } else if (donorName === 'atk3_0') {
    erase((rx, ry) => rx <= 58 && ry <= 78 && !(rx >= 40 && ry >= 58));
    // Remove leftover old gold/brass crossguard & steel stubs near hands
    erase((rx, ry, r, g, b) => rx >= 28 && rx <= 58 && ry >= 52 && ry <= 84 && (
      (r >= 150 && g >= 100 && b <= 98) || // brass guard
      (r >= 150 && g >= 160 && b >= 180) || // silver glint
      (b - r >= 14 && r < 115)              // steel blue
    ));
  } else if (donorName === 'atk1_3') {
    erase((rx, ry) => rx >= 44 && ry >= 24);
  }
}

// Authentic crisp pixel-art Cloud Strife Buster Sword renderer (tracks swordMask!)
function drawBusterSword(fr, {
  hx, hy,
  angle = 0,
  bladeLen = 76,
  halfW = 7.4,
  edgeSide = 1,
  hiltBack = 16,
  hiltFwd = 4,
  behind = false,
  preserveHandRad = 0,
  motionTrail = false,
  arcSweep = null, // { fromAngle, toAngle, rIn, rOut, color, alpha }
  sparkFlare = null, // { x, y, r, color }
}) {
  const w = fr.w, h = fr.h;
  const ca = Math.cos(angle), sa = Math.sin(angle);
  const nx = -sa, ny = ca;
  const collarEnd = hiltFwd + 5.5;
  const tipStart = collarEnd + bladeLen * 0.78;
  const totalTip = collarEnd + bladeLen;

  const sw = new Uint8Array(w * h * 4);
  const bodyMask = new Uint8Array(w * h);
  const m1U = collarEnd + 7.5;
  const m2U = collarEnd + 16.0;
  const mS = -halfW * 0.24;

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const dx = px - hx;
      const dy = py - hy;
      const u = dx * ca + dy * sa;
      const v = dx * nx + dy * ny;
      const s = v * edgeSide;
      const idx = py * w + px;
      const p = idx * 4;

      // 1. Pommel cap
      if (u >= -hiltBack - 3.0 && u < -hiltBack && Math.abs(v) <= 3.1) {
        bodyMask[idx] = 1;
        const rim = Math.abs(v) > 1.9;
        sw[p] = rim ? 156 : 238; sw[p + 1] = rim ? 108 : 190; sw[p + 2] = rim ? 42 : 90; sw[p + 3] = 255;
        continue;
      }

      // 2. Wrapped leather hilt (high-contrast crimson/brown cord wrap!)
      if (u >= -hiltBack && u < hiltFwd && Math.abs(v) <= 2.3) {
        bodyMask[idx] = 1;
        const wrap = Math.floor(u + 40) % 3 === 0;
        const hi = v < -0.5;
        sw[p] = wrap ? 142 : (hi ? 112 : 76);
        sw[p + 1] = wrap ? 42 : (hi ? 46 : 30);
        sw[p + 2] = wrap ? 42 : (hi ? 48 : 32);
        sw[p + 3] = 255;
        continue;
      }

      // 3. Heavy bolted steel & brass crossguard / collar
      if (u >= hiltFwd && u < collarEnd && Math.abs(v) <= halfW + 1.5) {
        bodyMask[idx] = 1;
        const isBrass = u < hiltFwd + 2.3 || (Math.abs(Math.abs(v) - (halfW + 0.6)) < 1.15);
        const isRivet = !isBrass && Math.abs(u - (hiltFwd + 3.8)) < 1.05 && (Math.abs(Math.abs(v) - 3.6) < 1.05);
        if (isBrass) {
          sw[p] = s > 0 ? 236 : 168; sw[p + 1] = s > 0 ? 188 : 120; sw[p + 2] = s > 0 ? 86 : 48; sw[p + 3] = 255;
        } else if (isRivet) {
          sw[p] = 232; sw[p + 1] = 238; sw[p + 2] = 252; sw[p + 3] = 255;
        } else {
          sw[p] = s > 0 ? 132 : 76; sw[p + 1] = s > 0 ? 140 : 82; sw[p + 2] = s > 0 ? 162 : 102; sw[p + 3] = 255;
        }
        continue;
      }

      // 4. Colossal Buster Sword slab blade
      if (u >= collarEnd && u <= totalTip) {
        let sMin = -halfW;
        let sMax = halfW;
        if (u > tipStart) {
          const t = (u - tipStart) / Math.max(1, totalTip - tipStart);
          sMin = -halfW + t * (halfW * 2.02);
          sMax = halfW - Math.max(0, t - 0.72) * 2.6;
        }
        if (s >= sMin && s <= sMax) {
          const d1 = Math.hypot(u - m1U, s - mS);
          const d2 = Math.hypot(u - m2U, s - mS);
          if (d1 < 2.35 || d2 < 2.35) {
            bodyMask[idx] = 2;
            const dMin = Math.min(d1, d2);
            if (dMin < 1.35) {
              sw[p] = 16; sw[p + 1] = 22; sw[p + 2] = 34; sw[p + 3] = 255;
            } else {
              sw[p] = 114; sw[p + 1] = 126; sw[p + 2] = 152; sw[p + 3] = 255;
            }
            continue;
          }
          bodyMask[idx] = 1;
          const uBlade = u - collarEnd;
          if (uBlade < 2.4) {
            const isBolt = Math.abs(s + 3.8) < 0.95 || Math.abs(s) < 0.95 || Math.abs(s - 3.6) < 0.95;
            if (isBolt) { sw[p] = 186; sw[p + 1] = 198; sw[p + 2] = 220; sw[p + 3] = 255; }
            else { sw[p] = 68; sw[p + 1] = 74; sw[p + 2] = 94; sw[p + 3] = 255; }
            continue;
          }
          const bevelSplit = 1.25;
          const sheen = Math.sin(uBlade * 0.22 - s * 0.25) > 0.72;
          if (s < -halfW + 1.45) {
            sw[p] = 88; sw[p + 1] = 96; sw[p + 2] = 122; sw[p + 3] = 255;
          } else if (s < bevelSplit) {
            const midRidg = Math.abs(s + halfW * 0.35) < 0.95;
            sw[p] = midRidg ? 58 : 44; sw[p + 1] = midRidg ? 64 : 49; sw[p + 2] = midRidg ? 84 : 66; sw[p + 3] = 255;
          } else if (s < bevelSplit + 1.0) {
            sw[p] = 32; sw[p + 1] = 36; sw[p + 2] = 50; sw[p + 3] = 255;
          } else if (s > sMax - 1.35 || u > totalTip - 3.0) {
            sw[p] = 244; sw[p + 1] = 249; sw[p + 2] = 255; sw[p + 3] = 255;
          } else {
            sw[p] = sheen ? 228 : 182; sw[p + 1] = sheen ? 236 : 196; sw[p + 2] = sheen ? 250 : 218; sw[p + 3] = 255;
          }
        }
      }
    }
  }

  // 1px dark pixel-art ink outline (#171320)
  const outSw = new Uint8Array(sw);
  for (let py = 1; py < h - 1; py++) {
    for (let px = 1; px < w - 1; px++) {
      const idx = py * w + px;
      if (bodyMask[idx] > 0) continue;
      if (bodyMask[idx - 1] || bodyMask[idx + 1] || bodyMask[idx - w] || bodyMask[idx + w]) {
        const p = idx * 4;
        outSw[p] = 23; outSw[p + 1] = 19; outSw[p + 2] = 32; outSw[p + 3] = 255;
      }
    }
  }

  // Optional sweeping curved slash crescent arc BEHIND the cutting edge!
  const arcBuf = new Uint8Array(w * h * 4);
  if (arcSweep) {
    const { fromAngle, toAngle, rIn, rOut, color = [255, 224, 130], edgeColor = [255, 252, 232], alpha = 215 } = arcSweep;
    const span = toAngle - fromAngle;
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const dx = px - hx, dy = py - hy;
        const r = Math.hypot(dx, dy);
        if (r < rIn || r > rOut) continue;
        let a = Math.atan2(dy, dx);
        // Normalize angle relative to fromAngle along sweep direction
        let diff = a - fromAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (span > 0) {
          if (diff < -0.05 || diff > span + 0.05) continue;
        } else {
          if (diff > 0.05 || diff < span - 0.05) continue;
        }
        const tA = Math.max(0, Math.min(1, diff / span)); // 0 = tail, 1 = leading blade edge
        // Crescent tapers down smoothly toward the trailing tail!
        const innerTaper = rIn + (rOut - rIn) * (1 - Math.pow(tA, 0.72)) * 0.85;
        if (r < innerTaper) continue;
        const tR = (r - innerTaper) / Math.max(1, rOut - innerTaper); // 0 = inner, 1 = outer razor edge
        const thickFade = Math.sin(Math.min(1, tR) * Math.PI * 0.94);
        const tailFade = Math.pow(tA, 1.15);
        const fa = thickFade * tailFade;
        const pxA = Math.round(Math.max(0, Math.min(1, fa)) * alpha);
        if (pxA < 22) continue;
        const p = (py * w + px) * 4;
        const hot = tR > 0.68 && tA > 0.35;
        const streak = tR > 0.45 && tR < 0.62 && tA > 0.28;
        arcBuf[p] = hot ? edgeColor[0] : (streak ? Math.min(255, color[0] + 22) : color[0]);
        arcBuf[p + 1] = hot ? edgeColor[1] : (streak ? Math.min(255, color[1] + 22) : color[1]);
        arcBuf[p + 2] = hot ? edgeColor[2] : (streak ? Math.min(255, color[2] + 22) : color[2]);
        arcBuf[p + 3] = pxA;
      }
    }
  }

  // Optional straight motion wake trailing off blade edge
  if (motionTrail) {
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const idx = py * w + px;
        if (outSw[idx * 4 + 3] > 0) continue;
        const dx = px - hx, dy = py - hy;
        const u = dx * ca + dy * sa;
        const s = (dx * nx + dy * ny) * edgeSide;
        const uStart = collarEnd + 12;
        const uEnd = totalTip + 10;
        if (u >= uStart && u <= uEnd && s >= -halfW - 14 && s <= halfW - 1) {
          const t = (u - uStart) / Math.max(1, uEnd - uStart);
          const wakeSpan = (6 + Math.sin(t * Math.PI * 0.85) * 11) * (1 - t * 0.3);
          const distInside = halfW - 1 - s;
          if (distInside > 0 && distInside <= wakeSpan) {
            const fade = (1 - distInside / wakeSpan) * Math.pow(t, 0.75) * (1 - Math.max(0, t - 0.85) * 4);
            const a = Math.round(Math.max(0, Math.min(1, fade)) * 185);
            if (a > 24 && arcBuf[idx * 4 + 3] < a) {
              const p = idx * 4;
              arcBuf[p] = 255; arcBuf[p + 1] = 232; arcBuf[p + 2] = 164; arcBuf[p + 3] = a;
            }
          }
        }
      }
    }
  }

  // Composite arcBuf under sword
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4;
      const aa = arcBuf[i + 3];
      if (aa === 0) continue;
      if (behind && fr.data[i + 3] > 160) continue;
      const af = aa / 255;
      const da = fr.data[i + 3];
      if (da === 0) {
        fr.data[i] = arcBuf[i]; fr.data[i + 1] = arcBuf[i + 1]; fr.data[i + 2] = arcBuf[i + 2]; fr.data[i + 3] = aa;
      } else {
        // Additive glow blend over body/edge
        fr.data[i] = Math.min(255, Math.round(fr.data[i] + arcBuf[i] * af * 0.72));
        fr.data[i + 1] = Math.min(255, Math.round(fr.data[i + 1] + arcBuf[i + 1] * af * 0.72));
        fr.data[i + 2] = Math.min(255, Math.round(fr.data[i + 2] + arcBuf[i + 2] * af * 0.72));
        fr.data[i + 3] = Math.max(da, aa);
      }
    }
  }

  // Composite sword onto frame buffer
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4;
      const saAlpha = outSw[i + 3];
      if (saAlpha === 0) continue;
      const da = fr.data[i + 3];
      if (behind) {
        if (da > 160) continue;
      } else if (preserveHandRad > 0) {
        if (da > 160 && Math.hypot(px - hx, py - hy) <= preserveHandRad) continue;
      }
      if (saAlpha >= 250 || da === 0) {
        fr.data[i] = outSw[i]; fr.data[i + 1] = outSw[i + 1]; fr.data[i + 2] = outSw[i + 2]; fr.data[i + 3] = saAlpha;
        if (fr.swordMask && saAlpha > 120) fr.swordMask[py * w + px] = 255;
      } else {
        const af = saAlpha / 255;
        fr.data[i] = Math.round(fr.data[i] * (1 - af) + outSw[i] * af);
        fr.data[i + 1] = Math.round(fr.data[i + 1] * (1 - af) + outSw[i + 1] * af);
        fr.data[i + 2] = Math.round(fr.data[i + 2] * (1 - af) + outSw[i + 2] * af);
        fr.data[i + 3] = Math.max(da, saAlpha);
      }
    }
  }

  // Optional 4-point golden-white deflection spark flare on impact frame
  if (sparkFlare) {
    const { x: fx, y: fy, r = 20 } = sparkFlare;
    for (let py = Math.max(0, Math.floor(fy - r)); py <= Math.min(h - 1, Math.ceil(fy + r)); py++) {
      for (let px = Math.max(0, Math.floor(fx - r)); px <= Math.min(w - 1, Math.ceil(fx + r)); px++) {
        const dx = px - fx, dy = py - fy;
        const d = Math.hypot(dx, dy);
        if (d > r) continue;
        // Sharp cross-star glint + warm core
        const star = Math.exp(-Math.abs(dx) * 0.45) * Math.exp(-Math.abs(dy) * 0.14)
                   + Math.exp(-Math.abs(dy) * 0.45) * Math.exp(-Math.abs(dx) * 0.14);
        const core = Math.exp(-(d * d) / (r * r * 0.08));
        const val = Math.min(1, star * 0.8 + core);
        if (val < 0.18) continue;
        const i = (py * w + px) * 4;
        const cr = val > 0.7 ? 255 : 255;
        const cg = val > 0.7 ? 252 : 212;
        const cb = val > 0.7 ? 226 : 96;
        const af = val * 0.92;
        fr.data[i] = Math.min(255, Math.round(fr.data[i] * (1 - af * 0.5) + cr * af));
        fr.data[i + 1] = Math.min(255, Math.round(fr.data[i + 1] * (1 - af * 0.5) + cg * af));
        fr.data[i + 2] = Math.min(255, Math.round(fr.data[i + 2] * (1 - af * 0.5) + cb * af));
        fr.data[i + 3] = Math.max(fr.data[i + 3], Math.round(af * 255));
      }
    }
  }
}

// HILT-UP, BLADE-DOWN iconic back carry!
// Pommel & wrapped crimson/leather handle stick UP-LEFT clearly above Vaelen's shoulder
// so he can naturally reach over his shoulder to grab the hilt without touching the blade!
function applyHiltUpBackSword(cleanFr, group, idx, angleOverride = null) {
  const padded = padFrame(cleanFr, 48, 56, 42, 26);
  const face = findFace(padded, group, idx);
  // Default grip center sits RIGHT above/behind Vaelen's back shoulder
  let hx = padded.ax - 10;
  let hy = padded.ay - 52;
  let angle = 0.78;      // +0.78 rad (+45° down-right) -> hilt sticks UP-LEFT (-135°)!
  let bladeLen = 60;
  let hiltBack = 18;
  if (face) {
    hx = face.cx - 10;
    hy = face.minY + 12;
    if (group === 'idle') { angle = 0.60; bladeLen = 58; }
    else if (group === 'run') { angle = 0.44; bladeLen = 58; hx -= 4; hy -= 2; }
    else if (group === 'jump') { angle = 0.54; bladeLen = 58; hx -= 1; }
    else if (group === 'dash') { angle = idx === 1 ? 0.28 : 0.40; bladeLen = 58; hx -= 4; hy -= 1; }
    else if (group === 'spell') { angle = 0.62; bladeLen = 58; }
    else if (group === 'hurt') { angle = 0.56; bladeLen = 56; }
    else if (group === 'die') { angle = 0.52; bladeLen = 54; }
  }
  if (angleOverride !== null) angle = angleOverride;

  // Draw the blade BEHIND Vaelen's torso/cloak so it rests naturally on his back,
  // AND draw the wrapped hilt + pommel clearly visible over his shoulder!
  drawBusterSword(padded, {
    hx,
    hy,
    angle,
    bladeLen,
    halfW: 7.0,
    edgeSide: 1,
    hiltBack,
    hiltFwd: 3.5,
    behind: true,
  });
  return trimFrame(padded);
}

// Build donor clean bodies for the 8-frame Cloud Strife Buster Sword parry swing
function makeParrySwingFrames() {
  const mkBase = (src, f, donorName, pad = [95, 105, 105, 55]) => {
    const fr = padFrame(extractFrame(src, f), pad[0], pad[1], pad[2], pad[3]);
    eraseParryBodyWeapon(fr, donorName);
    return fr;
  };

  // Helper to get clean parry body from backup (with natural face/bangs preserved)
  const parry0Clean = () => {
    const fr = mkBase(extImg, mExtSrc.hero_parry[0], 'parry0');
    return fr;
  };
  const parry2Clean = () => {
    const fr = mkBase(extImg, mExtSrc.hero_parry[2], 'parry0');
    // Actually parry[2] in backup already has clean diagonal Buster Sword — erase it cleanly!
    const ox = fr.origOffsetX, oy = fr.origOffsetY;
    for (let y = 0; y < fr.h; y++) for (let x = 0; x < fr.w; x++) {
      const rx = x - ox, ry = y - oy;
      // Erase diagonal Buster Sword going down-right starting around rx=58, ry=42
      const p = (y * fr.w + x) * 4;
      if (fr.data[p + 3] === 0) continue;
      if (rx >= 48 && ry >= 32) {
        const dx = rx - 58, dy = ry - 50;
        const u = dx * Math.cos(0.58) + dy * Math.sin(0.58);
        const v = Math.abs(dx * -Math.sin(0.58) + dy * Math.cos(0.58));
        if (u >= -18 && u <= 115 && v <= 12) {
          fr.data[p] = 0; fr.data[p + 1] = 0; fr.data[p + 2] = 0; fr.data[p + 3] = 0;
        }
      }
      // Also erase pale golden wake near tip
      if (rx >= 120 && ry >= 75) {
        fr.data[p] = 0; fr.data[p + 1] = 0; fr.data[p + 2] = 0; fr.data[p + 3] = 0;
      }
    }
    return fr;
  };

  // Frame 0: Ready Low-Forward Guard Coil (mirrors Reddit gif f_00!)
  const f0 = mkBase(extImg, mExtSrc.hero_crouch[0], 'crouch0');
  {
    const ox = f0.origOffsetX, oy = f0.origOffsetY;
    drawBusterSword(f0, {
      hx: ox + 45, hy: oy + 55,
      angle: 0.14, bladeLen: 82, halfW: 8.0, edgeSide: 1,
      hiltBack: 15, hiltFwd: 4, preserveHandRad: 5.8,
    });
  }

  // Frame 1: Vertical Snap Raise (mirrors Reddit gif f_02 / f_04!)
  const f1 = parry0Clean();
  {
    const ox = f1.origOffsetX, oy = f1.origOffsetY;
    drawBusterSword(f1, {
      hx: ox + 60, hy: oy + 74,
      angle: -1.46, bladeLen: 84, halfW: 8.2, edgeSide: 1,
      hiltBack: 14, hiltFwd: 4, preserveHandRad: 5.6,
    });
  }

  // Frame 2: Overhead Coiled Windup (mirrors Reddit gif f_05 / f_06!)
  const f2 = mkBase(baseImg, mBaseSrc.atk3[0], 'atk3_0');
  {
    const ox = f2.origOffsetX, oy = f2.origOffsetY;
    drawBusterSword(f2, {
      hx: ox + 52, hy: oy + 73,
      angle: -2.18, bladeLen: 86, halfW: 8.2, edgeSide: 1,
      hiltBack: 14, hiltFwd: 4, preserveHandRad: 5.8,
    });
  }

  // Frame 3: Rising Overhead Whip Arc (mirrors Reddit gif f_07 -> f_09 whip!)
  const f3 = mkBase(baseImg, mBaseSrc.atk1[1], 'atk1_1');
  {
    const ox = f3.origOffsetX, oy = f3.origOffsetY;
    drawBusterSword(f3, {
      hx: ox + 48, hy: oy + 30,
      angle: -0.92, bladeLen: 86, halfW: 8.2, edgeSide: 1,
      hiltBack: 14, hiltFwd: 4, preserveHandRad: 5.6,
      arcSweep: { fromAngle: -2.28, toAngle: -0.88, rIn: 36, rOut: 98, color: [255, 214, 108], edgeColor: [255, 252, 228], alpha: 215 },
    });
  }

  // Frame 4: Explosive Forward Impact Cleave (mirrors Reddit gif f_10 RED HITBOX!)
  const f4 = mkBase(baseImg, mBaseSrc.atk3[1], 'atk3_1');
  {
    const ox = f4.origOffsetX, oy = f4.origOffsetY;
    drawBusterSword(f4, {
      hx: ox + 44, hy: oy + 38,
      angle: 0.20, bladeLen: 88, halfW: 8.4, edgeSide: 1,
      hiltBack: 14, hiltFwd: 4, preserveHandRad: 5.8,
      arcSweep: { fromAngle: -1.30, toAngle: 0.24, rIn: 34, rOut: 100, color: [255, 226, 122], edgeColor: [255, 255, 244], alpha: 240 },
      sparkFlare: { x: ox + 44 + Math.cos(0.20) * 58, y: oy + 38 + Math.sin(0.20) * 58, r: 22 },
    });
  }

  // Frame 5: Low Deflection Sweep Follow-Through (mirrors Reddit gif f_10 exit!)
  const f5 = mkBase(baseImg, mBaseSrc.atk3[2], 'atk3_2');
  {
    const ox = f5.origOffsetX, oy = f5.origOffsetY;
    drawBusterSword(f5, {
      hx: ox + 42, hy: oy + 40,
      angle: 0.44, bladeLen: 86, halfW: 8.2, edgeSide: 1,
      hiltBack: 14, hiltFwd: 4, preserveHandRad: 5.8,
      arcSweep: { fromAngle: -0.68, toAngle: 0.48, rIn: 38, rOut: 98, color: [248, 206, 102], edgeColor: [255, 248, 210], alpha: 195 },
      motionTrail: true,
    });
  }

  // Frame 6: High Overhead Recoil Whip (mirrors Reddit gif f_12!)
  const f6 = mkBase(baseImg, mBaseSrc.atk2[2], 'atk2_2');
  {
    const ox = f6.origOffsetX, oy = f6.origOffsetY;
    drawBusterSword(f6, {
      hx: ox + 44, hy: oy + 80,
      angle: -2.48, bladeLen: 84, halfW: 8.0, edgeSide: -1,
      hiltBack: 14, hiltFwd: 4, preserveHandRad: 5.8,
      arcSweep: { fromAngle: -1.10, toAngle: -2.44, rIn: 38, rOut: 96, color: [255, 224, 148], edgeColor: [255, 252, 232], alpha: 175 },
    });
  }

  // Frame 7: Crisp Athletic Recovery / Guard Settle (mirrors Reddit gif f_17!)
  const f7 = mkBase(baseImg, mBaseSrc.atk1[3], 'atk1_3');
  {
    const ox = f7.origOffsetX, oy = f7.origOffsetY;
    drawBusterSword(f7, {
      hx: ox + 44, hy: oy + 36,
      angle: -0.22, bladeLen: 82, halfW: 8.0, edgeSide: 1,
      hiltBack: 14, hiltFwd: 4, preserveHandRad: 5.8,
      motionTrail: true,
    });
  }

  const trimmed = [f0, f1, f2, f3, f4, f5, f6, f7].map(trimFrame);
  // Lock consistent ground foot anchor across all 8 parry swing frames!
  // Wait: use each frame's bottom ground contact y as ay, and keep x centered on torso ax!
  return trimmed;
}

const MODE = process.argv.includes('--apply') ? 'apply' : 'preview';

if (MODE === 'preview') {
  fs.mkdirSync('_tmp_qa', { recursive: true });
  // 1. Preview 4 hilt-up angles on idle[0]
  const idleClean = eraseOldBackSword(extractFrame(baseImg, mBaseSrc.idle[0]), 'idle', 0);
  const angles = [0.60, 0.76, 0.92, 1.10];
  const idlePrev = angles.map(a => applyHiltUpBackSword(
    { ...idleClean, data: new Uint8Array(idleClean.data), swordMask: new Uint8Array(idleClean.w * idleClean.h) },
    'idle', 0, a
  ));
  const cw1 = 130, ch1 = 130, W1 = idlePrev.length * cw1, H1 = ch1;
  const c1 = Buffer.alloc(W1 * H1 * 4);
  for (let i = 0; i < W1 * H1; i++) { c1[i*4]=30; c1[i*4+1]=30; c1[i*4+2]=44; c1[i*4+3]=255; }
  idlePrev.forEach((f, i) => {
    const ox = i * cw1 + Math.round(cw1 / 2 - f.ax);
    const oy = ch1 - 14 - Math.round(f.ay);
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
      const si = (y * f.w + x) * 4, a = f.data[si + 3]; if (a < 10) continue;
      const dx = ox + x, dy = oy + y; if (dx < 0 || dx >= W1 || dy < 0 || dy >= H1) continue;
      const di = (dy * W1 + dx) * 4, af = a / 255;
      c1[di] = Math.round(c1[di]*(1-af) + f.data[si]*af);
      c1[di+1] = Math.round(c1[di+1]*(1-af) + f.data[si+1]*af);
      c1[di+2] = Math.round(c1[di+2]*(1-af) + f.data[si+2]*af);
    }
    // Draw ground line
    for (let x = i * cw1; x < (i + 1) * cw1; x++) {
      const gi = ((ch1 - 14) * W1 + x) * 4;
      c1[gi] = 80; c1[gi+1] = 80; c1[gi+2] = 110;
    }
  });
  await sharp(c1, { raw: { width: W1, height: H1, channels: 4 } }).png().toFile('_tmp_qa/preview_hiltup_angles.png');

  // 2. Preview all 8 Cloud Strife Buster Sword parry swing frames!
  const pf = makeParrySwingFrames();
  const cw2 = 210, ch2 = 210, W2 = 4 * cw2, H2 = 2 * ch2;
  const c2 = Buffer.alloc(W2 * H2 * 4);
  for (let i = 0; i < W2 * H2; i++) { c2[i*4]=26; c2[i*4+1]=26; c2[i*4+2]=40; c2[i*4+3]=255; }
  pf.forEach((f, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const groundY = (row + 1) * ch2 - 18;
    const ox = col * cw2 + Math.round(cw2 * 0.48 - f.ax);
    const oy = groundY - Math.round(f.ay);
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
      const si = (y * f.w + x) * 4, a = f.data[si + 3]; if (a < 10) continue;
      const dx = ox + x, dy = oy + y; if (dx < col*cw2 || dx >= (col+1)*cw2 || dy < row*ch2 || dy >= (row+1)*ch2) continue;
      const di = (dy * W2 + dx) * 4, af = a / 255;
      c2[di] = Math.round(c2[di]*(1-af) + f.data[si]*af);
      c2[di+1] = Math.round(c2[di+1]*(1-af) + f.data[si+1]*af);
      c2[di+2] = Math.round(c2[di+2]*(1-af) + f.data[si+2]*af);
    }
    for (let x = col * cw2; x < (col + 1) * cw2; x++) {
      const gi = (groundY * W2 + x) * 4;
      c2[gi] = 85; c2[gi+1] = 85; c2[gi+2] = 115;
    }
  });
  await sharp(c2, { raw: { width: W2, height: H2, channels: 4 } }).png().toFile('_tmp_qa/preview_parry_8.png');

  // 3. Preview representative frame of every back-slung group (idle, run, jump, dash0, dash1, spell, hurt, die0)
  const samples = [
    ['idle', 0], ['run', 0], ['jump', 0], ['dash', 0],
    ['dash', 1], ['spell', 0], ['hurt', 0], ['die', 0],
  ].map(([g, i]) => {
    const cleaned = eraseOldBackSword(extractFrame(baseImg, mBaseSrc[g][i]), g, i);
    return { g, i, f: applyHiltUpBackSword(cleaned, g, i) };
  });
  const cw3 = 180, ch3 = 135, W3 = 4 * cw3, H3 = 2 * ch3;
  const c3 = Buffer.alloc(W3 * H3 * 4);
  for (let i = 0; i < W3 * H3; i++) { c3[i*4]=28; c3[i*4+1]=28; c3[i*4+2]=42; c3[i*4+3]=255; }
  samples.forEach(({ f }, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const groundY = (row + 1) * ch3 - 14;
    const ox = col * cw3 + Math.round(cw3 * 0.56 - f.ax);
    const oy = groundY - Math.round(f.ay);
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
      const si = (y * f.w + x) * 4, a = f.data[si + 3]; if (a < 10) continue;
      const dx = ox + x, dy = oy + y; if (dx < col*cw3 || dx >= (col+1)*cw3 || dy < row*ch3 || dy >= (row+1)*ch3) continue;
      const di = (dy * W3 + dx) * 4, af = a / 255;
      c3[di] = Math.round(c3[di]*(1-af) + f.data[si]*af);
      c3[di+1] = Math.round(c3[di+1]*(1-af) + f.data[si+1]*af);
      c3[di+2] = Math.round(c3[di+2]*(1-af) + f.data[si+2]*af);
    }
    for (let x = col * cw3; x < (col + 1) * cw3; x++) {
      const gi = (groundY * W3 + x) * 4;
      c3[gi] = 85; c3[gi+1] = 85; c3[gi+2] = 115;
    }
  });
  await sharp(c3, { raw: { width: W3, height: H3, channels: 4 } }).png().toFile('_tmp_qa/preview_all_backslung.png');

  console.log('Preview saved! Parry dims:', pf.map((f,i) => `${i}:${f.w}x${f.h}(ax=${f.ax},ay=${f.ay})`).join(' '));
} else {
  // APPLY MODE: pack updated atlas.webp/png/meta & atlas_ext.webp/png/meta + exact sword masks to /tmp!
  const baseGroupsOut = {};
  for (const g of Object.keys(mBaseSrc)) {
    if (['idle', 'run', 'jump', 'dash', 'spell', 'hurt'].includes(g)) {
      baseGroupsOut[g] = mBaseSrc[g].map((f, idx) => {
        const cleaned = eraseOldBackSword(extractFrame(baseImg, f), g, idx);
        return applyHiltUpBackSword(cleaned, g, idx);
      });
    } else if (g === 'die') {
      baseGroupsOut[g] = mBaseSrc[g].map((f, idx) => {
        const fr = extractFrame(baseImg, f);
        if (idx === 0) return applyHiltUpBackSword(eraseOldBackSword(fr, 'die', 0), 'die', 0);
        return fr;
      });
    } else {
      baseGroupsOut[g] = mBaseSrc[g].map(f => extractFrame(baseImg, f));
    }
  }

  const extGroupsOut = {};
  for (const g of Object.keys(mExtSrc)) {
    if (g === 'hero_parry') {
      extGroupsOut.hero_parry = makeParrySwingFrames();
    } else {
      extGroupsOut[g] = mExtSrc[g].map(f => extractFrame(extImg, f));
    }
  }

  function packAtlas(groups, atlasW, pad = 3) {
    const items = [];
    for (const [group, frames] of Object.entries(groups)) {
      frames.forEach((f, idx) => items.push({ group, idx, f }));
    }
    items.sort((a, b) => b.f.h - a.f.h);
    let cx = pad, cy = pad, rowH = 0;
    const meta = {};
    for (const k of Object.keys(groups)) meta[k] = new Array(groups[k].length);
    for (const it of items) {
      if (cx + it.f.w + pad > atlasW) { cx = pad; cy += rowH + pad; rowH = 0; }
      it.px = cx; it.py = cy;
      meta[it.group][it.idx] = { x: cx, y: cy, w: it.f.w, h: it.f.h, ax: it.f.ax, ay: it.f.ay };
      cx += it.f.w + pad;
      if (it.f.h > rowH) rowH = it.f.h;
    }
    const atlasH = cy + rowH + pad;
    const buf = new Uint8Array(atlasW * atlasH * 4);
    const maskBuf = new Uint8Array(atlasW * atlasH);
    for (const it of items) {
      for (let y = 0; y < it.f.h; y++) for (let x = 0; x < it.f.w; x++) {
        const si = (y * it.f.w + x) * 4;
        const di = ((it.py + y) * atlasW + (it.px + x)) * 4;
        buf[di] = it.f.data[si]; buf[di + 1] = it.f.data[si + 1];
        buf[di + 2] = it.f.data[si + 2]; buf[di + 3] = it.f.data[si + 3];
        if (it.f.swordMask) maskBuf[(it.py + y) * atlasW + (it.px + x)] = it.f.swordMask[y * it.f.w + x];
      }
    }
    return { buf, maskBuf, w: atlasW, h: atlasH, meta };
  }

  const packedBase = packAtlas(baseGroupsOut, 1536, 3);
  await sharp(packedBase.buf, { raw: { width: packedBase.w, height: packedBase.h, channels: 4 } })
    .webp({ lossless: true, effort: 6 }).toFile('assets/atlas.webp');
  await sharp(packedBase.buf, { raw: { width: packedBase.w, height: packedBase.h, channels: 4 } })
    .png({ compressionLevel: 9 }).toFile('assets/atlas.png');
  await sharp(packedBase.maskBuf, { raw: { width: packedBase.w, height: packedBase.h, channels: 1 } })
    .png({ compressionLevel: 9 }).toFile('/tmp/sword_mask_base.png');
  fs.writeFileSync('assets/atlas_meta.json', JSON.stringify(packedBase.meta));
  console.log(`Wrote atlas.webp / atlas.png (${packedBase.w}x${packedBase.h})`);

  const packedExt = packAtlas(extGroupsOut, 1920, 3);
  await sharp(packedExt.buf, { raw: { width: packedExt.w, height: packedExt.h, channels: 4 } })
    .webp({ quality: 90, alphaQuality: 96 }).toFile('assets/atlas_ext.webp');
  await sharp(packedExt.buf, { raw: { width: packedExt.w, height: packedExt.h, channels: 4 } })
    .png({ compressionLevel: 9 }).toFile('assets/atlas_ext.png');
  await sharp(packedExt.maskBuf, { raw: { width: packedExt.w, height: packedExt.h, channels: 1 } })
    .png({ compressionLevel: 9 }).toFile('/tmp/sword_mask_ext.png');
  fs.writeFileSync('assets/atlas_ext_meta.json', JSON.stringify(packedExt.meta));
  console.log(`Wrote atlas_ext.webp / atlas_ext.png (${packedExt.w}x${packedExt.h}) with ${extGroupsOut.hero_parry.length} hero_parry frames!`);
}
