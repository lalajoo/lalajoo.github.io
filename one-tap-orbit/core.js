/*!
 * ONE-TAP ORBIT — 게임 코어 (순수 로직 / DOM 의존성 없음)
 * ==================================================================
 * 규칙
 *  - 코어(탐사선)는 현재 행성의 궤도를 돈다.
 *  - 화면을 탭하면 코어가 "접선 + 살짝 바깥(22°)" 방향으로 직선 발사된다.
 *  - 다른 행성의 중력권(= 궤도 원)을 바깥에서 안으로 통과하면 포획되어
 *    그 행성의 궤도를 돈다.
 *  - 화면 밖으로 나가면 하트 1개 차감. 하트가 0이면 종료.
 *  - 한 바퀴(2π) 안에 빠르게 점프하거나, 행성 중심을 꿰뚫는 각도로
 *    진입하면 PERFECT — 콤보가 쌓인다.
 *
 * 기하 노트
 *  - 발사 방향 d = cos(α)·t + sin(α)·n  (t=접선, n=바깥 법선, α=22°)
 *    순수 접선(α=0)이면 |D| ≤ 2R 인 행성만 노릴 수 있어 중력권이 겹친다.
 *    살짝 바깥으로 쏘면 D/R 을 2.35~2.95 로 벌려도 조준 창이 남고,
 *    중력권끼리 겹치지 않아 "이미 안에 있어서 포획" 예외가 사라진다.
 *  - 조준 창: D/R=2.4 에서 약 57°, D/R=2.95 에서 약 43°.
 *
 * 이 파일은 브라우저(window.OTOCore)와 Node(module.exports) 양쪽에서 쓰인다.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.OTOCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * 1. 튜닝 상수 (verify_game.py 가 그대로 읽어 파이썬 모형에 사용)
   * ------------------------------------------------------------------ */
  var TUNING = {
    "worldW": 72,
    "anchorY": 0.75,
    "camK": 6.4,
    "camKFree": 1.6,
    "orbitR": 8.0,
    "visR": 0.5,
    "perfectR": 0.34,
    "launchAngle": 0.384,
    "hopMin": 2.35,
    "hopMax": 2.6,
    "spread": 0.6,
    "omegaMin": 1.25,
    "omegaMax": 2.15,
    "launchK": 1.7,
    "launchBase": 8.0,
    "coreR": 0.62,
    "hearts": 3,
    "fragileLife": 3.9,
    "substeps": 4,
    "maxDt": 0.05,
    "stageCount": 40,
    "moveAmp": 2.8,
    "moveSpeed": 0.34,
    "trailMax": 20
  };

  var TAU = Math.PI * 2;
  var VERSION = '1.0.0';

  /* ------------------------------------------------------------------ *
   * 2. 유틸
   * ------------------------------------------------------------------ */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hypot(x, y) { return Math.sqrt(x * x + y * y); }

  /* mulberry32 — 시드 고정 난수 (스테이지 재현/검증용) */
  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* 행성 종류 */
  var KIND = {
    N: { size: 1.00, color: 0, gravity: 1.00 },   // 기본
    S: { size: 0.76, color: 4, gravity: 0.94 },   // 작은 행성 (조준 창 좁음)
    R: { size: 1.00, color: 1, gravity: 1.00 },   // 역회전 (포획되면 회전 방향 반전)
    F: { size: 0.94, color: 2, gravity: 1.00 },   // 금이 가는 행성 (오래 돌면 부서짐)
    M: { size: 0.94, color: 3, gravity: 1.00 }    // 좌우로 움직이는 행성
  };

  /* ------------------------------------------------------------------ *
   * 3. 스테이지 40개 설계표
   *    hops  : 목표 행성까지의 점프 수
   *    omega : 기본 각속도(rad/s)
   *    gap   : 점프 거리 / 현재 궤도 반지름 비율 (2.35 ≈ 가까움, 2.95 ≈ 멀음)
   *    spread: 좌우로 벌어지는 각도(rad)
   *    kinds : 행성 종류 문자열 (N 기본 / S 작은 / R 역회전 / F 금 / M 이동)
   * ------------------------------------------------------------------ */
  var STAGES = [
    { hops: 3,  omega: 1.24, gap: [2.34, 2.48], spread: 0.26, kinds: 'NNN' },
    { hops: 3,  omega: 1.27, gap: [2.34, 2.52], spread: 0.32, kinds: 'NNN' },
    { hops: 4,  omega: 1.30, gap: [2.36, 2.55], spread: 0.36, kinds: 'NNNN' },
    { hops: 4,  omega: 1.33, gap: [2.36, 2.56], spread: 0.42, kinds: 'NRNN' },
    { hops: 4,  omega: 1.36, gap: [2.38, 2.58], spread: 0.46, kinds: 'NRNR' },
    { hops: 5,  omega: 1.42, gap: [2.38, 2.60], spread: 0.48, kinds: 'NNRNN' },
    { hops: 5,  omega: 1.46, gap: [2.40, 2.62], spread: 0.52, kinds: 'NNSNN' },
    { hops: 5,  omega: 1.50, gap: [2.40, 2.64], spread: 0.54, kinds: 'NRNSN' },
    { hops: 5,  omega: 1.53, gap: [2.42, 2.66], spread: 0.56, kinds: 'NSRNN' },
    { hops: 6,  omega: 1.56, gap: [2.42, 2.68], spread: 0.58, kinds: 'NNRNSN' },
    { hops: 6,  omega: 1.60, gap: [2.44, 2.70], spread: 0.58, kinds: 'NFNNNN' },
    { hops: 6,  omega: 1.63, gap: [2.44, 2.70], spread: 0.60, kinds: 'NFNRNN' },
    { hops: 6,  omega: 1.66, gap: [2.46, 2.72], spread: 0.60, kinds: 'NSNFNN' },
    { hops: 6,  omega: 1.69, gap: [2.46, 2.72], spread: 0.62, kinds: 'NFNSNN' },
    { hops: 7,  omega: 1.72, gap: [2.48, 2.74], spread: 0.62, kinds: 'NNFNRNN' },
    { hops: 7,  omega: 1.75, gap: [2.48, 2.76], spread: 0.64, kinds: 'NMFNNNN' },
    { hops: 7,  omega: 1.78, gap: [2.50, 2.78], spread: 0.64, kinds: 'NMNFNNN' },
    { hops: 7,  omega: 1.70, gap: [2.50, 2.78], spread: 0.66, kinds: 'NSMNFNN' },
    { hops: 7,  omega: 1.72, gap: [2.52, 2.80], spread: 0.66, kinds: 'NMNFRNN' },
    { hops: 8,  omega: 1.74, gap: [2.52, 2.80], spread: 0.66, kinds: 'NFNSNMNN' },
    { hops: 8,  omega: 1.76, gap: [2.54, 2.82], spread: 0.68, kinds: 'NSNFMNNN' },
    { hops: 8,  omega: 1.78, gap: [2.54, 2.82], spread: 0.68, kinds: 'NFNMSNNN' },
    { hops: 8,  omega: 1.79, gap: [2.56, 2.84], spread: 0.68, kinds: 'NSFNMFNN' },
    { hops: 8,  omega: 1.81, gap: [2.56, 2.84], spread: 0.70, kinds: 'NMFNSFNN' },
    { hops: 9,  omega: 1.83, gap: [2.58, 2.86], spread: 0.70, kinds: 'NFSMNFNNN' },
    { hops: 9,  omega: 1.84, gap: [2.58, 2.86], spread: 0.70, kinds: 'NSMFRNNNN' },
    { hops: 9,  omega: 1.86, gap: [2.60, 2.88], spread: 0.72, kinds: 'NFNSMFNNN' },
    { hops: 9,  omega: 1.87, gap: [2.60, 2.88], spread: 0.72, kinds: 'NMSNFNFNN' },
    { hops: 9,  omega: 1.88, gap: [2.62, 2.90], spread: 0.72, kinds: 'NFMNSNFNN' },
    { hops: 10, omega: 1.90, gap: [2.62, 2.90], spread: 0.74, kinds: 'NSFNMNFNNN' },
    { hops: 10, omega: 1.90, gap: [2.64, 2.90], spread: 0.74, kinds: 'NMFNSNFNNN' },
    { hops: 10, omega: 1.91, gap: [2.64, 2.90], spread: 0.74, kinds: 'NSMFNSFNNN' },
    { hops: 10, omega: 1.92, gap: [2.66, 2.90], spread: 0.76, kinds: 'NFNSMFNFNN' },
    { hops: 10, omega: 1.93, gap: [2.66, 2.90], spread: 0.76, kinds: 'NSNFMNSFNN' },
    { hops: 11, omega: 1.94, gap: [2.68, 2.90], spread: 0.76, kinds: 'NMSFNSNFNNN' },
    { hops: 11, omega: 1.95, gap: [2.68, 2.90], spread: 0.78, kinds: 'NSFMNSNFNNN' },
    { hops: 11, omega: 1.95, gap: [2.70, 2.90], spread: 0.78, kinds: 'NMFNSMFNFNN' },
    { hops: 11, omega: 1.96, gap: [2.70, 2.90], spread: 0.78, kinds: 'NSNFMSNFNFN' },
    { hops: 12, omega: 1.96, gap: [2.72, 2.90], spread: 0.80, kinds: 'NMSFNSMFNSFN' },
    { hops: 12, omega: 1.97, gap: [2.72, 2.90], spread: 0.80, kinds: 'NSMFNSMFNSFN' }
  ];

  /* ------------------------------------------------------------------ *
   * 4. 행성 / 월드
   * ------------------------------------------------------------------ */
  function makePlanet(o) {
    var orbitR = o.orbitR;
    var kind = o.kind || 'N';
    var info = KIND[kind] || KIND.N;
    return {
      index: o.index | 0,
      x: o.x, y: o.y,
      x0: o.x, y0: o.y,
      orbitR: orbitR,
      visR: orbitR * TUNING.visR,
      captureR: orbitR * (info.gravity || 1),
      perfectR: orbitR * TUNING.perfectR,
      dir: o.dir === -1 ? -1 : 1,
      omega: o.omega,
      kind: kind,
      color: o.color != null ? o.color : info.color,
      alive: true,
      age: 0,
      crack: 0,
      life: o.life || TUNING.fragileLife,
      moveAmp: o.moveAmp || 0,
      moveSpeed: o.moveSpeed || 0,
      movePhase: o.movePhase || 0,
      isGoal: !!o.isGoal,
      visited: !!o.visited,
      spin: 0
    };
  }

  function buildStage(no, rng) {
    no = clamp(no | 0, 1, STAGES.length);
    var cfg = STAGES[no - 1];
    var planets = [];
    var base = makePlanet({
      x: 0, y: 0, orbitR: TUNING.orbitR, dir: 1,
      omega: cfg.omega * 0.92, kind: 'N', color: 0, index: 0
    });
    planets.push(base);
    var cur = base;
    for (var i = 0; i < cfg.hops; i++) {
      var k = cfg.kinds.charAt(i) || 'N';
      var info = KIND[k] || KIND.N;
      var orbitR = TUNING.orbitR * info.size * (0.96 + rng() * 0.08);
      var ratio = lerp(cfg.gap[0], cfg.gap[1], rng());
      var D = cur.orbitR * ratio;
      var ang = (rng() * 2 - 1) * cfg.spread;
      var x = cur.x + Math.sin(ang) * D;
      if (x > 23 || x < -23) { ang = -ang; x = cur.x + Math.sin(ang) * D; }
      if (x > 26 || x < -26) { ang = 0; x = cur.x; }
      var y = cur.y - Math.cos(ang) * D;
      var omega = cfg.omega * (0.92 + rng() * 0.16) * (k === 'S' ? 1.08 : 1);
      var pl = makePlanet({
        x: x, y: y, orbitR: orbitR,
        dir: k === 'R' ? -1 : 1,
        omega: omega, kind: k, index: i + 1,
        color: k === 'N' ? [0, 5, 6][i % 3] : info.color,
        moveAmp: k === 'M' ? TUNING.moveAmp : 0,
        moveSpeed: TUNING.moveSpeed * (0.85 + rng() * 0.3),
        movePhase: rng() * TAU,
        life: clamp(TAU / omega + 1.25, 2.8, 6.5),
        isGoal: i === cfg.hops - 1
      });
      planets.push(pl);
      cur = pl;
    }
    return { planets: planets, hops: cfg.hops, config: cfg };
  }

  /* 무한 모드 난이도 곡선 */
  function endlessKind(hops, rng) {
    var roll = rng();
    if (hops >= 30 && roll < 0.10) return 'M';
    if (hops >= 22 && roll < 0.22) return 'F';
    if (hops >= 12 && roll < 0.34) return 'S';
    if (hops >= 5 && roll < 0.56) return 'R';
    return 'N';
  }

  function World(opts) {
    opts = opts || {};
    this.mode = opts.mode === 'stage' ? 'stage' : 'endless';
    this.stageNo = clamp(opts.stage | 0, 1, TUNING.stageCount) || 1;
    this.viewW = opts.viewW || TUNING.worldW;
    this.viewH = opts.viewH || 150;
    this.seed = opts.seed != null
      ? (opts.seed >>> 0)
      : (this.mode === 'stage' ? (7919 * this.stageNo + 104729) >>> 0 : ((Date.now() % 2147483647) >>> 0));
    this.rng = makeRng(this.seed);

    this.events = [];
    this.planets = [];
    this.time = 0;
    this.score = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.hops = 0;
    this.perfects = 0;
    this.hearts = TUNING.hearts;
    this.phase = 'ready';
    this.aim = null;
    this.shot = null;
    this.cam = { x: 0, y: 0 };
    this.shake = 0;
    this.flightT = 0;
    this.angle = -Math.PI / 2;
    this.orbitR = TUNING.orbitR;
    this.orbitAngle = 0;
    this.orbitTime = 0;
    this.current = null;
    this.lastLanding = null;
    this.goalTotal = 0;
    this.nextIndex = 0;
    this.core = { x: 0, y: 0, vx: 0, vy: 0, r: TUNING.coreR, angle: 0 };
    this._build();
  }

  World.prototype._build = function () {
    if (this.mode === 'stage') {
      var data = buildStage(this.stageNo, this.rng);
      this.planets = data.planets;
      this.goalTotal = data.hops;
    } else {
      this.planets.push(makePlanet({
        x: 0, y: 0, orbitR: TUNING.orbitR, dir: 1,
        omega: 1.55, kind: 'N', color: 0, index: 0
      }));
      this.nextIndex = 1;
      for (var i = 0; i < 6; i++) this._spawnEndless();
    }
    this.current = this.planets[0];
    this.current.visited = true;
    this.orbitR = this.current.orbitR;
    this.angle = this._readyAngle();
    this.core.x = this.current.x + Math.cos(this.angle) * this.orbitR;
    this.core.y = this.current.y + Math.sin(this.angle) * this.orbitR;
    this.cam.x = this.current.x;
    this.cam.y = this.current.y;
    this.aim = this.predict();
  };

  /* 시작 각도: 첫 행성을 정확히 겨냥할 수 있는 각도에서 출발한다.
     (열자마자 완벽한 사격이 가능한 상태 = 규칙을 3초 만에 익히는 장치) */
  World.prototype._readyAngle = function () {
    var target = this.planets[1];
    if (!target) return -Math.PI / 2;
    var best = null;
    for (var i = 0; i < 360; i++) {
      var a = -Math.PI / 2 + (i - 180) * Math.PI / 180;
      this.angle = a;
      this.core.x = this.current.x + Math.cos(a) * this.orbitR;
      this.core.y = this.current.y + Math.sin(a) * this.orbitR;
      var hit = this.predict();
      if (hit && hit.planet === target && (!best || hit.perp < best.perp)) {
        best = { angle: a, perp: hit.perp };
      }
    }
    return best ? best.angle : -Math.PI / 2;
  };

  World.prototype._spawnEndless = function () {
    var cur = this.planets[this.planets.length - 1];
    var lvl = this.nextIndex;
    var d = clamp((lvl - 7) / 40, 0, 1);
    var kind = endlessKind(lvl, this.rng);
    var info = KIND[kind] || KIND.N;
    var orbitR = TUNING.orbitR * info.size * (0.94 + this.rng() * 0.12);
    var ratio = lerp(lerp(TUNING.hopMin, 2.45, d), lerp(2.5, TUNING.hopMax, d), this.rng());
    var D = cur.orbitR * ratio;
    var spread = lerp(0.36, 0.78, d);
    var ang = (this.rng() * 2 - 1) * spread;
    var x = cur.x + Math.sin(ang) * D;
    if (x > 22 || x < -22) { ang = -ang; x = cur.x + Math.sin(ang) * D; }
    if (x > 25 || x < -25) { ang = 0; x = cur.x; }
    var omega = lerp(TUNING.omegaMin, TUNING.omegaMax, d) * (0.94 + this.rng() * 0.14) * (kind === 'S' ? 1.08 : 1);
    this.planets.push(makePlanet({
      x: x, y: cur.y - Math.cos(ang) * D, orbitR: orbitR,
      dir: kind === 'R' ? -1 : 1,
      omega: omega, kind: kind,
      color: kind === 'N' ? [0, 5, 6][lvl % 3] : info.color,
      index: lvl,
      moveAmp: kind === 'M' ? TUNING.moveAmp : 0,
      moveSpeed: TUNING.moveSpeed * (0.85 + this.rng() * 0.3),
      movePhase: this.rng() * TAU,
      life: clamp(TAU / omega + 1.25, 2.8, 6.5)
    }));
    this.nextIndex = lvl + 1;
    /* 오래된 행성은 정리 (무한 모드 메모리/렌더 부담 방지) */
    if (this.planets.length > 14) {
      var keepFrom = (this.current ? this.current.index : 0) - 4;
      this.planets = this.planets.filter(function (p) { return p.index >= keepFrom; });
    }
    return this.planets[this.planets.length - 1];
  };

  /* ---------------- 기하 ---------------- */
  World.prototype.tangent = function () {
    var s = this.current ? this.current.dir : 1;
    return { x: -Math.sin(this.angle) * s, y: Math.cos(this.angle) * s };
  };

  World.prototype.launchDir = function () {
    var t = this.tangent();
    var a = TUNING.launchAngle;
    var nx = Math.cos(this.angle);
    var ny = Math.sin(this.angle);
    return {
      x: Math.cos(a) * t.x + Math.sin(a) * nx,
      y: Math.cos(a) * t.y + Math.sin(a) * ny
    };
  };

  /* 발사 방향으로 화면 경계까지의 거리 (이보다 멀면 화면 밖 → 실패) */
  World.prototype._maxFlight = function (dx, dy) {
    var ax = this.viewW * 0.5 + 4;
    var top = -this.viewH * TUNING.anchorY - 4;
    var bot = this.viewH * (1 - TUNING.anchorY) + 4;
    var ox = this.core.x - this.cam.x;
    var oy = this.core.y - this.cam.y;
    var t = 1e9;
    if (dx > 1e-6) t = Math.min(t, (ax - ox) / dx);
    else if (dx < -1e-6) t = Math.min(t, (-ax - ox) / dx);
    if (dy > 1e-6) t = Math.min(t, (bot - oy) / dy);
    else if (dy < -1e-6) t = Math.min(t, (top - oy) / dy);
    return Math.max(0, t);
  };

  /* 발사선이 처음 만나는(통과하는) 행성 — 화면 안에서 닿는 것만.
     움직이는 행성은 비행 시간만큼 앞선 위치로 2~3회 보정해 조준한다. */
  World.prototype._rayHit = function (ox, oy, dx, dy, skip, speed) {
    var best = null;
    var limit = Math.min(this._maxFlight(dx, dy) - 1.5, this.orbitR * 4.6);
    var sp = speed > 1 ? speed : 30;
    var floor = skip ? skip.index : -1;
    for (var i = 0; i < this.planets.length; i++) {
      var p = this.planets[i];
      if (!p.alive || p.index <= floor) continue;   /* 이미 지나온 행성은 겨냥하지 않는다 */
      var px = p.x;
      var py = p.y;
      var tEnter = -1;
      var perp = 0;
      for (var it = 0; it < 4; it++) {
        var wx = px - ox;
        var wy = py - oy;
        var along = wx * dx + wy * dy;
        if (along <= 0) { tEnter = -1; break; }
        perp = Math.abs(wx * dy - wy * dx);
        if (perp > p.captureR) { tEnter = -1; break; }
        tEnter = along - Math.sqrt(p.captureR * p.captureR - perp * perp);
        if (tEnter < 0 || !p.moveAmp) break;
        px = p.x0 + Math.sin(TAU * p.moveSpeed * (this.time + tEnter / sp) + p.movePhase) * p.moveAmp;
      }
      if (!(tEnter >= 0) || tEnter > limit) continue;
      if (!best || tEnter < best.enter) {
        best = {
          planet: p, index: p.index, enter: tEnter, along: tEnter, perp: perp,
          captureR: p.captureR, perfectR: p.perfectR,
          perfect: perp <= p.perfectR,
          x: ox + dx * tEnter, y: oy + dy * tEnter
        };
      }
    }
    return best;
  };

  World.prototype.shotSpeed = function () {
    if (!this.current) return 30;
    return this.current.omega * this.orbitR * TUNING.launchK + TUNING.launchBase;
  };

  World.prototype.predict = function () {
    if ((this.phase !== 'orbit' && this.phase !== 'ready') || !this.current) return null;
    var d = this.launchDir();
    return this._rayHit(this.core.x, this.core.y, d.x, d.y, this.current, this.shotSpeed());
  };

  /* ---------------- 진행 ---------------- */
  World.prototype.launch = function () {
    if ((this.phase !== 'orbit' && this.phase !== 'ready') || !this.current) return null;
    var d = this.launchDir();
    var p = this.current;
    var speed = this.shotSpeed();
    this.core.vx = d.x * speed;
    this.core.vy = d.y * speed;
    this.shot = this.predict();
    if (this.shot) {
      this.shot.orbitAngle = this.orbitAngle;
      this.shot.orbitTime = this.orbitTime;
    }
    this.lastLanding = { planet: p, angle: this.angle };
    this.shotT = this.shot ? this.shot.enter / speed : 0.5;
    this.phase = 'free';
    this.flightT = 0;
    this.events.push({
      type: 'launch', x: this.core.x, y: this.core.y,
      dx: d.x, dy: d.y, speed: speed, orbitR: this.orbitR
    });
    return this.shot;
  };

  World.prototype.step = function (dt) {
    if (!(dt > 0)) return;
    if (this.phase === 'over' || this.phase === 'clear' || this.phase === 'miss') {
      this._camStep(Math.min(dt, TUNING.maxDt));
      return;
    }
    if (this.phase === 'ready') { this.aim = this.predict(); this._camStep(dt); return; }
    dt = Math.min(dt, TUNING.maxDt);
    var n = TUNING.substeps;
    for (var i = 0; i < n; i++) this._sub(dt / n);
    this._camStep(dt);
    this.aim = this.phase === 'orbit' ? this.predict() : null;
  };

  World.prototype._sub = function (dt) {
    this.time += dt;
    for (var i = 0; i < this.planets.length; i++) {
      var p = this.planets[i];
      p.age += dt;
      if (p.moveAmp) {
        p.x = p.x0 + Math.sin(TAU * p.moveSpeed * this.time + p.movePhase) * p.moveAmp;
      }
    }
    if (this.phase === 'orbit') this._orbitStep(dt);
    else if (this.phase === 'free') this._freeStep(dt);
  };

  World.prototype._orbitStep = function (dt) {
    var p = this.current;
    if (!p || !p.alive) return;
    this.orbitTime += dt;
    this.orbitAngle += Math.abs(p.omega) * dt;
    this.angle += p.dir * p.omega * dt;
    this.core.x = p.x + Math.cos(this.angle) * this.orbitR;
    this.core.y = p.y + Math.sin(this.angle) * this.orbitR;
    if (p.kind === 'F') {
      var life = p.life || TUNING.fragileLife;
      p.crack = clamp((this.orbitTime - life * 0.40) / (life * 0.60), 0, 1);
      if (this.orbitTime >= life + 0.35) this._breakPlanet(p);
    }
  };

  World.prototype._freeStep = function (dt) {
    var c = this.core;
    var px = c.x;
    var py = c.y;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    this.flightT += dt;
    /* 예상 도달 시간을 한참 넘겼다면 빗나간 샷 — 화면 밖으로 빠르게 흘려보낸다 */
    var over = this.flightT - (this.shotT || 0.5) - 0.3;
    if (over > 0) {
      var k = Math.min(3.2, over * 3);
      c.x += c.vx * dt * k;
      c.y += c.vy * dt * k;
    }

    var best = null;
    for (var i = 0; i < this.planets.length; i++) {
      var p = this.planets[i];
      if (!p.alive || p.index <= this.current.index) continue;  /* 뒤로 돌아가기 금지 */
      var dn = hypot(c.x - p.x, c.y - p.y);
      if (dn > p.captureR) continue;
      var dOld = hypot(px - p.x, py - p.y);
      if (dOld <= p.captureR) continue;      /* 바깥 → 안으로 들어올 때만 포획 */
      if (!best || dn < best.d) best = { p: p, d: dn };
    }
    if (best) { this._capture(best.p); return; }

    if (this.flightT > 6 || this._outOfView()) this._lose();
  };

  World.prototype._outOfView = function () {
    var dx = this.core.x - this.cam.x;
    var dy = this.core.y - this.cam.y;
    var ax = this.viewW * 0.5 + 4;
    var top = -this.viewH * TUNING.anchorY - 4;
    var bot = this.viewH * (1 - TUNING.anchorY) + 4;
    return dx < -ax || dx > ax || dy < top || dy > bot;
  };

  World.prototype._capture = function (p) {
    var c = this.core;
    var relX = c.x - p.x;
    var relY = c.y - p.y;
    this.current = p;
    this.phase = 'orbit';
    this.angle = Math.atan2(relY, relX);
    this.orbitR = Math.max(p.orbitR * 0.82, hypot(relX, relY));
    this.orbitTime = 0;
    this.orbitAngle = 0;
    this.flightT = 0;
    p.crack = 0;
    p.visited = true;

    var shot = this.shot;
    var quick = !!(shot && shot.orbitAngle <= TAU);
    var centered = !!(shot && shot.planet === p && shot.perp <= p.perfectR);
    var perfect = quick || centered;

    this.hops += 1;
    if (perfect) {
      this.combo += 1;
      if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    } else {
      this.combo = 0;
    }
    var gain = 10;
    if (perfect) gain += 20 + Math.min(70, 8 * (this.combo - 1));
    if (centered) { gain += 15; this.perfects += 1; }
    this.score += gain;

    this.shake = Math.min(1, 0.25 + (perfect ? 0.45 : 0) + (centered ? 0.3 : 0));
    this.events.push({
      type: perfect ? 'perfect' : 'good',
      centered: centered, quick: quick, combo: this.combo, gain: gain,
      x: c.x, y: c.y, color: p.color, kind: p.kind, index: p.index
    });

    if (p.isGoal) {
      this.phase = 'clear';
      this.events.push({ type: 'clear', score: this.score, combo: this.bestCombo });
    } else if (this.mode === 'endless') {
      /* 앞쪽에 행성 보충 */
      var ahead = this.planets.length - p.index;
      if (ahead < 6) this._spawnEndless();
    }
    this.aim = this.phase === 'orbit' ? this.predict() : null;
  };

  World.prototype._breakPlanet = function (p) {
    p.alive = false;
    p.crack = 1;
    this.events.push({ type: 'break', x: p.x, y: p.y, color: p.color });
    var t = this.tangent();
    var speed = p.omega * this.orbitR * TUNING.launchK + TUNING.launchBase;
    this.core.vx = t.x * speed;
    this.core.vy = t.y * speed;
    this.phase = 'free';
    this.flightT = 0;
    this.shot = null;
    this.orbitTime = 0;
    this.orbitAngle = 0;
    this.events.push({
      type: 'launch', x: this.core.x, y: this.core.y,
      dx: t.x, dy: t.y, speed: speed, breaking: true, orbitR: this.orbitR
    });
  };

  World.prototype._lose = function () {
    this.events.push({ type: 'miss', x: this.core.x, y: this.core.y });
    this.combo = 0;
    if (this.mode === 'stage') {
      this.phase = 'miss';
      this.events.push({ type: 'stagefail' });
      return;
    }
    this.hearts -= 1;
    if (this.hearts <= 0) {
      this.hearts = 0;
      this.phase = 'over';
      this.events.push({ type: 'over', score: this.score });
      return;
    }
    this._respawn();
  };

  World.prototype._respawn = function () {
    var p = this.lastLanding ? this.lastLanding.planet : null;
    if (!p || !p.alive) {
      p = null;
      for (var i = this.planets.length - 1; i >= 0; i--) {
        if (this.planets[i].alive && this.planets[i].index <= this.hops) { p = this.planets[i]; break; }
      }
    }
    if (!p) { this.phase = 'over'; this.events.push({ type: 'over', score: this.score }); return; }
    this.current = p;
    this.phase = 'orbit';
    this.angle = this.lastLanding && this.lastLanding.planet === p ? this.lastLanding.angle : -Math.PI / 2;
    this.orbitR = p.orbitR;
    this.orbitTime = 0;
    this.orbitAngle = 0;
    this.flightT = 0;
    p.crack = 0;
    this.core.x = p.x + Math.cos(this.angle) * this.orbitR;
    this.core.y = p.y + Math.sin(this.angle) * this.orbitR;
    this.core.vx = 0;
    this.core.vy = 0;
    this.shake = 0.6;
    this.events.push({ type: 'respawn', hearts: this.hearts });
    this.aim = this.predict();
  };

  World.prototype._camStep = function (dt) {
    var tx = this.cam.x;
    var ty = this.cam.y;
    var k = TUNING.camK;
    if (this.phase === 'orbit' && this.current && this.current.alive) {
      tx = this.current.x;
      ty = this.current.y;
    } else if (this.phase === 'free' && this.current && this.current.alive) {
      tx = this.current.x;
      ty = this.current.y;
      k = TUNING.camKFree;
    } else if (this.phase === 'clear') {
      var g = null;
      for (var i = 0; i < this.planets.length; i++) if (this.planets[i].isGoal) g = this.planets[i];
      if (g) { tx = g.x; ty = g.y; k = 3.2; }
    }
    var a = 1 - Math.exp(-k * dt);
    this.cam.x += (tx - this.cam.x) * a;
    this.cam.y += (ty - this.cam.y) * a;
  };

  World.prototype.drain = function () {
    var out = this.events;
    this.events = [];
    return out;
  };

  World.prototype.snapshot = function () {
    return {
      mode: this.mode, stage: this.stageNo, phase: this.phase,
      hops: this.hops, score: this.score, combo: this.combo, hearts: this.hearts,
      orbitAngle: this.orbitAngle, orbitTime: this.orbitTime,
      angle: this.angle, orbitR: this.orbitR, time: this.time,
      currentIndex: this.current ? this.current.index : -1,
      currentAlive: !!(this.current && this.current.alive),
      core: { x: this.core.x, y: this.core.y, vx: this.core.vx, vy: this.core.vy },
      aim: this.aim ? {
        index: this.aim.index, enter: this.aim.enter, perp: this.aim.perp,
        perfect: this.aim.hit === false ? false : this.aim.perfect,
        captureR: this.aim.planet.captureR, x: this.aim.x, y: this.aim.y
      } : null,
      goalTotal: this.goalTotal,
      planets: this.planets.map(function (p) {
        return {
          i: p.index, x: p.x, y: p.y, orbitR: p.orbitR, visR: p.visR,
          dir: p.dir, omega: p.omega, kind: p.kind, alive: p.alive,
          crack: p.crack, isGoal: p.isGoal, captureR: p.captureR, perfectR: p.perfectR
        };
      })
    };
  };

  /* ------------------------------------------------------------------ *
   * 5. 자체 점검 (브라우저/검증 스크립트가 호출)
   * ------------------------------------------------------------------ */
  function selfTest() {
    var out = [];
    function ok(name, cond, detail) {
      out.push({ name: name, ok: !!cond, detail: detail || '' });
    }

    /* 무한 모드 기본 상태 */
    var w = new World({ mode: 'endless', seed: 1234, viewW: 72, viewH: 150 });
    ok('endless: 시작 위치', w.phase === 'ready' && w.hops === 0 && w.hearts === 3);
    ok('endless: 앞쪽 행성 6개', w.planets.length >= 6, 'planets=' + w.planets.length);

    /* 행성 간격 / 중력권 비겹침 */
    var overlap = 0;
    for (var i = 1; i < w.planets.length; i++) {
      var a = w.planets[i - 1], b = w.planets[i];
      var d = hypot(a.x - b.x, a.y - b.y);
      if (d <= a.captureR + b.captureR) overlap++;
    }
    ok('endless: 중력권 비겹침', overlap === 0, 'overlap=' + overlap);

    /* 조준선과 실제 포획의 일치 (가장 중요한 불변식) */
    var mismatch = 0, checked = 0, taps = 0;
    var w2 = new World({ mode: 'endless', seed: 77, viewW: 72, viewH: 150 });
    for (var k = 0; k < 4000; k++) {
      w2.step(1 / 120);
      if (w2.phase === 'over') break;
      if (w2.phase !== 'orbit' && w2.phase !== 'ready') continue;
      if (taps >= 60) break;
      var pred = w2.predict();
      if (!pred) continue;                 /* 조준선이 행성을 못 만나면 쏘지 않는다 */
      var before = w2.current.index;
      w2.launch();
      var guard = 0;
      while (w2.phase === 'free' && guard++ < 900) w2.step(1 / 120);
      checked++;
      taps++;
      var captured = (w2.phase === 'orbit' && w2.current.index !== before) ? w2.current.index : -1;
      if (captured !== pred.index) mismatch++;
      /* 재시작/끝 처리 */
      if (w2.phase === 'miss' || w2.phase === 'over') break;
    }
    ok('조준선 == 실제 포획', mismatch === 0, 'checked=' + checked + ' mismatch=' + mismatch);

    /* PERFECT 판정 */
    var w3 = new World({ mode: 'stage', stage: 1, seed: 999, viewW: 72, viewH: 150 });
    var tapped = false, tries = 0;
    while (!tapped && tries++ < 2000) {
      w3.step(1 / 120);
      if (w3.aim && w3.aim.perfect) { w3.launch(); tapped = true; }
    }
    var guard2 = 0;
    while (w3.phase === 'free' && guard2++ < 600) w3.step(1 / 120);
    ok('PERFECT: 중심 진입', w3.phase === 'orbit' && w3.combo === 1 && w3.perfects === 1,
      'combo=' + w3.combo + ' perfects=' + w3.perfects + ' score=' + w3.score);

    /* 빠른 점프도 PERFECT */
    var w4 = new World({ mode: 'stage', stage: 1, seed: 999, viewW: 72, viewH: 150 });
    w4.launch();                            /* ready → 첫 포획 */
    var g4 = 0;
    while (w4.phase === 'free' && g4++ < 900) w4.step(1 / 120);
    var firstCombo = w4.combo;
    /* 창의 가장자리(=중심 진입 아님)에서 한 바퀴 안에 쏘면 '빠른 점프'로 PERFECT */
    var t4 = 0, edge = false;
    while (t4++ < 30000) {
      w4.step(1 / 120);
      if (w4.phase !== 'orbit') break;
      if (w4.aim && !w4.aim.perfect && w4.aim.index === w4.current.index + 1 && w4.orbitAngle < TAU) {
        w4.launch(); edge = true; break;
      }
    }
    var g4b = 0;
    while (w4.phase === 'free' && g4b++ < 900) w4.step(1 / 120);
    ok('PERFECT: 한 바퀴 이내 점프', edge && w4.phase === 'orbit' && w4.combo === firstCombo + 1,
      'first=' + firstCombo + ' combo=' + w4.combo + ' edge=' + edge);

    /* 실패 → 하트 감소 */
    var w5 = new World({ mode: 'endless', seed: 5, viewW: 72, viewH: 150 });
    w5.launch();
    var g5 = 0;
    while (w5.phase === 'free' && g5++ < 900) w5.step(1 / 120);
    var hops5 = w5.hops;
    var missTried = 0;
    while (w5.phase === 'orbit' && missTried++ < 6000) {
      w5.step(1 / 120);
      if (w5.aim === null) { w5.launch(); break; }
    }
    var g5b = 0;
    while (w5.phase === 'free' && g5b++ < 1200) w5.step(1 / 120);
    ok('빗나감: 하트 -1 & 같은 행성에서 재개', w5.hearts === TUNING.hearts - 1 && w5.phase === 'orbit' && w5.hops === hops5,
      'hearts=' + w5.hearts + ' phase=' + w5.phase + ' hops=' + w5.hops);

    /* 40 스테이지 데이터 */
    var bad = [];
    for (var n = 1; n <= STAGES.length; n++) {
      var st = STAGES[n - 1];
      if (st.kinds.length !== st.hops) bad.push(n + ':kinds');
      var data = buildStage(n, makeRng(7919 * n + 104729));
      if (data.planets.length !== st.hops + 1) bad.push(n + ':count');
      if (!data.planets[data.planets.length - 1].isGoal) bad.push(n + ':goal');
      var ov = 0;
      for (var q = 1; q < data.planets.length; q++) {
        var pa = data.planets[q - 1], pb = data.planets[q];
        if (hypot(pa.x - pb.x, pa.y - pb.y) <= pa.captureR + pb.captureR) ov++;
      }
      if (ov > 0) bad.push(n + ':overlap' + ov);
    }
    ok('스테이지 40개 스키마', bad.length === 0, bad.join(','));

    /* 금이 가는 행성 */
    var w6 = new World({ mode: 'stage', stage: 11, seed: 7919 * 11 + 104729, viewW: 72, viewH: 150 });
    var f = null;
    for (var m = 0; m < w6.planets.length; m++) if (w6.planets[m].kind === 'F') f = w6.planets[m];
    ok('금 간 행성 존재(11탄)', !!f);

    /* 점수/콤보 상한 */
    ok('점수는 정수', typeof w3.score === 'number' && w3.score > 0);

    return out;
  }

  /* ------------------------------------------------------------------ *
   * 6. 내보내기
   * ------------------------------------------------------------------ */
  var api = {
    VERSION: VERSION,
    TUNING: TUNING,
    TAU: TAU,
    KIND: KIND,
    STAGES: STAGES,
    World: World,
    buildStage: buildStage,
    makePlanet: makePlanet,
    makeRng: makeRng,
    selfTest: selfTest,
    stageInfo: function (no) {
      var data = buildStage(no, makeRng(7919 * no + 104729));
      return {
        no: no,
        hops: data.hops,
        config: data.config,
        planets: data.planets.map(function (p) {
          return {
            i: p.index, x: p.x, y: p.y, orbitR: p.orbitR, captureR: p.captureR,
            perfectR: p.perfectR, dir: p.dir, omega: p.omega, kind: p.kind,
            moveAmp: p.moveAmp, moveSpeed: p.moveSpeed, movePhase: p.movePhase,
            life: p.life, isGoal: p.isGoal
          };
        })
      };
    }
  };
  return api;
});
