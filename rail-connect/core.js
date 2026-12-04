/* 레일 연결 · RAIL CONNECT — 규칙 엔진 (DOM 없음)
   선로 조각의 연결성, 출발역→도착역 경로 탐색(BFS), 무한 모드 퍼즐 생성. */
(function (global) {
  'use strict';

  var DIRV = [[0, -1], [1, 0], [0, 1], [-1, 0]];      // N E S W
  var OPP = [2, 3, 0, 1];
  var BASE = { st: 5, cu: 3, te: 7, cr: 15 };          // N|S, N|E, N|E|S, 전체
  var TYPES = ['st', 'cu', 'te', 'cr'];

  function KEY(r, c) { return (r << 4) | c; }

  function rotMask(m, k) {
    k = ((k % 4) + 4) % 4;
    var o = 0;
    for (var d = 0; d < 4; d++) if (m & (1 << d)) o |= 1 << ((d + k) & 3);
    return o;
  }
  function tileMask(type, rot) {
    if (type === 'cr') return 15;
    if (type === 'st') return (rot & 1) ? 10 : 5;
    return rotMask(BASE[type], rot);
  }
  function isRotatable(type) { return type !== 'cr'; }
  function nextRot(type, rot) { return type === 'st' ? (rot ? 0 : 1) : ((rot + 1) & 3); }
  function rotDelta(type, rot, ok) {
    if (ok < 0) return 0;
    if (type === 'st') return ((ok & 1) - (rot & 1) + 2) & 1;
    return ((ok - rot) % 4 + 4) % 4;
  }
  function dirsOf(mask) {
    var a = [];
    for (var d = 0; d < 4; d++) if (mask & (1 << d)) a.push(d);
    return a;
  }

  function buildBoard(stage) {
    var b = {
      stage: stage, size: stage.size, tiles: {}, initial: {},
      rocks: {}, river: {}, stars: {}, bonus: {},
      start: { r: stage.start[0], c: stage.start[1], dir: stage.start[2] },
      goal: { r: stage.goal[0], c: stage.goal[1], dir: stage.goal[2] }
    };
    for (var i = 0; i < stage.cells.length; i++) {
      var c = stage.cells[i], k = KEY(c[0], c[1]);
      b.tiles[k] = { r: c[0], c: c[1], t: c[2], rot: c[3], ok: c[4] };
      b.initial[k] = c[3];
    }
    for (var j = 0; j < (stage.rocks || []).length; j++) b.rocks[KEY(stage.rocks[j][0], stage.rocks[j][1])] = 1;
    for (var k2 = 0; k2 < (stage.river || []).length; k2++) b.river[KEY(stage.river[k2][0], stage.river[k2][1])] = 1;
    for (var s = 0; s < (stage.stars || []).length; s++) b.stars[KEY(stage.stars[s][0], stage.stars[s][1])] = 1;
    for (var t = 0; t < (stage.bonus || []).length; t++) b.bonus[KEY(stage.bonus[t][0], stage.bonus[t][1])] = 1;
    return b;
  }

  function maskAt(b, r, c) {
    if (r === b.start.r && c === b.start.c) return 1 << b.start.dir;
    if (r === b.goal.r && c === b.goal.c) return 1 << b.goal.dir;
    var t = b.tiles[KEY(r, c)];
    return t ? tileMask(t.t, t.rot) : 0;
  }

  /* 출발역 → 도착역 최단 경로 (BFS). 없으면 null */
  function route(b) {
    var size = b.size;
    var start = KEY(b.start.r, b.start.c), goal = KEY(b.goal.r, b.goal.c);
    var prev = {}, seen = {}, q = [start];
    seen[start] = 1; prev[start] = -1;
    for (var qi = 0; qi < q.length; qi++) {
      var cur = q[qi];
      if (cur === goal) break;
      var r = cur >> 4, c = cur & 15, m = maskAt(b, r, c);
      for (var d = 0; d < 4; d++) {
        if (!(m & (1 << d))) continue;
        var nr = r + DIRV[d][0], nc = c + DIRV[d][1];
        if (nr < 0 || nc < 0 || nr >= size || nc >= size) continue;
        var nk = KEY(nr, nc);
        if (seen[nk]) continue;
        var nm = maskAt(b, nr, nc);
        if (!(nm & (1 << OPP[d]))) continue;
        seen[nk] = 1; prev[nk] = cur; q.push(nk);
      }
    }
    if (!seen[goal]) return null;
    var out = [], k = goal;
    while (k !== -1) { out.push([k >> 4, k & 15]); k = prev[k]; }
    out.reverse();
    return out;
  }

  function isSolved(b) { return !!route(b); }

  /* 경로 위에서 모을 수 있는 것들 (별 · 보너스 정거장) */
  function pickupsOnRoute(b, rt) {
    var got = [];
    if (!rt) return got;
    for (var i = 0; i < rt.length; i++) {
      var k = KEY(rt[i][0], rt[i][1]);
      if (b.stars[k]) got.push({ r: rt[i][0], c: rt[i][1], kind: 'star', index: i });
      else if (b.bonus[k]) got.push({ r: rt[i][0], c: rt[i][1], kind: 'bonus', index: i });
    }
    return got;
  }

  /* ---- 무한 모드 퍼즐 생성 ---- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function stageFromPath(size, path, rnd, opt) {
    opt = opt || {};
    var onPath = {}, i;
    for (i = 0; i < path.length; i++) onPath[KEY(path[i][0], path[i][1])] = 1;
    var cells = [];
    for (i = 1; i < path.length - 1; i++) {
      var r = path[i][0], c = path[i][1];
      var a = i - 1, b2 = i + 1;
      var d1 = dirIndex(path[a][0] - r, path[a][1] - c);
      var d2 = dirIndex(path[b2][0] - r, path[b2][1] - c);
      var mask = (1 << d1) | (1 << d2);
      var type = (d1 === OPP[d2]) ? 'st' : 'cu';
      var ok = -1;
      for (var k = 0; k < 4; k++) if (tileMask(type, k) === mask) { ok = k; break; }
      if (ok < 0) return null;
      var rot;
      if (rnd() < (opt.keep || 0)) rot = ok % (type === 'st' ? 2 : 4);
      else rot = type === 'st' ? 1 - (ok % 2) : (ok + 1 + Math.floor(rnd() * 3)) % 4;
      cells.push([r, c, type, rot, ok]);
    }
    var start = path[0], goal = path[path.length - 1];
    var sd = dirIndex(path[1][0] - start[0], path[1][1] - start[1]);
    var gd = dirIndex(path[path.length - 2][0] - goal[0], path[path.length - 2][1] - goal[1]);

    // 강: 경로가 곧게 지나가는 줄/칸 하나
    var river = [];
    if (opt.river) {
      var lines = [];
      for (var rr = 1; rr < size - 1; rr++) if (pathCrossesLine(path, true, rr)) lines.push(['row', rr]);
      for (var cc = 1; cc < size - 1; cc++) if (pathCrossesLine(path, false, cc)) lines.push(['col', cc]);
      if (lines.length) {
        var ln = lines[Math.floor(rnd() * lines.length)];
        if (ln[0] === 'row') for (var c3 = 0; c3 < size; c3++) river.push([ln[1], c3]);
        else for (var r3 = 0; r3 < size; r3++) river.push([r3, ln[1]]);
      }
    }
    var riverSet = {};
    for (i = 0; i < river.length; i++) riverSet[KEY(river[i][0], river[i][1])] = 1;

    // 별 — 경로 위 서로 다른 칸
    var stars = [];
    var idxs = [];
    for (i = 1; i < path.length - 1; i++) idxs.push(i);
    for (var fi2 = idxs.length - 1; fi2 > 0; fi2--) {
      var jj = Math.floor(rnd() * (fi2 + 1)), tt = idxs[fi2]; idxs[fi2] = idxs[jj]; idxs[jj] = tt;
    }
    var want = opt.stars == null ? 2 : opt.stars;
    idxs = idxs.slice(0, Math.min(want, idxs.length)).sort(function (x, y) { return x - y; });
    for (i = 0; i < idxs.length; i++) stars.push([path[idxs[i]][0], path[idxs[i]][1]]);

    // 방해 타일 · 바위
    var free = [];
    for (var r4 = 0; r4 < size; r4++) for (var c4 = 0; c4 < size; c4++) {
      var kk = KEY(r4, c4);
      if (onPath[kk] || riverSet[kk] || kk === KEY(start[0], start[1]) || kk === KEY(goal[0], goal[1])) continue;
      free.push([r4, c4]);
    }
    for (var fi = free.length - 1; fi > 0; fi--) {
      var j = Math.floor(rnd() * (fi + 1)), tmp = free[fi]; free[fi] = free[j]; free[j] = tmp;
    }
    var rocks = [];
    var wantRocks = opt.rocks || 0;
    for (i = 0; i < free.length && rocks.length < wantRocks; i++) rocks.push(free[i]);
    var rockSet = {};
    for (i = 0; i < rocks.length; i++) rockSet[KEY(rocks[i][0], rocks[i][1])] = 1;

    var decoyTypes = ['st', 'cu', 'cu', 'te', 'cr', 'st', 'cu', 'te'];
    var decoys = opt.decoys || 0, made = 0;
    for (i = 0; i < free.length && made < decoys; i++) {
      var cell = free[i];
      if (rockSet[KEY(cell[0], cell[1])]) continue;
      var t = decoyTypes[Math.floor(rnd() * decoyTypes.length)];
      var dr = t === 'cr' ? 0 : Math.floor(rnd() * (t === 'st' ? 2 : 4));
      cells.push([cell[0], cell[1], t, dr, -1]);
      made++;
    }

    var stage = {
      id: opt.id || 0, name: opt.name || '무한 모드', size: size,
      start: [start[0], start[1], sd], goal: [goal[0], goal[1], gd],
      cells: cells, rocks: rocks, river: river, stars: stars, bonus: []
    };
    return stage;
  }

  function dirIndex(dr, dc) {
    for (var d = 0; d < 4; d++) if (DIRV[d][0] === dr && DIRV[d][1] === dc) return d;
    return -1;
  }
  function pathCrossesLine(path, isRow, idx) {
    var hit = false, straight = true;
    for (var i = 0; i < path.length; i++) {
      var p = path[i], v = isRow ? p[0] : p[1];
      if (v !== idx) continue;
      hit = true;
      if (i > 0 && i < path.length - 1) {
        var a = path[i - 1], b = path[i + 1];
        var d1 = dirIndex(a[0] - p[0], a[1] - p[1]);
        var d2 = dirIndex(b[0] - p[0], b[1] - p[1]);
        if (d1 !== OPP[d2]) straight = false;
      }
    }
    return hit && straight;
  }

  function generateEndless(seed, level) {
    var rnd = mulberry32((seed * 2654435761 ^ (level * 40503 + 991)) >>> 0);
    var size = level <= 3 ? 5 : 6;
    var plen = Math.min(7 + Math.floor(level * 0.9), 18);
    if (plen > size * size - 4) plen = size * size - 4;
    var river = level >= 6;
    var wantRocks = level >= 4 ? Math.min(2 + Math.floor(level / 3), 6) : 0;
    var decoys = Math.min(4 + level, size * size - 8);
    for (var attempt = 0; attempt < 260; attempt++) {
      var border = [];
      for (var r = 0; r < size; r++) for (var c = 0; c < size; c++)
        if (r === 0 || c === 0 || r === size - 1 || c === size - 1) border.push([r, c]);
      var start = border[Math.floor(rnd() * border.length)];
      var path = [start], seen = {}, cur = start, prevDir = -1, dead = false;
      seen[KEY(start[0], start[1])] = 1;
      while (path.length < plen) {
        var opts = [];
        for (var d = 0; d < 4; d++) {
          var nr = cur[0] + DIRV[d][0], nc = cur[1] + DIRV[d][1];
          if (nr < 0 || nc < 0 || nr >= size || nc >= size || seen[KEY(nr, nc)]) continue;
          if (path.length + 1 < plen) {
            var open = 0;
            for (var d2 = 0; d2 < 4; d2++) {
              var ar = nr + DIRV[d2][0], ac = nc + DIRV[d2][1];
              if (ar >= 0 && ac >= 0 && ar < size && ac < size && !seen[KEY(ar, ac)]) open++;
            }
            if (!open) continue;
          }
          opts.push([d, nr, nc]);
        }
        if (!opts.length) { dead = true; break; }
        var pick = opts[Math.floor(rnd() * opts.length)];
        if (prevDir >= 0 && rnd() < 0.45) {
          for (var oi = 0; oi < opts.length; oi++) if (opts[oi][0] === prevDir) pick = opts[oi];
        }
        prevDir = pick[0];
        cur = [pick[1], pick[2]];
        path.push(cur);
        seen[KEY(cur[0], cur[1])] = 1;
      }
      if (dead || path.length !== plen) continue;
      if (Math.abs(path[path.length - 1][0] - start[0]) + Math.abs(path[path.length - 1][1] - start[1]) < 3) continue;
      var stage = stageFromPath(size, path, rnd, {
        id: 0, name: '무한 모드', stars: 2, decoys: decoys, rocks: wantRocks, river: river, keep: 0.1
      });
      if (!stage) continue;
      var board = buildBoard(stage);
      if (route(board)) continue; /* 시작부터 완성되면 다시 */
      return stage;
    }
    return null;
  }

  global.RailCore = {
    DIRV: DIRV, OPP: OPP, BASE: BASE, TYPES: TYPES,
    key: KEY, rotMask: rotMask, tileMask: tileMask, dirsOf: dirsOf,
    isRotatable: isRotatable, nextRot: nextRot, rotDelta: rotDelta,
    buildBoard: buildBoard, maskAt: maskAt, route: route, isSolved: isSolved,
    pickupsOnRoute: pickupsOnRoute, generateEndless: generateEndless,
    stageFromPath: stageFromPath, mulberry32: mulberry32
  };
})(typeof window !== 'undefined' ? window : globalThis);
