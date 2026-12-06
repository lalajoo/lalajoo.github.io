/* 🔤 단어 휠 크로스 — 규칙 엔진 (DOM 없음)
   ========================================================================
   - WORD_DATA(단어 사전 + 40 스테이지)만 알면 보드 상태를 만들고,
     단어 제출 · 힌트 · 섞기 · 클리어 판정을 모두 여기서 처리한다.
   - 화면(game.js)과 검증(verify_game.py)이 같은 함수를 쓴다.
   ======================================================================== */
const WheelCore = (function () {
  'use strict';

  const DATA = (typeof WORD_DATA !== 'undefined') ? WORD_DATA
    : (typeof require === 'function' ? require('./stages.js') : null);
  const DICT = DATA.dict;
  const STAGES = DATA.stages;

  const MIN_WORD = 3;

  function cellKey(r, c) { return r + ',' + c; }

  /* 결정적 난수 (같은 씨앗 → 같은 결과) */
  function makeRng(seed) {
    let t = (seed >>> 0) || 1;
    return function () {
      t = (t + 0x6D2B79F5) >>> 0;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffleArray(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  /* letters 안의 글자만으로 word 를 만들 수 있는가 (개수 고려) */
  function formable(word, letters) {
    const pool = letters.slice();
    for (let i = 0; i < word.length; i++) {
      const at = pool.indexOf(word[i]);
      if (at < 0) return false;
      pool.splice(at, 1);
    }
    return true;
  }

  function stageCount() { return STAGES.length; }
  function getStage(i) { return STAGES[Math.max(0, Math.min(STAGES.length - 1, i | 0))]; }
  function meaning(word) { return DICT[word] || ''; }

  /* ---- 스테이지 상태 ---------------------------------------------------- */
  function newState(stageIndex, seed) {
    const idx = Math.max(0, Math.min(STAGES.length - 1, stageIndex | 0));
    const st = STAGES[idx];
    if (seed === undefined || seed === null) seed = idx * 7919 + 1301;
    const rng = makeRng(seed);

    const board = {};
    st.cells.forEach(function (tri) {
      board[cellKey(tri[0], tri[1])] = { r: tri[0], c: tri[1], ch: tri[2], filled: false };
    });

    const slots = st.slots.map(function (s) {
      const dr = s.d === 'h' ? 0 : 1;
      const dc = s.d === 'h' ? 1 : 0;
      const cells = [];
      for (let i = 0; i < s.w.length; i++) cells.push(cellKey(s.r + dr * i, s.c + dc * i));
      return { word: s.w, r: s.r, c: s.c, d: s.d, cells: cells, found: false };
    });

    const letters = st.letters.split('');
    const order = shuffleArray(letters.map(function (ch, i) { return i; }), rng)
      .map(function (i) { return letters[i]; });

    return {
      stage: idx,
      letters: letters,
      order: order,
      board: board,
      slots: slots,
      rows: st.rows,
      cols: st.cols,
      found: [],
      bonus: [],
      hintsUsed: 0,
      shuffles: 0,
      seed: seed,
      last: null
    };
  }

  /* ---- 제출 ------------------------------------------------------------- */
  function normalize(word) { return String(word || '').toLowerCase().replace(/[^a-z]/g, ''); }

  function submit(state, raw) {
    const word = normalize(raw);
    if (word.length < MIN_WORD) {
      state.last = { type: 'short', word: word };
      return { type: 'short', word: word };
    }
    if (!formable(word, state.letters)) {
      state.last = { type: 'invalid', word: word, reason: 'letters' };
      return { type: 'invalid', word: word, reason: 'letters' };
    }

    const found = state.slots.filter(function (s) { return s.word === word; })[0];
    if (found && !found.found) {
      found.found = true;
      found.cells.forEach(function (k) { state.board[k].filled = true; });
      state.found.push(word);
      const res = {
        type: 'board', word: word, meaning: meaning(word),
        slot: state.slots.indexOf(found), complete: isComplete(state)
      };
      state.last = res;
      return res;
    }
    if (found && found.found) {
      const res = { type: 'repeat', word: word, meaning: meaning(word) };
      state.last = res;
      return res;
    }
    if (!Object.prototype.hasOwnProperty.call(DICT, word)) {
      state.last = { type: 'invalid', word: word, reason: 'dict' };
      return { type: 'invalid', word: word, reason: 'dict' };
    }
    if (state.bonus.indexOf(word) >= 0) {
      const res = { type: 'repeat', word: word, meaning: meaning(word), bonus: true };
      state.last = res;
      return res;
    }
    state.bonus.push(word);
    const res = { type: 'bonus', word: word, meaning: meaning(word) };
    state.last = res;
    return res;
  }

  function isComplete(state) {
    return state.slots.every(function (s) { return s.found; });
  }

  function remaining(state) {
    return state.slots.filter(function (s) { return !s.found; }).map(function (s) { return s.word; });
  }

  function filledCount(state) {
    return Object.keys(state.board).filter(function (k) { return state.board[k].filled; }).length;
  }

  /* ---- 힌트 : 아직 비어 있는 칸 하나를 연다 ----------------------------- */
  function hint(state) {
    const empties = Object.keys(state.board)
      .filter(function (k) { return !state.board[k].filled; })
      .sort(function (a, b) {
        const A = state.board[a], B = state.board[b];
        return A.r - B.r || A.c - B.c;
      });
    if (!empties.length) return null;
    const rng = makeRng(state.seed + 977 * (state.hintsUsed + 1));
    const key = empties[Math.floor(rng() * empties.length)];
    const cell = state.board[key];
    cell.filled = true;
    state.hintsUsed += 1;
    const res = { key: key, r: cell.r, c: cell.c, ch: cell.ch };
    state.last = { type: 'hint', key: key };
    return res;
  }

  /* ---- 섞기 ------------------------------------------------------------- */
  function shuffle(state) {
    state.shuffles += 1;
    const rng = makeRng(state.seed + 613 * state.shuffles);
    shuffleArray(state.order, rng);
    /* 같은 순서가 나오면 한 번 더 */
    if (state.order.join('') === state.letters.join('')) shuffleArray(state.order, rng);
    return state.order.slice();
  }

  /* ---- 데일리 퍼즐 ------------------------------------------------------ */
  function dailyIndex(dateStr) {
    /* dateStr: 'YYYY-MM-DD' (없으면 오늘) */
    let y, m, d;
    if (dateStr) {
      const p = dateStr.split('-').map(Number);
      y = p[0]; m = p[1]; d = p[2];
    } else {
      const now = new Date();
      y = now.getFullYear(); m = now.getMonth() + 1; d = now.getDate();
    }
    const days = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
    return ((days % STAGES.length) + STAGES.length) % STAGES.length;
  }

  function todayKey(date) {
    const d = date || new Date();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + mm + '-' + dd;
  }

  /* ---- 사전(도감)용 : 이 스테이지에서 만들 수 있는 모든 단어 -------------- */
  function allWords(state) {
    const stage = STAGES[state.stage];
    const out = [];
    const seen = {};
    /* 보드 단어를 길이순으로 */
    state.slots.slice().sort(function (a, b) {
      return b.word.length - a.word.length || (a.word < b.word ? -1 : 1);
    }).forEach(function (s) {
      out.push({ word: s.word, meaning: meaning(s.word), board: true, found: s.found });
      seen[s.word] = true;
    });
    /* 사전에 있고 휠로 만들 수 있는 나머지 = 보너스 후보 */
    Object.keys(DICT).sort(function (a, b) {
      return b.length - a.length || (a < b ? -1 : 1);
    }).forEach(function (w) {
      if (seen[w]) return;
      if (!formable(w, stage.letters.split(''))) return;
      out.push({ word: w, meaning: DICT[w], board: false, found: state.bonus.indexOf(w) >= 0 });
    });
    return out;
  }

  return {
    DATA: DATA, DICT: DICT, STAGES: STAGES, MIN_WORD: MIN_WORD,
    stageCount: stageCount, getStage: getStage, meaning: meaning,
    newState: newState, submit: submit, hint: hint, shuffle: shuffle,
    isComplete: isComplete, remaining: remaining, filledCount: filledCount,
    formable: formable, dailyIndex: dailyIndex, todayKey: todayKey,
    allWords: allWords, makeRng: makeRng
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = WheelCore;
