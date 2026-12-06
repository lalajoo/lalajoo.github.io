/* =====================================================================
   지뢰찾기 탐험대 · MINESWEEPER QUEST — 화면·입력·연출
   ===================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------
     설정
     ------------------------------------------------------------------ */
  var REGIONS = [
    { id: 'meadow', name: '세이지 초원', short: '초원', from: 1, to: 10, cols: 7, rows: 7, mines: 6, hints: 3, tone: 'meadow' },
    { id: 'dunes', name: '크림 모래언덕', short: '모래언덕', from: 11, to: 20, cols: 9, rows: 9, mines: 10, hints: 3, tone: 'dunes' },
    { id: 'ruins', name: '고대 유적', short: '유적', from: 21, to: 30, cols: 10, rows: 12, mines: 18, hints: 2, tone: 'ruins' }
  ];

  var STAGE_NAMES = [
    '첫 발걸음', '이슬 맺힌 풀밭', '나비의 숲길', '작은 개울가', '클로버 언덕',
    '바람 부는 목초지', '숲의 이정표', '반딧불 초원', '오솔길 갈림길', '초원의 보물지도',
    '모래의 첫 능선', '신기루 길', '선인장 골짜기', '뜨거운 바람', '오아시스 입구',
    '모래폭풍 전야', '고대 우물', '황금 모래언덕', '사라진 대상단', '사막의 보물지도',
    '부서진 석문', '이끼 낀 제단', '잊힌 서고', '별을 새긴 벽', '수호자의 복도',
    '지하 샘', '보석 광맥', '시간의 방', '유적의 심장', '전설의 보물'
  ];

  var STAGES = [];
  REGIONS.forEach(function (rg) {
    for (var n = rg.from; n <= rg.to; n++) {
      STAGES.push({
        n: n, name: STAGE_NAMES[n - 1], region: rg,
        cols: rg.cols, rows: rg.rows, mines: rg.mines, hints: rg.hints
      });
    }
  });

  var CLASSIC = {
    beginner: { key: 'beginner', name: '클래식 초급', cols: 9, rows: 9, mines: 10, hints: 3, label: '초급' },
    intermediate: { key: 'intermediate', name: '클래식 중급', cols: 10, rows: 14, mines: 22, hints: 2, label: '중급' },
    expert: { key: 'expert', name: '클래식 고급', cols: 12, rows: 16, mines: 32, hints: 2, label: '고급' }
  };

  var K_PROGRESS = 'msq.progress.v1';
  var K_RECORDS = 'msq.records.v1';
  var K_MUTE = 'msq.mute.v1';

  /* ------------------------------------------------------------------
     저장소
     ------------------------------------------------------------------ */
  function readJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var v = JSON.parse(raw);
      return (v && typeof v === 'object') ? v : fallback;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* private mode */ }
  }
  function loadProgress() {
    var p = readJSON(K_PROGRESS, {});
    return { cleared: Math.max(0, Math.min(30, p.cleared | 0)), best: p.best && typeof p.best === 'object' ? p.best : {} };
  }
  function saveProgress(p) { writeJSON(K_PROGRESS, p); }
  function loadRecords() {
    var r = readJSON(K_RECORDS, {});
    return {
      beginner: typeof r.beginner === 'number' ? r.beginner : null,
      intermediate: typeof r.intermediate === 'number' ? r.intermediate : null,
      expert: typeof r.expert === 'number' ? r.expert : null
    };
  }
  function saveRecords(r) { writeJSON(K_RECORDS, r); }

  /* ------------------------------------------------------------------
     효과음 (Web Audio 합성)
     ------------------------------------------------------------------ */
  var Sfx = (function () {
    var ctx = null, noiseBuf = null;
    var muted = false;
    try { muted = localStorage.getItem(K_MUTE) === '1'; } catch (e) { }

    function ac() {
      if (!ctx) {
        var C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        try { ctx = new C(); } catch (e) { return null; }
      }
      if (ctx.state === 'suspended' && ctx.resume) { ctx.resume().catch(function () { }); }
      return ctx;
    }
    function tone(freq, dur, type, peak, delay, slideTo) {
      if (muted) return;
      var c = ac(); if (!c) return;
      var t0 = c.currentTime + (delay || 0);
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.02, dur * 0.3));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(c.destination);
      o.start(t0); o.stop(t0 + dur + 0.03);
    }
    function noise(dur, peak, freq, delay) {
      if (muted) return;
      var c = ac(); if (!c) return;
      if (!noiseBuf) {
        noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.6), c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.setValueAtTime(freq || 900, t0);
      f.frequency.exponentialRampToValueAtTime(Math.max(120, (freq || 900) * 0.25), t0 + dur);
      var g = c.createGain();
      g.gain.setValueAtTime(peak, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(c.destination);
      src.start(t0); src.stop(t0 + dur + 0.02);
    }
    var api = {
      dig: function () { tone(240, 0.07, 'triangle', 0.07, 0, 150); noise(0.07, 0.05, 1200); },
      flood: function (n) {
        var scale = [523, 587, 659, 784, 880, 1046];
        var steps = Math.min(5, 1 + Math.floor(n / 6));
        for (var i = 0; i < steps; i++) tone(scale[i], 0.12, 'sine', 0.05, i * 0.045);
      },
      flag: function () { tone(560, 0.05, 'square', 0.05, 0, 420); tone(880, 0.06, 'sine', 0.035, 0.04); },
      unflag: function () { tone(420, 0.05, 'square', 0.04, 0, 320); },
      boom: function () {
        noise(0.55, 0.22, 700); tone(90, 0.45, 'sine', 0.16, 0, 40);
        tone(160, 0.2, 'sawtooth', 0.07, 0, 60);
      },
      win: function () {
        var notes = [523, 659, 784, 1046, 1318];
        for (var i = 0; i < notes.length; i++) tone(notes[i], 0.32, 'triangle', 0.075, i * 0.11);
        tone(1568, 0.7, 'sine', 0.05, 0.5);
        noise(0.3, 0.03, 4000, 0.55);
      },
      hint: function () { tone(1046, 0.09, 'sine', 0.055); tone(1568, 0.12, 'sine', 0.04, 0.07); },
      tap: function () { tone(330, 0.05, 'sine', 0.035); },
      ui: function () { tone(660, 0.05, 'sine', 0.03); }
    };
    api.isMuted = function () { return muted; };
    api.setMuted = function (v) {
      muted = !!v;
      try { localStorage.setItem(K_MUTE, muted ? '1' : '0'); } catch (e) { }
    };
    api.toggle = function () { api.setMuted(!muted); if (!muted) api.ui(); return muted; };
    api.unlock = function () { ac(); };
    return api;
  })();

  /* ------------------------------------------------------------------
     DOM
     ------------------------------------------------------------------ */
  function $(id) { return document.getElementById(id); }
  var el = {
    screens: {
      home: $('screen-home'), stages: $('screen-stages'), play: $('screen-play')
    },
    homeArt: $('home-art'),
    btnContinue: $('btn-continue'), btnContinueLabel: $('btn-continue-label'),
    btnStages: $('btn-stages'), stageProgressLabel: $('stage-progress-label'),
    regionList: $('region-list'),
    stageRegions: $('stage-regions'),
    btnStagesBack: $('btn-stages-back'),
    btnHome: $('btn-home'), btnSound: $('btn-sound'),
    stageTitle: $('stage-title'), stageSub: $('stage-sub'),
    hudMines: $('hud-mines'), hudTime: $('hud-time'), hudHints: $('hud-hints'),
    btnHint: $('btn-hint'), tipbar: $('tipbar'),
    goal: $('goal'), goalText: $('goal-text'),
    boardWrap: $('board-wrap'), board: $('board'),
    modeButtons: Array.prototype.slice.call(document.querySelectorAll('.mode-btn')),
    overlay: $('overlay'), resultCard: $('result-card'), resultArt: $('result-art'),
    resultEyebrow: $('result-eyebrow'), resultTitle: $('result-title'),
    resultDesc: $('result-desc'), resultStats: $('result-stats'),
    resultActions: $('result-actions'), confetti: $('confetti'),
    sheetHelp: $('sheet-help'), btnHelp: $('btn-help'), btnHelpClose: $('btn-help-close'),
    best: { beginner: $('best-beginner'), intermediate: $('best-intermediate'), expert: $('best-expert') }
  };

  /* ------------------------------------------------------------------
     화면 전환
     ------------------------------------------------------------------ */
  var activeScreen = 'home';
  function showScreen(name) {
    Object.keys(el.screens).forEach(function (k) {
      el.screens[k].classList.toggle('is-on', k === name);
    });
    activeScreen = name;
    document.body.dataset.screen = name;
  }

  /* ------------------------------------------------------------------
     공통 포맷
     ------------------------------------------------------------------ */
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ':' + (s < 10 ? '0' + s : s);
  }
  function fmtBest(sec) { return sec == null ? '기록 없음' : '최고 ' + fmtTime(sec); }

  /* ------------------------------------------------------------------
     홈 렌더
     ------------------------------------------------------------------ */
  function renderHome() {
    var p = loadProgress();
    var next = Math.min(30, p.cleared + 1);
    el.btnContinueLabel.textContent = p.cleared >= 30
      ? '1탄부터 다시 탐험'
      : (p.cleared === 0 ? '1탄부터 탐험 시작' : next + '탄 이어서 탐험');
    el.stageProgressLabel.textContent = p.cleared + ' / 30';

    el.regionList.innerHTML = REGIONS.map(function (rg) {
      var total = rg.to - rg.from + 1;
      var done = 0;
      for (var n = rg.from; n <= rg.to; n++) if (n <= p.cleared) done++;
      var pct = Math.round((done / total) * 100);
      return '<div class="region-row tone-' + rg.tone + '">' +
        '<span class="region-name">' + rg.name + '</span>' +
        '<span class="region-bar"><i style="width:' + pct + '%"></i></span>' +
        '<span class="region-count">' + done + '/' + total + '</span>' +
        '</div>';
    }).join('');

    var rec = loadRecords();
    ['beginner', 'intermediate', 'expert'].forEach(function (k) {
      if (el.best[k]) el.best[k].textContent = fmtBest(rec[k]);
    });
  }

  /* ------------------------------------------------------------------
     스테이지 선택 렌더
     ------------------------------------------------------------------ */
  function renderStages() {
    var p = loadProgress();
    el.stageRegions.innerHTML = REGIONS.map(function (rg) {
      var chips = '';
      for (var n = rg.from; n <= rg.to; n++) {
        var st = STAGES[n - 1];
        var unlocked = n <= p.cleared + 1;
        var cleared = n <= p.cleared;
        var best = p.best[n];
        var foot = cleared ? (best ? fmtTime(best) : '완료')
          : (unlocked ? st.cols + '×' + st.rows : '잠김');
        chips += '<button class="stage-chip' + (unlocked ? '' : ' locked') + (cleared ? ' cleared' : '') + '"' +
          ' data-stage="' + n + '"' + (unlocked ? '' : ' disabled') + '>' +
          '<span class="chip-no">' + (cleared ? '<svg class="chip-ico"><use href="#i-check"></use></svg>' : n) + '</span>' +
          '<span class="chip-name">' + st.name + '</span>' +
          '<span class="chip-foot">' + (unlocked ? foot : '<svg class="chip-lock"><use href="#i-lock"></use></svg> ' + foot) + '</span>' +
          '</button>';
      }
      var done = Math.max(0, Math.min(rg.to, p.cleared) - rg.from + 1);
      return '<section class="region-block tone-' + rg.tone + '">' +
        '<div class="region-head">' +
        '<h2>' + rg.name + '</h2>' +
        '<span>' + rg.from + '~' + rg.to + '탄 · ' + rg.cols + '×' + rg.rows + ' · 지뢰 ' + rg.mines + '개 · 힌트 ' + rg.hints + '회</span>' +
        '<em>' + done + '/' + (rg.to - rg.from + 1) + '</em>' +
        '</div>' +
        '<div class="chip-grid">' + chips + '</div>' +
        '</section>';
    }).join('');
  }

  /* ------------------------------------------------------------------
     게임 상태
     ------------------------------------------------------------------ */
  var state = null;
  var current = null;      /* {cols,rows,mines,hints,title,sub,kind,stage,diff} */
  var cells = [];
  var cellSize = 40, cellGap = 3;
  var elapsed = 0, timerId = null, tickStart = 0, firstMoveAt = 0;
  var mode = 'dig';
  var press = null;
  var boomIdx = -1;
  var hintIdx = -1, hintTimer = null;
  var tipTimer = null;
  var running = false;

  function startGame(cfg, opts) {
    opts = opts || {};
    current = cfg;
    var seed = opts.seed != null ? (opts.seed >>> 0)
      : ((Date.now() ^ Math.imul(cfg.mines + cfg.cols * 31 + cfg.rows * 131, 2654435761) ^ ((Math.random() * 0xffffffff) >>> 0)) >>> 0);
    document.body.dataset.tone = cfg.tone || 'meadow';
    state = MSQ.createState(cfg.cols, cfg.rows, cfg.mines, seed);
    state.hintsLeft = cfg.hints;
    state.hintsMax = cfg.hints;

    elapsed = 0; timerId && clearInterval(timerId); timerId = null;
    boomIdx = -1; hintIdx = -1; press = null;
    if (hintTimer) { clearTimeout(hintTimer); hintTimer = null; }
    running = true;

    el.stageTitle.textContent = cfg.title;
    el.stageSub.textContent = cfg.sub;
    el.goalText.textContent = '지뢰 ' + cfg.mines + '개를 피해 안전한 ' + (cfg.cols * cfg.rows - cfg.mines) + '칸을 모두 열면 보물상자!';
    el.overlay.hidden = true;
    el.resultCard.className = 'result-card';
    el.confetti.innerHTML = '';
    setMode('dig', true);
    hideTip();

    buildGrid();
    showScreen('play');
    requestAnimationFrame(function () {
      layoutBoard();
      paintAll();
    });
    updateHud();
    document.body.classList.remove('is-over');
  }

  function buildGrid() {
    var frag = document.createDocumentFragment();
    cells = new Array(state.n);
    el.board.innerHTML = '';
    for (var i = 0; i < state.n; i++) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cell closed';
      b.dataset.i = String(i);
      b.setAttribute('role', 'gridcell');
      b.setAttribute('aria-label', '닫힌 칸');
      b.tabIndex = -1;
      cells[i] = b;
      frag.appendChild(b);
    }
    el.board.appendChild(frag);
  }

  /* ------------------------------------------------------------------
     보드 크기 계산 — 360px 폭에서도 12열이 손가락에 맞도록
     ------------------------------------------------------------------ */
  function layoutBoard() {
    if (!state) return;
    var wrapW = el.boardWrap.clientWidth;
    var wrapH = el.boardWrap.clientHeight;
    if (!wrapW || !wrapH) return;
    if (el.boardWrap.clientHeight < 80) return;

    var cols = state.cols, rows = state.rows;
    var gap = cols >= 11 ? 2 : 3;
    /* wrap 좌우 여백 20 + board 안쪽 여백 12 */
    var padW = 32, padH = 20;
    var cw = Math.floor((wrapW - padW - gap * (cols - 1)) / cols);
    var ch = Math.floor((wrapH - padH - gap * (rows - 1)) / rows);
    var size = Math.min(cw, ch, 54);
    size = Math.max(18, size);

    cellSize = size; cellGap = gap;
    el.board.style.gridTemplateColumns = 'repeat(' + cols + ', ' + size + 'px)';
    el.board.style.gridTemplateRows = 'repeat(' + rows + ', ' + size + 'px)';
    el.board.style.gap = gap + 'px';
    el.board.style.width = (size * cols + gap * (cols - 1)) + 'px';
    el.board.style.height = (size * rows + gap * (rows - 1)) + 'px';
    el.board.style.setProperty('--cell', size + 'px');
    el.board.style.setProperty('--fs', Math.round(size * 0.56) + 'px');
    el.board.dataset.cell = String(size);
  }

  /* ------------------------------------------------------------------
     그리기
     ------------------------------------------------------------------ */
  function paint(i) {
    var c = cells[i];
    if (!c) return;
    var st = state;
    var cls = 'cell';
    var isOpen = st.open[i];
    var isMine = st.board && st.board.mine[i];
    var num = st.board ? st.board.num[i] : 0;

    if (isOpen) {
      if (isMine) cls += ' mine';
      else {
        cls += ' open';
        if (num > 0) cls += ' n' + num;
      }
    } else if (st.flag[i]) {
      cls += ' flag';
    } else {
      cls += ' closed';
    }
    if (i === boomIdx) cls += ' boom';
    if (i === hintIdx) cls += ' hint-glow';

    if (c.className !== cls) c.className = cls;

    var html = '';
    var label = '닫힌 칸';
    if (isOpen && isMine) { html = '<svg class="ico" aria-hidden="true"><use href="#i-bomb"></use></svg>'; label = '지뢰'; }
    else if (!isOpen && st.flag[i]) { html = '<svg class="ico" aria-hidden="true"><use href="#i-flag"></use></svg>'; label = '깃발'; }

    if (c.innerHTML !== html) c.innerHTML = html;
    if (num > 0 && isOpen && !isMine) {
      if (c.textContent !== String(num)) c.textContent = String(num);
      label = num + ' 주변에 지뢰 ' + num + '개';
    } else if (isOpen && !isMine) {
      if (c.textContent !== '') c.textContent = '';
    }
    c.setAttribute('aria-label', label);
  }

  function paintAll() { for (var i = 0; i < state.n; i++) paint(i); }

  function updateHud() {
    if (!state) return;
    el.hudMines.textContent = String(Math.max(0, current.mines - state.flags));
    el.hudTime.textContent = fmtTime(elapsed);
    el.hudHints.textContent = String(state.hintsLeft);
    el.btnHint.classList.toggle('is-empty', state.hintsLeft <= 0);
    el.btnHint.disabled = state.hintsLeft <= 0 || state.over;
  }

  function startTimer() {
    if (timerId) return;
    tickStart = Date.now() - elapsed * 1000;
    timerId = setInterval(function () {
      elapsed = Math.floor((Date.now() - tickStart) / 1000);
      el.hudTime.textContent = fmtTime(elapsed);
      if (elapsed > 3599) elapsed = 3599;
    }, 250);
  }
  function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }

  /* ------------------------------------------------------------------
     안내 문구
     ------------------------------------------------------------------ */
  function baseTip() {
    if (!state || !state.started) return '첫 칸은 안전해요 — 마음껏 눌러 보세요';
    if (mode === 'flag') return '깃발 모드 — 지뢰 같은 칸을 눌러 표시하세요';
    return '숫자를 탭하면 주변을 한 번에 열어요';
  }
  function showTip(text, ms) {
    el.tipbar.textContent = text;
    el.tipbar.classList.add('is-flash');
    if (tipTimer) clearTimeout(tipTimer);
    tipTimer = setTimeout(function () {
      el.tipbar.classList.remove('is-flash');
      el.tipbar.textContent = baseTip();
    }, ms || 1500);
  }
  function hideTip() {
    if (tipTimer) { clearTimeout(tipTimer); tipTimer = null; }
    el.tipbar.classList.remove('is-flash');
    el.tipbar.textContent = baseTip();
  }

  /* ------------------------------------------------------------------
     모드
     ------------------------------------------------------------------ */
  function setMode(m, silent) {
    mode = m;
    el.modeButtons.forEach(function (b) {
      var on = b.dataset.mode === m;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (!silent) {
      Sfx.ui();
      if (state && !state.over) showTip(m === 'dig' ? '파기 모드 — 칸을 눌러 열어요' : '깃발 모드 — 지뢰 같은 칸에 깃발', 1200);
    }
  }

  /* ------------------------------------------------------------------
     입력 (탭 + 롱프레스)
     ------------------------------------------------------------------ */
  var LONG_PRESS = 350;

  function idxFromEvent(e) {
    var t = e.target;
    while (t && t !== el.board) {
      if (t.classList && t.classList.contains('cell')) return parseInt(t.dataset.i, 10);
      t = t.parentNode;
    }
    return -1;
  }

  function onPointerDown(e) {
    if (!state || state.over || !running) return;
    if (e.button != null && e.button !== 0 && e.pointerType === 'mouse') return;
    var i = idxFromEvent(e);
    if (i < 0) return;
    Sfx.unlock();
    press = {
      i: i, x: e.clientX, y: e.clientY, t: Date.now(), long: false, id: e.pointerId,
      timer: setTimeout(function () {
        if (!press || press.i !== i) return;
        press.long = true;
        longPressFlag(i);
      }, LONG_PRESS)
    };
    if (el.board.setPointerCapture && e.pointerId != null) {
      try { cells[i].setPointerCapture(e.pointerId); } catch (err) { }
    }
  }

  function onPointerMove(e) {
    if (!press) return;
    if (Math.abs(e.clientX - press.x) > 10 || Math.abs(e.clientY - press.y) > 10) {
      clearTimeout(press.timer);
      press.moved = true;
    }
  }

  function onPointerUp(e) {
    if (!press) return;
    var p = press;
    press = null;
    clearTimeout(p.timer);
    if (p.long || p.moved) return;
    var i = idxFromEvent(e);
    if (i !== p.i) {
      /* 포인터 캡처·터치 해제로 대상이 바뀌면 좌표로 확인 */
      var r = cells[p.i] ? cells[p.i].getBoundingClientRect() : null;
      if (!r || e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    }
    tapCell(p.i);
  }

  function onPointerCancel() {
    if (!press) return;
    clearTimeout(press.timer);
    press = null;
  }

  function longPressFlag(i) {
    if (!state || state.over) return;
    if (state.open[i]) return;
    var res = MSQ.toggleFlag(state, i);
    if (!res.ok) return;
    paint(i);
    updateHud();
    Sfx[res.on ? 'flag' : 'unflag']();
    if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { } }
    el.board.classList.add('pulse-once');
    setTimeout(function () { el.board.classList.remove('pulse-once'); }, 260);
  }

  function tapCell(i) {
    if (!state || state.over) return;
    if (mode === 'flag') {
      if (state.open[i]) { doChord(i); return; }
      var f = MSQ.toggleFlag(state, i);
      if (f.ok) {
        paint(i); updateHud();
        Sfx[f.on ? 'flag' : 'unflag']();
        if (navigator.vibrate) { try { navigator.vibrate(10); } catch (e) { } }
      }
      return;
    }
    if (state.open[i]) { doChord(i); return; }
    doDig(i);
  }

  function doDig(i) {
    var wasStarted = state.started;
    var res = MSQ.reveal(state, i);
    if (!res.ok) {
      if (res.type === 'flagged') showTip('깃발이 꽂힌 칸이에요', 1100);
      return;
    }
    if (!wasStarted) {
      firstMoveAt = Date.now();
      startTimer();
      hideTip();
      el.board.classList.add('first-open');
      setTimeout(function () { el.board.classList.remove('first-open'); }, 420);
    }
    if (res.type === 'mine') {
      boomIdx = i;
      paint(i);
      handleLose();
      return;
    }
    animateOpened(res.opened);
    if (res.opened.length === 1) Sfx.dig(); else Sfx.flood(res.opened.length);
    updateHud();
    if (res.type === 'win') handleWin();
  }

  function doChord(i) {
    var info = MSQ.chordInfo(state, i);
    if (!info) return;
    if (!info.ready) {
      showTip('주변 깃발이 ' + info.flags + '개 — ' + info.num + '개가 필요해요', 1400);
      cells[i].classList.add('nudge');
      setTimeout(function () { cells[i].classList.remove('nudge'); }, 320);
      return;
    }
    var res = MSQ.chord(state, i);
    if (!res.ok) return;
    if (res.type === 'mine') {
      /* 코드로 연 칸 중 지뢰가 있었다면 그 칸을 표시 */
      for (var k = 0; k < res.opened.length; k++) if (state.board.mine[res.opened[k]]) boomIdx = res.opened[k];
      animateOpened(res.opened);
      handleLose();
      return;
    }
    animateOpened(res.opened);
    Sfx.flood(Math.max(3, res.opened.length));
    updateHud();
    if (res.type === 'win') handleWin();
  }

  function animateOpened(list) {
    for (var k = 0; k < list.length; k++) {
      var i = list[k];
      paint(i);
      var c = cells[i];
      c.classList.add('pop');
      c.style.animationDelay = Math.min(k * 9, 180) + 'ms';
      (function (node) {
        setTimeout(function () { node.classList.remove('pop'); node.style.animationDelay = ''; }, 520);
      })(c);
    }
  }

  /* ------------------------------------------------------------------
     힌트
     ------------------------------------------------------------------ */
  function useHint() {
    if (!state || state.over || state.hintsLeft <= 0) return;
    if (!state.started) { showTip('첫 칸을 먼저 열어 주세요', 1300); return; }

    var kind = (state.hintsUsed % 2 === 0) ? 'safe' : 'mine';
    var i = MSQ.pickHint(state, kind, state.hintsUsed);
    if (i < 0) { showTip('알려 줄 칸이 없어요', 1200); return; }

    state.hintsUsed++;
    state.hintsLeft--;
    Sfx.hint();
    hintIdx = i;
    paint(i);
    if (hintTimer) clearTimeout(hintTimer);
    hintTimer = setTimeout(function () {
      hintIdx = -1;
      if (state && i < state.n) paint(i);
      hintTimer = null;
    }, 1300);

    if (kind === 'safe') {
      showTip('이 칸은 안전해요!', 1400);
      setTimeout(function () {
        if (!state || state.over) return;
        doDig(i);
      }, 260);
    } else {
      showTip('이 칸에 지뢰가 있어요 — 깃발을 꽂았어요', 1600);
      setTimeout(function () {
        if (!state || state.over || state.flag[i] || state.open[i]) return;
        MSQ.toggleFlag(state, i);
        paint(i); updateHud();
        Sfx.flag();
      }, 260);
    }
    updateHud();
  }

  /* ------------------------------------------------------------------
     승리 / 패배
     ------------------------------------------------------------------ */
  function handleWin() {
    state.over = true;
    running = false;
    stopTimer();
    updateHud();
    document.body.classList.add('is-over');

    /* 남은 지뢰에 깽발이 촤르륵 */
    var list = [];
    for (var i = 0; i < state.n; i++) {
      if (state.board.mine[i] && !state.flag[i]) list.push(i);
    }
    list.forEach(function (idx, k) {
      setTimeout(function () {
        if (!state || !state.board.mine[idx]) return;
        state.flag[idx] = 1; state.flags++;
        paint(idx);
        cells[idx].classList.add('flag-in');
        setTimeout(function () { cells[idx].classList.remove('flag-in'); }, 400);
        Sfx.flag();
        updateHud();
      }, 90 + k * 55);
    });

    /* 반짝이 */
    var safe = [];
    for (var j = 0; j < state.n; j++) if (!state.board.mine[j] && state.open[j]) safe.push(j);
    for (var s = 0; s < 10 && safe.length; s++) {
      var pick = safe[Math.floor(Math.random() * safe.length)];
      cells[pick].classList.add('sparkle');
      setTimeout((function (node) { return function () { node.classList.remove('sparkle'); }; })(cells[pick]), 1400 + s * 60);
    }

    Sfx.win();
    setTimeout(function () {
      if (current.kind === 'stage') commitStageWin();
      else commitClassicWin();
    }, 90 + list.length * 55 + 260);
  }

  function commitStageWin() {
    var p = loadProgress();
    var n = current.stage;
    var best = p.best[n];
    var isBest = best == null || elapsed < best;
    if (isBest) p.best[n] = elapsed;
    if (n > p.cleared) p.cleared = n;
    saveProgress(p);

    var last = n >= 30;
    showResult({
      tone: 'win',
      eyebrow: last ? 'QUEST COMPLETE' : 'STAGE CLEAR',
      title: last ? '전설의 보물을 찾았어요!' : '보물을 찾았어요!',
      desc: last
        ? '30곳의 탐험을 모두 마쳤어요. 진짜 탐험대장이에요!'
        : n + '탄 · ' + current.name + ' 클리어' + (isBest && best != null ? ' — 최고 기록!' : ''),
      stats: [
        ['clock', fmtTime(elapsed)],
        ['bomb', String(current.mines)],
        ['bulb', String(state.hintsUsed)]
      ],
      actions: last
        ? [['다시 탐험', 'home', 'ghost'], ['홈으로', 'home', 'primary']]
        : [['다음 스테이지', 'next', 'primary'], ['다시 하기', 'retry', 'ghost'], ['지도', 'map', 'ghost']],
      best: isBest && best != null
    });
    renderHome();
  }

  function commitClassicWin() {
    var rec = loadRecords();
    var prev = rec[current.diff];
    var isBest = prev == null || elapsed < prev;
    if (isBest) { rec[current.diff] = elapsed; saveRecords(rec); }
    showResult({
      tone: 'win',
      eyebrow: isBest ? 'NEW RECORD' : 'CLEAR',
      title: isBest ? '최고 기록을 세웠어요!' : '지뢰밭을 건넜어요!',
      desc: current.label + ' · ' + current.cols + '×' + current.rows + ' · 지뢰 ' + current.mines + '개',
      stats: [
        ['clock', fmtTime(elapsed)],
        ['star', prev == null ? '첫 기록' : '이전 ' + fmtTime(prev)],
        ['bulb', String(state.hintsUsed)]
      ],
      actions: [['다시 하기', 'retry', 'primary'], ['다른 난이도', 'home', 'ghost']],
      best: isBest
    });
    renderHome();
  }

  function handleLose() {
    state.over = true;
    running = false;
    stopTimer();
    updateHud();
    document.body.classList.add('is-over');
    Sfx.boom();
    el.board.classList.add('shake');
    setTimeout(function () { el.board.classList.remove('shake'); }, 460);

    /* 모든 지뢰 공개 */
    var k = 0;
    for (var i = 0; i < state.n; i++) {
      if (state.board.mine[i] && !state.open[i] && !state.flag[i]) {
        (function (idx, delay) {
          setTimeout(function () {
            if (!state) return;
            state.open[idx] = 1;
            paint(idx);
          }, delay);
        })(i, 140 + k * 26);
        k++;
      }
    }
    if (navigator.vibrate) { try { navigator.vibrate([30, 40, 60]); } catch (e) { } }

    setTimeout(function () {
      showResult({
        tone: 'lose',
        eyebrow: 'BOOM!',
        title: '펑! 지뢰를 밟았어요',
        desc: current.kind === 'stage'
          ? '괜찮아요, 다시 도전하면 돼요.'
          : current.label + ' · ' + current.cols + '×' + current.rows,
        stats: [['clock', fmtTime(elapsed)], ['check', state.openedCount + '칸 열기'], ['bulb', String(state.hintsUsed)]],
        actions: [['다시 하기', 'retry', 'primary'], ['지도', 'map', 'ghost'], ['홈', 'home', 'ghost']],
        best: false
      });
    }, 140 + k * 26 + 380);
  }

  /* ------------------------------------------------------------------
     결과 카드
     ------------------------------------------------------------------ */
  var ACT = {};
  function showResult(o) {
    el.resultCard.className = 'result-card tone-' + o.tone;
    el.resultEyebrow.textContent = o.eyebrow;
    el.resultTitle.textContent = o.title;
    el.resultDesc.textContent = o.desc || '';
    el.resultArt.innerHTML = o.tone === 'win'
      ? '<div class="chest-wrap"><svg class="chest" viewBox="0 0 48 44" aria-hidden="true"><use href="#i-chest"></use></svg>' +
        '<span class="chest-glow"></span></div>'
      : '<div class="bomb-wrap"><svg class="bomb" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-bomb"></use></svg></div>';

    el.resultStats.innerHTML = o.stats.map(function (s) {
      return '<span class="rstat"><svg><use href="#i-' + s[0] + '"></use></svg>' + s[1] + '</span>';
    }).join('') + (o.best ? '<span class="rstat is-best"><svg><use href="#i-star"></use></svg>최고 기록</span>' : '');

    el.resultActions.innerHTML = o.actions.map(function (a, i) {
      return '<button class="btn ' + (a[2] === 'primary' ? 'btn-primary' : 'btn-ghost') + '" data-act="' + a[1] + '">' + a[0] + '</button>';
    }).join('');

    el.overlay.hidden = false;
    requestAnimationFrame(function () { el.overlay.classList.add('is-on'); });

    if (o.tone === 'win') burstConfetti();
  }

  function burstConfetti() {
    var colors = ['#e8765f', '#8fd0d8', '#f2c85c', '#a8c9a0', '#f2a94f', '#c9a0d8'];
    var html = '';
    for (var i = 0; i < 28; i++) {
      var left = Math.random() * 100;
      var delay = Math.random() * 0.6;
      var dur = 1.6 + Math.random() * 1.4;
      var col = colors[i % colors.length];
      var rot = Math.random() * 360;
      var w = 5 + Math.random() * 6;
      html += '<i style="left:' + left.toFixed(1) + '%;background:' + col + ';width:' + w.toFixed(0) + 'px;height:' +
        (w * 1.6).toFixed(0) + 'px;animation-delay:' + delay.toFixed(2) + 's;animation-duration:' + dur.toFixed(2) +
        's;transform:rotate(' + rot.toFixed(0) + 'deg)"></i>';
    }
    el.confetti.innerHTML = html;
  }

  function closeResult() {
    el.overlay.classList.remove('is-on');
    el.overlay.hidden = true;
    el.confetti.innerHTML = '';
  }

  function resultAction(act) {
    if (act === 'retry') { closeResult(); startGame(current); return; }
    if (act === 'next') {
      closeResult();
      var n = Math.min(30, current.stage + 1);
      startStage(n);
      return;
    }
    if (act === 'map') { closeResult(); renderStages(); showScreen('stages'); return; }
    if (act === 'home') { closeResult(); renderHome(); showScreen('home'); return; }
  }

  /* ------------------------------------------------------------------
     시작 헬퍼
     ------------------------------------------------------------------ */
  function startStage(n) {
    var st = STAGES[n - 1];
    if (!st) return;
    startGame({
      kind: 'stage', stage: n, name: st.name, tone: st.region.tone,
      cols: st.cols, rows: st.rows, mines: st.mines, hints: st.hints,
      title: n + '탄 · ' + st.name,
      sub: st.region.name + ' · ' + st.cols + ' × ' + st.rows + ' · 지뢰 ' + st.mines
    }, typeof arguments[1] === 'object' ? arguments[1] : undefined);
  }

  function startClassic(key) {
    var c = CLASSIC[key];
    if (!c) return;
    startGame({
      kind: 'classic', diff: key, name: c.name, label: c.label, tone: 'classic',
      cols: c.cols, rows: c.rows, mines: c.mines, hints: c.hints,
      title: c.name,
      sub: c.cols + ' × ' + c.rows + ' · 지뢰 ' + c.mines + '개'
    }, typeof arguments[1] === 'object' ? arguments[1] : undefined);
  }

  /* ------------------------------------------------------------------
     이벤트 연결
     ------------------------------------------------------------------ */
  el.board.addEventListener('pointerdown', onPointerDown);
  el.board.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);
  el.board.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  el.modeButtons.forEach(function (b) {
    b.addEventListener('click', function () { setMode(b.dataset.mode); });
  });

  el.btnHint.addEventListener('click', function () { Sfx.unlock(); useHint(); });

  el.btnHome.addEventListener('click', function () {
    Sfx.ui(); stopTimer(); running = false;
    renderHome(); showScreen('home');
  });
  el.btnStagesBack.addEventListener('click', function () { Sfx.ui(); renderHome(); showScreen('home'); });
  el.btnStages.addEventListener('click', function () { Sfx.ui(); renderStages(); showScreen('stages'); });

  el.btnContinue.addEventListener('click', function () {
    Sfx.ui();
    var p = loadProgress();
    startStage(p.cleared >= 30 ? 1 : Math.min(30, p.cleared + 1));
  });

  el.stageRegions.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.stage-chip') : null;
    if (!b || b.disabled) return;
    var n = parseInt(b.dataset.stage, 10);
    if (!n) return;
    Sfx.ui();
    startStage(n);
  });

  Array.prototype.forEach.call(document.querySelectorAll('.diff-card'), function (b) {
    b.addEventListener('click', function () { Sfx.ui(); startClassic(b.dataset.diff); });
  });

  Array.prototype.forEach.call(document.querySelectorAll('.seg-btn[data-pane]'), function (b) {
    b.addEventListener('click', function () {
      Sfx.ui();
      Array.prototype.forEach.call(document.querySelectorAll('.seg-btn[data-pane]'), function (x) {
        var on = x === b;
        x.classList.toggle('is-on', on);
        x.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      $('pane-expedition').classList.toggle('is-on', b.dataset.pane === 'expedition');
      $('pane-classic').classList.toggle('is-on', b.dataset.pane === 'classic');
    });
  });

  el.btnSound.addEventListener('click', function () {
    var m = Sfx.toggle();
    el.btnSound.innerHTML = '<svg><use href="#i-' + (m ? 'mute' : 'sound') + '"></use></svg>';
    el.btnSound.classList.toggle('is-muted', m);
  });

  el.resultActions.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button[data-act]') : null;
    if (!b) return;
    Sfx.ui();
    resultAction(b.dataset.act);
  });

  el.btnHelp.addEventListener('click', function () { Sfx.ui(); el.sheetHelp.hidden = false; });
  el.btnHelpClose.addEventListener('click', function () { Sfx.ui(); el.sheetHelp.hidden = true; });
  el.sheetHelp.addEventListener('click', function (e) { if (e.target === el.sheetHelp) el.sheetHelp.hidden = true; });

  window.addEventListener('resize', function () {
    if (activeScreen === 'play') requestAnimationFrame(layoutBoard);
  });
  if (window.ResizeObserver) {
    var ro = new ResizeObserver(function () {
      if (activeScreen === 'play') layoutBoard();
    });
    ro.observe(el.boardWrap);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && timerId && state && !state.over) { /* 시간은 계속 흐름 */ }
  });

  /* 첫 터치에서 오디오 잠금 해제 */
  ['pointerdown', 'keydown'].forEach(function (ev) {
    window.addEventListener(ev, function once() { Sfx.unlock(); window.removeEventListener(ev, once); }, { once: true });
  });

  /* 소리 아이콘 초기 상태 */
  if (Sfx.isMuted()) {
    el.btnSound.innerHTML = '<svg><use href="#i-mute"></use></svg>';
    el.btnSound.classList.add('is-muted');
  }

  /* ------------------------------------------------------------------
     검증용 훅
     ------------------------------------------------------------------ */
  function rectOf(node) {
    var r = node.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
  }
  function appLayout() {
    var cellsBox = [];
    for (var i = 0; i < cells.length; i++) {
      var r = cells[i].getBoundingClientRect();
      cellsBox.push({ i: i, x: r.left, y: r.top, w: r.width, h: r.height });
    }
    return {
      sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
      w: window.innerWidth, h: window.innerHeight,
      screen: activeScreen, cell: cellSize, gap: cellGap, cols: state ? state.cols : 0, rows: state ? state.rows : 0,
      topbar: rectOf(document.querySelector('#screen-play .topbar')),
      hud: rectOf(document.querySelector('#screen-play .hud')),
      tip: rectOf(el.tipbar),
      goal: rectOf(el.goal),
      wrap: rectOf(el.boardWrap),
      board: rectOf(el.board),
      dock: rectOf(document.querySelector('#screen-play .dock')),
      mode: rectOf(document.querySelector('.mode-switch')),
      cells: cellsBox
    };
  }

  function appState() {
    if (!state) return null;
    return {
      cols: state.cols, rows: state.rows, mines: state.mines, seed: state.seed,
      started: state.started, over: state.over, won: state.won,
      openedCount: state.openedCount, flags: state.flags, hintsLeft: state.hintsLeft,
      hintsUsed: state.hintsUsed, elapsed: elapsed, mode: mode, kind: current.kind,
      stage: current.stage || null, diff: current.diff || null,
      firstIdx: state.firstIdx,
      open: Array.from(state.open), flag: Array.from(state.flag),
      num: state.board ? Array.from(state.board.num) : null,
      mine: state.board ? Array.from(state.board.mine) : null
    };
  }

  window.MSQ_APP = {
    constants: { REGIONS: REGIONS, STAGES: STAGES, CLASSIC: CLASSIC, LONG_PRESS: LONG_PRESS },
    startStage: startStage,
    startClassic: startClassic,
    state: appState,
    layout: appLayout,
    screen: function () { return activeScreen; },
    setMode: setMode,
    hint: useHint,
    tap: tapCell,
    reveal: function (i) { doDig(i); },
    flag: function (i) { longPressFlag(i); },
    solve: function () {
      if (!state) return { ok: false };
      if (!state.started) doDig(Math.floor(state.n / 2));
      for (var i = 0; i < state.n; i++) {
        if (state.over) break;
        if (!state.open[i] && !state.board.mine[i] && !state.flag[i]) doDig(i);
      }
      return { ok: state.over && state.won, won: state.won, over: state.over };
    },
    config: function () {
      return current ? {
        kind: current.kind, stage: current.stage || null, diff: current.diff || null,
        cols: current.cols, rows: current.rows, mines: current.mines, hints: current.hints,
        title: current.title, sub: current.sub
      } : null;
    },
    recordIndex: function () { return Math.max(0, loadProgress().cleared); },
    progress: loadProgress,
    records: loadRecords,
    reset: function () {
      try { localStorage.removeItem(K_PROGRESS); localStorage.removeItem(K_RECORDS); } catch (e) { }
      closeResult(); renderHome(); showScreen('home');
    },
    setProgress: function (cleared) {
      var p = loadProgress(); p.cleared = Math.max(0, Math.min(30, cleared | 0)); saveProgress(p); renderHome();
    },
    resultVisible: function () { return !el.overlay.hidden && el.overlay.classList.contains('is-on'); },
    resultText: function () {
      return {
        title: el.resultTitle.textContent, eyebrow: el.resultEyebrow.textContent,
        desc: el.resultDesc.textContent, stats: el.resultStats.textContent,
        actions: Array.prototype.map.call(el.resultActions.querySelectorAll('button'), function (b) { return b.dataset.act; })
      };
    },
    cellRect: function (i) {
      var r = cells[i].getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
    },
    cellText: function (i) {
      return { text: cells[i].textContent.trim(), cls: cells[i].className, html: cells[i].innerHTML };
    },
    hintButtonRect: function () {
      var r = el.btnHint.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
    modeRect: function (m) {
      var b = document.querySelector('.mode-btn[data-mode="' + m + '"]');
      var r = b.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
    clickButton: function (sel) {
      var n = document.querySelector(sel); if (n) { n.click(); return true; } return false;
    },
    ls: function (key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  };

  /* ------------------------------------------------------------------
     부트
     ------------------------------------------------------------------ */
  renderHome();
  renderStages();
  showScreen('home');
})();
