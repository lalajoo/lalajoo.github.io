/* 물감 붓기 퍼즐 — 화면 · 캔버스 렌더 · 입력 · 사운드 · 저장 */
(function () {
  'use strict';

  var C = window.WaterCore;
  var LEVELS = window.WATER_LEVELS || [];
  var CAP = C.CAP;
  var SAVE_KEY = 'watersort.v1';
  var COIN_PER_EXTRA = 30;

  window.__wsErrors = [];
  window.addEventListener('error', function (e) { window.__wsErrors.push(String(e.message)); });

  /* ------------------------------------------------------------ 저장 */
  function loadSave() {
    var base = { stars: {}, unlocked: 1, coins: 60, sound: true, best: 0, level: 1, plays: 0 };
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return base;
      var got = JSON.parse(raw);
      for (var k in base) if (got[k] === undefined) got[k] = base[k];
      return got;
    } catch (e) { return base; }
  }
  var save = loadSave();
  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
  }
  function totalStars() {
    var n = 0;
    for (var k in save.stars) n += save.stars[k] || 0;
    return n;
  }

  /* ------------------------------------------------------------ DOM */
  function $(s) { return document.querySelector(s); }
  var el = {
    screens: {
      home: $('#screen-home'),
      stages: $('#screen-stages'),
      game: $('#screen-game')
    },
    homeStatus: $('#home-status'),
    btnPlay: $('#btn-play'),
    stageGrid: $('#stage-grid'),
    stagesProgress: $('#stages-progress'),
    stagesCoins: $('#stages-coins'),
    gameTitle: $('#game-title'),
    gameSub: $('#game-sub'),
    gameCoins: $('#game-coins'),
    boardWrap: $('#board-wrap'),
    board: $('#board'),
    toast: $('#board-toast'),
    addLabel: $('#add-label'),
    dock: {
      undo: $('#btn-undo'), hint: $('#btn-hint'), add: $('#btn-add'), reset: $('#btn-reset')
    },
    overlayClear: $('#overlay-clear'),
    clearEyebrow: $('#clear-eyebrow'),
    clearStars: $('#clear-stars'),
    clearTitle: $('#clear-title'),
    clearSub: $('#clear-sub'),
    clearCoins: $('#clear-coins'),
    btnNext: $('#btn-next'),
    btnRetry: $('#btn-retry'),
    btnClearStages: $('#btn-clear-stages'),
    overlayHelp: $('#overlay-help'),
    homeArt: $('#home-art')
  };
  var ctx = el.board.getContext('2d');
  var homeCtx = el.homeArt ? el.homeArt.getContext('2d') : null;

  /* ------------------------------------------------------------ 게임 상태 */
  var G = {
    screen: 'home',
    mode: 'stage',
    level: null,
    tubes: [],
    origin: [],
    moves: 0,
    extra: 0,
    freeUsed: false,
    history: [],
    selected: -1,
    hint: null,
    anim: null,
    wob: {},
    cork: {},
    sparks: [],
    cleared: false,
    earned: 0,
    seed: 0,
    levelNo: 1,
    slots: [],
    drag: null,
    clearAction: null
  };
  window.__wsState = G;

  /* ------------------------------------------------------------ 사운드 */
  var Sfx = (function () {
    var actx = null, master = null;
    function ensure() {
      if (actx) return actx;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        actx = new AC();
        master = actx.createGain();
        master.gain.value = 0.5;
        master.connect(actx.destination);
      } catch (e) { actx = null; }
      return actx;
    }
    function on() { return save.sound !== false; }
    function blip(freq, dur, type, gain, slideTo, delay) {
      if (!on() || !ensure()) return;
      if (actx.state === 'suspended') actx.resume();
      var t0 = actx.currentTime + (delay || 0);
      var o = actx.createOscillator();
      var g = actx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain || 0.18, t0 + Math.min(0.02, dur * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.03);
    }
    function noise(dur, from, to, gain, delay) {
      if (!on() || !ensure()) return;
      if (actx.state === 'suspended') actx.resume();
      var t0 = actx.currentTime + (delay || 0);
      var len = Math.max(1, Math.floor(actx.sampleRate * dur));
      var buf = actx.createBuffer(1, len, actx.sampleRate);
      var data = buf.getChannelData(0);
      for (var k = 0; k < len; k++) {
        var env = Math.pow(1 - k / len, 1.6);
        data[k] = (Math.random() * 2 - 1) * env;
      }
      var src = actx.createBufferSource();
      src.buffer = buf;
      var bp = actx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.1;
      bp.frequency.setValueAtTime(from, t0);
      bp.frequency.exponentialRampToValueAtTime(Math.max(80, to), t0 + dur);
      var g = actx.createGain();
      g.gain.value = gain || 0.16;
      src.connect(bp); bp.connect(g); g.connect(master);
      src.start(t0);
    }
    return {
      unlock: function () { if (ensure() && actx.state === 'suspended') actx.resume(); },
      tap: function () { blip(660, 0.06, 'sine', 0.10, 880); },
      pick: function () { blip(520, 0.09, 'triangle', 0.12, 720); },
      nope: function () { blip(190, 0.12, 'sine', 0.09, 130); },
      undo: function () { blip(520, 0.1, 'sine', 0.10, 300); },
      pour: function (amount) {
        noise(0.34, 1500, 380, 0.13);
        for (var k = 0; k < 2 + amount; k++) {
          blip(560 + Math.random() * 520, 0.1, 'sine', 0.055,
               320 + Math.random() * 240, 0.05 + Math.random() * 0.32);
        }
      },
      cork: function () {
        blip(300, 0.09, 'triangle', 0.16, 170);
        blip(880, 0.14, 'sine', 0.10, 1240, 0.03);
      },
      chime: function () { [880, 1174, 1568].forEach(function (f, k) { blip(f, 0.22, 'sine', 0.07, f, k * 0.07); }); },
      clear: function () {
        [523, 659, 784, 1046, 1318].forEach(function (f, k) { blip(f, 0.32, 'triangle', 0.10, f, k * 0.09); });
        noise(0.5, 3200, 900, 0.05, 0.02);
      },
      coin: function () { blip(1180, 0.09, 'sine', 0.09, 1580); blip(1580, 0.1, 'sine', 0.06, 1900, 0.06); }
    };
  })();

  /* ------------------------------------------------------------ 화면 전환 */
  function showScreen(name) {
    G.screen = name;
    for (var k in el.screens) el.screens[k].classList.toggle('is-on', k === name);
    if (name === 'home') refreshHome();
    if (name === 'stages') buildStageGrid();
    if (name === 'game') { resize(); }
  }

  function toast(msg) {
    if (!msg) return;
    el.toast.textContent = msg;
    el.toast.classList.add('is-on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.toast.classList.remove('is-on'); }, 1700);
  }

  function refreshHome() {
    var done = 0;
    for (var k in save.stars) if (save.stars[k] > 0) done++;
    el.homeStatus.textContent = '스테이지 ' + Math.min(save.unlocked, LEVELS.length) + ' / ' + LEVELS.length +
      ' · 별 ' + totalStars() + '개 · 코인 ' + save.coins;
    el.btnPlay.textContent = done ? '이어서 하기' : '시작하기';
    document.querySelectorAll('[data-sound-icon]').forEach(function (b) {
      b.textContent = save.sound === false ? '🔕' : '🔔';
    });
    var mh = $('#btn-mute-home'), mb = $('#btn-mute');
    if (mh) mh.textContent = save.sound === false ? '🔕' : '🔔';
    if (mb) mb.textContent = save.sound === false ? '🔕' : '🔔';
  }

  /* ------------------------------------------------------------ 스테이지 목록 */
  function buildStageGrid() {
    var done = 0;
    for (var k in save.stars) if (save.stars[k] > 0) done++;
    el.stagesProgress.textContent = done + ' / ' + LEVELS.length;
    el.stagesCoins.textContent = save.coins;
    var html = '';
    for (var i = 0; i < LEVELS.length; i++) {
      var lv = LEVELS[i];
      var unlocked = lv.id <= save.unlocked;
      var stars = save.stars[lv.id] || 0;
      var cls = 'stage-card' + (unlocked ? '' : ' is-locked') + (stars ? ' is-done' : '') +
        (lv.id === save.unlocked && !stars ? ' is-current' : '');
      html += '<button class="' + cls + '" data-id="' + lv.id + '"' + (unlocked ? '' : ' disabled') + '>' +
        '<span class="num">' + lv.id + '</span>' +
        '<span class="nm">' + lv.name + '</span>' +
        '<span class="stars">' + [0, 1, 2].map(function (s) {
          return '<i class="' + (stars > s ? 'on' : '') + '">★</i>';
        }).join('') + '</span>' +
        '</button>';
    }
    el.stageGrid.innerHTML = html;
  }

  el.stageGrid.addEventListener('click', function (e) {
    var card = e.target.closest ? e.target.closest('.stage-card') : null;
    if (!card || card.disabled) return;
    Sfx.unlock(); Sfx.tap();
    startStage(parseInt(card.getAttribute('data-id'), 10));
  });

  /* ------------------------------------------------------------ 스테이지 시작 */
  function loadStageData(id) {
    for (var k = 0; k < LEVELS.length; k++) if (LEVELS[k].id === id) return LEVELS[k];
    return LEVELS[0];
  }

  function startStage(id) {
    var lv = loadStageData(id);
    G.mode = 'stage';
    G.levelNo = lv.id;
    G.level = lv;
    G.tubes = C.cloneTubes(lv.tubes);
    G.origin = C.cloneTubes(lv.tubes);
    G.par = lv.par;
    G.moves = 0; G.extra = 0; G.freeUsed = false;
    G.history = []; G.selected = -1; G.hint = null; G.anim = null;
    G.wob = {}; G.cork = {}; G.sparks = []; G.cleared = false; G.earned = 0;
    el.gameTitle.textContent = lv.name;
    el.overlayClear.hidden = true;
    showScreen('game');
    updateHud();
    refreshDock();
  }

  function startEndless(level, seed) {
    var lvNo = level || 1;
    var s = (seed === undefined || seed === null) ? ((Date.now() ^ (Math.random() * 0xFFFFFF)) >>> 0) : (seed >>> 0);
    var built = C.generateEndless(s, lvNo);
    G.mode = 'endless';
    G.levelNo = lvNo;
    G.seed = s;
    G.level = { id: 0, name: '무한 퍼즐 ' + lvNo, tubes: built.tubes, par: built.par, colors: built.colors };
    G.tubes = C.cloneTubes(built.tubes);
    G.origin = C.cloneTubes(built.tubes);
    G.par = built.par;
    G.moves = 0; G.extra = 0; G.freeUsed = false;
    G.history = []; G.selected = -1; G.hint = null; G.anim = null;
    G.wob = {}; G.cork = {}; G.sparks = []; G.cleared = false; G.earned = 0;
    G.endlessScore = G.endlessScore || 0;
    el.gameTitle.textContent = '무한 퍼즐 ' + lvNo;
    el.overlayClear.hidden = true;
    showScreen('game');
    updateHud();
    refreshDock();
  }

  function updateHud() {
    if (G.mode === 'stage') {
      el.gameSub.textContent = '스테이지 ' + G.levelNo + ' · ' + G.moves + '수';
    } else {
      el.gameSub.textContent = '무한 ' + G.levelNo + ' · ' + G.moves + '수 · 점수 ' + (G.endlessScore || 0);
    }
    el.gameCoins.textContent = save.coins;
  }

  function refreshDock() {
    el.dock.undo.classList.toggle('is-off', !G.history.length || !!G.anim);
    el.dock.add.classList.toggle('is-off', G.tubes.length >= 13);
    var free = !G.freeUsed;
    el.dock.add.classList.toggle('is-free', free);
    el.addLabel.textContent = free ? '병 추가 (무료)' : '병 추가 ●' + COIN_PER_EXTRA;
  }

  /* ------------------------------------------------------------ 붓기 */
  function tapTube(i) {
    if (G.anim || G.cleared) return;
    Sfx.unlock();
    if (i < 0 || i >= G.tubes.length) return;
    if (G.selected < 0) {
      if (G.tubes[i].length && !C.isComplete(G.tubes[i])) {
        G.selected = i;
        Sfx.pick();
      } else {
        Sfx.nope();
      }
      return;
    }
    if (G.selected === i) { G.selected = -1; Sfx.tap(); return; }
    var info = C.pourInfo(G.tubes, G.selected, i);
    if (!info) {
      Sfx.nope();
      if (G.tubes[i].length && !C.isComplete(G.tubes[i])) G.selected = i;
      else G.selected = -1;
      return;
    }
    startPour(G.selected, i, info);
  }

  var POUR_MS = 470;

  function startPour(from, to, info) {
    var f = G.slots[from], t = G.slots[to];
    G.history.push({
      tubes: C.cloneTubes(G.tubes), moves: G.moves, extra: G.extra, freeUsed: G.freeUsed
    });
    G.moves++;
    G.hint = null;
    G.anim = {
      from: from, to: to, amount: info.amount, color: info.color,
      preFrom: G.tubes[from].slice(), preTo: G.tubes[to].slice(),
      t0: performance.now(), dur: POUR_MS,
      dir: (t && f && t.cx >= f.cx) ? 1 : -1,
      committed: false
    };
    G.selected = -1;
    Sfx.pour(info.amount);
    updateHud();
    refreshDock();
  }

  function commitPour() {
    var a = G.anim;
    if (!a || a.committed) return;
    a.committed = true;
    var nxt = C.applyMove(G.tubes, a.from, a.to);
    G.anim = null;
    if (!nxt) return;
    G.tubes = nxt;
    G.wob[a.to] = { t0: performance.now(), amp: 1 };

    var newly = [];
    for (var i = 0; i < G.tubes.length; i++) {
      if (C.isComplete(G.tubes[i]) && !G.cork[i]) {
        G.cork[i] = { t0: performance.now() };
        newly.push(i);
      }
    }
    if (newly.length) {
      Sfx.cork();
      setTimeout(function () { Sfx.chime(); }, 130);
      newly.forEach(function (idx) { spawnSparks(idx); });
    }
    refreshDock();
    if (C.isSolved(G.tubes)) {
      G.cleared = true;
      setTimeout(finishClear, 560);
    }
  }

  function spawnSparks(idx) {
    var s = G.slots[idx];
    if (!s) return;
    for (var k = 0; k < 14; k++) {
      var ang = Math.random() * Math.PI * 2;
      G.sparks.push({
        x: s.cx + Math.cos(ang) * s.w * 0.4,
        y: s.top + Math.sin(ang) * s.w * 0.25,
        vx: Math.cos(ang) * (18 + Math.random() * 40),
        vy: Math.sin(ang) * (18 + Math.random() * 40) - 30,
        life: 0.7 + Math.random() * 0.4,
        t0: performance.now(),
        r: 1.6 + Math.random() * 2.4
      });
    }
  }

  /* ------------------------------------------------------------ 도구 */
  function undo() {
    if (G.anim || !G.history.length) { Sfx.nope(); return; }
    var h = G.history.pop();
    G.tubes = h.tubes;
    G.moves = h.moves;
    G.extra = h.extra;
    G.freeUsed = h.freeUsed;
    G.selected = -1;
    G.hint = null;
    G.cork = {};
    for (var i = 0; i < G.tubes.length; i++) {
      if (C.isComplete(G.tubes[i])) G.cork[i] = { t0: performance.now() - 900 };
    }
    Sfx.undo();
    updateHud();
    refreshDock();
  }

  function doHint() {
    if (G.anim || G.cleared) return;
    var mv = C.hint(G.tubes);
    if (!mv) { toast('지금은 풀 수 있는 수가 없어요 · 병을 추가해 보세요'); Sfx.nope(); return; }
    G.hint = { from: mv[0], to: mv[1], t0: performance.now() };
    G.selected = -1;
    Sfx.pick();
    el.dock.hint.classList.add('is-pulse');
    setTimeout(function () { el.dock.hint.classList.remove('is-pulse'); }, 900);
  }

  function addTube() {
    if (G.anim || G.cleared) return;
    if (G.tubes.length >= 13) { toast('병은 이만큼이면 충분해요'); return; }
    var free = !G.freeUsed;
    if (!free && save.coins < COIN_PER_EXTRA) { toast('코인이 부족해요 (' + COIN_PER_EXTRA + ' 필요)'); Sfx.nope(); return; }
    G.history.push({ tubes: C.cloneTubes(G.tubes), moves: G.moves, extra: G.extra, freeUsed: G.freeUsed });
    if (!free) { save.coins -= COIN_PER_EXTRA; persist(); }
    G.freeUsed = true;
    G.tubes.push([]);
    G.extra++;
    Sfx.coin();
    toast(free ? '빈 병을 하나 더 꺼냈어요' : '코인 ' + COIN_PER_EXTRA + '개로 병을 추가했어요');
    updateHud();
    refreshDock();
  }

  function restartStage() {
    if (G.anim) return;
    G.tubes = C.cloneTubes(G.origin);
    G.moves = 0;
    G.extra = 0;
    G.history = [];
    G.selected = -1;
    G.hint = null;
    G.cork = {};
    G.sparks = [];
    G.wob = {};
    G.cleared = false;
    G.earned = 0;
    Sfx.tap();
    updateHud();
    refreshDock();
  }

  function starsFor(moves, par) {
    if (moves <= par + 2) return 3;
    if (moves <= par + 8) return 2;
    return 1;
  }

  function finishClear() {
    var stars = starsFor(G.moves, G.par || G.moves);
    var reward, title, sub, eyebrow;
    if (G.mode === 'stage') {
      reward = 30 + stars * 10;
      save.stars[G.levelNo] = Math.max(save.stars[G.levelNo] || 0, stars);
      if (G.levelNo >= save.unlocked && G.levelNo < LEVELS.length) save.unlocked = G.levelNo + 1;
      save.coins += reward;
      save.plays = (save.plays || 0) + 1;
      persist();
      eyebrow = 'STAGE ' + G.levelNo + ' CLEAR';
      title = G.level.name + ' 완성!';
      sub = G.moves + '수 만에 물감을 모두 정리했어요';
      el.btnNext.textContent = (G.levelNo >= LEVELS.length) ? '스테이지 목록' : '다음 스테이지';
      G.clearAction = function () {
        if (G.levelNo >= LEVELS.length) { hideClear(); showScreen('stages'); }
        else { hideClear(); startStage(G.levelNo + 1); }
      };
    } else {
      var starsBonus = stars * 40;
      var gain = 120 + G.levelNo * 20 + starsBonus;
      G.endlessScore = (G.endlessScore || 0) + gain;
      reward = 15 + stars * 5;
      save.coins += reward;
      if (G.endlessScore > (save.best || 0)) save.best = G.endlessScore;
      persist();
      eyebrow = 'ENDLESS ' + G.levelNo + ' CLEAR';
      title = '무한 퍼즐 ' + G.levelNo + ' 클리어';
      sub = '이번 판 +' + gain + '점 · 누적 ' + G.endlessScore + '점';
      el.btnNext.textContent = '다음 퍼즐';
      G.clearAction = function () { hideClear(); startEndless(G.levelNo + 1); };
    }
    el.clearEyebrow.textContent = eyebrow;
    el.clearTitle.textContent = title;
    el.clearSub.textContent = sub;
    el.clearCoins.textContent = '+' + reward;
    var starEls = el.clearStars.querySelectorAll('i');
    for (var k = 0; k < starEls.length; k++) starEls[k].classList.remove('on');
    el.overlayClear.hidden = false;
    for (var s = 0; s < stars; s++) {
      (function (idx) {
        setTimeout(function () { if (starEls[idx]) starEls[idx].classList.add('on'); }, 220 + idx * 210);
      })(s);
    }
    Sfx.clear();
    updateHud();
  }

  function hideClear() { el.overlayClear.hidden = true; }

  /* ------------------------------------------------------------ 레이아웃 */
  var VIEW = { W: 0, H: 0, dpr: 1 };

  function resize() {
    var r = el.boardWrap.getBoundingClientRect();
    var dpr = Math.min(3, window.devicePixelRatio || 1);
    VIEW.W = Math.max(1, r.width);
    VIEW.H = Math.max(1, r.height);
    VIEW.dpr = dpr;
    el.board.width = Math.round(VIEW.W * dpr);
    el.board.height = Math.round(VIEW.H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layoutSlots();
    resizeHomeArt();
  }

  function resizeHomeArt() {
    if (!el.homeArt || !homeCtx) return;
    var r = el.homeArt.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    var dpr = Math.min(3, window.devicePixelRatio || 1);
    el.homeArt.width = Math.round(r.width * dpr);
    el.homeArt.height = Math.round(r.height * dpr);
    homeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawHomeArt(r.width, r.height);
  }

  function layoutSlots() {
    var n = G.tubes.length || 1;
    var W = VIEW.W, H = VIEW.H;
    var rows = n <= 6 ? 1 : 2;
    var counts = rows === 1 ? [n] : [Math.ceil(n / 2), Math.floor(n / 2)];
    var maxCols = Math.max.apply(null, counts);
    var gapX = Math.max(6, W * 0.024);
    var tw = (W - gapX * (maxCols + 1)) / maxCols;
    tw = Math.min(tw, 86);
    var th = tw * 2.86;
    var gapY = Math.max(12, H * 0.045);
    var availH = (H - gapY * (rows + 1)) / rows;
    if (th > availH) { th = availH; tw = th / 2.86; }
    var totalH = rows * th + gapY * (rows - 1);
    var y0 = Math.max(gapY * 0.6, (H - totalH) * 0.5);
    var rowTops = [];
    if (rows === 1) {
      rowTops = [H * 0.5 - th / 2];
    } else {
      rowTops = [H * 0.30 - th / 2, H * 0.70 - th / 2];
      if (rowTops[0] < gapY * 0.5) rowTops[0] = gapY * 0.5;
      if (rowTops[0] + th + gapY * 0.7 > rowTops[1]) {
        rowTops = [y0, y0 + th + gapY];        /* 공간이 좁으면 촘촘히 */
      }
      if (rowTops[1] + th > H - gapY * 0.4) rowTops[1] = H - gapY * 0.4 - th;
    }
    var slots = [];
    for (var r = 0; r < rows; r++) {
      var cols = counts[r];
      var totalW = cols * tw + (cols - 1) * gapX;
      var startX = (W - totalW) / 2 + tw / 2;
      var top = rowTops[r];
      for (var c = 0; c < cols; c++) {
        slots.push({ cx: startX + c * (tw + gapX), top: top, w: tw, h: th });
      }
    }
    G.slots = slots;
  }

  function slotOf(i) { return G.slots[i] || { cx: VIEW.W / 2, top: 0, w: 40, h: 120 }; }

  /* ------------------------------------------------------------ 그리기 도우미 */
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

  function roundRect(c, x, y, w, h, rt, rb) {
    var rtl = Math.min(rt, w / 2), rbl = Math.min(rb, w / 2);
    c.beginPath();
    c.moveTo(x + rtl, y);
    c.lineTo(x + w - rtl, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rtl);
    c.lineTo(x + w, y + h - rbl);
    c.quadraticCurveTo(x + w, y + h, x + w - rbl, y + h);
    c.lineTo(x + rbl, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rbl);
    c.lineTo(x, y + rtl);
    c.quadraticCurveTo(x, y, x + rtl, y);
    c.closePath();
  }

  function colorOf(idx) { return C.COLORS[idx % C.COLORS.length]; }

  /* 시험관 한 병: 유리 + 액체 + 코르크 */
  function drawTube(c, tube, cx, top, w, h, opts) {
    opts = opts || {};
    var lift = opts.lift || 0;
    var t = top + lift;
    var wall = Math.max(1.1, w * 0.035);
    var innerTop = t + h * 0.075;
    var innerBottom = t + h - h * 0.05;
    var innerH = innerBottom - innerTop;
    var unit = innerH / CAP;
    var x0 = cx - w / 2, x1 = cx + w / 2;
    var ix0 = x0 + wall, ix1 = x1 - wall;
    var rBottom = w * 0.4, rTop = w * 0.14;

    c.save();
    if (opts.rotate) {
      c.translate(cx, t + h / 2);
      c.rotate(opts.rotate);
      c.translate(-cx, -(t + h / 2));
    }

    /* 바닥 그림자 */
    if (!opts.noShadow) {
      c.save();
      c.globalAlpha = 0.16;
      c.fillStyle = '#3C6A60';
      c.beginPath();
      c.ellipse(cx, t + h + Math.max(2, h * 0.02), w * 0.42, Math.max(2.5, w * 0.075), 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    /* 유리 뒷면 */
    c.save();
    roundRect(c, x0, t, w, h, rTop, rBottom);
    var gGlass = c.createLinearGradient(x0, t, x1, t + h);
    gGlass.addColorStop(0, 'rgba(255,255,255,.92)');
    gGlass.addColorStop(0.45, 'rgba(238,252,248,.66)');
    gGlass.addColorStop(1, 'rgba(214,240,233,.72)');
    c.fillStyle = gGlass;
    c.fill();
    c.restore();

    /* 액체 */
    var wob = opts.wob || null;
    var waveAmp = 0;
    var phase = 0;
    if (wob) {
      var age = (performance.now() - wob.t0) / 1000;
      var decay = Math.max(0, 1 - age / 1.15);
      waveAmp = unit * 0.16 * (wob.amp || 1) * decay;
      phase = age * 7.4;
    }
    if (tube.length || (opts.extra || 0) > 0.001) {
      c.save();
      roundRect(c, ix0, innerTop - unit * 0.25, ix1 - ix0, innerBottom - innerTop + unit * 0.25, rTop * 0.6, rBottom - wall);
      c.clip();
      var bottom = innerBottom;
      for (var k = 0; k < tube.length; k++) {
        var col = colorOf(tube[k]);
        var yTop = bottom - (k + 1) * unit;
        var yBot = bottom - k * unit;
        var isTop = (k === tube.length - 1);
        var grad = c.createLinearGradient(ix0, yTop, ix1, yBot);
        grad.addColorStop(0, col.top);
        grad.addColorStop(0.35, col.main);
        grad.addColorStop(1, col.deep);
        c.fillStyle = grad;
        if (isTop && waveAmp > 0.05) {
          c.beginPath();
          c.moveTo(ix0, yBot + 1);
          c.lineTo(ix0, yTop);
          var steps = 12;
          for (var s = 1; s <= steps; s++) {
            var tt = s / steps;
            var xx = ix0 + (ix1 - ix0) * tt;
            var yy = yTop + Math.sin(tt * Math.PI * 2 + phase) * waveAmp * Math.sin(tt * Math.PI);
            c.lineTo(xx, yy);
          }
          c.lineTo(ix1, yBot + 1);
          c.closePath();
          c.fill();
        } else {
          c.fillRect(ix0 - 0.5, yTop, (ix1 - ix0) + 1, unit + 0.7);
        }
      }
      /* 차오르는 중인 칸(소수) */
      var extra = opts.extra || 0;
      if (extra > 0.001) {
        var eCol = colorOf(opts.extraColor || 0);
        var eBot = bottom - tube.length * unit;
        var eTop = eBot - Math.min(1, extra) * unit;
        var eg = c.createLinearGradient(ix0, eTop, ix1, eBot);
        eg.addColorStop(0, eCol.top);
        eg.addColorStop(0.4, eCol.main);
        eg.addColorStop(1, eCol.deep);
        c.fillStyle = eg;
        if (waveAmp > 0.05) {
          c.beginPath();
          c.moveTo(ix0, eBot + 1);
          c.lineTo(ix0, eTop + Math.sin(phase) * waveAmp);
          var st2 = 12;
          for (var s2 = 1; s2 <= st2; s2++) {
            var u2 = s2 / st2;
            c.lineTo(ix0 + (ix1 - ix0) * u2,
              eTop + Math.sin(u2 * Math.PI * 2 + phase) * waveAmp * Math.sin(u2 * Math.PI));
          }
          c.lineTo(ix1, eBot + 1);
          c.closePath();
          c.fill();
        } else {
          c.fillRect(ix0 - 0.5, eTop, (ix1 - ix0) + 1, eBot - eTop + 0.6);
        }
      }
      /* 액체 위 광택 */
      var gl = c.createLinearGradient(ix0, 0, ix1, 0);
      gl.addColorStop(0, 'rgba(255,255,255,.34)');
      gl.addColorStop(0.18, 'rgba(255,255,255,.10)');
      gl.addColorStop(0.62, 'rgba(0,0,0,.03)');
      gl.addColorStop(1, 'rgba(0,0,0,.14)');
      c.fillStyle = gl;
      c.fillRect(ix0 - 1, innerTop - unit * 0.4, (ix1 - ix0) + 2, innerBottom - innerTop + unit * 0.5);
      c.restore();
    }

    /* 유리 하이라이트 */
    c.save();
    c.globalAlpha = 0.55;
    c.fillStyle = '#ffffff';
    roundRect(c, ix0 + w * 0.1, t + h * 0.1, w * 0.1, h * 0.58, w * 0.05, w * 0.05);
    c.fill();
    c.globalAlpha = 0.28;
    roundRect(c, ix1 - w * 0.2, t + h * 0.14, w * 0.055, h * 0.34, w * 0.03, w * 0.03);
    c.fill();
    c.restore();

    /* 테두리 · 입구 */
    c.save();
    roundRect(c, x0, t, w, h, rTop, rBottom);
    c.strokeStyle = opts.selected ? 'rgba(47,180,145,.85)' : 'rgba(86,132,122,.30)';
    c.lineWidth = opts.selected ? 2.4 : 1.5;
    c.stroke();
    c.beginPath();
    c.ellipse(cx, t + h * 0.055, w * 0.46, w * 0.1, 0, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(86,132,122,.26)';
    c.lineWidth = 1.2;
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,.5)';
    c.fill();
    c.restore();

    /* 코르크 */
    if (opts.cork) {
      var cp = opts.corkP === undefined ? 1 : opts.corkP;
      var drop = (1 - cp) * -h * 0.35;
      var cw = w * 0.66, ch = w * 0.24;
      var cxx = cx, cyy = t - ch * 0.72 + drop;
      c.save();
      c.globalAlpha = clamp(cp * 1.6, 0, 1);
      var gc = c.createLinearGradient(cxx - cw / 2, cyy, cxx + cw / 2, cyy + ch);
      gc.addColorStop(0, '#F0C79B');
      gc.addColorStop(0.5, '#D6A173');
      gc.addColorStop(1, '#B8804F');
      c.fillStyle = gc;
      roundRect(c, cxx - cw / 2, cyy, cw, ch, cw * 0.22, cw * 0.22);
      c.fill();
      c.fillStyle = 'rgba(120,74,38,.25)';
      c.fillRect(cxx - cw / 2, cyy + ch * 0.62, cw, ch * 0.16);
      c.fillStyle = 'rgba(255,255,255,.35)';
      c.fillRect(cxx - cw / 2 + cw * 0.1, cyy + ch * 0.16, cw * 0.12, ch * 0.4);
      c.restore();
    }

    c.restore();
  }

  /* ------------------------------------------------------------ 게임 렌더 */
  function drawGame() {
    var W = VIEW.W, H = VIEW.H;
    ctx.clearRect(0, 0, W, H);
    layoutSlots();

    var now = performance.now();
    var anim = G.anim;
    var hintOn = G.hint && (now - G.hint.t0 < 3600);

    for (var i = 0; i < G.tubes.length; i++) {
      var s = G.slots[i];
      if (!s) continue;
      var isFrom = anim && anim.from === i;
      var isTo = anim && anim.to === i;
      if (isFrom) continue;                       /* 따로 그린다 */

      var tube = G.tubes[i];
      if (isTo) tube = anim.preTo.concat(new Array(0));
      var opts = { selected: G.selected === i, wob: G.wob[i], noShadow: !!isTo };

      /* 힌트 표시 */
      if (hintOn && (G.hint.from === i || G.hint.to === i)) {
        var pulse = 0.5 + 0.5 * Math.sin((now - G.hint.t0) / 180);
        ctx.save();
        ctx.globalAlpha = 0.5 + 0.4 * pulse;
        ctx.strokeStyle = G.hint.from === i ? 'rgba(244,183,63,.95)' : 'rgba(47,180,145,.95)';
        ctx.lineWidth = 2.6;
        roundRect(ctx, s.cx - s.w / 2 - 4, s.top - 8, s.w + 8, s.h + 14, s.w * 0.5, s.w * 0.52);
        ctx.stroke();
        ctx.restore();
      }

      var lift = 0;
      if (opts.selected) lift = -Math.max(8, s.h * 0.05);
      var shake = 0;
      if (G.shake && G.shake[i] && now - G.shake[i].t0 < 320) {
        var sp = 1 - (now - G.shake[i].t0) / 320;
        shake = Math.sin((now - G.shake[i].t0) / 26) * 4 * sp;
      }

      if (isTo && anim) {
        /* 목표 병: 붓는 양만큼 차오르는 모습 */
        var p = clamp((now - anim.t0) / anim.dur, 0, 1);
        var pourP = clamp((p - 0.3) / 0.45, 0, 1);
        var extraAmt = anim.amount * pourP;
        var shown = tube;
        drawTube(ctx, shown, s.cx + shake, s.top, s.w, s.h,
          { wob: G.wob[i], noShadow: false, extra: extraAmt, extraColor: anim.color });
        /* 표면 물보라 */
        if (pourP > 0 && pourP < 1) {
          var surfY = s.top + s.h * 0.075 + (s.h * 0.875) - shown.length * ((s.h * 0.875) / CAP);
          ctx.save();
          ctx.globalAlpha = 0.75;
          ctx.fillStyle = colorOf(anim.color).top;
          for (var d = 0; d < 3; d++) {
            var rr = 1.5 + Math.random() * 2.2;
            ctx.beginPath();
            ctx.arc(s.cx + (Math.random() - 0.5) * s.w * 0.7, surfY - Math.random() * 4, rr, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      } else {
        drawTube(ctx, tube, s.cx + shake, s.top, s.w, s.h, opts);
      }

      /* 코르크 */
      if (G.cork[i] && !(anim && anim.to === i)) {
        var cp2 = clamp((now - G.cork[i].t0) / 340, 0, 1);
        drawCork(ctx, s, cp2);
      }
    }

    /* 따로 부어지는 병 + 물줄기 */
    if (anim) {
      var p2 = clamp((now - anim.t0) / anim.dur, 0, 1);
      var inP = clamp(p2 / 0.32, 0, 1);
      var outP = clamp((p2 - 0.82) / 0.18, 0, 1);
      var move = easeInOut(inP) * (1 - easeInOut(outP));
      var f = G.slots[anim.from], t2 = G.slots[anim.to];
      if (f && t2) {
        var sc = lerp(1, 0.84, move);              /* 들고 있을 때 살짝 작게 */
        var ww = f.w * sc, hh = f.h * sc;
        var angFull = anim.dir * 0.66;
        var mouthX = t2.cx + anim.dir * (t2.w * 0.10);
        var mouthY = t2.top - t2.h * 0.10;
        var cxP = mouthX - Math.sin(angFull) * (hh / 2);
        var topP = mouthY + Math.cos(angFull) * (hh / 2) - hh / 2;
        var cx = lerp(f.cx, cxP, move);
        var top = lerp(f.top, topP, move);
        var ang = angFull * move;
        var hidden = clamp((p2 - 0.3) / 0.45, 0, 1) * anim.amount;
        var shownFrom = anim.preFrom.slice();
        var last = shownFrom.length - 1;
        /* 덜어낸 만큼 위 칸을 줄여 그린다 */
        var drawFrom = shownFrom;
        var shrink = hidden;

        /* 물줄기 */
        if (p2 > 0.28 && p2 < 0.9) {
          var spoutX = cx + Math.sin(ang) * (hh / 2);
          var spoutY = top + hh / 2 - Math.cos(ang) * (hh / 2);
          var landY = t2.top + t2.h * 0.075 +
            (t2.h * 0.875) - (anim.preTo.length + anim.amount * clamp((p2 - 0.3) / 0.45, 0, 1)) * ((t2.h * 0.875) / CAP);
          var col = colorOf(anim.color);
          ctx.save();
          ctx.globalAlpha = 0.92;
          var sg = ctx.createLinearGradient(spoutX, spoutY, t2.cx, landY);
          sg.addColorStop(0, col.top);
          sg.addColorStop(1, col.main);
          ctx.strokeStyle = sg;
          ctx.lineCap = 'round';
          var bw = Math.max(2, t2.w * 0.115);
          ctx.lineWidth = bw;
          ctx.beginPath();
          ctx.moveTo(spoutX, spoutY);
          ctx.quadraticCurveTo((spoutX + t2.cx) / 2, spoutY + (landY - spoutY) * 0.25, t2.cx, landY);
          ctx.stroke();
          ctx.globalAlpha = 0.32;
          ctx.lineWidth = bw * 1.9;
          ctx.strokeStyle = col.top;
          ctx.stroke();
          ctx.restore();
        }

        drawPouringSource(ctx, anim, drawFrom, shrink, cx, top, ww, hh, ang);
      }
    }

    /* 반짝이 */
    for (var k = G.sparks.length - 1; k >= 0; k--) {
      var sp2 = G.sparks[k];
      var age = (now - sp2.t0) / 1000;
      if (age > sp2.life) { G.sparks.splice(k, 1); continue; }
      var a = 1 - age / sp2.life;
      var x = sp2.x + sp2.vx * age;
      var y = sp2.y + sp2.vy * age + 60 * age * age;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = k % 3 === 0 ? '#FFF3C4' : '#FFFFFF';
      ctx.beginPath();
      ctx.arc(x, y, sp2.r * a, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawCork(c, s, p) {
    var e = p < 1 ? 1 - Math.pow(1 - p, 2) : 1;
    var cw = s.w * 0.66, ch = s.w * 0.24;
    var cx = s.cx, cy = s.top - ch * 0.72 - (1 - e) * s.h * 0.3;
    c.save();
    c.globalAlpha = Math.min(1, p * 2);
    var g = c.createLinearGradient(cx - cw / 2, cy, cx + cw / 2, cy + ch);
    g.addColorStop(0, '#F5CFA4');
    g.addColorStop(0.5, '#D9A576');
    g.addColorStop(1, '#B8804F');
    c.fillStyle = g;
    roundRect(c, cx - cw / 2, cy, cw, ch, cw * 0.24, cw * 0.24);
    c.fill();
    c.fillStyle = 'rgba(110,68,34,.22)';
    c.fillRect(cx - cw / 2, cy + ch * 0.6, cw, ch * 0.18);
    c.fillStyle = 'rgba(255,255,255,.4)';
    c.fillRect(cx - cw / 2 + cw * 0.1, cy + ch * 0.16, cw * 0.12, ch * 0.4);
    c.restore();
  }

  /* 기울어진 병에서 빠져나온 만큼 액체를 줄여 그린다 */
  function drawPouringSource(c, anim, tube, hidden, cx, top, w, h, ang) {
    var wall = Math.max(1.1, w * 0.035);
    var innerTop = top + h * 0.075;
    var innerBottom = top + h - h * 0.05;
    var innerH = innerBottom - innerTop;
    var unit = innerH / CAP;
    var x0 = cx - w / 2, x1 = cx + w / 2;
    var ix0 = x0 + wall, ix1 = x1 - wall;
    var rBottom = w * 0.4, rTop = w * 0.14;

    c.save();
    c.translate(cx, top + h / 2);
    c.rotate(ang);
    c.translate(-cx, -(top + h / 2));

    /* 그림자 */
    c.save();
    c.globalAlpha = 0.1;
    c.fillStyle = '#3C6A60';
    c.beginPath();
    c.ellipse(cx, top + h + 3, w * 0.4, Math.max(2, w * 0.07), 0, 0, Math.PI * 2);
    c.fill();
    c.restore();

    c.save();
    roundRect(c, x0, top, w, h, rTop, rBottom);
    var gG = c.createLinearGradient(x0, top, x1, top + h);
    gG.addColorStop(0, 'rgba(255,255,255,.95)');
    gG.addColorStop(0.5, 'rgba(238,252,248,.7)');
    gG.addColorStop(1, 'rgba(214,240,233,.78)');
    c.fillStyle = gG;
    c.fill();
    c.restore();

    if (tube.length) {
      c.save();
      roundRect(c, ix0, innerTop - unit * 0.25, ix1 - ix0, innerBottom - innerTop + unit * 0.25,
        rTop * 0.6, rBottom - wall);
      c.clip();
      var bottom = innerBottom;
      var fillTop = bottom - (tube.length - hidden) * unit;
      for (var k = 0; k < tube.length; k++) {
        var col = colorOf(tube[k]);
        var yTop = bottom - (k + 1) * unit;
        var yBot = bottom - k * unit;
        if (yBot <= fillTop + 0.2) break;
        var visTop = Math.max(yTop, fillTop);
        var grad = c.createLinearGradient(ix0, yTop, ix1, yBot);
        grad.addColorStop(0, col.top);
        grad.addColorStop(0.35, col.main);
        grad.addColorStop(1, col.deep);
        c.fillStyle = grad;
        c.fillRect(ix0 - 0.5, visTop, (ix1 - ix0) + 1, yBot - visTop + 0.6);
      }
      c.restore();
    }

    c.save();
    c.globalAlpha = 0.5;
    c.fillStyle = '#fff';
    roundRect(c, ix0 + w * 0.1, top + h * 0.1, w * 0.1, h * 0.58, w * 0.05, w * 0.05);
    c.fill();
    c.restore();

    c.save();
    roundRect(c, x0, top, w, h, rTop, rBottom);
    c.strokeStyle = 'rgba(47,120,105,.45)';
    c.lineWidth = 1.8;
    c.stroke();
    c.restore();
    c.restore();
  }

  /* ------------------------------------------------------------ 홈 아트 */
  function drawHomeArt(W, H) {
    var c = homeCtx;
    if (!c) return;
    c.clearRect(0, 0, W, H);
    var demoTubes = [
      { tube: [0, 0, 1, 2], cork: false },
      { tube: [3, 3, 3, 3], cork: true },
      { tube: [1, 2, 4, 4], cork: false },
      { tube: [2, 1, 0, 3], cork: false },
      { tube: [], cork: false }
    ];
    var n = demoTubes.length;
    var tw = Math.min(W / (n + 0.9), 62);
    var th = tw * 2.9;
    if (th > H * 0.86) { th = H * 0.86; tw = th / 2.9; }
    var gap = tw * 0.28;
    var totalW = n * tw + (n - 1) * gap;
    var startX = (W - totalW) / 2 + tw / 2;
    var baseY = H * 0.5 - th * 0.42;
    var t = performance.now();
    for (var i = 0; i < n; i++) {
      var bob = Math.sin(t / 1400 + i * 0.9) * th * 0.012;
      drawTube(c, demoTubes[i].tube, startX + i * (tw + gap), baseY + bob, tw, th, {
        cork: demoTubes[i].cork, corkP: 1, noShadow: false,
        wob: { t0: t - 500, amp: 0.25 }
      });
    }
  }

  /* ------------------------------------------------------------ 입력 */
  function hitTube(px, py) {
    for (var i = 0; i < G.slots.length; i++) {
      var s = G.slots[i];
      if (px >= s.cx - s.w * 0.75 && px <= s.cx + s.w * 0.75 &&
          py >= s.top - s.h * 0.12 && py <= s.top + s.h * 1.04) return i;
    }
    return -1;
  }

  el.board.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (G.screen !== 'game') return;
    var r = el.board.getBoundingClientRect();
    var px = e.clientX - r.left, py = e.clientY - r.top;
    var idx = hitTube(px, py);
    if (idx >= 0) tapTube(idx);
  }, { passive: false });

  window.addEventListener('keydown', function (e) {
    if (G.screen !== 'game') {
      if (e.key === 'Escape' && G.screen === 'stages') showScreen('home');
      return;
    }
    var k = e.key.toLowerCase();
    if (k === 'z' || k === 'u') undo();
    else if (k === 'h') doHint();
    else if (k === 'r') restartStage();
    else if (k === 'escape') showScreen('home');
    else if (/^[1-9]$/.test(k)) tapTube(parseInt(k, 10) - 1);
  });

  /* ------------------------------------------------------------ 버튼 연결 */
  el.btnPlay.addEventListener('click', function () {
    Sfx.unlock(); Sfx.tap();
    startStage(Math.min(save.unlocked, LEVELS.length));
  });
  $('#btn-stages').addEventListener('click', function () { Sfx.tap(); showScreen('stages'); });
  $('#btn-endless').addEventListener('click', function () { Sfx.tap(); G.endlessScore = 0; startEndless(1); });
  $('#btn-stages-home').addEventListener('click', function () { Sfx.tap(); showScreen('home'); });
  $('#btn-stages-back').addEventListener('click', function () { Sfx.tap(); showScreen('home'); });
  $('#btn-stages-endless').addEventListener('click', function () { Sfx.tap(); G.endlessScore = 0; startEndless(1); });
  $('#btn-home').addEventListener('click', function () { Sfx.tap(); showScreen('home'); });
  el.dock.undo.addEventListener('click', function () { undo(); });
  el.dock.hint.addEventListener('click', function () { doHint(); });
  el.dock.add.addEventListener('click', function () { addTube(); });
  el.dock.reset.addEventListener('click', function () { restartStage(); });
  el.btnNext.addEventListener('click', function () { var f = G.clearAction; hideClear(); if (f) f(); });
  el.btnRetry.addEventListener('click', function () {
    hideClear();
    if (G.mode === 'stage') startStage(G.levelNo);
    else startEndless(G.levelNo, Date.now() >>> 0);
  });
  el.btnClearStages.addEventListener('click', function () { hideClear(); showScreen('stages'); });

  $('#btn-help').addEventListener('click', function () { el.overlayHelp.hidden = false; });
  $('#btn-help-close').addEventListener('click', function () { el.overlayHelp.hidden = true; });

  function toggleSound() {
    save.sound = !(save.sound !== false);
    persist();
    refreshHome();
    if (save.sound !== false) Sfx.tap();
  }
  $('#btn-mute-home').addEventListener('click', toggleSound);
  $('#btn-mute').addEventListener('click', toggleSound);

  window.addEventListener('resize', function () { if (G.screen === 'game') resize(); resizeHomeArt(); });
  window.addEventListener('orientationchange', function () {
    setTimeout(function () { if (G.screen === 'game') resize(); resizeHomeArt(); }, 260);
  });

  /* ------------------------------------------------------------ 루프 */
  var lastFrame = 0;
  function frame(now) {
    if (G.screen === 'game') {
      if (G.anim && now - G.anim.t0 >= G.anim.dur) commitPour();
      drawGame();
    } else if (G.screen === 'home') {
      if (now - lastFrame > 40) { resizeHomeArt(); lastFrame = now; }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* ------------------------------------------------------------ 디버그 API (검증용) */
  window.__ws = {
    state: function () {
      return {
        screen: G.screen, mode: G.mode, levelNo: G.levelNo, moves: G.moves,
        tubes: C.cloneTubes(G.tubes), selected: G.selected, cleared: G.cleared,
        extra: G.extra, coins: save.coins, par: G.par,
        complete: C.countComplete(G.tubes), solved: C.isSolved(G.tubes),
        anim: !!G.anim, slots: G.slots.map(function (s) {
          return { cx: s.cx, top: s.top, w: s.w, h: s.h };
        })
      };
    },
    save: function () { return JSON.parse(JSON.stringify(save)); },
    resetSave: function () {
      save = { stars: {}, unlocked: 1, coins: 60, sound: false, best: 0, level: 1, plays: 0 };
      persist(); refreshHome();
    },
    startStage: startStage,
    startEndless: startEndless,
    tap: tapTube,
    undo: undo,
    hint: function () { doHint(); return G.hint ? [G.hint.from, G.hint.to] : null; },
    addTube: addTube,
    restart: restartStage,
    isAnimating: function () { return !!G.anim; },
    /* 해법대로 즉시 풀기 (클리어 흐름 검증용) */
    solveInstant: function () {
      var sol = C.solve(G.tubes, 200000);
      if (!sol) return false;
      for (var k = 0; k < sol.length; k++) {
        var nxt = C.applyMove(G.tubes, sol[k][0], sol[k][1]);
        if (!nxt) return false;
        G.tubes = nxt;
        G.moves++;
      }
      for (var i = 0; i < G.tubes.length; i++) {
        if (C.isComplete(G.tubes[i]) && !G.cork[i]) G.cork[i] = { t0: performance.now() - 900 };
      }
      if (C.isSolved(G.tubes)) {
        G.cleared = true;
        setTimeout(finishClear, 60);
      }
      updateHud();
      return true;
    },
    levelData: function () { return LEVELS; },
    /* 화면 좌표(뷰포트 기준) — 실제 마우스 클릭 검증용 */
    tubePoint: function (i) {
      var s = G.slots[i];
      var r = el.board.getBoundingClientRect();
      if (!s) return null;
      return { x: r.left + s.cx, y: r.top + s.top + s.h * 0.55 };
    },
    corkCount: function () { return Object.keys(G.cork).length; },
    setPourMs: function (ms) { POUR_MS = Math.max(80, ms | 0); },
    hintActive: function () { return !!G.hint; },
    metrics: function () {
      var r = el.board.getBoundingClientRect();
      var dock = el.dock.undo.parentNode.getBoundingClientRect();
      return {
        board: { x: r.x, y: r.y, w: r.width, h: r.height },
        dock: { y: dock.y, h: dock.height },
        view: { w: window.innerWidth, h: window.innerHeight },
        tubes: G.tubes.length, slots: G.slots.length
      };
    },
    cores: C
  };

  /* 시작 */
  showScreen('home');
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(resizeHomeArt);
  setTimeout(resizeHomeArt, 60);
})();
