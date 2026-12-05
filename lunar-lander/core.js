/* 미니 로켓 달 착륙 (MINI LUNAR LANDER)
 * core.js — 순수 물리/규칙 엔진 (렌더링 없음)
 * 브라우저와 자동 검증(verify_game.py)이 같은 코드를 쓴다.
 */
(function (global) {
  'use strict';

  var W = 750;           // 월드 폭
  var GROUND = 1300;     // 지표 기준선
  var R = 20;            // 로켓 몸통 반지름(충돌 반경)
  var DT = 1 / 120;      // 고정 물리 스텝

  var WORLD_META = {
    moon:     { name: '달',        sky: ['#201a46', '#3b2f6e', '#6a58a8'], ground: ['#8f7fc4', '#5d4d94'], accent: '#ffe9a8' },
    cheese:   { name: '치즈 행성', sky: ['#2a2246', '#4a3b74', '#8a6fa8'], ground: ['#f6d98a', '#c99c4e'], accent: '#fff0b8' },
    mars:     { name: '화성',      sky: ['#2c1f3f', '#5a3552', '#a4636f'], ground: ['#e8a48c', '#a85d58'], accent: '#ffd9a8' },
    ice:      { name: '얼음 위성', sky: ['#1d2a4d', '#35507a', '#6f9ec4'], ground: ['#cbe9f5', '#7fb3cf'], accent: '#e6fbff' },
    asteroid: { name: '소행성 지대', sky: ['#211a3c', '#3a2d5e', '#6b4f93'], ground: ['#a08ab8', '#5f4a80'], accent: '#ffe1a3' }
  };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function hypot(x, y) { return Math.sqrt(x * x + y * y); }
  function normAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  /* ── 지형 ─────────────────────────────────────────────────────── */
  function terrainY(terrain, x) {
    var last = terrain.length - 1;
    if (x <= terrain[0][0]) return terrain[0][1];
    if (x >= terrain[last][0]) return terrain[last][1];
    var step = terrain[1][0] - terrain[0][0] || 25;
    var i = Math.floor((x - terrain[0][0]) / step);
    i = clamp(i, 0, last - 1);
    var x0 = terrain[i][0], y0 = terrain[i][1];
    var x1 = terrain[i + 1][0], y1 = terrain[i + 1][1];
    if (x1 === x0) return y0;
    var t = (x - x0) / (x1 - x0);
    return y0 + (y1 - y0) * t;
  }

  /* 이동 패드: 스테이지의 moving[0] 이 주 패드를 좌우로 흔든다 */
  function padAt(stage, t) {
    var pads = stage.pads;
    if (!pads || !pads.length) return null;
    var mv = stage.moving && stage.moving.length ? stage.moving[0] : null;
    if (!mv) return { cx: pads[0].cx, w: pads[0].w, y: pads[0].y, idx: 0, moving: false };
    var off = Math.sin(t * mv.speed + mv.phase) * mv.range;
    return { cx: mv.cx + off, w: mv.w, y: mv.y, idx: 0, moving: true, offset: off };
  }

  function padUnder(stage, x, t) {
    var pads = stage.pads || [];
    var mv = stage.moving && stage.moving.length ? stage.moving[0] : null;
    for (var i = 0; i < pads.length; i++) {
      var cx = pads[i].cx, w = pads[i].w, y = pads[i].y;
      if (i === 0 && mv) {
        cx = mv.cx + Math.sin(t * mv.speed + mv.phase) * mv.range;
        w = mv.w; y = mv.y;
      }
      if (Math.abs(x - cx) <= w / 2) return { cx: cx, w: w, y: y, idx: i, moving: i === 0 && !!mv };
    }
    return null;
  }

  function windAt(stage, t) {
    var w = stage.wind;
    if (!w || !w.amp) return 0;
    return w.amp * Math.sin((Math.PI * 2 * t) / w.period + w.phase);
  }

  /* ── 상태 ─────────────────────────────────────────────────────── */
  function newState(stage) {
    var s = stage.start;
    return {
      no: stage.no, stage: stage,
      x: s.x, y: s.y, vx: s.vx, vy: s.vy, angle: s.angle,
      fuel: stage.fuel, fuelMax: stage.fuel,
      t: 0, time: 0,
      status: 'flying', quality: null, reason: '',
      thrusting: false, throttle: 0, wind: 0,
      landedOn: -1, bounces: 0
    };
  }

  /* 접촉점(로켓 회전 반영) — 다리 3점 + 몸통 좌우 */
  var HULL = [
    { x: 0, y: 1.00, kind: 'leg' },
    { x: -0.82, y: 0.62, kind: 'leg' },
    { x: 0.82, y: 0.62, kind: 'leg' },
    { x: -0.92, y: -0.15, kind: 'side' },
    { x: 0.92, y: -0.15, kind: 'side' }
  ];

  function hullPoints(s) {
    var c = Math.cos(s.angle), sn = Math.sin(s.angle);
    var out = [];
    for (var i = 0; i < HULL.length; i++) {
      var h = HULL[i];
      var px = h.x * R, py = h.y * R;
      out.push({ x: s.x + px * c - py * sn, y: s.y + px * sn + py * c, kind: h.kind });
    }
    return out;
  }

  function angleDeg(s) { return Math.abs(s.angle * 180 / Math.PI); }

  /* ── 한 물리 스텝 ──────────────────────────────────────────────
     input = { rot: -1|0|1, thr: 0..1 }                                    */
  function step(s, input, dt) {
    if (s.status !== 'flying') return s.status;
    dt = dt || DT;
    var stage = s.stage;
    input = input || { rot: 0, thr: 0 };

    var wantThr = clamp(input.thr || 0, 0, 1);
    var hasFuel = s.fuel > 0.0001;
    var thr = hasFuel ? wantThr : 0;
    if (hasFuel && thr > 0) {
      var use = thr * stage.burn * dt;
      if (use > s.fuel) { use = s.fuel; thr = use / (stage.burn * dt); }
      s.fuel = Math.max(0, s.fuel - use);
    }
    s.throttle = thr;
    s.thrusting = thr > 0.02;

    // 자세: 각속도 일정(아케이드식 즉응)
    s.angle = normAngle(s.angle + (input.rot || 0) * stage.rot * dt);

    var wind = windAt(stage, s.t);
    s.wind = wind;
    var ax = thr * stage.thrust * Math.sin(s.angle) + wind;
    var ay = -thr * stage.thrust * Math.cos(s.angle) + stage.gravity;

    s.vx += ax * dt;
    s.vy += ay * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.t += dt;
    s.time += dt;

    // 우주 미아
    if (s.x < -80 || s.x > W + 80 || s.y < -900 || s.y > GROUND + 260) {
      s.status = 'crashed'; s.reason = 'lost'; return s.status;
    }

    // 충돌 판정
    var pts = hullPoints(s);
    var hit = null;
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      if (p.y >= terrainY(stage.terrain, p.x)) { hit = p; break; }
    }
    if (!hit) return s.status;

    var speed = hypot(s.vx, s.vy);
    var pad = padUnder(stage, s.x, s.t);
    var adeg = angleDeg(s);
    var onPad = !!(pad && Math.abs(s.x - pad.cx) <= pad.w / 2 - R * 0.15);

    if (!onPad || hit.kind !== 'leg') {
      s.status = 'crashed';
      s.reason = onPad ? 'side' : 'terrain';
      return s.status;
    }
    if (speed > stage.maxV) {
      s.status = 'crashed'; s.reason = 'speed'; return s.status;
    }
    if (Math.abs(s.vx) > stage.maxVx) {
      s.status = 'crashed'; s.reason = 'drift'; return s.status;
    }
    if (adeg > stage.maxAngle) {
      s.status = 'crashed'; s.reason = 'angle'; return s.status;
    }
    if (s.vy < -4) {
      s.status = 'crashed'; s.reason = 'bounce'; return s.status;
    }

    // 성공 — 패드 위에 앉힌다
    s.status = 'landed';
    s.landedOn = pad.idx;
    s.y = pad.y - R;
    s.vx = 0; s.vy = 0; s.angle = 0;
    if (speed <= stage.perfect.speed && adeg <= stage.perfect.angle) s.quality = 'perfect';
    else if (speed <= (stage.perfect.speed + stage.maxV) / 2 && adeg <= stage.maxAngle * 0.7) s.quality = 'good';
    else s.quality = 'ok';
    s.landSpeed = speed;
    s.landAngle = adeg;
    return s.status;
  }

  /* ── 자동 조종(검증·데모용): 상태를 보고 입력을 만든다 ─────────── */
  function autopilot(s, stage) {
    if (s.status !== 'flying') return { rot: 0, thr: 0 };
    stage = stage || s.stage;
    var padNow = padAt(stage, s.t);          // 지금 위치(착지 판정 기준)
    var targetY = padNow ? padNow.y : GROUND;
    var alt0 = targetY - (s.y + R);
    var padLead = padNow;                    // 겨냥용(움직이는 패드는 착지 시점 예측)
    if (padNow && padNow.moving && alt0 > 0) {
      var lead = alt0 / Math.max(35, s.vy + 24);
      padLead = padAt(stage, s.t + lead * 0.7);
    }
    var alt = targetY - (s.y + R);
    var targetX = padLead ? padLead.cx : W / 2;
    var dx = targetX - s.x;
    var adx = Math.abs(dx);
    var wind = windAt(stage, s.t);
    var g = stage.gravity, Tacc = stage.thrust;

    /* 2단 접근: 패드 위 상공까지 수평 이동(고도 유지) → 수직 강하
       자세(theta)는 횡제어, 스로틀은 종제어로 분리한 안정 제어기 */
    // 경로상 가장 솟은 지형을 넘어서 순항한다 (협곡·돌비 대응)
    var obsTop = targetY;
    var xa = Math.min(s.x, targetX), xb = Math.max(s.x, targetX);
    for (var xx = xa; xx <= xb + 1; xx += 10) {
      var tyy = terrainY(stage.terrain, xx);
      if (tyy < obsTop) obsTop = tyy;
    }
    var cruiseY = obsTop - 125;
    var halfPad = padNow ? padNow.w / 2 : 40;
    var overPad = !!(padNow && Math.abs(padNow.cx - s.x) < halfPad - 10);
    var speedX = Math.abs(s.vx);
    // 앞쪽에 내 고도보다 높은 지형이 있을 때만 순항 고도로 올라선다
    var needClear = obsTop < (s.y + R) - 8;
    var vyDes;
    if (overPad && alt > 70) {
      // 패드 위지만 옆속도가 남았으면 고도를 유지하며 브레이크
      vyDes = speedX < stage.maxVx * 0.5 ? clamp(16 + alt * 0.32, 18, 88) : 0;
    } else if (overPad) {
      // 저고도: 흐르는 만큼만 자세로 잡고 그대로 내려앉는다
      vyDes = clamp(16 + alt * 0.32, 18, 88);
    } else if (needClear) {
      vyDes = clamp((cruiseY - (s.y + R)) * 0.5, -50, 90);
    } else {
      // 가는 길이 트여 있으면 그대로 내려가며 접근
      vyDes = clamp(16 + alt * 0.32, 18, 88);
    }

    // 지형에 붙을 것 같으면(패드 밖) 살짝 떠서 옆으로 빠져나간다
    if (!overPad) {
      var below = terrainY(stage.terrain, s.x) - (s.y + R);
      if (below < 85) vyDes = Math.min(vyDes, -10);
    }

    var vxDes = overPad
      ? clamp(dx * 0.4, -32, 32)
      : clamp(dx * 0.62, -105, 105);
    var axDes = clamp((vxDes - s.vx) * 1.2, -Tacc * 0.70, Tacc * 0.70);

    var maxTheta;
    if (alt < 55) maxTheta = clamp(0.07 + speedX * 0.012 + adx * 0.001, 0.1, 0.42);
    else if (overPad) maxTheta = 0.45;
    else maxTheta = 0.72;
    var thetaWant = Math.asin(clamp((axDes - wind) / Tacc, -0.72, 0.72));
    thetaWant = clamp(thetaWant, -maxTheta, maxTheta);

    var Tv = clamp(g - (vyDes - s.vy) * 2.3, 0, Tacc * 0.97);
    var thr0 = clamp(Tv / (Tacc * Math.max(0.5, Math.cos(thetaWant))), 0, 1);
    var theta = thetaWant;

    var err = normAngle(theta - s.angle);
    var rot = err > 0.035 ? 1 : (err < -0.035 ? -1 : 0);

    // 크게 기울어진 채 밀면 옆으로 날아가므로 추력을 줄인다
    if (Math.abs(s.angle) > 0.6) thr0 *= 0.4;
    // 연료가 바닥나면 마지막까지 최대
    if (s.fuel < 6 && alt < 260) thr0 = Math.max(thr0, 0.7);
    return { rot: rot, thr: clamp(thr0, 0, 1) };
  }

  /* ── 헤드리스 시뮬레이션 ────────────────────────────────────── */
  function simulate(stage, opts) {
    opts = opts || {};
    var s = newState(stage);
    var maxT = opts.maxT || 70;
    var dt = opts.dt || DT;
    var pilot = opts.pilot || autopilot;
    var trace = [];
    while (s.status === 'flying' && s.t < maxT) {
      var inp = pilot(s, stage);
      step(s, inp, dt);
      if (opts.trace) trace.push([s.t, s.x, s.y, s.vx, s.vy, s.fuel]);
    }
    return {
      status: s.status, quality: s.quality, reason: s.reason, fuel: s.fuel,
      time: s.time, x: s.x, y: s.y, vx: s.vx, vy: s.vy,
      speed: hypot(s.vx, s.vy), angle: angleDeg(s),
      landSpeed: s.landSpeed || 0, landAngle: s.landAngle || 0,
      trace: trace
    };
  }

  /* ── 무한 착륙 릴레이 ──────────────────────────────────────── */
  function relaySeed(n) { return (Math.imul(n, 1664525) + 1013904223) >>> 0; }

  function relayStage(depth) {
    // 깊어질수록 패드가 좁아지고 허용 속도가 조여든다
    var d = Math.max(0, depth);
    var rnd = relaySeed(depth * 37 + 11);
    function r() { rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0; return rnd / 4294967296; }
    var padW = Math.max(105, 230 - 11 * d);
    padW = Math.round(padW / 5) * 5;
    var maxV = Math.max(34, 54 - 0.9 * d);
    var maxVx = Math.max(20, 42 - 0.8 * d);
    var maxAngle = Math.max(18, 42 - 0.8 * d);
    var groundH = [];
    for (var i = 0; i <= 30; i++) {
      var x = i * 25;
      var h = (0.5 + 0.5 * Math.sin(x / 260 + r() * 0.4)) * 55 + (0.5 + 0.5 * Math.sin(x / 97 + d)) * 26;
      groundH.push(Math.round(h / 5) * 5);
    }
    var cx = 140 + Math.round(r() * (W - 280) / 25) * 25;
    cx = clamp(cx, 120, W - 120);
    var lo = Math.round((cx - padW / 2) / 25), hi = Math.round((cx + padW / 2) / 25);
    var ph = Math.min.apply(null, groundH.slice(lo, hi + 1));
    for (var k = lo; k <= hi; k++) groundH[k] = ph;
    var terrain = [];
    for (var j = 0; j <= 30; j++) terrain.push([j * 25, GROUND - groundH[j]]);
    var padY = GROUND - ph;
    return {
      no: depth + 1, world: 'moon', worldName: '달', title: '릴레이 ' + (depth + 1) + '차',
      gravity: 34 + Math.min(10, d * 0.6), thrust: 104, rot: 2.5,
      fuel: 100, burn: 10.5,
      wind: d >= 4 ? { amp: Math.min(14, (d - 3) * 3), period: 6.5, phase: (d * 37 % 62) / 10 } : { amp: 0, period: 7, phase: 0 },
      padW: padW,
      maxV: Math.round(maxV * 10) / 10,
      maxVx: Math.round(maxVx * 10) / 10,
      maxAngle: Math.round(maxAngle * 10) / 10,
      terrain: terrain,
      pads: [{ cx: cx, w: padW, y: padY, kind: 'main' }],
      moving: [],
      start: {
        x: clamp(cx + (r() * 2 - 1) * 120, 70, W - 70),
        y: padY - (400 + d * 8),
        vx: (r() * 2 - 1) * 12, vy: 8 + r() * 8, angle: 0
      },
      perfect: { speed: Math.round(maxV * 0.55 * 10) / 10, angle: Math.round(maxAngle * 0.45 * 10) / 10 },
      relay: true, depth: d
    };
  }

  function relaySimulate(maxDepth) {
    var out = [];
    for (var d = 0; d < maxDepth; d++) {
      var st = relayStage(d);
      var res = simulate(st, { maxT: 60 });
      out.push({ depth: d, status: res.status, quality: res.quality, fuel: res.fuel,
                 reason: res.reason, speed: res.speed, angle: res.angle });
      if (res.status !== 'landed') break;
    }
    return out;
  }

  global.LUNAR = {
    W: W, GROUND: GROUND, R: R, DT: DT, WORLD_META: WORLD_META,
    STAGES: global.LUNAR_STAGES || [],
    clamp: clamp, normAngle: normAngle,
    terrainY: terrainY, padAt: padAt, padUnder: padUnder, windAt: windAt,
    newState: newState, step: step, autopilot: autopilot, simulate: simulate,
    hullPoints: hullPoints, angleDeg: angleDeg,
    relayStage: relayStage, relaySimulate: relaySimulate,
    stage: function (no) { return (global.LUNAR_STAGES || [])[no - 1]; }
  };
})(typeof window !== 'undefined' ? window : this);
