/* ==========================================================================
   따끈따끈 붕어빵 타이쿤 · BUNG-EO TYCOON — 화면 · 입력 · 사운드
   core.js 의 상태만 그리고, 규칙은 절대 여기서 바꾸지 않는다.
   ========================================================================== */
(function () {
  "use strict";

  var C = window.BungeoCore;
  var T = C.TUNING;
  var KEY = "bungeo.tycoon.v1";
  var FONT = '"Apple SD Gothic Neo","Pretendard","Noto Sans KR","Malgun Gothic",system-ui,sans-serif';

  /* ----------------------------- 저장 ---------------------------------- */
  function loadSave() {
    var base = C.newSave();
    try {
      var raw = window.localStorage.getItem(KEY);
      if (!raw) return base;
      var d = JSON.parse(raw);
      if (!d || typeof d !== "object") return base;
      base.coins = Math.max(0, d.coins | 0);
      base.day = Math.max(1, d.day | 0);
      base.served = Math.max(0, d.served | 0);
      base.muted = !!d.muted;
      if (d.up) {
        for (var k in base.up) base.up[k] = Math.max(0, Math.min(C.UPGRADES[k].max, d.up[k] | 0));
      }
      if (d.best) {
        base.best.revenue = Math.max(0, d.best.revenue | 0);
        base.best.rush = Math.max(0, d.best.rush | 0);
      }
    } catch (e) { /* 손상된 저장값은 새로 시작 */ }
    return base;
  }

  var save = loadSave();

  function persist() {
    try { window.localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* 사파리 프라이빗 등 */ }
  }

  /* ----------------------------- DOM ----------------------------------- */
  var el = {
    home: document.getElementById("screen-home"),
    play: document.getElementById("screen-play"),
    stage: document.getElementById("stage"),
    canvas: document.getElementById("scene"),
    overlay: document.getElementById("overlay"),
    panel: document.getElementById("panel"),
    toast: document.getElementById("toast"),
    coins: document.getElementById("hud-coins"),
    mode: document.getElementById("hud-mode"),
    clock: document.getElementById("hud-clock"),
    meter: document.getElementById("hud-meter"),
    sub: document.getElementById("hud-sub"),
    hearts: document.getElementById("hud-hearts"),
    combo: document.getElementById("combo-chip"),
    fillRow: document.getElementById("fill-row"),
    hint: document.getElementById("hint"),
    stCoins: document.getElementById("st-coins"),
    stBest: document.getElementById("st-best"),
    stServed: document.getElementById("st-served"),
    dayLabel: document.getElementById("day-label"),
    rushBest: document.getElementById("rush-best"),
    upCount: document.getElementById("up-count"),
    sound: document.getElementById("btn-sound")
  };
  var ctx = el.canvas.getContext("2d");
  var backdrop = document.createElement("canvas");
  var bctx = backdrop.getContext("2d");

  /* ----------------------------- 상태 ---------------------------------- */
  var screen = "home";
  var run = null;
  var paused = false;
  var acc = 0;
  var last = 0;
  var timeNow = 0;
  var slotOf = {};
  var steam = [];
  var floats = [];
  var panelBack = null;
  var lastResult = null;
  var toastTimer = 0;
  var hintText = "";

  /* ----------------------------- 사운드 --------------------------------- */
  var AC = null;
  function actx() {
    if (!AC) {
      var K = window.AudioContext || window.webkitAudioContext;
      if (!K) return null;
      try { AC = new K(); } catch (e) { return null; }
    }
    if (AC.state === "suspended") { try { AC.resume(); } catch (e) {} }
    return AC;
  }
  function tone(freq, dur, type, vol, to, delay) {
    if (save.muted) return;
    var a = actx();
    if (!a) return;
    var t0 = a.currentTime + (delay || 0);
    var o = a.createOscillator();
    var g = a.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.06, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol, freq, delay, q) {
    if (save.muted) return;
    var a = actx();
    if (!a) return;
    var t0 = a.currentTime + (delay || 0);
    var len = Math.max(1, Math.floor(a.sampleRate * dur));
    var buf = a.createBuffer(1, len, a.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = a.createBufferSource();
    src.buffer = buf;
    var bp = a.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(freq || 1400, t0);
    bp.Q.value = q || 0.9;
    var g = a.createGain();
    g.gain.setValueAtTime(vol || 0.05, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp); bp.connect(g); g.connect(a.destination);
    src.start(t0);
  }
  var sfx = {
    pour: function () { noise(0.22, 0.05, 900, 0, 0.7); tone(220, 0.1, "sine", 0.03, 160); },
    flip: function () { noise(0.09, 0.06, 2400, 0, 1.4); tone(320, 0.08, "triangle", 0.04, 180); },
    done: function () { tone(880, 0.12, "sine", 0.05, 1180); tone(1320, 0.14, "sine", 0.035, 1320, 0.05); },
    gold: function () { tone(1046, 0.1, "sine", 0.055); tone(1318, 0.1, "sine", 0.05, null, 0.07); tone(1568, 0.16, "sine", 0.05, null, 0.14); },
    coin: function () { tone(1760, 0.06, "square", 0.028); tone(2093, 0.08, "square", 0.024, null, 0.05); },
    hiss: function () { noise(0.5, 0.07, 700, 0, 0.4); tone(180, 0.4, "sawtooth", 0.03, 70); },
    angry: function () { tone(300, 0.22, "sawtooth", 0.045, 120); },
    buy: function () { tone(660, 0.09, "triangle", 0.05); tone(990, 0.12, "triangle", 0.045, null, 0.09); tone(1320, 0.16, "triangle", 0.04, null, 0.18); },
    tap: function () { tone(520, 0.05, "sine", 0.03); }
  };

  /* --------------------------- 작은 도구 -------------------------------- */
  function rr(c, x, y, w, h, r) {
    var k = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + k, y);
    c.lineTo(x + w - k, y);
    c.quadraticCurveTo(x + w, y, x + w, y + k);
    c.lineTo(x + w, y + h - k);
    c.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
    c.lineTo(x + k, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - k);
    c.lineTo(x, y + k);
    c.quadraticCurveTo(x, y, x + k, y);
    c.closePath();
  }
  function hex(c) {
    return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  }
  function mix(a, b, k) {
    var A = hex(a), B = hex(b);
    return "rgb(" + Math.round(A[0] + (B[0] - A[0]) * k) + "," +
      Math.round(A[1] + (B[1] - A[1]) * k) + "," +
      Math.round(A[2] + (B[2] - A[2]) * k) + ")";
  }
  function fmt(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  /* ------------------------------ 레이아웃 ------------------------------ */
  var lastW = 0, lastH = 0, lastMolds = -1;

  function layout() {
    var W = el.canvas.clientWidth || 1;
    var H = el.canvas.clientHeight || 1;
    var pad = Math.round(Math.max(10, Math.min(20, W * 0.034)));
    var custH = Math.min(186, Math.max(108, H * 0.27));
    var custTop = 2;
    var trayH = Math.min(88, Math.max(56, H * 0.13));
    var trayTop = H - trayH - 6;
    var awningY = custTop + custH + 4;
    var boardTop = awningY + 38;
    var area = { x: pad, y: boardTop, w: W - pad * 2, h: Math.max(60, trayTop - boardTop - 12) };
    var n = run ? run.molds.length : 4;
    var cols = n === 4 ? 2 : 3;
    var rows = Math.ceil(n / cols);
    var gap = Math.max(6, Math.min(10, W * 0.022));
    var cellW = (area.w - gap * (cols - 1)) / cols;
    var cellH = cellW / 1.66;
    if (rows * cellH + gap * (rows - 1) > area.h) {
      cellH = (area.h - gap * (rows - 1)) / rows;
      cellW = cellH * 1.66;
    }
    var gw = cellW * cols + gap * (cols - 1);
    var gh = cellH * rows + gap * (rows - 1);
    var gx = area.x + (area.w - gw) / 2;
    var gy = area.y + (area.h - gh) / 2;
    var cells = [];
    for (var i = 0; i < n; i++) {
      var r = Math.floor(i / cols), c = i % cols;
      var x = gx + c * (cellW + gap), y = gy + r * (cellH + gap);
      cells.push({ x: x, y: y, w: cellW, h: cellH, cx: x + cellW / 2, cy: y + cellH / 2 });
    }
    var tray = { x: pad, y: trayTop, w: W - pad * 2, h: trayH };
    var tn = run ? C.trayCap(run) : 2;
    var inner = 12;
    var tgap = 6;
    var tcw = (tray.w - inner * 2 - tgap * (tn - 1)) / tn;
    var trayCells = [];
    for (i = 0; i < tn; i++) {
      var tx = tray.x + inner + i * (tcw + tgap);
      trayCells.push({ x: tx, y: tray.y + 16, w: tcw, h: trayH - 26, cx: tx + tcw / 2, cy: tray.y + 16 + (trayH - 26) / 2 });
    }
    var slots = [];
    for (i = 0; i < 3; i++) slots.push({ x: (W * i) / 3, w: W / 3, cx: (W * (i + 0.5)) / 3 });
    return {
      W: W, H: H, pad: pad, custTop: custTop, custH: custH, awningY: awningY,
      boardTop: boardTop, area: area, cells: cells, grid: { x: gx, y: gy, w: gw, h: gh },
      cellW: cellW, cellH: cellH, tray: tray, trayCells: trayCells, slots: slots,
      trayTop: trayTop, trayH: trayH
    };
  }

  function resize() {
    var dpr = Math.min(3, window.devicePixelRatio || 1);
    var w = el.canvas.clientWidth, h = el.canvas.clientHeight;
    if (!w || !h) return;
    el.canvas.width = Math.round(w * dpr);
    el.canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    backdrop.width = Math.round(w * dpr);
    backdrop.height = Math.round(h * dpr);
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildBackdrop();
  }

  /* --------------------------- 배경(캐시) ------------------------------- */
  function buildBackdrop() {
    var L = layout();
    var W = L.W, H = L.H;
    var c = bctx;
    c.clearRect(0, 0, W, H);

    var sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#ffeecf");
    sky.addColorStop(0.34, "#ffdfb4");
    sky.addColorStop(0.68, "#ffcf9f");
    sky.addColorStop(1, "#f7bd8c");
    c.fillStyle = sky;
    c.fillRect(0, 0, W, H);

    // 해
    var sx = W * 0.82, sy = H * 0.115;
    var glow = c.createRadialGradient(sx, sy, 4, sx, sy, W * 0.42);
    glow.addColorStop(0, "rgba(255,231,178,0.95)");
    glow.addColorStop(0.35, "rgba(255,196,120,0.45)");
    glow.addColorStop(1, "rgba(255,196,120,0)");
    c.fillStyle = glow;
    c.fillRect(0, 0, W, H);
    c.fillStyle = "#ffd087";
    c.beginPath(); c.arc(sx, sy, Math.min(30, W * 0.075), 0, Math.PI * 2); c.fill();

    // 구름
    c.fillStyle = "rgba(255,250,238,0.75)";
    cloud(c, W * 0.16, H * 0.115, W * 0.13);
    cloud(c, W * 0.55, H * 0.075, W * 0.09);

    // 보케 (따뜻한 빛망울)
    c.save();
    for (var bi = 0; bi < 9; bi++) {
      var bxp = (bi * 137 + 40) % W;
      var byp = 14 + ((bi * 83) % Math.max(40, L.awningY * 0.6));
      c.globalAlpha = 0.13 + (bi % 3) * 0.05;
      c.fillStyle = "#fff6d8";
      c.beginPath();
      c.arc(bxp, byp, 3.5 + (bi % 4) * 2.4, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();

    // 먼 산
    var horizon = L.awningY - 2;
    c.fillStyle = "#eeb097";
    c.beginPath();
    c.moveTo(0, horizon);
    c.quadraticCurveTo(W * 0.16, horizon - H * 0.075, W * 0.34, horizon - H * 0.012);
    c.quadraticCurveTo(W * 0.5, horizon - H * 0.055, W * 0.66, horizon - H * 0.008);
    c.quadraticCurveTo(W * 0.84, horizon - H * 0.05, W, horizon - H * 0.01);
    c.lineTo(W, horizon + 8);
    c.lineTo(0, horizon + 8);
    c.closePath();
    c.fill();

    // 전구 줄
    drawLights(c, W, L);

    // 어닝
    var ay = L.awningY;
    var stripe = 34;
    c.save();
    c.beginPath();
    c.rect(0, ay, W, 34);
    c.clip();
    for (var i = 0; i * stripe < W + stripe; i++) {
      c.fillStyle = i % 2 ? "#fff3dc" : "#e05840";
      c.fillRect(i * stripe, ay, stripe, 30);
    }
    c.restore();
    c.fillStyle = "rgba(120,60,30,0.12)";
    c.fillRect(0, ay + 26, W, 4);
    // 물결 끝
    c.fillStyle = "#fff3dc";
    for (var x = 0; x <= W + 20; x += 26) {
      c.beginPath(); c.arc(x, ay + 30, 13, 0, Math.PI); c.fill();
    }
    c.fillStyle = "rgba(160,90,45,0.18)";
    c.fillRect(0, ay + 38, W, 3);

    // 카트 몸체
    var cy0 = ay + 40;
    var wood = c.createLinearGradient(0, cy0, 0, H);
    wood.addColorStop(0, "#c98a55");
    wood.addColorStop(0.4, "#b9713f");
    wood.addColorStop(1, "#8f5127");
    c.fillStyle = wood;
    c.fillRect(0, cy0, W, H - cy0);
    c.strokeStyle = "rgba(94,48,20,0.22)";
    c.lineWidth = 1.5;
    for (var px = W * 0.08; px < W; px += W * 0.14) {
      c.beginPath(); c.moveTo(px, cy0 + 6); c.lineTo(px, H); c.stroke();
    }
    c.fillStyle = "rgba(255,236,204,0.28)";
    c.fillRect(0, cy0, W, 5);

    // 왼쪽 간판
    c.save();
    var bw = Math.min(112, W * 0.31), bh = 26;
    var bx = 10, by = cy0 + 8;
    rr(c, bx, by, bw, bh, 8);
    c.fillStyle = "#fff8e8";
    c.fill();
    c.lineWidth = 2.4;
    c.strokeStyle = "#a9671f";
    c.stroke();
    c.fillStyle = "#8a4529";
    c.font = "900 " + Math.round(bh * 0.52) + "px " + FONT;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("붕어빵", bx + bw / 2, by + bh / 2 + 1);
    c.restore();
  }

  function cloud(c, x, y, r) {
    c.beginPath();
    c.arc(x, y, r * 0.55, 0, Math.PI * 2);
    c.arc(x + r * 0.6, y - r * 0.18, r * 0.42, 0, Math.PI * 2);
    c.arc(x - r * 0.55, y + r * 0.05, r * 0.36, 0, Math.PI * 2);
    c.arc(x + r * 0.18, y + r * 0.2, r * 0.4, 0, Math.PI * 2);
    c.fill();
  }

  function drawLights(c, W, L) {
    c.save();
    c.strokeStyle = "rgba(122,72,36,0.45)";
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(0, L.awningY - L.custH * 0.98);
    c.quadraticCurveTo(W * 0.5, L.awningY - L.custH * 0.72, W, L.awningY - L.custH * 0.95);
    c.stroke();
    var n = 7;
    for (var i = 1; i < n; i++) {
      var t = i / n;
      var x = W * t;
      var y = L.awningY - L.custH * 0.95 + (L.custH * 0.19) * Math.sin(Math.PI * t) - L.custH * 0.02;
      var g = c.createRadialGradient(x, y, 0, x, y, 13);
      g.addColorStop(0, "rgba(255,236,176,0.95)");
      g.addColorStop(0.45, "rgba(255,196,110,0.4)");
      g.addColorStop(1, "rgba(255,196,110,0)");
      c.fillStyle = g;
      c.beginPath(); c.arc(x, y, 13, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#fff2c8";
      c.beginPath(); c.arc(x, y + 2, 3.1, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  /* ------------------------------ 그림 ---------------------------------- */
  function draw(now) {
    var L = layout();
    ctx.clearRect(0, 0, L.W, L.H);
    ctx.drawImage(backdrop, 0, 0, L.W, L.H);
    if (!run) return;
    drawCustomers(L, now);
    drawGriddle(L, now);
    drawMenuBoard(L);
    drawTray(L, now);
    drawSteam(L);
    drawFloats();
  }

  function drawMenuBoard(L) {
    if (!run) return;
    var top = L.grid.y + L.grid.h + 14;
    var bottom = L.tray.y - 10;
    if (bottom - top < 52) return;
    var h = Math.min(56, bottom - top);
    var w = Math.min(186, L.W * 0.54);
    var x = (L.W - w) / 2;
    var y = bottom - h;
    ctx.save();
    rr(ctx, x, y, w, h, 10);
    ctx.fillStyle = "rgba(62,40,24,0.82)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,214,160,0.3)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,214,160,0.55)";
    ctx.beginPath();
    ctx.arc(L.W / 2, y + 5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffe9c2";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = "800 9.5px " + FONT;
    ctx.fillText("오늘의 메뉴", x + 11, y + 7);
    var items = [["팥", "pat"], ["크림", "cream"]];
    if (run.up.pizza > 0) items.push(["피자", "pizza"]);
    var colW = (w - 22) / items.length;
    for (var i = 0; i < items.length; i++) {
      var cx0 = x + 11 + i * colW;
      ctx.fillStyle = "#fff6e2";
      ctx.font = "900 11px " + FONT;
      ctx.fillText(items[i][0], cx0, y + 23);
      ctx.fillStyle = "#ffd591";
      ctx.font = "800 10px " + FONT;
      ctx.fillText(fmt(C.unitPrice(items[i][1], run.up)) + "원", cx0, y + 38);
    }
    ctx.restore();
  }

  function moldColors(m) {
    var B = T.bake;
    if (m.burnt) return { body: "#6b4526", edge: "#2c1a0f", hi: "#8a6242" };
    if (m.cook < B.ready) {
      var k = Math.min(1, m.cook / B.ready);
      return { body: mix("#fbeecd", "#f2d79a", k), edge: mix("#e3c48c", "#d5a75e", k), hi: "#fffdf0" };
    }
    if (m.cook <= B.perfect) return { body: "#eeb152", edge: "#bd7826", hi: "#ffe7b4" };
    var k2 = Math.min(1, (m.cook - B.perfect) / (B.burn - B.perfect));
    return { body: mix("#e2a03f", "#6f4322", k2), edge: mix("#a9671f", "#3f2416", k2), hi: "#f9ce93" };
  }

  function fishShape(c, cx, cy, w, h, flip, fill, edge, lineW) {
    var u = Math.min(w, h / 0.56);
    var d = flip ? -1 : 1;
    var y0 = cy + 0.04 * u;
    function X(v) { return cx + v * u * d; }
    function Y(v) { return y0 + v * u; }
    c.beginPath();
    c.moveTo(X(-0.48), Y(0));
    c.bezierCurveTo(X(-0.48), Y(-0.16), X(-0.34), Y(-0.23), X(-0.14), Y(-0.23));
    c.bezierCurveTo(X(0.02), Y(-0.23), X(0.15), Y(-0.14), X(0.24), Y(-0.09));
    c.lineTo(X(0.24), Y(0.09));
    c.bezierCurveTo(X(0.15), Y(0.14), X(0.02), Y(0.23), X(-0.14), Y(0.23));
    c.bezierCurveTo(X(-0.34), Y(0.23), X(-0.48), Y(0.16), X(-0.48), Y(0));
    c.closePath();
    c.moveTo(X(0.23), Y(-0.16));
    c.lineTo(X(0.47), Y(0));
    c.lineTo(X(0.23), Y(0.16));
    c.closePath();
    c.moveTo(X(-0.02), Y(-0.22));
    c.quadraticCurveTo(X(0.04), Y(-0.31), X(0.14), Y(-0.2));
    c.closePath();
    if (fill) {
      var g = c.createLinearGradient(cx, Y(-0.23), cx, Y(0.23));
      g.addColorStop(0, fill.hi || fill.body);
      g.addColorStop(0.3, fill.body);
      g.addColorStop(1, fill.edge);
      c.fillStyle = g;
      c.fill();
    }
    if (edge) {
      c.strokeStyle = edge;
      c.lineWidth = lineW || 1.4;
      c.stroke();
    }
  }

  function drawGriddle(L, now) {
    var g = L.grid;
    var px = g.x - 13, py = g.y - 15, pw = g.w + 26, ph = g.h + 26;
    ctx.save();
    rr(ctx, px, py, pw, ph, 18);
    var iron = ctx.createLinearGradient(0, py, 0, py + ph);
    iron.addColorStop(0, "#5b4636");
    iron.addColorStop(0.35, "#463327");
    iron.addColorStop(1, "#33241b");
    ctx.fillStyle = iron;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(35,22,14,0.85)";
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,214,160,0.22)";
    ctx.lineWidth = 1.4;
    rr(ctx, px + 4, py + 4, pw - 8, ph - 8, 14);
    ctx.stroke();
    ctx.restore();

    for (var i = 0; i < L.cells.length; i++) {
      drawMold(L, i, L.cells[i], now, i < (L.cells.length === 4 ? 2 : 3));
    }
  }

  function drawMold(L, i, cell, now, rowTop) {
    var m = run.molds[i];
    var B = T.bake;
    var flip = m ? m.side === 1 : false;
    var d = flip ? -1 : 1;
    var u = Math.min(cell.w * 0.92, (cell.h * 0.9) / 0.56);
    var X = function (v) { return cell.cx + v * u * d; };
    var Y = function (v) { return cell.cy + 0.04 * u + v * u; };
    ctx.save();
    // 웰(홈)
    rr(ctx, cell.x, cell.y, cell.w, cell.h, Math.min(15, cell.h * 0.17));
    var wg = ctx.createLinearGradient(0, cell.y, 0, cell.y + cell.h);
    wg.addColorStop(0, "#452f21");
    wg.addColorStop(0.5, "#37261b");
    wg.addColorStop(1, "#2b1d14");
    ctx.fillStyle = wg;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,206,152,0.15)";
    ctx.lineWidth = 1.3;
    ctx.stroke();

    if (!m) {
      // 빈 틀: 점선 실루엣 + 안내
      ctx.save();
      ctx.globalAlpha = 0.34;
      ctx.setLineDash([6, 6]);
      fishShape(ctx, cell.cx, cell.cy, cell.w * 0.92, cell.h * 0.9, false, null, "rgba(255,224,182,0.75)", 1.8);
      ctx.restore();
      var pulse = 0.5 + Math.sin(now / 460 + i) * 0.16;
      ctx.globalAlpha = pulse;
      ctx.fillStyle = "#ffd9a0";
      ctx.font = "900 " + Math.round(Math.min(20, cell.h * 0.3)) + "px " + FONT;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("+", cell.cx, cell.cy + 1);
      ctx.globalAlpha = 1;
      ctx.restore();
      return;
    }

    var col = moldColors(m);

    // 완성 구간 광택
    if (!m.burnt && m.cook >= B.ready && m.cook <= B.perfect) {
      ctx.save();
      var gl = ctx.createRadialGradient(cell.cx, cell.cy, 2, cell.cx, cell.cy, cell.w * 0.52);
      gl.addColorStop(0, "rgba(255,228,160,0.42)");
      gl.addColorStop(1, "rgba(255,228,160,0)");
      ctx.fillStyle = gl;
      ctx.fillRect(cell.x, cell.y, cell.w, cell.h);
      ctx.restore();
    }

    fishShape(ctx, cell.cx, cell.cy, u, u, flip, col, col.edge, 1.9);

    // 눈 · 아가미 · 비늘
    var by = Y(0);
    ctx.fillStyle = m.burnt ? "#1a100a" : "#5b3418";
    ctx.beginPath();
    ctx.arc(X(-0.28), Y(-0.05), Math.max(1.4, u * 0.03), 0, Math.PI * 2);
    ctx.fill();
    if (!m.burnt) {
      ctx.fillStyle = "rgba(255,250,235,0.85)";
      ctx.beginPath();
      ctx.arc(X(-0.288), Y(-0.065), Math.max(0.6, u * 0.011), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = m.burnt ? "rgba(20,10,6,0.45)" : "rgba(122,66,24,0.3)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(X(-0.14), Y(-0.2));
    ctx.quadraticCurveTo(X(-0.04), by, X(-0.14), Y(0.2));
    ctx.stroke();
    if (!m.burnt) {
      for (var s = 0; s < 2; s++) {
        ctx.beginPath();
        ctx.arc(X(0.02 + s * 0.11), by + 1, u * 0.13, -0.9, 0.9);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = "rgba(15,8,5,0.45)";
      ctx.beginPath();
      ctx.ellipse(X(0.08), Y(0.06), u * 0.11, u * 0.07, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 조리 게이지
    var bw = cell.w - 22, bx2 = cell.x + 11, by = cell.y + cell.h - 7;
    ctx.fillStyle = "rgba(18,10,6,0.7)";
    rr(ctx, bx2, by, bw, 3.2, 2);
    ctx.fill();
    var prog = Math.min(1, m.cook / B.burn);
    var gc = m.burnt ? "#5a422f" : (m.cook >= B.ready && m.cook <= B.perfect ? "#7fc08c" : (m.cook > B.perfect ? "#e2725b" : "#ffcf7a"));
    ctx.fillStyle = gc;
    rr(ctx, bx2, by, Math.max(2, bw * prog), 3.2, 2);
    ctx.fill();

    // 준비 완료 칩
    var text = m.burnt ? "치우기" : (m.side === 0 ? "뒤집기" : "꺼내기");
    var bg = m.burnt ? "#6b4227" : (m.side === 0 ? "#e58a2c" : "#4f9e6a");
    var show = m.burnt || m.cook >= B.ready;
    if (show) {
      var pl = 0.86 + Math.sin(now / 180) * 0.14;
      ctx.globalAlpha = pl;
      ctx.font = "900 12px " + FONT;
      var tw = ctx.measureText(text).width + 18;
      var chipH = 19;
      var chipY = rowTop ? cell.y - chipH - 4 : cell.y + 4;
      if (chipY < 1) chipY = cell.y + 3;
      rr(ctx, cell.cx - tw / 2, chipY, tw, chipH, 9.5);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.fillStyle = "#fffaf0";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, cell.cx, chipY + chipH / 2 + 0.5);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawTray(L, now) {
    var t = L.tray;
    ctx.save();
    rr(ctx, t.x, t.y, t.w, t.h, 16);
    var wood = ctx.createLinearGradient(0, t.y, 0, t.y + t.h);
    wood.addColorStop(0, "#8d5227");
    wood.addColorStop(1, "#6e3c1b");
    ctx.fillStyle = wood;
    ctx.fill();
    ctx.strokeStyle = "rgba(50,28,12,0.7)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,226,180,0.55)";
    ctx.font = "800 10px " + FONT;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("보온 트레이", t.x + 12, t.y + 3);

    for (var i = 0; i < L.trayCells.length; i++) {
      var cell = L.trayCells[i];
      rr(ctx, cell.x, cell.y, cell.w, cell.h, 10);
      ctx.fillStyle = "rgba(58,36,18,0.34)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,214,160,0.22)";
      ctx.lineWidth = 1;
      ctx.stroke();
      var it = run.tray[i];
      if (!it) {
        ctx.strokeStyle = "rgba(255,214,160,0.28)";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 4]);
        rr(ctx, cell.x + 7, cell.y + 7, cell.w - 14, cell.h - 14, 7);
        ctx.stroke();
        ctx.setLineDash([]);
        continue;
      }
      var fill = C.filling(it.f);
      var cw = Math.min(cell.w * 0.96, 52), chh = Math.min(cell.h * 0.86, 34);
      fishShape(ctx, cell.cx, cell.cy, cw, chh, false,
        { body: it.gold ? "#f6c96e" : "#e8b45c", edge: it.gold ? "#c98a1f" : "#b5772a", hi: "#ffeec0" },
        it.gold ? "#c98a1f" : "#a96a24", 1.5);
      // 속 재료 점
      ctx.fillStyle = fill.main;
      ctx.beginPath();
      ctx.arc(cell.cx - cw * 0.06, cell.cy + chh * 0.04, Math.max(1.5, cw * 0.045), 0, Math.PI * 2);
      ctx.fill();
      if (it.gold) {
        var sp = 0.6 + Math.sin(now / 220 + i) * 0.4;
        ctx.save();
        ctx.globalAlpha = sp;
        ctx.fillStyle = "#fff6d0";
        star(ctx, cell.cx + cw * 0.3, cell.cy - chh * 0.3, 4.5);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function star(c, x, y, r) {
    c.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = (Math.PI / 4) * i - Math.PI / 2;
      var rad = i % 2 ? r * 0.42 : r;
      c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    c.closePath();
  }

  /* ---------------------------- 손님 그리기 ------------------------------ */
  var LOOKS = [
    { body: "#8fb8c9", hair: "#4b3628", skin: "#ffe2c6" },
    { body: "#e8a4a0", hair: "#2f2a35", skin: "#ffe0c8" },
    { body: "#a9c99a", hair: "#6b4a2f", skin: "#ffdfc0" },
    { body: "#c7b3e0", hair: "#3b2b25", skin: "#ffe6ce" },
    { body: "#f0c07a", hair: "#5a3a26", skin: "#ffe3c4" },
    { body: "#9fc7e8", hair: "#3a2f2a", skin: "#ffe0c6" }
  ];

  function drawCustomers(L, now) {
    var present = {};
    var i;
    for (i = 0; i < run.customers.length; i++) present[run.customers[i].id] = 1;
    for (var k in slotOf) {
      if (!present[k]) delete slotOf[k];
    }
    for (i = 0; i < run.customers.length; i++) {
      var c = run.customers[i];
      var slot = slotOf[c.id];
      if (slot === undefined) {
        var used = {};
        for (var kk in slotOf) used[slotOf[kk]] = 1;
        for (var s = 0; s < 3; s++) {
          if (!used[s]) { slot = s; break; }
        }
        if (slot === undefined) slot = i % 3;
        slotOf[c.id] = slot;
      }
      var sl = L.slots[slot];
      var baseY = L.awningY - 10;
      var bob = Math.sin(now / 620 + c.id * 1.7) * 1.8;
      var angry = c.phase === "angry";
      var happy = c.phase === "happy";
      var cx = sl.cx + (angry ? Math.sin(now / 90) * 2.2 : 0);

      // 그림자
      ctx.save();
      ctx.fillStyle = "rgba(120,66,32,0.16)";
      ctx.beginPath();
      ctx.ellipse(cx, baseY + 3, sl.w * 0.2, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // 몸통
      var look = LOOKS[c.look % LOOKS.length];
      var bodyW = Math.min(sl.w * 0.46, 62), bodyH = 44;
      var bodyTop = baseY - bodyH + bob;
      ctx.fillStyle = look.body;
      rr(ctx, cx - bodyW / 2, bodyTop, bodyW, bodyH + 4, 16);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.34)";
      rr(ctx, cx - bodyW / 2 + 4, bodyTop + 5, bodyW - 8, 8, 4);
      ctx.fill();

      // 팔
      ctx.fillStyle = look.skin;
      ctx.beginPath();
      ctx.arc(cx - bodyW / 2 + 2.5, bodyTop + bodyH * 0.66, Math.min(5.5, bodyW * 0.11), 0, Math.PI * 2);
      ctx.arc(cx + bodyW / 2 - 2.5, bodyTop + bodyH * 0.66, Math.min(5.5, bodyW * 0.11), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(90,52,24,0.22)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - bodyW * 0.2, bodyTop + bodyH * 0.72);
      ctx.quadraticCurveTo(cx, bodyTop + bodyH * 0.84, cx + bodyW * 0.2, bodyTop + bodyH * 0.72);
      ctx.stroke();

      // 머리
      var hr = Math.min(18, sl.w * 0.145);
      var hy = bodyTop - hr * 0.62;
      ctx.fillStyle = look.skin;
      ctx.beginPath();
      ctx.arc(cx, hy, hr, 0, Math.PI * 2);
      ctx.fill();
      // 머리카락
      ctx.fillStyle = look.hair;
      ctx.beginPath();
      ctx.arc(cx, hy - 1.5, hr * 1.01, Math.PI * 1.06, Math.PI * 1.94);
      ctx.quadraticCurveTo(cx + hr * 0.5, hy - hr * 0.2, cx + hr * 0.2, hy - hr * 0.55);
      ctx.quadraticCurveTo(cx - hr * 0.2, hy - hr * 0.9, cx - hr * 0.75, hy - hr * 0.35);
      ctx.closePath();
      ctx.fill();

      // 얼굴
      var blink = ((now / 1000 + c.id * 0.7) % 3.4) < 0.12;
      ctx.fillStyle = "#4a2f1d";
      if (blink || angry) {
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = "#4a2f1d";
        ctx.beginPath();
        ctx.moveTo(cx - hr * 0.42, hy + 1);
        ctx.lineTo(cx - hr * 0.16, hy + (angry ? 2.4 : 1));
        ctx.moveTo(cx + hr * 0.16, hy + (angry ? 2.4 : 1));
        ctx.lineTo(cx + hr * 0.42, hy + 1);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(cx - hr * 0.3, hy + 1, 1.9, 0, Math.PI * 2);
        ctx.arc(cx + hr * 0.3, hy + 1, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "rgba(238,132,116,0.45)";
      ctx.beginPath();
      ctx.arc(cx - hr * 0.55, hy + hr * 0.42, 2.6, 0, Math.PI * 2);
      ctx.arc(cx + hr * 0.55, hy + hr * 0.42, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#a3462e";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (angry) {
        ctx.arc(cx, hy + hr * 0.62, 3.2, Math.PI * 1.15, Math.PI * 1.85);
      } else {
        ctx.arc(cx, hy + hr * 0.3, 3.4, 0.25, Math.PI - 0.25);
      }
      ctx.stroke();
      ctx.restore();

      // 말풍선
      if (c.phase === "wait") drawBubble(L, c, cx, bodyTop - hr * 2.3, sl.w, now);
      else drawMood(c, cx, bodyTop - hr * 2.3, sl.w, now);
    }
  }

  function drawBubble(L, c, cx, bottomY, slotW, now) {
    var chips = [];
    for (var f = 0; f < C.FILLINGS.length; f++) {
      var fd = C.FILLINGS[f];
      var n = c.left[fd.id] || 0;
      if (n > 0) chips.push({ f: fd, n: n });
    }
    var perRow = chips.length > 2 ? 2 : chips.length;
    var rows = Math.max(1, Math.ceil(chips.length / perRow));
    var bw = Math.min(slotW - 10, 132);
    var bh = 6 + rows * 19 + 13;
    var bx = cx - bw / 2;
    var by = Math.max(2, bottomY - bh - 8);
    if (by + bh > L.awningY - 10) by = Math.max(2, L.awningY - 10 - bh);

    ctx.save();
    // 꼬리
    ctx.fillStyle = "#fffaf0";
    ctx.beginPath();
    ctx.moveTo(cx - 7, by + bh - 1);
    ctx.lineTo(cx + 7, by + bh - 1);
    ctx.lineTo(cx + 1, by + bh + 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(190,132,74,0.55)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    rr(ctx, bx, by, bw, bh, 13);
    ctx.fillStyle = "#fffaf0";
    ctx.fill();
    ctx.strokeStyle = "rgba(190,132,74,0.55)";
    ctx.stroke();

    var chipW = (bw - 12) / Math.max(1, perRow);
    for (var i = 0; i < chips.length; i++) {
      var ch = chips[i];
      var row = Math.floor(i / perRow), col = i % perRow;
      var ccx = bx + 6 + chipW * (col + 0.5);
      var ccy = by + 13 + row * 19;
      // 미니 붕어빵
      fishShape(ctx, ccx - chipW * 0.2, ccy, 20, 11, false,
        { body: ch.f.light, edge: ch.f.dark, hi: "#fff6e0" }, ch.f.dark, 1);
      ctx.fillStyle = "#5b3418";
      ctx.font = "900 11px " + FONT;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("×" + ch.n, ccx - chipW * 0.05, ccy + 0.5);
    }

    // 인내심 게이지
    var ratio = Math.max(0, Math.min(1, c.patience / c.max));
    var gw = bw - 14, gx = bx + 7, gy = by + bh - 8;
    ctx.fillStyle = "#f0dcc0";
    rr(ctx, gx, gy, gw, 4, 2);
    ctx.fill();
    ctx.fillStyle = ratio > 0.5 ? "#7fc08c" : (ratio > 0.25 ? "#e8b53f" : "#e2725b");
    rr(ctx, gx, gy, Math.max(2, gw * ratio), 4, 2);
    ctx.fill();
    ctx.restore();
  }

  function drawMood(c, cx, bottomY, slotW, now) {
    var happy = c.phase === "happy";
    var bw = Math.min(slotW - 18, 104), bh = 30;
    var bx = cx - bw / 2, by = Math.max(2, bottomY - bh - 6);
    ctx.save();
    rr(ctx, bx, by, bw, bh, 12);
    ctx.fillStyle = happy ? "#fff4d8" : "#ffe6de";
    ctx.fill();
    ctx.strokeStyle = happy ? "rgba(200,150,60,0.5)" : "rgba(200,80,60,0.5)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = happy ? "#c9821f" : "#c0492f";
    ctx.font = "900 13px " + FONT;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(happy ? "맛있다!" : "흥!", cx, by + bh / 2 + 1);
    ctx.restore();
  }

  /* ---------------------------- 파티클 ---------------------------------- */
  function spawnSteam(L) {
    if (!run) return;
    for (var i = 0; i < run.molds.length; i++) {
      var m = run.molds[i];
      if (!m) continue;
      var cell = L.cells[i];
      var hot = m.burnt ? 3 : (m.cook > T.bake.ready * 0.3 ? 2 : 1);
      for (var k = 0; k < hot; k++) {
        if (Math.random() > 0.05) continue;
        steam.push({
          x: cell.cx + (Math.random() - 0.5) * cell.w * 0.42,
          y: cell.y - 2 + (Math.random() - 0.5) * cell.h * 0.08,
          r: 2.5 + Math.random() * 3.5,
          vy: -(16 + Math.random() * 16),
          vx: (Math.random() - 0.5) * 12,
          life: 0,
          max: m.burnt ? 1.7 : 1.1 + Math.random() * 0.5,
          dark: m.burnt
        });
      }
    }
  }

  function updateParticles(dt) {
    var i;
    for (i = steam.length - 1; i >= 0; i--) {
      var p = steam[i];
      p.life += dt;
      p.y += p.vy * dt;
      p.x += p.vx * dt + Math.sin(p.life * 3 + p.r) * 6 * dt;
      p.r += dt * 5;
      if (p.life > p.max) steam.splice(i, 1);
    }
    if (steam.length > 160) steam.splice(0, steam.length - 160);
    for (i = floats.length - 1; i >= 0; i--) {
      var f = floats[i];
      f.life += dt;
      f.y -= 34 * dt;
      if (f.life > 1.15) floats.splice(i, 1);
    }
  }

  function drawSteam(L) {
    ctx.save();
    for (var i = 0; i < steam.length; i++) {
      var p = steam[i];
      var a = Math.max(0, 1 - p.life / p.max);
      ctx.globalAlpha = a * (p.dark ? 0.34 : 0.4) * Math.min(1, p.life / 0.22);
      ctx.fillStyle = p.dark ? "#4a3a2e" : "#fffdf6";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function addFloat(x, y, text, color, size) {
    floats.push({ x: x, y: y, text: text, color: color || "#c9821f", life: 0, size: size || 15 });
  }

  function drawFloats() {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (var i = 0; i < floats.length; i++) {
      var f = floats[i];
      var a = Math.max(0, 1 - f.life / 1.15);
      ctx.globalAlpha = a;
      ctx.font = "900 " + f.size + "px " + FONT;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = "rgba(255,250,238,0.95)";
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.restore();
  }

  /* ------------------------------ HUD ----------------------------------- */
  function updateHud(force) {
    if (!run) return;
    el.coins.textContent = fmt(save.coins + run.revenue);
    if (run.mode === "day") {
      el.mode.textContent = "DAY " + run.day;
      var left = Math.max(0, Math.ceil(run.duration - run.time));
      el.clock.textContent = left + "초";
      var pct = Math.min(100, (run.revenue / run.target) * 100);
      el.meter.style.width = pct + "%";
      el.meter.parentNode.classList.toggle("is-done", run.revenue >= run.target);
      el.hearts.style.display = "none";
      setSub("<b>" + fmt(run.revenue) + "</b> / " + fmt(run.target) + " 원");
    } else {
      el.mode.textContent = "무한 러시";
      el.clock.textContent = Math.floor(run.time / 60) + ":" + String(Math.floor(run.time % 60)).padStart(2, "0");
      var pct2 = save.best.rush > 0 ? Math.min(100, (run.revenue / save.best.rush) * 100) : 0;
      el.meter.style.width = pct2 + "%";
      el.meter.parentNode.classList.toggle("is-done", false);
      el.hearts.style.display = "flex";
      setSub("<b>" + fmt(run.revenue) + "</b> 원 · 최고 " + fmt(save.best.rush) + "원");
    }
    // 하트
    if (run.mode === "rush") {
      var hs = "";
      for (var i = 0; i < T.rushHearts; i++) {
        hs += '<i class="' + (i < run.hearts ? "" : "is-dead") + '"></i>';
      }
      if (el.hearts.innerHTML !== hs) el.hearts.innerHTML = hs;
    }
    // 콤보
    if (run.combo >= 2) {
      el.combo.classList.add("is-on");
      el.combo.querySelector("b").textContent = "x" + run.combo;
    } else {
      el.combo.classList.remove("is-on");
    }
    // 힌트
    setHint(hintForRun());
  }

  function setSub(html) {
    if (el.sub._last === html) return;
    el.sub._last = html;
    el.sub.innerHTML = html;
  }

  function hintForRun() {
    if (!run) return "";
    if (run.phase !== "play") return "영업 종료";
    var ready = 0, done = [];
    for (var i = 0; i < run.molds.length; i++) {
      var m = run.molds[i];
      if (!m) continue;
      if (m.burnt) return "탄 붕어빵을 탭해서 치우세요!";
      if (m.cook >= T.bake.ready) { ready++; done.push(m.side === 0 ? "뒤집기" : "꺼내기"); }
    }
    if (ready > 0) return "지금! 틀을 탭해서 " + done[0] + " (" + ready + "개)";
    if (run.tray.length > 0) return "보온 트레이의 붕어빵을 탭해 손님에게 서빙!";
    return "틀을 탭해 반죽 붓기 · 노릇해지면 한 번 더!";
  }

  function setHint(text) {
    if (text === hintText) return;
    hintText = text;
    el.hint.textContent = text;
  }

  function toast(text) {
    el.toast.textContent = text;
    el.toast.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove("is-on"); }, 1500);
  }

  /* --------------------------- 조작 처리 -------------------------------- */
  function doTapMold(i, x, y) {
    if (!run) return;
    var cell = layout().cells[i];
    var cx = x !== undefined ? x : cell.cx;
    var cy = y !== undefined ? y : cell.cy;
    var res = C.tapMold(run, i);
    if (res === "pour") {
      sfx.pour();
      addFloat(cx, cy - 10, "지글", "#c9821f", 13);
      for (var k = 0; k < 5; k++) {
        steam.push({ x: cx + (Math.random() - 0.5) * 20, y: cy, r: 3 + Math.random() * 4, vy: -18, vx: (Math.random() - 0.5) * 14, life: 0, max: 0.8, dark: false });
      }
    } else if (res === "flip") {
      sfx.flip();
      addFloat(cx, cy - 14, "뒤집기!", "#a9671f", 13);
    } else if (res === "done") {
      sfx.done();
      addFloat(cx, cy - 16, "완성!", "#4f9e6a", 15);
    } else if (res === "gold") {
      sfx.gold();
      addFloat(cx, cy - 16, "황금!", "#d9971f", 17);
      toast("황금 붕어빵! 팁 +" + T.tipGold + "원");
    } else if (res === "trayfull") {
      toast("보온 트레이가 가득 찼어요");
      sfx.tap();
    } else if (res === "early") {
      sfx.tap();
      addFloat(cx, cy - 12, "아직", "#b3855b", 12);
    } else if (res === "discard") {
      sfx.hiss();
      addFloat(cx, cy - 10, "폐기", "#6b4227", 13);
    }
    updateHud();
  }

  function doTapTray(i, x, y) {
    if (!run) return;
    var res = C.tapTray(run, i);
    var cell = layout().trayCells[i];
    var cx = x !== undefined ? x : (cell ? cell.cx : 0);
    var cy = y !== undefined ? y : (cell ? cell.cy : 0);
    if (res.indexOf("serve:") === 0 || res.indexOf("gold:") === 0) {
      var gain = parseInt(res.split(":")[1], 10);
      var gold = res.indexOf("gold:") === 0;
      sfx.coin();
      addFloat(cx, cy - 18, "+" + fmt(gain), gold ? "#c9821f" : "#4f9e6a", gold ? 18 : 16);
      if (gold) sfx.gold();
    } else if (res === "nomatch") {
      toast("그 맛을 기다리는 손님이 없어요");
      sfx.tap();
    }
    updateHud();
  }

  function hitTest(x, y) {
    var L = layout();
    var i;
    for (i = 0; i < L.cells.length; i++) {
      var c = L.cells[i];
      if (x >= c.x - 3 && x <= c.x + c.w + 3 && y >= c.y - 3 && y <= c.y + c.h + 3) {
        return { type: "mold", i: i };
      }
    }
    for (i = 0; i < L.trayCells.length; i++) {
      var t = L.trayCells[i];
      if (x >= t.x - 3 && x <= t.x + t.w + 3 && y >= t.y - 3 && y <= t.y + t.h + 3) {
        return { type: "tray", i: i };
      }
    }
    return null;
  }

  el.canvas.addEventListener("pointerdown", function (e) {
    if (!run || run.phase !== "play" || paused) return;
    e.preventDefault();
    var rect = el.canvas.getBoundingClientRect();
    var x = e.clientX - rect.left, y = e.clientY - rect.top;
    var hit = hitTest(x, y);
    if (!hit) return;
    if (hit.type === "mold") doTapMold(hit.i, x, y);
    else doTapTray(hit.i, x, y);
  }, { passive: false });

  /* ------------------------------ 루프 ---------------------------------- */
  function stepCore() {
    var evs = C.step(run, T.step);
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.indexOf("burn:") === 0) {
        var idx = parseInt(e.split(":")[1], 10);
        var cell = layout().cells[idx];
        sfx.hiss();
        addFloat(cell.cx, cell.cy - 14, "탔어요", "#ffd0a8", 13);
      } else if (e.indexOf("angry:") === 0) {
        sfx.angry();
      } else if (e === "dayend" || e === "rushend") {
        setTimeout(openResult, 260);
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = last ? Math.min(0.12, (now - last) / 1000) : 0;
    last = now;
    timeNow = now / 1000;
    if (run && run.phase === "play" && !paused) {
      acc += dt;
      var guard = 0;
      while (acc >= T.step && guard < 40) {
        acc -= T.step;
        stepCore();
        guard++;
        if (run.phase !== "play" || paused) { acc = 0; break; }
      }
    }
    updateParticles(dt);
    if (screen === "play") {
      spawnSteam(layout());
      draw(now);
    }
    if (run && run.phase === "play" && !paused) updateHud();
  }

  /* ---------------------------- 화면 전환 -------------------------------- */
  function setScreen(name) {
    screen = name;
    el.home.classList.toggle("is-on", name === "home");
    el.play.classList.toggle("is-on", name === "play");
    if (name === "play") {
      requestAnimationFrame(function () { resize(); });
    }
    if (name === "home") updateHome();
  }

  function updateHome() {
    el.stCoins.textContent = fmt(save.coins);
    el.stBest.textContent = fmt(Math.max(save.best.revenue, save.best.rush));
    el.stServed.textContent = fmt(save.served);
    el.dayLabel.textContent = "DAY " + save.day + " · 목표 " + fmt(C.dayTarget(save.day)) + "원";
    el.rushBest.textContent = "최고 " + fmt(save.best.rush) + "원";
    var tiers = 0, maxT = 0;
    for (var k in C.UPGRADES) {
      tiers += save.up[k];
      maxT += C.UPGRADES[k].max;
    }
    el.upCount.textContent = tiers + " / " + maxT + " 완료";
    el.sound.classList.toggle("is-muted", save.muted);
  }

  function buildFillRow() {
    var html = "";
    for (var i = 0; i < C.FILLINGS.length; i++) {
      var f = C.FILLINGS[i];
      var locked = f.id === "pizza" && (!run || run.up.pizza < 1);
      html += '<button class="fill-btn' + (run && run.sel === f.id ? " is-sel" : "") +
        (locked ? " is-lock" : "") + '" data-fill="' + f.id + '">' +
        '<span class="dot" style="background:' + f.main + '"></span>' +
        '<span class="nm">' + f.short + '</span>' +
        '<span class="pr">' + (locked ? "잠금" : fmt(C.unitPrice(f.id, run ? run.up : save.up)) + "원") + '</span>' +
        '</button>';
    }
    el.fillRow.innerHTML = html;
  }

  el.fillRow.addEventListener("click", function (e) {
    var btn = e.target.closest ? e.target.closest("[data-fill]") : null;
    if (!btn || !run) return;
    var id = btn.getAttribute("data-fill");
    if (id === "pizza" && run.up.pizza < 1) {
      toast("업그레이드에서 피자맛을 해금하세요");
      return;
    }
    C.setFilling(run, id);
    sfx.tap();
    buildFillRow();
  });

  /* ------------------------------ 시작 ---------------------------------- */
  function startRun(mode, day) {
    closePanel(true);
    run = C.newRun({
      mode: mode,
      day: day || save.day,
      seed: (Date.now() & 0xFFFFFFFF) >>> 0,
      up: save.up
    });
    paused = false;
    acc = 0;
    last = 0;
    steam.length = 0;
    floats.length = 0;
    slotOf = {};
    lastResult = null;
    setScreen("play");
    buildFillRow();
    updateHud(true);
    resize();
    toast(mode === "rush" ? "손님이 끝없이 몰려옵니다!" : "영업 시작! 틀을 탭해 반죽을 부으세요");
  }

  /* ----------------------------- 오버레이 -------------------------------- */
  function openPanel(html) {
    el.panel.innerHTML = html;
    el.overlay.classList.remove("is-off");
    el.overlay.scrollTop = 0;
  }
  function closePanel(force) {
    el.overlay.classList.add("is-off");
    if (force) panelBack = null;
  }
  function openPause() {
    if (!run || run.phase !== "play") return;
    paused = true;
    openPanel(
      '<h2>잠시 멈춤</h2>' +
      '<p class="lead">붕어빵이 타지 않게 잠깐 쉬는 중이에요.</p>' +
      '<div class="result-rows">' +
      '<div class="result-row"><span>지금까지 매출</span><b>' + fmt(run.revenue) + '원</b></div>' +
      '<div class="result-row"><span>서빙한 붕어빵</span><b>' + run.served + '개</b></div>' +
      '<div class="result-row"><span>최고 콤보</span><b>x' + run.bestCombo + '</b></div>' +
      '</div>' +
      '<div class="panel-btns">' +
      '<button class="panel-btn" data-act="resume">이어하기</button>' +
      '<button class="panel-btn ghost" data-act="quit">영업 그만두기</button>' +
      '</div>' +
      '<p class="credit">청솔제이 · 붕어빵 타이쿤</p>'
    );
  }

  function openResult() {
    if (!run || run.phase !== "done") return;
    if (!run.settled) {
      var res = C.settle(save, run);
      if (!res) return;
      lastResult = res;
      persist();
      updateHome();
      sfx.buy();
    }
    if (!lastResult) return;
    renderResult(lastResult);
  }

  function renderResult(res) {
    var head, badge, extra = "";
    if (res.mode === "day") {
      head = res.clear ? "영업 성공!" : "조금 아쉬워요";
      badge = res.clear ? '<span class="badge-clear">목표 달성</span>' : '<span class="badge-fail">목표 미달</span>';
      extra = '<div class="result-row"><span>목표</span><b>' + fmt(res.target) + '원</b></div>' +
        (res.clear ? '<div class="result-row"><span>성공 보너스</span><b>+' + fmt(res.bonus) + '원</b></div>' : '');
    } else {
      head = "무한 러시 종료";
      badge = '<span class="badge-fail">영업 종료</span>';
      extra = '<div class="result-row"><span>최고 기록</span><b>' + fmt(save.best.rush) + '원</b></div>';
    }
    var buttons;
    if (res.mode === "day") {
      buttons = (res.clear
        ? '<button class="panel-btn" data-act="next">다음 영업 · DAY ' + save.day + '</button>'
        : '<button class="panel-btn" data-act="retry">다시 도전 · DAY ' + res.day + '</button>') +
        '<button class="panel-btn ghost" data-act="upgrade">가게 업그레이드</button>' +
        '<button class="panel-btn ghost" data-act="home">홈으로</button>';
    } else {
      buttons = '<button class="panel-btn" data-act="retry-rush">한 번 더</button>' +
        '<button class="panel-btn ghost" data-act="upgrade">가게 업그레이드</button>' +
        '<button class="panel-btn ghost" data-act="home">홈으로</button>';
    }
    openPanel(
      badge +
      '<h2>' + head + '</h2>' +
      '<p class="lead">' + (res.mode === "day" ? "오늘의 영업 정산" : "몰려든 손님을 얼마나 받았나요?") + '</p>' +
      '<div class="big-num">' + fmt(res.revenue) + '<small>원</small></div>' +
      '<div class="result-rows">' +
      '<div class="result-row"><span>서빙</span><b>' + res.served + '개</b></div>' +
      '<div class="result-row"><span>최고 콤보</span><b>x' + res.bestCombo + '</b></div>' +
      extra +
      '<div class="result-row"><span>보유 코인</span><b>' + fmt(save.coins) + '원</b></div>' +
      '</div>' +
      '<div class="panel-btns">' + buttons + '</div>'
    );
  }

  function openUpgrade() {
    var html = '<h2>가게 업그레이드</h2>' +
      '<p class="lead">번 코인으로 가게를 키워 보세요.</p>' +
      '<div class="coin-line"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.2" fill="#f7c34c" stroke="#c98a20" stroke-width="1.6"/><path d="M12 8.4v7.2M9.6 10.4h4.2a1.6 1.6 0 0 1 0 3.2H10" fill="none" stroke="#8a5714" stroke-width="1.5" stroke-linecap="round"/></svg>' +
      fmt(save.coins) + '원</div><div class="up-list">';
    var icons = { molds: "틀", heat: "불", tray: "선반", pizza: "피자", sign: "간판" };
    for (var k in C.UPGRADES) {
      var info = C.upgradeInfo(save, k);
      var desc = upDesc(k, info.tier);
      var btn = info.maxed
        ? '<button disabled>완료</button>'
        : '<button data-buy="' + k + '"' + (info.affordable ? "" : " disabled") + '>' + fmt(info.cost) + '원</button>';
      html += '<div class="up-card' + (info.maxed ? " is-maxed" : "") + '">' +
        '<div class="up-ico">' + icons[k] + '</div>' +
        '<div class="up-body"><div class="up-name">' + info.name + '</div>' +
        '<div class="up-desc">' + desc + '</div>' +
        '<div class="up-tier">LV ' + info.tier + ' / ' + info.max + '</div></div>' + btn + '</div>';
    }
    html += '</div><div class="panel-btns"><button class="panel-btn ghost" data-act="close-up">닫기</button></div>';
    openPanel(html);
  }

  function upDesc(key, tier) {
    var nxt = Math.min(tier, 2);
    if (key === "molds") return ["4구 틀 · 6구로 확장", "6구 틀 · 9구로 확장", "9구 풀 틀"][nxt];
    if (key === "heat") return ["기본 화력", "화력 +28% · 더 빨리 굽힘", "화력 +60% · 숯불급"][nxt];
    if (key === "tray") return ["보온 2칸", "보온 3칸", "보온 5칸"][nxt];
    if (key === "pizza") return ["피자맛 메뉴 해금 · 220원", "피자맛 판매 중", "피자맛 판매 중"][nxt];
    return ["기본 가격", "가격 +15%", "가격 +30%"][nxt];
  }

  function openHelp() {
    openPanel(
      '<h2>이렇게 해요</h2>' +
      '<p class="lead">붕어빵 포장마차, 3초면 손에 익어요.</p>' +
      '<div class="help-list">' +
      '<div class="help-item"><i>1</i><div><b>반죽 붓기</b> — 아래에서 맛을 고르고 빈 틀을 탭하세요.</div></div>' +
      '<div class="help-item"><i>2</i><div><b>뒤집기</b> — 앞면이 노릇해지면 <b>뒤집기</b> 표시가 떠요. 탭!</div></div>' +
      '<div class="help-item"><i>3</i><div><b>꺼내기</b> — 뒷면까지 익으면 탭해서 보온 트레이로!</div></div>' +
      '<div class="help-item"><i>4</i><div><b>서빙</b> — 트레이의 붕어빵을 탭하면 기다리는 손님에게 갑니다.</div></div>' +
      '<div class="help-item"><i>!</i><div>양면 모두 완벽한 타이밍이면 <b>황금 붕어빵</b> · 팁 보너스! 너무 오래 두면 타요.</div></div>' +
      '</div>' +
      '<div class="panel-btns"><button class="panel-btn" data-act="home">알겠어요</button></div>'
    );
  }

  el.overlay.addEventListener("click", function (e) {
    var btn = e.target.closest ? e.target.closest("[data-act],[data-buy]") : null;
    if (!btn) return;
    var act = btn.getAttribute("data-act");
    var buyKey = btn.getAttribute("data-buy");
    if (buyKey) {
      if (C.buy(save, buyKey)) {
        persist();
        sfx.buy();
        toast("업그레이드 완료!");
        if (run) {
          run.up[buyKey] = save.up[buyKey];
          if (buyKey === "molds") {
            var target = C.moldCap(run);
            while (run.molds.length < target) run.molds.push(null);
            buildBackdrop();
          }
        }
        buildFillRow();
        openUpgrade();
      } else {
        toast("코인이 부족해요");
      }
      return;
    }
    if (act === "resume") {
      paused = false;
      last = 0;
      closePanel(true);
      updateHud(true);
    } else if (act === "quit") {
      if (run && run.phase === "play") {
        run.phase = "done";
        run.settled = true;
        var partial = run.revenue;
        save.coins += partial;
        save.served += run.served;
        persist();
        updateHome();
      }
      paused = false;
      closePanel(true);
      setScreen("home");
    } else if (act === "next") {
      startRun("day", Math.min(save.day, run.day + 1));
    } else if (act === "retry") {
      startRun("day", lastResult ? lastResult.day : save.day);
    } else if (act === "retry-rush") {
      startRun("rush");
    } else if (act === "upgrade") {
      openUpgrade();
    } else if (act === "close-up") {
      if (run && run.phase === "done" && lastResult) openResult();
      else if (screen === "play" && run && run.phase === "play") closePanel(true);
      else { closePanel(true); setScreen("home"); }
    } else if (act === "home") {
      closePanel(true);
      paused = false;
      if (run && run.phase === "play") { run.phase = "done"; }
      setScreen("home");
    }
  });

  el.overlay.addEventListener("click", function (e) {
    if (e.target === el.overlay) { /* 바깥 탭은 닫지 않음 (실수 방지) */ }
  });

  /* ------------------------------ 버튼 ---------------------------------- */
  document.getElementById("btn-day").addEventListener("click", function () {
    startRun("day", save.day);
  });
  document.getElementById("btn-rush").addEventListener("click", function () {
    startRun("rush");
  });
  document.getElementById("btn-upgrade").addEventListener("click", function () {
    openUpgrade();
  });
  document.getElementById("btn-help").addEventListener("click", function () {
    openHelp();
  });
  el.sound.addEventListener("click", function () {
    save.muted = !save.muted;
    persist();
    el.sound.classList.toggle("is-muted", save.muted);
    toast(save.muted ? "소리를 껐어요" : "소리를 켰어요");
    if (!save.muted) sfx.tap();
  });
  document.getElementById("btn-pause").addEventListener("click", function () {
    if (paused) { paused = false; closePanel(true); }
    else openPause();
  });

  window.addEventListener("resize", function () {
    if (screen === "play") resize();
  });
  window.addEventListener("orientationchange", function () {
    setTimeout(function () { if (screen === "play") resize(); }, 220);
  });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && run && run.phase === "play" && !paused) openPause();
  });

  /* ------------------------------ 검증 훅 -------------------------------- */
  window.BUNGEO_TEST = {
    state: function () { return run; },
    saveState: function () { return save; },
    screen: function () { return screen; },
    layout: layout,
    startDay: function (d) { startRun("day", d || save.day); },
    startRush: function () { startRun("rush"); },
    advance: function (sec) {
      if (!run) return null;
      var n = Math.round(sec / T.step);
      for (var i = 0; i < n; i++) C.step(run, T.step);
      if (run.phase === "done") openResult();
      updateHud(true);
      draw(performance.now());
      return run;
    },
    tapMold: function (i) { doTapMold(i); return run; },
    tapTray: function (i) { doTapTray(i); return run; },
    sel: function (f) { return run ? C.setFilling(run, f) : false; },
    buy: function (k) { var ok = C.buy(save, k); if (ok) persist(); return ok; },
    openUpgrade: openUpgrade,
    openResult: openResult,
    paused: function () { return paused; },
    reset: function () {
      save = C.newSave();
      persist();
      run = null;
      paused = false;
      closePanel(true);
      setScreen("home");
      updateHome();
    },
    draw: function () { draw(performance.now()); },
    sim: function (cfg) {
      var s = C.newRun({ mode: cfg.mode, day: cfg.day, seed: cfg.seed, up: cfg.up });
      var snaps = {}, evs = {}, i;
      for (i = 0; i < cfg.events.length; i++) {
        var e = cfg.events[i];
        (evs[e[0]] = evs[e[0]] || []).push(e);
      }
      var log = [];
      for (var k = 0; k < cfg.endStep; k++) {
        var ev = C.step(s, C.TUNING.step);
        var list = evs[k] || [];
        for (i = 0; i < list.length; i++) {
          var a = list[i];
          if (a[1] === "mold") ev.push("do:" + C.tapMold(s, a[2]));
          else if (a[1] === "tray") ev.push("do:" + C.tapTray(s, a[2]));
          else if (a[1] === "sel") C.setFilling(s, a[2]);
        }
        log = log.concat(ev);
        if (cfg.snapSteps.indexOf(k) >= 0) snaps[String(k)] = C.snapshot(s);
      }
      return { snaps: snaps, log: log, state: C.snapshot(s) };
    },
    selfCheck: function () {
      var out = [];
      function ck(name, ok, detail) { out.push({ name: name, ok: !!ok, detail: detail || "" }); }
      ck("TUNING 로드", !!T && T.daySeconds === 60, String(T.daySeconds));
      ck("외부 리소스 0건",
        document.querySelectorAll('link[href^="http"],script[src^="http"],img[src^="http"]').length === 0);
      var r = C.newRun({ mode: "day", day: 1, seed: 7, up: save.up });
      ck("새 판 틀 개수", r.molds.length === T.moldTiers[save.up.molds], String(r.molds.length));
      ck("반죽 붓기", C.tapMold(r, 0) === "pour");
      for (var i = 0; i < 70; i++) C.step(r, T.step);
      var mm = r.molds[0];
      ck("앞면 굽기", !!mm && mm.cook >= T.bake.ready, mm ? mm.cook.toFixed(2) : "null");
      ck("뒤집기", C.tapMold(r, 0) === "flip");
      for (i = 0; i < 70; i++) C.step(r, T.step);
      ck("황금 판정", C.tapMold(r, 0) === "gold", r.tray.length ? JSON.stringify(r.tray[0]) : "");
      ck("트레이 보관", r.tray.length === 1, String(r.tray.length));
      var r2 = C.newRun({ mode: "day", day: 1, seed: 9, up: save.up });
      C.tapMold(r2, 0);
      for (i = 0; i < 200; i++) C.step(r2, T.step);
      ck("타버림", !!r2.molds[0] && r2.molds[0].burnt === true);
      ck("폐기", C.tapMold(r2, 0) === "discard" && r2.molds[0] === null);
      ck("업그레이드 가격", C.upgradeInfo(save, "molds").cost === 900);
      var L = layout();
      ck("레이아웃 틀 배치", L.cells.length >= 4 && L.cells.every(function (c) {
        return c.x >= 0 && c.x + c.w <= L.W + 0.5;
      }));
      ck("캔버스 크기", el.canvas.clientWidth > 100 && el.canvas.clientHeight > 200,
        el.canvas.clientWidth + "x" + el.canvas.clientHeight);
      ck("저장소 동작", (function () {
        try { window.localStorage.setItem(KEY + ".probe", "1"); window.localStorage.removeItem(KEY + ".probe"); return true; }
        catch (e2) { return false; }
      })());
      return out;
    }
  };

  /* ------------------------------ 부팅 ---------------------------------- */
  updateHome();
  setScreen("home");
  requestAnimationFrame(frame);
  window.addEventListener("load", function () { if (screen === "play") resize(); });
})();
