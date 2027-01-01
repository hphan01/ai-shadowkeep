import { W, H, GROUND_Y, BRIDGE_GROUND_Y, GRAVITY, groundYForRoom, ROOMS, ENEMY_DEFS, BOSS_DEFS, HERO_VOICE, TOTAL_RELICS, TOTAL_ROOMS, castleSeed, generateCastleLayout } from './world.js';
import { AudioSys, VoiceSys } from './audio.js';
import { assets, loadAllAssets, drawFrame, drawAnim30, ANIM_FPS } from './sprites.js';
import { BIOME_ARCH, getPlatformSprite, getSidePortalSprite, getUpPortalSprite, getDownPortalSprite, getBalustradeSprite } from './arch.js';
import { drawUltraAuraBack, drawUltraAuraFront } from './ultra-aura.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

// === INPUT ===
const keys = {};
const justPressed = {};
function bindKey(code, pressed) {
  if (pressed && !keys[code]) justPressed[code] = true;
  keys[code] = pressed;
}
const mapCode = (e) => {
  const c = e.code;
  if (c === 'ArrowLeft' || c === 'KeyA') return 'left';
  if (c === 'ArrowRight' || c === 'KeyD') return 'right';
  if (c === 'ArrowUp' || c === 'KeyW') return 'up';
  if (c === 'Space') return 'jump';
  if (c === 'ArrowDown' || c === 'KeyS') return 'down';
  if (c === 'KeyJ' || c === 'KeyZ') return 'atk';
  if (c === 'KeyK' || c === 'KeyX') return 'spell';
  if (c === 'KeyL' || c === 'KeyC' || c === 'ShiftLeft' || c === 'ShiftRight') return 'dash';
  if (c === 'KeyF') return 'backdash';
  if (c === 'KeyR') return 'guard';
  if (c === 'KeyH' || c === 'KeyQ') return 'heal';
  if (c === 'KeyE') return 'use';
  if (c === 'KeyM' || c === 'Tab') return 'map';
  if (c === 'KeyN') return 'mute';
  if (c === 'KeyV') return 'voice';
  if (c === 'Enter') return 'enter';
  if (c === 'Escape') return 'esc';
  return null;
};

window.addEventListener('keydown', (e) => {
  const k = mapCode(e);
  if (!k) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  if (k === 'mute' && !keys[k]) {
    const m = AudioSys.toggleMute();
    document.getElementById('btn-mute').textContent = m ? 'Audio: Off' : 'Audio: On';
    return;
  }
  if (k === 'voice' && !keys[k]) {
    const v = VoiceSys.toggle();
    document.getElementById('btn-voice').textContent = v ? 'Voice: On' : 'Voice: Off';
    return;
  }
  if (k === 'map' && !e.repeat && state.phase !== 'title' && state.phase !== 'dialogue' && state.phase !== 'cinematic') {
    toggleMap();
    return;
  }
  if (state.phase === 'cinematic' && !e.repeat) {
    if ((k === 'esc' || k === 'enter' || k === 'jump') && state.cinematic && state.cinematic.t > 1.2) {
      finishUltraInstinctCinematic();
    }
    return;
  }
  if (state.phase === 'dialogue' && !e.repeat) {
    if (k === 'esc') { endDialogue(); return; }
    if (k === 'enter' || k === 'jump' || k === 'atk') { advanceDialogue(); return; }
  }
  bindKey(k, true);
});
window.addEventListener('keyup', (e) => {
  const k = mapCode(e);
  if (k) bindKey(k, false);
});
canvas.addEventListener('mousedown', (e) => {
  AudioSys.init();
  if (state.phase === 'dialogue') { advanceDialogue(); return; }
  if (state.phase !== 'playing') return;
  if (e.button === 0) bindKey('atk', true);
  if (e.button === 2) bindKey('spell', true);
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) bindKey('atk', false);
  if (e.button === 2) bindKey('spell', false);
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Touch zoom guard
const preventZoomGesture = (e) => e.preventDefault();
['gesturestart', 'gesturechange', 'gestureend'].forEach(type => document.addEventListener(type, preventZoomGesture, { passive: false }));
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

document.querySelectorAll('.tbtn').forEach(btn => {
  const k = btn.dataset.key;
  const release = (e) => {
    if (e && e.pointerId !== undefined) {
      try { if (btn.hasPointerCapture(e.pointerId)) btn.releasePointerCapture(e.pointerId); } catch (_) {}
    }
    btn.classList.remove('active');
    bindKey(k, false);
  };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    AudioSys.init();
    if (state.phase === 'dialogue') { advanceDialogue(); return; }
    try { btn.setPointerCapture(e.pointerId); } catch (_) {}
    btn.classList.add('active');
    bindKey(k, true);
  });
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
});

// === GAME STATE ===
let state = {};
let swingCounter = 0;

function newGameState() {
  return {
    phase: 'title', // title | playing | dialogue | paused | gameover | victory
    roomId: 0,
    visited: { 0: true },
    collectedRelics: {},
    defeatedBosses: {}, // { vexis: true, kronos: true, malakor: true }
    seenIntros: {},     // { vexis: true, ... }
    saveRoom: 0,
    time: 0,
    elapsed: 0,
    kills: 0,
    hitstop: 0,
    shake: 0,
    fadeAlpha: 0,
    fadeDir: 0,
    pendingTransition: null,
    banner: { text: 'Rosemoon Bridge', sub: 'Outer Ramparts', timer: 2.6 },
    toast: null,
    dialogue: null,
    cinematic: null,
    bark: null, // Short in-fight Phase II / defeat voice subtitle
    roomEnemies: [],
    roomCandles: [],
    projectiles: [],
    pickups: [],
    particles: [],
    slashes: [],     // Crisp animated crescent sword smear arcs
    afterimages: [], // Multi-ghost translucent trail frames
    floatTexts: [],
    sparks: [],
    dustMotes: Array.from({ length: 38 }, () => ({
      x: Math.random() * W, y: Math.random() * (GROUND_Y - 20),
      r: 1 + Math.random() * 1.9, vx: -8 + Math.random() * 16,
      vy: -9 - Math.random() * 11, a: 0.22 + Math.random() * 0.48,
      petal: Math.random() < 0.35, phase: Math.random() * 6.28,
    })),
    boss: null,
    player: {
      x: 165, y: groundYForRoom(0), vx: 0, vy: 0, facing: 1,
      w: 34, h: 66,
      grounded: true, coyote: 0, jumpBuffer: 0, jumpsLeft: 1,
      hp: 190, maxHp: 190, hpGhost: 190,
      mp: 110, maxMp: 110,
      lvl: 1, xp: 0, xpNext: 65,
      atkPow: 26, def: 5,
      gems: 0, potions: 2,
      // Enhanced 30-FPS action state
      anim: 'idle', animT: 0,
      atkCombo: 0, atkTimer: 0, atkDur: 0, atkHitDone: false, atkBuffer: false,
      specialMove: null, // 'uppercut' | 'plunge' | 'crouch_slash' | 'fsmash'
      swordCharging: false, swordCharge: 0, swordChargeTick: 0, swordChargeMaxed: false,
      atkHoldPending: false, atkHoldTime: 0, fsmashCharge: 0, fsmashHitStage: 0,
      spellTimer: 0, spellFired: false, spellMode: 'bolt',
      spellCharging: false, spellCharge: 0, spellChargeTier: 0, spellChargeTick: 0,
      wingFlapT: 0, wingAnimT: 0, healOrbList: [],
      dashTimer: 0, dashCd: 0, dashDir: 1, backdash: false,
      guarding: false, guardTimer: 0, guardCd: 0,
      crouching: false,
      hurtTimer: 0, invuln: 0,
      dead: false, dieT: 0,
      awakened: false,
      dropThrough: 0, stepDustT: 0, ghostT: 0,
      relics: {
        double_jump: false,
        void_dash: false,
        hp_vessel: false,
        mp_vessel: false,
        frost_tome: false,
        crimson_pendant: false,
        rose_rosary: false,
      },
      seals: { vexis: false, kronos: false },
    },
  };
}
state = newGameState();

function sealsBrokenCount() {
  return (state.defeatedBosses.vexis ? 1 : 0) + (state.defeatedBosses.kronos ? 1 : 0);
}

function enterRoom(roomId, sx, sy, showBanner = true) {
  state.roomId = roomId;
  state.visited[roomId] = true;
  const rm = ROOMS[roomId];
  const rmGround = groundYForRoom(roomId);
  const p = state.player;
  p.x = sx; p.y = sy >= GROUND_Y - 16 ? rmGround : sy; p.vx = 0; p.vy = 0;
  p.atkTimer = 0; p.spellTimer = 0; p.dashTimer = 0; p.specialMove = null;
  p.swordCharging = false; p.swordCharge = 0; p.swordChargeMaxed = false; p.atkHoldPending = false; p.atkHoldTime = 0;
  state.projectiles = [];
  state.pickups = [];
  state.sparks = [];
  state.slashes = [];
  state.afterimages = [];
  state.floatTexts = [];
  state.bark = null;
  state.roomCandles = (rm.candles || []).map((c, idx) => ({ ...c, id: idx, alive: true, phase: Math.random() * 6.28 }));
  state.roomEnemies = (rm.enemies || []).map(e => {
    const def = ENEMY_DEFS[e.type];
    const ey = (!def.fly && e.y >= GROUND_Y - 16) ? rmGround : e.y;
    return makeEnemy(e.type, e.x, ey);
  });
  state.boss = null;

  if (rm.type === 'boss' && rm.bossId && !state.defeatedBosses[rm.bossId]) {
    state.boss = makeBoss(rm.bossId, rm);
    AudioSys.doorSeal();
    if (!state.seenIntros[rm.bossId]) {
      state.seenIntros[rm.bossId] = true;
      startBossDialogue(rm.bossId);
    } else {
      AudioSys.setMode('boss');
      AudioSys.bossRoar();
      const def = BOSS_DEFS[rm.bossId];
      state.banner = { text: def.name, sub: def.title, timer: 2.8 };
    }
  } else if (rm.type === 'save') {
    AudioSys.setMode('sanctuary');
    if (showBanner) state.banner = { text: rm.name, sub: 'Press E at Altar to Restore & Save', timer: 2.5 };
  } else {
    AudioSys.setMode(rm.bg === 'library' ? 'library' : rm.bg === 'clocktower' ? 'clocktower' : 'castle');
    if (showBanner) {
      let sub = rm.sub || '';
      if (rm.relic && !state.collectedRelics[rm.relic.id]) sub = 'Relic Presence Detected';
      state.banner = { text: rm.name, sub, timer: 2.3 };
    }
  }
}

function makeEnemy(type, x, y) {
  const d = ENEMY_DEFS[type];
  return {
    type, ...d, maxHp: d.hp,
    x, y, baseY: y, vx: 0, vy: 0, facing: -1,
    state: 'idle', stateT: 0, cdT: 0.35 + Math.random() * 0.7,
    animT: Math.random() * 4, bobPhase: Math.random() * Math.PI * 2,
    flash: 0, hurtT: 0, alive: true, hitBySwing: -1,
    patrolMin: Math.max(70, x - 150), patrolMax: Math.min(W - 70, x + 150),
    diveTargetX: x, diveTargetY: y, swingDone: false,
  };
}

function makeBoss(bossId, rm) {
  const def = BOSS_DEFS[bossId];
  const groundY = groundYForRoom(rm.id);
  const wardActive = bossId === 'malakor' && sealsBrokenCount() < 2;
  return {
    ...def,
    x: 785, y: groundY - (def.hoverOffset || 0), baseY: groundY - (def.hoverOffset || 0),
    vx: 0, vy: 0, facing: -1,
    maxHp: def.hp, hpGhost: def.hp,
    state: 'intro', stateT: 1.0, phase: 1,
    animKey: 'idle', animT: 0,
    flash: 0, alpha: 1,
    hitBySwing: -1, actionCount: 0,
    dashDir: -1, attackFired: false, cleaveHit: false,
    wardActive,
    ghostT: 0,
  };
}

// === BOSS VOICE DIALOGUE (Castlevania: Symphony of the Night Style) ===
function startBossDialogue(bossId) {
  const def = BOSS_DEFS[bossId];
  const rmGround = groundYForRoom(state.roomId);
  const useSealed = bossId === 'malakor' && sealsBrokenCount() < 2 && def.introSealed;
  const lines = useSealed ? def.introSealed : def.intro;
  state.phase = 'dialogue';
  // Frame both characters visibly facing each other beneath the top SotN dialogue window
  state.player.x = 248;
  state.player.y = rmGround;
  state.player.grounded = true;
  state.player.facing = 1;
  state.player.anim = 'idle';
  state.player.vx = 0;
  state.player.vy = 0;
  if (state.boss) {
    state.boss.x = 768;
    state.boss.y = rmGround - (def.hoverOffset || 0);
    state.boss.facing = -1;
    state.boss.animKey = 'idle';
    state.boss.alpha = 1;
  }
  AudioSys.setMode('dialogue');
  state.dialogue = {
    bossId,
    lines,
    idx: 0,
    charPos: 0,
    charTimer: 0,
    autoWait: 0,
    doneLine: false,
    speechStarted: false,
  };
  document.getElementById('btn-skip-dialogue').classList.remove('hidden');
  speakCurrentLine();
}

function speakCurrentLine() {
  const dl = state.dialogue;
  if (!dl) return;
  const line = dl.lines[dl.idx];
  const def = BOSS_DEFS[dl.bossId];
  dl.charPos = 0;
  dl.charTimer = 0;
  dl.autoWait = 0;
  dl.doneLine = false;
  const profile = line.speaker === 'hero' ? HERO_VOICE : def.voice;
  VoiceSys.speak(line.text, profile, () => {
    if (state.dialogue && state.dialogue.idx === dl.idx && state.dialogue.doneLine) {
      state.dialogue.autoWait = Math.min(state.dialogue.autoWait, 0.55);
    }
  });
}

function advanceDialogue() {
  const dl = state.dialogue;
  if (!dl) return;
  const line = dl.lines[dl.idx];
  if (!dl.doneLine) {
    dl.charPos = line.text.length;
    dl.doneLine = true;
    dl.autoWait = 1.6;
    return;
  }
  VoiceSys.stop();
  dl.idx++;
  if (dl.idx >= dl.lines.length) {
    endDialogue();
  } else {
    speakCurrentLine();
  }
}

function endDialogue() {
  const bossId = state.dialogue ? state.dialogue.bossId : null;
  VoiceSys.stop();
  state.dialogue = null;
  document.getElementById('btn-skip-dialogue').classList.add('hidden');
  if (state.phase === 'dialogue') state.phase = 'playing';
  AudioSys.setMode('boss');
  AudioSys.bossRoar();
  if (bossId && BOSS_DEFS[bossId]) {
    const def = BOSS_DEFS[bossId];
    const sub = bossId === 'malakor' && sealsBrokenCount() < 2
      ? `${def.title} · Blood Ward Active (${sealsBrokenCount()}/2 Seals)`
      : def.title;
    state.banner = { text: def.name, sub, timer: 2.6 };
  }
}

function triggerBark(boss, line) {
  state.bark = { name: line.name, text: line.text, accent: boss.accent, timer: 4.0, maxTimer: 4.0 };
  VoiceSys.speak(line.text, boss.voice);
}

// === HELPERS ===
function spawnParticles(x, y, count, color, spdMin = 40, spdMax = 210, life = 0.45, grav = 420, size = 3) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = spdMin + Math.random() * (spdMax - spdMin);
    state.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 45,
      life, maxLife: life, color, size: size * (0.7 + Math.random() * 0.8), grav,
    });
  }
}
function spawnSpark(x, y, color = '#ff3848', size = 34) {
  state.sparks.push({ x, y, life: 0.22, maxLife: 0.22, color, size, rot: Math.random() * Math.PI });
}
// Dynamic Melee / Sword Upgrade Tier system — drives BOTH hitbox reach AND slash arc size/color!
const SWORD_TIERS = [
  { name: 'Moonlit Steel',   rangeMult: 1.00, widthMult: 1.00, core: '#ffffff', mid: '#9ce2ff', outer: '#3b7eff', glow: '#1a42ff', ribbons: 1 },
  { name: 'Arcane Violet',   rangeMult: 1.14, widthMult: 1.14, core: '#fff5ff', mid: '#dc9aff', outer: '#8c2eff', glow: '#5312c8', ribbons: 1 },
  { name: 'Crimson Blood',   rangeMult: 1.28, widthMult: 1.26, core: '#fff0f4', mid: '#ff4f78', outer: '#c90d34', glow: '#8a001e', ribbons: 2 },
  { name: 'Solar Rose Gold', rangeMult: 1.42, widthMult: 1.38, core: '#fffbe0', mid: '#ffd452', outer: '#ff5d1f', glow: '#d81b4d', ribbons: 2 },
  { name: 'Astral Sovereign',rangeMult: 1.56, widthMult: 1.50, core: '#ffffff', mid: '#78ffff', outer: '#ffde59', glow: '#ff2b7a', ribbons: 3 },
  { name: 'Ultra Instinct',  rangeMult: 1.72, widthMult: 1.62, core: '#ffffff', mid: '#d6f4ff', outer: '#72d8ff', glow: '#a97eff', ribbons: 3 },
];

function getSwordTier(p) {
  let idx = 0;
  if (p.lvl >= 5 || state.defeatedBosses.vexis || state.defeatedBosses.kronos) idx = Math.max(idx, 1);
  if (p.relics.crimson_pendant) idx = Math.max(idx, 2);
  if (p.relics.rose_rosary) idx = Math.max(idx, 3);
  if ((p.relics.rose_rosary && p.relics.crimson_pendant) || (state.defeatedBosses.vexis && state.defeatedBosses.kronos && (p.relics.rose_rosary || p.relics.crimson_pendant))) {
    idx = 4;
  }
  if (p.awakened) idx = 5;
  const base = SWORD_TIERS[idx];
  const atkBonus = Math.min(0.14, Math.max(0, (p.atkPow - 26) * 0.003));
  return { ...base, idx, rangeMult: base.rangeMult + atkBonus };
}

function spawnSlash(x, y, facing, style = 'h', color = '#d698ff', radius = 64, life = 0.22, tierOpts = null) {
  const palette = tierOpts || {
    core: '#ffffff',
    mid: color,
    outer: color,
    glow: color,
    widthMult: 1.0,
    ribbons: 1,
  };
  state.slashes.push({
    x, y, facing, style, color, radius, life, maxLife: life,
    core: palette.core,
    mid: palette.mid,
    outer: palette.outer,
    glow: palette.glow,
    widthMult: palette.widthMult || 1.0,
    ribbons: palette.ribbons || 1,
    seed: Math.random() * 100,
  });
}
function spawnAfterimage(entityKey, stateKey, animT, x, y, facing, scale, color = '#a464ff', alpha = 0.46) {
  const awakened = entityKey === 'hero' && !!(state.player && state.player.awakened);
  state.afterimages.push({ entityKey, stateKey, animT, x, y, facing, scale, color, awakened, life: 0.22, maxLife: 0.22, alpha });
}
function spawnText(x, y, text, color = '#fff1d0', scale = 1) {
  state.floatTexts.push({ x, y, text, color, life: 0.88, maxLife: 0.88, vy: -58, scale });
}
function toast(title, desc) {
  state.toast = { title, desc, timer: 3.6 };
}

function addXp(amount) {
  const p = state.player;
  p.xp += amount;
  while (p.xp >= p.xpNext) {
    p.xp -= p.xpNext;
    p.lvl++;
    p.xpNext = Math.round(p.xpNext * 1.40);
    p.maxHp += 26;
    p.maxMp += 16;
    p.hp = p.maxHp; p.hpGhost = p.maxHp; p.mp = p.maxMp;
    p.atkPow += 5;
    p.def += 1;
    AudioSys.levelUp();
    spawnParticles(p.x, p.y - 36, 30, '#ffd978', 80, 270, 0.72, 120, 4);
    spawnText(p.x, p.y - 98, `LEVEL ${p.lvl}!`, '#ffe38a', 1.38);
    toast(`Level ${p.lvl} Attained`, `+26 Max HP · +16 Max MP · +5 ATK · +1 DEF`);
  }
}

function dropLoot(x, y, kind, count = 1) {
  for (let i = 0; i < count; i++) {
    state.pickups.push({
      kind, x, y: y - 16,
      vx: (Math.random() - 0.5) * 145,
      vy: -175 - Math.random() * 115,
      life: 16, bob: Math.random() * 6.28,
    });
  }
}

function hurtPlayer(dmg, fromX, attacker = null) {
  const p = state.player;
  if (p.invuln > 0 || p.dead || (p.dashTimer > 0 && (p.backdash || p.relics.void_dash))) return;

  // Spectral Guard / Perfect Parry check!
  if (p.guarding) {
    const isFromFront = (fromX === undefined || fromX === null)
      ? true
      : (p.facing > 0 ? fromX >= p.x - 20 : fromX <= p.x + 20);
    if (isFromFront) {
      if (p.guardTimer <= 0.22) {
        // PERFECT PARRY (pressed the moment attack hits)!
        p.mp = Math.min(p.maxMp, p.mp + 20);
        p.invuln = 0.45;
        p.guardTimer = 0.35;
        p.animT = 6 / 30; // Snap straight to hero_parry:3 full shield block impact frame
        state.hitstop = 0.08;
        state.shake = 8;
        AudioSys.parry(true);
        spawnSpark(p.x + p.facing * 24, p.y - 40, '#ffe394', 52);
        spawnParticles(p.x + p.facing * 24, p.y - 40, 18, '#ffd478', 70, 260, 0.45, 80, 3);
        spawnText(p.x, p.y - 88, 'PARRY! +20 MP', '#ffe596', 1.25);
        if (attacker && attacker.alive) {
          attacker.hurtT = 0.65;
          attacker.vx = (attacker.x < p.x ? -1 : 1) * 180;
          attacker.flash = 0.22;
        }
        return;
      }
      // TRUE HELD BLOCK: blocks frontal attack completely (zero HP damage while MP available),
      // stays grounded in guard stance without hurt stun or launch!
      const blockCost = 3;
      const chip = p.mp >= blockCost ? 0 : Math.max(1, Math.round(dmg * 0.15));
      p.mp = Math.max(0, p.mp - blockCost);
      if (chip > 0) {
        p.hp = Math.max(0, p.hp - chip);
        spawnText(p.x, p.y - 82, `-${chip} CHIP`, '#9ad8ff', 0.95);
      } else {
        spawnText(p.x, p.y - 82, 'BLOCKED', '#8ee6ff', 1.0);
      }
      p.invuln = 0.26;
      p.animT = 6 / 30; // Brace on full guard shield frame
      p.vx = (p.x < fromX ? -1 : 1) * 110;
      state.hitstop = 0.04;
      state.shake = 4;
      AudioSys.parry(false);
      spawnSpark(p.x + p.facing * 22, p.y - 42, '#7ce0ff', 34);
      spawnParticles(p.x + p.facing * 22, p.y - 42, 10, '#7ce0ff', 50, 170, 0.3, 60, 2.5);
      if (attacker && attacker.alive) {
        attacker.vx = (attacker.x < p.x ? -1 : 1) * 85;
      }
      if (p.hp <= 0) {
        p.guarding = false;
        p.dead = true; p.dieT = 0; p.anim = 'die'; p.animT = 0; state.shake = 14;
      }
      return;
    }
  }

  const actual = Math.max(4, Math.round(dmg - p.def * 0.62));
  p.hp = Math.max(0, p.hp - actual);
  p.invuln = 0.85;
  p.hurtTimer = 0.34;
  p.atkTimer = 0; p.spellTimer = 0; p.dashTimer = 0; p.guarding = false; p.specialMove = null;
  p.swordCharging = false; p.swordCharge = 0; p.swordChargeMaxed = false; p.atkHoldPending = false; p.atkHoldTime = 0;
  const dir = p.x < fromX ? -1 : 1;
  p.vx = dir * 210;
  p.vy = -195;
  state.hitstop = 0.05;
  state.shake = 10;
  AudioSys.hurt();
  spawnSpark(p.x, p.y - 38, '#ff2d44', 30);
  spawnParticles(p.x, p.y - 36, 12, '#ff3d52', 60, 200, 0.4, 380, 3);
  spawnText(p.x, p.y - 80, `-${actual}`, '#ff6f7c', 1.1);
  if (p.hp <= 0) {
    p.dead = true; p.dieT = 0; p.anim = 'die'; p.animT = 0; state.shake = 14;
  }
}

