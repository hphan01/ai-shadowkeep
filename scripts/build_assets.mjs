import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const OUT_ASSETS = 'assets';
const SRC_IMAGES = 'src/assets/images';

// 1. Copy & resize new backgrounds to match canvas (1024x576) cleanly
async function buildBackgrounds() {
  const bgs = [
    ['bg_library_1798665396364.jpg', 'bg_library.jpg'],
    ['bg_clocktower_1798665397355.jpg', 'bg_clocktower.jpg'],
    ['bg_courtyard_1798665398949.jpg', 'bg_courtyard.jpg'],
  ];
  for (const [src, dst] of bgs) {
    await sharp(path.join(SRC_IMAGES, src))
      .resize(1024, 576, { fit: 'cover', position: 'bottom' })
      .jpeg({ quality: 88, mozjpeg: true })
      .toFile(path.join(OUT_ASSETS, dst));
    console.log(`Saved ${dst}`);
  }
}

// Helper: load image as raw RGBA buffer
async function loadRGBA(filePath) {
  const { data, info } = await sharp(filePath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), w: info.width, h: info.height };
}

// Chroma key #00FF00 background with smart flood-fill + edge despill
// Using flood-fill protects emerald robes/glows strictly inside dark outlines!
function chromaKeyGreen({ data, w, h }, aggressive = true) {
  const isBgColor = (r, g, b) => {
    // Pure bright chroma green (even with JPEG artifacts)
    if (g > 135 && g - r > 55 && g - b > 55) return true;
    if (g > 180 && r < 95 && b < 95) return true;
    return false;
  };
  const visited = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let sp = 0;

  const push = (idx) => {
    if (visited[idx]) return;
    const p = idx * 4;
    if (isBgColor(data[p], data[p + 1], data[p + 2])) {
      visited[idx] = 1;
      stack[sp++] = idx;
    }
  };

  // Seed all borders
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + (w - 1));
  }

  // Also seed pure interior green holes (like between legs/wings/arms)
  if (aggressive) {
    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      const r = data[p], g = data[p + 1], b = data[p + 2];
      // Very strict chroma green test so emerald robes/eyes aren't touched
      if (g > 195 && r < 65 && b < 65) {
        push(i);
      }
    }
  }

  while (sp > 0) {
    const idx = stack[--sp];
    data[idx * 4 + 3] = 0;
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) push(idx - 1);
    if (x < w - 1) push(idx + 1);
    if (y > 0) push(idx - w);
    if (y < h - 1) push(idx + w);
  }

  // 2-pass edge fringe cleanup & green despill on semi-adjacent pixels
  for (let pass = 0; pass < 2; pass++) {
    const toClear = [];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        const p = idx * 4;
        if (data[p + 3] === 0) continue;
        const nearBg =
          data[(idx - 1) * 4 + 3] === 0 ||
          data[(idx + 1) * 4 + 3] === 0 ||
          data[(idx - w) * 4 + 3] === 0 ||
          data[(idx + w) * 4 + 3] === 0;
        if (!nearBg) continue;
        const r = data[p], g = data[p + 1], b = data[p + 2];
        const excess = g - Math.max(r, b);
        if (pass === 0 && excess > 28 && g > 95) {
          toClear.push(idx);
        } else if (excess > 6) {
          // Despill green tint cleanly into neutral/dark edge
          data[p + 1] = Math.max(0, Math.round(Math.max(r, b) * 0.85 + Math.min(r, b) * 0.15));
          if (excess > 18) data[p + 3] = Math.round(data[p + 3] * 0.55);
        }
      }
    }
    for (const idx of toClear) data[idx * 4 + 3] = 0;
  }
}

// White background removal via border flood-fill + interior pure-white enclosed holes
function removeWhiteBg({ data, w, h }) {
  const isWhite = (r, g, b) => r > 232 && g > 232 && b > 232 && Math.abs(r - g) < 18 && Math.abs(g - b) < 18;
  const visited = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let sp = 0;

  const push = (idx) => {
    if (visited[idx]) return;
    const p = idx * 4;
    if (isWhite(data[p], data[p + 1], data[p + 2])) {
      visited[idx] = 1;
      stack[sp++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + (w - 1));
  }
  // Only remove enclosed pure white pockets bounded by dark outlines (skip yellow/orange scythe glows!)
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const r = data[p], g = data[p + 1], b = data[p + 2];
    if (r > 249 && g > 249 && b > 249) {
      // Check neighborhood is NOT warm golden glow
      const x = i % w, y = (i - x) / w;
      if (x > 2 && x < w - 3 && y > 2 && y < h - 3) {
        let warm = 0;
        for (const off of [-2, 2, -2 * w, 2 * w]) {
          const op = (i + off) * 4;
          if (data[op] - data[op + 2] > 35) warm++;
        }
        if (warm === 0) push(i);
      }
    }
  }

  while (sp > 0) {
    const idx = stack[--sp];
    data[idx * 4 + 3] = 0;
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) push(idx - 1);
    if (x < w - 1) push(idx + 1);
    if (y > 0) push(idx - w);
    if (y < h - 1) push(idx + w);
  }

  // Soft fringe feather on bright neutral pixels touching transparency
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      if (data[p + 3] === 0) continue;
      const nearBg =
        data[(idx - 1) * 4 + 3] === 0 ||
        data[(idx + 1) * 4 + 3] === 0 ||
        data[(idx - w) * 4 + 3] === 0 ||
        data[(idx + w) * 4 + 3] === 0;
      if (!nearBg) continue;
      const r = data[p], g = data[p + 1], b = data[p + 2];
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (r > 210 && g > 210 && b > 210 && sat < 22) {
        data[p + 3] = 0;
      } else if (r > 180 && g > 180 && b > 180 && sat < 25) {
        data[p] = Math.round(r * 0.4);
        data[p + 1] = Math.round(g * 0.4);
        data[p + 2] = Math.round(b * 0.4);
        data[p + 3] = 160;
      }
    }
  }
}

