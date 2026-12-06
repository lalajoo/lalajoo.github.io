/* 🔢 스도쿠 가든 — core.js
 * 엔진: 파서 · 유일해 검사(백트래킹, 해 2개 상한) · 해법 · 시드 난수 ·
 *       퍼즐 생성(유일해 유지 제거) · 날짜 시드 데일리 퍼즐
 * 외부 의존성 없음.
 */
(function (global) {
  'use strict';

  var BOX = [];
  for (var r = 0; r < 9; r++) {
    for (var c = 0; c < 9; c++) BOX.push((((r / 3) | 0) * 3) + ((c / 3) | 0));
  }
  var FULL = 0x1ff;

  function parse(str) {
    var out = new Array(81);
    for (var i = 0; i < 81; i++) {
      var ch = str.charAt(i);
      out[i] = (ch >= '1' && ch <= '9') ? (ch.charCodeAt(0) - 48) : 0;
    }
    return out;
  }

  function format(g) {
    var s = '';
    for (var i = 0; i < 81; i++) s += g[i] ? String(g[i]) : '.';
    return s;
  }

  function buildMasks(g) {
    var rows = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    var cols = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    var boxes = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (var i = 0; i < 81; i++) {
      var v = g[i];
      if (v) {
        var bit = 1 << (v - 1);
        rows[(i / 9) | 0] |= bit;
        cols[i % 9] |= bit;
        boxes[BOX[i]] |= bit;
      }
    }
    return { rows: rows, cols: cols, boxes: boxes };
  }

  /* 해의 개수를 limit 까지 센다. limit=2 → 유일해면 1. */
  function countSolutions(puzzle, limit) {
    limit = limit || 2;
    var g = (typeof puzzle === 'string') ? parse(puzzle) : puzzle.slice();
    var m = buildMasks(g);
    var rows = m.rows, cols = m.cols, boxes = m.boxes;
    var empties = [];
    for (var i = 0; i < 81; i++) if (!g[i]) empties.push(i);
    var count = 0;

    function rec() {
      if (count >= limit) return;
      if (!empties.length) { count++; return; }
      var best = -1, bestMask = 0, bestN = 10;
      for (var k = 0; k < empties.length; k++) {
        var cell = empties[k];
        var mask = FULL & ~(rows[(cell / 9) | 0] | cols[cell % 9] | boxes[BOX[cell]]);
        var n = 0, mm = mask;
        while (mm) { mm &= mm - 1; n++; }
        if (n < bestN) {
          bestN = n; best = k; bestMask = mask;
          if (n <= 1) break;
        }
      }
      if (bestN === 0) return;
      var idx = empties.splice(best, 1)[0];
      var rr = (idx / 9) | 0, cc = idx % 9, bb = BOX[idx];
      var mask2 = bestMask;
      while (mask2) {
        var bit = mask2 & -mask2;
        mask2 ^= bit;
        var v = 0, tmp = bit;
        while (tmp) { tmp >>>= 1; v++; }
        g[idx] = v;
        rows[rr] |= bit; cols[cc] |= bit; boxes[bb] |= bit;
        rec();
        rows[rr] ^= bit; cols[cc] ^= bit; boxes[bb] ^= bit;
        g[idx] = 0;
        if (count >= limit) break;
      }
      empties.splice(best, 0, idx);
    }

    rec();
    return count;
  }

  function solve(puzzle) {
    var g = (typeof puzzle === 'string') ? parse(puzzle) : puzzle.slice();
    var m = buildMasks(g);
    var rows = m.rows, cols = m.cols, boxes = m.boxes;
    var empties = [];
    for (var i = 0; i < 81; i++) if (!g[i]) empties.push(i);

    function rec() {
      if (!empties.length) return true;
      var best = -1, bestMask = 0, bestN = 10;
      for (var k = 0; k < empties.length; k++) {
        var cell = empties[k];
        var mask = FULL & ~(rows[(cell / 9) | 0] | cols[cell % 9] | boxes[BOX[cell]]);
        var n = 0, mm = mask;
        while (mm) { mm &= mm - 1; n++; }
        if (n < bestN) {
          bestN = n; best = k; bestMask = mask;
          if (n <= 1) break;
        }
      }
      if (bestN === 0) return false;
      var idx = empties.splice(best, 1)[0];
      var rr = (idx / 9) | 0, cc = idx % 9, bb = BOX[idx];
      var mask2 = bestMask;
      while (mask2) {
        var bit = mask2 & -mask2;
        mask2 ^= bit;
        var v = 0, tmp = bit;
        while (tmp) { tmp >>>= 1; v++; }
        g[idx] = v;
        rows[rr] |= bit; cols[cc] |= bit; boxes[bb] |= bit;
        if (rec()) return true;
        rows[rr] ^= bit; cols[cc] ^= bit; boxes[bb] ^= bit;
        g[idx] = 0;
      }
      empties.splice(best, 0, idx);
      return false;
    }

    return rec() ? format(g) : null;
  }

  /* ---------- 시드 난수 (mulberry32) ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashStr(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function shuffle(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = (rng() * (i + 1)) | 0;
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /* 무작위 완성 격자 */
  function fullGrid(rng) {
    var g = new Array(81).fill(0);
    var rows = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    var cols = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    var boxes = [0, 0, 0, 0, 0, 0, 0, 0, 0];

    function rec(pos) {
      if (pos === 81) return true;
      var r = (pos / 9) | 0, c = pos % 9, b = BOX[pos];
      var used = rows[r] | cols[c] | boxes[b];
      var cand = [];
      for (var v = 1; v <= 9; v++) if (!(used & (1 << (v - 1)))) cand.push(v);
      shuffle(cand, rng);
      for (var i = 0; i < cand.length; i++) {
        var val = cand[i], bit = 1 << (val - 1);
        g[pos] = val;
        rows[r] |= bit; cols[c] |= bit; boxes[b] |= bit;
        if (rec(pos + 1)) return true;
        rows[r] ^= bit; cols[c] ^= bit; boxes[b] ^= bit;
        g[pos] = 0;
      }
      return false;
    }

    rec(0);
    return g;
  }

  /* 유일해를 유지하며 칸을 지워 minimal 퍼즐을 만든 뒤,
     목표 빈 칸 수(target)에 맞춰 일부를 되돌린다. */
  function makePuzzle(rng, target) {
    for (var attempt = 0; attempt < 60; attempt++) {
      var sol = fullGrid(rng);
      var puzzle = sol.slice();
      var order = [];
      for (var i = 0; i < 81; i++) order.push(i);
      shuffle(order, rng);
      var removed = [];
      for (var k = 0; k < order.length; k++) {
        var cell = order[k];
        var prev = puzzle[cell];
        puzzle[cell] = 0;
        if (countSolutions(puzzle, 2) === 1) {
          removed.push(cell);
        } else {
          puzzle[cell] = prev;
        }
      }
      var blanks = removed.length;
      if (blanks < target) continue; // 더 어렵게 만들 수 없음 → 다른 격자
      shuffle(removed, rng);
      for (var j = 0; j < blanks - target; j++) puzzle[removed[j]] = sol[removed[j]];
      if (format(puzzle) === format(sol)) continue;
      if (countSolutions(puzzle, 2) === 1) {
        return { puzzle: format(puzzle), solution: format(sol), blanks: target };
      }
    }
    return null;
  }

  /* ---------- 날짜 ---------- */
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function dateKey(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function keyToDate(key) {
    var p = key.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }

  var DAILY_LEVELS = [
    { blanks: 38, name: '산들바람', emoji: '🍃' },
    { blanks: 40, name: '햇살', emoji: '☀️' },
    { blanks: 42, name: '꽃잎', emoji: '🌸' },
    { blanks: 44, name: '이슬', emoji: '💧' },
    { blanks: 46, name: '달빛', emoji: '🌙' },
    { blanks: 48, name: '안개', emoji: '🌫️' },
    { blanks: 50, name: '별빛', emoji: '✨' }
  ];

  /* 날짜 시드 데일리 퍼즐 — 같은 날짜면 언제나 같은 퍼즐 */
  function dailyPuzzle(key) {
    var d = keyToDate(key);
    var level = DAILY_LEVELS[d.getDay()];
    var seed = hashStr('sudoku-garden:' + key);
    var rng = mulberry32(seed);
    var made = makePuzzle(rng, level.blanks);
    if (!made) {
      // 목표 난이도 달성 실패 시 한 단계 쉬운 목표로 재시도
      for (var b = level.blanks - 2; b >= 30 && !made; b -= 2) {
        rng = mulberry32(seed ^ b);
        made = makePuzzle(rng, b);
      }
    }
    if (!made) return null;
    return {
      key: key,
      puzzle: made.puzzle,
      solution: made.solution,
      blanks: made.puzzle.split('').filter(function (ch) { return ch === '.'; }).length,
      level: level
    };
  }

  global.SudokuCore = {
    BOX: BOX,
    parse: parse,
    format: format,
    countSolutions: countSolutions,
    solve: solve,
    mulberry32: mulberry32,
    hashStr: hashStr,
    makePuzzle: makePuzzle,
    dateKey: dateKey,
    keyToDate: keyToDate,
    DAILY_LEVELS: DAILY_LEVELS,
    dailyPuzzle: dailyPuzzle
  };
})(typeof window !== 'undefined' ? window : globalThis);
