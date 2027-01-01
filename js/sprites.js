// Dual-Atlas Sprite Loader & TRUE 30 FPS Animation Sprite Mapper
// Zero static picture motion: every entity maps its state onto explicit 30-FPS sprite frame sequences.

export const ANIM_FPS = 30;

export const assets = {
  atlasBase: null,
  metaBase: null,
  atlasExt: null,
  metaExt: null,
  atlasHeroUI: null,
  metaHeroUI: null,
  bgs: {},
  ready: false,
};

// Canonical natural facing direction of each sprite group (+1 = faces right, -1 = faces left)
export const NATURAL_FACING = {
  idle: 1, run: 1, jump: 1, atk1: 1, atk2: 1, atk3: 1, dash: 1, plunge: 1, spell: 1, hurt: 1, die: 1,
  hero_uppercut: 1, hero_parry: 1, hero_crouch: 1, crouch_slash: 1, hero_charge: 1, hero_fsmash: 1,
  portrait: 1, spell_bolt: 1,
  // Legacy enemy sprites in atlas.webp naturally face RIGHT (skeleton[1] mirrored -> corrected via FRAME_FLIP!)
  skeleton: 1, bat: 1, knight: 1, wraith: 1,
  // Malakor attacks [1,2] face RIGHT; standing pose boss[0] faces LEFT -> normalize via FRAME_FLIP!
  boss: 1, malakor_idle: -1,
  // All extended sprites in atlas_ext.webp are normalized to face RIGHT (+1)
  gargoyle: 1, cultist: 1, hellhound: 1, executioner: 1,
  boss_vexis: 1, vexis_hover: 1,
  boss_kronos: 1, kronos_idle: 1,
  portrait_malakor: 1, portrait_vexis: 1, portrait_kronos: 1,
  relic_violet: 1, relic_crimson: 1, relic_sapphire: 1, relic_gold: 1, relic_ember: 1,
  bolt_violet: 1, bolt_emerald: 1, bolt_amber: 1,
  blue_wings: 1, fire_charge: 1, fireball: 1, hellfire: 1,
};

// Individual sprite frames that face opposite their group's natural direction
export const FRAME_FLIP = {
  'skeleton:1': true,
  'boss:0': true,
};

// Torso- and feet-locked anchor overrides so enemies NEVER jump sideways/vertically between frames!
export const ANCHOR_OVERRIDE = {
  // Flying enemies: torso-center anchored (paired with drawY = e.y - e.h * 0.5 in main.js)
  'gargoyle:0': { ax: 52, ay: 47 },
  'gargoyle:1': { ax: 82, ay: 44 },
  'gargoyle:2': { ax: 85, ay: 43 },
  'gargoyle:3': { ax: 78, ay: 45 },
  'bat:0':      { ax: 41, ay: 30 },
  'bat:1':      { ax: 49, ay: 19 },
  'bat:2':      { ax: 32, ay: 26 },
  'wraith:0':   { ax: 39, ay: 52 },
  'wraith:1':   { ax: 40, ay: 51 },
  'wraith:2':   { ax: 45, ay: 47 },
  // Grounded enemies: feet-bottom anchored with skull/torso horizontal lock
  'knight:0':      { ax: 23, ay: 105 },
  'knight:1':      { ax: 32, ay: 93 },
  'knight:2':      { ax: 39, ay: 92 },
  'skeleton:0':    { ax: 42, ay: 86 },
  'skeleton:1':    { ax: 31, ay: 86 },
  'skeleton:2':    { ax: 36, ay: 85 },
  'skeleton:3':    { ax: 41, ay: 80 },
  'executioner:0': { ax: 42, ay: 114 },
  'executioner:1': { ax: 36, ay: 114 },
  'executioner:2': { ax: 40, ay: 114 },
  'executioner:3': { ax: 34, ay: 114 },
  'executioner:4': { ax: 86, ay: 114 },
  'hellhound:0':   { ax: 60, ay: 68 },
  'hellhound:1':   { ax: 76, ay: 68 },
  'hellhound:2':   { ax: 57, ay: 68 },
  'hellhound:3':   { ax: 76, ay: 68 },
  'cultist:0':     { ax: 26, ay: 96 },
  'cultist:1':     { ax: 26, ay: 96 },
  'cultist:2':     { ax: 31, ay: 96 },
  'cultist:3':     { ax: 28, ay: 96 },
  'cultist:4':     { ax: 30, ay: 96 },
  // Spectral blue batwings: exact inner shoulder-root Y lock so the roots NEVER jump during a flap!
  'blue_wings:0':  { ax: 76, ay: 55 },
  'blue_wings:1':  { ax: 82, ay: 43 },
  'blue_wings:2':  { ax: 70, ay: 47 },
  'blue_wings:3':  { ax: 65, ay: 45 },
  'blue_wings:4':  { ax: 78, ay: 16 },
  'blue_wings:5':  { ax: 71, ay: 47 },
};

