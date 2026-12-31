import fs from 'fs';
import sharp from 'sharp';

const ORIG_DIR = '/tmp/orig_atlases';
const mBaseOrig = JSON.parse(fs.readFileSync(`${ORIG_DIR}/atlas_meta.json`, 'utf8'));
const mExtOrig = JSON.parse(fs.readFileSync(`${ORIG_DIR}/atlas_ext_meta.json`, 'utf8'));
const baseImg = await sharp(`${ORIG_DIR}/atlas.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const extImg = await sharp(`${ORIG_DIR}/atlas_ext.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

function extractOrigFrame(src, f) {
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
  return { data, w: f.w, h: f.h, ax: f.ax, ay: f.ay };
}

function padFrame(fr, padL, padR, padT, padB) {
  const nw = fr.w + padL + padR;
  const nh = fr.h + padT + padB;
  const out = new Uint8Array(nw * nh * 4);
  for (let y = 0; y < fr.h; y++) {
    for (let x = 0; x < fr.w; x++) {
      const si = (y * fr.w + x) * 4;
      const di = ((y + padT) * nw + (x + padL)) * 4;
      out[di] = fr.data[si];
      out[di + 1] = fr.data[si + 1];
      out[di + 2] = fr.data[si + 2];
      out[di + 3] = fr.data[si + 3];
    }
  }
  const mask = new Uint8Array(nw * nh);
  return {
    data: out,
    swordMask: mask,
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
      if (fr.data[(y * fr.w + x) * 4 + 3] > 0) {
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
  const outMask = fr.swordMask ? new Uint8Array(tw * th) : null;
  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      const si = ((minY + y) * fr.w + (minX + x)) * 4;
      const di = (y * tw + x) * 4;
      out[di] = fr.data[si];
      out[di + 1] = fr.data[si + 1];
      out[di + 2] = fr.data[si + 2];
      out[di + 3] = fr.data[si + 3];
      if (outMask) outMask[y * tw + x] = fr.swordMask[(minY + y) * fr.w + (minX + x)];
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

function isSkin(r, g, b, a) {
  if (a < 150) return false;
  return r >= 145 && r <= 248 && g >= 82 && g <= 198 && b >= 45 && b <= 160 && (r - g) >= 16 && (g - b) >= 6;
}

function findFaceCluster(fr, group, idx) {
  let sx0 = 0, sx1 = fr.w - 1, sy0 = 0, sy1 = Math.floor(fr.h * 0.72);
  if (group === 'dash' && idx === 1) { sx0 = Math.floor(fr.w * 0.55); sy1 = Math.floor(fr.h * 0.65); }
  const visited = new Uint8Array(fr.w * fr.h);
  let best = null;
  for (let y = sy0; y <= sy1; y++) {
    for (let x = sx0; x <= sx1; x++) {
      const i = y * fr.w + x;
      if (visited[i]) continue;
      const p = i * 4;
      if (!isSkin(fr.data[p], fr.data[p + 1], fr.data[p + 2], fr.data[p + 3])) continue;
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
          const ni = ny * fr.w + nx;
          if (visited[ni]) continue;
          const np = ni * 4;
          if (isSkin(fr.data[np], fr.data[np + 1], fr.data[np + 2], fr.data[np + 3])) {
            visited[ni] = 1;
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

// Erase old skinny silver/gold sword pixels within designated regions while keeping character body/cape/crescents intact
function eraseRegion(fr, pred) {
  const ox = fr.origOffsetX || 0;
  const oy = fr.origOffsetY || 0;
  for (let y = 0; y < fr.h; y++) {
    for (let x = 0; x < fr.w; x++) {
      const i = (y * fr.w + x) * 4;
      if (fr.data[i + 3] === 0) continue;
      const rx = x - ox;
      const ry = y - oy;
      const r = fr.data[i], g = fr.data[i + 1], b = fr.data[i + 2];
      if (pred(rx, ry, r, g, b, fr.data[i + 3])) {
        fr.data[i] = 0; fr.data[i + 1] = 0; fr.data[i + 2] = 0; fr.data[i + 3] = 0;
      }
    }
  }
}
const eraseOldWeapon = eraseRegion;

const isSilverOrOutline = (r, g, b) => {
  const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
  return (maxC >= 120 && (maxC - minC) <= 38) || (maxC <= 45 && b <= 58);
};
const isSilverOrGoldOrOutline = (r, g, b) => {
  const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
  const isGold = r >= 150 && g >= 100 && b <= 95 && (r - b) >= 48;
  return (maxC >= 120 && (maxC - minC) <= 42) || isGold || (maxC <= 52 && b <= 66);
};

// Render an authentic crisp pixel-art Cloud Strife Buster Sword!
// Anchored at hand grip center (hx, hy) in padded frame coordinates.
// angle: direction from hilt -> tip (0 = right, PI/2 = down, -PI/2 = up)
// edgeSide: +1 means sharp silver cutting edge is at +v side (clockwise from dir), -1 means -v side
function drawBusterSword(fr, {
  hx, hy,
  angle = 0,
  bladeLen = 72,
  halfW = 7.0,
  edgeSide = 1,
  hiltBack = 15,
  hiltFwd = 4,
  behind = false,
  preserveHandRad = 0,
  motionTrail = false,
  flameTip = false,
}) {
  const w = fr.w, h = fr.h;
  const ca = Math.cos(angle), sa = Math.sin(angle);
  const nx = -sa, ny = ca; // unit perpendicular (+v direction)
  const collarEnd = hiltFwd + 5.5;
  const tipStart = collarEnd + bladeLen * 0.78;
  const totalTip = collarEnd + bladeLen;

  // Rasterize sword into its own RGBA buffer first, then composite cleanly with crisp 1px dark outline!
  const sw = new Uint8Array(w * h * 4);
  const bodyMask = new Uint8Array(w * h); // 1 = solid weapon part, 2 = materia hole (still inside blade silhouette)

  const m1U = collarEnd + 7.5;
  const m2U = collarEnd + 16.0;
  const mS = -halfW * 0.24; // slightly toward the dark gunmetal spine half, classic FF7 placement

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const dx = px - hx;
      const dy = py - hy;
      const u = dx * ca + dy * sa;
      const v = dx * nx + dy * ny;
      const s = v * edgeSide; // -halfW..+halfW where + is cutting edge, - is dull spine
      const idx = py * w + px;
      const p = idx * 4;

      // 1. Pommel cap (-hiltBack - 3 .. -hiltBack)
      if (u >= -hiltBack - 2.6 && u < -hiltBack && Math.abs(v) <= 2.9) {
        bodyMask[idx] = 1;
        const rim = Math.abs(v) > 1.8;
        sw[p] = rim ? 148 : 226; sw[p + 1] = rim ? 102 : 176; sw[p + 2] = rim ? 40 : 82; sw[p + 3] = 255;
        continue;
      }

      // 2. Wrapped leather hilt (-hiltBack .. hiltFwd)
      if (u >= -hiltBack && u < hiltFwd && Math.abs(v) <= 2.15) {
        bodyMask[idx] = 1;
        const wrap = Math.floor(u + 40) % 3 === 0;
        const hi = v < -0.5;
        sw[p] = wrap ? 108 : (hi ? 92 : 68);
        sw[p + 1] = wrap ? 42 : (hi ? 52 : 36);
        sw[p + 2] = wrap ? 44 : (hi ? 56 : 38);
        sw[p + 3] = 255;
        continue;
      }

      // 3. Heavy bolted steel & brass crossguard / collar (hiltFwd .. collarEnd)
      if (u >= hiltFwd && u < collarEnd && Math.abs(v) <= halfW + 1.3) {
        bodyMask[idx] = 1;
        const isBrass = u < hiltFwd + 2.2 || (Math.abs(Math.abs(v) - (halfW + 0.5)) < 1.1);
        const isRivet = !isBrass && Math.abs(u - (hiltFwd + 3.8)) < 1.0 && (Math.abs(Math.abs(v) - 3.6) < 1.0);
        if (isBrass) {
          sw[p] = s > 0 ? 228 : 162; sw[p + 1] = s > 0 ? 180 : 116; sw[p + 2] = s > 0 ? 84 : 48; sw[p + 3] = 255;
        } else if (isRivet) {
          sw[p] = 225; sw[p + 1] = 232; sw[p + 2] = 248; sw[p + 3] = 255;
        } else {
          sw[p] = s > 0 ? 128 : 74; sw[p + 1] = s > 0 ? 136 : 80; sw[p + 2] = s > 0 ? 158 : 98; sw[p + 3] = 255;
        }
        continue;
      }

      // 4. Colossal Buster Sword slab blade (collarEnd .. totalTip)
      if (u >= collarEnd && u <= totalTip) {
        // Compute clipped point bounds in `s`
        let sMin = -halfW;
        let sMax = halfW;
        if (u > tipStart) {
          const t = (u - tipStart) / Math.max(1, totalTip - tipStart);
          // Classic Buster Sword clipped diagonal angle from dull spine toward razor tip
          sMin = -halfW + t * (halfW * 2.02);
          sMax = halfW - Math.max(0, t - 0.72) * 2.6;
        }
        if (s >= sMin && s <= sMax) {
          // Check twin circular Materia slots!
          const d1 = Math.hypot(u - m1U, s - mS);
          const d2 = Math.hypot(u - m2U, s - mS);
          if (d1 < 2.35 || d2 < 2.35) {
            bodyMask[idx] = 2;
            const dMin = Math.min(d1, d2);
            if (dMin < 1.35) {
              // Deep hollow circular hole with faint mako-steel shimmer
              sw[p] = 16; sw[p + 1] = 22; sw[p + 2] = 34; sw[p + 3] = 255;
            } else {
              // Metallic chamfer rim around materia slot
              sw[p] = 114; sw[p + 1] = 126; sw[p + 2] = 152; sw[p + 3] = 255;
            }
            continue;
          }

          bodyMask[idx] = 1;
          const uBlade = u - collarEnd;
          // Bolted plate seam + 3 steel rivets right after collar
          if (uBlade < 2.4) {
            const isBolt = Math.abs(s + 3.8) < 0.95 || Math.abs(s) < 0.95 || Math.abs(s - 3.6) < 0.95;
            if (isBolt) {
              sw[p] = 186; sw[p + 1] = 198; sw[p + 2] = 220; sw[p + 3] = 255;
            } else {
              sw[p] = 68; sw[p + 1] = 74; sw[p + 2] = 94; sw[p + 3] = 255;
            }
            continue;
          }

          // Broad two-tone Buster Sword steel shading:
          // - Spine rear slab: s in [-halfW .. +1.2] -> dark gunmetal charcoal steel + subtle brushed spine highlight
          // - Bevel dividing seam: s in [+1.2 .. +2.1] -> crisp dark chamfer shadow
          // - Razor edge slab: s in [+2.1 .. sMax] -> gleaming bright silver -> blinding white cutting edge!
          const bevelSplit = 1.25;
          // Subtle diagonal metallic sheen wave catching light along the broad silver edge
          const sheen = Math.sin(uBlade * 0.22 - s * 0.25) > 0.72;
          if (s < -halfW + 1.45) {
            // Crisp dark spine top bevel highlight
            sw[p] = 88; sw[p + 1] = 96; sw[p + 2] = 122; sw[p + 3] = 255;
          } else if (s < bevelSplit) {
            // Matte dark gunmetal slab
            const midRidg = Math.abs(s + halfW * 0.35) < 0.95;
            sw[p] = midRidg ? 58 : 44;
            sw[p + 1] = midRidg ? 64 : 49;
            sw[p + 2] = midRidg ? 84 : 66;
            sw[p + 3] = 255;
          } else if (s < bevelSplit + 1.0) {
            // Sharp dark bevel crease separating dark spine from silver edge
            sw[p] = 32; sw[p + 1] = 36; sw[p + 2] = 50; sw[p + 3] = 255;
          } else if (s > sMax - 1.35 || u > totalTip - 3.0) {
            // Blinding sharp razor cutting edge + clipped tip bevel
            sw[p] = 244; sw[p + 1] = 249; sw[p + 2] = 255; sw[p + 3] = 255;
          } else {
            // Polished brushed silver cutting bevel
            sw[p] = sheen ? 228 : 182;
            sw[p + 1] = sheen ? 236 : 196;
            sw[p + 2] = sheen ? 250 : 218;
            sw[p + 3] = 255;
          }
        }
      }
    }
  }

  // Add crisp 1px dark pixel-art ink outline (#171320) around every exterior sword pixel!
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

  // Optional fiery Ryuenjin ember flare at tip (for hero_uppercut:1 and hero_uppercut:3)
  if (flameTip) {
    const tipX = hx + ca * (totalTip - 2);
    const tipY = hy + sa * (totalTip - 2);
    for (let py = Math.max(0, Math.floor(tipY - 11)); py <= Math.min(h - 1, Math.ceil(tipY + 11)); py++) {
      for (let px = Math.max(0, Math.floor(tipX - 11)); px <= Math.min(w - 1, Math.ceil(tipX + 11)); px++) {
        const d = Math.hypot((px - tipX) * 0.9, (py - tipY) * 0.85);
        if (d > 8.5) continue;
        const n = Math.sin(px * 1.3 + py * 0.9) * 1.8;
        if (d + n > 7.5) continue;
        const p = (py * w + px) * 4;
        if (d < 3.0) { outSw[p] = 255; outSw[p + 1] = 250; outSw[p + 2] = 196; outSw[p + 3] = 245; }
        else if (d < 5.5) { outSw[p] = 255; outSw[p + 1] = 190; outSw[p + 2] = 48; outSw[p + 3] = 225; }
        else { outSw[p] = 245; outSw[p + 1] = 86; outSw[p + 2] = 22; outSw[p + 3] = 175; }
      }
    }
  }

  // Optional sleek tapered crescent speed wake trailing off cutting edge (for fast swing frames)
  if (motionTrail) {
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const idx = py * w + px;
        if (outSw[idx * 4 + 3] > 0) continue;
        const dx = px - hx, dy = py - hy;
        const u = dx * ca + dy * sa;
        const s = (dx * nx + dy * ny) * edgeSide;
        const uStart = collarEnd + 14;
        const uEnd = totalTip + 10;
        if (u >= uStart && u <= uEnd && s >= -halfW - 10 && s <= halfW - 1) {
          const t = (u - uStart) / Math.max(1, uEnd - uStart); // 0 -> 1
          const wakeSpan = (5 + Math.sin(t * Math.PI * 0.85) * 9) * (1 - t * 0.35);
          const distInside = halfW - 1 - s;
          if (distInside > 0 && distInside <= wakeSpan) {
            const fade = (1 - distInside / wakeSpan) * Math.pow(t, 0.75) * (1 - Math.max(0, t - 0.85) * 4);
            const a = Math.round(Math.max(0, Math.min(1, fade)) * 165);
            if (a > 24) {
              const p = idx * 4;
              outSw[p] = 210; outSw[p + 1] = 196; outSw[p + 2] = 255; outSw[p + 3] = a;
            }
          }
        }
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
        // Draw only behind existing hero pixels
        if (da > 160) continue;
      } else if (preserveHandRad > 0) {
        // Keep Vaelen's clutching gauntlet pixels on TOP of the grip right around (hx, hy)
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
}

// Helper: compute back-slung Cloud Strife Buster Sword pose anchored to torso/shoulder (rising heroically up-left behind back!)
function applyBackSlungSword(rawFr, group, idx) {
  const padded = padFrame(rawFr, 64, 48, 64, 32);
  const face = findFaceCluster(padded, group, idx);
  let anchorX = padded.ax - 6;
  let anchorY = padded.ay - 48;
  let angle = -2.40;
  let bladeLen = 62;
  if (face) {
    anchorX = face.cx - 7;
    anchorY = face.minY + 15;
    if (group === 'run') { angle = -2.62; bladeLen = 64; anchorX -= 2; }
    else if (group === 'jump') { angle = -2.52; bladeLen = 62; }
    else if (group === 'dash') {
      angle = idx === 1 ? -2.84 : -2.66;
      bladeLen = 64;
      anchorY += idx === 1 ? 3 : 1;
    } else if (group === 'spell') { angle = -2.38; bladeLen = 62; }
    else if (group === 'hurt') { angle = -2.26; bladeLen = 60; }
    else if (group === 'die') { angle = -2.18; bladeLen = 58; }
  }
  drawBusterSword(padded, {
    hx: anchorX,
    hy: anchorY,
    angle,
    bladeLen,
    halfW: 6.8,
    edgeSide: 1,
    hiltBack: 10,
    hiltFwd: 4,
    behind: true,
  });
  return trimFrame(padded);
}

// Process all 13 hero groups cleanly!
const baseGroupsOut = {};
for (const g of Object.keys(mBaseOrig)) {
  if (!['idle','run','jump','atk1','atk2','atk3','dash','spell','hurt','die'].includes(g)) {
    baseGroupsOut[g] = mBaseOrig[g].map(f => extractOrigFrame(baseImg, f));
  }
}
const extGroupsOut = {};
for (const g of Object.keys(mExtOrig)) {
  if (!['hero_uppercut','hero_parry','hero_crouch'].includes(g)) {
    extGroupsOut[g] = mExtOrig[g].map(f => extractOrigFrame(extImg, f));
  }
}

// 1. Back-slung Buster Sword groups
for (const g of ['idle', 'run', 'jump', 'dash', 'spell', 'hurt']) {
  baseGroupsOut[g] = mBaseOrig[g].map((f, idx) => applyBackSlungSword(extractOrigFrame(baseImg, f), g, idx));
}
// Keep die frames clean (sword resting on die:0 only, flat lying frames unobstructed)
baseGroupsOut.die = mBaseOrig.die.map((f, idx) => {
  const fr = extractOrigFrame(baseImg, f);
  return idx === 0 ? applyBackSlungSword(fr, 'die', idx) : fr;
});

// 2. Combat swing groups (base atlas): atk1, atk2, atk3
// Every frame of the 3-hit combo prominently wields the colossal Buster Sword!
baseGroupsOut.atk1 = mBaseOrig.atk1.map((f, idx) => {
  const fr = padFrame(extractOrigFrame(baseImg, f), 80, 100, 80, 40);
  const ox = fr.origOffsetX, oy = fr.origOffsetY;
  if (idx === 0) {
    // Windup / ready stance: diagonal upward forward, fully clear of face
    eraseOldWeapon(fr, (rx, ry, r, g, b) => rx > 46 && ry < 34 && isSilverOrGoldOrOutline(r, g, b));
    drawBusterSword(fr, { hx: ox + 45, hy: oy + 39, angle: -0.46, bladeLen: 84, halfW: 8.2, edgeSide: 1, preserveHandRad: 6.2 });
  } else if (idx === 1) {
    // Heavy downward cleave
    eraseOldWeapon(fr, (rx, ry, r, g, b) => rx >= 50 && isSilverOrGoldOrOutline(r, g, b));
    drawBusterSword(fr, { hx: ox + 49, hy: oy + 26, angle: 0.18, bladeLen: 86, halfW: 8.2, edgeSide: 1, preserveHandRad: 6.2 });
  } else if (idx === 2) {
    // Follow-through extension
    eraseOldWeapon(fr, (rx, ry, r, g, b) => (rx <= 12 && ry >= 16 && ry <= 30) || (rx >= 30 && ry >= 18 && ry <= 38 && isSilverOrGoldOrOutline(r, g, b)));
    drawBusterSword(fr, { hx: ox + 36, hy: oy + 32, angle: 0.38, bladeLen: 86, halfW: 8.2, edgeSide: 1, preserveHandRad: 6.0 });
  } else if (idx === 3) {
    // Poised recovery
    eraseOldWeapon(fr, (rx, ry, r, g, b) => rx >= 52 && ry >= 28 && ry <= 46);
    drawBusterSword(fr, { hx: ox + 50, hy: oy + 36, angle: 0.08, bladeLen: 86, halfW: 8.2, edgeSide: 1, preserveHandRad: 6.0, motionTrail: true });
  }
  return trimFrame(fr);
});

baseGroupsOut.atk2 = mBaseOrig.atk2.map((f, idx) => {
  const fr = padFrame(extractOrigFrame(baseImg, f), 80, 100, 80, 40);
  const ox = fr.origOffsetX, oy = fr.origOffsetY;
  if (idx === 0) {
    // Low scoop windup
    eraseOldWeapon(fr, (rx, ry, r, g, b) => rx >= 58 && ry >= 18 && ry <= 44);
    drawBusterSword(fr, { hx: ox + 55, hy: oy + 31, angle: 0.70, bladeLen: 84, halfW: 8.2, edgeSide: -1, preserveHandRad: 6.0 });
  } else if (idx === 1) {
    // Rising diagonal cut
    eraseOldWeapon(fr, (rx, ry, r, g, b) => (rx <= 14 && ry >= 20 && ry <= 36) || (rx >= 46 && ry >= 22 && ry <= 38));
    drawBusterSword(fr, { hx: ox + 45, hy: oy + 29, angle: -0.48, bladeLen: 86, halfW: 8.2, edgeSide: -1, preserveHandRad: 6.0 });
  } else if (idx === 2) {
    // Peak skyward cleave — cleanly erase old purple crescent and old horizontal rapier blade
    eraseOldWeapon(fr, (rx, ry, r, g, b) => {
      if (rx >= 46 && ry >= 40 && ry <= 56) return true;
      if (rx >= 50 && ry < 40) return true;
      return false;
    });
    drawBusterSword(fr, { hx: ox + 44, hy: oy + 34, angle: -1.22, bladeLen: 88, halfW: 8.2, edgeSide: -1, preserveHandRad: 6.0 });
  }
  return trimFrame(fr);
});

baseGroupsOut.atk3 = mBaseOrig.atk3.map((f, idx) => {
  const fr = padFrame(extractOrigFrame(baseImg, f), 80, 100, 80, 40);
  const ox = fr.origOffsetX, oy = fr.origOffsetY;
  if (idx === 0) {
    // Overhead rear raise — clean old rapier remnants
    eraseOldWeapon(fr, (rx, ry, r, g, b) => rx >= 62 && ry >= 22 && ry <= 44);
    drawBusterSword(fr, { hx: ox + 54, hy: oy + 32, angle: -2.05, bladeLen: 86, halfW: 8.2, edgeSide: 1, preserveHandRad: 6.0 });
  } else if (idx === 1) {
    // Crushing downward cleave — clean old purple crescent remnants
    eraseOldWeapon(fr, (rx, ry, r, g, b) => (rx <= 22 && ry >= 30 && ry <= 44) || (rx >= 44 && ry >= 36 && ry <= 64));
    drawBusterSword(fr, { hx: ox + 44, hy: oy + 38, angle: 0.18, bladeLen: 88, halfW: 8.2, edgeSide: 1, preserveHandRad: 6.0, motionTrail: true });
  } else if (idx === 2) {
    // Ground impact slam — clean old purple crescent remnants
    eraseOldWeapon(fr, (rx, ry, r, g, b) => rx >= 40 && ry >= 10 && ry <= 65 && (b > 90 || Math.max(r, g, b) >= 120));
    drawBusterSword(fr, { hx: ox + 41, hy: oy + 46, angle: 0.44, bladeLen: 88, halfW: 8.2, edgeSide: 1, preserveHandRad: 6.0 });
  }
  return trimFrame(fr);
});

// 3. Extended hero action groups: hero_parry, hero_crouch, hero_uppercut
// Parry animation styled directly after Cloud Strife's iconic Buster Sword parry (https://i.redd.it/u4jtys2273ke1.gif):
// - hero_parry:0 -> Snap into athletic parry guard raise (-1.26 rad), face and eyes clear behind brass collar
// - hero_parry:1 -> Solid braced parry shield wall (-1.14 rad), leaning into incoming attack with broad steel blade
// - hero_parry:2 -> Parry deflection strike (+0.58 rad), sweeping the Buster Sword down-forward with golden deflection arc
extGroupsOut.hero_parry = mExtOrig.hero_parry.map((f, idx) => {
  const fr = padFrame(extractOrigFrame(extImg, f), 80, 80, 80, 40);
  const ox = fr.origOffsetX, oy = fr.origOffsetY;

  // Clean old skinny rapier & crossguard without touching Vaelen's face, hair, or chest
  eraseRegion(fr, (rx, ry, r, g, b) => {
    if (rx >= 63 && ry <= 47) return true;
    if (rx >= 61 && ry >= 47 && ry <= 55 && (r > 130 || (r < 50 && g < 50 && b < 60))) return true;
    if (rx >= 63 && ry >= 66 && ry <= 76) return true;
    return false;
  });

  if (idx === 0) {
    // Frame 0: Parry Guard Raise — Buster Sword angled up-forward (-1.26 rad)
    drawBusterSword(fr, {
      hx: ox + 64, hy: oy + 56,
      angle: -1.26, bladeLen: 86, halfW: 8.2,
      edgeSide: 1, hiltBack: 14, hiltFwd: 4,
      preserveHandRad: 6.2
    });
  } else if (idx === 1) {
    // Frame 1: Braced Parry Shield Wall (Reddit gif f_04/05/06) — leaning into incoming blow (-1.14 rad)
    drawBusterSword(fr, {
      hx: ox + 65, hy: oy + 54,
      angle: -1.14, bladeLen: 86, halfW: 8.2,
      edgeSide: 1, hiltBack: 14, hiltFwd: 4,
      preserveHandRad: 6.2
    });
  } else {
    // Frame 2: Parry Deflection Strike (Reddit gif f_08/10) — sweeping down-forward (+0.58 rad) with deflection wake
    const bangs = [
      { x: 60, y: 22, c: [43, 39, 54] }, { x: 61, y: 23, c: [59, 52, 68] },
      { x: 62, y: 24, c: [68, 60, 78] }, { x: 63, y: 25, c: [43, 39, 54] },
      { x: 61, y: 28, c: [43, 39, 54] }, { x: 62, y: 29, c: [59, 52, 68] },
      { x: 63, y: 30, c: [68, 60, 78] }, { x: 64, y: 31, c: [43, 39, 54] },
      { x: 62, y: 32, c: [59, 52, 68] }, { x: 63, y: 33, c: [43, 39, 54] },
      { x: 60, y: 36, c: [59, 52, 68] }, { x: 61, y: 37, c: [68, 60, 78] },
      { x: 62, y: 38, c: [43, 39, 54] },
      { x: 59, y: 42, c: [240, 178, 131] }, { x: 60, y: 43, c: [246, 179, 127] }
    ];
    for (const b of bangs) {
      const p = ((oy + b.y) * fr.w + (ox + b.x)) * 4;
      fr.data[p] = b.c[0]; fr.data[p+1] = b.c[1]; fr.data[p+2] = b.c[2]; fr.data[p+3] = 255;
    }
    drawBusterSword(fr, {
      hx: ox + 58, hy: oy + 50,
      angle: 0.58, bladeLen: 86, halfW: 8.2,
      edgeSide: 1, hiltBack: 14, hiltFwd: 4,
      preserveHandRad: 6.2, motionTrail: true
    });
  }
  return trimFrame(fr);
});

extGroupsOut.hero_crouch = mExtOrig.hero_crouch.map((f) => {
  const fr = padFrame(extractOrigFrame(extImg, f), 20, 82, 20, 20);
  const ox = fr.origOffsetX, oy = fr.origOffsetY;
  // Erase old skinny crossguard & downward blade
  eraseRegion(fr, (x, y, r, g, b) => {
    if (x >= 56 && y >= 57) return true;
    if (x >= 44 && x < 56 && y >= 54 && y <= 68 && isSilverOrGoldOrOutline(r, g, b)) return true;
    return false;
  });
  drawBusterSword(fr, {
    hx: ox + 47,
    hy: oy + 59,
    angle: 0.16,
    bladeLen: 74,
    halfW: 7.0,
    edgeSide: 1,
    hiltBack: 14,
    hiltFwd: 4,
    preserveHandRad: 5.5,
  });
  return trimFrame(fr);
});
if (extGroupsOut.hero_crouch.length >= 2) {
  const baseAx = extGroupsOut.hero_crouch[0].ax;
  const baseAy = extGroupsOut.hero_crouch[0].ay;
  for (const fr of extGroupsOut.hero_crouch) { fr.ax = baseAx; fr.ay = baseAy; }
}

extGroupsOut.hero_uppercut = mExtOrig.hero_uppercut.map((f, idx) => {
  const fr = padFrame(extractOrigFrame(extImg, f), 64, 96, 64, 36);
  const ox = fr.origOffsetX, oy = fr.origOffsetY;
  if (idx === 0) {
    eraseRegion(fr, (x, y, r, g, b) => x >= 62 && y >= 61);
    drawBusterSword(fr, { hx: ox + 59, hy: oy + 62, angle: 0.16, bladeLen: 76, halfW: 7.2, edgeSide: 1, preserveHandRad: 5.4 });
  } else if (idx === 1) {
    eraseRegion(fr, (x, y, r, g, b) => x >= 63 && y <= 48);
    drawBusterSword(fr, { hx: ox + 61, hy: oy + 45, angle: -0.60, bladeLen: 76, halfW: 7.2, edgeSide: 1, preserveHandRad: 5.4, flameTip: true });
  } else if (idx === 2) {
    // Keep colossal blazing fire arc on the right (x >= 72); erase old skinny sword down-left (x <= 46, y in 26..58)
    eraseRegion(fr, (x, y, r, g, b) => x <= 46 && y >= 26 && y <= 58 && isSilverOrGoldOrOutline(r, g, b) && (r >= 95 || (x <= 32 && y <= 56)));
    drawBusterSword(fr, { hx: ox + 46, hy: oy + 30, angle: 2.54, bladeLen: 76, halfW: 7.2, edgeSide: -1, preserveHandRad: 5.4 });
  } else if (idx === 3) {
    eraseRegion(fr, (x, y, r, g, b) => x <= 42 && y >= 24 && y <= 58 && (isSilverOrGoldOrOutline(r, g, b) || (r > 180 && g > 100 && b < 90)));
    drawBusterSword(fr, { hx: ox + 41, hy: oy + 28, angle: 2.48, bladeLen: 76, halfW: 7.2, edgeSide: -1, preserveHandRad: 5.4, flameTip: true });
  }
  return trimFrame(fr);
});

function packAtlas(groups, atlasW = 1536, pad = 3) {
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
    for (let y = 0; y < it.f.h; y++) {
      for (let x = 0; x < it.f.w; x++) {
        const si = (y * it.f.w + x) * 4;
        const di = ((it.py + y) * atlasW + (it.px + x)) * 4;
        buf[di] = it.f.data[si]; buf[di + 1] = it.f.data[si + 1];
        buf[di + 2] = it.f.data[si + 2]; buf[di + 3] = it.f.data[si + 3];
        if (it.f.swordMask) maskBuf[(it.py + y) * atlasW + (it.px + x)] = it.f.swordMask[y * it.f.w + x];
      }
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
console.log(`Wrote atlas_ext.webp / atlas_ext.png (${packedExt.w}x${packedExt.h})`);