// Convert pure black background to semi-transparent ethereal alpha for glowing spectral blue bat wings!
function removeBlackBgTranslucent({ data, w, h }, maxAlpha = 212) {
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const r = data[p], g = data[p + 1], b = data[p + 2];
    const peak = Math.max(r, g, b);
    if (peak <= 12) {
      data[p + 3] = 0;
    } else {
      // Smooth ethereal translucency: outer faint glow wispy, wing membranes semi-transparent (~55-82% alpha)
      const norm = Math.min(1, (peak - 12) / 165);
      const a = Math.round(Math.pow(norm, 0.85) * maxAlpha);
      // Slight cyan-blue boost on semi-transparent edges so wings glow cleanly on dark castle backgrounds
      data[p] = Math.min(255, Math.round(r * 1.05));
      data[p + 1] = Math.min(255, Math.round(g * 1.08));
      data[p + 2] = Math.min(255, Math.round(b * 1.12));
      data[p + 3] = a;
    }
  }
}

// Extract a cropped sprite at an EXPLICIT fixed scale so character body proportions match identically across poses
async function extractFixedScaleFrame(img, box, fixedScale, anchorMode = 'feet') {
  const cw = box.x1 - box.x0;
  const ch = box.y1 - box.y0;
  const crop = Buffer.alloc(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const si = ((box.y0 + y) * img.w + (box.x0 + x)) * 4;
      const di = (y * cw + x) * 4;
      crop[di] = img.data[si];
      crop[di + 1] = img.data[si + 1];
      crop[di + 2] = img.data[si + 2];
      crop[di + 3] = img.data[si + 3];
    }
  }
  const tw = Math.max(4, Math.round(cw * fixedScale));
  const th = Math.max(4, Math.round(ch * fixedScale));
  const { data: resized, info } = await sharp(crop, { raw: { width: cw, height: ch, channels: 4 } })
    .resize(tw, th, { kernel: 'nearest' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Anchor calculation:
  // 'feet' -> center horizontally on dark/blue-gray armored legs & torso (skip bright flame wave & thin sword blade!)
  // 'center' -> exact geometric center (for symmetrical bat wings!)
  let ax = tw / 2;
  let ay = info.height;
  if (anchorMode === 'center') {
    ax = Math.round(tw / 2);
    ay = Math.round(th * 0.46);
  } else {
    let sumX = 0, sumW = 0;
    for (let y = Math.floor(th * 0.40); y < Math.floor(th * 0.96); y++) {
      for (let x = 0; x < tw; x++) {
        const p = (y * tw + x) * 4;
        const r = resized[p], g = resized[p + 1], b = resized[p + 2], a = resized[p + 3];
        if (a < 160) continue;
        // Skip fiery orange/white slash pixels & steel-white glare so body stays 100% locked!
        const isFire = r > 205 && g > 95 && r - b > 85;
        const isBrightBlade = r > 180 && g > 180 && b > 180;
        if (isFire || isBrightBlade) continue;
        sumX += x; sumW++;
      }
    }
    ax = sumW > 0 ? Math.round((sumX / sumW) * 10) / 10 : Math.round(tw * 0.5);
  }
  return { data: new Uint8Array(resized), w: info.width, h: info.height, ax, ay };
}

// Find connected components within a horizontal row strip
function findSpritesInBand({ data, w, h }, y0, y1, minArea = 600, mergeGap = 14) {
  const bh = y1 - y0;
  const visited = new Uint8Array(w * bh);
  const comps = [];
  const qx = new Int32Array(w * bh);
  const qy = new Int32Array(w * bh);

  for (let sy = 0; sy < bh; sy++) {
    for (let sx = 0; sx < w; sx++) {
      const li = sy * w + sx;
      if (visited[li]) continue;
      const a = data[((y0 + sy) * w + sx) * 4 + 3];
      if (a < 32) continue;

      let head = 0, tail = 0;
      qx[tail] = sx; qy[tail] = sy; tail++;
      visited[li] = 1;
      let minX = sx, maxX = sx, minY = sy, maxY = sy, area = 0;

      while (head < tail) {
        const cx = qx[head], cy = qy[head]; head++;
        area++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        // 4-neighbors
        const nbs = [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]];
        for (let k = 0; k < 4; k++) {
          const nx = nbs[k][0], ny = nbs[k][1];
          if (nx < 0 || nx >= w || ny < 0 || ny >= bh) continue;
          const nli = ny * w + nx;
          if (visited[nli]) continue;
          if (data[((y0 + ny) * w + nx) * 4 + 3] >= 32) {
            visited[nli] = 1;
            qx[tail] = nx; qy[tail] = ny; tail++;
          }
        }
      }
      if (area >= 24) {
        comps.push({ x0: minX, y0: y0 + minY, x1: maxX + 1, y1: y0 + maxY + 1, area });
      }
    }
  }

  // Merge small floating particles (like orbs around Vexis or cultist spell sparks!) into nearest large sprite
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < comps.length; i++) {
      for (let j = i + 1; j < comps.length; j++) {
        const a = comps[i], b = comps[j];
        const dx = Math.max(0, Math.max(a.x0 - b.x1, b.x0 - a.x1));
        const dy = Math.max(0, Math.max(a.y0 - b.y1, b.y0 - a.y1));
        if (dx <= mergeGap && dy <= mergeGap * 1.4) {
          a.x0 = Math.min(a.x0, b.x0);
          a.y0 = Math.min(a.y0, b.y0);
          a.x1 = Math.max(a.x1, b.x1);
          a.y1 = Math.max(a.y1, b.y1);
          a.area += b.area;
          comps.splice(j, 1);
          changed = true;
          break;
        }
      }
      if (changed) break;
    }
  }

  // Merge tiny detached islands into nearest big box by horizontal proximity
  const big = comps.filter(c => c.area >= minArea).sort((a, b) => a.x0 - b.x0);
  const small = comps.filter(c => c.area < minArea && c.area >= 40);
  for (const s of small) {
    const scx = (s.x0 + s.x1) / 2;
    let best = null, bestD = 9999;
    for (const b of big) {
      const d = Math.max(0, Math.max(b.x0 - s.x1, s.x0 - b.x1));
      if (d < bestD && d < 60) { bestD = d; best = b; }
    }
    if (best) {
      best.x0 = Math.min(best.x0, s.x0);
      best.y0 = Math.min(best.y0, s.y0);
      best.x1 = Math.max(best.x1, s.x1);
      best.y1 = Math.max(best.y1, s.y1);
    }
  }

  return big.sort((a, b) => a.x0 - b.x0);
}

