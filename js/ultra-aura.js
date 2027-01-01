// Shared Ultra Silver/Cyan Ki Aura & Soft Lighting Particle Effects Renderer
// Keeps the character profile completely clear while enveloping the perimeter in luminous energy particles
// Used in-game (js/main.js) and in the Sprite & Asset Inspector (js/atlas-viewer.js)

function hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// Soft glowing radial light orb + subtle twinkling core (zero hard jagged strokes)
function drawLightParticle(ctx, x, y, rad, scale, colRgb, alpha = 0.75, streakLen = 0) {
  const r = rad * scale;
  if (r <= 0.4 || alpha <= 0.01) return;
  ctx.save();

  if (streakLen > 0) {
    const sg = ctx.createLinearGradient(x, y, x, y + streakLen * scale);
    sg.addColorStop(0, `rgba(${colRgb}, ${alpha * 0.55})`);
    sg.addColorStop(1, `rgba(${colRgb}, 0)`);
    ctx.strokeStyle = sg;
    ctx.lineWidth = Math.max(1, r * 0.55);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + streakLen * scale);
    ctx.stroke();
  }

  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
  g.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, alpha * 1.15)})`);
  g.addColorStop(0.32, `rgba(${colRgb}, ${alpha * 0.72})`);
  g.addColorStop(1, `rgba(${colRgb}, 0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// Soft starlight twinkle glint around the outer aura perimeter
function drawTwinkleParticle(ctx, x, y, r, scale, colRgb, alpha = 0.8) {
  const rr = r * scale;
  if (rr <= 0.5 || alpha <= 0.01) return;
  ctx.save();

  const g = ctx.createRadialGradient(x, y, 0, x, y, rr * 1.8);
  g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
  g.addColorStop(0.45, `rgba(${colRgb}, ${alpha * 0.45})`);
  g.addColorStop(1, `rgba(${colRgb}, 0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, rr * 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Feathered soft 4-point light flare
  for (let pass = 0; pass < 2; pass++) {
    const len = pass === 0 ? rr * 1.6 : rr * 0.85;
    const lg = ctx.createRadialGradient(x, y, 0, x, y, len);
    lg.addColorStop(0, `rgba(248, 254, 255, ${alpha * 0.85})`);
    lg.addColorStop(0.5, `rgba(${colRgb}, ${alpha * 0.35})`);
    lg.addColorStop(1, `rgba(${colRgb}, 0)`);
    ctx.strokeStyle = lg;
    ctx.lineWidth = Math.max(0.8, (pass === 0 ? 1.4 : 1.0) * scale);
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (pass === 0) {
      ctx.moveTo(x - len, y); ctx.lineTo(x + len, y);
      ctx.moveTo(x, y - len); ctx.lineTo(x, y + len);
    } else {
      ctx.moveTo(x - len * 0.7, y - len * 0.7); ctx.lineTo(x + len * 0.7, y + len * 0.7);
      ctx.moveTo(x + len * 0.7, y - len * 0.7); ctx.lineTo(x - len * 0.7, y + len * 0.7);
    }
    ctx.stroke();
  }

  ctx.restore();
}

export function drawUltraAuraBack(ctx, x, y, auraT, opts = {}) {
  const s = opts.scale ?? 1;
  const heat = opts.heatBoost ?? 1;
  const groundY = opts.groundY ?? (y + 2 * s);
  const pulse = 0.92 + 0.08 * Math.sin(auraT * 7.5);
  const k = s * heat;

  ctx.save();

  // 1. Anchored luminous energy pool beneath boots
  const poolR = 76 * k * pulse;
  const gg = ctx.createRadialGradient(x, groundY, 4 * s, x, groundY, poolR);
  gg.addColorStop(0, 'rgba(225, 248, 255, 0.45)');
  gg.addColorStop(0.45, 'rgba(98, 202, 255, 0.28)');
  gg.addColorStop(0.82, 'rgba(156, 108, 255, 0.12)');
  gg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gg;
  ctx.beginPath();
  ctx.ellipse(x, groundY, poolR, 19 * k * pulse, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Iridescent outer ki corona behind character
  ctx.globalCompositeOperation = 'lighter';
  const coronaR = 112 * k * pulse;
  const cyMid = y - 46 * s;
  const ag = ctx.createRadialGradient(x, cyMid, 6 * s, x, cyMid, coronaR);
  ag.addColorStop(0, 'rgba(218, 246, 255, 0.30)');
  ag.addColorStop(0.38, 'rgba(104, 204, 255, 0.22)');
  ag.addColorStop(0.72, 'rgba(154, 106, 255, 0.12)');
  ag.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ag;
  ctx.beginPath();
  ctx.ellipse(x, y - 48 * s, coronaR * 0.86, coronaR * 1.18, 0, 0, Math.PI * 2);
  ctx.fill();

  // 3. Soft billowing ki flares rising behind character perimeter
  for (let i = 0; i < 7; i++) {
    const side = (i - 3) / 3;
    const flick = Math.sin(auraT * 16 + i * 2.3) * 0.16 + 0.84;
    const bx = x + side * 28 * k;
    const tipX = bx + side * 12 * k + Math.sin(auraT * 14 + i) * 5 * k;
    const tipY = y - (78 + (1 - Math.abs(side)) * 46) * k * flick;
    const halfW = (11 - Math.abs(side) * 3) * k;
    const fg = ctx.createLinearGradient(bx, y - 4 * s, tipX, tipY);
    fg.addColorStop(0, 'rgba(128, 220, 255, 0.24)');
    fg.addColorStop(0.55, 'rgba(226, 249, 255, 0.16)');
    fg.addColorStop(1, 'rgba(164, 120, 255, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(bx - halfW, y - 4 * s);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(bx + halfW, y - 4 * s);
    ctx.closePath();
    ctx.fill();
  }

  // 4. Surging rising plasma light plumes
  for (let i = 0; i < 12; i++) {
    const ph = auraT * 7.8 + i * 0.73;
    const spreadX = Math.sin(ph * 1.35 + i * 1.7) * 34 * k;
    const riseFrac = (auraT * 1.65 + i * 0.19) % 1;
    const ox = x + spreadX * (1 - riseFrac * 0.35);
    const oy = y - 8 * s - riseFrac * (114 * k);
    const rW = (10 + Math.sin(ph * 2.2) * 3.5) * k * (1 - riseFrac * 0.52);
    const rH = (30 + Math.cos(ph * 1.8) * 8) * k * (1 - riseFrac * 0.32);
    const a = Math.sin(riseFrac * Math.PI) * 0.24;
    if (a <= 0.01) continue;
    ctx.fillStyle = i % 3 === 0
      ? `rgba(242, 252, 255, ${a})`
      : i % 3 === 1
        ? `rgba(104, 210, 255, ${a * 0.92})`
        : `rgba(164, 122, 255, ${a * 0.78})`;
    ctx.beginPath();
    ctx.ellipse(ox, oy, Math.max(1.5, rW), Math.max(4, rH), Math.sin(ph) * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Soft background glowing lighting particles drifting upward around the back halo
  for (let i = 0; i < 14; i++) {
    const frac = (auraT * (0.95 + (i % 4) * 0.22) + i * 0.27) % 1;
    const side = (i % 2 === 0 ? 1 : -1) * (18 + hash01(i * 17.3) * 30) * heat;
    const px = x + side * s + Math.sin(auraT * 3.8 + i * 1.9) * 8 * k;
    const py = y - 6 * s - frac * 115 * k;
    const a = Math.sin(frac * Math.PI) * 0.65;
    const col = i % 3 === 0 ? '210, 244, 255' : i % 3 === 1 ? '108, 212, 255' : '168, 138, 255';
    drawLightParticle(ctx, px, py, 2.2 + (i % 3) * 0.8, s, col, a, 8 + (i % 3) * 4);
  }

  ctx.restore();
}

export function drawUltraAuraFront(ctx, x, y, auraT, opts = {}) {
  const s = opts.scale ?? 1;
  const heat = opts.heatBoost ?? 1;
  const pulse = 0.92 + 0.08 * Math.sin(auraT * 7.5);
  const k = s * heat;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 1. Gentle luminous ground mist framing the boots without obscuring character details
  const fgBoot = ctx.createRadialGradient(x, y - 8 * s, 3 * s, x, y - 8 * s, 44 * k * pulse);
  fgBoot.addColorStop(0, 'rgba(216, 246, 255, 0.16)');
  fgBoot.addColorStop(0.55, 'rgba(102, 206, 255, 0.11)');
  fgBoot.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fgBoot;
  ctx.beginPath();
  ctx.ellipse(x, y - 8 * s, 44 * k * pulse, 15 * k, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Perimeter-only luminous lighting particles & soft light streaks (never covering face/torso profile!)
  for (let i = 0; i < 16; i++) {
    const frac = (auraT * (1.1 + (i % 5) * 0.24) + i * 0.23) % 1;
    // Keep horizontal band pushed out along the left/right edges so hero profile stays 100% crisp
    const dir = i % 2 === 0 ? 1 : -1;
    const edgeDist = (26 + hash01(i * 31.7) * 24) * heat;
    const px = x + dir * edgeDist * s * (1 - frac * 0.18) + Math.sin(auraT * 4.5 + i * 2.1) * 5 * k;
    const py = y - 6 * s - frac * (108 * k);
    const a = Math.sin(frac * Math.PI) * 0.78;
    if (a <= 0.02) continue;
    const col = i % 3 === 0 ? '228, 250, 255' : i % 3 === 1 ? '108, 218, 255' : '176, 146, 255';
    drawLightParticle(ctx, px, py, 2.0 + (i % 3) * 0.65, s, col, a, 7 + (i % 2) * 5);
  }

  // 3. Soft twinkling starlight spark particles flickering along the outer aura perimeter
  const tickSpark = Math.floor(auraT * 14);
  for (let m = 0; m < 8; m++) {
    const seed = tickSpark * 37 + m * 19;
    if (hash01(seed + 0.7) < 0.22) continue;
    const ang = hash01(seed + 2.1) * Math.PI * 2;
    // Elliptical ring strictly outside the character silhouette!
    const rx = (30 + hash01(seed + 3.4) * 20) * heat;
    const ry = (34 + hash01(seed + 4.9) * 22) * heat;
    // Push any particles that fall near head/chest height slightly wider outward
    const sx = x + Math.cos(ang) * rx * s;
    const sy = y - 42 * s + Math.sin(ang) * ry * s;
    if (Math.abs(sx - x) < 22 * s && sy > y - 78 * s && sy < y - 12 * s) continue;
    const col = m % 2 === 0 ? '132, 228, 255' : '216, 246, 255';
    drawTwinkleParticle(ctx, sx, sy, 3.4 + hash01(seed + 7.2) * 2.8, s, col, 0.76);
  }

  ctx.restore();
}
