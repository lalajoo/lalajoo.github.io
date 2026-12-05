/* ============================================================================
   싹둑 50:50  ·  SLICE HALF   —   core.js
   ----------------------------------------------------------------------------
   도형 기하 · 직선 분할 면적 계산 · 스테이지/무한 챌린지 규칙.
   외부 라이브러리 없이 브라우저와 검증 스크립트가 함께 쓰는 순수 모듈입니다.
   (window.SliceCore 로 노출)
   ========================================================================== */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------ 상수 */
  var TUNING = {
    stages: 36,          // 스테이지 수
    hearts: 3,           // 무한 챌린지 목숨
    survive: 6.0,        // 무한 챌린지 생존 오차(%p)
    perfectBand: 2.0,    // 무한 챌린지 PERFECT 밴드(%p)
    baseScore: 100,      // 무한 챌린지 기본 점수
    closeBonus: 100,     // 정확도 보너스 최대치
    comboBonus: 20,      // 콤보 1당 추가 점수
    minDrag: 0.14,       // 유효 컷 최소 드래그 길이(도형 좌표계)
    sep: 0.135,          // 조각이 갈라지는 거리
    minPieceArea: 1e-7
  };

  /* ---------------------------------------------------------------- 기하학 */
  function area(ring) {
    var s = 0, n = ring.length;
    for (var i = 0; i < n; i++) {
      var a = ring[i], b = ring[(i + 1) % n];
      s += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(s) / 2;
  }

  function signedArea(ring) {
    var s = 0, n = ring.length;
    for (var i = 0; i < n; i++) {
      var a = ring[i], b = ring[(i + 1) % n];
      s += a[0] * b[1] - b[0] * a[1];
    }
    return s / 2;
  }

  function centroid(ring) {
    var a = 0, cx = 0, cy = 0, n = ring.length;
    for (var i = 0; i < n; i++) {
      var p = ring[i], q = ring[(i + 1) % n];
      var f = p[0] * q[1] - q[0] * p[1];
      a += f;
      cx += (p[0] + q[0]) * f;
      cy += (p[1] + q[1]) * f;
    }
    if (Math.abs(a) < 1e-12) {
      var sx = 0, sy = 0;
      for (var k = 0; k < n; k++) { sx += ring[k][0]; sy += ring[k][1]; }
      return [sx / n, sy / n];
    }
    return [cx / (3 * a), cy / (3 * a)];
  }

  function pointInPoly(pt, poly) {
    var x = pt[0], y = pt[1], inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1];
      var xj = poly[j][0], yj = poly[j][1];
      if (((yi > y) !== (yj > y)) &&
          (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }

  /* 직선(p, d) 분할 — 양쪽 조각을 링 배열로 돌려줍니다.
     꼭짓점이 직선에 딱 붙는 경우(흔한 코너 컷)는 아주 작게 밀어
     축퇴(면적 0 조각)를 만들지 않습니다. 오차는 1e-9 수준입니다. */
  function splitPolygon(poly, p, d) {
    var n = poly.length;
    if (n < 3) return { pos: [], neg: [] };
    var dx = d[0], dy = d[1], dd = dx * dx + dy * dy;
    if (dd < 1e-14) return { pos: [poly.slice()], neg: [] };
    var sideOf = function (q) { return dx * (q[1] - p[1]) - dy * (q[0] - p[0]); };
    var tOf = function (q) { return (dx * (q[0] - p[0]) + dy * (q[1] - p[1])) / dd; };

    var raw = [], i;
    for (i = 0; i < n; i++) {
      var s = sideOf(poly[i]);
      if (Math.abs(s) <= 1e-9) s = (i % 2 ? -1 : 1) * 1e-9;
      raw.push(s);
    }

    var aug = [];
    for (i = 0; i < n; i++) {
      var a = poly[i], b = poly[(i + 1) % n];
      var sa = raw[i], sb = raw[(i + 1) % n];
      aug.push({ pt: a, s: sa > 0 ? 1 : -1, cut: false });
      if (sa * sb < 0) {
        var t = sa / (sa - sb);
        var ip = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        aug.push({ pt: ip, s: 0, cut: true, t: tOf(ip) });
      }
    }

    var m = aug.length;
    var firstCut = -1;
    for (i = 0; i < m; i++) { if (aug[i].cut) { firstCut = i; break; } }
    if (firstCut < 0) {                       // 직선이 도형을 지나지 않음
      var pos = raw[0] > 0;
      return pos ? { pos: [poly.slice()], neg: [] } : { pos: [], neg: [poly.slice()] };
    }

    var seq = aug.slice(firstCut).concat(aug.slice(0, firstCut));

    /* 컷 점(양 끝) 사이의 한쪽 변 체인을 모읍니다. */
    var chains = [];
    var cur = [seq[0].pt], curSign = 0, startT = seq[0].t;
    for (i = 1; i <= m; i++) {
      var o = seq[i % m];
      cur.push(o.pt);
      if (o.s !== 0) curSign = o.s;
      if (o.s === 0) {
        if (curSign !== 0) {
          chains.push({ pts: cur, sign: curSign, t0: startT, t1: o.t });
        }
        cur = [o.pt]; startT = o.t; curSign = 0;
      }
    }

    /* 컷 선 위에서 도형 내부인 구간 = 조각을 잇는 연결선 */
    var cutPts = [];
    for (i = 0; i < aug.length; i++) if (aug[i].cut) cutPts.push({ t: aug[i].t, pt: aug[i].pt });
    cutPts.sort(function (x, y) { return x.t - y.t; });
    var bridges = [];
    for (i = 0; i + 1 < cutPts.length; i++) {
      var mid = [(cutPts[i].pt[0] + cutPts[i + 1].pt[0]) / 2,
                 (cutPts[i].pt[1] + cutPts[i + 1].pt[1]) / 2];
      if (pointInPoly(mid, poly)) bridges.push({ t0: cutPts[i].t, t1: cutPts[i + 1].t });
    }

    var key = function (t) { return (Math.round(t * 1e9) / 1e9).toFixed(9); };

    function ringsFor(sign) {
      var mine = [];
      for (i = 0; i < chains.length; i++) if (chains[i].sign === sign) mine.push(chains[i]);
      if (!mine.length) return [];
      var chainAt = {}, bridgeAt = {};
      mine.forEach(function (c, idx) {
        chainAt[key(c.t0)] = idx;
        chainAt[key(c.t1)] = idx;
      });
      bridges.forEach(function (b, idx) {
        for (var k = 0; k < 2; k++) {
          var kk = key(k === 0 ? b.t0 : b.t1);
          if (!(kk in chainAt) || chainAt[kk] === undefined) continue;
          bridgeAt[kk] = idx;
        }
      });
      var used = {}, out = [];
      mine.forEach(function (_, idx) {
        if (used[idx]) return;
        var pts = [], ci = idx, guard = 0;
        while (ci !== undefined && !used[ci] && guard++ < mine.length + 2) {
          used[ci] = true;
          var ch = mine[ci];
          for (var q = 0; q < ch.pts.length; q++) pts.push(ch.pts[q]);
          var endKey = key(ch.t1);
          var bi = bridgeAt[endKey];
          if (bi === undefined) break;
          var br = bridges[bi];
          var nextT = key(br.t0) === endKey ? br.t1 : br.t0;
          ci = chainAt[key(nextT)];
        }
        if (pts.length >= 3 && area(pts) > 1e-10) out.push(clean(pts));
      });
      return out;
    }

    return { pos: ringsFor(1), neg: ringsFor(-1) };
  }

  /* 연속 중복점 제거 */
  function clean(pts) {
    var out = [];
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], q = out[out.length - 1];
      if (!q || Math.abs(p[0] - q[0]) > 1e-9 || Math.abs(p[1] - q[1]) > 1e-9) out.push([p[0], p[1]]);
    }
    while (out.length > 1) {
      var a = out[0], b = out[out.length - 1];
      if (Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9) out.pop(); else break;
    }
    return out;
  }

  /* 조각 배열에 직선 컷 적용 → 새 조각 배열 */
  function cutPieces(pieces, p0, p1) {
    var d = [p1[0] - p0[0], p1[1] - p0[1]];
    var out = [];
    pieces.forEach(function (piece) {
      var r = splitPolygon(piece.ring, p0, d);
      var push = function (ring) {
        if (area(ring) > TUNING.minPieceArea) out.push({ ring: ring });
      };
      r.pos.forEach(push);
      r.neg.forEach(push);
    });
    return out;
  }

  /* ---------------------------------------------------------------- 도형 */
  function regular(n, r, rot) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var a = (rot === undefined ? -Math.PI / 2 : rot) + i * 2 * Math.PI / n;
      out.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return out;
  }

  function starPoly(rOut, rIn, points) {
    var out = [];
    for (var i = 0; i < points * 2; i++) {
      var a = -Math.PI / 2 + i * Math.PI / points;
      var r = (i % 2 === 0) ? rOut : rIn;
      out.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return out;
  }

  function heartPoly() {
    var out = [];
    for (var i = 0; i < 96; i++) {
      var t = i / 96 * Math.PI * 2;
      var x = 16 * Math.pow(Math.sin(t), 3);
      var y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      out.push([x / 16, -y / 16]);
    }
    return out;
  }

  function crescentPoly() {
    var R = 0.92, r = 0.72, ox = 0.38;
    var x = (R * R - r * r + ox * ox) / (2 * ox);
    var y = Math.sqrt(Math.max(0, R * R - x * x));
    var aOut = Math.atan2(y, x), aIn = Math.atan2(y, x - ox);
    var out = [], i;
    for (i = 0; i <= 48; i++) {
      var a = aOut + (2 * Math.PI - 2 * aOut) * (i / 48);
      out.push([Math.cos(a) * R, Math.sin(a) * R]);
    }
    for (i = 0; i <= 48; i++) {
      var b = (2 * Math.PI - aIn) - ((2 * Math.PI - aIn) - aIn) * (i / 48);
      out.push([ox + Math.cos(b) * r, Math.sin(b) * r]);
    }
    return out;
  }

  /* 경계 상자를 원점으로 옮기고 최대 변이 1.7 이 되게 정규화 */
  function fit(poly) {
    var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    poly.forEach(function (p) {
      if (p[0] < minx) minx = p[0];
      if (p[0] > maxx) maxx = p[0];
      if (p[1] < miny) miny = p[1];
      if (p[1] > maxy) maxy = p[1];
    });
    var cx = (minx + maxx) / 2, cy = (miny + maxy) / 2;
    var scale = 1.7 / Math.max(maxx - minx, maxy - miny);
    return poly.map(function (p) {
      return [(p[0] - cx) * scale, (p[1] - cy) * scale];
    });
  }

  var SHAPES = {
    square: { label: '정사각형', poly: fit([[-0.85, -0.85], [0.85, -0.85], [0.85, 0.85], [-0.85, 0.85]]) },
    circle: { label: '원', poly: fit(regular(96, 0.85)) },
    triangle: { label: '삼각형', poly: fit([[0, -0.9], [0.82, 0.66], [-0.82, 0.66]]) },
    pentagon: { label: '오각형', poly: fit(regular(5, 0.87)) },
    hexagon: { label: '육각형', poly: fit(regular(6, 0.86, 0)) },
    diamond: { label: '다이아몬드', poly: fit([[0, -0.92], [0.7, 0], [0, 0.92], [-0.7, 0]]) },
    star: { label: '별', poly: fit(starPoly(0.9, 0.38, 5)) },
    heart: { label: '하트', poly: fit(heartPoly()) },
    house: { label: '집', poly: fit([[-0.74, 0.16], [0, -0.86], [0.74, 0.16], [0.74, 0.8], [-0.74, 0.8]]) },
    lshape: { label: 'L자', poly: fit([[-0.8, -0.8], [0.1, -0.8], [0.1, 0.12], [0.8, 0.12], [0.8, 0.8], [-0.8, 0.8]]) },
    crescent: { label: '초승달', poly: fit(crescentPoly()) },
    fish: { label: '물고기', poly: fit([[-0.9, 0], [-0.6, 0.42], [-0.1, 0.5], [0.34, 0.36], [0.56, 0.52], [0.9, 0.28], [0.6, 0], [0.9, -0.28], [0.56, -0.52], [0.34, -0.36], [-0.1, -0.5], [-0.6, -0.42]]) },
    plus: { label: '십자', poly: fit([[-0.3, -0.86], [0.3, -0.86], [0.3, -0.3], [0.86, -0.3], [0.86, 0.3], [0.3, 0.3], [0.3, 0.86], [-0.3, 0.86], [-0.3, 0.3], [-0.86, 0.3], [-0.86, -0.3], [-0.3, -0.3]]) }
  };

  /* 스티커 배치 — 각도/반경 지정 후 도형 밖이면 중심 쪽으로 당깁니다. */
  function placeStickers(poly, spec) {
    var c = centroid(poly), out = [];
    spec.forEach(function (s) {
      var a = s[0] * Math.PI / 180, r = s[1];
      var pt = [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r];
      var k = 1;
      while (k > 0.06 && !pointInPoly(pt, poly)) {
        k -= 0.06;
        pt = [c[0] + Math.cos(a) * r * k, c[1] + Math.sin(a) * r * k];
      }
      out.push([Math.round(pt[0] * 1000) / 1000, Math.round(pt[1] * 1000) / 1000]);
    });
    return out;
  }

  function stickerSpec(n, r, rot, skip) {
    var out = [];
    for (var i = 0; i < n; i++) {
      if (skip && skip.indexOf(i) >= 0) continue;
      out.push([(rot || 0) + i * 360 / n, r]);
    }
    return out;
  }

  /* ------------------------------------------------------------- 스테이지 */
  /* tol : 통과 오차(%p) · tp : ★3 · tg : ★2 */
  var STAGES = [
    /* 1~5 · 입문: 기본 도형, 50:50, 아주 관대 */
    { shape: 'square', target: 50, tol: 6.0, tp: 1.6, tg: 3.2, name: '첫 싹둑', hint: '도형 한가운데를 가로질러 그어 보세요' },
    { shape: 'circle', target: 50, tol: 6.0, tp: 1.6, tg: 3.2, name: '동글 반쪽', hint: '원도 한 번이면 반으로 갈라져요' },
    { shape: 'triangle', target: 50, tol: 6.0, tp: 1.6, tg: 3.2, name: '세모 반쪽', hint: '넓이를 눈으로 가늠해 보세요' },
    { shape: 'house', target: 50, tol: 6.0, tp: 1.8, tg: 3.4, name: '지붕과 몸통', hint: '집을 반으로 나눠 보세요' },
    { shape: 'square', target: 50, tol: 6.0, tp: 1.6, tg: 3.2, name: '정확히 반', hint: '조금만 더 정확하게!' },

    /* 6~12 · 50:50 확장 */
    { shape: 'pentagon', target: 50, tol: 5.0, tp: 1.3, tg: 2.6, name: '오각 반쪽', hint: '다각형도 똑같이 반으로' },
    { shape: 'hexagon', target: 50, tol: 5.0, tp: 1.3, tg: 2.6, name: '육각 반쪽', hint: '꼭짓점을 피해 그어도 좋아요' },
    { shape: 'diamond', target: 50, tol: 5.0, tp: 1.3, tg: 2.6, name: '마름모 반쪽', hint: '대각선이 정답은 아니에요' },
    { shape: 'heart', target: 50, tol: 5.0, tp: 1.4, tg: 2.8, name: '하트 반쪽', hint: '위쪽 홈을 가로질러 보세요' },
    { shape: 'star', target: 50, tol: 5.0, tp: 1.5, tg: 3.0, name: '별 반쪽', hint: '별은 오목해서 조금 어려워요' },
    { shape: 'lshape', target: 50, tol: 5.0, tp: 1.5, tg: 3.0, name: 'L자 반쪽', hint: '꺾인 부분을 지나가도 잘려요' },
    { shape: 'plus', target: 50, tol: 5.0, tp: 1.5, tg: 3.0, name: '십자 반쪽', hint: '십자도 가로로 한 번이면 반' },

    /* 13~18 · 목표 비율 미션 */
    { shape: 'circle', target: 50, tol: 4.5, tp: 1.2, tg: 2.4, name: '초승달 반쪽', hint: '가운데를 노려 보세요' },
    { shape: 'fish', target: 50, tol: 5.0, tp: 1.5, tg: 3.0, name: '물고기 반쪽', hint: '꼬리 쪽에 조각이 몰리지 않게' },
    { shape: 'crescent', target: 50, tol: 5.0, tp: 1.5, tg: 3.0, name: '달빛 반쪽', hint: '오목한 안쪽을 잘 살펴보세요' },
    { shape: 'square', target: 40, tol: 5.0, tp: 1.2, tg: 2.5, name: '40 : 60', hint: '왼쪽이 40%가 되도록 잘라 보세요' },
    { shape: 'circle', target: 35, tol: 5.0, tp: 1.2, tg: 2.5, name: '35 : 65', hint: '조금 작은 쪽을 35%로' },
    { shape: 'triangle', target: 30, tol: 5.0, tp: 1.2, tg: 2.5, name: '30 : 70', hint: '한쪽이 30%만 되게' },

    /* 19~24 · 목표 비율 + 어려운 도형 */
    { shape: 'pentagon', target: 25, tol: 4.5, tp: 1.1, tg: 2.3, name: '25 : 75', hint: '작은 조각은 25%' },
    { shape: 'hexagon', target: 30, tol: 4.5, tp: 1.1, tg: 2.3, name: '30 : 70', hint: '꼭짓점 근처에서 그어 보세요' },
    { shape: 'heart', target: 40, tol: 4.5, tp: 1.2, tg: 2.4, name: '하트 40', hint: '위쪽이 조금 커지게' },
    { shape: 'star', target: 30, tol: 4.5, tp: 1.3, tg: 2.6, name: '별 30', hint: '별 꼭짓점 하나만 남기는 느낌' },
    { shape: 'diamond', target: 40, tol: 4.5, tp: 1.2, tg: 2.4, name: '40 : 60', hint: '작은 쪽이 40%' },
    { shape: 'lshape', target: 30, tol: 4.5, tp: 1.2, tg: 2.4, name: 'L자 30', hint: '세로팔을 겨냥해 보세요' },

    /* 25~28 · 목표 비율 마무리 */
    { shape: 'fish', target: 35, tol: 4.5, tp: 1.2, tg: 2.4, name: '물고기 35', hint: '꼬리는 작게' },
    { shape: 'plus', target: 25, tol: 4.5, tp: 1.2, tg: 2.4, name: '십자 25', hint: '한쪽 팔만 떼어내기' },
    { shape: 'crescent', target: 40, tol: 4.5, tp: 1.3, tg: 2.6, name: '달 40', hint: '뾰족한 끝을 살짝 포함' },
    { shape: 'house', target: 40, tol: 4.5, tp: 1.2, tg: 2.4, name: '집 40', hint: '지붕이 작은 쪽에 오게' },

    /* 29~32 · 별 스티커 기믹 (넓이 + 스티커 배분) */
    { shape: 'square', target: 50, tol: 5.0, tp: 1.5, tg: 2.8, name: '스티커 3 : 3', hint: '별 스티커를 양쪽에 3개씩 담아요', stickerSpec: stickerSpec(6, 0.52, -90), stickerTarget: [3, 3] },
    { shape: 'star', target: 50, tol: 5.0, tp: 1.5, tg: 2.8, name: '별 위의 별', hint: '별 스티커 3개씩 나눠 담기', stickerSpec: stickerSpec(6, 0.5, -90), stickerTarget: [3, 3] },
    { shape: 'heart', target: 50, tol: 5.0, tp: 1.6, tg: 3.0, name: '하트 스티커 2 : 4', hint: '스티커는 2개와 4개로 나눠 주세요', stickerSpec: [[-168, 0.52], [-132, 0.46], [-46, 0.46], [-8, 0.52], [36, 0.46], [116, 0.44]], stickerTarget: [2, 4] },
    { shape: 'hexagon', target: 50, tol: 5.0, tp: 1.5, tg: 2.8, name: '육각 스티커', hint: '넓이 반 + 스티커 3:3', stickerSpec: stickerSpec(6, 0.5, 0), stickerTarget: [3, 3] },

    /* 33~36 · 2회 컷 3등분 미션 */
    { shape: 'square', target: 33.3, tol: 6.0, tp: 2.0, tg: 4.0, cuts: 2, name: '세 조각', hint: '두 번 그어 세 조각으로 나눠요', cutsHint: '한 번 더!' },
    { shape: 'triangle', target: 33.3, tol: 6.0, tp: 2.0, tg: 4.0, cuts: 2, name: '삼등분', hint: '세 조각이 고르게 되도록', cutsHint: '한 번 더!' },
    { shape: 'star', target: 33.3, tol: 6.0, tp: 2.2, tg: 4.2, cuts: 2, name: '별 세 조각', hint: '별을 세 덩어리로', cutsHint: '한 번 더!' },
    { shape: 'circle', target: 33.3, tol: 5.5, tp: 2.0, tg: 3.8, cuts: 2, name: '마지막 삼등분', hint: '두 번 그어 정확히 셋으로', cutsHint: '한 번 더!' }
  ];

  STAGES.forEach(function (s, i) {
    s.id = i + 1;
    s.cuts = s.cuts || 1;
    s.stickers = s.stickerSpec ? placeStickers(SHAPES[s.shape].poly, s.stickerSpec) : null;
  });

  function stage(id) { return STAGES[Math.max(0, Math.min(STAGES.length - 1, id - 1))]; }

  /* ------------------------------------------------------------- 판정 */
  function band(stage, dev) {
    if (dev <= stage.tp) return 'PERFECT';
    if (dev <= stage.tg) return 'GREAT';
    if (dev <= stage.tol) return 'GOOD';
    return 'MISS';
  }

  function starsFor(stage, label, ok) {
    if (!ok) return 0;
    if (label === 'PERFECT') return 3;
    if (label === 'GREAT') return 2;
    return 1;
  }

  /* pieces: [{area, stickers(n)}] · total: 원래 도형 넓이 */
  function evaluate(stage, pieces, total) {
    var shares = pieces.map(function (p) { return p.area / total * 100; });
    shares.sort(function (a, b) { return b - a; });
    var need = stage.cuts + 1;
    if (pieces.length !== need) {
      return {
        ok: false, stars: 0, label: 'MISS', dev: 99,
        shares: shares, reason: '조각이 ' + need + '개가 아니에요'
      };
    }
    var dev = 0, i;
    if (stage.cuts > 1) {
      var t = 100 / need;
      for (i = 0; i < shares.length; i++) dev = Math.max(dev, Math.abs(shares[i] - t));
    } else {
      dev = Math.min(Math.abs(shares[0] - stage.target), Math.abs(shares[1] - stage.target));
    }
    var ok = dev <= stage.tol;
    var label = band(stage, dev);
    var reason = '';

    if (stage.stickerTarget && stage.stickers) {
      var counts = pieces.map(function (p) {
        var c = 0;
        for (var k = 0; k < stage.stickers.length; k++) {
          if (pointInPoly(stage.stickers[k], p.ring)) c++;
        }
        return c;
      }).sort(function (a, b) { return b - a; });
      var want = stage.stickerTarget.slice().sort(function (a, b) { return b - a; });
      var same = counts.length === want.length && counts.every(function (c, k) { return c === want[k]; });
      if (!same) {
        ok = false;
        if (label !== 'MISS') label = 'MISS';
        reason = '스티커를 ' + want.join(' : ') + ' 로 나눠야 해요 (지금 ' + counts.join(' : ') + ')';
      }
    }
    return {
      ok: ok, stars: starsFor(stage, label, ok), label: label,
      dev: Math.round(dev * 10) / 10, shares: shares, reason: reason
    };
  }

  /* --------------------------------------------------------- 무한 챌린지 */
  var CHALLENGE_SHAPES = ['square', 'circle', 'triangle', 'diamond', 'hexagon', 'heart',
    'star', 'lshape', 'plus', 'fish', 'house', 'pentagon'];

  function challengeStart() {
    return { hearts: TUNING.hearts, score: 0, round: 1, combo: 0, bestCombo: 0, over: false };
  }

  function challengeShape(round) {
    return CHALLENGE_SHAPES[(round * 7 + 3) % CHALLENGE_SHAPES.length];
  }

  function challengeResolve(st, pieces, total) {
    if (pieces.length !== 2) {
      return { ok: false, dev: 99, gain: 0, label: 'MISS', shares: [] };
    }
    var a = pieces[0].area / total * 100;
    var b = pieces[1].area / total * 100;
    var dev = Math.min(Math.abs(a - 50), Math.abs(b - 50));
    var shares = [Math.max(a, b), Math.min(a, b)];
    if (dev > TUNING.survive) {
      st.hearts -= 1;
      st.combo = 0;
      st.over = st.hearts <= 0;
      return { ok: false, dev: Math.round(dev * 10) / 10, gain: 0, label: 'MISS', shares: shares };
    }
    var acc = 1 - dev / TUNING.survive;
    var gain = TUNING.baseScore + Math.round(TUNING.closeBonus * acc) +
      st.combo * TUNING.comboBonus;
    st.score += gain;
    if (dev <= TUNING.perfectBand) {
      st.combo += 1;
      if (st.combo > st.bestCombo) st.bestCombo = st.combo;
    } else {
      st.combo = 0;
    }
    var label = dev <= TUNING.perfectBand ? 'PERFECT' : (dev <= 4 ? 'GREAT' : 'GOOD');
    st.round += 1;
    return { ok: true, dev: Math.round(dev * 10) / 10, gain: gain, label: label, shares: shares };
  }

  /* ------------------------------------------------------------ 유틸 */
  function totalStars(save) {
    var seen = {};
    var sum = 0;
    STAGES.forEach(function (s) {
      var v = (save && save.stars && save.stars[s.id]) || 0;
      sum += v;
      seen[s.id] = v;
    });
    return sum;
  }

  function clearedCount(save) {
    var c = 0;
    STAGES.forEach(function (s) {
      if (save && save.stars && save.stars[s.id] >= 1) c++;
    });
    return c;
  }

  function unlocked(stageId, save) {
    if (stageId <= 1) return true;
    return !!(save && save.stars && save.stars[stageId - 1] >= 1);
  }

  /* ------------------------------------------------------- 자체 점검(JS) */
  function selfCheck() {
    var out = [];
    function t(name, ok, detail) { out.push({ name: name, ok: !!ok, detail: detail || '' }); }

    var sq = SHAPES.square.poly;
    var A = area(sq);
    t('정사각형 넓이 양수', A > 0, A.toFixed(4));

    var r = splitPolygon(sq, [0, 0], [0, 1]);
    t('정사각형 세로 반분 = 2조각', r.pos.length === 1 && r.neg.length === 1, r.pos.length + '/' + r.neg.length);
    t('정사각형 세로 반분 = 50:50',
      Math.abs(area(r.pos[0]) - area(r.neg[0])) < 1e-6,
      Math.abs(area(r.pos[0]) - area(r.neg[0])).toExponential(2));

    var cutCount = 0, ratioOk = 0;
    Object.keys(SHAPES).forEach(function (k) {
      var poly = SHAPES[k].poly;
      var tot = area(poly);
      for (var i = 0; i < 12; i++) {
        var ang = (i * 37 + 11) * Math.PI / 180;
        var off = ((i % 5) - 2) * 0.08;
        var p0 = [Math.cos(ang) * off, Math.sin(ang) * off];
        var p1 = [p0[0] + Math.cos(ang + 1.3) * 1.7, p0[1] + Math.sin(ang + 1.3) * 1.7];
        var res = splitPolygon(poly, p0, [p1[0] - p0[0], p1[1] - p0[1]]);
        var sum = 0;
        res.pos.concat(res.neg).forEach(function (ring) { sum += area(ring); });
        cutCount++;
        if (res.pos.length + res.neg.length >= 2 && Math.abs(sum - tot) < 1e-6) ratioOk++;
      }
    });
    t('12도형 × 12컷 면적 보존', ratioOk === cutCount, ratioOk + '/' + cutCount);

    var st = stage(1);
    t('1탄 통과 폭 6%p', st.tol === 6.0, String(st.tol));
    var e50 = evaluate(st, [{ area: 0.5, stickers: 0 }, { area: 0.5, stickers: 0 }], 1);
    t('50.0:50.0 → PERFECT', e50.label === 'PERFECT' && e50.stars === 3, e50.label);
    var e52 = evaluate(st, [{ area: 0.52, stickers: 0 }, { area: 0.48, stickers: 0 }], 1);
    t('52.0:48.0 → GREAT', e52.label === 'GREAT', e52.label);
    var e54 = evaluate(st, [{ area: 0.54, stickers: 0 }, { area: 0.46, stickers: 0 }], 1);
    t('54.0:46.0 → GOOD 통과', e54.ok && e54.label === 'GOOD', e54.label);
    var e57 = evaluate(st, [{ area: 0.57, stickers: 0 }, { area: 0.43, stickers: 0 }], 1);
    t('57.0:43.0 → MISS 실패', !e57.ok && e57.stars === 0, e57.label);

    var st3 = stage(33);
    var e3 = evaluate(st3, [{ area: 1 / 3, stickers: 0 }, { area: 1 / 3, stickers: 0 }, { area: 1 / 3, stickers: 0 }], 1);
    t('3등분 33.3 → PERFECT', e3.ok && e3.stars === 3, e3.label);
    var e2 = evaluate(st3, [{ area: 0.5, stickers: 0 }, { area: 0.5, stickers: 0 }], 1);
    t('3등분 조각 2개 → 실패', !e2.ok && e2.reason.length > 0, e2.reason);

    var ex = challengeStart();
    var c1 = challengeResolve(ex, [{ area: 0.5, ring: [] }, { area: 0.5, ring: [] }], 1);
    t('챌린지 50:50 득점', c1.ok && c1.gain === 200 && ex.score === 200, c1.gain + ' / ' + ex.score);
    t('챌린지 콤보 가산', ex.combo === 1, String(ex.combo));
    var c2 = challengeResolve(ex, [{ area: 0.5, ring: [] }, { area: 0.5, ring: [] }], 1);
    t('챌린지 2연속 콤보 점수', c2.gain === 220, String(c2.gain));
    var c3 = challengeResolve(ex, [{ area: 0.55, ring: [] }, { area: 0.45, ring: [] }], 1);
    t('챌린지 55% 생존', c3.ok, String(c3.dev));
    var c4 = challengeResolve(ex, [{ area: 0.6, ring: [] }, { area: 0.4, ring: [] }], 1);
    t('챌린지 60% 하트 감소', !c4.ok && ex.hearts === 2, String(ex.hearts));
    challengeResolve(ex, [{ area: 0.6, ring: [] }, { area: 0.4, ring: [] }], 1);
    challengeResolve(ex, [{ area: 0.6, ring: [] }, { area: 0.4, ring: [] }], 1);
    t('챌린지 하트 0 → 종료', ex.over === true, String(ex.hearts));

    var stickerStages = STAGES.filter(function (s) { return s.stickers; });
    var insideAll = true, countAll = true;
    stickerStages.forEach(function (s) {
      var poly = SHAPES[s.shape].poly;
      if (s.stickers.length !== 4 && s.stickers.length !== 6) countAll = false;
      s.stickers.forEach(function (pt) { if (!pointInPoly(pt, poly)) insideAll = false; });
    });
    t('스티커 모두 도형 안', insideAll);
    t('스티커 개수 6/6/6/6', countAll, stickerStages.map(function (s) { return s.stickers.length; }).join(','));
    t('스테이지 36개', STAGES.length === 36, String(STAGES.length));
    t('2회 컷 스테이지 4개', STAGES.filter(function (s) { return s.cuts === 2; }).length === 4);

    return out;
  }

  global.SliceCore = {
    TUNING: TUNING,
    SHAPES: SHAPES,
    STAGES: STAGES,
    area: area,
    signedArea: signedArea,
    centroid: centroid,
    pointInPoly: pointInPoly,
    splitPolygon: splitPolygon,
    cutPieces: cutPieces,
    placeStickers: placeStickers,
    stage: stage,
    band: band,
    evaluate: evaluate,
    challengeStart: challengeStart,
    challengeShape: challengeShape,
    challengeResolve: challengeResolve,
    totalStars: totalStars,
    clearedCount: clearedCount,
    unlocked: unlocked,
    selfCheck: selfCheck
  };
})(typeof window !== 'undefined' ? window : this);
