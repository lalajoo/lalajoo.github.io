/* =====================================================================
   나사 톡톡 풀기 · SCREW JAM — game.js
   화면 · 터치 · 애니메이션 · 사운드(Web Audio) · 저장(localStorage).
   규칙은 core.js(window.SCREW) 가 담당한다.
   ===================================================================== */
(function () {
  'use strict';

  var S = window.SCREW;
  var $ = function (id) { return document.getElementById(id); };
  var KEY = 'screwjam.v1';

  var COLOR_KO = { red: '빨강', blue: '파랑', yellow: '노랑', mint: '민트', purple: '보라' };
  var COLOR_HEX = { red: '#e8606f', blue: '#4d90e6', yellow: '#efbf3f', mint: '#3fc0a0', purple: '#9c7ae0' };
  var COST = { hole: 50, hammer: 60, undo: 30 };
  var FREE = { hole: 1, hammer: 1, undo: 3 };

  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* ---------------------------------------------------------------- 저장 */
  function loadSave() {
    var d = { stars: {}, endless: 0, coins: 0, sound: true };
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          d.stars = o.stars && typeof o.stars === 'object' ? o.stars : {};
          d.endless = o.endless | 0;
          d.coins = o.coins | 0;
          d.sound = o.sound !== false;
        }
      }
    } catch (e) { /* 저장소를 못 쓰면 기본값 */ }
    return d;
  }
  var save = loadSave();
  function saveNow() {
    try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* 무시 */ }
  }

  /* ---------------------------------------------------------------- 상태 */
  var G = {
    mode: 'stage',      // 'stage' | 'endless'
    no: 1,
    level: 1,
    stage: null,
    P: null,
    st: null,
    cap: S.TRAY,
    moves: 0,
    lock: false,
    hammerMode: false,
    undo: [],
    free: { hole: FREE.hole, hammer: FREE.hammer, undo: FREE.undo },
    usedUndo: false,
    usedBooster: false,
    over: false,
    plateEls: [],
    screwEls: {},
    boxSig: '',
    traySig: '',
    combo: 0,
    comboAt: 0,
    endedAt: 0
  };

  var board = $('board'), boxes = $('boxes'), tray = $('tray');
  var plateLayer = null, screwLayer = null;

  /* ---------------------------------------------------------------- 소리 */
  var AC = null;
  function ac() {
    if (!save.sound) return null;
    if (!AC) {
      try {
        var C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        AC = new C();
      } catch (e) { return null; }
    }
    if (AC.state === 'suspended') { try { AC.resume(); } catch (e) { /* 무시 */ } }
    return AC;
  }
  function tone(freq, dur, type, vol, delay, toFreq) {
    var c = ac(); if (!c) return;
    var t0 = c.currentTime + (delay || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'triangle';
    o.frequency.setValueAtTime(freq, t0);
    if (toFreq) o.frequency.exponentialRampToValueAtTime(Math.max(30, toFreq), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol || 0.06, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function sfx(name, color) {
    if (!save.sound) return;
    var idx = S.COLORS.indexOf(color);
    var base = [520, 600, 470, 560, 640][idx >= 0 ? idx : 0];
    switch (name) {
      case 'tap':
        tone(base, 0.08, 'triangle', 0.05);
        tone(base * 1.5, 0.05, 'sine', 0.025, 0.01);
        break;
      case 'box':
        tone(700, 0.1, 'sine', 0.06); tone(920, 0.12, 'sine', 0.05, 0.07); tone(1160, 0.16, 'sine', 0.04, 0.14);
        break;
      case 'fall':
        tone(170, 0.22, 'sine', 0.075, 0, 62);
        break;
      case 'win':
        [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.24, 'triangle', 0.06, i * 0.085); });
        break;
      case 'fail':
        tone(300, 0.18, 'sawtooth', 0.045, 0, 170); tone(210, 0.26, 'sawtooth', 0.04, 0.13, 110);
        break;
      case 'no':
        tone(200, 0.09, 'square', 0.035, 0, 150);
        break;
      case 'booster':
        tone(420, 0.08, 'square', 0.04); tone(640, 0.1, 'square', 0.04, 0.06);
        break;
    }
  }

  /* ---------------------------------------------------------------- 화면 */
  function show(name) {
    ['home', 'stages', 'game'].forEach(function (n) {
      var el = $('screen-' + n);
      if (el) el.classList.toggle('is-active', n === name);
    });
    if (name === 'home') renderHome();
    if (name === 'stages') renderStages();
  }

  function renderHome() {
    var cleared = 0, st = 0;
    for (var k in save.stars) if (save.stars.hasOwnProperty(k)) {
      cleared++; st += save.stars[k] | 0;
    }
    $('home-cleared').textContent = cleared;
    $('home-stars').textContent = st;
    $('home-coins').textContent = save.coins;
    $('home-level').textContent = save.endless + 1;
    document.body.classList.toggle('muted', !save.sound);
  }

  function maxUnlocked() {
    var max = 1, k;
    for (k in save.stars) if (save.stars.hasOwnProperty(k)) {
      var n = parseInt(k, 10) || 0;
      if (save.stars[k] >= 1 && n + 1 > max) max = n + 1;
    }
    return Math.min(30, max);
  }

  function renderStages() {
    var grid = $('stage-grid');
    var cleared = 0;
    for (var k in save.stars) if (save.stars.hasOwnProperty(k)) cleared++;
    $('stage-cleared').textContent = cleared;
    var open = maxUnlocked(), html = '';
    for (var i = 1; i <= 30; i++) {
      var stars = save.stars[String(i)] | 0;
      var locked = i > open;
      var cls = 'stage-cell' + (locked ? ' locked' : '') + (stars ? ' cleared' : '');
      var starsTxt = '';
      for (var s = 0; s < 3; s++) starsTxt += (s < stars ? '★' : '☆');
      html += '<button class="' + cls + '" type="button" data-stage="' + i + '"' +
        (locked ? ' aria-disabled="true"' : '') + '>' +
        '<span class="st-n">' + i + '</span>' +
        '<span class="st-stars">' + (locked ? '' : starsTxt) + '</span></button>';
    }
    grid.innerHTML = html;
    grid.querySelectorAll('.stage-cell').forEach(function (b) {
      b.addEventListener('click', function () {
        var n = parseInt(b.getAttribute('data-stage'), 10);
        if (n > maxUnlocked()) { toast('앞 스테이지를 먼저 클리어해 주세요'); sfx('no'); return; }
        startStage(n);
      });
    });
  }

  /* ---------------------------------------------------------------- 시작 */
  function startStage(no) {
    var stage = S.STAGES[no - 1];
    if (!stage) return;
    begin(stage, 'stage', no, 1);
  }

  function startEndless(level) {
    var seed = (Math.floor(Math.random() * 900000000) + 1000) % 2147483647;
    var stage = S.gen(level, seed);
    if (!stage) {
      toast('새 판을 만드는 중이에요, 다시 눌러 주세요');
      return;
    }
    stage.no = 0;
    stage.name = '무한 Lv.' + level;
    stage.tip = '';
    begin(stage, 'endless', 0, level);
  }

  function begin(stage, mode, no, level) {
    G.mode = mode; G.no = no; G.level = level;
    G.stage = stage;
    G.P = S.prep(stage);
    G.st = S.initial(G.P.n, G.P.nb);
    G.cap = S.TRAY;
    G.moves = 0; G.over = false; G.lock = false; G.hammerMode = false;
    G.usedUndo = false; G.usedBooster = false;
    G.undo = [];
    G.free = { hole: FREE.hole, hammer: FREE.hammer, undo: FREE.undo };
    G.boxSig = ''; G.traySig = '';
    G.combo = 0; G.comboAt = 0;
    resetBoardDOM();
    show('game');
    setHammerMode(false);
    render();
    layout();
    requestAnimationFrame(layout);
  }

  function resetBoardDOM() {
    board.innerHTML = '';
    plateLayer = document.createElement('div');
    plateLayer.className = 'plates';
    screwLayer = document.createElement('div');
    screwLayer.className = 'screws';
    board.appendChild(plateLayer);
    board.appendChild(screwLayer);
    G.plateEls = [];
    G.screwEls = {};
    G.boxSig = ''; G.traySig = '';
  }

  function restart() {
    if (!G.stage) return;
    begin(G.stage, G.mode, G.no, G.level);
  }

  /* ---------------------------------------------------------------- 보드 */
  function createPlate(pi) {
    var p = G.P.plates[pi];
    var el = document.createElement('div');
    el.className = 'plate appear';
    el.setAttribute('data-p', pi);
    el.style.setProperty('--i', pi);
    el.style.setProperty('--tint', 'var(--t-' + p.tint + ')');
    el.style.setProperty('--tint-b', 'var(--t-' + p.tint + '-b)');
    el.style.left = 'calc(' + p.x + ' * var(--cell) + 2px)';
    el.style.top = 'calc(' + p.y + ' * var(--cell) + 2px)';
    el.style.width = 'calc(' + p.w + ' * var(--cell) - 4px)';
    el.style.height = 'calc(' + p.h + ' * var(--cell) - 4px)';
    el.style.zIndex = String(10 + pi);
    el.addEventListener('click', function (ev) {
      if (G.hammerMode) { ev.stopPropagation(); doHammer(pi); }
    });
    return el;
  }

  function createScrew(i) {
    var p = G.P.screws[i];
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'screw';
    b.setAttribute('data-s', i);
    b.setAttribute('aria-label', (COLOR_KO[p.color] || p.color) + ' 나사');
    b.style.setProperty('--c', 'var(--' + p.color + ')');
    b.style.setProperty('--l', 'var(--' + p.color + '-l)');
    b.style.setProperty('--d', 'var(--' + p.color + '-d)');
    b.style.left = 'calc(' + (p.x + 0.5) + ' * var(--cell))';
    b.style.top = 'calc(' + (p.y + 0.5) + ' * var(--cell))';
    b.style.setProperty('--pz', p.p);
    b.innerHTML = '<span class="slot"></span>';
    b.addEventListener('click', function (ev) {
      ev.stopPropagation();
      onTap(i);
    });
    return b;
  }

  function syncBoard() {
    var P = G.P, mask = G.st.mask, pi, i, k;
    for (pi = 0; pi < P.plates.length; pi++) {
      var alive = (mask & P.pmask[pi]) !== 0;
      var el = G.plateEls[pi];
      if (!alive) {
        if (el && el.parentNode && !el.classList.contains('falling')) {
          el.classList.add('falling');
          (function (e) {
            setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, 720);
          })(el);
        }
        G.plateEls[pi] = null;
      } else if (!el || !el.parentNode) {
        el = createPlate(pi);
        plateLayer.appendChild(el);
        G.plateEls[pi] = el;
      }
      var list = P.plates[pi].screws;
      for (k = 0; k < list.length; k++) {
        i = list[k];
        var se = G.screwEls[i];
        if (!((mask >> i) & 1)) {
          if (se) {
            if (se.parentNode) se.parentNode.removeChild(se);
            delete G.screwEls[i];
          }
          continue;
        }
        if (!se || !se.parentNode) {
          se = createScrew(i);
          screwLayer.appendChild(se);
          G.screwEls[i] = se;
        }
        var cov = S.covered(P, mask, i);
        if (cov !== se.classList.contains('locked')) se.classList.toggle('locked', cov);
      }
    }
  }

  /* ---------------------------------------------------------------- 상자 */
  function boxesHtml() {
    var P = G.P, st = G.st, out = [];
    if (st.idx >= P.nb) {
      return '<div class="box box-empty">모든 상자를 채웠어요</div>';
    }
    for (var k = 0; k < 2; k++) {
      var idx = st.idx + k;
      if (idx >= P.nb) break;
      var c = P.boxes[idx].color;
      var filled = st.fills[idx];
      var cls = 'box ' + (k === 0 ? 'is-active is-open' : 'is-next');
      var slots = '';
      for (var j = 0; j < S.BOX; j++) {
        slots += '<i class="bs' + (j < filled ? ' filled' : '') + '"' +
          (j < filled ? ' style="--c:var(--' + c + ');--l:var(--' + c + '-l);--d:var(--' + c + '-d)"' : '') + '></i>';
      }
      out.push('<div class="' + cls + '" data-color="' + c + '" style="--c:var(--' + c + ');--glow:' +
        rgba(COLOR_HEX[c], 0.22) + '">' +
        '<div class="box-cap"><span class="dot"></span><span>' + COLOR_KO[c] + '</span>' +
        '<span class="cap-tag">' + (k === 0 ? '지금' : '다음') + '</span></div>' +
        '<div class="box-slots">' + slots + '</div></div>');
    }
    return out.join('');
  }

  function renderBoxes() {
    var sig = G.st.idx + ':' + G.st.fills.join(',') + ':' + G.P.nb;
    if (sig === G.boxSig) return;
    var first = G.boxSig === '';
    G.boxSig = sig;
    boxes.innerHTML = boxesHtml();
    if (!first) {
      var act = boxes.querySelector('.box.is-active');
      if (act) { act.classList.add('is-open'); }
    }
  }

  function renderTray() {
    var trayArr = G.st.tray;
    var sig = G.cap + ':' + trayArr.join(',');
    if (sig === G.traySig) return;
    G.traySig = sig;
    var html = '';
    for (var k = 0; k < G.cap; k++) {
      var c = trayArr[k];
      html += '<i class="hole' + (c ? ' filled' : '') + '" data-i="' + k + '"' +
        (c ? ' style="--c:var(--' + c + ');--l:var(--' + c + '-l);--d:var(--' + c + '-d)"' : '') + '></i>';
    }
    tray.innerHTML = html;
    $('tray-count').textContent = trayArr.length + '/' + G.cap;
  }

  function renderDock() {
    $('badge-hole').textContent = G.free.hole > 0 ? G.free.hole : COST.hole;
    $('badge-hole').classList.toggle('buy', G.free.hole <= 0);
    $('badge-hammer').textContent = G.free.hammer > 0 ? G.free.hammer : COST.hammer;
    $('badge-hammer').classList.toggle('buy', G.free.hammer <= 0);
    $('badge-undo').textContent = G.free.undo > 0 ? G.free.undo : COST.undo;
    if (G.free.undo <= 0) {
      $('badge-undo').textContent = G.undo.length ? COST.undo : 0;
      $('badge-undo').classList.toggle('buy', G.undo.length > 0);
    } else {
      $('badge-undo').classList.remove('buy');
    }
    $('btn-undo').classList.toggle('is-off', !G.undo.length);
  }

  function render() {
    var P = G.P;
    var title = G.mode === 'stage'
      ? ('스테이지 ' + G.no + ' · ' + (G.stage.name || ''))
      : ('무한 챌린지 · Lv.' + G.level);
    $('hud-title').textContent = title;
    var left = 0, m = G.st.mask;
    while (m) { left += m & 1; m >>>= 1; }
    $('hud-sub').textContent = '나사 ' + P.n + '개 · 남은 ' + left + '개';
    $('hud-coins').textContent = save.coins;
    renderBoxes();
    renderTray();
    renderDock();
    syncBoard();
  }

  /* ---------------------------------------------------------------- 크기 */
  function layout() {
    var wrap = $('board-wrap');
    if (!wrap || !wrap.clientWidth) return;
    var availW = wrap.clientWidth - 26;
    var availH = wrap.clientHeight - 12;
    var cell = Math.min(availW / S.COLS, availH / S.ROWS);
    cell = Math.max(24, Math.floor(cell * 100) / 100);
    board.style.setProperty('--cell', cell + 'px');
    board.style.width = (cell * S.COLS + 8) + 'px';
    board.style.height = (cell * S.ROWS + 8) + 'px';
    document.documentElement.style.setProperty('--cell', cell + 'px');
  }
  window.addEventListener('resize', function () { layout(); });
  window.addEventListener('orientationchange', function () { setTimeout(layout, 120); });

  /* ---------------------------------------------------------------- 조작 */
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, 1500);
  }

  function pushUndo() {
    G.undo.push({ st: { mask: G.st.mask, idx: G.st.idx, fills: G.st.fills.slice(), tray: G.st.tray.slice() }, cap: G.cap });
    if (G.undo.length > 60) G.undo.shift();
  }

  function flyScrew(rect, color, targetRect) {
    if (!rect || !targetRect) return;
    var b = board.getBoundingClientRect();
    var cl = document.createElement('div');
    cl.className = 'screw flying';
    cl.style.left = (rect.left - b.left + rect.width / 2) + 'px';
    cl.style.top = (rect.top - b.top + rect.height / 2) + 'px';
    cl.style.width = rect.width + 'px';
    cl.style.height = rect.height + 'px';
    cl.style.setProperty('--c', 'var(--' + color + ')');
    cl.style.setProperty('--l', 'var(--' + color + '-l)');
    cl.style.setProperty('--d', 'var(--' + color + '-d)');
    cl.innerHTML = '<span class="slot"></span>';
    board.appendChild(cl);
    cl.getBoundingClientRect();
    var cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    var tx = targetRect.left + targetRect.width / 2, ty = targetRect.top + targetRect.height / 2;
    cl.style.setProperty('--dx', (tx - cx) + 'px');
    cl.style.setProperty('--dy', (ty - cy) + 'px');
    requestAnimationFrame(function () { cl.classList.add('go'); });
    setTimeout(function () { if (cl.parentNode) cl.parentNode.removeChild(cl); }, 420);
  }

  function onTap(i) {
    if (G.lock || G.over || G.hammerMode) return;
    var P = G.P;
    if (!((G.st.mask >> i) & 1)) return;
    if (S.covered(P, G.st.mask, i)) { toast('위 판재가 덮고 있어요'); sfx('no'); return; }
    var res = S.step(P, G.st, i, G.cap);
    if (!res) {
      sfx('no');
      toast('임시 홀이 가득 찼어요');
      return;
    }
    var el = G.screwEls[i];
    var rect = el ? el.getBoundingClientRect() : null;
    var targetRect = null;
    var color = P.colors[i];
    if (res.where.to === 'box') {
      var ae = boxes.querySelector('.box.is-active');
      if (ae) targetRect = ae.getBoundingClientRect();
    } else {
      var he = tray.querySelector('.hole[data-i="' + res.where.slot + '"]');
      if (he) targetRect = he.getBoundingClientRect();
    }

    pushUndo();
    G.moves++;
    var beforeIdx = G.st.idx, beforeMask = G.st.mask;
    G.st = res.state;
    render();
    flyScrew(rect, color, targetRect);
    sfx('tap', color);
    var closed = G.st.idx - beforeIdx;
    if (closed > 0) {
      sfx('box', color);
      var now = Date.now();
      G.combo = (now - G.comboAt < 5000) ? G.combo + closed : closed;
      G.comboAt = now;
      if (G.combo >= 2) {
        toast('콤보 ×' + G.combo + ' · 상자 ' + closed + '개 완성!');
        tone(880 + Math.min(G.combo, 6) * 90, 0.12, 'sine', 0.05, 0.02);
      }
    }
    if (plateJustFell(beforeMask, G.st.mask)) sfx('fall');
    checkEnd();
  }

  function plateJustFell(beforeMask, afterMask) {
    var P = G.P;
    for (var pi = 0; pi < P.plates.length; pi++) {
      if ((beforeMask & P.pmask[pi]) !== 0 && (afterMask & P.pmask[pi]) === 0) return true;
    }
    return false;
  }

  function checkEnd() {
    var stt = S.status(G.P, G.st, G.cap);
    if (stt === 'win') { G.lock = true; setTimeout(finishWin, 520); }
    else if (stt === 'stuck') { G.lock = true; setTimeout(finishFail, 460); }
  }

  /* ---------------------------------------------------------------- 부스터 */
  function setHammerMode(on) {
    G.hammerMode = on;
    document.body.classList.toggle('hammering', on);
    if (on) toast('떼어 낼 판재를 골라 주세요');
  }

  function spend(kind) {
    if (G.free[kind] > 0) { G.free[kind]--; return true; }
    if (save.coins >= COST[kind]) {
      save.coins -= COST[kind];
      saveNow();
      return true;
    }
    return false;
  }

  function useHole() {
    if (G.lock || G.over) return;
    if (G.cap >= 6) { toast('임시 홀은 6칸까지예요'); return; }
    if (!spend('hole')) { toast('코인이 ' + COST.hole + '개 필요해요'); sfx('no'); return; }
    pushUndo();
    G.cap++;
    G.usedBooster = true;
    G.traySig = '';
    sfx('booster');
    toast('임시 홀 +1칸');
    render();
  }

  function doHammer(pi) {
    if (!G.hammerMode) return;
    if (G.over) return;
    var res = S.hammer(G.P, G.st, pi, G.cap);
    if (!res) { toast('이 판재는 지금 뗄 수 없어요'); sfx('no'); return; }
    if (!spend('hammer')) { toast('코인이 ' + COST.hammer + '개 필요해요'); sfx('no'); setHammerMode(false); return; }
    pushUndo();
    G.usedBooster = true;
    var beforeMask = G.st.mask;
    G.st = res;
    setHammerMode(false);
    render();
    sfx('fall');
    sfx('booster');
    if (plateJustFell(beforeMask, G.st.mask)) toast('판재를 떼어 냈어요!');
    checkEnd();
  }

  function useUndo() {
    if (G.lock || G.over) return;
    if (!G.undo.length) { toast('되돌릴 수가 없어요'); sfx('no'); return; }
    if (!spend('undo')) { toast('코인이 ' + COST.undo + '개 필요해요'); sfx('no'); return; }
    var snap = G.undo.pop();
    G.st = snap.st;
    G.cap = snap.cap;
    G.usedUndo = true;
    G.traySig = ''; G.boxSig = '';
    sfx('booster');
    render();
  }

  /* ---------------------------------------------------------------- 패널 */
  function panel(html) {
    $('panel').innerHTML = html;
    $('overlay').hidden = false;
  }
  function closePanel() { $('overlay').hidden = true; }

  function starsHtml(n) {
    var s = '';
    for (var i = 0; i < 3; i++) s += '<span class="' + (i < n ? '' : 'off') + '">★</span>';
    return s;
  }

  function finishWin() {
    if (G.over) return;
    G.over = true;
    var stars = (!G.usedUndo && !G.usedBooster) ? 3 : ((G.usedUndo && !G.usedBooster) ? 2 : 1);
    var isStage = G.mode === 'stage';
    var coins, first = false;
    if (isStage) {
      var key = String(G.no);
      first = !(save.stars[key] >= 1);
      save.stars[key] = Math.max(save.stars[key] | 0, stars);
      coins = first ? 10 + stars * 5 : 3;
    } else {
      first = G.level > save.endless;
      save.endless = Math.max(save.endless, G.level);
      coins = first ? 12 + stars * 4 : 4;
    }
    save.coins += coins;
    saveNow();
    sfx('win');
    var nextBtn = isStage
      ? (G.no < 30 ? '<button class="pbtn" data-act="next" type="button">다음 스테이지</button>'
        : '<button class="pbtn" data-act="next" type="button">스테이지 목록</button>')
      : '<button class="pbtn" data-act="next" type="button">다음 레벨 (Lv.' + (G.level + 1) + ')</button>';
    panel(
      '<h3>' + (isStage ? '클리어!' : '무한 Lv.' + G.level + ' 클리어!') + '</h3>' +
      '<div class="p-stars">' + starsHtml(stars) + '</div>' +
      '<p class="p-sub">' + (stars === 3 ? '완벽해요! 부스터 없이 다 풀었어요.'
        : stars === 2 ? '되돌리기만 썼어요. 다음엔 ★3에 도전!'
          : '부스터를 썼어요. 부스터 없이도 풀 수 있어요.') + '</p>' +
      '<div class="p-rows"><div><span>나사</span><b>' + G.P.n + '개</b></div>' +
      '<div><span>코인</span><b>+' + coins + ' (총 ' + save.coins + ')</b></div></div>' +
      '<div class="p-btns">' + nextBtn +
      '<button class="pbtn ghost" data-act="again" type="button">다시 풀기</button>' +
      '<button class="pbtn ghost" data-act="home" type="button">홈으로</button></div>'
    );
    $('panel').querySelectorAll('button[data-act]').forEach(function (b) {
      b.addEventListener('click', function () {
        var act = b.getAttribute('data-act');
        closePanel();
        if (act === 'next') {
          if (isStage) { if (G.no < 30) startStage(G.no + 1); else show('stages'); }
          else startEndless(G.level + 1);
        } else if (act === 'again') restart();
        else show('home');
      });
    });
  }

  function finishFail() {
    if (G.over) return;
    G.over = true;
    sfx('fail');
    var canUndo = G.undo.length > 0;
    panel(
      '<h3>임시 홀이 가득 찼어요</h3>' +
      '<p class="p-sub">대기 홀 5칸이 다 찼는데 지금 상자(' +
      COLOR_KO[G.P.boxes[Math.min(G.st.idx, G.P.nb - 1)].color] + ') 색 나사를 누를 수 없어요.<br>' +
      '되돌리거나 다시 시작해 보세요.</p>' +
      '<div class="p-rows"><div><span>진행</span><b>남은 나사 ' + countBits(G.st.mask) + '개</b></div>' +
      '<div><span>임시 홀</span><b>' + G.st.tray.length + ' / ' + G.cap + '</b></div></div>' +
      '<div class="p-btns">' +
      (canUndo ? '<button class="pbtn" data-act="undo" type="button">한 수 되돌리기</button>' : '') +
      '<button class="pbtn ghost" data-act="again" type="button">다시 풀기</button>' +
      '<button class="pbtn ghost" data-act="home" type="button">홈으로</button></div>'
    );
    $('panel').querySelectorAll('button[data-act]').forEach(function (b) {
      b.addEventListener('click', function () {
        var act = b.getAttribute('data-act');
        closePanel();
        if (act === 'undo') {
          G.over = false; G.lock = false;
          var snap = G.undo.pop();
          if (snap) { G.st = snap.st; G.cap = snap.cap; G.traySig = ''; G.boxSig = ''; render(); }
        } else if (act === 'again') restart();
        else show('home');
      });
    });
  }

  function countBits(m) { var n = 0; while (m) { n += m & 1; m >>>= 1; } return n; }

  function helpPanel() {
    panel(
      '<h3>게임 방법</h3>' +
      '<p class="p-sub">겹친 판재의 나사를 톡톡 눌러 색 상자에 담으세요.</p>' +
      '<ul>' +
      '<li>나사 색이 <b>지금 열린 상자</b>와 같으면 상자에 <b>쏙</b> 들어가요.</li>' +
      '<li>다른 색이면 <b>임시 홀</b>(5칸)에 잠깐 보관돼요. 상자가 열리면 알아서 날아가요.</li>' +
      '<li>임시 홀이 <b>가득</b> 차면 더 못 눌러요 — 순서가 중요해요!</li>' +
      '<li>판재의 나사를 <b>모두</b> 빼면 판재가 <b>툭</b> 떨어지며 아래층이 드러나요.</li>' +
      '<li>위 판재가 덮은 나사는 <b>흐리게</b> 보이고 누를 수 없어요.</li>' +
      '<li>부스터: <b>홀 +1</b> · <b>망치</b>(판재 하나 제거) · <b>되돌리기</b>.</li>' +
      '</ul>' +
      '<div class="p-btns"><button class="pbtn" data-act="close" type="button">알겠어요</button></div>'
    );
    $('panel').querySelector('button[data-act="close"]').addEventListener('click', closePanel);
  }

  /* ---------------------------------------------------------------- 이벤트 */
  $('btn-help').addEventListener('click', helpPanel);
  $('btn-stages').addEventListener('click', function () { show('stages'); });
  $('btn-back-home').addEventListener('click', function () { show('home'); });
  $('btn-endless').addEventListener('click', function () {
    startEndless(Math.max(1, save.endless + 1));
  });
  $('btn-home').addEventListener('click', function () {
    if (G.over || countBits(G.st.mask) === 0) { show('home'); return; }
    show('home');
  });
  $('btn-reset').addEventListener('click', function () { restart(); });
  $('btn-undo').addEventListener('click', useUndo);
  $('btn-hole').addEventListener('click', useHole);
  $('btn-hammer').addEventListener('click', function () {
    if (G.lock || G.over) return;
    if (!G.hammerMode) {
      if (G.free.hammer <= 0 && save.coins < COST.hammer) { toast('코인이 ' + COST.hammer + '개 필요해요'); sfx('no'); return; }
      setHammerMode(true);
    } else setHammerMode(false);
  });
  $('overlay').addEventListener('click', function (ev) {
    if (ev.target === $('overlay') && G.over === false) closePanel();
  });
  function toggleSound() {
    save.sound = !save.sound;
    saveNow();
    document.body.classList.toggle('muted', !save.sound);
    if (save.sound) sfx('tap', 'red');
  }
  $('btn-sound').addEventListener('click', toggleSound);
  $('btn-sound-home').addEventListener('click', toggleSound);
  document.addEventListener('pointerdown', function once() {
    ac();
    document.removeEventListener('pointerdown', once);
  });

  /* ---------------------------------------------------------------- 테스트 훅 */
  window.SCREW_TEST = {
    state: function () {
      return {
        mode: G.mode, no: G.no, level: G.level, cap: G.cap,
        mask: G.st.mask, idx: G.st.idx, fills: G.st.fills.slice(), tray: G.st.tray.slice(),
        moves: G.moves, over: G.over, lock: G.lock, undone: G.undo.length,
        free: { hole: G.free.hole, hammer: G.free.hammer, undo: G.free.undo },
        coins: save.coins, sound: save.sound, hammerMode: G.hammerMode
      };
    },
    save: function () { return JSON.parse(JSON.stringify(save)); },
    start: function (no) { startStage(no); },
    startLevel: function (lv) { startEndless(lv); },
    load: function (stageObj) { begin(stageObj, 'stage', 0, 1); },
    tap: function (i) { onTap(i); },
    tappable: function () { return S.tappable(G.P, G.st.mask); },
    covered: function (i) { return S.covered(G.P, G.st.mask, i); },
    screwCount: function () { return Object.keys(G.screwEls).length; },
    plateCount: function () { return board.querySelectorAll('.plate:not(.falling)').length; },
    solve: function () { return S.solve(G.stage); },
    trayPeak: function () { var r = S.solve(G.stage); return S.trayPeak(G.stage, r.path); },
    panelText: function () { return $('panel').innerText || ''; },
    panelOpen: function () { return !$('overlay').hidden; },
    closePanel: closePanel,
    layout: function () {
      function box(sel) { var e = document.querySelector(sel); var b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, right: b.right, bottom: b.bottom }; }
      var cs = getComputedStyle(board);
      return {
        win: { w: window.innerWidth, h: window.innerHeight },
        doc: { w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight },
        bodyW: document.body.scrollWidth, bodyH: document.body.scrollHeight,
        boxes: box('#boxes'), tray: box('#tray'), board: box('#board'), dock: box('.dock'),
        cell: parseFloat(cs.getPropertyValue('--cell')) || 0, screwEls: board.querySelectorAll('.screw').length
      };
    },
    select: function (no) { show('stages'); },
    screen: function () {
      return ['home', 'stages', 'game'].filter(function (n) { return $('screen-' + n).classList.contains('is-active'); })[0];
    },
    clearSave: function () { save = { stars: {}, endless: 0, coins: 0, sound: true }; saveNow(); renderHome(); },
    setAudio: function (on) { save.sound = !!on; saveNow(); document.body.classList.toggle('muted', !save.sound); },
    setCoins: function (n) { save.coins = n | 0; saveNow(); renderHome(); if (G.P) render(); },
    restart: restart,
    home: function () { show('home'); },
    stages: function () { show('stages'); }
  };

  /* ---------------------------------------------------------------- 시작 */
  document.body.classList.toggle('muted', !save.sound);
  renderHome();
  layout();
})();