function requestTransition(exit) {
  if (state.fadeDir !== 0) return;
  state.pendingTransition = exit;
  state.fadeDir = 1;
}

// === UPDATE LOOP ===
function update(dt) {
  state.time += dt;
  AudioSys.shouldPlay = (state.phase === 'playing' || state.phase === 'dialogue');

  if (state.phase === 'title' || state.phase === 'paused') {
    updateDust(dt);
    clearJustPressed();
    return;
  }

  // ALWAYS process room fade transition FIRST — prevents black screen getting stuck during boss dialogue!
  if (state.fadeDir !== 0) {
    state.fadeAlpha += state.fadeDir * dt * 3.8;
    if (state.fadeDir > 0 && state.fadeAlpha >= 1) {
      state.fadeAlpha = 1;
      const ex = state.pendingTransition;
      state.pendingTransition = null;
      if (ex) enterRoom(ex.to, ex.sx, ex.sy);
      state.fadeDir = -1;
    } else if (state.fadeDir < 0 && state.fadeAlpha <= 0) {
      state.fadeAlpha = 0; state.fadeDir = 0;
    }
    if (state.phase !== 'dialogue') {
      clearJustPressed();
      return;
    }
  }

  if (state.phase === 'cinematic') {
    updateDust(dt);
    updateCinematic(dt);
    updateParticles(dt);
    clearJustPressed();
    return;
  }

  if (state.phase === 'dialogue') {
    updateDust(dt);
    state.player.animT += dt;
    if (state.boss) state.boss.animT += dt;
    const dl = state.dialogue;
    if (dl) {
      const line = dl.lines[dl.idx];
      if (!dl.doneLine) {
        dl.charTimer += dt;
        const step = 0.022;
        while (dl.charTimer >= step && dl.charPos < line.text.length) {
          dl.charTimer -= step;
          dl.charPos++;
          if (dl.charPos % 3 === 0) AudioSys.typeTick(line.speaker === 'hero' ? 1.12 : 0.68);
        }
        if (dl.charPos >= line.text.length) {
          dl.doneLine = true;
          dl.autoWait = VoiceSys.speaking ? 4.8 : 2.2;
        }
      } else {
        dl.autoWait -= dt;
        if (dl.autoWait <= 0) advanceDialogue();
      }
    }
    clearJustPressed();
    return;
  }

  if (state.phase === 'playing') state.elapsed += dt;

  if (state.hitstop > 0) {
    state.hitstop -= dt;
    state.shake = Math.max(0, state.shake - dt * 28);
    clearJustPressed();
    return;
  }
  state.shake = Math.max(0, state.shake - dt * 32);
  if (state.banner && state.banner.timer > 0) state.banner.timer -= dt;
  if (state.toast && state.toast.timer > 0) state.toast.timer -= dt;
  if (state.bark && state.bark.timer > 0) state.bark.timer -= dt;

  updateDust(dt);
  updatePlayer(dt);
  updateEnemies(dt);
  updateBoss(dt);
  updateProjectiles(dt);
  updatePickups(dt);
  updateParticles(dt);
  clearJustPressed();
}

function clearJustPressed() {
  for (const k in justPressed) delete justPressed[k];
}

function updateDust(dt) {
  const groundY = groundYForRoom(state.roomId);
  const rm = ROOMS[state.roomId];
  const isPetals = rm.bg === 'courtyard' || rm.bg === 'bridge';
  for (const m of state.dustMotes) {
    m.phase += dt * 2.4;
    if (isPetals && m.petal) {
      m.x += (m.vx - 26 + Math.sin(m.phase) * 18) * dt;
      m.y += (26 + Math.cos(m.phase * 0.7) * 8) * dt;
      if (m.y > groundY + 10) { m.y = -12; m.x = Math.random() * W; }
    } else {
      m.x += m.vx * dt; m.y += m.vy * dt;
      if (m.y < -10) { m.y = groundY - 12; m.x = Math.random() * W; }
    }
    if (m.x < -12) m.x = W + 12;
    if (m.x > W + 12) m.x = -12;
  }
}

// === PLAYER UPDATE (Enhanced SotN Moveset) ===
function updatePlayer(dt) {
  const p = state.player;
  const rm = ROOMS[state.roomId];
  p.hpGhost += (p.hp - p.hpGhost) * Math.min(1, dt * 4.5);
  p.invuln = Math.max(0, p.invuln - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.guardCd = Math.max(0, p.guardCd - dt);
  p.dropThrough = Math.max(0, p.dropThrough - dt);
  p.coyote = Math.max(0, p.coyote - dt);
  p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
  p.ghostT = Math.max(0, p.ghostT - dt);
  if (p.wingFlapT > 0) {
    p.wingFlapT = Math.max(0, p.wingFlapT - dt);
    p.wingAnimT += dt;
    // Soft spectral blue wisps drifting downward during the single flap
    if (Math.random() < 0.42) {
      spawnParticles(p.x + (Math.random() - 0.5) * 84, p.y - 44 + (Math.random() - 0.5) * 16, 1, Math.random() < 0.5 ? '#66dcff' : '#d2f6ff', 12, 56, 0.52, 80, 2.8);
    }
  }
  // Subtle flying trail when airborne with Shadow Wings unlocked
  if (!p.grounded && p.relics.double_jump && Math.random() < 0.25) {
    spawnParticles(p.x + (Math.random() - 0.5) * 26, p.y - 36, 1, 'rgba(92,200,255,0.65)', 5, 28, 0.35, 30, 2.5);
  }
  // Update ruby lifesteal orbs streaming back to hero (Crimson Pendant visual!)
  for (let i = (p.healOrbList || []).length - 1; i >= 0; i--) {
    const o = p.healOrbList[i];
    o.t += dt;
    o.x += (p.x - o.x) * Math.min(1, dt * 11);
    o.y += ((p.y - 38) - o.y) * Math.min(1, dt * 11);
    if (o.t > 0.36 || Math.hypot(p.x - o.x, (p.y - 38) - o.y) < 12) {
      spawnParticles(p.x, p.y - 38, 6, '#ff688e', 25, 95, 0.3, -40, 2.5);
      p.healOrbList.splice(i, 1);
    }
  }

  if (!p.dead) {
    const regen = (p.relics.mp_vessel ? 7.8 : 4.5) + (p.awakened ? 2.8 : 0);
    p.mp = Math.min(p.maxMp, p.mp + regen * dt);
    if (p.awakened && Math.random() < 0.36) {
      spawnParticles(
        p.x + (Math.random() - 0.5) * 58,
        p.y - 8 - Math.random() * 68,
        1,
        Math.random() < 0.5 ? '#eaf8ff' : Math.random() < 0.5 ? '#84dcff' : '#b896ff',
        12, 42, 0.55, -180, 2.6
      );
    }
  }

  if (p.dead) {
    p.dieT += dt;
    p.anim = 'die'; p.animT += dt;
    p.vx *= 0.85;
    p.vy += GRAVITY * dt;
    movePlayerY(p, rm, dt);
    if (p.dieT > 1.65 && state.phase === 'playing') {
      state.phase = 'gameover';
      showEndScreen(false);
    }
    return;
  }

  // Drink Potion (H / Q)
  if (justPressed.heal && p.potions > 0 && p.hp < p.maxHp) {
    p.potions--;
    const amt = Math.round(p.maxHp * 0.58);
    p.hp = Math.min(p.maxHp, p.hp + amt);
    AudioSys.heal();
    spawnParticles(p.x, p.y - 36, 18, '#ff738f', 40, 160, 0.55, -80, 3);
    spawnText(p.x, p.y - 84, `+${amt} HP`, '#ff94aa', 1.15);
  }

  // Sanctuary Altar Save (E)
  if (justPressed.use && rm.altar && Math.abs(p.x - rm.altar.x) < 82) {
    p.hp = p.maxHp; p.hpGhost = p.maxHp; p.mp = p.maxMp;
    p.potions = Math.max(p.potions, 3);
    state.saveRoom = rm.id;
    AudioSys.heal();
    spawnParticles(rm.altar.x, rm.altar.y - 48, 32, '#ffe08f', 60, 220, 0.75, -60, 4);
    toast('Sanctuary Blessed', 'HP/MP restored · 3 Potions · Checkpoint saved');
  }

  // Jump input (W or Space; Up also jumps if not right under an upward door)
  const jumpDown = keys.jump || keys.up;
  if (justPressed.jump || justPressed.up) p.jumpBuffer = 0.14;
  if (keys.down && (justPressed.jump || justPressed.up)) {
    p.dropThrough = 0.25; p.jumpBuffer = 0;
  }

  const moveX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);

  // Hurt stagger
  if (p.hurtTimer > 0) {
    p.hurtTimer -= dt;
    p.vx *= Math.pow(0.08, dt);
    p.vy += GRAVITY * dt;
    p.x = Math.max(28, Math.min(W - 28, p.x + p.vx * dt));
    movePlayerY(p, rm, dt);
    p.anim = 'hurt'; p.animT += dt;
    return;
  }

  // Gothic Backdash (F)
  if (justPressed.backdash && p.dashCd <= 0 && p.dashTimer <= 0 && p.grounded) {
    p.backdash = true;
    p.dashTimer = 0.20;
    p.dashCd = state.defeatedBosses.kronos ? 0.28 : 0.36;
    p.invuln = Math.max(p.invuln, 0.22);
    p.vx = -p.facing * 520;
    p.vy = -65;
    p.atkTimer = 0; p.spellTimer = 0; p.guarding = false;
    AudioSys.dash();
    spawnAfterimage('hero', 'backdash', 0, p.x, p.y, p.facing, 1.08, '#95b8ff', 0.48);
  }

  // Shadow Dash (L / C / Shift)
  const dashCost = p.relics.void_dash ? 0 : 8;
  if (justPressed.dash && p.dashCd <= 0 && p.dashTimer <= 0 && p.mp >= dashCost) {
    p.backdash = false;
    p.mp -= dashCost;
    p.dashTimer = 0.22;
    const haste = state.defeatedBosses.kronos ? 0.78 : 1.0;
    p.dashCd = (p.relics.void_dash ? 0.32 : 0.46) * haste;
    p.invuln = Math.max(p.invuln, p.relics.void_dash ? 0.28 : 0.20);
    if (moveX !== 0) p.facing = moveX;
    p.vx = p.facing * 610;
    p.vy = 0;
    p.atkTimer = 0; p.spellTimer = 0; p.guarding = false; p.specialMove = null;
    p.swordCharging = false; p.swordCharge = 0; p.swordChargeMaxed = false; p.atkHoldPending = false; p.atkHoldTime = 0;
    AudioSys.dash();
    spawnParticles(p.x, p.y - 34, 14, '#a264ff', 40, 180, 0.32, 0, 3);
    spawnAfterimage('hero', 'dash', 0, p.x, p.y, p.facing, 1.08, '#c082ff', 0.55);
  }

  if (p.dashTimer > 0) {
    p.dashTimer -= dt;
    p.anim = p.backdash ? 'backdash' : 'dash';
    p.animT += dt;
    p.x = Math.max(28, Math.min(W - 28, p.x + p.vx * dt));
    if (p.backdash) {
      p.vy += GRAVITY * dt * 0.6;
      movePlayerY(p, rm, dt);
    }
    if (p.ghostT <= 0) {
      p.ghostT = p.relics.void_dash ? 0.026 : 0.036;
      spawnAfterimage('hero', p.anim, p.animT, p.x, p.y, p.facing, 1.08, p.backdash ? '#86b0ff' : (p.relics.void_dash ? '#c868ff' : '#a864ff'), p.relics.void_dash ? 0.56 : 0.42);
      if (!p.backdash && p.relics.void_dash) {
        spawnParticles(p.x - p.facing * 12, p.y - 34 + (Math.random() - 0.5) * 32, 2, '#d480ff', 25, 110, 0.32, 0, 3);
      }
    }
    if (!p.backdash && p.relics.void_dash) {
      for (const e of state.roomEnemies) {
        if (e.alive && Math.abs(e.x - p.x) < 44 && Math.abs(e.y - p.y) < 58 && e.flash <= 0) {
          damageEnemy(e, Math.round(p.atkPow * 0.95), p.facing, false);
        }
      }
      if (state.boss && state.boss.state !== 'dead' && Math.abs(state.boss.x - p.x) < 50 && Math.abs(state.boss.y - p.y) < 110 && state.boss.flash <= 0) {
        damageBoss(Math.round(p.atkPow * 0.7), p.facing, false);
      }
    }
    checkExits(p, rm);
    return;
  }

  // Spectral Guard / Perfect Parry (R)
  if (keys.guard && p.atkTimer <= 0.08 && p.spellTimer <= 0 && p.grounded) {
    if (!p.guarding) {
      p.guarding = true;
      p.guardTimer = 0;
      p.animT = 0;
      p.atkTimer = 0; // Allow snappy guard cancel during final attack recovery for responsive parrying
    }
    p.guardTimer += dt;
    p.vx *= 0.72;
    p.anim = 'guard'; p.animT += dt;
    return;
  } else {
    p.guarding = false;
  }

  // Spell Cast: Tap K = Arcane Bolt · Hold K = CHARGE FIREBALL / HELLFIRE METEOR · W+K = Rose Tempest!
  const hasFireTome = p.relics.frost_tome;
  if (keys.spell && p.spellTimer <= 0 && p.atkTimer <= 0) {
    if (!p.spellCharging) {
      if (keys.up && p.mp >= 30 && (p.relics.rose_rosary || p.lvl >= 3)) {
        // Immediate Rose Tempest 3-way fan!
        p.mp -= 30;
        p.spellTimer = 0.44;
        p.spellFired = false;
        p.spellMode = 'tempest';
        p.anim = 'spell'; p.animT = 0;
        if (moveX !== 0) p.facing = moveX;
        p.vx = 0;
        spawnParticles(p.x + p.facing * 26, p.y - 40, 14, p.relics.rose_rosary ? '#ffbe58' : '#ff6ea0', 25, 120, 0.3, 0, 3);
      } else if (p.mp >= 18) {
        p.spellCharging = true;
        p.spellCharge = 0;
        p.spellChargeTier = 0;
        p.spellChargeTick = 0;
      }
    } else {
      p.spellCharge += dt;
      p.spellChargeTick -= dt;
      const maxTier = hasFireTome ? 2 : 1;
      const newTier = (hasFireTome && p.spellCharge >= 0.78 && p.mp >= 34) ? 2 : (p.spellCharge >= 0.30 && p.mp >= 24 ? 1 : 0);
      if (newTier > p.spellChargeTier && newTier <= maxTier) {
        p.spellChargeTier = newTier;
        AudioSys.chargeTick(newTier);
        const burstCol = newTier === 2 ? '#ff64cc' : '#ffae30';
        spawnParticles(p.x + p.facing * 24, p.y - 40, newTier === 2 ? 18 : 10, burstCol, 45, 175, 0.35, -30, 3);
        if (newTier === 2) spawnText(p.x, p.y - 98, 'HELLFIRE READY!', '#ffd868', 0.96);
        else if (hasFireTome) spawnText(p.x, p.y - 94, 'FIREBALL READY', '#ff9f44', 0.86);
      } else if (p.spellChargeTick <= 0 && p.spellCharge > 0.14) {
        p.spellChargeTick = 0.18;
        AudioSys.chargeTick(p.spellChargeTier);
      }
      if (Math.random() < 0.7) {
        const col = p.spellChargeTier === 2 ? '#ff68d2' : p.spellChargeTier === 1 ? '#ff9828' : '#c084ff';
        const ang = Math.random() * Math.PI * 2;
        const rad = 28 + Math.random() * 14;
        spawnParticles(p.x + p.facing * 24 + Math.cos(ang) * rad, p.y - 40 + Math.sin(ang) * rad, 1, col, 10, 40, 0.24, -20, 2.5);
      }
    }
  } else if (p.spellCharging && !keys.spell) {
    // RELEASE charged spell!
    p.spellCharging = false;
    const tier = p.spellChargeTier;
    const cost = tier === 2 ? 34 : tier === 1 ? 24 : 18;
    if (p.mp >= cost) {
      p.mp -= cost;
      p.spellTimer = 0.44;
      p.spellFired = false;
      p.spellMode = tier === 2 ? 'hellfire' : tier === 1 ? 'fireball' : 'bolt';
      p.anim = 'spell'; p.animT = 0;
      if (moveX !== 0) p.facing = moveX;
      p.vx = 0;
    }
    p.spellCharge = 0;
    p.spellChargeTier = 0;
  }

  if (p.spellTimer > 0) {
    p.spellTimer -= dt;
    p.anim = 'spell'; p.animT += dt;
    if (!p.spellFired && p.spellTimer <= 0.22) {
      p.spellFired = true;
      const mult = hasFireTome ? 1.85 : 1.48;
      const pierce = hasFireTome ? 3 : 2;
      if (p.spellMode === 'tempest') {
        AudioSys.spell();
        const spr = p.relics.rose_rosary ? 'bolt_amber' : 'bolt_violet';
        [-0.24, 0, 0.24].forEach(ang => {
          const base = p.facing > 0 ? 0 : Math.PI;
          const a = base + ang;
          state.projectiles.push({
            fromPlayer: true, type: 'arcane_bolt', sprite: spr,
            x: p.x + p.facing * 38, y: p.y - 44,
            vx: Math.cos(a) * 640, vy: Math.sin(a) * 640,
            dmg: Math.round(p.atkPow * (p.relics.rose_rosary ? 1.38 : 1.15)), life: 1.4, facing: p.facing,
            hits: p.relics.rose_rosary ? 4 : pierce, hitSet: new Set(), animT: 0,
          });
        });
        spawnText(p.x, p.y - 96, p.relics.rose_rosary ? 'GOLDEN TEMPEST' : 'ROSE TEMPEST', p.relics.rose_rosary ? '#ffe280' : '#ff9cc4', 0.94);
      } else if (p.spellMode === 'hellfire') {
        AudioSys.fireball(2);
        state.projectiles.push({
          fromPlayer: true, type: 'hellfire', sprite: 'hellfire', explodeRadius: 125,
          x: p.x + p.facing * 46, y: p.y - 44,
          vx: p.facing * 620, vy: 0,
          dmg: Math.round(p.atkPow * 3.6), life: 1.8, facing: p.facing,
          hits: 5, hitSet: new Set(), animT: 0,
        });
        spawnParticles(p.x + p.facing * 36, p.y - 44, 22, '#ff78d4', 60, 260, 0.45, -30, 4);
        spawnText(p.x, p.y - 102, 'HELLFIRE METEOR!', '#ffdf78', 1.05);
        state.shake = Math.max(state.shake, 11);
      } else if (p.spellMode === 'fireball') {
        AudioSys.fireball(1);
        state.projectiles.push({
          fromPlayer: true, type: 'fireball', sprite: 'fireball', explodeRadius: hasFireTome ? 92 : 64,
          x: p.x + p.facing * 44, y: p.y - 42,
          vx: p.facing * 610, vy: 0,
          dmg: Math.round(p.atkPow * (hasFireTome ? 2.45 : 1.95)), life: 1.65, facing: p.facing,
          hits: hasFireTome ? 3 : 2, hitSet: new Set(), animT: 0,
        });
        spawnParticles(p.x + p.facing * 34, p.y - 42, 16, '#ff9824', 50, 220, 0.36, -20, 3.5);
        state.shake = Math.max(state.shake, 7.5);
      } else {
        AudioSys.spell();
        state.projectiles.push({
          fromPlayer: true, type: 'arcane_bolt', sprite: hasFireTome ? 'bolt_amber' : 'bolt_violet',
          x: p.x + p.facing * 42, y: p.y - 42,
          vx: p.facing * 670, vy: 0,
          dmg: Math.round(p.atkPow * mult), life: 1.45, facing: p.facing,
          hits: pierce, hitSet: new Set(), animT: 0,
        });
      }
      state.shake = Math.max(state.shake, 4.5);
    }
    p.vy += GRAVITY * dt;
    movePlayerY(p, rm, dt);
    return;
  }

  // Diving Plunge Strike (airborne + down + atk)
  if (p.specialMove === 'plunge') {
    p.anim = 'plunge'; p.animT += dt;
    p.vx = p.facing * 140;
    p.vy = 690;
    if (p.ghostT <= 0) {
      p.ghostT = 0.04;
      spawnAfterimage('hero', 'plunge', p.animT, p.x, p.y, p.facing, 1.08, '#d486ff', 0.45);
    }
    p.x = Math.max(28, Math.min(W - 28, p.x + p.vx * dt));
    performSpecialHitbox(p, 76, 88, 1.35);
    movePlayerY(p, rm, dt);
    if (p.grounded) {
      p.specialMove = null;
      state.shake = Math.max(state.shake, 9);
      AudioSys.hit(true);
      spawnSpark(p.x, p.y - 12, '#d698ff', 44);
      spawnParticles(p.x, p.y - 8, 18, '#c688ff', 60, 260, 0.42, 320, 4);
      performShockwave(p, 118, Math.round(p.atkPow * 1.15));
    }
    return;
  }

  // Hold Left-Click (atk) Charge -> Cloud F-Smash 3-Hit Barrage!
  // Quick tap (< 0.15s) fires instant atk1; holding enters hero_charge; releasing unleashes hero_fsmash!
  if (justPressed.atk) {
    if (!p.grounded && keys.down && p.atkTimer <= 0) {
      p.swordCharging = false; p.atkHoldPending = false;
      p.specialMove = 'plunge';
      p.anim = 'plunge'; p.animT = 0;
      swingCounter++;
      AudioSys.slash(3);
      return;
    } else if (keys.up && p.atkTimer <= 0) {
      p.swordCharging = false; p.atkHoldPending = false;
      startSpecialAttack(p, 'uppercut', moveX);
    } else if (keys.down && p.grounded && p.atkTimer <= 0) {
      p.swordCharging = false; p.atkHoldPending = false;
      startSpecialAttack(p, 'crouch_slash', moveX);
    } else if (p.atkTimer > 0) {
      if (!p.specialMove && p.atkCombo < 3) p.atkBuffer = true;
    } else if (p.grounded) {
      p.atkHoldPending = true;
      p.atkHoldTime = 0;
    } else {
      startComboAttack(p, 1, moveX);
    }
  }

  // Handle tap vs hold detection for grounded sword charge
  if (p.atkHoldPending && p.atkTimer <= 0) {
    if (keys.atk && p.grounded && !p.guarding && !p.dashTimer && p.spellTimer <= 0 && !keys.up && !keys.down) {
      p.atkHoldTime += dt;
      if (p.atkHoldTime >= 0.15) {
        p.atkHoldPending = false;
        p.swordCharging = true;
        p.swordCharge = 0;
        p.swordChargeTick = 0;
        p.swordChargeMaxed = false;
        p.anim = 'charge'; p.animT = 0;
        if (moveX !== 0) p.facing = moveX;
        AudioSys.chargeTick(0);
      }
    } else {
      p.atkHoldPending = false;
      p.atkHoldTime = 0;
      if (p.atkTimer <= 0 && !p.guarding && !p.dashTimer && p.spellTimer <= 0) {
        startComboAttack(p, 1, moveX);
      }
    }
  }

  // Active sword charge hold stance (Cloud F-Smash wind-up)
  if (p.swordCharging) {
    if (!p.grounded || p.guarding || p.dashTimer > 0 || p.spellTimer > 0) {
      p.swordCharging = false; p.swordCharge = 0; p.swordChargeMaxed = false;
    } else if (keys.atk && p.swordCharge < 2.0) {
      p.swordCharge += dt;
      p.swordChargeTick -= dt;
      if (moveX !== 0) p.facing = moveX;
      p.vx *= Math.pow(0.0005, dt);
      p.anim = 'charge'; p.animT += dt;
      if (!p.swordChargeMaxed && p.swordCharge >= 0.85) {
        p.swordChargeMaxed = true;
        AudioSys.chargeTick(2);
        spawnSpark(p.x + p.facing * 26, p.y - 26, '#fff29a', 36);
        spawnParticles(p.x + p.facing * 24, p.y - 24, 14, '#ffe066', 45, 190, 0.36, -90, 3.2);
      } else if (p.swordChargeTick <= 0) {
        p.swordChargeTick = 0.16;
        AudioSys.chargeTick(p.swordChargeMaxed ? 2 : p.swordCharge >= 0.42 ? 1 : 0);
        const cCol = p.swordChargeMaxed ? '#fff29c' : p.swordCharge >= 0.42 ? '#ffd25a' : '#8ce4ff';
        spawnParticles(p.x + p.facing * (18 + Math.random() * 24), p.y - 16 - Math.random() * 14, 2, cCol, 20, 85, 0.32, -85, 2.8);
      }
      p.vy += GRAVITY * dt;
      movePlayerY(p, rm, dt);
      return;
    } else {
      const chargeRatio = Math.min(1, p.swordCharge / 0.85);
      p.swordCharging = false;
      p.swordCharge = 0;
      p.swordChargeMaxed = false;
      startForwardSmash(p, moveX, chargeRatio);
    }
  }

  if (p.atkTimer > 0) {
    p.atkTimer -= dt;
    p.anim = p.specialMove === 'uppercut' ? 'uppercut'
           : p.specialMove === 'crouch_slash' ? 'crouch_slash'
           : p.specialMove === 'fsmash' ? 'fsmash'
           : ('atk' + p.atkCombo);
    p.animT += dt;
    p.vx *= Math.pow(0.05, dt);
    p.x = Math.max(28, Math.min(W - 28, p.x + p.vx * dt));
    if (!p.grounded || p.specialMove === 'uppercut') {
      p.vy += GRAVITY * dt * (p.specialMove === 'uppercut' ? 0.86 : 0.9);
      movePlayerY(p, rm, dt);
      if (p.specialMove === 'uppercut' && p.ghostT <= 0) {
        p.ghostT = 0.045;
        spawnAfterimage('hero', 'uppercut', p.animT, p.x, p.y, p.facing, 1.08, '#8be8ff', 0.36);
      }
    }
    const prog = 1 - p.atkTimer / p.atkDur;
    if (p.specialMove === 'fsmash') {
      // Cloud F-Smash: ONE colossal forward smash swing synced directly to hero_fsmash frame 5!
      const cRatio = p.fsmashCharge || 0;
      if (!p.atkHitDone && prog >= 0.45) {
        p.atkHitDone = true;
        p.vx = p.facing * (350 + cRatio * 110);
        swingCounter++;
        AudioSys.slash(4);
        const tier = getSwordTier(p);
        const finRad = Math.round(138 * tier.rangeMult);
        spawnSlash(p.x + p.facing * 24, p.y - 30, p.facing, 'h', '#ffe26a', finRad, 0.30, { outer: '#ff9d28', mid: '#fff29c', core: '#ffffff' });
        performSpecialHitbox(p, 160, 124, 2.40 + cRatio * 2.20);
        spawnSpark(p.x + p.facing * 72, p.y - 24, '#fff29a', 46);
        spawnParticles(p.x + p.facing * 64, p.y - 20, 24, '#ffc84a', 80, 310, 0.46, -90, 3.8);
        spawnAfterimage('hero', 'fsmash', p.animT, p.x, p.y, p.facing, 1.08, '#ffd45e', 0.46);
        if (p.awakened) spawnUltraBladeWave(p, 'combo3', finRad, 'h', { outer: '#ff9d28', mid: '#fff29c', core: '#ffffff' });
        state.hitstop = Math.max(state.hitstop, 0.085);
        state.shake = Math.max(state.shake, 11.5);
      }
    } else {
      const hitAt = p.atkCombo === 3 ? 0.36 : 0.24;
      if (!p.atkHitDone && prog >= hitAt) {
        p.atkHitDone = true;
        triggerBladeSwingEffects(p);
        performSwordHitbox(p);
      }
    }
    if (p.atkTimer <= 0) {
      if (!p.specialMove && p.atkBuffer && p.atkCombo < 3) {
        startComboAttack(p, p.atkCombo + 1, moveX);
      } else {
        p.atkCombo = 0; p.atkBuffer = false; p.specialMove = null; p.fsmashHitStage = 0;
        // Seamless chain into charge if player kept holding left click!
        if (keys.atk && p.grounded && !keys.up && !keys.down) {
          p.atkHoldPending = true; p.atkHoldTime = 0.08;
        }
      }
    }
    return;
  }

  // Crouch (S / Down when grounded) — rock-solid kneeling stance with zero speed-gate flickering
  p.crouching = !!(keys.down && p.grounded);

  // Standard Movement
  const speed = (state.defeatedBosses.kronos ? 302 : 276) + (p.awakened ? 22 : 0);
  if (!p.crouching && moveX !== 0) {
    p.facing = moveX;
    p.vx += (moveX * speed - p.vx) * Math.min(1, dt * 18);
    if (p.grounded) {
      p.stepDustT -= dt;
      if (p.stepDustT <= 0) {
        p.stepDustT = 0.22;
        spawnParticles(p.x - p.facing * 10, p.y - 3, 2, 'rgba(210,200,220,0.65)', 12, 42, 0.35, -18, 3);
      }
    }
  } else {
    p.vx *= Math.pow(0.0005, dt);
    if (Math.abs(p.vx) < 4) p.vx = 0;
  }

  // Jump + Double Jump
  if (p.jumpBuffer > 0) {
    if (p.grounded || p.coyote > 0) {
      p.vy = -605;
      p.grounded = false; p.coyote = 0; p.jumpBuffer = 0;
      p.jumpsLeft = p.relics.double_jump ? 1 : 0;
      AudioSys.jump(false);
      spawnParticles(p.x, p.y - 4, 8, '#d8d0e2', 25, 110, 0.32, 40, 3);
    } else if (p.jumpsLeft > 0) {
      p.vy = -575;
      p.jumpsLeft--; p.jumpBuffer = 0;
      p.wingFlapT = 0.50;
      p.wingAnimT = 0;
      AudioSys.wingFlap();
      spawnParticles(p.x, p.y - 26, 22, '#62dcff', 65, 225, 0.58, 95, 3.5);
      spawnParticles(p.x, p.y - 34, 12, '#daf6ff', 35, 165, 0.48, 35, 3);
      spawnSpark(p.x, p.y - 38, '#76dcff', 28);
    }
  }

  // Variable jump height cut
  if (!jumpDown && p.vy < -220) p.vy += GRAVITY * dt * 1.15;

  p.vy = Math.min(820, p.vy + GRAVITY * dt);
  p.x = Math.max(28, Math.min(W - 28, p.x + p.vx * dt));
  movePlayerY(p, rm, dt);

  if (!p.grounded) p.anim = 'jump';
  else if (p.crouching) p.anim = 'crouch';
  else if (Math.abs(p.vx) > 24) p.anim = 'run';
  else p.anim = 'idle';
  p.animT += dt;

  // Relic Pickup
  if (rm.relic && !state.collectedRelics[rm.relic.id]) {
    if (Math.hypot(p.x - rm.relic.x, (p.y - 34) - rm.relic.y) < 48) {
      state.collectedRelics[rm.relic.id] = true;
      p.relics[rm.relic.id] = true;
      if (rm.relic.id === 'hp_vessel') { p.maxHp += 60; p.hp = p.maxHp; p.hpGhost = p.maxHp; }
      if (rm.relic.id === 'mp_vessel') { p.maxMp += 40; p.mp = p.maxMp; }
      if (rm.relic.id === 'rose_rosary') { p.atkPow += 10; }
      AudioSys.levelUp();
      spawnParticles(rm.relic.x, rm.relic.y, 34, '#c694ff', 60, 260, 0.85, -40, 4);
      if (Object.keys(state.collectedRelics).length >= TOTAL_RELICS && !p.awakened) {
        startUltraInstinctCinematic(rm.relic);
        return;
      }
      toast(`Relic Acquired: ${rm.relic.name}`, rm.relic.desc);
    }
  }

  checkExits(p, rm);
}

