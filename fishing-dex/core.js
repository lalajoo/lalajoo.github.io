/* ==========================================================================
   손맛 낚시 도감 · REEL & CATCH — 게임 코어
   DOM 을 전혀 모르는 순수 상태 머신. game.js 가 그리기만 담당한다.
   같은 규칙을 tools/model.py 가 그대로 재현해 자동 검증한다.
   ========================================================================== */
(function (global) {
  "use strict";

  var T = {
    "dt": 1 / 60,
    "castTime": 0.55,
    "biteWindow": 1.4,
    "tutorialWindow": 2.3,
    "waitMin": 1.5,
    "waitMax": 3.4,
    "nibbleMin": 0.6,
    "nibbleMax": 1.2,
    "escape": 2.0,
    "tensionRise": 0.5,
    "tensionFall": 0.62,
    "tugMin": 1.15,
    "tugMax": 2.2,
    "tugTime": 0.6,
    "tugMul": 1.85,
    "safeTension": 0.7,
    "redTension": 0.86,
    "redBreak": 1.8,
    "slackTension": 0.08,
    "slackMul": 0.7,
    "redReelMul": 0.6,
    "feverCombo": 3,
    "feverRare": 1.9,
    "bigSize": 0.88,
    "bigMul": 1.5,
    "firstBonus": 80
  };

  var RARITY = {
    "common": { "name": "일반", "w": 100, "gold": 24, "pull": 0.95, "rank": 0, "color": "#7fa6b8" },
    "uncommon": { "name": "고급", "w": 40, "gold": 52, "pull": 1.08, "rank": 1, "color": "#4fa8c4" },
    "rare": { "name": "희귀", "w": 15, "gold": 140, "pull": 1.22, "rank": 2, "color": "#b07cd8" },
    "legend": { "name": "전설", "w": 5.5, "gold": 340, "pull": 1.4, "rank": 3, "color": "#e8a63a" }
  };

  var ZONES = [
    {
      "id": "lake", "name": "잔잔한 호수", "tag": "입문", "pull": 1.0, "distMul": 1.0, "waitMul": 1.0,
      "unlockGold": 0, "unlockCatch": 0, "mood": "새벽 안개가 걷히는 호숫가",
      "sky": ["#cdeeff", "#f5fcff"], "skyLine": "#a6ddf7", "sea": ["#6cd0d8", "#34a7bc", "#1c7d97"],
      "accent": "#4fae7a", "deep": "#16657d", "glow": "#f0ffff", "distant": "hills", "dark": false
    },
    {
      "id": "reef", "name": "맑은 산호초 바다", "tag": "초급", "pull": 1.1, "distMul": 1.05, "waitMul": 1.05,
      "unlockGold": 300, "unlockCatch": 6, "mood": "햇살이 비치는 산호 정원",
      "sky": ["#c6effd", "#fdf4dc"], "skyLine": "#9fdffa", "sea": ["#59e2e6", "#1fb2c8", "#0d7f9c"],
      "accent": "#ff8d6d", "deep": "#0b6f8a", "glow": "#ffffff", "distant": "palm", "dark": false
    },
    {
      "id": "open", "name": "안개 낀 외해", "tag": "중급", "pull": 1.22, "distMul": 1.1, "waitMul": 1.12,
      "unlockGold": 900, "unlockCatch": 15, "mood": "물안개 너머 큰 물고기",
      "sky": ["#e6eef4", "#f4f8fa"], "skyLine": "#cfdfe8", "sea": ["#8bb7c4", "#51829a", "#2f5d72"],
      "accent": "#7f93a6", "deep": "#274d60", "glow": "#f2fbff", "distant": "islands", "dark": false
    },
    {
      "id": "deep", "name": "미지의 심해", "tag": "고급", "pull": 1.35, "distMul": 1.16, "waitMul": 1.2,
      "unlockGold": 2400, "unlockCatch": 26, "mood": "빛이 닿지 않는 심연",
      "sky": ["#2a4f6b", "#4c88a8"], "skyLine": "#5fb8cc", "sea": ["#1f6382", "#134560", "#071d2d"],
      "accent": "#5ff0d0", "deep": "#061826", "glow": "#9ffff0", "distant": "ridges", "dark": true
    }
  ];

  /* 어종 28종 — 어장별 7종 (일반 3 · 고급 2 · 희귀 1 · 전설 1) */
  var SPECIES = [
    { "id": "carp", "name": "붕어", "zone": "lake", "rarity": "common", "shape": "round", "min": 18, "max": 34, "body": "#bda471", "belly": "#ece0c2", "fin": "#93794a" },
    { "id": "minnow", "name": "피라미", "zone": "lake", "rarity": "common", "shape": "long", "min": 8, "max": 15, "body": "#a2cbc9", "belly": "#e6f4ec", "fin": "#6ea3a8" },
    { "id": "koi", "name": "잉어", "zone": "lake", "rarity": "common", "shape": "long", "min": 40, "max": 72, "body": "#cdb488", "belly": "#f2e8ce", "fin": "#a48d58" },
    { "id": "trout", "name": "무지개송어", "zone": "lake", "rarity": "uncommon", "shape": "long", "min": 32, "max": 58, "body": "#b2cda4", "belly": "#f8ecdc", "fin": "#d98a7a" },
    { "id": "catfish", "name": "메기", "zone": "lake", "rarity": "uncommon", "shape": "cat", "min": 45, "max": 82, "body": "#7d8568", "belly": "#d5dbbd", "fin": "#5b644c" },
    { "id": "goldcarp", "name": "황금잉어", "zone": "lake", "rarity": "rare", "shape": "long", "min": 55, "max": 95, "body": "#f3c73f", "belly": "#ffeeb2", "fin": "#d99f1c" },
    { "id": "lakeking", "name": "호수의 주인", "zone": "lake", "rarity": "legend", "shape": "long", "min": 110, "max": 165, "body": "#4f6d59", "belly": "#bccdab", "fin": "#38503f" },

    { "id": "jack", "name": "전갱이", "zone": "reef", "rarity": "common", "shape": "long", "min": 20, "max": 34, "body": "#a3c8db", "belly": "#f2f9fa", "fin": "#5e91aa" },
    { "id": "snapper", "name": "참돔", "zone": "reef", "rarity": "common", "shape": "round", "min": 35, "max": 62, "body": "#e2735f", "belly": "#f9dcca", "fin": "#c04f45" },
    { "id": "scorpion", "name": "쏨뱅이", "zone": "reef", "rarity": "common", "shape": "round", "min": 18, "max": 30, "body": "#b8513f", "belly": "#f2d6c6", "fin": "#8a3527" },
    { "id": "striped", "name": "줄돔", "zone": "reef", "rarity": "uncommon", "shape": "long", "min": 28, "max": 46, "body": "#dde3cd", "belly": "#f8f9ec", "fin": "#98a37d" },
    { "id": "manta", "name": "만타가오리", "zone": "reef", "rarity": "uncommon", "shape": "ray", "min": 120, "max": 220, "body": "#617385", "belly": "#e2ebf1", "fin": "#445565" },
    { "id": "tuna", "name": "참다랑어", "zone": "reef", "rarity": "rare", "shape": "tuna", "min": 130, "max": 260, "body": "#4d7191", "belly": "#e1ebf2", "fin": "#2f4d67" },
    { "id": "marlin", "name": "청새치", "zone": "reef", "rarity": "legend", "shape": "marlin", "min": 250, "max": 420, "body": "#316494", "belly": "#d3e6f2", "fin": "#204769" },

    { "id": "hairtail", "name": "갈치", "zone": "open", "rarity": "common", "shape": "eel", "min": 60, "max": 110, "body": "#cfd9e6", "belly": "#f6f9fd", "fin": "#9aa9bd" },
    { "id": "mackerel", "name": "고등어", "zone": "open", "rarity": "common", "shape": "long", "min": 32, "max": 48, "body": "#5182a2", "belly": "#e7f0f6", "fin": "#2f5c78" },
    { "id": "spanish", "name": "삼치", "zone": "open", "rarity": "uncommon", "shape": "long", "min": 55, "max": 95, "body": "#6d8c9e", "belly": "#f0f6f8", "fin": "#455f70" },
    { "id": "cod", "name": "대구", "zone": "open", "rarity": "uncommon", "shape": "long", "min": 50, "max": 90, "body": "#b7baa1", "belly": "#f0f2df", "fin": "#8a8d72" },
    { "id": "greatwhite", "name": "백상아리", "zone": "open", "rarity": "rare", "shape": "shark", "min": 300, "max": 520, "body": "#81909b", "belly": "#f0f4f6", "fin": "#57646e" },
    { "id": "sunfish", "name": "개복치", "zone": "open", "rarity": "common", "shape": "round", "min": 150, "max": 300, "body": "#acb9bf", "belly": "#eaf0f3", "fin": "#7d8b92" },
    { "id": "giantsquid", "name": "대왕오징어", "zone": "open", "rarity": "legend", "shape": "squid", "min": 500, "max": 900, "body": "#cb716c", "belly": "#f2cdc4", "fin": "#9a4a48" },

    { "id": "angler", "name": "심해 아귀", "zone": "deep", "rarity": "common", "shape": "angler", "min": 40, "max": 90, "body": "#4b4254", "belly": "#bdadbc", "fin": "#2f2a3a" },
    { "id": "lantern", "name": "랜턴피시", "zone": "deep", "rarity": "common", "shape": "long", "min": 12, "max": 34, "body": "#3f4b5e", "belly": "#d3e3f2", "fin": "#2a3344" },
    { "id": "abysseel", "name": "심해 뱀장어", "zone": "deep", "rarity": "common", "shape": "eel", "min": 90, "max": 160, "body": "#3f5c54", "belly": "#bbcfe2", "fin": "#273c36" },
    { "id": "deepsquid", "name": "심해 오징어", "zone": "deep", "rarity": "uncommon", "shape": "squid", "min": 60, "max": 120, "body": "#8f607b", "belly": "#e8c6d6", "fin": "#603d52" },
    { "id": "goblin", "name": "고블린상어", "zone": "deep", "rarity": "rare", "shape": "shark", "min": 180, "max": 320, "body": "#8d6c61", "belly": "#e2cfc2", "fin": "#5f463e" },
    { "id": "kraken", "name": "크라켄 베이비", "zone": "deep", "rarity": "uncommon", "shape": "squid", "min": 220, "max": 400, "body": "#a45a6d", "belly": "#f0c4cf", "fin": "#74394a" },
    { "id": "seadragon", "name": "심해룡", "zone": "deep", "rarity": "legend", "shape": "dragon", "min": 600, "max": 1200, "body": "#3f7f8f", "belly": "#b9f4e6", "fin": "#2a5b68" }
  ];

  var UPGRADES = {
    "rod": { "id": "rod", "name": "낚싯대", "desc": "당기는 힘 · 릴 속도", "tiers": [34, 41, 48, 56], "cost": [160, 480, 1200], "max": 3 },
    "reel": { "id": "reel", "name": "릴", "desc": "텐션 안정 · 줄 강도", "tiers": [1, 0.9, 0.8, 0.72], "cost": [200, 560, 1350], "max": 3 },
    "bait": { "id": "bait", "name": "미끼", "desc": "희귀·전설 확률", "tiers": [1, 1.35, 1.8, 2.4], "cost": [180, 520, 1300], "max": 3 }
  };
  var REEL_BREAK = [0, 0.25, 0.45, 0.7];

  function zoneIndex(id) {
    for (var i = 0; i < ZONES.length; i++) {
      if (ZONES[i].id === id) return i;
    }
    return -1;
  }

  function zone(id) {
    var i = zoneIndex(id);
    return ZONES[i < 0 ? 0 : i];
  }

  function species(id) {
    for (var i = 0; i < SPECIES.length; i++) {
      if (SPECIES[i].id === id) return SPECIES[i];
    }
    return null;
  }

  function zoneSpecies(zid) {
    var out = [];
    for (var i = 0; i < SPECIES.length; i++) {
      if (SPECIES[i].zone === zid) out.push(SPECIES[i]);
    }
    return out;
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

  function jsRound(x) {
    return Math.floor(x + 0.5);
  }

  function clamp(x, a, b) {
    return x < a ? a : (x > b ? b : x);
  }

  /* --- 저장 데이터 ------------------------------------------------------ */
  function newSave() {
    return {
      "v": 1,
      "gold": 0,
      "catches": 0,
      "plays": 0,
      "combo": 0,
      "bestCombo": 0,
      "dex": {},
      "up": { "rod": 0, "reel": 0, "bait": 0 },
      "zones": { "lake": true },
      "zone": "lake",
      "muted": false
    };
  }

  function num(x, def) {
    return (typeof x === "number" && isFinite(x)) ? x : def;
  }

  function sanitizeSave(raw) {
    var s = newSave();
    if (!raw || typeof raw !== "object") return s;
    s.gold = Math.max(0, jsRound(num(raw.gold, 0)));
    s.catches = Math.max(0, jsRound(num(raw.catches, 0)));
    s.plays = Math.max(0, jsRound(num(raw.plays, 0)));
    s.combo = Math.max(0, jsRound(num(raw.combo, 0)));
    s.bestCombo = Math.max(0, jsRound(num(raw.bestCombo, 0)));
    var up = raw.up || {};
    for (var k in UPGRADES) {
      var v = jsRound(num(up[k], 0));
      s.up[k] = clamp(v, 0, UPGRADES[k].max);
    }
    s.zones = { "lake": true };
    var zs = raw.zones || {};
    for (var i = 1; i < ZONES.length; i++) {
      if (zs[ZONES[i].id] === true) s.zones[ZONES[i].id] = true;
      else if (s.catches >= ZONES[i].unlockCatch) s.zones[ZONES[i].id] = true;
    }
    if (typeof raw.zone === "string" && s.zones[raw.zone]) s.zone = raw.zone;
    s.muted = raw.muted === true;
    var dex = raw.dex || {};
    for (var id in dex) {
      var sp = species(id);
      var e = dex[id];
      if (!sp || !e || typeof e !== "object") continue;
      var n = Math.max(0, jsRound(num(e.n, 0)));
      var best = num(e.best, 0);
      if (n <= 0 || best <= 0) continue;
      s.dex[id] = { "n": n, "best": clamp(best, 0, sp.max) };
    }
    return s;
  }

  function dexCount(save) {
    var n = 0;
    for (var id in save.dex) {
      if (save.dex[id]) n += 1;
    }
    return n;
  }

  function zoneCount(save, zid) {
    var list = zoneSpecies(zid), n = 0;
    for (var i = 0; i < list.length; i++) {
      if (save.dex[list[i].id]) n += 1;
    }
    return n;
  }

  function zoneUnlocked(save, zid) {
    return save.zones[zid] === true;
  }

  function unlockInfo(save, zid) {
    var z = zone(zid);
    var i = zoneIndex(zid);
    if (i <= 0) return { "id": zid, "cost": 0, "catch": 0, "unlocked": true, "affordable": true };
    return {
      "id": zid,
      "cost": z.unlockGold,
      "catch": z.unlockCatch,
      "unlocked": zoneUnlocked(save, zid),
      "affordable": save.gold >= z.unlockGold,
      "catchNow": save.catches
    };
  }

  function unlockZone(save, zid) {
    var info = unlockInfo(save, zid);
    if (info.unlocked || !info.affordable) return false;
    save.gold -= info.cost;
    save.zones[zid] = true;
    return true;
  }

  function autoUnlock(save) {
    var out = [];
    for (var i = 1; i < ZONES.length; i++) {
      var z = ZONES[i];
      if (!save.zones[z.id] && save.catches >= z.unlockCatch) {
        save.zones[z.id] = true;
        out.push(z.id);
      }
    }
    return out;
  }

  function upgradeInfo(save, key) {
    var u = UPGRADES[key];
    if (!u) return null;
    var tier = save.up[key] | 0;
    var maxed = tier >= u.max;
    return {
      "key": key, "name": u.name, "desc": u.desc, "tier": tier, "max": u.max,
      "cost": maxed ? 0 : u.cost[tier],
      "maxed": maxed,
      "affordable": !maxed && save.gold >= u.cost[tier],
      "value": u.tiers[tier],
      "next": maxed ? u.tiers[tier] : u.tiers[tier + 1]
    };
  }

  function buy(save, key) {
    var info = upgradeInfo(save, key);
    if (!info || info.maxed || !info.affordable) return false;
    save.gold -= info.cost;
    save.up[key] = info.tier + 1;
    return true;
  }

  /* --- 한 판(런) -------------------------------------------------------- */
  function newRun(save, zid, seed) {
    var zi = zoneIndex(zid);
    if (zi < 0) zi = 0;
    var combo = save.combo | 0;
    return {
      "zone": zi,
      "phase": "idle",
      "time": 0,
      "rng": (seed >>> 0),
      "tension": 0,
      "redTimer": 0,
      "dist": 0,
      "distMax": 0,
      "hold": false,
      "fish": null,
      "castT": 0,
      "waitT": 0,
      "biteT": 0,
      "biteAt": 0,
      "nibbles": 0,
      "nextNibble": 0,
      "nibbleGap": 0,
      "tugT": 0,
      "tugging": false,
      "tugs": 0,
      "reeled": 0,
      "combo": combo,
      "fever": combo >= T.feverCombo,
      "tutorial": (save.catches | 0) === 0,
      "rodPower": UPGRADES.rod.tiers[save.up.rod | 0],
      "tensMul": UPGRADES.reel.tiers[save.up.reel | 0],
      "baitMul": UPGRADES.bait.tiers[save.up.bait | 0],
      "breakAt": T.redBreak + REEL_BREAK[save.up.reel | 0],
      "casts": 0,
      "caught": 0,
      "land": null,
      "reason": "",
      "settled": false
    };
  }

  function pickFish(run, tut) {
    var z = ZONES[run.zone];
    var i, sp, w, total = 0, list = [];
    if (tut) {
      nextRng(run);
      sp = SPECIES[0];
      return { "idx": 0, "spec": sp, "pull": 0.62 };
    }
    for (i = 0; i < SPECIES.length; i++) {
      sp = SPECIES[i];
      if (sp.zone !== z.id) continue;
      w = RARITY[sp.rarity].w;
      if (sp.rarity === "rare" || sp.rarity === "legend") {
        w = w * run.baitMul;
        if (run.fever) w = w * T.feverRare;
      }
      list.push([i, w]);
      total += w;
    }
    var r = nextRng(run) * total;
    var acc = 0, chosen = list[list.length - 1][0];
    for (i = 0; i < list.length; i++) {
      acc += list[i][1];
      if (r < acc) { chosen = list[i][0]; break; }
    }
    sp = SPECIES[chosen];
    return { "idx": chosen, "spec": sp, "pull": RARITY[sp.rarity].pull * z.pull };
  }

  function cast(run) {
    if (run.phase !== "idle") return false;
    run.casts += 1;
    var tut = run.tutorial && run.caught === 0;
    var pick = pickFish(run, tut);
    var sp = pick.spec;
    var ratio = 0.22 + 0.78 * nextRng(run);
    if (tut) ratio = 0.55;
    var size = jsRound((sp.min + (sp.max - sp.min) * ratio) * 10) / 10;
    var waitDur = tut ? 1.25
      : (T.waitMin + (T.waitMax - T.waitMin) * nextRng(run)) * ZONES[run.zone].waitMul;
    var nib = T.nibbleMin + (T.nibbleMax - T.nibbleMin) * nextRng(run);
    var tug = T.tugMin + (T.tugMax - T.tugMin) * nextRng(run);
    run.fish = {
      "id": sp.id, "name": sp.name, "rarity": sp.rarity, "shape": sp.shape,
      "size": size, "ratio": ratio, "pull": pick.pull,
      "tutorial": tut, "base": RARITY[sp.rarity].gold
    };
    run.distMax = (tut ? (48 + 22 * ratio) : (66 + 52 * ratio)) * ZONES[run.zone].distMul;
    run.dist = run.distMax;
    run.phase = "cast";
    run.castT = 0;
    run.waitT = 0;
    run.biteT = 0;
    run.biteAt = waitDur;
    run.nibbles = 0;
    run.nibbleGap = nib;
    run.nextNibble = nib;
    run.tugT = tug;
    run.tugging = false;
    run.tension = 0;
    run.redTimer = 0;
    run.hold = false;
    run.reeled = 0;
    run.tugs = 0;
    run.land = null;
    run.reason = "";
    run.settled = false;
    return true;
  }

  function fail(run, why) {
    run.phase = "fail";
    run.reason = why;
    run.hold = false;
    run.combo = 0;
    run.fever = false;
  }

  function land(run) {
    var f = run.fish;
    var ratio = f.ratio;
    var gold = jsRound(f.base * (0.85 + 0.45 * ratio));
    var big = ratio >= T.bigSize;
    if (big) gold = jsRound(gold * T.bigMul);
    run.phase = "land";
    run.hold = false;
    run.land = {
      "id": f.id, "name": f.name, "rarity": f.rarity, "shape": f.shape,
      "size": f.size, "ratio": ratio, "gold": gold, "big": big,
      "first": false, "gain": gold, "tutorial": f.tutorial
    };
    run.combo += 1;
    run.caught += 1;
    run.tutorial = false;
  }

  function stepReel(run) {
    var dt = T.dt;
    var f = run.fish;
    run.tugT -= dt;
    if (run.tugging) {
      if (run.tugT <= 0) {
        run.tugging = false;
        run.tugT = T.tugMin + (T.tugMax - T.tugMin) * nextRng(run);
      }
    } else if (run.tugT <= 0) {
      run.tugging = true;
      run.tugT = T.tugTime;
      run.tugs += 1;
    }
    if (run.hold) {
      var mul = run.tensMul;
      if (run.tugging) mul = mul * T.tugMul;
      run.tension += T.tensionRise * f.pull * mul * dt;
      var speed = run.rodPower;
      if (run.tension >= T.redTension) speed = speed * T.redReelMul;
      else if (run.tension < T.slackTension) speed = speed * T.slackMul;
      run.dist -= speed * dt;
      run.reeled += speed * dt;
    } else {
      run.tension -= T.tensionFall * dt;
      run.dist += T.escape * dt;
      if (run.dist > run.distMax) run.dist = run.distMax;
    }
    run.tension = clamp(run.tension, 0, 1);
    if (run.tension >= T.redTension) run.redTimer += dt;
    else {
      run.redTimer -= dt * 1.5;
      if (run.redTimer < 0) run.redTimer = 0;
    }
    if (run.redTimer >= run.breakAt) {
      fail(run, "line");
      return;
    }
    if (run.dist <= 0) {
      run.dist = 0;
      land(run);
    }
  }

  function step(run) {
    var dt = T.dt;
    run.time += dt;
    if (run.phase === "cast") {
      run.castT += dt;
      if (run.castT >= T.castTime) {
        run.castT = T.castTime;
        run.phase = "wait";
      }
      return;
    }
    if (run.phase === "wait") {
      run.waitT += dt;
      var guard = 0;
      while (run.waitT >= run.nextNibble && run.nextNibble < run.biteAt - 0.05 && guard < 20) {
        run.nibbles += 1;
        var g = run.nibbleGap * (0.85 + 0.3 * nextRng(run));
        run.nextNibble += g;
        guard += 1;
      }
      if (run.waitT >= run.biteAt) {
        run.phase = "bite";
        run.biteT = run.fish.tutorial ? T.tutorialWindow : T.biteWindow;
      }
      return;
    }
    if (run.phase === "bite") {
      run.biteT -= dt;
      if (run.biteT <= 0) {
        run.biteT = 0;
        fail(run, "miss");
      }
      return;
    }
    if (run.phase === "reel") {
      stepReel(run);
      return;
    }
  }

  function tap(run) {
    if (run.phase === "idle") return cast(run);
    if (run.phase === "wait") {
      if (run.waitT > 0.12) {
        fail(run, "early");
        return true;
      }
      return false;
    }
    if (run.phase === "bite") {
      run.phase = "reel";
      run.biteT = 0;
      run.tension = 0.18;
      run.redTimer = 0;
      run.hold = false;
      run.reeled = 0;
      run.tugs = 0;
      run.tugging = false;
      if (run.tugT <= 0) run.tugT = T.tugMin;
      return true;
    }
    return false;
  }

  function setHold(run, v) {
    if (run.phase === "reel") run.hold = !!v;
  }

  function settleLand(save, run) {
    if (run.phase !== "land" || !run.land || run.settled) return null;
    run.settled = true;
    var L = run.land;
    var sp = species(L.id);
    var first = !save.dex[L.id];
    var gain = L.gold + (first ? T.firstBonus : 0);
    L.first = first;
    L.gain = gain;
    save.gold += gain;
    save.catches += 1;
    save.combo = run.combo;
    if (save.combo > save.bestCombo) save.bestCombo = save.combo;
    var e = save.dex[L.id];
    if (!e) save.dex[L.id] = { "n": 1, "best": L.size };
    else {
      e.n += 1;
      if (L.size > e.best) e.best = L.size;
    }
    if (sp && save.dex[L.id].best > sp.max) save.dex[L.id].best = sp.max;
    save.zone = ZONES[run.zone].id;
    var opened = autoUnlock(save);
    L.opened = opened;
    return L;
  }

  function settleFail(save, run) {
    if (run.phase !== "fail") return false;
    save.combo = 0;
    return true;
  }

  /* --- 검증용 스냅샷 (tools/model.py snapshot 과 동일) ------------------ */
  function snapshot(run) {
    return {
      "time": run.time,
      "phase": run.phase,
      "zone": run.zone,
      "rng": run.rng,
      "tension": run.tension,
      "redTimer": run.redTimer,
      "dist": run.dist,
      "distMax": run.distMax,
      "hold": run.hold,
      "castT": run.castT,
      "waitT": run.waitT,
      "biteT": run.biteT,
      "biteAt": run.biteAt,
      "nibbles": run.nibbles,
      "nextNibble": run.nextNibble,
      "tugT": run.tugT,
      "tugging": run.tugging,
      "tugs": run.tugs,
      "reeled": run.reeled,
      "combo": run.combo,
      "fever": run.fever,
      "tutorial": run.tutorial,
      "casts": run.casts,
      "caught": run.caught,
      "reason": run.reason,
      "fish": run.fish === null ? null : {
        "id": run.fish.id, "size": run.fish.size, "ratio": run.fish.ratio,
        "pull": run.fish.pull, "base": run.fish.base
      },
      "land": run.land === null ? null : {
        "id": run.land.id, "size": run.land.size, "gold": run.land.gold,
        "big": run.land.big, "gain": run.land.gain, "first": run.land.first
      }
    };
  }

  var API = {
    "TUNING": T,
    "RARITY": RARITY,
    "ZONES": ZONES,
    "SPECIES": SPECIES,
    "UPGRADES": UPGRADES,
    "REEL_BREAK": REEL_BREAK,
    "zone": zone,
    "zoneIndex": zoneIndex,
    "zoneSpecies": zoneSpecies,
    "species": species,
    "newSave": newSave,
    "sanitizeSave": sanitizeSave,
    "dexCount": dexCount,
    "zoneCount": zoneCount,
    "zoneUnlocked": zoneUnlocked,
    "unlockInfo": unlockInfo,
    "unlockZone": unlockZone,
    "autoUnlock": autoUnlock,
    "upgradeInfo": upgradeInfo,
    "buy": buy,
    "newRun": newRun,
    "cast": cast,
    "step": step,
    "tap": tap,
    "setHold": setHold,
    "settleLand": settleLand,
    "settleFail": settleFail,
    "nextRng": nextRng,
    "jsRound": jsRound,
    "snapshot": snapshot
  };

  global.FishingCore = API;
})(typeof window !== "undefined" ? window : globalThis);
