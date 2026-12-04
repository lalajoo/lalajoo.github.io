/* 레일 연결 · RAIL CONNECT — 화면 · 입력 · 사운드 · 저장 */
(function () {
  'use strict';
  window.__railErrors = [];
  window.addEventListener('error', function (e) { window.__railErrors.push(String(e.message)); });
  window.addEventListener('unhandledrejection', function (e) { window.__railErrors.push('rejection: ' + e.reason); });

  var C = window.RailCore;
  var STAGES = window.RAIL_STAGES || [];
  var SAVE_KEY = 'railconnect.v1';
  var $ = function (s) { return document.querySelector(s); };
  var canvas = $('#board');
  var ctx = canvas.getContext('2d');

  /* ---------------- 저장 ---------------- */
  var save = { stars: {}, unlocked: 1, sound: true, best: 0, streakBest: 0 };
  try {
    var raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      var o = JSON.parse(raw);
      if (o && typeof o === 'object') {
        save.stars = o.stars || {};
        save.unlocked = o.unlocked || 1;
        save.sound = o.sound !== false;
        save.best = o.best || 0;
        save.streakBest = o.streakBest || 0;
      }
    }
  } catch (e) { /* localStorage 없이도 동작 */ }
  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { }
  }

  /* ---------------- 사운드 ---------------- */
  var Sound = {
    ac: null,
    ensure: function () {
      if (!this.ac) {
        try { this.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
      }
      if (this.ac && this.ac.state === 'suspended') this.ac.resume();
    },
    ok: function () { return save.sound && this.ac; },
    tone: function (freq, dur, type, vol, delay, glide) {
      if (!save.sound) return;
      this.ensure();
      var ac = this.ac; if (!ac) return;
      var t0 = ac.currentTime + (delay || 0);
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (glide) o.frequency.exponentialRampToValueAtTime(glide, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.12, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    },
    rotate: function () {
      this.tone(520, 0.055, 'triangle', 0.10, 0, 700);
      this.tone(260, 0.05, 'square', 0.035, 0, 210);
    },
    undo: function () { this.tone(420, 0.07, 'triangle', 0.07, 0, 300); },
    deny: function () { this.tone(200, 0.09, 'square', 0.05, 0, 160); },
    whistle: function () {
      if (!save.sound) return;
      this.ensure();
      var ac = this.ac; if (!ac) return;
      var t0 = ac.currentTime;
      var g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.16, t0 + 0.05);
      g.gain.setValueAtTime(0.16, t0 + 0.26);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.52);
      g.connect(ac.destination);
      [698, 932].forEach(function (f) {
        var o = ac.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(f * 0.9, t0);
        o.frequency.linearRampToValueAtTime(f, t0 + 0.09);
        o.frequency.linearRampToValueAtTime(f * 0.84, t0 + 0.48);
        var fg = ac.createBiquadFilter(); fg.type = 'lowpass'; fg.frequency.value = 2600;
        o.connect(fg); fg.connect(g);
        o.start(t0); o.stop(t0 + 0.54);
      });
    },
    chug: function () { this.tone(96, 0.07, 'sine', 0.05, 0, 70); },
    star: function () {
      this.tone(1180, 0.12, 'sine', 0.10, 0);
      this.tone(1760, 0.16, 'sine', 0.08, 0.07);
    },
    clear: function () {
      if (!save.sound) return;
      var self = this;
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach(function (f, i) {
        self.tone(f, 0.28, 'triangle', 0.11, i * 0.1);
      });
      self.tone(392, 0.5, 'sine', 0.06, 0.02);
    }
  };

  /* ---------------- 상태 ---------------- */
  var state = {
    mode: 'stage',              // 'stage' | 'endless'
    stageIndex: 0,
    endlessLevel: 1,
    endlessSeed: 1,
    endlessScore: 0,
    endlessStreak: 0,
    board: null,
    moves: 0,
    undo: [],
    collected: {},              // key -> true
    cleared: false,
    running: false,
    speed: 1,
    runDist: 0,
    runLen: 0,
    pts: [],                    // {x,y,cell,dist}
    autoAt: 0,
    hint: null,
    toolMoves: 0,
    smoke: [],
    bursts: [],
    goalGlow: 0,
    size: 340,
    cell: 60,
    ox: 12, oy: 12,
    lastChug: 0,
    tip: '',
    speedFlash: 0
  };

  /* ---------------- 화면 ---------------- */
  var screens = { home: $('#screen-home'), stages: $('#screen-stages'), game: $('#screen-game') };
  function show(name) {
    Object.keys(screens).forEach(function (k) {
      screens[k].classList.toggle('is-active', k === name);
    });
    if (name === 'game') { resize(); }
    if (name === 'stages') { buildStageGrid(); updateHome(); }
  }

  /* ---------------- HUD ---------------- */
  function updateSoundIcons() {
    document.querySelectorAll('[data-sound-icon]').forEach(function (el) {
      el.textContent = save.sound ? '🔊' : '🔇';
    });
  }
  function updateHud() {
    var b = state.board; if (!b) return;
    var total = Object.keys(b.stars).length + Object.keys(b.bonus).length;
    var got = Object.keys(state.collected).length;
    $('#hud-ticket-num').textContent = got + '/' + total;
    $('#hud-moves').textContent = state.moves + '수';
    if (state.mode === 'endless') {
      $('#hud-title').textContent = '무한 모드 · ' + state.endlessLevel + '단계';
      $('#hud-mode').textContent = '점수 ' + state.endlessScore;
    } else {
      var st = STAGES[state.stageIndex];
      $('#hud-title').textContent = st.id + '탄 · ' + st.name;
      $('#hud-mode').textContent = '스테이지';
    }
    var tripSize = $('#trip-size'), tripGoal = $('#trip-goal'), tripBest = $('#trip-best');
    if (tripSize) {
      tripSize.textContent = b.size + '×' + b.size;
      tripGoal.textContent = '승차권 ' + total + '개';
      tripBest.textContent = state.mode === 'endless'
        ? '최고 ' + save.best
        : '★ 최고 ' + (save.stars[b.stage.id] || 0);
    }
    var go = $('#btn-go');
    var ready = !state.running && !state.cleared && !!C.route(b);
    go.disabled = !ready;
    $('#go-label').textContent = state.running ? (state.speed > 1 ? '2배속!' : '달리는 중') : '출발';
    $('#btn-undo').disabled = !state.undo.length || state.running;
    $('#btn-hint').disabled = state.running || state.cleared;
  }
  function setTip(t) {
    state.tip = t;
    var el = $('#board-tip');
    if (el) { el.textContent = t; el.style.opacity = t ? '.9' : '0'; }
  }

  /* ---------------- 레이아웃 ---------------- */
  function resize() {
    if (!state.board) return;
    var area = document.querySelector('.board-area');
    if (!area) return;
    var w = area.clientWidth - 12;
    var extra = 6;
    var trip = document.querySelector('.trip-card');
    var tip = document.getElementById('board-tip');
    if (trip && trip.offsetHeight) extra += trip.offsetHeight + 7;
    if (trip) trip.style.width = size + 'px';
    if (tip && tip.offsetHeight) extra += tip.offsetHeight + 7;
    var h = area.clientHeight - extra;
    var size = Math.floor(Math.max(200, Math.min(w, h, 470)));
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    canvas.style.width = size + 'px';
    canvas.style.height = size + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.size = size;
    var pad = Math.round(size * 0.042) + 3;
    state.ox = pad; state.oy = pad;
    state.cell = (size - pad * 2) / state.board.size;
  }
  window.addEventListener('resize', function () { resize(); });
  window.addEventListener('orientationchange', function () { setTimeout(resize, 250); });

  /* ---------------- 게임 시작 ---------------- */
  function newStageBoard(stage) {
    state.board = C.buildBoard(stage);
    var b = state.board;
    for (var k in b.tiles) { b.tiles[k].ang = b.tiles[k].rot * 90; }
    state.moves = 0; state.undo = []; state.collected = {};
    state.cleared = false; state.running = false; state.speed = 1;
    state.runDist = 0; state.runLen = 0; state.pts = []; state.autoAt = 0;
    state.hint = null; state.smoke = []; state.bursts = []; state.goalGlow = 0;
    state.finalPos = null; state.previewPts = null;
    state.cell = 60;
    resize();
    updateHud();
    setTip(state.mode === 'stage' && stage.id <= 4 ? '선로 조각을 탭해서 돌려 보세요' : '');
  }

  function startStage(index) {
    state.mode = 'stage';
    state.stageIndex = Math.max(0, Math.min(STAGES.length - 1, index));
    state.cleared = false;
    show('game');
    newStageBoard(STAGES[state.stageIndex]);
  }

  function startEndless(level, seed) {
    state.mode = 'endless';
    state.endlessLevel = level;
    state.endlessSeed = seed;
    var stage = null;
    for (var i = 0; i < 12 && !stage; i++) {
      stage = C.generateEndless(seed, level + i * 0.001);
    }
    if (!stage) { show('home'); return; }
    state.cleared = false;
    show('game');
    newStageBoard(stage);
    if (level === 1) { state.endlessScore = 0; state.endlessStreak = 0; }
    updateHud();
  }

  /* ---------------- 보드 좌표 ---------------- */
  function cellXY(r, c) {
    return [state.ox + (c + 0.5) * state.cell, state.oy + (r + 0.5) * state.cell];
  }

  /* ---------------- 입력 ---------------- */
  function cellFromEvent(e) {
    var rect = canvas.getBoundingClientRect();
    var x = (e.clientX - rect.left) * (state.size / rect.width);
    var y = (e.clientY - rect.top) * (state.size / rect.height);
    var c = Math.floor((x - state.ox) / state.cell);
    var r = Math.floor((y - state.oy) / state.cell);
    if (r < 0 || c < 0 || r >= state.board.size || c >= state.board.size) return null;
    return { r: r, c: c };
  }

  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    Sound.ensure();
    if (!state.board) return;
    if (state.running) {
      state.speed = state.speed > 1 ? 1 : 2;
      state.speedFlash = 0.9;
      setTip(state.speed > 1 ? '2배속! 🚂💨' : '다시 보통 속도');
      Sound.tone(760, 0.06, 'triangle', 0.06, 0, 980);
      return;
    }
    if (state.cleared) return;
    var cell = cellFromEvent(e);
    if (!cell) return;
    tapCell(cell.r, cell.c);
  }, { passive: false });

  function tapCell(r, c) {
    var b = state.board;
    var k = C.key(r, c);
    var t = b.tiles[k];
    if (!t || !C.isRotatable(t.t)) { Sound.deny(); return; }
    state.undo.push({ k: k, rot: t.rot, ang: t.ang });
    t.rot = C.nextRot(t.t, t.rot);
    t.ang += 90;
    state.moves++;
    state.hint = null;
    state.autoAt = 0;
    Sound.rotate();
    checkConnection();
    updateHud();
  }

  function checkConnection() {
    var b = state.board;
    if (!b) return;
    var rt = C.route(b);
    state.previewPts = rt ? buildRunPath(rt) : null;
    if (rt) {
      if (!state.autoAt && !state.running) {
        state.autoAt = performance.now() + 950;
        state.goalGlow = 1;
        setTip('길이 이어졌어요! 기차가 곧 출발합니다');
        Sound.tone(880, 0.12, 'sine', 0.07, 0);
        Sound.tone(1174, 0.16, 'sine', 0.06, 0.09);
      }
    } else {
      state.autoAt = 0;
      state.previewPts = null;
      if (state.mode !== 'endless') setTip('');
    }
  }

  /* ---------------- 기차 주행 경로 ---------------- */
  function railLocal(entry, exit, f) {
    var h = f / 2;
    function edge(d) { return [C.DIRV[d][1] * h, C.DIRV[d][0] * h]; }
    if (entry < 0 && exit >= 0) return [[0, 0], edge(exit)];
    if (entry >= 0 && exit < 0) return [edge(entry), [0, 0]];
    if (entry === C.OPP[exit]) return [edge(entry), edge(exit)];
    var p0 = edge(entry), p2 = edge(exit), pts = [[p0[0], p0[1]]];
    for (var i = 1; i <= 12; i++) {
      var t = i / 12, u = 1 - t;
      pts.push([u * u * p0[0] + t * t * p2[0], u * u * p0[1] + t * t * p2[1]]);
    }
    return pts;
  }

  function buildRunPath(rt) {
    var f = state.cell, pts = [], acc = 0;
    for (var i = 0; i < rt.length; i++) {
      var r = rt[i][0], c = rt[i][1];
      var entry = -1, exit = -1;
      if (i > 0) entry = dirBetween(r, c, rt[i - 1][0], rt[i - 1][1]);
      if (i < rt.length - 1) exit = dirBetween(r, c, rt[i + 1][0], rt[i + 1][1]);
      var local = railLocal(entry, exit, f);
      var ctr = cellXY(r, c);
      for (var j = 0; j < local.length; j++) {
        var px = ctr[0] + local[j][0], py = ctr[1] + local[j][1];
        if (pts.length) {
          var lp = pts[pts.length - 1];
          var d = Math.hypot(px - lp.x, py - lp.y);
          if (d < 0.5) { lp.cell = C.key(r, c); continue; }
          acc += d;
        }
        pts.push({ x: px, y: py, cell: C.key(r, c), dist: acc });
      }
    }
    return pts;
  }
  function dirBetween(r1, c1, r2, c2) {
    for (var d = 0; d < 4; d++) {
      if (C.DIRV[d][0] === r2 - r1 && C.DIRV[d][1] === c2 - c1) return d;
    }
    return -1;
  }

  function startRun() {
    var b = state.board;
    if (!b || state.running || state.cleared) return;
    var rt = C.route(b);
    if (!rt) { Sound.deny(); return; }
    state.pts = buildRunPath(rt);
    if (state.pts.length < 2) return;
    state.runLen = state.pts[state.pts.length - 1].dist;
    state.runDist = 0;
    state.running = true;
    state.speed = 1;
    state.autoAt = 0;
    state.hint = null;
    state.previewPts = null;
    state.smoke = [];
    state.lastChug = 0;
    Sound.whistle();
    setTip('기차가 달립니다 · 탭하면 2배속');
    updateHud();
  }

  function pointAt(dist) {
    var p = state.pts;
    if (!p.length) return null;
    if (dist <= 0) return { x: p[0].x, y: p[0].y, a: angleAt(0) };
    if (dist >= state.runLen) {
      var last = p[p.length - 1];
      return { x: last.x, y: last.y, a: angleAt(dist - 0.1) };
    }
    var lo = 0, hi = p.length - 1;
    while (lo < hi) {
      var mid = (lo + hi) >> 1;
      if (p[mid].dist < dist) lo = mid + 1; else hi = mid;
    }
    var b = p[lo], a = p[Math.max(0, lo - 1)];
    var seg = Math.max(0.0001, b.dist - a.dist);
    var t = (dist - a.dist) / seg;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, a: Math.atan2(b.y - a.y, b.x - a.x) };
  }
  function angleAt(dist) {
    var p = state.pts;
    if (p.length < 2) return 0;
    var i = 1;
    while (i < p.length - 1 && p[i].dist < dist) i++;
    return Math.atan2(p[i].y - p[i - 1].y, p[i].x - p[i - 1].x);
  }

  function stepRun(dt) {
    if (!state.running) return;
    var speed = state.cell * 2.35 * state.speed;
    var prev = state.runDist;
    state.runDist = Math.min(state.runLen, state.runDist + speed * dt);
    // 지나간 지점의 승차권 수집
    for (var i = 0; i < state.pts.length; i++) {
      var p = state.pts[i];
      if (p.dist > prev && p.dist <= state.runDist) {
        var k = p.cell;
        if ((state.board.stars[k] || state.board.bonus[k]) && !state.collected[k]) {
          state.collected[k] = true;
          var ch = cellXY(k >> 4, k & 15);
          state.bursts.push({ x: ch[0], y: ch[1], t: 0, gold: true });
          Sound.star();
          updateHud();
        }
      }
    }
    // 연기
    var pos = pointAt(state.runDist);
    if (Math.random() < dt * 11) {
      var fx = Math.cos(pos.a), fy = Math.sin(pos.a);
      var nx = -fy, ny = fx;
      state.smoke.push({
        x: pos.x + fx * state.cell * 0.12 - nx * state.cell * 0.2,
        y: pos.y + fy * state.cell * 0.12 - ny * state.cell * 0.2,
        r: state.cell * 0.035, life: 1,
        vx: -nx * state.cell * 0.05 + (Math.random() - 0.5) * state.cell * 0.06,
        vy: -ny * state.cell * 0.05 - state.cell * 0.12
      });
    }
    for (var s = state.smoke.length - 1; s >= 0; s--) {
      var sm = state.smoke[s];
      sm.life -= dt * 1.5;
      sm.x += sm.vx * dt; sm.y += sm.vy * dt;
      sm.r += dt * state.cell * 0.055;
      if (sm.life <= 0) state.smoke.splice(s, 1);
    }
    var now = performance.now() / 1000;
    if (now - state.lastChug > 0.22) {
      state.lastChug = now;
      Sound.chug();
    }
    if (state.runDist >= state.runLen - 0.01) finishRun();
  }

  function finishRun() {
    state.running = false;
    state.cleared = true;
    state.autoAt = 0;
    var endP = pointAt(state.runLen);
    state.finalPos = endP;
    var got = Object.keys(state.collected).length;
    var stars = Math.min(3, 1 + got);
    state.goalGlow = 1.4;
    state.bursts.push({ x: cellXY(state.board.goal.r, state.board.goal.c)[0], y: cellXY(state.board.goal.r, state.board.goal.c)[1], t: 0, big: true });
    Sound.clear();
    setTimeout(function () { showClear(stars, got); }, 620);
    updateHud();
  }

  function showClear(stars, got) {
    var card = $('#overlay-clear');
    var maxSlots = state.mode === 'endless' ? 3 : maxStars(state.board.stage);
    $('#clear-stars').innerHTML = '';
    for (var i = 0; i < maxSlots; i++) {
      var d = document.createElement('span');
      d.className = 'cs';
      d.textContent = '★';
      $('#clear-stars').appendChild(d);
      (function (el, idx) {
        setTimeout(function () { if (idx < stars) el.classList.add('on'); }, 90 + idx * 150);
      })(d, i);
    }
    var st = state.board.stage;
    if (state.mode === 'endless') {
      var add = 100 + got * 60 + state.endlessStreak * 15;
      state.endlessScore += add;
      state.endlessStreak++;
      if (state.endlessScore > save.best) save.best = state.endlessScore;
      if (state.endlessStreak > save.streakBest) save.streakBest = state.endlessStreak;
      $('#clear-kicker').textContent = '무한 모드 클리어!';
      $('#clear-title').textContent = state.endlessLevel + '단계 · 연속 ' + state.endlessStreak;
      $('#clear-stats').textContent = '+' + add + '점 · 총 ' + state.endlessScore + '점';
      $('#btn-next').textContent = '다음 퍼즐';
      persist();
      updateHome();
    } else {
      var id = st.id;
      var prev = save.stars[id] || 0;
      if (stars > prev) save.stars[id] = stars;
      if (id >= save.unlocked && id < STAGES.length) save.unlocked = id + 1;
      persist();
      $('#clear-kicker').textContent = stars >= 3 ? '완벽해요!' : '스테이지 클리어!';
      $('#clear-title').textContent = id + '탄 · ' + st.name;
      $('#clear-stats').textContent = state.moves + '수 · 승차권 ' + got + '개 · ★' + Math.max(prev, stars);
      $('#btn-next').textContent = id >= STAGES.length ? '스테이지 목록' : '다음 스테이지';
      updateHome();
    }
    card.hidden = false;
  }

  /* ---------------- 도구 ---------------- */
  function undo() {
    if (state.running || !state.undo.length) return;
    var u = state.undo.pop();
    var t = state.board.tiles[u.k];
    if (!t) return;
    t.rot = u.rot; t.ang = u.ang;
    state.moves = Math.max(0, state.moves - 1);
    state.autoAt = 0;
    state.hint = null;
    Sound.undo();
    setTip('');
    checkConnection();
    updateHud();
  }
  function restart() {
    var b = state.board; if (!b) return;
    for (var k in b.initial) {
      var t = b.tiles[k];
      if (!t) continue;
      t.rot = b.initial[k];
      t.ang = t.rot * 90;
      t.visAng = t.ang;
    }
    state.moves = 0; state.undo = []; state.collected = {};
    state.cleared = false; state.running = false; state.speed = 1;
    state.runDist = 0; state.autoAt = 0; state.hint = null;
    state.smoke = []; state.bursts = []; state.goalGlow = 0;
    state.finalPos = null; state.previewPts = null;
    $('#overlay-clear').hidden = true;
    Sound.undo();
    setTip('');
    updateHud();
  }
  function hint() {
    var b = state.board; if (!b || state.running || state.cleared) return;
    var rt = C.route(b);
    var order = [];
    if (rt) order = rt;
    else {
      // 경로가 없으면 정답 조각 중 틀린 것을 우선
      for (var k in b.tiles) order.push([b.tiles[k].r, b.tiles[k].c]);
    }
    var pick = null;
    for (var i = 0; i < order.length; i++) {
      var t = b.tiles[C.key(order[i][0], order[i][1])];
      if (!t || t.ok < 0 || !C.isRotatable(t.t)) continue;
      var need = (t.t === 'st') ? ((t.ok % 2) - (t.rot % 2) + 2) % 2 : ((t.ok - t.rot) % 4 + 4) % 4;
      if (need !== 0) { pick = { k: C.key(t.r, t.c), need: need, t: t.t }; break; }
    }
    if (!pick) {
      for (var k2 in b.tiles) {
        var t2 = b.tiles[k2];
        if (t2.ok < 0 || !C.isRotatable(t2.t)) continue;
        var nd = (t2.t === 'st') ? ((t2.ok % 2) - (t2.rot % 2) + 2) % 2 : ((t2.ok - t2.rot) % 4 + 4) % 4;
        if (nd !== 0) { pick = { k: C.key(t2.r, t2.c), need: nd, t: t2.t }; break; }
      }
    }
    if (!pick) { setTip('선로가 이미 이어져 있어요! 출발을 눌러 보세요'); return; }
    state.hint = { k: pick.k, need: pick.need, at: performance.now(), until: performance.now() + 7000 };
    state.toolMoves++;
    var msg = pick.need === 1 ? '이 조각을 시계 방향으로 한 번!' :
      pick.need === 2 ? '이 조각을 두 번 돌려 보세요' :
        pick.need === 3 ? '이 조각을 반시계 방향으로!' : '이 조각이에요';
    setTip('💡 ' + msg);
    Sound.tone(980, 0.1, 'sine', 0.06, 0);
    Sound.tone(1320, 0.12, 'sine', 0.05, 0.08);
  }

  /* ---------------- 그리기 ---------------- */
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    var rad = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
  function hash2(a, b) {
    var h = (a * 374761393 + b * 668265263) ^ 0x5bf03635;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function drawBoard(t) {
    var b = state.board, s = state.size, f = state.cell;
    ctx.clearRect(0, 0, s, s);
    // 잔디
    ctx.save();
    rr(0.5, 0.5, s - 1, s - 1, Math.min(28, s * 0.07));
    ctx.clip();
    var g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, '#b3e28e'); g.addColorStop(0.55, '#96d477'); g.addColorStop(1, '#7cbd5f');
    ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    for (var i = 0; i < 46; i++) {
      var hx = hash2(i + b.stage.id * 7, 3) * s, hy = hash2(i * 3 + 1, b.stage.id) * s;
      var r = 1.2 + hash2(i, 9) * 2.2;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,.20)' : 'rgba(74,120,48,.14)';
      ctx.beginPath(); ctx.arc(hx, hy, r, 0, 6.284); ctx.fill();
    }
    // 강
    drawRiver(f);
    // 옅은 격자
    ctx.strokeStyle = 'rgba(255,255,255,.13)';
    ctx.lineWidth = 1;
    for (var gi = 1; gi < b.size; gi++) {
      var gp = state.ox + gi * f;
      ctx.beginPath(); ctx.moveTo(gp, state.oy); ctx.lineTo(gp, s - state.oy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(state.ox, gp); ctx.lineTo(s - state.ox, gp); ctx.stroke();
    }
    // 둥근 테두리
    ctx.restore();
    rr(0.5, 0.5, s - 1, s - 1, Math.min(28, s * 0.07));
    ctx.strokeStyle = 'rgba(70,110,45,.30)'; ctx.lineWidth = 2; ctx.stroke();

    // 셀
    for (var r = 0; r < b.size; r++) {
      for (var c = 0; c < b.size; c++) {
        drawCellDecor(r, c, t);
      }
    }
    // 바위
    for (var k in b.rocks) drawRock(k, t);
    // 역 플랫폼
    drawSandTile(b.start.r, b.start.c);
    drawSandTile(b.goal.r, b.goal.c);
    // 선로 타일
    for (var k2 in b.tiles) drawTile(b.tiles[k2]);
    // 역 안의 짧은 선로
    drawStationRails(b.start);
    drawStationRails(b.goal);
    // 역
    drawStation(b.start, false, t);
    drawStation(b.goal, true, t);
    // 도착역 반짝임
    drawGoalPulse(t);
    // 승차권
    for (var k3 in b.stars) if (!state.collected[k3]) drawTicket(k3, t, false);
    for (var k4 in b.bonus) if (!state.collected[k4]) drawTicket(k4, t, true);
    // 연결된 길 미리보기
    if (state.previewPts && !state.running && !state.cleared) drawPreview(t);
    // 힌트 화살표
    if (state.hint) drawHint(t);
    // 기차
    if (state.running) drawTrain(t);
    else drawParkedTrain(t);
    // 연기·버스트
    drawParticles();
    // 속도 표시
    if (state.speedFlash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, state.speedFlash * 1.6);
      ctx.font = '900 ' + Math.round(state.cell * 0.24) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var label = '×' + state.speed + '  2배속!';
      var tw = ctx.measureText(label).width;
      var bw = tw + state.cell * 0.44, bh = state.cell * 0.42;
      var bx = s / 2 - bw / 2, by = s - state.oy - bh - state.cell * 0.18;
      ctx.fillStyle = 'rgba(228,87,61,.94)';
      rr(bx, by, bw, bh, bh / 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(label, s / 2, by + bh / 2 + 1);
      ctx.restore();
    }
  }

  function drawRiver() {
    var b = state.board;
    var keys = Object.keys(b.river);
    if (!keys.length) return;
    var minR = 9, maxR = -1, minC = 9, maxC = -1;
    keys.forEach(function (k) {
      var r = k >> 4, c = k & 15;
      minR = Math.min(minR, r); maxR = Math.max(maxR, r);
      minC = Math.min(minC, c); maxC = Math.max(maxC, c);
    });
    var x0 = state.ox + minC * state.cell;
    var y0 = state.oy + minR * state.cell;
    var x1 = state.ox + (maxC + 1) * state.cell;
    var y1 = state.oy + (maxR + 1) * state.cell;
    var pad = state.cell * 0.02;
    var rg = ctx.createLinearGradient(0, y0, 0, y1);
    rg.addColorStop(0, '#9ad8f1'); rg.addColorStop(0.5, '#6cbde6'); rg.addColorStop(1, '#57a9d8');
    ctx.fillStyle = rg;
    rr(x0 - pad, y0 + pad * 2, (x1 - x0) + pad * 2, (y1 - y0) - pad * 4, state.cell * 0.16);
    ctx.fill();
    // 물결
    ctx.save();
    ctx.beginPath();
    rr(x0 - pad, y0 + pad * 2, (x1 - x0) + pad * 2, (y1 - y0) - pad * 4, state.cell * 0.16);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.max(1.2, state.cell * 0.028);
    var horizontal = (maxR > minR);
    for (var i = 0; i < 5; i++) {
      ctx.beginPath();
      if (horizontal) {
        var yy = y0 + (i + 0.6) * (y1 - y0) / 5;
        for (var x = x0; x < x1; x += state.cell * 0.22) {
          ctx.moveTo(x, yy);
          ctx.quadraticCurveTo(x + state.cell * 0.055, yy - state.cell * 0.05, x + state.cell * 0.11, yy);
        }
      } else {
        var xx = x0 + (i + 0.6) * (x1 - x0) / 5;
        for (var y = y0; y < y1; y += state.cell * 0.22) {
          ctx.moveTo(xx, y);
          ctx.quadraticCurveTo(xx - state.cell * 0.05, y + state.cell * 0.055, xx, y + state.cell * 0.11);
        }
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCellDecor(r, c, t) {
    var b = state.board;
    var k = C.key(r, c);
    var x = state.ox + c * state.cell, y = state.oy + r * state.cell;
    var has = b.tiles[k] || b.rocks[k] || b.river[k] ||
      (r === b.start.r && c === b.start.c) || (r === b.goal.r && c === b.goal.c) ||
      b.stars[k] || b.bonus[k];
    if (has) return;
    var h = hash2(r * 31 + 7, c * 17 + 3 + b.stage.id);
    if (h < 0.26) {
      drawTree(x + state.cell * (0.3 + h * 1.2), y + state.cell * (0.6 + h), state.cell * (0.55 + h * 0.4), h);
    } else if (h < 0.34) {
      // 작은 꽃/풀
      var cx = x + state.cell * 0.5, cy = y + state.cell * 0.55;
      ctx.fillStyle = h < 0.30 ? '#f4d35e' : '#f28fa8';
      for (var p = 0; p < 3; p++) {
        ctx.beginPath();
        ctx.arc(cx + (p - 1) * state.cell * 0.12, cy + (p % 2) * state.cell * 0.06, state.cell * 0.035, 0, 6.284);
        ctx.fill();
      }
    }
  }

  function drawTree(x, y, sz, h) {
    ctx.save();
    ctx.fillStyle = 'rgba(50,90,35,.18)';
    ctx.beginPath(); ctx.ellipse(x, y + sz * 0.32, sz * 0.34, sz * 0.11, 0, 0, 6.284); ctx.fill();
    ctx.fillStyle = '#8a5f3a';
    ctx.fillRect(x - sz * 0.05, y, sz * 0.10, sz * 0.34);
    var g1 = ctx.createRadialGradient(x - sz * 0.12, y - sz * 0.28, sz * 0.05, x, y - sz * 0.1, sz * 0.42);
    g1.addColorStop(0, '#8fd86d'); g1.addColorStop(1, '#4f9d42');
    ctx.fillStyle = g1;
    ctx.beginPath(); ctx.arc(x - sz * 0.14, y - sz * 0.12, sz * 0.24, 0, 6.284); ctx.fill();
    ctx.beginPath(); ctx.arc(x + sz * 0.15, y - sz * 0.16, sz * 0.21, 0, 6.284); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - sz * 0.34, sz * 0.22, 0, 6.284); ctx.fill();
    ctx.restore();
  }

  function drawRock(k) {
    k = +k;
    var r = k >> 4, c = k & 15;
    var x = state.ox + (c + 0.5) * state.cell, y = state.oy + (r + 0.62) * state.cell;
    var sz = state.cell * 0.36;
    ctx.save();
    ctx.fillStyle = 'rgba(50,70,40,.18)';
    ctx.beginPath(); ctx.ellipse(x, y + sz * 0.42, sz * 0.9, sz * 0.28, 0, 0, 6.284); ctx.fill();
    var g = ctx.createLinearGradient(x - sz, y - sz, x + sz, y + sz);
    g.addColorStop(0, '#d3d0c6'); g.addColorStop(1, '#9d9a91');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - sz * 0.9, y + sz * 0.4);
    ctx.lineTo(x - sz * 0.55, y - sz * 0.55);
    ctx.lineTo(x + sz * 0.1, y - sz * 0.8);
    ctx.lineTo(x + sz * 0.75, y - sz * 0.3);
    ctx.lineTo(x + sz * 0.95, y + sz * 0.4);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,85,75,.35)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.45)';
    ctx.beginPath();
    ctx.moveTo(x - sz * 0.5, y - sz * 0.4);
    ctx.lineTo(x + sz * 0.05, y - sz * 0.62);
    ctx.lineTo(x + sz * 0.15, y - sz * 0.35);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawSandTile(r, c) {
    var x = state.ox + c * state.cell, y = state.oy + r * state.cell;
    var f = state.cell;
    ctx.save();
    rr(x + f * 0.035, y + f * 0.035, f * 0.93, f * 0.93, f * 0.14);
    var g = ctx.createLinearGradient(x, y, x, y + f);
    g.addColorStop(0, '#fdf5e2'); g.addColorStop(1, '#f2e3c2');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(180,150,105,.45)'; ctx.lineWidth = Math.max(1, f * 0.022); ctx.stroke();
    ctx.restore();
  }

  function drawStationRails(st) {
    var f = state.cell, h = f / 2;
    var dx = C.DIRV[st.dir][1], dy = C.DIRV[st.dir][0];
    ctx.save();
    ctx.translate(state.ox + (st.c + 0.5) * f, state.oy + (st.r + 0.5) * f);
    strokeTrack([[0, 0], [dx * h, dy * h]], f);
    ctx.restore();
  }

  function drawTile(tile) {
    var x = state.ox + tile.c * state.cell, y = state.oy + tile.r * state.cell;
    var f = state.cell;
    drawSandTile(tile.r, tile.c);
    // 다리
    if (state.board.river[C.key(tile.r, tile.c)]) {
      ctx.save();
      ctx.fillStyle = '#c08a56';
      rr(x + f * 0.08, y + f * 0.16, f * 0.84, f * 0.68, f * 0.08); ctx.fill();
      ctx.strokeStyle = 'rgba(120,80,45,.5)'; ctx.lineWidth = 1;
      for (var i = 0; i < 5; i++) {
        var yy = y + f * (0.22 + i * 0.14);
        ctx.beginPath(); ctx.moveTo(x + f * 0.1, yy); ctx.lineTo(x + f * 0.9, yy); ctx.stroke();
      }
      ctx.restore();
    }
    // 선로 (기저 도형을 회전)
    var ang = (tile.visAng != null ? tile.visAng : (tile.ang != null ? tile.ang : tile.rot * 90));
    ctx.save();
    ctx.translate(x + f / 2, y + f / 2);
    ctx.rotate(ang * Math.PI / 180);
    drawTrackShape(tile.t === 'cr' ? 15 : C.tileMask(tile.t, 0), f);
    ctx.restore();
    // 교차로 표시
    if (tile.t === 'cr') {
      ctx.beginPath();
      ctx.arc(x + f / 2, y + f / 2, f * 0.09, 0, 6.284);
      ctx.fillStyle = '#8a5f3a'; ctx.fill();
    }
  }

  function drawTrackShape(mask, f) {
    var dirs = C.dirsOf(mask);
    var h = f / 2;
    function edge(d) { return [C.DIRV[d][1] * h, C.DIRV[d][0] * h]; }
    if (dirs.length === 2) {
      var p0 = edge(dirs[0]), p1 = edge(dirs[1]);
      if (dirs[0] === C.OPP[dirs[1]]) strokeTrack([p0, p1], f);
      else {
        var pts = [p0];
        for (var i = 1; i <= 14; i++) {
          var t = i / 14, u = 1 - t;
          pts.push([u * u * p0[0] + t * t * p1[0], u * u * p0[1] + t * t * p1[1]]);
        }
        strokeTrack(pts, f);
      }
    } else {
      for (var j = 0; j < dirs.length; j++) strokeTrack([[0, 0], edge(dirs[j])], f);
      ctx.beginPath();
      ctx.arc(0, 0, f * 0.115, 0, 6.284);
      ctx.fillStyle = '#9a6b43'; ctx.fill();
    }
  }

  function strokeTrack(pts, f) {
    var samples = resample(pts, Math.max(6, f * 0.155));
    // 침목
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#8d6440';
    ctx.lineWidth = Math.max(1.2, f * 0.035);
    for (var i = 0; i < samples.length; i++) {
      var p = samples[i], nx = -p.ty, ny = p.tx;
      ctx.beginPath();
      ctx.moveTo(p.x - nx * f * 0.135, p.y - ny * f * 0.135);
      ctx.lineTo(p.x + nx * f * 0.135, p.y + ny * f * 0.135);
      ctx.stroke();
    }
    // 레일
    var gap = f * 0.062, rw = Math.max(1.3, f * 0.028);
    for (var side = -1; side <= 1; side += 2) {
      ctx.beginPath();
      for (var j = 0; j < samples.length; j++) {
        var q = samples[j], nx2 = -q.ty * gap * side, ny2 = q.tx * gap * side;
        if (j === 0) ctx.moveTo(q.x + nx2, q.y + ny2);
        else ctx.lineTo(q.x + nx2, q.y + ny2);
      }
      ctx.strokeStyle = '#7d858d'; ctx.lineWidth = rw + Math.max(1, f * 0.014); ctx.stroke();
      ctx.strokeStyle = '#e6ebef'; ctx.lineWidth = rw; ctx.stroke();
    }
  }

  function resample(pts, step) {
    var out = [];
    var total = 0, segs = [];
    for (var i = 1; i < pts.length; i++) {
      var d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      segs.push(d); total += d;
    }
    if (total < 0.001) return [{ x: pts[0][0], y: pts[0][1], tx: 1, ty: 0 }];
    var n = Math.max(2, Math.round(total / step));
    for (var s = 0; s <= n; s++) {
      var target = total * s / n;
      var acc = 0, idx = 0;
      while (idx < segs.length - 1 && acc + segs[idx] < target) { acc += segs[idx]; idx++; }
      var t = (target - acc) / (segs[idx] || 1);
      var a = pts[idx], b = pts[idx + 1] || pts[idx];
      var tx = b[0] - a[0], ty = b[1] - a[1];
      var len = Math.hypot(tx, ty) || 1;
      out.push({
        x: a[0] + (b[0] - a[0]) * Math.min(1, t),
        y: a[1] + (b[1] - a[1]) * Math.min(1, t),
        tx: tx / len, ty: ty / len
      });
    }
    return out;
  }

  function drawStation(st, isGoal, t) {
    var x = state.ox + (st.c + 0.5) * state.cell;
    var y = state.oy + (st.r + 0.5) * state.cell;
    var f = state.cell;
    var perp = (st.dir + 1) % 4;
    var bx = x + C.DIRV[perp][1] * f * 0.30 - C.DIRV[st.dir][1] * f * 0.15;
    var by = y + C.DIRV[perp][0] * f * 0.30 - C.DIRV[st.dir][0] * f * 0.15;
    var w = f * 0.36, hh = f * 0.30;
    ctx.save();
    // 그림자
    ctx.fillStyle = 'rgba(50,70,40,.18)';
    ctx.beginPath(); ctx.ellipse(bx, by + hh * 0.6, w * 0.62, hh * 0.22, 0, 0, 6.284); ctx.fill();
    // 몸통
    ctx.fillStyle = '#fff6e2';
    rr(bx - w / 2, by - hh * 0.18, w, hh, f * 0.05); ctx.fill();
    ctx.strokeStyle = 'rgba(150,120,85,.35)'; ctx.lineWidth = 1; ctx.stroke();
    // 지붕
    ctx.fillStyle = isGoal ? '#e4573d' : '#4e93b8';
    ctx.beginPath();
    ctx.moveTo(bx - w * 0.62, by - hh * 0.14);
    ctx.lineTo(bx, by - hh * 0.72);
    ctx.lineTo(bx + w * 0.62, by - hh * 0.14);
    ctx.closePath(); ctx.fill();
    // 창
    ctx.fillStyle = '#bfe6f7';
    rr(bx - w * 0.30, by - hh * 0.02, w * 0.26, hh * 0.34, f * 0.02); ctx.fill();
    ctx.fillStyle = '#b98a5a';
    rr(bx + w * 0.06, by + hh * 0.1, w * 0.22, hh * 0.52, f * 0.02); ctx.fill();
    // 깃대
    var flagWave = Math.sin(t * 3 + (isGoal ? 0 : 1.7)) * 0.18;
    ctx.strokeStyle = '#8a5f3a'; ctx.lineWidth = Math.max(1, f * 0.022);
    ctx.beginPath(); ctx.moveTo(bx + w * 0.02, by - hh * 0.62); ctx.lineTo(bx + w * 0.02, by - hh * 1.25); ctx.stroke();
    ctx.fillStyle = isGoal ? '#f2b544' : '#8fd86d';
    ctx.beginPath();
    ctx.moveTo(bx + w * 0.02, by - hh * 1.24);
    ctx.quadraticCurveTo(bx + w * (0.28 + flagWave), by - hh * 1.12, bx + w * 0.02, by - hh * 0.96);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawTicket(k, t, isBonus) {
    k = +k;
    var r = k >> 4, c = k & 15;
    var x = state.ox + (c + 0.5) * state.cell;
    var y = state.oy + (r + 0.42) * state.cell + Math.sin(t * 2.2 + r + c) * state.cell * 0.05;
    var f = state.cell * 0.42;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.16 + Math.sin(t * 1.6 + c) * 0.06);
    ctx.shadowColor = 'rgba(200,150,30,.5)'; ctx.shadowBlur = f * 0.4;
    var g = ctx.createLinearGradient(-f / 2, -f / 2, f / 2, f / 2);
    g.addColorStop(0, '#ffe286'); g.addColorStop(0.5, '#f7c34b'); g.addColorStop(1, '#e3a12a');
    ctx.fillStyle = g;
    rr(-f * 0.5, -f * 0.34, f, f * 0.68, f * 0.14); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(170,110,20,.55)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#a9741a';
    ctx.font = '900 ' + Math.round(f * 0.42) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(isBonus ? '역' : '★', 0, f * 0.02);
    ctx.restore();
  }

  function drawHint(t) {
    var h = state.hint;
    var k = h.k, r = k >> 4, c = k & 15;
    var x = state.ox + (c + 0.5) * state.cell, y = state.oy + (r + 0.5) * state.cell;
    var pulse = 0.55 + 0.45 * Math.sin(t * 6);
    ctx.save();
    ctx.strokeStyle = 'rgba(228,87,61,' + (0.35 + pulse * 0.5) + ')';
    ctx.lineWidth = Math.max(2, state.cell * 0.05);
    rr(x - state.cell * 0.44, y - state.cell * 0.44, state.cell * 0.88, state.cell * 0.88, state.cell * 0.16);
    ctx.stroke();
    // 회전 화살표 (시계/반시계)
    var rad = state.cell * 0.33;
    var cw = h.need === 1;
    var a0 = -0.45, sweep = 2.1;
    var a1 = cw ? a0 + sweep : a0 - sweep;
    ctx.strokeStyle = '#e4573d';
    ctx.lineWidth = Math.max(2, state.cell * 0.048);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, rad, a0, a1, !cw);
    ctx.stroke();
    // 화살촉
    var headA = a1 + (cw ? Math.PI / 2 : -Math.PI / 2);
    var ex = x + Math.cos(a1) * rad, ey = y + Math.sin(a1) * rad;
    var hx = Math.cos(headA), hy = Math.sin(headA);
    var px2 = -Math.sin(headA), py2 = Math.cos(headA);
    ctx.fillStyle = '#e4573d';
    ctx.beginPath();
    ctx.moveTo(ex + hx * state.cell * 0.11, ey + hy * state.cell * 0.11);
    ctx.lineTo(ex - hx * state.cell * 0.02 + px2 * state.cell * 0.075, ey - hy * state.cell * 0.02 + py2 * state.cell * 0.075);
    ctx.lineTo(ex - hx * state.cell * 0.02 - px2 * state.cell * 0.075, ey - hy * state.cell * 0.02 - py2 * state.cell * 0.075);
    ctx.closePath(); ctx.fill();
    if (h.need === 2) {
      ctx.fillStyle = '#e4573d';
      ctx.font = '900 ' + Math.round(state.cell * 0.2) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('×2', x, y);
    }
    ctx.restore();
  }

  function drawPreview(t) {
    var pts = state.previewPts;
    if (!pts || pts.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.strokeStyle = 'rgba(255,246,200,.85)';
    ctx.lineWidth = state.cell * 0.15;
    ctx.globalAlpha = 0.42 + 0.12 * Math.sin(t * 4);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(242,181,68,.9)';
    ctx.lineWidth = Math.max(1.5, state.cell * 0.035);
    ctx.setLineDash([state.cell * 0.1, state.cell * 0.12]);
    ctx.lineDashOffset = -t * state.cell * 0.22;
    ctx.stroke();
    ctx.restore();
  }

  function drawLoco(x, y, ang, f, opts) {
    opts = opts || {};
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    var L = f * 0.64, H = f * 0.20;
    if (opts.car) {
      ctx.fillStyle = 'rgba(50,70,40,.16)';
      ctx.beginPath(); ctx.ellipse(0, H * 0.95, L * 0.44, H * 0.28, 0, 0, 6.284); ctx.fill();
      var cg = ctx.createLinearGradient(0, -H * 0.8, 0, H * 0.8);
      cg.addColorStop(0, '#d8a35f'); cg.addColorStop(1, '#b07a3e');
      ctx.fillStyle = cg;
      rr(-L * 0.46, -H * 0.62, L * 0.92, H * 1.05, H * 0.22); ctx.fill();
      ctx.fillStyle = 'rgba(90,58,30,.35)';
      for (var ci = 0; ci < 4; ci++) ctx.fillRect(-L * 0.38 + ci * L * 0.19, -H * 0.55, L * 0.055, H * 0.9);
      ctx.fillStyle = '#f7e7c3';
      rr(-L * 0.46, -H * 0.78, L * 0.92, H * 0.2, H * 0.1); ctx.fill();
      ctx.fillStyle = '#3b2d2a';
      [-0.26, 0.24].forEach(function (o) {
        ctx.beginPath(); ctx.arc(L * o, H * 0.62, H * 0.36, 0, 6.284); ctx.fill();
        ctx.fillStyle = '#8a7f78';
        ctx.beginPath(); ctx.arc(L * o, H * 0.62, H * 0.14, 0, 6.284); ctx.fill();
        ctx.fillStyle = '#3b2d2a';
      });
      ctx.restore();
      return;
    }
    ctx.fillStyle = 'rgba(50,70,40,.18)';
    ctx.beginPath(); ctx.ellipse(0, H * 0.95, L * 0.5, H * 0.32, 0, 0, 6.284); ctx.fill();
    // 차체
    var g = ctx.createLinearGradient(0, -H * 0.9, 0, H * 0.9);
    g.addColorStop(0, '#f26b57'); g.addColorStop(0.55, '#e0443a'); g.addColorStop(1, '#b9332b');
    ctx.fillStyle = g;
    rr(-L * 0.46, -H * 0.55, L * 0.92, H * 1.15, H * 0.38); ctx.fill();
    // 보일러 앞
    ctx.fillStyle = '#c9352b';
    ctx.beginPath(); ctx.arc(L * 0.40, 0, H * 0.52, 0, 6.284); ctx.fill();
    ctx.fillStyle = '#3b2d2a';
    ctx.beginPath(); ctx.arc(L * 0.44, 0, H * 0.2, 0, 6.284); ctx.fill();
    // 운전실
    ctx.fillStyle = '#f2b544';
    rr(-L * 0.48, -H * 1.28, L * 0.36, H * 0.85, H * 0.18); ctx.fill();
    ctx.fillStyle = '#bfe6f7';
    rr(-L * 0.42, -H * 1.14, L * 0.2, H * 0.34, H * 0.08); ctx.fill();
    // 굴뚝
    ctx.fillStyle = '#3b2d2a';
    rr(L * 0.12, -H * 1.15, L * 0.14, H * 0.62, H * 0.1); ctx.fill();
    ctx.fillStyle = '#f2b544';
    rr(L * 0.08, -H * 1.22, L * 0.22, H * 0.16, H * 0.06); ctx.fill();
    // 금장
    ctx.fillStyle = 'rgba(255,238,180,.85)';
    ctx.fillRect(-L * 0.4, H * 0.30, L * 0.8, H * 0.09);
    // 바퀴
    ctx.fillStyle = '#3b2d2a';
    var wy = H * 0.62, wr = H * 0.40;
    [-0.26, 0, 0.26].forEach(function (o) {
      ctx.beginPath(); ctx.arc(L * o, wy, wr, 0, 6.284); ctx.fill();
      ctx.fillStyle = '#8a7f78';
      ctx.beginPath(); ctx.arc(L * o, wy, wr * 0.4, 0, 6.284); ctx.fill();
      ctx.fillStyle = '#3b2d2a';
    });
    // 헤드라이트
    ctx.fillStyle = '#ffe9a3';
    ctx.beginPath(); ctx.arc(L * 0.46, -H * 0.42, H * 0.14, 0, 6.284); ctx.fill();
    ctx.restore();
  }

  function drawTrain(t) {
    var p = pointAt(state.runDist);
    if (!p) return;
    // 연기 (기차 뒤)
    for (var i = 0; i < state.smoke.length; i++) {
      var s = state.smoke[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life) * 0.42;
      ctx.fillStyle = '#fdfdfb';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.284); ctx.fill();
      ctx.restore();
    }
    var back = pointAt(Math.max(0, state.runDist - state.cell * 0.72));
    drawLoco(back.x, back.y, back.a, state.cell * 0.8, { car: true });
    drawLoco(p.x, p.y, p.a, state.cell, {});
  }

  function drawParkedTrain(t) {
    var b = state.board;
    if (state.cleared && state.finalPos) {
      drawLoco(state.finalPos.x, state.finalPos.y, state.finalPos.a, state.cell, {});
      return;
    }
    var st = b.start;
    var x = state.ox + (st.c + 0.5) * state.cell;
    var y = state.oy + (st.r + 0.5) * state.cell;
    var ang = Math.atan2(C.DIRV[st.dir][0], C.DIRV[st.dir][1]);
    var bob = state.goalGlow > 0 ? Math.sin(t * 12) * state.cell * 0.012 : 0;
    drawLoco(x + C.DIRV[st.dir][1] * state.cell * 0.06, y + C.DIRV[st.dir][0] * state.cell * 0.06 + bob, ang, state.cell, {});
  }

  function drawGoalPulse(t) {
    if (state.goalGlow <= 0) return;
    var g = state.board.goal;
    var x = state.ox + (g.c + 0.5) * state.cell, y = state.oy + (g.r + 0.5) * state.cell;
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.goalGlow) * (0.4 + 0.25 * Math.sin(t * 8));
    ctx.strokeStyle = '#f2b544'; ctx.lineWidth = Math.max(2, state.cell * 0.05);
    ctx.beginPath(); ctx.arc(x, y, state.cell * (0.56 + 0.06 * Math.sin(t * 6)), 0, 6.284);
    ctx.stroke();
    ctx.restore();
  }

  function drawParticles() {
    for (var i = state.bursts.length - 1; i >= 0; i--) {
      var b = state.bursts[i];
      b.t += 0.016;
      var life = b.big ? 1.2 : 0.8;
      if (b.t > life) { state.bursts.splice(i, 1); continue; }
      var k = b.t / life;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      if (b.gold) {
        for (var s = 0; s < 7; s++) {
          var a = s / 7 * 6.284 + b.t * 2;
          var rr2 = state.cell * 0.1 + k * state.cell * 0.5;
          ctx.fillStyle = '#f7c34b';
          ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * rr2, b.y + Math.sin(a) * rr2, state.cell * 0.035 * (1 - k), 0, 6.284); ctx.fill();
        }
      } else if (b.big) {
        for (var s2 = 0; s2 < 18; s2++) {
          var a2 = s2 / 18 * 6.284;
          var d2 = k * state.cell * 1.1;
          ctx.fillStyle = s2 % 2 ? '#f2b544' : '#e4573d';
          ctx.beginPath(); ctx.arc(b.x + Math.cos(a2) * d2, b.y + Math.sin(a2) * d2, state.cell * 0.05 * (1 - k), 0, 6.284); ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  /* ---------------- 루프 ---------------- */
  var lastT = 0;
  function loop(now) {
    var dt = Math.min(0.05, (now - lastT) / 1000 || 0);
    lastT = now;
    if (!screens.game.classList.contains('is-active')) { requestAnimationFrame(loop); return; }
    if (state.speedFlash > 0) state.speedFlash -= dt;
    if (state.hint && state.hint.until && performance.now() > state.hint.until) state.hint = null;
    if (state.goalGlow > 0) state.goalGlow = Math.max(0, state.goalGlow - dt);
    // 타일 회전 애니메이션
    var b = state.board;
    if (b) {
      for (var k in b.tiles) {
        var tile = b.tiles[k];
        if (tile.ang != null) {
          if (tile.visAng == null) tile.visAng = tile.ang % 360;
          tile.visAng += (tile.ang - tile.visAng) * Math.min(1, dt * 14);
          if (Math.abs(tile.ang - tile.visAng) < 0.4) tile.visAng = tile.ang;
        }
      }
      // 자동 출발
      if (state.autoAt && performance.now() > state.autoAt && !state.running && !state.cleared) {
        state.autoAt = 0;
        startRun();
      }
      stepRun(dt);
      drawBoard(now / 1000);
    }
    requestAnimationFrame(loop);
  }

  /* ---------------- 홈 · 스테이지 화면 ---------------- */
  function maxStars(stage) {
    return 1 + ((stage.stars || []).length) + ((stage.bonus || []).length);
  }
  function maxTotalStars() {
    var n = 0;
    for (var i = 0; i < STAGES.length; i++) n += maxStars(STAGES[i]);
    return n;
  }
  function totalStars() {
    var n = 0;
    for (var k in save.stars) n += save.stars[k] || 0;
    return n;
  }
  function updateHome() {
    var next = Math.min(Math.max(1, save.unlocked), STAGES.length);
    $('#btn-play-note').textContent = '스테이지 ' + next;
    $('#btn-play-label').textContent = save.unlocked > 1 ? '이어서 하기' : '시작하기';
    $('#home-star-total').textContent = '★ ' + totalStars();
    $('#home-best').textContent = '최고 ' + save.best;
    $('#stages-star-total').textContent = '★ ' + totalStars() + ' / ' + maxTotalStars();
  }
  function buildStageGrid() {
    var grid = $('#stage-grid');
    grid.innerHTML = '';
    STAGES.forEach(function (st, i) {
      var locked = st.id > save.unlocked;
      var el = document.createElement('button');
      el.type = 'button';
      el.className = 'stage-card' + (locked ? ' locked' : '') + (st.id === save.unlocked ? ' current' : '') + ((save.stars[st.id] || 0) > 0 ? ' done' : '');
      el.setAttribute('data-id', String(st.id));
      el.setAttribute('role', 'gridcell');
      el.setAttribute('aria-label', st.id + '탄 ' + st.name + (locked ? ' 잠김' : ''));
      var stars = save.stars[st.id] || 0;
      var maxS = maxStars(st);
      el.innerHTML = '<span class="num">' + st.id + '</span>' +
        '<span class="nm">' + st.name + '</span>' +
        '<span class="st">' + (locked ? '잠김' : '★'.repeat(stars) + '☆'.repeat(Math.max(0, maxS - stars))) + '</span>';
      el.addEventListener('click', function () {
        Sound.ensure();
        if (locked) { Sound.deny(); return; }
        startStage(i);
      });
      grid.appendChild(el);
    });
  }

  /* ---------------- 이벤트 ---------------- */
  $('#btn-play').addEventListener('click', function () {
    Sound.ensure(); Sound.tone(660, 0.08, 'triangle', 0.07, 0, 880);
    startStage(Math.min(save.unlocked, STAGES.length) - 1);
  });
  $('#btn-stages').addEventListener('click', function () {
    Sound.ensure(); buildStageGrid(); updateHome(); show('stages');
  });
  $('#btn-endless').addEventListener('click', function () {
    Sound.ensure();
    state.endlessScore = 0; state.endlessStreak = 0;
    startEndless(1, (Date.now() % 100000) + 7);
  });
  $('#btn-stages-back').addEventListener('click', function () { show('home'); });
  $('#btn-game-back').addEventListener('click', function () {
    if (state.running) return;
    if (state.mode === 'endless') { show('home'); updateHome(); }
    else { buildStageGrid(); updateHome(); show('stages'); }
  });
  $('#btn-undo').addEventListener('click', undo);
  $('#btn-restart').addEventListener('click', restart);
  $('#btn-hint').addEventListener('click', hint);
  $('#btn-go').addEventListener('click', function () { Sound.ensure(); startRun(); });
  $('#btn-next').addEventListener('click', function () {
    $('#overlay-clear').hidden = true;
    if (state.mode === 'endless') {
      startEndless(state.endlessLevel + 1, state.endlessSeed + 977);
    } else {
      var id = state.board.stage.id;
      if (id >= STAGES.length) { buildStageGrid(); show('stages'); }
      else startStage(id);
    }
  });
  $('#btn-clear-replay').addEventListener('click', function () {
    $('#overlay-clear').hidden = true;
    restart();
  });
  $('#btn-clear-stages').addEventListener('click', function () {
    $('#overlay-clear').hidden = true;
    buildStageGrid(); updateHome(); show('stages');
  });
  $('#btn-help').addEventListener('click', function () { $('#overlay-help').hidden = false; });
  $('#btn-help-close').addEventListener('click', function () { $('#overlay-help').hidden = true; });
  $('#btn-help-ok').addEventListener('click', function () { $('#overlay-help').hidden = true; });
  function toggleSound() {
    save.sound = !save.sound;
    persist(); updateSoundIcons();
    if (save.sound) { Sound.ensure(); Sound.tone(880, 0.08, 'triangle', 0.08, 0); }
  }
  $('#btn-sound-home').addEventListener('click', toggleSound);
  $('#btn-sound-game').addEventListener('click', toggleSound);

  document.addEventListener('keydown', function (e) {
    if (!screens.game.classList.contains('is-active')) {
      if (e.key === 'Escape') { /* nothing */ }
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!$('#btn-go').disabled) { Sound.ensure(); startRun(); } }
    else if (e.key === 'r' || e.key === 'R') restart();
    else if (e.key === 'u' || e.key === 'U') undo();
    else if (e.key === 'h' || e.key === 'H') hint();
    else if (e.key === 'Escape') $('#btn-game-back').click();
  });

  // iOS 오디오 잠금 해제
  document.addEventListener('pointerdown', function once() {
    Sound.ensure();
    document.removeEventListener('pointerdown', once);
  }, { once: true });

  /* ---------------- 부트 ---------------- */
  updateSoundIcons();
  updateHome();
  state.mode = 'stage';
  state.board = C.buildBoard(STAGES[0]);
  resize();
  updateHud();
  setTip('');
  requestAnimationFrame(loop);

  /* 테스트용 훅 */
  window.__rail = {
    state: state,
    core: C,
    stages: STAGES,
    show: show,
    startStage: startStage,
    startEndless: startEndless,
    tap: function (r, c) { tapCell(r, c); },
    go: startRun,
    undo: undo,
    restart: restart,
    hint: hint,
    solveInstant: function () {
      var b = state.board;
      for (var k in b.tiles) {
        var t = b.tiles[k];
        if (t.ok >= 0 && C.isRotatable(t.t)) {
          t.rot = t.ok % (t.t === 'st' ? 2 : 4);
          t.ang = t.rot * 90 + (t.t === 'st' ? 0 : 0);
          t.visAng = t.ang;
        }
      }
      state.autoAt = 0;
      state.moves++;
      updateHud();
      checkConnection();
    },
    snapshot: function () {
      return {
        solved: !!C.route(state.board),
        running: state.running,
        cleared: state.cleared,
        moves: state.moves,
        collected: Object.keys(state.collected).length,
        mode: state.mode,
        route: (C.route(state.board) || []).length,
        dpr: window.devicePixelRatio || 1,
        errors: window.__railErrors.slice()
      };
    },
    metrics: function () {
      return {
        size: state.size, cell: state.cell, ox: state.ox, oy: state.oy,
        canvasW: canvas.width, canvasH: canvas.height,
        cssW: parseFloat(canvas.style.width),
        vw: window.innerWidth, vh: window.innerHeight,
        scrollW: document.documentElement.scrollWidth,
        scrollH: document.documentElement.scrollHeight
      };
    }
  };
})();