// === ULTRA INSTINCT AWAKENING CINEMATIC (All 7 Relics Harmonized) ===
function startUltraInstinctCinematic(finalRelic) {
  const p = state.player;
  const rmGround = groundYForRoom(state.roomId);
  state.phase = 'cinematic';
  p.vx = 0; p.vy = 0;
  p.y = Math.min(p.y, rmGround);
  p.atkTimer = 0; p.spellTimer = 0; p.dashTimer = 0; p.spellCharging = false; p.guarding = false; p.specialMove = null;
  p.swordCharging = false; p.swordCharge = 0; p.swordChargeMaxed = false; p.atkHoldPending = false; p.atkHoldTime = 0;
  p.crouching = false;
  p.anim = 'idle'; p.animT = 0;
  p.invuln = 6.5;
  AudioSys.uiAwakenStart();
  state.cinematic = {
    t: 0,
    dur: 6.2,
    beat1: false,
    beat2: false,
    burstDone: false,
    sparkT: 0,
    zoom: 1,
    flashAlpha: 0,
    shockRings: [],
    inwardMotes: Array.from({ length: 48 }, () => {
      const ang = Math.random() * Math.PI * 2;
      const dist = 120 + Math.random() * 240;
      return { ang, dist, spd: 85 + Math.random() * 145, size: 1.6 + Math.random() * 2.4, hue: Math.random() };
    }),
    pebbles: Array.from({ length: 18 }, (_, i) => ({
      ox: (i - 8.5) * 18 + (Math.random() - 0.5) * 10,
      yOff: 0,
      vy: 14 + Math.random() * 26,
      rot: Math.random() * 6.28,
      vr: (Math.random() - 0.5) * 3,
      sz: 2.5 + Math.random() * 3.5,
    })),
    arcs: [],
    finalRelicName: finalRelic ? finalRelic.name : 'Seventh Crystal',
  };
}

function finishUltraInstinctCinematic() {
  const p = state.player;
  if (!p.awakened) {
    p.awakened = true;
    p.atkPow += 14;
    p.def += 4;
    p.hp = p.maxHp; p.hpGhost = p.maxHp; p.mp = p.maxMp;
  }
  state.cinematic = null;
  state.shake = 0;
  p.anim = 'idle';
  p.invuln = 1.6;
  state.phase = 'playing';
  state.banner = { text: 'ULTRA ASCENSION AWAKENED', sub: 'All 7 Crystals Harmonized · +14 ATK · +4 DEF · Astral Blade Waves', timer: 3.4 };
  toast('Autonomous Silver Form', 'White hair, towering astral aura & blade wave swings unlocked!');
}

function updateCinematic(dt) {
  const c = state.cinematic;
  const p = state.player;
  const rm = ROOMS[state.roomId];
  if (!c) { state.phase = 'playing'; return; }

  c.t += dt;
  p.animT += dt;
  if (!p.grounded) {
    p.vy += GRAVITY * dt * 0.65;
    movePlayerY(p, rm, dt);
  }

  // Smooth camera zoom curve: ease into close focus -> pull slightly back at explosive burst -> return smooth
  let targetZoom = 1.0;
  if (c.t < 1.5) targetZoom = 1.0 + 0.36 * (c.t / 1.5);
  else if (c.t < 3.4) targetZoom = 1.36 + 0.14 * ((c.t - 1.5) / 1.9);
  else if (c.t < 5.3) targetZoom = 1.50 - 0.18 * ((c.t - 3.4) / 1.9);
  else targetZoom = 1.32 - 0.32 * Math.min(1, (c.t - 5.3) / 0.9);
  c.zoom += (targetZoom - c.zoom) * Math.min(1, dt * 6);

  // Beat 1 & Beat 2 (Ultra Instinct heartbeat pulse)
  if (!c.beat1 && c.t >= 0.55) {
    c.beat1 = true;
    AudioSys.uiHeartbeat(false);
    c.shockRings.push({ r: 10, maxR: 220, spd: 260, alpha: 0.55, col: '#9ee8ff', inward: false });
  }
  if (!c.beat2 && c.t >= 1.30) {
    c.beat2 = true;
    AudioSys.uiHeartbeat(true);
    c.shockRings.push({ r: 240, maxR: 260, spd: -420, alpha: 0.72, col: '#d2f4ff', inward: true });
  }

  // Phase 2: Heat pillar surge, braced stance, rising stones & crackling lightning arcs
  if (c.t >= 1.45 && c.t < 3.40) {
    p.anim = c.t < 2.25 ? 'guard' : 'spell';
    const intensity = (c.t - 1.45) / 1.95;
    state.shake = Math.max(state.shake, 2.5 + intensity * 10);
    c.sparkT -= dt;
    if (c.sparkT <= 0) {
      c.sparkT = Math.max(0.06, 0.16 - intensity * 0.09);
      AudioSys.uiSpark(intensity);
      // Spawn crackling jagged silver-cyan lightning bolt
      const pts = [];
      const ang = -Math.PI * 0.92 + Math.random() * Math.PI * 0.84;
      let lx = p.x + (Math.random() - 0.5) * 26;
      let ly = p.y - 38 + (Math.random() - 0.5) * 22;
      pts.push({ x: lx, y: ly });
      for (let s = 0; s < 5; s++) {
        lx += Math.cos(ang) * (14 + Math.random() * 14) + (Math.random() - 0.5) * 18;
        ly += Math.sin(ang) * (16 + Math.random() * 18) - 8;
        pts.push({ x: lx, y: ly });
      }
      c.arcs.push({ pts, life: 0.14, maxLife: 0.14, col: Math.random() < 0.5 ? '#ffffff' : '#8aeaff' });
      if (Math.random() < 0.65) {
        spawnParticles(p.x + (Math.random() - 0.5) * 44, p.y - 8, 2, Math.random() < 0.45 ? '#ffffff' : '#88e2ff', 25, 110, 0.55, -240, 3);
      }
    }
    if (Math.random() < 0.25) {
      c.shockRings.push({ r: 210, maxR: 220, spd: -390, alpha: 0.52, col: '#9ce6ff', inward: true });
    }
  }

  // Phase 3: THE AWAKENING BURST (3.40s) — Blind cosmic white flash + permanent white hair!
  if (!c.burstDone && c.t >= 3.40) {
    c.burstDone = true;
    p.awakened = true;
    p.atkPow += 14;
    p.def += 4;
    p.hp = p.maxHp; p.hpGhost = p.maxHp; p.mp = p.maxMp;
    p.anim = 'guard'; p.animT = 0;
    c.flashAlpha = 1.0;
    state.shake = 18;
    AudioSys.uiBurst();
    c.shockRings.push({ r: 12, maxR: 780, spd: 920, alpha: 0.95, col: '#ffffff', inward: false });
    c.shockRings.push({ r: 8,  maxR: 620, spd: 660, alpha: 0.85, col: '#84e4ff', inward: false });
    spawnParticles(p.x, p.y - 44, 56, '#ffffff', 90, 420, 0.95, -90, 3.6);
    spawnParticles(p.x, p.y - 44, 42, '#86e2ff', 70, 340, 1.05, -130, 3.2);
    spawnParticles(p.x, p.y - 44, 24, '#b88cff', 50, 260, 0.95, -110, 3.0);
  }

  if (c.t >= 4.25) p.anim = 'idle';
  c.flashAlpha = Math.max(0, c.flashAlpha - dt * 1.45);

  // Update inward cosmic motes
  for (const m of c.inwardMotes) {
    if (c.t < 3.4) {
      m.ang += dt * (1.8 + (c.t / 3.4) * 2.5);
      m.dist -= m.spd * dt * (c.t > 1.4 ? 1.5 : 0.7);
      if (m.dist < 10) m.dist = 180 + Math.random() * 140;
    } else {
      m.ang += dt * 1.2;
      m.dist += m.spd * dt * 1.9;
    }
  }
  // Update weightless floating stones
  for (const pb of c.pebbles) {
    if (c.t < 3.4) {
      pb.yOff -= pb.vy * dt * (c.t > 1.5 ? 1.3 : 0.55);
      pb.rot += pb.vr * dt;
      if (pb.yOff < -150) pb.yOff = 0;
    } else {
      pb.yOff += 180 * dt;
      if (pb.yOff > 0) pb.yOff = 0;
    }
  }
  // Update shockwave rings & lightning arcs
  for (let i = c.shockRings.length - 1; i >= 0; i--) {
    const sr = c.shockRings[i];
    sr.r += sr.spd * dt;
    sr.alpha -= dt * (sr.inward ? 1.15 : 0.85);
    if (sr.alpha <= 0 || sr.r <= 4 || sr.r > sr.maxR) c.shockRings.splice(i, 1);
  }
  for (let i = c.arcs.length - 1; i >= 0; i--) {
    c.arcs[i].life -= dt;
    if (c.arcs[i].life <= 0) c.arcs.splice(i, 1);
  }

  if (c.t >= c.dur) {
    finishUltraInstinctCinematic();
  }
}

function getSlashArcSpec(style) {
  if (style === 'full') return { cx: -8, cy: 0, a0: -1.62, a1: 1.54, baseThick: 42, sx: 0.96, sy: 1.06, rot: 0 };
  if (style === 'uppercut') return { cx: -10, cy: 4, a0: 1.05, a1: -1.48, baseThick: 32, sx: 1.02, sy: 0.72, rot: -0.28 };
  if (style === 'up') return { cx: -12, cy: 0, a0: 1.52, a1: -1.52, baseThick: 22, sx: 1.24, sy: 0.23, rot: -0.06 };
  if (style === 'low') return { cx: -12, cy: 2, a0: -1.45, a1: 1.45, baseThick: 18, sx: 1.18, sy: 0.22, rot: 0.02 };
  // Default ('h' / atk1): wide sleek horizontal wave!
  return { cx: -12, cy: 0, a0: -1.52, a1: 1.52, baseThick: 22, sx: 1.24, sy: 0.23, rot: 0.05 };
}

function spawnUltraBladeWave(p, mode = 'h', slashRad = 124, style = 'h', tier = null) {
  if (!p.awakened) return;
  const activeTier = tier || getSwordTier(p);
  const spec = getSlashArcSpec(style);
  const isHeavy = mode === 'combo3';
  const isUp = mode === 'uppercut';
  const isLow = mode === 'low';
  const speed = isHeavy ? 800 : 740;
  const vx = p.facing * (isUp ? speed * 0.82 : speed);
  const vy = isUp ? -350 : (mode === 'combo2' ? -22 : mode === 'h' ? 14 : 0);
  const yOff = isLow ? 24 : isUp ? 60 : (mode === 'combo2' ? 37 : mode === 'combo3' ? 42 : 34);
  const spawnX = p.x + p.facing * (isUp ? 12 : 14);
  const spawnY = p.y - yOff;

  // Immediate particle burst erupting directly from the Dragonslayer cutting edge
  for (let k = 0; k < 14; k++) {
    const frac = k / 13;
    const bx = spawnX + p.facing * (28 + frac * 48);
    const by = spawnY + (isUp ? -frac * 34 : (frac - 0.5) * 14);
    spawnParticles(bx, by, 1, k % 2 === 0 ? '#ffffff' : (activeTier.mid || '#9ae8ff'), 45, 190, 0.28, isUp ? -140 : -20, 3.0);
  }

  state.projectiles.push({
    fromPlayer: true,
    type: 'ultra_blade',
    style,
    x: spawnX,
    y: spawnY,
    vx,
    vy,
    facing: p.facing,
    radius: slashRad,
    thick: spec.baseThick * (activeTier.widthMult || 1.55),
    cx: spec.cx,
    cy: spec.cy,
    a0: spec.a0,
    a1: spec.a1,
    sx: spec.sx ?? 1,
    sy: spec.sy ?? 1,
    rot: spec.rot ?? 0,
    glow: activeTier.glow || 'rgba(130, 175, 255, 0.72)',
    outer: activeTier.outer || '#84c6ff',
    mid: activeTier.mid || '#d8f4ff',
    core: activeTier.core || '#ffffff',
    ribbons: activeTier.ribbons || 3,
    dmg: Math.round(p.atkPow * (isHeavy ? 0.96 : isUp ? 0.88 : 0.72)),
    life: isHeavy ? 0.94 : 0.80,
    maxLife: isHeavy ? 0.94 : 0.80,
    hits: isHeavy ? 5 : 3,
    scale: isHeavy ? 1.15 : 1.0,
    hitSet: new Set(),
    animT: 0,
  });
}

function triggerBladeSwingEffects(p) {
  const tier = getSwordTier(p);
  if (p.specialMove === 'uppercut') {
    const upRad = Math.round(98 * tier.rangeMult);
    spawnSlash(p.x + p.facing * 14, p.y - 58, p.facing, 'uppercut', tier.outer, Math.round(upRad * 0.9), 0.20, tier);
    spawnParticles(p.x + p.facing * 36, p.y - 68, 16, tier.idx >= 2 ? tier.mid : '#ffb838', 55, 220, 0.38, -120, 3.2);
    spawnParticles(p.x + p.facing * 42, p.y - 84, 10, '#fff2a8', 40, 180, 0.28, -160, 2.8);
    if (p.awakened) {
      spawnUltraBladeWave(p, 'uppercut', upRad, 'uppercut', tier);
    }
    return;
  }
  if (p.specialMove === 'crouch_slash') {
    const lowRad = Math.round(74 * tier.rangeMult);
    spawnSlash(p.x + p.facing * 16, p.y - 24, p.facing, 'low', tier.outer, lowRad, 0.19, tier);
    spawnParticles(p.x + p.facing * 52, p.y - 24, 8, tier.mid, 50, 190, 0.28, -20, 2.8);
    if (p.awakened) spawnUltraBladeWave(p, 'low', lowRad, 'low', tier);
    return;
  }
  const combo = p.atkCombo || 1;
  const baseRad = combo === 3 ? 104 : combo === 2 ? 88 : 80;
  const slashRad = Math.round(baseRad * tier.rangeMult);
  const slashStyle = combo === 3 ? 'full' : (combo === 2 ? 'up' : 'h');
  spawnSlash(
    p.x + p.facing * 16,
    p.y - (combo === 2 ? 37 : combo === 3 ? 42 : 34),
    p.facing,
    slashStyle,
    tier.outer,
    slashRad,
    combo === 3 ? 0.25 : 0.20,
    tier
  );
  if (p.awakened) {
    spawnUltraBladeWave(p, combo === 3 ? 'combo3' : combo === 2 ? 'combo2' : 'h', slashRad, slashStyle, tier);
  }
  spawnParticles(p.x + p.facing * (40 + slashRad * 0.36), p.y - 36, combo === 3 ? 12 : 8, tier.mid, 50, 210, 0.30, -30, 3);
}

function startComboAttack(p, combo, moveX) {
  if (moveX !== 0) p.facing = moveX;
  p.specialMove = null;
  p.atkCombo = combo;
  p.atkDur = combo === 3 ? 0.42 : combo === 2 ? 0.34 : 0.28;
  p.atkTimer = p.atkDur;
  p.atkHitDone = false;
  p.atkBuffer = false;
  p.anim = 'atk' + combo; p.animT = 0;
  p.vx = p.facing * (combo === 3 ? 215 : combo === 2 ? 155 : 95);
  swingCounter++;
  AudioSys.slash(combo);
  if (combo >= 2 && p.grounded) {
    spawnParticles(p.x - p.facing * 26, p.y - 6, combo === 3 ? 12 : 7, 'rgba(225,215,235,0.65)', 35, 130, 0.42, -25, 5);
  }
}

