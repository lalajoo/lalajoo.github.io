/* ============================================================================
   블럭 톡톡 1010 · BLOCK TOK 1010 — 화면 · 드래그 · 소리
   core.js 의 상태를 그리기만 한다. 규칙은 전부 core.js 안에 있다.
   ========================================================================== */
(function () {
  'use strict';

  var C = window.BLOCK_CORE;
  var T = C.TUNING;
  var SAVE_KEY = T.saveKey;

  function $(id) { return document.getElementById(id); }
  function num(n) { return String(Math.floor(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function colorOf(v) {
    if (v === T.gemValue) return '#9fdcee';
    if (v >= 1 && v <= T.colors.length) return T.colors[v - 1];
    return T.colors[0];
  }

  var el = {};
  var state = {
    save: null,
    game: null,
    screen: 'home',
    cell: 34,
    mini: 14,
    selected: -1,
    drag: null,
    bombArmed: false,
    settled: null,
    paused: false,
    cellEls: [],
    resultTimer: null
  };

  /* ------------------------------------------------------------------ 소리 */
  var Sfx = (function () {
    var ctx = null;
    var muted = false;

    function ensure() {
      if (muted) return null;
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { ctx = new AC(); } catch (e) { return null; }
      }
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
      return ctx;
    }

    function tone(freq, dur, type, vol, delay, glideTo) {
      var c = ensure();
      if (!c) return;
      var t0 = c.currentTime + (delay || 0);
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (glideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, glideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.1, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(c.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.03);
    }

    function noise(dur, vol, delay, cutoff) {
      var c = ensure();
      if (!c) return;
      var t0 = c.currentTime + (delay || 0);
      var len = Math.max(1, Math.floor(c.sampleRate * dur));
      var buf = c.createBuffer(1, len, c.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      var src = c.createBufferSource();
      src.buffer = buf;
      var flt = c.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = cutoff || 900;
      flt.Q.value = 1.1;
      var g = c.createGain();
      g.gain.setValueAtTime(vol || 0.12, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(flt); flt.connect(g); g.connect(c.destination);
      src.start(t0);
    }

    return {
      unlock: function () { ensure(); },
      setMuted: function (v) { muted = !!v; },
      isMuted: function () { return muted; },
      tok: function () {
        noise(0.045, 0.09, 0, 1500);
        tone(330, 0.09, 'sine', 0.11, 0, 190);
      },
      clear: function (n, combo) {
        var notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
        var cnt = clamp(n + 1, 2, 5);
        for (var i = 0; i < cnt; i++) {
          tone(notes[i] * (1 + 0.04 * Math.floor(i / 5)), 0.19, 'triangle', 0.085, i * 0.055);
        }
        if (combo >= 2) tone(392 * Math.pow(1.0595, combo), 0.14, 'square', 0.045, 0.16);
      },
      combo: function (c) { tone(523.25 * Math.pow(1.0595, Math.min(8, c)), 0.12, 'square', 0.042); },
      gem: function () { tone(1046.5, 0.09, 'sine', 0.08); tone(1568, 0.13, 'sine', 0.06, 0.06); },
      boom: function () { noise(0.36, 0.2, 0, 260); tone(96, 0.32, 'sawtooth', 0.11, 0, 38); },
      over: function () { tone(392, 0.22, 'triangle', 0.1); tone(311, 0.24, 'triangle', 0.09, 0.15); tone(233, 0.4, 'triangle', 0.09, 0.3); },
      win: function () { var a = [523.25, 659.25, 783.99, 1046.5]; for (var i = 0; i < a.length; i++) tone(a[i], 0.26, 'triangle', 0.095, i * 0.1); },
      tap: function () { tone(660, 0.05, 'sine', 0.05); }
    };
  })();

  /* ------------------------------------------------------------- 저장/홈 */
  function loadSave() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { raw = null; }
    return C.normalizeSave(raw);
  }

  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state.save)); } catch (e) { /* 저장 불가 */ }
  }

  function applyMute() {
    var muted = !!state.save.muted;
    Sfx.setMuted(muted);
    var icons = document.querySelectorAll('[data-sound-icon]');
    for (var i = 0; i < icons.length; i++) icons[i].textContent = muted ? '🔇' : '🔊';
  }

  function toggleMute() {
    state.save.muted = !state.save.muted;
    applyMute();
    persist();
    if (!state.save.muted) Sfx.tap();
  }

  function renderHome() {
    var sv = state.save;
    var stage = clamp(sv.stage, 1, T.stageCount);
    var cleared = sv.bestStage;
    var done = cleared >= T.stageCount;
    $('adv-label').textContent = sv.played === 0 ? '시작하기' : (done ? '다시 도전' : '이어하기');
    $('adv-note').textContent = 'STAGE ' + (done ? 1 : stage);
    $('classic-best').textContent = '최고 ' + num(sv.classicBest);
    $('home-progress').textContent = cleared + ' / ' + T.stageCount;
    $('home-stage').textContent = done ? '완주!' : 'STAGE ' + stage;
    $('home-best-score').textContent = num(sv.bestScore);
    $('home-best-lines').textContent = num(sv.classicLines);
  }

  function renderSelect() {
    var sv = state.save;
    var grid = $('select-grid');
    grid.innerHTML = '';
    for (var n = 1; n <= T.stageCount; n++) {
      var cfg = C.stageConfig(n);
      var unlocked = n <= sv.bestStage + 1;
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'stage-card';
      card.dataset.stage = String(n);
      if (n <= sv.bestStage) card.classList.add('done');
      if (!unlocked) card.classList.add('locked');
      if (n === sv.stage && unlocked) card.classList.add('current');
      var ico = '';
      if (cfg.goal.ice) ico = '❄';
      else if (cfg.goal.gems) ico = '💎';
      else ico = '🎯';
      card.innerHTML = (unlocked ? '<span class="goal-ico">' + ico + '</span>' : '<span class="goal-ico">🔒</span>') +
        '<b>' + n + '</b>' +
        '<small>' + (cfg.goal.score ? num(cfg.goal.score) + '점' : (cfg.goal.ice ? '얼음 ' + cfg.goal.ice : '보석 ' + cfg.goal.gems)) + '</small>';
      grid.appendChild(card);
    }
    $('select-progress').textContent = sv.bestStage + ' / ' + T.stageCount;
  }

  function showScreen(name) {
    state.screen = name;
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) screens[i].classList.remove('is-active');
    var target = $('screen-' + name);
    if (target) target.classList.add('is-active');
    if (name === 'play') {
      layout();
    }
  }

  /* ------------------------------------------------------------ 게임 시작 */
  function seedFor(n) {
    return ((Date.now() & 0x7fffffff) ^ (n * 7919)) >>> 0 || 1;
  }

  function startStage(n, seed) {
    n = clamp(Math.floor(n) || 1, 1, T.stageCount);
    state.game = C.newRun({ mode: 'stage', stage: n, seed: seed || seedFor(n) });
    afterStart();
  }

  function startClassic(seed) {
    state.game = C.newRun({ mode: 'classic', seed: seed || seedFor(11) });
    afterStart();
  }

  function afterStart() {
    state.selected = -1;
    state.drag = null;
    state.bombArmed = false;
    state.settled = null;
    state.paused = false;
    if (state.resultTimer) { clearTimeout(state.resultTimer); state.resultTimer = null; }
    hidePanel();
    buildBoard();
    showScreen('play');
    renderAll();
    layout();
    var g = state.game;
    $('boost-row').hidden = g.mode !== 'classic';
    $('stage-only-row').hidden = g.mode === 'classic';
    el.tray.style.setProperty('--mini', state.mini + 'px');
    updateTip(g.mode === 'classic' ? '블록을 끌어다 놓으세요' : '목표를 채우면 클리어!');
    Sfx.unlock();
  }

  function buildBoard() {
    var g = state.game;
    var board = $('board');
    board.innerHTML = '';
    board.style.setProperty('--cols', g.cols);
    board.style.setProperty('--rows', g.rows);
    state.cellEls = [];
    for (var i = 0; i < g.cols * g.rows; i++) {
      var d = document.createElement('div');
      d.className = 'cell';
      d.dataset.r = String(Math.floor(i / g.cols));
      d.dataset.c = String(i % g.cols);
      d.dataset.idx = String(i);
      board.appendChild(d);
      state.cellEls.push(d);
    }
  }

  function layout() {
    var g = state.game;
    if (!g || state.screen !== 'play') return;
    var area = el.boardArea.getBoundingClientRect();
    var availW = Math.max(140, area.width);
    var availH = Math.max(140, area.height - 6);
    var pitchW = (availW - 14) / g.cols;
    var pitchH = (availH - 14) / g.rows;
    var cell = Math.floor(Math.min(pitchW, pitchH) - 2);
    cell = clamp(cell, 13, 46);
    state.cell = cell;
    document.documentElement.style.setProperty('--cell', cell + 'px');
    el.board.style.setProperty('--cols', g.cols);
    el.board.style.setProperty('--rows', g.rows);
    var mini = clamp(Math.floor((availW / 3 - 24) / 5), 9, 16);
    state.mini = mini;
    el.tray.style.setProperty('--mini', mini + 'px');
    renderTray();
  }

  /* ------------------------------------------------------------- 그리기 */
  function renderAll() {
    renderBoard();
    renderTray();
    renderHud();
    renderGoalChips();
    renderBoosts();
  }

  function renderBoard(opts) {
    var g = state.game;
    if (!g) return;
    opts = opts || {};
    var clearing = {};
    var placed = {};
    var i;
    for (i = 0; i < (opts.clearing || []).length; i++) {
      var c = opts.clearing[i];
      clearing[c.idx] = { color: c.color, delay: Math.min(i * 12, 180) };
    }
    for (i = 0; i < (opts.placed || []).length; i++) placed[opts.placed[i]] = 1;
    for (i = 0; i < state.cellEls.length; i++) {
      var d = state.cellEls[i];
      var v = g.board[i];
      var ic = g.ice[i];
      d.className = 'cell';
      d.style.removeProperty('--blk');
      d.style.animationDelay = '';
      if (clearing[i]) {
        d.classList.add('on', 'clearing');
        d.style.setProperty('--blk', colorOf(clearing[i].color));
        d.style.animationDelay = clearing[i].delay + 'ms';
      } else if (v > 0) {
        d.classList.add('on');
        if (v === T.gemValue) d.classList.add('gem');
        d.style.setProperty('--blk', colorOf(v));
        if (placed[i]) d.classList.add('drop-in');
      }
      if (ic > 0) d.classList.add('ice');
    }
  }

  function renderTray() {
    var g = state.game;
    if (!g) return;
    var tray = $('tray-row');
    tray.innerHTML = '';
    var mini = state.mini;
    for (var ti = 0; ti < g.tray.length; ti++) {
      var slot = document.createElement('div');
      slot.className = 'slot';
      slot.dataset.ti = String(ti);
      var p = g.tray[ti];
      if (!p || p.used) {
        slot.classList.add('empty');
        tray.appendChild(slot);
        continue;
      }
      slot.classList.add('has-piece');
      if (state.selected === ti) slot.classList.add('selected');
      var sh = C.SHAPES[p.shape];
      var piece = document.createElement('div');
      piece.className = 'piece';
      piece.dataset.ti = String(ti);
      piece.style.width = (sh.wd * mini) + 'px';
      piece.style.height = (sh.h * mini) + 'px';
      for (var k = 0; k < sh.cells.length; k++) {
        var pc = document.createElement('div');
        pc.className = 'pcell';
        pc.style.left = (sh.cells[k][1] * mini) + 'px';
        pc.style.top = (sh.cells[k][0] * mini) + 'px';
        pc.style.setProperty('--blk', T.colors[p.color]);
        piece.appendChild(pc);
      }
      slot.appendChild(piece);
      tray.appendChild(slot);
    }
  }

  function renderHud() {
    var g = state.game;
    if (!g) return;
    $('hud-mode').textContent = g.mode === 'classic' ? '무한 클래식' : 'STAGE ' + g.stage;
    $('hud-sub').textContent = g.cols + '×' + g.rows;
    $('hud-score').textContent = num(g.score);
    var ratio = 0;
    if (g.mode === 'classic') {
      ratio = clamp(g.lines / 30, 0, 1);
    } else {
      var parts = [];
      if (g.goal.score) parts.push(clamp(g.score / g.goal.score, 0, 1));
      if (g.goal.gems) parts.push(clamp(g.gemsGot / g.goal.gems, 0, 1));
      if (g.goal.ice) parts.push(clamp((g.iceTotal - g.iceLeft) / g.goal.ice, 0, 1));
      ratio = parts.length ? Math.max.apply(null, parts) : 0;
    }
    $('hud-bar-fill').style.width = Math.round(ratio * 100) + '%';
    var badge = $('combo-badge');
    if (g.combo >= 2) {
      badge.hidden = false;
      badge.textContent = '콤보 ×' + C.comboMult(g.combo).toFixed(1).replace('.0', '');
    } else {
      badge.hidden = true;
    }
  }

  function renderGoalChips() {
    var g = state.game;
    if (!g) return;
    var box = $('goal-chips');
    box.innerHTML = '';
    function chip(html, met) {
      var s = document.createElement('span');
      s.className = 'goal-chip' + (met ? ' met' : '');
      s.innerHTML = html;
      box.appendChild(s);
    }
    if (g.mode === 'classic') {
      chip('줄 <b>' + g.lines + '</b>', false);
      chip('최고 콤보 <b>' + g.maxCombo + '</b>', false);
      return;
    }
    if (g.goal.score) {
      chip('🎯 <b>' + num(g.score) + '</b>/' + num(g.goal.score), g.score >= g.goal.score);
    }
    if (g.goal.gems) {
      chip('💎 <b>' + g.gemsGot + '</b>/' + g.goal.gems, g.gemsGot >= g.goal.gems);
    }
    if (g.goal.ice) {
      var got = g.iceTotal - g.iceLeft;
      chip('❄ <b>' + got + '</b>/' + g.goal.ice, got >= g.goal.ice);
    }
  }

  function renderBoosts() {
    var g = state.game;
    if (!g) return;
    var reroll = $('btn-reroll');
    var bomb = $('btn-bomb');
    $('reroll-count').textContent = String(g.boosts.reroll);
    $('bomb-count').textContent = String(g.boosts.bomb);
    reroll.classList.toggle('none', g.boosts.reroll <= 0);
    bomb.classList.toggle('none', g.boosts.bomb <= 0);
    bomb.classList.toggle('armed', state.bombArmed);
  }

  function updateTip(text) {
    el.boardTip.textContent = text;
    el.boardTip.classList.toggle('armed', state.bombArmed);
  }

  /* ------------------------------------------------------------- 효과 */
  function cellCenterRel(idx) {
    var d = state.cellEls[idx];
    if (!d) return { x: 0, y: 0 };
    var r = d.getBoundingClientRect();
    var w = el.boardWrap.getBoundingClientRect();
    return { x: r.left + r.width / 2 - w.left, y: r.top + r.height / 2 - w.top };
  }

  function floatText(text, x, y, cls, delay) {
    var wrapR = el.boardWrap.getBoundingClientRect();
    x = clamp(x, 42, Math.max(42, wrapR.width - 42));
    y = clamp(y, 26, Math.max(26, wrapR.height - 30));
    var span = document.createElement('span');
    span.className = 'float' + (cls ? ' ' + cls : '');
    span.textContent = text;
    span.style.left = x + 'px';
    span.style.top = y + 'px';
    if (delay) span.style.animationDelay = delay + 'ms';
    el.popLayer.appendChild(span);
    setTimeout(function () {
      if (span.parentNode) span.parentNode.removeChild(span);
    }, 1250 + (delay || 0));
  }

  function pieceCellsAt(ti, r, c) {
    var g = state.game;
    var out = [];
    var cells = C.pieceCells(g, ti);
    if (!cells) return out;
    for (var i = 0; i < cells.length; i++) {
      var rr = r + cells[i][0], cc = c + cells[i][1];
      if (rr >= 0 && cc >= 0 && rr < g.rows && cc < g.cols) out.push(rr * g.cols + cc);
    }
    return out;
  }

  function clearPreview() {
    for (var i = 0; i < state.cellEls.length; i++) {
      state.cellEls[i].classList.remove('preview', 'preview-bad');
      if (!state.game || state.game.board[i] === 0) state.cellEls[i].style.removeProperty('--blk');
    }
  }

  function showPreview(ti, r, c, valid) {
    var g = state.game;
    var cells = C.pieceCells(g, ti);
    if (!cells) return;
    var col = T.colors[g.tray[ti].color];
    for (var i = 0; i < cells.length; i++) {
      var rr = r + cells[i][0], cc = c + cells[i][1];
      if (rr < 0 || cc < 0 || rr >= g.rows || cc >= g.cols) continue;
      var d = state.cellEls[rr * g.cols + cc];
      if (g.board[rr * g.cols + cc] !== 0) continue;
      d.classList.add(valid ? 'preview' : 'preview-bad');
      d.style.setProperty('--blk', valid ? col : '#e8735a');
    }
  }

  function shakeTray() {
    var slots = el.tray.querySelectorAll('.slot');
    for (var i = 0; i < slots.length; i++) {
      slots[i].classList.remove('shake');
      /* reflow 로 애니메이션 재시작 */
      void slots[i].offsetWidth;
      slots[i].classList.add('shake');
    }
  }

  /* ------------------------------------------------------------- 두기 */
  function doPlace(ti, r, c) {
    var g = state.game;
    if (!g || g.done) return false;
    if (!C.canPlace(g, ti, r, c)) {
      shakeTray();
      return false;
    }
    var before = g.board.slice();
    var beforeGems = g.gemsGot;
    var res = C.place(g, ti, r, c);
    if (res === 'invalid') return false;

    var cleared = [];
    var placedIdx = pieceCellsAt(ti, r, c);
    var placedSet = {};
    for (var pi = 0; pi < placedIdx.length; pi++) placedSet[placedIdx[pi]] = 1;
    for (var i = 0; i < before.length; i++) {
      if (g.board[i] !== 0) continue;
      if (before[i] !== 0 || placedSet[i]) {
        cleared.push({ idx: i, color: before[i] || (placedSet[i] ? T.colors[g.tray[ti] ? g.tray[ti].color : 0] : 1) });
      }
    }
    state.selected = -1;

    renderBoard({ clearing: cleared, placed: g.lastLines > 0 ? [] : placedIdx });
    renderTray();
    renderHud();
    renderGoalChips();

    Sfx.tok();
    if (g.lastLines > 0) {
      Sfx.clear(g.lastLines, g.lastCombo);
      var sum = { x: 0, y: 0 };
      for (i = 0; i < cleared.length; i++) {
        var p = cellCenterRel(cleared[i].idx);
        sum.x += p.x; sum.y += p.y;
      }
      if (cleared.length) { sum.x /= cleared.length; sum.y /= cleared.length; }
      floatText('+' + num(g.lastGain), sum.x, sum.y, 'plus');
      if (g.lastLines >= 2) floatText(g.lastLines + '줄 동시!', sum.x, sum.y - 14, 'combo', 60);
      else if (g.lastCombo >= 2) floatText('콤보 ×' + C.comboMult(g.lastCombo).toFixed(1).replace('.0', ''), sum.x, sum.y - 14, 'combo', 60);
      if (g.lastBonus) floatText('보드 클리어 +' + num(g.lastBonus), sum.x, sum.y + 16, 'plus', 130);
    }
    if (g.gemsGot > beforeGems) Sfx.gem();
    if (navigator.vibrate) { try { navigator.vibrate(g.lastLines > 0 ? 16 : 8); } catch (e) {} }

    if (g.lastLines > 0) {
      var self = g;
      setTimeout(function () {
        if (state.game === self) renderBoard();
      }, 380);
    } else {
      setTimeout(function () {
        if (state.game === g) {
          var ps = el.board.querySelectorAll('.cell.drop-in');
          for (var k = 0; k < ps.length; k++) ps[k].classList.remove('drop-in');
        }
      }, 220);
    }

    renderBoosts();
    if (g.done) {
      state.resultTimer = setTimeout(function () {
        if (state.game === g) showResult();
      }, 640);
    }
    return true;
  }

  function doReroll() {
    var g = state.game;
    if (!g || g.done) return 'done';
    var res = C.reroll(g);
    if (res === 'ok') {
      state.selected = -1;
      renderTray();
      renderBoosts();
      Sfx.tap();
      updateTip('새 블록으로 바꿨어요');
      setTimeout(function () { if (state.game === g) updateTip('블록을 끌어다 놓으세요'); }, 1200);
    } else {
      shakeTray();
    }
    return res;
  }

  function doBomb(r, c) {
    var g = state.game;
    if (!g || g.done) return 'done';
    var before = g.board.slice();
    var beforeGems = g.gemsGot;
    var beforeIce = g.ice.slice();
    var res = C.bomb(g, r, c);
    if (res === 'empty') {
      updateTip('터뜨릴 블록이 없어요');
      return res;
    }
    if (res !== 'ok') return res;
    var cleared = [];
    for (var i = 0; i < before.length; i++) {
      if ((before[i] !== 0 || beforeIce[i] > 0) && g.board[i] === 0 && g.ice[i] === 0) {
        cleared.push({ idx: i, color: before[i] || 1 });
      }
    }
    state.bombArmed = false;
    renderBoard({ clearing: cleared });
    renderBoosts();
    renderHud();
    renderGoalChips();
    Sfx.boom();
    if (g.gemsGot > beforeGems) Sfx.gem();
    var p = cellCenterRel(r * g.cols + c);
    floatText('+' + num(g.lastGain), p.x, p.y, 'plus');
    updateTip('블록을 끌어다 놓으세요');
    setTimeout(function () { if (state.game === g) renderBoard(); else return; }, 380);
    if (g.done) {
      state.resultTimer = setTimeout(function () {
        if (state.game === g) showResult();
      }, 640);
    }
    return res;
  }

  /* ------------------------------------------------------------- 드래그 */
  function buildGhost(ti) {
    var g = state.game;
    var p = g.tray[ti];
    var sh = C.SHAPES[p.shape];
    var cell = state.cell;
    var pitch = cell + 2;
    var ghost = el.ghost;
    ghost.innerHTML = '';
    ghost.classList.remove('bad');
    ghost.style.width = (sh.wd * pitch - 2) + 'px';
    ghost.style.height = (sh.h * pitch - 2) + 'px';
    for (var i = 0; i < sh.cells.length; i++) {
      var d = document.createElement('div');
      d.className = 'gcell';
      d.style.left = (sh.cells[i][1] * pitch) + 'px';
      d.style.top = (sh.cells[i][0] * pitch) + 'px';
      d.style.setProperty('--blk', T.colors[p.color]);
      ghost.appendChild(d);
    }
    state.drag.pitch = pitch;
    state.drag.w = sh.wd * pitch - 2;
    state.drag.h = sh.h * pitch - 2;
  }

  function ghostAnchor(x, y) {
    var d = state.drag;
    return { left: x - d.w / 2, top: y - d.h - d.lift };
  }

  function targetFromGhost() {
    var d = state.drag;
    var g = state.game;
    if (!d) return null;
    var rect = el.board.getBoundingClientRect();
    var c = Math.round((d.left - rect.left) / d.pitch);
    var r = Math.round((d.top - rect.top) / d.pitch);
    if (r < -2 || c < -2 || r > g.rows + 2 || c > g.cols + 2) return null;
    return { r: r, c: c };
  }

  function positionGhost(x, y) {
    var d = state.drag;
    if (!d) return;
    var a = ghostAnchor(x, y);
    d.left = a.left;
    d.top = a.top;
    el.ghost.style.transform = 'translate(' + Math.round(a.left) + 'px,' + Math.round(a.top) + 'px)';
    clearPreview();
    var tgt = targetFromGhost();
    d.target = tgt;
    if (!tgt) { el.ghost.classList.remove('bad'); return; }
    var valid = C.canPlace(state.game, d.ti, tgt.r, tgt.c);
    el.ghost.classList.toggle('bad', !valid);
    showPreview(d.ti, tgt.r, tgt.c, valid);
  }

  function onTrayPointerDown(e) {
    var g = state.game;
    if (!g || g.done || state.paused) return;
    var pieceEl = e.target.closest ? e.target.closest('.piece') : null;
    if (!pieceEl) return;
    var ti = Number(pieceEl.dataset.ti);
    if (!g.tray[ti] || g.tray[ti].used) return;
    e.preventDefault();
    Sfx.unlock();
    state.drag = {
      ti: ti,
      startX: e.clientX, startY: e.clientY,
      moved: false,
      pointerId: e.pointerId,
      lift: e.pointerType === 'touch' ? 28 : 12,
      left: 0, top: 0, target: null, pitch: state.cell + 2, w: 0, h: 0
    };
    buildGhost(ti);
    positionGhost(e.clientX, e.clientY);
    el.ghost.hidden = false;
    pieceEl.classList.add('dragging');
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  }

  function onPointerMove(e) {
    var d = state.drag;
    if (!d) return;
    if (Math.abs(e.clientX - d.startX) > 5 || Math.abs(e.clientY - d.startY) > 5) d.moved = true;
    positionGhost(e.clientX, e.clientY);
    if (e.cancelable) e.preventDefault();
  }

  function onPointerUp(e) {
    var d = state.drag;
    if (!d) return;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    el.ghost.hidden = true;
    clearPreview();
    var dragging = el.tray.querySelectorAll('.piece.dragging');
    for (var i = 0; i < dragging.length; i++) dragging[i].classList.remove('dragging');
    state.drag = null;
    if (!d.moved) {
      state.selected = state.selected === d.ti ? -1 : d.ti;
      renderTray();
      updateTip(state.selected >= 0 ? '놓을 칸을 탭하세요' : '블록을 끌어다 놓으세요');
      Sfx.tap();
      return;
    }
    if (d.target && C.canPlace(state.game, d.ti, d.target.r, d.target.c)) {
      doPlace(d.ti, d.target.r, d.target.c);
    } else {
      shakeTray();
      updateTip('여기에는 놓을 수 없어요');
      setTimeout(function () { if (!state.game || !state.game.done) updateTip('블록을 끌어다 놓으세요'); }, 1100);
    }
  }

  function onBoardPointerDown(e) {
    var g = state.game;
    if (!g || g.done || state.paused) return;
    var cellEl = e.target.closest ? e.target.closest('.cell') : null;
    if (!cellEl) return;
    var r = Number(cellEl.dataset.r), c = Number(cellEl.dataset.c);
    if (state.bombArmed) {
      doBomb(r, c);
      return;
    }
    if (state.selected < 0) return;
    e.preventDefault();
    if (!C.canPlace(g, state.selected, r, c)) {
      shakeTray();
      return;
    }
    doPlace(state.selected, r, c);
  }

  /* ------------------------------------------------------------- 패널 */
  function showPanel(html) {
    $('panel').innerHTML = html;
    $('overlay').hidden = false;
  }
  function hidePanel() { $('overlay').hidden = true; state.paused = false; }

  function showHelp() {
    showPanel(
      '<div class="panel-kicker">HOW TO PLAY</div>' +
      '<div class="panel-title">블럭 톡톡 1010</div>' +
      '<div class="panel-help">' +
      '<b>블록을 끌어다</b> 보드에 놓으세요. 블록을 살짝 탭한 뒤 칸을 탭해도 됩니다.<br>' +
      '<ul>' +
      '<li>가로 또는 세로 <b>한 줄</b>을 가득 채우면 줄이 사라져요.</li>' +
      '<li>두 줄·세 줄을 <b>한 번에</b> 지우면 보너스 점수가 커져요. (2줄 +160, 3줄 +360)</li>' +
      '<li>줄을 지운 다음 수에 또 지우면 <b>콤보 배수</b>가 붙어요. (최대 ×3)</li>' +
      '<li>세 칸 트레이를 다 쓰면 새 블록 세 개가 채워져요.</li>' +
      '<li>어떤 블록도 놓을 수 없으면 끝! 트레이를 아껴 두세요.</li>' +
      '<li><b>스테이지</b>는 점수·보석💎·얼음❄ 목표를 채우면 클리어, <b>무한 클래식</b>은 새로고침·3×3 폭탄을 쓰며 최고 점수에 도전해요.</li>' +
      '</ul></div>' +
      '<div class="panel-actions" style="margin-top:12px">' +
      '<button class="btn btn-primary" data-act="close">알겠어요</button>' +
      '</div>'
    );
  }

  function showPause() {
    var g = state.game;
    if (!g || g.done) return;
    state.paused = true;
    showPanel(
      '<div class="panel-kicker">PAUSE</div>' +
      '<div class="panel-title">잠시 멈춤</div>' +
      '<div class="panel-sub">블록은 기다려 줄 거예요</div>' +
      '<div class="panel-actions">' +
      '<button class="btn btn-primary" data-act="resume">계속하기</button>' +
      '<button class="btn btn-ghost" data-act="retry">다시 시작</button>' +
      '<button class="btn btn-ghost" data-act="home">홈으로</button>' +
      '</div>'
    );
  }

  function goalLine(g) {
    var parts = [];
    if (g.goal.score) parts.push('🎯 ' + num(g.score) + ' / ' + num(g.goal.score) + '점');
    if (g.goal.gems) parts.push('💎 ' + g.gemsGot + ' / ' + g.goal.gems);
    if (g.goal.ice) parts.push('❄ ' + (g.iceTotal - g.iceLeft) + ' / ' + g.goal.ice);
    return parts.join(' · ');
  }

  function showResult() {
    var g = state.game;
    if (!g || !g.done) return;
    if (!state.settled) {
      state.settled = C.settle(state.save, g);
      persist();
      renderHome();
    }
    var out = state.settled;
    var rows = '<div class="panel-rows">' +
      '<div class="panel-row"><span>점수</span><b>' + num(g.score) + '</b></div>' +
      '<div class="panel-row"><span>지운 줄</span><b>' + g.lines + '</b></div>' +
      '<div class="panel-row"><span>최고 콤보</span><b>' + g.maxCombo + '</b></div>' +
      '</div>';

    if (g.mode === 'stage' && g.clear) {
      Sfx.win();
      var last = g.stage >= T.stageCount;
      showPanel(
        '<div class="panel-kicker">STAGE ' + g.stage + ' · CLEAR</div>' +
        '<div class="panel-title">' + (last ? '모든 스테이지 완주!' : '클리어!') + '</div>' +
        (out.record ? '<div class="new-record">최고 기록 +1</div>' : '') +
        '<div class="panel-sub">' + (last ? '30 스테이지를 모두 지났어요 🎉' : '목표를 모두 채웠어요') + '</div>' +
        '<div class="panel-score">' + num(g.score) + '<small style="font-size:13px"> 점</small></div>' +
        rows +
        '<div class="panel-actions">' +
        (last
          ? '<button class="btn btn-primary" data-act="restart-all">STAGE 1부터 다시</button>'
          : '<button class="btn btn-primary" data-act="next">다음 스테이지 ' + (g.stage + 1) + '</button>') +
        '<button class="btn btn-ghost" data-act="retry">이 스테이지 다시</button>' +
        '<button class="btn btn-ghost" data-act="home">홈으로</button>' +
        '</div>' +
        '<div class="panel-hint">' + (g.perfects ? '보드 클리어 보너스 ' + g.perfects + '회!' : '다음 목표도 화이팅!') + '</div>'
      );
      return;
    }

    if (g.mode === 'stage') {
      Sfx.over();
      showPanel(
        '<div class="panel-kicker">STAGE ' + g.stage + ' · FAILED</div>' +
        '<div class="panel-title">블록이 꽉 찼어요</div>' +
        '<div class="panel-sub">놓을 수 있는 블록이 없어요</div>' +
        '<div class="panel-score">' + num(g.score) + '<small style="font-size:13px"> 점</small></div>' +
        rows +
        '<div class="panel-goal">' + goalLine(g) + '</div>' +
        '<div class="panel-actions">' +
        '<button class="btn btn-primary" data-act="retry">다시 도전</button>' +
        '<button class="btn btn-ghost" data-act="home">홈으로</button>' +
        '</div>' +
        '<div class="panel-hint">작은 블록은 구석부터, 긴 블록은 줄을 노려 보세요</div>'
      );
      return;
    }

    Sfx.over();
    showPanel(
      '<div class="panel-kicker">CLASSIC</div>' +
      '<div class="panel-title">게임 오버</div>' +
      (out.newBest ? '<div class="new-record">새 최고 기록!</div>' : '') +
      '<div class="panel-score">' + num(g.score) + '<small style="font-size:13px"> 점</small></div>' +
      rows +
      '<div class="panel-goal">최고 점수 ' + num(state.save.classicBest) + '점</div>' +
      '<div class="panel-actions">' +
      '<button class="btn btn-primary" data-act="retry">한 번 더</button>' +
      '<button class="btn btn-ghost" data-act="home">홈으로</button>' +
      '</div>' +
      '<div class="panel-hint">새로고침 ' + T.rerollUses + '회와 폭탄 ' + T.bombUses + '회를 아껴 쓰세요</div>'
    );
  }

  function onPanelClick(e) {
    var btn = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!btn) return;
    var act = btn.dataset.act;
    var g = state.game;
    if (act === 'close') { hidePanel(); return; }
    if (act === 'resume') { state.paused = false; hidePanel(); Sfx.tap(); return; }
    if (act === 'next' && g) { startStage(Math.min(T.stageCount, g.stage + 1)); return; }
    if (act === 'retry' && g) {
      if (g.mode === 'classic') startClassic();
      else startStage(g.stage);
      return;
    }
    if (act === 'restart-all') { startStage(1); return; }
    if (act === 'home') { goHome(); return; }
  }

  function goHome() {
    state.paused = false;
    state.game = null;
    state.selected = -1;
    state.bombArmed = false;
    hidePanel();
    renderHome();
    showScreen('home');
  }

  /* ------------------------------------------------------------- 이벤트 */
  function bind() {
    $('btn-adventure').addEventListener('click', function () {
      var sv = state.save;
      var stage = sv.bestStage >= T.stageCount ? 1 : clamp(sv.stage, 1, T.stageCount);
      startStage(stage);
    });
    $('btn-classic').addEventListener('click', function () { startClassic(); });
    $('btn-select').addEventListener('click', function () { renderSelect(); showScreen('select'); });
    $('btn-select-back').addEventListener('click', function () { showScreen('home'); });
    $('btn-help').addEventListener('click', showHelp);
    $('btn-sound-home').addEventListener('click', toggleMute);
    $('btn-sound-play').addEventListener('click', toggleMute);
    $('btn-quit').addEventListener('click', showPause);
    $('btn-pause').addEventListener('click', showPause);
    $('btn-pause-2').addEventListener('click', showPause);
    $('btn-retry').addEventListener('click', function () {
      if (state.game) startStage(state.game.stage);
    });
    $('btn-reroll').addEventListener('click', doReroll);
    $('btn-bomb').addEventListener('click', function () {
      var g = state.game;
      if (!g || g.done || g.boosts.bomb <= 0) { shakeTray(); return; }
      state.bombArmed = !state.bombArmed;
      renderBoosts();
      updateTip(state.bombArmed ? '폭탄을 터뜨릴 칸을 탭하세요' : '블록을 끌어다 놓으세요');
      Sfx.tap();
    });

    $('select-grid').addEventListener('click', function (e) {
      var card = e.target.closest ? e.target.closest('.stage-card') : null;
      if (!card || card.classList.contains('locked')) return;
      startStage(Number(card.dataset.stage));
    });

    el.tray.addEventListener('pointerdown', onTrayPointerDown);
    $('board').addEventListener('pointerdown', onBoardPointerDown);
    $('panel').addEventListener('click', onPanelClick);

    window.addEventListener('resize', layout);
    if (window.ResizeObserver) {
      new ResizeObserver(function () { layout(); }).observe(el.boardArea);
    }
    document.addEventListener('pointerdown', function () { Sfx.unlock(); }, { once: true });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!$('overlay').hidden) hidePanel();
        else if (state.screen === 'play') showPause();
      }
    });
  }

  /* ------------------------------------------------------------- 테스트 훅 */
  function testApi() {
    return {
      core: C,
      start: function (n, seed) { startStage(n, seed); },
      startClassic: function (seed) { startClassic(seed); },
      screen: function () { return state.screen; },
      snap: function () { return state.game ? C.snapshot(state.game) : null; },
      game: function () { return state.game; },
      save: function () { return state.save; },
      muted: function () { return Sfx.isMuted(); },
      selected: function () { return state.selected; },
      sim: function (cfg) { return C.sim(cfg); },
      place: function (ti, r, c) { return doPlace(ti, r, c); },
      canPlace: function (ti, r, c) { return state.game ? C.canPlace(state.game, ti, r, c) : false; },
      reroll: function () { return doReroll(); },
      bomb: function (r, c) { return doBomb(r, c); },
      armBomb: function () { state.bombArmed = true; renderBoosts(); updateTip('폭탄을 터뜨릴 칸을 탭하세요'); },
      result: function () { return state.settled; },
      hidePanel: hidePanel,
      showPause: showPause,
      home: goHome,
      dropPoint: function (ti, r, c, lift) {
        var g = state.game;
        if (!g || !g.tray[ti]) return null;
        var sh = C.SHAPES[g.tray[ti].shape];
        var pitch = state.cell + 2;
        var w = sh.wd * pitch - 2, h = sh.h * pitch - 2;
        var rect = $('board').getBoundingClientRect();
        return {
          x: rect.left + c * pitch + w / 2,
          y: rect.top + r * pitch + h + (lift == null ? 28 : lift),
          w: w, h: h
        };
      },
      trayBox: function (ti) {
        var p = el.tray.querySelector('.piece[data-ti="' + ti + '"]');
        if (!p) return null;
        var r = p.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
      },
      boardBox: function () {
        var r = $('board').getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height, left: r.left, top: r.top };
      },
      cellBox: function (r, c) {
        var g = state.game;
        if (!g) return null;
        var d = state.cellEls[r * g.cols + c];
        if (!d) return null;
        var b = d.getBoundingClientRect();
        return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 };
      },
      cellAt: function (x, y) {
        var g = state.game;
        var rect = $('board').getBoundingClientRect();
        var pitch = state.cell + 2;
        return { r: Math.floor((y - rect.top) / pitch), c: Math.floor((x - rect.left) / pitch) };
      },
      ghost: function () {
        var r = el.ghost.getBoundingClientRect();
        return {
          hidden: el.ghost.hidden,
          x: r.x, y: r.y, w: r.width, h: r.height,
          bottom: r.bottom, right: r.right,
          cells: el.ghost.querySelectorAll('.gcell').length,
          bad: el.ghost.classList.contains('bad')
        };
      },
      previews: function () { return $('board').querySelectorAll('.cell.preview').length; },
      previewBad: function () { return $('board').querySelectorAll('.cell.preview-bad').length; },
      floats: function () {
        var out = [];
        var fs = el.popLayer.querySelectorAll('.float');
        for (var i = 0; i < fs.length; i++) out.push(fs[i].textContent);
        return out;
      },
      clearing: function () { return $('board').querySelectorAll('.cell.clearing').length; },
      layout: function () {
        var g = state.game;
        if (!g) return null;
        var boardR = $('board').getBoundingClientRect();
        var areaR = el.boardArea.getBoundingClientRect();
        var trayR = el.tray.getBoundingClientRect();
        var frameR = $('board-frame').getBoundingClientRect();
        var slotR = el.tray.querySelector('.slot');
        return {
          cols: g.cols, rows: g.rows, cell: state.cell, mini: state.mini,
          board: { w: boardR.width, h: boardR.height, left: boardR.left, top: boardR.top,
            right: boardR.right, bottom: boardR.bottom },
          frame: { w: frameR.width, h: frameR.height, left: frameR.left, top: frameR.top,
            right: frameR.right, bottom: frameR.bottom },
          area: { w: areaR.width, h: areaR.height, left: areaR.left, top: areaR.top,
            right: areaR.right, bottom: areaR.bottom },
          tray: { w: trayR.width, h: trayR.height, top: trayR.top, bottom: trayR.bottom },
          slot: slotR ? { w: slotR.getBoundingClientRect().width, h: slotR.getBoundingClientRect().height } : null,
          inside: frameR.left >= areaR.left - 1 && frameR.right <= areaR.right + 1 &&
            frameR.top >= areaR.top - 1 && frameR.bottom <= areaR.bottom + 1
        };
      },
      setBoard: function (pattern, ice) {
        var g = state.game;
        var rows = pattern.length, cols = pattern[0].length;
        var flat = [];
        for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) flat.push(pattern[r][c]);
        g.board = flat;
        g.ice = [];
        for (var i = 0; i < flat.length; i++) g.ice.push(ice && ice[i] ? ice[i] : 0);
        g.iceLeft = C.countIce(g);
        renderAll();
        return true;
      },
      setTray: function (list) {
        var g = state.game;
        var tray = [];
        for (var i = 0; i < list.length; i++) {
          var item = list[i];
          var shapeIdx = typeof item.shape === 'number' ? item.shape : -1;
          if (shapeIdx < 0) {
            for (var k = 0; k < C.SHAPES.length; k++) if (C.SHAPES[k].id === item.shape) shapeIdx = k;
          }
          tray.push({ shape: shapeIdx, color: item.color || 0, used: false, id: 900 + i });
        }
        g.tray = tray;
        state.selected = -1;
        renderTray();
        return true;
      },
      setScore: function (n) { if (state.game) { state.game.score = n; renderHud(); renderGoalChips(); } },
      setGoal: function (goal) { if (state.game) { state.game.goal = goal; renderHud(); renderGoalChips(); } }
    };
  }

  /* ------------------------------------------------------------- 시작 */
  function init() {
    el.boardArea = $('board-area');
    el.boardWrap = document.querySelector('.board-wrap');
    el.boardTip = $('board-tip');
    el.board = $('board');
    el.tray = $('tray-row');
    el.ghost = $('drag-ghost');
    el.popLayer = $('pop-layer');
    state.save = loadSave();
    applyMute();
    bind();
    renderHome();
    showScreen('home');
    window.BLOCK_TEST = testApi();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
