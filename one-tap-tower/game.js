/* ==========================================================================
   하늘 높이 원탭 타워 · ONE-TAP TOWER
   game.js — 렌더링(2.5D 아이소 블록) · 입력 · 사운드 · 화면 · 저장
   ========================================================================== */
(function () {
  'use strict';

  var C = window.TowerCore;
  var T = C.TUNING;
  var STAGES = window.TOWER_STAGES || [];
  var SKINS = C.SKINS;
  var ARENA = C.ARENA_WIDTH;

  var $ = function (id) { return document.getElementById(id); };
  var clamp = C.clamp;

  /* ── 저장 ───────────────────────────────────────────────────────────── */
  var SAVE_KEY = 'one-tap-tower.save.v1';

  function defaultSave() {
    return {
      v: 1, bestScore: 0, bestFloors: 0, bestHeight: 0,
      stages: {}, skin: 'macaron', sound: true, plays: 0
    };
  }

  function loadSave() {
    var s = defaultSave();
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          if (typeof o.bestScore === 'number') s.bestScore = o.bestScore;
          if (typeof o.bestFloors === 'number') s.bestFloors = o.bestFloors;
          if (typeof o.bestHeight === 'number') s.bestHeight = o.bestHeight;
          if (o.stages && typeof o.stages === 'object') s.stages = o.stages;
          if (typeof o.skin === 'string') s.skin = o.skin;
          if (typeof o.sound === 'boolean') s.sound = o.sound;
          if (typeof o.plays === 'number') s.plays = o.plays;
        }
      }
    } catch (e) { /* 저장소를 쓸 수 없어도 게임은 동작한다 */ }
    return s;
  }

  var save = loadSave();
  var trialSkin = null;

  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* noop */ }
  }

  function totalStars() {
    var n = 0;
    for (var k in save.stages) {
      if (Object.prototype.hasOwnProperty.call(save.stages, k)) {
        n += Math.max(0, Math.min(3, Number(save.stages[k]) || 0));
      }
    }
    return n;
  }

  function skinById(id) {
    for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i];
    return SKINS[0];
  }

  function skinUnlocked(skin) { return skin.cost <= totalStars(); }

  function activeSkin() {
    if (trialSkin) {
      var t = skinById(trialSkin);
      if (!skinUnlocked(t)) return t;
      trialSkin = null;
    }
    var s = skinById(save.skin);
    if (!skinUnlocked(s)) s = SKINS[0];
    return s;
  }

  /* ── 사운드 (Web Audio, 외부 파일 없음) ─────────────────────────────── */
  var audio = { ctx: null };

  function ensureAudio() {
    if (!save.sound) return;
    try {
      if (!audio.ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audio.ctx = new AC();
      }
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
    } catch (e) { audio.ctx = null; }
  }

  function tone(freq, dur, type, gain, delay) {
    if (!save.sound) return;
    ensureAudio();
    var ac = audio.ctx;
    if (!ac) return;
    try {
      var t0 = ac.currentTime + (delay || 0);
      var osc = ac.createOscillator();
      var g = ac.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain || 0.07, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (dur || 0.14));
      osc.connect(g); g.connect(ac.destination);
      osc.start(t0); osc.stop(t0 + (dur || 0.14) + 0.03);
    } catch (e) { /* 사운드는 없어도 된다 */ }
  }

  var SCALE = [0, 2, 4, 5, 7, 9, 11, 12];
  function hz(semi) { return 523.25 * Math.pow(2, semi / 12); }

  function sfxPlace(res) {
    if (!save.sound) return;
    if (res.type === 'perfect') {
      var step = SCALE[Math.min(SCALE.length - 1, (res.combo - 1) % SCALE.length)];
      tone(hz(step), 0.20, 'triangle', 0.075);
      tone(hz(step + 12), 0.12, 'sine', 0.03, 0.02);
      if (res.combo >= T.COMBO_WIDEN_AT) {
        tone(hz(step + 7), 0.16, 'sine', 0.04, 0.07);
      }
    } else if (res.type === 'partial') {
      tone(196, 0.09, 'triangle', 0.05);
      tone(146.8, 0.10, 'sine', 0.04, 0.03);
    } else if (res.type === 'miss') {
      tone(174.6, 0.18, 'sawtooth', 0.045);
      tone(130.8, 0.30, 'sine', 0.05, 0.12);
    }
  }

  function sfxClear() {
    [0, 4, 7, 12, 16].forEach(function (s, i) {
      tone(hz(s), 0.22, 'triangle', 0.06, i * 0.075);
    });
  }

  function sfxOver() {
    [0, -3, -7].forEach(function (s, i) {
      tone(hz(s), 0.26, 'sine', 0.05, i * 0.12);
    });
  }

  /* ── DOM ────────────────────────────────────────────────────────────── */
  var canvas = $('game');
  var ctx = canvas.getContext('2d');
  var elHome = $('home');
  var elStages = $('stages');
  var elSkins = $('skins');
  var elHud = $('hud');
  var elModal = $('modal');
  var elToast = $('toast');
  var elFloor = $('hud-floor');
  var elHeight = $('hud-height');
  var elBest = $('hud-best');
  var elMode = $('hud-mode');
  var elCombo = $('combo-badge');
  var elComboNum = $('combo-num');
  var elGoal = $('goal-chip');
  var elGoalText = $('goal-text');
  var elHomeBest = $('home-best');
  var elHomeStars = $('home-stars');
  var elHomeHeight = $('home-height');
  var elHomeSkin = $('home-skin');
  var elStageGrid = $('stage-grid');
  var elStageStars = $('stage-stars');
  var elSkinGrid = $('skin-grid');
  var elSkinStars = $('skin-stars');
  var btnSound = $('btn-sound');
  var btnSoundHome = $('btn-sound-home');
  var btnPause = $('btn-pause');

  /* ── 상태 ───────────────────────────────────────────────────────────── */
  var state = 'home';
  var engine = null;
  var session = { mode: 'endless', stage: null };
  var camFloor = 0;
  var shake = 0;
  var pendingTimer = null;
  var toastTimer = null;
  var lastComboShown = -1;

  var W = 390, H = 844, dpr = 1, scale = 1, originX = 195;
  var elapsed = 0, acc = 0, lastTs = 0;

  /* ── 캔버스 크기 ────────────────────────────────────────────────────── */
  function resize() {
    W = Math.max(1, canvas.clientWidth || window.innerWidth);
    H = Math.max(1, canvas.clientHeight || window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale = Math.min(W, 560) / ARENA;
    if (scale < 0.72) scale = 0.72;
    originX = W / 2;
  }

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });

  /* ── 색 도우미 ──────────────────────────────────────────────────────── */
  function hex2rgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function rgbStr(c, a) {
    return a == null ? 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')'
      : 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')';
  }
  function mixArr(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function lighten(hex, amt) { return rgbStr(mixArr(hex2rgb(hex), [255, 255, 255], amt)); }
  function darken(hex, amt) { return rgbStr(mixArr(hex2rgb(hex), [30, 45, 70], amt)); }

  /* ── 하늘 팔레트 ────────────────────────────────────────────────────── */
  var SKY = [
    { from: 1, top: '#6fcbff', mid: '#b5e8ff', low: '#eafaff', sun: '#fff3a8',
      glow: 'rgba(255,244,170,0.65)', cloud: '255,255,255', star: 0, planet: 0,
      hill: '#a9e2c6', hill2: '#d3f2e0' },
    { from: 6, top: '#83d0ff', mid: '#c8e9ff', low: '#fff3e2', sun: '#fff0a0',
      glow: 'rgba(255,240,170,0.60)', cloud: '255,255,255', star: 0, planet: 0,
      hill: '#b8e6c9', hill2: '#e2f5e2' },
    { from: 9, top: '#c2a6ee', mid: '#e7d2f4', low: '#fff1e2', sun: '#ffe08a',
      glow: 'rgba(255,220,150,0.55)', cloud: '255,238,245', star: 0.02, planet: 0,
      hill: '#d3b7d8', hill2: '#ecd6e6' },
    { from: 11, top: '#ff9d86', mid: '#ffc9a4', low: '#ffe9cd', sun: '#ffd06a',
      glow: 'rgba(255,200,120,0.55)', cloud: '255,236,222', star: 0.05, planet: 0,
      hill: '#e7b494', hill2: '#f6d9bf' },
    { from: 16, top: '#ff8f9f', mid: '#ffb7ad', low: '#ffe2cf', sun: '#ffc266',
      glow: 'rgba(255,180,110,0.50)', cloud: '255,226,216', star: 0.08, planet: 0,
      hill: '#d9a08f', hill2: '#efc9b4' },
    { from: 21, top: '#b980c9', mid: '#d9a9cf', low: '#ffe0d8', sun: '#ffe0a8',
      glow: 'rgba(255,210,180,0.45)', cloud: '240,214,232', star: 0.18, planet: 0,
      hill: '#b58ab0', hill2: '#d3aec4' },
    { from: 26, top: '#33447e', mid: '#6f73ac', low: '#b6a8d3', sun: '#f7f2cf',
      glow: 'rgba(247,242,207,0.35)', cloud: '210,214,245', star: 0.85, planet: 0,
      hill: '#6c6a9b', hill2: '#8f8ab8' },
    { from: 36, top: '#1f2a5e', mid: '#434b8e', low: '#8f86bd', sun: '#f4efcf',
      glow: 'rgba(244,239,207,0.32)', cloud: '190,196,235', star: 1.05, planet: 0,
      hill: '#4f4a7e', hill2: '#6a6496' },
    { from: 46, top: '#150f36', mid: '#3b2365', low: '#7a4d8f', sun: '#fdf6d8',
      glow: 'rgba(253,246,216,0.30)', cloud: '200,180,230', star: 1.3, planet: 1,
      hill: '#4c2f6e', hill2: '#67457f' }
  ];

  function skyAt(floor) {
    var i = 0;
    for (var k = 0; k < SKY.length; k++) if (floor >= SKY[k].from) i = k;
    var cur = SKY[i], nxt = SKY[i + 1];
    var t = nxt ? clamp((floor - cur.from) / (nxt.from - cur.from), 0, 1) : 0;
    var top = mixArr(hex2rgb(cur.top), hex2rgb(nxt ? nxt.top : cur.top), t);
    var mid = mixArr(hex2rgb(cur.mid), hex2rgb(nxt ? nxt.mid : cur.mid), t);
    var low = mixArr(hex2rgb(cur.low), hex2rgb(nxt ? nxt.low : cur.low), t);
    var sun = mixArr(hex2rgb(cur.sun), hex2rgb(nxt ? nxt.sun : cur.sun), t);
    var hill = mixArr(hex2rgb(cur.hill), hex2rgb(nxt ? nxt.hill : cur.hill), t);
    var hill2 = mixArr(hex2rgb(cur.hill2), hex2rgb(nxt ? nxt.hill2 : cur.hill2), t);
    var ca = cur.cloud.split(',').map(Number);
    var cb = (nxt ? nxt.cloud : cur.cloud).split(',').map(Number);
    var cloud = mixArr(ca, cb, t).map(function (v) { return Math.round(v); }).join(',');
    return {
      top: rgbStr(top), mid: rgbStr(mid), low: rgbStr(low), sun: rgbStr(sun),
      hill: rgbStr(hill), hill2: rgbStr(hill2),
      glow: cur.glow,
      cloud: cloud,
      star: cur.star + ((nxt ? nxt.star : cur.star) - cur.star) * t,
      planet: cur.planet + ((nxt ? nxt.planet : cur.planet) - cur.planet) * t
    };
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var rnd = mulberry32(20261205);
  var STARS = [];
  for (var si = 0; si < 130; si++) {
    STARS.push({ x: rnd(), y: rnd() * 0.78, r: 0.6 + rnd() * 1.9, ph: rnd() * 6.28, sp: 0.5 + rnd() * 1.6 });
  }
  var CLOUDS = [];
  for (var ci = 0; ci < 7; ci++) {
    CLOUDS.push({ x: rnd(), y: 0.08 + rnd() * 0.42, s: 0.5 + rnd() * 0.9, v: 0.004 + rnd() * 0.012, a: 0.25 + rnd() * 0.4 });
  }

  /* ── 그리기: 하늘 ───────────────────────────────────────────────────── */
  function drawSky(floor) {
    var sky = skyAt(floor);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, sky.top);
    g.addColorStop(0.55, sky.mid);
    g.addColorStop(1, sky.low);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    /* 해 / 달 */
    var sx = W * 0.78, sy = H * 0.155, sr = Math.min(W, H) * (sky.planet > 0.5 ? 0.045 : 0.062);
    var glow = ctx.createRadialGradient(sx, sy, sr * 0.2, sx, sy, sr * 4.6);
    glow.addColorStop(0, sky.glow);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(sx, sy, sr * 4.6, 0, 6.2832); ctx.fill();
    ctx.fillStyle = sky.sun;
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 6.2832); ctx.fill();
    if (sky.planet > 0.45) {
      ctx.fillStyle = 'rgba(230,225,255,0.28)';
      ctx.beginPath(); ctx.arc(sx - sr * 0.35, sy - sr * 0.3, sr * 0.28, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(sx + sr * 0.4, sy + sr * 0.25, sr * 0.18, 0, 6.2832); ctx.fill();
    }

    /* 별 */
    if (sky.star > 0.02) {
      for (var i = 0; i < STARS.length; i++) {
        var s = STARS[i];
        var tw = 0.55 + 0.45 * Math.sin(elapsed * s.sp + s.ph);
        ctx.fillStyle = 'rgba(255,255,245,' + (sky.star * tw).toFixed(3) + ')';
        var px = s.x * W, py = s.y * H;
        ctx.beginPath(); ctx.arc(px, py, s.r * (0.8 + 0.4 * tw), 0, 6.2832); ctx.fill();
        if (s.r > 1.9 && tw > 0.8) {
          ctx.strokeStyle = 'rgba(255,255,240,' + (sky.star * 0.5).toFixed(3) + ')';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px - 4, py); ctx.lineTo(px + 4, py);
          ctx.moveTo(px, py - 4); ctx.lineTo(px, py + 4);
          ctx.stroke();
        }
      }
    }

    /* 구름 */
    var cloudAlpha = clamp(1 - (floor - 9) / 14, 0, 1);
    if (cloudAlpha > 0.02) {
      for (var c = 0; c < CLOUDS.length; c++) {
        var cl = CLOUDS[c];
        var cx = ((cl.x + elapsed * cl.v) % 1.25 - 0.12) * W;
        var cy = cl.y * H;
        ctx.fillStyle = 'rgba(' + sky.cloud + ',' + (cl.a * cloudAlpha).toFixed(3) + ')';
        var r = 26 * cl.s * scale;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, 6.2832);
        ctx.arc(cx + r * 0.85, cy + r * 0.18, r * 0.78, 0, 6.2832);
        ctx.arc(cx - r * 0.8, cy + r * 0.2, r * 0.66, 0, 6.2832);
        ctx.arc(cx + r * 0.1, cy - r * 0.4, r * 0.62, 0, 6.2832);
        ctx.fill();
      }
    }

    /* 우주 행성 */
    if (sky.planet > 0.05) {
      var pa = sky.planet;
      ctx.save();
      ctx.globalAlpha = pa;
      var p1x = W * 0.17, p1y = H * 0.27, p1r = Math.min(W, H) * 0.05;
      var pg = ctx.createRadialGradient(p1x - p1r * 0.4, p1y - p1r * 0.4, p1r * 0.2, p1x, p1y, p1r);
      pg.addColorStop(0, '#ffe6f1'); pg.addColorStop(0.55, '#ffb7d5'); pg.addColorStop(1, '#d98bb8');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.arc(p1x, p1y, p1r, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(255,230,246,0.75)';
      ctx.lineWidth = Math.max(1.5, p1r * 0.11);
      ctx.beginPath(); ctx.ellipse(p1x, p1y, p1r * 1.65, p1r * 0.46, -0.35, 0, 6.2832); ctx.stroke();
      var p2x = W * 0.86, p2y = H * 0.46, p2r = Math.min(W, H) * 0.026;
      ctx.fillStyle = '#bcd8ff';
      ctx.beginPath(); ctx.arc(p2x, p2y, p2r, 0, 6.2832); ctx.fill();
      ctx.restore();
    }

    /* 지평선 언덕 (낮은 층에서만) */
    var hillA = clamp(1 - (floor - 12) / 8, 0, 1);
    if (hillA > 0.02) {
      ctx.save();
      ctx.globalAlpha = hillA * 0.8;
      var baseY = H * 0.995;
      ctx.fillStyle = sky.hill2;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (var hx = 0; hx <= W; hx += 18) {
        ctx.lineTo(hx, baseY - 26 * scale - Math.sin(hx * 0.012 + 1.4) * 16 * scale);
      }
      ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
      ctx.fillStyle = sky.hill;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (var hx2 = 0; hx2 <= W; hx2 += 14) {
        ctx.lineTo(hx2, baseY - 8 * scale - Math.sin(hx2 * 0.016 + 2.2) * 20 * scale);
      }
      ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  /* ── 그리기: 블록 ───────────────────────────────────────────────────── */
  var BH_FACTOR = 36;

  function drawBox(cx, topY, w, h, hex, opts) {
    opts = opts || {};
    var dep = Math.min(w * 0.34, 58 * scale);
    var dx = dep * 0.62, dy = dep * 0.42;
    var x0 = cx - w / 2, x1 = cx + w / 2;
    var alpha = opts.alpha == null ? 1 : opts.alpha;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineJoin = 'round';

    /* 오른쪽 옆면 */
    ctx.beginPath();
    ctx.moveTo(x1, topY);
    ctx.lineTo(x1 + dx, topY - dy);
    ctx.lineTo(x1 + dx, topY - dy + h);
    ctx.lineTo(x1, topY + h);
    ctx.closePath();
    ctx.fillStyle = darken(hex, 0.20);
    ctx.fill();

    /* 앞면 */
    var g = ctx.createLinearGradient(0, topY, 0, topY + h);
    g.addColorStop(0, lighten(hex, 0.14));
    g.addColorStop(0.55, hex);
    g.addColorStop(1, darken(hex, 0.07));
    ctx.fillStyle = g;
    ctx.fillRect(x0, topY, w, h);

    /* 앞면 아래 그림자 */
    ctx.fillStyle = 'rgba(35,64,107,0.10)';
    ctx.fillRect(x0, topY + h - Math.max(2, h * 0.14), w, Math.max(2, h * 0.14));

    /* 윗면 */
    ctx.beginPath();
    ctx.moveTo(x0, topY);
    ctx.lineTo(x1, topY);
    ctx.lineTo(x1 + dx, topY - dy);
    ctx.lineTo(x0 + dx, topY - dy);
    ctx.closePath();
    ctx.fillStyle = lighten(hex, 0.34);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * alpha).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1, 1.1 * scale);
    ctx.stroke();

    /* 윗면 광택 */
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x0, topY);
    ctx.lineTo(x1, topY);
    ctx.lineTo(x1 + dx, topY - dy);
    ctx.lineTo(x0 + dx, topY - dy);
    ctx.closePath();
    ctx.clip();
    var gg = ctx.createLinearGradient(x0, topY - dy, x1, topY);
    gg.addColorStop(0, 'rgba(255,255,255,0.34)');
    gg.addColorStop(0.5, 'rgba(255,255,255,0.02)');
    gg.addColorStop(1, 'rgba(255,255,255,0.18)');
    ctx.fillStyle = gg;
    ctx.fillRect(x0 - 2, topY - dy - 2, w + dx + 4, dy + 4);
    ctx.restore();

    if (opts.glow) {
      ctx.shadowColor = opts.glow;
      ctx.shadowBlur = 16 * scale;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x0, topY);
      ctx.lineTo(x1, topY);
      ctx.lineTo(x1 + dx, topY - dy);
      ctx.lineTo(x0 + dx, topY - dy);
      ctx.closePath();
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  function starPath(cx, cy, r, inner) {
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var ang = -Math.PI / 2 + i * Math.PI / 4;
      var rr = i % 2 === 0 ? r : r * (inner || 0.36);
      var px = cx + Math.cos(ang) * rr, py = cy + Math.sin(ang) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function camTopY() {
    var settle = clamp(camFloor / 9, 0, 1);
    return H * (0.78 - 0.18 * settle);
  }

  function drawTower() {
    if (!engine) return;
    var skin = activeSkin();
    var H1 = BH_FACTOR * scale;
    /* 낮은 층에서는 받침대가 화면 아래에 머물고, 높아질수록 카메라가 따라 올라간다. */
    var camTop = camTopY();
    var yOf = function (f) { return camTop + (camFloor - f) * H1; };
    var i, b;

    /* 받침대 아래 부드러운 그림자 */
    var baseTop = yOf(0);
    if (baseTop < H + H1) {
      var bw = engine.blocks[0].w * scale;
      ctx.save();
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = '#4b76a4';
      ctx.beginPath();
      ctx.ellipse(originX, baseTop + H1 + 6 * scale, bw * 0.56, 9 * scale, 0, 0, 6.2832);
      ctx.fill();
      ctx.restore();
    }

    for (i = 0; i < engine.blocks.length; i++) {
      b = engine.blocks[i];
      var by = yOf(b.floor);
      if (by > H + H1 * 2) continue;
      if (by < -H1 * 3) continue;
      var col = b.floor === 0 ? '#dbe6f4' : skin.colors[b.color % skin.colors.length];
      drawBox(originX + b.x * scale, by, b.w * scale, H1, col, {
        glow: b.perfect && b.floor > 0 ? 'rgba(255,255,220,0.9)' : null
      });

      if (b.perfect && b.floor > 0 && b.w > 40) {
        var tw = 0.6 + 0.4 * Math.sin(elapsed * 2.2 + b.floor);
        ctx.save();
        ctx.globalAlpha = 0.55 + 0.35 * tw;
        ctx.fillStyle = '#fffbe0';
        starPath(originX + b.x * scale, by - Math.min(b.w * 0.34, 58 * scale) * 0.36, 4.4 * scale, 0.34);
        ctx.fill();
        ctx.restore();
      }
    }

    if (engine.phase !== 'moving' || !engine.current) return;
    var top = engine.top();
    var topY = yOf(top.floor);
    var tol = engine.toleranceNow();
    var tw2 = top.w * scale;

    /* PERFECT 존 표시 */
    var band = Math.min(tw2, tol * 2 * scale);
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = 'rgba(255,244,170,0.95)';
    roundRectPath(originX + top.x * scale - band / 2, topY - 5 * scale, band, 8 * scale, 4 * scale);
    ctx.fill();
    ctx.strokeStyle = 'rgba(235,180,40,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    /* 목표 중심 표시 */
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(originX + top.x * scale, topY - 1.5 * scale, 1.9 * scale, 0, 6.2832);
    ctx.fill();
    ctx.restore();

    /* 떨어질 블록 위치 */
    var curX = originX + engine.current.x * scale;
    var curW = engine.current.w * scale;
    var floatGap = 12 * scale;
    var cby = yOf(engine.floor + 1) - floatGap;

    /* 움직이는 블록 */
    var mcol = skin.colors[(engine.floor + 1) % skin.colors.length];
    drawBox(curX, cby, curW, H1, mcol, { glow: skin.glow });
  }

  /* ── 그리기: 효과 ───────────────────────────────────────────────────── */
  var rings = [], floats = [], pieces = [], sparks = [];

  function resetFx() { rings = []; floats = []; pieces = []; sparks = []; shake = 0; }

  function addPerfectFx(res) {
    var skin = activeSkin();
    var top = engine.top();
    var H1 = BH_FACTOR * scale;
    var y = camTopY() + (camFloor - top.floor) * H1;
    var x = originX + top.x * scale;
    rings.push({ x: x, y: y, t: 0, color: '#fff2a8' });
    rings.push({ x: x, y: y, t: 0.12, color: skin.accent });
    floats.push({ x: x, y: y - 26 * scale, t: 0, text: 'PERFECT!', color: '#e08a00', size: 17 * scale });
    for (var i = 0; i < 10; i++) {
      var a = (i / 10) * 6.2832;
      sparks.push({
        x: x, y: y, vx: Math.cos(a) * (40 + Math.random() * 90) * scale,
        vy: Math.sin(a) * (30 + Math.random() * 60) * scale - 40 * scale,
        t: 0, life: 0.6 + Math.random() * 0.4,
        c: i % 3 === 0 ? skin.accent : '#fff7c2', r: (1.5 + Math.random() * 2.2) * scale
      });
    }
  }

  function addCutFx(res) {
    var top = engine.top();
    var H1 = BH_FACTOR * scale;
    var y = camTopY() + (camFloor - (top.floor - 1)) * H1;
    var skin = activeSkin();
    var col = skin.colors[(top.floor) % skin.colors.length];
    if (res.cut) {
      pieces.push({
        x: originX + res.cut.x * scale, y: y,
        w: res.cut.w * scale, h: H1, color: col,
        vx: res.cut.dir * (30 + Math.random() * 40) * scale,
        vy: -40 * scale, rot: 0,
        rv: res.cut.dir * (2 + Math.random() * 2), a: 1
      });
    }
    shake = Math.min(6, 3 + res.cut.w * 0.05);
  }

  function updateFx(dt) {
    var i;
    for (i = rings.length - 1; i >= 0; i--) {
      rings[i].t += dt;
      if (rings[i].t > 0.62) rings.splice(i, 1);
    }
    for (i = floats.length - 1; i >= 0; i--) {
      floats[i].t += dt;
      if (floats[i].t > 0.85) floats.splice(i, 1);
    }
    for (i = pieces.length - 1; i >= 0; i--) {
      var p = pieces[i];
      p.vy += 1500 * scale * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.rv * dt;
      if (p.y > H + 120) pieces.splice(i, 1);
    }
    for (i = sparks.length - 1; i >= 0; i--) {
      var s = sparks[i];
      s.t += dt;
      s.vy += 120 * scale * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.t > s.life) sparks.splice(i, 1);
    }
    if (shake > 0) shake = Math.max(0, shake - dt * 22);
  }

  function drawFx() {
    var i;
    for (i = 0; i < rings.length; i++) {
      var r = rings[i];
      var k = r.t / 0.62;
      var rad = (10 + k * 58) * scale;
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1.5, 3 * (1 - k) * scale);
      ctx.beginPath();
      ctx.ellipse(r.x, r.y - 2 * scale, rad, rad * 0.34, 0, 0, 6.2832);
      ctx.stroke();
      ctx.restore();
    }

    for (i = 0; i < sparks.length; i++) {
      var s = sparks[i];
      var a = 1 - s.t / s.life;
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = s.c;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r * (0.5 + a), 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (i = 0; i < floats.length; i++) {
      var f = floats[i];
      var kk = f.t / 0.85;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - kk);
      ctx.font = '900 ' + Math.round(f.size) + 'px -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.strokeText(f.text, f.x, f.y - kk * 26 * scale);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y - kk * 26 * scale);
      ctx.restore();
    }

    for (i = 0; i < pieces.length; i++) {
      var p = pieces[i];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = clamp(1 - (p.y - H) / 240, 0, 1);
      drawBox(0, 0, p.w, p.h, p.color, {});
      ctx.restore();
    }
  }

  function roundRectPath(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawHomeDecor() {
    var skin = activeSkin();
    var bob = Math.sin(elapsed * 1.1) * 5 * scale;
    var items = [
      { x: 0.12, y: 0.33, s: 0.78, c: skin.colors[1], r: -0.12 },
      { x: 0.88, y: 0.45, s: 0.62, c: skin.colors[3], r: 0.16 },
      { x: 0.2, y: 0.58, s: 0.44, c: skin.colors[5] || skin.colors[1], r: 0.08 }
    ];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var w = 54 * it.s * scale * 1.6;
      drawBox(W * it.x, H * it.y + bob * (i % 2 ? 1 : -1), w, 20 * it.s * scale * 1.6, it.c, { alpha: 0.55 });
    }
  }

  /* ── 화면 그리기 ────────────────────────────────────────────────────── */
  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var floor = engine ? engine.floor : 7;
    if (state === 'home') floor = 7;
    drawSky(floor);

    ctx.save();
    if (shake > 0) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }
    if (engine) drawTower();
    drawFx();
    ctx.restore();

    if (state === 'home') drawHomeDecor();

    /* 상단 가독성 그라데이션 */
    var topG = ctx.createLinearGradient(0, 0, 0, H * 0.14);
    topG.addColorStop(0, 'rgba(255,255,255,0.22)');
    topG.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = topG;
    ctx.fillRect(0, 0, W, H * 0.14);
  }

  /* ── 루프 ───────────────────────────────────────────────────────────── */
  function loop(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    elapsed += dt;

    if (engine && (state === 'play' || state === 'over' || state === 'clear')) {
      camFloor += (engine.floor - camFloor) * Math.min(1, dt * 5.5);
    } else if (state === 'ready') {
      camFloor += (0 - camFloor) * Math.min(1, dt * 8);
    }

    if (engine && state === 'play' && engine.phase === 'moving') {
      acc += dt;
      var guard = 0;
      while (acc >= T.DT && guard++ < 12) {
        engine.step(T.DT);
        acc -= T.DT;
      }
      updateHud();
    } else {
      acc = 0;
    }

    updateFx(dt);
    render();
    requestAnimationFrame(loop);
  }

  /* ── HUD ────────────────────────────────────────────────────────────── */
  function updateHud() {
    if (!engine) return;
    var st = engine.state();
    elFloor.textContent = String(st.floor);
    elHeight.textContent = st.heightM.toFixed(1) + ' m';
    elMode.textContent = engine.mode === 'endless'
      ? '무한 타워'
      : (engine.stage ? '스테이지 ' + engine.stage.n : '무한 타워');
    elBest.textContent = '최고 ' + Math.max(save.bestFloors, st.floor) + '층';

    if (st.combo >= 2) {
      elCombo.classList.remove('hidden');
      elComboNum.textContent = String(st.combo);
      if (st.combo !== lastComboShown) {
        elCombo.style.animation = 'none';
        void elCombo.offsetWidth;
        elCombo.style.animation = '';
      }
    } else {
      elCombo.classList.add('hidden');
    }
    lastComboShown = st.combo;

    if (engine.stage) {
      elGoal.classList.remove('hidden');
      var g = st.goal;
      var txt = g.floors + '층';
      if (g.combo > 0) txt += ' · 콤보 ' + g.combo;
      if (g.floorsLeft === 0 && g.comboLeft > 0) txt = '콤보 ' + g.combo + ' 필요 (' + (g.comboLeft) + ' 남음)';
      elGoalText.textContent = txt;
    } else {
      elGoal.classList.add('hidden');
    }
  }

  /* ── 화면 전환 ──────────────────────────────────────────────────────── */
  function showScreen(name) {
    elHome.classList.toggle('hidden', name !== 'home');
    elStages.classList.toggle('hidden', name !== 'stages');
    elSkins.classList.toggle('hidden', name !== 'skins');
    elHud.classList.toggle('hidden', name !== 'play');
    if (name !== 'play') {
      elCombo.classList.add('hidden');
      elGoal.classList.add('hidden');
    }
  }

  function hideModal() { elModal.classList.add('hidden'); }

  function showModal(opts) {
    $('modal-kicker').textContent = opts.kicker || '';
    $('modal-title').textContent = opts.title || '';
    $('modal-desc').textContent = opts.desc || '';
    var stats = $('modal-stats');
    stats.innerHTML = opts.stats || '';
    var btnP = $('modal-primary');
    var btnS = $('modal-secondary');
    var btnH = $('modal-home');
    btnP.textContent = opts.primaryLabel || '시작';
    btnP.classList.toggle('hidden', !opts.primaryLabel);
    btnP.onclick = opts.primary || null;
    btnS.textContent = opts.secondaryLabel || '';
    btnS.classList.toggle('hidden', !opts.secondaryLabel);
    btnS.onclick = opts.secondary || null;
    btnH.classList.toggle('hidden', !opts.showHome);
    btnH.onclick = goHome;
    elModal.classList.remove('hidden');
  }

  function statHtml(label, value, gold) {
    return '<div class="stat' + (gold ? ' gold' : '') + '"><b>' + value + '</b><small>' + label + '</small></div>';
  }

  function starsHtml(n) {
    var out = '';
    for (var i = 0; i < 3; i++) out += '<span class="' + (i < n ? '' : 'off') + '">★</span>';
    return out;
  }

  /* ── 홈 ─────────────────────────────────────────────────────────────── */
  function goHome() {
    cancelPending();
    if (engine && engine.mode === 'endless' && engine.floor > save.bestFloors) {
      save.bestFloors = engine.floor;
      save.bestHeight = Math.max(save.bestHeight, engine.heightMeters());
      save.bestScore = Math.max(save.bestScore, engine.score);
      persist();
    }
    engine = null;
    session = { mode: 'endless', stage: null };
    state = 'home';
    hideModal();
    showScreen('home');
    updateHome();
    camFloor = 0;
    resetFx();
    persist();
  }

  function updateHome() {
    elHomeBest.textContent = String(save.bestFloors);
    elHomeStars.textContent = String(totalStars());
    elHomeHeight.textContent = String(Math.round(save.bestHeight));
    elHomeSkin.textContent = activeSkin().name;
    elStageStars.textContent = String(totalStars());
    elSkinStars.textContent = String(totalStars());
    var soundOn = !!save.sound;
    [btnSound, btnSoundHome].forEach(function (b) {
      if (!b) return;
      b.textContent = soundOn ? '♪' : '♪';
      b.classList.toggle('off', !soundOn);
      b.setAttribute('aria-label', soundOn ? '소리 끄기' : '소리 켜기');
    });
  }

  /* ── 무한 타워 ──────────────────────────────────────────────────────── */
  function startEndless() {
    cancelPending();
    ensureAudio();
    trialSkin = null;
    engine = new window.TowerEngine({ mode: 'endless' });
    session = { mode: 'endless', stage: null };
    state = 'play';
    camFloor = 0;
    resetFx();
    hideModal();
    showScreen('play');
    updateHud();
  }

  /* ── 스테이지 ───────────────────────────────────────────────────────── */
  function openStage(n) {
    cancelPending();
    ensureAudio();
    var stage = null;
    for (var i = 0; i < STAGES.length; i++) if (STAGES[i].n === n) stage = STAGES[i];
    if (!stage) return;
    engine = new window.TowerEngine({ mode: 'stage', stage: stage });
    session = { mode: 'stage', stage: stage };
    state = 'ready';
    camFloor = 0;
    resetFx();
    showScreen('play');
    updateHud();
    var goalTxt = stage.floors + '층';
    if (stage.combo > 0) goalTxt += ' + PERFECT 콤보 ' + stage.combo;
    showModal({
      kicker: 'STAGE ' + String(stage.n).padStart(2, '0'),
      title: stage.name,
      desc: stage.hint + '\n목표 ' + goalTxt,
      stats: statHtml('목표 층수', stage.floors + '층') + statHtml('시작 폭', Math.round(stage.width)) + statHtml('속도', '×' + stage.speed.toFixed(2)),
      primaryLabel: '시작',
      primary: beginStage,
      secondaryLabel: '나가기',
      secondary: openStages,
      showHome: false
    });
  }

  function beginStage() {
    if (!engine) return;
    ensureAudio();
    hideModal();
    state = 'play';
    acc = 0;
    updateHud();
  }

  /* ── 일시정지 ───────────────────────────────────────────────────────── */
  function pauseGame() {
    if (state !== 'play' || !engine) return;
    state = 'paused';
    showModal({
      kicker: 'PAUSE',
      title: '잠시 쉬어 가요',
      desc: '지금까지 ' + engine.floor + '층 · ' + engine.heightMeters().toFixed(1) + 'm',
      stats: statHtml('층수', engine.floor + '층') +
        (engine.mode === 'stage' ? statHtml('목표', engine.stage.floors + '층') : statHtml('점수', engine.score)),
      primaryLabel: '계속하기',
      primary: resumeGame,
      secondaryLabel: '다시 시작',
      secondary: engine.mode === 'stage' ? function () { openStage(session.stage.n); } : startEndless,
      showHome: true
    });
  }

  function resumeGame() {
    if (!engine) { goHome(); return; }
    hideModal();
    state = 'play';
    acc = 0;
    lastTs = 0;
  }

  /* ── 게임오버 ───────────────────────────────────────────────────────── */
  function finishOver() {
    if (!engine) return;
    state = 'over';
    showScreen('play');
    var best = save.bestFloors;
    var isNew = engine.floor > best;
    if (isNew) {
      save.bestFloors = engine.floor;
      save.bestHeight = Math.max(save.bestHeight, engine.heightMeters());
    }
    save.bestScore = Math.max(save.bestScore, engine.score);
    save.plays += 1;
    persist();
    updateHome();
    elBest.textContent = '최고 ' + save.bestFloors + '층';
    sfxOver();
    showModal({
      kicker: 'GAME OVER',
      title: engine.floor + '층에서 멈췄어요',
      desc: isNew ? '새 최고 기록! ' + save.bestFloors + '층까지 올라갔어요.' : '최고 기록은 ' + save.bestFloors + '층이에요.',
      stats: statHtml('층수', engine.floor + '층', true) + statHtml('고도', engine.heightMeters().toFixed(1) + 'm') + statHtml('점수', engine.score),
      primaryLabel: '다시 도전',
      primary: engine.mode === 'stage' ? function () { openStage(session.stage.n); } : startEndless,
      secondaryLabel: engine.mode === 'stage' ? '스테이지 목록' : '홈으로',
      secondary: engine.mode === 'stage' ? openStages : goHome,
      showHome: false
    });
  }

  /* ── 스테이지 클리어 ────────────────────────────────────────────────── */
  function starsForStage(stage, eng) {
    var stars = 1;
    if (eng.perfects >= Math.ceil(stage.floors * 0.35)) stars += 1;
    if (eng.maxCombo >= Math.max(3, (stage.combo || 0) + 3)) stars += 1;
    return Math.min(3, stars);
  }

  function finishClear() {
    if (!engine) return;
    state = 'clear';
    var stage = session.stage;
    var stars = starsForStage(stage, engine);
    var prev = Number(save.stages[stage.n]) || 0;
    if (stars > prev) save.stages[stage.n] = stars;
    save.bestFloors = Math.max(save.bestFloors, engine.floor);
    save.bestHeight = Math.max(save.bestHeight, engine.heightMeters());
    save.bestScore = Math.max(save.bestScore, engine.score);
    persist();
    updateHome();
    sfxClear();
    var isLast = stage.n >= STAGES.length;
    showModal({
      kicker: 'STAGE CLEAR',
      title: stage.name + ' 클리어!',
      desc: '목표 ' + stage.floors + '층을 쌓았어요. 별을 모아 새 스킨을 열어 보세요.',
      stats: '<div class="modal-stars">' + starsHtml(stars) + '</div>' +
        statHtml('층수', engine.floor + '층', true) +
        statHtml('최대 콤보', engine.maxCombo) +
        statHtml('PERFECT', engine.perfects),
      primaryLabel: isLast ? '무한 타워 도전' : '다음 스테이지',
      primary: isLast ? startEndless : function () { openStage(stage.n + 1); },
      secondaryLabel: '다시 하기',
      secondary: function () { openStage(stage.n); },
      showHome: true
    });
  }

  /* ── 탭 ─────────────────────────────────────────────────────────────── */
  function doTap() {
    if (state !== 'play' || !engine || engine.phase !== 'moving') return;
    ensureAudio();
    var res = engine.tap();
    if (!res.ok) return;
    sfxPlace(res);
    if (res.type === 'perfect') addPerfectFx(res);
    else if (res.type === 'partial') addCutFx(res);
    else if (res.type === 'miss') { shake = 8; sfxOver(); }
    updateHud();

    if (res.cleared) {
      cancelPending();
      pendingTimer = setTimeout(finishClear, 750);
    } else if (res.over) {
      cancelPending();
      state = 'ending';
      pendingTimer = setTimeout(finishOver, 750);
    }
  }

  function cancelPending() {
    if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = null; }
  }

  /* ── 입력 ───────────────────────────────────────────────────────────── */
  canvas.addEventListener('pointerdown', function (e) {
    if (state === 'play') {
      e.preventDefault();
      doTap();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
      if (state === 'play') { e.preventDefault(); doTap(); }
      else if (state === 'ready') { e.preventDefault(); beginStage(); }
      else if (state === 'paused') { e.preventDefault(); resumeGame(); }
    }
    if (e.code === 'Escape') {
      if (state === 'play') pauseGame();
      else if (state === 'stages' || state === 'skins') goHome();
    }
  });

  /* ── 버튼 ───────────────────────────────────────────────────────────── */
  $('btn-endless').addEventListener('click', function () { ensureAudio(); startEndless(); });
  $('btn-stages').addEventListener('click', function () { openStages(); });
  $('btn-skins').addEventListener('click', function () { openSkins(); });
  $('btn-back-stages').addEventListener('click', goHome);
  $('btn-back-skins').addEventListener('click', goHome);
  btnPause.addEventListener('click', pauseGame);
  [btnSound, btnSoundHome].forEach(function (b) {
    if (!b) return;
    b.addEventListener('click', function () {
      save.sound = !save.sound;
      persist();
      updateHome();
      if (save.sound) { ensureAudio(); tone(hz(7), 0.12, 'sine', 0.05); }
      showToast(save.sound ? '소리 켜짐' : '소리 꺼짐');
    });
  });

  function openStages() {
    cancelPending();
    engine = null;
    state = 'stages';
    hideModal();
    buildStageGrid();
    showScreen('stages');
    elStageStars.textContent = String(totalStars());
  }

  function openSkins() {
    cancelPending();
    engine = null;
    state = 'skins';
    hideModal();
    buildSkinGrid();
    showScreen('skins');
    elSkinStars.textContent = String(totalStars());
  }

  /* ── 스테이지 목록 ──────────────────────────────────────────────────── */
  function buildStageGrid() {
    var html = '';
    var cleared = 0;
    for (var k in save.stages) if ((Number(save.stages[k]) || 0) > 0) cleared++;
    for (var i = 0; i < STAGES.length; i++) {
      var st = STAGES[i];
      var got = Math.max(0, Math.min(3, Number(save.stages[st.n]) || 0));
      var stars = '';
      for (var s = 0; s < 3; s++) {
        stars += '<span class="' + (s < got ? '' : 'off') + '">★</span>';
      }
      var cls = 'stage-cell' + (got > 0 ? ' done' : '') + (st.n === cleared + 1 ? ' current' : '');
      html += '<button class="' + cls + '" data-stage="' + st.n + '" aria-label="스테이지 ' + st.n + ' ' + st.name + '">' +
        '<span class="sc-n">' + st.n + '</span>' +
        '<span class="sc-stars">' + stars + '</span>' +
        '<span class="sc-goal">' + st.floors + '층</span>' +
        '</button>';
    }
    elStageGrid.innerHTML = html;
    var btns = elStageGrid.querySelectorAll('.stage-cell');
    for (var b = 0; b < btns.length; b++) {
      btns[b].addEventListener('click', function () {
        var n = Number(this.getAttribute('data-stage'));
        openStage(n);
      });
    }
  }

  /* ── 스킨 목록 ──────────────────────────────────────────────────────── */
  function buildSkinGrid() {
    var current = activeSkin();
    var html = '';
    for (var i = 0; i < SKINS.length; i++) {
      var sk = SKINS[i];
      var owned = skinUnlocked(sk);
      var selected = current.id === sk.id;
      var stateTxt = selected ? '사용 중' : (owned ? '보유' : (trialSkin === sk.id ? '체험 중' : '별 ' + sk.cost + ' 필요'));
      var stateCls = selected ? 'selected' : (owned ? 'owned' : (trialSkin === sk.id ? 'trial' : ''));
      var sw = '';
      for (var c = 0; c < Math.min(5, sk.colors.length); c++) {
        sw += '<i style="background:' + sk.colors[c] + '"></i>';
      }
      html += '<button class="skin-card' + (selected ? ' selected' : '') + '" data-skin="' + sk.id + '">' +
        '<span class="skin-swatches">' + sw + '</span>' +
        '<span class="skin-name">' + sk.name + '</span>' +
        '<span class="skin-en">' + sk.en + '</span>' +
        '<span class="skin-state ' + stateCls + '">' + stateTxt + '</span>' +
        '</button>';
    }
    elSkinGrid.innerHTML = html;
    var cards = elSkinGrid.querySelectorAll('.skin-card');
    for (var j = 0; j < cards.length; j++) {
      cards[j].addEventListener('click', function () {
        chooseSkin(this.getAttribute('data-skin'));
      });
    }
  }

  function chooseSkin(id) {
    var sk = skinById(id);
    if (skinUnlocked(sk)) {
      save.skin = sk.id;
      trialSkin = null;
      persist();
      showToast(sk.name + ' 적용!');
    } else if (trialSkin === sk.id) {
      trialSkin = null;
      showToast('체험을 끝냈어요');
    } else {
      trialSkin = sk.id;
      showToast('체험 모드 · 별 ' + sk.cost + '개를 모으면 저장돼요');
    }
    buildSkinGrid();
    updateHome();
  }

  function showToast(msg) {
    elToast.textContent = msg;
    elToast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { elToast.classList.add('hidden'); }, 1900);
  }

  /* ── 시작 ───────────────────────────────────────────────────────────── */
  resize();
  updateHome();
  requestAnimationFrame(loop);

  /* 홈이 준비된 뒤 한 번 더 크기를 맞춘다(모바일 주소창 대응). */
  setTimeout(resize, 60);
  setTimeout(resize, 400);

  /* ── 검증·스크린샷용 공개 API ──────────────────────────────────────── */
  window.__OTT = {
    get state() { return state; },
    get engine() { return engine; },
    get save() { return save; },
    get camFloor() { return camFloor; },
    get skin() { return activeSkin().id; },
    get stars() { return totalStars(); },
    stages: STAGES,
    skins: SKINS,
    startEndless: startEndless,
    startStage: openStage,
    begin: beginStage,
    tap: doTap,
    pause: pauseGame,
    resume: resumeGame,
    home: goHome,
    showScreen: showScreen,
    setOffset: function (off) {
      if (engine && engine.current) engine.current.x = engine.top().x + off;
    },
    autoPlay: function (n) {
      if (!engine) return null;
      var r = engine.autoPlay(n);
      updateHud();
      return r;
    },
    step: function (times, dt) {
      if (!engine) return;
      for (var i = 0; i < (times || 1); i++) engine.step(dt == null ? T.DT : dt);
    },
    currentX: function () { return engine && engine.current ? engine.current.x : null; },
    currentRange: function () { return engine && engine.current ? engine.current.range : null; },
    forceMiss: function () {
      if (!engine || !engine.current) return null;
      engine.current.x = engine.current.w * 2;
      doTap();
      return engine.lastResult;
    },
    chooseSkin: chooseSkin,
    openSkins: openSkins,
    openStages: openStages,
    resize: resize
  };
})();