function startSpecialAttack(p, type, moveX) {
  if (moveX !== 0) p.facing = moveX;
  p.specialMove = type;
  p.atkCombo = 0;
  p.atkDur = type === 'uppercut' ? 0.44 : 0.24;
  p.atkTimer = p.atkDur;
  p.atkHitDone = false;
  p.atkBuffer = false;
  p.anim = type === 'uppercut' ? 'uppercut' : type === 'crouch_slash' ? 'crouch_slash' : 'atk1';
  p.animT = 0;
  swingCounter++;
  if (type === 'uppercut') {
    p.vy = -465;
    p.vx = p.facing * 125;
    p.grounded = false;
    AudioSys.slash(4);
  } else {
    p.vx = p.facing * 110;
    AudioSys.slash(1);
  }
}

function startForwardSmash(p, moveX, chargeRatio) {
  if (moveX !== 0) p.facing = moveX;
  p.specialMove = 'fsmash';
  p.atkCombo = 0;
  p.atkDur = 0.83;
  p.atkTimer = p.atkDur;
  p.atkHitDone = false;
  p.atkBuffer = false;
  p.fsmashCharge = chargeRatio;
  p.fsmashHitStage = 0;
  p.anim = 'fsmash';
  p.animT = 0;
  p.vx = p.facing * 90;
  swingCounter++;
  AudioSys.slash(3);
  if (chargeRatio >= 0.95) {
    spawnText(p.x, p.y - 84, 'LIMIT SLASH!', '#ffe878', 1.15);
    spawnSpark(p.x + p.facing * 24, p.y - 32, '#fff088', 38);
  }
  spawnParticles(p.x - p.facing * 20, p.y - 6, 12, 'rgba(255,222,126,0.75)', 40, 160, 0.38, -28, 4);
}

function performSwordHitbox(p) {
  const isUp = p.specialMove === 'uppercut';
  const isCr = p.specialMove === 'crouch_slash';
  const tier = getSwordTier(p);
  const baseReach = isUp ? 106 : (p.atkCombo === 3 ? 144 : p.atkCombo === 2 ? 124 : 105);
  const reach = Math.round(baseReach * tier.rangeMult);
  const mult = isUp ? 1.38 : isCr ? 1.05 : (p.atkCombo === 3 ? 1.62 : p.atkCombo === 2 ? 1.28 : 1.0);
  const dmg = Math.round(p.atkPow * mult);
  const hx0 = p.facing > 0 ? p.x - 14 : p.x - reach;
  const hx1 = p.facing > 0 ? p.x + reach : p.x + 14;
  const hy0 = p.y - Math.round((isUp ? 142 : (p.atkCombo >= 2 ? 106 : isCr ? 56 : 82)) * (1 + (tier.rangeMult - 1) * 0.45));
  const hy1 = p.y + 10;

  let hitSomething = false;
  for (const c of state.roomCandles) {
    if (c.alive && c.x >= hx0 && c.x <= hx1 && c.y >= hy0 && c.y <= hy1) {
      c.alive = false;
      AudioSys.hit(false);
      spawnSpark(c.x, c.y - 14, '#ffb64f', 24);
      spawnParticles(c.x, c.y - 16, 12, '#ffae42', 45, 175, 0.4, 300, 3);
      dropLoot(c.x, c.y, c.drop, c.drop === 'ruby' ? 2 : 1);
    }
  }
  for (const e of state.roomEnemies) {
    if (!e.alive || e.hitBySwing === swingCounter) continue;
    if (e.x + e.w * 0.5 >= hx0 && e.x - e.w * 0.5 <= hx1 && e.y >= hy0 && e.y - e.h <= hy1) {
      e.hitBySwing = swingCounter;
      hitSomething = true;
      damageEnemy(e, dmg, p.facing, p.atkCombo === 3 || isUp);
    }
  }
  const b = state.boss;
  if (b && b.state !== 'dead' && b.alpha > 0.35 && b.hitBySwing !== swingCounter) {
    if (b.x + b.w * 0.5 >= hx0 && b.x - b.w * 0.5 <= hx1 && b.y >= hy0 && b.y - b.h <= hy1) {
      b.hitBySwing = swingCounter;
      hitSomething = true;
      damageBoss(dmg, p.facing, p.atkCombo === 3 || isUp);
    }
  }
  if (hitSomething && p.atkCombo === 3 && p.relics.crimson_pendant) {
    if (!p.healOrbList) p.healOrbList = [];
    for (let k = 0; k < 3; k++) {
      p.healOrbList.push({ x: p.x + p.facing * (70 + k * 14), y: p.y - 42 + (Math.random() - 0.5) * 24, t: 0 });
    }
    if (p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + 8);
      spawnText(p.x, p.y - 90, '+8 HP', '#ff8aa8', 0.85);
    }
  }
}

function performSpecialHitbox(p, hw, hh, mult) {
  const dmg = Math.round(p.atkPow * mult);
  for (const e of state.roomEnemies) {
    if (!e.alive || e.hitBySwing === swingCounter) continue;
    if (Math.abs(e.x - p.x) < hw && Math.abs((e.y - e.h * 0.5) - (p.y - 26)) < hh) {
      e.hitBySwing = swingCounter;
      damageEnemy(e, dmg, p.facing, true);
    }
  }
  const b = state.boss;
  if (b && b.state !== 'dead' && b.alpha > 0.35 && b.hitBySwing !== swingCounter) {
    if (Math.abs(b.x - p.x) < hw + 14 && Math.abs((b.y - b.h * 0.5) - (p.y - 26)) < hh + 24) {
      b.hitBySwing = swingCounter;
      damageBoss(dmg, p.facing, true);
    }
  }
}

function performShockwave(p, radius, dmg) {
  for (const e of state.roomEnemies) {
    if (e.alive && Math.abs(e.x - p.x) < radius && Math.abs(e.y - p.y) < 62) {
      damageEnemy(e, dmg, e.x >= p.x ? 1 : -1, true);
    }
  }
  const b = state.boss;
  if (b && b.state !== 'dead' && Math.abs(b.x - p.x) < radius && Math.abs(b.y - p.y) < 78) {
    damageBoss(dmg, b.x >= p.x ? 1 : -1, true);
  }
}

function damageEnemy(e, dmg, dir, heavy) {
  e.hp -= dmg;
  e.flash = 0.14;
  e.hurtT = e.armored ? 0.10 : 0.24;
  e.vx = dir * (e.armored ? 90 : 200);
  state.hitstop = heavy ? 0.055 : 0.032;
  state.shake = Math.max(state.shake, heavy ? 8.5 : 4.5);
  AudioSys.hit(heavy);
  spawnSpark(e.x - dir * 10, e.y - e.h * 0.52, '#ff3044', heavy ? 42 : 30);
  spawnParticles(e.x, e.y - e.h * 0.5, heavy ? 12 : 7, e.type === 'skeleton' ? '#ebe2cf' : '#ff4d63', 70, 230, 0.42, 460, 3);
  spawnText(e.x, e.y - e.h - 10, `${dmg}`, heavy ? '#ffe285' : '#fff5e6', heavy ? 1.2 : 1.0);
  state.player.mp = Math.min(state.player.maxMp, state.player.mp + (heavy ? 5 : 3));

  if (e.hp <= 0) {
    e.alive = false;
    state.kills++;
    addXp(e.xp);
    spawnParticles(e.x, e.y - e.h * 0.5, 24, e.type === 'skeleton' ? '#ebe2cf' : (e.type === 'executioner' ? '#6af0ff' : '#c92e46'), 60, 270, 0.62, 420, 4);
    dropLoot(e.x, e.y, 'ruby', e.heavy ? 4 : e.armored ? 3 : 2);
    if (Math.random() < 0.32) dropLoot(e.x, e.y, Math.random() < 0.55 ? 'hp' : 'mp', 1);
  }
}

function damageBoss(dmg, dir, heavy) {
  const b = state.boss;
  if (!b || b.state === 'dead') return;
  const finalDmg = b.wardActive ? Math.max(1, Math.round(dmg * 0.78)) : dmg;
  b.hp = Math.max(0, b.hp - finalDmg);
  b.flash = 0.12;
  state.hitstop = heavy ? 0.05 : 0.025;
  state.shake = Math.max(state.shake, heavy ? 9 : 5);
  AudioSys.hit(heavy);
  spawnSpark(b.x - dir * 16, b.y - 82, b.accent, heavy ? 46 : 34);
  spawnParticles(b.x, b.y - 76, 10, b.accent, 80, 240, 0.4, 320, 3);
  spawnText(b.x + (Math.random() - 0.5) * 20, b.y - 166, `${finalDmg}`, heavy ? '#ffe48a' : '#fff2df', heavy ? 1.25 : 1.0);
  state.player.mp = Math.min(state.player.maxMp, state.player.mp + 4);

  if (b.hp < b.maxHp * 0.5 && b.phase === 1) {
    b.phase = 2;
    AudioSys.bossRoar();
    spawnParticles(b.x, b.y - 80, 44, b.accent, 100, 380, 0.85, 0, 4);
    triggerBark(b, b.phase2Line);
  }

  if (b.hp <= 0) {
    b.state = 'dead'; b.stateT = 3.2; b.animKey = 'idle';
    AudioSys.bossDie();
    state.defeatedBosses[b.id] = true;
    state.kills++;
    addXp(b.xp);
    state.player.gems += b.gems;
    state.player.hp = state.player.maxHp;
    state.player.hpGhost = state.player.maxHp;
    state.player.mp = state.player.maxMp;
    state.shake = 18;
    triggerBark(b, b.defeatLine);
    if (b.id === 'vexis') {
      state.player.atkPow += 8;
      state.player.seals.vexis = true;
      AudioSys.sealBreak();
      toast('Library Seal Broken!', '+8 ATK · +200 Rubies · Full Restore');
    } else if (b.id === 'kronos') {
      state.player.seals.kronos = true;
      AudioSys.sealBreak();
      toast('Clockwork Seal Broken!', 'Haste Step Unlocked · +250 Rubies');
    }
    for (let i = 0; i < 6; i++) {
      setTimeout(() => {
        spawnSpark(b.x + (Math.random() - 0.5) * 90, b.y - 40 - Math.random() * 120, b.accent, 58);
        spawnParticles(b.x, b.y - 80, 28, i % 2 === 0 ? b.accent : '#ffe08f', 90, 380, 0.85, 160, 5);
      }, i * 180);
    }
  }
}

function movePlayerY(p, rm, dt) {
  const prevY = p.y;
  const groundY = groundYForRoom(rm.id);
  p.y += p.vy * dt;
  let onGround = false;
  if (p.vy >= 0 && p.dropThrough <= 0) {
    for (const pl of (rm.platforms || [])) {
      if (p.x + 14 > pl.x && p.x - 14 < pl.x + pl.w && prevY <= pl.y + 8 && p.y >= pl.y) {
        p.y = pl.y; p.vy = 0; onGround = true; break;
      }
    }
  }
  if (p.y >= groundY) {
    p.y = groundY; p.vy = 0; onGround = true;
  }
  if (onGround) {
    if (!p.grounded) spawnParticles(p.x, p.y - 3, 5, 'rgba(210,200,220,0.6)', 20, 80, 0.25, 30, 3);
    p.grounded = true; p.coyote = 0.12;
    p.jumpsLeft = p.relics.double_jump ? 1 : 0;
  } else {
    p.grounded = false;
  }
}

function checkExits(p, rm) {
  if (state.boss && state.boss.state !== 'dead') return;
  const ex = rm.exits || {};
  const groundY = groundYForRoom(rm.id);
  if (ex.right && p.x >= W - 36) requestTransition(ex.right);
  if (ex.left && p.x <= 36) requestTransition(ex.left);
  if (ex.up) {
    const footY = ex.up.footY || 290;
    if (Math.abs(p.x - (ex.up.x + ex.up.w / 2)) < ex.up.w / 2 + 18 && p.y <= footY + 14 && keys.up) {
      requestTransition(ex.up);
    }
  }
  if (ex.down && Math.abs(p.x - (ex.down.x + ex.down.w / 2)) < ex.down.w / 2 + 18 && p.y >= groundY - 16 && keys.down) {
    requestTransition(ex.down);
  }
}

// === ENEMIES AI (ALL 8 ARCHETYPES, SMOOTH VELOCITY + ACCURATE FACING, 30-FPS ANIMATED) ===
function updateEnemies(dt) {
  const p = state.player;
  const groundY = groundYForRoom(state.roomId);
  for (const e of state.roomEnemies) {
    if (!e.alive) continue;
    e.animT += dt;
    e.bobPhase += dt * 2.2;
    e.flash = Math.max(0, e.flash - dt);
    e.cdT = Math.max(0, e.cdT - dt);
    if (e.hurtT > 0) {
      e.hurtT -= dt;
      e.x = Math.max(40, Math.min(W - 40, e.x + e.vx * dt));
      e.vx *= Math.pow(0.04, dt);
      continue;
    }

    const dx = p.x - e.x;
    const dy = (p.y - 34) - (e.y - e.h * 0.5);
    const dist = Math.hypot(dx, dy);
    const smoothLerp = (cur, target, rate = 8) => cur + (target - cur) * Math.min(1, dt * rate);

    if (e.type === 'bat') {
      if (dist < e.aggro) {
        if (Math.abs(dx) > 22) e.facing = dx >= 0 ? 1 : -1;
        e.state = 'walk';
        const targetY = p.y - 46 + Math.sin(e.bobPhase * 1.9) * 26;
        const tvx = (dx / Math.max(1, dist)) * e.spd;
        const tvy = (targetY - e.y) * 2.1;
        e.vx = smoothLerp(e.vx, tvx, 4.2);
        e.vy = smoothLerp(e.vy, tvy, 4.5);
      } else {
        e.state = 'idle';
        const tvx = Math.sin(e.bobPhase * 0.72) * 62;
        const tvy = Math.sin(e.bobPhase * 1.65) * 26;
        e.vx = smoothLerp(e.vx, tvx, 3.0);
        e.vy = smoothLerp(e.vy, tvy, 3.0);
        if (Math.abs(e.vx) > 12) e.facing = e.vx >= 0 ? 1 : -1;
      }
      e.x = Math.max(40, Math.min(W - 40, e.x + e.vx * dt));
      e.y = Math.max(100, Math.min(groundY - 22, e.y + e.vy * dt));
    } else if (e.type === 'gargoyle') {
      if (e.state === 'attack') {
        e.stateT -= dt;
        e.x = Math.max(42, Math.min(W - 42, e.x + e.vx * dt));
        e.y = Math.max(115, Math.min(groundY - 10, e.y + e.vy * dt));
        if (e.stateT <= 0) {
          e.state = 'walk';
          e.cdT = e.cd;
        }
      } else if (e.state === 'windup') {
        // Brief visible dive telegraph facing the player!
        e.stateT -= dt;
        if (Math.abs(dx) > 16) e.facing = dx >= 0 ? 1 : -1;
        e.vx = smoothLerp(e.vx, 0, 8);
        e.vy = smoothLerp(e.vy, -24, 6);
        e.y = Math.max(105, Math.min(groundY - 30, e.y + e.vy * dt));
        if (e.stateT <= 0) {
          e.state = 'attack'; e.stateT = 0.56;
          e.facing = dx >= 0 ? 1 : -1;
          const a = Math.atan2(dy, dx);
          e.vx = Math.cos(a) * 320;
          e.vy = Math.sin(a) * 245;
          AudioSys.slash(2);
        }
      } else if (dist < e.aggro) {
        if (Math.abs(dx) > 22) e.facing = dx >= 0 ? 1 : -1;
        const hoverY = Math.min(groundY - 142, Math.max(145, p.y - 165)) + Math.sin(e.bobPhase) * 14;
        const tvx = Math.abs(dx) > 48 ? Math.sign(dx) * e.spd * 0.72 : 0;
        const tvy = (hoverY - e.y) * 2.0;
        e.vx = smoothLerp(e.vx, tvx, 3.8);
        e.vy = smoothLerp(e.vy, tvy, 3.6);
        e.state = Math.abs(e.vx) > (e.state === 'walk' ? 14 : 32) ? 'walk' : 'idle';
        if (e.cdT <= 0 && dist < 310 && Math.abs(dx) > 68) {
          e.state = 'windup'; e.stateT = 0.24;
          e.facing = dx >= 0 ? 1 : -1;
        }
        e.x = Math.max(42, Math.min(W - 42, e.x + e.vx * dt));
        e.y = Math.max(110, Math.min(groundY - 28, e.y + e.vy * dt));
      } else {
        e.state = 'idle';
        e.vx = smoothLerp(e.vx, 0, 4.0);
        const idleY = e.baseY + Math.sin(e.bobPhase) * 16;
        e.vy = smoothLerp(e.vy, (idleY - e.y) * 2.2, 4.0);
        e.x = Math.max(42, Math.min(W - 42, e.x + e.vx * dt));
        e.y = Math.max(105, Math.min(groundY - 28, e.y + e.vy * dt));
      }
    } else if (e.type === 'wraith' || e.type === 'cultist') {
      if (Math.abs(dx) > 24) e.facing = dx >= 0 ? 1 : -1;
      e.y = e.baseY + Math.sin(e.bobPhase) * 14;
      if (e.stateT > 0) e.stateT -= dt;
      if (dist < e.aggro) {
        let tvx = 0;
        if (e.state !== 'cast') {
          if (dist < 155) tvx = -e.facing * e.spd * 0.80;
          else if (dist > 315) tvx = e.facing * e.spd * 0.72;
        }
        e.vx = smoothLerp(e.vx, tvx, 5.5);
        if (e.stateT <= 0) e.state = Math.abs(e.vx) > 16 ? 'walk' : 'idle';
        if (e.cdT <= 0) {
          e.state = 'cast'; e.stateT = 0.56; e.cdT = e.cd;
          e.facing = dx >= 0 ? 1 : -1;
          const ang = Math.atan2(dy, dx);
          if (e.type === 'cultist') {
            [-0.22, 0, 0.22].forEach(off => {
              state.projectiles.push({
                fromPlayer: false, type: 'bolt_orb', sprite: 'bolt_emerald',
                x: e.x + e.facing * 32, y: e.y - 68,
                vx: Math.cos(ang + off) * 265, vy: Math.sin(ang + off) * 265,
                dmg: e.atk, life: 3.1, r: 10, animT: 0,
              });
            });
          } else {
            state.projectiles.push({
              fromPlayer: false, type: 'crimson_orb',
              x: e.x + e.facing * 20, y: e.y - 46,
              vx: Math.cos(ang) * 255, vy: Math.sin(ang) * 255,
              dmg: e.atk, life: 3.2, r: 9,
            });
          }
          AudioSys.tone(e.type === 'cultist' ? 420 : 360, 0.16, 'triangle', 0.12, 160);
        }
      } else {
        e.vx = smoothLerp(e.vx, 0, 4.5);
        e.state = 'idle';
      }
      e.x = Math.max(50, Math.min(W - 50, e.x + e.vx * dt));
    } else if (e.type === 'hellhound') {
      if (e.state === 'attack') {
        e.stateT -= dt;
        e.vy += 960 * dt;
        e.x = Math.max(40, Math.min(W - 40, e.x + e.vx * dt));
        e.y = Math.min(groundY, e.y + e.vy * dt);
        if (e.y >= groundY) {
          e.y = groundY;
          e.vy = 0;
          e.vx = smoothLerp(e.vx, 0, 8);
          if (e.stateT <= 0) { e.state = 'idle'; e.cdT = e.cd; }
        }
      } else if (dist < e.aggro) {
        if (Math.abs(dx) > 20) e.facing = dx >= 0 ? 1 : -1;
        if (Math.abs(dx) < 168 && e.cdT <= 0) {
          e.state = 'attack'; e.stateT = 0.48;
          e.facing = dx >= 0 ? 1 : -1;
          e.vx = e.facing * 310;
          e.vy = -275;
          AudioSys.slash(1);
        } else {
          e.state = 'walk';
          e.vx = smoothLerp(e.vx, e.facing * e.spd, 7.5);
        }
        e.x = Math.max(40, Math.min(W - 40, e.x + e.vx * dt));
      } else {
        e.state = 'walk';
        if (e.x <= e.patrolMin) e.facing = 1;
        if (e.x >= e.patrolMax) e.facing = -1;
        e.vx = smoothLerp(e.vx, e.facing * e.spd * 0.45, 5.5);
        e.x = Math.max(40, Math.min(W - 40, e.x + e.vx * dt));
      }
    } else {
      // Skeleton, Armored Knight, Phantom Executioner — smooth stride + accurate facing + state hysteresis
      if (e.state === 'attack') {
        e.stateT -= dt;
        // Keep oriented toward player during early windup so attacks never whiff backwards
        if (e.stateT > 0.34 && Math.abs(dx) > 12) e.facing = dx >= 0 ? 1 : -1;
        e.vx *= Math.pow(0.06, dt);
        if (!e.swingDone && e.stateT <= 0.24) {
          e.swingDone = true;
          const reach = e.type === 'executioner' ? 142 : e.type === 'knight' ? 112 : 82;
          if (Math.abs(p.x - (e.x + e.facing * 32)) < reach * 0.68 && Math.abs(p.y - e.y) < 62) {
            hurtPlayer(e.atk, e.x, e);
          }
          if (e.type === 'executioner') {
            state.shake = Math.max(state.shake, 5.5);
            spawnSlash(e.x + e.facing * 44, e.y - 46, e.facing, 'h', '#68f2ff', 72, 0.18);
          }
        }
        if (e.stateT <= 0) {
          e.state = 'idle';
          e.cdT = e.cd;
          e.swingDone = false;
        }
      } else if (dist < e.aggro) {
        if (Math.abs(dx) > 18) e.facing = dx >= 0 ? 1 : -1;
        if (Math.abs(dx) < e.range && Math.abs(p.y - e.y) < 64 && e.cdT <= 0) {
          e.state = 'attack';
          e.swingDone = false;
          e.facing = dx >= 0 ? 1 : -1;
          e.stateT = e.type === 'executioner' ? 0.66 : e.type === 'knight' ? 0.58 : 0.46;
          e.vx = e.facing * 110;
          AudioSys.slash(e.type === 'executioner' || e.type === 'knight' ? 3 : 1);
        } else {
          // Hysteresis eliminates jerky walk/idle flickering near attack range!
          const startWalk = Math.abs(dx) > e.range * (e.state === 'walk' ? 0.66 : 0.86);
          if (startWalk) {
            e.state = 'walk';
            e.vx = smoothLerp(e.vx, e.facing * e.spd, 7.5);
          } else {
            e.state = 'idle';
            e.vx = smoothLerp(e.vx, 0, 9.0);
          }
        }
      } else {
        e.state = 'walk';
        if (e.x <= e.patrolMin) e.facing = 1;
        if (e.x >= e.patrolMax) e.facing = -1;
        e.vx = smoothLerp(e.vx, e.facing * e.spd * 0.52, 5.5);
      }
      e.x = Math.max(40, Math.min(W - 40, e.x + e.vx * dt));
    }

    // Contact damage (respect crouch low profile!)
    const pTop = p.crouching ? p.y - 40 : p.y - p.h;
    if (!p.dead && Math.abs(p.x - e.x) < (p.w + e.w) * 0.36 && p.y > e.y - e.h && pTop < e.y) {
      hurtPlayer(Math.round(e.atk * 0.8), e.x, e);
    }
  }
}