// Helper to repeat key poses at exact 30 FPS frame durations (e.g. hold 2-4 ticks per cel just like classic anime/SotN!)
function hold(entries) {
  const out = [];
  for (const [group, idx, ticks] of entries) {
    for (let i = 0; i < ticks; i++) out.push([group, idx]);
  }
  return out;
}

// Explicit 30-FPS Sprite Animation State Maps for EVERY entity in the game!
// Total sequence lengths guarantee fluid 30 fps frame stepping (1 tick = 1/30s = 33.33ms).
export const ANIM_MAP = {
  hero: {
    idle:     { fps: 30, loop: true,  seq: hold([['idle',0,5],['idle',1,5],['idle',2,5],['idle',3,5],['idle',4,5]]) },
    run:      { fps: 30, loop: true,  seq: hold([['run',0,2],['run',1,2],['run',2,2],['run',3,2],['run',4,2],['run',5,2],['run',6,2],['run',7,2]]) },
    jump:     { fps: 30, loop: false, seq: hold([['jump',0,2],['jump',1,3],['jump',2,4],['jump',3,5],['jump',4,4],['jump',5,4]]) },
    crouch:   { fps: 30, loop: true,  seq: hold([['hero_crouch',0,12],['hero_crouch',1,12],['hero_crouch',2,12]]) },
    crouch_slash: { fps: 30, loop: false, seq: hold([['crouch_slash',0,2],['crouch_slash',1,2],['crouch_slash',2,3],['crouch_slash',3,2],['crouch_slash',4,2],['crouch_slash',5,2]]) },
    guard:    { fps: 30, loop: false, seq: hold([['hero_parry',0,2],['hero_parry',1,2],['hero_parry',2,2],['hero_parry',3,10]]) },
    charge:   { fps: 30, loop: true,  seq: hold([['hero_charge',0,5],['hero_charge',1,5],['hero_charge',2,5],['hero_charge',3,5],['hero_charge',4,5]]) },
    fsmash:   { fps: 30, loop: false, seq: hold([['hero_fsmash',0,2],['hero_fsmash',1,2],['hero_fsmash',2,3],['hero_fsmash',3,2],['hero_fsmash',4,2],['hero_fsmash',5,4],['hero_fsmash',6,3],['hero_fsmash',7,4],['hero_fsmash',8,3]]) },
    atk1:     { fps: 30, loop: false, seq: hold([['atk1',0,2],['atk1',1,2],['atk1',2,2],['atk1',3,2],['atk1',4,3],['atk1',5,2],['atk1',6,2],['atk1',7,2]]) },
    atk2:     { fps: 30, loop: false, seq: hold([['atk2',0,2],['atk2',1,2],['atk2',2,2],['atk2',3,3],['atk2',4,2],['atk2',5,2],['atk2',6,2],['atk2',7,2]]) },
    atk3:     { fps: 30, loop: false, seq: hold([['atk3',0,2],['atk3',1,2],['atk3',2,2],['atk3',3,2],['atk3',4,2],['atk3',5,4],['atk3',6,2],['atk3',7,2],['atk3',8,2],['atk3',9,2]]) },
    uppercut: { fps: 30, loop: false, seq: hold([['hero_uppercut',0,2],['hero_uppercut',1,2],['hero_uppercut',2,2],['hero_uppercut',3,3],['hero_uppercut',4,2],['hero_uppercut',5,2],['hero_uppercut',6,2],['hero_uppercut',7,2]]) },
    plunge:   { fps: 30, loop: true,  seq: hold([['plunge',0,2],['plunge',1,2],['plunge',2,2],['plunge',3,2],['plunge',4,2],['plunge',5,2]]) },
    dash:     { fps: 30, loop: false, seq: hold([['dash',0,2],['dash',1,4],['dash',2,2]]) },
    backdash: { fps: 30, loop: false, seq: hold([['jump',5,2],['dash',2,3],['dash',0,2]]) },
    spell:    { fps: 30, loop: false, seq: hold([['spell',0,2],['spell',1,2],['spell',2,2],['spell',3,2],['spell',4,3],['spell',5,2],['spell',6,2],['spell',7,2]]) },
    hurt:     { fps: 30, loop: false, seq: hold([['hurt',0,3],['hurt',1,3],['hurt',2,4]]) },
    die:      { fps: 30, loop: false, seq: hold([['die',0,4],['die',1,5],['die',2,5],['die',3,8]]) },
  },
  skeleton: {
    idle:   { fps: 30, loop: true,  seq: hold([['skeleton',0,10],['skeleton',2,10]]) },
    walk:   { fps: 30, loop: true,  seq: hold([['skeleton',1,6],['skeleton',0,5],['skeleton',2,6],['skeleton',0,5]]) },
    attack: { fps: 30, loop: false, seq: hold([['skeleton',0,4],['skeleton',2,4],['skeleton',3,6],['skeleton',0,4]]) },
  },
  bat: {
    idle:   { fps: 30, loop: true,  seq: hold([['bat',0,5],['bat',1,4],['bat',2,5],['bat',1,4]]) },
    walk:   { fps: 30, loop: true,  seq: hold([['bat',0,4],['bat',1,3],['bat',2,4],['bat',1,3]]) },
    attack: { fps: 30, loop: false, seq: hold([['bat',2,3],['bat',1,3],['bat',0,3],['bat',2,3]]) },
  },
  knight: {
    idle:   { fps: 30, loop: true,  seq: hold([['knight',0,10],['knight',1,8]]) },
    walk:   { fps: 30, loop: true,  seq: hold([['knight',0,7],['knight',1,7]]) },
    attack: { fps: 30, loop: false, seq: hold([['knight',0,5],['knight',1,4],['knight',2,7],['knight',0,4]]) },
  },
  wraith: {
    idle:   { fps: 30, loop: true,  seq: hold([['wraith',0,8],['wraith',1,8]]) },
    walk:   { fps: 30, loop: true,  seq: hold([['wraith',0,7],['wraith',1,7]]) },
    cast:   { fps: 30, loop: false, seq: hold([['wraith',0,4],['wraith',1,4],['wraith',2,8],['wraith',1,4]]) },
  },
  gargoyle: {
    // Keep wings open across steady hover & flight cycles — eliminates teleporting between perched[0] and wide[2]!
    idle:   { fps: 30, loop: true,  seq: hold([['gargoyle',1,7],['gargoyle',2,7]]) },
    walk:   { fps: 30, loop: true,  seq: hold([['gargoyle',1,6],['gargoyle',2,6]]) },
    attack: { fps: 30, loop: false, seq: hold([['gargoyle',1,4],['gargoyle',3,9],['gargoyle',2,4]]) },
  },
  cultist: {
    idle:   { fps: 30, loop: true,  seq: hold([['cultist',0,8],['cultist',1,8]]) },
    walk:   { fps: 30, loop: true,  seq: hold([['cultist',2,6],['cultist',1,6],['cultist',2,6],['cultist',0,6]]) },
    cast:   { fps: 30, loop: false, seq: hold([['cultist',3,5],['cultist',4,8],['cultist',3,4],['cultist',0,4]]) },
  },
  hellhound: {
    idle:   { fps: 30, loop: true,  seq: hold([['hellhound',0,8],['hellhound',1,7]]) },
    walk:   { fps: 30, loop: true,  seq: hold([['hellhound',0,4],['hellhound',1,4],['hellhound',2,4],['hellhound',1,4]]) },
    attack: { fps: 30, loop: false, seq: hold([['hellhound',0,3],['hellhound',2,4],['hellhound',3,6],['hellhound',1,3]]) },
  },
  executioner: {
    idle:   { fps: 30, loop: true,  seq: hold([['executioner',0,9],['executioner',1,8]]) },
    walk:   { fps: 30, loop: true,  seq: hold([['executioner',0,6],['executioner',1,6],['executioner',2,6],['executioner',1,6]]) },
    attack: { fps: 30, loop: false, seq: hold([['executioner',2,4],['executioner',3,6],['executioner',4,7],['executioner',0,5]]) },
  },
  boss_malakor: {
    idle:       { fps: 30, loop: true,  seq: hold([['malakor_idle',0,3],['malakor_idle',1,3],['malakor_idle',2,3],['malakor_idle',3,3]]) },
    windup:     { fps: 30, loop: false, seq: hold([['boss',0,2],['boss',1,5],['malakor_idle',2,2]]) },
    cleave:     { fps: 30, loop: false, seq: hold([['boss',1,2],['boss',2,6],['malakor_idle',1,3]]) },
    cast:       { fps: 30, loop: true,  seq: hold([['boss',3,3],['malakor_idle',2,2],['boss',3,3],['malakor_idle',3,2]]) },
    dash_swarm: { fps: 30, loop: true,  seq: hold([['boss',1,2],['boss',2,2],['boss',3,2]]) },
  },
  boss_vexis: {
    idle:       { fps: 30, loop: true,  seq: hold([['vexis_hover',0,3],['vexis_hover',1,3],['vexis_hover',2,3],['vexis_hover',3,3]]) },
    windup:     { fps: 30, loop: false, seq: hold([['boss_vexis',0,2],['boss_vexis',1,6],['vexis_hover',2,2]]) },
    cleave:     { fps: 30, loop: false, seq: hold([['boss_vexis',1,2],['boss_vexis',2,6],['vexis_hover',1,3]]) },
    cast:       { fps: 30, loop: true,  seq: hold([['boss_vexis',3,3],['vexis_hover',2,2],['boss_vexis',3,3],['boss_vexis',1,2]]) },
    dash_swarm: { fps: 30, loop: true,  seq: hold([['boss_vexis',3,2],['boss_vexis',2,2],['vexis_hover',2,2]]) },
  },
  boss_kronos: {
    idle:       { fps: 30, loop: true,  seq: hold([['kronos_idle',0,3],['kronos_idle',1,3],['kronos_idle',2,3],['kronos_idle',3,3]]) },
    windup:     { fps: 30, loop: false, seq: hold([['boss_kronos',4,2],['boss_kronos',1,6],['boss_kronos',4,2]]) },
    cleave:     { fps: 30, loop: false, seq: hold([['boss_kronos',1,2],['boss_kronos',2,4],['boss_kronos',5,5],['boss_kronos',4,2]]) },
    cast:       { fps: 30, loop: true,  seq: hold([['boss_kronos',3,4],['kronos_idle',2,2],['boss_kronos',3,4],['boss_kronos',4,2]]) },
    dash_swarm: { fps: 30, loop: true,  seq: hold([['boss_kronos',5,2],['boss_kronos',2,2],['boss_kronos',1,2]]) },
  },
  bolt_violet:  { loop: { fps: 30, loop: true, seq: hold([['bolt_violet',0,2],['bolt_violet',1,2],['bolt_violet',2,2],['bolt_violet',3,2],['bolt_violet',4,2],['bolt_violet',5,2]]) } },
  bolt_emerald: { loop: { fps: 30, loop: true, seq: hold([['bolt_emerald',0,2],['bolt_emerald',1,2],['bolt_emerald',2,2],['bolt_emerald',3,2],['bolt_emerald',4,2],['bolt_emerald',5,2]]) } },
  bolt_amber:   { loop: { fps: 30, loop: true, seq: hold([['bolt_amber',0,2],['bolt_amber',1,2],['bolt_amber',2,2],['bolt_amber',3,2],['bolt_amber',4,2],['bolt_amber',5,2]]) } },
  relic_violet:   { loop: { fps: 30, loop: true, seq: hold([['relic_violet',0,3],['relic_violet',1,3],['relic_violet',2,3],['relic_violet',3,3],['relic_violet',4,3],['relic_violet',5,3]]) } },
  relic_crimson:  { loop: { fps: 30, loop: true, seq: hold([['relic_crimson',0,3],['relic_crimson',1,3],['relic_crimson',2,3],['relic_crimson',3,3],['relic_crimson',4,3],['relic_crimson',5,3]]) } },
  relic_sapphire: { loop: { fps: 30, loop: true, seq: hold([['relic_sapphire',0,3],['relic_sapphire',1,3],['relic_sapphire',2,3],['relic_sapphire',3,3],['relic_sapphire',4,3],['relic_sapphire',5,3]]) } },
  relic_gold:     { loop: { fps: 30, loop: true, seq: hold([['relic_gold',0,3],['relic_gold',1,3],['relic_gold',2,3],['relic_gold',3,3],['relic_gold',4,3],['relic_gold',5,3]]) } },
  relic_ember:    { loop: { fps: 30, loop: true, seq: hold([['relic_ember',0,3],['relic_ember',1,3],['relic_ember',2,3],['relic_ember',3,3],['relic_ember',4,3],['relic_ember',5,3]]) } },
  blue_wings:     {
    // Single smooth non-looping downstroke flap: raised [0] -> wide spread [1] -> sweeping arch [2] -> tucked [4]
    flap: { fps: 30, loop: false, seq: hold([['blue_wings',0,3],['blue_wings',1,4],['blue_wings',2,4],['blue_wings',4,5]]) },
  },
  fire_charge:    { loop: { fps: 30, loop: true, seq: hold([['fire_charge',0,2],['fire_charge',1,2],['fire_charge',2,2],['fire_charge',3,2],['fire_charge',4,2],['fire_charge',5,2]]) } },
  fireball:       { loop: { fps: 30, loop: true, seq: hold([['fireball',0,2],['fireball',1,2],['fireball',2,2],['fireball',3,2],['fireball',4,2],['fireball',5,2]]) } },
  hellfire:       { loop: { fps: 30, loop: true, seq: hold([['hellfire',0,2],['hellfire',1,2],['hellfire',2,2],['hellfire',3,2],['hellfire',4,2],['hellfire',5,2]]) } },
};

