import fs from 'fs';
import sharp from 'sharp';

const SRC_DIR = '/tmp/backup_atlases';
const mBaseSrc = JSON.parse(fs.readFileSync(`${SRC_DIR}/atlas_meta.json`, 'utf8'));
const mExtSrc = JSON.parse(fs.readFileSync(`${SRC_DIR}/atlas_ext_meta.json`, 'utf8'));
const baseImg = await sharp(`${SRC_DIR}/atlas.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const extImg = await sharp(`${SRC_DIR}/atlas_ext.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const uiPortraitMeta = JSON.parse(fs.readFileSync('assets/atlas_hero_ui_meta.json', 'utf8')).portrait[0];
const uiImgCurr = await sharp('assets/atlas_hero_ui.webp').ensureAlpha().raw().toBuffer({ resolveWithObject: true });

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
      out[di] = fr.data[si]; out[di + 1] = fr.data[si + 1];
      out[di + 2] = fr.data[si + 2]; out[di + 3] = fr.data[si + 3];
      if (fr.swordMask) outMask[(y + padT) * nw + (x + padL)] = fr.swordMask[y * fr.w + x];
    }
  }
  return {
    data: out, swordMask: outMask, w: nw, h: nh,
    ax: fr.ax + padL, ay: fr.ay + padT,
    origOffsetX: padL, origOffsetY: padT,
  };
}

function trimFrame(fr) {
  let minX = fr.w, maxX = -1, minY = fr.h, maxY = -1;
  for (let y = 0; y < fr.h; y++) {
    for (let x = 0; x < fr.w; x++) {
      if (fr.data[(y * fr.w + x) * 4 + 3] > 8) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return fr;
  const tw = maxX - minX + 1, th = maxY - minY + 1;
  const out = new Uint8Array(tw * th * 4);
  const outMask = new Uint8Array(tw * th);
  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      const si = ((minY + y) * fr.w + (minX + x)) * 4;
      const di = (y * tw + x) * 4;
      out[di] = fr.data[si]; out[di + 1] = fr.data[si + 1];
      out[di + 2] = fr.data[si + 2]; out[di + 3] = fr.data[si + 3];
      if (fr.swordMask) outMask[y * tw + x] = fr.swordMask[(minY + y) * fr.w + (minX + x)];
    }
  }
  return {
    data: out, swordMask: outMask, w: tw, h: th,
    ax: Math.round((fr.ax - minX) * 10) / 10,
    ay: Math.round((fr.ay - minY) * 10) / 10,
  };
}

// Rotate a padded sprite buffer cleanly around (cx, cy) using nearest-neighbor for crisp pixel art!
function rotateFrameNN(fr, rad, cx, cy) {
  const nw = fr.w, nh = fr.h;
  const out = new Uint8Array(nw * nh * 4);
  const outMask = new Uint8Array(nw * nh);
  const ca = Math.cos(-rad), sa = Math.sin(-rad);
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      const dx = x - cx, dy = y - cy;
      const sx = Math.round(cx + dx * ca - dy * sa);
      const sy = Math.round(cy + dx * sa + dy * ca);
      if (sx < 0 || sx >= fr.w || sy < 0 || sy >= fr.h) continue;
      const si = (sy * fr.w + sx) * 4;
      if (fr.data[si + 3] === 0) continue;
      const di = (y * nw + x) * 4;
      out[di] = fr.data[si]; out[di + 1] = fr.data[si + 1];
      out[di + 2] = fr.data[si + 2]; out[di + 3] = fr.data[si + 3];
      if (fr.swordMask) outMask[y * nw + x] = fr.swordMask[sy * fr.w + sx];
    }
  }
  return { ...fr, data: out, swordMask: outMask };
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
        for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < sx0 || nx > sx1 || ny < sy0 || ny > sy1) continue;
          const ni = ny * fr.w + nx;
          if (vis[ni]) continue;
          const np = ni * 4;
          if (isSkin(fr.data[np], fr.data[np + 1], fr.data[np + 2], fr.data[np + 3])) {
            vis[ni] = 1; q.push([nx, ny]);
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

// Cleanly erase old upside-down back-slung sword + inpaint dash[1] purple motion blur
function eraseOldBackSword(fr, group, idx) {
  const out = new Uint8Array(fr.data);
  const { w, h } = fr;
  const face = findFace(fr, group, idx);
  if (!face) return { ...fr, data: out };
  let anchorX = face.cx - 7, anchorY = face.minY + 15;
  let angle = -2.40, bladeLen = 62;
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
      const u = dx * ca + dy * sa, v = Math.abs(dx * nx + dy * ny);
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
  const out2 = new Uint8Array(out);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < Math.min(w - 1, minXGuard); x++) {
      const p = (y * w + x) * 4;
      if (out[p + 3] === 0) continue;
      const dx = x - anchorX, dy = y - anchorY;
      const u = dx * ca + dy * sa, v = Math.abs(dx * nx + dy * ny);
      if (u < 6 || u > maxU + 2 || v > 10.5) continue;
      let liveN = 0;
      for (const [ox, oy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        if (out[((y + oy) * w + (x + ox)) * 4 + 3] > 20) liveN++;
      }
      if (liveN <= 1) { out2[p] = 0; out2[p + 1] = 0; out2[p + 2] = 0; out2[p + 3] = 0; }
    }
  }
  if (group === 'dash' && idx === 1) {
    const inp = new Uint8Array(out2);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < Math.min(w, minXGuard); x++) {
        const p = (y * w + x) * 4;
        if (out2[p + 3] > 20 || fr.data[p + 3] < 200) continue;
        let lx = -1, rx = -1;
        for (let k = x - 1; k >= 0 && x - k <= 60; k--) { if (out2[(y * w + k) * 4 + 3] > 180) { lx = k; break; } }
        for (let k = x + 1; k < Math.min(w, minXGuard) && k - x <= 40; k++) { if (out2[(y * w + k) * 4 + 3] > 180) { rx = k; break; } }
        if (lx >= 0 && rx >= 0) {
          const t = (x - lx) / (rx - lx);
          const lp = (y * w + lx) * 4, rp = (y * w + rx) * 4;
          for (let c = 0; c < 4; c++) inp[p + c] = Math.round(out2[lp + c] * (1 - t) + out2[rp + c] * t);
        } else if (lx >= 0) {
          const lp = (y * w + lx) * 4; for (let c = 0; c < 4; c++) inp[p + c] = out2[lp + c];
        } else if (rx >= 0) {
          const rp = (y * w + rx) * 4; for (let c = 0; c < 4; c++) inp[p + c] = out2[rp + c];
        }
      }
    }
    return { ...fr, data: inp };
  }
  return { ...fr, data: out2 };
}

