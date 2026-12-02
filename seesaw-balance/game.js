/* ============================================================================
 * SEESAW BALANCE — 게임 본체 (렌더 · 입력 · 사운드 · 진행)
 * 외부 라이브러리/CDN 없음. tuning.js + physics.js + stages.js 만 있으면 동작.
 * ========================================================================== */
(function () {
  'use strict';

  var T = window.SEESAW_TUNING;
  var STAGES = window.SEESAW_STAGES;
  var Sim = window.SeesawSim;

  /* ---------- 콘솔 오류 수집 (자동 검증용) ---------- */
  window.__seesawErrors = [];
  window.addEventListener('error', function (e) {
    window.__seesawErrors.push(String((e && e.message) || e) +
      (e && e.error && e.error.stack ? '\n' + e.error.stack : ''));
  });
  window.addEventListener('unhandledrejection', function (e) {
    window.__seesawErrors.push('rejection: ' + String(e && e.reason));
  });

  /* ---------- helpers ---------- */
  function $(s) { return document.querySelector(s); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function rr(c, x, y, w, h, r) {
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    if (c.roundRect) { c.roundRect(x, y, w, h, r); return; }
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16);
    var r = clamp(((n >> 16) & 255) + amt, 0, 255);
    var g = clamp(((n >> 8) & 255) + amt, 0, 255);
    var b = clamp((n & 255) + amt, 0, 255);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  var Save = {
    get: function (k, d) {
      try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); }
      catch (e) { return d; }
    },
    set: function (k, v) {
      try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
    }
  };

  /* ============================ AUDIO ============================ */
  var Sound = {
    ctx: null, master: null, muted: false, lastDanger: 0,
    init: function () {
      if (this.ctx) return;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.55;
        this.master.connect(this.ctx.destination);
      } catch (e) { this.ctx = null; }
    },
    unlock: function () {
      this.init();
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    },
    tone: function (o) {
      if (this.muted || !this.ctx) return;
      var t0 = this.ctx.currentTime + (o.delay || 0);
      var osc = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.freq, t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + o.dur);
      var peak = (o.gain == null ? 0.18 : o.gain);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + (o.attack || 0.006));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
      osc.connect(g); g.connect(this.master);
      osc.start(t0); osc.stop(t0 + o.dur + 0.03);
    },
    noise: function (dur, gain, freq, delay) {
      if (this.muted || !this.ctx) return;
      var ctx = this.ctx;
      var t0 = ctx.currentTime + (delay || 0);
      var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = freq || 1200;
      var g = ctx.createGain();
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t0);
    },
    drop: function () {
      this.tone({ freq: 720, to: 340, dur: 0.12, type: 'triangle', gain: 0.08 });
    },
    land: function (mass) {
      var f = 200 - mass * 18;
      this.tone({ freq: f, to: f * 0.5, dur: 0.2, type: 'sine', gain: 0.22 + mass * 0.02 });
      this.noise(0.1, 0.14, 900 + mass * 250);
    },
    perfect: function () {
      this.tone({ freq: 784, dur: 0.14, type: 'triangle', gain: 0.14 });
      this.tone({ freq: 1175, dur: 0.24, type: 'triangle', gain: 0.12, delay: 0.075 });
    },
    good: function () { this.tone({ freq: 660, dur: 0.12, type: 'sine', gain: 0.08 }); },
    warn: function () {
      this.tone({ freq: 240, to: 200, dur: 0.16, type: 'square', gain: 0.05 });
    },
    fall: function () {
      this.tone({ freq: 420, to: 110, dur: 0.5, type: 'sawtooth', gain: 0.09 });
      this.noise(0.3, 0.08, 500, 0.1);
    },
    over: function () {
      [392, 330, 262].forEach(function (f, i) {
        Sound.tone({ freq: f, dur: 0.34, type: 'triangle', gain: 0.13, delay: i * 0.13 });
      });
    },
    clear: function () {
      [523, 659, 784, 1047].forEach(function (f, i) {
        Sound.tone({ freq: f, dur: 0.3, type: 'triangle', gain: 0.11, delay: i * 0.085 });
      });
    },
    tap: function () { this.tone({ freq: 520, dur: 0.05, type: 'sine', gain: 0.05 }); },
    deny: function () { this.tone({ freq: 160, to: 130, dur: 0.1, type: 'square', gain: 0.06 }); },
    setMuted: function (m) {
      this.muted = m;
      if (this.master) this.master.gain.value = m ? 0 : 0.55;
      Save.set('seesaw.sound', m ? 0 : 1);
      updateSoundButtons();
    }
  };

  /* ============================ DOM ============================ */
  var el = {
    home: $('#screen-home'), stages: $('#screen-stages'), game: $('#screen-game'),
    canvas: $('#cv'), overlay: $('#overlay'), sheet: $('#sheet'),
    sheetEmoji: $('#sheet-emoji'), sheetTitle: $('#sheet-title'), sheetSub: $('#sheet-sub'),
    sheetBody: $('#sheet-body'), sheetActions: $('#sheet-actions'),
    statLabel: $('#stat-label'), statValue: $('#stat-value'),
    scoreLabel: $('.score-label'), scoreValue: $('#score-value'),
    comboBox: $('#combo-box'), comboValue: $('#combo-value'),
    gauge: $('#gauge'), needle: $('#gauge-needle'),
    hearts: $('#hearts'), goalChip: $('#goal-chip'), goalNow: $('#goal-now'),
    goalMax: $('#goal-max'), goalHold: $('#goal-hold'),
    windChip: $('#wind-chip'), windArrow: $('#wind-arrow'),
    banner: $('#stage-banner'), bannerNum: $('#banner-num'), bannerName: $('#banner-name'),
    hint: $('#hint-bubble'), floatLayer: $('#float-layer'), flash: $('#flash'),
    nextTray: $('#next-tray'), nextList: $('#next-list'),
    stageGrid: $('#stage-grid'), stageProgress: $('#stage-progress'),
    stagesStarTotal: $('#stages-star-total'),
    homeBestBlocks: $('#home-best-blocks'), homeBestScore: $('#home-best-score'),
    btnSound: $('#btn-sound'), btnMute: $('#btn-mute')
  };
  var ctx = el.canvas.getContext('2d');

  /* ============================ STATE ============================ */
  var G = {
    mode: null,
    state: 'home',          // home | select | playing | paused | dying | over
    sim: null,
    stage: null,
    stageIndex: -1,
    queue: [],
    current: null,
    fall: null,
    score: 0,
    maxBlocks: 0,
    combo: 0,
    hearts: 3,
    dropsUsed: 0,
    aimX: 0,
    aimVisible: false,
    pointerDown: false,
    pointerType: 'mouse',
    cooldown: 0,
    timeScale: 1,
    gameTime: 0,
    holdTimer: 0,
    goalReached: false,
    holdAnnounced: false,
    pendingCheck: null,
    shake: 0,
    shakeT: 0,
    particles: [],
    confetti: [],
    dyingT: 0,
    lastT: 0,
    acc: 0,
    hintTimer: 0,
    tut: !Save.get('seesaw.seen', 0),
    windStrength: 0,
    dangerSoundT: 0
  };
  var view = { W: 0, H: 0, dpr: 1, cx: 0, cy: 0, S: 0, ghostY: 0 };
  var stars = Save.get('seesaw.stars', []);
  if (!Array.isArray(stars)) stars = [];
  while (stars.length < STAGES.length) stars.push(0);

  /* ============================ LAYOUT ============================ */
  function resize() {
    var rect = el.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    view.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    el.canvas.width = Math.round(rect.width * view.dpr);
    el.canvas.height = Math.round(rect.height * view.dpr);
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    view.W = rect.width;
    view.H = rect.height;
    var L = G.sim ? G.sim.L : 1;
    var short = rect.height < 560;
    view.cx = rect.width / 2;
    view.cy = rect.height * (short ? 0.63 : 0.665);
    view.S = Math.min((rect.width * 0.40) / L, rect.height * (short ? 0.38 : 0.30));
    view.ghostY = short ? Math.max(86, rect.height * 0.20) : Math.max(128, rect.height * 0.215);
    G.aimX = clamp(G.aimX, -L - 0.12, L + 0.12);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });

  function worldToScreen(x, n) {
    var th = G.sim ? G.sim.theta : 0;
    var c = Math.cos(th), s = Math.sin(th);
    return {
      x: view.cx + (x * c + (n || 0) * s) * view.S,
      y: view.cy + (x * s - (n || 0) * c) * view.S
    };
  }
  function screenToPlankX(px) {
    var th = G.sim ? G.sim.theta : 0;
    var c = Math.max(0.45, Math.cos(th));
    return (px - view.cx) / (view.S * c);
  }

  /* ============================ SCREENS ============================ */
  function showScreen(name) {
    el.home.classList.toggle('is-active', name === 'home');
    el.stages.classList.toggle('is-active', name === 'select');
    el.game.classList.toggle('is-active', name === 'game');
  }

  /* ============================ HUD ============================ */
  function updateSoundButtons() {
    var icon = Sound.muted ? '🔇' : '🔊';
    el.btnSound.querySelector('.ico-sound').textContent = icon;
    el.btnMute.textContent = icon;
  }

  function renderHearts(pop) {
    el.hearts.innerHTML = '';
    if (G.mode === 'stage') { el.hearts.style.display = 'none'; return; }
    el.hearts.style.display = 'flex';
    for (var i = 0; i < 3; i++) {
      var s = document.createElement('span');
      s.className = 'h' + (i < G.hearts ? ' on' : '') + (pop && i === G.hearts ? ' pop' : '');
      s.textContent = '♥';
      el.hearts.appendChild(s);
    }
  }

  function updateHUD() {
    if (!G.sim) return;
    var n = G.sim.blockCount();
    el.statValue.textContent = String(n);
    if (G.mode === 'stage' && G.stage) {
      el.scoreLabel.textContent = '남은 낙하';
      el.scoreValue.textContent = String(Math.max(0, G.stage.drops - G.dropsUsed));
      el.goalNow.textContent = String(Math.min(n, G.stage.goal));
      el.goalMax.textContent = String(G.stage.goal);
      el.goalChip.classList.remove('hidden');
      if (G.stage.hold > 0) {
        el.goalHold.classList.remove('hidden');
        el.goalHold.textContent = Math.max(0, G.stage.hold - G.holdTimer).toFixed(1) + '초';
      }
    } else {
      el.scoreLabel.textContent = '점수';
      el.scoreValue.textContent = String(G.score);
      el.goalChip.classList.add('hidden');
    }
    el.comboBox.classList.toggle('hidden', G.combo < 2);
    el.comboValue.textContent = String(Math.min(G.combo, 99));

    // gauge
    var ratio = clamp(G.sim.theta / G.sim.tiltLimit, -1, 1);
    el.needle.style.left = (50 + ratio * 46) + '%';
    el.needle.classList.toggle('danger', Math.abs(ratio) > 0.72);

    // wind chip
    if (G.sim.wind > 0.2) {
      var phase = Math.sin(G.sim.t * T.WIND_FREQ + G.sim.windPhase);
      el.windChip.classList.remove('hidden');
      el.windArrow.textContent = phase >= 0 ? '→' : '←';
      el.windArrow.style.transform = 'scaleX(' + (phase >= 0 ? 1 : -1) + ')';
      el.windChip.style.opacity = String(0.55 + Math.abs(phase) * 0.45);
    } else {
      el.windChip.classList.add('hidden');
    }
  }

  function floater(text, cls, sx, sy) {
    var d = document.createElement('div');
    d.className = 'floater ' + (cls || '');
    d.textContent = text;
    var x = sx == null ? view.W / 2 : sx;
    var y = sy == null ? view.H * 0.42 : sy;
    d.style.left = clamp(x, 50, view.W - 50) + 'px';
    d.style.top = clamp(y, 90, view.H - 90) + 'px';
    el.floatLayer.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 1100);
  }

  function hint(text, ms) {
    el.hint.textContent = text;
    el.hint.classList.remove('hidden');
    el.hint.style.animation = 'none';
    void el.hint.offsetWidth;
    el.hint.style.animation = '';
    clearTimeout(hint._t);
    hint._t = setTimeout(function () { el.hint.classList.add('hidden'); }, ms || 2600);
  }

  /* ============================ OVERLAY ============================ */
  function showSheet(o) {
    el.sheetEmoji.textContent = o.emoji || '⚖️';
    el.sheetTitle.textContent = o.title || '';
    el.sheetSub.textContent = o.sub || '';
    el.sheetSub.classList.toggle('hidden', !o.sub);
    el.sheetBody.innerHTML = o.body || '';
    el.sheetBody.classList.toggle('hidden', !o.body);
    el.sheetActions.innerHTML = '';
    (o.actions || []).forEach(function (a) {
      var b = document.createElement('button');
      b.className = 'btn ' + (a.primary ? 'btn-primary' : 'btn-ghost') + ' ' + (a.small ? 'btn-sm' : '');
      b.dataset.act = a.act;
      b.innerHTML = a.small ? a.label : '<span class="btn-label">' + a.label + '</span>';
      el.sheetActions.appendChild(b);
    });
    el.overlay.classList.remove('hidden');
  }
  function hideSheet() { el.overlay.classList.add('hidden'); }

  el.sheetActions.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b) return;
    Sound.tap();
    var act = b.dataset.act;
    if (act === 'resume') { hideSheet(); G.state = 'playing'; G.lastT = 0; }
    else if (act === 'restart') { hideSheet(); startEndless(); }
    else if (act === 'retry') { hideSheet(); startStage(G.stageIndex); }
    else if (act === 'home') { hideSheet(); goHome(); }
    else if (act === 'stages') { hideSheet(); openStages(); }
    else if (act === 'next') {
      hideSheet();
      if (G.stageIndex + 1 < STAGES.length) startStage(G.stageIndex + 1);
      else openStages();
    }
    else if (act === 'help-close') { hideSheet(); }
  });

  function commitBest() {
    if (G.mode !== 'endless' || !G.sim) return;
    if (G.state !== 'playing' && G.state !== 'paused' && G.state !== 'dying') return;
    var prev = Save.get('seesaw.best', { blocks: 0, score: 0 });
    var blocks = Math.max(G.maxBlocks, G.sim.blockCount());
    if (blocks > (prev.blocks || 0) || G.score > (prev.score || 0)) {
      Save.set('seesaw.best', {
        blocks: Math.max(blocks, prev.blocks || 0),
        score: Math.max(G.score, prev.score || 0)
      });
      refreshHome();
    }
  }

  function goHome() {
    commitBest();
    G.state = 'home';
    G.mode = null;
    G.sim = null;
    G.fall = null;
    G.pendingCheck = null;
    el.banner.classList.add('hidden');
    hideSheet();
    refreshHome();
    showScreen('home');
  }

  function refreshHome() {
    var best = Save.get('seesaw.best', { blocks: 0, score: 0 });
    el.homeBestBlocks.textContent = String(best.blocks || 0);
    el.homeBestScore.textContent = String(best.score || 0);
    var cleared = 0;
    for (var i = 0; i < STAGES.length; i++) if (stars[i] > 0) cleared++;
    el.stageProgress.textContent = String(cleared);
  }

  /* ============================ STAGE SELECT ============================ */
  function openStages() {
    G.state = 'select';
    G.mode = null;
    G.sim = null;
    showScreen('select');
    buildStageGrid();
    var total = stars.reduce(function (a, b) { return a + b; }, 0);
    el.stagesStarTotal.textContent = '★ ' + total + ' / ' + (STAGES.length * 3);
  }

  function buildStageGrid() {
    el.stageGrid.innerHTML = '';
    var cleared = 0;
    for (var i = 0; i < STAGES.length; i++) if (stars[i] > 0) cleared++;
    for (var k = 0; k < STAGES.length; k++) {
      (function (idx) {
        var st = STAGES[idx];
        var unlocked = idx === 0 || stars[idx - 1] > 0 || stars[idx] > 0;
        var cell = document.createElement('button');
        cell.className = 'stage-cell' +
          (unlocked ? '' : ' locked') +
          (stars[idx] > 0 ? ' cleared' : '') +
          (idx === cleared && unlocked ? ' current' : '');
        var starTxt = '';
        for (var s = 0; s < 3; s++) {
          starTxt += '<span class="' + (stars[idx] > s ? 'on' : '') + '">★</span>';
        }
        cell.innerHTML = '<span class="num">' + st.id + '</span>' +
          '<span class="nm">' + st.name + '</span>' +
          '<span class="stars">' + starTxt + '</span>';
        cell.addEventListener('click', function () {
          if (!unlocked) { Sound.deny(); return; }
          Sound.tap();
          startStage(idx);
        });
        el.stageGrid.appendChild(cell);
      })(k);
    }
  }

  /* ============================ GAME START ============================ */
  function resetCommon() {
    G.score = 0; G.maxBlocks = 0; G.combo = 0; G.hearts = 3; G.dropsUsed = 0;
    G.gameTime = 0; G.holdTimer = 0; G.goalReached = false; G.holdAnnounced = false;
    G.pendingCheck = null; G.fall = null; G.cooldown = 0; G.timeScale = 1;
    G.particles.length = 0; G.confetti.length = 0; G.shake = 0;
    G.aimX = 0; G.aimVisible = true; G.pointerDown = false;
    G.acc = 0; G.lastT = 0;
  }

  function startEndless() {
    Sound.unlock();
    hideSheet();
    G.mode = 'endless';
    G.stage = null; G.stageIndex = -1;
    G.sim = new Sim({ L: 1.0, tiltLimit: 0.62, wind: 0, friction: 1.15, maxStack: 3 });
    resetCommon();
    G.queue = [];
    for (var i = 0; i < 3; i++) G.queue.push(rollEndless(0));
    G.current = G.queue.shift();
    G.state = 'playing';
    showScreen('game');
    el.banner.classList.add('hidden');
    el.goalChip.classList.add('hidden');
    resize();
    renderHearts(false); updateHUD(); renderNext();
    if (G.tut) {
      hint('좌우로 옮겨서 손을 떼면 블록이 떨어져요', 3400);
      G.tut = false;
      Save.set('seesaw.seen', 1);
    } else hint('무한 밸런스 — 균형을 지켜라!', 1800);
  }

  function startStage(idx) {
    var st = STAGES[idx];
    if (!st) return;
    Sound.unlock();
    hideSheet();
    G.mode = 'stage';
    G.stage = st;
    G.stageIndex = idx;
    G.sim = new Sim({
      L: st.half, tiltLimit: st.tilt, wind: st.wind,
      friction: st.friction, maxStack: st.stack, windPhase: 0.9
    });
    resetCommon();
    G.queue = st.masses.slice();
    while (G.queue.length < st.drops + 2) G.queue.push(st.masses[st.masses.length - 1]);
    G.current = G.queue.shift();
    G.state = 'playing';
    showScreen('game');
    resize();
    el.bannerNum.textContent = 'STAGE ' + st.id;
    el.bannerName.textContent = st.name;
    el.banner.classList.remove('hidden');
    el.banner.style.animation = 'none';
    void el.banner.offsetWidth;
    el.banner.style.animation = '';
    setTimeout(function () { if (G.stageIndex === idx) el.banner.classList.add('hidden'); }, 2450);
    renderHearts(false);
    updateHUD();
    renderNext();
    hint(st.tip || '블록을 떨어뜨려 균형을 잡으세요', 3000);
  }

  function rollEndless(count) {
    var r = Math.random();
    if (count < 4) return 1;
    if (count < 9) return r < 0.72 ? 1 : 2;
    if (count < 17) return r < 0.46 ? 1 : (r < 0.88 ? 2 : 3);
    if (count < 28) return r < 0.30 ? 1 : (r < 0.72 ? 2 : 3);
    return r < 0.20 ? 1 : (r < 0.55 ? 2 : (r < 0.92 ? 3 : 4));
  }

  /* ============================ DROP ============================ */
  function currentPreview() {
    if (!G.sim || !G.current) return null;
    return G.sim.preview(G.current, G.aimX);
  }

  function setAimFromEvent(e) {
    if (!G.sim) return;
    var rect = el.canvas.getBoundingClientRect();
    var px = (e.clientX - rect.left);
    G.aimX = clamp(screenToPlankX(px), -G.sim.L - 0.12, G.sim.L + 0.12);
    G.aimVisible = true;
  }

  function renderNext() {
    if (!el.nextList) return;
    el.nextList.innerHTML = '';
    var items = G.queue.slice(0, 3);
    for (var i = 0; i < items.length; i++) {
      (function (m, idx) {
        var spec = T.BLOCK_SPECS[String(m)] || T.BLOCK_SPECS['3'];
        var d = document.createElement('div');
        d.className = 'next-item';
        var w = 14 + m * 4.4, h = 11 + m * 3.2;
        if (idx === 0) { w += 3; h += 3; }
        d.style.width = w + 'px';
        d.style.height = h + 'px';
        d.style.background = 'linear-gradient(180deg,' + shade(spec.color, 34) + ',' + shade(spec.color, -34) + ')';
        d.style.opacity = idx === 0 ? '1' : (idx === 1 ? '.72' : '.48');
        d.textContent = String(m);
        el.nextList.appendChild(d);
      })(items[i], i);
    }
  }

  function tryDrop() {
    if (G.state !== 'playing' || !G.sim || !G.current || G.fall || G.cooldown > 0) return;
    var p = G.sim.preview(G.current, G.aimX);
    if (!p) return;
    if (p.mode === 'full') {
      Sound.deny();
      G.shake = Math.max(G.shake, 4);
      floater('가득 찼어요', 'warn', worldToScreen(p.x, p.bottom + 0.12).x, worldToScreen(p.x, p.bottom + 0.12).y - 26);
      return;
    }
    if (p.mode === 'miss') {
      Sound.deny();
      G.shake = Math.max(G.shake, 4);
      floater('시소 밖이에요', 'warn');
      return;
    }
    var mass = G.current;
    G.dropsUsed++;
    G.fall = {
      mass: mass,
      x: p.x,
      colId: p.colId,
      level: p.level,
      bottom: p.bottom,
      w: p.w,
      h: p.h,
      t: 0,
      dur: 0.30 + Math.min(0.09, p.bottom * 0.22),
      spin: (Math.random() - 0.5) * 0.5
    };
    G.current = null;
    G.aimVisible = false;
    G.fall.startP = worldToScreen(p.x, p.bottom + p.h / 2);
    Sound.drop();
    updateHUD();
  }

  function finishFall() {
    var f = G.fall;
    if (!f) return;
    G.fall = null;
    var landed = G.sim.land(f.mass, f.x, f.colId);
    var pt = worldToScreen(landed.x, f.bottom + f.h / 2);
    dust(pt.x, pt.y, f.mass);
    G.shake = Math.max(G.shake, 3 + f.mass * 2.2);
    Sound.land(f.mass);
    vibrate(12 + f.mass * 5);

    // 점수
    G.score += 20 + G.combo * 10;
    G.maxBlocks = Math.max(G.maxBlocks, G.sim.blockCount());
    G.pendingCheck = { at: G.gameTime + 0.55, x: pt.x, y: pt.y };

    // 다음 블록
    if (G.mode === 'endless') {
      var placed = G.sim.blockCount();
      G.queue.push(rollEndless(placed));
    }
    G.current = G.queue.shift();
    renderNext();
    G.cooldown = 0.10;
    if (G.current && !G.sim.canPlaceAny(G.current)) {
      if (G.mode === 'endless') {
        setTimeout(function () {
          if (G.state === 'playing' && G.mode === 'endless') { G.state = 'dying'; endlessOver('full'); }
        }, 620);
      } else if (G.sim.blockCount() < (G.stage ? G.stage.goal : 0)) {
        setTimeout(function () {
          if (G.state === 'playing' && G.mode === 'stage' && G.sim.blockCount() < G.stage.goal) failStage('full');
        }, 620);
      }
    }
    G.aimVisible = true;
    updateHUD();
    checkStageState();
  }

  function dust(x, y, mass) {
    var n = 6 + mass * 3;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = 20 + Math.random() * 70;
      G.particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - 20,
        life: 0, max: 0.35 + Math.random() * 0.3,
        size: 1.5 + Math.random() * 2.6, color: 'rgba(230,238,255,0.55)', grav: 220
      });
    }
  }

  function sparks(x, y) {
    for (var i = 0; i < 14; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = 40 + Math.random() * 120;
      G.particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        life: 0, max: 0.5 + Math.random() * 0.4,
        size: 1.6 + Math.random() * 2.2, color: 'rgba(143,245,216,0.9)', grav: 160
      });
    }
  }

  /* ============================ SCORING CHECKS ============================ */
  function settleCheck() {
    if (!G.sim || G.state !== 'playing') return;
    var ratio = Math.abs(G.sim.theta) / G.sim.tiltLimit;
    var p = G.pendingCheck;
    G.pendingCheck = null;
    if (!p) return;
    if (ratio < 0.075) {
      G.combo++;
      var gain = 60 * Math.min(G.combo, 8);
      G.score += gain;
      floater('PERFECT +' + gain, 'perfect', p.x, p.y - 42);
      sparks(p.x, p.y);
      Sound.perfect();
      vibrate(20);
    } else if (ratio < 0.24) {
      G.score += 25;
      floater('GOOD', 'good', p.x, p.y - 36);
      Sound.good();
    } else if (ratio > 0.7) {
      G.combo = 0;
      floater('위험해요!', 'bad', p.x, p.y - 40);
    } else {
      G.combo = 0;
    }
    updateHUD();
  }

  function checkStageState() {
    if (G.mode !== 'stage' || !G.stage || G.state !== 'playing') return;
    var st = G.stage;
    var n = G.sim.blockCount();
    if (n >= st.goal) {
      G.goalReached = true;
      if (st.hold <= 0) {
        completeStage();
      }
    } else {
      G.goalReached = false;
      G.holdTimer = 0;
      G.holdAnnounced = false;
    }
    if (G.dropsUsed >= st.drops && G.sim.blockCount() < st.goal && !G.fall) {
      setTimeout(function () {
        if (G.state === 'playing' && G.mode === 'stage' && G.sim.blockCount() < st.goal) {
          failStage('drops');
        }
      }, 700);
    }
    updateHUD();
  }

  function completeStage() {
    if (G.state !== 'playing') return;
    G.state = 'cleared';
    G.pendingCheck = null;
    Sound.clear();
    confettiBurst();
    var st = G.stage;
    var used = G.dropsUsed;
    var earned = used <= st.goal ? 3 : (used <= st.goal + 1 ? 2 : 1);
    if (earned > stars[G.stageIndex]) stars[G.stageIndex] = earned;
    Save.set('seesaw.stars', stars);
    setTimeout(function () {
      var starHtml = '<div class="star-row">';
      for (var i = 0; i < 3; i++) starHtml += '<span class="star ' + (i < earned ? 'on' : '') + '">★</span>';
      starHtml += '</div>';
      showSheet({
        emoji: '🏆',
        title: '클리어!',
        sub: st.name + ' — 낙하 ' + used + '회 사용',
        body: starHtml +
          '<div class="result-stats" style="margin-top:10px">' +
          '<div class="result-stat"><span>스테이지</span><b>' + st.id + '</b></div>' +
          '<div class="result-stat"><span>낙하 사용</span><b>' + used + ' / ' + st.drops + '</b></div>' +
          '<div class="result-stat hi"><span>별</span><b>' + earned + ' / 3</b></div>' +
          '</div>',
        actions: [
          { label: G.stageIndex + 1 < STAGES.length ? '다음 스테이지' : '스테이지 목록', act: G.stageIndex + 1 < STAGES.length ? 'next' : 'stages', primary: true },
          { label: '다시 하기', act: 'retry', small: true },
          { label: '스테이지 목록', act: 'stages', small: true }
        ]
      });
    }, 780);
  }

  function failStage(reason) {
    if (G.state !== 'playing') return;
    G.state = 'dying';
    G.dyingT = 0;
    Sound.over();
    vibrate([30, 40, 30]);
    setTimeout(function () {
      var sub = reason === 'tilt' ? '시소가 완전히 뒤집혔어요'
        : (reason === 'full' ? '더 이상 블록을 놓을 자리가 없어요' : '낙하 횟수를 다 썼어요');
      showSheet({
        emoji: reason === 'tilt' ? '💫' : '🪫',
        title: '아쉬워요',
        sub: sub,
        body: '<div class="result-stats">' +
          '<div class="result-stat"><span>모은 블록</span><b>' + G.sim.blockCount() + '</b></div>' +
          '<div class="result-stat"><span>목표</span><b>' + G.stage.goal + '</b></div>' +
          '<div class="result-stat"><span>낙하 사용</span><b>' + G.dropsUsed + ' / ' + G.stage.drops + '</b></div>' +
          '</div>',
        actions: [
          { label: '다시 도전', act: 'retry', primary: true },
          { label: '스테이지 목록', act: 'stages', small: true }
        ]
      });
    }, 820);
  }

  function endlessOver(reason) {
    G.state = 'over';
    Sound.over();
    vibrate([40, 60, 40]);
    var blocks = Math.max(G.maxBlocks, G.sim.blockCount());
    var prev = Save.get('seesaw.best', { blocks: 0, score: 0 });
    var newBlockBest = blocks > (prev.blocks || 0);
    var newScoreBest = G.score > (prev.score || 0);
    var best = { blocks: Math.max(blocks, prev.blocks || 0), score: Math.max(G.score, prev.score || 0) };
    Save.set('seesaw.best', best);
    refreshHome();
    setTimeout(function () {
      showSheet({
        emoji: reason === 'fall' ? '💔' : (reason === 'full' ? '🧱' : '💫'),
        title: reason === 'fall' ? '블록을 잃었어요' : (reason === 'full' ? '판이 가득 찼어요' : '뒤집혔어요'),
        sub: reason === 'full' ? '완벽한 밸런스였어요!' : (newBlockBest ? '새 최고 기록!' : '한 번 더 도전해 볼까요?'),
        body: '<div class="result-stats">' +
          '<div class="result-stat' + (newBlockBest ? ' hi' : '') + '"><span>블록</span><b>' + blocks + '</b></div>' +
          '<div class="result-stat' + (newScoreBest ? ' hi' : '') + '"><span>점수</span><b>' + fmt(G.score) + '</b></div>' +
          '</div>' +
          '<div class="best-line">최고 기록 <b>' + best.blocks + '블록</b> · <b>' + fmt(best.score) + '점</b></div>',
        actions: [
          { label: '다시 도전', act: 'restart', primary: true },
          { label: '홈으로', act: 'home', small: true }
        ]
      });
    }, 780);
  }

  /* ============================ PHYSICS LOOP ============================ */
  function stepPhysics(dt) {
    if (!G.sim) return;
    var sim = G.sim;

    // 엔들리스 바람
    if (G.mode === 'endless') {
      var n = sim.blockCount();
      var targetWind = n < 26 ? 0 : Math.min(4.6, 1.2 + (n - 26) * 0.24);
      G.windStrength = lerp(G.windStrength, targetWind, Math.min(1, dt * 0.8));
      sim.wind = G.windStrength;
    } else {
      sim.wind = G.stage ? G.stage.wind : 0;
    }

    sim.step(dt);
    G.gameTime += dt;

    if (sim.fallen.length) handleFallen();

    // 경고음
    if (G.state === 'playing') {
      var ratio = Math.abs(sim.theta) / sim.tiltLimit;
      G.dangerSoundT -= dt;
      if (ratio > 0.78 && G.dangerSoundT <= 0) {
        Sound.warn();
        G.dangerSoundT = 0.55;
      }
    }

    if (Math.abs(sim.theta) >= sim.tiltLimit && G.state === 'playing') {
      tiltOut();
    }
  }

  function tiltOut() {
    G.shake = 14;
    el.flash.classList.remove('hit');
    void el.flash.offsetWidth;
    el.flash.classList.add('hit');
    if (G.mode === 'stage') {
      failStage('tilt');
    } else {
      G.state = 'dying';
      G.dyingT = 0;
      Sound.fall();
      setTimeout(function () {
        if (G.state === 'dying') endlessOver('tilt');
      }, 900);
    }
  }

  function handleFallen() {
    var arr = G.sim.fallen;
    G.sim.fallen = [];
    for (var i = 0; i < arr.length; i++) {
      var f = arr[i];
      var p = worldToScreen(f.x, 0);
      debris(f, p);
      Sound.fall();
      G.shake = Math.max(G.shake, 9);
      if (G.mode === 'endless') {
        if (G.hearts > 0) {
          G.hearts--;
          renderHearts(true);
          floater('-1 ♥', 'bad', p.x, p.y - 30);
        }
        if (G.hearts <= 0 && G.state === 'playing') {
          G.state = 'dying';
          setTimeout(function () { if (G.state === 'dying') endlessOver('fall'); }, 700);
        }
      } else {
        floater('블록이 떨어졌어요', 'bad', p.x, p.y - 30);
        G.holdTimer = 0;
        G.goalReached = false;
      }
    }
    updateHUD();
  }

  function debris(f, p) {
    for (var i = 0; i < f.blocks.length; i++) {
      G.particles.push({
        x: p.x + (Math.random() - 0.5) * 20, y: p.y,
        vx: (f.vx || 0) * 40 + (Math.random() - 0.5) * 60,
        vy: -60 - Math.random() * 80, life: 0, max: 0.8,
        size: 4 + Math.random() * 4, color: 'rgba(255,126,144,0.8)', grav: 500,
        block: true, w: f.blocks[i].w * view.S, h: f.blocks[i].h * view.S
      });
    }
  }

  function updateFall(dt) {
    if (!G.fall) return;
    G.fall.t += dt;
    if (G.fall.t >= G.fall.dur) finishFall();
  }

  function updateEffects(dt) {
    var i;
    for (i = G.particles.length - 1; i >= 0; i--) {
      var p = G.particles[i];
      p.life += dt;
      if (p.life >= p.max) { G.particles.splice(i, 1); continue; }
      p.vy += p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (i = G.confetti.length - 1; i >= 0; i--) {
      var c = G.confetti[i];
      c.life += dt;
      if (c.life >= c.max) { G.confetti.splice(i, 1); continue; }
      c.vy += 320 * dt;
      c.x += c.vx * dt; c.y += c.vy * dt;
      c.rot += c.vr * dt;
    }
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 38);
  }

  function confettiBurst() {
    var colors = ['#5fe0bd', '#ffc65c', '#ff7e90', '#b3a4ff', '#ffffff'];
    for (var i = 0; i < 64; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      var sp = 180 + Math.random() * 320;
      G.confetti.push({
        x: view.W / 2 + (Math.random() - 0.5) * view.W * 0.5,
        y: view.H * 0.34,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 12,
        w: 3 + Math.random() * 4, h: 5 + Math.random() * 6,
        life: 0, max: 1.5 + Math.random() * 0.9,
        color: colors[(Math.random() * colors.length) | 0]
      });
    }
  }

  function vibrate(pattern) {
    try {
      var cap = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics;
      if (cap && cap.impact) { cap.impact({ style: 'LIGHT' }); return; }
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (e) {}
  }

  /* ============================ MAIN LOOP ============================ */
  function loop(ts) {
    requestAnimationFrame(loop);
    var now = ts / 1000;
    if (!G.lastT) G.lastT = now;
    var dt = Math.min(0.05, now - G.lastT);
    G.lastT = now;

    if (G.state === 'playing' || G.state === 'dying' || G.state === 'cleared') {
      var ratio = G.sim ? Math.abs(G.sim.theta) / G.sim.tiltLimit : 0;
      var target = (G.state === 'playing' && ratio > 0.8) ? 0.55 : 1;
      G.timeScale = lerp(G.timeScale, target, Math.min(1, dt * 6));
      var sdt = dt * G.timeScale;
      G.acc += sdt;
      var guard = 0;
      while (G.acc >= T.DT && guard < 14) { stepPhysics(T.DT); G.acc -= T.DT; guard++; }
      if (G.acc > T.DT * 16) G.acc = 0;

      if (G.state === 'playing') {
        updateFall(dt * G.timeScale);
        if (G.cooldown > 0) G.cooldown -= dt;
        if (G.pendingCheck && G.gameTime >= G.pendingCheck.at) settleCheck();
        if (G.mode === 'stage' && G.stage && G.goalReached && G.stage.hold > 0 && G.sim.blockCount() >= G.stage.goal) {
          G.holdTimer += dt;
          if (!G.holdAnnounced) {
            G.holdAnnounced = true;
            hint('버텨라! ' + G.stage.hold.toFixed(0) + '초', 1800);
          }
          if (G.holdTimer >= G.stage.hold) completeStage();
        }
        if (G.mode === 'stage' && G.sim.blockCount() < (G.stage ? G.stage.goal : 0)) G.holdTimer = 0;
      }
      if (G.state === 'dying') G.dyingT += dt;
      updateEffects(dt);
      updateHUD();
      render(now);
    } else {
      G.acc = 0;
    }
  }

  /* ============================ RENDER ============================ */
  function render(now) {
    if (!G.sim) return;
    var W = view.W, H = view.H;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);

    var shakeX = 0, shakeY = 0;
    if (G.shake > 0) {
      shakeX = (Math.random() - 0.5) * G.shake;
      shakeY = (Math.random() - 0.5) * G.shake;
    }
    ctx.save();
    ctx.translate(shakeX, shakeY);

    drawScenery(now);
    drawFulcrum();
    drawPlank();
    drawBlocks(now);
    drawFall(now);
    drawAim(now);
    drawWind();
    drawParticles();
    drawConfetti();
    drawDanger(now);
    if (G.state === 'dying' && G.mode === 'endless') drawDyingText(now);
    ctx.restore();
  }

  function drawScenery(now) {
    var W = view.W, H = view.H, S = view.S;
    var gy = view.cy + S * 0.40;
    // 바닥 그림자
    var g = ctx.createRadialGradient(view.cx, gy, 4, view.cx, gy, S * 0.9);
    g.addColorStop(0, 'rgba(110,140,255,0.16)');
    g.addColorStop(1, 'rgba(110,140,255,0)');
    ctx.fillStyle = g;
    ctx.save();
    ctx.translate(view.cx, gy);
    ctx.scale(1, 0.28);
    ctx.beginPath(); ctx.arc(0, 0, S * 0.95, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 지평선
    var lg = ctx.createLinearGradient(0, gy - 20, 0, gy + 20);
    lg.addColorStop(0, 'rgba(140,165,255,0)');
    lg.addColorStop(0.5, 'rgba(140,165,255,0.10)');
    lg.addColorStop(1, 'rgba(140,165,255,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, gy - 20, W, 40);

    // 떠다니는 먼지
    for (var i = 0; i < 26; i++) {
      var seed = i * 12.9898;
      var x = ((Math.sin(seed) * 43758.5453) % 1 + 1) % 1 * W;
      var base = ((Math.sin(seed * 1.7) * 12345.6) % 1 + 1) % 1 * H;
      var y = (base + now * (8 + (i % 5) * 4)) % H;
      var a = 0.06 + ((i % 4) * 0.02);
      ctx.fillStyle = 'rgba(190,210,255,' + a + ')';
      ctx.beginPath(); ctx.arc(x, y, 1 + (i % 3) * 0.6, 0, 6.283); ctx.fill();
    }
  }

  function drawFulcrum() {
    var cx = view.cx, cy = view.cy, S = view.S;
    var h = S * 0.30;
    // 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + h + 6, S * 0.22, S * 0.035, 0, 0, 6.283);
    ctx.fill();
    // 삼각 받침
    var g = ctx.createLinearGradient(cx - 40, cy, cx + 40, cy + h);
    g.addColorStop(0, '#cfd5f5');
    g.addColorStop(0.45, '#9aa2cf');
    g.addColorStop(1, '#5f679a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 2);
    ctx.lineTo(cx + S * 0.105, cy + h);
    ctx.lineTo(cx - S * 0.105, cy + h);
    ctx.closePath();
    ctx.fill();
    // 상단 하이라이트
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - S * 0.012, cy + 3);
    ctx.lineTo(cx - S * 0.078, cy + h - 2);
    ctx.stroke();
    // 축
    ctx.fillStyle = '#e9edff';
    ctx.beginPath(); ctx.arc(cx, cy, S * 0.022, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#0b0f1e';
    ctx.beginPath(); ctx.arc(cx, cy, S * 0.009, 0, 6.283); ctx.fill();
  }

  function plankPx() { return Math.max(7, Math.min(16, view.S * 0.06)); }

  function drawPlank() {
    var L = G.sim.L, S = view.S, cx = view.cx, cy = view.cy;
    var half = L * S, th = plankPx();
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(G.sim.theta);

    // 시소 아래 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.17)';
    rr(ctx, -half + 8, 6, half * 2 - 16, th + 3, th);
    ctx.fill();

    // 우드 바
    var g = ctx.createLinearGradient(0, -th / 2, 0, th / 2);
    g.addColorStop(0, '#ffe6b4');
    g.addColorStop(0.35, '#f3c477');
    g.addColorStop(0.72, '#cf9750');
    g.addColorStop(1, '#a06e30');
    ctx.fillStyle = g;
    rr(ctx, -half, -th / 2, half * 2, th, th / 2);
    ctx.fill();

    // 윗면 하이라이트
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    rr(ctx, -half + 3, -th / 2 + 1.5, half * 2 - 6, Math.max(1.5, th * 0.14), 2);
    ctx.fill();

    // 끝 캡
    ctx.fillStyle = '#ff8f9e';
    rr(ctx, -half, -th / 2, Math.max(6, th * 0.62), th, th / 2);
    ctx.fill();
    rr(ctx, half - Math.max(6, th * 0.62), -th / 2, Math.max(6, th * 0.62), th, th / 2);
    ctx.fill();

    // 중심 눈금
    ctx.strokeStyle = 'rgba(80,50,20,0.35)';
    ctx.lineWidth = 1;
    for (var i = -2; i <= 2; i++) {
      if (i === 0) continue;
      var x = (L / 5) * i * S;
      ctx.beginPath(); ctx.moveTo(x, -th / 4); ctx.lineTo(x, th / 4); ctx.stroke();
    }
    ctx.restore();
  }

  function blockColors(mass) {
    var c = (T.BLOCK_SPECS[String(mass)] || T.BLOCK_SPECS['3']).color;
    return c;
  }

  function drawBlockShape(x, y, w, h, mass, alpha, angle) {
    ctx.save();
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    var col = blockColors(mass);
    var r = Math.min(w, h) * 0.26;

    // 아래 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.26)';
    rr(ctx, -w / 2 + 1, -h / 2 + 3, w, h, r);
    ctx.fill();

    var g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, shade(col, 34));
    g.addColorStop(0.5, col);
    g.addColorStop(1, shade(col, -42));
    ctx.fillStyle = g;
    rr(ctx, -w / 2, -h / 2, w, h, r);
    ctx.fill();

    ctx.strokeStyle = 'rgba(0,0,0,0.20)';
    ctx.lineWidth = 1;
    rr(ctx, -w / 2 + 0.5, -h / 2 + 0.5, w - 1, h - 1, r);
    ctx.stroke();

    // 상단 하이라이트
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    rr(ctx, -w / 2 + w * 0.12, -h / 2 + h * 0.12, w * 0.76, Math.max(1.2, h * 0.13), h * 0.08);
    ctx.fill();

    // 무게 점
    var n = Math.min(4, mass);
    var dotR = Math.max(1.4, Math.min(2.8, w * 0.05));
    var gap = dotR * 2.8;
    var start = -(n - 1) * gap / 2;
    ctx.fillStyle = 'rgba(20,24,40,0.32)';
    for (var i = 0; i < n; i++) {
      ctx.beginPath();
      ctx.arc(start + i * gap, h * 0.06, dotR, 0, 6.283);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBlocks(now) {
    var S = view.S;
    for (var i = 0; i < G.sim.cols.length; i++) {
      var col = G.sim.cols[i];
      var layout = Sim.blockLayout(col);
      if (col.blocks.length >= G.sim.maxStack) {
        var top = layout[layout.length - 1];
        var tp = worldToScreen(col.x, top.n + top.b.h / 2 + 0.02);
        ctx.fillStyle = 'rgba(255,198,92,0.85)';
        ctx.font = '700 9px -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('MAX', tp.x, tp.y - 6);
      }
      for (var j = 0; j < layout.length; j++) {
        var it = layout[j];
        var p = worldToScreen(col.x, it.n);
        var sway = col.sway ? Math.sin(now * 38 + col.id) * col.sway * 0.012 : 0;
        drawBlockShape(p.x, p.y, it.b.w * S, it.b.h * S, it.b.m, 1, G.sim.theta + sway);
      }
    }
  }

  function drawFall(now) {
    var f = G.fall;
    if (!f) return;
    var p = Math.min(1, f.t / f.dur);
    var ease = p * p;
    var target = worldToScreen(f.x, f.bottom + f.h / 2);
    var y = lerp(view.ghostY, target.y, ease);
    var x = target.x;
    var scale = 1 + Math.sin(p * Math.PI) * 0.02;
    // 잔상
    ctx.globalAlpha = 0.25 * (1 - p);
    drawBlockShape(x, y - 16 * p, f.w * view.S * scale, f.h * view.S * scale, f.mass, 0.5, f.spin * p);
    ctx.globalAlpha = 1;
    drawBlockShape(x, y, f.w * view.S * scale, f.h * view.S * scale, f.mass, 1, f.spin * p);
  }

  function drawAim(now) {
    if (G.state !== 'playing' || !G.current || G.fall) return;
    if (!G.aimVisible) return;
    var p = currentPreview();
    if (!p) return;
    var S = view.S;
    var w = p.w * S, h = p.h * S;
    var target = worldToScreen(p.x, p.bottom + p.h / 2);
    var good = p.mode === 'plank' || p.mode === 'stack';

    // 세로 가이드
    var gx = target.x;
    var top = view.ghostY + h / 2;
    var grad = ctx.createLinearGradient(0, top, 0, target.y - h / 2);
    grad.addColorStop(0, good ? 'rgba(143,245,216,0)' : 'rgba(255,126,144,0)');
    grad.addColorStop(1, good ? 'rgba(143,245,216,0.5)' : 'rgba(255,126,144,0.5)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    ctx.moveTo(gx, top);
    ctx.lineTo(gx, Math.max(top + 1, target.y - h / 2 - 4));
    ctx.stroke();
    ctx.setLineDash([]);

    // 착지 예고
    ctx.save();
    ctx.translate(target.x, target.y);
    ctx.rotate(G.sim.theta);
    ctx.strokeStyle = good ? 'rgba(143,245,216,0.85)' : 'rgba(255,126,144,0.9)';
    ctx.fillStyle = good ? 'rgba(143,245,216,0.13)' : 'rgba(255,126,144,0.16)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    rr(ctx, -w / 2, -h / 2, w, h, Math.min(w, h) * 0.26);
    ctx.fill(); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    if (!good) {
      ctx.strokeStyle = 'rgba(255,126,144,0.9)';
      ctx.lineWidth = 2.5;
      var rr2 = Math.min(w, h) * 0.22;
      ctx.beginPath();
      ctx.moveTo(target.x - rr2, target.y - rr2); ctx.lineTo(target.x + rr2, target.y + rr2);
      ctx.moveTo(target.x + rr2, target.y - rr2); ctx.lineTo(target.x - rr2, target.y + rr2);
      ctx.stroke();
    }

    // 손에 든 블록(고스트)
    var bob = Math.sin(now * 3.2) * 3;
    drawBlockShape(gx, view.ghostY + bob, w, h, p.mass, 0.96, 0);

    // 아래 화살표
    var ay = view.ghostY + h / 2 + 9 + bob * 0.5;
    ctx.fillStyle = good ? 'rgba(143,245,216,0.75)' : 'rgba(255,126,144,0.75)';
    ctx.beginPath();
    ctx.moveTo(gx - 5, ay); ctx.lineTo(gx + 5, ay); ctx.lineTo(gx, ay + 6);
    ctx.closePath(); ctx.fill();
  }

  function drawWind() {
    var sim = G.sim;
    if (!sim || sim.wind < 0.6) return;
    var phase = Math.sin(sim.t * T.WIND_FREQ + sim.windPhase);
    var strength = Math.abs(phase) * clamp(sim.wind / 5, 0.25, 1);
    if (strength < 0.08) return;
    var dir = phase >= 0 ? 1 : -1;
    var W = view.W, H = view.H;
    ctx.save();
    ctx.strokeStyle = 'rgba(179,164,255,' + (0.10 + strength * 0.16) + ')';
    ctx.lineWidth = 1.4;
    for (var i = 0; i < 7; i++) {
      var y = H * 0.16 + i * H * 0.07 + Math.sin(sim.t * 1.4 + i) * 8;
      var len = 40 + strength * 120;
      var x = (sim.t * 160 * dir + i * 190) % (W + 240) - 120;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len * 0.5 * dir, y - 7, x + len * dir, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawParticles() {
    for (var i = 0; i < G.particles.length; i++) {
      var p = G.particles[i];
      var a = 1 - p.life / p.max;
      ctx.globalAlpha = a;
      if (p.block) {
        ctx.fillStyle = p.color;
        rr(ctx, p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, 3);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a + 0.4, 0, 6.283);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawConfetti() {
    for (var i = 0; i < G.confetti.length; i++) {
      var c = G.confetti[i];
      var a = clamp(1 - (c.life - c.max * 0.65) / (c.max * 0.35), 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawDanger(now) {
    if (!G.sim) return;
    var ratio = Math.abs(G.sim.theta) / G.sim.tiltLimit;
    if (ratio < 0.62) return;
    var pulse = 0.5 + 0.5 * Math.sin(now * 9);
    var a = (ratio - 0.62) / 0.38 * (0.16 + pulse * 0.14);
    var W = view.W, H = view.H;
    var g = ctx.createRadialGradient(W / 2, H * 0.6, Math.min(W, H) * 0.28, W / 2, H * 0.6, Math.max(W, H) * 0.75);
    g.addColorStop(0, 'rgba(255,60,90,0)');
    g.addColorStop(1, 'rgba(255,60,90,' + a.toFixed(3) + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 기울기 방향 화살표
    var dir = G.sim.theta > 0 ? 1 : -1;
    var edgeX = W / 2 + dir * W * 0.30;
    var edgeY = H * 0.62;
    ctx.save();
    ctx.globalAlpha = 0.55 + pulse * 0.35;
    ctx.translate(edgeX, edgeY);
    ctx.scale(dir, 1);
    ctx.fillStyle = '#ff8b9b';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(-14, -11); ctx.lineTo(-14, 11);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawDyingText(now) {
    ctx.save();
    ctx.globalAlpha = clamp(1 - G.dyingT / 1.0, 0, 1) * 0.9;
    ctx.fillStyle = '#ff8b9b';
    ctx.font = '900 22px -apple-system, "Apple SD Gothic Neo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('뒤집혔어요!', view.W / 2, view.H * 0.32);
    ctx.restore();
  }

  /* ============================ INPUT ============================ */
  el.canvas.addEventListener('pointerdown', function (e) {
    if (G.state !== 'playing') return;
    Sound.unlock();
    G.pointerDown = true;
    G.pointerType = e.pointerType || 'mouse';
    setAimFromEvent(e);
    e.preventDefault();
  }, { passive: false });

  el.canvas.addEventListener('pointermove', function (e) {
    if (G.state !== 'playing') return;
    if (G.pointerDown) { setAimFromEvent(e); e.preventDefault(); }
    else if (e.pointerType === 'mouse') { setAimFromEvent(e); }
  }, { passive: false });

  window.addEventListener('pointerup', function (e) {
    if (G.state !== 'playing') { G.pointerDown = false; return; }
    if (!G.pointerDown) return;
    G.pointerDown = false;
    tryDrop();
  });

  el.canvas.addEventListener('pointercancel', function () { G.pointerDown = false; });
  window.addEventListener('blur', function () { G.pointerDown = false; });

  window.addEventListener('keydown', function (e) {
    if (G.state !== 'playing') {
      if (e.key === 'Escape' && G.state === 'paused') { hideSheet(); G.state = 'playing'; G.lastT = 0; }
      return;
    }
    if (e.key === 'ArrowLeft') { G.aimX = clamp(G.aimX - 0.05, -G.sim.L - 0.12, G.sim.L + 0.12); G.aimVisible = true; e.preventDefault(); }
    else if (e.key === 'ArrowRight') { G.aimX = clamp(G.aimX + 0.05, -G.sim.L - 0.12, G.sim.L + 0.12); G.aimVisible = true; e.preventDefault(); }
    else if (e.key === ' ' || e.key === 'Enter') { tryDrop(); e.preventDefault(); }
    else if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') { pauseGame(); }
  });

  function pauseGame() {
    if (G.state !== 'playing') return;
    G.state = 'paused';
    Sound.tap();
    showSheet({
      emoji: '⏸️',
      title: '일시정지',
      sub: G.mode === 'stage' ? ('STAGE ' + G.stage.id + ' · ' + G.stage.name) : '무한 밸런스',
      body: '<div class="result-stats">' +
        '<div class="result-stat"><span>블록</span><b>' + G.sim.blockCount() + '</b></div>' +
        '<div class="result-stat"><span>' + (G.mode === 'stage' ? '낙하' : '점수') + '</span><b>' +
        (G.mode === 'stage' ? G.dropsUsed + '/' + G.stage.drops : G.score) + '</b></div>' +
        '</div>',
      actions: [
        { label: '계속하기', act: 'resume', primary: true },
        { label: '다시 시작', act: G.mode === 'stage' ? 'retry' : 'restart', small: true },
        { label: '홈으로', act: 'home', small: true }
      ]
    });
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && G.state === 'playing') pauseGame();
  });

  /* ============================ HEADER BUTTONS ============================ */
  $('#btn-endless').addEventListener('click', function () { Sound.tap(); startEndless(); });
  $('#btn-stages').addEventListener('click', function () { Sound.tap(); openStages(); });
  $('#btn-stages-back').addEventListener('click', function () { Sound.tap(); goHome(); });
  $('#btn-pause').addEventListener('click', function () { pauseGame(); });
  el.btnSound.addEventListener('click', function () { Sound.unlock(); Sound.setMuted(!Sound.muted); });
  el.btnMute.addEventListener('click', function () { Sound.unlock(); Sound.setMuted(!Sound.muted); });
  $('#btn-help').addEventListener('click', function () {
    Sound.tap();
    showSheet({
      emoji: '⚖️',
      title: '게임 방법',
      sub: '5초면 충분해요',
      body: '<div class="help-list">' +
        '<div class="help-item"><span class="help-ico">👈</span><div>화면을 <b>좌우로 움직여</b> 블록을 놓을 자리를 정하세요. PC는 마우스, 모바일은 드래그예요.</div></div>' +
        '<div class="help-item"><span class="help-ico">👇</span><div><b>손을 떼면</b> 블록이 떨어집니다. 점선으로 착지 위치가 미리 보여요.</div></div>' +
        '<div class="help-item"><span class="help-ico">⚖️</span><div>블록이 쌓이면 <b>무거운 쪽으로 시소가 기울어요.</b> 반대쪽에 블록을 놓아 균형을 잡으세요.</div></div>' +
        '<div class="help-item"><span class="help-ico">💥</span><div>기울기가 한계를 넘으면 <b>뒤집혀요.</b> 끝에서 블록이 미끄러지면 잃게 됩니다.</div></div>' +
        '<div class="help-item"><span class="help-ico">✨</span><div>블록이 놓인 뒤 <b>수평에 가까우면 PERFECT</b> — 콤보와 보너스 점수!</div></div>' +
        '</div>',
      actions: [{ label: '알겠어요', act: 'help-close', primary: true }]
    });
  });

  /* ============================ TEST API ============================ */
  window.SEESAW_TEST = {
    G: G,
    sim: function () { return G.sim; },
    startEndless: startEndless,
    startStage: startStage,
    setAim: function (x) { G.aimX = x; G.aimVisible = true; },
    aim: function () { return G.aimX; },
    tryDrop: tryDrop,
    state: function () {
      return {
        mode: G.mode, state: G.state, blocks: G.sim ? G.sim.blockCount() : 0,
        theta: G.sim ? G.sim.theta : 0, omega: G.sim ? G.sim.omega : 0,
        moment: G.sim ? G.sim.moment() : 0, inertia: G.sim ? G.sim.inertia() : 0,
        cols: G.sim ? G.sim.cols.map(function (c) { return { x: c.x, mass: c.mass, n: c.blocks.length }; }) : [],
        score: G.score, hearts: G.hearts, dropsUsed: G.dropsUsed, combo: G.combo
      };
    },
    step: function (n) {
      for (var i = 0; i < n; i++) G.sim.step(T.DT);
      return this.state();
    },
    settle: function (seconds) {
      var n = Math.round((seconds || 2) / T.DT);
      var peak = 0;
      for (var i = 0; i < n; i++) {
        G.sim.step(T.DT);
        peak = Math.max(peak, Math.abs(G.sim.theta));
      }
      return { theta: G.sim.theta, omega: G.sim.omega, peak: peak,
               cols: G.sim.cols.map(function (c) { return { x: c.x, mass: c.mass, n: c.blocks.length }; }) };
    },
    preview: function (mass, x) { return G.sim.preview(mass, x); },
    land: function (mass, x, colId) { return G.sim.land(mass, x, colId); },
    errors: function () { return window.__seesawErrors.slice(); }
  };

  /* ============================ BOOT ============================ */
  Sound.muted = Save.get('seesaw.sound', 1) === 0;
  updateSoundButtons();
  refreshHome();
  resize();
  requestAnimationFrame(loop);

  // 최초 방문이면 도움말을 한 번 보여준다
  if (G.tut) {
    setTimeout(function () {
      if (G.state !== 'home') return;
      Save.set('seesaw.seen', 1);
    }, 500);
  }
})();
