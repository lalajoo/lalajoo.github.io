/* =========================================================================
   네모로직 픽셀 공방 · NONOGRAM STUDIO — 화면 · 입력 · 사운드 · 저장
   ========================================================================= */
(function () {
  'use strict';

  var NS = window.NS;
  var SAVE_KEY = 'nonogramStudio.v1';
  var GROUPS = [
    { key: 'easy', label: '5×5', sub: '입문', from: 1, to: 12 },
    { key: 'normal', label: '8×8', sub: '보통', from: 13, to: 24 },
    { key: 'hard', label: '10×10', sub: '어려움', from: 25, to: 36 },
    { key: 'master', label: '12×12', sub: '장인', from: 37, to: 40 }
  ];

  var S = {
    save: null,
    game: null,
    mode: 'paint',
    tab: 'easy',
    from: 'home',
    timer: null,
    clearTimer: null,
    drag: null,
    lastSound: 0,
    toastTimer: null,
    cellEls: []
  };

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  /* ───────────── 저장 ───────────── */
  function defaultSave() {
    return {
      v: 1,
      settings: { sound: true, autoMark: true },
      progress: { lastStage: 1 },
      cleared: {},
      daily: {},
      streak: { last: '', count: 0 }
    };
  }

  function loadSave() {
    var data = defaultSave();
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          if (p.settings) {
            data.settings.sound = p.settings.sound !== false;
            data.settings.autoMark = p.settings.autoMark !== false;
          }
          if (p.progress && p.progress.lastStage) {
            data.progress.lastStage = Math.min(40, Math.max(1, p.progress.lastStage | 0));
          }
          if (p.cleared && typeof p.cleared === 'object') data.cleared = p.cleared;
          if (p.daily && typeof p.daily === 'object') data.daily = p.daily;
          if (p.streak && typeof p.streak === 'object') data.streak = p.streak;
        }
      }
    } catch (e) { /* 저장소를 못 쓰면 기본값으로 */ }
    return data;
  }

  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S.save)); } catch (e) { /* 무시 */ }
  }

  function clearedCount() {
    var n = 0, k;
    for (k in S.save.cleared) if (S.save.cleared.hasOwnProperty(k)) n++;
    return n;
  }

  /* ───────────── 날짜 ───────────── */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function todayStr(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.round(sec));
    return pad2(Math.floor(sec / 60)) + ':' + pad2(sec % 60);
  }

  /* ───────────── 사운드 (Web Audio) ───────────── */
  var Sound = {
    ctx: null,
    init: function () {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) {} }
        return;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch (e) { this.ctx = null; }
    },
    on: function () { return !!S.save.settings.sound; },
    tone: function (freq, dur, type, gain, delay) {
      if (!this.on()) return;
      this.init();
      if (!this.ctx) return;
      var t0 = this.ctx.currentTime + (delay || 0);
      var osc = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain || 0.06, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(this.ctx.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.03);
    },
    tick: function () {
      var now = Date.now();
      if (now - S.lastSound < 45) return;
      S.lastSound = now;
      this.tone(620 + Math.random() * 90, 0.06, 'sine', 0.05);
    },
    cross: function () { this.tone(330, 0.05, 'triangle', 0.045); },
    line: function () {
      this.tone(784, 0.1, 'sine', 0.05);
      this.tone(1046, 0.16, 'sine', 0.045, 0.08);
    },
    error: function () { this.tone(150, 0.16, 'sawtooth', 0.05); },
    ui: function () { this.tone(520, 0.05, 'sine', 0.04); },
    fanfare: function () {
      var notes = [523, 659, 784, 1046, 1318];
      for (var i = 0; i < notes.length; i++) this.tone(notes[i], 0.24, 'sine', 0.06, i * 0.11);
      this.tone(392, 0.4, 'triangle', 0.035, 0.02);
    }
  };

  /* ───────────── 화면 전환 ───────────── */
  function show(name) {
    var ids = ['screen-home', 'screen-stages', 'screen-play', 'screen-gallery'];
    for (var i = 0; i < ids.length; i++) {
      var e = $(ids[i]);
      if (e) e.classList.toggle('is-active', ids[i] === 'screen-' + name);
    }
  }

  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('is-on');
    if (S.toastTimer) clearTimeout(S.toastTimer);
    S.toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, 1600);
  }

  /* ───────────── 아트 그리기 (canvas) ───────────── */
  function drawArt(p, canvas, px, locked) {
    var n = p.size;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(n * px * dpr);
    canvas.height = Math.round(n * px * dpr);
    canvas.style.width = (n * px) + 'px';
    canvas.style.height = (n * px) + 'px';
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, n * px, n * px);
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        var i = r * n + c;
        if (!p.solution[i]) continue;
        var color = locked ? 'rgba(91,74,107,.11)' : (NS_PALETTE[p.colors[i]] || '#5b4a6b');
        ctx.fillStyle = color;
        var x = c * px + 0.4, y = r * px + 0.4, w = px - 0.8, h = px - 0.8;
        var rad = Math.max(0.8, px * 0.16);
        if (ctx.roundRect) {
          ctx.beginPath(); ctx.roundRect(x, y, w, h, rad); ctx.fill();
        } else {
          ctx.fillRect(x, y, w, h);
        }
      }
    }
  }

  function drawLocked(canvas, n, px) {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(n * px * dpr);
    canvas.height = Math.round(n * px * dpr);
    canvas.style.width = (n * px) + 'px';
    canvas.style.height = (n * px) + 'px';
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, n * px, n * px);
    ctx.fillStyle = 'rgba(91,74,107,.055)';
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        ctx.beginPath();
        ctx.arc(c * px + px / 2, r * px + px / 2, Math.max(0.6, px * 0.11), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /* ───────────── 홈 ───────────── */
  function renderHome() {
    var id = S.save.progress.lastStage || 1;
    var list = NS.allPuzzles();
    var p = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) p = list[i];
    if (!p) p = list[0];
    var rec = S.save.cleared[String(p.id)];
    $('continue-sub').textContent = p.id + '탄 · ' + (rec ? p.name : '???') + ' · ' + p.size + '×' + p.size;
    $('gallery-sub').textContent = clearedCount() + ' / ' + list.length + ' 전시';

    var today = todayStr();
    var daily = S.save.daily[today];
    var dsize = (NS.dayNumber(today) % 2 === 0) ? 8 : 10;
    $('daily-sub').textContent = daily
      ? '오늘 완성 ✓ · ' + fmtTime(daily.t)
      : dsize + '×' + dsize + ' · 매일 새 퍼즐';

    $('sound-ico-home').textContent = S.save.settings.sound ? '🔊' : '🔇';
    $('sound-sub-home').textContent = S.save.settings.sound ? '켜짐 · 효과음' : '꺼짐 · 조용히';
    $('btn-sound').textContent = S.save.settings.sound ? '🔊' : '🔇';
  }

  /* ───────────── 스테이지 선택 ───────────── */
  function clearedInGroup(g) {
    var n = 0;
    for (var i = g.from; i <= g.to; i++) if (S.save.cleared[String(i)]) n++;
    return n;
  }

  function renderTabs() {
    var box = $('stage-tabs');
    box.innerHTML = '';
    GROUPS.forEach(function (g) {
      var b = el('button', 'tab' + (S.tab === g.key ? ' is-on' : ''));
      b.innerHTML = g.label + '<small>' + clearedInGroup(g) + '/' + (g.to - g.from + 1) + '</small>';
      b.addEventListener('click', function () {
        S.tab = g.key;
        Sound.ui();
        renderStages();
      });
      box.appendChild(b);
    });
  }

  function renderStages() {
    renderTabs();
    var group = GROUPS[0];
    for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i].key === S.tab) group = GROUPS[i];
    var grid = $('stage-grid');
    grid.innerHTML = '';
    for (var id = group.from; id <= group.to; id++) {
      var p = NS.puzzleById(id);
      var rec = S.save.cleared[String(id)];
      var b = el('button', 'stage-btn' + (rec ? ' is-clear' : ''));
      b.setAttribute('data-stage', String(id));
      if (rec) {
        b.appendChild(el('span', 'sb-check', '✓'));
        var cvs = document.createElement('canvas');
        cvs.className = 'sb-preview';
        drawArt(p, cvs, Math.floor(26 / p.size), false);
        b.appendChild(cvs);
      } else {
        var no = el('span', 'sb-no', String(id));
        b.appendChild(no);
      }
      b.appendChild(el('span', 'sb-size', p.size + '×' + p.size));
      b.appendChild(el('span', 'sb-name', rec ? p.name : '???'));
      b.addEventListener('click', function () {
        Sound.ui();
        startStage(parseInt(this.getAttribute('data-stage'), 10));
      });
      grid.appendChild(b);
    }
    $('stages-progress').textContent = clearedCount() + ' / 40 완성';
  }

  /* ───────────── 플레이 ───────────── */
  function autoMark() { return !!S.save.settings.autoMark; }

  function startStage(id) {
    var p = NS.puzzleById(id);
    if (!p) return;
    S.from = 'stages';
    startGame(p);
  }

  function startDaily(dateStr) {
    var p = NS.makeDaily(dateStr || todayStr());
    S.from = 'home';
    startGame(p);
  }

  function startGame(p) {
    if (S.timer) { clearInterval(S.timer); S.timer = null; }
    if (S.clearTimer) { clearTimeout(S.clearTimer); S.clearTimer = null; }
    S.game = NS.newGame(p);
    S.mode = 'paint';
    show('play');
    $('play-title').textContent = p.kind === 'daily' ? '오늘의 도트' : ('제' + p.id + '탄');
    $('play-sub').textContent = p.size + '×' + p.size + ' · ' + (p.kind === 'daily' ? p.date : groupName(p.size));
    $('hint-badge').textContent = '0';
    setMode('paint', true);
    buildBoard();
    updateHUD();
    startTimer();
  }

  function groupName(size) {
    if (size === 5) return '입문';
    if (size === 8) return '보통';
    if (size === 10) return '어려움';
    return '장인';
  }

  function startTimer() {
    if (S.timer) clearInterval(S.timer);
    S.timer = setInterval(function () {
      if (!S.game || S.game.done || S.game.failed) return;
      S.game.elapsed += 1;
      $('play-timer').textContent = fmtTime(S.game.elapsed);
    }, 1000);
  }

  function buildBoard() {
    var g = S.game, n = g.size;
    $('play-timer').textContent = fmtTime(0);
    $('col-clues').innerHTML = '';
    $('row-clues').innerHTML = '';
    var c, r;
    for (c = 0; c < n; c++) {
      var cc = el('div', 'col-clue');
      cc.setAttribute('data-col', String(c));
      for (var k = 0; k < g.cols[c].length; k++) {
        if (g.cols[c][k] === 0) continue;
        cc.appendChild(el('span', '', String(g.cols[c][k])));
      }
      $('col-clues').appendChild(cc);
    }
    for (r = 0; r < n; r++) {
      var rc = el('div', 'row-clue');
      rc.setAttribute('data-row', String(r));
      for (var j = 0; j < g.rows[r].length; j++) {
        if (g.rows[r][j] === 0) continue;
        rc.appendChild(el('span', '', String(g.rows[r][j])));
      }
      $('row-clues').appendChild(rc);
    }
    var grid = $('grid');
    grid.innerHTML = '';
    grid.className = 'grid';
    S.cellEls = [];
    for (r = 0; r < n; r++) {
      for (c = 0; c < n; c++) {
        var cell = el('div', 'cell');
        cell.setAttribute('data-idx', String(r * n + c));
        var cls = '';
        if ((c + 1) % 5 === 0 && c < n - 1) cls += ' edge-r';
        if ((r + 1) % 5 === 0 && r < n - 1) cls += ' edge-b';
        cell.dataset.edge = cls;
        cell.style.setProperty('--c', NS_PALETTE[g.colors[r * n + c]] || '#5b4a6b');
        cell.style.setProperty('--d', String(r + c));
        grid.appendChild(cell);
        S.cellEls.push(cell);
      }
    }
    layoutBoard();
    syncCells();
    renderCluesDone();
    $('btn-automark').textContent = '자동 × ' + (autoMark() ? '켜짐' : '꺼짐');
    $('btn-automark').classList.toggle('is-on', autoMark());
  }

  function layoutBoard() {
    var g = S.game;
    if (!g) return;
    var area = $('board-area');
    var cs = window.getComputedStyle(area);
    var padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    var padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    var availW = Math.max(180, area.clientWidth - padX - 2);
    var availH = Math.max(180, area.clientHeight - padY - 2);
    var n = g.size;
    var maxRow = 1, maxCol = 1, i;
    for (i = 0; i < n; i++) {
      maxRow = Math.max(maxRow, g.rows[i].length);
      maxCol = Math.max(maxCol, g.cols[i].length);
    }
    var best = 16, cell;
    for (cell = NS.TUNING.maxCell; cell >= 14; cell--) {
      var gw = Math.max(22, maxRow * (cell * 0.46) + 8);
      var gh = Math.max(20, maxCol * (cell * 0.5) + 8);
      if (gw + n * cell <= availW && gh + n * cell <= availH) { best = cell; break; }
    }
    var pa = $('play-area');
    pa.style.setProperty('--cell', best + 'px');
    pa.style.setProperty('--gutter-w', Math.max(22, maxRow * (best * 0.46) + 8) + 'px');
    pa.style.setProperty('--gutter-h', Math.max(20, maxCol * (best * 0.5) + 8) + 'px');
    pa.style.setProperty('--n', String(n));
    $('grid').style.setProperty('--n', String(n));
    g.cellPx = best;
    return best;
  }

  function syncCells() {
    var g = S.game;
    if (!g) return;
    for (var i = 0; i < S.cellEls.length; i++) {
      var cell = S.cellEls[i];
      var v = g.cells[i];
      var cls = 'cell' + (cell.dataset.edge || '');
      if (v === 1) cls += ' filled';
      else if (v === 2) cls += ' marked';
      if (cell.className !== cls) cell.className = cls;
    }
  }

  function renderCluesDone() {
    var g = S.game, n = g.size, i;
    if (!g) return;
    var cols = $('col-clues').children;
    for (i = 0; i < cols.length; i++) cols[i].classList.toggle('is-done', !!g.lineCols[i]);
    var rows = $('row-clues').children;
    for (i = 0; i < rows.length; i++) rows[i].classList.toggle('is-done', !!g.lineRows[i]);
  }

  function updateHUD() {
    var g = S.game;
    if (!g) return;
    var box = $('hearts');
    boxinner(box, g.hearts);
    $('hint-badge').textContent = String(g.hints);
    $('play-progress').textContent = Math.max(0, g.totalFilled - g.filled) + '칸';
    $('btn-undo').disabled = !g.undoStack.length;
    $('btn-hint').disabled = !!g.done || !!g.failed;
  }

  function boxinner(box, hearts) {
    if (box.childElementCount !== NS.TUNING.hearts) {
      box.innerHTML = '';
      for (var i = 0; i < NS.TUNING.hearts; i++) box.appendChild(el('span', 'h', '♥'));
    }
    for (var k = 0; k < box.children.length; k++) {
      box.children[k].classList.toggle('off', k >= hearts);
    }
  }

  function setMode(mode, silent) {
    S.mode = mode;
    $('mode-paint').classList.toggle('is-on', mode === 'paint');
    $('mode-mark').classList.toggle('is-on', mode === 'mark');
    if (!silent) Sound.ui();
  }

  function flashCell(idx, cls) {
    var cell = S.cellEls[idx];
    if (!cell) return;
    cell.classList.add(cls);
    setTimeout(function () { cell.classList.remove(cls); }, 480);
  }

  function handle(ev) {
    var g = S.game;
    var solved = false, failed = false;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.type === 'set') {
        if (e.v === 1) Sound.tick(); else if (e.v === 2) Sound.cross();
      } else if (e.type === 'hint') {
        Sound.tone(880, 0.12, 'sine', 0.05);
        flashCell(e.idx, 'hint-pop');
      } else if (e.type === 'mistake') {
        Sound.error();
        flashCell(e.idx, 'oops');
        toast(e.show === 2 ? '앗, 여기는 빈 칸이에요' : '여기는 색칠하는 칸이에요');
      } else if (e.type === 'line') {
        Sound.line();
      } else if (e.type === 'solved') {
        solved = true;
      } else if (e.type === 'failed') {
        failed = true;
      }
    }
    syncCells();
    renderCluesDone();
    updateHUD();
    if (solved) finishGame();
    else if (failed) failGame();
  }

  /* ───────────── 완성 · 실패 ───────────── */
  function finishGame() {
    var g = S.game;
    if (!g || g.recorded) return;
    g.recorded = true;
    if (S.timer) { clearInterval(S.timer); S.timer = null; }
    var rec = {
      t: Math.round(g.elapsed), m: g.mistakes, h: g.hints, d: todayStr()
    };
    if (g.kind === 'stage') {
      S.save.cleared[String(g.id)] = rec;
      var nextId = Math.min(40, g.id + 1);
      if (g.id >= (S.save.progress.lastStage || 1)) S.save.progress.lastStage = nextId;
    } else {
      S.save.daily[g.date] = rec;
      var last = S.save.streak.last;
      var diff = last ? NS.dayNumber(g.date) - NS.dayNumber(last) : -1;
      if (diff === 1) S.save.streak.count = (S.save.streak.count || 0) + 1;
      else if (diff === 0) S.save.streak.count = Math.max(1, S.save.streak.count || 1);
      else S.save.streak.count = 1;
      S.save.streak.last = g.date;
    }
    persist();
    Sound.fanfare();
    $('grid').classList.add('reveal');
    $('btn-undo').disabled = true;
    $('btn-hint').disabled = true;
    S.clearTimer = setTimeout(function () { openClear(g, rec); }, 1050);
  }

  function openClear(g, rec) {
    var p = g.kind === 'daily' ? { size: g.size, solution: g.solution, colors: g.colors, name: g.name, theme: '데일리' }
      : (NS.puzzleById(g.id) || { size: g.size, solution: g.solution, colors: g.colors, name: g.name, theme: '' });
    var canvas = document.createElement('canvas');
    var px = Math.max(8, Math.floor(210 / g.size));
    drawArt(p, canvas, px, false);
    var box = $('clear-art');
    box.innerHTML = '';
    box.appendChild(canvas);
    $('clear-name').textContent = p.name;
    $('clear-theme').textContent = (p.theme ? p.theme + ' · ' : '') + g.size + '×' + g.size +
      (g.kind === 'daily' ? ' · ' + g.date : '');
    $('clear-time').textContent = fmtTime(rec.t);
    $('clear-mistakes').textContent = String(rec.m);
    $('clear-hints').textContent = String(rec.h);
    $('btn-next').textContent = g.kind === 'daily' ? '갤러리에 걸기' : (g.id >= 40 ? '갤러리 보기' : '다음 퍼즐');
    S.lastClear = { kind: g.kind, id: g.id, date: g.date };
    $('overlay-clear').classList.add('is-on');
    $('overlay-clear').setAttribute('aria-hidden', 'false');
  }

  function closeOverlays() {
    var ids = ['overlay-clear', 'overlay-fail', 'overlay-art'];
    for (var i = 0; i < ids.length; i++) {
      var o = $(ids[i]);
      o.classList.remove('is-on');
      o.setAttribute('aria-hidden', 'true');
    }
  }

  function failGame() {
    if (S.timer) { clearInterval(S.timer); S.timer = null; }
    Sound.error();
    $('overlay-fail').classList.add('is-on');
    $('overlay-fail').setAttribute('aria-hidden', 'false');
  }

  /* ───────────── 갤러리 ───────────── */
  function renderGallery() {
    var wall = $('gallery-grid');
    wall.innerHTML = '';
    var list = NS.allPuzzles();
    var any = false;
    list.forEach(function (p) {
      var rec = S.save.cleared[String(p.id)];
      wall.appendChild(frameFor(p, rec, false));
      if (rec) any = true;
    });
    var dates = Object.keys(S.save.daily).sort().reverse();
    dates.forEach(function (d) {
      if (S.save.daily[d]) any = true;
      wall.appendChild(frameFor(NS.makeDaily(d), S.save.daily[d], true));
    });
    $('gallery-empty').classList.toggle('is-on', !any);
    $('gallery-count').textContent = clearedCount() + ' / 40 전시' +
      (dates.length ? ' · 데일리 ' + dates.length : '');
  }

  function frameFor(p, rec, isDaily) {
    var f = el('button', 'frame' + (rec ? '' : ' locked'));
    var px = Math.max(4, Math.floor((isDaily ? 74 : 96) / p.size));
    var cvs = document.createElement('canvas');
    cvs.className = 'f-art';
    if (rec) drawArt(p, cvs, px, false);
    else drawLocked(cvs, p.size, px);
    f.appendChild(cvs);
    if (isDaily) f.appendChild(el('span', 'f-daily', p.date.slice(5)));
    f.appendChild(el('span', 'f-name', rec ? p.name : (isDaily ? '오늘의 도트' : '???')));
    f.appendChild(el('span', 'f-theme', rec
      ? (isDaily ? p.date + ' · ' + p.size + '×' + p.size : (p.theme ? p.theme + ' · ' : '') + p.size + '×' + p.size)
      : '미완성'));
    f.addEventListener('click', function () {
      Sound.ui();
      if (!rec) {
        if (isDaily) startDaily(p.date);
        else startStage(p.id);
        return;
      }
      openArt(p, rec, isDaily);
    });
    return f;
  }

  function openArt(p, rec, isDaily) {
    var canvas = document.createElement('canvas');
    var px = Math.max(8, Math.floor(230 / p.size));
    drawArt(p, canvas, px, false);
    var box = $('art-big');
    box.innerHTML = '';
    box.appendChild(canvas);
    $('art-name').textContent = p.name;
    $('art-meta').textContent = (isDaily ? p.date + ' · 데일리' : (p.theme ? p.theme + ' · ' : '') + p.size + '×' + p.size) +
      (rec ? ' · ' + fmtTime(rec.t) + ' · 실수 ' + rec.m : '');
    $('overlay-art').classList.add('is-on');
    $('overlay-art').setAttribute('aria-hidden', 'false');
  }

  /* ───────────── 입력 ───────────── */
  function cellIndexAt(x, y) {
    var grid = $('grid');
    var rect = grid.getBoundingClientRect();
    var g = S.game;
    if (!g || !rect.width) return -1;
    var n = g.size;
    var c = Math.floor((x - rect.left) / (rect.width / n));
    var r = Math.floor((y - rect.top) / (rect.height / n));
    if (r < 0 || c < 0 || r >= n || c >= n) return -1;
    return r * n + c;
  }

  function bindGrid() {
    var grid = $('grid');
    grid.addEventListener('pointerdown', function (e) {
      var g = S.game;
      if (!g || g.done || g.failed) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      Sound.init();
      e.preventDefault();
      var idx = cellIndexAt(e.clientX, e.clientY);
      if (idx < 0) return;
      S.drag = { id: e.pointerId, last: idx };
      try { grid.setPointerCapture(e.pointerId); } catch (err) {}
      handle(NS.beginStroke(g, idx, S.mode, autoMark()));
    }, { passive: false });

    grid.addEventListener('pointermove', function (e) {
      if (!S.drag || S.drag.id !== e.pointerId) return;
      var g = S.game;
      if (!g || g.done || g.failed) return;
      var idx = cellIndexAt(e.clientX, e.clientY);
      if (idx < 0 || idx === S.drag.last) return;
      S.drag.last = idx;
      e.preventDefault();
      handle(NS.strokeTo(g, idx, autoMark()));
    }, { passive: false });

    function up(e) {
      if (!S.drag || S.drag.id !== e.pointerId) return;
      S.drag = null;
      NS.endStroke(S.game);
      updateHUD();
    }
    grid.addEventListener('pointerup', up);
    grid.addEventListener('pointercancel', up);
    grid.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  /* ───────────── 테스트 훅 ───────────── */
  function snapshot() {
    var g = S.game;
    if (!g) return null;
    return {
      kind: g.kind, id: g.id, date: g.date, size: g.size,
      cells: g.cells.join(''),
      hearts: g.hearts, mistakes: g.mistakes, hints: g.hints,
      filled: g.filled, total: g.totalFilled,
      done: !!g.done, failed: !!g.failed,
      lineRows: g.lineRows.join(''), lineCols: g.lineCols.join(''),
      undo: g.undoStack.length, elapsed: g.elapsed,
      cellPx: g.cellPx || 0
    };
  }

  function testTap(idx, mode) {
    var g = S.game;
    if (!g) return null;
    var ev = NS.beginStroke(g, idx, mode || S.mode, autoMark());
    NS.endStroke(g);
    handle(ev);
    return snapshot();
  }

  function testSolutionCells() {
    var g = S.game, out = [];
    for (var i = 0; i < g.solution.length; i++) if (g.solution[i]) out.push(i);
    return out;
  }

  function testSolve() {
    var g = S.game;
    if (!g) return null;
    for (var i = 0; i < g.solution.length; i++) {
      if (g.solution[i] && g.cells[i] !== 1) {
        var ev = NS.beginStroke(g, i, 'paint', autoMark());
        NS.endStroke(g);
        handle(ev);
        if (g.done) break;
      }
    }
    return snapshot();
  }

  function testClearAll() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
    S.save = defaultSave();
    persist();
    renderHome();
  }

  function layoutMetrics() {
    var grid = $('grid');
    var r = grid.getBoundingClientRect();
    var area = $('board-area').getBoundingClientRect();
    var clueCols = $('col-clues').getBoundingClientRect();
    var clueRows = $('row-clues').getBoundingClientRect();
    var toolbar = document.querySelector('.toolbar').getBoundingClientRect();
    return {
      cell: S.game ? S.game.cellPx : 0,
      grid: { w: r.width, h: r.height, l: r.left, t: r.top, r: r.right, b: r.bottom },
      area: { w: area.width, h: area.height, l: area.left, t: area.top, r: area.right, b: area.bottom },
      clueTop: { l: clueCols.left, t: clueCols.top, r: clueCols.right, b: clueCols.bottom },
      clueLeft: { l: clueRows.left, t: clueRows.top, r: clueRows.right, b: clueRows.bottom },
      toolbar: { t: toolbar.top, b: toolbar.bottom },
      hasOverflow: document.documentElement.scrollWidth > window.innerWidth + 1 ||
                   document.documentElement.scrollHeight > window.innerHeight + 1
    };
  }

  window.NS_TEST = {
    startStage: startStage,
    startDaily: startDaily,
    snapshot: snapshot,
    tap: testTap,
    solve: testSolve,
    solutionCells: testSolutionCells,
    undo: function () { handle(NS.undo(S.game)); return snapshot(); },
    hint: function () { handle(NS.useHint(S.game, autoMark())); return snapshot(); },
    setMode: setMode,
    setAutoMark: function (on) {
      S.save.settings.autoMark = !!on;
      persist();
      $('btn-automark').textContent = '자동 × ' + (on ? '켜짐' : '꺼짐');
      $('btn-automark').classList.toggle('is-on', !!on);
    },
    layout: layoutMetrics,
    daily: function (dateStr) { return NS.makeDaily(dateStr); },
    home: function () { show('home'); renderHome(); },
    gallery: function () { show('gallery'); renderGallery(); },
    closeOverlays: closeOverlays,
    save: function () { return JSON.parse(JSON.stringify(S.save)); },
    clearSave: testClearAll,
    screen: function () {
      var ids = ['home', 'stages', 'play', 'gallery'];
      for (var i = 0; i < ids.length; i++) {
        if ($('screen-' + ids[i]).classList.contains('is-active')) return ids[i];
      }
      return '';
    }
  };

  /* ───────────── 이벤트 연결 ───────────── */
  function bindUI() {
    $('btn-continue').addEventListener('click', function () {
      Sound.ui(); startStage(S.save.progress.lastStage || 1);
    });
    $('btn-stages').addEventListener('click', function () {
      Sound.ui(); renderStages(); show('stages');
    });
    $('btn-daily').addEventListener('click', function () {
      Sound.ui(); startDaily(todayStr());
    });
    $('btn-gallery').addEventListener('click', function () {
      Sound.ui(); renderGallery(); show('gallery');
    });
    $('btn-sound-home').addEventListener('click', toggleSound);
    $('btn-sound').addEventListener('click', toggleSound);
    $('btn-stages-back').addEventListener('click', function () { Sound.ui(); show('home'); renderHome(); });
    $('btn-gallery-back').addEventListener('click', function () { Sound.ui(); show('home'); renderHome(); });
    $('btn-play-back').addEventListener('click', function () {
      Sound.ui();
      if (S.timer) { clearInterval(S.timer); S.timer = null; }
      closeOverlays();
      if (S.from === 'stages') { renderStages(); show('stages'); }
      else { renderHome(); show('home'); }
    });
    $('mode-paint').addEventListener('click', function () { setMode('paint'); });
    $('mode-mark').addEventListener('click', function () { setMode('mark'); });
    $('btn-automark').addEventListener('click', function () {
      S.save.settings.autoMark = !S.save.settings.autoMark;
      persist();
      $('btn-automark').textContent = '자동 × ' + (S.save.settings.autoMark ? '켜짐' : '꺼짐');
      $('btn-automark').classList.toggle('is-on', S.save.settings.autoMark);
      Sound.ui();
    });
    $('btn-undo').addEventListener('click', function () {
      if (!S.game) return;
      Sound.ui();
      handle(NS.undo(S.game));
    });
    $('btn-hint').addEventListener('click', function () {
      if (!S.game) return;
      Sound.init();
      handle(NS.useHint(S.game, autoMark()));
    });
    $('btn-retry').addEventListener('click', function () {
      Sound.ui();
      closeOverlays();
      startGame(NS.puzzleById(S.game.id) || S.game);
    });
    $('btn-fail-home').addEventListener('click', function () {
      Sound.ui(); closeOverlays(); renderHome(); show('home');
    });
    $('btn-next').addEventListener('click', function () {
      Sound.ui();
      var last = S.lastClear;
      closeOverlays();
      if (!last) { renderHome(); show('home'); return; }
      if (last.kind === 'daily') { renderGallery(); show('gallery'); return; }
      if (last.id >= 40) { renderGallery(); show('gallery'); return; }
      startStage(last.id + 1);
    });
    $('btn-clear-gallery').addEventListener('click', function () {
      Sound.ui(); closeOverlays(); renderGallery(); show('gallery');
    });
    $('btn-clear-home').addEventListener('click', function () {
      Sound.ui(); closeOverlays(); renderHome(); show('home');
    });
    $('btn-art-close').addEventListener('click', function () {
      Sound.ui(); $('overlay-art').classList.remove('is-on');
      $('overlay-art').setAttribute('aria-hidden', 'true');
    });
    window.addEventListener('resize', function () { if (S.game) layoutBoard(); });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { if (S.game) layoutBoard(); }, 240);
    });
  }

  function toggleSound() {
    S.save.settings.sound = !S.save.settings.sound;
    persist();
    $('sound-ico-home').textContent = S.save.settings.sound ? '🔊' : '🔇';
    $('sound-sub-home').textContent = S.save.settings.sound ? '켜짐 · 효과음' : '꺼짐 · 조용히';
    $('btn-sound').textContent = S.save.settings.sound ? '🔊' : '🔇';
    if (S.save.settings.sound) Sound.ui();
  }

  /* ───────────── 시작 ───────────── */
  function init() {
    S.save = loadSave();
    bindUI();
    bindGrid();
    renderHome();
    show('home');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
