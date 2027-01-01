import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const APPLY = process.argv.includes('--apply');
const SRC_PNG = 'public/assets/aistudio/pixel_guts_5a81e0f6.png';
const QA_DIR = '_tmp_qa';
fs.mkdirSync(QA_DIR, { recursive: true });

// ────────────────────────── CANVAS / PIXEL HELPERS ──────────────────────────

function makeBuf(w, h) {
  return { w, h, data: new Uint8Array(w * h * 4) };
}

function cloneBuf(b) {
  return { w: b.w, h: b.h, data: new Uint8Array(b.data) };
}

function setPx(b, x, y, r, g, bl, a = 255) {
  x = x | 0; y = y | 0;
  if (x < 0 || x >= b.w || y < 0 || y >= b.h) return;
  const i = (y * b.w + x) * 4;
  if (a >= 255) {
    b.data[i] = r; b.data[i + 1] = g; b.data[i + 2] = bl; b.data[i + 3] = 255;
  } else if (a > 0) {
    const sa = a / 255;
    const da = b.data[i + 3] / 255;
    const outA = sa + da * (1 - sa);
    if (outA <= 0) return;
    b.data[i]     = Math.round((r * sa + b.data[i] * da * (1 - sa)) / outA);
    b.data[i + 1] = Math.round((g * sa + b.data[i + 1] * da * (1 - sa)) / outA);
    b.data[i + 2] = Math.round((bl * sa + b.data[i + 2] * da * (1 - sa)) / outA);
    b.data[i + 3] = Math.round(outA * 255);
  }
}

function blendBuf(dst, src, dx, dy, alphaMul = 1) {
  const ox = Math.round(dx), oy = Math.round(dy);
  for (let y = 0; y < src.h; y++) {
    const ty = y + oy;
    if (ty < 0 || ty >= dst.h) continue;
    for (let x = 0; x < src.w; x++) {
      const tx = x + ox;
      if (tx < 0 || tx >= dst.w) continue;
      const si = (y * src.w + x) * 4;
      const a = Math.round(src.data[si + 3] * alphaMul);
      if (a <= 2) continue;
      setPx(dst, tx, ty, src.data[si], src.data[si + 1], src.data[si + 2], a);
    }
  }
}

function blendTintedBuf(dst, src, dx, dy, tintRgb, alphaMul = 0.5) {
  const ox = Math.round(dx), oy = Math.round(dy);
  for (let y = 0; y < src.h; y++) {
    const ty = y + oy;
    if (ty < 0 || ty >= dst.h) continue;
    for (let x = 0; x < src.w; x++) {
      const tx = x + ox;
      if (tx < 0 || tx >= dst.w) continue;
      const si = (y * src.w + x) * 4;
      if (src.data[si + 3] <= 20) continue;
      const lum = (src.data[si] * 0.3 + src.data[si + 1] * 0.59 + src.data[si + 2] * 0.11) / 255;
      const r = Math.round(tintRgb[0] * (0.45 + lum * 0.55));
      const g = Math.round(tintRgb[1] * (0.45 + lum * 0.55));
      const b = Math.round(tintRgb[2] * (0.45 + lum * 0.55));
      setPx(dst, tx, ty, r, g, b, Math.round(src.data[si + 3] * alphaMul));
    }
  }
}

function drawRotated(dst, src, px, py, dx, dy, angleRad, sx = 1, sy = 1, alphaMul = 1) {
  const c = Math.cos(angleRad), s = Math.sin(angleRad);
  const ic = Math.cos(-angleRad), is = Math.sin(-angleRad);
  const corners = [
    [-px * sx, -py * sy],
    [(src.w - px) * sx, -py * sy],
    [-px * sx, (src.h - py) * sy],
    [(src.w - px) * sx, (src.h - py) * sy],
  ];
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const [cx, cy] of corners) {
    const rx = cx * c - cy * s + dx;
    const ry = cx * s + cy * c + dy;
    if (rx < minX) minX = rx; if (rx > maxX) maxX = rx;
    if (ry < minY) minY = ry; if (ry > maxY) maxY = ry;
  }
  const x0 = Math.max(0, Math.floor(minX) - 1);
  const y0 = Math.max(0, Math.floor(minY) - 1);
  const x1 = Math.min(dst.w - 1, Math.ceil(maxX) + 1);
  const y1 = Math.min(dst.h - 1, Math.ceil(maxY) + 1);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const lx = tx + 0.5 - dx;
      const ly = ty + 0.5 - dy;
      const ux = (lx * ic - ly * is) / sx + px;
      const uy = (lx * is + ly * ic) / sy + py;
      const ix = Math.floor(ux), iy = Math.floor(uy);
      if (ix < 0 || ix >= src.w || iy < 0 || iy >= src.h) continue;
      const si = (iy * src.w + ix) * 4;
      const a = Math.round(src.data[si + 3] * alphaMul);
      if (a <= 2) continue;
      setPx(dst, tx, ty, src.data[si], src.data[si + 1], src.data[si + 2], a);
    }
  }
}

function cropPart(src, x0, y0, x1, y1, pred = null) {
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const out = makeBuf(w, h);
  for (let y = y0; y <= y1; y++) {
    if (y < 0 || y >= src.h) continue;
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || x >= src.w) continue;
      if (pred && !pred(x, y)) continue;
      const si = (y * src.w + x) * 4;
      if (src.data[si + 3] <= 10) continue;
      const di = ((y - y0) * w + (x - x0)) * 4;
      out.data[di] = src.data[si];
      out.data[di + 1] = src.data[si + 1];
      out.data[di + 2] = src.data[si + 2];
      out.data[di + 3] = src.data[si + 3];
    }
  }
  return out;
}

function tightTrim(b, pad = 0) {
  let minX = b.w, minY = b.h, maxX = -1, maxY = -1;
  for (let y = 0; y < b.h; y++) {
    for (let x = 0; x < b.w; x++) {
      if (b.data[(y * b.w + x) * 4 + 3] > 8) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) return { buf: makeBuf(1, 1), offX: 0, offY: 0 };
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(b.w - 1, maxX + pad);
  maxY = Math.min(b.h - 1, maxY + pad);
  return { buf: cropPart(b, minX, minY, maxX, maxY), offX: minX, offY: minY };
}

function addOutline(b, r = 16, g = 14, bl = 24) {
  const copy = new Uint8Array(b.data);
  const isOp = (x, y) => x >= 0 && x < b.w && y >= 0 && y < b.h && copy[(y * b.w + x) * 4 + 3] > 180;
  for (let y = 0; y < b.h; y++) {
    for (let x = 0; x < b.w; x++) {
      const i = (y * b.w + x) * 4;
      if (copy[i + 3] > 180) continue;
      if (isOp(x - 1, y) || isOp(x + 1, y) || isOp(x, y - 1) || isOp(x, y + 1)) {
        b.data[i] = r; b.data[i + 1] = g; b.data[i + 2] = bl; b.data[i + 3] = 255;
      }
    }
  }
}

// ────────────────────────── LOAD & CLEAN SOURCE PNG ──────────────────────────

async function loadCleanMaster() {
  const { data, info } = await sharp(SRC_PNG).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;

  const isBgLike = (x, y) => {
    const i = (y * W + x) * 4;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
    return r > 205 && g > 205 && b > 205 && (maxC - minC) < 28;
  };
  const isShadowLike = (x, y) => {
    if (y < 1180) return false;
    const i = (y * W + x) * 4;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const lum = (r + g + b) / 3;
    return lum > 125 && b >= r + 5 && b - r < 72 && r > 105;
  };

  const visited = new Uint8Array(W * H);
  const qx = new Int32Array(W * H);
  const qy = new Int32Array(W * H);
  let qh = 0, qt = 0;
  const push = (x, y) => {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const idx = y * W + x;
    if (visited[idx]) return;
    if (isBgLike(x, y) || isShadowLike(x, y)) {
      visited[idx] = 1;
      qx[qt] = x; qy[qt] = y; qt++;
    }
  };
  for (let x = 0; x < W; x++) { push(x, 0); push(x, H - 1); }
  for (let y = 0; y < H; y++) { push(0, y); push(W - 1, y); }
  while (qh < qt) {
    const x = qx[qh], y = qy[qh]; qh++;
    data[(y * W + x) * 4 + 3] = 0;
    push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
  }
  for (let y = 1175; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (isShadowLike(x, y) || isBgLike(x, y)) data[(y * W + x) * 4 + 3] = 0;
    }
  }
  for (let pass = 0; pass < 3; pass++) {
    const toClear = [];
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = (y * W + x) * 4;
        if (data[i + 3] === 0) continue;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const lum = (r + g + b) / 3;
        const nearEmpty = data[((y - 1) * W + x) * 4 + 3] === 0 || data[((y + 1) * W + x) * 4 + 3] === 0 ||
                          data[(y * W + x - 1) * 4 + 3] === 0 || data[(y * W + x + 1) * 4 + 3] === 0;
        if (nearEmpty && lum > 150 && Math.max(r, g, b) - Math.min(r, g, b) < 35) {
          toClear.push(i);
        }
      }
    }
    for (const i of toClear) data[i + 3] = 0;
  }

  let minX = W, minY = H, maxX = 0, maxY = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (data[(y * W + x) * 4 + 3] > 100) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  const cw = maxX - minX + 1, ch = maxY - minY + 1;

  // Flip horizontally so character naturally faces RIGHT (+1) in-game!
  const hiPng = await sharp(data, { raw: { width: W, height: H, channels: 4 } })
    .extract({ left: minX, top: minY, width: cw, height: ch })
    .flop()
    .png()
    .toBuffer();

  const hiRaw = await sharp(hiPng).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const hiUltraRaw = new Uint8Array(hiRaw.data);
  turnGutsHairWhiteHi(hiUltraRaw, hiRaw.info.width, hiRaw.info.height);

  const tgtH = 82;
  const tgtW = Math.round(cw * (tgtH / ch));
  const down = async (buf, iw, ih) => {
    const out = await sharp(buf, { raw: { width: iw, height: ih, channels: 4 } })
      .resize(tgtW, tgtH, { kernel: 'lanczos3' })
      .raw()
      .toBuffer();
    for (let i = 0; i < out.length; i += 4) {
      if (out[i + 3] < 138) {
        out[i] = 0; out[i + 1] = 0; out[i + 2] = 0; out[i + 3] = 0;
      } else {
        out[i + 3] = 255;
      }
    }
    return { w: tgtW, h: tgtH, data: new Uint8Array(out) };
  };

  const masterBase = await down(hiRaw.data, hiRaw.info.width, hiRaw.info.height);
  const masterUltra = await down(hiUltraRaw, hiRaw.info.width, hiRaw.info.height);

  const cleanStray = (b) => {
    const c = new Uint8Array(b.data);
    for (let y = 1; y < b.h - 1; y++) {
      for (let x = 1; x < b.w - 1; x++) {
        const i = (y * b.w + x) * 4;
        if (c[i + 3] === 0) continue;
        let n = 0;
        if (c[((y - 1) * b.w + x) * 4 + 3] > 0) n++;
        if (c[((y + 1) * b.w + x) * 4 + 3] > 0) n++;
        if (c[(y * b.w + x - 1) * 4 + 3] > 0) n++;
        if (c[(y * b.w + x + 1) * 4 + 3] > 0) n++;
        if (n === 0) { b.data[i] = 0; b.data[i + 1] = 0; b.data[i + 2] = 0; b.data[i + 3] = 0; }
      }
    }
  };
  cleanStray(masterBase);
  cleanStray(masterUltra);

  const buildPortrait = async (rawData, iw, ih, isUltra) => {
    const pLeft = Math.round(iw * 0.14);
    const pTop = Math.round(ih * 0.00);
    const pW = Math.round(iw * 0.72);
    const pH = Math.round(ih * 0.62);
    const headBuf = await sharp(rawData, { raw: { width: iw, height: ih, channels: 4 } })
      .extract({ left: pLeft, top: pTop, width: pW, height: pH })
      .resize(84, 84, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: 'lanczos3' })
      .raw()
      .toBuffer();

    const P = makeBuf(96, 96);
    for (let y = 0; y < 96; y++) {
      for (let x = 0; x < 96; x++) {
        const dx = (x - 48) / 48, dy = (y - 44) / 48;
        const d = Math.min(1, Math.hypot(dx, dy));
        if (isUltra) {
          setPx(P, x, y, Math.round(28 - d * 18), Math.round(44 - d * 30), Math.round(68 - d * 46), 255);
        } else {
          setPx(P, x, y, Math.round(32 - d * 20), Math.round(24 - d * 15), Math.round(46 - d * 28), 255);
        }
      }
    }
    for (let y = 0; y < 84; y++) {
      for (let x = 0; x < 84; x++) {
        const si = (y * 84 + x) * 4;
        if (headBuf[si + 3] < 40) continue;
        setPx(P, x + 6, y + 10, headBuf[si], headBuf[si + 1], headBuf[si + 2], headBuf[si + 3]);
      }
    }
    for (let i = 0; i < 96; i++) {
      const br = isUltra ? [140, 212, 255] : [182, 146, 86];
      setPx(P, i, 0, br[0], br[1], br[2], 255);
      setPx(P, i, 95, br[0], br[1], br[2], 255);
      setPx(P, 0, i, br[0], br[1], br[2], 255);
      setPx(P, 95, i, br[0], br[1], br[2], 255);
    }
    return P;
  };

  const portraitBase = await buildPortrait(hiRaw.data, hiRaw.info.width, hiRaw.info.height, false);
  const portraitUltra = await buildPortrait(hiUltraRaw, hiRaw.info.width, hiRaw.info.height, true);

  return { masterBase, masterUltra, portraitBase, portraitUltra };
}

function turnGutsHairWhiteHi(data, W, H) {
  const isNearTransparent = (x, y, rad = 4) => {
    for (let dy = -rad; dy <= rad; dy += 2) {
      const yy = y + dy;
      if (yy < 0 || yy >= H) return true;
      for (let dx = -rad; dx <= rad; dx += 2) {
        const xx = x + dx;
        if (xx < 0 || xx >= W) return true;
        if (data[(yy * W + xx) * 4 + 3] < 40) return true;
      }
    }
    return false;
  };
  const isNearSkinOrEye = (x, y) => {
    const r0 = data[(y * W + x) * 4], g0 = data[(y * W + x) * 4 + 1], b0 = data[(y * W + x) * 4 + 2];
    if (r0 > g0 + 14 && r0 > 110) return true;
    if (b0 > r0 + 26 && b0 > 100) return true;
    return false;
  };
  const isEyebrow = (nx, ny) => {
    if (nx >= 0.42 && nx <= 0.57 && ny >= 0.312 && ny <= 0.375) {
      const expected = 0.320 + (nx - 0.42) * 0.28;
      if (Math.abs(ny - expected) < 0.026) return true;
    }
    if (nx >= 0.58 && nx <= 0.75 && ny >= 0.312 && ny <= 0.375) {
      const expected = 0.360 - (nx - 0.58) * 0.22;
      if (Math.abs(ny - expected) < 0.026) return true;
    }
    return false;
  };

  for (let y = 0; y < Math.round(H * 0.415); y++) {
    const ny = y / H;
    for (let x = Math.round(W * 0.19); x < Math.round(W * 0.92); x++) {
      const nx = x / W;
      const i = (y * W + x) * 4;
      if (data[i + 3] < 40) continue;

      if (nx < 0.305 && ny < 0.29 && (nx + ny * 0.55 < 0.355)) continue;
      if (nx < 0.33 && ny < 0.23 && (nx - 0.06) * 0.72 < (0.28 - ny)) continue;
      // Protect inner ear crease & lower chin/collar below ear, while turning ear-side hair & sideburns white!
      if (nx >= 0.285 && nx <= 0.345 && ny >= 0.32 && ny <= 0.38) continue;
      if (nx < 0.42 && ny > 0.375) continue;
      // Protect viewer-right eye/lash (nx 0.60..0.725) & iron crossguard collar below right temple (ny > 0.372)
      if (nx >= 0.60 && nx <= 0.725 && ny >= 0.335) continue;
      if (nx > 0.725 && ny > 0.372) continue;
      if (isNearSkinOrEye(x, y)) continue;
      if (isEyebrow(nx, ny)) continue;
      if (ny > 0.35 && nx >= 0.39 && nx <= 0.73) continue;

      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (r > 135 && g > 110 && r - b > 22) continue;

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum >= 150) continue;

      const exteriorOutline = lum < 20 && isNearTransparent(x, y, 5);
      if (exteriorOutline) {
        data[i] = 28; data[i + 1] = 38; data[i + 2] = 58;
      } else {
        const t = Math.max(0, Math.min(1, (lum - 10) / 76));
        data[i]     = Math.round(166 + t * 84);
        data[i + 1] = Math.round(186 + t * 66);
        data[i + 2] = Math.round(218 + t * 37);
      }
    }
  }
}