// Erase old weapon/arc pixels from authentic Vaelen donor body frames
function eraseBodyWeapon(fr, donorName) {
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
    erase((rx, ry, r, g, b) => rx >= 58 && ry <= 86);
    erase((rx, ry, r, g, b) => rx >= 54 && rx < 58 && ry <= 58 && (r >= 135 || (r < 60 && g < 65 && b < 82)));
  } else if (donorName === 'crouch0') {
    erase((rx, ry) => rx >= 47 && ry >= 48);
    erase((rx, ry, r, g, b) => rx >= 38 && ry >= 56 && (r > 130 || (r >= 40 && r <= 75 && b - r >= 10)));
  } else if (donorName === 'atk1_0') {
    erase((rx, ry) => rx >= 46 && ry <= 62);
    erase((rx, ry, r, g, b) => rx >= 38 && ry >= 32 && ry <= 56 && (r > 155 || (b - r >= 14 && r < 110)));
  } else if (donorName === 'atk1_1') {
    erase((rx, ry) => rx >= 48);
    erase((rx, ry, r, g, b) => rx >= 40 && ry >= 14 && ry <= 46 && (r > 160 || (b - r >= 14 && r < 110)));
  } else if (donorName === 'atk1_2') {
    erase((rx, ry) => rx >= 38 && ry >= 18);
  } else if (donorName === 'atk1_3') {
    erase((rx, ry) => rx >= 44 && ry >= 24);
  } else if (donorName === 'atk2_0') {
    erase((rx, ry) => rx >= 50 && ry >= 34);
  } else if (donorName === 'atk2_1') {
    erase((rx, ry) => rx >= 44 && ry <= 74);
  } else if (donorName === 'atk2_2') {
    erase((rx, ry) => rx >= 44 && ry <= 86);
    erase((rx, ry, r, g, b) => ry <= 72 && rx <= 48 && b > r + 15);
    erase((rx, ry) => rx >= 54 && ry >= 68 && ry <= 130);
  } else if (donorName === 'atk3_0') {
    erase((rx, ry) => rx <= 58 && ry <= 78 && !(rx >= 40 && ry >= 58));
    erase((rx, ry, r, g, b) => rx >= 28 && rx <= 58 && ry >= 52 && ry <= 84 && (
      (r >= 150 && g >= 100 && b <= 98) || (r >= 150 && g >= 160 && b >= 180) || (b - r >= 14 && r < 115)
    ));
  } else if (donorName === 'atk3_1') {
    erase((rx, ry) => rx >= 47 && ry >= 10 && ry <= 95);
  } else if (donorName === 'atk3_2') {
    erase((rx, ry) => ry <= 12);
    erase((rx, ry) => rx >= 42 && ry >= 38);
    erase((rx, ry, r, g, b) => rx >= 38 && ry >= 26 && (b > 95 || r > 155));
    erase((rx, ry, r, g, b) => ry <= 48 && b >= r + 14 && (b > 110 || (r > 70 && g < b - 18)));
    erase((rx, ry, r, g, b) => rx >= 48 && ry <= 56 && b > r + 10);
    erase((rx, ry, r, g, b) => rx >= 38 && ry <= 48 && r > 140 && g > 135 && b > 165);
    erase((rx, ry) => rx >= 54 && ry <= 46);
  } else if (donorName === 'up0') {
    erase((rx, ry) => rx >= 52 && ry >= 48);
  } else if (donorName === 'up1') {
    erase((rx, ry) => rx >= 52 && ry <= 72);
    erase((rx, ry, r, g, b) => rx >= 46 && ry <= 48 && (r > 180 && g > 110));
  } else if (donorName === 'up2') {
    // Erase left blade sliver + right fiery crescent completely, leaving clean athletic leaping Vaelen body!
    erase((rx, ry) => rx <= 68 && ry <= 80);
    erase((rx, ry, r, g, b) => rx >= 74 && r > 140 && g > 40 && b < r - 30);
    erase((rx, ry) => rx >= 96);
  } else if (donorName === 'up3') {
    erase((rx, ry) => rx <= 76 && ry >= 26);
    erase((rx, ry, r, g, b) => rx <= 60 && r > 180 && g > 80);
  }
}

