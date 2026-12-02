/*!
 * FLIP CHAIN — 퍼즐 코어 (순수 로직 / DOM 의존성 없음)
 * ------------------------------------------------------------------
 * 규칙
 *  - 타일을 탭하면 "그 타일 + 상하좌우"가 다음 색으로 한 칸씩 순환한다.
 *  - ⚡ 번개 타일: 탭하면 그 행 + 열 전체가 순환한다.
 *  - ✖ 대각선 타일: 탭하면 X자 대각선 전체가 순환한다.
 *  - 🔒 고정 블록: 절대 색이 바뀌지 않고, 클리어 판정에서 제외된다.
 *  - 보드의 (고정 블록을 제외한) 모든 타일이 같은 색이면 클리어.
 *
 * 생성 방식
 *  - 클리어 상태(전부 0색)에서 시작해 무작위 유효 탭을 N회 "거꾸로" 적용해
 *    퍼즐을 만든다. 따라서 어떤 레벨이든 100% 풀 수 있다.
 *  - 모든 탭은 "각 칸에 +1 (mod cycle)"의 합이므로 서로 교환 가능하다.
 *    덕분에 해답은 "타일별 탭 횟수 벡터" 하나로 표현되고,
 *    힌트/남은 이동 수 계산도 정확히 닫힌 형태로 구할 수 있다.
 *  - 생성된 해답은 GF(cycle) 위의 영공간(kernel) 기저로 국소 최소화해
 *    기준 이동 수(par)를 실제 최소값에 가깝게 줄인다.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.FlipChainCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * 상수
   * ------------------------------------------------------------------ */
  var TILE = {
    NORMAL: 'normal',
    LIGHTNING: 'lightning',
    DIAGONAL: 'diagonal',
    LOCKED: 'locked'
  };

  var VERSION = '1.0.0';
  var SEED_PREFIX = 'flipchain:v1:level:';

  /* ------------------------------------------------------------------ *
   * 결정론적 난수 (mulberry32 + FNV-1a)
   * ------------------------------------------------------------------ */
  function fnv1a(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }

  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rngFor(seed) {
    var s = typeof seed === 'string' ? fnv1a(seed) : seed >>> 0;
    return mulberry32(s);
  }

  function randInt(rnd, n) {
    return Math.floor(rnd() * n);
  }

  function shuffle(list, rnd) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = randInt(rnd, i + 1);
      var t = list[i];
      list[i] = list[j];
      list[j] = t;
    }
    return list;
  }

  /* ------------------------------------------------------------------ *
   * 레벨 설계표
   *  Lv 1~5   : 3x3, 2색, 특수 타일 없음 (입문)
   *  Lv 6~20  : 4x4, 2색 + 특수 타일
   *  Lv 21+   : 4x4 / 5x5, 2~3색 + 특수 타일 조합 (무한)
   * ------------------------------------------------------------------ */
  function levelConfig(level) {
    level = Math.max(1, Math.floor(level || 1));
    var cfg;

    if (level <= 5) {
      cfg = {
        rows: 3, cols: 3, cycle: 2,
        taps: [2, 2, 3, 3, 4][level - 1],
        lightning: 0, diagonal: 0, locked: 0,
        minPar: level <= 2 ? 1 : 2,
        maxPar: 8,
        stage: 'intro'
      };
    } else if (level <= 20) {
      cfg = {
        rows: 4, cols: 4, cycle: 2,
        taps: Math.min(8, 4 + Math.floor((level - 6) / 3)),
        lightning: level >= 7 ? 1 : 0,
        diagonal: level >= 10 ? 1 : 0,
        locked: level >= 16 ? 2 : (level >= 8 ? 1 : 0),
        minPar: 3,
        maxPar: 11,
        stage: 'plus'
      };
    } else {
      // 레벨 번호로부터 결정론적으로 '보드 크기'와 '색 수'를 독립적으로 고른다.
      // (같은 레벨은 언제나 같은 퍼즐이 나오고, 5×5·3색 조합도 자연스럽게 섞인다)
      var h = Math.imul(level ^ 0x9e3779b9, 2654435761) >>> 0;
      h ^= h >>> 15;
      var wide = h % 3 !== 0;                                     // 약 2/3는 5×5
      var cycle = ((h >>> 8) % 100) < (level >= 30 ? 38 : 26) ? 3 : 2;
      var base = wide
        ? 6 + Math.floor((level - 21) / 5)
        : 5 + Math.floor((level - 21) / 4);
      var taps = Math.min(wide ? 12 : 10, base);
      if (cycle === 3) taps = Math.max(3, Math.round(taps * 0.7));
      cfg = {
        rows: wide ? 5 : 4, cols: wide ? 5 : 4, cycle: cycle,
        taps: taps,
        lightning: level >= 26 ? 2 : 1,
        diagonal: level >= 28 ? 2 : 1,
        locked: level >= 24 ? 2 : 1,
        minPar: 4,
        maxPar: cycle === 3 ? 14 : 12,
        stage: 'infinite'
      };
    }

    // 고정 블록이 너무 많으면 보드가 허전해지므로 상한을 둔다.
    var cells = cfg.rows * cfg.cols;
    cfg.locked = Math.min(cfg.locked, Math.max(1, Math.floor(cells / 6)));
    var specials = cfg.lightning + cfg.diagonal + cfg.locked;
    var maxSpecials = Math.max(1, Math.floor(cells / 4));
    if (specials > maxSpecials) {
      var over = specials - maxSpecials;
      var cut = Math.min(over, cfg.locked);
      cfg.locked -= cut; over -= cut;
      cut = Math.min(over, cfg.lightning);
      cfg.lightning -= cut; over -= cut;
      cfg.diagonal -= Math.min(over, cfg.diagonal);
    }
    cfg.cells = cells;
    return cfg;
  }

  /* ------------------------------------------------------------------ *
   * 보드 기하
   * ------------------------------------------------------------------ */
  function effectCells(board, index) {
    var rows = board.rows, cols = board.cols;
    var r = Math.floor(index / cols), c = index % cols;
    var type = board.special[index];
    var out = [];
    var seen = {};
    var push = function (rr, cc) {
      if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) return;
      var i = rr * cols + cc;
      if (seen[i]) return;
      seen[i] = 1;
      out.push(i);
    };

    if (type === TILE.LIGHTNING) {
      for (var cc = 0; cc < cols; cc++) push(r, cc);
      for (var rr = 0; rr < rows; rr++) push(rr, c);
    } else if (type === TILE.DIAGONAL) {
      var span = Math.max(rows, cols);
      for (var k = -span; k <= span; k++) {
        push(r + k, c + k);
        push(r + k, c - k);
      }
    } else if (type === TILE.LOCKED) {
      // 고정 블록은 아무것도 바꾸지 않는다.
    } else {
      push(r, c);
      push(r - 1, c);
      push(r + 1, c);
      push(r, c - 1);
      push(r, c + 1);
    }
    return out;
  }

  function tap(board, index) {
    if (board.special[index] === TILE.LOCKED) return null;
    var cells = effectCells(board, index);
    var changed = [];
    for (var i = 0; i < cells.length; i++) {
      var idx = cells[i];
      if (board.special[idx] === TILE.LOCKED) continue;
      board.colors[idx] = (board.colors[idx] + 1) % board.cycle;
      changed.push(idx);
    }
    return changed;
  }

  function tapAt(board, r, c) {
    return tap(board, r * board.cols + c);
  }

  function coloredCells(board) {
    var out = [];
    for (var i = 0; i < board.colors.length; i++) {
      if (board.special[i] !== TILE.LOCKED) out.push(i);
    }
    return out;
  }

  function isCleared(board) {
    var cells = coloredCells(board);
    if (cells.length === 0) return false;
    var first = board.colors[cells[0]];
    for (var k = 1; k < cells.length; k++) {
      if (board.colors[cells[k]] !== first) return false;
    }
    return true;
  }

  function weight(vec) {
    var s = 0;
    for (var i = 0; i < vec.length; i++) s += vec[i];
    return s;
  }

  function cloneBoard(board) {
    return {
      rows: board.rows,
      cols: board.cols,
      cycle: board.cycle,
      special: board.special.slice(),
      colors: board.colors.slice(),
      level: board.level,
      seed: board.seed,
      solution: board.solution ? board.solution.slice() : null,
      par: board.par
    };
  }

  /* ------------------------------------------------------------------ *
   * GF(p) 선형대수 — 해답 최소화용 (p = 2 또는 3, 소수)
   * ------------------------------------------------------------------ */
  function modInv(a, p) {
    a = ((a % p) + p) % p;
    for (var x = 1; x < p; x++) if ((a * x) % p === 1) return x;
    return 1;
  }

  function kernelBasis(mat, nRows, nCols, p) {
    var a = [];
    for (var i = 0; i < nRows; i++) a.push(mat[i].slice());
    var pivotCols = [];
    var row = 0;
    for (var col = 0; col < nCols && row < nRows; col++) {
      var pr = -1;
      for (var r = row; r < nRows; r++) {
        if (((a[r][col] % p) + p) % p !== 0) { pr = r; break; }
      }
      if (pr < 0) continue;
      var tmp = a[row]; a[row] = a[pr]; a[pr] = tmp;
      var inv = modInv(a[row][col], p);
      for (var c = col; c < nCols; c++) a[row][c] = (a[row][c] * inv) % p;
      for (var r2 = 0; r2 < nRows; r2++) {
        if (r2 === row) continue;
        var f = ((a[r2][col] % p) + p) % p;
        if (!f) continue;
        for (var c2 = col; c2 < nCols; c2++) {
          a[r2][c2] = ((a[r2][c2] - f * a[row][c2]) % p + p) % p;
        }
      }
      pivotCols.push(col);
      row++;
    }

    var isPivot = new Array(nCols);
    for (var q = 0; q < nCols; q++) isPivot[q] = false;
    for (var k = 0; k < pivotCols.length; k++) isPivot[pivotCols[k]] = true;

    var basis = [];
    for (var fc = 0; fc < nCols; fc++) {
      if (isPivot[fc]) continue;
      var v = new Array(nCols);
      for (var z = 0; z < nCols; z++) v[z] = 0;
      v[fc] = 1;
      for (var k2 = 0; k2 < pivotCols.length; k2++) {
        v[pivotCols[k2]] = (p - a[k2][fc]) % p;
      }
      basis.push(v);
    }
    return basis;
  }

  /** 이동 가능한 타일 목록과, 그 부분공간의 영공간 기저를 만든다. */
  function buildKernel(board) {
    var n = board.rows * board.cols;
    var movable = [];
    for (var i = 0; i < n; i++) if (board.special[i] !== TILE.LOCKED) movable.push(i);

    var cells = coloredCells(board);
    var cellPos = {};
    for (var k = 0; k < cells.length; k++) cellPos[cells[k]] = k;

    var mat = [];
    for (var r = 0; r < cells.length; r++) {
      var row = new Array(movable.length);
      for (var z = 0; z < movable.length; z++) row[z] = 0;
      mat.push(row);
    }
    for (var j = 0; j < movable.length; j++) {
      var eff = effectCells(board, movable[j]);
      for (var e = 0; e < eff.length; e++) {
        var pos = cellPos[eff[e]];
        if (pos === undefined) continue;
        mat[pos][j] = (mat[pos][j] + 1) % board.cycle;
      }
    }
    return { movable: movable, basis: kernelBasis(mat, cells.length, movable.length, board.cycle) };
  }

  /** 해답 벡터를 영공간 기저 방향으로 밀어 총 탭 수를 줄인다. */
  function reduceVector(vec, kernel, cycle) {
    var cur = vec.slice();
    var curWeight = weight(cur);
    var basis = kernel.basis;
    var improved = true;
    var rounds = 0;

    var apply = function (v, z, k) {
      var out = new Array(v.length);
      for (var i = 0; i < v.length; i++) out[i] = (v[i] + k * z[i]) % cycle;
      return out;
    };

    while (improved && rounds++ < 60) {
      improved = false;
      for (var b = 0; b < basis.length; b++) {
        for (var k = 1; k < cycle; k++) {
          var cand = apply(cur, basis[b], k);
          var w = weight(cand);
          if (w < curWeight) { cur = cand; curWeight = w; improved = true; }
        }
      }
      // 두 기저의 조합도 한 번 훑는다 (더 깊은 국소 최소).
      for (var i = 0; i < basis.length && !improved; i++) {
        for (var j = i + 1; j < basis.length; j++) {
          for (var k1 = 1; k1 < cycle; k1++) {
            for (var k2 = 1; k2 < cycle; k2++) {
              var mixed = new Array(cur.length);
              for (var q = 0; q < cur.length; q++) {
                mixed[q] = (cur[q] + k1 * basis[i][q] + k2 * basis[j][q]) % cycle;
              }
              var wm = weight(mixed);
              if (wm < curWeight) { cur = mixed; curWeight = wm; improved = true; k1 = cycle; k2 = cycle; break; }
            }
          }
          if (improved) break;
        }
      }
    }
    return cur;
  }

  /* ------------------------------------------------------------------ *
   * 퍼즐 생성
   * ------------------------------------------------------------------ */
  function blankBoard(cfg, rnd) {
    var n = cfg.rows * cfg.cols;
    var special = new Array(n);
    for (var i = 0; i < n; i++) special[i] = TILE.NORMAL;

    var pool = [];
    for (var p = 0; p < n; p++) pool.push(p);
    shuffle(pool, rnd);

    var k = 0;
    var place = function (type, count) {
      for (var c = 0; c < count && k < n; c++) special[pool[k++]] = type;
    };
    place(TILE.LIGHTNING, cfg.lightning);
    place(TILE.DIAGONAL, cfg.diagonal);
    place(TILE.LOCKED, cfg.locked);

    var colors = new Array(n);
    for (var q = 0; q < n; q++) colors[q] = special[q] === TILE.LOCKED ? -1 : 0;

    return {
      rows: cfg.rows,
      cols: cfg.cols,
      cycle: cfg.cycle,
      special: special,
      colors: colors
    };
  }

  /**
   * 클리어 상태에서 거꾸로 탭을 적용해 퍼즐과 해답을 만든다.
   * 반환: { counts: 해답 탭 횟수 벡터, applied: 생성에 쓴 탭 횟수 }
   */
  function buildPuzzle(board, tapCount, rnd) {
    var n = board.rows * board.cols;
    var movable = [];
    for (var i = 0; i < n; i++) if (board.special[i] !== TILE.LOCKED) movable.push(i);
    if (movable.length < 3) return null;

    var generated = new Array(n);
    for (var z = 0; z < n; z++) generated[z] = 0;

    var left = tapCount, last = -1, guard = 0;
    while (left > 0 && guard++ < tapCount * 40) {
      var idx = movable[randInt(rnd, movable.length)];
      if (idx === last) continue;
      if (generated[idx] >= board.cycle - 1) continue;   // 완전 상쇄 방지
      generated[idx] += 1;
      last = idx;
      left -= 1;
    }
    if (left > 0) return null;

    for (var t = 0; t < n; t++) {
      for (var k = 0; k < generated[t]; k++) tap(board, t);
    }

    // 되돌리는 해답: 타일별 (cycle - 생성 횟수) % cycle
    var vec = new Array(movable.length);
    for (var m = 0; m < movable.length; m++) {
      vec[m] = (board.cycle - generated[movable[m]]) % board.cycle;
    }

    var kernel = buildKernel(board);
    vec = reduceVector(vec, kernel, board.cycle);

    var counts = new Array(n);
    for (var c = 0; c < n; c++) counts[c] = 0;
    for (var mv = 0; mv < movable.length; mv++) counts[movable[mv]] = vec[mv];

    return { counts: counts, generated: generated, par: weight(counts) };
  }

  /** 해답 벡터대로 탭했을 때 실제로 클리어되는지 확인 (생성기 자체 점검). */
  function verifySolution(board, counts) {
    var copy = cloneBoard(board);
    for (var i = 0; i < counts.length; i++) {
      for (var k = 0; k < counts[i]; k++) {
        if (copy.special[i] === TILE.LOCKED) return false;
        tap(copy, i);
      }
    }
    return isCleared(copy);
  }

  /**
   * 작은 보드(최대 40만 상태)에서는 모든 탭 조합을 전수 조사해
   * '진짜 최소 이동 수' 해답을 찾는다. 불가능하면 null.
   */
  function exhaustiveSolution(board) {
    var cells = coloredCells(board);
    var m = cells.length;
    var K = board.cycle;
    var n = board.colors.length;
    var pos = {};
    for (var k = 0; k < m; k++) pos[cells[k]] = k;

    var movable = [];
    for (var i = 0; i < n; i++) if (board.special[i] !== TILE.LOCKED) movable.push(i);

    var total = Math.pow(K, movable.length);
    if (total > 400000) return null;

    var eff = [];
    for (var j = 0; j < movable.length; j++) {
      var list = effectCells(board, movable[j]);
      var arr = [];
      for (var e = 0; e < list.length; e++) {
        var p = pos[list[e]];
        if (p !== undefined) arr.push(p);
      }
      eff.push(arr);
    }

    var cur = new Int8Array(m);
    var best = null;
    var bestWeight = Infinity;

    // 2색은 비트마스크 + 그레이 코드로 O(2^n) 을 가볍게 훑는다.
    if (K === 2 && m <= 30) {
      var masks = [];
      for (var j = 0; j < movable.length; j++) {
        var mask = 0;
        for (var q = 0; q < eff[j].length; q++) mask |= (1 << eff[j][q]);
        masks.push(mask);
      }
      var bestCode = -1;
      for (var target = 0; target < K; target++) {
        var need = 0;
        for (var c = 0; c < m; c++) {
          if ((((target - board.colors[cells[c]]) % K) + K) % K) need |= (1 << c);
        }
        var prevGray = 0, curMask = 0, w = 0;
        for (var code = 0; code < total; code++) {
          var gray = code ^ (code >>> 1);
          if (code > 0) {
            var diff = gray ^ prevGray;
            curMask ^= masks[31 - Math.clz32(diff)];
            w += (gray & diff) ? 1 : -1;
          }
          prevGray = gray;
          if (w >= bestWeight) continue;
          if (curMask === need) { bestWeight = w; bestCode = gray; }
        }
      }
      if (bestCode < 0) return null;
      best = new Array(n);
      for (var z0 = 0; z0 < n; z0++) best[z0] = 0;
      for (var j4 = 0; j4 < movable.length; j4++) best[movable[j4]] = (bestCode >>> j4) & 1;
      return best;
    }

    for (var target2 = 0; target2 < K; target2++) {
      var need = new Int8Array(m);
      for (var c = 0; c < m; c++) {
        need[c] = (((target - board.colors[cells[c]]) % K) + K) % K;
      }
      for (var code2 = 0; code2 < total; code2++) {
        cur.fill(0);
        var rest = code2;
        var w = 0;
        for (var j2 = 0; j2 < movable.length; j2++) {
          var d = rest % K;
          rest = (rest - d) / K;
          if (d) {
            w += d;
            if (w >= bestWeight) break;
            var ef = eff[j2];
            for (var q = 0; q < ef.length; q++) cur[ef[q]] = (cur[ef[q]] + d) % K;
          }
        }
        if (w >= bestWeight) continue;
        var same = true;
        for (var q2 = 0; q2 < m; q2++) if (cur[q2] !== need[q2]) { same = false; break; }
        if (!same) continue;
        bestWeight = w;
        best = new Array(n);
        for (var z = 0; z < n; z++) best[z] = 0;
        var rest2 = code2;
        for (var j3 = 0; j3 < movable.length; j3++) {
          var d2 = rest2 % K;
          rest2 = (rest2 - d2) / K;
          best[movable[j3]] = d2;
        }
      }
    }
    return best;
  }

  function makeLevel(level, seedOverride) {
    var cfg = levelConfig(level);
    var seed = (seedOverride === undefined || seedOverride === null)
      ? SEED_PREFIX + level : String(seedOverride);
    var rnd = rngFor(seed);
    var tapCount = cfg.taps;
    var relaxed = false;

    for (var attempt = 0; attempt < 600; attempt++) {
      if (attempt > 0 && attempt % 50 === 0 && tapCount > 3) tapCount -= 1;
      if (attempt > 0 && attempt % 150 === 0) relaxed = true;

      var board = blankBoard(cfg, rnd);
      var puzzle = buildPuzzle(board, tapCount, rnd);
      if (!puzzle) continue;
      var par = puzzle.par;
      if (!par) continue;
      if (isCleared(board)) continue;
      if (coloredCells(board).length < 3) continue;

      var lo = relaxed ? Math.max(1, cfg.minPar - 2) : cfg.minPar;
      var hi = relaxed ? cfg.maxPar + 3 : cfg.maxPar;
      if (par < lo || par > hi) continue;
      if (!verifySolution(board, puzzle.counts)) continue;

      // 작은 보드는 전수 조사로 '진짜 최소' 해답으로 교체한다.
      var exact = exhaustiveSolution(board);
      var solution = puzzle.counts;
      if (exact && weight(exact) < par) {
        solution = exact;
        par = weight(exact);
      }
      if (!verifySolution(board, solution)) continue;

      board.level = level;
      board.seed = seed;
      board.solution = solution.slice();
      board.par = par;
      board.generatedTaps = tapCount;
      board.attempts = attempt + 1;
      board.stage = cfg.stage;
      board.config = cfg;
      return board;
    }

    // 이론상 도달하지 않지만, 안전망으로 최소 난이도 퍼즐을 보장한다.
    return makeFallback(level, seed);
  }

  function makeFallback(level, seed) {
    var rnd = rngFor(seed + ':fallback');
    var cfg = { rows: 3, cols: 3, cycle: 2, lightning: 0, diagonal: 0, locked: 0, taps: 2 };
    for (var i = 0; i < 200; i++) {
      var board = blankBoard(cfg, rnd);
      var puzzle = buildPuzzle(board, 2, rnd);
      if (puzzle && puzzle.par >= 1 && !isCleared(board)) {
        board.level = level;
        board.seed = seed;
        board.solution = puzzle.counts.slice();
        board.par = puzzle.par;
        board.generatedTaps = 2;
        board.attempts = i + 1;
        board.stage = 'fallback';
        board.config = cfg;
        return board;
      }
    }
    throw new Error('FLIP CHAIN: 퍼즐 생성 실패 (level=' + level + ')');
  }

  /* ------------------------------------------------------------------ *
   * 진행/힌트 계산
   * ------------------------------------------------------------------ */
  /**
   * 현재 보드에서 클리어까지 남은 탭 횟수 벡터.
   * applied 는 지금까지 사용자가 탭한 횟수 벡터(타일별).
   * 모든 탭이 교환 가능하므로 (solution - applied) 는 언제나 유효한 해답이다.
   */
  function remaining(board, applied) {
    var n = board.colors.length;
    var counts = new Array(n);
    var total = 0;
    for (var i = 0; i < n; i++) {
      if (board.special[i] === TILE.LOCKED) { counts[i] = 0; continue; }
      var v = ((board.solution[i] || 0) - (applied ? applied[i] || 0 : 0)) % board.cycle;
      if (v < 0) v += board.cycle;
      counts[i] = v;
      total += v;
    }
    return { counts: counts, total: total };
  }

  function hintTile(board, applied, rnd) {
    var rem = remaining(board, applied);
    var picks = [];
    for (var i = 0; i < rem.counts.length; i++) if (rem.counts[i] > 0) picks.push(i);
    if (!picks.length) return -1;
    // 가장 여러 칸을 바꾸는 타일을 살짝 선호한다 (번개 > 대각선 > 일반).
    var best = -1, bestScore = -1;
    for (var k = 0; k < picks.length; k++) {
      var t = picks[k];
      var s = rem.counts[t] * 10 + effectCells(board, t).length;
      if (s > bestScore) { bestScore = s; best = t; }
    }
    if (rnd) {
      var top = [];
      for (var q = 0; q < picks.length; q++) {
        var tt = picks[q];
        if (rem.counts[tt] * 10 + effectCells(board, tt).length === bestScore) top.push(tt);
      }
      return top[randInt(rnd, top.length)];
    }
    return best;
  }

  /** 통계용: 색 분포 */
  function colorHistogram(board) {
    var hist = new Array(board.cycle);
    for (var i = 0; i < hist.length; i++) hist[i] = 0;
    var cells = coloredCells(board);
    for (var k = 0; k < cells.length; k++) hist[board.colors[cells[k]]]++;
    return hist;
  }

  return {
    TILE: TILE,
    VERSION: VERSION,
    levelConfig: levelConfig,
    makeLevel: makeLevel,
    effectCells: effectCells,
    exhaustiveSolution: exhaustiveSolution,
    tap: tap,
    tapAt: tapAt,
    isCleared: isCleared,
    cloneBoard: cloneBoard,
    verifySolution: verifySolution,
    remaining: remaining,
    hintTile: hintTile,
    coloredCells: coloredCells,
    colorHistogram: colorHistogram,
    weight: weight,
    rngFor: rngFor,
    shuffle: shuffle
  };
});
