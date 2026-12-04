/* ============================================================================
 * 바람의 궁수 · WIND ARCHER — game.js
 * 화면·입력·사운드·연출. 규칙은 core.js(WA)가 담당한다.
 * ==========================================================================*/
(function () {
  'use strict';

  const T = WA.T;
  const $ = function (id) { return document.getElementById(id); };
  const canvas = $('field');
  const ctx = canvas.getContext('2d');

  /* --------------------------------------------------------------- 상태 */
  const S = {
    screen: 'home',
    save: null,
    run: null,
    result: null,
    aim: { active: false, sx: 0, sy: 0, cx: 0, cy: 0, angle: 0.9, power: 0, valid: false },
    view: { w: 0, h: 0, scale: 1, ground: 0, dpr: 1 },
    effects: [],
    texts: [],
    petals: [],
    clouds: [],
    birds: [],
    trees: [],
    rocks: [],
    tufts: [],
    flowers: [],
    trail: [],
    scene: { seed: 1 },
    last: 0,
    time: 0,
    shake: 0,
    hintT: 0,
    hudCache: '',
    raf: 0,
  };

  /* --------------------------------------------------------------- 유틸 */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd01() { return Math.random(); }
  function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function sx(x) { return x * S.view.scale; }
  function sy(y) { return S.view.ground - y * S.view.scale; }
  function sw(w) { return w * S.view.scale; }

  /* --------------------------------------------------------------- 사운드 */
  const Sound = {
    ctx: null,
    muted: false,
    drawOsc: null,
    drawGain: null,
    init: function () {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch (e) { this.ctx = null; }
    },
    ok: function () { return this.ctx && !this.muted; },
    env: function (node, t0, a, d, peak) {
      const g = node.gain;
      g.setValueAtTime(0.0001, t0);
      g.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
      g.exponentialRampToValueAtTime(0.0001, t0 + a + d);
    },
    tone: function (freq, dur, type, peak, slide) {
      if (!this.ok()) return;
      const c = this.ctx, t0 = c.currentTime;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
      this.env(g, t0, 0.012, dur, peak || 0.12);
      o.connect(g).connect(c.destination);
      o.start(t0); o.stop(t0 + dur + 0.06);
    },
    noise: function (dur, peak, freq, sweep, type) {
      if (!this.ok()) return;
      const c = this.ctx, t0 = c.currentTime;
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource(); src.buffer = buf;
      const f = c.createBiquadFilter(); f.type = type || 'bandpass';
      f.frequency.setValueAtTime(freq || 1200, t0);
      if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(80, sweep), t0 + dur);
      f.Q.value = 0.9;
      const g = c.createGain();
      this.env(g, t0, 0.008, dur, peak || 0.16);
      src.connect(f).connect(g).connect(c.destination);
      src.start(t0); src.stop(t0 + dur + 0.02);
    },
    drawStart: function () {
      if (!this.ok()) return;
      const c = this.ctx, t0 = c.currentTime;
      this.drawOsc = c.createOscillator();
      this.drawGain = c.createGain();
      this.drawOsc.type = 'sawtooth';
      this.drawOsc.frequency.setValueAtTime(70, t0);
      this.drawGain.gain.setValueAtTime(0.0001, t0);
      this.drawGain.gain.exponentialRampToValueAtTime(0.05, t0 + 0.08);
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
      this.drawOsc.connect(f).connect(this.drawGain).connect(c.destination);
      this.drawOsc.start(t0);
    },
    drawMove: function (power) {
      if (!this.ok() || !this.drawOsc) return;
      const t = this.ctx.currentTime;
      this.drawOsc.frequency.setTargetAtTime(70 + power * 190, t, 0.03);
      this.drawGain.gain.setTargetAtTime(0.02 + power * 0.05, t, 0.05);
    },
    drawStop: function () {
      if (!this.drawOsc) return;
      try { this.drawOsc.stop(); } catch (e) { /* noop */ }
      this.drawOsc = null; this.drawGain = null;
    },
    release: function (power) {
      this.drawStop();
      this.tone(180 + power * 120, 0.14, 'triangle', 0.16, 60);
      this.noise(0.26, 0.13, 2600, 700, 'bandpass');
    },
    hit: function () {
      this.tone(420, 0.09, 'square', 0.13, 180);
      this.noise(0.12, 0.15, 900, 300, 'lowpass');
    },
    bull: function () {
      this.hit();
      this.tone(880, 0.12, 'sine', 0.1);
      setTimeout(function () { Sound.tone(1320, 0.16, 'sine', 0.09); }, 70);
    },
    boom: function () {
      this.noise(0.55, 0.3, 420, 90, 'lowpass');
      this.tone(70, 0.4, 'sine', 0.2, 38);
    },
    blocked: function () { this.tone(140, 0.1, 'square', 0.1, 90); this.noise(0.1, 0.1, 500, 200, 'lowpass'); },
    coin: function () { this.tone(1180, 0.08, 'square', 0.07); setTimeout(function(){ Sound.tone(1560, 0.1, 'square', 0.06); }, 60); },
    clear: function () {
      const notes = [523, 659, 784, 1046];
      for (let i = 0; i < notes.length; i++) {
        (function (n, i) { setTimeout(function () { Sound.tone(n, 0.24, 'triangle', 0.13); }, i * 105); })(notes[i], i);
      }
    },
    fail: function () {
      this.tone(330, 0.2, 'triangle', 0.11, 220);
      setTimeout(function () { Sound.tone(247, 0.32, 'triangle', 0.1, 160); }, 150);
    },
    round: function () { this.tone(660, 0.12, 'sine', 0.1); setTimeout(function(){ Sound.tone(990, 0.16, 'sine', 0.09); }, 90); },
  };

  /* --------------------------------------------------------------- 세이브 */
  function loadSave() {
    let raw = null;
    try { raw = localStorage.getItem(T.saveKey); } catch (e) { raw = null; }
    S.save = WA.loadSave(raw);
    Sound.muted = !!S.save.muted;
    syncSoundIcons();
  }
  function persist() {
    try { localStorage.setItem(T.saveKey, WA.saveJson(S.save)); } catch (e) { /* noop */ }
  }
  function syncSoundIcons() {
    const list = document.querySelectorAll('.js-sound');
    for (let i = 0; i < list.length; i++) list[i].classList.toggle('is-muted', !!Sound.muted);
  }

  /* --------------------------------------------------------------- 화면 전환 */
  function goHome() {
    S.screen = 'home';
    $('screen-play').classList.remove('is-on');
    $('screen-home').classList.add('is-on');
    closeModal();
    renderHome();
  }

  function goPlay() {
    S.screen = 'play';
    $('screen-home').classList.remove('is-on');
    $('screen-play').classList.add('is-on');
    closeModal();
    resize();
  }

  function startStage(id) {
    const save = S.save;
    const n = WA.stageCount();
    const sid = clamp(parseInt(id, 10) || 1, 1, n);
    if (sid > save.unlocked) return;
    S.run = WA.newRun(save, sid, 'stage', (Date.now() % 900000) + 1);
    S.result = null;
    S.effects = []; S.texts = []; S.trail = [];
    S.aim.active = false; S.aim.power = 0; S.aim.valid = false;
    S.hintT = 3.6;
    buildScene(sid * 37 + 11);
    goPlay();
    $('hud-stage').textContent = '스테이지 ' + sid;
    $('hud-name').textContent = S.run.name;
    showHint(S.run.hint);
    updateHud(true);
    Sound.init();
  }

  function startEndless() {
    S.run = WA.newRun(S.save, 1, 'endless', (Date.now() % 900000) + 7);
    S.result = null;
    S.effects = []; S.texts = []; S.trail = [];
    S.aim.active = false; S.aim.power = 0; S.aim.valid = false;
    S.hintT = 4.2;
    buildScene(4242);
    goPlay();
    $('hud-stage').textContent = '무한 챌린지';
    $('hud-name').textContent = '라운드 1';
    showHint(S.run.hint);
    updateHud(true);
    Sound.init();
  }

  function retry() {
    if (!S.run) return;
    if (S.run.mode === 'endless') startEndless();
    else startStage(S.run.stage);
  }

  function nextStage() {
    if (!S.run) return;
    const n = Math.min(WA.stageCount(), S.run.stage + 1);
    if (S.run.stage >= WA.stageCount()) { goHome(); return; }
    startStage(n);
  }

  /* --------------------------------------------------------------- 홈 */
  function renderHome() {
    const save = S.save;
    $('home-coins').textContent = (save.coins || 0).toLocaleString();
    const n = WA.stageCount();
    let cleared = 0;
    for (let i = 1; i <= n; i++) if (save.best[i]) cleared += 1;
    $('home-progress').textContent = cleared + ' / ' + n;
    const next = clamp(save.unlocked || 1, 1, n);
    const cfg = WA.stageConfig(next);
    $('continue-label').textContent = (cleared >= n ? '다시 도전 · 스테이지 ' : '스테이지 ') + next + ' · ' + cfg.name;
    $('home-best').textContent = save.endlessBest ? '무한 최고 ' + save.endlessBest.toLocaleString() + '점' : '';

    const grid = $('stage-grid');
    grid.innerHTML = '';
    for (let i = 1; i <= n; i++) {
      const b = document.createElement('button');
      const locked = i > (save.unlocked || 1);
      const stars = save.stars[i] || 0;
      b.className = 'stage-card' + (locked ? ' is-lock' : '') + (save.best[i] ? ' is-clear' : '') +
        (!locked && !save.best[i] ? ' is-new' : '');
      b.dataset.stage = String(i);
      if (locked) {
        b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/></svg>';
      } else {
        b.innerHTML = '<span class="no">' + i + '</span><span class="st">' +
          [1, 2, 3].map(function (k) { return '<i class="' + (stars >= k ? 'on' : '') + '"></i>'; }).join('') +
          '</span>';
      }
      grid.appendChild(b);
    }
  }

  /* --------------------------------------------------------------- 화면 크기 */
  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, rect.width), h = Math.max(1, rect.height);
    S.view.w = w; S.view.h = h; S.view.dpr = dpr;
    S.view.scale = w / T.worldW;
    S.view.ground = h * 0.87;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    buildSky();
  }

  function buildSky() {
    const v = S.view;
    const vh = v.ground / v.scale;           // 지면 위로 보이는 월드 높이
    const rng = mulberry(9173);
    S.clouds = [];
    for (let i = 0; i < 9; i++) {
      S.clouds.push({
        x: rng() * 78 - 6, y: vh * (0.34 + rng() * 0.62), s: 0.85 + rng() * 1.5,
        a: 0.5 + rng() * 0.4, d: 0.2 + rng() * 0.5,
      });
    }
    S.birds = [];
    for (let i = 0; i < 4; i++) {
      S.birds.push({ x: rng() * 70, y: vh * (0.55 + rng() * 0.3), s: 0.5 + rng() * 0.6, p: rng() * 6.28 });
    }
  }

  function buildScene(seed) {
    const rng = mulberry(seed || 1);
    S.scene.seed = seed;
    S.trees = [];
    const spots = [2.5, 7, 13, 18.5, 23, 31, 37.5, 44, 51, 57.5, 64, 67.5];
    for (let i = 0; i < spots.length; i++) {
      S.trees.push({ x: spots[i] + rng() * 1.4, s: 0.62 + rng() * 0.55, t: rng() });
    }
    S.tufts = [];
    for (let i = 0; i < 34; i++) S.tufts.push({ x: rng() * 74 - 2, s: 0.5 + rng() * 0.9, p: rng() * 6.28 });
    S.flowers = [];
    for (let i = 0; i < 22; i++) {
      S.flowers.push({ x: rng() * 74 - 2, c: rng() < 0.5 ? '#fff3f6' : '#ffe680', s: 0.5 + rng() * 0.7 });
    }
    S.rocks = [];
    for (let i = 0; i < 7; i++) S.rocks.push({ x: rng() * 72, s: 0.6 + rng() * 0.7 });
    S.petals = [];
    for (let i = 0; i < 16; i++) {
      S.petals.push({ x: rng() * 72, y: 6 + rng() * 34, s: 0.4 + rng() * 0.6, p: rng() * 6.28, o: rng() });
    }
  }

  /* --------------------------------------------------------------- HUD */
  function showHint(text) {
    const el = $('hint');
    el.textContent = text;
    el.classList.remove('is-hide');
    S.hintT = Math.max(2.4, Math.min(5.5, text.length * 0.055));
  }

  function updateHud(force) {
    const run = S.run;
    if (!run) return;
    const wind = WA.windAt(run, run.t);
    const dir = wind >= 0 ? '→' : '←';
    const mag = Math.abs(wind).toFixed(1);
    const key = [run.score, run.arrows, run.arrowsMax, run.combo, dir, mag, run.round, run.phase].join('|');
    if (!force && key === S.hudCache) return;
    S.hudCache = key;

    $('hud-score').textContent = run.score.toLocaleString();
    $('hud-wind-dir').textContent = dir;
    $('hud-wind-val').textContent = mag;
    const chip = $('hud-wind');
    chip.classList.toggle('is-calm', Math.abs(wind) < 0.6);
    chip.classList.toggle('is-strong', Math.abs(wind) > 3.2);

    const dots = $('hud-arrows');
    if (dots.childElementCount !== run.arrowsMax) {
      dots.innerHTML = '';
      for (let i = 0; i < run.arrowsMax; i++) dots.appendChild(document.createElement('i'));
    }
    for (let i = 0; i < dots.children.length; i++) {
      dots.children[i].classList.toggle('used', i >= run.arrows);
    }
    const combo = $('hud-combo');
    combo.classList.toggle('is-off', run.combo < 2);
    combo.innerHTML = '콤보 <b>' + run.combo + '</b>';
    if (run.mode === 'endless') $('hud-name').textContent = '라운드 ' + run.round;
  }

  /* --------------------------------------------------------------- 입력 */
  function relPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function onDown(e) {
    if (S.screen !== 'play' || !S.run) return;
    if (!$('modal').hidden) return;
    if (S.run.phase !== 'aim') return;
    Sound.init();
    const p = relPos(e);
    S.aim.active = true;
    S.aim.sx = p.x; S.aim.sy = p.y;
    S.aim.cx = p.x; S.aim.cy = p.y;
    S.aim.power = 0; S.aim.valid = false;
    S.aim.angle = Math.PI / 4;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    Sound.drawStart();
    $('power-bar').classList.add('is-on');
    e.preventDefault();
  }

  function onMove(e) {
    if (!S.aim.active) return;
    const p = relPos(e);
    S.aim.cx = p.x; S.aim.cy = p.y;
    const dx = S.aim.sx - p.x;
    const dy = p.y - S.aim.sy;   // 화면 y는 아래로 증가 → 뒤로 당길수록(아래) 위로 쏜다
    const len = Math.sqrt(dx * dx + dy * dy);
    const power = clamp(len / T.maxDragPx, 0, 1);
    let ang = Math.atan2(dy, dx);
    if (!isFinite(ang)) ang = Math.PI / 2;
    ang = clamp(ang, 0.06, Math.PI - 0.06);
    S.aim.angle = ang;
    S.aim.power = power;
    S.aim.valid = power >= T.aimMinPower;
    $('power-fill').style.width = Math.round(power * 100) + '%';
    $('power-pct').textContent = Math.round(power * 100) + '%';
    $('power-ang').textContent = Math.round(ang * 180 / Math.PI) + '°';
    Sound.drawMove(power);
    if (power > T.aimMinPower && S.hintT > 0) { S.hintT = 0; $('hint').classList.add('is-hide'); }
    e.preventDefault();
  }

  function onUp(e) {
    if (!S.aim.active) return;
    S.aim.active = false;
    $('power-bar').classList.remove('is-on');
    Sound.drawStop();
    const run = S.run;
    if (!run || run.phase !== 'aim') return;
    if (!S.aim.valid) {
      $('hint').classList.remove('is-hide');
      $('hint').textContent = '화면을 더 뒤로 당겨 보세요';
      S.hintT = 1.6;
      return;
    }
    const r = WA.fire(run, S.aim.angle, S.aim.power);
    if (r.ok) {
      S.trail = [];
      Sound.release(S.aim.power);
      $('hint').classList.add('is-hide');
      S.aim.power = 0;
    }
    if (e) e.preventDefault();
  }

  /* --------------------------------------------------------------- 틱 */
  function handleEvents() {
    const run = S.run;
    if (!run) return;
    const evs = WA.drainEvents(run);
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i];
      if (e.type === 'shoot') { /* 발사 */ }
      else if (e.type === 'hit') {
        const x = sx(e.x), y = sy(e.y);
        const gold = e.tag === 'bull';
        burst(x, y, gold ? 18 : 11, gold ? ['#ffe27a', '#fff6c9', '#ffb347'] : ['#f8e6c2', '#e8c58f', '#c8996a'], 150);
        ring(x, y, gold ? 40 : 26, gold ? '#ffd75e' : '#fff3d6');
        pushText(x, y - 10, '+' + e.pts + (gold ? '  정중앙!' : e.tag === 'boss' ? '  명중!' : ''), gold ? '#c98a05' : '#4f7d62', gold ? 20 : 16);
        if (gold) { Sound.bull(); S.shake = Math.max(S.shake, 5); }
        else Sound.hit();
        vibrate(gold ? 18 : 9);
      } else if (e.type === 'kill') {
        burst(sx(e.x), sy(e.y), e.boss ? 30 : 14, e.boss ? ['#d8cbb0', '#b7a68a', '#f0e7d3'] : ['#e8c58f', '#c8996a', '#f6efdd'], e.boss ? 230 : 140);
      } else if (e.type === 'boom') {
        const x = sx(e.x), y = sy(e.y);
        burst(x, y, 30, ['#ffb347', '#ff8a3d', '#ffe27a', '#ffffff'], 260);
        ring(x, y, sw(e.r) * 2.2, 'rgba(255,170,70,0.9)');
        pushText(x, y - 26, '펑!', '#d1621b', 19);
        Sound.boom();
        S.shake = Math.max(S.shake, 14);
        vibrate(26);
      } else if (e.type === 'blocked') {
        Sound.blocked();
        pushText(sx(run.arrow ? run.arrow.x : 30), sy(run.arrow ? run.arrow.y : 20), '막힘', '#8a6a45', 14);
      } else if (e.type === 'ground') {
        dust(sx(e.x), sy(e.y));
      } else if (e.type === 'round') {
        $('hud-name').textContent = '라운드 ' + e.round;
        showHint('라운드 ' + e.round + ' · 바람 ' + (e.wind >= 0 ? '→ ' : '← ') + Math.abs(e.wind).toFixed(1) + ' m/s');
        flashBanner('ROUND ' + e.round);
        Sound.round();
      } else if (e.type === 'clear') {
        Sound.clear();
        for (let k = 0; k < 24; k++) {
          burst(sx(20 + Math.random() * 40), sy(8 + Math.random() * 30), 3,
            ['#ffd75e', '#8ad368', '#fff3d6', '#ff9f6b'], 120);
        }
      } else if (e.type === 'win') {
        Sound.clear();
        S.shake = Math.max(S.shake, 6);
        for (let k = 0; k < 30; k++) {
          setTimeout(function () {
            burst(sx(10 + Math.random() * 50), sy(20 + Math.random() * 30), 4,
              ['#ffd75e', '#8ad368', '#fff3d6', '#ff9f6b', '#bfe6ff'], 150);
          }, k * 35);
        }
        setTimeout(showResult, 620);
      } else if (e.type === 'over') {
        Sound.fail();
        setTimeout(showResult, 620);
      }
    }
  }

  function vibrate(ms) {
    if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { /* noop */ } }
  }

  /* --------------------------------------------------------------- 이펙트 */
  function burst(x, y, n, colors, spd) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (0.4 + Math.random()) * (spd || 160);
      S.effects.push({
        kind: 'p', x: x, y: y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
        life: 0, max: 0.5 + Math.random() * 0.6,
        size: 2 + Math.random() * 3.4,
        c: colors[(Math.random() * colors.length) | 0],
        rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 9,
      });
    }
  }
  function dust(x, y) {
    for (let i = 0; i < 8; i++) {
      S.effects.push({
        kind: 'p', x: x, y: y,
        vx: (Math.random() - 0.5) * 90, vy: -20 - Math.random() * 40,
        life: 0, max: 0.45 + Math.random() * 0.3, size: 2 + Math.random() * 2.4,
        c: '#d9cba6', rot: 0, spin: 0,
      });
    }
  }
  function ring(x, y, r, color) {
    S.effects.push({ kind: 'ring', x: x, y: y, r0: r * 0.25, r1: r, life: 0, max: 0.45, c: color });
  }
  function pushText(x, y, text, color, size) {
    S.texts.push({ x: x, y: y, text: text, c: color || '#3f6553', s: size || 15, life: 0, max: 1.1 });
  }
  function flashBanner(text) {
    S.texts.push({ x: S.view.w / 2, y: S.view.h * 0.32, text: text, c: '#2f7a4e', s: 30, life: 0, max: 1.3, banner: true });
  }

  function updateEffects(dt) {
    for (let i = S.effects.length - 1; i >= 0; i--) {
      const e = S.effects[i];
      e.life += dt;
      if (e.life >= e.max) { S.effects.splice(i, 1); continue; }
      if (e.kind === 'p') {
        e.vy += 620 * dt;
        e.x += e.vx * dt; e.y += e.vy * dt;
        e.rot += e.spin * dt;
        e.vx *= 0.99;
      }
    }
    for (let i = S.texts.length - 1; i >= 0; i--) {
      const t = S.texts[i];
      t.life += dt;
      if (t.life >= t.max) { S.texts.splice(i, 1); continue; }
      if (!t.banner) t.y -= 26 * dt;
    }
    S.shake = Math.max(0, S.shake - dt * 42);
  }

  function drawEffects() {
    for (let i = 0; i < S.effects.length; i++) {
      const e = S.effects[i];
      const k = e.life / e.max;
      if (e.kind === 'ring') {
        const r = lerp(e.r0, e.r1, 1 - Math.pow(1 - k, 2));
        ctx.globalAlpha = (1 - k) * 0.9;
        ctx.strokeStyle = e.c;
        ctx.lineWidth = 3 * (1 - k) + 1;
        ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, 6.2832); ctx.stroke();
      } else {
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = e.c;
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(e.rot);
        ctx.fillRect(-e.size / 2, -e.size / 2, e.size, e.size * 0.8);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < S.texts.length; i++) {
      const t = S.texts[i];
      const k = t.life / t.max;
      ctx.globalAlpha = k < 0.75 ? 1 : (1 - (k - 0.75) / 0.25);
      ctx.font = '900 ' + (t.banner ? t.s : t.s) + 'px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = t.banner ? 5 : 4;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.c;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  /* --------------------------------------------------------------- 배경 */
  const THEMES = {
    1: { top: '#79c8f0', mid: '#b6e6ff', low: '#e9f8ff', sun: '#fff2ad', glow: '#fff9d4',
      far: '#bfe0ba', far2: '#a9d4a2', hill: '#a8dd7c', hill2: '#83cc61', gr: '#8bd469', gr2: '#69b950', gr3: '#53a03f' },
    2: { top: '#6fc4ef', mid: '#b0e4ff', low: '#e6f7ff', sun: '#fff6bf', glow: '#fffbdc',
      far: '#b9dcae', far2: '#a3d096', hill: '#a3db78', hill2: '#7ec95e', gr: '#88d166', gr2: '#66b74e', gr3: '#4f9c3d' },
    3: { top: '#86cff2', mid: '#c2eaff', low: '#eefaff', sun: '#fff3b6', glow: '#fffae0',
      far: '#c2e2bd', far2: '#a8d5a2', hill: '#aee083', hill2: '#89cf68', gr: '#8fd76d', gr2: '#6dbd53', gr3: '#57a642' },
    4: { top: '#8fc9e8', mid: '#cfe9f7', low: '#fdf6dd', sun: '#ffe9a3', glow: '#fff6cf',
      far: '#c6ddb4', far2: '#aed29c', hill: '#b2dc84', hill2: '#8cca6a', gr: '#94d370', gr2: '#72b957', gr3: '#5aa345' },
    5: { top: '#74bde8', mid: '#b3e2ff', low: '#eaf7ff', sun: '#fff2b0', glow: '#fff8d2',
      far: '#b0d3ab', far2: '#98c692', hill: '#9fd577', hill2: '#7bc25c', gr: '#85cd64', gr2: '#63b34c', gr3: '#4e9c3c' },
  };

  function palette() {
    const run = S.run;
    const th = run ? (run.theme || 1) : 1;
    return THEMES[th] || THEMES[1];
  }

  function drawSky(now) {
    const v = S.view, p = palette();
    const g = ctx.createLinearGradient(0, 0, 0, v.ground);
    g.addColorStop(0, p.top);
    g.addColorStop(0.55, p.mid);
    g.addColorStop(1, p.low);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, v.w, v.ground + 2);

    // 해
    const sunX = v.w * 0.73, sunY = v.h * 0.115, sunR = Math.max(20, v.w * 0.085);
    const rg = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 3.4);
    rg.addColorStop(0, p.glow);
    rg.addColorStop(0.35, 'rgba(255,250,214,0.55)');
    rg.addColorStop(1, 'rgba(255,250,214,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(sunX, sunY, sunR * 3.4, 0, 6.2832); ctx.fill();
    ctx.fillStyle = p.sun;
    ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, 6.2832); ctx.fill();
  }

  function drawCloud(x, y, s, alpha) {
    const r = 14 * s;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 6.2832);
    ctx.arc(x + r * 0.95, y - r * 0.32, r * 0.78, 0, 6.2832);
    ctx.arc(x - r * 0.92, y + r * 0.12, r * 0.66, 0, 6.2832);
    ctx.arc(x + r * 0.2, y + r * 0.35, r * 0.72, 0, 6.2832);
    ctx.fill();
    ctx.fillStyle = 'rgba(168,205,226,0.35)';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.1, y + r * 0.52, r * 1.15, r * 0.32, 0, 0, 6.2832);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawClouds(dt) {
    const wind = S.run ? WA.windAt(S.run, S.run.t) : 0;
    for (let i = 0; i < S.clouds.length; i++) {
      const c = S.clouds[i];
      c.x += (0.5 + c.d + wind * 0.5) * dt;
      if (c.x > 78) c.x = -10;
      if (c.x < -12) c.x = 76;
      drawCloud(sx(c.x), sy(c.y), c.s, c.a);
    }
  }

  function drawBirds(dt) {
    const wind = S.run ? WA.windAt(S.run, S.run.t) : 0;
    ctx.strokeStyle = 'rgba(90,130,140,0.55)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < S.birds.length; i++) {
      const b = S.birds[i];
      b.x += (0.8 + wind * 0.7) * dt;
      if (b.x > 78) b.x = -8;
      const x = sx(b.x), y = sy(b.y) + Math.sin(S.time * 1.4 + b.p) * 6;
      const w = 7 * b.s;
      ctx.beginPath();
      ctx.moveTo(x - w, y);
      ctx.quadraticCurveTo(x - w * 0.4, y - w * 0.7, x, y);
      ctx.quadraticCurveTo(x + w * 0.4, y - w * 0.7, x + w, y);
      ctx.stroke();
    }
  }

  function ridge(points, fill, alpha) {
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(sx(points[0][0]), sy(points[0][1]));
    for (let i = 1; i < points.length - 1; i++) {
      const p = points[i], n = points[i + 1];
      const mx = (p[0] + n[0]) / 2, my = (p[1] + n[1]) / 2;
      ctx.quadraticCurveTo(sx(p[0]), sy(p[1]), sx(mx), sy(my));
    }
    ctx.lineTo(sx(points[points.length - 1][0]), sy(points[points.length - 1][1]));
    ctx.lineTo(sx(82), sy(-52));
    ctx.lineTo(sx(-8), sy(-52));
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function terrainFill(offset, fill, alpha) {
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(sx(-6), sy(WA.terrainY(-6) + offset));
    for (let x = -6; x <= 78; x += 1) ctx.lineTo(sx(x), sy(WA.terrainY(x) + offset));
    ctx.lineTo(sx(78), sy(-52));
    ctx.lineTo(sx(-6), sy(-52));
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawLandscape() {
    const p = palette();
    // 아득한 산맥
    ridge([[-8, 46], [2, 62], [12, 48], [22, 66], [33, 50], [43, 64], [54, 48],
      [64, 62], [74, 50], [82, 58]], p.far2, 0.42);
    ridge([[-8, 32], [4, 46], [14, 34], [24, 48], [34, 36], [44, 50], [54, 37],
      [64, 50], [74, 38], [82, 45]], p.far2, 0.6);
    ridge([[-8, 22], [6, 33], [16, 24], [25, 35], [35, 26], [45, 37], [55, 27],
      [65, 38], [78, 29]], p.far, 0.85);
    // 오른쪽 뒤편 큰 산 (배경 장식 — 판정에는 관여하지 않음)
    const mg = ctx.createLinearGradient(0, sy(100), 0, sy(0));
    mg.addColorStop(0, '#e8f3f0');
    mg.addColorStop(0.16, '#c9dfcd');
    mg.addColorStop(0.5, '#a6c9a9');
    mg.addColorStop(1, '#8db894');
    ridge([[30, 10], [38, 26], [44, 44], [50, 62], [56, 80], [62, 96], [67, 86],
      [72, 66], [76, 46], [80, 30]], mg, 1);
    // 눈 덮인 봉우리
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.moveTo(sx(58.5), sy(84));
    ctx.lineTo(sx(62), sy(96));
    ctx.lineTo(sx(65.4), sy(86));
    ctx.lineTo(sx(63.6), sy(88.5));
    ctx.lineTo(sx(62), sy(85));
    ctx.lineTo(sx(60.4), sy(88.6));
    ctx.closePath();
    ctx.fill();
    // 산허리 숲 점묘
    ctx.fillStyle = 'rgba(120,168,124,0.5)';
    for (let i = 0; i < 42; i++) {
      const t = i / 42;
      const bx = sx(32 + t * 46);
      const by = sy(12 + 40 * Math.pow(t, 0.7) + ((i * 37) % 11) * 1.1);
      ctx.beginPath();
      ctx.arc(bx, by, 1.6 + ((i * 13) % 4) * 0.5, 0, 6.2832);
      ctx.fill();
    }
    // 능선 빛
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(1.6, S.view.scale * 0.26);
    ctx.beginPath();
    ctx.moveTo(sx(30), sy(10));
    ctx.quadraticCurveTo(sx(46), sy(52), sx(62), sy(96));
    ctx.stroke();
    // 산등성이 위 먼 성채
    (function () {
      const cx = sx(70.5), base = sy(62);
      const u = S.view.scale;
      ctx.fillStyle = 'rgba(248,242,226,0.95)';
      ctx.fillRect(cx - u * 1.9, base - u * 3.0, u * 3.8, u * 3.0);
      ctx.fillRect(cx - u * 2.8, base - u * 4.0, u * 1.2, u * 4.0);
      ctx.fillRect(cx + u * 1.6, base - u * 3.6, u * 1.2, u * 3.6);
      ctx.fillStyle = 'rgba(226,140,110,0.92)';
      ctx.beginPath(); ctx.moveTo(cx - u * 3.0, base - u * 4.0); ctx.lineTo(cx - u * 2.2, base - u * 5.2); ctx.lineTo(cx - u * 1.4, base - u * 4.0); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + u * 1.4, base - u * 3.6); ctx.lineTo(cx + u * 2.2, base - u * 4.8); ctx.lineTo(cx + u * 3.0, base - u * 3.6); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx - u * 2.2, base - u * 3.0); ctx.lineTo(cx, base - u * 5.0); ctx.lineTo(cx + u * 2.2, base - u * 3.0); ctx.closePath(); ctx.fill();
    })();
    // 능선 뒤 안개
    const hz = ctx.createLinearGradient(0, sy(34), 0, sy(6));
    hz.addColorStop(0, 'rgba(255,255,255,0)');
    hz.addColorStop(1, 'rgba(255,255,255,0.42)');
    ctx.fillStyle = hz;
    ctx.fillRect(0, sy(34), S.view.w, sy(6) - sy(34));
  }

  function drawGround() {
    const p = palette();
    // 흙(어두운 단면)
    terrainFill(-1.6, p.gr3, 0.9);
    // 잔디
    const g = ctx.createLinearGradient(0, sy(30), 0, sy(-6));
    g.addColorStop(0, p.hill);
    g.addColorStop(0.62, p.gr);
    g.addColorStop(1, p.gr2);
    terrainFill(0, g, 1);
    // 능선 하이라이트
    ctx.strokeStyle = 'rgba(226,255,190,0.75)';
    ctx.lineWidth = Math.max(2, S.view.scale * 0.4);
    ctx.beginPath();
    ctx.moveTo(sx(-6), sy(WA.terrainY(-6)));
    for (let x = -6; x <= 78; x += 1) ctx.lineTo(sx(x), sy(WA.terrainY(x)));
    ctx.stroke();
  }

  function drawForeground() {
    const p = palette();
    ctx.fillStyle = p.gr3;
    ctx.beginPath();
    ctx.moveTo(sx(-6), sy(-3));
    ctx.quadraticCurveTo(sx(16), sy(-9), sx(34), sy(-4));
    ctx.quadraticCurveTo(sx(52), sy(-1), sx(78), sy(-8));
    ctx.lineTo(sx(78), sy(-40));
    ctx.lineTo(sx(-6), sy(-40));
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.moveTo(sx(-6), sy(-3));
    ctx.quadraticCurveTo(sx(16), sy(-9), sx(34), sy(-4));
    ctx.quadraticCurveTo(sx(52), sy(-1), sx(78), sy(-8));
    ctx.lineTo(sx(78), sy(-11));
    ctx.quadraticCurveTo(sx(52), sy(-4), sx(34), sy(-7));
    ctx.quadraticCurveTo(sx(16), sy(-12), sx(-6), sy(-6));
    ctx.closePath();
    ctx.fill();
    // 앞쪽 풀잎
    ctx.strokeStyle = 'rgba(38,92,40,0.55)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const x = -4 + i * 5.4;
      const y = sy(-6) + Math.sin(i * 2.1) * 8;
      const sway = Math.sin(S.time * 1.4 + i) * 4;
      ctx.beginPath();
      ctx.moveTo(sx(x), y);
      ctx.quadraticCurveTo(sx(x) + sway * 0.4, y - 16, sx(x) + sway, y - 30);
      ctx.stroke();
    }
  }

  function groundAt(x) { return WA.terrainY(x); }

  function drawTree(x, s, tone) {
    const px = sx(x), py = sy(groundAt(x));
    const u = S.view.scale;
    const h = (7 + tone * 4) * s * u;
    ctx.fillStyle = '#a9744a';
    ctx.fillRect(px - 1.2 * u * s, py - h * 0.42, 2.4 * u * s, h * 0.46);
    const c1 = tone > 0.55 ? '#63b24a' : '#78c45c';
    const c2 = tone > 0.55 ? '#7ac95c' : '#8fd26f';
    ctx.fillStyle = c1;
    ctx.beginPath(); ctx.arc(px, py - h * 0.6, 3.1 * s * u, 0, 6.2832); ctx.fill();
    ctx.fillStyle = c2;
    ctx.beginPath(); ctx.arc(px - 2.1 * s * u, py - h * 0.48, 2.3 * s * u, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.arc(px + 2.3 * s * u, py - h * 0.5, 2.0 * s * u, 0, 6.2832); ctx.fill();
  }

  function drawScenery() {
    for (let i = 0; i < S.trees.length; i++) drawTree(S.trees[i].x, S.trees[i].s, S.trees[i].t);

    // 풀숲
    ctx.strokeStyle = 'rgba(52,120,54,0.5)';
    ctx.lineWidth = Math.max(1.2, S.view.scale * 0.22);
    ctx.lineCap = 'round';
    for (let i = 0; i < S.tufts.length; i++) {
      const t = S.tufts[i];
      const x = sx(t.x), y = sy(groundAt(t.x)) + 3;
      const sway = Math.sin(S.time * 1.6 + t.p) * 2.6 * t.s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + sway * 0.4, y - 6 * t.s, x + sway, y - 11 * t.s);
      ctx.stroke();
    }
    // 꽃
    for (let i = 0; i < S.flowers.length; i++) {
      const f = S.flowers[i];
      const x = sx(f.x), y = sy(groundAt(f.x)) + 4;
      ctx.fillStyle = f.c;
      const r = Math.max(1.4, 1.9 * f.s * (S.view.scale / 5.6));
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#ffd75e';
      ctx.beginPath(); ctx.arc(x, y, Math.max(0.6, r * 0.42), 0, 6.2832); ctx.fill();
    }
    // 바위
    for (let i = 0; i < S.rocks.length; i++) {
      const r = S.rocks[i];
      const x = sx(r.x), y = sy(groundAt(r.x)) + 2;
      ctx.fillStyle = 'rgba(170,182,158,0.85)';
      ctx.beginPath();
      ctx.ellipse(x, y, 3.4 * r.s, 2.2 * r.s, 0, 0, 6.2832);
      ctx.fill();
    }
  }

  /* --------------------------------------------------------------- 표적 */
  function shadowEllipse(x, y, rx, ry, alpha) {
    ctx.globalAlpha = alpha === undefined ? 0.16 : alpha;
    ctx.fillStyle = '#2f6b33';
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.2832); ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawRing(x, y, r, c) {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
  }

  function drawTargetBase(t) {
    const u = S.view.scale;
    const x = sx(t.x), y = sy(t.y), r = sw(t.r);
    shadowEllipse(x, sy(t.y - t.r) + 3, r * 1.0, r * 0.24, 0.18);
    // 받침대
    ctx.strokeStyle = '#a9744a';
    ctx.lineWidth = Math.max(2, u * 0.42);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - r * 0.55, y + r * 0.72);
    ctx.lineTo(x - r * 0.95, sy(t.y - t.r) + 2);
    ctx.moveTo(x + r * 0.55, y + r * 0.72);
    ctx.lineTo(x + r * 0.95, sy(t.y - t.r) + 2);
    ctx.stroke();
    // 과녁판
    ctx.fillStyle = '#e7d6b4';
    ctx.beginPath(); ctx.arc(x, y, r + Math.max(1.5, u * 0.22), 0, 6.2832); ctx.fill();
    drawRing(x, y, r, '#fbf4e2');
    drawRing(x, y, r * 0.78, '#f4a261');
    drawRing(x, y, r * 0.54, '#fdf7e8');
    drawRing(x, y, r * 0.3, '#e05252');
    drawRing(x, y, r * 0.11, '#ffd75e');
    ctx.strokeStyle = 'rgba(160,120,70,0.35)';
    ctx.lineWidth = Math.max(1, u * 0.16);
    ctx.beginPath(); ctx.arc(x, y, r * 0.9, 0, 6.2832); ctx.stroke();
  }

  function drawMoveRail(t) {
    const u = S.view.scale;
    const x0 = sx(t.x0 - t.amp), x1 = sx(t.x0 + t.amp), y = sy(t.y0 + t.r * 1.5);
    ctx.strokeStyle = 'rgba(150,110,70,0.55)';
    ctx.lineWidth = Math.max(2, u * 0.34);
    ctx.setLineDash([u * 0.7, u * 0.6]);
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    ctx.setLineDash([]);
    // 매달린 줄
    const x = sx(t.x), ry = sy(t.y - t.r) - Math.max(2, u * 0.3);
    ctx.strokeStyle = '#b98d5c';
    ctx.lineWidth = Math.max(1.4, u * 0.2);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, ry); ctx.stroke();
  }

  function drawBarrel(t) {
    const u = S.view.scale;
    const x = sx(t.x), y = sy(t.y), r = sw(t.r);
    shadowEllipse(x, sy(t.y - t.r) + 3, r * 1.1, r * 0.28, 0.18);
    const w = r * 1.7, h = r * 2.1;
    const sway = Math.sin(S.time * 2 + t.id) * 0.04;
    ctx.save();
    ctx.translate(x, sy(t.y - t.r));
    ctx.rotate(sway);
    // 통 몸통
    const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, '#a86a35');
    g.addColorStop(0.42, '#c98b4d');
    g.addColorStop(1, '#8f5729');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-w * 0.42, 0);
    ctx.quadraticCurveTo(-w * 0.56, h * 0.5, -w * 0.42, h);
    ctx.lineTo(w * 0.42, h);
    ctx.quadraticCurveTo(w * 0.56, h * 0.5, w * 0.42, 0);
    ctx.closePath();
    ctx.fill();
    // 테
    ctx.strokeStyle = '#6f4a24';
    ctx.lineWidth = Math.max(1.6, u * 0.24);
    for (let k = 0.18; k <= 0.9; k += 0.36) {
      ctx.beginPath();
      ctx.moveTo(-w * 0.47, h * k);
      ctx.lineTo(w * 0.47, h * k);
      ctx.stroke();
    }
    // 윗면
    ctx.fillStyle = '#8a5527';
    ctx.beginPath(); ctx.ellipse(0, 0, w * 0.42, w * 0.16, 0, 0, 6.2832); ctx.fill();
    // 심지
    ctx.strokeStyle = '#5d4a35';
    ctx.lineWidth = Math.max(1.4, u * 0.2);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(w * 0.2, -h * 0.18, w * 0.34, -h * 0.26); ctx.stroke();
    const sp = 0.5 + Math.sin(S.time * 9 + t.id) * 0.35;
    ctx.fillStyle = 'rgba(255,196,80,' + (0.6 + sp * 0.4) + ')';
    ctx.beginPath(); ctx.arc(w * 0.34, -h * 0.26, Math.max(1.8, u * 0.3) * (0.8 + sp * 0.4), 0, 6.2832); ctx.fill();
    ctx.restore();
  }

  function drawShield(t) {
    const u = S.view.scale;
    const sr = WA.shieldRect(t);
    const x = sx(sr.x), y = sy(sr.y), w = sw(sr.w), h = sw(sr.h);
    ctx.save();
    ctx.fillStyle = '#a97445';
    ctx.strokeStyle = '#7d5028';
    ctx.lineWidth = Math.max(1.4, u * 0.2);
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y - h / 2);
    ctx.lineTo(x + w / 2, y - h / 2);
    ctx.lineTo(x + w / 2, y + h * 0.32);
    ctx.quadraticCurveTo(x, y + h * 0.62, x - w / 2, y + h * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(125,80,40,0.55)';
    ctx.lineWidth = Math.max(1, u * 0.12);
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y - h * 0.1); ctx.lineTo(x + w / 2, y - h * 0.1);
    ctx.moveTo(x - w / 2, y + h * 0.16); ctx.lineTo(x + w / 2, y + h * 0.16);
    ctx.stroke();
    ctx.fillStyle = '#d9c79b';
    ctx.beginPath(); ctx.arc(x, y + h * 0.02, Math.max(1.6, w * 0.2), 0, 6.2832); ctx.fill();
    ctx.restore();
  }

  function drawBoss(t) {
    const u = S.view.scale;
    const x = sx(t.x), y = sy(t.y), w = sw(t.w), h = sw(t.h);
    shadowEllipse(x, sy(t.y - t.h / 2) + 3, w * 0.6, w * 0.14, 0.2);
    const left = x - w / 2, top = y - h / 2;
    // 성벽 몸통
    const g = ctx.createLinearGradient(left, top, left + w, top);
    g.addColorStop(0, '#efe4cc');
    g.addColorStop(0.5, '#f8f0dc');
    g.addColorStop(1, '#ddcfb2');
    ctx.fillStyle = g;
    ctx.fillRect(left, top + h * 0.12, w, h * 0.88);
    // 총안
    ctx.fillStyle = '#efe4cc';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(left + w * (0.04 + i * 0.25), top, w * 0.13, h * 0.16);
    }
    // 옥탑(지붕)
    ctx.fillStyle = '#e8836a';
    ctx.beginPath();
    ctx.moveTo(left - w * 0.06, top + h * 0.14);
    ctx.lineTo(x, top - h * 0.16);
    ctx.lineTo(left + w * 1.06, top + h * 0.14);
    ctx.closePath(); ctx.fill();
    // 벽돌 결
    ctx.strokeStyle = 'rgba(185,168,138,0.6)';
    ctx.lineWidth = Math.max(1, u * 0.12);
    for (let r = 0; r < 5; r++) {
      const yy = top + h * (0.26 + r * 0.14);
      ctx.beginPath(); ctx.moveTo(left + w * 0.05, yy); ctx.lineTo(left + w * 0.95, yy); ctx.stroke();
      for (let c = 0; c < 3; c++) {
        const xx = left + w * (0.2 + c * 0.25) + (r % 2 ? w * 0.12 : 0);
        ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + h * 0.14); ctx.stroke();
      }
    }
    // 문
    ctx.fillStyle = '#8f6239';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.13, top + h);
    ctx.lineTo(x - w * 0.13, top + h * 0.76);
    ctx.quadraticCurveTo(x, top + h * 0.63, x + w * 0.13, top + h * 0.76);
    ctx.lineTo(x + w * 0.13, top + h);
    ctx.closePath(); ctx.fill();
    // 창
    ctx.fillStyle = '#7a5a3a';
    ctx.fillRect(x - w * 0.3, top + h * 0.32, w * 0.09, h * 0.12);
    ctx.fillRect(x + w * 0.21, top + h * 0.32, w * 0.09, h * 0.12);
    // 깃발
    ctx.strokeStyle = '#b98d5c';
    ctx.lineWidth = Math.max(1.4, u * 0.18);
    ctx.beginPath(); ctx.moveTo(x, top - h * 0.16); ctx.lineTo(x, top - h * 0.34); ctx.stroke();
    const wave = Math.sin(S.time * 3) * w * 0.04;
    ctx.fillStyle = '#e05252';
    ctx.beginPath();
    ctx.moveTo(x, top - h * 0.34);
    ctx.quadraticCurveTo(x + w * 0.14, top - h * 0.32 + wave, x + w * 0.26, top - h * 0.27);
    ctx.quadraticCurveTo(x + w * 0.14, top - h * 0.24 + wave, x, top - h * 0.22);
    ctx.closePath(); ctx.fill();
    // 체력
    const hpW = w * 0.86, hpH = Math.max(5, u * 0.6);
    const bx = x - hpW / 2, by = top - h * 0.44;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(bx, by, hpW, hpH, hpH / 2); } else { ctx.rect(bx, by, hpW, hpH); }
    ctx.fill();
    const frac = Math.max(0, t.hp / t.hpMax);
    ctx.fillStyle = frac > 0.5 ? '#7cc45f' : (frac > 0.25 ? '#ffc93c' : '#e05252');
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(bx + 1.5, by + 1.5, Math.max(0, (hpW - 3) * frac), hpH - 3, hpH / 2); }
    else { ctx.rect(bx + 1.5, by + 1.5, Math.max(0, (hpW - 3) * frac), hpH - 3); }
    ctx.fill();
    if (t.flash > 0) {
      ctx.globalAlpha = t.flash * 1.6;
      ctx.fillStyle = '#fff8d0';
      ctx.fillRect(left, top, w, h * 1.02);
      ctx.globalAlpha = 1;
    }
  }

  function drawWalls() {
    if (!S.run) return;
    const u = S.view.scale;
    for (let i = 0; i < S.run.walls.length; i++) {
      const w = S.run.walls[i];
      const x = sx(w.x - w.w / 2), y = sy(w.y + w.h / 2), ww = sw(w.w), hh = sw(w.h);
      shadowEllipse(sx(w.x), sy(w.y - w.h / 2) + 3, ww * 0.8, ww * 0.25, 0.16);
      if (w.k === 'wood') {
        ctx.fillStyle = '#b07a45';
        ctx.fillRect(x, y, ww, hh);
        ctx.strokeStyle = '#8c5c31';
        ctx.lineWidth = Math.max(1, u * 0.14);
        for (let k = 1; k < 4; k++) {
          ctx.beginPath(); ctx.moveTo(x + (ww * k) / 4, y); ctx.lineTo(x + (ww * k) / 4, y + hh); ctx.stroke();
        }
      } else {
        const g = ctx.createLinearGradient(x, y, x + ww, y);
        g.addColorStop(0, '#e9dfc6');
        g.addColorStop(0.5, '#f5edda');
        g.addColorStop(1, '#d9cdb0');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, ww, hh);
        ctx.strokeStyle = 'rgba(180,164,132,0.7)';
        ctx.lineWidth = Math.max(1, u * 0.12);
        const rows = Math.max(2, Math.round(hh / (u * 1.6)));
        for (let r = 1; r < rows; r++) {
          const yy = y + (hh * r) / rows;
          ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + ww, yy); ctx.stroke();
          if (r % 2) {
            ctx.beginPath(); ctx.moveTo(x + ww * 0.5, yy); ctx.lineTo(x + ww * 0.5, yy + hh / rows); ctx.stroke();
          }
        }
        // 윗면 하이라이트
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.fillRect(x, y, ww, Math.max(1.5, u * 0.2));
      }
    }
  }

  function drawTargets() {
    if (!S.run) return;
    const list = S.run.targets;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (!t.alive) continue;
      if (t.flash > 0) t.flash = Math.max(0, t.flash - 0.03);
      if (t.k === 'move') drawMoveRail(t);
      if (t.k === 'target' || t.k === 'move') drawTargetBase(t);
      else if (t.k === 'shield') { drawTargetBase(t); drawShield(t); }
      else if (t.k === 'barrel') drawBarrel(t);
      else if (t.k === 'boss') drawBoss(t);
      if (t.k === 'move' || t.k === 'shield') {
        // 이름표(작은 표식) 생략 — 대신 반짝임
        const x = sx(t.x), y = sy(t.y) - sw(t.r) - 6;
        ctx.globalAlpha = 0.5 + Math.sin(S.time * 3 + i) * 0.3;
        ctx.fillStyle = t.k === 'shield' ? '#7b9bd4' : '#f0a35e';
        ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  /* --------------------------------------------------------------- 궁수 */
  function drawBow(anchorX, anchorY, angle, pull, u) {
    const L = 2.65 * u, B = 0.62 * u;
    ctx.save();
    ctx.translate(anchorX, anchorY);
    ctx.rotate(-angle);
    // 활 몸체
    ctx.strokeStyle = '#8b5a2b';
    ctx.lineWidth = Math.max(2, u * 0.3);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -L);
    ctx.quadraticCurveTo(B * 1.15, -L * 0.55, B, 0);
    ctx.quadraticCurveTo(B * 1.15, L * 0.55, 0, L);
    ctx.stroke();
    ctx.strokeStyle = '#c49a63';
    ctx.lineWidth = Math.max(1, u * 0.12);
    ctx.stroke();
    // 시위
    const back = -pull * 1.25 * u;
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = Math.max(1, u * 0.1);
    ctx.beginPath();
    ctx.moveTo(0, -L);
    ctx.lineTo(back, 0);
    ctx.lineTo(0, L);
    ctx.stroke();
    // 손잡이
    ctx.fillStyle = '#8a6239';
    ctx.fillRect(B * 0.55, -u * 0.42, u * 0.34, u * 0.84);
    // 화살
    if (pull > 0.01) {
      const tipX = 1.5 * u;
      ctx.strokeStyle = '#b98d5c';
      ctx.lineWidth = Math.max(1.5, u * 0.16);
      ctx.beginPath(); ctx.moveTo(back, 0); ctx.lineTo(tipX, 0); ctx.stroke();
      ctx.fillStyle = '#8a6239';
      ctx.beginPath();
      ctx.moveTo(tipX + u * 0.28, 0);
      ctx.lineTo(tipX - u * 0.1, -u * 0.16);
      ctx.lineTo(tipX - u * 0.1, u * 0.16);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e05252';
      ctx.beginPath();
      ctx.moveTo(back + u * 0.1, 0); ctx.lineTo(back + u * 0.55, -u * 0.22); ctx.lineTo(back + u * 0.62, 0);
      ctx.lineTo(back + u * 0.55, u * 0.22); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawArcher() {
    const u = S.view.scale;
    const bx = sx(T.archerX), by = sy(T.archerY);
    const aiming = S.aim.active && S.aim.power > 0.02;
    const angle = aiming ? S.aim.angle : 0.18;
    const pull = aiming ? S.aim.power : 0;

    // 발밑 언덕
    ctx.fillStyle = '#7cc85c';
    ctx.beginPath();
    ctx.ellipse(bx + 2.6 * u, sy(0) + 8, 11 * u, 9.6 * u, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#95d872';
    ctx.beginPath();
    ctx.ellipse(bx + 1.8 * u, sy(0) + 8, 7.6 * u, 7.8 * u, 0, Math.PI, 0);
    ctx.fill();
    shadowEllipse(bx, by + u * 0.25, u * 2.0, u * 0.42, 0.2);

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(aiming ? -0.05 : 0);

    // 다리
    ctx.strokeStyle = '#6b4a30';
    ctx.lineWidth = Math.max(2.2, u * 0.34);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-u * 0.5, 0); ctx.lineTo(-u * 0.2, -u * 2.5);
    ctx.moveTo(u * 0.75, 0); ctx.lineTo(u * 0.15, -u * 2.5);
    ctx.stroke();
    ctx.fillStyle = '#5a3d2b';
    ctx.beginPath(); ctx.ellipse(-u * 0.58, u * 0.1, u * 0.62, u * 0.3, 0, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(u * 0.86, u * 0.1, u * 0.62, u * 0.3, 0, 0, 6.2832); ctx.fill();

    // 몸통(튜닉)
    const g = ctx.createLinearGradient(-u, -u * 5, u, -u * 2.4);
    g.addColorStop(0, '#5aab62');
    g.addColorStop(1, '#3f8a4c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-u * 1.05, -u * 2.3);
    ctx.quadraticCurveTo(-u * 1.4, -u * 4.3, -u * 0.78, -u * 5.05);
    ctx.lineTo(u * 0.85, -u * 5.05);
    ctx.quadraticCurveTo(u * 1.35, -u * 3.9, u * 1.0, -u * 2.3);
    ctx.closePath();
    ctx.fill();
    // 벨트
    ctx.fillStyle = '#8a6239';
    ctx.fillRect(-u * 1.0, -u * 2.95, u * 2.0, u * 0.42);

    // 화살통
    ctx.fillStyle = '#a97445';
    ctx.beginPath();
    ctx.moveTo(-u * 0.85, -u * 4.9);
    ctx.lineTo(-u * 1.85, -u * 3.5);
    ctx.lineTo(-u * 1.42, -u * 3.3);
    ctx.lineTo(-u * 0.55, -u * 4.6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8d6ae';
    ctx.lineWidth = Math.max(1.2, u * 0.14);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-u * (0.7 + i * 0.16), -u * (4.95 - i * 0.12));
      ctx.lineTo(-u * (1.02 + i * 0.16), -u * (5.95 - i * 0.12));
      ctx.stroke();
    }

    // 머리
    ctx.fillStyle = '#f6cba1';
    ctx.beginPath(); ctx.arc(0, -u * 6.15, u * 0.95, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#5a3d2b';
    ctx.beginPath(); ctx.arc(0, -u * 6.3, u * 0.97, Math.PI * 1.02, Math.PI * 2.02); ctx.fill();
    // 모자
    ctx.fillStyle = '#79b85a';
    ctx.beginPath();
    ctx.moveTo(-u * 1.2, -u * 6.85);
    ctx.quadraticCurveTo(-u * 0.1, -u * 8.05, u * 1.3, -u * 6.8);
    ctx.quadraticCurveTo(0, -u * 6.5, -u * 1.2, -u * 6.85);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5d9c46';
    ctx.beginPath();
    ctx.ellipse(u * 0.42, -u * 7.3, u * 0.5, u * 0.24, -0.45, 0, 6.2832);
    ctx.fill();
    // 눈
    ctx.fillStyle = '#33463a';
    ctx.beginPath(); ctx.arc(u * 0.45, -u * 6.15, u * 0.11, 0, 6.2832); ctx.fill();

    // 활 든 팔
    const anchorX = u * 0.55;
    const anchorY = -u * 4.42;
    ctx.strokeStyle = '#f6cba1';
    ctx.lineWidth = Math.max(2.2, u * 0.32);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(u * 0.18, -u * 4.85);
    ctx.lineTo(anchorX, anchorY);
    ctx.stroke();

    drawBow(anchorX, anchorY, angle, pull, u);

    // 시위 당기는 팔
    ctx.strokeStyle = '#f6cba1';
    ctx.lineWidth = Math.max(2.2, u * 0.32);
    ctx.beginPath();
    if (aiming) {
      const back = pull * 1.25 * u;
      ctx.moveTo(-u * 0.5, -u * 4.75);
      ctx.lineTo(anchorX - Math.cos(angle) * back - u * 0.05, anchorY + Math.sin(angle) * back + u * 0.05);
    } else {
      ctx.moveTo(-u * 0.62, -u * 4.72);
      ctx.lineTo(-u * 0.18, -u * 3.42);
    }
    ctx.stroke();

    ctx.restore();
  }

  /* --------------------------------------------------------------- 바람 깃발 */
  function drawFlag() {
    const u = S.view.scale;
    const fh = WA.terrainY(19.5);
    const x = sx(19.5), yTop = sy(fh + 8.4), yBot = sy(fh);
    const wind = S.run ? WA.windAt(S.run, S.run.t) : 1;
    ctx.strokeStyle = '#b98d5c';
    ctx.lineWidth = Math.max(2, u * 0.26);
    ctx.beginPath(); ctx.moveTo(x, yBot); ctx.lineTo(x, yTop); ctx.stroke();
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath(); ctx.arc(x, yTop, Math.max(1.8, u * 0.22), 0, 6.2832); ctx.fill();
    const dir = wind >= 0 ? 1 : -1;
    const len = sw(2.6 + Math.min(T.windMax, Math.abs(wind)) * 0.42);
    ctx.fillStyle = 'rgba(95,183,232,0.95)';
    const t = S.time;
    ctx.beginPath();
    ctx.moveTo(x, yTop + u * 0.15);
    for (let i = 0; i <= 8; i++) {
      const k = i / 8;
      ctx.lineTo(x + dir * len * k, yTop + u * 0.15 + Math.sin(t * 4 + k * 4) * u * 0.22 * k);
    }
    for (let i = 8; i >= 0; i--) {
      const k = i / 8;
      ctx.lineTo(x + dir * len * k, yTop + u * 1.15 + Math.sin(t * 4 + k * 4) * u * 0.22 * k);
    }
    ctx.closePath(); ctx.fill();
    // 깃발 근처 바람줄
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      const yy = yTop + u * (0.3 + i * 0.5);
      const off = ((t * (14 + i * 6) + i * 20) % 40) - 20;
      ctx.beginPath();
      ctx.moveTo(x + dir * (u * 1.2 + off), yy);
      ctx.lineTo(x + dir * (u * 2.4 + off), yy);
      ctx.stroke();
    }
  }

  /* --------------------------------------------------------------- 궤적 */
  function drawGuide() {
    const run = S.run;
    if (!run || run.phase !== 'aim') return;
    const tr = WA.aimTrajectory(run, S.aim.angle, S.aim.power, run.guide);
    const pts = tr.pts;
    for (let i = 0; i < pts.length; i++) {
      const k = i / Math.max(1, pts.length - 1);
      const r = (3.0 - k * 1.6) * (S.view.scale / 5.6);
      ctx.globalAlpha = 0.82 * (1 - k * 0.55);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(sx(pts[i].x), sy(pts[i].y), Math.max(1.2, r), 0, 6.2832); ctx.fill();
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = '#3f7d5c';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (tr.hit) {
      const x = sx(tr.hit.x), y = sy(tr.hit.y);
      const good = tr.hit.kind === 'target' || tr.hit.kind === 'boss';
      ctx.strokeStyle = good ? '#ffcf3f' : 'rgba(120,140,120,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 9, 0, 6.2832); ctx.stroke();
      if (good) {
        ctx.beginPath();
        ctx.moveTo(x - 13, y); ctx.lineTo(x - 4, y);
        ctx.moveTo(x + 4, y); ctx.lineTo(x + 13, y);
        ctx.moveTo(x, y - 13); ctx.lineTo(x, y - 4);
        ctx.moveTo(x, y + 4); ctx.lineTo(x, y + 13);
        ctx.stroke();
      }
    }
  }

  function drawArrow() {
    const run = S.run;
    if (!run || !run.arrow) return;
    const a = run.arrow;
    const x = sx(a.x), y = sy(a.y);
    const ang = Math.atan2(-a.vy, a.vx);
    // 잔상
    if (S.trail.length > 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(S.trail[0].x, S.trail[0].y);
      for (let i = 1; i < S.trail.length; i++) ctx.lineTo(S.trail[i].x, S.trail[i].y);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    const u = S.view.scale;
    ctx.strokeStyle = '#8a6239';
    ctx.lineWidth = Math.max(2, u * 0.22);
    ctx.beginPath(); ctx.moveTo(-u * 1.3, 0); ctx.lineTo(u * 0.7, 0); ctx.stroke();
    ctx.fillStyle = '#5d4429';
    ctx.beginPath();
    ctx.moveTo(u * 1.15, 0); ctx.lineTo(u * 0.6, -u * 0.22); ctx.lineTo(u * 0.6, u * 0.22);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e05252';
    ctx.beginPath();
    ctx.moveTo(-u * 1.35, 0); ctx.lineTo(-u * 0.75, -u * 0.34); ctx.lineTo(-u * 0.75, 0);
    ctx.lineTo(-u * 0.75, u * 0.34); ctx.closePath(); ctx.fill();
    // 바람에 살짝 휘는 깃
    ctx.restore();
  }

  /* --------------------------------------------------------------- 꽃잎 */
  function drawPetals(dt) {
    const wind = S.run ? WA.windAt(S.run, S.run.t) : 0.5;
    for (let i = 0; i < S.petals.length; i++) {
      const p = S.petals[i];
      p.x += (0.8 + wind * 0.85) * dt;
      p.y += Math.sin(S.time * 1.6 + p.p) * 1.2 * dt - 0.35 * dt;
      if (p.x > 74) p.x = -5;
      if (p.x < -6) p.x = 74;
      if (p.y < 2) p.y = 40;
      if (p.y > 46) p.y = 3;
      const x = sx(p.x), y = sy(p.y);
      ctx.globalAlpha = 0.45 + p.o * 0.4;
      ctx.fillStyle = p.o > 0.55 ? '#ffd6e2' : '#fff6cf';
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(S.time * 1.2 + p.p);
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.4 * p.s * (S.view.scale / 5.6), 1.9 * p.s * (S.view.scale / 5.6), 0, 0, 6.2832);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /* --------------------------------------------------------------- 렌더 */
  function render(dt) {
    const v = S.view;
    if (!v.w) return;
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    ctx.clearRect(0, 0, v.w, v.h);
    if (!S.run) return;

    ctx.save();
    if (S.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * S.shake, (Math.random() - 0.5) * S.shake);
    }
    drawSky();
    drawClouds(dt);
    drawBirds(dt);
    drawLandscape();
    drawGround();
    drawScenery();
    drawForeground();
    drawWalls();
    drawTargets();
    drawFlag();
    drawArcher();
    if (S.aim.active && S.run.phase === 'aim') drawGuide();
    drawArrow();
    drawPetals(dt);
    drawEffects();
    ctx.restore();
  }

  /* --------------------------------------------------------------- 루프 */
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - (S.last || now)) / 1000));
    S.last = now;
    S.time += dt;

    if (S.screen === 'play' && S.run) {
      const modalOpen = !$('modal').hidden;
      if (!modalOpen) {
        if (S.run.phase === 'aim' || S.run.phase === 'fly') WA.tick(S.run, dt);
        handleEvents();
        if (S.run.arrow) {
          S.trail.push({ x: sx(S.run.arrow.x), y: sy(S.run.arrow.y) });
          if (S.trail.length > 16) S.trail.shift();
        } else if (!S.aim.active) {
          S.trail.length = 0;
        }
        if (S.hintT > 0) {
          S.hintT -= dt;
          if (S.hintT <= 0) $('hint').classList.add('is-hide');
        }
        updateHud(false);
        updateEffects(dt);
      }
      render(dt);
    } else {
      updateEffects(dt);
    }
    S.raf = requestAnimationFrame(frame);
  }

  /* --------------------------------------------------------------- 모달 */
  function openModal(title, bodyHtml, actionsHtml) {
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = bodyHtml;
    $('modal-actions').innerHTML = actionsHtml;
    $('modal').hidden = false;
  }
  function closeModal() { $('modal').hidden = true; }

  const COIN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#ffd75e" stroke="#e0a72c" stroke-width="2"/><path d="M12 7.5v9M9.4 9.6h4a1.9 1.9 0 0 1 0 3.8h-4M9.4 13.4h4.6" fill="none" stroke="#b07a12" stroke-width="1.7" stroke-linecap="round"/></svg>';
  const STAR_SVG = function (on) {
    return '<svg viewBox="0 0 24 24" class="' + (on ? 'on' : 'off') + '"><path d="M12 3.2l2.6 5.5 6 .86-4.36 4.2 1.05 5.95L12 16.9l-5.3 2.8 1.05-5.95L3.4 9.56l6-.86z" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  };

  function showResult() {
    if (!S.run || S.result) return;
    const res = WA.settle(S.save, S.run);
    persist();
    S.result = res;
    $('modal').hidden = false;
    const run = S.run;
    if (res.win) {
      const body = '' +
        '<div class="res-stars">' + [1, 2, 3].map(function (k) { return STAR_SVG(res.stars >= k); }).join('') + '</div>' +
        '<div class="res-grid">' +
        '<div class="res-cell"><div class="k">점수</div><div class="v">' + res.score.toLocaleString() + '</div></div>' +
        '<div class="res-cell"><div class="k">명중</div><div class="v">' + res.hits + '/' + res.shots + '</div></div>' +
        '<div class="res-cell"><div class="k">콤보</div><div class="v">' + res.bestCombo + '</div></div>' +
        '</div>' +
        '<div class="res-coin">' + COIN_SVG + '+' + res.coins + '</div>' +
        (res.first ? '<div class="res-note">첫 클리어 보너스 포함</div>' : '');
      const acts = (run.stage < WA.stageCount()
        ? '<button class="btn-primary" data-act="next">다음 스테이지</button>'
        : '<button class="btn-primary" data-act="home">홈으로</button>') +
        '<div class="row2"><button class="btn-ghost" data-act="retry">다시 하기</button>' +
        '<button class="btn-ghost" data-act="home">홈</button></div>';
      openModal('스테이지 클리어!', body, acts);
    } else if (run.mode === 'endless') {
      const body = '' +
        '<div class="res-grid">' +
        '<div class="res-cell"><div class="k">라운드</div><div class="v">' + res.round + '</div></div>' +
        '<div class="res-cell"><div class="k">점수</div><div class="v">' + res.score.toLocaleString() + '</div></div>' +
        '<div class="res-cell"><div class="k">최고</div><div class="v">' + res.endlessBest.toLocaleString() + '</div></div>' +
        '</div>' +
        '<div class="res-coin">' + COIN_SVG + '+' + res.coins + '</div>' +
        '<div class="res-note">' + (res.score >= res.endlessBest ? '새 최고 기록!' : '최고 기록까지 ' + (res.endlessBest - res.score) + '점') + '</div>';
      openModal('챌린지 종료', body,
        '<button class="btn-primary" data-act="retry">다시 도전</button>' +
        '<div class="row2"><button class="btn-ghost" data-act="home">홈</button></div>');
    } else {
      const body = '' +
        '<div class="res-grid">' +
        '<div class="res-cell"><div class="k">점수</div><div class="v">' + res.score.toLocaleString() + '</div></div>' +
        '<div class="res-cell"><div class="k">명중</div><div class="v">' + res.hits + '/' + res.shots + '</div></div>' +
        '<div class="res-cell"><div class="k">남은 표적</div><div class="v">' + run.targets.filter(function (t) { return t.alive && t.req; }).length + '</div></div>' +
        '</div>' +
        '<div class="res-note">바람을 더 크게 읽고, 화살을 아껴 쓰세요.</div>';
      openModal('화살이 떨어졌어요', body,
        '<button class="btn-primary" data-act="retry">다시 도전</button>' +
        '<div class="row2"><button class="btn-ghost" data-act="home">홈</button></div>');
    }
  }

  function openHelp() {
    $('modal').hidden = false;
    openModal('이렇게 해요', '' +
      '<div class="help-list">' +
      '<div class="help-item"><div class="help-ico"><svg viewBox="0 0 24 24"><path d="M4 17l7-7 4 4 5-6"/><circle cx="20" cy="8" r="1.6"/></svg></div><div><b>뒤로 당겨 조준</b><span>화면 아무 곳이나 손가락으로 뒤로 당기면 각도와 파워가 잡혀요. 놓으면 발사!</span></div></div>' +
      '<div class="help-item"><div class="help-ico"><svg viewBox="0 0 24 24"><path d="M3 8h9a3 3 0 1 0-3-3M3 12h13a3 3 0 1 1-3 3M3 16h6"/></svg></div><div><b>바람을 읽어요</b><span>위쪽 <b>← 2.4 m/s</b> 표시와 깃발을 보세요. 바람이 부는 쪽으로 화살이 밀려요.</span></div></div>' +
      '<div class="help-item"><div class="help-ico"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.4"/></svg></div><div><b>가운데를 노려요</b><span>과녁 중심에 맞히면 큰 보너스. 벽은 넘기고, 화약 통은 연쇄 폭발!</span></div></div>' +
      '<div class="help-item"><div class="help-ico"><svg viewBox="0 0 24 24"><path d="M12 3l2.6 5.6 6 .8-4.4 4.2 1.1 6-5.3-2.9L6.7 19.6l1.1-6L3.4 9.4l6-.8z"/></svg></div><div><b>코인으로 강화</b><span>클리어하면 코인이 쌓여요. 강궁·조준 안내·화살통·불화살을 업그레이드하세요.</span></div></div>' +
      '</div>',
      '<button class="btn-primary" data-act="close">알겠어요</button>');
  }

  function openPause() {
    const run = S.run;
    openModal('잠깐 쉬어가기', '<p style="text-align:center;margin:0">' +
      (run ? (run.mode === 'endless' ? '라운드 ' + run.round + ' · ' + run.score.toLocaleString() + '점' : '스테이지 ' + run.stage + ' · ' + run.score.toLocaleString() + '점') : '') +
      '</p>',
      '<button class="btn-primary" data-act="resume">계속하기</button>' +
      '<div class="row2"><button class="btn-ghost" data-act="retry">다시 시작</button>' +
      '<button class="btn-ghost" data-act="home">홈으로</button></div>');
  }

  const UP_ICONS = {
    power: '<svg viewBox="0 0 24 24"><path d="M5 19C9 19 19 15 19 5"/><path d="M19 5c1 4-1 7-4 9M5 19l3-1-2-2z"/></svg>',
    guide: '<svg viewBox="0 0 24 24"><path d="M4 18c6 0 7-12 16-12" stroke-dasharray="2 3"/><circle cx="20" cy="6" r="1.6"/></svg>',
    quiver: '<svg viewBox="0 0 24 24"><path d="M7 4l3 16M11 4l3 16M15 4l3 16"/><path d="M6 4h5M10 4h5M14 4h5"/></svg>',
    fire: '<svg viewBox="0 0 24 24"><path d="M12 21c4 0 7-3 7-7 0-5-5-7-5-11-4 3-9 7-9 12 0 4 3 6 7 6z"/><path d="M12 21c2 0 3-1.4 3-3s-2-2.4-2-5c-2 2-4 3-4 5.4 0 1.7 1.2 2.6 3 2.6z"/></svg>',
  };

  function openUpgrades() {
    const keys = Object.keys(WA.UPGRADES);
    let rows = '';
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i], u = WA.UPGRADES[k];
      const lv = S.save.up[k] || 0;
      const cost = WA.upCost(S.save, k);
      const can = cost > 0 && S.save.coins >= cost;
      let pips = '';
      for (let p = 0; p < u.max; p++) pips += '<i class="' + (p < lv ? 'on' : '') + '"></i>';
      rows += '<div class="up-row"><div class="up-ico">' + UP_ICONS[k] + '</div>' +
        '<div class="up-main"><b>' + u.name + ' <span style="font-weight:800;color:#8aa394">Lv.' + lv + '</span></b>' +
        '<span>' + u.desc + '</span><div class="pips">' + pips + '</div></div>' +
        '<button class="up-buy" data-buy="' + k + '"' + (can ? '' : ' disabled') + '>' +
        (cost < 0 ? 'MAX' : COIN_SVG + cost) + '</button></div>';
    }
    openModal('강화', '<div class="up-wallet">' + COIN_SVG + '<span id="up-coins">' + S.save.coins.toLocaleString() + '</span></div>' +
      '<div class="up-list">' + rows + '</div>',
      '<button class="btn-ghost" data-act="close">닫기</button>');
  }

  /* --------------------------------------------------------------- 이벤트 연결 */
  function onClick(e) {
    const t = e.target.closest ? e.target.closest('[data-act],[data-buy],[data-stage]') : null;
    if (t && t.dataset.act) {
      const act = t.dataset.act;
      if (act === 'close' || act === 'resume') closeModal();
      else if (act === 'home') { S.result = null; goHome(); }
      else if (act === 'retry') { S.result = null; closeModal(); retry(); }
      else if (act === 'next') { S.result = null; closeModal(); nextStage(); }
      return;
    }
    if (t && t.dataset.buy) {
      const r = WA.buy(S.save, t.dataset.buy);
      if (r.ok) {
        persist();
        Sound.coin();
        openUpgrades();
        $('home-coins').textContent = S.save.coins.toLocaleString();
      }
      return;
    }
    if (t && t.dataset.stage) {
      const id = parseInt(t.dataset.stage, 10);
      if (id > S.save.unlocked) {
        t.animate ? t.animate([{ transform: 'translateX(-2px)' }, { transform: 'translateX(2px)' }, { transform: 'translateX(0)' }], { duration: 160 }) : null;
        return;
      }
      startStage(id);
      return;
    }
  }

  function bind() {
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    document.addEventListener('click', onClick);

    $('btn-continue').addEventListener('click', function () {
      startStage(clamp(S.save.unlocked || 1, 1, WA.stageCount()));
    });
    $('btn-endless').addEventListener('click', startEndless);
    $('btn-upgrade').addEventListener('click', function () { openUpgrades(); });
    $('btn-help').addEventListener('click', openHelp);
    $('btn-pause').addEventListener('click', function () {
      if (S.screen === 'play') openPause();
    });
    const sounds = document.querySelectorAll('.js-sound');
    for (let i = 0; i < sounds.length; i++) {
      sounds[i].addEventListener('click', function () {
        Sound.init();
        Sound.muted = !Sound.muted;
        S.save.muted = Sound.muted;
        persist();
        syncSoundIcons();
        if (!Sound.muted) Sound.tone(880, 0.1, 'sine', 0.08);
      });
    }
    window.addEventListener('resize', function () {
      if (S.screen === 'play') resize();
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { if (S.screen === 'play') resize(); }, 220);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) Sound.drawStop();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && S.screen === 'play' && $('modal').hidden) openPause();
    });
  }

  /* --------------------------------------------------------------- 테스트 훅 */
  function attachTestHooks() {
    const hooks = {
      screen: function () { return S.screen; },
      state: function () {
        const r = S.run;
        if (!r) return null;
        return {
          mode: r.mode, stage: r.stage, round: r.round, phase: r.phase,
          arrows: r.arrows, arrowsMax: r.arrowsMax, score: r.score, combo: r.combo,
          shots: r.shots, hits: r.hits, bulls: r.bulls, guide: r.guide,
          wind: WA.windAt(r, r.t),
          targets: r.targets.map(function (t) {
            return { id: t.id, k: t.k, x: t.x, y: t.y, r: t.r, alive: t.alive, hp: t.hp, req: t.req };
          }),
          arrow: r.arrow ? { x: r.arrow.x, y: r.arrow.y } : null,
        };
      },
      saveState: function () { return JSON.parse(WA.saveJson(S.save)); },
      setCoins: function (n) { S.save.coins = Math.max(0, Math.round(n)); persist(); },
      startStage: function (id) { S.save.unlocked = Math.max(S.save.unlocked, Math.min(WA.stageCount(), id)); startStage(id); },
      startEndless: function () { startEndless(); },
      goHome: function () { goHome(); },
      solve: function (want) { return WA.solveShot(S.run, want ? { want: want } : undefined); },
      fireAt: function (angle, power) { return WA.fire(S.run, angle, power); },
      aim: function () { return JSON.parse(JSON.stringify(S.aim)); },
      layout: function () {
        const v = S.view;
        return {
          w: v.w, h: v.h, scale: v.scale, ground: v.ground,
          archer: { x: sx(T.archerX), y: sy(9.4) },
          canvas: (function () { const r = canvas.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })(),
          targets: (S.run ? S.run.targets : []).map(function (t) {
            return { id: t.id, k: t.k, x: sx(t.x), y: sy(t.y), r: sw(t.r), alive: t.alive,
              left: sx(t.x - t.r), right: sx(t.x + t.r), top: sy(t.y + t.r), bottom: sy(t.y - t.r) };
          }),
          hud: (function () { const r = document.querySelector('.hud').getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; })(),
        };
      },
      modal: function () { return $('modal').hidden ? null : $('modal-title').textContent; },
      closeModal: function () { closeModal(); },
      power: function () { return { fill: $('power-fill').style.width, pct: $('power-pct').textContent }; },
    };
    window.WA_TEST = Object.assign(window.WA_TEST || {}, hooks);
  }

  /* --------------------------------------------------------------- 시작 */
  function boot() {
    loadSave();
    bind();
    attachTestHooks();
    renderHome();
    buildScene(11);
    resize();
    requestAnimationFrame(frame);
  }

  boot();
})();