// Crisp pixel-art Cloud-grade Buster Sword + dynamic layered crescent smears + starbursts + electric energy!
function drawBusterSword(fr, {
  hx, hy,
  angle = 0,
  bladeLen = 82,
  halfW = 8.0,
  edgeSide = 1,
  hiltBack = 15,
  hiltFwd = 4,
  behind = false,
  preserveHandRad = 0,
  motionTrail = false,
  bladeGlow = null,     // optional [r, g, b] electric aura edge glow around blade!
  arcSweep = null,      // { fromAngle, toAngle, rIn, rOut, color, edgeColor, alpha }
  arcSweep2 = null,     // secondary layered outer/inner crescent smear!
  sparkFlare = null,    // { x, y, r, color }
  sparks = null,        // [{ x, y, vx, vy, r, color }] tiny starburst streak particles!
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
      const dx = px - hx, dy = py - hy;
      const u = dx * ca + dy * sa;
      const v = dx * nx + dy * ny;
      const s = v * edgeSide;
      const idx = py * w + px, p = idx * 4;

      if (u >= -hiltBack - 3.0 && u < -hiltBack && Math.abs(v) <= 3.1) {
        bodyMask[idx] = 1;
        const rim = Math.abs(v) > 1.9;
        sw[p] = rim ? 156 : 238; sw[p+1] = rim ? 108 : 190; sw[p+2] = rim ? 42 : 90; sw[p+3] = 255;
        continue;
      }
      if (u >= -hiltBack && u < hiltFwd && Math.abs(v) <= 2.3) {
        bodyMask[idx] = 1;
        const wrap = Math.floor(u + 40) % 3 === 0;
        const hi = v < -0.5;
        sw[p] = wrap ? 142 : (hi ? 112 : 76); sw[p+1] = wrap ? 42 : (hi ? 46 : 30); sw[p+2] = wrap ? 42 : (hi ? 48 : 32); sw[p+3] = 255;
        continue;
      }
      if (u >= hiltFwd && u < collarEnd && Math.abs(v) <= halfW + 1.5) {
        bodyMask[idx] = 1;
        const isBrass = u < hiltFwd + 2.3 || (Math.abs(Math.abs(v) - (halfW + 0.6)) < 1.15);
        const isRivet = !isBrass && Math.abs(u - (hiltFwd + 3.8)) < 1.05 && (Math.abs(Math.abs(v) - 3.6) < 1.05);
        if (isBrass) { sw[p] = s > 0 ? 236 : 168; sw[p+1] = s > 0 ? 188 : 120; sw[p+2] = s > 0 ? 86 : 48; sw[p+3] = 255; }
        else if (isRivet) { sw[p] = 232; sw[p+1] = 238; sw[p+2] = 252; sw[p+3] = 255; }
        else { sw[p] = s > 0 ? 132 : 76; sw[p+1] = s > 0 ? 140 : 82; sw[p+2] = s > 0 ? 162 : 102; sw[p+3] = 255; }
        continue;
      }
      if (u >= collarEnd && u <= totalTip) {
        let sMin = -halfW, sMax = halfW;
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
            if (Math.min(d1, d2) < 1.35) { sw[p] = 16; sw[p+1] = 22; sw[p+2] = 34; sw[p+3] = 255; }
            else { sw[p] = 114; sw[p+1] = 126; sw[p+2] = 152; sw[p+3] = 255; }
            continue;
          }
          bodyMask[idx] = 1;
          const uBlade = u - collarEnd;
          if (uBlade < 2.4) {
            const isBolt = Math.abs(s + 3.8) < 0.95 || Math.abs(s) < 0.95 || Math.abs(s - 3.6) < 0.95;
            if (isBolt) { sw[p] = 186; sw[p+1] = 198; sw[p+2] = 220; sw[p+3] = 255; }
            else { sw[p] = 68; sw[p+1] = 74; sw[p+2] = 94; sw[p+3] = 255; }
            continue;
          }
          const bevelSplit = 1.25;
          const sheen = Math.sin(uBlade * 0.22 - s * 0.25) > 0.72;
          if (s < -halfW + 1.45) { sw[p] = 88; sw[p+1] = 96; sw[p+2] = 122; sw[p+3] = 255; }
          else if (s < bevelSplit) {
            const midRidg = Math.abs(s + halfW * 0.35) < 0.95;
            sw[p] = midRidg ? 58 : 44; sw[p+1] = midRidg ? 64 : 49; sw[p+2] = midRidg ? 84 : 66; sw[p+3] = 255;
          } else if (s < bevelSplit + 1.0) { sw[p] = 32; sw[p+1] = 36; sw[p+2] = 50; sw[p+3] = 255; }
          else if (s > sMax - 1.35 || u > totalTip - 3.0) { sw[p] = 244; sw[p+1] = 249; sw[p+2] = 255; sw[p+3] = 255; }
          else { sw[p] = sheen ? 228 : 182; sw[p+1] = sheen ? 236 : 196; sw[p+2] = sheen ? 250 : 218; sw[p+3] = 255; }
          if (bladeGlow && (s > sMax - 2.6 || s < sMin + 1.8 || u > totalTip - 5.5)) {
            sw[p] = Math.min(255, Math.round(sw[p] * 0.45 + bladeGlow[0] * 0.55));
            sw[p+1] = Math.min(255, Math.round(sw[p+1] * 0.45 + bladeGlow[1] * 0.55));
            sw[p+2] = Math.min(255, Math.round(sw[p+2] * 0.45 + bladeGlow[2] * 0.55));
          }
        }
      }
    }
  }

  // 1px dark outline (#171320) or glowing edge outline if bladeGlow enabled!
  const outSw = new Uint8Array(sw);
  for (let py = 1; py < h - 1; py++) {
    for (let px = 1; px < w - 1; px++) {
      const idx = py * w + px;
      if (bodyMask[idx] > 0) continue;
      if (bodyMask[idx - 1] || bodyMask[idx + 1] || bodyMask[idx - w] || bodyMask[idx + w]) {
        const p = idx * 4;
        if (bladeGlow) { outSw[p] = bladeGlow[0]; outSw[p+1] = bladeGlow[1]; outSw[p+2] = bladeGlow[2]; outSw[p+3] = 255; }
        else { outSw[p] = 23; outSw[p+1] = 19; outSw[p+2] = 32; outSw[p+3] = 255; }
      }
    }
  }

  // Crisp tapered multi-band crescent smear renderer (Jump Ultimate Stars / FFBE style!)
  const arcBuf = new Uint8Array(w * h * 4);
  const paintArc = (spec) => {
    if (!spec) return;
    const { fromAngle, toAngle, rIn, rOut, color = [255, 255, 255], edgeColor = [255, 255, 255], streakColor = [165, 218, 255], alpha = 230 } = spec;
    const span = toAngle - fromAngle;
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const dx = px - hx, dy = py - hy;
        const r = Math.hypot(dx, dy);
        if (r < rIn || r > rOut) continue;
        let diff = Math.atan2(dy, dx) - fromAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (span > 0) { if (diff < -0.04 || diff > span + 0.04) continue; }
        else { if (diff > 0.04 || diff < span - 0.04) continue; }
        const tA = Math.max(0, Math.min(1, diff / span));
        const innerTaper = rIn + (rOut - rIn) * (1 - Math.pow(tA, 0.72)) * 0.88;
        if (r < innerTaper) continue;
        const tR = (r - innerTaper) / Math.max(1, rOut - innerTaper);
        // Subtle dynamic speed-line grooves inside the crescent!
        const groove = 0.82 + 0.18 * Math.sin(tR * 22 + tA * 6);
        const thickFade = Math.sin(Math.min(1, tR) * Math.PI * 0.94);
        const tailFade = Math.pow(tA, 0.95);
        const pxA = Math.round(Math.max(0, Math.min(1, thickFade * tailFade * groove)) * alpha);
        if (pxA < 22) continue;
        const p = (py * w + px) * 4;
        if (arcBuf[p + 3] >= pxA) continue;
        const col = (tR > 0.68 && tA > 0.25) ? edgeColor : (tR < 0.34 ? streakColor : color);
        arcBuf[p] = col[0]; arcBuf[p+1] = col[1]; arcBuf[p+2] = col[2]; arcBuf[p+3] = pxA;
      }
    }
  };
  paintArc(arcSweep2);
  paintArc(arcSweep);

  // Motion wake behind blade edge
  if (motionTrail) {
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const idx = py * w + px;
        if (outSw[idx * 4 + 3] > 0) continue;
        const dx = px - hx, dy = py - hy;
        const u = dx * ca + dy * sa;
        const s = (dx * nx + dy * ny) * edgeSide;
        const uStart = collarEnd + 10, uEnd = totalTip + 12;
        if (u >= uStart && u <= uEnd && s >= -halfW - 14 && s <= halfW - 1) {
          const t = (u - uStart) / Math.max(1, uEnd - uStart);
          const wakeSpan = (6 + Math.sin(t * Math.PI * 0.85) * 12) * (1 - t * 0.3);
          const distInside = halfW - 1 - s;
          if (distInside > 0 && distInside <= wakeSpan) {
            const a = Math.round(Math.max(0, Math.min(1, (1 - distInside / wakeSpan) * Math.pow(t, 0.72))) * 185);
            if (a > 24 && arcBuf[idx * 4 + 3] < a) {
              const p = idx * 4;
              const col = bladeGlow || [235, 244, 255];
              arcBuf[p] = col[0]; arcBuf[p+1] = col[1]; arcBuf[p+2] = col[2]; arcBuf[p+3] = a;
            }
          }
        }
      }
    }
  }

  // Optional glowing outer halo around charged blade (used in spell & atk3 windup!)
  if (bladeGlow) {
    const glow = new Uint8Array(w * h * 4);
    for (let py = 2; py < h - 2; py++) {
      for (let px = 2; px < w - 2; px++) {
        const idx = py * w + px;
        if (bodyMask[idx] > 0) continue;
        let near = false;
        for (const [ox, oy] of [[2,0],[-2,0],[0,2],[0,-2],[1,1],[-1,1],[1,-1],[-1,-1]]) {
          if (bodyMask[(py + oy) * w + (px + ox)] > 0) { near = true; break; }
        }
        if (near) {
          const p = idx * 4;
          glow[p] = bladeGlow[0]; glow[p+1] = bladeGlow[1]; glow[p+2] = bladeGlow[2]; glow[p+3] = 140;
        }
      }
    }
    for (let i = 0; i < w * h * 4; i += 4) {
      if (glow[i + 3] > 0 && arcBuf[i + 3] < glow[i + 3]) {
        arcBuf[i] = glow[i]; arcBuf[i+1] = glow[i+1]; arcBuf[i+2] = glow[i+2]; arcBuf[i+3] = glow[i+3];
      }
    }
  }

  // Composite arcBuf under sword
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4, aa = arcBuf[i + 3];
      if (aa === 0) continue;
      if (behind && fr.data[i + 3] > 160) continue;
      const af = aa / 255, da = fr.data[i + 3];
      if (da === 0) { fr.data[i] = arcBuf[i]; fr.data[i+1] = arcBuf[i+1]; fr.data[i+2] = arcBuf[i+2]; fr.data[i+3] = aa; }
      else {
        fr.data[i] = Math.min(255, Math.round(fr.data[i] + arcBuf[i] * af * 0.72));
        fr.data[i+1] = Math.min(255, Math.round(fr.data[i+1] + arcBuf[i+1] * af * 0.72));
        fr.data[i+2] = Math.min(255, Math.round(fr.data[i+2] + arcBuf[i+2] * af * 0.72));
        fr.data[i+3] = Math.max(da, aa);
      }
    }
  }

  // Composite sword onto frame buffer (tracks exact swordMask!)
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4, saA = outSw[i + 3];
      if (saA === 0) continue;
      const da = fr.data[i + 3];
      if (behind) { if (da > 160) continue; }
      else if (preserveHandRad > 0) { if (da > 160 && Math.hypot(px - hx, py - hy) <= preserveHandRad) continue; }
      if (saA >= 250 || da === 0) {
        fr.data[i] = outSw[i]; fr.data[i+1] = outSw[i+1]; fr.data[i+2] = outSw[i+2]; fr.data[i+3] = saA;
        if (fr.swordMask && saA > 120) fr.swordMask[py * w + px] = 255;
      } else {
        const af = saA / 255;
        fr.data[i] = Math.round(fr.data[i] * (1 - af) + outSw[i] * af);
        fr.data[i+1] = Math.round(fr.data[i+1] * (1 - af) + outSw[i+1] * af);
        fr.data[i+2] = Math.round(fr.data[i+2] * (1 - af) + outSw[i+2] * af);
        fr.data[i+3] = Math.max(da, saA);
      }
    }
  }

  // Crisp 4-point starburst impact flare!
  if (sparkFlare) {
    const { x: fx, y: fy, r = 24, tint = [255, 224, 108] } = sparkFlare;
    for (let py = Math.max(0, Math.floor(fy - r)); py <= Math.min(h - 1, Math.ceil(fy + r)); py++) {
      for (let px = Math.max(0, Math.floor(fx - r)); px <= Math.min(w - 1, Math.ceil(fx + r)); px++) {
        const dx = px - fx, dy = py - fy, d = Math.hypot(dx, dy);
        if (d > r) continue;
        const star = Math.exp(-Math.abs(dx) * 0.42) * Math.exp(-Math.abs(dy) * 0.12)
                   + Math.exp(-Math.abs(dy) * 0.42) * Math.exp(-Math.abs(dx) * 0.12);
        const core = Math.exp(-(d * d) / (r * r * 0.08));
        const val = Math.min(1, star * 0.85 + core);
        if (val < 0.18) continue;
        const i = (py * w + px) * 4;
        const cr = val > 0.65 ? 255 : tint[0];
        const cg = val > 0.65 ? 255 : tint[1];
        const cb = val > 0.65 ? 236 : tint[2];
        const af = val * 0.94;
        fr.data[i] = Math.min(255, Math.round(fr.data[i] * (1 - af * 0.4) + cr * af));
        fr.data[i+1] = Math.min(255, Math.round(fr.data[i+1] * (1 - af * 0.4) + cg * af));
        fr.data[i+2] = Math.min(255, Math.round(fr.data[i+2] * (1 - af * 0.4) + cb * af));
        fr.data[i+3] = Math.max(fr.data[i+3], Math.round(af * 255));
      }
    }
  }

  // Flying spark streaks radiating from impact!
  if (sparks) {
    for (const sp of sparks) {
      for (let k = 0; k <= sp.len; k++) {
        const px = Math.round(sp.x + sp.dx * k);
        const py = Math.round(sp.y + sp.dy * k);
        if (px < 0 || px >= w || py < 0 || py >= h) continue;
        const i = (py * w + px) * 4;
        fr.data[i] = sp.color[0]; fr.data[i+1] = sp.color[1]; fr.data[i+2] = sp.color[2]; fr.data[i+3] = 255;
      }
    }
  }
}

