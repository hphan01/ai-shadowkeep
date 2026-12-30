// Procedural Pixel-Art Architectural Texture & Gothic Level Geometry Engine
// Generates cached 2px-texel pixel-art platforms, suspended gothic balconies & ladders,
// recessed stone floor sewer culverts, and carved gothic stone arch portals matched to every room biome.

export const BIOME_ARCH = {
  bridge: {
    stone: ['#0c0b12', '#1f1d2c', '#36344a', '#565470', '#8482a2'],
    mortar: '#08070d',
    wood: ['#1e1410', '#3a271f', '#604233', '#8c6650'],
    iron: ['#12121a', '#262735', '#42455a', '#787e9b'],
    trim: '#958db2',
    moss: ['#192c21', '#2c4f37', '#487a52'],
    vine: true,
    mist: '142,154,208',
    glow: '220,136,168',
    style: 'stone',
  },
  courtyard: {
    stone: ['#0a0c14', '#1a202e', '#303a50', '#505e7c', '#7e90b2'],
    mortar: '#070910',
    wood: ['#1c1614', '#352924', '#58453a', '#866c58'],
    iron: ['#11151e', '#222a39', '#3d4b64', '#7086a8'],
    trim: '#8ca0c4',
    moss: ['#172e22', '#285239', '#427e54'],
    vine: true,
    rose: '#a82246',
    mist: '118,176,208',
    glow: '154,194,248',
    style: 'stone',
  },
  cathedral: {
    // Sampled directly from bg_cathedral.jpg cool slate-blue masonry & warm torch trim
    stone: ['#0b0d14', '#222732', '#3a4252', '#5b667a', '#8894a8'],
    mortar: '#07080d',
    wood: ['#21150f', '#42291b', '#6c442a', '#9c683f'],
    iron: ['#14161c', '#282c36', '#464d5c', '#7e889c'],
    trim: '#c49d64',
    moss: ['#242830', '#3a404a', '#5a6270'],
    mist: '152,162,192',
    glow: '246,190,108',
    style: 'cathedral',
  },
  catacombs: {
    stone: ['#080c0d', '#182224', '#2b3c3e', '#475e5e', '#748e8a'],
    mortar: '#050809',
    wood: ['#181c1a', '#2b3430', '#45544d', '#6b8076'],
    iron: ['#101516', '#212b2c', '#384846', '#677f78'],
    trim: '#748d8a',
    moss: ['#122b20', '#224f38', '#397c54'],
    mist: '92,196,158',
    glow: '122,216,178',
    style: 'crypt',
  },
  library: {
    // Sampled directly from bg_library.jpg warm taupe flagstones, carved mahogany & brass gold trim
    stone: ['#0d0a0a', '#261e1b', '#42352f', '#665349', '#947c6d'],
    mortar: '#080606',
    wood: ['#1c0f0c', '#3c2017', '#663826', '#98593a'],
    iron: ['#1a1310', '#3a2a1a', '#6a4d26', '#b88c42'],
    trim: '#c89e4e',
    moss: ['#2a1d28', '#44303e', '#684a5e'],
    mist: '164,124,228',
    glow: '198,144,248',
    style: 'library',
  },
  clocktower: {
    // Sampled directly from bg_clocktower.jpg charcoal-steel masonry & antique brass gears
    stone: ['#0a0b0f', '#1d2028', '#343a46', '#545d6e', '#828da0'],
    mortar: '#06070a',
    wood: ['#1c140e', '#3a2b1a', '#644a2a', '#9c7440'],
    iron: ['#111318', '#252932', '#444b58', '#7c8598'],
    trim: '#d4aa58',
    moss: ['#28241c', '#453d2b', '#6d6042'],
    mist: '192,166,114',
    glow: '250,208,116',
    style: 'clocktower',
  },
  sanctum: {
    stone: ['#0c070a', '#211319', '#3b212a', '#613742', '#945b65'],
    mortar: '#070406',
    wood: ['#1d0c0e', '#3d181b', '#66282c', '#9c4246'],
    iron: ['#160e12', '#2f1d24', '#52323c', '#8c5a66'],
    trim: '#cc8070',
    moss: ['#2c1018', '#4e1a28', '#79283c'],
    mist: '204,78,108',
    glow: '250,84,116',
    style: 'sanctum',
  },
};

