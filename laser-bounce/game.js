/* =====================================================================
   LASER BOUNCE · 레이저 바운스 — game.js
   렌더 · 입력 · 사운드 · 진행 저장.  규칙은 core.js(LASER)가 담당한다.
   ===================================================================== */
(function () {
  'use strict';

  var L = window.LASER;
  var STAGES = L.STAGES;
  var SAVE_KEY = 'laserBounce.v1';
  var TAU = Math.PI * 2;

  /* ---------------------------------------------------------------- 저장 */
  var save = { stars: {}, best: 0, muted: false };
  try {
    var raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      var o = JSON.parse(raw);
      if (o && typeof o === 'object') {
        save.stars = o.stars || {};
        save.best = o.best || 0;
        save.muted = !!o.muted;
      }
    }
  } catch (e) { /* 사생활 보호 모드 등 */ }
  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
  }

  /* ---------------------------------------------------------------- 상태 */
  var S = {
    screen: 'home',
    mode: 'stage',
    stage: null,
    ori: [],
    taps: 0,
    hist: [],
    trace: { rays: [], lit: [] },
    lit: [],
    prevLit: [],
    cleared: false,
    level: 1,
    streak: 0,
    angle: [],
    target: [],
    hintAt: -1,
    hintUntil: 0,
    soundOn: !save.muted,
    reducing: false
  };

  var el = {};
  var ctx = null;
  var geo = { w: 0, h: 0, cell: 0, cols: 6, rows: 8, dpr: 1 };
  var particles = [];
  var ripples = [];
  var lastFrame = 0;

  function $(id) { return document.getElementById(id); }

  /* ---------------------------------------------------------------- 사운드 */
  var AC = null;
  function ac() {
    if (AC === false) return null;
    if (!AC) {
      try { AC = new (window.AudioContext || window.webkitAudioContext)(); }
      catch (e) { AC = false; return null; }
    }
    if (AC.state === 'suspended') { try { AC.resume(); } catch (e) {} }
    return AC;
  }
  function blip(freq, dur, type, vol, delay, slide) {
    if (!S.soundOn) return;
    var a = ac();
    if (!a) return;
    var t = a.currentTime + (delay || 0);
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol == null ? 0.07 : vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(a.destination);
    o.start(t);
    o.stop(t + dur + 0.03);
  }
  var GEM_NOTES = [880.0, 1108.73, 1318.51, 1567.98, 1760.0];
  function sndTap() { blip(320, 0.05, 'square', 0.035, 0, 240); }
  function sndGem(i) {
    var f = GEM_NOTES[i % GEM_NOTES.length];
    blip(f, 0.55, 'sine', 0.10);
    blip(f * 2, 0.30, 'triangle', 0.035, 0.01);
    blip(f * 1.5, 0.22, 'sine', 0.02, 0.02);
  }
  function sndWin() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach(function (f, i) {
      blip(f, 0.5, 'triangle', 0.075, i * 0.075);
      blip(f * 2, 0.22, 'sine', 0.03, i * 0.075 + 0.01);
    });
  }
  function sndHint() { blip(660, 0.16, 'sine', 0.05, 0, 990); }
  function sndReset() { blip(260, 0.13, 'sine', 0.05, 0, 150); }

  /* ---------------------------------------------------------------- DOM */
  function bind() {
    el.home = $('screen-home');
    el.stages = $('screen-stages');
    el.game = $('screen-game');
    el.grid = $('stage-grid');
    el.cv = $('cv');
    el.board = $('board');
    el.wrap = $('stage-wrap');
    el.overlay = $('overlay');
    el.panel = $('panel');
    el.flash = $('flash');
    el.tip = $('tip');
    el.hudMode = $('hud-mode');
    el.hudGems = $('hud-gems');
    el.hudGemsTotal = $('hud-gems-total');
    el.hudPar = $('hud-par');
    el.hudTaps = $('hud-taps');
    el.btnUndo = $('btn-undo');
    el.btnReset = $('btn-reset');
    el.btnHint = $('btn-hint');
    ctx = el.cv.getContext('2d');

    $('btn-stages').addEventListener('click', function () { showScreen('stages'); });
    $('btn-endless').addEventListener('click', function () { startEndless(); });
    $('btn-help').addEventListener('click', helpPanel);
    $('btn-back-home').addEventListener('click', function () { showScreen('home'); });
    $('btn-home').addEventListener('click', function () { showScreen('home'); });
    $('btn-sound-home').addEventListener('click', toggleSound);
    $('btn-sound').addEventListener('click', toggleSound);
    el.btnUndo.addEventListener('click', undo);
    el.btnReset.addEventListener('click', resetStage);
    el.btnHint.addEventListener('click', hint);

    el.cv.addEventListener('pointerdown', onBoardDown);
    el.overlay.addEventListener('pointerdown', function (e) {
      if (e.target === el.overlay) closePanel();
    });

    document.addEventListener('keydown', function (e) {
      if (S.screen !== 'game') return;
      if (e.key === 'Escape') { closePanel(); showScreen('home'); }
      if (e.key === 'u' || e.key === 'U') undo();
      if (e.key === 'r' || e.key === 'R') resetStage();
      if (e.key === 'h' || e.key === 'H') hint();
    });

    window.addEventListener('resize', function () { layout(); });
    window.addEventListener('orientationchange', function () { setTimeout(layout, 120); });

    try {
      var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      S.reducing = mq.matches;
    } catch (e) {}
  }

  function toggleSound() {
    S.soundOn = !S.soundOn;
    save.muted = !S.soundOn;
    persist();
    syncSoundIcons();
    if (S.soundOn) sndHint();
  }
  function syncSoundIcons() {
    var spans = document.querySelectorAll('[data-sound-icon]');
    for (var i = 0; i < spans.length; i++) spans[i].textContent = S.soundOn ? '🔊' : '🔇';
  }

  /* ---------------------------------------------------------------- 화면 */
  function showScreen(name) {
    S.screen = name;
    el.home.classList.toggle('is-active', name === 'home');
    el.stages.classList.toggle('is-active', name === 'stages');
    el.game.classList.toggle('is-active', name === 'game');
    if (name === 'home') { renderHome(); closePanel(); }
    if (name === 'stages') buildStageGrid();
    if (name === 'game') { layout(); }
  }

  function renderHome() {
    var cleared = 0, starSum = 0, mirrors = 0;
    for (var k in save.stars) {
      if (!save.stars.hasOwnProperty(k)) continue;
      cleared++;
      starSum += save.stars[k];
    }
    $('stage-progress').textContent = String(cleared);
    $('home-stars').textContent = String(starSum);
    $('home-streak').textContent = String(save.best);
    $('home-cleared').textContent = String(cleared);
    $('endless-best').textContent = String(save.best);
  }

  function buildStageGrid() {
    var cleared = 0, starSum = 0;
    for (var k in save.stars) {
      if (!save.stars.hasOwnProperty(k)) continue;
      cleared++;
      starSum += save.stars[k];
    }
    $('stage-cleared').textContent = String(cleared);
    var html = '';
    for (var i = 0; i < STAGES.length; i++) {
      var no = i + 1;
      var stars = save.stars[no] || 0;
      var locked = no > 1 && !save.stars[no - 1] && !save.stars[no];
      var cls = 'stage-cell';
      if (locked) cls += ' locked';
      else if (stars) cls += ' done';
      if (!locked && !stars) cls += ' next';
      var st = '';
      for (var s = 1; s <= 3; s++) st += '<b class="' + (s <= stars ? 'on' : '') + '">★</b>';
      html += '<button class="' + cls + '" type="button" data-stage="' + no + '"' +
        (locked ? ' aria-disabled="true"' : '') + '>' +
        '<span>' + no + '</span><span class="stage-stars">' + st + '</span></button>';
    }
    el.grid.innerHTML = html;
    var cells = el.grid.querySelectorAll('.stage-cell');
    for (var c = 0; c < cells.length; c++) {
      cells[c].addEventListener('click', function (e) {
        var btn = e.currentTarget;
        if (btn.classList.contains('locked')) { tipShow('앞 스테이지를 먼저 클리어하세요', 1400); return; }
        startStage(parseInt(btn.getAttribute('data-stage'), 10));
      });
    }
  }

  /* ---------------------------------------------------------------- 스테이지 */
  function startStage(no) {
    var st = STAGES[no - 1];
    if (!st) return;
    S.mode = 'stage';
    S.stage = st;
    S.ori = L.orientOf(st);
    S.taps = 0;
    S.hist = [];
    S.cleared = false;
    S.level = 1;
    S.hintAt = -1;
    S.lit = [];
    S.prevLit = [];
    S.angle = S.ori.map(function (o) { return o * 45; });
    S.target = S.ori.slice().map(function (o) { return o * 45; });
    showScreen('game');
    layout();
    el.hudMode.textContent = '스테이지 ' + st.no + ' · ' + st.name;
    el.hudGemsTotal.textContent = String(st.gems.length);
    el.hudPar.innerHTML = '최소 <b>' + st.par + '</b>탭';
    refresh(true);
    tipShow(st.tip || '거울을 탭해 빛을 돌려 보세요', 3200);
  }

  function startEndless() {
    S.mode = 'endless';
    S.level = 1;
    S.streak = 0;
    nextEndless();
  }

  function nextEndless() {
    var seed = (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0;
    var st = L.genEndless(S.level, seed);
    S.mode = 'endless';
    S.stage = st;
    S.ori = L.orientOf(st);
    S.taps = 0;
    S.hist = [];
    S.cleared = false;
    S.hintAt = -1;
    S.lit = [];
    S.prevLit = [];
    S.angle = S.ori.map(function (o) { return o * 45; });
    S.target = S.ori.slice().map(function (o) { return o * 45; });
    showScreen('game');
    layout();
    el.hudMode.textContent = '무한 퍼즐 ' + S.level + ' · 연속 ' + S.streak;
    el.hudGemsTotal.textContent = String(st.gems.length);
    el.hudPar.innerHTML = '최소 <b>' + st.par + '</b>탭';
    refresh(true);
    tipShow('빛을 이어 보석을 모두 켜세요', 2200);
  }

  function refresh(instant) {
    var res = L.trace(S.stage, S.ori);
    S.prevLit = S.lit.slice();
    S.trace = res;
    S.lit = res.lit;
    var litN = 0;
    for (var i = 0; i < S.lit.length; i++) if (S.lit[i]) litN++;
    el.hudGems.textContent = String(litN);
    el.hudTaps.innerHTML = '<b>' + S.taps + '</b><span>탭</span>';
    el.btnUndo.disabled = S.hist.length === 0;
    el.btnReset.disabled = S.taps === 0;
    if (!instant) {
      for (var g = 0; g < S.lit.length; g++) {
        if (S.lit[g] && !S.prevLit[g]) {
          sndGem(g);
          burst(gemXY(g), 14, 95, 240);
        }
      }
    }
    if (!S.cleared && litN === S.stage.gems.length && litN > 0) {
      S.cleared = true;
      setTimeout(onClear, 320);
    }
  }

  function onBoardDown(e) {
    if (S.cleared) return;
    var rect = el.cv.getBoundingClientRect();
    var x = e.clientX - rect.left, y = e.clientY - rect.top;
    var c = Math.floor(x / geo.cell), r = Math.floor(y / geo.cell);
    if (r < 0 || r >= geo.rows || c < 0 || c >= geo.cols) return;
    tapCell(r, c);
  }

  function tapCell(r, c) {
    if (!S.stage || S.cleared) return;
    var ix = L.index(S.stage);
    var mi = ix.mirrors[r * 1000 + c];
    if (mi === undefined) {
      ripples.push({ x: (c + 0.5) * geo.cell, y: (r + 0.5) * geo.cell, t: 0 });
      return;
    }
    S.hist.push([mi, S.ori[mi]]);
    S.ori[mi] = (S.ori[mi] + 1) % 4;
    S.target[mi] += 45;
    S.taps++;
    sndTap();
    refresh(false);
  }

  function undo() {
    if (!S.hist.length || S.cleared) return;
    var last = S.hist.pop();
    S.ori[last[0]] = last[1];
    S.target[last[0]] = last[1] * 45;
    S.angle[last[0]] = last[1] * 45;
    S.taps = Math.max(0, S.taps - 1);
    sndReset();
    S.cleared = false;
    refresh(true);
  }

  function resetStage() {
    if (!S.stage || S.cleared) return;
    S.ori = L.orientOf(S.stage);
    S.target = S.ori.map(function (o) { return o * 45; });
    S.angle = S.ori.map(function (o) { return o * 45; });
    S.taps = 0;
    S.hist = [];
    sndReset();
    refresh(true);
  }

  function hint() {
    if (!S.stage || S.cleared) return;
    var sol = S.stage.sol || [];
    var at = -1, delta = 0;
    for (var i = 0; i < S.ori.length; i++) {
      if (sol[i] !== undefined && S.ori[i] !== sol[i]) {
        at = i;
        delta = (sol[i] - S.ori[i] + 4) % 4;
        break;
      }
    }
    if (at < 0) { tipShow('지금 배치가 정답이에요', 1600); return; }
    S.hintAt = at;
    S.hintUntil = performance.now() + 2800;
    sndHint();
    tipShow('이 거울을 ' + delta + '번 더 탭!', 2200);
  }

  function onClear() {
    var st = S.stage;
    var stars = L.stars(S.taps, st.par);
    if (S.mode === 'stage') {
      var prev = save.stars[st.no] || 0;
      if (stars > prev) save.stars[st.no] = stars;
      persist();
      renderHome();
    } else {
      S.streak++;
      if (S.streak > save.best) { save.best = S.streak; persist(); }
    }
    el.flash.classList.remove('clear');
    void el.flash.offsetWidth;
    el.flash.classList.add('clear');
    sndWin();
    for (var i = 0; i < S.stage.gems.length; i++) burst(gemXY(i), 26, 150, 300, i * 60);
    if (S.mode === 'stage') {
      var isLast = st.no >= STAGES.length;
      panel(
        '<div class="panel-kicker">STAGE ' + st.no + ' CLEAR</div>' +
        '<h2 class="panel-title ok">빛을 이었습니다!</h2>' +
        '<div class="panel-stars">' +
        [1, 2, 3].map(function (s) { return '<b class="' + (s <= stars ? 'on' : '') + '">★</b>'; }).join('') +
        '</div>' +
        '<div class="panel-stats"><div>탭<b>' + S.taps + '</b></div>' +
        '<div>최소<b>' + st.par + '</b></div>' +
        '<div>보석<b>' + st.gems.length + '</b></div></div>' +
        '<p class="panel-text">' + (stars === 3 ? '최소 탭! 완벽한 반사였어요.' : '별 3개는 <b>' + st.par + '탭</b> 이내에 가능해요.') + '</p>' +
        '<div class="panel-actions">' +
        (isLast
          ? '<button class="pbtn primary" type="button" data-act="home">처음으로</button>'
          : '<button class="pbtn primary" type="button" data-act="next">다음 스테이지 →</button>') +
        '<button class="pbtn" type="button" data-act="retry">다시 하기</button>' +
        '<button class="pbtn ghost" type="button" data-act="home">홈으로</button>' +
        '</div>'
      );
    } else {
      panel(
        '<div class="panel-kicker">ENDLESS · LEVEL ' + S.level + '</div>' +
        '<h2 class="panel-title ok">연속 ' + S.streak + '!</h2>' +
        '<div class="panel-stats"><div>탭<b>' + S.taps + '</b></div>' +
        '<div>최소<b>' + st.par + '</b></div>' +
        '<div>최고<b>' + save.best + '</b></div></div>' +
        '<p class="panel-text">' + (st.par === S.taps ? '최소 탭으로 통과했어요.' : '다음 퍼즐은 조금 더 넓어집니다.') + '</p>' +
        '<div class="panel-actions">' +
        '<button class="pbtn primary" type="button" data-act="nextEndless">다음 퍼즐 →</button>' +
        '<button class="pbtn ghost" type="button" data-act="home">그만두기</button>' +
        '</div>'
      );
    }
  }

  function nextStage() {
    closePanel();
    var no = S.stage.no + 1;
    if (no <= STAGES.length) startStage(no);
  }

  /* ---------------------------------------------------------------- 패널 */
  function panel(html) {
    el.panel.innerHTML = html;
    el.overlay.hidden = false;
    var btns = el.panel.querySelectorAll('[data-act]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function (e) {
        var act = e.currentTarget.getAttribute('data-act');
        if (act === 'next') nextStage();
        else if (act === 'retry') { var no = S.stage.no; closePanel(); startStage(no); }
        else if (act === 'nextEndless') { closePanel(); S.level++; nextEndless(); }
        else if (act === 'home') { closePanel(); showScreen('home'); }
      });
    }
  }
  function closePanel() { el.overlay.hidden = true; el.panel.innerHTML = ''; }

  function helpPanel() {
    panel(
      '<div class="panel-kicker">HOW TO PLAY</div>' +
      '<h2 class="panel-title">빛을 이어라</h2>' +
      '<ul class="help-list">' +
      '<li><i>1</i><span><em>거울을 탭</em>하면 45°씩 돌아갑니다. 빛줄기는 실시간으로 꺾여요.</span></li>' +
      '<li><i>2</i><span><em>보석</em>에 빛이 닿으면 켜집니다. 모든 보석을 <em>동시에</em> 켜면 클리어.</span></li>' +
      '<li><i>3</i><span><em>프리즘</em>은 빛을 둘로 갈라요 (직진 + 오른쪽). 갈라진 빛도 보석을 켭니다.</span></li>' +
      '<li><i>4</i><span><em>포털</em>은 같은 색끼리 이어져, 들어간 방향 그대로 반대편에서 나옵니다.</span></li>' +
      '<li><i>5</i><span>최소 탭으로 풀면 <em>별 3개</em>. 되돌리기·초기화·힌트는 언제나 무료예요.</span></li>' +
      '</ul>' +
      '<div class="panel-actions"><button class="pbtn primary" type="button" data-act="close">알겠어요</button></div>'
    );
    var b = el.panel.querySelector('[data-act="close"]');
    if (b) b.addEventListener('click', closePanel);
  }

  /* ---------------------------------------------------------------- 팁 */
  var tipTimer = 0;
  function tipShow(text, ms) {
    el.tip.textContent = text;
    el.tip.classList.add('show');
    clearTimeout(tipTimer);
    tipTimer = setTimeout(function () { el.tip.classList.remove('show'); }, ms || 2000);
  }

  /* ---------------------------------------------------------------- 기하 */
  function layout() {
    if (!S.stage) return;
    var wrapRect = el.wrap.getBoundingClientRect();
    var w = Math.max(80, wrapRect.width), h = Math.max(80, wrapRect.height);
    var cols = S.stage.cols, rows = S.stage.rows;
    var pad = Math.min(w, h) * 0.02;
    var cw = (w - pad * 2) / cols;
    /* 세로가 남는 화면에서는 칸을 최대 1.24배까지 세로로 늘려 보드를 키운다
       (빛은 직교로만 흐르므로 칸이 직사각형이어도 반사는 그대로 맞는다) */
    var ch = Math.min((h - pad * 2) / rows, cw * 1.24);
    var bw = Math.floor(cw * cols), bh = Math.floor(ch * rows);
    el.board.style.width = bw + 'px';
    el.board.style.height = bh + 'px';
    var dpr = Math.min(3, window.devicePixelRatio || 1);
    el.cv.width = Math.round(bw * dpr);
    el.cv.height = Math.round(bh * dpr);
    el.cv.style.width = bw + 'px';
    el.cv.style.height = bh + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    geo = { w: bw, h: bh, cw: bw / cols, ch: bh / rows,
            cell: Math.min(bw / cols, bh / rows), cols: cols, rows: rows, dpr: dpr };
  }

  function cx(c) { return (c + 0.5) * geo.cw; }
  function cy(r) { return (r + 0.5) * geo.ch; }
  function gemXY(i) {
    var g = S.stage.gems[i];
    return { x: cx(g[1]), y: cy(g[0]) };
  }

  /* ---------------------------------------------------------------- 파티클 */
  function burst(p, n, spread, life, delay) {
    if (S.reducing) return;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU;
      var sp = (0.3 + Math.random() * 0.7) * spread;
      particles.push({
        x: p.x, y: p.y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        t: -(delay || 0) / 1000, life: (life || 300) / 1000,
        r: geo.cell * (0.03 + Math.random() * 0.05),
        hue: 150 + Math.random() * 40
      });
    }
  }

  /* ---------------------------------------------------------------- 그리기 */
  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function draw(t) {
    if (!ctx || !geo.cell) return;
    var g = geo, cell = g.cell;
    ctx.clearRect(0, 0, g.w, g.h);

    /* 보드 바탕 */
    var bg = ctx.createRadialGradient(g.w * 0.5, g.h * 0.36, cell * 0.4, g.w * 0.5, g.h * 0.5, Math.max(g.w, g.h) * 0.8);
    bg.addColorStop(0, 'rgba(30,38,66,.92)');
    bg.addColorStop(0.55, 'rgba(13,18,36,.96)');
    bg.addColorStop(1, 'rgba(6,8,18,.98)');
    roundRect(ctx, 0, 0, g.w, g.h, Math.min(22, cell * 0.42));
    ctx.fillStyle = bg;
    ctx.fill();

    /* 격자 */
    ctx.save();
    ctx.strokeStyle = 'rgba(160,190,255,.07)';
    ctx.lineWidth = 1;
    for (var c = 1; c < g.cols; c++) {
      ctx.beginPath(); ctx.moveTo(c * cell, 0); ctx.lineTo(c * cell, g.h); ctx.stroke();
    }
    for (var r = 1; r < g.rows; r++) {
      ctx.beginPath(); ctx.moveTo(0, r * cell); ctx.lineTo(g.w, r * cell); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(200,220,255,.10)';
    for (var rr = 0; rr <= g.rows; rr++) {
      for (var cc = 0; cc <= g.cols; cc++) {
        ctx.fillRect(cc * cell - 1, rr * cell - 1, 2, 2);
      }
    }
    ctx.restore();

    if (!S.stage) return;

    /* 경계 */
    roundRect(ctx, 0.5, 0.5, g.w - 1, g.h - 1, Math.min(22, cell * 0.42));
    ctx.strokeStyle = 'rgba(180,205,255,.12)';
    ctx.lineWidth = 1;
    ctx.stroke();

    drawPortals(t);
    drawWalls();
    drawPrisms(t);
    drawGems(t, false);
    drawMirrors(t);
    drawBeam(t);
    drawGems(t, true);
    drawEmitter(t);
    drawParticles(t);
    drawRipples(t);

    if (S.hintAt >= 0 && performance.now() < S.hintUntil) drawHint(t);
  }

  function mirrorCenter(i) {
    var m = S.stage.mirrors[i];
    return { x: cx(m[1]), y: cy(m[0]) };
  }
  function mirrorAngle(i) {
    var target = S.target[i] || 0;
    var cur = S.angle[i] || 0;
    var diff = target - cur;
    if (Math.abs(diff) < 0.4) { S.angle[i] = target; return target; }
    S.angle[i] = cur + diff * 0.24;
    return S.angle[i];
  }

  function drawMirrors(t) {
    var cell = geo.cell;
    for (var i = 0; i < S.stage.mirrors.length; i++) {
      var p = mirrorCenter(i);
      var ang = mirrorAngle(i) * Math.PI / 180;
      var len = cell * 0.80, th = cell * 0.135;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      ctx.shadowColor = 'rgba(150,190,255,.55)';
      ctx.shadowBlur = cell * 0.28;
      var mg = ctx.createLinearGradient(-len / 2, -th / 2, len / 2, th / 2);
      mg.addColorStop(0, '#c9d6f2');
      mg.addColorStop(0.35, '#ffffff');
      mg.addColorStop(0.55, '#9fb2d8');
      mg.addColorStop(1, '#63719b');
      ctx.fillStyle = mg;
      roundRect(ctx, -len / 2, -th / 2, len, th, th / 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = Math.max(0.8, cell * 0.012);
      ctx.beginPath();
      ctx.moveTo(-len / 2 + th, -th * 0.18);
      ctx.lineTo(len / 2 - th, -th * 0.18);
      ctx.stroke();
      /* 회전 손잡이 점 */
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1.6, cell * 0.026), 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawGemShape(x, y, rad, lit, i) {
    var cell = geo.cell;
    ctx.save();
    ctx.translate(x, y);
    var sides = 6, rot = -Math.PI / 2;
    ctx.beginPath();
    for (var k = 0; k < sides; k++) {
      var a = rot + k * TAU / sides;
      var px = Math.cos(a) * rad, py = Math.sin(a) * rad;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (lit) {
      ctx.shadowColor = 'rgba(95,240,200,.85)';
      ctx.shadowBlur = cell * 0.55;
      var gr = ctx.createRadialGradient(-rad * 0.25, -rad * 0.3, rad * 0.1, 0, 0, rad);
      gr.addColorStop(0, '#ffffff');
      gr.addColorStop(0.45, '#9dffe6');
      gr.addColorStop(1, '#1fb99c');
      ctx.fillStyle = gr;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(220,255,248,.9)';
      ctx.lineWidth = Math.max(1, cell * 0.014);
      ctx.stroke();
      /* 내부 광채 */
      ctx.globalAlpha = 0.55 + 0.25 * Math.sin(performance.now() / 260 + i);
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.42, 0, TAU);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      var gr2 = ctx.createRadialGradient(-rad * 0.3, -rad * 0.3, rad * 0.1, 0, 0, rad);
      gr2.addColorStop(0, 'rgba(96,168,166,.62)');
      gr2.addColorStop(1, 'rgba(12,34,38,.9)');
      ctx.fillStyle = gr2;
      ctx.shadowColor = 'rgba(95,240,200,.22)';
      ctx.shadowBlur = cell * 0.18;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(120,250,215,.55)';
      ctx.lineWidth = Math.max(1, cell * 0.014);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -rad * 0.7); ctx.lineTo(0, rad * 0.7);
      ctx.moveTo(-rad * 0.6, 0); ctx.lineTo(rad * 0.6, 0);
      ctx.strokeStyle = 'rgba(95,240,200,.16)';
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGems(t, overlay) {
    var cell = geo.cell;
    for (var i = 0; i < S.stage.gems.length; i++) {
      var p = gemXY(i);
      var lit = S.lit[i];
      if (overlay !== !!lit) continue;
      drawGemShape(p.x, p.y, cell * 0.245, lit, i);
      if (lit) {
        /* 빛무리 */
        var g2 = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, cell * 0.62);
        g2.addColorStop(0, 'rgba(95,240,200,.28)');
        g2.addColorStop(1, 'rgba(95,240,200,0)');
        ctx.fillStyle = g2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, cell * 0.62, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawWalls() {
    var walls = S.stage.walls || [];
    var cell = geo.cell;
    for (var i = 0; i < walls.length; i++) {
      var x = walls[i][1] * cell, y = walls[i][0] * cell;
      var m = cell * 0.12;
      roundRect(ctx, x + m, y + m, cell - m * 2, cell - m * 2, cell * 0.14);
      ctx.fillStyle = 'rgba(120,136,170,.20)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(170,190,225,.30)';
      ctx.lineWidth = Math.max(1, cell * 0.016);
      ctx.stroke();
      ctx.save();
      ctx.beginPath();
      roundRect(ctx, x + m, y + m, cell - m * 2, cell - m * 2, cell * 0.14);
      ctx.clip();
      ctx.strokeStyle = 'rgba(170,190,225,.14)';
      ctx.lineWidth = Math.max(1, cell * 0.02);
      for (var k = -2; k < 4; k++) {
        ctx.beginPath();
        ctx.moveTo(x + m + k * cell * 0.24, y + cell);
        ctx.lineTo(x + m + k * cell * 0.24 + cell, y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawPrisms(t) {
    var prisms = S.stage.prisms || [];
    var cell = geo.cell;
    for (var i = 0; i < prisms.length; i++) {
      var x = cx(prisms[i][1]), y = cy(prisms[i][0]);
      var s = cell * 0.30;
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.92, s * 0.72);
      ctx.lineTo(-s * 0.92, s * 0.72);
      ctx.closePath();
      var pg = ctx.createLinearGradient(-s, -s, s, s);
      pg.addColorStop(0, 'rgba(120,255,225,.55)');
      pg.addColorStop(0.5, 'rgba(169,139,255,.45)');
      pg.addColorStop(1, 'rgba(255,143,163,.5)');
      ctx.fillStyle = pg;
      ctx.shadowColor = 'rgba(169,139,255,.65)';
      ctx.shadowBlur = cell * 0.35;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(230,240,255,.75)';
      ctx.lineWidth = Math.max(1, cell * 0.016);
      ctx.stroke();
      ctx.restore();
    }
  }

  var PORTAL_COLORS = [['#5ff0c8', '#a9ffe8'], ['#ffcf6b', '#ffe9b5'], ['#a98bff', '#d8caff']];
  function portalCells() {
    var out = [];
    var ps = S.stage.portals || [];
    for (var i = 0; i < ps.length; i++) {
      out.push([ps[i][0], ps[i][1], i, 0]);
      out.push([ps[i][2], ps[i][3], i, 1]);
    }
    return out;
  }
  function drawPortals(t) {
    var cells = portalCells();
    var cell = geo.cell;
    var col = PORTAL_COLORS;
    /* 연결 점선 */
    ctx.save();
    ctx.setLineDash([cell * 0.12, cell * 0.14]);
    ctx.lineDashOffset = -(t * 0.02) % (cell * 0.26);
    ctx.lineWidth = Math.max(1, cell * 0.02);
    for (var i = 0; i < S.stage.portals.length; i++) {
      var ps = S.stage.portals[i];
      ctx.strokeStyle = col[i % col.length][0] + '33';
      ctx.beginPath();
      ctx.moveTo(cx(ps[1]), cy(ps[0]));
      ctx.lineTo(cx(ps[3]), cy(ps[2]));
      ctx.stroke();
    }
    ctx.restore();
    for (var k = 0; k < cells.length; k++) {
      var pc = cells[k];
      var x = cx(pc[1]), y = cy(pc[0]);
      var colors = col[pc[2] % col.length];
      var rad = cell * 0.26;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * 0.0006 * (pc[3] ? -1 : 1));
      ctx.strokeStyle = colors[0];
      ctx.shadowColor = colors[0];
      ctx.shadowBlur = cell * 0.3;
      ctx.lineWidth = Math.max(1.4, cell * 0.035);
      ctx.setLineDash([cell * 0.16, cell * 0.1]);
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = colors[1];
      ctx.lineWidth = Math.max(1, cell * 0.016);
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.55, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawEmitter(t) {
    var e = S.stage.emit;
    var px = cx(e[1]), py = cy(e[0]);
    var cell = geo.cell;
    var pulse = 0.5 + 0.5 * Math.sin(t / 380);
    var dc = L.DIRS[e[2]][1], dr = L.DIRS[e[2]][0];

    ctx.save();
    ctx.translate(px, py);
    var glow = ctx.createRadialGradient(0, 0, 0, 0, 0, cell * 0.78);
    glow.addColorStop(0, 'rgba(255,51,85,' + (0.18 + pulse * 0.16) + ')');
    glow.addColorStop(1, 'rgba(255,51,85,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, cell * 0.78, 0, TAU);
    ctx.fill();

    /* 총구 (본체 뒤에 깔리도록 먼저) */
    var s = cell * 0.33;
    var bx = dc * cell * 0.40, by = dr * cell * 0.40;
    ctx.fillStyle = '#1a2138';
    ctx.strokeStyle = 'rgba(255,143,163,.60)';
    ctx.lineWidth = Math.max(1, cell * 0.016);
    roundRect(ctx, bx - (dc ? cell * 0.11 : cell * 0.10), by - (dr ? cell * 0.11 : cell * 0.10),
      (dc ? cell * 0.26 : cell * 0.20), (dr ? cell * 0.26 : cell * 0.20), cell * 0.06);
    ctx.fillStyle = 'rgba(52,64,96,.95)';
    ctx.fill();
    ctx.stroke();

    /* 본체 */
    roundRect(ctx, -s, -s, s * 2, s * 2, s * 0.42);
    var mg = ctx.createLinearGradient(-s, -s, s, s);
    mg.addColorStop(0, '#333e5e');
    mg.addColorStop(1, '#0f1526');
    ctx.fillStyle = mg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,143,163,.8)';
    ctx.lineWidth = Math.max(1, cell * 0.02);
    ctx.stroke();

    /* 렌즈 */
    var lx = dc * cell * 0.30, ly = dr * cell * 0.30;
    ctx.beginPath();
    ctx.arc(lx, ly, cell * (0.085 + pulse * 0.012), 0, TAU);
    ctx.fillStyle = '#ffe3e8';
    ctx.shadowColor = '#ff3355';
    ctx.shadowBlur = cell * (0.25 + pulse * 0.2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  function drawBeam(t) {
    var rays = S.trace.rays || [];
    var cell = geo.cell;
    if (!rays.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    var passes = [
      { w: cell * 0.34, c: 'rgba(255,40,80,0.10)', blur: cell * 0.55 },
      { w: cell * 0.15, c: 'rgba(255,70,105,0.28)', blur: cell * 0.35 },
      { w: cell * 0.055, c: 'rgba(255,236,242,0.95)', blur: cell * 0.18 }
    ];
    for (var p = 0; p < passes.length; p++) {
      var ps = passes[p];
      ctx.strokeStyle = ps.c;
      ctx.lineWidth = ps.w;
      ctx.shadowColor = 'rgba(255,45,85,.9)';
      ctx.shadowBlur = ps.blur;
      for (var i = 0; i < rays.length; i++) {
        var pts = rays[i].pts;
        if (pts.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(cx(pts[0][1]), cy(pts[0][0]));
        for (var k = 1; k < pts.length; k++) ctx.lineTo(cx(pts[k][1]), cy(pts[k][0]));
        ctx.stroke();
      }
    }
    ctx.shadowBlur = 0;

    /* 흐르는 빛 알갱이 */
    ctx.setLineDash([cell * 0.16, cell * 1.05]);
    ctx.lineDashOffset = -((t * 0.12) % (cell * 1.21));
    ctx.strokeStyle = 'rgba(255,255,255,.55)';
    ctx.lineWidth = Math.max(1.2, cell * 0.038);
    for (var j = 0; j < rays.length; j++) {
      var q = rays[j].pts;
      if (q.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(cx(q[0][1]), cy(q[0][0]));
      for (var m = 1; m < q.length; m++) ctx.lineTo(cx(q[m][1]), cy(q[m][0]));
      ctx.stroke();
    }
    ctx.setLineDash([]);

    /* 빔 끝점 섬광 */
    for (var r2 = 0; r2 < rays.length; r2++) {
      var rr = rays[r2];
      var end = rr.pts[rr.pts.length - 1];
      if (rr.end === 'out') continue;
      var ex = cx(end[1]), ey = cy(end[0]);
      var fg = ctx.createRadialGradient(ex, ey, 0, ex, ey, cell * 0.28);
      fg.addColorStop(0, 'rgba(255,210,220,.55)');
      fg.addColorStop(1, 'rgba(255,51,85,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(ex, ey, cell * 0.28, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawParticles(t) {
    var dt = 1 / 60;
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.t += dt;
      if (p.t < 0) continue;
      if (p.t > p.life) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 26 * dt;
      p.vx *= 0.985;
      var k = 1 - p.t / p.life;
      ctx.globalAlpha = Math.max(0, k);
      ctx.fillStyle = 'hsl(' + p.hue + ',100%,' + (62 + 24 * k) + '%)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.5 + k * 0.8), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawRipples(t) {
    for (var i = ripples.length - 1; i >= 0; i--) {
      var r = ripples[i];
      r.t += 1 / 60;
      if (r.t > 0.45) { ripples.splice(i, 1); continue; }
      var k = r.t / 0.45;
      ctx.strokeStyle = 'rgba(255,220,230,' + (0.30 * (1 - k)) + ')';
      ctx.lineWidth = Math.max(1, geo.cell * 0.02);
      ctx.beginPath();
      ctx.arc(r.x, r.y, geo.cell * (0.12 + k * 0.3), 0, TAU);
      ctx.stroke();
    }
  }

  function drawHint(t) {
    var i = S.hintAt;
    if (i >= S.stage.mirrors.length) return;
    var p = mirrorCenter(i);
    var cell = geo.cell;
    var pulse = 0.5 + 0.5 * Math.sin(t / 180);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,207,107,' + (0.55 + pulse * 0.35) + ')';
    ctx.lineWidth = Math.max(1.5, cell * 0.03);
    ctx.shadowColor = 'rgba(255,207,107,.8)';
    ctx.shadowBlur = cell * 0.3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, cell * (0.4 + pulse * 0.08), 0, TAU);
    ctx.stroke();
    /* 회전 방향 화살표 */
    var rad = cell * 0.52;
    ctx.beginPath();
    ctx.arc(p.x, p.y, rad, -Math.PI * 0.6, Math.PI * 0.15);
    ctx.strokeStyle = 'rgba(255,235,190,.9)';
    ctx.lineWidth = Math.max(1.2, cell * 0.022);
    ctx.stroke();
    var ax = p.x + Math.cos(Math.PI * 0.15) * rad, ay = p.y + Math.sin(Math.PI * 0.15) * rad;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax - cell * 0.07, ay - cell * 0.02);
    ctx.lineTo(ax + cell * 0.02, ay + cell * 0.06);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,235,190,.95)';
    ctx.fill();
    ctx.restore();
  }

  /* ---------------------------------------------------------------- 루프 */
  function loop(ts) {
    var t = ts || 0;
    lastFrame = t;
    if (S.screen === 'game') draw(t);
    requestAnimationFrame(loop);
  }

  /* ---------------------------------------------------------------- 시작 */
  function boot() {
    bind();
    syncSoundIcons();
    renderHome();
    buildStageGrid();
    layout();
    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* ---------------------------------------------------------------- 테스트 훅 */
  window.LASER_TEST = {
    state: function () {
      var litN = 0;
      for (var i = 0; i < S.lit.length; i++) if (S.lit[i]) litN++;
      return {
        screen: S.screen, mode: S.mode, stage: S.stage ? S.stage.no : 0,
        taps: S.taps, ori: S.ori.slice(), par: S.stage ? S.stage.par : 0,
        lit: S.lit.slice(), litN: litN, gems: S.stage ? S.stage.gems.length : 0,
        cleared: S.cleared, streak: S.streak, level: S.level,
        hintAt: S.hintAt, sound: S.soundOn
      };
    },
    layout: function () {
      var de = document.documentElement;
      return {
        winW: window.innerWidth, winH: window.innerHeight,
        docW: Math.max(de.scrollWidth, document.body.scrollWidth, window.innerWidth),
        docH: Math.max(de.scrollHeight, document.body.scrollHeight, window.innerHeight),
        cvW: el.cv ? el.cv.clientWidth : 0,
        cvH: el.cv ? el.cv.clientHeight : 0,
        cell: geo.cell, cols: geo.cols, rows: geo.rows
      };
    },
    cellXY: function (r, c) {
      var rect = el.cv.getBoundingClientRect();
      return { x: rect.left + (c + 0.5) * geo.cell, y: rect.top + (r + 0.5) * geo.cell };
    },
    startStage: function (no) { startStage(no); },
    startEndless: function () { startEndless(); },
    tap: function (r, c) { tapCell(r, c); },
    undo: undo,
    reset: resetStage,
    hint: hint,
    closePanel: closePanel,
    showScreen: showScreen,
    stageData: function () { return S.stage; },
    save: function () { return save; }
  };
})();
