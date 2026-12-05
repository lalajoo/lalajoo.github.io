/* =====================================================================
   우리 동네 배달 라이더 · game.js
   화면 · 캔버스 렌더링 · 입력 · 사운드 · 저장 UI
   ===================================================================== */
(function () {
  'use strict';

  const C = window.GameCore;
  const CFG = C.CONFIG;
  const $ = function (sel) { return document.querySelector(sel); };
  const clamp = C.clamp;

  const canvas = $('#game');
  const ctx = canvas.getContext('2d');

  /* -------------------------------------------------------------- 상태 -- */
  let save = C.loadSave();
  let run = null;
  let raf = 0;
  let lastT = 0;
  let handledFinish = false;
  let paused = false;
  let hiddenPause = false;
  let curScreen = 'home';
  let peak = { active: false, count: 0, best: 0 };
  let peakTimer = 0;
  let toastTimer = 0;
  let swipe = null;
  let coachUntil = 0;

  const view = { W: 390, H: 600, dpr: 1, roadLeft: 0, roadW: 250, laneW: 83, pxPerM: 5, playerY: 440 };
  let fx = { texts: [], parts: [], flash: 0, t: 0 };

  /* -------------------------------------------------------------- 사운드 */
  const Sound = {
    ctx: null, master: null, engine: null, engGain: null, filter: null,
    muted: !!save.muted,
    ensure: function () {
      if (this.ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.45;
        this.master.connect(this.ctx.destination);
      } catch (e) { this.ctx = null; return false; }
      return true;
    },
    resume: function () {
      if (!this.ensure()) return;
      if (this.ctx.state === 'suspended') this.ctx.resume();
    },
    setMuted: function (m) {
      this.muted = m;
      if (this.master) this.master.gain.value = m ? 0 : 0.45;
    },
    tone: function (freq, dur, type, vol, slideTo, delay) {
      if (!this.ensure() || this.muted) return;
      const t0 = this.ctx.currentTime + (delay || 0);
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.18, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(this.master);
      o.start(t0); o.stop(t0 + dur + 0.03);
    },
    noise: function (dur, vo, freq) {
      if (!this.ensure() || this.muted) return;
      const sr = this.ctx.sampleRate;
      const len = Math.max(1, Math.floor(sr * dur));
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'lowpass'; bp.frequency.value = freq || 900;
      const g = this.ctx.createGain(); g.gain.value = vo || 0.3;
      src.connect(bp); bp.connect(g); g.connect(this.master);
      src.start();
    },
    engineStart: function () {
      if (!this.ensure() || this.engine) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const f = this.ctx.createBiquadFilter();
      o.type = 'sawtooth';
      o.frequency.value = 62;
      f.type = 'lowpass'; f.frequency.value = 380; f.Q.value = 3;
      g.gain.value = 0.0;
      o.connect(f); f.connect(g); g.connect(this.master);
      o.start();
      g.gain.linearRampToValueAtTime(0.05, this.ctx.currentTime + 0.5);
      this.engine = o; this.engGain = g; this.filter = f;
    },
    engineSet: function (speed) {
      if (!this.engine || !this.ctx) return;
      const f = 52 + speed * 4.4;
      this.engine.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.08);
      this.filter.frequency.setTargetAtTime(300 + speed * 14, this.ctx.currentTime, 0.1);
    },
    engineStop: function () {
      if (!this.engine || !this.ctx) return;
      const e = this.engine, g = this.engGain;
      try {
        g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.06);
        e.stop(this.ctx.currentTime + 0.3);
      } catch (err) { /* ignore */ }
      this.engine = null; this.engGain = null; this.filter = null;
    },
    coin: function () { this.tone(1180, 0.09, 'triangle', 0.12); this.tone(1580, 0.1, 'triangle', 0.09, null, 0.05); },
    heat: function () { this.tone(520, 0.16, 'sine', 0.12, 780); },
    pickup: function () { this.tone(880, 0.1, 'sine', 0.18); this.tone(1320, 0.16, 'sine', 0.16, null, 0.1); },
    boost: function () { this.tone(300, 0.22, 'sawtooth', 0.08, 760); },
    crash: function () { this.noise(0.22, 0.4, 700); this.tone(160, 0.18, 'square', 0.1, 80); },
    smash: function () { this.noise(0.14, 0.28, 1500); },
    fail: function () { this.tone(420, 0.2, 'sine', 0.14, 300); this.tone(300, 0.3, 'sine', 0.12, 200, 0.16); },
    deliver: function () {
      const seq = [523, 659, 784, 1047];
      seq.forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.15, null, i * 0.09));
    },
    ui: function () { this.tone(660, 0.06, 'sine', 0.08); },
    fever: function () { [660, 880, 1100].forEach((f, i) => this.tone(f, 0.2, 'square', 0.07, null, i * 0.06)); },
  };

  /* ---------------------------------------------------------------- 유틸 -- */
  function haptic(style) {
    try {
      const H = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics;
      if (H) H.impact({ style: style || 'MEDIUM' });
    } catch (e) { /* 웹에서는 무시 */ }
  }
  function roundRect(x, y, w, h, r) {
    const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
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

  function hash(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function shade(hex, amt) {
    const c = hex.replace('#', '');
    const n = parseInt(c.length === 3 ? c.split('').map(function (v) { return v + v; }).join('') : c, 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    if (amt >= 0) { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
    else { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
    return 'rgb(' + Math.round(clamp(r, 0, 255)) + ',' + Math.round(clamp(g, 0, 255)) + ',' + Math.round(clamp(b, 0, 255)) + ')';
  }

  function fmtWon(n) { return Math.round(n).toLocaleString('ko-KR') + '원'; }

  /* -------------------------------------------------------------- 레이아웃 */
  function layout() {
    const stage = $('#stage');
    const rect = stage.getBoundingClientRect();
    const W = Math.max(220, Math.round(rect.width));
    const H = Math.max(240, Math.round(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    view.W = W; view.H = H; view.dpr = dpr;
    view.roadW = Math.min(W * 0.58, 330);
    view.roadLeft = (W - view.roadW) / 2;
    view.laneW = view.roadW / 3;
    view.playerY = H * CFG.playerY;
    view.pxPerM = view.playerY / CFG.viewMeters;
  }

  function laneX(lane) { return view.roadLeft + view.laneW * (lane + 0.5); }
  function yOf(dist) { return view.playerY - (dist - (run ? run.distance : 0)) * view.pxPerM; }

  /* -------------------------------------------------------------- 그리기 */
  let T = 0;

  function districtColors() {
    return (run && run.district) || C.DISTRICTS[0];
  }

  function drawBackground() {
    const d = districtColors();
    const g = ctx.createLinearGradient(0, 0, 0, view.H);
    if (d.night) {
      g.addColorStop(0, '#241f37');
      g.addColorStop(0.5, '#312a49');
      g.addColorStop(1, '#3d3559');
    } else {
      g.addColorStop(0, shade(d.grass, 0.22));
      g.addColorStop(0.45, d.grass);
      g.addColorStop(1, shade(d.grass, -0.05));
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, view.W, view.H);

    // 먼 곳 안개
    const haze = ctx.createLinearGradient(0, 0, 0, view.H * 0.16);
    haze.addColorStop(0, d.night ? 'rgba(36,31,55,.7)' : 'rgba(255,250,238,.62)');
    haze.addColorStop(1, 'rgba(255,250,238,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, view.W, view.H * 0.16);
  }

  function drawRoad() {
    const d = districtColors();
    const rl = view.roadLeft, rw = view.roadW;
    const lw = view.laneW;

    // 인도
    ctx.fillStyle = d.night ? '#4b4468' : shade(d.road, 0.45);
    ctx.fillRect(rl - 16, -20, 16, view.H + 40);
    ctx.fillRect(rl + rw, -20, 16, view.H + 40);
    // 인도 경계
    ctx.fillStyle = d.night ? '#5d5680' : shade(d.road, 0.2);
    ctx.fillRect(rl - 17, -20, 3, view.H + 40);
    ctx.fillRect(rl + rw + 14, -20, 3, view.H + 40);

    // 도로
    const rg = ctx.createLinearGradient(rl, 0, rl + rw, 0);
    if (d.night) { rg.addColorStop(0, '#524a6b'); rg.addColorStop(0.5, '#5d5478'); rg.addColorStop(1, '#4e4666'); }
    else { rg.addColorStop(0, shade(d.road, -0.04)); rg.addColorStop(0.5, shade(d.road, 0.1)); rg.addColorStop(1, shade(d.road, -0.04)); }
    ctx.fillStyle = rg;
    ctx.fillRect(rl, -20, rw, view.H + 40);

    // 가장자리 흰선
    ctx.fillStyle = d.night ? 'rgba(255,247,230,.35)' : 'rgba(255,255,255,.85)';
    ctx.fillRect(rl + 3, -20, 4, view.H + 40);
    ctx.fillRect(rl + rw - 7, -20, 4, view.H + 40);

    // 점선
    const dash = 26, gap = 24;
    const off = ((run ? run.distance : 0) * view.pxPerM) % (dash + gap);
    ctx.fillStyle = d.night ? 'rgba(255,240,200,.28)' : 'rgba(255,255,255,.78)';
    for (let i = 0; i < 2; i++) {
      const x = rl + lw * (i + 1) - 2.5;
      for (let y = -40 - off; y < view.H + 40; y += dash + gap) {
        ctx.fillRect(x, y, 5, dash);
      }
    }

    // 길가 잔디 장식
    if (!d.night) {
      for (let i = 0; i < 9; i++) {
        const dist = Math.floor((run ? run.distance : 0) / 9) * 9 + i * 9;
        const y = yOf(dist);
        if (y < -20 || y > view.H + 20) continue;
        const side = hash(i + Math.floor((run ? run.distance : 0) / 9)) > 0.5 ? -1 : 1;
        const x = side < 0 ? rl - 9 : rl + rw + 8;
        ctx.fillStyle = ['#ffd0d8', '#fff0a8', '#d8f0c0'][i % 3];
        ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill();
      }
    }
  }

  function drawBuilding(cx, y, w, h, seed, side) {
    const d = districtColors();
    const palettes = d.night
      ? ['#5f5378', '#6d5b8a', '#544a6b', '#75597f']
      : ['#ffe0b6', '#cdeede', '#ffdcda', '#dfe2ff', '#fff0c2', '#ffe8d0'];
    const roof = palettes[Math.floor(seed * palettes.length) % palettes.length];
    const x = cx - w / 2;
    const top = y - h / 2;
    const sfW = 12;                       // 도로 쪽 상점 앞면
    const sfX = side < 0 ? x + w - sfW : x;
    const rfX = side < 0 ? x : x + sfW;
    const rfW = Math.max(16, w - sfW);

    // 그림자
    ctx.fillStyle = 'rgba(90,70,45,.16)';
    roundRect(x + side * 4, top + 6, w, h, 10); ctx.fill();

    // 지붕
    ctx.fillStyle = shade(roof, -0.1);
    roundRect(rfX, top, rfW, h, 9); ctx.fill();
    ctx.strokeStyle = shade(roof, -0.34); ctx.lineWidth = 1.6; ctx.stroke();

    ctx.save();
    roundRect(rfX + 3, top + 3, rfW - 6, h - 6, 6); ctx.clip();
    ctx.fillStyle = shade(roof, 0.2);
    ctx.fillRect(rfX, top, rfW / 2, h);
    ctx.fillStyle = shade(roof, 0);
    ctx.fillRect(rfX + rfW / 2, top, rfW / 2, h);
    ctx.strokeStyle = 'rgba(120,90,60,.12)';
    ctx.lineWidth = 1;
    for (let yy = top + 9; yy < top + h - 3; yy += 8) {
      ctx.beginPath(); ctx.moveTo(rfX + 2, yy); ctx.lineTo(rfX + rfW - 2, yy); ctx.stroke();
    }
    ctx.fillStyle = shade(roof, -0.26);
    ctx.fillRect(rfX + rfW / 2 - 1.3, top, 2.6, h);
    if (seed > 0.6 && rfW > 26) {
      ctx.fillStyle = shade(roof, -0.42);
      ctx.beginPath(); ctx.arc(rfX + rfW * 0.3, y - h * 0.14, Math.min(6, rfW * 0.16), 0, 7); ctx.fill();
      ctx.fillStyle = shade(roof, 0.4);
      ctx.beginPath(); ctx.arc(rfX + rfW * 0.3, y - h * 0.14, Math.min(3, rfW * 0.08), 0, 7); ctx.fill();
    }
    ctx.restore();

    // 상점 앞면
    ctx.fillStyle = d.night ? '#6a5f80' : '#fffaf0';
    roundRect(sfX, top + 2, sfW, h - 4, 4); ctx.fill();
    ctx.strokeStyle = shade(roof, -0.28); ctx.lineWidth = 1.2; ctx.stroke();
    // 진열창 / 문
    const win = d.night ? 'rgba(255,214,140,.95)' : 'rgba(191,232,255,.9)';
    const n = Math.max(1, Math.floor((h - 10) / 17));
    for (let i = 0; i < n; i++) {
      const wy = top + 8 + i * ((h - 16) / n);
      ctx.fillStyle = (i % 3 === 1) ? shade(roof, -0.35) : win;
      roundRect(sfX + 2.6, wy, sfW - 5.2, Math.min(11, (h - 16) / n - 3), 2.5);
      ctx.fill();
    }
    // 어닝 (도로 쪽)
    const ax = side < 0 ? sfX + sfW - 5 : sfX;
    const cols = d.night ? ['#9a72b4', '#ffe1a8'] : ['#ff8f7a', '#fff6e6'];
    for (let i = 0, k = 0; top + 6 + i < top + h - 6; i += 7, k++) {
      ctx.fillStyle = cols[k % 2];
      ctx.fillRect(ax, top + 6 + i, 5, Math.min(7, h - 12 - i));
    }
    // 간판 · 화분
    if (h > 48) {
      ctx.fillStyle = d.night ? 'rgba(255,214,140,.95)' : 'rgba(255,246,230,.98)';
      roundRect(rfX + rfW * 0.18, top + 3, rfW * 0.6, 7, 3); ctx.fill();
    }
    ctx.fillStyle = '#8ed3a9';
    ctx.beginPath(); ctx.arc(rfX + rfW * 0.5, top + h - 5, 3.6, 0, 7); ctx.fill();
  }

  function drawLamp(cx, y, side) {
    const d = districtColors();
    ctx.fillStyle = 'rgba(90,70,45,.14)';
    ctx.beginPath(); ctx.ellipse(cx, y + 10, 7, 2.6, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#b39270'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(cx, y + 10); ctx.lineTo(cx, y - 12); ctx.stroke();
    ctx.fillStyle = d.night ? '#ffe7a8' : '#ffd166';
    ctx.beginPath(); ctx.arc(cx, y - 14, 4.6, 0, 7); ctx.fill();
    if (d.night) {
      const g = ctx.createRadialGradient(cx, y - 14, 1, cx, y - 14, 26);
      g.addColorStop(0, 'rgba(255,225,150,.45)');
      g.addColorStop(1, 'rgba(255,225,150,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, y - 14, 26, 0, 7); ctx.fill();
    }
  }

  function drawTree(cx, y, r, seed) {
    const d = districtColors();
    ctx.fillStyle = 'rgba(80,60,40,.12)';
    ctx.beginPath(); ctx.ellipse(cx + 3, y + r * 0.65, r * 0.8, r * 0.34, 0, 0, 7); ctx.fill();
    ctx.fillStyle = d.night ? '#4b6b5b' : '#b6dfae';
    ctx.beginPath(); ctx.arc(cx, y, r, 0, 7); ctx.fill();
    ctx.fillStyle = d.night ? '#5d8570' : '#9bd8a4';
    ctx.beginPath(); ctx.arc(cx - r * 0.28, y - r * 0.22, r * 0.62, 0, 7); ctx.fill();
    ctx.fillStyle = d.night ? '#79a98c' : '#c4ecc0';
    ctx.beginPath(); ctx.arc(cx + r * 0.3, y - r * 0.34, r * 0.4, 0, 7); ctx.fill();
    if (seed > 0.6) {
      ctx.fillStyle = d.night ? '#ffd58a' : '#ffb3c1';
      ctx.beginPath(); ctx.arc(cx + r * 0.1, y + r * 0.15, 2.4, 0, 7); ctx.fill();
    }
  }

  function yOfNoRun(dist, distance) { return view.playerY - (dist - distance) * view.pxPerM; }

  function drawSideProps() {
    if (!run) return;
    const step = 12;
    const base = Math.floor((run.distance - 30) / step);
    for (let k = 0; k < 16; k++) {
      const idx = base + k;
      if (idx < 0) continue;
      const y = yOf(idx * step);
      if (y < -190 || y > view.H + 120) continue;
      for (let s = 0; s < 2; s++) {
        const side = s === 0 ? -1 : 1;
        const h1 = hash(idx * 3.1 + s * 7.7);
        const h2 = hash(idx * 1.7 + s * 3.3);
        const room = side < 0 ? view.roadLeft - 26 : view.W - (view.roadLeft + view.roadW) - 26;
        const depth = (hash(idx * 5.9 + s * 2.1) - 0.5) * 12;
        const cx = (side < 0 ? view.roadLeft - 22 : view.roadLeft + view.roadW + 22) + side * depth;
        if (h2 < 0.16) { drawLamp(cx + side * -3, y, side); continue; }
        if (h1 < 0.3) { drawTree(cx, y, Math.min(16, Math.max(9, room * 0.28)), h1); continue; }
        const w = Math.max(28, Math.min(room, 42 + h1 * 20));
        const h = 56 + h1 * 30;
        drawBuilding(cx, y, w, h, h1, side);
      }
    }
  }

  /* 픽업 가게 · 도착 집 — 길가에 실제로 세워 둔다 */
  function drawSpot(kind, lane, dist) {
    const y = yOf(dist);
    if (y < -160 || y > view.H + 80) return;
    const side = lane === 0 ? -1 : 1;
    const cx = side < 0 ? view.roadLeft - 20 : view.roadLeft + view.roadW + 20;
    ctx.save();
    ctx.translate(cx, y);
    ctx.fillStyle = 'rgba(90,70,45,.2)';
    ctx.beginPath(); ctx.ellipse(0, 18, 22, 7, 0, 0, 7); ctx.fill();
    if (kind === 'shop') {
      // 포장마차
      ctx.fillStyle = '#fff6e4';
      roundRect(-19, -10, 38, 28, 6); ctx.fill();
      ctx.strokeStyle = '#e8cba6'; ctx.lineWidth = 1.6; ctx.stroke();
      const cols = ['#ff8f7a', '#fff6e4'];
      for (let i = 0, k = 0; i < 38; i += 7, k++) {
        ctx.fillStyle = cols[k % 2];
        ctx.fillRect(-19 + i, -16, Math.min(7, 38 - i), 8);
      }
      ctx.fillStyle = '#7a5b3d';
      ctx.fillRect(-14, -16, 28, 2);
      ctx.fillStyle = '#ffb45e';
      ctx.beginPath(); ctx.arc(-14, 18, 4.4, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(14, 18, 4.4, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff0d4';
      roundRect(-8, -2, 16, 9, 2.5); ctx.fill();
    } else {
      // 집 · 아파트 입구
      ctx.fillStyle = '#fff3e2';
      roundRect(-20, -14, 40, 32, 7); ctx.fill();
      ctx.strokeStyle = '#e8cba6'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = '#ff8266';
      ctx.beginPath(); ctx.moveTo(-22, -14); ctx.lineTo(0, -28); ctx.lineTo(22, -14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b07a52';
      roundRect(-6, 2, 12, 16, 3); ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(3, 10, 1.6, 0, 7); ctx.fill();
      ctx.fillStyle = '#8ed3a9';
      ctx.beginPath(); ctx.arc(-14, 6, 4, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffe7c0';
      roundRect(-15, -10, 9, 6, 2); ctx.fill();
      roundRect(6, -10, 9, 6, 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawRing(x, y, color, pulse, icon, label, sub) {
    const rx = view.laneW * 0.42, ry = 15;
    // 빛기둥
    const g = ctx.createLinearGradient(0, y - 120, 0, y + 10);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(1, color.replace('rgb', 'rgba').replace(')', ',.22)'));
    ctx.fillStyle = g;
    ctx.fillRect(x - rx, y - 120, rx * 2, 130);

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.setLineDash([9, 7]);
    ctx.lineDashOffset = -pulse * 22;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(255,255,255,.2)';
    ctx.beginPath(); ctx.ellipse(x, y, rx * 0.86, ry * 0.8, 0, 0, 7); ctx.fill();

    // 아이콘 말풍선
    const bw = Math.min(view.W - 16, 132);
    const bh = sub ? 48 : 38;
    const bx = clamp(x - bw / 2, 6, view.W - bw - 6);
    const by = y - 56 - bh;
    ctx.fillStyle = 'rgba(255,253,248,.96)';
    ctx.strokeStyle = color; ctx.lineWidth = 2.5;
    roundRect(bx, by, bw, bh, 12); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 7, by + bh); ctx.lineTo(x, by + bh + 8); ctx.lineTo(x + 7, by + bh);
    ctx.closePath(); ctx.fillStyle = 'rgba(255,253,248,.96)'; ctx.fill();
    ctx.fillStyle = '#4a3a2f';
    ctx.font = '700 11px "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(icon + ' ' + label, bx + bw / 2, by + (sub ? 17 : bh / 2));
    if (sub) {
      ctx.font = '600 10px "Noto Sans KR", sans-serif';
      ctx.fillStyle = '#8a7566';
      ctx.fillText(sub, bx + bw / 2, by + 31);
    }
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }

  function drawObstacle(o, y) {
    const x = laneX(o.lane);
    const hit = o.hit;
    ctx.save();
    if (o.smashed) ctx.globalAlpha = 0.25;
    ctx.fillStyle = 'rgba(80,60,40,.16)';
    ctx.beginPath(); ctx.ellipse(x + 2, y + 12, 20, 8, 0, 0, 7); ctx.fill();

    if (o.type === 'puddle') {
      ctx.fillStyle = 'rgba(120,205,225,.75)';
      ctx.beginPath(); ctx.ellipse(x, y, 22, 11, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(190,238,248,.85)';
      ctx.beginPath(); ctx.ellipse(x - 5, y - 3, 10, 4.6, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(x, y, 22, 11, 0, 0, 7); ctx.stroke();
    } else if (o.type === 'sign') {
      // 공사 표지판 (A형 바리케이드)
      ctx.fillStyle = '#f2f0ea';
      roundRect(x - 17, y - 16, 34, 8, 3); ctx.fill();
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath();
      ctx.moveTo(x, y - 20); ctx.lineTo(x + 15, y + 4); ctx.lineTo(x - 15, y + 4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff6e6';
      ctx.beginPath();
      ctx.moveTo(x, y - 12); ctx.lineTo(x + 8, y + 0); ctx.lineTo(x - 8, y + 0);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8a6a4a';
      ctx.fillRect(x - 15, y + 2, 30, 4);
    } else if (o.type === 'car') {
      const col = ['#bcd8ff', '#ffd0d0', '#d9f0d5', '#ffe9b8'][o.id.length % 4];
      ctx.fillStyle = col;
      roundRect(x - 15, y - 26, 30, 52, 10); ctx.fill();
      ctx.strokeStyle = 'rgba(90,70,50,.35)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      roundRect(x - 10, y - 16, 20, 12, 4); ctx.fill();
      roundRect(x - 10, y + 6, 20, 10, 4); ctx.fill();
      ctx.fillStyle = 'rgba(80,60,40,.25)';
      roundRect(x - 12, y - 4, 24, 8, 3); ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(x - 12, y + 22, 6, 3); ctx.fillRect(x + 6, y + 22, 6, 3);
    } else {
      // 자전거
      ctx.strokeStyle = '#5b6b7a'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(x, y - 14, 8, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y + 14, 8, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y - 14); ctx.lineTo(x, y + 14); ctx.stroke();
      ctx.fillStyle = '#ffb3c1';
      roundRect(x - 6, y - 6, 12, 12, 4); ctx.fill();
      ctx.strokeStyle = '#8a7566'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 9, y - 12); ctx.lineTo(x + 9, y - 12); ctx.stroke();
    }
    if (hit && !o.smashed) {
      ctx.strokeStyle = 'rgba(255,120,90,.9)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, 22, 0, 7); ctx.stroke();
    }
    ctx.restore();
  }

  function drawPickup(p, y) {
    const x = laneX(p.lane);
    if (p.taken) return;
    ctx.save();
    ctx.fillStyle = 'rgba(80,60,40,.14)';
    ctx.beginPath(); ctx.ellipse(x + 2, y + 8, 12, 5, 0, 0, 7); ctx.fill();
    if (p.kind === 'heat') {
      ctx.fillStyle = '#ff8f7a';
      roundRect(x - 10, y - 10, 20, 20, 6); ctx.fill();
      ctx.fillStyle = '#ffd9cd';
      roundRect(x - 7, y - 7, 14, 14, 4); ctx.fill();
      ctx.fillStyle = '#e2522f';
      ctx.font = '700 11px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('♨', x, y + 1);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    } else {
      const spin = Math.sin(T * 3 + p.at) * 2;
      ctx.fillStyle = '#ffcf5c';
      ctx.beginPath(); ctx.arc(x, y - spin, 9, 0, 7); ctx.fill();
      ctx.strokeStyle = '#e0a52c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y - spin, 9, 0, 7); ctx.stroke();
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath(); ctx.arc(x - 2.4, y - spin - 2.4, 3.4, 0, 7); ctx.fill();
      ctx.fillStyle = '#e0a52c';
      ctx.font = '700 9px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('₩', x, y - spin + 0.5);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    }
    ctx.restore();
  }

  function skinNow() {
    return C.SKINS.find(function (s) { return s.id === save.skin; }) || C.SKINS[0];
  }

  function drawScooter() {
    if (!run) return;
    const st = run.state();
    const x = laneX(st.laneF);
    const y = view.playerY;
    const lean = clamp((st.laneF - Math.round(st.laneF)) * -0.9 - (st.lane - st.laneF) * 0.9, -1, 1);
    const bob = Math.sin(T * 14) * 1.1 + (st.boosting ? Math.sin(T * 40) * 1.6 : 0);
    const sk = skinNow();

    // 부스트 꼬리
    if (st.boosting) {
      const g = ctx.createLinearGradient(0, y + 10, 0, y + 120);
      g.addColorStop(0, 'rgba(255,190,120,.75)');
      g.addColorStop(1, 'rgba(255,190,120,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - 11, y + 12); ctx.lineTo(x + 11, y + 12);
      ctx.lineTo(x + 4, y + 110); ctx.lineTo(x - 4, y + 110);
      ctx.closePath(); ctx.fill();
    }

    // 그림자
    ctx.fillStyle = 'rgba(70,50,30,.2)';
    ctx.beginPath(); ctx.ellipse(x + 2, y + 24, 27, 11, 0, 0, 7); ctx.fill();

    ctx.save();
    ctx.translate(x, y + bob);
    ctx.rotate(lean * 0.16);
    ctx.scale(1.7, 1.7);

    // 피버 오라
    if (run.fever) {
      ctx.strokeStyle = 'rgba(255,180,60,' + (0.55 + Math.sin(T * 12) * 0.25) + ')';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(0, -6, 27 + Math.sin(T * 9) * 3, 0, 7); ctx.stroke();
    }
    // 자석 오라
    if (run.magnetLv > 0) {
      ctx.strokeStyle = 'rgba(120,190,255,' + (0.2 + run.magnetLv * 0.08) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, 0, 24 + run.magnetLv * 8, 18 + run.magnetLv * 5, 0, 0, 7); ctx.stroke();
    }

    // 뒤바퀴
    ctx.fillStyle = '#3f332d';
    roundRect(-4.5, 12, 9, 11, 4); ctx.fill();

    // 배달통 (뒤)
    ctx.fillStyle = sk.box;
    roundRect(-14, -2, 28, 23, 7); ctx.fill();
    ctx.fillStyle = shade(sk.box, 0.32);
    roundRect(-14, -2, 28, 8, 6); ctx.fill();
    ctx.strokeStyle = shade(sk.box, -0.35); ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(-14, 8); ctx.lineTo(14, 8); ctx.stroke();
    ctx.fillStyle = shade(sk.box, -0.22);
    roundRect(-3, 17, 6, 4, 2); ctx.fill();

    // 차체 · 발판
    ctx.fillStyle = sk.body;
    roundRect(-8, -21, 16, 23, 7); ctx.fill();
    ctx.fillStyle = shade(sk.body, -0.26);
    roundRect(-10, 2, 6, 7, 3); ctx.fill();
    roundRect(4, 2, 6, 7, 3); ctx.fill();

    // 앞바퀴 · 핸들
    ctx.fillStyle = '#3f332d';
    roundRect(-3.5, -30, 7, 11, 3.5); ctx.fill();
    ctx.strokeStyle = '#5b4a3f'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-11, -22); ctx.lineTo(11, -22); ctx.stroke();
    ctx.fillStyle = '#3f332d';
    ctx.beginPath(); ctx.arc(-11, -22, 1.7, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(11, -22, 1.7, 0, 7); ctx.fill();

    // 라이더 — 어깨 · 헬멧
    ctx.fillStyle = '#ff9e8a';
    ctx.beginPath(); ctx.ellipse(0, -13, 8.6, 6.6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#fffdf8';
    ctx.beginPath(); ctx.arc(0, -19, 7.2, 0, 7); ctx.fill();
    ctx.fillStyle = sk.accent;
    roundRect(-1.6, -26, 3.2, 12, 1.6); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, -19, 7.2, 0, 7); ctx.stroke();
    ctx.fillStyle = '#3a3532';
    roundRect(-4.4, -26.2, 8.8, 2.4, 1.2); ctx.fill();

    // 헤드라이트
    if (districtColors().night) {
      const lg = ctx.createRadialGradient(0, -26, 2, 0, -26, 46);
      lg.addColorStop(0, 'rgba(255,244,190,.55)');
      lg.addColorStop(1, 'rgba(255,244,190,0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(0, -26, 46, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  function drawFeverOverlay() {
    if (!run || !run.fever) return;
    const v = 0.1 + Math.sin(T * 8) * 0.04;
    const g = ctx.createLinearGradient(0, 0, 0, view.H);
    g.addColorStop(0, 'rgba(255,180,60,' + v + ')');
    g.addColorStop(0.5, 'rgba(255,120,80,0)');
    g.addColorStop(1, 'rgba(255,180,60,' + v + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, view.W, view.H);
  }

  function drawCrosswalk(dist) {
    const y = yOf(dist);
    if (y < -40 || y > view.H + 40) return;
    const rl = view.roadLeft, rw = view.roadW;
    const n = 5, gap = rw / n;
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i < n; i++) {
      roundRect(rl + 10 + i * gap, y - 9, gap - 14, 18, 3);
      ctx.fill();
    }
  }

  function drawAmbient() {
    const d = districtColors();
    if (d.night) {
      for (let i = 0; i < 8; i++) {
        const t = (T * 0.35 + i * 0.17) % 1;
        const x = (hash(i * 5.3) * view.W + Math.sin(T * 0.9 + i) * 14);
        const y = (t * (view.H + 60)) - 30;
        ctx.fillStyle = 'rgba(255,230,160,' + (0.25 + Math.sin(T * 2 + i) * 0.15) + ')';
        ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill();
      }
      return;
    }
    for (let i = 0; i < 10; i++) {
      const x = hash(i * 7.1) * view.W + Math.sin(T * 0.7 + i * 1.4) * 22;
      const y = ((T * 26 + i * 97) % (view.H + 80)) - 40;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,.5)' : 'rgba(255,183,196,.45)';
      ctx.beginPath();
      ctx.ellipse(x, y, 2.6, 1.8, T + i, 0, 7);
      ctx.fill();
    }
  }

  function drawFx(dt) {
    // 텍스트
    for (let i = fx.texts.length - 1; i >= 0; i--) {
      const t = fx.texts[i];
      t.life -= dt;
      t.y -= dt * 34;
      if (t.life <= 0) { fx.texts.splice(i, 1); continue; }
      ctx.globalAlpha = clamp(t.life / 0.9, 0, 1);
      ctx.font = '800 ' + (t.size || 15) + 'px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,253,248,.95)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
    // 파티클
    for (let i = fx.parts.length - 1; i >= 0; i--) {
      const p = fx.parts[i];
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += p.g * dt;
      if (p.life <= 0) { fx.parts.splice(i, 1); continue; }
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.color;
      if (p.kind === 'heart') {
        ctx.font = '700 ' + p.size + 'px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('♥', p.x, p.y);
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    if (fx.flash > 0) {
      ctx.fillStyle = 'rgba(255,90,70,' + fx.flash * 0.35 + ')';
      ctx.fillRect(0, 0, view.W, view.H);
      fx.flash = Math.max(0, fx.flash - dt * 1.6);
    }
  }

  function render(dt) {
    if (!run) return;
    T += dt;
    const d = districtColors();
    ctx.save();
    const sh = run.shake;
    if (sh > 0) ctx.translate(Math.sin(T * 60) * sh * 4, Math.cos(T * 50) * sh * 3);
    drawBackground();
    drawRoad();
    drawSideProps();

    // 픽업·도착 지점
    if (run.phase === 'pickup') {
      drawCrosswalk(run.shop.at + 12);
      drawSpot('shop', run.shop.lane, run.shop.at);
      drawRing(laneX(run.shop.lane), yOf(run.shop.at), 'rgb(255,168,70)', T, '🍗', run.mission.store, run.food.name + ' 픽업');
    } else if (run.phase === 'deliver') {
      drawCrosswalk(run.door.at + 12);
      drawSpot('home', run.door.lane, run.door.at);
      drawRing(laneX(run.door.lane), yOf(run.door.at), 'rgb(82,195,155)', T, '🏠', run.mission.customer, '여기로 배달!');
      // 출발한 가게 표시 (뒤로 사라짐)
      const sy = yOf(run.shop.at);
      if (sy < view.H + 40) {
        ctx.globalAlpha = 0.4;
        ctx.strokeStyle = 'rgba(200,196,180,.9)';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.ellipse(laneX(run.shop.lane), sy, view.laneW * 0.42, 15, 0, 0, 7);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
    }

    // 장애물
    for (let i = 0; i < run.obstacles.length; i++) {
      const o = run.obstacles[i];
      const y = yOf(o.at);
      if (y < -60 || y > view.H + 60) continue;
      drawObstacle(o, y);
    }
    // 코인
    for (let i = 0; i < run.pickups.length; i++) {
      const p = run.pickups[i];
      if (p.taken) continue;
      const y = yOf(p.at);
      if (y < -40 || y > view.H + 40) continue;
      drawPickup(p, y);
    }

    drawScooter();
    drawFeverOverlay();
    drawAmbient();
    drawFx(dt);
    ctx.restore();

    // 비네트
    const vg = ctx.createRadialGradient(view.W / 2, view.H * 0.55, view.H * 0.32, view.W / 2, view.H * 0.55, view.H * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(60,40,20,.13)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, view.W, view.H);
  }

  /* --------------------------------------------------------------- 연출 -- */
  function addText(text, color, dx, dy, size) {
    const x = clamp(laneX(run ? run.laneF : 1) + (dx || 0), 30, view.W - 30);
    fx.texts.push({ text: text, color: color || '#e2522f', x: x, y: view.playerY + (dy || -60), life: 0.9, size: size });
  }

  function burst(n, colors, kind) {
    const x = laneX(run ? run.laneF : 1), y = view.playerY;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 110;
      fx.parts.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        g: 120, life: 0.5 + Math.random() * 0.5, max: 1,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: kind === 'heart' ? 10 + Math.random() * 8 : 2 + Math.random() * 3,
        kind: kind || 'dot',
      });
    }
  }

  function showToast(text, ms) {
    const el = $('#toast');
    el.textContent = text;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, ms || 1200);
  }

  function coach(text, ms) {
    const el = $('#coach');
    $('#coach-text').textContent = text;
    el.hidden = false;
    coachUntil = performance.now() + (ms || 2600);
  }

  /* ---------------------------------------------------------- 이벤트 처리 */
  function drainEvents() {
    if (!run) return;
    const evs = run.events.splice(0, run.events.length);
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i];
      if (e.type === 'coin') { Sound.coin(); addText('+' + CFG.coinValue, '#c98a12', 0, -46, 13); }
      else if (e.type === 'heat') { Sound.heat(); addText('+온도', '#e2522f', 0, -46, 14); burst(6, ['#ffb3a0', '#ff8266'], 'dot'); }
      else if (e.type === 'hit') { Sound.crash(); haptic('HEAVY'); fx.flash = 1; addText('쿵!', '#e2522f', 0, -50, 17); }
      else if (e.type === 'smash') { Sound.smash(); addText('쾅!', '#ffb01f', 0, -50, 16); burst(8, ['#ffd166', '#ff8266'], 'dot'); }
      else if (e.type === 'pickup') {
        Sound.pickup();
        addText(e.perfect ? '완벽 픽업! +3°' : '픽업 완료!', '#359c78', 0, -58, 15);
        showToast('🍗 ' + run.mission.store + ' 픽업 완료 · 뜨끈하게 달려요!', 1500);
        burst(10, ['#ffd166', '#9be3c4'], 'dot');
      } else if (e.type === 'boost') { Sound.boost(); addText('부스트!', '#e2522f', 0, -58, 15); }
      else if (e.type === 'deliver') { Sound.deliver(); haptic('MEDIUM'); burst(16, ['#ff9fb2', '#ffd166', '#9be3c4'], 'heart'); Sound.engineStop(); }
      else if (e.type === 'fail') { Sound.fail(); Sound.engineStop(); }
      else if (e.type === 'lane') { /* 조용히 */ }
    }
  }

  /* --------------------------------------------------------------- HUD -- */
  let hudTick = 0;
  function updateHud() {
    if (!run) return;
    const st = run.state();
    const pct = clamp(st.temp / CFG.tempStart, 0, 1) * 100;
    const fill = $('#temp-fill');
    fill.style.width = (st.tempActive ? pct : 100) + '%';
    fill.classList.toggle('is-cold', st.tempActive && st.temp < 62);
    fill.classList.toggle('is-warn', false);
    const label = st.tempActive ? C.starLabel(C.starsForTemp(st.temp)) : '픽업 전';
    if ($('#temp-label').textContent !== label) $('#temp-label').textContent = label;
    $('#temp-label').style.color = st.tempActive && st.temp < 62 ? '#3b8fbf' : '';

    const timeGauge = $('#time-fill');
    if (st.phase === 'deliver') {
      const left = Math.max(0, st.timeLimit - st.deliverElapsed);
      const tp = clamp(left / st.timeLimit, 0, 1) * 100;
      timeGauge.style.width = tp + '%';
      timeGauge.classList.toggle('is-warn', tp < 32);
      const txt = left.toFixed(1) + 's';
      if ($('#time-label').textContent !== txt) $('#time-label').textContent = txt;
    } else {
      timeGauge.style.width = '100%';
      timeGauge.classList.remove('is-warn');
      if ($('#time-label').textContent !== '—') $('#time-label').textContent = '—';
    }

    const leftM = Math.ceil(st.metersLeft);
    const objIco = st.phase === 'pickup' ? (run.food ? run.food.emoji : '🍗') : '🏠';
    const objTxt = st.phase === 'pickup'
      ? run.mission.store + '에서 픽업'
      : run.mission.customer + '에게 배달';
    if ($('#obj-ico').textContent !== objIco) $('#obj-ico').textContent = objIco;
    if ($('#obj-text').textContent !== objTxt) $('#obj-text').textContent = objTxt;
    $('#obj-dist').textContent = leftM + 'm';

    const coins = String(st.coins);
    if ($('#hud-coins').textContent !== coins) $('#hud-coins').textContent = coins;

    const feverEl = $('#hud-fever');
    if (st.fever) feverEl.hidden = false; else feverEl.hidden = true;

    // 부스트
    const btn = $('#btn-boost');
    let readyPct;
    if (st.boosting) readyPct = 100;
    else readyPct = clamp(1 - Math.max(0, run.boostReadyAt - st.elapsed) / CFG.boostCooldown, 0, 1) * 100;
    $('#boost-fill').style.height = readyPct + '%';
    btn.classList.toggle('is-cool', !st.boostReady && !st.boosting);
    const sub = st.boosting ? '질주 중' : (st.boostReady ? '준비' : Math.ceil(Math.max(0, run.boostReadyAt - st.elapsed)) + '초');
    if ($('#boost-sub').textContent !== sub) $('#boost-sub').textContent = sub;

    Sound.engineSet(st.speed);

    if (coachUntil && performance.now() > coachUntil) { $('#coach').hidden = true; coachUntil = 0; }
  }

  /* ------------------------------------------------------------ 게임 루프 */
  function loop(t) {
    raf = requestAnimationFrame(loop);
    if (!run) return;
    const dt = Math.min(0.05, Math.max(0.001, (t - lastT) / 1000));
    lastT = t;
    if (!paused) {
      run.update(dt);
      drainEvents();
      if (run.finished && !handledFinish) {
        handledFinish = true;
        onFinish();
      }
    }
    render(dt);
    if (++hudTick % 3 === 0) updateHud();
    if (paused) { /* 오버레이 뒤로 정지 */ }
  }

  function startLoop() {
    cancelAnimationFrame(raf);
    lastT = performance.now();
    raf = requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------ 미션 시작 */
  function startMission(mission, opts) {
    opts = opts || {};
    closeOverlay();
    const fever = C.feverStartFor(save);
    C.saveSave(save);
    const streak = Math.max(1, (save.perfectStreak || 0) + 1);
    run = new C.DeliveryRun(mission, save, {
      feverStart: fever, streak: streak, peak: !!opts.peak,
      seedOffset: opts.seedOffset || 0,
    });
    handledFinish = false;
    paused = false;
    fx = { texts: [], parts: [], flash: 0, t: 0 };
    show('play');
    layout();
    $('#hud-mission').textContent = opts.peak ? ('피크타임 ' + (peak.count + 1) + '건째') : (mission.district ? (C.DISTRICTS[mission.districtIndex].short + ' ' + mission.no) : mission.label);
    $('#app').setAttribute('data-district', mission.district);
    $('#app').setAttribute('data-skin', save.skin);
    Sound.resume();
    Sound.engineStart();
    updateHud();
    if (fever) { Sound.fever(); showToast('🔥 피버타임! 무적 질주 · 코인 2배', 2200); }
    if (!save.seenIntro && !opts.peak) {
      coach('← → 로 차선을 바꾸고, 부스트로 뜨끈하게!', 4200);
      save.seenIntro = true; C.saveSave(save);
    }
    startLoop();
  }

  function onFinish() {
    const res = run.result;
    Sound.engineStop();
    C.applyResult(save, run.mission, res, new Date());
    C.saveSave(save);

    if (peak.active) {
      if (res.ok) {
        peak.count += 1;
        peak.best = Math.max(peak.best, peak.count);
        showToast('배달 완료! ' + peak.count + '건 · ' + fmtWon(res.tip), 1400);
        clearTimeout(peakTimer);
        peakTimer = setTimeout(function () {
          if (!peak.active) return;
          const nextIndex = (peak.count * 5 + 3) % C.MISSIONS.length;
          const base = C.MISSIONS[nextIndex];
          const tuned = Object.assign({}, base, {
            gap: Math.max(19, base.gap - peak.count * 1.2),
            block: Math.min(0.92, base.block + peak.count * 0.015),
            pickup: 0, leg: base.leg, id: base.id, no: base.no,
          });
          startMission(tuned, { peak: true, seedOffset: peak.count * 977 });
        }, 1050);
      } else {
        endPeak(res);
      }
      return;
    }
    showMissionResult(res);
  }

  function showMissionResult(res) {
    paused = true;
    const m = run.mission;
    const cleared = res.ok && res.stars >= m.targetStars;
    const stars = res.stars || 0;
    const rows = [
      { label: '도착 온도', value: res.ok ? Math.round(res.temp) + '° · ' + C.starLabel(stars) : '배달 실패' },
      { label: '받은 팁', value: res.ok ? fmtWon(res.tip) : '0원', big: true },
      { label: '모은 코인', value: '+' + res.coins },
      { label: '충돌', value: res.hits + '회' },
      { label: '걸린 시간', value: res.timeUsed + '초 / ' + res.timeLimit + '초' },
    ];
    if (!res.ok) rows[0].value = '시간 초과';
    else if (stars < m.targetStars) rows[0].value = Math.round(res.temp) + '° · 목표 ★' + m.targetStars;

    const actions = [];
    if (cleared) {
      const next = nextMissionAfter(m);
      if (next) actions.push({ label: '다음 배달 →', cls: 'btn--primary', fn: function () { startMission(next, {}); } });
      actions.push({ label: '한 번 더', cls: 'btn--gold', fn: function () { startMission(m, {}); } });
      actions.push({ label: '홈으로', cls: 'btn--quiet', fn: function () { goHome(); } });
    } else {
      actions.push({ label: '다시 도전', cls: 'btn--primary', fn: function () { startMission(m, {}); } });
      actions.push({ label: '홈으로', cls: 'btn--quiet', fn: function () { goHome(); } });
    }
    overlay({
      badge: (C.DISTRICTS[m.districtIndex] ? C.DISTRICTS[m.districtIndex].short + ' ' + m.no + ' · ' + m.store : '배달'),
      title: cleared ? (res.perfect ? '완벽 배달!' : '배달 완료!') : (res.ok ? '별점이 모자라요' : '시간 초과!'),
      stars: res.ok ? stars : 0,
      text: cleared
        ? (res.perfect ? '★5 · 팁이 두둑해요!' : '따뜻하게 잘 도착했어요 · ★' + stars)
        : (res.ok ? '목표는 ★' + m.targetStars + ' · 조금만 더 빠르게!' : '음식이 식기 전에 도착하지 못했어요'),
      rows: rows,
      actions: actions,
      onClose: null,
    });
  }

  function endPeak(res) {
    paused = true;
    if (peak.best > (save.peakBest || 0)) {
      save.peakBest = peak.best;
      C.saveSave(save);
    }
    const actions = [
      { label: '다시 도전', cls: 'btn--primary', fn: function () { startPeak(); } },
      { label: '홈으로', cls: 'btn--quiet', fn: function () { goHome(); } },
    ];
    overlay({
      badge: '피크타임 종료',
      title: peak.best > 0 ? '오늘도 수고했어요!' : '다시 달려볼까요?',
      stars: 0,
      text: '연속 배달 ' + peak.best + '건',
      rows: [
        { label: '이번 기록', value: peak.count + '건', big: true },
        { label: '최고 기록', value: (save.peakBest || 0) + '건' },
        { label: '실패 사유', value: res && !res.ok ? '시간 초과' : '종료' },
      ],
      actions: actions,
    });
  }

  function nextMissionAfter(m) {
    const idx = C.MISSIONS.indexOf(m);
    for (let i = idx + 1; i < C.MISSIONS.length; i++) {
      if (C.missionUnlocked(save, C.MISSIONS[i])) return C.MISSIONS[i];
    }
    return null;
  }

  function startPeak() {
    peak = { active: true, count: 0, best: 0 };
    const base = C.MISSIONS[2];
    startMission(Object.assign({}, base, { pickup: 0, id: base.id }), { peak: true });
  }

  function goHome() {
    peak.active = false;
    clearTimeout(peakTimer);
    cancelAnimationFrame(raf);
    Sound.engineStop();
    run = null;
    paused = false;
    closeOverlay();
    show('home');
    renderHome();
  }

  function quitRun() {
    paused = true;
    overlay({
      badge: '잠시 쉬기',
      title: '배달을 그만둘까요?',
      stars: 0,
      text: '지금까지 모은 코인은 사라져요',
      rows: [],
      actions: [
        { label: '계속 달리기', cls: 'btn--primary', fn: function () { closeOverlay(); paused = false; lastT = performance.now(); } },
        { label: '홈으로 나가기', cls: 'btn--quiet', fn: function () { goHome(); } },
      ],
    });
  }

  /* ------------------------------------------------------------ 오버레이 */
  function overlay(o) {
    const ov = $('#overlay');
    ov.hidden = false;
    $('#ov-badge').textContent = o.badge || '';
    $('#ov-title').textContent = o.title || '';
    $('#ov-text').textContent = o.text || '';

    const starsEl = $('#ov-stars');
    starsEl.textContent = '';
    if (o.stars !== undefined) {
      for (let i = 0; i < 5; i++) {
        const s = document.createElement('i');
        s.textContent = '★';
        starsEl.appendChild(s);
        if (i < o.stars) {
          (function (el, delay) { setTimeout(function () { el.classList.add('on'); }, delay); })(s, 120 + i * 110);
        }
      }
    }

    const rowsEl = $('#ov-rows');
    rowsEl.textContent = '';
    (o.rows || []).forEach(function (r) {
      const d = document.createElement('div');
      d.className = 'row' + (r.big ? ' row--big' : '');
      const a = document.createElement('span'); a.textContent = r.label;
      const b = document.createElement('b'); b.textContent = r.value;
      d.appendChild(a); d.appendChild(b);
      rowsEl.appendChild(d);
    });

    const act = $('#ov-actions');
    act.textContent = '';
    (o.actions || []).forEach(function (a) {
      const btn = document.createElement('button');
      btn.className = 'btn ' + (a.cls || 'btn--primary');
      btn.textContent = a.label;
      btn.addEventListener('click', function () { Sound.resume(); Sound.ui(); a.fn(); });
      act.appendChild(btn);
    });
  }

  function closeOverlay() { $('#overlay').hidden = true; }

  /* ------------------------------------------------------------ 화면 전환 */
  function show(name) {
    curScreen = name;
    document.querySelectorAll('.screen').forEach(function (s) { s.classList.remove('is-on'); });
    const el = $('#screen-' + name);
    if (el) el.classList.add('is-on');
  }

  /* ------------------------------------------------------------ 홈 렌더 */
  function todayStats() {
    const key = C.dayKey(new Date());
    if (save.today && save.today.date === key) return save.today;
    return { date: key, deliveries: 0, earnings: 0, stars: 0, bestTip: 0, coins: 0, missions: [] };
  }

  function renderHome() {
    const t = todayStats();
    $('#today-date').textContent = t.date ? t.date.slice(5).replace('-', '.') : '-';
    $('#today-earn').textContent = fmtWon(t.earnings);
    $('#today-count').textContent = t.deliveries + '건';
    $('#today-star').textContent = t.deliveries ? (t.stars / t.deliveries).toFixed(1) : '0.0';
    $('#home-coins').textContent = save.coins;
    const total = C.totalStars(save);
    $('#home-stars').textContent = total;
    $('#home-deliveries').textContent = save.total.deliveries || 0;

    const next = C.nextMission(save);
    const clearedAll = C.MISSIONS.every(function (m) { return (save.stars[m.id] || 0) >= 1; });
    const food = C.FOODS.find(function (f) { return f.id === next.food; }) || C.FOODS[0];
    $('#play-sub').textContent = clearedAll
      ? '모든 구역 완료! 다시 달려요 · ' + food.emoji + ' ' + food.name
      : C.DISTRICTS[next.districtIndex].short + ' ' + next.no + ' · ' + food.emoji + ' ' + food.name + ' · ★' + next.targetStars;
    $('#btn-play .btn__label').textContent = save.total.deliveries ? '배달 시작' : '첫 배달 시작';
    $('#peak-sub').textContent = '최고 ' + (save.peakBest || 0) + '건';
    $('#app').setAttribute('data-muted', save.muted ? 'true' : 'false');
    $('#app').setAttribute('data-skin', save.skin);
    $('#app').setAttribute('data-district', next.district);
    $('#btn-sound').setAttribute('aria-pressed', save.muted ? 'true' : 'false');
  }

  /* ------------------------------------------------------------ 목록 렌더 */
  function renderMap() {
    const list = $('#district-list');
    list.textContent = '';
    $('#map-coins').textContent = save.coins;
    $('#map-stars').textContent = C.totalStars(save);
    C.DISTRICTS.forEach(function (d, di) {
      const unlocked = C.districtUnlocked(save, di);
      const box = document.createElement('div');
      box.className = 'district' + (unlocked ? '' : ' is-locked');
      const head = document.createElement('div');
      head.className = 'district__head';
      const em = document.createElement('span'); em.className = 'district__emoji'; em.textContent = d.emoji;
      const nm = document.createElement('span'); nm.className = 'district__name'; nm.textContent = d.name;
      const bl = document.createElement('span'); bl.className = 'district__blurb'; bl.textContent = d.blurb;
      const meta = document.createElement('span'); meta.className = 'district__meta';
      const got = d.missions.reduce(function (a, m) { return a + (save.stars[m.id] || 0); }, 0);
      meta.textContent = got + '/15 ★';
      head.appendChild(em); head.appendChild(nm); head.appendChild(meta);
      box.appendChild(head);
      const blurb = document.createElement('div');
      blurb.className = 'district__blurb';
      blurb.textContent = unlocked ? d.blurb : '앞 구역을 모두 완료하면 열려요';
      box.appendChild(blurb);

      const grid = document.createElement('div');
      grid.className = 'district__missions';
      d.missions.forEach(function (m) {
        const okUnlock = unlocked && C.missionUnlocked(save, m);
        const stars = save.stars[m.id] || 0;
        const b = document.createElement('button');
        b.className = 'mission' + (okUnlock ? '' : ' is-locked') + (stars ? ' is-done' : '') +
          (okUnlock && !stars ? ' is-next' : '');
        b.setAttribute('aria-label', d.short + ' ' + m.no + ' · ' + m.store + ' · 별 ' + stars);
        const no = document.createElement('span'); no.className = 'mission__no'; no.textContent = m.no;
        const fo = C.FOODS.find(function (f) { return f.id === m.food; });
        const ic = document.createElement('span'); ic.className = 'mission__food'; ic.textContent = fo ? fo.emoji : '🍽️';
        const st = document.createElement('span'); st.className = 'mission__stars';
        for (let i = 0; i < 3; i++) {
          const si = document.createElement('i');
          si.textContent = '★';
          if (i < Math.min(3, stars)) si.className = 'on';
          st.appendChild(si);
        }
        b.appendChild(no); b.appendChild(ic); b.appendChild(st);
        b.addEventListener('click', function () {
          Sound.resume(); Sound.ui();
          if (!okUnlock) { showToast(unlocked ? '앞 배달을 먼저 완료해 주세요' : '앞 구역을 완료하면 열려요', 1600); return; }
          startMission(m, {});
        });
        grid.appendChild(b);
      });
      box.appendChild(grid);
      list.appendChild(box);
    });
  }

  function renderDex() {
    const grid = $('#food-grid');
    grid.textContent = '';
    const dex = save.dex || {};
    const owned = C.FOODS.filter(function (f) { return dex[f.id] && dex[f.id].count; }).length;
    $('#dex-count').textContent = owned;
    $('#dex-coins').textContent = save.coins;
    C.FOODS.forEach(function (f) {
      const rec = dex[f.id] || { count: 0, best: 0 };
      const card = document.createElement('div');
      card.className = 'food' + (rec.count ? '' : ' is-locked');
      const em = document.createElement('div'); em.className = 'food__emoji'; em.textContent = f.emoji;
      const body = document.createElement('div'); body.className = 'food__body';
      const nm = document.createElement('div'); nm.className = 'food__name'; nm.textContent = f.name;
      const tag = document.createElement('div'); tag.className = 'food__tag'; tag.textContent = rec.count ? f.tag : '아직 배달 전';
      const keep = document.createElement('div');
      keep.className = 'food__keep' + (f.keep >= 0.95 ? ' is-good' : '');
      keep.innerHTML = '온도 유지 <b>' + Math.round(f.keep * 100) + '%</b> · 팁 +' + Math.round(f.tipBonus * 100) + '%';
      const cnt = document.createElement('div'); cnt.className = 'food__count';
      cnt.textContent = rec.count ? ('배달 ' + rec.count + '회 · 최고 ★' + rec.best) : '—';
      body.appendChild(nm); body.appendChild(tag); body.appendChild(keep); body.appendChild(cnt);
      card.appendChild(em); card.appendChild(body);
      grid.appendChild(card);
    });
  }

  function skinArt(sk) {
    return '<svg viewBox="0 0 78 46" aria-hidden="true">' +
      '<ellipse cx="39" cy="40" rx="24" ry="4" fill="rgba(90,70,50,.16)"/>' +
      '<circle cx="22" cy="34" r="6.4" fill="#453731"/><circle cx="22" cy="34" r="2.6" fill="#f3e7d6"/>' +
      '<circle cx="56" cy="34" r="6.4" fill="#453731"/><circle cx="56" cy="34" r="2.6" fill="#f3e7d6"/>' +
      '<path d="M22 34c1-9 8-15 17-15h6l11 9" fill="none" stroke="#4a3a2f" stroke-width="4" stroke-linecap="round"/>' +
      '<rect x="28" y="10" width="20" height="15" rx="5" fill="' + sk.box + '"/>' +
      '<rect x="31" y="12" width="14" height="5" rx="2.5" fill="' + sk.body + '"/>' +
      '<path d="M39 10V4" stroke="#4a3a2f" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="46" cy="6" r="5.4" fill="#ffd9c2"/>' +
      '<path d="M40.6 5.4a5.4 5.4 0 0 1 10.8 0z" fill="' + sk.accent + '"/>' +
      '</svg>';
  }

  function renderGarage() {
    $('#garage-coins').textContent = save.coins;
    const ul = $('#upgrade-list');
    ul.textContent = '';
    C.UPGRADES.forEach(function (u) {
      const lv = save.upgrades[u.id] || 0;
      const cost = C.upgradeCost(u.id, lv);
      const box = document.createElement('div');
      box.className = 'up';
      const em = document.createElement('div'); em.className = 'up__emoji'; em.textContent = u.emoji;
      const body = document.createElement('div'); body.className = 'up__body';
      const nm = document.createElement('div'); nm.className = 'up__name';
      nm.textContent = u.name + ' Lv.' + lv;
      const ds = document.createElement('div'); ds.className = 'up__desc'; ds.textContent = u.desc;
      const pips = document.createElement('div'); pips.className = 'pips';
      for (let i = 0; i < u.max; i++) {
        const p = document.createElement('i');
        if (i < lv) p.className = 'on';
        pips.appendChild(p);
      }
      body.appendChild(nm); body.appendChild(ds); body.appendChild(pips);
      const btn = document.createElement('button');
      if (cost === null) {
        btn.className = 'up__buy is-max'; btn.textContent = '최고';
        btn.disabled = true;
      } else {
        btn.className = 'up__buy' + (save.coins < cost ? ' is-off' : '');
        btn.textContent = '🪙 ' + cost;
        btn.dataset.up = u.id;
        btn.setAttribute('aria-label', u.name + ' 업그레이드 ' + cost + '코인');
        btn.addEventListener('click', function () {
          Sound.resume();
          if (C.buyUpgrade(save, u.id)) {
            Sound.coin(); C.saveSave(save); renderGarage(); renderHome();
          } else { Sound.fail(); showToast('코인이 모자라요', 1200); }
        });
      }
      box.appendChild(em); box.appendChild(body); box.appendChild(btn);
      ul.appendChild(box);
    });

    const sl = $('#skin-list');
    sl.textContent = '';
    sl.className = 'skin-list skins';
    C.SKINS.forEach(function (sk) {
      const owned = save.skins.indexOf(sk.id) >= 0;
      const on = save.skin === sk.id;
      const b = document.createElement('button');
      b.className = 'skin' + (on ? ' is-on' : '');
      b.dataset.skinId = sk.id;
      b.setAttribute('aria-label', sk.name + (owned ? ' 착용' : ' ' + sk.cost + '코인'));
      const art = document.createElement('div');
      art.className = 'skin__art';
      art.style.background = 'linear-gradient(160deg,' + shade(sk.body, 0.72) + ',' + shade(sk.body, 0.5) + ')';
      art.innerHTML = skinArt(sk);
      const nm = document.createElement('div'); nm.className = 'skin__name'; nm.textContent = sk.name;
      const st = document.createElement('div'); st.className = 'skin__state';
      st.textContent = on ? '사용 중' : (owned ? '착용하기' : '🪙 ' + sk.cost);
      b.appendChild(art); b.appendChild(nm); b.appendChild(st);
      b.addEventListener('click', function () {
        Sound.resume();
        if (owned) { save.skin = sk.id; C.saveSave(save); Sound.ui(); renderGarage(); renderHome(); }
        else if (C.buySkin(save, sk.id)) { Sound.coin(); C.saveSave(save); renderGarage(); renderHome(); showToast(sk.name + ' 해금!', 1400); }
        else { Sound.fail(); showToast('코인이 모자라요', 1200); }
      });
      sl.appendChild(b);
    });
  }

  function renderSettle(force) {
    const t = todayStats();
    const avg = t.deliveries ? (t.stars / t.deliveries).toFixed(1) : '0.0';
    overlay({
      badge: '하루 일당 정산',
      title: t.deliveries ? '오늘의 배달 정산' : '오늘은 아직 쉬는 중',
      stars: 0,
      text: t.date.replace(/-/g, '.') + ' 기준',
      rows: [
        { label: '배달 건수', value: t.deliveries + '건' },
        { label: '오늘 매출', value: fmtWon(t.earnings), big: true },
        { label: '평균 별점', value: '★ ' + avg },
        { label: '최고 팁', value: fmtWon(t.bestTip) },
        { label: '모은 코인', value: '+' + t.coins },
        { label: '누적 배달', value: (save.total.deliveries || 0) + '건' },
      ],
      actions: [{ label: '닫기', cls: 'btn--primary', fn: function () { closeOverlay(); } }],
    });
    if (t.deliveries) {
      save.lastSettle = t.date;
      C.saveSave(save);
    }
    return force;
  }

  /* -------------------------------------------------------------- 입력 -- */
  function doMove(dir) {
    if (!run || paused || run.finished) return;
    if (run.move(dir)) Sound.tone(520, 0.05, 'sine', 0.05);
  }

  function doBoost() {
    if (!run || paused || run.finished) return;
    if (run.boost()) { /* 사운드는 이벤트로 */ }
  }

  function bindTap(el, fn) {
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      Sound.resume();
      fn();
    });
  }

  function bindUi() {
    bindTap($('#btn-play'), function () { startMission(C.nextMission(save), {}); });
    bindTap($('#btn-peak'), function () { Sound.ui(); startPeak(); });
    bindTap($('#btn-map'), function () { Sound.ui(); renderMap(); show('map'); });
    bindTap($('#btn-dex'), function () { Sound.ui(); renderDex(); show('dex'); });
    bindTap($('#btn-garage'), function () { Sound.ui(); renderGarage(); show('garage'); });
    bindTap($('#btn-settle'), function () { Sound.ui(); renderSettle(); });
    bindTap($('#btn-map-back'), function () { show('home'); renderHome(); });
    bindTap($('#btn-dex-back'), function () { show('home'); renderHome(); });
    bindTap($('#btn-garage-back'), function () { show('home'); renderHome(); });
    bindTap($('#btn-quit'), function () { quitRun(); });
    bindTap($('#btn-left'), function () { doMove(-1); });
    bindTap($('#btn-right'), function () { doMove(1); });
    bindTap($('#btn-boost'), function () { doBoost(); });

    const toggleMute = function () {
      save.muted = !save.muted;
      Sound.setMuted(save.muted);
      C.saveSave(save);
      $('#app').setAttribute('data-muted', save.muted ? 'true' : 'false');
      $('#btn-sound').setAttribute('aria-pressed', save.muted ? 'true' : 'false');
      $('#btn-mute').setAttribute('aria-pressed', save.muted ? 'true' : 'false');
      if (!save.muted) { Sound.resume(); Sound.ui(); }
    };
    bindTap($('#btn-sound'), toggleMute);
    bindTap($('#btn-mute'), toggleMute);

    const stage = $('#stage');
    stage.addEventListener('pointerdown', function (e) {
      swipe = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    stage.addEventListener('pointerup', function (e) {
      if (!swipe) return;
      const dx = e.clientX - swipe.x;
      const dy = e.clientY - swipe.y;
      if (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy)) doMove(dx > 0 ? 1 : -1);
      else if (Math.abs(dy) < 20 && performance.now() - swipe.t < 400) doBoost();
      swipe = null;
    });
    stage.addEventListener('pointercancel', function () { swipe = null; });

    document.addEventListener('keydown', function (e) {
      if (curScreen !== 'play') return;
      if (e.key === 'ArrowLeft') { doMove(-1); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { doMove(1); e.preventDefault(); }
      else if (e.key === ' ' || e.key === 'ArrowUp') { doBoost(); e.preventDefault(); }
      else if (e.key === 'Escape') { quitRun(); }
    });

    let rt = 0;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () { if (curScreen === 'play') layout(); }, 120);
    });
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(function () { if (curScreen === 'play') layout(); });
      ro.observe($('#stage'));
    }
  }

  /* -------------------------------------------------------------- 시작 -- */
  function boot() {
    Sound.setMuted(!!save.muted);
    bindUi();
    renderHome();
    show('home');
    $('#app').setAttribute('data-muted', save.muted ? 'true' : 'false');

    // 하루 첫 방문 · 오늘 배달이 있으면 정산 카드 한 번
    const t = todayStats();
    if (t.deliveries > 0 && save.lastSettle !== t.date) {
      setTimeout(function () { renderSettle(); }, 700);
    }
    // 자동 저장 · 탭을 벗어나면 잠시 멈춤
    document.addEventListener('visibilitychange', function () {
      C.saveSave(save);
      if (document.hidden) {
        if (run && !run.finished) { paused = true; hiddenPause = true; }
      } else if (hiddenPause) {
        hiddenPause = false;
        if ($('#overlay').hidden) { paused = false; lastT = performance.now(); }
      }
    });
  }

  /* 테스트용 훅 */
  window.DR_TEST = {
    save: function () { return JSON.parse(JSON.stringify(save)); },
    setSave: function (patch) { Object.assign(save, patch); C.saveSave(save); renderHome(); },
    resetSave: function () { save = C.defaultSave(); C.saveSave(save); renderHome(); },
    start: function (id, opts) { startMission(C.missionById(id), opts || {}); },
    startPeak: function () { startPeak(); },
    state: function () { return run ? JSON.parse(JSON.stringify(run.state())) : null; },
    peak: function () { return { active: peak.active, count: peak.count, best: peak.best }; },
    runInfo: function () {
      if (!run) return null;
      return {
        obstacles: run.obstacles.map(function (o) { return { at: o.at, lane: o.lane, type: o.type, hit: o.hit }; }),
        pickups: run.pickups.map(function (p) { return { at: p.at, lane: p.lane, kind: p.kind, taken: p.taken }; }),
        shop: { at: run.shop.at, lane: run.shop.lane },
        door: { at: run.door.at, lane: run.door.lane },
        phase: run.phase, distance: run.distance, lane: run.lane,
        timeLimit: run.timeLimit, temp: run.temp, speed: run.currentSpeed(),
        boostReadyAt: run.boostReadyAt, elapsed: run.elapsed,
        mission: { id: run.mission.id, store: run.mission.store, customer: run.mission.customer, targetStars: run.mission.targetStars },
      };
    },
    step: function (seconds) {
      if (!run) return null;
      const dt = 1 / 60;
      let left = seconds;
      while (left > 0) { run.update(Math.min(dt, left)); left -= dt; }
      drainEvents(); updateHud();
      return run ? JSON.parse(JSON.stringify(run.state())) : null;
    },
    tap: function (dir) { doMove(dir); },
    boost: function () { doBoost(); },
    screen: function () { return curScreen; },
    overlay: function () {
      const ov = $('#overlay');
      return {
        visible: !ov.hidden,
        title: $('#ov-title').textContent,
        text: $('#ov-text').textContent,
        rows: Array.from(document.querySelectorAll('#ov-rows .row')).map(function (r) { return r.textContent; }),
        actions: Array.from(document.querySelectorAll('#ov-actions .btn')).map(function (b) { return b.textContent; }),
      };
    },
    clickOverlay: function (label) {
      const btns = Array.from(document.querySelectorAll('#ov-actions .btn'));
      const b = btns.find(function (x) { return x.textContent.indexOf(label) >= 0; });
      if (b) { b.click(); return true; }
      return false;
    },
    layout: function () {
      const r = $('#stage').getBoundingClientRect();
      return { W: view.W, H: view.H, roadW: view.roadW, pxPerM: view.pxPerM, playerY: view.playerY, stage: { x: r.x, y: r.y, w: r.width, h: r.height } };
    },
    renderHome: renderHome,
    renderMap: renderMap,
    renderDex: renderDex,
    renderGarage: renderGarage,
    renderSettle: renderSettle,
    show: show,
    todayStats: todayStats,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
