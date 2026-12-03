/* =====================================================================
   BOUNCY MERGE · 통통 숫자 합체  —  core.js
   자체 2D 원형 강체 물리 엔진 + 합체/콤보/위험선 규칙 (DOM 비의존)
   순수 ES5 · 외부 라이브러리 0 · 오프라인 동작
   ===================================================================== */
var BM = (function () {
  'use strict';

  /* ---------- 세계 상수 (고정 논리 좌표계: 390 x 680) ---------- */
  var W = 390;
  var H = 680;
  var DROP_Y = 56;          // 드롭 존 중심 y
  var DANGER_Y = 112;       // 위험선
  var FLOOR = H - 12;       // 바닥
  var WALL_L = 14;          // 왼쪽 벽
  var WALL_R = W - 14;      // 오른쪽 벽
  var DT = 1 / 180;         // 고정 물리 스텝 (180Hz)
  var GRAV = 2200;          // 중력 px/s^2
  var MAX_V = 1900;         // 속도 상한 (터널링 방지)
  var DANGER_GRACE = 2.5;   // 위험선 위 유예 시간(초)
  var COMBO_WINDOW = 0.8;   // 연쇄 콤보 인정 시간(초)
  var MAX_ITER = 4;         // 위치 보정 반복

  var LEVELS = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048];
  var RADII = [18, 21, 25, 30, 35, 41, 48, 57, 67, 80, 94];
  var COLORS = [
    ['#b6f7ff', '#25c9ea', '#0a7f9c'],
    ['#b7ffd2', '#22c07a', '#0b7a4a'],
    ['#fff0a3', '#f6b301', '#a86f00'],
    ['#ffd0a3', '#ff8a1f', '#b4540a'],
    ['#ffc0cf', '#f0456e', '#a5133a'],
    ['#e2c8ff', '#9b4bf5', '#5b1fa8'],
    ['#bdd2ff', '#3f6ef0', '#1a3b9e'],
    ['#b0f7c3', '#22c55e', '#0f6b34'],
    ['#ffc6e0', '#e8449a', '#96145e'],
    ['#ffe9a8', '#f59e0b', '#8a5200'],
    ['#ffb3c1', '#e11d48', '#7f0a24']
  ];

  var CLASSIC_POOL = [0, 0, 0, 0, 1, 1, 1, 2, 2, 3];

  /* ---------- 유틸 ---------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rnd) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function fillSequence(sim, cfg, pool) {
    var rnd = sim.rng;
    var bag = [];
    var seq = [];
    var n = cfg.seqLen || 400;
    for (var i = 0; i < n; i++) {
      if (!bag.length) bag = shuffle(pool.slice(), rnd);
      seq.push(bag.pop());
    }
    sim.seq = seq;
  }

  /* ---------- 시뮬레이션 생성 ---------- */
  function newSim(cfg) {
    cfg = cfg || {};
    var sim = {
      mode: cfg.mode || 'classic',
      stage: cfg.stage || 0,
      W: W, H: H, DT: DT,
      bubbles: [],
      bumpers: [],
      walls: [],
      goal: cfg.goal ? cfg.goal.map(function (g) { return { lvl: g.lvl, n: g.n }; }) : null,
      t: 0,
      nextId: 1,
      seq: [],
      seqIdx: 0,
      rng: null,
      seed: 0,
      score: 0,
      merges: 0,
      maxLevel: 0,
      combo: 0,
      bestCombo: 0,
      lastMergeT: -99,
      dangerT: 0,
      over: false,
      overReason: '',
      events: [],
      drops: 0,
      settleT: 0,
      maxSpeed: 0,
      cleared: false
    };
    var i;
    for (i = 0; i < (cfg.bumpers || []).length; i++) {
      var p = cfg.bumpers[i];
      sim.bumpers.push({ x: p.x, y: p.y, r: p.r });
    }
    for (i = 0; i < (cfg.walls || []).length; i++) {
      var w = cfg.walls[i];
      sim.walls.push({ x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 });
    }
    sim.seed = (cfg.seed == null ? ((Date.now() & 0x7fffffff) >>> 0) : (cfg.seed >>> 0));
    sim.rng = mulberry32(sim.seed);
    var pool = (cfg.pool && cfg.pool.length ? cfg.pool : CLASSIC_POOL).slice();
    fillSequence(sim, cfg, pool);
    return sim;
  }

  function cloneSim(sim) {
    var s = {}, k;
    for (k in sim) s[k] = sim[k];
    s.bubbles = [];
    for (var i = 0; i < sim.bubbles.length; i++) {
      var b = sim.bubbles[i], c = {};
      for (k in b) c[k] = b[k];
      s.bubbles.push(c);
    }
    s.seq = sim.seq; /* 시퀀스는 불변 — 공유 */
    s.events = [];
    s.goal = sim.goal ? sim.goal.map(function (g) { return { lvl: g.lvl, n: g.n }; }) : null;
    s.rng = mulberry32(sim.seed); // 시뮬레이션 중 rng 사용 없음 (시퀀스 고정)
    return s;
  }

  /* ---------- 드롭 ---------- */
  function nextLevel(sim) {
    return sim.seq[sim.seqIdx % sim.seq.length];
  }

  function dropX(sim, lvl) {
    var r = RADII[lvl];
    return [WALL_L + r + 2, WALL_R - r - 2];
  }

  function drop(sim, x, lvlOverride) {
    if (sim.over) return null;
    var fixed = (lvlOverride != null);
    var lvl = fixed ? lvlOverride : nextLevel(sim);
    var r = RADII[lvl];
    var range = dropX(sim, lvl);
    x = clamp(x, range[0], range[1]);
    /* 미세한 좌우 흔들림 — 완벽한 수직 기둥을 깨서 자연스럽게 굴러가게 한다 */
    var j = (((sim.seqIdx * 2654435761) >>> 0) % 1000) / 1000 - 0.5;
    x = clamp(x + j * 2.6, range[0], range[1]);
    var b = {
      id: sim.nextId++,
      lvl: lvl,
      x: x, y: DROP_Y,
      vx: j * 22, vy: 40,
      r: r,
      rot: 0,
      vrot: (((sim.seqIdx * 37) % 100) / 100 - 0.5) * 1.2,
      age: 0,
      pop: 0,
      dead: false
    };
    sim.bubbles.push(b);
    if (!fixed) sim.seqIdx++;
    sim.drops++;
    sim.settleT = 0;
    sim.events.push({ type: 'drop', x: x, y: DROP_Y, lvl: lvl, r: r });
    return b;
  }

  /* ---------- 물리 ---------- */
  function integrate(sim, dt) {
    var bs = sim.bubbles;
    for (var i = 0; i < bs.length; i++) {
      var b = bs[i];
      b.age += dt;
      b.vy += GRAV * dt;
      var sp2 = b.vx * b.vx + b.vy * b.vy;
      if (sp2 > MAX_V * MAX_V) {
        var k = MAX_V / Math.sqrt(sp2);
        b.vx *= k; b.vy *= k;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.vrot * dt;
      b.vrot *= 0.994;
      if (b.pop > 0) b.pop = Math.max(0, b.pop - dt);
    }
  }

  function resolveMerges(sim) {
    var bs = sim.bubbles;
    var consumed = {};
    var merged = false;
    var maxL = LEVELS.length - 1;
    for (var i = 0; i < bs.length; i++) {
      var a = bs[i];
      if (consumed[a.id] || a.lvl >= maxL) continue;
      for (var j = i + 1; j < bs.length; j++) {
        var c = bs[j];
        if (consumed[c.id] || c.lvl !== a.lvl) continue;
        var dx = c.x - a.x, dy = c.y - a.y;
        var rr = a.r + c.r + 1.0;
        if (dx * dx + dy * dy > rr * rr) continue;

        consumed[a.id] = 1; consumed[c.id] = 1;
        var nl = a.lvl + 1;
        var ma = a.r * a.r, mc = c.r * c.r, tot = ma + mc;
        var nb = {
          id: sim.nextId++,
          lvl: nl,
          x: (a.x * ma + c.x * mc) / tot,
          y: (a.y * ma + c.y * mc) / tot,
          vx: (a.vx * ma + c.vx * mc) / tot * 0.55,
          vy: (a.vy * ma + c.vy * mc) / tot * 0.55 - 70,
          r: RADII[nl],
          rot: 0,
          vrot: 0,
          age: 0,
          pop: 0.26,
          dead: false
        };
        a.dead = true;
        c.dead = true;
        bs.push(nb);
        merged = true;

        sim.merges++;
        if (nl > sim.maxLevel) sim.maxLevel = nl;
        sim.combo = (sim.t - sim.lastMergeT <= COMBO_WINDOW) ? sim.combo + 1 : 1;
        if (sim.combo > sim.bestCombo) sim.bestCombo = sim.combo;
        sim.lastMergeT = sim.t;
        var pts = LEVELS[nl] * sim.combo;
        sim.score += pts;
        sim.events.push({
          type: 'merge', x: nb.x, y: nb.y, lvl: nl, combo: sim.combo,
          pts: pts, r: nb.r, ox: a.x, oy: a.y, cx: c.x, cy: c.y
        });
        break;
      }
    }
    if (merged) {
      var alive = [];
      for (var k = 0; k < bs.length; k++) if (!bs[k].dead) alive.push(bs[k]);
      sim.bubbles = alive;
    }
  }

  function collideWalls(sim) {
    var bs = sim.bubbles;
    for (var i = 0; i < bs.length; i++) {
      var b = bs[i];
      if (b.y + b.r > FLOOR) {
        b.y = FLOOR - b.r;
        if (b.vy > 0) {
          b.vy = (b.vy > 110) ? -b.vy * 0.34 : 0;
          b.vx *= 0.92;
          b.vrot = b.vrot * 0.7 + b.vx * 0.0035;
        }
      }
      if (b.x - b.r < WALL_L) {
        b.x = WALL_L + b.r;
        if (b.vx < 0) { b.vx = -b.vx * 0.46; b.vrot += 0.5; }
      } else if (b.x + b.r > WALL_R) {
        b.x = WALL_R - b.r;
        if (b.vx > 0) { b.vx = -b.vx * 0.46; b.vrot -= 0.5; }
      }
    }
  }

  function collideStatics(sim) {
    var bs = sim.bubbles, i, k;
    for (i = 0; i < bs.length; i++) {
      var b = bs[i];
      /* 원형 범퍼 */
      for (k = 0; k < sim.bumpers.length; k++) {
        var p = sim.bumpers[k];
        var dx = b.x - p.x, dy = b.y - p.y;
        var rr = b.r + p.r;
        var d2 = dx * dx + dy * dy;
        if (d2 < rr * rr) {
          var d = Math.sqrt(d2) || 0.001;
          var nx = dx / d, ny = dy / d;
          var pen = rr - d;
          b.x += nx * pen;
          b.y += ny * pen;
          var vn = b.vx * nx + b.vy * ny;
          if (vn < 0) {
            b.vx -= (1 + 0.86) * vn * nx;
            b.vy -= (1 + 0.86) * vn * ny;
            b.vrot += (b.vx * ny - b.vy * nx) * 0.006;
          }
        }
      }
      /* 경사 가이드 벽 (선분) */
      for (k = 0; k < sim.walls.length; k++) {
        var w = sim.walls[k];
        var abx = w.x2 - w.x1, aby = w.y2 - w.y1;
        var len2 = abx * abx + aby * aby || 1;
        var tt = ((b.x - w.x1) * abx + (b.y - w.y1) * aby) / len2;
        tt = clamp(tt, 0, 1);
        var px = w.x1 + abx * tt, py = w.y1 + aby * tt;
        var ddx = b.x - px, ddy = b.y - py;
        var dd = Math.sqrt(ddx * ddx + ddy * ddy);
        if (dd < b.r) {
          var n2x, n2y;
          if (dd < 0.001) {
            var ln = Math.sqrt(len2);
            n2x = -aby / ln; n2y = abx / ln;
          } else {
            n2x = ddx / dd; n2y = ddy / dd;
          }
          b.x += n2x * (b.r - dd);
          b.y += n2y * (b.r - dd);
          var vn2 = b.vx * n2x + b.vy * n2y;
          if (vn2 < 0) {
            b.vx -= (1 + 0.62) * vn2 * n2x;
            b.vy -= (1 + 0.62) * vn2 * n2y;
            b.vx *= 0.97;
          }
        }
      }
    }
  }

  function collidePairs(sim) {
    var bs = sim.bubbles;
    for (var i = 0; i < bs.length; i++) {
      var a = bs[i];
      for (var j = i + 1; j < bs.length; j++) {
        var b = bs[j];
        var dx = b.x - a.x, dy = b.y - a.y;
        var rr = a.r + b.r;
        var d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr || d2 === 0) continue;
        var d = Math.sqrt(d2);
        var nx = dx / d, ny = dy / d;
        var pen = rr - d;
        var ma = a.r * a.r, mb = b.r * b.r, tot = ma + mb;
        var push = pen * 0.82;
        a.x -= nx * push * (mb / tot);
        a.y -= ny * push * (mb / tot);
        b.x += nx * push * (ma / tot);
        b.y += ny * push * (ma / tot);

        var rvx = b.vx - a.vx, rvy = b.vy - a.vy;
        var vn = rvx * nx + rvy * ny;
        if (vn > 0) continue;
        var e = (vn > -70) ? 0.02 : 0.24;
        var jn = -(1 + e) * vn / (1 / ma + 1 / mb);
        a.vx -= nx * jn / ma; a.vy -= ny * jn / ma;
        b.vx += nx * jn / mb; b.vy += ny * jn / mb;

        var tx = -ny, ty = nx;
        var vt = rvx * tx + rvy * ty;
        var jt = -vt / (1 / ma + 1 / mb);
        var maxJ = Math.abs(jn) * 0.20;
        jt = clamp(jt, -maxJ, maxJ);
        a.vx -= tx * jt / ma; a.vy -= ty * jt / ma;
        b.vx += tx * jt / mb; b.vy += ty * jt / mb;
        var spin = vt * 0.0016;
        a.vrot -= spin; b.vrot += spin;
      }
    }
  }

  function updateDanger(sim, dt) {
    var danger = false;
    for (var i = 0; i < sim.bubbles.length; i++) {
      var b = sim.bubbles[i];
      if (b.age > 0.45 && (b.y - b.r) < DANGER_Y && Math.abs(b.vy) < 320) {
        danger = true;
        break;
      }
    }
    if (danger) sim.dangerT += dt;
    else sim.dangerT = Math.max(0, sim.dangerT - dt * 2.6);
    if (sim.dangerT >= DANGER_GRACE && !sim.over) {
      sim.over = true;
      sim.overReason = 'danger';
      sim.events.push({ type: 'over', reason: 'danger' });
    }
  }

  function updateSettle(sim, dt) {
    var maxV = 0;
    for (var i = 0; i < sim.bubbles.length; i++) {
      var b = sim.bubbles[i];
      var s = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      if (s > maxV) maxV = s;
    }
    sim.maxSpeed = maxV;
    if (maxV < 42 && (sim.t - sim.lastMergeT) > 0.22) sim.settleT += dt;
    else sim.settleT = 0;
  }

  function step(sim, dt) {
    if (sim.over) return sim;
    dt = dt || DT;
    sim.t += dt;
    integrate(sim, dt);
    resolveMerges(sim);
    for (var it = 0; it < MAX_ITER; it++) {
      collideWalls(sim);
      collideStatics(sim);
      collidePairs(sim);
    }
    if (sim.t - sim.lastMergeT > COMBO_WINDOW) sim.combo = 0;
    updateDanger(sim, dt);
    updateSettle(sim, dt);
    return sim;
  }

  function runUntilSettled(sim, maxT) {
    var limit = Math.ceil((maxT || 8) / DT);
    var n = 0;
    while (n < limit) {
      step(sim, DT);
      sim.events.length = 0;
      n++;
      if (sim.over) break;
      if (sim.settleT > 0.24) break;
    }
    return { steps: n, over: sim.over, settled: sim.settleT > 0.24 };
  }

  /* ---------- 게임 규칙 ---------- */
  function countLevel(sim, lvl) {
    var n = 0;
    for (var i = 0; i < sim.bubbles.length; i++) if (sim.bubbles[i].lvl >= lvl) n++;
    return n;
  }

  function goalProgress(sim, goal) {
    if (!goal) return [];
    var out = [];
    for (var g = 0; g < goal.length; g++) {
      var have = countLevel(sim, goal[g].lvl);
      out.push({
        lvl: goal[g].lvl,
        value: LEVELS[goal[g].lvl],
        need: goal[g].n,
        have: have,
        done: have >= goal[g].n
      });
    }
    return out;
  }

  function goalDone(sim, goal) {
    if (!goal) return false;
    for (var g = 0; g < goal.length; g++) {
      if (countLevel(sim, goal[g].lvl) < goal[g].n) return false;
    }
    return true;
  }

  function topY(sim) {
    var y = FLOOR;
    for (var i = 0; i < sim.bubbles.length; i++) {
      var t = sim.bubbles[i].y - sim.bubbles[i].r;
      if (t < y) y = t;
    }
    return y;
  }

  function blockedAt(sim, x) {
    for (var i = 0; i < sim.bubbles.length; i++) {
      var b = sim.bubbles[i];
      if (b.y - b.r < DROP_Y + 34 && Math.abs(b.x - x) < b.r + RADII[nextLevel(sim)] + 6) return true;
    }
    return false;
  }

  function takeEvents(sim) {
    var ev = sim.events;
    sim.events = [];
    return ev;
  }

  function stats(sim) {
    return {
      t: sim.t, bubbles: sim.bubbles.length, score: sim.score,
      maxLevel: sim.maxLevel, merges: sim.merges, bestCombo: sim.bestCombo,
      combo: sim.combo, danger: sim.dangerT / DANGER_GRACE,
      over: sim.over, reason: sim.overReason, drops: sim.drops,
      settled: sim.settleT > 0.24, maxSpeed: sim.maxSpeed
    };
  }

  return {
    VERSION: '1.0',
    W: W, H: H, DT: DT, DROP_Y: DROP_Y, DANGER_Y: DANGER_Y,
    FLOOR: FLOOR, WALL_L: WALL_L, WALL_R: WALL_R,
    DANGER_GRACE: DANGER_GRACE, COMBO_WINDOW: COMBO_WINDOW,
    GRAV: GRAV, MAX_V: MAX_V,
    LEVELS: LEVELS, RADII: RADII, COLORS: COLORS,
    CLASSIC_POOL: CLASSIC_POOL,
    clamp: clamp,
    newSim: newSim,
    cloneSim: cloneSim,
    drop: drop,
    nextLevel: nextLevel,
    dropRange: dropX,
    step: step,
    runUntilSettled: runUntilSettled,
    goalProgress: goalProgress,
    goalDone: goalDone,
    countLevel: countLevel,
    topY: topY,
    blockedAt: blockedAt,
    takeEvents: takeEvents,
    stats: stats
  };
})();