function isHairCandidate(r, g, b, a, allowViolet = false) {
  if (a < 128 || isSkin(r, g, b, a)) return false;
  const maxC = Math.max(r, g, b);
  if (maxC > (allowViolet ? 165 : 138)) return false;
  if (r - b > 14) return false;
  if (!allowViolet && (b - r > 42 && maxC > 75)) return false;
  if (allowViolet && (b - r > 85 && maxC > 130)) return false;
  return (b >= r - 6) && (maxC >= 18);
}

// Convert ONLY Vaelen's dark hair on a clean, weapon-erased body buffer to luminous silver-white!
function turnHairWhite(fr, group = '', idx = 0, faceOverride = null) {
  const { w, h } = fr;
  const buf = new Uint8Array(fr.data);
  const face = faceOverride || findFace(fr, group, idx);
  if (!face) return { ...fr, data: buf };

  const isDieFlat = (group === 'die' && idx >= 2);
  const isSpellGlow = (group === 'spell' && (idx === 2 || idx === 3));
  const headCx = face.cx - 4;
  const headCy = face.minY - 9;
  const maxLeft = Math.max(0, Math.floor(face.minX - (isDieFlat ? 16 : 20)));
  const maxRight = Math.min(w - 1, Math.ceil(face.maxX + (isDieFlat ? 9 : (group === 'jump' && idx === 2) ? 18 : 14)));
  const maxTop = Math.max(0, Math.floor(face.minY - 26));
  const maxBottom = isDieFlat ? Math.min(h - 1, Math.ceil(face.maxY + 4)) : Math.min(h - 1, Math.ceil(face.maxY + 2));

  const hairMask = new Uint8Array(w * h);
  const q = [];
  const seedX0 = Math.max(0, Math.floor(face.minX - 12));
  const seedX1 = Math.min(w - 1, Math.ceil(face.maxX + ((group === 'jump' && idx === 2) ? 16 : 11)));
  const seedY0 = Math.max(0, Math.floor(face.minY - 24));
  const seedY1 = Math.min(h - 1, Math.ceil(face.minY + 2));

  for (let y = seedY0; y <= seedY1; y++) {
    for (let x = seedX0; x <= seedX1; x++) {
      const i = y * w + x, p = i * 4;
      const ex = (x - headCx) / 18.5, ey = (y - headCy) / 19.5;
      if (ex * ex + ey * ey > 1.28) continue;
      if (isHairCandidate(buf[p], buf[p+1], buf[p+2], buf[p+3], isSpellGlow && y <= face.minY + 1)) {
        hairMask[i] = 1; q.push([x, y]);
      }
    }
  }
  while (q.length) {
    const [cx, cy] = q.pop();
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,-1],[-1,-1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < maxLeft || nx > maxRight || ny < maxTop || ny > maxBottom) continue;
      const rx = (group === 'jump' && idx === 2) ? 24.5 : 19.0;
      const ry = (group === 'jump' && idx === 2) ? 21.5 : 19.5;
      const ex = (nx - headCx) / rx, ey = (ny - headCy) / ry;
      if (ex * ex + ey * ey > 1.25) continue;
      if (!isDieFlat && ny >= face.maxY - 2 && nx < face.minX - 3) continue;
      if (!isDieFlat && group !== 'jump' && ny >= face.minY && nx > face.maxX + 6) continue;
      if (!isDieFlat && ny >= face.maxY && nx > face.maxX) continue;
      const ni = ny * w + nx;
      if (hairMask[ni]) continue;
      const np = ni * 4;
      if (isHairCandidate(buf[np], buf[np+1], buf[np+2], buf[np+3], isSpellGlow && ny <= face.minY + 1 && nx <= face.maxX + 5)) {
        hairMask[ni] = 1; q.push([nx, ny]);
      }
    }
  }

  let minL = 255, maxL = 0;
  for (let i = 0; i < w * h; i++) {
    if (!hairMask[i]) continue;
    const p = i * 4;
    const l = 0.299 * buf[p] + 0.587 * buf[p+1] + 0.114 * buf[p+2];
    if (l < minL) minL = l; if (l > maxL) maxL = l;
  }
  const span = Math.max(14, maxL - minL);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!hairMask[i]) continue;
      const p = i * 4;
      const l = 0.299 * buf[p] + 0.587 * buf[p+1] + 0.114 * buf[p+2];
      const t = Math.max(0, Math.min(1, (l - minL) / span));
      const normY = Math.max(0, Math.min(1, 1 - (y - (face.minY - 12)) / 20));
      const v = t * 0.78 + normY * 0.22;
      let nr, ng, nb;
      if (v >= 0.76) { nr = 255; ng = 255; nb = 255; }
      else if (v >= 0.50) { nr = 224; ng = 238; nb = 254; }
      else if (v >= 0.26) { nr = 176; ng = 202; nb = 234; }
      else { nr = 122; ng = 152; nb = 194; }
      buf[p] = nr; buf[p+1] = ng; buf[p+2] = nb;
    }
  }
  // Glowing silver-cyan eyes inside face box
  for (let y = Math.max(0, Math.floor(face.minY + 1)); y <= Math.min(h - 1, Math.floor(face.maxY - 1)); y++) {
    for (let x = Math.max(0, Math.floor(face.minX + 1)); x <= Math.min(w - 1, Math.floor(face.maxX)); x++) {
      const p = (y * w + x) * 4;
      if (buf[p+3] > 180 && !isSkin(buf[p], buf[p+1], buf[p+2], buf[p+3]) && buf[p+2] > buf[p] + 10 && buf[p+2] >= 90) {
        buf[p] = 205; buf[p+1] = 246; buf[p+2] = 255;
      }
    }
  }
  // Crisp cool steel-blue hair outline
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (hairMask[i]) continue;
      const p = i * 4;
      if (buf[p+3] < 160) continue;
      const lum = 0.299 * buf[p] + 0.587 * buf[p+1] + 0.114 * buf[p+2];
      if (lum >= 38) continue;
      if (hairMask[i-1] || hairMask[i+1] || hairMask[i-w] || hairMask[i+w]) {
        buf[p] = 44; buf[p+1] = 60; buf[p+2] = 92;
      }
    }
  }
  return { ...fr, data: buf };
}

// Known exact face boxes (in unpadded source coords!) for the 14 clean weapon-erased donor bodies
const DONOR_FACES = {
  crouch0: { minX: 56, maxX: 66, minY: 19, maxY: 30, cx: 61, cy: 24.5 },
  parry0:  { minX: 43, maxX: 54, minY: 42, maxY: 54, cx: 48.5, cy: 48 },
  atk1_0:  { minX: 31, maxX: 42, minY: 22, maxY: 34, cx: 36.5, cy: 28 },
  atk1_1:  { minX: 30, maxX: 42, minY: 20, maxY: 34, cx: 36, cy: 27 },
  atk1_2:  { minX: 25, maxX: 36, minY: 22, maxY: 34, cx: 30.5, cy: 28 },
  atk1_3:  { minX: 33, maxX: 44, minY: 18, maxY: 30, cx: 38.5, cy: 24 },
  atk2_0:  { minX: 43, maxX: 54, minY: 26, maxY: 38, cx: 48.5, cy: 32 },
  atk2_1:  { minX: 31, maxX: 42, minY: 36, maxY: 48, cx: 36.5, cy: 42 },
  atk2_2:  { minX: 43, maxX: 55, minY: 88, maxY: 99, cx: 49, cy: 93.5 },
  atk3_0:  { minX: 46, maxX: 57, minY: 80, maxY: 92, cx: 51.5, cy: 86 },
  atk3_1:  { minX: 31, maxX: 42, minY: 22, maxY: 30, cx: 36.5, cy: 26 },
  atk3_2:  { minX: 42, maxX: 53, minY: 39, maxY: 49, cx: 47.5, cy: 44 },
  up0:     { minX: 58, maxX: 69, minY: 22, maxY: 32, cx: 63.5, cy: 27 },
  up1:     { minX: 44, maxX: 55, minY: 44, maxY: 56, cx: 49.5, cy: 50 },
  up2:     { minX: 70, maxX: 82, minY: 32, maxY: 44, cx: 76, cy: 38 },
  up3:     { minX: 105, maxX: 115, minY: 23, maxY: 31, cx: 110, cy: 27 },
};