// Column-projection splitter for horizontally arranged boss sheets (handles detached orbs cleanly!)
function findSpritesByColGap({ data, w, h }, y0, y1, minEmptyCols = 8) {
  const colFilled = new Uint8Array(w);
  for (let x = 0; x < w; x++) {
    for (let y = y0; y < y1; y++) {
      if (data[(y * w + x) * 4 + 3] >= 40) {
        colFilled[x] = 1;
        break;
      }
    }
  }
  const boxes = [];
  let inSeg = false, sx = 0, emptyRun = 0;
  for (let x = 0; x < w; x++) {
    if (colFilled[x]) {
      if (!inSeg) { inSeg = true; sx = x; }
      emptyRun = 0;
    } else if (inSeg) {
      emptyRun++;
      if (emptyRun >= minEmptyCols) {
        boxes.push({ x0: sx, x1: x - emptyRun + 1 });
        inSeg = false; emptyRun = 0;
      }
    }
  }
  if (inSeg) boxes.push({ x0: sx, x1: w - emptyRun });
  // Tight vertical bounds per horizontal segment
  return boxes
    .filter(b => b.x1 - b.x0 >= 60)
    .map(b => {
      let minY = y1, maxY = y0;
      for (let y = y0; y < y1; y++) {
        for (let x = b.x0; x < b.x1; x++) {
          if (data[(y * w + x) * 4 + 3] >= 40) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      return { x0: b.x0, y0: minY, x1: b.x1, y1: maxY + 1 };
    });
}

// Crop RGBA buffer, optionally flip horizontally, scale to target max height, return raw buffer + anchor
async function extractFrame(img, box, targetH, flipX = false, bodyAnchorFrac = 0.5) {
  const cw = box.x1 - box.x0;
  const ch = box.y1 - box.y0;
  const crop = Buffer.alloc(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const sx = flipX ? (cw - 1 - x) : x;
      const si = ((box.y0 + y) * img.w + (box.x0 + sx)) * 4;
      const di = (y * cw + x) * 4;
      crop[di] = img.data[si];
      crop[di + 1] = img.data[si + 1];
      crop[di + 2] = img.data[si + 2];
      crop[di + 3] = img.data[si + 3];
    }
  }

  const scale = targetH / ch;
  const tw = Math.max(4, Math.round(cw * scale));
  const th = Math.max(4, Math.round(ch * scale));

  const { data: resized, info } = await sharp(crop, { raw: { width: cw, height: ch, channels: 4 } })
    .resize(tw, th, { kernel: 'nearest' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Compute alpha-weighted horizontal centroid across bottom/middle torso so anchor stays rock-solid
  let sumX = 0, sumW = 0;
  for (let y = Math.floor(th * 0.25); y < th; y++) {
    for (let x = 0; x < tw; x++) {
      const a = resized[(y * tw + x) * 4 + 3];
      if (a > 128) { sumX += x; sumW++; }
    }
  }
  const ax = sumW > 0 ? Math.round((sumX / sumW) * 10) / 10 : tw * bodyAnchorFrac;

  return { data: new Uint8Array(resized), w: info.width, h: info.height, ax, ay: info.height };
}

// Create a circular 96x96 dark-velvet gothic portrait from the upper portion of a boss frame
async function makePortrait(frame, cxFrac, cyFrac, sizeFrac) {
  const side = Math.max(24, Math.round(Math.min(frame.w, frame.h) * sizeFrac));
  const x0 = Math.max(0, Math.min(frame.w - side, Math.round(frame.w * cxFrac - side / 2)));
  const y0 = Math.max(0, Math.min(frame.h - side, Math.round(frame.h * cyFrac - side / 2)));
  const crop = Buffer.alloc(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const si = ((y0 + y) * frame.w + (x0 + x)) * 4;
      const di = (y * side + x) * 4;
      const a = frame.data[si + 3];
      if (a > 40) {
        crop[di] = frame.data[si];
        crop[di + 1] = frame.data[si + 1];
        crop[di + 2] = frame.data[si + 2];
        crop[di + 3] = a;
      } else {
        // Dark indigo gothic velvet backing
        crop[di] = 18; crop[di + 1] = 13; crop[di + 2] = 30; crop[di + 3] = 255;
      }
    }
  }
  const { data, info } = await sharp(crop, { raw: { width: side, height: side, channels: 4 } })
    .resize(96, 96, { kernel: 'nearest' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), w: info.width, h: info.height, ax: 48, ay: 48 };
}

// Synthesize smooth 30-FPS intermediate pixel-art animation frame (gentle cloak/wing/body wave + optional glow shift)
// Avoids "static picture motion" by creating genuinely distinct mapped sprite frames per animation step.
function makeWaveTween(frame, ampPx, phase, yStartFrac = 0.0, yEndFrac = 1.0, dyOffset = 0, bright = 1.0) {
  const { w, h, data } = frame;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const yf = y / Math.max(1, h - 1);
    const mask = yf >= yStartFrac && yf <= yEndFrac
      ? Math.sin(((yf - yStartFrac) / Math.max(0.01, yEndFrac - yStartFrac)) * Math.PI)
      : 0;
    const shiftX = Math.round(Math.sin(phase + yf * 5.2) * ampPx * mask);
    const srcY = Math.max(0, Math.min(h - 1, Math.round(y - dyOffset * (1 - yf * 0.35))));
    for (let x = 0; x < w; x++) {
      const srcX = x - shiftX;
      if (srcX < 0 || srcX >= w) continue;
      const si = (srcY * w + srcX) * 4;
      const di = (y * w + x) * 4;
      const a = data[si + 3];
      if (a === 0) continue;
      out[di] = Math.min(255, Math.round(data[si] * bright));
      out[di + 1] = Math.min(255, Math.round(data[si + 1] * bright));
      out[di + 2] = Math.min(255, Math.round(data[si + 2] * bright));
      out[di + 3] = a;
    }
  }
  return { data: out, w, h, ax: frame.ax, ay: frame.ay };
}

// Create animated multi-frame pixel-art Relic crystals & Spell bolt orbs!
function makeAnimatedRelicFrames(baseR, baseG, baseB, coreR, coreG, coreB, count = 6) {
  const frames = [];
  const w = 36, h = 42;
  for (let f = 0; f < count; f++) {
    const t = (f / count) * Math.PI * 2;
    const out = new Uint8Array(w * h * 4);
    const cx = w / 2, cy = h / 2 + Math.sin(t) * 2.5;
    const rx = 8 + Math.cos(t * 2) * 1.4;
    const ry = 13;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        const d = Math.abs(dx) + Math.abs(dy);
        const i = (y * w + x) * 4;
        if (d <= 0.45) {
          out[i] = coreR; out[i + 1] = coreG; out[i + 2] = coreB; out[i + 3] = 255;
        } else if (d <= 0.92) {
          const shade = dx < 0 && dy < 0 ? 1.15 : (dx > 0.25 ? 0.6 : 0.92);
          out[i] = Math.min(255, Math.round(baseR * shade));
          out[i + 1] = Math.min(255, Math.round(baseG * shade));
          out[i + 2] = Math.min(255, Math.round(baseB * shade));
          out[i + 3] = 255;
        } else if (d <= 1.08) {
          // Gold filigree rim
          out[i] = 236; out[i + 1] = 198; out[i + 2] = 112; out[i + 3] = 255;
        } else if (d <= 1.25) {
          out[i] = 24; out[i + 1] = 14; out[i + 2] = 32; out[i + 3] = 230;
        }
        // Orbiting pixel sparkles
        for (let s = 0; s < 3; s++) {
          const sa = t + (s * Math.PI * 2) / 3;
          const sx = Math.round(cx + Math.cos(sa) * 14);
          const sy = Math.round(cy + Math.sin(sa) * 10);
          if (Math.abs(x - sx) <= 1 && Math.abs(y - sy) <= 1 && out[i + 3] === 0) {
            out[i] = coreR; out[i + 1] = coreG; out[i + 2] = coreB; out[i + 3] = Math.abs(x - sx) + Math.abs(y - sy) === 0 ? 255 : 150;
          }
        }
      }
    }
    frames.push({ data: out, w, h, ax: w / 2, ay: h / 2 });
  }
  return frames;
}