// === MULTI-BOSS AI (Archon Vexis · Kronos Ironheart · Lord Malakor) ===
function updateBoss(dt) {
  const b = state.boss;
  const p = state.player;
  if (!b) return;
  const groundY = groundYForRoom(state.roomId);
  b.hpGhost += (b.hp - b.hpGhost) * Math.min(1, dt * 3.8);
  b.flash = Math.max(0, b.flash - dt);
  b.animT += dt;
  b.ghostT = Math.max(0, b.ghostT - dt);

  if (b.state === 'dead') {
    b.stateT -= dt;
    b.alpha = Math.max(0, b.stateT / 3.2);
    if (b.stateT <= 0 && b.finalBoss !== false) {
      if (b.id === 'malakor' && state.phase === 'playing') {
        state.phase = 'victory';
        showEndScreen(true);
      } else {
        state.boss = null;
        AudioSys.setMode(ROOMS[state.roomId].bg === 'library' ? 'library' : 'clocktower');
      }
    }
    return;
  }

  b.stateT -= dt;
  const dx = p.x - b.x;
  const speedMult = b.phase === 2 ? 1.28 : 1.0;

  if (b.state === 'intro') {
    b.animKey = 'idle';
    b.facing = dx >= 0 ? 1 : -1;
    if (b.stateT <= 0) chooseBossAttack(b, p);
  } else if (b.state === 'tele_out') {
    b.alpha = Math.max(0, b.stateT / 0.34);
    b.animKey = 'windup';
    if (Math.random() < 0.75) spawnParticles(b.x, b.y - 84, 1, b.accent, 30, 115, 0.35, -30, 4);
    if (b.stateT <= 0) {
      const side = p.x < W * 0.5 ? 1 : -1;
      b.x = Math.max(115, Math.min(W - 115, p.x + side * (b.nextAttack === 'cleave' ? 148 : 285)));
      b.y = b.nextAttack === 'orbs' ? groundY - Math.max(66, b.hoverOffset + 32) : b.baseY;
      b.facing = p.x >= b.x ? 1 : -1;
      b.state = 'tele_in'; b.stateT = 0.28;
    }
  } else if (b.state === 'tele_in') {
    b.alpha = Math.min(1, 1 - b.stateT / 0.28);
    b.animKey = b.nextAttack === 'orbs' ? 'cast' : 'windup';
    if (b.stateT <= 0) {
      b.alpha = 1;
      if (b.nextAttack === 'cleave') {
        b.state = 'cleave_wind'; b.stateT = 0.42 / speedMult; b.cleaveHit = false;
      } else {
        b.state = 'cast_orbs'; b.stateT = 1.05; b.attackFired = false;
      }
    }
  } else if (b.state === 'cleave_wind') {
    b.animKey = 'windup';
    b.facing = p.x >= b.x ? 1 : -1;
    if (b.stateT <= 0) {
      b.state = 'cleave'; b.stateT = 0.40;
      b.vx = b.facing * (b.id === 'kronos' ? 390 : 330) * speedMult;
      AudioSys.slash(3);
      state.shake = Math.max(state.shake, 7.5);
      spawnSlash(b.x + b.facing * 56, b.y - 78, b.facing, 'full', b.accent, 96, 0.22);
      state.projectiles.push({
        fromPlayer: false, type: 'crimson_wave', color: b.accent,
        x: b.x + b.facing * 82, y: groundY - 46,
        vx: b.facing * 395 * speedMult, vy: 0,
        dmg: Math.round(b.atk * 0.9), life: 1.5, r: 22,
      });
    }
  } else if (b.state === 'cleave') {
    b.animKey = 'cleave';
    b.x = Math.max(92, Math.min(W - 92, b.x + b.vx * dt));
    b.vx *= Math.pow(0.08, dt);
    if (b.ghostT <= 0) {
      b.ghostT = 0.04;
      spawnAfterimage('boss_' + b.id, 'cleave', b.animT, b.x, b.y, b.facing, 1.04, b.accent, 0.34);
    }
    if (!b.cleaveHit && b.stateT < 0.32) {
      if (Math.abs(p.x - (b.x + b.facing * 78)) < 104 && Math.abs(p.y - b.y) < 115) {
        b.cleaveHit = true;
        hurtPlayer(b.atk, b.x);
      }
    }
    if (b.stateT <= 0) { b.state = 'recover'; b.stateT = 0.62 / speedMult; b.animKey = 'idle'; }
  } else if (b.state === 'cast_orbs') {
    b.animKey = 'cast';
    b.y = (groundY - Math.max(66, b.hoverOffset + 30)) + Math.sin(state.time * 4.5) * 14;
    if (!b.attackFired && b.stateT <= 0.66) {
      b.attackFired = true;
      const count = b.id === 'vexis' ? (b.phase === 2 ? 7 : 5) : (b.phase === 2 ? 5 : 3);
      const baseA = Math.atan2((p.y - 36) - (b.y - 78), p.x - b.x);
      for (let i = 0; i < count; i++) {
        const ang = baseA + (i - (count - 1) / 2) * (b.id === 'vexis' ? 0.22 : 0.28);
        state.projectiles.push({
          fromPlayer: false, type: 'bolt_orb', sprite: b.boltType,
          x: b.x + b.facing * 26, y: b.y - 78,
          vx: Math.cos(ang) * (b.phase === 2 ? 330 : 280),
          vy: Math.sin(ang) * (b.phase === 2 ? 330 : 280),
          dmg: Math.round(b.atk * 0.78), life: 3.4, r: 12, animT: 0,
        });
      }
      AudioSys.spell();
    }
    if (b.stateT <= 0) { b.y = b.baseY; b.state = 'recover'; b.stateT = 0.68 / speedMult; b.animKey = 'idle'; }
  } else if (b.state === 'dash_swarm') {
    b.animKey = 'dash_swarm';
    b.alpha = 0.72;
    b.x += b.dashDir * (b.id === 'kronos' ? 560 : 520) * dt;
    if (b.ghostT <= 0) {
      b.ghostT = 0.035;
      spawnAfterimage('boss_' + b.id, 'dash_swarm', b.animT, b.x, b.y, b.facing, 1.04, b.accent2, 0.44);
    }
    spawnParticles(b.x, b.y - 72 + (Math.random() - 0.5) * 70, 2, b.accent, 40, 140, 0.3, 0, 4);
    if (b.stateT <= 0 || b.x < 95 || b.x > W - 95) {
      b.x = Math.max(100, Math.min(W - 100, b.x));
      b.alpha = 1; b.state = 'recover'; b.stateT = 0.52; b.animKey = 'idle';
    }
  } else if (b.state === 'recover') {
    b.animKey = 'idle';
    b.facing = dx >= 0 ? 1 : -1;
    if (b.stateT <= 0) chooseBossAttack(b, p);
  }

  if (b.alpha > 0.5 && !p.dead && Math.abs(p.x - b.x) < 44 && Math.abs(p.y - b.y) < 110) {
    hurtPlayer(Math.round(b.atk * 0.75), b.x);
  }
}

function chooseBossAttack(b, p) {
  b.actionCount++;
  if (b.phase === 2 && b.actionCount % 3 === 0) {
    b.state = 'dash_swarm'; b.stateT = 1.05;
    b.dashDir = p.x >= b.x ? 1 : -1;
    b.facing = b.dashDir;
    AudioSys.dash();
    return;
  }
  b.nextAttack = b.actionCount % 2 === 1 ? (b.id === 'vexis' ? 'orbs' : 'cleave') : (b.id === 'vexis' ? 'cleave' : 'orbs');
  b.state = 'tele_out'; b.stateT = 0.34;
}

// === PROJECTILES ===
function updateProjectiles(dt) {
  const p = state.player;
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.life -= dt;
    pr.animT = (pr.animT || 0) + dt;
    if (pr.type === 'arcane_bolt' && Math.random() < 0.8) {
      spawnParticles(pr.x - pr.facing * 24, pr.y + (Math.random() - 0.5) * 14, 1, pr.sprite === 'bolt_amber' ? '#ffca64' : '#c084ff', 20, 60, 0.2, 0, 3);
    } else if (pr.type === 'ultra_blade') {
      const prog = Math.min(1, Math.max(0, 1 - pr.life / Math.max(0.01, pr.maxLife || 0.80)));
      const launchScale = 0.44 + 0.56 * Math.min(1, prog * 5.0);
      const rad = (pr.radius || 124) * launchScale * (1.0 + prog * 0.14);
      const a0 = pr.a0 ?? -1.52, a1 = pr.a1 ?? 1.52;
      const sx = pr.sx ?? 1, sy = pr.sy ?? 1, rot = pr.rot ?? 0;
      const cr = Math.cos(rot), sr = Math.sin(rot);
      const count = pr.style === 'full' ? 4 : 3;
      for (let k = 0; k < count; k++) {
        const ang = a0 + (a1 - a0) * Math.random();
        const lx = (pr.cx || -12) + Math.cos(ang) * rad * sx;
        const ly = (pr.cy || 0) + Math.sin(ang) * rad * sy;
        const rx = lx * cr - ly * sr;
        const ry = lx * sr + ly * cr;
        const px = pr.x + pr.facing * rx;
        const py = pr.y + ry;
        const col = Math.random() < 0.52 ? '#ffffff' : (Math.random() < 0.7 ? (pr.mid || '#98eaff') : (pr.outer || '#64beff'));
        spawnParticles(px, py, 1, col, 22, 110, 0.26, -18, 2.9);
      }
    } else if ((pr.type === 'fireball' || pr.type === 'hellfire') && Math.random() < 0.95) {
      const col = pr.type === 'hellfire' ? (Math.random() < 0.5 ? '#ff5ed0' : '#ffae38') : (Math.random() < 0.5 ? '#ff9824' : '#ffe868');
      spawnParticles(pr.x - pr.facing * 32, pr.y + (Math.random() - 0.5) * 24, 2, col, 30, 95, 0.32, -55, pr.type === 'hellfire' ? 4 : 3);
    }
    const triggerBlast = (bx, by, rad, dmg, isBig) => {
      AudioSys.explode(isBig);
      state.shake = Math.max(state.shake, isBig ? 12 : 7.5);
      spawnSpark(bx, by, isBig ? '#ff64cc' : '#ff9820', isBig ? 68 : 48);
      spawnParticles(bx, by, isBig ? 30 : 18, isBig ? '#ff56b8' : '#ff8c20', 80, isBig ? 340 : 230, isBig ? 0.62 : 0.45, 180, isBig ? 4.5 : 3.5);
      spawnParticles(bx, by, isBig ? 16 : 10, '#fff2aa', 60, 200, 0.38, -40, 3);
      for (const eo of state.roomEnemies) {
        if (eo.alive && Math.hypot(eo.x - bx, (eo.y - eo.h * 0.5) - by) < rad) {
          damageEnemy(eo, Math.round(dmg * 0.52), eo.x >= bx ? 1 : -1, isBig);
        }
      }
      const b0 = state.boss;
      if (b0 && b0.state !== 'dead' && b0.alpha > 0.35 && Math.hypot(b0.x - bx, (b0.y - 80) - by) < rad + 26) {
        damageBoss(Math.round(dmg * 0.32), b0.x >= bx ? 1 : -1, isBig);
      }
    };
    const hitsUltraArc = (tx, ty, halfW, halfH) => {
      const prog = Math.min(1, Math.max(0, 1 - pr.life / Math.max(0.01, pr.maxLife || 0.80)));
      const launchScale = 0.44 + 0.56 * Math.min(1, prog * 5.0);
      const rad = (pr.radius || 124) * launchScale * (1.0 + prog * 0.14);
      const thick = pr.thick || 48;
      const sx = pr.sx ?? 1;
      const sy = pr.sy ?? 1;
      const rot = pr.rot ?? 0;
      const dxWorld = (tx - pr.x) * pr.facing;
      const dyWorld = ty - pr.y;
      const cr = Math.cos(-rot), sr = Math.sin(-rot);
      const lx = dxWorld * cr - dyWorld * sr - (pr.cx || -12);
      const ly = dxWorld * sr + dyWorld * cr - (pr.cy || 0);
      const edist = Math.hypot(lx / sx, ly / sy);
      const targetR = Math.max(halfW / sx, halfH / sy);
      const innerR = Math.max(10, rad - Math.max(42, thick * 1.1) - targetR);
      const outerR = rad + thick * 0.72 + targetR;
      if (edist < innerR || edist > outerR || lx < -halfW - 18) return false;
      const a0 = pr.a0 ?? -1.52, a1 = pr.a1 ?? 1.52;
      const minA = Math.min(a0, a1), maxA = Math.max(a0, a1);
      const minY = Math.sin(minA) * rad * sy - halfH - thick * 0.45;
      const maxY = Math.sin(maxA) * rad * sy + halfH + thick * 0.45;
      return ly >= minY && ly <= maxY;
    };
    if (pr.fromPlayer) {
      const isWave = pr.type === 'ultra_blade';
      for (const c of state.roomCandles) {
        const hitC = isWave ? hitsUltraArc(c.x, c.y - 16, 16, 18) : (Math.hypot(pr.x - c.x, pr.y - (c.y - 16)) < 28);
        if (c.alive && hitC) {
          c.alive = false; AudioSys.hit(false);
          spawnSpark(c.x, c.y - 14, isWave ? '#b8f2ff' : '#ffb64f', 22);
          dropLoot(c.x, c.y, c.drop, c.drop === 'ruby' ? 2 : 1);
        }
      }
      for (const e of state.roomEnemies) {
        if (!e.alive || pr.hitSet.has(e)) continue;
        const hitE = isWave
          ? hitsUltraArc(e.x, e.y - e.h * 0.5, e.w * 0.5, e.h * 0.5)
          : (Math.abs(pr.x - e.x) < e.w * 0.72 + (pr.explodeRadius ? 12 : 0) && Math.abs(pr.y - (e.y - e.h * 0.5)) < e.h * 0.58 + (pr.explodeRadius ? 12 : 0));
        if (hitE) {
          pr.hitSet.add(e); pr.hits--;
          damageEnemy(e, pr.dmg, pr.facing, true);
          spawnSpark(e.x, e.y - e.h * 0.5, isWave ? '#a6eeff' : pr.type === 'hellfire' ? '#ff64cc' : pr.type === 'fireball' ? '#ff9c28' : '#c486ff', pr.type === 'hellfire' ? 54 : 38);
          if (pr.explodeRadius) triggerBlast(pr.x, pr.y, pr.explodeRadius, pr.dmg, pr.type === 'hellfire');
          if (pr.hits <= 0) pr.life = 0;
        }
      }
      const b = state.boss;
      if (b && b.state !== 'dead' && b.alpha > 0.35 && !pr.hitSet.has(b)) {
        const hitB = isWave
          ? hitsUltraArc(b.x, b.y - 80, 52, 84)
          : (Math.abs(pr.x - b.x) < 54 && Math.abs(pr.y - (b.y - 80)) < 90);
        if (hitB) {
          pr.hitSet.add(b); pr.hits = 0; pr.life = 0;
          damageBoss(pr.dmg, pr.facing, true);
          spawnSpark(b.x, b.y - 80, isWave ? '#c8f6ff' : pr.type === 'hellfire' ? '#ff64cc' : pr.type === 'fireball' ? '#ff9c28' : '#c486ff', pr.type === 'hellfire' ? 62 : 44);
          if (pr.explodeRadius) triggerBlast(pr.x, pr.y, pr.explodeRadius, pr.dmg, pr.type === 'hellfire');
        }
      }
    } else {
      const pTargetY = p.crouching ? p.y - 22 : p.y - 36;
      if (!p.dead && Math.hypot(pr.x - p.x, pr.y - pTargetY) < (pr.r || 10) + (p.crouching ? 12 : 18)) {
        hurtPlayer(pr.dmg, pr.x);
        pr.life = 0;
      }
    }
    const offPad = pr.type === 'ultra_blade' ? (pr.radius || 124) + 120 : 80;
    if (pr.life <= 0 || pr.x < -offPad || pr.x > W + offPad || pr.y < -offPad || pr.y > H + offPad) {
      state.projectiles.splice(i, 1);
    }
  }
}

// === PICKUPS & VFX ===
function updatePickups(dt) {
  const p = state.player;
  const groundY = groundYForRoom(state.roomId);
  for (let i = state.pickups.length - 1; i >= 0; i--) {
    const pk = state.pickups[i];
    pk.life -= dt; pk.bob += dt * 5;
    pk.vy += 900 * dt;
    pk.x = Math.max(36, Math.min(W - 36, pk.x + pk.vx * dt));
    pk.y += pk.vy * dt;
    if (pk.y >= groundY - 12) {
      pk.y = groundY - 12; pk.vy *= -0.35; pk.vx *= 0.6;
      if (Math.abs(pk.vy) < 25) pk.vy = 0;
    }
    if (!p.dead && Math.hypot(pk.x - p.x, pk.y - (p.y - 28)) < 38) {
      if (pk.kind === 'ruby') {
        const val = 5 + Math.floor(Math.random() * 8);
        p.gems += val; AudioSys.gem();
        spawnText(pk.x, pk.y - 14, `+${val}`, '#ff8095', 0.85);
      } else if (pk.kind === 'hp') {
        const amt = 36; p.hp = Math.min(p.maxHp, p.hp + amt);
        AudioSys.heal(); spawnText(pk.x, pk.y - 14, `+${amt} HP`, '#ff94aa', 0.9);
      } else if (pk.kind === 'mp') {
        const amt = 28; p.mp = Math.min(p.maxMp, p.mp + amt);
        AudioSys.gem(); spawnText(pk.x, pk.y - 14, `+${amt} MP`, '#78b8ff', 0.9);
      } else {
        p.potions++; AudioSys.heal(); spawnText(pk.x, pk.y - 14, '+1 Potion', '#ffe08a', 0.95);
      }
      state.pickups.splice(i, 1);
    } else if (pk.life <= 0) state.pickups.splice(i, 1);
  }
}

function updateParticles(dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life -= dt; pt.vy += pt.grav * dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.sparks.length - 1; i >= 0; i--) {
    state.sparks[i].life -= dt;
    if (state.sparks[i].life <= 0) state.sparks.splice(i, 1);
  }
  for (let i = state.slashes.length - 1; i >= 0; i--) {
    state.slashes[i].life -= dt;
    if (state.slashes[i].life <= 0) state.slashes.splice(i, 1);
  }
  for (let i = state.afterimages.length - 1; i >= 0; i--) {
    state.afterimages[i].life -= dt;
    if (state.afterimages[i].life <= 0) state.afterimages.splice(i, 1);
  }
  for (let i = state.floatTexts.length - 1; i >= 0; i--) {
    const ft = state.floatTexts[i];
    ft.life -= dt; ft.y += ft.vy * dt; ft.vy *= 0.92;
    if (ft.life <= 0) state.floatTexts.splice(i, 1);
  }
}

