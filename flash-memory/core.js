/* ============================================================================
   플래시 메모리 듀오 · FLASH MEMORY DUO — 규칙 상태 머신
   ---------------------------------------------------------------------------
   DOM 을 전혀 모르는 순수 함수 모음. game.js 가 이 상태를 그리기만 한다.
   난수는 mulberry32 상태 정수 하나(state.rng)만 들고 있어서,
   같은 시드·같은 입력이면 언제나 완전히 같은 판이 된다(검증용).
   시간 단위는 모두 '초'.
   ========================================================================== */
(function (global) {
  'use strict';

  /* 카드 그림 32종 (과일 · 동물 · 우주 · 디저트 · 자연) */
  var SYMBOLS = [
    'apple', 'orange', 'grape', 'watermelon', 'strawberry', 'lemon', 'cherry',
    'cat', 'bear', 'rabbit', 'panda', 'fox', 'frog', 'penguin',
    'rocket', 'star', 'planet', 'moon', 'ufo', 'comet',
    'icecream', 'donut', 'cake', 'cookie', 'cupcake', 'macaron',
    'tree', 'flower', 'mushroom', 'rainbow', 'cloud', 'leaf'
  ];

  var TUNING = {
    version: 1,
    saveKey: 'flash.memory.duo.v1',
    revealSec: 0.65,        // 오답 두 장을 보여 주는 시간
    peekSec: 1.0,           // 미리보기(힌트) 1초
    startHints: 3,
    maxHints: 5,
    hintEvery: 5,           // 5 스테이지마다 힌트 +1
    pairScore: 100,
    goldScore: 300,         // 황금 카드 짝 기본 점수
    goldTime: 2,            // 황금 짝 +2초
    comboStep: 0.3,
    comboCap: 4,
    feverAt: 3,             // 3콤보부터 피버
    feverMul: 1.25,
    clearTimeMul: 10,       // 남은 시간 × 10 = 클리어 보너스
    perfectBonus: 500,      // 한 번도 안 틀리고 클리어
    stageCount: 30,
    goldFrom: 8,            // STAGE 8부터 황금 카드
    shuffleFrom: 12,        // STAGE 12부터 자리 섞기
    shuffleEvery: 3,        // 3짝마다 한 번
    shuffleSwaps: 3,
    attack: { start: 62, add: 8, max: 80, scoreMul: 8 },
    levels: [
      { upto: 2,  cols: 2, rows: 2, flash: 3.2, limit: 0 },
      { upto: 5,  cols: 3, rows: 4, flash: 3.0, limit: 0 },
      { upto: 10, cols: 4, rows: 4, flash: 2.8, limit: null },
      { upto: 18, cols: 4, rows: 5, flash: 2.6, limit: null },
      { upto: 30, cols: 4, rows: 6, flash: 2.4, limit: null }
    ]
  };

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

  /* ---------------- 모드 설정 ---------------- */
  function stageConfig(n) {
    n = Math.max(1, Math.min(TUNING.stageCount, Math.floor(n)));
    var lv = TUNING.levels[TUNING.levels.length - 1];
    for (var i = 0; i < TUNING.levels.length; i++) {
      if (n <= TUNING.levels[i].upto) { lv = TUNING.levels[i]; break; }
    }
    var pairs = (lv.cols * lv.rows) / 2;
    var limit = lv.limit === 0 ? 0 : Math.round(lv.flash + pairs * 6 + 10);
    return {
      stage: n, cols: lv.cols, rows: lv.rows, pairs: pairs,
      flash: lv.flash, limit: limit,
      gold: n >= TUNING.goldFrom,
      shuffleEvery: n >= TUNING.shuffleFrom ? TUNING.shuffleEvery : 0
    };
  }

  function attackConfig(round) {
    var cols, rows, flash;
    if (round <= 2) { cols = 3; rows = 4; flash = 2.8; }
    else if (round <= 4) { cols = 4; rows = 4; flash = 2.6; }
    else if (round <= 7) { cols = 4; rows = 5; flash = 2.4; }
    else { cols = 4; rows = 6; flash = 2.2; }
    return {
      cols: cols, rows: rows, pairs: (cols * rows) / 2,
      flash: flash, limit: 0,
      gold: round >= 3,
      shuffleEvery: round >= 5 ? TUNING.shuffleEvery : 0
    };
  }

  /* ---------------- 한 라운드(판) 세팅 ---------------- */
  function setupRound(s, cfg) {
    s.cols = cfg.cols;
    s.rows = cfg.rows;
    s.limit = cfg.limit || 0;
    s.timed = s.limit > 0;
    s.time = s.limit;
    s.flashTotal = cfg.flash;
    s.flashLeft = cfg.flash;
    s.phase = 'flash';
    s.picked = [];
    s.revealLeft = 0;
    s.peekLeft = 0;
    s.pairsLeft = cfg.pairs;
    s.roundMatches = 0;
    s.roundMisses = 0;
    s.roundPerfect = true;
    s.shuffleEvery = cfg.shuffleEvery || 0;

    var pool = [];
    for (var i = 0; i < SYMBOLS.length; i++) pool.push(i);
    shuffleInPlace(pool, s);
    var syms = pool.slice(0, cfg.pairs);
    var goldenPair = cfg.gold ? Math.floor(rngNext(s) * cfg.pairs) : -1;

    var cards = [];
    var order = [];
    for (var p = 0; p < cfg.pairs; p++) {
      for (var k = 0; k < 2; k++) {
        var id = p * 2 + k;
        cards.push({ id: id, sym: SYMBOLS[syms[p]], pair: p, golden: p === goldenPair, state: 0 });
        order.push(id);
      }
    }
    shuffleInPlace(order, s);
    s.cards = cards;
    s.order = order;
    s.goldenPair = goldenPair;
    s.gotGold = false;
  }

  function newRun(opts) {
    opts = opts || {};
    var mode = opts.mode === 'attack' ? 'attack' : 'stage';
    var s = {
      mode: mode,
      stage: Math.max(1, Math.min(TUNING.stageCount, opts.stage || 1)),
      round: 1,
      phase: 'flash',
      rng: (opts.seed >>> 0) || 1,
      cols: 0, rows: 0, cards: [], order: [], picked: [],
      flashLeft: 0, flashTotal: 0, revealLeft: 0, peekLeft: 0,
      limit: 0, timed: false, time: 0,
      score: 0, combo: 0, maxCombo: 0,
      moves: 0, matches: 0, misses: 0, pairsLeft: 0,
      hintsLeft: opts.hintsLeft == null ? TUNING.startHints : opts.hintsLeft,
      hintUsed: 0, hintAward: 0,
      goldenPair: -1, gotGold: false, shuffles: 0, clears: 0,
      perfect: true, clear: false, done: false,
      timeBonus: 0, perfectBonus: 0,
      fever: false, lastGain: 0, lastBonus: 0
    };
    if (mode === 'stage') {
      setupRound(s, stageConfig(s.stage));
    } else {
      setupRound(s, attackConfig(1));
      s.timed = true;
      s.limit = 0;
      s.time = TUNING.attack.start;
    }
    return s;
  }

  /* ---------------- 점수 ---------------- */
  function multOf(combo) {
    var m = 1 + TUNING.comboStep * (combo - 1);
    if (m > TUNING.comboCap) m = TUNING.comboCap;
    if (combo >= TUNING.feverAt) m = m * TUNING.feverMul;
    return m;
  }

  function gainFor(combo, golden) {
    var base = golden ? TUNING.goldScore : TUNING.pairScore;
    return Math.round(base * multOf(combo));
  }

  /* ---------------- 시간 진행 ---------------- */
  function step(s, dt) {
    if (!(dt > 0)) return s.phase;
    if (s.done) return s.phase;

    if (s.phase === 'flash') {
      s.flashLeft -= dt;
      if (s.flashLeft <= 1e-9) { s.flashLeft = 0; s.phase = 'play'; }
      return s.phase;
    }
    if (s.phase === 'peek') {
      s.peekLeft -= dt;
      if (s.peekLeft <= 1e-9) { s.peekLeft = 0; s.phase = 'play'; }
      return s.phase;
    }
    if (s.phase === 'reveal') {
      s.revealLeft -= dt;
      if (s.revealLeft <= 1e-9) {
        s.revealLeft = 0;
        for (var i = 0; i < s.picked.length; i++) {
          var c = s.cards[s.order[s.picked[i]]];
          if (c.state === 1) c.state = 0;
        }
        s.picked = [];
        s.phase = 'play';
      }
      return s.phase;
    }
    if (s.phase === 'play') {
      if (s.timed) {
        s.time -= dt;
        if (s.time <= 1e-9) { s.time = 0; endRun(s, false); }
      }
      return s.phase;
    }
    return s.phase;
  }

  /* ---------------- 입력 ---------------- */
  function tap(s, pos) {
    if (s.done) return 'done';
    if (s.phase !== 'play') return 'blocked';
    if (!(pos >= 0 && pos < s.order.length) || Math.floor(pos) !== pos) return 'bad';
    var card = s.cards[s.order[pos]];
    if (card.state !== 0) return 'ignored';

    if (s.picked.length === 0) {
      card.state = 1;
      s.picked = [pos];
      return 'pick';
    }

    card.state = 1;
    var first = s.cards[s.order[s.picked[0]]];
    s.moves += 1;

    if (first.pair === card.pair) {
      return matchPair(s, first, card);
    }
    return missPair(s, pos);
  }

  function matchPair(s, a, b) {
    a.state = 2;
    b.state = 2;
    s.picked = [];
    s.matches += 1;
    s.roundMatches += 1;
    s.pairsLeft -= 1;
    s.combo += 1;
    if (s.combo > s.maxCombo) s.maxCombo = s.combo;
    s.fever = s.combo >= TUNING.feverAt;

    var gain = gainFor(s.combo, a.golden);
    s.score += gain;
    s.lastGain = gain;

    if (a.golden) {
      s.gotGold = true;
      if (s.timed) s.time += TUNING.goldTime;
    }

    if (s.pairsLeft <= 0) return clearRound(s);

    if (s.shuffleEvery > 0 && s.roundMatches % s.shuffleEvery === 0) {
      shuffleBoard(s);
      return 'match+shuffle';
    }
    return 'match';
  }

  function missPair(s, pos) {
    s.picked = [s.picked[0], pos];
    s.misses += 1;
    s.roundMisses += 1;
    s.roundPerfect = false;
    s.perfect = false;
    s.combo = 0;
    s.fever = false;
    s.phase = 'reveal';
    s.revealLeft = TUNING.revealSec;
    return 'miss';
  }

  /* 남은(뒤집힌) 카드끼리 자리만 서로 바꾼다 */
  function shuffleBoard(s) {
    var slots = [];
    for (var i = 0; i < s.order.length; i++) {
      if (s.cards[s.order[i]].state === 0) slots.push(i);
    }
    if (slots.length < 4) return 0;
    for (var k = 0; k < TUNING.shuffleSwaps; k++) {
      var i1 = Math.floor(rngNext(s) * slots.length);
      var i2 = Math.floor(rngNext(s) * slots.length);
      if (i1 === i2) continue;
      var p1 = slots[i1], p2 = slots[i2];
      var t = s.order[p1]; s.order[p1] = s.order[p2]; s.order[p2] = t;
      var ts = slots[i1]; slots[i1] = slots[i2]; slots[i2] = ts;
    }
    s.shuffles += 1;
    return 1;
  }

  /* ---------------- 힌트(미리보기) ---------------- */
  function useHint(s) {
    if (s.done) return 'done';
    if (s.phase !== 'play') return 'blocked';
    if (s.hintsLeft <= 0) return 'none';
    s.hintsLeft -= 1;
    s.hintUsed += 1;
    s.phase = 'peek';
    s.peekLeft = TUNING.peekSec;
    return 'peek';
  }

  /* ---------------- 라운드/런 종료 ---------------- */
  function clearRound(s) {
    var i;
    if (s.mode === 'attack') {
      var bonus = Math.round(s.time * TUNING.attack.scoreMul);
      s.score += bonus;
      s.lastBonus = bonus;
      s.timeBonus = bonus;
      s.clears += 1;
      var keepTime = Math.min(TUNING.attack.max, s.time + TUNING.attack.add);
      s.round += 1;
      setupRound(s, attackConfig(s.round));
      s.timed = true;
      s.limit = 0;
      s.time = keepTime;
      return 'round';
    }
    var tBonus = s.timed ? Math.round(s.time * TUNING.clearTimeMul) : 0;
    var pBonus = s.perfect ? TUNING.perfectBonus : 0;
    s.timeBonus = tBonus;
    s.perfectBonus = pBonus;
    s.score += tBonus + pBonus;
    s.clears += 1;
    s.hintAward = (s.stage % TUNING.hintEvery === 0) ? 1 : 0;
    endRun(s, true);
    return 'clear';
  }

  function endRun(s, clear) {
    s.done = true;
    s.clear = !!clear;
    s.phase = 'done';
  }

  /* ---------------- 저장 데이터 ---------------- */
  function newSave() {
    return {
      v: TUNING.version,
      hints: TUNING.startHints,
      stage: 1,          // 다음에 이어 할 스테이지
      bestStage: 0,      // 클리어한 가장 높은 스테이지
      bestScore: 0,
      bestCombo: 0,
      attackBest: 0,
      attackRoundBest: 0,
      played: 0,
      scores: {},
      muted: false,
      allClear: false
    };
  }

  function normalizeSave(raw) {
    var base = newSave();
    if (!raw || typeof raw !== 'object') return base;
    function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
    base.hints = Math.max(0, Math.min(TUNING.maxHints, Math.floor(num(raw.hints, TUNING.startHints))));
    base.stage = Math.max(1, Math.min(TUNING.stageCount, Math.floor(num(raw.stage, 1))));
    base.bestStage = Math.max(0, Math.min(TUNING.stageCount, Math.floor(num(raw.bestStage, 0))));
    base.bestScore = Math.max(0, Math.floor(num(raw.bestScore, 0)));
    base.bestCombo = Math.max(0, Math.floor(num(raw.bestCombo, 0)));
    base.attackBest = Math.max(0, Math.floor(num(raw.attackBest, 0)));
    base.attackRoundBest = Math.max(0, Math.floor(num(raw.attackRoundBest, 0)));
    base.played = Math.max(0, Math.floor(num(raw.played, 0)));
    base.muted = !!raw.muted;
    base.allClear = !!raw.allClear;
    if (raw.scores && typeof raw.scores === 'object') {
      for (var k in raw.scores) {
        if (!Object.prototype.hasOwnProperty.call(raw.scores, k)) continue;
        if (!/^[0-9]+$/.test(k)) continue;
        var nk = parseInt(k, 10);
        if (nk < 1 || nk > TUNING.stageCount) continue;
        var v = Math.floor(num(raw.scores[k], 0));
        if (v > 0) base.scores[String(nk)] = v;
      }
    }
    return base;
  }

  /* 결과를 저장 데이터에 반영하고 무엇이 바뀌었는지 돌려준다 */
  function settle(save, run) {
    if (!save || !run) return null;
    var out = { clear: !!run.clear, record: false, attackRecord: false,
                hint: 0, nextStage: save.stage, stageRecord: false };
    save.played += 1;
    if (run.maxCombo > save.bestCombo) save.bestCombo = run.maxCombo;

    if (run.mode === 'stage') {
      var key = String(run.stage);
      var prev = save.scores[key] || 0;
      if (run.score > prev) { save.scores[key] = run.score; out.stageRecord = true; }
      if (run.score > save.bestScore) { save.bestScore = run.score; out.record = true; }
      if (run.clear) {
        if (run.stage > save.bestStage) save.bestStage = run.stage;
        save.stage = Math.min(TUNING.stageCount, save.bestStage + 1);
        if (run.stage === TUNING.stageCount) save.allClear = true;
        if (run.hintAward) {
          var before = save.hints;
          save.hints = Math.min(TUNING.maxHints, save.hints + 1);
          out.hint = save.hints - before;
        }
      }
      out.nextStage = save.stage;
    } else {
      if (run.score > save.attackBest) { save.attackBest = run.score; out.attackRecord = true; }
      var rounds = run.clears;
      if (rounds > save.attackRoundBest) save.attackRoundBest = rounds;
      if (run.score > save.bestScore) { save.bestScore = run.score; out.record = true; }
    }
    return out;
  }

  function spendHint(save) {
    if (!save || save.hints <= 0) return false;
    save.hints -= 1;
    return true;
  }

  /* ---------------- 검증용 스냅샷 ---------------- */
  function snapshot(s) {
    var cards = [];
    for (var i = 0; i < s.cards.length; i++) {
      var c = s.cards[i];
      cards.push({ id: c.id, sym: c.sym, pair: c.pair, golden: c.golden, state: c.state });
    }
    return {
      mode: s.mode, stage: s.stage, round: s.round, phase: s.phase,
      cols: s.cols, rows: s.rows,
      order: s.order.slice(), cards: cards, picked: s.picked.slice(),
      score: s.score, combo: s.combo, maxCombo: s.maxCombo,
      moves: s.moves, matches: s.matches, misses: s.misses, pairsLeft: s.pairsLeft,
      time: s.time, limit: s.limit, timed: s.timed,
      flashLeft: s.flashLeft, revealLeft: s.revealLeft, peekLeft: s.peekLeft,
      hintsLeft: s.hintsLeft, shuffles: s.shuffles, clears: s.clears,
      perfect: s.perfect, clear: s.clear, done: s.done,
      timeBonus: s.timeBonus, perfectBonus: s.perfectBonus,
      goldenPair: s.goldenPair, gotGold: s.gotGold, rng: s.rng
    };
  }

  global.FLASH_CORE = {
    TUNING: TUNING,
    SYMBOLS: SYMBOLS,
    stageConfig: stageConfig,
    attackConfig: attackConfig,
    newRun: newRun,
    step: step,
    tap: tap,
    useHint: useHint,
    multOf: multOf,
    gainFor: gainFor,
    newSave: newSave,
    normalizeSave: normalizeSave,
    settle: settle,
    spendHint: spendHint,
    snapshot: snapshot,
    rngNext: rngNext
  };
})(typeof window !== 'undefined' ? window : this);
