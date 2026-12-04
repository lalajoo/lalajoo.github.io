/* ==========================================================================
   🧊 슬라임 팩토리 · SLIME FACTORY — core.js
   게임 규칙 · 경제 · 저장. DOM 을 모르는 순수 로직 (검증 스크립트가 직접 호출)
   ========================================================================== */
(function (global) {
  'use strict';

  var SAVE_KEY = 'slime.factory.v1';

  /* 12단계 슬라임 도감 -------------------------------------------------- */
  var LEVELS = [
    { lv: 1,  name: '콩젤리',   en: 'BEAN',      c1: '#a6f0d2', c2: '#46c59c', shape: 'round',  eyes: 'dot',     mouth: 'smile', deco: '' },
    { lv: 2,  name: '방울이',   en: 'DROP',      c1: '#b9e6ff', c2: '#4fa9e8', shape: 'drop',   eyes: 'dot',     mouth: 'open',  deco: '' },
    { lv: 3,  name: '솜사탕',   en: 'FLUFF',     c1: '#e2d2ff', c2: '#a688ee', shape: 'blob',   eyes: 'sleepy',  mouth: 'smile', deco: '' },
    { lv: 4,  name: '반짝이',   en: 'SPARK',     c1: '#ffd1e4', c2: '#f47ba4', shape: 'round',  eyes: 'sparkle', mouth: 'open',  deco: 'sparkle' },
    { lv: 5,  name: '뿌잉이',   en: 'PUFF',      c1: '#fff0b0', c2: '#efc23f', shape: 'tall',   eyes: 'happy',   mouth: 'cat',   deco: '' },
    { lv: 6,  name: '몽글이',   en: 'MONG',      c1: '#ffd7b8', c2: '#f0945c', shape: 'blob',   eyes: 'dot',     mouth: 'small', deco: '' },
    { lv: 7,  name: '별빛이',   en: 'STAR',      c1: '#c3cdff', c2: '#6d80e4', shape: 'star',   eyes: 'sparkle', mouth: 'smile', deco: 'star' },
    { lv: 8,  name: '무지개',   en: 'RAINBOW',   c1: '#b6f7ec', c2: '#32c4ae', shape: 'round',  eyes: 'happy',   mouth: 'grin',  deco: 'rainbow' },
    { lv: 9,  name: '왕관이',   en: 'CROWN',     c1: '#fff2c0', c2: '#e2b23a', shape: 'tall',   eyes: 'sparkle', mouth: 'grin',  deco: 'crown' },
    { lv: 10, name: '크리스탈', en: 'CRYSTAL',   c1: '#d6f5ff', c2: '#54c3ea', shape: 'crystal', eyes: 'dot',    mouth: 'small', deco: 'glint' },
    { lv: 11, name: '코스믹',   en: 'COSMIC',    c1: '#dcc6ff', c2: '#8a55dc', shape: 'drop',   eyes: 'sparkle', mouth: 'open',  deco: 'ring' },
    { lv: 12, name: '전설',     en: 'LEGEND',    c1: '#ffe0f5', c2: '#ff7fd4', shape: 'star',   eyes: 'happy',   mouth: 'grin',  deco: 'halo' }
  ];

  var TUNING = {
    cols: 3,
    rows: 4,
    baseProd: 1.6,          // Lv.1 1마리 초당 코인
    mergeBonus: 0.10,       // prod(lv) = base * 2^(lv-1) * (1 + 0.10*(lv-1))
    spawnCd: 3.0,           // 무료 소환 쿨타임(초)
    cdFactor: 0.9,          // 쿨타임 강화 1레벨당 -10%
    cdMin: 0.8,
    instantBase: 25,        // 코인 소환 = instantBase * 2^(시작레벨-1)
    instantGrowth: 2,
    feverMax: 100,
    feverMul: 3,
    feverBase: 8,
    feverPerLv: 3,
    tapFever: 6,
    mergeFever: 20,
    coinFever: 4,
    tapBoost: 2,            // 슬라임 탭 = 생산량 ×2 즉시
    dropGap: 0.7,           // 코인 방울 배출 간격
    offlineRate: 0.5,       // 방치 보상 = 초당 생산의 50%
    offlineCap: 8 * 3600,
    offlineMin: 60,
    startMax: 6,
    prodPerLv: 0.25,        // 생산량 강화 +25%
    autoStep: 0.15
  };

  var UPG = {
    prod:  { key: 'prod',  name: '생산량 강화', desc: '모든 슬라임 코인 +25%',   icon: '⚙️', max: 20, cost: 60,   growth: 2.1 },
    cd:    { key: 'cd',    name: '빠른 소환',   desc: '무료 소환 쿨타임 -10%',   icon: '⏱️', max: 12, cost: 90,   growth: 1.9 },
    start: { key: 'start', name: '시작 레벨',   desc: '소환되는 슬라임 +1레벨', icon: '🌟', max: 5,  cost: 500,  growth: 5.0 },
    fever: { key: 'fever', name: '피버 지속',   desc: '피버 지속시간 +3초',      icon: '🔥', max: 6,  cost: 300,  growth: 2.4 },
    auto:  { key: 'auto',  name: '자동 소환',   desc: '손 대지 않아도 알아서 소환', icon: '🤖', max: 5, cost: 1200, growth: 2.2 }
  };

  var UPG_ORDER = ['prod', 'cd', 'start', 'fever', 'auto'];

  /* ------------------------------------------------------------------ */
  var _id = 1;
  function nextId() { return _id++; }

  function newState(now) {
    return {
      v: 1,
      coins: 0,
      totalCoins: 0,
      grid: new Array(TUNING.cols * TUNING.rows).fill(null),
      upg: { prod: 0, cd: 0, start: 0, fever: 0, auto: 0 },
      dexMax: 1,
      merges: 0,
      taps: 0,
      plays: 0,
      muted: false,
      autoSeen: false,
      spill: 0,          // 다음 코인 방울까지 모인 양
      spawnTimer: 0,
      autoTimer: 0,
      fever: 0,
      feverTime: 0,
      lastSeen: now || Date.now()
    };
  }

  /* 수치 ------------------------------------------------------------- */
  function prodOf(lv) {
    if (lv < 1) return 0;
    return TUNING.baseProd * Math.pow(2, lv - 1) * (1 + TUNING.mergeBonus * (lv - 1));
  }
  function prodMult(st) { return 1 + TUNING.prodPerLv * st.upg.prod; }
  function feverOn(st) { return st.feverTime > 0; }
  function feverMul(st) { return feverOn(st) ? TUNING.feverMul : 1; }
  function slimeRate(st, lv) { return prodOf(lv) * prodMult(st) * feverMul(st); }
  function rate(st) {
    var s = 0;
    for (var i = 0; i < st.grid.length; i++) if (st.grid[i]) s += prodOf(st.grid[i].lv);
    return s * prodMult(st) * feverMul(st);
  }
  function spawnLevel(st) { return Math.min(TUNING.startMax, 1 + st.upg.start); }
  function spawnCooldown(st) {
    return Math.max(TUNING.cdMin, TUNING.spawnCd * Math.pow(TUNING.cdFactor, st.upg.cd));
  }
  function instantCost(st) {
    return Math.round(TUNING.instantBase * Math.pow(TUNING.instantGrowth, spawnLevel(st) - 1));
  }
  function feverDuration(st) { return TUNING.feverBase + TUNING.feverPerLv * st.upg.fever; }
  function autoInterval(st) {
    if (st.upg.auto <= 0) return 0;
    return Math.max(0.4, spawnCooldown(st) * (1 - TUNING.autoStep * (st.upg.auto - 1)));
  }
  function upgCost(key, lv) {
    var u = UPG[key];
    return Math.round(u.cost * Math.pow(u.growth, lv));
  }
  function maxed(st, key) { return st.upg[key] >= UPG[key].max; }
  function emptyCount(st) {
    var n = 0;
    for (var i = 0; i < st.grid.length; i++) if (!st.grid[i]) n++;
    return n;
  }
  function firstEmpty(st) {
    for (var i = 0; i < st.grid.length; i++) if (!st.grid[i]) return i;
    return -1;
  }
  function bestLevel(st) {
    var b = 0;
    for (var i = 0; i < st.grid.length; i++) if (st.grid[i] && st.grid[i].lv > b) b = st.grid[i].lv;
    return b;
  }
  function dexCount(st) { return Math.max(1, Math.min(LEVELS.length, st.dexMax)); }

  /* 피버 ------------------------------------------------------------- */
  function addFever(st, amount) {
    if (st.feverTime > 0) return false;
    st.fever = Math.min(TUNING.feverMax, st.fever + amount);
    if (st.fever >= TUNING.feverMax) {
      st.fever = TUNING.feverMax;
      st.feverTime = feverDuration(st);
      return true;
    }
    return false;
  }

  /* 소환 ------------------------------------------------------------- */
  function spawn(st, paid) {
    var idx = firstEmpty(st);
    if (idx < 0) return { ok: false, reason: 'full' };
    if (paid) {
      var c = instantCost(st);
      if (st.coins < c) return { ok: false, reason: 'coins', need: c };
      st.coins -= c;
    } else {
      if (st.spawnTimer > 0) return { ok: false, reason: 'cooldown', wait: st.spawnTimer };
      st.spawnTimer = spawnCooldown(st);
    }
    var lv = spawnLevel(st);
    st.grid[idx] = { lv: lv, id: nextId(), born: 1 };
    if (lv > st.dexMax) st.dexMax = lv;
    return { ok: true, index: idx, level: lv };
  }

  /* 합체 ------------------------------------------------------------- */
  function merge(st, from, to) {
    if (from === to) return { ok: false, reason: 'same' };
    if (from < 0 || to < 0 || from >= st.grid.length || to >= st.grid.length) return { ok: false, reason: 'range' };
    var a = st.grid[from], b = st.grid[to];
    if (!a || !b) return { ok: false, reason: 'empty' };
    if (a.lv !== b.lv) return { ok: false, reason: 'level' };
    if (a.lv >= LEVELS.length) return { ok: false, reason: 'max' };
    var lv = a.lv + 1;
    st.grid[from] = null;
    st.grid[to] = { lv: lv, id: nextId(), born: 1 };
    st.merges++;
    var isNew = false;
    if (lv > st.dexMax) { st.dexMax = lv; isNew = true; }
    var fever = addFever(st, TUNING.mergeFever);
    return { ok: true, level: lv, from: from, to: to, isNew: isNew, fever: fever };
  }

  /* 탭 --------------------------------------------------------------- */
  function tapCell(st, idx) {
    var c = st.grid[idx];
    if (!c) return { ok: false, reason: 'empty' };
    var gain = slimeRate(st, c.lv) * TUNING.tapBoost;
    st.coins += gain;
    st.totalCoins += gain;
    st.taps++;
    var fever = addFever(st, TUNING.tapFever);
    return { ok: true, gain: gain, level: c.lv, fever: fever };
  }

  function tapCoin(st, value) {
    var gain = Math.max(1, value * 0.5);
    st.coins += gain;
    st.totalCoins += gain;
    st.taps++;
    var fever = addFever(st, TUNING.coinFever);
    return { ok: true, gain: gain, fever: fever };
  }

  /* 업그레이드 ------------------------------------------------------- */
  function buy(st, key) {
    if (!UPG[key]) return { ok: false, reason: 'unknown' };
    if (maxed(st, key)) return { ok: false, reason: 'max' };
    var cost = upgCost(key, st.upg[key]);
    if (st.coins < cost) return { ok: false, reason: 'coins', need: cost };
    st.coins -= cost;
    st.upg[key]++;
    return { ok: true, key: key, level: st.upg[key], cost: cost };
  }

  /* 시간 진행 ------------------------------------------------------- */
  function step(st, dt) {
    if (!(dt > 0)) return null;
    if (dt > 1) dt = 1;                     // 탭 복귀 등 큰 프레임 보호
    var ev = { feverStart: false, feverEnd: false, spawn: null, drip: 0 };

    if (st.feverTime > 0) {
      st.feverTime -= dt;
      if (st.feverTime <= 0.000001) {
        st.feverTime = 0;
        st.fever = 0;
        ev.feverEnd = true;
      } else {
        st.fever = TUNING.feverMax * (st.feverTime / feverDuration(st));
      }
    }

    var earn = rate(st) * dt;
    if (earn > 0) {
      st.coins += earn;
      st.totalCoins += earn;
      st.spill += earn;
      if (st.spill >= Math.max(1, rate(st) * TUNING.dropGap)) {
        ev.drip = st.spill;
        st.spill = 0;
      }
    }

    if (st.spawnTimer > 0) st.spawnTimer = Math.max(0, st.spawnTimer - dt);

    if (st.upg.auto > 0) {
      st.autoTimer -= dt;
      if (st.autoTimer <= 0) {
        st.autoTimer = autoInterval(st);
        if (st.spawnTimer <= 0 && firstEmpty(st) >= 0) {
          var r = spawn(st, false);
          if (r.ok) { ev.spawn = r; }
        }
      }
    } else {
      st.autoTimer = 0;
    }
    return ev;
  }

  /* 방치 보상 ------------------------------------------------------- */
  function offline(st, now) {
    var t = now || Date.now();
    var sec = Math.max(0, (t - (st.lastSeen || t)) / 1000);
    if (sec < TUNING.offlineMin) return null;
    var capped = Math.min(sec, TUNING.offlineCap);
    var gain = rate(st) * capped * TUNING.offlineRate;
    if (gain < 1) return null;
    st.coins += gain;
    st.totalCoins += gain;
    return { seconds: sec, capped: capped, coins: gain };
  }

  /* 저장 ------------------------------------------------------------ */
  function serialize(st) {
    return JSON.stringify({
      v: 1,
      coins: st.coins,
      totalCoins: st.totalCoins,
      grid: st.grid.map(function (c) { return c ? c.lv : 0; }),
      upg: st.upg,
      dexMax: st.dexMax,
      merges: st.merges,
      taps: st.taps,
      plays: st.plays,
      muted: st.muted,
      autoSeen: st.autoSeen,
      lastSeen: Date.now()
    });
  }

  function parse(raw, now) {
    var st = newState(now);
    if (!raw) return st;
    var d;
    try { d = JSON.parse(raw); } catch (e) { return st; }
    if (!d || typeof d !== 'object' || d.v !== 1) return st;
    var num = function (v, fb) { return (typeof v === 'number' && isFinite(v) && v >= 0) ? v : fb; };
    st.coins = num(d.coins, 0);
    st.totalCoins = num(d.totalCoins, st.coins);
    st.dexMax = Math.max(1, Math.min(12, Math.floor(num(d.dexMax, 1))));
    st.merges = Math.floor(num(d.merges, 0));
    st.taps = Math.floor(num(d.taps, 0));
    st.plays = Math.floor(num(d.plays, 0));
    st.muted = !!d.muted;
    st.autoSeen = !!d.autoSeen;
    st.lastSeen = num(d.lastSeen, Date.now());
    if (Array.isArray(d.grid)) {
      for (var i = 0; i < st.grid.length; i++) {
        var lv = Math.floor(num(d.grid[i], 0));
        st.grid[i] = (lv >= 1 && lv <= 12) ? { lv: lv, id: nextId() } : null;
      }
    }
    if (d.upg && typeof d.upg === 'object') {
      for (var k in UPG) {
        var u = Math.floor(num(d.upg[k], 0));
        st.upg[k] = Math.max(0, Math.min(UPG[k].max, u));
      }
    }
    return st;
  }

  /* 표기 ------------------------------------------------------------ */
  function fmt(n) {
    if (!isFinite(n)) return '∞';
    if (n < 0) n = 0;
    if (n < 10000) {
      var f = Math.floor(n);
      return String(f).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }
    if (n < 1e8) return (n / 1e4).toFixed(n < 1e5 ? 1 : 0) + '만';
    if (n < 1e12) return (n / 1e8).toFixed(n < 1e9 ? 2 : 1) + '억';
    return (n / 1e12).toFixed(1) + '조';
  }
  function fmtCoins(n) {
    if (!isFinite(n)) return '∞';
    if (n < 10) return (Math.round(n * 10) / 10).toFixed(1);
    return fmt(n);
  }
  function fmtRate(n) {
    if (n < 10) return n.toFixed(1);
    return fmt(n);
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (h > 0) return h + '시간 ' + m + '분';
    if (m > 0) return m + '분 ' + s + '초';
    return s + '초';
  }

  /* 자체 점검 ------------------------------------------------------- */
  function selfCheck() {
    var out = [];
    var T = function (name, fn) {
      var ok = false, detail = '';
      try { var r = fn(); ok = !!(r === true || (r && r.ok)); detail = (r && r.detail) || ''; }
      catch (e) { ok = false; detail = String(e && e.message || e); }
      out.push({ name: name, ok: ok, detail: detail });
    };
    var fresh = function () { return newState(1700000000000); };

    T('Lv1 생산량 = base', function () {
      return { ok: Math.abs(prodOf(1) - TUNING.baseProd) < 1e-9, detail: prodOf(1).toFixed(3) };
    });
    T('레벨당 생산량 2배 이상', function () {
      var ok = true;
      for (var l = 1; l < 12; l++) if (!(prodOf(l + 1) > prodOf(l) * 1.99)) ok = false;
      return { ok: ok, detail: prodOf(12).toFixed(1) };
    });
    T('합체: 같은 레벨 → +1', function () {
      var st = fresh(); st.grid[0] = { lv: 2, id: 1 }; st.grid[5] = { lv: 2, id: 2 };
      var r = merge(st, 0, 5);
      return { ok: r.ok && r.level === 3 && st.grid[5].lv === 3 && st.grid[0] === null, detail: '→Lv' + r.level };
    });
    T('합체: 다른 레벨 거부', function () {
      var st = fresh(); st.grid[0] = { lv: 1, id: 1 }; st.grid[1] = { lv: 2, id: 2 };
      var r = merge(st, 0, 1); return { ok: !r.ok && r.reason === 'level', detail: r.reason };
    });
    T('합체: 빈 칸 거부', function () {
      var st = fresh(); st.grid[0] = { lv: 1, id: 1 };
      var r = merge(st, 0, 3); return { ok: !r.ok && r.reason === 'empty', detail: r.reason };
    });
    T('합체: 자기 자신 거부', function () {
      var st = fresh(); st.grid[0] = { lv: 1, id: 1 };
      var r = merge(st, 0, 0); return { ok: !r.ok, detail: r.reason };
    });
    T('합체: Lv12 는 더 이상 불가', function () {
      var st = fresh(); st.grid[0] = { lv: 12, id: 1 }; st.grid[1] = { lv: 12, id: 2 };
      var r = merge(st, 0, 1); return { ok: !r.ok && r.reason === 'max', detail: r.reason };
    });
    T('합체 시 빈 칸이 하나 늘어난다', function () {
      var st = fresh(); st.grid[0] = { lv: 1, id: 1 }; st.grid[1] = { lv: 1, id: 2 };
      var before = emptyCount(st); merge(st, 0, 1);
      return { ok: emptyCount(st) === before + 1, detail: before + ' → ' + emptyCount(st) };
    });
    T('무료 소환은 첫 빈 칸에', function () {
      var st = fresh(); st.grid[0] = { lv: 1, id: 1 };
      var r = spawn(st, false);
      return { ok: r.ok && r.index === 1 && r.level === 1, detail: 'idx ' + r.index };
    });
    T('무료 소환 쿨타임 적용', function () {
      var st = fresh(); spawn(st, false);
      var r = spawn(st, false);
      return { ok: !r.ok && r.reason === 'cooldown' && st.spawnTimer > 0, detail: r.reason };
    });
    T('쿨타임은 시간이 지나면 회복', function () {
      var st = fresh(); spawn(st, false);
      step(st, 0.5); var a = st.spawnTimer;
      for (var i = 0; i < 20; i++) step(st, 0.2);
      return { ok: a > 0 && st.spawnTimer === 0, detail: a.toFixed(2) + ' → 0' };
    });
    T('만석이면 소환 불가', function () {
      var st = fresh();
      for (var i = 0; i < st.grid.length; i++) st.grid[i] = { lv: 1, id: i + 1 };
      var r = spawn(st, true); return { ok: !r.ok && r.reason === 'full', detail: r.reason };
    });
    T('코인 소환: 코인 차감', function () {
      var st = fresh(); st.coins = 100;
      var cost = instantCost(st);
      var r = spawn(st, true);
      return { ok: r.ok && Math.abs(st.coins - (100 - cost)) < 1e-9, detail: cost + '코인' };
    });
    T('코인 소환: 잔액 부족 거부', function () {
      var st = fresh(); st.coins = 1;
      var r = spawn(st, true); return { ok: !r.ok && r.reason === 'coins', detail: r.reason };
    });
    T('초당 생산 = 슬라임 합 × 배수', function () {
      var st = fresh(); st.grid[0] = { lv: 1, id: 1 }; st.grid[1] = { lv: 2, id: 2 };
      var want = (prodOf(1) + prodOf(2)) * prodMult(st);
      return { ok: Math.abs(rate(st) - want) < 1e-9, detail: rate(st).toFixed(2) };
    });
    T('생산량 강화가 배수에 반영', function () {
      var st = fresh(); st.grid[0] = { lv: 1, id: 1 };
      var a = rate(st); st.upg.prod = 4; var b = rate(st);
      return { ok: Math.abs(b - a * 2) < 1e-9, detail: a.toFixed(2) + ' → ' + b.toFixed(2) };
    });
    T('코인이 시간에 비례해 쌓인다', function () {
      var st = fresh(); st.grid[0] = { lv: 3, id: 1 };
      var want = rate(st) * 2;
      for (var i = 0; i < 10; i++) step(st, 0.2);
      return { ok: Math.abs(st.coins - want) < 0.05, detail: st.coins.toFixed(2) + ' / ' + want.toFixed(2) };
    });
    T('탭하면 생산량 ×2 즉시 획득', function () {
      var st = fresh(); st.grid[4] = { lv: 1, id: 1 };
      var r = tapCell(st, 4);
      return { ok: r.ok && Math.abs(r.gain - slimeRate(st, 1) * 2) < 1e-9, detail: r.gain.toFixed(2) };
    });
    T('피버 게이지가 차면 발동', function () {
      var st = fresh();
      var fired = false;
      for (var i = 0; i < 20 && !fired; i++) fired = addFever(st, TUNING.mergeFever);
      return { ok: fired && st.feverTime > 0, detail: st.feverTime + '초' };
    });
    T('피버 중 생산량 ×3', function () {
      var st = fresh(); st.grid[0] = { lv: 1, id: 1 };
      var base = rate(st); st.feverTime = 5;
      return { ok: Math.abs(rate(st) - base * 3) < 1e-9, detail: rate(st).toFixed(2) };
    });
    T('피버는 시간이 지나면 끝난다', function () {
      var st = fresh(); st.feverTime = 1; st.fever = 100;
      step(st, 1.1);
      return { ok: st.feverTime === 0 && st.fever === 0, detail: 'fever ' + st.fever };
    });
    T('업그레이드 비용은 오를수록 비싸다', function () {
      var ok = true, prev = 0;
      for (var l = 0; l < 6; l++) { var c = upgCost('prod', l); if (!(c > prev)) ok = false; prev = c; }
      return { ok: ok, detail: upgCost('prod', 0) + ' → ' + upgCost('prod', 5) };
    });
    T('업그레이드 구매 = 차감 + 레벨', function () {
      var st = fresh(); st.coins = 10000;
      var before = st.coins, c = upgCost('prod', 0);
      var r = buy(st, 'prod');
      return { ok: r.ok && st.upg.prod === 1 && st.coins === before - c, detail: '-' + c };
    });
    T('업그레이드 잔액 부족 거부', function () {
      var st = fresh(); st.coins = 0;
      var r = buy(st, 'prod'); return { ok: !r.ok && r.reason === 'coins', detail: r.reason };
    });
    T('업그레이드 최대 레벨 제한', function () {
      var st = fresh(); st.coins = 1e12; st.upg.prod = UPG.prod.max;
      var r = buy(st, 'prod'); return { ok: !r.ok && r.reason === 'max', detail: r.reason };
    });
    T('빠른 소환 강화가 쿨타임을 줄인다', function () {
      var st = fresh(); var a = spawnCooldown(st); st.upg.cd = 6; var b = spawnCooldown(st);
      return { ok: b < a && b >= TUNING.cdMin, detail: a.toFixed(2) + ' → ' + b.toFixed(2) };
    });
    T('시작 레벨 강화가 더 높은 슬라임을 소환', function () {
      var st = fresh(); st.upg.start = 3;
      var r = spawn(st, false);
      return { ok: r.ok && r.level === 4 && instantCost(st) === 25 * 8, detail: 'Lv' + r.level + ' / ' + instantCost(st) + '코인' };
    });
    T('자동 소환은 손 대지 않아도 채운다', function () {
      var st = fresh(); st.upg.auto = 1;
      step(st, 0.2);
      for (var i = 0; i < 80; i++) { step(st, 0.5); }
      var n = 0;
      for (var j = 0; j < st.grid.length; j++) if (st.grid[j]) n++;
      return { ok: n >= 3, detail: n + '마리' };
    });
    T('도감 레벨 기록 (이미 아는 레벨)', function () {
      var st = fresh(); st.dexMax = 6; st.grid[0] = { lv: 4, id: 1 }; st.grid[1] = { lv: 4, id: 2 };
      var r = merge(st, 0, 1);
      return { ok: r.isNew === false && st.dexMax === 6, detail: 'dex ' + st.dexMax };
    });
    T('새 최고 레벨이 도감을 갱신', function () {
      var st = fresh(); st.dexMax = 2; st.grid[0] = { lv: 2, id: 1 }; st.grid[1] = { lv: 2, id: 2 };
      var r = merge(st, 0, 1);
      return { ok: r.isNew === true && st.dexMax === 3, detail: 'dex ' + st.dexMax };
    });
    T('저장 → 불러오기 왕복', function () {
      var st = fresh(); st.grid[2] = { lv: 5, id: 9 }; st.coins = 1234.5; st.upg.cd = 2; st.dexMax = 5;
      var back = parse(serialize(st), 1700000000000);
      return {
        ok: Math.abs(back.coins - 1234.5) < 1e-6 && back.grid[2] && back.grid[2].lv === 5 && back.upg.cd === 2 && back.dexMax === 5,
        detail: back.coins + ' / Lv' + (back.grid[2] && back.grid[2].lv)
      };
    });
    T('깨진 저장은 새 게임으로', function () {
      var a = parse('{broken', 1700000000000), b = parse('', 1700000000000);
      return { ok: a.coins === 0 && b.coins === 0 && a.grid.length === 12, detail: 'fallback ok' };
    });
    T('방치 보상: 60초 미만은 없음', function () {
      var st = fresh(); st.grid[0] = { lv: 3, id: 1 }; st.lastSeen = 1700000000000;
      var r = offline(st, 1700000000000 + 30000);
      return { ok: r === null, detail: 'none' };
    });
    T('방치 보상: 생산량의 50%', function () {
      var st = fresh(); st.grid[0] = { lv: 3, id: 1 }; st.lastSeen = 1700000000000;
      var want = rate(st) * 3600 * 0.5;
      var r = offline(st, 1700000000000 + 3600000);
      return { ok: r && Math.abs(r.coins - want) < 1, detail: r ? r.coins.toFixed(0) : 'none' };
    });
    T('방치 보상: 8시간 상한', function () {
      var st = fresh(); st.grid[0] = { lv: 3, id: 1 }; st.lastSeen = 1700000000000;
      var r = offline(st, 1700000000000 + 40 * 3600 * 1000);
      return { ok: r && r.capped === TUNING.offlineCap, detail: r ? r.capped + '초' : 'none' };
    });
    T('코인 표기 축약', function () {
      return { ok: fmt(950) === '950' && fmt(12345) === '1.2만' && fmt(123456789) === '1.23억', detail: fmt(950) + '/' + fmt(12345) + '/' + fmt(123456789) };
    });
    T('최고 레벨 조회', function () {
      var st = fresh(); st.grid[0] = { lv: 2, id: 1 }; st.grid[7] = { lv: 9, id: 2 };
      return { ok: bestLevel(st) === 9, detail: bestLevel(st) };
    });
    return out;
  }

  global.SF = {
    SAVE_KEY: SAVE_KEY,
    LEVELS: LEVELS,
    TUNING: TUNING,
    UPG: UPG,
    UPG_ORDER: UPG_ORDER,
    newState: newState,
    prodOf: prodOf,
    prodMult: prodMult,
    rate: rate,
    slimeRate: slimeRate,
    feverOn: feverOn,
    feverMul: feverMul,
    feverDuration: feverDuration,
    spawnLevel: spawnLevel,
    spawnCooldown: spawnCooldown,
    instantCost: instantCost,
    autoInterval: autoInterval,
    upgCost: upgCost,
    maxed: maxed,
    emptyCount: emptyCount,
    firstEmpty: firstEmpty,
    bestLevel: bestLevel,
    dexCount: dexCount,
    addFever: addFever,
    spawn: spawn,
    merge: merge,
    tapCell: tapCell,
    tapCoin: tapCoin,
    buy: buy,
    step: step,
    offline: offline,
    serialize: serialize,
    parse: parse,
    fmt: fmt,
    fmtCoins: fmtCoins,
    fmtRate: fmtRate,
    fmtTime: fmtTime,
    selfCheck: selfCheck
  };
})(window);
