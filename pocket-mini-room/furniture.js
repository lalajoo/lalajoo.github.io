/* ==========================================================================
   포켓 미니 룸 · furniture.js
   손으로 그린 파스텔 미니어처 SVG 가구/소품 라이브러리
   - 모든 아이템은 (0,0) 을 방 바닥 접점으로, 위쪽(-y)으로 그려진다.
   - 색은 CSS 변수(--a, --b, --c, --wood, --wood2, --leaf, --cream, --glass)로
     칠해져 있어서 톤(색상 테마)을 바꾸면 가구 색이 함께 바뀐다.
   ========================================================================== */
(function () {
  'use strict';

  var P = function (d, f, o) { return '<path d="' + d + '" fill="' + f + '" ' + (o || '') + '/>'; };
  var R = function (x, y, w, h, rx, f, o) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + rx + '" fill="' + f + '" ' + (o || '') + '/>';
  };
  var E = function (cx, cy, rx, ry, f, o) {
    return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="' + f + '" ' + (o || '') + '/>';
  };
  var C = function (cx, cy, r, f, o) {
    return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + f + '" ' + (o || '') + '/>';
  };
  var L = function (x1, y1, x2, y2, s, w, o) {
    return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + (s || 'var(--ink)') + '" stroke-width="' + (w || 2) + '" stroke-linecap="round" ' + (o || '') + '/>';
  };
  var Q = function (d, s, w, f, o) {
    return '<path d="' + d + '" fill="' + (f || 'none') + '" stroke="' + (s || 'var(--ink)') + '" stroke-width="' + (w || 2) + '" stroke-linecap="round" stroke-linejoin="round" ' + (o || '') + '/>';
  };
  /* 아이소 상자: 앞면 + 오른쪽면 + 윗면 (y0 = 바닥, 높이 h, 깊이 d) */
  var iso = function (w, d, h, top, front, side, x, y0) {
    x = x || 0; y0 = y0 || 0;
    var t = top || 'var(--b)', f = front || 'var(--a)', s = side || 'var(--c)';
    return P('M' + (x - w / 2) + ' ' + y0 + ' L' + (x - w / 2) + ' ' + (y0 - h) + ' L' + (x + w / 2) + ' ' + (y0 - h) + ' L' + (x + w / 2) + ' ' + y0 + ' Z', f)
      + P('M' + (x + w / 2) + ' ' + (y0 - h) + ' L' + (x + w / 2 + d) + ' ' + (y0 - h - d * 0.5) + ' L' + (x + w / 2 + d) + ' ' + (y0 - d * 0.5) + ' L' + (x + w / 2) + ' ' + y0 + ' Z', s)
      + P('M' + (x - w / 2) + ' ' + (y0 - h) + ' L' + (x - w / 2 + d) + ' ' + (y0 - h - d * 0.5) + ' L' + (x + w / 2 + d) + ' ' + (y0 - h - d * 0.5) + ' L' + (x + w / 2) + ' ' + (y0 - h) + ' Z', t);
  };
  var shine = function (x, y, r, o) {
    return C(x, y, r, '#ffffff', 'opacity="' + (o || 0.55) + '"');
  };

  var A = {};

  /* ============================ 1. 햇살 자취방 ============================ */

  A.bed = { n: '아늑한 침대', w: 150, h: 100, f: function () {
    return R(-72, -82, 17, 78, 8, 'var(--wood2)')
      + R(-69, -76, 11, 46, 5, 'var(--a)', 'opacity="0.55"')
      + R(-66, -34, 132, 30, 9, 'var(--wood)')
      + R(-64, -50, 128, 22, 10, 'var(--cream)')
      + P('M-12 -52 h70 a12 12 0 0 1 12 12 v20 h-82 z', 'var(--a)')
      + P('M-12 -52 h70 a12 12 0 0 1 12 12 h-82 z', 'var(--b)', 'opacity="0.7"')
      + Q('M-8 -24 q10 6 20 0 q10 6 20 0 q10 6 20 0', 'var(--c)', 1.6, 'none', 'opacity="0.55"')
      + R(-58, -56, 34, 16, 8, '#fffdf8')
      + Q('M-46 -50 q6 4 12 0', 'var(--ink)', 1.3, 'none', 'opacity="0.5"')
      + Q('M-66 -20 h132', 'var(--wood2)', 1.6, 'none', 'opacity="0.45"')
      + R(-62, -6, 12, 8, 3, 'var(--wood2)') + R(50, -6, 12, 8, 3, 'var(--wood2)');
  } };

  A.rug = { n: '포근한 러그', w: 170, h: 46, f: function () {
    return E(0, -6, 80, 26, 'var(--b)')
      + E(0, -6, 62, 18, 'var(--a)', 'opacity="0.75"')
      + E(0, -6, 34, 10, 'var(--c)', 'opacity="0.55"')
      + Q('M-80 -6 q80 22 160 0', 'var(--c)', 1.6, 'none', 'opacity="0.5"')
      + Q('M-62 2 l10 -6 M-30 6 l10 -6 M8 6 l10 -6 M46 2 l10 -6', 'var(--c)', 1.4, 'none', 'opacity="0.55"');
  } };

  A.desk = { n: '원목 책상', w: 130, h: 96, f: function () {
    return iso(104, 14, 9, 'var(--wood)', 'var(--wood2)', 'var(--wood)')
      + R(-46, -9, 9, 9, 2, 'var(--wood2)') + R(38, -9, 9, 9, 2, 'var(--wood2)')
      + R(-48, -78, 40, 32, 4, 'var(--b)')
      + R(-48, -78, 40, 8, 3, 'var(--a)')
      + L(-44, -70, -12, -70, 'var(--ink)', 1.2, 'opacity="0.35"')
      + L(-44, -64, -20, -64, 'var(--ink)', 1.2, 'opacity="0.35"')
      + R(-40, -50, 6, 4, 1, 'var(--ink)', 'opacity="0.22"')
      + R(18, -40, 16, 14, 3, 'var(--cream)')
      + Q('M22 -40 q4 -8 8 0', 'var(--ink)', 1.6)
      + R(34, -30, 12, 18, 3, 'var(--c)', 'opacity="0.85"')
      + P('M38 -30 q-8 -4 -8 -12 q9 1 9 10', 'var(--leaf)')
      + P('M40 -30 q8 -5 8 -14 q-9 2 -9 12', 'var(--leaf2)');
  } };

  A.chair = { n: '나무 의자', w: 80, h: 100, f: function () {
    return R(-26, -46, 52, 10, 4, 'var(--wood)')
      + R(-30, -52, 8, 12, 3, 'var(--wood2)')
      + R(-24, -84, 46, 38, 8, 'var(--b)')
      + R(-20, -80, 38, 12, 5, 'var(--a)', 'opacity="0.75"')
      + L(-22, -36, -26, 0, 'var(--wood2)', 5) + L(22, -36, 26, 0, 'var(--wood2)', 5)
      + L(-20, -36, -10, -2, 'var(--wood)', 3, 'opacity="0.7"')
      + L(20, -36, 10, -2, 'var(--wood)', 3, 'opacity="0.7"');
  } };

  A.floorlamp = { n: '플로어 램프', w: 90, h: 150, f: function () {
    return E(0, -2, 26, 8, 'var(--wood2)')
      + L(0, -4, 0, -104, 'var(--wood2)', 5)
      + P('M-34 -104 q34 -12 68 0 l-12 -34 q-22 -8 -44 0 z', 'var(--a)')
      + P('M-34 -104 q34 -12 68 0 l-4 -10 q-30 -10 -60 0 z', 'var(--b)', 'opacity="0.8"')
      + E(0, -96, 34, 9, '#fff1c9', 'opacity="0.75"')
      + C(0, -104, 4, '#fff8e0');
  } };

  A.plant = { n: '몬스테라 화분', w: 96, h: 116, f: function () {
    return P('M-22 -2 h44 l-6 34 h-32 z', 'var(--c)')
      + R(-24, -8, 48, 10, 4, 'var(--c)')
      + Q('M-2 -34 q-4 -18 8 -26', 'var(--leaf2)', 2.5, 'none')
      + P('M-4 -44 q-40 -14 -44 -48 q40 2 48 40', 'var(--leaf)')
      + P('M0 -52 q38 -18 44 -52 q-40 4 -46 44', 'var(--leaf2)')
      + P('M-2 -70 q-28 -22 -22 -56 q30 12 26 52', 'var(--leaf)')
      + Q('M-22 -84 l16 10 M22 -92 l-16 12 M-8 -104 l8 16', 'var(--leaf2)', 1.4, 'none', 'opacity="0.7"');
  } };

  A.curtain = { n: '창가 커튼', w: 130, h: 126, f: function () {
    return R(-58, -126, 116, 108, 6, 'var(--glass)')
      + R(-58, -126, 116, 108, 6, 'none', 'opacity="0.9" stroke="var(--wood2)" stroke-width="4"')
      + L(0, -126, 0, -20, 'var(--wood2)', 4)
      + P('M-58 -126 q-6 56 10 106 l-22 0 q-6 -56 4 -106 z', 'var(--a)')
      + P('M58 -126 q6 56 -10 106 l22 0 q6 -56 -4 -106 z', 'var(--a)')
      + P('M-54 -126 q-4 54 8 100 l6 -2 q-10 -46 -6 -98 z', 'var(--b)', 'opacity="0.85"')
      + P('M54 -126 q4 54 -8 100 l-6 -2 q10 -46 6 -98 z', 'var(--b)', 'opacity="0.85"')
      + L(-64, -128, 64, -128, 'var(--wood2)', 5)
      + Q('M-30 -96 q16 10 30 0', '#ffffff', 2, 'none', 'opacity="0.7"');
  } };

  A.clock = { n: '벽 시계', w: 66, h: 66, f: function () {
    var s = '';
    for (var i = 0; i < 12; i++) {
      var ang = i * Math.PI / 6;
      s += L(Math.sin(ang) * 20, -30 - Math.cos(ang) * 20, Math.sin(ang) * 24, -30 - Math.cos(ang) * 24, 'var(--ink)', i % 3 === 0 ? 2.4 : 1.2, 'opacity="0.6"');
    }
    return C(0, -30, 30, 'var(--cream)')
      + C(0, -30, 30, 'none', 'stroke="var(--wood2)" stroke-width="4"')
      + C(0, -30, 24, 'var(--b)', 'opacity="0.55"')
      + s + L(0, -30, 0, -48, 'var(--ink)', 3) + L(0, -30, 12, -22, 'var(--ink)', 2.4)
      + C(0, -30, 3.4, 'var(--ink)');
  } };

  A.books = { n: '책 더미', w: 80, h: 62, f: function () {
    return R(-32, -14, 64, 14, 3, 'var(--a)')
      + R(-30, -26, 58, 13, 3, 'var(--b)')
      + R(-34, -37, 66, 12, 3, 'var(--c)')
      + R(-24, -47, 46, 11, 3, 'var(--a)')
      + L(-26, -14, 28, -14, '#ffffff', 1.6, 'opacity="0.6"')
      + L(-24, -26, 24, -26, 'var(--ink)', 1.4, 'opacity="0.3"')
      + L(-28, -37, 28, -37, '#ffffff', 1.6, 'opacity="0.5"')
      + R(22, -58, 12, 12, 3, 'var(--leaf)')
      + C(28, -52, 2, 'var(--leaf2)');
  } };

  A.bear = { n: '곰인형', w: 74, h: 76, f: function () {
    return C(-18, -54, 10, 'var(--a)') + C(18, -54, 10, 'var(--a)')
      + E(0, -18, 24, 18, 'var(--a)')
      + C(0, -46, 20, 'var(--a)')
      + C(0, -42, 12, 'var(--b)')
      + C(-7, -48, 2.6, 'var(--ink)') + C(7, -48, 2.6, 'var(--ink)')
      + Q('M-4 -40 q4 4 8 0', 'var(--ink)', 1.6)
      + E(0, -22, 12, 9, 'var(--b)')
      + Q('M-24 -22 q-8 4 -4 10', 'var(--a)', 8, 'none')
      + E(-14, -8, 7, 5, 'var(--a)') + E(14, -8, 7, 5, 'var(--a)')
      + Q('M-18 -6 q4 4 8 0 M10 -6 q4 4 8 0', 'var(--c)', 1.4);
  } };

  A.basket = { n: '빨래 바구니', w: 84, h: 78, f: function () {
    return P('M-30 -2 h60 l-7 -40 h-46 z', 'var(--b)')
      + P('M-33 -42 q33 -10 66 0 l-2 9 q-31 -8 -62 0 z', 'var(--a)')
      + P('M-25 -46 q9 -18 26 -16 q17 2 22 16 q-24 9 -48 0', 'var(--cream)')
      + P('M-18 -50 q9 -12 22 -10', '#ffffff', 'opacity="0.75"')
      + Q('M-24 -12 h48 M-22 -22 h44 M-20 -32 h40', 'var(--wood2)', 1.5, 'none', 'opacity="0.4"')
      + Q('M-27 -8 q27 9 54 0', 'var(--c)', 1.6, 'none', 'opacity="0.4"')
      + Q('M-10 -58 q10 6 20 0', 'var(--ink)', 1.3, 'none', 'opacity="0.35"');
  } };

  /* ============================ 2. 포근한 홈카페 ============================ */

  A.cafetable = { n: '카페 테이블', w: 120, h: 92, f: function () {
    return E(0, -2, 46, 12, 'var(--a)')
      + E(0, -56, 50, 18, 'var(--wood)')
      + E(0, -60, 50, 18, 'var(--b)')
      + P('M-8 -2 h16 l-4 -50 h-8 z', 'var(--wood2)')
      + R(-22, -76, 18, 12, 3, 'var(--cream)')
      + Q('M-22 -70 q-6 -4 0 -6', 'var(--ink)', 1.4, 'none')
      + R(8, -74, 16, 11, 3, 'var(--c)')
      + E(16, -74, 8, 3, 'var(--c)')
      + C(-30, -64, 4, 'var(--leaf)');
  } };

  A.cafechair = { n: '카페 의자', w: 82, h: 112, f: function () {
    return R(-26, -52, 52, 9, 4, 'var(--a)')
      + P('M-24 -52 q0 -26 24 -26 q24 0 24 26 z', 'var(--a)')
      + P('M-18 -56 q0 -18 18 -18 q18 0 18 18 z', 'var(--b)', 'opacity="0.55"')
      + L(-22, -44, -28, -2, 'var(--wood2)', 5) + L(22, -44, 28, -2, 'var(--wood2)', 5)
      + L(-23, -44, -12, -4, 'var(--wood)', 3, 'opacity="0.65"')
      + L(23, -44, 12, -4, 'var(--wood)', 3, 'opacity="0.65"')
      + Q('M-26 -30 q26 8 52 0', 'var(--wood2)', 2.4, 'none');
  } };

  A.coffee = { n: '커피 머신', w: 104, h: 118, f: function () {
    return iso(76, 10, 8, 'var(--metal)', 'var(--metal)', 'var(--ink)')
      + R(-34, -92, 68, 84, 10, 'var(--a)')
      + R(-30, -88, 60, 26, 7, 'var(--cream)', 'opacity="0.9"')
      + R(-26, -84, 30, 8, 3, 'var(--c)', 'opacity="0.8"')
      + C(20, -82, 4, 'var(--leaf)')
      + R(-20, -56, 40, 22, 6, 'var(--wood2)')
      + R(-12, -52, 24, 6, 2, 'var(--ink)', 'opacity="0.5"')
      + R(-10, -30, 20, 12, 4, 'var(--cream)')
      + Q('M-4 -44 q4 -6 8 0 q4 6 8 0', '#ffffff', 1.6, 'none', 'opacity="0.85"')
      + R(-30, -14, 60, 8, 3, 'var(--b)')
      + C(-24, -34, 3.2, 'var(--c)');
  } };

  A.hutch = { n: '진열 선반', w: 118, h: 140, f: function () {
    return iso(96, 12, 8, 'var(--wood)', 'var(--wood2)', 'var(--wood)')
      + R(-44, -6, 88, 6, 2, 'var(--wood2)')
      + R(-48, -56, 96, 50, 5, 'var(--b)')
      + R(-44, -106, 88, 50, 5, 'var(--b)')
      + R(-52, -110, 104, 8, 3, 'var(--wood2)')
      + R(-52, -62, 104, 8, 3, 'var(--a)')
      + R(-52, -10, 104, 10, 3, 'var(--a)')
      + R(-36, -104, 16, 34, 4, 'var(--c)') + R(-36, -100, 16, 8, 3, 'var(--cream)')
      + R(-14, -100, 18, 30, 4, 'var(--leaf)') + R(-14, -96, 18, 6, 3, 'var(--cream)')
      + R(10, -102, 20, 32, 4, 'var(--a)') + R(10, -98, 20, 6, 3, 'var(--cream)')
      + R(-34, -52, 26, 32, 4, '#fffdf8') + L(-30, -44, -12, -44, 'var(--ink)', 1.4, 'opacity="0.4"')
      + R(0, -54, 34, 34, 4, 'var(--c)', 'opacity="0.8"') + E(17, -52, 17, 5, 'var(--c)');
  } };

  A.cakestand = { n: '케이크 스탠드', w: 78, h: 82, f: function () {
    return E(0, -2, 22, 7, 'var(--metal)')
      + L(0, -4, 0, -30, 'var(--metal)', 4)
      + E(0, -32, 32, 10, 'var(--b)')
      + R(-16, -56, 32, 24, 4, 'var(--a)')
      + E(0, -56, 16, 6, '#fffaf0')
      + E(0, -56, 9, 3.5, 'var(--c)')
      + Q('M-16 -44 h32 M-16 -36 h32', '#fffaf0', 2)
      + C(0, -62, 4, 'var(--c)')
      + Q('M0 -66 q4 -6 0 -10', 'var(--leaf2)', 1.4, 'none');
  } };

  A.teacups = { n: '찻잔 세트', w: 96, h: 64, f: function () {
    return E(0, -6, 42, 12, 'var(--wood)')
      + E(0, -9, 40, 11, 'var(--b)')
      + P('M-26 -30 h30 l-4 18 h-22 z', 'var(--cream)')
      + Q('M-30 -30 q15 6 38 0', 'var(--ink)', 1.8, 'none', 'opacity="0.5"')
      + Q('M4 -25 q8 2 0 8', 'var(--ink)', 1.8, 'none')
      + E(0, -30, 16, 5, 'var(--c)', 'opacity="0.6"')
      + R(14, -26, 18, 13, 3, 'var(--a)')
      + Q('M32 -22 q7 3 0 7', 'var(--ink)', 1.6, 'none')
      + Q('M-14 -52 q-3 -5 2 -9 M-6 -54 q4 -6 0 -10', '#ffffff', 1.6, 'none', 'opacity="0.75"')
      + C(-30, -14, 3, 'var(--leaf)');
  } };

  A.menuboard = { n: '메뉴 보드', w: 96, h: 104, f: function () {
    return R(-42, -102, 84, 96, 6, 'var(--wood2)')
      + R(-36, -96, 72, 84, 4, '#6f7f6b')
      + L(-26, -84, 22, -84, '#fffaf0', 3, 'opacity="0.9"')
      + L(-26, -72, 6, -72, '#fffaf0', 2, 'opacity="0.7"')
      + L(-26, -54, 26, -54, '#fffaf0', 2.4, 'opacity="0.75"')
      + L(-26, -42, 12, -42, '#fffaf0', 2.4, 'opacity="0.75"')
      + L(-26, -28, 20, -28, '#fffaf0', 2.4, 'opacity="0.75"')
      + C(-22, -20, 4, 'var(--c)') + L(0, -20, 24, -20, '#fffaf0', 2, 'opacity="0.6"')
      + Q('M-30 -98 q10 8 0 14', 'var(--a)', 1.6, 'none');
  } };

  A.vase = { n: '꽃병', w: 74, h: 100, f: function () {
    return P('M-16 -2 q-6 -26 6 -34 q-4 -8 12 -8 q16 0 12 8 q12 8 6 34 z', 'var(--glass)')
      + P('M-12 -4 q-4 -22 6 -28 q-2 -6 8 -6 q10 0 8 6 q10 6 6 28 z', 'var(--b)', 'opacity="0.5"')
      + L(-4, -34, -8, -66, 'var(--leaf2)', 2.4)
      + L(2, -34, 8, -70, 'var(--leaf2)', 2.4)
      + L(0, -34, 0, -74, 'var(--leaf2)', 2.4)
      + C(-10, -70, 8, 'var(--a)') + C(0, -78, 8, 'var(--c)') + C(10, -72, 8, 'var(--b)')
      + C(-10, -70, 3, 'var(--c)') + C(0, -78, 3, 'var(--a)') + C(10, -72, 3, 'var(--c)')
      + Q('M-22 -44 q22 8 44 0', 'var(--a)', 2, 'none', 'opacity="0.7"');
  } };

  A.sconce = { n: '벽등', w: 70, h: 58, f: function () {
    return R(-7, -32, 14, 28, 5, 'var(--wood2)')
      + L(0, -30, 0, -42, 'var(--metal)', 4)
      + P('M-17 -48 h34 l-11 13 h-12 z', 'var(--a)')
      + P('M-17 -48 h34 l-3 4 h-28 z', 'var(--b)', 'opacity="0.8"')
      + C(0, -44, 4, '#fff6d8')
      + E(0, -34, 20, 5, '#fff1c9', 'opacity="0.75"')
      + Q('M-14 -30 q14 6 28 0', '#ffe9a8', 1.6, 'none', 'opacity="0.5"');
  } };

  A.breadboard = { n: '빵 도마', w: 92, h: 62, f: function () {
    return iso(64, 8, 6, 'var(--wood)', 'var(--wood2)', 'var(--wood)')
      + P('M-30 -22 q6 -16 22 -16 q18 0 22 16 q-22 8 -44 0', 'var(--b)')
      + P('M-30 -22 q6 -16 22 -16 q18 0 22 16', 'var(--a)', 'opacity="0.65"')
      + Q('M-18 -30 q8 6 0 10 M-2 -32 q8 6 0 10 M14 -30 q8 6 0 10', '#fffaf0', 2, 'none', 'opacity="0.8"')
      + R(24, -34, 12, 22, 3, 'var(--cream)')
      + C(30, -30, 3, 'var(--c)', 'opacity="0.7"')
      + Q('M-26 -8 q26 8 52 0', 'var(--wood)', 2, 'none', 'opacity="0.35"');
  } };

  A.bench = { n: '쿠션 벤치', w: 130, h: 84, f: function () {
    return R(-58, -34, 116, 30, 6, 'var(--wood)')
      + R(-62, -42, 124, 12, 5, 'var(--wood2)')
      + R(-58, -66, 34, 26, 8, 'var(--a)')
      + R(-18, -70, 36, 30, 9, 'var(--c)')
      + R(22, -64, 34, 24, 8, 'var(--b)')
      + L(-40, -66, -40, -44, 'var(--a)', 1.6, 'opacity="0.6"')
      + L(0, -70, 0, -46, 'var(--c)', 1.6, 'opacity="0.6"')
      + R(-52, -4, 10, 6, 2, 'var(--wood2)') + R(42, -4, 10, 6, 2, 'var(--wood2)');
  } };

  /* ============================ 3. 고양이 작업실 ============================ */

  A.cattower = { n: '캣타워', w: 104, h: 156, f: function () {
    return R(-34, -8, 68, 10, 4, 'var(--b)')
      + R(-26, -84, 12, 78, 4, 'var(--wood)')
      + R(-38, -94, 76, 14, 5, 'var(--a)')
      + R(-30, -18, 60, 14, 5, 'var(--a)', 'opacity="0.9"')
      + R(-40, -140, 80, 46, 8, 'var(--b)')
      + R(-36, -136, 72, 38, 7, 'var(--cream)', 'opacity="0.55"')
      + C(-6, -110, 16, 'var(--b)')
      + C(-14, -114, 6, 'var(--a)') + C(2, -114, 6, 'var(--a)')
      + C(-11, -112, 2.2, 'var(--ink)') + C(-1, -112, 2.2, 'var(--ink)')
      + Q('M-7 -106 q3 3 6 0', 'var(--ink)', 1.4)
      + Q('M22 -96 q14 8 0 16', 'var(--b)', 8, 'none')
      + P('M-40 -140 q40 -10 80 0 l-4 -8 q-36 -8 -72 0 z', 'var(--c)');
  } };

  A.catbed = { n: '고양이 침대', w: 96, h: 62, f: function () {
    return E(0, -8, 42, 16, 'var(--c)')
      + E(0, -14, 40, 16, 'var(--a)')
      + E(0, -16, 30, 11, 'var(--b)')
      + E(-2, -16, 22, 8, 'var(--a)', 'opacity="0.9"')
      + C(-12, -22, 11, 'var(--b)') + C(10, -22, 11, 'var(--b)')
      + C(-12, -30, 3, 'var(--a)') + C(10, -30, 3, 'var(--a)')
      + Q('M-8 -18 q6 4 12 0', 'var(--ink)', 1.4, 'none')
      + Q('M-34 -30 q10 6 0 12 M34 -30 q-10 6 0 12', 'var(--c)', 2, 'none');
  } };

  A.bookshelf = { n: '책장', w: 108, h: 150, f: function () {
    var s = '';
    var cols = ['var(--a)', 'var(--b)', 'var(--c)', 'var(--leaf)', 'var(--wood2)', '#efe0cd'];
    for (var i = 0; i < 12; i++) {
      var w = 7 + (i * 5) % 6, h = 20 + (i * 7) % 12;
      var x = -40 + (i % 6) * 13, y = (i < 6) ? -112 : -60;
      s += R(x, y + (26 - h), w, h, 1.5, cols[(i * 3) % 6]);
    }
    return R(-46, -6, 92, 8, 3, 'var(--wood2)')
      + R(-50, -118, 100, 8, 3, 'var(--wood2)')
      + R(-50, -70, 100, 8, 3, 'var(--wood2)')
      + R(-50, -116, 8, 112, 3, 'var(--wood)') + R(42, -116, 8, 112, 3, 'var(--wood)')
      + s
      + R(-16, -66, 30, 14, 3, 'var(--wood)');
  } };

  A.workdesk = { n: '작업 책상', w: 136, h: 100, f: function () {
    return iso(108, 14, 9, 'var(--wood)', 'var(--wood2)', 'var(--wood)')
      + R(-48, -9, 9, 9, 2, 'var(--wood2)') + R(40, -9, 9, 9, 2, 'var(--wood2)')
      + P('M-22 -42 h44 l-4 26 q-18 6 -36 0 z', 'var(--metal)')
      + R(-24, -44, 48, 6, 3, 'var(--ink)', 'opacity="0.7"')
      + R(-18, -40, 36, 20, 2, 'var(--glass)')
      + R(-14, -38, 28, 6, 1, 'var(--b)', 'opacity="0.8"')
      + R(-34, -30, 14, 10, 3, 'var(--cream)')
      + C(24, -34, 6, 'var(--c)')
      + R(30, -26, 14, 6, 2, 'var(--a)');
  } };

  A.monitor = { n: '모니터', w: 92, h: 100, f: function () {
    return E(0, -2, 24, 7, 'var(--metal)')
      + R(-4, -26, 8, 22, 3, 'var(--metal)')
      + R(-34, -76, 68, 52, 6, 'var(--ink)', 'opacity="0.85"')
      + R(-30, -72, 60, 44, 4, 'var(--glass)')
      + R(-24, -66, 34, 5, 2, 'var(--b)')
      + R(-24, -56, 26, 4, 2, 'var(--a)', 'opacity="0.8"')
      + R(-24, -48, 30, 4, 2, 'var(--c)', 'opacity="0.7"')
      + C(18, -44, 5, 'var(--leaf)')
      + Q('M-30 -72 l60 44', '#ffffff', 1.4, 'none', 'opacity="0.25"');
  } };

  A.desklamp = { n: '스탠드 조명', w: 86, h: 100, f: function () {
    return E(0, -2, 22, 7, 'var(--metal)')
      + L(0, -4, -6, -46, 'var(--metal)', 5)
      + L(-6, -46, 26, -62, 'var(--metal)', 5)
      + P('M14 -50 q22 2 26 -18 l-26 -6 q-10 8 0 24 z', 'var(--a)')
      + E(34, -62, 8, 12, '#fff1c9', 'opacity="0.85"')
      + C(0, -6, 4, 'var(--c)');
  } };

  A.picture = { n: '액자', w: 86, h: 74, f: function () {
    return R(-40, -68, 80, 62, 4, 'var(--wood2)')
      + R(-34, -62, 68, 50, 2, 'var(--cream)')
      + C(-8, -46, 12, 'var(--c)', 'opacity="0.8"')
      + P('M-34 -12 q14 -26 30 -6 q12 -18 38 6 z', 'var(--leaf)')
      + C(18, -52, 5, 'var(--b)')
      + Q('M-40 -68 h80', 'var(--wood2)', 2);
  } };

  A.scratcher = { n: '스크래처', w: 66, h: 120, f: function () {
    return E(0, -4, 24, 8, 'var(--wood2)')
      + R(-16, -100, 32, 96, 8, 'var(--b)')
      + Q('M-10 -92 h20 M-10 -80 h20 M-10 -68 h20 M-10 -56 h20 M-10 -44 h20 M-10 -32 h20 M-10 -20 h20', 'var(--wood2)', 1.6, 'none', 'opacity="0.45"')
      + E(0, -100, 18, 6, 'var(--a)')
      + Q('M14 -108 q18 -6 14 -22', 'var(--a)', 3, 'none')
      + C(30, -132, 6, 'var(--c)');
  } };

  A.toyball = { n: '장난감 공', w: 70, h: 44, f: function () {
    return C(-12, -14, 14, 'var(--a)')
      + P('M-26 -14 a14 14 0 0 1 28 0', 'var(--b)')
      + Q('M-24 -20 q12 -8 24 0', 'var(--c)', 2, 'none')
      + E(20, -8, 14, 7, 'var(--b)')
      + C(20, -14, 8, 'var(--b)')
      + C(17, -16, 2, 'var(--ink)') + C(24, -16, 2, 'var(--ink)')
      + Q('M20 -12 l0 6 M14 -22 q6 -6 12 0', 'var(--c)', 2, 'none')
      + Q('M32 -6 q12 2 10 -8', 'var(--c)', 2, 'none');
  } };

  A.catbowl = { n: '밥그릇', w: 84, h: 40, f: function () {
    return E(-20, -8, 20, 9, 'var(--a)')
      + P('M-36 -8 q16 12 32 0 z', 'var(--b)')
      + E(-20, -12, 13, 5, 'var(--wood2)')
      + E(22, -8, 18, 8, 'var(--c)')
      + P('M6 -8 q16 10 32 0 z', 'var(--c)', 'opacity="0.85"')
      + E(22, -12, 10, 4, 'var(--glass)')
      + Q('M-30 -20 q4 -8 10 -4', 'var(--a)', 1.6, 'none');
  } };

  A.paperbasket = { n: '서류 바구니', w: 76, h: 72, f: function () {
    return P('M-26 -2 h52 l-6 -40 h-40 z', 'var(--metal)')
      + P('M-24 -44 q24 -6 48 0 l-2 6 q-22 -6 -44 0 z', 'var(--ink)', 'opacity="0.35"')
      + R(-20, -58, 30, 20, 2, '#fffdf6', 'transform="rotate(-9 -5 -48)"')
      + R(-2, -62, 28, 22, 2, 'var(--cream)', 'transform="rotate(7 12 -50)"')
      + L(-14, -52, 6, -52, 'var(--ink)', 1.2, 'opacity="0.4"')
      + L(0, -46, 20, -46, 'var(--ink)', 1.2, 'opacity="0.4"')
      + Q('M-18 -10 h36 M-16 -20 h32 M-14 -30 h28', 'var(--ink)', 1.4, 'none', 'opacity="0.25"');
  } };

  /* ============================ 4. 별빛 옥탑방 ============================ */

  A.tent = { n: '티피 텐트', w: 138, h: 132, f: function () {
    return P('M0 -126 L-62 -4 h124 z', 'var(--b)')
      + P('M0 -126 L-62 -4 h30 L0 -100 z', 'var(--a)', 'opacity="0.85"')
      + P('M0 -126 L0 -100 L30 -4 h-30 z', 'var(--c)', 'opacity="0.4"')
      + P('M0 -104 L-22 -4 h44 z', 'var(--cream)', 'opacity="0.85"')
      + L(-62, -4, 62, -4, 'var(--wood2)', 4)
      + L(0, -126, 0, -134, 'var(--wood2)', 4)
      + C(-6, -136, 4, 'var(--c)') + C(6, -138, 3, 'var(--a)')
      + Q('M-44 -14 l8 6 M44 -14 l-8 6', 'var(--wood2)', 2);
  } };

  A.stringlights = { n: '스트링 라이트', w: 160, h: 60, f: function () {
    var s = Q('M-78 -44 q40 26 78 8 q38 -18 78 6', 'var(--wood2)', 2, 'none');
    for (var i = 0; i < 7; i++) {
      var t = i / 6, x = -78 + t * 156, y = -44 + Math.sin(t * Math.PI) * 16 - t * 2;
      s += L(x, y, x, y + 7, 'var(--wood2)', 1.4);
      s += C(x, y + 12, 6, i % 2 ? 'var(--a)' : 'var(--c)', 'opacity="0.95"');
      s += C(x, y + 12, 10, i % 2 ? 'var(--a)' : 'var(--c)', 'opacity="0.22"');
      s += shine(x - 2, y + 10, 1.8, 0.8);
    }
    return s;
  } };

  A.beanbag = { n: '빈백', w: 104, h: 74, f: function () {
    return P('M-50 -4 q-6 -50 14 -58 q16 -8 24 -4 q10 -6 26 2 q22 10 16 60 q-40 10 -80 0', 'var(--a)')
      + P('M-40 -20 q-4 -36 12 -42 q10 -4 16 0 q8 -4 18 2 q14 8 10 44 q-28 8 -56 -4', 'var(--b)', 'opacity="0.7"')
      + Q('M-46 -8 q46 12 92 0', 'var(--c)', 2, 'none', 'opacity="0.6"')
      + Q('M-14 -50 q6 10 0 20', '#ffffff', 2, 'none', 'opacity="0.45"');
  } };

  A.record = { n: '레코드판', w: 96, h: 82, f: function () {
    return iso(74, 8, 8, 'var(--wood)', 'var(--wood2)', 'var(--wood)')
      + R(-34, -22, 68, 14, 3, 'var(--wood2)')
      + C(-4, -26, 24, 'var(--ink)', 'opacity="0.85"')
      + C(-4, -26, 17, 'var(--c)', 'opacity="0.35"')
      + C(-4, -26, 12, 'var(--ink)', 'opacity="0.4"')
      + C(-4, -26, 5, 'var(--a)')
      + L(20, -38, 26, -24, 'var(--metal)', 3)
      + C(26, -22, 3, 'var(--metal)')
      + C(30, -14, 4, 'var(--c)')
      + shine(-14, -34, 6, 0.25);
  } };

  A.candles = { n: '캔들 세트', w: 80, h: 74, f: function () {
    return E(0, -4, 34, 9, 'var(--metal)')
      + R(-24, -40, 12, 36, 4, 'var(--cream)')
      + R(-6, -50, 13, 46, 4, 'var(--b)')
      + R(12, -34, 12, 30, 4, 'var(--a)')
      + P('M-18 -40 q0 -10 0 -12 q5 6 0 12', '#ffd98a')
      + P('M0 -50 q0 -12 0 -14 q6 7 0 14', '#ffd98a')
      + P('M18 -34 q0 -12 0 -14 q6 7 0 14', '#ffd98a')
      + C(0, -64, 14, '#ffe9a8', 'opacity="0.3"')
      + C(-18, -54, 9, '#ffe9a8', 'opacity="0.25"')
      + C(18, -50, 8, '#ffe9a8', 'opacity="0.25"');
  } };

  A.telescope = { n: '망원경', w: 100, h: 118, f: function () {
    return L(0, -2, -16, -50, 'var(--wood2)', 4) + L(0, -2, 16, -50, 'var(--wood2)', 4) + L(0, -2, 0, -46, 'var(--wood2)', 4)
      + L(-2, -48, -30, -96, 'var(--metal)', 9)
      + L(-30, -96, -38, -108, 'var(--metal)', 12)
      + C(-38, -108, 8, 'var(--glass)', 'stroke="var(--metal)" stroke-width="3"')
      + C(10, -40, 5, 'var(--c)')
      + Q('M-38 -108 l6 -4', '#ffffff', 2, 'none', 'opacity="0.6"');
  } };

  A.starmap = { n: '별 지도', w: 92, h: 80, f: function () {
    return R(-42, -74, 84, 68, 4, 'var(--wood2)')
      + R(-36, -68, 72, 56, 2, '#4d5a72')
      + C(-20, -54, 3, '#fff6d8') + C(-4, -44, 2, '#fff6d8') + C(14, -58, 2.6, '#fff6d8')
      + C(22, -38, 2, '#fff6d8') + C(-26, -34, 2, '#fff6d8') + C(4, -26, 2.4, '#fff6d8')
      + Q('M-20 -54 L-4 -44 L14 -58 M-4 -44 L4 -26 L22 -38 M-26 -34 L-4 -44', '#fff6d8', 1.2, 'none', 'opacity="0.65"')
      + Q('M-30 -22 q30 10 60 -2', 'var(--a)', 2, 'none', 'opacity="0.8"');
  } };

  A.blanketbox = { n: '담요 박스', w: 120, h: 82, f: function () {
    return iso(94, 12, 44, 'var(--wood)', 'var(--wood2)', 'var(--wood)')
      + R(-47, -48, 94, 10, 3, 'var(--c)')
      + R(-10, -44, 20, 12, 3, 'var(--metal)')
      + P('M-30 -50 q10 -14 24 -10 q14 0 18 8 q-24 8 -42 0 z', 'var(--b)')
      + Q('M-26 -54 q8 6 0 12 M0 -56 q8 6 0 12', 'var(--a)', 2, 'none', 'opacity="0.8"')
      + L(-40, -14, -24, -40, 'var(--a)', 1.4, 'opacity="0.5"');
  } };

  A.teatable = { n: '티 테이블', w: 100, h: 62, f: function () {
    return E(0, -2, 34, 10, 'var(--wood2)')
      + E(0, -40, 40, 13, 'var(--a)')
      + E(0, -44, 40, 13, 'var(--wood)')
      + P('M-8 -2 h16 l-4 -36 h-8 z', 'var(--wood2)')
      + E(-10, -46, 12, 5, 'var(--cream)')
      + P('M-22 -46 q-4 -12 12 -12 q16 0 12 12 z', 'var(--cream)')
      + C(-10, -60, 3, 'var(--c)')
      + R(6, -52, 14, 8, 2, 'var(--b)')
      + C(12, -54, 2, 'var(--a)');
  } };

  A.bigtree = { n: '큰 화분 나무', w: 116, h: 152, f: function () {
    return P('M-26 -2 h52 l-8 40 h-36 z', 'var(--c)')
      + R(-29, -8, 58, 12, 5, 'var(--c)')
      + L(-2, -40, 2, -100, 'var(--wood2)', 6)
      + P('M0 -66 q-32 -6 -34 -32 q32 -6 38 22', 'var(--leaf)')
      + P('M2 -76 q32 -10 32 -38 q-32 -4 -36 28', 'var(--leaf2)')
      + C(-13, -110, 21, 'var(--leaf)')
      + C(13, -117, 19, 'var(--leaf2)')
      + C(0, -134, 18, 'var(--leaf)')
      + C(-6, -126, 4, 'var(--b)', 'opacity="0.5"');
  } };

  A.moonlamp = { n: '달 조명', w: 74, h: 74, f: function () {
    return C(0, -38, 24, 'var(--b)')
      + C(-8, -42, 20, '#fff3cf')
      + C(8, -30, 4, 'var(--c)', 'opacity="0.5"')
      + C(-6, -34, 3, 'var(--c)', 'opacity="0.4"')
      + C(0, -38, 38, '#ffe9a8', 'opacity="0.22"')
      + Q('M24 -50 q6 -8 12 -4', 'var(--wood2)', 2, 'none')
      + C(34, -58, 3, 'var(--a)');
  } };

  /* ============================== 머지 아이템 ============================== */

  A.cotton = { n: '솜뭉치', w: 58, h: 48, f: function () {
    return C(-10, -16, 12, 'var(--b)') + C(8, -14, 11, 'var(--b)') + C(0, -26, 12, 'var(--cream)')
      + C(-14, -22, 6, '#ffffff', 'opacity="0.9"') + C(6, -28, 5, '#ffffff', 'opacity="0.9"')
      + Q('M-16 -6 q16 8 32 0', 'var(--a)', 2, 'none', 'opacity="0.7"');
  } };

  A.cushion = { n: '방석', w: 66, h: 46, f: function () {
    return P('M-30 -8 q-4 -24 8 -28 q22 -6 44 0 q12 4 8 28 q-30 8 -60 0', 'var(--a)')
      + P('M-22 -12 q-2 -16 6 -20 q18 -4 34 0 q8 4 6 20 q-23 6 -46 0', 'var(--b)', 'opacity="0.6"')
      + C(0, -20, 4, 'var(--c)')
      + Q('M-30 -8 q30 8 60 0', 'var(--c)', 2, 'none', 'opacity="0.6"');
  } };

  A.blanket = { n: '담요', w: 72, h: 52, f: function () {
    return R(-30, -34, 60, 32, 4, 'var(--a)')
      + R(-30, -34, 60, 8, 3, 'var(--b)')
      + Q('M-24 -20 h48 M-24 -12 h48', 'var(--c)', 1.6, 'none', 'opacity="0.5"')
      + Q('M-30 -34 q6 30 -2 32 M30 -34 q-6 30 2 32', 'var(--c)', 2, 'none', 'opacity="0.7"')
      + L(-18, -4, -18, 2, 'var(--c)', 2) + L(0, -4, 0, 2, 'var(--c)', 2) + L(18, -4, 18, 2, 'var(--c)', 2);
  } };

  A.log = { n: '나무토막', w: 66, h: 46, f: function () {
    return R(-26, -20, 52, 16, 4, 'var(--wood)')
      + E(-26, -12, 8, 8, 'var(--wood2)')
      + Q('M-26 -20 a8 8 0 0 0 0 16 a8 8 0 0 0 0 -16', 'var(--wood2)', 1.4, 'none')
      + C(-26, -12, 4, 'var(--c)', 'opacity="0.5"')
      + R(-4, -34, 30, 12, 3, 'var(--wood2)', 'transform="rotate(-12 10 -28)"')
      + Q('M-22 -14 h40', 'var(--wood2)', 1.2, 'none', 'opacity="0.5"');
  } };

  A.shelf = { n: '작은 선반', w: 78, h: 70, f: function () {
    return R(-34, -8, 68, 7, 3, 'var(--wood)')
      + R(-36, -40, 72, 7, 3, 'var(--wood)')
      + R(-34, -40, 6, 32, 2, 'var(--wood2)') + R(28, -40, 6, 32, 2, 'var(--wood2)')
      + R(-26, -34, 10, 24, 2, 'var(--a)') + R(-14, -30, 8, 20, 2, 'var(--c)')
      + R(2, -32, 12, 22, 2, 'var(--b)')
      + R(-8, -62, 18, 20, 3, 'var(--leaf)')
      + C(1, -66, 3, 'var(--leaf2)');
  } };

  A.bead = { n: '유리구슬', w: 50, h: 50, f: function () {
    return C(0, -18, 15, 'var(--c)', 'opacity="0.85"')
      + C(-4, -22, 5, '#ffffff', 'opacity="0.7"')
      + C(11, -12, 4, 'var(--a)', 'opacity="0.7"')
      + C(-12, -10, 3, 'var(--b)', 'opacity="0.8"')
      + Q('M0 0 q10 -2 12 -8', 'var(--a)', 2, 'none', 'opacity="0.6"');
  } };

  A.plantpot = { n: '작은 화분', w: 56, h: 66, f: function () {
    return P('M-15 -2 h30 l-4 22 h-22 z', 'var(--c)')
      + R(-17, -6, 34, 7, 3, 'var(--a)')
      + P('M0 -28 q-18 -4 -18 -22 q18 2 20 16', 'var(--leaf)')
      + P('M1 -30 q18 -6 17 -26 q-18 4 -19 20', 'var(--leaf2)')
      + Q('M0 -18 v-18', 'var(--leaf2)', 2);
  } };

  A.lamp = { n: '테이블 램프', w: 64, h: 76, f: function () {
    return E(0, -2, 18, 6, 'var(--wood2)')
      + L(0, -4, 0, -30, 'var(--wood2)', 4)
      + P('M-22 -30 q22 -10 44 0 l-8 -22 q-14 -6 -28 0 z', 'var(--a)')
      + E(0, -34, 22, 6, '#fff1c9', 'opacity="0.75"')
      + C(0, -36, 3.4, '#fff8e0');
  } };

  A.sofa = { n: '소파', w: 140, h: 88, f: function () {
    return R(-64, -40, 128, 38, 10, 'var(--a)')
      + R(-58, -52, 116, 22, 8, 'var(--b)')
      + R(-66, -70, 20, 48, 8, 'var(--a)')
      + R(46, -70, 20, 48, 8, 'var(--a)')
      + R(-40, -48, 34, 26, 8, 'var(--c)', 'opacity="0.55"')
      + R(6, -48, 34, 26, 8, 'var(--c)', 'opacity="0.35"')
      + L(-64, -6, -64, 2, 'var(--wood2)', 4) + L(64, -6, 64, 2, 'var(--wood2)', 4)
      + Q('M-58 -38 q58 10 116 0', 'var(--a)', 2, 'none', 'opacity="0.8"');
  } };

  A.cloudsofa = { n: '클라우드 소파', w: 150, h: 104, f: function () {
    return P('M-70 -8 q-8 -34 16 -40 q10 -18 30 -10 q14 -16 30 -2 q16 -6 26 8 q26 4 18 44 q-60 14 -120 0', 'var(--cream)')
      + P('M-58 -30 q-6 -22 14 -26 q10 -12 24 -6 q12 -10 24 0 q12 -4 18 6 q16 4 10 30 q-46 10 -90 -4', 'var(--b)')
      + E(-30, -44, 22, 14, 'var(--a)', 'opacity="0.65"')
      + E(14, -44, 22, 14, 'var(--a)', 'opacity="0.45"')
      + Q('M-64 -12 q64 14 128 0', 'var(--a)', 2.2, 'none', 'opacity="0.45"')
      + C(-52, -66, 6, 'var(--c)', 'opacity="0.5"');
  } };

  A.bookcase = { n: '원목 책장', w: 124, h: 168, f: function () {
    var s = '';
    var cols = ['var(--a)', 'var(--b)', 'var(--c)', 'var(--leaf)', 'var(--wood2)', '#efe0cd', '#c9b4e0'];
    for (var i = 0; i < 21; i++) {
      var w = 6 + (i * 7) % 7, h = 18 + (i * 5) % 14;
      var x = -48 + (i % 7) * 14, y = -132 + Math.floor(i / 7) * 42;
      s += R(x, y + (28 - h), w, h, 1.5, cols[(i * 5) % 7]);
    }
    return R(-56, -4, 112, 8, 3, 'var(--wood2)')
      + R(-58, -150, 116, 8, 3, 'var(--wood2)')
      + R(-58, -108, 116, 7, 3, 'var(--wood2)')
      + R(-58, -66, 116, 7, 3, 'var(--wood2)')
      + R(-58, -148, 9, 144, 3, 'var(--wood)') + R(49, -148, 9, 144, 3, 'var(--wood)')
      + s
      + R(-20, -62, 30, 16, 3, 'var(--a)')
      + Q('M-20 -62 q0 -16 6 -16 M10 -62 q0 -16 -6 -16', 'var(--c)', 2, 'none', 'opacity="0.7"');
  } };

  A.chandelier = { n: '별빛 샹들리에', w: 110, h: 106, f: function () {
    var s = L(0, -104, 0, -78, 'var(--wood2)', 3);
    s += P('M-36 -78 q36 14 72 0', 'var(--metal)', 'opacity="0.9"');
    for (var i = 0; i < 5; i++) {
      var x = -32 + i * 16, y = -74 + Math.abs(i - 2) * 4;
      s += L(x, y, x, y + 10, 'var(--wood2)', 1.2);
      s += C(x, y + 16, 5, 'var(--a)');
      s += C(x, y + 16, 9, '#ffe9a8', 'opacity="0.28"');
    }
    s += C(0, -44, 7, 'var(--c)') + C(0, -44, 13, 'var(--c)', 'opacity="0.22"');
    s += Q('M-30 -80 q30 -12 60 0', 'var(--metal)', 2, 'none');
    return s;
  } };

  /* ------------------------------- 상자 ---------------------------------- */
  A.box = { n: '상자', w: 62, h: 54, f: function () {
    return iso(46, 8, 34, 'var(--wood)', 'var(--wood2)', 'var(--wood)')
      + R(-23, -30, 46, 7, 2, 'var(--c)')
      + R(-4, -34, 8, 38, 2, 'var(--c)', 'opacity="0.8"')
      + Q('M-14 -10 l6 8 M14 -10 l-6 8', 'var(--c)', 2, 'none')
      + C(0, -14, 3, 'var(--a)');
  } };

  var ROOM_ART = ['bed', 'rug', 'desk', 'chair', 'floorlamp', 'plant', 'curtain', 'clock', 'books', 'bear', 'basket',
    'cafetable', 'cafechair', 'coffee', 'hutch', 'cakestand', 'teacups', 'menuboard', 'vase', 'sconce', 'breadboard', 'bench',
    'cattower', 'catbed', 'bookshelf', 'workdesk', 'monitor', 'desklamp', 'picture', 'scratcher', 'toyball', 'catbowl', 'paperbasket',
    'tent', 'stringlights', 'beanbag', 'record', 'candles', 'telescope', 'starmap', 'blanketbox', 'teatable', 'bigtree', 'moonlamp'];

  var MERGE_ART = ['cotton', 'cushion', 'blanket', 'sofa', 'cloudsofa',
    'log', 'shelf', 'chair', 'desk', 'bookcase',
    'bead', 'plantpot', 'lamp', 'floorlamp', 'chandelier'];

  window.PMR_ART = {
    ids: function () { return Object.keys(A); },
    roomIds: function () { return ROOM_ART.slice(); },
    mergeIds: function () { return MERGE_ART.slice(); },
    has: function (id) { return !!A[id]; },
    meta: function (id) { return A[id] || null; },
    /* 아이템 SVG (원점 = 바닥 접점) */
    svg: function (id, opts) {
      var it = A[id];
      if (!it) return '';
      opts = opts || {};
      return '<g class="art art-' + id + '" data-art="' + id + '">' + (it.f ? it.f() : '') + '</g>';
    },
    name: function (id) { return A[id] ? A[id].n : id; },
    size: function (id) { return A[id] ? { w: A[id].w, h: A[id].h } : { w: 80, h: 80 }; }
  };
})();
