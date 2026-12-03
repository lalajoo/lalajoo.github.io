/* ==========================================================================
   따끈따끈 붕어빵 타이쿤 · BUNG-EO TYCOON — 게임 코어
   DOM 을 전혀 모르는 순수 상태 머신. game.js 가 그리기만 담당한다.
   같은 규칙을 tools/model.py 가 그대로 재현해 자동 검증한다.
   ========================================================================== */
(function (global) {
  "use strict";

  var TUNING = {
    "step": 0.05,
    "daySeconds": 60,
    "moldTiers": [4, 6, 9],
    "trayTiers": [2, 3, 5],
    "heatTiers": [1, 1.28, 1.6],
    "bake": {"ready": 3, "perfect": 4.1, "burn": 6.4},
    "price": {"pat": 100, "cream": 130, "pizza": 220},
    "tipGold": 40,
    "comboStep": 0.12,
    "comboMax": 1.2,
    "patienceDay": 25,
    "patienceRush": 21,
    "rushHearts": 3,
    "leaving": 1.1,
    "spawn": {"dayStart": 2.4, "dayMin": 4.6, "dayMax": 7, "rushStart": 2, "rushMin": 2.6, "rushMax": 4.6}
  };

  var FILLINGS = [
    {"id": "pat", "name": "단팥", "short": "팥", "dark": "#8a4529", "main": "#b86a41", "light": "#d99b6d"},
    {"id": "cream", "name": "슈크림", "short": "크림", "dark": "#b07c14", "main": "#e8b53f", "light": "#f8dd98"},
    {"id": "pizza", "name": "피자", "short": "피자", "dark": "#a83b31", "main": "#d9534a", "light": "#f2927f"}
  ];

  var UPGRADES = {
    "molds": {"name": "붕어빵 틀", "cost": [900, 2200], "max": 2},
    "heat": {"name": "화력", "cost": [700, 1800], "max": 2},
    "tray": {"name": "보온 트레이", "cost": [600, 1500], "max": 2},
    "pizza": {"name": "피자맛 메뉴", "cost": [1600], "max": 1},
    "sign": {"name": "간판", "cost": [800, 1900], "max": 2}
  };

  function dayTarget(day) {
    return 700 + (day - 1) * 430;
  }

  function filling(id) {
    for (var i = 0; i < FILLINGS.length; i++) {
      if (FILLINGS[i].id === id) return FILLINGS[i];
    }
    return FILLINGS[0];
  }

  /* --- 결정적 난수 (mulberry32, 상태를 정수 하나로 보관) --------------- */
  function imul(a, b) {
    return Math.imul(a, b);
  }

  function nextRng(s) {
    var a = (s.rng + 0x6D2B79F5) >>> 0;
    s.rng = a;
    var t = a;
    t = imul(t ^ (t >>> 15), t | 1) >>> 0;
    t = (t ^ (t + imul(t ^ (t >>> 7), t | 61))) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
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
      "up": {"molds": 0, "heat": 0, "tray": 0, "pizza": 0, "sign": 0},
      "best": {"revenue": 0, "rush": 0},
      "served": 0,
      "muted": false
    };
  }

  /* --- 한 판(하루 영업 / 무한 러시) 시작 -------------------------------- */
  function newRun(opts) {
    var up = opts.up || {"molds": 0, "heat": 0, "tray": 0, "pizza": 0, "sign": 0};
    var mode = opts.mode === "rush" ? "rush" : "day";
    var day = opts.day || 1;
    var s = {
      "mode": mode,
      "day": day,
      "time": 0,
      "duration": TUNING.daySeconds,
      "target": dayTarget(day),
      "rng": (opts.seed >>> 0) || 0,
      "combo": 0,
      "bestCombo": 0,
      "revenue": 0,
      "served": 0,
      "burnt": 0,
      "angry": 0,
      "hearts": TUNING.rushHearts,
      "up": {
        "molds": up.molds | 0, "heat": up.heat | 0, "tray": up.tray | 0,
        "pizza": up.pizza | 0, "sign": up.sign | 0
      },
      "molds": [],
      "tray": [],
      "customers": [],
      "sel": "pat",
      "nextSpawn": mode === "day" ? TUNING.spawn.dayStart : TUNING.spawn.rushStart,
      "nextId": 1,
      "phase": "play",
      "clear": false,
      "settled": false
    };
    var n = TUNING.moldTiers[s.up.molds];
    for (var i = 0; i < n; i++) s.molds.push(null);
    return s;
  }

  function moldCap(s) {
    return TUNING.moldTiers[s.up.molds];
  }

  function trayCap(s) {
    return TUNING.trayTiers[s.up.tray];
  }

  /* --- 손님 생성 -------------------------------------------------------- */
  function spawnCustomer(s) {
    var weighted = ["pat", "pat", "pat", "cream", "cream"];
    if (s.up.pizza > 0) weighted.push("pizza");
    var r = nextRng(s);
    var n = 1 + Math.floor(r * 2.4);
    if (n > 3) n = 3;
    var want = {};
    for (var i = 0; i < n; i++) {
      var f = weighted[Math.floor(nextRng(s) * weighted.length)];
      want[f] = (want[f] || 0) + 1;
    }
    var base = s.mode === "day" ? TUNING.patienceDay : TUNING.patienceRush;
    var patience = base + (n - 1) * 4;
    if (s.mode === "rush") {
      patience = Math.max(11, TUNING.patienceRush + (n - 1) * 3 - s.time * 0.012);
    }
    var look = Math.floor(nextRng(s) * 6);
    var c = {
      "id": s.nextId,
      "want": want,
      "left": clone(want),
      "patience": patience,
      "max": patience,
      "phase": "wait",
      "t": 0,
      "look": look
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
      lo = Math.max(3, sp.dayMin - (s.day - 1) * 0.2);
      hi = Math.max(lo + 1.4, sp.dayMax - (s.day - 1) * 0.2);
    } else {
      lo = Math.max(sp.rushMin, sp.rushMax - s.time * 0.01);
      hi = Math.max(lo + 0.9, sp.rushMax - s.time * 0.01);
    }
    return lo + nextRng(s) * (hi - lo);
  }

  /* --- 시간 진행 -------------------------------------------------------- */
  function step(s, dt) {
    var ev = [];
    if (s.phase !== "play") return ev;
    s.time += dt;
    var heat = TUNING.heatTiers[s.up.heat];
    var B = TUNING.bake;
    var i, m;
    for (i = 0; i < s.molds.length; i++) {
      m = s.molds[i];
      if (!m || m.burnt) continue;
      m.cook += dt * heat;
      if (m.cook >= B.burn) {
        m.burnt = true;
        s.burnt += 1;
        s.combo = 0;
        ev.push("burn:" + i);
      }
    }
    for (i = 0; i < s.customers.length; i++) {
      var c = s.customers[i];
      if (c.phase === "wait") {
        c.patience -= dt;
        if (c.patience <= 0) {
          c.patience = 0;
          c.phase = "angry";
          c.t = 0;
          s.angry += 1;
          s.combo = 0;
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
    if (s.nextSpawn <= 0 && waitCount(s) < 3) {
      spawnCustomer(s);
      s.nextSpawn = nextSpawnGap(s);
      ev.push("spawn");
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

  /* --- 조작 -------------------------------------------------------------- */
  function tapMold(s, i) {
    if (s.phase !== "play") return "paused";
    if (i < 0 || i >= s.molds.length) return "none";
    var B = TUNING.bake;
    var m = s.molds[i];
    if (m === null) {
      if (!s.sel) return "nosel";
      s.molds[i] = {"f": s.sel, "side": 0, "cook": 0, "q0": "", "burnt": false};
      return "pour";
    }
    if (m.burnt) {
      s.molds[i] = null;
      s.combo = 0;
      return "discard";
    }
    if (m.cook < B.ready) return "early";
    if (m.side === 0) {
      m.q0 = m.cook <= B.perfect ? "gold" : "ok";
      m.side = 1;
      m.cook = 0;
      return "flip";
    }
    var gold = (m.q0 === "gold" && m.cook <= B.perfect);
    if (s.tray.length >= trayCap(s)) return "trayfull";
    s.molds[i] = null;
    s.tray.push({"f": m.f, "gold": gold});
    return gold ? "gold" : "done";
  }

  function tapTray(s, i) {
    if (s.phase !== "play") return "paused";
    if (i < 0 || i >= s.tray.length) return "none";
    var it = s.tray[i];
    var target = null;
    for (var j = 0; j < s.customers.length; j++) {
      var c = s.customers[j];
      if (c.phase === "wait" && (c.left[it.f] || 0) > 0) {
        target = c;
        break;
      }
    }
    if (!target) return "nomatch";
    s.tray.splice(i, 1);
    target.left[it.f] -= 1;
    var mul = 1 + Math.min(TUNING.comboMax, s.combo * TUNING.comboStep);
    var gain = Math.round(TUNING.price[it.f] * (1 + 0.15 * s.up.sign) * mul) + (it.gold ? TUNING.tipGold : 0);
    s.revenue += gain;
    s.served += 1;
    s.combo += 1;
    if (s.combo > s.bestCombo) s.bestCombo = s.combo;
    var left = 0;
    for (var k in target.left) {
      if (target.left[k] > 0) left += target.left[k];
    }
    if (left === 0) {
      target.phase = "happy";
      target.t = 0;
    }
    return (it.gold ? "gold:" : "serve:") + gain;
  }

  function setFilling(s, id) {
    if (id === "pizza" && s.up.pizza < 1) return false;
    s.sel = id;
    return true;
  }

  /* --- 정산 · 업그레이드 ------------------------------------------------- */
  function settle(save, s) {
    if (s.settled) return null;
    s.settled = true;
    var res = {
      "mode": s.mode, "day": s.day, "revenue": s.revenue, "target": s.target,
      "clear": false, "gained": s.revenue, "bonus": 0, "served": s.served,
      "bestCombo": s.bestCombo, "burnt": s.burnt, "angry": s.angry
    };
    save.coins += s.revenue;
    save.served += s.served;
    if (s.mode === "day") {
      if (s.revenue >= s.target) {
        res.clear = true;
        res.bonus = 200 + s.day * 100;
        save.coins += res.bonus;
        if (save.day <= s.day) save.day = s.day + 1;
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
      "key": key, "name": u.name, "tier": tier, "max": u.max,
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

  function unitPrice(f, up) {
    return Math.round(TUNING.price[f] * (1 + 0.15 * ((up && up.sign) || 0)));
  }

  /* --- 검증용 스냅샷 (tools/model.py snapshot 과 동일) ------------------ */
  function snapshot(s) {
    var molds = [], tray = [], cust = [], i, m, c;
    for (i = 0; i < s.molds.length; i++) {
      m = s.molds[i];
      molds.push(m === null ? null : {"f": m.f, "side": m.side, "cook": m.cook, "q0": m.q0, "burnt": m.burnt});
    }
    for (i = 0; i < s.tray.length; i++) {
      tray.push({"f": s.tray[i].f, "gold": s.tray[i].gold});
    }
    for (i = 0; i < s.customers.length; i++) {
      c = s.customers[i];
      cust.push({"id": c.id, "want": clone(c.want), "left": clone(c.left),
                 "patience": c.patience, "max": c.max, "phase": c.phase,
                 "t": c.t, "look": c.look});
    }
    return {
      "time": s.time, "phase": s.phase, "rng": s.rng, "revenue": s.revenue,
      "served": s.served, "combo": s.combo, "burnt": s.burnt, "angry": s.angry,
      "hearts": s.hearts, "nextSpawn": s.nextSpawn, "nextId": s.nextId,
      "molds": molds, "tray": tray, "customers": cust
    };
  }

  var API = {
    "TUNING": TUNING,
    "FILLINGS": FILLINGS,
    "UPGRADES": UPGRADES,
    "dayTarget": dayTarget,
    "filling": filling,
    "newSave": newSave,
    "newRun": newRun,
    "step": step,
    "tapMold": tapMold,
    "tapTray": tapTray,
    "setFilling": setFilling,
    "settle": settle,
    "upgradeInfo": upgradeInfo,
    "buy": buy,
    "unitPrice": unitPrice,
    "moldCap": moldCap,
    "trayCap": trayCap,
    "spawnCustomer": spawnCustomer,
    "nextSpawnGap": nextSpawnGap,
    "nextRng": nextRng,
    "waitCount": waitCount,
    "snapshot": snapshot
  };

  global.BungeoCore = API;
})(typeof window !== "undefined" ? window : globalThis);
