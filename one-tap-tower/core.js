/* ==========================================================================
   하늘 높이 원탭 타워 · ONE-TAP TOWER
   core.js — 화면과 무관한 순수 게임 규칙 엔진
   (블록 이동 · PERFECT 판정 · 부분 절단 · 콤보 확장 · 게임오버 · 스테이지)
   ========================================================================== */
(function (global) {
  'use strict';

  /* 디자인 기준 폭. 실제 화면에서는 이 폭을 기준으로 균등 확대/축소한다. */
  var ARENA_WIDTH = 390;

  var TUNING = Object.freeze({
    DT: 1 / 120,              // 고정 시뮬레이션 간격(초)
    START_WIDTH: 232,         // 무한 모드 시작 블록 폭
    MIN_WIDTH: 14,            // 이보다 얇아지면 더 쌓을 수 없다(게임오버)
    MAX_WIDTH: 268,           // 콤보 보너스로 넓어질 수 있는 최대 폭
    MARGIN: 14,               // 블록이 화면 밖으로 나가지 않게 두는 여백
    PERFECT_BASE: 0.05,       // PERFECT 허용 오차 = 폭 × 5%
    PERFECT_MIN: 4.0,
    PERFECT_MAX: 11.0,
    EARLY_FLOORS: 5,          // 초반 5층은 판정을 크게 관대하게
    EARLY_TOL_MUL: 2.0,
    MID_TOL_MUL: 1.45,
    MID_FLOORS: 10,
    COMBO_WIDEN_AT: 5,        // 5연속 PERFECT부터 폭 보너스
    COMBO_WIDEN: 8,           // 보너스 1회당 +8
    COMBO_WIDEN_CAP: 24,      // 시작 폭 대비 최대 +24까지만
    SPEED_BASE: 118,          // 초당 이동 거리(디자인 단위)
    SPEED_GROWTH: 0.021,      // 층당 속도 증가율
    SPEED_MAX: 470,
    FLOOR_METERS: 3.2,        // 1층 = 3.2m (고도 표시)
    SCORE_FLOOR: 10,
    SCORE_PERFECT: 8
  });

  /* 테마 스킨 4종 — 첫 번째는 무료, 나머지는 모은 별로 해금 */
  var SKINS = Object.freeze([
    {
      id: 'macaron', name: '파스텔 마카롱', en: 'MACARON', cost: 0,
      colors: ['#ffb3c9', '#ffd6a5', '#fdf3a9', '#bdffc9', '#a9e8ff', '#c7b8ff'],
      accent: '#ff8fb1', glow: '#fff0f6'
    },
    {
      id: 'wood', name: '따뜻한 우드', en: 'WARM WOOD', cost: 8,
      colors: ['#e9bd8f', '#dfa971', '#d09156', '#c9824a', '#f0cfae'],
      accent: '#b4713f', glow: '#fff3e2'
    },
    {
      id: 'jelly', name: '젤리 캔디', en: 'JELLY CANDY', cost: 16,
      colors: ['#ff9ecb', '#8be3ff', '#a9f5b1', '#ffe27a', '#c9a7ff', '#ffc09f'],
      accent: '#ff77b0', glow: '#f4ffff'
    },
    {
      id: 'crystal', name: '별빛 크리스탈', en: 'STAR CRYSTAL', cost: 28,
      colors: ['#e6efff', '#cfdcff', '#b6c8ff', '#a7b9ff', '#eaf2ff'],
      accent: '#7f96ff', glow: '#f6f9ff'
    }
  ]);

  /* 하늘 테마 4구간 — 1~10 하늘 / 11~25 노을 / 26~45 밤 / 46+ 우주 */
  var ZONES = Object.freeze([
    { from: 1, name: '푸른 하늘', en: 'MORNING SKY', stars: 0.0, planets: 0 },
    { from: 11, name: '노을', en: 'SUNSET', stars: 0.05, planets: 0 },
    { from: 26, name: '밤하늘', en: 'NIGHT SKY', stars: 0.85, planets: 0 },
    { from: 46, name: '우주', en: 'DEEP SPACE', stars: 1.25, planets: 1 }
  ]);

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function round3(v) { return Math.round(v * 1000) / 1000; }

  function zoneIndexFor(floor) {
    var f = floor || 0, idx = 0;
    for (var i = 0; i < ZONES.length; i++) { if (f >= ZONES[i].from) idx = i; }
    return idx;
  }
  function zoneFor(floor) { return ZONES[zoneIndexFor(floor)]; }

  /* ── PERFECT 판정 허용 오차 ─────────────────────────────────────────── */
  function toleranceFor(width, floor, stageMul) {
    var base = clamp(width * TUNING.PERFECT_BASE, TUNING.PERFECT_MIN, TUNING.PERFECT_MAX);
    var f = (floor || 0) + 1;
    var early = f <= TUNING.EARLY_FLOORS ? TUNING.EARLY_TOL_MUL
      : (f <= TUNING.MID_FLOORS ? TUNING.MID_TOL_MUL : 1.0);
    return base * early * (stageMul || 1);
  }

  /* ── 엔진 ───────────────────────────────────────────────────────────── */
  function TowerEngine(opts) {
    opts = opts || {};
    this.mode = opts.mode === 'stage' ? 'stage' : 'endless';
    this.stage = this.mode === 'stage' ? (opts.stage || null) : null;
    if (this.mode === 'stage' && !this.stage) throw new Error('stage mode needs a stage');

    var startW = opts.width != null ? opts.width
      : (this.stage ? this.stage.width : TUNING.START_WIDTH);
    this.baseWidth = startW;
    this.speedMul = this.stage ? (this.stage.speed || 1) : 1;
    this.tolMul = this.stage ? (this.stage.tolerance || 1) : 1;
    this.windAmp = this.stage ? (this.stage.wind || 0) : 0;
    this.windPeriod = this.stage ? (this.stage.windPeriod || 7.2) : 7.2;

    /* blocks[0] = 바닥 받침대(0층), 이후 쌓인 블록 */
    this.blocks = [{ x: 0, w: startW, floor: 0, perfect: true, color: 0 }];
    this.floor = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.perfects = 0;
    this.cuts = 0;
    this.score = 0;
    this.phase = 'moving';      // moving | clear | over
    this.overReason = null;
    this.time = 0;
    this.dist = 0;
    this.lastResult = null;
    this.spawn();
  }

  TowerEngine.prototype.top = function () {
    return this.blocks[this.blocks.length - 1];
  };

  TowerEngine.prototype.widthNow = function () {
    return this.blocks.length ? this.top().w : this.baseWidth;
  };

  TowerEngine.prototype.speedAtFloor = function () {
    var s = TUNING.SPEED_BASE * this.speedMul * (1 + TUNING.SPEED_GROWTH * this.floor);
    return Math.min(TUNING.SPEED_MAX, s);
  };

  TowerEngine.prototype.toleranceNow = function () {
    return toleranceFor(this.top().w, this.floor, this.tolMul);
  };

  TowerEngine.prototype.goal = function () {
    if (!this.stage) return null;
    return {
      floors: this.stage.floors,
      combo: this.stage.combo || 0,
      floorsLeft: Math.max(0, this.stage.floors - this.floor),
      comboLeft: Math.max(0, (this.stage.combo || 0) - this.maxCombo)
    };
  };

  TowerEngine.prototype.spawn = function () {
    var w = this.top().w;
    var driftAmp = this.windAmp || 0;
    var range = Math.max(4, ARENA_WIDTH / 2 - w / 2 - TUNING.MARGIN - driftAmp);
    this.current = {
      w: w,
      x: -range,
      range: range
    };
    this.dist = 0;
    this.time = 0;
    this.phase = 'moving';
    this.lastResult = null;
  };

  /* dt 동안 좌우 왕복 이동. 바람은 사인파로 좌우 중심을 천천히 민다. */
  TowerEngine.prototype.step = function (dt) {
    if (this.phase !== 'moving' || !this.current) return;
    dt = dt == null ? TUNING.DT : dt;
    if (dt <= 0) return;
    this.time += dt;
    this.dist += this.speedAtFloor() * dt;

    var range = this.current.range;
    var p = this.dist % (2 * range);
    var tri = p <= range ? -range + p : range - (p - range);
    var drift = this.windAmp
      ? this.windAmp * Math.sin(2 * Math.PI * this.time / this.windPeriod)
      : 0;
    var limit = ARENA_WIDTH / 2 - this.current.w / 2 - 2;
    this.current.x = clamp(tri + drift, -limit, limit);
  };

  /* 한 번 탭: 지금 위치에서 블록을 떨어뜨린다. */
  TowerEngine.prototype.tap = function () {
    if (this.phase !== 'moving' || !this.current) {
      return { ok: false, type: 'none' };
    }
    var top = this.top();
    var cur = this.current;
    var offset = cur.x - top.x;
    var left = Math.max(top.x - top.w / 2, cur.x - cur.w / 2);
    var right = Math.min(top.x + top.w / 2, cur.x + cur.w / 2);
    var overlap = right - left;
    var tol = this.toleranceNow();

    if (overlap <= 0.0001) {
      this.phase = 'over';
      this.overReason = 'miss';
      var miss = {
        ok: true, type: 'miss', offset: round3(offset), overlap: 0,
        tolerance: round3(tol), floor: this.floor + 1, combo: this.combo,
        maxCombo: this.maxCombo, score: this.score, over: true,
        cleared: false, reason: 'miss', cut: null, widened: false,
        width: this.widthNow()
      };
      this.lastResult = miss;
      return miss;
    }

    var perfect = Math.abs(offset) <= tol + 1e-9;
    var res;
    if (perfect) {
      this.combo += 1;
      this.perfects += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      var w = cur.w;
      var widened = false;
      if (this.combo >= TUNING.COMBO_WIDEN_AT) {
        var cap = Math.min(TUNING.MAX_WIDTH, this.baseWidth + TUNING.COMBO_WIDEN_CAP);
        var nw = Math.min(cap, w + TUNING.COMBO_WIDEN);
        widened = nw > w + 1e-9;
        w = nw;
      }
      this._place(top.x, w, true);
      res = {
        ok: true, type: 'perfect', offset: round3(offset),
        overlap: round3(Math.min(cur.w, top.w)), tolerance: round3(tol),
        floor: this.floor, combo: this.combo, maxCombo: this.maxCombo,
        score: this.score, over: this.phase === 'over',
        cleared: this.phase === 'clear', reason: this.overReason,
        cut: null, widened: widened, width: this.widthNow()
      };
      this.lastResult = res;
      return res;
    }

    var newW = overlap;
    var newX = (left + right) / 2;
    var cutWidth = Math.abs(offset);
    var cutSide = offset > 0 ? 'right' : 'left';
    this.combo = 0;
    this.cuts += 1;
    this._place(newX, newW, false);
    res = {
      ok: true, type: 'partial', offset: round3(offset), overlap: round3(newW),
      tolerance: round3(tol), floor: this.floor, combo: 0,
      maxCombo: this.maxCombo, score: this.score,
      over: this.phase === 'over', cleared: this.phase === 'clear',
      reason: this.overReason,
      cut: {
        side: cutSide, x: round3(cutSide === 'right' ? right + cutWidth / 2 : left - cutWidth / 2),
        w: round3(cutWidth), dir: cutSide === 'right' ? 1 : -1
      },
      widened: false, width: this.widthNow()
    };
    this.lastResult = res;
    return res;
  };

  TowerEngine.prototype._place = function (x, w, perfect) {
    this.floor += 1;
    var block = {
      x: x, w: w, floor: this.floor, perfect: !!perfect,
      color: this.floor % 6
    };
    this.blocks.push(block);
    this.score += TUNING.SCORE_FLOOR + this.floor * 2
      + (perfect ? TUNING.SCORE_PERFECT * this.combo : 0);

    var stage = this.stage;
    if (stage && this.floor >= stage.floors && this.maxCombo >= (stage.combo || 0)) {
      this.phase = 'clear';
      this.current = null;
      return;
    }
    if (w < TUNING.MIN_WIDTH) {
      this.phase = 'over';
      this.overReason = 'too-thin';
      this.current = null;
      return;
    }
    this.spawn();
  };

  TowerEngine.prototype.heightMeters = function () {
    return Math.round(this.floor * TUNING.FLOOR_METERS * 10) / 10;
  };

  TowerEngine.prototype.state = function () {
    return {
      mode: this.mode,
      stage: this.stage ? this.stage.n : null,
      phase: this.phase,
      floor: this.floor,
      score: this.score,
      combo: this.combo,
      maxCombo: this.maxCombo,
      perfects: this.perfects,
      cuts: this.cuts,
      width: this.widthNow(),
      heightM: this.heightMeters(),
      speed: Math.round(this.speedAtFloor() * 10) / 10,
      tolerance: Math.round(this.toleranceNow() * 10) / 10,
      overReason: this.overReason,
      goal: this.goal(),
      x: this.current ? this.current.x : null,
      range: this.current ? this.current.range : null
    };
  };

  /* 검증·스크린샷용: 완벽 배치로 target 층까지 자동으로 쌓는다. */
  TowerEngine.prototype.autoPlay = function (target) {
    var n = 0, guard = 0;
    while (this.floor < target && this.phase === 'moving' && guard++ < 10000) {
      if (this.current) this.current.x = this.top().x;
      this.tap();
      n++;
    }
    return { floors: this.floor, taps: n, phase: this.phase, score: this.score,
      maxCombo: this.maxCombo, perfects: this.perfects };
  };

  var core = {
    TUNING: TUNING,
    ARENA_WIDTH: ARENA_WIDTH,
    SKINS: SKINS,
    ZONES: ZONES,
    TowerEngine: TowerEngine,
    toleranceFor: toleranceFor,
    zoneFor: zoneFor,
    zoneIndexFor: zoneIndexFor,
    clamp: clamp
  };

  global.TowerCore = core;
  global.TowerEngine = TowerEngine;
})(typeof window !== 'undefined' ? window : this);