// ────────────────────────── SEGMENT CHARACTER PARTS ──────────────────────────

function segmentParts(master) {
  const isSwordTip = (x, y) => (x <= 21 && y <= 24) && (x + y * 0.55 < 24.5);

  // 1. Picture-faithful back-rest sword tip + iron crossguard collar behind head/cheek
  const swordTipRest = cropPart(master, 0, 5, 24, 25, (x, y) => isSwordTip(x, y) || (x <= 22 && y <= 24 && (x + y * 0.45 < 26)));
  const swordCollarRest = cropPart(master, 46, 31, 59, 44, (x, y) => master.data[(y * master.w + x) * 4] < 165);

  // 2. Picture-faithful bandaged arm + gloved hand gripping the wrapped hilt on his shoulder!
  const armBandagedRest = cropPart(master, 42, 38, 69, 54, (x, y) => {
    if (y <= 39 && x <= 51) return false;
    return true;
  });

  // 3. Free bandaged arm (NO sword hilt attached!) for hand-cast spell animation
  const armBandagedFree = cropPart(master, 42, 42, 54, 53, (x, y) => {
    if (x >= 52 && y >= 43 && y <= 49) return false;
    return true;
  });
  // Round off fingerless fist nicely on armBandagedFree
  setPx(armBandagedFree, 11, 3, 214, 154, 102, 255);
  setPx(armBandagedFree, 12, 4, 214, 154, 102, 255);
  setPx(armBandagedFree, 12, 5, 184, 122, 76, 255);
  setPx(armBandagedFree, 11, 6, 48, 42, 58, 255);
  addOutline(armBandagedFree, 14, 12, 20);

  // 4. Head variants: normal, native angry scream, native hurt wince, and dead closed-eyes!
  const head = cropPart(master, 15, 0, 58, 41, (x, y) => {
    if (isSwordTip(x, y)) return false;
    if (x >= 50 && y >= 31) return false;
    if (x >= 47 && y >= 34 && master.data[(y * master.w + x) * 4] < 165) return false;
    // Only trim dark cloak pixels outside left chin curve (preserve full cheek & jawline skin!)
    if (y >= 36 && x <= 29 && master.data[(y * master.w + x) * 4] < 120) return false;
    if (y >= 40 && x >= 44) return false;
    return true;
  });

  // Patch smooth jawline outline under left cheek so crouching/tilting never reveals collar gaps
  setPx(head, 15, 38, 206, 146, 98, 255);
  setPx(head, 16, 39, 178, 118, 76, 255);
  setPx(head, 17, 39, 24, 18, 28, 255);
  setPx(head, 18, 40, 24, 18, 28, 255);

  // NATIVE HURT FACE: Clean wincing > < squinted eyes & gritted wincing mouth in native warm palette!
  const headHurt = cloneBuf(head);
  for (let y = 29; y <= 34; y++) {
    for (let x = 14; x <= 33; x++) {
      const i = (y * headHurt.w + x) * 4;
      if (headHurt.data[i + 3] < 80) continue;
      const r = headHurt.data[i], g = headHurt.data[i + 1], b = headHurt.data[i + 2];
      const inEyeZone = (y >= 30 && y <= 33) && ((x >= 14 && x <= 20) || (x >= 26 && x <= 32));
      const isBlue = b > r + 14 && b > 70;
      const isSclera = inEyeZone && (r > 135 && g > 125 && b > 130 && Math.abs(r - b) < 42);
      const isDarkEye = inEyeZone && (r + g + b < 165);
      if (isBlue || isSclera || isDarkEye) {
        setPx(headHurt, x, y, 226, 166, 112, 255);
      }
    }
  }
  // Crisp > wince on viewer-left eye (x:15..20, y:30..33)
  setPx(headHurt, 16, 30, 48, 32, 40, 255);
  setPx(headHurt, 17, 30, 48, 32, 40, 255);
  setPx(headHurt, 18, 31, 38, 26, 36, 255);
  setPx(headHurt, 19, 31, 38, 26, 36, 255);
  setPx(headHurt, 17, 32, 48, 32, 40, 255);
  setPx(headHurt, 16, 32, 64, 40, 44, 255);
  // Crisp < wince on viewer-right eye (x:26..32, y:30..33)
  setPx(headHurt, 31, 30, 48, 32, 40, 255);
  setPx(headHurt, 30, 30, 48, 32, 40, 255);
  setPx(headHurt, 28, 31, 38, 26, 36, 255);
  setPx(headHurt, 29, 31, 38, 26, 36, 255);
  setPx(headHurt, 30, 32, 48, 32, 40, 255);
  setPx(headHurt, 31, 32, 64, 40, 44, 255);
  // Tight gritted wince mouth (x:21..25, y:36..37)
  for (let x = 21; x <= 25; x++) {
    setPx(headHurt, x, 36, (x === 21 || x === 25) ? 132 : 228, (x === 21 || x === 25) ? 68 : 216, (x === 21 || x === 25) ? 54 : 204, 255);
    setPx(headHurt, x, 37, 136, 72, 54, 255);
  }

  // NATIVE DEAD FACE: Peaceful closed eye slits over clean skin
  const headDead = cloneBuf(head);
  for (let y = 29; y <= 34; y++) {
    for (let x = 14; x <= 33; x++) {
      const i = (y * headDead.w + x) * 4;
      if (headDead.data[i + 3] < 80) continue;
      const r = headDead.data[i], g = headDead.data[i + 1], b = headDead.data[i + 2];
      const inEyeZone = (y >= 30 && y <= 33) && ((x >= 14 && x <= 20) || (x >= 26 && x <= 32));
      if ((b > r + 14 && b > 70) || (inEyeZone && r > 135 && g > 125 && b > 130 && Math.abs(r - b) < 42) || (inEyeZone && r + g + b < 165)) {
        setPx(headDead, x, y, 226, 166, 112, 255);
      }
    }
  }
  for (let x = 15; x <= 19; x++) setPx(headDead, x, 32, 48, 32, 42, 255);
  for (let x = 27; x <= 31; x++) setPx(headDead, x, 32, 48, 32, 42, 255);

  // NATIVE ANGRY HEAD: Exact style & shading of normal face (NO boxy overlays or double brow bars!)
  const headAngry = cloneBuf(head);
  // Subtle brow-bridge furrow between native eyebrows (no overwriting hair bangs!)
  setPx(headAngry, 21, 29, 34, 24, 34, 255);
  setPx(headAngry, 22, 29, 44, 30, 38, 255);
  setPx(headAngry, 25, 29, 44, 30, 38, 255);
  setPx(headAngry, 26, 29, 34, 24, 34, 255);
  setPx(headAngry, 23, 28, 188, 126, 84, 255);
  setPx(headAngry, 24, 28, 174, 112, 74, 255);
  // Fierce sharp iris highlight in native blue palette
  setPx(headAngry, 17, 31, 64, 180, 252, 255);
  setPx(headAngry, 18, 31, 232, 248, 255, 255);
  setPx(headAngry, 29, 31, 64, 180, 252, 255);
  setPx(headAngry, 30, 31, 232, 248, 255, 255);
  // Softly shaded chibi shouting open mouth centered cleanly (x:21..25, y:35..38) - ZERO harsh black box!
  for (let x = 21; x <= 25; x++) {
    const corner = (x === 21 || x === 25);
    setPx(headAngry, x, 35, corner ? 164 : 112, corner ? 102 : 52, corner ? 68 : 42, 255);
    setPx(headAngry, x, 36, corner ? 128 : 238, corner ? 54 : 226, corner ? 48 : 212, 255);
    setPx(headAngry, x, 37, corner ? 108 : 132, corner ? 38 : 36, corner ? 42 : 44, 255);
    setPx(headAngry, x, 38, corner ? 196 : 168, corner ? 136 : 96, corner ? 94 : 68, 255);
  }

  // 5. Torso, cloaks, iron arm, and legs (collar trimmed cleanly so crouch chin stays crisp!)
  const torso = cropPart(master, 21, 38, 48, 60, (x, y) => {
    if (y < 41 && x < 24) return false;
    if (y < 42 && x > 44) return false;
    if (x >= 46 && y >= 43 && y <= 52) return false;
    return true;
  });

  // Clean torso variant (full 28x23 dimensions matching torso!) without the baked-in foreground iron arm,
  // with the left collar, chest plate, waist belt & crisp outline cleanly filled in so swinging the arm never leaves a hollow gap.
  const torsoNoRightArm = cropPart(master, 21, 38, 48, 60, (x, y) => {
    if (x < 28) return false;
    if (y < 42 && x > 44) return false;
    if (x >= 46 && y >= 43 && y <= 52) return false;
    return true;
  });
  for (let ly = 3; ly <= 21; ly++) {
    // Reconstruct left shoulder collar, chest armor & belt edge (x = 24..27 -> local x = 3..6)
    const minLx = ly <= 5 ? 4 : ly <= 14 ? 3 : ly <= 19 ? 4 : 5;
    for (let lx = minLx; lx <= 6; lx++) {
      if (ly <= 5) {
        // Dark cloak collar fold & iron gorget rim
        setPx(torsoNoRightArm, lx, ly, lx === minLx ? 20 : 38, lx === minLx ? 17 : 34, lx === minLx ? 28 : 48, 255);
      } else if (ly <= 15) {
        // Segmented dark slate-iron chest plates matching right side shading
        const seam = (ly % 3 === 0);
        const hi = (lx === 6 && !seam);
        const r = lx === minLx ? 16 : seam ? 24 : hi ? 64 : 44;
        const g = lx === minLx ? 14 : seam ? 22 : hi ? 58 : 40;
        const b = lx === minLx ? 22 : seam ? 34 : hi ? 78 : 54;
        setPx(torsoNoRightArm, lx, ly, r, g, b, 255);
      } else if (ly <= 19) {
        // Warm dark-bronze waist belt continuation
        setPx(torsoNoRightArm, lx, ly, lx === minLx ? 32 : 76, lx === minLx ? 20 : 48, lx === minLx ? 22 : 42, 255);
      } else {
        // Lower tasset rim
        setPx(torsoNoRightArm, lx, ly, 30, 27, 40, 255);
      }
    }
  }

  const cloakLeft = cropPart(master, 0, 39, 25, 74, (x, y) => {
    if (x >= 22 && y >= 44 && y <= 62) return false;
    if (x >= 18 && y >= 62) return false;
    return true;
  });

  // Clean cape at FULL 26x36 dimensions (exact same pivot (23, 8) as idle's cloakLeft!),
  // keeping all clean left/bottom cape folds and filling the inner cape panel & shoulder root behind where the iron arm sat.
  const cloakLeftClean = cropPart(master, 0, 39, 25, 74, (x, y) => {
    if (x >= 15) return false;
    return true;
  });
  // Fill upper shoulder root & flowing inner cloak behind left shoulder/back/hip (local x = 14..23, y = 0..27)
  for (let ly = 0; ly <= 29; ly++) {
    // Upper collar attaches at x=16..23 (ly=0..4); torso back sits behind x=14..22; curves inward with tattered points below waist
    const startX = ly <= 3 ? 15 : 14;
    const endX = ly <= 2 ? 23
      : ly <= 13 ? 22
      : ly <= 16 ? 21
      : ly <= 18 ? 20
      : ly <= 20 ? 19
      : ly <= 22 ? 18
      : ly <= 24 ? 17
      : ly <= 26 ? 16
      : ly <= 28 ? 15
      : 14;
    if (ly <= 1 && endX < 17) continue;
    for (let lx = startX; lx <= endX; lx++) {
      // Preserve any existing solid pixels already at x=14
      const curA = cloakLeftClean.data[(ly * cloakLeftClean.w + lx) * 4 + 3];
      if (curA > 200 && lx === 14) continue;
      // Rich vertical cape fold shading in exact native dark charcoal-violet palette
      const fold = ((lx + Math.floor(ly * 0.25)) % 4);
      const isRightEdge = (lx === endX);
      const isTopEdge = (ly === 0 || (ly === 1 && lx >= 21));
      const isBottomTip = (ly >= 25 && (lx >= endX - 1));
      let r, g, b;
      if (isRightEdge || isTopEdge || isBottomTip) {
        r = 18; g = 16; b = 26;
      } else if (fold === 0) {
        r = 46; g = 42; b = 60;
      } else if (fold === 1 || fold === 2) {
        r = 34; g = 30; b = 46;
      } else {
        r = 24; g = 21; b = 34;
      }
      setPx(cloakLeftClean, lx, ly, r, g, b, 255);
    }
  }

  const cloakRight = cropPart(master, 46, 48, 65, 69, (x, y) => {
    if (x <= 50 && y >= 55 && y <= 68) return false;
    if (x >= 65) return false;
    return true;
  });

  // Clean right cape at full 20x22 dimensions (same pivot (2, 4) as cloakRight):
  // strips peach/tan forearm & bandage overhang (y<=51, x<=56) and fills smooth shaded upper cape folds & shoulder root.
  const cloakRightClean = cropPart(master, 46, 48, 65, 69, (x, y) => {
    if (x <= 50 && y >= 55 && y <= 68) return false;
    if (y <= 51 && x <= 57) return false;
    return true;
  });
  for (let ly = 0; ly <= 4; ly++) {
    const startX = ly <= 1 ? 0 : 1;
    const endX = 4 + ly * 2;
    for (let lx = startX; lx <= Math.min(12, endX); lx++) {
      const edge = (ly === 0 || lx === endX);
      const fold = (lx + ly) % 3 === 0;
      setPx(cloakRightClean, lx, ly, edge ? 18 : fold ? 42 : 30, edge ? 16 : fold ? 38 : 26, edge ? 26 : fold ? 56 : 42, 255);
    }
  }

  const armIron = cropPart(master, 17, 42, 28, 60);
  const legL = cropPart(master, 16, 58, 34, 81);
  // Clean left-side leg without the baked-in iron fist tip (x<=21, y<=61), keeping and smoothing the upper thigh armor!
  const legLClean = cropPart(master, 16, 58, 34, 81, (x, y) => {
    if (x <= 21 && y <= 61) return false;
    if (x === 22 && y <= 60) return false;
    return true;
  });
  // Round upper-left armored thigh edge cleanly where iron fist previously overlapped
  for (let ly = 2; ly <= 8; ly++) {
    const startX = ly <= 3 ? 7 : ly <= 5 ? 6 : 5;
    for (let lx = startX; lx <= 8; lx++) {
      const curA = legLClean.data[(ly * legLClean.w + lx) * 4 + 3];
      if (curA > 200) continue;
      const seam = (ly % 3 === 0);
      setPx(legLClean, lx, ly, seam ? 28 : 54, seam ? 25 : 48, seam ? 38 : 66, 255);
    }
  }
  const legR = cropPart(master, 36, 58, 55, 80);

  addOutline(torso, 14, 12, 20);
  addOutline(torsoNoRightArm, 14, 12, 20);
  addOutline(cloakLeftClean, 14, 12, 20);
  addOutline(cloakRightClean, 14, 12, 20);
  addOutline(armIron, 14, 12, 20);
  addOutline(legL, 14, 12, 20);
  addOutline(legLClean, 14, 12, 20);
  addOutline(legR, 14, 12, 20);

  return {
    head, headHurt, headDead, headAngry,
    torso, torsoNoRightArm, cloakLeft, cloakLeftClean, cloakRight, cloakRightClean,
    armIron, armBandagedRest, armBandagedFree,
    swordTipRest, swordCollarRest,
    legL, legLClean, legR,
  };
}

