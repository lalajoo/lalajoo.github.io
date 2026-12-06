/* ==========================================================================
   🧁 스위트 3매치 · SWEET MATCH 3 — 순수 규칙 엔진 (core.js)
   --------------------------------------------------------------------------
   보드 8×8 · 디저트 6종 · 3/4/L·T/5 매치 → 줄무늬·봉지폭탄·무지개 마카롱
   연쇄 콤보 · 젤리/초콜릿 코팅 기믹 · 부스터 3종 · 30 스테이지 · 무한 챌린지
   외부 라이브러리 없음. 모든 난수는 시드 기반(mulberry32)으로 재현 가능.
   ========================================================================== */
(function (global) {
  'use strict';

  var W = 8, H = 8;

  var SP = {
    stripeH: 'stripeH',   // 가로줄 제거
    stripeV: 'stripeV',   // 세로줄 제거
    bomb: 'bomb',         // 3×3 봉지 폭탄
    rainbow: 'rainbow'    // 무지개 마카롱 (한 색 전체 제거)
  };

  var COLORS = [
    { id: 'strawberry', label: '딸기 마카롱', hex: '#ff8fa6', dark: '#e66883', light: '#ffd3dd' },
    { id: 'mint', label: '민트 컵케이크', hex: '#86d8bd', dark: '#5cb69a', light: '#d2f3e8' },
    { id: 'lemon', label: '레몬 타르트', hex: '#ffcd5c', dark: '#e2a92f', light: '#fff0c2' },
    { id: 'blueberry', label: '블루베리 도넛', hex: '#96a4ec', dark: '#6d7bd0', light: '#dde2ff' },
    { id: 'choco', label: '초코 푸딩', hex: '#c08b6b', dark: '#9a6647', light: '#eed7c6' },
    { id: 'peach', label: '복숭아 캔디', hex: '#ffab84', dark: '#e8805a', light: '#ffded0' }
  ];

  /* ------------------------------------------------------------------ 난수 */
  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return {
      next: function () {
        s = (s + 0x6D2B79F5) >>> 0;
        var t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
      int: function (n) {
        return Math.floor(this.next() * n);
      },
      state: function () { return s >>> 0; }
    };
  }

  /* ------------------------------------------------------------- 스테이지 */
  function rect(r0, c0, r1, c1, layers) {
    var a = [], r, c;
    for (r = r0; r <= r1; r++) for (c = c0; c <= c1; c++) a.push([r, c, layers || 1]);
    return a;
  }
  function ring(r0, c0, r1, c1, layers) {
    var a = [], r, c;
    for (r = r0; r <= r1; r++) for (c = c0; c <= c1; c++) {
      if (r === r0 || r === r1 || c === c0 || c === c1) a.push([r, c, layers || 1]);
    }
    return a;
  }
  function cells(list, layers) {
    return list.map(function (p) { return [p[0], p[1], p[2] || layers || 1]; });
  }
  function diamond(r0, c0, r1, c1) {
    var a = [], rc = (r0 + r1) / 2, cc = (c0 + c1) / 2, r, c;
    for (r = r0; r <= r1; r++) for (c = c0; c <= c1; c++) {
      if (Math.abs(r - rc) + Math.abs(c - cc) <= 2.01) a.push([r, c, 1]);
    }
    return a;
  }

  var STAGES = [
    /* ---- 1~5 : 입문. 이동 넉넉, 목표 1~2개, 기믹 없음 ---- */
    { title: '바닐라 첫걸음', moves: 32, colors: 5, seed: 1201,
      goals: [{ type: 'score', n: 900 }], star: [900, 1800, 3000] },
    { title: '딸기 마카롱', moves: 30, colors: 5, seed: 1202,
      goals: [{ type: 'score', n: 1200 }], star: [1200, 2300, 3500] },
    { title: '블루베리 수집', moves: 30, colors: 5, seed: 1203,
      goals: [{ type: 'collect', color: 3, n: 14 }], star: [1100, 2200, 3400] },
    { title: '민트 & 초코', moves: 30, colors: 5, seed: 1204,
      goals: [{ type: 'collect', color: 1, n: 12 }, { type: 'collect', color: 4, n: 12 }],
      star: [1400, 2600, 3800] },
    { title: '달콤한 성적표', moves: 28, colors: 5, seed: 1205,
      goals: [{ type: 'score', n: 2000 }], star: [2000, 3400, 4800] },

    /* ---- 6~10 : 젤리 입문 ---- */
    { title: '젤리 네 칸', moves: 28, colors: 5, seed: 1206,
      jelly: rect(3, 3, 4, 4), goals: [{ type: 'jelly' }, { type: 'score', n: 1500 }],
      star: [1500, 2800, 4200] },
    { title: '젤리 여섯 칸', moves: 28, colors: 5, seed: 1207,
      jelly: rect(2, 3, 4, 4), goals: [{ type: 'jelly' }], star: [1400, 2600, 4000] },
    { title: '레몬과 블루베리', moves: 28, colors: 5, seed: 1208,
      goals: [{ type: 'collect', color: 2, n: 13 }, { type: 'collect', color: 3, n: 13 }],
      star: [1600, 2900, 4200] },
    { title: '젤리 가운데', moves: 28, colors: 5, seed: 1209,
      jelly: rect(3, 2, 4, 5), goals: [{ type: 'jelly' }, { type: 'score', n: 2600 }],
      star: [2600, 4000, 5400] },
    { title: '젤리 링', moves: 28, colors: 5, seed: 1210,
      jelly: ring(2, 2, 4, 4), goals: [{ type: 'jelly' }], star: [1800, 3200, 4600] },

    /* ---- 11~20 : 6색 · 젤리/수집 조합 · 초콜릿 등장 ---- */
    { title: '민트 정원', moves: 27, colors: 6, seed: 1211,
      jelly: rect(1, 3, 2, 4), goals: [{ type: 'jelly' }, { type: 'collect', color: 2, n: 12 }],
      star: [2000, 3400, 4800] },
    { title: '젤리 아홉 칸', moves: 28, colors: 6, seed: 1212,
      jelly: rect(2, 2, 4, 4), goals: [{ type: 'jelly' }, { type: 'score', n: 3000 }],
      star: [3000, 4400, 5800] },
    { title: '삼색 수집', moves: 28, colors: 6, seed: 1213,
      goals: [{ type: 'collect', color: 0, n: 12 }, { type: 'collect', color: 3, n: 12 },
              { type: 'collect', color: 5, n: 12 }], star: [2200, 3600, 5000] },
    { title: '두 겹 젤리', moves: 28, colors: 6, seed: 1214,
      jelly: rect(3, 3, 4, 4, 2), goals: [{ type: 'jelly' }, { type: 'score', n: 3200 }],
      star: [3200, 4600, 6000] },
    { title: '복숭아 파티', moves: 26, colors: 6, seed: 1215,
      jelly: cells([[5, 1], [5, 2], [3, 6], [4, 6]]),
      goals: [{ type: 'jelly' }, { type: 'collect', color: 5, n: 16 }],
      star: [2800, 4200, 5600] },
    { title: '초콜릿 문지기', moves: 26, colors: 6, seed: 1216,
      jelly: rect(2, 2, 3, 5), choco: [[2, 1], [3, 6], [4, 1], [4, 6]],
      goals: [{ type: 'jelly' }, { type: 'score', n: 3200 }], star: [3200, 4600, 6000] },
    { title: '초콜릿 골목', moves: 26, colors: 6, seed: 1217,
      choco: [[0, 2], [0, 5], [3, 1], [3, 6], [5, 3], [5, 4]],
      goals: [{ type: 'collect', color: 1, n: 15 }, { type: 'collect', color: 4, n: 15 }],
      star: [3000, 4400, 5800] },
    { title: '젤리 정원사', moves: 27, colors: 6, seed: 1218,
      jelly: rect(3, 1, 4, 6), goals: [{ type: 'jelly' }, { type: 'score', n: 3400 }],
      star: [3400, 4800, 6200] },
    { title: '별빛 젤리', moves: 26, colors: 6, seed: 1219,
      jelly: diamond(2, 2, 4, 4),
      goals: [{ type: 'jelly' }, { type: 'collect', color: 0, n: 14 }, { type: 'collect', color: 2, n: 14 }],
      star: [3200, 4600, 6000] },
    { title: '큰 성적표', moves: 26, colors: 6, seed: 1220,
      jelly: rect(2, 3, 4, 4), goals: [{ type: 'jelly' }, { type: 'score', n: 4600 }],
      star: [4600, 6000, 7400] },

    /* ---- 21~30 : 후반. 넓은 젤리 + 초콜릿 + 복합 목표 ---- */
    { title: '초콜릿 베이커리', moves: 27, colors: 6, seed: 1221,
      jelly: rect(2, 1, 3, 6), choco: [[1, 0], [4, 7], [6, 2], [6, 5]],
      goals: [{ type: 'jelly' }, { type: 'score', n: 3600 }], star: [3600, 5000, 6400] },
    { title: '딸기와 초코', moves: 26, colors: 6, seed: 1222,
      jelly: cells([[1, 1], [1, 6], [6, 1], [6, 6], [3, 3], [4, 4]]),
      goals: [{ type: 'collect', color: 0, n: 18 }, { type: 'collect', color: 4, n: 18 },
              { type: 'score', n: 3800 }], star: [3800, 5200, 6600] },
    { title: '넓은 젤리 밭', moves: 27, colors: 6, seed: 1223,
      jelly: ring(1, 1, 5, 6), choco: [[3, 0], [3, 7], [0, 3], [0, 4]],
      goals: [{ type: 'jelly' }, { type: 'score', n: 3800 }], star: [3800, 5200, 6600] },
    { title: '초콜릿 미로', moves: 26, colors: 6, seed: 1224,
      choco: [[1, 2], [1, 5], [3, 3], [3, 4], [5, 1], [5, 6], [6, 3], [6, 4]],
      goals: [{ type: 'score', n: 5600 }], star: [5600, 7000, 8400] },
    { title: '젤리 대소동', moves: 28, colors: 6, seed: 1225,
      jelly: rect(1, 2, 5, 5), goals: [{ type: 'jelly' }], star: [3600, 5200, 6800] },
    { title: '삼색 젤리', moves: 26, colors: 6, seed: 1226,
      jelly: cells([[1, 3], [1, 4], [2, 2], [2, 5], [5, 2], [5, 5], [6, 3], [6, 4]]),
      goals: [{ type: 'jelly' }, { type: 'collect', color: 1, n: 14 },
              { type: 'collect', color: 3, n: 14 }, { type: 'collect', color: 5, n: 14 }],
      star: [3600, 5000, 6400] },
    { title: '초콜릿 성벽', moves: 26, colors: 6, seed: 1227,
      jelly: rect(2, 2, 4, 5), choco: [[2, 1], [3, 1], [4, 1], [2, 6], [3, 6], [4, 6]],
      goals: [{ type: 'jelly' }, { type: 'score', n: 4000 }], star: [4000, 5400, 6800] },
    { title: '달콤한 시험', moves: 25, colors: 6, seed: 1228,
      jelly: rect(2, 3, 4, 4, 2), goals: [{ type: 'jelly' }, { type: 'score', n: 6200 }],
      star: [6200, 7600, 9000] },
    { title: '초콜릿 대장', moves: 27, colors: 6, seed: 1229,
      jelly: rect(1, 2, 6, 5), choco: [[0, 1], [0, 6], [3, 0], [3, 7], [6, 1], [6, 6], [7, 3], [7, 4]],
      goals: [{ type: 'jelly' }], star: [4200, 5800, 7400] },
    { title: '스위트 피날레', moves: 26, colors: 6, seed: 1230,
      jelly: rect(1, 1, 6, 6), choco: [[0, 0], [0, 7], [7, 0], [7, 7], [3, 0], [3, 7], [0, 3], [0, 4], [7, 3], [7, 4]],
      goals: [{ type: 'jelly' }, { type: 'collect', color: 0, n: 14 },
              { type: 'collect', color: 3, n: 14 }, { type: 'collect', color: 5, n: 14 }],
      star: [4600, 6200, 8000] }
  ];

  var ENDLESS = {
    title: '무한 달콤 챌린지', moves: 25, colors: 6, seed: 7777,
    goals: [], star: [0, 3000, 6000], endless: true
  };

  function stageDef(no) {
    if (no === 'endless') return JSON.parse(JSON.stringify(ENDLESS));
    return JSON.parse(JSON.stringify(STAGES[no - 1]));
  }

  /* --------------------------------------------------------------- 상태 */
  function key(r, c) { return r + ',' + c; }
  function parseKey(k) { var p = k.split(','); return [+p[0], +p[1]]; }

  function tile(r, c) { return { r: r, c: c }; }

  function newTile(state) {
    return { id: state.nextId++, color: state.rng.int(state.colors), sp: null };
  }

  function emptyGrid(v) {
    var g = [], r, c;
    for (r = 0; r < H; r++) { g.push([]); for (c = 0; c < W; c++) g[r].push(v); }
    return g;
  }

  function newGame(opts) {
    opts = opts || {};
    var def = opts.def || stageDef(opts.stage || 1);
    var state = {
      mode: def.endless ? 'endless' : 'stage',
      stageNo: opts.stage || 1,
      title: def.title,
      W: W, H: H,
      colors: def.colors,
      moves: def.moves, movesMax: def.moves,
      score: 0, status: 'play',
      comboMax: 0,
      nextId: 1,
      goals: (def.goals || []).map(function (g) { return { type: g.type, color: g.color, n: g.n, got: 0 }; }),
      collected: {},
      chocoCleared: 0,
      jellyTotal: 0, jellyLeft: 0,
      star: def.star || [0, 0, 0],
      movesPlayed: 0, earnedTier: 0,
      rng: rng(opts.seed || def.seed),
      board: emptyGrid(null),
      choco: emptyGrid(0),
      jelly: emptyGrid(0)
    };
    var i;
    for (i = 0; i < COLORS.length; i++) state.collected[i] = 0;

    (def.jelly || []).forEach(function (j) {
      var r = j[0], c = j[1], l = j[2] || 1;
      if (state.choco[r][c]) return;
      state.jelly[r][c] = l;
    });
    (def.choco || []).forEach(function (p) {
      state.choco[p[0]][p[1]] = 1;
      state.jelly[p[0]][p[1]] = 0;
    });
    for (var r = 0; r < H; r++) for (var c = 0; c < W; c++) state.jellyTotal += state.jelly[r][c];
    state.jellyLeft = state.jellyTotal;

    fillBoard(state);
    return state;
  }

  function fillBoard(state) {
    for (var attempt = 0; attempt < 120; attempt++) {
      for (var r = 0; r < H; r++) for (var c = 0; c < W; c++) state.board[r][c] = null;
      for (r = 0; r < H; r++) {
        for (var c = 0; c < W; c++) {
          if (state.choco[r][c]) continue;
          var banned = {};
          if (c >= 2 && state.board[r][c - 1] && state.board[r][c - 2] &&
              state.board[r][c - 1].color === state.board[r][c - 2].color &&
              state.board[r][c - 1].color >= 0) {
            banned[state.board[r][c - 1].color] = 1;
          }
          if (r >= 2 && state.board[r - 1][c] && state.board[r - 2][c] &&
              state.board[r - 1][c].color === state.board[r - 2][c].color &&
              state.board[r - 1][c].color >= 0) {
            banned[state.board[r - 1][c].color] = 1;
          }
          var pool = [];
          for (var k = 0; k < state.colors; k++) if (!banned[k]) pool.push(k);
          state.board[r][c] = { id: state.nextId++, color: pool[state.rng.int(pool.length)], sp: null };
        }
      }
      if (!findGroups(state.board).length && findHint(state)) return true;
    }
    return false;
  }

  /* ------------------------------------------------------------- 매치 탐색 */
  function findGroups(board) {
    var runs = [], r, c;
    for (r = 0; r < H; r++) {
      c = 0;
      while (c < W) {
        var t = board[r][c];
        if (!t || t.color < 0) { c++; continue; }
        var end = c + 1;
        while (end < W && board[r][end] && board[r][end].color === t.color) end++;
        if (end - c >= 3) {
          var cellsH = [];
          for (var x = c; x < end; x++) cellsH.push([r, x]);
          runs.push({ dir: 'h', color: t.color, cells: cellsH, len: end - c });
        }
        c = end;
      }
    }
    for (c = 0; c < W; c++) {
      r = 0;
      while (r < H) {
        var t2 = board[r][c];
        if (!t2 || t2.color < 0) { r++; continue; }
        var end2 = r + 1;
        while (end2 < H && board[end2][c] && board[end2][c].color === t2.color) end2++;
        if (end2 - r >= 3) {
          var cellsV = [];
          for (var y = r; y < end2; y++) cellsV.push([y, c]);
          runs.push({ dir: 'v', color: t2.color, cells: cellsV, len: end2 - r });
        }
        r = end2;
      }
    }
    if (!runs.length) return [];

    var groups = [], used = [];
    for (var i = 0; i < runs.length; i++) {
      if (used[i]) continue;
      var g = { cells: {}, runs: [], color: runs[i].color };
      var stack = [i];
      used[i] = true;
      while (stack.length) {
        var ri = stack.pop();
        g.runs.push(runs[ri]);
        runs[ri].cells.forEach(function (p) {
          g.cells[key(p[0], p[1])] = 1;
        });
        for (var j = 0; j < runs.length; j++) {
          if (used[j] || runs[j].color !== runs[ri].color) continue;
          if (runs[j].cells.some(function (p) { return g.cells[key(p[0], p[1])]; })) {
            used[j] = true;
            stack.push(j);
          }
        }
      }
      g.cells = Object.keys(g.cells);
      if (g.cells.length >= 3) groups.push(g);
    }
    groups.sort(function (a, b) { return a.cells[0] < b.cells[0] ? -1 : 1; });
    return groups;
  }

  function classify(group) {
    var maxLen = 0, hasH = false, hasV = false, longest = null;
    group.runs.forEach(function (run) {
      if (run.len > maxLen) { maxLen = run.len; longest = run; }
      if (run.dir === 'h') hasH = true; else hasV = true;
    });
    if (maxLen >= 5) return SP.rainbow;
    if (hasH && hasV && group.cells.length >= 5) return SP.bomb;
    if (maxLen === 4) return longest.dir === 'h' ? SP.stripeH : SP.stripeV;
    return null;
  }

  function groupAnchor(group, swap) {
    if (swap) {
      for (var i = 0; i < swap.length; i++) {
        if (group.cells.indexOf(key(swap[i][0], swap[i][1])) >= 0) return swap[i];
      }
    }
    var hRun = null, vRun = null, longest = group.runs[0];
    group.runs.forEach(function (run) {
      if (run.dir === 'h') hRun = run; else vRun = run;
      if (run.len > longest.len) longest = run;
    });
    if (hRun && vRun) {
      for (var a = 0; a < hRun.cells.length; a++) {
        for (var b = 0; b < vRun.cells.length; b++) {
          if (hRun.cells[a][0] === vRun.cells[b][0] && hRun.cells[a][1] === vRun.cells[b][1]) {
            return hRun.cells[a];
          }
        }
      }
    }
    return longest.cells[Math.floor(longest.cells.length / 2)];
  }

  function tileAt(board, r, c) {
    if (r < 0 || c < 0 || r >= H || c >= W) return null;
    return board[r][c];
  }

  function hasMatchAt(board, r, c) {
    var t = board[r][c];
    if (!t || t.color < 0) return false;
    var cnt = 1, x;
    for (x = c - 1; x >= 0 && board[r][x] && board[r][x].color === t.color; x--) cnt++;
    for (x = c + 1; x < W && board[r][x] && board[r][x].color === t.color; x++) cnt++;
    if (cnt >= 3) return true;
    cnt = 1;
    for (x = r - 1; x >= 0 && board[x][c] && board[x][c].color === t.color; x--) cnt++;
    for (x = r + 1; x < H && board[x][c] && board[x][c].color === t.color; x++) cnt++;
    return cnt >= 3;
  }

  function adjacent(a, b) {
    return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;
  }

  function findHint(state) {
    var board = state.board;
    for (var r = 0; r < H; r++) {
      for (var c = 0; c < W; c++) {
        var t = board[r][c];
        if (!t) continue;
        var pairs = [];
        if (c + 1 < W && board[r][c + 1]) pairs.push([r, c + 1]);
        if (r + 1 < H && board[r + 1][c]) pairs.push([r + 1, c]);
        for (var i = 0; i < pairs.length; i++) {
          var q = pairs[i];
          var o = board[q[0]][q[1]];
          if (t.sp === SP.rainbow || o.sp === SP.rainbow) return { a: [r, c], b: q };
          if (t.sp && o.sp) return { a: [r, c], b: q };
          board[r][c] = o; board[q[0]][q[1]] = t;
          var ok = hasMatchAt(board, r, c) || hasMatchAt(board, q[0], q[1]);
          board[r][c] = t; board[q[0]][q[1]] = o;
          if (ok) return { a: [r, c], b: q };
        }
      }
    }
    return null;
  }

  function hasValidMove(state) { return !!findHint(state); }

  /* --------------------------------------------------------- 제거·폭발 계산 */
  function blastCells(state, k, sp, rainbowColor) {
    var p = parseKey(k), r = p[0], c = p[1], out = [], i, j;
    if (sp === SP.stripeH) {
      for (i = 0; i < W; i++) out.push(key(r, i));
    } else if (sp === SP.stripeV) {
      for (i = 0; i < H; i++) out.push(key(i, c));
    } else if (sp === SP.bomb) {
      for (i = r - 1; i <= r + 1; i++) for (j = c - 1; j <= c + 1; j++) {
        if (i >= 0 && j >= 0 && i < H && j < W) out.push(key(i, j));
      }
    } else if (sp === SP.rainbow) {
      var target = rainbowColor;
      if (target === null || target === undefined || target < 0) target = dominantColor(state);
      for (i = 0; i < H; i++) for (j = 0; j < W; j++) {
        var t = state.board[i][j];
        if (t && t.color === target) out.push(key(i, j));
      }
      out.push(k);
    }
    return out;
  }

  function dominantColor(state) {
    var count = {}, best = -1, bestN = -1;
    for (var r = 0; r < H; r++) for (var c = 0; c < W; c++) {
      var t = state.board[r][c];
      if (!t || t.color < 0) continue;
      count[t.color] = (count[t.color] || 0) + 1;
    }
    for (var k in count) if (count[k] > bestN) { bestN = count[k]; best = +k; }
    return best;
  }

  function expand(state, seeds, opts) {
    opts = opts || {};
    var cleared = {}, effects = [], queue = [], state_board = state.board;

    function add(k) {
      if (cleared[k]) return;
      cleared[k] = 1;
      var p = parseKey(k);
      var t = tileAt(state_board, p[0], p[1]);
      if (t && t.sp) queue.push({ k: k, sp: t.sp });
    }
    seeds.forEach(add);
    var guard = 0;
    while (queue.length && guard++ < 900) {
      var cur = queue.shift();
      var p = parseKey(cur.k);
      var cells = blastCells(state, cur.k, cur.sp, opts.rainbowColor);
      effects.push({ r: p[0], c: p[1], kind: cur.sp, cells: cells.slice() });
      cells.forEach(add);
    }
    return { cleared: cleared, effects: effects };
  }

  function applyClear(state, cleared, combo) {
    var mult = 1 + 0.5 * (combo - 1);
    var base = 0, info = [], r, c, k;
    for (k in cleared) {
      var p = parseKey(k), t = state.board[p[0]][p[1]];
      r = p[0]; c = p[1];
      if (state.choco[r][c]) {
        state.choco[r][c] = 0;
        state.chocoCleared++;
        base += 40;
        info.push({ r: r, c: c, color: -1, sp: null, id: 'choco-' + k });
        continue;
      }
      if (!t) continue;
      base += 50 + (t.sp ? 100 : 0);
      if (t.color >= 0) state.collected[t.color] = (state.collected[t.color] || 0) + 1;
      info.push({ r: r, c: c, color: t.color, sp: t.sp, id: t.id });
      state.board[r][c] = null;
      if (state.jelly[r][c] > 0) {
        state.jelly[r][c]--;
        state.jellyLeft--;
        base += 30;
      }
    }
    // 초콜릿은 맞닿은 칸이 터지면 함께 부서진다
    var hits = {};
    for (k in cleared) {
      var q = parseKey(k);
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var rr = q[0] + d[0], cc = q[1] + d[1];
        if (rr >= 0 && cc >= 0 && rr < H && cc < W && state.choco[rr][cc]) hits[key(rr, cc)] = 1;
      });
    }
    for (k in hits) {
      var hp = parseKey(k);
      state.choco[hp[0]][hp[1]] = 0;
      state.chocoCleared++;
      base += 40;
      info.push({ r: hp[0], c: hp[1], color: -1, sp: null, id: 'choco-' + k });
    }
    var gained = Math.round(base * mult);
    state.score += gained;
    return { gained: gained, info: info };
  }

  function gravityAndRefill(state) {
    var b = state.board, ch = state.choco, c, r, k;
    for (c = 0; c < W; c++) {
      r = H - 1;
      while (r >= 0) {
        if (ch[r][c]) { r--; continue; }
        var k2 = r, rows = [];
        while (k2 >= 0 && !ch[k2][c]) { rows.push(k2); k2--; }
        var tiles = [];
        for (var i = 0; i < rows.length; i++) if (b[rows[i]][c]) tiles.push(b[rows[i]][c]);
        for (i = 0; i < rows.length; i++) b[rows[i]][c] = i < tiles.length ? tiles[i] : null;
        r = k2;
      }
    }
    var spawned = [];
    for (c = 0; c < W; c++) {
      for (r = 0; r < H; r++) {
        if (ch[r][c] || b[r][c]) continue;
        var t = newTile(state);
        b[r][c] = t;
        spawned.push({ r: r, c: c, id: t.id, color: t.color });
      }
    }
    return spawned;
  }

  function cloneTiles(board) {
    return board.map(function (row) {
      return row.map(function (t) { return t ? { id: t.id, color: t.color, sp: t.sp } : null; });
    });
  }

  function cloneGrid(g) { return g.map(function (row) { return row.slice(); }); }

  function makeFrame(state, extra) {
    var f = {
      tiles: cloneTiles(state.board),
      jelly: cloneGrid(state.jelly),
      choco: cloneGrid(state.choco),
      score: state.score,
      moves: state.moves,
      combo: extra.combo || 0,
      cleared: extra.cleared || [],
      created: extra.created || [],
      blasts: extra.blasts || [],
      spawned: extra.spawned || [],
      gained: extra.gained || 0,
      jellyLeft: state.jellyLeft,
      status: state.status
    };
    return f;
  }

  function progress(state) {
    var out = {};
    state.goals.forEach(function (g) {
      if (g.type === 'score') g.got = state.score;
      else if (g.type === 'collect') g.got = state.collected[g.color] || 0;
      else if (g.type === 'jelly') g.got = state.jellyTotal - state.jellyLeft;
    });
    return out;
  }

  function goalsMet(state) {
    if (state.mode === 'endless') return false;
    return state.goals.every(function (g) {
      if (g.type === 'score') return state.score >= g.n;
      if (g.type === 'collect') return (state.collected[g.color] || 0) >= g.n;
      if (g.type === 'jelly') return state.jellyLeft <= 0;
      return true;
    });
  }

  function moveStatus(state) {
    if (goalsMet(state)) state.status = 'won';
    else if (state.moves <= 0) state.status = 'lost';
    else state.status = 'play';
  }

  function starsFor(state) {
    var s = state.score, st = state.star || [0, 0, 0];
    var n = 1;
    if (s >= st[1]) n = 2;
    if (s >= st[2]) n = 3;
    return n;
  }

  /* ------------------------------------------------------------- 스왑 처리 */
  function resolveLoop(state, initialSeeds, firstRainbowColor) {
    var frames = [], combo = 0, seeds = initialSeeds, rainbowColor = firstRainbowColor, guard = 0;
    var swap = state._swap;

    while (guard++ < 40) {
      var clearedInfo = [], created = [], blasts = [];
      if (seeds && seeds.length) {
        combo++;
        var ex = expand(state, seeds, { rainbowColor: rainbowColor });
        var res = applyClear(state, ex.cleared, combo);
        clearedInfo = res.info;
        blasts = ex.effects;
        seeds = null;
        rainbowColor = null;
        var sp1 = gravityAndRefill(state);
        state.comboMax = Math.max(state.comboMax, combo);
        frames.push(makeFrame(state, {
          combo: combo, cleared: clearedInfo, blasts: blasts, spawned: sp1, gained: res.gained,
          created: []
        }));
        continue;
      }
      var groups = findGroups(state.board);
      if (!groups.length) break;
      combo++;
      var anchors = {}, allCells = [], creations = [];
      groups.forEach(function (g) {
        g.cells.forEach(function (k) {
          allCells.push(k);
        });
        var sp = classify(g);
        if (sp) {
          var an = groupAnchor(g, swap);
          var ak = key(an[0], an[1]);
          anchors[ak] = { sp: sp, color: g.color, r: an[0], c: an[1] };
          creations.push({ r: an[0], c: an[1], sp: sp, color: g.color });
        }
      });
      var ex2 = expand(state, allCells, {});
      Object.keys(anchors).forEach(function (k) { delete ex2.cleared[k]; });
      var res2 = applyClear(state, ex2.cleared, combo);
      Object.keys(anchors).forEach(function (k) {
        var a = anchors[k];
        var t = state.board[a.r][a.c];
        if (t) {
          t.sp = a.sp;
          t.color = a.sp === SP.rainbow ? -1 : a.color;
        } else {
          state.board[a.r][a.c] = { id: state.nextId++, color: a.sp === SP.rainbow ? -1 : a.color, sp: a.sp };
        }
      });
      state.comboMax = Math.max(state.comboMax, combo);
      swap = null;
      var sp2 = gravityAndRefill(state);
      frames.push(makeFrame(state, {
        combo: combo, cleared: res2.info.concat(ex2.clearedChoco || []), blasts: ex2.effects,
        spawned: sp2, gained: res2.gained, created: creations
      }));
    }
    state._swap = null;
    return frames;
  }

  function specialSwapSeeds(state, a, b) {
    var A = state.board[a[0]][a[1]], B = state.board[b[0]][b[1]];
    var seeds = [], p, r, c;
    if (!A || !B) return null;
    if (A.sp === SP.rainbow && B.sp === SP.rainbow) {
      for (r = 0; r < H; r++) for (c = 0; c < W; c++) if (state.board[r][c]) seeds.push(key(r, c));
      return { seeds: seeds, rainbowColor: null };
    }
    if (A.sp === SP.rainbow || B.sp === SP.rainbow) {
      var R = A.sp === SP.rainbow ? A : B;
      var O = A.sp === SP.rainbow ? B : A;
      var rp = A.sp === SP.rainbow ? a : b;
      if (!O.sp) {
        for (r = 0; r < H; r++) for (c = 0; c < W; c++) {
          var t = state.board[r][c];
          if (t && t.color === O.color) seeds.push(key(r, c));
        }
        seeds.push(key(rp[0], rp[1]));
        return { seeds: seeds, rainbowColor: O.color };
      }
      // 무지개 + 특수 : 그 색을 모두 특수로 바꾼 뒤 한꺼번에 터뜨린다
      for (r = 0; r < H; r++) for (c = 0; c < W; c++) {
        var t2 = state.board[r][c];
        if (t2 && t2.color === O.color) {
          t2.sp = O.sp;
          seeds.push(key(r, c));
        }
      }
      seeds.push(key(rp[0], rp[1]));
      return { seeds: seeds, rainbowColor: null };
    }
    // 특수 + 특수
    var bp = A.sp && B.sp ? b : b;
    if (A.sp === SP.bomb && B.sp === SP.bomb) {
      for (r = b[0] - 2; r <= b[0] + 2; r++) for (c = b[1] - 2; c <= b[1] + 2; c++) {
        if (r >= 0 && c >= 0 && r < H && c < W) seeds.push(key(r, c));
      }
    } else if ((A.sp === SP.bomb && B.sp === SP.stripeH) || (A.sp === SP.bomb && B.sp === SP.stripeV) ||
               (B.sp === SP.bomb && A.sp === SP.stripeH) || (B.sp === SP.bomb && A.sp === SP.stripeV)) {
      for (r = b[0] - 1; r <= b[0] + 1; r++) {
        if (r >= 0 && r < H) for (c = 0; c < W; c++) seeds.push(key(r, c));
      }
      for (c = b[1] - 1; c <= b[1] + 1; c++) {
        if (c >= 0 && c < W) for (r = 0; r < H; r++) seeds.push(key(r, c));
      }
    } else {
      for (c = 0; c < W; c++) seeds.push(key(a[0], c));
      for (r = 0; r < H; r++) seeds.push(key(r, b[1]));
    }
    seeds.push(key(a[0], a[1]), key(b[0], b[1]));
    return { seeds: seeds, rainbowColor: null };
  }

  function swapCells(board, a, b) {
    var t = board[a[0]][a[1]];
    board[a[0]][a[1]] = board[b[0]][b[1]];
    board[b[0]][b[1]] = t;
  }

  function applyMove(state, a, b) {
    if (state.status !== 'play') return { ok: false, reason: 'over' };
    if (!adjacent(a, b)) return { ok: false, reason: 'not-adjacent' };
    var A = state.board[a[0]][a[1]], B = state.board[b[0]][b[1]];
    if (!A || !B) return { ok: false, reason: 'blocked' };

    var rainbow = A.sp === SP.rainbow || B.sp === SP.rainbow;
    var bothSpecial = !!(A.sp && B.sp);

    if (!rainbow && !bothSpecial) {
      swapCells(state.board, a, b);
      if (!findGroups(state.board).length) {
        swapCells(state.board, a, b);
        return { ok: false, reason: 'no-match' };
      }
    }

    state.moves--;
    state.movesPlayed++;
    var beforeScore = state.score;
    var frames = [];
    state._swap = [a, b];
    if (rainbow || bothSpecial) {
      var plan = specialSwapSeeds(state, a, b);
      frames = resolveLoop(state, plan.seeds, plan.rainbowColor);
    } else {
      frames = resolveLoop(state, null, null);
    }
    state._swap = null;

    if (!hasValidMove(state)) {
      shuffleBoard(state);
      frames.push(makeFrame(state, { combo: 0, shuffle: true, cleared: [], created: [], spawned: [] }));
    }
    updateCounters(state);
    progress(state);
    moveStatus(state);
    frames.forEach(function (f) { f.status = state.status; f.goals = snapshotGoals(state); });
    return { ok: true, frames: frames, gained: state.score - beforeScore, state: state };
  }

  function updateCounters(state) {
    if (state.mode === 'endless') {
      var tier = Math.floor(state.score / 1000);
      if (tier > state.earnedTier) {
        state.moves += (tier - state.earnedTier);
        state.earnedTier = tier;
      }
      if (state.movesPlayed > 0 && state.movesPlayed % 8 === 0) {
        spawnJelly(state, 3);
      }
    }
  }

  function spawnJelly(state, count) {
    var spots = [];
    for (var r = 0; r < H; r++) for (var c = 0; c < W; c++) {
      if (!state.choco[r][c] && state.board[r][c] && state.jelly[r][c] === 0) spots.push([r, c]);
    }
    for (var i = 0; i < count && spots.length; i++) {
      var idx = state.rng.int(spots.length);
      var p = spots.splice(idx, 1)[0];
      state.jelly[p[0]][p[1]] = 1;
      state.jellyTotal++;
      state.jellyLeft++;
    }
  }

  function shuffleBoard(state) {
    var tiles = [];
    for (var r = 0; r < H; r++) for (var c = 0; c < W; c++) {
      if (state.board[r][c]) tiles.push(state.board[r][c]);
    }
    for (var attempt = 0; attempt < 250; attempt++) {
      var arr = tiles.slice();
      for (var i = arr.length - 1; i > 0; i--) {
        var j = state.rng.int(i + 1);
        var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
      }
      var idx = 0;
      for (r = 0; r < H; r++) for (c = 0; c < W; c++) {
        if (state.choco[r][c]) state.board[r][c] = null;
        else state.board[r][c] = arr[idx++];
      }
      if (!findGroups(state.board).length && hasValidMove(state)) return true;
    }
    // 극히 드문 실패 시: 매치가 생기지 않도록 다시 채운다
    return fillBoard(state);
  }

  function applyBooster(state, kind, cell) {
    if (state.status !== 'play') return { ok: false, reason: 'over' };
    if (kind === 'plus') {
      state.moves += 5;
      progress(state);
      return { ok: true, frames: [Object.assign(makeFrame(state, {}), { goals: snapshotGoals(state) })], toast: '이동 +5회!' };
    }
    if (kind === 'shuffle') {
      shuffleBoard(state);
      return { ok: true, frames: [Object.assign(makeFrame(state, { shuffle: true }), { goals: snapshotGoals(state) })], toast: '보드를 섞었어요!' };
    }
    if (kind === 'spoon') {
      if (!cell) return { ok: false, reason: 'no-cell' };
      var t = state.board[cell[0]][cell[1]];
      if (!t) return { ok: false, reason: 'blocked' };
      var seeds = [key(cell[0], cell[1])];
      if (t.sp === SP.rainbow) seeds = [key(cell[0], cell[1])];
      var frames = resolveLoop(state, seeds, t.color >= 0 ? t.color : null);
      if (!hasValidMove(state)) {
        shuffleBoard(state);
        frames.push(makeFrame(state, { combo: 0, shuffle: true }));
      }
      progress(state);
      moveStatus(state);
      frames.forEach(function (f) { f.status = state.status; f.goals = snapshotGoals(state); });
      return { ok: true, frames: frames };
    }
    return { ok: false, reason: 'unknown' };
  }

  function snapshotGoals(state) {
    return state.goals.map(function (g) {
      return { type: g.type, color: g.color, n: g.n, got: g.got };
    });
  }

  function snapshot(state) {
    return {
      mode: state.mode, stageNo: state.stageNo, moves: state.moves, movesMax: state.movesMax,
      score: state.score, status: state.status, comboMax: state.comboMax,
      board: cloneTiles(state.board), jelly: cloneGrid(state.jelly), choco: cloneGrid(state.choco),
      jellyLeft: state.jellyLeft, jellyTotal: state.jellyTotal,
      collected: JSON.parse(JSON.stringify(state.collected)),
      goals: snapshotGoals(state), chocoCleared: state.chocoCleared, star: state.star
    };
  }

  /* --------------------------------------------------------- 테스트용 합성 */
  function boardFromRows(rows) {
    var board = emptyGrid(null), choco = emptyGrid(0), jelly = emptyGrid(0);
    var legend = { R: 0, M: 1, L: 2, B: 3, C: 4, P: 5 };
    var id = 1;
    rows.forEach(function (line, r) {
      for (var c = 0; c < line.length; c++) {
        var ch = line[c];
        if (ch === '#') { choco[r][c] = 1; continue; }
        if (ch === '.') continue;
        board[r][c] = { id: id++, color: legend[ch], sp: null };
      }
    });
    return { board: board, choco: choco, jelly: jelly };
  }

  function stateFromRows(rows, opts) {
    opts = opts || {};
    var built = boardFromRows(rows);
    var state = {
      mode: 'stage', stageNo: opts.stageNo || 1, title: 'test',
      W: W, H: H, colors: 6, moves: opts.moves || 30, movesMax: opts.moves || 30,
      score: 0, status: 'play', comboMax: 0, nextId: 5000,
      goals: opts.goals || [], collected: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      chocoCleared: 0, jellyTotal: 0, jellyLeft: 0, star: [0, 0, 0],
      movesPlayed: 0, earnedTier: 0, rng: rng(opts.seed || 99),
      board: built.board, choco: built.choco, jelly: built.jelly
    };
    if (opts.jelly) {
      opts.jelly.forEach(function (p) {
        state.jelly[p[0]][p[1]] = p[2] || 1;
        state.jellyTotal += p[2] || 1;
      });
      state.jellyLeft = state.jellyTotal;
    }
    return state;
  }

  global.SweetCore = {
    W: W, H: H, COLORS: COLORS, SP: SP, STAGES: STAGES, ENDLESS: ENDLESS,
    rng: rng, newGame: newGame, stageDef: stageDef, fillBoard: fillBoard,
    findGroups: findGroups, classify: classify, findHint: findHint, hasValidMove: hasValidMove,
    applyMove: applyMove, applyBooster: applyBooster, shuffleBoard: shuffleBoard,
    goalsMet: goalsMet, progress: progress, starsFor: starsFor, snapshot: snapshot,
    snapshotGoals: snapshotGoals, stateFromRows: stateFromRows, boardFromRows: boardFromRows,
    gravityAndRefill: gravityAndRefill, expand: expand, applyClear: applyClear,
    key: key, parseKey: parseKey, adjacent: adjacent, specialSwapSeeds: specialSwapSeeds,
    spawnJelly: spawnJelly, cloneTiles: cloneTiles, cloneGrid: cloneGrid,
    makeFrame: makeFrame, moveStatus: moveStatus, dominantColor: dominantColor
  };
})(typeof window !== 'undefined' ? window : globalThis);
