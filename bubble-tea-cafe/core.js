/* ==========================================================================
   🧋 뚝딱 버블티 카페 · BOBA CAFE RUSH — 게임 코어
   DOM 을 전혀 모르는 순수 상태 머신. game.js 가 그리기만 담당한다.
   같은 규칙을 tools/model.py 가 그대로 재현해 자동 검증한다.
   ========================================================================== */
(function (global) {
  "use strict";

  var TUNING = {
    "step": 0.05,
    "daySeconds": 50,
    "days": 30,
    "patienceDay": 24,
    "patienceRush": 20,
    "rushHearts": 3,
    "leaving": 1.2,
    "maxWait": 3,
    "cupTiers": [1, 1.12, 1.28],
    "patienceTiers": [0, 4, 8],
    "shakeTiers": [0.7, 0.4, 0.12],
    "tipTiers": [1, 1.2, 1.45],
    "comboStep": 0.1,
    "comboMax": 1.5,
    "feverAt": 5,
    "feverTime": 8,
    "feverMul": 2,
    "feverTip": 40,
    "quickWindow": 4,
    "quickBonus": 0.25,
    "targetBase": 240,
    "targetStep": 75,
    "clearBonus": 120,
    "dayBonus": 40,
    "spawn": {
      "dayStart": 2, "dayMin": 3.4, "dayMax": 5.6,
      "rushStart": 1.6, "rushMin": 1.6, "rushMax": 3.2
    }
  };

  /* --- 재료 ------------------------------------------------------------- */
  /* kind: topping(바닥) · temp(얼음/따뜻) · tea(차) · sugar(당도) · foam(위) */
  var INGREDIENTS = [
    {"id": "pearl", "name": "타피오카 펄", "short": "펄", "kind": "topping", "price": 25,
     "color": "#6b4326", "deep": "#4a2c17"},
    {"id": "coconut", "name": "코코넛 젤리", "short": "코코넛", "kind": "topping", "price": 25,
     "color": "#fbf5e6", "deep": "#e6d7ba"},
    {"id": "aloe", "name": "알로에", "short": "알로에", "kind": "topping", "price": 25,
     "color": "#d8efbd", "deep": "#a9d183"},
    {"id": "cheese", "name": "치즈폼", "short": "치즈", "kind": "foam", "price": 35,
     "color": "#fff0bf", "deep": "#f0d581"},
    {"id": "brown", "name": "흑당 밀크티", "short": "흑당", "kind": "tea", "price": 90,
     "color": "#c9946a", "deep": "#a9713f"},
    {"id": "matcha", "name": "말차 라떼", "short": "말차", "kind": "tea", "price": 120,
     "color": "#a8c886", "deep": "#7fa35e"},
    {"id": "strawberry", "name": "딸기 밀크티", "short": "딸기", "kind": "tea", "price": 130,
     "color": "#f7b0c1", "deep": "#e2829a"},
    {"id": "taro", "name": "타로 밀크티", "short": "타로", "kind": "tea", "price": 120,
     "color": "#cbb3e5", "deep": "#a286c6"},
    {"id": "ice", "name": "얼음", "short": "얼음", "kind": "temp", "price": 0,
     "color": "#e6f6fb", "deep": "#b9e0ee"},
    {"id": "warm", "name": "따뜻하게", "short": "따뜻", "kind": "temp", "price": 0,
     "color": "#f6e2d2", "deep": "#dbb79c"},
    {"id": "less", "name": "덜 달게", "short": "덜달게", "kind": "sugar", "price": 0,
     "color": "#fffaf0", "deep": "#e8d9bd"},
    {"id": "sweet", "name": "달게", "short": "달게", "kind": "sugar", "price": 0,
     "color": "#f8e3b4", "deep": "#e3c37b"}
  ];

  var UPGRADES = {
    "cup": {"name": "컵 업사이즈", "desc": "단가 +12%", "cost": [900, 2400], "max": 2},
    "patience": {"name": "손님 인내심", "desc": "인내심 +4초", "cost": [700, 1900], "max": 2},
    "shaker": {"name": "자동 쉐이커", "desc": "쉐이크 단축", "cost": [800, 2200], "max": 2},
    "sign": {"name": "카페 간판", "desc": "팁 +20%", "cost": [600, 1600], "max": 2}
  };

  /* --- 시그니처 메뉴 도감 ------------------------------------------------ */
  var SIGNATURES = [
    {"name": "흑당 버블 밀크티", "ids": ["brown", "ice", "pearl", "sweet"]},
    {"name": "흑당 치즈폼 밀크티", "ids": ["brown", "ice", "cheese", "sweet"]},
    {"name": "말차 펄 라떼", "ids": ["matcha", "ice", "pearl", "less"]},
    {"name": "따뜻한 말차 알로에", "ids": ["matcha", "warm", "aloe", "less"]},
    {"name": "딸기 코코넛 밀크티", "ids": ["strawberry", "ice", "coconut", "sweet"]},
    {"name": "딸기 치즈폼 밀크티", "ids": ["strawberry", "ice", "cheese", "sweet"]},
    {"name": "타로 버블 라떼", "ids": ["taro", "ice", "pearl", "sweet"]},
    {"name": "따뜻한 타로 치즈", "ids": ["taro", "warm", "cheese", "less"]},
    {"name": "흑당 코코넛 티", "ids": ["brown", "ice", "coconut", "less"]},
    {"name": "말차 치즈폼 라떼", "ids": ["matcha", "ice", "cheese", "sweet"]},
    {"name": "딸기 펄 밀크티", "ids": ["strawberry", "ice", "pearl", "less"]},
    {"name": "따뜻한 흑당 알로에", "ids": ["brown", "warm", "aloe", "sweet"]}
  ];

  function signatureKey(ids) {
    return ids.slice().sort().join(",");
  }

  for (var si = 0; si < SIGNATURES.length; si++) {
    SIGNATURES[si].key = signatureKey(SIGNATURES[si].ids);
  }

  function ingredient(id) {
    for (var i = 0; i < INGREDIENTS.length; i++) {
      if (INGREDIENTS[i].id === id) return INGREDIENTS[i];
    }
    return null;
  }

  function dayTarget(day) {
    return TUNING.targetBase + (day - 1) * TUNING.targetStep;
  }

  /* --- 해금표 ----------------------------------------------------------- */
  function unlocks(day) {
    var d = day | 0;
    var tea = ["brown"];
    if (d >= 4) tea.push("matcha");
    if (d >= 7) tea.push("strawberry");
    if (d >= 10) tea.push("taro");
    var temp = d >= 5 ? ["ice", "warm"] : ["ice"];
    var sugar = d >= 6 ? ["less", "sweet"] : [];
    var top = [];
    if (d >= 2) top.push("pearl");
    if (d >= 5) top.push("coconut");
    if (d >= 11) top.push("aloe");
    return {"tea": tea, "temp": temp, "sugar": sugar, "top": top, "foam": d >= 8};
  }

  function allowedIds(U) {
    var out = U.tea.concat(U.temp, U.sugar, U.top);
    if (U.foam) out.push("cheese");
    return out;
  }

  /* --- 결정적 난수 (mulberry32, 상태를 정수 하나로 보관) --------------- */
  function nextRng(s) {
    var a = (s.rng + 0x6D2B79F5) >>> 0;
    s.rng = a;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
    t = (t ^ (t + Math.imul(t ^ (t >>> 7), t | 61))) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function pick(s, arr) {
    return arr[Math.floor(nextRng(s) * arr.length)];
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  /* --- 저장 데이터 ------------------------------------------------------ */
  function newSave() {
    return {
      "v": 1,
      "coins": 0,
      "day": 1,
      "up": {"cup": 0, "patience": 0, "shaker": 0, "sign": 0},
      "best": {"revenue": 0, "rush": 0},
      "served": 0,
      "dex": {},
      "muted": false
    };
  }

  /* --- 한 판(영업일 / 무한 러시) 시작 ----------------------------------- */
  function newRun(opts) {
    opts = opts || {};
    var up = opts.up || {"cup": 0, "patience": 0, "shaker": 0, "sign": 0};
    var mode = opts.mode === "rush" ? "rush" : "day";
    var day = opts.day || 1;
    var s = {
      "mode": mode,
      "day": day,
      "time": 0,
      "duration": TUNING.daySeconds,
      "target": mode === "rush" ? 0 : dayTarget(day),
      "rng": (opts.seed >>> 0) || 0,
      "combo": 0,
      "bestCombo": 0,
      "fever": 0,
      "revenue": 0,
      "served": 0,
      "missed": 0,
      "hearts": TUNING.rushHearts,
      "up": {
        "cup": up.cup | 0, "patience": up.patience | 0,
        "shaker": up.shaker | 0, "sign": up.sign | 0
      },
      "cup": [],
      "shaken": false,
      "shakeLeft": 0,
      "customers": [],
      "nextSpawn": 0,
      "nextId": 1,
      "phase": "play",
      "clear": false,
      "settled": false
    };
    return s;
  }

  function level(s) {
    return s.mode === "rush" ? TUNING.days : s.day;
  }

  /* --- 주문 생성 -------------------------------------------------------- */
  function availableSignatures(U) {
    var allow = allowedIds(U);
    var out = [];
    for (var i = 0; i < SIGNATURES.length; i++) {
      var sg = SIGNATURES[i];
      var ok = true;
      for (var j = 0; j < sg.ids.length; j++) {
        if (allow.indexOf(sg.ids[j]) < 0) { ok = false; break; }
      }
      if (ok) out.push(sg);
    }
    return out;
  }

  function makeOrder(s) {
    var U = unlocks(level(s));
    var sigs = availableSignatures(U);
    if (sigs.length && nextRng(s) < 0.28) {
      var sg = sigs[Math.floor(nextRng(s) * sigs.length)];
      return {"ids": sg.ids.slice(), "sig": sg.key};
    }
    var ids = [];
    ids.push(pick(s, U.tea));
    ids.push(pick(s, U.temp));
    if (U.sugar.length) ids.push(pick(s, U.sugar));
    var topP = s.day >= 7 ? 0.8 : 0.55;
    if (U.top.length && nextRng(s) < topP) ids.push(pick(s, U.top));
    var foamP = s.day >= 12 ? 0.5 : 0.35;
    if (U.foam && nextRng(s) < foamP) ids.push("cheese");
    return {"ids": ids, "sig": ""};
  }

  function spawnCustomer(s, order) {
    order = order || makeOrder(s);
    var n = order.ids.length;
    var base = s.mode === "day" ? TUNING.patienceDay : TUNING.patienceRush;
    var patience = base + TUNING.patienceTiers[s.up.patience] + (n - 2) * 1.5;
    if (s.mode === "rush") {
      patience = Math.max(8, TUNING.patienceRush + TUNING.patienceTiers[s.up.patience]
        + (n - 2) * 1.2 - s.time * 0.02);
    }
    var c = {
      "id": s.nextId,
      "ids": order.ids,
      "sig": order.sig,
      "patience": patience,
      "max": patience,
      "phase": "wait",
      "t": 0,
      "age": 0,
      "look": Math.floor(nextRng(s) * 6)
    };
    s.nextId += 1;
    s.customers.push(c);
    return c;
  }

  function waitCount(s) {
    var n = 0;
    for (var i = 0; i < s.customers.length; i++) {
      if (s.customers[i].phase === "wait") n++;
    }
    return n;
  }

  function nextSpawnGap(s) {
    var sp = TUNING.spawn;
    var lo, hi;
    if (s.mode === "day") {
      lo = Math.max(2.2, sp.dayMin - (s.day - 1) * 0.04);
      hi = Math.max(lo + 1, sp.dayMax - (s.day - 1) * 0.06);
    } else {
      lo = Math.max(sp.rushMin, sp.rushMax - s.time * 0.01);
      hi = Math.max(lo + 0.8, sp.rushMax - s.time * 0.012);
    }
    return lo + nextRng(s) * (hi - lo);
  }

  /* --- 시간 진행 -------------------------------------------------------- */
  function step(s, dt) {
    var ev = [];
    if (s.phase !== "play") return ev;
    s.time += dt;

    if (s.shakeLeft > 0) {
      s.shakeLeft -= dt;
      if (s.shakeLeft <= 0) {
        s.shakeLeft = 0;
        ev.push("shaken");
      }
    }

    var i, c;
    for (i = 0; i < s.customers.length; i++) {
      c = s.customers[i];
      if (c.phase === "wait") {
        c.patience -= dt;
        c.age += dt;
        if (c.patience <= 0) {
          c.patience = 0;
          c.phase = "angry";
          c.t = 0;
          s.missed += 1;
          s.combo = 0;
          s.fever = 0;
          if (s.mode === "rush") s.hearts -= 1;
          ev.push("angry:" + c.id);
        }
      } else {
        c.t += dt;
      }
    }
    var keep = [];
    for (i = 0; i < s.customers.length; i++) {
      c = s.customers[i];
      if ((c.phase === "happy" || c.phase === "angry") && c.t >= TUNING.leaving) {
        ev.push("leave:" + c.id);
        continue;
      }
      keep.push(c);
    }
    s.customers = keep;

    s.nextSpawn -= dt;
    if (s.nextSpawn <= 0 && waitCount(s) < TUNING.maxWait) {
      spawnCustomer(s);
      s.nextSpawn = nextSpawnGap(s);
      ev.push("new");
    }

    if (s.fever > 0) {
      s.fever -= dt;
      if (s.fever <= 0) {
        s.fever = 0;
        ev.push("feverend");
      }
    }

    if (s.mode === "day" && s.time >= s.duration) {
      s.time = s.duration;
      s.phase = "done";
      s.clear = s.revenue >= s.target;
      ev.push("dayend");
    } else if (s.mode === "rush" && s.hearts <= 0) {
      s.phase = "done";
      ev.push("rushend");
    }
    return ev;
  }

  /* --- 컵 조작 ---------------------------------------------------------- */
  function unlockedFor(s, id) {
    return allowedIds(unlocks(level(s))).indexOf(id) >= 0;
  }

  function cupSubset(cup, order) {
    for (var i = 0; i < cup.length; i++) {
      if (order.indexOf(cup[i]) < 0) return false;
    }
    return true;
  }

  function cupMatchesCustomer(s) {
    for (var i = 0; i < s.customers.length; i++) {
      var c = s.customers[i];
      if (c.phase !== "wait") continue;
      if (c.ids.length === s.cup.length && cupSubset(s.cup, c.ids)) return c;
    }
    return null;
  }

  function tapIngredient(s, id) {
    if (s.phase !== "play") return "paused";
    var ing = ingredient(id);
    if (!ing) return "none";
    if (!unlockedFor(s, id)) return "locked";
    if (s.cup.indexOf(id) >= 0) return "already";
    if (s.cup.length >= 6) return "full";
    s.cup.push(id);
    s.shaken = false;
    s.shakeLeft = 0;
    var viable = false;
    for (var i = 0; i < s.customers.length; i++) {
      var c = s.customers[i];
      if (c.phase === "wait" && cupSubset(s.cup, c.ids)) { viable = true; break; }
    }
    return viable ? "add" : "extra";
  }

  function tapShake(s) {
    if (s.phase !== "play") return "paused";
    if (!cupMatchesCustomer(s)) return "notready";
    if (s.shakeLeft > 0) return "shaking";
    if (s.shaken) return "done";
    s.shaken = true;
    s.shakeLeft = TUNING.shakeTiers[s.up.shaker];
    if (s.shakeLeft < 0) s.shakeLeft = 0;
    return "shake";
  }

  function clearCup(s) {
    if (s.phase !== "play") return "paused";
    s.cup = [];
    s.shaken = false;
    s.shakeLeft = 0;
    return "clear";
  }

  function cupPrice(ids) {
    var base = 0;
    for (var i = 0; i < ids.length; i++) {
      var ing = ingredient(ids[i]);
      if (ing) base += ing.price;
    }
    return base;
  }

  function tapServe(s) {
    if (s.phase !== "play") return "paused";
    var c = cupMatchesCustomer(s);
    if (!c) return "nomatch";
    if (!s.shaken) return "notshake";
    if (s.shakeLeft > 0) return "shaking";

    var base = cupPrice(s.cup);
    var cupMul = TUNING.cupTiers[s.up.cup];
    var signTip = Math.round(base * (TUNING.tipTiers[s.up.sign] - 1));
    var quickTip = c.age <= TUNING.quickWindow ? Math.round(base * TUNING.quickBonus) : 0;
    var comboMul = 1 + Math.min(TUNING.comboMax, s.combo * TUNING.comboStep);
    var feverMul = s.fever > 0 ? TUNING.feverMul : 1;
    var gain = Math.round(base * cupMul * comboMul * feverMul) + signTip + quickTip;
    if (s.fever > 0) gain += TUNING.feverTip;

    s.revenue += gain;
    s.served += 1;
    s.combo += 1;
    if (s.combo > s.bestCombo) s.bestCombo = s.combo;
    if (s.combo >= TUNING.feverAt && s.fever <= 0) {
      s.fever = TUNING.feverTime;
      s.feverStartedAt = s.time;
    }
    c.phase = "happy";
    c.t = 0;
    var key = signatureKey(s.cup);
    var sig = "";
    for (var i = 0; i < SIGNATURES.length; i++) {
      if (SIGNATURES[i].key === key) { sig = key; break; }
    }
    s.cup = [];
    s.shaken = false;
    s.shakeLeft = 0;
    return (sig ? "sig:" : "serve:") + gain + ":" + sig;
  }

  /* --- 정산 · 업그레이드 ------------------------------------------------- */
  function settle(save, s) {
    if (s.settled) return null;
    s.settled = true;
    var res = {
      "mode": s.mode, "day": s.day, "revenue": s.revenue, "target": s.target,
      "clear": false, "gained": s.revenue, "bonus": 0, "served": s.served,
      "bestCombo": s.bestCombo, "missed": s.missed, "allClear": false
    };
    save.coins += s.revenue;
    save.served += s.served;
    if (s.mode === "day") {
      if (s.revenue >= s.target) {
        res.clear = true;
        res.bonus = TUNING.clearBonus + s.day * TUNING.dayBonus;
        save.coins += res.bonus;
        if (save.day <= s.day) save.day = Math.min(TUNING.days + 1, s.day + 1);
        if (s.day >= TUNING.days) res.allClear = true;
      }
      if (s.revenue > save.best.revenue) save.best.revenue = s.revenue;
    } else if (s.revenue > save.best.rush) {
      save.best.rush = s.revenue;
    }
    return res;
  }

  function upgradeInfo(save, key) {
    var u = UPGRADES[key];
    if (!u) return null;
    var tier = save.up[key] | 0;
    var maxed = tier >= u.max;
    return {
      "key": key, "name": u.name, "desc": u.desc, "tier": tier, "max": u.max,
      "cost": maxed ? 0 : u.cost[tier], "maxed": maxed,
      "affordable": !maxed && save.coins >= u.cost[tier]
    };
  }

  function buy(save, key) {
    var info = upgradeInfo(save, key);
    if (!info || info.maxed || !info.affordable) return false;
    save.coins -= info.cost;
    save.up[key] = info.tier + 1;
    return true;
  }

  function unlockDex(save, key) {
    if (!key) return false;
    if (save.dex[key]) return false;
    save.dex[key] = 1;
    return true;
  }

  function dexCount(save) {
    var n = 0;
    for (var k in save.dex) {
      if (save.dex[k]) n++;
    }
    return n;
  }

  /* --- 검증용 스냅샷 (tools/model.py snapshot 과 동일) ------------------ */
  function snapshot(s) {
    var cust = [], i, c;
    for (i = 0; i < s.customers.length; i++) {
      c = s.customers[i];
      cust.push({
        "id": c.id, "ids": c.ids.slice(), "sig": c.sig,
        "patience": c.patience, "max": c.max, "phase": c.phase,
        "t": c.t, "age": c.age, "look": c.look
      });
    }
    return {
      "time": s.time, "phase": s.phase, "rng": s.rng, "revenue": s.revenue,
      "served": s.served, "missed": s.missed, "combo": s.combo,
      "bestCombo": s.bestCombo, "fever": s.fever, "hearts": s.hearts,
      "cup": s.cup.slice(), "shaken": s.shaken, "shakeLeft": s.shakeLeft,
      "nextSpawn": s.nextSpawn, "nextId": s.nextId, "customers": cust
    };
  }

  var API = {
    "TUNING": TUNING,
    "INGREDIENTS": INGREDIENTS,
    "UPGRADES": UPGRADES,
    "SIGNATURES": SIGNATURES,
    "signatureKey": signatureKey,
    "ingredient": ingredient,
    "dayTarget": dayTarget,
    "unlocks": unlocks,
    "allowedIds": allowedIds,
    "newSave": newSave,
    "newRun": newRun,
    "step": step,
    "tapIngredient": tapIngredient,
    "tapShake": tapShake,
    "tapServe": tapServe,
    "clearCup": clearCup,
    "cupPrice": cupPrice,
    "cupMatchesCustomer": cupMatchesCustomer,
    "settle": settle,
    "upgradeInfo": upgradeInfo,
    "buy": buy,
    "unlockDex": unlockDex,
    "dexCount": dexCount,
    "availableSignatures": availableSignatures,
    "spawnCustomer": spawnCustomer,
    "nextSpawnGap": nextSpawnGap,
    "nextRng": nextRng,
    "waitCount": waitCount,
    "snapshot": snapshot,
    "clone": clone
  };

  global.BobaCore = API;
})(typeof window !== "undefined" ? window : globalThis);
