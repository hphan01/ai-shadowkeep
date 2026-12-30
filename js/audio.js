// Procedural Gothic Web Audio Soundtrack & Character Voice Dialogue Engine

export const AudioSys = {
  ctx: null,
  muted: false,
  bgmTimer: null,
  bgmStep: 0,
  mode: 'castle', // 'castle' | 'library' | 'clocktower' | 'boss' | 'sanctuary' | 'dialogue'
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.28;
    this.master.connect(this.ctx.destination);
    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = 0.24;
    this.bgmGain.connect(this.master);
    this.startBgm();
  },
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.28;
    if (this.muted) VoiceSys.stop();
    return this.muted;
  },
  setMode(m) { this.mode = m; },
  tone(freq, dur, type = 'triangle', vol = 0.3, slideTo = null, delay = 0, target = null) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.012, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(target || this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  },
  noise(dur, vol = 0.22, filterFreq = 1200, type = 'bandpass', delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = type;
    flt.frequency.setValueAtTime(filterFreq, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt); flt.connect(g); g.connect(this.master);
    src.start(t);
  },
  startBgm() {
    if (this.bgmTimer) return;
    const themes = {
      castle: {
        arp: [293.66, 349.23, 440, 587.33, 440, 349.23, 277.18, 349.23, 233.08, 293.66, 440, 523.25, 440, 329.63, 277.18, 220],
        bass: [146.83, 146.83, 116.54, 110.0],
        wave: 'sawtooth', vol: 0.055,
      },
      library: {
        arp: [329.63, 392.0, 493.88, 659.25, 493.88, 392.0, 311.13, 392.0, 261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 246.94, 311.13],
        bass: [164.81, 164.81, 130.81, 123.47],
        wave: 'triangle', vol: 0.085,
      },
      clocktower: {
        arp: [261.63, 311.13, 392.0, 466.16, 392.0, 311.13, 246.94, 392.0, 220.0, 261.63, 329.63, 440.0, 311.13, 261.63, 246.94, 196.0],
        bass: [130.81, 123.47, 110.0, 98.0],
        wave: 'square', vol: 0.036,
      },
      boss: {
        arp: [293.66, 440, 466.16, 440, 554.37, 587.33, 466.16, 440, 293.66, 349.23, 440, 587.33, 554.37, 466.16, 440, 329.63],
        bass: [73.42, 73.42, 87.31, 82.41],
        wave: 'sawtooth', vol: 0.08,
      },
    };
    const tick = () => {
      if (!this.ctx || this.muted || !this.shouldPlay) return;
      const step = this.bgmStep++;
      if (this.mode === 'sanctuary' || this.mode === 'dialogue') {
        const arp = themes.library.arp;
        if (step % 2 === 0) this.tone(arp[step % arp.length] * 0.5, 0.72, 'sine', this.mode === 'dialogue' ? 0.06 : 0.12, null, 0, this.bgmGain);
        if (step % 8 === 0) this.tone(this.mode === 'dialogue' ? 73.42 : 110, 1.4, 'triangle', 0.09, null, 0, this.bgmGain);
        return;
      }
      const th = themes[this.mode] || themes.castle;
      const f = th.arp[step % th.arp.length];
      this.tone(f, this.mode === 'boss' ? 0.19 : 0.24, th.wave, th.vol, null, 0, this.bgmGain);
      this.tone(f * 1.004, this.mode === 'boss' ? 0.14 : 0.19, 'triangle', 0.06, null, 0, this.bgmGain);
      if (step % 4 === 0) {
        const bf = th.bass[Math.floor(step / 4) % th.bass.length];
        this.tone(bf, this.mode === 'boss' ? 0.55 : 0.72, 'triangle', this.mode === 'boss' ? 0.22 : 0.16, null, 0, this.bgmGain);
        if (this.mode === 'boss') this.tone(bf * 2, 0.22, 'sawtooth', 0.075, null, 0, this.bgmGain);
      }
      if (this.mode === 'clocktower' && step % 2 === 0) {
        this.noise(0.03, 0.07, step % 4 === 0 ? 1850 : 2900, 'highpass');
      }
      if (this.mode === 'boss' && step % 2 === 0) {
        this.noise(0.05, 0.085, step % 4 === 0 ? 180 : 2800, 'bandpass');
      }
    };
    this.bgmTimer = setInterval(tick, 182);
  },
  shouldPlay: false,
  slash(combo) {
    const base = combo === 4 ? 610 : combo === 3 ? 340 : combo === 2 ? 430 : 520;
    this.noise(combo === 3 ? 0.17 : 0.11, combo === 3 ? 0.34 : 0.24, base * 3, 'bandpass');
    this.tone(base, 0.12, 'sawtooth', 0.12, base * 0.32);
  },
  parry(perfect = false) {
    this.tone(perfect ? 1046.5 : 520, perfect ? 0.38 : 0.16, 'triangle', perfect ? 0.28 : 0.16, perfect ? 1567 : 380);
    if (perfect) this.tone(1567.98, 0.42, 'sine', 0.22, null, 0.04);
    this.noise(0.09, 0.22, 3200, 'highpass');
  },
  hit(heavy = false) {
    this.noise(heavy ? 0.14 : 0.08, heavy ? 0.35 : 0.25, heavy ? 600 : 1250, 'bandpass');
    this.tone(heavy ? 120 : 190, 0.12, 'square', heavy ? 0.18 : 0.12, 48);
  },
  spell() {
    this.tone(240, 0.22, 'sawtooth', 0.16, 780);
    this.tone(480, 0.28, 'triangle', 0.16, 220, 0.05);
    this.noise(0.24, 0.18, 2100, 'highpass', 0.02);
  },
  dash() {
    this.noise(0.14, 0.2, 950, 'bandpass');
    this.tone(310, 0.11, 'sine', 0.12, 90);
  },
  jump(dbl = false) {
    this.tone(dbl ? 260 : 170, 0.11, 'triangle', 0.13, dbl ? 520 : 340);
  },
  gem() {
    this.tone(880, 0.11, 'sine', 0.14);
    this.tone(1318.5, 0.16, 'triangle', 0.13, null, 0.055);
  },
  heal() {
    [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => this.tone(n, 0.25, 'triangle', 0.14, null, i * 0.06));
  },
  levelUp() {
    [293.66, 369.99, 440, 587.33, 739.99, 880].forEach((n, i) => this.tone(n, 0.32, 'triangle', 0.18, null, i * 0.075));
  },
  hurt() {
    this.tone(150, 0.18, 'sawtooth', 0.2, 52);
    this.noise(0.14, 0.26, 480, 'lowpass');
  },
  sealBreak() {
    this.tone(110, 0.65, 'sawtooth', 0.26, 55);
    [220, 277.18, 329.63, 440, 659.25].forEach((n, i) => this.tone(n, 0.72, 'triangle', 0.2, null, i * 0.08));
  },
  doorSeal() {
    this.tone(92, 0.38, 'square', 0.22, 42);
    this.noise(0.32, 0.28, 340, 'lowpass');
  },
  typeTick(pitch = 1.0) {
    this.tone(420 * pitch, 0.024, 'triangle', 0.032);
  },
  bossRoar() {
    this.tone(95, 0.65, 'sawtooth', 0.26, 42);
    this.tone(142, 0.55, 'triangle', 0.2, 55, 0.04);
    this.noise(0.55, 0.22, 320, 'lowpass');
  },
  bossDie() {
    for (let i = 0; i < 6; i++) {
      this.noise(0.22, 0.28, 300 + i * 260, 'bandpass', i * 0.16);
      this.tone(180 - i * 18, 0.3, 'sawtooth', 0.2, 38, i * 0.16);
    }
    [293.66, 349.23, 440, 587.33, 739.99, 880, 1174.66].forEach((n, i) => this.tone(n, 0.65, 'triangle', 0.2, null, 0.95 + i * 0.08));
  },
  wingFlap() {
    this.noise(0.18, 0.18, 1650, 'bandpass');
    this.tone(280, 0.14, 'sine', 0.12, 620);
    this.tone(540, 0.16, 'triangle', 0.08, 880, 0.04);
  },
  chargeTick(tier = 0) {
    const f = tier >= 2 ? 520 : tier === 1 ? 340 : 210;
    this.tone(f, 0.10, 'sawtooth', 0.06, f * 1.18);
    this.tone(f * 1.5, 0.12, 'triangle', 0.045, f * 1.8);
  },
  fireball(tier = 1) {
    this.noise(tier >= 2 ? 0.38 : 0.24, tier >= 2 ? 0.32 : 0.22, tier >= 2 ? 520 : 880, 'bandpass');
    this.tone(tier >= 2 ? 150 : 220, tier >= 2 ? 0.42 : 0.26, 'sawtooth', tier >= 2 ? 0.22 : 0.15, 58);
    this.tone(tier >= 2 ? 300 : 410, 0.24, 'triangle', 0.14, 120, 0.03);
  },
  explode(big = false) {
    this.noise(big ? 0.48 : 0.26, big ? 0.38 : 0.24, big ? 380 : 620, 'lowpass');
    this.tone(big ? 115 : 165, big ? 0.42 : 0.24, 'sawtooth', big ? 0.24 : 0.16, 36);
  },
  uiAwakenStart() {
    if (!this.ctx || this.muted) return;
    const rev = this.getReverb() || this.master;
    // Deep cosmic void drop + ethereal silver shimmer
    this.tone(98, 2.2, 'sine', 0.24, 55, 0, rev);
    this.tone(196, 1.9, 'triangle', 0.11, 293.66, 0.15, rev);
    this.tone(587.33, 1.6, 'sine', 0.08, 880, 0.35, rev);
    this.noise(1.5, 0.12, 420, 'bandpass', 0.05);
  },
  uiHeartbeat(intense = false) {
    if (!this.ctx || this.muted) return;
    const v = intense ? 0.34 : 0.24;
    this.tone(68, 0.16, 'sine', v, 38, 0);
    this.tone(56, 0.24, 'sine', v * 0.88, 32, 0.19);
    if (intense) this.noise(0.18, 0.12, 1800, 'highpass', 0.16);
  },
  uiSpark(progress = 0.5) {
    if (!this.ctx || this.muted) return;
    const rev = this.getReverb() || this.master;
    const base = 420 + progress * 680;
    this.noise(0.08, 0.12, 2600 + progress * 2400, 'bandpass');
    this.tone(base, 0.16, 'sine', 0.075, base * 1.45, 0, rev);
  },
  uiBurst() {
    if (!this.ctx || this.muted) return;
    const rev = this.getReverb() || this.master;
    // Blinding Ultra Instinct silver-cosmic awakening chord + roaring astral wind
    this.tone(65.41, 2.4, 'sawtooth', 0.18, 49, 0, rev);
    this.tone(130.81, 2.2, 'triangle', 0.22, 130.81, 0, rev);
    [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((n, i) => {
      this.tone(n, 2.1 - i * 0.12, i % 2 === 0 ? 'sine' : 'triangle', 0.14, n * 1.005, i * 0.03, rev);
    });
    this.noise(1.85, 0.28, 1250, 'bandpass', 0.02);
  },
  getReverb() {
    if (!this.ctx) return null;
    if (this._reverb) return this._reverb;
    const len = Math.floor(this.ctx.sampleRate * 1.65);
    const buf = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.55);
      }
    }
    const conv = this.ctx.createConvolver();
    conv.buffer = buf;
    const wet = this.ctx.createGain();
    wet.gain.value = 0.44;
    conv.connect(wet);
    wet.connect(this.master);
    this._reverb = conv;
    return conv;
  },
};

