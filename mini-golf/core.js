/* ⛳ 미니 골프 아일랜드 — 코어 (물리 · 규칙 · 스코어 · 저장 · 자동 풀이)
   순수 자바스크립트. DOM/캔버스에 의존하지 않아 검증 스크립트에서 그대로 돌릴 수 있다. */
(function (global) {
  'use strict';

  var W = 320, H = 480, BORDER = 14;
  var BR = 6.2;            // 공 반지름
  var CUP_R = 9.6;         // 컵 반지름
  var CUP_SPEED = 470;     // 이보다 빠르면 컵을 그냥 지나감
  var REST = 0.84;         // 벽 반발
  var SUB = 1 / 240;       // 고정 서브스텝
  var MAXV = 1080;
  var K_GRASS = 1.95;
  var K_SAND = 8.6;
  var STOP_V = 7;
  var MIN_SHOT_V = 40;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function len(x, y) { return Math.sqrt(x * x + y * y); }
  function inRect(x, y, r) {
    var rx, ry, rw, rh;
    if (Array.isArray(r)) { rx = r[0]; ry = r[1]; rw = r[2]; rh = r[3]; }
    else { rx = r.x; ry = r.y; rw = r.w; rh = r.h; }
    return x >= rx && x <= rx + rw && y >= ry && y <= ry + rh;
  }

  // ---------------------------------------------------------------- 충돌
  function circleRect(b, rx, ry, rw, rh, rest, addVX, addVY) {
    var cx = clamp(b.x, rx, rx + rw), cy = clamp(b.y, ry, ry + rh);
    var dx = b.x - cx, dy = b.y - cy;
    var d2 = dx * dx + dy * dy;
    if (d2 > BR * BR) return 0;
    var impact = 0, nx, ny;
    if (d2 < 1e-9) {
      // 공 중심이 사각형 안: 가장 가까운 면으로 밀어낸다
      var l = b.x - rx, r = rx + rw - b.x, t = b.y - ry, bo = ry + rh - b.y;
      var m = Math.min(l, r, t, bo);
      if (m === l) { nx = -1; ny = 0; b.x = rx - BR; }
      else if (m === r) { nx = 1; ny = 0; b.x = rx + rw + BR; }
      else if (m === t) { nx = 0; ny = -1; b.y = ry - BR; }
      else { nx = 0; ny = 1; b.y = ry + rh + BR; }
    } else {
      var d = Math.sqrt(d2);
      nx = dx / d; ny = dy / d;
      b.x = cx + nx * BR;
      b.y = cy + ny * BR;
    }
    if (addVX || addVY) {
      var rvx = b.vx - (addVX || 0), rvy = b.vy - (addVY || 0);
      var vn0 = rvx * nx + rvy * ny;
      if (vn0 < 0) {
        impact = -vn0;
        b.vx = b.vx - (1 + rest) * vn0 * nx + (addVX || 0) * 0.55;
        b.vy = b.vy - (1 + rest) * vn0 * ny + (addVY || 0) * 0.55;
      }
      return impact;
    }
    var vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      impact = -vn;
      b.vx -= (1 + rest) * vn * nx;
      b.vy -= (1 + rest) * vn * ny;
    }
    return impact;
  }

  function pointSeg(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay;
    var dd = dx * dx + dy * dy;
    var t = dd > 0 ? ((px - ax) * dx + (py - ay) * dy) / dd : 0;
    t = clamp(t, 0, 1);
    var qx = ax + dx * t, qy = ay + dy * t;
    return { d: len(px - qx, py - qy), qx: qx, qy: qy };
  }

  // ---------------------------------------------------------------- 월드
  function createWorld(hole) {
    var t = hole.tee;
    return {
      hole: hole, t: 0, strokes: 0,
      ball: { x: t[0], y: t[1], vx: 0, vy: 0, air: 0 },
      rest: { x: t[0], y: t[1] },
      sunk: false, stopped: false,
      waterHits: 0, portalCd: 0,
      boostUsed: {}, events: []
    };
  }

  function launch(world, angle, power) {
    var v = 190 + clamp(power, 0, 1) * 810;
    world.ball.vx = Math.cos(angle) * v;
    world.ball.vy = Math.sin(angle) * v;
    world.ball.air = 0;
    world.stopped = false;
    world.boostUsed = {};
    world.portalCd = 0;
  }

  function gateRect(g, t) {
    var ph = g.speed * t + g.phase;
    var off = Math.sin(ph) * g.amp;
    var vel = Math.cos(ph) * g.amp * g.speed;
    if (g.axis === 'x') {
      return { x: g.x + off - g.w / 2, y: g.y - g.h / 2, w: g.w, h: g.h, vx: vel, vy: 0 };
    }
    return { x: g.x - g.w / 2, y: g.y + off - g.h / 2, w: g.w, h: g.h, vx: 0, vy: vel };
  }

  /* 한 서브스텝 진행. 이벤트 배열 반환. */
  function stepWorld(world, dt, hole) {
    var b = world.ball, ev = [];
    if (world.sunk) return ev;
    world.t += dt;
    if (world.portalCd > 0) world.portalCd -= dt;

    var sp = len(b.vx, b.vy);
    if (sp > MAXV) { b.vx *= MAXV / sp; b.vy *= MAXV / sp; sp = MAXV; }

    var inSand = false, i, r;
    for (i = 0; i < hole.sand.length; i++) { if (inRect(b.x, b.y, hole.sand[i])) { inSand = true; break; } }

    if (b.air > 0) {
      b.air = Math.max(0, b.air - dt);
    } else {
      for (i = 0; i < hole.slope.length; i++) {
        r = hole.slope[i];
        if (inRect(b.x, b.y, r)) { b.vx += (r.ax || 0) * dt; b.vy += (r.ay || 0) * dt; }
      }
      var k = inSand ? K_SAND : K_GRASS;
      var f = Math.exp(-k * dt);
      b.vx *= f; b.vy *= f;
      if (sp < 10) { b.vx *= 0.985; b.vy *= 0.985; }
    }

    b.x += b.vx * dt;
    b.y += b.vy * dt;

    // 외곽 테두리
    if (b.x < BORDER + BR) { b.x = BORDER + BR; if (b.vx < 0) { ev.push({ t: 'wall', v: -b.vx }); b.vx = -b.vx * REST; } }
    if (b.x > W - BORDER - BR) { b.x = W - BORDER - BR; if (b.vx > 0) { ev.push({ t: 'wall', v: b.vx }); b.vx = -b.vx * REST; } }
    if (b.y < BORDER + BR) { b.y = BORDER + BR; if (b.vy < 0) { ev.push({ t: 'wall', v: -b.vy }); b.vy = -b.vy * REST; } }
    if (b.y > H - BORDER - BR) { b.y = H - BORDER - BR; if (b.vy > 0) { ev.push({ t: 'wall', v: b.vy }); b.vy = -b.vy * REST; } }

    // 내부 벽
    for (i = 0; i < hole.walls.length; i++) {
      r = hole.walls[i];
      var im = circleRect(b, r[0], r[1], r[2], r[3], REST, 0, 0);
      if (im > 30) ev.push({ t: 'wall', v: im });
    }

    // 움직이는 문
    for (i = 0; i < hole.gates.length; i++) {
      var gr = gateRect(hole.gates[i], world.t);
      var gi = circleRect(b, gr.x, gr.y, gr.w, gr.h, 0.75, gr.vx, gr.vy);
      if (gi > 30) ev.push({ t: 'gate', v: gi });
    }

    // 풍차
    for (i = 0; i < hole.mills.length; i++) {
      var m = hole.mills[i];
      var hub = 9;
      var hd = len(b.x - m.x, b.y - m.y);
      if (hd < hub + BR) {
        var hnx = hd > 0.001 ? (b.x - m.x) / hd : 1, hny = hd > 0.001 ? (b.y - m.y) / hd : 0;
        b.x = m.x + hnx * (hub + BR); b.y = m.y + hny * (hub + BR);
        var hv = b.vx * hnx + b.vy * hny;
        if (hv < 0) { b.vx -= 1.7 * hv * hnx; b.vy -= 1.7 * hv * hny; ev.push({ t: 'mill', v: -hv }); }
      }
      var arms = m.arms || 2;
      for (var a = 0; a < arms; a++) {
        var ang = m.phase + m.speed * world.t + a * Math.PI * 2 / arms;
        var ex = m.x + Math.cos(ang) * m.len, ey = m.y + Math.sin(ang) * m.len;
        var ps = pointSeg(b.x, b.y, m.x, m.y, ex, ey);
        var thick = 4.6;
        if (ps.d < BR + thick) {
          var nx, ny;
          if (ps.d < 0.001) { nx = -Math.sin(ang); ny = Math.cos(ang); }
          else { nx = (b.x - ps.qx) / ps.d; ny = (b.y - ps.qy) / ps.d; }
          b.x = ps.qx + nx * (BR + thick);
          b.y = ps.qy + ny * (BR + thick);
          var rx = b.x - m.x, ry = b.y - m.y;
          var tvx = -ry * m.speed, tvy = rx * m.speed;
          var vn = (b.vx - tvx) * nx + (b.vy - tvy) * ny;
          if (vn < 0) {
            b.vx -= 1.6 * vn * nx; b.vy -= 1.6 * vn * ny;
            b.vx += tvx * 0.35; b.vy += tvy * 0.35;
            ev.push({ t: 'mill', v: -vn });
          }
        }
      }
    }

    if (b.air > 0) {
      // 공중: 물·모래·포털·발판·컵 무시하고 날아간다
    } else {
      // 물
      for (i = 0; i < hole.water.length; i++) {
        if (inRect(b.x, b.y, hole.water[i])) {
          ev.push({ t: 'water', x: b.x, y: b.y });
          return ev;
        }
      }

      // 부스트 / 점프 발판
      for (i = 0; i < hole.boost.length; i++) {
        var p = hole.boost[i];
        if (!world.boostUsed[i] && inRect(b.x, b.y, p)) {
          world.boostUsed[i] = true;
          var pl = len(p.dx, p.dy) || 1;
          b.vx = p.dx / pl * p.power;
          b.vy = p.dy / pl * p.power;
          b.air = p.air || 0.42;
          ev.push({ t: 'boost', x: b.x, y: b.y });
        }
      }

      // 포털
      if (world.portalCd <= 0 && hole.portals.length >= 2) {
        for (i = 0; i < hole.portals.length; i++) {
          var pa = hole.portals[i], pb = hole.portals[1 - i];
          if (len(b.x - pa[0], b.y - pa[1]) < 11) {
            var vl = len(b.vx, b.vy) || 1;
            b.x = pb[0] + b.vx / vl * 13;
            b.y = pb[1] + b.vy / vl * 13;
            world.portalCd = 0.6;
            ev.push({ t: 'portal', x: pa[0], y: pa[1], toX: pb[0], toY: pb[1] });
            break;
          }
        }
      }

      // 모래 진입
      if (inSand) {
        if (!world._wasSand) { ev.push({ t: 'sand', x: b.x, y: b.y }); world._wasSand = true; }
      } else { world._wasSand = false; }

      // 컵
      var cd = len(b.x - hole.cup[0], b.y - hole.cup[1]);
      if (cd < CUP_R && len(b.vx, b.vy) < CUP_SPEED) {
        world.sunk = true; world.stopped = true;
        b.x = hole.cup[0]; b.y = hole.cup[1]; b.vx = 0; b.vy = 0;
        ev.push({ t: 'cup', x: b.x, y: b.y });
        return ev;
      }
    }

    if (len(b.vx, b.vy) < STOP_V && b.air <= 0 && !world.sunk) {
      b.vx = 0; b.vy = 0;
      if (!world.stopped) { world.stopped = true; ev.push({ t: 'stop', x: b.x, y: b.y }); }
    }
    return ev;
  }

  // 한 샷을 끝까지 (물이면 리셋 +1타)
  function runShot(world, hole, angle, power, maxT) {
    maxT = maxT || 14;
    launch(world, angle, power);
    world.strokes += 1;
    var startX = world.ball.x, startY = world.ball.y;
    var minD = 1e9, guard = 0;
    var acc = [];
    while (!world.sunk && !world.stopped && world.t < maxT && guard++ < 240 * 20) {
      var ev = stepWorld(world, SUB, hole);
      for (var i = 0; i < ev.length; i++) {
        acc.push(ev[i]);
        if (ev[i].t === 'water') {
          world.waterHits += 1;
          world.strokes += 1;
          world.ball.x = startX; world.ball.y = startY;
          world.ball.vx = 0; world.ball.vy = 0;
          world.rest = { x: startX, y: startY };
          world.stopped = true;
          world._wasSand = false;
          world.ball.air = 0;
        }
      }
      minD = Math.min(minD, len(world.ball.x - hole.cup[0], world.ball.y - hole.cup[1]));
    }
    if (!world.sunk) {
      var d = len(world.ball.x - hole.cup[0], world.ball.y - hole.cup[1]);
      if (d < minD) minD = d;
    }
    if (!world.stopped && !world.sunk) { world.stopped = true; }
    if (!world.sunk) world.rest = { x: world.ball.x, y: world.ball.y };
    return {
      sunk: world.sunk, water: acc.some(function (e) { return e.t === 'water'; }),
      minD: minD, events: acc, x: world.ball.x, y: world.ball.y,
      strokes: world.strokes
    };
  }

  function simulateShot(hole, x, y, angle, power, maxT) {
    var w = createWorld(hole);
    w.ball.x = x; w.ball.y = y; w.rest = { x: x, y: y };
    return runShot(w, hole, angle, power, maxT);
  }

  // ---------------------------------------------------------------- 자동 풀이
  function findShot(world, hole, depthLeft) {
    var b = world.ball;
    var dx = hole.cup[0] - b.x, dy = hole.cup[1] - b.y;
    var dist = len(dx, dy) || 1;
    var base = Math.atan2(dy, dx);
    var best = null;
    var angles = [];
    var offs = [0, 2, -2, 4, -4, 7, -7, 10, -10, 15, -15, 22, -22, 31, -31, 42, -42];
    for (var i = 0; i < offs.length; i++) angles.push(base + offs[i] * Math.PI / 180);

    function test(angle, power) {
      var w = createWorld(hole);
      w.t = world.t;
      w.ball.x = b.x; w.ball.y = b.y; w.rest = { x: b.x, y: b.y };
      var res = runShot(w, hole, angle, power, 10);
      if (!best || res.minD < best.minD || (res.sunk && !best.sunk)) {
        best = { angle: angle, power: power, minD: res.sunk ? -1 : res.minD, sunk: res.sunk, res: res };
      }
      return res.sunk;
    }

    // 1) 컵 방향과 주변 각도에서 파워를 촘촘히 훑는다
    for (var a = 0; a < angles.length; a++) {
      for (var pp = 0.12; pp <= 1.0001; pp += 0.02) {
        if (test(angles[a], pp)) return best;
      }
    }

    // 2) 전방위 그리드 탐색
    var stepA = depthLeft > 1 ? 10 : 6;
    for (var deg = 0; deg < 360; deg += stepA) {
      for (var p2 = 0.16; p2 <= 1.0001; p2 += 0.06) {
        if (test(deg * Math.PI / 180, p2)) return best;
      }
    }

    if (!best) return null;
    // 3) 가장 가까웠던 샷 주변을 정밀 탐색
    for (var da = -4; da <= 4.001; da += 1) {
      for (var dp = -0.04; dp <= 0.0401; dp += 0.006) {
        var pp3 = clamp(best.power + dp, 0.05, 1);
        if (test(best.angle + da * Math.PI / 180, pp3)) return best;
      }
    }
    return best;
  }

  function autoSolve(hole, maxShots) {
    maxShots = maxShots || 2;
    var world = createWorld(hole);
    var plan = [];
    for (var s = 0; s < maxShots && !world.sunk; s++) {
      var shot = findShot(world, hole, maxShots - s);
      if (!shot) break;
      plan.push({ angle: shot.angle, power: shot.power, sunk: shot.sunk });
      var res = runShot(world, hole, shot.angle, shot.power, 10);
      if (!res.sunk && res.water) break;
      if (!res.sunk && world.stopped) {
        if (len(world.ball.x - hole.cup[0], world.ball.y - hole.cup[1]) < 1.2) break;
      }
    }
    return {
      sunk: world.sunk, strokes: world.strokes, waterHits: world.waterHits,
      plan: plan, x: world.ball.x, y: world.ball.y
    };
  }

  // ---------------------------------------------------------------- 스코어
  function scoreFor(par, strokes) {
    if (strokes <= 1) return { key: 'ace', label: '홀인원!', stars: 3, bonus: 45, diff: 1 - par };
    var diff = strokes - par;
    if (diff <= -2) return { key: 'eagle', label: '이글', stars: 3, bonus: 32, diff: diff };
    if (diff === -1) return { key: 'birdie', label: '버디', stars: 3, bonus: 22, diff: diff };
    if (diff === 0) return { key: 'par', label: '파', stars: 2, bonus: 10, diff: diff };
    if (diff === 1) return { key: 'bogey', label: '보기', stars: 1, bonus: 4, diff: diff };
    return { key: 'double', label: '더블 보기+', stars: 1, bonus: 2, diff: diff };
  }

  function coinsFor(par, strokes, waterHits) {
    var s = scoreFor(par, strokes);
    return Math.max(3, 12 + par * 4 + s.bonus - (waterHits || 0) * 3);
  }

  // ---------------------------------------------------------------- 스킨
  var SKINS = [
    { id: 'classic', name: '클래식', price: 0, base: '#ffffff', dark: '#dbe4e9', light: '#ffffff', accent: '#c3d0d8', pattern: 'dimple' },
    { id: 'watermelon', name: '수박', price: 120, base: '#63c25a', dark: '#3c9645', light: '#a6e596', accent: '#2b7a34', pattern: 'stripe' },
    { id: 'rainbow', name: '무지개', price: 220, base: '#fbfdff', dark: '#dde7ef', light: '#ffffff', accent: '#ff8a6b', pattern: 'rainbow' },
    { id: 'starlight', name: '별빛', price: 360, base: '#4a5bb5', dark: '#2f3b85', light: '#8f9ce8', accent: '#ffe08a', pattern: 'star' },
    { id: 'ocean', name: '바다', price: 520, base: '#4fc7e8', dark: '#1f9bc4', light: '#a8ecf7', accent: '#ffffff', pattern: 'bubble' },
    { id: 'honey', name: '꿀벌', price: 760, base: '#ffcf4d', dark: '#f0a52e', light: '#ffe9a0', accent: '#3a2c19', pattern: 'honey' }
  ];

  function skinById(id) {
    for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i];
    return SKINS[0];
  }

  // ---------------------------------------------------------------- 저장
  var SAVE_KEY = 'minigolf_island_v1';

  function defaultSave() {
    return { v: 1, coins: 0, unlocked: ['classic'], skin: 'classic', holes: {}, sound: true, last: 1, plays: 0 };
  }

  function sanitize(raw) {
    var d = defaultSave();
    if (!raw || typeof raw !== 'object') return d;
    var out = defaultSave();
    if (typeof raw.coins === 'number' && isFinite(raw.coins)) out.coins = clamp(Math.round(raw.coins), 0, 9999999);
    if (Array.isArray(raw.unlocked)) {
      out.unlocked = [];
      for (var i = 0; i < raw.unlocked.length; i++) {
        if (typeof raw.unlocked[i] === 'string' && skinById(raw.unlocked[i]).id === raw.unlocked[i] && out.unlocked.indexOf(raw.unlocked[i]) < 0) {
          out.unlocked.push(raw.unlocked[i]);
        }
      }
      if (out.unlocked.indexOf('classic') < 0) out.unlocked.unshift('classic');
    }
    if (typeof raw.skin === 'string' && out.unlocked.indexOf(raw.skin) >= 0) out.skin = raw.skin;
    if (raw.holes && typeof raw.holes === 'object') {
      for (var k in raw.holes) {
        if (!Object.prototype.hasOwnProperty.call(raw.holes, k)) continue;
        var id = parseInt(k, 10);
        if (!(id >= 1 && id <= 30)) continue;
        var h = raw.holes[k];
        if (!h || typeof h !== 'object') continue;
        var best = clamp(Math.round(Number(h.best) || 0), 0, 30);
        var stars = clamp(Math.round(Number(h.stars) || 0), 0, 3);
        if (h.cleared || best > 0) out.holes[id] = { cleared: true, best: best || 1, stars: stars || 1 };
      }
    }
    out.sound = raw.sound !== false;
    out.last = clamp(Math.round(Number(raw.last) || 1), 1, 30);
    out.plays = clamp(Math.round(Number(raw.plays) || 0), 0, 9999999);
    return out;
  }

  function loadSave(store) {
    try {
      store = store || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (!store) return defaultSave();
      var raw = store.getItem(SAVE_KEY);
      if (!raw) return defaultSave();
      return sanitize(JSON.parse(raw));
    } catch (e) { return defaultSave(); }
  }

  function writeSave(save, store) {
    try {
      store = store || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (!store) return false;
      store.setItem(SAVE_KEY, JSON.stringify(save));
      return true;
    } catch (e) { return false; }
  }

  function recordHole(save, id, strokes, stars) {
    var prev = save.holes[id];
    var rec = { cleared: true, best: strokes, stars: stars };
    if (prev) {
      rec.best = Math.min(prev.best || 99, strokes);
      rec.stars = Math.max(prev.stars || 0, stars);
    }
    save.holes[id] = rec;
    save.last = clamp(id, 1, 30);
    return rec;
  }

  function isUnlocked(save, id) {
    if (id <= 1) return true;
    var p = save.holes[id - 1];
    return !!(p && p.cleared);
  }

  function totalStars(save) {
    var s = 0;
    for (var k in save.holes) if (Object.prototype.hasOwnProperty.call(save.holes, k)) s += save.holes[k].stars || 0;
    return s;
  }

  function clearedCount(save) {
    var n = 0;
    for (var id = 1; id <= 30; id++) if (save.holes[id] && save.holes[id].cleared) n++;
    return n;
  }

  function nextHole(save) {
    for (var id = 1; id <= 30; id++) if (!(save.holes[id] && save.holes[id].cleared)) return id;
    return 30;
  }

  global.MG = {
    W: W, H: H, BORDER: BORDER, BR: BR, CUP_R: CUP_R, SUB: SUB, K_GRASS: K_GRASS, K_SAND: K_SAND,
    SKINS: SKINS, SAVE_KEY: SAVE_KEY,
    clamp: clamp, len: len, inRect: inRect,
    createWorld: createWorld, launch: launch, stepWorld: stepWorld, runShot: runShot,
    simulateShot: simulateShot, autoSolve: autoSolve,
    gateRect: gateRect,
    scoreFor: scoreFor, coinsFor: coinsFor,
    skinById: skinById,
    defaultSave: defaultSave, sanitize: sanitize, loadSave: loadSave, writeSave: writeSave,
    recordHole: recordHole, isUnlocked: isUnlocked, totalStars: totalStars,
    clearedCount: clearedCount, nextHole: nextHole
  };
})(typeof window !== 'undefined' ? window : globalThis);
