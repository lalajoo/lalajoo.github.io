/* 미니 로켓 달 착륙 (MINI LUNAR LANDER)
 * game.js — 렌더링 · UI · 사운드 · 진행 저장
 * 물리와 규칙은 core.js(LUNAR)가 담당한다.
 */
(function () {
  'use strict';

  var L = window.LUNAR;
  var SAVE_KEY = 'lunar.lander.v1';
  var $ = function (s) { return document.querySelector(s); };

  /* ── 저장 ────────────────────────────────────────────────── */
  var save = loadSave();
  function loadSave() {
    var base = { stages: {}, best: 0, sound: true, seen: false };
    try {
      var raw = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      if (raw && typeof raw === 'object') {
        base.stages = raw.stages && typeof raw.stages === 'object' ? raw.stages : {};
        base.best = raw.best | 0;
        base.sound = raw.sound !== false;
        base.seen = !!raw.seen;
      }
    } catch (e) { /* 저장소를 못 쓰면 기본값 */ }
    return base;
  }
  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
  }
  function starOf(no) { return save.stages[String(no)] | 0; }
  function clearedCount() {
    var n = 0;
    for (var k in save.stages) if (save.stages[k] > 0) n++;
    return n;
  }
  function unlocked(no) {
    if (no <= 1) return true;
    if (no <= 6) return starOf(no - 1) > 0 || no <= 2;   // 첫 행성은 살짝 관대하게
    return starOf(no - 1) > 0;
  }

  /* ── 사운드 ──────────────────────────────────────────────── */
  var Sound = {
    ctx: null, master: null, boostGain: null, noiseBuf: null, on: save.sound,
    ensure: function () {
      if (this.ctx) return this.ctx;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.on ? 0.45 : 0;
        this.master.connect(this.ctx.destination);
        var sr = this.ctx.sampleRate, len = Math.floor(sr * 1.2);
        var buf = this.ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
        var src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
        var bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass';
        bp.frequency.value = 480; bp.Q.value = 0.6;
        var g = this.ctx.createGain(); g.gain.value = 0;
        src.connect(bp); bp.connect(g); g.connect(this.master); src.start();
        this.boostGain = g;
      } catch (e) { this.ctx = null; }
      return this.ctx;
    },
    resume: function () {
      var c = this.ensure();
      if (c && c.state === 'suspended') c.resume();
    },
    setMuted: function (muted) {
      this.on = !muted;
      if (this.master) this.master.gain.value = this.on ? 0.45 : 0;
    },
    setBoost: function (level) {
      if (!this.ctx || !this.boostGain) return;
      var t = this.ctx.currentTime;
      var v = this.on ? 0.05 + 0.17 * Math.min(1, level) : 0;
      this.boostGain.gain.setTargetAtTime(v, t, 0.045);
    },
    tone: function (freq, dur, type, gain, delay, slideTo) {
      var c = this.ensure(); if (!c || !this.on) return;
      var t0 = c.currentTime + (delay || 0);
      var o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain || 0.15, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(this.master);
      o.start(t0); o.stop(t0 + dur + 0.02);
    },
    noise: function (dur, gain, freq, delay) {
      var c = this.ensure(); if (!c || !this.on || !this.noiseBuf) return;
      var t0 = c.currentTime + (delay || 0);
      var s = c.createBufferSource(); s.buffer = this.noiseBuf;
      var bp = c.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.value = freq || 900;
      var g = c.createGain();
      g.gain.setValueAtTime(gain || 0.2, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(bp); bp.connect(g); g.connect(this.master);
      s.start(t0); s.stop(t0 + dur + 0.02);
    },
    click: function () { this.tone(700, 0.05, 'sine', 0.10); },
    land: function (quality) {
      var base = quality === 'perfect' ? 523.25 : (quality === 'good' ? 493.88 : 440);
      var steps = quality === 'perfect' ? [0, 4, 7, 12] : [0, 4, 7];
      for (var i = 0; i < steps.length; i++) {
        this.tone(base * Math.pow(2, steps[i] / 12), 0.22, 'triangle', 0.16, i * 0.085);
      }
    },
    crash: function () {
      this.noise(0.5, 0.3, 700);
      this.tone(220, 0.45, 'sawtooth', 0.14, 0, 55);
    },
    fuel: function () { this.tone(300, 0.12, 'square', 0.08, 0, 180); }
  };

  /* ── DOM ─────────────────────────────────────────────────── */
  var app = $('#app'), cv = $('#cv'), ctx = cv.getContext('2d');
  var elHud = $('#hud'), elArea = $('#stage-area'), elControls = $('#controls');
  var elHome = $('#screen-home'), elStages = $('#screen-stages'), elOverlay = $('#overlay');
  var elPanel = $('#panel'), elToast = $('#toast'), elCoach = $('#coach');
  var elWorld = $('#hud-world'), elStage = $('#hud-stage'), elStars = $('#hud-stars');
  var elSpeed = $('#speed-val'), elNeedle = $('#speed-needle'), elFuel = $('#fuel-val');
  var elZoneG = $('#zone-green'), elZoneA = $('#zone-amber');
  var elFuelFill = $('#fuel-fill'), elAlt = $('#alt-val'), elWind = $('#wind-box');
  var elWindTxt = $('#wind-txt'), elList = $('#stage-list');
  var elHomeProgress = $('#home-progress'), elHomeBest = $('#home-best');

  /* ── 상태 ────────────────────────────────────────────────── */
  var S = {
    screen: 'home', mode: 'stage', no: 1, stage: null, st: null,
    paused: false, overlay: null, autoPilot: false, relayDepth: 0,
    coachTimer: 0, resultTimer: 0, streak: 0
  };
  var held = { left: false, right: false, boost: false };
  var keys = {};
  var world = 0;                 // 캔버스가 그리는 세계(스테이지 없을 때 0=달)
  var camY = 0, camInit = false;
  var shake = 0, flash = 0;
  var particles = [];
  var time = 0;

  /* ── 캔버스 크기 ─────────────────────────────────────────── */
  var cssW = 1, cssH = 1, dpr = 1, scale = 1, viewH = 1;
  function resize() {
    var r = elArea.getBoundingClientRect();
    cssW = Math.max(1, Math.round(r.width));
    cssH = Math.max(1, Math.round(r.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(cssW * dpr);
    cv.height = Math.round(cssH * dpr);
    scale = cssW / L.W;
    viewH = cssH / scale;
  }
  window.addEventListener('resize', function () { resize(); });
  window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });

  /* ── 별·장식 (결정적 배경) ──────────────────────────────── */
  var stars = (function () {
    var seed = 20261205, out = [];
    function rnd() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
    for (var i = 0; i < 130; i++) {
      out.push({
        x: rnd() * L.W, y: -420 + rnd() * (L.GROUND + 380),
        r: 0.7 + rnd() * 1.9, ph: rnd() * Math.PI * 2, sp: 0.6 + rnd() * 1.6
      });
    }
    return out;
  })();

  function rrect(c, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  /* ── 배경 그리기 ────────────────────────────────────────── */
  function drawSky(meta, top, bottom) {
    var g = ctx.createLinearGradient(0, top, 0, bottom);
    g.addColorStop(0, meta.sky[0]);
    g.addColorStop(0.55, meta.sky[1]);
    g.addColorStop(1, meta.sky[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, top, L.W, bottom - top);
    // 지평선 근처 부드러운 빛 (위아래로 완전히 사라지는 세로 그라데이션)
    var gg = ctx.createLinearGradient(0, L.GROUND - 560, 0, L.GROUND + 40);
    gg.addColorStop(0, 'rgba(255,240,200,0)');
    gg.addColorStop(0.72, 'rgba(255,240,200,0.10)');
    gg.addColorStop(1, 'rgba(255,236,190,0.20)');
    ctx.fillStyle = gg;
    ctx.fillRect(0, L.GROUND - 560, L.W, 620);
  }

  function drawStars(t) {
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var a = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph));
      ctx.globalAlpha = a;
      ctx.fillStyle = i % 7 === 0 ? '#ffe9a8' : '#fff8ec';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      if (s.r > 1.9) {                       // 반짝이 십자
        ctx.globalAlpha = a * 0.55;
        ctx.fillRect(s.x - s.r * 3.2, s.y - 0.5, s.r * 6.4, 1);
        ctx.fillRect(s.x - 0.5, s.y - s.r * 3.2, 1, s.r * 6.4);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawPlanet(meta, world, t) {
    var cx = L.W * 0.76, cy = 120, r = 118;
    if (world === 'asteroid') {
      // 떠다니는 바위 몇 개
      for (var i = 0; i < 4; i++) {
        var ax = 120 + i * 170, ay = 90 + Math.sin(t * 0.4 + i) * 14, ar = 26 + (i % 3) * 9;
        ctx.fillStyle = 'rgba(160,138,184,0.5)';
        ctx.beginPath();
        for (var k = 0; k < 7; k++) {
          var an = k / 7 * Math.PI * 2, rr = ar * (0.78 + 0.22 * Math.sin(k * 2.7 + i));
          var px = ax + Math.cos(an) * rr, py = ay + Math.sin(an) * rr * 0.8;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill();
      }
      return;
    }
    var g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.15, cx, cy, r);
    if (world === 'cheese') { g.addColorStop(0, '#fff3c4'); g.addColorStop(0.6, '#f3d07a'); g.addColorStop(1, '#cf9c48'); }
    else if (world === 'mars') { g.addColorStop(0, '#ffd6bc'); g.addColorStop(0.6, '#e79a84'); g.addColorStop(1, '#b4655f'); }
    else if (world === 'ice') { g.addColorStop(0, '#f2feff'); g.addColorStop(0.6, '#b9e6f5'); g.addColorStop(1, '#68a7c9'); }
    else { g.addColorStop(0, '#fff6d8'); g.addColorStop(0.6, '#ffe3a3'); g.addColorStop(1, '#d9ae72'); }
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    // 무늬
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = world === 'ice' ? '#ffffff' : 'rgba(120,90,50,0.5)';
    var spots = world === 'cheese' ? [[-30, -20, 18], [26, 12, 13], [-6, 44, 9], [44, -34, 8]] : [[-34, -14, 20], [22, 18, 14], [-8, 42, 10]];
    for (var j = 0; j < spots.length; j++) {
      ctx.beginPath();
      ctx.ellipse(cx + spots[j][0], cy + spots[j][1], spots[j][2], spots[j][2] * 0.8, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 달 주변 은은한 빛
    var halo = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, r * 1.7);
    halo.addColorStop(0, 'rgba(255,238,190,0.16)');
    halo.addColorStop(1, 'rgba(255,238,190,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(cx, cy, r * 1.7, 0, Math.PI * 2); ctx.fill();
  }

  /* ── 지형 ───────────────────────────────────────────────── */
  function drawTerrain(meta, stage, t) {
    var pts = stage.terrain, i;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], L.GROUND + 220);
    for (i = 0; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.lineTo(pts[pts.length - 1][0], L.GROUND + 220);
    ctx.closePath();
    var g = ctx.createLinearGradient(0, L.GROUND - 220, 0, L.GROUND + 160);
    g.addColorStop(0, meta.ground[0]);
    g.addColorStop(1, meta.ground[1]);
    ctx.fillStyle = g;
    ctx.fill();

    // 표면 하이라이트
    ctx.beginPath();
    for (i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]); else ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 12;
    ctx.stroke();

    // 무늬: 크레이터 · 치즈 구멍 · 얼음 반짝 · 모래 능선
    for (i = 1; i < pts.length; i += 2) {
      var x = pts[i][0], y = pts[i][1] + 30 + ((i * 37) % 60);
      if (stage.terrain === undefined) break;
      if (stage.world === 'cheese') {
        ctx.fillStyle = 'rgba(190,140,60,0.22)';
        ctx.beginPath(); ctx.ellipse(x, y + 10, 16, 11, 0.2, 0, Math.PI * 2); ctx.fill();
      } else if (stage.world === 'ice') {
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 2 + i);
        ctx.beginPath(); ctx.arc(x + 18, y + 16, 1.6, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      } else if (stage.world === 'mars') {
        ctx.strokeStyle = 'rgba(150,80,70,0.22)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(x - 22, y + 6); ctx.quadraticCurveTo(x, y - 6, x + 24, y + 6); ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(80,60,120,0.22)';
        ctx.beginPath(); ctx.ellipse(x, y, 22, 9, 0.1, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  /* ── 착륙 패드 ──────────────────────────────────────────── */
  function drawPad(stage, t) {
    if (!stage.pads || !stage.pads.length) return;
    var mv = stage.moving && stage.moving.length ? stage.moving[0] : null;
    for (var i = 0; i < stage.pads.length; i++) {
      var p = stage.pads[i];
      var cx = p.cx, w = p.w, y = p.y;
      if (i === 0 && mv) {
        cx = mv.cx + Math.sin(t * mv.speed + mv.phase) * mv.range;
        w = mv.w; y = mv.y;
      }
      var half = w / 2;

      // 위로 뻗는 유도 빛기둥 (가장자리·위쪽이 부드럽게 사라지는 타원형 빛)
      var beamH = 330, bw = Math.min(half * 0.7, 70);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(cx, y);
      ctx.scale(bw / beamH, 1);
      var rg = ctx.createRadialGradient(0, 0, 0, 0, 0, beamH);
      rg.addColorStop(0, 'rgba(255,233,168,0.30)');
      rg.addColorStop(0.35, 'rgba(255,233,168,0.13)');
      rg.addColorStop(0.75, 'rgba(255,233,168,0.03)');
      rg.addColorStop(1, 'rgba(255,233,168,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, beamH, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 패드 바닥
      var g = ctx.createLinearGradient(0, y - 2, 0, y + 16);
      g.addColorStop(0, '#fff3c0');
      g.addColorStop(0.5, '#ffd98a');
      g.addColorStop(1, '#e8a94e');
      ctx.fillStyle = g;
      rrect(ctx, cx - half, y - 4, w, 17, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 유도등 4개 (차례로 반짝)
      for (var k = 0; k < 4; k++) {
        var lx = cx - half + (w * (k + 0.5)) / 4;
        var on = 0.45 + 0.55 * Math.max(0, Math.sin(t * 3.2 - k * 0.9));
        ctx.globalAlpha = on;
        ctx.fillStyle = '#fff8d8';
        ctx.beginPath(); ctx.arc(lx, y - 6, 3.4, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = on * 0.4;
        ctx.beginPath(); ctx.arc(lx, y - 6, 8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 가운데 H 표식 + 아래 화살표
      ctx.fillStyle = 'rgba(150,90,30,0.55)';
      ctx.fillRect(cx - 1.6, y + 3, 3.2, 7);
      ctx.beginPath();
      ctx.moveTo(cx - 7, y - 22); ctx.lineTo(cx, y - 12); ctx.lineTo(cx + 7, y - 22);
      ctx.strokeStyle = 'rgba(255,240,190,' + (0.5 + 0.35 * Math.sin(t * 4)) + ')';
      ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.stroke();
    }
  }

  /* ── 로켓 ───────────────────────────────────────────────── */
  function drawRocket(st, t) {
    var R = L.R * 1.28;
    ctx.save();
    ctx.translate(st.x, st.y);
    ctx.rotate(st.angle);

    // 그림자
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#241d47';
    ctx.beginPath(); ctx.ellipse(0, R * 1.05, R * 0.9, R * 0.22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 추력 불꽃
    if (st.thrusting && st.fuel > 0) {
      var fl = R * (1.2 + 0.5 * Math.sin(t * 38) + 0.3 * Math.random());
      var fg = ctx.createLinearGradient(0, R * 0.95, 0, R * 0.95 + fl);
      fg.addColorStop(0, 'rgba(255,236,190,0.95)');
      fg.addColorStop(0.45, 'rgba(255,178,122,0.85)');
      fg.addColorStop(1, 'rgba(255,140,110,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-R * 0.42, R * 0.9);
      ctx.quadraticCurveTo(-R * 0.2, R * 0.9 + fl * 0.8, 0, R * 0.9 + fl);
      ctx.quadraticCurveTo(R * 0.2, R * 0.9 + fl * 0.8, R * 0.42, R * 0.9);
      ctx.closePath(); ctx.fill();
      // 불꽃 심지
      ctx.fillStyle = 'rgba(255,255,235,0.9)';
      ctx.beginPath();
      ctx.ellipse(0, R * 1.0, R * 0.18, R * 0.34 * (0.8 + 0.3 * Math.random()), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 다리
    ctx.strokeStyle = '#d9b48c';
    ctx.lineWidth = R * 0.16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-R * 0.42, R * 0.72); ctx.lineTo(-R * 0.86, R * 1.04);
    ctx.moveTo(R * 0.42, R * 0.72); ctx.lineTo(R * 0.86, R * 1.04);
    ctx.stroke();

    // 날개
    ctx.fillStyle = '#ffc9b0';
    ctx.beginPath();
    ctx.moveTo(-R * 0.5, R * 0.1); ctx.lineTo(-R * 0.98, R * 0.86); ctx.lineTo(-R * 0.5, R * 0.72);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(R * 0.5, R * 0.1); ctx.lineTo(R * 0.98, R * 0.86); ctx.lineTo(R * 0.5, R * 0.72);
    ctx.closePath(); ctx.fill();

    // 몸통
    var bg = ctx.createLinearGradient(-R * 0.55, 0, R * 0.55, 0);
    bg.addColorStop(0, '#ffd9c6');
    bg.addColorStop(0.35, '#fffdf6');
    bg.addColorStop(0.75, '#fff4e4');
    bg.addColorStop(1, '#f3cdb0');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(0, -R * 1.62);
    ctx.bezierCurveTo(R * 0.62, -R * 1.1, R * 0.62, -R * 0.1, R * 0.5, R * 0.86);
    ctx.quadraticCurveTo(0, R * 1.02, -R * 0.5, R * 0.86);
    ctx.bezierCurveTo(-R * 0.62, -R * 0.1, -R * 0.62, -R * 1.1, 0, -R * 1.62);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,150,120,0.5)';
    ctx.lineWidth = R * 0.06;
    ctx.stroke();

    // 코 끝
    ctx.fillStyle = '#9fe3d6';
    ctx.beginPath();
    ctx.moveTo(0, -R * 1.62);
    ctx.bezierCurveTo(R * 0.36, -R * 1.36, R * 0.36, -R * 1.2, 0, -R * 1.14);
    ctx.bezierCurveTo(-R * 0.36, -R * 1.2, -R * 0.36, -R * 1.36, 0, -R * 1.62);
    ctx.closePath(); ctx.fill();

    // 창문
    ctx.fillStyle = '#8fd9ea';
    ctx.beginPath(); ctx.arc(0, -R * 0.36, R * 0.33, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = R * 0.07; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(-R * 0.1, -R * 0.46, R * 0.1, 0, Math.PI * 2); ctx.fill();

    // 배 띠
    ctx.fillStyle = '#d8cff5';
    ctx.fillRect(-R * 0.46, R * 0.34, R * 0.92, R * 0.16);

    ctx.restore();

    // 기울기 안내(착지 자세가 많이 기울면 살짝 경고)
    if (st.status === 'flying' && Math.abs(st.angle) > (st.stage.maxAngle * Math.PI / 180) * 0.9) {
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 10);
      ctx.strokeStyle = '#ff9a92';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(st.x, st.y, L.R * 2.1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  /* ── 파티클 ─────────────────────────────────────────────── */
  function spawnDust(x, y, n, color) {
    for (var i = 0; i < n; i++) {
      var a = -Math.PI * (0.15 + Math.random() * 0.7), sp = 20 + Math.random() * 70;
      particles.push({
        x: x, y: y, vx: Math.cos(a) * sp * (Math.random() < 0.5 ? -1 : 1),
        vy: Math.sin(a) * sp * 0.6, life: 0.7 + Math.random() * 0.6, max: 1.3,
        r: 3 + Math.random() * 5, color: color || 'rgba(255,240,200,0.75)'
      });
    }
  }
  function spawnSpark(x, y, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 220;
      particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        life: 0.6 + Math.random() * 0.9, max: 1.5, r: 2 + Math.random() * 4,
        color: ['#fff3c0', '#ffc9b0', '#ff9a92', '#9fe3d6'][(Math.random() * 4) | 0], gravity: 160
      });
    }
  }
  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += (p.gravity || 0) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.985; p.vy *= 0.985;
    }
  }
  function drawParticles() {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.max));
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* ── 그리기 ─────────────────────────────────────────────── */
  function draw() {
    var meta = L.WORLD_META[(S.stage && S.stage.world) || 'moon'] || L.WORLD_META.moon;
    var wkey = (S.stage && S.stage.world) || 'moon';

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    // 카메라
    var target;
    if (S.st && S.st.stage) {
      target = S.st.y - viewH * 0.58;
    } else {
      target = L.GROUND - viewH * 0.78;
    }
    var lo = -520, hi = Math.max(lo, L.GROUND + 130 - viewH);
    target = Math.max(lo, Math.min(hi, target));
    if (!camInit) { camY = target; camInit = true; }
    camY += (target - camY) * 0.12;

    var sx = 0, sy = 0;
    if (shake > 0) { sx = (Math.random() - 0.5) * shake; sy = (Math.random() - 0.5) * shake; }

    ctx.save();
    ctx.translate(sx * dpr / dpr, sy);
    ctx.scale(scale, scale);
    ctx.translate(0, -camY);

    drawSky(meta, camY, camY + viewH);
    drawStars(time);
    drawPlanet(meta, wkey, time);

    if (S.stage) {
      drawTerrain(meta, S.stage, time);
      drawPad(S.stage, time);
    }
    drawParticles();
    if (S.st && S.st.stage) drawRocket(S.st, time);

    ctx.restore();

    drawPadMarker();

    // 비네트 + 플래시
    if (flash > 0) {
      ctx.fillStyle = 'rgba(255,240,210,' + Math.min(0.5, flash) + ')';
      ctx.fillRect(0, 0, cssW, cssH);
    }
    var vg = ctx.createRadialGradient(cssW / 2, cssH * 0.45, cssH * 0.25, cssW / 2, cssH * 0.5, cssH * 0.95);
    vg.addColorStop(0, 'rgba(20,16,44,0)');
    vg.addColorStop(1, 'rgba(20,16,44,0.35)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, cssW, cssH);
  }


  /* 패드가 화면 아래로 벗어났을 때 방향·거리 안내 */
  function drawPadMarker() {
    if (!S.stage || !S.st || S.st.status !== 'flying') return;
    var pad = L.padAt(S.stage, S.st.t);
    if (!pad) return;
    var sy = (pad.y - camY) * scale;
    if (sy <= cssH - 10) return;
    var x = Math.max(30, Math.min(cssW - 30, pad.cx * scale));
    var y = cssH - 16;
    var dist = Math.max(0, Math.round(pad.y - (S.st.y + L.R)));
    ctx.save();
    ctx.globalAlpha = 0.94;
    ctx.fillStyle = 'rgba(36,29,71,0.72)';
    rrect(ctx, x - 46, y - 34, 92, 22, 11);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '700 12px "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('패드 ' + dist + 'm', x, y - 23);
    ctx.beginPath();
    ctx.moveTo(x, y + 4); ctx.lineTo(x - 8, y - 8); ctx.lineTo(x + 8, y - 8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  /* ── 화면 전환 ──────────────────────────────────────────── */
  function setScreen(name) {
    S.screen = name;
    elHome.classList.toggle('hidden', name !== 'home');
    elStages.classList.toggle('hidden', name !== 'stages');
    elHud.classList.toggle('hidden', name !== 'game');
    elControls.classList.toggle('hidden', name !== 'game');
    if (name === 'home') {
      elHomeProgress.textContent = clearedCount() + '/30';
      elHomeBest.textContent = '최고 ' + (save.best | 0);
    }
    resize();
  }

  function overlayPanel(html) {
    elPanel.innerHTML = html;
    elOverlay.classList.remove('hidden');
    S.overlay = true;
  }
  function closeOverlay() {
    elOverlay.classList.add('hidden');
    S.overlay = false;
  }

  /* ── 스테이지 시작 ──────────────────────────────────────── */
  function startStage(no) {
    no = Math.max(1, Math.min(30, no | 0));
    S.mode = 'stage'; S.no = no;
    S.stage = L.STAGES[no - 1];
    S.st = L.newState(S.stage);
    S.paused = false; S.overlay = false; S.resultTimer = 0;
    particles.length = 0; camInit = false; shake = 0;
    closeOverlay();
    setScreen('game');
    setMuteIcon();
    elStage.textContent = (Math.floor((no - 1) / 6) + 1) + '-' + (((no - 1) % 6) + 1) + ' ' + S.stage.title;
    elWorld.textContent = S.stage.worldName;
    renderStars(elStars, starOf(no));
    updateHud(true);
    if (!save.seen) {
      elCoach.classList.remove('hidden');
      save.seen = true; persist();
      S.coachTimer = 4.2;
    }
    Sound.resume();
  }

  function startRelay() {
    S.mode = 'relay'; S.relayDepth = 0; S.streak = 0;
    S.stage = L.relayStage(0);
    S.st = L.newState(S.stage);
    S.no = 0;
    S.paused = false; S.overlay = false;
    particles.length = 0; camInit = false; shake = 0;
    closeOverlay();
    setScreen('game');
    setMuteIcon();
    elWorld.textContent = '무한 릴레이';
    elStage.textContent = '연속 착륙 ' + S.streak + ' · 최고 ' + (save.best | 0);
    renderStars(elStars, Math.min(3, S.streak));
    updateHud(true);
    Sound.resume();
  }

  function nextRelay() {
    var carry = Math.min(100, S.st.fuel + 26);
    S.relayDepth++;
    S.streak++;
    if (S.streak > (save.best | 0)) { save.best = S.streak; persist(); }
    S.stage = L.relayStage(S.relayDepth);
    S.st = L.newState(S.stage);
    S.st.fuel = Math.min(S.stage.fuel, carry * S.stage.fuel / 100);
    S.st.fuelMax = S.stage.fuel;
    camInit = false;
    elStage.textContent = '연속 착륙 ' + S.streak + ' · 최고 ' + (save.best | 0);
    renderStars(elStars, Math.min(3, S.streak));
    toast('연속 착륙 ' + S.streak + '!');
    updateHud(true);
  }

  /* ── 착지 · 추락 ────────────────────────────────────────── */
  function onLanded() {
    var st = S.st, q = st.quality;
    Sound.setBoost(0);
    Sound.land(q);
    spawnDust(st.x, st.y + L.R, 18, 'rgba(255,244,214,0.8)');
    spawnSpark(st.x, st.y + L.R * 0.4, 10);
    shake = 3;

    if (S.mode === 'relay') {
      S.resultTimer = 1.15;               // 잠시 뒤 다음 패드로
      return;
    }
    var stars = q === 'perfect' ? 3 : (q === 'good' ? 2 : 1);
    var prev = starOf(S.no);
    if (stars > prev) { save.stages[String(S.no)] = stars; persist(); }
    renderStars(elStars, Math.max(prev, stars));
    S.resultTimer = 1.0;
  }

  function onCrashed() {
    var st = S.st;
    Sound.setBoost(0);
    Sound.crash();
    spawnSpark(st.x, st.y, 34);
    spawnDust(st.x, st.y + L.R, 14, 'rgba(120,100,150,0.5)');
    shake = 12; flash = 0.35;
    S.resultTimer = 1.05;
  }

  var REASON = {
    speed: '내려앉는 속도가 너무 빨랐어요. 부스터로 천천히!',
    drift: '옆으로 흐르는 속도가 컸어요. 자세를 세우고 살살 내려와요.',
    angle: '로켓이 많이 기울었어요. 똑바로 세워서 착지해요.',
    terrain: '패드가 아닌 지형에 부딪혔어요. 노란 패드를 겨냥!',
    side: '몸통이 먼저 닿았어요. 다리부터 사뿐히.',
    lost: '우주로 날아가 버렸어요. 화면 안에서 조종해요.',
    bounce: '너무 세게 튕겼어요. 살짝만 띄워요.'
  };

  function showResult() {
    if (S.mode === 'relay') {
      if (S.st.status === 'landed') { nextRelay(); return; }
      var best = save.best | 0;
      overlayPanel(
        '<div class="verdict fail">GAME OVER</div>' +
        '<h3>연속 착륙 ' + S.streak + '회</h3>' +
        '<p class="why">' + (REASON[S.st.reason] || '아쉽게 실패했어요.') + '</p>' +
        '<div class="stat-row">' +
        '<div class="stat"><span>이번 기록</span><b>' + S.streak + '</b></div>' +
        '<div class="stat"><span>최고 기록</span><b>' + best + '</b></div></div>' +
        '<div class="acts">' +
        '<button class="btn primary" data-act="relay-retry">다시 도전</button>' +
        '<button class="btn" data-act="home">홈으로</button></div>');
      return;
    }
    var q = S.st.quality;
    var stars = S.st.status === 'landed' ? (q === 'perfect' ? 3 : (q === 'good' ? 2 : 1)) : 0;
    var verdict = q === 'perfect' ? 'perfect' : (q === 'good' ? 'good' : (q === 'ok' ? 'ok' : 'fail'));
    var title = S.st.status === 'landed'
      ? (q === 'perfect' ? '사뿐히 착륙!' : (q === 'good' ? '착륙 성공!' : '간신히 착륙!'))
      : '아쉬워요!';
    var starsHtml = '';
    for (var i = 1; i <= 3; i++) starsHtml += '<i class="' + (i <= stars ? 'on' : '') + '">★</i>';
    var speed = S.st.landSpeed ? Math.round(S.st.landSpeed) : Math.round(Math.sqrt(S.st.vx * S.st.vx + S.st.vy * S.st.vy));
    var angle = S.st.landAngle ? S.st.landAngle : Math.abs(S.st.angle * 180 / Math.PI);
    var stats = S.st.status === 'landed'
      ? '<div class="stat-row">' +
        '<div class="stat"><span>속도</span><b>' + speed + '</b></div>' +
        '<div class="stat"><span>기울기</span><b>' + angle.toFixed(0) + '°</b></div>' +
        '<div class="stat"><span>남은 연료</span><b>' + Math.round(S.st.fuel) + '%</b></div></div>'
      : '';
    var nextBtn = (S.st.status === 'landed' && S.no < 30)
      ? '<button class="btn primary" data-act="next">다음 스테이지</button>' : '';
    var retryLabel = S.st.status === 'landed' ? '다시하기' : '다시 도전';
    overlayPanel(
      '<div class="verdict ' + verdict + '">' + (S.st.status === 'landed' ? (q === 'perfect' ? 'PERFECT' : 'GOOD LANDING') : 'CRASH') + '</div>' +
      '<h3>' + title + '</h3>' +
      (S.st.status === 'landed' ? '<div class="big-stars">' + starsHtml + '</div>' : '') +
      (S.st.status === 'landed' ? '' : '<p class="why">' + (REASON[S.st.reason] || '') + '</p>') +
      stats +
      '<div class="acts">' + nextBtn +
      '<button class="btn ' + (nextBtn ? '' : 'primary') + '" data-act="restart">' + retryLabel + '</button>' +
      '<button class="btn ghost" data-act="stages">스테이지 선택</button></div>');
  }

  /* ── HUD ────────────────────────────────────────────────── */
  function renderStars(el, n) {
    var h = '';
    for (var i = 1; i <= 3; i++) h += '<i class="' + (i <= n ? 'on' : '') + '">★</i>';
    el.innerHTML = h;
  }

  var hudCache = {};
  function updateHud(force) {
    if (!S.st) return;
    var st = S.st, stage = st.stage;
    var speed = Math.sqrt(st.vx * st.vx + st.vy * st.vy);
    var fuelPct = stage.fuel ? Math.max(0, Math.min(100, st.fuel / stage.fuel * 100)) : 0;
    var alt = Math.max(0, L.terrainY(stage.terrain, st.x) - (st.y + L.R));
    var span = stage.maxV * 1.55;
    var needle = Math.max(0, Math.min(100, speed / span * 100));
    // 속도계 구간을 스테이지 허용속도에 맞춘다: 초록(여유) · 노랑(한계까지) · 빨강(초과)
    if (hudCache.zoneFor !== stage.maxV) {
      hudCache.zoneFor = stage.maxV;
      elZoneG.style.flex = '0 0 ' + (stage.maxV * 0.55 / span * 100).toFixed(1) + '%';
      elZoneA.style.flex = '0 0 ' + (stage.maxV * 0.45 / span * 100).toFixed(1) + '%';
    }

    if (force || hudCache.speed !== Math.round(speed)) {
      hudCache.speed = Math.round(speed);
      elSpeed.textContent = hudCache.speed;
      elNeedle.style.left = needle.toFixed(1) + '%';
    }
    if (force || hudCache.fuel !== Math.round(fuelPct)) {
      hudCache.fuel = Math.round(fuelPct);
      elFuel.textContent = hudCache.fuel;
      elFuelFill.style.width = Math.max(2, fuelPct) + '%';
      document.body.classList.toggle('no-fuel', st.fuel <= 0.5);
    }
    if (force || hudCache.alt !== Math.round(alt)) {
      hudCache.alt = Math.round(alt);
      elAlt.textContent = hudCache.alt;
    }
    var w = stage.wind ? stage.wind.amp : 0;
    var wv = w ? L.windAt(stage, st.t) : 0;
    if (force || hudCache.wind !== Math.round(wv)) {
      hudCache.wind = Math.round(wv);
      if (!w) { elWindTxt.textContent = '바람 없음'; elWind.classList.remove('left'); }
      else {
        var arrow = wv >= 0 ? '→' : '←';
        var bars = Math.min(3, Math.max(1, Math.round(Math.abs(wv) / Math.max(1, w) * 3)));
        elWindTxt.textContent = '바람 ' + arrow + ' ' + '›'.repeat(bars);
        elWind.classList.toggle('left', wv < 0);
      }
    }
  }

  function toast(msg, ms) {
    elToast.textContent = msg;
    elToast.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { elToast.classList.add('hidden'); }, ms || 1200);
  }

  /* ── 입력 ────────────────────────────────────────────────── */
  function currentInput() {
    if (S.autoPilot && S.st) return L.autopilot(S.st, S.st.stage);
    var rot = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    if (keys.ArrowRight || keys.KeyD) rot += 1;
    if (keys.ArrowLeft || keys.KeyA) rot -= 1;
    var thr = (held.boost || keys.Space || keys.KeyZ || keys.KeyW) ? 1 : 0;
    return { rot: Math.max(-1, Math.min(1, rot)), thr: thr };
  }

  function bindHold(el, name) {
    var active = {};
    function down(e) {
      e.preventDefault();
      Sound.resume();
      active[e.pointerId] = true;
      held[name] = true;
      el.classList.add('pressed');
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      if (name === 'boost') Sound.setBoost(1);
    }
    function up(e) {
      if (active[e.pointerId]) delete active[e.pointerId];
      if (!Object.keys(active).length) {
        held[name] = false;
        el.classList.remove('pressed');
        if (name === 'boost') Sound.setBoost(0);
      }
    }
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  bindHold($('#btn-left'), 'left');
  bindHold($('#btn-right'), 'right');
  bindHold($('#btn-boost'), 'boost');

  document.addEventListener('keydown', function (e) {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
    keys[e.code] = true;
    if (e.code === 'Escape') {
      if (S.screen === 'stages') setScreen(S.stage && S.mode === 'stage' && S.st ? 'game' : 'home');
      else if (S.screen === 'game' && !S.overlay) pauseGame();
    }
    if (S.screen !== 'game') return;
    if (e.code === 'KeyP') { if (S.overlay) resumeGame(); else pauseGame(); }
    if (e.code === 'KeyM') toggleSound();
    if (e.code === 'KeyR' && !S.overlay && S.mode === 'stage') startStage(S.no);
    if (e.code === 'Enter' && S.overlay) {
      if (S.mode === 'stage' && S.st && S.st.status === 'landed' && S.no < 30) startStage(S.no + 1);
      else if (S.mode === 'relay' && S.st && S.st.status === 'crashed') startRelay();
    }
  });
  document.addEventListener('keyup', function (e) { keys[e.code] = false; });
  window.addEventListener('blur', function () {
    keys = {};
    held.left = held.right = held.boost = false;
    Sound.setBoost(0);
  });

  /* ── 일시정지 · 패널 ────────────────────────────────────── */
  function pauseGame() {
    if (!S.st || S.st.status !== 'flying') return;
    S.paused = true;
    Sound.setBoost(0);
    overlayPanel(
      '<div class="verdict ok">PAUSE</div><h3>잠시 멈춤</h3>' +
      '<p class="why">숨 고르고 다시 내려가요.</p>' +
      '<div class="acts">' +
      '<button class="btn primary" data-act="resume">계속하기</button>' +
      '<button class="btn" data-act="restart">다시하기</button>' +
      '<button class="btn ghost" data-act="home">홈으로</button></div>');
  }
  function resumeGame() {
    S.paused = false;
    closeOverlay();
  }

  function helpPanel() {
    overlayPanel(
      '<div class="verdict ok">HOW TO PLAY</div><h3>게임 방법</h3>' +
      '<ol class="help">' +
      '<li><b>◀ ▶</b> 로켓을 좌우로 기울여 방향을 잡아요.</li>' +
      '<li><b>부스터</b>를 누르면 역추진으로 속도가 줄어요.</li>' +
      '<li>노란 <b>착륙 패드</b> 위에 <b>천천히·똑바로</b> 내려앉히면 성공!</li>' +
      '<li>빠르거나 기울면 추락해요. 속도계 초록 구간을 지켜요.</li>' +
      '</ol>' +
      '<div class="legend"><span class="g">초록 안전</span><span class="a">노랑 주의</span><span class="r">빨강 위험</span></div>' +
      '<div class="acts"><button class="btn primary" data-act="close-help">알겠어요</button></div>');
  }

  function stagesPanel() {
    renderStageList();
    setScreen('stages');
  }

  function renderStageList() {
    var html = '';
    for (var w = 0; w < 5; w++) {
      var meta = ['moon', 'cheese', 'mars', 'ice', 'asteroid'][w];
      var names = L.WORLD_META[meta].name;
      var cnt = 0;
      html += '<div class="world-block"><div class="world-head">' +
        '<span class="dot" style="background:' + L.WORLD_META[meta].accent + '"></span>' + names +
        '<span class="cnt" data-cnt="' + w + '"></span></div><div class="stage-grid">';
      for (var i = 0; i < 6; i++) {
        var no = w * 6 + i + 1;
        var st = starOf(no);
        if (st > 0) cnt++;
        var lock = !unlocked(no);
        html += '<button class="stage-cell' + (lock ? ' locked' : '') + (st > 0 ? ' cleared' : '') + (no === S.no ? ' current' : '') +
          '" data-stage="' + no + '"' + (lock ? ' disabled' : '') + '>' + no +
          '<span class="st">' + [1, 2, 3].map(function (k) {
            return '<i class="' + (k <= st ? 'on' : '') + '">★</i>';
          }).join('') + '</span></button>';
      }
      html += '</div></div>';
    }
    elList.innerHTML = html;
    var blocks = elList.querySelectorAll('.world-head .cnt');
    for (var b = 0; b < blocks.length; b++) {
      var total = 0;
      for (var k = 1; k <= 6; k++) if (starOf(b * 6 + k) > 0) total++;
      blocks[b].textContent = total + '/6';
    }
    elList.querySelectorAll('.stage-cell').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.disabled) return;
        Sound.click();
        startStage(parseInt(btn.getAttribute('data-stage'), 10));
      });
    });
  }

  /* ── 버튼 ────────────────────────────────────────────────── */
  $('#btn-play').addEventListener('click', function () {
    Sound.resume(); Sound.click();
    var next = 1;
    for (var i = 1; i <= 30; i++) { if (starOf(i) > 0) next = Math.min(30, i + 1); }
    startStage(next);
  });
  $('#btn-stage').addEventListener('click', function () { Sound.resume(); Sound.click(); stagesPanel(); });
  $('#btn-relay').addEventListener('click', function () { Sound.resume(); Sound.click(); startRelay(); });
  $('#btn-help').addEventListener('click', function () { Sound.resume(); Sound.click(); helpPanel(); });
  $('#btn-stages-close').addEventListener('click', function () {
    Sound.click();
    setScreen(S.st ? 'game' : 'home');
  });
  $('#btn-back').addEventListener('click', function () {
    Sound.click();
    if (S.st && S.st.status === 'flying') pauseGame();
    else setScreen('home');
  });
  $('#btn-pause').addEventListener('click', function () {
    Sound.click();
    if (S.overlay) resumeGame(); else pauseGame();
  });
  $('#btn-sound').addEventListener('click', function () { toggleSound(); });

  function toggleSound() {
    save.sound = !save.sound; persist();
    Sound.setMuted(!save.sound);
    setMuteIcon();
    if (save.sound) Sound.click();
  }
  function setMuteIcon() {
    var b = $('#btn-sound');
    b.textContent = '♪';
    b.classList.toggle('muted', !save.sound);
    b.setAttribute('aria-label', save.sound ? '소리 끄기' : '소리 켜기');
    Sound.setMuted(!save.sound);
  }

  elPanel.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]');
    if (!t) return;
    var act = t.getAttribute('data-act');
    Sound.click();
    if (act === 'resume') resumeGame();
    else if (act === 'restart') { if (S.mode === 'relay') startRelay(); else startStage(S.no); }
    else if (act === 'next') { startStage(S.no + 1); }
    else if (act === 'stages') { closeOverlay(); stagesPanel(); }
    else if (act === 'home') { closeOverlay(); setScreen('home'); }
    else if (act === 'close-help') {
      closeOverlay();
      if (!S.st) setScreen('home');
    }
    else if (act === 'relay-retry') startRelay();
  });

  /* ── 메인 루프 ──────────────────────────────────────────── */
  var lastT = 0, acc = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    var dt = lastT ? Math.min(0.06, (ts - lastT) / 1000) : 0.016;
    lastT = ts;
    time += dt;

    if (shake > 0) shake = Math.max(0, shake - dt * 26);
    if (flash > 0) flash = Math.max(0, flash - dt * 1.6);
    updateParticles(dt);

    if (S.screen === 'game' && S.st && !S.paused && !S.overlay && S.st.status === 'flying') {
      acc += dt;
      var guard = 0;
      while (acc >= L.DT && guard < 12) {
        var before = S.st.fuel;
        L.step(S.st, currentInput(), L.DT);
        acc -= L.DT;
        guard++;
        if (before > 0 && S.st.fuel <= 0) Sound.fuel();
        if (S.st.status !== 'flying') break;
      }
      Sound.setBoost(S.st.thrusting ? 0.6 + 0.4 * Math.random() : 0);
      // 추진 중 연기
      if (S.st.thrusting && Math.random() < 0.5) {
        particles.push({
          x: S.st.x - Math.sin(S.st.angle) * L.R * 1.2,
          y: S.st.y + Math.cos(S.st.angle) * L.R * 1.2,
          vx: (Math.random() - 0.5) * 24, vy: 18 + Math.random() * 26,
          life: 0.5, max: 0.5, r: 2 + Math.random() * 3, color: 'rgba(255,214,170,0.7)'
        });
      }
      if (S.st.status === 'landed') onLanded();
      else if (S.st.status === 'crashed') onCrashed();
      updateHud(false);
    } else {
      Sound.setBoost(0);
      acc = 0;
    }

    // 결과 패널 타이밍
    if (S.resultTimer > 0) {
      S.resultTimer -= dt;
      if (S.resultTimer <= 0) {
        S.resultTimer = 0;
        if (S.mode === 'relay' && S.st.status === 'landed') nextRelay();
        else if (S.st.status !== 'flying') showResult();
      }
    }
    if (S.coachTimer > 0) {
      S.coachTimer -= dt;
      if (S.coachTimer <= 0) elCoach.classList.add('hidden');
    }

    draw();
  }

  /* ── 테스트 훅 (verify_game.py) ─────────────────────────── */
  window.GAME = {
    state: function () {
      return {
        screen: S.screen, mode: S.mode, stage: S.no, paused: S.paused,
        overlay: S.overlay, status: S.st ? S.st.status : null,
        reason: S.st ? S.st.reason : null, quality: S.st ? S.st.quality : null,
        fuel: S.st ? Math.round(S.st.fuel) : null,
        angle: S.st ? +S.st.angle.toFixed(3) : null,
        speed: S.st ? Math.round(Math.sqrt(S.st.vx * S.st.vx + S.st.vy * S.st.vy)) : null,
        alt: S.st ? Math.round(Math.max(0, L.terrainY(S.st.stage.terrain, S.st.x) - (S.st.y + L.R))) : null,
        stars: save.stages, best: save.best, streak: S.streak, relayDepth: S.relayDepth,
        autoPilot: S.autoPilot, savedSound: save.sound
      };
    },
    startStage: function (no) { startStage(no); },
    startRelay: function () { startRelay(); },
    setAutoPilot: function (v) { S.autoPilot = !!v; },
    pause: function () { pauseGame(); },
    resume: function () { resumeGame(); },
    help: function () { helpPanel(); },
    stagesPanel: function () { stagesPanel(); },
    goHome: function () { closeOverlay(); setScreen('home'); },
    closeOverlay: function () { closeOverlay(); },
    layout: function () {
      var hud = elHud.getBoundingClientRect();
      var area = elArea.getBoundingClientRect();
      var ctl = elControls.getBoundingClientRect();
      return {
        docW: document.documentElement.scrollWidth, docH: document.documentElement.scrollHeight,
        winW: window.innerWidth, winH: window.innerHeight,
        cvW: cv.clientWidth, cvH: cv.clientHeight,
        hudBottom: hud.bottom, canvasTop: area.top, canvasBottom: area.bottom,
        ctlTop: ctl.top, ctlBottom: ctl.bottom,
        scale: scale, camY: camY,
        hudVisible: !elHud.classList.contains('hidden'),
        ctlVisible: !elControls.classList.contains('hidden')
      };
    },
    toScreen: function (x, y) {
      var r = cv.getBoundingClientRect();
      return { x: r.left + x * scale, y: r.top + (y - camY) * scale };
    }
  };

  /* ── 부팅 ────────────────────────────────────────────────── */
  resize();
  setScreen('home');
  setMuteIcon();
  requestAnimationFrame(frame);
})();