// Helper: build a clean padded authentic Vaelen donor frame (optionally with Ultra Instinct white hair!)
function mkDonor(src, f, donorName, pad = [95, 146, 126, 74], whiteHair = false) {
  let fr = padFrame(extractFrame(src, f), pad[0], pad[1], pad[2], pad[3]);
  eraseBodyWeapon(fr, donorName);
  if (whiteHair) {
    const df = DONOR_FACES[donorName];
    const ox = fr.origOffsetX, oy = fr.origOffsetY;
    const fov = df ? { minX: df.minX + ox, maxX: df.maxX + ox, minY: df.minY + oy, maxY: df.maxY + oy, cx: df.cx + ox, cy: df.cy + oy } : null;
    // Detect face directly inside clean weapon-erased donor first; fall back to manual override if occluded
    const detected = findFace(fr, donorName, 0);
    const useFace = (donorName === 'parry0' || donorName === 'atk3_0' || donorName === 'atk1_0' || donorName === 'atk1_1' || donorName === 'atk1_2' || donorName === 'atk1_3' || donorName === 'atk2_0' || donorName === 'atk2_1' || donorName === 'up1' || donorName === 'up2')
      ? fov
      : (detected || fov);
    fr = turnHairWhite(fr, '', 0, useFace);
  }
  return fr;
}

// Helper: hilt-up, blade-down back-slung Buster Sword carry (with optional steel sheen shimmer!)
function applyHiltUpBackSword(cleanFr, group, idx, shimmerPhase = null) {
  const padded = padFrame(cleanFr, 48, 56, 42, 26);
  const face = findFace(padded, group, idx);
  let hx = padded.ax - 10, hy = padded.ay - 52;
  let angle = 0.60, bladeLen = 58, hiltBack = 18;
  if (face) {
    hx = face.cx - 10; hy = face.minY + 12;
    if (group === 'idle') { angle = 0.60; bladeLen = 58; }
    else if (group === 'run') { angle = 0.44; bladeLen = 58; hx -= 4; hy -= 2; }
    else if (group === 'jump') { angle = 0.54; bladeLen = 58; hx -= 1; }
    else if (group === 'dash') { angle = idx === 1 ? 0.28 : 0.40; bladeLen = 58; hx -= 4; hy -= 1; }
    else if (group === 'spell') { angle = 0.62; bladeLen = 58; }
    else if (group === 'hurt') { angle = 0.56; bladeLen = 56; }
    else if (group === 'die') { angle = 0.52; bladeLen = 54; }
  }
  drawBusterSword(padded, { hx, hy, angle, bladeLen, halfW: 7.0, edgeSide: 1, hiltBack, hiltFwd: 3.5, behind: true });
  return trimFrame(padded);
}

// Generate starburst spark streak list around (fx, fy)
function radialSparks(fx, fy, count = 6, color = [255, 224, 96]) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = -0.9 + (i / (count - 1)) * 1.9 + (i % 2 ? 0.14 : -0.14);
    out.push({ x: fx + Math.cos(a) * 14, y: fy + Math.sin(a) * 14, dx: Math.cos(a), dy: Math.sin(a), len: 5 + (i % 3) * 2, color });
  }
  return out;
}

// ========== 1. FLUID 8-FRAME ATK1 (Forward Cleave & Explosive Thrust!) ==========
function makeAtk1(whiteHair = false) {
  const specs = [
    ['crouch0', extImg, mExtSrc.hero_crouch[0], 45, 55,  0.34,  1, null, null],
    ['atk1_0',  baseImg, mBaseSrc.atk1[0],      44, 42, -0.78,  1, null, null],
    ['atk1_0',  baseImg, mBaseSrc.atk1[0],      45, 42, -0.44,  1, { fromAngle: -1.10, toAngle: -0.40, rIn: 44, rOut: 98, color: [232, 244, 255], edgeColor: [255, 255, 255], streakColor: [110, 198, 255], alpha: 185 }, null],
    ['atk1_1',  baseImg, mBaseSrc.atk1[1],      46, 30, -0.06,  1, { fromAngle: -0.82, toAngle: -0.02, rIn: 36, rOut: 102, color: [244, 250, 255], edgeColor: [255, 255, 255], streakColor: [108, 206, 255], alpha: 225 }, null],
    ['atk1_1',  baseImg, mBaseSrc.atk1[1],      46, 31,  0.08,  1, { fromAngle: -0.68, toAngle:  0.12, rIn: 32, rOut: 106, color: [255, 255, 255], edgeColor: [255, 255, 240], streakColor: [120, 214, 255], alpha: 242 }, 'flare'],
    ['atk1_2',  baseImg, mBaseSrc.atk1[2],      40, 35,  0.14,  1, { fromAngle: -0.26, toAngle:  0.18, rIn: 44, rOut: 100, color: [228, 242, 255], edgeColor: [255, 255, 255], streakColor: [96, 178, 242], alpha: 175 }, null],
    ['atk1_3',  baseImg, mBaseSrc.atk1[3],      44, 36,  0.22,  1, null, null],
    ['atk1_3',  baseImg, mBaseSrc.atk1[3],      44, 36, -0.02,  1, null, null],
  ];
  return specs.map(([name, src, f, hx, hy, ang, edge, arc, fx]) => {
    const fr = mkDonor(src, f, name, undefined, whiteHair);
    const ox = fr.origOffsetX, oy = fr.origOffsetY;
    const tipX = ox + hx + Math.cos(ang) * 74, tipY = oy + hy + Math.sin(ang) * 74;
    drawBusterSword(fr, {
      hx: ox + hx, hy: oy + hy, angle: ang, bladeLen: 84, halfW: 8.2, edgeSide: edge, preserveHandRad: 5.8,
      arcSweep: arc,
      motionTrail: fx === 'flare',
      sparkFlare: fx === 'flare' ? { x: tipX, y: tipY, r: 24, tint: [255, 224, 108] } : null,
      sparks: fx === 'flare' ? radialSparks(tipX, tipY, 7, [255, 236, 132]) : null,
    });
    return trimFrame(fr);
  });
}

// ========== 2. FLUID 8-FRAME ATK2 (Low Sweeping Rising Spin Slash!) ==========
function makeAtk2(whiteHair = false) {
  const specs = [
    ['atk2_0', baseImg, mBaseSrc.atk2[0], 48, 44,  0.72, -1, null, null],
    ['atk2_0', baseImg, mBaseSrc.atk2[0], 48, 43,  0.34, -1, { fromAngle:  0.84, toAngle:  0.30, rIn: 46, rOut: 100, color: [232, 244, 255], edgeColor: [255, 255, 255], streakColor: [110, 198, 255], alpha: 185 }, null],
    ['atk2_1', baseImg, mBaseSrc.atk2[1], 44, 48, -0.22, -1, { fromAngle:  0.56, toAngle: -0.26, rIn: 36, rOut: 104, color: [246, 252, 255], edgeColor: [255, 255, 255], streakColor: [118, 210, 255], alpha: 228 }, null],
    ['atk2_1', baseImg, mBaseSrc.atk2[1], 44, 48, -0.72, -1, { fromAngle:  0.24, toAngle: -0.76, rIn: 30, rOut: 108, color: [255, 255, 255], edgeColor: [255, 255, 242], streakColor: [130, 214, 255], alpha: 245 }, 'flare'],
    ['atk2_1', baseImg, mBaseSrc.atk2[1], 44, 48, -1.22, -1, { fromAngle: -0.22, toAngle: -1.26, rIn: 34, rOut: 106, color: [244, 250, 255], edgeColor: [255, 255, 255], streakColor: [130, 198, 255], alpha: 225 }, null],
    ['atk2_2', baseImg, mBaseSrc.atk2[2], 44, 80, -1.72, -1, { fromAngle: -0.90, toAngle: -1.76, rIn: 44, rOut: 100, color: [228, 236, 255], edgeColor: [255, 255, 255], streakColor: [176, 152, 255], alpha: 185 }, null],
    ['atk2_2', baseImg, mBaseSrc.atk2[2], 44, 80, -2.18, -1, null, null],
    ['atk3_0', baseImg, mBaseSrc.atk3[0], 52, 73, -1.90,  1, null, null],
  ];
  return specs.map(([name, src, f, hx, hy, ang, edge, arc, fx]) => {
    const fr = mkDonor(src, f, name, undefined, whiteHair);
    const ox = fr.origOffsetX, oy = fr.origOffsetY;
    const tipX = ox + hx + Math.cos(ang) * 76, tipY = oy + hy + Math.sin(ang) * 76;
    drawBusterSword(fr, {
      hx: ox + hx, hy: oy + hy, angle: ang, bladeLen: 86, halfW: 8.2, edgeSide: edge, preserveHandRad: 5.8,
      arcSweep: arc,
      sparkFlare: fx === 'flare' ? { x: tipX, y: tipY, r: 26, tint: [255, 224, 108] } : null,
      sparks: fx === 'flare' ? radialSparks(tipX, tipY, 7, [255, 238, 148]) : null,
    });
    return trimFrame(fr);
  });
}

