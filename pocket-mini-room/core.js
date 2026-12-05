/* ==========================================================================
   포켓 미니 룸 · core.js
   순수 상태 머신 — DOM을 모른다. 같은 입력이면 언제나 같은 결과(결정적 난수).
   game.js 는 이 상태를 그리기만 하고, verify_game.py 는 tools/model.py 와
   이 파일을 같은 입력으로 돌려 결과가 일치하는지 교차 검증한다.
   ========================================================================== */
(function () {
  'use strict';

  var VERSION = 1;
  var REGEN_MS = 30000;      // 30초마다 에너지 1
  var ENERGY_MAX = 15;
  var BOARD_COLS = 5;
  var BOARD_ROWS = 4;
  var BOARD_SIZE = BOARD_COLS * BOARD_ROWS;
  var TAP_BONUS = 25;        // 25번 탭할 때마다 에너지 +1 (탭 보너스)
  var MERGE_GAIN = { 2: 1, 3: 2, 4: 4, 5: 8 };
  var MAX_MERGE_STARS = 24;
  var MAX_MERGE_COINS = 60;
  var ITEM_TO_STARS = 12;
  var SAVE_KEY = 'pocket.miniroom.v1';

  var CHAINS = {
    fabric: { name: '패브릭', color: 'var(--a)', tiers: ['cotton', 'cushion', 'blanket', 'sofa', 'cloudsofa'],
      labels: ['솜뭉치', '방석', '담요', '소파', '클라우드 소파'] },
    wood: { name: '원목', color: 'var(--wood)', tiers: ['log', 'shelf', 'chair', 'desk', 'bookcase'],
      labels: ['나무토막', '작은 선반', '나무 의자', '원목 책상', '원목 책장'] },
    decor: { name: '소품', color: 'var(--c)', tiers: ['bead', 'plantpot', 'lamp', 'floorlamp', 'chandelier'],
      labels: ['유리구슬', '작은 화분', '테이블 램프', '플로어 램프', '별빛 샹들리에'] }
  };
  var CHAIN_KEYS = ['fabric', 'wood', 'decor'];

  /* 방 정의 — 슬롯 place: floor(u,v) / left(s,h) / right(s,h) / free(x,y) */
  var ROOMS = [
    {
      id: 'sunny', name: '햇살 자취방', tagline: '아침 햇살이 스며드는 첫 번째 방',
      wall: '#fff0dd', wall2: '#f8ddbe', floor: '#d9a97a', glow: '#fff6dd',
      slots: [
        { art: 'bed', cost: 2, place: { area: 'floor', u: 0.48, v: 0.08 } },
        { art: 'rug', cost: 3, flat: true, place: { area: 'floor', u: 0.45, v: 0.55 } },
        { art: 'books', cost: 3, place: { area: 'floor', u: 0.30, v: 0.12 } },
        { art: 'bear', cost: 3, place: { area: 'floor', u: 0.42, v: 0.72 } },
        { art: 'clock', cost: 4, place: { area: 'left', s: 0.16, h: 0.52 } },
        { art: 'plant', cost: 4, place: { area: 'floor', u: 0.93, v: 0.68 } },
        { art: 'basket', cost: 4, place: { area: 'floor', u: 0.16, v: 0.55 } },
        { art: 'chair', cost: 5, need: 'chair', place: { area: 'floor', u: 0.66, v: 0.50 } },
        { art: 'desk', cost: 6, need: 'desk', place: { area: 'floor', u: 0.90, v: 0.26 } },
        { art: 'curtain', cost: 6, place: { area: 'left', s: 0.48, h: 0.42 } },
        { art: 'floorlamp', cost: 7, need: 'floorlamp', place: { area: 'floor', u: 0.09, v: 0.27 } }
      ]
    },
    {
      id: 'cafe', name: '포근한 홈카페', tagline: '커피 향이 번지는 작은 카페',
      wall: '#fff0e3', wall2: '#f7dbc5', floor: '#d6a87e', glow: '#ffe9c9',
      slots: [
        { art: 'hutch', cost: 3, place: { area: 'floor', u: 0.16, v: 0.20 } },
        { art: 'cafetable', cost: 4, place: { area: 'floor', u: 0.52, v: 0.46 } },
        { art: 'cafechair', cost: 4, place: { area: 'floor', u: 0.36, v: 0.60 } },
        { art: 'teacups', cost: 5, place: { area: 'floor', u: 0.42, v: 0.30 } },
        { art: 'vase', cost: 5, place: { area: 'floor', u: 0.20, v: 0.62 } },
        { art: 'breadboard', cost: 5, place: { area: 'floor', u: 0.68, v: 0.62 } },
        { art: 'coffee', cost: 6, place: { area: 'floor', u: 0.95, v: 0.45 } },
        { art: 'cakestand', cost: 6, place: { area: 'floor', u: 0.66, v: 0.34 } },
        { art: 'sofa', cost: 7, need: 'sofa', place: { area: 'floor', u: 0.74, v: 0.14 } },
        { art: 'menuboard', cost: 7, place: { area: 'left', s: 0.40, h: 0.45 } },
        { art: 'bench', cost: 8, place: { area: 'floor', u: 0.16, v: 0.42 } },
        { art: 'sconce', cost: 8, place: { area: 'right', s: 0.55, h: 0.60 } }
      ]
    },
    {
      id: 'studio', name: '고양이 작업실', tagline: '고양이와 함께하는 집중의 방',
      wall: '#fdf1e7', wall2: '#f2d9c5', floor: '#d2a67d', glow: '#f6e8d4',
      slots: [
        { art: 'cattower', cost: 4, place: { area: 'floor', u: 0.30, v: 0.06 } },
        { art: 'bookshelf', cost: 4, place: { area: 'floor', u: 0.80, v: 0.10 } },
        { art: 'catbed', cost: 5, place: { area: 'floor', u: 0.72, v: 0.72 } },
        { art: 'workdesk', cost: 5, place: { area: 'floor', u: 0.55, v: 0.45 } },
        { art: 'scratcher', cost: 6, place: { area: 'floor', u: 0.10, v: 0.30 } },
        { art: 'paperbasket', cost: 6, place: { area: 'floor', u: 0.10, v: 0.62 } },
        { art: 'toyball', cost: 6, place: { area: 'floor', u: 0.45, v: 0.75 } },
        { art: 'monitor', cost: 7, lift: 26, place: { area: 'floor', u: 0.55, v: 0.42 } },
        { art: 'desklamp', cost: 7, lift: 26, place: { area: 'floor', u: 0.70, v: 0.52 } },
        { art: 'catbowl', cost: 8, place: { area: 'floor', u: 0.90, v: 0.88 } },
        { art: 'bookcase', cost: 9, need: 'bookcase', place: { area: 'floor', u: 0.98, v: 0.55 } },
        { art: 'picture', cost: 9, place: { area: 'right', s: 0.85, h: 0.60 } }
      ]
    },
    {
      id: 'roof', name: '별빛 옥탑방', tagline: '별이 가장 가까운 옥상의 방',
      wall: '#f2e6df', wall2: '#e3cec6', floor: '#c3a08f', glow: '#e9e4f6',
      slots: [
        { art: 'tent', cost: 5, place: { area: 'floor', u: 0.78, v: 0.18 } },
        { art: 'blanketbox', cost: 5, place: { area: 'floor', u: 0.05, v: 0.20 } },
        { art: 'beanbag', cost: 6, place: { area: 'floor', u: 0.45, v: 0.55 } },
        { art: 'teatable', cost: 6, place: { area: 'floor', u: 0.62, v: 0.68 } },
        { art: 'record', cost: 7, place: { area: 'floor', u: 0.86, v: 0.62 } },
        { art: 'telescope', cost: 7, place: { area: 'floor', u: 0.99, v: 0.42 } },
        { art: 'bigtree', cost: 8, scMul: 0.86, place: { area: 'floor', u: 0.08, v: 0.62 } },
        { art: 'candles', cost: 8, place: { area: 'floor', u: 0.97, v: 0.85 } },
        { art: 'starmap', cost: 9, place: { area: 'left', s: 0.42, h: 0.55 } },
        { art: 'stringlights', cost: 10, place: { area: 'right', s: 0.22, h: 0.82 } },
        { art: 'moonlamp', cost: 10, place: { area: 'right', s: 0.55, h: 0.70 } },
        { art: 'chandelier', cost: 11, need: 'chandelier', place: { area: 'free', x: 200, y: 66, sc: 0.62 } }
      ]
    }
  ];

  /* ------------------------------- 난수 --------------------------------- */
  function nextRand(save) {
    var a = (save.rng + 0x6D2B79F5) | 0;
    save.rng = a >>> 0;
    var t = Math.imul(a ^ (a >>> 15), a | 1);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function findChain(id) {
    for (var i = 0; i < CHAIN_KEYS.length; i++) {
      var key = CHAIN_KEYS[i], tiers = CHAINS[key].tiers, k = tiers.indexOf(id);
      if (k >= 0) return { key: key, tier: k + 1, len: tiers.length };
    }
    return null;
  }

  function itemLabel(id) {
    var f = findChain(id);
    if (!f) return id;
    return CHAINS[f.key].labels[f.tier - 1];
  }

  function dayString(now) {
    var d = new Date(now);
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  /* ------------------------------ 새 게임 ------------------------------- */
  function newSave(now, seed) {
    now = now || Date.now();
    var s = {
      v: VERSION,
      seed: seed || 20260120,
      rng: 0,
      stars: 2,
      coins: 30,
      energy: ENERGY_MAX,
      energyAt: now,
      taps: 0,
      board: new Array(BOARD_SIZE).fill(null),
      slots: ROOMS.map(function () { return {}; }),
      dex: {},
      room: 0,
      unlocked: ROOMS.map(function (r, i) { return i === 0; }),
      completed: ROOMS.map(function () { return false; }),
      daily: { day: dayString(now), claimed: false },
      stats: { opened: 0, merges: 0, filled: 0, taps: 0, boxes: 0 },
      muted: false,
      startedAt: now,
      lastAt: now
    };
    s.rng = s.seed >>> 0;
    return s;
  }

  function normalize(save, now) {
    now = now || Date.now();
    if (!save || typeof save !== 'object' || save.v !== VERSION) return newSave(now);
    var base = newSave(now, save.seed);
    for (var k in base) if (!(k in save)) save[k] = base[k];
    if (!Array.isArray(save.board) || save.board.length !== BOARD_SIZE) save.board = new Array(BOARD_SIZE).fill(null);
    for (var i = 0; i < save.board.length; i++) {
      var c = save.board[i];
      if (c === null || c === undefined) { save.board[i] = null; continue; }
      if (typeof c !== 'string' || (c !== 'box' && !findChain(c))) save.board[i] = null;
    }
    if (!Array.isArray(save.slots) || save.slots.length !== ROOMS.length) {
      save.slots = ROOMS.map(function () { return {}; });
    }
    ROOMS.forEach(function (r, ri) {
      if (!save.slots[ri] || typeof save.slots[ri] !== 'object') save.slots[ri] = {};
      for (var idx in save.slots[ri]) {
        var v = save.slots[ri][idx];
        if (!v || !r.slots[Number(idx)]) { delete save.slots[ri][idx]; continue; }
        v.tone = Math.max(0, Math.min(3, v.tone | 0));
        v.dx = Math.max(-24, Math.min(24, +v.dx || 0));
        v.dy = Math.max(-16, Math.min(16, +v.dy || 0));
      }
    });
    if (!Array.isArray(save.unlocked) || save.unlocked.length !== ROOMS.length) save.unlocked = ROOMS.map(function (r, i) { return i === 0; });
    if (!Array.isArray(save.completed) || save.completed.length !== ROOMS.length) save.completed = ROOMS.map(function () { return false; });
    if (!save.dex || typeof save.dex !== 'object') save.dex = {};
    if (!save.stats) save.stats = { opened: 0, merges: 0, filled: 0, taps: 0, boxes: 0 };
    save.room = Math.max(0, Math.min(ROOMS.length - 1, save.room | 0));
    if (!save.unlocked[save.room]) save.room = 0;
    save.stars = Math.max(0, save.stars | 0);
    save.coins = Math.max(0, save.coins | 0);
    save.energy = Math.max(0, Math.min(ENERGY_MAX, save.energy | 0));
    return save;
  }

  /* ------------------------------- 에너지 ------------------------------- */
  function tickEnergy(save, now) {
    if (save.energy >= ENERGY_MAX) { save.energyAt = now; return 0; }
    var gained = 0;
    var elapsed = now - save.energyAt;
    if (elapsed < 0) { save.energyAt = now; return 0; }
    var steps = Math.floor(elapsed / REGEN_MS);
    if (steps > 0) {
      gained = Math.min(steps, ENERGY_MAX - save.energy);
      save.energy += gained;
      save.energyAt += steps * REGEN_MS;
      if (save.energy >= ENERGY_MAX) save.energyAt = now;
    }
    return gained;
  }

  function energyIn(save, now) {
    if (save.energy >= ENERGY_MAX) return 0;
    return Math.max(0, REGEN_MS - ((now - save.energyAt) % REGEN_MS));
  }

  function tap(save, now) {
    save.stats.taps = (save.stats.taps || 0) + 1;
    save.taps = (save.taps || 0) + 1;
    if (save.taps % TAP_BONUS === 0) {
      tickEnergy(save, now);
      if (save.energy < ENERGY_MAX) { save.energy += 1; return true; }
    }
    return false;
  }

  /* -------------------------------- 보드 -------------------------------- */
  function freeCell(save, from) {
    from = from || 0;
    for (var k = 0; k < BOARD_SIZE; k++) {
      var i = (from + k) % BOARD_SIZE;
      if (!save.board[i]) return i;
    }
    return -1;
  }

  function countFree(save) {
    var n = 0;
    for (var i = 0; i < BOARD_SIZE; i++) if (!save.board[i]) n++;
    return n;
  }

  /* 상자 소환: 에너지 1 (없으면 코인 30) → 빈 칸에 상자 */
  var BOX_COIN_COST = 30;
  function spawnBox(save, now, payWithCoins) {
    var idx = freeCell(save);
    if (idx < 0) return { ok: false, reason: 'boardFull' };
    tickEnergy(save, now);
    if (save.energy > 0 && !payWithCoins) {
      save.energy -= 1;
    } else if (payWithCoins || save.energy === 0) {
      if (save.coins < BOX_COIN_COST) return { ok: false, reason: 'noEnergy' };
      save.coins -= BOX_COIN_COST;
    }
    save.board[idx] = 'box';
    save.stats.boxes = (save.stats.boxes || 0) + 1;
    return { ok: true, cell: idx };
  }

  /* 상자 열기: 3개 아이템(가끔 코인) */
  function openBox(save, idx) {
    if (save.board[idx] !== 'box') return { ok: false, reason: 'notBox' };
    save.board[idx] = null;
    var got = [], coins = 0, placed = [];
    var order = [idx];
    for (var k = 1; k < BOARD_SIZE; k++) order.push((idx + k) % BOARD_SIZE);
    for (var i = 0; i < 3; i++) {
      var r1 = nextRand(save);
      var chainKey = CHAIN_KEYS[Math.floor(nextRand(save) * CHAIN_KEYS.length)];
      if (r1 < 0.10) { coins += 6; got.push({ coin: 6 }); continue; }
      var id = CHAINS[chainKey].tiers[0];
      got.push({ id: id });
      for (var j = 0; j < order.length; j++) {
        var cell = order[j];
        if (!save.board[cell]) { save.board[cell] = id; placed.push(cell); break; }
      }
    }
    save.coins += coins;
    save.stats.opened = (save.stats.opened || 0) + 1;
    return { ok: true, got: got, coins: coins, placed: placed };
  }

  function merge(save, a, b) {
    if (a === b) return { ok: false, reason: 'same' };
    var ia = save.board[a], ib = save.board[b];
    if (!ia || !ib) return { ok: false, reason: 'empty' };
    if (ia !== ib) return { ok: false, reason: 'diff' };
    if (ia === 'box') return { ok: false, reason: 'box' };
    var f = findChain(ia);
    if (!f) return { ok: false, reason: 'unknown' };
    if (f.tier >= f.len) {
      save.board[a] = null; save.board[b] = null;
      save.stars += MAX_MERGE_STARS; save.coins += MAX_MERGE_COINS;
      save.stats.merges = (save.stats.merges || 0) + 1;
      return { ok: true, max: true, stars: MAX_MERGE_STARS, coins: MAX_MERGE_COINS, id: ia };
    }
    var nextId = CHAINS[f.key].tiers[f.tier];
    save.board[a] = nextId; save.board[b] = null;
    var gain = MERGE_GAIN[f.tier + 1] || 0;
    save.stars += gain;
    save.dex[nextId] = (save.dex[nextId] || 0) + 1;
    save.stats.merges = (save.stats.merges || 0) + 1;
    return { ok: true, id: nextId, tier: f.tier + 1, stars: gain, cell: a };
  }

  /* 최고 등급 아이템을 방 슬롯에 바로 놓기 (필요 슬롯이면 무료) */
  function itemSlotTarget(save, id) {
    var room = ROOMS[save.room];
    for (var i = 0; i < room.slots.length; i++) {
      if (room.slots[i].need === id && !save.slots[save.room][i]) return i;
    }
    return -1;
  }

  function useItem(save, idx) {
    var id = save.board[idx];
    if (!id || id === 'box') return { ok: false, reason: 'empty' };
    var f = findChain(id);
    if (!f || f.tier < 5) return { ok: false, reason: 'notMax' };
    var target = itemSlotTarget(save, id);
    if (target >= 0) {
      var res = fillSlot(save, save.room, target, idx);
      return res;
    }
    save.board[idx] = null;
    save.stars += ITEM_TO_STARS;
    return { ok: true, stars: ITEM_TO_STARS, converted: true };
  }

  /* ------------------------------- 방 꾸미기 ----------------------------- */
  function slotState(save, room, i) {
    return save.slots[room] && save.slots[room][i] ? save.slots[room][i] : null;
  }

  function roomProgress(save, room) {
    var slots = ROOMS[room].slots, n = 0;
    for (var i = 0; i < slots.length; i++) if (slotState(save, room, i)) n++;
    return { filled: n, total: slots.length, done: n === slots.length };
  }

  function fillSlot(save, room, i, itemIdx) {
    if (!save.unlocked[room]) return { ok: false, reason: 'locked' };
    var slot = ROOMS[room].slots[i];
    if (!slot) return { ok: false, reason: 'noSlot' };
    if (slotState(save, room, i)) return { ok: false, reason: 'filled' };
    var cost = slot.cost, usedItem = null;
    if (itemIdx !== undefined && itemIdx !== null && itemIdx >= 0) {
      if (save.board[itemIdx] !== slot.need) return { ok: false, reason: 'wrongItem' };
    }
    if (slot.need) {
      var idx = -1;
      if (itemIdx !== undefined && itemIdx !== null && itemIdx >= 0) idx = itemIdx;
      else idx = save.board.indexOf(slot.need);
      if (idx >= 0) { save.board[idx] = null; cost = 0; usedItem = slot.need; }
    }
    if (cost > 0) {
      if (save.stars < cost) return { ok: false, reason: 'noStars', cost: cost };
      save.stars -= cost;
    }
    if (!save.slots[room]) save.slots[room] = {};
    save.slots[room][i] = { tone: 0, dx: 0, dy: 0 };
    save.dex[slot.art] = (save.dex[slot.art] || 0) + 1;
    save.stats.filled = (save.stats.filled || 0) + 1;
    var prog = roomProgress(save, room);
    var res = { ok: true, cost: cost, usedItem: usedItem, complete: false, unlocked: -1 };
    if (prog.done) {
      save.completed[room] = true;
      save.stars += 30; save.coins += 80;
      res.complete = true;
      res.bonusStars = 30; res.bonusCoins = 80;
      var next = room + 1;
      if (next < ROOMS.length && !save.unlocked[next]) {
        save.unlocked[next] = true;
        res.unlocked = next;
      }
    }
    return res;
  }

  function setRoom(save, room) {
    if (!save.unlocked[room]) return false;
    save.room = room;
    return true;
  }

  function setTone(save, room, i, tone) {
    var st = slotState(save, room, i);
    if (!st) return false;
    st.tone = ((tone % 4) + 4) % 4;
    return st.tone;
  }

  function nudge(save, room, i, axis, delta) {
    var st = slotState(save, room, i);
    if (!st) return false;
    if (axis === 'x') st.dx = Math.max(-24, Math.min(24, st.dx + delta));
    else st.dy = Math.max(-16, Math.min(16, st.dy + delta));
    return true;
  }

  /* ------------------------------- 일일 선물 ----------------------------- */
  function dailyReady(save, now) {
    return save.daily.day !== dayString(now) || !save.daily.claimed;
  }

  function claimDaily(save, now) {
    var today = dayString(now);
    if (save.daily.day === today && save.daily.claimed) return { ok: false, reason: 'already' };
    var got = [];
    for (var i = 0; i < 2; i++) {
      var chainKey = CHAIN_KEYS[Math.floor(nextRand(save) * CHAIN_KEYS.length)];
      var id = CHAINS[chainKey].tiers[0];
      var cell = freeCell(save);
      if (cell >= 0) { save.board[cell] = id; got.push(id); }
    }
    save.stars += 6; save.coins += 60;
    save.energy = Math.min(ENERGY_MAX, save.energy + 3);
    save.daily = { day: today, claimed: true };
    return { ok: true, stars: 6, coins: 60, energy: 3, items: got };
  }

  /* -------------------------------- 저장 --------------------------------- */
  function serialize(save) { return JSON.stringify(save); }

  function deserialize(raw, now) {
    if (!raw) return newSave(now);
    try { return normalize(JSON.parse(raw), now); } catch (e) { return newSave(now); }
  }

  function dexList() {
    var seen = {}, out = [];
    ROOMS.forEach(function (r) {
      r.slots.forEach(function (s) {
        if (!seen[s.art]) { seen[s.art] = 1; out.push(s.art); }
      });
    });
    CHAIN_KEYS.forEach(function (k) {
      CHAINS[k].tiers.forEach(function (id) { if (!seen[id]) { seen[id] = 1; out.push(id); } });
    });
    return out;
  }

  window.PMR_CORE = {
    VERSION: VERSION, REGEN_MS: REGEN_MS, ENERGY_MAX: ENERGY_MAX, BOARD_COLS: BOARD_COLS,
    BOARD_ROWS: BOARD_ROWS, BOARD_SIZE: BOARD_SIZE, TAP_BONUS: TAP_BONUS, SAVE_KEY: SAVE_KEY,
    BOX_COIN_COST: BOX_COIN_COST, ITEM_TO_STARS: ITEM_TO_STARS, MERGE_GAIN: MERGE_GAIN,
    CHAINS: CHAINS, CHAIN_KEYS: CHAIN_KEYS, ROOMS: ROOMS,
    newSave: newSave, normalize: normalize, nextRand: nextRand,
    tickEnergy: tickEnergy, energyIn: energyIn, tap: tap,
    freeCell: freeCell, countFree: countFree, spawnBox: spawnBox, openBox: openBox,
    merge: merge, useItem: useItem, itemSlotTarget: itemSlotTarget,
    fillSlot: fillSlot, slotState: slotState, roomProgress: roomProgress, setRoom: setRoom,
    setTone: setTone, nudge: nudge, dailyReady: dailyReady, claimDaily: claimDaily,
    serialize: serialize, deserialize: deserialize, dayString: dayString,
    findChain: findChain, itemLabel: itemLabel, dexList: dexList
  };
})();
