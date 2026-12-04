/* ==========================================================================
   원터치 드리프트 · ONE-TOUCH DRIFT — 게임 코어
   DOM 을 전혀 모르는 순수 상태 머신. game.js 가 그리기/소리만 담당한다.
   같은 규칙을 tools/model.py 가 그대로 재현해 자동 검증한다.
   --------------------------------------------------------------------------
   화면을 꾹 누르면 차가 오른쪽(코너 안쪽)으로 부드럽게 드리프트하고,
   손을 떼면 그 방향으로 직진한다. 코스는 모두 시계방향(오른쪽 코너)이라
   버튼이 하나뿐이어도 5초 만에 코너를 돌 수 있다.

   트랙은 중심점 기준 반경 함수로 닫힌 코스를 만든다.
     se(θ)  = 1 / (|cosθ|^p + |sinθ|^p)^(1/p)      (초타원: 직선 + 둥근 코너)
     R(t)   = R0 · se(2πt) · (1 + Σ a·cos(2πk·t + φ))
     점(t)  = (cx + R·cos(2πt), cy + R·sin(2πt))
   t 가 커지는 방향이 화면상 시계방향이다.
   ========================================================================== */
(function (global) {
  "use strict";

  var TAU = Math.PI * 2;

  var TUNING = {
    "dt": 1 / 60,
    "carLen": 42, "carW": 22, "carR": 15,
    "steerUp": 8.0, "steerDown": 6.5,
    "vFactorRef": 150, "vFactorMin": 0.42, "vFactorMax": 1.08,
    "assist": 0.35, "hvRate": 8.0, "slipBase": 0.08, "slipGain": 0.20, "slipRef": 320,
    "slipDrag": 0.10, "spinMax": 0.78, "spinRecover": 3.2, "lineAssist": 0.0, "lineMax": 0.0,
    "startSpeed": 130,
    "driftSpeedMin": 90, "driftSlipMin": 0.09, "driftCornerDrag": 0.16,
    "chargeRate": 0.50, "chargeSlipGain": 1.2, "chargeDecay": 0.50, "chargeMin": 0.42,
    "boostDur": 0.95, "boostMult": 1.28, "boostPop": 92, "boostAccel": 140,
    "coinR": 30, "wallSlow": 0.80, "wallSoft": 0.93, "wallScrub": 95, "wallScrubSteer": 80,
    "wallPenalty": 0.5, "wallPenaltySoft": 0.15, "wallHardAngle": 0.30,
    "checkEvery": 0.25, "checkBonus": 2.5,
    "driftScore": 1.35, "comboStep": 0.22, "comboMax": 2.4,
    "rallyTime": 30, "rallyCheck": 2.0
  };

  /* --- 차량 5종 --------------------------------------------------------- */
  var CARS = [
    {"id": "cruiser", "name": "크루저", "tag": "밸런스", "cost": 0,
     "vmax": 322, "accel": 205, "turn": 2.05, "grip": 1.00,
     "body": "#2f9de0", "trim": "#f7fbff", "accent": "#ffd24a"},
    {"id": "buggy", "name": "샌드버기", "tag": "드리프트", "cost": 400,
     "vmax": 306, "accel": 200, "turn": 2.30, "grip": 1.28,
     "body": "#f08b32", "trim": "#fff2d8", "accent": "#48c0a0"},
    {"id": "speed", "name": "리프 스피드", "tag": "스피드", "cost": 900,
     "vmax": 366, "accel": 232, "turn": 1.90, "grip": 0.90,
     "body": "#e0492f", "trim": "#ffe9e2", "accent": "#2b3a55"},
    {"id": "racer", "name": "팜 레이서", "tag": "핸들링", "cost": 1400,
     "vmax": 330, "accel": 215, "turn": 2.36, "grip": 0.84,
     "body": "#2fb56b", "trim": "#eefbf2", "accent": "#ffdf6b"},
    {"id": "gold", "name": "골드 웨이브", "tag": "올라운드", "cost": 2400,
     "vmax": 380, "accel": 250, "turn": 2.30, "grip": 0.94,
     "body": "#f4c435", "trim": "#fffbe8", "accent": "#1f7a8c"}
  ];

  /* --- 스테이지 5종 ----------------------------------------------------- */
  var TRACKS = [
    {"id": "beach", "name": "해변 선셋 서킷", "theme": "beach",
     "R0": 545, "p": 4.0, "halfW": 104, "laps": 2, "time": 30,
     "harm": [[2, 0.030, 0.45], [3, 0.020, 1.15]], "coins": 14, "seed": 11,
     "hint": "완만한 바닷가 코스"},
    {"id": "alps", "name": "알프스 헤어핀", "theme": "alps",
     "R0": 500, "p": 5.0, "halfW": 86, "laps": 2, "time": 30,
     "harm": [[2, 0.050, 0.90], [4, 0.025, 0.25], [6, 0.012, 1.70]], "coins": 16, "seed": 23,
     "hint": "연속 헤어핀 · 꾹 참았다 놓기"},
    {"id": "canyon", "name": "사막 캐년", "theme": "desert",
     "R0": 520, "p": 4.5, "halfW": 92, "laps": 2, "time": 28,
     "harm": [[2, 0.030, 2.10], [3, 0.030, 0.30], [5, 0.015, 1.40]], "coins": 16, "seed": 37,
     "hint": "긴 직선 뒤 급코너"},
    {"id": "city", "name": "도심 야경", "theme": "city",
     "R0": 505, "p": 5.5, "halfW": 84, "laps": 2, "time": 27,
     "harm": [[2, 0.040, 1.60], [4, 0.025, 0.60], [3, 0.020, 2.60]], "coins": 18, "seed": 41,
     "hint": "좁은 골목 코너"},
    {"id": "sky", "name": "스카이 브릿지", "theme": "sky",
     "R0": 490, "p": 4.0, "halfW": 80, "laps": 3, "time": 38,
     "harm": [[2, 0.045, 0.20], [3, 0.025, 1.90], [5, 0.015, 0.80]], "coins": 20, "seed": 53,
     "hint": "구름 위 3랩 스릴"}
  ];

  /* ====================================================================== */
  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }

  function wrapPi(a) {
    a = a % TAU;
    if (a > Math.PI) a -= TAU;
    if (a < -Math.PI) a += TAU;
    return a;
  }

  function wrap01(t) {
    t = t % 1;
    if (t < 0) t += 1;
    return t;
  }

  /* 두 언어에서 비트 단위로 같은 LCG */
  function nextRng(s) {
    s.r = (Math.imul(1664525, s.r) + 1013904223) >>> 0;
    return s.r / 4294967296;
  }

  /* ====================================================================== */
  /* 트랙                                                                   */
  /* ====================================================================== */
  function trackRadius(tr, t) {
    var th = TAU * t;
    var c = Math.abs(Math.cos(th));
    var sn = Math.abs(Math.sin(th));
    var se = 1 / Math.pow(Math.pow(c, tr.p) + Math.pow(sn, tr.p), 1 / tr.p);
    var r = tr.R0 * se;
    for (var i = 0; i < tr.harm.length; i++) {
      var h = tr.harm[i];
      r *= 1 + h[1] * Math.cos(TAU * h[0] * t + h[2]);
    }
    return r;
  }

  function trackPoint(tr, t) {
    var th = TAU * t;
    var r = trackRadius(tr, t);
    return [tr.cx + r * Math.cos(th), tr.cy + r * Math.sin(th)];
  }

  function trackTangent(tr, t) {
    var e = 0.0005;
    var a = trackPoint(tr, wrap01(t - e));
    var b = trackPoint(tr, wrap01(t + e));
    var dx = b[0] - a[0], dy = b[1] - a[1];
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    return [dx / len, dy / len];
  }

  function trackAngle(tr, t) {
    var v = trackTangent(tr, t);
    return Math.atan2(v[1], v[0]);
  }

  function tOfPoint(tr, x, y) {
    return wrap01(Math.atan2(y - tr.cy, x - tr.cx) / TAU);
  }

  function lateralOf(tr, x, y, t) {
    var dx = x - tr.cx, dy = y - tr.cy;
    return Math.sqrt(dx * dx + dy * dy) - trackRadius(tr, t);
  }

  function measureKappa(tr, N) {
    N = N || 600;
    var kmin = 1e9;
    for (var i = 0; i < N; i++) {
      var t = i / N, e = 0.001;
      var p0 = trackPoint(tr, wrap01(t - e));
      var p1 = trackPoint(tr, t);
      var p2 = trackPoint(tr, wrap01(t + e));
      var ax = p1[0] - p0[0], ay = p1[1] - p0[1];
      var bx = p2[0] - p1[0], by = p2[1] - p1[1];
      var cross = ax * by - ay * bx;
      var d3 = Math.pow((ax * ax + ay * ay) * (bx * bx + by * by) * (ax * ax + ay * ay), 0.5);
      var kappa = d3 > 0 ? cross / d3 : 0;
      if (kappa < kmin) kmin = kappa;
    }
    return kmin;
  }

  function makeTrack(spec) {
    var tr = {
      "id": spec.id, "name": spec.name, "theme": spec.theme,
      "R0": spec.R0, "p": spec.p, "cx": 0, "cy": 0, "halfW": spec.halfW,
      "laps": spec.laps, "time": spec.time, "hint": spec.hint || "",
      "harm": [], "coins": [], "len": 0, "pts": [], "minKappa": 0
    };
    var i, h, j;
    for (i = 0; i < spec.harm.length; i++) {
      h = spec.harm[i];
      tr.harm.push([h[0], h[1], h[2]]);
    }

    /* 왼쪽 코너가 생기면 하모닉을 줄여 다시 만든다 (시계방향 보장) */
    var kmin = measureKappa(tr);
    var guard = 0;
    while (kmin < -0.0015 && guard < 8) {
      for (j = 0; j < tr.harm.length; j++) tr.harm[j][1] *= 0.72;
      kmin = measureKappa(tr);
      guard++;
    }
    tr.minKappa = kmin;

    var N = 900, prev = null, len = 0, p;
    for (i = 0; i < N; i++) {
      p = trackPoint(tr, i / N);
      tr.pts.push(p);
      if (prev) len += Math.sqrt((p[0] - prev[0]) * (p[0] - prev[0]) + (p[1] - prev[1]) * (p[1] - prev[1]));
      prev = p;
    }
    var first = tr.pts[0];
    len += Math.sqrt((first[0] - prev[0]) * (first[0] - prev[0]) + (first[1] - prev[1]) * (first[1] - prev[1]));
    tr.len = len;

    /* 코인: 3~5개씩 줄지어, 차선 안쪽으로 살짝 */
    var rs = {"r": (spec.seed | 0) || 1};
    var n = spec.coins || 14;
    var groups = Math.max(3, Math.floor(n / 4));
    var per = Math.floor(n / groups);
    for (var g = 0; g < groups; g++) {
      var gt = wrap01(0.05 + (g + 0.5) / groups + (nextRng(rs) - 0.5) * 0.03);
      var off = (nextRng(rs) * 2 - 1) * 0.30;
      for (j = 0; j < per; j++) {
        var ct = wrap01(gt + j * 0.011);
        var pt = trackPoint(tr, ct);
        var rad = trackRadius(tr, ct);
        var ux = (pt[0] - tr.cx) / rad, uy = (pt[1] - tr.cy) / rad;
        tr.coins.push({"t": ct, "x": pt[0] + ux * off * tr.halfW,
                       "y": pt[1] + uy * off * tr.halfW, "got": false});
      }
    }
    return tr;
  }

  function rallySpec(seed, level) {
    var s = {"r": (seed | 0) || 7};
    var R0 = 470 + nextRng(s) * 90;
    var harm = [];
    var k2 = 0.075 + nextRng(s) * 0.055;
    var k3 = 0.035 + nextRng(s) * 0.06;
    var k4 = 0.02 + nextRng(s) * 0.045;
    harm.push([2, k2, nextRng(s) * TAU]);
    harm.push([3, k3, nextRng(s) * TAU]);
    harm.push([4, k4, nextRng(s) * TAU]);
    if (level > 3) harm.push([5, 0.02 + nextRng(s) * 0.03, nextRng(s) * TAU]);
    return {
      "id": "rally", "p": 3.6 + nextRng(s) * 1.8, "name": "무한 랠리",
      "theme": ["beach", "desert", "alps", "sky", "city"][level % 5],
      "R0": R0, "halfW": 86, "laps": 1, "time": 0, "hint": "끝없는 코스",
      "harm": harm, "coins": 12 + Math.min(10, level | 0), "seed": (seed | 0) + 17
    };
  }

  /* ====================================================================== */
  function carById(id) {
    for (var i = 0; i < CARS.length; i++) if (CARS[i].id === id) return CARS[i];
    return CARS[0];
  }

  function trackById(id) {
    for (var i = 0; i < TRACKS.length; i++) if (TRACKS[i].id === id) return TRACKS[i];
    return TRACKS[0];
  }

  function newRun(opts) {
    opts = opts || {};
    var mode = opts.mode === "rally" ? "rally" : "stage";
    var car = opts.carDef || carById(opts.car || "cruiser");
    var spec = opts.spec || (mode === "rally"
      ? rallySpec(opts.seed || 7, 0)
      : trackById(opts.trackId || "beach"));
    var tr = makeTrack(spec);
    var t0 = 0.012;
    var ang = trackAngle(tr, t0);
    var p = trackPoint(tr, t0);
    return {
      "mode": mode, "track": tr, "car": car,
      "x": p[0], "y": p[1], "h": ang, "hv": ang,
      "v": opts.standing ? 0 : TUNING.startSpeed, "steer": 0, "hold": false,
      "t": t0, "lastT": t0, "prog": 0, "lapsDone": 0,
      "timeLeft": mode === "rally" ? TUNING.rallyTime : spec.time,
      "checkNext": TUNING.checkEvery, "phase": "play", "paused": false,
      "score": 0, "coinCount": 0, "combo": 0, "bestCombo": 0,
      "charge": 0, "boost": 0, "wallHits": 0, "boosts": 0, "drifting": false,
      "wallCool": 0, "wasDrifting": false, "hPrev": false,
      "driftSamples": 0, "slip": 0, "events": [], "level": opts.level || 0,
      "seed": spec.seed, "time": 0, "startTime": spec.time || 0,
      "laps": spec.laps, "cleared": false, "countdown": opts.countdown || 0,
      "hits": []
    };
  }

  function emit(s, name, data) {
    s.events.push({"n": name, "d": data === undefined ? null : data});
  }

  function vmaxOf(s) {
    var m = 1 + (s.mode === "rally" ? Math.min(0.28, s.lapsDone * 0.025) : 0);
    return s.car.vmax * m * (s.boost > 0 ? TUNING.boostMult : 1);
  }

  function setInput(s, hold) {
    s.hold = !!hold;
  }

  function step(s, dt) {
    dt = dt || TUNING.dt;
    if (s.phase !== "play" || s.paused) return;
    if (s.countdown > 0) {
      s.countdown -= dt;
      if (s.countdown <= 0) emit(s, "go");
      return;
    }
    s.time += dt;

    var T = TUNING;
    var wasHold = s.hPrev;

    /* 1. 조향 */
    var target = s.hold ? 1 : 0;
    var rate = s.hold ? T.steerUp : T.steerDown;
    var d = target - s.steer;
    if (d > rate * dt) d = rate * dt;
    if (d < -rate * dt) d = -rate * dt;
    s.steer += d;

    /* 2. 차체 회전 — 오른쪽(+)이 코너 안쪽 */
    var vf = clamp(s.v / T.vFactorRef, T.vFactorMin, T.vFactorMax);
    s.h = wrapPi(s.h + s.car.turn * s.steer * vf * dt);

    /* 3. 손을 뗐을 때 아주 약한 노면 정렬 */
    if (s.steer < 0.18) {
      var want = trackAngle(s.track, wrap01(s.t + 0.004));
      var err = wrapPi(want - s.h);
      var asst = T.assist * dt;
      if (err > asst) err = asst;
      if (err < -asst) err = -asst;
      s.h = wrapPi(s.h + err);
    }

    /* 4. 속도 벡터가 차체보다 조금 뒤처진다 = 드리프트 */
    var slipT = s.steer * (T.slipBase + T.slipGain * clamp(s.v / T.slipRef, 0, 1)) * s.car.grip;
    var dh = wrapPi((s.h - slipT) - s.hv);
    var gstep = T.hvRate * dt;
    if (dh > gstep) dh = gstep;
    if (dh < -gstep) dh = -gstep;
    s.hv = wrapPi(s.hv + dh);

    /* 너무 크게 미끄러지면 차체가 그립을 되찾는다 (스핀 방지) */
    var sp = wrapPi(s.h - s.hv);
    if (Math.abs(sp) > T.spinMax) {
      var rec = Math.min(Math.abs(sp) - T.spinMax, T.spinRecover * dt);
      s.h = wrapPi(s.h - (sp > 0 ? rec : -rec));
    }

    /* 5. 가속 */
    var vmax = vmaxOf(s);
    var accel = s.car.accel * (s.boost > 0 ? 1.35 : 1) + (s.boost > 0 ? T.boostAccel : 0);
    s.v += (accel - (accel / s.car.vmax) * s.v) * dt;
    s.v *= (1 - T.driftCornerDrag * s.steer * dt - T.slipDrag * s.slip * dt);
    if (s.v > vmax) s.v -= (s.v - vmax) * Math.min(1, 6 * dt);
    if (s.v < 0) s.v = 0;
    if (s.boost > 0) s.boost = Math.max(0, s.boost - dt);

    /* 6. 이동 */
    s.x += Math.cos(s.hv) * s.v * dt;
    s.y += Math.sin(s.hv) * s.v * dt;

    /* 7. 가드레일 */
    var t = tOfPoint(s.track, s.x, s.y);
    var lat = lateralOf(s.track, s.x, s.y, t);
    var limit = s.track.halfW - T.carR;
    var hit = false;
    if (lat > limit) { lat = limit; hit = true; }
    if (lat < -limit) { lat = -limit; hit = true; }
    if (hit) {
      var rad = trackRadius(s.track, t);
      var th = TAU * t;
      var ux = Math.cos(th), uy = Math.sin(th);
      var nu = rad + lat;
      s.x = s.track.cx + ux * nu;
      s.y = s.track.cy + uy * nu;
      var tx = -uy, ty = ux;
      var vr = Math.cos(s.hv) * ux + Math.sin(s.hv) * uy;
      var vt = Math.cos(s.hv) * tx + Math.sin(s.hv) * ty;
      if ((lat > 0 && vr > 0) || (lat < 0 && vr < 0)) vr = -vr * 0.25;
      vt *= 0.90;
      var nvx = tx * vt + ux * vr;
      var nvy = ty * vt + uy * vr;
      if (Math.abs(nvx) + Math.abs(nvy) > 1e-9) s.hv = Math.atan2(nvy, nvx);
      s.h = wrapPi(s.hv + wrapPi(s.h - s.hv) * 0.55);
      s.combo = 0;
      if (s.wallCool <= 0) {
        var ang = Math.asin(Math.min(1, Math.abs(vr) / Math.max(1, s.v)));
        var hard = ang > T.wallHardAngle;
        s.v *= hard ? T.wallSlow : T.wallSoft;
        s.wallHits++;
        s.wallCool = 0.35;
        s.hits.push({"x": s.x, "y": s.y, "life": 0.5});
        var pen = hard ? T.wallPenalty : T.wallPenaltySoft;
        s.timeLeft -= pen;
        emit(s, "wall", pen);
      }
      var cap = T.wallScrub + T.wallScrubSteer * s.steer;
      if (s.v > cap) s.v = cap + (s.v - cap) * 0.45;
    }
    if (s.wallCool > 0) s.wallCool -= dt;

    /* 8. 진행도 */
    var dt2 = wrap01(t - s.t);
    if (dt2 > 0.5) dt2 -= 1;
    if (Math.abs(dt2) < 0.2) {
      s.prog += dt2;
      s.t = t;
    }
    while (s.checkNext <= s.prog && s.checkNext < s.laps + 1e-9) {
      s.timeLeft += s.mode === "rally" ? T.rallyCheck : T.checkBonus;
      emit(s, "check");
      s.checkNext += T.checkEvery;
    }

    /* 9. 코인 */
    for (var i = 0; i < s.track.coins.length; i++) {
      var c = s.track.coins[i];
      if (c.got) continue;
      var cx = c.x - s.x, cy = c.y - s.y;
      if (cx * cx + cy * cy < T.coinR * T.coinR) {
        c.got = true;
        s.coinCount++;
        s.score += 25;
        emit(s, "coin", s.coinCount);
      }
    }

    /* 10. 드리프트 · 부스터 */
    s.slip = Math.abs(wrapPi(s.h - s.hv));
    s.drifting = s.slip > T.driftSlipMin && s.v > T.driftSpeedMin;
    if (s.drifting) {
      s.driftSamples++;
      s.score += s.v * s.slip * T.driftScore * dt * (1 + Math.min(T.comboMax, s.combo * T.comboStep));
    }
    if (s.steer > 0.35 && s.v > 120) {
      s.charge = Math.min(1, s.charge + (T.chargeRate + s.slip * T.chargeSlipGain) * dt);
    } else {
      s.charge = Math.max(0, s.charge - T.chargeDecay * dt);
    }
    if (s.drifting && !s.wasDrifting) {
      s.combo++;
      if (s.combo > s.bestCombo) s.bestCombo = s.combo;
      emit(s, "drift", s.combo);
    }
    s.wasDrifting = s.drifting;

    if (wasHold && !s.hold && s.charge >= T.chargeMin) {
      s.boost = T.boostDur;
      s.v = Math.min(s.car.vmax * T.boostMult, s.v + T.boostPop);
      s.charge = 0;
      s.boosts++;
      s.score += 60;
      emit(s, "boost");
    }
    s.hPrev = s.hold;

    /* 11. 랩 / 완주 */
    if (s.mode === "rally") {
      if (s.prog >= 1) {
        s.prog -= 1;
        s.lapsDone++;
        s.level++;
        var spec = rallySpec((s.seed + 977 * s.lapsDone) | 0, s.level);
        var nt = makeTrack(spec);
        s.track = nt;
        s.seed = spec.seed;
        var st = 0.012;
        var sp = trackPoint(nt, st);
        s.x = sp[0]; s.y = sp[1];
        s.h = trackAngle(nt, st); s.hv = s.h;
        s.t = st; s.lastT = st;
        s.v *= 0.72;
        s.checkNext = s.prog + T.checkEvery;
        emit(s, "newcourse", s.lapsDone);
      }
    } else if (s.prog >= s.laps) {
      s.phase = "done";
      s.cleared = true;
      s.score += 150 + s.timeLeft * 6;
      emit(s, "finish");
      return;
    }

    /* 12. 제한 시간 */
    s.timeLeft -= dt;
    if (s.timeLeft <= 0) {
      s.timeLeft = 0;
      s.phase = "done";
      s.cleared = false;
      emit(s, "timeout");
    }
  }

  /* ====================================================================== */
  var SAVE_KEY = "onetouch.drift.v1";

  function newSave() {
    return {"coins": 0, "cars": ["cruiser"], "car": "cruiser", "clears": {},
            "best": {}, "rallyBest": 0, "rallyLaps": 0, "muted": false, "plays": 0};
  }

  function sanitizeSave(o) {
    var s = newSave(), i;
    if (!o || typeof o !== "object") return s;
    if (typeof o.coins === "number" && isFinite(o.coins)) s.coins = Math.max(0, Math.floor(o.coins));
    if (Array.isArray(o.cars)) {
      for (i = 0; i < o.cars.length; i++) {
        var id = o.cars[i];
        if (typeof id === "string" && carById(id).id === id && s.cars.indexOf(id) < 0) s.cars.push(id);
      }
    }
    if (typeof o.car === "string" && carById(o.car).id === o.car && s.cars.indexOf(o.car) >= 0) s.car = o.car;
    if (o.clears && typeof o.clears === "object") {
      for (i = 0; i < TRACKS.length; i++) if (o.clears[TRACKS[i].id]) s.clears[TRACKS[i].id] = true;
    }
    if (o.best && typeof o.best === "object") {
      for (i = 0; i < TRACKS.length; i++) {
        var b = o.best[TRACKS[i].id];
        if (typeof b === "number" && isFinite(b) && b > 0) s.best[TRACKS[i].id] = Math.floor(b);
      }
    }
    if (typeof o.rallyBest === "number" && isFinite(o.rallyBest)) s.rallyBest = Math.max(0, Math.floor(o.rallyBest));
    if (typeof o.rallyLaps === "number" && isFinite(o.rallyLaps)) s.rallyLaps = Math.max(0, Math.floor(o.rallyLaps));
    s.muted = !!o.muted;
    if (typeof o.plays === "number" && isFinite(o.plays)) s.plays = Math.max(0, Math.floor(o.plays));
    return s;
  }

  function stageUnlocked(save, idx) {
    if (idx <= 0) return true;
    return !!save.clears[TRACKS[idx - 1].id];
  }

  function raceReward(run) {
    var clearBonus = 0;
    if (run.cleared) {
      clearBonus = 180;
      for (var i = 0; i < TRACKS.length; i++) if (TRACKS[i].id === run.track.id) clearBonus += i * 40;
    }
    return {"coins": run.coinCount + clearBonus, "clear": clearBonus > 0, "score": Math.round(run.score)};
  }

  function settleStage(save, run) {
    var r = raceReward(run), id = run.track.id;
    save.coins += r.coins;
    save.plays++;
    if (run.cleared) save.clears[id] = true;
    var sc = Math.round(run.score);
    if (!save.best[id] || sc > save.best[id]) save.best[id] = sc;
    return {"coins": r.coins, "score": sc, "clear": run.cleared, "best": save.best[id]};
  }

  function settleRally(save, run) {
    var sc = Math.round(run.score);
    var gain = run.coinCount + run.lapsDone * 30;
    save.coins += gain;
    save.plays++;
    if (sc > save.rallyBest) save.rallyBest = sc;
    if (run.lapsDone > save.rallyLaps) save.rallyLaps = run.lapsDone;
    return {"coins": gain, "score": sc, "laps": run.lapsDone};
  }

  function buyCar(save, id) {
    var car = carById(id);
    if (car.id !== id || save.cars.indexOf(id) >= 0 || save.coins < car.cost) return false;
    save.coins -= car.cost;
    save.cars.push(id);
    save.car = id;
    return true;
  }

  /* ====================================================================== */
  function autoInput(s) {
    if (s.phase !== "play") return false;
    var L = 0.35 * s.v + 45;
    var dtt = L / Math.max(1, s.track.len);
    var tp = trackPoint(s.track, wrap01(s.t + dtt));
    var th = Math.atan2(tp[1] - s.y, tp[0] - s.x);
    var err = wrapPi(th - s.h);
    var slip = Math.abs(wrapPi(s.h - s.hv));
    return err > 0.02 && slip < 0.6;
  }

  function autoRun(s, maxSec) {
    var n = Math.round((maxSec || 120) / TUNING.dt), i;
    for (i = 0; i < n; i++) {
      if (s.phase !== "play") break;
      setInput(s, autoInput(s));
      step(s, TUNING.dt);
    }
    return {"phase": s.phase, "prog": s.prog, "lapsDone": s.lapsDone, "score": Math.round(s.score),
            "coins": s.coinCount, "timeLeft": s.timeLeft, "wallHits": s.wallHits,
            "boost": s.boosts, "sec": s.time, "cleared": s.cleared};
  }

  function snapshot(s) {
    return {
      "t": s.t, "x": s.x, "y": s.y, "h": s.h, "hv": s.hv, "v": s.v, "steer": s.steer,
      "prog": s.prog, "lapsDone": s.lapsDone, "score": s.score, "coins": s.coinCount,
      "charge": s.charge, "boost": s.boost, "wallHits": s.wallHits, "boosts": s.boosts,
      "timeLeft": s.timeLeft, "phase": s.phase, "combo": s.combo, "slip": s.slip,
      "cleared": s.cleared
    };
  }

  /* ====================================================================== */
  function selfCheck() {
    var out = [];
    function t(name, ok, detail) { out.push({"name": name, "ok": !!ok, "detail": detail || ""}); }

    t("차량 5종", CARS.length === 5, String(CARS.length));
    t("스테이지 5개", TRACKS.length === 5, String(TRACKS.length));
    t("코스에 왼쪽 코너 없음(최소 곡률 ≥ -0.0015)", TRACKS.every(function (sp) {
      return makeTrack(sp).minKappa > -0.0015;
    }), TRACKS.map(function (sp) { return makeTrack(sp).minKappa.toFixed(4); }).join(","));

    var s = newRun({"mode": "stage", "trackId": "beach"});
    t("출발 속도", s.v === TUNING.startSpeed, String(s.v));
    setInput(s, true);
    for (var i = 0; i < 240; i++) step(s, TUNING.dt);
    t("꾹 누르면 오른쪽(안쪽)으로 돈다", s.steer > 0.9 && s.charge > 0, "steer=" + s.steer.toFixed(2));
    var lat = lateralOf(s.track, s.x, s.y, tOfPoint(s.track, s.x, s.y));
    t("꾹 누르면 안쪽으로 붙는다", lat < -5, lat.toFixed(1));
    setInput(s, false);
    for (i = 0; i < 120; i++) step(s, TUNING.dt);
    t("손을 떼면 조향이 풀린다", s.steer < 0.05, s.steer.toFixed(3));

    var r = newRun({"mode": "stage", "trackId": "beach"});
    var res = autoRun(r, 70);
    t("스테이지 1 자동 완주", res.cleared === true, JSON.stringify(res).slice(0, 80));
    t("완주 시 코인 획득", res.coins > 0, String(res.coins));
    t("가드레일 안쪽으로만 주행", res.wallHits === 0, String(res.wallHits));

    var hold = newRun({"mode": "stage", "trackId": "beach"});
    setInput(hold, true);
    for (i = 0; i < 120; i++) step(hold, TUNING.dt);
    var charge = hold.charge;
    setInput(hold, false);
    step(hold, TUNING.dt);
    t("드리프트 게이지 충전", charge >= TUNING.chargeMin, charge.toFixed(2));
    t("손 떼면 터보", hold.boosts === 1 && hold.boost > 0, "boosts=" + hold.boosts);

    var sv = newSave();
    sv.coins = 500;
    t("차량 구매", buyCar(sv, "buggy") === true && sv.cars.length === 2 && sv.coins === 100, String(sv.coins));
    t("중복 구매 불가", buyCar(sv, "buggy") === false);
    t("코인 부족 구매 불가", buyCar(sv, "gold") === false);
    t("저장 왕복", JSON.stringify(sanitizeSave(JSON.parse(JSON.stringify(sv)))) === JSON.stringify(sv));

    var run2 = newRun({"mode": "stage", "trackId": "beach"});
    run2.cleared = true; run2.coinCount = 5; run2.score = 500;
    var sv2 = newSave();
    var pay = settleStage(sv2, run2);
    t("정산 코인 적립", pay.coins === 185 && sv2.coins === 185, String(sv2.coins));
    t("스테이지 2 해금", stageUnlocked(sv2, 1) === true);
    t("랠리 코스 생성", makeTrack(rallySpec(99, 2)).minKappa > -0.0015);
    t("랠리 코스는 매번 다르다", makeTrack(rallySpec(99, 2)).len !== makeTrack(rallySpec(31, 2)).len);
    return out;
  }

  var API = {
    "TUNING": TUNING, "CARS": CARS, "TRACKS": TRACKS, "SAVE_KEY": SAVE_KEY,
    "clamp": clamp, "wrapPi": wrapPi, "wrap01": wrap01, "nextRng": nextRng,
    "trackRadius": trackRadius, "trackPoint": trackPoint, "trackTangent": trackTangent,
    "trackAngle": trackAngle, "tOfPoint": tOfPoint, "lateralOf": lateralOf,
    "makeTrack": makeTrack, "measureKappa": measureKappa, "rallySpec": rallySpec, "carById": carById, "trackById": trackById,
    "newRun": newRun, "setInput": setInput, "step": step, "snapshot": snapshot,
    "autoInput": autoInput, "autoRun": autoRun, "selfCheck": selfCheck,
    "newSave": newSave, "sanitizeSave": sanitizeSave, "settleStage": settleStage,
    "settleRally": settleRally, "buyCar": buyCar, "stageUnlocked": stageUnlocked,
    "raceReward": raceReward, "vmaxOf": vmaxOf
  };

  if (typeof module !== "undefined" && module.exports) module.exports = API;
  global.DRIFT_CORE = API;
})(typeof window !== "undefined" ? window : globalThis);