function makeCanvas(w, h) {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  throw new Error('Canvas factory unavailable');
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hash2(x, y, seed = 17) {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function createPixelSurface(w, h, factory = makeCanvas) {
  const c = factory(w, h);
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  return { canvas: c, ctx: g, img, w, h, data: img.data };
}

function commitSurface(surf) {
  surf.ctx.putImageData(surf.img, 0, 0);
  return surf.canvas;
}

function setPx(surf, x, y, r, g, b, a = 255) {
  if (x < 0 || y < 0 || x >= surf.w || y >= surf.h) return;
  const idx = (y * surf.w + x) * 4;
  if (a >= 255) {
    surf.data[idx] = r; surf.data[idx + 1] = g; surf.data[idx + 2] = b; surf.data[idx + 3] = 255;
  } else if (a > 0) {
    const oa = surf.data[idx + 3] / 255;
    const na = a / 255;
    const outA = na + oa * (1 - na);
    if (outA > 0) {
      surf.data[idx]     = Math.round((r * na + surf.data[idx] * oa * (1 - na)) / outA);
      surf.data[idx + 1] = Math.round((g * na + surf.data[idx + 1] * oa * (1 - na)) / outA);
      surf.data[idx + 2] = Math.round((b * na + surf.data[idx + 2] * oa * (1 - na)) / outA);
      surf.data[idx + 3] = Math.round(outA * 255);
    }
  }
}

function texel(surf, tx, ty, rgb, alpha = 255) {
  const x0 = tx * 2, y0 = ty * 2;
  setPx(surf, x0, y0, rgb[0], rgb[1], rgb[2], alpha);
  setPx(surf, x0 + 1, y0, rgb[0], rgb[1], rgb[2], alpha);
  setPx(surf, x0, y0 + 1, rgb[0], rgb[1], rgb[2], alpha);
  setPx(surf, x0 + 1, y0 + 1, rgb[0], rgb[1], rgb[2], alpha);
}

function drawTexelStoneBlock(surf, tx, ty, tw, th, ramp, seed = 1, opts = {}) {
  const ink = hexToRgb(ramp[0]);
  const dk  = hexToRgb(ramp[1]);
  const md  = hexToRgb(ramp[2]);
  const lt  = hexToRgb(ramp[3]);
  const hi  = hexToRgb(ramp[4]);
  const blockTone = (hash2(tx, ty, seed) - 0.5) * 14;
  const chippedTL = !opts.noChip && hash2(tx, ty, seed + 5) > 0.72;
  const chippedTR = !opts.noChip && hash2(tx, ty, seed + 9) > 0.78;
  const crackX = tx + 2 + Math.floor(hash2(tx, ty, seed + 13) * Math.max(1, tw - 4));
  const hasCrack = !opts.noCrack && tw >= 5 && th >= 3 && hash2(tx, ty, seed + 19) > 0.42;

  for (let ly = 0; ly < th; ly++) {
    for (let lx = 0; lx < tw; lx++) {
      if ((chippedTL && lx === 0 && ly === 0) || (chippedTR && lx === tw - 1 && ly === 0)) continue;
      const gx = tx + lx, gy = ty + ly;
      const n = hash2(gx, gy, seed);
      let c;
      if (lx === 0 || ly === 0 || lx === tw - 1 || ly === th - 1) {
        if (ly === 0 && lx > 0 && lx < tw - 1) c = n > 0.35 ? hi : lt;
        else if (lx === 0 && ly > 0 && ly < th - 1) c = lt;
        else if (ly === th - 1) c = ink;
        else c = dk;
      } else if (ly === 1 && lx < tw - 2) {
        c = n > 0.42 ? lt : md;
      } else if (ly === th - 2 || lx === tw - 2) {
        c = n > 0.32 ? dk : md;
      } else {
        c = n > 0.76 ? lt : n < 0.24 ? dk : md;
      }
      if (hasCrack && ly > 0 && ly < th - 1 && Math.abs(gx - (crackX + (ly % 2))) === 0) c = dk;
      const r = Math.max(0, Math.min(255, Math.round(c[0] + blockTone + (n - 0.5) * 8)));
      const g = Math.max(0, Math.min(255, Math.round(c[1] + blockTone + (n - 0.5) * 8)));
      const b = Math.max(0, Math.min(255, Math.round(c[2] + blockTone + (n - 0.5) * 8)));
      texel(surf, gx, gy, [r, g, b], opts.alpha ?? 255);
    }
  }
}

function drawTexelWoodBeam(surf, tx, ty, tw, th, woodRamp, trimRgb, seed = 31) {
  const w0 = hexToRgb(woodRamp[0]);
  const w1 = hexToRgb(woodRamp[1]);
  const w2 = hexToRgb(woodRamp[2]);
  const w3 = hexToRgb(woodRamp[3]);
  for (let ly = 0; ly < th; ly++) {
    for (let lx = 0; lx < tw; lx++) {
      const gx = tx + lx, gy = ty + ly;
      const grain = Math.sin(lx * 0.45 + ly * 0.8 + hash2(gx >> 2, gy, seed) * 2.5);
      let c;
      if (ly === 0) c = w3;
      else if (ly === th - 1 || lx === 0 || lx === tw - 1) c = w0;
      else if (grain > 0.45) c = w3;
      else if (grain < -0.45) c = w1;
      else c = w2;
      if (ly === 2 && (lx % 6 === 2) && trimRgb) c = trimRgb;
      texel(surf, gx, gy, c);
    }
  }
}

function drawTexelIronGirder(surf, tx, ty, tw, th, ironRamp, brassRgb, seed = 43) {
  const i0 = hexToRgb(ironRamp[0]);
  const i1 = hexToRgb(ironRamp[1]);
  const i2 = hexToRgb(ironRamp[2]);
  const i3 = hexToRgb(ironRamp[3]);
  for (let ly = 0; ly < th; ly++) {
    for (let lx = 0; lx < tw; lx++) {
      const gx = tx + lx, gy = ty + ly;
      const n = hash2(gx, gy, seed);
      let c = n > 0.65 ? i2 : i1;
      if (ly === 0) c = brassRgb;
      else if (ly === 1) c = i3;
      else if (ly === th - 1) c = i0;
      else if ((lx % 7 === 3) && (ly === 3 || ly === th - 3)) c = brassRgb;
      else if ((lx % 7 === 3) && ly > 1 && ly < th - 1) c = i0;
      texel(surf, gx, gy, c);
    }
  }
}

// === CACHED PLATFORM SPRITES (BIOME x WIDTH) ===
const platformCache = new Map();

export function getPlatformSprite(bg, w, factory = makeCanvas) {
  const cw = Math.round(w);
  const key = `${bg}:${cw}`;
  if (platformCache.has(key)) return platformCache.get(key);

  const pal = BIOME_ARCH[bg] || BIOME_ARCH.cathedral;
  const padX = 8, topPad = 4, botPad = 24;
  const totalW = cw + padX * 2;
  const totalH = 22 + topPad + botPad;
  const surf = createPixelSurface(totalW, totalH, factory);
  const tx0 = Math.floor(padX / 2);
  const tw = Math.floor(cw / 2);
  const ty0 = Math.floor(topPad / 2);
  const ink = hexToRgb(pal.stone[0]);
  const trim = hexToRgb(pal.trim);
  const moss0 = hexToRgb(pal.moss[0]);
  const moss1 = hexToRgb(pal.moss[1]);
  const moss2 = hexToRgb(pal.moss[2]);

  if (pal.style === 'library') {
    drawTexelWoodBeam(surf, tx0 - 2, ty0, tw + 4, 4, pal.wood, trim, 71);
    drawTexelWoodBeam(surf, tx0, ty0 + 4, tw, 6, pal.wood, null, 93);
    for (let lx = 0; lx < tw + 2; lx++) texel(surf, tx0 - 1 + lx, ty0 + 3, trim);
    const bracketCount = Math.max(2, Math.floor(tw / 24));
    for (let i = 0; i < bracketCount; i++) {
      const bx = tx0 + 3 + Math.round((i * (tw - 10)) / Math.max(1, bracketCount - 1));
      for (let by = 0; by < 7; by++) {
        const bw = Math.max(2, 6 - Math.floor(by * 0.7));
        for (let dx = 0; dx < bw; dx++) {
          texel(surf, bx + dx, ty0 + 10 + by, (dx === 0 || by === 0) ? trim : hexToRgb(pal.wood[1]));
        }
      }
    }
  } else if (pal.style === 'clocktower') {
    drawTexelIronGirder(surf, tx0 - 1, ty0, tw + 2, 4, pal.iron, trim, 55);
    drawTexelIronGirder(surf, tx0, ty0 + 4, tw, 6, pal.iron, trim, 77);
    for (let bx = tx0 + 4; bx < tx0 + tw - 5; bx += 14) {
      for (let by = 0; by < 6; by++) {
        texel(surf, bx + Math.floor(by / 2), ty0 + 10 + by, hexToRgb(pal.iron[1]));
        texel(surf, bx + 4 - Math.floor(by / 2), ty0 + 10 + by, hexToRgb(pal.iron[2]));
      }
      texel(surf, bx + 2, ty0 + 15, trim);
    }
  } else {
    let cur = 0, idx = 0;
    while (cur < tw + 2) {
      const rem = tw + 2 - cur;
      const bw = rem <= 10 ? rem : Math.min(rem - 4, 8 + Math.floor(hash2(idx, 1, cw) * 8));
      drawTexelStoneBlock(surf, tx0 - 1 + cur, ty0, bw, 5, pal.stone, 100 + idx * 7);
      cur += bw;
      idx++;
    }
    let cur2 = 0, idx2 = 0;
    while (cur2 < tw) {
      const rem = tw - cur2;
      const bw = rem <= 11 ? rem : Math.min(rem - 4, 10 + Math.floor(hash2(idx2, 2, cw) * 9));
      drawTexelStoneBlock(surf, tx0 + cur2, ty0 + 5, bw, 6, pal.stone, 220 + idx2 * 11);
      for (let sx = 0; sx < bw; sx++) texel(surf, tx0 + cur2 + sx, ty0 + 5, ink);
      cur2 += bw;
      idx2++;
    }
    if (pal.style === 'cathedral' || pal.style === 'sanctum') {
      for (let lx = 1; lx < tw - 1; lx += 3) texel(surf, tx0 + lx, ty0 + 6, trim, 185);
    }
    const corbels = tw >= 56 ? [tx0 + 3, tx0 + Math.floor(tw / 2) - 3, tx0 + tw - 9] : [tx0 + 3, tx0 + tw - 9];
    for (const bx of corbels) {
      for (let by = 0; by < 7; by++) {
        const bw = Math.max(2, 6 - Math.floor(by * 0.65));
        const ox = Math.floor((6 - bw) / 2);
        for (let dx = 0; dx < bw; dx++) {
          const edge = (dx === 0 || dx === bw - 1 || by === 6);
          texel(surf, bx + ox + dx, ty0 + 11 + by, edge ? ink : (dx === 1 ? hexToRgb(pal.stone[3]) : hexToRgb(pal.stone[1])));
        }
      }
    }
    for (let lx = 2; lx < tw - 2; lx++) {
      const mh = hash2(lx, cw, 311);
      if ((pal.vine || pal.style === 'crypt') && mh > 0.68) {
        texel(surf, tx0 + lx, ty0 + 4, mh > 0.85 ? moss2 : moss1);
        if (mh > 0.82) texel(surf, tx0 + lx, ty0 + 5, moss0);
      }
      if (pal.vine && mh > 0.89) {
        const vLen = 3 + Math.floor(hash2(lx, 7, 401) * 5);
        for (let vy = 0; vy < vLen; vy++) texel(surf, tx0 + lx + (vy % 2), ty0 + 10 + vy, vy % 2 === 0 ? moss1 : moss0);
        if (pal.rose && mh > 0.94) texel(surf, tx0 + lx, ty0 + 11 + Math.floor(vLen * 0.5), hexToRgb(pal.rose));
      }
    }
  }

  for (let ly = 0; ly < 4; ly++) {
    const a = 95 - ly * 22;
    for (let lx = tx0 + 2; lx < tx0 + tw - 2; lx++) texel(surf, lx, ty0 + 11 + ly, ink, a);
  }

  const out = commitSurface(surf);
  platformCache.set(key, out);
  return out;
}

// === CACHED TEXTURED PATHWAY ARCHITECTURE SPRITES ===
const archSpriteCache = new Map();

// 1. SIDE GOTHIC PORTAL ARCHWAY (textured stone quoin pier + vaulted arch + shadowed stepped corridor!)
export function getSidePortalSprite(bg, side, boss = false, factory = makeCanvas) {
  const key = `side:${bg}:${side}:${boss ? 1 : 0}`;
  if (archSpriteCache.has(key)) return archSpriteCache.get(key);

  const pal = BIOME_ARCH[bg] || BIOME_ARCH.cathedral;
  const W = 92, H = 196;
  const surf = createPixelSurface(W, H, factory);
  const tw = W >> 1, th = H >> 1; // 46 x 98 texels
  const isRight = side === 'right';
  const ink = hexToRgb(pal.stone[0]);
  const dk  = hexToRgb(pal.stone[1]);
  const md  = hexToRgb(pal.stone[2]);
  const lt  = hexToRgb(pal.stone[3]);
  const hi  = hexToRgb(pal.stone[4]);
  const trim = boss ? [216, 52, 86] : hexToRgb(pal.trim);
  const ironDk = hexToRgb(pal.iron[1]);
  const ironHi = hexToRgb(pal.iron[3]);
  const glowRgb = (boss ? '255,54,96' : pal.glow).split(',').map(Number);

  const tunnelW = 20;
  const putSide = (tx, ty, rgb, a = 255) => {
    const mx = isRight ? (tw - 1 - tx) : tx;
    texel(surf, mx, ty, rgb, a);
  };

  // A. Deep Shadowed Receding Stone Tunnel (subtle stepped arch rings + faint atmospheric depth — zero solid neon/black block!)
  for (let ty = 12; ty < 95; ty++) {
    const archDy = Math.max(0, 34 - ty);
    const openLimit = ty < 34 ? Math.max(2, Math.round(tunnelW * Math.sqrt(Math.max(0, 1 - (archDy / 22) ** 1.7)))) : tunnelW;
    for (let tx = 0; tx < openLimit; tx++) {
      const depth = tx / Math.max(1, openLimit); // 0 outer void, 1 inner threshold
      const n = hash2(tx, ty, 501);
      const stepRing = Math.floor(tx / 5); // 3 recessed stone corridor rings!
      const brickRow = Math.floor((ty + stepRing) / 4);
      const isMortar = ((ty + stepRing) % 4 === 0) || ((tx + (brickRow % 2) * 3) % 5 === 0);
      const shade = 0.22 + depth * 0.52 + (stepRing === 3 ? 0.14 : 0);
      let r = Math.round((isMortar ? dk[0] * 0.42 : dk[0] * (0.70 + n * 0.26)) * shade);
      let g = Math.round((isMortar ? dk[1] * 0.42 : dk[1] * (0.70 + n * 0.26)) * shade);
      let b = Math.round((isMortar ? dk[2] * 0.42 : dk[2] * (0.70 + n * 0.26)) * shade);
      // Very subtle atmospheric mist in corridor (stronger & crimson ONLY for boss portals)
      const mistAmt = (1 - depth) * (boss ? 0.26 : 0.12);
      r = Math.min(255, Math.round(r + glowRgb[0] * mistAmt));
      g = Math.min(255, Math.round(g + glowRgb[1] * mistAmt));
      b = Math.min(255, Math.round(b + glowRgb[2] * mistAmt));
      putSide(tx, ty, [r, g, b], 246);
    }
  }

  // B. Raised Weathered Iron Portcullis Bars tucked high in the arch
  for (let px = 3; px <= 16; px += 4) {
    const archDy = Math.max(0, 34 - 20);
    const maxW = Math.round(tunnelW * Math.sqrt(Math.max(0, 1 - (archDy / 22) ** 1.7)));
    if (px >= maxW - 1) continue;
    for (let py = 18; py <= 28; py++) {
      putSide(px, py, (py > 25) ? ironHi : ironDk);
      if (px + 1 < maxW) putSide(px + 1, py, ink);
    }
    putSide(px, 29, ironHi);
    putSide(px, 30, ironHi);
  }
  for (let px = 1; px <= 17; px++) {
    putSide(px, 23, ironHi);
    putSide(px, 24, ironDk);
  }

  // C. Carved Gothic Pointed-Arch Voussoirs framing the upper doorway
  for (let ty = 4; ty <= 36; ty++) {
    const archDy = Math.max(0, 34 - ty);
    const innerR = ty < 34 ? Math.max(1, Math.round(tunnelW * Math.sqrt(Math.max(0, 1 - (archDy / 22) ** 1.7)))) : tunnelW;
    const outerR = innerR + (ty < 14 ? 9 : 7);
    for (let tx = innerR; tx <= Math.min(tw - 2, outerR); tx++) {
      const distRim = tx - innerR;
      const n = hash2(tx, ty, 603);
      const isJoint = ((ty + tx) % 5 === 0);
      let c = distRim === 0 ? lt : distRim === outerR - innerR ? ink : isJoint ? ink : (n > 0.6 ? lt : n < 0.25 ? dk : md);
      if (distRim === 1 && ty > 10 && hash2(tx, ty, 619) > 0.68) c = trim;
      const alpha = (tx >= outerR - 1) ? 165 : 255;
      putSide(tx, ty, c, alpha);
    }
  }

  // D. Textured Alternating Quoin Jamb Pillar + Softly Feathered Stone Plinth Base
  let qy = 36, qIdx = 0;
  while (qy < 91) {
    const bh = Math.min(91 - qy, 5 + (qIdx % 2));
    const bw = (qIdx % 2 === 0) ? 10 : 7;
    const startX = tunnelW - 1;
    for (let ly = 0; ly < bh; ly++) {
      for (let lx = 0; lx < bw; lx++) {
        const n = hash2(lx, qy + ly, 700 + qIdx);
        let c = md;
        if (ly === 0) c = lt;
        else if (ly === bh - 1 || lx === bw - 1) c = ink;
        else if (lx === 0) c = hi;
        else if (n > 0.74) c = lt;
        else if (n < 0.28) c = dk;
        const alpha = (lx === bw - 1) ? 170 : 255;
        putSide(startX + lx, qy + ly, c, alpha);
      }
    }
    qy += bh;
    qIdx++;
  }
  // Stepped molded column base plinth blending down onto the stone floor
  for (let ly = 91; ly < 95; ly++) {
    const pw = 12 + (ly - 91);
    for (let lx = 0; lx < pw; lx++) {
      const c = (ly === 91) ? hi : (ly === 94 || lx === pw - 1) ? ink : (lx === 0 ? lt : md);
      putSide(tunnelW - 2 + lx, ly, c, lx >= pw - 2 ? 170 : 255);
    }
  }

  // Threshold cobblestone step flush on groundY
  for (let tx = 0; tx < tunnelW + 14; tx++) {
    const n = hash2(tx, 95, 811);
    const fade = tx > tunnelW + 9 ? 150 : 255;
    putSide(tx, 94, tx % 5 === 0 ? dk : lt, fade);
    putSide(tx, 95, n > 0.5 ? md : dk, fade);
    putSide(tx, 96, ink, Math.min(fade, 165));
  }

  // E. Textured Wrought-Iron Wall Sconce on the stone jamb
  const sx = tunnelW + 7;
  for (let dy = 0; dy < 8; dy++) putSide(sx, 50 + dy, dy < 2 ? ironHi : ironDk);
  for (let dx = -2; dx <= 2; dx++) putSide(sx + dx, 50, ironHi);
  putSide(sx - 1, 51, ironDk); putSide(sx + 1, 51, ironDk);

  const out = commitSurface(surf);
  archSpriteCache.set(key, out);
  return out;
}

// 2. UP BALCONY CEILING VAULT + SUSPENSION CHAINS + TEXTURED TIMBER/IRON LADDER
export function getUpPortalSprite(bg, shaftH, boss = false, factory = makeCanvas) {
  const hPx = Math.max(80, Math.round(shaftH));
  const key = `up:${bg}:${hPx}:${boss ? 1 : 0}`;
  if (archSpriteCache.has(key)) return archSpriteCache.get(key);

  const pal = BIOME_ARCH[bg] || BIOME_ARCH.cathedral;
  const W = 160, H = hPx;
  const surf = createPixelSurface(W, H, factory);
  const tw = W >> 1, th = H >> 1;
  const cx = tw >> 1; // 40 texels
  const ink = hexToRgb(pal.stone[0]);
  const dk  = hexToRgb(pal.stone[1]);
  const md  = hexToRgb(pal.stone[2]);
  const lt  = hexToRgb(pal.stone[3]);
  const trim = boss ? [220, 56, 92] : hexToRgb(pal.trim);
  const wood0 = hexToRgb(pal.wood[0]);
  const wood1 = hexToRgb(pal.wood[1]);
  const wood2 = hexToRgb(pal.wood[2]);
  const wood3 = hexToRgb(pal.wood[3]);
  const ironDk = hexToRgb(pal.iron[1]);
  const ironHi = hexToRgb(pal.iron[3]);
  const glowRgb = (boss ? '255,58,98' : pal.glow).split(',').map(Number);

  // A. Textured Gothic Vaulted Stone Belfry Arch at ceiling (ty = 0 .. 22)
  const archHalf = 22;
  for (let ty = 0; ty < 22; ty++) {
    for (let tx = cx - archHalf; tx <= cx + archHalf; tx++) {
      const dx = Math.abs(tx - cx);
      const archCeilingY = Math.round((dx * dx) / 28);
      if (ty < archCeilingY) continue;
      const n = hash2(tx, ty, 901);
      const brickRow = Math.floor(ty / 3);
      const isMortar = (ty % 3 === 0) || ((tx + (brickRow % 2) * 3) % 6 === 0);
      const fadeY = 1 - Math.min(1, ty / 21);
      const base = isMortar ? dk : md;
      const shade = 0.34 + 0.38 * (1 - fadeY);
      const r = Math.min(255, Math.round(base[0] * shade + glowRgb[0] * fadeY * 0.24 + n * 8));
      const g = Math.min(255, Math.round(base[1] * shade + glowRgb[1] * fadeY * 0.24 + n * 8));
      const b = Math.min(255, Math.round(base[2] * shade + glowRgb[2] * fadeY * 0.24 + n * 8));
      texel(surf, tx, ty, [r, g, b], dx > archHalf - 2 ? 150 : 235);
    }
  }

  for (let ty = 0; ty < 20; ty++) {
    for (let tx = cx - 30; tx <= cx + 30; tx++) {
      const dx = Math.abs(tx - cx);
      const innerBoundary = Math.sqrt(Math.max(0, 17 * 17 - Math.max(0, 16 - ty) * Math.max(0, 16 - ty) * 1.1));
      const outerBoundary = 29 - Math.floor(ty * 0.35);
      if (ty < 16 && dx >= Math.round(innerBoundary) && dx <= outerBoundary) {
        const n = hash2(tx, ty, 937);
        const isSeam = ((tx + ty) % 5 === 0);
        const isInnerRim = dx <= Math.round(innerBoundary) + 1;
        const isOuter = dx >= outerBoundary - 1;
        let c = isInnerRim ? lt : isOuter ? ink : isSeam ? ink : (n > 0.65 ? lt : n < 0.25 ? dk : md);
        if (dx === Math.round(innerBoundary) + 2 && ty % 2 === 0) c = trim;
        texel(surf, tx, ty, c, isOuter ? 170 : 255);
      }
    }
  }

  // B. Flanking Iron Suspension Chains anchoring the balcony physically to the ceiling vault!
  for (const chainX of [cx - 33, cx + 32]) {
    // Ceiling iron anchor ring
    for (let dy = 0; dy < 5; dy++) {
      for (let dx = -1; dx <= 2; dx++) texel(surf, chainX + dx, dy, dy === 0 ? lt : ironDk);
    }
    for (let ty = 5; ty < th; ty++) {
      const linkPhase = ty % 4;
      if (linkPhase === 0 || linkPhase === 2) {
        texel(surf, chainX, ty, ironHi, 220);
        texel(surf, chainX + 1, ty, ironDk, 220);
      } else if (linkPhase === 1) {
        texel(surf, chainX - 1, ty, ironDk, 210);
        texel(surf, chainX + 2, ty, ink, 210);
      } else {
        texel(surf, chainX, ty, ink, 200);
        texel(surf, chainX + 1, ty, ironHi, 200);
      }
    }
  }

  // C. Subtle shadow anchor strip behind the ladder
  for (let ty = 14; ty < th - 1; ty++) {
    for (let dx = -11; dx <= 11; dx++) {
      const fade = 1 - Math.abs(dx) / 12;
      texel(surf, cx + dx, ty, ink, Math.round(fade * 80));
    }
  }

  // D. Richly Textured Timber & Riveted-Iron Vertical Castle Ladder
  const lL = cx - 10, lR = cx + 8;
  for (let ry = th - 14; ry > 12; ry -= 30) {
    for (let bx = lL - 3; bx <= lR + 4; bx++) {
      texel(surf, bx, ry, ironDk);
      texel(surf, bx, ry + 1, ink);
    }
    texel(surf, lL - 2, ry, ironHi);
    texel(surf, lR + 3, ry, ironHi);
  }
  for (let ty = 2; ty < th; ty++) {
    const grain = hash2(ty, 5, 991);
    for (const rx of [lL, lR]) {
      texel(surf, rx, ty, wood3);
      texel(surf, rx + 1, ty, grain > 0.4 ? wood2 : wood1);
      texel(surf, rx + 2, ty, wood0);
    }
  }
  for (let ry = th - 7; ry > 5; ry -= 11) {
    for (let rx = lL + 2; rx < lR; rx++) {
      const n = hash2(rx, ry, 1021);
      texel(surf, rx, ry, wood3);
      texel(surf, rx, ry + 1, n > 0.45 ? wood2 : wood1);
      texel(surf, rx, ry + 2, ink);
    }
    texel(surf, lL + 1, ry, ironHi); texel(surf, lL + 1, ry + 1, ironDk);
    texel(surf, lR, ry, ironHi);     texel(surf, lR, ry + 1, ironDk);
  }

  const out = commitSurface(surf);
  archSpriteCache.set(key, out);
  return out;
}

// 3. DOWN VAULTED SEWER CULVERT (flush beveled floor apron + curved brick culvert + open rusted grate, NO chimney box!)
export function getDownPortalSprite(bg, pitH, boss = false, factory = makeCanvas) {
  const hPx = Math.max(70, Math.round(pitH));
  const key = `down:${bg}:${hPx}:${boss ? 1 : 0}`;
  if (archSpriteCache.has(key)) return archSpriteCache.get(key);

  const pal = BIOME_ARCH[bg] || BIOME_ARCH.cathedral;
  const W = 184, H = hPx + 54;
  const surf = createPixelSurface(W, H, factory);
  const tw = W >> 1, th = H >> 1;
  const cx = tw >> 1; // 46 texels
  const groundTy = 27;
  const ink = hexToRgb(pal.stone[0]);
  const dk  = hexToRgb(pal.stone[1]);
  const md  = hexToRgb(pal.stone[2]);
  const lt  = hexToRgb(pal.stone[3]);
  const trim = boss ? [220, 56, 92] : hexToRgb(pal.trim);
  const ironDk = hexToRgb(pal.iron[1]);
  const ironMd = hexToRgb(pal.iron[2]);
  const ironHi = hexToRgb(pal.iron[3]);
  const rust = [108, 64, 46];
  const moss0 = hexToRgb(pal.moss[0]);
  const moss1 = hexToRgb(pal.moss[1]);
  const mistRgb = (boss ? '255,58,98' : pal.mist).split(',').map(Number);

  // A. Barrel-Vaulted Wet Brick Culvert Interior (ty = groundTy .. th - 1)
  const pitHalf = 21;
  for (let ty = groundTy; ty < th; ty++) {
    for (let tx = cx - pitHalf; tx <= cx + pitHalf; tx++) {
      const dx = Math.abs(tx - cx);
      const n = hash2(tx, ty, 1201);
      const wallProx = dx / pitHalf;
      const brickRow = Math.floor((ty - groundTy) / 3);
      const isMortar = ((ty - groundTy) % 3 === 0) || ((tx + (brickRow % 2) * 3) % 6 === 0);
      const curveShade = 0.28 + 0.44 * wallProx;
      const mistProg = Math.max(0, (ty - groundTy - 5) / Math.max(1, th - groundTy - 5));
      let r = Math.round((isMortar ? dk[0] * 0.45 : md[0] * (0.56 + n * 0.24)) * curveShade);
      let g = Math.round((isMortar ? dk[1] * 0.45 : md[1] * (0.56 + n * 0.24)) * curveShade);
      let b = Math.round((isMortar ? dk[2] * 0.45 : md[2] * (0.56 + n * 0.24)) * curveShade);
      if (dx >= pitHalf - 3 && n > 0.55) { r = moss0[0]; g = moss1[1]; b = moss0[2]; }
      r = Math.min(255, Math.round(r + mistRgb[0] * mistProg * 0.34));
      g = Math.min(255, Math.round(g + mistRgb[1] * mistProg * 0.34));
      b = Math.min(255, Math.round(b + mistRgb[2] * mistProg * 0.34));
      texel(surf, tx, ty, [r, g, b], 246);
    }
  }

  // B. Flush Recessed Retaining Walls & Tapered Floor Flagstone Apron (no boxy tower rising above groundY!)
  for (const side of [-1, 1]) {
    const wallX = side < 0 ? cx - pitHalf - 9 : cx + pitHalf;
    let by = groundTy + 3, bIdx = 0;
    while (by < th) {
      const bh = Math.min(th - by, 4 + (bIdx % 2));
      drawTexelStoneBlock(surf, wallX, by, 9, bh, pal.stone, 1300 + bIdx * 13 + (side > 0 ? 50 : 0), { alpha: 245 });
      by += bh;
      bIdx++;
    }
    // Flush low 2-texel floor coping stone + tapered outer flagstones blending seamlessly into the room floor!
    const innerEdge = side < 0 ? cx - pitHalf - 12 : cx + pitHalf - 1;
    drawTexelStoneBlock(surf, innerEdge, groundTy - 1, 13, 4, pal.stone, side < 0 ? 1401 : 1455);
    const outerApron = side < 0 ? cx - pitHalf - 21 : cx + pitHalf + 12;
    drawTexelStoneBlock(surf, outerApron, groundTy, 9, 3, pal.stone, side < 0 ? 1471 : 1479, { alpha: 205 });
    // Ambient contact shadow under floor edge
    for (let sx = 0; sx < 20; sx++) {
      const fx = side < 0 ? cx - pitHalf - 20 + sx : cx + pitHalf + sx;
      texel(surf, fx, groundTy + 3, ink, 120);
    }
    texel(surf, side < 0 ? cx - pitHalf : cx + pitHalf - 1, groundTy + 1, moss1);
    texel(surf, side < 0 ? cx - pitHalf + 1 : cx + pitHalf - 2, groundTy + 2, moss0);
  }

  // C. Heavy Textured Iron Sewer Rungs descending into the mist
  const rL = cx - 9, rR = cx + 7;
  for (let ty = groundTy + 2; ty < th; ty++) {
    texel(surf, rL, ty, ironHi); texel(surf, rL + 1, ty, ironDk);
    texel(surf, rR, ty, ironHi); texel(surf, rR + 1, ty, ironDk);
  }
  for (let ry = groundTy + 5; ry < th - 2; ry += 8) {
    for (let rx = rL + 2; rx < rR; rx++) {
      const isRust = hash2(rx, ry, 1555) > 0.72;
      texel(surf, rx, ry, isRust ? rust : ironHi);
      texel(surf, rx, ry + 1, ironDk);
      texel(surf, rx, ry + 2, ink);
    }
  }

  // D. Swung-Open Heavy Rusted-Iron Barred Sewer Grate standing upright on left stone hinge collar
  const gx = cx - pitHalf - 6;
  const gTop = groundTy - 22;
  for (let hx = -1; hx <= 3; hx++) {
    texel(surf, gx + hx, groundTy - 2, ironMd);
    texel(surf, gx + hx, groundTy - 1, trim);
  }
  for (let gy = gTop; gy <= groundTy - 2; gy++) {
    texel(surf, gx, gy, ink);
    texel(surf, gx + 1, gy, ironHi);
    texel(surf, gx + 2, gy, (gy % 5 === 0) ? rust : ironMd);
    texel(surf, gx + 3, gy, ink);
  }
  for (let barY = gTop + 2; barY < groundTy - 3; barY += 4) {
    texel(surf, gx - 1, barY, ironHi);
    texel(surf, gx, barY, rust);
    texel(surf, gx + 1, barY, ironHi);
    texel(surf, gx + 2, barY, rust);
    texel(surf, gx + 3, barY, ironDk);
  }
  texel(surf, gx + 1, gTop - 2, trim); texel(surf, gx + 2, gTop - 2, trim);
  texel(surf, gx, gTop - 1, trim);     texel(surf, gx + 3, gTop - 1, trim);

  const out = commitSurface(surf);
  archSpriteCache.set(key, out);
  return out;
}

// === CACHED BALCONY BALUSTRADE SPRITE ===
export function getBalustradeSprite(bg, widthPx, ladderGapPx, gapCenterPx = widthPx * 0.5, factory = makeCanvas) {
  const wPx = Math.max(24, Math.round(widthPx));
  const tw = wPx >> 1;
  const cx = Math.max(8, Math.min(tw - 8, Math.round(gapCenterPx / 2)));
  const key = `bal:${bg}:${wPx}:${ladderGapPx}:${cx}`;
  if (archSpriteCache.has(key)) return archSpriteCache.get(key);

  const pal = BIOME_ARCH[bg] || BIOME_ARCH.cathedral;
  const H = 36;
  const surf = createPixelSurface(wPx, H, factory);
  const th = H >> 1;
  const gapHalf = (ladderGapPx >> 2);
  const ink = hexToRgb(pal.stone[0]);
  const dk  = hexToRgb(pal.stone[1]);
  const md  = hexToRgb(pal.stone[2]);
  const lt  = hexToRgb(pal.stone[3]);
  const hi  = hexToRgb(pal.stone[4]);
  const trim = hexToRgb(pal.trim);
  const ironDk = hexToRgb(pal.iron[1]);
  const ironHi = hexToRgb(pal.iron[3]);

  const drawSpan = (tx0, tx1) => {
    if (tx1 - tx0 < 5) return;
    for (let tx = tx0; tx <= tx1; tx++) {
      texel(surf, tx, 4, hi);
      texel(surf, tx, 5, pal.style === 'clocktower' ? ironHi : lt);
      texel(surf, tx, 6, ink);
      texel(surf, tx, th - 2, lt);
      texel(surf, tx, th - 1, dk);
    }
    for (let tx = tx0 + 3; tx < tx1 - 2; tx += 5) {
      for (let ty = 7; ty < th - 2; ty++) {
        const bulge = (ty === 10 || ty === 11 || ty === 12);
        texel(surf, tx, ty, pal.style === 'library' ? trim : hi);
        texel(surf, tx + 1, ty, pal.style === 'clocktower' ? ironDk : md);
        if (bulge) { texel(surf, tx - 1, ty, dk); texel(surf, tx + 2, ty, dk); }
      }
    }
    const px = tx0 === 0 ? 0 : tx1 - 3;
    drawTexelStoneBlock(surf, px, 2, 4, th - 2, pal.stone, 1800 + px, { noChip: true, noCrack: true });
    texel(surf, px + 1, 0, trim); texel(surf, px + 2, 0, trim);
    texel(surf, px + 1, 1, hi);   texel(surf, px + 2, 1, lt);
  };

  drawSpan(0, cx - gapHalf - 2);
  drawSpan(cx + gapHalf + 2, tw - 1);

  const out = commitSurface(surf);
  archSpriteCache.set(key, out);
  return out;
}
