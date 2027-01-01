import {
  ANIM_FPS,
  ANIM_MAP,
  NATURAL_FACING,
  FRAME_FLIP,
  ANCHOR_OVERRIDE,
  assets,
  loadAllAssets,
} from './sprites.js';
import { drawUltraAuraBack, drawUltraAuraFront } from './ultra-aura.js';

const ENTITY_CATEGORIES = [
  { label: 'Hero', keys: ['hero'] },
  { label: 'Enemies', keys: ['skeleton', 'bat', 'knight', 'wraith', 'gargoyle', 'cultist', 'hellhound', 'executioner'] },
  { label: 'Bosses', keys: ['boss_malakor', 'boss_vexis', 'boss_kronos'] },
  { label: 'Effects & Relics', keys: ['blue_wings', 'fire_charge', 'fireball', 'hellfire', 'bolt_violet', 'bolt_emerald', 'bolt_amber', 'relic_violet', 'relic_crimson', 'relic_sapphire', 'relic_gold', 'relic_ember'] },
];

const ENTITY_LABELS = {
  hero: 'Hero (Black Swordsman)',
  skeleton: 'Skeleton',
  bat: 'Bat',
  knight: 'Bone Knight',
  wraith: 'Lantern Wraith',
  gargoyle: 'Gargoyle',
  cultist: 'Blood Cultist',
  hellhound: 'Hellhound',
  executioner: 'Executioner',
  boss_malakor: 'Lord Malakor',
  boss_vexis: 'Vexis',
  boss_kronos: 'Kronos',
  blue_wings: 'Double-Jump Wings',
  fire_charge: 'Fire Charge',
  fireball: 'Fireball',
  hellfire: 'Hellfire',
  bolt_violet: 'Violet Bolt',
  bolt_emerald: 'Emerald Bolt',
  bolt_amber: 'Amber Bolt',
  relic_violet: 'Violet Relic',
  relic_crimson: 'Crimson Relic',
  relic_sapphire: 'Sapphire Relic',
  relic_gold: 'Gold Relic',
  relic_ember: 'Ember Relic',
};

const BG_ASSETS = [
  { key: 'bridge', title: 'Castle Bridge', file: './assets/bg_bridge.jpg', rooms: 'Opening bridge approach' },
  { key: 'courtyard', title: 'Courtyard', file: './assets/bg_courtyard.jpg', rooms: 'Outer courtyard rooms' },
  { key: 'cathedral', title: 'Cathedral', file: './assets/bg_cathedral.jpg', rooms: 'Nave & sanctuary halls' },
  { key: 'catacombs', title: 'Catacombs', file: './assets/bg_catacombs.jpg', rooms: 'Subterranean vaults' },
  { key: 'library', title: 'Forbidden Library', file: './assets/bg_library.jpg', rooms: 'Library seal wing (Vexis)' },
  { key: 'clocktower', title: 'Clock Tower', file: './assets/bg_clocktower.jpg', rooms: 'Clockwork seal wing (Kronos)' },
  { key: 'sanctum', title: 'Throne Sanctum', file: './assets/bg_sanctum.jpg', rooms: 'Final boss chamber (Malakor)' },
];

const STATIC_ASSETS = [
  { title: 'Hero Source PNG', file: './assets/hero_source.png', desc: 'Original chibi dark swordsman reference used to build all 16 animations', contain: true },
  { title: 'Base Atlas Sheet', file: './assets/atlas.webp?v=guts22', desc: 'New hero core animations, legacy enemies, Malakor, core effects', contain: true },
  { title: 'Extended Atlas Sheet', file: './assets/atlas_ext.webp?v=guts22', desc: 'New combat & special frames, extended enemies, Vexis, Kronos, relics', contain: true },
  { title: 'Hero Ultra Atlas Sheet', file: './assets/atlas_hero_ui.webp?v=guts22', desc: 'Silver-white hair Ultra versions of every new hero frame & portrait', contain: true },
  { title: 'Enemies Reference Sheet', file: './assets/enemies_sheet.jpg', desc: 'Original enemy art sheet', contain: true },
  { title: 'Boss Reference Sheet', file: './assets/boss_sheet.jpg', desc: 'Original boss art sheet', contain: true },
  { title: 'Social Share Card', file: './assets/og-share.jpg?v=guts22', desc: 'OpenGraph / Twitter card image (1200x630)', contain: false },
  { title: 'Apple Touch Icon', file: './assets/apple-touch-icon.png', desc: 'iOS / iPadOS home screen icon (180x180)', contain: true },
];

const PORTRAIT_GROUPS = [
  { group: 'portrait', label: 'Hero (Base)', ultra: false },
  { group: 'portrait', label: 'Hero (Ultra)', ultra: true },
  { group: 'portrait_malakor', label: 'Lord Malakor', ultra: false },
  { group: 'portrait_vexis', label: 'Vexis', ultra: false },
  { group: 'portrait_kronos', label: 'Kronos', ultra: false },
];

const ATLAS_DEFS = {
  base: { label: 'Base Atlas', file: './assets/atlas.webp', metaFile: './assets/atlas_meta.json' },
  ext: { label: 'Extended Atlas', file: './assets/atlas_ext.webp', metaFile: './assets/atlas_ext_meta.json' },
  ui: { label: 'Hero Ultra Atlas', file: './assets/atlas_hero_ui.webp', metaFile: './assets/atlas_hero_ui_meta.json' },
};

const state = {
  view: 'animations',
  // Animations workbench
  entityKey: 'hero',
  stateKey: 'idle',
  heroForm: 'base',
  backdrop: 'checker',
  playing: true,
  speed: 1,
  zoom: 2,
  showAnchor: true,
  flipX: false,
  tick: 0,
  tickAccum: 0,
  selectedCelIdx: 0,
  animSearch: '',
  // Sprite Map explorer
  atlasKey: 'base',
  atlasZoom: 1,
  atlasBoxes: true,
  atlasLabels: true,
  atlasAnchors: true,
  atlasGroupFilter: null,
  atlasHover: null,
  atlasSelected: null,
  atlasSearch: '',
  // Compare view
  comparePlaying: true,
  compareAnchors: false,
  compareBackdrop: 'checker',
  compareTime: 0,
  compareCards: [],
};

const reverseUsage = new Map();

