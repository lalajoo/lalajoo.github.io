/* ⛳ 미니 골프 아일랜드 — 화면·입력·사운드·UI */
(function () {
  'use strict';

  var MG = window.MG, HOLES = window.MG_HOLES;
  var W = MG.W, H = MG.H, TAU = Math.PI * 2;
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  var save = MG.loadSave();
  var canvas = $('#course');
  var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;

  var state = {
    screen: 'home',
    hole: null, world: null,
    rolling: false, canShoot: false,
    aiming: false, aim: null, demoAim: null,
    acc: 0, visualT: 0, lastTs: 0,
    resultApplied: false, lastResult: null, resultTimer: null,
    hintTimer: null, toastTimer: null, introTimer: null,
    scale: 1, cw: 0, ch: 0
  };

  var fx = [];

  // ================================================================ 사운드
  var Sound = (function () {
    var ac = null, master = null, noiseBuf = null;
    var muted = !save.sound;

    function ensure() {
      if (ac) { if (ac.state === 'suspended') ac.resume(); return ac; }
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      try { ac = new C(); } catch (e) { return null; }
      master = ac.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ac.destination);
      var n = Math.floor(ac.sampleRate * 1.1);
      noiseBuf = ac.createBuffer(1, n, ac.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      return ac;
    }

    function tone(freq, dur, type, vol, slideTo, delay) {
      if (muted) return;
      var c = ensure(); if (!c) return;
      var t0 = c.currentTime + (delay || 0);
      var o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, vol || 0.18), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.03);
    }

    function noise(dur, vol, freq, delay) {
      if (muted) return;
      var c = ensure(); if (!c) return;
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource(); src.buffer = noiseBuf;
      var f = c.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(freq || 1600, t0);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, vol || 0.18), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.03);
    }

    return {
      unlock: function () { ensure(); },
      setMuted: function (m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; },
      shot: function (p) {
        tone(660 + p * 120, 0.09, 'sine', 0.2, 190);
        noise(0.05, 0.09, 3200);
        tone(1400, 0.025, 'triangle', 0.06, 900);
      },
      wall: function (v) { tone(150 + Math.min(90, v * 0.05), 0.06, 'triangle', Math.min(0.2, 0.05 + v / 4000), 105); },
      sand: function () { noise(0.2, 0.14, 700); },
      water: function () { noise(0.42, 0.24, 1500); tone(540, 0.32, 'sine', 0.13, 110); },
      boost: function () { tone(300, 0.1, 'square', 0.07, 780); tone(780, 0.16, 'sine', 0.1, 1240, 0.05); },
      portal: function () { tone(420, 0.15, 'sine', 0.11, 920); tone(920, 0.17, 'sine', 0.08, 520, 0.08); },
      mill: function () { tone(230, 0.07, 'square', 0.05, 170); },
      cup: function () {
        for (var i = 0; i < 5; i++) tone(720 + i * 95, 0.05, 'triangle', 0.1, null, i * 0.055);
        tone(1320, 0.42, 'sine', 0.16, 860, 0.3);
      },
      fanfare: function (big) {
        var notes = big ? [523, 659, 784, 1046, 1318] : [523, 659, 784, 1046];
        for (var i = 0; i < notes.length; i++) tone(notes[i], 0.34, 'triangle', 0.12, null, i * 0.1);
      },
      coin: function () { tone(980, 0.07, 'triangle', 0.1); tone(1320, 0.12, 'triangle', 0.09, null, 0.07); },
      click: function () { tone(520, 0.045, 'sine', 0.05); }
    };
  })();

  // ================================================================ 유틸
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function hash(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function toast(msg, ms, quiet) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { el.classList.remove('show'); }, ms || 1700);
    if (!quiet) Sound.click();
  }

  function hint(msg) {
    var el = $('#hint-pill');
    if (!el) return;
    el.textContent = msg || '';
    clearTimeout(state.hintTimer);
    if (msg) state.hintTimer = setTimeout(function () { el.textContent = ''; }, 4200);
  }

  function updateSoundIcons() {
    var icon = save.sound ? '🔊' : '🔇';
    $$('[data-sound-icon]').forEach(function (n) { n.textContent = icon; });
    Sound.setMuted(!save.sound);
  }

  function toggleSound() {
    save.sound = !save.sound;
    MG.writeSave(save);
    updateSoundIcons();
    if (save.sound) { Sound.unlock(); Sound.click(); }
  }

  function updateCoins() {
    var home = $('#home-coins'), map = $('#map-coins'), shop = $('#shop-coins');
    if (home) home.textContent = '🪙 ' + save.coins;
    if (map) map.textContent = save.coins;
    if (shop) shop.textContent = save.coins;
  }

  function refreshHome() {
    var stars = MG.totalStars(save);
    var cleared = MG.clearedCount(save);
    var hs = $('#home-stars');
    if (hs) hs.textContent = '★ ' + stars + ' / 90';
    var next = MG.nextHole(save);
    var label = $('#play-label'), hintEl = $('#play-hint');
    if (label) label.textContent = cleared > 0 ? '이어서 플레이' : '플레이';
    if (hintEl) hintEl.textContent = cleared >= 30 ? '30홀 모두 클리어!' : next + '번 홀부터';
    updateCoins();
    updateSoundIcons();
  }

  // ================================================================ 화면
  function showScreen(name) {
    state.screen = name;
    $$('.screen').forEach(function (s) { s.classList.remove('active'); });
    var el = $('#screen-' + name);
    if (el) el.classList.add('active');
    if (name === 'home') refreshHome();
    if (name === 'map') buildMap();
    if (name === 'play') { setTimeout(fitCanvas, 0); setTimeout(fitCanvas, 60); }
  }

  function fitCanvas() {
    if (!canvas || state.screen !== 'play') return;
    var wrap = $('#stage-wrap');
    if (!wrap) return;
    var r = wrap.getBoundingClientRect();
    var cs = window.getComputedStyle(wrap);
    var padX = parseFloat(cs.paddingLeft || 0) + parseFloat(cs.paddingRight || 0);
    var availW = Math.max(100, r.width - padX);
    var availH = Math.max(100, r.height - parseFloat(cs.paddingTop || 0) - parseFloat(cs.paddingBottom || 0));
    if (availW < 10 || availH < 10) return;
    var s = Math.min(availW / W, availH / H);
    var cw = Math.max(120, Math.floor(W * s));
    var ch = Math.max(180, Math.floor(H * s));
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    var dpr = Math.min(2.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    state.scale = s; state.cw = cw; state.ch = ch;
  }

  // ================================================================ 파티클
  function addRing(x, y, color, max) {
    fx.push({ k: 'ring', x: x, y: y, r: 3, life: 0, max: max || 0.55, color: color });
  }
  function addBits(x, y, color, n, spd) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, v = spd * (0.4 + Math.random() * 0.8);
      fx.push({ k: 'bit', x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 0, max: 0.55 + Math.random() * 0.4, color: color, size: 1.4 + Math.random() * 2 });
    }
  }
  function addConfetti(x, y, n) {
    var cols = ['#ff6f5e', '#ffc94d', '#7ee0a8', '#5ec8ea', '#ffffff'];
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      var v = 90 + Math.random() * 190;
      fx.push({
        k: 'conf', x: x + (Math.random() - 0.5) * 30, y: y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0, max: 1.4 + Math.random() * 0.9,
        color: cols[i % cols.length], size: 2.5 + Math.random() * 2.5,
        rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12
      });
    }
  }
  function updateFx(dt) {
    for (var i = fx.length - 1; i >= 0; i--) {
      var p = fx[i];
      p.life += dt;
      if (p.k === 'ring') { p.r += dt * 110; }
      else if (p.k === 'bit') { p.vy += 210 * dt; p.vx *= 0.98; p.x += p.vx * dt; p.y += p.vy * dt; }
      else if (p.k === 'conf') { p.vy += 150 * dt; p.vx *= 0.99; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; }
      if (p.life > p.max) fx.splice(i, 1);
    }
    if (state.visualT > 1e7) state.visualT = 0;
  }
  function drawFx(c) {
    for (var i = 0; i < fx.length; i++) {
      var p = fx[i], a = Math.max(0, 1 - p.life / p.max);
      c.save();
      c.globalAlpha = a;
      if (p.k === 'ring') {
        c.strokeStyle = p.color; c.lineWidth = 2;
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.stroke();
      } else if (p.k === 'bit') {
        c.fillStyle = p.color;
        c.beginPath(); c.arc(p.x, p.y, p.size, 0, TAU); c.fill();
      } else {
        c.translate(p.x, p.y); c.rotate(p.rot);
        c.fillStyle = p.color; c.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
      }
      c.restore();
    }
  }

  // ================================================================ 그리기
  function drawSea(c, vt) {
    var g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#7ee3e9');
    g.addColorStop(0.45, '#3cc6d4');
    g.addColorStop(1, '#0f88ad');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);

    c.save();
    c.strokeStyle = 'rgba(255,255,255,.2)';
    c.lineWidth = 2;
    c.lineCap = 'round';
    for (var i = 0; i < 8; i++) {
      var y = 18 + i * 62;
      var off = (vt * 18 + i * 37) % 80;
      c.beginPath();
      for (var x = -60; x < W + 60; x += 40) {
        c.moveTo(x + off, y);
        c.quadraticCurveTo(x + off + 10, y - 5, x + off + 21, y);
      }
      c.stroke();
    }
    c.restore();
  }

  function drawIsland(c, hole) {
    var wob = Math.sin(hole.id * 1.9) * 2;

    c.save();
    c.shadowColor = 'rgba(5,66,84,.4)';
    c.shadowBlur = 16;
    c.shadowOffsetY = 7;
    rr(c, 3, 3, W - 6, H - 6, 30);
    c.fillStyle = '#f3e2b8';
    c.fill();
    c.restore();

    c.save();
    rr(c, 3, 3, W - 6, H - 6, 30);
    c.clip();
    var sg = c.createLinearGradient(0, 0, 0, H);
    sg.addColorStop(0, '#fcf2d6');
    sg.addColorStop(0.5, '#f7e8c4');
    sg.addColorStop(1, '#eed7a2');
    c.fillStyle = sg;
    c.fillRect(0, 0, W, H);
    for (var i = 0; i < 110; i++) {
      var sx = hash(i + hole.id * 5) * W, sy = hash(i + 91 + hole.id * 5) * H;
      c.fillStyle = 'rgba(209,184,132,.45)';
      c.fillRect(sx, sy, 1.5, 1.5);
    }
    c.restore();

    c.save();
    rr(c, 12 + wob, 12, W - 24 - wob * 2, H - 24, 20);
    c.clip();
    var gg = c.createLinearGradient(0, 0, 0, H);
    gg.addColorStop(0, '#8fdb7c');
    gg.addColorStop(0.45, '#7bce6b');
    gg.addColorStop(1, '#66bd5b');
    c.fillStyle = gg;
    c.fillRect(0, 0, W, H);
    for (var s = 0; s < H; s += 34) {
      c.fillStyle = (Math.floor(s / 34) % 2 === 0) ? 'rgba(255,255,255,.06)' : 'rgba(30,105,55,.05)';
      c.fillRect(0, s, W, 17);
    }
    // 잔디 결
    c.strokeStyle = 'rgba(45,130,65,.10)';
    c.lineWidth = 1;
    for (var k = 0; k < 26; k++) {
      var gy = 20 + hash(k * 3 + hole.id) * (H - 40);
      var gx = 20 + hash(k * 7 + 4 + hole.id) * (W - 40);
      c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx + 3, gy - 4); c.stroke();
    }
    c.restore();

    // 꽃 장식
    for (var f = 0; f < 5; f++) {
      var fxp = 30 + hash(f * 11 + hole.id * 2) * (W - 60);
      var fyp = 36 + hash(f * 17 + 9 + hole.id * 2) * (H - 90);
      if (Math.abs(fxp - hole.cup[0]) < 30 && Math.abs(fyp - hole.cup[1]) < 40) continue;
      if (Math.abs(fxp - hole.tee[0]) < 30 && Math.abs(fyp - hole.tee[1]) < 30) continue;
      c.fillStyle = f % 2 ? 'rgba(255,255,255,.75)' : 'rgba(255,214,120,.9)';
      c.beginPath(); c.arc(fxp, fyp, 1.7, 0, TAU); c.fill();
    }

    c.strokeStyle = 'rgba(48,124,72,.4)';
    c.lineWidth = 2;
    rr(c, 12 + wob, 12, W - 24 - wob * 2, H - 24, 20);
    c.stroke();
  }

  function drawSand(c, list) {
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      c.save();
      c.shadowColor = 'rgba(120,96,50,.18)';
      c.shadowBlur = 5;
      c.shadowOffsetY = 2;
      rr(c, r[0], r[1], r[2], r[3], Math.min(14, r[3] / 2));
      var g = c.createLinearGradient(0, r[1], 0, r[1] + r[3]);
      g.addColorStop(0, '#fbeec8');
      g.addColorStop(1, '#efd69c');
      c.fillStyle = g;
      c.fill();
      c.restore();
      c.save();
      rr(c, r[0], r[1], r[2], r[3], Math.min(14, r[3] / 2));
      c.clip();
      c.strokeStyle = 'rgba(255,255,255,.5)';
      c.lineWidth = 1;
      for (var s = 8; s < r[3]; s += 9) {
        c.beginPath(); c.moveTo(r[0] + 5, r[1] + s); c.lineTo(r[0] + r[2] - 5, r[1] + s + 2); c.stroke();
      }
      for (var k = 0; k < 9; k++) {
        c.fillStyle = 'rgba(208,182,128,.6)';
        c.beginPath();
        c.arc(r[0] + 6 + hash(i * 13 + k) * (r[2] - 12), r[1] + 6 + hash(i * 29 + k) * (r[3] - 12), 1.3, 0, TAU);
        c.fill();
      }
      c.restore();
      c.strokeStyle = 'rgba(196,168,110,.55)';
      c.lineWidth = 1.2;
      rr(c, r[0], r[1], r[2], r[3], Math.min(14, r[3] / 2));
      c.stroke();
    }
  }

  function drawWater(c, list, vt) {
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      c.save();
      c.shadowColor = 'rgba(10,90,120,.3)';
      c.shadowBlur = 7;
      c.shadowOffsetY = 2;
      rr(c, r[0], r[1], r[2], r[3], Math.min(16, r[3] / 2));
      var g = c.createLinearGradient(0, r[1], 0, r[1] + r[3]);
      g.addColorStop(0, '#79def0');
      g.addColorStop(0.55, '#40bfe4');
      g.addColorStop(1, '#1d9ccd');
      c.fillStyle = g;
      c.fill();
      c.restore();

      c.save();
      rr(c, r[0] + 1, r[1] + 1, r[2] - 2, r[3] - 2, Math.min(15, r[3] / 2));
      c.clip();
      c.strokeStyle = 'rgba(255,255,255,.55)';
      c.lineWidth = 1.6;
      c.lineCap = 'round';
      for (var w = 0; w < 4; w++) {
        var yy = r[1] + 10 + w * (r[3] / 4.2);
        var shift = ((vt * 22 + w * 26) % 42) - 21;
        c.beginPath();
        c.moveTo(r[0] + 8 + shift, yy);
        c.quadraticCurveTo(r[0] + 20 + shift, yy - 3, r[0] + 32 + shift, yy);
        c.stroke();
        c.beginPath();
        c.moveTo(r[0] + r[2] - 40 - shift, yy + 5);
        c.quadraticCurveTo(r[0] + r[2] - 28 - shift, yy + 2, r[0] + r[2] - 16 - shift, yy + 5);
        c.stroke();
      }
      c.fillStyle = 'rgba(255,255,255,.6)';
      for (var s = 0; s < 4; s++) {
        var sx = r[0] + 10 + hash(i * 7 + s) * (r[2] - 20);
        var sy = r[1] + 8 + hash(i * 17 + s) * (r[3] - 16);
        c.beginPath(); c.arc(sx, sy, 1.2, 0, TAU); c.fill();
      }
      c.restore();

      c.strokeStyle = 'rgba(190,240,250,.85)';
      c.lineWidth = 2;
      rr(c, r[0], r[1], r[2], r[3], Math.min(16, r[3] / 2));
      c.stroke();
    }
  }

  function drawSlope(c, list, vt) {
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      var ax = r.ax || 0, ay = r.ay || 0;
      var al = MG.len(ax, ay) || 1;
      var ux = ax / al, uy = ay / al;
      c.save();
      rr(c, r.x, r.y, r.w, r.h, 12);
      c.fillStyle = 'rgba(120,214,255,.16)';
      c.fill();
      c.clip();
      c.strokeStyle = 'rgba(255,255,255,.55)';
      c.lineWidth = 2.2;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (var gy = r.y + 12; gy < r.y + r.h; gy += 24) {
        for (var gx = r.x + 10; gx < r.x + r.w; gx += 30) {
          var px = gx + ((vt * 16) % 30), py = gy;
          c.beginPath();
          c.moveTo(px - ux * 4, py - uy * 4);
          c.lineTo(px + ux * 4, py + uy * 4);
          c.lineTo(px + ux * 4 - uy * 4, py + uy * 4 + ux * 4);
          c.moveTo(px + ux * 4, py + uy * 4);
          c.lineTo(px + ux * 4 + uy * 4, py + uy * 4 - ux * 4);
          c.stroke();
        }
      }
      c.restore();
      c.strokeStyle = 'rgba(170,235,255,.7)';
      c.lineWidth = 1.4;
      rr(c, r.x, r.y, r.w, r.h, 12);
      c.stroke();
    }
  }

  function drawBoost(c, list, vt) {
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      var al = MG.len(p.dx, p.dy) || 1;
      var ux = p.dx / al, uy = p.dy / al;
      var ang = Math.atan2(uy, ux);
      var pulse = 0.5 + 0.5 * Math.sin(vt * 4 + i);
      c.save();
      c.shadowColor = 'rgba(255,190,60,' + (0.35 + pulse * 0.35) + ')';
      c.shadowBlur = 10 + pulse * 8;
      rr(c, p.x, p.y, p.w, p.h, 8);
      var g = c.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
      g.addColorStop(0, '#ffe08a');
      g.addColorStop(1, '#f5b83c');
      c.fillStyle = g;
      c.fill();
      c.restore();
      c.strokeStyle = 'rgba(255,255,255,.8)';
      c.lineWidth = 1.4;
      rr(c, p.x, p.y, p.w, p.h, 8);
      c.stroke();

      c.save();
      c.translate(p.x + p.w / 2, p.y + p.h / 2);
      c.rotate(ang);
      c.fillStyle = 'rgba(255,255,255,.92)';
      for (var k = -1; k <= 1; k++) {
        var ox = k * 10 + 4;
        c.beginPath();
        c.moveTo(ox - 7, -8);
        c.lineTo(ox + 2, 0);
        c.lineTo(ox - 7, 8);
        c.lineTo(ox - 3, 0);
        c.closePath();
        c.fill();
      }
      c.restore();
    }
  }

  function drawWalls(c, list) {
    for (var i = 0; i < list.length; i++) {
      var r = list[i], x = r[0], y = r[1], w = r[2], h = r[3];
      c.save();
      c.fillStyle = 'rgba(40,90,60,.18)';
      rr(c, x + 1, y + 4, w, h, 6);
      c.fill();
      var g = c.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, '#e5b982');
      g.addColorStop(0.45, '#d29a61');
      g.addColorStop(1, '#b5793f');
      c.fillStyle = g;
      rr(c, x, y, w, h, 6);
      c.fill();
      c.strokeStyle = '#95602e';
      c.lineWidth = 1.6;
      rr(c, x, y, w, h, 6);
      c.stroke();
      c.strokeStyle = 'rgba(120,72,34,.34)';
      c.lineWidth = 1;
      if (w >= h) {
        for (var px = x + 17; px < x + w - 4; px += 21) {
          c.beginPath(); c.moveTo(px, y + 3); c.lineTo(px, y + h - 3); c.stroke();
        }
      } else {
        for (var py = y + 17; py < y + h - 4; py += 21) {
          c.beginPath(); c.moveTo(x + 3, py); c.lineTo(x + w - 3, py); c.stroke();
        }
      }
      c.strokeStyle = 'rgba(255,255,255,.42)';
      c.lineWidth = 1;
      rr(c, x + 1.5, y + 1.5, w - 3, Math.min(4, h - 3), 2);
      c.stroke();
      c.restore();
    }
  }

  function drawPortals(c, list, vt) {
    var cols = [['#8ff0e6', '#2fb9b0'], ['#d9c7ff', '#8b6cf0']];
    for (var i = 0; i < list.length; i++) {
      var p = list[i], col = cols[i % 2];
      c.save();
      var pulse = 0.5 + 0.5 * Math.sin(vt * 4 + i * 1.7);
      c.shadowColor = col[1];
      c.shadowBlur = 10 + pulse * 6;
      c.fillStyle = 'rgba(255,255,255,.14)';
      c.beginPath(); c.arc(p[0], p[1], 14.5, 0, TAU); c.fill();
      c.strokeStyle = col[0];
      c.lineWidth = 3;
      c.beginPath(); c.arc(p[0], p[1], 11.5, 0, TAU); c.stroke();
      c.strokeStyle = col[1];
      c.lineWidth = 2;
      c.beginPath();
      c.arc(p[0], p[1], 6, vt * 2.4 + i, vt * 2.4 + i + Math.PI * 1.3);
      c.stroke();
      c.beginPath();
      c.arc(p[0], p[1], 3.2, -vt * 3 + i, -vt * 3 + i + Math.PI * 1.2);
      c.stroke();
      c.restore();
    }
  }

  function drawGates(c, list, t) {
    for (var i = 0; i < list.length; i++) {
      var g = list[i];
      c.save();
      c.strokeStyle = 'rgba(255,255,255,.35)';
      c.lineWidth = 2;
      c.setLineDash([4, 5]);
      c.beginPath();
      if (g.axis === 'x') {
        c.moveTo(g.x - g.amp, g.y); c.lineTo(g.x + g.amp, g.y);
      } else {
        c.moveTo(g.x, g.y - g.amp); c.lineTo(g.x, g.y + g.amp);
      }
      c.stroke();
      c.setLineDash([]);
      var r = MG.gateRect(g, t);
      c.fillStyle = 'rgba(40,90,60,.18)';
      rr(c, r.x + 1, r.y + 3, r.w, r.h, 6); c.fill();
      var grd = c.createLinearGradient(0, r.y, 0, r.y + r.h);
      grd.addColorStop(0, '#f0c48c');
      grd.addColorStop(1, '#b87c42');
      c.fillStyle = grd;
      rr(c, r.x, r.y, r.w, r.h, 6); c.fill();
      c.strokeStyle = '#95602e'; c.lineWidth = 1.4;
      rr(c, r.x, r.y, r.w, r.h, 6); c.stroke();
      c.fillStyle = '#6d8f7a';
      if (g.axis === 'x') {
        c.beginPath(); c.arc(r.x + 3, r.y + r.h / 2, 2.6, 0, TAU); c.fill();
        c.beginPath(); c.arc(r.x + r.w - 3, r.y + r.h / 2, 2.6, 0, TAU); c.fill();
      } else {
        c.beginPath(); c.arc(r.x + r.w / 2, r.y + 3, 2.6, 0, TAU); c.fill();
        c.beginPath(); c.arc(r.x + r.w / 2, r.y + r.h - 3, 2.6, 0, TAU); c.fill();
      }
      c.restore();
    }
  }

  function drawMills(c, list, t) {
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      c.save();
      c.fillStyle = 'rgba(30,80,55,.16)';
      c.beginPath(); c.ellipse(m.x + 2, m.y + 4, 13, 7, 0, 0, TAU); c.fill();
      c.restore();

      var arms = m.arms || 2;
      for (var a = 0; a < arms; a++) {
        var ang = m.phase + m.speed * t + a * TAU / arms;
        c.save();
        c.translate(m.x, m.y);
        c.rotate(ang);
        c.fillStyle = '#ffffff';
        c.strokeStyle = '#dbe7dc';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(2, -4);
        c.lineTo(m.len - 8, -8);
        c.quadraticCurveTo(m.len, -1, m.len - 8, 7);
        c.lineTo(2, 4);
        c.closePath();
        c.fill(); c.stroke();
        c.fillStyle = '#9dddb4';
        c.beginPath(); c.arc(m.len - 7, 0, 3, 0, TAU); c.fill();
        c.restore();
      }

      c.save();
      c.fillStyle = '#fcfdf7';
      c.beginPath(); c.arc(m.x, m.y, 9, 0, TAU); c.fill();
      c.strokeStyle = '#bcd6c1'; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = '#4f9d6a';
      c.beginPath(); c.arc(m.x, m.y, 4.2, 0, TAU); c.fill();
      c.fillStyle = '#f7f3e6';
      c.beginPath(); c.arc(m.x, m.y, 1.6, 0, TAU); c.fill();
      c.restore();
    }
  }

  function drawTee(c, hole) {
    var x = hole.tee[0], y = hole.tee[1];
    c.save();
    c.globalAlpha = 0.9;
    rr(c, x - 11, y - 6, 22, 12, 6);
    c.fillStyle = 'rgba(255,255,255,.35)';
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,.6)';
    c.lineWidth = 1;
    c.stroke();
    c.fillStyle = 'rgba(45,110,70,.4)';
    c.beginPath(); c.arc(x - 3, y, 1.4, 0, TAU); c.fill();
    c.restore();
  }

  function drawCup(c, hole, vt) {
    var x = hole.cup[0], y = hole.cup[1];
    c.save();
    c.fillStyle = 'rgba(16,70,50,.2)';
    c.beginPath(); c.ellipse(x + 1, y + 3, MG.CUP_R + 4, MG.CUP_R + 2.5, 0, 0, TAU); c.fill();
    var rg = c.createRadialGradient(x - 2, y - 2.5, 1, x, y, MG.CUP_R + 2.5);
    rg.addColorStop(0, '#0b1d17');
    rg.addColorStop(0.62, '#16352a');
    rg.addColorStop(0.9, '#39614c');
    rg.addColorStop(1, '#eaf6e2');
    c.fillStyle = rg;
    c.beginPath(); c.arc(x, y, MG.CUP_R + 2, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.75)';
    c.lineWidth = 1.2;
    c.beginPath(); c.arc(x, y, MG.CUP_R + 2.2, 0, TAU); c.stroke();

    // 깃대
    c.strokeStyle = '#ffffff';
    c.lineWidth = 2.2;
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(x + 1, y - 1); c.lineTo(x + 1, y - 34); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.85)';
    c.beginPath(); c.arc(x + 1, y - 34.5, 1.6, 0, TAU); c.fill();

    var wave = Math.sin(vt * 3.2) * 2.4;
    c.fillStyle = '#ff6f5e';
    c.beginPath();
    c.moveTo(x + 2, y - 34);
    c.quadraticCurveTo(x + 15, y - 32 + wave, x + 26, y - 28);
    c.quadraticCurveTo(x + 15, y - 24 - wave, x + 2, y - 20);
    c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,.55)';
    c.lineWidth = 0.9;
    c.stroke();
    c.restore();
  }

  function paintBall(c, x, y, skin, r) {
    var g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r * 1.12);
    g.addColorStop(0, skin.light);
    g.addColorStop(0.58, skin.base);
    g.addColorStop(1, skin.dark);
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();

    c.save();
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip();
    if (skin.pattern === 'stripe') {
      c.strokeStyle = skin.accent;
      c.lineWidth = Math.max(1.6, r * 0.34);
      for (var i = -2; i <= 2; i++) {
        c.beginPath();
        c.moveTo(x - r, y + i * r * 0.62);
        c.quadraticCurveTo(x, y + i * r * 0.62 + r * 0.22, x + r, y + i * r * 0.62);
        c.stroke();
      }
    } else if (skin.pattern === 'rainbow') {
      var rcols = ['#ff6f5e', '#ffb84d', '#6fd08c', '#5ec8ea'];
      c.lineWidth = Math.max(1.8, r * 0.3);
      for (var rb = 0; rb < 4; rb++) {
        c.strokeStyle = rcols[rb];
        c.beginPath();
        c.moveTo(x - r, y - r * 0.5 + rb * r * 0.3);
        c.quadraticCurveTo(x, y - r * 0.66 + rb * r * 0.3, x + r, y - r * 0.5 + rb * r * 0.3);
        c.stroke();
      }
    } else if (skin.pattern === 'wave') {
      c.strokeStyle = skin.accent;
      c.lineWidth = Math.max(1.4, r * 0.24);
      for (var w = 0; w < 2; w++) {
        c.beginPath();
        c.moveTo(x - r, y + r * (0.1 + w * 0.45));
        c.quadraticCurveTo(x, y - r * 0.1 + w * r * 0.6, x + r, y + r * (0.1 + w * 0.45));
        c.stroke();
      }
    } else if (skin.pattern === 'star') {
      c.fillStyle = skin.accent;
      var pts = [[-0.3, -0.35], [0.34, -0.1], [0.02, 0.42]];
      for (var s = 0; s < pts.length; s++) {
        star(c, x + pts[s][0] * r, y + pts[s][1] * r, r * 0.22, r * 0.1, 5);
      }
    } else if (skin.pattern === 'bubble') {
      c.strokeStyle = skin.accent;
      c.globalAlpha = 0.8;
      c.lineWidth = 1.4;
      for (var b = 0; b < 3; b++) {
        c.beginPath();
        c.arc(x + (hash(b + 3) - 0.5) * r, y + (hash(b + 9) - 0.5) * r, r * (0.16 + hash(b) * 0.16), 0, TAU);
        c.stroke();
      }
      c.globalAlpha = 1;
    } else if (skin.pattern === 'honey') {
      c.fillStyle = skin.accent;
      c.globalAlpha = 0.8;
      for (var hx = -1; hx <= 1; hx++) {
        hex(c, x + hx * r * 0.42, y + (hx === 0 ? -r * 0.3 : r * 0.28), r * 0.13);
      }
      c.globalAlpha = 1;
    } else {
      c.fillStyle = 'rgba(150,175,180,.35)';
      var dim = [[-0.4, -0.2], [0.3, -0.4], [0.1, 0.35], [0.45, 0.15]];
      for (var d = 0; d < dim.length; d++) {
        c.beginPath(); c.arc(x + dim[d][0] * r, y + dim[d][1] * r, r * 0.09, 0, TAU); c.fill();
      }
    }
    c.restore();

    c.fillStyle = 'rgba(255,255,255,.66)';
    c.beginPath(); c.arc(x - r * 0.34, y - r * 0.38, r * 0.24, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(20,60,50,.14)';
    c.lineWidth = 0.8;
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
  }

  function star(c, x, y, R, r, n) {
    c.beginPath();
    for (var i = 0; i < n * 2; i++) {
      var rad = i % 2 === 0 ? R : r;
      var a = -Math.PI / 2 + i * Math.PI / n;
      var px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
    c.fill();
  }

  function hex(c, x, y, r) {
    c.beginPath();
    for (var i = 0; i < 6; i++) {
      var a = Math.PI / 6 + i * Math.PI / 3;
      var px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
    c.fill();
  }

  function drawBall(c, x, y, skin, air) {
    var lift = air > 0 ? Math.min(9, air * 20) : 0;
    c.save();
    c.fillStyle = 'rgba(18,70,50,' + (0.22 - lift * 0.012) + ')';
    c.beginPath();
    c.ellipse(x + 1.2, y + 2.6 + lift * 0.55, MG.BR * 1.0, MG.BR * 0.5, 0, 0, TAU);
    c.fill();
    paintBall(c, x, y - lift, skin, MG.BR);
    if (air > 0) {
      c.strokeStyle = 'rgba(255,255,255,.55)';
      c.lineWidth = 1;
      c.setLineDash([2, 3]);
      c.beginPath(); c.arc(x, y - lift, MG.BR + 3, 0, TAU); c.stroke();
      c.setLineDash([]);
    }
    c.restore();
  }

  function aimValues(pointer) {
    var b = state.world.ball;
    var dx = b.x - pointer.x, dy = b.y - pointer.y;
    var d = MG.len(dx, dy);
    var power = MG.clamp((d - 12) / 150, 0, 1);
    return { angle: Math.atan2(dy, dx), power: power, dist: d };
  }

  function drawAim(c, ball, aim, pointer) {
    var dx = Math.cos(aim.angle), dy = Math.sin(aim.angle);
    var len = Math.min(334, (190 + aim.power * 810) / MG.K_GRASS * 0.88);
    c.save();
    for (var d = 14; d < len; d += 10) {
      var a = 0.82 * (1 - d / len) + 0.1;
      c.fillStyle = 'rgba(255,255,255,' + a + ')';
      c.beginPath();
      c.arc(ball.x + dx * d, ball.y + dy * d, d % 20 < 10 ? 2.3 : 1.5, 0, TAU);
      c.fill();
    }
    var ex = ball.x + dx * len, ey = ball.y + dy * len;
    c.fillStyle = 'rgba(255,255,255,.9)';
    c.save();
    c.translate(ex, ey); c.rotate(aim.angle);
    c.beginPath();
    c.moveTo(6, 0); c.lineTo(-4, 4); c.lineTo(-1.5, 0); c.lineTo(-4, -4);
    c.closePath(); c.fill();
    c.restore();

    if (pointer) {
      c.strokeStyle = 'rgba(255,255,255,.35)';
      c.lineWidth = 1.2;
      c.setLineDash([2, 4]);
      c.beginPath(); c.moveTo(ball.x, ball.y); c.lineTo(pointer.x, pointer.y); c.stroke();
      c.setLineDash([]);
      c.fillStyle = 'rgba(255,255,255,.5)';
      c.beginPath(); c.arc(pointer.x, pointer.y, 5, 0, TAU); c.fill();
    }
    c.restore();
    drawGauge(c, aim.power);
  }

  function drawGauge(c, power) {
    var x = W - 19, yTop = 152, h = 176, w = 9;
    c.save();
    c.fillStyle = 'rgba(8,54,58,.3)';
    rr(c, x - w / 2 - 3, yTop - 7, w + 6, h + 14, 8);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,.35)';
    c.lineWidth = 1;
    c.stroke();

    var g = c.createLinearGradient(0, yTop + h, 0, yTop);
    g.addColorStop(0, '#9be889');
    g.addColorStop(0.55, '#ffd15c');
    g.addColorStop(1, '#ff6f5e');
    c.fillStyle = g;
    var fh = Math.max(4, h * power);
    rr(c, x - w / 2, yTop + h - fh, w, fh, 5);
    c.fill();

    c.fillStyle = 'rgba(255,255,255,.92)';
    c.font = 'bold 8px -apple-system, sans-serif';
    c.textAlign = 'center';
    c.fillText(Math.round(power * 100) + '%', x, yTop + h + 22);
    c.restore();
  }

  function drawCourse(c, hole, world, vt) {
    var t = world ? world.t : 0;
    drawSea(c, vt);
    drawIsland(c, hole);
    drawSlope(c, hole.slope, vt);
    drawSand(c, hole.sand);
    drawWater(c, hole.water, vt);
    drawBoost(c, hole.boost, vt);
    drawWalls(c, hole.walls);
    drawPortals(c, hole.portals, vt);
    drawGates(c, hole.gates, t);
    drawMills(c, hole.mills, t);
    drawTee(c, hole);
    drawCup(c, hole, vt);

    if (world) {
      drawFx(c);
      if (!world.sunk) drawBall(c, world.ball.x, world.ball.y, MG.skinById(save.skin), world.ball.air);
      if (state.aiming && state.aim && !state.rolling) {
        var a = aimValues(state.aim);
        if (a.power > 0.02) drawAim(c, world.ball, a, state.aim);
      } else if (state.demoAim && !state.rolling) {
        drawAim(c, world.ball, state.demoAim, null);
      }
    }
  }

  function draw() {
    if (!ctx) return;
    if (!canvas.width || !canvas.height) return;
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (state.screen !== 'play' || !state.hole) return;
    drawCourse(ctx, state.hole, state.world, state.visualT);
  }

  // ================================================================ 게임 흐름
  function updateHud() {
    if (!state.hole || !state.world) return;
    $('#hud-hole').textContent = state.hole.id;
    $('#hud-par').textContent = state.hole.par;
    $('#hud-name').textContent = state.hole.name;
    $('#hud-strokes').textContent = state.world.strokes;
  }

  function startHole(id) {
    id = MG.clamp(parseInt(id, 10) || 1, 1, 30);
    if (!MG.isUnlocked(save, id)) {
      toast('이전 홀을 먼저 클리어하세요');
      return;
    }
    clearTimeout(state.resultTimer);
    closeSheets();
    state.hole = HOLES[id - 1];
    state.world = MG.createWorld(state.hole);
    state.rolling = false;
    state.canShoot = true;
    state.aiming = false;
    state.aim = null;
    state.demoAim = null;
    state.acc = 0;
    state.resultApplied = false;
    state.lastResult = null;
    state.lastHoleStart = performance.now();
    showScreen('play');
    updateHud();
    hint(state.hole.hint);
    showIntro();
    Sound.unlock();
    fitCanvas();
  }

  function showIntro() {
    var box = $('#hole-intro');
    if (!box || !state.hole) return;
    $('#intro-hole').textContent = state.hole.id;
    $('#intro-line').textContent = state.hole.name + ' · PAR ' + state.hole.par;
    box.classList.remove('hidden');
    clearTimeout(state.introTimer);
    state.introTimer = setTimeout(function () { box.classList.add('hidden'); }, 1500);
  }

  function shoot(angle, power) {
    var w = state.world;
    if (!w || state.rolling || w.sunk || !state.canShoot) return;
    if (power < 0.04) return;
    w.strokes += 1;
    MG.launch(w, angle, power);
    state.rolling = true;
    state.canShoot = false;
    state.aiming = false;
    state.aim = null;
    state.demoAim = null;
    state.acc = 0;
    Sound.shot(power);
    hint('');
    updateHud();
  }

  function onWater(w, e) {
    w.waterHits += 1;
    w.strokes += 1;
    w.ball.x = w.rest.x;
    w.ball.y = w.rest.y;
    w.ball.vx = 0; w.ball.vy = 0;
    w.ball.air = 0;
    w.stopped = true;
    w._wasSand = false;
    addRing(e.x, e.y, 'rgba(210,245,255,.9)');
    addBits(e.x, e.y, '#bfeeff', 12, 90);
    Sound.water();
    toast('첨벙! 물에 빠졌어요 · +1타', 1900);
    updateHud();
  }

  function handleEvents(ev, w) {
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.t === 'wall') Sound.wall(e.v);
      else if (e.t === 'sand') Sound.sand();
      else if (e.t === 'water') onWater(w, e);
      else if (e.t === 'boost') {
        Sound.boost();
        addRing(e.x, e.y, 'rgba(255,220,120,.95)');
        addBits(e.x, e.y, '#ffe08a', 8, 70);
        toast('부스트!', 900);
      } else if (e.t === 'portal') {
        Sound.portal();
        addRing(e.x, e.y, 'rgba(160,240,235,.9)');
        addRing(e.toX, e.toY, 'rgba(210,190,255,.9)');
      } else if (e.t === 'mill') Sound.mill();
      else if (e.t === 'gate') Sound.wall(e.v);
    }
  }

  function onRest() {
    var w = state.world;
    if (!w) return;
    state.rolling = false;
    if (w.sunk) return;
    w.rest = { x: w.ball.x, y: w.ball.y };
    state.canShoot = true;
    state.acc = 0;
    updateHud();
  }

  function applyResult() {
    if (state.resultApplied || !state.world || !state.hole) return;
    state.resultApplied = true;
    var w = state.world, hole = state.hole;
    var sc = MG.scoreFor(hole.par, w.strokes);
    var coins = MG.coinsFor(hole.par, w.strokes, w.waterHits);
    var rec = MG.recordHole(save, hole.id, w.strokes, sc.stars);
    save.coins += coins;
    save.plays = (save.plays || 0) + 1;
    MG.writeSave(save);
    state.lastResult = { sc: sc, coins: coins, strokes: w.strokes, water: w.waterHits, rec: rec, hole: hole };
    refreshHome();
    updateCoins();
  }

  function onSunk() {
    var w = state.world;
    if (!w || !w.sunk) return;
    state.rolling = false;
    state.canShoot = false;
    applyResult();
    Sound.cup();
    var sc = state.lastResult.sc;
    setTimeout(function () { Sound.fanfare(sc.stars >= 3); }, 430);
    addRing(w.ball.x, w.ball.y, 'rgba(255,240,170,.95)', 0.8);
    addRing(w.ball.x, w.ball.y, 'rgba(255,255,255,.75)', 0.65);
    if (sc.stars >= 3) addConfetti(w.ball.x, w.ball.y - 6, 34);
    clearTimeout(state.resultTimer);
    state.resultTimer = setTimeout(showResult, 950);
    updateHud();
  }

  function showResult() {
    var r = state.lastResult;
    if (!r) return;
    var hole = r.hole;
    $('#res-hole').textContent = hole.id;
    $('#res-par').textContent = 'PAR ' + hole.par;
    $('#res-title').textContent = r.sc.label;
    $('#res-line').textContent = r.strokes + '타 · PAR ' + hole.par + (r.water ? ' · 물 ' + r.water + '회' : '');
    $('#res-coins').textContent = '+' + r.coins + ' 코인';
    var stars = $$('#res-stars span');
    stars.forEach(function (s) { s.classList.remove('on'); });
    for (var i = 0; i < r.sc.stars; i++) {
      (function (idx) { setTimeout(function () { stars[idx].classList.add('on'); }, 120 + idx * 140); })(i);
    }
    var nextBtn = $('#btn-res-next');
    if (hole.id >= 30) nextBtn.textContent = '홈으로';
    else nextBtn.textContent = '다음 홀';
    $('#panel-result').classList.remove('hidden');
    if (r.sc.key === 'ace') toast('홀인원! 대단해요 🎉', 2200, true);
  }

  function closeSheets() {
    ['#panel-result', '#panel-shop', '#panel-help'].forEach(function (s) {
      var el = $(s);
      if (el) el.classList.add('hidden');
    });
  }

  // ================================================================ 코스 맵
  function buildMap() {
    var grid = $('#hole-grid');
    if (!grid) return;
    grid.innerHTML = '';
    var next = MG.nextHole(save);
    for (var i = 1; i <= 30; i++) {
      (function (id) {
        var hole = HOLES[id - 1];
        var rec = save.holes[id];
        var unlocked = MG.isUnlocked(save, id);
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'hole-card' + (unlocked ? '' : ' locked') + (rec && rec.cleared ? ' cleared' : '') +
          (unlocked && id === next && !(rec && rec.cleared) ? ' next' : '');
        var stars = '';
        for (var s = 1; s <= 3; s++) {
          stars += '<i class="' + (rec && rec.stars >= s ? 'on' : '') + '">★</i>';
        }
        if (unlocked) {
          b.innerHTML = '<span class="hc-num">' + id + '</span>' +
            '<span class="hc-par">PAR ' + hole.par + '</span>' +
            '<span class="hc-stars">' + stars + '</span>';
        } else {
          b.innerHTML = '<span class="hc-flag">🔒</span>' +
            '<span class="hc-num">' + id + '</span>' +
            '<span class="hc-par">PAR ' + hole.par + '</span>';
        }
        b.setAttribute('aria-label', '홀 ' + id + ' ' + hole.name + (unlocked ? '' : ' 잠김'));
        b.addEventListener('click', function () {
          if (!MG.isUnlocked(save, id)) { toast('이전 홀을 먼저 클리어하세요'); return; }
          startHole(id);
        });
        grid.appendChild(b);
      })(i);
    }
    var cleared = MG.clearedCount(save), starsTotal = MG.totalStars(save);
    var bar = $('#map-bar');
    if (bar) bar.style.width = (starsTotal / 90 * 100) + '%';
    var ms = $('#map-stars');
    if (ms) ms.textContent = starsTotal + ' / 90 ★';
    updateCoins();
  }

  // ================================================================ 상점
  function drawSkinPreview(cv, skin) {
    var c = cv.getContext('2d');
    var size = cv.width;
    c.clearRect(0, 0, size, size);
    c.save();
    c.translate(size / 2, size / 2);
    c.fillStyle = 'rgba(20,80,60,.10)';
    c.beginPath(); c.ellipse(2, 21, 42, 15, 0, 0, TAU); c.fill();
    paintBall(c, 0, 0, skin, 41);
    c.restore();
  }

  function buildShop() {
    var list = $('#shop-list');
    if (!list) return;
    list.innerHTML = '';
    MG.SKINS.forEach(function (skin) {
      var owned = save.unlocked.indexOf(skin.id) >= 0;
      var equipped = save.skin === skin.id;
      var card = document.createElement('div');
      card.className = 'skin-card' + (equipped ? ' equipped' : '');

      var cv = document.createElement('canvas');
      cv.width = 108; cv.height = 108;
      card.appendChild(cv);
      drawSkinPreview(cv, skin);

      var name = document.createElement('div');
      name.className = 'skin-name';
      name.textContent = skin.name;
      card.appendChild(name);

      var price = document.createElement('div');
      price.className = 'skin-price';
      price.textContent = owned ? (equipped ? '사용 중' : '보유 중') : '🪙 ' + skin.price;
      card.appendChild(price);

      var btn = document.createElement('button');
      btn.type = 'button';
      if (equipped) {
        btn.className = 'skin-btn on';
        btn.textContent = '장착됨';
        btn.disabled = true;
      } else if (owned) {
        btn.className = 'skin-btn';
        btn.textContent = '장착하기';
        btn.addEventListener('click', function () { selectSkin(skin.id); });
      } else if (save.coins >= skin.price) {
        btn.className = 'skin-btn buy';
        btn.textContent = '구매하기';
        btn.addEventListener('click', function () { buySkin(skin.id); });
      } else {
        btn.className = 'skin-btn';
        btn.textContent = '코인 부족';
        btn.disabled = true;
      }
      card.appendChild(btn);
      list.appendChild(card);
    });
    var sc = $('#shop-coins');
    if (sc) sc.textContent = save.coins;
  }

  function selectSkin(id) {
    if (save.unlocked.indexOf(id) < 0) return;
    save.skin = id;
    MG.writeSave(save);
    Sound.click();
    buildShop();
    refreshHome();
    toast(MG.skinById(id).name + ' 공 장착!', 1300);
  }

  function buySkin(id) {
    var skin = MG.skinById(id);
    if (save.unlocked.indexOf(id) >= 0) { selectSkin(id); return; }
    if (save.coins < skin.price) { toast('코인이 부족해요'); return; }
    save.coins -= skin.price;
    save.unlocked.push(id);
    save.skin = id;
    MG.writeSave(save);
    Sound.coin();
    buildShop();
    refreshHome();
    updateCoins();
    toast(skin.name + ' 공을 샀어요!', 1700);
  }

  // ================================================================ 입력
  function toLocal(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  }

  function canAim() {
    return state.screen === 'play' && state.world && !state.rolling && !state.world.sunk && state.canShoot && !state.aiming;
  }

  if (canvas) {
    canvas.addEventListener('pointerdown', function (e) {
      if (!canAim()) return;
      Sound.unlock();
      e.preventDefault();
      state.aiming = true;
      state.demoAim = null;
      state.aim = toLocal(e);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!state.aiming) return;
      e.preventDefault();
      state.aim = toLocal(e);
    });
    canvas.addEventListener('pointerup', function (e) {
      if (!state.aiming) return;
      e.preventDefault();
      var p = toLocal(e);
      state.aiming = false;
      var a = aimValues(p);
      if (a.power > 0.05) shoot(a.angle, a.power);
      else { toast('공을 뒤로 더 당겨보세요', 1200); state.aim = null; }
    });
    canvas.addEventListener('pointercancel', function () {
      state.aiming = false; state.aim = null;
    });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  // ================================================================ 루프
  function frame(ts) {
    var dt = Math.min(0.05, (ts - state.lastTs) / 1000 || 0);
    state.lastTs = ts;
    state.visualT += dt;

    if (state.screen === 'play' && state.world && state.rolling) {
      var w = state.world;
      state.acc += dt;
      var guard = 0;
      while (state.acc >= MG.SUB && guard < 40) {
        state.acc -= MG.SUB;
        guard++;
        var ev = MG.stepWorld(w, MG.SUB, state.hole);
        handleEvents(ev, w);
        if (w.sunk || w.stopped) break;
      }
      if (w.sunk) { state.rolling = false; onSunk(); }
      else if (w.stopped) { state.rolling = false; onRest(); }
    }

    updateFx(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // ================================================================ 버튼
  function bind() {
    $('#btn-play').addEventListener('click', function () {
      Sound.unlock(); Sound.click();
      startHole(MG.nextHole(save));
    });
    $('#btn-map').addEventListener('click', function () { Sound.click(); showScreen('map'); });
    $('#btn-map-back').addEventListener('click', function () { Sound.click(); showScreen('home'); });
    $('#btn-shop').addEventListener('click', function () { Sound.click(); closeSheets(); buildShop2(); $('#panel-shop').classList.remove('hidden'); });
    $('#btn-shop-close').addEventListener('click', function () { Sound.click(); $('#panel-shop').classList.add('hidden'); });
    $('#btn-help').addEventListener('click', function () { Sound.click(); $('#panel-help').classList.remove('hidden'); });
    $('#btn-help-close').addEventListener('click', function () { Sound.click(); $('#panel-help').classList.add('hidden'); });
    $('#btn-sound-home').addEventListener('click', toggleSound);
    $('#btn-sound-play').addEventListener('click', toggleSound);
    $('#btn-back').addEventListener('click', function () {
      Sound.click();
      state.rolling = false; state.aiming = false; state.aim = null;
      closeSheets(); showScreen('map'); state.world = null; state.hole = null;
    });
    $('#btn-view').addEventListener('click', function () {
      Sound.click();
      state.rolling = false; state.aiming = false; state.aim = null;
      closeSheets(); showScreen('map'); state.world = null; state.hole = null;
    });
    $('#btn-retry').addEventListener('click', function () {
      Sound.click();
      if (state.hole) startHole(state.hole.id);
    });
    $('#btn-res-again').addEventListener('click', function () {
      Sound.click();
      if (state.hole) startHole(state.hole.id);
    });
    $('#btn-res-map').addEventListener('click', function () {
      Sound.click(); closeSheets(); showScreen('map');
    });
    $('#btn-res-next').addEventListener('click', function () {
      Sound.click();
      var id = state.hole ? state.hole.id : 1;
      closeSheets();
      if (id >= 30) { state.world = null; state.hole = null; showScreen('home'); }
      else startHole(id + 1);
    });

    document.addEventListener('pointerdown', function once() {
      Sound.unlock();
      document.removeEventListener('pointerdown', once);
    });

    window.addEventListener('resize', function () { fitCanvas(); });
    window.addEventListener('orientationchange', function () { setTimeout(fitCanvas, 120); });
  }

  function buildShop2() { buildShop(); }

  // ================================================================ 시작
  function init() {
    updateSoundIcons();
    refreshHome();
    bind();
    fitCanvas();
    requestAnimationFrame(function (ts) { state.lastTs = ts; requestAnimationFrame(frame); });
    // 주소 해시로 바로 플레이 (#hole=12)
    var m = /hole=(\d+)/.exec(location.hash || '');
    if (m) setTimeout(function () { startHole(parseInt(m[1], 10)); }, 80);
  }

  // ================================================================ 테스트 훅
  window.MG_TEST = {
    save: function () { return JSON.parse(JSON.stringify(save)); },
    resetSave: function () {
      save = MG.defaultSave();
      MG.writeSave(save);
      refreshHome(); updateCoins();
      if (state.screen === 'map') buildMap();
    },
    setSave: function (o) {
      save = MG.sanitize(o);
      MG.writeSave(save);
      refreshHome(); updateCoins();
      if (state.screen === 'map') buildMap();
    },
    screen: function () { return state.screen; },
    goto: showScreen,
    start: startHole,
    state: function () {
      return {
        screen: state.screen,
        hole: state.hole ? state.hole.id : null,
        strokes: state.world ? state.world.strokes : 0,
        water: state.world ? state.world.waterHits : 0,
        rolling: state.rolling,
        sunk: state.world ? !!state.world.sunk : false,
        canShoot: state.canShoot,
        coins: save.coins
      };
    },
    layout: function () {
      var d = document.documentElement, b = document.body;
      var cr = canvas.getBoundingClientRect();
      var sr = $('#stage-wrap').getBoundingClientRect();
      return {
        sw: Math.max(d.scrollWidth, b.scrollWidth),
        sh: Math.max(d.scrollHeight, b.scrollHeight),
        iw: window.innerWidth, ih: window.innerHeight,
        canvas: { x: cr.left, y: cr.top, w: cr.width, h: cr.height },
        stage: { x: sr.left, y: sr.top, w: sr.width, h: sr.height },
        ratio: cr.width / cr.height
      };
    },
    aim: function (angleDeg, power) {
      state.demoAim = { angle: angleDeg * Math.PI / 180, power: power };
    },
    clearAim: function () { state.demoAim = null; },
    shoot: function (angleDeg, power) { shoot(angleDeg * Math.PI / 180, power); },
    settle: function () {
      var w = state.world;
      if (!w) return null;
      var guard = 0;
      state.rolling = true;
      while (state.rolling && guard++ < 240 * 25) {
        var ev = MG.stepWorld(w, MG.SUB, state.hole);
        handleEvents(ev, w);
        if (w.sunk) { state.rolling = false; onSunk(); break; }
        if (w.stopped) { state.rolling = false; onRest(); break; }
      }
      return {
        sunk: w.sunk, strokes: w.strokes, water: w.waterHits,
        x: Math.round(w.ball.x), y: Math.round(w.ball.y)
      };
    },
    autoPlay: function (id) {
      var hole = HOLES[id - 1];
      var plan = MG.autoSolve(hole, 2);
      var w = MG.createWorld(hole);
      for (var i = 0; i < plan.plan.length && !w.sunk; i++) {
        MG.runShot(w, hole, plan.plan[i].angle, plan.plan[i].power, 12);
      }
      return { id: id, sunk: w.sunk, strokes: w.strokes, water: w.waterHits, plan: plan.plan.length, par: hole.par };
    },
    solveAll: function () {
      var out = [];
      for (var i = 0; i < HOLES.length; i++) {
        var r = MG.autoSolve(HOLES[i], 2);
        out.push({ id: HOLES[i].id, par: HOLES[i].par, sunk: r.sunk, strokes: r.strokes, shots: r.plan.length });
      }
      return out;
    },
    ink: function () {
      var d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      var set = {};
      var step = Math.max(4, Math.floor(canvas.width / 60)) * 4;
      for (var i = 0; i < d.length; i += step) {
        set[(d[i] << 16) | (d[i + 1] << 8) | d[i + 2]] = 1;
      }
      return { ok: Object.keys(set).length > 20, colors: Object.keys(set).length };
    },
    finishNow: showResult,
    buy: buySkin,
    select: selectSkin,
    sound: toggleSound
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
