export const W = 1024;
export const H = 576;
export const GROUND_Y = 472;
export const BRIDGE_GROUND_Y = 430;
export const GRAVITY = 1520;

export const BIOME_GROUND_Y = {
  bridge: 430,
  cathedral: 472,
  catacombs: 472,
  sanctum: 472,
  courtyard: 486,
  library: 526,
  clocktower: 516,
};

export function groundYForRoom(roomId) {
  const rm = ROOMS[roomId];
  return rm ? (BIOME_GROUND_Y[rm.bg] ?? GROUND_Y) : GROUND_Y;
}

// 8 Gothic Enemy Archetypes (balanced for 16-room SotN progression)
export const ENEMY_DEFS = {
  skeleton:    { name: 'Bone Soldier',        hp: 62,  atk: 14, spd: 86,  w: 42, h: 74, xp: 24, range: 78,  aggro: 340, cd: 1.4,  gems: 12, tier: 1 },
  bat:         { name: 'Crimson Bat',         hp: 32,  atk: 11, spd: 138, w: 42, h: 38, xp: 18, range: 0,   aggro: 390, cd: 1.0,  gems: 9,  fly: true, tier: 1 },
  hellhound:   { name: 'Plague Hellhound',    hp: 76,  atk: 18, spd: 185, w: 74, h: 56, xp: 34, range: 115, aggro: 380, cd: 1.45, gems: 18, pouncer: true, tier: 1 },
  wraith:      { name: 'Lantern Wraith',      hp: 72,  atk: 19, spd: 76,  w: 46, h: 78, xp: 36, range: 340, aggro: 440, cd: 2.25, gems: 22, fly: true, ranged: true, tier: 2 },
  gargoyle:    { name: 'Obsidian Gargoyle',   hp: 94,  atk: 21, spd: 156, w: 68, h: 78, xp: 44, range: 130, aggro: 420, cd: 1.8,  gems: 26, fly: true, diver: true, tier: 2 },
  knight:      { name: 'Iron Halberdier',     hp: 135, atk: 24, spd: 64,  w: 52, h: 92, xp: 52, range: 110, aggro: 350, cd: 1.75, gems: 30, armored: true, tier: 2 },
  cultist:     { name: 'Blood Cultist',       hp: 88,  atk: 23, spd: 82,  w: 60, h: 106, xp: 54, range: 380, aggro: 470, cd: 2.3,  gems: 32, fly: true, ranged: true, caster: true, tier: 3 },
  executioner: { name: 'Phantom Executioner', hp: 185, atk: 30, spd: 74,  w: 62, h: 102, xp: 78, range: 132, aggro: 370, cd: 1.95, gems: 45, armored: true, heavy: true, tier: 3 },
};

