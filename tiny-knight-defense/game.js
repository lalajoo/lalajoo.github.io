/* =========================================================================
   꼬마 기사단 디펜스 · TINY KNIGHT MERGE — game.js
   렌더링 · 입력 · 사운드 · 화면 흐름 (규칙은 core.js)
   ========================================================================= */
(function () {
  "use strict";

  var T = TKD.TUNING;
  var STAGES = TKD.STAGES;
  var KEY = "tiny.knight.v1";

  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /* ------------------------------------------------------------- 상태 --- */
  var save = TKD.loadSave(localStorage.getItem(KEY));
  var run = null;
  var tiles = [];
  var view = {
    screen: "home",
    sel: -1,
    paused: false,
    press: null,
    fx: [],
    shake: 0,
    gateFlash: 0,
    t: 0,
    lastKills: 0,
    lastWall: 0,
    lastWave: 0,
    lastPhase: "",
    hudStage: "",
    hudWave: "",
    hudGold: -1,
    hudWall: -1,
    hint: ""
  };

  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* 저장 불가 */ }
  }

  /* ------------------------------------------------------------- 사운드 --- */
  var AC = null;
  var lastSfx = {};
  function ac() {
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    if (!AC) {
      try { AC = new C(); } catch (e) { return null; }
    }
    if (AC.state === "suspended") { try { AC.resume(); } catch (e) { /* 무시 */ } }
    return AC;
  }

  function tone(freq, dur, type, vol, slide, delay) {
    var a = ac();
    if (!a || save.muted) return;
    var t0 = a.currentTime + (delay || 0);
    var o = a.createOscillator();
    var g = a.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t0);
    if (slide && slide !== freq) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.12), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  var SFX = {
    summon: function () { tone(520, 0.1, "triangle", 0.1, 760); tone(780, 0.09, "sine", 0.06, 900, 0.05); },
    merge: function () { tone(523, 0.09, "triangle", 0.09); tone(659, 0.09, "triangle", 0.09, 659, 0.06); tone(784, 0.16, "triangle", 0.1, 784, 0.12); },
    move: function () { tone(340, 0.06, "sine", 0.06, 400); },
    swap: function () { tone(300, 0.06, "sine", 0.05, 260); },
    dismiss: function () { tone(420, 0.1, "sine", 0.07, 240); },
    bow: function () { tone(880, 0.06, "triangle", 0.05, 520); },
    magic: function () { tone(280, 0.14, "sine", 0.06, 820); },
    sword: function () { tone(180, 0.07, "square", 0.045, 120); },
    kill: function () { tone(620, 0.07, "sine", 0.05, 300); },
    boss: function () { tone(160, 0.3, "sawtooth", 0.08, 90); tone(110, 0.34, "sine", 0.07, 60, 0.06); },
    thud: function () { tone(96, 0.18, "sine", 0.10, 58); },
    wave: function () { tone(392, 0.1, "triangle", 0.07); tone(523, 0.14, "triangle", 0.07, 523, 0.09); },
    clear: function () { tone(523, 0.1, "triangle", 0.08); tone(659, 0.1, "triangle", 0.08, 659, 0.08); tone(784, 0.12, "triangle", 0.09, 784, 0.16); tone(1046, 0.22, "triangle", 0.09, 1046, 0.26); },
    win: function () { [523, 659, 784, 1046, 1318].forEach(function (f, i) { tone(f, 0.16, "triangle", 0.09, f, i * 0.11); }); },
    over: function () { [440, 370, 294, 220].forEach(function (f, i) { tone(f, 0.24, "sine", 0.09, f * 0.9, i * 0.14); }); },
    click: function () { tone(760, 0.05, "sine", 0.05); },
    bossWave: function () { tone(220, 0.2, "sawtooth", 0.07, 160); tone(330, 0.2, "square", 0.05, 220, 0.14); }
  };

  function sfx(name) {
    if (save.muted) return;
    var now = view.t;
    if (lastSfx[name] && now - lastSfx[name] < 0.045) return;
    lastSfx[name] = now;
    if (SFX[name]) SFX[name]();
  }

  /* ------------------------------------------------------------- 테마 --- */
  var THEMES = {
    meadow: {
      sky1: "#bfe8ff", sky2: "#e2f7e2", sky3: "#f5fce4", sun: "#ffe98a",
      hillFar: "#aade88", hillNear: "#8dd068", grass: "#9ada6c", grassDark: "#86c85c",
      road: "#efdfb4", roadDark: "#e2ce9c", stone: "#f1e6d1", stoneDark: "#d6c5a7",
      gate: "#ab7341", banner: "#ef7264"
    },
    forest: {
      sky1: "#a9ddea", sky2: "#cceccd", sky3: "#eaf7d9", sun: "#f6f2ac",
      hillFar: "#82bb79", hillNear: "#63a661", grass: "#86c56b", grassDark: "#6fae57",
      road: "#e6d5ac", roadDark: "#d3bf92", stone: "#e8e3cd", stoneDark: "#c9c3a7",
      gate: "#8c6136", banner: "#8fd0a0"
    },
    desert: {
      sky1: "#ffd9a3", sky2: "#ffeccb", sky3: "#fff8e4", sun: "#ffcf6b",
      hillFar: "#e2c088", hillNear: "#d2a96b", grass: "#e8cb90", grassDark: "#d6b478",
      road: "#f7e8c4", roadDark: "#e6d3a6", stone: "#f5e6c9", stoneDark: "#dcc79f",
      gate: "#a9713f", banner: "#e07a4f"
    },
    ice: {
      sky1: "#c4e7f8", sky2: "#e0f4fc", sky3: "#f4fcff", sun: "#ecfbff",
      hillFar: "#c1e0ec", hillNear: "#a8d2e2", grass: "#d8eff5", grassDark: "#c3e2ec",
      road: "#eef8fb", roadDark: "#d5e9f1", stone: "#f2f9fc", stoneDark: "#cfe2ec",
      gate: "#93aebe", banner: "#8fc4e8"
    },
    dark: {
      sky1: "#5b5172", sky2: "#8b6b7c", sky3: "#c58c78", sun: "#ffb27a",
      hillFar: "#6b6257", hillNear: "#544c45", grass: "#6b6f56", grassDark: "#585d49",
      road: "#8c8577", roadDark: "#76705f", stone: "#8d8394", stoneDark: "#6d6477",
      gate: "#5b4a45", banner: "#c9553f"
    },
    endless: {
      sky1: "#f7c9a8", sky2: "#fce3c4", sky3: "#fff6e2", sun: "#ffe08a",
      hillFar: "#b8c98a", hillNear: "#96bd72", grass: "#a3cf79", grassDark: "#8cbd66",
      road: "#f2e3bb", roadDark: "#e3d0a1", stone: "#f0e4cd", stoneDark: "#d6c4a5",
      gate: "#a9713f", banner: "#e98a63"
    }
  };

  /* ------------------------------------------------------------- 유닛 아트 --- */
  var TAG = { knight: "기사", archer: "궁수", mage: "마법사" };
  var TAG_SHORT = { knight: "⚔", archer: "🏹", mage: "🔮" };

  var UNIT_SVG = {
    knight:
      '<svg class="u-svg" viewBox="0 0 100 100" aria-hidden="true">' +
      '<ellipse cx="50" cy="91" rx="24" ry="4.6" fill="#3f6b31" opacity="0.18"/>' +
      '<path d="M29 89c1-16 9-24 21-24s20 8 21 24z" fill="#8fb3d9"/>' +
      '<rect x="36" y="57" width="28" height="27" rx="10" fill="#c9d8ec"/>' +
      '<rect x="36" y="57" width="28" height="9" rx="4.5" fill="#a9bfda"/>' +
      '<circle cx="50" cy="39" r="17" fill="#f4f8fe" stroke="#b6c6dc" stroke-width="2"/>' +
      '<rect x="38" y="34" width="24" height="11" rx="5.5" fill="#7b8ea8"/>' +
      '<path d="M42 39.5h16" stroke="#42566e" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M50 22c1-6 5-9 11-9-1 6-5 8-8 9z" fill="#ef7264"/>' +
      '<circle cx="31" cy="68" r="10.5" fill="#f7c34c" stroke="#d29a22" stroke-width="2"/>' +
      '<path d="M31 61.5l2 4 4.4.6-3.2 3.1.8 4.4-4-2.1-4 2.1.8-4.4-3.2-3.1 4.4-.6z" fill="#fff8dd"/>' +
      '<path d="M67 64l7-13" stroke="#e8f0fa" stroke-width="4.2" stroke-linecap="round"/>' +
      '<path d="M63 69l6-5" stroke="#c9a24a" stroke-width="3.6" stroke-linecap="round"/>' +
      "</svg>",
    archer:
      '<svg class="u-svg" viewBox="0 0 100 100" aria-hidden="true">' +
      '<ellipse cx="50" cy="91" rx="22" ry="4.6" fill="#3f6b31" opacity="0.18"/>' +
      '<path d="M33 89c1-15 8-22 17-22s16 7 17 22z" fill="#7fc79a"/>' +
      '<path d="M35 71h30v5H35z" fill="#5fb27f" opacity="0.45"/>' +
      '<circle cx="50" cy="44" r="15" fill="#ffe9cd" stroke="#e6c9a2" stroke-width="2"/>' +
      '<path d="M35 44c0-12 7-18 15-18s15 6 15 18c0 0-6-5.5-15-5.5S35 44 35 44z" fill="#5fb27f"/>' +
      '<circle cx="44" cy="45" r="2.2" fill="#5d4b3b"/><circle cx="56" cy="45" r="2.2" fill="#5d4b3b"/>' +
      '<path d="M47 51.5q3 2.4 6 0" stroke="#c98d6b" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
      '<path d="M70 33c9.5 6 9.5 22 0 28" fill="none" stroke="#b9783f" stroke-width="3.4" stroke-linecap="round"/>' +
      '<path d="M70 33v28" stroke="#fff6e0" stroke-width="1.2"/>' +
      '<path d="M62 47h20" stroke="#c9a24a" stroke-width="2.2" stroke-linecap="round"/>' +
      '<path d="M78 43.6l4.2 3.4-4.2 3.4" fill="none" stroke="#c9a24a" stroke-width="2" stroke-linecap="round"/>' +
      "</svg>",
    mage:
      '<svg class="u-svg" viewBox="0 0 100 100" aria-hidden="true">' +
      '<ellipse cx="50" cy="91" rx="23" ry="4.6" fill="#3f6b31" opacity="0.18"/>' +
      '<path d="M31 89c1-16 9-24 19-24s18 8 19 24z" fill="#9a8ce0"/>' +
      '<path d="M50 65l-8 24h16z" fill="#8a7bd4" opacity="0.75"/>' +
      '<circle cx="50" cy="45" r="14" fill="#ffe9cd" stroke="#e6c9a2" stroke-width="2"/>' +
      '<path d="M34 40l16-22 16 22c-5-3-10-4-16-4s-11 1-16 4z" fill="#6f5fc9"/>' +
      '<path d="M50 20l2.2 4.6 5 .7-3.6 3.4.9 4.9-4.5-2.4-4.5 2.4.9-4.9-3.6-3.4 5-.7z" fill="#ffe07a"/>' +
      '<circle cx="45" cy="46" r="2" fill="#5d4b3b"/><circle cx="55" cy="46" r="2" fill="#5d4b3b"/>' +
      '<path d="M70 89V54" stroke="#a9744a" stroke-width="3.6" stroke-linecap="round"/>' +
      '<circle cx="70" cy="49" r="7.4" fill="#9fe4f4" opacity="0.95"/>' +
      '<circle cx="67.6" cy="46.8" r="2.4" fill="#ffffff"/>' +
      "</svg>"
  };

  /* ------------------------------------------------------------- 캔버스 --- */
  var cv = $("field");
  var ctx = cv.getContext("2d");
  var W = 0, H = 0, DPR = 1;

  function fitCanvas() {
    var r = cv.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    DPR = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function roundRect(x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  var GROUND_TOP = 0.40;
  var GROUND_BOT = 0.80;
  function fy(v) {
    var c = v < -8 ? -8 : (v > 100 ? 100 : v);
    return H * (GROUND_TOP + (GROUND_BOT - GROUND_TOP) * (c / 100));
  }
  function fx(x) { return x / 100 * W; }

  function theme() {
    if (!run) return THEMES.meadow;
    if (run.mode === "endless") return THEMES.endless;
    var k = STAGES[Math.min(STAGES.length - 1, Math.max(0, run.stage - 1))].theme;
    return THEMES[k] || THEMES.meadow;
  }

  function draw() {
    if (!run) return;
    if (!W) fitCanvas();
    var th = theme();
    var t = view.t;

    ctx.clearRect(0, 0, W, H);

    /* 성문 피격 흔들림 */
    var shakeM = view.shake > 0.01 ? view.shake * Math.min(W, H) * 0.022 : 0;
    if (shakeM) {
      ctx.save();
      ctx.translate(Math.sin(t * 63) * shakeM, Math.cos(t * 77) * shakeM);
    }

    /* 하늘 */
    var sky = ctx.createLinearGradient(0, 0, 0, H * 0.85);
    sky.addColorStop(0, th.sky1);
    sky.addColorStop(0.5, th.sky2);
    sky.addColorStop(1, th.sky3);
    ctx.fillStyle = sky;
    ctx.fillRect(-shakeM - 2, -shakeM - 2, W + shakeM * 2 + 4, H + shakeM * 2 + 4);

    /* 해 */
    var sx = W * 0.79, sy = H * 0.14, sr = Math.min(W, H) * 0.075;
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = th.sun;
    ctx.beginPath(); ctx.arc(sx, sy, sr * 2.9, 0, 6.2832); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = th.sun;
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 6.2832); ctx.fill();

    /* 구름 */
    ctx.fillStyle = "#ffffff";
    for (var i = 0; i < 3; i++) {
      var cw = W * (0.10 + i * 0.015);
      var cx = ((W * (0.18 + i * 0.31) + t * (4 + i * 2)) % (W + cw * 3)) - cw * 1.5;
      var cy = H * (0.08 + i * 0.05);
      ctx.globalAlpha = 0.85 - i * 0.12;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw, cw * 0.45, 0, 0, 6.2832);
      ctx.ellipse(cx + cw * 0.6, cy + cw * 0.1, cw * 0.62, cw * 0.36, 0, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* 먼 언덕 */
    ctx.fillStyle = th.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, H * (GROUND_TOP + 0.015));
    ctx.bezierCurveTo(W * 0.18, H * (GROUND_TOP - 0.055), W * 0.34, H * (GROUND_TOP + 0.03), W * 0.52, H * (GROUND_TOP - 0.012));
    ctx.bezierCurveTo(W * 0.72, H * (GROUND_TOP - 0.055), W * 0.84, H * (GROUND_TOP + 0.02), W, H * (GROUND_TOP - 0.02));
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

    /* 들판 */
    ctx.fillStyle = th.grass;
    ctx.beginPath();
    ctx.moveTo(0, H * (GROUND_TOP + 0.05));
    ctx.bezierCurveTo(W * 0.22, H * (GROUND_TOP + 0.005), W * 0.42, H * (GROUND_TOP + 0.075), W * 0.62, H * (GROUND_TOP + 0.03));
    ctx.bezierCurveTo(W * 0.82, H * (GROUND_TOP - 0.005), W * 0.92, H * (GROUND_TOP + 0.045), W, H * (GROUND_TOP + 0.02));
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

    /* 잔디 결 */
    ctx.fillStyle = th.grassDark;
    ctx.globalAlpha = 0.26;
    for (var gx = 0; gx < 6; gx++) {
      ctx.beginPath();
      ctx.ellipse(W * (0.08 + gx * 0.17), H * (GROUND_TOP + 0.10 + (gx % 3) * 0.075), W * 0.09, H * 0.014, 0, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* 길 */
    var rTop = W * 0.075, rBot = W * 0.30;
    var roadTop = H * (GROUND_TOP + 0.075);
    ctx.fillStyle = th.road;
    ctx.beginPath();
    ctx.moveTo(W / 2 - rTop, roadTop + H * 0.05);
    ctx.quadraticCurveTo(W / 2, roadTop - H * 0.035, W / 2 + rTop, roadTop + H * 0.05);
    ctx.lineTo(W / 2 + rBot, H * (GROUND_BOT - 0.008));
    ctx.lineTo(W / 2 - rBot, H * (GROUND_BOT - 0.008));
    ctx.closePath(); ctx.fill();

    ctx.fillStyle = th.roadDark;
    ctx.globalAlpha = 0.40;
    for (var st = 0; st < 9; st++) {
      var pp = st / 9;
      var yy = roadTop + H * 0.06 + pp * (H * (GROUND_BOT - 0.02) - roadTop - H * 0.06);
      var rr = (rTop + (rBot - rTop) * pp) * 0.8;
      ctx.beginPath();
      ctx.ellipse(W / 2 + Math.sin(st * 2.1) * rr * 0.4, yy, rr * 0.15, H * 0.007, 0, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* 덤불 */
    var bush = [[0.055, 0.52, 1], [0.945, 0.50, 0.85], [0.13, 0.70, 1.15], [0.88, 0.69, 1.0]];
    for (var bi = 0; bi < bush.length; bi++) {
      var bx = W * bush[bi][0], by = H * bush[bi][1], bs = bush[bi][2] * Math.min(W, H) * 0.033;
      ctx.fillStyle = th.hillNear;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.ellipse(bx, by, bs * 1.3, bs, 0, 0, 6.2832);
      ctx.ellipse(bx + bs, by + bs * 0.16, bs * 0.9, bs * 0.72, 0, 0, 6.2832);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.beginPath();
      ctx.ellipse(bx - bs * 0.3, by - bs * 0.35, bs * 0.5, bs * 0.26, 0, 0, 6.2832);
      ctx.fill();
    }

    /* 몬스터 */
    var list = run.enemies;
    for (var ei = 0; ei < list.length; ei++) {
      var e = list[ei];
      drawMonster(e, th, t);
    }

    /* 투사체 */
    for (var si = 0; si < run.shots.length; si++) drawShot(run.shots[si]);

    /* 성벽 */
    drawWall(th, run.wall / run.wallMax);

    /* 이펙트 */
    drawFx();

    if (shakeM) ctx.restore();
  }

  function drawMonster(e, th, t) {
    var x = fx(e.x);
    var y = fy(e.y);
    var PX = Math.min(W, H) / 100;
    var wob = Math.sin(t * 6 + e.id * 1.7);
    ctx.save();
    ctx.translate(x, y);

    /* 그림자 */
    var shadowW = e.k === "boss" ? 11.5 : e.k === "orc" ? 8.2 : e.k === "goblin" ? 6.6 : 6.0;
    ctx.fillStyle = "rgba(60,90,40,0.16)";
    ctx.beginPath();
    ctx.ellipse(0, 0, shadowW * PX, 1.8 * PX, 0, 0, 6.2832);
    ctx.fill();

    if (e.k === "slime") {
      var r = 6.6 * PX;
      var sq = 1 + wob * 0.07;
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.bezierCurveTo(-r * 1.02, -r * 1.42 * sq, -r * 0.55, -r * 1.6 * sq, 0, -r * 1.6 * sq);
      ctx.bezierCurveTo(r * 0.55, -r * 1.6 * sq, r * 1.02, -r * 1.42 * sq, r, 0);
      ctx.closePath();
      ctx.fillStyle = "#9ee07a";
      ctx.fill();
      ctx.strokeStyle = "#77bf52"; ctx.lineWidth = 1.6 * PX / 3; ctx.stroke();
      ctx.fillStyle = "#d6f7bd";
      ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 1.15, r * 0.24, r * 0.16, -0.5, 0, 6.2832); ctx.fill();
      ctx.fillStyle = "#3d5c2e";
      ctx.beginPath(); ctx.arc(-r * 0.32, -r * 0.72, r * 0.15, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(r * 0.32, -r * 0.72, r * 0.15, 0, 6.2832); ctx.fill();
    } else if (e.k === "goblin") {
      var g = 7.4 * PX;
      ctx.fillStyle = "#8fce72";
      ctx.beginPath(); ctx.ellipse(0, -g * 0.55, g * 0.78, g * 0.9, 0, 0, 6.2832); ctx.fill();
      /* 귀 */
      ctx.beginPath();
      ctx.moveTo(-g * 0.68, -g * 0.95); ctx.lineTo(-g * 1.3, -g * 1.25); ctx.lineTo(-g * 0.62, -g * 0.55);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(g * 0.68, -g * 0.95); ctx.lineTo(g * 1.3, -g * 1.25); ctx.lineTo(g * 0.62, -g * 0.55);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#6fae57";
      ctx.beginPath(); ctx.ellipse(0, -g * 0.75, g * 0.5, g * 0.3, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = "#fff6e0";
      ctx.beginPath(); ctx.arc(-g * 0.26, -g * 0.62, g * 0.17, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(g * 0.26, -g * 0.62, g * 0.17, 0, 6.2832); ctx.fill();
      ctx.fillStyle = "#3d4a2c";
      ctx.beginPath(); ctx.arc(-g * 0.26, -g * 0.62, g * 0.08, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(g * 0.26, -g * 0.62, g * 0.08, 0, 6.2832); ctx.fill();
      /* 몽둥이 */
      ctx.strokeStyle = "#a9744a"; ctx.lineWidth = g * 0.16; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(g * 0.62, -g * 0.5); ctx.lineTo(g * 1.05, -g * 1.0); ctx.stroke();
      ctx.fillStyle = "#8a5c33";
      ctx.beginPath(); ctx.arc(g * 1.1, -g * 1.1, g * 0.22, 0, 6.2832); ctx.fill();
    } else if (e.k === "orc") {
      var o = 9.4 * PX;
      ctx.fillStyle = "#a08a63";
      ctx.beginPath(); ctx.ellipse(0, -o * 0.5, o * 0.72, o * 0.8, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = "#8e7952";
      ctx.beginPath(); ctx.ellipse(0, -o * 1.05, o * 0.6, o * 0.52, 0, 0, 6.2832); ctx.fill();
      /* 뿔투구 */
      ctx.fillStyle = "#b9b0a0";
      ctx.beginPath(); ctx.moveTo(-o * 0.6, -o * 1.25); ctx.quadraticCurveTo(0, -o * 1.95, o * 0.6, -o * 1.25); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#8f8677"; ctx.lineWidth = o * 0.1;
      ctx.beginPath(); ctx.moveTo(-o * 0.6, -o * 1.25); ctx.lineTo(-o * 0.95, -o * 1.75); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(o * 0.6, -o * 1.25); ctx.lineTo(o * 0.95, -o * 1.75); ctx.stroke();
      ctx.fillStyle = "#5d4b3b";
      ctx.beginPath(); ctx.arc(-o * 0.24, -o * 1.0, o * 0.1, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(o * 0.24, -o * 1.0, o * 0.1, 0, 6.2832); ctx.fill();
      /* 도끼 */
      ctx.strokeStyle = "#8a6a44"; ctx.lineWidth = o * 0.14; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(o * 0.7, -o * 0.3); ctx.lineTo(o * 1.15, -o * 1.25); ctx.stroke();
      ctx.fillStyle = "#cfd6dd";
      ctx.strokeStyle = "#8f8677";
      ctx.lineWidth = o * 0.07;
      ctx.beginPath();
      ctx.moveTo(o * 1.0, -o * 1.35); ctx.lineTo(o * 1.5, -o * 1.2); ctx.lineTo(o * 1.2, -o * 0.85);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      /* boss */
      var b = 13.0 * PX;
      var bob = Math.sin(t * 2.6) * b * 0.04;
      ctx.translate(0, bob);
      ctx.fillStyle = "rgba(70,50,90,0.2)";
      ctx.beginPath(); ctx.ellipse(0, 0, b * 1.05, b * 0.26, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = "#7a5f8f";
      ctx.beginPath(); ctx.ellipse(0, -b * 0.72, b * 0.86, b * 0.92, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = "#8d6fa3";
      ctx.beginPath(); ctx.ellipse(0, -b * 1.2, b * 0.64, b * 0.56, 0, 0, 6.2832); ctx.fill();
      /* 뿔 */
      ctx.fillStyle = "#efe3cf";
      ctx.beginPath();
      ctx.moveTo(-b * 0.5, -b * 1.55); ctx.quadraticCurveTo(-b * 0.95, -b * 2.1, -b * 0.2, -b * 2.25);
      ctx.quadraticCurveTo(-b * 0.45, -b * 1.9, -b * 0.28, -b * 1.6);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(b * 0.5, -b * 1.55); ctx.quadraticCurveTo(b * 0.95, -b * 2.1, b * 0.2, -b * 2.25);
      ctx.quadraticCurveTo(b * 0.45, -b * 1.9, b * 0.28, -b * 1.6);
      ctx.closePath(); ctx.fill();
      /* 눈 */
      ctx.fillStyle = "#ffe98a";
      ctx.beginPath(); ctx.ellipse(-b * 0.3, -b * 1.2, b * 0.17, b * 0.13, 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(b * 0.3, -b * 1.2, b * 0.17, b * 0.13, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = "#b3473f";
      ctx.beginPath(); ctx.arc(-b * 0.3, -b * 1.2, b * 0.07, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(b * 0.3, -b * 1.2, b * 0.07, 0, 6.2832); ctx.fill();
      /* 왕관 */
      ctx.fillStyle = "#f7c34c";
      ctx.beginPath();
      ctx.moveTo(-b * 0.45, -b * 1.72);
      ctx.lineTo(-b * 0.45, -b * 2.0);
      ctx.lineTo(-b * 0.22, -b * 1.86);
      ctx.lineTo(0, -b * 2.1);
      ctx.lineTo(b * 0.22, -b * 1.86);
      ctx.lineTo(b * 0.45, -b * 2.0);
      ctx.lineTo(b * 0.45, -b * 1.72);
      ctx.closePath(); ctx.fill();
    }

    /* 체력 바 */
    if (e.hp < e.hpMax) {
      var bw = (e.k === "boss" ? 28 : 15) * PX;
      var by = (e.k === "boss" ? -31 : e.k === "orc" ? -19 : e.k === "goblin" ? -13 : -11.5) * PX;
      ctx.fillStyle = "rgba(60,50,40,0.28)";
      roundRect(-bw / 2, by, bw, Math.max(2.4, 1.1 * PX), 2);
      ctx.fill();
      ctx.fillStyle = e.k === "boss" ? "#e0574f" : "#7fd05a";
      roundRect(-bw / 2, by, bw * Math.max(0, e.hp / e.hpMax), Math.max(2.4, 1.1 * PX), 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawShot(sh) {
    var x = fx(sh.x), y = fy(sh.y);
    var PX = Math.min(W, H) / 100;
    ctx.save();
    ctx.translate(x, y);
    if (sh.t === "archer") {
      var ang = Math.atan2(sh.ly - sh.y, sh.lx - sh.x);
      ctx.rotate(ang + Math.PI / 2);
      ctx.strokeStyle = "#b9783f";
      ctx.lineWidth = Math.max(1.6, 0.55 * PX);
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0, 2.6 * PX); ctx.lineTo(0, -2.4 * PX); ctx.stroke();
      ctx.fillStyle = "#e8eef7";
      ctx.beginPath();
      ctx.moveTo(0, -3.2 * PX); ctx.lineTo(-0.7 * PX, -1.8 * PX); ctx.lineTo(0.7 * PX, -1.8 * PX);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#8fd8c4";
      ctx.lineWidth = Math.max(1, 0.32 * PX);
      ctx.beginPath(); ctx.moveTo(-0.6 * PX, 2.4 * PX); ctx.lineTo(0, 0.9 * PX); ctx.lineTo(0.6 * PX, 2.4 * PX); ctx.stroke();
    } else {
      var r = Math.max(2.4, 1.15 * PX) * (1 + Math.sin(view.t * 18 + sh.id) * 0.12);
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = "#9fe4f4";
      ctx.beginPath(); ctx.arc(0, 0, r * 2.1, 0, 6.2832); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#c8f3ff";
      ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.2832); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(-r * 0.28, -r * 0.28, r * 0.42, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }

  function drawWall(th, ratio) {
    var y0 = H * (GROUND_BOT - 0.008);
    var hh = H - y0 + 1;
    var bw = W / 11;

    /* 성벽 본체 */
    ctx.fillStyle = th.stone;
    ctx.fillRect(-1, y0, W + 2, hh);

    /* 총안 */
    for (var i = 0; i < 11; i++) {
      if (i % 2 === 0) ctx.fillRect(i * bw, y0 - H * 0.024, bw * 0.70, H * 0.025);
    }

    /* 벽돌 결 */
    ctx.strokeStyle = th.stoneDark;
    ctx.lineWidth = Math.max(1, W * 0.0035);
    ctx.globalAlpha = 0.75;
    for (var r = 0; r < 3; r++) {
      var yy = y0 + H * 0.028 + r * H * 0.030;
      ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke();
    }
    for (var c = 0; c < 22; c++) {
      var xx = c * bw * 0.5 + ((c % 2) ? bw * 0.25 : 0);
      ctx.beginPath(); ctx.moveTo(xx, y0 + H * 0.028); ctx.lineTo(xx, y0 + H * 0.088); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    /* 문 */
    var hh2 = H - y0;
    var gh = hh2 * 0.90;
    var gw = Math.min(W * 0.22, gh * 1.02);
    var gx = W / 2 - gw / 2;
    var gTop = H - gh;
    var rad = gw / 2;
    ctx.fillStyle = th.gate;
    ctx.beginPath();
    ctx.moveTo(gx, H);
    ctx.lineTo(gx, gTop + rad);
    ctx.arc(W / 2, gTop + rad, rad, Math.PI, 0);
    ctx.lineTo(gx + gw, H);
    ctx.closePath();
    ctx.fill();

    /* 문 테두리 */
    ctx.strokeStyle = th.stoneDark;
    ctx.lineWidth = Math.max(2, W * 0.012);
    ctx.beginPath();
    ctx.moveTo(gx, H);
    ctx.lineTo(gx, gTop + rad);
    ctx.arc(W / 2, gTop + rad, rad, Math.PI, 0);
    ctx.lineTo(gx + gw, H);
    ctx.stroke();

    ctx.strokeStyle = "rgba(70,45,25,0.5)";
    ctx.lineWidth = Math.max(1, W * 0.004);
    for (var p = 1; p < 4; p++) {
      var px = gx + (gw / 4) * p;
      ctx.beginPath(); ctx.moveTo(px, gTop + rad * 0.55); ctx.lineTo(px, H); ctx.stroke();
    }
    ctx.fillStyle = "#efe3ca";
    for (var s2 = 0; s2 < 4; s2++) {
      ctx.beginPath();
      ctx.arc(gx + gw * (0.22 + s2 * 0.19), gTop + rad * 1.18, Math.max(1.2, W * 0.005), 0, 6.2832);
      ctx.fill();
    }

    /* 문 손상 */
    if (ratio < 0.55) {
      ctx.globalAlpha = clamp((0.55 - ratio) * 2, 0, 0.55);
      ctx.fillStyle = "#5c4436";
      ctx.beginPath();
      ctx.moveTo(W / 2 - gw * 0.28, gTop + rad * 0.9);
      ctx.lineTo(W / 2 - gw * 0.04, gTop + rad * 1.6);
      ctx.lineTo(W / 2 - gw * 0.2, H);
      ctx.lineTo(W / 2 - gw * 0.46, H);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    /* 깃발 */
    var flagY = y0 - H * 0.020;
    [[W * 0.20, th.banner], [W * 0.80, th.banner]].forEach(function (f) {
      ctx.strokeStyle = "#9a7c56";
      ctx.lineWidth = Math.max(1.4, W * 0.006);
      ctx.beginPath(); ctx.moveTo(f[0], flagY); ctx.lineTo(f[0], flagY - H * 0.075); ctx.stroke();
      var wave = Math.sin(view.t * 4 + f[0]) * W * 0.006;
      ctx.fillStyle = f[1];
      ctx.beginPath();
      ctx.moveTo(f[0], flagY - H * 0.075);
      ctx.quadraticCurveTo(f[0] + W * 0.05, flagY - H * 0.068 + wave, f[0] + W * 0.062, flagY - H * 0.048);
      ctx.quadraticCurveTo(f[0] + W * 0.03, flagY - H * 0.052 - wave, f[0], flagY - H * 0.040);
      ctx.closePath();
      ctx.fill();
    });

    /* 피격 섬광 */
    if (view.gateFlash > 0) {
      ctx.globalAlpha = clamp(view.gateFlash, 0, 1) * 0.5;
      ctx.fillStyle = "#e0574f";
      ctx.fillRect(0, y0, W, hh);
      ctx.globalAlpha = 1;
    }
  }

  function drawFx() {
    for (var i = 0; i < view.fx.length; i++) {
      var f = view.fx[i];
      var k = f.age / f.life;
      var x = fx(f.x), y = fy(f.y);
      var PX = Math.min(W, H) / 100;
      ctx.save();
      if (f.t === "slash") {
        ctx.globalAlpha = (1 - k) * 0.9;
        ctx.strokeStyle = "#fff6c9";
        ctx.lineWidth = Math.max(2, 1.6 * PX) * (1 - k * 0.4);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(x, y, 7 * PX * (0.7 + k * 0.7), Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
        ctx.strokeStyle = "#f7c34c";
        ctx.lineWidth = Math.max(1, 0.7 * PX);
        ctx.beginPath();
        ctx.arc(x, y, 8.4 * PX * (0.7 + k * 0.7), Math.PI * 0.2, Math.PI * 0.8);
        ctx.stroke();
      } else if (f.t === "poof") {
        ctx.globalAlpha = (1 - k) * 0.85;
        ctx.fillStyle = "#ffffff";
        for (var s = 0; s < 6; s++) {
          var ang = (s / 6) * 6.2832 + f.seed;
          var d = (2 + k * 7) * PX;
          ctx.beginPath();
          ctx.arc(x + Math.cos(ang) * d, y + Math.sin(ang) * d * 0.7, (1.6 - k) * PX, 0, 6.2832);
          ctx.fill();
        }
      } else if (f.t === "text") {
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = f.color || "#ffffff";
        ctx.font = "900 " + Math.max(9, 3.1 * PX) + "px " + getComputedStyle(document.body).fontFamily;
        ctx.textAlign = "center";
        ctx.strokeStyle = "rgba(80,60,30,0.5)";
        ctx.lineWidth = Math.max(1.5, 0.5 * PX);
        ctx.strokeText(f.text, x, y - k * 5 * PX);
        ctx.fillText(f.text, x, y - k * 5 * PX);
      }
      ctx.restore();
    }
  }

  function addFx(f) {
    f.age = 0;
    f.seed = f.seed === undefined ? Math.random() * 6.28 : f.seed;
    view.fx.push(f);
    if (view.fx.length > 90) view.fx.splice(0, view.fx.length - 90);
  }

  function updateFx(dt) {
    for (var i = view.fx.length - 1; i >= 0; i--) {
      view.fx[i].age += dt;
      if (view.fx[i].age >= view.fx[i].life) view.fx.splice(i, 1);
    }
    if (view.shake > 0) view.shake = Math.max(0, view.shake - dt * 3.2);
    if (view.gateFlash > 0) view.gateFlash = Math.max(0, view.gateFlash - dt * 2.4);
  }

  /* --------------------------------------------------------- 사운드 소비 --- */
  function drainSfx() {
    if (!run || !run.sfxq || run.sfxq.length === 0) return;
    var q = run.sfxq;
    run.sfxq = [];
    var counts = {};
    var knightCol = -1;
    for (var i = 0; i < run.board.length; i++) {
      if (run.board[i] && run.board[i].t === "knight") { knightCol = i % 3; break; }
    }
    for (var j = 0; j < q.length; j++) counts[q[j]] = (counts[q[j]] || 0) + 1;
    if (counts.sword) {
      sfx("sword");
      addFx({ t: "slash", x: (knightCol >= 0 ? 18 + knightCol * 32 : 50), y: 88, life: 0.26 });
    }
    if (counts.bow) sfx("bow");
    if (counts.magic) sfx("magic");
    if (counts.kill) {
      sfx("kill");
      var kill = run.enemies.length ? run.enemies[run.enemies.length - 1] : null;
      if (kill) addFx({ t: "poof", x: kill.x, y: kill.y, life: 0.34 });
    }
    if (counts.boss) { sfx("boss"); view.shake = 1; }
    if (counts.thud) {
      sfx("thud");
      view.shake = Math.max(view.shake, 0.85);
      view.gateFlash = 1;
    }
  }

  /* ------------------------------------------------------------- 보드 --- */
  function buildBoard() {
    var b = $("board");
    b.innerHTML = "";
    tiles = [];
    for (var i = 0; i < 9; i++) {
      var d = document.createElement("div");
      d.className = "tile";
      d.dataset.i = String(i);
      d.innerHTML = '<div class="u-in"></div>';
      d.addEventListener("pointerdown", onTileDown);
      b.appendChild(d);
      tiles.push(d);
    }
  }

  var STAR_RING = ["#dbe6f4", "#8fd6f2", "#a9a4f0", "#f2a6d8", "#f7c34c"];

  function unitMarkup(u) {
    var stars = "";
    for (var s = 1; s <= T.maxStar; s++) stars += '<i class="' + (s <= u.s ? "on" : "") + '"></i>';
    return '<span class="u-tag">' + TAG[u.t] + "</span>" + UNIT_SVG[u.t] +
      '<span class="star-row">' + stars + "</span>";
  }

  function renderBoard() {
    if (!run) return;
    for (var i = 0; i < 9; i++) {
      var u = run.board[i];
      var el = tiles[i];
      if (!el) continue;
      var sig = u ? u.t + ":" + u.s : "";
      if (el._sig !== sig) {
        el._sig = sig;
        el.firstChild.innerHTML = u ? unitMarkup(u) : "";
        el.classList.toggle("has-unit", !!u);
        if (u) el.style.setProperty("--ring", STAR_RING[u.s - 1] || "#f7c34c");
      }
      var sel = view.sel === i;
      if (el.classList.contains("is-sel") !== sel) el.classList.toggle("is-sel", sel);
    }
  }

  function popTile(i) {
    var el = tiles[i];
    if (!el) return;
    el.classList.remove("pop");
    void el.offsetWidth;
    el.classList.add("pop");
    setTimeout(function () { el.classList.remove("pop"); }, 460);
  }

  function spawnTile(i) {
    var el = tiles[i];
    if (!el) return;
    el.classList.remove("spawn");
    void el.offsetWidth;
    el.classList.add("spawn");
    setTimeout(function () { el.classList.remove("spawn"); }, 400);
  }

  /* ------------------------------------------------------------- 입력 --- */
  function onTileDown(ev) {
    if (!run || view.paused) return;
    if (run.phase === "win" || run.phase === "over") return;
    var i = parseInt(ev.currentTarget.dataset.i, 10);
    ev.preventDefault();
    view.press = { i: i, x: ev.clientX, y: ev.clientY, drag: false, ghost: null, moved: false };
    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  }

  function onPointerMove(ev) {
    var p = view.press;
    if (!p) return;
    var dx = ev.clientX - p.x, dy = ev.clientY - p.y;
    if (!p.drag && dx * dx + dy * dy > 90) {
      if (!run.board[p.i]) { view.press = null; cleanupPointer(); return; }
      p.drag = true;
      view.sel = p.i;
      var g = document.createElement("div");
      g.className = "drag-ghost";
      g.innerHTML = UNIT_SVG[run.board[p.i].t];
      document.body.appendChild(g);
      p.ghost = g;
      sfx("click");
    }
    if (p.drag) {
      ev.preventDefault();
      p.ghost.style.left = ev.clientX + "px";
      p.ghost.style.top = ev.clientY + "px";
      p.moved = true;
      var under = document.elementFromPoint(ev.clientX, ev.clientY);
      var tile = under && under.closest ? under.closest(".tile") : null;
      for (var k = 0; k < tiles.length; k++) {
        tiles[k].classList.toggle("is-target", !!tile && tile === tiles[k] && k !== p.i);
      }
    }
  }

  function onPointerUp(ev) {
    var p = view.press;
    cleanupPointer();
    if (!p) return;
    for (var k = 0; k < tiles.length; k++) tiles[k].classList.remove("is-target");
    if (p.drag) {
      var under = document.elementFromPoint(ev.clientX, ev.clientY);
      var tile = under && under.closest ? under.closest(".tile") : null;
      var to = tile ? parseInt(tile.dataset.i, 10) : -1;
      if (to >= 0 && to !== p.i) doPlace(p.i, to);
      else { view.sel = p.i; updateSelectionUi(); }
    } else {
      tapTile(p.i);
    }
    view.press = null;
  }

  function cleanupPointer() {
    if (view.press && view.press.ghost && view.press.ghost.parentNode) {
      view.press.ghost.parentNode.removeChild(view.press.ghost);
    }
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);
  }

  function tapTile(i) {
    if (!run) return;
    if (view.sel >= 0 && view.sel !== i) {
      doPlace(view.sel, i);
      return;
    }
    if (run.board[i]) {
      view.sel = view.sel === i ? -1 : i;
      sfx("click");
    } else {
      view.sel = -1;
    }
    updateSelectionUi();
  }

  function doPlace(from, to) {
    if (!run) return;
    var res = TKD.place(run, from, to);
    view.sel = -1;
    if (res === "merge") {
      sfx("merge");
      popTile(to);
      addFx({ t: "poof", x: 18 + (to % 3) * 32, y: 96, life: 0.4 });
      var u = run.board[to];
      if (u && u.s >= 4) toast(u.s >= 5 ? "전설 기사 탄생!" : "3성 기사 합체!");
    } else if (res === "move") {
      sfx("move");
    } else if (res === "swap") {
      sfx("swap");
    } else {
      view.sel = from;
    }
    updateSelectionUi();
  }

  function updateSelectionUi() {
    var d = $("btn-dismiss");
    if (view.sel >= 0 && run && run.board[view.sel]) {
      d.classList.remove("is-off");
      $("dismiss-gold").textContent = "+" + (4 * run.board[view.sel].s);
    } else {
      d.classList.add("is-off");
    }
  }

  /* ------------------------------------------------------------- 액션 --- */
  function doSummon() {
    if (!run || view.paused) return;
    var r = TKD.summon(run);
    if (!r.ok) {
      if (r.reason === "gold") toast("골드가 부족해요");
      else toast("자리가 가득 찼어요 · 합체하거나 해산!");
      sfx("over");
      return;
    }
    sfx("summon");
    spawnTile(r.idx);
    addFx({ t: "poof", x: 18 + (r.idx % 3) * 32, y: 96, life: 0.34, seed: r.idx });
    if (r.star >= 3) toast(r.star + "성 " + TAG[r.type] + " 등장!");
    updateSelectionUi();
  }

  function doDismiss() {
    if (!run || view.sel < 0) return;
    var g = TKD.dismiss(run, view.sel);
    if (g > 0) {
      sfx("dismiss");
      toast("해산 +" + g + "골드");
      addFx({ t: "text", x: 18 + (view.sel % 3) * 32, y: 95, life: 0.7, text: "+" + g, color: "#ffe89a" });
    }
    view.sel = -1;
    updateSelectionUi();
  }

  function doNext() {
    if (!run) return;
    if (run.phase !== "prep") return;
    if (TKD.startWave(run)) {
      onWaveStart();
    }
  }

  function onWaveStart() {
    view.sel = -1;
    updateSelectionUi();
    var boss = run.isBoss;
    showBanner(boss ? "BOSS WAVE!" : "WAVE " + run.wave, boss ? "boss" : "");
    if (boss) sfx("bossWave"); else sfx("wave");
    view.shake = boss ? 0.7 : 0;
  }

  function showBanner(text, cls) {
    var b = $("banner");
    b.textContent = text;
    b.className = "banner show" + (cls ? " " + cls : "");
    clearTimeout(b._timer);
    b._timer = setTimeout(function () { b.className = "banner is-off"; }, 1220);
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 1400);
  }

  /* ------------------------------------------------------------- 화면 --- */
  function showScreen(name) {
    view.screen = name;
    $("screen-home").classList.toggle("is-on", name === "home");
    $("screen-play").classList.toggle("is-on", name === "play");
    if (name === "home") { renderHome(); closePanel(); }
  }

  function renderHome() {
    $("st-crowns").textContent = String(save.crowns);
    $("st-gems").textContent = String(save.gems);
    $("st-best").textContent = save.best.endless > 0 ? "W" + save.best.endless : "-";

    var list = $("stage-list");
    list.innerHTML = "";
    STAGES.forEach(function (st, idx) {
      var n = idx + 1;
      var locked = n > save.unlocked;
      var card = document.createElement("button");
      card.className = "stage-card" + (locked ? " is-lock" : "") + (save.cleared[idx] ? " is-clear" : "");
      card.dataset.stage = String(n);
      card.innerHTML =
        '<span class="no">' + n + "</span>" +
        '<span class="txt"><b>' + st.name + "</b><span>" + st.sub + "</span></span>" +
        '<span class="badge">' + (locked ? "잠김" : save.cleared[idx] ? "클리어" : st.waves + " 웨이브") + "</span>";
      card.addEventListener("click", function () {
        if (locked) return;
        startRun(n, "stage");
      });
      list.appendChild(card);
    });
    var total = save.up.summon + save.up.wall + save.up.power;
    $("up-count").textContent = total + " / 19";
    $("endless-best").textContent = "최고 " + save.best.endless;
    syncSoundUi();
  }

  function syncSoundUi() {
    ["btn-sound"].forEach(function (id) {
      var b = $(id);
      if (b) b.classList.toggle("is-muted", !!save.muted);
    });
  }

  function startRun(stage, mode) {
    run = TKD.newRun(save, stage, mode, (Date.now() % 1000000007) >>> 0);
    run.speed = save.speed2 ? 2 : 1;
    view.sel = -1;
    view.paused = false;
    view.fx = [];
    view.lastKills = 0;
    view.lastWall = run.wall;
    view.lastPhase = run.phase;
    view.shake = 0;
    view.gateFlash = 0;
    showScreen("play");
    closePanel();
    syncHud(true);
    renderBoard();
    updateSelectionUi();
    requestAnimationFrame(function () {
      fitCanvas();
      draw();
    });
    showBanner(mode === "endless" ? "무한 웨이브!" : "준비!", "");
    $("hud-stage").textContent = mode === "endless" ? "무한 웨이브" : STAGES[stage - 1].name;
  }

  function quitToHome() {
    if (run && (run.phase === "fight" || run.phase === "prep")) {
      /* 중간에 그만두면 보상 없음 */
    }
    run = null;
    view.sel = -1;
    view.paused = false;
    showScreen("home");
  }

  /* ------------------------------------------------------------- HUD --- */
  function syncHud(force) {
    if (!run) return;
    var stageName = run.mode === "endless" ? "무한 웨이브" : STAGES[run.stage - 1].name;
    if (force || view.hudStage !== stageName) {
      view.hudStage = stageName;
      $("hud-stage").textContent = stageName;
    }
    var curWave = run.phase === "prep" ? run.nextWave : run.wave;
    var waveTxt = run.mode === "endless"
      ? "WAVE " + Math.max(1, curWave) + " · 최고 " + save.best.endless
      : "WAVE " + Math.max(1, curWave) + " / " + T.stageWaves[run.stage - 1];
    if (waveTxt !== view.hudWave) {
      view.hudWave = waveTxt;
      $("hud-wave").textContent = waveTxt;
    }
    var gp = Math.max(0, Math.round(run.gold));
    if (gp !== view.hudGold) {
      view.hudGold = gp;
      $("hud-gold").textContent = String(gp);
    }
    var wallR = clamp(run.wall / run.wallMax, 0, 1);
    var wp = Math.round(wallR * 100);
    if (wp !== view.hudWall) {
      view.hudWall = wp;
      var bar = $("hud-wall");
      bar.style.width = wp + "%";
      bar.className = wallR > 0.55 ? "" : (wallR > 0.25 ? "warn" : "crit");
      $("hud-wall-num").textContent = String(Math.max(0, Math.ceil(run.wall)));
    }
    var sum = $("btn-summon");
    var poor = run.gold < T.summonCost;
    if (sum.classList.contains("is-poor") !== poor) sum.classList.toggle("is-poor", poor);

    var next = $("btn-next");
    if (run.phase === "prep") {
      next.classList.remove("is-off");
      $("next-sub").textContent = String(Math.max(0, Math.ceil(run.prepT)));
      next.classList.toggle("ready", run.prepT < 1.2);
    } else {
      next.classList.add("is-off");
    }

    var hint = run.phase === "prep"
      ? "다음 웨이브까지 " + Math.max(0, Math.ceil(run.prepT)) + "초 · 겹쳐서 합체!"
      : "전투 중! 합체는 계속 할 수 있어요";
    if (hint !== view.hint) {
      view.hint = hint;
      $("board-hint").textContent = hint;
    }
    $("kill-chip").textContent = "처치 " + run.kills;

    var sp = $("btn-speed");
    var spTxt = run.speed === 2 ? "2×" : "1×";
    if (sp.textContent !== spTxt) sp.textContent = spTxt;
    sp.classList.toggle("is-on", run.speed === 2);
  }

  /* ------------------------------------------------------------- 흐름 --- */
  function onPhase(before, now) {
    if (now === "prep" && before === "fight") {
      var lc = run.lastClear;
      if (lc) {
        toast("웨이브 클리어! +" + lc.bonus + "골드");
        addFx({ t: "text", x: 50, y: 42, life: 0.9, text: "+" + lc.bonus, color: "#ffe89a" });
      }
      sfx("clear");
    } else if (now === "win") {
      sfx("win");
      finishRun(true);
    } else if (now === "over") {
      sfx("over");
      finishRun(false);
    }
  }

  function finishRun(win) {
    var res = TKD.settle(save, run);
    persist();
    view.paused = true;
    openResult(res, win);
  }

  /* ------------------------------------------------------------- 패널 --- */
  function openPanel(html) {
    $("panel").innerHTML = html;
    $("overlay").classList.remove("is-off");
    $("overlay").addEventListener("click", onPanelClick);
  }

  function closePanel() {
    $("overlay").classList.add("is-off");
  }

  function onPanelClick(ev) {
    var tgt = ev.target.closest ? ev.target.closest("[data-act],[data-buy]") : null;
    if (!tgt) return;
    var act = tgt.dataset.act;
    var buyKey = tgt.dataset.buy;
    if (buyKey) {
      if (TKD.buy(save, buyKey)) {
        persist();
        sfx("merge");
        openUpgrades();
      } else {
        sfx("over");
      }
      return;
    }
    sfx("click");
    if (act === "home") { quitToHome(); closePanel(); }
    else if (act === "resume") { resume(); closePanel(); }
    else if (act === "restart") { closePanel(); startRun(run ? run.stage : 1, run ? run.mode : "stage"); }
    else if (act === "next-stage") {
      var ns = Math.min(5, (run ? run.stage : 1) + 1);
      closePanel();
      startRun(ns, "stage");
    }
    else if (act === "upgrade") { openUpgrades(); }
    else if (act === "close-up") { closePanel(); }
    else if (act === "help") { openHelp(); }
    else if (act === "endless") { closePanel(); startRun(1, "endless"); }
    else if (act === "retry") { closePanel(); startRun(run ? run.stage : 1, run ? run.mode : "stage"); }
  }

  function openHelp() {
    openPanel(
      "<h2>이렇게 해요</h2>" +
      '<p class="p-sub">5초면 익히는 성벽 지키기</p>' +
      '<div class="help-step"><i>1</i><div><b>유닛 소환</b> — 골드 10으로 기사·궁수·마법사 중 하나가 빈 칸에 나와요.</div></div>' +
      '<div class="help-step"><i>2</i><div><b>같은 유닛을 겹치기</b> — 같은 종류·같은 성급을 드래그(또는 톡톡)하면 한 단계 강해져요. 1성→2성→3성→4성→5성 전설!</div></div>' +
      '<div class="help-step"><i>3</i><div><b>자동 전투</b> — 배치한 기사단이 몰려오는 몬스를 막아요. 기사는 근접 광역, 궁수는 빠른 사격, 마법사는 범위·둔화.</div></div>' +
      '<div class="help-step"><i>4</i><div><b>성벽을 지켜요</b> — 몬스터가 성문에 닿으면 성벽 체력이 줄어요. 0이 되면 패배.</div></div>' +
      '<div class="help-step"><i>5</i><div><b>영구 강화</b> — 모은 왕관·보석으로 소환 레벨·성벽 체력·공격력을 영원히 올려요.</div></div>' +
      '<button class="p-btn" data-act="' + (run ? "resume" : "close-up") + '">알겠어요</button>'
    );
  }

  function openPause() {
    view.paused = true;
    openPanel(
      "<h2>잠시 멈춤</h2>" +
      '<p class="p-sub">' + (run && run.mode === "endless" ? "무한 웨이브" : "성벽 방어") + " 중이에요</p>" +
      '<button class="p-btn" data-act="resume">이어하기</button>' +
      '<button class="p-btn ghost" data-act="restart">다시 시작</button>' +
      '<button class="p-btn ghost" data-act="home">그만하기</button>'
    );
  }

  function resume() {
    view.paused = false;
    syncHud();
  }

  function openResult(res, win) {
    var rows = "";
    if (win) {
      rows += '<div class="p-row"><span>막아낸 웨이브</span><b>' + res.waves + " / " + (run.mode === "endless" ? "∞" : T.stageWaves[run.stage - 1]) + "</b></div>";
    } else {
      rows += '<div class="p-row"><span>버틴 웨이브</span><b>' + Math.max(0, res.waves - 1) + "</b></div>";
    }
    rows += '<div class="p-row"><span>획득 왕관</span><b class="gold">+' + res.crowns + (res.first ? " (+" + res.firstBonus + " 첫 클리어)" : "") + "</b></div>";
    rows += '<div class="p-row"><span>획득 보석</span><b class="gem">+' + res.gems + "</b></div>";
    if (run.mode === "endless") {
      rows += '<div class="p-row"><span>최고 기록</span><b>W' + save.best.endless + "</b></div>";
    }
    var nextBtn = "";
    if (win && run.stage < 5) nextBtn = '<button class="p-btn" data-act="next-stage">다음 스테이지</button>';
    else if (win) nextBtn = '<button class="p-btn" data-act="upgrade">영구 강화</button>';
    else nextBtn = '<button class="p-btn" data-act="retry">다시 도전</button>';
    openPanel(
      "<h2>" + (win ? "방어 성공!" : "성벽이 무너졌어요") + "</h2>" +
      '<p class="p-sub">' + (win ? (run.mode === "endless" ? "무한 웨이브 기록" : STAGES[run.stage - 1].name + " 클리어") : "다음엔 합체를 더 크게!") + "</p>" +
      rows +
      nextBtn +
      '<button class="p-btn ghost" data-act="upgrade">영구 강화</button>' +
      '<button class="p-btn ghost" data-act="home">홈으로</button>'
    );
  }

  var UP_META = {
    summon: { ico: "🔮", desc: function (lv) { return lv >= T.summonMaxLv ? "2~3성 등장 확률 최대" : "소환 시 2·3성 등장 확률"; } },
    wall: { ico: "🧱", desc: function (lv) { return "성벽 체력 +" + (lv * T.wallPerLv) + " (기본 " + T.wallBase + ")"; } },
    power: { ico: "⚔️", desc: function (lv) { return "모든 유닛 공격력 +" + Math.round(lv * T.powerPerLv * 100) + "%"; } }
  };

  function openUpgrades() {
    var html = "<h2>영구 강화</h2>" +
      '<p class="p-sub">왕관 ' + save.crowns + " · 보석 " + save.gems + "</p>";
    ["summon", "wall", "power"].forEach(function (k) {
      var meta = TKD.UPGRADES[k];
      var lv = save.up[k];
      var max = meta.max;
      var cost = TKD.upCost(k, Math.min(lv, max - 1));
      var isMax = lv >= max;
      var afford = !isMax && (cost.crowns ? save.crowns >= cost.crowns : save.gems >= cost.gems);
      var label = isMax ? "최대" : ("Lv." + lv + " → " + (lv + 1));
      var costTxt = isMax ? "" : (cost.crowns ? "👑 " + cost.crowns : "💎 " + cost.gems);
      html +=
        '<div class="up-item"><div class="up-ico">' + UP_META[k].ico + "</div>" +
        '<div class="up-txt"><b>' + meta.name + " · " + label + "</b><span>" + UP_META[k].desc(lv) + "</span></div>" +
        (isMax
          ? '<button class="up-buy max" disabled>최대</button>'
          : '<button class="up-buy" data-buy="' + k + '"' + (afford ? "" : " disabled") + ">" + costTxt + "</button>") +
        "</div>";
    });
    html += '<button class="p-btn ghost" data-act="' + (run && !view.paused ? "resume" : "close-up") + '">닫기</button>';
    openPanel(html);
  }

  /* ------------------------------------------------------------- 버튼 --- */
  $("btn-help").addEventListener("click", function () { sfx("click"); openHelp(); });
  $("btn-sound").addEventListener("click", function () {
    save.muted = !save.muted;
    persist();
    syncSoundUi();
    if (!save.muted) sfx("click");
  });
  $("btn-upgrade").addEventListener("click", function () { sfx("click"); openUpgrades(); });
  $("btn-endless").addEventListener("click", function () { sfx("click"); startRun(1, "endless"); });
  $("btn-summon").addEventListener("click", doSummon);
  $("btn-dismiss").addEventListener("click", doDismiss);
  $("btn-next").addEventListener("click", doNext);
  $("btn-speed").addEventListener("click", function () {
    if (!run) return;
    run.speed = run.speed === 2 ? 1 : 2;
    save.speed2 = run.speed === 2;
    persist();
    sfx("click");
    syncHud();
  });
  $("btn-pause").addEventListener("click", function () { sfx("click"); openPause(); });
  $("btn-back").addEventListener("click", function () { sfx("click"); openPause(); });

  $("overlay").addEventListener("click", function (ev) {
    if (ev.target === $("overlay")) {
      /* 바깥 탭은 닫지 않음 (오작동 방지) */
    }
  });

  document.addEventListener("pointerdown", function () { ac(); }, { once: true });

  /* ------------------------------------------------------------- 루프 --- */
  var lastTs = 0, acc = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    if (!lastTs) lastTs = ts;
    var dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (!isFinite(dt) || dt < 0) dt = 0;
    if (dt > 0.2) dt = 0.2;
    view.t += dt;

    if (run && !view.paused && view.screen === "play" && (run.phase === "fight" || run.phase === "prep")) {
      acc += dt * (run.speed || 1);
      var guard = 0;
      while (acc >= T.step && guard < 200) {
        var before = run.phase;
        TKD.tick(run, T.step);
        acc -= T.step;
        guard++;
        if (run.phase !== before) onPhase(before, run.phase);
        if (run.phase === "win" || run.phase === "over") { acc = 0; break; }
      }
      drainSfx();
    }

    updateFx(dt);
    if (view.screen === "play" && run) {
      draw();
      syncHud();
      renderBoard();
    }
  }

  /* ------------------------------------------------------------- 시작 --- */
  buildBoard();
  renderHome();
  window.addEventListener("resize", function () {
    if (view.screen === "play") { fitCanvas(); draw(); }
  });
  if (window.ResizeObserver) {
    try { new ResizeObserver(function () { if (view.screen === "play") { fitCanvas(); draw(); } }).observe($("field-wrap")); } catch (e) { /* 무시 */ }
  }
  requestAnimationFrame(loop);

  /* ---------------------------------------------------- 검증용 테스트 훅 --- */
  window.TKD_TEST = {
    state: function () { return run ? TKD.snap(run) : null; },
    screen: function () { return view.screen; },
    saveState: function () { return save; },
    sel: function () { return view.sel; },
    startStage: function (n) { startRun(n || 1, "stage"); },
    startEndless: function () { startRun(1, "endless"); },
    setGold: function (g) { if (run) run.gold = g; },
    setCrowns: function (v) { save.crowns = v; persist(); },
    setGems: function (v) { save.gems = v; persist(); },
    jumpWave: function (w) {
      if (!run) return;
      run.phase = "prep";
      run.wave = Math.max(0, w - 1);
      run.nextWave = w;
      run.prepT = T.prepTime;
      run.queue = [];
      run.enemies = [];
      run.shots = [];
      run.isBoss = false;
    },
    boostBoard: function () {
      if (!run) return;
      var types = ["knight", "archer", "mage"];
      for (var i = 0; i < 9; i++) run.board[i] = { t: types[i % 3], s: 5, cd: 0 };
      view.sel = -1;
      renderBoard();
    },
    advance: function (sec) {
      if (!run) return 0;
      var n = Math.round(sec / T.step);
      var done = 0;
      for (var i = 0; i < n; i++) {
        var before = run.phase;
        TKD.tick(run, T.step);
        done++;
        if (run.phase !== before) onPhase(before, run.phase);
        if (run.phase === "win" || run.phase === "over") break;
      }
      drainSfx();
      return done;
    },
    boardPairs: function () {
      if (!run) return [];
      var out = [];
      for (var a = 0; a < 9; a++) {
        for (var b = a + 1; b < 9; b++) {
          var ua = run.board[a], ub = run.board[b];
          if (ua && ub && ua.t === ub.t && ua.s === ub.s) out.push([a, b]);
        }
      }
      return out;
    },
    layout: function () {
      var r = cv.getBoundingClientRect();
      var cells = [];
      for (var i = 0; i < tiles.length; i++) {
        var tr = tiles[i].getBoundingClientRect();
        cells.push({ i: i, x: tr.x, y: tr.y, w: tr.width, h: tr.height, cx: tr.x + tr.width / 2, cy: tr.y + tr.height / 2 });
      }
      return { cv: { x: r.x, y: r.y, w: r.width, h: r.height }, cells: cells, W: W, H: H };
    },
    paused: function () { return view.paused; },
    overlay: function () { return !$("overlay").classList.contains("is-off"); },
    panelText: function () { return $("panel").innerText; },
    reset: function () {
      try { localStorage.removeItem(KEY); } catch (e) { /* 무시 */ }
      save = TKD.newSave();
      run = null;
      view.sel = -1;
      view.paused = false;
      renderHome();
      showScreen("home");
    },
    selfCheck: function () { return TKD.selfCheck(); }
  };
})();