// ────────────────────── PIXEL-ART DRAGONSLAYER & GRIPPING HANDS ──────────────────────

function drawDragonslayer(dst, handX, handY, angleRad, opts = {}) {
  const {
    len = 76,
    bladeW = 14,
    handleLen = 19,
    glowColor = null,
    glowAlpha = 0,
    scale = 1,
    alpha = 1,
    motionBlur = false,
  } = opts;

  const s = scale;
  const L = len * s;
  const HW = (bladeW * s) / 2;
  const HL = handleLen * s;
  const cos = Math.cos(angleRad), sin = Math.sin(angleRad);
  const nx = -sin, ny = cos;

  const put = (u, v, r, g, b, a = 255) => {
    const px = Math.round(handX + cos * u + nx * v);
    const py = Math.round(handY + sin * u + ny * v);
    setPx(dst, px, py, r, g, b, Math.round(a * alpha));
  };

  if (glowColor && glowAlpha > 0) {
    const pad = 4;
    for (let u = 4; u <= L + 4; u += 1) {
      const tipFrac = u > L - 14 * s ? Math.max(0, (L + 4 - u) / (18 * s)) : 1;
      const bw = HW * tipFrac + pad;
      for (let v = -bw; v <= bw; v += 1) {
        const edgeDist = Math.abs(Math.abs(v) - HW * tipFrac);
        const fall = Math.max(0, 1 - edgeDist / (pad + 1.5));
        if (fall <= 0) continue;
        put(u, v, glowColor[0], glowColor[1], glowColor[2], Math.round(fall * 210 * glowAlpha));
      }
    }
  }

  if (motionBlur) {
    for (let u = 12; u <= L; u += 1.5) {
      const px = Math.round(handX + cos * u - nx * 5);
      const py = Math.round(handY + sin * u - ny * 5);
      setPx(dst, px, py, 232, 245, 255, Math.round(80 * alpha));
    }
  }

  const step = 0.7;
  // 1. Wrapped off-white hilt extending cleanly behind hands (u = -HL .. +3)
  for (let u = -HL; u <= 3 * s; u += step) {
    const isPommel = u < -HL + 4 * s;
    const w = isPommel ? 3.2 * s : 2.3 * s;
    for (let v = -w; v <= w; v += step) {
      const edge = Math.abs(v) > w - 0.9 || u < -HL + 0.9;
      if (edge) {
        put(u, v, 16, 14, 24, 255);
      } else if (isPommel) {
        put(u, v, v < 0 ? 110 : 54, v < 0 ? 102 : 48, v < 0 ? 128 : 68, 255);
      } else {
        const wrap = ((Math.floor((u + v * 0.45) / (2.5 * s))) & 1) === 0;
        if (wrap) put(u, v, 236, 224, 200, 255);
        else      put(u, v, 164, 150, 134, 255);
      }
    }
  }

  // 2. Heavy iron crossguard block (u = 2 .. 10)
  for (let u = 2 * s; u <= 10 * s; u += step) {
    const cw = HW + 1.8 * s;
    for (let v = -cw; v <= cw; v += step) {
      const edge = Math.abs(v) > cw - 1.0 || u < 3 * s || u > 9 * s;
      if (edge) put(u, v, 14, 12, 20, 255);
      else if (Math.abs(v) < 2.2 * s && u > 4.5 * s && u < 7.5 * s) put(u, v, 138, 128, 152, 255);
      else put(u, v, v < 0 ? 96 : 44, v < 0 ? 90 : 38, v < 0 ? 112 : 56, 255);
    }
  }

  // 3. Broad slab blade (u = 10 .. L)
  for (let u = 10 * s; u <= L; u += step) {
    const tipZone = Math.max(0, (u - (L - 15 * s)) / (15 * s));
    const halfTop = HW * (1 - tipZone * 0.92);
    const halfBot = HW * (1 - tipZone * 0.35 * tipZone);
    for (let v = -halfTop; v <= halfBot; v += step) {
      const isOut = v < -halfTop + 1.05 || v > halfBot - 1.05 || u > L - 1.0;
      if (isOut) {
        put(u, v, 14, 12, 22, 255);
        continue;
      }
      const edgeDistTop = v - (-halfTop);
      const edgeDistBot = halfBot - v;
      if (edgeDistTop < 2.4 * s) {
        if (glowColor && glowAlpha > 0.25) {
          put(u, v, Math.min(255, 220 + glowColor[0] * 0.2), Math.min(255, 232 + glowColor[1] * 0.2), Math.min(255, 245 + glowColor[2] * 0.2), 255);
        } else {
          put(u, v, 218, 216, 228, 255);
        }
      } else if (edgeDistTop < 3.6 * s) {
        put(u, v, 142, 136, 158, 255);
      } else if (edgeDistBot < 2.0 * s) {
        put(u, v, 138, 134, 154, 255);
      } else if (Math.abs(v) < 1.3 * s) {
        put(u, v, 72, 68, 86, 255);
      } else if (v < 0) {
        put(u, v, 52, 48, 66, 255);
      } else {
        put(u, v, 34, 30, 44, 255);
      }
    }
  }
}

function drawArmSegment(dst, x0, y0, x1, y1, hw, isBandaged, isForearm = false) {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len, uy = dy / len;
  const px = -uy, py = ux;
  for (let t = -0.5; t <= len + 0.5; t += 0.65) {
    // Taper gently toward wrist for forearm, rounded slight bulge on pauldron/upper arm
    const wMod = isForearm ? (1.0 - Math.max(0, t / len) * 0.14) : (t < 3.5 ? 1.08 : 1.0);
    const curHw = hw * wMod;
    for (let v = -curHw; v <= curHw; v += 0.65) {
      const cx = Math.round(x0 + ux * t + px * v);
      const cy = Math.round(y0 + uy * t + py * v);
      const isEdge = Math.abs(v) > curHw - 0.85 || (t < 0 && !isForearm);
      if (isEdge) {
        setPx(dst, cx, cy, 14, 12, 20, 255);
      } else if (isBandaged) {
        // Match idle's warm peach skin upper arm + diagonal wrapped parchment bandages!
        const lit = v < 0.25;
        const deep = v > curHw * 0.45;
        if (!isForearm && t < len * 0.58) {
          if (t < 2.2) {
            // Dark sleeve cuff at shoulder seam
            setPx(dst, cx, cy, lit ? 72 : 42, lit ? 64 : 36, lit ? 82 : 52, 255);
          } else if (deep) {
            setPx(dst, cx, cy, 138, 84, 58, 255);
          } else {
            setPx(dst, cx, cy, lit ? 232 : 186, lit ? 176 : 126, lit ? 120 : 80, 255);
          }
        } else {
          // Diagonal overlapping cloth wraps matching original idle texture
          const wrap = Math.floor((t + v * 0.48) / 2.15) % 3;
          if (wrap === 0) {
            setPx(dst, cx, cy, lit ? 226 : 168, lit ? 214 : 156, lit ? 198 : 146, 255);
          } else if (wrap === 1) {
            setPx(dst, cx, cy, lit ? 186 : 132, lit ? 174 : 122, lit ? 162 : 118, 255);
          } else {
            setPx(dst, cx, cy, deep ? 82 : 108, deep ? 74 : 98, deep ? 78 : 98, 255);
          }
        }
      } else {
        // Match idle's layered dark-slate-violet iron prosthetic arm + warm bronze leather elbow strap!
        const lit = v < 0.15;
        const deep = v > curHw * 0.45;
        if (!isForearm && t >= len - 2.6) {
          // Warm leather strap/trim matching idle's iron arm joint detail
          setPx(dst, cx, cy, lit ? 168 : 102, lit ? 116 : 66, lit ? 78 : 46, 255);
        } else if (!isForearm && t < 3.6) {
          // Rounded layered shoulder pauldron crest
          const lame = Math.floor(t / 1.9) & 1;
          setPx(dst, cx, cy,
            lit ? (lame ? 130 : 94) : (deep ? 32 : 52),
            lit ? (lame ? 120 : 86) : (deep ? 28 : 46),
            lit ? (lame ? 142 : 108) : (deep ? 42 : 66),
            255);
        } else {
          // 3-tone overlapping slate-violet iron lames with dark plate groove seams
          const lame = Math.floor((t + (isForearm ? 0.4 : 0)) / 2.2) % 3;
          if (lame === 0) {
            setPx(dst, cx, cy, lit ? 120 : 62, lit ? 112 : 56, lit ? 134 : 74, 255);
          } else if (lame === 1) {
            setPx(dst, cx, cy, lit ? 84 : 44, lit ? 78 : 39, lit ? 98 : 54, 255);
          } else {
            setPx(dst, cx, cy, deep ? 22 : 30, deep ? 19 : 26, deep ? 30 : 40, 255);
          }
        }
      }
    }
  }
}

// Draw a solid pixel-art arm sleeve bridging shoulder (x0,y0) -> grip (x1,y1), plus a gripping gloved fist RIGHT OVER the hilt!
// If dist > 9.5px, automatically articulates a natural bent elbow so arms never stretch or look unnaturally long.
function drawArmToGrip(dst, x0, y0, x1, y1, swAng, isBandaged = true) {
  const dx = x1 - x0, dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  const hw = isBandaged ? 3.1 : 3.0;

  if (dist > 9.5) {
    // Two-segment arm with natural elbow bend so arms never stretch or look unnaturally long!
    const midX = (x0 + x1) * 0.5;
    const midY = (y0 + y1) * 0.5;
    const nx = -dy / dist, ny = dx / dist;
    const bendSign = dy > 0 ? (isBandaged ? 1 : -1) : 1;
    const bendMag = Math.min(3.5, Math.sqrt(Math.max(1, 49 - (dist * 0.5) * (dist * 0.5))));
    const elbX = midX + nx * bendMag * bendSign;
    const elbY = midY + ny * bendMag * bendSign + 1.0;

    drawArmSegment(dst, x0, y0, elbX, elbY, hw, isBandaged, false);
    drawArmSegment(dst, elbX, elbY, x1, y1, hw * 0.94, isBandaged, true);
  } else {
    drawArmSegment(dst, x0, y0, x1, y1, hw, isBandaged, true);
  }

  // Gloved fist / iron gauntlet clasping firmly over the hilt (matching original idle texture!)
  drawGripFist(dst, x1, y1, swAng, isBandaged);
}

// Draw ONLY a clean gripping gauntlet/gloved fist over a hilt point matching idle's exact textures
function drawGripFist(dst, x1, y1, swAng, isBandaged = false) {
  const sc = Math.cos(swAng), ss = Math.sin(swAng);
  const snx = -ss, sny = sc;
  for (let u = -3.3; u <= 3.3; u += 0.65) {
    for (let v = -3.1; v <= 3.1; v += 0.65) {
      const fx = Math.round(x1 + sc * u + snx * v);
      const fy = Math.round(y1 + ss * u + sny * v);
      const edge = Math.abs(u) > 2.4 || Math.abs(v) > 2.3;
      if (edge) {
        setPx(dst, fx, fy, 14, 12, 20, 255);
      } else if (isBandaged) {
        // Dark fingerless leather glove w/ subtle warm cuff highlight matching idle gripping hand
        if (u < -1.1 && v < 0.8) {
          setPx(dst, fx, fy, 198, 186, 172, 255);
        } else if (Math.abs(u - 0.5) < 0.45 && v > 0.2) {
          setPx(dst, fx, fy, 30, 26, 36, 255);
        } else {
          setPx(dst, fx, fy, v < 0 ? 102 : 48, v < 0 ? 88 : 42, v < 0 ? 96 : 56, 255);
        }
      } else {
        // Chunky slate-violet iron gauntlet w/ metallic knuckle crest matching idle left arm
        if (Math.abs(u - 0.6) < 0.42 && v > 0.3) {
          setPx(dst, fx, fy, 26, 22, 34, 255);
        } else {
          setPx(dst, fx, fy, v < -0.4 ? 122 : (v < 0.8 ? 72 : 38), v < -0.4 ? 114 : (v < 0.8 ? 66 : 34), v < -0.4 ? 138 : (v < 0.8 ? 84 : 48), 255);
        }
      }
    }
  }
}

// Draw a proper articulated pixel-art armored leg (thigh + bent knee + boot cuff + forward boot) in Guts' exact palette!
// Angle convention: 0 = straight down, +ang = leg forward (+x), -ang = leg backward (-x).
function drawArmoredLeg(dst, hipX, hipY, thighAng, shinAng, isRear = false) {
  const shade = isRear ? 0.72 : 1.0;
  const sc = (r, g, b) => [Math.round(r * shade), Math.round(g * shade), Math.round(b * shade)];

  const drawLimb = (x0, y0, ang, len, hw, isShin) => {
    const dx = Math.sin(ang), dy = Math.cos(ang);
    const px = dy, py = -dx;
    for (let t = 0; t <= len; t += 0.65) {
      const w = hw * (isShin ? (t < 6 ? 1.0 : 0.85) : 1.0);
      for (let v = -w; v <= w; v += 0.65) {
        const cx = Math.round(x0 + dx * t + px * v);
        const cy = Math.round(y0 + dy * t + py * v);
        const edge = Math.abs(v) > w - 0.9 || t < 0.7;
        if (edge) {
          setPx(dst, cx, cy, 14, 12, 20, 255);
        } else if (isShin && t >= 2.5 && t <= 6.2) {
          const c = v > 0 ? sc(178, 130, 102) : sc(118, 72, 66);
          setPx(dst, cx, cy, c[0], c[1], c[2], 255);
        } else {
          const plate = (Math.floor(t / 2.6) & 1) === 0;
          const c = v > 0
            ? sc(plate ? 86 : 62, plate ? 78 : 56, plate ? 100 : 74)
            : sc(plate ? 44 : 28, plate ? 38 : 24, plate ? 56 : 38);
          setPx(dst, cx, cy, c[0], c[1], c[2], 255);
        }
      }
    }
    return { x: x0 + dx * len, y: y0 + dy * len };
  };

  const knee = drawLimb(hipX, hipY, thighAng, 11.5, 4.0, false);
  const ankle = drawLimb(knee.x, knee.y, shinAng, 11.5, 3.6, true);

  // Armored boot foot pointing forward along shin direction
  const fx = Math.sin(shinAng + 1.15);
  const tx = fx >= -0.15 ? 1 : 0.6;
  for (let u = -2.2; u <= 5.5 * tx; u += 0.65) {
    for (let v = -2.6; v <= 2.2; v += 0.65) {
      const bx = Math.round(ankle.x + u);
      const by = Math.round(ankle.y + v);
      const edge = u < -1.4 || u > 5.5 * tx - 0.9 || v < -1.8 || v > 1.4;
      if (edge) setPx(dst, bx, by, 14, 12, 20, 255);
      else {
        const c = v < 0 ? sc(70, 62, 82) : sc(36, 32, 46);
        setPx(dst, bx, by, c[0], c[1], c[2], 255);
      }
    }
  }
}

