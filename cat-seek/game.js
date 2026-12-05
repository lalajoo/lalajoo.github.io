/* ============================================================================
   냥이 숨바꼭질 · CAT SEEK — game.js
   Canvas 2D 일러스트 렌더링, 입력(탭·핀치·드래그), Web Audio 합성음, UI 흐름.
   외부 라이브러리/CDN 없음. SVG <text> 요소 없음(텍스트는 모두 HTML/CSS).
   ========================================================================== */
(function () {
  'use strict';

  var C = window.CATSEEK;
  var $ = function (id) { return document.getElementById(id); };

  /* ======================================================================
     작은 도형 도우미
     ==================================================================== */
  function rr(c, x, y, w, h, r) {
    r = Math.min(Math.abs(r) || 0, Math.abs(w) / 2, Math.abs(h) / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function box(c, x, y, w, h, r, col) { rr(c, x, y, w, h, r); c.fillStyle = col; c.fill(); }
  function ell(c, cx, cy, rx, ry, rot) {
    c.beginPath();
    c.ellipse(cx, cy, Math.max(0.0001, Math.abs(rx)), Math.max(0.0001, Math.abs(ry)), rot || 0, 0, Math.PI * 2);
  }
  function efill(c, cx, cy, rx, ry, col, rot) { ell(c, cx, cy, rx, ry, rot); c.fillStyle = col; c.fill(); }
  function line(c, x1, y1, x2, y2, col, w) {
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2);
    c.strokeStyle = col; c.lineWidth = w || 1; c.lineCap = 'round'; c.stroke();
  }
  function shade(c, cx, cy, rx, ry, a) { efill(c, cx, cy, rx, ry, 'rgba(120,84,58,' + (a == null ? 0.13 : a) + ')'); }
  function starPath(c, cx, cy, R, r, n) {
    c.beginPath();
    for (var i = 0; i < n * 2; i++) {
      var ang = -Math.PI / 2 + i * Math.PI / n;
      var rad = i % 2 ? r : R;
      var x = cx + Math.cos(ang) * rad, y = cy + Math.sin(ang) * rad;
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.closePath();
  }
  function leaf(c, x, y, len, wid, ang, col) {
    c.save(); c.translate(x, y); c.rotate(ang);
    ell(c, 0, -len / 2, wid / 2, len / 2, 0); c.fillStyle = col; c.fill();
    c.restore();
  }

  /* ======================================================================
     배경
     ==================================================================== */
  function drawBase(c, L) {
    var W = L.W, H = L.H, P = L.pal;
    var floorY = H * 0.66;

    if (L.kind === 'outdoor') {
      var sky = L.sky || ['#e7f6e8', '#dcefd9', '#f2f8e0'];
      var g = c.createLinearGradient(0, 0, 0, H * 0.72);
      g.addColorStop(0, sky[0]); g.addColorStop(0.62, sky[1]); g.addColorStop(1, sky[2]);
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      // 해
      var sunX = W * 0.80, sunY = H * 0.14, sr = Math.min(W, H) * 0.10;
      var rg = c.createRadialGradient(sunX, sunY, sr * 0.2, sunX, sunY, sr * 2.6);
      rg.addColorStop(0, 'rgba(255,238,178,0.95)');
      rg.addColorStop(0.4, 'rgba(255,228,158,0.45)');
      rg.addColorStop(1, 'rgba(255,228,158,0)');
      c.fillStyle = rg; c.beginPath(); c.arc(sunX, sunY, sr * 2.6, 0, 7); c.fill();
      efill(c, sunX, sunY, sr, sr, '#ffe6a0');
      // 구름
      cloud(c, W * 0.20, H * 0.10, Math.min(W, H) * 0.13, 'rgba(255,255,255,0.85)');
      cloud(c, W * 0.62, H * 0.07, Math.min(W, H) * 0.09, 'rgba(255,255,255,0.6)');
      // 먼 산
      c.beginPath(); c.moveTo(-20, H * 0.60);
      c.quadraticCurveTo(W * 0.16, H * 0.46, W * 0.34, H * 0.58);
      c.quadraticCurveTo(W * 0.52, H * 0.68, W * 0.70, H * 0.54);
      c.quadraticCurveTo(W * 0.86, H * 0.44, W + 20, H * 0.56);
      c.lineTo(W + 20, H); c.lineTo(-20, H); c.closePath();
      c.fillStyle = 'rgba(180,209,163,0.65)'; c.fill();
      // 잔디
      var gg = c.createLinearGradient(0, H * 0.58, 0, H);
      gg.addColorStop(0, P.floor1); gg.addColorStop(1, P.floor2);
      c.beginPath(); c.moveTo(-10, H * 0.63);
      c.quadraticCurveTo(W * 0.35, H * 0.57, W + 10, H * 0.64);
      c.lineTo(W + 10, H + 10); c.lineTo(-10, H + 10); c.closePath();
      c.fillStyle = gg; c.fill();
      // 잔디 결
      c.save();
      c.globalAlpha = 0.16; c.strokeStyle = '#6f9a5c'; c.lineWidth = 2;
      for (var i = 0; i < 7; i++) {
        var yy = H * (0.70 + i * 0.045);
        c.beginPath(); c.moveTo(W * 0.04, yy);
        c.quadraticCurveTo(W * 0.5, yy - 6, W * 0.96, yy + 2); c.stroke();
      }
      c.restore();
      return;
    }

    // 실내 — 벽
    var wg = c.createLinearGradient(0, 0, 0, floorY);
    wg.addColorStop(0, P.wall1); wg.addColorStop(1, P.wall2);
    c.fillStyle = wg; c.fillRect(0, 0, W, floorY + 2);
    drawPattern(c, L, 0, 0, W, floorY);
    // 걸레받이
    c.fillStyle = P.cream; c.fillRect(0, floorY - H * 0.012, W, H * 0.012);
    c.fillStyle = P.wood; c.fillRect(0, floorY, W, H * 0.010);
    // 바닥
    var fg = c.createLinearGradient(0, floorY, 0, H);
    fg.addColorStop(0, P.floor1); fg.addColorStop(1, P.floor2);
    c.fillStyle = fg; c.fillRect(0, floorY + H * 0.008, W, H - floorY);
    // 마루 결
    c.save();
    c.strokeStyle = 'rgba(150,105,70,0.18)'; c.lineWidth = 2;
    var boards = 5;
    for (var b = 1; b < boards; b++) {
      var yy2 = floorY + (H - floorY) * (b / boards);
      c.beginPath(); c.moveTo(0, yy2); c.lineTo(W, yy2); c.stroke();
    }
    for (var k = 0; k < 9; k++) {
      var xx = W * (0.08 + k * 0.11);
      var y0 = floorY + (H - floorY) * (k % boards) / boards;
      c.beginPath(); c.moveTo(xx, y0); c.lineTo(xx, y0 + (H - floorY) / boards); c.stroke();
    }
    c.restore();
    // 바닥 햇살
    var lg = c.createLinearGradient(W * 0.2, floorY, W * 0.5, H);
    lg.addColorStop(0, 'rgba(255,240,200,0.35)');
    lg.addColorStop(1, 'rgba(255,240,200,0)');
    c.fillStyle = lg; c.fillRect(0, floorY, W, H - floorY);
  }

  function cloud(c, x, y, r, col) {
    c.fillStyle = col;
    c.beginPath();
    c.arc(x, y, r * 0.7, 0, 7);
    c.arc(x + r * 0.8, y - r * 0.22, r * 0.55, 0, 7);
    c.arc(x + r * 1.5, y + r * 0.05, r * 0.65, 0, 7);
    c.arc(x + r * 0.7, y + r * 0.3, r * 0.7, 0, 7);
    c.fill();
  }

  function drawPattern(c, L, x, y, w, h) {
    var P = L.pal, minD = Math.min(L.W, L.H);
    c.save();
    c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.globalAlpha = 0.16;
    var i, j, step;
    switch (L.pattern) {
      case 'dots':
        c.fillStyle = '#ffffff';
        step = minD * 0.075;
        for (j = 0; j < h / step + 2; j++) {
          for (i = 0; i < w / step + 2; i++) {
            var ox = (j % 2) * step / 2;
            efill(c, x + i * step + ox, y + j * step, minD * 0.008, minD * 0.008, '#ffffff');
          }
        }
        break;
      case 'stripes':
        c.strokeStyle = '#ffffff'; c.lineWidth = minD * 0.018;
        step = minD * 0.075;
        for (i = 0; i < w / step + 2; i++) line(c, x + i * step, y, x + i * step, y + h, '#ffffff', minD * 0.016);
        break;
      case 'checks':
        c.strokeStyle = '#ffffff'; c.lineWidth = minD * 0.010;
        step = minD * 0.06;
        for (i = 0; i < w / step + 2; i++) line(c, x + i * step, y, x + i * step, y + h, 'rgba(255,255,255,0.7)', 1.4);
        for (j = 0; j < h / step + 2; j++) line(c, x, y + j * step, x + w, y + j * step, 'rgba(255,255,255,0.7)', 1.4);
        break;
      case 'waves':
        c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1.6;
        step = minD * 0.06;
        for (j = 0; j < h / step + 2; j++) {
          c.beginPath();
          for (i = 0; i <= w + step; i += step / 2) {
            var yy = y + j * step + Math.sin(i / step * Math.PI) * minD * 0.010;
            i === 0 ? c.moveTo(x + i, yy) : c.lineTo(x + i, yy);
          }
          c.stroke();
        }
        break;
      case 'stars':
        step = minD * 0.11;
        for (j = 0; j < h / step + 2; j++) {
          for (i = 0; i < w / step + 2; i++) {
            starPath(c, x + i * step + (j % 2) * step * 0.5, y + j * step, minD * 0.012, minD * 0.005, 5);
            c.fillStyle = 'rgba(255,255,255,0.85)'; c.fill();
          }
        }
        break;
      case 'leaves':
        step = minD * 0.10;
        for (j = 0; j < h / step + 2; j++) {
          for (i = 0; i < w / step + 2; i++) {
            leaf(c, x + i * step + (j % 2) * step * 0.5, y + j * step, minD * 0.030, minD * 0.014,
              (i + j) % 2 ? 0.7 : -0.7, 'rgba(255,255,255,0.75)');
          }
        }
        break;
      case 'planks':
        step = minD * 0.13;
        for (i = 0; i < w / step + 2; i++) {
          line(c, x + i * step, y, x + i * step, y + h, 'rgba(150,110,76,0.55)', 2);
        }
        break;
    }
    c.restore();
  }

  /* ======================================================================
     소품 그리기
     ==================================================================== */
  var PROPS = {

    rug: function (c, b, P) {
      efill(c, b.cx, b.cy + b.h * 0.06, b.w * 0.50, b.h * 0.50, 'rgba(150,110,76,0.10)');
      ell(c, b.cx, b.cy, b.w * 0.48, b.h * 0.46); c.fillStyle = P.fabric2; c.globalAlpha = 0.8; c.fill(); c.globalAlpha = 1;
      ell(c, b.cx, b.cy, b.w * 0.38, b.h * 0.36);
      c.strokeStyle = P.cream; c.lineWidth = Math.max(2, b.h * 0.06); c.stroke();
      for (var i = -2; i <= 2; i++) {
        efill(c, b.cx + i * b.w * 0.14, b.cy, b.w * 0.020, b.h * 0.30, 'rgba(255,255,255,0.22)');
      }
    },

    window: function (c, b, P) {
      box(c, b.x - 5, b.y - 5, b.w + 10, b.h + 10, 10, P.cream);
      var g = c.createLinearGradient(0, b.y, 0, b.y + b.h);
      g.addColorStop(0, '#c6e8f4'); g.addColorStop(0.6, '#e6f4f3'); g.addColorStop(1, '#f6f8d9');
      rr(c, b.x, b.y, b.w, b.h, 7); c.fillStyle = g; c.fill();
      c.save(); rr(c, b.x, b.y, b.w, b.h, 7); c.clip();
      efill(c, b.x + b.w * 0.26, b.y + b.h * 0.26, b.w * 0.09, b.w * 0.09, '#ffe9a4');
      cloud(c, b.x + b.w * 0.52, b.y + b.h * 0.18, b.w * 0.09, 'rgba(255,255,255,0.9)');
      ell(c, b.x + b.w * 0.86, b.y + b.h * 1.02, b.w * 0.36, b.h * 0.28, 0); c.fillStyle = '#c7dfa6'; c.fill();
      ell(c, b.x + b.w * 0.18, b.y + b.h * 1.04, b.w * 0.30, b.h * 0.22, 0); c.fillStyle = '#b6d494'; c.fill();
      line(c, b.x + b.w * 0.5, b.y, b.x + b.w * 0.5, b.y + b.h, P.cream, Math.max(3, b.w * 0.030));
      line(c, b.x, b.y + b.h * 0.54, b.x + b.w, b.y + b.h * 0.54, P.cream, Math.max(3, b.h * 0.035));
      c.restore();
      rr(c, b.x, b.y, b.w, b.h, 7); c.strokeStyle = '#e3c8a6'; c.lineWidth = 3; c.stroke();
      curtain(c, b.x - b.w * 0.10, b.y - b.h * 0.10, b.w * 0.20, b.h * 1.14, P.fabric);
      curtain(c, b.x + b.w * 0.90, b.y - b.h * 0.10, b.w * 0.20, b.h * 1.14, P.fabric);
      box(c, b.x - b.w * 0.08, b.y + b.h - b.h * 0.02, b.w * 1.16, b.h * 0.12, 5, P.wood);
    },

    seaWindow: function (c, b, P) {
      box(c, b.x - 6, b.y - 6, b.w + 12, b.h + 12, 12, P.cream);
      var g = c.createLinearGradient(0, b.y, 0, b.y + b.h);
      g.addColorStop(0, '#bfe7f2'); g.addColorStop(0.46, '#e8f6f4'); g.addColorStop(0.46, '#8ecdd6');
      g.addColorStop(1, '#66b3c6');
      rr(c, b.x, b.y, b.w, b.h, 8); c.fillStyle = g; c.fill();
      c.save(); rr(c, b.x, b.y, b.w, b.h, 8); c.clip();
      efill(c, b.x + b.w * 0.74, b.y + b.h * 0.20, b.w * 0.075, b.w * 0.075, '#fff0b8');
      cloud(c, b.x + b.w * 0.26, b.y + b.h * 0.16, b.w * 0.07, 'rgba(255,255,255,0.9)');
      // 물결
      for (var i = 0; i < 5; i++) {
        var yy = b.y + b.h * (0.54 + i * 0.10);
        c.beginPath();
        for (var x = b.x - 10; x < b.x + b.w + 10; x += 6) {
          var y2 = yy + Math.sin((x - b.x) / (b.w * 0.10)) * b.h * 0.012;
          x === b.x - 10 ? c.moveTo(x, y2) : c.lineTo(x, y2);
        }
        c.strokeStyle = 'rgba(255,255,255,' + (0.5 - i * 0.07) + ')'; c.lineWidth = 2; c.stroke();
      }
      // 돛단배
      var bx = b.x + b.w * 0.36, by = b.y + b.h * 0.50;
      c.beginPath(); c.moveTo(bx, by); c.lineTo(bx, by - b.h * 0.16); c.lineTo(bx + b.w * 0.10, by); c.closePath();
      c.fillStyle = '#fffaf0'; c.fill();
      box(c, bx - b.w * 0.035, by, b.w * 0.11, b.h * 0.022, 2, '#c98a5e');
      c.restore();
      line(c, b.x + b.w * 0.5, b.y, b.x + b.w * 0.5, b.y + b.h, P.cream, Math.max(3, b.w * 0.026));
      rr(c, b.x, b.y, b.w, b.h, 8); c.strokeStyle = '#d9c1a0'; c.lineWidth = 3; c.stroke();
      box(c, b.x - b.w * 0.06, b.y + b.h - 2, b.w * 1.12, b.h * 0.10, 5, P.wood);
    },

    frames: function (c, b, P) {
      framePic(c, b.x, b.y, b.w * 0.44, b.h, P.fabric2, P.cream);
      framePic(c, b.x + b.w * 0.54, b.y + b.h * 0.10, b.w * 0.42, b.h * 0.88, P.fabric, P.cream);
    },

    shelfWall: function (c, b, P) {
      box(c, b.x, b.y + b.h * 0.70, b.w, b.h * 0.14, 4, P.wood);
      box(c, b.x + b.w * 0.12, b.y + b.h * 0.82, b.w * 0.045, b.h * 0.16, 2, P.woodDark);
      box(c, b.x + b.w * 0.84, b.y + b.h * 0.82, b.w * 0.045, b.h * 0.16, 2, P.woodDark);
      var cols = [P.fabric, P.fabric2, P.accent2, '#e8c98a', P.accent, '#a8c7a0'];
      for (var i = 0; i < 6; i++) {
        var bw = b.w * 0.062, bh = b.h * (0.32 + ((i * 37) % 24) / 100);
        box(c, b.x + b.w * (0.05 + i * 0.075), b.y + b.h * 0.70 - bh, bw, bh, 2, cols[i % cols.length]);
        line(c, b.x + b.w * (0.05 + i * 0.075) + bw * 0.5, b.y + b.h * 0.70 - bh * 0.8,
          b.x + b.w * (0.05 + i * 0.075) + bw * 0.5, b.y + b.h * 0.70 - bh * 0.2,
          'rgba(255,255,255,0.5)', 1.2);
      }
      // 병
      box(c, b.x + b.w * 0.55, b.y + b.h * 0.50, b.w * 0.075, b.h * 0.20, 3, '#cfe6dc');
      box(c, b.x + b.w * 0.565, b.y + b.h * 0.45, b.w * 0.045, b.h * 0.06, 2, '#b9d8cc');
      // 화분
      box(c, b.x + b.w * 0.76, b.y + b.h * 0.52, b.w * 0.10, b.h * 0.18, 3, '#dd9a6f');
      leaf(c, b.x + b.w * 0.81, b.y + b.h * 0.54, b.h * 0.16, b.w * 0.05, -0.3, P.green);
      leaf(c, b.x + b.w * 0.81, b.y + b.h * 0.54, b.h * 0.14, b.w * 0.05, 0.35, '#76ad68');
    },

    sofa: function (c, b, P) {
      shade(c, b.cx, b.y + b.h * 1.01, b.w * 0.46, b.h * 0.10, 0.16);
      box(c, b.x + b.w * 0.07, b.y, b.w * 0.86, b.h * 0.60, 12, P.fabric);
      box(c, b.x + b.w * 0.15, b.y + b.h * 0.08, b.w * 0.70, b.h * 0.16, 8, 'rgba(255,255,255,0.18)');
      box(c, b.x, b.y + b.h * 0.46, b.w, b.h * 0.36, 10, P.fabric);
      box(c, b.x - b.w * 0.015, b.y + b.h * 0.24, b.w * 0.15, b.h * 0.60, 10, P.fabric);
      box(c, b.x + b.w * 0.865, b.y + b.h * 0.24, b.w * 0.15, b.h * 0.60, 10, P.fabric);
      sofaCushion(c, b.x + b.w * 0.12, b.y + b.h * 0.29, b.w * 0.29, b.h * 0.27, P.cream);
      sofaCushion(c, b.x + b.w * 0.43, b.y + b.h * 0.29, b.w * 0.29, b.h * 0.27, P.fabric2);
      box(c, b.x + b.w * 0.09, b.y + b.h * 0.80, b.w * 0.055, b.h * 0.16, 3, P.woodDark);
      box(c, b.x + b.w * 0.855, b.y + b.h * 0.80, b.w * 0.055, b.h * 0.16, 3, P.woodDark);
      line(c, b.x + b.w * 0.20, b.y + b.h * 0.62, b.x + b.w * 0.80, b.y + b.h * 0.62, 'rgba(255,255,255,0.25)', 2);
    },

    catTree: function (c, b, P) {
      shade(c, b.cx, b.y + b.h * 0.97, b.w * 0.42, b.h * 0.06, 0.15);
      box(c, b.x + b.w * 0.10, b.y + b.h * 0.88, b.w * 0.80, b.h * 0.09, 5, P.woodDark);
      box(c, b.x + b.w * 0.30, b.y + b.h * 0.28, b.w * 0.15, b.h * 0.62, 5, '#ddc7a6');
      box(c, b.x + b.w * 0.03, b.y + b.h * 0.22, b.w * 0.46, b.h * 0.09, 5, '#e6d3b4');
      box(c, b.x + b.w * 0.52, b.y + b.h * 0.44, b.w * 0.44, b.h * 0.38, 7, P.fabric2);
      efill(c, b.x + b.w * 0.74, b.y + b.h * 0.63, b.w * 0.085, b.h * 0.085, '#8a6a52');
      box(c, b.x + b.w * 0.44, b.y + b.h * 0.44, b.w * 0.10, b.h * 0.06, 2, P.fabric2);
      box(c, b.x + b.w * 0.44, b.y + b.h * 0.09, b.w * 0.34, b.h * 0.07, 4, '#e6d3b4');
      line(c, b.x + b.w * 0.18, b.y + b.h * 0.32, b.x + b.w * 0.18, b.y + b.h * 0.45, P.ink, 1.6);
      efill(c, b.x + b.w * 0.18, b.y + b.h * 0.50, b.w * 0.055, b.w * 0.055, P.accent);
    },

    plant: function (c, b, P) {
      shade(c, b.cx, b.y + b.h * 0.99, b.w * 0.34, b.h * 0.05, 0.14);
      var lx = b.cx, ly = b.y + b.h * 0.54;
      var cols = [P.green, '#7fb972', '#96c785'];
      for (var i = 0; i < 6; i++) {
        var ang = -1.5 + (i - 2.5) * 0.42;
        leaf(c, lx + Math.cos(ang) * b.w * 0.12, ly + b.h * 0.06, b.h * (0.42 + (i % 3) * 0.06),
          b.w * 0.26, ang + Math.PI / 2, cols[i % 3]);
      }
      c.beginPath();
      c.moveTo(b.x + b.w * 0.20, b.y + b.h * 0.56);
      c.lineTo(b.x + b.w * 0.80, b.y + b.h * 0.56);
      c.lineTo(b.x + b.w * 0.70, b.y + b.h * 0.99);
      c.lineTo(b.x + b.w * 0.30, b.y + b.h * 0.99);
      c.closePath(); c.fillStyle = '#d98d63'; c.fill();
      box(c, b.x + b.w * 0.16, b.y + b.h * 0.51, b.w * 0.68, b.h * 0.10, 3, '#c97b53');
    },

    sideTable: function (c, b, P) {
      shade(c, b.cx, b.y + b.h * 0.99, b.w * 0.36, b.h * 0.05, 0.13);
      box(c, b.x + b.w * 0.09, b.y + b.h * 0.22, b.w * 0.055, b.h * 0.76, 3, P.woodDark);
      box(c, b.x + b.w * 0.855, b.y + b.h * 0.22, b.w * 0.055, b.h * 0.76, 3, P.woodDark);
      box(c, b.x, b.y + b.h * 0.14, b.w, b.h * 0.12, 4, P.wood);
      // 스탠드
      c.beginPath();
      c.moveTo(b.x + b.w * 0.24, b.y - b.h * 0.30);
      c.lineTo(b.x + b.w * 0.50, b.y - b.h * 0.30);
      c.lineTo(b.x + b.w * 0.58, b.y + b.h * 0.14);
      c.lineTo(b.x + b.w * 0.16, b.y + b.h * 0.14);
      c.closePath(); c.fillStyle = P.cream; c.fill();
      c.strokeStyle = 'rgba(160,120,86,0.35)'; c.lineWidth = 2; c.stroke();
      line(c, b.x + b.w * 0.37, b.y + b.h * 0.14, b.x + b.w * 0.37, b.y + b.h * 0.20, P.woodDark, 3);
      efill(c, b.x + b.w * 0.37, b.y + b.h * 0.06, b.w * 0.22, b.h * 0.12, 'rgba(255,226,160,0.30)');
      // 컵
      box(c, b.x + b.w * 0.68, b.y + b.h * 0.02, b.w * 0.15, b.h * 0.12, 3, P.fabric2);
    },

    basket: function (c, b, P) {
      shade(c, b.cx, b.y + b.h * 0.98, b.w * 0.40, b.h * 0.05, 0.12);
      // 손잡이
      c.beginPath(); c.arc(b.cx, b.y + b.h * 0.44, b.w * 0.30, Math.PI, 0);
      c.strokeStyle = '#c99a63'; c.lineWidth = Math.max(3, b.w * 0.045); c.stroke();
      // 몸통
      c.beginPath();
      c.moveTo(b.x + b.w * 0.08, b.y + b.h * 0.40);
      c.lineTo(b.x + b.w * 0.92, b.y + b.h * 0.40);
      c.lineTo(b.x + b.w * 0.82, b.y + b.h * 0.98);
      c.lineTo(b.x + b.w * 0.18, b.y + b.h * 0.98);
      c.closePath(); c.fillStyle = '#d8ac74'; c.fill();
      c.save(); c.beginPath();
      c.moveTo(b.x + b.w * 0.08, b.y + b.h * 0.40);
      c.lineTo(b.x + b.w * 0.92, b.y + b.h * 0.40);
      c.lineTo(b.x + b.w * 0.82, b.y + b.h * 0.98);
      c.lineTo(b.x + b.w * 0.18, b.y + b.h * 0.98);
      c.closePath(); c.clip();
      c.strokeStyle = 'rgba(150,105,62,0.45)'; c.lineWidth = 2;
      for (var i = 1; i < 5; i++) line(c, b.x, b.y + b.h * (0.40 + i * 0.12), b.x + b.w, b.y + b.h * (0.40 + i * 0.12), 'rgba(150,105,62,0.35)', 2);
      for (var j = 1; j < 6; j++) line(c, b.x + b.w * (0.08 + j * 0.14), b.y + b.h * 0.40, b.x + b.w * (0.10 + j * 0.13), b.y + b.h * 0.98, 'rgba(150,105,62,0.25)', 2);
      c.restore();
      // 털실
      efill(c, b.x + b.w * 0.34, b.y + b.h * 0.42, b.w * 0.11, b.w * 0.11, P.accent);
      efill(c, b.x + b.w * 0.58, b.y + b.h * 0.40, b.w * 0.10, b.w * 0.10, P.fabric2);
      efill(c, b.x + b.w * 0.46, b.y + b.h * 0.34, b.w * 0.09, b.w * 0.09, '#f0c86a');
    },

    cushion: function (c, b, P) {
      shade(c, b.cx, b.y + b.h * 1.02, b.w * 0.44, b.h * 0.10, 0.12);
      box(c, b.x, b.y, b.w, b.h, Math.min(b.w, b.h) * 0.26, P.cream);
      box(c, b.x + b.w * 0.10, b.y + b.h * 0.10, b.w * 0.80, b.h * 0.80, Math.min(b.w, b.h) * 0.20,
          'rgba(246,168,147,0.55)');
      // 모서리 접힌 선
      c.strokeStyle = 'rgba(200,150,120,0.35)'; c.lineWidth = 1.6;
      line(c, b.x + b.w * 0.16, b.y + b.h * 0.16, b.x + b.w * 0.30, b.y + b.h * 0.30, 'rgba(200,150,120,0.30)', 1.6);
      line(c, b.x + b.w * 0.84, b.y + b.h * 0.16, b.x + b.w * 0.70, b.y + b.h * 0.30, 'rgba(200,150,120,0.30)', 1.6);
      line(c, b.x + b.w * 0.16, b.y + b.h * 0.84, b.x + b.w * 0.30, b.y + b.h * 0.70, 'rgba(200,150,120,0.30)', 1.6);
      line(c, b.x + b.w * 0.84, b.y + b.h * 0.84, b.x + b.w * 0.70, b.y + b.h * 0.70, 'rgba(200,150,120,0.30)', 1.6);
      efill(c, b.cx, b.cy, Math.min(b.w, b.h) * 0.10, Math.min(b.w, b.h) * 0.10, '#fffdf6');
      efill(c, b.cx, b.cy, Math.min(b.w, b.h) * 0.04, Math.min(b.w, b.h) * 0.04, 'rgba(200,150,120,0.40)');
    },

    bench: function (c, b, P) {
      shade(c, b.cx, b.y + b.h * 0.99, b.w * 0.42, b.h * 0.06, 0.14);
      box(c, b.x + b.w * 0.04, b.y, b.w * 0.92, b.h * 0.12, 3, P.wood);
      box(c, b.x + b.w * 0.04, b.y + b.h * 0.17, b.w * 0.92, b.h * 0.12, 3, P.wood);
      box(c, b.x + b.w * 0.08, b.y, b.w * 0.05, b.h * 0.46, 2, P.woodDark);
      box(c, b.x + b.w * 0.87, b.y, b.w * 0.05, b.h * 0.46, 2, P.woodDark);
      box(c, b.x, b.y + b.h * 0.44, b.w, b.h * 0.14, 3, '#d9ab7c');
      box(c, b.x + b.w * 0.03, b.y + b.h * 0.60, b.w * 0.30, b.h * 0.08, 2, P.wood);
      box(c, b.x + b.w * 0.67, b.y + b.h * 0.60, b.w * 0.30, b.h * 0.08, 2, P.wood);
      box(c, b.x + b.w * 0.06, b.y + b.h * 0.56, b.w * 0.05, b.h * 0.42, 2, P.woodDark);
      box(c, b.x + b.w * 0.89, b.y + b.h * 0.56, b.w * 0.05, b.h * 0.42, 2, P.woodDark);
    },

    fence: function (c, b, P) {
      var n = Math.max(4, Math.round(b.w / (b.w * 0.16)));
      for (var i = 0; i < n; i++) {
        var x = b.x + i * (b.w / n) + b.w * 0.03;
        var pw = b.w / n * 0.62;
        box(c, x, b.y + b.h * 0.10, pw, b.h * 0.86, 3, '#e5c49b');
        c.beginPath(); c.moveTo(x, b.y + b.h * 0.12); c.lineTo(x + pw / 2, b.y - b.h * 0.06);
        c.lineTo(x + pw, b.y + b.h * 0.12); c.closePath(); c.fillStyle = '#e5c49b'; c.fill();
      }
      box(c, b.x, b.y + b.h * 0.30, b.w, b.h * 0.10, 3, '#d8b287');
      box(c, b.x, b.y + b.h * 0.66, b.w, b.h * 0.10, 3, '#d8b287');
    },

    tree: function (c, b, P) {
      shade(c, b.cx, b.y + b.h * 0.99, b.w * 0.22, b.h * 0.04, 0.14);
      box(c, b.x + b.w * 0.42, b.y + b.h * 0.50, b.w * 0.16, b.h * 0.48, 4, '#b08a63');
      efill(c, b.cx, b.y + b.h * 0.34, b.w * 0.40, b.h * 0.32, '#8ec27c');
      efill(c, b.cx - b.w * 0.24, b.y + b.h * 0.44, b.w * 0.26, b.h * 0.22, '#7fb972');
      efill(c, b.cx + b.w * 0.24, b.y + b.h * 0.44, b.w * 0.26, b.h * 0.22, '#9ccb87');
      efill(c, b.cx - b.w * 0.06, b.y + b.h * 0.20, b.w * 0.18, b.h * 0.14, 'rgba(255,255,255,0.22)');
    },

    bush: function (c, b, P) {
      efill(c, b.cx - b.w * 0.24, b.y + b.h * 0.62, b.w * 0.26, b.h * 0.36, '#8ec27c');
      efill(c, b.cx + b.w * 0.24, b.y + b.h * 0.60, b.w * 0.26, b.h * 0.38, '#8ec27c');
      efill(c, b.cx, b.y + b.h * 0.46, b.w * 0.34, b.h * 0.46, '#9ccb87');
      for (var i = 0; i < 5; i++) {
        efill(c, b.x + b.w * (0.24 + i * 0.13), b.y + b.h * (0.42 + (i % 2) * 0.18), b.w * 0.035, b.w * 0.035, '#f4a2a0');
      }
    },

    flowerBed: function (c, b, P) {
      c.beginPath();
      c.moveTo(b.x, b.y + b.h * 0.34);
      c.lineTo(b.x + b.w, b.y + b.h * 0.34);
      c.lineTo(b.x + b.w * 0.94, b.y + b.h * 0.98);
      c.lineTo(b.x + b.w * 0.06, b.y + b.h * 0.98);
      c.closePath(); c.fillStyle = '#b98a63'; c.fill();
      box(c, b.x + b.w * 0.02, b.y + b.h * 0.36, b.w * 0.96, b.h * 0.12, 3, '#8f6746');
      var cols = ['#f2a0a0', '#f6c86e', '#e88f7c', '#f7e0a0'];
      for (var i = 0; i < 6; i++) {
        var fx = b.x + b.w * (0.12 + i * 0.15);
        var fy = b.y + b.h * (0.36 + (i % 2) * 0.08);
        line(c, fx, fy + b.h * 0.16, fx, fy, '#7fb972', 2.4);
        for (var k = 0; k < 5; k++) {
          var a = k * Math.PI * 2 / 5;
          efill(c, fx + Math.cos(a) * b.w * 0.024, fy + Math.sin(a) * b.w * 0.024, b.w * 0.020, b.w * 0.020, cols[i % 4]);
        }
        efill(c, fx, fy, b.w * 0.012, b.w * 0.012, '#f7e9b0');
      }
    },

    sunflower: function (c, b, P) {
      line(c, b.x + b.w * 0.5, b.y + b.h, b.x + b.w * 0.5, b.y + b.h * 0.28, '#7fa95f', Math.max(3, b.w * 0.035));
      leaf(c, b.x + b.w * 0.48, b.y + b.h * 0.70, b.h * 0.22, b.w * 0.20, -0.9, '#85b96d');
      leaf(c, b.x + b.w * 0.52, b.y + b.h * 0.56, b.h * 0.20, b.w * 0.18, 0.9, '#85b96d');
      for (var k = 0; k < 12; k++) {
        var a = k * Math.PI * 2 / 12;
        efill(c, b.x + b.w * 0.5 + Math.cos(a) * b.w * 0.20, b.y + b.h * 0.20 + Math.sin(a) * b.w * 0.20,
          b.w * 0.075, b.w * 0.075, '#f6c04e');
      }
      efill(c, b.x + b.w * 0.5, b.y + b.h * 0.20, b.w * 0.13, b.w * 0.13, '#a9763f');
      efill(c, b.x + b.w * 0.5, b.y + b.h * 0.20, b.w * 0.07, b.w * 0.07, '#8d5f30');
    },

    wateringCan: function (c, b, P) {
      shade(c, b.cx, b.y + b.h * 0.98, b.w * 0.34, b.h * 0.05, 0.12);
      box(c, b.x + b.w * 0.20, b.y + b.h * 0.34, b.w * 0.52, b.h * 0.58, 6, P.fabric2);
      c.beginPath();
      c.moveTo(b.x + b.w * 0.70, b.y + b.h * 0.48);
      c.lineTo(b.x + b.w * 0.98, b.y + b.h * 0.24);
      c.lineTo(b.x + b.w * 0.99, b.y + b.h * 0.34);
      c.lineTo(b.x + b.w * 0.74, b.y + b.h * 0.62);
      c.closePath(); c.fillStyle = P.fabric2; c.fill();
      c.beginPath(); c.arc(b.x + b.w * 0.42, b.y + b.h * 0.34, b.w * 0.20, Math.PI, 0);
      c.strokeStyle = '#6fb3a3'; c.lineWidth = 3; c.stroke();
    },

    potRow: function (c, b, P) {
      var pots = [0.16, 0.46, 0.74];
      for (var i = 0; i < 3; i++) {
        var px = b.x + b.w * pots[i];
        var pw = b.w * 0.26, ph = b.h * (0.42 + (i % 2) * 0.10);
        c.beginPath();
        c.moveTo(px, b.y + b.h - ph);
        c.lineTo(px + pw, b.y + b.h - ph);
        c.lineTo(px + pw * 0.82, b.y + b.h);
        c.lineTo(px + pw * 0.18, b.y + b.h);
        c.closePath(); c.fillStyle = i % 2 ? '#d98d63' : '#e0a879'; c.fill();
        box(c, px - pw * 0.04, b.y + b.h - ph - b.h * 0.06, pw * 1.08, b.h * 0.09, 2, i % 2 ? '#c97b53' : '#d2966a');
        leaf(c, px + pw * 0.5, b.y + b.h - ph - b.h * 0.04, ph * 0.9, pw * 0.4, 0, '#8ec27c');
        leaf(c, px + pw * 0.5, b.y + b.h - ph - b.h * 0.04, ph * 0.8, pw * 0.35, 0.7, '#7fb972');
      }
    },

    grassTuft: function (c, b, P) {
      for (var i = 0; i < 6; i++) {
        var gx = b.x + b.w * (0.12 + i * 0.15);
        c.beginPath();
        c.moveTo(gx, b.y + b.h);
        c.quadraticCurveTo(gx + b.w * 0.05, b.y + b.h * 0.5, gx + b.w * (i % 2 ? 0.10 : -0.04), b.y + b.h * 0.05);
        c.strokeStyle = i % 2 ? '#7fb972' : '#8ec27c'; c.lineWidth = 2.4; c.lineCap = 'round'; c.stroke();
      }
    },

    birdHouse: function (c, b, P) {
      line(c, b.cx, b.y + b.h, b.cx, b.y + b.h * 0.55, '#b08a63', Math.max(3, b.w * 0.06));
      c.beginPath();
      c.moveTo(b.x + b.w * 0.18, b.y + b.h * 0.20);
      c.lineTo(b.cx, b.y);
      c.lineTo(b.x + b.w * 0.82, b.y + b.h * 0.20);
      c.closePath(); c.fillStyle = '#cf8f6f'; c.fill();
      box(c, b.x + b.w * 0.20, b.y + b.h * 0.20, b.w * 0.60, b.h * 0.36, 3, '#e8bd93');
      efill(c, b.cx, b.y + b.h * 0.34, b.w * 0.10, b.w * 0.10, '#7c5b46');
      efill(c, b.cx, b.y + b.h * 0.32, b.w * 0.04, b.w * 0.04, '#5f4433');
    },

    awning: function (c, b, P) {
      var n = 8;
      for (var i = 0; i < n; i++) {
        var x = b.x + i * (b.w / n);
        c.beginPath();
        c.moveTo(x, b.y + b.h * 0.10);
        c.lineTo(x + b.w / n, b.y + b.h * 0.10);
        c.lineTo(x + b.w / n, b.y + b.h * 0.64);
        c.quadraticCurveTo(x + b.w / n * 0.5, b.y + b.h * 0.92, x, b.y + b.h * 0.64);
        c.closePath();
        c.fillStyle = i % 2 ? '#fff4e0' : P.accent; c.fill();
      }
      box(c, b.x - b.w * 0.01, b.y, b.w * 1.02, b.h * 0.14, 4, '#b96a4f');
      line(c, b.x + b.w * 0.04, b.y + b.h * 0.20, b.x + b.w * 0.02, b.y + b.h * 0.02, P.woodDark, 2);
      line(c, b.x + b.w * 0.96, b.y + b.h * 0.20, b.x + b.w * 0.98, b.y + b.h * 0.02, P.woodDark, 2);
    },

    shopWindow: function (c, b, P) {
      box(c, b.x - 5, b.y - 5, b.w + 10, b.h + 10, 8, P.woodDark);
      var g = c.createLinearGradient(0, b.y, 0, b.y + b.h);
      g.addColorStop(0, '#fff6e2'); g.addColorStop(1, '#ffe8c6');
      rr(c, b.x, b.y, b.w, b.h, 6); c.fillStyle = g; c.fill();
      // 안쪽 선반과 빵
      for (var s = 0; s < 2; s++) {
        var sy = b.y + b.h * (0.48 + s * 0.32);
        box(c, b.x + b.w * 0.06, sy, b.w * 0.88, b.h * 0.05, 2, P.wood);
        for (var i = 0; i < 4; i++) {
          efill(c, b.x + b.w * (0.16 + i * 0.22), sy - b.h * 0.04, b.w * 0.07, b.h * 0.05, '#e8b06a');
        }
      }
      line(c, b.x + b.w * 0.5, b.y, b.x + b.w * 0.5, b.y + b.h, P.woodDark, 3);
      rr(c, b.x, b.y, b.w, b.h, 6); c.strokeStyle = '#a5764f'; c.lineWidth = 3; c.stroke();
    },

    breadShelf: function (c, b, P) {
      box(c, b.x + b.w * 0.04, b.y, b.w * 0.05, b.h, 2, P.woodDark);
      box(c, b.x + b.w * 0.91, b.y, b.w * 0.05, b.h, 2, P.woodDark);
      for (var s = 0; s < 3; s++) {
        var sy = b.y + b.h * (0.28 + s * 0.26);
        box(c, b.x + b.w * 0.04, sy, b.w * 0.92, b.h * 0.055, 2, P.wood);
        for (var i = 0; i < 3; i++) {
          var bx = b.x + b.w * (0.16 + i * 0.30), by = sy - b.h * 0.05;
          efill(c, bx, by, b.w * 0.10, b.h * 0.045, i % 2 ? '#e0a25f' : '#edbb78');
          efill(c, bx - b.w * 0.03, by - b.h * 0.01, b.w * 0.04, b.h * 0.02, 'rgba(255,255,255,0.5)');
        }
      }
      box(c, b.x + b.w * 0.02, b.y + b.h * 0.96, b.w * 0.96, b.h * 0.05, 2, P.woodDark);
    },

    counter: function (c, b, P) {
      box(c, b.x, b.y + b.h * 0.30, b.w, b.h * 0.56, 6, P.wood);
      box(c, b.x - b.w * 0.01, b.y + b.h * 0.22, b.w * 1.02, b.h * 0.12, 5, '#d9a878');
      for (var i = 0; i < 4; i++) {
        box(c, b.x + b.w * (0.06 + i * 0.23), b.y + b.h * 0.44, b.w * 0.18, b.h * 0.30, 4, 'rgba(255,255,255,0.09)');
      }
      // 쟁반과 빵
      box(c, b.x + b.w * 0.08, b.y + b.h * 0.14, b.w * 0.34, b.h * 0.10, 4, '#f2e3c9');
      for (var k = 0; k < 3; k++) {
        efill(c, b.x + b.w * (0.14 + k * 0.10), b.y + b.h * 0.12, b.w * 0.045, b.h * 0.035, '#e8b06a');
      }
      // 금전 등록기
      box(c, b.x + b.w * 0.56, b.y - b.h * 0.10, b.w * 0.16, b.h * 0.32, 4, '#e3d3bd');
      box(c, b.x + b.w * 0.58, b.y - b.h * 0.14, b.w * 0.12, b.h * 0.08, 3, '#c9b79e');
      // 컵
      box(c, b.x + b.w * 0.78, b.y + b.h * 0.04, b.w * 0.07, b.h * 0.18, 3, P.fabric2);
      box(c, b.x + b.w * 0.88, b.y + b.h * 0.06, b.w * 0.07, b.h * 0.16, 3, P.cream);
    },

    crate: function (c, b, P) {
      box(c, b.x, b.y + b.h * 0.24, b.w, b.h * 0.76, 4, '#cf9f6f');
      box(c, b.x, b.y + b.h * 0.24, b.w, b.h * 0.10, 3, '#b98a5c');
      line(c, b.x + b.w * 0.5, b.y + b.h * 0.34, b.x + b.w * 0.5, b.y + b.h, 'rgba(150,105,62,0.4)', 2);
      line(c, b.x, b.y + b.h * 0.62, b.x + b.w, b.y + b.h * 0.62, 'rgba(150,105,62,0.35)', 2);
      // 바게트
      for (var i = 0; i < 3; i++) {
        c.save();
        c.translate(b.x + b.w * (0.26 + i * 0.22), b.y + b.h * 0.26);
        c.rotate(-0.4 + i * 0.12);
        box(c, -b.w * 0.05, -b.h * 0.34, b.w * 0.10, b.h * 0.38, b.w * 0.05, '#e9b876');
        c.restore();
      }
    },

    chalkboard: function (c, b, P) {
      box(c, b.x, b.y, b.w, b.h, 5, P.wood);
      box(c, b.x + b.w * 0.07, b.y + b.h * 0.07, b.w * 0.86, b.h * 0.78, 3, '#5d6d5c');
      line(c, b.x + b.w * 0.18, b.y + b.h * 0.26, b.x + b.w * 0.70, b.y + b.h * 0.26, 'rgba(255,255,255,0.72)', 2.4);
      line(c, b.x + b.w * 0.18, b.y + b.h * 0.42, b.x + b.w * 0.58, b.y + b.h * 0.42, 'rgba(255,255,255,0.55)', 2.2);
      line(c, b.x + b.w * 0.18, b.y + b.h * 0.58, b.x + b.w * 0.64, b.y + b.h * 0.58, 'rgba(255,255,255,0.45)', 2.2);
      efill(c, b.x + b.w * 0.24, b.y + b.h * 0.70, b.w * 0.06, b.w * 0.06, '#f2c04e');
    },

    tent: function (c, b, P) {
      shade(c, b.cx, b.y + b.h * 0.99, b.w * 0.44, b.h * 0.05, 0.15);
      c.beginPath();
      c.moveTo(b.cx, b.y + b.h * 0.04);
      c.lineTo(b.x + b.w, b.y + b.h * 0.98);
      c.lineTo(b.x, b.y + b.h * 0.98);
      c.closePath(); c.fillStyle = P.fabric; c.fill();
      c.beginPath();
      c.moveTo(b.cx, b.y + b.h * 0.14);
      c.lineTo(b.x + b.w * 0.70, b.y + b.h * 0.98);
      c.lineTo(b.x + b.w * 0.30, b.y + b.h * 0.98);
      c.closePath(); c.fillStyle = '#8a5b45'; c.fill();
      c.beginPath();
      c.moveTo(b.cx, b.y + b.h * 0.22);
      c.lineTo(b.x + b.w * 0.62, b.y + b.h * 0.98);
      c.lineTo(b.x + b.w * 0.38, b.y + b.h * 0.98);
      c.closePath(); c.fillStyle = 'rgba(255,226,170,0.35)'; c.fill();
      line(c, b.cx, b.y + b.h * 0.02, b.cx, b.y + b.h * 0.10, P.woodDark, 3);
      c.beginPath(); c.moveTo(b.cx, b.y + b.h * 0.02); c.lineTo(b.cx + b.w * 0.10, b.y + b.h * 0.06);
      c.lineTo(b.cx, b.y + b.h * 0.10); c.closePath(); c.fillStyle = P.accent2; c.fill();
      line(c, b.x + b.w * 0.02, b.y + b.h * 0.99, b.x + b.w * 0.16, b.y + b.h * 0.66, 'rgba(255,255,255,0.5)', 1.6);
    },

    campfire: function (c, b, P) {
      efill(c, b.cx, b.cy + b.h * 0.28, b.w * 0.40, b.h * 0.16, 'rgba(255,190,110,0.35)');
      // 통나무
      c.save();
      c.translate(b.x + b.w * 0.30, b.y + b.h * 0.80); c.rotate(0.16);
      box(c, -b.w * 0.22, -b.h * 0.10, b.w * 0.44, b.h * 0.20, b.h * 0.08, '#a9764d');
      c.restore();
      c.save();
      c.translate(b.x + b.w * 0.70, b.y + b.h * 0.82); c.rotate(-0.16);
      box(c, -b.w * 0.22, -b.h * 0.10, b.w * 0.44, b.h * 0.20, b.h * 0.08, '#b58459');
      c.restore();
      // 불꽃
      c.beginPath();
      c.moveTo(b.cx - b.w * 0.16, b.y + b.h * 0.74);
      c.quadraticCurveTo(b.cx - b.w * 0.20, b.y + b.h * 0.34, b.cx, b.y + b.h * 0.10);
      c.quadraticCurveTo(b.cx + b.w * 0.20, b.y + b.h * 0.36, b.cx + b.w * 0.16, b.y + b.h * 0.74);
      c.closePath(); c.fillStyle = '#f7a85c'; c.fill();
      c.beginPath();
      c.moveTo(b.cx - b.w * 0.08, b.y + b.h * 0.74);
      c.quadraticCurveTo(b.cx - b.w * 0.09, b.y + b.h * 0.46, b.cx, b.y + b.h * 0.28);
      c.quadraticCurveTo(b.cx + b.w * 0.10, b.y + b.h * 0.48, b.cx + b.w * 0.08, b.y + b.h * 0.74);
      c.closePath(); c.fillStyle = '#ffe08a'; c.fill();
    },

    logSeat: function (c, b, P) {
      shade(c, b.cx, b.y + b.h * 0.92, b.w * 0.40, b.h * 0.10, 0.14);
      box(c, b.x, b.y + b.h * 0.24, b.w, b.h * 0.60, b.h * 0.28, '#b0805a');
      efill(c, b.x + b.w * 0.18, b.y + b.h * 0.54, b.h * 0.16, b.h * 0.26, '#d3a879');
      efill(c, b.x + b.w * 0.18, b.y + b.h * 0.54, b.h * 0.08, b.h * 0.14, '#b98a5c');
      line(c, b.x + b.w * 0.36, b.y + b.h * 0.40, b.x + b.w * 0.92, b.y + b.h * 0.38, 'rgba(120,82,50,0.3)', 2);
    },

    pine: function (c, b, P) {
      shade(c, b.cx, b.y + b.h * 0.98, b.w * 0.24, b.h * 0.04, 0.14);
      box(c, b.x + b.w * 0.45, b.y + b.h * 0.62, b.w * 0.10, b.h * 0.36, 3, '#9c6f4a');
      for (var i = 0; i < 3; i++) {
        var top = b.y + b.h * (0.04 + i * 0.20);
        var spread = b.w * (0.24 + i * 0.11);
        var base = b.y + b.h * (0.34 + i * 0.22);
        c.beginPath();
        c.moveTo(b.cx, top);
        c.quadraticCurveTo(b.cx + spread * 0.5, base - b.h * 0.10, b.cx + spread, base);
        c.quadraticCurveTo(b.cx, base + b.h * 0.05, b.cx - spread, base);
        c.quadraticCurveTo(b.cx - spread * 0.5, base - b.h * 0.10, b.cx, top);
        c.closePath(); c.fillStyle = i % 2 ? '#78a877' : '#89b884'; c.fill();
      }
    },

    stringLights: function (c, b, P) {
      c.beginPath();
      c.moveTo(b.x, b.y + b.h * 0.10);
      c.quadraticCurveTo(b.x + b.w * 0.5, b.y + b.h, b.x + b.w, b.y + b.h * 0.10);
      c.strokeStyle = 'rgba(140,110,80,0.5)'; c.lineWidth = 1.6; c.stroke();
      for (var i = 1; i < 7; i++) {
        var t = i / 7;
        var x = b.x + b.w * t;
        var y = b.y + b.h * 0.10 + Math.sin(Math.PI * t) * b.h * 0.66;
        var k = i % 3;
        efill(c, x, y + b.h * 0.06, b.w * 0.010, b.w * 0.012, '#ffd98a');
        efill(c, x, y, b.w * 0.008, b.w * 0.008, k === 0 ? '#ffcf6b' : (k === 1 ? '#fff0b8' : '#ffd98a'));
      }
    },

    backpack: function (c, b, P) {
      box(c, b.x + b.w * 0.10, b.y + b.h * 0.24, b.w * 0.80, b.h * 0.74, 8, P.fabric);
      box(c, b.x + b.w * 0.16, b.y + b.h * 0.08, b.w * 0.68, b.h * 0.22, 7, '#d98a63');
      box(c, b.x + b.w * 0.22, b.y + b.h * 0.50, b.w * 0.56, b.h * 0.24, 4, 'rgba(255,255,255,0.55)');
      line(c, b.x + b.w * 0.5, b.y + b.h * 0.28, b.x + b.w * 0.5, b.y + b.h * 0.08, '#8f5b3f', 2);
    },

    mugTable: function (c, b, P) {
      box(c, b.x, b.y + b.h * 0.24, b.w, b.h * 0.12, 3, P.wood);
      box(c, b.x + b.w * 0.10, b.y + b.h * 0.36, b.w * 0.06, b.h * 0.62, 2, P.woodDark);
      box(c, b.x + b.w * 0.82, b.y + b.h * 0.36, b.w * 0.06, b.h * 0.62, 2, P.woodDark);
      box(c, b.x + b.w * 0.30, b.y + b.h * 0.02, b.w * 0.24, b.h * 0.22, 5, P.cream);
      box(c, b.x + b.w * 0.54, b.y + b.h * 0.06, b.w * 0.09, b.h * 0.12, 4, P.cream);
      box(c, b.x + b.w * 0.34, b.y + b.h * 0.06, b.w * 0.16, b.h * 0.06, 3, '#c98d63');
      c.beginPath(); c.moveTo(b.x + b.w * 0.40, b.y - b.h * 0.06);
      c.quadraticCurveTo(b.x + b.w * 0.50, b.y - b.h * 0.16, b.x + b.w * 0.58, b.y - b.h * 0.06);
      c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 2; c.stroke();
    },

    bookcase: function (c, b, P) {
      box(c, b.x, b.y, b.w, b.h, 5, P.wood);
      box(c, b.x + b.w * 0.04, b.y + b.h * 0.03, b.w * 0.92, b.h * 0.94, 3, '#8f6746');
      var cols = [P.fabric, P.fabric2, P.accent2, '#e8c98a', P.accent, '#a8c7a0', '#cdb3d8', '#e7a15e'];
      for (var s = 0; s < 4; s++) {
        var sy = b.y + b.h * (0.22 + s * 0.22);
        box(c, b.x + b.w * 0.05, sy, b.w * 0.90, b.h * 0.035, 2, P.wood);
        var x = b.x + b.w * 0.08;
        var n = 5 + (s % 2);
        for (var i = 0; i < n; i++) {
          var bw = b.w * (0.055 + ((i * 13) % 9) * 0.006);
          var bh = b.h * (0.14 + ((i * 7 + s * 5) % 12) * 0.006);
          box(c, x, sy - bh, bw, bh, 1.5, cols[(i + s * 3) % cols.length]);
          x += bw + b.w * 0.014;
          if (x > b.x + b.w * 0.9) break;
        }
      }
      box(c, b.x, b.y, b.w, b.h * 0.04, 3, P.woodDark);
      box(c, b.x, b.y + b.h * 0.96, b.w, b.h * 0.05, 3, P.woodDark);
    },

    ladder: function (c, b, P) {
      c.save();
      c.translate(b.cx, b.cy); c.rotate(0.09);
      box(c, -b.w * 0.5, -b.h * 0.5, b.w * 0.14, b.h, 3, P.wood);
      box(c, b.w * 0.36, -b.h * 0.5, b.w * 0.14, b.h, 3, P.wood);
      for (var i = 0; i < 6; i++) {
        box(c, -b.w * 0.46, -b.h * 0.42 + i * b.h * 0.16, b.w * 0.92, b.h * 0.035, 2, '#d9b287');
      }
      c.restore();
    },

    armchair: function (c, b, P) {
      shade(c, b.cx, b.y + b.h * 1.00, b.w * 0.44, b.h * 0.08, 0.15);
      // 등받이
      box(c, b.x + b.w * 0.13, b.y + b.h * 0.02, b.w * 0.74, b.h * 0.62, Math.min(b.w, b.h) * 0.22, P.fabric2);
      box(c, b.x + b.w * 0.22, b.y + b.h * 0.10, b.w * 0.56, b.h * 0.34, Math.min(b.w, b.h) * 0.16,
          'rgba(255,255,255,0.16)');
      // 좌석
      box(c, b.x + b.w * 0.06, b.y + b.h * 0.50, b.w * 0.88, b.h * 0.30, Math.min(b.w, b.h) * 0.14, '#7bbcac');
      // 팔걸이(둥근)
      box(c, b.x, b.y + b.h * 0.34, b.w * 0.20, b.h * 0.44, Math.min(b.w, b.h) * 0.16, P.fabric2);
      box(c, b.x + b.w * 0.80, b.y + b.h * 0.34, b.w * 0.20, b.h * 0.44, Math.min(b.w, b.h) * 0.16, P.fabric2);
      // 쿠션(비스듬히)
      c.save();
      c.translate(b.x + b.w * 0.38, b.y + b.h * 0.42);
      c.rotate(-0.14);
      box(c, -b.w * 0.16, -b.h * 0.12, b.w * 0.32, b.h * 0.22, 8, P.cream);
      efill(c, 0, 0, b.w * 0.02, b.w * 0.02, 'rgba(150,110,80,0.18)');
      c.restore();
      // 살짝 접힌 담요
      c.beginPath();
      c.moveTo(b.x + b.w * 0.78, b.y + b.h * 0.40);
      c.quadraticCurveTo(b.x + b.w * 0.96, b.y + b.h * 0.52, b.x + b.w * 0.92, b.y + b.h * 0.78);
      c.lineTo(b.x + b.w * 0.78, b.y + b.h * 0.74);
      c.closePath(); c.fillStyle = 'rgba(246,168,147,0.75)'; c.fill();
      // 다리
      box(c, b.x + b.w * 0.12, b.y + b.h * 0.78, b.w * 0.07, b.h * 0.18, 3, P.woodDark);
      box(c, b.x + b.w * 0.81, b.y + b.h * 0.78, b.w * 0.07, b.h * 0.18, 3, P.woodDark);
    },

    bookStack: function (c, b, P) {
      var cols = [P.fabric, P.fabric2, '#e8c98a', P.accent];
      for (var i = 0; i < 4; i++) {
        var w = b.w * (0.80 - i * 0.06), h = b.h * 0.19;
        box(c, b.x + (b.w - w) / 2, b.y + b.h * 0.94 - (i + 1) * h, w, h, 2, cols[i % 4]);
        line(c, b.x + b.w * 0.5, b.y + b.h * 0.94 - (i + 1) * h + h * 0.3,
          b.x + b.w * 0.5, b.y + b.h * 0.94 - (i + 1) * h + h * 0.7, 'rgba(255,255,255,0.5)', 1.4);
      }
      c.save();
      c.translate(b.x + b.w * 0.94, b.y + b.h * 0.80); c.rotate(-0.32);
      box(c, -b.w * 0.10, -b.h * 0.34, b.w * 0.20, b.h * 0.42, 2, '#cdb3d8');
      c.restore();
    },

    globeTable: function (c, b, P) {
      box(c, b.x, b.y + b.h * 0.40, b.w, b.h * 0.10, 3, P.wood);
      box(c, b.x + b.w * 0.42, b.y + b.h * 0.50, b.w * 0.16, b.h * 0.46, 3, P.woodDark);
      box(c, b.x + b.w * 0.14, b.y + b.h * 0.92, b.w * 0.72, b.h * 0.08, 3, P.wood);
      efill(c, b.x + b.w * 0.50, b.y + b.h * 0.20, b.w * 0.30, b.h * 0.18, P.fabric2);
      efill(c, b.x + b.w * 0.42, b.y + b.h * 0.18, b.w * 0.10, b.h * 0.08, '#9ed3b8');
      efill(c, b.x + b.w * 0.60, b.y + b.h * 0.24, b.w * 0.08, b.h * 0.06, '#9ed3b8');
      c.beginPath(); c.arc(b.x + b.w * 0.50, b.y + b.h * 0.20, b.w * 0.32, 0, 7);
      c.strokeStyle = P.woodDark; c.lineWidth = 2.4; c.stroke();
      box(c, b.x + b.w * 0.46, b.y + b.h * 0.36, b.w * 0.08, b.h * 0.06, 2, P.woodDark);
    },

    cafeCounter: function (c, b, P) {
      box(c, b.x, b.y + b.h * 0.32, b.w, b.h * 0.58, 6, P.wood);
      line(c, b.x + 2, b.y + b.h * 0.84, b.x + b.w - 2, b.y + b.h * 0.84, 'rgba(120,84,58,0.18)', 2);
      box(c, b.x, b.y + b.h * 0.84, b.w, b.h * 0.07, 3, P.woodDark);
      box(c, b.x - b.w * 0.012, b.y + b.h * 0.22, b.w * 1.024, b.h * 0.14, 6, P.cream);
      line(c, b.x - b.w * 0.012, b.y + b.h * 0.35, b.x + b.w * 1.012, b.y + b.h * 0.35,
           'rgba(120,84,58,0.16)', 2);
      for (var i = 0; i < 5; i++) {
        box(c, b.x + b.w * (0.04 + i * 0.19), b.y + b.h * 0.50, b.w * 0.15, b.h * 0.28, 4, 'rgba(255,255,255,0.16)');
      }
      // 에스프레소 머신
      box(c, b.x + b.w * 0.42, b.y - b.h * 0.16, b.w * 0.22, b.h * 0.42, 5, '#cfd8d4');
      box(c, b.x + b.w * 0.44, b.y - b.h * 0.22, b.w * 0.18, b.h * 0.08, 3, '#b8c4bf');
      efill(c, b.x + b.w * 0.47, b.y + b.h * 0.04, b.w * 0.03, b.w * 0.03, '#7f8b86');
      efill(c, b.x + b.w * 0.56, b.y + b.h * 0.04, b.w * 0.03, b.w * 0.03, '#7f8b86');
      // 케이크 스탠드
      box(c, b.x + b.w * 0.70, b.y + b.h * 0.16, b.w * 0.16, b.h * 0.12, 3, P.cream);
      c.beginPath(); c.arc(b.x + b.w * 0.78, b.y + b.h * 0.14, b.w * 0.10, Math.PI, 0);
      c.fillStyle = 'rgba(180,230,225,0.55)'; c.fill();
      // 컵 두 개
      box(c, b.x + b.w * 0.10, b.y + b.h * 0.10, b.w * 0.07, b.h * 0.16, 3, P.fabric2);
      box(c, b.x + b.w * 0.22, b.y + b.h * 0.12, b.w * 0.07, b.h * 0.14, 3, P.accent2);
    },

    stool: function (c, b, P) {
      box(c, b.x + b.w * 0.14, b.y + b.h * 0.52, b.w * 0.06, b.h * 0.46, 3, P.woodDark);
      box(c, b.x + b.w * 0.80, b.y + b.h * 0.52, b.w * 0.06, b.h * 0.46, 3, P.woodDark);
      box(c, b.x + b.w * 0.40, b.y + b.h * 0.66, b.w * 0.20, b.h * 0.14, 2, P.wood);
      efill(c, b.cx, b.y + b.h * 0.48, b.w * 0.40, b.h * 0.14, P.wood);
      efill(c, b.cx, b.y + b.h * 0.44, b.w * 0.34, b.h * 0.10, P.fabric2);
    },

    hangingPlant: function (c, b, P) {
      line(c, b.cx, b.y, b.cx, b.y + b.h * 0.34, '#b98a5c', 2);
      box(c, b.x + b.w * 0.28, b.y + b.h * 0.34, b.w * 0.44, b.h * 0.20, 3, '#d98d63');
      for (var i = 0; i < 5; i++) {
        var x = b.x + b.w * (0.34 + i * 0.08);
        leaf(c, x, b.y + b.h * (0.56 + (i % 3) * 0.12), b.h * 0.24, b.w * 0.10, (i % 2 ? 0.5 : -0.3), i % 2 ? '#7fb972' : '#8ec27c');
      }
    },

    roofBeam: function (c, b, P) {
      c.save();
      c.beginPath(); c.moveTo(b.x - 10, b.y + b.h); c.lineTo(b.cx, b.y - b.h * 0.10);
      c.lineTo(b.x + b.w + 10, b.y + b.h); c.closePath();
      c.fillStyle = 'rgba(214,186,150,0.55)'; c.fill();
      c.restore();
      line(c, b.x - 10, b.y + b.h * 0.96, b.cx, b.y - b.h * 0.06, P.wood, Math.max(4, b.h * 0.10));
      line(c, b.x + b.w + 10, b.y + b.h * 0.96, b.cx, b.y - b.h * 0.06, P.wood, Math.max(4, b.h * 0.10));
      line(c, b.x + b.w * 0.18, b.y + b.h * 0.62, b.x + b.w * 0.82, b.y + b.h * 0.62, P.wood, Math.max(3, b.h * 0.06));
    },

    hangingBulb: function (c, b, P) {
      line(c, b.cx, b.y, b.cx, b.y + b.h * 0.40, '#8b7355', 2);
      efill(c, b.cx, b.y + b.h * 0.58, b.w * 0.42, b.h * 0.30, 'rgba(255,222,150,0.30)');
      efill(c, b.cx, b.y + b.h * 0.52, b.w * 0.20, b.h * 0.18, '#ffe7b0');
      box(c, b.cx - b.w * 0.10, b.y + b.h * 0.40, b.w * 0.20, b.h * 0.10, 2, '#b98a5c');
    },

    easel: function (c, b, P) {
      line(c, b.cx, b.y + b.h * 0.30, b.x + b.w * 0.10, b.y + b.h, P.wood, 4);
      line(c, b.cx, b.y + b.h * 0.30, b.x + b.w * 0.90, b.y + b.h, P.wood, 4);
      line(c, b.cx, b.y + b.h * 0.30, b.cx, b.y + b.h * 0.80, P.wood, 4);
      line(c, b.x + b.w * 0.10, b.y + b.h * 0.96, b.cx, b.y + b.h * 0.30, '#c9a074', 3);
      line(c, b.x + b.w * 0.90, b.y + b.h * 0.96, b.cx, b.y + b.h * 0.30, '#c9a074', 3);
      box(c, b.x + b.w * 0.16, b.y + b.h * 0.06, b.w * 0.68, b.h * 0.46, 2, P.cream);
      box(c, b.x + b.w * 0.20, b.y + b.h * 0.10, b.w * 0.60, b.h * 0.38, 1, '#f6e2c6');
      efill(c, b.x + b.w * 0.36, b.y + b.h * 0.28, b.w * 0.10, b.h * 0.10, P.fabric2, 0.3);
      efill(c, b.x + b.w * 0.56, b.y + b.h * 0.34, b.w * 0.12, b.h * 0.07, P.fabric);
      efill(c, b.x + b.w * 0.62, b.y + b.h * 0.20, b.w * 0.05, b.w * 0.05, '#ffcf6b');
      box(c, b.x + b.w * 0.06, b.y + b.h * 0.50, b.w * 0.86, b.h * 0.05, 2, P.wood);
    },

    trunk: function (c, b, P) {
      shade(c, b.cx, b.y + b.h * 0.99, b.w * 0.42, b.h * 0.06, 0.15);
      box(c, b.x, b.y + b.h * 0.28, b.w, b.h * 0.70, 6, '#b0805a');
      box(c, b.x, b.y + b.h * 0.24, b.w, b.h * 0.14, 5, '#c08f64');
      for (var i = 0; i < 2; i++) {
        box(c, b.x + b.w * (0.14 + i * 0.58), b.y + b.h * 0.40, b.w * 0.10, b.h * 0.34, 2, '#d8b287');
        efill(c, b.x + b.w * (0.19 + i * 0.58), b.y + b.h * 0.56, b.w * 0.02, b.w * 0.02, '#8f6543');
      }
      line(c, b.x, b.y + b.h * 0.56, b.x + b.w, b.y + b.h * 0.56, 'rgba(120,82,50,0.3)', 2);
    },

    boxes: function (c, b, P) {
      box(c, b.x, b.y + b.h * 0.28, b.w * 0.58, b.h * 0.70, 3, '#e0bb8c');
      box(c, b.x + b.w * 0.10, b.y + b.h * 0.02, b.w * 0.40, b.h * 0.34, 3, '#eacaa0');
      box(c, b.x + b.w * 0.50, b.y + b.h * 0.50, b.w * 0.46, b.h * 0.48, 3, '#d7b184');
      line(c, b.x + b.w * 0.02, b.y + b.h * 0.62, b.x + b.w * 0.56, b.y + b.h * 0.62, 'rgba(150,110,70,0.45)', 2.4);
      line(c, b.x + b.w * 0.30, b.y + b.h * 0.02, b.x + b.w * 0.30, b.y + b.h * 0.36, 'rgba(255,255,255,0.5)', 3);
      box(c, b.x + b.w * 0.62, b.y + b.h * 0.44, b.w * 0.16, b.h * 0.10, 2, '#f2d9b2');
    },

    oldWindow: function (c, b, P) {
      box(c, b.x - 5, b.y - 5, b.w + 10, b.h + 10, 8, P.cream);
      c.beginPath();
      c.moveTo(b.x, b.y + b.h);
      c.lineTo(b.x, b.y + b.h * 0.30);
      c.quadraticCurveTo(b.x, b.y - b.h * 0.06, b.cx, b.y - b.h * 0.06);
      c.quadraticCurveTo(b.x + b.w, b.y - b.h * 0.06, b.x + b.w, b.y + b.h * 0.30);
      c.lineTo(b.x + b.w, b.y + b.h);
      c.closePath();
      var g = c.createLinearGradient(0, b.y, 0, b.y + b.h);
      g.addColorStop(0, '#cfe4f2'); g.addColorStop(1, '#f6f2d8');
      c.fillStyle = g; c.fill();
      c.save(); c.clip();
      efill(c, b.x + b.w * 0.66, b.y + b.h * 0.24, b.w * 0.10, b.w * 0.10, '#ffe9a4');
      cloud(c, b.x + b.w * 0.30, b.y + b.h * 0.30, b.w * 0.08, 'rgba(255,255,255,0.8)');
      ell(c, b.x + b.w * 0.5, b.y + b.h * 1.02, b.w * 0.5, b.h * 0.24, 0); c.fillStyle = '#c7dfa6'; c.fill();
      line(c, b.x + b.w * 0.5, b.y, b.x + b.w * 0.5, b.y + b.h, P.cream, Math.max(3, b.w * 0.028));
      line(c, b.x, b.y + b.h * 0.58, b.x + b.w, b.y + b.h * 0.58, P.cream, 3);
      c.restore();
      c.beginPath();
      c.moveTo(b.x, b.y + b.h);
      c.lineTo(b.x, b.y + b.h * 0.30);
      c.quadraticCurveTo(b.x, b.y - b.h * 0.06, b.cx, b.y - b.h * 0.06);
      c.quadraticCurveTo(b.x + b.w, b.y - b.h * 0.06, b.x + b.w, b.y + b.h * 0.30);
      c.lineTo(b.x + b.w, b.y + b.h);
      c.strokeStyle = '#e0c5a3'; c.lineWidth = 3; c.stroke();
    },

    crumbs: function (c, b, P) {
      var pts = [[0.2, 0.55], [0.42, 0.72], [0.62, 0.4], [0.78, 0.68], [0.52, 0.3]];
      for (var i = 0; i < pts.length; i++) {
        efill(c, b.x + b.w * pts[i][0], b.y + b.h * pts[i][1], b.w * 0.035, b.w * 0.030, 'rgba(200,160,110,0.75)');
      }
    },

    shelfJars: function (c, b, P) {
      box(c, b.x, b.y + b.h * 0.62, b.w, b.h * 0.14, 3, P.wood);
      box(c, b.x + b.w * 0.16, b.y + b.h * 0.74, b.w * 0.05, b.h * 0.20, 2, P.woodDark);
      box(c, b.x + b.w * 0.80, b.y + b.h * 0.74, b.w * 0.05, b.h * 0.20, 2, P.woodDark);
      var jars = [[0.10, 0.34, '#cfe6dc'], [0.30, 0.42, '#f2d6b0'], [0.50, 0.30, '#d9e7f0']];
      for (var i = 0; i < jars.length; i++) {
        var jx = b.x + b.w * jars[i][0], jh = b.h * jars[i][1], jw = b.w * 0.17;
        box(c, jx, b.y + b.h * 0.62 - jh, jw, jh, 3, jars[i][2]);
        box(c, jx + jw * 0.16, b.y + b.h * 0.62 - jh - b.h * 0.07, jw * 0.68, b.h * 0.09, 2, '#c9a37a');
        efill(c, jx + jw * 0.3, b.y + b.h * 0.62 - jh * 0.7, jw * 0.10, jh * 0.18, 'rgba(255,255,255,0.6)');
      }
      box(c, b.x + b.w * 0.72, b.y + b.h * 0.46, b.w * 0.16, b.h * 0.16, 3, '#d98d63');
      leaf(c, b.x + b.w * 0.80, b.y + b.h * 0.46, b.h * 0.28, b.w * 0.10, -0.2, P.green);
      leaf(c, b.x + b.w * 0.80, b.y + b.h * 0.46, b.h * 0.24, b.w * 0.09, 0.6, '#76ad68');
    },

    wallClock: function (c, b, P) {
      var cx = b.cx, cy = b.y + b.h * 0.46, R = Math.min(b.w, b.h) * 0.40;
      efill(c, cx + 2, cy + 3, R, R, 'rgba(120,84,58,0.12)');
      efill(c, cx, cy, R, R, P.cream);
      ell(c, cx, cy, R * 0.86, R * 0.86); c.strokeStyle = P.wood; c.lineWidth = Math.max(2, R * 0.14); c.stroke();
      for (var i = 0; i < 12; i++) {
        var a = i * Math.PI / 6;
        efill(c, cx + Math.cos(a) * R * 0.66, cy + Math.sin(a) * R * 0.66, R * 0.03, R * 0.03, 'rgba(150,110,78,0.45)');
      }
      line(c, cx, cy, cx, cy - R * 0.46, P.woodDark, Math.max(1.6, R * 0.09));
      line(c, cx, cy, cx + R * 0.34, cy + R * 0.16, P.accent, Math.max(1.4, R * 0.07));
      efill(c, cx, cy, R * 0.08, R * 0.08, P.woodDark);
      c.beginPath(); c.moveTo(cx - R * 0.2, cy - R); c.lineTo(cx, cy - R * 1.18); c.lineTo(cx + R * 0.2, cy - R);
      c.strokeStyle = P.wood; c.lineWidth = 2; c.stroke();
    },

    garland: function (c, b, P) {
      c.beginPath();
      c.moveTo(b.x, b.y + b.h * 0.10);
      c.quadraticCurveTo(b.cx, b.y + b.h * 0.86, b.x + b.w, b.y + b.h * 0.10);
      c.strokeStyle = 'rgba(140,110,80,0.55)'; c.lineWidth = 1.8; c.stroke();
      var cols = [P.accent, P.fabric2, P.cream, P.accent2];
      for (var i = 1; i <= 5; i++) {
        var t = i / 6;
        var x = b.x + b.w * t;
        var y = b.y + b.h * 0.10 + Math.sin(Math.PI * t) * b.h * 0.56;
        c.beginPath();
        c.moveTo(x - b.w * 0.055, y);
        c.lineTo(x + b.w * 0.055, y);
        c.lineTo(x, y + b.h * 0.26);
        c.closePath();
        c.fillStyle = cols[i % cols.length]; c.fill();
      }
    },

    wallLamp: function (c, b, P) {
      box(c, b.x + b.w * 0.42, b.y, b.w * 0.16, b.h * 0.18, 2, P.woodDark);
      line(c, b.x + b.w * 0.5, b.y + b.h * 0.14, b.x + b.w * 0.5, b.y + b.h * 0.38, P.woodDark, 2);
      efill(c, b.cx, b.y + b.h * 0.62, b.w * 0.30, b.h * 0.30, 'rgba(255,222,150,0.32)');
      c.beginPath();
      c.moveTo(b.x + b.w * 0.30, b.y + b.h * 0.40);
      c.lineTo(b.x + b.w * 0.70, b.y + b.h * 0.40);
      c.lineTo(b.x + b.w * 0.60, b.y + b.h * 0.66);
      c.lineTo(b.x + b.w * 0.40, b.y + b.h * 0.66);
      c.closePath(); c.fillStyle = P.cream; c.fill();
      efill(c, b.cx, b.y + b.h * 0.62, b.w * 0.08, b.h * 0.07, '#ffe7b0');
    },

    poster: function (c, b, P) {
      box(c, b.x, b.y, b.w, b.h, 4, P.woodDark);
      box(c, b.x + b.w * 0.06, b.y + b.h * 0.06, b.w * 0.88, b.h * 0.88, 2, '#fdf3df');
      // 고양이 실루엣 그림
      efill(c, b.cx, b.y + b.h * 0.62, b.w * 0.20, b.h * 0.20, P.fabric);
      efill(c, b.cx, b.y + b.h * 0.40, b.w * 0.15, b.h * 0.14, P.fabric);
      c.beginPath(); c.moveTo(b.cx - b.w * 0.16, b.y + b.h * 0.34); c.lineTo(b.cx - b.w * 0.10, b.y + b.h * 0.16);
      c.lineTo(b.cx - b.w * 0.02, b.y + b.h * 0.30); c.closePath(); c.fillStyle = P.fabric; c.fill();
      c.beginPath(); c.moveTo(b.cx + b.w * 0.16, b.y + b.h * 0.34); c.lineTo(b.cx + b.w * 0.10, b.y + b.h * 0.16);
      c.lineTo(b.cx + b.w * 0.02, b.y + b.h * 0.30); c.closePath(); c.fillStyle = P.fabric; c.fill();
      line(c, b.x + b.w * 0.22, b.y + b.h * 0.78, b.x + b.w * 0.78, b.y + b.h * 0.78, 'rgba(150,110,78,0.35)', 2);
      line(c, b.x + b.w * 0.32, b.y + b.h * 0.86, b.x + b.w * 0.68, b.y + b.h * 0.86, 'rgba(150,110,78,0.25)', 1.6);
    },

    rock: function (c, b, P) {
      efill(c, b.cx, b.y + b.h * 0.96, b.w * 0.38, b.h * 0.10, 'rgba(120,84,58,0.12)');
      c.beginPath();
      c.moveTo(b.x + b.w * 0.10, b.y + b.h * 0.92);
      c.quadraticCurveTo(b.x + b.w * 0.10, b.y + b.h * 0.36, b.x + b.w * 0.44, b.y + b.h * 0.28);
      c.quadraticCurveTo(b.x + b.w * 0.82, b.y + b.h * 0.24, b.x + b.w * 0.90, b.y + b.h * 0.58);
      c.quadraticCurveTo(b.x + b.w * 0.96, b.y + b.h * 0.92, b.x + b.w * 0.70, b.y + b.h * 0.94);
      c.closePath(); c.fillStyle = '#cfc6ba'; c.fill();
      c.beginPath();
      c.moveTo(b.x + b.w * 0.20, b.y + b.h * 0.42);
      c.quadraticCurveTo(b.x + b.w * 0.44, b.y + b.h * 0.26, b.x + b.w * 0.62, b.y + b.h * 0.36);
      c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 2; c.stroke();
      efill(c, b.x + b.w * 0.68, b.y + b.h * 0.78, b.w * 0.14, b.h * 0.07, '#a8c79a');
    }
  };

  function sofaCushion(c, x, y, w, h, col) {
    box(c, x, y, w, h, Math.min(w, h) * 0.30, col);
    box(c, x + w * 0.10, y + h * 0.10, w * 0.80, h * 0.26, Math.min(w, h) * 0.20, 'rgba(255,255,255,0.30)');
    rr(c, x, y, w, h, Math.min(w, h) * 0.30);
    c.strokeStyle = 'rgba(150,110,80,0.16)'; c.lineWidth = 1.6; c.stroke();
    efill(c, x + w * 0.5, y + h * 0.58, Math.min(w, h) * 0.06, Math.min(w, h) * 0.06, 'rgba(150,110,80,0.18)');
  }

  function curtain(c, x, y, w, h, col) {
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + w * 0.30, y + h * 0.55, x + w * 0.10, y + h);
    c.lineTo(x + w, y + h);
    c.quadraticCurveTo(x + w * 0.70, y + h * 0.5, x + w, y);
    c.closePath(); c.fillStyle = col; c.globalAlpha = 0.94; c.fill(); c.globalAlpha = 1;
    c.beginPath();
    c.moveTo(x + w * 0.34, y + h * 0.06);
    c.quadraticCurveTo(x + w * 0.46, y + h * 0.5, x + w * 0.34, y + h * 0.94);
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 2; c.stroke();
  }

  function framePic(c, x, y, w, h, col, frame) {
    box(c, x - 4, y - 4, w + 8, h + 8, 5, frame);
    box(c, x, y, w, h, 3, col);
    efill(c, x + w * 0.5, y + h * 0.58, w * 0.20, h * 0.20, 'rgba(255,255,255,0.5)');
    efill(c, x + w * 0.5, y + h * 0.24, w * 0.05, w * 0.05, '#fff6e8');
    efill(c, x + w * 0.34, y + h * 0.20, w * 0.035, w * 0.035, '#fff6e8');
    efill(c, x + w * 0.66, y + h * 0.20, w * 0.035, w * 0.035, '#fff6e8');
  }

  /* ======================================================================
     목표(고양이 · 소품)
     ==================================================================== */
  function drawCat(c, t, x, y, r, time) {
    var fur = t.furMain || '#f2a760', fur2 = t.fur2 || '#e08b45', belly = t.belly || '#ffe4c0';
    var ink = '#5d4a42', pink = '#f2a6a0';
    var outline = 'rgba(96,64,48,0.24)';
    c.save();
    c.translate(x, y);
    c.scale(r, r);
    c.rotate(t.rot || 0);
    if (t.flip) c.scale(-1, 1);

    var pose = t.pos || 'sit';
    efill(c, 0, 0.66, 0.60, 0.13, 'rgba(120,84,58,0.16)');

    function earshape(hx, hy, hr, s, k) {
      // s: -1 왼쪽 / 1 오른쪽, k: 크기
      k = k || 1;
      c.beginPath();
      c.moveTo(hx + s * hr * 0.86, hy - hr * 0.40);
      c.quadraticCurveTo(hx + s * hr * 1.10, hy - hr * 1.30, hx + s * hr * 0.34, hy - hr * 1.02);
      c.quadraticCurveTo(hx + s * hr * 0.30, hy - hr * 0.72, hx + s * hr * 0.10, hy - hr * 0.52);
      c.closePath();
      c.fillStyle = fur; c.fill();
      c.strokeStyle = outline; c.lineWidth = 0.045; c.stroke();
      c.beginPath();
      c.moveTo(hx + s * hr * 0.74, hy - hr * 0.48);
      c.quadraticCurveTo(hx + s * hr * 0.92, hy - hr * 1.02, hx + s * hr * 0.40, hy - hr * 0.86);
      c.quadraticCurveTo(hx + s * hr * 0.38, hy - hr * 0.66, hx + s * hr * 0.24, hy - hr * 0.54);
      c.closePath(); c.fillStyle = pink; c.fill();
    }
    function eyeShapes(ex, ey, rad, sleepy) {
      if (sleepy) {
        c.strokeStyle = ink; c.lineWidth = 0.06; c.lineCap = 'round';
        c.beginPath(); c.arc(-ex, ey, rad * 1.15, 0.25, Math.PI - 0.25); c.stroke();
        c.beginPath(); c.arc(ex, ey, rad * 1.15, 0.25, Math.PI - 0.25); c.stroke();
        return;
      }
      efill(c, -ex, ey, rad * 0.72, rad, ink);
      efill(c, ex, ey, rad * 0.72, rad, ink);
      efill(c, -ex + rad * 0.24, ey - rad * 0.34, rad * 0.28, rad * 0.32, '#ffffff');
      efill(c, ex + rad * 0.24, ey - rad * 0.34, rad * 0.28, rad * 0.32, '#ffffff');
    }
    function muzzle(hy, w) {
      w = w || 0.20;
      efill(c, 0, hy + 0.10, w, w * 0.70, belly);
      efill(c, 0, hy + 0.02, 0.055, 0.042, '#e2867c');
      c.strokeStyle = 'rgba(110,80,62,0.55)'; c.lineWidth = 0.030; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, hy + 0.06); c.lineTo(0, hy + 0.12); c.stroke();
      c.beginPath(); c.arc(-0.05, hy + 0.12, 0.05, 0, Math.PI); c.stroke();
      c.beginPath(); c.arc(0.05, hy + 0.12, 0.05, 0, Math.PI); c.stroke();
    }
    function whiskers(hy) {
      c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 0.026; c.lineCap = 'round';
      [-1, 1].forEach(function (s) {
        c.beginPath(); c.moveTo(s * 0.09, hy + 0.10); c.lineTo(s * 0.52, hy + 0.00); c.stroke();
        c.beginPath(); c.moveTo(s * 0.09, hy + 0.15); c.lineTo(s * 0.52, hy + 0.17); c.stroke();
      });
    }
    function headband(cy, w, n) {
      c.strokeStyle = fur2; c.lineWidth = 0.055; c.lineCap = 'round';
      for (var i = 0; i < n; i++) {
        var px = (i - (n - 1) / 2) * w;
        c.beginPath(); c.moveTo(px, cy); c.lineTo(px, cy + 0.14); c.stroke();
      }
    }
    function body(cy, rx, ry, bellyRx, bellyRy) {
      efill(c, 0, cy, rx, ry, fur);
      ell(c, 0, cy, rx, ry); c.strokeStyle = outline; c.lineWidth = 0.045; c.stroke();
      efill(c, 0, cy + ry * 0.30, bellyRx, bellyRy, belly);
    }
    function paw(px, py) {
      efill(c, px, py, 0.135, 0.095, belly);
      ell(c, px, py, 0.135, 0.095); c.strokeStyle = outline; c.lineWidth = 0.035; c.stroke();
      c.strokeStyle = 'rgba(150,110,86,0.45)'; c.lineWidth = 0.028;
      c.beginPath(); c.moveTo(px - 0.05, py + 0.005); c.lineTo(px - 0.05, py + 0.06); c.stroke();
      c.beginPath(); c.moveTo(px + 0.05, py + 0.005); c.lineTo(px + 0.05, py + 0.06); c.stroke();
    }

    if (pose === 'sit') {
      // 꼬리
      c.beginPath();
      c.moveTo(0.30, 0.40);
      c.bezierCurveTo(0.92, 0.52, 1.00, 0.02, 0.66, -0.06);
      c.strokeStyle = fur2; c.lineWidth = 0.26; c.lineCap = 'round'; c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 0.09; c.stroke();
      body(0.28, 0.50, 0.42, 0.30, 0.26);
      paw(-0.19, 0.60); paw(0.19, 0.60);
      efill(c, 0, -0.30, 0.44, 0.40, fur);
      ell(c, 0, -0.30, 0.44, 0.40); c.strokeStyle = outline; c.lineWidth = 0.045; c.stroke();
      earshape(0, -0.30, 0.44, -1); earshape(0, -0.30, 0.44, 1);
      headband(-0.50, 0.10, 3);
      eyeShapes(0.17, -0.30, 0.078);
      muzzle(-0.10);
      whiskers(-0.16);

    } else if (pose === 'loaf') {
      c.beginPath();
      c.moveTo(-0.62, 0.42);
      c.bezierCurveTo(-0.94, 0.58, -0.60, 0.78, 0.34, 0.66);
      c.strokeStyle = fur2; c.lineWidth = 0.20; c.lineCap = 'round'; c.stroke();
      body(0.34, 0.70, 0.32, 0.52, 0.16);
      paw(0.02, 0.56); paw(0.40, 0.54);
      efill(c, 0.26, 0.04, 0.36, 0.32, fur);
      ell(c, 0.26, 0.04, 0.36, 0.32); c.strokeStyle = outline; c.lineWidth = 0.045; c.stroke();
      earshape(0.26, 0.04, 0.36, -1); earshape(0.26, 0.04, 0.36, 1);
      headband(-0.14, 0.09, 3);
      eyeShapes(0.15, 0.02, 0.064, true);
      muzzle(0.20, 0.16);
      c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 0.024;
      c.beginPath(); c.moveTo(0.10, 0.26); c.lineTo(0.48, 0.22); c.stroke();

    } else if (pose === 'peek') {
      // 무엇인가 뒤에서 반쯤 내민 얼굴
      c.beginPath();
      c.moveTo(-0.36, 0.30);
      c.quadraticCurveTo(-0.42, -0.26, 0, -0.34);
      c.quadraticCurveTo(0.42, -0.26, 0.36, 0.30);
      c.quadraticCurveTo(0, 0.40, -0.36, 0.30);
      c.closePath(); c.fillStyle = fur; c.fill();
      c.strokeStyle = outline; c.lineWidth = 0.045; c.stroke();
      earshape(0, -0.30, 0.40, -1); earshape(0, -0.30, 0.40, 1);
      headband(-0.52, 0.09, 3);
      eyeShapes(0.16, -0.14, 0.075);
      muzzle(0.06, 0.18);
      whiskers(0.00);
      paw(-0.25, 0.30); paw(0.25, 0.30);

    } else if (pose === 'stretch') {
      c.beginPath();
      c.moveTo(-0.56, 0.26);
      c.bezierCurveTo(-0.90, -0.06, -1.02, -0.30, -0.86, -0.46);
      c.strokeStyle = fur2; c.lineWidth = 0.19; c.lineCap = 'round'; c.stroke();
      efill(c, 0, 0.32, 0.60, 0.26, fur);
      ell(c, 0, 0.32, 0.60, 0.26); c.strokeStyle = outline; c.lineWidth = 0.045; c.stroke();
      efill(c, 0, 0.42, 0.44, 0.13, belly);
      paw(0.50, 0.46); paw(0.74, 0.44);
      efill(c, 0.58, 0.04, 0.33, 0.30, fur);
      ell(c, 0.58, 0.04, 0.33, 0.30); c.strokeStyle = outline; c.lineWidth = 0.045; c.stroke();
      earshape(0.58, 0.04, 0.33, -1); earshape(0.58, 0.04, 0.33, 1);
      headband(0.58, -0.12, 3);
      eyeShapes(0.13, 0.04, 0.060, true);
      muzzle(0.18, 0.15);

    } else {
      // tail : 꼬리와 귀끝만 살짝 내민 냥이
      c.beginPath();
      c.moveTo(-0.34, 0.56);
      c.bezierCurveTo(0.52, 0.72, 0.76, -0.02, 0.18, -0.30);
      c.strokeStyle = fur; c.lineWidth = 0.27; c.lineCap = 'round'; c.stroke();
      c.strokeStyle = outline; c.lineWidth = 0.31; c.globalAlpha = 0.0; c.stroke();
      c.beginPath();
      c.moveTo(-0.34, 0.56);
      c.bezierCurveTo(0.52, 0.72, 0.76, -0.02, 0.18, -0.30);
      c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 0.08; c.lineCap = 'round'; c.stroke();
      c.strokeStyle = fur2; c.lineWidth = 0.06; c.lineCap = 'round';
      for (var ti = 0; ti < 4; ti++) {
        var ta = -0.30 + ti * 0.44;
        var tx = 0.30 + Math.cos(ta) * 0.30, ty = 0.34 - Math.sin(ta) * 0.34;
        c.beginPath(); c.moveTo(tx - 0.07, ty - 0.06); c.lineTo(tx + 0.08, ty + 0.07); c.stroke();
      }
      // 귀 두 개와 한쪽 눈
      c.beginPath(); c.moveTo(-0.44, 0.06); c.lineTo(-0.40, -0.34); c.lineTo(-0.12, -0.10); c.closePath();
      c.fillStyle = fur; c.fill(); c.strokeStyle = outline; c.lineWidth = 0.04; c.stroke();
      c.beginPath(); c.moveTo(-0.06, -0.12); c.lineTo(0.12, -0.40); c.lineTo(0.20, 0.00); c.closePath();
      c.fillStyle = fur; c.fill(); c.strokeStyle = outline; c.lineWidth = 0.04; c.stroke();
      efill(c, -0.33, 0.00, 0.045, 0.055, ink);
      efill(c, 0.10, 0.00, 0.045, 0.055, ink);
      efill(c, -0.33, -0.02, 0.015, 0.018, '#ffffff');
      efill(c, 0.10, -0.02, 0.015, 0.018, '#ffffff');
    }
    c.restore();
  }

  var ITEM_COLORS = {
    yarn: ['#f2a0a0', '#e07f7f'],
    fish: ['#9fd0dc', '#74b6c6'],
    milk: ['#fff6e6', '#cfd8d4'],
    bell: ['#f6c95c', '#d8a93c'],
    ribbon: ['#f2a0c0', '#e07fa8'],
    mouse: ['#c9c2bc', '#a9a19a'],
    sock: ['#c3dcc6', '#9ec4a4'],
    feather: ['#f6c95c', '#e0a93c']
  };

  function drawItem(c, t, x, y, r, time) {
    var key = t.art || 'yarn';
    var col = ITEM_COLORS[key] || ['#f2a0a0', '#e07f7f'];
    c.save();
    c.translate(x, y);
    c.scale(r, r);
    c.rotate((t.rot || 0) * 0.6);
    efill(c, 0, 0.82, 0.60, 0.12, 'rgba(120,84,58,0.14)');
    if (key === 'yarn') {
      efill(c, 0, 0.10, 0.60, 0.58, col[0]);
      c.strokeStyle = col[1]; c.lineWidth = 0.05;
      for (var i = 0; i < 4; i++) {
        c.beginPath(); c.ellipse(0, 0.10, 0.58, 0.26 + i * 0.10, 0, 0, 7); c.stroke();
      }
      c.beginPath(); c.moveTo(0.52, 0.24); c.quadraticCurveTo(0.86, 0.50, 0.62, 0.80);
      c.strokeStyle = col[1]; c.lineWidth = 0.055; c.stroke();
    } else if (key === 'fish') {
      efill(c, -0.20, 0.14, 0.54, 0.32, col[0]);
      c.beginPath(); c.moveTo(0.28, 0.14); c.lineTo(0.72, -0.10); c.lineTo(0.72, 0.38); c.closePath();
      c.fillStyle = col[1]; c.fill();
      efill(c, -0.46, 0.10, 0.06, 0.06, '#4f4740');
      c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 0.04;
      c.beginPath(); c.arc(-0.20, 0.14, 0.26, -1.1, 1.1); c.stroke();
      efill(c, -0.10, -0.04, 0.10, 0.06, 'rgba(255,255,255,0.5)');
    } else if (key === 'milk') {
      box(c, -0.26, -0.20, 0.52, 0.88, 0.12, col[0]);
      box(c, -0.16, -0.42, 0.32, 0.24, 0.06, '#e7ece8');
      box(c, -0.10, -0.56, 0.20, 0.16, 0.05, col[1]);
      box(c, -0.20, 0.10, 0.40, 0.30, 0.04, 'rgba(255,229,170,0.85)');
      efill(c, 0, 0.25, 0.10, 0.10, '#d9a05f');
    } else if (key === 'bell') {
      c.beginPath(); c.moveTo(-0.38, 0.42); c.quadraticCurveTo(-0.40, -0.30, 0, -0.36);
      c.quadraticCurveTo(0.40, -0.30, 0.38, 0.42); c.closePath();
      c.fillStyle = col[0]; c.fill();
      box(c, -0.44, 0.36, 0.88, 0.12, 0.06, col[1]);
      efill(c, 0, 0.50, 0.10, 0.10, col[1]);
      c.beginPath(); c.arc(0, -0.34, 0.13, Math.PI, 0); c.strokeStyle = col[1]; c.lineWidth = 0.06; c.stroke();
      efill(c, -0.12, 0.02, 0.08, 0.12, 'rgba(255,255,255,0.55)');
    } else if (key === 'ribbon') {
      c.beginPath(); c.moveTo(0, 0.06); c.bezierCurveTo(-0.52, -0.34, -0.62, 0.34, 0, 0.16);
      c.fillStyle = col[0]; c.fill();
      c.beginPath(); c.moveTo(0, 0.06); c.bezierCurveTo(0.52, -0.34, 0.62, 0.34, 0, 0.16);
      c.fillStyle = col[0]; c.fill();
      c.beginPath(); c.moveTo(-0.02, 0.14); c.quadraticCurveTo(-0.22, 0.56, -0.30, 0.74);
      c.lineTo(-0.16, 0.66); c.quadraticCurveTo(-0.04, 0.50, 0.0, 0.20); c.closePath();
      c.fillStyle = col[1]; c.fill();
      c.beginPath(); c.moveTo(0.04, 0.14); c.quadraticCurveTo(0.20, 0.56, 0.28, 0.74);
      c.lineTo(0.14, 0.66); c.quadraticCurveTo(0.04, 0.50, 0.02, 0.20); c.closePath();
      c.fillStyle = col[1]; c.fill();
      efill(c, 0, 0.10, 0.10, 0.10, col[1]);
    } else if (key === 'mouse') {
      efill(c, 0.02, 0.22, 0.48, 0.28, col[0]);
      efill(c, -0.26, 0.02, 0.14, 0.14, col[0]);
      efill(c, -0.30, 0.02, 0.08, 0.08, '#f2b6b0');
      efill(c, -0.42, 0.20, 0.05, 0.05, '#4f4740');
      c.beginPath(); c.moveTo(0.46, 0.22); c.quadraticCurveTo(0.82, 0.10, 0.72, 0.52);
      c.strokeStyle = col[1]; c.lineWidth = 0.06; c.stroke();
    } else if (key === 'sock') {
      c.beginPath(); c.moveTo(-0.20, -0.44); c.lineTo(0.22, -0.44); c.lineTo(0.22, 0.18);
      c.quadraticCurveTo(0.56, 0.30, 0.40, 0.56); c.quadraticCurveTo(0.20, 0.76, 0.02, 0.50);
      c.lineTo(-0.20, 0.20); c.closePath(); c.fillStyle = col[0]; c.fill();
      box(c, -0.22, -0.46, 0.46, 0.16, 0.05, col[1]);
      line(c, -0.10, 0.14, 0.22, 0.42, 'rgba(255,255,255,0.6)', 0.05);
    } else {
      // feather
      c.beginPath(); c.moveTo(0, 0.60); c.quadraticCurveTo(0.10, 0.10, -0.06, -0.42);
      c.strokeStyle = '#d9a05f'; c.lineWidth = 0.07; c.stroke();
      for (var k = 0; k < 5; k++) {
        var yy = -0.28 + k * 0.16;
        leaf(c, 0.02, yy + 0.12, 0.30, 0.16, -0.7 + k * 0.10, k % 2 ? col[0] : col[1]);
        leaf(c, -0.02, yy + 0.12, 0.30, 0.16, 0.7 - k * 0.10, k % 2 ? col[0] : col[1]);
      }
    }
    c.restore();
  }

  function drawTarget(c, t, x, y, scale, time) {
    var r = t.r * (scale == null ? 1 : scale);
    if (t.kind === 'cat') drawCat(c, t, x, y, r, time);
    else drawItem(c, t, x, y, r, time);
  }

  /* ======================================================================
     캔버스 · 상태
     ==================================================================== */
  var scene = $('scene'), sctx = scene.getContext('2d');
  var homeCanvas = $('home-canvas'), hctx = homeCanvas.getContext('2d');
  var view = { W: 0, H: 0, dpr: 1 };
  var bursts = [], shakeT = 0, needsDraw = true, lastT = 0, rafId = 0;
  var screen = 'home';

  var SAVE_KEY = 'catseek.v1';
  var save = { stars: {}, attackBest: 0, muted: false, cleared: 0 };
  try {
    var raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      save.stars = parsed.stars || {};
      save.attackBest = parsed.attackBest || 0;
      save.muted = !!parsed.muted;
    }
  } catch (e) { /* 저장소 없음 */ }
  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { }
  }
  function clearedCount() {
    var n = 0;
    for (var k in save.stars) if (save.stars[k] > 0) n++;
    return n;
  }

  /* ------------------------------------------------------------------ 소리 */
  var SFX = (function () {
    var ac = null, master = null, muted = !!save.muted;
    function ensure() {
      if (ac) return ac;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ac = new AC();
        master = ac.createGain();
        master.gain.value = 0.30;
        master.connect(ac.destination);
      } catch (e) { ac = null; }
      return ac;
    }
    function resume() {
      var a = ensure();
      if (a && a.state === 'suspended') a.resume();
    }
    function tone(freq, dur, type, vol, delay, glideTo) {
      if (muted) return;
      var a = ensure(); if (!a) return;
      var t0 = a.currentTime + (delay || 0);
      var o = a.createOscillator(), g = a.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.25, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.03);
    }
    function noise(dur, vol, freq) {
      if (muted) return;
      var a = ensure(); if (!a) return;
      var len = Math.floor(a.sampleRate * dur);
      var buf = a.createBuffer(1, len, a.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
      var src = a.createBufferSource(); src.buffer = buf;
      var f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 2200; f.Q.value = 1.2;
      var g = a.createGain(); g.gain.value = vol || 0.12;
      src.connect(f); f.connect(g); g.connect(master);
      src.start();
    }
    return {
      resume: resume,
      isMuted: function () { return muted; },
      setMuted: function (m) { muted = !!m; save.muted = !!m; persist(); },
      tap: function () { tone(660, 0.06, 'sine', 0.10); },
      meow: function (combo) {
        // "야옹~ 뾰롱!" — 글라이드 두 번 + 반짝임
        var base = 520 + Math.min(3, combo || 0) * 40;
        tone(base, 0.20, 'sine', 0.22, 0, base * 1.55);
        tone(base * 1.5, 0.16, 'triangle', 0.14, 0.11, base * 1.05);
        tone(base * 2, 0.12, 'sine', 0.16, 0.26, base * 3.1);
        tone(base * 3, 0.22, 'sine', 0.10, 0.32);
        noise(0.13, 0.05, 4200);
      },
      combo: function (n) {
        var base = 784 * Math.pow(2, Math.min(4, n) / 12);
        tone(base, 0.10, 'triangle', 0.13, 0);
        tone(base * 1.25, 0.10, 'triangle', 0.12, 0.08);
        tone(base * 1.5, 0.16, 'triangle', 0.11, 0.16);
      },
      hint: function () {
        tone(1046, 0.22, 'sine', 0.14, 0);
        tone(1568, 0.30, 'sine', 0.10, 0.09);
        noise(0.18, 0.04, 5200);
      },
      clear: function () {
        var notes = [523, 659, 784, 1046, 1318];
        notes.forEach(function (f, i) { tone(f, 0.28, 'triangle', 0.16, i * 0.10); });
        tone(1568, 0.50, 'sine', 0.10, 0.50);
        noise(0.35, 0.06, 3600);
      },
      miss: function () { tone(180, 0.12, 'sine', 0.14, 0, 130); },
      ui: function () { tone(520, 0.07, 'sine', 0.10); }
    };
  })();

  /* -------------------------------------------------------------- 레이아웃 */
  function fitCanvas() {
    var wrap = $('stage-wrap');
    var rect = wrap.getBoundingClientRect();
    var w = Math.floor(Math.min(rect.width, window.innerWidth));
    var h = Math.floor(Math.min(rect.height, window.innerHeight));
    if (w < 60 || h < 60) return false;
    var dpr = Math.min(2.5, window.devicePixelRatio || 1);
    view.W = w; view.H = h; view.dpr = dpr;
    scene.width = Math.round(w * dpr);
    scene.height = Math.round(h * dpr);
    scene.style.width = w + 'px';
    scene.style.height = h + 'px';
    needsDraw = true;
    return true;
  }

  function layoutForScreen() {
    if (screen !== 'play') return;
    fitCanvas();
    var st = C.state();
    if (!st.layout) return;
    if (Math.abs(st.layout.W - view.W) > 1 || Math.abs(st.layout.H - view.H) > 1) {
      C.resize(view.W, view.H);
      buildTray();
    }
    needsDraw = true;
  }

  /* ------------------------------------------------------------ 렌더링 */
  function render(nowMs) {
    if (!C.state().layout || screen !== 'play') return;
    var L = C.state().layout;
    var s = C.state().zoom;
    var cam = C.state().cam;
    var dpr = view.dpr;

    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, scene.width, scene.height);

    sctx.save();
    // 흔들림(오답)
    if (shakeT > 0) {
      var k = Math.max(0, shakeT) / 220;
      sctx.translate(Math.sin(nowMs / 22) * 4 * k, Math.cos(nowMs / 27) * 2 * k);
    }
    sctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * cam.x, dpr * cam.y);

    drawBase(sctx, L);
    for (var i = 0; i < L.props.length; i++) {
      var p = L.props[i];
      var fn = PROPS[p.t];
      if (fn) {
        try { fn(sctx, p.box, L.pal, L); } catch (e) { /* 소품 하나 실패는 무시 */ }
      }
    }
    // 목표
    for (var t = 0; t < L.targets.length; t++) {
      var tg = L.targets[t];
      if (C.state().found[tg.id]) continue;
      drawTarget(sctx, tg, tg.x, tg.y, 1, nowMs);
    }
    // 힌트 링
    var hintT = C.hintActive(nowMs);
    if (hintT) {
      var pulse = 1 + Math.sin(nowMs / 180) * 0.12;
      sctx.save();
      sctx.translate(hintT.x, hintT.y);
      sctx.beginPath(); sctx.arc(0, 0, hintT.hr * 1.55 * pulse, 0, 7);
      sctx.strokeStyle = 'rgba(240,138,112,0.9)'; sctx.lineWidth = Math.max(2, hintT.r * 0.16);
      sctx.setLineDash([hintT.r * 0.5, hintT.r * 0.35]);
      sctx.stroke();
      sctx.setLineDash([]);
      sctx.beginPath(); sctx.arc(0, 0, hintT.hr * 1.9 * pulse, 0, 7);
      sctx.strokeStyle = 'rgba(255,244,210,0.65)'; sctx.lineWidth = 1.5; sctx.stroke();
      for (var sp = 0; sp < 6; sp++) {
        var a = sp * Math.PI / 3 + nowMs / 900;
        var rr2 = hintT.hr * (1.75 + Math.sin(nowMs / 240 + sp) * 0.22);
        starPath(sctx, Math.cos(a) * rr2, Math.sin(a) * rr2, hintT.r * 0.16, hintT.r * 0.07, 4);
        sctx.fillStyle = 'rgba(255,230,170,0.95)'; sctx.fill();
      }
      sctx.restore();
    }
    // 발견 반짝임
    for (var b = bursts.length - 1; b >= 0; b--) {
      var bu = bursts[b];
      var age = nowMs - bu.t0;
      if (age > 900) { bursts.splice(b, 1); continue; }
      var p2 = age / 900;
      sctx.save();
      sctx.translate(bu.x, bu.y);
      sctx.globalAlpha = 1 - p2;
      sctx.beginPath(); sctx.arc(0, 0, bu.r * (1.1 + p2 * 1.7), 0, 7);
      sctx.strokeStyle = 'rgba(255,214,130,0.95)'; sctx.lineWidth = Math.max(2, bu.r * 0.22 * (1 - p2)); sctx.stroke();
      sctx.beginPath(); sctx.arc(0, 0, bu.r * (0.6 + p2 * 0.9), 0, 7);
      sctx.strokeStyle = 'rgba(255,255,255,0.9)'; sctx.lineWidth = 1.6; sctx.stroke();
      for (var k2 = 0; k2 < 8; k2++) {
        var a2 = k2 * Math.PI / 4 + bu.seed;
        var dist = bu.r * (0.9 + p2 * 2.2);
        starPath(sctx, Math.cos(a2) * dist, Math.sin(a2) * dist, bu.r * 0.24 * (1 - p2 * 0.5), bu.r * 0.10, 4);
        sctx.fillStyle = k2 % 2 ? 'rgba(255,240,190,1)' : 'rgba(246,168,147,1)';
        sctx.fill();
      }
      sctx.restore();
    }
    sctx.restore();
  }

  function loop(nowMs) {
    rafId = requestAnimationFrame(loop);
    var animating = bursts.length > 0 || shakeT > 0 || !!C.hintActive(nowMs);
    if (shakeT > 0) shakeT -= 16;
    if (animating || needsDraw) {
      render(nowMs);
      needsDraw = false;
    }
  }

  /* ---------------------------------------------------------------- 홈 그림 */
  function drawHome() {
    var wrap = homeCanvas.parentElement;
    var w = wrap.clientWidth, h = wrap.clientHeight;
    var dpr = Math.min(2.5, window.devicePixelRatio || 1);
    homeCanvas.width = Math.round(w * dpr);
    homeCanvas.height = Math.round(h * dpr);
    homeCanvas.style.width = w + 'px';
    homeCanvas.style.height = h + 'px';
    var c = hctx;
    if (w < 10 || h < 10) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);

    var P = C.THEMES.living.pal;
    var L = { W: w, H: h, pal: P, kind: 'room', pattern: 'dots' };
    drawBase(c, L);
    PROPS.window(c, { x: w * 0.02, y: h * 0.06, w: w * 0.32, h: h * 0.40, cx: w * 0.18, cy: h * 0.26 }, P, L);
    PROPS.shelfWall(c, { x: w * 0.62, y: h * 0.10, w: w * 0.30, h: h * 0.15, cx: w * 0.77, cy: h * 0.175 }, P, L);
    PROPS.frames(c, { x: w * 0.48, y: h * 0.06, w: w * 0.13, h: h * 0.13, cx: w * 0.545, cy: h * 0.125 }, P, L);
    PROPS.sofa(c, { x: w * 0.08, y: h * 0.48, w: w * 0.60, h: h * 0.36, cx: w * 0.38, cy: h * 0.66 }, P, L);
    PROPS.plant(c, { x: w * 0.74, y: h * 0.46, w: w * 0.18, h: h * 0.34, cx: w * 0.83, cy: h * 0.63 }, P, L);
    PROPS.basket(c, { x: w * 0.02, y: h * 0.80, w: w * 0.17, h: h * 0.15, cx: w * 0.105, cy: h * 0.875 }, P, L);

    drawCat(c, { kind: 'cat', pos: 'peek', furMain: '#f2a760', fur2: '#e08b45', belly: '#ffe4c0', rot: 0, flip: false }, w * 0.30, h * 0.50, h * 0.060);
    drawCat(c, { kind: 'cat', pos: 'loaf', furMain: '#b8b3ae', fur2: '#948e8a', belly: '#f5efe6', rot: 0, flip: true }, w * 0.60, h * 0.60, h * 0.058);
    drawCat(c, { kind: 'cat', pos: 'sit', furMain: '#6d6461', fur2: '#544c4a', belly: '#a79d98', rot: 0, flip: true }, w * 0.70, h * 0.88, h * 0.052);

    // 돋보기와 반짝이
    c.save();
    c.translate(w * 0.40, h * 0.18);
    c.rotate(-0.6);
    var mr = Math.min(w, h) * 0.065;
    c.beginPath(); c.arc(0, 0, mr, 0, 7);
    c.fillStyle = 'rgba(255,255,255,0.42)'; c.fill();
    c.strokeStyle = '#c98a5e'; c.lineWidth = Math.max(3, mr * 0.20); c.stroke();
    line(c, mr * 0.72, mr * 0.72, mr * 1.5, mr * 1.5, '#a3703f', Math.max(4, mr * 0.26));
    c.beginPath(); c.arc(0, 0, mr * 0.62, 3.4, 5.4);
    c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 2; c.stroke();
    c.restore();
    starPath(c, w * 0.22, h * 0.08, h * 0.022, h * 0.009, 4);
    c.fillStyle = 'rgba(255,255,255,0.95)'; c.fill();
    starPath(c, w * 0.52, h * 0.30, h * 0.014, h * 0.006, 4);
    c.fillStyle = 'rgba(255,240,180,0.95)'; c.fill();
  }

  /* ---------------------------------------------------------------- 화면 전환 */
  function show(name) {
    if (screen !== name && typeof hideOverlay === 'function') hideOverlay();
    screen = name;
    ['home', 'stages', 'play'].forEach(function (n) {
      var el = $('screen-' + n);
      if (el) el.classList.toggle('is-on', n === name);
    });
    if (name === 'home') {
      requestAnimationFrame(drawHome);
      updateHome();
    }
    if (name === 'stages') buildStageGrid();
  }

  function updateHome() {
    var n = clearedCount();
    $('home-progress').textContent = C.STAGE_COUNT + '개 방 · ' + n + ' 클리어';
    $('home-best').textContent = save.attackBest || 0;
    var total = 0;
    for (var k in save.stars) total += save.stars[k];
    $('home-stars').textContent = total;
  }

  function buildStageGrid() {
    var grid = $('stage-grid');
    grid.innerHTML = '';
    var total = 0;
    for (var i = 1; i <= C.STAGE_COUNT; i++) {
      var plan = C.STAGE_PLAN[i - 1];
      var th = C.THEMES[plan.theme];
      var st = save.stars[i] || 0;
      total += st;
      var b = document.createElement('button');
      b.className = 'stage-card';
      b.dataset.stage = i;
      var starTxt = '';
      for (var s = 0; s < 3; s++) starTxt += s < st ? '★' : '☆';
      b.innerHTML = '<span class="num">' + i + '</span>' +
        '<span class="th">' + th.name + '</span>' +
        '<span class="st">' + starTxt + '</span>' +
        '<span class="cnt">' + plan.n + '마리</span>';
      b.addEventListener('click', (function (idx) {
        return function () { SFX.resume(); SFX.ui(); startStage(idx); };
      })(i));
      grid.appendChild(b);
    }
    $('stage-total').textContent = '★ ' + total;
  }

  /* ---------------------------------------------------------------- 트레이 */
  function buildTray() {
    var st = C.state();
    var list = $('tray-list');
    list.innerHTML = '';
    if (st.mode === 'attack') {
      list.classList.add('attack');
      list.innerHTML = '<div class="attack-hint">' +
        '<b id="atk-combo">콤보 x1</b><span>찾을수록 점수가 쌓여요!</span></div>';
      return;
    }
    list.classList.remove('attack');
    var targets = st.layout.targets;
    targets.forEach(function (t) {
      var chip = document.createElement('div');
      chip.className = 'chip';
      chip.dataset.id = t.id;
      var cv = document.createElement('canvas');
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = 46 * dpr; cv.height = 46 * dpr;
      cv.style.width = '46px'; cv.style.height = '46px';
      var cx = cv.getContext('2d');
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var scale = 15 / (t.r * 1);
      cx.save();
      if (t.kind === 'cat') drawCat(cx, t, 23, 26, 15, 0);
      else drawItem(cx, t, 23, 26, 20, 0);
      cx.restore();
      var nm = document.createElement('span');
      nm.className = 'cname';
      nm.textContent = t.name;
      var chk = document.createElement('span');
      chk.className = 'chk';
      chk.textContent = '✓';
      chip.appendChild(cv);
      chip.appendChild(nm);
      chip.appendChild(chk);
      list.appendChild(chip);
    });
    markTray();
  }

  function markTray() {
    var st = C.state();
    var chips = $('tray-list').querySelectorAll('.chip');
    for (var i = 0; i < chips.length; i++) {
      var id = chips[i].dataset.id;
      chips[i].classList.toggle('found', !!st.found[id]);
    }
  }

  /* ---------------------------------------------------------------- HUD */
  function updateHud() {
    var st = C.state();
    if (!st.layout) return;
    $('hud-title').textContent = st.layout.themeName;
    $('hud-sub').textContent = st.mode === 'attack' ? '타임어택' : st.stage + '탄';
    if (st.mode === 'attack') {
      $('hud-stat').innerHTML = '<b>' + Math.ceil(st.timeLeft) + '</b>초 · ' + st.score + '점';
      var ac = $('atk-combo');
      if (ac) ac.textContent = '콤보 x' + Math.max(1, st.combo) + ' · ' + st.score + '점';
    } else {
      $('hud-stat').innerHTML = '<b>' + st.foundCount + '</b> / ' + st.layout.targets.length;
    }
    $('hint-count').textContent = st.hints;
    $('btn-hint').classList.toggle('off', st.hints <= 0);
    $('zoom-label').textContent = (st.zoom > 1.2 ? '1.8x' : '1x');
    $('btn-zoom').classList.toggle('on', st.zoom > 1.2);
  }

  /* ---------------------------------------------------------------- 시작 */
  function startStage(idx) {
    show('play');
    var tries = 0;
    function ready() {
      if (!fitCanvas() && tries++ < 8) { requestAnimationFrame(ready); return; }
      var st = C.startStage(idx, view.W, view.H);
      st.hints = C.HINT_COUNT;
      buildTray();
      updateHud();
      hideOverlay();
      needsDraw = true;
      setTimeout(function () { if (screen === 'play') layoutForScreen(); }, 220);
    }
    requestAnimationFrame(ready);
  }

  function startAttack() {
    show('play');
    var tries = 0;
    function ready() {
      if (!fitCanvas() && tries++ < 8) { requestAnimationFrame(ready); return; }
      var st = C.startAttack(view.W, view.H, (Date.now() % 90000) | 0);
      st.attackBest = save.attackBest || 0;
      buildTray();
      updateHud();
      hideOverlay();
      needsDraw = true;
      setTimeout(function () { if (screen === 'play') layoutForScreen(); }, 220);
    }
    requestAnimationFrame(ready);
  }

  /* ---------------------------------------------------------------- 입력 */
  var pointers = new Map();
  var drag = null, lastTap = { t: 0, x: 0, y: 0 }, pinch = null, zoomCooldownUntil = 0;

  function canvasPoint(e) {
    var rect = scene.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  function toWorld(sx, sy) {
    var st = C.state();
    return { x: (sx - st.cam.x) / st.zoom, y: (sy - st.cam.y) / st.zoom };
  }

  scene.addEventListener('pointerdown', function (e) {
    SFX.resume();
    scene.setPointerCapture(e.pointerId);
    var p = canvasPoint(e);
    pointers.set(e.pointerId, { x: p.x, y: p.y, x0: p.x, y0: p.y, t: performance.now(), moved: 0 });
    if (pointers.size === 2) {
      var pts = Array.from(pointers.values());
      pinch = {
        dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        zoom0: C.state().zoom,
        mid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
        cam0: { x: C.state().cam.x, y: C.state().cam.y }
      };
      drag = null;
    }
    e.preventDefault();
  }, { passive: false });

  scene.addEventListener('pointermove', function (e) {
    var rec = pointers.get(e.pointerId);
    if (!rec) return;
    var p = canvasPoint(e);
    rec.moved += Math.hypot(p.x - rec.x, p.y - rec.y);
    rec.x = p.x; rec.y = p.y;

    if (pointers.size >= 2 && pinch) {
      var pts = Array.from(pointers.values());
      var d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      var target = Math.max(1, Math.min(C.ZOOM_MAX, pinch.zoom0 * (d / Math.max(1, pinch.dist))));
      var st = C.state();
      var wx = (pinch.mid.x - pinch.cam0.x) / pinch.zoom0;
      var wy = (pinch.mid.y - pinch.cam0.y) / pinch.zoom0;
      st.zoom = target;
      st.cam.x = pinch.mid.x - wx * target;
      st.cam.y = pinch.mid.y - wy * target;
      C.clampCam();
      needsDraw = true;
      updateHud();
      e.preventDefault();
      return;
    }
    if (pointers.size === 1 && C.state().zoom > 1.01) {
      if (!drag) drag = { x: rec.x, y: rec.y };
      var st2 = C.state();
      st2.cam.x += (rec.x - drag.x);
      st2.cam.y += (rec.y - drag.y);
      drag.x = rec.x; drag.y = rec.y;
      C.clampCam();
      needsDraw = true;
    }
  }, { passive: false });

  function endPointer(e) {
    var rec = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 1) {
      var other = Array.from(pointers.values())[0];
      drag = { x: other.x, y: other.y };
    }
    if (!rec) return;
    if (rec.moved > 14) { drag = null; return; }
    if (drag) { drag = null; return; }

    var now = performance.now();
    var wp = toWorld(rec.x, rec.y);
    handleTap(wp.x, wp.y, rec.x, rec.y, now);
  }
  scene.addEventListener('pointerup', endPointer);
  scene.addEventListener('pointercancel', function (e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
  });

  function handleTap(wx, wy, sx, sy, now) {
    var st = C.state();
    if (st.done || st.paused) return;
    if (now < zoomCooldownUntil) { lastTap = { t: 0, x: 0, y: 0 }; return; }
    // 더블탭 → 확대/원복
    var isDouble = (now - lastTap.t < 330) && Math.hypot(sx - lastTap.x, sy - lastTap.y) < 30;
    lastTap = { t: now, x: sx, y: sy };
    if (isDouble) {
      toggleZoom(sx, sy);
      return;
    }
    var ev = C.tap(wx, wy);
    if (ev.type === 'found') {
      bursts.push({ x: ev.x, y: ev.y, r: ev.target.r, t0: now, seed: Math.random() * 6 });
      SFX.meow(ev.combo);
      if (ev.combo > 1) SFX.combo(ev.combo);
      floater(sx, sy, ev.combo > 1 ? ('냥! x' + ev.combo) : '냥!', ev.combo > 2 ? 'big' : '');
      markTray();
      updateHud();
      needsDraw = true;
      if (ev.stageClear) {
        setTimeout(function () { stageClearPanel(ev); }, 620);
      }
      if (st.mode === 'attack' && st.layout.targets.length > 8) {
        // 무한 스폰 시 트레이 생략 — 상태만 갱신
        buildTray();
      }
    } else if (ev.type === 'miss') {
      SFX.miss();
      shakeT = 200;
      floater(sx, sy, '톡', 'miss');
      needsDraw = true;
      updateHud();
    } else if (ev.type === 'found-before') {
      floater(sx, sy, '이미 찾음', 'soft');
    } else if (ev.type === 'no-hint') {
      floater(sx, sy, '힌트 없음', 'soft');
    }
  }

  function toggleZoom(sx, sy) {
    var st = C.state();
    var rect = scene.getBoundingClientRect();
    var px = sx == null ? rect.width / 2 : sx;
    var py = sy == null ? rect.height / 2 : sy;
    var next = st.zoom > 1.2 ? 1 : C.ZOOM_MAX;
    var wx = (px - st.cam.x) / st.zoom;
    var wy = (py - st.cam.y) / st.zoom;
    st.zoom = next;
    st.cam.x = px - wx * next;
    st.cam.y = py - wy * next;
    C.clampCam();
    needsDraw = true;
    updateHud();
    SFX.tap();
    lastTap = { t: 0, x: 0, y: 0 };
    zoomCooldownUntil = performance.now() + 150;
  }

  var floatLayer = $('floaters');
  var floatTimers = [];
  function floater(sx, sy, text, cls) {
    var d = document.createElement('div');
    d.className = 'floater ' + (cls || '');
    d.textContent = text;
    d.style.left = sx + 'px';
    d.style.top = sy + 'px';
    floatLayer.appendChild(d);
    var tm = setTimeout(function () {
      if (d.parentNode) d.parentNode.removeChild(d);
    }, 900);
    floatTimers.push(tm);
  }

  /* ---------------------------------------------------------------- 오버레이 */
  var overlay = $('overlay'), panel = $('panel');

  function hideOverlay() {
    overlay.hidden = true;
    panel.innerHTML = '';
  }
  function showOverlay(html) {
    overlay.hidden = false;
    panel.innerHTML = html;
  }
  function starsHtml(n) {
    var out = '';
    for (var i = 0; i < 3; i++) out += '<span class="' + (i < n ? 'on' : 'off') + '">★</span>';
    return '<div class="stars">' + out + '</div>';
  }

  function stageClearPanel(ev) {
    var st = C.state();
    var stage = st.stage;
    var prev = save.stars[stage] || 0;
    if (ev.stars > prev) save.stars[stage] = ev.stars;
    persist();
    SFX.clear();
    var isLast = stage >= C.STAGE_COUNT;
    var secs = ev.elapsed.toFixed(1);
    showOverlay(
      '<div class="panel-inner">' +
      '<p class="eyebrow">' + (isLast ? '모든 방 클리어!' : '스테이지 클리어') + '</p>' +
      '<h2>' + st.layout.themeName + ' ' + stage + '탄</h2>' +
      starsHtml(ev.stars) +
      '<div class="stat-row"><span>기록 ' + secs + '초</span><span>헛탭 ' + st.misses + '번</span>' +
      '<span>최고 콤보 x' + st.bestCombo + '</span></div>' +
      '<div class="panel-btns">' +
      (isLast
        ? '<button class="btn primary" data-act="attack">타임어택 도전</button>' +
          '<button class="btn ghost" data-act="stages">스테이지 목록</button>'
        : '<button class="btn primary" data-act="next">다음 스테이지</button>' +
          '<button class="btn ghost" data-act="retry">다시 하기</button>' +
          '<button class="btn plain" data-act="stages">목록</button>') +
      '</div></div>'
    );
  }

  function attackOverPanel() {
    var st = C.state();
    var best = Math.max(save.attackBest || 0, st.score);
    save.attackBest = best;
    persist();
    SFX.clear();
    showOverlay(
      '<div class="panel-inner">' +
      '<p class="eyebrow">타임 오버</p>' +
      '<h2>' + st.score + '점</h2>' +
      '<div class="stat-row"><span>찾은 냥이 ' + st.attackFound + '마리</span>' +
      '<span>최고 콤보 x' + Math.max(1, st.bestCombo) + '</span></div>' +
      '<p class="best-line">최고 기록 <b>' + best + '</b>점' + (st.score >= best ? ' · 신기록!' : '') + '</p>' +
      '<div class="panel-btns">' +
      '<button class="btn primary" data-act="attack-retry">한 번 더</button>' +
      '<button class="btn ghost" data-act="home">홈으로</button>' +
      '</div></div>'
    );
  }

  function helpPanel() {
    SFX.ui();
    showOverlay(
      '<div class="panel-inner left">' +
      '<p class="eyebrow">이렇게 해요</p>' +
      '<h2>냥이 숨바꼭질</h2>' +
      '<ol class="howto">' +
      '<li><b>아래 트레이</b>에 찾을 냥이와 소품이 있어요.</li>' +
      '<li>방 안을 살펴보고 <b>톡톡 눌러</b> 찾아보세요. 반쯤 숨은 꼬리·귀도 있어요!</li>' +
      '<li>모두 찾으면 <b>별 1~3개</b>! 헛탭이 적고 빠를수록 별이 늘어요.</li>' +
      '<li>돋보기 버튼은 남은 냥이 하나를 <b>반짝</b>여 줘요. (스테이지당 3번)</li>' +
      '<li>화면을 <b>두 번 톡</b> 하거나 집게손가락으로 벌리면 <b>1.8배 확대</b>, 끌어서 이동!</li>' +
      '</ol>' +
      '<div class="panel-btns"><button class="btn primary" data-act="close-help">알겠어요</button></div>' +
      '</div>'
    );
  }

  panel.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-act]');
    if (!btn) return;
    var act = btn.dataset.act;
    SFX.ui();
    var st = C.state();
    if (act === 'next') { hideOverlay(); startStage(st.stage + 1); }
    else if (act === 'retry') { hideOverlay(); startStage(st.stage); }
    else if (act === 'stages') { hideOverlay(); show('stages'); }
    else if (act === 'home') { hideOverlay(); show('home'); }
    else if (act === 'attack') { hideOverlay(); startAttack(); }
    else if (act === 'attack-retry') { hideOverlay(); startAttack(); }
    else if (act === 'close-help') { hideOverlay(); }
  });

  /* ---------------------------------------------------------------- 버튼 */
  function bind(id, fn) {
    var el = $(id);
    if (el) el.addEventListener('click', fn);
  }
  bind('btn-play', function () { SFX.resume(); SFX.ui(); show('stages'); });
  bind('btn-attack', function () { SFX.resume(); SFX.ui(); startAttack(); });
  bind('btn-back-home', function () { SFX.ui(); show('home'); });
  bind('btn-help', function () { SFX.resume(); helpPanel(); });
  bind('btn-exit', function () {
    SFX.ui();
    var st = C.state();
    if (st.mode === 'attack') { show('home'); }
    else show('stages');
  });
  bind('btn-hint', function () {
    var st = C.state();
    var ev = C.useHint(performance.now());
    if (ev && ev.type === 'hint') {
      SFX.hint();
      var L = st.layout;
      var sx = ev.target.x * st.zoom + st.cam.x;
      var sy = ev.target.y * st.zoom + st.cam.y;
      floater(Math.min(view.W - 40, Math.max(40, sx)), Math.max(30, sy - 30), '여기 봐!', 'hint');
      needsDraw = true;
      updateHud();
    } else if (ev && ev.type === 'no-hint') {
      SFX.miss();
    }
  });
  bind('btn-zoom', function () { toggleZoom(null, null); });
  bind('btn-sound', function () {
    SFX.resume();
    SFX.setMuted(!SFX.isMuted());
    updateSoundBtn();
    if (!SFX.isMuted()) SFX.ui();
  });
  function updateSoundBtn() {
    var b = $('btn-sound');
    if (b) b.classList.toggle('muted', SFX.isMuted());
  }

  /* ---------------------------------------------------------------- 시계 */
  var lastTick = performance.now();
  setInterval(function () {
    if (screen !== 'play') return;
    var st = C.state();
    if (!st.layout) return;
    if (st.done) return;
    var t = performance.now();
    var dt = (t - lastTick) / 1000;
    lastTick = t;
    if (st.mode === 'attack') {
      C.tick(dt);
      updateHud();
      if (st.done) attackOverPanel();
    } else {
      updateHud();
    }
  }, 200);

  /* ---------------------------------------------------------------- 리사이즈 */
  var rzTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rzTimer);
    rzTimer = setTimeout(function () {
      if (screen === 'play') layoutForScreen();
      if (screen === 'home') drawHome();
      needsDraw = true;
    }, 120);
  });
  window.addEventListener('orientationchange', function () {
    setTimeout(function () {
      if (screen === 'play') layoutForScreen();
      if (screen === 'home') drawHome();
    }, 260);
  });

  /* ---------------------------------------------------------------- 부트 */
  function boot() {
    updateSoundBtn();
    show('home');
    drawHome();
    rafId = requestAnimationFrame(loop);
    var st = C.state();
    // 테스트/검증용: 홈에서 바로 시작할 수 있게
    window.CATSEEK_APP = {
      startStage: startStage, startAttack: startAttack, show: show,
      toggleZoom: toggleZoom, updateHud: updateHud, drawHome: drawHome,
      zoomAt: function (scale, sx, sy) {
        var s = C.state();
        var wx = (sx - s.cam.x) / s.zoom, wy = (sy - s.cam.y) / s.zoom;
        s.zoom = scale; s.cam.x = sx - wx * scale; s.cam.y = sy - wy * scale;
        C.clampCam(); needsDraw = true; updateHud();
      },
      cam: function () { return C.state().cam; },
      view: function () { return view; },
      trayCount: function () { return document.querySelectorAll('#tray-list .chip').length; },
      debugCatGrid: function (ctx, poses, furs) {
        var idx = 0;
        poses.forEach(function (pose, row) {
          furs.forEach(function (f, col) {
            var x = 90 + col * 140, y = 90 + row * 110;
            drawCat(ctx, { kind: 'cat', pos: pose, furMain: f[0], fur2: f[1], belly: f[2], rot: 0, flip: false }, x, y, 34);
            idx++;
          });
        });
      },
      debugItemGrid: function (ctx, items) {
        items.forEach(function (k, i) {
          drawItem(ctx, { kind: 'item', art: k }, 80 + i * 110, 80, 34);
        });
      },
      debugOneCat: function (ctx, t, x, y, r) {
        drawCat(ctx, t, x, y, r);
      }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

})();
