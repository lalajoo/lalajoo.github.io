/* =========================================================================
   네모로직 픽셀 공방 · NONOGRAM STUDIO — 규칙 엔진 (core.js)
   DOM 없음. game.js 가 그리기만 한다.
   ========================================================================= */
(function (root) {
  'use strict';

  var TUNING = {
    hearts: 3,
    maxUndo: 240,
    minCell: 26,
    maxCell: 56,
    dailyAttempts: 160,
    dailyMaxFill: 420
  };

  /* ---------- 잡다한 도구 ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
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

  function dayNumber(dateStr) {
    var p = dateStr.split('-').map(Number);
    return Math.floor(Date.UTC(p[0], p[1] - 1, p[2]) / 86400000);
  }

  function eqClue(a, b) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  function cluesOfLine(line) {
    var out = [], run = 0, i;
    for (i = 0; i < line.length; i++) {
      if (line[i] === 1) run++;
      else if (run) { out.push(run); run = 0; }
    }
    if (run) out.push(run);
    return out.length ? out : [0];
  }

  function cluesOfGrid(values, size) {
    var rows = [], cols = [], r, c, line;
    for (r = 0; r < size; r++) {
      line = [];
      for (c = 0; c < size; c++) line.push(values[r * size + c] ? 1 : 0);
      rows.push(cluesOfLine(line));
    }
    for (c = 0; c < size; c++) {
      line = [];
      for (r = 0; r < size; r++) line.push(values[r * size + c] ? 1 : 0);
      cols.push(cluesOfLine(line));
    }
    return { rows: rows, cols: cols };
  }

  /* ---------- 논리 솔버 (행·열 단서 기반 백트래킹) ---------- */
  function linePlacements(n, clue, known) {
    var runs = [], i;
    for (i = 0; i < clue.length; i++) if (clue[i] > 0) runs.push(clue[i]);
    var out = [];
    if (!runs.length) {
      for (i = 0; i < n; i++) if (known[i] === 1) return out;
      var z = [];
      for (i = 0; i < n; i++) z.push(0);
      out.push(z);
      return out;
    }
    var tail = new Array(runs.length);
    tail[runs.length - 1] = runs[runs.length - 1];
    for (i = runs.length - 2; i >= 0; i--) tail[i] = runs[i] + 1 + tail[i + 1];

    function rec(pos, ci, cells) {
      if (ci === runs.length) {
        for (var k = pos; k < n; k++) if (known[k] === 1) return;
        var done = cells.slice();
        for (var q = pos; q < n; q++) done.push(0);
        out.push(done);
        return;
      }
      var run = runs[ci];
      var maxStart = n - tail[ci];
      for (var start = pos; start <= maxStart; start++) {
        var bad = false, k2;
        for (k2 = pos; k2 < start; k2++) if (known[k2] === 1) { bad = true; break; }
        if (bad) break;
        for (k2 = start; k2 < start + run; k2++) if (known[k2] === 0) { bad = true; break; }
        if (bad) continue;
        if (start + run < n && known[start + run] === 1) continue;
        var next = cells.slice();
        for (k2 = pos; k2 < start; k2++) next.push(0);
        for (k2 = 0; k2 < run; k2++) next.push(1);
        if (start + run < n) next.push(0);
        rec(Math.min(start + run + 1, n), ci + 1, next);
      }
    }
    rec(0, 0, []);
    return out;
  }

  function fixpoint(known, rows, cols) {
    var h = rows.length, w = cols.length, r, c, k, pl, vals, v, changed = true, n, col;
    while (changed) {
      changed = false;
      for (r = 0; r < h; r++) {
        pl = linePlacements(w, rows[r], known[r]);
        if (!pl.length) return null;
        for (c = 0; c < w; c++) {
          vals = {};
          for (n = 0; n < pl.length; n++) vals[pl[n][c]] = 1;
          if (Object.keys(vals).length === 1) {
            v = pl[0][c];
            if (known[r][c] === -1) { known[r][c] = v; changed = true; }
            else if (known[r][c] !== v) return null;
          }
        }
      }
      for (c = 0; c < w; c++) {
        col = [];
        for (r = 0; r < h; r++) col.push(known[r][c]);
        pl = linePlacements(h, cols[c], col);
        if (!pl.length) return null;
        for (r = 0; r < h; r++) {
          vals = {};
          for (n = 0; n < pl.length; n++) vals[pl[n][r]] = 1;
          if (Object.keys(vals).length === 1) {
            v = pl[0][r];
            if (known[r][c] === -1) { known[r][c] = v; changed = true; }
            else if (known[r][c] !== v) return null;
          }
        }
      }
    }
    return known;
  }

  function copyGrid(g) {
    var out = [], i;
    for (i = 0; i < g.length; i++) out.push(g[i].slice());
    return out;
  }

  function countSolutions(rows, cols, limit, maxNodes) {
    var h = rows.length, w = cols.length, total = 0, nodes = 0, cap = maxNodes || 20000;

    function dfs(known) {
      if (total >= limit || nodes > cap) return;
      nodes++;
      var k = fixpoint(copyGrid(known), rows, cols);
      if (k === null) return;
      var best = null, r, c, unknown, i;
      for (r = 0; r < h; r++) {
        unknown = [];
        for (c = 0; c < w; c++) if (k[r][c] === -1) unknown.push(c);
        if (unknown.length && (best === null || unknown.length < best.list.length)) {
          best = { axis: 'r', idx: r, list: unknown };
        }
      }
      for (c = 0; c < w; c++) {
        unknown = [];
        for (r = 0; r < h; r++) if (k[r][c] === -1) unknown.push(r);
        if (unknown.length && (best === null || unknown.length < best.list.length)) {
          best = { axis: 'c', idx: c, list: unknown };
        }
      }
      if (best === null) { total++; return; }
      var pos = best.list[0];
      var vals = [1, 0];
      for (i = 0; i < vals.length; i++) {
        var kk = copyGrid(k);
        if (best.axis === 'r') kk[best.idx][pos] = vals[i];
        else kk[pos][best.idx] = vals[i];
        dfs(kk);
        if (total >= limit || nodes > cap) return;
      }
    }

    var start = [], r2, c2, row;
    for (r2 = 0; r2 < h; r2++) {
      row = [];
      for (c2 = 0; c2 < w; c2++) row.push(-1);
      start.push(row);
    }
    dfs(start);
    return total;
  }

  /* ---------- 퍼즐 ---------- */
  var PUZZLE_CACHE = null;

  function puzzleFromData(d) {
    var size = d.size, i, r, c;
    var solution = new Uint8Array(size * size);
    var colors = new Array(size * size);
    var filled = 0;
    for (r = 0; r < size; r++) {
      for (c = 0; c < size; c++) {
        i = r * size + c;
        solution[i] = d.grid[r].charAt(c) === '1' ? 1 : 0;
        colors[i] = d.color[r].charAt(c) === '.' ? '' : d.color[r].charAt(c);
        if (solution[i]) filled++;
      }
    }
    return {
      id: d.id, name: d.name, theme: d.theme, size: size,
      solution: solution, colors: colors,
      rows: d.rows, cols: d.cols, totalFilled: filled,
      kind: 'stage', date: ''
    };
  }

  function allPuzzles() {
    if (!PUZZLE_CACHE) {
      PUZZLE_CACHE = [];
      for (var i = 0; i < root.NS_PUZZLES.length; i++) {
        PUZZLE_CACHE.push(puzzleFromData(root.NS_PUZZLES[i]));
      }
    }
    return PUZZLE_CACHE;
  }

  function puzzleById(id) {
    var list = allPuzzles();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* ---------- 데일리 생성 (날짜 시드) ---------- */
  function randomSymmetric(rng, size, density) {
    var grid = new Uint8Array(size * size), r, c, v, mid = Math.ceil(size / 2);
    for (r = 0; r < size; r++) {
      for (c = 0; c < mid; c++) {
        v = rng() < density ? 1 : 0;
        grid[r * size + c] = v;
        grid[r * size + (size - 1 - c)] = v;
      }
    }
    return grid;
  }

  function countFilled(grid) {
    var n = 0;
    for (var i = 0; i < grid.length; i++) n += grid[i] ? 1 : 0;
    return n;
  }

  function gridToPuzzle(grid, size, name, dateStr) {
    var cl = cluesOfGrid(grid, size);
    var colors = new Array(size * size);
    var letters = 'abcdefg';
    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        var i = r * size + c;
        colors[i] = grid[i] ? letters[((r + c) % 3 === 0 ? 0 : 1)] : '';
      }
    }
    // 데일리는 한 가지 색으로 또렷하게 (코랄)
    for (var k = 0; k < colors.length; k++) if (colors[k]) colors[k] = 'a';
    return {
      id: 'daily-' + dateStr, name: name, theme: '데일리', size: size,
      solution: Uint8Array.from(grid), colors: colors,
      rows: cl.rows, cols: cl.cols, totalFilled: countFilled(grid),
      kind: 'daily', date: dateStr
    };
  }

  var DAILY_CACHE = {};

  function makeDaily(dateStr) {
    if (DAILY_CACHE[dateStr]) return DAILY_CACHE[dateStr];
    var day = dayNumber(dateStr);
    var size = (day % 2 === 0) ? 8 : 10;
    var rng = mulberry32(hashStr('nonogram-studio:' + dateStr));
    var attempt, grid, cl, density;
    for (attempt = 0; attempt < TUNING.dailyAttempts; attempt++) {
      density = 0.42 + rng() * 0.2;
      grid = randomSymmetric(rng, size, density);
      cl = cluesOfGrid(grid, size);
      if (countSolutions(cl.rows, cl.cols, 2, 6000) === 1 &&
          countFilled(grid) >= size + 4) {
        DAILY_CACHE[dateStr] = gridToPuzzle(grid, size, '오늘의 도트', dateStr);
        return DAILY_CACHE[dateStr];
      }
    }
    // 결정적 보정: 빈 칸을 채워 유일해가 될 때까지
    grid = randomSymmetric(rng, size, 0.62);
    var guard = 0;
    while (guard < 900) {
      guard++;
      cl = cluesOfGrid(grid, size);
      if (countSolutions(cl.rows, cl.cols, 2, 12000) === 1) break;
      var empties = [];
      for (var i = 0; i < grid.length; i++) if (!grid[i]) empties.push(i);
      if (!empties.length) break;
      grid[empties[Math.floor(rng() * empties.length)]] = 1;
    }
    DAILY_CACHE[dateStr] = gridToPuzzle(grid, size, '오늘의 도트', dateStr);
    return DAILY_CACHE[dateStr];
  }

  /* ---------- 게임 상태 ---------- */
  function newGame(p) {
    var g = {
      kind: p.kind || 'stage', id: p.id, name: p.name, date: p.date || '',
      size: p.size, solution: p.solution, colors: p.colors,
      rows: p.rows, cols: p.cols, totalFilled: p.totalFilled,
      cells: new Array(p.size * p.size),
      hearts: TUNING.hearts, mistakes: 0, hints: 0,
      filled: 0, done: false, failed: false,
      lineRows: new Array(p.size), lineCols: new Array(p.size),
      stroke: null, undoStack: [], elapsed: 0, startedAt: Date.now()
    };
    for (var i = 0; i < g.cells.length; i++) g.cells[i] = 0;
    for (var j = 0; j < p.size; j++) { g.lineRows[j] = 0; g.lineCols[j] = 0; }
    return g;
  }

  function runOfLine(g, axis, idx) {
    var n = g.size, out = [], run = 0, i, v, k;
    for (i = 0; i < n; i++) {
      k = axis === 'r' ? idx * n + i : i * n + idx;
      v = g.cells[k] === 1 ? 1 : 0;
      if (v) run++;
      else if (run) { out.push(run); run = 0; }
    }
    if (run) out.push(run);
    return out.length ? out : [0];
  }

  function lineIsComplete(g, axis, idx) {
    var clue = axis === 'r' ? g.rows[idx] : g.cols[idx];
    if (clue.length === 1 && clue[0] === 0) return false;
    return eqClue(runOfLine(g, axis, idx), clue);
  }

  function record(g, idx, prev) {
    if (!g.stroke) { g.undoStack.push([{ i: idx, prev: prev }]); return; }
    g.stroke.entry.push({ i: idx, prev: prev });
  }

  function recount(g) {
    var n = 0;
    for (var i = 0; i < g.cells.length; i++) {
      if (g.cells[i] === 1 && g.solution[i] === 1) n++;
    }
    g.filled = n;
  }

  function refresh(g, autoMark, ev) {
    var n = g.size, r, c, i, changedLine;
    ev = ev || [];
    for (r = 0; r < n; r++) {
      changedLine = lineIsComplete(g, 'r', r);
      if (changedLine && !g.lineRows[r]) ev.push({ type: 'line', axis: 'r', index: r });
      g.lineRows[r] = changedLine ? 1 : 0;
    }
    for (c = 0; c < n; c++) {
      changedLine = lineIsComplete(g, 'c', c);
      if (changedLine && !g.lineCols[c]) ev.push({ type: 'line', axis: 'c', index: c });
      g.lineCols[c] = changedLine ? 1 : 0;
    }
    if (autoMark) {
      for (r = 0; r < n; r++) {
        if (!g.lineRows[r]) continue;
        for (c = 0; c < n; c++) {
          i = r * n + c;
          if (g.cells[i] === 0 && g.solution[i] === 0) {
            g.cells[i] = 2;
            record(g, i, 0);
          }
        }
      }
      for (c = 0; c < n; c++) {
        if (!g.lineCols[c]) continue;
        for (r = 0; r < n; r++) {
          i = r * n + c;
          if (g.cells[i] === 0 && g.solution[i] === 0) {
            g.cells[i] = 2;
            record(g, i, 0);
          }
        }
      }
    }
    recount(g);
    if (!g.done && g.filled >= g.totalFilled) {
      g.done = true;
      ev.push({ type: 'solved' });
    }
    return ev;
  }

  function setValue(g, idx, v, autoMark) {
    var ev = [], prev = g.cells[idx];
    if (prev === v) return ev;
    g.cells[idx] = v;
    record(g, idx, prev);
    ev.push({ type: 'set', idx: idx, v: v });
    return ev;
  }

  function applyValue(g, idx, v, autoMark) {
    var ev = [], sol = g.solution[idx], prev;
    if (g.done || g.failed) return ev;
    if (g.cells[idx] === v) return ev;
    if (v === 1 && sol === 0) {
      prev = g.cells[idx];
      g.cells[idx] = 2;
      record(g, idx, prev);
      g.hearts = Math.max(0, g.hearts - 1);
      g.mistakes++;
      ev.push({ type: 'mistake', idx: idx, hearts: g.hearts, show: 2 });
      if (g.hearts === 0) {
        g.failed = true;
        recount(g);
        ev.push({ type: 'failed' });
        return ev;
      }
      return refresh(g, autoMark, ev);
    }
    if (v === 2 && sol === 1) {
      prev = g.cells[idx];
      g.cells[idx] = 0;
      record(g, idx, prev);
      g.hearts = Math.max(0, g.hearts - 1);
      g.mistakes++;
      ev.push({ type: 'mistake', idx: idx, hearts: g.hearts, show: 0 });
      if (g.hearts === 0) {
        g.failed = true;
        recount(g);
        ev.push({ type: 'failed' });
        return ev;
      }
      return refresh(g, autoMark, ev);
    }
    ev = ev.concat(setValue(g, idx, v, autoMark));
    return refresh(g, autoMark, ev);
  }

  function beginStroke(g, idx, mode, autoMark) {
    if (g.done || g.failed) return [];
    var value = mode === 'mark' ? 2 : 1;
    var target = (g.cells[idx] === value) ? 0 : value;
    g.stroke = { value: target, entry: [], seen: {} };
    g.stroke.seen[idx] = 1;
    if (target === 0) return setValue(g, idx, 0, autoMark).concat(refresh(g, autoMark, []));
    return applyValue(g, idx, target, autoMark);
  }

  function strokeTo(g, idx, autoMark) {
    if (!g.stroke || g.done || g.failed) return [];
    if (g.stroke.seen[idx]) return [];
    g.stroke.seen[idx] = 1;
    if (g.stroke.value === 0) return setValue(g, idx, 0, autoMark).concat(refresh(g, autoMark, []));
    return applyValue(g, idx, g.stroke.value, autoMark);
  }

  function endStroke(g) {
    if (!g.stroke) return;
    if (g.stroke.entry.length) {
      g.undoStack.push(g.stroke.entry);
      while (g.undoStack.length > TUNING.maxUndo) g.undoStack.shift();
    }
    g.stroke = null;
  }

  function undo(g) {
    if (!g.undoStack.length || g.done || g.failed) return [];
    var entry = g.undoStack.pop(), i;
    g.stroke = null;
    for (i = entry.length - 1; i >= 0; i--) {
      g.cells[entry[i].i] = entry[i].prev;
    }
    var ev = [];
    for (i = 0; i < g.size; i++) { g.lineRows[i] = 0; g.lineCols[i] = 0; }
    return refresh(g, false, ev);
  }

  function pickHint(g) {
    var n = g.size, pool = [], i, best = [], r, c, rem;
    for (i = 0; i < g.cells.length; i++) {
      if (g.solution[i] === 1 && g.cells[i] !== 1) pool.push(i);
    }
    if (!pool.length) return -1;
    // 줄에 남은 칸이 적은 곳부터 (거의 다 된 줄을 마무리해 주는 느낌)
    var bestScore = -1, pick = pool[0];
    for (i = 0; i < pool.length; i++) {
      r = Math.floor(pool[i] / n);
      c = pool[i] % n;
      rem = 0;
      for (var k = 0; k < n; k++) {
        if (g.cells[r * n + k] === 0) rem++;
        if (g.cells[k * n + c] === 0) rem++;
      }
      var score = 100 - rem;
      if (score > bestScore) { bestScore = score; pick = pool[i]; }
    }
    return pick;
  }

  function useHint(g, autoMark) {
    var idx = pickHint(g);
    if (idx < 0) return [];
    var ev = [];
    g.undoStack.push([{ i: idx, prev: g.cells[idx] }]);
    while (g.undoStack.length > TUNING.maxUndo) g.undoStack.shift();
    g.cells[idx] = 1;
    g.hints++;
    ev.push({ type: 'hint', idx: idx });
    return refresh(g, autoMark, ev);
  }

  /* ---------- 바깥으로 ---------- */
  root.NS = {
    TUNING: TUNING,
    mulberry32: mulberry32,
    hashStr: hashStr,
    dayNumber: dayNumber,
    cluesOfLine: cluesOfLine,
    cluesOfGrid: cluesOfGrid,
    eqClue: eqClue,
    linePlacements: linePlacements,
    countSolutions: countSolutions,
    puzzleFromData: puzzleFromData,
    allPuzzles: allPuzzles,
    puzzleById: puzzleById,
    makeDaily: makeDaily,
    newGame: newGame,
    beginStroke: beginStroke,
    strokeTo: strokeTo,
    endStroke: endStroke,
    undo: undo,
    useHint: useHint,
    refresh: refresh,
    lineIsComplete: lineIsComplete
  };
})(typeof window !== 'undefined' ? window : globalThis);
