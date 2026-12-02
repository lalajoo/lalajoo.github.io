/* =====================================================================
   MAGNET SNAP · 자석 스냅 — game.js
   렌더(Canvas) · 입력 · 사운드(Web Audio) · 진행 저장(localStorage)
   ===================================================================== */
(function () {
'use strict';

var C = window.MagnetCore;
var T = C.TUNING;
var SAVE_KEY = 'magnet.snap.v1';
var TAU = Math.PI * 2;

function $(sel) { return document.querySelector(sel); }

/* ---------------------------------------------------------------------
   저장
   --------------------------------------------------------------------- */
function loadSave() {
  var base = {stars: {}, best: 0, combo: 0, level: 1, sound: true};
  try {
    var raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return base;
    var o = JSON.parse(raw);
    if (!o || typeof o !== 'object') return base;
    base.stars = o.stars && typeof o.stars === 'object' ? o.stars : {};
    base.best = o.best | 0;
    base.combo = o.combo | 0;
    base.level = Math.max(1, o.level | 0);
    base.sound = o.sound !== false;
    return base;
  } catch (e) { return base; }
}
var save = loadSave();

function persist() {
  try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
}

function clearedCount() {
  var n = 0;
  for (var k in save.stars) if (save.stars[k] > 0) n++;
  return n;
}
function maxUnlocked() {
  var m = 1;
  for (var k in save.stars) {
    if (save.stars[k] > 0) m = Math.max(m, (k | 0) + 1);
  }
  return Math.min(40, m);
}

/* ---------------------------------------------------------------------
   상태
   --------------------------------------------------------------------- */
var S = {
  screen: 'home',
  mode: 'stage',
  stageNo: 1,
  stage: null,
  pol: [],
  toggles: 0,
  hearts: 3,
  level: 1,
  score: 0,
  combo: 0,
  seedBase: 1,
  attempt: 0,
  phase: 'idle',
  flight: null,
  preview: null,
  aimTick: 0,
  ripples: [],
  parts: [],
  shake: 0,
  snapFx: null,
  missFx: null,
  paused: false,
  time: 0,
  toastT: 0
};

/* ---------------------------------------------------------------------
   캔버스
   --------------------------------------------------------------------- */
var cv = $('#cv'), ctx = cv.getContext('2d'), wrap = $('#stage-wrap'), board = $('#board');
var W = 320, H = 480, sc = 2, ox = 160, oy = 240;

function resize() {
  if (!cv || !wrap || !board) return;
  var r = wrap.getBoundingClientRect();
  var dpr = Math.min(2.5, window.devicePixelRatio || 1);
  var aspect = T.W / T.H;
  var cw = Math.max(120, r.width);
  var chh = Math.max(120, r.height);
  if (cw > chh * aspect) cw = chh * aspect; else chh = cw / aspect;
  W = cw;
  H = chh;
  board.style.width = Math.round(cw) + 'px';
  board.style.height = Math.round(chh) + 'px';
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  cv.style.width = W + 'px';
  cv.style.height = H + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  sc = Math.min((W - 4) / (T.W + 2), (H - 4) / (T.H + 2));
  ox = W / 2;
  oy = H / 2;
}

function sx(x) { return ox + x * sc; }
function sy(y) { return oy - y * sc; }
function fromScreen(px, py) { return [(px - ox) / sc, (oy - py) / sc]; }

/* ---------------------------------------------------------------------
   사운드 (Web Audio 신스)
   --------------------------------------------------------------------- */
var AC = null, master = null;

function audio() {
  if (AC) return AC;
  var Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  try {
    AC = new Ctor();
    master = AC.createGain();
    master.gain.value = 0.5;
    master.connect(AC.destination);
  } catch (e) { AC = null; }
  return AC;
}

function tone(freq, dur, type, gain, slideTo, delay) {
  if (!save.sound) return;
  var ac = audio();
  if (!ac) return;
  if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
  var t0 = ac.currentTime + (delay || 0);
  var o = ac.createOscillator();
  var g = ac.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain || 0.12), t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + dur + 0.03);
}

function noiseBurst(dur, gain, filterHz, delay) {
  if (!save.sound) return;
  var ac = audio();
  if (!ac) return;
  if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
  var n = Math.floor(ac.sampleRate * dur);
  var buf = ac.createBuffer(1, n, ac.sampleRate);
  var d = buf.getChannelData(0);
  for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  var src = ac.createBufferSource();
  src.buffer = buf;
  var f = ac.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = filterHz || 1200;
  f.Q.value = 0.9;
  var g = ac.createGain();
  g.gain.value = gain || 0.1;
  src.connect(f); f.connect(g); g.connect(master);
  src.start(ac.currentTime + (delay || 0));
}

var sfx = {
  toggle: function (pol) {
    tone(pol < 0 ? 660 : 440, 0.10, 'triangle', 0.10, pol < 0 ? 880 : 330);
    noiseBurst(0.05, 0.05, pol < 0 ? 2600 : 1600);
  },
  locked: function () { tone(150, 0.09, 'square', 0.05, 110); },
  fire: function () {
    tone(220, 0.22, 'sawtooth', 0.07, 620);
    noiseBurst(0.18, 0.06, 900);
  },
  bounce: function () { tone(180, 0.07, 'square', 0.06, 90); noiseBurst(0.06, 0.07, 700); },
  snap: function (combo) {
    var base = 520 + Math.min(6, combo) * 40;
    tone(base, 0.08, 'square', 0.13, base * 1.02);
    tone(base * 1.5, 0.16, 'triangle', 0.11, base * 1.52, 0.02);
    tone(base * 2.0, 0.28, 'sine', 0.10, base * 2.02, 0.05);
    noiseBurst(0.09, 0.10, 3200);
  },
  clear: function () {
    [523, 659, 784, 1046].forEach(function (f, i) {
      tone(f, 0.24, 'triangle', 0.09, f, i * 0.07);
    });
  },
  miss: function () { tone(300, 0.22, 'sine', 0.09, 130); tone(150, 0.3, 'triangle', 0.05, 80, 0.05); },
  over: function () {
    [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.3, 'triangle', 0.08, f, i * 0.11); });
  },
  ui: function () { tone(720, 0.06, 'sine', 0.06, 900); }
};