function makeAnimatedBoltFrames(r, g, b, count = 6) {
  const frames = [];
  const w = 96, h = 44;
  for (let f = 0; f < count; f++) {
    const t = (f / count) * Math.PI * 2;
    const out = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ny = (y - h / 2 + Math.sin(t + x * 0.16) * 2.5) / 14;
        const headDist = Math.hypot((x - 74) / 16, ny);
        const tailEnv = x < 74 && x > 4 ? ((x - 4) / 70) : 0;
        const tailY = Math.abs(y - h / 2 + Math.sin(t * 2 + x * 0.2) * (1 - tailEnv) * 4);
        const i = (y * w + x) * 4;
        if (headDist < 0.48) {
          out[i] = 255; out[i + 1] = 248; out[i + 2] = 255; out[i + 3] = 255;
        } else if (headDist < 1.0) {
          const k = 1 - (headDist - 0.48) / 0.52;
          out[i] = Math.round(r + (255 - r) * k * 0.4);
          out[i + 1] = Math.round(g + (255 - g) * k * 0.4);
          out[i + 2] = Math.round(b + (255 - b) * k * 0.4);
          out[i + 3] = Math.round(k * 235);
        } else if (tailEnv > 0 && tailY < tailEnv * 11) {
          const k = tailEnv * (1 - tailY / (tailEnv * 11));
          out[i] = Math.round(r * (0.8 + k * 0.4));
          out[i + 1] = Math.round(g * (0.8 + k * 0.4));
          out[i + 2] = Math.round(b * (0.8 + k * 0.4));
          out[i + 3] = Math.round(k * 215);
        }
      }
    }
    frames.push({ data: out, w, h, ax: 48, ay: 22 });
  }
  return frames;
}