// 3 Multi-Phase Gothic Bosses
export const BOSS_DEFS = {
  vexis: {
    id: 'vexis',
    name: 'ARCHON VEXIS',
    title: 'Keeper of Forbidden Tomes',
    sealKey: 'vexis',
    portrait: 'portrait_vexis',
    spriteBase: 'boss_vexis',
    idleAnim: 'vexis_hover',
    accent: '#42f0a4',
    accent2: '#c068ff',
    boltType: 'bolt_emerald',
    hp: 620,
    atk: 25,
    xp: 380,
    gems: 200,
    w: 76,
    h: 162,
    hoverOffset: 38,
    voice: { timbre: 'lich', pitch: 0.78, rate: 0.87, prefs: ['Google UK English Male', 'Natural', 'Daniel', 'Arthur', 'George', 'English'] },
    intro: [
      { speaker: 'boss', name: 'ARCHON VEXIS', title: 'Keeper of Forbidden Tomes', text: 'An uninvited mortal treads upon my forbidden archive... Every volume here chronicles the deaths of fools like you.' },
      { speaker: 'hero', name: 'VAELEN', title: 'Rose-Moon Hunter', text: 'Then tear out the final page, Lich. I claim your seal before dawn.' },
      { speaker: 'boss', name: 'ARCHON VEXIS', title: 'Keeper of Forbidden Tomes', text: 'Insolent whelp! Come—let the emerald grimoire drink your soul!' },
    ],
    phase2Line: { speaker: 'boss', name: 'ARCHON VEXIS', title: 'Keeper of Forbidden Tomes', text: 'Enough! Forbidden chapters, unseal the astral storm!' },
    defeatLine: { speaker: 'boss', name: 'ARCHON VEXIS', title: 'Keeper of Forbidden Tomes', text: 'My centuries of knowledge... reduced to drifting ash...' },
  },
  kronos: {
    id: 'kronos',
    name: 'KRONOS IRONHEART',
    title: 'The Clockwork Reaper',
    sealKey: 'kronos',
    portrait: 'portrait_kronos',
    spriteBase: 'boss_kronos',
    idleAnim: 'kronos_idle',
    accent: '#ffbc48',
    accent2: '#ff4252',
    boltType: 'bolt_amber',
    hp: 760,
    atk: 29,
    xp: 480,
    gems: 250,
    w: 80,
    h: 168,
    hoverOffset: 0,
    voice: { timbre: 'reaper', pitch: 0.74, rate: 0.84, prefs: ['Google UK English Male', 'Natural', 'George', 'Oliver', 'Daniel', 'English'] },
    intro: [
      { speaker: 'boss', name: 'KRONOS IRONHEART', title: 'The Clockwork Reaper', text: 'Hark... the iron bell tolls the final hour of your fragile pulse.' },
      { speaker: 'hero', name: 'VAELEN', title: 'Rose-Moon Hunter', text: 'Your gears are rusted with innocent blood, Reaper. Stand aside.' },
      { speaker: 'boss', name: 'KRONOS IRONHEART', title: 'The Clockwork Reaper', text: 'None escape the pendulum of fate! Kneel beneath the clockwork scythe!' },
    ],
    phase2Line: { speaker: 'boss', name: 'KRONOS IRONHEART', title: 'The Clockwork Reaper', text: 'Time accelerates! Witness eternity shatter!' },
    defeatLine: { speaker: 'boss', name: 'KRONOS IRONHEART', title: 'The Clockwork Reaper', text: 'At last... the endless ticking... falls silent...' },
  },
  malakor: {
    id: 'malakor',
    name: 'LORD MALAKOR',
    title: 'The Crimson Count',
    sealKey: 'malakor',
    portrait: 'portrait_malakor',
    spriteBase: 'boss',
    idleAnim: 'malakor_idle',
    accent: '#ff2e58',
    accent2: '#c080ff',
    boltType: 'bolt_violet',
    hp: 940,
    atk: 31,
    xp: 680,
    gems: 400,
    w: 76,
    h: 162,
    hoverOffset: 0,
    voice: { timbre: 'demon', pitch: 0.76, rate: 0.85, prefs: ['Google UK English Male', 'Natural', 'Daniel', 'George', 'Arthur', 'English'] },
    intro: [
      { speaker: 'boss', name: 'LORD MALAKOR', title: 'The Crimson Count', text: 'So, hunter... you have cast down Vexis and shattered Kronos. A commendable symphony of slaughter.' },
      { speaker: 'hero', name: 'VAELEN', title: 'Rose-Moon Hunter', text: 'It ends here, Malakor. The stones of Shadow Keep cry out for dawn.' },
      { speaker: 'boss', name: 'LORD MALAKOR', title: 'The Crimson Count', text: 'What is a mortal, but a brief spark against the eternal rose moon? Come—die upon my throne!' },
    ],
    introSealed: [
      { speaker: 'boss', name: 'LORD MALAKOR', title: 'The Crimson Count', text: 'Foolish child! You dare ascend before breaking my generals’ seals?' },
      { speaker: 'hero', name: 'VAELEN', title: 'Rose-Moon Hunter', text: 'I need no omen to sever a tyrant’s reign.' },
      { speaker: 'boss', name: 'LORD MALAKOR', title: 'The Crimson Count', text: 'Then taste my unbroken Blood Ward beneath the crimson moon!' },
    ],
    phase2Line: { speaker: 'boss', name: 'LORD MALAKOR', title: 'The Crimson Count', text: 'Behold the Crimson Awakening! The night belongs to me!' },
    defeatLine: { speaker: 'boss', name: 'LORD MALAKOR', title: 'The Crimson Count', text: 'Impossible... defeated by a mortal blade... May this rose moon remember... my name...' },
  },
};

export const HERO_VOICE = { timbre: 'hero', pitch: 1.0, rate: 0.96, prefs: ['Google US English', 'Natural', 'Aaron', 'Alex', 'Arthur', 'English'] };