// ========== 3. FLUID 10-FRAME ATK3 (Colossal Overhead Meteor Cleave Finisher!) ==========
function makeAtk3(whiteHair = false) {
  const specs = [
    ['parry0', extImg, mExtSrc.hero_parry[0], 60, 74, -1.25,  1, null, null, null],
    ['atk3_0', baseImg, mBaseSrc.atk3[0],     52, 73, -1.86,  1, null, null, null],
    ['atk3_0', baseImg, mBaseSrc.atk3[0],     52, 73, -2.38,  1, null, null, [110, 214, 255]],
    ['atk1_1', baseImg, mBaseSrc.atk1[1],     48, 30, -1.48,  1, { fromAngle: -2.42, toAngle: -1.44, rIn: 36, rOut: 106, color: [244, 250, 255], edgeColor: [255, 255, 255], streakColor: [110, 206, 255], alpha: 222 }, null, [120, 218, 255]],
    ['atk1_1', baseImg, mBaseSrc.atk1[1],     48, 30, -0.70,  1, { fromAngle: -1.85, toAngle: -0.66, rIn: 30, rOut: 112, color: [255, 255, 255], edgeColor: [255, 255, 244], streakColor: [114, 212, 255], alpha: 242 }, { fromAngle: -2.10, toAngle: -0.72, rIn: 48, rOut: 118, color: [255, 208, 92], edgeColor: [255, 246, 198], streakColor: [192, 132, 255], alpha: 165 }, [148, 228, 255]],
    ['atk3_1', baseImg, mBaseSrc.atk3[1],     44, 38,  0.06,  1, { fromAngle: -1.25, toAngle:  0.12, rIn: 26, rOut: 114, color: [255, 255, 255], edgeColor: [255, 255, 244], streakColor: [118, 216, 255], alpha: 248 }, { fromAngle: -1.55, toAngle:  0.14, rIn: 52, rOut: 120, color: [255, 214, 96], edgeColor: [255, 250, 208], streakColor: [196, 128, 255], alpha: 180 }, 'flare'],
    ['atk3_2', baseImg, mBaseSrc.atk3[2],     42, 40,  0.36,  1, { fromAngle: -0.58, toAngle:  0.42, rIn: 38, rOut: 108, color: [248, 242, 222], edgeColor: [255, 255, 240], streakColor: [158, 138, 255], alpha: 205 }, null, null],
    ['atk3_2', baseImg, mBaseSrc.atk3[2],     42, 40,  0.58,  1, { fromAngle: -0.10, toAngle:  0.62, rIn: 52, rOut: 100, color: [232, 208, 160], edgeColor: [255, 240, 200], streakColor: [162, 122, 232], alpha: 145 }, null, null],
    ['atk1_3', baseImg, mBaseSrc.atk1[3],     44, 36,  0.18,  1, null, null, null],
    ['atk1_3', baseImg, mBaseSrc.atk1[3],     44, 36, -0.16,  1, null, null, null],
  ];
  return specs.map(([name, src, f, hx, hy, ang, edge, arc, arc2, fxOrGlow]) => {
    const fr = mkDonor(src, f, name, undefined, whiteHair);
    const ox = fr.origOffsetX, oy = fr.origOffsetY;
    const isFlare = fxOrGlow === 'flare';
    const bGlow = Array.isArray(fxOrGlow) ? fxOrGlow : null;
    const tipX = ox + hx + Math.cos(ang) * 76, tipY = oy + hy + Math.sin(ang) * 76;
    drawBusterSword(fr, {
      hx: ox + hx, hy: oy + hy, angle: ang, bladeLen: 88, halfW: 8.4, edgeSide: edge, preserveHandRad: 5.8,
      bladeGlow: bGlow,
      arcSweep: arc, arcSweep2: arc2,
      sparkFlare: isFlare ? { x: tipX, y: tipY, r: 28, tint: [255, 224, 108] } : null,
      sparks: isFlare ? radialSparks(tipX, tipY, 9, [255, 244, 168]) : null,
    });
    return trimFrame(fr);
  });
}

// ========== 4. FLUID 8-FRAME UPPERCUT (Rising Flame-Wreathed Spin Slash!) ==========
function makeUppercut(whiteHair = false) {
  const specs = [
    ['up0', extImg, mExtSrc.hero_uppercut[0], 48, 56,  0.56, -1, null, null],
    ['up0', extImg, mExtSrc.hero_uppercut[0], 48, 55,  0.14, -1, { fromAngle:  0.66, toAngle:  0.10, rIn: 44, rOut: 100, color: [255, 222, 118], edgeColor: [255, 252, 224], streakColor: [255, 134, 48], alpha: 205 }, null],
    ['up1', extImg, mExtSrc.hero_uppercut[1], 46, 54, -0.34, -1, { fromAngle:  0.42, toAngle: -0.38, rIn: 34, rOut: 106, color: [255, 232, 132], edgeColor: [255, 255, 236], streakColor: [255, 112, 36], alpha: 235 }, null],
    ['up1', extImg, mExtSrc.hero_uppercut[1], 46, 54, -0.86, -1, { fromAngle:  0.04, toAngle: -0.90, rIn: 30, rOut: 108, color: [255, 240, 148], edgeColor: [255, 255, 242], streakColor: [255, 108, 32], alpha: 245 }, 'flare'],
    ['up2', extImg, mExtSrc.hero_uppercut[2], 70, 32, -1.42, -1, { fromAngle: -0.50, toAngle: -1.46, rIn: 36, rOut: 106, color: [255, 226, 128], edgeColor: [255, 252, 232], streakColor: [255, 116, 42], alpha: 225 }, null],
    ['up2', extImg, mExtSrc.hero_uppercut[2], 70, 32, -1.96, -1, { fromAngle: -1.16, toAngle: -2.00, rIn: 44, rOut: 100, color: [255, 206, 98], edgeColor: [255, 244, 200], streakColor: [255, 112, 38], alpha: 185 }, null],
    ['up3', extImg, mExtSrc.hero_uppercut[3], 68, 34, -2.36, -1, null, null],
    ['up3', extImg, mExtSrc.hero_uppercut[3], 68, 34, -2.58, -1, null, null],
  ];
  return specs.map(([name, src, f, hx, hy, ang, edge, arc, fx]) => {
    const fr = mkDonor(src, f, name, undefined, whiteHair);
    const ox = fr.origOffsetX, oy = fr.origOffsetY;
    const tipX = ox + hx + Math.cos(ang) * 74, tipY = oy + hy + Math.sin(ang) * 74;
    drawBusterSword(fr, {
      hx: ox + hx, hy: oy + hy, angle: ang, bladeLen: 84, halfW: 8.2, edgeSide: edge, preserveHandRad: 5.8,
      bladeGlow: fx === 'flare' ? [255, 212, 88] : null,
      arcSweep: arc,
      sparkFlare: fx === 'flare' ? { x: tipX, y: tipY, r: 24, tint: [255, 188, 68] } : null,
      sparks: fx === 'flare' ? radialSparks(tipX, tipY, 6, [255, 224, 108]) : null,
    });
    return trimFrame(fr);
  });
}

// ========== 5. FLUID 6-FRAME PLUNGE (Blazing Spinning Mid-Air Flip Cleave!) ==========
function makePlunge(whiteHair = false) {
  const frames = [];
  for (let i = 0; i < 6; i++) {
    const fr = mkDonor(baseImg, mBaseSrc.atk1[1], 'atk1_1', [95, 95, 95, 95], whiteHair);
    const ox = fr.origOffsetX, oy = fr.origOffsetY;
    const bodyCx = ox + 36, bodyCy = oy + 40;
    const bodyAng = (i / 6) * Math.PI * 2;
    const rotBody = rotateFrameNN(fr, bodyAng, bodyCx, bodyCy);
    const swAng = bodyAng + 0.35;
    drawBusterSword(rotBody, {
      hx: bodyCx + Math.cos(bodyAng) * 8,
      hy: bodyCy + Math.sin(bodyAng) * 8,
      angle: swAng, bladeLen: 74, halfW: 7.8, edgeSide: 1, preserveHandRad: 5.2,
      bladeGlow: [110, 216, 255],
      arcSweep: { fromAngle: swAng - 1.55, toAngle: swAng + 0.08, rIn: 32, rOut: 92, color: [228, 246, 255], edgeColor: [255, 255, 255], streakColor: [74, 184, 255], alpha: 225 },
    });
    rotBody.ax = bodyCx;
    rotBody.ay = bodyCy + 28;
    frames.push(trimFrame(rotBody));
  }
  return frames;
}