// 8-frame flapping spectral blue pixel-art wings for Double Jump (Shadow Wings relic!)
function makeSpectralWingsFrames(count = 8) {
  const frames = [];
  const w = 156, h = 122;
  for (let f = 0; f < count; f++) {
    // Wing flap cycle: 0=raised high, 2=wide spread, 4=swept down strong, 6=rebound lift
    const ph = (f / count) * Math.PI * 2;
    const flapAngle = -0.34 + Math.sin(ph) * 0.56;
    const spread = 0.88 + Math.cos(ph) * 0.14;
    const featherWave = Math.sin(ph - 0.8) * 4.5;
    const out = new Uint8Array(w * h * 4);
    const cx = w / 2, cy = h * 0.60;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const sx = Math.abs(x - cx);
        if (sx < 6) continue;
        const dx = (sx - 6) / (68 * spread);
        if (dx < 0 || dx > 1.05) continue;

        const archY = Math.sin(Math.min(1, dx) * Math.PI * 0.78) * (-22) + dx * (flapAngle * 46) + (dx * dx) * featherWave;
        const topEdge = cy + archY - (1 - dx * 0.55) * 15;
        const plume = Math.abs(Math.sin(dx * Math.PI * 4.5));
        const bottomEdge = cy + archY + (1 - dx * 0.72) * 32 + plume * (1 - dx * 0.35) * 13;

        if (y < topEdge || y > bottomEdge) continue;

        const v = (y - topEdge) / Math.max(1, bottomEdge - topEdge);
        const edgeTop = y - topEdge < 2.2;
        const edgeBot = bottomEdge - y < 2.4;
        const featherSeam = dx > 0.25 && v > 0.45 && Math.abs(Math.sin(dx * Math.PI * 4.5)) < 0.14;
        const i = (y * w + x) * 4;

        if (edgeTop || (edgeBot && dx > 0.12)) {
          if (edgeTop) {
            out[i] = 175; out[i + 1] = 236; out[i + 2] = 255; out[i + 3] = 242;
          } else {
            out[i] = 36; out[i + 1] = 112; out[i + 2] = 245; out[i + 3] = 218;
          }
        } else if (featherSeam) {
          out[i] = 24; out[i + 1] = 68; out[i + 2] = 176; out[i + 3] = 178;
        } else if (v < 0.30 && dx < 0.65) {
          out[i] = 212; out[i + 1] = 246; out[i + 2] = 255; out[i + 3] = 238;
        } else if (v < 0.68) {
          const glow = 1 - dx * 0.35;
          out[i] = Math.round(52 + glow * 48);
          out[i + 1] = Math.round(170 + glow * 58);
          out[i + 2] = 255;
          out[i + 3] = Math.round(182 + glow * 44);
        } else {
          out[i] = 38; out[i + 1] = 122; out[i + 2] = 245; out[i + 3] = Math.round(120 + (1 - v) * 90);
        }

        if (!edgeTop && !edgeBot && v > 0.2 && v < 0.72 && ((x + y * 3 + f * 7) % 53 === 0)) {
          out[i] = 235; out[i + 1] = 252; out[i + 2] = 255; out[i + 3] = 255;
        }
      }
    }
    frames.push({ data: out, w, h, ax: w / 2, ay: Math.round(h * 0.56) });
  }
  return frames;
}

// 6-frame swirling flame charge aura for Charge Fireball ability
function makeFireChargeFrames(count = 6) {
  const frames = [];
  const w = 72, h = 72;
  for (let f = 0; f < count; f++) {
    const t = (f / count) * Math.PI * 2;
    const out = new Uint8Array(w * h * 4);
    const cx = w / 2, cy = h / 2;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x - cx, dy = y - cy;
        const r = Math.hypot(dx, dy);
        const a = Math.atan2(dy, dx);
        const swirl = Math.sin(a * 4 - t * 2 + r * 0.22) * 3.5;
        const i = (y * w + x) * 4;
        if (r < 8 + Math.sin(t) * 1.5) {
          out[i] = 255; out[i + 1] = 250; out[i + 2] = 200; out[i + 3] = 245;
        } else if (r < 14 + Math.cos(t * 2) * 1.8) {
          out[i] = 255; out[i + 1] = 178; out[i + 2] = 48; out[i + 3] = 215;
        } else if (Math.abs(r - (24 + swirl)) < 3.6) {
          const k = 1 - Math.abs(r - (24 + swirl)) / 3.6;
          out[i] = 255;
          out[i + 1] = Math.round(70 + k * 150);
          out[i + 2] = Math.round(18 + k * 50);
          out[i + 3] = Math.round(k * 220);
        }
      }
    }
    for (let s = 0; s < 5; s++) {
      const sa = t + s * (Math.PI * 2 / 5);
      const sr = 22 + Math.sin(t * 2 + s) * 7;
      const sx = Math.round(cx + Math.cos(sa) * sr);
      const sy = Math.round(cy + Math.sin(sa) * sr);
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const px = sx + ox, py = sy + oy;
          if (px < 0 || px >= w || py < 0 || py >= h) continue;
          const i = (py * w + px) * 4;
          out[i] = 255; out[i + 1] = ox === 0 && oy === 0 ? 250 : 140; out[i + 2] = ox === 0 && oy === 0 ? 180 : 30;
          out[i + 3] = ox === 0 && oy === 0 ? 255 : 170;
        }
      }
    }
    frames.push({ data: out, w, h, ax: w / 2, ay: h / 2 });
  }
  return frames;
}