// Draw articulated bent left iron arm for dynamic running/hurt motion matching idle's layered slate-violet lames + warm bronze leather strap!
function drawArmoredRunArm(dst, shX, shY, shAng, elAng) {
  const ux = Math.sin(shAng), uy = Math.cos(shAng);
  const elbX = shX + ux * 9.5, elbY = shY + uy * 9.5;
  const fx = Math.sin(elAng), fy = Math.cos(elAng);
  const handX = elbX + fx * 9.5, handY = elbY + fy * 9.5;

  drawArmSegment(dst, shX, shY, elbX, elbY, 3.2, false, false);
  drawArmSegment(dst, elbX, elbY, handX, handY, 2.9, false, true);
  drawGripFist(dst, handX, handY, elAng, false);
}

// ────────────────────── VFX: SMEAR ARCS, STARBURSTS, SPARKS & MAGIC ──────────────────────

function drawCrescentArc(dst, cx, cy, rad, a0, a1, thickness, colors, alphaMul = 1, sx = 1, sy = 1) {
  const steps = Math.max(54, Math.ceil(Math.abs(a1 - a0) * rad * 1.6));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = a0 + (a1 - a0) * t;
    const env = Math.sin(t * Math.PI) * (0.35 + 0.65 * Math.pow(t, 0.55));
    const thick = thickness * env;
    const cos = Math.cos(ang), sin = Math.sin(ang);
    for (let d = -thick; d <= thick * 0.35; d += 0.85) {
      const rr = rad + d;
      const px = Math.round(cx + cos * rr * sx);
      const py = Math.round(cy + sin * rr * sy);
      const band = Math.max(0, Math.min(1, (d + thick) / Math.max(0.5, thick * 1.35)));
      const ci = Math.min(colors.length - 1, Math.floor((1 - band) * colors.length));
      const c = colors[ci];
      const a = Math.round(c[3] * env * alphaMul * (0.55 + 0.45 * band));
      if (a > 12) setPx(dst, px, py, c[0], c[1], c[2], a);
    }
  }
}

function drawStarburst(dst, cx, cy, rOuter, rCore, colOuter, colCore = [255, 255, 255]) {
  for (let d = -rOuter; d <= rOuter; d++) {
    const w = Math.max(0, 1 - Math.abs(d) / rOuter);
    const a = Math.round(w * 255);
    setPx(dst, Math.round(cx + d), Math.round(cy), colOuter[0], colOuter[1], colOuter[2], a);
    setPx(dst, Math.round(cx), Math.round(cy + d), colOuter[0], colOuter[1], colOuter[2], a);
    if (Math.abs(d) < rOuter * 0.55) {
      setPx(dst, Math.round(cx + d), Math.round(cy - 1), colOuter[0], colOuter[1], colOuter[2], a * 0.6);
      setPx(dst, Math.round(cx + d), Math.round(cy + 1), colOuter[0], colOuter[1], colOuter[2], a * 0.6);
      setPx(dst, Math.round(cx - 1), Math.round(cy + d), colOuter[0], colOuter[1], colOuter[2], a * 0.6);
      setPx(dst, Math.round(cx + 1), Math.round(cy + d), colOuter[0], colOuter[1], colOuter[2], a * 0.6);
    }
  }
  const diag = Math.round(rOuter * 0.55);
  for (let d = -diag; d <= diag; d++) {
    const a = Math.round((1 - Math.abs(d) / diag) * 210);
    setPx(dst, Math.round(cx + d), Math.round(cy + d), colOuter[0], colOuter[1], colOuter[2], a);
    setPx(dst, Math.round(cx + d), Math.round(cy - d), colOuter[0], colOuter[1], colOuter[2], a);
  }
  for (let y = -rCore; y <= rCore; y++) {
    for (let x = -rCore; x <= rCore; x++) {
      if (x * x + y * y <= rCore * rCore) {
        setPx(dst, Math.round(cx + x), Math.round(cy + y), colCore[0], colCore[1], colCore[2], 255);
      }
    }
  }
}

function drawSparks(dst, cx, cy, seed, count, spread, col) {
  for (let i = 0; i < count; i++) {
    const ang = ((seed * 1.7 + i * 2.39996) % (Math.PI * 2));
    const r = spread * (0.4 + ((i * 37) % 10) / 15);
    const sx = Math.round(cx + Math.cos(ang) * r);
    const sy = Math.round(cy + Math.sin(ang) * r);
    setPx(dst, sx, sy, 255, 255, 255, 255);
    setPx(dst, sx + Math.round(Math.cos(ang)), sy + Math.round(Math.sin(ang)), col[0], col[1], col[2], 220);
  }
}

function drawArcaneOrb(dst, cx, cy, rad, colOuter, colCore = [245, 252, 255]) {
  for (let y = -rad; y <= rad; y++) {
    for (let x = -rad; x <= rad; x++) {
      const d = Math.hypot(x, y);
      if (d > rad) continue;
      const t = 1 - d / rad;
      if (t > 0.62) {
        setPx(dst, Math.round(cx + x), Math.round(cy + y), colCore[0], colCore[1], colCore[2], Math.round(255 * Math.min(1, t * 1.3)));
      } else {
        setPx(dst, Math.round(cx + x), Math.round(cy + y), colOuter[0], colOuter[1], colOuter[2], Math.round(245 * t * 1.4));
      }
    }
  }
}

function drawArcaneRing(dst, cx, cy, rx, ry, col) {
  const steps = Math.max(40, Math.round((rx + ry) * 4));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(a) * rx);
    const y = Math.round(cy + Math.sin(a) * ry);
    setPx(dst, x, y, col[0], col[1], col[2], 240);
    setPx(dst, x + 1, y, 255, 255, 255, 190);
  }
}

// ────────────────────── RIG COMPOSITOR (PICTURE STANCE + HAND GRIP) ──────────────────────
// Canonical frame canvas: 260 x 204 with ground anchor at (AX = 128, AY = 172)
// Centered wider (AX=128) so both Attack 1 (horizontal left) AND Attack 2 (horizontal right) fit cleanly!
const FW = 260, FH = 204;
const BASE_AX = 128, BASE_AY = 172;

const DEFAULT_POSE = {
  bodyX: 0, bodyY: 0,
  torsoRot: 0,
  headX: 0, headY: 0, headRot: 0,
  expr: 'normal', // 'normal' | 'hurt' | 'dead' | 'angry'
  legLRot: 0, legLX: 0, legLY: 0,
  legRRot: 0, legRX: 0, legRY: 0,
  // Optional articulated legs: { lThigh, lShin, rThigh, rShin, rearRight? }
  artLegs: null,
  // Optional articulated left armored running arm: { shAng, elAng }
  runArmIron: null,
  armIronRot: 0, armIronX: 0, armIronY: 0,
  armBanRot: 0, armBanX: 0, armBanY: 0,
  cloakLRot: 0, cloakLX: 0, cloakLY: 0, cloakLSx: 1,
  cloakRRot: 0, cloakRX: 0, cloakRY: 0,
  // Mode: 'rest' (EXACT picture shoulder-rest stance!) | 'drawn' (hands gripping drawn blade!) | 'hands' (sword on back, both hands free for spell!)
  swordMode: 'rest',
  swordFront: false,
  swordX: 16, swordY: -40,
  swordAngle: 0,
  swordLen: 76, swordW: 14, swordHandle: 20,
  swordGlow: null, swordGlowA: 0, swordBlur: false,
  twoHands: true,
  // Guard brace stance: right arm (foreground viewer-left iron arm when facing right) holds full-size Buster Sword across body!
  guardBrace: false, rightHandGuard: false, braceU: 24,
  // Cloud Up-Air overhead press: clean arm-free body with raised V-brace arms gripping horizontal overhead Buster Sword!
  cloudUAir: false, cloudUAirOverhead: false, cloudBraceU: 28,
  // Set true ONLY for idle so the exact original pixel-perfect reference stance stays untouched!
  idleOriginal: false,
  // For 'hands' spell casting mode: exact target coords for left iron hand & right bandaged hand!
  castHandLX: 24, castHandLY: -36,
  castHandRX: 28, castHandRY: -30,
  fullRot: 0,
  skipTrim: false,
};

function renderCharacterToBuf(parts, p, target) {
  const gx = BASE_AX + p.bodyX;
  const gy = BASE_AY + p.bodyY;
  const swX = gx + p.swordX;
  const swY = gy + p.swordY;

  const txOff = Math.sin(p.torsoRot) * 16;
  const tyOff = (1 - Math.cos(p.torsoRot)) * 16;
  const headAnchorX = gx + 2 + txOff + p.headX;
  const headAnchorY = gy - 41 + tyOff + p.headY;

  // Shoulder sockets in world space
  const rShX = gx + 10 + txOff * 0.7;
  const rShY = gy - 34 + tyOff * 0.7;
  const lShX = gx - 10 + txOff * 0.7;
  const lShY = gy - 35 + tyOff * 0.7;

  // 1. Back cloak flaps (ALL non-idle animations use arm-free clean cape so zero baked-in ghost iron arm ever appears!)
  if (p.idleOriginal) {
    drawRotated(target, parts.cloakLeft, 23, 8, gx - 12 + p.cloakLX, gy - 36 + p.cloakLY, p.cloakLRot, p.cloakLSx, 1);
    drawRotated(target, parts.cloakRight, 2, 4, gx + 12 + p.cloakRX, gy - 29 + p.cloakRY, p.cloakRRot, 1, 1);
  } else {
    drawRotated(target, parts.cloakLeftClean, 23, 8, gx - 12 + txOff * 0.55 + p.cloakLX, gy - 36 + tyOff * 0.55 + p.cloakLY, p.cloakLRot, p.cloakLSx, 1);
    drawRotated(target, parts.cloakRightClean, 2, 4, gx + 12 + txOff * 0.35 + p.cloakRX, gy - 29 + tyOff * 0.35 + p.cloakRY, p.cloakRRot, 1, 1);
  }

  // 2. Picture-faithful back-slung sword tip & iron collar behind head (when blade NOT drawn!)
  if (p.swordMode !== 'drawn') {
    const restRot = p.torsoRot * 0.65;
    drawRotated(target, parts.swordTipRest, 22, 20, headAnchorX - 15, headAnchorY - 20, restRot, 1, 1);
    drawRotated(target, parts.swordCollarRest, 3, 8, headAnchorX + 12, headAnchorY - 1, restRot, 1, 1);
  }

  // 3. Drawn sword behind body if winding up behind
  if (p.swordMode === 'drawn' && !p.swordFront) {
    drawDragonslayer(target, swX, swY, p.swordAngle, {
      len: p.swordLen, bladeW: p.swordW, handleLen: p.swordHandle,
      glowColor: p.swordGlow, glowAlpha: p.swordGlowA, motionBlur: p.swordBlur,
    });
  }

  // 4. Legs (articulated dynamic legs for sprint/hurt/death/uair OR clean arm-free stance legs!)
  if (p.artLegs) {
    const hipY = gy - 22;
    const { lThigh, lShin, rThigh, rShin, rearRight = false } = p.artLegs;
    if (rearRight) {
      drawArmoredLeg(target, gx + 4, hipY, rThigh, rShin, true);
      drawArmoredLeg(target, gx - 3, hipY, lThigh, lShin, false);
    } else {
      drawArmoredLeg(target, gx - 3, hipY, lThigh, lShin, true);
      drawArmoredLeg(target, gx + 4, hipY, rThigh, rShin, false);
    }
  } else {
    drawRotated(target, p.idleOriginal ? parts.legL : parts.legLClean, 12, 2, gx - 10 + p.legLX, gy - 23 + p.legLY, p.legLRot, 1, 1);
    drawRotated(target, parts.legR, 8, 2, gx + 8 + p.legRX, gy - 23 + p.legRY, p.legRRot, 1, 1);
  }

  // 5. Rear Left Arm (exactly ONE clean arm — zero duplicate arm peeking behind hip/torso!)
  if (p.rightHandGuard || p.cloudUAir) {
    // Handled cleanly in foreground/overhead passes
  } else if ((p.swordMode === 'rest' || p.guardBrace) && !p.runArmIron) {
    drawRotated(target, parts.armIron, 8, 4, gx - 10 + txOff * 0.65 + p.armIronX, gy - 35 + tyOff * 0.65 + p.armIronY, p.armIronRot + p.torsoRot * 0.55, 1, 1);
  } else if (p.swordMode === 'hands') {
    drawArmToGrip(target, lShX, lShY, gx + p.castHandLX, gy + p.castHandLY, 0, false);
  } else if (p.swordMode === 'drawn' && p.twoHands && !p.swordFront) {
    const pomX = swX - Math.cos(p.swordAngle) * 8;
    const pomY = swY - Math.sin(p.swordAngle) * 8;
    drawArmToGrip(target, lShX, lShY, pomX, pomY, p.swordAngle, false);
  }

  // 6. Torso armor (ALL non-idle animations use clean arm-free torso so zero ghost hanging arm ever appears!)
  if (p.idleOriginal) {
    drawRotated(target, parts.torso, 14, 21, gx, gy - 23, p.torsoRot, 1, 1);
  } else {
    drawRotated(target, parts.torsoNoRightArm, 14, 21, gx, gy - 23, p.torsoRot, 1, 1);
  }

  // 6b. Cloud U-Air overhead upper arms & forearms reaching cleanly past the ears up to the overhead blade
  if (p.cloudUAirOverhead) {
    const sc = Math.cos(p.swordAngle), ss = Math.sin(p.swordAngle);
    const nx = -ss, ny = sc;
    // Left iron hand grips handle (-7 along blade), right bandaged hand braces underside of blade (+6 downward normal)
    const lhX = swX - sc * 7, lhY = swY - ss * 7;
    const rhX = swX + sc * p.cloudBraceU + nx * 6, rhY = swY + ss * p.cloudBraceU + ny * 6;
    const lElbX = Math.min(lShX - 10, (lShX + lhX) * 0.5 - 6);
    const lElbY = (lShY + lhY) * 0.5 + 3;
    const rElbX = Math.max(rShX + 11, (rShX + rhX) * 0.5 + 7);
    const rElbY = (rShY + rhY) * 0.5 + 3;
    drawArmSegment(target, lShX, lShY, lElbX, lElbY, 2.9, false, false);
    drawArmSegment(target, lElbX, lElbY, lhX, lhY, 2.7, false, true);
    drawArmSegment(target, rShX, rShY, rElbX, rElbY, 3.1, true, false);
    drawArmSegment(target, rElbX, rElbY, rhX, rhY, 2.8, true, true);
  }

  // 7. Head (Normal / Hurt / Dead / Angry!)
  const headSrc = p.expr === 'angry' ? parts.headAngry
                : p.expr === 'hurt'  ? parts.headHurt
                : p.expr === 'dead'  ? parts.headDead
                : parts.head;
  drawRotated(target, headSrc, 22, 39, headAnchorX, headAnchorY, p.headRot + p.torsoRot * 0.45, 1, 1);

  // 8. Front Arms & Drawn Sword (GUARANTEED hand-on-hilt attachment!)
  if (p.swordMode === 'rest') {
    // Exact picture bandaged forearm + gloved fist gripping the hilt right on his shoulder!
    drawRotated(target, parts.armBandagedRest, 3, 9, gx + 9 + txOff * 0.5 + p.armBanX, gy - 32 + tyOff * 0.5 + p.armBanY, p.armBanRot + p.torsoRot * 0.4, 1, 1);
    if (p.runArmIron) {
      drawArmoredRunArm(target, gx - 5 + txOff * 0.6, gy - 34 + tyOff * 0.6, p.runArmIron.shAng, p.runArmIron.elAng);
    }
  } else if (p.swordMode === 'hands') {
    drawArmToGrip(target, rShX, rShY, gx + p.castHandRX, gy + p.castHandRY, 0, true);
  } else if (p.swordMode === 'drawn') {
    if (p.rightHandGuard) {
      // Full-size Buster Sword held by his foreground RIGHT arm (viewer-left shoulder when facing right!)
      // shielding his front chest, neck, and face cleanly with zero duplicate arms.
      drawDragonslayer(target, swX, swY, p.swordAngle, {
        len: p.swordLen, bladeW: p.swordW, handleLen: p.swordHandle,
        glowColor: p.swordGlow, glowAlpha: p.swordGlowA, motionBlur: p.swordBlur,
      });
      drawArmToGrip(target, gx - 9 + txOff * 0.7, gy - 35 + tyOff * 0.7, swX, swY, p.swordAngle, false);
    } else if (p.cloudUAirOverhead) {
      // Cloud U-Air overhead horizontal press: left iron fist grips wrapped handle, right bandaged fist braces underside of flat blade!
      const sc = Math.cos(p.swordAngle), ss = Math.sin(p.swordAngle);
      const nx = -ss, ny = sc;
      const lhX = swX - sc * 7, lhY = swY - ss * 7;
      const rhX = swX + sc * p.cloudBraceU + nx * 6, rhY = swY + ss * p.cloudBraceU + ny * 6;
      drawDragonslayer(target, swX, swY, p.swordAngle, {
        len: p.swordLen, bladeW: p.swordW, handleLen: p.swordHandle,
        glowColor: p.swordGlow, glowAlpha: p.swordGlowA, motionBlur: p.swordBlur,
      });
      drawGripFist(target, lhX, lhY, p.swordAngle, false);
      drawGripFist(target, rhX, rhY, p.swordAngle, true);
    } else if (p.guardBrace) {
      drawDragonslayer(target, swX, swY, p.swordAngle, {
        len: p.swordLen, bladeW: p.swordW, handleLen: p.swordHandle,
        glowColor: p.swordGlow, glowAlpha: p.swordGlowA, motionBlur: p.swordBlur,
      });
      drawArmToGrip(target, rShX, rShY, swX, swY, p.swordAngle, true);
    } else {
      if (p.swordFront) {
        drawDragonslayer(target, swX, swY, p.swordAngle, {
          len: p.swordLen, bladeW: p.swordW, handleLen: p.swordHandle,
          glowColor: p.swordGlow, glowAlpha: p.swordGlowA, motionBlur: p.swordBlur,
        });
      }
      if (p.twoHands && p.swordFront) {
        const hSp = p.handSpacing !== undefined ? p.handSpacing : 5;
        const pomX = swX - Math.cos(p.swordAngle) * hSp;
        const pomY = swY - Math.sin(p.swordAngle) * hSp;
        drawArmToGrip(target, lShX, lShY, pomX, pomY, p.swordAngle, false);
      }
      drawArmToGrip(target, rShX, rShY, swX, swY, p.swordAngle, true);
    }
  }
}

