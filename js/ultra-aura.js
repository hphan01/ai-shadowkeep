// Shared Dragon Ball Z-style Ultra Silver/Cyan Ki Aura & Crackling Electricity Sparks Renderer
// Used in-game (js/main.js) and in the Sprite & Asset Inspector (js/atlas-viewer.js)

function hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function drawJaggedBolt(ctx, pts, scale, primary = true) {
  if (pts.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'miter';

  // Pass 1: Electric blue-cyan outer plasma glow
  ctx.strokeStyle = primary ? 'rgba(64, 196, 255, 0.56)' : 'rgba(130, 178, 255, 0.42)';
  ctx.lineWidth = (primary ? 3.8 : 2.6) * scale;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();

  // Pass 2: Bright cyan-silver mid discharge
  ctx.strokeStyle = primary ? 'rgba(176, 238, 255, 0.86)' : 'rgba(186, 224, 255, 0.72)';
  ctx.lineWidth = (primary ? 1.9 : 1.35) * scale;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();

  // Pass 3: Razor-sharp blinding white core
  ctx.strokeStyle = primary ? 'rgba(255, 255, 255, 0.98)' : 'rgba(240, 250, 255, 0.88)';
  ctx.lineWidth = (primary ? 0.95 : 0.7) * scale;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();

  ctx.restore();
}

function buildBoltPoints(x0, y0, dxStep, dyStep, segs, jitter, seed, scale) {
  const pts = [{ x: x0, y: y0 }];
  let px = x0;
  let py = y0;
  for (let s = 1; s <= segs; s++) {
    const h1 = hash01(seed + s * 13.7) - 0.5;
    const h2 = hash01(seed + s * 29.3 + 7.1) - 0.5;
    const perpSign = (s % 2 === 0 ? 1 : -1) * (0.55 + Math.abs(h1) * 0.9);
    px += dxStep * scale + (perpSign * jitter * 0.85 + h1 * jitter * 0.6) * scale;
    py += dyStep * scale + h2 * jitter * 0.55 * scale;
    pts.push({ x: px, y: py });
  }
  return pts;
}

function drawSparkPop(ctx, x, y, r, scale, alpha = 0.95) {
  const rr = r * scale;
  ctx.save();
  ctx.fillStyle = `rgba(98, 214, 255, ${alpha * 0.65})`;
  ctx.beginPath();
  ctx.arc(x, y, rr * 0.7, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = `rgba(246, 254, 255, ${alpha})`;
  ctx.lineWidth = Math.max(0.8, 1.15 * scale);
  ctx.beginPath();
  ctx.moveTo(x - rr, y);
  ctx.lineTo(x + rr, y);
  ctx.moveTo(x, y - rr);
  ctx.lineTo(x, y + rr);
  ctx.moveTo(x - rr * 0.55, y - rr * 0.55);
  ctx.lineTo(x + rr * 0.55, y + rr * 0.55);
  ctx.moveTo(x + rr * 0.55, y - rr * 0.55);
  ctx.lineTo(x - rr * 0.55, y + rr * 0.55);
  ctx.stroke();
  ctx.restore();
}

export function drawUltraAuraBack(ctx, x, y, auraT, opts = {}) {
  const s = opts.scale ?? 1;
  const heat = opts.heatBoost ?? 1;
  const groundY = opts.groundY ?? (y + 2 * s);
  const pulse = 0.92 + 0.08 * Math.sin(auraT * 7.5);
  const k = s * heat;

  ctx.save();

  // 1. Anchored cosmic energy pool beneath boots
  const poolR = 76 * k * pulse;
  const gg = ctx.createRadialGradient(x, groundY, 4 * s, x, groundY, poolR);
  gg.addColorStop(0, 'rgba(232, 250, 255, 0.50)');
  gg.addColorStop(0.45, 'rgba(98, 202, 255, 0.32)');
  gg.addColorStop(0.82, 'rgba(156, 108, 255, 0.14)');
  gg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gg;
  ctx.beginPath();
  ctx.ellipse(x, groundY, poolR, 19 * k * pulse, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Massive iridescent outer ki corona enveloping silhouette
  ctx.globalCompositeOperation = 'lighter';
  const coronaR = 108 * k * pulse;
  const cyMid = y - 46 * s;
  const ag = ctx.createRadialGradient(x, cyMid, 6 * s, x, cyMid, coronaR);
  ag.addColorStop(0, 'rgba(218, 246, 255, 0.34)');
  ag.addColorStop(0.38, 'rgba(104, 204, 255, 0.26)');
  ag.addColorStop(0.72, 'rgba(154, 106, 255, 0.14)');
  ag.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ag;
  ctx.beginPath();
  ctx.ellipse(x, y - 48 * s, coronaR * 0.84, coronaR * 1.16, 0, 0, Math.PI * 2);
  ctx.fill();

  // 3. Sharp DBZ flaring ki spikes rising around character perimeter
  for (let i = 0; i < 7; i++) {
    const side = (i - 3) / 3;
    const flick = Math.sin(auraT * 19 + i * 2.3) * 0.18 + 0.82;
    const bx = x + side * 26 * k;
    const tipX = bx + side * 12 * k + Math.sin(auraT * 16 + i) * 5 * k;
    const tipY = y - (78 + (1 - Math.abs(side)) * 48) * k * flick;
    const halfW = (11 - Math.abs(side) * 3) * k;
    const fg = ctx.createLinearGradient(bx, y - 4 * s, tipX, tipY);
    fg.addColorStop(0, 'rgba(128, 220, 255, 0.28)');
    fg.addColorStop(0.55, 'rgba(226, 249, 255, 0.20)');
    fg.addColorStop(1, 'rgba(164, 120, 255, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(bx - halfW, y - 4 * s);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(bx + halfW, y - 4 * s);
    ctx.closePath();
    ctx.fill();
  }

  // 4. Surging rising plasma flame wisps
  for (let i = 0; i < 12; i++) {
    const ph = auraT * 7.8 + i * 0.73;
    const spreadX = Math.sin(ph * 1.35 + i * 1.7) * 32 * k;
    const riseFrac = (auraT * 1.65 + i * 0.19) % 1;
    const ox = x + spreadX * (1 - riseFrac * 0.35);
    const oy = y - 8 * s - riseFrac * (112 * k);
    const rW = (10 + Math.sin(ph * 2.2) * 3.5) * k * (1 - riseFrac * 0.52);
    const rH = (30 + Math.cos(ph * 1.8) * 8) * k * (1 - riseFrac * 0.32);
    const a = Math.sin(riseFrac * Math.PI) * 0.26;
    if (a <= 0.01) continue;
    ctx.fillStyle = i % 3 === 0
      ? `rgba(242, 252, 255, ${a})`
      : i % 3 === 1
        ? `rgba(104, 210, 255, ${a * 0.95})`
        : `rgba(164, 122, 255, ${a * 0.82})`;
    ctx.beginPath();
    ctx.ellipse(ox, oy, Math.max(1.5, rW), Math.max(4, rH), Math.sin(ph) * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Back half of orbital energy rings
  ctx.lineCap = 'round';
  for (let r = 0; r < 2; r++) {
    const ryBase = y - (24 + r * 30) * s;
    const rxBand = (32 + r * 6) * k * pulse;
    const ryBand = (7.5 + r * 2) * k;
    const tilt = (r === 0 ? -0.14 : 0.12) + Math.sin(auraT * 4.2 + r * 2.1) * 0.05;
    ctx.save();
    ctx.translate(x, ryBase);
    ctx.rotate(tilt);
    ctx.strokeStyle = r === 0 ? 'rgba(112, 212, 255, 0.36)' : 'rgba(182, 146, 255, 0.28)';
    ctx.lineWidth = 2.2 * s;
    ctx.beginPath();
    ctx.ellipse(0, 0, rxBand, ryBand, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 6. Deep background DBZ lightning arcs crackling up behind character
  const tickBack = Math.floor(auraT * 19);
  for (let b = 0; b < 3; b++) {
    const seed = tickBack * 41 + b * 23;
    if (hash01(seed + 0.5) < 0.18) continue;
    const side = b === 0 ? -1 : b === 1 ? 1 : (hash01(seed + 2) > 0.5 ? 1 : -1);
    const sx = x + side * (16 + hash01(seed + 3) * 24) * k;
    const sy = y - (6 + hash01(seed + 4) * 18) * s;
    const pts = buildBoltPoints(sx, sy, side * 4.5 * heat, -17 * heat, 4, 10 * heat, seed, s);
    drawJaggedBolt(ctx, pts, s, false);
    if (hash01(seed + 9) > 0.38 && pts.length > 2) {
      const fork = buildBoltPoints(pts[2].x, pts[2].y, side * 9 * heat, -9 * heat, 2, 7 * heat, seed + 55, s);
      drawJaggedBolt(ctx, fork, s * 0.8, false);
    }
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

  // 1. Soft rim glow anchoring boots & lower cloak inside energy column
  const fgBoot = ctx.createRadialGradient(x, y - 10 * s, 3 * s, x, y - 10 * s, 42 * k * pulse);
  fgBoot.addColorStop(0, 'rgba(220, 248, 255, 0.22)');
  fgBoot.addColorStop(0.55, 'rgba(102, 206, 255, 0.14)');
  fgBoot.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fgBoot;
  ctx.beginPath();
  ctx.ellipse(x, y - 10 * s, 42 * k * pulse, 17 * k, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Translucent foreground ki wisps crossing cloak & torso edges
  for (let i = 0; i < 7; i++) {
    const ph = auraT * 8.4 + i * 1.15;
    const riseFrac = (auraT * 1.9 + i * 0.13) % 1;
    const side = Math.sin(ph * 1.1 + i * 2.1);
    const ox = x + side * (24 * k) * (1 - riseFrac * 0.3);
    const oy = y - 4 * s - riseFrac * (92 * k);
    const rW = (6 + Math.sin(ph * 2.5) * 2.2) * k * (1 - riseFrac * 0.45);
    const rH = (18 + Math.cos(ph * 1.9) * 5) * k * (1 - riseFrac * 0.25);
    const a = Math.sin(riseFrac * Math.PI) * (i % 2 === 0 ? 0.18 : 0.13);
    if (a <= 0.01) continue;
    ctx.fillStyle = i % 3 === 0
      ? `rgba(244, 253, 255, ${a})`
      : i % 3 === 1
        ? `rgba(116, 218, 255, ${a})`
        : `rgba(176, 136, 255, ${a * 0.9})`;
    ctx.beginPath();
    ctx.ellipse(ox, oy, Math.max(1.2, rW), Math.max(3, rH), Math.sin(ph) * 0.26, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Front half of orbital energy bands crossing cleanly across waist & shoulders
  ctx.lineCap = 'round';
  for (let r = 0; r < 2; r++) {
    const ryBase = y - (24 + r * 30) * s;
    const rxBand = (32 + r * 6) * k * pulse;
    const ryBand = (7.5 + r * 2) * k;
    const tilt = (r === 0 ? -0.14 : 0.12) + Math.sin(auraT * 4.2 + r * 2.1) * 0.05;
    ctx.save();
    ctx.translate(x, ryBase);
    ctx.rotate(tilt);
    ctx.strokeStyle = r === 0 ? 'rgba(218, 248, 255, 0.36)' : 'rgba(130, 224, 255, 0.28)';
    ctx.lineWidth = 1.9 * s;
    ctx.beginPath();
    ctx.ellipse(0, 0, rxBand, ryBand, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  // 4. DRAGON BALL Z FOREGROUND CRACKLING ELECTRICITY BOLTS & SPARKS!
  const tickArc = Math.floor(auraT * 21);
  for (let kArc = 0; kArc < 5; kArc++) {
    const seed = tickArc * 53 + kArc * 31;
    // Slight intermittent flicker so sparks pop organically rather than static symmetry
    if (hash01(seed + 1.1) < 0.14) continue;

    const ang = hash01(seed + 2.7) * Math.PI * 2;
    const rx = (12 + hash01(seed + 3.9) * 20) * heat;
    const ry = (18 + hash01(seed + 5.3) * 28) * heat;
    const startX = x + Math.cos(ang) * rx * s;
    const startY = y - 42 * s + Math.sin(ang) * ry * s;

    // Direction: tangentially wrapping or snapping upward-outward around silhouette
    const tangent = (kArc % 2 === 0 ? 1 : -1);
    const dxStep = (Math.cos(ang) * 4.5 - Math.sin(ang) * tangent * 6.5) * heat;
    const dyStep = (-8.5 + Math.sin(ang) * 4.0) * heat;

    const pts = buildBoltPoints(startX, startY, dxStep, dyStep, 4, 9.5 * heat, seed, s);
    drawJaggedBolt(ctx, pts, s, true);

    // Forked secondary branch off mid-bolt
    if (hash01(seed + 8.4) > 0.35 && pts.length > 2) {
      const fork = buildBoltPoints(
        pts[2].x,
        pts[2].y,
        (hash01(seed + 10) - 0.5) * 14 * heat,
        -7 * heat + (hash01(seed + 11) - 0.5) * 8 * heat,
        2,
        6.5 * heat,
        seed + 91,
        s
      );
      drawJaggedBolt(ctx, fork, s * 0.82, false);
    }

    // Bright electric spark pop at the discharge node!
    const last = pts[pts.length - 1];
    drawSparkPop(ctx, last.x, last.y, 4.8 + hash01(seed + 14) * 3.2, s, 0.92);
  }

  // 5. Perimeter crackling DBZ micro-sparks & rising silver-cyan motes
  for (let m = 0; m < 10; m++) {
    const frac = (auraT * (1.25 + (m % 3) * 0.28) + m * 0.31) % 1;
    const mx = x + Math.sin(auraT * 4.8 + m * 2.4) * (29 * k) * (1 - frac * 0.22);
    const my = y - 6 * s - frac * (102 * k);
    const ma = Math.sin(frac * Math.PI) * 0.78;
    if (ma <= 0.02) continue;
    if (m % 3 === 0) {
      drawSparkPop(ctx, mx, my, 3.2 * (1 - frac * 0.35), s, ma);
    } else {
      ctx.fillStyle = m % 2 === 0 ? `rgba(240, 252, 255, ${ma})` : `rgba(116, 224, 255, ${ma * 0.88})`;
      const mr = (1.6 + (m % 2) * 0.9) * k * (1 - frac * 0.4);
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(0.8, mr), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}