// ========== 6. FLUID 8-FRAME SPELL (Electric-Blue Sky-Blade Charge & Wave Slam!) ==========
function makeSpell(whiteHair = false) {
  const specs = [
    ['parry0', extImg, mExtSrc.hero_parry[0], 60, 74, -1.46, 1, null, [80, 198, 255], null],
    ['parry0', extImg, mExtSrc.hero_parry[0], 60, 74, -1.52, 1, null, [104, 218, 255], 'charge'],
    ['atk3_0', baseImg, mBaseSrc.atk3[0],     52, 73, -1.78, 1, null, [132, 234, 255], 'charge'],
    ['atk1_1', baseImg, mBaseSrc.atk1[1],     48, 30, -0.92, 1, { fromAngle: -1.96, toAngle: -0.88, rIn: 34, rOut: 108, color: [168, 236, 255], edgeColor: [255, 255, 255], streakColor: [38, 138, 255], alpha: 235 }, [118, 226, 255], null],
    ['atk3_1', baseImg, mBaseSrc.atk3[1],     44, 38,  0.14, 1, { fromAngle: -1.42, toAngle:  0.22, rIn: 24, rOut: 118, color: [110, 216, 255], edgeColor: [255, 255, 255], streakColor: [26, 108, 255], alpha: 250 }, [120, 230, 255], 'blast'],
    ['atk3_2', baseImg, mBaseSrc.atk3[2],     42, 40,  0.42, 1, { fromAngle: -0.78, toAngle:  0.46, rIn: 38, rOut: 114, color: [72, 184, 255], edgeColor: [228, 248, 255], streakColor: [24, 92, 232], alpha: 205 }, [88, 198, 255], null],
    ['atk1_3', baseImg, mBaseSrc.atk1[3],     44, 36,  0.18, 1, null, [72, 182, 255], null],
    ['atk1_3', baseImg, mBaseSrc.atk1[3],     44, 36, -0.10, 1, null, null, null],
  ];
  return specs.map(([name, src, f, hx, hy, ang, edge, arc, bGlow, fx]) => {
    const fr = mkDonor(src, f, name, undefined, whiteHair);
    const ox = fr.origOffsetX, oy = fr.origOffsetY;
    const tipX = ox + hx + Math.cos(ang) * 76, tipY = oy + hy + Math.sin(ang) * 76;
    drawBusterSword(fr, {
      hx: ox + hx, hy: oy + hy, angle: ang, bladeLen: 86, halfW: 8.2, edgeSide: edge, preserveHandRad: 5.8,
      bladeGlow: bGlow,
      arcSweep: arc,
      sparkFlare: fx === 'blast'
        ? { x: tipX, y: tipY, r: 30, tint: [96, 218, 255] }
        : fx === 'charge'
          ? { x: tipX, y: tipY, r: 18, tint: [110, 224, 255] }
          : null,
      sparks: fx === 'blast' ? radialSparks(tipX, tipY, 8, [168, 242, 255]) : null,
    });
    return trimFrame(fr);
  });
}

// ========== 7. FLUID 8-FRAME HERO_PARRY (Cloud-Style Buster Sword Deflection Swing!) ==========
function makeParry(whiteHair = false) {
  const specs = [
    ['crouch0', extImg, mExtSrc.hero_crouch[0], 45, 55,  0.14,  1, null, null],
    ['parry0',  extImg, mExtSrc.hero_parry[0],  60, 74, -1.46,  1, null, null],
    ['atk3_0',  baseImg, mBaseSrc.atk3[0],      52, 73, -2.18,  1, null, null],
    ['atk1_1',  baseImg, mBaseSrc.atk1[1],      48, 30, -0.92,  1, { fromAngle: -2.28, toAngle: -0.88, rIn: 36, rOut: 98, color: [255, 214, 108], edgeColor: [255, 252, 228], streakColor: [248, 178, 62], alpha: 215 }, null],
    ['atk3_1',  baseImg, mBaseSrc.atk3[1],      44, 38,  0.20,  1, { fromAngle: -1.30, toAngle:  0.24, rIn: 34, rOut: 100, color: [255, 226, 122], edgeColor: [255, 255, 244], streakColor: [248, 188, 64], alpha: 240 }, 'flare'],
    ['atk3_2',  baseImg, mBaseSrc.atk3[2],      42, 40,  0.44,  1, { fromAngle: -0.68, toAngle:  0.48, rIn: 38, rOut: 98, color: [248, 206, 102], edgeColor: [255, 248, 210], streakColor: [232, 162, 54], alpha: 195 }, null],
    ['atk2_2',  baseImg, mBaseSrc.atk2[2],      44, 80, -2.48, -1, { fromAngle: -1.10, toAngle: -2.44, rIn: 38, rOut: 96, color: [255, 224, 148], edgeColor: [255, 252, 232], streakColor: [212, 162, 86], alpha: 175 }, null],
    ['atk1_3',  baseImg, mBaseSrc.atk1[3],      44, 36, -0.22,  1, null, null],
  ];
  return specs.map(([name, src, f, hx, hy, ang, edge, arc, fx]) => {
    const fr = mkDonor(src, f, name, undefined, whiteHair);
    const ox = fr.origOffsetX, oy = fr.origOffsetY;
    const tipX = ox + hx + Math.cos(ang) * 58, tipY = oy + hy + Math.sin(ang) * 58;
    drawBusterSword(fr, {
      hx: ox + hx, hy: oy + hy, angle: ang, bladeLen: 84, halfW: 8.2, edgeSide: edge, preserveHandRad: 5.8,
      arcSweep: arc,
      motionTrail: fx === 'flare',
      sparkFlare: fx === 'flare' ? { x: tipX, y: tipY, r: 22, tint: [255, 224, 108] } : null,
      sparks: fx === 'flare' ? radialSparks(tipX, tipY, 6, [255, 242, 160]) : null,
    });
    return trimFrame(fr);
  });
}

// ========== 8. FLUID 6-FRAME CROUCH_SLASH ==========
function makeCrouchSlash(whiteHair = false) {
  const specs = [
    ['crouch0', extImg, mExtSrc.hero_crouch[0], 45, 55, -0.32, 1, null, null],
    ['crouch0', extImg, mExtSrc.hero_crouch[0], 45, 55, -0.10, 1, { fromAngle: -0.58, toAngle: -0.06, rIn: 40, rOut: 100, color: [236, 246, 255], edgeColor: [255, 255, 255], streakColor: [110, 206, 255], alpha: 215 }, null],
    ['crouch0', extImg, mExtSrc.hero_crouch[0], 45, 55,  0.08, 1, { fromAngle: -0.44, toAngle:  0.12, rIn: 32, rOut: 106, color: [255, 255, 255], edgeColor: [255, 255, 242], streakColor: [122, 214, 255], alpha: 242 }, 'flare'],
    ['crouch0', extImg, mExtSrc.hero_crouch[0], 45, 55,  0.22, 1, { fromAngle: -0.12, toAngle:  0.26, rIn: 44, rOut: 100, color: [224, 240, 255], edgeColor: [255, 255, 255], streakColor: [96, 178, 242], alpha: 175 }, null],
    ['crouch0', extImg, mExtSrc.hero_crouch[0], 45, 55,  0.14, 1, null, null],
    ['crouch0', extImg, mExtSrc.hero_crouch[0], 45, 55,  0.04, 1, null, null],
  ];
  return specs.map(([name, src, f, hx, hy, ang, edge, arc, fx]) => {
    const fr = mkDonor(src, f, name, undefined, whiteHair);
    const ox = fr.origOffsetX, oy = fr.origOffsetY;
    const tipX = ox + hx + Math.cos(ang) * 74, tipY = oy + hy + Math.sin(ang) * 74;
    drawBusterSword(fr, {
      hx: ox + hx, hy: oy + hy, angle: ang, bladeLen: 82, halfW: 8.0, edgeSide: edge, preserveHandRad: 5.8,
      arcSweep: arc,
      sparkFlare: fx === 'flare' ? { x: tipX, y: tipY, r: 22, tint: [255, 224, 108] } : null,
    });
    return trimFrame(fr);
  });
}

// Assemble contact sheet helper
function drawSheet(rows, cellW = 185, cellH = 175) {
  const maxCols = Math.max(...rows.map(r => r.length));
  const W = maxCols * cellW, H = rows.length * cellH;
  const buf = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) { buf[i*4]=24; buf[i*4+1]=22; buf[i*4+2]=36; buf[i*4+3]=255; }
  rows.forEach((row, rIdx) => {
    const gy = (rIdx + 1) * cellH - 16;
    for (let x = 0; x < W; x++) { const gi = (gy * W + x) * 4; buf[gi]=80; buf[gi+1]=78; buf[gi+2]=110; }
    row.forEach((f, cIdx) => {
      const cx0 = cIdx * cellW + Math.round(cellW * 0.44);
      const ox = Math.round(cx0 - f.ax), oy = Math.round(gy - f.ay);
      for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
        const si = (y * f.w + x) * 4, a = f.data[si + 3]; if (a < 10) continue;
        const tx = ox + x, ty = oy + y;
        if (tx < cIdx * cellW || tx >= (cIdx + 1) * cellW || ty < rIdx * cellH || ty >= (rIdx + 1) * cellH) continue;
        const di = (ty * W + tx) * 4, af = a / 255;
        buf[di] = Math.round(buf[di]*(1-af) + f.data[si]*af);
        buf[di+1] = Math.round(buf[di+1]*(1-af) + f.data[si+1]*af);
        buf[di+2] = Math.round(buf[di+2]*(1-af) + f.data[si+2]*af);
      }
    });
  });
  return { buf, W, H };
}

