/* =====================================================================
   지뢰찾기 탐험대 · MINESWEEPER QUEST — 순수 규칙 엔진
   외부 의존 없음. 브라우저(window.MSQ)와 검증 스크립트가 함께 쓴다.
   ===================================================================== */
(function (global) {
  'use strict';

  /* ---- 결정적 난수 (mulberry32) ---------------------------------- */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), 1 | t);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) | 0;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---- 이웃 칸 ---------------------------------------------------- */
  function neighborsOf(cols, rows, i) {
    const c = i % cols;
    const r = (i / cols) | 0;
    const out = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nc = c + dc;
        const nr = r + dr;
        if (nc >= 0 && nc < cols && nr >= 0 && nr < rows) out.push(nr * cols + nc);
      }
    }
    return out;
  }

  /* ---- 보드 생성 --------------------------------------------------
     첫 클릭 칸(firstIdx)과 그 주변 8칸에는 지뢰를 놓지 않는다.        */
  function buildBoard(cols, rows, mines, firstIdx, seed) {
    const n = cols * rows;
    const rnd = mulberry32(seed >>> 0);
    const banned = new Set([firstIdx]);
    for (const j of neighborsOf(cols, rows, firstIdx)) banned.add(j);

    const pool = [];
    for (let i = 0; i < n; i++) if (!banned.has(i)) pool.push(i);

    const mine = new Uint8Array(n);
    const num = new Int8Array(n);
    const place = Math.min(mines, pool.length);

    /* Fisher–Yates (파이썬 모델과 완전히 같은 수순) */
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = pool[i];
      pool[i] = pool[j];
      pool[j] = t;
    }
    for (let k = 0; k < place; k++) mine[pool[k]] = 1;

    for (let i = 0; i < n; i++) {
      if (mine[i]) { num[i] = -1; continue; }
      let cnt = 0;
      const nb = neighborsOf(cols, rows, i);
      for (let k = 0; k < nb.length; k++) if (mine[nb[k]]) cnt++;
      num[i] = cnt;
    }
    return { cols, rows, mines: place, mine, num, seed: seed >>> 0 };
  }

  /* ---- 상태 ------------------------------------------------------- */
  function createState(cols, rows, mines, seed) {
    const n = cols * rows;
    return {
      cols, rows, mines, seed: seed >>> 0, n,
      board: null,
      open: new Uint8Array(n),
      flag: new Uint8Array(n),
      started: false, over: false, won: false,
      openedCount: 0, flags: 0,
      firstIdx: -1,
      hintsUsed: 0
    };
  }

  function ensureBoard(state, firstIdx) {
    if (state.started) return state.board;
    state.firstIdx = firstIdx;
    state.board = buildBoard(state.cols, state.rows, state.mines, firstIdx, state.seed);
    state.started = true;
    return state.board;
  }

  /* ---- 열기(플러드필) --------------------------------------------- */
  function flood(state, start, opened) {
    const n = state.n;
    const stack = [start];
    while (stack.length) {
      const i = stack.pop();
      if (state.open[i] || state.flag[i]) continue;
      if (state.board.mine[i]) continue;
      state.open[i] = 1;
      state.openedCount++;
      opened.push(i);
      if (state.board.num[i] === 0) {
        const nb = neighborsOf(state.cols, state.rows, i);
        for (let k = 0; k < nb.length; k++) {
          const j = nb[k];
          if (!state.open[j] && !state.flag[j]) stack.push(j);
        }
      }
    }
    return opened;
  }

  function isWin(state) {
    return state.openedCount === state.n - state.board.mines;
  }

  function settle(state, opened, hitMine) {
    if (hitMine) {
      state.over = true;
      state.won = false;
      return { ok: true, type: 'mine', opened };
    }
    if (isWin(state)) {
      state.over = true;
      state.won = true;
      return { ok: true, type: 'win', opened };
    }
    return null;
  }

  /* ---- 파기 ------------------------------------------------------- */
  function reveal(state, i) {
    if (state.over) return { ok: false, type: 'over', opened: [] };
    if (i < 0 || i >= state.n) return { ok: false, type: 'out', opened: [] };
    if (state.flag[i]) return { ok: false, type: 'flagged', opened: [] };
    if (state.open[i]) return { ok: false, type: 'already', opened: [] };

    ensureBoard(state, i);
    const opened = [];
    if (state.board.mine[i]) {
      state.open[i] = 1;
      state.openedCount++;
      opened.push(i);
      state.over = true;
      state.won = false;
      return { ok: true, type: 'mine', opened };
    }
    flood(state, i, opened);
    return settle(state, opened, false) || { ok: true, type: 'open', opened };
  }

  /* ---- 깃발 ------------------------------------------------------- */
  function toggleFlag(state, i) {
    if (state.over) return { ok: false, type: 'over', on: false };
    if (i < 0 || i >= state.n) return { ok: false, type: 'out', on: false };
    if (state.open[i]) return { ok: false, type: 'open', on: false };
    state.flag[i] = state.flag[i] ? 0 : 1;
    state.flags += state.flag[i] ? 1 : -1;
    return { ok: true, type: 'flag', on: !!state.flag[i] };
  }

  /* ---- 코드(Chord) 오픈 ------------------------------------------- */
  function chordInfo(state, i) {
    if (!state.started || state.over) return null;
    if (!state.open[i]) return null;
    const num = state.board.num[i];
    if (num <= 0) return null;
    const nb = neighborsOf(state.cols, state.rows, i);
    let flags = 0;
    for (let k = 0; k < nb.length; k++) if (state.flag[nb[k]]) flags++;
    return { num, flags, ready: flags === num, neighbors: nb };
  }

  function chord(state, i) {
    const info = chordInfo(state, i);
    if (!info) return { ok: false, type: 'notnumber', opened: [] };
    if (!info.ready) return { ok: false, type: 'flags', opened: [], need: info.num, have: info.flags };

    const opened = [];
    let hitMine = false;
    for (let k = 0; k < info.neighbors.length; k++) {
      const j = info.neighbors[k];
      if (state.open[j] || state.flag[j]) continue;
      if (state.board.mine[j]) {
        state.open[j] = 1;
        state.openedCount++;
        opened.push(j);
        hitMine = true;
        break;
      }
      flood(state, j, opened);
    }
    return settle(state, opened, hitMine) || { ok: true, type: 'chord', opened };
  }

  /* ---- 힌트 -------------------------------------------------------
     kind: 'safe' → 아직 열리지 않은 안전 칸, 'mine' → 깃발 없는 지뢰 칸
     열린 칸과 맞닿은 후보를 우선해서 알려 준다.                       */
  function pickHint(state, kind, used) {
    if (!state.started) return -1;
    const rnd = mulberry32((state.seed ^ Math.imul(used + 1, 0x9E3779B1)) >>> 0);
    const near = [];
    const far = [];
    for (let i = 0; i < state.n; i++) {
      if (state.open[i]) continue;
      const mine = !!state.board.mine[i];
      if (kind === 'safe' && (mine || state.flag[i])) continue;
      if (kind === 'mine' && (!mine || state.flag[i])) continue;
      let touch = false;
      const nb = neighborsOf(state.cols, state.rows, i);
      for (let k = 0; k < nb.length; k++) if (state.open[nb[k]]) { touch = true; break; }
      (touch ? near : far).push(i);
    }
    const list = near.length ? near : far;
    if (!list.length) return -1;
    return list[Math.floor(rnd() * list.length)];
  }

  /* ---- 기록용 스냅샷 ---------------------------------------------- */
  function boardSnapshot(cols, rows, mines, firstIdx, seed) {
    const b = buildBoard(cols, rows, mines, firstIdx, seed);
    return { mine: Array.from(b.mine), num: Array.from(b.num), mines: b.mines };
  }

  function snapshot(state) {
    return {
      cols: state.cols, rows: state.rows, mines: state.mines, seed: state.seed,
      started: state.started, over: state.over, won: state.won,
      openedCount: state.openedCount, flags: state.flags, firstIdx: state.firstIdx,
      open: Array.from(state.open), flag: Array.from(state.flag),
      num: state.board ? Array.from(state.board.num) : null,
      mine: state.board ? Array.from(state.board.mine) : null
    };
  }

  const MSQ = {
    mulberry32, neighborsOf, buildBoard, createState, reveal, toggleFlag,
    chord, chordInfo, pickHint, isWin, boardSnapshot, snapshot
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = MSQ;
  global.MSQ = MSQ;
})(typeof window !== 'undefined' ? window : globalThis);
