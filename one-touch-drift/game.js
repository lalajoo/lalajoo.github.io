/* ==========================================================================
   원터치 드리프트 · ONE-TOUCH DRIFT — 화면 · 소리 · 조작
   core.js 의 규칙을 그리기만 한다. (DOM/Canvas/WebAudio)
   ========================================================================== */
(function () {
  "use strict";

  var C = window.DRIFT_CORE;
  var T = C.TUNING;
  var TAU = Math.PI * 2;

  var $ = function (id) { return document.getElementById(id); };
  var clamp = C.clamp;

  /* ====================================================================== */
  /* 저장                                                                   */
  /* ====================================================================== */
  var save = loadSave();

  function loadSave() {
    var raw = null;
    try { raw = localStorage.getItem(C.SAVE_KEY); } catch (e) { raw = null; }
    if (!raw) return C.newSave();
    try { return C.sanitizeSave(JSON.parse(raw)); } catch (e) { return C.newSave(); }
  }

  function persist() {
    try { localStorage.setItem(C.SAVE_KEY, JSON.stringify(save)); } catch (e) { /* 사생활 보호 모드 */ }
  }

  /* ====================================================================== */
  /* 소리 (Web Audio 합성 — 외부 파일 없음)                                 */
  /* ====================================================================== */
  var Audio2 = {
    ctx: null, master: null, engine: null, engineGain: null, engine2: null,
    skid: null, skidGain: null, noise: null, muted: !!save.muted,
    ready: false,

    ensure: function () {
      if (this.ready) {
        if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
        return true;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
      } catch (e) { return false; }
      var ctx = this.ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.85;
      this.master.connect(ctx.destination);

      /* 엔진: 톱니 + 사각 */
      this.engine = ctx.createOscillator();
      this.engine.type = "sawtooth";
      this.engine.frequency.value = 60;
      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0;
      var lp = ctx.createBiquadFilter();
      lp.type = "lowpass"; lp.frequency.value = 900; lp.Q.value = 3;
      this.engine.connect(lp); lp.connect(this.engineGain); this.engineGain.connect(this.master);
      this.engine.start();

      this.engine2 = ctx.createOscillator();
      this.engine2.type = "square";
      this.engine2.frequency.value = 30;
      var g2 = ctx.createGain(); g2.gain.value = 0.35;
      this.engine2.connect(g2); g2.connect(this.engineGain);
      this.engine2.start();

      /* 타이어 스키드 노이즈 */
      var len = ctx.sampleRate * 2;
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      this.skid = ctx.createBufferSource();
      this.skid.buffer = buf; this.skid.loop = true;
      var bp = ctx.createBiquadFilter();
      bp.type = "bandpass"; bp.frequency.value = 2100; bp.Q.value = 1.1;
      this.skidGain = ctx.createGain();
      this.skidGain.gain.value = 0;
      this.skid.connect(bp); bp.connect(this.skidGain); this.skidGain.connect(this.master);
      this.skid.start();

      this.ready = true;
      return true;
    },

    setMuted: function (m) {
      this.muted = !!m;
      if (this.master) this.master.gain.value = m ? 0 : 0.85;
    },

    engineOn: function (on) {
      if (!this.ready) return;
      var g = this.engineGain.gain;
      g.cancelScheduledValues(this.ctx.currentTime);
      g.linearRampToValueAtTime(on ? 0.055 : 0.0, this.ctx.currentTime + 0.25);
    },

    setSpeed: function (v, boost) {
      if (!this.ready) return;
      var t = this.ctx.currentTime;
      var f = 48 + v * 0.42 + (boost ? 40 : 0);
      this.engine.frequency.setTargetAtTime(f, t, 0.09);
      this.engine2.frequency.setTargetAtTime(f * 0.5, t, 0.09);
      if (this.engineGain) this.engineGain.gain.setTargetAtTime(0.03 + Math.min(0.05, v / 9000), t, 0.15);
    },

    setSkid: function (amount) {
      if (!this.ready) return;
      this.skidGain.gain.setTargetAtTime(clamp(amount, 0, 1) * 0.16, this.ctx.currentTime, 0.06);
    },

    blip: function (freq, dur, type, vol, slideTo) {
      if (!this.ready || this.muted) return;
      var ctx = this.ctx, t = ctx.currentTime;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.16, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + dur + 0.02);
    },

    noiseBurst: function (dur, freq, vol, q) {
      if (!this.ready || this.muted || !this.noise) return;
      var ctx = this.ctx, t = ctx.currentTime;
      var src = ctx.createBufferSource();
      src.buffer = this.noise;
      var f = ctx.createBiquadFilter();
      f.type = "bandpass"; f.frequency.value = freq || 900; f.Q.value = q || 1;
      var g = ctx.createGain();
      g.gain.setValueAtTime(vol || 0.2, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t); src.stop(t + dur + 0.02);
    },

    coin: function () {
      this.blip(1245, 0.09, "sine", 0.13);
      var self = this;
      setTimeout(function () { self.blip(1865, 0.13, "sine", 0.11); }, 55);
    },
    boost: function () {
      this.noiseBurst(0.42, 1500, 0.2, 0.7);
      this.blip(240, 0.34, "sawtooth", 0.1, 760);
    },
    wall: function () {
      this.noiseBurst(0.16, 380, 0.24, 0.9);
      this.blip(96, 0.14, "triangle", 0.11, 62);
    },
    check: function () { this.blip(880, 0.1, "triangle", 0.09, 1180); },
    finish: function () {
      var notes = [523, 659, 784, 1047], self = this;
      notes.forEach(function (n, i) { setTimeout(function () { self.blip(n, 0.32, "triangle", 0.13); }, i * 95); });
    },
    fail: function () {
      var self = this;
      [440, 370, 294].forEach(function (n, i) { setTimeout(function () { self.blip(n, 0.3, "triangle", 0.11); }, i * 130); });
    },
    ui: function () { this.blip(660, 0.06, "sine", 0.07); },
    count: function (n) { this.blip(n > 0 ? 620 : 880, 0.12, "square", 0.09); }
  };

  /* ====================================================================== */
  /* 그리기                                                                 */
  /* ====================================================================== */
  /* 구형 WebView 대비 roundRect 폴리필 */
  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      var rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
      this.moveTo(x + rr, y);
      this.arcTo(x + w, y, x + w, y + h, rr);
      this.arcTo(x + w, y + h, x, y + h, rr);
      this.arcTo(x, y + h, x, y, rr);
      this.arcTo(x, y, x + w, y, rr);
      this.closePath();
      return this;
    };
  }

  var canvas = $("scene");
  var ctx = canvas.getContext("2d");
  var view = { w: 390, h: 844, dpr: 1, scale: 1 };
  var cam = { x: 0, y: 0, init: false };

  var THEMES = {
    beach: {
      out: ["#1eafd4", "#7fe0ee"], in: ["#ffe7b8", "#f6cf92"],
      road: "#4d5768", road2: "#3d4655", curbA: "#f4f7fa", curbB: "#e8524a",
      decor: "palm", line: "#ffeaa8"
    },
    alps: {
      out: ["#8fd08a", "#c8ecab"], in: ["#a8dd93", "#d6f0b6"],
      road: "#505a6b", road2: "#404a59", curbA: "#ffffff", curbB: "#e8524a",
      decor: "pine", line: "#fff6c8"
    },
    desert: {
      out: ["#f2c687", "#f8dda8"], in: ["#e9b978", "#f6d79f"],
      road: "#5a5560", road2: "#484450", curbA: "#fff8ea", curbB: "#e05a3c",
      decor: "cactus", line: "#fff0c0"
    },
    city: {
      out: ["#8f9bc9", "#c3cbe6"], in: ["#b9c3e2", "#dbe1f2"],
      road: "#474c60", road2: "#3a3e50", curbA: "#f7f8fc", curbB: "#e8524a",
      decor: "building", line: "#ffe9a0"
    },
    sky: {
      out: ["#a6e2fb", "#d8f3ff"], in: ["#c3ecff", "#eaf9ff"],
      road: "#6e7b90", road2: "#5a6679", curbA: "#ffffff", curbB: "#e8524a",
      decor: "cloud", line: "#ffffff"
    }
  };

  function resize() {
    var w = canvas.clientWidth || window.innerWidth;
    var h = canvas.clientHeight || window.innerHeight;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    view.w = w; view.h = h; view.dpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    view.scale = clamp(Math.min(w, h) / 470, 0.58, 1.35);
  }

  function hash2(ix, iy) {
    var h = (ix * 374761393 + iy * 668265263) | 0;
    h = (h ^ (h >> 13)) * 1274126177 | 0;
    return ((h ^ (h >> 16)) >>> 0) / 4294967296;
  }

  /* --- 장식물 ----------------------------------------------------------- */
  function drawPalm(x, y, s, dark) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = "rgba(30,60,40,0.14)";
    ctx.beginPath(); ctx.ellipse(4, 6, 20, 8, 0.4, 0, TAU); ctx.fill();
    ctx.strokeStyle = dark ? "#8b5a34" : "#a9713f";
    ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.quadraticCurveTo(-3, -10, 3, -24); ctx.stroke();
    ctx.fillStyle = dark ? "#23784a" : "#35a25e";
    for (var i = 0; i < 6; i++) {
      var a = -Math.PI / 2 + (i - 2.5) * 0.62;
      ctx.save();
      ctx.translate(3, -24); ctx.rotate(a);
      ctx.beginPath(); ctx.ellipse(11, 0, 13, 4.6, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = "#3f8f4e";
    ctx.beginPath(); ctx.arc(3, -22, 3.4, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawPine(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = "rgba(20,60,40,0.16)";
    ctx.beginPath(); ctx.ellipse(5, 6, 15, 6, 0.3, 0, TAU); ctx.fill();
    ctx.fillStyle = "#7a5232";
    ctx.fillRect(-2, -2, 4, 10);
    var col = ["#2f8c56", "#38a061", "#46b271"];
    for (var i = 0; i < 3; i++) {
      ctx.fillStyle = col[i];
      var w = 15 - i * 3.2, yy = -2 - i * 9;
      ctx.beginPath();
      ctx.moveTo(0, yy - 16); ctx.lineTo(-w, yy); ctx.lineTo(w, yy);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawCactus(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = "rgba(90,60,20,0.16)";
    ctx.beginPath(); ctx.ellipse(5, 6, 14, 6, 0.2, 0, TAU); ctx.fill();
    ctx.fillStyle = "#3f9d68";
    ctx.beginPath(); ctx.roundRect(-5, -26, 10, 32, 5); ctx.fill();
    ctx.beginPath(); ctx.roundRect(-15, -14, 8, 14, 4); ctx.fill();
    ctx.beginPath(); ctx.roundRect(7, -20, 8, 16, 4); ctx.fill();
    ctx.fillStyle = "#2f7d52";
    ctx.fillRect(-4, -22, 2, 24);
    ctx.restore();
  }

  function drawBuilding(x, y, s, r) {
    ctx.save();
    ctx.translate(x, y);
    var w = 26 + r * 26, h = 30 + r * 40;
    ctx.fillStyle = "rgba(40,40,80,0.18)";
    ctx.beginPath(); ctx.roundRect(-w / 2 + 5, -h + 8, w, h, 4); ctx.fill();
    ctx.fillStyle = r > 0.5 ? "#8f7fd0" : "#6f95c9";
    ctx.beginPath(); ctx.roundRect(-w / 2, -h, w, h, 4); ctx.fill();
    ctx.fillStyle = r > 0.5 ? "#a294dd" : "#7fa6d8";
    ctx.beginPath(); ctx.roundRect(-w / 2, -h, w * 0.42, h * 0.72, 4); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fillRect(-w / 2 + 4, -h + 6, w - 8, 4);
    ctx.fillStyle = "rgba(255,240,180,0.92)";
    for (var i = 0; i < 3; i++) {
      for (var j = 0; j < 3; j++) {
        if (hash2(Math.round(x) + i, Math.round(y) + j) > 0.42) {
          ctx.fillRect(-w / 2 + 5 + i * (w - 12) / 3, -h + 8 + j * (h - 14) / 3, (w - 14) / 4.2, 5);
        }
      }
    }
    ctx.restore();
  }

  function drawCloud(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = "rgba(255,255,255,0.62)";
    ctx.beginPath();
    ctx.ellipse(6, 7, 34, 13, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.96)";
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 15, 0, 0, TAU);
    ctx.ellipse(-20, 5, 17, 10, 0, 0, TAU);
    ctx.ellipse(20, 4, 19, 10, 0, 0, TAU);
    ctx.ellipse(-2, -7, 15, 11, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawBuoy(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, 2, 15, 0.25, 2.1); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 2, 21, 0.5, 1.9); ctx.stroke();
    ctx.fillStyle = "#f0f6fa";
    ctx.beginPath(); ctx.arc(0, 0, 6.4, 0, TAU); ctx.fill();
    ctx.fillStyle = "#e8524a";
    ctx.beginPath(); ctx.arc(0, 0, 6.4, Math.PI, TAU); ctx.fill();
    ctx.fillStyle = "#c9d6df";
    ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawDune(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = "rgba(200,150,80,0.22)";
    ctx.beginPath(); ctx.ellipse(0, 0, 46, 16, -0.2, 0, TAU); ctx.fill();
    ctx.fillStyle = "rgba(255,240,205,0.5)";
    ctx.beginPath(); ctx.ellipse(-6, -4, 30, 9, -0.2, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawRocks(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = "rgba(120,90,50,0.22)";
    ctx.beginPath(); ctx.ellipse(2, 3, 12, 5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = "#c9a978";
    ctx.beginPath(); ctx.ellipse(0, 0, 8, 5.5, 0.3, 0, TAU); ctx.fill();
    ctx.restore();
  }

  var DECOR_CELL = 148;
  function drawDecor(theme, x0, y0, x1, y1, tr) {
    var i0 = Math.floor(x0 / DECOR_CELL), i1 = Math.ceil(x1 / DECOR_CELL);
    var j0 = Math.floor(y0 / DECOR_CELL), j1 = Math.ceil(y1 / DECOR_CELL);
    for (var i = i0; i <= i1; i++) {
      for (var j = j0; j <= j1; j++) {
        var r1 = hash2(i, j), r2 = hash2(i + 91, j - 37), r3 = hash2(i - 13, j + 53);
        if (r1 < 0.10) continue;
        var px = (i + 0.18 + r2 * 0.64) * DECOR_CELL;
        var py = (j + 0.18 + r3 * 0.64) * DECOR_CELL;
        /* 도로 위에는 놓지 않는다 */
        var t = C.tOfPoint(tr, px, py);
        var lat = C.lateralOf(tr, px, py, t);
        if (Math.abs(lat) < tr.halfW + 62) continue;
        var s = 0.8 + r3 * 0.55;
        if (theme === "palm") {
          if (lat < 0) drawPalm(px, py, s, r2 > 0.55);
          else drawBuoy(px, py, 0.7 + r3 * 0.6);
        }
        else if (theme === "pine") drawPine(px, py, s);
        else if (theme === "cactus") {
          if (r2 > 0.62) drawCactus(px, py, s);
          else if (r2 > 0.3) drawRocks(px, py, s);
          else drawDune(px, py, s * 0.8);
        }
        else if (theme === "building") drawBuilding(px, py, s, r2);
        else if (r2 > 0.45) drawCloud(px, py, 0.8 + r3 * 0.9);
        else drawCloud(px, py, 0.45 + r3 * 0.5);
      }
    }
  }

  /* --- 트랙 ------------------------------------------------------------- */
  function ringPath(tr, offset) {
    var pts = tr.pts, n = pts.length;
    ctx.beginPath();
    for (var i = 0; i <= n; i++) {
      var idx = i % n;
      var p = pts[idx];
      var r = C.trackRadius(tr, idx / n);
      var k = (r + offset) / r;
      var x = tr.cx + (p[0] - tr.cx) * k;
      var y = tr.cy + (p[1] - tr.cy) * k;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawTrack(tr, theme) {
    var th = THEMES[theme] || THEMES.beach;

    /* 바깥 (바다·들판·모래) */
    var g = ctx.createLinearGradient(cam.x - 600, cam.y - 600, cam.x + 600, cam.y + 600);
    g.addColorStop(0, th.out[0]); g.addColorStop(1, th.out[1]);
    ctx.fillStyle = g;
    ctx.fillRect(cam.x - view.w / view.scale, cam.y - view.h / view.scale,
                 view.w * 2.2 / view.scale, view.h * 2.2 / view.scale);

    /* 도심: 바깥 블록에 옅은 도로 격자 */
    if (theme === "city") {
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 7;
      var gx0 = Math.floor((cam.x - 900) / 148) * 148;
      var gy0 = Math.floor((cam.y - 1100) / 148) * 148;
      for (var gx = gx0; gx < cam.x + 900; gx += 148) {
        ctx.beginPath(); ctx.moveTo(gx, cam.y - 1100); ctx.lineTo(gx, cam.y + 1100); ctx.stroke();
      }
      for (var gy = gy0; gy < cam.y + 1100; gy += 148) {
        ctx.beginPath(); ctx.moveTo(cam.x - 900, gy); ctx.lineTo(cam.x + 900, gy); ctx.stroke();
      }
      ctx.restore();
    }

    /* 안쪽 (인필드) */
    ringPath(tr, -tr.halfW - 18);
    var g2 = ctx.createRadialGradient(tr.cx, tr.cy, tr.R0 * 0.1, tr.cx, tr.cy, tr.R0);
    g2.addColorStop(0, th.in[0]); g2.addColorStop(1, th.in[1]);
    ctx.fillStyle = g2;
    ctx.fill();

    /* 트랙 그림자 (살짝 떠 보이게) */
    ctx.save();
    ctx.translate(11, 15);
    ctx.strokeStyle = "rgba(16,42,62,0.14)";
    ctx.lineWidth = tr.halfW * 2 + 18;
    ringPath(tr, 0);
    ctx.stroke();
    ctx.restore();

    /* 노면 */
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = th.road2;
    ctx.lineWidth = tr.halfW * 2 + 10;
    ringPath(tr, 0); ctx.stroke();

    ctx.strokeStyle = th.road;
    ctx.lineWidth = tr.halfW * 2;
    ringPath(tr, 0); ctx.stroke();

    /* 연석 (빨강/하양) */
    ctx.setLineDash([26, 26]);
    ctx.lineWidth = 11;
    ctx.strokeStyle = th.curbB;
    ringPath(tr, tr.halfW - 3); ctx.stroke();
    ringPath(tr, -tr.halfW + 3); ctx.stroke();
    ctx.setLineDash([26, 26]);
    ctx.lineDashOffset = 26;
    ctx.strokeStyle = th.curbA;
    ringPath(tr, tr.halfW - 3); ctx.stroke();
    ringPath(tr, -tr.halfW + 3); ctx.stroke();
    ctx.lineDashOffset = 0;
    ctx.setLineDash([]);

    /* 중앙 점선 */
    ctx.setLineDash([22, 26]);
    ctx.strokeStyle = th.line;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 3;
    ringPath(tr, 0); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);

    /* 결승선 */
    var p0 = C.trackPoint(tr, 0);
    var ang = C.trackAngle(tr, 0);
    ctx.save();
    ctx.translate(p0[0], p0[1]);
    ctx.rotate(ang);
    var cols = 8, cw = tr.halfW * 2 / cols, ch = 15;
    for (var r = 0; r < 2; r++) {
      for (var c = 0; c < cols; c++) {
        ctx.fillStyle = ((r + c) % 2 === 0) ? "#ffffff" : "#2b3546";
        ctx.fillRect(-ch + r * ch, -tr.halfW + c * cw, ch, cw);
      }
    }
    ctx.restore();
  }

  /* --- 자동차 ----------------------------------------------------------- */
  function drawCar(run, time) {
    var car = run.car;
    var x = run.x, y = run.y, h = run.h;
    var drift = clamp(run.slip / 0.7, 0, 1);

    ctx.save();
    ctx.translate(x, y);

    /* 그림자 */
    ctx.save();
    ctx.rotate(h);
    ctx.fillStyle = "rgba(10,30,45,0.22)";
    ctx.beginPath(); ctx.ellipse(2, 5, 25, 15, 0, 0, TAU); ctx.fill();
    ctx.restore();

    ctx.rotate(h);

    /* 바퀴 */
    var steerAng = run.steer * 0.42;
    ctx.fillStyle = "#1b232e";
    var wheels = [[-12, -11.5], [-12, 11.5], [13, -11.5], [13, 11.5]];
    for (var i = 0; i < wheels.length; i++) {
      var wx = wheels[i][0], wy = wheels[i][1];
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(i < 2 ? steerAng : 0);
      ctx.beginPath(); ctx.roundRect(-6.5, -4, 13, 8, 3); ctx.fill();
      ctx.restore();
    }

    /* 차체 */
    var grd = ctx.createLinearGradient(-21, -11, 21, 11);
    grd.addColorStop(0, shade(car.body, 26));
    grd.addColorStop(0.55, car.body);
    grd.addColorStop(1, shade(car.body, -22));
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.roundRect(-21, -11, 42, 22, 8); ctx.fill();

    /* 노즈/테일 */
    ctx.fillStyle = car.trim;
    ctx.beginPath(); ctx.roundRect(13, -9.5, 8, 19, 5); ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.roundRect(15, -7, 4, 14, 2); ctx.fill();
    ctx.globalAlpha = 1;

    /* 스포일러 */
    ctx.fillStyle = shade(car.body, -34);
    ctx.beginPath(); ctx.roundRect(-24, -12.5, 6, 25, 2.5); ctx.fill();

    /* 앞유리 */
    ctx.fillStyle = "rgba(240,252,255,0.95)";
    ctx.beginPath(); ctx.roundRect(-2, -8.4, 13, 16.8, 4); ctx.fill();
    ctx.fillStyle = "rgba(190,232,246,0.9)";
    ctx.beginPath(); ctx.roundRect(-3.4, -6.2, 5, 12.4, 2); ctx.fill();

    /* 헤드라이트 */
    ctx.fillStyle = car.accent;
    ctx.beginPath(); ctx.roundRect(19, -8.5, 3.4, 4.4, 1.5); ctx.fill();
    ctx.beginPath(); ctx.roundRect(19, 4.1, 3.4, 4.4, 1.5); ctx.fill();

    /* 드리프트 스파크 */
    if (drift > 0.15) {
      ctx.fillStyle = "rgba(255,220,120," + (0.35 + drift * 0.4) + ")";
      for (var k = 0; k < 3; k++) {
        var px = -16 + Math.sin(time * 23 + k * 2.1) * 3;
        var py = (k - 1) * 6.4;
        ctx.beginPath(); ctx.arc(px, py, 2.2 + drift * 2.4, 0, TAU); ctx.fill();
      }
    }

    /* 터보 불꽃 */
    if (run.boost > 0) {
      var bl = 16 + Math.random() * 18;
      var fg = ctx.createLinearGradient(-22, 0, -22 - bl, 0);
      fg.addColorStop(0, "rgba(255,255,210,0.95)");
      fg.addColorStop(0.45, "rgba(255,160,60,0.8)");
      fg.addColorStop(1, "rgba(255,80,40,0)");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-22, -7); ctx.lineTo(-22 - bl, 0); ctx.lineTo(-22, 7);
      ctx.closePath(); ctx.fill();
    }

    ctx.restore();
  }

  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16);
    var r = clamp(((n >> 16) & 255) + amt, 0, 255);
    var g = clamp(((n >> 8) & 255) + amt, 0, 255);
    var b = clamp((n & 255) + amt, 0, 255);
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  /* --- 코인 ------------------------------------------------------------- */
  function drawCoins(run, time) {
    var coins = run.track.coins;
    for (var i = 0; i < coins.length; i++) {
      var c = coins[i];
      if (c.got) continue;
      var d = Math.hypot(c.x - cam.x, c.y - cam.y);
      if (d > view.w / view.scale) continue;
      var w = Math.abs(Math.cos(time * 2.6 + i * 0.7));
      ctx.save();
      ctx.translate(c.x, c.y + Math.sin(time * 2.2 + i) * 2);
      ctx.scale(0.35 + w * 0.65, 1);
      var g = ctx.createRadialGradient(-3, -4, 1, 0, 0, 13);
      g.addColorStop(0, "#fff6c2"); g.addColorStop(0.55, "#ffd447"); g.addColorStop(1, "#e09a10");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.75)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 8.6, 0.5, 2.4); ctx.stroke();
      ctx.restore();
    }
  }

  /* --- 이펙트 ----------------------------------------------------------- */
  var marks = [], puffs = [], sparks = [], floaters = [];

  function addSkid(run) {
    var ca = Math.cos(run.h), sa = Math.sin(run.h);
    for (var i = -1; i <= 1; i += 2) {
      var bx = run.x + ca * -12 - sa * (i * 8);
      var by = run.y + sa * -12 + ca * (i * 8);
      marks.push({ x: bx, y: by, a: run.h, life: 3.2 });
    }
    if (marks.length > 460) marks.splice(0, marks.length - 460);
  }

  function addPuff(x, y) {
    puffs.push({ x: x, y: y, r: 5, life: 0.85, t: 0, vx: (Math.random() - 0.5) * 18, vy: (Math.random() - 0.5) * 18 });
  }

  function stepEffects(dt) {
    var i;
    for (i = marks.length - 1; i >= 0; i--) {
      marks[i].life -= dt;
      if (marks[i].life <= 0) marks.splice(i, 1);
    }
    for (i = puffs.length - 1; i >= 0; i--) {
      var p = puffs[i];
      p.t += dt; p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96;
      p.r += dt * 20;
      if (p.life <= 0) puffs.splice(i, 1);
    }
    for (i = sparks.length - 1; i >= 0; i--) {
      var s = sparks[i];
      s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.94; s.vy *= 0.94;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (i = floaters.length - 1; i >= 0; i--) {
      var f = floaters[i];
      f.life -= dt; f.y -= 26 * dt;
      if (f.life <= 0) floaters.splice(i, 1);
    }
  }

  function drawEffects() {
    var i;
    for (i = 0; i < marks.length; i++) {
      var m = marks[i];
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.a);
      ctx.globalAlpha = Math.min(0.34, m.life * 0.18);
      ctx.fillStyle = "#20262f";
      ctx.fillRect(-3.4, -2.1, 8.6, 4.2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    for (i = 0; i < puffs.length; i++) {
      var p = puffs[i];
      ctx.globalAlpha = Math.max(0, p.life * 0.34);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (i = 0; i < sparks.length; i++) {
      var s = sparks[i];
      ctx.globalAlpha = Math.max(0, Math.min(1, s.life * 2.4));
      ctx.fillStyle = s.c;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (i = 0; i < floaters.length; i++) {
      var f = floaters[i];
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 1.6));
      ctx.fillStyle = f.c;
      ctx.font = "900 22px 'Apple SD Gothic Neo', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(f.txt, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = "start";
  }

  /* --- 길 안내 화살표 --------------------------------------------------- */
  function drawGuide(run, time) {
    var tr = run.track;
    var tt = C.wrap01(run.t + clamp(0.5 * run.v / tr.len, 0.006, 0.055));
    var p = C.trackPoint(tr, tt);
    var a = C.trackAngle(tr, tt);
    var on = Math.sin(time * 4) * 0.5 + 0.5;
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(a);
    ctx.globalAlpha = 0.25 + on * 0.3;
    ctx.fillStyle = "#ffffff";
    for (var i = 0; i < 2; i++) {
      ctx.beginPath();
      var ox = i * 17 - 8;
      ctx.moveTo(ox - 9, -6);
      ctx.lineTo(ox + 1, 0);
      ctx.lineTo(ox - 9, 6);
      ctx.lineTo(ox - 4, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /* ====================================================================== */
  /* 게임 상태                                                              */
  /* ====================================================================== */
  var state = {
    screen: "home",
    run: null,
    last: 0,
    acc: 0,
    time: 0,
    holds: 0,
    hintTimer: 0,
    over: false,
    paused: false,
    startPad: 0
  };

  function setScreen(name) {
    state.screen = name;
    var home = $("screen-home"), play = $("screen-play");
    home.classList.toggle("is-on", name === "home");
    play.classList.toggle("is-on", name === "play");
    if (name !== "play") Audio2.setSkid(0);
  }

  function refreshHome() {
    $("chip-coins").innerHTML = '<i class="dot"></i><b>' + save.coins + "</b> 코인";
    var best = 0;
    for (var i = 0; i < C.TRACKS.length; i++) {
      var b = save.best[C.TRACKS[i].id] || 0;
      if (b > best) best = b;
    }
    if (save.rallyBest > best) best = save.rallyBest;
    $("chip-best").innerHTML = '<i class="dot gold"></i>최고 <b>' + best + "</b>";
    buildCarStrip();

    var next = 0;
    for (i = 0; i < C.TRACKS.length; i++) {
      if (C.stageUnlocked(save, i) && !save.clears[C.TRACKS[i].id]) { next = i; break; }
      if (C.stageUnlocked(save, i)) next = i;
    }
    $("btn-stage-sub").textContent = C.TRACKS[next].name;
  }

  function carSvg(car) {
    var body = car.body, trim = car.trim;
    return '<svg viewBox="0 0 64 30" aria-hidden="true">' +
      '<ellipse cx="32" cy="26" rx="21" ry="4" fill="rgba(10,40,60,0.16)"/>' +
      '<rect x="10" y="7" width="44" height="16" rx="6" fill="' + body + '"/>' +
      '<rect x="36" y="9" width="11" height="12" rx="4" fill="' + trim + '"/>' +
      '<rect x="12" y="10" width="12" height="10" rx="3" fill="rgba(240,252,255,0.9)"/>' +
      '<rect x="8" y="5" width="5" height="20" rx="2" fill="' + shade(body, -34) + '"/>' +
      '<circle cx="20" cy="7" r="3.4" fill="#1b232e"/><circle cx="20" cy="23" r="3.4" fill="#1b232e"/>' +
      '<circle cx="45" cy="7" r="3.4" fill="#1b232e"/><circle cx="45" cy="23" r="3.4" fill="#1b232e"/>' +
      "</svg>";
  }

  function buildCarStrip() {
    var strip = $("car-strip");
    var html = "";
    for (var i = 0; i < C.CARS.length; i++) {
      var car = C.CARS[i];
      var owned = save.cars.indexOf(car.id) >= 0;
      var on = save.car === car.id;
      html += '<button class="car-card' + (on ? " is-on" : "") + (owned ? "" : " locked") +
        '" data-car="' + car.id + '" aria-label="' + car.name + '">' +
        carSvg(car) +
        '<span class="cc-name">' + car.name + "</span>" +
        '<span class="cc-tag">' + car.tag + "</span>" +
        (owned ? '<span class="cc-tag">' + (on ? "선택됨" : "보유") + "</span>"
               : '<span class="cc-cost">' + car.cost + "</span>") +
        "</button>";
    }
    strip.innerHTML = html;
  }

  $("car-strip").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-car]");
    if (!btn) return;
    var id = btn.getAttribute("data-car");
    var car = C.carById(id);
    if (save.cars.indexOf(id) >= 0) {
      save.car = id;
      persist();
      Audio2.ensure(); Audio2.ui();
      buildCarStrip();
      showToast(car.name + " 선택");
      return;
    }
    if (save.coins < car.cost) {
      showToast("코인 " + (car.cost - save.coins) + "개 더 모으면 " + car.name + " 해금!");
      Audio2.ensure(); Audio2.blip(220, 0.18, "triangle", 0.1, 180);
      return;
    }
    if (C.buyCar(save, id)) {
      persist();
      Audio2.ensure(); Audio2.coin();
      refreshHome();
      showToast(car.name + " 해금! 바로 달려볼까요?");
    }
  });

  /* ====================================================================== */
  /* 패널                                                                   */
  /* ====================================================================== */
  function openPanel(html) {
    $("panel").innerHTML = html;
    $("overlay").classList.add("is-on");
  }
  function closePanel() {
    $("overlay").classList.remove("is-on");
    $("panel").innerHTML = "";
  }

  var toastTimer = null;
  function showToast(msg) {
    var el = $("toast");
    el.textContent = msg;
    el.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("is-on"); }, 1900);
  }

  function stageListHtml() {
    var html = '<div class="stage-list">';
    for (var i = 0; i < C.TRACKS.length; i++) {
      var tr = C.TRACKS[i];
      var unlocked = C.stageUnlocked(save, i);
      var done = !!save.clears[tr.id];
      var best = save.best[tr.id] || 0;
      var cls = !unlocked ? " is-locked" : (done ? "" : " is-next");
      html += '<button class="stage-item' + cls + '" data-stage="' + i + '"' +
        (unlocked ? "" : " disabled") + ">" +
        '<span class="stage-no">' + (unlocked ? (i + 1) : "🔒") + "</span>" +
        '<span class="stage-info"><span class="stage-name">' + tr.name + "</span>" +
        '<span class="stage-meta">' + tr.laps + "랩 · " + tr.time + "초 · " + tr.hint + "</span></span>" +
        '<span class="stage-best">' + (best ? best + "점" : "") + "</span></button>";
    }
    html += "</div>";
    return html;
  }

  function openStages() {
    Audio2.ensure(); Audio2.ui();
    openPanel(
      "<h2>스테이지</h2><p class=\"sub\">꾹 눌러 코너를 돌면 다음 코스가 열려요</p>" +
      stageListHtml() +
      '<div class="panel-actions"><button class="btn btn-ghost span2" data-act="close">닫기</button></div>'
    );
  }

  function openHelp() {
    Audio2.ensure(); Audio2.ui();
    openPanel(
      "<h2>이렇게 해요</h2><p class=\"sub\">버튼 하나, 5초면 익혀요</p>" +
      '<ul class="help-list">' +
      '<li><span class="help-ico">👆</span><span><b>화면을 꾹 누르면</b> 차가 오른쪽 코너 안쪽으로 부드럽게 드리프트해요.</span></li>' +
      '<li><span class="help-ico">👉</span><span><b>손을 떼면</b> 그 방향으로 쭉 직진! 코너를 벗어나면 바로 놓아 주세요.</span></li>' +
      '<li><span class="help-ico">⚡</span><span>코너에서 게이지가 차면, <b>손 떼는 순간 터보</b>가 터져요.</span></li>' +
      '<li><span class="help-ico">🪙</span><span>길 위의 코인을 모아 <b>더 빠른 차</b>를 해금해요.</span></li>' +
      '<li><span class="help-ico">🛡️</span><span>가드레일에 부딪히면 살짝 튕기고 느려질 뿐, 바로 이어서 달릴 수 있어요.</span></li>' +
      "</ul>" +
      '<div class="panel-actions"><button class="btn btn-primary span2" data-act="close">알겠어요</button></div>'
    );
  }

  function openPause() {
    if (!state.run || state.run.phase !== "play") return;
    state.paused = true;
    state.run.paused = true;
    Audio2.setSkid(0); Audio2.engineOn(false);
    openPanel(
      "<h2>잠시 멈춤</h2><p class=\"sub\">" + state.run.track.name + "</p>" +
      '<div class="rows"><div class="row"><span>남은 시간</span><b>' + state.run.timeLeft.toFixed(1) + "초</b></div>" +
      '<div class="row"><span>모은 코인</span><b>' + state.run.coinCount + "개</b></div></div>" +
      '<div class="panel-actions">' +
      '<button class="btn btn-primary" data-act="resume">이어하기</button>' +
      '<button class="btn btn-ghost" data-act="restart">다시</button>' +
      '<button class="btn btn-ghost span2" data-act="home">홈으로</button></div>'
    );
  }

  function openResult() {
    var run = state.run;
    var clear = run.cleared;
    var pay = run.mode === "rally" ? C.settleRally(save, run) : C.settleStage(save, run);
    persist();
    Audio2.engineOn(false); Audio2.setSkid(0);
    if (clear || run.mode === "rally") Audio2.finish(); else Audio2.fail();

    var title = run.mode === "rally" ? "랠리 종료!" : (clear ? "완주!" : "시간 초과");
    var sub = run.mode === "rally"
      ? run.lapsDone + "랩 · " + run.coinCount + "코인"
      : (clear ? run.track.name + " 클리어" : "다시 도전해 봐요");

    var nextIdx = -1;
    for (var i = 0; i < C.TRACKS.length; i++) {
      if (C.TRACKS[i].id === run.track.id) { nextIdx = i; break; }
    }
    var hasNext = clear && nextIdx >= 0 && nextIdx + 1 < C.TRACKS.length;
    var best = run.mode === "rally" ? save.rallyBest : (save.best[run.track.id] || 0);

    var html = "<h2>" + title + "</h2><p class=\"sub\">" + sub + "</p>" +
      '<div class="big">' + Math.round(pay.score) + "<small>점</small></div>" +
      '<div class="rows">' +
      '<div class="row"><span>이번 코인</span><b>+' + pay.coins + "</b></div>" +
      '<div class="row"><span>모은 코인</span><b>' + run.coinCount + "개</b></div>" +
      (run.mode === "stage" ? '<div class="row"><span>최고 점수</span><b>' + best + "</b></div>" : "") +
      '<div class="row"><span>보유 코인</span><b>' + save.coins + "</b></div>" +
      "</div><div class=\"panel-actions\">" +
      (hasNext ? '<button class="btn btn-primary" data-act="next">다음 코스</button>' : "") +
      '<button class="btn ' + (hasNext ? "btn-ghost" : "btn-primary") + '" data-act="retry">다시 달리기</button>' +
      '<button class="btn btn-ghost span2" data-act="home">홈으로</button></div>';
    openPanel(html);
    refreshHome();
  }

  /* ====================================================================== */
  /* 경기 시작 / 종료                                                       */
  /* ====================================================================== */
  function startStage(idx) {
    closePanel();
    Audio2.ensure();
    var run = C.newRun({"mode": "stage", "trackId": C.TRACKS[idx].id, "car": save.car, "countdown": 1.15});
    beginRun(run);
  }

  function startRally() {
    closePanel();
    Audio2.ensure();
    var seed = (Date.now() % 100000) | 0;
    var run = C.newRun({"mode": "rally", "seed": seed, "car": save.car, "countdown": 1.15});
    beginRun(run);
  }

  function beginRun(run) {
    state.run = run;
    state.over = false;
    state.paused = false;
    state.holds = 0;
    state.time = 0;
    state.acc = 0;
    marks.length = 0; puffs.length = 0; sparks.length = 0; floaters.length = 0;
    cam.x = run.x; cam.y = run.y; cam.init = true;
    setScreen("play");
    resize();
    showCount("준비!");
    Audio2.engineOn(true);
    updateHud(true);
    $("hint").classList.add("is-on");
    $("hint-text").textContent = run.mode === "rally"
      ? "꾹 눌러 코너 · 떼면 직선!"
      : "꾹 눌러 코너를 돌아요";
    setTimeout(function () { $("hint").classList.remove("is-on"); }, 3600);
  }

  var countTimer = null;
  var countHide = null;
  function showCount(txt) {
    var el = $("count");
    el.textContent = txt;
    el.classList.remove("is-on");
    void el.offsetWidth;
    el.classList.add("is-on");
    if (txt !== "GO!") Audio2.count(1);
    clearTimeout(countHide);
    countHide = setTimeout(function () { el.classList.remove("is-on"); }, 700);
  }

  function finishRun() {
    if (state.over) return;
    state.over = true;
    setHold(false);
    setTimeout(openResult, 420);
  }

  /* ====================================================================== */
  /* 입력                                                                   */
  /* ====================================================================== */
  function setHold(on) {
    if (!state.run || state.over || state.paused) { if (state.run) C.setInput(state.run, false); return; }
    C.setInput(state.run, on);
    if (on) state.holds++;
    if (on && state.run.phase === "play") $("hint").classList.remove("is-on");
  }

  var pointerDown = false;
  function onDown(e) {
    if (state.screen !== "play") return;
    if (state.paused || state.over) return;
    if (e && e.target && e.target.closest && e.target.closest(".icon-btn")) return;
    pointerDown = true;
    Audio2.ensure();
    setHold(true);
  }
  function onUp() {
    pointerDown = false;
    setHold(false);
  }

  document.addEventListener("pointerdown", function (e) {
    if (state.screen !== "play") return;
    onDown(e);
  }, { passive: true });
  document.addEventListener("pointerup", onUp, { passive: true });
  document.addEventListener("pointercancel", onUp, { passive: true });
  window.addEventListener("blur", onUp);

  document.addEventListener("keydown", function (e) {
    if (state.screen !== "play") return;
    if (e.code === "Space" || e.code === "ArrowRight" || e.code === "Enter") {
      e.preventDefault();
      if (!e.repeat) { Audio2.ensure(); setHold(true); }
    } else if (e.code === "Escape" || e.code === "KeyP") {
      if (state.paused) resumeRun(); else openPause();
    }
  });
  document.addEventListener("keyup", function (e) {
    if (e.code === "Space" || e.code === "ArrowRight" || e.code === "Enter") setHold(false);
  });

  document.addEventListener("contextmenu", function (e) {
    if (state.screen === "play") e.preventDefault();
  });

  function resumeRun() {
    closePanel();
    state.paused = false;
    if (state.run) state.run.paused = false;
    Audio2.engineOn(true);
  }

  /* ====================================================================== */
  /* 버튼                                                                   */
  /* ====================================================================== */
  $("btn-stage").addEventListener("click", openStages);
  $("btn-rally").addEventListener("click", startRally);
  $("btn-help").addEventListener("click", openHelp);
  $("btn-pause").addEventListener("click", function () {
    if (state.screen === "play") openPause();
  });

  $("btn-sound").addEventListener("click", function () {
    save.muted = !save.muted;
    Audio2.ensure();
    Audio2.setMuted(save.muted);
    this.classList.toggle("is-muted", save.muted);
    this.setAttribute("aria-label", save.muted ? "소리 켜기" : "소리 끄기");
    persist();
    if (!save.muted) Audio2.ui();
  });
  $("btn-sound").classList.toggle("is-muted", !!save.muted);

  $("panel").addEventListener("click", function (e) {
    var act = e.target.closest("[data-act]");
    if (act) {
      var a = act.getAttribute("data-act");
      Audio2.ensure(); Audio2.ui();
      if (a === "close") closePanel();
      else if (a === "resume") resumeRun();
      else if (a === "restart") {
        var wasRally = state.run && state.run.mode === "rally";
        closePanel();
        state.paused = false;
        if (wasRally) startRally();
        else {
          for (var i = 0; i < C.TRACKS.length; i++) {
            if (C.TRACKS[i].id === state.run.track.id) { startStage(i); break; }
          }
        }
      } else if (a === "home") {
        closePanel();
        state.paused = false;
        state.over = false;
        Audio2.engineOn(false);
        setScreen("home");
        refreshHome();
      } else if (a === "retry") {
        var rally = state.run && state.run.mode === "rally";
        closePanel();
        if (rally) startRally();
        else {
          for (var k = 0; k < C.TRACKS.length; k++) {
            if (C.TRACKS[k].id === state.run.track.id) { startStage(k); break; }
          }
        }
      } else if (a === "next") {
        var idx = -1;
        for (var n = 0; n < C.TRACKS.length; n++) {
          if (C.TRACKS[n].id === state.run.track.id) { idx = n; break; }
        }
        closePanel();
        if (idx >= 0 && idx + 1 < C.TRACKS.length) startStage(idx + 1);
        else { setScreen("home"); refreshHome(); }
      }
      return;
    }
    var st = e.target.closest("[data-stage]");
    if (st && !st.disabled) {
      var si = parseInt(st.getAttribute("data-stage"), 10);
      Audio2.ensure(); Audio2.ui();
      startStage(si);
    }
  });

  /* ====================================================================== */
  /* 루프                                                                   */
  /* ====================================================================== */
  function updateHud(force) {
    var run = state.run;
    if (!run) return;
    $("hud-time").textContent = run.timeLeft.toFixed(1);
    $("hud-time").parentNode.classList.toggle("is-low", run.timeLeft < 6);
    $("hud-lap").textContent = run.mode === "rally"
      ? "랩 " + (run.lapsDone + 1)
      : "LAP " + Math.min(run.laps, Math.floor(Math.max(0, run.prog)) + 1) + "/" + run.laps;
    $("hud-coins").textContent = run.coinCount;
    $("hud-speed").textContent = Math.round(run.v * 0.66);
    var pct = Math.round(clamp(run.charge, 0, 1) * 100);
    $("hud-charge").style.width = pct + "%";
    var cw = $("charge-wrap");
    cw.classList.toggle("is-full", run.charge >= T.chargeMin);
    $("hud-boost").textContent = run.boost > 0 ? "터보!" : (run.charge >= T.chargeMin ? "손 떼면 터보!" : "드리프트 게이지");
  }

  function handleEvents() {
    var run = state.run;
    if (!run) return;
    var ev = run.events;
    if (!ev.length) return;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.n === "coin") { Audio2.coin(); sparkle(run, "#ffd75a"); }
      else if (e.n === "boost") { Audio2.boost(); boostFx(run); }
      else if (e.n === "wall") { Audio2.wall(); wallFx(run); }
      else if (e.n === "check") { Audio2.check(); }
      else if (e.n === "drift") { /* 콤보 */ }
      else if (e.n === "newcourse") { showToast("새 코스! 랩 " + e.d); flashScreen(); }
      else if (e.n === "finish") { finishRun(); }
      else if (e.n === "timeout") { finishRun(); }
      else if (e.n === "go") { showCount("GO!"); }
    }
    ev.length = 0;
  }

  function sparkle(run, color) {
    for (var i = 0; i < 7; i++) {
      var a = Math.random() * TAU, sp = 45 + Math.random() * 85;
      sparks.push({ x: run.x, y: run.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
                    r: 1.4 + Math.random() * 1.8, life: 0.26 + Math.random() * 0.2, c: color });
    }
  }

  function boostFx(run) {
    for (var i = 0; i < 9; i++) {
      var a = run.h + Math.PI + (Math.random() - 0.5) * 1.1;
      sparks.push({ x: run.x - Math.cos(run.h) * 18, y: run.y - Math.sin(run.h) * 18,
                    vx: Math.cos(a) * (70 + Math.random() * 110),
                    vy: Math.sin(a) * (70 + Math.random() * 110),
                    r: 1.4 + Math.random() * 1.8, life: 0.28 + Math.random() * 0.22, c: "#ffc25a" });
    }
    floaters.push({ x: run.x, y: run.y - 30, txt: "터보!", c: "#fff2a8", life: 0.85 });
    flashScreen();
  }

  function wallFx(run) {
    for (var i = 0; i < 9; i++) {
      var a = Math.random() * TAU;
      sparks.push({ x: run.x, y: run.y, vx: Math.cos(a) * (40 + Math.random() * 90),
                    vy: Math.sin(a) * (40 + Math.random() * 90),
                    r: 1.6 + Math.random() * 2.2, life: 0.25 + Math.random() * 0.2, c: "#ffe08a" });
    }
    floaters.push({ x: run.x, y: run.y - 26, txt: "가드레일!", c: "#ffffff", life: 0.6 });
  }

  function flashScreen() {
    var f = $("flash");
    f.classList.add("is-on");
    setTimeout(function () { f.classList.remove("is-on"); }, 90);
  }

  function updateCamera(dt) {
    var run = state.run;
    if (!run) return;
    var lead = 0.42;
    var tx = run.x + Math.cos(run.h) * run.v * lead * 0.30;
    var ty = run.y + Math.sin(run.h) * run.v * lead * 0.30;
    var k = cam.init ? Math.min(1, dt * 7) : 1;
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
    cam.init = true;
  }

  function render() {
    var run = state.run;
    if (!run) return;
    var w = view.w, h = view.h, sc = view.scale, dpr = view.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * (w / 2 - cam.x * sc), dpr * (h * 0.60 - cam.y * sc));

    var theme = run.track.theme;
    drawTrack(run.track, theme);
    drawDecor(THEMES[theme].decor, cam.x - w / sc, cam.y - h / sc, cam.x + w / sc, cam.y + h / sc, run.track);
    drawEffects();
    drawCoins(run, state.time);
    if (run.phase === "play") drawGuide(run, state.time);
    drawCar(run, state.time);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function frame(ts) {
    requestAnimationFrame(frame);
    if (!state.last) state.last = ts;
    var dt = Math.min(0.05, (ts - state.last) / 1000);
    state.last = ts;
    state.time += dt;

    var run = state.run;
    if (run && state.screen === "play") {
      if (!state.paused && run.phase === "play") {
        state.acc += dt;
        var guard = 0;
        while (state.acc >= T.dt && guard < 6) {
          var prevPhase = run.phase;
          C.step(run, T.dt);
          state.acc -= T.dt;
          guard++;
          if (run.phase !== prevPhase) break;
        }
        if (state.acc > T.dt * 6) state.acc = 0;

        /* 이펙트 */
        if (run.drifting && run.v > 130) {
          if (Math.random() < 0.6) addSkid(run);
          if (Math.random() < 0.35) {
            var ca = Math.cos(run.h), sa = Math.sin(run.h);
            puffs.push({ x: run.x - ca * 15 + sa * 9, y: run.y - sa * 15 - ca * 9,
                         r: 4, life: 0.6, t: 0, vx: (Math.random() - 0.5) * 20, vy: (Math.random() - 0.5) * 20 });
          }
        }
        if (run.boost > 0 && Math.random() < 0.5) {
          var ba = run.h + Math.PI + (Math.random() - 0.5) * 0.8;
          sparks.push({ x: run.x, y: run.y, vx: Math.cos(ba) * 120, vy: Math.sin(ba) * 120,
                        r: 2 + Math.random() * 2, life: 0.3, c: "#ffcf6a" });
        }
        Audio2.setSpeed(run.v, run.boost > 0);
        Audio2.setSkid(run.drifting ? clamp(run.slip * 1.6, 0.15, 1) : 0);
        updateCamera(dt);
        stepEffects(dt);
        updateHud();
        updateCornerHint(run);
      } else if (state.paused) {
        Audio2.setSkid(0);
      }
      if (!state.paused) handleEvents();
      render();
    }
  }

  function updateCornerHint(run) {
    var el = $("corner");
    var show = false, txt = "";
    if (run.charge >= T.chargeMin && run.steer > 0.3) { show = true; txt = "손 떼면 터보!"; }
    if (!show && run.slip > 0.45) { show = true; txt = "드리프트!"; }
    el.textContent = txt;
    el.classList.toggle("is-on", show);
  }

  /* ====================================================================== */
  /* 테스트 훅                                                              */
  /* ====================================================================== */
  window.DRIFT_TEST = {
    screen: function () { return state.screen; },
    state: function () {
      if (!state.run) return null;
      var s = C.snapshot(state.run);
      s.mode = state.run.mode; s.trackId = state.run.track.id; s.laps = state.run.laps;
      s.coinCount = state.run.coinCount; s.track = state.run.track;
      return s;
    },
    layout: function () {
      var r = canvas.getBoundingClientRect();
      return { w: r.width, h: r.height, x: r.x, y: r.y, scale: view.scale };
    },
    save: function () { return JSON.parse(JSON.stringify(save)); },
    setSave: function (obj) {
      save = C.sanitizeSave(obj);
      persist();
      refreshHome();
      $("btn-sound").classList.toggle("is-muted", !!save.muted);
      Audio2.setMuted(save.muted);
    },
    reset: function () {
      save = C.newSave();
      persist();
      refreshHome();
      state.run = null;
      state.over = false;
      state.paused = false;
      closePanel();
      setScreen("home");
    },
    paused: function () { return !!state.paused; },
    muted: function () { return !!save.muted; },
    setHold: function (on) { setHold(!!on); },
    startStage: function (idx) { startStage(idx); },
    startRally: function (seed) {
      closePanel();
      Audio2.ensure();
      beginRun(C.newRun({"mode": "rally", "seed": seed || 3, "car": save.car, "countdown": 0}));
    },
    advance: function (sec, hold) {
      var run = state.run;
      if (!run) return null;
      var n = Math.round(sec / T.dt);
      if (hold !== undefined) C.setInput(run, !!hold);
      for (var i = 0; i < n; i++) {
        if (run.phase !== "play") break;
        C.step(run, T.dt);
      }
      return C.snapshot(run);
    },
    autoDrive: function (sec) {
      var run = state.run;
      if (!run) return null;
      var n = Math.round((sec || 90) / T.dt);
      for (var i = 0; i < n; i++) {
        if (run.phase !== "play") break;
        C.setInput(run, C.autoInput(run));
        C.step(run, T.dt);
      }
      return C.snapshot(run);
    },
    selfCheck: function () { return C.selfCheck(); },
    sim: function (cfg) {
      var run = C.newRun({"mode": cfg.mode || "stage", "trackId": cfg.trackId,
                          "seed": cfg.seed, "car": cfg.car || "cruiser",
                          "spec": cfg.spec || null, "standing": true,
                          "countdown": 0});
      var snaps = {}, log = [], hold = false, ei = 0, k;
      var marks = cfg.snapSteps || [];
      for (k = 0; k < cfg.endStep; k++) {
        while (ei < cfg.script.length && cfg.script[ei][0] <= k) {
          hold = !!cfg.script[ei][1];
          ei++;
        }
        C.setInput(run, hold);
        C.step(run, T.dt);
        for (var j = 0; j < run.events.length; j++) log.push(run.events[j].n);
        run.events.length = 0;
        if (marks.indexOf(k + 1) >= 0) snaps[k + 1] = C.snapshot(run);
      }
      return { snaps: snaps, state: C.snapshot(run), log: log };
    },
    stageStats: function (idx) {
      var r = C.newRun({"mode": "stage", "trackId": C.TRACKS[idx].id, "car": save.car});
      return C.autoRun(r, 90);
    }
  };

  /* ====================================================================== */
  window.addEventListener("resize", function () {
    resize();
    if (state.run) render();
  });
  window.addEventListener("orientationchange", function () {
    setTimeout(function () { resize(); if (state.run) render(); }, 220);
  });

  resize();
  refreshHome();
  setScreen("home");
  requestAnimationFrame(frame);

  /* 첫 화면에서 소리 준비 (사용자 제스처 후) */
  document.addEventListener("pointerdown", function once() {
    Audio2.ensure();
    Audio2.setMuted(save.muted);
    document.removeEventListener("pointerdown", once);
  });
})();
