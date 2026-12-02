/* =====================================================================
   ONE-TAP ORBIT — game.js
   렌더(Canvas 2D) · 입력(탭/클릭/키) · 사운드(Web Audio) · 진동 ·
   화면 흐름 · 저장(localStorage)
   게임 규칙/물리는 core.js (window.OTOCore) 에 있습니다.
   ===================================================================== */
(function () {
  'use strict';

  var C = window.OTOCore;
  if (!C) {
    console.error('ONE-TAP ORBIT: core.js를 먼저 불러와야 합니다.');
    return;
  }

  var T = C.TUNING;
  var TAU = Math.PI * 2;
  var SAVE_KEY = 'onetaorbit.save.v1';
  var STAGE_COUNT = T.stageCount;

  /* 팔레트 (core.js 의 color 인덱스와 대응) */
  var PALETTE = [
    { main: '#5fe0bd', light: '#c6fff0', dark: '#12695c', name: 'mint' },
    { main: '#ff7a90', light: '#ffd0d8', dark: '#7d2333', name: 'coral' },
    { main: '#ffd166', light: '#fff2c9', dark: '#8a5f14', name: 'gold' },
    { main: '#a99bff', light: '#e2dcff', dark: '#42338f', name: 'violet' },
    { main: '#63c9ff', light: '#cbeaff', dark: '#12557d', name: 'sky' },
    { main: '#35d8d8', light: '#ccfffd', dark: '#0c5a63', name: 'turq' },
    { main: '#5aa9ff', light: '#d6e9ff', dark: '#123f7d', name: 'azure' }
  ];

  function pal(i) { return PALETTE[(i | 0) % PALETTE.length]; }

  /* ------------------------------------------------------------------ *
   * 저장
   * ------------------------------------------------------------------ */
  var save = loadSave();

  function loadSave() {
    var d = { best: 0, bestCombo: 0, stars: {}, mute: false, plays: 0, tutorial: false };
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return d;
      var o = JSON.parse(raw);
      if (o && typeof o === 'object') {
        d.best = Math.max(0, o.best | 0);
        d.bestCombo = Math.max(0, o.bestCombo | 0);
        d.stars = (o.stars && typeof o.stars === 'object') ? o.stars : {};
        d.mute = !!o.mute;
        d.plays = Math.max(0, o.plays | 0);
        d.tutorial = !!o.tutorial;
      }
    } catch (e) { /* localStorage 차단 환경 */ }
    return d;
  }

  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ }
  }

  function clearedCount() {
    var n = 0;
    for (var k in save.stars) if (save.stars[k] > 0) n++;
    return n;
  }

  /* ------------------------------------------------------------------ *
   * 사운드 (Web Audio 합성 — 외부 파일 없음)
   * ------------------------------------------------------------------ */
  var Sfx = {
    ctx: null,
    master: null,
    padGain: null,
    muted: !!save.mute,
    ready: false,

    init: function () {
      if (this.ready) return;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.42;
        this.master.connect(this.ctx.destination);
        this.ready = true;
        this.startPad();
      } catch (e) { this.ready = false; }
    },

    resume: function () {
      if (!this.ready) this.init();
      if (this.ctx && this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) {} }
    },

    setMuted: function (m) {
      this.muted = !!m;
      if (this.master) {
        var t = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(t);
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.42, t, 0.05);
      }
    },

    /* 우주 저음 패드 — 아주 작게, 게임 중에만 */
    startPad: function () {
      if (!this.ready || this.padGain) return;
      var ctx = this.ctx;
      var g = ctx.createGain();
      g.gain.value = 0;
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 340;
      lp.Q.value = 0.6;
      var o1 = ctx.createOscillator();
      o1.type = 'sine';
      o1.frequency.value = 55;
      var o2 = ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.value = 82.5;
      var g2 = ctx.createGain();
      g2.gain.value = 0.5;
      o1.connect(lp);
      o2.connect(g2);
      g2.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      o1.start();
      o2.start();
      this.padGain = g;
    },

    pad: function (level) {
      if (!this.padGain) return;
      var t = this.ctx.currentTime;
      this.padGain.gain.cancelScheduledValues(t);
      this.padGain.gain.setTargetAtTime(this.muted ? 0 : level, t, 0.5);
    },

    tone: function (opt) {
      if (!this.ready || this.muted) return;
      var ctx = this.ctx;
      var t0 = ctx.currentTime + (opt.delay || 0);
      var dur = opt.dur || 0.18;
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = opt.type || 'sine';
      o.frequency.setValueAtTime(opt.freq, t0);
      if (opt.to) o.frequency.exponentialRampToValueAtTime(Math.max(30, opt.to), t0 + dur);
      var vol = (opt.vol == null ? 0.3 : opt.vol);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      if (opt.filter) {
        var f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(opt.filter, t0);
        if (opt.filterTo) f.frequency.exponentialRampToValueAtTime(opt.filterTo, t0 + dur);
        g.connect(f);
        f.connect(this.master);
      } else {
        g.connect(this.master);
      }
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    },

    noise: function (dur, vol, from, to, delay) {
      if (!this.ready || this.muted) return;
      var ctx = this.ctx;
      var t0 = ctx.currentTime + (delay || 0);
      var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) {
        var env = 1 - i / len;
        data[i] = (Math.random() * 2 - 1) * env * env;
      }
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(from, t0);
      f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
      f.Q.value = 1.4;
      var g = ctx.createGain();
      g.gain.value = vol == null ? 0.2 : vol;
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    },

    launch: function () {
      this.tone({ freq: 660, to: 300, dur: 0.16, type: 'triangle', vol: 0.20 });
      this.noise(0.16, 0.10, 1800, 500);
    },
    capture: function (combo, centered) {
      var scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];
      var step = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
      var f = 523.25 * Math.pow(2, step / 12);
      this.tone({ freq: f, dur: 0.22, type: 'sine', vol: 0.26 });
      this.tone({ freq: f * 1.5, dur: 0.16, type: 'triangle', vol: 0.10, delay: 0.02 });
      if (centered) {
        this.tone({ freq: f * 2, dur: 0.26, type: 'sine', vol: 0.18, delay: 0.03 });
        this.tone({ freq: f * 3, dur: 0.30, type: 'sine', vol: 0.09, delay: 0.06 });
      }
    },
    miss: function () {
      this.tone({ freq: 200, to: 70, dur: 0.45, type: 'sawtooth', vol: 0.18, filter: 900, filterTo: 220 });
    },
    break: function () {
      this.noise(0.42, 0.26, 2200, 180);
      this.tone({ freq: 120, to: 55, dur: 0.4, type: 'square', vol: 0.12, filter: 700, filterTo: 160 });
    },
    clear: function () {
      var self = this;
      [0, 4, 7, 12, 16].forEach(function (s, i) {
        self.tone({ freq: 523.25 * Math.pow(2, s / 12), dur: 0.34, type: 'triangle', vol: 0.22, delay: i * 0.085 });
      });
    },
    over: function () {
      var self = this;
      [12, 7, 3, 0].forEach(function (s, i) {
        self.tone({ freq: 392 * Math.pow(2, s / 12), dur: 0.36, type: 'sine', vol: 0.2, delay: i * 0.13 });
      });
    },
    ui: function () { this.tone({ freq: 880, dur: 0.06, type: 'sine', vol: 0.12 }); }
  };

  /* ------------------------------------------------------------------ *
   * DOM
   * ------------------------------------------------------------------ */
  function $(id) { return document.getElementById(id); }

  var el = {
    home: $('screen-home'),
    stages: $('screen-stages'),
    game: $('screen-game'),
    overlay: $('overlay'),
    panel: $('panel'),
    cv: $('cv'),
    wrap: $('stage-wrap'),
    hudMode: $('hud-mode'),
    hudScore: $('hud-score'),
    hudHearts: $('hud-hearts'),
    hudProgress: $('hud-progress'),
    hudProgressFill: $('hud-progress-fill'),
    hudProgressText: $('hud-progress-text'),
    combo: $('combo'),
    comboN: $('combo-n'),
    hint: $('hint'),
    flash: $('flash'),
    stageGrid: $('stage-grid'),
    stageProgress: $('stage-progress'),
    stageCleared: $('stage-cleared'),
    homeBest: $('home-best'),
    homeCombo: $('home-combo')
  };

  var R = {
    ctx: el.cv.getContext('2d'),
    W: 390, H: 700, dpr: 1, scale: 5.4, viewW: T.worldW, viewH: 130,
    bg: null
  };

  var G = {
    screen: 'home',
    world: null,
    mode: 'endless',
    stage: 1,
    paused: false,
    overlay: false,
    lastTs: 0,
    raf: 0,
    trail: [],
    particles: [],
    rings: [],
    floats: [],
    shakeX: 0,
    shakeY: 0,
    shakeT: 0,
    hudScore: 0,
    hudScoreTarget: 0,
    timers: [],
    hintShown: false,
    misses: 0
  };

  /* ------------------------------------------------------------------ *
   * 화면 전환
   * ------------------------------------------------------------------ */
  function show(name) {
    G.screen = name;
    el.home.classList.toggle('is-active', name === 'home');
    el.stages.classList.toggle('is-active', name === 'stages');
    el.game.classList.toggle('is-active', name === 'game');
    if (name === 'home') {
      Sfx.pad(0);
      refreshHome();
    } else if (name === 'stages') {
      buildStageGrid();
    } else if (name === 'game') {
      requestAnimationFrame(function () { resize(); });
    }
  }

  function refreshHome() {
    el.homeBest.textContent = save.best || 0;
    el.homeCombo.textContent = save.bestCombo || 0;
    el.stageProgress.textContent = clearedCount();
    el.stageCleared.textContent = clearedCount();
    setSoundIcons();
  }

  function setSoundIcons() {
    var nodes = document.querySelectorAll('[data-sound-icon]');
    for (var i = 0; i < nodes.length; i++) nodes[i].textContent = save.mute ? '🔇' : '🔊';
    var btns = [ $('btn-sound'), $('btn-sound-home') ];
    for (var j = 0; j < btns.length; j++) {
      if (btns[j]) btns[j].setAttribute('aria-pressed', save.mute ? 'true' : 'false');
    }
  }

  function toggleMute() {
    save.mute = !save.mute;
    persist();
    Sfx.setMuted(save.mute);
    setSoundIcons();
    if (!save.mute) { Sfx.resume(); Sfx.ui(); }
  }

  /* ------------------------------------------------------------------ *
   * 스테이지 선택 그리드
   * ------------------------------------------------------------------ */
  function buildStageGrid() {
    var html = '';
    for (var n = 1; n <= STAGE_COUNT; n++) {
      var st = save.stars[n] | 0;
      var unlocked = n === 1 || (save.stars[n - 1] | 0) > 0;
      var cls = 'stage-cell';
      if (!unlocked) cls += ' locked';
      else if (st === 3) cls += ' gold';
      else if (st > 0) cls += ' cleared';
      var stars = '';
      if (st > 0) {
        stars = '<span class="stars">' +
          (st >= 1 ? '★' : '<span class="off">★</span>') +
          (st >= 2 ? '★' : '<span class="off">★</span>') +
          (st >= 3 ? '★' : '<span class="off">★</span>') + '</span>';
      }
      html += '<button class="' + cls + '" type="button" data-stage="' + n + '"' +
        (unlocked ? '' : ' aria-disabled="true"') + '>' + n + stars + '</button>';
    }
    el.stageGrid.innerHTML = html;
    el.stageCleared.textContent = clearedCount();
  }

  /* ------------------------------------------------------------------ *
   * 게임 시작 / 종료
   * ------------------------------------------------------------------ */
  function newWorld(mode, stage, seed) {
    return new C.World({
      mode: mode === 'stage' ? 'stage' : 'endless',
      stage: stage || 1,
      seed: seed,
      viewW: R.viewW,
      viewH: R.viewH
    });
  }

  function begin(world, mode) {
    G.world = world;
    G.mode = mode;
    G.stage = world.stageNo;
    G.paused = false;
    G.overlay = false;
    G.trail = [];
    G.particles = [];
    G.rings = [];
    G.floats = [];
    G.timers = [];
    G.misses = 0;
    G.hudScore = 0;
    G.hudScoreTarget = 0;
    G.shakeT = 0;

    closeOverlay();
    show('game');
    resize();

    Sfx.resume();
    Sfx.pad(mode === 'stage' ? 0.05 : 0.045);

    document.querySelector('.hud').classList.toggle('stage-mode', mode === 'stage');
    el.hudMode.textContent = mode === 'stage' ? ('STAGE ' + pad2(world.stageNo) + ' / 40') : 'ENDLESS · 무한 궤도';
    el.hudScore.textContent = '0';
    el.hudHearts.hidden = mode === 'stage';
    el.hudProgress.hidden = mode !== 'stage';
    if (mode === 'stage') {
      el.hudProgressFill.style.width = '0%';
      el.hudProgressText.textContent = '0/' + world.goalTotal;
    }
    syncHud(true);

    var showHint = !save.tutorial || mode === 'stage';
    el.hint.hidden = !showHint;
    el.hint.classList.remove('gone');
    G.hintShown = showHint;
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function startEndless(seed) {
    Sfx.ui();
    begin(newWorld('endless', 0, seed), 'endless');
  }

  function startStage(n, seed) {
    n = Math.max(1, Math.min(STAGE_COUNT, n | 0));
    Sfx.ui();
    begin(newWorld('stage', n, seed), 'stage');
  }

  function restart() {
    if (G.mode === 'stage') startStage(G.stage);
    else startEndless();
  }

  function goHome() {
    G.world = null;
    closeOverlay();
    Sfx.pad(0);
    show('home');
  }

  /* ------------------------------------------------------------------ *
   * 입력
   * ------------------------------------------------------------------ */
  function tap() {
    if (G.screen !== 'game' || !G.world || G.paused || G.overlay) return;
    var w = G.world;
    if (w.phase === 'orbit' || w.phase === 'ready') {
      var shot = w.launch();
      Sfx.launch();
      if (shot) vibrate(8);
      if (G.hintShown) {
        G.hintShown = false;
        save.tutorial = true;
        persist();
        el.hint.classList.add('gone');
        setTimeout(function () { if (!G.hintShown) el.hint.hidden = true; }, 420);
      }
    }
  }

  function vibrate(ms) {
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
  }

  el.wrap.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    tap();
  }, { passive: false });

  el.wrap.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  window.addEventListener('keydown', function (e) {
    if (e.repeat) return;
    if (e.code === 'Space' || e.code === 'Enter' || e.key === ' ') {
      if (G.screen === 'game') { e.preventDefault(); tap(); }
    } else if (e.key === 'Escape') {
      if (G.screen === 'game' && !G.overlay) { e.preventDefault(); openPause(); }
      else if (G.overlay) { closeOverlay(); }
    } else if (e.key === 'm' || e.key === 'M') {
      toggleMute();
    }
  });

  /* ------------------------------------------------------------------ *
   * HUD
   * ------------------------------------------------------------------ */
  function syncHud(force) {
    var w = G.world;
    if (!w) return;
    G.hudScoreTarget = w.score;

    if (G.mode === 'endless') {
      var html = '';
      for (var i = 0; i < T.hearts; i++) {
        html += '<i class="heart' + (i < w.hearts ? '' : ' dead') + '">♥</i>';
      }
      if (el.hudHearts.innerHTML !== html) el.hudHearts.innerHTML = html;
    } else {
      var pct = w.goalTotal ? Math.min(100, (w.hops / w.goalTotal) * 100) : 0;
      el.hudProgressFill.style.width = pct.toFixed(1) + '%';
      el.hudProgressText.textContent = w.hops + '/' + w.goalTotal;
    }

    if (w.combo >= 2) {
      el.combo.hidden = false;
      el.comboN.textContent = 'x' + w.combo;
      el.combo.classList.add('on');
    } else {
      el.combo.classList.remove('on');
    }
  }

  /* ------------------------------------------------------------------ *
   * 이벤트 → 연출
   * ------------------------------------------------------------------ */
  function handleEvents() {
    var w = G.world;
    if (!w) return;
    var evs = w.drain();
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      switch (e.type) {
        case 'launch':
          Sfx.launch();
          ring(e.x, e.y, e.color || 0, 0.6);
          for (var k = 0; k < 7; k++) {
            particle(e.x, e.y, -e.dx * (2 + Math.random() * 5), -e.dy * (2 + Math.random() * 5),
              0.35, 0, 0.7 + Math.random() * 0.8, 'mint');
          }
          break;
        case 'good':
          Sfx.capture(e.combo, false);
          burst(e.x, e.y, e.color, e.centered ? 16 : 9, e.centered ? 1.4 : 1);
          floatText(e.centered ? 'BULLSEYE' : 'NICE', e.x, e.y, e.centered ? '#ffd166' : '#cfe9ff', e.centered ? 21 : 15);
          vibrate(10);
          break;
        case 'perfect':
          Sfx.capture(e.combo, e.centered);
          burst(e.x, e.y, e.color, e.centered ? 30 : 18, e.centered ? 1.9 : 1.35);
          ring(e.x, e.y, e.color, 1.1);
          floatText(e.centered ? 'BULLSEYE' : 'PERFECT', e.x, e.y, '#ffd166', e.centered ? 24 : 19);
          if (e.combo >= 2) floatText('x' + e.combo, e.x, e.y - 7, '#fff', 13);
          G.shakeT = Math.max(G.shakeT, e.centered ? 0.30 : 0.20);
          vibrate(e.centered ? [10, 20, 14] : 14);
          break;
        case 'break':
          Sfx.break();
          burst(e.x, e.y, e.color, 26, 1.9);
          ring(e.x, e.y, e.color, 1.5);
          floatText('CRUMBLE!', e.x, e.y, '#ffb3c0', 15);
          G.shakeT = Math.max(G.shakeT, 0.45);
          break;
        case 'miss':
          Sfx.miss();
          flashScreen();
          G.shakeT = Math.max(G.shakeT, 0.5);
          break;
        case 'stagefail':
          G.misses++;
          G.timers.push({ t: 0.55, once: true, fn: openMiss });
          break;
        case 'respawn':
          syncHud();
          ring(w.core.x, w.core.y, 0, 0.8);
          break;
        case 'over':
          onGameOver();
          break;
        case 'clear':
          onStageClear();
          break;
      }
    }
    syncHud();
  }

  function onGameOver() {
    Sfx.pad(0);
    Sfx.over();
    G.shakeT = 0.6;
    var w = G.world;
    var isBest = w.score > save.best;
    if (isBest) save.best = w.score;
    if (w.bestCombo > save.bestCombo) save.bestCombo = w.bestCombo;
    save.plays++;
    persist();
    G.timers.push({
      t: 0.75, once: true, fn: function () {
        openOverlay(
          '<p class="p-kicker">ENDLESS</p>' +
          '<h2 class="p-title">' + (isBest ? '신기록!' : '궤도 이탈') + '</h2>' +
          '<p class="p-sub">' + (isBest ? '최고 기록을 새로 썼어요.' : '하트를 모두 잃었어요.') + '</p>' +
          '<div class="p-stats">' +
          '<div class="p-stat"><b>' + w.score + '</b><span>점수</span></div>' +
          '<div class="p-stat"><b>' + save.best + '</b><span>최고</span></div>' +
          '<div class="p-stat"><b>' + w.bestCombo + '</b><span>최고 콤보</span></div>' +
          '</div>' +
          '<div class="p-actions">' +
          '<button class="p-btn primary" type="button" data-act="retry">다시 도전</button>' +
          '<button class="p-btn ghost" type="button" data-act="home">홈으로</button>' +
          '</div>'
        );
      }
    });
  }

  function onStageClear() {
    Sfx.pad(0.02);
    Sfx.clear();
    var w = G.world;
    var n = w.stageNo;
    var hops = w.goalTotal;
    var stars = w.perfects >= hops ? 3 : (w.perfects >= Math.ceil(hops * 0.6) ? 2 : 1);
    var prev = save.stars[n] | 0;
    if (stars > prev) save.stars[n] = stars;
    if (w.score > save.best) save.best = w.score;
    if (w.bestCombo > save.bestCombo) save.bestCombo = w.bestCombo;
    persist();

    for (var i = 0; i < 40; i++) {
      burst(w.core.x + (Math.random() * 30 - 15), w.core.y + (Math.random() * 24 - 12),
        i % 5, 1, 1.2);
    }
    G.shakeT = 0.35;

    var starHtml = '';
    for (var s = 1; s <= 3; s++) {
      starHtml += (s <= stars ? '★' : '<span class="off">★</span>');
    }
    var last = n >= STAGE_COUNT;
    G.timers.push({
      t: 1.05, once: true, fn: function () {
        openOverlay(
          '<p class="p-kicker">STAGE ' + pad2(n) + ' CLEAR</p>' +
          '<h2 class="p-title">' + (last ? '모든 궤도 정복!' : '궤도 안착!') + '</h2>' +
          '<div class="p-stars">' + starHtml + '</div>' +
          '<p class="p-sub">' + (last ? '40개 스테이지를 모두 클리어했어요. 대단해요!' : 'PERFECT ' + w.perfects + ' / ' + hops + ' · 점수 ' + w.score) + '</p>' +
          '<div class="p-actions">' +
          (last
            ? '<button class="p-btn primary" type="button" data-act="stages">스테이지 목록</button>'
            : '<button class="p-btn primary" type="button" data-act="next">다음 스테이지</button>') +
          '<div class="p-row">' +
          '<button class="p-btn ghost" type="button" data-act="retry">다시</button>' +
          '<button class="p-btn ghost" type="button" data-act="home">홈</button>' +
          '</div></div>'
        );
      }
    });
  }

  function openMiss() {
    if (G.screen !== 'game' || !G.world) return;
    openOverlay(
      '<p class="p-kicker">STAGE ' + pad2(G.world.stageNo) + '</p>' +
      '<h2 class="p-title">궤도 이탈</h2>' +
      '<p class="p-sub">행성의 궤도 원 안으로 들어가야 포획됩니다.<br>가이드선이 초록(또는 금색)일 때 탭하세요.</p>' +
      '<div class="p-actions">' +
      '<button class="p-btn primary" type="button" data-act="retry">다시 도전</button>' +
      '<button class="p-btn ghost" type="button" data-act="home">홈으로</button>' +
      '</div>'
    );
  }

  /* ------------------------------------------------------------------ *
   * 오버레이
   * ------------------------------------------------------------------ */
  function openOverlay(html) {
    el.panel.innerHTML = html;
    el.overlay.hidden = false;
    G.overlay = true;
    Sfx.pad(0);
  }

  function closeOverlay() {
    el.overlay.hidden = true;
    G.overlay = false;
    G.paused = false;
  }

  function openHelp() {
    Sfx.ui();
    openOverlay(
      '<p class="p-kicker">HOW TO PLAY</p>' +
      '<h2 class="p-title">탭 한 번이면 끝</h2>' +
      '<div class="p-how">' +
      '<div class="p-how-item"><i>1</i><div><b>화면을 탭</b><span>코어가 지금 도는 궤도의 접선 방향(살짝 바깥)으로 발사됩니다.</span></div></div>' +
      '<div class="p-how-item"><i>2</i><div><b>행성의 궤도 원을 통과하면 포획</b><span>점선 가이드가 지금 쏘면 지나갈 길을 보여줍니다. 민트 = 포획, 빨강 = 빗나감.</span></div></div>' +
      '<div class="p-how-item"><i>3</i><div><b>금빛 순간에 쏘면 PERFECT</b><span>가이드가 행성 중심을 꿰뚫으면 금색으로 변합니다. 콤보가 쌓이고 점수가 오릅니다.</span></div></div>' +
      '<div class="p-how-item"><i>4</i><div><b>화면 밖으로 나가면 하트 -1</b><span>무한 궤도는 하트 3개, 스테이지는 그 자리에서 재시도입니다.</span></div></div>' +
      '</div>' +
      '<div class="p-legend">' +
      '<div class="p-legend-item"><i class="dot-k s"></i><b>작은 행성</b> — 궤도가 작아 조준이 빡빡합니다</div>' +
      '<div class="p-legend-item"><i class="dot-k r"></i><b>역회전</b> — 포획되면 회전 방향이 반대로 바뀝니다</div>' +
      '<div class="p-legend-item"><i class="dot-k f"></i><b>금 가는 행성</b> — 오래 돌면 부서집니다. 서둘러요</div>' +
      '<div class="p-legend-item"><i class="dot-k m"></i><b>움직이는 행성</b> — 좌우로 흔들립니다</div>' +
      '</div>' +
      '<button class="p-btn primary" type="button" data-act="close">알겠어요</button>'
    );
  }

  function openPause() {
    if (G.screen !== 'game' || G.overlay) return;
    Sfx.ui();
    openOverlay(
      '<p class="p-kicker">PAUSE</p>' +
      '<h2 class="p-title">잠시 멈춤</h2>' +
      '<p class="p-sub">' + (G.mode === 'stage' ? 'STAGE ' + pad2(G.stage) : 'ENDLESS') + ' · 점수 ' + (G.world ? G.world.score : 0) + '</p>' +
      '<div class="p-actions">' +
      '<button class="p-btn primary" type="button" data-act="resume">계속하기</button>' +
      '<div class="p-row">' +
      '<button class="p-btn ghost" type="button" data-act="retry">처음부터</button>' +
      '<button class="p-btn ghost" type="button" data-act="home">홈</button>' +
      '</div></div>'
    );
  }

  el.panel.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!b) return;
    var act = b.getAttribute('data-act');
    Sfx.ui();
    if (act === 'close') { closeOverlay(); if (G.screen === 'game') Sfx.pad(0.045); }
    else if (act === 'resume') { closeOverlay(); Sfx.pad(0.045); }
    else if (act === 'retry') { closeOverlay(); restart(); }
    else if (act === 'home') { goHome(); }
    else if (act === 'next') { closeOverlay(); startStage(G.stage + 1); }
    else if (act === 'stages') { closeOverlay(); show('stages'); }
  });

  el.overlay.addEventListener('click', function (e) {
    if (e.target === el.overlay && el.overlay.getAttribute('data-dismiss') === '1') closeOverlay();
  });

  /* ------------------------------------------------------------------ *
   * 버튼
   * ------------------------------------------------------------------ */
  $('btn-endless').addEventListener('click', function () { startEndless(); });
  $('btn-stages').addEventListener('click', function () { Sfx.ui(); show('stages'); });
  $('btn-back-home').addEventListener('click', function () { Sfx.ui(); show('home'); });
  $('btn-help').addEventListener('click', openHelp);
  $('btn-sound').addEventListener('click', toggleMute);
  $('btn-sound-home').addEventListener('click', toggleMute);
  $('btn-home').addEventListener('click', function () { Sfx.ui(); goHome(); });
  $('btn-pause').addEventListener('click', openPause);

  el.stageGrid.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-stage]') : null;
    if (!b) return;
    var n = parseInt(b.getAttribute('data-stage'), 10);
    if (!n) return;
    var unlocked = n === 1 || (save.stars[n - 1] | 0) > 0;
    if (!unlocked) {
      Sfx.miss();
      b.animate && b.animate(
        [{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }],
        { duration: 220 }
      );
      return;
    }
    startStage(n);
  });

  /* ------------------------------------------------------------------ *
   * 캔버스 크기
   * ------------------------------------------------------------------ */
  function resize() {
    if (!el.wrap) return;
    var rect = el.wrap.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    R.W = rect.width;
    R.H = rect.height;
    R.dpr = Math.min(3, window.devicePixelRatio || 1);
    el.cv.width = Math.round(R.W * R.dpr);
    el.cv.height = Math.round(R.H * R.dpr);
    el.cv.style.width = R.W + 'px';
    el.cv.style.height = R.H + 'px';
    R.scale = R.W / T.worldW;
    R.viewW = T.worldW;
    R.viewH = R.H / R.scale;
    if (G.world) {
      G.world.viewW = R.viewW;
      G.world.viewH = R.viewH;
    }
    R.ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    buildBg();
  }

  var resizeTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 80);
  });
  window.addEventListener('orientationchange', function () {
    setTimeout(resize, 220);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', function () { setTimeout(resize, 80); });
  }

  /* 캔버스 배경 그라디언트 캐시 */
  function buildBg() {
    var ctx = R.ctx;
    var g = ctx.createLinearGradient(0, 0, R.W * 0.4, R.H);
    g.addColorStop(0, '#0a1226');
    g.addColorStop(0.45, '#070c1c');
    g.addColorStop(1, '#04060e');
    R.bg = g;
  }

  /* ------------------------------------------------------------------ *
   * 좌표
   * ------------------------------------------------------------------ */
  function sx(wx) { return (wx - G.world.cam.x) * R.scale + R.W / 2 + G.shakeX; }
  function sy(wy) { return (wy - G.world.cam.y) * R.scale + R.H * T.anchorY + G.shakeY; }

  /* ------------------------------------------------------------------ *
   * 연출 헬퍼
   * ------------------------------------------------------------------ */
  function particle(x, y, vx, vy, life, colorIdx, size, kind) {
    G.particles.push({
      x: x, y: y, vx: vx, vy: vy, life: life, max: life,
      color: typeof colorIdx === 'string' ? colorIdx : pal(colorIdx).main,
      size: size, kind: kind || 'dot'
    });
  }

  function burst(x, y, colorIdx, n, power) {
    var p = pal(colorIdx);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU;
      var sp = (2 + Math.random() * 9) * (power || 1);
      G.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.35 + Math.random() * 0.45, max: 0.8,
        color: Math.random() < 0.3 ? '#ffffff' : p.main,
        size: 0.5 + Math.random() * 1.3, kind: 'spark'
      });
    }
  }

  function ring(x, y, colorIdx, power) {
    G.rings.push({
      x: x, y: y, r: 0.6, max: 7 * (power || 1),
      life: 0.42, color: typeof colorIdx === 'string' ? colorIdx : pal(colorIdx).main
    });
  }

  function floatText(text, x, y, color, size) {
    G.floats.push({ text: text, x: x, y: y, color: color, size: size || 16, life: 0.9, max: 0.9 });
  }

  function flashScreen() {
    el.flash.classList.add('on');
    setTimeout(function () { el.flash.classList.remove('on'); }, 130);
  }

  /* ------------------------------------------------------------------ *
   * 업데이트
   * ------------------------------------------------------------------ */
  function stepWorld(dt) {
    var w = G.world;
    if (!w) return;

    w.step(dt);
    handleEvents();

    if (w.phase === 'free' || (w.phase === 'orbit' && w.orbitTime < 0.25)) {
      G.trail.push({ x: w.core.x, y: w.core.y, life: 0.34 });
      if (G.trail.length > T.trailMax) G.trail.shift();
    } else if (G.trail.length) {
      G.trail.shift();
    }

    /* 점수 카운터 부드럽게 */
    if (G.hudScore !== G.hudScoreTarget) {
      var d = G.hudScoreTarget - G.hudScore;
      G.hudScore += Math.abs(d) < 1 ? d : d * Math.min(1, dt * 12);
      el.hudScore.textContent = Math.round(G.hudScore);
    }
  }

  function updateEffects(dt) {
    var i, p;
    for (i = G.particles.length - 1; i >= 0; i--) {
      p = G.particles[i];
      p.life -= dt;
      if (p.life <= 0) { G.particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= (1 - 1.8 * dt);
      p.vy *= (1 - 1.8 * dt);
    }
    for (i = G.rings.length - 1; i >= 0; i--) {
      p = G.rings[i];
      p.life -= dt;
      p.r += (p.max - p.r) * Math.min(1, dt * 7);
      if (p.life <= 0) G.rings.splice(i, 1);
    }
    for (i = G.floats.length - 1; i >= 0; i--) {
      p = G.floats[i];
      p.life -= dt;
      p.y -= dt * 4.2;
      if (p.life <= 0) G.floats.splice(i, 1);
    }
    for (i = G.trail.length - 1; i >= 0; i--) {
      G.trail[i].life -= dt;
      if (G.trail[i].life <= 0) G.trail.splice(i, 1);
    }
    for (i = G.timers.length - 1; i >= 0; i--) {
      var tm = G.timers[i];
      tm.t -= dt;
      if (tm.t <= 0) {
        G.timers.splice(i, 1);
        if (tm.once) tm.once = false;
        tm.fn();
      }
    }
    /* 화면 흔들림 */
    if (G.shakeT > 0) {
      G.shakeT = Math.max(0, G.shakeT - dt);
      var amp = G.shakeT * 22;
      G.shakeX = (Math.random() * 2 - 1) * amp;
      G.shakeY = (Math.random() * 2 - 1) * amp;
    } else {
      G.shakeX = 0;
      G.shakeY = 0;
    }
  }

  var hudTick = 0;

  function frame(ts) {
    G.raf = requestAnimationFrame(frame);
    var dt = G.lastTs ? Math.min(0.05, (ts - G.lastTs) / 1000) : 0.016;
    G.lastTs = ts;

    if (G.screen !== 'game' || !G.world) return;

    var active = !G.paused && !G.overlay;
    if (active) {
      stepWorld(dt);
      updateEffects(dt);
      hudTick += dt;
      if (hudTick > 0.12) { hudTick = 0; syncHud(); }
    } else {
      /* 일시정지 중에도 파티클은 아주 느리게 */
      updateEffects(dt * 0.15);
    }
    render();
  }

  /* ------------------------------------------------------------------ *
   * 렌더
   * ------------------------------------------------------------------ */
  function render() {
    var ctx = R.ctx;
    var w = G.world;
    if (!w) return;

    ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    ctx.clearRect(0, 0, R.W, R.H);

    /* 배경 */
    if (!R.bg) buildBg();
    ctx.fillStyle = R.bg;
    ctx.fillRect(0, 0, R.W, R.H);

    drawNebula(ctx, w);
    drawStars(ctx, w);

    /* 월드 */
    drawWells(ctx, w);
    drawPlanets(ctx, w);
    drawTrail(ctx, w);
    if (w.phase === 'orbit' || w.phase === 'ready') drawGuide(ctx, w);
    drawCore(ctx, w);
    drawParticles(ctx);
    drawRings(ctx);
    drawFloats(ctx);
    drawVignette(ctx);
  }

  function drawNebula(ctx, w) {
    var t = w.time;
    var cx = R.W * 0.5 - (w.cam.x * 0.06 * R.scale);
    var cy = R.H * 0.42 - (w.cam.y * 0.06 * R.scale);
    var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R.W * 1.1);
    g.addColorStop(0, 'rgba(56, 110, 190, 0.16)');
    g.addColorStop(0.5, 'rgba(50, 60, 140, 0.07)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, R.W, R.H);

    var gx = R.W * 0.86 - (w.cam.x * 0.04 * R.scale) + Math.sin(t * 0.07) * 10;
    var gy = R.H * 0.78 - (w.cam.y * 0.04 * R.scale);
    var g2 = ctx.createRadialGradient(gx, gy, 0, gx, gy, R.W * 0.8);
    g2.addColorStop(0, 'rgba(120, 70, 170, 0.13)');
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, R.W, R.H);
  }

  function hash32(a, b, c) {
    var x = Math.imul(a | 0, 0x9E3779B1) ^ Math.imul(b | 0, 0x85EBCA77) ^ Math.imul(c | 0, 0xC2B2AE3D);
    x ^= x >>> 15;
    x = Math.imul(x, 0x2545F491);
    x ^= x >>> 13;
    x = Math.imul(x, 0x27D4EB2F);
    x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
  }

  var STAR_LAYERS = [
    { par: 0.10, tile: 26, size: 1.05, alpha: 0.55, n: 1 },
    { par: 0.24, tile: 34, size: 0.8, alpha: 0.40, n: 1 },
    { par: 0.46, tile: 46, size: 0.6, alpha: 0.30, n: 1 }
  ];

  function drawStars(ctx, w) {
    var t = w.time;
    ctx.save();
    for (var L = 0; L < STAR_LAYERS.length; L++) {
      var layer = STAR_LAYERS[L];
      var tile = layer.tile;
      var offX = w.cam.x * layer.par;
      var offY = w.cam.y * layer.par;
      var x0 = Math.floor((offX - R.W / (2 * R.scale)) / tile) - 1;
      var x1 = Math.ceil((offX + R.W / (2 * R.scale)) / tile) + 1;
      var y0 = Math.floor((offY - R.H / (2 * R.scale)) / tile) - 1;
      var y1 = Math.ceil((offY + R.H / (2 * R.scale)) / tile) + 1;
      for (var gy = y0; gy <= y1; gy++) {
        for (var gx = x0; gx <= x1; gx++) {
          var h = hash32(gx, gy, L + 1);
          if (h > 0.34) continue;
          var px = (gx * tile + hash32(gx, gy, L + 7) * tile - offX) * R.scale + R.W / 2;
          var py = (gy * tile + hash32(gx, gy, L + 13) * tile - offY) * R.scale + R.H / 2;
          var tw = 0.72 + 0.28 * Math.sin(t * (0.7 + h * 3) + gx * 1.7 + gy * 2.3);
          var a = layer.alpha * (0.4 + h * 2.2) * tw;
          var s = layer.size * (0.5 + hash32(gx, gy, L + 21) * 1.3);
          ctx.fillStyle = 'rgba(220, 236, 255,' + Math.min(0.9, a).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(px, py, s, 0, TAU);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  /* 중력권(궤도) 링 */
  function drawWells(ctx, w) {
    var i, p;
    for (i = 0; i < w.planets.length; i++) {
      p = w.planets[i];
      if (!p.alive) continue;
      var cx = sx(p.x), cy = sy(p.y);
      if (cx < -160 || cx > R.W + 160 || cy < -160 || cy > R.H + 160) continue;
      var isCur = (p === w.current);
      var aim = w.aim;
      var isAim = !!(aim && aim.planet === p);
      var col = pal(p.color).main;

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, p.captureR * R.scale, 0, TAU);
      if (isAim) {
        var pulse = 0.5 + 0.5 * Math.sin(w.time * 7);
        ctx.setLineDash([6, 7]);
        ctx.lineWidth = 2 + pulse * 0.8;
        ctx.strokeStyle = hexA(aim.perfect ? '#ffd166' : col, 0.62 + pulse * 0.3);
        ctx.shadowColor = aim.perfect ? 'rgba(255,209,102,.6)' : hexA(col, .5);
        ctx.shadowBlur = 12;
        ctx.stroke();
      } else if (isCur) {
        ctx.setLineDash([2, 6]);
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = hexA(col, 0.30);
        ctx.stroke();
      } else if (p.isGoal) {
        ctx.setLineDash([3, 5]);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = hexA('#ffd166', 0.55);
        ctx.stroke();
      } else {
        ctx.setLineDash([2, 8]);
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = hexA(col, 0.20);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawPlanets(ctx, w) {
    var i, p;
    /* 위에서부터(먼 행성) 그려 겹침이 자연스럽게 */
    for (i = w.planets.length - 1; i >= 0; i--) {
      p = w.planets[i];
      if (!p.alive) continue;
      var cx = sx(p.x), cy = sy(p.y);
      var rad = p.visR * R.scale;
      if (cx < -rad * 3 || cx > R.W + rad * 3 || cy < -rad * 3 || cy > R.H + rad * 3) continue;

      var c = pal(p.color);
      var isCur = (p === w.current);

      /* 글로우 */
      var glowR = rad * (isCur ? 2.9 : 2.2);
      var gg = ctx.createRadialGradient(cx, cy, rad * 0.6, cx, cy, glowR);
      gg.addColorStop(0, hexA(c.main, isCur ? 0.30 : 0.16));
      gg.addColorStop(0.55, hexA(c.main, 0.07));
      gg.addColorStop(1, hexA(c.main, 0));
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(cx, cy, glowR, 0, TAU);
      ctx.fill();

      /* 행성 본체 */
      var g = ctx.createRadialGradient(cx - rad * 0.34, cy - rad * 0.38, rad * 0.12, cx, cy, rad * 1.02);
      g.addColorStop(0, c.light);
      g.addColorStop(0.38, c.main);
      g.addColorStop(0.82, mix(c.main, c.dark, 0.55));
      g.addColorStop(1, c.dark);
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, TAU);
      ctx.fillStyle = g;
      ctx.fill();

      /* 터미네이터 그림자 */
      var sh = ctx.createRadialGradient(cx + rad * 0.5, cy + rad * 0.55, rad * 0.1, cx + rad * 0.4, cy + rad * 0.45, rad * 1.35);
      sh.addColorStop(0, 'rgba(4, 8, 20, .55)');
      sh.addColorStop(0.7, 'rgba(4, 8, 20, .12)');
      sh.addColorStop(1, 'rgba(4, 8, 20, 0)');
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, TAU);
      ctx.fillStyle = sh;
      ctx.fill();

      /* 테두리 */
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, TAU);
      ctx.strokeStyle = hexA(c.light, 0.35);
      ctx.lineWidth = 1;
      ctx.stroke();

      /* 회전 방향 표시 (역회전은 코랄 화살표) */
      if (p.kind === 'R') {
        var a0 = w.time * p.dir * 1.2;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.beginPath();
        ctx.arc(0, 0, rad * 1.32, a0, a0 + 1.5);
        ctx.strokeStyle = hexA('#ff7a90', 0.55);
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.stroke();
        var ex = Math.cos(a0 + 1.5) * rad * 1.32, ey = Math.sin(a0 + 1.5) * rad * 1.32;
        ctx.beginPath();
        ctx.moveTo(ex - 2.5, ey - 2.5);
        ctx.lineTo(ex + 3.5, ey + 0.5);
        ctx.lineTo(ex - 1.5, ey + 3.5);
        ctx.closePath();
        ctx.fillStyle = hexA('#ff7a90', 0.8);
        ctx.fill();
        ctx.restore();
      }

     /* 금 가는 행성: 균열 + 남은 시간 아크 */
      if (p.kind === 'F') {
        if (p.crack > 0.02) {
          ctx.save();
          ctx.strokeStyle = 'rgba(8, 10, 22,' + (0.35 + p.crack * 0.55).toFixed(2) + ')';
          ctx.lineWidth = Math.max(1, rad * 0.07);
          ctx.beginPath();
          for (var k = 0; k < 3; k++) {
            var ang = k * 2.1 + 0.7;
            ctx.moveTo(cx + Math.cos(ang) * rad * 0.95, cy + Math.sin(ang) * rad * 0.95);
            ctx.lineTo(cx + Math.cos(ang + 0.4) * rad * 0.45, cy + Math.sin(ang + 0.4) * rad * 0.45);
            ctx.lineTo(cx + Math.cos(ang + 0.1) * rad * 0.1, cy + Math.sin(ang + 0.1) * rad * 0.1);
          }
          ctx.stroke();
          ctx.restore();
        }
        if (isCur) {
          var frac = Math.max(0, 1 - w.orbitTime / (p.life + 0.35));
          ctx.beginPath();
          ctx.arc(cx, cy, rad * 1.5, -Math.PI / 2, -Math.PI / 2 + TAU * frac);
          ctx.strokeStyle = frac < 0.35 ? 'rgba(255,122,144,.9)' : 'rgba(255,209,102,.7)';
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
      }

      /* 움직이는 행성: 좌우 화살표 */
      if (p.kind === 'M') {
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.2;
        var off = rad * 1.9;
        ctx.beginPath();
        ctx.moveTo(cx - off - 5, cy); ctx.lineTo(cx - off, cy);
        ctx.moveTo(cx + off, cy); ctx.lineTo(cx + off + 5, cy);
        ctx.stroke();
        ctx.restore();
      }

      /* 목표 행성 */
      if (p.isGoal) {
        var rot = w.time * 0.8;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, rad * 1.85, rad * 0.7, 0, 0, TAU);
        ctx.strokeStyle = 'rgba(255,209,102,.55)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([10, 12]);
        ctx.stroke();
        ctx.restore();
        ctx.save();
        ctx.translate(cx, cy - rad * 2.3);
        ctx.fillStyle = '#ffd166';
        ctx.font = '900 ' + Math.max(9, rad * 0.52).toFixed(0) + 'px -apple-system, "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('GOAL', 0, 0);
        ctx.restore();
      }

      /* 현재 행성 강조 링 */
      if (isCur && p.alive) {
        var pul = 0.5 + 0.5 * Math.sin(w.time * 3.4);
        ctx.beginPath();
        ctx.arc(cx, cy, rad * (1.55 + pul * 0.06), 0, TAU);
        ctx.strokeStyle = hexA(c.main, 0.14 + pul * 0.12);
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
  }

  /* 발사 가이드 */
  function drawGuide(ctx, w) {
    if (!w.current) return;
    var d = w.launchDir();
    var hit = w.aim;
    var ox = w.core.x, oy = w.core.y;
    var col = hit ? (hit.perfect ? '#ffd166' : '#5fe0bd') : '#ff7a90';
    var len = hit ? hit.enter + 4.5 : 13;
    var ex = ox + d.x * len, ey = oy + d.y * len;
    var x1 = sx(ox), y1 = sy(oy), x2 = sx(ex), y2 = sy(ey);

    ctx.save();
    ctx.lineCap = 'round';

    /* 뒤쪽 소프트 라인 */
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = hexA(col, hit ? 0.14 : 0.08);
    ctx.lineWidth = 6;
    ctx.stroke();

    /* 점선 */
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.setLineDash([2, 7]);
    ctx.lineDashOffset = -(w.time * 26) % 9;
    ctx.strokeStyle = hexA(col, hit ? 0.9 : 0.65);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);

    /* 화살표 팁 */
    var ang = Math.atan2(y2 - y1, x2 - x1);
    ctx.save();
    ctx.translate(x2, y2);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-4, 4.5);
    ctx.lineTo(-4, -4.5);
    ctx.closePath();
    ctx.fillStyle = hexA(col, 0.95);
    ctx.shadowColor = hexA(col, 0.9);
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.restore();

    /* 포획 지점 표식 */
    if (hit) {
      var px = sx(hit.x), py = sy(hit.y);
      var pr = (hit.perfect ? 4.4 : 3.2);
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, TAU);
      ctx.strokeStyle = hexA(col, 0.9);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      if (hit.perfect) {
        ctx.beginPath();
        ctx.arc(px, py, pr + 3 + Math.sin(w.time * 9) * 1.2, 0, TAU);
        ctx.strokeStyle = 'rgba(255,209,102,.45)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawTrail(ctx, w) {
    if (G.trail.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 1; i < G.trail.length; i++) {
      var a = G.trail[i - 1], b = G.trail[i];
      var t = i / G.trail.length;
      ctx.beginPath();
      ctx.moveTo(sx(a.x), sy(a.y));
      ctx.lineTo(sx(b.x), sy(b.y));
      ctx.strokeStyle = hexA('#9ff3dc', 0.30 * t * (a.life / 0.34));
      ctx.lineWidth = Math.max(0.5, 3.4 * t);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCore(ctx, w) {
    var cx = sx(w.core.x), cy = sy(w.core.y);
    var r = Math.max(4.5, T.coreR * R.scale);
    var orbiting = w.phase === 'orbit';

    /* 궤도 이동 궤적 아크 (한 바퀴 기준) */
    if (orbiting && w.current) {
      var pcx = sx(w.current.x), pcy = sy(w.current.y);
      var rr = w.orbitR * R.scale;
      var back = Math.min(w.orbitAngle, TAU);
      ctx.save();
      ctx.beginPath();
      ctx.arc(pcx, pcy, rr, w.angle - w.current.dir * back, w.angle);
      ctx.strokeStyle = 'rgba(159, 243, 220, .2)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    /* 글로우 */
    var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 4.2);
    g.addColorStop(0, 'rgba(220, 255, 245, .55)');
    g.addColorStop(0.35, 'rgba(120, 240, 210, .18)');
    g.addColorStop(1, 'rgba(120, 240, 210, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 4.2, 0, TAU);
    ctx.fill();

    /* 방향 */
    var dirAng;
    if (orbiting) {
      var s = w.current ? w.current.dir : 1;
      dirAng = w.angle + Math.PI / 2 * s;
    } else {
      dirAng = Math.atan2(w.core.vy, w.core.vx);
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(dirAng);
    /* 꼬리 */
    ctx.beginPath();
    ctx.moveTo(-r * 2.6, 0);
    ctx.lineTo(-r * 0.6, -r * 0.85);
    ctx.lineTo(-r * 0.6, r * 0.85);
    ctx.closePath();
    ctx.fillStyle = 'rgba(120, 240, 210, .30)';
    ctx.fill();
    /* 본체 */
    ctx.beginPath();
    ctx.moveTo(r * 1.15, 0);
    ctx.lineTo(-r * 0.55, r * 0.82);
    ctx.lineTo(-r * 0.15, 0);
    ctx.lineTo(-r * 0.55, -r * 0.82);
    ctx.closePath();
    ctx.fillStyle = '#f2fffb';
    ctx.shadowColor = 'rgba(159,243,220,.95)';
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.restore();

    /* 중심 점 */
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.34, 0, TAU);
    ctx.fillStyle = 'rgba(95,224,189,.95)';
    ctx.fill();
  }

  function drawParticles(ctx) {
    for (var i = 0; i < G.particles.length; i++) {
      var p = G.particles[i];
      var a = Math.max(0, p.life / p.max);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      var s = p.size * R.scale * 0.42 * (0.4 + a * 0.8);
      ctx.beginPath();
      ctx.arc(sx(p.x), sy(p.y), Math.max(0.7, s), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawRings(ctx) {
    for (var i = 0; i < G.rings.length; i++) {
      var r = G.rings[i];
      var a = Math.max(0, r.life / 0.42);
      ctx.beginPath();
      ctx.arc(sx(r.x), sy(r.y), r.r * R.scale, 0, TAU);
      ctx.strokeStyle = hexA(r.color, a * 0.55);
      ctx.lineWidth = 1.6 * a + 0.4;
      ctx.stroke();
    }
  }

  function drawFloats(ctx) {
    for (var i = 0; i < G.floats.length; i++) {
      var f = G.floats[i];
      var a = Math.max(0, Math.min(1, f.life / f.max));
      var scale = 1 + (1 - a) * 0.18;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = '900 ' + (f.size * scale * (R.scale / 5.4)).toFixed(1) + 'px -apple-system, "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = f.color;
      ctx.shadowColor = 'rgba(0,0,0,.6)';
      ctx.shadowBlur = 8;
      ctx.fillText(f.text, sx(f.x), sy(f.y) - 14);
      ctx.restore();
    }
  }

  function drawVignette(ctx) {
    var g = ctx.createRadialGradient(R.W / 2, R.H * 0.5, R.W * 0.32, R.W / 2, R.H * 0.5, R.W * 0.95);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,.42)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, R.W, R.H);
  }

  /* ------------------------------------------------------------------ *
   * 색 헬퍼
   * ------------------------------------------------------------------ */
  function hexA(hex, a) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function mix(a, b, t) {
    var x = parseInt(a.replace('#', ''), 16);
    var y = parseInt(b.replace('#', ''), 16);
    var r = Math.round(((x >> 16) & 255) * (1 - t) + ((y >> 16) & 255) * t);
    var g = Math.round(((x >> 8) & 255) * (1 - t) + ((y >> 8) & 255) * t);
    var bl = Math.round((x & 255) * (1 - t) + (y & 255) * t);
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }

  /* ------------------------------------------------------------------ *
   * 부팅
   * ------------------------------------------------------------------ */
  function boot() {
    setSoundIcons();
    refreshHome();
    buildStageGrid();
    show('home');
    G.raf = requestAnimationFrame(frame);

    /* 첫 터치에 오디오 잠금 해제 (모바일 정책) */
    var unlock = function () {
      Sfx.resume();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  boot();

  /* ------------------------------------------------------------------ *
   * 테스트 훅 (verify_game.py / 브라우저 점검용)
   * ------------------------------------------------------------------ */
  window.ONETAP_TEST = {
    version: C.VERSION,
    screen: function () { return G.screen; },
    state: function () { return G.world ? G.world.snapshot() : null; },
    tap: tap,
    startEndless: function (seed) { startEndless(seed); return G.world.snapshot(); },
    startStage: function (n, seed) { startStage(n, seed); return G.world.snapshot(); },
    pause: openPause,
    home: goHome,
    layout: function () {
      return {
        W: R.W, H: R.H, scale: R.scale, viewW: R.viewW, viewH: R.viewH,
        dpr: R.dpr,
        docW: document.documentElement.scrollWidth,
        docH: document.documentElement.scrollHeight,
        winW: window.innerWidth,
        winH: window.innerHeight
      };
    },
    aim: function () { return G.world ? G.world.predict() : null; },
    screenPos: function () {
      if (!G.world) return null;
      var w = G.world;
      return {
        anchor: { x: R.W / 2, y: R.H * T.anchorY },
        core: { x: sx(w.core.x), y: sy(w.core.y) },
        cam: { x: w.cam.x, y: w.cam.y },
        planets: w.planets.map(function (p) { return { i: p.index, x: sx(p.x), y: sy(p.y), r: p.visR * R.scale }; }),
        aim: w.aim ? { x: sx(w.aim.x), y: sy(w.aim.y), index: w.aim.index } : null
      };
    },
    setOverlay: function (v) { G.overlay = !!v; }
  };
})();