function loadImage(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

export async function loadAllAssets() {
  const bgKeys = ['bridge', 'courtyard', 'cathedral', 'catacombs', 'library', 'clocktower', 'sanctum'];
  const V = '?v=guts22';
  const [atlasBase, metaBase, atlasExt, metaExt, atlasHeroUI, metaHeroUI, ...bgImgs] = await Promise.all([
    loadImage(`./assets/atlas.webp${V}`),
    fetch(`./assets/atlas_meta.json${V}`).then(r => r.json()),
    loadImage(`./assets/atlas_ext.webp${V}`),
    fetch(`./assets/atlas_ext_meta.json${V}`).then(r => r.json()),
    loadImage(`./assets/atlas_hero_ui.webp${V}`),
    fetch(`./assets/atlas_hero_ui_meta.json${V}`).then(r => r.json()),
    ...bgKeys.map(k => loadImage(`./assets/bg_${k}.jpg`)),
  ]);
  assets.atlasBase = atlasBase;
  assets.metaBase = metaBase;
  assets.atlasExt = atlasExt;
  assets.metaExt = metaExt;
  assets.atlasHeroUI = atlasHeroUI;
  assets.metaHeroUI = metaHeroUI;
  bgKeys.forEach((k, i) => { assets.bgs[k] = bgImgs[i]; });
  assets.ready = true;
}

function resolveGroup(group, awakened = false) {
  if (awakened && assets.metaHeroUI && assets.metaHeroUI[group]) {
    return { img: assets.atlasHeroUI, frames: assets.metaHeroUI[group] };
  }
  if (assets.metaExt && assets.metaExt[group]) return { img: assets.atlasExt, frames: assets.metaExt[group] };
  if (assets.metaBase && assets.metaBase[group]) return { img: assets.atlasBase, frames: assets.metaBase[group] };
  return null;
}

export function drawFrame(ctx, group, idx, x, y, facing = 1, scale = 1, opts = {}) {
  const entry = resolveGroup(group, !!opts.awakened);
  if (!entry || !entry.frames.length) return;
  const fIdx = ((idx % entry.frames.length) + entry.frames.length) % entry.frames.length;
  const f = entry.frames[fIdx];
  const ov = ANCHOR_OVERRIDE[`${group}:${fIdx}`];
  const ax = ov ? ov.ax : f.ax;
  const ay = ov ? ov.ay : f.ay;
  const effScale = scale;
  const nat = (NATURAL_FACING[group] || 1) * (FRAME_FLIP[`${group}:${fIdx}`] ? -1 : 1);
  const flipX = facing * nat < 0;

  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (flipX) ctx.scale(-1, 1);
  if (opts.scaleY) ctx.scale(opts.scaleX || 1, opts.scaleY);
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  if (opts.flash) ctx.filter = 'brightness(2.5) saturate(0.25)';
  else if (opts.tint) ctx.filter = opts.tint;

  ctx.drawImage(
    entry.img,
    f.x, f.y, f.w, f.h,
    Math.round(-ax * effScale), Math.round(-ay * effScale),
    Math.round(f.w * effScale), Math.round(f.h * effScale)
  );
  ctx.restore();
}

// Resolve a 30-FPS sprite frame from ANIM_MAP for entity + state + elapsed time `animT`
export function sampleAnim30(entityKey, stateKey, animT, progress = null) {
  const ent = ANIM_MAP[entityKey];
  if (!ent) return null;
  const def = ent[stateKey] || ent.idle || ent.loop;
  if (!def || !def.seq.length) return null;
  let i;
  if (progress !== null) {
    i = Math.min(def.seq.length - 1, Math.max(0, Math.floor(progress * def.seq.length)));
  } else {
    const raw = Math.floor(animT * ANIM_FPS);
    i = def.loop ? (raw % def.seq.length) : Math.min(def.seq.length - 1, raw);
  }
  return { group: def.seq[i][0], idx: def.seq[i][1], frameTick: i, totalTicks: def.seq.length };
}

export function drawAnim30(ctx, entityKey, stateKey, animT, x, y, facing = 1, scale = 1, opts = {}, progress = null) {
  const s = sampleAnim30(entityKey, stateKey, animT, progress);
  if (!s) return null;
  drawFrame(ctx, s.group, s.idx, x, y, facing, scale, opts);
  return s;
}