/* ---------------------------------------------------------------------
   화면 전환
   --------------------------------------------------------------------- */
function show(screen) {
  S.screen = screen;
  ['home', 'stages', 'game'].forEach(function (k) {
    var node = $('#screen-' + k);
    if (node) node.classList.toggle('is-active', k === screen);
  });
  if (screen === 'game') { resize(); }
}

function overlay(html, cls) {
  var o = $('#overlay'), p = $('#panel');
  p.className = 'panel' + (cls ? ' ' + cls : '');
  p.innerHTML = html;
  o.hidden = false;
}

function closeOverlay() { $('#overlay').hidden = true; }

/* ---------------------------------------------------------------------
   홈 / 스테이지 선택
   --------------------------------------------------------------------- */
function refreshHome() {
  $('#stage-progress').textContent = String(clearedCount());
  $('#home-best').textContent = String(save.best);
  $('#home-combo').textContent = String(save.combo);
  $('#home-level').textContent = String(save.level);
}

function refreshStages() {
  var grid = $('#stage-grid');
  var unlocked = maxUnlocked();
  var html = '';
  for (var i = 1; i <= 40; i++) {
    var st = save.stars[i] | 0;
    var locked = i > unlocked;
    var cls = 'stage-cell' + (locked ? ' locked' : '') + (st > 0 ? ' done' : '') +
      (!locked && st === 0 && i === unlocked ? ' next' : '');
    var stars = '';
    for (var k = 1; k <= 3; k++) stars += '<b class="' + (k <= st ? 'on' : '') + '">★</b>';
    html += '<button class="' + cls + '" data-stage="' + i + '" type="button">' +
      '<span>' + i + '</span><span class="stage-stars">' + stars + '</span></button>';
  }
  grid.innerHTML = html;
  $('#stage-cleared').textContent = String(clearedCount());
}

/* ---------------------------------------------------------------------
   게임 시작
   --------------------------------------------------------------------- */
function setHearts() {
  var box = $('#hud-hearts');
  var html = '';
  for (var i = 0; i < 3; i++) html += '<span class="heart' + (i < S.hearts ? '' : ' dead') + '"></span>';
  box.innerHTML = html;
}

function startStage(no) {
  var row = C.stageRow(no);
  if (!row) return;
  S.mode = 'stage';
  S.stageNo = no;
  S.stage = C.buildStage(no);
  S.pol = S.stage.init.slice(0);
  S.toggles = 0;
  S.combo = 0;
  S.score = 0;
  S.phase = 'aim';
  S.flight = null;
  S.snapFx = null;
  S.missFx = null;
  S.ripples = [];
  S.parts = [];
  S.paused = false;
  S.preview = null;

  $('#hud-mode').textContent = '스테이지 ' + no + ' · ' + S.stage.name;
  $('#hud-score-unit').textContent = '회';
  $('#hud-hearts').hidden = true;
  $('#hud-par').hidden = false;
  $('#hud-score').textContent = '0';
  $('#par-n').textContent = String(S.stage.par);
  show('game');
  refreshPreview();
  refreshDock();
  showTip(S.stage.tip || '핀을 탭하면 N↔S가 바뀝니다', 2600);
  closeOverlay();
}

function startEndless(fresh) {
  if (fresh) {
    S.hearts = 3;
    S.score = 0;
    S.combo = 0;
    S.level = 1;
    S.attempt = 0;
    S.seedBase = (Math.random() * 1e6) | 0;
  }
  S.mode = 'endless';
  S.stage = C.genEndless(S.level, (S.seedBase + S.attempt * 7717) | 0);
  S.pol = S.stage.init.slice(0);
  S.toggles = 0;
  S.phase = 'aim';
  S.flight = null;
  S.snapFx = null;
  S.missFx = null;
  S.ripples = [];
  S.parts = [];
  S.paused = false;
  S.preview = null;

  $('#hud-mode').textContent = '무한 · ' + S.level + '단계 · ' + S.stage.name;
  $('#hud-score-unit').textContent = '점';
  $('#hud-hearts').hidden = false;
  $('#hud-par').hidden = true;
  $('#hud-score').textContent = String(S.score);
  setHearts();
  show('game');
  refreshPreview();
  refreshDock();
  showTip('핀을 뒤집어 코어를 목표에 붙이세요', 2200);
  closeOverlay();
}

function refreshDock() {
  var total = C.flippable(S.stage).length;
  $('#dock-toggles').innerHTML = '조작 <b>' + S.toggles + '</b>회' +
    (S.mode === 'stage' ? ' · 최소 <b>' + S.stage.par + '</b>회' : ' · 핀 ' + total + '개');
  $('#hud-score').textContent = S.mode === 'stage' ? String(S.toggles) : String(S.score);
  var fire = $('#btn-fire');
  fire.disabled = S.phase !== 'aim';
  if (S.phase === 'aim') {
    $('#dock-hint').textContent = '핀을 탭해 극성을 바꾼 뒤 발사';
  } else if (S.phase === 'flight') {
    $('#dock-hint').textContent = '코어가 자력선을 따라 이동 중…';
  } else if (S.phase === 'snap') {
    $('#dock-hint').textContent = '착! 스냅';
  } else if (S.phase === 'fail') {
    $('#dock-hint').textContent = '빗나갔습니다';
  }
}

function showTip(text, ms) {
  var t = $('#tip');
  t.textContent = text;
  t.classList.add('show');
  S.toastT = (ms || 2200) / 1000;
}

/* ---------------------------------------------------------------------
   미리보기 / 조작
   --------------------------------------------------------------------- */
function refreshPreview() {
  if (!S.stage) return;
  S.preview = C.predict(S.stage, S.pol, S.time);
}

function togglePin(i) {
  if (S.phase !== 'aim' || S.paused) return;
  var pin = S.stage.pins[i];
  if (!pin) return;
  if (pin.lock) {
    sfx.locked();
    S.shake = Math.min(6, S.shake + 2);
    addRipple(pin.x, pin.y, pin.p, true);
    return;
  }
  S.pol[i] = -S.pol[i];
  S.toggles++;
  sfx.toggle(S.pol[i]);
  addRipple(pin.x, pin.y, S.pol[i], false);
  refreshPreview();
  refreshDock();
  if (navigator.vibrate) { try { navigator.vibrate(8); } catch (e) {} }
}

