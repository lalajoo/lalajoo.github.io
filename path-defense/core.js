/* ===========================================================================
   🏰 오솔길 타워 디펜스 · PATH DEFENSE — core.js
   규칙 엔진: 오솔길 이동, 타워 건설/강화/철거, 웨이브, 스킬, 저장.
   DOM 을 모르는 순수 상태 기계라서 verify_game.py 가 그대로 돌려 검증한다.
   =========================================================================== */
(function (global) {
  'use strict';

  const COLS = 12;
  const ROWS = 20;
  const CELL = 60;
  const WORLD_W = COLS * CELL;
  const WORLD_H = ROWS * CELL;

  /* ---------------------------------------------------------------- 타워 */
  const TOWERS = {
    archer: {
      key: 'archer', name: '궁수 탑', short: '궁수', icon: '🏹', cost: 60,
      range: 152, rate: 1.15, damage: 13, kind: 'single',
      color: '#5fa34c', up: [70, 120],
      desc: '빠른 화살을 한 발씩',
    },
    cannon: {
      key: 'cannon', name: '대포 탑', short: '대포', icon: '💥', cost: 95,
      range: 134, rate: 0.55, damage: 30, kind: 'splash', splash: 54,
      color: '#c4823f', up: [105, 170],
      desc: '주변까지 넓게 폭발',
    },
    mage: {
      key: 'mage', name: '마법사 탑', short: '마법', icon: '✨', cost: 110,
      range: 164, rate: 0.85, damage: 22, kind: 'magic',
      color: '#8a74cf', up: [120, 190],
      desc: '방어력을 무시하는 마법',
    },
    frost: {
      key: 'frost', name: '빙결 탑', short: '빙결', icon: '❄️', cost: 80,
      range: 144, rate: 0.8, damage: 6, kind: 'frost', slow: 0.52, slowTime: 1.9,
      color: '#4fa9cc', up: [90, 150],
      desc: '적의 발을 느리게',
    },
  };
  const TOWER_ORDER = ['archer', 'cannon', 'mage', 'frost'];
  const MAX_LEVEL = 3;
  const SELL_RATE = 0.7;

  /* ---------------------------------------------------------------- 적 */
  const ENEMIES = {
    goblin: { key: 'goblin', name: '고블린', hp: 42, speed: 76, reward: 6, armor: 0, damage: 1, radius: 16 },
    slime: { key: 'slime', name: '슬라임', hp: 80, speed: 54, reward: 8, armor: 0, damage: 1, radius: 17, split: 2, splitType: 'slimelet' },
    slimelet: { key: 'slimelet', name: '꼬마 슬라임', hp: 26, speed: 82, reward: 2, armor: 0, damage: 1, radius: 11 },
    golem: { key: 'golem', name: '골렘', hp: 195, speed: 38, reward: 13, armor: 5, damage: 2, radius: 21 },
    orc: { key: 'orc', name: '오크 두목', hp: 640, speed: 32, reward: 70, armor: 7, damage: 5, radius: 27, boss: true },
  };

  /* ---------------------------------------------------------------- 스킬 */
  const SKILLS = {
    meteor: { key: 'meteor', name: '운석 낙하', icon: '☄️', cooldown: 24, radius: 104, damage: 150 },
    freeze: { key: 'freeze', name: '전체 둔화', icon: '🧊', cooldown: 34, duration: 3.6, factor: 0.42 },
  };

  const GOLD_CAP = 99999;

  /* ---------------------------------------------------------------- 저장 */
  const SAVE_KEY = 'pathdefense.v1';
  const DEFAULT_SAVE = {
    v: 1,
    stars: {},          // { "1": 3, ... }
    best: {},           // { "1": { waves: 8, kills: 55 } }
    medals: 0,
    perm: { wall: 0, might: 0, purse: 0 },
    mute: false,
    endlessBest: 0,
    endlessRuns: 0,
    cleared: 0,
  };

  const PERM = {
    wall: { name: '성문 보강', icon: '🛡️', desc: '성문 HP +4', max: 3, costs: [4, 8, 12] },
    might: { name: '강화 훈련', icon: '⚔️', desc: '타워 공격력 +8%', max: 3, costs: [4, 8, 12] },
    purse: { name: '넉넉한 주머니', icon: '👛', desc: '시작 골드 +25', max: 3, costs: [3, 6, 9] },
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function loadSave(storage) {
    const st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!st) return clone(DEFAULT_SAVE);
    try {
      const raw = st.getItem(SAVE_KEY);
      if (!raw) return clone(DEFAULT_SAVE);
      const s = Object.assign(clone(DEFAULT_SAVE), JSON.parse(raw));
      s.perm = Object.assign({ wall: 0, might: 0, purse: 0 }, s.perm || {});
      s.stars = s.stars || {};
      s.best = s.best || {};
      return s;
    } catch (e) {
      return clone(DEFAULT_SAVE);
    }
  }

  function writeSave(save, storage) {
    const st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!st) return false;
    try { st.setItem(SAVE_KEY, JSON.stringify(save)); return true; } catch (e) { return false; }
  }

  function totalStars(save) {
    return Object.values(save.stars || {}).reduce((a, b) => a + (b || 0), 0);
  }

  function isUnlocked(save, n) {
    if (n <= 1) return true;
    return (save.stars[n - 1] || 0) > 0 || (save.cleared || 0) >= n - 1;
  }

  /* ---------------------------------------------------------------- 지도 */
  function buildPath(stage) {
    const pts = [];
    const c0 = stage.corners[0];
    // 출발은 화면 위에서 살짝 들어온다
    pts.push({ x: c0[0] * CELL + CELL / 2, y: -46 });
    stage.corners.forEach((c, i) => {
      const x = c[0] * CELL + CELL / 2;
      let y = c[1] * CELL + CELL / 2;
      if (i === 0) y = CELL / 2;
      if (i === stage.corners.length - 1) y = WORLD_H - 34;
      pts.push({ x, y });
    });
    const lens = [0];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      lens.push(total);
    }
    return { points: pts, lens, total };
  }

  function pointAt(path, d) {
    if (d <= 0) return { x: path.points[0].x, y: path.points[0].y };
    if (d >= path.total) {
      const p = path.points[path.points.length - 1];
      return { x: p.x, y: p.y };
    }
    for (let i = 1; i < path.points.length; i++) {
      if (d <= path.lens[i]) {
        const a = path.points[i - 1], b = path.points[i];
        const t = (d - path.lens[i - 1]) / (path.lens[i] - path.lens[i - 1] || 1);
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      }
    }
    const p = path.points[path.points.length - 1];
    return { x: p.x, y: p.y };
  }

  /* ---------------------------------------------------------------- 타워 능력치 */
  function statsFor(type, level, perm) {
    const t = TOWERS[type];
    const lv = Math.max(1, Math.min(MAX_LEVEL, level || 1));
    const mult = Math.pow(1.65, lv - 1);
    const might = 1 + 0.08 * ((perm && perm.might) || 0);
    return {
      damage: Math.round(t.damage * mult * might * 10) / 10,
      range: t.range + 10 * (lv - 1),
      rate: Math.round(t.rate * Math.pow(1.12, lv - 1) * 1000) / 1000,
      splash: t.splash ? t.splash + 6 * (lv - 1) : 0,
      slow: t.slow ? Math.min(0.75, t.slow - 0.05 * (lv - 1)) : 0,
      slowTime: t.slowTime ? t.slowTime + 0.35 * (lv - 1) : 0,
      kind: t.kind,
      dps: Math.round((t.damage * mult * might) * (t.rate * Math.pow(1.12, lv - 1)) * 10) / 10,
    };
  }

  function upgradeCost(type, level) {
    const t = TOWERS[type];
    if (!t || level >= MAX_LEVEL) return null;
    return t.up[level - 1];
  }

  /* ---------------------------------------------------------------- 웨이브 */
  function endlessWave(i) {
    // i: 1부터 시작하는 무한 웨이브
    const groups = [];
    const gobs = 5 + Math.floor(i * 1.15);
    groups.push({ type: 'goblin', count: gobs, gap: Math.max(0.32, 0.9 - i * 0.03), delay: 0.3 });
    if (i >= 2) groups.push({ type: 'slime', count: Math.min(2 + Math.floor(i / 2), 9), gap: 1.1, delay: 1.0 });
    if (i >= 3) groups.push({ type: 'golem', count: Math.min(1 + Math.floor(i / 3), 7), gap: 1.5, delay: 0.5 });
    if (i % 5 === 0) groups.push({ type: 'orc', count: 1 + Math.floor(i / 15), gap: 2.6, delay: 1.8 });
    return { groups, bonus: 10 + i * 3 };
  }

  class Engine {
    constructor(opts) {
      opts = opts || {};
      this.mode = opts.mode === 'endless' ? 'endless' : 'campaign';
      this.save = opts.save || clone(DEFAULT_SAVE);
      this.perm = this.save.perm || { wall: 0, might: 0, purse: 0 };
      this.stageNo = opts.stage || 1;
      if (this.mode === 'campaign') {
        this.stage = global.PD_STAGES.stages[Math.max(0, Math.min(14, this.stageNo - 1))];
      } else {
        const pool = global.PD_STAGES.stages;
        const idx = opts.mapIndex != null ? opts.mapIndex % pool.length : (this.save.endlessRuns || 0) % pool.length;
        this.stage = pool[idx];
        this.stageNo = idx + 1;
      }
      this.biome = this.stage.biome;
      this.path = buildPath(this.stage);
      this.pathLen = this.path.total;
      this.hpMax = (this.mode === 'endless' ? 20 : this.stage.hp) + 4 * (this.perm.wall || 0);
      this.hp = this.hpMax;
      this.startGold = (this.mode === 'endless' ? 280 : this.stage.gold) + 25 * (this.perm.purse || 0);
      this.gold = this.startGold;
      this.towers = [];
      this.enemies = [];
      this.effects = [];
      this.shots = [];
      this.slotUsed = {};
      this.time = 0;
      this.status = 'playing';
      this.wave = 0;
      this.maxWaves = this.mode === 'endless' ? Infinity : this.stage.waves.length;
      this.waveActive = false;
      this.waveElapsed = 0;
      this.queue = [];
      this.between = this.mode === 'endless' ? 5 : 6;
      this.kills = 0;
      this.leaked = 0;
      this.earned = 0;
      this.starsEarned = 0;
      this.nextId = 1;
      this.skills = {};
      Object.keys(SKILLS).forEach((k) => { this.skills[k] = { readyAt: 0 }; });
      this.speed = 1;
      this.finished = false;
    }

    /* ------------------------------------------------------------ 조회 */
    get waveLabel() {
      return this.mode === 'endless' ? String(this.wave) : `${Math.min(this.wave, this.maxWaves)}/${this.maxWaves}`;
    }

    slotIndex(cell) {
      const key = cell[0] + ',' + cell[1];
      return this.stage.slots.findIndex((s) => s[0] + ',' + s[1] === key);
    }

    towerAt(cell) {
      return this.towers.find((t) => t.c === cell[0] && t.r === cell[1]) || null;
    }

    isSlot(cell) { return this.slotIndex(cell) >= 0; }

    canBuild(cell, type) {
      const spec = TOWERS[type];
      if (!spec) return { ok: false, reason: 'unknown' };
      if (!this.isSlot(cell)) return { ok: false, reason: 'empty_ground' };
      if (this.towerAt(cell)) return { ok: false, reason: 'occupied' };
      if (this.status !== 'playing') return { ok: false, reason: 'not_playing' };
      if (this.gold < spec.cost) return { ok: false, reason: 'gold' };
      return { ok: true };
    }

    /* ------------------------------------------------------------ 건설/강화/철거 */
    build(cell, type) {
      const v = this.canBuild(cell, type);
      if (!v.ok) return v;
      const spec = TOWERS[type];
      this.gold -= spec.cost;
      const tower = {
        id: this.nextId++, c: cell[0], r: cell[1], type, level: 1,
        cd: 0.15, invested: spec.cost, angle: -Math.PI / 2, kills: 0, flash: 0,
      };
      this.towers.push(tower);
      this.slotUsed[cell[0] + ',' + cell[1]] = tower.id;
      this.addEffect('build', cell[0] * CELL + CELL / 2, cell[1] * CELL + CELL / 2, '#fff3cf');
      return { ok: true, tower };
    }

    upgrade(cell) {
      const t = this.towerAt(cell);
      if (!t) return { ok: false, reason: 'no_tower' };
      if (t.level >= MAX_LEVEL) return { ok: false, reason: 'max' };
      const cost = upgradeCost(t.type, t.level);
      if (this.gold < cost) return { ok: false, reason: 'gold' };
      this.gold -= cost;
      t.invested += cost;
      t.level += 1;
      t.flash = 0.3;
      this.addEffect('up', t.c * CELL + CELL / 2, t.r * CELL + CELL / 2, '#ffe9a8');
      return { ok: true, tower: t, cost };
    }

    sell(cell) {
      const t = this.towerAt(cell);
      if (!t) return { ok: false, reason: 'no_tower' };
      const refund = Math.floor(t.invested * SELL_RATE);
      this.gold = Math.min(GOLD_CAP, this.gold + refund);
      this.towers = this.towers.filter((x) => x.id !== t.id);
      delete this.slotUsed[cell[0] + ',' + cell[1]];
      this.addEffect('sell', t.c * CELL + CELL / 2, t.r * CELL + CELL / 2, '#ffe08a');
      return { ok: true, refund };
    }

    stats(cell) {
      const t = this.towerAt(cell);
      if (!t) return null;
      return Object.assign({ level: t.level, nextCost: upgradeCost(t.type, t.level) }, statsFor(t.type, t.level, this.perm));
    }

    /* ------------------------------------------------------------ 웨이브 */
    waveGroups(waveNo) {
      if (this.mode === 'endless') return endlessWave(waveNo).groups;
      const w = this.stage.waves[waveNo - 1];
      return w ? w.groups : [];
    }

    startWave() {
      if (this.status !== 'playing' || this.waveActive) return { ok: false, reason: 'busy' };
      if (this.wave >= this.maxWaves) return { ok: false, reason: 'done' };
      this.wave += 1;
      this.waveActive = true;
      this.waveElapsed = 0;
      this.between = 0;
      const groups = this.waveGroups(this.wave);
      const q = [];
      let t = 0;
      groups.forEach((g) => {
        t = Math.max(t, g.delay || 0);
        for (let i = 0; i < g.count; i++) {
          q.push({ t: t + i * (g.gap || 1), type: g.type });
        }
        t += Math.max(0, (g.count - 1)) * (g.gap || 1);
      });
      q.sort((a, b) => a.t - b.t);
      this.queue = q;
      this.addEffect('wave');
      return { ok: true, wave: this.wave, count: q.length };
    }

    /** 다음 웨이브를 일찍 부른다 — 남은 대기 시간만큼 보너스 골드 */
    callWave() {
      if (this.status !== 'playing') return { ok: false, reason: 'not_playing' };
      if (this.waveActive) return { ok: false, reason: 'running' };
      if (this.wave >= this.maxWaves) return { ok: false, reason: 'done' };
      const bonus = 6 + Math.ceil(Math.max(0, this.between)) * 3;
      this.gold = Math.min(GOLD_CAP, this.gold + bonus);
      const r = this.startWave();
      return Object.assign({ bonus }, r);
    }

    spawnEnemy(type, d) {
      const spec = ENEMIES[type];
      if (!spec) return null;
      const scale = this.mode === 'endless'
        ? 1 + 0.155 * (this.wave - 1) + 0.02 * Math.max(0, this.wave - 10)
        : this.stage.hpScale * (1 + 0.05 * Math.max(0, (this.wave || 1) - 1));
      const e = {
        id: this.nextId++,
        type,
        hp: Math.round(spec.hp * scale),
        maxHp: Math.round(spec.hp * scale),
        speed: spec.speed * (1 + 0.012 * Math.max(0, (this.wave || 1) - 8)),
        armor: spec.armor,
        reward: Math.round(spec.reward * (1 + (scale - 1) * 0.35)),
        damage: spec.damage,
        radius: spec.radius,
        boss: !!spec.boss,
        split: spec.split || 0,
        splitType: spec.splitType || null,
        d: d || 0,
        x: 0, y: 0,
        slowUntil: 0,
        slowFactor: 1,
        flash: 0,
        dead: false,
        wob: Math.random() * Math.PI * 2,
      };
      const p = pointAt(this.path, e.d);
      e.x = p.x; e.y = p.y;
      this.enemies.push(e);
      return e;
    }

    /* ------------------------------------------------------------ 스킬 */
    skillState(name) {
      const s = SKILLS[name];
      if (!s) return null;
      const st = this.skills[name];
      return { ready: this.time >= st.readyAt, left: Math.max(0, st.readyAt - this.time), spec: s };
    }

    useSkill(name, x, y) {
      const s = SKILLS[name];
      if (!s) return { ok: false, reason: 'unknown' };
      if (this.status !== 'playing') return { ok: false, reason: 'not_playing' };
      const st = this.skills[name];
      if (this.time < st.readyAt) return { ok: false, reason: 'cooldown', left: st.readyAt - this.time };
      let hit = 0;
      if (name === 'meteor') {
        if (x == null || y == null) return { ok: false, reason: 'target' };
        this.enemies.forEach((e) => {
          if (Math.hypot(e.x - x, e.y - y) <= s.radius + e.radius) {
            this.damage(e, s.damage, { pierceArmor: true });
            hit++;
          }
        });
        this.addEffect('meteor', x, y);
      } else if (name === 'freeze') {
        this.enemies.forEach((e) => {
          e.slowUntil = Math.max(e.slowUntil, this.time + s.duration);
          e.slowFactor = Math.min(e.slowFactor, s.factor);
          hit++;
        });
        this.addEffect('freeze');
      }
      st.readyAt = this.time + s.cooldown;
      return { ok: true, hit };
    }

    /* ------------------------------------------------------------ 피해 */
    damage(e, amount, opt) {
      opt = opt || {};
      if (e.dead) return 0;
      const dealt = opt.pierceArmor ? amount : Math.max(1, amount - e.armor);
      e.hp -= dealt;
      e.flash = 0.12;
      if (e.hp <= 0) this.kill(e, opt.source);
      return dealt;
    }

    kill(e, source) {
      if (e.dead) return;
      e.dead = true;
      this.kills += 1;
      this.gold = Math.min(GOLD_CAP, this.gold + e.reward);
      this.earned += e.reward;
      this.addEffect('coin', e.x, e.y);
      if (source) source.kills = (source.kills || 0) + 1;
      if (e.split) {
        for (let i = 0; i < e.split; i++) {
          const child = this.spawnEnemy(e.splitType, Math.max(0, e.d - 8 - i * 10));
          if (child) {
            child.slowUntil = e.slowUntil;
            child.slowFactor = e.slowFactor;
          }
        }
      }
      this.addEffect('pop', e.x, e.y);
    }

    addEffect(kind, x, y, color) {
      this.effects.push({ kind, x: x || 0, y: y || 0, t: 0, ttl: kind === 'wave' ? 1.2 : 0.6, color: color || '#fff' });
      if (this.effects.length > 120) this.effects.splice(0, this.effects.length - 120);
    }

    /* ------------------------------------------------------------ 타워 사격 */
    fire(tower) {
      const spec = TOWERS[tower.type];
      const st = statsFor(tower.type, tower.level, this.perm);
      let target = null;
      let bestD = -1;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const dist = Math.hypot(e.x - (tower.c * CELL + CELL / 2), e.y - (tower.r * CELL + CELL / 2));
        if (dist - e.radius <= st.range && e.d > bestD) { target = e; bestD = e.d; }
      }
      if (!target) return false;
      tower.angle = Math.atan2(target.y - (tower.r * CELL + CELL / 2), target.x - (tower.c * CELL + CELL / 2));
      const ox = tower.c * CELL + CELL / 2;
      const oy = tower.r * CELL + CELL / 2;
      this.shots.push({ type: spec.kind, x: ox, y: oy, tx: target.x, ty: target.y, t: 0, dur: 0.16, color: spec.color });
      if (spec.kind === 'splash') {
        this.enemies.forEach((e) => {
          if (Math.hypot(e.x - target.x, e.y - target.y) <= st.splash + e.radius) {
            this.damage(e, st.damage, { source: tower });
          }
        });
        this.addEffect('boom', target.x, target.y);
      } else if (spec.kind === 'magic') {
        this.damage(target, st.damage, { pierceArmor: true, source: tower });
        this.addEffect('spark', target.x, target.y, spec.color);
      } else if (spec.kind === 'frost') {
        this.damage(target, st.damage, { source: tower });
        if (!target.dead) {
          target.slowUntil = Math.max(target.slowUntil, this.time + st.slowTime);
          target.slowFactor = Math.min(target.slowFactor, st.slow);
        }
        this.addEffect('snow', target.x, target.y, '#cfefff');
      } else {
        this.damage(target, st.damage, { source: tower });
      }
      tower.flash = 0.12;
      return true;
    }

    /* ------------------------------------------------------------ 한 프레임 */
    step(dt) {
      if (this.status !== 'playing') return;
      // 한 번에 너무 큰 dt 는 잘게 쪼개 물리 정확도를 지킨다
      let left = Math.max(0, Math.min(dt, 30));
      while (left > 1e-6 && this.status === 'playing') {
        const s = Math.min(left, 1 / 30);
        this.tick(s);
        left -= s;
      }
    }

    tick(dt) {
      this.time += dt;

      // 다음 웨이브 자동 시작
      if (!this.waveActive && this.wave < this.maxWaves) {
        this.between -= dt;
        if (this.between <= 0) this.startWave();
      }

      // 스폰
      if (this.waveActive) {
        this.waveElapsed += dt;
        while (this.queue.length && this.queue[0].t <= this.waveElapsed) {
          const item = this.queue.shift();
          this.spawnEnemy(item.type, 0);
        }
      }

      // 적 이동
      for (const e of this.enemies) {
        if (e.dead) continue;
        const slow = this.time < e.slowUntil ? e.slowFactor : 1;
        e.d += e.speed * slow * dt;
        const p = pointAt(this.path, e.d);
        e.x = p.x; e.y = p.y;
        e.wob += dt * 6 * slow;
        if (e.flash > 0) e.flash = Math.max(0, e.flash - dt);
        if (e.d >= this.pathLen) {
          e.dead = true;
          this.leaked += 1;
          this.hp = Math.max(0, this.hp - e.damage);
          this.addEffect('gate', p.x, p.y, '#ff9b7a');
          if (this.hp <= 0) this.lose();
        }
      }
      this.enemies = this.enemies.filter((e) => !e.dead);

      // 타워 사격
      for (const t of this.towers) {
        if (t.flash > 0) t.flash = Math.max(0, t.flash - dt);
        const st = statsFor(t.type, t.level, this.perm);
        t.cd -= dt;
        if (t.cd <= 0) {
          if (this.fire(t)) t.cd = 1 / st.rate;
          else t.cd = 0.08;
        }
      }

      // 연출
      for (const s of this.shots) s.t += dt;
      this.shots = this.shots.filter((s) => s.t < s.dur);
      for (const f of this.effects) f.t += dt;
      this.effects = this.effects.filter((f) => f.t < f.ttl);

      // 웨이브 종료
      if (this.waveActive && !this.queue.length && !this.enemies.length) {
        this.waveActive = false;
        this.between = this.mode === 'endless' ? 6 : 9;
        if (this.mode === 'campaign' && this.wave >= this.maxWaves) {
          this.win();
        }
      }
    }

    /* ------------------------------------------------------------ 결과 */
    rating() {
      const ratio = this.hpMax ? this.hp / this.hpMax : 0;
      if (ratio >= 0.8) return 3;
      if (ratio >= 0.4) return 2;
      return 1;
    }

    win() {
      if (this.status === 'clear') return;
      this.status = 'clear';
      this.starsEarned = this.rating();
      const key = String(this.stageNo);
      const prev = this.save.stars[key] || 0;
      if (this.starsEarned > prev) this.save.stars[key] = this.starsEarned;
      if (this.starsEarned > prev) this.save.medals = (this.save.medals || 0) + (this.starsEarned - prev);
      this.save.cleared = Math.max(this.save.cleared || 0, this.stageNo);
      this.save.best[key] = {
        waves: this.wave,
        kills: Math.max((this.save.best[key] || {}).kills || 0, this.kills),
      };
      writeSave(this.save);
    }

    lose() {
      if (this.status !== 'playing') return;
      this.status = 'lost';
      const key = String(this.stageNo);
      if (this.mode === 'campaign') {
        this.save.best[key] = {
          waves: Math.max((this.save.best[key] || {}).waves || 0, this.wave),
          kills: Math.max((this.save.best[key] || {}).kills || 0, this.kills),
        };
        writeSave(this.save);
      } else {
        this.endlessBest = this.endlessOver(this.wave);
      }
    }

    endlessOver(finalWave) {
      // 무한 모드: 성문이 무너지면 기록 저장
      if (finalWave > (this.save.endlessBest || 0)) this.save.endlessBest = finalWave;
      this.save.endlessRuns = (this.save.endlessRuns || 0) + 1;
      writeSave(this.save);
      return this.save.endlessBest;
    }
  }

  /* ---------------------------------------------------------------- 공개 */
  const PD = {
    COLS, ROWS, CELL, WORLD_W, WORLD_H,
    TOWERS, TOWER_ORDER, ENEMIES, SKILLS, PERM, MAX_LEVEL, SELL_RATE, SAVE_KEY,
    Engine, buildPath, pointAt, statsFor, upgradeCost, endlessWave,
    loadSave, writeSave, totalStars, isUnlocked, clone, DEFAULT_SAVE,
    game: null,
    newGame(mode, stage, mapIndex, saveOpt) {
      const save = saveOpt || loadSave();
      this.saveInstance = save;
      const g = new Engine({ mode, stage, save, mapIndex });
      this.game = g;
      return g;
    },
    saveInstance: null,
    reloadSave() { this.saveInstance = loadSave(); return this.saveInstance; },
  };

  global.PD = PD;
})(window);
