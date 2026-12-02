/* ============================================================================
 * SEESAW BALANCE — 물리 코어 (DOM 없음)
 * 1) 시소 각도  : 감쇠 스프링 + 중력 토크 + 바람 토크
 * 2) 블록 기둥  : 경사면 마찰(정지/운동)로 미끄러짐, 기둥끼리 1D 충돌
 * 3) 낙하/적재  : 미리보기(preview) → 확정(land)
 * 같은 수식을 verify_game.py 가 파이썬으로 재현해 교차 검증합니다.
 * ========================================================================== */
(function (global) {
  'use strict';

  var T = global.SEESAW_TUNING;
  var SPECS = T.BLOCK_SPECS;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function specOf(mass) { return SPECS[String(mass)] || SPECS['3']; }

  function SeesawSim(opts) {
    opts = opts || {};
    this.L = opts.L != null ? opts.L : 1;
    this.tiltLimit = opts.tiltLimit != null ? opts.tiltLimit : 0.62;
    this.wind = opts.wind != null ? opts.wind : 0;
    this.friction = opts.friction != null ? opts.friction : 1;
    this.maxStack = opts.maxStack != null ? opts.maxStack : T.MAX_STACK_DEFAULT;
    this.windPhase = opts.windPhase != null ? opts.windPhase : 0;
    this.reset();
  }

  SeesawSim.prototype.reset = function () {
    this.theta = 0;
    this.omega = 0;
    this.t = 0;
    this.cols = [];
    this.idSeq = 1;
    this.fallen = [];
    this.landedTotal = 0;
    this.lastLand = null;
  };

  SeesawSim.prototype.totalMass = function () {
    var m = 0;
    for (var i = 0; i < this.cols.length; i++) m += this.cols[i].mass;
    return m;
  };

  SeesawSim.prototype.moment = function () {
    var s = 0;
    for (var i = 0; i < this.cols.length; i++) s += this.cols[i].mass * this.cols[i].x;
    return s;
  };

  SeesawSim.prototype.inertia = function () {
    var I = T.INERTIA_BASE + T.PLANK_MASS * this.L * this.L / 3;
    for (var i = 0; i < this.cols.length; i++) {
      var c = this.cols[i];
      I += c.mass * c.x * c.x;
    }
    return Math.max(0.15, I);
  };

  SeesawSim.prototype.blockCount = function () {
    var n = 0;
    for (var i = 0; i < this.cols.length; i++) n += this.cols[i].blocks.length;
    return n;
  };

  SeesawSim.prototype.columnAt = function (x, width) {
    var best = null, bestD = Infinity;
    for (var i = 0; i < this.cols.length; i++) {
      var c = this.cols[i];
      var reach = (c.w + (width || 0)) * 0.5 * 0.92;
      var d = Math.abs(x - c.x);
      if (d <= reach && d < bestD) { best = c; bestD = d; }
    }
    return best;
  };

  /* ---- 미리보기: 떨어뜨리면 어디에 얹히는가 ---------------------------- */
  SeesawSim.prototype.preview = function (mass, x) {
    var s = specOf(mass);
    var col = this.columnAt(x, s.w * 0.55);
    if (col) {
      if (col.blocks.length >= this.maxStack) {
        return { mode: 'full', colId: col.id, x: col.x, level: col.blocks.length,
                 bottom: col.height, w: s.w, h: s.h, mass: mass };
      }
      return { mode: 'stack', colId: col.id, x: col.x, level: col.blocks.length,
               bottom: col.height, w: s.w, h: s.h, mass: mass };
    }
    if (Math.abs(x) > this.L + 1e-6) {
      return { mode: 'miss', colId: 0, x: x, level: 0, bottom: 0,
               w: s.w, h: s.h, mass: mass };
    }
    return { mode: 'plank', colId: 0, x: x, level: 0, bottom: 0,
             w: s.w, h: s.h, mass: mass };
  };

  /* ---- 착지 확정: 질량 추가 + 살짝 흔들림 ------------------------------ */
  SeesawSim.prototype.land = function (mass, x, targetColId) {
    var s = specOf(mass);
    var col = null;
    if (targetColId) {
      for (var i = 0; i < this.cols.length; i++) {
        if (this.cols[i].id === targetColId) { col = this.cols[i]; break; }
      }
    }
    if (!col) col = this.columnAt(x, s.w * 0.55);
    if (col && col.blocks.length >= this.maxStack) col = null;

    var level, snappedX;
    if (col) {
      level = col.blocks.length;
      col.blocks.push({ m: mass, w: s.w, h: s.h });
      col.mass += mass;
      col.height += s.h;
      if (s.w > col.w) col.w = s.w;
      snappedX = col.x;
    } else {
      level = 0;
      snappedX = clamp(x, -this.L, this.L);
      col = {
        id: this.idSeq++, x: snappedX, vx: 0, w: s.w, mass: mass, height: s.h,
        blocks: [{ m: mass, w: s.w, h: s.h }], bornAt: this.t, sway: 0
      };
      this.cols.push(col);
    }
    this.landedTotal++;
    this.lastLand = { mass: mass, x: snappedX, level: level, colId: col.id, t: this.t };
    this.omega = clamp(this.omega + clamp(mass * snappedX * T.LAND_KICK,
      -T.LAND_KICK_MAX, T.LAND_KICK_MAX), -T.MAX_OMEGA, T.MAX_OMEGA);
    return this.lastLand;
  };

  /* ---- 한 스텝 --------------------------------------------------------- */
  SeesawSim.prototype.step = function (dt) {
    var i, j, c;
    this.t += dt;

    /* 각도 역학 ---------------------------------------------------------- */
    var I = this.inertia();
    var damp = 2 * T.ZETA * Math.sqrt(T.SPRING * I);
    var tauG = T.G * Math.cos(this.theta) * this.moment();
    var tauW = this.wind * Math.sin(this.t * T.WIND_FREQ + this.windPhase);
    var alpha = (tauG - T.SPRING * this.theta - damp * this.omega + tauW) / I;
    this.omega = clamp(this.omega + alpha * dt, -T.MAX_OMEGA, T.MAX_OMEGA);
    this.theta = clamp(this.theta + this.omega * dt, -T.MAX_THETA, T.MAX_THETA);

    /* 기둥 미끄러짐 ------------------------------------------------------- */
    var gpar = T.G * Math.sin(this.theta);
    var cosT = Math.cos(this.theta);
    var muS = T.MU_STATIC * this.friction;
    var muK = T.MU_KINETIC * this.friction;
    for (i = 0; i < this.cols.length; i++) {
      c = this.cols[i];
      var a = 0;
      if (Math.abs(c.vx) > T.SLIDE_STOP) {
        a = gpar - (c.vx > 0 ? 1 : -1) * muK * T.G * cosT;
      } else {
        c.vx = 0;
        if (Math.abs(gpar) > muS * T.G * cosT) {
          a = gpar - (gpar > 0 ? 1 : -1) * muK * T.G * cosT;
        }
      }
      c.vx = clamp(c.vx + a * dt, -T.MAX_SLIDE, T.MAX_SLIDE);
      if (c.vx !== 0) c.x += c.vx * dt;
      c.sway = Math.min(1, Math.abs(c.vx) * 2.2);
    }

    /* 기둥끼리 충돌 ------------------------------------------------------- */
    var order = this.cols.slice().sort(function (p, q) {
      return p.x === q.x ? p.id - q.id : p.x - q.x;
    });
    for (var iter = 0; iter < 3; iter++) {
      for (i = 0; i < order.length - 1; i++) {
        var a1 = order[i], b1 = order[i + 1];
        var minD = (a1.w + b1.w) * 0.5;
        var d = b1.x - a1.x;
        if (d < minD) {
          var overlap = minD - d;
          var total = a1.mass + b1.mass;
          var wa = b1.mass / total, wb = a1.mass / total;
          a1.x -= overlap * wa * 0.5;
          b1.x += overlap * wb * 0.5;
          if (b1.vx - a1.vx < 0) {
            var avg = (a1.vx * a1.mass + b1.vx * b1.mass) / total;
            a1.vx = avg; b1.vx = avg;
          }
        }
      }
    }

    /* 시소 밖으로 떨어짐 -------------------------------------------------- */
    var keep = [];
    for (i = 0; i < this.cols.length; i++) {
      c = this.cols[i];
      if (Math.abs(c.x) > this.L) {
        this.fallen.push({
          id: c.id, x: c.x, vx: c.vx, w: c.w,
          height: c.height, mass: c.mass, blocks: c.blocks.slice(),
          reason: 'edge'
        });
      } else {
        keep.push(c);
      }
    }
    this.cols = keep;

    /* 각도가 한계를 넘으면 게임오버 신호 -------------------------------- */
    this.overtilt = Math.abs(this.theta) >= this.tiltLimit;
    return this;
  };

  /* ---- 놓을 자리가 하나라도 남아 있는가 -------------------------------- */
  SeesawSim.prototype.canPlaceAny = function (mass) {
    var step = 0.015;
    for (var x = -this.L; x <= this.L + 1e-9; x += step) {
      var p = this.preview(mass, x);
      if (p.mode === 'plank' || p.mode === 'stack') return true;
    }
    return false;
  };

  /* ---- 렌더용 배치: 기둥 안 블록들의 수직 오프셋 ----------------------- */
  SeesawSim.blockLayout = function (col) {
    var out = [], n = 0;
    for (var i = 0; i < col.blocks.length; i++) {
      var b = col.blocks[i];
      out.push({ b: b, n: n + b.h * 0.5, level: i });
      n += b.h;
    }
    return out;
  };

  SeesawSim.specOf = specOf;

  global.SeesawSim = SeesawSim;
})(typeof window !== 'undefined' ? window : globalThis);
