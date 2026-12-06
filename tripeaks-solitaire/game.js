/* ============================================================================
 * 솔리테어 트라이픽스 — game.js
 * 화면 흐름 · 보드 렌더 · 입력 · 사운드 · 저장 · 자동 검증 훅
 * ==========================================================================*/
(function () {
  'use strict';

  var TP = window.TriPeaks;
  var TUNING = TP.TUNING;
  var SAVE_KEY = 'csjlabs.tripeakssolitaire.save.v1';

  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  /* --------------------------------------------------------------- 저장 */
  function defaultSave() {
    return {
      v: 1, stage: 1, stars: {}, coins: 0, bestCombo: 0, bestScore: 0,
      muted: false, plays: 0, helpSeen: false,
      daily: { date: '', best: 0, stars: 0, plays: 0 }
    };
  }
  function loadSave() {
    var d = defaultSave();
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return d;
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return d;
      if (s.stage) d.stage = s.stage | 0;
      if (s.stars && typeof s.stars === 'object') d.stars = s.stars;
      if (s.coins) d.coins = s.coins | 0;
      if (s.bestCombo) d.bestCombo = s.bestCombo | 0;
      if (s.bestScore) d.bestScore = s.bestScore | 0;
      if (typeof s.muted === 'boolean') d.muted = s.muted;
      if (s.plays) d.plays = s.plays | 0;
      if (typeof s.helpSeen === 'boolean') d.helpSeen = s.helpSeen;
      if (s.daily && typeof s.daily === 'object') d.daily = s.daily;
    } catch (e) { /* 손상된 저장은 기본값 */ }
    return d;
  }
  var S = loadSave();
  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { }
  }

  function todayStr() {
    var d = new Date();
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var day = ('0' + d.getDate()).slice(-2);
    return d.getFullYear() + '-' + m + '-' + day;
  }

  /* ------------------------------------------------------------- 사운드 */
  var Sound = {
    ctx: null,
    noiseBuf: null,
    muted: !!S.muted,
    ready: function () {
      if (this.muted) return null;
      try {
        if (!this.ctx) {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          this.ctx = new AC();
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return this.ctx;
      } catch (e) { return null; }
    },
    tone: function (freq, dur, type, vol, delay, slideTo) {
      var ctx = this.ready();
      if (!ctx) return;
      var t0 = ctx.currentTime + (delay || 0);
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(30, freq), t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol == null ? 0.16 : vol, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    },
    noise: function (dur, vol, delay, freq) {
      var ctx = this.ready();
      if (!ctx) return;
      if (!this.noiseBuf) {
        var len = Math.floor(ctx.sampleRate * 0.5);
        var buf = ctx.createBuffer(1, len, ctx.sampleRate);
        var data = buf.getChannelData(0);
        for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        this.noiseBuf = buf;
      }
      var t0 = ctx.currentTime + (delay || 0);
      var src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freq || 1800, t0);
      bp.frequency.exponentialRampToValueAtTime(600, t0 + dur);
      bp.Q.value = 1.1;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol == null ? 0.08 : vol, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(bp); bp.connect(g); g.connect(ctx.destination);
      src.start(t0); src.stop(t0 + dur + 0.02);
    },
    flick: function () { this.noise(0.16, 0.09, 0, 2400); this.tone(880, 0.07, 'triangle', 0.05, 0, 640); },
    combo: function (n) {
      var base = 523.25 * Math.pow(1.0595, Math.min(10, Math.max(0, n - 1)));
      this.tone(base, 0.1, 'sine', 0.12);
      this.tone(base * 1.5, 0.12, 'sine', 0.09, 0.04);
    },
    draw: function () { this.noise(0.13, 0.06, 0, 1200); this.tone(420, 0.07, 'square', 0.035); },
    nope: function () { this.tone(210, 0.09, 'sine', 0.10); this.tone(155, 0.12, 'sine', 0.10, 0.07); },
    wild: function () { [660, 880, 1100].forEach(function (f, i) { Sound.tone(f, 0.13, 'triangle', 0.09, i * 0.05); }); },
    reward: function () { [784, 988, 1319].forEach(function (f, i) { Sound.tone(f, 0.16, 'sine', 0.12, i * 0.06); }); },
    coin: function () { this.tone(1180, 0.07, 'square', 0.05); this.tone(1560, 0.1, 'square', 0.045, 0.05); },
    win: function () {
      [523, 659, 784, 1046, 1318].forEach(function (f, i) { Sound.tone(f, 0.24, 'sine', 0.14, i * 0.09); });
      Sound.tone(1568, 0.5, 'sine', 0.09, 0.5);
    },
    lose: function () {
      this.tone(392, 0.2, 'sine', 0.13);
      this.tone(311, 0.26, 'sine', 0.12, 0.16);
      this.tone(233, 0.42, 'sine', 0.11, 0.38);
    },
    ui: function () { this.tone(720, 0.05, 'sine', 0.055); },
    setMuted: function (m) {
      this.muted = m;
      S.muted = m;
      persist();
      var btn = $('#btn-sound');
      if (btn) btn.setAttribute('aria-pressed', m ? 'true' : 'false');
    }
  };

  /* --------------------------------------------------------------- 상태 */
  var G = {
    eng: null, mode: 'stage', stage: 1, screen: 'home',
    cardEls: {}, metrics: { cw: 40, ch: 56, gap: 24 },
    busy: false, lastTapAt: 0, flying: 0
  };
  var boardEl = null, fxEl = null, wasteEl = null;

  /* ------------------------------------------------------------ 카드 그림 */
  var SUIT_PATH = {
    S: '<path d="M50 5C50 5 86 32 86 54c0 13-10 22-22 22-7 0-12-3-15-7 0 11 4 18 11 24H40c7-6 11-13 11-24-3 4-8 7-15 7-12 0-22-9-22-22C14 32 50 5 50 5z"/>',
    H: '<path d="M50 90C18 68 7 51 7 34 7 20 17 10 30 10c9 0 16 5 20 12 4-7 11-12 20-12 13 0 23 10 23 24 0 17-11 34-43 56z"/>',
    D: '<path d="M50 3l39 47-39 47L11 50z"/>',
    C: '<circle cx="50" cy="27" r="19"/><circle cx="29" cy="58" r="19"/><circle cx="71" cy="58" r="19"/><path d="M46 62h8c0 13 4 22 11 29H35c7-7 11-16 11-29z"/>'
  };
  function suitSVG(suit) {
    return '<svg viewBox="0 0 100 100" aria-hidden="true" fill="currentColor">' + (SUIT_PATH[suit] || '') + '</svg>';
  }
  function faceHTML(c) {
    var r = TP.rankLabel(c.rank);
    return '<span class="card__rank">' + r + '</span>' +
      '<span class="card__pip">' + suitSVG(c.suit) + '</span>' +
      '<span class="card__rank card__rank--br">' + r + '</span>';
  }
  function starSVG(on) {
    return '<svg viewBox="0 0 24 24" class="' + (on ? 'star-on' : 'star-off') + '" aria-hidden="true">' +
      '<path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5 6.1 20.6l1.2-6.5L2.5 9.5l6.6-.9z" fill="currentColor"/></svg>';
  }

  /* --------------------------------------------------------------- 화면 */
  function show(name) {
    $$('.screen').forEach(function (s) { s.classList.remove('is-on'); });
    var t = $('#screen-' + name);
    if (t) t.classList.add('is-on');
    G.screen = name;
    if (name === 'home') refreshHome();
    if (name === 'stages') buildStageGrid();
    if (name === 'howto') $('#howto-stars').textContent = totalStars();
  }
  function totalStars() {
    var n = 0;
    for (var k in S.stars) n += (S.stars[k] | 0);
    return n;
  }
  function unlockedStage() {
    var best = 1;
    for (var i = 1; i <= TUNING.stageCount; i++) {
      if (S.stars[i]) best = Math.max(best, Math.min(TUNING.stageCount, i + 1));
    }
    return best;
  }

  function refreshHome() {
    var next = unlockedStage();
    var sub = $('#play-sub');
    if (sub) sub.textContent = '스테이지 ' + next + ' · ' + TP.stageSpec(next).name;
    $('#home-stars').textContent = totalStars() + '/90';
    $('#home-coins').textContent = S.coins;
    $('#home-combo').textContent = S.bestCombo;
    var d = S.daily && S.daily.date === todayStr() ? S.daily : null;
    var ds = $('#daily-sub');
    if (ds) ds.textContent = d && d.best ? '오늘 최고 ' + d.best + '점' : '매일 새 덱';
    renderHero();
  }

  var heroTimer = null;
  function renderHero() {
    var table = $('#hero-table');
    if (!table) return;
    var cells = TP.cellsOf('hills');
    var maxX = 0, rows = 3;
    cells.forEach(function (c) { if (c.x > maxX) maxX = c.x; if (c.y + 1 > rows) rows = c.y + 1; });
    var span = maxX + 2;
    var w = table.clientWidth || 300;
    var h = Math.round(Math.min(250, Math.max(118, window.innerHeight * 0.30)));
    var cw = Math.min(w / (span / 2), h / (1.40 * (1 + (rows - 1) * 0.42))) * 0.94;
    var ch = cw * 1.40;
    var gap = ch * 0.42;
    var bw = (span / 2) * cw, bh = ch + (rows - 1) * gap;
    var ox = (w - bw) / 2, oy = 0;
    table.innerHTML = '';
    var suits = ['H', 'S', 'D', 'C'];
    var ranks = [9, 10, 11, 12, 13, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 1, 2, 3, 4, 5, 6, 7, 8];
    cells.forEach(function (c, i) {
      var suit = suits[i % 4];
      var node = el('div', 'hero-card');
      node.style.width = (cw * 0.95) + 'px';
      node.style.height = (ch * 0.95) + 'px';
      node.style.left = (ox + (c.x / 2) * cw + cw * 0.02) + 'px';
      node.style.top = (oy + (rows - 1 - c.y) * gap + ch * 0.02) + 'px';
      node.style.color = TP.isRed(suit) ? '#c8453a' : '#2b3b34';
      node.style.zIndex = String(10 + c.y * 10);
      node.style.fontSize = Math.max(6, cw * 0.26).toFixed(1) + 'px';
      node.innerHTML = '<span class="hero-rank">' + TP.rankLabel(ranks[i % ranks.length]) + '</span>' +
        '<span class="hero-pip">' + suitSVG(suit) + '</span>';
      table.appendChild(node);
    });
    table.style.height = bh.toFixed(1) + 'px';
  }

  function buildStageGrid() {
    var grid = $('#stage-grid');
    if (!grid) return;
    grid.innerHTML = '';
    var unlocked = unlockedStage();
    for (var i = 1; i <= TUNING.stageCount; i++) {
      (function (n) {
        var spec = TP.stageSpec(n);
        var stars = S.stars[n] | 0;
        var locked = n > unlocked;
        var cell = el('button', 'stage-cell' + (locked ? ' is-locked' : '') +
          (n === unlocked ? ' is-current' : '') + (stars ? ' is-clear' : ''));
        cell.type = 'button';
        cell.setAttribute('data-stage', String(n));
        var inner = '<b>' + n + '</b><i>' + (locked ? '잠김' : spec.name) + '</i>';
        if (!locked) {
          inner += '<span class="cell-stars">' + starSVG(stars >= 1) + starSVG(stars >= 2) + starSVG(stars >= 3) + '</span>';
        }
        cell.innerHTML = inner;
        if (!locked) {
          cell.addEventListener('click', function () { Sound.ui(); startStage(n); });
        }
        grid.appendChild(cell);
      })(i);
    }
    $('#stage-total').textContent = unlocked - 1 + ' / ' + TUNING.stageCount;
    $('#stages-stars').textContent = totalStars();
  }

  /* ------------------------------------------------------------ 게임 시작 */
  function makeDealForStage(stage) { return TP.generateBoard(stage, TP.stageSeed(stage)); }
  function makeDailyDeal() {
    var d = TP.dailyStage(todayStr());
    return TP.generateBoard(0, d.seed, {
      n: 0, layout: d.layout, name: d.name, draws: 3, wilds: 1, locks: 1, golds: 2
    });
  }

  function startStage(stage) {
    G.mode = 'stage';
    G.stage = stage;
    G.eng = new TP.Engine({ deal: makeDealForStage(stage) });
    enterGame();
  }
  function startDaily() {
    G.mode = 'daily';
    G.stage = 0;
    G.eng = new TP.Engine({ deal: makeDailyDeal() });
    enterGame();
  }

  var HINTS = [
    'A는 K와도 이어집니다',
    '덮개를 먼저 치우면 아래 카드가 열립니다',
    '5콤보마다 보상이 나옵니다',
    '막히면 덮을 눌러 한 장 뽑으세요',
    '황금 카드를 치우면 코인이 쌓입니다',
    '잠긴 카드는 열쇠 카드를 먼저 치우세요',
    '와일드는 어떤 카드 위에도 올릴 수 있습니다'
  ];

  function enterGame() {
    hideOverlay();
    show('game');
    buildBoard();
    renderWaste();
    updateHud();
    var hint = $('#hint');
    if (hint) {
      hint.textContent = G.mode === 'daily'
        ? '오늘의 챌린지 · 날짜마다 새 덮'
        : HINTS[(G.stage * 3) % HINTS.length];
    }
    G.busy = false;
  }

  function buildBoard() {
    var e = G.eng;
    boardEl.innerHTML = '';
    G.cardEls = {};
    e.deal.board.forEach(function (id) {
      var c = e.byId[id];
      var node = el('div', 'card' + (TP.isRed(c.suit) ? ' is-red' : '') + (c.gold ? ' is-gold' : ''));
      node.setAttribute('data-id', id);
      node.style.zIndex = String(10 + c.y * 10);
      node.innerHTML =
        '<div class="card__inner">' +
        '<div class="card__face">' + faceHTML(c) + '</div>' +
        '<div class="card__back"></div>' +
        '</div>' +
        (c.gold ? '<span class="card__gold">\u2605</span>' : '') +
        (c.lock ? '<span class="card__lock">\uD83D\uDD12</span>' : '');
      node.addEventListener('click', function (ev) {
        ev.preventDefault();
        onCardTap(id);
      });
      boardEl.appendChild(node);
      G.cardEls[id] = node;
    });
    layoutBoard();
    updateBoard(true);
  }

  function layoutBoard() {
    if (!G.eng) return;
    var area = $('#board-area');
    if (!area) return;
    var zone = $('#screen-game .play-zone');
    var tray = $('#screen-game .traybar');
    var zoneH = zone ? zone.clientHeight : 600;
    var trayH = tray ? tray.offsetHeight : 90;
    var aw = Math.max(80, area.clientWidth - 14);
    var ah = Math.max(120, zoneH - trayH - 12);
    var m = G.eng.deal.widths;
    var spanCards = m.span / 2;
    var rows = m.rows;
    var gapRatio = 0.44;
    var cw = aw / spanCards;
    var ch = cw * 1.40;
    var totalH = ch + (rows - 1) * ch * gapRatio;
    if (totalH > ah) {
      cw = ah / (1.40 * (1 + (rows - 1) * gapRatio));
      ch = cw * 1.40;
      totalH = ch + (rows - 1) * ch * gapRatio;
    }
    cw = Math.min(cw, 76);
    ch = cw * 1.40;
    /* 남는 세로 공간은 줄 사이 간격으로 나눔 (최대 카드 높이의 0.62) */
    var wantGap = rows > 1 ? (ah - ch) / (rows - 1) : 0;
    var gap = Math.min(ch * 0.62, Math.max(ch * gapRatio, wantGap));
    totalH = ch + (rows - 1) * gap;
    var bw = spanCards * cw;
    var pad = Math.round(Math.max(6, Math.min(cw * 0.40, (area.clientWidth - bw) / 2 - 1)));
    G.metrics = { cw: cw, ch: ch, gap: gap };
    area.style.height = (totalH + pad * 2).toFixed(1) + 'px';
    boardEl.style.width = bw.toFixed(2) + 'px';
    boardEl.style.height = totalH.toFixed(2) + 'px';
    boardEl.style.setProperty('--cw', cw.toFixed(2) + 'px');
    boardEl.style.setProperty('--r-card', Math.max(4, cw * 0.13).toFixed(1) + 'px');
    var table = $('#table');
    if (table) {
      table.style.width = (bw + pad * 2).toFixed(1) + 'px';
      table.style.height = (totalH + pad * 2).toFixed(1) + 'px';
      table.style.left = ((area.clientWidth - bw) / 2 - pad).toFixed(1) + 'px';
      table.style.top = '0px';
    }
    (G.eng ? G.eng.deal.board : []).forEach(function (id) {
      var node = G.cardEls[id];
      if (!node) return;
      var c = G.eng.byId[id];
      placeCard(node, c, cw, ch, gap, rows);
    });
  }

  function placeCard(node, c, cw, ch, gap, rows) {
    var inset = Math.max(0.8, cw * 0.025);
    var tx = (c.x / 2) * cw + inset;
    var ty = (rows - 1 - c.y) * gap + inset;
    node.style.width = Math.max(6, cw - inset * 2).toFixed(2) + 'px';
    node.style.height = Math.max(8, ch - inset * 2).toFixed(2) + 'px';
    node.style.transform = 'translate3d(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px,0)';
    node._tx = tx;
    node._ty = ty;
    var rankEls = node.querySelectorAll('.card__rank');
    for (var i = 0; i < rankEls.length; i++) rankEls[i].style.fontSize = Math.max(7, cw * 0.30).toFixed(1) + 'px';
  }

  function updateBoard(initial) {
    var e = G.eng;
    if (!e) return;
    var freeMap = {};
    e.freeIds().forEach(function (id) { freeMap[id] = true; });
    e.deal.board.forEach(function (id) {
      var c = e.byId[id];
      var node = G.cardEls[id];
      if (!node) return;
      var alive = c.zone === 'board';
      if (!alive) {
        if (!node.classList.contains('is-fly')) node.classList.add('is-gone');
        return;
      }
      node.classList.remove('is-gone');
      var isFree = !!freeMap[id];
      var wasDown = node.classList.contains('is-down');
      node.classList.toggle('is-down', !isFree);
      if (isFree && wasDown && !initial) {
        node.classList.remove('is-newly-free');
        void node.offsetWidth;
        node.classList.add('is-newly-free');
        setTimeout(function () { node.classList.remove('is-newly-free'); }, 460);
      }
      node.classList.toggle('is-locked', e.isLocked(id));
      node.classList.toggle('is-playable', e.canPlay(id));
    });
  }

  function renderWaste() {
    var e = G.eng;
    if (!e || !wasteEl) return;
    var w = e.wasteCard();
    if (!w) { wasteEl.innerHTML = '<div class="waste-slot">\u2014</div>'; return; }
    var cls = 'waste-face' + (TP.isRed(w.suit) ? ' is-red' : '') + (e.wildActive ? ' is-wild' : '');
    wasteEl.innerHTML = '<div class="' + cls + '">' +
      '<span class="w-rank">' + TP.rankLabel(w.rank) + '</span>' +
      '<span class="w-pip">' + suitSVG(w.suit) + '</span>' +
      (e.wildActive ? '<i class="w-wild">WILD</i>' : '') +
      '</div>';
  }

  function updateHud() {
    var e = G.eng;
    if (!e) return;
    var daily = G.mode === 'daily';
    $('#hud-stage').textContent = daily ? '오늘의 챌린지' : '스테이지 ' + e.stage;
    $('#hud-name').textContent = daily ? TP.dailyStage(todayStr()).layout : (e.deal.stageName || '');
    $('#hud-left').textContent = e.remaining() + '장';
    $('#hud-score').textContent = e.score;

    var step = TUNING.comboStep;
    var pct = ((e.combo % step) / step) * 100;
    if (e.combo > 0 && e.combo % step === 0) pct = 100;
    $('#combo-fill').style.width = pct.toFixed(1) + '%';
    $('.combo').classList.toggle('is-hot', e.combo >= step);
    $('#combo-text').textContent = e.wildActive ? '와일드 사용' :
      (e.combo > 0 ? '콤보 ' + e.combo : '콤보 0');

    var sl = e.stockLeft();
    $('#stock-count').textContent = sl;
    $('#stock').classList.toggle('is-empty', sl === 0 && e.bonusDraws === 0);
    var bb = $('#bonus-badge');
    if (e.bonusDraws > 0) { bb.hidden = false; bb.textContent = '+' + e.bonusDraws; }
    else bb.hidden = true;

    $$('.booster b[data-count]').forEach(function (b) {
      var k = b.getAttribute('data-count');
      b.textContent = k === 'wild' ? e.wilds : e.undos;
    });
    $('#btn-wild').classList.toggle('is-empty', e.wilds <= 0);
    $('#btn-wild').classList.toggle('is-active', e.wildActive);
    $('#btn-undo').classList.toggle('is-empty', e.undos <= 0);
  }

  /* --------------------------------------------------------------- 입력 */
  function onCardTap(id) {
    if (!G.eng || G.busy) return;
    var e = G.eng;
    if (e.status !== 'playing') return;
    var res = e.play(id);
    if (!res.ok) {
      Sound.nope();
      var node = G.cardEls[id];
      if (node) {
        node.classList.remove('is-nope');
        void node.offsetWidth;
        node.classList.add('is-nope');
        setTimeout(function () { node.classList.remove('is-nope'); }, 340);
      }
      if (res.reason === 'locked') toast('열쇠 카드를 먼저 치워야 해요');
      return;
    }
    var card = e.byId[id];
    flyToWaste(id, card);
    Sound.flick();
    if (res.gold) Sound.coin();
    if (res.combo >= 2) Sound.combo(res.combo);
    if (res.reward) {
      Sound.reward();
      toast(res.reward === 'wild' ? '5콤보 보상 · 와일드카드 +1' : '5콤보 보상 · 덱 +1');
    }
    popCombo(res.combo, res.gain);
    updateBoard();
    renderWaste();
    updateHud();
    checkEnd();
  }

  function onStockTap() {
    if (!G.eng || G.busy) return;
    var e = G.eng;
    if (e.status !== 'playing') return;
    var res = e.draw();
    if (!res.ok) { Sound.nope(); return; }
    Sound.draw();
    renderWaste();
    updateHud();
    updateBoard();
    checkEnd();
  }

  function onWildTap() {
    if (!G.eng || G.busy) return;
    var res = G.eng.useWild();
    if (!res.ok) { Sound.nope(); if (res.reason === 'none') toast('와일드카드가 없어요', 300); return; }
    Sound.wild();
    toast('와일드카드! 어떤 카드든 집을 수 있어요');
    renderWaste();
    updateHud();
    updateBoard();
  }

  function onUndoTap() {
    if (!G.eng || G.busy) return;
    var e = G.eng;
    var res = e.undo();
    if (!res.ok) { Sound.nope(); return; }
    Sound.draw();
    var node;
    for (var id in G.cardEls) {
      node = G.cardEls[id];
      if (!node) continue;
      if (node.classList.contains('is-fly')) {
        node.classList.remove('is-fly');
        node.style.zIndex = String(10 + G.eng.byId[id].y * 10);
        node.style.transform = 'translate3d(' + node._tx.toFixed(2) + 'px,' + node._ty.toFixed(2) + 'px,0)';
      }
    }
    updateBoard(true);
    renderWaste();
    updateHud();
  }

  function flyToWaste(id, card) {
    var node = G.cardEls[id];
    if (!node || !wasteEl) return;
    var cr = node.getBoundingClientRect();
    var wr = wasteEl.getBoundingClientRect();
    var dx = (wr.left + wr.width / 2) - (cr.left + cr.width / 2);
    var dy = (wr.top + wr.height / 2) - (cr.top + cr.height / 2);
    node.classList.add('is-fly');
    node.style.zIndex = '1500';
    node.style.transform = 'translate3d(' + (node._tx + dx).toFixed(1) + 'px,' + (node._ty + dy).toFixed(1) + 'px,0) scale(.82)';
    G.flying += 1;
    setTimeout(function () {
      node.classList.remove('is-fly');
      var cur = G.eng ? G.eng.byId[id] : null;
      if (!cur || cur.zone !== 'board') node.classList.add('is-gone');
      G.flying = Math.max(0, G.flying - 1);
    }, 350);
  }

  var popTimer = null, toastTimer = null;
  function popCombo(combo, gain) {
    var pop = $('#combo-pop');
    if (!pop) return;
    if (combo < 2) return;
    pop.textContent = combo + ' 콤보! +' + gain;
    pop.classList.remove('is-on');
    void pop.offsetWidth;
    pop.classList.add('is-on');
    if (popTimer) clearTimeout(popTimer);
    popTimer = setTimeout(function () { pop.classList.remove('is-on'); }, 780);
    sparks();
  }
  function toast(text, ms) {
    var pop = $('#reward-pop');
    if (!pop) return;
    pop.textContent = text;
    pop.classList.remove('is-on');
    void pop.offsetWidth;
    pop.classList.add('is-on');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { pop.classList.remove('is-on'); }, ms || 1500);
  }
  function sparks() {
    if (!fxEl) return;
    var area = boardEl.getBoundingClientRect();
    var fxr = fxEl.getBoundingClientRect();
    var cx = area.left - fxr.left + area.width / 2;
    var cy = area.top - fxr.top + area.height / 2;
    for (var i = 0; i < 8; i++) {
      var s = el('div', 'spark');
      var ang = (Math.PI * 2 * i) / 8 + Math.random() * 0.5;
      var dist = 26 + Math.random() * 36;
      s.style.left = (cx - 4) + 'px';
      s.style.top = (cy - 4) + 'px';
      s.style.background = i % 2 ? '#f6c76a' : '#ffe9bd';
      s.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
      s.style.setProperty('--dy', (Math.sin(ang) * dist).toFixed(1) + 'px');
      fxEl.appendChild(s);
      (function (node) { setTimeout(function () { node.remove(); }, 620); })(s);
    }
  }

  /* --------------------------------------------------------------- 결과 */
  function checkEnd() {
    var e = G.eng;
    if (!e) return;
    if (e.status === 'won') {
      G.busy = true;
      Sound.win();
      saveWin();
      setTimeout(showWin, 520);
    } else if (e.status === 'lost') {
      G.busy = true;
      Sound.lose();
      setTimeout(showLose, 420);
    }
  }

  function saveWin() {
    var e = G.eng;
    var stars = e.stars();
    var coins = (e.goldCoins || 0) + 10 + stars * 10;
    if (G.mode === 'daily') {
      S.daily = S.daily || { date: '', best: 0, stars: 0, plays: 0 };
      if (S.daily.date !== todayStr()) S.daily = { date: todayStr(), best: 0, stars: 0, plays: 0 };
      S.daily.best = Math.max(S.daily.best | 0, e.score);
      S.daily.stars = Math.max(S.daily.stars | 0, stars);
      S.daily.plays = (S.daily.plays | 0) + 1;
    } else {
      var prev = S.stars[e.stage] | 0;
      if (stars > prev) S.stars[e.stage] = stars;
      coins += stars > prev ? (stars - prev) * 5 : 0;
      S.stage = Math.max(S.stage | 0, Math.min(TUNING.stageCount, e.stage + (stars > 0 ? 1 : 0)));
    }
    S.coins = (S.coins | 0) + coins;
    S.bestCombo = Math.max(S.bestCombo | 0, e.maxCombo);
    S.bestScore = Math.max(S.bestScore | 0, e.score);
    S.plays = (S.plays | 0) + 1;
    persist();
  }

  function showWin() {
    var e = G.eng;
    var stars = e.stars();
    var next = e.stage + 1;
    var text = '점수 ' + e.score + '점 · 최고 콤보 ' + e.maxCombo +
      (e.goldCoins ? '\n황금 카드 코인 +' + e.goldCoins : '') +
      '\n코인 +' + ((e.goldCoins || 0) + 10 + stars * 10);
    var actions = [];
    if (G.mode === 'stage' && next <= TUNING.stageCount) {
      actions.push({ label: '다음 스테이지', cls: 'btn--primary', fn: function () { hideOverlay(); startStage(next); } });
    }
    actions.push({ label: '다시 하기', cls: 'btn--quiet', fn: function () { hideOverlay(); G.mode === 'daily' ? startDaily() : startStage(e.stage); } });
    actions.push({ label: '홈으로', cls: 'btn--quiet', fn: function () { hideOverlay(); show('home'); } });
    overlay({
      title: G.mode === 'daily' ? '오늘의 챌린지 클리어!' : '스테이지 ' + e.stage + ' 클리어!',
      stars: stars, text: text, actions: actions
    });
  }

  function showLose() {
    var e = G.eng;
    var actions = [];
    if (e.history.length && e.undos > 0) {
      actions.push({
        label: '되돌리기 (' + e.undos + ')', cls: 'btn--primary',
        fn: function () { hideOverlay(); G.busy = false; onUndoTap(); }
      });
    }
    actions.push({ label: '다시 하기', cls: e.history.length && e.undos > 0 ? 'btn--quiet' : 'btn--primary', fn: function () { hideOverlay(); G.mode === 'daily' ? startDaily() : startStage(e.stage); } });
    actions.push({ label: '홈으로', cls: 'btn--quiet', fn: function () { hideOverlay(); show('home'); } });
    overlay({
      title: '카드가 막혔어요',
      text: '이어 붙일 카드도, 덱도 없습니다.\n남은 카드 ' + e.remaining() + '장 · 점수 ' + e.score,
      actions: actions
    });
  }

  function showPause() {
    var e = G.eng;
    if (!e || e.status !== 'playing') { show('home'); return; }
    overlay({
      title: '잠시 쉬어가기',
      text: '점수 ' + e.score + ' · 남은 카드 ' + e.remaining() + '장',
      actions: [
        { label: '계속하기', cls: 'btn--primary', fn: hideOverlay },
        { label: '다시 시작', cls: 'btn--quiet', fn: function () { hideOverlay(); G.mode === 'daily' ? startDaily() : startStage(e.stage); } },
        { label: '홈으로', cls: 'btn--quiet', fn: function () { hideOverlay(); show('home'); } }
      ]
    });
  }

  function overlay(opts) {
    $('#overlay-title').textContent = opts.title || '';
    var sr = $('#overlay-stars');
    if (opts.stars != null) {
      sr.innerHTML = starSVG(opts.stars >= 1) + starSVG(opts.stars >= 2) + starSVG(opts.stars >= 3);
      sr.hidden = false;
    } else {
      sr.innerHTML = '';
      sr.hidden = true;
    }
    $('#overlay-text').textContent = opts.text || '';
    var box = $('#overlay-actions');
    box.innerHTML = '';
    (opts.actions || []).forEach(function (a) {
      var b = el('button', 'btn ' + (a.cls || ''), null);
      b.type = 'button';
      b.textContent = a.label;
      b.addEventListener('click', function () { Sound.ui(); a.fn(); });
      box.appendChild(b);
    });
    $('#overlay').hidden = false;
  }
  function hideOverlay() { $('#overlay').hidden = true; }

  /* --------------------------------------------------------------- 바인딩 */
  function bind() {
    $('#btn-play').addEventListener('click', function () { Sound.ui(); startStage(unlockedStage()); });
    $('#btn-daily').addEventListener('click', function () { Sound.ui(); startDaily(); });
    $('#btn-stages').addEventListener('click', function () { Sound.ui(); show('stages'); });
    $('#btn-howto').addEventListener('click', function () { Sound.ui(); show('howto'); });
    $('#btn-stages-back').addEventListener('click', function () { Sound.ui(); show('home'); });
    $('#btn-howto-back').addEventListener('click', function () { Sound.ui(); show('home'); });
    $('#btn-game-back').addEventListener('click', function () { Sound.ui(); showPause(); });
    $('#btn-pause').addEventListener('click', function () { Sound.ui(); showPause(); });
    $('#btn-sound').addEventListener('click', function () {
      Sound.setMuted(!Sound.muted);
      if (!Sound.muted) Sound.ui();
    });
    $('#stock').addEventListener('click', function (ev) { ev.preventDefault(); onStockTap(); });
    $('#btn-wild').addEventListener('click', function (ev) { ev.preventDefault(); onWildTap(); });
    $('#btn-undo').addEventListener('click', function (ev) { ev.preventDefault(); onUndoTap(); });
    window.addEventListener('resize', function () {
      if (G.screen === 'game') layoutBoard();
      else if (G.screen === 'home') { clearTimeout(heroTimer); heroTimer = setTimeout(renderHero, 120); }
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { if (G.screen === 'game') layoutBoard(); }, 220);
    });
  }

  /* ------------------------------------------------------- 검증용 도우미 */
  function rectOf(sel) {
    var n = typeof sel === 'string' ? $(sel) : sel;
    if (!n) return null;
    var r = n.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
  }

  function layoutReport() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var v = [];
    if (G.screen === 'game') {
      ['.hud', '.combo', '#board-area', '.traybar'].forEach(function (sel) {
        var r = rectOf(sel);
        if (!r) { v.push(sel + ':missing'); return; }
        if (r.w <= 0 || r.h <= 0) v.push(sel + ':zero');
        if (r.x < -0.6 || r.y < -0.6 || r.right > vw + 0.6 || r.bottom > vh + 0.6) v.push(sel + ':overflow');
      });
      var area = rectOf('#board-area'), board = rectOf('#board');
      if (area && board) {
        if (board.x < area.x - 0.6 || board.y < area.y - 0.6 ||
            board.right > area.right + 0.6 || board.bottom > area.bottom + 0.6) v.push('board:overflow');
      }
      var cards = $$('#board .card');
      var tiny = 0, outside = 0;
      for (var i = 0; i < cards.length; i++) {
        var cr = rectOf(cards[i]);
        if (!cr || cr.w < 8 || cr.h < 10) tiny++;
        if (board && cr && (cr.x < board.x - 1.2 || cr.y < board.y - 1.2 ||
          cr.right > board.right + 1.2 || cr.bottom > board.bottom + 1.2)) outside++;
      }
      if (tiny) v.push('card:tiny(' + tiny + ')');
      if (outside) v.push('card:outside(' + outside + ')');
      var hud = rectOf('.hud'), combo = rectOf('.combo'), tray = rectOf('.traybar');
      if (hud && combo && hud.bottom > combo.y + 0.8) v.push('hud/combo:overlap');
      if (combo && area && combo.bottom > area.y + 0.8) v.push('combo/board:overlap');
      if (area && tray && area.bottom > tray.y + 0.8) v.push('board/tray:overlap');
      var stockR = rectOf('#stock'), wasteR = rectOf('#waste');
      if (stockR && wasteR && stockR.right > wasteR.x + 0.8) v.push('stock/waste:overlap');
    } else if (G.screen === 'home') {
      var blocks = ['.home__top', '.home__hero', '.home__actions', '.home__nav', '.home__stats'];
      var prev = null;
      blocks.forEach(function (sel) {
        var r = rectOf(sel);
        if (!r) { v.push(sel + ':missing'); return; }
        if (r.w <= 0 || r.h <= 0) v.push(sel + ':zero');
        if (r.x < -0.6 || r.right > vw + 0.6 || r.y < -0.6 || r.bottom > vh + 0.6) v.push(sel + ':overflow');
        if (prev && prev.bottom > r.y + 0.8) v.push(sel + ':overlap');
        prev = r;
      });
    }
    if (document.documentElement.scrollWidth > vw + 1) v.push('h-scroll');
    if (document.documentElement.scrollHeight > vh + 1) v.push('v-scroll');
    return { violations: v, board: rectOf('#board'), cards: $$('#board .card').length, metrics: G.metrics };
  }

  window.TPS_TEST = {
    state: function () {
      return G.eng ? G.eng.state() : { screen: G.screen, mode: G.mode, stage: 0 };
    },
    status: function () {
      var e = G.eng;
      if (!e) return null;
      return {
        screen: G.screen, mode: G.mode, stage: e.stage, score: e.score, combo: e.combo,
        board: e.remaining(), free: e.freeIds().length, playable: e.playableIds().length,
        locked: e.lockedCount(), stock: e.stockLeft(), bonusDraws: e.bonusDraws,
        wilds: e.wilds, wildActive: e.wildActive, undos: e.undos, status: e.status,
        stars: e.stars(), overlay: !$('#overlay').hidden
      };
    },
    board: function () {
      var e = G.eng;
      if (!e) return null;
      return {
        stage: e.stage, layout: e.layout, stageName: e.deal.stageName,
        widths: e.deal.widths,
        cards: e.deal.cards.map(function (c) {
          return {
            id: c.id, rank: c.rank, suit: c.suit, x: c.x, y: c.y,
            zone: (function () { return c.zone; })(),
            lock: !!c.lock, keyId: c.keyId, gold: !!c.gold
          };
        }),
        stock: e.deal.stock.slice(),
        reserve: e.deal.reserve.slice(),
        plan: e.deal.plan,
        par: e.deal.par
      };
    },
    freeIds: function () { return G.eng ? G.eng.freeIds() : []; },
    playableIds: function () { return G.eng ? G.eng.playableIds() : []; },
    play: function (id) { return G.eng ? G.eng.play(id) : null; },
    tapCard: function (id) { onCardTap(id); },
    draw: function () { return G.eng ? G.eng.draw() : null; },
    useWild: function () { return G.eng ? G.eng.useWild() : null; },
    undo: function () { return G.eng ? G.eng.undo() : null; },
    startStage: function (n) { startStage(n); },
    startDaily: function () { startDaily(); },
    deadDeal: function () {
      var deal = TP.syntheticDeal([[{ rank: 7 }], [{ rank: 2 }]], [1], { wilds: 0, reserve: [] });
      G.eng = new TP.Engine({ deal: deal });
      G.mode = 'stage';
      G.stage = 0;
      enterGame();
      var ids = G.eng.playableIds();
      if (ids.length) {
        G.eng.play(ids[0]);
        updateBoard();
        renderWaste();
        updateHud();
      }
      G.busy = false;
      checkEnd();
      return G.eng.status;
    },
    show: function (n) { show(n); },
    layout: layoutReport,
    overlay: function () {
      return { visible: !$('#overlay').hidden, title: $('#overlay-title').textContent, text: $('#overlay-text').textContent };
    },
    closeOverlay: hideOverlay,
    clickAction: function (i) {
      var b = $$('#overlay-actions .btn');
      if (b[i]) b[i].click();
    },
    actionLabels: function () { return $$('#overlay-actions .btn').map(function (b) { return b.textContent; }); },
    save: function () { return JSON.parse(JSON.stringify(S)); },
    setSave: function (patch) {
      for (var k in patch) S[k] = patch[k];
      persist();
      refreshHome();
      buildStageGrid();
    },
    resetSave: function () { S = defaultSave(); persist(); refreshHome(); buildStageGrid(); },
    audio: function () { return { muted: Sound.muted, ctx: !!Sound.ctx, state: Sound.ctx ? Sound.ctx.state : 'none' }; },
    metrics: function () { return G.metrics; },
    cardRect: function (id) {
      var n = G.cardEls[id];
      return n ? rectOf(n) : null;
    }
  };

  /* --------------------------------------------------------------- 시작 */
  function boot() {
    boardEl = $('#board');
    fxEl = $('#fx');
    wasteEl = $('#waste');
    bind();
    $('#btn-sound').setAttribute('aria-pressed', S.muted ? 'true' : 'false');
    show('home');
    setTimeout(renderHero, 60);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