function renderPose(parts, pIn, vfxFn = null) {
  const p = { ...DEFAULT_POSE, ...pIn };
  const frame = makeBuf(FW, FH);
  const target = Math.abs(p.fullRot) > 0.01 ? makeBuf(FW, FH) : frame;

  renderCharacterToBuf(parts, p, target);

  if (target !== frame) {
    drawRotated(frame, target, BASE_AX, BASE_AY - 38, BASE_AX, BASE_AY - 38, p.fullRot, 1, 1);
  }

  const gx = BASE_AX + p.bodyX, gy = BASE_AY + p.bodyY;
  const swX = gx + p.swordX, swY = gy + p.swordY;
  if (vfxFn) vfxFn(frame, gx, gy, swX, swY);

  if (p.skipTrim) return frame;
  const trimmed = tightTrim(frame, 1);
  return {
    buf: trimmed.buf,
    ax: BASE_AX - trimmed.offX,
    ay: BASE_AY - trimmed.offY,
  };
}

// ────────────────────── ALL 16 REBUILT FLUID ANIMATIONS ──────────────────────
const SMEAR_CYAN = [[255,255,255,255], [176,232,255,235], [116,178,242,165], [70,96,170,90]];
const SMEAR_GOLD = [[255,252,226,255], [255,216,110,235], [230,148,54,165], [120,62,24,80]];
const SMEAR_VIOLET = [[255,248,255,255], [220,176,255,230], [150,96,245,160], [82,42,150,80]];
const SMEAR_FIRE = [[255,250,210,255], [255,190,64,240], [242,102,30,185], [136,36,16,100]];
const SMEAR_SPELL = [[248,254,255,255], [118,224,255,245], [52,146,255,180], [24,72,188,95]];

