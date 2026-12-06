/* ============================================================================
   블럭 톡톡 1010 · BLOCK TOK 1010 — 규칙 엔진
   ---------------------------------------------------------------------------
   DOM 을 전혀 모르는 순수 함수 모음. game.js 가 이 상태를 그리기만 한다.
   난수는 mulberry32 상태 정수 하나(state.rng)만 들고 있어서
   같은 시드 · 같은 입력이면 언제나 완전히 같은 판이 된다(검증용).
   보드 값: 0 = 빈 칸, 1..6 = 색 블록, 7 = 보석
   얼음은 별도 배열(ice): 0 = 없음, 1 = 얼음 한 겹
   ========================================================================== */
(function (global) {
  'use strict';

  var TUNING = {
    version: 1,
    saveKey: 'block.1010.v1',
    stageCount: 30,
    boardCols: 10,
    boardRows: 10,
    introCols: 8,
    introRows: 8,
    traySize: 3,
    gemValue: 7,
    gemPoint: 25,
    placePointPerCell: 1,
    lineBase: 40,          // 줄 점수 = lineBase × 줄수²
    comboStep: 0.5,        // 연속 콤보 배수 +0.5
    comboCap: 3,           // 최대 ×3.0
    perfectBonus: 300,     // 보드 완전 비우기
    bombSize: 3,
    bombPoint: 10,         // 폭탄으로 지운 블록 하나당
    rerollUses: 3,
    bombUses: 2,
    colors: ['#f2a65a', '#ef8d74', '#f4d06f', '#8ccf6b', '#7cc7d8', '#b79cd9'],
    shapeNames: {}
  };

  /* ---------------- 블록 모양 ---------------- */
  /* cells: [행, 열] 목록, w: 뽑힐 가중치 */
  var SHAPES = [
    { id: 'dot',  cells: [[0, 0]], w: 9 },
    { id: 'h2',   cells: [[0, 0], [0, 1]], w: 10 },
    { id: 'v2',   cells: [[0, 0], [1, 0]], w: 10 },
    { id: 'h3',   cells: [[0, 0], [0, 1], [0, 2]], w: 8 },
    { id: 'v3',   cells: [[0, 0], [1, 0], [2, 0]], w: 8 },
    { id: 'h4',   cells: [[0, 0], [0, 1], [0, 2], [0, 3]], w: 4 },
    { id: 'v4',   cells: [[0, 0], [1, 0], [2, 0], [3, 0]], w: 4 },
    { id: 'h5',   cells: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], w: 1.4 },
    { id: 'v5',   cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], w: 1.4 },
    { id: 'sq2',  cells: [[0, 0], [0, 1], [1, 0], [1, 1]], w: 6 },
    { id: 'sq3',  cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]], w: 1.2 },
    { id: 'r23',  cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]], w: 1.2 },
    { id: 'r32',  cells: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]], w: 1.2 },
    { id: 'c3a',  cells: [[0, 0], [1, 0], [1, 1]], w: 5 },
    { id: 'c3b',  cells: [[0, 0], [0, 1], [1, 0]], w: 5 },
    { id: 'c3c',  cells: [[0, 0], [0, 1], [1, 1]], w: 5 },
    { id: 'c3d',  cells: [[0, 1], [1, 0], [1, 1]], w: 5 },
    { id: 'l4a',  cells: [[0, 0], [1, 0], [2, 0], [2, 1]], w: 3 },
    { id: 'l4b',  cells: [[0, 0], [0, 1], [1, 0], [2, 0]], w: 3 },
    { id: 'l4c',  cells: [[0, 0], [0, 1], [1, 1], [2, 1]], w: 3 },
    { id: 'l4d',  cells: [[0, 1], [1, 1], [2, 0], [2, 1]], w: 3 },
    { id: 't4a',  cells: [[0, 0], [0, 1], [0, 2], [1, 1]], w: 2 },
    { id: 't4b',  cells: [[0, 1], [1, 0], [1, 1], [2, 1]], w: 2 },
    { id: 't4c',  cells: [[0, 1], [1, 0], [1, 1], [1, 2]], w: 2 },
    { id: 't4d',  cells: [[0, 0], [1, 0], [1, 1], [2, 0]], w: 2 },
    { id: 's4a',  cells: [[0, 1], [0, 2], [1, 0], [1, 1]], w: 1.5 },
    { id: 's4b',  cells: [[0, 0], [0, 1], [1, 1], [1, 2]], w: 1.5 },
    { id: 's4c',  cells: [[0, 0], [1, 0], [1, 1], [2, 1]], w: 1.5 },
    { id: 's4d',  cells: [[0, 1], [1, 0], [1, 1], [2, 0]], w: 1.5 },
    { id: 'diag2', cells: [[0, 0], [1, 1]], w: 1.2 },
    { id: 'c5a',  cells: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]], w: 1 },
    { id: 'c5b',  cells: [[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]], w: 1 },
    { id: 'c5c',  cells: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]], w: 1 },
    { id: 'c5d',  cells: [[0, 2], [1, 2], [2, 0], [2, 1], [2, 2]], w: 1 }
  ];

  SHAPES.forEach(function (sh, i) {
    var h = 0, w = 0;
    sh.cells.forEach(function (c) { if (c[0] + 1 > h) h = c[0] + 1; if (c[1] + 1 > w) w = c[1] + 1; });
    sh.index = i;
    sh.h = h;
    sh.wd = w;
    sh.key = sh.id;
    TUNING.shapeNames[sh.id] = sh.id;
  });

  /* ---------------- 30 스테이지 ---------------- */
  /* goal 의 0/생략 = 그 목표 없음. gems/ice 는 보드에 미리 깔리는 개수. */
  var STAGES = [
    { cols: 8, rows: 8, goal: { score: 200 } },
    { cols: 8, rows: 8, goal: { score: 320 } },
    { cols: 8, rows: 8, goal: { score: 460 } },
    { cols: 8, rows: 8, goal: { score: 600 } },
    { cols: 10, rows: 10, goal: { score: 700 } },
    { cols: 10, rows: 10, goal: { score: 800 } },
    { cols: 10, rows: 10, goal: { score: 920 } },
    { cols: 10, rows: 10, goal: { score: 1040 } },
    { cols: 10, rows: 10, goal: { score: 600, gems: 3 }, gems: 4 },
    { cols: 10, rows: 10, goal: { score: 700, gems: 3 }, gems: 4 },
    { cols: 10, rows: 10, goal: { gems: 4 }, gems: 5 },
    { cols: 10, rows: 10, goal: { score: 800, gems: 4 }, gems: 6 },
    { cols: 10, rows: 10, goal: { ice: 4 }, ice: 4 },
    { cols: 10, rows: 10, goal: { ice: 6 }, ice: 6 },
    { cols: 10, rows: 10, goal: { score: 700, ice: 6 }, ice: 6 },
    { cols: 10, rows: 10, goal: { ice: 8 }, ice: 8 },
    { cols: 10, rows: 10, goal: { score: 900 } },
    { cols: 10, rows: 10, goal: { score: 1000 } },
    { cols: 10, rows: 10, goal: { score: 1100 } },
    { cols: 10, rows: 10, goal: { score: 1200 } },
    { cols: 10, rows: 10, goal: { score: 900, gems: 5 }, gems: 6 },
    { cols: 10, rows: 10, goal: { score: 1000, gems: 6 }, gems: 7 },
    { cols: 10, rows: 10, goal: { gems: 6 }, gems: 8 },
    { cols: 10, rows: 10, goal: { score: 900, ice: 8 }, ice: 8 },
    { cols: 10, rows: 10, goal: { ice: 10 }, ice: 10 },
    { cols: 10, rows: 10, goal: { score: 1000, ice: 10 }, ice: 10 },
    { cols: 10, rows: 10, goal: { gems: 6, ice: 6 }, gems: 6, ice: 6 },
    { cols: 10, rows: 10, goal: { score: 1300 } },
    { cols: 10, rows: 10, goal: { score: 1200, gems: 7 }, gems: 8 },
    { cols: 10, rows: 10, goal: { score: 1400, gems: 6, ice: 8 }, gems: 6, ice: 8 }
  ];

  /* ---------------- 결정적 난수 (mulberry32) ---------------- */
  function rngNext(s) {
    s.rng = (s.rng + 0x6D2B79F5) >>> 0;
    var t = s.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function shuffleInPlace(arr, s) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rngNext(s) * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  function pickWeighted(items, s) {
    var total = 0, i;
    for (i = 0; i < items.length; i++) total += items[i].w;
    var x = rngNext(s) * total;
    for (i = 0; i < items.length; i++) {
      x -= items[i].w;
      if (x < 0) return items[i];
    }
    return items[items.length - 1];
  }

  /* ---------------- 모드 설정 ---------------- */
  function stageConfig(n) {
    n = Math.max(1, Math.min(TUNING.stageCount, Math.floor(n) || 1));
    var cfg = STAGES[n - 1];
    return {
      stage: n,
      cols: cfg.cols, rows: cfg.rows,
      goal: { score: cfg.goal.score || 0, gems: cfg.goal.gems || 0, ice: cfg.goal.ice || 0 },
      gems: cfg.gems || 0,
      ice: cfg.ice || 0,
      intro: cfg.cols <= 8
    };
  }

  function classicConfig() {
    return {
      stage: 0,
      cols: TUNING.boardCols, rows: TUNING.boardRows,
      goal: { score: 0, gems: 0, ice: 0 },
      gems: 0, ice: 0, intro: false
    };
  }

  /* ---------------- 블록 뽑기 ---------------- */
  /* 입문(8×8) 판은 작은 모양만 나온다 */
  function piecePool(stage) {
    var intro = stage >= 1 && stage <= 4;
    var out = [];
    for (var i = 0; i < SHAPES.length; i++) {
      var sh = SHAPES[i];
      if (intro) {
        if (sh.cells.length > 4 || sh.h > 3 || sh.wd > 3) continue;
        var w = sh.w;
        if (sh.cells.length <= 2) w = w * 1.25;
        out.push({ shape: i, w: w });
      } else {
        out.push({ shape: i, w: sh.w });
      }
    }
    return out;
  }

  function rollTray(s, count) {
    var pool = piecePool(s.stage);
    var tray = [];
    for (var i = 0; i < count; i++) {
      var pick = pickWeighted(pool, s);
      tray.push({
        shape: pick.shape,
        color: Math.floor(rngNext(s) * TUNING.colors.length),
        used: false,
        id: ++s.pieceId
      });
    }
    return tray;
  }

  /* ---------------- 판 세팅 ---------------- */
  function setupBoard(s, cfg) {
    var n = cfg.cols * cfg.rows, i;
    s.cols = cfg.cols;
    s.rows = cfg.rows;
    s.board = [];
    s.ice = [];
    for (i = 0; i < n; i++) { s.board.push(0); s.ice.push(0); }
    s.goal = { score: cfg.goal.score || 0, gems: cfg.goal.gems || 0, ice: cfg.goal.ice || 0 };
    s.gemsTotal = 0;
    s.iceTotal = 0;

    /* 얼음: 가운데에서 가까운 칸부터 K개를 블록+얼음으로 */
    if (cfg.ice > 0) {
      var cr = (cfg.rows - 1) / 2, cc = (cfg.cols - 1) / 2;
      var cand = [];
      for (var r = 0; r < cfg.rows; r++) {
        for (var c = 0; c < cfg.cols; c++) {
          cand.push({ r: r, c: c, d: Math.max(Math.abs(r - cr), Math.abs(c - cc)), k: r * cfg.cols + c });
        }
      }
      cand.sort(function (a, b) { return a.d - b.d || a.k - b.k; });
      for (i = 0; i < Math.min(cfg.ice, cand.length); i++) {
        var cell = cand[i];
        var idx = cell.r * cfg.cols + cell.c;
        s.board[idx] = 1 + Math.floor(rngNext(s) * TUNING.colors.length);
        s.ice[idx] = 1;
        s.iceTotal++;
      }
    }

    /* 보석: 빈 칸에 무작위로 */
    if (cfg.gems > 0) {
      var want = cfg.gems, guard = 0;
      while (s.gemsTotal < want && guard < 400) {
        guard++;
        var g = Math.floor(rngNext(s) * n);
        if (s.board[g] !== 0) continue;
        s.board[g] = TUNING.gemValue;
        s.gemsTotal++;
      }
    }

    s.iceLeft = s.iceTotal;
    s.gemsGot = 0;
    s.tray = rollTray(s, TUNING.traySize);
    s.boosts = s.mode === 'classic'
      ? { reroll: TUNING.rerollUses, bomb: TUNING.bombUses }
      : { reroll: 0, bomb: 0 };
  }

  function newRun(opts) {
    opts = opts || {};
    var mode = opts.mode === 'classic' ? 'classic' : 'stage';
    var stage = Math.max(1, Math.min(TUNING.stageCount, Math.floor(opts.stage || 1)));
    var s = {
      mode: mode,
      stage: mode === 'classic' ? 0 : stage,
      seed: (opts.seed >>> 0) || 1,
      rng: (opts.seed >>> 0) || 1,
      pieceId: 0,
      cols: 0, rows: 0,
      board: [], ice: [],
      tray: [],
      goal: { score: 0, gems: 0, ice: 0 },
      gemsTotal: 0, gemsGot: 0,
      iceTotal: 0, iceLeft: 0,
      score: 0, combo: 0, maxCombo: 0,
      lines: 0, moves: 0, placements: 0,
      boosts: { reroll: 0, bomb: 0 },
      lastGain: 0, lastLines: 0, lastMult: 1, lastBonus: 0, lastCombo: 0,
      clear: false, over: false, done: false,
      perfects: 0
    };
    setupBoard(s, mode === 'classic' ? classicConfig() : stageConfig(stage));
    return s;
  }

  /* ---------------- 기본 조회 ---------------- */
  function idx(s, r, c) { return r * s.cols + c; }

  function pieceCells(s, trayIdx) {
    var p = s.tray[trayIdx];
    if (!p) return null;
    return SHAPES[p.shape].cells;
  }

  function pieceBox(s, trayIdx) {
    var sh = SHAPES[s.tray[trayIdx].shape];
    return { h: sh.h, w: sh.wd };
  }

  function canPlace(s, trayIdx, r, c) {
    if (s.done || s.over) return false;
    var p = s.tray[trayIdx];
    if (!p || p.used) return false;
    var cells = SHAPES[p.shape].cells;
    for (var i = 0; i < cells.length; i++) {
      var rr = r + cells[i][0], cc = c + cells[i][1];
      if (rr < 0 || cc < 0 || rr >= s.rows || cc >= s.cols) return false;
      if (s.board[rr * s.cols + cc] !== 0) return false;
    }
    return true;
  }

  function canPlaceAnywhere(s, trayIdx) {
    for (var r = 0; r < s.rows; r++) {
      for (var c = 0; c < s.cols; c++) {
        if (canPlace(s, trayIdx, r, c)) return true;
      }
    }
    return false;
  }

  function hasMove(s) {
    for (var i = 0; i < s.tray.length; i++) {
      if (!s.tray[i].used && canPlaceAnywhere(s, i)) return true;
    }
    return false;
  }

  function unusedCount(s) {
    var n = 0;
    for (var i = 0; i < s.tray.length; i++) if (!s.tray[i].used) n++;
    return n;
  }

  function comboMult(combo) {
    if (combo <= 1) return 1;
    var m = 1 + TUNING.comboStep * (combo - 1);
    if (m > TUNING.comboCap) m = TUNING.comboCap;
    return m;
  }

  function boardEmpty(s) {
    for (var i = 0; i < s.board.length; i++) if (s.board[i] !== 0) return false;
    return true;
  }

  /* ---------------- 줄 찾기 / 지우기 ---------------- */
  function fullRows(s) {
    var out = [];
    for (var r = 0; r < s.rows; r++) {
      var ok = true;
      for (var c = 0; c < s.cols; c++) if (s.board[r * s.cols + c] === 0) { ok = false; break; }
      if (ok) out.push(r);
    }
    return out;
  }

  function fullCols(s) {
    var out = [];
    for (var c = 0; c < s.cols; c++) {
      var ok = true;
      for (var r = 0; r < s.rows; r++) if (s.board[r * s.cols + c] === 0) { ok = false; break; }
      if (ok) out.push(c);
    }
    return out;
  }

  function goalsMet(s) {
    if (s.goal.score > 0 && s.score < s.goal.score) return false;
    if (s.goal.gems > 0 && s.gemsGot < s.goal.gems) return false;
    if (s.goal.ice > 0 && s.iceTotal - s.iceLeft < s.goal.ice) return false;
    return true;
  }

  function goalProgress(s) {
    return {
      score: { now: s.score, need: s.goal.score },
      gems: { now: s.gemsGot, need: s.goal.gems },
      ice: { now: s.iceTotal - s.iceLeft, need: s.goal.ice }
    };
  }

  /* ---------------- 두기 ---------------- */
  function place(s, trayIdx, r, c) {
    if (!canPlace(s, trayIdx, r, c)) return 'invalid';
    var p = s.tray[trayIdx];
    var cells = SHAPES[p.shape].cells;
    var i, rr, cc;
    for (i = 0; i < cells.length; i++) {
      rr = r + cells[i][0]; cc = c + cells[i][1];
      s.board[rr * s.cols + cc] = p.color + 1;
    }
    p.used = true;
    s.moves++;
    s.placements++;
    var gain = cells.length * TUNING.placePointPerCell;
    s.score += gain;

    /* 줄 지우기 */
    var rows = fullRows(s);
    var cols = fullCols(s);
    var L = rows.length + cols.length;
    var cleared = [];
    var seen = {};
    var gems = 0;
    var clearedInfo = [];
    for (i = 0; i < rows.length; i++) {
      for (cc = 0; cc < s.cols; cc++) {
        var idr = rows[i] * s.cols + cc;
        if (!seen[idr]) { seen[idr] = 1; cleared.push(idr); }
      }
    }
    for (i = 0; i < cols.length; i++) {
      for (rr = 0; rr < s.rows; rr++) {
        var idc = rr * s.cols + cols[i];
        if (!seen[idc]) { seen[idc] = 1; cleared.push(idc); }
      }
    }
    if (L > 0) {
      for (i = 0; i < cleared.length; i++) {
        var ci = cleared[i];
        if (s.board[ci] === TUNING.gemValue) gems++;
        clearedInfo.push({ idx: ci, color: s.board[ci] });
        s.board[ci] = 0;
        s.ice[ci] = 0;
      }
      s.combo++;
      if (s.combo > s.maxCombo) s.maxCombo = s.combo;
      var base = TUNING.lineBase * L * L;
      var mult = comboMult(s.combo);
      var bonus = Math.floor(base * mult + 0.5);
      s.score += bonus;
      s.gemsGot += gems;
      s.score += gems * TUNING.gemPoint;
      s.lines += L;
      gain += bonus + gems * TUNING.gemPoint;
      s.lastLines = L;
      s.lastMult = mult;
      s.lastCombo = s.combo;
      s.iceLeft = countIce(s);
      s.lastBonus = 0;
      if (boardEmpty(s)) {
        s.score += TUNING.perfectBonus;
        gain += TUNING.perfectBonus;
        s.lastBonus = TUNING.perfectBonus;
        s.perfects++;
      }
    } else {
      s.combo = 0;
      s.lastLines = 0;
      s.lastMult = 1;
      s.lastCombo = 0;
      s.lastBonus = 0;
    }
    s.lastGain = gain;

    /* 트레이 리필 */
    if (unusedCount(s) === 0) s.tray = rollTray(s, TUNING.traySize);

    /* 목표 달성 / 게임오버 */
    if (goalsMet(s) && s.mode === 'stage') {
      s.clear = true;
      s.done = true;
    } else if (!hasMove(s)) {
      s.over = true;
      s.done = true;
    }
    return s.done ? (s.clear ? 'clear' : 'over') : 'ok';
  }

  function countIce(s) {
    var n = 0;
    for (var i = 0; i < s.ice.length; i++) if (s.ice[i] > 0) n++;
    return n;
  }

  /* ---------------- 부스터 ---------------- */
  function reroll(s) {
    if (s.done) return 'done';
    if (s.boosts.reroll <= 0) return 'none';
    s.boosts.reroll--;
    s.tray = rollTray(s, TUNING.traySize);
    return 'ok';
  }

  function bomb(s, r, c) {
    if (s.done) return 'done';
    if (s.boosts.bomb <= 0) return 'none';
    var half = Math.floor(TUNING.bombSize / 2);
    var cells = [], i, j;
    for (var rr = r - half; rr <= r + half; rr++) {
      for (var cc = c - half; cc <= c + half; cc++) {
        if (rr < 0 || cc < 0 || rr >= s.rows || cc >= s.cols) continue;
        var id = rr * s.cols + cc;
        if (s.board[id] !== 0 || s.ice[id] > 0) cells.push(id);
      }
    }
    if (!cells.length) return 'empty';
    var gained = 0, gems = 0;
    for (i = 0; i < cells.length; i++) {
      var id2 = cells[i];
      if (s.board[id2] === TUNING.gemValue) { gems++; s.gemsGot++; }
      if (s.board[id2] !== 0) gained += TUNING.bombPoint;
      s.board[id2] = 0;
      s.ice[id2] = 0;
    }
    gained += gems * TUNING.gemPoint;
    s.score += gained;
    s.boosts.bomb--;
    s.iceLeft = countIce(s);
    s.lastGain = gained;
    s.lastLines = 0;
    s.lastBonus = 0;
    s.combo = 0;
    if (goalsMet(s) && s.mode === 'stage') { s.clear = true; s.done = true; }
    else if (!hasMove(s)) { s.over = true; s.done = true; }
    return 'ok';
  }

  /* ---------------- 저장 ---------------- */
  function newSave() {
    return {
      v: 1, stage: 1, bestStage: 0, bestScore: 0,
      scores: {}, muted: false, played: 0,
      classicBest: 0, classicLines: 0, classicRuns: 0,
      allClear: false
    };
  }

  function normalizeSave(raw) {
    var sv = newSave();
    if (!raw || typeof raw !== 'object') return sv;
    function num(v, lo, hi, dflt) {
      v = Number(v);
      if (!isFinite(v)) return dflt;
      v = Math.floor(v);
      if (v < lo) return lo;
      if (v > hi) return hi;
      return v;
    }
    sv.stage = num(raw.stage, 1, TUNING.stageCount, 1);
    sv.bestStage = num(raw.bestStage, 0, TUNING.stageCount, 0);
    sv.bestScore = num(raw.bestScore, 0, 99999999, 0);
    sv.played = num(raw.played, 0, 9999999, 0);
    sv.classicBest = num(raw.classicBest, 0, 99999999, 0);
    sv.classicLines = num(raw.classicLines, 0, 999999, 0);
    sv.classicRuns = num(raw.classicRuns, 0, 9999999, 0);
    sv.muted = !!raw.muted;
    sv.allClear = !!raw.allClear;
    sv.scores = {};
    if (raw.scores && typeof raw.scores === 'object') {
      for (var k in raw.scores) {
        if (!raw.scores.hasOwnProperty(k)) continue;
        var n = Number(k);
        if (!isFinite(n) || n < 1 || n > TUNING.stageCount || Math.floor(n) !== n) continue;
        var v = Number(raw.scores[k]);
        if (!isFinite(v) || v < 0) continue;
        sv.scores[String(n)] = Math.floor(v);
      }
    }
    return sv;
  }

  function settle(sv, s) {
    sv.played++;
    var out = { clear: !!s.clear, record: false, newBest: false, nextStage: sv.stage, allClear: false };
    if (s.mode === 'stage') {
      if (s.clear) {
        var key = String(s.stage);
        if (s.score > (sv.scores[key] || 0)) { sv.scores[key] = s.score; out.record = true; }
        if (s.stage > sv.bestStage) sv.bestStage = s.stage;
        if (s.stage < TUNING.stageCount) {
          if (sv.stage <= s.stage) sv.stage = s.stage + 1;
        } else {
          sv.allClear = true;
          sv.stage = TUNING.stageCount;
        }
        out.nextStage = Math.min(TUNING.stageCount, s.stage + 1);
        out.allClear = sv.allClear;
      }
    } else {
      sv.classicRuns++;
      out.newBest = s.score > sv.classicBest;
      if (out.newBest) sv.classicBest = s.score;
      if (s.lines > sv.classicLines) sv.classicLines = s.lines;
    }
    if (s.score > sv.bestScore) sv.bestScore = s.score;
    return out;
  }

  /* ---------------- 검증용 스냅숏 · 스크립트 ---------------- */
  function snapshot(s) {
    return {
      mode: s.mode, stage: s.stage, cols: s.cols, rows: s.rows,
      board: s.board.slice(), ice: s.ice.slice(),
      score: s.score, combo: s.combo, maxCombo: s.maxCombo,
      lines: s.lines, moves: s.moves, placements: s.placements,
      gemsGot: s.gemsGot, gemsTotal: s.gemsTotal,
      iceLeft: s.iceLeft, iceTotal: s.iceTotal,
      goal: { score: s.goal.score, gems: s.goal.gems, ice: s.goal.ice },
      tray: s.tray.map(function (p) { return { shape: p.shape, color: p.color, used: !!p.used }; }),
      boosts: { reroll: s.boosts.reroll, bomb: s.boosts.bomb },
      lastGain: s.lastGain, lastLines: s.lastLines, lastMult: s.lastMult,
      lastBonus: s.lastBonus, lastCombo: s.lastCombo,
      clear: s.clear, over: s.over, done: s.done
    };
  }

  function sim(cfg) {
    var s = newRun({ mode: cfg.mode, stage: cfg.stage, seed: cfg.seed });
    var snaps = {};
    var log = [];
    var want = {};
    (cfg.snapSteps || []).forEach(function (k) { want[k] = 1; });
    if (want[0]) snaps['0'] = snapshot(s);
    var byStep = {};
    (cfg.events || []).forEach(function (ev) {
      var k = ev[0];
      if (!byStep[k]) byStep[k] = [];
      byStep[k].push(ev);
    });
    for (var st = 1; st <= cfg.endStep; st++) {
      var evs = byStep[st] || [];
      for (var i = 0; i < evs.length; i++) {
        var ev = evs[i];
        if (ev[1] === 'place') log.push(place(s, ev[2], ev[3], ev[4]));
        else if (ev[1] === 'reroll') log.push(reroll(s));
        else if (ev[1] === 'bomb') log.push(bomb(s, ev[2], ev[3]));
      }
      if (want[st]) snaps[String(st)] = snapshot(s);
    }
    return { snaps: snaps, state: snapshot(s), log: log };
  }

  var API = {
    TUNING: TUNING,
    SHAPES: SHAPES,
    STAGES: STAGES,
    rngNext: rngNext,
    stageConfig: stageConfig,
    classicConfig: classicConfig,
    piecePool: piecePool,
    newRun: newRun,
    idx: idx,
    pieceCells: pieceCells,
    pieceBox: pieceBox,
    canPlace: canPlace,
    canPlaceAnywhere: canPlaceAnywhere,
    hasMove: hasMove,
    unusedCount: unusedCount,
    comboMult: comboMult,
    boardEmpty: boardEmpty,
    fullRows: fullRows,
    fullCols: fullCols,
    goalsMet: goalsMet,
    goalProgress: goalProgress,
    place: place,
    reroll: reroll,
    bomb: bomb,
    countIce: countIce,
    newSave: newSave,
    normalizeSave: normalizeSave,
    settle: settle,
    snapshot: snapshot,
    sim: sim
  };

  global.BLOCK_CORE = API;
})(window);
