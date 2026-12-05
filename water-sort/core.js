/* 물감 붓기 퍼즐 — 규칙 엔진 · 솔버 · 무한 생성기 (DOM 없음) */
(function (root) {
  'use strict';

  var CAP = 4;

  /* 파스텔·비비드 물감 팔레트 (산뜻한 유리공방 톤) */
  var COLORS = [
    { key: 'coral',    top: '#FF8F82', main: '#FF6B5E', deep: '#E5503F', name: '코랄' },
    { key: 'sky',      top: '#7CCBF0', main: '#45B0E6', deep: '#2A8DC4', name: '스카이' },
    { key: 'lemon',    top: '#FFE07A', main: '#FFCB2E', deep: '#E5A80F', name: '레몬' },
    { key: 'emerald',  top: '#69D9AC', main: '#2FC08B', deep: '#179A6A', name: '에메랄드' },
    { key: 'lavender', top: '#B9A9F2', main: '#9B86E8', deep: '#7A62CE', name: '라벤더' },
    { key: 'peach',    top: '#FFBE8E', main: '#FF9A62', deep: '#E5763B', name: '피치' },
    { key: 'mint',     top: '#A6F2DE', main: '#6EE7C8', deep: '#37C2A0', name: '민트' },
    { key: 'rose',     top: '#F995BD', main: '#F265A0', deep: '#D0407C', name: '로즈' },
    { key: 'indigo',   top: '#8695F0', main: '#5A6BD8', deep: '#3B4AB4', name: '인디고' }
  ];

  /* ------------------------------------------------------------ 기본 규칙 */
  function cloneTubes(tubes) {
    return tubes.map(function (t) { return t.slice(); });
  }

  /* 맨 위 같은 색이 몇 칸 연속인지 */
  function topRun(tube) {
    if (!tube || !tube.length) return { n: 0, c: -1 };
    var c = tube[tube.length - 1], n = 0;
    for (var k = tube.length - 1; k >= 0; k--) {
      if (tube[k] === c) n++; else break;
    }
    return { n: n, c: c };
  }

  function isComplete(tube) {
    if (!tube || tube.length !== CAP) return false;
    for (var k = 1; k < CAP; k++) if (tube[k] !== tube[0]) return false;
    return true;
  }

  function isSolved(tubes) {
    for (var k = 0; k < tubes.length; k++) {
      var t = tubes[k];
      if (t.length && !isComplete(t)) return false;
    }
    return true;
  }

  function countComplete(tubes) {
    var n = 0;
    for (var k = 0; k < tubes.length; k++) if (isComplete(tubes[k])) n++;
    return n;
  }

  /* i → j 로 부을 수 있는지 / 몇 칸 · 무슨 색 */
  function pourInfo(tubes, i, j) {
    if (i === j) return null;
    var t = tubes[i], u = tubes[j];
    if (!t || !t.length || !u || u.length >= CAP) return null;
    if (isComplete(t)) return null;
    var r = topRun(t);
    if (u.length && u[u.length - 1] !== r.c) return null;
    var amount = Math.min(r.n, CAP - u.length);
    if (amount <= 0) return null;
    return { amount: amount, color: r.c };
  }

  function applyMove(tubes, i, j) {
    var info = pourInfo(tubes, i, j);
    if (!info) return null;
    var out = cloneTubes(tubes);
    var t = out[i];
    t.splice(t.length - info.amount, info.amount);
    for (var k = 0; k < info.amount; k++) out[j].push(info.color);
    return out;
  }

  /* ------------------------------------------------------------ 솔버 (DFS) */
  function canonKey(tubes) {
    var parts = [];
    for (var k = 0; k < tubes.length; k++) parts.push(tubes[k].join('.'));
    parts.sort();
    return parts.join('|');
  }

  function legalMoves(tubes) {
    var out = [], n = tubes.length, firstEmpty = -1;
    for (var k = 0; k < n; k++) if (!tubes[k].length) { firstEmpty = k; break; }
    for (var i = 0; i < n; i++) {
      var t = tubes[i];
      if (!t.length || isComplete(t)) continue;
      var r = topRun(t);
      var single = true;
      for (var q = 1; q < t.length; q++) if (t[q] !== t[0]) { single = false; break; }
      for (var j = 0; j < n; j++) {
        if (i === j) continue;
        var u = tubes[j];
        if (u.length >= CAP) continue;
        if (u.length && u[u.length - 1] !== r.c) continue;
        if (!u.length) {
          if (j !== firstEmpty || single) continue;
        }
        out.push([i, j]);
      }
    }
    return out;
  }

  function moveScore(tubes, i, j) {
    var t = tubes[i], u = tubes[j];
    var r = topRun(t);
    var m = Math.min(r.n, CAP - u.length);
    var s = 0;
    if (u.length && u.length + m === CAP) s += 120;
    else if (u.length) s += 40 + m * 4;
    else s += 6;
    var single = true;
    for (var q = 1; q < t.length; q++) if (t[q] !== t[0]) { single = false; break; }
    if (single) s -= 12;
    if (t.length - m === 0) s += 8;
    return s;
  }

  /* 해법 경로 (수 배열) 또는 null. nodeLimit 로 폭주 방지. */
  function solve(tubes, nodeLimit) {
    var limit = nodeLimit || 120000;
    if (isSolved(tubes)) return [];
    var dead = Object.create(null);
    var path = [];
    var nodes = 0;

    function dfs(st) {
      if (++nodes > limit) return false;
      dead[canonKey(st)] = 1;
      var moves = legalMoves(st);
      var cand = [];
      for (var k = 0; k < moves.length; k++) {
        var i = moves[k][0], j = moves[k][1];
        var ns = applyMove(st, i, j);
        if (!ns) continue;
        if (dead[canonKey(ns)]) continue;
        cand.push({ s: moveScore(st, i, j), i: i, j: j, ns: ns });
      }
      cand.sort(function (a, b) { return b.s - a.s; });
      for (var q = 0; q < cand.length; q++) {
        path.push([cand[q].i, cand[q].j]);
        if (isSolved(cand[q].ns) || dfs(cand[q].ns)) return true;
        path.pop();
      }
      return false;
    }

    if (dfs(cloneTubes(tubes))) return path.slice();
    return null;
  }

  function hint(tubes) {
    var sol = solve(tubes, 90000);
    return sol && sol.length ? sol[0] : null;
  }

  /* ------------------------------------------------------------ 무한 퍼즐 */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffledLayout(rng, colors, empty) {
    var blocks = [];
    for (var c = 0; c < colors; c++) for (var k = 0; k < CAP; k++) blocks.push(c);
    for (var i = blocks.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = blocks[i]; blocks[i] = blocks[j]; blocks[j] = tmp;
    }
    var tubes = [];
    for (var t = 0; t < colors; t++) tubes.push(blocks.slice(t * CAP, (t + 1) * CAP));
    for (var e = 0; e < empty; e++) tubes.push([]);
    return tubes;
  }

  function endlessSpec(level) {
    var colors = Math.min(9, 4 + Math.floor((level - 1) / 3));
    return { colors: colors, empty: 2 };
  }

  /* 시드 기반 · 솔버로 풀 수 있음을 확인한 무한 퍼즐 */
  function generateEndless(seed, level) {
    var spec = endlessSpec(level);
    var rng = mulberry32(seed >>> 0);
    var fallback = null;
    for (var t = 0; t < 80; t++) {
      var tubes = shuffledLayout(rng, spec.colors, spec.empty);
      var already = false;
      for (var k = 0; k < tubes.length; k++) if (isComplete(tubes[k])) already = true;
      if (already) continue;
      var sol = solve(tubes, 60000);
      if (!sol) continue;
      fallback = { tubes: tubes, par: sol.length, colors: spec.colors };
      if (sol.length >= 8 + spec.colors * 2 || t > 30) break;
    }
    if (!fallback) {
      /* 이론상 거의 닿지 않는 안전판: 완성 상태에서 살짝 흐트러뜨린 판 */
      var c2 = spec.colors;
      var tubes2 = [];
      for (var a = 0; a < c2; a++) tubes2.push([a, a, a, a]);
      tubes2.push([]); tubes2.push([]);
      var r = mulberry32((seed * 7919 + level * 104729) >>> 0);
      for (var step = 0; step < 24; step++) {
        var opts = [];
        for (var x = 0; x < tubes2.length; x++) {
          var tx = tubes2[x];
          if (!tx.length) continue;
          var rr = topRun(tx);
          for (var m = 1; m <= rr.n; m++) {
            if (m === tx.length && tx.length === CAP) continue;
            for (var y = 0; y < tubes2.length; y++) {
              if (y === x || tubes2[y].length + m > CAP) continue;
              opts.push([y, x, m]);
            }
          }
        }
        if (!opts.length) break;
        var pick = opts[Math.floor(r() * opts.length)];
        var src = tubes2[pick[1]];
        var moved = src.splice(src.length - pick[2], pick[2]);
        tubes2[pick[0]] = tubes2[pick[0]].concat(moved);
      }
      fallback = { tubes: tubes2, par: 0, colors: c2 };
    }
    return fallback;
  }

  root.WaterCore = {
    CAP: CAP,
    COLORS: COLORS,
    cloneTubes: cloneTubes,
    topRun: topRun,
    isComplete: isComplete,
    isSolved: isSolved,
    countComplete: countComplete,
    pourInfo: pourInfo,
    applyMove: applyMove,
    legalMoves: legalMoves,
    canonKey: canonKey,
    solve: solve,
    hint: hint,
    mulberry32: mulberry32,
    shuffledLayout: shuffledLayout,
    endlessSpec: endlessSpec,
    generateEndless: generateEndless
  };
})(typeof window !== 'undefined' ? window : this);
