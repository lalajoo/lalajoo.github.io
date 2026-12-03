/* ONE-TAP SWING — core.js
   원탭 스윙 물리 엔진 + 무한 모드 생성기 (외부 라이브러리 없음)
   좌표계: x 오른쪽, y 아래. theta = atan2(dy, dx) (앵커 기준). */
(function (global) {
  'use strict';

  var TUNING = {
    G: 1200.0,
    PUMP: 4.2,
    ATTACH_R: 200.0,
    ROPE_MIN: 95.0,
    ROPE_MAX: 160.0,
    OMEGA_MIN: 2.4,
    OMEGA_MAX: 5.4,
    OMEGA_HARD: 9.0,
    PERFECT_A0: 6.0,
    PERFECT_A1: 52.0,
    BOOST: 1.12,
    RELEASE_MIN: 340.0,
    PLAYER_R: 11.0,
    GOAL_R: 50.0,
    PICK_R: 20.0,
    TAP_COOLDOWN: 0.06,
    DT: 1 / 240
  };

  var TAU = Math.PI * 2;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function hypot(x, y) { return Math.sqrt(x * x + y * y); }
  function rnd(x) { return Math.round(x * 10) / 10; }

  function segDist(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    var L2 = dx * dx + dy * dy;
    if (L2 <= 1e-9) return hypot(px - x1, py - y1);
    var t = clamp(((px - x1) * dx + (py - y1) * dy) / L2, 0, 1);
    return hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function anchorPos(a, t) {
    if (!a.mv) return [a.x, a.y];
    var s = Math.sin(a.mv.spd * t + a.mv.ph);
    if (a.mv.axis === 'y') return [a.x, a.y + a.mv.amp * s];
    return [a.x + a.mv.amp * s, a.y];
  }

  // 무한 모드: 결정론적 앵커 배치 (파이썬 검증기와 동일 규칙)
  var OFF4 = [[300, -170], [330, -195], [280, -150], [350, -185]];

  function anchorTypeFor(h) {
    if (h >= 9 && h % 9 === 5) return 'moving';
    if (h >= 5 && h % 7 === 4) return 'fragile';
    return 'normal';
  }
  function moveSpecFor(h) {
    return { amp: rnd(28 + (h * 13) % 17), spd: rnd(0.70 + ((h * 7) % 5) * 0.06),
             ph: rnd((h * 1.7) % TAU), axis: 'x' };
  }

  function World(opts) {
    opts = opts || {};
    this.mode = opts.mode || 'stage';
    this.t = 0;
    this.phase = 'free';
    this.combo = 0;
    this.bestCombo = 0;
    this.perfects = 0;
    this.hops = 0;
    this.taps = 0;
    this.score = 0;
    this.deadReason = '';
    this.attached = -1;
    this.omega = 0;
    this.theta = 0;
    this.rope = 0;
    this.releaseT = -1;
    this.attachT = 0;
    this.missFlash = 0;
    this.pendingTap = 0;
    this.shake = 0;
    this.events = [];
    this.hopPerfect = false;
    this.lastRelease = null;

    if (this.mode === 'stage') {
      var st = opts.stage;
      this.stage = st;
      this.no = st.no;
      this.anchors = st.anchors.map(function (a) {
        var o = {}; for (var k in a) o[k] = a[k]; return o;
      });
      this.hazards = (st.hazards || []).map(function (h) {
        var o = {}; for (var k in h) o[k] = h[k]; return o;
      });
      this.picks = (st.picks || []).map(function (p) {
        var o = {}; for (var k in p) o[k] = p[k]; return o;
      });
      this.goal = st.goal ? { x: st.goal.x, y: st.goal.y } : null;
      this.deathY = st.deathY;
      this.x = st.start[0]; this.y = st.start[1];
      this.vx = st.vel[0]; this.vy = st.vel[1];
    } else {
      this.anchors = []; this.hazards = []; this.picks = [];
      this.goal = null;
      this.x = 0; this.y = 0;
      this.vx = 520; this.vy = -560;
      this.deathY = 1400;
      this.autoPlan = true;
      this.ensureAhead();
    }
    this.startY = this.y;
  }

  World.prototype = {
    anchorPos: function (i) { return anchorPos(this.anchors[i], this.t); },

    thetaDeg: function () {
      var d = this.theta * 180 / Math.PI % 360;
      return d < 0 ? d + 360 : d;
    },

    inSweet: function () {
      var d = this.thetaDeg();
      return d >= TUNING.PERFECT_A0 && d <= TUNING.PERFECT_A1;
    },

    attachable: function () {
      var best = -1, bestScore = 1e9;
      for (var i = 0; i < this.anchors.length; i++) {
        var a = this.anchors[i];
        if (a.used) continue;
        var p = anchorPos(a, this.t);
        var dx = p[0] - this.x, dy = p[1] - this.y;
        var dist = hypot(dx, dy);
        if (dist > TUNING.ATTACH_R || dist < 1e-6) continue;
        if (p[1] > this.y - 24) continue;
        if (dx < -70) continue;
        if (i === this.attached && this.t - this.releaseT < 0.45) continue;
        var score = dist - Math.max(0, dx) * 0.28;
        if (score < bestScore) { best = i; bestScore = score; }
      }
      return best;
    },

    tap: function () {
      if (this.phase === 'free') {
        var idx = this.attachable();
        this.taps++;
        if (idx < 0) {
          // 입력 버퍼: 아주 살짝 이른 탭은 0.3초 안에 사거리에 들어오면 자동으로 걸린다
          this.pendingTap = 0.30;
          return false;
        }
        this.pendingTap = 0;
        this._attach(idx);
        return true;
      }
      if (this.phase === 'swing') {
        if (this.t - this.attachT < TUNING.TAP_COOLDOWN) return false;
        this.taps++;
        this._release();
        return true;
      }
      return false;
    },

    _attach: function (idx) {
      var p = anchorPos(this.anchors[idx], this.t);
      var dx = this.x - p[0], dy = this.y - p[1];
      var dist = hypot(dx, dy);
      var L = clamp(dist, TUNING.ROPE_MIN, TUNING.ROPE_MAX);
      var th = Math.atan2(dy, dx);
      var tux = -Math.sin(th), tuy = Math.cos(th);
      var vt = this.vx * tux + this.vy * tuy;
      var om = clamp(Math.abs(vt) / L, TUNING.OMEGA_MIN, TUNING.OMEGA_MAX);
      this.attached = idx;
      this.rope = L;
      this.theta = th;
      this.omega = -om;
      this.x = p[0] + L * Math.cos(th);
      this.y = p[1] + L * Math.sin(th);
      this._syncVel();
      this.phase = 'swing';
      this.attachT = this.t;
      this.hopPerfect = false;
      this.events.push('attach');
    },

    _syncVel: function () {
      this.vx = -Math.sin(this.theta) * this.omega * this.rope;
      this.vy = Math.cos(this.theta) * this.omega * this.rope;
    },

    _release: function () {
      var speed = Math.abs(this.omega) * this.rope;
      if (speed < TUNING.RELEASE_MIN) speed = TUNING.RELEASE_MIN;
      var perfect = this.inSweet();
      if (perfect) {
        speed *= TUNING.BOOST;
        this.perfects++;
        this.combo++;
        if (this.combo > this.bestCombo) this.bestCombo = this.combo;
        this.score += 25 * Math.min(this.combo, 9);
        this.events.push('perfect');
      } else {
        this.combo = 0;
        this.events.push('release');
      }
      var ux = Math.sin(this.theta), uy = -Math.cos(this.theta);
      var p = anchorPos(this.anchors[this.attached], this.t);
      this.x = p[0] + this.rope * Math.cos(this.theta);
      this.y = p[1] + this.rope * Math.sin(this.theta);
      this.vx = ux * speed;
      this.vy = uy * speed;
      var a = this.anchors[this.attached];
      if (a.type === 'fragile') { a.used = true; a.broken = true; }
      this.hopPerfect = perfect;
      this.releaseX = this.x; this.releaseY = this.y;
      this.releaseT = this.t;
      this.hops++;
      this.score += 10;
      this.phase = 'free';
      this.attached = -1;
      this.shake = perfect ? 6 : 3;
      if (this.mode === 'endless') {
        this.deathY = Math.max(this.deathY, this.y + 1250);
        if (this.autoPlan) this.ensureAhead();
      }
    },

    hazardHit: function () {
      var r = TUNING.PLAYER_R;
      for (var i = 0; i < this.hazards.length; i++) {
        var h = this.hazards[i];
        if (h.kind === 'spike') {
          if (hypot(this.x - h.x, this.y - h.y) < (h.r || 16) + r) return true;
        } else if (segDist(this.x, this.y, h.x1, h.y1, h.x2, h.y2) < (h.w || 7) + r) {
          return true;
        }
      }
      return false;
    },

    pickCheck: function () {
      for (var i = 0; i < this.picks.length; i++) {
        var p = this.picks[i];
        if (p.taken) continue;
        if (hypot(this.x - p.x, this.y - p.y) < TUNING.PICK_R) {
          p.taken = true;
          this.score += p.kind === 'star' ? 15 : 5;
          this.events.push('pick');
        }
      }
    },

    step: function (dt) {
      if (this.phase === 'clear' || this.phase === 'dead' || this.phase === 'ready') return;
      this.t += dt;
      if (this.missFlash > 0) this.missFlash -= dt;
      if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 22);
      if (this.phase === 'free') {
        this.vy += TUNING.G * dt;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        if (this.pendingTap > 0) {
          this.pendingTap -= dt;
          var pi = this.attachable();
          if (pi >= 0) { this.pendingTap = 0; this._attach(pi); }
          else if (this.pendingTap <= 0) { this.missFlash = 0.3; this.events.push('miss'); }
        }
      } else if (this.phase === 'swing') {
        var p = anchorPos(this.anchors[this.attached], this.t);
        var alpha = TUNING.G * Math.cos(this.theta) / this.rope - TUNING.PUMP;
        this.omega = clamp(this.omega + alpha * dt, -TUNING.OMEGA_HARD, -0.6);
        this.theta += this.omega * dt;
        this.x = p[0] + this.rope * Math.cos(this.theta);
        this.y = p[1] + this.rope * Math.sin(this.theta);
        this._syncVel();
      }

      this.pickCheck();
      if (this.goal && hypot(this.x - this.goal.x, this.y - this.goal.y) < TUNING.GOAL_R) {
        this.phase = 'clear';
        this.score += 100;
        this.events.push('clear');
        return;
      }
      if (this.hazardHit()) { this._die('hazard'); return; }
      if (this.y > this.deathY) { this._die('fall'); }
    },

    _die: function (why) {
      this.phase = 'dead';
      this.deadReason = why;
      this.events.push('dead');
    },

    canAttach: function () { return this.phase === 'free' && this.attachable() >= 0; },

    // ---------------- 무한 모드 ----------------
    freeSamples: function (dur, step) {
      var out = [];
      var p = this.clone();
      p.autoPlan = false;
      var acc = 0;
      var n = Math.floor(dur / TUNING.DT);
      for (var i = 0; i < n; i++) {
        p.step(TUNING.DT);
        acc += TUNING.DT;
        if (p.phase !== 'free') break;
        if (acc >= step - 1e-9) { acc = 0; out.push([p.x, p.y, p.t, p.vy]); }
      }
      return out;
    },

    tryHop: function (anchor) {
      var p = this.clone();
      p.autoPlan = false;
      p.anchors.push(anchor);
      var dBefore = 360;
      var t0 = p.t;
      while (p.t - t0 < 3.0) {
        if (p.phase === 'swing') dBefore = p.thetaDeg();
        p.step(TUNING.DT);
        if (p.phase === 'dead') return null;
        if (p.phase === 'free' && p.vy > 30 && p.canAttach()) { p.tap(); continue; }
        if (p.phase === 'swing' && p.t - p.attachT > 0.05) {
          var d = p.thetaDeg();
          if (dBefore > TUNING.PERFECT_A1 && d <= TUNING.PERFECT_A1) {
            p.tap();
            return { world: p, dx: p.releaseX - this.x, dy: p.releaseY - this.y,
                     speed: hypot(p.vx, p.vy) };
          }
        }
      }
      return null;
    },

    candPositions: function () {
      var samples = this.freeSamples(1.35, 0.06);
      var out = [];
      var CANDS = [[0, 130], [32, 146], [46, 116], [-16, 140]];
      for (var si = 2; si < samples.length; si += 2) {
        for (var oi = 0; oi < CANDS.length; oi++) {
          out.push([samples[si][0] + CANDS[oi][0], samples[si][1] - CANDS[oi][1]]);
        }
      }
      return out;
    },

    planNext: function () {
      var h = this.hops;
      var type = anchorTypeFor(h);
      var mv = type === 'moving' ? moveSpecFor(h) : null;
      var cands = this.candPositions();
      var best = null, bestScore = -1e18;
      for (var i = 0; i < cands.length; i++) {
        var a = { x: rnd(cands[i][0]), y: rnd(cands[i][1]), r: 15, type: type };
        if (mv) a.mv = mv;
        var r = this.tryHop(a);
        if (!r) continue;
        if (r.dx < 200 || r.dx > 470) continue;
        var sc = -Math.abs(r.dx - 350) * 1.6 - Math.abs(r.dy + 95) * 0.4;
        if (sc > bestScore) { bestScore = sc; best = a; }
      }
      return best;
    },

    firstAnchor: function () {
      var px = this.x + 520 * 0.42;
      var py = this.y + (-560 * 0.42 + (TUNING.G / 2) * 0.42 * 0.42);
      var dys = [-130, -150, -110, -170, -90];
      for (var i = 0; i < dys.length; i++) {
        var a = { x: rnd(px), y: rnd(py + dys[i]), r: 15, type: 'normal' };
        if (this.tryHop(a)) return a;
      }
      return { x: rnd(px), y: rnd(py - 130), r: 15, type: 'normal' };
    },

    ensureAhead: function () {
      while (this.anchors.length < this.hops + 1) {
        var a = this.anchors.length ? this.planNext() : this.firstAnchor();
        if (!a) {
          var last = this.anchors.length ? this.anchors[this.anchors.length - 1] : { x: this.x - 260, y: this.y - 260 };
          a = { x: rnd(last.x + 340), y: rnd(last.y - 60), r: 15, type: 'normal' };
        }
        var clean = JSON.parse(JSON.stringify(a));
        delete clean.used; delete clean.broken;
        this.anchors.push(clean);
      }
      // 화면에 보여줄 다음 앵커 하나를 미리 계획 (부착 불가한 예고용)
      if (!this.preview && this.phase === 'free') {
        var pv = this.planNext();
        if (pv) { delete pv.used; delete pv.broken; this.preview = pv; }
      }
    },

    clone: function () {
      var w = Object.create(World.prototype);
      for (var k in this) {
        var v = this[k];
        if (Array.isArray(v)) {
          w[k] = v.map(function (o) { return (o && typeof o === 'object') ? JSON.parse(JSON.stringify(o)) : o; });
        } else { w[k] = v; }
      }
      w.events = [];
      return w;
    }
  };

  global.SwingCore = {
    TUNING: TUNING,
    World: World,
    segDist: segDist,
    anchorPos: anchorPos,
    anchorTypeFor: anchorTypeFor,
    moveSpecFor: moveSpecFor,
    DT: TUNING.DT
  };
})(window);
