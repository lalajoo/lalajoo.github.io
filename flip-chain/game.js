/* =====================================================================
   FLIP CHAIN — game.js
   UI · 애니메이션 · 사운드(Web Audio) · 진동 · 저장(localStorage) · i18n
   퍼즐 로직은 core.js (window.FlipChainCore) 에 있습니다.
   ===================================================================== */
(function () {
  'use strict';

  var Core = window.FlipChainCore;
  if (!Core) {
    console.error('FLIP CHAIN: core.js를 먼저 불러와야 합니다.');
    return;
  }

  var TILE = Core.TILE;
  var STORE_KEY = 'flipchain.save.v1';
  var SYMBOLS = ['●', '▲', '■'];
  var TIME_MS = 60000;
  var PERFECT_BONUS_MS = 2000;

  /* ------------------------------------------------------------------ *
   * 다국어
   * ------------------------------------------------------------------ */
  var STRINGS = {
    ko: {
      tagline: '뒤집고, 맞추고, 끝없이',
      stage: '무한 스테이지',
      stageSub: '계속 오르는 레벨',
      time: '60초 타임어택',
      timeBest: '최고',
      sound: '소리', symbols: '심볼', howto: '방법', langLabel: '언어',
      moves: '이동', clearedLabel: '클리어', par: '기준', score: '점수', combo: '콤보',
      undo: '되돌리기', reset: '다시', hint: '힌트',
      start: '시작', resume: '이어하기',
      tutTitle: '이렇게 하면 끝!',
      tut1t: '탭하면 십자(+)로 뒤집혀요',
      tut1d: '타일을 누르면 그 타일과 상하좌우가 다음 색으로 바뀝니다.',
      tut2t: '한 색으로 통일하면 클리어',
      tut2d: '어떤 색이든 좋아요. 보드 전체가 같은 색이 되면 끝!',
      tut3t: '특수 타일을 활용하세요',
      tut3d: '⚡는 행+열, ✕는 대각선을 뒤집습니다. 고정 블록(자물쇠)은 색이 바뀌지 않아요.',
      tut4t: '기준(par) 안에 끝내면 퍼펙트',
      tut4d: '★3 + 콤보 배수. 연속 퍼펙트로 점수를 불리세요.',
      tutBtn: '알겠어요',
      clear: '클리어!', perfect: '퍼펙트!',
      next: '다음 레벨', again: '다시 도전', home: '홈으로',
      movesFmt: '{n}번 만에', parFmt: '기준 {n}번',
      gainFmt: '+{n}점', scoreFmt: '{n}점',
      timeUp: '시간 종료!',
      newRecord: '신기록!', bestIs: '최고 기록',
      clearedFmt: '{n}개 클리어', timeBonus: '퍼펙트 +2초',
      hintShown: '힌트: 반짝이는 타일을 누르세요',
      unlockFmt: '새 타일 해금 · {name}',
      lightning: '번개', diagonal: '대각선', locked: '고정 블록',
      lockedTile: '고정 블록', tileLabel: '타일',
      pt: '점', lv: 'Lv'
    },
    en: {
      tagline: 'Flip. Match. Repeat.',
      stage: 'Endless Stage',
      stageSub: 'Levels keep rising',
      time: '60s Time Attack',
      timeBest: 'Best',
      sound: 'Sound', symbols: 'Symbols', howto: 'How', langLabel: 'Lang',
      moves: 'MOVES', clearedLabel: 'CLEARED', par: 'PAR', score: 'SCORE', combo: 'COMBO',
      undo: 'Undo', reset: 'Reset', hint: 'Hint',
      start: 'Play', resume: 'Resume',
      tutTitle: 'Three seconds to learn',
      tut1t: 'Tap flips a plus shape',
      tut1d: 'Tap a tile: it and its four neighbours shift to the next colour.',
      tut2t: 'Unite the board in one colour',
      tut2d: 'Any colour wins. When every tile matches, the level clears.',
      tut3t: 'Use the special tiles',
      tut3d: '⚡ flips its row and column, ✕ flips both diagonals. 🔒 never changes.',
      tut4t: 'Beat par for a perfect',
      tut4d: 'Three stars plus a combo multiplier. Chain perfects for big scores.',
      tutBtn: 'Got it',
      clear: 'Cleared!', perfect: 'Perfect!',
      next: 'Next level', again: 'Play again', home: 'Home',
      movesFmt: '{n} moves', parFmt: 'par {n}',
      gainFmt: '+{n}', scoreFmt: '{n} pts',
      timeUp: "Time's up!",
      newRecord: 'New record!', bestIs: 'Best',
      clearedFmt: '{n} cleared', timeBonus: 'Perfect +2s',
      hintShown: 'Hint: tap the glowing tile',
      unlockFmt: 'New tile · {name}',
      lightning: 'Bolt', diagonal: 'Diagonal', locked: 'Lock',
      lockedTile: 'Locked block', tileLabel: 'Tile',
      pt: ' pts', lv: 'Lv'
    }
  };

  function lang() { return STRINGS[save.lang] ? save.lang : 'ko'; }
  function t(key) {
    var pack = STRINGS[lang()];
    return (pack && pack[key] !== undefined) ? pack[key] : (STRINGS.ko[key] || key);
  }
  function fmt(key, vars) {
    var s = t(key);
    for (var k in vars) if (Object.prototype.hasOwnProperty.call(vars, k)) {
      s = s.replace('{' + k + '}', vars[k]);
    }
    return s;
  }
  function num(n) {
    try { return Number(n || 0).toLocaleString(save.lang === 'ko' ? 'ko-KR' : 'en-US'); }
    catch (e) { return String(n || 0); }
  }

  /* ------------------------------------------------------------------ *
   * 저장
   * ------------------------------------------------------------------ */
  var DEFAULTS = {
    v: 1,
    sound: true,
    symbols: true,
    lang: 'ko',
    tutorial: false,
    highestLevel: 1,
    stageScore: 0,
    timeBest: 0,
    levelsCleared: 0,
    seen: { lightning: false, diagonal: false, locked: false }
  };

  function firstLang() {
    try {
      var l = (navigator.language || navigator.userLanguage || 'ko').toLowerCase();
      return l.indexOf('ko') === 0 ? 'ko' : 'en';
    } catch (e) { return 'ko'; }
  }

  function loadSave() {
    var base = {};
    for (var k in DEFAULTS) if (Object.prototype.hasOwnProperty.call(DEFAULTS, k)) base[k] = DEFAULTS[k];
    base.seen = { lightning: false, diagonal: false, locked: false };
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      if (!raw) { base.lang = firstLang(); return base; }
      var o = JSON.parse(raw);
      if (o && typeof o === 'object') {
        for (var key in base) if (Object.prototype.hasOwnProperty.call(base, key)) {
          if (o[key] !== undefined && o[key] !== null) {
            if (key === 'seen' && typeof o.seen === 'object') {
              base.seen = {
                lightning: !!o.seen.lightning,
                diagonal: !!o.seen.diagonal,
                locked: !!o.seen.locked
              };
            } else base[key] = o[key];
          }
        }
      }
    } catch (e) { /* 저장소를 쓸 수 없는 환경 (사생활 보호 모드 등) */ }
    return base;
  }

  var save = loadSave();

  function persist() {
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify(save)); } catch (e) {}
  }

  /* ------------------------------------------------------------------ *
   * DOM
   * ------------------------------------------------------------------ */
  function $(id) { return document.getElementById(id); }

  var el = {
    home: $('screen-home'),
    game: $('screen-game'),
    playStage: $('btn-play-stage'),
    playTime: $('btn-play-time'),
    stageSub: $('stage-sub'),
    stageGo: $('stage-go'),
    timeBest: $('time-best'),
    homeSound: $('btn-home-sound'),
    homeSymbols: $('btn-home-symbols'),
    homeHelp: $('btn-home-help'),
    homeLang: $('btn-home-lang'),
    icoSound: $('ico-sound'),
    icoLang: $('ico-lang'),
    homeProgress: $('home-progress'),
    back: $('btn-back'),
    hudLevel: $('hud-level'),
    hudTimer: $('hud-timer'),
    timerFill: $('timer-fill'),
    timerText: $('timer-text'),
    sound: $('btn-sound'),
    icoSound2: $('ico-sound-2'),
    moves: $('stat-moves'),
    movesLabel: $('stat-moves-label'),
    par: $('stat-par'),
    score: $('stat-score'),
    combo: $('combo'),
    comboMult: $('combo-mult'),
    board: $('board'),
    undo: $('btn-undo'),
    reset: $('btn-reset'),
    hint: $('btn-hint'),
    overlay: $('overlay'),
    panel: $('overlay-panel'),
    toast: $('toast')
  };

  /* ------------------------------------------------------------------ *
   * 사운드 (Web Audio API)
   * ------------------------------------------------------------------ */
  var Sound = {
    ctx: null,
    master: null,
    init: function () {
      if (this.ctx) {
        if (this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume();
        return;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.42;
        this.master.connect(this.ctx.destination);
      } catch (e) { this.ctx = null; }
    },
    on: function () { return !!this.ctx && save.sound !== false; },
    tone: function (freq, dur, type, vol, delay, slideTo) {
      if (!this.on()) return;
      try {
        var t0 = this.ctx.currentTime + (delay || 0);
        var o = this.ctx.createOscillator();
        var g = this.ctx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, t0);
        if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g);
        g.connect(this.master);
        o.start(t0);
        o.stop(t0 + dur + 0.03);
      } catch (e) {}
    },
    tap: function (n) {
      var scale = [523.25, 587.33, 659.25, 783.99, 880.0, 987.77, 1046.5];
      var f = scale[n % scale.length];
      this.tone(f, 0.10, 'triangle', 0.16);
      this.tone(f * 2, 0.05, 'sine', 0.05);
    },
    special: function () { this.tone(740, 0.13, 'triangle', 0.13, 0, 1480); },
    clear: function () {
      var notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      for (var i = 0; i < notes.length; i++) this.tone(notes[i], 0.30, 'triangle', 0.16, i * 0.075);
    },
    perfect: function () {
      var notes = [1046.5, 1318.5, 1568.0, 2093.0];
      for (var i = 0; i < notes.length; i++) this.tone(notes[i], 0.24, 'sine', 0.11, 0.36 + i * 0.065);
    },
    invalid: function () { this.tone(150, 0.15, 'sawtooth', 0.09, 0, 90); },
    ui: function () { this.tone(660, 0.06, 'sine', 0.09); },
    hint: function () { this.tone(1174.7, 0.11, 'sine', 0.10); this.tone(1568.0, 0.13, 'sine', 0.07, 0.07); },
    timeUp: function () {
      var notes = [784, 659, 523, 392];
      for (var i = 0; i < notes.length; i++) this.tone(notes[i], 0.32, 'triangle', 0.13, i * 0.13);
    }
  };

  var Haptics = {
    style: function () {
      var c = window.Capacitor;
      if (c && c.Plugins && c.Plugins.Haptics) return c.Plugins.Haptics;
      return null;
    },
    buzz: function (pattern) {
      try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
    },
    light: function () {
      this.buzz(8);
      var h = this.style();
      if (h && h.impact) { try { h.impact({ style: 'LIGHT' }).catch(function () {}); } catch (e) {} }
    },
    medium: function () {
      this.buzz([10, 30, 14]);
      var h = this.style();
      if (h && h.impact) { try { h.impact({ style: 'MEDIUM' }).catch(function () {}); } catch (e) {} }
    },
    success: function () {
      this.buzz([12, 40, 18]);
      var h = this.style();
      if (h && h.impact) { try { h.impact({ style: 'HEAVY' }).catch(function () {}); } catch (e) {} }
    }
  };

  /* ------------------------------------------------------------------ *
   * 상태
   * ------------------------------------------------------------------ */
  var S = {
    mode: 'stage',            // 'stage' | 'time'
    level: 1,
    board: null,
    applied: [],
    initial: [],
    moves: 0,
    undo: [],
    combo: 0,
    score: 0,
    hintsUsed: 0,
    hintIdx: -1,
    busy: false,
    running: false,
    timeEnd: 0,
    timeLeft: TIME_MS,
    clearedCount: 0,
    ended: false,
    rafId: 0,
    hiddenAt: 0
  };

  var tiles = [];
  var panelHandler = null;
  var panelSticky = false;
  var toastTimer = 0;
  var hintTimer = 0;
  var rafLoop = null;

  /* ------------------------------------------------------------------ *
   * 유틸
   * ------------------------------------------------------------------ */
  function zeros(n) { var a = new Array(n); for (var i = 0; i < n; i++) a[i] = 0; return a; }

  function setScreen(name) {
    var home = name === 'home';
    el.home.hidden = !home;
    el.game.hidden = home;
    el.home.classList.toggle('is-active', home);
    el.game.classList.toggle('is-active', !home);
  }

  function toast(msg, ms) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.hidden = true; }, ms || 1800);
  }

  function openPanel(html, handler, sticky) {
    el.panel.innerHTML = html;
    el.panel.scrollTop = 0;
    el.overlay.hidden = false;
    panelHandler = handler || null;
    panelSticky = !!sticky;
  }

  function closePanel() {
    el.overlay.hidden = true;
    el.panel.innerHTML = '';
    panelHandler = null;
    panelSticky = false;
  }

  function panelOpen() { return !el.overlay.hidden; }

  /* ------------------------------------------------------------------ *
   * 타일 렌더링
   * ------------------------------------------------------------------ */
  function faceUpdate(tile, color, special) {
    var locked = special === TILE.LOCKED;
    tile.dataset.color = locked ? 'lock' : String(color);
    var sym = tile.querySelector('.sym');
    if (sym) sym.textContent = locked ? '' : (SYMBOLS[color] || '');
    var badge = tile.querySelector('.badge');
    if (badge) badge.textContent = special === TILE.LIGHTNING ? '⚡' : (special === TILE.DIAGONAL ? '✕' : '');
  }

  function makeLockIcon() {
    var span = document.createElement('span');
    span.className = 'lock-ico';
    span.innerHTML =
      '<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">' +
      '<path d="M7.5 10V7.2A4.5 4.5 0 0 1 16.5 7.2V10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      '<rect x="4.5" y="10" width="15" height="10.5" rx="3" fill="currentColor" opacity=".85"/>' +
      '</svg>';
    return span;
  }

  function renderBoard() {
    var b = S.board;
    tiles = [];
    el.board.innerHTML = '';
    el.board.classList.remove('win');
    el.board.style.setProperty('--cols', String(b.cols));
    el.board.style.gridTemplateRows = 'repeat(' + b.rows + ', 1fr)';

    for (var i = 0; i < b.rows * b.cols; i++) {
      var tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'tile';
      tile.dataset.index = String(i);

      var face = document.createElement('span');
      face.className = 'face';
      var sym = document.createElement('span');
      sym.className = 'sym';
      var badge = document.createElement('span');
      badge.className = 'badge';
      face.appendChild(sym);
      face.appendChild(badge);
      face.appendChild(makeLockIcon());
      tile.appendChild(face);

      faceUpdate(tile, b.colors[i], b.special[i]);
      var r = Math.floor(i / b.cols) + 1, c = (i % b.cols) + 1;
      tile.setAttribute('aria-label',
        b.special[i] === TILE.LOCKED ? t('lockedTile') : t('tileLabel') + ' ' + r + ',' + c);
      if (b.special[i] === TILE.LOCKED) tile.setAttribute('aria-disabled', 'true');

      el.board.appendChild(tile);
      tiles.push(tile);
    }
  }

  function flipTile(i, delay) {
    var tile = tiles[i];
    if (!tile) return;
    var target = S.board.colors[i];
    var special = S.board.special[i];
    tile.classList.remove('flip');
    void tile.offsetWidth;            // 애니메이션 재시작
    tile.classList.add('flip');
    clearTimeout(tile._flipT);
    tile._flipT = setTimeout(function () {
      faceUpdate(tile, target, special);
    }, delay === undefined ? 135 : delay);
    clearTimeout(tile._flipEnd);
    tile._flipEnd = setTimeout(function () { tile.classList.remove('flip'); }, 380);
  }

  function repaintAll() {
    if (!S.board) return;
    for (var i = 0; i < tiles.length; i++) faceUpdate(tiles[i], S.board.colors[i], S.board.special[i]);
  }

  function ripple(i) {
    var tile = tiles[i];
    if (!tile) return;
    var face = tile.querySelector('.face');
    if (!face) return;
    var r = document.createElement('span');
    r.className = 'ripple';
    face.appendChild(r);
    setTimeout(function () { if (r.parentNode) r.parentNode.removeChild(r); }, 560);
  }

  function shake(i) {
    var tile = tiles[i];
    if (!tile) return;
    tile.classList.remove('shake');
    void tile.offsetWidth;
    tile.classList.add('shake');
    setTimeout(function () { tile.classList.remove('shake'); }, 320);
  }

  function popTiles() {
    for (var i = 0; i < tiles.length; i++) {
      (function (tile, k) {
        setTimeout(function () {
          tile.classList.add('pop');
          setTimeout(function () { tile.classList.remove('pop'); }, 520);
        }, k * 26);
      })(tiles[i], i);
    }
  }

  function clearHint() {
    if (S.hintIdx >= 0 && tiles[S.hintIdx]) tiles[S.hintIdx].classList.remove('hinted');
    S.hintIdx = -1;
    clearTimeout(hintTimer);
  }

  /* ------------------------------------------------------------------ *
   * HUD
   * ------------------------------------------------------------------ */
  function updateCombo() {
    if (S.combo >= 2) {
      el.combo.hidden = false;
      el.comboMult.textContent = 'x' + Math.min(S.combo, 6);
    } else {
      el.combo.hidden = true;
    }
  }

  function updateHud() {
    if (!S.board) return;
    var timeMode = S.mode === 'time';
    el.moves.textContent = String(timeMode ? S.clearedCount : S.moves);
    if (el.movesLabel) el.movesLabel.textContent = t(timeMode ? 'clearedLabel' : 'moves');
    el.par.textContent = String(S.board.par);
    el.score.textContent = num(S.score);
    el.undo.disabled = S.undo.length === 0;
    updateCombo();
  }

  function updateLevelPill() {
    if (S.mode === 'stage') {
      el.hudLevel.textContent = t('lv') + ' ' + S.level;
      el.hudLevel.hidden = false;
      el.hudTimer.hidden = true;
    } else {
      el.hudLevel.hidden = true;
      el.hudTimer.hidden = false;
    }
  }

  function updateTimerUi() {
    var total = Math.max(0, S.timeLeft);
    var pct = Math.max(0, Math.min(100, (total / TIME_MS) * 100));
    el.timerFill.style.width = pct + '%';
    el.timerText.textContent = (total / 1000).toFixed(1).replace(/\.0$/, '');
    el.hudTimer.classList.toggle('urgent', total <= 10000);
  }

  /* ------------------------------------------------------------------ *
   * 게임 시작
   * ------------------------------------------------------------------ */
  function beginBoard(level, seed) {
    var board = Core.makeLevel(level, seed);
    S.board = board;
    S.initial = board.colors.slice();
    S.applied = zeros(board.colors.length);
    S.moves = 0;
    S.undo = [];
    clearHint();
    renderBoard();
    updateLevelPill();
    updateHud();
    announceSpecials(board);
  }

  function announceSpecials(board) {
    var kinds = [
      { key: TILE.LIGHTNING, name: 'lightning' },
      { key: TILE.DIAGONAL, name: 'diagonal' },
      { key: TILE.LOCKED, name: 'locked' }
    ];
    for (var i = 0; i < kinds.length; i++) {
      var kind = kinds[i];
      if (!save.seen[kind.name] && board.special.indexOf(kind.key) >= 0) {
        save.seen[kind.name] = true;
        persist();
        toast(fmt('unlockFmt', { name: t(kind.name) }), 2200);
        break;
      }
    }
  }

  function startStage(level) {
    Sound.init();
    S.mode = 'stage';
    S.level = Math.max(1, level | 0);
    S.score = save.stageScore || 0;
    S.combo = 0;
    S.busy = false;
    S.running = false;
    stopTimer();
    setScreen('game');
    beginBoard(S.level);
  }

  function nextStageLevel() {
    S.level += 1;
    save.highestLevel = Math.max(save.highestLevel || 1, S.level);
    persist();
    S.busy = false;
    beginBoard(S.level);
  }

  /* ------------------------------- 타임어택 ------------------------------- */
  function startTimeAttack() {
    Sound.init();
    S.mode = 'time';
    S.score = 0;
    S.combo = 0;
    S.clearedCount = 0;
    S.busy = false;
    S.timeLeft = TIME_MS;
    S.timeEnd = now() + TIME_MS;
    S.running = true;
    S.ended = false;
    setScreen('game');
    nextTimePuzzle();
    updateTimerUi();
    startTimer();
  }

  function nextTimePuzzle() {
    var lvl = 6 + Math.min(40, S.clearedCount * 2);
    S.level = lvl;
    beginBoard(lvl, 'time:' + Date.now() + ':' + S.clearedCount);
  }

  function now() {
    return (window.performance && performance.now) ? performance.now() : Date.now();
  }

  function startTimer() {
    stopTimer();
    var loop = function () {
      if (S.mode !== 'time' || !S.running) return;
      S.timeLeft = Math.max(0, S.timeEnd - now());
      updateTimerUi();
      if (S.timeLeft <= 0) {
        S.running = false;
        if (!S.busy) endTimeAttack();
        return;
      }
      rafLoop = requestAnimationFrame(loop);
    };
    rafLoop = requestAnimationFrame(loop);
  }

  function stopTimer() {
    if (rafLoop) { cancelAnimationFrame(rafLoop); rafLoop = null; }
  }

  function endTimeAttack() {
    if (S.ended) return;
    S.ended = true;
    S.running = false;
    S.busy = true;
    stopTimer();
    Sound.timeUp();
    Haptics.medium();
    var record = S.score > (save.timeBest || 0);
    if (record) { save.timeBest = S.score; }
    save.levelsCleared = (save.levelsCleared || 0) + S.clearedCount;
    persist();

    var html = '' +
      '<h2>' + t('timeUp') + '</h2>' +
      (record ? '<p class="gain">' + t('newRecord') + '</p>' : '') +
      '<p class="sub">' + fmt('clearedFmt', { n: S.clearedCount }) + ' · ' + t('bestIs') + ' ' + num(save.timeBest) + '</p>' +
      '<p class="gain">' + fmt('scoreFmt', { n: num(S.score) }) + '</p>' +
      '<div class="btns">' +
        '<button class="btn primary" type="button" data-act="again">' + t('again') + '</button>' +
        '<button class="btn ghost" type="button" data-act="home">' + t('home') + '</button>' +
      '</div>';
    openPanel(html, function (act) {
      if (act === 'again') { closePanel(); startTimeAttack(); }
      else if (act === 'home') { closePanel(); goHome(); }
    }, true);
  }

  /* ------------------------------------------------------------------ *
   * 탭 처리
   * ------------------------------------------------------------------ */
  function doTap(i) {
    if (panelOpen() || S.busy || !S.board) return;
    if (S.board.special[i] === TILE.LOCKED) {
      Sound.invalid();
      Haptics.buzz(6);
      shake(i);
      return;
    }
    if (S.mode === 'time' && !S.running) return;

    S.undo.push({ colors: S.board.colors.slice(), applied: S.applied.slice(), moves: S.moves });
    if (S.undo.length > 200) S.undo.shift();

    var special = S.board.special[i];
    var changed = Core.tap(S.board, i);
    S.applied[i] = (S.applied[i] + 1) % S.board.cycle;
    S.moves += 1;
    clearHint();

    ripple(i);
    if (changed) {
      for (var k = 0; k < changed.length; k++) flipTile(changed[k]);
    }
    if (special === TILE.LIGHTNING || special === TILE.DIAGONAL) {
      Sound.special();
      Haptics.medium();
    } else {
      Sound.tap(S.moves - 1);
      Haptics.light();
    }
    updateHud();

    if (Core.isCleared(S.board)) onClear();
  }

  function onClear() {
    S.busy = true;
    var b = S.board;
    var par = b.par;
    var moves = S.moves;
    var stars = moves <= par ? 3 : (moves <= par + 2 ? 2 : 1);
    var perfect = stars === 3;
    S.combo = perfect ? S.combo + 1 : 0;
    var mult = Math.max(1, Math.min(S.combo, 6));

    Sound.clear();
    if (perfect) Sound.perfect();
    Haptics.success();
    el.board.classList.add('win');
    popTiles();

    if (S.mode === 'stage') {
      var base = 60 + b.level * 8 + Math.max(0, par - moves) * 15;
      var gained = Math.round(base * mult);
      S.score += gained;
      save.stageScore = S.score;
      save.highestLevel = Math.max(save.highestLevel || 1, b.level + 1);
      save.levelsCleared = (save.levelsCleared || 0) + 1;
      persist();
      updateHud();
      setTimeout(function () { showClearPanel(stars, perfect, gained, mult, par, moves); }, 520);
    } else {
      var tbase = 80 + par * 10 + Math.max(0, par - moves) * 20;
      var tgain = Math.round(tbase * mult);
      S.score += tgain;
      S.clearedCount += 1;
      if (perfect) {
        var cap = now() + TIME_MS;
        S.timeEnd = Math.min(S.timeEnd + PERFECT_BONUS_MS, cap);
      }
      updateHud();
      updateLevelPill();
      toast('+' + num(tgain) + (perfect ? '  ·  ' + t('timeBonus') : ''), 1200);
      setTimeout(function () {
        if (S.mode !== 'time') return;
        S.busy = false;
        if (S.timeLeft <= 0) { endTimeAttack(); return; }
        nextTimePuzzle();
      }, 420);
    }
  }

  function showClearPanel(stars, perfect, gained, mult, par, moves) {
    var starHtml = '';
    for (var i = 0; i < 3; i++) starHtml += '<span class="star' + (i < stars ? ' on' : '') + '">★</span>';
    var html = '' +
      '<div class="stars">' + starHtml + '</div>' +
      '<h2>' + (perfect ? t('perfect') : t('clear')) + '</h2>' +
      '<p class="sub">Lv ' + S.level + ' · ' + fmt('movesFmt', { n: moves }) + ' · ' + fmt('parFmt', { n: par }) + '</p>' +
      '<p class="gain">' + fmt('gainFmt', { n: num(gained) }) + (mult > 1 ? '  ×' + mult : '') + '</p>' +
      '<p class="note">' + t('score') + ' ' + num(S.score) + '</p>' +
      '<div class="btns">' +
        '<button class="btn primary" type="button" data-act="next">' + t('next') + '</button>' +
        '<button class="btn ghost" type="button" data-act="home">' + t('home') + '</button>' +
      '</div>';
    openPanel(html, function (act) {
      if (act === 'next') { closePanel(); nextStageLevel(); }
      else if (act === 'home') { closePanel(); goHome(); }
    }, true);
  }

  /* ------------------------------------------------------------------ *
   * 컨트롤
   * ------------------------------------------------------------------ */
  function undo() {
    if (S.busy || panelOpen() || !S.board) return;
    var snap = S.undo.pop();
    if (!snap) return;
    S.board.colors = snap.colors.slice();
    S.applied = snap.applied.slice();
    S.moves = snap.moves;
    clearHint();
    repaintAll();
    updateHud();
    Sound.ui();
  }

  function resetLevel() {
    if (S.busy || panelOpen() || !S.board) return;
    S.board.colors = S.initial.slice();
    S.applied = zeros(S.applied.length);
    S.moves = 0;
    S.undo = [];
    clearHint();
    repaintAll();
    updateHud();
    Sound.ui();
    Haptics.light();
  }

  function showHint() {
    if (S.busy || panelOpen() || !S.board) return;
    var idx = Core.hintTile(S.board, S.applied);
    if (idx < 0) return;
    clearHint();
    S.hintIdx = idx;
    S.hintsUsed += 1;
    if (tiles[idx]) tiles[idx].classList.add('hinted');
    Sound.hint();
    Haptics.light();
    toast(t('hintShown'), 1600);
    hintTimer = setTimeout(clearHint, 3200);
  }

  /* ------------------------------------------------------------------ *
   * 홈 / 설정
   * ------------------------------------------------------------------ */
  function updateHome() {
    var lv = save.highestLevel || 1;
    var started = lv > 1 || (save.stageScore || 0) > 0;
    el.stageSub.textContent = started
      ? (t('lv') + ' ' + lv + ' · ' + num(save.stageScore) + t('pt'))
      : t('stageSub');
    el.stageGo.textContent = started ? t('resume') : t('start');
    el.timeBest.textContent = num(save.timeBest);
    el.homeProgress.textContent = t('lv') + ' ' + lv + ' · ' + num(save.stageScore) + t('pt');
    el.homeSound.setAttribute('aria-pressed', save.sound ? 'true' : 'false');
    el.homeSymbols.setAttribute('aria-pressed', save.symbols ? 'true' : 'false');
    el.icoLang.textContent = save.lang === 'ko' ? 'EN' : 'KO';
    updateSoundIcons();
    document.body.classList.toggle('no-symbols', !save.symbols);
  }

  function updateSoundIcons() {
    var icon = save.sound ? '🔊' : '🔇';
    if (el.icoSound) el.icoSound.textContent = icon;
    if (el.icoSound2) el.icoSound2.textContent = icon;
    if (el.sound) el.sound.setAttribute('aria-label', t('sound'));
    if (el.homeSound) el.homeSound.setAttribute('aria-pressed', save.sound ? 'true' : 'false');
  }

  function toggleSound() {
    save.sound = !save.sound;
    persist();
    updateSoundIcons();
    Sound.init();
    if (save.sound) Sound.ui();
  }

  function toggleSymbols() {
    save.symbols = !save.symbols;
    persist();
    el.homeSymbols.setAttribute('aria-pressed', save.symbols ? 'true' : 'false');
    document.body.classList.toggle('no-symbols', !save.symbols);
    Sound.ui();
  }

  function toggleLang() {
    save.lang = save.lang === 'ko' ? 'en' : 'ko';
    persist();
    applyI18n();
    updateHome();
    if (S.board) { updateLevelPill(); updateHud(); repaintAll(); }
    Sound.ui();
  }

  function applyI18n() {
    try { document.documentElement.lang = save.lang === 'ko' ? 'ko' : 'en'; } catch (e) {}
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute('data-i18n');
      if (key) nodes[i].textContent = t(key);
    }
    updateSoundIcons();
  }

  function goHome() {
    if (S.mode === 'time' && S.running) {
      S.running = false;
      stopTimer();
      if (S.score > (save.timeBest || 0)) { save.timeBest = S.score; persist(); }
    }
    S.busy = false;
    setScreen('home');
    updateHome();
    clearHint();
  }

  /* ------------------------------------------------------------------ *
   * 튜토리얼 · 패널
   * ------------------------------------------------------------------ */
  function showTutorial() {
    var rows = [
      { ico: '✛', t: 'tut1t', d: 'tut1d' },
      { ico: '✓', t: 'tut2t', d: 'tut2d' },
      { ico: '⚡', t: 'tut3t', d: 'tut3d' },
      { ico: '★', t: 'tut4t', d: 'tut4d' }
    ];
    var list = '';
    for (var i = 0; i < rows.length; i++) {
      list += '<div class="tut-row"><span class="tut-ico" aria-hidden="true">' + rows[i].ico + '</span>' +
        '<div><b>' + t(rows[i].t) + '</b><p>' + t(rows[i].d) + '</p></div></div>';
    }
    var html = '<h2>' + t('tutTitle') + '</h2>' +
      '<div class="tut-list">' + list + '</div>' +
      '<div class="btns"><button class="btn primary" type="button" data-act="close">' + t('tutBtn') + '</button></div>';
    openPanel(html, function (act) { if (act === 'close') closePanel(); });
  }

  /* ------------------------------------------------------------------ *
   * 이벤트 연결
   * ------------------------------------------------------------------ */
  el.board.addEventListener('pointerdown', function (e) {
    var tile = e.target && e.target.closest ? e.target.closest('.tile') : null;
    if (!tile) return;
    e.preventDefault();
    doTap(parseInt(tile.dataset.index, 10));
  }, { passive: false });

  // 애니메이션 클래스 정리
  el.board.addEventListener('animationend', function (e) {
    var node = e.target;
    if (node && node.classList && node.classList.contains('flip')) node.classList.remove('flip');
  });

  el.playStage.addEventListener('click', function () {
    Sound.init();
    Sound.ui();
    startStage(save.highestLevel || 1);
  });

  el.playTime.addEventListener('click', function () {
    Sound.init();
    Sound.ui();
    startTimeAttack();
  });

  el.back.addEventListener('click', function () {
    if (panelOpen()) { if (!panelSticky) closePanel(); return; }
    Sound.ui();
    goHome();
  });

  el.sound.addEventListener('click', function () { toggleSound(); });
  el.homeSound.addEventListener('click', function () { toggleSound(); });
  el.homeSymbols.addEventListener('click', function () { toggleSymbols(); });
  el.homeHelp.addEventListener('click', function () { Sound.init(); Sound.ui(); showTutorial(); });
  el.homeLang.addEventListener('click', function () { toggleLang(); });

  el.undo.addEventListener('click', undo);
  el.reset.addEventListener('click', resetLevel);
  el.hint.addEventListener('click', showHint);

  el.panel.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!btn) return;
    Sound.ui();
    if (panelHandler) panelHandler(btn.getAttribute('data-act'));
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && panelOpen()) {
      if (!panelSticky) closePanel();
      return;
    }
    if (panelOpen() || el.game.hidden || !S.board) return;
    var k = (e.key || '').toLowerCase();
    if (k === 'z') undo();
    else if (k === 'r') resetLevel();
    else if (k === 'h') showHint();
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      S.hiddenAt = now();
    } else if (S.hiddenAt) {
      var d = now() - S.hiddenAt;
      S.hiddenAt = 0;
      if (S.mode === 'time' && S.running) S.timeEnd += d;   // 백그라운드 시간은 멈춤
    }
  });

  /* ------------------------------------------------------------------ *
   * 부트
   * ------------------------------------------------------------------ */
  function boot() {
    applyI18n();
    updateHome();
    setScreen('home');
    document.body.classList.toggle('no-symbols', !save.symbols);

    // 첫 실행 튜토리얼
    try {
      var params = new URLSearchParams(window.location.search || '');
      if (params.get('tutorial') === '1') { showTutorial(); }
      else if (!save.tutorial) {
        save.tutorial = true;
        persist();
        setTimeout(showTutorial, 650);
      }
    } catch (e) {
      if (!save.tutorial) { save.tutorial = true; persist(); setTimeout(showTutorial, 650); }
    }
  }

  boot();

  // 자동화 테스트용 (콘솔에서 확인 가능)
  window.FlipChainGame = {
    state: S,
    core: Core,
    startStage: startStage,
    startTimeAttack: startTimeAttack,
    tap: doTap,
    undo: undo,
    reset: resetLevel,
    hint: showHint,
    save: function () { return save; }
  };
})();