// 16-Room Interconnected Castlevania: Symphony of the Night Castle Map (6x4 grid)
export const ROOMS = {
  // === ROW y=2: Main Keep & Grounds ===
  0: {
    id: 0, name: 'Rosemoon Bridge', sub: 'Outer Ramparts', bg: 'bridge', gx: 0, gy: 2,
    exits: {
      right: { to: 1, sx: 84, sy: GROUND_Y },
      up:    { to: 9, sx: 512, sy: GROUND_Y - 12, x: 164, w: 96 },
    },
    torches: [[126, 258], [442, 258], [612, 258]],
    platforms: [
      { x: 140, y: 318, w: 144 },
      { x: 640, y: 356, w: 150 },
      { x: 820, y: 300, w: 120 },
    ],
    candles: [
      { x: 255, y: BRIDGE_GROUND_Y - 12, drop: 'ruby' },
      { x: 540, y: BRIDGE_GROUND_Y - 12, drop: 'mp' },
      { x: 715, y: 356 - 12, drop: 'ruby' },
    ],
    enemies: [
      { type: 'skeleton', x: 520, y: BRIDGE_GROUND_Y },
      { type: 'bat', x: 740, y: 245 },
      { type: 'hellhound', x: 860, y: BRIDGE_GROUND_Y },
    ],
  },
  1: {
    id: 1, name: 'Outer Cloister', sub: 'Central Nave', bg: 'cathedral', gx: 1, gy: 2,
    exits: {
      left:  { to: 0, sx: W - 88, sy: BRIDGE_GROUND_Y },
      right: { to: 2, sx: 84, sy: GROUND_Y },
      up:    { to: 4, sx: 212, sy: GROUND_Y, x: 464, w: 96 },
      down:  { to: 3, sx: 182, sy: 170, x: 464, w: 96 },
    },
    torches: [[56, 290], [362, 290], [676, 290], [976, 290]],
    platforms: [
      { x: 180, y: 372, w: 145 },
      { x: 410, y: 295, w: 210 },
      { x: 700, y: 365, w: 155 },
      { x: 438, y: 192, w: 152 },
    ],
    candles: [
      { x: 252, y: 372 - 12, drop: 'ruby' },
      { x: 515, y: 295 - 12, drop: 'hp' },
      { x: 785, y: 365 - 12, drop: 'mp' },
    ],
    enemies: [
      { type: 'skeleton', x: 320, y: GROUND_Y },
      { type: 'bat', x: 640, y: 230 },
      { type: 'wraith', x: 810, y: 300 },
    ],
  },
  2: {
    id: 2, name: 'Grand Cathedral', sub: 'Hall of Echoes', bg: 'cathedral', gx: 2, gy: 2,
    exits: {
      left:  { to: 1, sx: W - 88, sy: GROUND_Y },
      right: { to: 7, sx: 92, sy: GROUND_Y },
      up:    { to: 6, sx: 512, sy: GROUND_Y, x: 464, w: 96 },
      down:  { to: 5, sx: 512, sy: 170, x: 752, w: 96 },
    },
    torches: [[56, 290], [362, 290], [676, 290], [976, 290]],
    platforms: [
      { x: 200, y: 356, w: 170 },
      { x: 430, y: 280, w: 170 },
      { x: 438, y: 192, w: 152 },
      { x: 720, y: 362, w: 170 },
    ],
    candles: [
      { x: 285, y: 356 - 12, drop: 'ruby' },
      { x: 515, y: 280 - 12, drop: 'potion' },
      { x: 805, y: 362 - 12, drop: 'ruby' },
    ],
    enemies: [
      { type: 'knight', x: 440, y: GROUND_Y },
      { type: 'wraith', x: 670, y: 255 },
      { type: 'cultist', x: 300, y: 235 },
      { type: 'bat', x: 820, y: 205 },
    ],
  },
  7: {
    id: 7, name: 'Sanctuary Chapel', sub: 'Sacred Refuge', bg: 'cathedral', gx: 3, gy: 2,
    type: 'save',
    exits: {
      left:  { to: 2, sx: W - 88, sy: GROUND_Y },
      right: { to: 11, sx: 88, sy: GROUND_Y },
      down:  { to: 10, sx: 512, sy: 170, x: 464, w: 96 },
    },
    torches: [[56, 290], [362, 290], [676, 290], [976, 290]],
    platforms: [
      { x: 185, y: 366, w: 145 },
      { x: 690, y: 366, w: 145 },
    ],
    candles: [
      { x: 255, y: 366 - 12, drop: 'ruby' },
      { x: 760, y: 366 - 12, drop: 'mp' },
    ],
    altar: { x: 512, y: GROUND_Y },
    enemies: [],
  },
  11: {
    id: 11, name: 'Forbidden Library', sub: 'Archive of Whispers', bg: 'library', gx: 4, gy: 2,
    exits: {
      left:  { to: 7, sx: W - 88, sy: GROUND_Y },
      right: { to: 12, sx: 118, sy: GROUND_Y, bossDoor: true, bossName: 'VEXIS' },
    },
    torches: [[308, 250], [456, 286], [708, 250], [890, 260]],
    platforms: [
      { x: 170, y: 364, w: 170 },
      { x: 430, y: 298, w: 180 },
      { x: 710, y: 364, w: 170 },
    ],
    candles: [
      { x: 250, y: 364 - 12, drop: 'mp' },
      { x: 520, y: 298 - 12, drop: 'ruby' },
      { x: 795, y: 364 - 12, drop: 'potion' },
    ],
    relic: { id: 'frost_tome', sprite: 'relic_ember', name: 'Inferno Grimoire', desc: 'Hold K to charge Fireball & Hellfire Meteor blasts!' , x: 520, y: 298 - 54 },
    enemies: [
      { type: 'cultist', x: 350, y: 290 },
      { type: 'gargoyle', x: 640, y: 215 },
      { type: 'skeleton', x: 480, y: GROUND_Y },
      { type: 'wraith', x: 820, y: 280 },
    ],
  },
  12: {
    id: 12, name: 'Hall of Tomes', sub: 'Sanctum of the Lich', bg: 'library', gx: 5, gy: 2,
    type: 'boss', bossId: 'vexis',
    exits: {
      left: { to: 11, sx: W - 96, sy: GROUND_Y },
    },
    torches: [[280, 250], [450, 290], [690, 250], [875, 260]],
    platforms: [
      { x: 120, y: 354, w: 148 },
      { x: 436, y: 278, w: 152 },
      { x: 756, y: 354, w: 148 },
    ],
    candles: [],
    enemies: [],
  },

  // === ROW y=3: Subterranean Crypts ===
  3: {
    id: 3, name: 'Sunken Crypt', sub: 'Drowned Vaults', bg: 'catacombs', gx: 1, gy: 3,
    exits: {
      up:    { to: 1, sx: 512, sy: GROUND_Y, x: 132, w: 96 },
      right: { to: 5, sx: 86, sy: GROUND_Y },
    },
    torches: [[116, 286], [332, 286], [516, 286], [708, 286], [912, 286]],
    platforms: [
      { x: 110, y: 366, w: 150 },
      { x: 110, y: 266, w: 145 },
      { x: 360, y: 342, w: 190 },
      { x: 650, y: 372, w: 190 },
    ],
    candles: [
      { x: 455, y: 342 - 12, drop: 'ruby' },
      { x: 745, y: 372 - 12, drop: 'mp' },
    ],
    relic: { id: 'void_dash', sprite: 'relic_violet', name: 'Shadow Signet', desc: '0 MP Dash with violet cloak trail & piercing strike!', x: 745, y: GROUND_Y - 58 },
    enemies: [
      { type: 'skeleton', x: 300, y: GROUND_Y },
      { type: 'hellhound', x: 560, y: GROUND_Y },
      { type: 'wraith', x: 760, y: 290 },
    ],
  },
  5: {
    id: 5, name: 'Bone Ossuary', sub: 'Charnel Depths', bg: 'catacombs', gx: 2, gy: 3,
    exits: {
      left:  { to: 3, sx: W - 88, sy: GROUND_Y },
      right: { to: 10, sx: 86, sy: GROUND_Y },
      up:    { to: 2, sx: 800, sy: 362, x: 464, w: 96 },
    },
    torches: [[116, 286], [332, 286], [516, 286], [708, 286], [912, 286]],
    platforms: [
      { x: 220, y: 370, w: 165 },
      { x: 440, y: 288, w: 165 },
      { x: 680, y: 370, w: 165 },
    ],
    candles: [
      { x: 300, y: 370 - 12, drop: 'ruby' },
      { x: 760, y: 370 - 12, drop: 'ruby' },
    ],
    relic: { id: 'mp_vessel', sprite: 'relic_sapphire', name: 'Sapphire Chalice', desc: '+40 Max MP, fast regen & orbiting sapphire motes!', x: 520, y: 288 - 54 },
    enemies: [
      { type: 'skeleton', x: 260, y: GROUND_Y },
      { type: 'knight', x: 580, y: GROUND_Y },
      { type: 'executioner', x: 830, y: GROUND_Y },
      { type: 'bat', x: 460, y: 195 },
    ],
  },
  10: {
    id: 10, name: 'Alchemy Vault', sub: 'Forbidden Reliquary', bg: 'catacombs', gx: 3, gy: 3,
    exits: {
      left: { to: 5, sx: W - 88, sy: GROUND_Y },
      up:   { to: 7, sx: 512, sy: GROUND_Y, x: 464, w: 96 },
    },
    torches: [[116, 286], [332, 286], [516, 286], [708, 286], [912, 286]],
    platforms: [
      { x: 180, y: 368, w: 160 },
      { x: 432, y: 288, w: 160 },
      { x: 685, y: 368, w: 160 },
    ],
    candles: [
      { x: 260, y: 368 - 12, drop: 'potion' },
      { x: 765, y: 368 - 12, drop: 'hp' },
    ],
    relic: { id: 'rose_rosary', sprite: 'relic_gold', name: 'Rose Rosary', desc: '+10 ATK, wider Solar Gold slashes, orbiting crimson-gold orbs & 3-blade Tempest!', x: 765, y: 368 - 56 },
    enemies: [
      { type: 'cultist', x: 360, y: 285 },
      { type: 'hellhound', x: 520, y: GROUND_Y },
      { type: 'executioner', x: 780, y: GROUND_Y },
      { type: 'wraith', x: 640, y: 220 },
    ],
  },

  // === ROW y=1: Courtyard, Galleries & Clock Tower ===
  9: {
    id: 9, name: 'Moonlit Courtyard', sub: 'Rose Conservatory', bg: 'courtyard', gx: 0, gy: 1,
    exits: {
      down:  { to: 0, sx: 212, sy: 318, x: 464, w: 96 },
      right: { to: 4, sx: 86, sy: GROUND_Y },
    },
    torches: [[42, 344], [298, 344], [748, 344], [978, 344]],
    platforms: [
      { x: 160, y: 368, w: 158 },
      { x: 430, y: 304, w: 168 },
      { x: 705, y: 368, w: 158 },
    ],
    candles: [
      { x: 240, y: 368 - 12, drop: 'ruby' },
      { x: 780, y: 368 - 12, drop: 'hp' },
    ],
    relic: { id: 'crimson_pendant', sprite: 'relic_crimson', name: 'Crimson Pendant', desc: 'Wider Crimson slashes, ruby aura & heals 8 HP on 3rd combo hit!', x: 514, y: 304 - 54 },
    enemies: [
      { type: 'gargoyle', x: 340, y: 210 },
      { type: 'hellhound', x: 590, y: GROUND_Y },
      { type: 'cultist', x: 800, y: 265 },
    ],
  },
  4: {
    id: 4, name: 'Belltower Nave', sub: 'Wind-Swept Terrace', bg: 'courtyard', gx: 1, gy: 1,
    exits: {
      left:  { to: 9, sx: W - 88, sy: GROUND_Y },
      down:  { to: 1, sx: 512, sy: 192, x: 164, w: 96 },
      right: { to: 6, sx: 86, sy: GROUND_Y },
    },
    torches: [[42, 344], [298, 344], [748, 344], [978, 344]],
    platforms: [
      { x: 140, y: 380, w: 150 },
      { x: 370, y: 325, w: 170 },
      { x: 620, y: 270, w: 170 },
      { x: 785, y: 375, w: 145 },
    ],
    candles: [
      { x: 455, y: 325 - 12, drop: 'ruby' },
      { x: 855, y: 375 - 12, drop: 'hp' },
    ],
    relic: { id: 'double_jump', sprite: 'relic_violet', name: 'Shadow Wings', desc: 'Double Jump with spectral blue flapping wings!', x: 705, y: 270 - 54 },
    enemies: [
      { type: 'bat', x: 310, y: 240 },
      { type: 'gargoyle', x: 580, y: 195 },
      { type: 'skeleton', x: 490, y: GROUND_Y },
      { type: 'hellhound', x: 780, y: GROUND_Y },
    ],
  },
  6: {
    id: 6, name: 'Upper Gallery', sub: 'Knights’ Crossing', bg: 'cathedral', gx: 2, gy: 1,
    exits: {
      left:  { to: 4, sx: W - 88, sy: GROUND_Y },
      right: { to: 8, sx: 92, sy: GROUND_Y },
      down:  { to: 2, sx: 512, sy: 192, x: 464, w: 96 },
    },
    torches: [[56, 290], [362, 290], [676, 290], [976, 290]],
    platforms: [
      { x: 180, y: 368, w: 150 },
      { x: 430, y: 304, w: 170 },
      { x: 700, y: 368, w: 150 },
    ],
    candles: [
      { x: 255, y: 368 - 12, drop: 'potion' },
      { x: 775, y: 368 - 12, drop: 'mp' },
    ],
    relic: { id: 'hp_vessel', sprite: 'relic_crimson', name: 'Crimson Heart', desc: '+60 Max HP, full heal & pulsing ruby aura!', x: 515, y: 304 - 54 },
    enemies: [
      { type: 'knight', x: 360, y: GROUND_Y },
      { type: 'executioner', x: 760, y: GROUND_Y },
      { type: 'wraith', x: 580, y: 220 },
    ],
  },
  8: {
    id: 8, name: 'Clock Tower', sub: 'Hall of Gears', bg: 'clocktower', gx: 3, gy: 1,
    exits: {
      left:  { to: 6, sx: W - 88, sy: GROUND_Y },
      right: { to: 13, sx: 88, sy: GROUND_Y },
    },
    torches: [[96, 198], [228, 286], [794, 286], [906, 200]],
    platforms: [
      { x: 175, y: 368, w: 165 },
      { x: 420, y: 294, w: 184 },
      { x: 690, y: 368, w: 165 },
    ],
    candles: [
      { x: 258, y: 368 - 12, drop: 'ruby' },
      { x: 512, y: 294 - 12, drop: 'mp' },
      { x: 772, y: 368 - 12, drop: 'potion' },
    ],
    enemies: [
      { type: 'gargoyle', x: 310, y: 215 },
      { type: 'executioner', x: 590, y: GROUND_Y },
      { type: 'cultist', x: 800, y: 255 },
      { type: 'bat', x: 480, y: 175 },
    ],
  },
  13: {
    id: 13, name: 'Clockwork Chapel', sub: 'Before the Throne', bg: 'clocktower', gx: 4, gy: 1,
    type: 'save',
    exits: {
      left:  { to: 8, sx: W - 88, sy: GROUND_Y },
      right: { to: 14, sx: 118, sy: GROUND_Y, bossDoor: true, bossName: 'KRONOS' },
      up:    { to: 15, sx: 140, sy: GROUND_Y, x: 464, w: 96, bossDoor: true, bossName: 'MALAKOR' },
    },
    torches: [[96, 198], [228, 286], [794, 286], [906, 200]],
    platforms: [
      { x: 438, y: 262, w: 148 },
      { x: 180, y: 362, w: 145 },
      { x: 700, y: 362, w: 145 },
    ],
    candles: [
      { x: 252, y: 362 - 12, drop: 'ruby' },
      { x: 772, y: 362 - 12, drop: 'hp' },
    ],
    altar: { x: 512, y: GROUND_Y },
    enemies: [],
  },
  14: {
    id: 14, name: 'Belfry Apex', sub: 'Throne of Iron Hours', bg: 'clocktower', gx: 5, gy: 1,
    type: 'boss', bossId: 'kronos',
    exits: {
      left: { to: 13, sx: W - 96, sy: GROUND_Y },
    },
    torches: [[96, 198], [228, 286], [794, 286], [906, 200]],
    platforms: [
      { x: 128, y: 348, w: 142 },
      { x: 754, y: 348, w: 142 },
    ],
    candles: [],
    enemies: [],
  },

  // === ROW y=0: Crown of Shadow Keep ===
  15: {
    id: 15, name: 'Crimson Sanctum', sub: 'Seat of the Rose Moon', bg: 'sanctum', gx: 4, gy: 0,
    type: 'boss', bossId: 'malakor', finalBoss: true,
    exits: {
      down: { to: 13, sx: 512, sy: 262, x: 100, w: 96 },
    },
    torches: [[148, 360], [368, 365], [656, 365], [876, 360]],
    platforms: [
      { x: 130, y: 346, w: 142 },
      { x: 752, y: 346, w: 142 },
    ],
    candles: [],
    enemies: [],
  },
};

