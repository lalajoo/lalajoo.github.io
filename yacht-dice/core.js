/* ==========================================================================
   요트 다이스 · YACHT DICE — 규칙 엔진 (core)
   --------------------------------------------------------------------------
   UI와 완전히 분리된 순수 규칙 모듈. tools/model.py 가 같은 규칙·같은 난수
   (LCG 1664525/1013904223)로 1:1 대응하며, verify_game.py 가 두 구현을
   같은 입력으로 돌려 상태가 한 치도 다르지 않은지 교차 검증한다.
   ========================================================================== */
var YACHT_CORE = (function () {
  'use strict';

  /* ------------------------------------------------------------------ 상수 */
  var T = {
    version: 1,
    diceCount: 5,
    rounds: 12,
    maxRolls: 3,
    bonusThreshold: 63,
    bonusPoints: 35,
    yachtPoints: 50,
    largeStraightPoints: 30,
    smallStraightPoints: 15,
    fullHousePoints: 25,
    saveKey: 'yacht.dice.v1',
    /* 등급 컷 — 12/07 하드 AI 3,000판 분포로 보정 (상위 8% / 30% / 65%) */
    grades: [
      { grade: 'S', min: 215, label: '전설의 선장' },
      { grade: 'A', min: 180, label: '노련한 선원' },
      { grade: 'B', min: 140, label: '갑판수' },
      { grade: 'C', min: 0, label: '첫 항해' }
    ],
    cats: [
      { key: 'aces',          name: '에이스',       en: 'ACES',           col: 'up',  face: 1, rule: '1 눈의 합' },
      { key: 'twos',          name: '듀스',         en: 'TWOS',           col: 'up',  face: 2, rule: '2 눈의 합' },
      { key: 'threes',        name: '트레이',       en: 'THREES',         col: 'up',  face: 3, rule: '3 눈의 합' },
      { key: 'fours',         name: '포',           en: 'FOURS',          col: 'up',  face: 4, rule: '4 눈의 합' },
      { key: 'fives',         name: '파이브',       en: 'FIVES',          col: 'up',  face: 5, rule: '5 눈의 합' },
      { key: 'sixes',         name: '식스',         en: 'SIXES',          col: 'up',  face: 6, rule: '6 눈의 합' },
      { key: 'choice',        name: '초이스',       en: 'CHOICE',         col: 'low', face: 0, rule: '5개 눈의 합' },
      { key: 'fourKind',      name: '포카드',       en: '4 OF A KIND',    col: 'low', face: 0, rule: '같은 눈 4개 · 5개 합' },
      { key: 'fullHouse',     name: '풀하우스',     en: 'FULL HOUSE',     col: 'low', face: 0, rule: '3+2 · 25점' },
      { key: 'smallStraight', name: 'S.스트레이트', en: 'SMALL STRAIGHT', col: 'low', face: 0, rule: '4개 연속 · 15점' },
      { key: 'largeStraight', name: 'L.스트레이트', en: 'LARGE STRAIGHT', col: 'low', face: 0, rule: '5개 연속 · 30점' },
      { key: 'yacht',         name: '요트',         en: 'YACHT',          col: 'low', face: 0, rule: '같은 눈 5개 · 50점' }
    ]
  };

  var CAT_KEYS = T.cats.map(function (c) { return c.key; });
  var UPPER_KEYS = CAT_KEYS.slice(0, 6);
  var LOWER_KEYS = CAT_KEYS.slice(6);

  var AI = {
    easy:   { key: 'easy',   name: '콩이', face: '🐹', rolls: 1, desc: '한 번만 굴리고 가끔 엉뚱한 칸을 골라요' },
    normal: { key: 'normal', name: '폭시', face: '🦊', rolls: 2, desc: '두 번 굴리며 점수 높은 칸을 노려요' },
    hard:   { key: 'hard',   name: '사부', face: '🦉', rolls: 3, desc: '세 번 굴리고 63점 보너스까지 계산해요' }
  };

  var HANDS = {
    yacht:         { title: 'YACHT!',          sub: '+50점' },
    largeStraight: { title: 'LARGE STRAIGHT!', sub: '+30점' },
    fourKind:      { title: '4 OF A KIND!',    sub: '같은 눈 4개' },
    fullHouse:     { title: 'FULL HOUSE!',     sub: '+25점' },
    smallStraight: { title: 'SMALL STRAIGHT!', sub: '+15점' }
  };

  /* ------------------------------------------------------------ 작은 도구 */
  function counts(dice) {
    var c = [0, 0, 0, 0, 0, 0, 0];
    for (var i = 0; i < dice.length; i++) c[dice[i]] += 1;
    return c;
  }
  function maxCount(c) {
    var m = 0;
    for (var f = 1; f <= 6; f++) if (c[f] > m) m = c[f];
    return m;
  }
  function pairCount(c) {
    var n = 0;
    for (var f = 1; f <= 6; f++) if (c[f] === 2) n += 1;
    return n;
  }
  function sumDice(dice) {
    var s = 0;
    for (var i = 0; i < dice.length; i++) s += dice[i];
    return s;
  }
  function longestRun(c) {
    var best = 0, run = 0;
    for (var f = 1; f <= 6; f++) {
      if (c[f] > 0) { run += 1; if (run > best) best = run; }
      else run = 0;
    }
    return best;
  }
  function mostFrequentFace(c) {
    var best = 1, bestN = -1;
    for (var f = 1; f <= 6; f++) if (c[f] > bestN) { bestN = c[f]; best = f; }
    return best;
  }
  function bestRunWindow(c) {
    var lo = 1, hi = 1, bestLen = 0;
    for (var f = 1; f <= 6; f++) {
      if (c[f] > 0) {
        var j = f;
        while (j + 1 <= 6 && c[j + 1] > 0) j += 1;
        var len = j - f + 1;
        if (len > bestLen) { bestLen = len; lo = f; hi = j; }
        f = j;
      }
    }
    if (bestLen === 0) { lo = hi = mostFrequentFace(c); }
    return [lo, hi];
  }
  function faceOfCat(cat) {
    for (var i = 0; i < T.cats.length; i++) if (T.cats[i].key === cat) return T.cats[i].face;
    return 0;
  }
  function catInfo(cat) {
    for (var i = 0; i < T.cats.length; i++) if (T.cats[i].key === cat) return T.cats[i];
    return null;
  }

  /* --------------------------------------------------------------- 점수표 */
  function scoreCategory(cat, dice) {
    var c = counts(dice), s = sumDice(dice);
    var f = faceOfCat(cat);
    if (f > 0) return c[f] * f;
    if (cat === 'choice') return s;
    if (cat === 'fourKind') return maxCount(c) >= 4 ? s : 0;
    if (cat === 'fullHouse') return (maxCount(c) === 3 && pairCount(c) === 1) ? T.fullHousePoints : 0;
    if (cat === 'smallStraight') return longestRun(c) >= 4 ? T.smallStraightPoints : 0;
    if (cat === 'largeStraight') return longestRun(c) >= 5 ? T.largeStraightPoints : 0;
    if (cat === 'yacht') return maxCount(c) >= 5 ? T.yachtPoints : 0;
    return 0;
  }

  function handOf(dice) {
    var c = counts(dice), run = longestRun(c), mx = maxCount(c);
    if (mx >= 5) return 'yacht';
    if (run >= 5) return 'largeStraight';
    if (mx >= 4) return 'fourKind';
    if (mx === 3 && pairCount(c) === 1) return 'fullHouse';
    if (run >= 4) return 'smallStraight';
    return 'none';
  }

  function upperTotal(p) {
    var s = 0;
    for (var i = 0; i < UPPER_KEYS.length; i++) s += (p.scores[UPPER_KEYS[i]] || 0);
    return s;
  }
  function lowerTotal(p) {
    var s = 0;
    for (var i = 0; i < LOWER_KEYS.length; i++) s += (p.scores[LOWER_KEYS[i]] || 0);
    return s;
  }
  function bonusOf(p) { return upperTotal(p) >= T.bonusThreshold ? T.bonusPoints : 0; }
  function totalOf(p) { return upperTotal(p) + bonusOf(p) + lowerTotal(p); }
  function gradeOf(score) {
    for (var i = 0; i < T.grades.length; i++) if (score >= T.grades[i].min) return T.grades[i];
    return T.grades[T.grades.length - 1];
  }
  function openCats(p) {
    var out = [];
    for (var i = 0; i < CAT_KEYS.length; i++) if (p.scores[CAT_KEYS[i]] == null) out.push(CAT_KEYS[i]);
    return out;
  }
  function filledCount(p) { return T.rounds - openCats(p).length; }

  /* ------------------------------------------------------------------ 난수 */
  /* LCG 1664525 / 1013904223 — JS·Python 어디서나 같은 열이 나온다. */
  function nextRand(g) {
    g.rngState = (Math.imul(g.rngState, 1664525) + 1013904223) >>> 0;
    return g.rngState / 4294967296;
  }
  function randInt(g, n) { return Math.floor(nextRand(g) * n); }

  /* ------------------------------------------------------------------ 상태 */
  function newPlayer(name, kind, diff) {
    var scores = {};
    for (var i = 0; i < CAT_KEYS.length; i++) scores[CAT_KEYS[i]] = null;
    return { name: name, kind: kind || 'human', diff: diff || '', scores: scores, yachts: 0, lastGain: 0 };
  }

  function newGame(cfg) {
    cfg = cfg || {};
    var mode = cfg.mode === 'battle' ? 'battle' : 'solo';
    var diff = AI[cfg.difficulty] ? cfg.difficulty : 'normal';
    var seed = cfg.seed == null ? ((Date.now() >>> 0)) : (cfg.seed >>> 0);
    var g = {
      mode: mode, difficulty: diff, seed: seed >>> 0, rngState: seed >>> 0,
      round: 1, turn: 1, phase: 'idle',
      dice: [0, 0, 0, 0, 0], keep: [false, false, false, false, false], rolls: 0,
      players: [newPlayer('나', 'human')],
      done: false, winner: 0, last: null, events: []
    };
    if (mode === 'battle') g.players.push(newPlayer(AI[diff].name, 'ai', diff));
    return g;
  }

  function current(g) { return g.players[g.turn - 1]; }

  /* -------------------------------------------------------------- 턴 진행 */
  function roll(g) {
    if (g.done) return 'done';
    if (g.rolls >= T.maxRolls) return 'max';
    g.rolls += 1;
    for (var i = 0; i < T.diceCount; i++) {
      if (g.rolls === 1 || !g.keep[i]) g.dice[i] = 1 + randInt(g, 6);
    }
    if (g.rolls === 1) g.keep = [false, false, false, false, false];
    g.phase = 'rolled';
    g.last = { type: 'roll', dice: g.dice.slice(0), rolls: g.rolls, hand: handOf(g.dice) };
    return 'rolled';
  }

  function toggleKeep(g, i) {
    if (g.done) return 'done';
    if (i < 0 || i >= T.diceCount) return 'bad';
    if (g.rolls < 1) return 'noroll';
    if (g.rolls >= T.maxRolls) return 'last';
    g.keep[i] = !g.keep[i];
    return g.keep[i];
  }

  function previewMap(g) {
    var p = current(g), out = {};
    for (var i = 0; i < CAT_KEYS.length; i++) {
      var k = CAT_KEYS[i];
      out[k] = (p.scores[k] == null && g.rolls > 0) ? scoreCategory(k, g.dice) : null;
    }
    return out;
  }

  function bestPreview(g) {
    var pv = previewMap(g), best = null, bestV = -1;
    for (var i = 0; i < CAT_KEYS.length; i++) {
      var v = pv[CAT_KEYS[i]];
      if (v != null && v > bestV) { bestV = v; best = CAT_KEYS[i]; }
    }
    return bestV > 0 ? best : null;
  }

  function commit(g, cat) {
    if (g.done) return { ok: false, why: 'done' };
    if (g.rolls < 1) return { ok: false, why: 'noroll' };
    if (CAT_KEYS.indexOf(cat) < 0) return { ok: false, why: 'badcat' };
    var p = current(g);
    if (p.scores[cat] != null) return { ok: false, why: 'taken' };
    var beforeUp = upperTotal(p), beforeTotal = totalOf(p);
    var sc = scoreCategory(cat, g.dice);
    p.scores[cat] = sc;
    p.lastGain = sc;
    if (cat === 'yacht' && sc > 0) p.yachts += 1;
    var afterUp = upperTotal(p);
    var bonus = (beforeUp < T.bonusThreshold && afterUp >= T.bonusThreshold) ? T.bonusPoints : 0;
    var rec = {
      ok: true, cat: cat, score: sc, bonus: bonus, player: g.turn,
      beforeTotal: beforeTotal, total: totalOf(p), hand: handOf(g.dice), dice: g.dice.slice(0)
    };
    g.last = { type: 'commit', cat: cat, score: sc, bonus: bonus, player: g.turn };
    g.events.push(rec);
    advance(g, rec);
    return rec;
  }

  function advance(g, rec) {
    g.dice = [0, 0, 0, 0, 0];
    g.keep = [false, false, false, false, false];
    g.rolls = 0;
    g.phase = 'idle';
    if (g.mode === 'battle') {
      if (g.turn === 1) g.turn = 2;
      else { g.turn = 1; g.round += 1; }
    } else {
      g.round += 1;
    }
    if (g.round > T.rounds) finish(g);
    if (rec) rec.next = { round: g.round, turn: g.turn, done: g.done };
  }

  function finish(g) {
    g.done = true;
    g.phase = 'done';
    if (g.round > T.rounds) g.round = T.rounds;
    if (g.mode === 'battle') {
      var a = totalOf(g.players[0]), b = totalOf(g.players[1]);
      g.winner = a > b ? 1 : (a < b ? 2 : 0);
    } else {
      g.winner = 1;
    }
  }

  /* ------------------------------------------------------------------- AI */
  /* 정수 잠재력 — 부동소수 연산이 없어 JS/Python 결과가 비트 단위로 같다. */
  function aiPotential(g, p, cat, dice) {
    var c = counts(dice), s = sumDice(dice);
    var run = longestRun(c), mx = maxCount(c), pr = pairCount(c);
    var f = faceOfCat(cat);
    if (f > 0) {
      var up = upperTotal(p);
      var build = c[f] >= 3 ? 300 : (c[f] === 2 ? 160 : ((c[f] === 1 && f >= 4) ? 40 : 0));
      var near = (up < T.bonusThreshold && up + f * 3 >= T.bonusThreshold) ? 200 : 0;
      return c[f] * f * 10 + build + near;
    }
    if (cat === 'choice') return s * 6 + 20;
    if (cat === 'fourKind') return mx >= 4 ? 1200 : (mx === 3 ? 470 : (pr >= 1 ? 160 : 0));
    if (cat === 'fullHouse') return (mx === 3 && pr === 1) ? 1300 : (mx === 3 ? 430 : (pr >= 2 ? 380 : (mx === 2 ? 110 : 0)));
    if (cat === 'smallStraight') return run >= 4 ? 1250 : (run === 3 ? 400 : (run === 2 ? 110 : 0));
    if (cat === 'largeStraight') return run >= 5 ? 1500 : (run === 4 ? 520 : (run === 3 ? 170 : 0));
    if (cat === 'yacht') return mx >= 5 ? 2000 : (mx === 4 ? 600 : (mx === 3 ? 280 : (mx === 2 ? 100 : 0)));
    return 0;
  }

  function aiTarget(g, p) {
    var best = openCats(p)[0], bestV = -1;
    for (var i = 0; i < CAT_KEYS.length; i++) {
      var cat = CAT_KEYS[i];
      if (p.scores[cat] != null) continue;
      var v = aiPotential(g, p, cat, g.dice);
      if (v > bestV) { bestV = v; best = cat; }
    }
    return best;
  }

  function aiKeepMask(g, p, target) {
    var dice = g.dice, c = counts(dice);
    var mask = [false, false, false, false, false];
    var f = faceOfCat(target), i;
    if (f > 0) {
      for (i = 0; i < T.diceCount; i++) if (dice[i] === f) mask[i] = true;
    } else if (target === 'choice') {
      for (i = 0; i < T.diceCount; i++) if (dice[i] >= 4) mask[i] = true;
    } else if (target === 'fourKind' || target === 'yacht') {
      var mf = mostFrequentFace(c);
      for (i = 0; i < T.diceCount; i++) if (dice[i] === mf) mask[i] = true;
    } else if (target === 'fullHouse') {
      for (i = 0; i < T.diceCount; i++) if (c[dice[i]] >= 2) mask[i] = true;
    } else if (target === 'smallStraight' || target === 'largeStraight') {
      var win = bestRunWindow(c);
      for (i = 0; i < T.diceCount; i++) if (dice[i] >= win[0] && dice[i] <= win[1]) mask[i] = true;
    }
    var kept = 0;
    for (i = 0; i < T.diceCount; i++) if (mask[i]) kept += 1;
    if (kept === 0) {
      var hi = 0;
      for (i = 1; i < T.diceCount; i++) if (dice[i] > dice[hi]) hi = i;
      mask[hi] = true;
    }
    return mask;
  }

  function zeroCost(cat) {
    var f = faceOfCat(cat);
    if (f > 0) return f * 5;
    if (cat === 'choice') return 28;
    if (cat === 'fourKind') return 24;
    if (cat === 'fullHouse') return 25;
    if (cat === 'smallStraight') return 15;
    if (cat === 'largeStraight') return 30;
    if (cat === 'yacht') return 50;
    return 99;
  }

  function aiChoose(g, p, diff) {
    var open = openCats(p), i, cat, v, val;
    if (diff === 'easy' && randInt(g, 100) < 45) {
      return open[randInt(g, open.length)];
    }
    var best = open[0], bestV = null;
    for (i = 0; i < CAT_KEYS.length; i++) {
      cat = CAT_KEYS[i];
      if (p.scores[cat] != null) continue;
      v = scoreCategory(cat, g.dice);
      var f = faceOfCat(cat), eff = v * 10;
      if (f > 0) {
        var need = f * 3;
        if (v < need) eff -= (need - v) * 14;
        var up = upperTotal(p);
        if (up < T.bonusThreshold && up + v >= T.bonusThreshold) eff += 300;
      } else if (v === 0) {
        eff = -zeroCost(cat) * 3;
      } else if (cat === 'choice' && v < 18) {
        eff -= 60;
      }
      if (bestV === null || eff > bestV) { bestV = eff; best = cat; }
    }
    return best;
  }

  /* AI 한 턴 — 실제로 상태를 진행시키고, 화면 연출용 기록을 돌려준다. */
  function aiTurn(g) {
    var p = current(g);
    var diff = AI[g.difficulty] ? g.difficulty : 'normal';
    var maxR = AI[diff].rolls;
    var rec = { player: g.turn, diff: diff, rolls: [], keeps: [], cat: null, score: 0, bonus: 0, total: totalOf(p) };
    roll(g);
    rec.rolls.push(g.dice.slice(0));
    while (g.rolls < maxR) {
      var target = aiTarget(g, p);
      var mask = aiKeepMask(g, p, target);
      var kept = 0, i;
      for (i = 0; i < T.diceCount; i++) if (mask[i]) kept += 1;
      if (kept === T.diceCount) { rec.keeps.push(mask.slice(0)); break; }
      for (i = 0; i < T.diceCount; i++) g.keep[i] = mask[i];
      rec.keeps.push(mask.slice(0));
      roll(g);
      rec.rolls.push(g.dice.slice(0));
    }
    rec.cat = aiChoose(g, p, diff);
    rec.hand = handOf(g.dice);
    var res = commit(g, rec.cat);
    rec.score = res.score;
    rec.bonus = res.bonus;
    rec.total = res.total;
    rec.player = res.player;
    return rec;
  }

  /* 검증용 자동 플레이 — 사람 자리도 하드 정책으로 끝까지 채운다. */
  function autoTurn(g) {
    var p = current(g), i;
    roll(g);
    while (g.rolls < T.maxRolls) {
      var target = aiTarget(g, p);
      var mask = aiKeepMask(g, p, target);
      var kept = 0;
      for (i = 0; i < T.diceCount; i++) if (mask[i]) kept += 1;
      if (kept === T.diceCount) break;
      for (i = 0; i < T.diceCount; i++) g.keep[i] = mask[i];
      roll(g);
    }
    return commit(g, aiChoose(g, p, 'hard'));
  }

  /* ------------------------------------------------------------- 스냅숏 */
  function snapshot(g) {
    var scores = [], totals = [], uppers = [], yachts = [];
    for (var i = 0; i < g.players.length; i++) {
      var p = g.players[i], sc = {};
      for (var k = 0; k < CAT_KEYS.length; k++) sc[CAT_KEYS[k]] = p.scores[CAT_KEYS[k]];
      scores.push(sc);
      totals.push(totalOf(p));
      uppers.push(upperTotal(p));
      yachts.push(p.yachts);
    }
    return {
      mode: g.mode, difficulty: g.difficulty, round: g.round, turn: g.turn, phase: g.phase,
      dice: g.dice.slice(0), keep: g.keep.slice(0), rolls: g.rolls,
      scores: scores, totals: totals, uppers: uppers, bonuses: g.players.map(bonusOf),
      yachts: yachts, done: g.done, winner: g.winner, rngState: g.rngState, last: g.last
    };
  }

  /* --------------------------------------------------- 스크립트 실행(검증) */
  function runScript(cfg) {
    var g = newGame(cfg);
    var acts = cfg.actions || [];
    var snaps = [snapshot(g)], logs = [];
    for (var i = 0; i < acts.length; i++) {
      var a = acts[i], res;
      if (a.a === 'roll') res = roll(g);
      else if (a.a === 'keep') res = toggleKeep(g, a.i);
      else if (a.a === 'commit') res = commit(g, a.cat);
      else if (a.a === 'ai') res = aiTurn(g).cat;
      else if (a.a === 'auto') res = autoTurn(g).cat;
      snaps.push(snapshot(g));
      logs.push(res == null ? null : (typeof res === 'object'
        ? { ok: res.ok, cat: res.cat, score: res.score, bonus: res.bonus, player: res.player, total: res.total }
        : String(res)));
    }
    return { snaps: snaps, logs: logs, state: snapshot(g) };
  }

  /* ------------------------------------------------------------- 저장값 */
  function newSave() {
    return {
      v: T.version, best: 0, bestGrade: '', games: 0, rounds: 0,
      yachts: 0, fourKind: 0, straights: 0,
      battles: { easy: { w: 0, l: 0, d: 0 }, normal: { w: 0, l: 0, d: 0 }, hard: { w: 0, l: 0, d: 0 } },
      muted: false, lastDiff: 'normal'
    };
  }

  function num(v, def) {
    var n = typeof v === 'number' ? v : parseInt(v, 10);
    if (!isFinite(n) || n < 0) return def;
    return Math.floor(n);
  }

  function normalizeSave(raw) {
    var sv = newSave();
    if (!raw || typeof raw !== 'object') return sv;
    sv.best = num(raw.best, 0);
    sv.games = num(raw.games, 0);
    sv.rounds = num(raw.rounds, 0);
    sv.yachts = num(raw.yachts, 0);
    sv.fourKind = num(raw.fourKind, 0);
    sv.straights = num(raw.straights, 0);
    sv.muted = !!raw.muted;
    sv.bestGrade = ['S', 'A', 'B', 'C'].indexOf(raw.bestGrade) >= 0 ? raw.bestGrade : (sv.best > 0 ? gradeOf(sv.best).grade : '');
    sv.lastDiff = AI[raw.lastDiff] ? raw.lastDiff : 'normal';
    if (raw.battles && typeof raw.battles === 'object') {
      for (var k in sv.battles) {
        var b = raw.battles[k];
        if (b && typeof b === 'object') {
          sv.battles[k].w = num(b.w, 0);
          sv.battles[k].l = num(b.l, 0);
          sv.battles[k].d = num(b.d, 0);
        }
      }
    }
    return sv;
  }

  function handCounts(p) {
    var out = { yachts: 0, fourKind: 0, straights: 0 };
    out.yachts = p.yachts;
    out.fourKind = (p.scores.fourKind || 0) > 0 ? 1 : 0;
    out.straights = ((p.scores.smallStraight || 0) > 0 ? 1 : 0) + ((p.scores.largeStraight || 0) > 0 ? 1 : 0);
    return out;
  }

  function settleSolo(sv, g) {
    var p = g.players[0], total = totalOf(p), hc = handCounts(p);
    var out = { total: total, grade: gradeOf(total).grade, prevBest: sv.best, best: total > sv.best, yachts: p.yachts };
    sv.games += 1;
    sv.rounds += T.rounds;
    sv.yachts += hc.yachts;
    sv.fourKind += hc.fourKind;
    sv.straights += hc.straights;
    if (out.best) { sv.best = total; sv.bestGrade = out.grade; }
    return out;
  }

  function settleBattle(sv, g) {
    var key = AI[g.difficulty] ? g.difficulty : 'normal';
    var mine = g.players[0], hc = handCounts(mine);
    var out = {
      win: g.winner === 1, draw: g.winner === 0, diff: key,
      my: totalOf(mine), ai: totalOf(g.players[1]), yachts: mine.yachts
    };
    sv.games += 1;
    sv.rounds += T.rounds;
    sv.yachts += hc.yachts;
    sv.fourKind += hc.fourKind;
    sv.straights += hc.straights;
    sv.lastDiff = key;
    if (g.winner === 1) sv.battles[key].w += 1;
    else if (g.winner === 2) sv.battles[key].l += 1;
    else sv.battles[key].d += 1;
    return out;
  }

  function winRate(sv) {
    var w = 0, l = 0, d = 0;
    for (var k in sv.battles) { w += sv.battles[k].w; l += sv.battles[k].l; d += sv.battles[k].d; }
    var n = w + l + d;
    return n ? Math.round(w / n * 100) : 0;
  }

  /* --------------------------------------------------------------- 공개 */
  return {
    T: T, AI: AI, HANDS: HANDS,
    CAT_KEYS: CAT_KEYS, UPPER_KEYS: UPPER_KEYS, LOWER_KEYS: LOWER_KEYS,
    counts: counts, sumDice: sumDice, longestRun: longestRun, maxCount: maxCount,
    scoreCategory: scoreCategory, handOf: handOf, catInfo: catInfo, faceOfCat: faceOfCat,
    upperTotal: upperTotal, lowerTotal: lowerTotal, bonusOf: bonusOf, totalOf: totalOf,
    gradeOf: gradeOf, openCats: openCats, filledCount: filledCount,
    newGame: newGame, current: current,
    roll: roll, toggleKeep: toggleKeep, previewMap: previewMap, bestPreview: bestPreview,
    commit: commit, aiTurn: aiTurn, autoTurn: autoTurn, aiChoose: aiChoose,
    aiTarget: aiTarget, aiKeepMask: aiKeepMask, aiPotential: aiPotential,
    snapshot: snapshot, runScript: runScript,
    newSave: newSave, normalizeSave: normalizeSave, settleSolo: settleSolo,
    settleBattle: settleBattle, winRate: winRate, handCounts: handCounts
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = YACHT_CORE;
