/* 🔢 스도쿠 가든 — game.js
 * 화면 전환 · 보드 · 하이라이트 · 메모 · 되돌리기 · 힌트 · 하트 · 소리 · 저장
 */
(function () {
  'use strict';

  var C = window.SudokuCore;
  var STAGES = window.SUDOKU_STAGES || [];
  var KEY = 'sudokugarden.v1';

  var $ = function (id) { return document.getElementById(id); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ───────────────── 저장 ───────────────── */
  function defaults() {
    return {
      unlocked: 1,
      stages: {},          // id -> {stars, best, mistakes, hints, at}
      daily: { sets: {}, lastKey: null, streak: 0 },
      sound: true
    };
  }

  function load() {
    var d = defaults();
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          d.unlocked = clamp(o.unlocked | 0, 1, STAGES.length || 40);
          d.stages = o.stages && typeof o.stages === 'object' ? o.stages : {};
          d.daily = o.daily && typeof o.daily === 'object' ? o.daily : d.daily;
          d.daily.sets = d.daily.sets || {};
          d.sound = o.sound !== false;
        }
      }
    } catch (e) { /* 손상된 저장은 무시하고 새로 시작 */ }
    return d;
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(DATA)); } catch (e) { /* 저장 불가 환경 무시 */ }
  }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  var DATA = load();

  /* ───────────────── 상태 ───────────────── */
  var S = {
    view: 'home',
    mode: 'stage',        // 'stage' | 'daily'
    stageId: 1,
    dailyKey: null,
    levelName: '',
    diffName: '',
    diff: 0,
    puzzle: '',
    solution: '',
    values: [],
    notes: [],
    givens: [],
    hintCells: {},
    wrong: {},
    selected: -1,
    memo: false,
    lastDigit: 0,
    hearts: 3,
    mistakes: 0,
    hintsLeft: 3,
    history: [],
    running: false,
    elapsed: 0,
    timer: null,
    finished: false,
    dailyCache: null,
    dailyCacheKey: null
  };

  /* ───────────────── 소리 ───────────────── */
  var AC = null;
  function audio() {
    if (!DATA.sound) return null;
    if (!AC) {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      try { AC = new Ctor(); } catch (e) { return null; }
    }
    if (AC.state === 'suspended') { try { AC.resume(); } catch (e) {} }
    return AC;
  }

  function tone(freq, dur, type, gain, delay, slideTo) {
    var ac = audio();
    if (!ac) return;
    var t0 = ac.currentTime + (delay || 0);
    var osc = ac.createOscillator();
    var g = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.09, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(ac.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
  }

  var SFX = {
    block: function () { tone(520, 0.07, 'triangle', 0.1, 0, 660); tone(1040, 0.04, 'sine', 0.03); },
    note: function () { tone(880, 0.035, 'square', 0.03); },
    erase: function () { tone(300, 0.07, 'triangle', 0.07, 0, 220); },
    line: function () {
      tone(659, 0.12, 'sine', 0.07, 0);
      tone(784, 0.12, 'sine', 0.07, 0.08);
      tone(988, 0.18, 'sine', 0.07, 0.16);
    },
    hint: function () { tone(700, 0.18, 'sine', 0.07, 0, 1050); },
    error: function () { tone(190, 0.16, 'sawtooth', 0.05, 0, 140); },
    win: function () {
      var seq = [523, 659, 784, 1047, 1319];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.24, 'sine', 0.075, i * 0.11);
      tone(1572, 0.5, 'triangle', 0.05, 0.62);
    },
    tap: function () { tone(640, 0.04, 'sine', 0.04); }
  };

  /* ───────────────── DOM ───────────────── */
  var boardEl, numpadEl, heartsEl, toastEl;

  function buildBoard() {
    boardEl = $('board');
    boardEl.innerHTML = '';
    var frag = document.createDocumentFragment();
    for (var i = 0; i < 81; i++) {
      var r = (i / 9) | 0, c = i % 9;
      var cell = document.createElement('div');
      cell.className = 'cell';
      if (c % 3 === 2 && c !== 8) cell.classList.add('br');
      if (r % 3 === 2 && r !== 8) cell.classList.add('bb');
      cell.dataset.i = i;
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-label', (r + 1) + '행 ' + (c + 1) + '열');
      frag.appendChild(cell);
    }
    boardEl.appendChild(frag);

    boardEl.addEventListener('click', function (ev) {
      var cell = ev.target.closest('.cell');
      if (!cell) return;
      selectCell(+cell.dataset.i);
    });

    numpadEl = $('numpad');
    numpadEl.innerHTML = '';
    for (var d = 1; d <= 9; d++) {
      var b = document.createElement('button');
      b.className = 'num-btn';
      b.dataset.d = d;
      b.type = 'button';
      b.setAttribute('aria-label', d + ' 입력');
      b.innerHTML = '<span class="n">' + d + '</span><span class="c">9</span>';
      numpadEl.appendChild(b);
    }
    numpadEl.addEventListener('click', function (ev) {
      var b = ev.target.closest('.num-btn');
      if (!b) return;
      SFX.tap();
      inputDigit(+b.dataset.d);
    });
  }

  /* ───────────────── 렌더: 보드 ───────────────── */
  function bitCount(m) { var n = 0; while (m) { m &= m - 1; n++; } return n; }

  function renderBoard() {
    var hl = S.lastDigit;
    if (S.selected >= 0 && S.values[S.selected]) hl = S.values[S.selected];
    var selR = S.selected >= 0 ? (S.selected / 9) | 0 : -1;
    var selC = S.selected >= 0 ? S.selected % 9 : -1;
    var selB = S.selected >= 0 ? C.BOX[S.selected] : -1;

    for (var i = 0; i < 81; i++) {
      var cell = boardEl.children[i];
      var v = S.values[i];
      var cls = 'cell';
      var r = (i / 9) | 0, c = i % 9;
      if (c % 3 === 2 && c !== 8) cls += ' br';
      if (r % 3 === 2 && r !== 8) cls += ' bb';
      if (S.selected >= 0) {
        if (r === selR || c === selC || C.BOX[i] === selB) cls += ' peer';
        if (i === S.selected) cls += ' sel';
      }
      if (hl && v === hl) cls += ' same';
      if (S.givens[i]) cls += ' given';
      if (S.hintCells[i]) cls += ' hintval';
      if (S.wrong[i]) cls += ' wrong';

      cell.className = cls;
      cell.setAttribute('aria-label',
        (r + 1) + '행 ' + (c + 1) + '열' + (v ? ', ' + v : (S.notes[i] ? ', 메모 ' + bitCount(S.notes[i]) + '개' : ', 빈 칸')));

      var html = '';
      if (v) {
        html = '<span class="val">' + v + '</span>';
      } else if (S.notes[i]) {
        html = '<span class="notes">';
        for (var d = 1; d <= 9; d++) html += '<span>' + ((S.notes[i] >> (d - 1)) & 1 ? d : '') + '</span>';
        html += '</span>';
      }
      if (cell.innerHTML !== html) cell.innerHTML = html;
    }
    var leftN = 0;
    for (var q = 0; q < 81; q++) if (+S.values[q] !== +S.solution[q]) leftN++;
    var leftEl = document.getElementById('play-left');
    if (leftEl) leftEl.textContent = '빈 칸 ' + leftN;
    renderPad();
  }

  function renderPad() {
    var counts = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (var i = 0; i < 81; i++) {
      if (S.values[i] && S.values[i] === +S.solution[i]) counts[S.values[i]]++;
    }
    var hl = S.lastDigit;
    if (S.selected >= 0 && S.values[S.selected]) hl = S.values[S.selected];
    for (var d = 1; d <= 9; d++) {
      var b = numpadEl.children[d - 1];
      var left = 9 - counts[d];
      b.classList.toggle('done', left <= 0);
      b.classList.toggle('active', hl === d && left > 0);
      var cc = b.querySelector('.c');
      cc.textContent = left <= 0 ? '✓' : left;
    }
  }

  /* ───────────────── 선택 · 입력 ───────────────── */
  function selectCell(i) {
    if (!S.running) return;
    S.selected = i;
    if (S.values[i]) S.lastDigit = S.values[i];
    SFX.tap();
    renderBoard();
  }

  function pushHistory() {
    S.history.push({
      values: S.values.slice(),
      notes: S.notes.slice(),
      wrong: Object.keys(S.wrong).map(Number),
      hintCells: Object.keys(S.hintCells).map(Number)
    });
    if (S.history.length > 240) S.history.shift();
  }

  function clearPeerNotes(i, d) {
    var bit = 1 << (d - 1);
    var r = (i / 9) | 0, c = i % 9, b = C.BOX[i];
    for (var j = 0; j < 81; j++) {
      if (j === i) continue;
      if (((j / 9) | 0) === r || j % 9 === c || C.BOX[j] === b) S.notes[j] &= ~bit;
    }
  }

  function inputDigit(d) {
    if (!S.running) return;
    S.lastDigit = d;
    var i = S.selected;
    if (i < 0) {
      toast('칸을 먼저 골라 주세요');
      renderBoard();
      return;
    }
    if (S.givens[i]) {
      renderBoard();
      return;
    }
    if (S.memo) {
      if (S.values[i]) { renderBoard(); return; }
      pushHistory();
      var bit = 1 << (d - 1);
      S.notes[i] ^= bit;
      SFX.note();
      renderBoard();
      return;
    }
    if (S.values[i] === d && !S.wrong[i]) { renderBoard(); return; }
    pushHistory();
    var wasWrong = !!S.wrong[i];
    S.values[i] = d;
    S.notes[i] = 0;
    var correct = d === +S.solution[i];
    if (correct) {
      delete S.wrong[i];
      delete S.hintCells[i];
      clearPeerNotes(i, d);
      SFX.block();
      renderBoard();
      flashIfLineDone(i);
      checkWin();
    } else {
      S.wrong[i] = true;
      if (!wasWrong) {
        S.mistakes++;
        loseHeart();
      }
      SFX.error();
      renderBoard();
    }
  }

  function loseHeart() {
    if (S.hearts > 0) S.hearts--;
    renderHearts(true);
    if (S.hearts <= 0) {
      S.running = false;
      stopTimer();
      setTimeout(function () { showOverlay('fail'); SFX.error(); }, 420);
    }
  }

  function renderHearts(pop) {
    if (!heartsEl) return;
    $$('.heart', heartsEl).forEach(function (h, idx) {
      var lost = idx >= S.hearts;
      h.classList.toggle('lost', lost);
      h.classList.remove('pop');
      if (pop && lost) { void h.offsetWidth; h.classList.add('pop'); }
    });
  }

  function eraseCell() {
    if (!S.running) return;
    var i = S.selected;
    if (i < 0 || S.givens[i]) { toast('지울 칸을 골라 주세요'); return; }
    if (!S.values[i] && !S.notes[i]) return;
    pushHistory();
    S.values[i] = 0;
    S.notes[i] = 0;
    delete S.wrong[i];
    delete S.hintCells[i];
    SFX.erase();
    renderBoard();
  }

  function undo() {
    if (!S.running) return;
    if (!S.history.length) { toast('되돌릴 수가 없어요'); return; }
    var snap = S.history.pop();
    S.values = snap.values;
    S.notes = snap.notes;
    S.wrong = {};
    snap.wrong.forEach(function (i) { S.wrong[i] = true; });
    S.hintCells = {};
    snap.hintCells.forEach(function (i) { S.hintCells[i] = true; });
    SFX.erase();
    renderBoard();
  }

  function hint() {
    if (!S.running) return;
    if (S.hintsLeft <= 0) { toast('힌트를 모두 썼어요'); return; }
    var target = -1;
    if (S.selected >= 0 && !S.values[S.selected] && !S.givens[S.selected]) {
      target = S.selected;
    } else {
      var empties = [];
      for (var i = 0; i < 81; i++) if (!S.values[i]) empties.push(i);
      if (!empties.length) { toast('이미 다 채웠어요'); return; }
      target = empties[(Math.random() * empties.length) | 0];
    }
    pushHistory();
    var d = +S.solution[target];
    S.values[target] = d;
    S.notes[target] = 0;
    S.hintCells[target] = true;
    delete S.wrong[target];
    S.selected = target;
    S.lastDigit = d;
    S.hintsLeft--;
    clearPeerNotes(target, d);
    updateHintBadge();
    SFX.hint();
    renderBoard();
    flashIfLineDone(target);
    checkWin();
  }

  function updateHintBadge() {
    var b = $('hint-count');
    if (b) b.textContent = S.hintsLeft;
    var btn = $('btn-hint');
    if (btn) btn.classList.toggle('dim', S.hintsLeft <= 0);
  }

  function flashIfLineDone(i) {
    var r = (i / 9) | 0, c = i % 9, b = C.BOX[i];
    var rowOk = true, colOk = true, boxOk = true;
    for (var k = 0; k < 9; k++) {
      if (+S.values[r * 9 + k] !== +S.solution[r * 9 + k]) rowOk = false;
      if (+S.values[k * 9 + c] !== +S.solution[k * 9 + c]) colOk = false;
    }
    for (var j = 0; j < 81; j++) {
      if (C.BOX[j] === b && +S.values[j] !== +S.solution[j]) boxOk = false;
    }
    var cells = [];
    if (rowOk) { for (var k2 = 0; k2 < 9; k2++) cells.push(r * 9 + k2); }
    if (colOk) { for (var k3 = 0; k3 < 9; k3++) cells.push(k3 * 9 + c); }
    if (boxOk) { for (var q = 0; q < 81; q++) if (C.BOX[q] === b) cells.push(q); }
    if (!cells.length) return false;
    SFX.line();
    cells.forEach(function (ci) {
      var el = boardEl.children[ci];
      el.classList.remove('flash-line');
      void el.offsetWidth;
      el.classList.add('flash-line');
    });
    if (boxOk && !rowOk && !colOk) toast('꽃밭 한 칸을 다 채웠어요');
    else if (rowOk && !colOk) toast('가로 한 줄을 다 채웠어요');
    else if (colOk && !rowOk) toast('세로 한 줄을 다 채웠어요');
    else toast('한 줄과 꽃밭을 함께 채웠어요');
    return true;
  }

  function checkWin() {
    for (var i = 0; i < 81; i++) {
      if (+S.values[i] !== +S.solution[i]) return false;
    }
    win();
    return true;
  }

  /* ───────────────── 토스트 ───────────────── */
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) toastEl = $('toast');
    toastEl.innerHTML = '';
    var el = document.createElement('div');
    el.className = 'msg';
    el.textContent = msg;
    toastEl.appendChild(el);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.innerHTML = ''; }, 1750);
  }

  /* ───────────────── 타이머 ───────────────── */
  function fmt(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' + m : m) + ':' + (s < 10 ? '0' + s : s);
  }

  function startTimer() {
    stopTimer();
    S.timer = setInterval(function () {
      if (!S.running) return;
      S.elapsed++;
      $('timer').textContent = fmt(S.elapsed);
    }, 1000);
    $('timer').textContent = fmt(S.elapsed);
  }

  function stopTimer() {
    if (S.timer) { clearInterval(S.timer); S.timer = null; }
  }

  /* ───────────────── 게임 시작 ───────────────── */
  function startStage(id) {
    var st = STAGES[id - 1];
    if (!st) return false;
    if (id > DATA.unlocked) { toast('앞의 꽃밭을 먼저 완주해 주세요'); return false; }
    S.mode = 'stage';
    S.stageId = id;
    S.dailyKey = null;
    S.levelName = st.name;
    S.diffName = st.diffName;
    S.diff = st.diff;
    beginPlay(st.puzzle, st.solution, st.name, st.diffName, st.diff);
    $('play-blurb').textContent = st.blurb || ('빈 칸 ' + st.blanks + '개');
    return true;
  }

  function startDaily(key) {
    var k = key || C.dateKey(new Date());
    var daily = getDaily(k);
    if (!daily) { toast('오늘의 정원을 준비하지 못했어요'); return false; }
    S.mode = 'daily';
    S.dailyKey = k;
    S.stageId = 0;
    S.levelName = '오늘의 정원';
    S.diffName = daily.level.name;
    S.diff = daily.level.blanks >= 48 ? 3 : daily.level.blanks >= 42 ? 2 : 1;
    beginPlay(daily.puzzle, daily.solution, '오늘의 정원', daily.level.name, S.diff);
    $('play-blurb').textContent = '오늘의 정원 · ' + daily.level.emoji + ' ' + daily.level.name;
    return true;
  }

  function beginPlay(puzzle, solution, title, diffText, diff) {
    S.puzzle = puzzle;
    S.solution = solution;
    S.values = C.parse(puzzle);
    S.notes = new Array(81).fill(0);
    S.givens = S.values.map(function (v) { return !!v; });
    S.hintCells = {};
    S.wrong = {};
    S.selected = -1;
    S.memo = false;
    S.lastDigit = 0;
    S.hearts = 3;
    S.mistakes = 0;
    S.hintsLeft = 3;
    S.history = [];
    S.elapsed = 0;
    S.running = true;
    S.finished = false;

    $('play-name').textContent = title === '오늘의 정원' ? '오늘의 정원' : title;
    $('play-diff').textContent = diffText;
    $('play-diff').className = 'diff-chip d' + (diff || 0);
    $('btn-pencil').classList.remove('on');
    $('btn-pencil').setAttribute('aria-pressed', 'false');
    updateHintBadge();
    renderHearts(false);
    renderBoard();
    show('play');
    renderBoard();
    startTimer();
    hideOverlays();
    save();
  }

  function win() {
    if (S.finished) return;
    S.finished = true;
    S.running = false;
    stopTimer();
    SFX.win();

    var stars = (S.mistakes === 0 && S.hintsLeft === 3) ? 3 : (S.mistakes <= 1 && S.hintsLeft >= 2) ? 2 : 1;
    var isDaily = S.mode === 'daily';

    if (isDaily) {
      var sets = DATA.daily.sets;
      var prev = sets[S.dailyKey];
      var best = prev ? Math.max(prev.stars, stars) : stars;
      sets[S.dailyKey] = { stars: best, time: S.elapsed, mistakes: S.mistakes };
      var last = DATA.daily.lastKey;
      if (last !== S.dailyKey) {
        var y = C.keyToDate(S.dailyKey);
        y.setDate(y.getDate() - 1);
        DATA.daily.streak = (last && C.dateKey(y) === last) ? (DATA.daily.streak || 0) + 1 : 1;
        DATA.daily.lastKey = S.dailyKey;
      }
      save();
    } else {
      var rec = DATA.stages[S.stageId];
      DATA.stages[S.stageId] = {
        stars: rec ? Math.max(rec.stars, stars) : stars,
        best: rec && rec.best ? Math.min(rec.best, S.elapsed) : S.elapsed,
        mistakes: S.mistakes,
        at: Date.now()
      };
      DATA.unlocked = Math.max(DATA.unlocked, Math.min(S.stageId + 1, STAGES.length));
      save();
    }

    $('clear-title').textContent = isDaily ? '오늘의 정원' : (S.stageId + '탄 ' + S.levelName);
    $('clear-time').textContent = fmt(S.elapsed);
    $('clear-note').textContent = '실수 ' + S.mistakes + ' · 힌트 ' + (3 - S.hintsLeft);
    $$('#clear-stars span').forEach(function (s, i) {
      s.classList.toggle('on', i < stars);
      s.classList.remove('on');
      if (i < stars) { void s.offsetWidth; s.classList.add('on'); }
    });

    var nextBtn = $('btn-next');
    if (isDaily) {
      nextBtn.textContent = '정원으로';
      nextBtn.dataset.action = 'home';
    } else if (S.stageId < STAGES.length) {
      nextBtn.textContent = '다음 꽃밭으로';
      nextBtn.dataset.action = 'next';
    } else {
      nextBtn.textContent = '정원 산책으로';
      nextBtn.dataset.action = 'stages';
    }
    drawBloom();
    showOverlay('clear');
    renderHome();
  }

  function drawBloom() {
    var box = $('bloom');
    box.innerHTML = '';
    var spots = [
      { x: 2, y: 10, s: 30, c: '#eeb69c', c2: '#d98f6d', d: 0 },
      { x: 40, y: 2, s: 24, c: '#f4dc9a', c2: '#e6c268', d: .1 },
      { x: 76, y: 12, s: 32, c: '#efc3ae', c2: '#d99170', d: .18 },
      { x: 118, y: 1, s: 22, c: '#cfe3c6', c2: '#9dbc9e', d: .26 },
      { x: 150, y: 10, s: 28, c: '#f2c9b0', c2: '#d98f6d', d: .34 },
      { x: 192, y: 2, s: 24, c: '#f4dc9a', c2: '#e6c268', d: .42 },
      { x: 224, y: 12, s: 30, c: '#eeb69c', c2: '#d98f6d', d: .5 },
      { x: 264, y: 3, s: 22, c: '#cfe3c6', c2: '#9dbc9e', d: .58 }
    ];
    spots.forEach(function (p) {
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 40 40');
      svg.setAttribute('width', p.s);
      svg.setAttribute('height', p.s);
      svg.style.left = p.x + 'px';
      svg.style.top = p.y + 'px';
      svg.style.animationDelay = p.d + 's';
      svg.innerHTML = '<g transform="translate(20 20)">' +
        '<circle cx="0" cy="-9" r="7" fill="' + p.c + '"/><circle cx="-9" cy="2" r="7" fill="' + p.c + '"/>' +
        '<circle cx="9" cy="2" r="7" fill="' + p.c + '"/><circle cx="-5" cy="10" r="7" fill="' + p.c + '"/>' +
        '<circle cx="5" cy="10" r="7" fill="' + p.c + '"/><circle r="5" fill="' + p.c2 + '"/></g>';
      box.appendChild(svg);
    });
  }

  /* ───────────────── 화면 전환 ───────────────── */
  function show(view) {
    S.view = view;
    document.body.dataset.view = view;
    $('screen-home').hidden = view !== 'home';
    $('screen-stages').hidden = view !== 'stages';
    $('screen-play').hidden = view !== 'play';
    $('btn-back').hidden = view === 'home';
    $('hearts').hidden = view !== 'play';
    $('btn-sound').hidden = false;
    if (view !== 'play') stopTimer();
    if (view === 'stages') renderStages();
    if (view === 'home') renderHome();
    window.scrollTo(0, 0);
  }

  function goHome() {
    stopTimer();
    S.running = false;
    show('home');
  }

  function goBack() {
    if (S.view === 'play') {
      S.running = false;
      stopTimer();
      if (S.mode === 'daily') show('home');
      else show('stages');
    } else if (S.view === 'stages') {
      show('home');
    } else {
      show('home');
    }
  }

  /* ───────────────── 홈 ───────────────── */
  function renderHome() {
    var ids = Object.keys(DATA.stages).map(Number);
    var cleared = ids.length;
    var stars = ids.reduce(function (a, id) { return a + (DATA.stages[id].stars || 0); }, 0);
    var next = 1;
    for (var i = 1; i <= STAGES.length; i++) {
      if (!DATA.stages[i]) { next = i; break; }
      next = i + 1;
    }
    next = Math.min(next, STAGES.length);

    $('walk-progress').textContent = cleared + ' / ' + STAGES.length;
    $('walk-bar').style.width = (cleared / STAGES.length * 100).toFixed(1) + '%';
    var nx = STAGES[next - 1];
    $('walk-next').textContent = cleared >= STAGES.length ? '모든 꽃밭을 완주했어요' :
      '다음 · ' + next + '탄 ' + (nx ? nx.name : '');
    $('stat-clear').textContent = cleared;
    $('stat-stars').textContent = stars;
    $('stat-streak').textContent = DATA.daily.streak || 0;

    var today = C.dateKey(new Date());
    var d = new Date();
    var wd = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
    $('daily-date').textContent = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + wd + ')';
    var lvl = C.DAILY_LEVELS[d.getDay()];
    var done = DATA.daily.sets[today];
    $('daily-level').textContent = lvl.emoji + ' ' + lvl.name + ' · 빈 칸 ' + lvl.blanks;
    $('daily-done').hidden = !done;
    if (done) $('daily-level').textContent = '완료 · ' + '★'.repeat(done.stars);
  }

  /* ───────────────── 스테이지 선택 ───────────────── */
  function renderStages() {
    var list = $('stage-list');
    list.innerHTML = '';
    var cleared = Object.keys(DATA.stages).length;
    var stars = Object.keys(DATA.stages).reduce(function (a, id) { return a + (DATA.stages[id].stars || 0); }, 0);
    $('stages-summary').textContent = '완주 ' + cleared + ' · 별 ' + stars;

    var groups = [
      { name: '입문', from: 1, to: 10, note: '빈 칸 28~34' },
      { name: '보통', from: 11, to: 22, note: '빈 칸 35~42' },
      { name: '어려움', from: 23, to: 32, note: '빈 칸 43~50' },
      { name: '마스터', from: 33, to: 40, note: '빈 칸 51~56' }
    ];
    var nextId = 1;
    for (var i = 1; i <= STAGES.length; i++) if (!DATA.stages[i]) { nextId = i; break; }

    groups.forEach(function (g) {
      var title = document.createElement('div');
      title.className = 'stage-group-title';
      title.innerHTML = g.name + ' <span>' + g.note + '</span>';
      list.appendChild(title);
      var grid = document.createElement('div');
      grid.className = 'stage-grid';
      for (var id = g.from; id <= g.to; id++) {
        var st = STAGES[id - 1];
        var rec = DATA.stages[id];
        var locked = id > DATA.unlocked;
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'stage-card' + (locked ? ' locked' : '') + (rec ? ' done' : '') + (id === nextId && !locked ? ' current' : '');
        card.dataset.id = id;
        card.setAttribute('aria-label', id + '탄 ' + st.name + (locked ? ' (잠김)' : ''));
        card.innerHTML = '<span class="num">' + id + '</span>' +
          '<span class="nm">' + st.name + '</span>' +
          '<span class="st">' + (rec ? '★'.repeat(rec.stars || 1) + '☆'.repeat(3 - (rec.stars || 1)) : (locked ? '🔒' : st.emoji)) + '</span>';
        grid.appendChild(card);
      }
      list.appendChild(grid);
    });

    list.onclick = function (ev) {
      var card = ev.target.closest('.stage-card');
      if (!card) return;
      var id = +card.dataset.id;
      if (id > DATA.unlocked) { toast('앞의 꽃밭을 먼저 완주해 주세요'); return; }
      startStage(id);
    };
  }

  /* ───────────────── 데일리 ───────────────── */
  function getDaily(key) {
    if (S.dailyCache && S.dailyCacheKey === key) return S.dailyCache;
    var d = C.dailyPuzzle(key);
    if (!d) return null;
    S.dailyCache = d;
    S.dailyCacheKey = key;
    return d;
  }

  function prefetchDaily() {
    var key = C.dateKey(new Date());
    if (S.dailyCacheKey === key) return;
    setTimeout(function () {
      var d = getDaily(key);
      if (d) {
        var lvl = C.DAILY_LEVELS[new Date().getDay()];
        var el = $('daily-level');
        if (el && !DATA.daily.sets[key]) el.textContent = lvl.emoji + ' ' + lvl.name + ' · 빈 칸 ' + d.blanks;
      }
    }, 320);
  }

  /* ───────────────── 오버레이 ───────────────── */
  function showOverlay(kind) { $(kind === 'clear' ? 'overlay-clear' : 'overlay-fail').hidden = false; }
  function hideOverlays() {
    $('overlay-clear').hidden = true;
    $('overlay-fail').hidden = true;
  }

  /* ───────────────── 이벤트 ───────────────── */
  function bind() {
    $('btn-back').addEventListener('click', goBack);
    $('btn-walk').addEventListener('click', function () {
      var next = 1;
      var all = true;
      for (var i = 1; i <= STAGES.length; i++) {
        if (!DATA.stages[i]) { next = i; all = false; break; }
      }
      if (all) { show('stages'); return; }
      startStage(Math.min(Math.max(next, 1), DATA.unlocked));
    });
    $('btn-daily').addEventListener('click', function () {
      var key = C.dateKey(new Date());
      if (!getDaily(key)) { toast('오늘의 정원을 준비하지 못했어요'); return; }
      startDaily(key);
    });

    $('btn-sound').addEventListener('click', function () {
      DATA.sound = !DATA.sound;
      save();
      $('btn-sound').setAttribute('aria-pressed', DATA.sound ? 'true' : 'false');
      $('btn-sound').querySelector('.snd-on').hidden = !DATA.sound;
      $('btn-sound').querySelector('.snd-off').hidden = DATA.sound;
      if (DATA.sound) SFX.tap();
    });

    $('btn-undo').addEventListener('click', undo);
    $('btn-erase').addEventListener('click', eraseCell);
    $('btn-pencil').addEventListener('click', function () {
      S.memo = !S.memo;
      var btn = $('btn-pencil');
      btn.classList.toggle('on', S.memo);
      btn.setAttribute('aria-pressed', S.memo ? 'true' : 'false');
      btn.classList.remove('bump'); void btn.offsetWidth; btn.classList.add('bump');
      SFX.tap();
      if (S.memo) toast('메모 모드 · 후보 숫자를 적어요');
    });
    $('btn-hint').addEventListener('click', hint);

    $('btn-next').addEventListener('click', function () {
      var action = this.dataset.action;
      hideOverlays();
      if (action === 'next') startStage(S.stageId + 1);
      else if (action === 'stages') show('stages');
      else goHome();
    });
    $('btn-clear-home').addEventListener('click', function () { hideOverlays(); goHome(); });
    $('btn-retry').addEventListener('click', function () {
      hideOverlays();
      if (S.mode === 'daily') startDaily(S.dailyKey);
      else startStage(S.stageId);
    });
    $('btn-fail-home').addEventListener('click', function () { hideOverlays(); goHome(); });

    document.addEventListener('keydown', function (ev) {
      if (S.view !== 'play' || !S.running) return;
      if (ev.key >= '1' && ev.key <= '9') { inputDigit(+ev.key); ev.preventDefault(); }
      else if (ev.key === 'Backspace' || ev.key === 'Delete') { eraseCell(); ev.preventDefault(); }
      else if (ev.key === 'p' || ev.key === 'P') { $('btn-pencil').click(); }
      else if (ev.key === 'z' && (ev.ctrlKey || ev.metaKey)) { undo(); ev.preventDefault(); }
      else if (ev.key === 'h' || ev.key === 'H') { hint(); }
    });

    document.addEventListener('pointerdown', function once() {
      audio();
      document.removeEventListener('pointerdown', once);
    }, { once: true });
  }

  /* ───────────────── 부트 ───────────────── */
  function init() {
    buildBoard();
    heartsEl = $('hearts');
    bind();
    $('btn-sound').setAttribute('aria-pressed', DATA.sound ? 'true' : 'false');
    $('btn-sound').querySelector('.snd-on').hidden = !DATA.sound;
    $('btn-sound').querySelector('.snd-off').hidden = DATA.sound;
    renderHome();
    show('home');
    prefetchDaily();
  }

  /* ───────────────── 검증용 훅 ───────────────── */
  function boardState() {
    return {
      values: S.values.slice(),
      solution: S.solution,
      notes: S.notes.slice(),
      givens: S.givens.slice(),
      selected: S.selected,
      memo: S.memo,
      hearts: S.hearts,
      mistakes: S.mistakes,
      hintsLeft: S.hintsLeft,
      running: S.running,
      finished: S.finished,
      mode: S.mode,
      stageId: S.stageId,
      dailyKey: S.dailyKey,
      elapsed: S.elapsed,
      history: S.history.length
    };
  }

  function pressCell(i) {
    var el = boardEl.children[i];
    if (el) el.click();
    return boardState();
  }

  function pressDigit(d) {
    var b = numpadEl.children[d - 1];
    if (b) b.click();
    return boardState();
  }

  function autoPlay() {
    for (var i = 0; i < 81; i++) {
      if (S.values[i] && !S.wrong[i]) continue;
      pressCell(i);
      pressDigit(+S.solution[i]);
      if (S.finished) break;
    }
    return boardState();
  }

  function metrics() {
    var vw = window.innerWidth, vh = window.innerHeight;
    function rect(sel) {
      var el = typeof sel === 'string' ? document.querySelector(sel) : sel;
      if (!el) return null;
      var r = el.getBoundingClientRect();
      return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), bottom: +r.bottom.toFixed(1), right: +r.right.toFixed(1) };
    }
    var board = rect('#board');
    var cellR = rect(boardEl.children[0]);
    var pad = rect('#numpad');
    var tools = rect('#tools');
    var head = rect('#play-head');
    return {
      viewport: { w: vw, h: vh },
      scroll: { docH: document.documentElement.scrollHeight, bodyH: document.body.scrollHeight },
      topbar: rect('#topbar'),
      head: head,
      board: board,
      boardSquare: board ? Math.abs(board.w - board.h) < 1.5 : false,
      cell: cellR,
      tools: tools,
      pad: pad,
      fits: !!(pad && pad.bottom <= vh + 0.5 && board && board.w <= vw),
      overlaps: {
        headBoard: !!(head && board && head.bottom > board.y + 0.5),
        boardTools: !!(board && tools && board.bottom > tools.y + 0.5),
        toolsPad: !!(tools && pad && tools.bottom > pad.y + 0.5)
      },
      padButtons: numpadEl.children.length,
      boardCells: boardEl.children.length
    };
  }

  window.__sudoku = {
    version: '1.0.0',
    core: C,
    stages: STAGES,
    startStage: function (id) { var ok = startStage(id); return { ok: ok, state: boardState() }; },
    startDaily: function (key) { var ok = startDaily(key); return { ok: ok, state: boardState() }; },
    show: show,
    state: boardState,
    pressCell: pressCell,
    pressDigit: pressDigit,
    autoPlay: autoPlay,
    metrics: metrics,
    dailyPuzzle: function (key) { return C.dailyPuzzle(key); },
    data: function () { return JSON.parse(JSON.stringify(DATA)); },
    resetSave: function () { try { localStorage.removeItem(KEY); } catch (e) {} DATA = defaults(); renderHome(); },
    getPuzzle: function () { return { puzzle: S.puzzle, solution: S.solution, mode: S.mode, stageId: S.stageId }; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