// Deep-clone canonical templates so every New Game can procedurally reshape the castle cleanly!
const BASE_ROOMS = JSON.parse(JSON.stringify(ROOMS));
const BASE_RELICS = Object.values(BASE_ROOMS).filter(r => r.relic).map(r => ({ ...r.relic }));

export let castleSeed = 1;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleArr(arr, rand) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const OPP_DIR = { left: 'right', right: 'left', up: 'down', down: 'up' };
const DIR_VEC = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

// Generates a fresh, guaranteed-connected 16-room Castlevania castle on a 6x4 grid!
// Randomizes topology, boss sanctum wings, relic placements, and aligns EVERY ladder/sewer hatch to real room geometry.
export function generateCastleLayout(seed = null) {
  const s = (seed === null || seed === undefined)
    ? Math.floor(Math.random() * 900000 + 100000)
    : (Number(seed) >>> 0);
  castleSeed = s;
  const rand = mulberry32(s);

  const GW = 6, GH = 4;
  const roomIds = Object.keys(BASE_ROOMS).map(Number);

  // 1. Build a connected 16-cell organic castle shape starting from (0, 2)
  const startCell = { gx: 0, gy: 2 };
  const cells = [startCell];
  const cellKey = (x, y) => `${x},${y}`;
  const cellSet = new Set([cellKey(startCell.gx, startCell.gy)]);
  const edges = new Map(); // cellKey -> Set<dir>
  edges.set(cellKey(startCell.gx, startCell.gy), new Set());

  // Guarantee first step goes right from Rosemoon Bridge so opening sightline is always dramatic
  const firstStep = { gx: 1, gy: 2 };
  cells.push(firstStep);
  cellSet.add(cellKey(firstStep.gx, firstStep.gy));
  edges.set(cellKey(firstStep.gx, firstStep.gy), new Set(['left']));
  edges.get(cellKey(startCell.gx, startCell.gy)).add('right');

  while (cells.length < roomIds.length) {
    // Bias expansion slightly from frontier rooms to form sprawling wings & vertical towers
    const frontier = [];
    for (const c of cells) {
      for (const [dir, [dx, dy]] of Object.entries(DIR_VEC)) {
        const nx = c.gx + dx, ny = c.gy + dy;
        if (nx >= 0 && nx < GW && ny >= 0 && ny < GH && !cellSet.has(cellKey(nx, ny))) {
          frontier.push({ from: c, dir, nx, ny });
        }
      }
    }
    const pick = frontier[Math.floor(rand() * frontier.length)];
    const nc = { gx: pick.nx, gy: pick.ny };
    cells.push(nc);
    const fk = cellKey(pick.from.gx, pick.from.gy);
    const nk = cellKey(nc.gx, nc.gy);
    cellSet.add(nk);
    edges.set(nk, new Set([OPP_DIR[pick.dir]]));
    edges.get(fk).add(pick.dir);
  }

  // Add 2-3 loop shortcuts between adjacent rooms (never sealing or breaking connectivity)
  const adjPairs = [];
  for (const c of cells) {
    const ck = cellKey(c.gx, c.gy);
    for (const dir of ['right', 'down']) {
      const [dx, dy] = DIR_VEC[dir];
      const nk = cellKey(c.gx + dx, c.gy + dy);
      if (cellSet.has(nk) && !edges.get(ck).has(dir)) {
        adjPairs.push({ ck, nk, dir });
      }
    }
  }
  shuffleArr(adjPairs, rand);
  const extraCount = 2 + Math.floor(rand() * 2);
  for (let i = 0; i < Math.min(extraCount, adjPairs.length); i++) {
    const { ck, nk, dir } = adjPairs[i];
    // Keep start room clean (only 1 or 2 exits)
    if (ck === cellKey(0, 2) && edges.get(ck).size >= 2) continue;
    edges.get(ck).add(dir);
    edges.get(nk).add(OPP_DIR[dir]);
  }

  // 2. Compute BFS distances from start cell (0,2)
  const distMap = new Map();
  const q = [cellKey(0, 2)];
  distMap.set(cellKey(0, 2), 0);
  while (q.length) {
    const ck = q.shift();
    const [cx, cy] = ck.split(',').map(Number);
    const d = distMap.get(ck);
    for (const dir of edges.get(ck)) {
      const [dx, dy] = DIR_VEC[dir];
      const nk = cellKey(cx + dx, cy + dy);
      if (!distMap.has(nk)) {
        distMap.set(nk, d + 1);
        q.push(nk);
      }
    }
  }

  // 3. Pick 3 distinct outer boss rooms (Malakor = farthest cell; Vexis & Kronos = next farthest/leaf cells)
  const candidates = cells
    .filter(c => cellKey(c.gx, c.gy) !== cellKey(0, 2) && cellKey(c.gx, c.gy) !== cellKey(1, 2))
    .map(c => {
      const ck = cellKey(c.gx, c.gy);
      return { c, ck, dist: distMap.get(ck) || 1, deg: edges.get(ck).size };
    })
    .sort((a, b) => (b.deg === 1 ? 100 : 0) + b.dist * 10 - ((a.deg === 1 ? 100 : 0) + a.dist * 10));

  // Ensure each boss room is cleanly a dramatic 1-door sanctum when possible
  const pruneToSingleDoor = (target) => {
    const dList = Array.from(edges.get(target.ck));
    if (dList.length <= 1) return;
    // Keep only the neighbor closest to start so connectivity stays 100% intact
    let keepDir = dList[0], bestDist = 999;
    const [cx, cy] = target.ck.split(',').map(Number);
    for (const dir of dList) {
      const [dx, dy] = DIR_VEC[dir];
      const nk = cellKey(cx + dx, cy + dy);
      const dd = distMap.get(nk) ?? 999;
      if (dd < bestDist) { bestDist = dd; keepDir = dir; }
    }
    for (const dir of dList) {
      if (dir === keepDir) continue;
      const [dx, dy] = DIR_VEC[dir];
      const nk = cellKey(cx + dx, cy + dy);
      edges.get(target.ck).delete(dir);
      edges.get(nk).delete(OPP_DIR[dir]);
    }
  };

  // Pick 3 boss cells (only pruning if it won't disconnect another room)
  const bossCells = [];
  for (const cand of candidates) {
    if (bossCells.length >= 3) break;
    bossCells.push(cand);
  }
  const bossRoomIds = [15, 12, 14]; // Malakor, Vexis, Kronos
  const bossOrder = [bossRoomIds[0], ...shuffleArr([bossRoomIds[1], bossRoomIds[2]], rand)];
  const assignedCellToId = new Map();
  const usedCells = new Set();
  const assign = (ck, id) => { assignedCellToId.set(ck, id); usedCells.add(ck); };

  assign(cellKey(0, 2), 0); // Room 0 = Rosemoon Bridge start
  for (let i = 0; i < bossOrder.length && i < bossCells.length; i++) {
    assign(bossCells[i].ck, bossOrder[i]);
    // Trim extra loops from boss cells only when safe
    if (edges.get(bossCells[i].ck).size > 1) {
      const backup = new Map([...edges.entries()].map(([k, v]) => [k, new Set(v)]));
      pruneToSingleDoor(bossCells[i]);
      // Verify all 16 cells stay reachable from start
      const seen = new Set([cellKey(0, 2)]);
      const bq = [cellKey(0, 2)];
      while (bq.length) {
        const k = bq.shift();
        const [x, y] = k.split(',').map(Number);
        for (const d of edges.get(k)) {
          const [dx, dy] = DIR_VEC[d];
          const nk = cellKey(x + dx, y + dy);
          if (!seen.has(nk)) { seen.add(nk); bq.push(nk); }
        }
      }
      if (seen.size < cells.length) {
        edges.clear();
        for (const [k, v] of backup.entries()) edges.set(k, v);
      }
    }
  }

  // Assign save altars (7, 13) to mid/deep non-boss cells
  const remainingCells = cells
    .map(c => ({ c, ck: cellKey(c.gx, c.gy), dist: distMap.get(cellKey(c.gx, c.gy)) || 1 }))
    .filter(x => !usedCells.has(x.ck))
    .sort((a, b) => a.dist - b.dist);

  const midIdx = Math.max(0, Math.floor(remainingCells.length * 0.4));
  const deepIdx = Math.max(0, Math.min(remainingCells.length - 1, Math.floor(remainingCells.length * 0.78)));
  assign(remainingCells[midIdx].ck, 7);
  if (remainingCells[deepIdx].ck !== remainingCells[midIdx].ck) assign(remainingCells[deepIdx].ck, 13);

  // Assign remaining rooms matching vertical biome feel (catacombs low, courtyard/clocktower higher)
  const freeIds = roomIds.filter(id => ![0, 15, 12, 14, 7, 13].includes(id) && ![...assignedCellToId.values()].includes(id));
  const freeCells = remainingCells.filter(x => !usedCells.has(x.ck));
  const cryptIds = shuffleArr(freeIds.filter(id => BASE_ROOMS[id].bg === 'catacombs'), rand);
  const otherIds = shuffleArr(freeIds.filter(id => BASE_ROOMS[id].bg !== 'catacombs'), rand);
  const sortedByDepth = [...freeCells].sort((a, b) => b.c.gy - a.c.gy);
  while (cryptIds.length && sortedByDepth.length) {
    assign(sortedByDepth.shift().ck, cryptIds.shift());
  }
  shuffleArr(sortedByDepth, rand);
  while (otherIds.length && sortedByDepth.length) {
    assign(sortedByDepth.shift().ck, otherIds.shift());
  }

  // Any leftover room ids (safety fallback)
  const stillFreeIds = roomIds.filter(id => ![...assignedCellToId.values()].includes(id));
  const stillFreeCells = cells.map(c => cellKey(c.gx, c.gy)).filter(k => !usedCells.has(k));
  for (let i = 0; i < Math.min(stillFreeIds.length, stillFreeCells.length); i++) {
    assign(stillFreeCells[i], stillFreeIds[i]);
  }

  // 4. Rebuild fresh room objects with spatially aligned platforms, balconies, ladders & sewer grates!
  const idToCell = new Map();
  for (const [ck, id] of assignedCellToId.entries()) {
    const [gx, gy] = ck.split(',').map(Number);
    idToCell.set(id, { gx, gy, ck });
  }

  // Alternate flanking architectural bays ([160, 768]) by vertical edge parity so up & down exits in any room never collide and center (512) stays clear
  const laneChoices = [160, 768];
  const colFlip = new Map();
  const laneFor = (ckA, ckB) => {
    const [gxA, gyA] = ckA.split(',').map(Number);
    const [, gyB] = ckB.split(',').map(Number);
    if (!colFlip.has(gxA)) colFlip.set(gxA, rand() < 0.5 ? 1 : 0);
    const edgeRow = Math.min(gyA, gyB);
    return laneChoices[(edgeRow + colFlip.get(gxA)) % 2];
  };

  for (const id of roomIds) {
    const base = BASE_ROOMS[id];
    const info = idToCell.get(id);
    const rm = JSON.parse(JSON.stringify(base));
    rm.gx = info.gx;
    rm.gy = info.gy;
    rm.exits = {};
    rm.relic = null;

    // Fresh clean platforms array (preserve room's original layout as base, then guarantee a balcony for UP ladder!)
    const gY = BIOME_GROUND_Y[rm.bg] ?? GROUND_Y;
    const dirs = edges.get(info.ck);

    for (const dir of dirs) {
      const [dx, dy] = DIR_VEC[dir];
      const nk = cellKey(info.gx + dx, info.gy + dy);
      const toId = assignedCellToId.get(nk);
      const toBase = BASE_ROOMS[toId];
      const isBoss = toBase.type === 'boss';
      const bossName = isBoss ? BOSS_DEFS[toBase.bossId].name.split(' ').pop() : undefined;

      if (dir === 'right') {
        rm.exits.right = { to: toId, sx: 88, sy: BIOME_GROUND_Y[toBase.bg] ?? GROUND_Y, ...(isBoss ? { bossDoor: true, bossName } : {}) };
      } else if (dir === 'left') {
        rm.exits.left = { to: toId, sx: W - 88, sy: BIOME_GROUND_Y[toBase.bg] ?? GROUND_Y, ...(isBoss ? { bossDoor: true, bossName } : {}) };
      } else if (dir === 'up') {
        const lx = laneFor(info.ck, nk);
        const balY = Math.min(286, gY - 178);
        // Ensure there is an actual stone balcony platform at the foot of the UP ladder AND a mid-step below if needed!
        const hasBalcony = rm.platforms.some(pl => lx + 48 >= pl.x + 12 && lx + 48 <= pl.x + pl.w - 12 && pl.y <= 320);
        if (!hasBalcony) {
          rm.platforms.push({ x: lx - 28, y: balY, w: 152 });
          // Mid stepping platform placed toward the inner side so player can always ascend smoothly even without Double Jump
          const stepX = lx < 400 ? lx + 150 : lx - 142;
          rm.platforms.push({ x: Math.max(88, Math.min(W - 224, stepX)), y: Math.round((balY + gY) * 0.52), w: 136 });
        }
        // Record exact balcony floor Y directly beneath the ladder
        let footY = gY;
        for (const pl of rm.platforms) {
          if (lx + 48 >= pl.x - 4 && lx + 48 <= pl.x + pl.w + 4 && pl.y < footY && pl.y >= 160) footY = pl.y;
        }
        rm.exits.up = {
          to: toId,
          x: lx, w: 96, footY,
          sx: lx + 48,
          sy: (BIOME_GROUND_Y[toBase.bg] ?? GROUND_Y) - 6,
          ...(isBoss ? { bossDoor: true, bossName } : {}),
        };
      } else if (dir === 'down') {
        const dxLane = laneFor(info.ck, nk);
        const toGround = BIOME_GROUND_Y[toBase.bg] ?? GROUND_Y;
        rm.exits.down = {
          to: toId,
          x: dxLane, w: 96,
          sx: dxLane + 48,
          sy: Math.min(286, toGround - 178),
          ...(isBoss ? { bossDoor: true, bossName } : {}),
        };
      }
    }

    // Reposition save altar slightly away from any floor sewer grate if they overlap
    if (rm.altar) {
      rm.altar.y = gY;
      if (rm.exits.down && Math.abs(rm.altar.x - (rm.exits.down.x + 48)) < 110) {
        rm.altar.x = rm.exits.down.x < 400 ? 640 : 380;
      }
    }

    ROOMS[id] = rm;
  }

  // Post-pass: align every DOWN sewer exit's landing Y precisely with the destination room's UP balcony footY
  for (const id of roomIds) {
    const rm = ROOMS[id];
    if (rm.exits && rm.exits.down) {
      const dest = ROOMS[rm.exits.down.to];
      if (dest && dest.exits && dest.exits.up) {
        rm.exits.down.sx = dest.exits.up.x + dest.exits.up.w / 2;
        rm.exits.down.sy = dest.exits.up.footY;
      }
    }
  }

  // 5. Shuffle all 7 Relics across non-boss, non-save, non-start exploration rooms!
  const relicRooms = roomIds
    .filter(id => id !== 0 && ROOMS[id].type !== 'boss' && ROOMS[id].type !== 'save')
    .map(id => ({ id, dist: distMap.get(idToCell.get(id).ck) || 1 }))
    .sort((a, b) => a.dist - b.dist);

  const earlyRelics = BASE_RELICS.filter(r => r.id === 'double_jump' || r.id === 'void_dash');
  const otherRelics = shuffleArr(BASE_RELICS.filter(r => r.id !== 'double_jump' && r.id !== 'void_dash'), rand);
  const earlySlots = shuffleArr(relicRooms.slice(0, Math.min(4, relicRooms.length)), rand);
  const placedIds = new Set();

  earlyRelics.forEach((rel, i) => {
    const slot = earlySlots[i] || relicRooms[i];
    if (!slot) return;
    placedIds.add(slot.id);
    placeRelicInRoom(ROOMS[slot.id], rel);
  });

  const restSlots = shuffleArr(relicRooms.filter(r => !placedIds.has(r.id)), rand);
  otherRelics.forEach((rel, i) => {
    const slot = restSlots[i];
    if (!slot) return;
    placeRelicInRoom(ROOMS[slot.id], rel);
  });

  return s;
}

function placeRelicInRoom(rm, rel) {
  const gY = BIOME_GROUND_Y[rm.bg] ?? GROUND_Y;
  // Choose a scenic elevated platform away from ladders/sewer grates if possible
  const plats = (rm.platforms || []).filter(pl => {
    const cx = pl.x + pl.w / 2;
    if (rm.exits.up && Math.abs(cx - (rm.exits.up.x + 48)) < 90) return false;
    return true;
  });
  if (plats.length) {
    const pick = plats[Math.floor(plats.length / 2)];
    rm.relic = { ...rel, x: Math.round(pick.x + pick.w / 2), y: pick.y - 54 };
  } else {
    let rx = 512;
    if (rm.exits.down && Math.abs(rx - (rm.exits.down.x + 48)) < 110) rx = 310;
    rm.relic = { ...rel, x: rx, y: gY - 58 };
  }
}

// Generate an initial randomized castle layout on load!
generateCastleLayout();

export const TOTAL_RELICS = BASE_RELICS.length;
export const TOTAL_ROOMS = Object.keys(ROOMS).length;