function addRipple(x, y, pol, locked) {
  S.ripples.push({x: x, y: y, t: 0, pol: pol, locked: !!locked});
  if (S.ripples.length > 14) S.ripples.shift();
}

function fire() {
  if (S.phase !== 'aim' || S.paused || !S.stage) return;
  S.phase = 'flight';
  S.flight = C.simulate(S.stage, S.pol, S.time, {sample: 1});
  S.flight.elapsed = 0;
  S.flight.shot = 0;
  S.ripples = [];
  sfx.fire();
  S.shake = 3;
  refreshDock();
  if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) {} }
}

function trackIndex(times, t) {
  var lo = 0, hi = times.length - 1;
  while (lo < hi) {
    var mid = (lo + hi) >> 1;
    if (times[mid] < t) lo = mid + 1; else hi = mid;
  }
  return lo;
}

function flightPos(f) {
  var t = f.elapsed;
  var i = trackIndex(f.times, t);
  if (i <= 0) return f.path[0].slice(0);
  var a = f.path[i - 1], b = f.path[i];
  var t0 = f.times[i - 1], t1 = f.times[i];
  var k = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 1;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

/* ---------------------------------------------------------------------
   결과 처리
   --------------------------------------------------------------------- */
function spawnParts(x, y, n, color, power) {
  for (var i = 0; i < n; i++) {
    var a = Math.random() * TAU;
    var v = (0.4 + Math.random()) * (power || 26);
    S.parts.push({x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
                  t: 0, life: 0.4 + Math.random() * 0.5, c: color,
                  r: 0.5 + Math.random() * 1.4});
  }
  if (S.parts.length > 220) S.parts.splice(0, S.parts.length - 220);
}

function resolveFlight() {
  var f = S.flight;
  if (!f) return;
  if (f.event === 'hit') {
    S.phase = 'snap';
    var tp = f.path[f.path.length - 1];
    S.snapFx = {x: S.stage.target.x, y: S.stage.target.y, t: 0};
    S.shake = 9;
    spawnParts(S.stage.target.x, S.stage.target.y, 22, '#8fe8ff', 34);
    spawnParts(S.stage.target.x, S.stage.target.y, 12, '#ffd166', 24);
    sfx.snap(S.combo);
    var fl = $('#flash');
    fl.classList.remove('hit'); void fl.offsetWidth; fl.classList.add('hit');
    refreshDock();
    setTimeout(onClear, 620);
  } else if (f.event === 'capture') {
    S.phase = 'fail';
    var lp = f.path[f.path.length - 1] || [0, 0];
    S.missFx = {x: lp[0], y: lp[1], t: 0, kind: 'capture'};
    S.shake = 5;
    sfx.miss();
    spawnParts(lp[0], lp[1], 10, '#ff6b81', 14);
    var f2 = $('#flash');
    f2.classList.remove('miss'); void f2.offsetWidth; f2.classList.add('miss');
    refreshDock();
    setTimeout(function () { onMiss('capture'); }, 700);
  } else {
    S.phase = 'fail';
    sfx.miss();
    S.shake = 3;
    refreshDock();
    setTimeout(function () { onMiss('escape'); }, 420);
  }
}

function onClear() {
  if (S.mode === 'stage') {
    var no = S.stageNo;
    var stars = C.starsFor(S.stage.par, S.toggles);
    var prev = save.stars[no] | 0;
    if (stars > prev) save.stars[no] = stars;
    persist();
    sfx.clear();
    if (navigator.vibrate) { try { navigator.vibrate([12, 40, 18]); } catch (e) {} }
    var st = '';
    for (var k = 1; k <= 3; k++) st += '<b class="' + (k <= stars ? 'on' : '') + '">★</b>';
    var next = no < 40 ? no + 1 : 0;
    overlay(
      '<div class="panel-kicker">STAGE ' + no + '</div>' +
      '<h3 class="panel-title ok">착! 스냅</h3>' +
      '<div class="panel-stars">' + st + '</div>' +
      '<div class="panel-stats">' +
        '<span>조작<b>' + S.toggles + '회</b></span>' +
        '<span>최소<b>' + S.stage.par + '회</b></span>' +
        '<span>비행<b>' + (S.flight ? S.flight.t.toFixed(1) : '0') + '초</b></span>' +
      '</div>' +
      '<p class="panel-text">' + (stars === 3 ? '완벽해요. 최소 조작으로 스냅했습니다.' :
        (stars === 2 ? '좋아요. 조작을 줄이면 별 3개입니다.' : '스냅 성공! 최소 조작에 도전해 보세요.')) + '</p>' +
      '<div class="panel-actions">' +
        (next ? '<button class="pbtn primary" data-act="next" type="button">다음 스테이지</button>' : '') +
        '<button class="pbtn" data-act="retry" type="button">다시 하기</button>' +
        '<button class="pbtn ghost" data-act="stages" type="button">스테이지 목록</button>' +
      '</div>', 'clear');
    refreshHome();
  } else {
    S.score += 100 + S.combo * 40;
    S.combo++;
    if (S.score > save.best) save.best = S.score;
    if (S.combo > save.combo) save.combo = S.combo;
    if (S.level > save.level) save.level = S.level;
    persist();
    var cb = $('#combo');
    $('#combo-n').textContent = 'x' + S.combo;
    cb.hidden = false;
    cb.style.animation = 'none';
    void cb.offsetWidth;
    cb.style.animation = '';
    S.level++;
    S.attempt = 0;
    setTimeout(function () { cb.hidden = true; startEndless(false); }, 560);
  }
}

function onMiss(kind) {
  if (S.mode === 'stage') {
    overlay(
      '<div class="panel-kicker">STAGE ' + S.stageNo + '</div>' +
      '<h3 class="panel-title bad">빗나감</h3>' +
      '<p class="panel-text">' + (kind === 'capture'
        ? 'S극 핀에 <b>달라붙었어요</b>. 극성을 바꿔 다른 길로 보내 보세요.'
        : '코어가 보드를 벗어났어요. <b>자력 경로</b>를 다시 확인해 보세요.') + '</p>' +
      '<div class="panel-actions">' +
        '<button class="pbtn primary" data-act="retry" type="button">다시 시도</button>' +
        '<button class="pbtn" data-act="stages" type="button">스테이지 목록</button>' +
      '</div>', 'fail');
  } else {
    S.hearts--;
    S.combo = 0;
    setHearts();
    if (S.hearts <= 0) {
      if (S.score > save.best) save.best = S.score;
      persist();
      sfx.over();
      overlay(
        '<div class="panel-kicker">ENDLESS</div>' +
        '<h3 class="panel-title bad">게임 오버</h3>' +
        '<div class="panel-stats">' +
          '<span>점수<b>' + S.score + '</b></span>' +
          '<span>최고<b>' + save.best + '</b></span>' +
          '<span>도달<b>' + S.level + '단계</b></span>' +
        '</div>' +
        '<p class="panel-text">하트를 모두 잃었습니다. 콤보를 이어 가면 점수가 크게 오릅니다.</p>' +
        '<div class="panel-actions">' +
          '<button class="pbtn primary" data-act="endless" type="button">다시 도전</button>' +
          '<button class="pbtn ghost" data-act="home" type="button">홈으로</button>' +
        '</div>', 'over');
      refreshHome();
    } else {
      S.attempt++;
      setTimeout(function () { startEndless(false); }, 420);
    }
  }
}

/* ---------------------------------------------------------------------
   업데이트
   --------------------------------------------------------------------- */
function update(dt) {
  S.time += dt;
  if (S.toastT > 0) {
    S.toastT -= dt;
    if (S.toastT <= 0) $('#tip').classList.remove('show');
  }
  if (S.phase === 'flight' && S.flight) {
    S.flight.elapsed += dt;
    var f = S.flight;
    var idx = trackIndex(f.times, f.elapsed);
    if (f.elapsed >= f.times[f.times.length - 1]) {
      f.elapsed = f.times[f.times.length - 1];
      resolveFlight();
    }
  }
  if (S.phase === 'aim') {
    var moving = false;
    for (var i = 0; i < S.stage.pins.length; i++) if (S.stage.pins[i].mv) moving = true;
    if (moving) {
      S.aimTick += dt;
      if (S.aimTick > 0.05) { S.aimTick = 0; refreshPreview(); }
    }
  }
  for (var r = 0; r < S.ripples.length; r++) S.ripples[r].t += dt;
  S.ripples = S.ripples.filter(function (o) { return o.t < 0.6; });
  for (var p = 0; p < S.parts.length; p++) {
    var pt = S.parts[p];
    pt.t += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    pt.vx *= (1 - 2.2 * dt); pt.vy *= (1 - 2.2 * dt);
  }
  S.parts = S.parts.filter(function (o) { return o.t < o.life; });
  if (S.snapFx) S.snapFx.t += dt;
  if (S.missFx) S.missFx.t += dt;
  if (S.shake > 0) S.shake = Math.max(0, S.shake - 26 * dt);
}

/* ---------------------------------------------------------------------
   렌더
   --------------------------------------------------------------------- */
function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function boardRect() {
  return {x: sx(-T.W / 2), y: sy(T.H / 2), w: T.W * sc, h: T.H * sc};
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  if (!S.stage) return;
  var sh = S.shake;
  ctx.save();
  if (sh > 0.2) {
    ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
  }
  var b = boardRect();
  ctx.save();
  roundRect(ctx, b.x, b.y, b.w, b.h, 18 * (sc / 2.2));
  ctx.clip();

  drawBoardBg(b);
  drawField();
  drawWalls();
  drawCoils();
  drawPad();
  drawTarget();
  drawPreview();
  drawFlightTrail();
  drawPins();
  drawCore();
  drawFx();
  ctx.restore();
  drawFrame(b);
  ctx.restore();
}

function drawBoardBg(b) {
  var g = ctx.createRadialGradient(ox, sy(10), 10, ox, sy(10), Math.max(b.w, b.h) * 0.75);
  g.addColorStop(0, 'rgba(30,48,88,.55)');
  g.addColorStop(0.6, 'rgba(11,17,36,.72)');
  g.addColorStop(1, 'rgba(5,7,16,.9)');
  ctx.fillStyle = g;
  ctx.fillRect(b.x, b.y, b.w, b.h);

  // 도트 그리드
  ctx.fillStyle = 'rgba(140,180,255,.10)';
  for (var x = -40; x <= 40; x += 10) {
    for (var y = -70; y <= 70; y += 10) {
      ctx.beginPath();
      ctx.arc(sx(x), sy(y), 0.9, 0, TAU);
      ctx.fill();
    }
  }
}

function drawFrame(b) {
  ctx.strokeStyle = 'rgba(150,190,255,.16)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, b.x, b.y, b.w, b.h, 18 * (sc / 2.2));
  ctx.stroke();
  // 코너 마커
  ctx.strokeStyle = 'rgba(120,220,255,.45)';
  ctx.lineWidth = 2;
  var L = 12, pad = 6;
  [[b.x + pad, b.y + pad, 1, 1], [b.x + b.w - pad, b.y + pad, -1, 1],
   [b.x + pad, b.y + b.h - pad, 1, -1], [b.x + b.w - pad, b.y + b.h - pad, -1, -1]]
    .forEach(function (c) {
      ctx.beginPath();
      ctx.moveTo(c[0] + c[2] * L, c[1]);
      ctx.lineTo(c[0], c[1]);
      ctx.lineTo(c[0], c[1] + c[3] * L);
      ctx.stroke();
    });
}

function drawField() {
  var t = S.time;
  for (var i = 0; i < S.stage.pins.length; i++) {
    var pin = S.stage.pins[i];
    var pp = C.pinPos(pin, t);
    var pol = S.pol[i];
    var col = pol < 0 ? '69,214,255' : '255,107,129';
    var px = sx(pp[0]), py = sy(pp[1]);
    var R = T.R * sc;

    var g = ctx.createRadialGradient(px, py, R * 0.1, px, py, R);
    g.addColorStop(0, 'rgba(' + col + ',.14)');
    g.addColorStop(0.55, 'rgba(' + col + ',.05)');
    g.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(px, py, R, 0, TAU); ctx.fill();

    ctx.save();
    ctx.translate(px, py);
    ctx.strokeStyle = 'rgba(' + col + ',.20)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 7]);
    [0.48, 0.74, 1.0].forEach(function (k) {
      ctx.beginPath(); ctx.arc(0, 0, R * k, 0, TAU); ctx.stroke();
    });
    ctx.setLineDash([]);
    // 자력선 스포크 (S극은 안쪽으로, N극은 바깥으로 흐르는 느낌)
    var spokes = 10;
    var flow = (t * (pol < 0 ? -1 : 1) * 0.5) % 1;
    for (var k = 0; k < spokes; k++) {
      var a = (k / spokes) * TAU + t * 0.05;
      var r0 = R * (0.30 + 0.16 * ((flow + k * 0.1) % 1));
      var r1 = R * (0.62 + 0.20 * ((flow + k * 0.1) % 1));
      ctx.strokeStyle = 'rgba(' + col + ',.16)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawWalls() {
  var walls = S.stage.walls || [];
  for (var i = 0; i < walls.length; i++) {
    var w = walls[i];
    var th = (w.length > 4 ? w[4] : 3) * sc;
    var ax = sx(w[0]), ay = sy(w[1]), bx = sx(w[2]), by = sy(w[3]);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(120,160,235,.28)';
    ctx.lineWidth = th + 6;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    var g = ctx.createLinearGradient(ax, ay, bx, by);
    g.addColorStop(0, '#5d6f96');
    g.addColorStop(0.5, '#9fb2d6');
    g.addColorStop(1, '#5d6f96');
    ctx.strokeStyle = g;
    ctx.lineWidth = th;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.lineWidth = Math.max(1, th * 0.22);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
}

function drawCoils() {
  var coils = S.stage.coils || [];
  var t = S.time;
  for (var i = 0; i < coils.length; i++) {
    var c = coils[i];
    var px = sx(c.x), py = sy(c.y);
    var R = T.COIL_R * sc;
    var g = ctx.createRadialGradient(px, py, R * 0.1, px, py, R);
    g.addColorStop(0, 'rgba(169,155,255,.16)');
    g.addColorStop(1, 'rgba(169,155,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(px, py, R, 0, TAU); ctx.fill();

    var pr = 4.4 * sc;
    ctx.strokeStyle = 'rgba(169,155,255,.85)';
    ctx.lineWidth = Math.max(1.6, pr * 0.34);
    ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.stroke();
    for (var k = 0; k < 3; k++) {
      var a = t * 1.2 + k * TAU / 3;
      ctx.fillStyle = 'rgba(220,214,255,.9)';
      ctx.beginPath();
      ctx.arc(px + Math.cos(a) * pr, py + Math.sin(a) * pr, Math.max(1.2, pr * 0.22), 0, TAU);
      ctx.fill();
    }
  }
}

function drawPad() {
  var px = sx(T.PAD[0]), py = sy(T.PAD[1]);
  var w = 11 * sc, h = 3.2 * sc;
  ctx.fillStyle = 'rgba(140,170,220,.20)';
  roundRect(ctx, px - w / 2, py - h / 2, w, h, h / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(180,220,255,.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(px - w / 2 + 3, py);
  ctx.lineTo(px + w / 2 - 3, py);
  ctx.stroke();
}

function drawTarget() {
  var tg = S.stage.target;
  var px = sx(tg.x), py = sy(tg.y);
  var hit = S.preview && S.preview.event === 'hit';
  var r = tg.r * sc;
  var t = S.time;
  var col = hit ? '95,224,189' : '176,204,255';
  var a = hit ? 0.95 : 0.55;

  var g = ctx.createRadialGradient(px, py, r * 0.2, px, py, r * 2.4);
  g.addColorStop(0, 'rgba(' + col + ',.28)');
  g.addColorStop(1, 'rgba(' + col + ',0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(px, py, r * 2.4, 0, TAU); ctx.fill();

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(t * 0.45);
  ctx.strokeStyle = 'rgba(' + col + ',' + (a * 0.5) + ')';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath(); ctx.arc(0, 0, r * 1.75, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  ctx.strokeStyle = 'rgba(' + col + ',' + a + ')';
  ctx.lineWidth = hit ? 2.4 : 1.8;
  ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(' + col + ',' + (a * 0.45) + ')';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(px, py, r * 0.62, 0, TAU); ctx.stroke();

  // 네 귀퉁이 눈금
  for (var k = 0; k < 4; k++) {
    var ang = k * Math.PI / 2 + Math.PI / 4;
    ctx.strokeStyle = 'rgba(' + col + ',' + (a * 0.8) + ')';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px + Math.cos(ang) * r * 1.05, py + Math.sin(ang) * r * 1.05);
    ctx.lineTo(px + Math.cos(ang) * r * 1.28, py + Math.sin(ang) * r * 1.28);
    ctx.stroke();
  }

  var pulse = hit ? 0.55 + 0.45 * Math.sin(t * 6) : 0;
  if (hit) {
    ctx.fillStyle = 'rgba(95,224,189,' + (0.10 + pulse * 0.14) + ')';
    ctx.beginPath(); ctx.arc(px, py, r * 0.55, 0, TAU); ctx.fill();
    ctx.font = '800 ' + Math.max(9, Math.round(sc * 3.4)) + 'px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(140,255,220,' + (0.55 + pulse * 0.4) + ')';
    ctx.fillText('SNAP', px, py - r * 2.1);
  }
}

function drawPreview() {
  var p = S.preview;
  if (!p || !p.path || p.path.length < 2) return;
  if (S.phase !== 'aim') return;
  var n = p.path.length;
  var hit = p.event === 'hit';
  var cap = p.event === 'capture';
  var col = hit ? 'rgba(95,224,189,' : (cap ? 'rgba(255,107,129,' : 'rgba(130,190,255,');

  ctx.save();
  ctx.lineCap = 'round';
  // 부드러운 바깥 광
  ctx.strokeStyle = col + '0.10)';
  ctx.lineWidth = Math.max(3, sc * 1.4);
  ctx.beginPath();
  for (var i = 0; i < n; i++) {
    var X = sx(p.path[i][0]), Y = sy(p.path[i][1]);
    if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
  }
  ctx.stroke();

  // 점선 본체 (멀수록 흐리게)
  ctx.setLineDash([Math.max(3, sc * 1.1), Math.max(4, sc * 1.4)]);
  var seg = Math.max(6, Math.floor(n / 10));
  for (var s0 = 0; s0 < n - 1; s0 += seg) {
    var e0 = Math.min(n - 1, s0 + seg);
    var k = s0 / Math.max(1, n - 1);
    var alpha = (hit ? 0.75 : 0.6) * (1 - 0.55 * k);
    ctx.strokeStyle = col + alpha.toFixed(3) + ')';
    ctx.lineWidth = Math.max(1.6, sc * 0.62);
    ctx.beginPath();
    for (var j = s0; j <= e0; j++) {
      var X2 = sx(p.path[j][0]), Y2 = sy(p.path[j][1]);
      if (j === s0) ctx.moveTo(X2, Y2); else ctx.lineTo(X2, Y2);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

function drawFlightTrail() {
  if (S.phase !== 'flight' && S.phase !== 'snap' && S.phase !== 'fail') return;
  var f = S.flight;
  if (!f) return;
  var idx = trackIndex(f.times, f.elapsed);
  if (idx < 2) return;
  var hit = f.event === 'hit';
  ctx.save();
  ctx.lineCap = 'round';
  for (var pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass === 0 ? (hit ? 'rgba(140,255,220,.20)' : 'rgba(140,200,255,.18)')
                                 : (hit ? 'rgba(215,255,245,.9)' : 'rgba(200,232,255,.85)');
    ctx.lineWidth = pass === 0 ? Math.max(6, sc * 2.6) : Math.max(1.8, sc * 0.8);
    ctx.beginPath();
    for (var i = 0; i < idx; i++) {
      var X = sx(f.path[i][0]), Y = sy(f.path[i][1]);
      if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
    }
    var pos = flightPos(f);
    ctx.lineTo(sx(pos[0]), sy(pos[1]));
    ctx.stroke();
  }
  ctx.restore();
}

function drawPins() {
  var t = S.time;
  for (var i = 0; i < S.stage.pins.length; i++) {
    var pin = S.stage.pins[i];
    var pp = C.pinPos(pin, t);
    var px = sx(pp[0]), py = sy(pp[1]);
    var pol = S.pol[i];
    var col = pol < 0 ? '69,214,255' : '255,107,129';
    var colHex = pol < 0 ? '#45d6ff' : '#ff6b81';
    var rad = 3.7 * sc;

    var g = ctx.createRadialGradient(px, py, rad * 0.15, px, py, rad * 2.6);
    g.addColorStop(0, 'rgba(' + col + ',.42)');
    g.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(px, py, rad * 2.6, 0, TAU); ctx.fill();

    var body = ctx.createRadialGradient(px - rad * 0.35, py - rad * 0.4, rad * 0.2, px, py, rad);
    body.addColorStop(0, pol < 0 ? '#d6f8ff' : '#ffd8de');
    body.addColorStop(0.5, colHex);
    body.addColorStop(1, pol < 0 ? '#1387ad' : '#b33049');
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(px, py, rad, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.55)';
    ctx.lineWidth = Math.max(1, rad * 0.10);
    ctx.beginPath(); ctx.arc(px, py, rad, 0, TAU); ctx.stroke();

    ctx.fillStyle = 'rgba(8,16,28,.88)';
    ctx.font = '900 ' + Math.max(7, Math.round(rad * 1.15)) + 'px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pol < 0 ? 'S' : 'N', px, py + 0.5);

    if (pin.lock) {
      ctx.strokeStyle = 'rgba(255,255,255,.42)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.arc(px, py, rad * 1.6, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      // 자물쇠
      var lw = rad * 0.62, lh = rad * 0.5;
      ctx.fillStyle = 'rgba(230,240,255,.8)';
      ctx.fillRect(px + rad * 0.72, py + rad * 0.62, lw, lh);
      ctx.strokeStyle = 'rgba(230,240,255,.8)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(px + rad * 0.72 + lw / 2, py + rad * 0.62, lw * 0.34, Math.PI, 0);
      ctx.stroke();
    }

    if (pin.mv) {
      ctx.strokeStyle = 'rgba(255,255,255,.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px - pin.mv.amp * sc, py);
      ctx.lineTo(px + pin.mv.amp * sc, py);
      ctx.stroke();
    }
  }

  // 탭 리플
  for (var r = 0; r < S.ripples.length; r++) {
    var rp = S.ripples[r];
    var k = rp.t / 0.6;
    var rr = (3.7 + k * 12) * sc;
    var colr = rp.locked ? '210,220,240' : (rp.pol < 0 ? '69,214,255' : '255,107,129');
    ctx.strokeStyle = 'rgba(' + colr + ',' + (0.55 * (1 - k)).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1, sc * (0.5 * (1 - k)));
    ctx.beginPath();
    ctx.arc(sx(rp.x), sy(rp.y), rr, 0, TAU);
    ctx.stroke();
  }
}

function coreRadius() { return 2.4 * sc; }

function drawCore() {
  var x, y, alive = true;
  if (S.phase === 'flight' && S.flight) {
    var pos = flightPos(S.flight);
    x = pos[0]; y = pos[1];
  } else if (S.phase === 'snap' && S.snapFx) {
    var k = Math.min(1, S.snapFx.t / 0.28);
    var from = S.flight ? S.flight.path[S.flight.path.length - 1] : [S.snapFx.x, S.snapFx.y];
    x = from[0] + (S.snapFx.x - from[0]) * k;
    y = from[1] + (S.snapFx.y - from[1]) * k;
  } else if (S.phase === 'fail' && S.missFx) {
    var lp = (S.flight && S.flight.path[S.flight.path.length - 1]) || [S.missFx.x, S.missFx.y];
    x = lp[0]; y = lp[1];
    if (S.missFx.kind !== 'capture') { x = lp[0] * 1.0; y = lp[1] * 1.0; alive = false; }
  } else {
    x = T.PAD[0]; y = T.PAD[1];
  }
  if (!alive) {
    // 보드 밖으로 나간 코어는 그리지 않는다
    if (Math.abs(x) > T.W / 2 || Math.abs(y) > T.H / 2) return;
  }
  var px = sx(x), py = sy(y);
  var rad = coreRadius();
  if (S.phase === 'snap' && S.snapFx) {
    rad *= Math.max(0.15, 1 - Math.min(1, S.snapFx.t / 0.3) * 0.85);
  }

  var g = ctx.createRadialGradient(px, py, rad * 0.6, px, py, rad * 3.2);
  g.addColorStop(0, 'rgba(255,209,102,.35)');
  g.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(px, py, rad * 3.2, 0, TAU); ctx.fill();

  var body = ctx.createRadialGradient(px - rad * 0.4, py - rad * 0.45, rad * 0.2, px, py, rad);
  body.addColorStop(0, '#fffdf5');
  body.addColorStop(0.45, '#ffe6a8');
  body.addColorStop(0.8, '#f0b73f');
  body.addColorStop(1, '#a97414');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(px, py, rad, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.6)';
  ctx.lineWidth = Math.max(1, rad * 0.14);
  ctx.beginPath(); ctx.arc(px, py, rad, 0, TAU); ctx.stroke();

  if (rad > 7) {
    ctx.fillStyle = 'rgba(80,52,8,.85)';
    ctx.font = '900 ' + Math.round(rad * 0.95) + 'px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', px, py + 0.5);
  }
}

function drawFx() {
  // 파티클
  for (var i = 0; i < S.parts.length; i++) {
    var p = S.parts[i];
    var k = 1 - p.t / p.life;
    ctx.fillStyle = p.c;
    ctx.globalAlpha = Math.max(0, k) * 0.9;
    ctx.beginPath();
    ctx.arc(sx(p.x), sy(p.y), Math.max(0.6, p.r * sc * 0.45 * k), 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 스냅 링
  if (S.snapFx) {
    var k2 = Math.min(1, S.snapFx.t / 0.62);
    for (var r = 0; r < 3; r++) {
      var kk = Math.max(0, k2 - r * 0.12);
      if (kk <= 0) continue;
      var rr = (S.stage.target.r + kk * 22) * sc;
      ctx.strokeStyle = 'rgba(150,255,225,' + (0.55 * (1 - kk)).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1, sc * (1.6 * (1 - kk)));
      ctx.beginPath();
      ctx.arc(sx(S.snapFx.x), sy(S.snapFx.y), rr, 0, TAU);
      ctx.stroke();
    }
    if (k2 < 0.7) {
      var fade = 1 - k2 / 0.7;
      ctx.fillStyle = 'rgba(190,255,235,' + fade.toFixed(3) + ')';
      ctx.font = '900 ' + Math.round(Math.max(14, sc * 6) * (0.8 + 0.4 * (1 - fade))) +
        'px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('착!', sx(S.snapFx.x), sy(S.snapFx.y) - (1 - fade) * 10 - sc * 5);
    }
  }

  // 미스 표시
  if (S.missFx) {
    var mk = Math.min(1, S.missFx.t / 0.6);
    ctx.strokeStyle = 'rgba(255,107,129,' + (0.7 * (1 - mk)).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1.4, sc * 0.8);
    var mx = sx(S.missFx.x), my = sy(S.missFx.y);
    var d = sc * 2.4;
    ctx.beginPath();
    ctx.moveTo(mx - d, my - d); ctx.lineTo(mx + d, my + d);
    ctx.moveTo(mx + d, my - d); ctx.lineTo(mx - d, my + d);
    ctx.stroke();
  }
}

/* ---------------------------------------------------------------------
   메인 루프
   --------------------------------------------------------------------- */
var lastT = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  if (!lastT) lastT = ts;
  var dt = Math.min(0.05, (ts - lastT) / 1000);
  lastT = ts;
  if (S.screen !== 'game' || !S.stage) return;
  if (!S.paused) update(dt);
  draw();
}

/* ---------------------------------------------------------------------
   입력
   --------------------------------------------------------------------- */
function canvasTap(ev) {
  if (S.screen !== 'game' || S.paused || S.phase !== 'aim' || !S.stage) return;
  var r = cv.getBoundingClientRect();
  var w = fromScreen(ev.clientX - r.left, ev.clientY - r.top);
  var best = -1, bestD = 1e9;
  for (var i = 0; i < S.stage.pins.length; i++) {
    var pp = C.pinPos(S.stage.pins[i], S.time);
    var d = Math.hypot(pp[0] - w[0], pp[1] - w[1]);
    if (d < 7.5 && d < bestD) { best = i; bestD = d; }
  }
  if (best >= 0) togglePin(best);
}

cv.addEventListener('pointerdown', function (ev) {
  ev.preventDefault();
  audio();
  canvasTap(ev);
});

document.addEventListener('keydown', function (ev) {
  if (S.screen !== 'game') return;
  if (ev.key === ' ' || ev.key === 'Enter') {
    ev.preventDefault();
    if (S.phase === 'aim') fire();
  } else if (ev.key === 'Escape') {
    togglePause();
  } else if (ev.key === 'r' || ev.key === 'R') {
    if (S.mode === 'stage') startStage(S.stageNo); else startEndless(false);
  } else if (/^[1-9]$/.test(ev.key)) {
    togglePin(parseInt(ev.key, 10) - 1);
  }
});

function togglePause() {
  if (S.screen !== 'game' || S.phase === 'snap') return;
  if (S.paused) { resume(); return; }
  if (S.phase !== 'aim' && S.phase !== 'flight') return;
  S.paused = true;
  $('#btn-pause').setAttribute('aria-pressed', 'true');
  overlay(
    '<div class="panel-kicker">PAUSED</div>' +
    '<h3 class="panel-title">잠시 멈춤</h3>' +
    '<p class="panel-text">핀을 탭해 <b>N↔S</b>를 바꾸고, 초록으로 빛나는 경로를 확인하세요.</p>' +
    '<div class="panel-actions">' +
      '<button class="pbtn primary" data-act="resume" type="button">이어하기</button>' +
      '<button class="pbtn" data-act="retry" type="button">다시 하기</button>' +
      '<button class="pbtn ghost" data-act="home" type="button">홈으로</button>' +
    '</div>', 'pause');
}

function resume() {
  S.paused = false;
  $('#btn-pause').setAttribute('aria-pressed', 'false');
  closeOverlay();
}

/* 오버레이 버튼 위임 */
$('#panel').addEventListener('click', function (ev) {
  var b = ev.target.closest('[data-act]');
  if (!b) return;
  var act = b.getAttribute('data-act');
  sfx.ui();
  if (act === 'resume') resume();
  else if (act === 'retry') {
    closeOverlay(); S.paused = false;
    if (S.mode === 'stage') startStage(S.stageNo); else startEndless(false);
  } else if (act === 'next') {
    closeOverlay();
    if (S.stageNo < 40) startStage(S.stageNo + 1);
    else { show('stages'); refreshStages(); }
  } else if (act === 'stages') {
    closeOverlay(); S.paused = false; show('stages'); refreshStages();
  } else if (act === 'home') {
    closeOverlay(); S.paused = false; show('home'); refreshHome(); refreshStages();
  } else if (act === 'endless') {
    closeOverlay(); startEndless(true);
  } else if (act === 'close') {
    closeOverlay();
  } else if (act === 'help') {
    closeOverlay();
  }
});

/* 홈 / 스테이지 버튼 */
$('#btn-stages').addEventListener('click', function () {
  audio(); sfx.ui(); refreshStages(); show('stages');
});
$('#btn-endless').addEventListener('click', function () {
  audio(); sfx.ui(); startEndless(true);
});
$('#btn-back-home').addEventListener('click', function () {
  sfx.ui(); show('home'); refreshHome();
});
$('#stage-grid').addEventListener('click', function (ev) {
  var cell = ev.target.closest('.stage-cell');
  if (!cell) return;
  var no = parseInt(cell.getAttribute('data-stage'), 10);
  if (no > maxUnlocked()) { sfx.locked(); return; }
  audio(); sfx.ui();
  startStage(no);
});
$('#btn-fire').addEventListener('click', function () { audio(); fire(); });
$('#btn-pause').addEventListener('click', function () { sfx.ui(); togglePause(); });
$('#btn-home').addEventListener('click', function () {
  sfx.ui();
  if (S.mode === 'endless') { if (S.score > save.best) save.best = S.score; persist(); }
  show('home'); refreshHome(); refreshStages();
});
$('#btn-help').addEventListener('click', function () {
  sfx.ui();
  overlay(
    '<div class="panel-kicker">HOW TO PLAY</div>' +
    '<h3 class="panel-title ok">자석 스냅</h3>' +
    '<ul class="help-list">' +
      '<li><i>1</i><span><em>핀을 탭</em>하면 극성이 N↔S로 바뀝니다. 코랄 N극은 코어를 밀어내고, 시안 S극은 끌어당깁니다.</span></li>' +
      '<li><i>2</i><span>점선이 <em>예상 경로</em>입니다. 초록으로 빛나면 목표에 정확히 <em>착!</em> 붙습니다.</span></li>' +
      '<li><i>3</i><span><em>발사</em>를 누르면 코어가 자력선을 따라 휘어져 날아갑니다.</span></li>' +
      '<li><i>4</i><span>S극 핀에 너무 가까이 가면 <em>달라붙어</em> 실패합니다. 벽과 코일을 활용하세요.</span></li>' +
    '</ul>' +
    '<div class="panel-actions"><button class="pbtn primary" data-act="close" type="button">알겠어요</button></div>',
    'help');
});

function bindSound(btn) {
  btn.addEventListener('click', function () {
    save.sound = !save.sound;
    persist();
    document.querySelectorAll('[data-sound-icon]').forEach(function (n) {
      n.textContent = save.sound ? '🔊' : '🔇';
    });
    document.querySelectorAll('#btn-sound, #btn-sound-home').forEach(function (n) {
      n.setAttribute('aria-pressed', save.sound ? 'false' : 'true');
    });
    if (save.sound) sfx.ui();
  });
}
bindSound($('#btn-sound'));
bindSound($('#btn-sound-home'));

window.addEventListener('resize', function () { resize(); });
window.addEventListener('orientationchange', function () { setTimeout(resize, 180); });
document.addEventListener('visibilitychange', function () {
  if (document.hidden && S.screen === 'game' && S.phase === 'aim' && !S.paused) togglePause();
});

/* ---------------------------------------------------------------------
   시작
   --------------------------------------------------------------------- */
function init() {
  document.querySelectorAll('[data-sound-icon]').forEach(function (n) {
    n.textContent = save.sound ? '🔊' : '🔇';
  });
  refreshHome();
  refreshStages();
  resize();
  requestAnimationFrame(frame);
}

/* 테스트/검증용 훅 */
window.MAGNET_TEST = {
  state: function () {
    return {
      screen: S.screen, mode: S.mode, stage: S.stageNo, level: S.level,
      phase: S.phase, toggles: S.toggles, hearts: S.hearts, score: S.score,
      combo: S.combo, paused: S.paused,
      pol: S.pol.slice(0),
      pins: S.stage ? S.stage.pins.length : 0,
      target: S.stage ? S.stage.target : null,
      event: S.preview ? S.preview.event : null,
      par: S.stage ? S.stage.par : 0
    };
  },
  startStage: startStage,
  startEndless: startEndless,
  togglePin: togglePin,
  fire: fire,
  home: function () { closeOverlay(); S.paused = false; show('home'); refreshHome(); refreshStages(); },
  layout: function () {
    var d = document.documentElement, b = document.body;
    return {
      docW: Math.max(d.scrollWidth, b.scrollWidth), docH: Math.max(d.scrollHeight, b.scrollHeight),
      winW: window.innerWidth, winH: window.innerHeight,
      cvW: cv ? cv.getBoundingClientRect().width : 0,
      cvH: cv ? cv.getBoundingClientRect().height : 0
    };
  },
  solveHint: function () {
    /* 현재 스테이지의 정답 극성 (검증용) */
    if (!S.stage) return null;
    var idx = C.flippable(S.stage);
    var base = S.stage.init.slice(0);
    for (var mask = 0; mask < (1 << idx.length); mask++) {
      var pol = base.slice(0);
      for (var b = 0; b < idx.length; b++) if (mask >> b & 1) pol[idx[b]] = -pol[idx[b]];
      if (C.simulate(S.stage, pol, 0, {sample: 8}).event === 'hit') return pol;
    }
    return null;
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

})();