// 6-frame blazing pixel-art Fireball & Hellfire Meteor projectiles
function makeFireballFrames(w, h, coreR, coreG, coreB, midR, midG, midB, tipR, tipG, tipB, count = 6) {
  const frames = [];
  for (let f = 0; f < count; f++) {
    const t = (f / count) * Math.PI * 2;
    const out = new Uint8Array(w * h * 4);
    const headX = w * 0.72;
    const headR = h * 0.38;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const wave = Math.sin(t * 2 + x * 0.14) * (h * 0.05) * Math.max(0, 1 - x / w);
        const dy = y - (h / 2 + wave);
        const distHead = Math.hypot((x - headX) / (headR * 1.12), dy / headR);
        const tailFrac = x < headX && x > 2 ? Math.pow((x - 2) / (headX - 2), 0.78) : 0;
        const flicker = Math.sin(x * 0.28 - t * 3 + Math.abs(dy) * 0.22) * 0.22 + 0.86;
        const tailW = tailFrac * headR * 1.02 * flicker;
        const norm = tailW > 0 ? Math.abs(dy) / tailW : 99;
        const i = (y * w + x) * 4;

        if (distHead < 0.44) {
          out[i] = coreR; out[i + 1] = coreG; out[i + 2] = coreB; out[i + 3] = 255;
        } else if (distHead < 0.78) {
          out[i] = midR; out[i + 1] = midG; out[i + 2] = midB; out[i + 3] = 250;
        } else if (distHead < 1.06) {
          const edge = (1.06 - distHead) / 0.28;
          out[i] = tipR; out[i + 1] = tipG; out[i + 2] = tipB; out[i + 3] = Math.round(edge * 235);
        } else if (tailFrac > 0 && norm < 1.0) {
          if (norm < 0.38 && tailFrac > 0.44) {
            out[i] = coreR; out[i + 1] = coreG; out[i + 2] = coreB; out[i + 3] = Math.round(Math.min(1, tailFrac * 1.15) * 245);
          } else if (norm < 0.72) {
            out[i] = midR; out[i + 1] = midG; out[i + 2] = midB; out[i + 3] = Math.round(tailFrac * (1 - norm * 0.55) * 240);
          } else {
            out[i] = tipR; out[i + 1] = tipG; out[i + 2] = tipB; out[i + 3] = Math.round(tailFrac * (1 - norm * 0.6) * 220);
          }
        }
      }
    }
    frames.push({ data: out, w, h, ax: w / 2, ay: h / 2 });
  }
  return frames;
}

// Pack all frames onto a shelf-packed RGBA atlas
function packAtlas(groups, pad = 3) {
  const items = [];
  for (const [group, frames] of Object.entries(groups)) {
    frames.forEach((f, idx) => items.push({ group, idx, f }));
  }
  // Sort tallest first for tight packing
  items.sort((a, b) => b.f.h - a.f.h);
  const atlasW = 1920;
  let cx = pad, cy = pad, rowH = 0;
  const meta = {};
  for (const k of Object.keys(groups)) meta[k] = new Array(groups[k].length);

  for (const it of items) {
    if (cx + it.f.w + pad > atlasW) {
      cx = pad;
      cy += rowH + pad;
      rowH = 0;
    }
    it.px = cx; it.py = cy;
    meta[it.group][it.idx] = { x: cx, y: cy, w: it.f.w, h: it.f.h, ax: it.f.ax, ay: it.f.ay };
    cx += it.f.w + pad;
    if (it.f.h > rowH) rowH = it.f.h;
  }
  const atlasH = cy + rowH + pad;
  const buf = new Uint8Array(atlasW * atlasH * 4);
  for (const it of items) {
    for (let y = 0; y < it.f.h; y++) {
      for (let x = 0; x < it.f.w; x++) {
        const si = (y * it.f.w + x) * 4;
        const di = ((it.py + y) * atlasW + (it.px + x)) * 4;
        buf[di] = it.f.data[si];
        buf[di + 1] = it.f.data[si + 1];
        buf[di + 2] = it.f.data[si + 2];
        buf[di + 3] = it.f.data[si + 3];
      }
    }
  }
  return { buf, w: atlasW, h: atlasH, meta };
}

