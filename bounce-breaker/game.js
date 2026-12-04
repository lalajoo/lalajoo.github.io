/* ==========================================================================
   볼 팡팡 벽돌깨기 RPG · BOUNCE BREAKER RPG — 화면 · 소리 · 조작
   core.js 의 규칙을 그리기만 한다. (DOM/Canvas/WebAudio)
   ========================================================================== */
(function () {
  "use strict";

  var C = window.BREAK_CORE;
  var T = C.TUNING;
  var TAU = Math.PI * 2;

  var $ = function (id) { return document.getElementById(id); };
  var clamp = C.clamp;
  var COLS = C.COLS;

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
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51,
               1567.98, 1760.0, 2093.0, 2349.32];

  var Audio2 = {
    ctx: null, master: null, noise: null, muted: !!save.muted, ready: false,

    ensure: function () {
      if (this.ready) {
        if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
        return true;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try { this.ctx = new AC(); } catch (e) { return false; }
      var ctx = this.ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.7;
      this.master.connect(ctx.destination);
      var len = Math.floor(ctx.sampleRate * 1.4);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      this.ready = true;
      return true;
    },

    setMuted: function (m) {
      this.muted = !!m;
      if (this.master) this.master.gain.value = m ? 0 : 0.7;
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

    noiseBurst: function (dur, freq, vol, q, type) {
      if (!this.ready || this.muted || !this.noise) return;
      var ctx = this.ctx, t = ctx.currentTime;
      var src = ctx.createBufferSource();
      src.buffer = this.noise;
      var f = ctx.createBiquadFilter();
      f.type = type || "bandpass";
      f.frequency.value = freq || 900; f.Q.value = q || 1;
      var g = ctx.createGain();
      g.gain.setValueAtTime(vol || 0.2, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t); src.stop(t + dur + 0.02);
    },

    hit: function (combo) {
      var n = SCALE[Math.min(SCALE.length - 1, Math.max(0, combo - 1))];
      this.blip(n, 0.075, "triangle", 0.085);
    },
    pop: function (combo) {
      var n = SCALE[Math.min(SCALE.length - 1, Math.max(0, combo))];
      this.blip(n * 1.5, 0.14, "sine", 0.11, n * 2.2);
    },
    launch: function () {
      this.blip(300, 0.22, "sine", 0.13, 720);
    },
    shot: function () { this.blip(760, 0.05, "sine", 0.05, 980); },
    wall: function () { this.blip(1180, 0.032, "sine", 0.035); },
    collect: function () { this.blip(520, 0.06, "sine", 0.05, 380); },
    bomb: function () {
      this.noiseBurst(0.46, 520, 0.3, 0.7, "lowpass");
      this.blip(120, 0.4, "triangle", 0.16, 48);
    },
    laser: function () {
      this.blip(1500, 0.26, "sawtooth", 0.09, 320);
      this.noiseBurst(0.2, 2400, 0.1, 1.2);
    },
    crit: function () { this.blip(1760, 0.1, "square", 0.07, 2400); },
    plus: function () {
      var self = this;
      this.blip(880, 0.09, "sine", 0.1);
      setTimeout(function () { self.blip(1320, 0.12, "sine", 0.1); }, 70);
    },
    boss: function () {
      var self = this;
      [196, 174, 146].forEach(function (n, i) {
        setTimeout(function () { self.blip(n, 0.32, "sawtooth", 0.13); }, i * 110);
      });
      this.noiseBurst(0.5, 300, 0.2, 0.8, "lowpass");
    },
    clear: function () {
      var self = this;
      [523, 659, 784, 1047, 1319].forEach(function (n, i) {
        setTimeout(function () { self.blip(n, 0.34, "triangle", 0.13); }, i * 92);
      });
    },
    fail: function () {
      var self = this;
      [392, 330, 262].forEach(function (n, i) {
        setTimeout(function () { self.blip(n, 0.34, "triangle", 0.12); }, i * 140);
      });
    },
    turn: function () { this.blip(420, 0.1, "triangle", 0.06, 320); },
    tick: function (a) {
      this.blip(1180 + Math.abs(a) * 420, 0.035, "sine", 0.045);
    },
    ui: function () { this.blip(680, 0.055, "sine", 0.06); }
  };

  /* ====================================================================== */
  /* 그리기 준비                                                            */
  /* ====================================================================== */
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
  var view = { cw: 390, ch: 700, dpr: 1, sc: 1, ox: 0, oy: 0, H: 700 };

  var KIND_ICON = {"bomb": "bomb", "laserH": "lh", "laserV": "lv", "plus": "plus", "boss": "boss", "normal": ""};

  function fit(H) {
    var cw = view.cw, ch = view.ch;
    var sc = Math.min(cw / T.W, ch / H);
    view.sc = sc;
    view.H = H;
    view.ox = (cw - T.W * sc) / 2;
    view.oy = (ch - H * sc) / 2;
  }

  function resize() {
    var rect = canvas.getBoundingClientRect();
    var cw = Math.max(200, rect.width || window.innerWidth);
    var ch = Math.max(240, rect.height || window.innerHeight - 82);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    view.cw = cw; view.ch = ch; view.dpr = dpr;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    var sc0 = cw / T.W;
    var H = clamp(ch / sc0, 600, 1000);
    if (state.run) H = state.run.H;
    fit(H);
  }

  function worldH() {
    var sc0 = view.cw / T.W;
    return clamp(view.ch / sc0, 600, 1000);
  }

  function toWorld(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - view.ox) / view.sc,
      y: (clientY - rect.top - view.oy) / view.sc
    };
  }

  function shade(hex, amt) {
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    r = clamp(Math.round(r + amt), 0, 255);
    g = clamp(Math.round(g + amt), 0, 255);
    b = clamp(Math.round(b + amt), 0, 255);
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  function hash2(ix, iy) {
    var h = (ix * 374761393 + iy * 668265263) & 0x7fffffff;
    h = (h ^ (h >> 13)) * 1274126177 & 0x7fffffff;
    return ((h ^ (h >> 16)) & 0xffff) / 65535;
  }

  /* ====================================================================== */
  /* 효과 모음                                                              */
  /* ====================================================================== */
  var frags = [], rings = [], beams = [], floats = [], glows = [];
  var shake = 0;

  function addBreakFx(d) {
    var n = d.kind === "boss" ? 26 : 8;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU;
      var sp = 60 + Math.random() * 190;
      frags.push({
        x: d.x + (Math.random() - 0.5) * d.w, y: d.y + (Math.random() - 0.5) * d.h,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        s: 2.5 + Math.random() * 4.5, rot: Math.random() * TAU,
        vr: (Math.random() - 0.5) * 14, life: 0.5 + Math.random() * 0.4,
        max: 0.9, c: d.color
      });
    }
    glows.push({ x: d.x, y: d.y, r: 10, max: d.kind === "boss" ? 150 : 54, life: 0.36, maxLife: 0.36, c: d.color });
  }

  function stepFx(dt) {
    var i;
    for (i = frags.length - 1; i >= 0; i--) {
      var f = frags[i];
      f.x += f.vx * dt; f.y += f.vy * dt;
      f.vy += 640 * dt; f.vx *= (1 - 1.1 * dt);
      f.rot += f.vr * dt; f.life -= dt;
      if (f.life <= 0) frags.splice(i, 1);
    }
    for (i = glows.length - 1; i >= 0; i--) {
      var g = glows[i];
      g.life -= dt;
      g.r = g.max * (1 - Math.max(0, g.life) / g.maxLife) + 8;
      if (g.life <= 0) glows.splice(i, 1);
    }
    for (i = rings.length - 1; i >= 0; i--) {
      var r = rings[i];
      r.life -= dt;
      r.r += (r.max - r.r) * Math.min(1, dt * 9);
      if (r.life <= 0) rings.splice(i, 1);
    }
    for (i = beams.length - 1; i >= 0; i--) {
      var b = beams[i];
      b.life -= dt;
      if (b.life <= 0) beams.splice(i, 1);
    }
    for (i = floats.length - 1; i >= 0; i--) {
      var t = floats[i];
      t.y -= 42 * dt; t.life -= dt;
      if (t.life <= 0) floats.splice(i, 1);
    }
    if (shake > 0) shake = Math.max(0, shake - dt * 3.6);
  }

  /* ====================================================================== */
  /* 배경                                                                   */
  /* ====================================================================== */
  function drawBg(theme, time) {
    var th = C.THEMES[theme] || C.THEMES.candy;
    var H = view.H;
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, th.sky[0]);
    g.addColorStop(1, th.sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, T.W, H);

    /* 부드러운 언덕 두 겹 */
    ctx.fillStyle = th.hill;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, H * 0.78);
    ctx.quadraticCurveTo(T.W * 0.24, H * 0.70, T.W * 0.52, H * 0.79);
    ctx.quadraticCurveTo(T.W * 0.82, H * 0.88, T.W, H * 0.76);
    ctx.lineTo(T.W, H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = th.hill2;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, H * 0.88);
    ctx.quadraticCurveTo(T.W * 0.3, H * 0.80, T.W * 0.58, H * 0.88);
    ctx.quadraticCurveTo(T.W * 0.85, H * 0.94, T.W, H * 0.86);
    ctx.lineTo(T.W, H);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    /* 벽 격자 (아주 흐린 힌트) */
    ctx.globalAlpha = 0.055;
    ctx.fillStyle = th.accent;
    for (var gr = 0; gr < 26; gr++) {
      for (var gc = 0; gc < COLS; gc++) {
        ctx.beginPath();
        ctx.roundRect(8.5 + gc * 47 + 1.5, 92 + gr * 29 + 1.5, 44, 26, 8);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    /* 떠다니는 사탕 방울 */
    var cell = 74;
    var cols = Math.ceil(T.W / cell) + 1;
    var rows = Math.ceil(H / cell) + 1;
    for (var i = 0; i < cols; i++) {
      for (var j = 0; j < rows; j++) {
        var h = hash2(i, j);
        if (h < 0.55) continue;
        var px = i * cell + h * cell * 0.8;
        var py = j * cell + ((h * 977) % 1) * cell * 0.8;
        py += Math.sin(time * 0.5 + h * 6.28) * 5;
        var rr = 2 + h * 4;
        ctx.globalAlpha = 0.20 + h * 0.18;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(px, py, rr, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    /* 위험선 */
    var dy = C.dangerY(state.run || {H: H});
    var lowest = 0;
    if (state.run) {
      for (var k = 0; k < state.run.blocks.length; k++) {
        var b = state.run.blocks[k];
        if (b.y + b.h > lowest) lowest = b.y + b.h;
      }
    }
    var near = lowest > dy - 130;
    if (near) {
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(time * 5);
      ctx.strokeStyle = "#e8556e";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 9]);
      ctx.beginPath();
      ctx.moveTo(4, dy);
      ctx.lineTo(T.W - 4, dy);
      ctx.stroke();
      ctx.restore();
    }

    /* 바닥 */
    var floor = C.floorY(state.run || {H: H});
    var fg = ctx.createLinearGradient(0, floor - 26, 0, H);
    fg.addColorStop(0, "rgba(255,255,255,0.55)");
    fg.addColorStop(1, "rgba(255,255,255,0.92)");
    ctx.fillStyle = fg;
    ctx.fillRect(0, floor - 26, T.W, H - floor + 26);
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, floor - 26);
    ctx.lineTo(T.W, floor - 26);
    ctx.stroke();

    /* 좌우 벽 레일 */
    var rail = ctx.createLinearGradient(0, 0, 14, 0);
    rail.addColorStop(0, "rgba(255,255,255,0.75)");
    rail.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = rail;
    ctx.fillRect(0, 0, 14, H);
    var rail2 = ctx.createLinearGradient(T.W, 0, T.W - 14, 0);
    rail2.addColorStop(0, "rgba(255,255,255,0.75)");
    rail2.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = rail2;
    ctx.fillRect(T.W - 14, 0, 14, H);
  }

  /* ====================================================================== */
  /* 블록                                                                   */
  /* ====================================================================== */
  function blockColor(b) {
    if (b.boss) return "#ff85a9";
    var c = C.HP_COLORS[b.maxHp] || C.HP_COLORS[1];
    if (b.kind === "bomb") return "#ffb36b";
    if (b.kind === "laserH" || b.kind === "laserV") return "#9ee3ff";
    if (b.kind === "plus") return "#b6f3c8";
    return c;
  }

  function drawBlock(b, time) {
    var col = blockColor(b);
    var x = b.x, y = b.y, w = b.w, h = b.h, r = b.boss ? 16 : 9;
    var ratio = b.maxHp > 0 ? Math.max(0, b.hp / b.maxHp) : 0;

    ctx.save();
    /* 그림자 */
    ctx.fillStyle = "rgba(94,42,80,0.16)";
    ctx.beginPath();
    ctx.roundRect(x + 1.5, y + 3.5, w, h, r);
    ctx.fill();

    var g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, shade(col, 34));
    g.addColorStop(0.52, col);
    g.addColorStop(1, shade(col, -26));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();

    /* 테두리 */
    ctx.strokeStyle = shade(col, -52);
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.globalAlpha = 1;

    /* 유리 광택 */
    ctx.fillStyle = "rgba(255,255,255,0.44)";
    ctx.beginPath();
    ctx.roundRect(x + 4, y + 3.4, w - 8, Math.max(6, h * 0.30), 5);
    ctx.fill();

    /* 데미지 얼룩 */
    if (ratio < 0.99) {
      ctx.fillStyle = "rgba(66,26,56,0.13)";
      ctx.beginPath();
      ctx.roundRect(x + 3, y + h - 4 - (h - 8) * ratio, w - 6, (h - 8) * ratio, 4);
      ctx.fill();
    }

    /* 아이콘 */
    var icon = KIND_ICON[b.kind];
    if (b.kind === "plus") {
      /* +1 공 블록: 큰 + 와 작은 공 */
      ctx.save();
      ctx.strokeStyle = "#2c5c40";
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x + w / 2 - 11, y + h / 2);
      ctx.lineTo(x + w / 2 + 3, y + h / 2);
      ctx.moveTo(x + w / 2 - 4, y + h / 2 - 7);
      ctx.lineTo(x + w / 2 - 4, y + h / 2 + 7);
      ctx.stroke();
      var bx = x + w / 2 + 12, by = y + h / 2;
      var bg2 = ctx.createRadialGradient(bx - 1.5, by - 2, 0.6, bx, by, 5.4);
      bg2.addColorStop(0, "#ffffff");
      bg2.addColorStop(1, "#ffd166");
      ctx.fillStyle = bg2;
      ctx.beginPath();
      ctx.arc(bx, by, 5.2, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = "rgba(44,92,64,0.45)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    } else {
      if (icon && icon !== "boss") drawKindIcon(icon, x, y, w, h, time);

      /* 숫자 */
      var label = String(Math.max(0, Math.ceil(b.hp)));
      var fs = b.boss ? 26 : (label.length > 1 ? 13 : 16);
      ctx.font = "900 " + fs + "px 'Apple SD Gothic Neo', Pretendard, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      var tx = b.boss ? x + w * 0.62 : x + w / 2 + (icon ? 4 : 0);
      ctx.fillText(label, tx, y + h / 2 + 1.6);
      ctx.fillStyle = "#37243c";
      ctx.fillText(label, tx, y + h / 2);
    }

    /* 보스 체력 바 */
    if (b.boss) {
      var bw = w - 18;
      ctx.fillStyle = "rgba(60,24,44,0.28)";
      ctx.beginPath();
      ctx.roundRect(x + 9, y + h - 10, bw, 5, 2.5);
      ctx.fill();
      ctx.fillStyle = "#ff3f77";
      ctx.beginPath();
      ctx.roundRect(x + 9, y + h - 10, Math.max(2, bw * ratio), 5, 2.5);
      ctx.fill();
      drawCrown(x + w * 0.20, y + h * 0.5, 1.0 + Math.sin(time * 4) * 0.02);
    }

    /* 맞은 순간 번쩍 */
    if (b.flash > 0) {
      ctx.globalAlpha = Math.min(0.6, b.flash * 3.4);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawKindIcon(icon, x, y, w, h, time) {
    var cx = x + 11, cy = y + h / 2;
    ctx.save();
    ctx.strokeStyle = "rgba(53,34,58,0.72)";
    ctx.fillStyle = "rgba(53,34,58,0.72)";
    ctx.lineWidth = 1.8;
    ctx.lineCap = "round";
    if (icon === "lh") {
      ctx.beginPath();
      ctx.moveTo(cx - 4, cy - 4); ctx.lineTo(cx - 7, cy); ctx.lineTo(cx - 4, cy + 4);
      ctx.moveTo(cx + 4, cy - 4); ctx.lineTo(cx + 7, cy); ctx.lineTo(cx + 4, cy + 4);
      ctx.stroke();
    } else if (icon === "lv") {
      ctx.beginPath();
      ctx.moveTo(cx - 4, cy - 4); ctx.lineTo(cx, cy - 7); ctx.lineTo(cx + 4, cy - 4);
      ctx.moveTo(cx - 4, cy + 4); ctx.lineTo(cx, cy + 7); ctx.lineTo(cx + 4, cy + 4);
      ctx.stroke();
    } else if (icon === "bomb") {
      ctx.beginPath();
      ctx.arc(cx, cy + 1, 4.4, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx + 2.6, cy - 2.8);
      ctx.quadraticCurveTo(cx + 6, cy - 7, cx + 3, cy - 8.4);
      ctx.stroke();
    } else if (icon === "plus") {
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - 4.6, cy); ctx.lineTo(cx + 4.6, cy);
      ctx.moveTo(cx, cy - 4.6); ctx.lineTo(cx, cy + 4.6);
      ctx.stroke();
      ctx.globalAlpha = 0.5 + 0.4 * Math.sin(time * 6);
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCrown(cx, cy, s) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.moveTo(-16, 8);
    ctx.lineTo(-16, -8);
    ctx.lineTo(-7, 0);
    ctx.lineTo(0, -12);
    ctx.lineTo(7, 0);
    ctx.lineTo(16, -8);
    ctx.lineTo(16, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ff8fb5";
    ctx.beginPath();
    ctx.arc(0, 2.5, 2.6, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  /* ====================================================================== */
  /* 공 · 발사대 · 조준선                                                   */
  /* ====================================================================== */
  function drawBall(b) {
    var r = T.r;
    ctx.save();
    /* 잔상 */
    var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1;
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = b.kind === "fire" ? "#ff9a3c" : (b.kind === "pierce" ? "#7fd8ff" : "#ffe9a8");
    ctx.lineWidth = r * 1.3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(b.x - b.vx / sp * r * 2.4, b.y - b.vy / sp * r * 2.4);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (b.kind === "fire") {
      ctx.shadowColor = "rgba(255,150,60,0.85)";
      ctx.shadowBlur = 16;
    } else if (b.kind === "pierce") {
      ctx.shadowColor = "rgba(90,210,255,0.8)";
      ctx.shadowBlur = 12;
    }
    var g = ctx.createRadialGradient(b.x - r * 0.35, b.y - r * 0.4, r * 0.15, b.x, b.y, r * 1.05);
    if (b.kind === "fire") {
      g.addColorStop(0, "#fffbe0");
      g.addColorStop(0.5, "#ffbc4a");
      g.addColorStop(1, "#ff6a3d");
    } else if (b.kind === "pierce") {
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.55, "#b6ecff");
      g.addColorStop(1, "#3fb6ee");
    } else {
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.62, "#fff8e2");
      g.addColorStop(1, "#ffd166");
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x, b.y, r, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.beginPath();
    ctx.arc(b.x - r * 0.32, b.y - r * 0.38, r * 0.28, 0, TAU);
    ctx.fill();
    if (b.kind === "pierce") {
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r * 0.62, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawLauncher(run, time) {
    var lx = T.launchX, ly = C.launchY(run) + 6;
    var a = run.aim;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.scale(1.16, 1.16);

    /* 그림자 */
    ctx.fillStyle = "rgba(120,60,96,0.18)";
    ctx.beginPath();
    ctx.ellipse(0, 22, 46, 9, 0, 0, TAU);
    ctx.fill();

    /* 포신 (조준 방향으로 길게) */
    ctx.save();
    ctx.rotate(a);
    var bg = ctx.createLinearGradient(-13, 0, 13, 0);
    bg.addColorStop(0, "#ffc4dc");
    bg.addColorStop(0.45, "#ff9dbe");
    bg.addColorStop(1, "#d9425f");
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(-13, -40, 26, 48, 12);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.beginPath();
    ctx.roundRect(-8, -35, 7, 32, 4);
    ctx.fill();
    /* 총구 테두리 */
    ctx.fillStyle = "#ffd0e0";
    ctx.beginPath();
    ctx.roundRect(-15, -46, 30, 13, 6.5);
    ctx.fill();
    ctx.fillStyle = "#e0556f";
    ctx.beginPath();
    ctx.roundRect(-11, -44.5, 22, 6, 3);
    ctx.fill();
    /* 장전된 공 */
    if (run.phase === "aim") {
      ctx.fillStyle = "#fffdf2";
      ctx.beginPath();
      ctx.arc(0, -33, 7, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.beginPath();
      ctx.arc(-2.2, -35.4, 2.2, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    /* 몸통 */
    var g = ctx.createLinearGradient(0, -6, 0, 22);
    g.addColorStop(0, "#fff6fb");
    g.addColorStop(1, "#ffd7e8");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(-24, -8, 48, 28, 12);
    ctx.fill();
    ctx.strokeStyle = "rgba(224,85,111,0.5)";
    ctx.lineWidth = 2;
    ctx.stroke();

    /* 눈 (경쾌한 표정) */
    ctx.fillStyle = "#5a2c48";
    ctx.beginPath();
    ctx.arc(-9, 5, 2.4, 0, TAU);
    ctx.arc(9, 5, 2.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#5a2c48";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 8.5, 5, 0.25, Math.PI - 0.25);
    ctx.stroke();

    /* 조준 중이면 살짝 들썩 */
    if (run.phase === "aim") {
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(time * 6);
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(0, -14 - Math.sin(time * 6) * 1.5, 3.4, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawAimPath(run, time) {
    if (run.phase !== "aim" || run.turnsLeft <= 0) return;
    var pts = C.traceAim(run, 1600, 1);
    if (pts.length < 2) return;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    /* 밝은 안내선 */
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 4.5;
    ctx.setLineDash([9, 13]);
    ctx.lineDashOffset = -time * 46;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
    ctx.strokeStyle = "rgba(233,79,139,0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);

    /* 안내선 끝 화살표 */
    var last = pts[pts.length - 1], prev = pts[pts.length - 2];
    var ang = Math.atan2(last[1] - prev[1], last[0] - prev[0]);
    ctx.save();
    ctx.translate(last[0], last[1]);
    ctx.rotate(ang);
    ctx.fillStyle = "rgba(233,79,139,0.85)";
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, 7);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-6, -7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    /* 반사 지점 표시 */
    for (var j = 1; j < pts.length - 1; j++) {
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath();
      ctx.arc(pts[j][0], pts[j][1], 4, 0, TAU);
      ctx.fill();
    }
    /* 끝점 고스트 볼 */
    var end = pts[pts.length - 1];
    ctx.fillStyle = "rgba(255,255,255,0.42)";
    ctx.beginPath();
    ctx.arc(end[0], end[1], T.r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  /* ====================================================================== */
  /* 효과 그리기                                                            */
  /* ====================================================================== */
  function drawFx() {
    var i;
    for (i = glows.length - 1; i >= 0; i--) {
      var g = glows[i];
      var a = Math.max(0, g.life / g.maxLife);
      var grd = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, Math.max(4, g.r));
      grd.addColorStop(0, "rgba(255,255,255," + (0.55 * a) + ")");
      grd.addColorStop(0.55, "rgba(255,220,150," + (0.35 * a) + ")");
      grd.addColorStop(1, "rgba(255,200,120,0)");
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(g.x, g.y, Math.max(4, g.r), 0, TAU);
      ctx.fill();
    }
    for (i = 0; i < beams.length; i++) {
      var b = beams[i];
      var al = Math.max(0, b.life / b.maxLife);
      ctx.save();
      ctx.globalAlpha = al * 0.85;
      var bw = b.h ? T.W : b.w;
      var bh = b.h ? b.hgt : view.H;
      var bx = b.h ? 0 : b.x - b.w / 2;
      var by = b.h ? b.y - b.hgt / 2 : 0;
      var lg = b.h
        ? ctx.createLinearGradient(0, by, 0, by + bh)
        : ctx.createLinearGradient(bx, 0, bx + bw, 0);
      lg.addColorStop(0, "rgba(255,255,255,0)");
      lg.addColorStop(0.5, "rgba(255,255,255,0.95)");
      lg.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = lg;
      ctx.fillRect(bx, by, bw, bh);
      ctx.globalAlpha = al * 0.5;
      ctx.fillStyle = b.h ? "#8fe9ff" : "#b6f0ff";
      ctx.fillRect(bx, by - (b.h ? 3 : 0), bw, bh + (b.h ? 6 : 0));
      ctx.restore();
    }
    for (i = 0; i < rings.length; i++) {
      var r = rings[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, r.life / r.maxLife) * 0.8;
      ctx.strokeStyle = r.c;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    for (i = 0; i < frags.length; i++) {
      var f = frags[i];
      ctx.save();
      ctx.globalAlpha = Math.min(1, f.life * 2.2);
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.fillStyle = f.c;
      ctx.beginPath();
      ctx.roundRect(-f.s / 2, -f.s / 2, f.s, f.s * 0.86, 1.6);
      ctx.fill();
      ctx.restore();
    }
    for (i = 0; i < floats.length; i++) {
      var t = floats[i];
      ctx.save();
      ctx.globalAlpha = Math.min(1, t.life * 2);
      ctx.font = "900 " + (t.size || 16) + "px 'Apple SD Gothic Neo', Pretendard, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(74,31,69,0.55)";
      ctx.strokeText(t.txt, t.x, t.y);
      ctx.fillStyle = t.c;
      ctx.fillText(t.txt, t.x, t.y);
      ctx.restore();
    }
  }

  /* ====================================================================== */
  /* 게임 상태                                                              */
  /* ====================================================================== */
  var state = {
    screen: "home",
    run: null,
    paused: false,
    over: false,
    last: 0,
    acc: 0,
    time: 0,
    speed: 1,
    dragging: false,
    dragMoved: 0,
    dragStart: null,
    hintShown: false,
    comboShown: 0
  };

  function setScreen(name) {
    state.screen = name;
    $("screen-home").classList.toggle("is-on", name === "home");
    $("screen-play").classList.toggle("is-on", name === "play");
  }

  /* ====================================================================== */
  /* 홈 화면                                                                */
  /* ====================================================================== */
  var UP_DEFS = [
    { "key": "balls", "ico": "<span class=\"up-ball\"></span>", "name": "시작 공", "max": 10 },
    { "key": "atk", "ico": "💥", "name": "공격력", "max": 5 },
    { "key": "crit", "ico": "✨", "name": "크리티컬", "max": 5 }
  ];

  function refreshHome() {
    $("chip-gold").innerHTML = '<i class="coin"></i><b>' + save.gold + "</b>";
    $("chip-gems").innerHTML = '<i class="gem"></i><b>' + save.gems + "</b>";
    var best = 0, bestName = "-";
    for (var i = 0; i < C.STAGES.length; i++) {
      var b = save.best[C.STAGES[i].id] || 0;
      if (b > best) { best = b; bestName = C.STAGES[i].name; }
    }
    if (save.endlessBest > 0) {
      var eb = save.endlessBest * 2000;
      if (eb > best) { best = eb; bestName = "무한 " + save.endlessBest + "탄"; }
    }
    $("chip-best").innerHTML = '<i class="star"></i>최고 <b>' + (best ? best.toLocaleString() : "-") + "</b>";

    var strip = $("up-strip");
    var html = "";
    for (var k = 0; k < UP_DEFS.length; k++) {
      var d = UP_DEFS[k];
      var lv = save.up[d.key] || 0;
      var cost = C.upgradeCost(save, d.key);
      var cur = C.upgradeCurrency(d.key);
      var maxed = cost < 0;
      var poor = !maxed && save[cur] < cost;
      html += '<button class="up-card' + (maxed ? " is-max" : (poor ? " is-poor" : "")) +
        '" data-up="' + d.key + '">' +
        '<span class="up-ico">' + d.ico + "</span>" +
        '<span class="up-name">' + d.name + "</span>" +
        '<span class="up-lv">Lv.' + lv + " / " + d.max + "</span>" +
        (maxed ? '<span class="up-cost">MAX</span>'
               : '<span class="up-cost"><i class="' + (cur === "gems" ? "gem" : "coin") + '"></i>' + cost + "</span>") +
        "</button>";
    }
    strip.innerHTML = html;

    var next = 0;
    for (var j = 0; j < C.STAGES.length; j++) {
      if (C.stageUnlocked(save, j) && !save.clears[C.STAGES[j].id]) { next = j; break; }
      if (C.stageUnlocked(save, j)) next = j;
    }
    $("btn-stage-sub").textContent = C.STAGES[next].name;
  }

  $("up-strip").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-up]");
    if (!btn) return;
    var key = btn.getAttribute("data-up");
    Audio2.ensure();
    var cost = C.upgradeCost(save, key);
    var cur = C.upgradeCurrency(key);
    if (cost < 0) { showToast("이미 최고 단계예요!"); Audio2.ui(); return; }
    if (save[cur] < cost) {
      showToast((cur === "gems" ? "보석 " : "골드 ") + (cost - save[cur]) + " 더 모으면 강화!");
      Audio2.blip(220, 0.18, "triangle", 0.1, 170);
      return;
    }
    if (C.buyUpgrade(save, key)) {
      persist();
      Audio2.plus();
      refreshHome();
      var nm = key === "balls" ? "시작 공" : key === "atk" ? "공격력" : "크리티컬";
      showToast(nm + " 강화! Lv." + save.up[key]);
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
    toastTimer = setTimeout(function () { el.classList.remove("is-on"); }, 1800);
  }

  var bannerTimer = null;
  function showBanner(msg, ms) {
    var el = $("banner");
    el.textContent = msg;
    el.classList.add("is-on");
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { el.classList.remove("is-on"); }, ms || 1300);
  }

  function openStages() {
    Audio2.ensure(); Audio2.ui();
    var html = '<div class="stage-list">';
    for (var i = 0; i < C.STAGES.length; i++) {
      var st = C.STAGES[i];
      var unlocked = C.stageUnlocked(save, i);
      var done = !!save.clears[st.id];
      var best = save.best[st.id] || 0;
      var cls = !unlocked ? " is-locked" : (done ? "" : " is-next");
      html += '<button class="stage-item' + cls + '" data-stage="' + i + '"' +
        (unlocked ? "" : " disabled") + ">" +
        '<span class="stage-no">' + (unlocked ? (i + 1) : "🔒") + "</span>" +
        '<span class="stage-info"><span class="stage-name">' + st.name + "</span>" +
        '<span class="stage-meta">' + st.turns + "턴 · " + st.hint + "</span></span>" +
        '<span class="stage-best">' + (best ? best.toLocaleString() + "점" : "") + "</span></button>";
    }
    html += "</div>";
    openPanel("<h2>스테이지</h2><p class=\"sub\">블록을 모두 깨면 다음 벽이 열려요</p>" + html +
      '<div class="panel-actions"><button class="btn btn-ghost span2" data-act="close">닫기</button></div>');
  }

  function openHelp() {
    Audio2.ensure(); Audio2.ui();
    openPanel(
      "<h2>이렇게 해요</h2><p class=\"sub\">끌고, 놓으면 끝 — 5초면 익혀요</p>" +
      '<ul class="help-list">' +
      '<li><span class="help-ico">👆</span><span><b>화면을 끌어 조준</b>하고 손을 떼면, 가진 공이 <b>일렬로 팡팡!</b></span></li>' +
      '<li><span class="help-ico">🧱</span><span>공이 벽에 튕기며 <b>숫자 블록</b>을 깎아요. 숫자가 0이 되면 펑!</span></li>' +
      '<li><span class="help-ico">⬇️</span><span>공이 모두 돌아오면 남은 블록이 <b>한 칸 내려와요.</b> 턴이 끝나기 전에 깨야 해요.</span></li>' +
      '<li><span class="help-ico">🔥</span><span><b>불꽃 공</b>은 피해 2배에 갈라지고, <b>관통 공</b>은 블록을 뚫고 지나가요.</span></li>' +
      '<li><span class="help-ico">💥</span><span>폭탄·레이저 블록은 <b>연쇄 폭발!</b> <b>+</b> 블록을 맞히면 공이 늘어나요.</span></li>' +
      '<li><span class="help-ico">⚡</span><span>공이 안 돌아오면 <b>회수</b>, 급하면 <b>2배속</b>을 눌러요.</span></li>' +
      "</ul>" +
      '<div class="panel-actions"><button class="btn btn-primary span2" data-act="close">알겠어요</button></div>'
    );
  }

  function openPause() {
    if (!state.run || state.run.phase === "cleared" || state.run.phase === "failed") return;
    state.paused = true;
    openPanel(
      "<h2>잠시 멈춤</h2><p class=\"sub\">" + state.run.stageName + "</p>" +
      '<div class="rows">' +
      '<div class="row"><span>남은 턴</span><b>' + state.run.turnsLeft + " / " + state.run.turnsMax + "</b></div>" +
      '<div class="row"><span>남은 블록</span><b>' + C.aliveCount(state.run) + "개</b></div>" +
      '<div class="row"><span>점수</span><b>' + Math.round(state.run.score).toLocaleString() + "</b></div>" +
      "</div>" +
      '<div class="panel-actions">' +
      '<button class="btn btn-primary" data-act="resume">이어하기</button>' +
      '<button class="btn btn-ghost" data-act="restart">다시</button>' +
      '<button class="btn btn-ghost span2" data-act="home">홈으로</button></div>'
    );
  }

  function openResult() {
    var run = state.run;
    var clear = run.cleared;
    var pay = run.mode === "endless" ? C.settleEndless(save, run) : C.settleStage(save, run);
    persist();
    if (clear) Audio2.clear(); else Audio2.fail();
    refreshHome();

    var title, sub, medal;
    if (run.mode === "endless") {
      title = clear ? "다음 탄으로!" : "무한 챌린지 종료";
      sub = "도달 " + (clear ? run.level : Math.max(0, run.level - 1)) + "탄 · 최고 " + pay.best + "탄";
      medal = clear ? "🎉" : "🏁";
    } else {
      title = clear ? "클리어!" : (run.failReason === "turns" ? "턴이 다 됐어요" : "블록이 내려왔어요");
      sub = clear ? run.stageName + " 정복!" : "다시 도전해 봐요";
      medal = clear ? "🏆" : "💪";
    }

    var nextIdx = C.stageIndex(run.stageId);
    var hasNext = clear && run.mode === "stage" && nextIdx >= 0 && nextIdx + 1 < C.STAGES.length;

    var html = '<p class="medal">' + medal + "</p><h2>" + title + "</h2><p class=\"sub\">" + sub + "</p>" +
      '<div class="big">' + Math.round(pay.score).toLocaleString() + "<small>점</small></div>" +
      '<div class="rows">' +
      '<div class="row"><span>이번 골드</span><b>+' + pay.gold + "</b></div>" +
      '<div class="row"><span>이번 보석</span><b>+' + pay.gems + "</b></div>" +
      '<div class="row"><span>최고 콤보</span><b>' + run.bestCombo + "연타</b></div>" +
      '<div class="row"><span>부순 블록</span><b>' + run.blocksDestroyed + "개</b></div>" +
      '<div class="row"><span>보유 골드</span><b>' + save.gold.toLocaleString() + "</b></div>" +
      "</div><div class=\"panel-actions\">" +
      (hasNext ? '<button class="btn btn-primary" data-act="next">다음 스테이지</button>' : "") +
      '<button class="btn ' + (hasNext ? "btn-ghost" : "btn-primary") + '" data-act="retry">다시 도전</button>' +
      '<button class="btn btn-ghost span2" data-act="home">홈으로</button></div>';
    openPanel(html);
  }

  /* ====================================================================== */
  /* 시작 · 종료                                                            */
  /* ====================================================================== */
  function startStage(idx) {
    closePanel();
    Audio2.ensure();
    resize();
    var H = worldH();
    var run = C.newRun({ "mode": "stage", "stageId": C.STAGES[idx].id, "save": save, "H": H });
    beginRun(run);
  }

  function startEndless(level) {
    closePanel();
    Audio2.ensure();
    resize();
    var H = worldH();
    var seed = (Date.now() % 900000) | 0;
    var run = C.newRun({ "mode": "endless", "level": level || 1, "seed": seed, "save": save, "H": H });
    beginRun(run);
  }

  function beginRun(run) {
    state.run = run;
    state.paused = false;
    state.over = false;
    state.acc = 0;
    state.comboShown = 0;
    frags.length = 0; rings.length = 0; beams.length = 0; floats.length = 0; glows.length = 0;
    shake = 0;
    fit(run.H);
    setScreen("play");
    updateHud(true);
    $("aimhint").classList.add("is-on");
    $("aimhint-text").textContent = run.mode === "endless"
      ? "끌어서 조준 · 손 떼면 팡팡!"
      : "끌어서 조준 · 손 떼면 팡팡!";
    setTimeout(function () { $("aimhint").classList.remove("is-on"); }, 3800);
  }

  function endRunNow() {
    if (state.over) return;
    state.over = true;
    setTimeout(function () { if (state.over) openResult(); }, 760);
  }

  /* ====================================================================== */
  /* 조작                                                                   */
  /* ====================================================================== */
  function canAim() {
    return state.screen === "play" && state.run && state.run.phase === "aim" &&
      !state.paused && !state.over;
  }

  function pointerDown(e) {
    if (state.screen !== "play") return;
    if (e.target && e.target.closest && e.target.closest(".icon-btn, .act")) return;
    Audio2.ensure();
    if (!canAim()) return;
    state.dragging = true;
    state.dragMoved = 0;
    state.dragStart = { x: e.clientX, y: e.clientY };
    var p = toWorld(e.clientX, e.clientY);
    C.aimAtPoint(state.run, p.x, p.y);
    Audio2.tick(state.run.aim);
    $("aimhint").classList.remove("is-on");
  }

  function pointerMove(e) {
    if (!state.dragging || !canAim()) return;
    var dx = e.clientX - state.dragStart.x, dy = e.clientY - state.dragStart.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d > state.dragMoved) state.dragMoved = d;
    var p = toWorld(e.clientX, e.clientY);
    C.aimAtPoint(state.run, p.x, p.y);
  }

  function pointerUp(e) {
    if (!state.dragging) return;
    state.dragging = false;
    if (!canAim()) return;
    if (e && e.clientX !== undefined) {
      var p = toWorld(e.clientX, e.clientY);
      C.aimAtPoint(state.run, p.x, p.y);
    }
    doFire();
  }

  function doFire() {
    var run = state.run;
    if (!run || run.phase !== "aim" || state.paused || state.over) return;
    if (C.fire(run)) {
      Audio2.launch();
      state.comboShown = 0;
      $("aimhint").classList.remove("is-on");
    }
  }

  canvas.addEventListener("pointerdown", pointerDown, { passive: true });
  canvas.addEventListener("pointermove", pointerMove, { passive: true });
  window.addEventListener("pointerup", pointerUp, { passive: true });
  window.addEventListener("pointercancel", function () { state.dragging = false; }, { passive: true });

  document.addEventListener("keydown", function (e) {
    if (state.screen !== "play" || !state.run) return;
    if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
      e.preventDefault();
      if (canAim()) {
        C.setAim(state.run, state.run.aim + (e.code === "ArrowLeft" ? -0.045 : 0.045));
        Audio2.tick(state.run.aim);
      }
    } else if (e.code === "Space" || e.code === "Enter") {
      e.preventDefault();
      if (!e.repeat) doFire();
    } else if (e.code === "Escape" || e.code === "KeyP") {
      if (state.paused) resumeRun(); else if (state.screen === "play") openPause();
    }
  });

  canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  /* ====================================================================== */
  /* 버튼                                                                   */
  /* ====================================================================== */
  $("btn-stage").addEventListener("click", openStages);
  $("btn-endless").addEventListener("click", function () {
    Audio2.ensure(); Audio2.ui();
    startEndless(save.endlessLevel > 0 ? save.endlessLevel : 1);
  });
  $("btn-help").addEventListener("click", openHelp);
  $("btn-pause").addEventListener("click", function () {
    if (state.screen === "play") openPause();
  });
  $("btn-recall").addEventListener("click", function () {
    if (!state.run) return;
    Audio2.ensure();
    C.recall(state.run);
  });
  $("btn-speed").addEventListener("click", function () {
    state.speed = state.speed >= 2 ? 1 : 2;
    this.classList.toggle("is-on", state.speed >= 2);
    this.textContent = state.speed >= 2 ? "2배속 ON" : "2배속";
    Audio2.ui();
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
        var wasEndless = state.run && state.run.mode === "endless";
        var lvl = state.run ? state.run.level : 1;
        closePanel();
        state.paused = false;
        if (wasEndless) startEndless(lvl);
        else startStage(C.stageIndex(state.run.stageId));
      } else if (a === "home") {
        closePanel();
        state.paused = false;
        state.over = false;
        state.run = null;
        setScreen("home");
        refreshHome();
      } else if (a === "retry") {
        var endless = state.run && state.run.mode === "endless";
        var lv = state.run ? state.run.level : 1;
        closePanel();
        if (endless) startEndless(lv);
        else startStage(C.stageIndex(state.run.stageId));
      } else if (a === "next") {
        var idx = C.stageIndex(state.run.stageId);
        closePanel();
        if (idx >= 0 && idx + 1 < C.STAGES.length) startStage(idx + 1);
        else { setScreen("home"); refreshHome(); }
      }
      return;
    }
    var st = e.target.closest("[data-stage]");
    if (st && !st.disabled) {
      Audio2.ensure(); Audio2.ui();
      startStage(parseInt(st.getAttribute("data-stage"), 10));
    }
  });

  function resumeRun() {
    closePanel();
    state.paused = false;
  }

  /* ====================================================================== */
  /* HUD · 이벤트                                                           */
  /* ====================================================================== */
  function updateHud(force) {
    var run = state.run;
    if (!run) return;
    $("hud-stage").textContent = run.stageName;
    $("hud-turns").textContent = "턴 " + run.turnsLeft;
    $("hud-turns").classList.toggle("is-low", run.turnsLeft <= 3);
    $("hud-score").textContent = Math.round(run.score).toLocaleString();
    $("hud-gold").textContent = run.gold;
    $("hud-balls").textContent = run.ballCount;
    $("btn-recall").classList.toggle("is-off", run.phase !== "fly");
  }

  function handleEvents() {
    var run = state.run;
    if (!run) return;
    var ev = run.events;
    if (!ev.length) return;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.n === "hit") {
        Audio2.hit(e.d.c);
      } else if (e.n === "break") {
        addBreakFx(e.d);
        Audio2.pop(e.d.hp + 3);
        if (e.d.kind === "boss") { shake = 1; Audio2.bomb(); }
      } else if (e.n === "bomb") {
        rings.push({ x: e.d.x, y: e.d.y, r: 12, max: e.d.r, life: 0.42, maxLife: 0.42, c: "#ffd166" });
        rings.push({ x: e.d.x, y: e.d.y, r: 8, max: e.d.r * 0.7, life: 0.3, maxLife: 0.3, c: "#ffffff" });
        glows.push({ x: e.d.x, y: e.d.y, r: 10, max: e.d.r, life: 0.4, maxLife: 0.4, c: "#ffcf6a" });
        Audio2.bomb();
        shake = Math.max(shake, 0.85);
        if (navigator.vibrate) navigator.vibrate(24);
      } else if (e.n === "laser") {
        beams.push({ h: e.d.h, x: e.d.x, y: e.d.y, w: e.d.w, hgt: e.d.hgt, life: 0.42, maxLife: 0.42 });
        Audio2.laser();
        shake = Math.max(shake, 0.5);
      } else if (e.n === "crit") {
        Audio2.crit();
      } else if (e.n === "ballplus") {
        Audio2.plus();
        floats.push({ x: T.launchX - 62, y: C.launchY(run) - 46, txt: "공 +1", c: "#ffffff", life: 1.0, size: 18 });
      } else if (e.n === "shot") {
        if (Math.random() < 0.7) Audio2.shot();
      } else if (e.n === "wall") {
        if (Math.random() < 0.5) Audio2.wall();
      } else if (e.n === "collect") {
        Audio2.collect();
      } else if (e.n === "volley") {
        Audio2.turn();
      } else if (e.n === "descend") {
        /* 조용히 */
      } else if (e.n === "boss") {
        showBanner("⚠️ 보스 등장!", 1600);
        Audio2.boss();
        shake = 0.7;
      } else if (e.n === "bossdown") {
        showBanner("보스 격파!", 1500);
        for (var r = 0; r < 3; r++) {
          rings.push({ x: e.d.x, y: e.d.y, r: 14, max: 90 + r * 40, life: 0.55 + r * 0.1, maxLife: 0.55, c: "#ffd166" });
        }
        shake = 1;
      } else if (e.n === "clear") {
        endRunNow();
      } else if (e.n === "failed") {
        endRunNow();
      } else if (e.n === "split") {
        Audio2.blip(1200, 0.05, "sine", 0.05, 1500);
      }
    }
    ev.length = 0;
  }

  function updateCombo() {
    var run = state.run;
    if (!run) return;
    var el = $("combo");
    var step = Math.floor(run.combo / 5) * 5;
    if (step >= 5 && step > state.comboShown) {
      state.comboShown = step;
      el.textContent = step + " COMBO!";
      el.classList.remove("is-on");
      void el.offsetWidth;
      el.classList.add("is-on");
    }
    if (run.combo > 0) return;
  }

  /* ====================================================================== */
  /* 렌더 루프                                                              */
  /* ====================================================================== */
  function render() {
    var run = state.run;
    var dpr = view.dpr, sc = view.sc;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, view.cw, view.ch);
    var th = C.THEMES[run ? run.theme : "candy"] || C.THEMES.candy;
    var bgGrad = ctx.createLinearGradient(0, 0, 0, view.ch);
    bgGrad.addColorStop(0, th.sky[0]);
    bgGrad.addColorStop(1, th.sky[1]);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, view.cw, view.ch);

    if (!run) return;
    var sx = 0, sy = 0;
    if (shake > 0) {
      sx = (Math.random() - 0.5) * 8 * shake;
      sy = (Math.random() - 0.5) * 8 * shake;
    }
    ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * (view.ox + sx), dpr * (view.oy + sy));

    drawBg(run.theme, state.time);

    var i;
    for (i = 0; i < run.blocks.length; i++) drawBlock(run.blocks[i], state.time);
    drawAimPath(run, state.time);
    for (i = 0; i < run.balls.length; i++) drawBall(run.balls[i]);
    drawLauncher(run, state.time);
    drawFx();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    /* 넓은 화면에서는 보드를 한 장의 카드처럼 */
    if (view.ox > 4) {
      var bx = view.ox, by = view.oy, bw = T.W * sc, bh = view.H * sc;
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.95)";
      ctx.lineWidth = 6;
      ctx.shadowColor = "rgba(110,50,90,0.22)";
      ctx.shadowBlur = 30;
      ctx.beginPath();
      ctx.roundRect(bx + 3, by + 3, bw - 6, bh - 6, 22);
      ctx.stroke();
      ctx.restore();
    }
  }

  function frame(ts) {
    requestAnimationFrame(frame);
    if (!state.last) state.last = ts;
    var dt = Math.min(0.05, (ts - state.last) / 1000);
    state.last = ts;
    state.time += dt;

    var run = state.run;
    if (run && state.screen === "play") {
      if (!state.paused && !state.over) {
        var sdt = dt * state.speed;
        state.acc += sdt;
        var guard = 0;
        while (state.acc >= T.dt && guard < 12) {
          var ph = run.phase;
          C.step(run, T.dt);
          state.acc -= T.dt;
          guard++;
          if (run.phase !== ph) break;
        }
        if (state.acc > T.dt * 8) state.acc = 0;
        handleEvents();
        updateCombo();
        updateHud();
        stepFx(sdt);
        for (var bi = 0; bi < run.blocks.length; bi++) {
          if (run.blocks[bi].flash > 0) run.blocks[bi].flash -= dt;
        }
      } else if (state.over) {
        handleEvents();
        stepFx(dt);
      }
      render();
    } else {
      render();
    }
  }

  /* ====================================================================== */
  /* 테스트 훅                                                              */
  /* ====================================================================== */
  window.BREAK_TEST = {
    screen: function () { return state.screen; },
    state: function () {
      if (!state.run) return null;
      var s = C.snapshot(state.run);
      s.mode = state.run.mode; s.stageId = state.run.stageId;
      s.turnsMax = state.run.turnsMax; s.level = state.run.level;
      s.bestCombo = state.run.bestCombo;
      s.ballsVisible = state.run.balls.length;
      return s;
    },
    layout: function () {
      return { cw: view.cw, ch: view.ch, sc: view.sc, ox: view.ox, oy: view.oy,
               H: view.H, W: T.W, launchX: T.launchX, launchY: C.launchY(state.run || { H: view.H }) };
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
      state.paused = false;
      state.over = false;
      closePanel();
      setScreen("home");
    },
    paused: function () { return !!state.paused; },
    muted: function () { return !!save.muted; },
    startStage: function (idx) { startStage(idx); },
    startEndless: function (level, seed) {
      closePanel();
      Audio2.ensure();
      resize();
      var H = worldH();
      beginRun(C.newRun({ "mode": "endless", "level": level || 1, "seed": seed || 5,
                          "save": save, "H": H }));
    },
    aim: function (a) { if (state.run) { C.setAim(state.run, a); } },
    fire: function () { doFire(); },
    advance: function (sec) {
      var run = state.run;
      if (!run) return null;
      var n = Math.round(sec / T.dt);
      for (var i = 0; i < n; i++) {
        if (run.phase !== "aim" && run.phase !== "fly") break;
        C.step(run, T.dt);
      }
      handleEvents();
      run.events.length = 0;
      updateHud();
      render();
      return C.snapshot(run);
    },
    autoPlay: function (sec) {
      var run = state.run;
      if (!run) return null;
      var n = Math.round((sec || 60) / T.dt);
      for (var i = 0; i < n; i++) {
        if (run.phase === "cleared" || run.phase === "failed") break;
        if (run.phase === "aim") { run.aim = C.autoAim(run); C.fire(run); }
        C.step(run, T.dt);
      }
      handleEvents();
      run.events.length = 0;
      updateHud();
      render();
      return C.snapshot(run);
    },
    selfCheck: function () { return C.selfCheck(); },
    sim: function (cfg) {
      var run = C.newRun({ "mode": cfg.mode || "stage", "stageId": cfg.stageId,
                           "level": cfg.level || 1, "seed": cfg.seed, "H": cfg.H || 700,
                           "save": cfg.save || null });
      var snaps = {}, k, ei = 0;
      var marks = cfg.snapSteps || [];
      for (k = 0; k < cfg.endStep; k++) {
        while (ei < cfg.script.length && cfg.script[ei][0] <= k) {
          if (cfg.script[ei][1] === "fire") C.fire(run);
          else C.setAim(run, cfg.script[ei][2]);
          ei++;
        }
        C.step(run, T.dt);
        run.events.length = 0;
        if (marks.indexOf(k + 1) >= 0) snaps[k + 1] = C.snapshot(run);
      }
      return { snaps: snaps, state: C.snapshot(run) };
    },
    stageStats: function (idx) {
      var r = C.newRun({ "mode": "stage", "stageId": C.STAGES[idx].id, "save": save, "H": 700 });
      return C.autoRun(r, 300);
    }
  };

  /* ====================================================================== */
  window.addEventListener("resize", function () {
    resize();
    if (state.run) render();
  });
  window.addEventListener("orientationchange", function () {
    setTimeout(function () { resize(); if (state.run) render(); }, 200);
  });

  resize();
  refreshHome();
  setScreen("home");
  requestAnimationFrame(frame);

  document.addEventListener("pointerdown", function once() {
    Audio2.ensure();
    Audio2.setMuted(save.muted);
    document.removeEventListener("pointerdown", once);
  });
})();