// Gothic Demonic Voice Dialogue Engine:
// Blends Web Audio dark cathedral formant growl/sub-octave resonance + tuned Web Speech narration
// so bosses sound cavernous and demonic rather than thin/robotic.
export const VoiceSys = {
  enabled: true,
  speaking: false,
  currentUtter: null,
  activeNodes: [],
  syllableTimer: null,
  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) this.stop();
    return this.enabled;
  },
  stop() {
    this.speaking = false;
    if (this.syllableTimer) { clearInterval(this.syllableTimer); this.syllableTimer = null; }
    for (const n of this.activeNodes) {
      try { n.stop(); } catch (_) {}
      try { n.disconnect(); } catch (_) {}
    }
    this.activeNodes = [];
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch (_) {}
  },
  pickVoice(prefs = []) {
    try {
      const voices = window.speechSynthesis.getVoices() || [];
      // Prefer high-quality natural/neural male voices over harsh robotic synths
      const qualityBoost = (v) => {
        const n = v.name.toLowerCase();
        let s = 0;
        if (n.includes('natural') || n.includes('neural') || n.includes('premium') || n.includes('enhanced')) s += 40;
        if (n.includes('google uk english male') || n.includes('daniel') || n.includes('arthur') || n.includes('ryan') || n.includes('george') || n.includes('guy')) s += 26;
        if (n.includes('male') || n.includes('david') || n.includes('mark') || n.includes('alex') || n.includes('aaron')) s += 14;
        if (n.includes('espeak') || n.includes('compact') || n.includes('robot')) s -= 30;
        if (v.lang.toLowerCase().startsWith('en')) s += 10;
        return s;
      };
      for (const p of prefs) {
        const pl = p.toLowerCase();
        const matches = voices.filter(v => v.name.toLowerCase().includes(pl));
        if (matches.length) {
          matches.sort((a, b) => qualityBoost(b) - qualityBoost(a));
          return matches[0];
        }
      }
      const en = voices.filter(v => v.lang.toLowerCase().startsWith('en'));
      if (en.length) {
        en.sort((a, b) => qualityBoost(b) - qualityBoost(a));
        return en[0];
      }
      return voices[0] || null;
    } catch (_) {
      return null;
    }
  },
  playDemonPresence(text, timbre = 'demon') {
    if (!AudioSys.ctx || AudioSys.muted || timbre === 'hero') return;
    const ctx = AudioSys.ctx;
    const reverb = AudioSys.getReverb();
    const now = ctx.currentTime;
    // Estimate spoken duration gently (clamped 1.4s - 6.5s)
    const words = Math.max(1, text.trim().split(/\s+/).length);
    const dur = Math.min(6.2, Math.max(1.4, words * 0.28));

    // 1. Sub-octave guttural throat drone (gives chest weight behind boss speech)
    const baseHz = timbre === 'reaper' ? 62 : timbre === 'lich' ? 82 : 55;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const oscSub = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = timbre === 'reaper' ? 'square' : 'sawtooth';
    oscSub.type = 'sine';
    osc1.frequency.setValueAtTime(baseHz, now);
    osc2.frequency.setValueAtTime(baseHz * (timbre === 'reaper' ? 1.503 : 1.012), now);
    oscSub.frequency.setValueAtTime(baseHz * 0.5, now);

    // Subtle sinister LFO vibrato / demonic growl tremor
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    lfo.frequency.value = timbre === 'reaper' ? 14 : timbre === 'lich' ? 5.8 : 8.5;
    lfoG.gain.value = timbre === 'demon' ? 4.5 : 3.2;
    lfo.connect(lfoG);
    lfoG.connect(osc1.frequency);
    lfoG.connect(osc2.frequency);

    // Dual vowel-formant bandpass filters swept per syllable
    const f1 = ctx.createBiquadFilter();
    const f2 = ctx.createBiquadFilter();
    f1.type = 'bandpass'; f1.Q.value = 3.2;
    f2.type = 'bandpass'; f2.Q.value = 4.0;
    f1.frequency.setValueAtTime(timbre === 'lich' ? 420 : 280, now);
    f2.frequency.setValueAtTime(timbre === 'reaper' ? 1240 : 880, now);

    const mix = ctx.createGain();
    mix.gain.setValueAtTime(0.0001, now);
    mix.gain.linearRampToValueAtTime(timbre === 'demon' ? 0.19 : 0.14, now + 0.09);
    mix.gain.setValueAtTime(timbre === 'demon' ? 0.15 : 0.11, now + dur * 0.8);
    mix.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.35);

    const dry = ctx.createGain();
    dry.gain.value = 0.38;

    osc1.connect(f1); osc2.connect(f2);
    oscSub.connect(mix);
    f1.connect(mix); f2.connect(mix);
    mix.connect(dry); dry.connect(AudioSys.master);
    if (reverb) mix.connect(reverb);

    // 2. Breath / tomb whisper texture for Vexis & Malakor
    const noiseLen = Math.max(1, Math.floor(ctx.sampleRate * (dur + 0.2)));
    const nBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const nd = nBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) nd[i] = Math.random() * 2 - 1;
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = nBuf;
    const nFlt = ctx.createBiquadFilter();
    nFlt.type = 'bandpass';
    nFlt.frequency.value = timbre === 'lich' ? 1650 : timbre === 'reaper' ? 980 : 620;
    nFlt.Q.value = 2.6;
    const nG = ctx.createGain();
    nG.gain.setValueAtTime(0.0001, now);
    nG.gain.linearRampToValueAtTime(timbre === 'lich' ? 0.095 : 0.055, now + 0.1);
    nG.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.2);
    nSrc.connect(nFlt); nFlt.connect(nG);
    nG.connect(AudioSys.master);
    if (reverb) nG.connect(reverb);

    // Opening ominous gothic brass/bell impact matching boss identity
    if (timbre === 'reaper') {
      AudioSys.tone(196, 1.1, 'triangle', 0.14, 188, 0, reverb || AudioSys.master);
      AudioSys.tone(392, 0.9, 'sine', 0.09, 384, 0.02, reverb || AudioSys.master);
    } else if (timbre === 'lich') {
      AudioSys.tone(146.83, 1.0, 'sine', 0.12, 138, 0, reverb || AudioSys.master);
      AudioSys.tone(220, 0.95, 'triangle', 0.08, 207, 0.04, reverb || AudioSys.master);
    } else {
      AudioSys.tone(73.42, 1.1, 'sawtooth', 0.11, 58, 0, reverb || AudioSys.master);
      AudioSys.tone(110, 0.9, 'triangle', 0.12, 82, 0.03, reverb || AudioSys.master);
    }

    // Animate formant vowel frequencies along word cadence
    const vowelPairs = [
      [270, 820], [420, 1080], [340, 1480], [520, 960], [290, 740], [460, 1280],
    ];
    let step = 0;
    this.syllableTimer = setInterval(() => {
      if (!AudioSys.ctx || !this.speaking) {
        clearInterval(this.syllableTimer); this.syllableTimer = null; return;
      }
      const pair = vowelPairs[step % vowelPairs.length];
      const t = AudioSys.ctx.currentTime;
      const mult = timbre === 'lich' ? 1.25 : timbre === 'reaper' ? 1.1 : 0.92;
      f1.frequency.exponentialRampToValueAtTime(Math.max(120, pair[0] * mult), t + 0.09);
      f2.frequency.exponentialRampToValueAtTime(Math.max(300, pair[1] * mult), t + 0.09);
      osc1.frequency.exponentialRampToValueAtTime(baseHz * (0.94 + Math.random() * 0.14), t + 0.11);
      step++;
      if (step > words * 2.2) {
        clearInterval(this.syllableTimer); this.syllableTimer = null;
      }
    }, 140);

    osc1.start(now); osc2.start(now); oscSub.start(now); lfo.start(now); nSrc.start(now);
    const stopAt = now + dur + 0.45;
    osc1.stop(stopAt); osc2.stop(stopAt); oscSub.stop(stopAt); lfo.stop(stopAt); nSrc.stop(stopAt);
    this.activeNodes.push(osc1, osc2, oscSub, lfo, nSrc);
  },
  speak(text, profile = { timbre: 'demon', pitch: 0.78, rate: 0.86, prefs: [] }, onEnd = null) {
    this.stop();
    if (!this.enabled || AudioSys.muted) {
      this.speaking = false;
      return false;
    }
    this.speaking = true;
    const timbre = profile.timbre || (profile.pitch < 0.85 ? 'demon' : 'hero');
    // Launch rich Web Audio demonic cathedral voice bed (non-robotic!)
    if (timbre !== 'hero') this.playDemonPresence(text, timbre);

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setTimeout(() => { this.speaking = false; if (onEnd) onEnd(); }, Math.min(3500, text.length * 42));
      return true;
    }
    try {
      const ut = new SpeechSynthesisUtterance(text);
      const voice = this.pickVoice(profile.prefs);
      if (voice) ut.voice = voice;
      // Keep TTS pitch natural (>= 0.74) to eliminate harsh robotic artifacts while demonic audio bed provides deep monster rumble
      ut.pitch = timbre === 'hero' ? 1.0 : Math.max(0.74, profile.pitch || 0.78);
      ut.rate = profile.rate || (timbre === 'hero' ? 0.96 : 0.86);
      ut.volume = timbre === 'hero' ? 0.94 : 0.82;
      this.currentUtter = ut;
      ut.onend = () => {
        if (this.currentUtter === ut) {
          if (this.syllableTimer) { clearInterval(this.syllableTimer); this.syllableTimer = null; }
          this.speaking = false;
          if (onEnd) onEnd();
        }
      };
      ut.onerror = () => {
        if (this.currentUtter === ut) {
          if (this.syllableTimer) { clearInterval(this.syllableTimer); this.syllableTimer = null; }
          this.speaking = false;
          if (onEnd) onEnd();
        }
      };
      window.speechSynthesis.speak(ut);
      return true;
    } catch (_) {
      this.speaking = false;
      return false;
    }
  },
};