async function main() {
  await buildBackgrounds();

  // 2. Process new enemies sheet
  const enImg = await loadRGBA(path.join(SRC_IMAGES, 'enemies_new_sheet_1798665397800.jpg'));
  chromaKeyGreen(enImg, true);

  const gargBoxes = findSpritesInBand(enImg, 0, 178, 1200, 14);
  const cultBoxes = findSpritesInBand(enImg, 180, 384, 900, 14);
  const houndBoxes = findSpritesInBand(enImg, 388, 560, 800, 14);
  const execBoxes = findSpritesInBand(enImg, 558, 768, 1200, 14);
  console.log('Detected new enemies:', {
    gargoyle: gargBoxes.length,
    cultist: cultBoxes.length,
    hellhound: houndBoxes.length,
    executioner: execBoxes.length,
  });

  // Extract normalized frames (all facing RIGHT +1!)
  const gargoyle = await Promise.all(gargBoxes.map(b => extractFrame(enImg, b, 92, false)));
  // Trim stray cultist skull-tip speck from bottom-right corner of gargoyle[2]
  if (gargoyle[2]) {
    const g2 = gargoyle[2];
    for (let y = Math.floor(g2.h * 0.72); y < g2.h; y++) {
      for (let x = Math.floor(g2.w * 0.78); x < g2.w; x++) {
        g2.data[(y * g2.w + x) * 4 + 3] = 0;
      }
    }
  }
  const cultist = await Promise.all(cultBoxes.map(b => extractFrame(enImg, b, 96, false)));
  // Clear stray 1-px gargoyle shadow speck above hood on cultist[0..1]
  for (let ci = 0; ci < 2; ci++) {
    const cf = cultist[ci];
    if (!cf) continue;
    for (let y = 0; y < Math.floor(cf.h * 0.14); y++) {
      for (let x = 0; x < cf.w; x++) {
        cf.data[(y * cf.w + x) * 4 + 3] = 0;
      }
    }
  }
  const hellhound = await Promise.all(houndBoxes.map(b => extractFrame(enImg, b, 68, false)));
  // Executioner frames 0,1,2,4 already face RIGHT; only frame 3 faces LEFT -> flip frame 3 only!
  const executioner = await Promise.all(execBoxes.map((b, i) => extractFrame(enImg, b, 114, i === 3)));

  // 3. Process Archon Vexis (Library Boss)
  const vexImg = await loadRGBA(path.join(SRC_IMAGES, 'boss_library_sheet_1798665399687.jpg'));
  chromaKeyGreen(vexImg, true);
  // Use column-gap splitting on boss sheets so floating orbs never bridge two separate poses
  const vexBoxes = findSpritesByColGap(vexImg, 0, vexImg.h, 8);
  console.log('Detected Archon Vexis poses:', vexBoxes.length, vexBoxes.map(b => `${b.x0}-${b.x1}`));
  const boss_vexis = await Promise.all(vexBoxes.map(b => extractFrame(vexImg, b, 184, false)));

  // 4. Process Kronos Ironheart (Clock Tower Boss — white background, 2 rows!)
  const kroImg = await loadRGBA(path.join(SRC_IMAGES, 'boss_clock_sheet_1798665399069.jpg'));
  removeWhiteBg(kroImg);
  const kroTop = findSpritesByColGap(kroImg, 0, 392, 6);
  const kroBot = findSpritesByColGap(kroImg, 392, kroImg.h, 6);
  console.log('Detected Kronos Ironheart poses:', { top: kroTop.length, bot: kroBot.length });
  // Keep 6 distinct poses: top[0..3] + bot[0] (combat scythe stance) + bot[2] (mega crimson-gold cleave)
  const kroSelected = [
    ...kroTop.slice(0, 4),
    ...(kroBot[0] ? [kroBot[0]] : []),
    ...(kroBot[2] ? [kroBot[2]] : []),
  ];
  const boss_kronos = await Promise.all(kroSelected.map(b => extractFrame(kroImg, b, 190, false)));

  // 5. Extract portraits for ALL 3 bosses!
  // Malakor portrait from existing atlas.png using existing atlas_meta.json
  const origMeta = JSON.parse(fs.readFileSync(path.join(OUT_ASSETS, 'atlas_meta.json'), 'utf8'));
  const origAtlas = await loadRGBA(path.join(OUT_ASSETS, 'atlas.png'));
  const mBox = origMeta.boss[0];
  const mFrame = await extractFrame(origAtlas, { x0: mBox.x, y0: mBox.y, x1: mBox.x + mBox.w, y1: mBox.y + mBox.h }, 184, false);
  const portrait_malakor = [await makePortrait(mFrame, 0.50, 0.21, 0.42)];
  const portrait_vexis = [await makePortrait(boss_vexis[0], 0.48, 0.30, 0.40)];
  const portrait_kronos = [await makePortrait(boss_kronos[3], 0.50, 0.22, 0.46)];

  // 6. Add gentle cape/robe breathing & hover sub-frames for smooth 30-FPS sprite mapping on key bosses
  // (keeps original poses crisp AND eliminates static freeze frames during idle/hover!)
  const vexis_hover = [
    boss_vexis[0],
    makeWaveTween(boss_vexis[0], 2.0, 0.8, 0.35, 1.0, -2, 1.04),
    makeWaveTween(boss_vexis[0], 2.8, 1.8, 0.35, 1.0, -4, 1.08),
    makeWaveTween(boss_vexis[0], 2.0, 2.9, 0.35, 1.0, -2, 1.04),
  ];
  const kronos_idle = [
    boss_kronos[0],
    makeWaveTween(boss_kronos[0], 1.8, 0.9, 0.28, 1.0, 0, 1.03),
    makeWaveTween(boss_kronos[0], 2.4, 2.1, 0.28, 1.0, -1, 1.06),
    makeWaveTween(boss_kronos[0], 1.8, 3.2, 0.28, 1.0, 0, 1.03),
  ];
  const malakor_idle = [
    mFrame,
    makeWaveTween(mFrame, 2.0, 0.9, 0.26, 1.0, -1, 1.03),
    makeWaveTween(mFrame, 2.8, 2.0, 0.26, 1.0, -2, 1.06),
    makeWaveTween(mFrame, 2.0, 3.1, 0.26, 1.0, -1, 1.03),
  ];

  // 7. Animated pixel-art relics & multi-frame spell projectiles (no rotating squares!)
  const relic_violet = makeAnimatedRelicFrames(196, 108, 255, 255, 232, 255, 6);
  const relic_crimson = makeAnimatedRelicFrames(238, 48, 86, 255, 212, 224, 6);
  const relic_sapphire = makeAnimatedRelicFrames(62, 148, 255, 210, 240, 255, 6);
  const relic_gold = makeAnimatedRelicFrames(242, 192, 74, 255, 250, 200, 6);
  const relic_ember = makeAnimatedRelicFrames(255, 118, 32, 255, 248, 190, 6);
  const bolt_violet = makeAnimatedBoltFrames(176, 86, 255, 6);
  const bolt_emerald = makeAnimatedBoltFrames(46, 236, 152, 6);
  const bolt_amber = makeAnimatedBoltFrames(255, 178, 52, 6);
  const fire_charge = makeFireChargeFrames(6);
  const fireball = makeFireballFrames(116, 56, 255, 252, 210, 255, 148, 28, 224, 42, 18, 6);
  const hellfire = makeFireballFrames(152, 76, 255, 255, 235, 255, 108, 42, 186, 18, 118, 6);

  // 8. NEW Hero Actions Sheet: Rising Upward Flame Slash (Ryuenjin style), Two-Handed Parry Guard, Steady Crouch!
  const heroActImg = await loadRGBA(path.join(SRC_IMAGES, 'hero_new_actions_sheet_1798667436440.jpg'));
  chromaKeyGreen(heroActImg, true);
  const upBoxes = findSpritesByColGap(heroActImg, 0, 290, 14);
  const parryBoxes = findSpritesByColGap(heroActImg, 295, 535, 14);
  const crouchBoxes = findSpritesByColGap(heroActImg, 538, heroActImg.h, 14);
  console.log('Detected new hero action poses:', {
    uppercut: upBoxes.length,
    parry: parryBoxes.length,
    crouch: crouchBoxes.length,
  });
  // Compute ONE uniform scale from parry row height (~82px character standing height matching existing idle[0]!)
  const parryBodyH = parryBoxes[0] ? (parryBoxes[0].y1 - parryBoxes[0].y0) : 210;
  // In parry pose, raised sword adds ~28% height above head, so total height ≈ 106px -> body = ~82px!
  const heroUniformScale = 104 / parryBodyH;
  const hero_uppercut = await Promise.all(upBoxes.map(b => extractFixedScaleFrame(heroActImg, b, heroUniformScale, 'feet')));
  const hero_parry = await Promise.all(parryBoxes.map(b => extractFixedScaleFrame(heroActImg, b, heroUniformScale, 'feet')));
  const hero_crouch = await Promise.all(crouchBoxes.map(b => extractFixedScaleFrame(heroActImg, b, heroUniformScale, 'feet')));
  // Normalize crouch ax/ay across all 3 frames so holding Down NEVER shifts a single pixel!
  // Clean any tiny enclosed green pocket between hero arm/hilt on crouch & parry & uppercut
  const scrubSmallGreen = (frames) => {
    for (const f of frames) {
      for (let i = 0; i < f.w * f.h; i++) {
        const p = i * 4;
        const r = f.data[p], g = f.data[p + 1], b = f.data[p + 2];
        if (f.data[p + 3] > 0 && g > 135 && g - r > 45 && g - b > 45) f.data[p + 3] = 0;
      }
    }
  };
  scrubSmallGreen(hero_uppercut);
  scrubSmallGreen(hero_parry);
  scrubSmallGreen(hero_crouch);
  if (hero_crouch.length >= 2) {
    const baseAx = hero_crouch[0].ax;
    const baseAy = hero_crouch[0].ay;
    for (const f of hero_crouch) { f.ax = baseAx; f.ay = baseAy; }
  }
  if (hero_parry.length >= 2) {
    const baseAx = hero_parry[0].ax;
    const baseAy = hero_parry[0].ay;
    for (const f of hero_parry) { f.ax = baseAx; f.ay = baseAy; }
  }

  // 9. NEW Spectral Semi-Transparent Blue Gothic BAT WINGS (exact 3x2 grid -> ALL 6 symmetrical pairs!)
  const bwImg = await loadRGBA(path.join(SRC_IMAGES, 'spectral_batwings_sheet_1798667435503.jpg'));
  removeBlackBgTranslucent(bwImg, 186);
  const tightTrimCell = (img, x0, y0, x1, y1) => {
    let minX = x1, maxX = x0, minY = y1, maxY = y0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        if (img.data[(y * img.w + x) * 4 + 3] >= 24) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    return { x0: minX, y0: minY, x1: maxX + 1, y1: maxY + 1 };
  };
  const colSplit = [0, 456, 916, bwImg.w];
  const rowSplit = [0, 384, bwImg.h];
  const bwCells = [];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 3; c++) {
      bwCells.push(tightTrimCell(bwImg, colSplit[c], rowSplit[r], colSplit[c + 1], rowSplit[r + 1]));
    }
  }
  console.log('Extracted exact 6 spectral batwing cells:', bwCells.length);
  // Smooth continuous wingbeat cycle: raised high -> wide spread -> arched sweep -> deep curve -> low tuck -> lift
  const bwOrdered = [bwCells[1], bwCells[2], bwCells[3], bwCells[0], bwCells[4], bwCells[5]];
  const blue_wings = await Promise.all(bwOrdered.map(b => extractFixedScaleFrame(bwImg, b, 0.36, 'center')));

  const groups = {
    gargoyle,
    cultist,
    hellhound,
    executioner,
    boss_vexis,
    boss_kronos,
    vexis_hover,
    kronos_idle,
    malakor_idle,
    portrait_malakor,
    portrait_vexis,
    portrait_kronos,
    relic_violet,
    relic_crimson,
    relic_sapphire,
    relic_gold,
    relic_ember,
    bolt_violet,
    bolt_emerald,
    bolt_amber,
    blue_wings,
    fire_charge,
    fireball,
    hellfire,
    hero_uppercut,
    hero_parry,
    hero_crouch,
  };

  const packed = packAtlas(groups, 3);
  await sharp(packed.buf, { raw: { width: packed.w, height: packed.h, channels: 4 } })
    .webp({ quality: 90, alphaQuality: 96 })
    .toFile(path.join(OUT_ASSETS, 'atlas_ext.webp'));

  // Also save PNG fallback & visual QA check copy
  await sharp(packed.buf, { raw: { width: packed.w, height: packed.h, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toFile(path.join(OUT_ASSETS, 'atlas_ext.png'));

  // Save metadata
  fs.writeFileSync(path.join(OUT_ASSETS, 'atlas_ext_meta.json'), JSON.stringify(packed.meta));
  console.log(`Packed atlas_ext.webp (${packed.w}x${packed.h}) with ${Object.keys(packed.meta).length} groups.`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