function buildAllHeroAnims(parts) {
  const anims = {};

  // 1. IDLE (5 frames): EXACT picture stance — Dragonslayer resting over shoulder, bandaged hand gripping hilt! (idle:4 blink artifact removed!)
  anims.idle = Array.from({ length: 5 }, (_, i) => {
    const ph = (i / 5) * Math.PI * 2;
    const breath = Math.sin(ph);
    return renderPose(parts, {
      swordMode: 'rest',
      idleOriginal: true,
      bodyY: Math.round(breath * 0.8),
      headY: Math.round(Math.sin(ph - 0.5) * 0.8),
      expr: 'normal',
      torsoRot: breath * 0.015,
      cloakLRot: Math.sin(ph - 0.8) * 0.07,
      cloakLSx: 1 + Math.sin(ph) * 0.03,
      cloakRRot: Math.sin(ph + 0.6) * 0.06,
      armIronRot: breath * 0.03,
      armBanY: Math.round(breath * 0.4),
    });
  });

  // 2. RUN (8 frames): True articulated sprint! Proper right-front / left-back & left-front / right-back stride + opposing bent arm pump!
  anims.run = [
    // F0: RIGHT FOOT FRONT, LEFT FOOT BACK -> Left iron arm swings strongly FORWARD!
    { bY: 1,  tR: 0.25, rT: 0.85, rS: 0.34, lT: -0.72, lS: -1.36, rearR: false, shA: 0.78,  elA: 1.72, aBR: -0.12, cL: 0.44 },
    // F1: Push off & gather -> Right foot plants, Left knee drives forward
    { bY: 2,  tR: 0.27, rT: 0.44, rS: 0.04, lT: -0.24, lS: -0.94, rearR: false, shA: 0.36,  elA: 1.30, aBR: -0.05, cL: 0.36 },
    // F2: Passing stride -> Right back-push, Left knee driving high forward
    { bY: -1, tR: 0.24, rT: -0.14, rS: -0.34, lT: 0.46, lS: -0.46, rearR: false, shA: -0.26, elA: 0.74, aBR: 0.06,  cL: 0.32 },
    // F3: Flight reaching -> Left extending front, Right kicking behind
    { bY: -3, tR: 0.26, rT: -0.54, rS: -1.02, lT: 0.80, lS: 0.14,  rearR: true,  shA: -0.72, elA: 0.28, aBR: 0.12,  cL: 0.48 },
    // F4: LEFT FOOT FRONT, RIGHT FOOT BACK -> Left iron arm swings strongly BACK!
    { bY: 1,  tR: 0.25, rT: -0.72, rS: -1.36, lT: 0.86, lS: 0.36,  rearR: true,  shA: -0.96, elA: 0.10, aBR: 0.14,  cL: 0.46 },
    // F5: Push off left & gather right
    { bY: 2,  tR: 0.27, rT: -0.24, rS: -0.96, lT: 0.46, lS: 0.06,  rearR: true,  shA: -0.44, elA: 0.58, aBR: 0.06,  cL: 0.38 },
    // F6: Passing opposite -> Right knee driving forward
    { bY: -1, tR: 0.24, rT: 0.48,  rS: -0.44, lT: -0.14, lS: -0.34, rearR: true,  shA: 0.22,  elA: 1.12, aBR: -0.05, cL: 0.34 },
    // F7: Flight reaching back into F0
    { bY: -3, tR: 0.26, rT: 0.78,  rS: 0.14,  lT: -0.54, lS: -1.02, rearR: false, shA: 0.62,  elA: 1.54, aBR: -0.10, cL: 0.50 },
  ].map(f => renderPose(parts, {
    swordMode: 'rest',
    bodyY: f.bY,
    torsoRot: f.tR,
    headX: 2, headY: -1, headRot: -0.08,
    artLegs: { rThigh: f.rT, rShin: f.rS, lThigh: f.lT, lShin: f.lS, rearRight: f.rearR },
    runArmIron: { shAng: f.shA, elAng: f.elA },
    armBanRot: f.aBR, armBanY: Math.round(f.bY * 0.3),
    cloakLRot: f.cL, cloakLX: -1, cloakLSx: 1.15,
    cloakRRot: f.cL * 0.85, cloakRX: -1,
  }));

  // 3. JUMP (6 frames): Picture shoulder-slung sword + athletic leap & brace!
  anims.jump = [
    { bY: 4,  tR: 0.16, lL: -0.38, lR: 0.32, lLY: -3, lRY: -3, cL: 0.05, cR: 0.08 },
    { bY: -6, tR: 0.08, lL: 0.42,  lR: -0.62, lRY: -5, cL: -0.25, cR: -0.20 },
    { bY: -8, tR: 0.02, lL: 0.24,  lR: -0.48, lRY: -6, cL: -0.10, cR: -0.05 },
    { bY: -6, tR: -0.04, lL: -0.15, lR: -0.25, cL: 0.22, cR: 0.25 },
    { bY: -2, tR: -0.08, lL: -0.28, lR: 0.22, cL: 0.45, cR: 0.48 },
    { bY: 5,  tR: 0.20, lL: -0.42, lR: 0.38, lLY: -3, lRY: -3, cL: 0.18, cR: 0.24 },
  ].map(f => renderPose(parts, {
    swordMode: 'rest',
    bodyY: f.bY, torsoRot: f.tR,
    legLRot: f.lL, legLY: f.lLY || 0,
    legRRot: f.lR, legRY: f.lRY || 0,
    cloakLRot: f.cL, cloakRRot: f.cR, cloakLSx: 1.1,
  }));

  // 4. CROUCH (3 frames): Armored kneel w/ sword held over shoulder (clean chin & mouth, zero black pixel artifact!)
  anims.hero_crouch = [0, 1, 2].map(i => {
    const br = i === 1 ? 1 : 0;
    return renderPose(parts, {
      swordMode: 'rest',
      bodyY: 11 + br, torsoRot: 0.22,
      headX: 2, headY: 1, headRot: -0.05,
      legLRot: -0.68, legLY: -8, legLX: -4,
      legRRot: 0.72, legRY: -6, legRX: 4,
      armIronRot: 0.32, armIronY: 2,
      cloakLRot: 0.18, cloakLY: -2, cloakRRot: 0.22,
    });
  });

  // 5. CROUCH SLASH (6 frames): Angry scream + BOTH hands holding hilt + low horizontal sweep!
  anims.crouch_slash = [
    { swX: -14, swY: -26, swA: -3.02, tR: -0.14, bX: -4, front: false, smear: null },
    { swX: 2,   swY: -28, swA: -2.45, tR: 0.06,  bX: 0,  front: false, smear: [-2.4, -0.5] },
    { swX: 22,  swY: -26, swA: -0.02, tR: 0.32,  bX: 10, front: true,  smear: [-1.1, 0.25], burst: true },
    { swX: 20,  swY: -28, swA: -0.16, tR: 0.28,  bX: 8,  front: true,  smear: [-0.65, 0.18] },
    { swX: 16,  swY: -27, swA: -0.06, tR: 0.24,  bX: 5,  front: true,  smear: null },
    { swX: 14,  swY: -25, swA: 0.08,  tR: 0.22,  bX: 2,  front: true,  smear: null },
  ].map((f, i) => renderPose(parts, {
    swordMode: 'drawn', twoHands: true, expr: 'angry',
    bodyX: f.bX, bodyY: 11, torsoRot: f.tR,
    headX: 2, headY: 1, headRot: -0.06,
    legLRot: -0.65, legLY: -8, legLX: -4,
    legRRot: 0.72, legRY: -6, legRX: 4,
    cloakLRot: 0.25, cloakLSx: 1.15,
    swordFront: f.front, swordX: f.swX, swordY: f.swY, swordAngle: f.swA,
    swordLen: 74, swordW: 14, swordHandle: 20, swordBlur: !!f.smear,
  }, (dst, gx, gy, swX, swY) => {
    if (f.smear) drawCrescentArc(dst, gx + 10, gy - 26, 72, f.smear[0], f.smear[1], 12, SMEAR_CYAN, i === 2 ? 1 : 0.72, 1.05, 0.48);
    if (f.burst) {
      const tipX = swX + Math.cos(f.swA) * 74, tipY = swY + Math.sin(f.swA) * 74;
      drawStarburst(dst, tipX - 6, tipY, 20, 5, [110, 224, 255]);
      drawSparks(dst, tipX - 4, tipY, 7, 10, 24, [110, 224, 255]);
    }
  }));

  // 6. PARRY / GUARD (4 frames): Right arm (foreground viewer-left shoulder when facing right!)
  // holds the FULL-SIZE 68px Buster Sword with HILT ON TOP and BLADE ON BOTTOM shielding his body from neck to feet (hero_parry:3 held)!
  anims.hero_parry = [
    { bX: 0, bY: 0, tR: 0.02, lL: -0.14, lR: 0.16, swX: 6, swY: -35, swA: 0.30, len: 68, glow: null,            gA: 0 },
    { bX: 0, bY: 0, tR: 0.03, lL: -0.18, lR: 0.20, swX: 6, swY: -38, swA: 0.42, len: 68, glow: null,            gA: 0 },
    { bX: 1, bY: 0, tR: 0.04, lL: -0.20, lR: 0.24, swX: 6, swY: -40, swA: 0.50, len: 68, glow: [130, 224, 255], gA: 0.18 },
    { bX: 1, bY: 0, tR: 0.05, lL: -0.22, lR: 0.26, swX: 6, swY: -41, swA: 0.56, len: 68, glow: [135, 228, 255], gA: 0.30 },
  ].map(f => renderPose(parts, {
    swordMode: 'drawn', rightHandGuard: true, twoHands: false, expr: 'normal',
    bodyX: f.bX, bodyY: f.bY, torsoRot: f.tR,
    legLRot: f.lL, legRRot: f.lR,
    cloakLRot: 0.24 + Math.max(0, f.tR) * 0.6, cloakLSx: 1.12,
    cloakRRot: 0.20,
    swordFront: true, swordX: f.swX, swordY: f.swY, swordAngle: f.swA,
    swordLen: f.len, swordW: 16, swordHandle: 11,
    swordGlow: f.glow, swordGlowA: f.gA, swordBlur: false,
  }));

  // 7. ATK1 (8 frames): EXACT Cloud B-Air (SSBU) swing arc mirrored to strike forward (+x)!
  // Coils back over rear shoulder -> sweeps low-to-upward across front (+x) -> peaks horizontally -> follows through high-front!
  anims.atk1 = [
    { bX: -4, bY: 1, tR: -0.18, lL: -0.18, lR: 0.24, swX: -4,  swY: -41, swA: -2.25, len: 70, front: false, smear: null },
    { bX: -2, bY: 2, tR: -0.10, lL: -0.26, lR: 0.30, swX: -6,  swY: -33, swA: 2.62,  len: 66, front: false, smear: [2.85, 2.05],  aM: 0.45 },
    { bX: 6,  bY: 1, tR: 0.14,  lL: -0.34, lR: 0.40, swX: 15,  swY: -32, swA: 0.54,  len: 68, front: true,  smear: [1.95, 0.54],  aM: 0.85 },
    { bX: 15, bY: 1, tR: 0.30,  lL: -0.46, lR: 0.52, swX: 23,  swY: -31, swA: 0.20,  len: 78, front: true,  smear: [1.35, 0.20],  aM: 0.95 },
    { bX: 18, bY: 0, tR: 0.36,  lL: -0.52, lR: 0.56, swX: 26,  swY: -33, swA: -0.06, len: 82, front: true,  smear: [0.85, -0.06], aM: 1.0, burst: true },
    { bX: 15, bY: 0, tR: 0.28,  lL: -0.44, lR: 0.48, swX: 22,  swY: -37, swA: -0.34, len: 76, front: true,  smear: null },
    { bX: 9,  bY: 0, tR: 0.16,  lL: -0.28, lR: 0.32, swX: 16,  swY: -39, swA: -0.44, len: 72, front: true,  smear: null },
    { bX: 4,  bY: 0, tR: 0.08,  lL: -0.16, lR: 0.20, swX: 13,  swY: -36, swA: -0.22, len: 68, front: true,  smear: null },
  ].map(f => renderPose(parts, {
    swordMode: 'drawn', twoHands: true, expr: 'angry',
    bodyX: f.bX, bodyY: f.bY, torsoRot: f.tR,
    legLRot: f.lL, legRRot: f.lR,
    cloakLRot: 0.28 + Math.max(0, f.tR) * 0.7, cloakLSx: 1.20,
    cloakRRot: 0.30,
    swordFront: f.front, swordX: f.swX, swordY: f.swY, swordAngle: f.swA,
    swordLen: f.len, swordW: 15, swordHandle: 20, swordBlur: !!f.smear,
  }, (dst, gx, gy, swX, swY) => {
    if (f.smear) drawCrescentArc(dst, swX, swY, f.len - 3, f.smear[0], f.smear[1], 13, SMEAR_CYAN, f.aM || 1, 1.02, 0.56);
    if (f.burst) {
      const tipX = swX + Math.cos(f.swA) * (f.len - 2), tipY = swY + Math.sin(f.swA) * (f.len - 2);
      drawStarburst(dst, tipX, tipY, 22, 4, [130, 232, 255]);
      drawSparks(dst, tipX, tipY, 11, 10, 24, [120, 224, 255]);
    }
  }));

  // 8. ATK2 (8 frames): EXACT copy of ATK1 reversed right-to-left (atk1[7..0])!
  // Same full 180-degree sweeping horizontal arc, poses, and blade reach — starting high-right, slamming across the front, and sweeping all the way through to the left!
  anims.atk2 = [
    { bX: 4,  bY: 0, tR: 0.08,  lL: -0.16, lR: 0.20, swX: 13, swY: -36, swA: -0.22, len: 68, front: true,  smear: null },
    { bX: 9,  bY: 0, tR: 0.16,  lL: -0.28, lR: 0.32, swX: 16, swY: -39, swA: -0.44, len: 72, front: true,  smear: null },
    { bX: 15, bY: 0, tR: 0.28,  lL: -0.44, lR: 0.48, swX: 22, swY: -37, swA: -0.34, len: 76, front: true,  smear: null },
    { bX: 18, bY: 0, tR: 0.36,  lL: -0.52, lR: 0.56, swX: 26, swY: -33, swA: -0.06, len: 82, front: true,  smear: [-0.85, -0.06], aM: 1.0, burst: true },
    { bX: 15, bY: 1, tR: 0.30,  lL: -0.46, lR: 0.52, swX: 23, swY: -31, swA: 0.20,  len: 78, front: true,  smear: [0.20, 1.12],   aM: 0.95 },
    { bX: 6,  bY: 1, tR: 0.14,  lL: -0.34, lR: 0.40, swX: 15, swY: -32, swA: 0.54,  len: 68, front: true,  smear: [0.54, 1.80],   aM: 0.88 },
    { bX: -2, bY: 2, tR: -0.10, lL: -0.26, lR: 0.30, swX: -6, swY: -33, swA: 2.62,  len: 66, front: false, smear: [0.85, 2.62],   aM: 0.72 },
    { bX: -4, bY: 1, tR: -0.18, lL: -0.18, lR: 0.24, swX: -4, swY: -41, swA: -2.25, len: 70, front: false, smear: null },
  ].map(f => renderPose(parts, {
    swordMode: 'drawn', twoHands: true, expr: 'angry',
    bodyX: f.bX, bodyY: f.bY, torsoRot: f.tR,
    legLRot: f.lL, legRRot: f.lR,
    cloakLRot: 0.28 + Math.max(0, f.tR) * 0.7, cloakLSx: 1.20,
    cloakRRot: 0.30,
    swordFront: f.front, swordX: f.swX, swordY: f.swY, swordAngle: f.swA,
    swordLen: f.len, swordW: 15, swordHandle: 20, swordBlur: !!f.smear,
  }, (dst, gx, gy, swX, swY) => {
    if (f.smear) drawCrescentArc(dst, swX, swY, f.len - 3, f.smear[0], f.smear[1], 13, SMEAR_CYAN, f.aM || 1, 1.02, 0.56);
    if (f.burst) {
      const tipX = swX + Math.cos(f.swA) * (f.len - 2), tipY = swY + Math.sin(f.swA) * (f.len - 2);
      drawStarburst(dst, tipX, tipY, 22, 4, [130, 232, 255]);
      drawSparks(dst, tipX, tipY, 11, 10, 24, [120, 224, 255]);
    }
  }));

  // 9. ATK3 (10 frames): VERTICAL OVERHEAD STRIKE!
  // Hoists sword high vertically overhead (leaving angry face 100% clear) -> slams straight vertically down with gold+violet crescent & impact flare!
  anims.atk3 = [
    { bX: -3, bY: 2,  tR: -0.08, lL: -0.25, lR: 0.22, swX: 16, swY: -54, swA: -1.68, front: false, glow: [186, 130, 255], gA: 0.18 },
    { bX: -5, bY: 0,  tR: -0.16, lL: -0.32, lR: 0.28, swX: 14, swY: -58, swA: -1.84, front: false, glow: [186, 130, 255], gA: 0.35 },
    { bX: -7, bY: -2, tR: -0.22, lL: -0.35, lR: 0.30, swX: 12, swY: -62, swA: -2.02, front: false, glow: [255, 206, 98],  gA: 0.55 },
    { bX: -2, bY: -3, tR: -0.06, lL: -0.20, lR: 0.26, swX: 18, swY: -56, swA: -1.32, front: false, glow: [255, 220, 118], gA: 0.78, smear1: [-2.12, -1.18] },
    { bX: 6,  bY: -1, tR: 0.18,  lL: -0.30, lR: 0.40, swX: 23, swY: -42, swA: -0.42, front: true,  glow: [255, 226, 128], gA: 0.90, smear1: [-1.88, -0.32], smear2: [-1.68, -0.40] },
    { bX: 14, bY: 5,  tR: 0.42,  lL: -0.58, lR: 0.58, swX: 25, swY: -22, swA: 0.36,  front: true,  glow: [255, 232, 148], gA: 0.95, smear1: [-1.48, 0.50], smear2: [-1.28, 0.42], burst: true },
    { bX: 16, bY: 6,  tR: 0.44,  lL: -0.60, lR: 0.62, swX: 24, swY: -21, swA: 0.42,  front: true,  glow: [186, 130, 255], gA: 0.55, smear1: [-0.62, 0.54], aM: 0.65 },
    { bX: 12, bY: 5,  tR: 0.36,  lL: -0.50, lR: 0.52, swX: 22, swY: -23, swA: 0.40,  front: true,  glow: [186, 130, 255], gA: 0.25 },
    { bX: 6,  bY: 3,  tR: 0.22,  lL: -0.32, lR: 0.34, swX: 18, swY: -26, swA: 0.32,  front: true,  glow: null, gA: 0 },
    { bX: 2,  bY: 1,  tR: 0.08,  lL: -0.14, lR: 0.16, swX: 16, swY: -30, swA: 0.22,  front: true,  glow: null, gA: 0 },
  ].map((f, i) => renderPose(parts, {
    swordMode: 'drawn', twoHands: true, expr: 'angry',
    bodyX: f.bX, bodyY: f.bY, torsoRot: f.tR,
    legLRot: f.lL, legRRot: f.lR,
    cloakLRot: 0.32 + Math.max(0, f.tR) * 0.7, cloakLSx: 1.24,
    cloakRRot: 0.28,
    swordFront: f.front, swordX: f.swX, swordY: f.swY, swordAngle: f.swA,
    swordLen: 82, swordW: 16, swordHandle: 20,
    swordGlow: f.glow, swordGlowA: f.gA, swordBlur: !!f.smear1,
  }, (dst, gx, gy, swX, swY) => {
    if (f.smear2) drawCrescentArc(dst, gx + 10, gy - 34, 86, f.smear2[0], f.smear2[1], 11, SMEAR_VIOLET, 0.85, 0.92, 1.08);
    if (f.smear1) drawCrescentArc(dst, gx + 10, gy - 34, 76, f.smear1[0], f.smear1[1], 16, SMEAR_GOLD, f.aM || 1, 0.92, 1.08);
    if (f.burst) {
      const tipX = swX + Math.cos(f.swA) * 78, tipY = swY + Math.sin(f.swA) * 78;
      drawStarburst(dst, tipX - 4, tipY, 28, 6, [255, 224, 108]);
      drawSparks(dst, tipX - 4, tipY, 23, 14, 34, [210, 150, 255]);
    }
  }));

  // 10. UPPERCUT (8 frames): EXACT Cloud Up-Air (SSBU CloudUAir.gif) pose progression!
  // F0-F1: Crouched wind-up holding Buster Sword flat horizontally across waist/chest.
  // F2: Explosive lift driving horizontal sword up past head.
  // F3-F5: Iconic vertical jump w/ tucked left knee & straight right leg, BOTH arms thrust up in V-brace holding Buster Sword flat overhead!
  // F6-F7: Clean lowering descent back to battle stance.
  anims.hero_uppercut = [
    { bX: -1, bY: 3,   tR: 0.26,  hY: 3, swX: -10, swY: -24, swA: 0.12,  len: 68, over: false, glow: null, gA: 0, smear: false, burst: false,
      cL: 0.42, cR: 0.22, legs: { lThigh: -0.78, lShin: 1.05, rThigh: -0.58, rShin: 0.92, rearRight: false } },
    { bX: 0,  bY: 1,   tR: 0.18,  hY: 2, swX: -12, swY: -36, swA: 0.04,  len: 68, over: false, glow: [190, 232, 255], gA: 0.30, smear: false, burst: false,
      cL: 0.30, cR: 0.32, legs: { lThigh: -0.52, lShin: 0.85, rThigh: -0.18, rShin: 0.42, rearRight: false } },
    { bX: 0,  bY: -6,  tR: 0.04,  hY: 3, swX: -12, swY: -66, swA: -0.06, len: 70, over: true,  glow: [170, 230, 255], gA: 0.58, smear: 'rise', burst: false,
      cL: 0.18, cR: 0.48, legs: { lThigh: -0.92, lShin: 1.15, rThigh: 0.04,  rShin: 0.08, rearRight: false } },
    { bX: 0,  bY: -12, tR: -0.04, hY: 3, swX: -12, swY: -76, swA: -0.12, len: 72, over: true,  glow: [235, 250, 255], gA: 0.92, smear: 'peak', burst: true,
      cL: 0.08, cR: 0.62, legs: { lThigh: -1.16, lShin: 1.38, rThigh: 0.06,  rShin: 0.05, rearRight: false } },
    { bX: 0,  bY: -14, tR: -0.05, hY: 3, swX: -12, swY: -78, swA: -0.17, len: 70, over: true,  glow: [185, 236, 255], gA: 0.68, smear: 'hold', burst: false,
      cL: 0.04, cR: 0.72, legs: { lThigh: -1.18, lShin: 1.40, rThigh: 0.05,  rShin: 0.06, rearRight: false } },
    { bX: 0,  bY: -11, tR: -0.03, hY: 3, swX: -12, swY: -76, swA: -0.22, len: 70, over: true,  glow: [140, 212, 255], gA: 0.36, smear: false, burst: false,
      cL: 0.10, cR: 0.66, legs: { lThigh: -1.04, lShin: 1.24, rThigh: 0.06,  rShin: 0.08, rearRight: false } },
    { bX: 1,  bY: -6,  tR: 0.05,  hY: 2, swX: -8,  swY: -68, swA: -0.46, len: 68, over: true,  glow: [120, 202, 255], gA: 0.16, smear: false, burst: false,
      cL: 0.18, cR: 0.50, legs: { lThigh: -0.72, lShin: 0.88, rThigh: 0.10,  rShin: 0.18, rearRight: false } },
    { bX: 2,  bY: -1,  tR: 0.12,  hY: 1, swX: -6,  swY: -52, swA: -0.68, len: 66, over: false, glow: null, gA: 0, smear: false, burst: false,
      cL: 0.24, cR: 0.34, legs: { lThigh: -0.34, lShin: 0.44, rThigh: 0.18,  rShin: 0.22, rearRight: false } },
  ].map((f) => renderPose(parts, {
    swordMode: 'drawn', twoHands: true, expr: 'angry',
    cloudUAir: true, cloudUAirOverhead: f.over, cloudBraceU: 29,
    bodyX: f.bX, bodyY: f.bY, torsoRot: f.tR, headY: f.hY,
    artLegs: f.legs,
    cloakLRot: f.cL, cloakLSx: 1.05,
    cloakRRot: f.cR,
    swordFront: true, swordX: f.swX, swordY: f.swY, swordAngle: f.swA,
    swordLen: f.len, swordW: 15, swordHandle: 18,
    swordGlow: f.glow, swordGlowA: f.gA, swordBlur: !!f.smear,
  }, (dst, gx, gy, swX, swY) => {
    if (f.smear) {
      const midX = swX + Math.cos(f.swA) * (f.len * 0.52);
      const midY = swY + Math.sin(f.swA) * (f.len * 0.52);
      const aM = f.smear === 'peak' ? 1.0 : f.smear === 'hold' ? 0.58 : 0.72;
      // Wide upward-sweeping horizontal crescent rising right off the flat overhead blade edge!
      drawCrescentArc(dst, midX, midY + 12, f.len * 0.58, -2.65, -0.45, f.smear === 'peak' ? 14 : 10, SMEAR_CYAN, aM, 1.08, 0.48);
      if (f.smear === 'peak') {
        // Vertical upward motion speed lines shooting straight above the Buster Sword edge
        for (let s = -24; s <= 32; s += 8) {
          const lx = Math.round(midX + s);
          const baseLy = Math.round(midY - 8 + s * Math.sin(f.swA) * 0.6);
          const h = 10 + ((Math.abs(s * 7) % 11));
          for (let k = 0; k < h; k++) {
            const al = Math.round((1 - k / h) * 215);
            setPx(dst, lx, baseLy - k, 224, 248, 255, al);
          }
        }
      }
    }
    if (f.burst) {
      const bTipX = swX + Math.cos(f.swA) * (f.len * 0.65);
      const bTipY = swY + Math.sin(f.swA) * (f.len * 0.65) - 6;
      drawStarburst(dst, bTipX, bTipY, 20, 4, [196, 244, 255]);
      drawSparks(dst, bTipX, bTipY, 23, 10, 24, [120, 226, 255]);
    }
  }));

  // 11. PLUNGE (6 frames): Full 360° spinning mid-air flip cleave w/ angry face & both hands holding hilt!
  anims.plunge = Array.from({ length: 6 }, (_, i) => {
    const rot = (i / 6) * Math.PI * 2;
    return renderPose(parts, {
      swordMode: 'drawn', twoHands: true, expr: 'angry',
      bodyY: -10,
      torsoRot: 0.28,
      legLRot: -0.52, legRRot: 0.45,
      cloakLRot: 0.38, cloakLSx: 1.12,
      swordFront: true, swordX: 16, swordY: -34, swordAngle: 0.42,
      swordLen: 70, swordW: 14, swordHandle: 20,
      swordGlow: [110, 224, 255], swordGlowA: 0.65, swordBlur: true,
      fullRot: rot,
    }, (dst) => {
      const a0 = rot - 1.35, a1 = rot + 0.55;
      drawCrescentArc(dst, BASE_AX, BASE_AY - 48, 70, a0, a1, 13, SMEAR_CYAN, 0.92);
      if (i % 2 === 1) drawSparks(dst, BASE_AX + Math.cos(a1) * 68, BASE_AY - 48 + Math.sin(a1) * 68, i * 9, 6, 18, [120, 228, 255]);
    });
  });

  // 12. DASH (3 frames): SHADOW IMAGE TRAILS ONLY (ZERO LINES!), picture shoulder-rest stance!
  anims.dash = [
    { bX: 0, bY: 3, tR: 0.34, cS: 1.24, g1: 11, g2: 22 },
    { bX: 6, bY: 4, tR: 0.40, cS: 1.34, g1: 16, g2: 30 },
    { bX: 3, bY: 3, tR: 0.28, cS: 1.16, g1: 12, g2: 23 },
  ].map((f, i) => {
    // First render raw pose silhouette onto un-trimmed canvas so shadow clones match EXACT pose!
    const poseCfg = {
      swordMode: 'rest',
      bodyX: f.bX, bodyY: f.bY, torsoRot: f.tR,
      headX: 4, headY: 1, headRot: -0.16,
      legLRot: -0.58, legLX: -5, legRRot: 0.52, legRX: 4,
      armIronRot: 0.55,
      cloakLRot: 0.46, cloakLX: -1, cloakLSx: f.cS, cloakRRot: 0.42,
      skipTrim: true,
    };
    const poseBuf = renderPose(parts, poseCfg);
    const out = makeBuf(FW, FH);
    // Composite TWO crisp dark-indigo/violet shadow silhouette afterimages behind hero (NO lines!)
    blendTintedBuf(out, poseBuf, -f.g2, 0, [112, 82, 212], 0.38);
    blendTintedBuf(out, poseBuf, -f.g1, 0, [156, 114, 248], 0.62);
    blendBuf(out, poseBuf, 0, 0, 1);
    const trimmed = tightTrim(out, 1);
    return {
      buf: trimmed.buf,
      ax: BASE_AX - trimmed.offX,
      ay: BASE_AY - trimmed.offY,
    };
  });

  // 13. SPELL (8 frames): HANDS-ONLY ARCANE CAST! (Sword remains slung safely behind back/shoulder!)
  // Frames 0-2: pull both hands back gathering glowing cyan mana sphere; 3-5: thrust both hands forward blasting magic burst; 6-7: follow-through!
  anims.spell = [
    { bX: -4, bY: 2,  tR: -0.14, hLX: 4,  hLY: -32, hRX: 10, hRY: -28, orbR: 5,  ring: false, burst: false },
    { bX: -6, bY: 1,  tR: -0.18, hLX: 2,  hLY: -33, hRX: 8,  hRY: -28, orbR: 8,  ring: false, burst: false },
    { bX: -6, bY: 0,  tR: -0.16, hLX: 4,  hLY: -34, hRX: 10, hRY: -29, orbR: 11, ring: true,  burst: false },
    { bX: 6,  bY: -1, tR: 0.22,  hLX: 24, hLY: -34, hRX: 28, hRY: -30, orbR: 13, ring: true,  burst: true  },
    { bX: 10, bY: 0,  tR: 0.28,  hLX: 27, hLY: -35, hRX: 31, hRY: -31, orbR: 14, ring: true,  burst: true  },
    { bX: 8,  bY: 1,  tR: 0.24,  hLX: 25, hLY: -34, hRX: 29, hRY: -30, orbR: 10, ring: true,  burst: false },
    { bX: 4,  bY: 1,  tR: 0.14,  hLX: 20, hLY: -33, hRX: 24, hRY: -29, orbR: 6,  ring: false, burst: false },
    { bX: 1,  bY: 0,  tR: 0.06,  hLX: 14, hLY: -32, hRX: 18, hRY: -29, orbR: 3,  ring: false, burst: false },
  ].map((f, i) => renderPose(parts, {
    swordMode: 'hands',
    expr: 'angry',
    bodyX: f.bX, bodyY: f.bY, torsoRot: f.tR,
    legLRot: f.tR > 0 ? -0.35 : -0.22,
    legRRot: f.tR > 0 ? 0.38 : 0.22,
    cloakLRot: 0.22 + (i >= 3 && i <= 5 ? 0.20 : 0), cloakLSx: 1.18,
    castHandLX: f.hLX, castHandLY: f.hLY,
    castHandRX: f.hRX, castHandRY: f.hRY,
  }, (dst, gx, gy) => {
    const ox = gx + (f.hLX + f.hRX) * 0.5 + (f.burst ? 8 : 2);
    const oy = gy + (f.hLY + f.hRY) * 0.5;
    if (f.ring) {
      drawArcaneRing(dst, ox + (f.burst ? 6 : 0), oy, f.burst ? 12 : 9, f.burst ? 22 : 15, [86, 208, 255]);
    }
    if (f.orbR > 0) {
      drawArcaneOrb(dst, ox, oy, f.orbR, [72, 198, 255]);
    }
    if (f.burst) {
      drawCrescentArc(dst, gx + 18, gy - 32, 34 + i * 4, -0.78, 0.78, 9, SMEAR_SPELL, 0.92, 0.95, 1);
      drawStarburst(dst, ox + 12, oy, 22, 5, [92, 218, 255]);
      drawSparks(dst, ox + 10, oy, 41 + i, 12, 26, [92, 218, 255]);
    }
  }));

  // 14. HURT (3 frames): Expressive knockback recoil + wincing headHurt + staggering articulated legs!
  anims.hurt = [
    { bX: -7,  bY: -2, tR: -0.28, hR: -0.20, rT: 0.48, rS: 0.12, lT: -0.35, lS: -0.45, shA: -0.78, elA: -0.15, cL: -0.35, cR: -0.22, expr: 'hurt' },
    { bX: -12, bY: 0,  tR: -0.36, hR: -0.26, rT: 0.56, rS: 0.22, lT: -0.42, lS: -0.58, shA: -1.05, elA: -0.40, cL: -0.48, cR: -0.30, expr: 'hurt' },
    { bX: -5,  bY: 2,  tR: -0.16, hR: -0.12, rT: 0.28, rS: 0.04, lT: -0.22, lS: -0.26, shA: -0.45, elA: 0.25,  cL: -0.16, cR: -0.10, expr: 'normal' },
  ].map(f => renderPose(parts, {
    swordMode: 'rest',
    bodyX: f.bX, bodyY: f.bY, torsoRot: f.tR,
    headX: -2, headRot: f.hR, expr: f.expr,
    artLegs: { rThigh: f.rT, rShin: f.rS, lThigh: f.lT, lShin: f.lS, rearRight: false },
    runArmIron: { shAng: f.shA, elAng: f.elA },
    armBanRot: -0.12,
    cloakLRot: f.cL, cloakLX: -1, cloakRRot: f.cR,
  }));

  // 15. DIE (4 frames): Stagger -> Drop to knees -> Crumple forward -> Lying flat DEAD on floor (no leg sticking up!)
  anims.die = [
    // F0: Stagger recoil
    renderPose(parts, {
      swordMode: 'rest', expr: 'hurt',
      bodyX: -6, bodyY: 0, torsoRot: -0.24, headX: -2, headRot: -0.18,
      artLegs: { rThigh: 0.42, rShin: 0.08, lThigh: -0.34, lShin: -0.45, rearRight: false },
      runArmIron: { shAng: -0.68, elAng: -0.10 },
      cloakLRot: -0.26, cloakRRot: -0.18,
    }),
    // F1: Collapse onto armored knees, hands gripping forward blade
    renderPose(parts, {
      swordMode: 'drawn', twoHands: true, expr: 'hurt',
      bodyX: -2, bodyY: 12, torsoRot: 0.34, headX: 2, headY: 2, headRot: 0.24,
      artLegs: { rThigh: 0.72, rShin: -1.42, lThigh: 0.48, lShin: -1.48, rearRight: false },
      cloakLRot: 0.25, cloakRRot: 0.20,
      swordFront: true, swordX: 18, swordY: -24, swordAngle: 0.14,
      swordLen: 64, swordW: 13, swordHandle: 18,
    }),
    // F2: Crumpling face-forward onto floor
    renderPose(parts, {
      swordMode: 'drawn', twoHands: true, expr: 'dead',
      bodyX: 2, bodyY: 19, torsoRot: 0.92, headX: 12, headY: 10, headRot: 0.42,
      artLegs: { rThigh: -1.18, rShin: -1.36, lThigh: -1.28, lShin: -1.44, rearRight: false },
      cloakLRot: 0.65, cloakLX: -1, cloakLY: 6, cloakRRot: 0.45,
      swordFront: true, swordX: 22, swordY: -12, swordAngle: 0.05,
      swordLen: 64, swordW: 13, swordHandle: 18,
    }),
    // F3: Lying completely DEAD & FLAT on the floor (both legs flat along ground line gy, head clearly resting on floor above blade!)
    (() => {
      const f = makeBuf(FW, FH);
      const gx = BASE_AX, gy = BASE_AY;
      // 1. Tattered dark cape spread flat on the floor (clean arm-free cape!)
      drawRotated(f, parts.cloakLeftClean, 23, 8, gx - 20, gy - 8, 1.38, 1.05, 0.72);
      drawRotated(f, parts.cloakRightClean, 2, 4, gx + 2, gy - 6, 1.48, 0.85, 0.72);
      // 2. Dragonslayer dropped horizontally flat on the ground beside/under his chest
      drawDragonslayer(f, gx + 14, gy - 3, 0.03, { len: 64, bladeW: 12, handleLen: 18 });
      // 3. Both articulated legs stretched horizontally FLAT along the floor (gy - 6 -> boots flush at gy!)
      drawArmoredLeg(f, gx - 18, gy - 7, -1.52, -1.56, true);
      drawArmoredLeg(f, gx - 14, gy - 6, -1.48, -1.52, false);
      // 4. Clean arm-free armored torso slumped flat on the floor
      drawRotated(f, parts.torsoNoRightArm, 14, 21, gx - 12, gy - 10, 1.46, 1, 1);
      // 5. Head slumped onto floor with peaceful closed eyes (drawn cleanly OVER sword/floor!)
      drawRotated(f, parts.headDead, 22, 39, gx + 18, gy - 14, 1.24, 1, 1);
      // 6. Limp outstretched bandaged arm resting over dropped hilt
      drawArmToGrip(f, gx + 4, gy - 10, gx + 14, gy - 4, 0.03, true);
      // Trim any sub-floor dark cape tips cleanly at gy + 1 so dead body rests flush on floor!
      for (let y = gy + 2; y < f.h; y++) {
        for (let x = 0; x < f.w; x++) f.data[(y * f.w + x) * 4 + 3] = 0;
      }
      const tr = tightTrim(f, 1);
      return { buf: tr.buf, ax: BASE_AX - tr.offX, ay: BASE_AY - tr.offY };
    })(),
  ];

  // 16. CHARGE STANCE (5 frames): Exact idle animation & shoulder-slung Buster Sword with his angry charge face + pulsing charge sparks!
  anims.hero_charge = Array.from({ length: 5 }, (_, i) => {
    const ph = (i / 5) * Math.PI * 2;
    const breath = Math.sin(ph);
    const sparkCols = [[140, 224, 255], [255, 226, 118], [255, 246, 186], [255, 214, 96], [160, 232, 255]];
    const gC = sparkCols[i % sparkCols.length];
    return renderPose(parts, {
      swordMode: 'rest',
      idleOriginal: true,
      bodyY: Math.round(breath * 0.8),
      headY: Math.round(Math.sin(ph - 0.5) * 0.8),
      expr: 'angry',
      torsoRot: breath * 0.015,
      cloakLRot: Math.sin(ph - 0.8) * 0.07,
      cloakLSx: 1 + Math.sin(ph) * 0.03,
      cloakRRot: Math.sin(ph + 0.6) * 0.06,
      armIronRot: breath * 0.03,
      armBanY: Math.round(breath * 0.4),
    }, (dst, gx, gy) => {
      // Subtle pulsing charge sparks orbiting the hero & resting shoulder sword tip
      const sx = gx - 24, sy = gy - 54;
      drawSparks(dst, sx, sy, i * 23 + 9, 4 + (i % 3) * 2, 16 + (i === 2 ? 6 : 0), gC);
      if (i === 2 || i === 3) drawStarburst(dst, sx + 2, sy - 2, i === 2 ? 12 : 9, 2, [255, 244, 178]);
    });
  });

  // 17. FORWARD SMASH (9 frames): ONE massive, weighty Cloud F-Smash swing (NOT a combo)!
  // F0-F3: dramatic rear coil wind-up -> F4: overhead release sweep ->
  // F5: HUGE single horizontal forward lunge slam -> F6-F7: low wide-lunge follow-through hold -> F8: clean recover!
  anims.hero_fsmash = [
    // F0: Step back, start pulling sword down off shoulder
    { bX: -2, bY: 3, tR: 0.16,  swX: 4,  swY: -30, swA: 0.24,  len: 70, front: true,  glow: [255, 218, 108], gA: 0.44,
      legs: { lThigh: -0.36, lShin: 0.48, rThigh: 0.36, rShin: 0.12, rearRight: false } },
    // F1: Sweep sword low behind waist/legs (clears ground cleanly!)
    { bX: -5, bY: 2, tR: -0.06, swX: -6, swY: -33, swA: 2.84,  len: 70, front: false, glow: [255, 214, 98],  gA: 0.68,
      legs: { lThigh: -0.26, lShin: 0.34, rThigh: 0.28, rShin: 0.10, rearRight: false } },
    // F2: Pull blade high behind left shoulder
    { bX: -8, bY: 1, tR: -0.24, swX: -5, swY: -42, swA: -2.38, len: 74, front: false, glow: [255, 232, 128], gA: 0.88,
      legs: { lThigh: -0.20, lShin: 0.20, rThigh: 0.34, rShin: 0.10, rearRight: false } },
    // F3: Peak tension rear coil overhead-back
    { bX: -10, bY: 2, tR: -0.30, swX: -4, swY: -46, swA: -1.94, len: 76, front: false, glow: [255, 246, 178], gA: 1.0,
      burst: 'coil',
      legs: { lThigh: -0.30, lShin: 0.32, rThigh: 0.44, rShin: 0.16, rearRight: false } },
    // F4: Explosive release whipping over head!
    { bX: 7,  bY: 1, tR: 0.22,  swX: 14, swY: -42, swA: -0.62, len: 82, front: true,  glow: [255, 224, 112], gA: 0.96,
      smear1: [-1.96, -0.62], sCol1: SMEAR_GOLD,
      legs: { lThigh: -0.60, lShin: 0.24, rThigh: 0.68, rShin: 0.42, rearRight: false } },
    // F5: ONE HUGE explosive horizontal-forward smash lunge!
    { bX: 16, bY: 4, tR: 0.40,  swX: 24, swY: -30, swA: 0.06,  len: 88, front: true,  glow: [255, 246, 182], gA: 1.0,
      smear2: [-1.52, 0.06], sCol2: SMEAR_CYAN, smear1: [-2.12, 0.06], sCol1: SMEAR_GOLD, burst: 'smash',
      legs: { lThigh: -0.94, lShin: 0.40, rThigh: 0.90, rShin: 0.68, rearRight: false } },
    // F6: Heavy ground-skimming wide-lunge follow-through!
    { bX: 17, bY: 7, tR: 0.42,  swX: 22, swY: -25, swA: 0.10,  len: 82, front: true,  glow: [255, 222, 108], gA: 0.72,
      smear1: [-0.95, 0.10], sCol1: SMEAR_GOLD, burst: 'follow',
      legs: { lThigh: -1.04, lShin: 0.52, rThigh: 0.92, rShin: 0.82, rearRight: false } },
    // F7: Iconic wide low lunge hold (CloudFSmash.gif ending pose!)
    { bX: 16, bY: 7, tR: 0.38,  swX: 20, swY: -25, swA: 0.11,  len: 74, front: true,  glow: [255, 196, 68],  gA: 0.34,
      legs: { lThigh: -1.00, lShin: 0.50, rThigh: 0.88, rShin: 0.78, rearRight: false } },
    // F8: Clean rise back to ready stance
    { bX: 8,  bY: 3, tR: 0.20,  swX: 14, swY: -29, swA: 0.12,  len: 70, front: true,  glow: null, gA: 0,
      legs: { lThigh: -0.48, lShin: 0.34, rThigh: 0.48, rShin: 0.22, rearRight: false } },
  ].map((f) => renderPose(parts, {
    swordMode: 'drawn', twoHands: true, expr: 'angry',
    bodyX: f.bX, bodyY: f.bY, torsoRot: f.tR, headY: f.bY >= 6 ? 2 : 0,
    artLegs: f.legs,
    cloakLRot: 0.34 + Math.max(0, f.tR) * 0.75, cloakLSx: 1.26,
    cloakRRot: 0.34,
    swordFront: f.front, swordX: f.swX, swordY: f.swY, swordAngle: f.swA,
    swordLen: f.len, swordW: 16, swordHandle: 20,
    swordGlow: f.glow, swordGlowA: f.gA, swordBlur: !!(f.smear1 || f.smear2),
  }, (dst, gx, gy, swX, swY) => {
    if (f.smear2) drawCrescentArc(dst, swX, swY, f.len - 2, f.smear2[0], f.smear2[1], 11, f.sCol2, 0.72, 1.04, 0.48);
    if (f.smear1) drawCrescentArc(dst, swX, swY, f.len - 2, f.smear1[0], f.smear1[1], f.burst === 'smash' ? 20 : f.burst === 'follow' ? 12 : 14, f.sCol1, 1.0, 1.05, f.burst === 'smash' ? 0.72 : 0.56);
    if (f.burst) {
      const tipX = swX + Math.cos(f.swA) * (f.len - 2), tipY = swY + Math.sin(f.swA) * (f.len - 2);
      if (f.burst === 'coil') {
        drawStarburst(dst, tipX, tipY, 18, 3, [255, 242, 168]);
        drawSparks(dst, tipX, tipY, 7, 8, 22, [255, 222, 108]);
      } else if (f.burst === 'smash') {
        drawStarburst(dst, tipX, tipY, 32, 6, [255, 248, 178]);
        drawSparks(dst, tipX, tipY, 41, 18, 38, [255, 198, 72]);
      } else if (f.burst === 'follow') {
        drawSparks(dst, tipX, tipY, 53, 10, 26, [255, 214, 96]);
      }
    }
  }));

  return anims;
}