// === RENDER ===
function render() {
  const cin = state.phase === 'cinematic' ? state.cinematic : null;
  const p = state.player;
  ctx.save();
  if (state.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake * 0.7);
  }
  if (cin && cin.zoom > 1.001) {
    const z = cin.zoom;
    const fx = Math.max(W / (2 * z), Math.min(W - W / (2 * z), p.x));
    const fy = Math.max(H / (2 * z), Math.min(H - H / (2 * z), p.y - 52));
    ctx.translate(W / 2, H / 2);
    ctx.scale(z, z);
    ctx.translate(-fx, -fy);
  }
  const rm = ROOMS[state.roomId];
  const groundY = groundYForRoom(rm.id);
  const bgImg = assets.bgs[rm.bg];
  if (bgImg) ctx.drawImage(bgImg, 0, 0, W, H);
  else { ctx.fillStyle = '#121024'; ctx.fillRect(0, 0, W, H); }

  // Dynamic Biome Ambient Layers (animated clocktower gears, torchlight glows, mist)
  if (rm.bg === 'clocktower') drawClockworkAmbience();
  for (const [tx, ty] of (rm.torches || [])) {
    const fl = 0.85 + Math.sin(state.time * 9 + tx * 0.1) * 0.08 + Math.sin(state.time * 17 + ty) * 0.05;
    const g = ctx.createRadialGradient(tx, ty, 6, tx, ty, 120 * fl);
    g.addColorStop(0, rm.bg === 'library' ? 'rgba(200, 148, 255, 0.22)' : 'rgba(255, 196, 98, 0.24)');
    g.addColorStop(0.5, rm.bg === 'library' ? 'rgba(130, 68, 230, 0.10)' : 'rgba(255, 120, 42, 0.10)');
    g.addColorStop(1, 'rgba(255, 80, 20, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(tx - 140, ty - 140, 280, 280);
  }

  const mistG = ctx.createLinearGradient(0, groundY - 48, 0, groundY + 14);
  mistG.addColorStop(0, 'rgba(130, 118, 170, 0)');
  mistG.addColorStop(0.65, 'rgba(148, 134, 186, 0.14)');
  mistG.addColorStop(1, 'rgba(16, 14, 28, 0.24)');
  ctx.fillStyle = mistG;
  ctx.fillRect(0, groundY - 48, W, 62);

  for (const pl of (rm.platforms || [])) drawStonePlatform(pl.x, pl.y, pl.w, rm.bg);
  drawExitMarkers(rm);
  if (rm.altar) drawSaveAltar(rm.altar.x, groundY);
  for (const c of state.roomCandles) if (c.alive) drawCandle(c);
  if (rm.relic && !state.collectedRelics[rm.relic.id]) drawRelic(rm.relic);
  for (const pk of state.pickups) drawPickup(pk);

  // Darken surroundings into cosmic void during Ultra Instinct transformation
  if (cin) {
    const voidAlpha = cin.t < 1.2 ? (cin.t / 1.2) * 0.72
      : cin.t < 3.4 ? 0.72 + ((c_clamp((cin.t - 1.2) / 2.2)) * 0.14)
      : cin.t < 5.3 ? 0.62
      : 0.62 * Math.max(0, 1 - (cin.t - 5.3) / 0.9);
    ctx.fillStyle = `rgba(6, 7, 22, ${voidAlpha.toFixed(3)})`;
    ctx.fillRect(-120, -120, W + 240, H + 240);
    drawCinematicBehindHero(cin, p);
  }

  // Translucent multi-ghost afterimages behind active entities
  for (const ai of state.afterimages) {
    const a = (ai.life / ai.maxLife) * ai.alpha;
    drawAnim30(ctx, ai.entityKey, ai.stateKey, ai.animT, ai.x, ai.y, ai.facing, ai.scale, {
      alpha: a,
      tint: ai.awakened ? 'brightness(1.7) hue-rotate(175deg) saturate(1.8)' : 'brightness(1.5) sepia(1) hue-rotate(225deg) saturate(3)',
      awakened: !!ai.awakened,
    });
  }

  for (const e of state.roomEnemies) if (e.alive) drawEnemy(e);
  if (state.boss) drawBoss(state.boss);
  drawPlayer(state.player);
  if (cin) drawCinematicFrontHero(cin, p);
  for (const pr of state.projectiles) drawProjectile(pr);
  drawSlashesAndSparks();

  // Moonlit dust / Crimson rose petals
  const isPetals = rm.bg === 'courtyard' || rm.bg === 'bridge';
  for (const m of state.dustMotes) {
    if (isPetals && m.petal) {
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.phase);
      ctx.fillStyle = 'rgba(218, 52, 92, 0.78)';
      ctx.fillRect(-3, -1.5, 6, 3);
      ctx.restore();
    } else {
      ctx.globalAlpha = m.a * (0.6 + 0.4 * Math.sin(state.time * 2 + m.x));
      ctx.fillStyle = rm.bg === 'library' ? 'rgba(210, 178, 255, 0.72)' : 'rgba(248, 224, 238, 0.65)';
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  for (const ft of state.floatTexts) {
    const a = Math.min(1, ft.life / (ft.maxLife * 0.4));
    ctx.save(); ctx.globalAlpha = a;
    ctx.font = `bold ${Math.round(17 * ft.scale)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#09060e'; ctx.fillText(ft.text, ft.x + 1.5, ft.y + 1.5);
    ctx.fillStyle = ft.color; ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }
  ctx.restore();

  // Vignette
  const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.34, W / 2, H / 2, W * 0.64);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(5,3,12,0.48)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  if (cin) {
    drawCinematicScreenOverlay(cin);
  } else if (state.phase === 'dialogue' && state.dialogue) {
    drawBossDialogue(state.dialogue);
  } else if (state.phase !== 'title') {
    drawHUD();
    if (state.boss && state.boss.state !== 'dead') drawBossBar(state.boss);
    if (state.bark && state.bark.timer > 0) drawBark(state.bark);
    if (state.banner && state.banner.timer > 0) drawBanner(state.banner);
    if (state.toast && state.toast.timer > 0) drawToast(state.toast);
  }

  if (state.fadeAlpha > 0.01) {
    ctx.fillStyle = `rgba(6, 4, 12, ${state.fadeAlpha})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function c_clamp(v) { return Math.max(0, Math.min(1, v)); }

function drawCinematicBehindHero(cin, p) {
  const cx = p.x, cy = p.y - 42;
  // Galaxy/cosmic floor nebula ring beneath hero
  const nebStr = cin.t < 1.2 ? cin.t / 1.2 : cin.t < 5.3 ? 1 : Math.max(0, 1 - (cin.t - 5.3) / 0.9);
  const nebR = cin.t >= 3.4 ? 175 + Math.sin(cin.t * 5) * 10 : 75 + cin.t * 36;
  const ng = ctx.createRadialGradient(cx, p.y - 4, 6, cx, p.y - 4, nebR);
  ng.addColorStop(0, `rgba(218, 246, 255, ${0.42 * nebStr})`);
  ng.addColorStop(0.42, `rgba(92, 186, 255, ${0.26 * nebStr})`);
  ng.addColorStop(0.75, `rgba(148, 96, 255, ${0.14 * nebStr})`);
  ng.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ng;
  ctx.beginPath(); ctx.ellipse(cx, p.y - 4, nebR, nebR * 0.34, 0, 0, Math.PI * 2); ctx.fill();

  // Rising iridescent Ultra Instinct sky pillar during power eruption
  if (cin.t >= 1.35 && cin.t <= 5.6) {
    const pillarEnv = cin.t < 1.85 ? (cin.t - 1.35) / 0.5
      : cin.t < 3.4 ? 1.0
      : cin.t < 4.5 ? 1.15 - (cin.t - 3.4) * 0.25
      : Math.max(0, 1 - (cin.t - 4.5) / 1.1);
    const halfW = (cin.t >= 3.4 ? 86 : 44 + ((cin.t - 1.35) / 2.05) * 40) + Math.sin(cin.t * 28) * 6;
    const pg = ctx.createLinearGradient(cx - halfW, 0, cx + halfW, 0);
    pg.addColorStop(0, 'rgba(130, 92, 255, 0)');
    pg.addColorStop(0.22, `rgba(98, 198, 255, ${0.28 * pillarEnv})`);
    pg.addColorStop(0.5, `rgba(244, 252, 255, ${0.62 * pillarEnv})`);
    pg.addColorStop(0.78, `rgba(98, 198, 255, ${0.28 * pillarEnv})`);
    pg.addColorStop(1, 'rgba(130, 92, 255, 0)');
    ctx.fillStyle = pg;
    ctx.fillRect(cx - halfW, -80, halfW * 2, p.y + 90);
  }

  // Weightless floating stone debris & rising silver flame tongues
  for (const pb of cin.pebbles) {
    ctx.save();
    ctx.translate(cx + pb.ox, p.y - 6 + pb.yOff);
    ctx.rotate(pb.rot);
    ctx.fillStyle = 'rgba(168, 186, 224, 0.72)';
    ctx.fillRect(-pb.sz * 0.5, -pb.sz * 0.5, pb.sz, pb.sz * 0.75);
    ctx.restore();
  }

  // Swirling inward/outward astral energy motes
  for (const m of cin.inwardMotes) {
    const mx = cx + Math.cos(m.ang) * m.dist;
    const my = cy + Math.sin(m.ang) * (m.dist * 0.58);
    ctx.fillStyle = m.hue < 0.5 ? 'rgba(232, 248, 255, 0.85)' : 'rgba(128, 214, 255, 0.78)';
    ctx.beginPath(); ctx.arc(mx, my, m.size, 0, Math.PI * 2); ctx.fill();
  }
}

function drawCinematicFrontHero(cin, p) {
  const cx = p.x, cy = p.y - 42;
  // Concentric shockwave rings (inward compression & outward burst)
  for (const sr of cin.shockRings) {
    ctx.save();
    ctx.strokeStyle = sr.col;
    ctx.globalAlpha = Math.max(0, Math.min(1, sr.alpha));
    ctx.lineWidth = sr.inward ? 2.5 : 4.2;
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(2, sr.r), 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  // Crackling silver-cyan lightning arcs
  for (const arc of cin.arcs) {
    const a = Math.max(0, arc.life / arc.maxLife);
    ctx.save();
    ctx.strokeStyle = arc.col;
    ctx.globalAlpha = a;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    arc.pts.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
    ctx.stroke();
    ctx.restore();
  }
}

function drawCinematicScreenOverlay(cin) {
  // Blinding cosmic starburst white flash at awakening apex (t = 3.40s)
  if (cin.flashAlpha > 0.01) {
    ctx.fillStyle = `rgba(240, 250, 255, ${cin.flashAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }
  // Dramatic Cinema Letterbox Bars
  const barH = cin.t < 0.45 ? 52 * (cin.t / 0.45)
    : cin.t > 5.4 ? 52 * Math.max(0, 1 - (cin.t - 5.4) / 0.8)
    : 52;
  ctx.fillStyle = '#04050d';
  ctx.fillRect(0, 0, W, barH);
  ctx.fillRect(0, H - barH, W, barH);
  ctx.strokeStyle = 'rgba(176, 224, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, barH); ctx.lineTo(W, barH);
  ctx.moveTo(0, H - barH); ctx.lineTo(W, H - barH);
  ctx.stroke();

  // Whispered inner caption progression
  ctx.save();
  ctx.textAlign = 'center';
  if (cin.t > 0.45 && cin.t < 3.25) {
    const a = cin.t < 0.9 ? (cin.t - 0.45) / 0.45 : cin.t > 2.8 ? (3.25 - cin.t) / 0.45 : 1;
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.font = 'italic 16px Georgia, serif';
    ctx.fillStyle = '#cbeaff';
    ctx.fillText('All seven astral crystals resonate within the void...', W / 2, H - 18);
  } else if (cin.t >= 3.65 && cin.t < 6.0) {
    const a = cin.t < 4.1 ? (cin.t - 3.65) / 0.45 : cin.t > 5.5 ? (6.0 - cin.t) / 0.5 : 1;
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.font = 'bold 24px Georgia, serif';
    ctx.fillStyle = '#f2faff';
    ctx.fillText('MASTERED ULTRA ASCENSION', W / 2, 34);
    ctx.font = '13px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = '#a8dcff';
    ctx.fillText('Hair Awakened to Radiant Silver · Astral Heat Aura & Autonomous Grace', W / 2, H - 18);
  }
  if (cin.t > 1.25 && cin.t < 5.6) {
    ctx.globalAlpha = 0.65;
    ctx.textAlign = 'right';
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = '#9bb8d8';
    ctx.fillText('Space / Enter to Skip', W - 20, H - 18);
  }
  ctx.restore();
}

function drawClockworkAmbience() {
  // Subtle translucent rotating brass halo ring behind clock face
  ctx.save();
  ctx.translate(W / 2, 198);
  ctx.rotate(state.time * 0.16);
  ctx.strokeStyle = 'rgba(244, 198, 102, 0.18)';
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 10]);
  ctx.beginPath(); ctx.arc(0, 0, 104, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function drawStonePlatform(x, y, w, bg = 'cathedral') {
  const spr = getPlatformSprite(bg, w);
  ctx.drawImage(spr, Math.round(x - 8), Math.round(y - 4));
}

function drawExitSconceGlow(x, y, glowRgb, boss = false, rad = 42) {
  const fl = 0.86 + Math.sin(state.time * 8 + x * 0.13) * 0.09 + Math.sin(state.time * 15 + y) * 0.05;
  const col = boss ? '255,58,98' : glowRgb;
  const rg = ctx.createRadialGradient(x, y, 2, x, y, rad * fl);
  rg.addColorStop(0, `rgba(${col}, ${(boss ? 0.52 : 0.34) * fl})`);
  rg.addColorStop(1, `rgba(${col}, 0)`);
  ctx.fillStyle = rg;
  ctx.beginPath(); ctx.arc(x, y, rad * fl, 0, Math.PI * 2); ctx.fill();
}

function drawSconceFlame(x, y, glowRgb, boss = false, rad = 36) {
  const fl = 0.84 + 0.16 * Math.sin(state.time * 14 + x * 0.2);
  drawExitSconceGlow(x, y, glowRgb, boss, rad);
  ctx.fillStyle = boss ? '#ff3a66' : '#ff9b34';
  ctx.beginPath(); ctx.ellipse(x, y, 3.2, 6.4 * fl, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = boss ? '#ffd0dc' : '#fff3b8';
  ctx.beginPath(); ctx.ellipse(x, y + 1, 1.5, 3.2 * fl, 0, 0, Math.PI * 2); ctx.fill();
}

function drawExitPlaque(x, y, text, boss = false, pal, highlight = false) {
  if (!text) return;
  const pulse = 0.76 + 0.24 * Math.sin(state.time * 3.2);
  ctx.save();
  ctx.font = 'bold 9px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  const tw = ctx.measureText(text).width;
  const pw = tw + 12, ph = 14;
  ctx.fillStyle = boss ? 'rgba(38, 8, 18, 0.86)' : (highlight ? 'rgba(18, 14, 30, 0.86)' : 'rgba(10, 9, 20, 0.62)');
  ctx.fillRect(x - pw / 2, y - ph + 4, pw, ph);
  ctx.strokeStyle = boss ? `rgba(255, 92, 128, ${0.88 * pulse})` : (highlight ? `${pal.trim}ee` : `${pal.trim}66`);
  ctx.lineWidth = 1;
  ctx.strokeRect(x - pw / 2, y - ph + 4, pw, ph);
  ctx.fillStyle = boss ? '#ffb4c8' : (highlight ? '#fff4d4' : '#ded2b8');
  ctx.fillText(text, x, y + 1);
  ctx.restore();
}

// Textured pixel-art UP path: suspended gothic balustrade + ceiling vault chains + timber/iron castle ladder
function drawUpBalconyLadder(rm, ex, pal) {
  const cx = Math.round(ex.x + ex.w / 2);
  const groundY = groundYForRoom(rm.id);
  let footY = ex.footY || groundY;
  if (!ex.footY) {
    for (const pl of (rm.platforms || [])) {
      if (cx >= pl.x - 10 && cx <= pl.x + pl.w + 10 && pl.y < footY && pl.y >= 160) footY = pl.y;
    }
  }
  const boss = !!ex.bossDoor;
  const glowRgb = boss ? '255,58,98' : pal.glow;
  const pNear = state.player && Math.abs(state.player.x - cx) < ex.w / 2 + 28 && state.player.y <= footY + 24;
  const balPl = (rm.platforms || []).find(pl => cx >= pl.x - 4 && cx <= pl.x + pl.w + 4 && Math.abs(pl.y - footY) <= 6);

  ctx.save();
  // Soft shaft of upper-level moonlight streaming through the belfry vault
  const pulse = 0.84 + 0.16 * Math.sin(state.time * 2.4);
  const beam = ctx.createLinearGradient(cx, 0, cx, footY);
  beam.addColorStop(0, `rgba(${glowRgb}, ${(boss ? 0.28 : 0.18) * pulse})`);
  beam.addColorStop(0.6, `rgba(${glowRgb}, ${(boss ? 0.08 : 0.05) * pulse})`);
  beam.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(cx - 34, 0);
  ctx.lineTo(cx + 34, 0);
  ctx.lineTo(cx + 58, footY);
  ctx.lineTo(cx - 58, footY);
  ctx.closePath();
  ctx.fill();

  // Balustrade sitting flush on the balcony platform with gap aligned to ladder cx
  if (balPl) {
    const balSpr = getBalustradeSprite(rm.bg, balPl.w, 46, cx - balPl.x);
    ctx.drawImage(balSpr, Math.round(balPl.x), Math.round(balPl.y - 36));
  }

  // Pixel-art ceiling belfry arch, suspension chains & timber/iron ladder
  const upSpr = getUpPortalSprite(rm.bg, footY, boss);
  ctx.drawImage(upSpr, Math.round(cx - upSpr.width / 2), 0);

  // Subtle rising dust motes in the vault shaft
  ctx.fillStyle = boss ? 'rgba(255,140,170,0.55)' : `rgba(${glowRgb},0.48)`;
  for (let i = 0; i < 5; i++) {
    const t = ((state.time * 0.22 + i * 0.19) % 1);
    const mx = cx + Math.sin(state.time * 1.4 + i * 2.1) * 20;
    const my = footY - t * (footY - 16);
    ctx.globalAlpha = Math.sin(t * Math.PI) * 0.6;
    ctx.fillRect(Math.round(mx), Math.round(my), 2, 2);
  }
  ctx.globalAlpha = 1;

  if (boss) {
    drawSconceFlame(cx - 58, 36, glowRgb, true, 38);
    drawSconceFlame(cx + 58, 36, glowRgb, true, 38);
  }
  ctx.restore();

  if (boss) {
    drawExitPlaque(cx, 48, `▲ ${ex.bossName} [W]`, true, pal, true);
  } else if (pNear) {
    drawExitPlaque(cx, footY - 46, '▲ CLIMB [W]', false, pal, true);
  } else {
    drawExitPlaque(cx, 48, '▲ UP', false, pal, false);
  }
}

// Textured pixel-art DOWN path: flush beveled floor apron + vaulted brick sewer culvert + swung-open iron grate
function drawDownSewerGrate(rm, ex, pal) {
  const cx = Math.round(ex.x + ex.w / 2);
  const groundY = groundYForRoom(rm.id);
  const boss = !!ex.bossDoor;
  const glowRgb = boss ? '255,58,98' : pal.mist;
  const pitH = H - groundY;
  const pNear = state.player && Math.abs(state.player.x - cx) < ex.w / 2 + 28 && state.player.y >= groundY - 22;

  ctx.save();
  const dnSpr = getDownPortalSprite(rm.bg, pitH, boss);
  const drawX = Math.round(cx - dnSpr.width / 2);
  const drawY = Math.round(groundY - 54);
  ctx.drawImage(dnSpr, drawX, drawY);

  // Subtle damp subterranean mist glow rising out of the sewer shaft
  const pulse = 0.78 + 0.22 * Math.sin(state.time * 2.5);
  const fog = ctx.createLinearGradient(0, H, 0, groundY - 12);
  fog.addColorStop(0, `rgba(${glowRgb}, ${0.34 * pulse})`);
  fog.addColorStop(0.6, `rgba(${glowRgb}, ${0.10 * pulse})`);
  fog.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fog;
  ctx.fillRect(cx - 40, groundY - 12, 80, pitH + 12);

  // Animated water drips falling inside the culvert
  ctx.fillStyle = boss ? 'rgba(255,100,130,0.72)' : `rgba(${glowRgb},0.72)`;
  for (let d = 0; d < 2; d++) {
    const dt = (state.time * 1.15 + d * 0.52) % 1;
    const dx = cx - 26 + d * 52;
    const dy = groundY + 4 + dt * dt * Math.max(20, pitH - 12);
    ctx.fillRect(dx, dy, 2, 5);
  }
  ctx.fillStyle = `rgba(${glowRgb}, ${0.26 + 0.12 * Math.sin(state.time * 4)})`;
  ctx.fillRect(cx - 32, H - 4, 64, 2);
  ctx.restore();

  if (boss) {
    drawExitPlaque(cx, groundY - 22, `▼ ${ex.bossName} [S]`, true, pal, true);
  } else if (pNear) {
    drawExitPlaque(cx, groundY - 22, '▼ SEWER [S]', false, pal, true);
  } else {
    drawExitPlaque(cx, groundY - 20, '▼ DOWN', false, pal, false);
  }
}

// Textured pixel-art LEFT / RIGHT path: gothic stone quoin arch portal + stepped shadowed tunnel + raised portcullis + sconce
function drawSidePortal(rm, ex, side, pal) {
  const groundY = groundYForRoom(rm.id);
  const isRight = side === 'right';
  const boss = !!ex.bossDoor;
  const glowRgb = boss ? '255,54,96' : pal.glow;
  const spr = getSidePortalSprite(rm.bg, side, boss);
  const drawX = isRight ? W - spr.width : 0;
  const drawY = Math.round(groundY - spr.height + 6);

  ctx.save();
  // Soft atmospheric spill into the room from the adjacent corridor
  const spillW = boss ? 120 : 88;
  const pulse = 0.84 + 0.16 * Math.sin(state.time * (boss ? 3.8 : 2.3));
  const xEdge = isRight ? W - 40 : 40;
  const spill = ctx.createLinearGradient(xEdge, 0, isRight ? xEdge - spillW : xEdge + spillW, 0);
  spill.addColorStop(0, `rgba(${glowRgb}, ${(boss ? 0.28 : 0.16) * pulse})`);
  spill.addColorStop(0.55, `rgba(${glowRgb}, ${(boss ? 0.08 : 0.04) * pulse})`);
  spill.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = spill;
  ctx.fillRect(isRight ? xEdge - spillW : xEdge, groundY - 154, spillW, 154);

  // Cached pixel-art gothic stone portal archway
  ctx.drawImage(spr, drawX, drawY);

  // Animated flame atop the carved wrought-iron wall sconce
  const flameX = isRight ? W - 55 : 55;
  const flameY = drawY + 95;
  drawSconceFlame(flameX, flameY, glowRgb, boss, boss ? 44 : 34);

  // Subtle diegetic chevron pulsing inside the shadowed corridor opening
  const bob = Math.sin(state.time * 3.6) * 2.5;
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = boss ? `rgba(255,112,146,${0.75 + 0.25 * pulse})` : `rgba(240,224,186,${0.54 + 0.22 * pulse})`;
  ctx.fillText(isRight ? '›' : '‹', (isRight ? W - 18 : 18) + (isRight ? bob : -bob), groundY - 68);
  ctx.restore();

  if (boss) {
    drawExitPlaque(isRight ? W - 66 : 66, drawY - 4, `${isRight ? '❯' : '❮'} ${ex.bossName}`, true, pal, true);
  }
}

function drawExitMarkers(rm) {
  if (state.boss && state.boss.state !== 'dead') return;
  const pal = BIOME_ARCH[rm.bg] || BIOME_ARCH.cathedral;
  if (rm.exits.right) drawSidePortal(rm, rm.exits.right, 'right', pal);
  if (rm.exits.left)  drawSidePortal(rm, rm.exits.left, 'left', pal);
  if (rm.exits.up)    drawUpBalconyLadder(rm, rm.exits.up, pal);
  if (rm.exits.down)  drawDownSewerGrate(rm, rm.exits.down, pal);
}

function drawSaveAltar(x, y) {
  const glow = 0.7 + 0.3 * Math.sin(state.time * 3.5);
  const g = ctx.createRadialGradient(x, y - 48, 8, x, y - 48, 92 * glow);
  g.addColorStop(0, 'rgba(255, 226, 138, 0.42)');
  g.addColorStop(1, 'rgba(255, 190, 90, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - 100, y - 140, 200, 160);
  ctx.fillStyle = '#4e4b64'; ctx.fillRect(x - 26, y - 28, 52, 28);
  ctx.fillStyle = '#8b86a8'; ctx.fillRect(x - 30, y - 32, 60, 6);
  // Animated multi-frame golden pixel crystal (no static rotated square!)
  drawAnim30(ctx, 'relic_gold', 'loop', state.time, x, y - 44, 1, 1.08);
  ctx.font = 'bold 11px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe4a0';
  ctx.fillText('[E] RESTORE & SAVE', x, y - 96);
}

function drawCandle(c) {
  const x = c.x, y = c.y;
  ctx.fillStyle = '#252130'; ctx.fillRect(x - 2, y - 22, 4, 34);
  ctx.fillStyle = '#a8844c'; ctx.fillRect(x - 7, y - 22, 14, 4);
  const fl = 0.8 + 0.25 * Math.sin(state.time * 14 + c.phase);
  const g = ctx.createRadialGradient(x, y - 30, 1, x, y - 30, 28 * fl);
  g.addColorStop(0, 'rgba(255, 224, 120, 0.55)');
  g.addColorStop(1, 'rgba(255, 110, 20, 0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 30, 28 * fl, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff9929'; ctx.beginPath(); ctx.ellipse(x, y - 30, 4.5, 9 * fl, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3b8'; ctx.beginPath(); ctx.ellipse(x, y - 28, 2.2, 4.5 * fl, 0, 0, Math.PI * 2); ctx.fill();
}

function drawRelic(r) {
  const g = ctx.createRadialGradient(r.x, r.y, 4, r.x, r.y, 48);
  g.addColorStop(0, 'rgba(186, 126, 255, 0.55)');
  g.addColorStop(1, 'rgba(140, 80, 255, 0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(r.x, r.y, 48, 0, Math.PI * 2); ctx.fill();
  // True multi-frame 30-FPS animated pixel-art relic crystal
  drawAnim30(ctx, r.sprite || 'relic_violet', 'loop', state.time, r.x, r.y + 18, 1, 1.15);
  ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#f8e6ff'; ctx.fillText(r.name, r.x, r.y - 32);
}

function drawPickup(pk) {
  const y = pk.y + Math.sin(pk.bob) * 2.5;
  ctx.save(); ctx.translate(pk.x, y);
  if (pk.kind === 'ruby') {
    ctx.fillStyle = '#ff2a4d';
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 0); ctx.lineTo(0, 8); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff9bb0'; ctx.fillRect(-2, -4, 2, 4);
  } else if (pk.kind === 'hp') {
    ctx.fillStyle = '#ff4464';
    ctx.beginPath(); ctx.arc(-4, -2, 4.5, 0, Math.PI * 2); ctx.arc(4, -2, 4.5, 0, Math.PI * 2);
    ctx.moveTo(-8, 0); ctx.lineTo(0, 9); ctx.lineTo(8, 0); ctx.fill();
  } else if (pk.kind === 'mp') {
    ctx.fillStyle = '#3898ff';
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(7, 0); ctx.lineTo(0, 8); ctx.lineTo(-7, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b8e2ff'; ctx.fillRect(-2, -4, 2, 4);
  } else {
    ctx.fillStyle = '#d4b26a'; ctx.fillRect(-3, -10, 6, 4);
    ctx.fillStyle = '#ff2e52'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffb8c6'; ctx.fillRect(-3, -3, 2, 4);
  }
  ctx.restore();
}

function drawPlayer(p) {
  const groundY = groundYForRoom(state.roomId);
  if (p.grounded || p.y > groundY - 140) {
    const shW = Math.max(12, 26 - (groundY - p.y) * 0.12);
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath(); ctx.ellipse(p.x, Math.min(groundY, p.y) + 1, shW, 5, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Dramatic soft standing spotlight during boss dialogue!
  if (state.phase === 'dialogue') {
    const sp = ctx.createRadialGradient(p.x, p.y - 42, 6, p.x, p.y - 42, 74);
    sp.addColorStop(0, 'rgba(130, 178, 255, 0.24)');
    sp.addColorStop(1, 'rgba(40, 80, 200, 0)');
    ctx.fillStyle = sp; ctx.beginPath(); ctx.arc(p.x, p.y - 42, 74, 0, Math.PI * 2); ctx.fill();
  }

  // RELIC VISUAL 1 — Crimson Heart: subtle pulsing rose-ruby vitality aura behind chest
  if (p.relics.hp_vessel && !p.dead) {
    const pulse = 0.72 + 0.28 * Math.sin(state.time * 3.6);
    const hg = ctx.createRadialGradient(p.x, p.y - 40, 4, p.x, p.y - 40, 38 * pulse);
    hg.addColorStop(0, 'rgba(255, 58, 96, 0.24)');
    hg.addColorStop(1, 'rgba(255, 30, 72, 0)');
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(p.x, p.y - 40, 38 * pulse, 0, Math.PI * 2); ctx.fill();
  }

  // RELIC VISUAL 2 — Shadow Signet: violet cloak shadow aura
  if (p.relics.void_dash && !p.dead) {
    const vg = ctx.createRadialGradient(p.x, p.y - 36, 4, p.x, p.y - 36, p.dashTimer > 0 ? 52 : 34);
    vg.addColorStop(0, p.dashTimer > 0 ? 'rgba(198, 108, 255, 0.45)' : 'rgba(148, 72, 240, 0.16)');
    vg.addColorStop(1, 'rgba(90, 20, 180, 0)');
    ctx.fillStyle = vg; ctx.beginPath(); ctx.arc(p.x, p.y - 36, p.dashTimer > 0 ? 52 : 34, 0, Math.PI * 2); ctx.fill();
  }

  // RELIC VISUAL 3 — Sapphire Chalice: orbiting sapphire mana motes (BACK half)
  const drawManaMotes = (front) => {
    if (!p.relics.mp_vessel || p.dead) return;
    for (let i = 0; i < 2; i++) {
      const ang = state.time * 2.8 + i * Math.PI;
      const isFront = Math.sin(ang) >= 0;
      if (isFront !== front) continue;
      const ox = p.x + Math.cos(ang) * 28;
      const oy = p.y - 42 + Math.sin(ang) * 9;
      ctx.fillStyle = 'rgba(72, 178, 255, 0.42)';
      ctx.beginPath(); ctx.arc(ox, oy, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c8f0ff';
      ctx.beginPath(); ctx.arc(ox, oy, 2.8, 0, Math.PI * 2); ctx.fill();
    }
  };

  // RELIC VISUAL 4 — Rose Rosary: orbiting crimson & gold energy orbs matching the sapphire orbs
  const drawRosaryOrbs = (front) => {
    if (!p.relics.rose_rosary || p.dead) return;
    for (let i = 0; i < 4; i++) {
      const ang = -state.time * 2.25 + i * (Math.PI / 2);
      const isFront = Math.sin(ang) >= 0;
      if (isFront !== front) continue;
      const ox = p.x + Math.cos(ang) * 33;
      const oy = p.y - 47 + Math.sin(ang) * 11 + Math.sin(state.time * 3.4 + i) * 2.2;
      const isRed = i % 2 === 0;
      ctx.fillStyle = isRed ? 'rgba(255, 58, 96, 0.42)' : 'rgba(255, 210, 72, 0.44)';
      ctx.beginPath(); ctx.arc(ox, oy, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = isRed ? '#ffd0de' : '#fff6c8';
      ctx.beginPath(); ctx.arc(ox, oy, 2.8, 0, Math.PI * 2); ctx.fill();
    }
  };

  drawManaMotes(false);
  drawRosaryOrbs(false);

  // RELIC VISUAL 5 — Shadow Wings: ONE SILKY-SMOOTH SPECTRAL BLUE BATWING FLAP on double jump!
  if (p.wingFlapT > 0 && !p.dead) {
    const dur = 0.50;
    const prog = Math.min(1, Math.max(0, 1 - p.wingFlapT / dur)); // 0 -> 1 single graceful downstroke
    // Smooth fade-in then long ethereal dissolve
    const env = prog < 0.14 ? (prog / 0.14) : Math.pow(1 - (prog - 0.14) / 0.86, 1.35);
    // Gentle physical wing root lift & settle across the single downstroke
    const liftY = Math.sin(prog * Math.PI) * -7;
    const wingScale = 0.94 + Math.sin(prog * Math.PI * 0.72) * 0.18;
    const wx = p.x - p.facing * 4;
    const wy = p.y - 46 + liftY;
    ctx.save();
    const wg = ctx.createRadialGradient(wx, wy, 6, wx, wy, 78 * wingScale);
    wg.addColorStop(0, `rgba(92, 212, 255, ${0.32 * env})`);
    wg.addColorStop(1, 'rgba(30, 110, 255, 0)');
    ctx.fillStyle = wg; ctx.beginPath(); ctx.arc(wx, wy, 78 * wingScale, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Crossfade cleanly across the 4 physical downstroke poses: raised [0] -> wide [1] -> arch [2] -> tucked [4]
    const flapSeq = [0, 1, 2, 4];
    const fPos = prog * (flapSeq.length - 1);
    const i0 = Math.min(flapSeq.length - 1, Math.floor(fPos));
    const i1 = Math.min(flapSeq.length - 1, i0 + 1);
    const blend = fPos - i0;
    drawFrame(ctx, 'blue_wings', flapSeq[i0], wx, wy, p.facing, wingScale, { alpha: 0.76 * env * (1 - blend * 0.82) });
    if (i1 !== i0 && blend > 0.05) {
      drawFrame(ctx, 'blue_wings', flapSeq[i1], wx, wy, p.facing, wingScale, { alpha: 0.76 * env * blend });
    }
  } else if (p.relics.double_jump && !p.grounded && !p.dead && p.jumpsLeft > 0) {
    // Calm faint spectral blue ready-shimmer behind shoulders (no twitching loop before double jump!)
    const aura = 0.16 + 0.05 * Math.sin(state.time * 5);
    const wg = ctx.createRadialGradient(p.x - p.facing * 4, p.y - 44, 4, p.x - p.facing * 4, p.y - 44, 34);
    wg.addColorStop(0, `rgba(92, 212, 255, ${aura})`);
    wg.addColorStop(1, 'rgba(30, 110, 255, 0)');
    ctx.fillStyle = wg; ctx.beginPath(); ctx.arc(p.x - p.facing * 4, p.y - 44, 34, 0, Math.PI * 2); ctx.fill();
  }

  // AWAKENED ULTRA INSTINCT DBZ SILVER-BLUE KI AURA & CRACKLING ELECTRICITY (back + front wrapping!)
  const cin = state.phase === 'cinematic' ? state.cinematic : null;
  const hairFlicker = cin && cin.t >= 2.15 && cin.t < 3.40 && Math.floor(cin.t * 20) % 2 === 0;
  const showAwakened = !!(p.awakened || hairFlicker);
  const showUltraAura = (p.awakened || (cin && cin.t >= 1.4)) && !p.dead;
  const heatBoost = cin && cin.t >= 1.4 && cin.t < 4.5 ? 1.45 : 1.0;
  const auraT = state.time;
  if (showUltraAura) {
    drawUltraAuraBack(ctx, p.x, p.y, auraT, {
      groundY: Math.min(groundY, p.y + 2),
      scale: 1.08,
      heatBoost,
    });
  }

  const blink = p.invuln > 0 && p.hurtTimer <= 0 && !p.dead && Math.floor(p.invuln * 18) % 2 === 0;
  let prog = null;
  if (p.anim === 'atk1' || p.anim === 'atk2' || p.anim === 'atk3' || p.anim === 'uppercut' || p.anim === 'crouch_slash' || p.anim === 'fsmash') {
    prog = Math.min(0.999, 1 - p.atkTimer / Math.max(0.01, p.atkDur));
  } else if (p.anim === 'spell') {
    prog = Math.min(0.999, 1 - p.spellTimer / 0.44);
  } else if (p.anim === 'jump') {
    prog = Math.min(0.999, Math.max(0, (p.vy + 600) / 1200));
  }
  drawAnim30(ctx, 'hero', p.anim, p.animT, p.x, p.y, p.facing, 1.08, {
    alpha: blink ? 0.52 : 1,
    flash: p.hurtTimer > 0.24,
    awakened: showAwakened,
  }, prog);

  if (showUltraAura) {
    drawUltraAuraFront(ctx, p.x, p.y, auraT, {
      scale: 1.08,
      heatBoost,
    });
  }

  drawManaMotes(true);
  drawRosaryOrbs(true);

  // RELIC VISUAL 6 — Inferno Grimoire / Charge Fireball: swirling flame ring + charge meter at casting hand!
  if (p.spellCharging && !p.dead) {
    const cx = p.x + p.facing * 26;
    const cy = p.y - 40;
    const tierScale = p.spellChargeTier === 2 ? 1.18 : p.spellChargeTier === 1 ? 0.92 : 0.58;
    const glowCol = p.spellChargeTier === 2 ? 'rgba(255, 76, 198, 0.48)' : p.spellChargeTier === 1 ? 'rgba(255, 146, 36, 0.45)' : 'rgba(196, 128, 255, 0.32)';
    const fg = ctx.createRadialGradient(cx, cy, 2, cx, cy, 44 * tierScale);
    fg.addColorStop(0, glowCol); fg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(cx, cy, 44 * tierScale, 0, Math.PI * 2); ctx.fill();
    drawAnim30(ctx, 'fire_charge', 'loop', state.time * (1.2 + p.spellChargeTier * 0.5), cx, cy, p.facing, tierScale, { alpha: 0.94 });
    // Sleek compact charge bar above hero
    const bw = 46, bx = p.x - bw / 2, by = p.y - 84;
    const maxT = p.relics.frost_tome ? 0.78 : 0.32;
    const ratio = Math.min(1, p.spellCharge / maxT);
    ctx.fillStyle = 'rgba(10,8,18,0.82)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
    ctx.fillStyle = p.spellChargeTier === 2 ? '#ff64cc' : p.spellChargeTier === 1 ? '#ff9d28' : '#c084ff';
    ctx.fillRect(bx, by, bw * ratio, 4);
  }

  // SWORD CHARGE AURA + BAR (hold Left Click -> Cloud F-Smash!)
  if (p.swordCharging && !p.dead) {
    const ratio = Math.min(1, p.swordCharge / 0.85);
    const sx = p.x + p.facing * 36;
    const sy = p.y - 24;
    const pulse = 0.85 + Math.sin(state.time * (p.swordChargeMaxed ? 22 : 12)) * 0.15;
    const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, (32 + ratio * 24) * pulse);
    sg.addColorStop(0, p.swordChargeMaxed ? 'rgba(255, 246, 150, 0.65)' : 'rgba(255, 208, 84, 0.45)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, (32 + ratio * 24) * pulse, 0, Math.PI * 2); ctx.fill();
    const bw = 46, bx = p.x - bw / 2, by = p.y - 84;
    ctx.fillStyle = 'rgba(10,8,18,0.82)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
    ctx.fillStyle = p.swordChargeMaxed ? '#fff288' : (ratio >= 0.5 ? '#ffbe42' : '#7ae2ff');
    ctx.fillRect(bx, by, bw * ratio, 4);
  }

  // RELIC VISUAL 7 — Crimson Pendant lifesteal ruby orbs flying back into hero
  for (const o of (p.healOrbList || [])) {
    ctx.fillStyle = 'rgba(255, 62, 108, 0.55)';
    ctx.beginPath(); ctx.arc(o.x, o.y, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd2de';
    ctx.beginPath(); ctx.arc(o.x, o.y, 3, 0, Math.PI * 2); ctx.fill();
  }
}

function drawEnemy(e) {
  if (!e.fly) {
    ctx.fillStyle = 'rgba(0,0,0,0.36)';
    ctx.beginPath(); ctx.ellipse(e.x, e.y + 1, e.w * 0.48, 5, 0, 0, Math.PI * 2); ctx.fill();
  }
  const st = e.state === 'attack' ? 'attack' : e.state === 'cast' ? 'cast' : e.state === 'walk' ? 'walk' : 'idle';
  const drawY = (e.type === 'bat' || e.type === 'gargoyle' || e.type === 'wraith') ? e.y - e.h * 0.5 : e.y;
  // Scale Blood Cultist up so the red-cloaked caster matches the imposing size of Lantern Wraiths & other robed foes
  const sc = e.type === 'cultist' ? 1.24 : 1.0;
  drawAnim30(ctx, e.type, st, e.animT, e.x, drawY, e.facing, sc, { flash: e.flash > 0 });
  if (e.hp < e.maxHp) {
    const bw = 44;
    const bx = e.x - bw / 2, by = e.y - e.h - 10;
    ctx.fillStyle = '#0d0914'; ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
    ctx.fillStyle = '#cf2a42'; ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 4);
  }
}

function drawBoss(b) {
  const groundY = groundYForRoom(state.roomId);
  ctx.fillStyle = `rgba(0,0,0,${0.44 * b.alpha})`;
  ctx.beginPath(); ctx.ellipse(b.x, groundY + 2, 52, 9, 0, 0, Math.PI * 2); ctx.fill();
  if (b.wardActive && b.state !== 'dead') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 62, 108, 0.52)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(b.x, b.y - 84, 58, 92, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  drawAnim30(ctx, 'boss_' + b.id, b.animKey, b.animT, b.x, b.y, b.facing, 1.04, {
    alpha: b.alpha, flash: b.flash > 0,
  });
}

function drawProjectile(pr) {
  if (pr.sprite) {
    ctx.save();
    const isHell = pr.sprite === 'hellfire';
    const isFire = pr.sprite === 'fireball';
    const glowR = isHell ? 72 : isFire ? 56 : 42;
    const g = ctx.createRadialGradient(pr.x, pr.y, 4, pr.x, pr.y, glowR);
    if (isHell) g.addColorStop(0, 'rgba(255, 118, 224, 0.58)');
    else if (isFire) g.addColorStop(0, 'rgba(255, 152, 42, 0.58)');
    else if (pr.sprite === 'bolt_emerald') g.addColorStop(0, 'rgba(72,240,164,0.45)');
    else if (pr.sprite === 'bolt_amber') g.addColorStop(0, 'rgba(255,186,72,0.48)');
    else g.addColorStop(0, 'rgba(210,148,255,0.52)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(pr.x, pr.y, glowR, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    drawAnim30(ctx, pr.sprite, 'loop', pr.animT || state.time, pr.x, pr.y, pr.vx >= 0 ? 1 : -1, isHell ? 1.12 : isFire ? 1.06 : 0.92);
  } else if (pr.type === 'ultra_blade') {
    const prog = Math.min(1, Math.max(0, 1 - pr.life / Math.max(0.01, pr.maxLife || 0.80)));
    const fade = Math.min(1, pr.life / Math.max(0.01, (pr.maxLife || 0.80) * 0.30));
    const launchScale = 0.44 + 0.56 * Math.min(1, prog * 5.0);
    const r = (pr.radius || 124) * launchScale * (1.0 + prog * 0.14);
    const thick = (pr.thick || 48) * (0.72 + 0.28 * Math.min(1, prog * 4.5)) * (0.95 + 0.15 * Math.sin(prog * Math.PI));
    const cx = pr.cx ?? -12;
    const cy = pr.cy ?? 0;
    const a0 = pr.a0 ?? -1.52;
    const a1 = pr.a1 ?? 1.52;
    const sx = pr.sx ?? 1;
    const sy = pr.sy ?? 1;
    const rot = pr.rot ?? 0;
    const span = a1 - a0;

    ctx.save();
    ctx.translate(pr.x, pr.y);
    ctx.scale(pr.facing || 1, 1);
    if (rot) ctx.rotate(rot);
    ctx.globalCompositeOperation = 'lighter';

    // 1. Wide astral bloom extending across the entire flying blade crescent
    ctx.globalAlpha = fade * 0.42;
    ctx.fillStyle = pr.glow || 'rgba(130, 175, 255, 0.72)';
    traceTaperedCrescent(ctx, cx, cy, r + 3, a0, a1, thick * 1.48, 0.46, 0, sx, sy);
    ctx.fill();

    // 2. Cosmic vivid outer energy crescent matching swing plane
    ctx.globalAlpha = fade * 0.90;
    ctx.fillStyle = pr.outer || '#84c6ff';
    traceTaperedCrescent(ctx, cx, cy, r, a0, a1, thick * 1.0, 0.42, 0.07, sx, sy);
    ctx.fill();

    // 3. Electric silver-cyan mid plasma crescent pulled forward to cutting edge
    ctx.globalAlpha = fade * 0.96;
    ctx.fillStyle = pr.mid || '#d8f4ff';
    traceTaperedCrescent(ctx, cx + 2, cy, r + thick * 0.08, a0 + span * 0.06, a1 - span * 0.02, thick * 0.62, 0.45, 0.04, sx, sy);
    ctx.fill();

    // 4. Blinding pure white razor leading edge
    ctx.globalAlpha = Math.min(1, fade * 1.12);
    ctx.fillStyle = pr.core || '#ffffff';
    traceTaperedCrescent(ctx, cx + 4, cy, r + thick * 0.16, a0 + span * 0.12, a1 - span * 0.04, thick * 0.30, 0.50, 0, sx, sy);
    ctx.fill();

    // 5. Twin satellite speed ribbons along the wide crescent wake
    ctx.globalAlpha = fade * 0.70;
    ctx.fillStyle = pr.mid || '#d8f4ff';
    traceTaperedCrescent(ctx, cx - 4, cy, r * 1.11, a0 + span * 0.08, a1 - span * 0.05, Math.max(5, thick * 0.20), 0.50, 0.04, sx, sy);
    ctx.fill();

    ctx.globalAlpha = fade * 0.66;
    ctx.fillStyle = pr.core || '#ffffff';
    traceTaperedCrescent(ctx, cx + 2, cy, r * 0.84, a0 + span * 0.04, a1 - span * 0.08, Math.max(4, thick * 0.16), 0.50, 0, sx, sy);
    ctx.fill();

    ctx.restore();
  } else if (pr.type === 'crimson_wave') {
    ctx.save();
    ctx.translate(pr.x, pr.y);
    ctx.scale(pr.vx >= 0 ? 1 : -1, 1);
    ctx.strokeStyle = pr.color || '#ff2a54'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(-8, 0, 30, -1.05, 1.05); ctx.stroke();
    ctx.strokeStyle = '#fff0f4'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(-6, 0, 28, -0.9, 0.9); ctx.stroke();
    ctx.restore();
  } else {
    const g = ctx.createRadialGradient(pr.x, pr.y, 2, pr.x, pr.y, pr.r * 2.1);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.32, '#ff3f70'); g.addColorStop(1, 'rgba(180, 12, 60, 0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r * 2.1, 0, Math.PI * 2); ctx.fill();
  }
}

// Helper to draw a sleek tapered plasma crescent ribbon (supports circular vertical strikes AND foreshortened horizontal waves!)
function traceTaperedCrescent(ctx, cx, cy, radius, startAng, endAng, maxWidth, outerFrac = 0.44, wave = 0, sx = 1, sy = 1) {
  const N = 32;
  const outerPts = [];
  const innerPts = [];
  const span = endAng - startAng;
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const a = startAng + span * u;
    const w = maxWidth * Math.sin(Math.pow(u, 0.56) * Math.PI) * (0.38 + 0.62 * Math.pow(u, 0.42));
    const ripple = (wave > 0 && u > 0.1 && u < 0.85) ? Math.sin(u * Math.PI * 5.0) * wave * w : 0;
    const ro = radius + w * outerFrac;
    const ri = radius - w * (1 - outerFrac) + ripple;
    const ca = Math.cos(a), sa = Math.sin(a);
    outerPts.push([cx + ca * ro * sx, cy + sa * ro * sy]);
    innerPts.push([cx + ca * ri * sx, cy + sa * ri * sy]);
  }
  ctx.beginPath();
  ctx.moveTo(outerPts[0][0], outerPts[0][1]);
  for (let i = 1; i <= N; i++) ctx.lineTo(outerPts[i][0], outerPts[i][1]);
  for (let i = N; i >= 0; i--) ctx.lineTo(innerPts[i][0], innerPts[i][1]);
  ctx.closePath();
}

function drawSlashesAndSparks() {
  // Dynamic sweeping crescent plasma slash arcs matching swing plane (horizontal waves for atk1/atk2, vertical for atk3!)
  for (const sl of state.slashes) {
    const prog = Math.min(1, Math.max(0, 1 - sl.life / sl.maxLife));
    const fade = Math.pow(1 - prog, 0.88);
    const easeHead = 1 - Math.pow(1 - Math.min(1, prog * 1.5), 3);
    const easeTail = Math.pow(Math.max(0, (prog - 0.12) / 0.88), 1.4);

    const spec = getSlashArcSpec(sl.style);
    const { cx, cy, a0, a1, baseThick, sx, sy, rot } = spec;

    const headAng = a0 + (a1 - a0) * easeHead;
    const tailAng = a0 + (a1 - a0) * easeTail;
    const arcSpan = headAng - tailAng;
    const thick = baseThick * (sl.widthMult || 1) * (0.50 + 0.60 * Math.sin(Math.min(1, prog * 1.2) * Math.PI * 0.88));
    const r = sl.radius * (0.72 + prog * 0.30);

    ctx.save();
    ctx.translate(sl.x, sl.y);
    ctx.scale(sl.facing, 1);
    if (rot) ctx.rotate(rot);
    ctx.globalCompositeOperation = 'lighter';

    // 1. Wide soft outer bloom glow crescent
    ctx.globalAlpha = fade * 0.40;
    ctx.fillStyle = sl.glow || sl.color;
    traceTaperedCrescent(ctx, cx, cy, r + 2, tailAng, headAng, thick * 1.55, 0.46, 0, sx, sy);
    ctx.fill();

    // 2. Sweeping vivid outer plasma crescent body
    ctx.globalAlpha = fade * 0.90;
    ctx.fillStyle = sl.outer || sl.color;
    traceTaperedCrescent(ctx, cx, cy, r, tailAng, headAng, thick * 1.02, 0.42, 0.08, sx, sy);
    ctx.fill();

    // 3. Hot saturated mid-ribbon pulled forward toward the razor edge
    ctx.globalAlpha = fade * 0.96;
    ctx.fillStyle = sl.mid || sl.color;
    traceTaperedCrescent(ctx, cx, cy, r + thick * 0.09, tailAng + arcSpan * 0.14, headAng, thick * 0.64, 0.44, 0.04, sx, sy);
    ctx.fill();

    // 4. Blazing pure white core crescent riding the cutting edge
    ctx.globalAlpha = Math.min(1, fade * 1.15);
    ctx.fillStyle = sl.core || '#ffffff';
    traceTaperedCrescent(ctx, cx, cy, r + thick * 0.18, tailAng + arcSpan * 0.24, headAng, thick * 0.30, 0.48, 0, sx, sy);
    ctx.fill();

    // 5. Sleek wispy motion-speed streaks trailing inside/outside the saber arc
    ctx.globalAlpha = fade * 0.72;
    ctx.fillStyle = sl.mid || sl.color;
    traceTaperedCrescent(ctx, cx - 3, cy, r - thick * 0.44, tailAng + arcSpan * 0.02, tailAng + arcSpan * 0.72, Math.max(4, thick * 0.14), 0.5, 0, sx, sy);
    ctx.fill();

    // 6. Twin / Triple satellite echo energy ribbons for upgraded melee tiers!
    const ribs = sl.ribbons || 1;
    if (ribs >= 2) {
      ctx.globalAlpha = fade * 0.74;
      ctx.fillStyle = sl.mid || sl.color;
      traceTaperedCrescent(ctx, cx - 2, cy, r * 1.14, tailAng + arcSpan * 0.08, headAng, thick * 0.24, 0.5, 0.05, sx, sy);
      ctx.fill();
    }
    if (ribs >= 3) {
      ctx.globalAlpha = fade * 0.80;
      ctx.fillStyle = sl.core || '#ffffff';
      traceTaperedCrescent(ctx, cx + 3, cy, r * 0.80, tailAng, tailAng + arcSpan * 0.84, thick * 0.22, 0.5, 0, sx, sy);
      ctx.fill();
    }

    // 7. Blazing tip flare star at the cutting spearpoint during peak swing
    if (prog < 0.55) {
      const tipX = cx + Math.cos(headAng) * (r + thick * 0.16);
      const tipY = cy + Math.sin(headAng) * (r + thick * 0.16);
      const starSz = (16 + thick * 0.38) * (1 - prog / 0.55);
      ctx.globalAlpha = (1 - prog / 0.55) * 0.96;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const sa = (k / 8) * Math.PI * 2;
        const sr = k % 2 === 0 ? starSz : starSz * 0.20;
        if (k === 0) ctx.moveTo(tipX + Math.cos(sa) * sr, tipY + Math.sin(sa) * sr);
        else ctx.lineTo(tipX + Math.cos(sa) * sr, tipY + Math.sin(sa) * sr);
      }
      ctx.closePath(); ctx.fill();
    }

    ctx.restore();
  }
  for (const sp of state.sparks) {
    const t = sp.life / sp.maxLife;
    ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(sp.rot); ctx.globalAlpha = t;
    const spikes = 10;
    ctx.fillStyle = sp.color; ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const r = i % 2 === 0 ? sp.size * (1.25 - t * 0.35) : sp.size * 0.22;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff5f5'; ctx.beginPath(); ctx.arc(0, 0, sp.size * 0.24 * t, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
}

// === CASTLEVANIA: SYMPHONY OF THE NIGHT TOP TRANSLUCENT ROYAL-BLUE DIALOGUE BOX ===
// Matches classic SotN Richter vs. Dracula framing: both characters remain fully visible facing each other below!
function drawBossDialogue(dl) {
  const line = dl.lines[dl.idx];
  const def = BOSS_DEFS[dl.bossId];
  const isHero = line.speaker === 'hero';

  // Soft dramatic spotlight glow behind the boss standing opposite the hero
  if (state.boss) {
    const bg = ctx.createRadialGradient(state.boss.x, state.boss.y - 78, 10, state.boss.x, state.boss.y - 78, 118);
    bg.addColorStop(0, `${def.accent}33`);
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(state.boss.x, state.boss.y - 78, 118, 0, Math.PI * 2); ctx.fill();
  }

  // Translucent Royal-Blue SotN Window across the UPPER portion of the screen (leaving arena completely visible!)
  const bx = 56, by = 22, bw = W - 112, bh = 162;
  const winG = ctx.createLinearGradient(0, by, 0, by + bh);
  winG.addColorStop(0, 'rgba(14, 24, 132, 0.80)');
  winG.addColorStop(0.65, 'rgba(8, 12, 82, 0.82)');
  winG.addColorStop(1, 'rgba(4, 6, 38, 0.86)');
  ctx.fillStyle = winG;
  ctx.fillRect(bx, by, bw, bh);

  // Subtle retro PS1 scanline sheen inside the translucent royal-blue box
  ctx.fillStyle = 'rgba(0, 0, 20, 0.14)';
  for (let sy = by + 2; sy < by + bh; sy += 4) ctx.fillRect(bx, sy, bw, 1);

  // Delicate crisp royal-blue / silver bevel frame
  ctx.strokeStyle = 'rgba(130, 168, 255, 0.52)';
  ctx.lineWidth = 2;
  ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 4, by + 4, bw - 8, bh - 8);

  // Large ornate bust portrait overlapping the window side matching speaker below (Left=Hero, Right=Boss)
  const pSize = 132;
  const px = isHero ? bx + 16 : bx + bw - pSize - 16;
  const py = by + 14;
  ctx.fillStyle = 'rgba(8, 6, 22, 0.92)';
  ctx.fillRect(px - 2, py - 2, pSize + 4, pSize + 4);
  ctx.save();
  ctx.beginPath(); ctx.rect(px, py, pSize, pSize); ctx.clip();
  drawFrame(ctx, isHero ? 'portrait' : def.portrait, 0, px + pSize / 2, py + pSize / 2, isHero ? 1 : -1, 1.38, {
    awakened: isHero && !!(state.player && state.player.awakened),
  });
  ctx.restore();
  ctx.strokeStyle = isHero ? (state.player && state.player.awakened ? '#d6f4ff' : '#a8c8ff') : def.accent;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(px - 1, py - 1, pSize + 2, pSize + 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 2, py + 2, pSize - 4, pSize - 4);

  // Speaker Name + Prose indented next to portrait
  const tx = isHero ? px + pSize + 24 : bx + 30;
  const maxW = bw - pSize - 70;
  ctx.textAlign = 'left';

  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillStyle = '#040414';
  ctx.fillText(line.name, tx + 2, by + 35);
  ctx.fillStyle = isHero ? '#f2f6ff' : def.accent;
  ctx.fillText(line.name, tx, by + 33);

  ctx.font = 'italic 12px Georgia, serif';
  ctx.fillStyle = 'rgba(196, 212, 255, 0.85)';
  ctx.fillText(line.title, tx + 2, by + 51);

  // Crisp readable white dialogue prose with strong PS1-style dark drop shadow
  const visible = line.text.slice(0, dl.charPos);
  ctx.font = '19px Georgia, serif';
  const words = visible.split(' ');
  let cur = '', ly = by + 84;
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (ctx.measureText(test).width > maxW) {
      ctx.fillStyle = '#050516'; ctx.fillText(cur, tx + 2, ly + 2);
      ctx.fillStyle = '#f8faff'; ctx.fillText(cur, tx, ly);
      cur = w; ly += 26;
    } else cur = test;
  }
  if (cur) {
    ctx.fillStyle = '#050516'; ctx.fillText(cur, tx + 2, ly + 2);
    ctx.fillStyle = '#f8faff'; ctx.fillText(cur, tx, ly);
  }

  // Blinking SotN continue triangle
  if (dl.doneLine && Math.floor(state.time * 4) % 2 === 0) {
    ctx.font = 'bold 13px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#dce8ff';
    ctx.fillText('Space / Click ▼', isHero ? bx + bw - 20 : px - 18, by + bh - 12);
  }
}

function drawBark(bk) {
  const a = Math.min(1, bk.timer * 1.4);
  ctx.save(); ctx.globalAlpha = a;
  const tw = 560, tx = (W - tw) / 2, ty = H - 108;
  ctx.fillStyle = 'rgba(12, 10, 24, 0.88)';
  ctx.strokeStyle = bk.accent; ctx.lineWidth = 1.6;
  roundRect(tx, ty, tw, 42, 4, true, true);
  ctx.textAlign = 'center';
  ctx.font = 'bold 11px Georgia, serif'; ctx.fillStyle = bk.accent; ctx.fillText(bk.name, W / 2, ty + 16);
  ctx.font = 'italic 13px Georgia, serif'; ctx.fillStyle = '#f4ece0'; ctx.fillText(`“${bk.text}”`, W / 2, ty + 33);
  ctx.restore();
}

// === HUD ===
function drawHUD() {
  const p = state.player;
  const cx = 56, cy = 54, R = 39;
  ctx.fillStyle = '#120e1c'; ctx.beginPath(); ctx.arc(cx, cy, R + 4, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R - 1, 0, Math.PI * 2); ctx.clip();
  drawFrame(ctx, 'portrait', 0, cx, cy, 1, 0.94, { awakened: !!p.awakened });
  ctx.restore();
  ctx.strokeStyle = p.awakened ? '#4e84c4' : '#6f4e22'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, cy, R + 1, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = p.awakened ? '#d8f4ff' : '#e6c580'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R + 2, 0, Math.PI * 2); ctx.stroke();

  const bx = 104, hpY = 29, hpW = 228, barH = 14;
  ctx.font = 'bold 14px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillStyle = '#09060e'; ctx.fillText(`HP  ${Math.ceil(p.hp)} / ${p.maxHp}`, bx + 2, hpY - 6);
  ctx.fillStyle = '#f5ecd8'; ctx.fillText(`HP  ${Math.ceil(p.hp)} / ${p.maxHp}`, bx, hpY - 7);
  drawBevelBar(bx, hpY, hpW, barH, p.hp / p.maxHp, p.hpGhost / p.maxHp, '#eb3444', '#7a101d');

  const mpY = 66, mpW = 190;
  ctx.fillStyle = '#09060e'; ctx.fillText(`MP  ${Math.floor(p.mp)} / ${p.maxMp}`, bx + 2, mpY - 6);
  ctx.fillStyle = '#e7f1ff'; ctx.fillText(`MP  ${Math.floor(p.mp)} / ${p.maxMp}`, bx, mpY - 7);
  drawBevelBar(bx, mpY, mpW, 12, p.mp / p.maxMp, p.mp / p.maxMp, '#3b9eff', '#1246a6');

  ctx.fillStyle = '#18121f'; ctx.strokeStyle = '#d4ad64'; ctx.lineWidth = 1.6;
  roundRect(cx - 26, cy + 28, 52, 20, 5, true, true);
  ctx.font = 'bold 13px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#ffefc8'; ctx.fillText(`Lv ${p.lvl}`, cx, cy + 43);

  ctx.font = 'bold 12px ui-sans-serif, system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillStyle = '#f2c8d2';
  ctx.fillText(`Potions: ${p.potions}`, bx + mpW + 14, mpY + 10);

  // Compact Crystal Upgrade Pips row showing every acquired visual relic!
  const relicMeta = [
    { id: 'double_jump', col: '#58d4ff', lbl: 'W' },
    { id: 'frost_tome',  col: '#ff8a24', lbl: 'F' },
    { id: 'void_dash',   col: '#bf6bff', lbl: 'D' },
    { id: 'crimson_pendant', col: '#ff3a66', lbl: 'P' },
    { id: 'mp_vessel',   col: '#3898ff', lbl: 'M' },
    { id: 'hp_vessel',   col: '#ff5268', lbl: 'H' },
    { id: 'rose_rosary', col: '#ffd268', lbl: 'R' },
  ];
  relicMeta.forEach((rm, idx) => {
    const px = bx + 9 + idx * 24;
    const py = mpY + 26;
    const owned = !!p.relics[rm.id];
    ctx.save();
    ctx.translate(px, py);
    ctx.fillStyle = owned ? rm.col : 'rgba(40, 36, 56, 0.72)';
    ctx.strokeStyle = owned ? '#fff6dc' : 'rgba(180, 170, 200, 0.35)';
    ctx.lineWidth = owned ? 1.4 : 1;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(7, 0); ctx.lineTo(0, 8); ctx.lineTo(-7, 0); ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (owned) {
      ctx.font = 'bold 8px ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.fillStyle = '#090612';
      ctx.fillText(rm.lbl, 0, 3);
    }
    ctx.restore();
  });

  // Minimap (6x4 grid)
  const mw = 148, mh = 86, mx = W - mw - 18, my = 16;
  ctx.fillStyle = 'rgba(8, 10, 26, 0.88)';
  ctx.fillRect(mx - 3, my - 3, mw + 6, mh + 6);
  ctx.strokeStyle = '#6f4e22'; ctx.lineWidth = 4; ctx.strokeRect(mx - 2, my - 2, mw + 4, mh + 4);
  ctx.strokeStyle = '#e6c580'; ctx.lineWidth = 1.5; ctx.strokeRect(mx - 3, my - 3, mw + 6, mh + 6);
  drawCastleMapGrid(mx + 6, my + 6, 22, 18, true);

  const gx = W - 160, gy = my + mh + 20;
  ctx.font = 'bold 14px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillStyle = '#09060e'; ctx.fillText(`Seals ${sealsBrokenCount()}/2  ·  ${p.gems}`, gx + 1, gy + 5);
  ctx.fillStyle = '#f5ecd8'; ctx.fillText(`Seals ${sealsBrokenCount()}/2  ·  ${p.gems}`, gx, gy + 4);
}

function drawBevelBar(x, y, w, h, ratio, ghostRatio, cTop, cBot) {
  ratio = Math.max(0, Math.min(1, ratio));
  ghostRatio = Math.max(ratio, Math.min(1, ghostRatio));
  ctx.fillStyle = '#0b0812'; ctx.fillRect(x, y, w, h);
  if (ghostRatio > ratio) {
    ctx.fillStyle = 'rgba(255, 220, 200, 0.72)';
    ctx.fillRect(x + 1, y + 1, (w - 2) * ghostRatio, h - 2);
  }
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, cTop); g.addColorStop(1, cBot);
  ctx.fillStyle = g; ctx.fillRect(x + 1, y + 1, (w - 2) * ratio, h - 2);
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(x + 1, y + 1, (w - 2) * ratio, 3);
  ctx.strokeStyle = '#c8a662'; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, h);
}

function drawCastleMapGrid(ox, oy, cw, ch, mini) {
  const c = mini ? ctx : document.getElementById('fullmap-canvas').getContext('2d');
  for (const rm of Object.values(ROOMS)) {
    const rx = ox + rm.gx * cw, ry = oy + rm.gy * ch;
    const visited = !!state.visited[rm.id];
    const isCur = state.roomId === rm.id;
    const adjacent = Object.values(ROOMS).some(o => state.visited[o.id] && Object.values(o.exits).some(ex => ex.to === rm.id));
    if (!visited && !adjacent && mini) continue;

    if (rm.type === 'boss') c.fillStyle = state.defeatedBosses[rm.bossId] ? '#382a46' : (visited ? '#8a1428' : '#3a1422');
    else if (rm.type === 'save') c.fillStyle = visited ? '#6e581c' : '#2b2416';
    else if (rm.bg === 'library') c.fillStyle = visited ? '#4b2a7e' : '#201438';
    else if (rm.bg === 'clocktower') c.fillStyle = visited ? '#7a5a26' : '#2f2414';
    else if (rm.bg === 'courtyard') c.fillStyle = visited ? '#246652' : '#142e26';
    else c.fillStyle = visited ? '#1e42a8' : '#141e42';

    c.fillRect(rx + 1, ry + 1, cw - 2, ch - 2);
    c.strokeStyle = visited ? '#dce6ff' : 'rgba(180,198,255,0.32)';
    c.lineWidth = isCur ? 2 : 1;
    c.strokeRect(rx + 1, ry + 1, cw - 2, ch - 2);

    c.fillStyle = '#dce6ff';
    if (rm.exits.right) c.fillRect(rx + cw - 2, ry + ch / 2 - 2, 4, 4);
    if (rm.exits.left)  c.fillRect(rx - 2, ry + ch / 2 - 2, 4, 4);
    if (rm.exits.up)    c.fillRect(rx + cw / 2 - 2, ry - 1, 4, 3);
    if (rm.exits.down)  c.fillRect(rx + cw / 2 - 2, ry + ch - 2, 4, 3);

    if (rm.type === 'boss' && !state.defeatedBosses[rm.bossId]) {
      c.fillStyle = '#ff3850'; c.beginPath(); c.arc(rx + cw / 2, ry + ch / 2, mini ? 3 : 6, 0, Math.PI * 2); c.fill();
    } else if (rm.type === 'save') {
      c.fillStyle = '#ffd978'; c.beginPath(); c.arc(rx + cw / 2, ry + ch / 2, mini ? 2.5 : 5, 0, Math.PI * 2); c.fill();
    } else if (rm.relic && !state.collectedRelics[rm.relic.id]) {
      c.fillStyle = '#d490ff'; c.fillRect(rx + cw / 2 - (mini ? 2 : 4), ry + ch / 2 - (mini ? 2 : 4), mini ? 4 : 8, mini ? 4 : 8);
    }

    if (isCur && Math.floor(state.time * 4) % 2 === 0) {
      const px = rx + 3 + (state.player.x / W) * (cw - 6);
      const py = ry + ch / 2;
      c.fillStyle = '#ff3a48'; c.fillRect(px - (mini ? 2 : 4), py - (mini ? 2 : 4), mini ? 4 : 8, mini ? 4 : 8);
      c.strokeStyle = '#ffffff'; c.lineWidth = 1; c.strokeRect(px - (mini ? 2 : 4), py - (mini ? 2 : 4), mini ? 4 : 8, mini ? 4 : 8);
    }
    if (!mini) {
      c.font = '10px ui-sans-serif, system-ui, sans-serif'; c.textAlign = 'center';
      c.fillStyle = visited ? '#fff4dc' : '#8d96b8';
      c.fillText(visited || adjacent ? rm.name.split(' ')[0] : '???', rx + cw / 2, ry + ch - 7);
    }
  }
}

function drawBossBar(b) {
  const bw = 500, bh = 16, bx = (W - bw) / 2, by = H - 56;
  ctx.font = 'bold 14px Georgia, serif'; ctx.textAlign = 'center';
  const ward = b.wardActive ? '  [Blood Ward]' : '';
  ctx.fillStyle = '#09060e'; ctx.fillText(`${b.name} — ${b.title}${ward}`, W / 2 + 1, by - 7);
  ctx.fillStyle = b.accent; ctx.fillText(`${b.name} — ${b.title}${ward}`, W / 2, by - 8);
  drawBevelBar(bx, by, bw, bh, b.hp / b.maxHp, b.hpGhost / b.maxHp, b.accent, '#2e081a');
}

function drawBanner(bn) {
  const a = Math.min(1, bn.timer * 1.4);
  ctx.save(); ctx.globalAlpha = a;
  const g = ctx.createLinearGradient(0, 120, 0, 195);
  g.addColorStop(0, 'rgba(10,6,18,0)'); g.addColorStop(0.5, 'rgba(10,6,18,0.72)'); g.addColorStop(1, 'rgba(10,6,18,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 120, W, 76);
  ctx.font = 'bold 28px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#f6dca0'; ctx.fillText(bn.text.toUpperCase(), W / 2, 162);
  if (bn.sub) {
    ctx.font = 'italic 13px Georgia, serif'; ctx.fillStyle = '#e5bcc8';
    ctx.fillText(bn.sub, W / 2, 182);
  }
  ctx.restore();
}

function drawToast(t) {
  const a = Math.min(1, t.timer * 1.6);
  ctx.save(); ctx.globalAlpha = a;
  const tw = 380, tx = (W - tw) / 2, ty = 104;
  ctx.fillStyle = 'rgba(14, 10, 24, 0.92)';
  ctx.strokeStyle = '#d6b26e'; ctx.lineWidth = 1.5;
  roundRect(tx, ty, tw, 48, 4, true, true);
  ctx.textAlign = 'center';
  ctx.font = 'bold 13px Georgia, serif'; ctx.fillStyle = '#ffe59c'; ctx.fillText(t.title, W / 2, ty + 20);
  ctx.font = '11px ui-sans-serif, system-ui, sans-serif'; ctx.fillStyle = '#dfd4eb'; ctx.fillText(t.desc, W / 2, ty + 37);
  ctx.restore();
}

function roundRect(x, y, w, h, r, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  if (fill) ctx.fill();
  if (stroke) ctx.stroke();
}

// === FULL MAP & END SCREENS ===
function toggleMap() {
  const modal = document.getElementById('map-modal');
  if (state.phase === 'playing') {
    state.phase = 'paused';
    modal.classList.remove('hidden');
    const fmc = document.getElementById('fullmap-canvas').getContext('2d');
    fmc.clearRect(0, 0, 636, 260);
    drawCastleMapGrid(18, 12, 100, 58, false);
    const p = state.player;
    const pct = Math.round((Object.keys(state.visited).length / TOTAL_ROOMS) * 100);
    document.getElementById('map-stats').innerHTML = `
      <span>Level: <strong>${p.lvl}</strong> (${p.xp}/${p.xpNext} XP)</span>
      <span>ATK: <strong>${p.atkPow}</strong> · DEF: <strong>${p.def}</strong></span>
      <span>Rubies: <strong>${p.gems}</strong></span>
      <span>Castle: <strong>${pct}%</strong> (${Object.keys(state.visited).length}/${TOTAL_ROOMS})</span>
      <span>Relics: <strong>${Object.keys(state.collectedRelics).length}/${TOTAL_RELICS}</strong></span>
      <span>Bosses: <strong>${Object.keys(state.defeatedBosses).length}/3</strong></span>
      <span>Keep: <strong>#${castleSeed}</strong></span>
    `;
  } else if (state.phase === 'paused') {
    state.phase = 'playing';
    modal.classList.add('hidden');
  }
}

function showEndScreen(victory) {
  const ov = document.getElementById('end-overlay');
  const p = state.player;
  const mins = Math.floor(state.elapsed / 60);
  const secs = String(Math.floor(state.elapsed % 60)).padStart(2, '0');
  const pct = Math.round((Object.keys(state.visited).length / TOTAL_ROOMS) * 100);
  document.getElementById('end-eyebrow').textContent = victory ? 'The Rose Moon Breaks at Dawn' : 'The Keep Claims Another Soul';
  document.getElementById('end-title').textContent = victory ? 'VICTORY' : 'FALLEN';
  document.getElementById('end-sub').textContent = victory
    ? 'Lord Malakor dissolves into ash. Shadow Keep falls silent once more.'
    : 'Your blade shatters beneath the rose moon — yet your oath endures.';
  document.getElementById('end-stats').innerHTML = `
    <span>Time: <strong>${mins}:${secs}</strong></span>
    <span>Level: <strong>${p.lvl}</strong></span>
    <span>Bosses: <strong>${Object.keys(state.defeatedBosses).length}/3</strong></span>
    <span>Slain: <strong>${state.kills}</strong></span>
    <span>Map: <strong>${pct}%</strong></span>
    <span>Relics: <strong>${Object.keys(state.collectedRelics).length}/${TOTAL_RELICS}</strong></span>
  `;
  document.getElementById('btn-retry').textContent = victory ? 'Play Again' : 'Rise at Checkpoint';
  document.getElementById('btn-roam').style.display = victory ? 'inline-block' : 'none';
  ov.classList.remove('hidden');
}

// === UI WIRING ===
document.getElementById('btn-play').addEventListener('click', async () => {
  const btn = document.getElementById('btn-play');
  const st = document.getElementById('load-status');
  btn.style.display = 'none'; st.style.display = 'block';
  AudioSys.init();
  if (!assets.ready) await loadAllAssets();
  document.getElementById('title-overlay').classList.add('hidden');
  state = newGameState();
  state.phase = 'playing';
  enterRoom(0, 165, groundYForRoom(0));
});
document.getElementById('btn-map').addEventListener('click', () => {
  if (state.phase === 'playing' || state.phase === 'paused') toggleMap();
});
document.getElementById('btn-close-map').addEventListener('click', () => toggleMap());
document.getElementById('btn-skip-dialogue').addEventListener('click', () => endDialogue());
document.getElementById('btn-mute').addEventListener('click', () => {
  AudioSys.init();
  const m = AudioSys.toggleMute();
  document.getElementById('btn-mute').textContent = m ? 'Audio: Off' : 'Audio: On';
});
document.getElementById('btn-voice').addEventListener('click', () => {
  const v = VoiceSys.toggle();
  document.getElementById('btn-voice').textContent = v ? 'Voice: On' : 'Voice: Off';
});
document.getElementById('btn-retry').addEventListener('click', () => {
  document.getElementById('end-overlay').classList.add('hidden');
  if (state.defeatedBosses.malakor && state.phase === 'victory') {
    generateCastleLayout();
    state = newGameState();
    state.phase = 'playing';
    enterRoom(0, 165, groundYForRoom(0));
  } else {
    const saveRm = state.saveRoom || 0;
    const p = state.player;
    p.dead = false; p.dieT = 0; p.hp = p.maxHp; p.hpGhost = p.maxHp; p.mp = p.maxMp;
    p.potions = Math.max(p.potions, 3); p.invuln = 1.0; p.hurtTimer = 0;
    state.phase = 'playing';
    const spawnX = (ROOMS[saveRm] && ROOMS[saveRm].altar) ? ROOMS[saveRm].altar.x : 165;
    enterRoom(saveRm, spawnX, groundYForRoom(saveRm));
  }
});
document.getElementById('btn-roam').addEventListener('click', () => {
  document.getElementById('end-overlay').classList.add('hidden');
  state.phase = 'playing';
  AudioSys.setMode('castle');
});

// === MAIN 30-FPS SPRITE CADENCE LOOP ===
let lastT = performance.now();
function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
  lastT = now;
  if (assets.ready) {
    update(dt);
    render();
  } else {
    ctx.fillStyle = '#0c0a16'; ctx.fillRect(0, 0, W, H);
  }
  requestAnimationFrame(loop);
}

// Preload Web Speech voices cleanly
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.getVoices();
}

// Show Assets inspector button only when ?admin=true is applied on the URL
if (typeof window !== 'undefined') {
  const isAdmin = new URLSearchParams(window.location.search).get('admin') === 'true';
  const assetsBtn = document.getElementById('btn-assets');
  if (assetsBtn) assetsBtn.style.display = isAdmin ? '' : 'none';
}

loadAllAssets().then(() => {
  state.phase = 'title';
  requestAnimationFrame(loop);
}).catch(err => {
  console.error('Asset load failed:', err);
});