function packAtlas(groups, atlasW, pad = 3) {
  const items = [];
  for (const [group, frames] of Object.entries(groups)) frames.forEach((f, idx) => items.push({ group, idx, f }));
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
      const si = (y * it.f.w + x) * 4, di = ((it.py + y) * atlasW + (it.px + x)) * 4;
      buf[di] = it.f.data[si]; buf[di+1] = it.f.data[si+1];
      buf[di+2] = it.f.data[si+2]; buf[di+3] = it.f.data[si+3];
      if (it.f.swordMask) maskBuf[(it.py + y) * atlasW + (it.px + x)] = it.f.swordMask[y * it.f.w + x];
    }
  }
  return { buf, maskBuf, w: atlasW, h: atlasH, meta };
}

const atk1 = makeAtk1();
const atk2 = makeAtk2();
const atk3 = makeAtk3();
const uppercut = makeUppercut();
const plunge = makePlunge();
const spell = makeSpell();
const parry = makeParry();
const crouchSlash = makeCrouchSlash();

const MODE = process.argv.includes('--apply') ? 'apply' : 'preview';

if (MODE === 'preview') {
  fs.mkdirSync('_tmp_qa', { recursive: true });
  const s1 = drawSheet([atk1, atk2, atk3], 185, 195);
  await sharp(s1.buf, { raw: { width: s1.W, height: s1.H, channels: 4 } }).png().toFile('_tmp_qa/vaelen_combos.png');
  const s2 = drawSheet([uppercut, plunge, spell, parry, crouchSlash], 185, 195);
  await sharp(s2.buf, { raw: { width: s2.W, height: s2.H, channels: 4 } }).png().toFile('_tmp_qa/vaelen_specials.png');
  console.log(`Preview saved! atk1:${atk1.length} atk2:${atk2.length} atk3:${atk3.length} uppercut:${uppercut.length} plunge:${plunge.length} spell:${spell.length} parry:${parry.length} crouchSlash:${crouchSlash.length}`);
} else {
  const baseGroupsOut = {};
  for (const g of Object.keys(mBaseSrc)) {
    if (['idle', 'run', 'jump', 'dash', 'hurt'].includes(g)) {
      baseGroupsOut[g] = mBaseSrc[g].map((f, idx) => applyHiltUpBackSword(eraseOldBackSword(extractFrame(baseImg, f), g, idx), g, idx));
    } else if (g === 'die') {
      baseGroupsOut.die = mBaseSrc.die.map((f, idx) => {
        const fr = extractFrame(baseImg, f);
        return idx === 0 ? applyHiltUpBackSword(eraseOldBackSword(fr, 'die', 0), 'die', 0) : fr;
      });
    } else if (g === 'atk1') baseGroupsOut.atk1 = atk1;
    else if (g === 'atk2') baseGroupsOut.atk2 = atk2;
    else if (g === 'atk3') baseGroupsOut.atk3 = atk3;
    else if (g === 'spell') baseGroupsOut.spell = spell;
    else baseGroupsOut[g] = mBaseSrc[g].map(f => extractFrame(baseImg, f));
  }

  const extGroupsOut = {};
  for (const g of Object.keys(mExtSrc)) {
    if (g === 'hero_parry') extGroupsOut.hero_parry = parry;
    else if (g === 'hero_uppercut') extGroupsOut.hero_uppercut = uppercut;
    else extGroupsOut[g] = mExtSrc[g].map(f => extractFrame(extImg, f));
  }
  extGroupsOut.plunge = plunge;
  extGroupsOut.crouch_slash = crouchSlash;

  const packedBase = packAtlas(baseGroupsOut, 1920, 3);
  await sharp(packedBase.buf, { raw: { width: packedBase.w, height: packedBase.h, channels: 4 } })
    .webp({ lossless: true, effort: 6 }).toFile('assets/atlas.webp');
  await sharp(packedBase.buf, { raw: { width: packedBase.w, height: packedBase.h, channels: 4 } })
    .png({ compressionLevel: 9 }).toFile('assets/atlas.png');
  await sharp(packedBase.maskBuf, { raw: { width: packedBase.w, height: packedBase.h, channels: 1 } })
    .png({ compressionLevel: 9 }).toFile('/tmp/sword_mask_base.png');
  fs.writeFileSync('assets/atlas_meta.json', JSON.stringify(packedBase.meta));
  console.log(`Wrote assets/atlas.webp (${packedBase.w}x${packedBase.h})`);

  const packedExt = packAtlas(extGroupsOut, 2048, 3);
  await sharp(packedExt.buf, { raw: { width: packedExt.w, height: packedExt.h, channels: 4 } })
    .webp({ quality: 92, alphaQuality: 98 }).toFile('assets/atlas_ext.webp');
  await sharp(packedExt.buf, { raw: { width: packedExt.w, height: packedExt.h, channels: 4 } })
    .png({ compressionLevel: 9 }).toFile('assets/atlas_ext.png');
  await sharp(packedExt.maskBuf, { raw: { width: packedExt.w, height: packedExt.h, channels: 1 } })
    .png({ compressionLevel: 9 }).toFile('/tmp/sword_mask_ext.png');
  fs.writeFileSync('assets/atlas_ext_meta.json', JSON.stringify(packedExt.meta));
  console.log(`Wrote assets/atlas_ext.webp (${packedExt.w}x${packedExt.h}) with plunge(${plunge.length}) crouch_slash(${crouchSlash.length})!`);

  // Build 100% bleed-free Ultra Instinct white-hair atlas DIRECTLY from clean donors!
  const uiGroups = {};
  for (const g of ['idle', 'run', 'jump', 'dash', 'hurt']) {
    uiGroups[g] = mBaseSrc[g].map((f, idx) => {
      const cleaned = eraseOldBackSword(extractFrame(baseImg, f), g, idx);
      return applyHiltUpBackSword(turnHairWhite(cleaned, g, idx), g, idx);
    });
  }
  uiGroups.die = mBaseSrc.die.map((f, idx) => {
    const fr = extractFrame(baseImg, f);
    if (idx === 0) return applyHiltUpBackSword(turnHairWhite(eraseOldBackSword(fr, 'die', 0), 'die', 0), 'die', 0);
    return turnHairWhite(fr, 'die', idx);
  });
  uiGroups.hero_crouch = mExtSrc.hero_crouch.map((f, idx) => turnHairWhite(extractFrame(extImg, f), 'hero_crouch', idx));
  uiGroups.atk1 = makeAtk1(true);
  uiGroups.atk2 = makeAtk2(true);
  uiGroups.atk3 = makeAtk3(true);
  uiGroups.hero_uppercut = makeUppercut(true);
  uiGroups.plunge = makePlunge(true);
  uiGroups.spell = makeSpell(true);
  uiGroups.hero_parry = makeParry(true);
  uiGroups.crouch_slash = makeCrouchSlash(true);
  uiGroups.portrait = [extractFrame(uiImgCurr, uiPortraitMeta)];

  const packedUI = packAtlas(uiGroups, 1536, 2);
  await sharp(packedUI.buf, { raw: { width: packedUI.w, height: packedUI.h, channels: 4 } })
    .webp({ lossless: true, effort: 6 }).toFile('assets/atlas_hero_ui.webp');
  fs.writeFileSync('assets/atlas_hero_ui_meta.json', JSON.stringify(packedUI.meta));
  console.log(`Wrote assets/atlas_hero_ui.webp (${packedUI.w}x${packedUI.h}) across ${Object.keys(uiGroups).length} groups!`);

  fs.mkdirSync('_tmp_qa', { recursive: true });
  const sUI = drawSheet([uiGroups.atk1, uiGroups.atk2, uiGroups.atk3, uiGroups.hero_uppercut, uiGroups.plunge, uiGroups.spell, uiGroups.hero_parry, uiGroups.idle], 185, 195);
  await sharp(sUI.buf, { raw: { width: sUI.W, height: sUI.H, channels: 4 } }).png().toFile('_tmp_qa/vaelen_ui_all.png');
}
