/* =========================================================================
   컬러 파이프 잇기 · COLOR PIPE — 화면 · 입력 · 사운드 · 저장
   ========================================================================= */
(function () {
  'use strict';

  var Core = window.FlowCore;
  var PALETTE = Core.PALETTE;
  var Board = Core.Board;

  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  var SAVE_KEY = 'csjlabs.flowconnect.save.v1';
  var MAX_STAGE = 40;

  /* ------------------------------------------------------------- 저장 */
  function freshSave() {
    return { v: 1, stars: {}, best: {}, hintFree: {}, last: 1, daily: {}, mute: false, plays: 0 };
  }

  var save = freshSave();
  try {
    var raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      var o = JSON.parse(raw);
      if (o && typeof o === 'object') {
        save.stars = o.stars || {};
        save.best = o.best || {};
        save.hintFree = o.hintFree || {};
        save.last = o.last || 1;
        save.daily = o.daily || {};
        save.mute = !!o.mute;
        save.plays = o.plays || 0;
      }
    }
  } catch (e) { /* 저장소가 막힌 환경에서도 게임은 돈다 */ }

  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* noop */ }
  }

  /* ------------------------------------------------------------- 상태 */
  var state = {
    screen: 'home',
    mode: 'campaign',
    stage: null,
    board: null,
    drag: null,
    completeAt: 0,
    raf: 0,
    lastTs: 0,
    shake: 0,
    emptyPulse: 0,
    particles: [],
    blocked: 0,
    toastTimer: 0,
    cleared: false
  };

  var L = { w: 0, h: 0, dpr: 1, side: 0, x0: 0, y0: 0, pad: 0, cell: 0, gx: 0, gy: 0 };

  var cv, ctx, wrap;

  /* ------------------------------------------------------------- 사운드 */
  var Sound = {
    ctx: null,
    muted: save.mute,
    ensure: function () {
      if (this.muted) return;
      if (!this.ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try { this.ctx = new AC(); } catch (e) { return; }
      }
      if (this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) { /* noop */ } }
    },
    tone: function (freq, dur, type, gain, slide, delay) {
      if (this.muted) return;
      this.ensure();
      if (!this.ctx) return;
      var c = this.ctx;
      var t0 = c.currentTime + (delay || 0);
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain || 0.08, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    },
    blip: function (step) {
      var f = 430 + Math.min(10, step || 0) * 26;
      this.tone(f, 0.055, 'sine', 0.035, f * 1.04);
    },
    drop: function () { this.tone(720, 0.16, 'sine', 0.06, 240); },
    back: function () { this.tone(300, 0.07, 'sine', 0.035, 220); },
    connect: function () {
      var self = this;
      this.tone(640, 0.12, 'triangle', 0.07, 700);
      setTimeout(function () { self.tone(880, 0.16, 'sine', 0.06); }, 70);
    },
    error: function () { this.tone(180, 0.1, 'sine', 0.05, 130); },
    hint: function () {
      var self = this;
      this.tone(880, 0.1, 'sine', 0.05);
      setTimeout(function () { self.tone(1180, 0.14, 'sine', 0.045); }, 90);
    },
    clear: function () {
      var self = this;
      [523, 659, 784, 1047].forEach(function (f, i) {
        setTimeout(function () { self.tone(f, 0.24, 'triangle', 0.07, f * 1.01); }, i * 105);
      });
      setTimeout(function () { self.tone(1568, 0.5, 'sine', 0.05); }, 430);
    },
    tap: function () { this.tone(520, 0.06, 'sine', 0.04); }
  };

  /* ------------------------------------------------------------- 화면 */
  function showScreen(name) {
    ['home', 'stages', 'game'].forEach(function (k) {
      var el = $('#screen-' + k);
      if (el) el.classList.toggle('is-active', k === name);
    });
    state.screen = name;
    if (name !== 'game') {
      $('#modal-clear').hidden = true;
      state.completeAt = 0;
      state.drag = null;
    }
    if (name === 'game') {
      resizeCanvas();
      startLoop();
    } else {
      stopLoop();
    }
    if (name === 'stages') renderStages();
    if (name === 'home') renderHome();
  }

  function startLoop() {
    if (state.raf) return;
    state.lastTs = 0;
    state.raf = requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (state.raf) cancelAnimationFrame(state.raf);
    state.raf = 0;
  }

  function loop(ts) {
    state.raf = requestAnimationFrame(loop);
    var dt = state.lastTs ? Math.min(0.05, (ts - state.lastTs) / 1000) : 0.016;
    state.lastTs = ts;
    stepEffects(dt);
    draw(ts / 1000, dt);
  }

  function stepEffects(dt) {
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.6);
    if (state.emptyPulse > 0) state.emptyPulse = Math.max(0, state.emptyPulse - dt);
    if (state.blocked > 0) state.blocked = Math.max(0, state.blocked - dt * 3);
    var ps = state.particles;
    for (var i = ps.length - 1; i >= 0; i--) {
      var p = ps[i];
      p.life -= dt;
      if (p.life <= 0) { ps.splice(i, 1); continue; }
      p.vy += 620 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.99;
    }
  }

  /* ------------------------------------------------------------- 레이아웃 */
  function resizeCanvas() {
    if (!cv) return;
    wrap = wrap || $('#board-wrap');
    var w = wrap.clientWidth;
    var h = wrap.clientHeight;
    var dpr = clamp(window.devicePixelRatio || 1, 1, 3);
    cv.width = Math.max(1, Math.round(w * dpr));
    cv.height = Math.max(1, Math.round(h * dpr));
    L.w = w; L.h = h; L.dpr = dpr;
    var side = Math.min(w, h) - 4;
    if (side < 120) side = Math.min(w, h);
    L.side = side;
    L.x0 = (w - side) / 2;
    L.y0 = (h - side) / 2;
    L.pad = side * 0.045;
    var inner = side - L.pad * 2;
    var n = state.board ? state.board.n : 5;
    L.gx = L.x0 + L.pad;
    L.gy = L.y0 + L.pad;
    L.cell = inner / n;
  }

  function cellCenter(r, c) {
    return { x: L.gx + (c + 0.5) * L.cell, y: L.gy + (r + 0.5) * L.cell };
  }

  function cellAt(x, y) {
    if (!state.board || !L.cell) return null;
    var c = Math.floor((x - L.gx) / L.cell);
    var r = Math.floor((y - L.gy) / L.cell);
    if (r < 0 || c < 0 || r >= state.board.n || c >= state.board.n) return null;
    return { r: r, c: c };
  }

  /* ------------------------------------------------------------- 그리기 */
  function roundRect(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function tracePath(g, cells, dx, dy) {
    var n = state.board.n;
    g.beginPath();
    for (var i = 0; i < cells.length; i++) {
      var r = Math.floor(cells[i] / n), c = cells[i] % n;
      var pt = cellCenter(r, c);
      if (i === 0) g.moveTo(pt.x + dx, pt.y + dy);
      else g.lineTo(pt.x + dx, pt.y + dy);
    }
  }

  function draw(t, dt) {
    if (!ctx || !state.board) return;
    var g = ctx;
    g.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    g.clearRect(0, 0, L.w, L.h);

    var shakeX = 0;
    if (state.shake > 0) shakeX = Math.sin(t * 84) * state.shake * 5;
    g.save();
    g.translate(shakeX, 0);

    drawPanel(g, t);
    drawTiles(g, t);
    drawPaths(g, t);
    drawDots(g, t);
    drawEmptyPulse(g, t);
    drawParticles(g);
    drawHead(g, t);

    g.restore();
  }

  function drawPanel(g, t) {
    var x = L.x0, y = L.y0, s = L.side, r = Math.max(16, s * 0.055);
    g.save();
    g.shadowColor = 'rgba(171, 126, 74, 0.22)';
    g.shadowBlur = 26;
    g.shadowOffsetY = 12;
    roundRect(g, x, y, s, s, r);
    var grd = g.createLinearGradient(x, y, x, y + s);
    grd.addColorStop(0, '#fffdf7');
    grd.addColorStop(1, '#fff2dd');
    g.fillStyle = grd;
    g.fill();
    g.restore();

    g.save();
    roundRect(g, x + 0.5, y + 0.5, s - 1, s - 1, r);
    g.strokeStyle = 'rgba(233, 209, 176, 0.9)';
    g.lineWidth = 1.4;
    g.stroke();
    g.restore();

    /* 완성되면 보드가 은은하게 반짝 */
    if (state.completeAt) {
      var p = Math.min(1, (performance.now() - state.completeAt) / 1100);
      var sweep = (p * 1.4 - 0.2) * s;
      g.save();
      roundRect(g, x, y, s, s, r);
      g.clip();
      var sg = g.createLinearGradient(x + sweep - s * 0.3, y, x + sweep + s * 0.3, y + s);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,255,255,' + (0.55 * (1 - p)) + ')');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sg;
      g.fillRect(x, y, s, s);
      g.restore();
    }
  }

  function drawTiles(g) {
    var n = state.board.n;
    var inset = Math.max(1.2, L.cell * 0.045);
    var rr = L.cell * 0.22;
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        var x = L.gx + c * L.cell + inset;
        var y = L.gy + r * L.cell + inset;
        var w = L.cell - inset * 2;
        roundRect(g, x, y, w, w, rr);
        g.fillStyle = 'rgba(255,255,255,0.66)';
        g.fill();
        g.strokeStyle = 'rgba(231, 209, 180, 0.42)';
        g.lineWidth = 1;
        g.stroke();
      }
    }
  }

  function drawPaths(g, t) {
    var b = state.board;
    var wMain = L.cell * 0.56;
    for (var i = 0; i < b.k; i++) {
      var p = b.paths[i];
      if (!p || p.length < 2) continue;
      var col = PALETTE[i % PALETTE.length];

      g.save();
      g.lineJoin = 'round';
      g.lineCap = 'round';

      /* 바닥 그림자 */
      g.save();
      g.translate(0, Math.max(1.5, L.cell * 0.045));
      tracePath(g, p, 0, 0);
      g.strokeStyle = 'rgba(120, 86, 56, 0.13)';
      g.lineWidth = wMain;
      g.stroke();
      g.restore();

      /* 본체 */
      tracePath(g, p, 0, 0);
      g.strokeStyle = col.main;
      g.lineWidth = wMain;
      g.stroke();

      /* 테두리 톤 */
      tracePath(g, p, 0, 0);
      g.strokeStyle = 'rgba(255,255,255,0.28)';
      g.lineWidth = wMain * 0.96;
      g.stroke();

      /* 젤리 하이라이트 */
      var off = Math.max(1.2, L.cell * 0.075);
      tracePath(g, p, -off, -off);
      g.strokeStyle = 'rgba(255,255,255,0.5)';
      g.lineWidth = wMain * 0.24;
      g.stroke();
      g.restore();

      /* 물이 흐르는 점선 */
      g.save();
      g.lineJoin = 'round';
      g.lineCap = 'round';
      tracePath(g, p, 0, 0);
      g.setLineDash([L.cell * 0.10, L.cell * 0.62]);
      g.lineDashOffset = -t * L.cell * 0.42;
      g.strokeStyle = 'rgba(255,255,255,0.55)';
      g.lineWidth = Math.max(1.6, L.cell * 0.09);
      g.stroke();
      g.setLineDash([]);
      g.restore();
    }
  }

  function drawDots(g, t) {
    var b = state.board;
    var n = b.n;
    var doneMap = [];
    for (var di = 0; di < b.k; di++) {
      var dp = b.paths[di];
      if (!dp || dp.length < 2) { doneMap[di] = false; continue; }
      var da = b.cellOf(di, 'a'), db = b.cellOf(di, 'b');
      doneMap[di] = (dp[0] === da && dp[dp.length - 1] === db) ||
        (dp[0] === db && dp[dp.length - 1] === da);
    }
    for (var i = 0; i < b.k; i++) {
      var col = PALETTE[i % PALETTE.length];
      var done = doneMap[i];
      for (var side = 0; side < 2; side++) {
        var cell = b.cellOf(i, side === 0 ? 'a' : 'b');
        var r = Math.floor(cell / n), c = cell % n;
        var pt = cellCenter(r, c);
        var rad = L.cell * 0.3;

        /* 미완성 점은 은은하게 숨쉬는 링 */
        if (!done) {
          var pulse = 0.5 + 0.5 * Math.sin(t * 2.4 + i * 0.9);
          g.beginPath();
          g.arc(pt.x, pt.y, rad * (1.25 + pulse * 0.16), 0, Math.PI * 2);
          g.strokeStyle = hexA(col.main, 0.28 + pulse * 0.18);
          g.lineWidth = Math.max(1.5, L.cell * 0.055);
          g.stroke();
        }

        /* 소프트 헤일로 */
        g.beginPath();
        g.arc(pt.x, pt.y, rad * 1.16, 0, Math.PI * 2);
        g.fillStyle = hexA(col.light, 0.9);
        g.fill();

        /* 젤리 원 */
        var grd = g.createRadialGradient(pt.x - rad * 0.34, pt.y - rad * 0.4, rad * 0.1,
          pt.x, pt.y, rad * 1.02);
        grd.addColorStop(0, '#ffffff');
        grd.addColorStop(0.28, col.main);
        grd.addColorStop(1, col.deep);
        g.beginPath();
        g.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
        g.fillStyle = grd;
        g.fill();
        g.strokeStyle = hexA(col.deep, 0.55);
        g.lineWidth = Math.max(1, L.cell * 0.02);
        g.stroke();

        /* 반짝임 */
        g.beginPath();
        g.ellipse(pt.x - rad * 0.32, pt.y - rad * 0.38, rad * 0.3, rad * 0.2, -0.6, 0, Math.PI * 2);
        g.fillStyle = 'rgba(255,255,255,0.85)';
        g.fill();
      }
    }
  }

  function drawEmptyPulse(g, t) {    if (state.emptyPulse <= 0 || !state.board) return;
    var b = state.board, n = b.n;
    var k = clamp(state.emptyPulse / 2.4, 0, 1);
    var pulse = 0.45 + 0.55 * Math.abs(Math.sin(t * 5));
    for (var cell = 0; cell < b.owner.length; cell++) {
      if (b.owner[cell] >= 0) continue;
      var r = Math.floor(cell / n), c = cell % n;
      var inset = L.cell * 0.13;
      roundRect(g, L.gx + c * L.cell + inset, L.gy + r * L.cell + inset,
        L.cell - inset * 2, L.cell - inset * 2, L.cell * 0.2);
      g.strokeStyle = 'rgba(240, 150, 80,' + (0.7 * pulse * k) + ')';
      g.lineWidth = Math.max(2, L.cell * 0.06);
      g.stroke();
    }
  }

  function drawParticles(g) {
    for (var i = 0; i < state.particles.length; i++) {
      var p = state.particles[i];
      var a = clamp(p.life / p.max, 0, 1);
      g.beginPath();
      g.arc(p.x, p.y, p.r * (0.5 + a * 0.6), 0, Math.PI * 2);
      g.fillStyle = hexA(p.color, a * 0.9);
      g.fill();
      g.beginPath();
      g.arc(p.x - p.r * 0.25, p.y - p.r * 0.3, p.r * 0.26, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255,255,255,' + (a * 0.8) + ')';
      g.fill();
    }
  }

  function drawHead(g, t) {
    var d = state.drag;
    if (!d || !state.board) return;
    var st = state.board.stroke;
    if (!st) return;
    var n = state.board.n;
    var r = Math.floor(st.head / n), c = st.head % n;
    var pt = cellCenter(r, c);
    var col = PALETTE[st.color % PALETTE.length];
    var pulse = 0.5 + 0.5 * Math.sin(t * 9);
    g.beginPath();
    g.arc(pt.x, pt.y, L.cell * (0.2 + pulse * 0.06), 0, Math.PI * 2);
    g.fillStyle = hexA(col.main, 0.35);
    g.fill();
    g.beginPath();
    g.arc(pt.x, pt.y, L.cell * 0.12, 0, Math.PI * 2);
    g.fillStyle = col.deep;
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = Math.max(1.4, L.cell * 0.03);
    g.stroke();
  }

  function hexA(hex, a) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* ------------------------------------------------------------- 파티클 */
  function spawnBurst(r, c, color, count) {
    var pt = cellCenter(r, c);
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var sp = 40 + Math.random() * 150;
      var life = 0.5 + Math.random() * 0.55;
      state.particles.push({
        x: pt.x, y: pt.y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - 90,
        r: L.cell * (0.045 + Math.random() * 0.05),
        life: life, max: life, color: color
      });
    }
  }

  function celebrate() {
    var b = state.board;
    for (var i = 0; i < b.k; i++) {
      var col = PALETTE[i % PALETTE.length];
      ['a', 'b'].forEach(function (side) {
        var cell = b.cellOf(i, side);
        spawnBurst(Math.floor(cell / b.n), cell % b.n, col.main, 14);
      });
    }
    /* 보드 가운데서도 한 번 */
    for (var j = 0; j < 18; j++) {
      var ang = Math.random() * Math.PI * 2;
      var sp = 90 + Math.random() * 190;
      state.particles.push({
        x: L.gx + L.side * 0.5 - L.pad, y: L.gy + L.side * 0.5 - L.pad,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 120,
        r: L.cell * (0.04 + Math.random() * 0.05),
        life: 0.9, max: 0.9, color: PALETTE[j % PALETTE.length].main
      });
    }
  }

  /* ------------------------------------------------------------- 입력 */
  function pointerPos(e) {
    var rect = cv.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function onDown(e) {
    if (state.screen !== 'game' || !state.board) return;
    if (!$('#modal-clear').hidden) return;
    if (state.completeAt) return;
    var pos = pointerPos(e);
    var cell = cellAt(pos.x, pos.y);
    if (!cell) return;
    Sound.ensure();
    var color = state.board.begin(cell.r, cell.c);
    if (color < 0) return;
    e.preventDefault();
    state.drag = { id: e.pointerId, last: [cell.r, cell.c], color: color, steps: 0 };
    state.completeAt = 0;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    Sound.tap();
  }

  function onMove(e) {
    var d = state.drag;
    if (!d || d.id !== e.pointerId || !state.board) return;
    var pos = pointerPos(e);
    var cell = cellAt(pos.x, pos.y);
    if (!cell) return;
    e.preventDefault();
    walkTo(cell.r, cell.c);
  }

  function walkTo(tr, tc) {
    var d = state.drag;
    if (!d) return;
    var guard = 0;
    while ((d.last[0] !== tr || d.last[1] !== tc) && guard++ < 64) {
      var cr = d.last[0], cc = d.last[1];
      var dr = tr - cr, dc = tc - cc;
      var nr = cr, nc = cc;
      if (Math.abs(dr) >= Math.abs(dc)) {
        if (dr !== 0) nr = cr + (dr > 0 ? 1 : -1);
        else nc = cc + (dc > 0 ? 1 : -1);
      } else {
        nc = cc + (dc > 0 ? 1 : -1);
      }
      var res = state.board.step(nr, nc);
      if (!res.ok) {
        onBlocked(res);
        break;
      }
      d.last = [nr, nc];
      d.steps++;
      if (res.kind === 'finish') {
        var col = PALETTE[state.board.stroke.color % PALETTE.length];
        spawnBurst(nr, nc, col.main, 8);
        Sound.connect();
        updateHud();
        endStroke();
        return;
      }
      if (res.kind === 'extend') Sound.blip(d.steps);
      else if (res.kind === 'trim') Sound.tone(520, 0.06, 'sine', 0.04, 420);
      else if (res.kind === 'back') Sound.back();
    }
    updateHud();
  }

  function onBlocked(res) {
    if (res.reason === 'other-dot') {
      state.shake = 0.25;
      state.blocked = 1;
      showToast('그 점은 다른 색이에요', true, 900);
      Sound.error();
    } else if (res.reason === 'self') {
      state.shake = 0.18;
      Sound.error();
    }
  }

  function onUp(e) {
    var d = state.drag;
    if (!d) return;
    endStroke();
    if (e && e.pointerId !== undefined) {
      try { cv.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
    }
  }

  function endStroke() {
    if (!state.drag) return;
    state.drag = null;
    var res = state.board.end();
    updateHud();
    if (!res.changed) return;
    checkAfterStroke();
  }

  /* ------------------------------------------------------------- HUD */
  function updateHud() {
    if (!state.board) return;
    var st = state.board.status();
    var pill = $('#goal-pill');
    if (pill) {
      pill.textContent = st.filled + ' / ' + st.cells;
      pill.classList.toggle('is-full', st.filled === st.cells);
    }
    var tip = $('#board-tip');
    if (tip) {
      tip.textContent = st.empty === 0 ? '보드 완성! 퍼펙트 ★★★' : '빈 칸 ' + st.empty + '개 남음';
      tip.classList.toggle('is-full', st.empty === 0);
    }
  }

  function checkAfterStroke() {
    var st = state.board.status();
    updateHud();
    if (st.complete) { onClear(); return; }
    if (st.allConnected && !st.full) {
      state.emptyPulse = 2.4;
      showToast('빈 칸을 모두 채워야 완성! ' + st.empty + '칸 남았어요', true, 2100);
      Sound.error();
    }
  }

  function showToast(msg, warn, ms) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle('is-warn', !!warn);
    el.classList.add('is-show');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, ms || 1800);
  }

  /* ------------------------------------------------------------- 클리어 */
  function onClear() {
    if (state.completeAt) return;
    state.completeAt = performance.now();
    state.drag = null;
    state.board.end();
    celebrate();
    Sound.clear();
    updateHud();
    setTimeout(showClear, 950);
  }

  function nextStageId() {
    var id = state.stage.id;
    return id >= MAX_STAGE ? 1 : id + 1;
  }

  function showClear() {
    if (state.screen !== 'game') return;
    var b = state.board;
    var st = b.status();
    var title = $('#clear-title');
    var sub = $('#clear-sub');
    var stars = $$('#clear-stars .star');
    stars.forEach(function (s) { s.classList.remove('on'); });

    if (state.mode === 'campaign') {
      var id = state.stage.id;
      save.stars[id] = 3;
      if (!b.hintUsed) save.hintFree[id] = true;
      if (!save.best[id] || b.moves < save.best[id]) save.best[id] = b.moves;
      save.plays = (save.plays || 0) + 1;
      save.last = id;
      persist();
      title.textContent = '퍼펙트!';
      sub.textContent = b.moves + '수 만에 완성 · 빈 칸 0' + (b.hintUsed ? ' · 힌트 ' + b.hintUsed + '회' : '');
      $('#btn-next').querySelector('.btn__label').textContent = id >= MAX_STAGE ? '1탄부터 다시' : '다음 스테이지';
      $('#btn-next').dataset.next = String(nextStageId());
    } else if (state.mode === 'custom') {
      title.textContent = '완성!';
      sub.textContent = b.moves + '수 · 빈 칸 0';
      $('#btn-next').querySelector('.btn__label').textContent = '닫기';
      $('#btn-next').dataset.next = 'close';
    } else {
      save.daily[Core.todayKey()] = true;
      persist();
      title.textContent = '오늘의 퍼즐 완료!';
      sub.textContent = b.moves + '수 만에 완성 · 내일 또 새 퍼즐이 와요';
      $('#btn-next').querySelector('.btn__label').textContent = '홈으로';
      $('#btn-next').dataset.next = 'home';
    }
    void st;
    $('#modal-clear').hidden = false;
    requestAnimationFrame(function () {
      stars.forEach(function (s, i) { setTimeout(function () { s.classList.add('on'); }, 80 + i * 130); });
      Sound.tone(1200, 0.12, 'sine', 0.03);
    });
  }

  function closeClear() {
    $('#modal-clear').hidden = true;
    state.completeAt = 0;
    state.particles.length = 0;
  }

  /* ------------------------------------------------------------- 스테이지 */
  function stageById(id) {
    var list = window.FLOW_STAGES || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function startStage(id, silent) {
    var stage = stageById(id);
    if (!stage) return false;
    closeClear();
    state.mode = 'campaign';
    state.stage = stage;
    state.board = new Board(stage);
    state.particles.length = 0;
    state.emptyPulse = 0;
    state.completeAt = 0;
    state.drag = null;
    save.last = id;
    persist();
    $('#stage-name').textContent = '스테이지 ' + id;
    $('#stage-size').textContent = stage.size + ' × ' + stage.size;
    showScreen('game');
    resizeCanvas();
    updateHud();
    if (!silent) Sound.drop();
    return true;
  }

  function startDaily(dateStr) {
    var pool = window.FLOW_DAILY || [];
    if (!pool.length) return false;
    var key = dateStr || Core.todayKey();
    var stage = pool[Core.dailyIndex(key, pool.length)];
    closeClear();
    state.mode = 'daily';
    state.stage = stage;
    state.board = new Board(stage);
    state.particles.length = 0;
    state.emptyPulse = 0;
    state.completeAt = 0;
    state.drag = null;
    $('#stage-name').textContent = '오늘의 퍼즐';
    $('#stage-size').textContent = stage.size + ' × ' + stage.size + ' · ' + key.slice(4, 6) + '/' + key.slice(6, 8);
    showScreen('game');
    resizeCanvas();
    updateHud();
    Sound.drop();
    return true;
  }

  function startCustom(stage) {
    closeClear();
    state.mode = 'custom';
    state.stage = stage;
    state.board = new Board(stage);
    state.particles.length = 0;
    state.emptyPulse = 0;
    state.completeAt = 0;
    state.drag = null;
    $('#stage-name').textContent = '테스트 보드';
    $('#stage-size').textContent = stage.size + ' × ' + stage.size;
    showScreen('game');
    resizeCanvas();
    updateHud();
    return true;
  }

  function stageUnlocked(id) {
    if (id <= 1) return true;
    return !!save.stars[id - 1];
  }

  function renderStages() {
    var host = $('#stage-list');
    if (!host) return;
    var groups = [
      { size: 5, title: '5 × 5', sub: '입문 — 손끝이 익숙해지는 판' },
      { size: 6, title: '6 × 6', sub: '기본 — 꺾이는 길이 늘어나요' },
      { size: 7, title: '7 × 7', sub: '도전 — 색이 많아지고 엉켜요' },
      { size: 8, title: '8 × 8', sub: '달인 — 보드를 통째로 채우는 판' }
    ];
    var list = window.FLOW_STAGES || [];
    var html = '';
    groups.forEach(function (grp) {
      var items = list.filter(function (s) { return s.size === grp.size; });
      if (!items.length) return;
      html += '<div class="stage-group"><div class="stage-group__head">' +
        '<span class="stage-group__title">' + grp.title + '</span>' +
        '<span class="stage-group__sub">' + grp.sub + '</span></div><div class="stage-grid">';
      items.forEach(function (s) {
        var done = !!save.stars[s.id];
        var unlocked = stageUnlocked(s.id);
        var cls = 'stage-btn' + (done ? ' is-done' : '') + (unlocked ? '' : ' is-locked') +
          (save.last === s.id ? ' is-current' : '');
        html += '<button class="' + cls + '" type="button" data-stage="' + s.id + '"' +
          (unlocked ? '' : ' disabled') + ' aria-label="스테이지 ' + s.id + (done ? ' 완료' : '') + '">' +
          '<span class="stage-btn__no">' + s.id + '</span>' +
          (done ? '<span class="stage-btn__stars">★★★</span>' :
            (unlocked ? '<span class="stage-btn__stars"><span class="dim">···</span></span>' :
              '<span class="stage-btn__lock">🔒</span>')) +
          '</button>';
      });
      html += '</div></div>';
    });
    host.innerHTML = html;
    var cur = host.querySelector('.is-current');
    if (cur) {
      requestAnimationFrame(function () {
        host.scrollTop = Math.max(0, cur.offsetTop - host.clientHeight * 0.42);
      });
    }
    var total = 0;
    Object.keys(save.stars).forEach(function (k) { total += save.stars[k] || 0; });
    $('#stage-stars').textContent = '★ ' + total + ' / ' + (MAX_STAGE * 3);
  }

  function renderHome() {
    var cleared = Object.keys(save.stars).length;
    var last = stageById(save.last) ? save.last : 1;
    var sub = $('#play-sub');
    if (sub) sub.textContent = cleared ? '이어서 · 스테이지 ' + last : '스테이지 1';
    var total = 0;
    Object.keys(save.stars).forEach(function (k) { total += save.stars[k] || 0; });
    if ($('#star-count')) $('#star-count').textContent = '★ ' + total;
    var daily = $('#daily-state');
    if (daily) {
      daily.textContent = save.daily[Core.todayKey()] ? '완료 ✓' : 'NEW';
      daily.style.color = save.daily[Core.todayKey()] ? '#2fae74' : '';
    }
  }

  /* ------------------------------------------------------------- 버튼 */
  function bind() {
    $('#btn-play').addEventListener('click', function () {
      Sound.ensure();
      startStage(stageById(save.last) ? save.last : 1);
    });
    $('#btn-stages').addEventListener('click', function () { showScreen('stages'); });
    $('#btn-daily').addEventListener('click', function () { Sound.ensure(); startDaily(); });
    $('#btn-back-home').addEventListener('click', function () { showScreen('home'); });
    $('#btn-back-stages').addEventListener('click', function () {
      if (state.mode === 'daily') { showScreen('home'); return; }
      showScreen('stages');
    });

    $('#stage-list').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.stage-btn') : null;
      if (!btn || btn.disabled) return;
      var id = parseInt(btn.dataset.stage, 10);
      if (id) { Sound.ensure(); startStage(id); }
    });

    $('#btn-undo').addEventListener('click', function () {
      if (!state.board) return;
      if (state.completeAt) return;
      if (state.board.undo()) { Sound.back(); updateHud(); }
      else showToast('되돌릴 수 없어요', false, 1200);
    });

    $('#btn-reset').addEventListener('click', function () {
      if (!state.board || state.completeAt) return;
      if (state.board.reset()) { Sound.tone(360, 0.16, 'sine', 0.05, 520); updateHud(); }
    });

    $('#btn-hint').addEventListener('click', function () {
      if (!state.board || state.completeAt) return;
      Sound.ensure();
      var idx = state.board.hint();
      if (idx < 0) { showToast('이미 완성됐어요!', false, 1200); return; }
      var col = PALETTE[idx % PALETTE.length];
      Sound.hint();
      showToast('힌트! ' + col.name + ' 파이프를 이어 줬어요', false, 1600);
      updateHud();
      if (state.board.status().complete) onClear();
    });

    $('#btn-next').addEventListener('click', function () {
      var next = this.dataset.next;
      closeClear();
      if (next === 'home') {
        showScreen('home');
        return;
      }
      if (next === 'close') return;
      var id = parseInt(next, 10);
      startStage(id || 1);
    });
    $('#btn-retry').addEventListener('click', function () {
      var mode = state.mode;
      closeClear();
      if (mode === 'daily') startDaily();
      else startStage(state.stage.id);
    });
    $('#btn-clear-list').addEventListener('click', function () {
      closeClear();
      if (state.mode === 'daily') showScreen('home');
      else showScreen('stages');
    });

    $('#btn-how').addEventListener('click', function () { $('#modal-how').hidden = false; });
    $('#btn-how-close').addEventListener('click', function () { $('#modal-how').hidden = true; });
    $('#btn-how-ok').addEventListener('click', function () { $('#modal-how').hidden = true; });
    $('#modal-how').addEventListener('click', function (e) {
      if (e.target === this) this.hidden = true;
    });

    [$('#btn-mute'), $('#btn-mute2')].forEach(function (b) {
      b.addEventListener('click', function () {
        save.mute = !save.mute;
        Sound.muted = save.mute;
        persist();
        syncMute();
        if (!save.mute) Sound.tap();
      });
    });

    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    window.addEventListener('resize', function () {
      resizeCanvas();
      if (state.screen !== 'game') return;
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(resizeCanvas, 220);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && state.drag) endStroke();
    });
  }

  function syncMute() {
    [$('#btn-mute'), $('#btn-mute2')].forEach(function (b) {
      b.classList.toggle('is-muted', !!save.mute);
      b.setAttribute('aria-label', save.mute ? '소리 켜기' : '소리 끄기');
    });
  }

  /* ------------------------------------------------------------- 테스트 API */
  function layoutReport() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var violations = [];
    var sel = ['.home-top', '.hero', '.menu', '.home-foot', '.bar', '.stage-list',
      '.board-wrap', '.tools', '.title', '.btn', '.tool', '.icon-btn', '.stage-btn'];
    sel.forEach(function (s) {
      var els = $$(s);
      els.forEach(function (el) {
        var r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return;
        if (s === '.stage-btn') {
          /* 스테이지 목록은 세로 스크롤 영역 — 가로 넘침만 본다 */
          var list = $('.stage-list');
          var lr = list ? list.getBoundingClientRect() : null;
          if (lr && (r.left < lr.left - 1 || r.right > lr.right + 1)) {
            violations.push(s + ' 가로 넘침');
          }
          return;
        }
        if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) {
          violations.push(s + ' 넘침 ' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' +
            Math.round(r.width) + '×' + Math.round(r.height));
        }
      });
    });
    var doc = document.scrollingElement || document.documentElement;
    if (doc.scrollWidth > vw + 1) violations.push('가로 스크롤 ' + doc.scrollWidth + '>' + vw);
    var bw = $('#board-wrap').getBoundingClientRect();
    var rectOf = function (s) {
      var el = document.querySelector(s);
      if (!el) return null;
      var r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom,
        width: r.width, height: r.height };
    };
    return {
      viewport: [vw, vh],
      violations: violations.slice(0, 8),
      boardWrap: [Math.round(bw.width), Math.round(bw.height)],
      canvas: [cv.clientWidth, cv.clientHeight],
      cell: Math.round(L.cell * 10) / 10,
      side: Math.round(L.side * 10) / 10,
      pad: Math.round(L.pad * 10) / 10,
      n: state.board ? state.board.n : 0,
      stageButtons: $$('.stage-btn').length,
      rects: {
        bar: rectOf('.bar--game'),
        board: rectOf('#board'),
        tip: rectOf('#board-tip'),
        tools: rectOf('.tools')
      }
    };
  }

  function boardData() {
    if (!state.board) return null;
    var b = state.board;
    return {
      mode: state.mode,
      id: state.stage.id,
      size: b.n,
      paths: b.paths.map(function (p) { return p ? p.slice() : null; }),
      status: b.status(),
      moves: b.moves,
      hintUsed: b.hintUsed,
      colors: state.stage.colors.map(function (c) { return { a: c.a, b: c.b, path: c.path }; })
    };
  }

  window.FLOW_TEST = {
    startStage: function (id) { return startStage(id, true); },
    startCustom: function (stage) { return startCustom(stage); },
    canvasRect: function () {
      var r = cv.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    },
    startDaily: function (date) { return startDaily(date); },
    board: boardData,
    layout: layoutReport,
    home: function () { showScreen('home'); },
    stages: function () { showScreen('stages'); },
    cellCenter: function (r, c) { var p = cellCenter(r, c); return { x: p.x, y: p.y }; },
    cellOf: function (color, which) {
      if (!state.board) return null;
      var cell = state.board.cellOf(color, which);
      return { r: Math.floor(cell / state.board.n), c: cell % state.board.n };
    },
    stageList: function () {
      return (window.FLOW_STAGES || []).map(function (s) {
        return { id: s.id, size: s.size, colors: s.colors.length };
      });
    },
    dailyInfo: function () {
      return { key: Core.todayKey(), index: Core.dailyIndex(Core.todayKey(), (window.FLOW_DAILY || []).length) };
    },
    solutionPaths: function (id) {
      var s = stageById(id);
      return s ? s.colors.map(function (c) { return c.path; }) : null;
    },
    toast: function () {
      var el = $('#toast');
      return el.classList.contains('is-show') ? el.textContent : '';
    },
    clearShown: function () { return !$('#modal-clear').hidden; },
    setMute: function (v) { save.mute = !!v; Sound.muted = !!v; persist(); syncMute(); },
    save: function () { return JSON.parse(JSON.stringify(save)); }
  };

  /* ------------------------------------------------------------- 시작 */
  function init() {
    cv = $('#board');
    ctx = cv.getContext('2d');
    bind();
    syncMute();
    renderHome();
    resizeCanvas();
    showScreen('home');
    /* 첫 터치에 오디오 잠금 해제 */
    var unlock = function () { Sound.ensure(); document.removeEventListener('pointerdown', unlock); };
    document.addEventListener('pointerdown', unlock);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
