/*!
 * ⛏️ 두더지 광산 탐험 · MOLE MINE QUEST — core rules
 * 청솔제이 (com.csjlabs.molemine)
 * DOM 을 전혀 쓰지 않는 순수 규칙 모듈. tools/model.py 가 같은 연산 순서로 이식되어 있다.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MINECORE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const M32 = 0xFFFFFFFF;

  /* ---------------------------------------------------------------- 튜닝 */
  const T = {
    version: 1,
    saveKey: 'mole.mine.quest.v1',
    cols: 8,              // 광산 가로 칸 수
    startCol: 4,          // 시작 세로굴 위치
    maxRows: 400,         // 최대 심도(m)
    moveSec: 0.09,        // 이미 뚫린 칸으로 이동
    liftSec: 1.1,         // 귀환·긴급구조 리프트 시간
    oxBase: 100,          // 기본 산소
    oxIdle: 0.9,          // 서기/이동 중 초당 산소
    oxDig: 2.4,           // 파는 중 초당 산소
    bagSlots: [12, 20, 32, 48],
    pickPower: [1, 1.9, 3.2, 4.8, 7],
    dynCharges: [0, 2, 3, 5],
    dynRadius: 1,
    tankBonus: [0, 35, 80, 140, 200],
    depthBonus: 3,        // 정산 시 1m 당 보너스 코인
    bombOx: 8,            // 폭탄 광석에 휘말릴 때 잃는 산소
    comboWait: 0,         // (예약)
    costs: {
      pick: [0, 160, 450, 1200, 2900],
      bag: [0, 120, 340, 900],
      tank: [0, 140, 390, 1000],
      dyn: [0, 220, 650, 1500],
    },
  };

  /* ------------------------------------------------------------- 지층 정의 */
  const LAYERS = [
    { id: 'soil',    name: '표토',      from: 1,   to: 14,  hard: [0.42, 0.62], tier: 1,
      ore: { coal: 24, copper: 16 }, bomb: 0.03, hardRock: 0.04, art: 0 },
    { id: 'clay',    name: '점토',      from: 15,  to: 39,  hard: [0.75, 1.05], tier: 1,
      ore: { coal: 16, copper: 18, silver: 8 }, bomb: 0.05, hardRock: 0.05, art: 0 },
    { id: 'rock',    name: '암반',      from: 40,  to: 79,  hard: [1.25, 1.75], tier: 2,
      ore: { copper: 10, silver: 18, gold: 10, ruby: 3 }, bomb: 0.05, hardRock: 0.06, art: 0.003 },
    { id: 'crystal', name: '수정동굴',  from: 80,  to: 129, hard: [1.90, 2.50], tier: 3,
      ore: { silver: 8, gold: 15, ruby: 10, emerald: 8, diamond: 2 }, bomb: 0.05, hardRock: 0.06, art: 0.007 },
    { id: 'ruins',   name: '고대 유적', from: 130, to: 400, hard: [2.50, 3.20], tier: 4,
      ore: { gold: 9, ruby: 11, emerald: 13, diamond: 8 }, bomb: 0.04, hardRock: 0.05, art: 0.012 },
  ];

  const ORES = {
    coal:    { name: '석탄',       value: 6,   glyph: '#4a4550', tier: 0 },
    copper:  { name: '구리',       value: 14,  glyph: '#e0884c', tier: 0 },
    silver:  { name: '은',         value: 26,  glyph: '#cfd8e2', tier: 1 },
    gold:    { name: '금',         value: 55,  glyph: '#f6c53f', tier: 2 },
    ruby:    { name: '루비',       value: 110, glyph: '#e8546a', tier: 2 },
    emerald: { name: '에메랄드',   value: 160, glyph: '#4fbf87', tier: 3 },
    diamond: { name: '다이아몬드', value: 320, glyph: '#93dfec', tier: 3 },
  };
  const ORE_KEYS = ['coal', 'copper', 'silver', 'gold', 'ruby', 'emerald', 'diamond'];

  const ARTIFACTS = {
    bronze_lamp:   { name: '청동 램프',       value: 150, desc: '옛 광부가 쓰던 기름 램프. 아직 기름 냄새가 난다.' },
    old_pick:      { name: '옛 광부의 곡괭이', value: 180, desc: '손잡이에 이름이 새겨진 낡은 곡괭이.' },
    crystal_skull: { name: '수정 해골',        value: 240, desc: '수정으로 깎은 작은 해골. 촛불에 비치면 반짝인다.' },
    gold_mole:     { name: '황금 두더지 상',   value: 320, desc: '광산을 지킨다는 전설의 두더지 조각상.' },
    rune_tablet:   { name: '룬 석판',          value: 400, desc: '빛나는 글자가 새겨진 돌판. 뜻은 아무도 모른다.' },
    amber_beetle:  { name: '호박 속 딱정벌레', value: 500, desc: '수백만 년 전 딱정벌레가 호박에 갇혔다.' },
  };
  const ART_KEYS = ['bronze_lamp', 'old_pick', 'crystal_skull', 'gold_mole', 'rune_tablet', 'amber_beetle'];
  const CODEX_KEYS = ORE_KEYS.concat(ART_KEYS);
  const CODEX_ALL_BONUS = 1500;

  /* ------------------------------------------------------------------ RNG */
  // mulberry 계열 해시 — tools/model.py 와 비트 단위로 동일하다.
  function mix32(x) {
    x = (x ^ (x >>> 16)) >>> 0;
    x = Math.imul(x, 0x7feb352d) >>> 0;
    x = (x ^ (x >>> 15)) >>> 0;
    x = Math.imul(x, 0x846ca68b) >>> 0;
    x = (x ^ (x >>> 16)) >>> 0;
    return x >>> 0;
  }
  function imul32(a, b) { return Math.imul(a, b) >>> 0; }
  function rand(seed, c, r, k) {
    const a = mix32((seed ^ imul32(r, 0x9e3779b1)) >>> 0);
    const b = mix32((a ^ imul32(c + 1, 0x85ebca77)) >>> 0);
    const h = mix32((b ^ imul32(k + 1, 0x2545f491)) >>> 0);
    return h / 4294967296;
  }

  /* ------------------------------------------------------------- 지층 계산 */
  function layerIndex(row) {
    if (row <= 0) return -1;
    for (let i = 0; i < LAYERS.length; i++) {
      if (row >= LAYERS[i].from && row <= LAYERS[i].to) return i;
    }
    return LAYERS.length - 1;
  }
  function layerName(row) {
    const i = layerIndex(row);
    return i < 0 ? '지상' : LAYERS[i].name;
  }
  function layerId(row) {
    const i = layerIndex(row);
    return i < 0 ? 'sky' : LAYERS[i].id;
  }

  function weightedOre(L, x) {
    const keys = Object.keys(L.ore);
    let acc = 0;
    for (let i = 0; i < keys.length; i++) {
      acc += L.ore[keys[i]];
      if (x * 100 < acc) return keys[i];
    }
    return null;
  }
  function pickArtifact(seed, c, r) {
    const x = rand(seed, c, r, 6);
    const i = Math.floor(x * ART_KEYS.length);
    return ART_KEYS[i < 0 ? 0 : i >= ART_KEYS.length ? ART_KEYS.length - 1 : i];
  }

  /* --------------------------------------------------------------- 칸 생성 */
  // 같은 (seed, c, r) 은 언제나 같은 칸을 만든다 → 광산이 저장 없이도 재현된다.
  function cellAt(g, r, c) {
    if (r <= 0) {
      return { r: r, c: c, kind: 'sky', layer: 'sky', hard: 0, tier: 1,
               ore: null, mod: 'plain', dug: true, p: 0 };
    }
    const ri = layerIndex(r);
    const L = LAYERS[ri];
    const seed = g.seed >>> 0;
    let hard = L.hard[0] + (L.hard[1] - L.hard[0]) * rand(seed, c, r, 1);
    let tier = L.tier;
    let ore = weightedOre(L, rand(seed, c, r, 2));
    let kind = L.id;
    let mod = 'plain';

    const artR = rand(seed, c, r, 5);
    if (L.art > 0 && artR < L.art) {
      ore = pickArtifact(seed, c, r);
      kind = 'artifact';
    }
    const bombR = rand(seed, c, r, 3);
    if (bombR < L.bomb) {
      mod = 'bomb';
      ore = null;
      kind = 'bomb';
      hard = hard * 0.85;
    }
    const hrR = rand(seed, c, r, 4);
    if (hrR < L.hardRock) {
      mod = 'hard';
      hard = hard * 1.7;
      // 얕은 층의 단단한 바위는 '느릴' 뿐, 곡괭이를 막지 않는다 (초반 좌절 방지)
      if (ri >= 2) tier = tier + 1 > 5 ? 5 : tier + 1;
    }
    return { r: r, c: c, kind: kind, layer: L.id, hard: hard, tier: tier,
             ore: ore, mod: mod, p: 0 };
  }

  /* ------------------------------------------------------------- 게임 상태 */
  function newGame(seed) {
    const s = (seed === undefined || seed === null) ? (Date.now() >>> 0) : (seed >>> 0);
    return {
      seed: s,
      coins: 0,
      up: { pick: 1, bag: 1, tank: 1, dyn: 0 },
      codex: {},
      codexDone: false,
      depthBest: 0,
      runs: 0,
      earned: 0,
      sound: true,
      dug: [],
      partial: {},
    };
  }

  function maxOx(tankLevel) {
    return T.oxBase + (T.tankBonus[tankLevel] || 0);
  }
  function bagCap(bagLevel) {
    return T.bagSlots[bagLevel - 1] || T.bagSlots[0];
  }
  function valueOf(key) {
    if (ORES[key]) return ORES[key].value;
    if (ARTIFACTS[key]) return ARTIFACTS[key].value;
    return 0;
  }
  function nameOf(key) {
    if (ORES[key]) return ORES[key].name;
    if (ARTIFACTS[key]) return ARTIFACTS[key].name;
    return key;
  }
  function isArtifact(key) { return !!ARTIFACTS[key]; }

  function newRun(g) {
    return {
      phase: 'dig',                 // dig | lift | rescue | done | settled
      ox: maxOx(g.up.tank),
      oxMax: maxOx(g.up.tank),
      cap: bagCap(g.up.bag),
      bag: [],
      mole: { c: T.startCol, r: 0 },
      act: null,
      dyn: T.dynCharges[g.up.dyn],
      dynMax: T.dynCharges[g.up.dyn],
      maxDepth: 0,
      collected: {},
      bonus: 0,
      liftT: 0,
      t: 0,
      msg: '',
      msgT: 0,
      shake: 0,
      settled: null,
      events: [],
      digs: 0,
      breaks: 0,
      rescued: false,
    };
  }

  /* ------------------------------------------------------------ 땅(터널) */
  function isDug(g, r, c) {
    if (r <= 0) return true;
    const row = g.dug[r];
    return !!(row && row[c]);
  }
  function setDug(g, r, c) {
    if (r <= 0) return;
    let row = g.dug[r];
    if (!row) {
      row = new Array(T.cols).fill(0);
      g.dug[r] = row;
    }
    row[c] = 1;
  }

  /* ---------------------------------------------------------------- 이벤트 */
  function emit(s, ev) { s.events.push(ev); }
  function say(s, text) { s.msg = text; s.msgT = 1.6; }

  /* ------------------------------------------------------------------ 수집 */
  function addCodex(g, key) {
    if (!g.codex[key]) {
      g.codex[key] = 1;
      return true;
    }
    g.codex[key] += 1;
    return false;
  }
  function codexCount(g) {
    let n = 0;
    for (let i = 0; i < CODEX_KEYS.length; i++) if (g.codex[CODEX_KEYS[i]]) n++;
    return n;
  }

  function collect(g, s, key) {
    if (s.bag.length >= s.cap) {
      emit(s, { t: 'full', k: key });
      return false;
    }
    const art = isArtifact(key);
    const v = valueOf(key);
    s.bag.push({ k: key, kind: art ? 'artifact' : 'ore', v: v });
    s.collected[key] = (s.collected[key] || 0) + 1;
    const first = addCodex(g, key);
    const ev = { t: 'get', k: key, v: v, art: art, first: first };
    if (first && art) {
      s.bonus += v;
      ev.bonus = v;
    }
    if (!g.codexDone && codexCount(g) >= CODEX_KEYS.length) {
      g.codexDone = true;
      s.bonus += CODEX_ALL_BONUS;
      emit(s, { t: 'codexAll', v: CODEX_ALL_BONUS });
    }
    emit(s, ev);
    return true;
  }

  /* -------------------------------------------------------------- 폭발 처리 */
  function blast(g, s, r0, c0, radius, opts) {
    const opts2 = opts || {};
    let broke = 0, got = 0;
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        if (opts2.plus && Math.abs(dr) + Math.abs(dc) > radius) continue;
        const r = r0 + dr, c = c0 + dc;
        if (r <= 0 || r >= T.maxRows || c < 0 || c >= T.cols) continue;
        if (isDug(g, r, c)) continue;
        const cell = cellAt(g, r, c);
        setDug(g, r, c);
        const pk = r + ',' + c;
        if (g.partial[pk]) delete g.partial[pk];
        broke++;
        if (cell.ore && collect(g, s, cell.ore)) got++;
      }
    }
    return { broke: broke, got: got };
  }

  /* ---------------------------------------------------------- 행동 시작 */
  function startAction(g, s, dir) {
    if (s.phase !== 'dig') return false;
    const dc = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    const dr = dir === 'down' ? 1 : dir === 'up' ? -1 : 0;
    if (!dc && !dr) return false;
    const c = s.mole.c + dc, r = s.mole.r + dr;
    if (c < 0 || c >= T.cols || r < 0 || r >= T.maxRows) {
      say(s, '더는 갈 수 없어요');
      return false;
    }
    if (dir === 'up' && !isDug(g, r, c)) {
      say(s, '천장은 파지 못해요');
      return false;
    }
    if (isDug(g, r, c)) {
      s.act = { kind: 'move', c: c, r: r, t: 0, dur: T.moveSec, dir: dir };
      return true;
    }
    const cell = cellAt(g, r, c);
    if (cell.tier > g.up.pick) {
      say(s, '더 단단한 바위! 곡괭이 Lv.' + cell.tier + ' 필요');
      emit(s, { t: 'blocked', c: c, r: r, need: cell.tier });
      return false;
    }
    if (cell.ore && s.bag.length >= s.cap) {
      say(s, '배낭이 가득! 지상으로 귀환하세요');
      emit(s, { t: 'full', k: cell.ore });
      return false;
    }
    s.act = { kind: 'dig', c: c, r: r, t: 0, dur: 0, dir: dir };
    return true;
  }

  function digProgress(g, r, c) {
    const v = g.partial[r + ',' + c];
    return v ? v : 0;
  }

  /* --------------------------------------------------------------- 스텝 */
  function step(g, s, dt, input) {
    s.events.length = 0;
    if (s.msgT > 0) s.msgT = Math.max(0, s.msgT - dt);
    if (s.shake > 0) s.shake = Math.max(0, s.shake - dt);

    if (s.phase === 'lift' || s.phase === 'rescue') {
      s.liftT += dt;
      if (s.liftT >= T.liftSec) {
        s.liftT = T.liftSec;
        s.phase = 'done';
        emit(s, { t: 'arrive' });
      }
      return s;
    }
    if (s.phase !== 'dig') return s;

    s.t += dt;

    const a0 = s.act;
    const rate = (a0 && a0.kind === 'dig') ? T.oxDig : T.oxIdle;
    s.ox = Math.max(0, s.ox - rate * dt);
    if (s.ox <= 0) {
      s.act = null;
      s.phase = 'rescue';
      s.liftT = 0;
      s.rescued = true;
      say(s, '산소 0! 긴급 구조 출발');
      emit(s, { t: 'rescue' });
      return s;
    }

    const dir = (input && input.dir) || null;
    if (s.act && dir && dir !== s.act.dir) s.act = null;   // 방향 전환 = 파기 취소
    if (!s.act) {
      if (!dir) return s;
      if (!startAction(g, s, dir)) return s;
    }

    const a = s.act;
    a.t += dt;

    if (a.kind === 'move') {
      if (a.t + 1e-9 >= a.dur) {
        s.mole = { c: a.c, r: a.r };
        s.act = null;
        if (a.r > s.maxDepth) s.maxDepth = a.r;
        emit(s, { t: 'step', c: a.c, r: a.r });
      }
      return s;
    }

    // 파기
    const cell = cellAt(g, a.r, a.c);
    const pk = a.r + ',' + a.c;
    const p0 = g.partial[pk] || 0;
    const power = T.pickPower[g.up.pick - 1];
    const p1 = Math.min(1, p0 + (power * dt) / cell.hard);
    g.partial[pk] = p1;
    s.digs += 1;
    if (p1 > p0) emit(s, { t: 'dig', c: a.c, r: a.r, p: p1, mod: cell.mod });
    if (p1 < 1) return s;

    // 파냄 완료
    delete g.partial[pk];
    setDug(g, a.r, a.c);
    s.mole = { c: a.c, r: a.r };
    s.act = null;
    if (a.r > s.maxDepth) s.maxDepth = a.r;
    s.breaks += 1;
    emit(s, { t: 'break', c: a.c, r: a.r, mod: cell.mod, layer: cell.layer });
    if (cell.ore) collect(g, s, cell.ore);

    if (cell.mod === 'bomb') {
      const out = blast(g, s, a.r, a.c, 1, {});
      s.ox = Math.max(0, s.ox - T.bombOx);
      s.shake = 0.42;
      emit(s, { t: 'boom', c: a.c, r: a.r, broke: out.broke, got: out.got });
      if (s.ox <= 0) {
        s.phase = 'rescue';
        s.liftT = 0;
        s.rescued = true;
        say(s, '폭발에 산소까지… 긴급 구조!');
        emit(s, { t: 'rescue' });
      }
    }
    return s;
  }

  // 조작 없이 시간만 흘리기(대기) — 게임에는 없고 검증용
  function tick(g, s, dt) { return step(g, s, dt, null); }

  /* -------------------------------------------------------- 다이너마이트 */
  function useDynamite(g, s) {
    if (s.phase !== 'dig') return { ok: false, reason: 'phase' };
    if (s.dyn <= 0) {
      say(s, '다이너마이트가 없어요');
      return { ok: false, reason: 'empty' };
    }
    s.dyn -= 1;
    const out = blast(g, s, s.mole.r, s.mole.c, T.dynRadius, {});
    s.shake = 0.5;
    emit(s, { t: 'boom', c: s.mole.c, r: s.mole.r, broke: out.broke, got: out.got });
    emit(s, { t: 'dyn', left: s.dyn });
    return { ok: true, broke: out.broke, got: out.got, left: s.dyn };
  }

  /* ------------------------------------------------------------------ 귀환 */
  function lift(g, s) {
    if (s.phase !== 'dig') return false;
    s.act = null;
    s.phase = 'lift';
    s.liftT = 0;
    say(s, '지상으로 귀환!');
    emit(s, { t: 'lift' });
    return true;
  }

  /* ------------------------------------------------------------------ 정산 */
  function settle(g, s) {
    if (s.settled) return s.settled;
    let oreCoins = 0;
    const items = [];
    for (let i = 0; i < s.bag.length; i++) {
      oreCoins += s.bag[i].v;
      items.push({ k: s.bag[i].k, v: s.bag[i].v, kind: s.bag[i].kind });
    }
    const depthBonus = s.maxDepth * T.depthBonus;
    const codexBonus = s.bonus || 0;
    const total = oreCoins + depthBonus + codexBonus;
    g.coins += total;
    g.earned += total;
    if (s.maxDepth > g.depthBest) g.depthBest = s.maxDepth;
    g.runs += 1;
    const out = {
      oreCoins: oreCoins,
      depthBonus: depthBonus,
      codexBonus: codexBonus,
      total: total,
      count: items.length,
      items: items,
      depth: s.maxDepth,
      rescue: !!s.rescued,
      coins: g.coins,
    };
    s.bag = [];
    s.phase = 'settled';
    s.settled = out;
    return out;
  }

  /* --------------------------------------------------------------- 업그레이드 */
  const UP_NAME = { pick: '곡괭이', bag: '배낭', tank: '산소통', dyn: '다이너마이트' };
  const UP_MAX = { pick: 5, bag: 4, tank: 4, dyn: 3 };
  const UP_DESC = {
    pick: '단단한 땅을 더 빠르게 파고, 깊은 지층에 들어갑니다',
    bag: '한 번에 더 많은 보석을 담아 올라옵니다',
    tank: '산소가 늘어 더 깊이 오래 탐험합니다',
    dyn: '주변 3×3을 한 번에 부수고 광물을 챕니다',
  };

  function costAt(key, lv) {
    // 다이너마이트는 Lv.0(없음)에서 시작하므로 비용표를 한 칸 밀어 읽는다.
    const idx = lv + (key === 'dyn' ? 1 : 0);
    return T.costs[key][idx];
  }

  function upgradeInfo(g, key) {
    const lv = g.up[key];
    const max = UP_MAX[key];
    const cost = lv < max ? costAt(key, lv) : null;
    return {
      key: key,
      name: UP_NAME[key],
      level: lv,
      max: max,
      cost: cost,
      maxed: lv >= max,
      canBuy: cost !== null && g.coins >= cost,
      desc: UP_DESC[key],
      now: upValue(key, lv),
      next: lv < max ? upValue(key, lv + 1) : null,
    };
  }

  function upValue(key, lv) {
    if (key === 'pick') return T.pickPower[lv - 1];
    if (key === 'bag') return T.bagSlots[lv - 1];
    if (key === 'tank') return maxOx(lv);
    if (key === 'dyn') return T.dynCharges[lv];
    return 0;
  }

  function buy(g, key) {
    if (!UP_MAX[key]) return { ok: false, reason: 'key' };
    const lv = g.up[key];
    if (lv >= UP_MAX[key]) return { ok: false, reason: 'max' };
    const cost = costAt(key, lv);
    if (g.coins < cost) return { ok: false, reason: 'coin', cost: cost, coins: g.coins };
    g.coins -= cost;
    g.up[key] = lv + 1;
    return { ok: true, cost: cost, level: g.up[key], coins: g.coins };
  }

  /* ------------------------------------------------------------- 저장/불러오기 */
  function serialize(g) {
    const dug = [];
    let last = -1;
    for (let r = 0; r < g.dug.length; r++) if (g.dug[r]) last = r;
    for (let r = 1; r <= last; r++) {
      const row = g.dug[r];
      dug.push(row ? row.join('') : '00000000');
    }
    return {
      v: T.version,
      seed: g.seed >>> 0,
      coins: g.coins,
      up: { pick: g.up.pick, bag: g.up.bag, tank: g.up.tank, dyn: g.up.dyn },
      codex: g.codex,
      codexDone: !!g.codexDone,
      depthBest: g.depthBest,
      runs: g.runs,
      earned: g.earned,
      sound: !!g.sound,
      dug: dug,
    };
  }

  function hydrate(o) {
    if (!o || typeof o !== 'object') return null;
    const g = newGame(o.seed || 1);
    g.coins = Number(o.coins) || 0;
    const up = o.up || {};
    g.up.pick = clampInt(up.pick, 0, T.pickPower.length, 1);
    g.up.bag = clampInt(up.bag, 0, T.bagSlots.length, 1);
    g.up.tank = clampInt(up.tank, 0, T.tankBonus.length - 1, 1);
    g.up.dyn = clampInt(up.dyn, 0, T.dynCharges.length - 1, 0);
    g.codex = {};
    if (o.codex && typeof o.codex === 'object') {
      for (let i = 0; i < CODEX_KEYS.length; i++) {
        const k = CODEX_KEYS[i];
        if (o.codex[k]) g.codex[k] = Number(o.codex[k]) || 1;
      }
    }
    g.codexDone = !!o.codexDone;
    g.depthBest = Number(o.depthBest) || 0;
    g.runs = Number(o.runs) || 0;
    g.earned = Number(o.earned) || 0;
    g.sound = o.sound === undefined ? true : !!o.sound;
    g.dug = [];
    if (Array.isArray(o.dug)) {
      for (let r = 0; r < o.dug.length; r++) {
        const row = String(o.dug[r] || '');
        const arr = new Array(T.cols).fill(0);
        for (let c = 0; c < T.cols && c < row.length; c++) arr[c] = row[c] === '1' ? 1 : 0;
        g.dug[r + 1] = arr;
      }
    }
    return g;
  }

  function clampInt(v, lo, hi, def) {
    const n = Math.floor(Number(v));
    if (!isFinite(n)) return def;
    if (n < lo) return lo;
    if (n > hi) return hi;
    return n;
  }

  function save(g, store) {
    try {
      store.setItem(T.saveKey, JSON.stringify(serialize(g)));
      return true;
    } catch (e) { return false; }
  }
  function load(store) {
    try {
      const raw = store.getItem(T.saveKey);
      if (!raw) return null;
      return hydrate(JSON.parse(raw));
    } catch (e) { return null; }
  }

  /* ---------------------------------------------------------------- 요약 */
  function summary(g, s) {
    return {
      phase: s.phase,
      ox: s.ox,
      oxMax: s.oxMax,
      cap: s.cap,
      bag: s.bag.length,
      bagValue: s.bag.reduce(function (a, b) { return a + b.v; }, 0),
      mole: { c: s.mole.c, r: s.mole.r },
      depth: s.mole.r,
      maxDepth: s.maxDepth,
      dyn: s.dyn,
      coins: g.coins,
      up: { pick: g.up.pick, bag: g.up.bag, tank: g.up.tank, dyn: g.up.dyn },
      codex: codexCount(g),
      collected: Object.assign({}, s.collected),
    };
  }

  return {
    T: T,
    LAYERS: LAYERS,
    ORES: ORES,
    ORE_KEYS: ORE_KEYS,
    ARTIFACTS: ARTIFACTS,
    ART_KEYS: ART_KEYS,
    CODEX_KEYS: CODEX_KEYS,
    CODEX_ALL_BONUS: CODEX_ALL_BONUS,
    UP_MAX: UP_MAX,
    UP_NAME: UP_NAME,
    UP_DESC: UP_DESC,
    mix32: mix32,
    rand: rand,
    layerIndex: layerIndex,
    layerName: layerName,
    layerId: layerId,
    cellAt: cellAt,
    isDug: isDug,
    setDug: setDug,
    newGame: newGame,
    newRun: newRun,
    step: step,
    tick: tick,
    startAction: startAction,
    digProgress: digProgress,
    useDynamite: useDynamite,
    lift: lift,
    settle: settle,
    buy: buy,
    upgradeInfo: upgradeInfo,
    costAt: costAt,
    upValue: upValue,
    maxOx: maxOx,
    bagCap: bagCap,
    valueOf: valueOf,
    nameOf: nameOf,
    isArtifact: isArtifact,
    codexCount: codexCount,
    serialize: serialize,
    hydrate: hydrate,
    save: save,
    load: load,
    summary: summary,
  };
});
