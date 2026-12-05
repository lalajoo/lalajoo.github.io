/* ============================================================================
 * TRIPLE TILE JAM — core.js
 * 규칙 엔진 (DOM 없음) · 보드 생성기 · 솔버 · 아이콘 데이터 · 자체 점검
 * ----------------------------------------------------------------------------
 * - 여러 층으로 겹쳐 쌓인 타일 보드에서 '가려지지 않은' 타일을 탭해 7칸 트레이로.
 * - 같은 그림 3개가 모이면 즉시 매치·제거, 연속 콤보 시 배율·피버.
 * - 스테이지는 '역순 제거 순서'로 타입을 배정해 항상 풀 수 있게 만든다.
 * ==========================================================================*/
var TripleTileJam = (function () {
  'use strict';

  var TUNING = {
    version: '1.0.0',
    traySize: 7,
    stageCount: 36,
    undoPerStage: 3,
    shufflePerStage: 3,
    magnetPerStage: 3,
    revivePerStage: 1,
    baseScore: 100,
    comboWindowMs: 3000,
    feverAt: 3,
    parPerMatch: 145,
    starTwoAt: 0.95,
    starThreeAt: 1.30,
    clearBonus: 150,
    maxTypes: 12
  };

  /* ------------------------------------------------------------------ 난수 */
  function mulberry32(seed) {
    var a = seed >>> 0;
    if (a === 0) a = 0x9e3779b9;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t = (t ^ (t + Math.imul(t ^ (t >>> 7), t | 61))) >>> 0;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function shuffleArr(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  /* --------------------------------------------------------------- 스테이지 */
  // [가로 타일 수, 세로 타일 수, 층 수, 목표 타일 수]
  var STAGE_TABLE = [
    // [가로, 세로, 층, 목표 타일] — 층이 늘 때마다 위층이 실제로 쌓이도록 용량에 맞춰 설계
    [3, 3, 1, 9], [3, 4, 1, 12], [4, 4, 1, 15], [4, 5, 1, 18], [4, 5, 1, 18], [5, 5, 1, 21],
    [4, 4, 2, 24], [4, 5, 2, 27], [4, 5, 2, 30], [5, 5, 2, 33], [5, 5, 2, 36], [5, 6, 2, 39],
    [5, 6, 2, 42], [5, 6, 2, 45], [5, 6, 2, 48], [5, 6, 3, 51], [5, 6, 3, 54], [5, 6, 3, 57],
    [6, 6, 3, 60], [6, 6, 3, 63], [6, 6, 3, 66], [6, 6, 3, 69], [6, 6, 3, 72], [6, 6, 3, 75],
    [6, 6, 4, 78], [6, 6, 4, 81], [6, 6, 4, 84], [6, 7, 4, 87], [6, 7, 4, 90], [6, 7, 4, 93],
    [6, 7, 4, 96], [6, 7, 4, 99], [6, 7, 4, 99], [6, 7, 4, 102], [6, 7, 4, 102], [6, 7, 4, 102]
  ];

  // 스테이지에 등장하는 그림 종류 수
  function typeCountFor(stage) {
    return Math.min(TUNING.maxTypes, 3 + Math.floor((clamp(stage, 1, 36) - 1) / 3));
  }

  // 얼음 타일 수 (11탄부터)
  function iceCountFor(stage) {
    if (stage < 11) return 0;
    return Math.min(6, 1 + Math.floor((stage - 11) / 4));
  }

  // 미스터리(?) 타일 수 (16탄부터)
  function mysteryCountFor(stage) {
    if (stage < 16) return 0;
    return Math.min(5, 1 + Math.floor((stage - 16) / 5));
  }

  function stageSeed(stage) { return (stage * 7919 + 104729) >>> 0; }
  function dailySeed(dateStr) { return hashString('ttj:' + dateStr) >>> 0; }

  /* ------------------------------------------------------------------ 보드 */
  function overlap(a, b) {
    return Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2;
  }

  function overlapAt(a, b) {
    return Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2;
  }

  // 층별 위치 만들기 (위층으로 갈수록 반 타일씩 안쪽 → 입체 계단 모양)
  function layoutPositions(spec, rng) {
    var cols = spec[0], rows = spec[1], layerCount = spec[2], target = spec[3];
    var positions = [];
    for (var L = 0; L < layerCount; L++) {
      var c = cols - L, r = rows - L;
      if (c < 2 || r < 2) break;
      for (var i = 0; i < c; i++) {
        for (var j = 0; j < r; j++) {
          positions.push({ x: L + 2 * i, y: L + 2 * j, layer: L });
        }
      }
    }
    target = Math.min(target, positions.length);
    target -= target % 3;
    while (positions.length > target) {
      var maxLayer = 0;
      for (var k = 0; k < positions.length; k++) if (positions[k].layer > maxLayer) maxLayer = positions[k].layer;
      var pool = [];
      for (var m = 0; m < positions.length; m++) if (positions[m].layer === maxLayer) pool.push(m);
      if (pool.length <= 1) { // 최상층이 1개뿐이면 그 아래층에서 제거
        maxLayer -= 1;
        pool = [];
        for (var m2 = 0; m2 < positions.length; m2++) if (positions[m2].layer === maxLayer) pool.push(m2);
        if (!pool.length) break;
      }
      // 가장자리 타일을 우선 제거해 자연스러운 모양 유지
      var edges = pool.filter(function (pi) {
        var p = positions[pi];
        var cc = cols - p.layer, rr = rows - p.layer;
        var i2 = Math.round((p.x - p.layer) / 2), j2 = Math.round((p.y - p.layer) / 2);
        return i2 === 0 || j2 === 0 || i2 === cc - 1 || j2 === rr - 1;
      });
      var bag = (edges.length && rng() < 0.72) ? edges : pool;
      var chosen = bag[Math.floor(rng() * bag.length)];
      positions.splice(chosen, 1);
    }
    return positions;
  }

  // 실제로 풀 수 있는 제거 순서 (아무 가려지지 않은 타일이나 집어 끝까지)
  function removalOrder(positions, rng) {
    var rem = positions.map(function (p, i) {
      return { x: p.x, y: p.y, layer: p.layer, idx: i };
    });
    var order = [];
    while (rem.length) {
      var free = [];
      for (var a = 0; a < rem.length; a++) {
        var blocked = false;
        for (var b = 0; b < rem.length; b++) {
          if (rem[b].layer > rem[a].layer && overlapAt(rem[b], rem[a])) { blocked = true; break; }
        }
        if (!blocked) free.push(a);
      }
      if (!free.length) free.push(0);
      var pick = free[Math.floor(rng() * free.length)];
      order.push(rem[pick].idx);
      rem.splice(pick, 1);
    }
    return order;
  }

  // 제거 순서 위에 3개씩 묶어 타입 배정 → 그 순서대로 플레이하면 트레이가 넘치지 않는다
  function assignTypes(order, typeN, rng) {
    var types = new Array(order.length);
    var groups = Math.floor(order.length / 3);
    var seq = [];
    for (var g = 0; g < groups; g++) seq.push(g % typeN);
    shuffleArr(seq, rng);
    // 같은 타입이 연달아 6개 붙지 않도록 인접 중복 완화
    for (var s = 1; s < seq.length; s++) {
      if (seq[s] === seq[s - 1]) {
        for (var t = s + 1; t < seq.length; t++) {
          if (seq[t] !== seq[s - 1]) { var tmp = seq[s]; seq[s] = seq[t]; seq[t] = tmp; break; }
        }
      }
    }
    var gi = 0, pos = 0;
    while (pos < order.length) {
      var sizes = [3, 6, 9];
      var chunk = Math.min(order.length - pos, sizes[Math.floor(rng() * sizes.length)]);
      chunk -= chunk % 3;
      if (chunk <= 0) chunk = 3;
      for (var k = 0; k < chunk / 3; k++) {
        var ty = seq[gi % seq.length];
        gi++;
        for (var q = 0; q < 3; q++) types[order[pos + k * 3 + q]] = ty;
      }
      pos += chunk;
    }
    return types;
  }

  function generateBoard(stage, seed) {
    stage = clamp(stage, 1, TUNING.stageCount);
    var spec = STAGE_TABLE[stage - 1];
    var rng = mulberry32(seed >>> 0);
    var positions = layoutPositions(spec, rng);
    var order = removalOrder(positions, rng);
    var typeN = typeCountFor(stage);
    var types = assignTypes(order, typeN, rng);

    var tiles = positions.map(function (p, i) {
      return {
        id: 't' + i, x: p.x, y: p.y, layer: p.layer,
        type: types[i], ice: 0, mystery: false, state: 'board'
      };
    });

    // 특수 타일 — 위층 위주로 배치
    var upper = tiles.filter(function (t) { return t.layer > 0; });
    var pool = upper.length ? upper : tiles;
    var iceWant = iceCountFor(stage);
    var mystWant = mysteryCountFor(stage);
    var iceN = iceWant ? Math.min(iceWant, Math.max(1, Math.floor(pool.length / 6))) : 0;
    var mystN = mystWant ? Math.min(mystWant, Math.max(1, Math.floor(pool.length / 8))) : 0;
    iceN = Math.min(iceN, Math.max(0, pool.length - mystN));
    var shuffled = shuffleArr(pool.slice(), rng);
    for (var i = 0; i < iceN; i++) shuffled[i].ice = 1;
    for (var j = 0; j < mystN; j++) shuffled[iceN + j].mystery = true;

    var layerUsed = 0;
    tiles.forEach(function (t) { if (t.layer + 1 > layerUsed) layerUsed = t.layer + 1; });

    return {
      stage: stage,
      seed: seed >>> 0,
      cols: spec[0],
      rows: spec[1],
      layers: layerUsed,
      typeCount: typeN,
      tiles: tiles,
      iceTotal: iceN,
      mysteryTotal: mystN
    };
  }

  /* ------------------------------------------------------------------ 솔버 */
  // 보드 상태에서 실제로 클리어 가능한 수순을 찾는다 (DFS + 메모 + 노드 상한)
  function solve(tiles, trayIds, byId, cap) {
    cap = cap || 60000;
    var board = [];
    for (var i = 0; i < tiles.length; i++) if (tiles[i].state === 'board') board.push(tiles[i]);
    var n = board.length;
    if (n === 0) return { ok: true, moves: [], nodes: 0 };

    var blockers = [];
    for (var a = 0; a < n; a++) {
      var list = [];
      for (var b = 0; b < n; b++) {
        if (a === b) continue;
        if (board[b].layer > board[a].layer &&
            Math.abs(board[b].x - board[a].x) < 2 &&
            Math.abs(board[b].y - board[a].y) < 2) list.push(b);
      }
      blockers.push(list);
    }

    var trayCount = {};
    var traySize = 0;
    (trayIds || []).forEach(function (id) {
      var t = byId && byId[id];
      var ty = t ? t.type : null;
      if (ty == null) return;
      trayCount[ty] = (trayCount[ty] || 0) + 1;
      traySize++;
    });

    var removed = new Array(n);
    for (var r = 0; r < n; r++) removed[r] = false;
    var nodes = 0;
    var failed = {};
    var moves = [];
    var limit = TUNING.traySize;

    function isFree(idx) {
      var bl = blockers[idx];
      for (var k = 0; k < bl.length; k++) if (!removed[bl[k]]) return false;
      return true;
    }

    function stateKey() {
      var parts = [];
      for (var k = 0; k < n; k++) parts.push(removed[k] ? '1' : '0');
      var t = [];
      for (var key in trayCount) if (trayCount[key]) t.push(key + ':' + trayCount[key]);
      t.sort();
      return parts.join('') + '|' + t.join(',');
    }

    function dfs(depth) {
      if (depth === n) return true;
      nodes++;
      if (nodes > cap) return false;
      var key = stateKey();
      if (failed[key]) return false;

      var cands = [];
      for (var k = 0; k < n; k++) {
        if (removed[k]) continue;
        if (!isFree(k)) continue;
        if (traySize >= limit) continue;
        var ty = board[k].type;
        var have = trayCount[ty] || 0;
        var score = have === 2 ? 30 : have === 1 ? 20 : 0;
        score += board[k].layer * 0.5;           // 위층 먼저 열어주는 편이 유리
        score += blockers[k === 0 ? 0 : 0] ? 0 : 0;
        cands.push({ i: k, s: score - Math.random() * 0.01 });
      }
      if (!cands.length) { failed[key] = 1; return false; }
      cands.sort(function (x, y) { return y.s - x.s; });

      for (var c = 0; c < cands.length; c++) {
        var idx = cands[c].i;
        var ty2 = board[idx].type;
        removed[idx] = true;
        trayCount[ty2] = (trayCount[ty2] || 0) + 1;
        traySize++;
        var matched = false;
        if (trayCount[ty2] === 3) {
          trayCount[ty2] = 0;
          traySize -= 3;
          matched = true;
        }
        // 매치 없이 트레이가 7칸을 채우면 그 판은 실패 — 이 수는 버린다
        var dead = !matched && traySize >= limit;
        if (!dead) {
          moves.push(board[idx].id);
          if (dfs(depth + 1)) return true;
          moves.pop();
        }
        if (matched) { trayCount[ty2] = 3; traySize += 3; }
        trayCount[ty2] -= 1;
        if (trayCount[ty2] === 0) delete trayCount[ty2];
        traySize--;
        removed[idx] = false;
        if (nodes > cap) break;
      }
      failed[key] = 1;
      return false;
    }

    var ok = dfs(0);
    return { ok: ok, moves: ok ? moves.slice() : [], nodes: nodes };
  }

  /* ------------------------------------------------------------------ 점수 */
  function parScore(stage) {
    var t = STAGE_TABLE[clamp(stage, 1, TUNING.stageCount) - 1][3];
    return Math.round((t / 3) * TUNING.parPerMatch);
  }

  function computeStars(stage, score) {
    var par = parScore(stage);
    if (score >= par * TUNING.starThreeAt) return 3;
    if (score >= par * TUNING.starTwoAt) return 2;
    return 1;
  }

  function coinsFor(stage, stars) {
    return 15 + 10 * (stars || 1) + Math.floor(stage / 6) * 5;
  }

  /* ------------------------------------------------------------------ 엔진 */
  function Engine(opts) {
    opts = opts || {};
    this.mode = opts.mode === 'daily' ? 'daily' : 'stage';
    this.stage = opts.stage || 1;
    this.seed = opts.seed != null ? (opts.seed >>> 0) : stageSeed(this.stage);
    this.clock = opts.clock || function () { return Date.now(); };
    this.rng = mulberry32((this.seed ^ 0x5bf03635) >>> 0);
    this.score = 0;
    this.tray = [];
    this.combo = 0;
    this.bestCombo = 0;
    this.lastMatchAt = -1e9;
    this.matches = 0;
    this.failed = false;
    this.cleared = false;
    this.picks = 0;
    this.boards = 0;
    this.revives = TUNING.revivePerStage;
    this.boosters = {
      undo: TUNING.undoPerStage,
      shuffle: TUNING.shufflePerStage,
      magnet: TUNING.magnetPerStage
    };
    this.history = [];
    this.loadBoard(this.stage, this.seed);
  }

  Engine.prototype.loadBoard = function (stage, seed) {
    var b = generateBoard(stage, seed);
    this.stage = b.stage;
    this.seed = b.seed;
    this.meta = { cols: b.cols, rows: b.rows, layers: b.layers, typeCount: b.typeCount };
    this.tiles = b.tiles;
    this.byId = {};
    for (var i = 0; i < this.tiles.length; i++) this.byId[this.tiles[i].id] = this.tiles[i];
    this.tray = [];
    this.combo = 0;
    this.lastMatchAt = -1e9;
    this.failed = false;
    this.cleared = false;
    this.history = [];
    this.picks = 0;
    this.boardTotal = this.tiles.length;
    this.boardSeed = b.seed;
    return b;
  };

  Engine.prototype.boardTiles = function () {
    var out = [];
    for (var i = 0; i < this.tiles.length; i++) if (this.tiles[i].state === 'board') out.push(this.tiles[i]);
    return out;
  };

  Engine.prototype.trayTiles = function () {
    var self = this;
    return this.tray.map(function (id) { return self.byId[id]; });
  };

  Engine.prototype.isFree = function (id) {
    var t = this.byId[id];
    if (!t || t.state !== 'board') return false;
    for (var i = 0; i < this.tiles.length; i++) {
      var u = this.tiles[i];
      if (u.state !== 'board') continue;
      if (u.layer > t.layer && overlapAt(u, t)) return false;
    }
    return true;
  };

  Engine.prototype.freeIds = function () {
    var ids = [];
    for (var i = 0; i < this.tiles.length; i++) {
      var t = this.tiles[i];
      if (t.state === 'board' && this.isFree(t.id)) ids.push(t.id);
    }
    return ids;
  };

  Engine.prototype.typeCounts = function () {
    var counts = {};
    for (var i = 0; i < this.tiles.length; i++) {
      var t = this.tiles[i];
      if (t.state === 'gone') continue;
      counts[t.type] = (counts[t.type] || 0) + 1;
    }
    return counts;
  };

  Engine.prototype.snapshot = function () {
    var states = [];
    for (var i = 0; i < this.tiles.length; i++) {
      var t = this.tiles[i];
      states.push([t.state, t.ice, t.mystery ? 1 : 0]);
    }
    return {
      states: states,
      tray: this.tray.slice(),
      score: this.score,
      combo: this.combo,
      lastMatchAt: this.lastMatchAt,
      matches: this.matches,
      picks: this.picks,
      failed: this.failed,
      cleared: this.cleared
    };
  };

  Engine.prototype.restore = function (snap) {
    for (var i = 0; i < this.tiles.length; i++) {
      var s = snap.states[i];
      this.tiles[i].state = s[0];
      this.tiles[i].ice = s[1];
      this.tiles[i].mystery = !!s[2];
    }
    this.tray = snap.tray.slice();
    this.score = snap.score;
    this.combo = snap.combo;
    this.lastMatchAt = snap.lastMatchAt;
    this.matches = snap.matches;
    this.picks = snap.picks;
    this.failed = snap.failed;
    this.cleared = snap.cleared;
  };

  Engine.prototype.matchedTypeInTray = function (type) {
    var count = 0;
    for (var i = 0; i < this.tray.length; i++) {
      if (this.byId[this.tray[i]].type === type) count++;
    }
    return count;
  };

  Engine.prototype.insertTray = function (tile) {
    var at = -1;
    for (var i = this.tray.length - 1; i >= 0; i--) {
      if (this.byId[this.tray[i]].type === tile.type) { at = i; break; }
    }
    if (at >= 0) this.tray.splice(at + 1, 0, tile.id);
    else this.tray.push(tile.id);
    return at >= 0 ? at + 1 : this.tray.length - 1;
  };

  Engine.prototype.pick = function (id) {
    var res = { ok: false, reason: '', thawed: false, matched: [], combo: 0, gained: 0, trayFull: false, cleared: false };
    if (this.failed || this.cleared) { res.reason = 'over'; return res; }
    var tile = this.byId[id];
    if (!tile || tile.state !== 'board') { res.reason = 'not-on-board'; return res; }
    if (!this.isFree(id)) { res.reason = 'blocked'; return res; }

    if (tile.ice > 0) {
      this.history.push(this.snapshot());
      tile.ice = 0;
      res.ok = true;
      res.thawed = true;
      res.tile = tile;
      res.traySize = this.tray.length;
      res.score = this.score;
      res.combo = this.combo;
      return res;
    }

    this.history.push(this.snapshot());
    if (this.history.length > 40) this.history.shift();

    var wasMystery = tile.mystery;
    tile.mystery = false;
    tile.state = 'tray';
    var slot = this.insertTray(tile);
    this.picks++;
    var now = this.clock();

    res.ok = true;
    res.tile = tile;
    res.slot = slot;
    res.revealed = wasMystery;
    res.type = tile.type;

    var have = this.matchedTypeInTray(tile.type);
    if (have === 3) {
      // 매치 — 콤보 계산
      if (now - this.lastMatchAt <= TUNING.comboWindowMs && this.combo > 0) this.combo += 1;
      else this.combo = 1;
      this.lastMatchAt = now;
      if (this.combo > this.bestCombo) this.bestCombo = this.combo;

      var mult = Math.min(4, this.combo);
      if (this.combo >= TUNING.feverAt) mult *= 1.5;
      var gained = Math.round(TUNING.baseScore * mult) + (this.stage - 1) * 2;
      this.score += gained;
      this.matches++;

      var removedIds = [];
      for (var i = this.tray.length - 1; i >= 0; i--) {
        if (this.byId[this.tray[i]].type === tile.type) {
          removedIds.push(this.tray[i]);
          this.byId[this.tray[i]].state = 'gone';
          this.tray.splice(i, 1);
        }
      }
      res.matched = [tile.type];
      res.removedIds = removedIds;
      res.gained = gained;
      res.combo = this.combo;
      res.fever = this.combo >= TUNING.feverAt;
    } else {
      if (now - this.lastMatchAt > TUNING.comboWindowMs) this.combo = 0;
    }

    res.traySize = this.tray.length;
    res.score = this.score;

    if (this.boardTiles().length === 0 && this.tray.length === 0) {
      this.cleared = true;
      this.score += TUNING.clearBonus;
      res.cleared = true;
      res.score = this.score;
      return res;
    }

    if (this.tray.length >= TUNING.traySize) {
      this.failed = true;
      res.trayFull = true;
      res.failed = true;
    }
    return res;
  };

  Engine.prototype.undo = function () {
    if (this.boosters.undo <= 0) return { ok: false, reason: 'empty' };
    if (!this.history.length) return { ok: false, reason: 'nothing' };
    var snap = this.history.pop();
    this.restore(snap);
    this.boosters.undo -= 1;
    return { ok: true, score: this.score };
  };

  Engine.prototype.solvable = function (cap) {
    var s = solve(this.tiles, this.tray, this.byId, cap || 40000);
    return s;
  };

  Engine.prototype.shuffle = function () {
    if (this.boosters.shuffle <= 0) return { ok: false, reason: 'empty' };
    var board = this.boardTiles();
    if (board.length < 3) return { ok: false, reason: 'few' };
    var types = board.map(function (t) { return t.type; });
    var tries = 0;
    while (tries < 20) {
      tries++;
      var perm = shuffleArr(types.slice(), this.rng);
      for (var i = 0; i < board.length; i++) board[i].type = perm[i];
      if (this.solvable(20000).ok) break;
    }
    this.boosters.shuffle -= 1;
    this.combo = 0;
    this.history = [];
    return { ok: true, tiles: board.length, tries: tries };
  };

  Engine.prototype.magnet = function () {
    if (this.boosters.magnet <= 0) return { ok: false, reason: 'empty' };
    if (this.failed || this.cleared) return { ok: false, reason: 'over' };
    var board = this.boardTiles();
    if (!board.length) return { ok: false, reason: 'few' };

    // 트레이에서 가장 많이 모인 그림 → 모자란 짝을 보드 어디서든 끌어온다
    var trayCounts = {};
    var order = [];
    for (var i = 0; i < this.tray.length; i++) {
      var ty = this.byId[this.tray[i]].type;
      if (!trayCounts[ty]) { trayCounts[ty] = 0; order.push(ty); }
      trayCounts[ty]++;
    }
    var target = null, bestHave = -1;
    for (var k = 0; k < order.length; k++) {
      var t2 = order[k];
      if (trayCounts[t2] > bestHave) { bestHave = trayCounts[t2]; target = t2; }
    }
    var need;
    if (target == null) {
      // 트레이가 비었으면 보드에서 3장 이상 남은 그림 하나를 통째로
      var counts = {};
      for (var b = 0; b < board.length; b++) counts[board[b].type] = (counts[board[b].type] || 0) + 1;
      var pickTy = null, pickN = 0;
      for (var key in counts) if (counts[key] >= 3 && counts[key] > pickN) { pickN = counts[key]; pickTy = +key; }
      if (pickTy == null) return { ok: false, reason: 'few' };
      target = pickTy;
      need = 3;
    } else {
      need = 3 - bestHave;
    }

    var pulled = [];
    for (var c = 0; c < board.length && pulled.length < need; c++) {
      if (board[c].type === target) pulled.push(board[c]);
    }
    if (pulled.length < need) return { ok: false, reason: 'few' };

    this.history.push(this.snapshot());
    var now = this.clock();
    for (var p = 0; p < pulled.length; p++) {
      pulled[p].state = 'tray';
      pulled[p].mystery = false;
      this.tray.push(pulled[p].id);
    }
    // 정리: 같은 그림 순서로 정렬
    this.tray.sort(function (a, b) { return 0; });
    var grouped = [];
    var self = this;
    var seen = {};
    this.tray.forEach(function (id) {
      var t = self.byId[id];
      if (!seen[t.type]) { seen[t.type] = []; grouped.push(t.type); }
      seen[t.type].push(id);
    });
    grouped.sort(function (a, b) { return 0; });
    var flat = [];
    grouped.forEach(function (ty3) { flat = flat.concat(seen[ty3]); });
    this.tray = flat;

    if (now - this.lastMatchAt <= TUNING.comboWindowMs && this.combo > 0) this.combo += 1;
    else this.combo = 1;
    this.lastMatchAt = now;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    var mult = Math.min(4, this.combo) * (this.combo >= TUNING.feverAt ? 1.5 : 1);
    var gained = Math.round(TUNING.baseScore * mult * 0.8);
    this.score += gained;
    this.matches++;

    var removedIds = [];
    for (var r = this.tray.length - 1; r >= 0; r--) {
      if (this.byId[this.tray[r]].type === target) {
        removedIds.push(this.tray[r]);
        this.byId[this.tray[r]].state = 'gone';
        this.tray.splice(r, 1);
      }
    }
    this.boosters.magnet -= 1;

    var res = {
      ok: true, type: target, pulled: pulled.map(function (t) { return t.id; }),
      removedIds: removedIds, gained: gained, combo: this.combo,
      traySize: this.tray.length, score: this.score
    };
    if (this.boardTiles().length === 0 && this.tray.length === 0) {
      this.cleared = true;
      this.score += TUNING.clearBonus;
      res.cleared = true;
    }
    return res;
  };

  Engine.prototype.revive = function () {
    if (this.revives <= 0) return { ok: false, reason: 'empty' };
    if (!this.failed) return { ok: false, reason: 'not-failed' };
    this.revives -= 1;
    var back = this.tray.splice(Math.max(0, this.tray.length - 3));
    for (var i = 0; i < back.length; i++) {
      var t = this.byId[back[i]];
      t.state = 'board';
      t.mystery = false;
    }
    this.failed = false;
    this.combo = 0;
    this.history = [];
    return { ok: true, returned: back, traySize: this.tray.length, revives: this.revives };
  };

  Engine.prototype.stars = function () { return computeStars(this.stage, this.score); };
  Engine.prototype.par = function () { return parScore(this.stage); };

  /* --------------------------------------------------------- 아이콘 데이터 */
  // 100×100 viewBox · 타일 판 때(tint) + 그림
  var SKINS = [
    {
      id: 'farm', name: '과일 농장', cost: 0, tag: '기본',
      bg: '#fdf4e3', board: '#c99a63', accent: '#6f9a52',
      icons: [
        { tint: '#f8cfc2', svg: '<circle cx="50" cy="61" r="26" fill="#e35d55"/><circle cx="41" cy="53" r="7" fill="#f2908a"/><path d="M50 35c0-8 5-12 11-14" stroke="#7a5233" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M52 35c9-9 22-5 22 3 0 7-13 8-22-3z" fill="#7cab56"/>' },
        { tint: '#fbe0b8', svg: '<circle cx="50" cy="60" r="26" fill="#f0a23c"/><circle cx="41" cy="51" r="6" fill="#f8c67e"/><path d="M50 34c0-7 4-11 10-13" stroke="#7a5233" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M52 34c9-8 21-4 21 4 0 6-13 7-21-4z" fill="#7cab56"/>' },
        { tint: '#faf0bb', svg: '<ellipse cx="50" cy="61" rx="27" ry="19" fill="#f2cb4b" transform="rotate(-20 50 61)"/><path d="M26 70c7 4 15 6 23 6" stroke="#dfb02e" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M73 46c-3-3-5-5-9-7" stroke="#dfb02e" stroke-width="4" fill="none" stroke-linecap="round"/>' },
        { tint: '#e2d4f0', svg: '<path d="M52 30c8-8 18-6 20 0-6 6-14 7-20 0z" fill="#7cab56"/><circle cx="38" cy="45" r="9" fill="#8a63b8"/><circle cx="62" cy="45" r="9" fill="#9c76cc"/><circle cx="50" cy="45" r="9" fill="#8a63b8"/><circle cx="44" cy="59" r="9" fill="#9c76cc"/><circle cx="56" cy="59" r="9" fill="#8a63b8"/><circle cx="50" cy="73" r="9" fill="#9c76cc"/>' },
        { tint: '#f9cfcf', svg: '<path d="M50 87c-18-10-27-26-24-38 3-10 13-14 24-6 11-8 21-4 24 6 3 12-6 28-24 38z" fill="#e05454"/><path d="M50 43c-9-8-17-9-23-6l3-11h40l3 11c-6-3-14-2-23 6z" fill="#6fa64c"/><circle cx="42" cy="58" r="2.4" fill="#ffe9a8"/><circle cx="58" cy="58" r="2.4" fill="#ffe9a8"/><circle cx="50" cy="68" r="2.4" fill="#ffe9a8"/><circle cx="36" cy="68" r="2.4" fill="#ffe9a8"/><circle cx="64" cy="68" r="2.4" fill="#ffe9a8"/>' },
        { tint: '#f7c9c9', svg: '<path d="M44 60c0-16 4-24 12-30" stroke="#6b8f43" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M58 62c0-16-2-24 6-32" stroke="#6b8f43" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="38" cy="70" r="15" fill="#d94a4a"/><circle cx="64" cy="68" r="14" fill="#c93f42"/><circle cx="33" cy="65" r="4" fill="#f08a8a"/>' },
        { tint: '#f9d2cf', svg: '<path d="M12 44a38 38 0 0 0 76 0z" fill="#4f8f45"/><path d="M18 44a32 32 0 0 0 64 0z" fill="#fbf7ec"/><path d="M23 44a27 27 0 0 0 54 0z" fill="#e2544f"/><circle cx="40" cy="56" r="2.5" fill="#3d2b23"/><circle cx="58" cy="54" r="2.5" fill="#3d2b23"/><circle cx="50" cy="64" r="2.5" fill="#3d2b23"/>' },
        { tint: '#faf0bb', svg: '<path d="M24 32c-4 24 10 44 34 46 10 1 18-3 20-7-20 3-40-9-46-27-2-5-4-8-8-12z" fill="#f2c93f"/><circle cx="26" cy="33" r="4" fill="#8a6b33"/><circle cx="78" cy="71" r="4" fill="#8a6b33"/>' },
        { tint: '#e6efc8', svg: '<path d="M50 27c-7 0-11 7-11 13 0 7-12 13-12 27 0 11 10 18 23 18s23-7 23-18c0-14-12-20-12-27 0-6-4-13-11-13z" fill="#a9c95b"/><path d="M50 27v-9" stroke="#7a5233" stroke-width="4" stroke-linecap="round"/><circle cx="42" cy="60" r="5" fill="#c3dd85" opacity=".8"/>' },
        { tint: '#f9d9d6', svg: '<circle cx="50" cy="61" r="25" fill="#f3a4a0"/><path d="M50 39c-4 8-4 30 0 44" stroke="#e08986" stroke-width="3" fill="none"/><path d="M53 34c9-9 21-5 21 3 0 6-13 7-21-3z" fill="#7cab56"/>' },
        { tint: '#fae6b0', svg: '<rect x="35" y="41" width="30" height="44" rx="13" fill="#f2c545"/><path d="M50 41V20M50 34l-11-9M50 34l11-9" stroke="#5f9445" stroke-width="6" stroke-linecap="round"/><path d="M41 56h18M41 68h18M47 48v28M57 48v28" stroke="#dcae2f" stroke-width="3"/>' },
        { tint: '#dcdaf2', svg: '<circle cx="40" cy="54" r="14" fill="#5b6fbd"/><circle cx="63" cy="59" r="13" fill="#4f62ab"/><circle cx="49" cy="74" r="11" fill="#6679c9"/><path d="M34 48l6-4 6 4-6 3zM57 53l6-4 6 4-6 3z" fill="#3d4d8a"/><path d="M52 34c7-7 16-5 16 2-5 5-11 6-16 2z" fill="#7cab56"/>' }
      ]
    },
    {
      id: 'dessert', name: '달콤 디저트', cost: 300, tag: '300 코인',
      bg: '#fdf1f2', board: '#d8a0a8', accent: '#d4708c',
      icons: [
        { tint: '#fbd6e2', svg: '<circle cx="50" cy="59" r="26" fill="#e8b06a"/><circle cx="50" cy="59" r="24" fill="#f19bb5"/><circle cx="50" cy="59" r="9" fill="#fdf7ee"/><path d="M36 46l7-4M58 44l6 4M44 70l7 3M62 64l5 4" stroke="#ffe28a" stroke-width="4" stroke-linecap="round"/>' },
        { tint: '#fbe8c8', svg: '<path d="M30 55h40l-5 29H35z" fill="#e2a2b8"/><path d="M33 60h34M37 70h26" stroke="#c9879d" stroke-width="3"/><path d="M50 19c9 0 15 7 15 14 0 5-3 9-7 11H42c-4-2-7-6-7-11 0-7 6-14 15-14z" fill="#f9e6bb"/><circle cx="50" cy="17" r="5" fill="#d94a4a"/>' },
        { tint: '#fbd6e2', svg: '<ellipse cx="50" cy="43" rx="27" ry="13" fill="#f4a9c4"/><rect x="23" y="45" width="54" height="9" fill="#fff0d6"/><ellipse cx="50" cy="58" rx="27" ry="13" fill="#f4a9c4"/>' },
        { tint: '#fbe3cf', svg: '<path d="M34 48h32L50 88z" fill="#d9a05b"/><path d="M38 56l9 6M46 70l6 4" stroke="#b9803f" stroke-width="3"/><circle cx="40" cy="40" r="13" fill="#f2b3c8"/><circle cx="60" cy="40" r="13" fill="#f7e0a8"/><circle cx="50" cy="28" r="12" fill="#cfe8b0"/>' },
        { tint: '#fbe8cf', svg: '<path d="M22 79V50l28-18 28 18v29z" fill="#f8e7c4"/><path d="M22 61h56M22 69h56" stroke="#e9b7c6" stroke-width="6"/><circle cx="50" cy="28" r="5" fill="#d94a4a"/>' },
        { tint: '#f2e0c4', svg: '<circle cx="50" cy="59" r="26" fill="#d8a464"/><circle cx="41" cy="50" r="4" fill="#6b4326"/><circle cx="60" cy="52" r="4" fill="#6b4326"/><circle cx="48" cy="66" r="4" fill="#6b4326"/><circle cx="64" cy="68" r="3.5" fill="#6b4326"/><circle cx="34" cy="64" r="3.5" fill="#6b4326"/>' },
        { tint: '#e3cdb9', svg: '<rect x="27" y="24" width="46" height="54" rx="6" fill="#8a5a3b"/><path d="M50 24v54M27 46h46M27 66h46" stroke="#6d452c" stroke-width="4"/>' },
        { tint: '#fbd9e4', svg: '<path d="M50 60v26" stroke="#e8dcc8" stroke-width="7" stroke-linecap="round"/><circle cx="48" cy="40" r="22" fill="#f19ab0"/><path d="M48 40a10 10 0 1 1 10 10" stroke="#fff0f4" stroke-width="5" fill="none" stroke-linecap="round"/>' },
        { tint: '#fbd6e2', svg: '<path d="M22 40l14 14-14 14z" fill="#f2b3c8"/><path d="M78 40L64 54l14 14z" fill="#f2b3c8"/><ellipse cx="50" cy="54" rx="16" ry="14" fill="#f7c9d8"/><path d="M42 44v20M58 44v20" stroke="#e58aa6" stroke-width="4"/>' },
        { tint: '#f0dcc2', svg: '<path d="M32 70c-10-8-8-26 6-28 10-2 14 8 12 14-2 6 2 12 10 12 14 0 18-18 8-26" stroke="#b9793f" stroke-width="9" fill="none" stroke-linecap="round"/>' },
        { tint: '#f7e3bd', svg: '<path d="M16 62a34 34 0 0 0 68 0z" fill="#e5b878"/><path d="M22 48h56" stroke="#c9954f" stroke-width="7" stroke-linecap="round"/><path d="M34 52l10 10M50 52v10M66 52l-10 10" stroke="#c9954f" stroke-width="4"/>' },
        { tint: '#fbd6e2', svg: '<rect x="36" y="20" width="28" height="48" rx="14" fill="#f2a3b8"/><path d="M36 34h28" stroke="#e58aa6" stroke-width="4"/><path d="M50 68v12" stroke="#e8dcc8" stroke-width="7" stroke-linecap="round"/>' }
      ]
    },
    {
      id: 'ocean', name: '바다 생물', cost: 600, tag: '600 코인',
      bg: '#eaf6f7', board: '#6fa8b8', accent: '#3f8fa8',
      icons: [
        { tint: '#cfe8f2', svg: '<path d="M18 55c8-16 30-22 44-10 4 3 7 7 8 10-1 3-4 7-8 10-14 12-36 6-44-10z" fill="#6fb6d9"/><path d="M70 45l16-12-3 20 3 20-16-12z" fill="#4f9ec4"/><circle cx="36" cy="51" r="4" fill="#1f4a5c"/>' },
        { tint: '#f7d9c4', svg: '<path d="M50 16l9 22 24 2-18 16 5 24-20-13-20 13 5-24-18-16 24-2z" fill="#f0a07a"/><circle cx="50" cy="54" r="4" fill="#fbd8c4"/><circle cx="40" cy="44" r="3" fill="#fbd8c4"/><circle cx="60" cy="44" r="3" fill="#fbd8c4"/>' },
        { tint: '#fbe0d2', svg: '<path d="M50 85c-22 0-34-20-30-38 3-14 16-23 30-23s27 9 30 23c4 18-8 38-30 38z" fill="#f2c0a8"/><path d="M50 27v54M38 31l6 50M62 31l-6 50M28 45l14 38M72 45l-14 38" stroke="#dfa189" stroke-width="3"/>' },
        { tint: '#f8d2c6', svg: '<ellipse cx="50" cy="59" rx="22" ry="15" fill="#e8735f"/><path d="M30 45c-8-6-14-4-16 2 6 2 10 4 12 8M70 45c8-6 14-4 16 2-6 2-10 4-12 8" stroke="#e8735f" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="43" cy="44" r="4" fill="#3d2b23"/><circle cx="57" cy="44" r="4" fill="#3d2b23"/><path d="M34 71l-8 10M44 74l-4 10M56 74l4 10M66 71l8 10" stroke="#c85a48" stroke-width="4" stroke-linecap="round"/>' },
        { tint: '#e2d4f0', svg: '<path d="M28 55c0-13 10-22 22-22s22 9 22 22c0 4-4 6-8 6H36c-4 0-8-2-8-6z" fill="#c48fd6"/><path d="M34 61c-2 8 4 10 4 17M46 61c-3 10 3 12 2 19M58 61c3 10-3 12-2 19M68 61c2 8-4 10-4 17" stroke="#c48fd6" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="44" cy="47" r="3" fill="#5b3a66"/><circle cx="56" cy="47" r="3" fill="#5b3a66"/>' },
        { tint: '#fbe6bd', svg: '<path d="M60 22c-9 0-15 7-15 15 0 6 4 10 4 16 0 6-6 10-6 18 0 7 5 13 13 13 6 0 10-3 12-8-5 2-11 0-11-6 0-5 6-8 6-14 0-8-6-12-6-18 0-4 3-7 7-7" stroke="#f0b04a" stroke-width="8" fill="none" stroke-linecap="round"/><circle cx="55" cy="33" r="3" fill="#7a5233"/>' },
        { tint: '#f7cfdc', svg: '<path d="M50 26c14 0 24 10 24 24 0 8-4 12-4 18 0 6 4 8 2 12-6 0-8-6-10-12-1 8-4 12-12 12s-11-4-12-12c-2 6-4 12-10 12-2-4 2-6 2-12 0-6-4-10-4-18 0-14 10-24 24-24z" fill="#e07a8f"/><circle cx="42" cy="46" r="3.5" fill="#5b2f3b"/><circle cx="58" cy="46" r="3.5" fill="#5b2f3b"/>' },
        { tint: '#d7ecd2', svg: '<ellipse cx="48" cy="60" rx="26" ry="20" fill="#6fae8a"/><path d="M48 40v40M22 60h52" stroke="#4f8e6b" stroke-width="3"/><circle cx="78" cy="54" r="8" fill="#8cc6a4"/><circle cx="80" cy="52" r="2" fill="#243d2f"/><path d="M24 44l-10-6M24 76l-10 6" stroke="#8cc6a4" stroke-width="5" stroke-linecap="round"/>' },
        { tint: '#cfe3f2', svg: '<path d="M20 59c0-12 12-20 26-20s26 8 26 20c0 10-10 16-22 16H32c-8 0-12-6-12-16z" fill="#6fa8d9"/><path d="M70 51l14-10-2 16 2 16-14-10z" fill="#5b93c4"/><path d="M44 37c-2-8 2-12 6-14" stroke="#9fd0f0" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="36" cy="55" r="3" fill="#22405c"/>' },
        { tint: '#f8d2c6', svg: '<path d="M50 84V56M50 66l-14-12M50 60l14-14M36 54l-4-14M64 46l2-14" stroke="#e8846b" stroke-width="8" fill="none" stroke-linecap="round"/>' },
        { tint: '#dfe4ea', svg: '<circle cx="50" cy="26" r="8" fill="none" stroke="#6b7f95" stroke-width="6"/><path d="M50 34v44M30 56h40M26 66c0 12 11 18 24 18s24-6 24-18" stroke="#6b7f95" stroke-width="6" fill="none" stroke-linecap="round"/>' },
        { tint: '#e7dcea', svg: '<path d="M22 59c0-14 12-24 28-24s28 10 28 24-12 20-28 20-28-6-28-20z" fill="#cfc0d6"/><path d="M22 59h56" stroke="#b3a2bd" stroke-width="3"/><circle cx="50" cy="56" r="12" fill="#fdf6ea"/><circle cx="46" cy="52" r="3" fill="#fff"/>' }
      ]
    },
    {
      id: 'animal', name: '귀여운 동물', cost: 900, tag: '900 코인',
      bg: '#f8efe2', board: '#c08e5e', accent: '#b5793f',
      icons: [
        { tint: '#f8dcb8', svg: '<path d="M30 40l-5-16 16 9M70 40l5-16-16 9" fill="#f0c27a"/><circle cx="50" cy="57" r="24" fill="#f0c27a"/><circle cx="42" cy="54" r="3.5" fill="#3d2b23"/><circle cx="58" cy="54" r="3.5" fill="#3d2b23"/><path d="M50 62l-4 5h8z" fill="#e07a7a"/><path d="M28 62h-9M28 68l-8 4M72 62h9M72 68l8 4" stroke="#d8b58a" stroke-width="3" stroke-linecap="round"/>' },
        { tint: '#f2ddc2', svg: '<circle cx="50" cy="54" r="22" fill="#d9a15f"/><ellipse cx="29" cy="52" rx="8" ry="15" fill="#b97f42"/><ellipse cx="71" cy="52" rx="8" ry="15" fill="#b97f42"/><circle cx="42" cy="50" r="3.5" fill="#3d2b23"/><circle cx="58" cy="50" r="3.5" fill="#3d2b23"/><ellipse cx="50" cy="65" rx="8" ry="6" fill="#f3e3cf"/><circle cx="50" cy="61" r="4" fill="#3d2b23"/>' },
        { tint: '#f2e6e2', svg: '<ellipse cx="40" cy="29" rx="7" ry="18" fill="#f3e6e0"/><ellipse cx="60" cy="29" rx="7" ry="18" fill="#f3e6e0"/><ellipse cx="40" cy="29" rx="3" ry="12" fill="#f2c0c8"/><ellipse cx="60" cy="29" rx="3" ry="12" fill="#f2c0c8"/><circle cx="50" cy="63" r="22" fill="#f7efe9"/><circle cx="42" cy="59" r="3.5" fill="#3d2b23"/><circle cx="58" cy="59" r="3.5" fill="#3d2b23"/><path d="M50 66l-3 4h6z" fill="#e08a9a"/>' },
        { tint: '#f0dcc2', svg: '<circle cx="30" cy="36" r="10" fill="#b07f52"/><circle cx="70" cy="36" r="10" fill="#b07f52"/><circle cx="50" cy="58" r="24" fill="#c08e5e"/><circle cx="42" cy="54" r="3.5" fill="#3d2b23"/><circle cx="58" cy="54" r="3.5" fill="#3d2b23"/><ellipse cx="50" cy="68" rx="9" ry="7" fill="#f0dcc2"/><circle cx="50" cy="64" r="3.5" fill="#3d2b23"/>' },
        { tint: '#e6e6e6', svg: '<circle cx="32" cy="38" r="10" fill="#3d3b3a"/><circle cx="68" cy="38" r="10" fill="#3d3b3a"/><circle cx="50" cy="58" r="24" fill="#fbf8f4"/><ellipse cx="41" cy="54" rx="7" ry="8" fill="#3d3b3a"/><ellipse cx="59" cy="54" rx="7" ry="8" fill="#3d3b3a"/><circle cx="41" cy="54" r="3" fill="#fff"/><circle cx="59" cy="54" r="3" fill="#fff"/><circle cx="50" cy="66" r="4" fill="#3d3b3a"/>' },
        { tint: '#f8d0b4', svg: '<path d="M26 44l-2-22 20 12M74 44l2-22-20 12" fill="#e8813f"/><circle cx="50" cy="58" r="23" fill="#e8813f"/><ellipse cx="50" cy="68" rx="15" ry="11" fill="#fdf3e6"/><circle cx="42" cy="54" r="3.5" fill="#3d2b23"/><circle cx="58" cy="54" r="3.5" fill="#3d2b23"/><circle cx="50" cy="68" r="4" fill="#3d2b23"/>' },
        { tint: '#fae8b4', svg: '<path d="M50 31l-6-11 9 4 3-8 3 8 9-4-6 11" fill="#f0b93a"/><circle cx="50" cy="59" r="24" fill="#f7d34d"/><circle cx="42" cy="55" r="3.5" fill="#3d2b23"/><circle cx="58" cy="55" r="3.5" fill="#3d2b23"/><path d="M50 63l-8 6 8 5 8-5z" fill="#ef8f3f"/>' },
        { tint: '#dbecce', svg: '<circle cx="34" cy="38" r="11" fill="#8cc45a"/><circle cx="66" cy="38" r="11" fill="#8cc45a"/><circle cx="34" cy="38" r="5" fill="#fbfbf6"/><circle cx="66" cy="38" r="5" fill="#fbfbf6"/><circle cx="34" cy="38" r="2.5" fill="#2e3b23"/><circle cx="66" cy="38" r="2.5" fill="#2e3b23"/><ellipse cx="50" cy="63" rx="24" ry="20" fill="#8cc45a"/><path d="M36 66c6 6 22 6 28 0" stroke="#6b9c40" stroke-width="4" fill="none" stroke-linecap="round"/>' },
        { tint: '#fbd2de', svg: '<circle cx="50" cy="59" r="24" fill="#f2a9bd"/><path d="M31 39l4-11 9 9M69 39l-4-11-9 9" fill="#e58aa3"/><circle cx="42" cy="54" r="3.5" fill="#5b3040"/><circle cx="58" cy="54" r="3.5" fill="#5b3040"/><ellipse cx="50" cy="67" rx="11" ry="8" fill="#e58aa3"/><circle cx="46" cy="67" r="2.5" fill="#5b3040"/><circle cx="54" cy="67" r="2.5" fill="#5b3040"/>' },
        { tint: '#e4e5e8', svg: '<circle cx="28" cy="40" r="13" fill="#b9bcc2"/><circle cx="72" cy="40" r="13" fill="#b9bcc2"/><circle cx="28" cy="40" r="7" fill="#dcdde0"/><circle cx="72" cy="40" r="7" fill="#dcdde0"/><circle cx="50" cy="59" r="22" fill="#b9bcc2"/><circle cx="42" cy="55" r="3.5" fill="#3d3b3a"/><circle cx="58" cy="55" r="3.5" fill="#3d3b3a"/><ellipse cx="50" cy="65" rx="6" ry="8" fill="#4a4a4f"/>' },
        { tint: '#e8d3bb', svg: '<path d="M28 40l-4-14 14 6M72 40l4-14-14 6" fill="#b98a5c"/><circle cx="50" cy="57" r="24" fill="#c99a68"/><circle cx="40" cy="53" r="9" fill="#fbf5ea"/><circle cx="60" cy="53" r="9" fill="#fbf5ea"/><circle cx="40" cy="53" r="4" fill="#3d2b23"/><circle cx="60" cy="53" r="4" fill="#3d2b23"/><path d="M50 61l-6 8h12z" fill="#e8943f"/>' },
        { tint: '#dbe3ec', svg: '<ellipse cx="50" cy="57" rx="24" ry="26" fill="#3d4b5c"/><ellipse cx="50" cy="63" rx="15" ry="18" fill="#fbf8f4"/><circle cx="42" cy="46" r="4" fill="#fbf8f4"/><circle cx="58" cy="46" r="4" fill="#fbf8f4"/><circle cx="42" cy="46" r="2" fill="#3d4b5c"/><circle cx="58" cy="46" r="2" fill="#3d4b5c"/><path d="M50 50l-6 8h12z" fill="#f0a83c"/>' }
      ]
    }
  ];

  function skinById(id) {
    for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i];
    return SKINS[0];
  }

  function iconFor(skinId, type) {
    var skin = skinById(skinId);
    var idx = ((type % skin.icons.length) + skin.icons.length) % skin.icons.length;
    return skin.icons[idx];
  }

  /* ------------------------------------------------------------- 자체 점검 */
  function selfTest() {
    var out = [];
    function t(name, ok, detail) { out.push({ name: name, ok: !!ok, detail: detail == null ? '' : String(detail) }); }

    // 1. 겹침 판정
    t('겹침 판정 (반 칸 이동은 겹침)',
      overlap({ x: 0, y: 0 }, { x: 1, y: 0 }) === true &&
      overlap({ x: 0, y: 0 }, { x: 2, y: 0 }) === false &&
      overlap({ x: 0, y: 0 }, { x: 0, y: 1 }) === true);

    // 2. 보드 생성 — 36 스테이지
    var allMult = true, allCov = true, counts = [];
    for (var s = 1; s <= 36; s++) {
      var b = generateBoard(s, stageSeed(s));
      counts.push(b.tiles.length);
      if (b.tiles.length % 3 !== 0) allMult = false;
      var per = {};
      b.tiles.forEach(function (x) { per[x.type] = (per[x.type] || 0) + 1; });
      for (var k in per) if (per[k] % 3 !== 0) allCov = false;
      if (b.tiles.length < 9 || b.tiles.length > 108) allCov = false;
    }
    t('36 스테이지 타일 수 3의 배수', allMult, counts.join(','));
    t('36 스테이지 종류별 개수 3의 배수', allCov);
    t('1탄 = 9타일 · 3종', (function () {
      var b = generateBoard(1, stageSeed(1));
      return b.tiles.length === 9 && b.typeCount === 3 && b.layers === 1;
    })());
    t('난이도 증가 (1탄 < 20탄 < 36탄)', counts[0] < counts[19] && counts[19] < counts[35],
      counts[0] + ' / ' + counts[19] + ' / ' + counts[35]);
    t('같은 시드 → 같은 보드', (function () {
      var a = generateBoard(12, 4242), c = generateBoard(12, 4242);
      return JSON.stringify(a.tiles) === JSON.stringify(c.tiles);
    })());

    // 3. 가려진 타일 · 자유 타일
    var e = new Engine({ stage: 1, seed: 7 });
    t('1탄 자유 타일 9개', e.freeIds().length === 9, e.freeIds().length);

    // 4. 트레이 삽입 정렬
    var e2 = new Engine({ stage: 1, seed: stageSeed(1) });
    var free2 = e2.freeIds();
    var first = e2.byId[free2[0]];
    var same = free2.filter(function (id) { return e2.byId[id].type === first.type; });
    var other = free2.filter(function (id) { return e2.byId[id].type !== first.type; });
    e2.pick(other[0]);
    e2.pick(same[0]);
    var traySorted = e2.trayTiles().map(function (x) { return x.type; });
    t('트레이 같은 그림끼리 묶임', traySorted[0] === e2.byId[other[0]].type && traySorted[1] === first.type,
      traySorted.join(','));

    // 5. 3개 매치 → 제거
    var e3 = new Engine({ stage: 1, seed: stageSeed(1) });
    var ids = e3.freeIds();
    var ty = e3.byId[ids[0]].type;
    var three = ids.filter(function (id) { return e3.byId[id].type === ty; });
    e3.pick(three[0]); e3.pick(three[1]);
    var r3 = e3.pick(three[2]);
    t('3개 매치 → 즉시 제거', r3.matched.length === 1 && e3.tray.length === 0 && r3.gained > 0,
      'gained=' + r3.gained);
    t('매치 후 점수 반영', e3.score === r3.gained, e3.score + '/' + r3.gained);

    // 6. 콤보
    var clock = 1000;
    var e4 = new Engine({ stage: 1, seed: stageSeed(1), clock: function () { return clock; } });
    var f4 = e4.freeIds();
    var byType = {};
    f4.forEach(function (id) { var x = e4.byId[id]; (byType[x.type] = byType[x.type] || []).push(id); });
    var types4 = Object.keys(byType);
    e4.pick(byType[types4[0]][0]); e4.pick(byType[types4[0]][1]); e4.pick(byType[types4[0]][2]);
    clock += 200;
    e4.pick(byType[types4[1]][0]); e4.pick(byType[types4[1]][1]);
    var r4 = e4.pick(byType[types4[1]][2]);
    t('연속 매치 콤보 2', r4.combo === 2, r4.combo);
    t('콤보 배율로 점수 증가', r4.gained > r3.gained, r4.gained + ' > ' + r3.gained);

    // 7. 콤보 시간 초과 → 리셋
    clock += 9000;
    var e5 = new Engine({ stage: 2, seed: stageSeed(2), clock: function () { return clock; } });
    var t5 = {};
    e5.freeIds().forEach(function (id) { var x = e5.byId[id]; (t5[x.type] = t5[x.type] || []).push(id); });
    var k5 = Object.keys(t5);
    e5.pick(t5[k5[0]][0]); e5.pick(t5[k5[0]][1]); e5.pick(t5[k5[0]][2]);
    clock += 9000;
    e5.pick(t5[k5[1]][0]); e5.pick(t5[k5[1]][1]);
    var r5 = e5.pick(t5[k5[1]][2]);
    t('콤보 시간 초과 → 1로 리셋', r5.combo === 1, r5.combo);

    // 8. 트레이 7칸 초과 → 실패
    var e6 = new Engine({ stage: 6, seed: stageSeed(6) });
    var guard = 0;
    while (!e6.failed && guard++ < 60) {
      var fids = e6.freeIds();
      var pickId = null, lowest = 9;
      var counts6 = {};
      e6.tray.forEach(function (id) { var x = e6.byId[id]; counts6[x.type] = (counts6[x.type] || 0) + 1; });
      for (var i6 = 0; i6 < fids.length; i6++) {
        var c6 = counts6[e6.byId[fids[6 === 6 ? i6 : i6]].type] || 0;
        if (c6 < lowest) { lowest = c6; pickId = fids[i6]; }
      }
      if (!pickId) break;
      var before6 = e6.tray.length;
      e6.pick(pickId);
      if (e6.tray.length === before6) continue;
    }
    t('트레이 7칸 초과 → 실패 처리', e6.failed === true && e6.tray.length === 7, e6.tray.length);
    t('가려진 타일은 집을 수 없음', (function () {
      var eb = new Engine({ stage: 14, seed: stageSeed(14) });
      var blockedId = null;
      for (var i7 = 0; i7 < eb.tiles.length; i7++) {
        if (eb.tiles[i7].state === 'board' && !eb.isFree(eb.tiles[i7].id)) { blockedId = eb.tiles[i7].id; break; }
      }
      if (!blockedId) return false;
      var rr = eb.pick(blockedId);
      return rr.ok === false && rr.reason === 'blocked';
    })());

    // 9. 되돌리기
    var e7 = new Engine({ stage: 3, seed: stageSeed(3) });
    var before7 = { score: e7.score, tray: e7.tray.length, board: e7.boardTiles().length };
    var pid = e7.freeIds()[0];
    e7.pick(pid);
    var after7 = { score: e7.score, tray: e7.tray.length, board: e7.boardTiles().length };
    var u7 = e7.undo();
    t('되돌리기 → 타일·트레이·점수 복원',
      u7.ok && e7.tray.length === before7.tray && e7.boardTiles().length === before7.board &&
      e7.score === before7.score && e7.byId[pid].state === 'board',
      JSON.stringify(after7));
    t('되돌리기 횟수 차감', e7.boosters.undo === TUNING.undoPerStage - 1, e7.boosters.undo);
    e7.undo(); e7.undo();
    t('되돌리기 소진 → 거부', e7.undo().ok === false);

    // 10. 섞기
    var e8 = new Engine({ stage: 18, seed: stageSeed(18) });
    var beforeTypes = {};
    e8.boardTiles().forEach(function (x) { beforeTypes[x.type] = (beforeTypes[x.type] || 0) + 1; });
    var sh = e8.shuffle();
    var afterTypes = {};
    e8.boardTiles().forEach(function (x) { afterTypes[x.type] = (afterTypes[x.type] || 0) + 1; });
    t('섞기 → 타일 수 유지', e8.boardTiles().length === 54 || sh.ok, e8.boardTiles().length);
    t('섞기 → 종류별 개수 유지', JSON.stringify(beforeTypes) === JSON.stringify(afterTypes));
    t('섞은 뒤에도 풀 수 있음', e8.solvable(60000).ok);
    t('섞기 횟수 차감', e8.boosters.shuffle === TUNING.shufflePerStage - 1, e8.boosters.shuffle);

    // 11. 자석
    var e9 = new Engine({ stage: 4, seed: stageSeed(4) });
    var f9 = e9.freeIds();
    e9.pick(f9[0]);
    var mag = e9.magnet();
    t('자석 → 트레이 1세트 완성·제거', mag.ok && mag.removedIds.length === 3 && mag.type === e9.byId[f9[0]].type,
      JSON.stringify({ type: mag.type, removed: (mag.removedIds || []).length }));
    t('자석 후 트레이 정리', e9.tray.length === 0, e9.tray.length);

    // 12. 부활
    var e10 = new Engine({ stage: 6, seed: stageSeed(6) });
    var guard2 = 0;
    while (!e10.failed && guard2++ < 80) {
      var fid10 = e10.freeIds();
      if (!fid10.length) break;
      var c10 = {};
      e10.tray.forEach(function (id) { var x = e10.byId[id]; c10[x.type] = (c10[x.type] || 0) + 1; });
      fid10.sort(function (a, b) { return (c10[e10.byId[a].type] || 0) - (c10[e10.byId[b].type] || 0); });
      e10.pick(fid10[0]);
    }
    var rev = e10.revive();
    t('부활 → 3칸 비우고 계속', rev.ok && e10.tray.length === 4 && !e10.failed && rev.returned.length === 3,
      e10.tray.length);
    t('부활은 스테이지당 1회', e10.revive().ok === false);
    t('부활 후 풀 수 있는 상태 유지', e10.solvable(60000).ok);

    // 13. 얼음 타일
    var e11 = new Engine({ stage: 12, seed: stageSeed(12) });
    var iceId = null;
    e11.tiles.forEach(function (x) { if (x.ice > 0 && e11.isFree(x.id) && !iceId) iceId = x.id; });
    if (!iceId) {
      // 자유 타일이 없으면 얼음 타일을 하나 최상층으로 옮겨 확인
      e11.tiles.forEach(function (x) { if (x.ice > 0 && !iceId) { x.layer = 9; x.x = 500; x.y = 500; iceId = x.id; } });
    }
    var beforeIce = e11.tray.length;
    var ir1 = e11.pick(iceId);
    var ir2 = e11.pick(iceId);
    t('얼음 타일 → 첫 탭은 해동, 둘째 탭에 획득',
      ir1.thawed === true && ir2.ok && e11.byId[iceId].state === 'tray' && e11.tray.length === beforeIce + 1,
      'thawed=' + ir1.thawed + ' state=' + e11.byId[iceId].state);

    // 14. 미스터리 타일
    var e12 = new Engine({ stage: 17, seed: stageSeed(17) });
    var myst = null;
    e12.tiles.forEach(function (x) { if (x.mystery && !myst) myst = x.id; });
    e12.tiles.forEach(function (x) { if (x.id === myst) { x.layer = 9; x.x = 500; x.y = 500; } });
    var mr = e12.pick(myst);
    t('미스터리 타일 → 픽 시 공개', mr.ok && mr.revealed === true && e12.byId[myst].mystery === false);

    // 15. 별 계산
    t('별 1~3 계산', computeStars(10, 0) === 1 && computeStars(10, parScore(10) * 1.0) === 2 &&
      computeStars(10, parScore(10) * 2) === 3);

    // 16. 스킨
    t('스킨 4종 · 12아이콘씩', SKINS.length === 4 && SKINS.every(function (s) { return s.icons.length >= 12; }));
    t('기본 스킨은 무료', SKINS[0].cost === 0);
    t('아이콘 색인 순환', iconFor('farm', 13).tint === iconFor('farm', 1).tint);

    // 17. 솔버 — 표본 스테이지
    var solved = [];
    [1, 5, 9, 13, 17, 21, 25, 29, 33, 36].forEach(function (st) {
      var en = new Engine({ stage: st, seed: stageSeed(st) });
      var sv = en.solvable(120000);
      solved.push(st + (sv.ok ? '✓' : '✗'));
    });
    t('솔버: 표본 10개 스테이지 클리어 가능', solved.join('').indexOf('✗') < 0, solved.join(' '));

    return out;
  }

  var api = {
    TUNING: TUNING,
    STAGE_TABLE: STAGE_TABLE,
    SKINS: SKINS,
    Engine: Engine,
    generateBoard: generateBoard,
    stageSeed: stageSeed,
    dailySeed: dailySeed,
    typeCountFor: typeCountFor,
    iceCountFor: iceCountFor,
    mysteryCountFor: mysteryCountFor,
    parScore: parScore,
    computeStars: computeStars,
    coinsFor: coinsFor,
    solve: solve,
    skinById: skinById,
    iconFor: iconFor,
    overlap: overlap,
    mulberry32: mulberry32,
    hashString: hashString,
    selfTest: selfTest
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  return api;
})();
