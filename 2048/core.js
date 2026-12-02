/* =====================================================================
   2048 — core.js
   클래식 2048 규칙 엔진 (DOM 의존 없음 · Node / 브라우저 공용)

   · 4×4 격자, 상하좌우 밀기, 같은 숫자 1회 합체 (한 수에 두 번 합체 없음)
   · 매 턴 빈 칸에 2(90%) 또는 4(10%) 새 타일
   · 점수 = 합쳐진 타일의 값 합계
   · 2048 달성 판정 + 계속하기(keepPlaying)
   · 이동 불가 판정(canMove / over)
   · 시드 기반 난수(mulberry32) → 테스트 재현 가능
   · 되돌리기 스냅샷 스택
   ===================================================================== */
var Game2048 = (function (global) {
  'use strict';

  var TUNING = {
    "size": 4,
    "winValue": 2048,
    "spawnFourChance": 0.1,
    "startTiles": 2,
    "undoDepth": 20,
    "moveMs": 110,
    "popMs": 170
  };

  var DIRS = ['up', 'right', 'down', 'left'];

  /* ------------------------------------------------------------------ *
   * 난수 — mulberry32 (시드 고정 시 완전 재현)
   * ------------------------------------------------------------------ */
  function makeRng(seed) {
    var a = (seed >>> 0) || 0x9e3779b9;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ------------------------------------------------------------------ *
   * 보드 유틸
   * ------------------------------------------------------------------ */
  function makeGrid(size) {
    var g = [], r, c, row;
    for (r = 0; r < size; r++) {
      row = [];
      for (c = 0; c < size; c++) row.push(null);
      g.push(row);
    }
    return g;
  }

  function cloneGrid(grid) {
    return grid.map(function (row) {
      return row.map(function (t) { return t ? { id: t.id, value: t.value } : null; });
    });
  }

  function gridValues(grid) {
    return grid.map(function (row) {
      return row.map(function (t) { return t ? t.value : 0; });
    });
  }

  /* 한 줄을 밀었을 때의 셀 순서 (가장자리 → 안쪽) */
  function cellsInLine(dir, idx, size) {
    var out = [], k;
    for (k = 0; k < size; k++) {
      if (dir === 'left') out.push({ r: idx, c: k });
      else if (dir === 'right') out.push({ r: idx, c: size - 1 - k });
      else if (dir === 'up') out.push({ r: k, c: idx });
      else if (dir === 'down') out.push({ r: size - 1 - k, c: idx });
      else throw new Error('unknown dir: ' + dir);
    }
    return out;
  }

  /* 숫자 배열(0 = 빈 칸)을 한쪽으로 밀고 합친다. 0 제거 → 합체 → 0 채움 */
  function slideRow(values) {
    var n = values.length;
    var vals = [], i, out = [], gained = 0, merges = [];
    for (i = 0; i < n; i++) if (values[i]) vals.push(values[i]);
    for (i = 0; i < vals.length; i++) {
      if (i + 1 < vals.length && vals[i] === vals[i + 1]) {
        var m = vals[i] * 2;
        out.push(m);
        merges.push({ index: out.length - 1, value: m, from: [i, i + 1] });
        gained += m;
        i++;
      } else {
        out.push(vals[i]);
      }
    }
    while (out.length < n) out.push(0);
    return { line: out, gained: gained, merges: merges };
  }

  /* ------------------------------------------------------------------ *
   * Game
   * ------------------------------------------------------------------ */
  function Game(opts) {
    opts = opts || {};
    this.size = opts.size || TUNING.size;
    this.winValue = opts.winValue || TUNING.winValue;
    this.seed = (opts.seed === undefined || opts.seed === null)
      ? ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0)
      : (opts.seed >>> 0);
    this.rng = makeRng(this.seed);
    this.undoLimit = opts.undoDepth || TUNING.undoDepth;
    this.nextId = 1;
    this.reset(opts.startTiles);
  }

  Game.prototype.reset = function (startTiles) {
    var n = this.size | 0, i;
    this.grid = makeGrid(n);
    this.score = 0;
    this.moves = 0;
    this.won = false;
    this.over = false;
    this.keepPlaying = false;
    this.lastGain = 0;
    this.undoStack = [];
    this.nextId = 1;
    var start = (startTiles === undefined) ? TUNING.startTiles : startTiles;
    for (i = 0; i < start; i++) this.spawn();
    return this;
  };

  Game.prototype.emptyCells = function () {
    var out = [], n = this.size, r, c;
    for (r = 0; r < n; r++) {
      for (c = 0; c < n; c++) if (!this.grid[r][c]) out.push({ r: r, c: c });
    }
    return out;
  };

  Game.prototype.count = function () {
    var k = 0, n = this.size, r, c;
    for (r = 0; r < n; r++) for (c = 0; c < n; c++) if (this.grid[r][c]) k++;
    return k;
  };

  /* 빈 칸 하나에 2(90%) 또는 4(10%) 타일 생성 */
  Game.prototype.spawn = function () {
    var empties = this.emptyCells();
    if (!empties.length) return null;
    var pick = empties[Math.min(empties.length - 1, Math.floor(this.rng() * empties.length))];
    var value = this.rng() < TUNING.spawnFourChance ? 4 : 2;
    var tile = { id: this.nextId++, value: value };
    this.grid[pick.r][pick.c] = tile;
    return { id: tile.id, r: pick.r, c: pick.c, value: value };
  };

  Game.prototype.maxTile = function () {
    var m = 0, n = this.size, r, c, t;
    for (r = 0; r < n; r++) {
      for (c = 0; c < n; c++) { t = this.grid[r][c]; if (t && t.value > m) m = t.value; }
    }
    return m;
  };

  Game.prototype.hasValue = function (value) {
    var n = this.size, r, c, t;
    for (r = 0; r < n; r++) {
      for (c = 0; c < n; c++) { t = this.grid[r][c]; if (t && t.value === value) return true; }
    }
    return false;
  };

  Game.prototype.canMove = function () {
    var n = this.size, r, c, t;
    for (r = 0; r < n; r++) {
      for (c = 0; c < n; c++) {
        t = this.grid[r][c];
        if (!t) return true;
        if (c + 1 < n && this.grid[r][c + 1] && this.grid[r][c + 1].value === t.value) return true;
        if (r + 1 < n && this.grid[r + 1][c] && this.grid[r + 1][c].value === t.value) return true;
      }
    }
    return false;
  };

  /* 이동 · 합체. moved=false 이면 보드는 그대로, 새 타일도 만들지 않는다. */
  Game.prototype.move = function (dir) {
    var res = {
      dir: dir, moved: false, gained: 0, moves: [], merges: 0,
      spawned: null, over: false, won: false, score: this.score
    };
    if (DIRS.indexOf(dir) < 0 || this.over) return res;

    var size = this.size;
    var grid = this.grid;
    var newGrid = makeGrid(size);
    var moves = [];
    var gained = 0;
    var merges = 0;
    var changed = false;
    var i, k, j, g, p;

    for (i = 0; i < size; i++) {
      var cells = cellsInLine(dir, i, size);
      var tiles = [];
      for (k = 0; k < cells.length; k++) {
        var t = grid[cells[k].r][cells[k].c];
        if (t) tiles.push({ tile: t, r: cells[k].r, c: cells[k].c });
      }

      /* 같은 값이면 한 번만 합체 (합쳐진 결과는 그 수에서 다시 합쳐지지 않음) */
      var groups = [];
      for (j = 0; j < tiles.length; j++) {
        var cur = tiles[j];
        var prev = groups.length ? groups[groups.length - 1] : null;
        if (prev && !prev.merged && prev.value === cur.tile.value) {
          prev.value *= 2;
          prev.parts.push(cur);
          prev.merged = true;
          gained += prev.value;
          merges++;
        } else {
          groups.push({ value: cur.tile.value, parts: [cur], merged: false });
        }
      }

      for (g = 0; g < groups.length; g++) {
        var grp = groups[g];
        var dest = cells[g];
        var keeper = grp.parts[0];
        newGrid[dest.r][dest.c] = { id: keeper.tile.id, value: grp.value };
        for (p = 0; p < grp.parts.length; p++) {
          var part = grp.parts[p];
          if (part.r !== dest.r || part.c !== dest.c || part.tile.value !== grp.value) changed = true;
          moves.push({
            id: part.tile.id,
            value: part.tile.value,
            from: { r: part.r, c: part.c },
            to: { r: dest.r, c: dest.c },
            kind: grp.parts.length > 1 ? (p === 0 ? 'merge' : 'absorbed') : 'move',
            resultValue: grp.value
          });
        }
      }
    }

    if (!changed) return res;   /* 이동할 것이 없으면 새 타일도 만들지 않는다 */

    this.pushUndo();
    this.grid = newGrid;
    this.score += gained;
    this.lastGain = gained;
    this.moves += 1;

    var wonNow = false;
    if (!this.won && !this.keepPlaying && this.maxTile() >= this.winValue) {
      this.won = true;
      wonNow = true;
    }

    var spawned = this.spawn();
    this.over = !this.canMove();

    res.moved = true;
    res.gained = gained;
    res.moves = moves;
    res.merges = merges;
    res.spawned = spawned;
    res.won = wonNow;
    res.over = this.over;
    res.score = this.score;
    return res;
  };

  /* ------------------------------------------------------------------ *
   * 되돌리기
   * ------------------------------------------------------------------ */
  Game.prototype.pushUndo = function () {
    this.undoStack.push({
      grid: cloneGrid(this.grid),
      score: this.score,
      moves: this.moves,
      won: this.won,
      over: this.over,
      keepPlaying: this.keepPlaying,
      nextId: this.nextId
    });
    while (this.undoStack.length > this.undoLimit) this.undoStack.shift();
  };

  Game.prototype.canUndo = function () {
    return this.undoStack.length > 0;
  };

  Game.prototype.undo = function () {
    var s = this.undoStack.pop();
    if (!s) return false;
    this.grid = s.grid;
    this.score = s.score;
    this.moves = s.moves;
    this.won = s.won;
    this.over = s.over;
    this.keepPlaying = s.keepPlaying;
    this.nextId = s.nextId;
    this.lastGain = 0;
    return true;
  };

  /* ------------------------------------------------------------------ *
   * 테스트 · 저장용
   * ------------------------------------------------------------------ */
  Game.prototype.loadValues = function (values) {
    var n = this.size, r, c, row, t;
    this.grid = makeGrid(n);
    this.nextId = 1;
    for (r = 0; r < n; r++) {
      row = values[r] || [];
      for (c = 0; c < n; c++) {
        t = row[c] || 0;
        if (t) this.grid[r][c] = { id: this.nextId++, value: t };
      }
    }
    this.score = 0;
    this.moves = 0;
    this.lastGain = 0;
    this.won = false;
    this.keepPlaying = false;
    this.over = false;
    this.undoStack = [];
    return this;
  };

  Game.prototype.values = function () {
    return gridValues(this.grid);
  };

  Game.prototype.state = function () {
    return {
      grid: this.values(),
      score: this.score,
      bestMax: 0,
      max: this.maxTile(),
      moves: this.moves,
      won: this.won,
      keepPlaying: this.keepPlaying,
      over: this.over,
      canUndo: this.canUndo(),
      tiles: this.count()
    };
  };

  /* ------------------------------------------------------------------ *
   * 자체 점검 — 브라우저/Node 어디서든 같은 결과
   * ------------------------------------------------------------------ */
  function selfTest() {
    var out = [];
    function t(name, fn) {
      try {
        var r = fn();
        if (r === true) out.push({ name: name, ok: true, detail: '' });
        else if (r && typeof r === 'object') out.push({ name: name, ok: !!r.ok, detail: r.detail || '' });
        else out.push({ name: name, ok: false, detail: 'returned ' + r });
      } catch (e) {
        out.push({ name: name, ok: false, detail: String(e && e.message || e) });
      }
    }
    function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
    function fresh(values) {
      return new Game({ seed: 7, startTiles: 0 }).loadValues(values);
    }

    t('밀기 [2,2,2,2] → [4,4,0,0]', function () {
      var r = slideRow([2, 2, 2, 2]);
      return { ok: eq(r.line, [4, 4, 0, 0]) && r.gained === 8, detail: JSON.stringify(r.line) + ' +' + r.gained };
    });
    t('밀기 [2,2,4,0] → [4,4,0,0]', function () {
      var r = slideRow([2, 2, 4, 0]);
      return { ok: eq(r.line, [4, 4, 0, 0]) && r.gained === 4, detail: JSON.stringify(r.line) };
    });
    t('한 수에 두 번 합체 없음 [2,2,4,0] → [4,4,0,0] (8 아님)', function () {
      var r = slideRow([2, 2, 4, 0]);
      return { ok: r.line[0] === 4 && r.line[1] === 4, detail: JSON.stringify(r.line) };
    });
    t('합체 [4,4,8,8] → [8,16,0,0]', function () {
      var r = slideRow([4, 4, 8, 8]);
      return { ok: eq(r.line, [8, 16, 0, 0]) && r.gained === 24, detail: JSON.stringify(r.line) + ' +' + r.gained };
    });
    t('빈 칸 건너 합체 [2,0,2,4] → [4,4,0,0]', function () {
      var r = slideRow([2, 0, 2, 4]);
      return { ok: eq(r.line, [4, 4, 0, 0]), detail: JSON.stringify(r.line) };
    });
    t('홀수 개 합체 [2,2,2,0] → [4,2,0,0]', function () {
      var r = slideRow([2, 2, 2, 0]);
      return { ok: eq(r.line, [4, 2, 0, 0]) && r.gained === 4, detail: JSON.stringify(r.line) };
    });
    t('좌우 대칭 [0,2,2,0] → 좌 [4,0,0,0] / 우 [0,0,0,4]', function () {
      var a = slideRow([0, 2, 2, 0]);
      var b = slideRow([0, 2, 2, 0].slice().reverse());
      var right = b.line.slice().reverse();
      return { ok: a.line[0] === 4 && right[3] === 4, detail: JSON.stringify(a.line) + ' / ' + JSON.stringify(right) };
    });
    t('시작 타일 2개', function () {
      var g = new Game({ seed: 11 });
      return { ok: g.count() === 2, detail: g.count() + '개' };
    });
    t('새 타일은 2 또는 4', function () {
      var g = new Game({ seed: 3, startTiles: 0 });
      var vals = [];
      for (var i = 0; i < 300; i++) { g.grid = makeGrid(4); var s = g.spawn(); vals.push(s.value); }
      return { ok: vals.every(function (v) { return v === 2 || v === 4; }) &&
                   vals.some(function (v) { return v === 4; }), detail: '2:' + vals.filter(function (v) { return v === 2; }).length + ' 4:' + vals.filter(function (v) { return v === 4; }).length };
    });
    t('4 생성 비율 ≈ 10%', function () {
      var g = new Game({ seed: 99, startTiles: 0 });
      var four = 0, N = 4000;
      for (var i = 0; i < N; i++) { g.grid = makeGrid(4); if (g.spawn().value === 4) four++; }
      var ratio = four / N;
      return { ok: ratio > 0.07 && ratio < 0.13, detail: (ratio * 100).toFixed(1) + '%' };
    });
    t('이동 불가면 새 타일 미생성 · 점수 불변', function () {
      var g = fresh([[2, 4, 0, 0], [4, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
      var before = g.count();
      var r = g.move('left');
      return { ok: !r.moved && g.count() === before && g.score === 0,
               detail: 'moved=' + r.moved + ' tiles=' + g.count() };
    });
    t('한 줄 합체가 점수에 반영 [2,2,0,0] +4', function () {
      var g = fresh([[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
      var r = g.move('left');
      return { ok: r.moved && r.gained === 4 && g.score === 4 && g.grid[0][0].value === 4,
               detail: 'gained=' + r.gained + ' score=' + g.score };
    });
    t('세로 이동 · 합체', function () {
      var g = fresh([[2, 0, 0, 0], [2, 0, 0, 0], [4, 0, 0, 0], [0, 0, 0, 0]]);
      var r = g.move('up');
      return { ok: r.moved && g.grid[0][0].value === 4 && g.grid[1][0].value === 4,
               detail: JSON.stringify(g.values()[0]) };
    });
    t('게임오버 판정 — 꽉 차고 합체 불가', function () {
      var g = fresh([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 2]]);
      var r = g.move('left');
      return { ok: !g.canMove() && !r.moved, detail: 'canMove=' + g.canMove() };
    });
    t('게임오버 아님 — 합체 가능', function () {
      var g = fresh([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 4]]);
      return { ok: g.canMove(), detail: 'canMove=' + g.canMove() };
    });
    t('게임오버 아님 — 빈 칸 있음', function () {
      var g = fresh([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 0]]);
      return { ok: g.canMove() };
    });
    t('되돌리기 — 보드·점수 복원', function () {
      var g = fresh([[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
      var snap = JSON.stringify(g.values());
      g.move('left');
      var score = g.score;
      var ok = g.canUndo() && g.undo();
      return { ok: ok && g.score === 0 && JSON.stringify(g.values()) === snap && score === 4,
               detail: 'score ' + score + '→' + g.score };
    });
    t('2048 달성 → won, 계속하기 후에도 유지', function () {
      var g = fresh([[1024, 1024, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
      var r = g.move('left');
      var won = r.won && g.won && g.hasValue(2048);
      g.keepPlaying = true;
      g.move('right');
      return { ok: won && g.won, detail: 'won=' + r.won + ' max=' + g.maxTile() };
    });
    t('시드 고정 → 같은 보드', function () {
      var a = new Game({ seed: 2024 }), b = new Game({ seed: 2024 });
      return { ok: JSON.stringify(a.values()) === JSON.stringify(b.values()),
               detail: JSON.stringify(a.values()) };
    });
    t('여러 수 진행 후에도 점수 = 합체 합계', function () {
      var g = new Game({ seed: 5150 });
      var expected = 0, dirs = ['left', 'up', 'right', 'down'];
      for (var i = 0; i < 240 && !g.over; i++) {
        var r = g.move(dirs[i % 4]);
        expected += r.gained;
      }
      return { ok: g.score === expected, detail: g.score + ' / ' + expected };
    });

    return out;
  }

  var api = {
    TUNING: TUNING,
    DIRS: DIRS,
    Game: Game,
    makeGrid: makeGrid,
    makeRng: makeRng,
    slideRow: slideRow,
    cellsInLine: cellsInLine,
    selfTest: selfTest,
    VERSION: '1.0.0'
  };

  if (global) global.Game2048 = api;
  return api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
