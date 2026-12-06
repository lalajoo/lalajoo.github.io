/* ============================================================================
 * 솔리테어 트라이픽스 — core.js
 * ----------------------------------------------------------------------------
 * 규칙 · 카드 배치 · 딜 생성(역산) · 게임 엔진 · 자체 점검
 * 외부 의존 없음. 브라우저와 Capacitor 웹뷰에서 그대로 동작한다.
 * ==========================================================================*/
(function (global) {
  'use strict';

  /* ------------------------------------------------------------- 상수 */
  var SUITS = ['S', 'H', 'D', 'C'];
  var SUIT_GLYPH = { S: '\u2660', H: '\u2665', D: '\u2666', C: '\u2663' };
  var LABEL = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  var TUNING = {
    stageCount: 30,
    comboStep: 5,        // 5콤보마다 보상
    reserveCount: 3,     // 덱 +1 보상용 예비 카드
    wildPerStage: 1,     // 스테이지 기본 와일드카드
    undoPerStage: 3,     // 스테이지 기본 되돌리기
    maxHistory: 80,
    star2: { mul: 11, add: 100 },
    star3: { mul: 18, add: 200 }
  };

  function wrap(r) { return r < 1 ? 13 : (r > 13 ? 1 : r); }
  function rankLabel(r) { return LABEL[r] || '?'; }
  function suitGlyph(s) { return SUIT_GLYPH[s] || '?'; }
  function isRed(suit) { return suit === 'H' || suit === 'D'; }
  function cardName(c) { return rankLabel(c.rank) + suitGlyph(c.suit); }

  function seq(start, count) {
    var out = [];
    for (var i = 0; i < count; i++) out.push(start + i * 2);
    return out;
  }

  /* --------------------------------------------------- 카드 배치(레이아웃)
   * x 는 반 카드 단위(2 = 카드 한 장 폭), y 는 아래에서부터의 줄.
   * 바로 위 줄(y+1)에서 |dx| <= 1 인 카드가 아래 카드를 덮는다. */
  var LAYOUTS = {
    line: {
      name: '산책길',
      rows: [seq(0, 12)]
    },
    ridge: {
      name: '능선',
      rows: [seq(0, 12), seq(1, 11)]
    },
    hills: {
      name: '세 언덕',
      rows: [seq(0, 10), [1, 3, 7, 9, 13, 15], [2, 8, 14]]
    },
    tripeaks: {
      name: '트라이픽스',
      rows: [seq(0, 10), seq(1, 9), [2, 4, 8, 10, 14, 16]]
    },
    twin: {
      name: '쌍둥이 탑',
      rows: [seq(0, 5).concat(seq(12, 5)),
             seq(1, 4).concat(seq(13, 4)),
             [2, 4, 6, 14, 16, 18]]
    },
    diamond: {
      name: '다이아몬드',
      rows: [[4, 6, 8], [3, 5, 7, 9], [2, 4, 6, 8, 10], [1, 3, 5, 7, 9, 11],
             [2, 4, 6, 8, 10], [3, 5, 7, 9], [4, 6, 8]]
    },
    crown: {
      name: '왕관',
      rows: [seq(0, 10), seq(1, 9), [2, 4, 8, 10, 14, 16], [3, 9, 15]]
    },
    terraces: {
      name: '계단 정원',
      rows: [seq(0, 7), seq(1, 7), seq(2, 7), seq(3, 7)]
    }
  };

  var LAYOUT_KEYS = ['line', 'ridge', 'hills', 'tripeaks', 'twin', 'diamond', 'crown', 'terraces'];

  /* --------------------------------------------------------- 30 스테이지 */
  var STAGES = [
    { n: 1,  layout: 'line',     name: '첫 걸음',        draws: 0, wilds: 2, locks: 0, golds: 0 },
    { n: 2,  layout: 'line',     name: '햇살 산책',      draws: 1, wilds: 1, locks: 0, golds: 0 },
    { n: 3,  layout: 'ridge',    name: '코코넛 능선',    draws: 1, wilds: 1, locks: 0, golds: 0 },
    { n: 4,  layout: 'ridge',    name: '노을 능선',      draws: 2, wilds: 1, locks: 0, golds: 1 },
    { n: 5,  layout: 'hills',    name: '세 언덕',        draws: 1, wilds: 1, locks: 0, golds: 0 },
    { n: 6,  layout: 'hills',    name: '산호 언덕',      draws: 2, wilds: 1, locks: 0, golds: 1 },
    { n: 7,  layout: 'tripeaks', name: '트라이픽스 입문', draws: 1, wilds: 1, locks: 0, golds: 0 },
    { n: 8,  layout: 'tripeaks', name: '라군 피크',      draws: 2, wilds: 1, locks: 0, golds: 1 },
    { n: 9,  layout: 'tripeaks', name: '산호초 피크',    draws: 2, wilds: 1, locks: 1, golds: 1 },
    { n: 10, layout: 'twin',     name: '쌍둥이 탑',      draws: 2, wilds: 1, locks: 0, golds: 1 },
    { n: 11, layout: 'twin',     name: '쌍둥이 등대',    draws: 3, wilds: 1, locks: 1, golds: 1 },
    { n: 12, layout: 'twin',     name: '두 섬의 저녁',   draws: 3, wilds: 1, locks: 1, golds: 2 },
    { n: 13, layout: 'diamond',  name: '다이아몬드 만',  draws: 2, wilds: 1, locks: 0, golds: 1 },
    { n: 14, layout: 'diamond',  name: '라구나 다이아',  draws: 3, wilds: 1, locks: 1, golds: 1 },
    { n: 15, layout: 'diamond',  name: '보석 정원',      draws: 3, wilds: 1, locks: 1, golds: 2 },
    { n: 16, layout: 'crown',    name: '왕관의 섬',      draws: 2, wilds: 1, locks: 0, golds: 1 },
    { n: 17, layout: 'crown',    name: '세 개의 왕관',   draws: 3, wilds: 1, locks: 1, golds: 1 },
    { n: 18, layout: 'crown',    name: '산호 왕관',      draws: 3, wilds: 1, locks: 1, golds: 2 },
    { n: 19, layout: 'crown',    name: '황금 왕관',      draws: 4, wilds: 1, locks: 1, golds: 2 },
    { n: 20, layout: 'terraces', name: '계단 정원',      draws: 2, wilds: 1, locks: 0, golds: 1 },
    { n: 21, layout: 'terraces', name: '테라스 카페',    draws: 3, wilds: 1, locks: 1, golds: 2 },
    { n: 22, layout: 'terraces', name: '노을 테라스',    draws: 3, wilds: 1, locks: 1, golds: 2 },
    { n: 23, layout: 'terraces', name: '리조트 정원',    draws: 4, wilds: 1, locks: 2, golds: 2 },
    { n: 24, layout: 'crown',    name: '자정의 왕관',    draws: 4, wilds: 1, locks: 1, golds: 3 },
    { n: 25, layout: 'diamond',  name: '별빛 다이아',    draws: 4, wilds: 1, locks: 2, golds: 2 },
    { n: 26, layout: 'twin',     name: '쌍둥이 성',      draws: 4, wilds: 1, locks: 2, golds: 3 },
    { n: 27, layout: 'crown',    name: '황금 왕관 II',   draws: 5, wilds: 1, locks: 2, golds: 3 },
    { n: 28, layout: 'terraces', name: '왕실 정원',      draws: 5, wilds: 1, locks: 2, golds: 3 },
    { n: 29, layout: 'twin',     name: '마지막 등대',    draws: 5, wilds: 1, locks: 2, golds: 4 },
    { n: 30, layout: 'crown',    name: '트로피컬 트라이픽스', draws: 6, wilds: 2, locks: 2, golds: 4 }
  ];

  function stageSpec(stage) {
    var i = Math.min(Math.max(1, stage | 0), STAGES.length) - 1;
    return STAGES[i];
  }
  function stageSeed(stage) { return (9173 + (stage | 0) * 7919) >>> 0; }
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function dailySeed(dateStr) { return hashStr('tripeaks:' + (dateStr || '')) >>> 0; }
  function dailyStage(dateStr) {
    var h = dailySeed(dateStr);
    return { layout: LAYOUT_KEYS[h % LAYOUT_KEYS.length], seed: h, name: '오늘의 챌린지' };
  }

  /* --------------------------------------------------------------- 난수 */
  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function cellsOf(layout) {
    var def = LAYOUTS[layout] || LAYOUTS.line;
    var cells = [];
    for (var y = 0; y < def.rows.length; y++) {
      for (var i = 0; i < def.rows[y].length; i++) {
        cells.push({ x: def.rows[y][i], y: y });
      }
    }
    return cells;
  }

  function covers(upper, lower) {
    return upper.y === lower.y + 1 && Math.abs(upper.x - lower.x) <= 1;
  }

  /* ------------------------------------------------------- 딜 생성(역산)
   * 1) 배치 셀을 위에서부터 자유롭게 제거하는 순서를 만든다(실제 플레이 순서).
   * 2) 그 순서를 따라 ±1 사슬이 되도록 카드 숫자를 부여한다(역산 구성).
   * 3) 사슬이 막히면 덱에서 한 장 뽑는 지점을 계획에 넣고, 그 카드의 숫자로
   *    사슬을 이어 붙인다. 이렇게 하면 "이 순서대로 두면 반드시 클리어"라는
   *    증인이 딜과 함께 만들어진다. */
  function generateBoard(stage, seed, specOverride) {
    if (stage == null) stage = 1;
    if (seed == null) seed = stageSeed(stage);
    var spec = specOverride || stageSpec(stage);
    var cells = cellsOf(spec.layout);
    var N = cells.length;
    var rng = mulberry32((seed >>> 0) || 1);

    var live = cells.map(function () { return true; });
    function isCovered(i) {
      for (var j = 0; j < N; j++) {
        if (j === i || !live[j]) continue;
        if (covers(cells[j], cells[i])) return true;
      }
      return false;
    }
    var order = [];
    while (order.length < N) {
      var free = [];
      for (var i = 0; i < N; i++) if (live[i] && !isCovered(i)) free.push(i);
      if (!free.length) break;
      var pick = free[Math.floor(rng() * free.length)];
      order.push(pick);
      live[pick] = false;
    }

    var pool = {};
    for (var r = 1; r <= 13; r++) pool[r] = SUITS.slice();
    function takeRank(rank) {
      var list = pool[rank];
      if (!list || !list.length) return null;
      var k = Math.floor(rng() * list.length);
      return list.splice(k, 1)[0];
    }
    function anyRank() {
      var a = [];
      for (var rr = 1; rr <= 13; rr++) if (pool[rr].length) a.push(rr);
      return a.length ? a[Math.floor(rng() * a.length)] : 0;
    }

    var wasteRank = anyRank();
    var wasteSuit = takeRank(wasteRank);

    var drawAt = {};
    for (var d = 0; d < spec.draws; d++) {
      var p = 1 + Math.floor(rng() * Math.max(1, N - 2));
      if (p > N - 1) p = N - 1;
      drawAt[p] = (drawAt[p] || 0) + 1;
    }

    var rankOfCell = {};
    var suitOfCell = {};
    var drawCards = [];
    var chain = wasteRank;
    for (var ci = 0; ci < N; ci++) {
      var extra = drawAt[ci] || 0;
      for (var e = 0; e < extra; e++) {
        var dr = anyRank();
        if (!dr) return generateBoard(stage, (seed + 7919) >>> 0);
        drawCards.push({ at: ci, rank: dr, suit: takeRank(dr) });
        chain = dr;
      }
      var chosen = null, guard = 0;
      while (chosen == null && guard++ < 60) {
        var opts = [wrap(chain - 1), wrap(chain + 1)];
        if (rng() < 0.5) { var tmp = opts[0]; opts[0] = opts[1]; opts[1] = tmp; }
        for (var o = 0; o < 2; o++) if (pool[opts[o]].length) { chosen = opts[o]; break; }
        if (chosen == null) {
          var fr = anyRank();
          if (!fr) return generateBoard(stage, (seed + 104729) >>> 0);
          drawCards.push({ at: ci, rank: fr, suit: takeRank(fr) });
          chain = fr;
        }
      }
      if (chosen == null) return generateBoard(stage, (seed + 15485863) >>> 0);
      suitOfCell[order[ci]] = takeRank(chosen);
      rankOfCell[order[ci]] = chosen;
      chain = chosen;
    }

    var leftovers = [];
    for (var lr = 1; lr <= 13; lr++) {
      for (var ls = 0; ls < pool[lr].length; ls++) leftovers.push({ rank: lr, suit: pool[lr][ls] });
    }
    for (var li = leftovers.length - 1; li > 0; li--) {
      var lj = Math.floor(rng() * (li + 1));
      var lt = leftovers[li]; leftovers[li] = leftovers[lj]; leftovers[lj] = lt;
    }
    var reserveSrc = leftovers.splice(0, Math.min(TUNING.reserveCount, leftovers.length));

    var cards = [];
    var board = [];
    for (var b = 0; b < N; b++) {
      cards.push({
        id: 'b' + b, rank: rankOfCell[b], suit: suitOfCell[b],
        x: cells[b].x, y: cells[b].y,
        gold: false, lock: false, keyId: null, zone: 'board'
      });
      board.push('b' + b);
    }

    var stockSrc = [{ rank: wasteRank, suit: wasteSuit }];
    for (var di = 0; di < drawCards.length; di++) stockSrc.push({ rank: drawCards[di].rank, suit: drawCards[di].suit });
    for (var si = 0; si < leftovers.length; si++) stockSrc.push(leftovers[si]);

    var stock = [];
    for (var sk = 0; sk < stockSrc.length; sk++) {
      cards.push({ id: 's' + sk, rank: stockSrc[sk].rank, suit: stockSrc[sk].suit, zone: 'stock' });
      stock.push('s' + sk);
    }
    var reserve = [];
    for (var ri = 0; ri < reserveSrc.length; ri++) {
      cards.push({ id: 'r' + ri, rank: reserveSrc[ri].rank, suit: reserveSrc[ri].suit, zone: 'reserve' });
      reserve.push('r' + ri);
    }

    /* 황금 카드 */
    var goldCells = [];
    var goldGuard = 0;
    while (goldCells.length < spec.golds && goldGuard++ < 200) {
      var gc = 1 + Math.floor(rng() * (N - 1));
      if (goldCells.indexOf(gc) < 0) goldCells.push(gc);
    }
    for (var gi = 0; gi < goldCells.length; gi++) cards[goldCells[gi]].gold = true;

    /* 잠긴 카드 — 제거 순서상 앞서는 카드를 열쇠로 삼아 해법이 깨지지 않게 한다 */
    var lockMade = 0, lockGuard = 0;
    while (lockMade < spec.locks && lockGuard++ < 200) {
      var pos = 4 + Math.floor(rng() * Math.max(1, N - 6));
      if (pos > N - 2) pos = N - 2;
      var keyPos = Math.max(1, Math.floor(pos / 2));
      var lockedCell = order[pos];
      var keyCell = order[keyPos];
      if (lockedCell === keyCell) continue;
      var lc = cards[lockedCell], kc = cards[keyCell];
      if (!lc || !kc || lc.lock || kc.lock || lc.gold) continue;
      lc.lock = true;
      lc.keyId = kc.id;
      lockMade++;
    }

    var maxX = 0;
    for (var mx = 0; mx < cells.length; mx++) if (cells[mx].x > maxX) maxX = cells[mx].x;

    var par = {
      star2: Math.round(N * TUNING.star2.mul + TUNING.star2.add),
      star3: Math.round(N * TUNING.star3.mul + TUNING.star3.add)
    };

    return {
      stage: stage, mode: 'stage', layout: spec.layout, layoutName: LAYOUTS[spec.layout].name,
      stageName: spec.name, seed: seed >>> 0, spec: spec,
      cards: cards, board: board, stock: stock, reserve: reserve,
      cells: cells,
      widths: { span: maxX + 2, rows: LAYOUTS[spec.layout].rows.length, count: N },
      par: par,
      plan: {
        order: order.map(function (i) { return 'b' + i; }),
        draws: drawCards.length,
        drawAt: drawCards.map(function (d) { return d.at; }),
        drawnRanks: drawCards.map(function (d) { return d.rank; })
      }
    };
  }

  /* ----------------------------------------------------------- 합성 딜 */
  function syntheticDeal(rows, stockRanks, opts) {
    opts = opts || {};
    var cards = [], board = [], cells = [];
    rows.forEach(function (row, y) {
      row.forEach(function (spec, i) {
        var idx = cards.length;
        cells.push({ x: i * 2, y: y });
        cards.push({
          id: 'b' + idx, rank: spec.rank, suit: spec.suit || SUITS[idx % 4],
          x: i * 2, y: y, gold: !!spec.gold, lock: !!spec.lock,
          keyId: spec.key != null ? 'b' + spec.key : null, zone: 'board'
        });
        board.push('b' + idx);
      });
    });
    var stock = [];
    stockRanks.forEach(function (r, i) {
      cards.push({ id: 's' + i, rank: r, suit: SUITS[i % 4], zone: 'stock' });
      stock.push('s' + i);
    });
    var reserve = [];
    (opts.reserve || [7, 8, 9]).forEach(function (r, i) {
      cards.push({ id: 'r' + i, rank: r, suit: SUITS[(i + 2) % 4], zone: 'reserve' });
      reserve.push('r' + i);
    });
    var maxX = 0;
    cells.forEach(function (c) { if (c.x > maxX) maxX = c.x; });
    var N = board.length;
    return {
      stage: 0, mode: 'test', layout: 'test', layoutName: '테스트', stageName: '테스트',
      seed: 1,
      spec: { n: 0, draws: 0, wilds: opts.wilds != null ? opts.wilds : 1, locks: 0, golds: 0, name: '테스트' },
      cards: cards, board: board, stock: stock, reserve: reserve, cells: cells,
      widths: { span: maxX + 2, rows: rows.length, count: N },
      par: { star2: N * 11 + 100, star3: N * 18 + 200 },
      plan: null
    };
  }

  /* ------------------------------------------------------------- 엔진 */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function Engine(opts) {
    opts = opts || {};
    var stage = opts.stage || 1;
    this.deal = opts.deal || generateBoard(stage, opts.seed != null ? opts.seed : stageSeed(stage));
    this.stage = this.deal.stage;
    this.mode = this.deal.mode || 'stage';
    this.layout = this.deal.layout;
    this.spec = this.deal.spec;
    this.cards = this.deal.cards.map(function (c) { return clone(c); });
    this.byId = {};
    for (var i = 0; i < this.cards.length; i++) this.byId[this.cards[i].id] = this.cards[i];
    this.board = this.deal.board.slice();
    this.stock = this.deal.stock.slice();
    this.reserve = this.deal.reserve.slice();
    this.stockIdx = 0;
    this.reserveIdx = 0;
    this.wasteId = null;
    this.wastePrev = null;
    this.wildActive = false;
    this.combo = 0;
    this.maxCombo = 0;
    this.score = 0;
    this.played = 0;
    this.goldCoins = 0;
    this.wilds = this.spec.wilds != null ? this.spec.wilds : TUNING.wildPerStage;
    this.undos = TUNING.undoPerStage;
    this.bonusDraws = 0;
    this.history = [];
    this.status = 'playing';
    this.lastAction = null;
    this.rewards = { wild: 0, deck: 0 };
    this.draws = 0;

    if (this.stock.length) {
      this.wasteId = this.stock[0];
      this.byId[this.wasteId].zone = 'waste';
      this.stockIdx = 1;
    }
    this._resolve();
  }

  Engine.prototype.rankOf = function (id) {
    var c = this.byId[id];
    return c ? c.rank : 0;
  };
  Engine.prototype.wasteRank = function () {
    return this.wasteId ? this.rankOf(this.wasteId) : 0;
  };
  Engine.prototype.wasteCard = function () {
    return this.wasteId ? this.byId[this.wasteId] : null;
  };
  Engine.prototype.isFree = function (id) {
    var c = this.byId[id];
    if (!c || c.zone !== 'board') return false;
    for (var i = 0; i < this.board.length; i++) {
      var o = this.byId[this.board[i]];
      if (!o || o.zone !== 'board' || o.id === id) continue;
      if (covers(o, c)) return false;
    }
    return true;
  };
  Engine.prototype.isLocked = function (id) {
    var c = this.byId[id];
    if (!c || !c.lock) return false;
    var k = c.keyId ? this.byId[c.keyId] : null;
    return !k || k.zone !== 'gone';
  };
  Engine.prototype.rankOk = function (rank, base) {
    if (!base) return false;
    return rank === wrap(base - 1) || rank === wrap(base + 1);
  };
  Engine.prototype.canPlay = function (id) {
    var c = this.byId[id];
    if (!c || c.zone !== 'board') return false;
    if (!this.isFree(id)) return false;
    if (this.isLocked(id)) return false;
    if (this.wildActive) return true;
    return this.rankOk(c.rank, this.wasteRank());
  };
  Engine.prototype.freeIds = function () {
    var out = [];
    for (var i = 0; i < this.board.length; i++) {
      var id = this.board[i];
      if (this.byId[id].zone === 'board' && this.isFree(id)) out.push(id);
    }
    return out;
  };
  Engine.prototype.playableIds = function () {
    var out = [];
    var f = this.freeIds();
    for (var i = 0; i < f.length; i++) if (this.canPlay(f[i])) out.push(f[i]);
    return out;
  };
  Engine.prototype.remaining = function () {
    var n = 0;
    for (var i = 0; i < this.board.length; i++) if (this.byId[this.board[i]].zone === 'board') n++;
    return n;
  };
  Engine.prototype.lockedCount = function () {
    var n = 0;
    for (var i = 0; i < this.board.length; i++) {
      var id = this.board[i];
      if (this.byId[id].zone === 'board' && this.isLocked(id)) n++;
    }
    return n;
  };
  Engine.prototype.canDraw = function () {
    return this.stockIdx < this.stock.length || (this.bonusDraws > 0 && this.reserveIdx < this.reserve.length);
  };
  Engine.prototype.stockLeft = function () {
    return Math.max(0, this.stock.length - this.stockIdx);
  };
  Engine.prototype.isStuck = function () {
    if (this.status !== 'playing') return false;
    if (this.remaining() <= 0) return false;
    if (this.playableIds().length > 0) return false;
    if (this.canDraw()) return false;
    if (this.wilds > 0 && this.freeIds().length > 0) return false;
    return true;
  };
  Engine.prototype.stars = function () {
    if (this.status !== 'won') return 0;
    if (this.score >= this.deal.par.star3) return 3;
    if (this.score >= this.deal.par.star2) return 2;
    return 1;
  };

  Engine.prototype._snap = function () {
    var zones = {};
    for (var i = 0; i < this.cards.length; i++) zones[this.cards[i].id] = this.cards[i].zone;
    this.history.push({
      zones: zones, wasteId: this.wasteId, stockIdx: this.stockIdx, reserveIdx: this.reserveIdx,
      combo: this.combo, maxCombo: this.maxCombo, score: this.score, played: this.played,
      goldCoins: this.goldCoins, wilds: this.wilds, bonusDraws: this.bonusDraws,
      wildActive: this.wildActive, status: this.status, draws: this.draws,
      rewards: { wild: this.rewards.wild, deck: this.rewards.deck }
    });
    if (this.history.length > TUNING.maxHistory) this.history.shift();
  };
  Engine.prototype._restore = function (s) {
    for (var id in s.zones) if (Object.prototype.hasOwnProperty.call(s.zones, id)) this.byId[id].zone = s.zones[id];
    this.wasteId = s.wasteId;
    this.stockIdx = s.stockIdx;
    this.reserveIdx = s.reserveIdx;
    this.combo = s.combo;
    this.maxCombo = s.maxCombo;
    this.score = s.score;
    this.played = s.played;
    this.goldCoins = s.goldCoins;
    this.wilds = s.wilds;
    this.bonusDraws = s.bonusDraws;
    this.wildActive = s.wildActive;
    this.status = s.status;
    this.draws = s.draws;
    this.rewards = { wild: s.rewards.wild, deck: s.rewards.deck };
  };

  Engine.prototype._resolve = function () {
    if (this.remaining() <= 0) {
      this.status = 'won';
      this.score += 150 + (this.undos > 0 ? 30 : 0);
    } else if (this.isStuck()) {
      this.status = 'lost';
    }
  };

  Engine.prototype.play = function (id) {
    if (this.status !== 'playing') return { ok: false, reason: 'over' };
    var c = this.byId[id];
    if (!c || c.zone !== 'board') return { ok: false, reason: 'gone' };
    if (!this.isFree(id)) return { ok: false, reason: 'covered' };
    if (this.isLocked(id)) return { ok: false, reason: 'locked' };
    if (!this.wildActive && !this.rankOk(c.rank, this.wasteRank())) return { ok: false, reason: 'rank' };

    this._snap();
    var viaWild = this.wildActive;
    this.wildActive = false;
    c.zone = 'gone';
    this.wasteId = id;
    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.played += 1;

    var gain = 10 + Math.min(this.combo - 1, 9) * 4;
    if (c.gold) { gain += 50; this.goldCoins += 25; }
    this.score += gain;

    var reward = null;
    if (this.combo % TUNING.comboStep === 0) {
      var tier = this.combo / TUNING.comboStep;
      if (tier % 2 === 1) { this.wilds += 1; this.rewards.wild += 1; reward = 'wild'; }
      else { this.bonusDraws += 1; this.rewards.deck += 1; reward = 'deck'; }
    }
    this.lastAction = {
      type: 'play', id: id, gain: gain, reward: reward, combo: this.combo,
      gold: !!c.gold, wild: viaWild, card: cardName(c)
    };
    this._resolve();
    return {
      ok: true, gain: gain, reward: reward, combo: this.combo,
      status: this.status, gold: !!c.gold, stars: this.stars()
    };
  };

  Engine.prototype.draw = function () {
    if (this.status !== 'playing') return { ok: false, reason: 'over' };
    if (!this.canDraw()) return { ok: false, reason: 'empty' };
    this._snap();
    var from = 'stock';
    if (this.stockIdx < this.stock.length) {
      this.wasteId = this.stock[this.stockIdx];
      this.stockIdx += 1;
    } else {
      this.bonusDraws -= 1;
      this.wasteId = this.reserve[this.reserveIdx];
      this.reserveIdx += 1;
      from = 'reserve';
    }
    this.byId[this.wasteId].zone = 'waste';
    this.combo = 0;
    this.wildActive = false;
    this.draws += 1;
    this.lastAction = { template: 'draw', type: 'draw', from: from };
    this._resolve();
    return { ok: true, from: from, rank: this.wasteRank(), status: this.status };
  };

  Engine.prototype.useWild = function () {
    if (this.status !== 'playing') return { ok: false, reason: 'over' };
    if (this.wilds <= 0) return { ok: false, reason: 'none' };
    if (this.wildActive) return { ok: false, reason: 'active' };
    if (this.freeIds().length === 0) return { ok: false, reason: 'nofree' };
    this._snap();
    this.wilds -= 1;
    this.wildActive = true;
    this.score += 5;
    this.lastAction = { type: 'wild' };
    return { ok: true, wilds: this.wilds };
  };

  Engine.prototype.undo = function () {
    if (this.status === 'won') return { ok: false, reason: 'over' };
    if (!this.history.length) return { ok: false, reason: 'none' };
    if (this.undos <= 0) return { ok: false, reason: 'spent' };
    var s = this.history.pop();
    this._restore(s);
    this.undos = Math.max(0, this.undos - 1);
    this.status = 'playing';
    this.lastAction = { type: 'undo' };
    return { ok: true, undos: this.undos };
  };

  Engine.prototype.state = function () {
    return {
      stage: this.stage, mode: this.mode, layout: this.layout,
      score: this.score, combo: this.combo, maxCombo: this.maxCombo,
      board: this.remaining(), free: this.freeIds().length, playable: this.playableIds().length,
      locked: this.lockedCount(), stock: this.stockLeft(), bonusDraws: this.bonusDraws,
      wilds: this.wilds, wildActive: this.wildActive, undos: this.undos,
      played: this.played, goldCoins: this.goldCoins, draws: this.draws,
      status: this.status, waste: this.wasteId ? cardName(this.wasteCard()) : '',
      wasteId: this.wasteId, wasteRank: this.wasteRank(),
      stars: this.stars(), rewards: { wild: this.rewards.wild, deck: this.rewards.deck }
    };
  };

  /* --------------------------------------------------------- 자체 점검 */
  function selfTest() {
    var out = [];
    function t(name, fn) {
      var ok = false, detail = '';
      try {
        var r = fn();
        if (r && typeof r === 'object') { ok = !!r.ok; detail = r.detail || ''; }
        else { ok = !!r; detail = ''; }
      } catch (e) {
        ok = false;
        detail = String(e && e.message ? e.message : e);
      }
      out.push({ name: name, ok: ok, detail: detail });
    }

    t('A↔K 순환 (wrap)', function () {
      return { ok: wrap(14) === 1 && wrap(0) === 13 && wrap(13) === 13, detail: wrap(14) + '/' + wrap(0) };
    });
    t('±1 판정 (2는 A 위, 3은 A 위 아님)', function () {
      return { ok: Engine.prototype.rankOk(2, 1) && !Engine.prototype.rankOk(3, 1), detail: 'rankOk(2,1)' };
    });
    t('K 위에 A, A 위에 K 허용', function () {
      return { ok: Engine.prototype.rankOk(1, 13) && Engine.prototype.rankOk(13, 1) };
    });
    t('덮는 관계 판정 (반 칸 겹침)', function () {
      return {
        ok: covers({ x: 3, y: 1 }, { x: 2, y: 0 }) && covers({ x: 3, y: 1 }, { x: 4, y: 0 }) &&
            !covers({ x: 5, y: 1 }, { x: 2, y: 0 }) && !covers({ x: 2, y: 0 }, { x: 3, y: 1 })
      };
    });
    t('레이아웃 8종 · 셀 수', function () {
      var want = { line: 12, ridge: 23, hills: 19, tripeaks: 25, twin: 24, diamond: 30, crown: 28, terraces: 28 };
      var bad = [];
      LAYOUT_KEYS.forEach(function (k) {
        if (cellsOf(k).length !== want[k]) bad.push(k + '=' + cellsOf(k).length);
      });
      return { ok: bad.length === 0, detail: bad.length ? bad.join(',') : '8종 일치' };
    });
    t('모든 배치: 위층 카드는 아래에 받침이 있음', function () {
      var bad = [];
      LAYOUT_KEYS.forEach(function (k) {
        var cells = cellsOf(k);
        cells.forEach(function (c) {
          if (c.y === 0) return;
          var support = cells.some(function (o) { return o.y === c.y - 1 && Math.abs(o.x - c.x) <= 1; });
          if (!support) bad.push(k + ':' + c.x + ',' + c.y);
        });
      });
      return { ok: bad.length === 0, detail: bad.slice(0, 3).join(' ') };
    });
    t('모든 배치: 시작할 때 집을 수 있는 카드 ≥ 1', function () {
      var bad = [];
      LAYOUT_KEYS.forEach(function (k) {
        var cells = cellsOf(k);
        var free = cells.filter(function (c) {
          return !cells.some(function (o) { return covers(o, c); });
        });
        if (!free.length) bad.push(k);
      });
      return { ok: bad.length === 0, detail: bad.join(',') };
    });
    t('스테이지 30개 정의', function () {
      return { ok: STAGES.length === TUNING.stageCount, detail: STAGES.length + '개' };
    });
    t('스테이지 정의: 배치·보상·특수카드 유효', function () {
      var bad = [];
      STAGES.forEach(function (s) {
        if (!LAYOUTS[s.layout]) bad.push(s.n + ':layout');
        if (s.draws < 0 || s.draws > 8) bad.push(s.n + ':draws');
        if (s.locks < 0 || s.locks > 2) bad.push(s.n + ':locks');
        if (s.golds < 0 || s.golds > 4) bad.push(s.n + ':golds');
      });
      return { ok: bad.length === 0, detail: bad.join(',') };
    });
    t('1탄은 12장 모두 앞면(전부 집을 수 있음)', function () {
      var e = new Engine({ stage: 1 });
      return { ok: e.freeIds().length === 12 && e.remaining() === 12, detail: 'free=' + e.freeIds().length };
    });
    t('30탄 딜: 카드 52장 · 중복 없음 · 숫자별 4장', function () {
      var bad = [];
      for (var s = 1; s <= 30; s++) {
        var d = generateBoard(s, stageSeed(s));
        if (d.cards.length !== 52) { bad.push(s + ':n=' + d.cards.length); continue; }
        var seen = {}, ranks = {};
        d.cards.forEach(function (c) {
          var key = c.rank + c.suit;
          if (seen[key]) bad.push(s + ':dup' + key);
          seen[key] = 1;
          ranks[c.rank] = (ranks[c.rank] || 0) + 1;
        });
        for (var r = 1; r <= 13; r++) if ((ranks[r] || 0) !== 4) bad.push(s + ':r' + r + '=' + (ranks[r] || 0));
        if (d.board.length + d.stock.length + d.reserve.length !== 52) bad.push(s + ':zone');
      }
      return { ok: bad.length === 0, detail: bad.slice(0, 4).join(',') };
    });
    t('같은 시드 → 같은 딜', function () {
      var a = JSON.stringify(generateBoard(12, 424242));
      var b = JSON.stringify(generateBoard(12, 424242));
      return { ok: a === b };
    });
    t('다른 시드 → 다른 딜', function () {
      var a = generateBoard(12, 424242).board.map(function (id) { return generateBoard(12, 424242).cards.filter(function (c) { return c.id === id; })[0].rank; }).join(',');
      var d2 = generateBoard(12, 999);
      var b = d2.board.map(function (id) { return d2.cards.filter(function (c) { return c.id === id; })[0].rank; }).join(',');
      return { ok: a !== b };
    });
    t('딜의 증인(역산 사슬)이 규칙을 지킴', function () {
      var bad = [];
      for (var s = 1; s <= 12; s++) {
        var d = generateBoard(s, stageSeed(s));
        var res = verifyPlan(d);
        if (!res.ok) bad.push(s + ':' + res.detail);
      }
      return { ok: bad.length === 0, detail: bad.slice(0, 3).join(' ') };
    });
    t('특수 카드: 잠금은 열쇠 카드가 제거 순서상 앞섬', function () {
      var bad = [];
      for (var s = 1; s <= 30; s++) {
        var d = generateBoard(s, stageSeed(s));
        var posOf = {};
        (d.plan.order || []).forEach(function (id, i) { posOf[id] = i; });
        d.cards.forEach(function (c) {
          if (!c.lock) return;
          if (posOf[c.id] == null || posOf[c.keyId] == null) { bad.push(s + ':missing'); return; }
          if (!(posOf[c.keyId] < posOf[c.id])) bad.push(s + ':order');
        });
      }
      return { ok: bad.length === 0, detail: bad.slice(0, 3).join(',') };
    });
    t('가려진 카드는 집을 수 없음', function () {
      var e = new Engine({ stage: 7 });
      var covered = e.board.filter(function (id) { return !e.isFree(id); })[0];
      var res = e.play(covered);
      return { ok: !res.ok && res.reason === 'covered', detail: res.reason };
    });
    t('자유 카드라도 ±1이 아니면 거절', function () {
      var e = new Engine({ stage: 1 });
      var free = e.freeIds();
      var bad = null;
      for (var i = 0; i < free.length; i++) if (!e.rankOk(e.rankOf(free[i]), e.wasteRank())) { bad = free[i]; break; }
      if (!bad) return { ok: false, detail: '조건 카드 없음' };
      var res = e.play(bad);
      return { ok: !res.ok && res.reason === 'rank', detail: res.reason };
    });
    t('±1 카드를 집으면 버림 더미에 쌓이고 콤보 1', function () {
      var e = new Engine({ stage: 1 });
      var okId = e.playableIds()[0];
      var before = e.remaining();
      var res = e.play(okId);
      return {
        ok: res.ok && e.wasteId === okId && e.combo === 1 && e.remaining() === before - 1 && e.score > 0,
        detail: 'combo=' + e.combo
      };
    });
    t('덱 뽑기 → 콤보 초기화', function () {
      var e = new Engine({ stage: 1 });
      e.play(e.playableIds()[0]);
      var c1 = e.combo;
      var r = e.draw();
      return { ok: r.ok && c1 === 1 && e.combo === 0 && e.draws === 1, detail: 'combo ' + c1 + '→' + e.combo };
    });
    t('5콤보 → 보상, 10콤보 → 다른 보상', function () {
      var deal = syntheticDeal([[{ rank: 2 }, { rank: 3 }, { rank: 4 }, { rank: 5 }, { rank: 6 }, { rank: 7 }, { rank: 8 },
                                 { rank: 9 }, { rank: 10 }, { rank: 11 }, { rank: 12 }]], [1], { wilds: 0 });
      var e = new Engine({ deal: deal });
      var w0 = e.wilds;
      for (var i = 0; i < 5; i++) e.play('b' + i);
      var got5 = e.combo === 5 && e.wilds === w0 + 1 && e.rewards.wild === 1;
      for (var j = 5; j < 10; j++) e.play('b' + j);
      return {
        ok: got5 && e.combo === 10 && e.bonusDraws === 1 && e.rewards.deck === 1,
        detail: '5:' + w0 + '→' + (w0 + 1) + ' / 10:bonus=' + e.bonusDraws
      };
    });
    t('와일드카드 → 어떤 카드든 집을 수 있음', function () {
      var deal = syntheticDeal([[{ rank: 7 }], [{ rank: 7 }]], [1], { wilds: 1 });
      var e = new Engine({ deal: deal });
      var free = e.freeIds()[0];
      var deny = e.play(free);
      var w = e.useWild();
      var res = e.play(free);
      return { ok: !deny.ok && w.ok && res.ok && e.wilds === 0 && !e.wildActive, detail: deny.reason + ' → ' + (res.ok ? 'ok' : res.reason) };
    });
    t('되돌리기 → 카드·점수·콤보 복원', function () {
      var e = new Engine({ stage: 1 });
      var s0 = e.state();
      e.play(e.playableIds()[0]);
      var s1 = e.state();
      var u = e.undo();
      var s2 = e.state();
      return {
        ok: u.ok && s2.board === s0.board && s2.score === s0.score && s2.combo === 0 && s2.undos === s0.undos - 1 && s1.board === s0.board - 1,
        detail: s0.board + '→' + s1.board + '→' + s2.board
      };
    });
    t('황금 카드 → 코인 보너스', function () {
      var deal = syntheticDeal([[{ rank: 1, gold: true }]], [13], { wilds: 0 });
      var e = new Engine({ deal: deal });
      var res = e.play('b0');
      return { ok: res.ok && res.gold === true && e.goldCoins === 25 && res.gain >= 60, detail: 'gain=' + res.gain + ' coins=' + e.goldCoins };
    });
    t('잠긴 카드 → 열쇠 제거 전에는 집을 수 없음', function () {
      var deal = syntheticDeal([[{ rank: 5 }, { rank: 6, lock: true, key: 0 }]], [4, 9], { wilds: 0 });
      var e = new Engine({ deal: deal });
      var locked = 'b1';
      var deny = e.play(locked);
      var key = e.play('b0');
      var after = e.play(locked);
      return {
        ok: (!deny.ok && deny.reason === 'locked') && key.ok && after.ok && e.remaining() === 0,
        detail: deny.reason + ' / key=' + (key.ok ? 'ok' : key.reason) + ' / after=' + (after.ok ? 'ok' : after.reason)
      };
    });
    t('모두 지우면 승리 · 별 계산', function () {
      var deal = syntheticDeal([[{ rank: 2 }]], [1], { wilds: 0 });
      var e = new Engine({ deal: deal });
      var res = e.play('b0');
      return { ok: res.ok && e.status === 'won' && e.stars() >= 1 && e.score >= 160, detail: 'status=' + e.status + ' stars=' + e.stars() };
    });
    t('카드가 막히고 덱도 비면 패배', function () {
      var deal = syntheticDeal([[{ rank: 7 }]], [1], { wilds: 0 });
      var e = new Engine({ deal: deal });
      var r = e.draw();
      return { ok: !r.ok && !e.canDraw() && e.status === 'lost', detail: 'status=' + e.status + ' reason=' + r.reason };
    });
    t('덱 +1 보상 → 예비 카드로 한 번 더 뽑기', function () {
      var deal = syntheticDeal([[{ rank: 7 }]], [1, 8], { wilds: 0, reserve: [9] });
      var e = new Engine({ deal: deal });
      e.bonusDraws = 1;
      var r1 = e.draw();
      var r2 = e.draw();
      return { ok: r1.ok && r1.from === 'stock' && r2.ok && r2.from === 'reserve' && e.bonusDraws === 0 && e.reserveIdx === 1, detail: (r1.from || r1.reason) + ' / ' + (r2.from || r2.reason) };
    });
    t('별 기준: 3별 > 2별 > 0', function () {
      var d = generateBoard(7, stageSeed(7));
      return { ok: d.par.star3 > d.par.star2 && d.par.star2 > 0, detail: d.par.star2 + ' / ' + d.par.star3 };
    });
    t('데일리 시드: 날짜마다 고정', function () {
      var a = dailySeed('2026-12-06'), b = dailySeed('2026-12-06'), c = dailySeed('2026-12-07');
      return { ok: a === b && a !== c && a > 0, detail: String(a) };
    });
    t('예비 카드 3장', function () {
      var d = generateBoard(20, stageSeed(20));
      return { ok: d.reserve.length === TUNING.reserveCount, detail: d.reserve.length + '장' };
    });
    t('스테이지 진행: 카드 수가 늘어나며 52장 이내', function () {
      var counts = STAGES.map(function (s) { return cellsOf(s.layout).length; });
      var max = Math.max.apply(null, counts);
      return { ok: counts[0] === 12 && max <= 40 && counts[29] >= counts[0], detail: counts[0] + '…' + max };
    });
    t('30탄 모두 첫 카드를 집을 수 있음', function () {
      var bad = [];
      for (var s = 1; s <= 30; s++) {
        var e = new Engine({ stage: s, seed: stageSeed(s) });
        if (e.playableIds().length === 0) bad.push(s);
      }
      return { ok: bad.length === 0, detail: bad.join(',') };
    });

    return out;
  }

  /* 사슬 증인이 규칙을 지키는지 독립적으로 확인 */
  function verifyPlan(deal) {
    if (!deal || !deal.plan) return { ok: false, detail: 'no plan' };
    var byId = {};
    deal.cards.forEach(function (c) { byId[c.id] = c; });
    var zones = {};
    deal.cards.forEach(function (c) { zones[c.id] = c.zone || 'stock'; });
    deal.board.forEach(function (id) { zones[id] = 'board'; });
    var wasteRank = byId[deal.stock[0]].rank;
    var drawQueue = deal.stock.slice(1);
    var dl = 0;
    var steps = 0;
    var plan = deal.plan;
    var drawAt = plan.drawAt || [];

    for (var i = 0; i < plan.order.length; i++) {
      var id = plan.order[i];
      var c = byId[id];
      if (!c) return { ok: false, detail: 'no card ' + id };
      /* 계획된 덱 뽑기를 먼저 적용한다 */
      while (dl < drawAt.length && drawAt[dl] === i) {
        if (!drawQueue.length) return { ok: false, detail: i + ':empty stock' };
        wasteRank = byId[drawQueue.shift()].rank;
        dl++;
      }
      for (var j = 0; j < deal.board.length; j++) {
        var o = byId[deal.board[j]];
        if (zones[o.id] !== 'board' || o.id === id) continue;
        if (covers(o, c)) return { ok: false, detail: i + ':covered ' + id };
      }
      if (c.lock && c.keyId && zones[c.keyId] !== 'gone') return { ok: false, detail: i + ':locked ' + id };
      if (!(c.rank === wrap(wasteRank - 1) || c.rank === wrap(wasteRank + 1))) {
        return { ok: false, detail: i + ':rank ' + id + ' waste=' + wasteRank };
      }
      zones[id] = 'gone';
      wasteRank = c.rank;
      steps++;
    }
    return { ok: steps === plan.order.length, detail: steps + '수 · 뽑기 ' + dl + '/' + drawAt.length };
  }

  /* ------------------------------------------------------------- 내보내기 */
  global.TriPeaks = {
    TUNING: TUNING,
    SUITS: SUITS,
    LAYOUTS: LAYOUTS,
    LAYOUT_KEYS: LAYOUT_KEYS,
    STAGES: STAGES,
    stageSpec: stageSpec,
    stageSeed: stageSeed,
    dailySeed: dailySeed,
    dailyStage: dailyStage,
    wrap: wrap,
    rankLabel: rankLabel,
    suitGlyph: suitGlyph,
    isRed: isRed,
    cardName: cardName,
    covers: covers,
    cellsOf: cellsOf,
    generateBoard: generateBoard,
    syntheticDeal: syntheticDeal,
    Engine: Engine,
    verifyPlan: verifyPlan,
    mulberry32: mulberry32,
    selfTest: selfTest
  };
})(window);