// ────────────────────── SHELF PACKER & ATLAS WRITER ──────────────────────

function shelfPack(items, maxW = 2048, pad = 2) {
  const sorted = [...items].sort((a, b) => b.buf.h - a.buf.h || b.buf.w - a.buf.w);
  let x = pad, y = pad, rowH = 0, usedW = 0;
  const placed = [];
  for (const it of sorted) {
    if (x + it.buf.w + pad > maxW) {
      x = pad; y += rowH + pad; rowH = 0;
    }
    placed.push({ ...it, px: x, py: y });
    x += it.buf.w + pad;
    if (x > usedW) usedW = x;
    if (it.buf.h > rowH) rowH = it.buf.h;
  }
  const totalH = y + rowH + pad;
  const totalW = Math.min(maxW, Math.max(usedW, 64));
  const out = makeBuf(totalW, totalH);
  const meta = {};
  for (const p of placed) {
    blendBuf(out, p.buf, p.px, p.py, 1);
    if (!meta[p.key]) meta[p.key] = [];
    meta[p.key][p.idx] = {
      x: p.px, y: p.py, w: p.buf.w, h: p.buf.h,
      ax: Math.round(p.ax * 10) / 10,
      ay: Math.round(p.ay * 10) / 10,
    };
  }
  return { buf: out, meta };
}

