/* 🐰 깡총 수학 놀이터 (MATH PLAYGROUND) — core.js
 * 순수 로직: 난수 · 문제 생성 · 정답 판정 · 보상 · 저장 · 스티커 북
 * 외부 의존 없음. 브라우저(game.js)와 검증도구(verify_game.py)가 함께 씁니다.
 */
(function (global) {
  'use strict';

  // ---------------------------------------------------------------- 상수
  var STAGES = 10;
  var Q_PER_STAGE = 5;
  var STICKER_COST = 3;
  var STAR_PER_CORRECT = 1;
  var STAR_FIRST_TRY_BONUS = 1;
  var CARROT_PER_CORRECT = 2;
  var STAGE_CLEAR_STARS = 5;
  var STAGE_CLEAR_CARROTS = 10;
  var ENDLESS_BONUS_EVERY = 10;
  var ENDLESS_BONUS_STARS = 5;
  var SAVE_KEY = 'math.playground.v1';
  var HINT_STEP_MS = 260;

  var MODES = [
    { key: 'count', title: '콩콩 개수 세기', short: '개수 세기', emoji: '🍓', tone: 'berry',
      desc: '딸기·별을 톡톡 세어 봐요' },
    { key: 'ten', title: '10 만들기 짝꿍', short: '10 만들기', emoji: '🧩', tone: 'mint',
      desc: '젤리를 채워 10을 만들어요' },
    { key: 'add', title: '달콤 덧셈 베이커리', short: '덧셈', emoji: '🧁', tone: 'cream',
      desc: '쿠키를 모아 더해요' },
    { key: 'sub', title: '퐁퐁 뺄셈 풍선', short: '뺄셈', emoji: '🎈', tone: 'sky',
      desc: '풍선이 퐁 날아가요' }
  ];
  var MODE_ORDER = ['count', 'ten', 'add', 'sub'];

  var ITEMS = [
    { id: 'strawberry', name: '딸기', josa: '가', color: '#ff8fa8' },
    { id: 'star', name: '별', josa: '이', color: '#ffcf5c' },
    { id: 'acorn', name: '도토리', josa: '가', color: '#c98b5e' },
    { id: 'apple', name: '사과', josa: '가', color: '#ff8a7a' },
    { id: 'cookie', name: '쿠키', josa: '가', color: '#d8a15f' },
    { id: 'balloon', name: '풍선', josa: '이', color: '#8fc7f5' }
  ];

  var STICKERS = [
    { id: 'rabbit', name: '토끼', cat: '동물' },
    { id: 'bear', name: '곰돌이', cat: '동물' },
    { id: 'squirrel', name: '다람쥐', cat: '동물' },
    { id: 'cat', name: '고양이', cat: '동물' },
    { id: 'chick', name: '병아리', cat: '동물' },
    { id: 'panda', name: '판다', cat: '동물' },
    { id: 'strawberry', name: '딸기', cat: '간식' },
    { id: 'cookie', name: '쿠키', cat: '간식' },
    { id: 'icecream', name: '아이스크림', cat: '간식' },
    { id: 'cake', name: '케이크', cat: '간식' },
    { id: 'candy', name: '사탕', cat: '간식' },
    { id: 'donut', name: '도넛', cat: '간식' },
    { id: 'rainbow', name: '무지개', cat: '자연' },
    { id: 'flower', name: '꽃', cat: '자연' },
    { id: 'tree', name: '나무', cat: '자연' },
    { id: 'sun', name: '해', cat: '자연' },
    { id: 'cloud', name: '구름', cat: '자연' },
    { id: 'star', name: '별', cat: '자연' },
    { id: 'crown', name: '왕관', cat: '특별' },
    { id: 'heart', name: '하트', cat: '특별' },
    { id: 'balloon', name: '풍선', cat: '특별' },
    { id: 'ribbon', name: '리본', cat: '특별' },
    { id: 'butterfly', name: '나비', cat: '특별' },
    { id: 'rocket', name: '로켓', cat: '특별' }
  ];

  // 단계별 놀이 설정 (1~10단계)
  var STAGE_CFG = {
    count: [
      { sub: 'count', max: 5, opts: 3 },
      { sub: 'count', max: 5, opts: 4 },
      { sub: 'count', max: 10, opts: 4 },
      { sub: 'basket', cmp: 'more', max: 5, opts: 3 },
      { sub: 'basket', cmp: 'fewer', max: 5, opts: 3 },
      { sub: 'count', max: 14, opts: 4 },
      { sub: 'count', max: 20, opts: 4 },
      { sub: 'sequence', opts: 4 },
      { sub: 'symbol', opts: 3 },
      { sub: 'mix', opts: 4, subs: ['count', 'basket', 'sequence', 'symbol'] }
    ],
    ten: [
      { sub: 'fill', max: 5, opts: 4 },
      { sub: 'fill', max: 6, opts: 4 },
      { sub: 'fill', max: 9, opts: 4 },
      { sub: 'fill', max: 9, opts: 4 },
      { sub: 'fill', max: 9, opts: 4 },
      { sub: 'fill', max: 9, opts: 4 },
      { sub: 'equation', max: 9, opts: 4 },
      { sub: 'equation', max: 9, opts: 4 },
      { sub: 'split', max: 9, opts: 4 },
      { sub: 'mix', opts: 4, max: 9, subs: ['fill', 'equation', 'split'] }
    ],
    add: [
      { sub: 'add', maxSum: 5, minSum: 2, maxAdd: 5, opts: 3 },
      { sub: 'add', maxSum: 5, minSum: 3, maxAdd: 5, opts: 4 },
      { sub: 'add', maxSum: 8, minSum: 5, maxAdd: 8, opts: 4 },
      { sub: 'add', maxSum: 10, minSum: 6, maxAdd: 9, opts: 4 },
      { sub: 'add', maxSum: 10, minSum: 8, maxAdd: 9, opts: 4 },
      { sub: 'add', maxSum: 12, minSum: 10, maxAdd: 9, opts: 4 },
      { sub: 'add', maxSum: 15, minSum: 11, maxAdd: 9, opts: 4 },
      { sub: 'add', maxSum: 20, minSum: 13, maxAdd: 10, opts: 4 },
      { sub: 'add', maxSum: 20, minSum: 9, maxAdd: 11, big: true, opts: 4 },
      { sub: 'add', maxSum: 20, minSum: 2, maxAdd: 11, opts: 4 }
    ],
    sub: [
      { sub: 'sub', max: 5, minRes: 1, opts: 3 },
      { sub: 'sub', max: 6, minRes: 1, opts: 4 },
      { sub: 'sub', max: 10, minRes: 1, opts: 4 },
      { sub: 'sub', max: 10, minRes: 1, opts: 4 },
      { sub: 'sub', max: 10, minRes: 2, opts: 4 },
      { sub: 'sub', max: 12, minRes: 2, opts: 4 },
      { sub: 'sub', max: 15, minRes: 1, opts: 4 },
      { sub: 'sub', max: 18, minRes: 0, opts: 4 },
      { sub: 'sub', max: 20, minRes: 0, opts: 4 },
      { sub: 'sub', max: 20, minRes: 0, opts: 4 }
    ]
  };

  // ---------------------------------------------------------------- 난수
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), 1 | t);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randInt(rng, min, max) {
    return min + Math.floor(rng() * (max - min + 1));
  }

  function shuffle(arr, rng) {
    var i, j, t;
    for (i = arr.length - 1; i > 0; i--) {
      j = Math.floor(rng() * (i + 1));
      t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function pickOptions(rng, answer, n, min, max) {
    var set = [answer];
    var offsets = [1, -1, 2, -2, 3, -3, 4, -4, 5, -5];
    var i, d, v, guard = 0;
    for (i = 0; i < offsets.length; i++) {
      if (set.length >= n) break;
      d = offsets[i];
      v = answer + d;
      if (v >= min && v <= max && set.indexOf(v) < 0) set.push(v);
    }
    while (set.length < n && guard++ < 200) {
      v = randInt(rng, min, max);
      if (set.indexOf(v) < 0) set.push(v);
    }
    return shuffle(set.slice(), rng);
  }

  function stageSeed(seed, modeKey, stage) {
    var mi = MODE_ORDER.indexOf(modeKey) + 1;
    return (((seed >>> 0) ^ (mi * 2654435761) ^ (stage * 40503)) >>> 0);
  }

  function endlessSeed(seed, solved) {
    return (((seed >>> 0) ^ (solved * 2654435761)) >>> 0);
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function numOptions(values) {
    return values.map(function (v) {
      return { v: v, label: String(v), kind: 'num' };
    });
  }

  // ---------------------------------------------------------------- 문제 생성
  function genCount(cfg, rng) {
    var max = cfg.max || 10;
    var n = randInt(rng, 1, max);
    var item = ITEMS[randInt(rng, 0, ITEMS.length - 1)];
    var opts = cfg.opts || 4;
    var values = pickOptions(rng, n, opts, 1, 20);
    return {
      kind: 'count', sub: 'count', style: 'items',
      prompt: item.name + item.josa + ' 몇 개 있을까?',
      answer: n,
      options: numOptions(values),
      data: { n: n, item: item.id, itemName: item.name, rows: n > 10 ? 2 : 1 },
      hint: {
        text: '앗, 같이 하나씩 세어 볼까?',
        groups: [{ key: 'items', count: n, restart: true, numbers: true }]
      }
    };
  }

  function genBasket(cfg, rng) {
    var max = cfg.max || 5;
    var a = randInt(rng, 1, max);
    var b = randInt(rng, 1, max);
    var same = rng() < 0.14;
    if (same) b = a;
    else if (b === a) b = (b % max) + 1;
    var item = ITEMS[randInt(rng, 0, ITEMS.length - 1)];
    var more = cfg.cmp !== 'fewer';
    var answer;
    if (a === b) answer = 'S';
    else if (more) answer = a > b ? 'L' : 'R';
    else answer = a < b ? 'L' : 'R';
    return {
      kind: 'count', sub: 'basket', style: 'baskets',
      prompt: item.name + item.josa + ' ' + (more ? '더 많은' : '더 적은') + ' 바구니는?',
      answer: answer,
      options: [
        { v: 'L', label: '왼쪽', kind: 'side' },
        { v: 'R', label: '오른쪽', kind: 'side' },
        { v: 'S', label: '똑같아요', kind: 'side' }
      ],
      data: { a: a, b: b, item: item.id, itemName: item.name, more: more },
      hint: {
        text: '앗, 왼쪽부터 하나씩 세어 볼까?',
        groups: [
          { key: 'A', count: a, restart: true, numbers: true },
          { key: 'B', count: b, restart: true, numbers: true }
        ]
      }
    };
  }

  function genSequence(cfg, rng) {
    var start = randInt(rng, 1, 16);
    var nums = [start, start + 1, start + 2, start + 3, start + 4];
    var blank = randInt(rng, 1, 3);
    var answer = nums[blank];
    var lo = Math.max(1, start - 2);
    var hi = Math.min(20, start + 6);
    var values = pickOptions(rng, answer, cfg.opts || 4, lo, hi);
    return {
      kind: 'count', sub: 'sequence', style: 'sequence',
      prompt: '빈 칸에 들어갈 수는?',
      answer: answer,
      options: numOptions(values),
      data: { nums: nums, blank: blank },
      hint: {
        text: '앗, 수를 하나씩 짚어 볼까?',
        groups: [{ key: 'seq', count: nums.length, restart: false, numbers: false }]
      }
    };
  }

  function genSymbol(cfg, rng) {
    var a = randInt(rng, 1, 20);
    var b = randInt(rng, 1, 20);
    var same = rng() < 0.18;
    if (same) b = a;
    else if (b === a) b = (b % 20) + 1;
    var answer = a > b ? '>' : (a < b ? '<' : '=');
    return {
      kind: 'count', sub: 'symbol', style: 'symbol',
      prompt: '○ 안에 들어갈 기호는?',
      answer: answer,
      options: [
        { v: '>', label: '>', kind: 'symbol' },
        { v: '<', label: '<', kind: 'symbol' },
        { v: '=', label: '=', kind: 'symbol' }
      ],
      data: { a: a, b: b },
      hint: {
        text: '앗, 점을 하나씩 세어 볼까?',
        groups: [
          { key: 'dotsA', count: a, restart: true, numbers: false },
          { key: 'dotsB', count: b, restart: true, numbers: false }
        ]
      }
    };
  }

  function genTen(sub, cfg, rng) {
    var max = cfg.max || 9;
    var n = randInt(rng, 1, max);
    var answer = 10 - n;
    var values = pickOptions(rng, answer, cfg.opts || 4, 1, 9);
    var prompt, text, key;
    if (sub === 'fill') {
      prompt = '젤리가 ' + n + '개 있어. 10개가 되려면 몇 개 더 있어야 할까?';
      text = '앗, 빈 칸을 하나씩 세어 볼까?';
      key = 'empty';
    } else if (sub === 'equation') {
      prompt = n + ' + ○ = 10   ○에 들어갈 수는?';
      text = '앗, 빈 칸을 하나씩 세어 볼까?';
      key = 'empty';
    } else {
      prompt = '10을 ' + n + '과 몇으로 가를까?';
      text = '앗, 남은 젤리를 세어 볼까?';
      key = 'rest';
    }
    return {
      kind: 'ten', sub: sub, style: 'tenframe',
      prompt: prompt,
      answer: answer,
      options: numOptions(values),
      data: { n: n, sub: sub },
      hint: {
        text: text,
        groups: [{ key: key, count: answer, restart: true, numbers: true }]
      }
    };
  }

  function genAdd(cfg, rng) {
    var maxSum = cfg.maxSum;
    var maxAdd = cfg.maxAdd || 20;
    var a, b;
    if (cfg.big) {
      a = randInt(rng, 8, Math.min(9, maxSum - 1));
      b = randInt(rng, 1, Math.min(maxAdd, maxSum - a));
    } else {
      var aMin = Math.max(1, (cfg.minSum || 2) - maxAdd);
      var aMax = Math.min(maxAdd, maxSum - 1);
      a = randInt(rng, aMin, aMax);
      var bMin = Math.max(1, (cfg.minSum || 2) - a);
      var bMax = Math.min(maxAdd, maxSum - a);
      b = randInt(rng, bMin, bMax);
    }
    if (rng() < 0.5) { var t = a; a = b; b = t; }
    var sum = a + b;
    var values = pickOptions(rng, sum, cfg.opts || 4, 1, 20);
    return {
      kind: 'add', sub: 'add', style: 'plates',
      prompt: '접시에 쿠키가 ' + a + '개, ' + b + '개 있어. 다 모으면 몇 개일까?',
      answer: sum,
      options: numOptions(values),
      data: { a: a, b: b, item: 'cookie' },
      hint: {
        text: '앗, 접시마다 하나씩 세어 볼까?',
        groups: [
          { key: 'left', count: a, restart: true, numbers: true },
          { key: 'right', count: b, restart: false, numbers: true }
        ]
      }
    };
  }

  function genSub(cfg, rng) {
    var max = cfg.max;
    var minRes = (cfg.minRes === undefined) ? 0 : cfg.minRes;
    var n = randInt(rng, Math.max(2, minRes + 1), max);
    var k = randInt(rng, 1, n - minRes);
    var res = n - k;
    var values = pickOptions(rng, res, cfg.opts || 4, 0, 20);
    var text = res === 0
      ? '앗, 남은 풍선이 하나도 없어. 0개야!'
      : '앗, 남은 풍선을 하나씩 세어 볼까?';
    return {
      kind: 'sub', sub: 'sub', style: 'balloons',
      prompt: '풍선이 ' + n + '개 있었어. ' + k + '개가 퐁 하고 날아갔어! 남은 풍선은 몇 개일까?',
      answer: res,
      options: numOptions(values),
      data: { n: n, k: k },
      hint: {
        text: text,
        groups: res === 0 ? [] : [{ key: 'remain', count: res, restart: true, numbers: true }]
      }
    };
  }

  function genQuestion(modeKey, sub, cfg, rng) {
    if (sub === 'count') return genCount(cfg, rng);
    if (sub === 'basket') return genBasket(cfg, rng);
    if (sub === 'sequence') return genSequence(cfg, rng);
    if (sub === 'symbol') return genSymbol(cfg, rng);
    if (sub === 'fill' || sub === 'equation' || sub === 'split') return genTen(sub, cfg, rng);
    if (sub === 'add') return genAdd(cfg, rng);
    if (sub === 'sub') return genSub(cfg, rng);
    throw new Error('unknown sub: ' + sub);
  }

  function stageConfig(modeKey, stage) {
    return STAGE_CFG[modeKey][stage - 1];
  }

  function genStage(modeKey, stage, seed) {
    var cfg = stageConfig(modeKey, stage);
    var rng = mulberry32(stageSeed(seed, modeKey, stage));
    var plan = null;
    var i;
    if (cfg.sub === 'mix') {
      plan = [];
      var pool = [];
      for (i = 0; i < Q_PER_STAGE; i++) {
        if (pool.length === 0) pool = shuffle(cfg.subs.slice(), rng);
        plan.push(pool.pop());
      }
    }
    var questions = [];
    for (i = 0; i < Q_PER_STAGE; i++) {
      var sub = plan ? plan[i] : cfg.sub;
      var q = genQuestion(modeKey, sub, cfg, rng);
      q.mode = modeKey;
      q.stage = stage;
      q.index = i;
      questions.push(q);
    }
    return { mode: modeKey, stage: stage, seed: seed >>> 0, questions: questions };
  }

  function endlessQuestion(solved, seed) {
    var rng = mulberry32(endlessSeed(seed, solved));
    var mode = MODE_ORDER[randInt(rng, 0, MODE_ORDER.length - 1)];
    var stage = Math.min(STAGES, 1 + Math.floor(solved / 4));
    var cfg = stageConfig(mode, stage);
    var sub = cfg.sub === 'mix' ? cfg.subs[randInt(rng, 0, cfg.subs.length - 1)] : cfg.sub;
    var q = genQuestion(mode, sub, cfg, rng);
    q.mode = mode;
    q.stage = stage;
    q.index = solved;
    q.endless = true;
    return q;
  }

  // ---------------------------------------------------------------- 보상 · 저장
  function stageReward(rounds) {
    var stars = 0, carrots = 0, i;
    for (i = 0; i < rounds.length; i++) {
      stars += STAR_PER_CORRECT + (rounds[i].firstTry ? STAR_FIRST_TRY_BONUS : 0);
      carrots += CARROT_PER_CORRECT;
    }
    stars += STAGE_CLEAR_STARS;
    carrots += STAGE_CLEAR_CARROTS;
    return { stars: stars, carrots: carrots };
  }

  function endlessReward(solved) {
    var bonus = (solved > 0 && solved % ENDLESS_BONUS_EVERY === 0) ? ENDLESS_BONUS_STARS : 0;
    return { stars: STAR_PER_CORRECT + bonus, carrots: 1, bonus: bonus };
  }

  function emptyBest() {
    return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }

  function newSave() {
    return {
      v: 1,
      stars: 0,
      totalStars: 0,
      carrots: 0,
      progress: { count: 1, ten: 1, add: 1, sub: 1 },
      stageBest: { count: emptyBest(), ten: emptyBest(), add: emptyBest(), sub: emptyBest() },
      stickers: [],
      board: [],
      nextUid: 1,
      muted: false,
      best: 0,
      plays: 0
    };
  }

  function sanitizeSave(raw) {
    var base = newSave();
    if (!raw || typeof raw !== 'object') return base;
    var nums = ['stars', 'totalStars', 'carrots', 'nextUid', 'best', 'plays'];
    var i;
    for (i = 0; i < nums.length; i++) {
      var k = nums[i];
      if (typeof raw[k] === 'number' && isFinite(raw[k]) && raw[k] >= 0) {
        base[k] = Math.floor(raw[k]);
      }
    }
    if (typeof raw.muted === 'boolean') base.muted = raw.muted;
    if (raw.progress && typeof raw.progress === 'object') {
      for (i = 0; i < MODE_ORDER.length; i++) {
        var mk = MODE_ORDER[i];
        var p = raw.progress[mk];
        if (typeof p === 'number' && isFinite(p)) base.progress[mk] = clamp(Math.floor(p), 1, STAGES);
      }
    }
    if (raw.stageBest && typeof raw.stageBest === 'object') {
      for (i = 0; i < MODE_ORDER.length; i++) {
        var mk2 = MODE_ORDER[i];
        var arr = raw.stageBest[mk2];
        if (Array.isArray(arr)) {
          for (var j = 0; j < STAGES; j++) {
            var v = arr[j];
            if (typeof v === 'number' && isFinite(v) && v >= 0) base.stageBest[mk2][j] = Math.floor(v);
          }
        }
      }
    }
    if (Array.isArray(raw.stickers)) {
      for (i = 0; i < raw.stickers.length; i++) {
        var sid = raw.stickers[i];
        if (typeof sid === 'string' && stickerById(sid) && base.stickers.indexOf(sid) < 0) {
          base.stickers.push(sid);
        }
      }
    }
    if (Array.isArray(raw.board)) {
      for (i = 0; i < raw.board.length; i++) {
        var e = raw.board[i];
        if (!e || typeof e !== 'object') continue;
        if (typeof e.id !== 'string' || !stickerById(e.id)) continue;
        if (base.stickers.indexOf(e.id) < 0) continue;
        if (typeof e.x !== 'number' || typeof e.y !== 'number') continue;
        base.board.push({
          uid: (typeof e.uid === 'number' ? e.uid : base.nextUid++),
          id: e.id,
          x: clamp(e.x, 0.04, 0.96),
          y: clamp(e.y, 0.04, 0.96)
        });
      }
      var maxUid = 0;
      for (i = 0; i < base.board.length; i++) maxUid = Math.max(maxUid, base.board[i].uid);
      base.nextUid = Math.max(base.nextUid, maxUid + 1);
    }
    return base;
  }

  function recordStage(save, mode, stage, rounds) {
    var r = stageReward(rounds);
    save.stars += r.stars;
    save.totalStars += r.stars;
    save.carrots += r.carrots;
    var prev = save.stageBest[mode][stage - 1];
    if (r.stars > prev) save.stageBest[mode][stage - 1] = r.stars;
    if (stage + 1 <= STAGES && save.progress[mode] < stage + 1) save.progress[mode] = stage + 1;
    save.plays += 1;
    return {
      stars: r.stars,
      carrots: r.carrots,
      newBest: r.stars > prev,
      best: Math.max(prev, r.stars),
      nextStage: stage < STAGES ? stage + 1 : null
    };
  }

  function recordEndless(save, reward) {
    save.stars += reward.stars;
    save.totalStars += reward.stars;
    save.carrots += reward.carrots;
    save.plays += 1;
  }

  function stickerById(id) {
    for (var i = 0; i < STICKERS.length; i++) if (STICKERS[i].id === id) return STICKERS[i];
    return null;
  }

  function stickerOwned(save, id) {
    return save.stickers.indexOf(id) >= 0;
  }

  function unlockSticker(save, id) {
    if (!stickerById(id)) return { ok: false, reason: 'unknown' };
    if (stickerOwned(save, id)) return { ok: false, reason: 'owned' };
    if (save.stars < STICKER_COST) return { ok: false, reason: 'stars', need: STICKER_COST - save.stars };
    save.stars -= STICKER_COST;
    save.stickers.push(id);
    return { ok: true, left: save.stars, cost: STICKER_COST };
  }

  function placeSticker(save, id, x, y) {
    if (!stickerOwned(save, id)) return null;
    var entry = {
      uid: save.nextUid++,
      id: id,
      x: clamp(x, 0.04, 0.96),
      y: clamp(y, 0.04, 0.96)
    };
    save.board.push(entry);
    return entry;
  }

  function moveSticker(save, uid, x, y) {
    for (var i = 0; i < save.board.length; i++) {
      if (save.board[i].uid === uid) {
        save.board[i].x = clamp(x, 0.04, 0.96);
        save.board[i].y = clamp(y, 0.04, 0.96);
        return save.board[i];
      }
    }
    return null;
  }

  function removeSticker(save, uid) {
    for (var i = 0; i < save.board.length; i++) {
      if (save.board[i].uid === uid) {
        save.board.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  function clearBoard(save) {
    var n = save.board.length;
    save.board = [];
    return n;
  }

  // ---------------------------------------------------------------- 자체 점검
  function validateQuestion(q) {
    var errors = [];
    if (!q || typeof q !== 'object') return { ok: false, errors: ['no question'] };
    if (typeof q.prompt !== 'string' || q.prompt.length < 4) errors.push('prompt');
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 4) errors.push('option-count');
    var seen = {};
    var found = false;
    for (var i = 0; i < (q.options || []).length; i++) {
      var o = q.options[i];
      if (!o || (typeof o.v !== 'number' && typeof o.v !== 'string')) { errors.push('option-value'); continue; }
      var key = String(o.v);
      if (seen[key]) errors.push('option-dup');
      seen[key] = true;
      if (String(o.v) === String(q.answer)) found = true;
      if (typeof o.v === 'number' && (o.v < 0 || o.v > 20)) errors.push('option-range');
    }
    if (!found) errors.push('answer-not-in-options');
    if (!q.hint || typeof q.hint.text !== 'string' || !Array.isArray(q.hint.groups)) {
      errors.push('hint');
    } else {
      for (var g = 0; g < q.hint.groups.length; g++) {
        var gr = q.hint.groups[g];
        if (typeof gr.key !== 'string' || typeof gr.count !== 'number' || gr.count < 0) errors.push('hint-group');
      }
    }
    if (typeof q.answer === 'number' && (q.answer < 0 || q.answer > 20)) errors.push('answer-range');
    if (q.kind === 'count' && q.sub === 'count') {
      if (q.data.n < 1 || q.data.n > 20) errors.push('count-range');
      if (q.hint.groups[0].count !== q.data.n) errors.push('count-hint');
    }
    if (q.kind === 'count' && q.sub === 'basket') {
      var a = q.data.a, b = q.data.b;
      var want = a === b ? 'S' : (q.data.more ? (a > b ? 'L' : 'R') : (a < b ? 'L' : 'R'));
      if (q.answer !== want) errors.push('basket-answer');
      if (q.hint.groups[0].count !== a || q.hint.groups[1].count !== b) errors.push('basket-hint');
    }
    if (q.kind === 'count' && q.sub === 'sequence') {
      var nums = q.data.nums;
      var seqOk = true;
      for (var s = 1; s < nums.length; s++) if (nums[s] !== nums[s - 1] + 1) seqOk = false;
      if (!seqOk) errors.push('sequence-order');
      if (nums[q.data.blank] !== q.answer) errors.push('sequence-answer');
    }
    if (q.kind === 'count' && q.sub === 'symbol') {
      var sa = q.data.a, sb = q.data.b;
      var sym = sa > sb ? '>' : (sa < sb ? '<' : '=');
      if (q.answer !== sym) errors.push('symbol-answer');
      if (q.hint.groups[0].count !== sa || q.hint.groups[1].count !== sb) errors.push('symbol-hint');
    }
    if (q.kind === 'ten') {
      if (q.data.n < 1 || q.data.n > 9) errors.push('ten-n');
      if (q.answer !== 10 - q.data.n) errors.push('ten-answer');
      if (q.hint.groups.length !== 1 || q.hint.groups[0].count !== q.answer) errors.push('ten-hint');
    }
    if (q.kind === 'add') {
      if (q.data.a + q.data.b !== q.answer) errors.push('add-sum');
      if (q.hint.groups[0].count !== q.data.a || q.hint.groups[1].count !== q.data.b) errors.push('add-hint');
    }
    if (q.kind === 'sub') {
      if (q.data.n - q.data.k !== q.answer) errors.push('sub-diff');
      if (q.hint.groups.length > 0 && q.hint.groups[0].count !== q.answer) errors.push('sub-hint');
    }
    return { ok: errors.length === 0, errors: errors };
  }

  function selfCheck() {
    var out = [];
    function add(name, ok, detail) { out.push({ name: name, ok: !!ok, detail: detail || '' }); }

    add('놀이 4종 정의', MODES.length === 4, String(MODES.length));
    add('스테이지 10 × 4', MODE_ORDER.every(function (m) {
      return STAGE_CFG[m].length === STAGES;
    }), MODE_ORDER.map(function (m) { return STAGE_CFG[m].length; }).join(','));
    add('스티커 24종', STICKERS.length === 24, String(STICKERS.length));
    add('스티커 아이디 고유', (function () {
      var seen = {};
      for (var i = 0; i < STICKERS.length; i++) {
        if (seen[STICKERS[i].id]) return false;
        seen[STICKERS[i].id] = 1;
      }
      return true;
    })());

    var total = 0, bad = 0, badList = [];
    var seeds = [1, 7, 99];
    var answerOk = true, optOk = true, noTimer = true;
    for (var mi = 0; mi < MODE_ORDER.length; mi++) {
      for (var st = 1; st <= STAGES; st++) {
        for (var si = 0; si < seeds.length; si++) {
          var stage = genStage(MODE_ORDER[mi], st, seeds[si]);
          if (stage.questions.length !== Q_PER_STAGE) answerOk = false;
          for (var qi = 0; qi < stage.questions.length; qi++) {
            total++;
            var q = stage.questions[qi];
            var v = validateQuestion(q);
            if (!v.ok) { bad++; if (badList.length < 4) badList.push(MODE_ORDER[mi] + st + ':' + q.sub + ':' + v.errors.join('/')); }
            if (q.options.length < 3 || q.options.length > 4) optOk = false;
            if (['count', 'ten', 'add', 'sub'].indexOf(q.kind) < 0) answerOk = false;
          }
        }
      }
    }
    add('전체 문제 생성 ' + total + '개 유효', bad === 0, badList.join(' | '));
    add('모든 스테이지 5문제', answerOk, String(total));
    add('보기 3~4개', optOk);
    add('시간 제한 없음(라운드 시간 필드 없음)', noTimer && !('time' in (genStage('add', 1, 1).questions[0])));

    // 개수 세기 범위
    var maxN = 0, minN = 99;
    for (var si2 = 0; si2 < 60; si2++) {
      var qc = genStage('count', 7, si2 + 1).questions[0];
      if (qc.sub === 'count') { maxN = Math.max(maxN, qc.data.n); minN = Math.min(minN, qc.data.n); }
    }
    add('개수 1~20 범위', minN >= 1 && maxN <= 20, minN + '~' + maxN);

    // 덧셈 합 범위
    var sums = [];
    for (var s3 = 0; s3 < 40; s3++) {
      var qa = genStage('add', 4, s3 + 1).questions;
      for (var k = 0; k < qa.length; k++) sums.push(qa[k].answer);
    }
    add('덧셈 4단계 합 6~10', Math.min.apply(null, sums) >= 6 && Math.max.apply(null, sums) <= 10,
      Math.min.apply(null, sums) + '~' + Math.max.apply(null, sums));

    // 뺄셈 결과 범위
    var subs = [];
    for (var s4 = 0; s4 < 40; s4++) {
      var qs = genStage('sub', 3, s4 + 1).questions;
      for (var k2 = 0; k2 < qs.length; k2++) subs.push(qs[k2].answer);
    }
    add('뺄셈 3단계 결과 1~9', Math.min.apply(null, subs) >= 1 && Math.max.apply(null, subs) <= 9,
      Math.min.apply(null, subs) + '~' + Math.max.apply(null, subs));

    // 10 만들기 정답
    var tenOk = true;
    for (var s5 = 0; s5 < 30; s5++) {
      var qt = genStage('ten', 4, s5 + 1).questions;
      for (var k3 = 0; k3 < qt.length; k3++) if (qt[k3].answer !== 10 - qt[k3].data.n) tenOk = false;
    }
    add('10 만들기 정답 = 10-n', tenOk);

    // 같은 시드 = 같은 문제
    var g1 = JSON.stringify(genStage('add', 6, 42));
    var g2 = JSON.stringify(genStage('add', 6, 42));
    add('같은 시드 재현성', g1 === g2);

    // 보상
    var rw = stageReward([{ firstTry: true }, { firstTry: true }, { firstTry: true }, { firstTry: true }, { firstTry: true }]);
    add('만점 보상 별 15', rw.stars === 15, String(rw.stars));
    var rw2 = stageReward([{ firstTry: false }, { firstTry: false }, { firstTry: false }, { firstTry: false }, { firstTry: false }]);
    add('힌트 사용 보상 별 10', rw2.stars === 10, String(rw2.stars));

    // 저장 · 스티커
    var sv = newSave();
    sv.stars = 7;
    add('스티커 해금', unlockSticker(sv, 'rabbit').ok && sv.stars === 4 && stickerOwned(sv, 'rabbit'));
    add('같은 스티커 중복 불가', unlockSticker(sv, 'rabbit').reason === 'owned');
    var sv2 = newSave(); sv2.stars = 2;
    add('별 부족 거부', unlockSticker(sv2, 'bear').reason === 'stars');
    var sv3 = newSave(); sv3.stars = 9;
    unlockSticker(sv3, 'rabbit');
    var pl = placeSticker(sv3, 'rabbit', 0.5, 0.4);
    add('스티커 붙이기', !!pl && sv3.board.length === 1 && pl.x === 0.5);
    var mv = moveSticker(sv3, pl.uid, 0.2, 0.8);
    add('스티커 옮기기', !!mv && Math.abs(sv3.board[0].x - 0.2) < 1e-9);
    add('미보유 스티커 붙이기 거부', placeSticker(sv3, 'crown', 0.5, 0.5) === null);
    add('스티커 떼기', removeSticker(sv3, pl.uid) && sv3.board.length === 0);

    // 저장 정리
    var sanit = sanitizeSave({ stars: 12.7, progress: { count: 99 }, stickers: ['rabbit', 'nope'], board: [{ id: 'rabbit', x: 2, y: -1 }] });
    add('저장값 정리', sanit.stars === 12 && sanit.progress.count === 10 &&
      sanit.stickers.length === 1 && sanit.board[0].x <= 0.96 && sanit.board[0].y >= 0.04);

    // 무한 놀이
    var eq = endlessQuestion(0, 5);
    var eq2 = endlessQuestion(37, 5);
    add('무한 놀이 문제 생성', validateQuestion(eq).ok && validateQuestion(eq2).ok);
    var er = endlessReward(10);
    add('무한 놀이 10문제 보너스', er.stars === 6 && er.carrots === 1, er.stars + '/' + er.carrots);

    return out;
  }

  // ---------------------------------------------------------------- 내보내기
  var API = {
    STAGES: STAGES,
    Q_PER_STAGE: Q_PER_STAGE,
    STICKER_COST: STICKER_COST,
    STAR_PER_CORRECT: STAR_PER_CORRECT,
    STAR_FIRST_TRY_BONUS: STAR_FIRST_TRY_BONUS,
    CARROT_PER_CORRECT: CARROT_PER_CORRECT,
    STAGE_CLEAR_STARS: STAGE_CLEAR_STARS,
    STAGE_CLEAR_CARROTS: STAGE_CLEAR_CARROTS,
    ENDLESS_BONUS_EVERY: ENDLESS_BONUS_EVERY,
    ENDLESS_BONUS_STARS: ENDLESS_BONUS_STARS,
    SAVE_KEY: SAVE_KEY,
    HINT_STEP_MS: HINT_STEP_MS,
    MODES: MODES,
    MODE_ORDER: MODE_ORDER,
    ITEMS: ITEMS,
    STICKERS: STICKERS,
    STAGE_CFG: STAGE_CFG,
    mulberry32: mulberry32,
    randInt: randInt,
    shuffle: shuffle,
    pickOptions: pickOptions,
    stageSeed: stageSeed,
    endlessSeed: endlessSeed,
    stageConfig: stageConfig,
    genStage: genStage,
    genQuestion: genQuestion,
    endlessQuestion: endlessQuestion,
    stageReward: stageReward,
    endlessReward: endlessReward,
    newSave: newSave,
    sanitizeSave: sanitizeSave,
    recordStage: recordStage,
    recordEndless: recordEndless,
    stickerById: stickerById,
    stickerOwned: stickerOwned,
    unlockSticker: unlockSticker,
    placeSticker: placeSticker,
    moveSticker: moveSticker,
    removeSticker: removeSticker,
    clearBoard: clearBoard,
    validateQuestion: validateQuestion,
    selfCheck: selfCheck
  };

  global.MathCore = API;
})(typeof window !== 'undefined' ? window : this);
