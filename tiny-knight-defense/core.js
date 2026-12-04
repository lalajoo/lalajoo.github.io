/* =========================================================================
   꼬마 기사단 디펜스 · TINY KNIGHT MERGE — core.js
   순수 규칙 엔진. 렌더링·입력·사운드 없음. 같은 입력이면 같은 결과(결정적).
   game.js 가 이 엔진을 60분의 1초 스텝으로 돌린다.
   tools/model.py 는 이 파일의 파이썬 재현이며 verify_game.py 가 둘을 비교한다.
   ========================================================================= */
"use strict";

var TUNING = {
  "step": 0.016666666666666666,
  "cells": 9,
  "summonCost": 10,
  "types": ["knight", "archer", "mage"],
  "maxStar": 5,
  "starMul": [1, 2.3, 5.3, 12.4, 29],
  "unit": {
    "knight": {"dmg": 9, "cd": 0.9, "range": 22, "splash": 16},
    "archer": {"dmg": 5, "cd": 0.55, "range": 96, "splash": 0},
    "mage": {"dmg": 7, "cd": 1.3, "range": 62, "splash": 18, "slow": 0.45, "slowT": 2}
  },
  "enemy": {
    "slime": {"hp": 14, "spd": 7.5, "dmg": 6, "gold": 2},
    "goblin": {"hp": 26, "spd": 9.5, "dmg": 8, "gold": 3},
    "orc": {"hp": 62, "spd": 6, "dmg": 15, "gold": 5},
    "boss": {"hp": 340, "spd": 4.2, "dmg": 40, "gold": 25}
  },
  "stageWaves": [5, 7, 8, 10, 12],
  "wallBase": 100,
  "wallPerLv": 45,
  "wallMaxLv": 6,
  "powerPerLv": 0.09,
  "powerMaxLv": 8,
  "summonMaxLv": 5,
  "summonCostGems": [3, 7, 12, 18, 26],
  "wallCost": [30, 60, 95, 140, 195, 260],
  "powerCost": [40, 70, 110, 160, 220, 290, 370, 460],
  "starChance": [
    [[1, 1]],
    [[1, 0.85], [2, 0.15]],
    [[1, 0.72], [2, 0.25], [3, 0.03]],
    [[1, 0.6], [2, 0.33], [3, 0.07]],
    [[1, 0.48], [2, 0.4], [3, 0.12]],
    [[1, 0.35], [2, 0.45], [3, 0.2]]
  ],
  "startGold": 30,
  "prepTime": 5,
  "firstPrep": 8,
  "shotSpeed": {"archer": 132, "mage": 80}
};

var STAGES = [
  {"name": "초원 전초기지", "sub": "풀잎 언덕의 첫 방어선", "waves": 5, "theme": "meadow", "unlock": null},
  {"name": "숲속 관문", "sub": "이끼 낀 고목의 길목", "waves": 7, "theme": "forest", "unlock": null},
  {"name": "사막 요새", "sub": "모래바람 부는 성벽", "waves": 8, "theme": "desert", "unlock": null},
  {"name": "얼음 성채", "sub": "서리 내린 회랑", "waves": 10, "theme": "ice", "unlock": null},
  {"name": "마왕성 앞", "sub": "핏빛 하늘 마지막 문", "waves": 12, "theme": "dark", "unlock": null}
];