function buildReverseUsage() {
  reverseUsage.clear();
  for (const [entKey, states] of Object.entries(ANIM_MAP)) {
    for (const [stKey, def] of Object.entries(states)) {
      const seen = new Set();
      for (const [g, idx] of def.seq) {
        const key = `${g}:${idx}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (!reverseUsage.has(key)) reverseUsage.set(key, []);
        reverseUsage.get(key).push({ entKey, stKey });
      }
    }
  }
}

function getAtlasData(atlasKey) {
  if (atlasKey === 'base') return { img: assets.atlasBase, meta: assets.metaBase, def: ATLAS_DEFS.base };
  if (atlasKey === 'ext') return { img: assets.atlasExt, meta: assets.metaExt, def: ATLAS_DEFS.ext };
  return { img: assets.atlasHeroUI, meta: assets.metaHeroUI, def: ATLAS_DEFS.ui };
}

function resolveGroupWithMeta(group, awakened = false) {
  if (awakened && assets.metaHeroUI && assets.metaHeroUI[group]) {
    return { atlasKey: 'ui', file: 'atlas_hero_ui.webp', img: assets.atlasHeroUI, frames: assets.metaHeroUI[group] };
  }
  if (assets.metaExt && assets.metaExt[group]) {
    return { atlasKey: 'ext', file: 'atlas_ext.webp', img: assets.atlasExt, frames: assets.metaExt[group] };
  }
  if (assets.metaBase && assets.metaBase[group]) {
    return { atlasKey: 'base', file: 'atlas.webp', img: assets.atlasBase, frames: assets.metaBase[group] };
  }
  return null;
}

function buildCels(def) {
  const cels = [];
  if (!def || !def.seq.length) return cels;
  let tickStart = 0;
  for (let i = 0; i < def.seq.length; i++) {
    const [g, idx] = def.seq[i];
    const prev = cels[cels.length - 1];
    if (prev && prev.group === g && prev.idx === idx) {
      prev.ticks++;
    } else {
      cels.push({ group: g, idx, tickStart, ticks: 1 });
    }
    tickStart++;
  }
  return cels;
}

function celIndexForTick(cels, tick) {
  for (let i = 0; i < cels.length; i++) {
    if (tick >= cels[i].tickStart && tick < cels[i].tickStart + cels[i].ticks) return i;
  }
  return 0;
}

function drawSpriteOnCanvas(ctx, group, idx, cx, cy, zoom, opts = {}) {
  const entry = resolveGroupWithMeta(group, !!opts.awakened);
  if (!entry || !entry.frames[idx]) return null;
  const f = entry.frames[idx];
  const ov = ANCHOR_OVERRIDE[`${group}:${idx}`];
  const ax = ov ? ov.ax : f.ax;
  const ay = ov ? ov.ay : f.ay;
  const nat = (NATURAL_FACING[group] || 1) * (FRAME_FLIP[`${group}:${idx}`] ? -1 : 1);
  const effectiveFlip = (opts.flipX ? -1 : 1) * nat < 0;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(cx), Math.round(cy));
  if (effectiveFlip) ctx.scale(-1, 1);
  ctx.drawImage(
    entry.img,
    f.x, f.y, f.w, f.h,
    Math.round(-ax * zoom), Math.round(-ay * zoom),
    Math.round(f.w * zoom), Math.round(f.h * zoom)
  );
  ctx.restore();

  if (opts.showAnchor) {
    ctx.save();
    ctx.strokeStyle = 'rgba(94, 200, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, Math.round(cy) + 0.5);
    ctx.lineTo(ctx.canvas.width, Math.round(cy) + 0.5);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#5ec8ff';
    ctx.beginPath();
    ctx.moveTo(Math.round(cx) - 8, Math.round(cy) + 0.5);
    ctx.lineTo(Math.round(cx) + 8, Math.round(cy) + 0.5);
    ctx.moveTo(Math.round(cx) + 0.5, Math.round(cy) - 8);
    ctx.lineTo(Math.round(cx) + 0.5, Math.round(cy) + 8);
    ctx.stroke();
    ctx.restore();
  }
  return { entry, f, ax, ay, hasOverride: !!ov, isFlipped: !!FRAME_FLIP[`${group}:${idx}`] };
}

function drawThumb(canvas, group, idx, awakened = false) {
  const entry = resolveGroupWithMeta(group, awakened);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!entry || !entry.frames[idx]) return;
  const f = entry.frames[idx];
  const pad = 6;
  const scale = Math.min((canvas.width - pad * 2) / Math.max(1, f.w), (canvas.height - pad * 2) / Math.max(1, f.h));
  const dw = Math.max(1, Math.round(f.w * scale));
  const dh = Math.max(1, Math.round(f.h * scale));
  const dx = Math.round((canvas.width - dw) / 2);
  const dy = Math.round((canvas.height - dh) / 2);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(entry.img, f.x, f.y, f.w, f.h, dx, dy, dw, dh);
}

function flashCopy(btn, text, origLabel) {
  const done = () => {
    btn.classList.add('copied');
    btn.textContent = 'Copied';
    setTimeout(() => {
      btn.classList.remove('copied');
      btn.textContent = origLabel;
    }, 1300);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
  } else {
    fallbackCopy(text, done);
  }
}

function fallbackCopy(text, cb) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch (_) { /* ignore */ }
  document.body.removeChild(ta);
  cb();
}

function setBackdropClass(el, mode) {
  el.classList.remove('backdrop-checker', 'backdrop-dark', 'backdrop-light');
  el.classList.add(`backdrop-${mode}`);
}

function switchView(viewName) {
  state.view = viewName;
  document.querySelectorAll('.nav-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });
  document.querySelectorAll('.view').forEach(sec => {
    sec.classList.toggle('active', sec.id === `view-${viewName}`);
  });
  if (viewName === 'spritemap') {
    renderAtlasExplorer();
  } else if (viewName === 'compare') {
    renderCompareView();
  } else if (viewName === 'gallery') {
    renderGalleryView();
  }
}

function selectAnimation(entKey, stKey) {
  if (!ANIM_MAP[entKey]) return;
  const states = Object.keys(ANIM_MAP[entKey]);
  const nextState = ANIM_MAP[entKey][stKey] ? stKey : states[0];
  state.entityKey = entKey;
  state.stateKey = nextState;
  state.tick = 0;
  state.tickAccum = 0;
  state.selectedCelIdx = 0;
  if (entKey !== 'hero') state.heroForm = 'base';
  renderAnimSidebar();
  renderAnimWorkbench();
}

/* ==================== VIEW 1: ANIMATIONS WORKBENCH ==================== */

function renderAnimSidebar() {
  const container = document.getElementById('anim-sidebar-list');
  const q = state.animSearch.trim().toLowerCase();
  container.innerHTML = '';
  let matches = 0;

  for (const cat of ENTITY_CATEGORIES) {
    const items = [];
    for (const entKey of cat.keys) {
      const ent = ANIM_MAP[entKey];
      if (!ent) continue;
      const entLabel = ENTITY_LABELS[entKey] || entKey;
      const stateKeys = Object.keys(ent);
      const entMatch = !q || entKey.toLowerCase().includes(q) || entLabel.toLowerCase().includes(q);
      const filteredStates = entMatch ? stateKeys : stateKeys.filter(s => s.toLowerCase().includes(q));
      if (!filteredStates.length) continue;
      matches += filteredStates.length;

      if (entKey === 'hero') {
        for (const stKey of filteredStates) {
          const def = ent[stKey];
          const unique = buildCels(def).length;
          items.push({ entKey, stKey, label: stKey, meta: `${unique}f` });
        }
      } else {
        const defaultSt = filteredStates[0];
        items.push({ entKey, stKey: defaultSt, label: entLabel, meta: `${stateKeys.length} st` });
      }
    }
    if (!items.length) continue;

    const head = document.createElement('div');
    head.className = 'cat-label';
    head.textContent = cat.label === 'Hero' ? 'Hero · Black Swordsman' : cat.label;
    container.appendChild(head);

    for (const item of items) {
      const btn = document.createElement('button');
      const isActive = item.entKey === state.entityKey && (item.entKey !== 'hero' || item.stKey === state.stateKey);
      btn.className = `list-item${isActive ? ' active' : ''}`;
      btn.innerHTML = `<span>${item.label}</span><span class="meta-num">${item.meta}</span>`;
      btn.addEventListener('click', () => selectAnimation(item.entKey, item.stKey));
      container.appendChild(btn);
    }
  }

  if (matches === 0) {
    container.innerHTML = '<div class="empty-state">No entities or states match your filter.</div>';
  }
}

function renderAnimWorkbench() {
  const ent = ANIM_MAP[state.entityKey];
  const def = ent[state.stateKey];
  const cels = buildCels(def);
  const entLabel = ENTITY_LABELS[state.entityKey] || state.entityKey;
  const totalTicks = def.seq.length;
  const durMs = Math.round((totalTicks / ANIM_FPS) * 1000);
  const isHero = state.entityKey === 'hero';
  const useUltra = isHero && state.heroForm === 'ultra';

  document.getElementById('anim-title').textContent = `${entLabel} · ${state.stateKey}`;
  document.getElementById('anim-meta').innerHTML = [
    `<span class="mono">${cels.length} cels</span>`,
    `<span class="meta-sep">·</span>`,
    `<span class="mono">${totalTicks} ticks</span>`,
    `<span class="meta-sep">·</span>`,
    `<span class="mono">${durMs} ms</span>`,
    `<span class="meta-sep">·</span>`,
    `<span>${def.loop ? 'Looping' : 'One-shot'}</span>`,
    `<span class="meta-sep">·</span>`,
    `<span>${ANIM_FPS} FPS</span>`,
  ].join('');

  document.getElementById('hero-form-toggle').style.display = isHero ? 'inline-flex' : 'none';
  document.querySelectorAll('#hero-form-toggle button').forEach(b => {
    b.classList.toggle('active', b.dataset.form === state.heroForm);
  });

  // Filmstrip
  const strip = document.getElementById('filmstrip');
  strip.innerHTML = '';
  document.getElementById('filmstrip-summary').textContent = `${cels.length} sequence steps · click any cel to inspect`;
  cels.forEach((cel, idx) => {
    const entry = resolveGroupWithMeta(cel.group, useUltra);
    const f = entry ? entry.frames[cel.idx] : null;
    const btn = document.createElement('button');
    btn.className = `cel${idx === state.selectedCelIdx ? ' active' : ''}`;
    btn.dataset.celIdx = String(idx);

    const thumbWrap = document.createElement('div');
    thumbWrap.className = `cel-thumb backdrop-${state.backdrop}`;
    const cv = document.createElement('canvas');
    cv.width = 104;
    cv.height = 84;
    cv.className = 'pixel';
    drawThumb(cv, cel.group, cel.idx, useUltra);
    thumbWrap.appendChild(cv);

    const idEl = document.createElement('div');
    idEl.className = 'cel-id';
    idEl.textContent = `${cel.group}:${cel.idx}`;

    const subEl = document.createElement('div');
    subEl.className = 'cel-sub';
    const ms = Math.round((cel.ticks / ANIM_FPS) * 1000);
    subEl.textContent = `${cel.ticks}t (${ms}ms) · ${f ? `${f.w}×${f.h}` : 'missing'}`;

    btn.appendChild(thumbWrap);
    btn.appendChild(idEl);
    btn.appendChild(subEl);
    btn.addEventListener('click', () => {
      state.playing = false;
      updatePlayButton();
      state.selectedCelIdx = idx;
      state.tick = cel.tickStart;
      updateActiveCelUI();
      renderStageCanvas();
    });
    strip.appendChild(btn);
  });

  // Entity states summary table
  document.getElementById('entity-table-title').textContent = `All States · ${entLabel}`;
  const tbody = document.getElementById('entity-states-tbody');
  tbody.innerHTML = '';
  for (const [stKey, sDef] of Object.entries(ent)) {
    const scels = buildCels(sDef);
    const ids = [...new Set(sDef.seq.map(([g, i]) => `${g}:${i}`))];
    const tr = document.createElement('tr');
    if (stKey === state.stateKey) tr.className = 'active';
    const stMs = Math.round((sDef.seq.length / ANIM_FPS) * 1000);
    const previewIds = ids.length > 6 ? `${ids.slice(0, 6).join(', ')} +${ids.length - 6}` : ids.join(', ');
    tr.innerHTML = `
      <td><strong>${stKey}</strong></td>
      <td>${sDef.loop ? 'Loop' : 'Once'}</td>
      <td class="mono" style="color:var(--muted);">${previewIds}</td>
      <td class="num">${ids.length}</td>
      <td class="num">${sDef.seq.length}</td>
      <td class="num">${stMs} ms</td>
    `;
    tr.addEventListener('click', () => selectAnimation(state.entityKey, stKey));
    tbody.appendChild(tr);
  }

  renderStageCanvas();
}

function updateActiveCelUI() {
  document.querySelectorAll('#filmstrip .cel').forEach((el, idx) => {
    el.classList.toggle('active', idx === state.selectedCelIdx);
  });
}

function updatePlayButton() {
  const btn = document.getElementById('btn-play');
  btn.textContent = state.playing ? 'Pause' : 'Play';
  btn.classList.toggle('active', state.playing);
}

function renderStageCanvas() {
  const ent = ANIM_MAP[state.entityKey];
  if (!ent) return;
  const def = ent[state.stateKey];
  const cels = buildCels(def);
  if (!cels.length) return;
  const cel = cels[state.selectedCelIdx] || cels[0];
  const useUltra = state.entityKey === 'hero' && state.heroForm === 'ultra';

  const cv = document.getElementById('stage-canvas');
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);

  const isFlying = ['bat', 'gargoyle', 'wraith', 'blue_wings', 'fire_charge', 'fireball', 'hellfire', 'bolt_violet', 'bolt_emerald', 'bolt_amber', 'relic_violet', 'relic_crimson', 'relic_sapphire', 'relic_gold', 'relic_ember'].includes(state.entityKey);
  const cx = Math.round(cv.width / 2);
  const cy = isFlying ? Math.round(cv.height * 0.52) : Math.round(cv.height * 0.78);

  const auraT = state.playing ? performance.now() / 1000 : state.tick / ANIM_FPS;
  if (useUltra) {
    drawUltraAuraBack(ctx, cx, cy, auraT, { scale: state.zoom * 0.85, heatBoost: 1 });
  }
  const info = drawSpriteOnCanvas(ctx, cel.group, cel.idx, cx, cy, state.zoom, {
    awakened: useUltra,
    showAnchor: state.showAnchor,
    flipX: state.flipX,
  });
  if (useUltra) {
    drawUltraAuraFront(ctx, cx, cy, auraT, { scale: state.zoom * 0.85, heatBoost: 1 });
  }

  document.getElementById('stage-tick').textContent = `Tick ${state.tick + 1} / ${def.seq.length} · Cel ${state.selectedCelIdx + 1} / ${cels.length} · ${cel.group}:${cel.idx}`;

  const frameKv = document.getElementById('frame-kv');
  if (info) {
    const { entry, f, ax, ay, hasOverride, isFlipped } = info;
    const nat = NATURAL_FACING[cel.group] || 1;
    frameKv.innerHTML = `
      <dt>Frame ID</dt><dd>${cel.group}:${cel.idx}</dd>
      <dt>Atlas File</dt><dd>${entry.file}</dd>
      <dt>Crop Origin</dt><dd>${f.x}, ${f.y}</dd>
      <dt>Size (W × H)</dt><dd>${f.w} × ${f.h} px</dd>
      <dt>Anchor (ax, ay)</dt><dd>${ax}, ${ay}${hasOverride ? ' *' : ''}</dd>
      <dt>Cel Hold</dt><dd>${cel.ticks}t (${Math.round((cel.ticks / ANIM_FPS) * 1000)} ms)</dd>
      <dt>Natural Facing</dt><dd>${nat > 0 ? 'Right' : 'Left'}${isFlipped ? ' (flipped)' : ''}</dd>
    `;
  } else {
    frameKv.innerHTML = `<dt>Frame ID</dt><dd>${cel.group}:${cel.idx} (missing)</dd>`;
  }

  document.getElementById('anim-kv').innerHTML = `
    <dt>Entity Key</dt><dd>${state.entityKey}</dd>
    <dt>State Key</dt><dd>${state.stateKey}</dd>
    <dt>Total Cels</dt><dd>${cels.length}</dd>
    <dt>Total Ticks</dt><dd>${def.seq.length}</dd>
    <dt>Duration</dt><dd>${(def.seq.length / ANIM_FPS).toFixed(2)} s</dd>
    <dt>Loop Mode</dt><dd>${def.loop ? 'Loop' : 'One-shot'}</dd>
  `;
}

function getCurrentCopyReference() {
  const ent = ANIM_MAP[state.entityKey];
  const def = ent[state.stateKey];
  const cels = buildCels(def);
  const cel = cels[state.selectedCelIdx] || cels[0];
  const useUltra = state.entityKey === 'hero' && state.heroForm === 'ultra';
  const entry = resolveGroupWithMeta(cel.group, useUltra);
  const f = entry ? entry.frames[cel.idx] : null;
  const ov = ANCHOR_OVERRIDE[`${cel.group}:${cel.idx}`];
  const ax = ov ? ov.ax : (f ? f.ax : '?');
  const ay = ov ? ov.ay : (f ? f.ay : '?');
  const formTag = useUltra ? ' [Ultra]' : '';
  const rect = f ? `rect ${f.x},${f.y} ${f.w}x${f.h}` : 'missing';
  const file = entry ? entry.file : 'unknown';
  return `${state.entityKey}.${state.stateKey}${formTag} -> ${cel.group}:${cel.idx} (cel ${state.selectedCelIdx + 1}/${cels.length}, tick ${cel.tickStart + 1}-${cel.tickStart + cel.ticks}/${def.seq.length}, ${Math.round((cel.ticks / ANIM_FPS) * 1000)}ms, ${file}, ${rect}, anchor ${ax},${ay})`;
}

/* ==================== VIEW 2: SPRITE MAP EXPLORER ==================== */

function renderAtlasGroupList() {
  const { meta } = getAtlasData(state.atlasKey);
  const container = document.getElementById('atlas-group-list');
  const q = state.atlasSearch.trim().toLowerCase();
  container.innerHTML = '';

  const groups = Object.keys(meta).sort();
  const filtered = groups.filter(g => !q || g.toLowerCase().includes(q));

  const allBtn = document.createElement('button');
  allBtn.className = `list-item${state.atlasGroupFilter === null ? ' active' : ''}`;
  const totalFrames = groups.reduce((acc, g) => acc + meta[g].length, 0);
  allBtn.innerHTML = `<span>All Groups</span><span class="meta-num">${totalFrames}</span>`;
  allBtn.addEventListener('click', () => {
    state.atlasGroupFilter = null;
    renderAtlasGroupList();
    drawAtlasCanvas();
  });
  container.appendChild(allBtn);

  const label = document.createElement('div');
  label.className = 'cat-label';
  label.textContent = `${filtered.length} Sprite Groups`;
  container.appendChild(label);

  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No groups match your search.';
    container.appendChild(empty);
    return;
  }

  for (const g of filtered) {
    const btn = document.createElement('button');
    btn.className = `list-item${state.atlasGroupFilter === g ? ' active' : ''}`;
    btn.innerHTML = `<span>${g}</span><span class="meta-num">${meta[g].length}f</span>`;
    btn.addEventListener('click', () => {
      state.atlasGroupFilter = g;
      if (meta[g].length) {
        state.atlasSelected = { group: g, idx: 0 };
        renderAtlasInspector();
      }
      renderAtlasGroupList();
      drawAtlasCanvas();
    });
    container.appendChild(btn);
  }
}

function drawAtlasCanvas() {
  const { img, meta } = getAtlasData(state.atlasKey);
  const cv = document.getElementById('atlas-canvas');
  const z = state.atlasZoom;
  cv.width = Math.round(img.width * z);
  cv.height = Math.round(img.height * z);
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, cv.width, cv.height);

  for (const [g, frames] of Object.entries(meta)) {
    const isDimmed = state.atlasGroupFilter && state.atlasGroupFilter !== g;
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      const rx = f.x * z;
      const ry = f.y * z;
      const rw = f.w * z;
      const rh = f.h * z;
      const isSelected = state.atlasSelected && state.atlasSelected.group === g && state.atlasSelected.idx === i;
      const isHover = state.atlasHover && state.atlasHover.group === g && state.atlasHover.idx === i;

      if (isDimmed) {
        ctx.fillStyle = 'rgba(9, 13, 20, 0.72)';
        ctx.fillRect(rx, ry, rw, rh);
        continue;
      }

      if (state.atlasBoxes || isSelected || isHover) {
        ctx.strokeStyle = isSelected ? '#f1d9a2' : isHover ? '#5ec8ff' : 'rgba(94, 200, 255, 0.42)';
        ctx.lineWidth = isSelected ? 2 : 1;
        ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(1, rw - 1), Math.max(1, rh - 1));
      }

      if (state.atlasAnchors) {
        const ov = ANCHOR_OVERRIDE[`${g}:${i}`];
        const ax = (f.x + (ov ? ov.ax : f.ax)) * z;
        const ay = (f.y + (ov ? ov.ay : f.ay)) * z;
        ctx.strokeStyle = 'rgba(241, 217, 162, 0.8)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ax - 4, ay);
        ctx.lineTo(ax + 4, ay);
        ctx.moveTo(ax, ay - 4);
        ctx.lineTo(ax, ay + 4);
        ctx.stroke();
      }

      if (state.atlasLabels && z >= 0.75) {
        const lbl = `${g}:${i}`;
        ctx.font = '600 10px "JetBrains Mono", monospace';
        const tw = ctx.measureText(lbl).width + 6;
        ctx.fillStyle = isSelected ? 'rgba(214, 178, 110, 0.94)' : 'rgba(9, 13, 20, 0.78)';
        ctx.fillRect(rx, ry, Math.min(tw, rw + 40), 13);
        ctx.fillStyle = isSelected ? '#14110b' : '#edf1f7';
        ctx.fillText(lbl, rx + 3, ry + 10);
      }
    }
  }
}

function hitTestAtlas(ev) {
  const { meta } = getAtlasData(state.atlasKey);
  const cv = document.getElementById('atlas-canvas');
  const rect = cv.getBoundingClientRect();
  const x = (ev.clientX - rect.left) / state.atlasZoom;
  const y = (ev.clientY - rect.top) / state.atlasZoom;
  for (const [g, frames] of Object.entries(meta)) {
    if (state.atlasGroupFilter && state.atlasGroupFilter !== g) continue;
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      if (x >= f.x && x <= f.x + f.w && y >= f.y && y <= f.y + f.h) {
        return { group: g, idx: i };
      }
    }
  }
  return null;
}

function renderAtlasInspector() {
  const { img, meta, def } = getAtlasData(state.atlasKey);
  const preview = document.getElementById('atlas-preview-canvas');
  const pctx = preview.getContext('2d');
  pctx.clearRect(0, 0, preview.width, preview.height);

  const kv = document.getElementById('atlas-frame-kv');
  const usageEl = document.getElementById('atlas-usage-list');
  usageEl.innerHTML = '';

  const sel = state.atlasSelected;
  if (!sel || !meta[sel.group] || !meta[sel.group][sel.idx]) {
    kv.innerHTML = '<dt>Selection</dt><dd>Click a frame</dd>';
    usageEl.innerHTML = '<div class="empty-state">Select any box on the atlas sheet to see details and animation usage.</div>';
    return;
  }

  const f = meta[sel.group][sel.idx];
  const ov = ANCHOR_OVERRIDE[`${sel.group}:${sel.idx}`];
  const ax = ov ? ov.ax : f.ax;
  const ay = ov ? ov.ay : f.ay;

  // Draw zoomed preview with anchor crosshair
  const pad = 12;
  const sc = Math.min((preview.width - pad * 2) / Math.max(1, f.w), (preview.height - pad * 2) / Math.max(1, f.h));
  const dw = Math.round(f.w * sc);
  const dh = Math.round(f.h * sc);
  const ox = Math.round((preview.width - dw) / 2);
  const oy = Math.round((preview.height - dh) / 2);
  pctx.imageSmoothingEnabled = false;
  pctx.drawImage(img, f.x, f.y, f.w, f.h, ox, oy, dw, dh);
  const px = ox + Math.round(ax * sc);
  const py = oy + Math.round(ay * sc);
  pctx.strokeStyle = '#5ec8ff';
  pctx.lineWidth = 1;
  pctx.beginPath();
  pctx.moveTo(px - 8, py + 0.5); pctx.lineTo(px + 8, py + 0.5);
  pctx.moveTo(px + 0.5, py - 8); pctx.lineTo(px + 0.5, py + 8);
  pctx.stroke();

  kv.innerHTML = `
    <dt>Frame ID</dt><dd>${sel.group}:${sel.idx}</dd>
    <dt>Atlas File</dt><dd>${def.file.replace('./assets/', '')}</dd>
    <dt>Position (x, y)</dt><dd>${f.x}, ${f.y}</dd>
    <dt>Size (w × h)</dt><dd>${f.w} × ${f.h} px</dd>
    <dt>Anchor (ax, ay)</dt><dd>${ax}, ${ay}${ov ? ' *' : ''}</dd>
    <dt>Group Frames</dt><dd>${meta[sel.group].length}</dd>
  `;

  const uses = reverseUsage.get(`${sel.group}:${sel.idx}`) || [];
  if (!uses.length) {
    usageEl.innerHTML = '<div class="empty-state">Not referenced in ANIM_MAP (likely portrait, spell bolt, or unused cel).</div>';
    return;
  }
  for (const u of uses) {
    const btn = document.createElement('button');
    btn.className = 'usage-btn';
    btn.textContent = `${u.entKey}.${u.stKey} -> inspect`;
    btn.addEventListener('click', () => {
      if (state.atlasKey === 'ui' && u.entKey === 'hero') state.heroForm = 'ultra';
      else state.heroForm = 'base';
      switchView('animations');
      selectAnimation(u.entKey, u.stKey);
    });
    usageEl.appendChild(btn);
  }
}

function renderAtlasExplorer() {
  const { img, meta, def } = getAtlasData(state.atlasKey);
  const groups = Object.keys(meta);
  const totalFrames = groups.reduce((acc, g) => acc + meta[g].length, 0);

  document.getElementById('atlas-title').textContent = def.label;
  document.getElementById('atlas-meta').innerHTML = [
    `<span class="mono">${def.file.replace('./', '')}</span>`,
    `<span class="meta-sep">·</span>`,
    `<span class="mono">${img.width} × ${img.height} px</span>`,
    `<span class="meta-sep">·</span>`,
    `<span class="mono">${groups.length} groups</span>`,
    `<span class="meta-sep">·</span>`,
    `<span class="mono">${totalFrames} frames</span>`,
  ].join('');

  document.querySelectorAll('[data-atlas]').forEach(b => {
    b.classList.toggle('active', b.dataset.atlas === state.atlasKey);
  });

  if (!state.atlasSelected || !meta[state.atlasSelected.group]) {
    const first = groups.sort()[0];
    state.atlasSelected = first ? { group: first, idx: 0 } : null;
  }
  renderAtlasGroupList();
  drawAtlasCanvas();
  renderAtlasInspector();
}

/* ==================== VIEW 3: HERO ULTRA COMPARE ==================== */

function renderCompareView() {
  const grid = document.getElementById('compare-grid');
  if (state.compareCards.length) {
    drawCompareFrames();
    return;
  }
  grid.innerHTML = '';
  for (const [stKey, def] of Object.entries(ANIM_MAP.hero)) {
    const cels = buildCels(def);
    const card = document.createElement('article');
    card.className = 'compare-card';

    const head = document.createElement('div');
    head.className = 'compare-head';
    head.innerHTML = `<div><h3>${stKey}</h3><div class="compare-sub">${cels.length} cels · ${def.seq.length}t · ${Math.round((def.seq.length / ANIM_FPS) * 1000)}ms</div></div>`;
    const copyBtn = document.createElement('button');
    copyBtn.className = 'btn';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', () => {
      const ids = cels.map(c => `${c.group}:${c.idx}`).join(', ');
      flashCopy(copyBtn, `hero.${stKey} (${cels.length} cels, ${def.seq.length}t): ${ids}`, 'Copy');
    });
    head.appendChild(copyBtn);

    const stage = document.createElement('div');
    stage.className = 'compare-stage';

    const leftHalf = document.createElement('div');
    leftHalf.className = `compare-half backdrop-${state.compareBackdrop}`;
    leftHalf.innerHTML = `<span class="compare-label">Base</span>`;
    const cvBase = document.createElement('canvas');
    cvBase.width = 210; cvBase.height = 170; cvBase.className = 'pixel';
    leftHalf.appendChild(cvBase);

    const rightHalf = document.createElement('div');
    rightHalf.className = `compare-half backdrop-${state.compareBackdrop}`;
    rightHalf.innerHTML = `<span class="compare-label">Ultra</span>`;
    const cvUltra = document.createElement('canvas');
    cvUltra.width = 210; cvUltra.height = 170; cvUltra.className = 'pixel';
    rightHalf.appendChild(cvUltra);

    stage.appendChild(leftHalf);
    stage.appendChild(rightHalf);

    const foot = document.createElement('div');
    foot.className = 'compare-foot';
    const metaSpan = document.createElement('span');
    metaSpan.className = 'compare-sub';
    metaSpan.textContent = def.loop ? 'Looping' : 'One-shot';
    const inspectBtn = document.createElement('button');
    inspectBtn.className = 'btn';
    inspectBtn.textContent = 'Inspect Frames';
    inspectBtn.addEventListener('click', () => {
      state.heroForm = 'ultra';
      switchView('animations');
      selectAnimation('hero', stKey);
    });
    foot.appendChild(metaSpan);
    foot.appendChild(inspectBtn);

    card.appendChild(head);
    card.appendChild(stage);
    card.appendChild(foot);
    grid.appendChild(card);

    state.compareCards.push({ stKey, def, cvBase, cvUltra, leftHalf, rightHalf, metaSpan });
  }
  drawCompareFrames();
}

function drawCompareFrames() {
  for (const item of state.compareCards) {
    const { def, cvBase, cvUltra, leftHalf, rightHalf } = item;
    setBackdropClass(leftHalf, state.compareBackdrop);
    setBackdropClass(rightHalf, state.compareBackdrop);
    const tick = Math.floor(state.compareTime * ANIM_FPS) % def.seq.length;
    const [g, idx] = def.seq[tick];
    const bctx = cvBase.getContext('2d');
    const uctx = cvUltra.getContext('2d');
    bctx.clearRect(0, 0, cvBase.width, cvBase.height);
    uctx.clearRect(0, 0, cvUltra.width, cvUltra.height);

    const entry = resolveGroupWithMeta(g, false);
    const f = entry ? entry.frames[idx] : null;
    const zoom = f ? Math.min(1.5, Math.min(165 / Math.max(1, f.w), 130 / Math.max(1, f.h))) : 1;
    const cx = Math.round(cvBase.width * 0.46);
    const cy = Math.round(cvBase.height * 0.80);

    drawSpriteOnCanvas(bctx, g, idx, cx, cy, zoom, { awakened: false, showAnchor: state.compareAnchors });
    drawUltraAuraBack(uctx, cx, cy, state.compareTime, { scale: zoom * 0.9, heatBoost: 0.92 });
    drawSpriteOnCanvas(uctx, g, idx, cx, cy, zoom, { awakened: true, showAnchor: state.compareAnchors });
    drawUltraAuraFront(uctx, cx, cy, state.compareTime, { scale: zoom * 0.9, heatBoost: 0.92 });
  }
}

/* ==================== VIEW 4: GALLERY ==================== */

let galleryRendered = false;
function renderGalleryView() {
  if (galleryRendered) return;
  galleryRendered = true;

  document.getElementById('gallery-meta').innerHTML = [
    `<span class="mono">${PORTRAIT_GROUPS.length} portraits</span>`,
    `<span class="meta-sep">·</span>`,
    `<span class="mono">${BG_ASSETS.length} room backgrounds</span>`,
    `<span class="meta-sep">·</span>`,
    `<span class="mono">${STATIC_ASSETS.length} sheets &amp; static images</span>`,
  ].join('');

  const pRow = document.getElementById('portraits-row');
  for (const p of PORTRAIT_GROUPS) {
    const entry = resolveGroupWithMeta(p.group, p.ultra);
    if (!entry || !entry.frames[0]) continue;
    const f = entry.frames[0];
    const card = document.createElement('div');
    card.className = 'portrait-card';
    const cv = document.createElement('canvas');
    cv.width = 96; cv.height = 96; cv.className = 'pixel';
    drawThumb(cv, p.group, 0, p.ultra);
    const title = document.createElement('div');
    title.className = 'gallery-title';
    title.textContent = p.label;
    const sub = document.createElement('div');
    sub.className = 'mono';
    sub.style.cssText = 'font-size:11px;color:var(--muted);';
    sub.textContent = `${p.group}:0 · ${f.w}×${f.h}`;
    card.appendChild(cv);
    card.appendChild(title);
    card.appendChild(sub);
    pRow.appendChild(card);
  }

  const bgGrid = document.getElementById('backgrounds-grid');
  for (const bg of BG_ASSETS) {
    const imgObj = assets.bgs[bg.key];
    const dims = imgObj ? `${imgObj.naturalWidth} × ${imgObj.naturalHeight}` : 'image';
    bgGrid.appendChild(makeGalleryCard(bg.title, bg.file, `${bg.rooms} · ${dims}`, false));
  }

  const stGrid = document.getElementById('static-grid');
  for (const s of STATIC_ASSETS) {
    stGrid.appendChild(makeGalleryCard(s.title, s.file, s.desc, s.contain));
  }
}

function makeGalleryCard(title, file, desc, contain) {
  const card = document.createElement('button');
  card.className = 'gallery-card';
  card.innerHTML = `
    <div class="gallery-media${contain ? ' contain' : ''}">
      <img src="${file}" alt="${title}" loading="lazy" referrerpolicy="no-referrer" />
    </div>
    <div class="gallery-body">
      <div class="gallery-title">${title}</div>
      <div class="gallery-meta">${desc}</div>
      <div class="gallery-meta mono" style="font-size:11px;">${file.replace('./', '')}</div>
    </div>
  `;
  const img = card.querySelector('img');
  card.addEventListener('click', () => {
    const dims = img.naturalWidth ? `${img.naturalWidth} × ${img.naturalHeight} px` : '';
    openLightbox(title, file, `${file.replace('./', '')}${dims ? ` · ${dims}` : ''}`);
  });
  return card;
}

function openLightbox(title, src, meta) {
  document.getElementById('lightbox-title').textContent = title;
  document.getElementById('lightbox-meta').textContent = meta;
  document.getElementById('lightbox-img').src = src;
  document.getElementById('lightbox').classList.add('open');
}

function closeLightbox() {
  document.getElementById('lightbox').classList.remove('open');
}

/* ==================== WIRING & LOOP ==================== */

function wireEvents() {
  document.querySelectorAll('.nav-tab').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.getElementById('anim-search').addEventListener('input', e => {
    state.animSearch = e.target.value;
    renderAnimSidebar();
  });

  document.querySelectorAll('[data-backdrop]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.backdrop = btn.dataset.backdrop;
      document.querySelectorAll('[data-backdrop]').forEach(b => b.classList.toggle('active', b === btn));
      setBackdropClass(document.getElementById('stage-backdrop'), state.backdrop);
      document.querySelectorAll('#filmstrip .cel-thumb').forEach(el => setBackdropClass(el, state.backdrop));
    });
  });

  document.querySelectorAll('#hero-form-toggle button').forEach(btn => {
    btn.addEventListener('click', () => {
      state.heroForm = btn.dataset.form;
      renderAnimWorkbench();
    });
  });

  document.getElementById('btn-play').addEventListener('click', () => {
    state.playing = !state.playing;
    updatePlayButton();
  });

  const stepCel = delta => {
    const def = ANIM_MAP[state.entityKey][state.stateKey];
    const cels = buildCels(def);
    state.playing = false;
    updatePlayButton();
    state.selectedCelIdx = (state.selectedCelIdx + delta + cels.length) % cels.length;
    state.tick = cels[state.selectedCelIdx].tickStart;
    updateActiveCelUI();
    renderStageCanvas();
  };
  document.getElementById('btn-prev').addEventListener('click', () => stepCel(-1));
  document.getElementById('btn-next').addEventListener('click', () => stepCel(1));

  document.getElementById('sel-speed').addEventListener('change', e => {
    state.speed = Number(e.target.value) || 1;
  });
  document.getElementById('sel-zoom').addEventListener('change', e => {
    state.zoom = Number(e.target.value) || 2;
    renderStageCanvas();
  });

  document.getElementById('btn-anchor').addEventListener('click', e => {
    state.showAnchor = !state.showAnchor;
    e.currentTarget.classList.toggle('active', state.showAnchor);
    renderStageCanvas();
  });
  document.getElementById('btn-flip').addEventListener('click', e => {
    state.flipX = !state.flipX;
    e.currentTarget.classList.toggle('active', state.flipX);
    renderStageCanvas();
  });

  document.getElementById('btn-copy-ref').addEventListener('click', e => {
    flashCopy(e.currentTarget, getCurrentCopyReference(), 'Copy Reference');
  });

  // Sprite Map Explorer events
  document.querySelectorAll('[data-atlas]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.atlasKey = btn.dataset.atlas;
      state.atlasGroupFilter = null;
      state.atlasHover = null;
      state.atlasSelected = null;
      renderAtlasExplorer();
    });
  });

  document.getElementById('atlas-search').addEventListener('input', e => {
    state.atlasSearch = e.target.value;
    renderAtlasGroupList();
  });

  document.getElementById('atlas-zoom').addEventListener('change', e => {
    state.atlasZoom = Number(e.target.value) || 1;
    drawAtlasCanvas();
  });
  document.getElementById('btn-atlas-boxes').addEventListener('click', e => {
    state.atlasBoxes = !state.atlasBoxes;
    e.currentTarget.classList.toggle('active', state.atlasBoxes);
    drawAtlasCanvas();
  });
  document.getElementById('btn-atlas-labels').addEventListener('click', e => {
    state.atlasLabels = !state.atlasLabels;
    e.currentTarget.classList.toggle('active', state.atlasLabels);
    drawAtlasCanvas();
  });
  document.getElementById('btn-atlas-anchors').addEventListener('click', e => {
    state.atlasAnchors = !state.atlasAnchors;
    e.currentTarget.classList.toggle('active', state.atlasAnchors);
    drawAtlasCanvas();
  });

  const atlasCv = document.getElementById('atlas-canvas');
  atlasCv.addEventListener('mousemove', ev => {
    const hit = hitTestAtlas(ev);
    const changed = JSON.stringify(hit) !== JSON.stringify(state.atlasHover);
    if (changed) {
      state.atlasHover = hit;
      atlasCv.style.cursor = hit ? 'pointer' : 'crosshair';
      drawAtlasCanvas();
    }
  });
  atlasCv.addEventListener('mouseleave', () => {
    if (state.atlasHover) { state.atlasHover = null; drawAtlasCanvas(); }
  });
  atlasCv.addEventListener('click', ev => {
    const hit = hitTestAtlas(ev);
    if (hit) {
      state.atlasSelected = hit;
      drawAtlasCanvas();
      renderAtlasInspector();
    }
  });

  document.getElementById('btn-atlas-copy').addEventListener('click', e => {
    const sel = state.atlasSelected;
    if (!sel) return;
    const { meta, def } = getAtlasData(state.atlasKey);
    const f = meta[sel.group]?.[sel.idx];
    if (!f) return;
    const ov = ANCHOR_OVERRIDE[`${sel.group}:${sel.idx}`];
    const ax = ov ? ov.ax : f.ax;
    const ay = ov ? ov.ay : f.ay;
    flashCopy(e.currentTarget, `${def.file.replace('./assets/', '')} -> ${sel.group}:${sel.idx} (x:${f.x}, y:${f.y}, w:${f.w}, h:${f.h}, ax:${ax}, ay:${ay})`, 'Copy Frame Coordinates');
  });

  // Compare view controls
  document.getElementById('btn-compare-play').addEventListener('click', e => {
    state.comparePlaying = !state.comparePlaying;
    e.currentTarget.textContent = state.comparePlaying ? 'Pause All' : 'Play All';
    e.currentTarget.classList.toggle('active', state.comparePlaying);
  });
  document.getElementById('btn-compare-anchor').addEventListener('click', e => {
    state.compareAnchors = !state.compareAnchors;
    e.currentTarget.classList.toggle('active', state.compareAnchors);
    drawCompareFrames();
  });
  document.querySelectorAll('[data-cbackdrop]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.compareBackdrop = btn.dataset.cbackdrop;
      document.querySelectorAll('[data-cbackdrop]').forEach(b => b.classList.toggle('active', b === btn));
      drawCompareFrames();
    });
  });

  // Lightbox
  document.getElementById('btn-close-lightbox').addEventListener('click', closeLightbox);
  document.getElementById('lightbox').addEventListener('click', e => {
    if (e.target.id === 'lightbox') closeLightbox();
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
    if (e.key === 'Escape') { closeLightbox(); return; }
    if (state.view === 'animations') {
      if (e.code === 'Space') {
        e.preventDefault();
        state.playing = !state.playing;
        updatePlayButton();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepCel(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepCel(1);
      }
    }
  });
}

let lastTime = 0;
function loop(now) {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;

  if (state.view === 'animations' && state.playing) {
    const def = ANIM_MAP[state.entityKey][state.stateKey];
    const cels = buildCels(def);
    state.tickAccum += dt * ANIM_FPS * state.speed;
    if (state.tickAccum >= 1) {
      const steps = Math.floor(state.tickAccum);
      state.tickAccum -= steps;
      state.tick = (state.tick + steps) % def.seq.length;
      const newCel = celIndexForTick(cels, state.tick);
      if (newCel !== state.selectedCelIdx) {
        state.selectedCelIdx = newCel;
        updateActiveCelUI();
      }
      renderStageCanvas();
    } else if (state.entityKey === 'hero' && state.heroForm === 'ultra') {
      renderStageCanvas();
    }
  } else if (state.view === 'compare' && state.comparePlaying) {
    state.compareTime += dt;
    drawCompareFrames();
  }

  requestAnimationFrame(loop);
}

async function init() {
  if (new URLSearchParams(window.location.search).get('admin') === 'true') {
    const playLink = document.querySelector('a.btn-primary[href="./"]');
    if (playLink) playLink.href = './?admin=true';
  }
  try {
    await loadAllAssets();
    buildReverseUsage();
    document.getElementById('loading-view').style.display = 'none';
    document.getElementById('app').style.display = 'block';
    wireEvents();
    renderAnimSidebar();
    renderAnimWorkbench();
    lastTime = performance.now();
    requestAnimationFrame(loop);
  } catch (err) {
    document.getElementById('loading-view').style.display = 'none';
    const ev = document.getElementById('error-view');
    ev.style.display = 'block';
    document.getElementById('error-msg').textContent = err?.message || 'Failed to load sprite atlases.';
  }
}

init();
