/* ==========================================================================
   🪙 행운의 코인 푸셔 · LUCKY COIN PUSHER — 화면 · 입력 · 사운드
   ========================================================================== */
(function () {
  'use strict';

  const CP = window.CP;
  const $ = function (s) { return document.querySelector(s); };
  const $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  /* ---------------------------------------------------------------- 상태 */
  let save = CP.loadSave();
  let sim = null;
  let playing = false;
  let slotBusy = false;
  let slotQueue = 0;
  let lastLevel = CP.levelFor(save);
  let aim = null;
  let forcedSlot = null;
  let hintUntil = 0;

  const fx = { pops: 0, parts: [], shake: 0, t: 0, flash: 0, flashColor: '#fff' };

  /* ---------------------------------------------------------------- 캔버스 */
  const canvas = $('#board');
  const ctx = canvas.getContext('2d');
  const L = { W: 0, H: 0, dpr: 1, cx: 0, backY: 0, frontY: 0, backHW: 0, frontHW: 0, tilt: 0.54, pushH: 24, exp: 1.7 };
  let bg = null;

  function px(x, z) {
    const s = z <= 0 ? 0 : z >= 1 ? 1 : z;
    const e = Math.pow(s, L.exp);
    const y = L.backY + (L.frontY - L.backY) * e;
    const hw = L.backHW + (L.frontHW - L.backHW) * s;
    return { x: L.cx + x * hw, y: y, k: hw / L.frontHW, s: s };
  }

  function layoutCanvas() {
    const stage = $('#stage');
    const r = stage.getBoundingClientRect();
    const w = Math.max(240, Math.round(r.width || window.innerWidth));
    const h = Math.max(320, Math.round(r.height || (window.innerHeight - 160)));
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const changed = (w !== L.W || h !== L.H || dpr !== L.dpr);
    L.W = w; L.H = h; L.dpr = dpr; L.cx = w / 2;
    L.frontHW = Math.min(w * 0.472, h * 0.325);
    L.backHW = L.frontHW * 0.795;
    L.backY = Math.round(Math.max(96, h * 0.142));
    L.frontY = Math.round(h * 0.838);
    L.pushH = Math.max(16, Math.min(30, Math.round(h * 0.04)));
    if (!changed) return;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintBg();
  }

  /* ---------------------------------------------------------------- 스프라이트 */
  function key(deg) { return deg; }

  function makeCoinSprite(silver) {
    const S = 128, c = document.createElement('canvas');
    c.width = S; c.height = S;
    const g = c.getContext('2d');
    const cx = S / 2, cy = S / 2, R = S * 0.47;
    g.save();
    // 두께
    g.beginPath(); g.arc(cx, cy + 3, R, 0, 6.2832);
    g.fillStyle = silver ? '#8f9dab' : '#b8790a'; g.fill();
    // 앞면
    const grd = g.createRadialGradient(cx - R * 0.32, cy - R * 0.36, R * 0.12, cx, cy, R);
    if (silver) { grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.45, '#e3edf5'); grd.addColorStop(1, '#9fb3c4'); }
    else { grd.addColorStop(0, '#fff8d2'); grd.addColorStop(0.38, '#ffd24e'); grd.addColorStop(0.8, '#f5ac14'); grd.addColorStop(1, '#d98f0a'); }
    g.beginPath(); g.arc(cx, cy, R, 0, 6.2832); g.fillStyle = grd; g.fill();
    // 테두리 링
    g.lineWidth = S * 0.06;
    g.strokeStyle = silver ? 'rgba(110,132,155,.6)' : 'rgba(170,106,6,.72)';
    g.beginPath(); g.arc(cx, cy, R * 0.86, 0, 6.2832); g.stroke();
    g.lineWidth = S * 0.022;
    g.strokeStyle = silver ? 'rgba(255,255,255,.85)' : 'rgba(255,246,190,.9)';
    g.beginPath(); g.arc(cx, cy, R * 0.97, 0, 6.2832); g.stroke();
    // 별
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const rr = i % 2 ? R * 0.30 : R * 0.60;
      const px2 = cx + Math.cos(a) * rr, py2 = cy + Math.sin(a) * rr;
      if (i === 0) g.moveTo(px2, py2); else g.lineTo(px2, py2);
    }
    g.closePath();
    g.fillStyle = silver ? 'rgba(120,145,170,.45)' : 'rgba(214,141,10,.55)';
    g.fill();
    // 하이라이트
    g.beginPath(); g.ellipse(cx - R * 0.34, cy - R * 0.42, R * 0.34, R * 0.19, -0.7, 0, 6.2832);
    g.fillStyle = 'rgba(255,255,255,.7)'; g.fill();
    g.restore();
    return c;
  }

  function makePrizeSprite(id) {
    const S = 128, c = document.createElement('canvas');
    c.width = S; c.height = S;
    const g = c.getContext('2d');
    g.translate(S / 2, S / 2 + 4);
    g.scale(S / 100, S / 100);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    const gold = g.createLinearGradient(0, -34, 0, 30);
    gold.addColorStop(0, '#fff2b4'); gold.addColorStop(0.45, '#ffcf57'); gold.addColorStop(1, '#e39a10');
    const goldEdge = '#c9860c';
    const silver = g.createLinearGradient(0, -34, 0, 28);
    silver.addColorStop(0, '#ffffff'); silver.addColorStop(0.5, '#dfe9f2'); silver.addColorStop(1, '#a7b9c9');

    switch (id) {
      case 'cat': {
        g.fillStyle = silver; g.strokeStyle = '#8fa5b8'; g.lineWidth = 2.4;
        g.beginPath(); g.moveTo(16, 12); g.quadraticCurveTo(34, 4, 30, 20); g.quadraticCurveTo(24, 26, 16, 12); g.fill(); g.stroke();
        g.fillStyle = gold; g.strokeStyle = goldEdge;
        g.beginPath(); g.moveTo(-20, -12); g.lineTo(-9, -28); g.lineTo(-1, -14); g.closePath(); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(20, -12); g.lineTo(9, -28); g.lineTo(1, -14); g.closePath(); g.fill(); g.stroke();
        g.beginPath(); g.ellipse(0, 0, 25, 22, 0, 0, 6.2832); g.fill(); g.stroke();
        g.fillStyle = '#8a5a12';
        g.beginPath(); g.ellipse(-8, -3, 2.6, 3.4, 0, 0, 6.2832); g.fill();
        g.beginPath(); g.ellipse(8, -3, 2.6, 3.4, 0, 0, 6.2832); g.fill();
        g.beginPath(); g.moveTo(-3, 5); g.lineTo(3, 5); g.lineTo(0, 9); g.closePath(); g.fill();
        g.strokeStyle = '#8a5a12'; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(-2, 9); g.quadraticCurveTo(-7, 13, -11, 10); g.stroke();
        g.beginPath(); g.moveTo(2, 9); g.quadraticCurveTo(7, 13, 11, 10); g.stroke();
        g.strokeStyle = 'rgba(138,90,18,.6)';
        g.beginPath(); g.moveTo(-13, 6); g.lineTo(-24, 3); g.moveTo(-13, 9); g.lineTo(-23, 11); g.stroke();
        g.beginPath(); g.moveTo(13, 6); g.lineTo(24, 3); g.moveTo(13, 9); g.lineTo(23, 11); g.stroke();
        g.fillStyle = '#ff6b6b'; g.beginPath(); g.ellipse(0, 15, 14, 3.4, 0, 0, 6.2832); g.fill();
        g.fillStyle = '#ffd257'; g.beginPath(); g.arc(0, 15, 3.2, 0, 6.2832); g.fill();
        break;
      }
      case 'crown': {
        g.fillStyle = gold; g.strokeStyle = goldEdge; g.lineWidth = 2.6;
        g.beginPath();
        g.moveTo(-27, 16); g.lineTo(-29, -16); g.lineTo(-14, -2); g.lineTo(0, -24);
        g.lineTo(14, -2); g.lineTo(29, -16); g.lineTo(27, 16); g.closePath();
        g.fill(); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.5)';
        g.beginPath(); g.moveTo(-27, 6); g.lineTo(27, 6); g.lineTo(27, 10); g.lineTo(-27, 10); g.closePath(); g.fill();
        const gems = [['#ff5d6c', -18], ['#59c9f5', 0], ['#7ee0a8', 18]];
        gems.forEach(function (it) {
          g.beginPath(); g.arc(it[1], 1, 5.4, 0, 6.2832);
          g.fillStyle = it[0]; g.fill();
          g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.6; g.stroke();
        });
        g.fillStyle = '#fff6cf';
        [[-29, -16], [0, -24], [29, -16]].forEach(function (p) {
          g.beginPath(); g.arc(p[0], p[1], 3.6, 0, 6.2832); g.fill();
        });
        break;
      }
      case 'diamond': {
        g.fillStyle = '#8ce3f7'; g.strokeStyle = '#2f9dc4'; g.lineWidth = 2.4;
        g.beginPath();
        g.moveTo(-26, -8); g.lineTo(-12, -26); g.lineTo(12, -26); g.lineTo(26, -8); g.lineTo(0, 28); g.closePath();
        g.fill(); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.55)';
        g.beginPath(); g.moveTo(-26, -8); g.lineTo(-12, -26); g.lineTo(-4, -8); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(-4, -8); g.lineTo(4, -8); g.lineTo(0, 28); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(47,157,196,.65)'; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(-26, -8); g.lineTo(26, -8); g.moveTo(-12, -26); g.lineTo(-4, -8);
        g.moveTo(12, -26); g.lineTo(4, -8); g.moveTo(-4, -8); g.lineTo(0, 28); g.moveTo(4, -8); g.lineTo(0, 28);
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,.9)';
        g.beginPath(); g.ellipse(-11, -16, 6, 3, -0.6, 0, 6.2832); g.fill();
        break;
      }
      case 'trophy': {
        g.fillStyle = gold; g.strokeStyle = goldEdge; g.lineWidth = 2.6;
        g.beginPath();
        g.moveTo(-20, -24); g.lineTo(20, -24);
        g.quadraticCurveTo(18, 6, 0, 10); g.quadraticCurveTo(-18, 6, -20, -24); g.closePath();
        g.fill(); g.stroke();
        g.lineWidth = 4; g.strokeStyle = goldEdge;
        g.beginPath(); g.arc(-22, -14, 9, 1.2, 5.2); g.stroke();
        g.beginPath(); g.arc(22, -14, 9, -2.0, 3.0); g.stroke();
        g.fillStyle = gold; g.strokeStyle = goldEdge; g.lineWidth = 2.4;
        g.beginPath(); g.rect(-4, 10, 8, 10); g.fill(); g.stroke();
        g.beginPath(); g.roundRect ? g.roundRect(-16, 20, 32, 8, 3) : g.rect(-16, 20, 32, 8);
        g.fill(); g.stroke();
        g.fillStyle = '#fff3b8';
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + i * Math.PI / 5;
          const rr = i % 2 ? 4 : 9;
          const xxx = Math.cos(a) * rr, yyy = -12 + Math.sin(a) * rr;
          if (i === 0) g.moveTo(xxx, yyy); else g.lineTo(xxx, yyy);
        }
        g.closePath(); g.fill();
        break;
      }
      case 'robot': {
        g.fillStyle = silver; g.strokeStyle = '#7f95a8'; g.lineWidth = 2.4;
        g.beginPath(); g.roundRect ? g.roundRect(-22, -18, 44, 38, 10) : g.rect(-22, -18, 44, 38);
        g.fill(); g.stroke();
        g.fillStyle = '#8fd7f0'; g.strokeStyle = '#4d9ec0';
        g.beginPath(); g.roundRect ? g.roundRect(-17, -12, 34, 20, 7) : g.rect(-17, -12, 34, 20);
        g.fill(); g.stroke();
        g.fillStyle = '#2b6b86';
        g.beginPath(); g.arc(-8, -2, 3.4, 0, 6.2832); g.fill();
        g.beginPath(); g.arc(8, -2, 3.4, 0, 6.2832); g.fill();
        g.fillStyle = '#ffb34d';
        g.beginPath(); g.arc(-8, -3.2, 1.2, 0, 6.2832); g.fill();
        g.beginPath(); g.arc(8, -3.2, 1.2, 0, 6.2832); g.fill();
        g.strokeStyle = '#4d9ec0'; g.lineWidth = 1.8;
        g.beginPath(); g.moveTo(-8, 12); g.lineTo(-2, 12); g.moveTo(3, 12); g.lineTo(9, 12); g.stroke();
        g.strokeStyle = '#7f95a8'; g.lineWidth = 2.6;
        g.beginPath(); g.moveTo(0, -18); g.lineTo(0, -27); g.stroke();
        g.fillStyle = '#ff7a6b';
        g.beginPath(); g.arc(0, -30, 4, 0, 6.2832); g.fill();
        g.fillStyle = '#cdd9e4';
        g.beginPath(); g.roundRect ? g.roundRect(-28, -8, 6, 14, 3) : g.rect(-28, -8, 6, 14); g.fill();
        g.beginPath(); g.roundRect ? g.roundRect(22, -8, 6, 14, 3) : g.rect(22, -8, 6, 14); g.fill();
        break;
      }
      case 'heart': {
        const hg = g.createLinearGradient(0, -26, 0, 26);
        hg.addColorStop(0, '#ff9a9a'); hg.addColorStop(1, '#e0303f');
        g.fillStyle = hg; g.strokeStyle = '#b81f2c'; g.lineWidth = 2.6;
        g.beginPath();
        g.moveTo(0, 24);
        g.bezierCurveTo(-30, 4, -30, -22, -12, -22);
        g.bezierCurveTo(-4, -22, 0, -15, 0, -11);
        g.bezierCurveTo(0, -15, 4, -22, 12, -22);
        g.bezierCurveTo(30, -22, 30, 4, 0, 24);
        g.closePath(); g.fill(); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.7)';
        g.beginPath(); g.ellipse(-13, -10, 7, 4.4, -0.6, 0, 6.2832); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(0, -11); g.lineTo(0, 20); g.stroke();
        break;
      }
      case 'key': {
        g.strokeStyle = goldEdge; g.fillStyle = gold; g.lineWidth = 2.6;
        g.beginPath(); g.arc(-2, -16, 11, 0, 6.2832); g.fill(); g.stroke();
        g.fillStyle = '#fff6cf';
        g.beginPath(); g.arc(-2, -16, 5.4, 0, 6.2832); g.fill();
        g.fillStyle = gold;
        g.beginPath(); g.rect(-6, -6, 9, 32); g.fill(); g.stroke();
        g.beginPath(); g.rect(3, 16, 11, 7); g.fill(); g.stroke();
        g.beginPath(); g.rect(3, 6, 8, 6); g.fill(); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.6)';
        g.beginPath(); g.rect(-4, -4, 2.6, 26); g.fill();
        break;
      }
      case 'marble': {
        const mg = g.createLinearGradient(-26, -26, 26, 26);
        mg.addColorStop(0, '#ffe08a'); mg.addColorStop(0.32, '#ff9ecd');
        mg.addColorStop(0.62, '#8fd0ff'); mg.addColorStop(1, '#a4f0c8');
        g.fillStyle = mg; g.beginPath(); g.arc(0, 0, 26, 0, 6.2832); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2.4;
        g.beginPath(); g.arc(0, 0, 26, 0, 6.2832); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3.2;
        g.beginPath(); g.arc(-4, 4, 16, -2.4, 0.4); g.stroke();
        g.beginPath(); g.arc(6, -6, 10, 1.2, 3.6); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.92)';
        g.beginPath(); g.ellipse(-9, -12, 8, 5, -0.7, 0, 6.2832); g.fill();
        break;
      }
      case 'rabbit': {
        g.fillStyle = silver; g.strokeStyle = '#8fa5b8'; g.lineWidth = 2.4;
        g.beginPath(); g.ellipse(-9, -22, 6.5, 15, -0.16, 0, 6.2832); g.fill(); g.stroke();
        g.beginPath(); g.ellipse(9, -22, 6.5, 15, 0.16, 0, 6.2832); g.fill(); g.stroke();
        g.fillStyle = '#ffc9d8';
        g.beginPath(); g.ellipse(-9, -21, 2.8, 9, -0.16, 0, 6.2832); g.fill();
        g.beginPath(); g.ellipse(9, -21, 2.8, 9, 0.16, 0, 6.2832); g.fill();
        g.fillStyle = silver; g.strokeStyle = '#8fa5b8';
        g.beginPath(); g.ellipse(0, 2, 20, 18, 0, 0, 6.2832); g.fill(); g.stroke();
        g.fillStyle = '#5c7386';
        g.beginPath(); g.arc(-7, -1, 2.4, 0, 6.2832); g.fill();
        g.beginPath(); g.arc(7, -1, 2.4, 0, 6.2832); g.fill();
        g.fillStyle = '#ff9bb2';
        g.beginPath(); g.moveTo(-3, 5); g.lineTo(3, 5); g.lineTo(0, 8); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,155,178,.5)';
        g.beginPath(); g.arc(-12, 7, 4.4, 0, 6.2832); g.fill();
        g.beginPath(); g.arc(12, 7, 4.4, 0, 6.2832); g.fill();
        break;
      }
      case 'clover': {
        g.strokeStyle = '#3f9e52'; g.lineWidth = 4; g.lineCap = 'round';
        g.beginPath(); g.moveTo(0, 2); g.quadraticCurveTo(4, 16, -2, 26); g.stroke();
        const cg = g.createLinearGradient(-20, -24, 20, 16);
        cg.addColorStop(0, '#9ae870'); cg.addColorStop(1, '#3fa354');
        g.fillStyle = cg; g.strokeStyle = '#2f8342'; g.lineWidth = 2;
        [[0, -13, 0], [13, 0, 1], [0, 13, 2], [-13, 0, 3]].forEach(function (p, i) {
          g.save(); g.translate(p[0], p[1]); g.rotate(i * Math.PI / 2);
          g.beginPath(); g.moveTo(0, 0);
          g.bezierCurveTo(-12, -6, -12, -18, 0, -14);
          g.bezierCurveTo(12, -18, 12, -6, 0, 0);
          g.closePath(); g.fill(); g.stroke();
          g.restore();
        });
        g.fillStyle = '#2f8342'; g.beginPath(); g.arc(0, 0, 2.6, 0, 6.2832); g.fill();
        break;
      }
      case 'candy': {
        g.fillStyle = '#ff8fb0'; g.strokeStyle = '#d9557c'; g.lineWidth = 2.4;
        g.beginPath(); g.moveTo(-20, 0); g.lineTo(-32, -10); g.lineTo(-32, 10); g.closePath(); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(20, 0); g.lineTo(32, -10); g.lineTo(32, 10); g.closePath(); g.fill(); g.stroke();
        g.beginPath(); g.arc(0, 0, 21, 0, 6.2832); g.fill(); g.stroke();
        g.strokeStyle = '#fff2f7'; g.lineWidth = 3.4;
        g.beginPath(); g.arc(0, 0, 15, -0.4, 2.2); g.stroke();
        g.beginPath(); g.arc(0, 0, 9, 2.6, 5.0); g.stroke();
        g.beginPath(); g.arc(0, 0, 3.4, -0.8, 1.6); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.75)';
        g.beginPath(); g.ellipse(-7, -9, 5, 3.2, -0.6, 0, 6.2832); g.fill();
        break;
      }
      case 'fish': {
        g.fillStyle = gold; g.strokeStyle = goldEdge; g.lineWidth = 2.4;
        g.beginPath(); g.moveTo(24, 0); g.lineTo(10, -12); g.lineTo(10, 12); g.closePath(); g.fill(); g.stroke();
        g.beginPath(); g.ellipse(-4, 0, 22, 16, 0, 0, 6.2832); g.fill(); g.stroke();
        g.fillStyle = 'rgba(255,246,190,.75)';
        g.beginPath(); g.ellipse(-4, 4, 16, 8, 0, 0, 6.2832); g.fill();
        g.fillStyle = '#fff';
        g.beginPath(); g.arc(-14, -5, 5, 0, 6.2832); g.fill();
        g.fillStyle = '#7a4a06';
        g.beginPath(); g.arc(-15, -5, 2.6, 0, 6.2832); g.fill();
        g.strokeStyle = 'rgba(201,134,12,.85)'; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(-2, -16); g.quadraticCurveTo(4, -6, -2, 2); g.stroke();
        g.beginPath(); g.moveTo(6, -14); g.quadraticCurveTo(12, -5, 6, 3); g.stroke();
        break;
      }
      case 'bottle': {
        g.fillStyle = 'rgba(214,240,255,.92)'; g.strokeStyle = '#7fb6d6'; g.lineWidth = 2.4;
        g.beginPath(); g.roundRect ? g.roundRect(-19, -20, 38, 44, 10) : g.rect(-19, -20, 38, 44);
        g.fill(); g.stroke();
        g.fillStyle = '#ffb84d';
        g.beginPath(); g.roundRect ? g.roundRect(-15, -28, 30, 10, 4) : g.rect(-15, -28, 30, 10);
        g.fill(); g.stroke();
        const candies = [['#ff8fb0', -8, -4], ['#8fd0ff', 6, 2], ['#a4e88a', -5, 12], ['#ffd257', 9, 12], ['#c9a6f5', 1, 20]];
        candies.forEach(function (k) {
          g.beginPath(); g.arc(k[1], k[2], 5.2, 0, 6.2832);
          g.fillStyle = k[0]; g.fill();
          g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.2; g.stroke();
        });
        g.fillStyle = 'rgba(255,255,255,.7)';
        g.beginPath(); g.ellipse(-11, -12, 3.4, 9, 0.2, 0, 6.2832); g.fill();
        break;
      }
      default: { /* helmet */
        g.fillStyle = '#f4fafe'; g.strokeStyle = '#8fb4cc'; g.lineWidth = 2.6;
        g.beginPath(); g.arc(0, 0, 25, 0, 6.2832); g.fill(); g.stroke();
        const vg = g.createLinearGradient(-14, -12, 14, 10);
        vg.addColorStop(0, '#7fd4f5'); vg.addColorStop(1, '#2f6f9e');
        g.beginPath(); g.ellipse(0, 1, 15, 12, 0, 0, 6.2832);
        g.fillStyle = vg; g.fill();
        g.strokeStyle = '#4d8fb5'; g.lineWidth = 1.8; g.stroke();
        g.fillStyle = 'rgba(255,255,255,.65)';
        g.beginPath(); g.ellipse(-6, -4, 5, 3.4, -0.6, 0, 6.2832); g.fill();
        g.fillStyle = '#ffd257'; g.strokeStyle = goldEdge; g.lineWidth = 1.6;
        g.beginPath(); g.roundRect ? g.roundRect(-8, 16, 16, 5, 2) : g.rect(-8, 16, 16, 5); g.fill(); g.stroke();
        g.strokeStyle = '#9fc3d8'; g.lineWidth = 2;
        g.beginPath(); g.arc(0, 0, 20, 3.5, 5.9); g.stroke();
      }
    }
    return c;
  }

  function makeSymbolSprite(id) {
    const S = 64, c = document.createElement('canvas');
    c.width = S; c.height = S;
    const g = c.getContext('2d');
    g.translate(S / 2, S / 2);
    g.scale(S / 64, S / 64);
    g.lineJoin = 'round'; g.lineCap = 'round';
    const gold = g.createLinearGradient(0, -22, 0, 22);
    gold.addColorStop(0, '#ffe887'); gold.addColorStop(0.5, '#ffbd2b'); gold.addColorStop(1, '#d88a06');
    function coin(cx, cy, r) {
      g.beginPath(); g.arc(cx, cy + 1.5, r, 0, 6.2832);
      g.fillStyle = '#c9860c'; g.fill();
      g.beginPath(); g.arc(cx, cy, r, 0, 6.2832);
      g.fillStyle = gold; g.fill();
      g.strokeStyle = 'rgba(255,250,214,.95)'; g.lineWidth = 2.6;
      g.beginPath(); g.arc(cx, cy, r * 0.66, 0, 6.2832); g.stroke();
      g.strokeStyle = 'rgba(170,105,6,.55)'; g.lineWidth = 2;
      g.beginPath(); g.arc(cx, cy, r - 1, 0, 6.2832); g.stroke();
    }
    switch (id) {
      case 'coins':
        coin(-9, 6, 13); coin(9, 6, 13); coin(0, -8, 14);
        break;
      case 'shower': {
        g.fillStyle = '#d8ecf7'; g.strokeStyle = '#6d9db8'; g.lineWidth = 2.6;
        g.beginPath();
        g.arc(-9, -14, 10, 0, 6.2832); g.arc(6, -17, 12, 0, 6.2832); g.arc(15, -9, 8, 0, 6.2832);
        g.fill(); g.stroke();
        g.beginPath(); g.rect(-19, -14, 42, 10); g.fill();
        coin(-11, 8, 6); coin(0, 16, 6); coin(11, 8, 6);
        break;
      }
      case 'giant':
        coin(0, 2, 22);
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + i * Math.PI / 5;
          const rr = i % 2 ? 4.5 : 10;
          const xx = Math.cos(a) * rr, yy = 2 + Math.sin(a) * rr;
          if (i === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
        }
        g.closePath(); g.fillStyle = '#c9860c'; g.fill();
        break;
      case 'wall': {
        const sh = g.createLinearGradient(0, -24, 0, 24);
        sh.addColorStop(0, '#a9f0d8'); sh.addColorStop(1, '#45b997');
        g.beginPath();
        g.moveTo(0, -23); g.lineTo(20, -15); g.lineTo(20, 4);
        g.quadraticCurveTo(20, 18, 0, 24); g.quadraticCurveTo(-20, 18, -20, 4);
        g.lineTo(-20, -15); g.closePath();
        g.fillStyle = sh; g.fill();
        g.strokeStyle = '#2b7f68'; g.lineWidth = 3; g.stroke();
        g.beginPath(); g.moveTo(-7, 0); g.lineTo(-1, 7); g.lineTo(9, -7);
        g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.stroke();
        break;
      }
      case 'prize':
        g.fillStyle = '#ffd166'; g.strokeStyle = '#c1810b'; g.lineWidth = 2.8;
        g.beginPath(); g.rect(-19, -6, 38, 24); g.fill(); g.stroke();
        g.fillStyle = '#ffb3c1';
        g.beginPath(); g.rect(-21, -14, 42, 10); g.fill(); g.stroke();
        g.fillStyle = '#ff5d80';
        g.beginPath(); g.rect(-4.5, -14, 9, 32); g.fill(); g.stroke();
        g.lineWidth = 3.4; g.beginPath(); g.arc(-8, -18, 6, 0.4, 4.2); g.stroke();
        g.beginPath(); g.arc(8, -18, 6, -1.1, 2.7); g.stroke();
        break;
      case 'star':
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + i * Math.PI / 5;
          const rr = i % 2 ? 10 : 23;
          const xx = Math.cos(a) * rr, yy = Math.sin(a) * rr;
          if (i === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
        }
        g.closePath(); g.fillStyle = gold; g.fill();
        g.strokeStyle = '#c17c08'; g.lineWidth = 3; g.stroke();
        break;
      default: {
        const cg = g.createLinearGradient(-16, -20, 16, 16);
        cg.addColorStop(0, '#a5ef7c'); cg.addColorStop(1, '#3fa354');
        g.fillStyle = cg; g.strokeStyle = '#2f8342'; g.lineWidth = 2.6;
        [[0, -10], [10, 0], [0, 10], [-10, 0]].forEach(function (p2, i) {
          g.save(); g.translate(p2[0], p2[1]); g.rotate(i * Math.PI / 2);
          g.beginPath(); g.moveTo(0, 0);
          g.bezierCurveTo(-9, -5, -9, -14, 0, -11);
          g.bezierCurveTo(9, -14, 9, -5, 0, 0);
          g.closePath(); g.fill(); g.stroke();
          g.restore();
        });
        g.strokeStyle = '#3f9e52'; g.lineWidth = 4;
        g.beginPath(); g.moveTo(0, 6); g.quadraticCurveTo(3, 16, -2, 22); g.stroke();
      }
    }
    return c;
  }

  const SYMBOL_IMG = {};
  function setReelFace(el, key) {
    if (!el) return;
    if (el.tagName === 'IMG') {
      el.src = SYMBOL_IMG[key] || '';
      el.alt = (CP.SYMBOL_MAP[key] || {}).label || '';
    } else {
      el.textContent = (CP.SYMBOL_MAP[key] || {}).icon || '?';
    }
  }

  const SPR = { gold: null, silver: null, prizes: {} };
  function initSprites() {
    SPR.gold = makeCoinSprite(false);
    SPR.silver = makeCoinSprite(true);
    CP.PRIZES.forEach(function (p) {
      SPR.prizes[p.id] = makePrizeSprite(p.id);
    });
    CP.SYMBOLS.forEach(function (sym) {
      try { SYMBOL_IMG[sym.key] = makeSymbolSprite(sym.key).toDataURL('image/png'); }
      catch (e) { SYMBOL_IMG[sym.key] = ''; }
    });
  }
  function prizeDataURL(id) {
    try { return SPR.prizes[id].toDataURL('image/png'); } catch (e) { return ''; }
  }

  /* ---------------------------------------------------------------- 배경 */
  function paintBg() {
    const W = L.W, H = L.H, dpr = L.dpr;
    bg = document.createElement('canvas');
    bg.width = Math.round(W * dpr);
    bg.height = Math.round(H * dpr);
    const g = bg.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.lineJoin = 'round';

    /* 바탕 */
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#fff4d8');
    sky.addColorStop(0.5, '#ffe5b2');
    sky.addColorStop(1, '#f9c988');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);

    /* 상단 마퀴 */
    const marqY = 5, marqH = Math.max(26, L.backY - 56);
    const mq = g.createLinearGradient(0, marqY, 0, marqY + marqH);
    mq.addColorStop(0, '#fbcf95'); mq.addColorStop(0.55, '#eda95b'); mq.addColorStop(1, '#d98d40');
    roundRect(g, W * 0.05, marqY, W * 0.90, marqH, marqH * 0.34);
    g.fillStyle = mq; g.fill();
    g.strokeStyle = 'rgba(176,112,40,.5)'; g.lineWidth = 1.6; g.stroke();
    g.textAlign = 'center';
    g.fillStyle = '#7a4a12';
    g.font = '900 ' + Math.round(Math.min(16, W * 0.04)) + 'px -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    g.fillText('🪙  행운의 코인 푸셔', W / 2, marqY + marqH * 0.62);
    // 전구
    const bulbs = 10;
    for (let i = 0; i < bulbs; i++) {
      const bx = W * 0.10 + (W * 0.80) * (i / (bulbs - 1));
      g.beginPath(); g.arc(bx, marqY + marqH - 3.5, 2.4, 0, 6.2832);
      g.fillStyle = 'rgba(255,248,205,.95)'; g.fill();
    }

    /* 뒤 벽 */
    const wallTop = L.backY - 52;
    const wg = g.createLinearGradient(0, wallTop, 0, L.backY);
    wg.addColorStop(0, '#f3bd7f'); wg.addColorStop(0.45, '#e2a25c'); wg.addColorStop(1, '#c88440');
    g.beginPath();
    g.moveTo(L.cx - L.backHW - 12, wallTop);
    g.lineTo(L.cx + L.backHW + 12, wallTop);
    g.lineTo(L.cx + L.backHW + 12, L.backY);
    g.lineTo(L.cx - L.backHW - 12, L.backY);
    g.closePath();
    g.fillStyle = wg; g.fill();
    g.strokeStyle = 'rgba(160,100,32,.42)'; g.lineWidth = 1.4; g.stroke();
    // 벽 패널 무늬
    g.strokeStyle = 'rgba(255,240,208,.35)'; g.lineWidth = 1.2;
    for (let i = 1; i < 5; i++) {
      const yy = wallTop + (L.backY - wallTop) * (i / 5);
      g.beginPath(); g.moveTo(L.cx - L.backHW - 8, yy); g.lineTo(L.cx + L.backHW + 8, yy); g.stroke();
    }
    // 동전이 나오는 어두운 틈
    const slotY = L.backY - 9;
    g.beginPath();
    g.moveTo(L.cx - L.backHW + 6, slotY);
    g.lineTo(L.cx + L.backHW - 6, slotY);
    g.lineTo(L.cx + L.backHW - 12, L.backY);
    g.lineTo(L.cx - L.backHW + 12, L.backY);
    g.closePath();
    g.fillStyle = 'rgba(112,64,18,.42)'; g.fill();

    /* 투입 레일 */
    const railY = wallTop + 12;
    const railW = L.backHW * 2 * 0.94;
    const rg = g.createLinearGradient(0, railY, 0, railY + 12);
    rg.addColorStop(0, '#ffe89c'); rg.addColorStop(0.55, '#f7bd2f'); rg.addColorStop(1, '#d99411');
    roundRect(g, L.cx - railW / 2, railY, railW, 12, 6);
    g.fillStyle = rg; g.fill();
    g.strokeStyle = 'rgba(180,120,20,.5)'; g.lineWidth = 1.3; g.stroke();
    const slots = 11;
    for (let i = 0; i < slots; i++) {
      const sx = L.cx - railW / 2 + 8 + (railW - 16) * (i / (slots - 1));
      roundRect(g, sx - 2.2, railY + 3.6, 4.4, 4.8, 2.2);
      g.fillStyle = 'rgba(120,74,16,.55)'; g.fill();
    }

    /* 테이블 */
    const tw = g.createLinearGradient(0, L.backY, 0, L.frontY);
    tw.addColorStop(0, '#ffefc0');
    tw.addColorStop(0.35, '#ffdda0');
    tw.addColorStop(1, '#f3bb62');
    g.beginPath();
    g.moveTo(L.cx - L.backHW, L.backY);
    g.lineTo(L.cx + L.backHW, L.backY);
    g.lineTo(L.cx + L.frontHW, L.frontY);
    g.lineTo(L.cx - L.frontHW, L.frontY);
    g.closePath();
    g.fillStyle = tw; g.fill();

    /* 펠트 패턴 */
    g.save();
    g.clip();
    g.strokeStyle = 'rgba(255,255,255,.10)';
    g.lineWidth = 1;
    for (let i = -10; i < 22; i++) {
      const x0 = L.cx - L.frontHW + i * 56;
      g.beginPath(); g.moveTo(x0, L.frontY); g.lineTo(x0 + (L.frontY - L.backY) * 0.7, L.backY); g.stroke();
      g.beginPath(); g.moveTo(x0, L.frontY); g.lineTo(x0 - (L.frontY - L.backY) * 0.7, L.backY); g.stroke();
    }
    g.restore();

    /* 테이블 앞쪽 그림자 */
    g.save();
    g.beginPath();
    g.moveTo(L.cx - L.backHW, L.backY);
    g.lineTo(L.cx + L.backHW, L.backY);
    g.lineTo(L.cx + L.frontHW, L.frontY);
    g.lineTo(L.cx - L.frontHW, L.frontY);
    g.closePath();
    g.clip();
    const vg = g.createLinearGradient(0, L.frontY - 70, 0, L.frontY);
    vg.addColorStop(0, 'rgba(190,120,30,0)');
    vg.addColorStop(1, 'rgba(178,108,18,.26)');
    g.fillStyle = vg;
    g.fillRect(0, L.frontY - 70, W, 70);
    g.restore();

    /* 옆 벽(레일) */
    function rail(sign) {
      const innerTop = L.cx + sign * L.backHW;
      const innerBot = L.cx + sign * L.frontHW;
      const wTop = 9, wBot = 13;
      g.beginPath();
      g.moveTo(innerTop, L.backY);
      g.lineTo(innerTop + sign * wTop, L.backY - 3);
      g.lineTo(innerBot + sign * wBot, L.frontY);
      g.lineTo(innerBot, L.frontY);
      g.closePath();
      const lg = g.createLinearGradient(innerTop, 0, innerTop + sign * wTop, 0);
      lg.addColorStop(0, '#ffd79d'); lg.addColorStop(0.5, '#e6a860'); lg.addColorStop(1, '#bf7d31');
      g.fillStyle = lg; g.fill();
      g.strokeStyle = 'rgba(156,96,28,.45)'; g.lineWidth = 1.2; g.stroke();
      g.beginPath();
      g.moveTo(innerTop + sign * 1.5, L.backY + 2);
      g.lineTo(innerBot + sign * 2, L.frontY - 2);
      g.strokeStyle = 'rgba(255,244,214,.85)'; g.lineWidth = 1.6; g.stroke();
    }
    rail(-1); rail(1);

    /* 앞 수거함 */
    const boardY = L.frontY;
    const bh = H - boardY;
    const bgr = g.createLinearGradient(0, boardY, 0, H);
    bgr.addColorStop(0, '#eeb06a'); bgr.addColorStop(1, '#cd8b45');
    g.fillStyle = bgr;
    g.fillRect(0, boardY, W, bh);
    g.fillStyle = 'rgba(90,52,12,.24)';
    g.fillRect(0, boardY, W, 4);

    const trayL = L.cx - 0.845 * L.frontHW, trayR = L.cx + 0.845 * L.frontHW;
    const trayY = boardY + 7;
    const trayH = Math.min(64, Math.max(34, bh - 26));

    /* 거터(앞 모서리) */
    [-1, 1].forEach(function (side) {
      const xa = L.cx + side * 0.87 * L.frontHW;
      const xb = L.cx + side * 1.03 * L.frontHW;
      const yTop = boardY + 3, hgt = trayH;
      g.beginPath();
      g.moveTo(xa, yTop); g.lineTo(xb, yTop);
      g.lineTo(xb, yTop + hgt); g.lineTo(xa, yTop + hgt);
      g.closePath();
      const gg = g.createLinearGradient(0, yTop, 0, yTop + hgt);
      gg.addColorStop(0, '#6b3d10'); gg.addColorStop(0.6, '#3f2405'); gg.addColorStop(1, '#2c1902');
      g.fillStyle = gg; g.fill();
      g.strokeStyle = 'rgba(255,220,160,.32)'; g.lineWidth = 1.1; g.stroke();
      g.beginPath();
      const cxm = (xa + xb) / 2;
      g.moveTo(cxm - 5, yTop + hgt * 0.42); g.lineTo(cxm, yTop + hgt * 0.58); g.lineTo(cxm + 5, yTop + hgt * 0.42);
      g.strokeStyle = 'rgba(255,216,140,.5)'; g.lineWidth = 2; g.stroke();
    });

    /* 수거 트레이 */
    roundRect(g, trayL, trayY, trayR - trayL, trayH, 12);
    const tg = g.createLinearGradient(0, trayY, 0, trayY + trayH);
    tg.addColorStop(0, '#8a5319'); tg.addColorStop(0.4, '#ab6f2c'); tg.addColorStop(1, '#d0954c');
    g.fillStyle = tg; g.fill();
    g.strokeStyle = 'rgba(255,228,172,.45)'; g.lineWidth = 2; g.stroke();
    g.beginPath();
    g.moveTo(trayL + 10, trayY + 4); g.lineTo(trayR - 10, trayY + 4);
    g.strokeStyle = 'rgba(255,226,155,.5)'; g.lineWidth = 2.2; g.stroke();
    if (SPR.gold) {
      for (let i = 0; i < 9; i++) {
        const dx = trayL + 20 + (trayR - trayL - 40) * (i / 8);
        const dy = trayY + trayH * 0.72 + Math.sin(i * 1.9) * 4;
        const cw = 27;
        g.drawImage(SPR.gold, dx - cw / 2, dy - cw * 0.28, cw, cw * 0.56);
      }
    }
    g.textAlign = 'center';
    g.fillStyle = 'rgba(255,246,220,.5)';
    g.font = '800 ' + Math.round(Math.min(9, W * 0.023)) + 'px -apple-system, sans-serif';
    g.fillText('수 거 함', L.cx, trayY + trayH * 0.34);
  }

  function roundRect(g, x, y, w, h, r) {
    if (g.roundRect) { g.beginPath(); g.roundRect(x, y, w, h, r); return; }
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  /* ---------------------------------------------------------------- 그리기 */
  function drawPusher(s) {
    const f = s.pusherFront;
    const t0l = px(-1, 0), t0r = px(1, 0), tfl = px(-1, f), tfr = px(1, f);
    const lip = Math.max(3, Math.round(L.pushH * 0.34));

    // 선반 앞쪽 그림자
    const shl = px(-1, Math.min(1, f + 0.06)), shr = px(1, Math.min(1, f + 0.06));
    ctx.beginPath();
    ctx.moveTo(tfl.x, tfl.y + lip); ctx.lineTo(tfr.x, tfr.y + lip);
    ctx.lineTo(shr.x, shr.y); ctx.lineTo(shl.x, shl.y);
    ctx.closePath();
    const sg = ctx.createLinearGradient(0, tfl.y, 0, shl.y);
    sg.addColorStop(0, 'rgba(150,96,24,.22)');
    sg.addColorStop(1, 'rgba(150,96,24,0)');
    ctx.fillStyle = sg;
    ctx.fill();

    // 선반 판 (테이블과 같은 평면)
    ctx.beginPath();
    ctx.moveTo(t0l.x, t0l.y); ctx.lineTo(t0r.x, t0r.y);
    ctx.lineTo(tfr.x, tfr.y); ctx.lineTo(tfl.x, tfl.y);
    ctx.closePath();
    const top = ctx.createLinearGradient(0, t0l.y, 0, tfl.y);
    top.addColorStop(0, '#9adfc9'); top.addColorStop(0.5, '#8ad6bd'); top.addColorStop(1, '#74c8ac');
    ctx.fillStyle = top; ctx.fill();

    // 판 무늬(가로 골)
    ctx.save();
    ctx.clip();
    for (let i = 1; i < 5; i++) {
      const zz = f * (i / 5);
      const a = px(-1, zz), b2 = px(1, zz);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b2.x, b2.y);
      ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    ctx.restore();

    // 앞 두께
    ctx.beginPath();
    ctx.moveTo(tfl.x, tfl.y); ctx.lineTo(tfr.x, tfr.y);
    ctx.lineTo(tfr.x, tfr.y + lip); ctx.lineTo(tfl.x, tfl.y + lip);
    ctx.closePath();
    const face = ctx.createLinearGradient(0, tfl.y, 0, tfl.y + lip);
    face.addColorStop(0, '#5fb99d'); face.addColorStop(1, '#3f9c81');
    ctx.fillStyle = face; ctx.fill();

    // 금장 모서리
    ctx.beginPath();
    ctx.moveTo(tfl.x, tfl.y); ctx.lineTo(tfr.x, tfr.y);
    ctx.strokeStyle = 'rgba(255,232,166,.95)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(tfl.x, tfl.y + lip); ctx.lineTo(tfr.x, tfr.y + lip);
    ctx.strokeStyle = 'rgba(40,110,92,.35)'; ctx.lineWidth = 1.2; ctx.stroke();

    // 판 위 작은 장식 볼트
    [-0.86, 0.86].forEach(function (xx) {
      const p1 = px(xx, Math.max(0.02, f * 0.12));
      ctx.beginPath(); ctx.arc(p1.x, p1.y + 1, 2.6, 0, 6.2832);
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fill();
      ctx.strokeStyle = 'rgba(60,130,110,.55)'; ctx.lineWidth = 1; ctx.stroke();
    });
  }

  function drawWallGuard(s) {
    if (s.t >= s.wallGuardUntil) return;
    const left = Math.max(0, s.wallGuardUntil - s.t);
    const pulse = 0.55 + 0.45 * Math.sin(s.t * 7);
    [-1, 1].forEach(function (side) {
      const a = px(side * 1, 0.02), b = px(side * 1, 1);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(a.x + side * 7, a.y - 8);
      ctx.lineTo(b.x + side * 9, b.y - 10); ctx.lineTo(b.x, b.y);
      ctx.closePath();
      const g2 = ctx.createLinearGradient(0, a.y, 0, b.y);
      g2.addColorStop(0, 'rgba(120,230,200,' + (0.35 + pulse * 0.35) + ')');
      g2.addColorStop(1, 'rgba(90,210,175,' + (0.25 + pulse * 0.3) + ')');
      ctx.fillStyle = g2; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.6; ctx.stroke();
    });
    ctx.textAlign = 'center';
    ctx.font = '900 11px -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(40,120,100,.9)';
    const p = px(0, 0.09);
    ctx.fillText('벽 가드 ' + Math.ceil(left) + 's', p.x, p.y - 6);
  }

  function drawEntity(o) {
    const z = Math.min(o.z, 1);
    const p = px(o.x, z);
    const lift = o.air > 0 ? Math.min(o.air * (L.frontY - L.backY), L.H * 0.62) : 0;

    if (o.kind === 'prize') {
      const sz = o.r * 2.5 * L.frontHW * p.k;
      // 그림자
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 1, sz * 0.30, sz * 0.13, 0, 0, 6.2832);
      ctx.fillStyle = 'rgba(140,90,20,' + (0.24 - Math.min(0.18, lift / 900)) + ')';
      ctx.fill();
      const spr = SPR.prizes[o.prize] || SPR.prizes.cat;
      ctx.drawImage(spr, p.x - sz / 2, p.y - sz * 0.88 - lift, sz, sz);
      return;
    }

    const spr = o.kind === 'silver' ? SPR.silver : SPR.gold;
    const base = o.r * 2 * L.frontHW * p.k;
    if (o.air > 0) {
      const sz = base * (1.05 + Math.min(0.35, o.air * 0.28));
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, base * 0.32, base * 0.14, 0, 0, 6.2832);
      ctx.fillStyle = 'rgba(140,90,20,' + Math.max(0.06, 0.22 - lift / 1400) + ')';
      ctx.fill();
      ctx.save();
      ctx.translate(p.x, p.y - lift);
      ctx.rotate(o.spin || 0);
      const sq = 0.86 + 0.14 * Math.abs(Math.sin((o.spin || 0) * 1.7));
      ctx.drawImage(spr, -sz / 2, -sz * sq / 2, sz, sz * sq);
      ctx.restore();
      return;
    }
    if (o.kind === 'big') {
      const pulse = 1 + 0.04 * Math.sin(o.born * 0 + (performance.now() / 320));
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 2, base * 0.5, base * 0.22, 0, 0, 6.2832);
      ctx.fillStyle = 'rgba(140,90,20,.22)'; ctx.fill();
      ctx.drawImage(spr, p.x - base * pulse / 2, p.y - base * L.tilt * pulse / 2, base * pulse, base * L.tilt * pulse);
      return;
    }
    ctx.beginPath();
    ctx.ellipse(p.x + 0.8, p.y + 1.6, base * 0.47, base * L.tilt * 0.47, 0, 0, 6.2832);
    ctx.fillStyle = 'rgba(150,96,26,.20)'; ctx.fill();
    ctx.drawImage(spr, p.x - base / 2, p.y - base * L.tilt / 2, base, base * L.tilt);
  }

  function drawBasket(s) {
    const bx = s.basketX;
    const p = px(bx, 1);
    const k = L.frontHW / 184;
    const halfW = s.cfg.catchHalf * L.frontHW * 1.34;
    const w = halfW * 2, h = 23 * k;
    const ready = s.t >= s.slotReadyAt;
    const left = Math.max(0, s.slotReadyAt - s.t);
    const pulse = ready ? 0.55 + 0.45 * Math.sin(s.t * 5.2) : 0.12;
    const y = p.y - 5;

    // 빛무리
    const glow = ctx.createRadialGradient(p.x, y + h * 0.5, 2, p.x, y + h * 0.5, w * 0.95);
    glow.addColorStop(0, 'rgba(255,226,120,' + (ready ? 0.42 + pulse * 0.3 : 0.10) + ')');
    glow.addColorStop(1, 'rgba(255,226,120,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(p.x, y + h * 0.5, w * 0.95, h * 1.5, 0, 0, 6.2832);
    ctx.fill();

    // 바스켓 몸통
    roundRect(ctx, p.x - w / 2, y, w, h, 6 * k);
    const bg2 = ctx.createLinearGradient(0, y, 0, y + h);
    if (ready) {
      bg2.addColorStop(0, '#ffeaa4'); bg2.addColorStop(0.42, '#ffc93c'); bg2.addColorStop(1, '#dd9209');
    } else {
      bg2.addColorStop(0, '#f6ecd8'); bg2.addColorStop(0.42, '#e3d4b8'); bg2.addColorStop(1, '#c8b490');
    }
    ctx.fillStyle = bg2; ctx.fill();
    ctx.strokeStyle = 'rgba(160,100,10,.55)'; ctx.lineWidth = 1.4; ctx.stroke();

    // 입구
    roundRect(ctx, p.x - w / 2 + 3 * k, y + 2 * k, w - 6 * k, h * 0.42, 3 * k);
    ctx.fillStyle = 'rgba(96,54,4,.72)'; ctx.fill();

    // 별
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const rr = (i % 2 ? 2.4 : 5.4) * k;
      const xx = p.x + Math.cos(a) * rr, yy = y + h * 0.76 + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,251,222,' + (0.75 + pulse * 0.25) + ')';
    ctx.fill();

    // 유도 표시 / 충전 게이지
    if (ready) {
      if (Math.sin(s.t * 3.1) > -0.2) {
        ctx.beginPath();
        ctx.moveTo(p.x, y - 6 * k);
        ctx.lineTo(p.x - 4 * k, y - 12 * k);
        ctx.lineTo(p.x + 4 * k, y - 12 * k);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,196,40,' + (0.5 + pulse * 0.4) + ')';
        ctx.fill();
      }
    } else {
      // 남은 충전 시간
      const frac = 1 - left / 10;
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(255,255,255,.85)';
      ctx.lineWidth = 2.6 * k;
      ctx.moveTo(p.x - w * 0.3, y + h * 0.5);
      ctx.lineTo(p.x - w * 0.3 + w * 0.6 * frac, y + h * 0.5);
      ctx.stroke();
    }
  }

  function drawAim() {
    if (aim == null) return;
    const railY = L.backY - 19;
    const land = px(aim, Math.min(1, sim ? sim.pusherFront + sim.cfg.coinR * 2 : 0.2));
    const x = land.x;
    // 낙하 가이드
    ctx.save();
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = 'rgba(200,130,20,.42)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, railY + 8); ctx.lineTo(x, land.y); ctx.stroke();
    ctx.restore();
    // 착지 지점 표시
    ctx.beginPath();
    ctx.ellipse(x, land.y, 13, 6, 0, 0, 6.2832);
    ctx.fillStyle = 'rgba(255,215,90,.45)'; ctx.fill();
    ctx.strokeStyle = 'rgba(220,150,20,.6)'; ctx.lineWidth = 1.6; ctx.stroke();
    // 대기 동전
    const sz = 26;
    ctx.beginPath(); ctx.ellipse(x, railY + 2, sz * 0.4, 4, 0, 0, 6.2832);
    ctx.fillStyle = 'rgba(140,90,20,.18)'; ctx.fill();
    ctx.drawImage(SPR.gold, x - sz / 2, railY - sz / 2 - 4, sz, sz * 0.92);
  }

  function drawParts(dt) {
    for (let i = fx.parts.length - 1; i >= 0; i--) {
      const p = fx.parts[i];
      p.t += dt;
      if (p.t > p.dur) { fx.parts.splice(i, 1); continue; }
      const k = p.t / p.dur;
      if (p.type === 'spark') {
        const x = p.x + p.vx * p.t;
        const y = p.y + p.vy * p.t + 220 * p.t * p.t;
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = p.color;
        const s = p.size * (1 - k * 0.5);
        ctx.beginPath();
        for (let j = 0; j < 8; j++) {
          const a = j * Math.PI / 4;
          const rr = j % 2 ? s * 0.38 : s;
          const xx = x + Math.cos(a) * rr, yy = y + Math.sin(a) * rr;
          if (j === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
        }
        ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      } else if (p.type === 'coin') {
        const x = p.x + (p.vx || 0) * p.t;
        const y = p.y + 24 * p.t + 300 * p.t * p.t;
        const spr = p.silver ? SPR.silver : SPR.gold;
        const sc = p.size * (1 - k * 0.25);
        ctx.globalAlpha = 1 - Math.max(0, (k - 0.75) / 0.25);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.t * 9);
        ctx.drawImage(spr, -sc / 2, -sc / 2, sc, sc);
        ctx.restore();
        ctx.globalAlpha = 1;
      } else if (p.type === 'ring') {
        ctx.globalAlpha = (1 - k) * 0.7;
        ctx.strokeStyle = p.color || '#fff3c0';
        ctx.lineWidth = 2.4 * (1 - k);
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.size * (0.4 + k * 1.5), p.size * (0.18 + k * 0.7), 0, 0, 6.2832);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }

  function draw(ts) {
    if (!playing || !sim) return;
    ctx.clearRect(0, 0, L.W, L.H);
    if (fx.shake > 0) {
      const s = fx.shake;
      ctx.save();
      ctx.translate((Math.random() - 0.5) * s * 12, (Math.random() - 0.5) * s * 12);
    }
    if (bg) ctx.drawImage(bg, 0, 0, L.W, L.H);
    drawPusher(sim);

    const list = sim.coins.slice().sort(function (a, b) { return a.z - b.z; });
    for (let i = 0; i < list.length; i++) drawEntity(list[i]);

    drawWallGuard(sim);
    drawBasket(sim);
    drawParts(1 / 60);
    drawAim();
    if (hintUntil > ts && sim) drawHint(ts);

    if (fx.shake > 0) { ctx.restore(); fx.shake = Math.max(0, fx.shake - 1 / 60 * 2.2); }
  }

  function drawHint(ts) {
    const railY = Math.max(28, L.backY - 40);
    const p = { x: L.cx, y: railY };
    const a = Math.min(1, (hintUntil - ts) / 400) * (0.75 + 0.25 * Math.sin(ts * 0.006));
    ctx.globalAlpha = Math.max(0, a);
    roundRect(ctx, p.x - 74, p.y - 12, 148, 25, 12.5);
    ctx.fillStyle = 'rgba(255,253,240,.92)'; ctx.fill();
    ctx.strokeStyle = 'rgba(214,150,40,.6)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '900 11.5px -apple-system, sans-serif';
    ctx.fillStyle = '#a26a10';
    ctx.fillText('👇 여기를 탭해서 투입!', p.x, p.y + 4);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + 15); ctx.lineTo(p.x - 6, p.y + 22); ctx.lineTo(p.x + 6, p.y + 22);
    ctx.closePath(); ctx.fillStyle = 'rgba(255,253,240,.92)'; ctx.fill();
    ctx.globalAlpha = 1;
  }

  /* ---------------------------------------------------------------- 사운드 */
  const Sfx = (function () {
    let ac = null, master = null;
    let lastClink = 0, clinkCount = 0, clinkWindow = 0;

    function ready() {
      if (!save.sound) return false;
      if (!ac) return false;
      return true;
    }
    function init() {
      if (!save.sound) return;
      if (ac) { if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} } return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        ac = new AC();
        master = ac.createGain();
        master.gain.value = 0.42;
        master.connect(ac.destination);
      } catch (e) { ac = null; }
    }
    function tone(o) {
      if (!ready()) return;
      const t0 = ac.currentTime + (o.delay || 0);
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.f, t0);
      if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(30, o.f2), t0 + o.dur);
      const v = o.v == null ? 0.16 : o.v;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(v, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + o.dur + 0.03);
    }
    function noise(dur, v, freq, delay) {
      if (!ready()) return;
      const t0 = ac.currentTime + (delay || 0);
      const len = Math.floor(ac.sampleRate * dur);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ac.createBufferSource();
      src.buffer = buf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = freq || 2200; bp.Q.value = 0.9;
      const g = ac.createGain(); g.gain.value = v;
      src.connect(bp); bp.connect(g); g.connect(master);
      src.start(t0);
    }

    return {
      init: init,
      drop: function () { tone({ f: 900, f2: 520, dur: 0.09, type: 'triangle', v: 0.14 }); noise(0.04, 0.05, 3200); },
      clink: function () {
        const now = performance.now();
        if (now - clinkWindow > 200) { clinkWindow = now; clinkCount = 0; }
        if (clinkCount > 4) return;
        clinkCount++;
        tone({ f: 1650 + Math.random() * 700, dur: 0.06, type: 'sine', v: 0.05 });
        tone({ f: 2600 + Math.random() * 900, dur: 0.04, type: 'sine', v: 0.028 });
      },
      collect: function () { tone({ f: 1046, dur: 0.1, type: 'sine', v: 0.13 }); tone({ f: 1568, dur: 0.15, type: 'sine', v: 0.1, delay: 0.07 }); },
      big: function () { tone({ f: 392, dur: 0.16, type: 'triangle', v: 0.1 }); tone({ f: 784, dur: 0.24, type: 'sine', v: 0.11, delay: 0.06 }); },
      gutter: function () { tone({ f: 200, f2: 90, dur: 0.2, type: 'sine', v: 0.11 }); },
      prize: function () {
        [784, 988, 1175, 1568].forEach(function (f, i) {
          tone({ f: f, dur: 0.16, type: 'triangle', v: 0.1, delay: i * 0.055 });
        });
      },
      slotStart: function () {
        for (let i = 0; i < 10; i++) tone({ f: 320 + i * 40, dur: 0.045, type: 'square', v: 0.045, delay: i * 0.085 });
      },
      slotTick: function () { tone({ f: 720 + Math.random() * 120, dur: 0.03, type: 'square', v: 0.045 }); },
      fanfare: function () {
        [523, 659, 784, 1046].forEach(function (f, i) {
          tone({ f: f, dur: 0.24, type: 'triangle', v: 0.12, delay: i * 0.085 });
        });
      },
      shower: function () {
        noise(0.55, 0.09, 4600);
        for (let i = 0; i < 14; i++) {
          tone({ f: 1200 + Math.random() * 1600, dur: 0.05, type: 'sine', v: 0.03, delay: 0.2 + i * 0.055 });
        }
      },
      boom: function () { tone({ f: 160, f2: 60, dur: 0.4, type: 'sine', v: 0.2 }); noise(0.3, 0.07, 700); },
      wallUp: function () { tone({ f: 300, f2: 900, dur: 0.3, type: 'sawtooth', v: 0.07 }); },
      upgrade: function () { [659, 880, 1046].forEach(function (f, i) { tone({ f: f, dur: 0.14, type: 'triangle', v: 0.09, delay: i * 0.07 }); }); },
      levelUp: function () { [784, 988, 1175, 1568].forEach(function (f, i) { tone({ f: f, dur: 0.2, type: 'sine', v: 0.1, delay: i * 0.09 }); }); },
      tick: function () { tone({ f: 520, dur: 0.04, type: 'square', v: 0.03 }); }
    };
  })();

  /* ---------------------------------------------------------------- FX */
  function popup(text, sx, sy, cls) {
    const el = document.createElement('div');
    el.className = 'fpop ' + (cls || '');
    el.textContent = text;
    el.style.left = sx + 'px';
    el.style.top = sy + 'px';
    $('#fx').appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1100);
    fx.pops++;
    if (fx.pops > 46) {
      const first = $('#fx').firstElementChild;
      if (first && first.classList.contains('fpop')) first.remove();
    }
  }

  function spark(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      fx.parts.push({
        type: 'spark', x: x, y: y,
        vx: (Math.random() - 0.5) * 260,
        vy: -60 - Math.random() * 180,
        size: 3 + Math.random() * 4,
        color: color || (Math.random() < 0.5 ? '#ffe27a' : '#fff8d8'),
        t: 0, dur: 0.6 + Math.random() * 0.4
      });
    }
  }

  function ring(x, y, size, color) {
    fx.parts.push({ type: 'ring', x: x, y: y, size: size, color: color, t: 0, dur: 0.5 });
  }

  function coinFall(x, silver, value) {
    const p = px(x, 1);
    const trayY = L.frontY + (L.H - L.frontY) * 0.5;
    fx.parts.push({ type: 'coin', x: p.x, y: p.y, vx: (Math.random() - 0.5) * 12, size: 24, silver: silver, t: 0, dur: 0.34 });
    setTimeout(function () {
      spark(p.x, trayY, 5, '#ffe9a8');
    }, 340);
  }

  /* ---------------------------------------------------------------- HUD */
  const hudCache = {};
  function setText(el, v) {
    if (!el) return;
    if (hudCache[el.id] === v) return;
    hudCache[el.id] = v;
    el.textContent = v;
  }

  function updateHud(force) {
    const cfg = sim ? sim.cfg : CP.cfgFor(save);
    setText($('#hud-coins'), String(save.coins));
    setText($('#hud-max'), '/' + cfg.walletMax);
    setText($('#dex-count'), CP.dexCount(save) + '/' + CP.dexTotal());
    setText($('#up-coins'), String(save.coins));
    setText($('#dex-total'), CP.dexCount(save) + '/' + CP.dexTotal());

    if (sim) {
      const bar = $('#refill-fill');
      const pct = save.coins >= cfg.walletMax ? 100 :
        Math.max(0, Math.min(100, (1 - sim.refillTimer / cfg.refillEvery) * 100));
      bar.style.width = pct.toFixed(1) + '%';
      const rf = $('.refill');
      if (save.coins >= cfg.walletMax) {
        if (rf) rf.classList.add('ready');
        setText($('#refill-txt'), '코인 가득!');
      } else {
        if (rf) rf.classList.remove('ready');
        setText($('#refill-txt'), '자동 충전 ' + Math.max(0, Math.ceil(sim.refillTimer)) + '초');
      }
    }
    if (force) {
      const w = $('#wallet');
      w.classList.remove('pop');
      void w.offsetWidth;
      w.classList.add('pop');
    }
  }

  function updateHome() {
    setText($('#hs-dex'), CP.dexCount(save) + '/' + CP.dexTotal());
    setText($('#hs-lv'), 'Lv.' + CP.levelFor(save));
    setText($('#hs-best'), String(save.stats.collected));
    $$('[data-sound-icon]').forEach(function (el) { el.textContent = save.sound ? '🔊' : '🔇'; });
  }

  let toastTimer = null;
  function toast(msg, ms) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('on'); }, ms || 1700);
  }

  /* ---------------------------------------------------------------- 패널 */
  function openPanel(id) {
    const p = $(id);
    p.classList.remove('hidden');
    if (id === '#panel-dex') renderDex();
    if (id === '#panel-up') renderUpgrades();
    if (id === '#panel-up') setText($('#up-coins'), String(save.coins));
  }
  function closePanel(id) { $(id).classList.add('hidden'); }

  function renderDex() {
    const grid = $('#dex-grid');
    grid.innerHTML = '';
    CP.PRIZES.forEach(function (p) {
      const got = save.dex[p.id] | 0;
      const card = document.createElement('div');
      card.className = 'dex-card ' + (got ? 'got' : 'locked');
      if (got) {
        const img = document.createElement('img');
        img.alt = p.name;
        img.src = prizeDataURL(p.id);
        card.appendChild(img);
      } else {
        const q = document.createElement('div');
        q.className = 'qmark';
        q.textContent = '?';
        card.appendChild(q);
      }
      const b = document.createElement('b');
      b.textContent = got ? p.name : '???';
      card.appendChild(b);
      const meta = document.createElement('span');
      meta.className = 'rar ' + p.rarity;
      meta.textContent = CP.RARITY_LABEL[p.rarity] + (got ? ' · ' + got + '개' : '');
      card.appendChild(meta);
      grid.appendChild(card);
    });
    setText($('#dex-total'), CP.dexCount(save) + '/' + CP.dexTotal());
  }

  function renderUpgrades() {
    const list = $('#up-list');
    list.innerHTML = '';
    Object.keys(CP.UPGRADES).forEach(function (key) {
      const u = CP.UPGRADES[key];
      const lv = save.up[key];
      const cost = CP.upgradeCost(key, lv);
      const card = document.createElement('div');
      card.className = 'up-card';
      card.innerHTML =
        '<div class="up-ico">' + u.icon + '</div>' +
        '<div class="up-body"><b>' + u.name + ' <span style="color:#b58f5b;font-weight:800">Lv.' + lv + '</span></b>' +
        '<p>' + u.desc + '</p><div class="pips">' +
        new Array(u.max).fill(0).map(function (_, i) { return '<i class="' + (i < lv ? 'on' : '') + '"></i>'; }).join('') +
        '</div></div>';
      const btn = document.createElement('button');
      btn.type = 'button';
      if (cost == null) {
        btn.className = 'up-buy max';
        btn.textContent = 'MAX';
        btn.disabled = true;
      } else {
        btn.className = 'up-buy' + (save.coins < cost ? ' poor' : '');
        btn.innerHTML = '<span class="coin-ico" style="width:11px;height:11px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff6c0,#ffd257 45%,#eda213);display:inline-block"></span>' + cost;
        btn.setAttribute('data-key', key);
        btn.addEventListener('click', function () { buyUp(key, btn); });
      }
      card.appendChild(btn);
      list.appendChild(card);
    });
    setText($('#up-coins'), String(save.coins));
  }

  function buyUp(key, btn) {
    const r = CP.buyUpgrade(save, key);
    if (!r.ok) {
      if (r.reason === 'coins') toast('코인이 부족해요 · ' + r.cost + ' 필요');
      return;
    }
    Sfx.upgrade();
    toast(CP.UPGRADES[key].name + ' Lv.' + r.level + '!');
    if (sim) sim.cfg = CP.cfgFor(save);
    CP.writeSave(save);
    renderUpgrades();
    updateHud(true);
    // 카드 다시 그리기
    if (btn && btn.parentNode) {
      const card = btn.parentNode;
      card.style.transform = 'scale(.97)';
      setTimeout(function () { card.style.transform = ''; }, 120);
    }
  }

  /* ---------------------------------------------------------------- 화면 */
  function showScreen(name) {
    $('#screen-home').classList.toggle('active', name === 'home');
    $('#screen-play').classList.toggle('active', name === 'play');
    if (name === 'play') {
      requestAnimationFrame(function () {
        layoutCanvas();
        updateHud();
      });
    } else {
      updateHome();
    }
  }

  function startGame() {
    Sfx.init();
    save.plays = (save.plays || 0) + 1;
    CP.writeSave(save);
    sim = CP.createSim(save);
    lastLevel = CP.levelFor(save);
    playing = true;
    slotBusy = false; slotQueue = 0;
    fx.parts.length = 0;
    $('#fx').innerHTML = '';
    $$('#reels .reel .rface').forEach(function (e, i) { setReelFace(e, ['clover', 'star', 'coins'][i]); });
    showScreen('play');
    layoutCanvas();
    updateHud(true);
    hintUntil = performance.now() + 4200;
    setTimeout(function () { toast('투입구를 탭해서 동전을 떨어뜨려!', 2200); }, 300);
  }

  function exitGame() {
    playing = false;
    CP.writeSave(save);
    if (sim) { save.coins = Math.max(0, save.coins); }
    sim = null;
    showScreen('home');
  }

  /* ---------------------------------------------------------------- 이벤트 처리 */
  function handleEvents(list) {
    let clinks = 0;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.t === 'land') {
        if (clinks < 3 && Math.random() < 0.75) { Sfx.clink(); clinks++; }
        if (e.kind === 'prize' || e.kind === 'big') {
          const p = px(e.x, e.z);
          ring(p.x, p.y, 16, '#fff3c0');
        }
      } else if (e.t === 'collect') {
        const p = px(e.x, 1);
        popup('+' + e.value, p.x, p.y - 6, e.kind === 'big' ? 'big' : '');
        coinFall(e.x, e.kind === 'silver', e.value);
        if (e.kind === 'big') { Sfx.big(); spark(p.x, p.y - 8, 16, '#ffe27a'); }
        else Sfx.collect();
        updateHud(true);
      } else if (e.t === 'gutter') {
        const p = px(e.x, 1);
        popup('앗!', p.x, p.y - 4, 'gutter');
        Sfx.gutter();
      } else if (e.t === 'prize') {
        const p = px(e.x, 1);
        popup((e.isNew ? 'NEW! ' : '') + e.name + ' +' + e.value, p.x, p.y - 10, 'prize big');
        spark(p.x, p.y - 10, 20, '#ffe27a');
        ring(p.x, p.y, 22, '#ffd257');
        Sfx.prize();
        updateHud(true);
      } else if (e.t === 'slot') {
        onSlot();
      } else if (e.t === 'combo') {
        popup('콤보 x' + e.streak + ' +' + e.value, L.cx, L.frontY - 26, 'combo');
        Sfx.big();
      } else if (e.t === 'refill') {
        // 조용히
      }
    }
    const lv = CP.levelFor(save);
    if (lv > lastLevel) {
      const bonus = 20 * (lv - lastLevel);
      save.coins += bonus;
      lastLevel = lv;
      toast('행운 레벨 ' + lv + '! 보너스 코인 +' + bonus, 2000);
      Sfx.levelUp();
      const p = px(0, 0.3);
      spark(p.x, p.y, 26, '#ffe27a');
      popup('LEVEL UP!', L.cx, L.frontY * 0.5, 'big combo');
    }
  }

  /* ---------------------------------------------------------------- 슬롯 연출 */
  function onSlot() {
    if (sim) sim.slotReadyAt = Math.max(sim.slotReadyAt, sim.t + CP.BASE.slotCooldown);
    slotQueue++;
    if (!slotBusy) runSlot();
  }

  function runSlot() {
    slotBusy = true;
    const reels = $$('#reels .reel');
    reels.forEach(function (r) { r.classList.remove('stop'); r.classList.add('spin'); });
    Sfx.slotStart();
    let ticks = 0;
    const ticker = setInterval(function () {
      ticks++;
      Sfx.slotTick();
      if (ticks > 9) clearInterval(ticker);
    }, 115);

    setTimeout(function () {
      const out = forcedSlot ? { key: forcedSlot, symbol: CP.SYMBOL_MAP[forcedSlot], reels: [forcedSlot, forcedSlot, forcedSlot], label: CP.SYMBOL_MAP[forcedSlot].label } : CP.spinSlot(sim);
      forcedSlot = null;
      clearInterval(ticker);
      const res = CP.applyOutcome(sim, save, out);
      reels.forEach(function (r, i) {
        setTimeout(function () {
          r.classList.remove('spin');
          r.classList.add('stop');
          setReelFace(r.querySelector('.rface'), out.key);
          Sfx.slotTick();
          if (i === 2) Sfx.fanfare();
        }, i * 200);
      });
      setTimeout(function () {
        showBanner(out);
        if (out.key === 'shower') Sfx.shower();
        if (out.key === 'giant') { Sfx.boom(); fx.shake = 1; }
        if (out.key === 'wall') Sfx.wallUp();
        if (out.key === 'coins') {
          const p = px(0, 0.2);
          spark(p.x, p.y, 22, '#ffe27a');
          popup('+' + res.coins + ' 코인', L.cx, L.frontY * 0.42, 'big');
        }
        if (out.key === 'prize' && res.prize) {
          popup('경품 투하!', L.cx, L.frontY * 0.5, 'prize big');
        }
        updateHud(true);
        slotBusy = false;
        if (slotQueue > 1) { slotQueue--; setTimeout(runSlot, 800); } else { slotQueue = 0; }
      }, 640);
    }, 1150);
  }

  let bannerTimer = null;
  function showBanner(out) {
    const b = $('#slot-banner');
    setReelFace($('#slot-icon'), out.key);
    $('#slot-label').textContent = CP.SYMBOL_MAP[out.key].label + '!';
    b.classList.remove('hidden', 'out');
    void b.offsetWidth;
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () {
      b.classList.add('out');
      setTimeout(function () { b.classList.add('hidden'); }, 340);
    }, 1500);
  }

  /* ---------------------------------------------------------------- 입력 */
  function stageX(clientX) {
    const r = $('#stage').getBoundingClientRect();
    const x = (clientX - r.left - L.cx) / L.frontHW;
    return CP.clamp(x, -0.96, 0.96);
  }

  function dropAt(tx) {
    if (!playing || !sim) return;
    const r = CP.drop(sim, save, tx);
    if (!r.ok) {
      if (r.reason === 'empty') toast('코인을 기다리는 중… 5초마다 자동 충전!', 1500);
      else toast('선반이 가득 찼어요! 조금만 기다려 주세요', 1500);
      return;
    }
    Sfx.drop();
    const p = px(r.coin.x, r.coin.z);
    ring(p.x, p.y, 12, '#fff0b8');
    updateHud(true);
  }

  function bindPointer() {
    const stage = $('#stage');
    let down = false;
    stage.addEventListener('pointerdown', function (e) {
      if (!playing) return;
      e.preventDefault();
      Sfx.init();
      down = true;
      aim = stageX(e.clientX);
      stage.setPointerCapture && stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', function (e) {
      if (!down) return;
      aim = stageX(e.clientX);
    });
    stage.addEventListener('pointerup', function (e) {
      if (!down) return;
      down = false;
      e.preventDefault();
      const tx = stageX(e.clientX);
      aim = null;
      dropAt(tx);
    });
    stage.addEventListener('pointercancel', function () { down = false; aim = null; });
    stage.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  /* ---------------------------------------------------------------- 초기화 */
  function bindUI() {
    $('#btn-play').addEventListener('click', startGame);
    $('#btn-help').addEventListener('click', function () { openPanel('#panel-help'); });
    $('#btn-dex-home').addEventListener('click', function () { openPanel('#panel-dex'); });
    $('#btn-help-close').addEventListener('click', function () { closePanel('#panel-help'); });
    $('#btn-dex-close').addEventListener('click', function () { closePanel('#panel-dex'); });
    $('#btn-up-close').addEventListener('click', function () { closePanel('#panel-up'); });
    $('#btn-dex').addEventListener('click', function () { openPanel('#panel-dex'); });
    $('#btn-upgrade').addEventListener('click', function () { openPanel('#panel-up'); });
    $('#btn-back').addEventListener('click', exitGame);

    $('#btn-sound-home').addEventListener('click', toggleSound);
    $('#btn-sound').addEventListener('click', toggleSound);

    $$('.sheet').forEach(function (s) {
      s.addEventListener('click', function (e) {
        if (e.target === s) s.classList.add('hidden');
      });
    });

    window.addEventListener('resize', function () {
      if (playing) { layoutCanvas(); }
    });
    if (window.ResizeObserver) {
      try {
        new ResizeObserver(function () { if (playing) layoutCanvas(); }).observe($('#stage'));
      } catch (e) { /* noop */ }
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { if (save) CP.writeSave(save); }
    });
  }

  function toggleSound() {
    save.sound = !save.sound;
    $$('[data-sound-icon]').forEach(function (el) { el.textContent = save.sound ? '🔊' : '🔇'; });
    if (save.sound) { Sfx.init(); Sfx.tick(); }
    CP.writeSave(save);
    toast(save.sound ? '소리 켜짐' : '소리 꺼짐', 1100);
  }

  /* ---------------------------------------------------------------- 루프 */
  const STEP = 1 / 100;
  let lastT = 0, acc = 0, hudT = 0, autoT = 0;

  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastT) lastT = ts;
    let dt = (ts - lastT) / 1000;
    lastT = ts;
    if (dt > 0.12) dt = 0.12;
    fx.t += dt;

    if (playing && sim) {
      acc += dt;
      let guard = 0;
      while (acc >= STEP && guard < 8) {
        handleEvents(CP.step(sim, STEP, save));
        acc -= STEP;
        guard++;
      }
      if (acc > STEP * 8) acc = 0;
      hudT += dt;
      if (hudT > 0.12) { hudT = 0; updateHud(); }
      autoT += dt;
      if (autoT > 4) { autoT = 0; CP.writeSave(save); }
      draw(ts);
    } else {
      acc = 0;
    }
  }

  /* ---------------------------------------------------------------- 테스트 훅 */
  window.CP_TEST = {
    start: function () { startGame(); return true; },
    home: function () { exitGame(); return true; },
    screen: function () { return $('#screen-play').classList.contains('active') ? 'play' : 'home'; },
    save: function () { return JSON.parse(JSON.stringify(save)); },
    setSave: function (o) {
      save = CP.sanitize(Object.assign(JSON.parse(JSON.stringify(save)), o));
      if (sim) sim.cfg = CP.cfgFor(save);
      CP.writeSave(save);
      updateHud(true); updateHome();
      return true;
    },
    resetSave: function () { save = CP.defaultSave(); CP.writeSave(save); updateHome(); return true; },
    sim: function () { return sim; },
    wallet: function () { return save.coins; },
    coinsOnTable: function () { return sim ? sim.coins.length : 0; },
    refillTimer: function () { return sim ? sim.refillTimer : -1; },
    slotReady: function () { return sim ? sim.t >= sim.slotReadyAt : false; },
    slotLeft: function () { return sim ? Math.max(0, sim.slotReadyAt - sim.t) : -1; },
    layout: function () {
      const d = document.documentElement, b = document.body;
      const r = $('#stage').getBoundingClientRect(), c = canvas.getBoundingClientRect();
      return {
        sw: Math.max(d.scrollWidth, b.scrollWidth), sh: Math.max(d.scrollHeight, b.scrollHeight),
        iw: window.innerWidth, ih: window.innerHeight,
        stage: { w: r.width, h: r.height },
        canvas: { x: c.x, y: c.y, w: c.width, h: c.height },
        L: { W: L.W, H: L.H, backY: L.backY, frontY: L.frontY, frontHW: L.frontHW }
      };
    },
    ink: function () {
      try {
        const w = canvas.width, h = canvas.height;
        const d = ctx.getImageData(0, 0, w, h).data;
        const set = new Set();
        let bright = 0, total = 0;
        for (let i = 0; i < d.length; i += 4 * 37) {
          const r = d[i], g = d[i + 1], b2 = d[i + 2];
          set.add((r >> 3) + ',' + (g >> 3) + ',' + (b2 >> 3));
          if (r + g + b2 > 180) bright++;
          total++;
        }
        return { ok: set.size > 40, colors: set.size, bright: bright / Math.max(1, total) };
      } catch (e) { return { ok: false, colors: 0, error: String(e) }; }
    },
    dropAt: function (x) { dropAt(x); return true; },
    tap: function (tx) {
      const r = $('#stage').getBoundingClientRect();
      const cx = r.left + L.cx + tx * L.frontHW;
      const cy = r.top + L.backY + 40;
      const el = $('#stage');
      const opts = { bubbles: true, clientX: cx, clientY: cy, pointerId: 1, pointerType: 'touch', isPrimary: true };
      el.dispatchEvent(new PointerEvent('pointerdown', opts));
      el.dispatchEvent(new PointerEvent('pointerup', opts));
      return { x: cx, y: cy };
    },
    slotNow: function (key) {
      forcedSlot = key || null;
      slotBusy = false; slotQueue = 0;
      runSlot();
      return true;
    },
    basketCoin: function () {
      if (!sim) return false;
      sim.coins.push({
        x: sim.basketX, z: 1.01, vx: 0, vz: 0, r: sim.cfg.coinR, air: 0, vair: 0,
        mass: 1, kind: 'gold', value: 1, prize: null, spin: 0, born: sim.t
      });
      return true;
    },
    banner: function () {
      const b = $('#slot-banner');
      const ic = $('#slot-icon');
      return { hidden: b.classList.contains('hidden'), label: $('#slot-label').textContent,
               icon: ic.tagName === 'IMG' ? ic.alt : ic.textContent, hasImg: ic.tagName === 'IMG' && ic.naturalWidth > 0 };
    },
    reels: function () {
      return $$('#reels .reel').map(function (r) {
        const f = r.querySelector('.rface');
        return { icon: f.tagName === 'IMG' ? f.alt : f.textContent, src: f.tagName === 'IMG' ? !!f.naturalWidth : false, spin: r.classList.contains('spin') };
      });
    },
    openDex: function () { openPanel('#panel-dex'); return $$('#dex-grid .dex-card').length; },
    openUp: function () { openPanel('#panel-up'); return $$('#up-list .up-card').length; },
    close: function (id) { closePanel(id); return true; },
    buyUi: function (key) {
      const btns = $$('#up-list .up-buy').filter(function (b) { return b.getAttribute('data-key') === key; });
      if (!btns.length) return false;
      btns[0].click();
      return true;
    },
    dexMeta: function () { return { count: CP.dexCount(save), total: CP.dexTotal(), dex: JSON.parse(JSON.stringify(save.dex)) }; },
    popupCount: function () { return $$('#fx .fpop').length; },
    panelOpen: function () {
      return $$('.sheet').filter(function (s) { return !s.classList.contains('hidden'); }).map(function (s) { return s.id; });
    },
    hint: function () { hintUntil = 0; return true; }
  };

  /* ---------------------------------------------------------------- 부팅 */
  function boot() {
    initSprites();
    bindUI();
    bindPointer();
    $$('#reels .reel .rface').forEach(function (e, i) { setReelFace(e, ['clover', 'star', 'coins'][i]); });
    updateHome();
    showScreen('home');
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
