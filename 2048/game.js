/* =====================================================================
   2048 — game.js
   렌더(DOM 타일) · 입력(키보드/스와이프) · 사운드(Web Audio) ·
   화면 흐름(승리/게임오버/되돌리기) · 저장(localStorage)
   게임 규칙은 core.js (window.Game2048) 에 있습니다.
   ===================================================================== */
(function () {
  'use strict';

  var C = window.Game2048;
  if (!C) {
    console.error('2048: core.js를 먼저 불러와야 합니다.');
    return;
  }

  var T = C.TUNING;
  var SAVE_KEY = 'csjlabs.2048.save.v1';
  var SWIPE_THRESHOLD = 22;

  /* ------------------------------------------------------------------ *
   * DOM
   * ------------------------------------------------------------------ */
  function $(id) { return document.getElementById(id); }

  var el = {
    board: $('board'),
    gridBg: $('grid-bg'),
    tiles: $('tiles'),
    overlay: $('overlay'),
    card: document.querySelector('.overlay-card'),
    overKicker: $('over-kicker'),
    overTitle: $('over-title'),
    overText: $('over-text'),
    keep: $('btn-keep'),
    restart: $('btn-restart'),
    undo2: $('btn-undo-2'),
    score: $('score'),
    scoreAdd: $('score-add'),
    best: $('best'),
    btnNew: $('btn-new'),
    btnUndo: $('btn-undo'),
    btnMute: $('btn-mute'),
    hint: $('hint')
  };

  /* ------------------------------------------------------------------ *
   * 저장 (최고 점수 · 음소거)
   * ------------------------------------------------------------------ */
  var save = loadSave();
  var best = save.best || 0;
  var mute = !!save.mute;

  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return { best: 0, mute: false };
      var d = JSON.parse(raw);
      return {
        best: Math.max(0, parseInt(d.best, 10) || 0),
        mute: !!d.mute
      };
    } catch (e) {
      return { best: 0, mute: false };
    }
  }

  function persist() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ best: best, mute: mute }));
    } catch (e) { /* 저장 불가(사생활 보호 모드 등) — 조용히 무시 */ }
  }

  /* ------------------------------------------------------------------ *
   * 사운드 (Web Audio · 외부 파일 없음)
   * ------------------------------------------------------------------ */
  var audio = { ctx: null, master: null };

  function audioCtx() {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') { try { audio.ctx.resume(); } catch (e) {} }
      return audio.ctx;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      audio.ctx = new AC();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.9;
      audio.master.connect(audio.ctx.destination);
    } catch (e) {
      audio.ctx = null;
    }
    return audio.ctx;
  }

  function unlockAudio() {
    var ctx = audioCtx();
    if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
  }

  function blip(freq, dur, type, vol, delay, bendTo) {
    if (mute) return;
    var ctx = audioCtx();
    if (!ctx) return;
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (bendTo) {
      try { osc.frequency.exponentialRampToValueAtTime(bendTo, t0 + dur); } catch (e) {}
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function soundMove() {
    blip(180, 0.055, 'sine', 0.045, 0, 150);
  }

  function soundMerge(value, index) {
    var base = 240 + Math.log2(Math.max(4, value)) * 46;
    var d = Math.min(0.05, (index || 0) * 0.012);
    blip(base, 0.16, 'triangle', 0.10, d);
    blip(base * 2, 0.1, 'sine', 0.032, d + 0.012);
  }

  function soundWin() {
    [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
      blip(f, 0.34, 'triangle', 0.11, i * 0.11);
      blip(f * 2, 0.2, 'sine', 0.03, i * 0.11 + 0.01);
    });
  }

  function soundOver() {
    [392, 311.13, 246.94, 196].forEach(function (f, i) {
      blip(f, 0.32, 'sine', 0.09, i * 0.12);
    });
  }

  function soundUndo() {
    blip(300, 0.08, 'sine', 0.05, 0, 460);
  }

  function soundNew() {
    blip(440, 0.09, 'triangle', 0.05);
    blip(660, 0.12, 'triangle', 0.04, 0.07);
  }

  function vibrate(ms) {
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
  }

  /* ------------------------------------------------------------------ *
   * 게임 · 렌더 상태
   * ------------------------------------------------------------------ */
  var game = new C.Game({});
  var tileEls = new Map();      /* id → DOM 타일 */
  var metrics = { w: 0, cell: 0, gap: 12, pad: 12 };
  var pendingFinalize = null;
  var pendingTimer = 0;

  function measure() {
    var w = el.board.clientWidth;
    if (!w) return false;
    var gap = Math.max(7, Math.min(13, Math.round(w * 0.027)));
    var pad = gap;
    var cell = (w - pad * 2 - gap * 3) / 4;
    var changed = Math.abs(cell - metrics.cell) > 0.01 || gap !== metrics.gap;
    metrics = { w: w, cell: cell, gap: gap, pad: pad };
    el.board.style.setProperty('--gap', gap + 'px');
    el.board.style.setProperty('--pad', pad + 'px');
    el.board.style.setProperty('--cell', cell + 'px');
    return changed;
  }

  function cellPos(r, c) {
    var step = metrics.cell + metrics.gap;
    return { x: c * step, y: r * step };
  }

  function place(node, cell, animate) {
    var p = cellPos(cell.r, cell.c);
    var tr = 'translate3d(' + p.x.toFixed(2) + 'px,' + p.y.toFixed(2) + 'px,0)';
    if (animate) {
      node.style.transform = tr;
    } else {
      node.style.transition = 'none';
      node.style.transform = tr;
      void node.offsetWidth;
      node.style.transition = '';
    }
  }

  function paintTile(node, value) {
    node.dataset.v = String(value);
    node.textContent = String(value);
    node.classList.toggle('tile--sm', value >= 1000 && value < 10000);
    node.classList.toggle('tile--xs', value >= 10000);
  }

  function createTile(tile, cell, isNew) {
    var node = document.createElement('div');
    node.className = 'tile' + (isNew ? ' tile--new' : '');
    node.dataset.id = String(tile.id);
    paintTile(node, tile.value);
    place(node, cell, false);
    el.tiles.appendChild(node);
    tileEls.set(tile.id, node);
    return node;
  }

  function popTile(node) {
    node.classList.remove('tile--pop');
    void node.offsetWidth;
    node.classList.add('tile--pop');
  }

  /* 보드 상태와 DOM 타일을 맞춘다 (합체 유령 제거 · 값 갱신 · 새 타일 생성) */
  function reconcile(animate) {
    var seen = {};
    var n = game.size, r, c, t, node;
    for (r = 0; r < n; r++) {
      for (c = 0; c < n; c++) {
        t = game.grid[r][c];
        if (!t) continue;
        seen[t.id] = true;
        node = tileEls.get(t.id);
        if (!node) {
          createTile(t, { r: r, c: c }, animate);
        } else {
          if (node.dataset.v !== String(t.value)) {
            paintTile(node, t.value);
            if (animate) popTile(node);
          }
          node.classList.remove('tile--absorbed');
          node.style.zIndex = '';
          place(node, { r: r, c: c }, false);
        }
      }
    }
    tileEls.forEach(function (node2, id) {
      if (!seen[id]) {
        node2.remove();
        tileEls.delete(id);
      }
    });
  }

  function cancelPending() {
    if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = 0; }
    pendingFinalize = null;
  }

  function finalizeNow() {
    if (!pendingFinalize) {
      if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = 0; }
      return;
    }
    if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = 0; }
    var fn = pendingFinalize;
    pendingFinalize = null;
    fn();
  }

  function syncAll(animate) {
    cancelPending();
    el.tiles.textContent = '';
    tileEls.clear();
    measure();
    var n = game.size, r, c, t;
    for (r = 0; r < n; r++) {
      for (c = 0; c < n; c++) {
        t = game.grid[r][c];
        if (t) createTile(t, { r: r, c: c }, animate);
      }
    }
    updateHud(0);
  }

  function buildGridBg() {
    if (el.gridBg.childElementCount) return;
    for (var i = 0; i < game.size * game.size; i++) {
      var d = document.createElement('div');
      d.className = 'cell';
      el.gridBg.appendChild(d);
    }
  }

  /* ------------------------------------------------------------------ *
   * HUD · 오버레이
   * ------------------------------------------------------------------ */
  function updateHud(gained) {
    if (game.score > best) {
      best = game.score;
      persist();
    }
    el.score.textContent = String(game.score);
    el.best.textContent = String(best);
    el.btnUndo.disabled = !game.canUndo();
    el.undo2.classList.toggle('is-hidden', !game.canUndo());
    if (gained > 0) flashScore(gained);
  }

  function flashScore(gained) {
    el.scoreAdd.textContent = '+' + gained;
    el.scoreAdd.classList.remove('is-on');
    void el.scoreAdd.offsetWidth;
    el.scoreAdd.classList.add('is-on');
  }

  function hideOverlay() {
    el.overlay.classList.add('is-hidden');
    el.card.classList.remove('is-win');
    el.board.classList.remove('is-win');
  }

  function showResult(kind) {
    if (kind === 'win') {
      el.overKicker.textContent = '2048 달성';
      el.overTitle.textContent = '축하합니다!';
      el.overText.innerHTML = '2048 타일을 완성했어요.<br><b>계속하기</b>로 더 높은 점수에 도전해 보세요.';
      el.keep.classList.remove('is-hidden');
      el.restart.textContent = '새 게임';
      el.card.classList.add('is-win');
      el.board.classList.add('is-win');
      soundWin();
      vibrate([12, 40, 12, 40, 24]);
    } else {
      el.overKicker.textContent = 'GAME OVER';
      el.overTitle.textContent = '게임 오버';
      el.overText.innerHTML = '점수 <b>' + game.score + '</b> · 최고 <b>' + best + '</b>';
      el.keep.classList.add('is-hidden');
      el.restart.textContent = '다시 시작';
      el.card.classList.remove('is-win');
      soundOver();
      vibrate(30);
    }
    el.undo2.classList.toggle('is-hidden', !game.canUndo());
    el.overlay.classList.remove('is-hidden');
  }

  /* ------------------------------------------------------------------ *
   * 한 수
   * ------------------------------------------------------------------ */
  function onMove(dir) {
    finalizeNow();
    var res = game.move(dir);

    if (!res.moved) {
      el.board.classList.remove('is-bump');
      void el.board.offsetWidth;
      el.board.classList.add('is-bump');
      return;
    }

    var i, m, node;
    for (i = 0; i < res.moves.length; i++) {
      m = res.moves[i];
      node = tileEls.get(m.id);
      if (!node) continue;
      place(node, m.to, true);
      if (m.kind === 'absorbed') {
        node.classList.add('tile--absorbed');
        node.style.zIndex = '1';
      }
    }

    soundMove();
    if (res.merges > 0) {
      var mergeValues = [];
      for (i = 0; i < res.moves.length; i++) {
        if (res.moves[i].kind === 'merge') mergeValues.push(res.moves[i].resultValue);
      }
      mergeValues.sort(function (a, b) { return a - b; });
      for (i = 0; i < mergeValues.length; i++) soundMerge(mergeValues[i], i);
      vibrate(mergeValues[mergeValues.length - 1] >= 128 ? 18 : 8);
    }

    updateHud(res.gained);

    pendingFinalize = function () {
      reconcile(true);
      el.btnUndo.disabled = !game.canUndo();
      if (res.won) showResult('win');
      else if (res.over) showResult('over');
    };
    pendingTimer = setTimeout(finalizeNow, T.moveMs);
  }

  /* ------------------------------------------------------------------ *
   * 버튼 동작
   * ------------------------------------------------------------------ */
  function newGame() {
    cancelPending();
    hideOverlay();
    game.reset();
    syncAll(true);
    el.btnUndo.disabled = true;
    soundNew();
  }

  function doUndo() {
    finalizeNow();
    if (!game.undo()) return;
    hideOverlay();
    syncAll(false);
    el.btnUndo.disabled = !game.canUndo();
    soundUndo();
  }

  function keepPlaying() {
    hideOverlay();
    game.keepPlaying = true;
    if (game.over) showResult('over');
  }

  function toggleMute() {
    mute = !mute;
    persist();
    el.btnMute.setAttribute('aria-pressed', String(mute));
    el.btnMute.setAttribute('aria-label', mute ? '소리 켜기' : '소리 끄기');
    if (!mute) { unlockAudio(); blip(660, 0.08, 'sine', 0.05); }
  }

  /* ------------------------------------------------------------------ *
   * 입력
   * ------------------------------------------------------------------ */
  function dirFromEvent(e) {
    var code = e.code || '';
    if (code === 'ArrowLeft' || code === 'KeyA') return 'left';
    if (code === 'ArrowRight' || code === 'KeyD') return 'right';
    if (code === 'ArrowUp' || code === 'KeyW') return 'up';
    if (code === 'ArrowDown' || code === 'KeyS') return 'down';
    var k = (e.key || '').toLowerCase();
    if (k === 'arrowleft' || k === 'a' || k === 'ㅁ') return 'left';
    if (k === 'arrowright' || k === 'd' || k === 'ㅇ') return 'right';
    if (k === 'arrowup' || k === 'w' || k === 'ㅈ') return 'up';
    if (k === 'arrowdown' || k === 's' || k === 'ㄴ') return 'down';
    return null;
  }

  var swipe = { on: false, fired: false, id: -1, x: 0, y: 0 };

  function overlayOpen() {
    return !el.overlay.classList.contains('is-hidden');
  }

  function onPointerDown(e) {
    if (overlayOpen()) return;
    if (e.button !== undefined && e.button > 0) return;
    swipe.on = true;
    swipe.fired = false;
    swipe.id = e.pointerId;
    swipe.x = e.clientX;
    swipe.y = e.clientY;
    try { if (el.board.setPointerCapture) el.board.setPointerCapture(e.pointerId); } catch (err) {}
    unlockAudio();
    if (e.cancelable) e.preventDefault();
  }

  function onPointerMove(e) {
    if (!swipe.on || swipe.fired || e.pointerId !== swipe.id) return;
    var dx = e.clientX - swipe.x;
    var dy = e.clientY - swipe.y;
    if (Math.abs(dx) < SWIPE_THRESHOLD && Math.abs(dy) < SWIPE_THRESHOLD) return;

    var dir;
    if (Math.abs(dx) > Math.abs(dy)) dir = dx > 0 ? 'right' : 'left';
    else dir = dy > 0 ? 'down' : 'up';

    swipe.fired = true;   /* 한 번의 스와이프 = 한 수 */
    onMove(dir);
    if (e.cancelable) e.preventDefault();
  }

  function onPointerUp(e) {
    if (!swipe.on) return;
    if (e.pointerId !== undefined && e.pointerId !== swipe.id) return;
    swipe.on = false;
    swipe.fired = false;
    swipe.id = -1;
    try {
      if (el.board.hasPointerCapture && el.board.hasPointerCapture(e.pointerId)) {
        el.board.releasePointerCapture(e.pointerId);
      }
    } catch (err) {}
  }

  function bindInput() {
    document.addEventListener('keydown', function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      var dir = dirFromEvent(e);
      if (dir) {
        e.preventDefault();
        if (overlayOpen()) {
          /* 승리/게임오버 화면에서는 보드 입력 무시 */
          return;
        }
        unlockAudio();
        onMove(dir);
        return;
      }
      if (e.code === 'KeyM' || e.key === 'm' || e.key === 'M' || e.key === 'ㅡ') {
        e.preventDefault();
        toggleMute();
      }
    });

    el.board.addEventListener('pointerdown', onPointerDown, { passive: false });
    el.board.addEventListener('pointermove', onPointerMove, { passive: false });
    el.board.addEventListener('pointerup', onPointerUp);
    el.board.addEventListener('pointercancel', onPointerUp);
    el.board.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    el.board.addEventListener('dragstart', function (e) { e.preventDefault(); });

    el.btnNew.addEventListener('click', newGame);
    el.btnUndo.addEventListener('click', doUndo);
    el.btnUndo.addEventListener('pointerdown', unlockAudio);
    el.btnMute.addEventListener('click', toggleMute);
    el.keep.addEventListener('click', keepPlaying);
    el.restart.addEventListener('click', newGame);
    el.undo2.addEventListener('click', doUndo);

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) cancelPending();
    });
  }

  /* ------------------------------------------------------------------ *
   * 크기 변경
   * ------------------------------------------------------------------ */
  function relayout() {
    if (!measure()) return;
    finalizeNow();
    var map = {};
    var n = game.size, r, c, t;
    for (r = 0; r < n; r++) {
      for (c = 0; c < n; c++) {
        t = game.grid[r][c];
        if (t) map[t.id] = { r: r, c: c };
      }
    }
    tileEls.forEach(function (node, id) {
      if (map[id]) place(node, map[id], false);
    });
  }

  /* ------------------------------------------------------------------ *
   * 시작
   * ------------------------------------------------------------------ */
  function init() {
    buildGridBg();
    measure();
    bindInput();
    el.btnMute.setAttribute('aria-pressed', String(mute));
    el.btnMute.setAttribute('aria-label', mute ? '소리 켜기' : '소리 끄기');
    el.best.textContent = String(best);
    hideOverlay();
    syncAll(true);

    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { relayout(); });
      ro.observe(el.board);
    } else {
      window.addEventListener('resize', relayout);
      window.addEventListener('orientationchange', function () { setTimeout(relayout, 60); });
    }
    window.addEventListener('orientationchange', function () { setTimeout(relayout, 80); });
  }

  /* ------------------------------------------------------------------ *
   * 자동 검증용 훅 (읽기 · 테스트 보드 주입)
   * ------------------------------------------------------------------ */
  window.G2048_TEST = {
    version: C.VERSION,
    state: function () {
      var s = game.state();
      s.best = best;
      s.mute = mute;
      s.overlay = overlayOpen();
      s.overlayTitle = el.overTitle.textContent;
      s.tiles = tileEls.size;
      s.scoreText = el.score.textContent;
      s.bestText = el.best.textContent;
      s.undoDisabled = el.btnUndo.disabled;
      return s;
    },
    cells: function () {
      var out = [], n = game.size, r, c, t;
      for (r = 0; r < n; r++) {
        for (c = 0; c < n; c++) {
          t = game.grid[r][c];
          if (t) out.push({ r: r, c: c, value: t.value, id: t.id });
        }
      }
      return out;
    },
    domTiles: function () {
      var out = [];
      tileEls.forEach(function (node, id) {
        out.push({ id: id, value: Number(node.dataset.v), text: node.textContent, cls: node.className });
      });
      return out;
    },
    setBoard: function (values) {
      cancelPending();
      hideOverlay();
      game.loadValues(values);
      game.over = !game.canMove();
      syncAll(false);
      if (game.over) showResult('over');
      return window.G2048_TEST.state();
    },
    move: function (dir) {
      onMove(dir);
      finalizeNow();
      return window.G2048_TEST.state();
    },
    moveRaw: function (dir) {
      cancelPending();
      var res = game.move(dir);
      syncAll(false);
      if (res.won) showResult('win');
      else if (res.over) showResult('over');
      return {
        moved: res.moved,
        gained: res.gained,
        score: res.score,
        won: res.won,
        over: res.over,
        spawned: res.spawned ? { r: res.spawned.r, c: res.spawned.c, value: res.spawned.value } : null,
        grid: game.values(),
        tiles: game.count(),
        domTiles: tileEls.size
      };
    },
    undo: function () {
      doUndo();
      return window.G2048_TEST.state();
    },
    newGame: function () {
      newGame();
      return window.G2048_TEST.state();
    },
    hideOverlay: hideOverlay,
    seed: function (s) { game.rng = C.makeRng(s); },
    layout: function () {
      var vw = window.innerWidth, vh = window.innerHeight;
      var violations = [];
      [el.board, document.querySelector('.top'), document.querySelector('.toolbar'), document.querySelector('.foot')]
        .forEach(function (node) {
          if (!node) return;
          var r = node.getBoundingClientRect();
          if (r.width < 1 || r.height < 1) return;
          if (r.left < -0.5 || r.top < -0.5 || r.right > vw + 0.5 || r.bottom > vh + 0.5) {
            violations.push(node.className + ' @' + Math.round(r.left) + ',' + Math.round(r.top) +
              ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
          }
        });
      var de = document.documentElement;
      if (de.scrollWidth > vw + 1) violations.push('scrollWidth ' + de.scrollWidth + '>' + vw);
      if (de.scrollHeight > vh + 1) violations.push('scrollHeight ' + de.scrollHeight + '>' + vh);
      var br = el.board.getBoundingClientRect();
      return {
        vw: vw, vh: vh, violations: violations,
        board: { x: Math.round(br.x), y: Math.round(br.y), w: Math.round(br.width), h: Math.round(br.height) }
      };
    },
    boardRect: function () {
      var r = el.board.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    }
  };

  init();
})();