var TKD = (function () {
  var U32 = 4294967296;

  /* ---------------------------------------------------------------- 난수 */
  function nextRng(s) {
    var a = (s.rng + 0x6D2B79F5) >>> 0;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) >>> 0;
    var out = (t ^ (t >>> 14)) >>> 0;
    s.rng = a;
    return out / U32;
  }

  /* ---------------------------------------------------------------- 저장 */
  function newSave() {
    return {
      v: 1, unlocked: 1, cleared: [false, false, false, false, false],
      crowns: 0, gems: 0, up: {summon: 0, wall: 0, power: 0},
      muted: false, speed2: false, best: {endless: 0}
    };
  }

  function clampInt(v, lo, hi, dflt) {
    if (typeof v !== "number" || !isFinite(v)) return dflt;
    v = Math.floor(v);
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
  }

  function loadSave(raw) {
    var s = newSave();
    var o = raw;
    if (typeof raw === "string") { try { o = JSON.parse(raw); } catch (e) { o = null; } }
    if (!o || typeof o !== "object") return s;
    s.unlocked = clampInt(o.unlocked, 1, 5, 1);
    if (Array.isArray(o.cleared)) {
      for (var i = 0; i < 5; i++) s.cleared[i] = !!o.cleared[i];
    }
    s.crowns = clampInt(o.crowns, 0, 9999999, 0);
    s.gems = clampInt(o.gems, 0, 9999999, 0);
    s.muted = !!o.muted;
    s.speed2 = !!o.speed2;
    if (o.up && typeof o.up === "object") {
      s.up.summon = clampInt(o.up.summon, 0, TUNING.summonMaxLv, 0);
      s.up.wall = clampInt(o.up.wall, 0, TUNING.wallMaxLv, 0);
      s.up.power = clampInt(o.up.power, 0, TUNING.powerMaxLv, 0);
    }
    if (o.best && typeof o.best === "object") {
      s.best.endless = clampInt(o.best.endless, 0, 99999, 0);
    }
    return s;
  }

  /* ------------------------------------------------------------ 파생 수치 */
  function wallMax(up) { return TUNING.wallBase + TUNING.wallPerLv * up.wall; }
  function powerMul(up) { return 1 + TUNING.powerPerLv * up.power; }
  function unitDmg(type, star, up) {
    return TUNING.unit[type].dmg * TUNING.starMul[star - 1] * powerMul(up);
  }
  function unitPos(idx) {
    return {x: 18 + (idx % 3) * 32, y: 100};
  }

  /* ------------------------------------------------------------ 런 생성 */
  function newRun(save, stage, mode, seed) {
    var up = {summon: save.up.summon, wall: save.up.wall, power: save.up.power};
    var wm = wallMax(up);
    var sd = seed === undefined || seed === null ? 20261204 : (seed >>> 0);
    var st = stage || 1;
    var startGold = mode === "endless" ? TUNING.startGold : TUNING.startGold + (st - 1) * 12;
    return {
      mode: mode === "endless" ? "endless" : "stage",
      stage: st,
      wave: 0, nextWave: 1,
      phase: "prep", prepT: TUNING.firstPrep, time: 0, waveT: 0,
      wall: wm, wallMax: wm, gold: startGold,
      board: [null, null, null, null, null, null, null, null, null],
      enemies: [], shots: [], queue: [],
      kills: 0, leaked: 0, crowns: 0, gems: 0, sfxq: [],
      up: up, speed: 1, settled: false, isBoss: false, lastClear: null,
      seed: sd, rng: sd, uid: 1
    };
  }

  /* ------------------------------------------------------------ 소환·합체 */
  function emptyCells(s) {
    var out = [];
    for (var i = 0; i < TUNING.cells; i++) if (!s.board[i]) out.push(i);
    return out;
  }

  function summon(s) {
    if (s.gold < TUNING.summonCost) return {ok: false, reason: "gold"};
    var empties = emptyCells(s);
    if (empties.length === 0) return {ok: false, reason: "full"};
    var ti = Math.floor(nextRng(s) * TUNING.types.length);
    if (ti >= TUNING.types.length) ti = TUNING.types.length - 1;
    var type = TUNING.types[ti];
    var r = nextRng(s);
    var table = TUNING.starChance[s.up.summon];
    var star = table[table.length - 1][0];
    var acc = 0;
    for (var k = 0; k < table.length; k++) {
      acc = acc + table[k][1];
      if (r < acc) { star = table[k][0]; break; }
    }
    var ci = Math.floor(nextRng(s) * empties.length);
    if (ci >= empties.length) ci = empties.length - 1;
    var idx = empties[ci];
    s.gold = s.gold - TUNING.summonCost;
    s.board[idx] = {t: type, s: star, cd: 0};
    return {ok: true, idx: idx, type: type, star: star};
  }

  function place(s, from, to) {
    if (from === to) return "none";
    if (from < 0 || from > 8 || to < 0 || to > 8) return "none";
    var a = s.board[from];
    if (!a) return "none";
    var b = s.board[to];
    if (!b) {
      s.board[to] = a;
      s.board[from] = null;
      return "move";
    }
    if (a.t === b.t && a.s === b.s && a.s < TUNING.maxStar) {
      b.s = b.s + 1;
      b.cd = 0;
      s.board[from] = null;
      return "merge";
    }
    s.board[to] = a;
    s.board[from] = b;
    return "swap";
  }

  function dismiss(s, idx) {
    var u = s.board[idx];
    if (!u) return 0;
    var g = 4 * u.s;
    s.board[idx] = null;
    s.gold = s.gold + g;
    return g;
  }

  /* ------------------------------------------------------------ 웨이브 설계 */
  function stageKinds(mode, stage, wave) {
    if (mode === "endless") {
      if (wave < 3) return ["slime"];
      if (wave < 6) return ["slime", "goblin"];
      if (wave < 10) return ["goblin", "slime", "orc"];
      return ["orc", "goblin", "slime"];
    }
    if (stage <= 1) {
      if (wave <= 3) return ["slime"];
      if (wave <= 4) return ["slime", "goblin"];
      return ["slime", "goblin", "slime"];
    }
    if (stage === 2) {
      if (wave <= 2) return ["slime", "goblin"];
      if (wave <= 5) return ["goblin", "slime"];
      return ["goblin", "slime", "orc"];
    }
    if (stage === 3) {
      if (wave <= 2) return ["goblin", "slime"];
      if (wave <= 5) return ["goblin", "orc"];
      return ["orc", "goblin", "orc"];
    }
    if (stage === 4) {
      if (wave <= 3) return ["goblin", "orc"];
      return ["orc", "goblin", "orc", "goblin"];
    }
    return ["orc", "goblin", "orc"];
  }

  function wavePlan(mode, stage, wave) {
    var eff = mode === "endless" ? 1 + Math.floor((wave - 1) / 4) : stage;
    var boss = mode === "endless" ? (wave % 5 === 0) : (wave === TUNING.stageWaves[stage - 1]);
    var base = 4 + wave * 2 + (stage - 1);
    var count = boss ? Math.max(3, Math.floor(base * 0.55)) : base;
    var gap = boss ? 1.1 : Math.max(0.5, 1.5 - wave * 0.05);
    var kinds = stageKinds(mode, stage, wave);
    var hpMul = (1 + 0.16 * (wave - 1)) * (1 + 0.55 * (eff - 1));
    var spdMul = Math.min(1.8, 1 + 0.02 * (wave - 1));
    var list = [];
    for (var i = 0; i < count; i++) {
      list.push({t: i * gap, k: kinds[i % kinds.length], x: 22 + ((i * 37) % 56)});
    }
    if (boss) list.push({t: count * gap + 0.8, k: "boss", x: 50});
    return {list: list, hpMul: hpMul, spdMul: spdMul, boss: boss};
  }

  function startWave(s) {
    if (s.phase !== "prep") return false;
    var plan = wavePlan(s.mode, s.stage, s.nextWave);
    s.wave = s.nextWave;
    s.nextWave = s.wave + 1;
    s.phase = "fight";
    s.waveT = 0;
    s.prepT = 0;
    s.isBoss = plan.boss;
    s.lastClear = null;
    s.queue = [];
    for (var i = 0; i < plan.list.length; i++) {
      var it = plan.list[i];
      var d = TUNING.enemy[it.k];
      s.queue.push({
        t: it.t, k: it.k, x: it.x,
        hp: d.hp * plan.hpMul, spd: d.spd * plan.spdMul,
        dmg: d.dmg, gold: d.gold
      });
    }
    return true;
  }

  /* ------------------------------------------------------------ 전투 */
  function findEnemy(s, id) {
    for (var i = 0; i < s.enemies.length; i++) if (s.enemies[i].id === id) return s.enemies[i];
    return null;
  }

  function pickTarget(s, idx, range) {
    var p = unitPos(idx);
    var best = null, bestY = -1000000, r2 = range * range;
    for (var i = 0; i < s.enemies.length; i++) {
      var e = s.enemies[i];
      if (e.dead) continue;
      var dx = e.x - p.x, dy = e.y - p.y;
      if (dx * dx + dy * dy > r2) continue;
      if (e.y > bestY) { bestY = e.y; best = e; }
    }
    return best;
  }

  function damage(s, e, amount) {
    if (!e || e.dead) return;
    e.hp = e.hp - amount;
    if (e.hp <= 0) {
      e.hp = 0;
      e.dead = true;
      s.kills = s.kills + 1;
      s.gold = s.gold + e.gold;
      s.sfxq.push(e.k === "boss" ? "boss" : "kill");
      if (e.k === "boss") { s.gems = s.gems + 4; s.crowns = s.crowns + 6; }
    }
  }

  function impact(s, sh, tgt) {
    if (tgt) {
      damage(s, tgt, sh.dmg);
      if (sh.slow > 0) { tgt.slow = sh.slow; tgt.slowT = sh.slowT; }
    }
    if (sh.splash > 0) {
      for (var i = 0; i < s.enemies.length; i++) {
        var e = s.enemies[i];
        if (e.dead || e === tgt) continue;
        var dx = e.x - sh.x, dy = e.y - sh.y;
        if (dx * dx + dy * dy <= sh.splash * sh.splash) {
          damage(s, e, sh.dmg * 0.65);
          if (sh.slow > 0 && !e.dead) { e.slow = sh.slow; e.slowT = sh.slowT; }
        }
      }
    }
  }

  function fire(s, idx, u, def, tgt) {
    var p = unitPos(idx);
    var dmg = def.dmg * TUNING.starMul[u.s - 1] * powerMul(s.up);
    if (u.t === "knight") {
      for (var i = 0; i < s.enemies.length; i++) {
        var e = s.enemies[i];
        if (e.dead) continue;
        var dx = e.x - p.x, dy = e.y - p.y;
        if (dx * dx + dy * dy <= def.range * def.range) damage(s, e, dmg);
      }
      s.sfxq.push("sword");
      return;
    }
    s.shots.push({
      id: s.uid++, t: u.t, x: p.x, y: p.y - 3, lx: tgt.x, ly: tgt.y,
      target: tgt.id, dmg: dmg, splash: def.splash,
      slow: def.slow || 0, slowT: def.slowT || 0,
      spd: TUNING.shotSpeed[u.t], dead: false
    });
    s.sfxq.push(u.t === "mage" ? "magic" : "bow");
  }

  function waveCleared(s) {
    var bonus = 10 + s.wave * 3;
    s.gold = s.gold + bonus;
    s.crowns = s.crowns + 4 + Math.floor(s.wave / 2);
    s.lastClear = {wave: s.wave, bonus: bonus, boss: s.isBoss};
    if (s.mode === "stage" && s.wave >= TUNING.stageWaves[s.stage - 1]) {
      s.phase = "win";
    } else {
      s.phase = "prep";
      s.prepT = TUNING.prepTime;
      s.isBoss = false;
    }
  }

  function tick(s, dt) {
    if (s.phase === "prep") {
      s.time = s.time + dt;
      s.prepT = s.prepT - dt;
      if (s.prepT <= 0) {
        s.prepT = 0;
        startWave(s);
      }
      return;
    }
    if (s.phase !== "fight") return;

    s.time = s.time + dt;
    s.waveT = s.waveT + dt;

    /* 1) 대기열에서 몬스터 등장 */
    while (s.queue.length > 0 && s.queue[0].t <= s.waveT) {
      var q = s.queue.shift();
      s.enemies.push({
        id: s.uid++, k: q.k, x: q.x, y: -4,
        hp: q.hp, hpMax: q.hp, spd: q.spd, dmg: q.dmg, gold: q.gold,
        slow: 0, slowT: 0, dead: false
      });
    }

    /* 2) 몬스터 이동 · 성벽 도달 */
    for (var i = 0; i < s.enemies.length; i++) {
      var e = s.enemies[i];
      if (e.dead) continue;
      var m = 1;
      if (e.slowT > 0) {
        e.slowT = e.slowT - dt;
        if (e.slowT < 0) e.slowT = 0;
        m = 1 - e.slow;
      }
      e.y = e.y + e.spd * m * dt;
      if (e.y >= 100) {
        s.wall = s.wall - e.dmg;
        e.dead = true;
        s.leaked = s.leaked + 1;
        s.sfxq.push("thud");
      }
    }
    if (s.wall <= 0) { s.wall = 0; s.phase = "over"; return; }

    /* 3) 유닛 공격 */
    for (var ci = 0; ci < TUNING.cells; ci++) {
      var u = s.board[ci];
      if (!u) continue;
      var def = TUNING.unit[u.t];
      u.cd = u.cd - dt;
      var guard = 0;
      while (u.cd <= 0 && guard < 4) {
        var tgt = pickTarget(s, ci, def.range);
        if (!tgt) { u.cd = 0; break; }
        fire(s, ci, u, def, tgt);
        u.cd = u.cd + def.cd;
        guard++;
      }
    }

    /* 4) 투사체 */
    for (var si = 0; si < s.shots.length; si++) {
      var sh = s.shots[si];
      if (sh.dead) continue;
      var t2 = findEnemy(s, sh.target);
      var tx = t2 ? t2.x : sh.lx;
      var ty = t2 ? t2.y : sh.ly;
      sh.lx = tx;
      sh.ly = ty;
      var dx = tx - sh.x, dy = ty - sh.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      var mv = sh.spd * dt;
      if (dist <= mv) {
        sh.x = tx; sh.y = ty; sh.dead = true;
        impact(s, sh, t2);
      } else {
        sh.x = sh.x + dx / dist * mv;
        sh.y = sh.y + dy / dist * mv;
      }
    }

    /* 5) 정리 */
    var alive = [];
    for (i = 0; i < s.enemies.length; i++) if (!s.enemies[i].dead) alive.push(s.enemies[i]);
    s.enemies = alive;
    var flying = [];
    for (i = 0; i < s.shots.length; i++) if (!s.shots[i].dead) flying.push(s.shots[i]);
    s.shots = flying;

    /* 6) 웨이브 종료 */
    if (s.queue.length === 0 && s.enemies.length === 0) waveCleared(s);
  }

  /* ------------------------------------------------------------ 정산 */
  function settle(save, s) {
    if (s.settled) return null;
    s.settled = true;
    var res = {crowns: s.crowns, gems: s.gems, win: s.phase === "win", first: false,
               waves: s.wave, stage: s.stage, mode: s.mode};
    save.crowns = save.crowns + s.crowns;
    save.gems = save.gems + s.gems;
    if (s.mode === "stage" && s.phase === "win") {
      if (!save.cleared[s.stage - 1]) {
        save.cleared[s.stage - 1] = true;
        res.first = true;
        var bonus = 15 + s.stage * 6;
        res.firstBonus = bonus;
        save.crowns = save.crowns + bonus;
      }
      if (s.stage < 5 && save.unlocked < s.stage + 1) save.unlocked = s.stage + 1;
    }
    if (s.mode === "endless") {
      var cleared = Math.max(0, s.wave - 1);
      res.waves = cleared;
      if (cleared > save.best.endless) save.best.endless = cleared;
    }
    return res;
  }

  /* ------------------------------------------------------------ 영구 강화 */
  var UPGRADES = {
    summon: {name: "소환 레벨", cur: "gems", max: 5},
    wall: {name: "성벽 체력", cur: "crowns", max: 6},
    power: {name: "유닛 공격력", cur: "crowns", max: 8}
  };

  function upCost(key, lv) {
    if (key === "summon") return {gems: TUNING.summonCostGems[lv]};
    if (key === "wall") return {crowns: TUNING.wallCost[lv]};
    return {crowns: TUNING.powerCost[lv]};
  }

  function buy(save, key) {
    if (!UPGRADES[key]) return false;
    var lv = save.up[key];
    if (lv >= UPGRADES[key].max) return false;
    var c = upCost(key, lv);
    if (c.crowns && save.crowns < c.crowns) return false;
    if (c.gems && save.gems < c.gems) return false;
    if (c.crowns) save.crowns = save.crowns - c.crowns;
    if (c.gems) save.gems = save.gems - c.gems;
    save.up[key] = lv + 1;
    return true;
  }

  /* ------------------------------------------------------------ 스냅샷 */
  function snap(s) {
    var board = [], enemies = [], shots = [];
    for (var i = 0; i < s.board.length; i++) {
      var u = s.board[i];
      board.push(u ? {t: u.t, s: u.s, cd: u.cd} : null);
    }
    for (i = 0; i < s.enemies.length; i++) {
      var e = s.enemies[i];
      enemies.push({id: e.id, k: e.k, x: e.x, y: e.y, hp: e.hp, spd: e.spd, slowT: e.slowT});
    }
    for (i = 0; i < s.shots.length; i++) {
      var sh = s.shots[i];
      shots.push({id: sh.id, t: sh.t, x: sh.x, y: sh.y, target: sh.target, dmg: sh.dmg});
    }
    return {
      phase: s.phase, wave: s.wave, gold: s.gold, wall: s.wall, time: s.time,
      kills: s.kills, leaked: s.leaked, crowns: s.crowns, gems: s.gems,
      rng: s.rng, uid: s.uid, queue: s.queue.length,
      board: board, enemies: enemies, shots: shots
    };
  }

  /* ------------------------------------------------- 테스트용 결정적 시뮬 */
  function sim(cfg) {
    var save = newSave();
    save.unlocked = 5;
    save.cleared = [true, true, true, true, true];
    if (cfg.up) {
      save.up.summon = cfg.up.summon || 0;
      save.up.wall = cfg.up.wall || 0;
      save.up.power = cfg.up.power || 0;
    }
    var s = newRun(save, cfg.stage || 1, cfg.mode || "stage", cfg.seed >>> 0);
    if (cfg.gold !== undefined) s.gold = cfg.gold;
    s.prepT = 1000000;
    var evs = cfg.events || [];
    var evi = 0;
    var snapSet = {};
    for (var i = 0; i < (cfg.snapSteps || []).length; i++) snapSet[cfg.snapSteps[i]] = true;
    var snaps = {};
    var end = cfg.endStep || 900;
    for (var k = 0; k < end; k++) {
      while (evi < evs.length && evs[evi][0] <= k) {
        var ev = evs[evi++];
        if (ev[1] === "summon") summon(s);
        else if (ev[1] === "place") place(s, ev[2], ev[3]);
        else if (ev[1] === "dismiss") dismiss(s, ev[2]);
        else if (ev[1] === "start") startWave(s);
        else if (ev[1] === "gold") s.gold = s.gold + ev[2];
        else if (ev[1] === "set") s.board[ev[2]] = {t: ev[3], s: ev[4], cd: 0};
        else if (ev[1] === "clear") { for (var bi = 0; bi < 9; bi++) s.board[bi] = null; }
      }
      tick(s, TUNING.step);
      if (snapSet[k]) snaps[k] = snap(s);
    }
    return {snaps: snaps, state: snap(s), log: []};
  }

  /* ------------------------------------------------------ 브라우저 자체 점검 */
  function selfCheck() {
    var out = [];
    function t(name, ok, detail) { out.push({name: name, ok: !!ok, detail: detail === undefined ? "" : String(detail)}); }
    var save = newSave();

    var s = newRun(save, 1, "stage", 7);
    t("시작 골드 30", s.gold === 30, s.gold);
    t("시작 성벽 = 기본", s.wall === save.up.wall * TUNING.wallPerLv + TUNING.wallBase, s.wall);
    t("준비 단계로 시작", s.phase === "prep", s.phase);

    var r = summon(s);
    t("소환 성공", r.ok, JSON.stringify(r));
    t("소환에 10골드", s.gold === 20, s.gold);
    t("1성 유닛 배치", s.board[r.idx].s === 1, s.board[r.idx] && s.board[r.idx].s);

    s.gold = 5;
    t("골드 부족 소환 실패", summon(s).reason === "gold");
    s.gold = 500;

    var a = newRun(save, 1, "stage", 11);
    a.board[0] = {t: "knight", s: 1, cd: 0};
    a.board[1] = {t: "knight", s: 1, cd: 0};
    var r1 = place(a, 0, 1);
    t("같은 유닛 합체", r1 === "merge", r1);
    t("합체 후 2성", a.board[1].s === 2, a.board[1].s);
    t("합체 후 빈 칸", a.board[0] === null);
    a.board[0] = {t: "archer", s: 1, cd: 0};
    var r2 = place(a, 0, 2);
    t("빈 칸으로 이동", r2 === "move", r2);
    a.board[0] = {t: "archer", s: 1, cd: 0};
    a.board[2] = {t: "mage", s: 1, cd: 0};
    var r3 = place(a, 0, 2);
    t("다른 유닛은 교환", r3 === "swap", r3);
    a.board[1].s = 5;
    a.board[3] = {t: "knight", s: 5, cd: 0};
    var r4 = place(a, 3, 1);
    t("5성은 더 합체 안 됨", r4 === "swap", r4);
    s = a;
    t("해산 골드", dismiss(s, 3) === 20, 20);

    var b = newRun(save, 1, "stage", 3);
    for (var i = 0; i < 9; i++) b.board[i] = {t: "archer", s: 2, cd: 0};
    t("보드 가득이면 소환 실패", summon(b).reason === "full");

    var c = newRun(save, 1, "stage", 5);
    c.board[0] = {t: "archer", s: 5, cd: 0};
    startWave(c);
    t("웨이브 시작", c.phase === "fight" && c.wave === 1, c.wave);
    var cleared = false;
    for (var k = 0; k < 4000; k++) {
      tick(c, TUNING.step);
      if (c.phase === "prep") { cleared = true; break; }
    }
    t("웨이브 클리어 후 준비", cleared, c.phase);
    t("처치 0보다 큼", c.kills > 0, c.kills);
    t("웨이브 보너스 골드", c.gold > 30 - 10, c.gold);

    var d = newRun(save, 1, "stage", 9);
    startWave(d);
    for (var k2 = 0; k2 < 60 * 90; k2++) tick(d, TUNING.step);
    t("수비 없으면 성벽 붕괴", d.phase === "over", d.phase);
    t("성벽 0", d.wall === 0, d.wall);

    var sv = newSave();
    sv.crowns = 500;
    t("강화 구매", buy(sv, "wall") === true);
    t("왕관 차감", sv.crowns === 500 - TUNING.wallCost[0], sv.crowns);
    t("레벨 상승", sv.up.wall === 1, sv.up.wall);
    sv.up.wall = TUNING.wallMaxLv;
    t("최대 레벨 구매 불가", buy(sv, "wall") === false);

    var run = newRun(sv, 1, "stage", 2);
    startWave(run);
    run.phase = "win";
    var res = settle(sv, run);
    t("정산 반환", !!res && res.win === true);
    t("첫 클리어 표시", res.first === true);
    t("다음 스테이지 해금", sv.unlocked === 2, sv.unlocked);
    t("정산 중복 방지", settle(sv, run) === null);

    var raw = JSON.stringify(sv);
    var back = loadSave(raw);
    t("저장 복구 왕관", back.crowns === sv.crowns, back.crowns);
    t("저장 복구 강화", back.up.wall === sv.up.wall, back.up.wall);
    t("저장 복구 해금", back.unlocked === sv.unlocked, back.unlocked);
    t("깨진 저장은 기본값", loadSave("{not json").crowns === 0);
    return out;
  }

  return {
    TUNING: TUNING, STAGES: STAGES, UPGRADES: UPGRADES,
    nextRng: nextRng, newSave: newSave, loadSave: loadSave,
    wallMax: wallMax, powerMul: powerMul, unitDmg: unitDmg, unitPos: unitPos,
    newRun: newRun, summon: summon, place: place, dismiss: dismiss,
    wavePlan: wavePlan, startWave: startWave, tick: tick, settle: settle,
    upCost: upCost, buy: buy, snap: snap, sim: sim, selfCheck: selfCheck
  };
})();