async function extractNonHeroItems(atlasPath, metaPath, heroKeys) {
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  const { data, info } = await sharp(atlasPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const src = { w: info.width, h: info.height, data: new Uint8Array(data) };
  const items = [];
  for (const [k, frames] of Object.entries(meta)) {
    if (heroKeys.has(k)) continue;
    frames.forEach((f, idx) => {
      const buf = cropPart(src, f.x, f.y, f.x + f.w - 1, f.y + f.h - 1);
      items.push({ key: k, idx, buf, ax: f.ax, ay: f.ay });
    });
  }
  return items;
}

async function writeContactSheet(outPath, rows, bgRgb = [22, 20, 32]) {
  const cellW = 216, cellH = 152, labelW = 112;
  const maxCols = Math.max(...rows.map(r => r.frames.length));
  const W = labelW + maxCols * cellW;
  const H = rows.length * cellH;
  const cv = makeBuf(W, H);
  for (let i = 0; i < cv.data.length; i += 4) {
    cv.data[i] = bgRgb[0]; cv.data[i + 1] = bgRgb[1]; cv.data[i + 2] = bgRgb[2]; cv.data[i + 3] = 255;
  }
  rows.forEach((row, ri) => {
    const baseY = ri * cellH + 126;
    for (let x = labelW; x < W; x++) setPx(cv, x, baseY, 72, 82, 108, 255);
    row.frames.forEach((fr, ci) => {
      const axPos = labelW + ci * cellW + 108;
      blendBuf(cv, fr.buf, axPos - fr.ax, baseY - fr.ay, 1);
    });
  });
  await sharp(cv.data, { raw: { width: W, height: H, channels: 4 } }).png().toFile(outPath);
  console.log('Saved contact sheet:', outPath, `${W}x${H}`);
}

// ────────────────────────── MAIN PIPELINE ──────────────────────────

async function main() {
  console.log('Loading & cleaning source PNG:', SRC_PNG);
  const { masterBase, masterUltra, portraitBase, portraitUltra } = await loadCleanMaster();

  const partsBase = segmentParts(masterBase);
  const partsUltra = segmentParts(masterUltra);

  // Zoomed QA comparison of Normal vs Angry vs Hurt vs Dead heads so we inspect style consistency!
  const heads = [partsBase.head, partsBase.headAngry, partsBase.headHurt, partsBase.headDead];
  const hCmp = makeBuf(partsBase.head.w * 8 * heads.length + 12 * (heads.length - 1), partsBase.head.h * 8);
  for (let i = 0; i < hCmp.data.length; i += 4) { hCmp.data[i]=24; hCmp.data[i+1]=24; hCmp.data[i+2]=36; hCmp.data[i+3]=255; }
  heads.forEach((hBuf, hi) => {
    const ox = hi * (partsBase.head.w * 8 + 12);
    for (let y = 0; y < hBuf.h; y++) for (let x = 0; x < hBuf.w; x++) {
      const si = (y * hBuf.w + x) * 4;
      if (hBuf.data[si+3] > 0) {
        for (let dy=0; dy<8; dy++) for (let dx=0; dx<8; dx++) setPx(hCmp, ox + x*8+dx, y*8+dy, hBuf.data[si], hBuf.data[si+1], hBuf.data[si+2], 255);
      }
    }
  });
  await sharp(hCmp.data, { raw: { width: hCmp.w, height: hCmp.h, channels: 4 } }).png().toFile(path.join(QA_DIR, 'head_normal_vs_angry.png'));

  const animsBase = buildAllHeroAnims(partsBase);
  const animsUltra = buildAllHeroAnims(partsUltra);

  // 4x Zoomed QA strip of all 7 hero_parry frames matching CloudUSmash.gif
  const zFrames = animsBase.hero_parry;
  const zC = makeBuf(zFrames.length * 460, 420);
  for (let i = 0; i < zC.data.length; i += 4) { zC.data[i]=26; zC.data[i+1]=26; zC.data[i+2]=38; zC.data[i+3]=255; }
  zFrames.forEach((fr, fi) => {
    const baseOx = fi * 460 + 230;
    const baseOy = 360;
    for (let x = fi * 460; x < (fi + 1) * 460; x++) setPx(zC, x, baseOy, 84, 96, 128, 255);
    for (let y = 0; y < fr.buf.h; y++) for (let x = 0; x < fr.buf.w; x++) {
      const si = (y * fr.buf.w + x) * 4;
      if (fr.buf.data[si + 3] < 20) continue;
      for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) {
        setPx(zC, Math.round(baseOx - fr.ax * 4 + x * 4 + dx), Math.round(baseOy - fr.ay * 4 + y * 4 + dy),
          fr.buf.data[si], fr.buf.data[si + 1], fr.buf.data[si + 2], fr.buf.data[si + 3]);
      }
    }
  });
  await sharp(zC.data, { raw: { width: zC.w, height: zC.h, channels: 4 } }).png().toFile(path.join(QA_DIR, 'zoom_check.png'));

  await writeContactSheet(path.join(QA_DIR, 'guts_base_sheet1.png'), [
    { name: 'idle', frames: animsBase.idle },
    { name: 'run', frames: animsBase.run },
    { name: 'jump', frames: animsBase.jump },
    { name: 'hero_crouch', frames: animsBase.hero_crouch },
    { name: 'crouch_slash', frames: animsBase.crouch_slash },
    { name: 'hurt', frames: animsBase.hurt },
    { name: 'die', frames: animsBase.die },
  ]);
  await writeContactSheet(path.join(QA_DIR, 'guts_base_sheet2.png'), [
    { name: 'atk1', frames: animsBase.atk1 },
    { name: 'atk2', frames: animsBase.atk2 },
    { name: 'atk3', frames: animsBase.atk3 },
    { name: 'hero_uppercut', frames: animsBase.hero_uppercut },
    { name: 'plunge', frames: animsBase.plunge },
    { name: 'spell', frames: animsBase.spell },
    { name: 'hero_parry', frames: animsBase.hero_parry },
    { name: 'hero_charge', frames: animsBase.hero_charge },
    { name: 'hero_fsmash', frames: animsBase.hero_fsmash },
    { name: 'dash', frames: animsBase.dash },
  ]);
  await writeContactSheet(path.join(QA_DIR, 'guts_ultra_sheet.png'), [
    { name: 'idle', frames: animsUltra.idle },
    { name: 'atk1', frames: animsUltra.atk1 },
    { name: 'atk2', frames: animsUltra.atk2 },
    { name: 'atk3', frames: animsUltra.atk3 },
    { name: 'hero_uppercut', frames: animsUltra.hero_uppercut },
    { name: 'hero_charge', frames: animsUltra.hero_charge },
    { name: 'hero_fsmash', frames: animsUltra.hero_fsmash },
    { name: 'spell', frames: animsUltra.spell },
    { name: 'dash', frames: animsUltra.dash },
  ]);

  if (!APPLY) {
    console.log('Preview complete! Pass --apply to pack into assets/*.webp.');
    return;
  }

  const BASE_HERO_KEYS = new Set(['idle', 'run', 'jump', 'dash', 'spell', 'hurt', 'die', 'atk1', 'atk2', 'atk3', 'portrait']);
  const EXT_HERO_KEYS  = new Set(['hero_parry', 'hero_crouch', 'hero_uppercut', 'plunge', 'crouch_slash', 'hero_charge', 'hero_fsmash']);

  const baseItems = await extractNonHeroItems('assets/atlas.webp', 'assets/atlas_meta.json', BASE_HERO_KEYS);
  for (const k of BASE_HERO_KEYS) {
    if (k === 'portrait') {
      baseItems.push({ key: 'portrait', idx: 0, buf: portraitBase, ax: 48, ay: 48 });
      continue;
    }
    animsBase[k].forEach((fr, idx) => baseItems.push({ key: k, idx, buf: fr.buf, ax: fr.ax, ay: fr.ay }));
  }

  const extItems = await extractNonHeroItems('assets/atlas_ext.webp', 'assets/atlas_ext_meta.json', EXT_HERO_KEYS);
  for (const k of EXT_HERO_KEYS) {
    animsBase[k].forEach((fr, idx) => extItems.push({ key: k, idx, buf: fr.buf, ax: fr.ax, ay: fr.ay }));
  }

  const uiItems = [{ key: 'portrait', idx: 0, buf: portraitUltra, ax: 48, ay: 48 }];
  for (const k of [...BASE_HERO_KEYS, ...EXT_HERO_KEYS]) {
    if (k === 'portrait') continue;
    animsUltra[k].forEach((fr, idx) => uiItems.push({ key: k, idx, buf: fr.buf, ax: fr.ax, ay: fr.ay }));
  }

  const pBase = shelfPack(baseItems, 2048, 2);
  await sharp(pBase.buf.data, { raw: { width: pBase.buf.w, height: pBase.buf.h, channels: 4 } })
    .webp({ lossless: true }).toFile('assets/atlas.webp');
  await sharp(pBase.buf.data, { raw: { width: pBase.buf.w, height: pBase.buf.h, channels: 4 } })
    .png().toFile('assets/atlas.png');
  fs.writeFileSync('assets/atlas_meta.json', JSON.stringify(pBase.meta));
  console.log(`Wrote assets/atlas.webp (${pBase.buf.w}x${pBase.buf.h})`);

  const pExt = shelfPack(extItems, 2048, 2);
  await sharp(pExt.buf.data, { raw: { width: pExt.buf.w, height: pExt.buf.h, channels: 4 } })
    .webp({ lossless: true }).toFile('assets/atlas_ext.webp');
  await sharp(pExt.buf.data, { raw: { width: pExt.buf.w, height: pExt.buf.h, channels: 4 } })
    .png().toFile('assets/atlas_ext.png');
  fs.writeFileSync('assets/atlas_ext_meta.json', JSON.stringify(pExt.meta));
  console.log(`Wrote assets/atlas_ext.webp (${pExt.buf.w}x${pExt.buf.h})`);

  const pUI = shelfPack(uiItems, 2048, 2);
  await sharp(pUI.buf.data, { raw: { width: pUI.buf.w, height: pUI.buf.h, channels: 4 } })
    .webp({ lossless: true }).toFile('assets/atlas_hero_ui.webp');
  fs.writeFileSync('assets/atlas_hero_ui_meta.json', JSON.stringify(pUI.meta));
  console.log(`Wrote assets/atlas_hero_ui.webp (${pUI.buf.w}x${pUI.buf.h}) across ${Object.keys(pUI.meta).length} hero groups!`);
}

main().catch(err => { console.error(err); process.exit(1); });
