/* ============================================================================
   미니 메트로 노선 · MINI METRO — 시뮬레이션 코어 (DOM 없음)
   역 · 노선 · 열차 · 승객 · 과부하 · 주간 업그레이드 · 다리 제한
   브라우저(window.MM_CORE)와 Node(module.exports) 양쪽에서 동작한다.
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MM_CORE = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WORLD = { w: 400, h: 720 };

  const SHAPES = ['circle', 'triangle', 'square', 'star', 'diamond'];
  const SHAPE_NAME = {
    circle: '동그라미', triangle: '세모', square: '네모',
    star: '별', diamond: '마름모'
  };

  const COLORS = [
    { id: 'coral', name: '코랄 레드', hex: '#e8755f', soft: '#f7c3b6' },
    { id: 'sky', name: '스카이 블루', hex: '#5aa9dd', soft: '#c2e0f2' },
    { id: 'mustard', name: '머스타드 옐로', hex: '#e0b53c', soft: '#f4e0a5' },
    { id: 'emerald', name: '에메랄드 그린', hex: '#3fa984', soft: '#bde3d4' },
    { id: 'lilac', name: '라일락', hex: '#8f7ed6', soft: '#d8d1f0' },
    { id: 'orange', name: '오렌지', hex: '#e4934f', soft: '#f6d3b3' }
  ];

  const CITIES = [
    {
      id: 'seoul', name: '서울', en: 'SEOUL', tag: '한강',
      desc: '넓은 한강을 건너는 첫 노선',
      startStations: 6, maxStations: 15,
      bridges: 2, weekLen: 35, goals: [30, 60, 100],
      spawnBase: 11.2, stationEvery: 15, speed: 96,
      river: { pts: [[-30, 300], [70, 288], [160, 306], [255, 292], [340, 300], [430, 296]], w: 36 },
      parks: [[62, 108, 22], [318, 132, 20], [96, 470, 24], [318, 500, 18]]
    },
    {
      id: 'tokyo', name: '도쿄', en: 'TOKYO', tag: '도쿄만',
      desc: '만을 따라 굽이치는 해안선',
      startStations: 6, maxStations: 16,
      bridges: 2, weekLen: 35, goals: [30, 65, 105],
      spawnBase: 10.9, stationEvery: 14.5, speed: 98,
      river: { pts: [[-30, 470], [60, 462], [140, 486], [210, 520], [290, 556], [430, 572]], w: 56 },
      parks: [[66, 140, 22], [318, 210, 22], [300, 380, 18], [86, 330, 18]]
    },
    {
      id: 'london', name: '런던', en: 'LONDON', tag: '템스강',
      desc: '구불구불한 템스강 사이 골목',
      startStations: 6, maxStations: 16,
      bridges: 2, weekLen: 35, goals: [35, 70, 115],
      spawnBase: 10.7, stationEvery: 14, speed: 98,
      river: { pts: [[-30, 340], [70, 330], [130, 362], [210, 336], [280, 368], [360, 346], [430, 354]], w: 28 },
      parks: [[80, 120, 20], [300, 120, 22], [110, 470, 22], [300, 500, 20]]
    },
    {
      id: 'paris', name: '파리', en: 'PARIS', tag: '센강',
      desc: '센강을 여러 번 건너는 노선망',
      startStations: 6, maxStations: 17,
      bridges: 2, weekLen: 35, goals: [35, 75, 120],
      spawnBase: 10.5, stationEvery: 13.5, speed: 100,
      river: { pts: [[-30, 250], [80, 270], [170, 250], [258, 286], [340, 268], [430, 276]], w: 26 },
      parks: [[70, 110, 20], [312, 130, 22], [90, 470, 22], [316, 480, 20]]
    },
    {
      id: 'endless', name: '무한 챌린지', en: 'ENDLESS', tag: '무한',
      desc: '목표 없이 버티는 끝없는 노선',
      startStations: 6, maxStations: 20,
      bridges: 3, weekLen: 35, goals: null,
      spawnBase: 10.4, stationEvery: 13, speed: 100,
      river: { pts: [[-30, 300], [120, 318], [215, 378], [320, 420], [430, 432]], w: 42 },
      parks: [[74, 116, 22], [318, 148, 20], [110, 240, 18], [300, 320, 18]]
    }
  ];

  const TRAIN_BASE_CAP = 6;
  const TRAIN_CAP_MAX = 24;
  const TRAIN_PER_LINE_MAX = 4;
  const LINE_MAX = 6;
  const BRIDGE_MAX = 8;
  const WAIT_MAX = 12;
  const OVERLOAD_LIMIT = 7;      // 대기 7명부터 과부하 타이머
  const OVERLOAD_TIME = 10;      // 10초를 버티면 게임오버
  const DWELL = 0.75;

  /* ---------------------------------------------------------------- utils */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function distPointSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const L2 = dx * dx + dy * dy;
    let t = L2 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
    t = clamp(t, 0, 1);
    const cx = ax + dx * t, cy = ay + dy * t;
    return Math.hypot(px - cx, py - cy);
  }

  function distToRiver(px, py, river) {
    let d = Infinity;
    const p = river.pts;
    for (let i = 1; i < p.length; i++) {
      d = Math.min(d, distPointSeg(px, py, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]));
    }
    return d;
  }

  function crossesRiver(a, b, river) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const steps = Math.max(3, Math.ceil(len / 3));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (distToRiver(a.x + dx * t, a.y + dy * t, river) < river.w * 0.5) return true;
    }
    return false;
  }

  /* --------------------------------------------------------------- lookup */
  function getCity(id) { return CITIES.find(c => c.id === id) || CITIES[0]; }
  function stationById(state, id) { return state.stations.find(s => s.id === id) || null; }
  function lineColor(id) { return COLORS.find(c => c.id === id) || COLORS[0]; }

  /* ---------------------------------------------------------------- lines */
  function makeLine(color, index) {
    return {
      id: 'line' + index,
      color: color.id,
      hex: color.hex,
      stations: [],
      trains: [makeTrain(0)],
      carriage: 0,
      geo: null
    };
  }

  function makeTrain(pos, dir, next) {
    return { pos: pos || 0, dir: dir || 1, next: next === undefined ? 1 : next, dwell: 0, pax: [], cap: TRAIN_BASE_CAP, anim: 0 };
  }

  function buildGeo(state, line) {
    const pts = [];
    for (const id of line.stations) {
      const s = stationById(state, id);
      if (s) pts.push({ x: s.x, y: s.y });
    }
    const cum = [0];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      cum.push(total);
    }
    const water = pts.map((p, i) => (i === 0 ? false : crossesRiver(pts[i - 1], pts[i], state.city.river)));
    line.geo = { pts, cum, total, water };
    for (const tr of line.trains) clampTrain(tr, line.geo);
    return line.geo;
  }

  function clampTrain(tr, g) {
    if (!g || g.cum.length < 2) { tr.pos = 0; tr.next = 0; tr.dir = 1; return; }
    let idx = 0, bd = Infinity;
    for (let i = 0; i < g.cum.length; i++) {
      const d = Math.abs(g.cum[i] - tr.pos);
      if (d < bd) { bd = d; idx = i; }
    }
    tr.pos = g.cum[idx];
    if (idx === 0) { tr.dir = 1; tr.next = 1; }
    else if (idx === g.cum.length - 1) { tr.dir = -1; tr.next = idx - 1; }
    else { tr.next = idx + tr.dir; }
    if (tr.next < 0) tr.next = 1;
    if (tr.next > g.cum.length - 1) tr.next = g.cum.length - 2;
  }

  /* ------------------------------------------------------------- stations */
  function findSpot(state, rng) {
    const river = state.city.river;
    const parks = state.city.parks || [];
    const tries = [38, 32, 27, 23];
    for (const minGap of tries) {
      for (let i = 0; i < 260; i++) {
        const x = 36 + rng() * (WORLD.w - 72);
        const y = 52 + rng() * (WORLD.h - 104);
        if (distToRiver(x, y, river) < river.w * 0.5 + 17) continue;
        let ok = true;
        for (const s of state.stations) {
          if (Math.hypot(s.x - x, s.y - y) < minGap) { ok = false; break; }
        }
        if (!ok) continue;
        for (const p of parks) {
          if (Math.hypot(p[0] - x, p[1] - y) < p[2] + 6) { ok = false; break; }
        }
        if (ok) return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
      }
    }
    return null;
  }

  function pickShape(rng, weights) {
    const w = weights || { circle: 34, triangle: 24, square: 24, star: 10, diamond: 8 };
    let total = 0;
    for (const k of SHAPES) total += w[k] || 0;
    let r = rng() * total;
    for (const k of SHAPES) {
      r -= w[k] || 0;
      if (r <= 0) return k;
    }
    return 'circle';
  }

  function addStation(state, shape) {
    const spot = findSpot(state, state.rng);
    if (!spot) return null;
    const st = {
      id: state.nextStationId++,
      x: spot.x,
      y: spot.y,
      shape: shape || pickShape(state.rng),
      wait: [],
      overload: 0,
      spawnT: state.city.spawnBase * (0.35 + state.rng() * 0.95),
      born: state.time,
      warned: false,
      justArrived: 1
    };
    state.stations.push(st);
    return st;
  }

  /* ------------------------------------------------------------- new game */
  function newGame(cityId, seed) {
    const city = getCity(cityId);
    const sd = (seed === undefined || seed === null) ? (Date.now() & 0x7fffffff) : (seed >>> 0);
    const state = {
      cityId: city.id,
      city: city,
      seed: sd,
      rng: mulberry32(sd),
      time: 0,
      acc: 0,
      week: 1,
      weekTimer: 0,
      status: 'playing',
      speed: 1,
      pendingUpgrade: null,
      stations: [],
      lines: [],
      nextStationId: 0,
      delivered: 0,
      stars: 0,
      bridges: city.bridges,
      bridgesUsed: 0,
      maxLines: 3,
      trainSpeed: city.speed,
      stationTimer: city.stationEvery * 0.85,
      spawned: 0,
      boarded: 0,
      transfers: 0,
      upgrades: { train: 0, carriage: 0, bridge: 0, line: 0 },
      over: null
    };
    for (let i = 0; i < 3; i++) state.lines.push(makeLine(COLORS[i], i));

    const start = ['circle', 'triangle', 'square', 'circle', 'star', 'triangle'];
    for (let i = 0; i < (city.startStations || 6); i++) addStation(state, start[i % start.length]);

    for (const line of state.lines) buildGeo(state, line);
    state.bridgesUsed = totalBridges(state);
    buildNetwork(state);
    return state;
  }

  function totalBridges(state) {
    let n = 0;
    for (const line of state.lines) {
      if (!line.geo) continue;
      for (const w of line.geo.water) if (w) n++;
    }
    return n;
  }

  /* --------------------------------------------------------------- connect */
  function connect(state, lineIdx, fromId, toId) {
    if (state.status !== 'playing') return { ok: false, reason: 'over' };
    if (state.pendingUpgrade) return { ok: false, reason: 'paused' };
    const line = state.lines[lineIdx];
    if (!line) return { ok: false, reason: 'noLine' };
    if (fromId === toId) return { ok: false, reason: 'same' };
    const a = stationById(state, fromId), b = stationById(state, toId);
    if (!a || !b) return { ok: false, reason: 'noStation' };

    let cand = line.stations.slice();
    const iF = cand.indexOf(fromId);
    const iT = cand.indexOf(toId);

    if (cand.length === 0) {
      cand = [fromId, toId];
    } else if (iT >= 0) {
      // 이미 지나가는 역으로 끌면 구간 취소
      if (iF < 0) return { ok: false, reason: 'already' };
      if (Math.abs(iF - iT) !== 1) return { ok: false, reason: 'already' };
      if (iF === 0) cand = cand.slice(1);
      else if (iF === cand.length - 1) cand = cand.slice(0, -1);
      else return { ok: false, reason: 'interior' };
      if (cand.length === 1) cand = [];
      if (cand.length === 0) cand = [];
    } else if (iF === 0) {
      cand.unshift(toId);
    } else if (iF === cand.length - 1) {
      cand.push(toId);
    } else if (iF > 0) {
      cand.splice(iF + 1, 0, toId);
    } else {
      return { ok: false, reason: 'notInLine' };
    }

    if (new Set(cand).size !== cand.length) return { ok: false, reason: 'dup' };

    // 다리(강 건너기) 검사
    const trial = state.lines.map((L, i) => (i === lineIdx ? cand : L.stations));
    let need = 0;
    for (const ids of trial) {
      for (let i = 1; i < ids.length; i++) {
        const s1 = stationById(state, ids[i - 1]), s2 = stationById(state, ids[i]);
        if (s1 && s2 && crossesRiver(s1, s2, state.city.river)) need++;
      }
    }
    if (need > state.bridges) {
      return { ok: false, reason: 'bridge', need: need, have: state.bridges };
    }

    line.stations = cand;
    buildGeo(state, line);
    if (line.stations.length < 2) {
      for (const tr of line.trains) { tr.pos = 0; tr.dir = 1; tr.dwell = 0; }
    }
    state.bridgesUsed = totalBridges(state);
    buildNetwork(state);
    return { ok: true, length: cand.length, bridges: need };
  }

  /* ------------------------------------------------------------ step logic */
  function spawnInterval(state, st) {
    const weekMul = Math.pow(0.92, state.week - 1);
    const n = Math.max(4, state.stations.length);
    const crowd = clamp(9 / (n + 2), 0.6, 1.05);
    const base = state.city.spawnBase * weekMul * crowd;
    return base * (0.72 + state.rng() * 0.62);
  }

  function pickDest(state, st) {
    const counts = {};
    let total = 0;
    for (const s of state.stations) {
      if (s.shape === st.shape) continue;
      counts[s.shape] = (counts[s.shape] || 0) + 1;
      total += 1;
    }
    if (!total) return null;
    let r = state.rng() * total;
    for (const k in counts) {
      r -= counts[k];
      if (r <= 0) return k;
    }
    return Object.keys(counts)[0];
  }

  function lineServes(line, shape, state) {
    for (const id of line.stations) {
      const s = stationById(state, id);
      if (s && s.shape === shape) return true;
    }
    return false;
  }

  /* ------------------------------------------------------------- network
     같은 역을 지나는 노선끼리 갈아탈 수 있다. 한 노선에서 갈아타기로
     목적지 모양에 닿을 수 있으면 그 노선에 탄다. */
  function buildNetwork(state) {
    const byStation = new Map();
    state.lines.forEach((l, i) => {
      for (const id of l.stations) {
        if (!byStation.has(id)) byStation.set(id, []);
        byStation.get(id).push(i);
      }
    });
    const direct = state.lines.map(l => {
      const set = new Set();
      for (const id of l.stations) {
        const s = stationById(state, id);
        if (s) set.add(s.shape);
      }
      return set;
    });
    const reach = state.lines.map((l, i) => {
      const seen = new Set([i]);
      const q = [i];
      const shapes = new Set(direct[i]);
      while (q.length) {
        const k = q.shift();
        for (const id of state.lines[k].stations) {
          for (const j of (byStation.get(id) || [])) {
            if (seen.has(j)) continue;
            seen.add(j); q.push(j);
            for (const sh of direct[j]) shapes.add(sh);
          }
        }
      }
      return shapes;
    });
    state.net = { byStation, direct, reach };
    state.netv = (state.netv || 0) + 1;
    return state.net;
  }

  function netOf(state) { return state.net || buildNetwork(state); }

  function arrive(state, line, lineIdx, tr, idx, events) {
    const st = stationById(state, line.stations[idx]);
    if (!st) return;
    const net = netOf(state);
    // 하차 · 환승
    let off = 0;
    const stay = [];
    for (const p of tr.pax) {
      if (p.dest === st.shape) { off++; continue; }
      const direct = net.direct[lineIdx] || new Set();
      if (!direct.has(p.dest)) {
        const others = (net.byStation.get(st.id) || []).filter(j =>
          j !== lineIdx && !p.via.includes(j) && (net.reach[j] || new Set()).has(p.dest)
        );
        if (others.length) {
          p.via = p.via.concat([lineIdx]);
          st.wait.push(p);
          state.transfers++;
          events.push({ type: 'transfer', station: st.id });
          continue;
        }
      }
      stay.push(p);
    }
    if (off) {
      tr.pax = stay;
      state.delivered += off;
      events.push({ type: 'alight', station: st.id, count: off, total: state.delivered });
    } else {
      tr.pax = stay;
    }
    // 승차 (환승 포함해 목적지에 닿을 수 있는 노선이면 탑승)
    let on = 0;
    const left = [];
    const reach = net.reach[lineIdx] || new Set();
    for (const p of st.wait) {
      if (tr.pax.length < tr.cap && reach.has(p.dest) && !p.via.includes(lineIdx)) {
        tr.pax.push(p);
        on++;
        state.boarded++;
      } else {
        left.push(p);
      }
    }
    st.wait = left;
    if (on) events.push({ type: 'board', station: st.id, count: on });
    tr.dwell = DWELL;
    tr.anim = 1;
    const stars = goalsMet(state);
    if (stars > state.stars) {
      state.stars = stars;
      events.push({ type: 'goal', stars: stars, at: st.id });
    }
  }

  function advanceTrain(state, line, lineIdx, tr, dt, events) {
    const g = line.geo;
    if (!g || g.total <= 0 || line.stations.length < 2) return;
    tr.anim = Math.max(0, tr.anim - dt * 3);
    if (tr.dwell > 0) {
      tr.dwell -= dt;
      if (tr.dwell <= 0) {
        tr.dwell = 0;
        events.push({ type: 'depart', line: lineIdx });
      }
      return;
    }
    let remain = state.trainSpeed * dt;
    let guard = 0;
    while (remain > 0 && guard++ < 8) {
      if (tr.next == null || tr.next < 0 || tr.next >= g.cum.length) {
        clampTrain(tr, g);
        return;
      }
      const target = g.cum[tr.next];
      const dist = Math.abs(target - tr.pos);
      if (dist <= remain + 1e-6) {
        tr.pos = target;
        remain -= dist;
        tr.inDir = tr.dir;
        arrive(state, line, lineIdx, tr, tr.next, events);
        if (tr.next >= g.cum.length - 1) tr.dir = -1;
        else if (tr.next <= 0) tr.dir = 1;
        tr.next = Math.max(0, Math.min(g.cum.length - 1, tr.next + tr.dir));
        if (tr.dwell > 0) break;
      } else {
        tr.pos += tr.dir * remain;
        remain = 0;
      }
    }
  }

  function goalsMet(state) {
    const g = state.city.goals;
    if (!g) return 0;
    let n = 0;
    for (const v of g) if (state.delivered >= v) n++;
    return n;
  }

  function stepSim(state, dt, events) {
    state.time += dt;
    state.weekTimer += dt;

    // 주간 업그레이드
    if (state.weekTimer >= state.city.weekLen) {
      state.weekTimer -= state.city.weekLen;
      state.week += 1;
      state.pendingUpgrade = { week: state.week, picks: [] };
      events.push({ type: 'week', week: state.week });
      return;
    }

    // 새 역
    state.stationTimer -= dt;
    if (state.stationTimer <= 0) {
      state.stationTimer = state.city.stationEvery * Math.pow(0.94, state.week - 1) * (0.85 + state.rng() * 0.35);
      if (state.stations.length < state.city.maxStations) {
        const st = addStation(state);
        if (st) events.push({ type: 'station', id: st.id, shape: st.shape });
      }
    }

    // 승객
    for (const st of state.stations) {
      st.spawnT -= dt;
      if (st.justArrived > 0) st.justArrived = Math.max(0, st.justArrived - dt * 1.6);
      if (st.spawnT <= 0) {
        st.spawnT = spawnInterval(state, st);
        if (st.wait.length < WAIT_MAX) {
          const dest = pickDest(state, st);
          if (dest) {
            st.wait.push({ dest: dest, via: [] });
            state.spawned++;
            events.push({ type: 'passenger', station: st.id });
          }
        }
      }
    }

    // 열차
    for (let i = 0; i < state.lines.length; i++) {
      const line = state.lines[i];
      for (const tr of line.trains) advanceTrain(state, line, i, tr, dt, events);
    }

    // 과부하
    for (const st of state.stations) {
      if (st.wait.length >= OVERLOAD_LIMIT) {
        st.overload += dt;
        if (!st.warned) {
          st.warned = true;
          events.push({ type: 'overload', station: st.id, count: st.wait.length });
        }
        if (st.overload >= OVERLOAD_TIME) {
          state.status = 'over';
          state.speed = 0;
          state.over = { station: st.id, reason: 'overload', time: state.time };
          events.push({ type: 'gameover', station: st.id });
          return;
        }
      } else {
        st.overload = Math.max(0, st.overload - dt * 1.7);
        if (st.overload === 0) st.warned = false;
      }
    }
  }

  function tick(state, dt, events) {
    events = events || [];
    if (state.status !== 'playing' || state.pendingUpgrade) return events;
    let budget = Math.min(dt, 120);
    state.acc += budget;
    const step = 1 / 30;
    while (state.acc >= step && state.status === 'playing' && !state.pendingUpgrade) {
      state.acc -= step;
      stepSim(state, step, events);
    }
    return events;
  }

  /* -------------------------------------------------------------- upgrades */
  function upgradeOptions(state) {
    const trainsUsed = state.lines.reduce((a, l) => a + l.trains.length, 0);
    const canTrain = state.lines.some(l => l.trains.length < TRAIN_PER_LINE_MAX);
    const canCarriage = state.lines.some(l => l.carriage < 3);
    return [
      { id: 'train', label: '새 열차 +1', icon: '🚃', desc: '열차가 한 대 더 다녀요', available: canTrain },
      { id: 'line', label: '새 노선 +1', icon: '🛤️', desc: '노선 색이 하나 늘어요', available: state.maxLines < LINE_MAX },
      { id: 'carriage', label: '객차 +1', icon: '🚋', desc: '열차 정원이 6명 늘어요', available: canCarriage },
      { id: 'bridge', label: '다리 +1', icon: '🌉', desc: '강을 한 번 더 건널 수 있어요', available: state.bridges < BRIDGE_MAX }
    ];
  }

  function applyOne(state, pick) {
    if (pick === 'train') {
      let best = null;
      for (const l of state.lines) {
        if (l.trains.length >= TRAIN_PER_LINE_MAX) continue;
        if (!best || l.trains.length < best.trains.length) best = l;
      }
      if (!best) return false;
      const tr = makeTrain(0, 1);
      tr.cap = TRAIN_BASE_CAP + best.carriage * 6;
      // 기존 열차 사이에 고르게 배치
      const g = best.geo;
      if (g && g.total > 0) {
        const k = best.trains.length;
        tr.pos = (g.total * k) / (k + 1);
        clampTrain(tr, g);
      }
      best.trains.push(tr);
      state.upgrades.train++;
      return true;
    }
    if (pick === 'carriage') {
      let best = null;
      for (const l of state.lines) {
        if (l.carriage >= 3) continue;
        if (!best || l.carriage < best.carriage) best = l;
      }
      if (!best) return false;
      best.carriage++;
      for (const tr of best.trains) tr.cap = Math.min(TRAIN_CAP_MAX, TRAIN_BASE_CAP + best.carriage * 6);
      state.upgrades.carriage++;
      return true;
    }
    if (pick === 'bridge') {
      if (state.bridges >= BRIDGE_MAX) return false;
      state.bridges++;
      state.upgrades.bridge++;
      return true;
    }
    if (pick === 'line') {
      if (state.maxLines >= LINE_MAX) return false;
      const used = new Set(state.lines.map(l => l.color));
      const color = COLORS.find(c => !used.has(c.id));
      if (!color) return false;
      state.lines.push(makeLine(color, state.lines.length));
      state.maxLines++;
      state.upgrades.line++;
      buildNetwork(state);
      return true;
    }
    return false;
  }

  function applyUpgrade(state, picks) {
    if (!state.pendingUpgrade) return { ok: false, reason: 'none' };
    if (!Array.isArray(picks) || picks.length !== 2) return { ok: false, reason: 'picks' };
    if (picks[0] === picks[1]) return { ok: false, reason: 'dup' };
    const opts = upgradeOptions(state);
    const applied = [];
    for (const p of picks) {
      const o = opts.find(x => x.id === p);
      if (!o || !o.available) return { ok: false, reason: 'unavailable', pick: p };
      applied.push(p);
    }
    for (const p of applied) applyOne(state, p);
    state.pendingUpgrade = null;
    return { ok: true, applied: applied };
  }

  /* ------------------------------------------------------------- helpers */
  function capacity(state) {
    let c = 0;
    for (const l of state.lines) for (const t of l.trains) c += t.cap;
    return c;
  }

  function waitingTotal(state) {
    return state.stations.reduce((a, s) => a + s.wait.length, 0);
  }

  function lineLengthUnits(line) { return line.geo ? line.geo.total : 0; }

  function trending(state) {
    // HUD: 대기 승객 수 · 과부하 위험 역
    let danger = null;
    for (const s of state.stations) {
      if (s.overload > 0 && (!danger || s.overload > danger.overload)) danger = s;
    }
    return { waiting: waitingTotal(state), danger: danger ? danger.id : null };
  }

  return {
    WORLD, SHAPES, SHAPE_NAME, COLORS, CITIES,
    TRAIN_BASE_CAP, TRAIN_CAP_MAX, TRAIN_PER_LINE_MAX, LINE_MAX, BRIDGE_MAX,
    WAIT_MAX, OVERLOAD_LIMIT, OVERLOAD_TIME, DWELL,
    getCity, newGame, tick, connect, buildGeo, crossesRiver, distToRiver,
    stationById, lineColor, upgradeOptions, applyUpgrade, goalsMet,
    buildNetwork, totalBridges, capacity, waitingTotal, lineLengthUnits, trending,
    findSpot, mulberry32
  };
});
