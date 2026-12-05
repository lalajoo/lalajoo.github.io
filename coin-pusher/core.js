/* ==========================================================================
   🪙 행운의 코인 푸셔 · LUCKY COIN PUSHER — 코어 로직
   캔버스·DOM에 의존하지 않는 순수 시뮬레이션. 자동 검증에서 그대로 호출한다.
   좌표계: 테이블 x ∈ [-1, 1] (가로), z ∈ [0, 1] (뒤→앞). 1 = 앞쪽 낙하선.
   ========================================================================== */
(function (global) {
  'use strict';

  const SAVE_KEY = 'coin_pusher_v1';

  /* ---------------------------------------------------------------- 도감 */
  const RARITY_LABEL = { common: '일반', rare: '희귀', epic: '전설' };
  const RARITY_DUP = { common: 6, rare: 12, epic: 20 };

  const PRIZES = [
    { id: 'cat',     name: '황금 고양이',   rarity: 'epic',   coins: 40 },
    { id: 'crown',   name: '보석 왕관',     rarity: 'epic',   coins: 42 },
    { id: 'diamond', name: '다이아몬드',     rarity: 'epic',   coins: 38 },
    { id: 'trophy',  name: '황금 트로피',   rarity: 'epic',   coins: 44 },
    { id: 'robot',   name: '미니 로봇',     rarity: 'rare',   coins: 24 },
    { id: 'heart',   name: '루비 하트',     rarity: 'rare',   coins: 26 },
    { id: 'key',     name: '금빛 열쇠',     rarity: 'rare',   coins: 22 },
    { id: 'marble',  name: '무지개 구슬',   rarity: 'rare',   coins: 25 },
    { id: 'rabbit',  name: '은빛 토끼',     rarity: 'common', coins: 14 },
    { id: 'clover',  name: '행운의 클로버', rarity: 'common', coins: 12 },
    { id: 'candy',   name: '별사탕',        rarity: 'common', coins: 10 },
    { id: 'fish',    name: '황금 물고기',   rarity: 'common', coins: 16 },
    { id: 'bottle',  name: '사탕 병',       rarity: 'common', coins: 11 },
    { id: 'helmet',  name: '우주 헬멧',     rarity: 'common', coins: 15 }
  ];
  const PRIZE_MAP = {};
  PRIZES.forEach(function (p) { PRIZE_MAP[p.id] = p; });

  /* ---------------------------------------------------------------- 슬롯 */
  /* 7개 심볼 중 앞 5개가 당첨 심볼. 나머지 2개는 회전 중 장식용. */
  const SYMBOLS = [
    { key: 'shower', icon: '🌧', label: '코인 샤워' },
    { key: 'giant',  icon: '🪙', label: '거대 골드 코인' },
    { key: 'wall',   icon: '🛡', label: '벽 가드 15초' },
    { key: 'prize',  icon: '🎁', label: '희귀 경품' },
    { key: 'coins',  icon: '💰', label: '보너스 코인' },
    { key: 'star',   icon: '⭐', label: '별' },
    { key: 'clover', icon: '🍀', label: '클로버' }
  ];
  const SYMBOL_MAP = {};
  SYMBOLS.forEach(function (s) { SYMBOL_MAP[s.key] = s; });

  const SLOT_TABLE = [
    { key: 'coins',  w: 28 },
    { key: 'shower', w: 30 },
    { key: 'wall',   w: 16 },
    { key: 'giant',  w: 14 },
    { key: 'prize',  w: 12 }
  ];

  /* ---------------------------------------------------------------- 업그레이드 */
  const UPGRADES = {
    speed:  { name: '푸셔 속도', icon: '⚙️', max: 5, costs: [120, 200, 320, 480, 700],
              desc: '선반이 더 빠르게 왕복해요', unit: '단계' },
    size:   { name: '동전 크기', icon: '🪙', max: 4, costs: [150, 280, 460, 720],
              desc: '동전이 커져 잘 밀려요', unit: '단계' },
    cap:    { name: '최대 보유', icon: '💰', max: 4, costs: [100, 180, 300, 460],
              desc: '코인을 더 많이 들고 다녀요', unit: '단계' },
    refill: { name: '자동 충전', icon: '⏱', max: 4, costs: [110, 190, 320, 520],
              desc: '5초마다 무료 코인이 늘어요', unit: '단계' }
  };

  const BASE = {
    coinR: 0.052,
    bigR: 0.132,
    prizeR: 0.112,
    pushMin: 0.085,
    pushTravel: 0.255,
    pusherSpeed: 1.35,
    friction: 9.5,
    slope: 0.10,
    catchHalf: 0.062,
    basketRange: 0.30,
    basketSpeed: 0.46,
    tableCap: 190,
    hardCap: 235,
    refillEvery: 5,
    prizeEvery: 11,
    frontChute: 0.88,
    wallGuardTime: 15,
    slotCooldown: 10,
    giantValue: 25,
    startCoins: 80
  };

  /* ---------------------------------------------------------------- 유틸 */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  function int(v, d) { const n = Math.round(num(v, d)); return isFinite(n) ? n : d; }

  function mulberry32(a) {
    let t = a >>> 0;
    return function () {
      t = (t + 0x6D2B79F5) >>> 0;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------------------------------------------------------------- 저장 */
  function defaultSave() {
    return {
      v: 1,
      coins: BASE.startCoins,
      dex: {},
      up: { speed: 0, size: 0, cap: 0, refill: 0 },
      stats: { dropped: 0, collected: 0, gutter: 0, prizes: 0, slots: 0, shower: 0, giant: 0 },
      sound: true,
      seen: false,
      plays: 0
    };
  }

  function sanitize(raw) {
    const out = defaultSave();
    if (!raw || typeof raw !== 'object') return out;
    out.coins = clamp(int(raw.coins, BASE.startCoins), 0, 999999);
    out.sound = raw.sound === false ? false : true;
    out.seen = raw.seen === true;
    out.plays = clamp(int(raw.plays, 0), 0, 999999);
    out.dex = {};
    if (raw.dex && typeof raw.dex === 'object') {
      Object.keys(raw.dex).forEach(function (id) {
        if (!PRIZE_MAP[id]) return;
        const n = clamp(int(raw.dex[id], 0), 1, 999);
        out.dex[id] = n;
      });
    }
    out.up = { speed: 0, size: 0, cap: 0, refill: 0 };
    if (raw.up && typeof raw.up === 'object') {
      Object.keys(UPGRADES).forEach(function (k) {
        out.up[k] = clamp(int(raw.up[k], 0), 0, UPGRADES[k].max);
      });
    }
    const st = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
    Object.keys(out.stats).forEach(function (k) {
      out.stats[k] = clamp(int(st[k], 0), 0, 99999999);
    });
    return out;
  }

  function loadSave() {
    let raw = null;
    try { raw = JSON.parse(global.localStorage.getItem(SAVE_KEY) || 'null'); }
    catch (e) { raw = null; }
    return sanitize(raw);
  }

  function writeSave(save) {
    try { global.localStorage.setItem(SAVE_KEY, JSON.stringify(save)); return true; }
    catch (e) { return false; }
  }

  /* ---------------------------------------------------------------- 설정·파생 */
  function cfgFor(save) {
    const u = save.up;
    return {
      coinR: BASE.coinR + u.size * 0.0055,
      bigR: BASE.bigR,
      prizeR: BASE.prizeR,
      pushMin: BASE.pushMin,
      pushTravel: BASE.pushTravel,
      pusherSpeed: BASE.pusherSpeed + u.speed * 0.24,
      friction: BASE.friction,
      slope: BASE.slope,
      catchHalf: BASE.catchHalf,
      basketRange: BASE.basketRange,
      basketSpeed: BASE.basketSpeed,
      tableCap: BASE.tableCap,
      hardCap: BASE.hardCap,
      refillEvery: BASE.refillEvery,
      refillAmt: 5 + u.refill * 2,
      walletMax: 120 + u.cap * 40,
      frontChute: BASE.frontChute
    };
  }

  function dexCount(save) { return Object.keys(save.dex).length; }
  function dexTotal() { return PRIZES.length; }
  function levelFor(save) {
    return clamp(1 + Math.floor(save.stats.collected / 60), 1, 30);
  }
  function upgradeCost(key, lv) {
    const u = UPGRADES[key];
    if (!u || lv >= u.max) return null;
    return u.costs[lv];
  }
  function buyUpgrade(save, key) {
    const u = UPGRADES[key];
    if (!u) return { ok: false, reason: 'unknown' };
    const lv = save.up[key];
    if (lv >= u.max) return { ok: false, reason: 'max' };
    const cost = u.costs[lv];
    if (save.coins < cost) return { ok: false, reason: 'coins', cost: cost };
    save.coins -= cost;
    save.up[key] = lv + 1;
    return { ok: true, cost: cost, level: lv + 1 };
  }

  /* ---------------------------------------------------------------- 심 생성 */
  function createSim(save, opts) {
    opts = opts || {};
    const rnd = opts.seed != null ? mulberry32(opts.seed) : Math.random;
    const cfg = cfgFor(save);
    const sim = {
      t: 0,
      cfg: cfg,
      coins: [],
      pusherPhase: Math.PI,          // 뒤에서 시작
      pusherFront: cfg.pushMin,
      pusherVel: 0,
      basketX: 0,
      basketDir: 1,
      wallGuardUntil: -1,
      slotReadyAt: 2.5,
      refillTimer: BASE.refillEvery,
      prizeTimer: 6,
      streak: 0,
      bestStreak: 0,
      rnd: rnd,
      seeded: opts.seed != null,
      evSeq: 0
    };
    sim.pusherFront = pusherFrontAt(sim, sim.pusherPhase);
    seedTable(sim, save, opts);
    return sim;
  }

  function pusherFrontAt(sim, phase) {
    const c = sim.cfg;
    return c.pushMin + c.pushTravel * (0.5 - 0.5 * Math.cos(phase));
  }

  function addCoin(sim, x, z, opts) {
    opts = opts || {};
    const c = sim.cfg;
    const r = opts.r != null ? opts.r : c.coinR;
    const coin = {
      x: clamp(x, -0.98, 0.98),
      z: z,
      vx: num(opts.vx, 0),
      vz: num(opts.vz, 0),
      r: r,
      air: num(opts.air, 0),
      vair: num(opts.vair, 0),
      mass: opts.mass != null ? opts.mass : 1,
      kind: opts.kind || 'gold',
      value: opts.value != null ? opts.value : 1,
      prize: opts.prize || null,
      spin: num(opts.spin, 0),
      born: sim.t
    };
    sim.coins.push(coin);
    return coin;
  }

  function seedTable(sim, save, opts) {
    const rnd = sim.rnd;
    const c = sim.cfg;
    const n = opts && opts.seedCoins != null ? opts.seedCoins : 104;
    // 앞쪽에 동전 더미를 미리 깔아 둔다 — 시작하자마자 밀려 떨어지는 맛
    for (let i = 0; i < n; i++) {
      const band = rnd();
      const z = 0.40 + Math.pow(band, 0.66) * 0.545;
      const spread = 0.94 - Math.max(0, z - 0.40) * 0.16;
      const x = (rnd() * 2 - 1) * spread;
      addCoin(sim, x, clamp(z, 0.40, 0.945), {
        r: c.coinR * (0.92 + rnd() * 0.16),
        kind: rnd() < 0.14 ? 'silver' : 'gold',
        value: 1,
        spin: rnd() * 6.283
      });
    }
    // 경품 3개
    const start = opts && opts.seedPrizes != null ? opts.seedPrizes : 3;
    for (let i = 0; i < start; i++) {
      const id = PRIZES[Math.floor(rnd() * PRIZES.length)].id;
      spawnPrize(sim, id, (rnd() * 2 - 1) * 0.66, 0.52 + i * 0.13, 0);
    }
    // 겹침 정리
    for (let k = 0; k < 6; k++) separate(sim);
    // 시작 직후 우르르 쏟아지지 않도록 앞쪽 끝을 안쪽으로 정리
    for (let i = 0; i < sim.coins.length; i++) {
      const o = sim.coins[i];
      if (o.z > 0.965) o.z = 0.965 - rnd() * 0.03;
      if (o.x > 0.95) o.x = 0.95;
      if (o.x < -0.95) o.x = -0.95;
    }
  }

  function spawnPrize(sim, id, x, z, air) {
    if (sim.coins.length >= sim.cfg.hardCap) return null;
    const p = PRIZE_MAP[id] || PRIZES[0];
    return addCoin(sim, x, z, {
      r: sim.cfg.prizeR, mass: 2.6, kind: 'prize', prize: p.id,
      value: 0, air: air || 0, vair: -0.2, spin: (Math.random() - 0.5) * 0.3
    });
  }

  /* ---------------------------------------------------------------- 충돌 */
  function separate(sim) {
    const cs = sim.coins;
    const n = cs.length;
    for (let i = 0; i < n; i++) {
      const a = cs[i];
      for (let j = i + 1; j < n; j++) {
        const b = cs[j];
        const minD = a.r + b.r;
        let dx = b.x - a.x;
        if (dx > minD || dx < -minD) continue;
        let dz = b.z - a.z;
        if (dz > minD || dz < -minD) continue;
        let d2 = dx * dx + dz * dz;
        if (d2 >= minD * minD) continue;
        let d = Math.sqrt(d2);
        if (d < 1e-6) { d = 1e-6; dx = 1e-6; dz = 0; }
        const nx = dx / d, nz = dz / d;
        const overlap = (minD - d);
        const tot = a.mass + b.mass;
        const wa = b.mass / tot, wb = a.mass / tot;
        a.x -= nx * overlap * wa * 0.62;
        a.z -= nz * overlap * wa * 0.62;
        b.x += nx * overlap * wb * 0.62;
        b.z += nz * overlap * wb * 0.62;
        // 상대 속도 (법선 방향)
        const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (rv < 0) {
          const jimp = -(1 + 0.16) * rv / (1 / a.mass + 1 / b.mass);
          a.vx -= jimp * nx / a.mass;
          a.vz -= jimp * nz / a.mass;
          b.vx += jimp * nx / b.mass;
          b.vz += jimp * nz / b.mass;
        }
      }
    }
  }

  /* ---------------------------------------------------------------- 한 스텝 */
  function step(sim, dt, save) {
    const ev = [];
    const c = sim.cfg;
    if (!(dt > 0)) return ev;
    if (dt > 0.05) dt = 0.05;
    sim.t += dt;

    /* 푸셔 */
    sim.pusherPhase += dt * c.pusherSpeed;
    const front = pusherFrontAt(sim, sim.pusherPhase);
    sim.pusherVel = c.pushTravel * 0.5 * Math.sin(sim.pusherPhase) * c.pusherSpeed;
    sim.pusherFront = front;

    /* 보너스 바스켓 */
    sim.basketX += sim.basketDir * c.basketSpeed * dt;
    if (sim.basketX > c.basketRange) { sim.basketX = c.basketRange; sim.basketDir = -1; }
    if (sim.basketX < -c.basketRange) { sim.basketX = -c.basketRange; sim.basketDir = 1; }

    /* 적분 */
    const cs = sim.coins;
    for (let i = 0; i < cs.length; i++) {
      const o = cs[i];
      if (o.air > 0) {
        o.vair -= 3.6 * dt;
        o.air += o.vair * dt;
        if (o.air <= 0) {
          o.air = 0;
          if (Math.abs(o.vair) > 1.0) {
            o.vair = -o.vair * 0.26;
            o.air = 0.0002;
            ev.push({ t: 'land', x: o.x, z: o.z, kind: o.kind });
          } else {
            o.vair = 0;
            ev.push({ t: 'land', x: o.x, z: o.z, kind: o.kind });
          }
        }
      }
      o.x += o.vx * dt;
      o.z += o.vz * dt;
      if (o.air <= 0) {
        o.vz += c.slope * dt;
        const damp = Math.exp(-c.friction * dt);
        o.vx *= damp;
        o.vz *= damp;
        if (Math.abs(o.vx) < 0.004) o.vx = 0;
        if (Math.abs(o.vz) < 0.006) o.vz = 0;
      }
    }

    /* 푸셔 벽 — 뒤로는 절대 통과 불가, 앞으로만 밀림 */
    for (let i = 0; i < cs.length; i++) {
      const o = cs[i];
      const wall = front + o.r * 0.96;
      if (o.z < wall) {
        const before = o.z;
        o.z = wall;
        if (sim.pusherVel > 0) o.vz = Math.max(o.vz, sim.pusherVel * 0.9);
        if (before < wall - 0.001 && sim.pusherVel > 0.02) {
          // 밀림 이벤트는 과도하게 쏟아지지 않도록 아주 가끔만
        }
      }
    }

    /* 동전끼리 */
    separate(sim);

    /* 옆 벽 / 거터 */
    const guard = sim.t < sim.wallGuardUntil;
    const KEEP = [];
    for (let i = 0; i < cs.length; i++) {
      const o = cs[i];
      const wallZ = front + o.r * 0.96;
      if (o.z < wallZ) {
        o.z = wallZ;
        if (sim.pusherVel > 0) o.vz = Math.max(o.vz, sim.pusherVel * 0.5);
      }
      const openSide = !guard && o.z > 0.94;
      if (!openSide) {
        const lim = 1 - o.r;
        if (o.x > lim) { o.x = lim; o.vx = -Math.abs(o.vx) * 0.28; }
        else if (o.x < -lim) { o.x = -lim; o.vx = Math.abs(o.vx) * 0.28; }
      } else if (Math.abs(o.x) > 1 + o.r * 0.25) {
        // 옆 거터로 소멸
        ev.push({ t: 'gutter', x: o.x, z: o.z, kind: o.kind, side: o.x > 0 ? 'right' : 'left' });
        if (save) { save.stats.gutter++; sim.streak = 0; }
        continue;
      }
      o.z = Math.min(o.z, 1.06);
      KEEP.push(o);
    }
    if (KEEP.length !== cs.length) sim.coins = KEEP;

    /* 앞쪽 낙하 판정 */
    const list = sim.coins;
    const stay = [];
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o.z > 1) {
        resolveFall(sim, save, o, ev);
      } else {
        stay.push(o);
      }
    }
    if (stay.length !== list.length) sim.coins = stay;

    /* 자동 충전 */
    if (save) {
      if (save.coins >= c.walletMax) {
        sim.refillTimer = c.refillEvery;
      } else {
        sim.refillTimer -= dt;
        if (sim.refillTimer <= 0) {
          const add = Math.min(c.refillAmt, c.walletMax - save.coins);
          if (add > 0) {
            save.coins += add;
            ev.push({ t: 'refill', value: add });
          }
          sim.refillTimer = c.refillEvery;
        }
      }
    }

    /* 경품 자동 등장 */
    sim.prizeTimer -= dt;
    if (sim.prizeTimer <= 0) {
      sim.prizeTimer = BASE.prizeEvery + sim.rnd() * 7;
      let prizes = 0;
      for (let i = 0; i < sim.coins.length; i++) if (sim.coins[i].kind === 'prize') prizes++;
      if (prizes < 4) {
        const id = PRIZES[Math.floor(sim.rnd() * PRIZES.length)].id;
        const x = (sim.rnd() * 2 - 1) * 0.72;
        const z = front + sim.cfg.prizeR + 0.04 + sim.rnd() * 0.08;
        spawnPrize(sim, id, x, z, 0.75);
        ev.push({ t: 'spawnPrize', id: id, x: x });
      }
    }
    return ev;
  }

  function resolveFall(sim, save, o, ev) {
    const c = sim.cfg;
    // 앞 모서리 거터
    if (Math.abs(o.x) > c.frontChute && o.kind !== 'prize') {
      if (save) { save.stats.gutter++; sim.streak = 0; }
      ev.push({ t: 'gutter', x: o.x, z: 1, kind: o.kind, side: o.x > 0 ? 'right' : 'left' });
      return;
    }
    if (o.kind === 'prize') {
      const p = PRIZE_MAP[o.prize] || PRIZES[0];
      let isNew = false, gain = p.coins;
      if (save) {
        if (!save.dex[p.id]) { save.dex[p.id] = 1; isNew = true; }
        else { save.dex[p.id] = Math.min(999, save.dex[p.id] + 1); gain = RARITY_DUP[p.rarity]; }
        save.coins += gain;
        save.stats.prizes++;
        save.stats.collected += gain;
        sim.streak++;
      }
      ev.push({ t: 'prize', id: p.id, name: p.name, rarity: p.rarity, value: gain, isNew: isNew, x: o.x });
      return;
    }
    if (o.kind === 'big') {
      const gain = BASE.giantValue;
      if (save) { save.coins += gain; save.stats.collected += gain; sim.streak++; }
      ev.push({ t: 'collect', x: o.x, z: 1, value: gain, kind: 'big' });
      return;
    }
    // 보너스 바스켓 (충전 완료 상태일 때만 슬롯 회전)
    if (Math.abs(o.x - sim.basketX) <= c.catchHalf + o.r * 0.4 && sim.t >= sim.slotReadyAt) {
      sim.slotReadyAt = sim.t + BASE.slotCooldown;
      if (save) save.stats.slots++;
      ev.push({ t: 'slot', x: o.x });
      return;
    }
    const gain = o.value || 1;
    if (save) {
      save.coins += gain;
      save.stats.collected += gain;
      sim.streak++;
      if (sim.streak > sim.bestStreak) sim.bestStreak = sim.streak;
      ev.push({ t: 'collect', x: o.x, z: 1, value: gain, kind: o.kind, streak: sim.streak });
      if (sim.streak > 0 && sim.streak % 10 === 0) {
        const bonus = 3 + Math.floor(sim.streak / 10) * 2;
        save.coins += bonus;
        save.stats.collected += bonus;
        ev.push({ t: 'combo', streak: sim.streak, value: bonus });
      }
    } else {
      ev.push({ t: 'collect', x: o.x, z: 1, value: gain, kind: o.kind });
    }
  }

  /* ---------------------------------------------------------------- 투입 */
  function drop(sim, save, x) {
    const c = sim.cfg;
    if (save && save.coins <= 0) return { ok: false, reason: 'empty' };
    if (sim.coins.length >= c.tableCap) return { ok: false, reason: 'full' };
    if (save) { save.coins -= 1; save.stats.dropped++; }
    const silver = sim.rnd() < 0.16;
    const coin = addCoin(sim, clamp(x, -0.96, 0.96), sim.pusherFront + c.coinR + 0.014, {
      r: c.coinR * (0.97 + sim.rnd() * 0.06),
      kind: silver ? 'silver' : 'gold',
      value: silver ? 2 : 1,
      air: 0.66,
      vair: -0.05,
      vz: 0.03,
      spin: sim.rnd() * 6.283
    });
    return { ok: true, coin: coin, kind: coin.kind };
  }

  /* ---------------------------------------------------------------- 슬롯 */
  function pickSlot(rnd) {
    const total = SLOT_TABLE.reduce(function (s, o) { return s + o.w; }, 0);
    let r = rnd() * total;
    for (let i = 0; i < SLOT_TABLE.length; i++) {
      r -= SLOT_TABLE[i].w;
      if (r <= 0) return SLOT_TABLE[i].key;
    }
    return SLOT_TABLE[0].key;
  }

  function spinSlot(sim) {
    const key = pickSlot(sim.rnd);
    return {
      key: key,
      symbol: SYMBOL_MAP[key],
      reels: [key, key, key],
      label: SYMBOL_MAP[key].label
    };
  }

  function applyOutcome(sim, save, out) {
    const c = sim.cfg;
    const res = { key: out.key, spawned: 0, coins: 0, wall: 0, prize: null };
    if (out.key === 'coins') {
      const n = 10 + Math.floor(sim.rnd() * 11); // 10~20
      if (save) { save.coins += n; save.stats.collected += n; }
      res.coins = n;
    } else if (out.key === 'shower') {
      const n = 10 + Math.floor(sim.rnd() * 21); // 10~30
      for (let i = 0; i < n; i++) {
        if (sim.coins.length >= c.hardCap) break;
        addCoin(sim, (sim.rnd() * 2 - 1) * 0.88, 0.10 + sim.rnd() * 0.42, {
          r: c.coinR * (0.94 + sim.rnd() * 0.14),
          kind: sim.rnd() < 0.2 ? 'silver' : 'gold',
          value: 1,
          air: 1.1 + sim.rnd() * 0.7,
          vair: -0.4,
          vx: (sim.rnd() - 0.5) * 0.16,
          vz: 0.05,
          spin: sim.rnd() * 6.283
        });
        res.spawned++;
      }
      if (save) save.stats.shower++;
    } else if (out.key === 'giant') {
      addCoin(sim, (sim.rnd() * 2 - 1) * 0.34, 0.12, {
        r: c.bigR, mass: 7, kind: 'big', value: BASE.giantValue,
        air: 1.35, vair: -0.3, vz: 0.06, spin: sim.rnd() * 6.283
      });
      res.spawned = 1;
      if (save) save.stats.giant++;
    } else if (out.key === 'wall') {
      sim.wallGuardUntil = sim.t + BASE.wallGuardTime;
      res.wall = BASE.wallGuardTime;
    } else if (out.key === 'prize') {
      const epics = PRIZES.filter(function (p) { return p.rarity === 'epic'; });
      const p = epics[Math.floor(sim.rnd() * epics.length)];
      spawnPrize(sim, p.id, (sim.rnd() * 2 - 1) * 0.3, 0.13, 1.0);
      res.prize = p.id;
      res.spawned = 1;
    }
    return res;
  }

  /* ---------------------------------------------------------------- 요약 */
  function tableStats(sim) {
    let coins = 0, prizes = 0, big = 0;
    for (let i = 0; i < sim.coins.length; i++) {
      const o = sim.coins[i];
      if (o.kind === 'prize') prizes++;
      else if (o.kind === 'big') big++;
      else coins++;
    }
    return { total: sim.coins.length, coins: coins, prizes: prizes, big: big };
  }

  global.CP = {
    SAVE_KEY: SAVE_KEY,
    BASE: BASE,
    PRIZES: PRIZES,
    PRIZE_MAP: PRIZE_MAP,
    RARITY_LABEL: RARITY_LABEL,
    RARITY_DUP: RARITY_DUP,
    SYMBOLS: SYMBOLS,
    SYMBOL_MAP: SYMBOL_MAP,
    SLOT_TABLE: SLOT_TABLE,
    UPGRADES: UPGRADES,
    clamp: clamp,
    mulberry32: mulberry32,
    defaultSave: defaultSave,
    sanitize: sanitize,
    loadSave: loadSave,
    writeSave: writeSave,
    cfgFor: cfgFor,
    dexCount: dexCount,
    dexTotal: dexTotal,
    levelFor: levelFor,
    upgradeCost: upgradeCost,
    buyUpgrade: buyUpgrade,
    createSim: createSim,
    step: step,
    drop: drop,
    spinSlot: spinSlot,
    applyOutcome: applyOutcome,
    tableStats: tableStats,
    spawnPrize: spawnPrize,
    pusherFrontAt: pusherFrontAt
  };
})(typeof window !== 'undefined' ? window : globalThis);
