/* 🫧 버블 팝 슈터 — 화면 · 입력 · 소리 · 저장 */
(function () {
  'use strict';

  var C = window.BubbleCore;
  var TAU = Math.PI * 2;
  var PAD = 0.7;
  var WORLD_W = C.W + PAD * 2;
  var WORLD_H = C.CANVAS_H + PAD * 2;
  var SAVE_KEY = 'bubblepop.v1';

  /* ───────────────────────── DOM ───────────────────────── */
  var app = document.getElementById('app');
  var canvas = document.getElementById('board');
  var ctx = canvas.getContext('2d');
  var stageWrap = document.getElementById('stage-wrap');
  var nextCanvas = document.getElementById('next-canvas');
  var nextCtx = nextCanvas.getContext('2d');
  var hudTitle = document.getElementById('hud-title');
  var hudScore = document.getElementById('hud-score');
  var goalChick = document.getElementById('goal-chick');
  var goalStar = document.getElementById('goal-star');
  var goalShots = document.getElementById('goal-shots');
  var cntRainbow = document.getElementById('cnt-rainbow');
  var cntBomb = document.getElementById('cnt-bomb');
  var btnRainbow = document.getElementById('btn-rainbow');
  var btnBomb = document.getElementById('btn-bomb');
  var btnSwap = document.getElementById('btn-swap');
  var btnSound = document.getElementById('btn-sound');
  var btnSoundHome = document.getElementById('btn-sound-home');
  var homeBest = document.getElementById('home-best');
  var btnStage = document.getElementById('btn-stage');
  var screenHome = document.getElementById('screen-home');
  var screenStages = document.getElementById('screen-stages');
  var stageGrid = document.getElementById('stage-grid');
  var overlayResult = document.getElementById('overlay-result');
  var overlayPause = document.getElementById('overlay-pause');
  var resultEmoji = document.getElementById('result-emoji');
  var resultTitle = document.getElementById('result-title');
  var resultDesc = document.getElementById('result-desc');
  var resultScore = document.getElementById('result-score');
  var resultStars = document.getElementById('result-stars');
  var btnResultPrimary = document.getElementById('btn-result-primary');
  var hintToast = document.getElementById('hint-toast');

  /* ───────────────────────── 저장 ───────────────────────── */
  var save = { unlocked: 1, stages: {}, arcadeBest: 0, mute: false, seenHint: false };

  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      save.unlocked = Math.max(1, Math.min(C.STAGES.length, parseInt(o.unlocked, 10) || 1));
      save.stages = {};
      if (o.stages && typeof o.stages === 'object') {
        Object.keys(o.stages).forEach(function (k) {
          var n = parseInt(k, 10);
          if (n >= 1 && n <= C.STAGES.length) {
            var v = o.stages[k] || {};
            save.stages[n] = {
              best: Math.max(0, parseInt(v.best, 10) || 0),
              stars: Math.max(0, Math.min(3, parseInt(v.stars, 10) || 0))
            };
          }
        });
      }
      save.arcadeBest = Math.max(0, parseInt(o.arcadeBest, 10) || 0);
      save.mute = !!o.mute;
      save.seenHint = !!o.seenHint;
    } catch (e) { /* 깨진 값은 무시 */ }
  }

  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* 저장 불가 */ }
  }

  /* ───────────────────────── 소리 (Web Audio) ───────────────────────── */
  var AC = null, master = null;

  function audio() {
    if (AC) return AC;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      AC = new Ctx();
      master = AC.createGain();
      master.gain.value = save.mute ? 0 : 0.5;
      master.connect(AC.destination);
    } catch (e) { AC = null; }
    return AC;
  }

  function tone(freq, dur, type, vol, delay, slideTo) {
    var ac = audio();
    if (!ac || save.mute) return;
    var t0 = ac.currentTime + (delay || 0);
    var o = ac.createOscillator();
    var g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol === undefined ? 0.18 : vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  function noiseBurst(dur, vol, freq) {
    var ac = audio();
    if (!ac || save.mute) return;
    var len = Math.floor(ac.sampleRate * dur);
    var buf = ac.createBuffer(1, len, ac.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ac.createBufferSource(); src.buffer = buf;
    var f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 1400; f.Q.value = 1.1;
    var g = ac.createGain(); g.gain.value = vol === undefined ? 0.12 : vol;
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
  }

  var sfx = {
    launch: function () { tone(520, 0.09, 'triangle', 0.12, 0, 320); noiseBurst(0.05, 0.05, 2100); },
    bounce: function () { tone(760, 0.05, 'square', 0.05, 0, 900); },
    pop: function (n) {
      var base = 660;
      var k = Math.min(6, Math.max(1, n || 3));
      for (var i = 0; i < k; i++) {
        tone(base * Math.pow(1.12, i), 0.16, 'sine', 0.16, i * 0.045, base * Math.pow(1.12, i) * 1.6);
      }
    },
    drop: function (n) {
      var k = Math.min(6, Math.max(1, n || 1));
      for (var i = 0; i < k; i++) tone(880 - i * 70, 0.12, 'triangle', 0.1, 0.06 + i * 0.05, 420 - i * 20);
    },
    combo: function (n) { tone(880 + Math.min(5, n) * 90, 0.18, 'sine', 0.12, 0.1, 1320); },
    rescue: function () { tone(1040, 0.12, 'sine', 0.14, 0); tone(1310, 0.16, 'sine', 0.12, 0.08); },
    clear: function () {
      [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.28, 'triangle', 0.16, i * 0.11); });
    },
    fail: function () { tone(420, 0.35, 'sine', 0.14, 0, 180); tone(300, 0.4, 'triangle', 0.1, 0.12, 130); },
    click: function () { tone(680, 0.06, 'sine', 0.08, 0, 820); },
    booster: function () { tone(720, 0.12, 'sine', 0.1, 0, 1080); tone(1080, 0.12, 'sine', 0.08, 0.06); }
  };

  function applyMute() {
    if (master) master.gain.value = save.mute ? 0 : 0.5;
    var ico = save.mute ? '🔇' : '🔊';
    if (btnSound) { btnSound.textContent = ico; btnSound.classList.toggle('muted', save.mute); }
    if (btnSoundHome) { btnSoundHome.textContent = ico; btnSoundHome.classList.toggle('muted', save.mute); }
  }

  function toggleMute() {
    save.mute = !save.mute;
    persist();
    applyMute();
    if (!save.mute) sfx.click();
  }

  /* ───────────────────────── 상태 ───────────────────────── */
  var st = null;
  var view = 'home';
  var scale = 16;
  var offX = 0, offY = 0;
  var cssW = 0, cssH = 0;
  var dpr = Math.min(3, window.devicePixelRatio || 1);
  var aimAngle = 0;
  var aiming = false;
  var aimMoved = false;
  var downPt = null;
  var fly = null;
  var fx = [];
  var paused = false;
  var hintTimer = null;
  var resultKind = null;

  function screenX(x) { return offX + (x + PAD) * scale; }
  function screenY(y) { return offY + (y + PAD) * scale; }

  function worldX(cx) { return (cx - offX) / scale - PAD; }
  function worldY(cy) { return (cy - offY) / scale - PAD; }

  /* ───────────────────────── 크기 ───────────────────────── */
  function resize() {
    var rect = stageWrap.getBoundingClientRect();
    var availW = Math.max(200, rect.width - 12);
    var availH = Math.max(200, rect.height - 8);
    scale = Math.min(availW / WORLD_W, availH / WORLD_H);
    cssW = WORLD_W * scale;
    cssH = WORLD_H * scale;
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    offX = 0; offY = 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    render();
  }

  /* ───────────────────────── 그리기 도구 ───────────────────────── */
  function drawStar(cx, cy, r, points, fill, stroke) {
    ctx.beginPath();
    for (var i = 0; i < points * 2; i++) {
      var rad = (i % 2 === 0) ? r : r * 0.46;
      var a = -Math.PI / 2 + i * Math.PI / points;
      var px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(1, r * 0.16); ctx.stroke(); }
  }

  function drawBubble(sx, sy, r, value, alpha) {
    if (r <= 0.4) return;
    var a = alpha === undefined ? 1 : alpha;
    ctx.save();
    ctx.globalAlpha = a;

    ctx.beginPath();
    ctx.arc(sx, sy + r * 0.14, r * 0.94, 0, TAU);
    ctx.fillStyle = 'rgba(120, 170, 205, 0.16)';
    ctx.fill();

    var col = (value >= 1 && value <= 6) ? C.COLORS[value] : null;
    var g = ctx.createRadialGradient(sx - r * 0.36, sy - r * 0.42, r * 0.1, sx, sy, r * 1.02);
    if (value === C.RAINBOW) {
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.26, '#ffe7f4');
      g.addColorStop(0.5, '#dff2ff');
      g.addColorStop(0.72, '#e8ddff');
      g.addColorStop(1, '#ffcfe2');
    } else if (value === C.BOMB) {
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.3, '#ffe3d8');
      g.addColorStop(0.72, '#ffb3ac');
      g.addColorStop(1, '#f07d90');
    } else {
      var c = col || C.COLORS[1];
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.22, c.pale);
      g.addColorStop(0.74, c.hex);
      g.addColorStop(1, c.deep);
    }
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();

    ctx.lineWidth = Math.max(1, r * 0.085);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(sx - r * 0.34, sy - r * 0.38, r * 0.29, r * 0.2, -0.6, 0, TAU);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(sx + r * 0.36, sy + r * 0.34, r * 0.1, 0, TAU);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fill();

    if (value === C.RAINBOW) drawStar(sx, sy, r * 0.44, 5, 'rgba(255,255,255,0.96)', 'rgba(255,190,215,0.9)');
    if (value === C.BOMB) {
      ctx.beginPath();
      ctx.arc(sx, sy + r * 0.05, r * 0.3, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx, sy + r * 0.05, r * 0.16, 0, TAU);
      ctx.fillStyle = '#f07d90';
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPet(sx, sy, r, kind, alpha) {
    var a = alpha === undefined ? 1 : alpha;
    ctx.save();
    ctx.globalAlpha = a;

    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.5, 0, TAU);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.fill();

    if (kind === 1) {
      var br = r * 0.34;
      ctx.beginPath();
      ctx.arc(sx, sy + r * 0.04, br, 0, TAU);
      ctx.fillStyle = '#ffd75e';
      ctx.fill();
      ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.strokeStyle = '#f0b93a';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx - br * 0.3, sy, Math.max(0.8, br * 0.17), 0, TAU);
      ctx.fillStyle = '#7a6531';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx + br * 0.3, sy, Math.max(0.8, br * 0.17), 0, TAU);
      ctx.fillStyle = '#7a6531';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sx - br * 0.18, sy + br * 0.34);
      ctx.lineTo(sx + br * 0.18, sy + br * 0.34);
      ctx.lineTo(sx, sy + br * 0.66);
      ctx.closePath();
      ctx.fillStyle = '#f2994a';
      ctx.fill();
    } else {
      drawStar(sx, sy + r * 0.02, r * 0.36, 5, '#ffe27a', '#f0b93a');
    }
    ctx.restore();
  }

  function drawShooter() {
    var sx = screenX(C.W / 2), sy = screenY(C.SHOOTER_Y);
    var r = scale;

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(sx, sy + r * 1.5, r * 1.55, r * 0.5, 0, 0, TAU);
    ctx.fillStyle = 'rgba(132, 196, 232, 0.22)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(sx, sy + r * 1.42, r * 1.05, r * 0.32, 0, 0, TAU);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.fill();

    /* 조준 방향 표시 */
    if (!fly && !paused) {
      var dx = Math.sin(aimAngle), dy = -Math.cos(aimAngle);
      ctx.beginPath();
      ctx.moveTo(sx + dx * r * 0.6, sy + dy * r * 0.6);
      ctx.lineTo(sx + dx * r * 1.7, sy + dy * r * 1.7);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = Math.max(2, r * 0.18);
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    drawBubble(sx, sy, r * 0.94, st ? st.current : 1, 1);
    ctx.restore();
  }

  function drawAimGuide(path) {
    var pts = path.points;
    if (!pts || pts.length < 2) return;
    var acc = 0, next = 0.55;
    ctx.save();
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i];
      var seg = Math.hypot(b.x - a.x, b.y - a.y);
      while (next <= acc + seg) {
        var t = (next - acc) / (seg || 1);
        var x = a.x + (b.x - a.x) * t;
        var y = a.y + (b.y - a.y) * t;
        var alpha = Math.max(0.42, 0.92 - next / 30);
        var dot = Math.max(1.8, scale * 0.14);
        ctx.beginPath();
        ctx.arc(screenX(x), screenY(y), dot * 1.75, 0, TAU);
        ctx.fillStyle = 'rgba(255, 255, 255, ' + (alpha * 0.7).toFixed(3) + ')';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(screenX(x), screenY(y), dot, 0, TAU);
        ctx.fillStyle = 'rgba(46, 122, 170, ' + alpha.toFixed(3) + ')';
        ctx.fill();
        next += 0.82;
      }
      acc += seg;
    }
    ctx.restore();

    if (path.cell) {
      var p = C.center(path.cell.r, path.cell.c);
      var px = screenX(p.x), py = screenY(p.y);
      var tint = (st.current >= 1 && st.current <= 6) ? C.COLORS[st.current].deep : '#c98bd6';
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, scale * 0.9, 0, TAU);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.fill();
      ctx.setLineDash([scale * 0.2, scale * 0.16]);
      ctx.lineWidth = Math.max(2, scale * 0.13);
      ctx.strokeStyle = tint;
      ctx.globalAlpha = 0.85;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawBackdrop() {
    var rg = ctx.createRadialGradient(cssW * 0.5, cssH * 0.2, cssW * 0.04,
                                      cssW * 0.5, cssH * 0.3, cssW * 1.05);
    rg.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    rg.addColorStop(0.55, 'rgba(232, 248, 255, 0.26)');
    rg.addColorStop(1, 'rgba(232, 248, 255, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, cssW, cssH);

    /* 천장 걸이 */
    var topY = screenY(0);
    var barH = scale * 0.5;
    var bg2 = ctx.createLinearGradient(0, topY - barH * 1.4, 0, topY);
    bg2.addColorStop(0, 'rgba(198, 232, 250, 0)');
    bg2.addColorStop(1, 'rgba(186, 226, 247, 0.55)');
    ctx.fillStyle = bg2;
    ctx.fillRect(screenX(-0.1), topY - barH * 1.4, screenX(C.W + 0.1) - screenX(-0.1), barH * 1.4);
  }

  function render() {
    if (!ctx) return;
    ctx.clearRect(0, 0, cssW, cssH);
    if (!st) return;
    drawBackdrop();

    if (st.mode === 'arcade') {
      var dangerY = screenY(C.R + (C.DANGER_ROW - 0.55) * C.ROW_H);
      ctx.save();
      ctx.setLineDash([scale * 0.5, scale * 0.4]);
      ctx.lineWidth = Math.max(1.5, scale * 0.1);
      ctx.strokeStyle = 'rgba(255, 150, 170, 0.55)';
      ctx.beginPath();
      ctx.moveTo(screenX(0.2), dangerY);
      ctx.lineTo(screenX(C.W - 0.2), dangerY);
      ctx.stroke();
      ctx.restore();
    }

    if (aiming && !fly && !paused) {
      drawAimGuide(C.computePath(st, aimAngle));
    }

    /* 버블 */
    for (var r = 0; r < C.ROWS; r++) {
      for (var c = 0; c < C.rowLen(r); c++) {
        var v = st.grid[r][c];
        if (!v) continue;
        var p = C.center(r, c);
        drawBubble(screenX(p.x), screenY(p.y), scale * 0.94, v, 1);
        if (st.pets[r][c]) drawPet(screenX(p.x), screenY(p.y), scale, st.pets[r][c], 1);
      }
    }

    drawShooter();

    /* 효과 */
    for (var i = 0; i < fx.length; i++) drawFx(fx[i]);
  }

  function drawFx(f) {
    var k = f.t / f.dur;
    if (f.kind === 'pop') {
      var p = C.center(f.r, f.c);
      var x = screenX(p.x), y = screenY(p.y), r0 = scale * 0.94;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k);
      drawBubble(x, y, r0 * (1 + k * 0.5), f.color, 1 - k);
      ctx.beginPath();
      ctx.arc(x, y, r0 * (1 + k * 1.5), 0, TAU);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.7 * (1 - k)).toFixed(2) + ')';
      ctx.lineWidth = Math.max(1.5, scale * 0.18 * (1 - k));
      ctx.stroke();
      ctx.restore();
    } else if (f.kind === 'drop') {
      var dx = screenX(f.x), dy = screenY(f.y + f.fall);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k * 0.8);
      drawBubble(dx, dy, scale * 0.94, f.color, 1 - k * 0.6);
      if (f.pet) drawPet(dx, dy, scale, f.pet, 1 - k * 0.6);
      ctx.restore();
    } else if (f.kind === 'float') {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.font = '800 ' + Math.max(12, scale * 0.9) + 'px "Apple SD Gothic Neo", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = f.color || '#3fa4df';
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = Math.max(2, scale * 0.18);
      var ty = screenY(f.y) - k * scale * 1.6;
      ctx.strokeText(f.text, screenX(f.x), ty);
      ctx.fillText(f.text, screenX(f.x), ty);
      ctx.restore();
    } else if (f.kind === 'ring') {
      var rx = screenX(f.x), ry = screenY(f.y);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.beginPath();
      ctx.arc(rx, ry, scale * (0.4 + k * 2.4), 0, TAU);
      ctx.strokeStyle = f.color || 'rgba(255,255,255,0.9)';
      ctx.lineWidth = Math.max(1.5, scale * 0.2 * (1 - k));
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawNext() {
    if (!nextCtx) return;
    var w = nextCanvas.width, h = nextCanvas.height;
    nextCtx.clearRect(0, 0, w, h);
    if (!st) return;
    var r = Math.min(w, h) * 0.42;
    var cx = w / 2, cy = h / 2;
    var oldCtx = ctx, oldScale = scale, oldOffX = offX, oldOffY = offY;
    ctx = nextCtx;
    drawBubble(cx, cy, r, st.next, 1);
    ctx = oldCtx; scale = oldScale; offX = oldOffX; offY = oldOffY;
  }

  /* ───────────────────────── 효과 ───────────────────────── */
  function addPopFx(list, color) {
    for (var i = 0; i < list.length; i++) {
      fx.push({ kind: 'pop', r: list[i].r, c: list[i].c,
                color: list[i].color || color, t: 0, dur: 0.34 });
    }
  }

  function addDropFx(list) {
    for (var i = 0; i < list.length; i++) {
      var p = C.center(list[i].r, list[i].c);
      fx.push({ kind: 'drop', x: p.x, y: p.y, color: 1, pet: 0, fall: 0, vy: 0, t: 0, dur: 0.75 });
    }
  }

  function updateFx(dt) {
    for (var i = fx.length - 1; i >= 0; i--) {
      var f = fx[i];
      f.t += dt;
      if (f.kind === 'drop') {
        f.vy += 60 * dt * 0.35;
        f.fall += f.vy * dt * 0.5;
      }
      if (f.t >= f.dur) fx.splice(i, 1);
    }
  }

  /* ───────────────────────── 게임 흐름 ───────────────────────── */
  function currentStageToPlay() {
    return Math.max(1, Math.min(C.STAGES.length, save.unlocked));
  }

  function updateHome() {
    if (btnStage) {
      var n = currentStageToPlay();
      btnStage.textContent = (n > 1 || save.stages[1]) ? ('이어서 하기 · 스테이지 ' + n) : '스테이지 1 시작하기';
    }
    if (homeBest) {
      homeBest.textContent = save.arcadeBest > 0 ? ('아케이드 최고 ' + save.arcadeBest.toLocaleString('ko-KR')) : '최고 점수 0';
    }
  }

  function showScreen(name) {
    view = name;
    screenHome.classList.toggle('hidden', name !== 'home');
    screenStages.classList.toggle('hidden', name !== 'stages');
    app.classList.toggle('playing', name === 'play');
  }

  function startStage(n) {
    st = C.newState({ mode: 'stage', stage: n, seed: 2026 + n });
    beginPlay();
  }

  function startArcade() {
    st = C.newState({ mode: 'arcade', stage: 1, seed: (Date.now() % 100000) + 17 });
    beginPlay();
  }

  function beginPlay() {
    fx.length = 0;
    fly = null;
    paused = false;
    aimAngle = 0;
    aiming = false;
    overlayResult.classList.add('hidden');
    overlayPause.classList.add('hidden');
    showScreen('play');
    updateHud();
    updateDock();
    drawNext();
    resize();
    if (!save.seenHint && st.mode === 'stage' && st.stage === 1) {
      hintToast.classList.remove('hidden');
      if (hintTimer) clearTimeout(hintTimer);
      hintTimer = setTimeout(function () { hintToast.classList.add('hidden'); }, 4200);
      save.seenHint = true;
      persist();
    } else {
      hintToast.classList.add('hidden');
    }
  }

  function updateHud() {
    if (!st) return;
    hudTitle.textContent = st.mode === 'stage' ? ('스테이지 ' + st.stage) : '무한 아케이드';
    hudScore.textContent = st.score.toLocaleString('ko-KR');
    var chickTotal = st.chickTotal || 0;
    var starTotal = st.starTotal || 0;
    goalChick.textContent = '🐤 ' + st.chicksRescued + '/' + chickTotal;
    goalChick.classList.toggle('hidden', chickTotal === 0);
    goalChick.classList.toggle('done', chickTotal > 0 && st.chicksRescued >= chickTotal);
    goalStar.textContent = '⭐ ' + st.starsRescued + '/' + starTotal;
    goalStar.classList.toggle('hidden', starTotal === 0);
    goalStar.classList.toggle('done', starTotal > 0 && st.starsRescued >= starTotal);
    if (st.mode === 'stage') {
      goalShots.textContent = '🫧 ' + st.shotsLeft + '발';
      goalShots.classList.toggle('done', false);
    } else {
      goalShots.textContent = '⬇ ' + (st.descentEvery - st.sinceDrop) + '발';
    }
  }

  function updateDock() {
    if (!st) return;
    cntRainbow.textContent = st.boosters.rainbow;
    cntBomb.textContent = st.boosters.bomb;
    btnRainbow.disabled = st.boosters.rainbow <= 0 || st.cleared || st.gameOver;
    btnBomb.disabled = st.boosters.bomb <= 0 || st.cleared || st.gameOver;
    btnRainbow.classList.toggle('armed', st.current === C.RAINBOW);
    btnBomb.classList.toggle('armed', st.current === C.BOMB);
    drawNext();
  }

  function pathLength(path) {
    var len = 0;
    for (var i = 1; i < path.points.length; i++) {
      len += Math.hypot(path.points[i].x - path.points[i - 1].x, path.points[i].y - path.points[i - 1].y);
    }
    return len;
  }

  function fire(angle) {
    if (!st || fly || paused) return;
    if (st.cleared || st.gameOver) return;
    if (view !== 'play') return;
    hideHint();
    var path = C.computePath(st, C.clampAngle(angle));
    fly = { path: path, dist: 0, total: Math.max(0.1, pathLength(path)), t: 0 };
    sfx.launch();
    updateDock();
  }

  function finishFlight() {
    var path = fly.path;
    fly = null;
    var res = C.resolveShot(st, path);
    if (!res.ok) { updateHud(); updateDock(); return; }

    var color = res.color || 1;
    if (res.popped.length) {
      addPopFx(res.popped, color);
      sfx.pop(res.popped.length);
      if (res.combo > 1) { sfx.combo(res.combo); }
    }
    if (res.dropped.length) {
      for (var i = 0; i < res.dropped.length; i++) {
        var dp = res.dropped[i];
        var pt = C.center(dp.r, dp.c);
        fx.push({ kind: 'drop', x: pt.x, y: pt.y, color: dp.color || 1, pet: dp.pet || 0,
                  fall: 0, vy: 0, t: 0, dur: 0.8 });
      }
      sfx.drop(res.dropped.length);
    }
    if (res.chicks + res.stars > 0) {
      sfx.rescue();
      fx.push({ kind: 'float', x: C.W / 2, y: C.SHOOTER_Y - 3.2, text: '구출 +' + (res.chicks + res.stars), color: '#e58a1f', t: 0, dur: 1.1 });
    }
    if (res.gained > 0) {
      var lp = res.placed ? C.center(res.placed.r, res.placed.c) : { x: C.W / 2, y: C.SHOOTER_Y - 3 };
      fx.push({ kind: 'float', x: lp.x, y: lp.y, text: '+' + res.gained, color: res.combo > 1 ? '#e5658f' : '#3fa4df', t: 0, dur: 0.95 });
    }
    if (res.dropped.length >= 5) {
      sfx.combo(5);
      fx.push({ kind: 'float', x: C.W / 2, y: 6, text: '뭉텅이 낙하 +50!', color: '#e5658f', t: 0, dur: 1.3 });
    }
    if (res.descended) {
      fx.push({ kind: 'ring', x: C.W / 2, y: 4, color: 'rgba(255,170,190,0.8)', t: 0, dur: 0.6 });
    }

    updateHud();
    updateDock();

    if (st.cleared) {
      setTimeout(function () { onStageClear(); }, 420);
    } else if (st.gameOver) {
      setTimeout(function () { onGameOver(); }, 420);
    }
  }

  function onStageClear() {
    var def = C.stageDef(st.stage);
    var ratio = st.shotLimit > 0 ? st.shotsLeft / st.shotLimit : 0;
    var stars = ratio >= 0.34 ? 3 : (ratio >= 0.14 ? 2 : 1);
    var prev = save.stages[st.stage] || { best: 0, stars: 0 };
    save.stages[st.stage] = { best: Math.max(prev.best, st.score), stars: Math.max(prev.stars, stars) };
    if (st.stage + 1 > save.unlocked) save.unlocked = Math.min(C.STAGES.length, st.stage + 1);
    persist();
    updateHome();
    resultKind = 'clear';
    resultEmoji.textContent = st.stage >= C.STAGES.length ? '🏆' : '🎉';
    resultTitle.textContent = st.stage >= C.STAGES.length ? '모든 스테이지 완주!' : '스테이지 클리어!';
    resultDesc.textContent = '병아리와 별을 모두 구했어요 · 남은 ' + st.shotsLeft + '발';
    resultScore.textContent = st.score.toLocaleString('ko-KR');
    resultStars.innerHTML = '';
    for (var i = 0; i < 3; i++) {
      var s = document.createElement('span');
      s.textContent = i < stars ? '★' : '☆';
      s.className = i < stars ? 'star on' : 'star';
      resultStars.appendChild(s);
    }
    btnResultPrimary.textContent = st.stage >= C.STAGES.length ? '홈으로' : '다음 스테이지';
    overlayResult.classList.remove('hidden');
    sfx.clear();
  }

  function onGameOver() {
    resultKind = 'fail';
    if (st.mode === 'arcade') {
      var best = Math.max(save.arcadeBest, st.score);
      var isBest = st.score >= save.arcadeBest && st.score > 0;
      save.arcadeBest = best;
      persist();
      updateHome();
      resultEmoji.textContent = isBest ? '🌟' : '🫧';
      resultTitle.textContent = isBest ? '신기록!' : '아케이드 종료';
      resultDesc.textContent = isBest ? '최고 점수를 새로 썼어요' : ('최고 점수 ' + best.toLocaleString('ko-KR'));
      resultScore.textContent = st.score.toLocaleString('ko-KR');
      resultStars.innerHTML = '';
      btnResultPrimary.textContent = '한 번 더';
    } else {
      resultEmoji.textContent = '💧';
      resultTitle.textContent = '아쉬워요!';
      resultDesc.textContent = '발사 기회를 다 썼어요 · 다시 도전해 볼까요?';
      resultScore.textContent = st.score.toLocaleString('ko-KR');
      resultStars.innerHTML = '';
      btnResultPrimary.textContent = '다시 하기';
    }
    overlayResult.classList.remove('hidden');
    sfx.fail();
  }

  function hideHint() {
    if (hintToast && !hintToast.classList.contains('hidden')) {
      hintToast.classList.add('hidden');
      if (hintTimer) { clearTimeout(hintTimer); hintTimer = null; }
    }
  }

  function goHome() {
    st = null;
    fly = null;
    fx.length = 0;
    overlayResult.classList.add('hidden');
    overlayPause.classList.add('hidden');
    updateHome();
    showScreen('home');
    render();
  }

  function openStages() {
    buildStageGrid();
    showScreen('stages');
  }

  function buildStageGrid() {
    stageGrid.innerHTML = '';
    for (var i = 0; i < C.STAGES.length; i++) {
      var n = i + 1;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'stage-card';
      var info = save.stages[n];
      if (n > save.unlocked) {
        b.classList.add('locked');
        b.innerHTML = '<span class="st-lock">🔒</span>';
        b.disabled = true;
      } else {
        if (info) b.classList.add('cleared');
        if (n === save.unlocked && !info) b.classList.add('next');
        b.innerHTML = '<span class="st-num">' + n + '</span>' +
          (info ? '<span class="st-best">' + (info.stars ? '★'.repeat(info.stars) : '') + '</span>' : '');
        b.addEventListener('click', (function (stage) {
          return function () { sfx.click(); startStage(stage); };
        })(n));
      }
      stageGrid.appendChild(b);
    }
  }

  /* ───────────────────────── 입력 ───────────────────────── */
  function pointToWorld(ev) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: worldX(ev.clientX - rect.left),
      y: worldY(ev.clientY - rect.top),
      cx: ev.clientX - rect.left,
      cy: ev.clientY - rect.top
    };
  }

  function onDown(ev) {
    if (view !== 'play' || !st || paused || st.cleared || st.gameOver || fly) return;
    ev.preventDefault();
    var p = pointToWorld(ev);
    aiming = true;
    aimMoved = false;
    downPt = { x: p.cx, y: p.cy };
    aimAngle = C.directAngle(p.x, p.y);
    if (canvas.setPointerCapture && ev.pointerId !== undefined) {
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* 무시 */ }
    }
    render();
  }

  function onMove(ev) {
    if (!aiming || !st) return;
    ev.preventDefault();
    var p = pointToWorld(ev);
    if (downPt && Math.hypot(p.cx - downPt.x, p.cy - downPt.y) > 8) aimMoved = true;
    aimAngle = C.directAngle(p.x, p.y);
    render();
  }

  function onUp(ev) {
    if (!aiming || !st) return;
    ev.preventDefault();
    var p = pointToWorld(ev);
    aimAngle = C.directAngle(p.x, p.y);
    aiming = false;
    fire(aimAngle);
    render();
  }

  canvas.addEventListener('pointerdown', onDown, { passive: false });
  canvas.addEventListener('pointermove', onMove, { passive: false });
  canvas.addEventListener('pointerup', onUp, { passive: false });
  canvas.addEventListener('pointercancel', function () { aiming = false; render(); });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ───────────────────────── 버튼 ───────────────────────── */
  document.getElementById('btn-stage').addEventListener('click', function () {
    sfx.click(); startStage(currentStageToPlay());
  });
  document.getElementById('btn-select').addEventListener('click', function () { sfx.click(); openStages(); });
  document.getElementById('btn-arcade').addEventListener('click', function () { sfx.click(); startArcade(); });
  document.getElementById('btn-stages-back').addEventListener('click', function () { sfx.click(); showScreen('home'); updateHome(); });
  document.getElementById('btn-pause').addEventListener('click', function () {
    if (!st || fly) return;
    paused = true;
    sfx.click();
    overlayPause.classList.remove('hidden');
  });
  document.getElementById('btn-resume').addEventListener('click', function () {
    paused = false;
    overlayPause.classList.add('hidden');
    sfx.click();
    render();
  });
  document.getElementById('btn-restart').addEventListener('click', function () {
    sfx.click();
    if (!st) return;
    if (st.mode === 'arcade') startArcade(); else startStage(st.stage);
  });
  document.getElementById('btn-pause-home').addEventListener('click', function () { sfx.click(); goHome(); });
  document.getElementById('btn-result-home').addEventListener('click', function () { sfx.click(); goHome(); });
  btnResultPrimary.addEventListener('click', function () {
    sfx.click();
    if (!st) { goHome(); return; }
    if (resultKind === 'clear') {
      if (st.stage >= C.STAGES.length) goHome();
      else startStage(st.stage + 1);
    } else if (st.mode === 'arcade') startArcade();
    else startStage(st.stage);
  });
  function doSwap() {
    if (!st || fly || paused || st.cleared || st.gameOver) return;
    if (C.swap(st)) { sfx.click(); updateDock(); }
  }
  btnSwap.addEventListener('click', doSwap);
  document.getElementById('next-wrap').addEventListener('click', doSwap);
  btnRainbow.addEventListener('click', function () {
    if (!st || fly || paused) return;
    if (C.useBooster(st, 'rainbow')) { sfx.booster(); updateDock(); }
  });
  btnBomb.addEventListener('click', function () {
    if (!st || fly || paused) return;
    if (C.useBooster(st, 'bomb')) { sfx.booster(); updateDock(); }
  });
  btnSound.addEventListener('click', toggleMute);
  btnSoundHome.addEventListener('click', toggleMute);

  window.addEventListener('resize', resize);
  if (window.ResizeObserver) {
    var ro = new ResizeObserver(function () { resize(); });
    ro.observe(stageWrap);
  }
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && view === 'play' && st && !st.cleared && !st.gameOver) {
      paused = !paused;
      overlayPause.classList.toggle('hidden', !paused);
      render();
    } else if (e.key === ' ' && view === 'play') {
      e.preventDefault();
      fire(aimAngle);
    }
  });

  /* ───────────────────────── 프레임 ───────────────────────── */
  var lastTs = 0;

  function frame(ts) {
    var dt = lastTs ? Math.min(0.06, (ts - lastTs) / 1000) : 0;
    lastTs = ts;

    if (fly && view === 'play') {
      fly.t += dt;
      var speed = 66;
      fly.dist = Math.min(fly.total, fly.dist + speed * dt);
      if (fly.dist >= fly.total) finishFlight();
    }
    updateFx(dt);
    render();
    requestAnimationFrame(frame);
  }

  /* ───────────────────────── 시작 ───────────────────────── */
  loadSave();
  applyMute();
  updateHome();
  showScreen('home');
  resize();
  requestAnimationFrame(frame);

  /* ───────────────────────── 테스트 훅 ───────────────────────── */
  window.BUBBLE_TEST = {
    start: function (mode, stage, seed) {
      if (mode === 'arcade') {
        st = C.newState({ mode: 'arcade', stage: 1, seed: seed === undefined ? 4242 : seed });
      } else {
        st = C.newState({ mode: 'stage', stage: stage || 1, seed: seed === undefined ? 2026 : seed });
      }
      beginPlay();
      return !!st;
    },
    home: goHome,
    openStages: openStages,
    snapshot: function () { return st ? C.snapshot(st) : null; },
    state: function () { return st; },
    aim: function (angle) { return st ? C.computePath(st, C.clampAngle(angle)) : null; },
    shot: function (angle) {
      if (!st) return null;
      var path = C.computePath(st, C.clampAngle(angle));
      var res = C.resolveShot(st, path);
      updateHud();
      updateDock();
      render();
      if (st.cleared) setTimeout(onStageClear, 30);
      else if (st.gameOver) setTimeout(onGameOver, 30);
      return res;
    },
    fire: function (angle) { fire(angle); return true; },
    finish: function () { if (fly) { fly.dist = fly.total; finishFlight(); } },
    load: function (spec) {
      st = C.stateFromSpec(spec);
      fx.length = 0;
      fly = null;
      paused = false;
      showScreen('play');
      overlayResult.classList.add('hidden');
      updateHud();
      updateDock();
      resize();
      return true;
    },
    setCurrent: function (v) { if (st) { st.current = v; updateDock(); render(); } },
    pilot: function (rc) { if (st) { st.current = rc[0]; st.next = rc[1]; updateDock(); } },
    petCells: function () { return st ? C.petCells(st) : []; },
    layout: function () {
      var hud = document.getElementById('hud').getBoundingClientRect();
      var wrap = stageWrap.getBoundingClientRect();
      var cv = canvas.getBoundingClientRect();
      var dock = document.getElementById('dock').getBoundingClientRect();
      return {
        view: view, scale: scale,
        hud: { top: hud.top, bottom: hud.bottom, left: hud.left, right: hud.right, w: hud.width, h: hud.height },
        wrap: { top: wrap.top, bottom: wrap.bottom, left: wrap.left, right: wrap.right, w: wrap.width, h: wrap.height },
        canvas: { top: cv.top, bottom: cv.bottom, left: cv.left, right: cv.right, w: cv.width, h: cv.height },
        dock: { top: dock.top, bottom: dock.bottom, left: dock.left, right: dock.right, w: dock.width, h: dock.height },
        viewport: { w: window.innerWidth, h: window.innerHeight },
        canvasInsideWrap: cv.top >= wrap.top - 1 && cv.bottom <= wrap.bottom + 1 &&
          cv.left >= wrap.left - 1 && cv.right <= wrap.right + 1,
        canvasInsideView: cv.top >= -1 && cv.bottom <= window.innerHeight + 1 &&
          cv.left >= -1 && cv.right <= window.innerWidth + 1,
        gapHud: cv.top - hud.bottom,
        gapDock: dock.top - cv.bottom
      };
    },
    cellPoint: function (r, c) {
      var p = C.center(r, c);
      var rc = canvas.getBoundingClientRect();
      return { x: rc.left + screenX(p.x), y: rc.top + screenY(p.y) };
    },
    shooterPoint: function () {
      var rc = canvas.getBoundingClientRect();
      return { x: rc.left + screenX(C.W / 2), y: rc.top + screenY(C.SHOOTER_Y) };
    },
    canvasRect: function () {
      var rc = canvas.getBoundingClientRect();
      return { left: rc.left, top: rc.top, width: rc.width, height: rc.height };
    },
    domCount: function (sel) { return document.querySelectorAll(sel).length; },
    ui: function () {
      return {
        title: hudTitle.textContent, score: hudScore.textContent,
        goalChick: goalChick.textContent, goalStar: goalStar.textContent,
        shots: goalShots.textContent, rainbow: cntRainbow.textContent, bomb: cntBomb.textContent,
        next: st ? st.next : null, current: st ? st.current : null,
        resultVisible: !overlayResult.classList.contains('hidden'),
        resultTitle: resultTitle.textContent, resultDesc: resultDesc.textContent,
        homeVisible: !screenHome.classList.contains('hidden'),
        stagesVisible: !screenStages.classList.contains('hidden'),
        mute: save.mute, unlocked: save.unlocked, arcadeBest: save.arcadeBest
      };
    },
    save: function () { return JSON.parse(JSON.stringify(save)); },
    clearSave: function () {
      save = { unlocked: 1, stages: {}, arcadeBest: 0, mute: false, seenHint: true };
      persist(); updateHome();
      return true;
    }
  };
})();
