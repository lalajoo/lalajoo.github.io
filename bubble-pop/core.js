/* 🫧 버블 팝 슈터 · BUBBLE POP SHOOTER
   규칙 엔진 — DOM 없음 · 결정적(같은 시드·같은 입력이면 항상 같은 결과) */
var BubbleCore = (function () {
  'use strict';

  /* ────────────────────────────── 상수 ────────────────────────────── */
  var COLS = 11;             // 짝수 줄 버블 수 (홀수 줄은 10개)
  var ROWS = 14;             // 보드 최대 줄 수
  var R = 1;                 // 버블 반지름 (월드 단위)
  var D = 2;                 // 지름
  var ROW_H = Math.sqrt(3);  // 육각 격자 줄 간격
  var W = COLS * D;          // 22
  var SHOOTER_Y = 27.2;
  var CANVAS_H = 29.9;
  var STEP = 0.12;
  var MAX_BOUNCE = 12;
  var COLLIDE = D - 0.06;
  var DANGER_ROW = ROWS - 2; // 12
  var MAX_ANGLE = 1.34;      // 좌우 약 77°
  var BOOSTER_BOMB_RADIUS = 4.2;

  var COLORS = [null,
    { id: 1, name: '코랄',   hex: '#ff93a8', deep: '#ef6288', pale: '#ffd6df' },
    { id: 2, name: '스카이', hex: '#83cef6', deep: '#3fa4df', pale: '#d3efff' },
    { id: 3, name: '민트',   hex: '#8fe4c1', deep: '#3fbc92', pale: '#d6f7ea' },
    { id: 4, name: '레몬',   hex: '#ffe284', deep: '#eec03a', pale: '#fff5cc' },
    { id: 5, name: '라벤더', hex: '#c6abf8', deep: '#9673e6', pale: '#eadfff' },
    { id: 6, name: '피치',   hex: '#ffbf90', deep: '#f09355', pale: '#ffe5d1' }
  ];
  var RAINBOW = 7;
  var BOMB = 8;

  /* ────────────────────────────── 스테이지 30판 ────────────────────────────── */
  var GROUPS = [
    { n: 4, colors: 3, rows: 4, chicks: 3, stars: 0, shots: 22, rainbow: 0, bomb: 0, specials: 0 },
    { n: 4, colors: 3, rows: 5, chicks: 2, stars: 2, shots: 26, rainbow: 1, bomb: 0, specials: 0 },
    { n: 4, colors: 4, rows: 6, chicks: 3, stars: 2, shots: 28, rainbow: 1, bomb: 1, specials: 1 },
    { n: 4, colors: 4, rows: 6, chicks: 3, stars: 3, shots: 30, rainbow: 1, bomb: 1, specials: 1 },
    { n: 4, colors: 5, rows: 7, chicks: 4, stars: 3, shots: 32, rainbow: 1, bomb: 1, specials: 1 },
    { n: 4, colors: 5, rows: 7, chicks: 4, stars: 4, shots: 34, rainbow: 2, bomb: 1, specials: 2 },
    { n: 6, colors: 6, rows: 8, chicks: 5, stars: 5, shots: 38, rainbow: 2, bomb: 2, specials: 2 }
  ];

  var STAGES = [];
  (function buildStages() {
    var stage = 1;
    for (var g = 0; g < GROUPS.length; g++) {
      var gr = GROUPS[g];
      for (var i = 0; i < gr.n; i++) {
        STAGES.push({
          stage: stage, colors: gr.colors, rows: gr.rows,
          chicks: gr.chicks, stars: gr.stars, shots: gr.shots,
          rainbow: gr.rainbow, bomb: gr.bomb, specials: gr.specials,
          seed: 1000 + stage * 97
        });
        stage++;
      }
    }
  })();

  var ARCADE = {
    colors: 5, rows: 4, chicks: 0, stars: 0, shots: 0,
    rainbow: 3, bomb: 3, specials: 0, descentEvery: 8
  };

  /* ────────────────────────────── 난수 (xorshift32) ────────────────────────────── */
  function rnd(o) {
    var x = o.s >>> 0;
    x ^= (x << 13) >>> 0; x >>>= 0;
    x ^= x >>> 17;
    x ^= (x << 5) >>> 0; x >>>= 0;
    o.s = x >>> 0;
    return o.s / 4294967296;
  }

  /* 상태(state)의 rng 필드를 그대로 쓰는 난수 */
  function rndState(st) {
    var h = { s: st.rng >>> 0 };
    var v = rnd(h);
    st.rng = h.s >>> 0;
    return v;
  }

  /* ────────────────────────────── 격자 ────────────────────────────── */
  function rowLen(r) { return (r % 2 === 0) ? COLS : COLS - 1; }

  function valid(r, c) {
    return r >= 0 && r < ROWS && c >= 0 && c < rowLen(r);
  }

  function center(r, c) {
    return { x: R + D * c + (r % 2) * R, y: R + r * ROW_H };
  }

  function neighbors(r, c) {
    var even = (r % 2 === 0);
    var raw = even
      ? [[r, c - 1], [r, c + 1], [r - 1, c - 1], [r - 1, c], [r + 1, c - 1], [r + 1, c]]
      : [[r, c - 1], [r, c + 1], [r - 1, c], [r - 1, c + 1], [r + 1, c], [r + 1, c + 1]];
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      if (valid(raw[i][0], raw[i][1])) out.push({ r: raw[i][0], c: raw[i][1] });
    }
    return out;
  }

  function emptyGrid() {
    var g = [];
    for (var r = 0; r < ROWS; r++) {
      var row = [];
      for (var c = 0; c < rowLen(r); c++) row.push(0);
      g.push(row);
    }
    return g;
  }

  function cloneRows(rows) {
    var out = [];
    for (var r = 0; r < rows.length; r++) out.push(rows[r].slice());
    return out;
  }

  /* 같은 색 연결 덩어리 (무지개 포함 옵션) */
  function flood(grid, r0, c0, color, wildBlue) {
    var seen = {}, out = [], queue = [];
    var start = grid[r0][c0];
    if (!start) return out;
    if (start !== color && !(wildBlue && start === RAINBOW)) return out;
    queue.push({ r: r0, c: c0 });
    seen[r0 + ':' + c0] = 1;
    while (queue.length) {
      var p = queue.shift();
      out.push(p);
      var nb = neighbors(p.r, p.c);
      for (var i = 0; i < nb.length; i++) {
        var n = nb[i], k = n.r + ':' + n.c;
        if (seen[k]) continue;
        var v = grid[n.r][n.c];
        if (v === color || (wildBlue && v === RAINBOW)) {
          seen[k] = 1;
          queue.push(n);
        }
      }
    }
    return out;
  }

  /* 떠 있는(천장과 연결되지 않은) 버블 */
  function floatingCells(grid) {
    var mark = {}, queue = [], out = [];
    for (var c = 0; c < rowLen(0); c++) {
      if (grid[0][c]) { mark['0:' + c] = 1; queue.push({ r: 0, c: c }); }
    }
    while (queue.length) {
      var p = queue.shift();
      var nb = neighbors(p.r, p.c);
      for (var i = 0; i < nb.length; i++) {
        var n = nb[i], k = n.r + ':' + n.c;
        if (mark[k] || !grid[n.r][n.c]) continue;
        mark[k] = 1;
        queue.push(n);
      }
    }
    for (var r = 0; r < ROWS; r++) {
      for (var cc = 0; cc < rowLen(r); cc++) {
        if (grid[r][cc] && !mark[r + ':' + cc]) out.push({ r: r, c: cc });
      }
    }
    return out;
  }

  /* ────────────────────────────── 보드 생성 ────────────────────────────── */
  function makeBoard(seed, colors, rows, chicks, stars, specials) {
    var o = { s: (seed ^ 0x85ebca6b) >>> 0 };
    var grid = emptyGrid(), pets = emptyGrid();

    for (var r = 0; r < rows; r++) {
      var n = rowLen(r), c = 0;
      while (c < n) {
        var col = 1 + Math.floor(rnd(o) * colors);
        var run = 2 + Math.floor(rnd(o) * 3);
        for (var k = 0; k < run && c < n; k++) { grid[r][c] = col; c++; }
      }
    }

    var wanted = [];
    for (var i = 0; i < chicks; i++) wanted.push(1);
    for (var j = 0; j < stars; j++) wanted.push(2);

    var cands = [], used = {};
    for (var rr = rows - 1; rr >= 1; rr--) {
      for (var cc = 0; cc < rowLen(rr); cc++) {
        var v = grid[rr][cc];
        if (!v || v > 6) continue;
        var cl = flood(grid, rr, cc, v, false);
        if (cl.length < 3) continue;
        var key = cl.map(function (p) { return p.r + ':' + p.c; }).sort().join(',');
        if (used[key]) continue;
        used[key] = 1;
        cands.push({ r: rr, c: cc });
      }
    }

    var slots = [];
    if (wanted.length) {
      var step = cands.length / wanted.length;
      for (var w = 0; w < wanted.length && cands.length; w++) {
        var idx = Math.floor(w * step + step * 0.5);
        if (idx >= cands.length) idx = cands.length - 1;
        if (slots.indexOf(cands[idx]) === -1) slots.push(cands[idx]);
      }
      for (var q = 0; q < cands.length && slots.length < wanted.length; q++) {
        if (slots.indexOf(cands[q]) === -1) slots.push(cands[q]);
      }
      for (var rr3 = rows - 1; rr3 >= 1 && slots.length < wanted.length; rr3--) {
        for (var cc3 = 0; cc3 < rowLen(rr3) && slots.length < wanted.length; cc3++) {
          if (!grid[rr3][cc3]) continue;
          var extra = { r: rr3, c: cc3 };
          var dup = false;
          for (var z = 0; z < slots.length; z++) if (slots[z].r === rr3 && slots[z].c === cc3) dup = true;
          if (!dup) slots.push(extra);
        }
      }
    }

    var totalPets = 0;
    for (var w2 = 0; w2 < wanted.length && w2 < slots.length; w2++) {
      pets[slots[w2].r][slots[w2].c] = wanted[w2];
      totalPets++;
    }

    /* 무지개·폭탄 특수 버블은 펫 덩어리를 건드리지 않는 칸에 심는다 */
    for (var s = 0; s < specials; s++) {
      for (var t = 0; t < 60; t++) {
        var sr = 1 + Math.floor(rnd(o) * Math.max(1, rows - 2));
        var sc = Math.floor(rnd(o) * rowLen(sr));
        if (!grid[sr][sc] || grid[sr][sc] > 6 || pets[sr][sc]) continue;
        var cl2 = flood(grid, sr, sc, grid[sr][sc], false);
        var hasPet = false;
        for (var q2 = 0; q2 < cl2.length; q2++) if (pets[cl2[q2].r][cl2[q2].c]) hasPet = true;
        if (hasPet) continue;
        grid[sr][sc] = RAINBOW + Math.floor(rnd(o) * 2);
        break;
      }
    }

    return { grid: grid, pets: pets, totalPets: totalPets };
  }

  /* ────────────────────────────── 상태 ────────────────────────────── */
  function stageDef(stage) {
    var s = Math.max(1, Math.min(STAGES.length, stage | 0));
    return STAGES[s - 1];
  }

  function newState(cfg) {
    cfg = cfg || {};
    var mode = cfg.mode === 'arcade' ? 'arcade' : 'stage';
    var stage = cfg.stage ? Math.max(1, Math.min(STAGES.length, cfg.stage | 0)) : 1;
    var seed = (cfg.seed === undefined ? 777 : cfg.seed) >>> 0;
    var def = mode === 'stage' ? stageDef(stage) : ARCADE;
    var boardSeed = mode === 'stage' ? def.seed : seed;

    var board = makeBoard(boardSeed, def.colors, def.rows, def.chicks, def.stars, def.specials);
    var st = {
      mode: mode,
      stage: stage,
      seed: seed,
      rng: (seed ^ 0x9e3779b9) >>> 0,
      grid: board.grid,
      pets: board.pets,
      score: 0,
      shots: 0,
      combo: 0,
      bestCombo: 0,
      dropCount: 0,
      current: 1,
      next: 1,
      chicksRescued: 0,
      starsRescued: 0,
      totalPets: board.totalPets,
      shotsLeft: def.shots,
      shotLimit: def.shots,
      colorCount: def.colors,
      boosters: { rainbow: def.rainbow, bomb: def.bomb },
      cleared: false,
      gameOver: false,
      sinceDrop: 0,
      descentEvery: def.descentEvery || 8,
      ceilingDrops: 0,
      chickTotal: 0,
      starTotal: 0
    };
    for (var pr = 0; pr < ROWS; pr++) {
      for (var pc = 0; pc < rowLen(pr); pc++) {
        if (st.pets[pr][pc] === 1) st.chickTotal++;
        else if (st.pets[pr][pc] === 2) st.starTotal++;
      }
    }
    st.current = randColor(st);
    st.next = randColor(st);
    return st;
  }

  function boardColors(st) {
    var set = {}, out = [];
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < rowLen(r); c++) {
        var v = st.grid[r][c];
        if (v >= 1 && v <= 6 && !set[v]) { set[v] = 1; out.push(v); }
      }
    }
    out.sort(function (a, b) { return a - b; });
    return out;
  }

  function randColor(st) {
    var cols = boardColors(st);
    if (!cols.length) return 1 + Math.floor(rndState(st) * st.colorCount);
    return cols[Math.floor(rndState(st) * cols.length)];
  }

  /* ────────────────────────────── 조준 · 발사 경로 ────────────────────────────── */
  function clampAngle(a) {
    if (a !== a) return 0;
    if (a > MAX_ANGLE) return MAX_ANGLE;
    if (a < -MAX_ANGLE) return -MAX_ANGLE;
    return a;
  }

  function directAngle(x, y) {
    var dx = x - W / 2;
    var dy = y - SHOOTER_Y;
    if (dy > -0.6) dy = -0.6;
    return clampAngle(Math.atan2(dx, -dy));
  }

  function collide(st, x, y) {
    var r0 = Math.round((y - R) / ROW_H);
    var lo = Math.max(0, r0 - 2), hi = Math.min(ROWS - 1, r0 + 2);
    for (var r = lo; r <= hi; r++) {
      for (var c = 0; c < rowLen(r); c++) {
        if (!st.grid[r][c]) continue;
        var p = center(r, c);
        var dx = p.x - x, dy = p.y - y;
        if (dx * dx + dy * dy <= COLLIDE * COLLIDE) return { r: r, c: c };
      }
    }
    return null;
  }

  function isAnchor(st, r, c) {
    if (r === 0) return true;
    var nb = neighbors(r, c);
    for (var i = 0; i < nb.length; i++) if (st.grid[nb[i].r][nb[i].c]) return true;
    return false;
  }

  function snapCell(st, x, y) {
    var best = null, bestD = Infinity;
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < rowLen(r); c++) {
        if (st.grid[r][c]) continue;
        if (!isAnchor(st, r, c)) continue;
        var p = center(r, c);
        var dx = p.x - x, dy = p.y - y, d = dx * dx + dy * dy;
        if (d < bestD - 1e-9) { bestD = d; best = { r: r, c: c }; }
      }
    }
    if (best) return best;
    for (var r2 = 0; r2 < ROWS; r2++) {
      for (var c2 = 0; c2 < rowLen(r2); c2++) {
        if (st.grid[r2][c2]) continue;
        var p2 = center(r2, c2);
        var dx2 = p2.x - x, dy2 = p2.y - y, d2 = dx2 * dx2 + dy2 * dy2;
        if (d2 < bestD - 1e-9) { bestD = d2; best = { r: r2, c: c2 }; }
      }
    }
    return best;
  }

  function computePath(st, angle) {
    var a = clampAngle(angle);
    /* sin/cos 값을 1/4096 로 양자화해 JS·Python 이 완전히 같은 방향을 쓰게 한다 */
    var sx = Math.floor(Math.sin(a) * 4096 + 0.5) / 4096;
    var sy = Math.floor(Math.cos(a) * 4096 + 0.5) / 4096;
    var len = Math.sqrt(sx * sx + sy * sy);
    var dirx = sx / len, diry = -sy / len;

    var pos = { x: W / 2, y: SHOOTER_Y };
    var pts = [{ x: pos.x, y: pos.y }];
    var bounces = 0, hit = null, guard = 0;

    while (guard++ < 6000) {
      var nx = pos.x + dirx * STEP;
      var ny = pos.y + diry * STEP;

      if (nx < R) { nx = 2 * R - nx; dirx = -dirx; bounces++; pts.push({ x: R, y: ny }); }
      else if (nx > W - R) { nx = 2 * (W - R) - nx; dirx = -dirx; bounces++; pts.push({ x: W - R, y: ny }); }

      if (bounces > MAX_BOUNCE) { pos = { x: nx, y: ny }; pts.push(pos); hit = { type: 'limit' }; break; }

      if (ny - R <= 0) {
        pos = { x: nx, y: R };
        pts.push(pos);
        hit = { type: 'ceiling' };
        break;
      }

      var col = collide(st, nx, ny);
      if (col) { hit = { type: 'bubble', r: col.r, c: col.c }; break; }

      pos = { x: nx, y: ny };
      pts.push(pos);
    }

    var cell = hit ? snapCell(st, pos.x, pos.y) : null;
    return {
      angle: a, points: pts, x: pos.x, y: pos.y,
      cell: cell, hit: hit, bounces: bounces, hitWall: bounces > 0
    };
  }

  /* ────────────────────────────── 발사 처리 ────────────────────────────── */
  function dominantColor(st, cell) {
    var nb = neighbors(cell.r, cell.c);
    var count = {}, best = 0, bestN = 0;
    for (var i = 0; i < nb.length; i++) {
      var v = st.grid[nb[i].r][nb[i].c];
      if (v >= 1 && v <= 6) {
        count[v] = (count[v] || 0) + 1;
        if (count[v] > bestN || (count[v] === bestN && v < best)) { bestN = count[v]; best = v; }
      }
    }
    if (best) return best;
    var cols = boardColors(st);
    return cols.length ? cols[0] : 1;
  }

  function resolveShot(st, path) {
    var out = {
      ok: false, placed: null, popped: [], dropped: [], chicks: 0, stars: 0,
      gained: 0, combo: 0, cleared: false, gameOver: false, descended: false,
      color: 0, special: null
    };
    if (!path || !path.cell) return out;
    if (st.cleared || st.gameOver) return out;

    var cell = path.cell;
    var color = st.current;
    var special = color === RAINBOW ? 'rainbow' : (color === BOMB ? 'bomb' : null);
    var effective = color;
    if (special === 'rainbow') effective = dominantColor(st, cell);
    if (special === 'bomb') effective = 0;

    st.grid[cell.r][cell.c] = color;
    st.shots++;
    st.shotsLeft = Math.max(0, st.shotLimit - st.shots);
    out.ok = true;
    out.placed = { r: cell.r, c: cell.c };
    out.color = effective;
    out.special = special;

    var popped = [];
    if (special === 'bomb') {
      var cen = center(cell.r, cell.c);
      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < rowLen(r); c++) {
          if (!st.grid[r][c]) continue;
          var p = center(r, c);
          var dx = p.x - cen.x, dy = p.y - cen.y;
          if (dx * dx + dy * dy <= BOOSTER_BOMB_RADIUS * BOOSTER_BOMB_RADIUS) popped.push({ r: r, c: c });
        }
      }
      if (!popped.length) popped.push({ r: cell.r, c: cell.c });
    } else {
      popped = flood(st.grid, cell.r, cell.c, effective, true);
      if (popped.length < 3) popped = [];
    }

    var chicks = 0, stars = 0;
    for (var i = 0; i < popped.length; i++) {
      var q = popped[i];
      var pet = st.pets[q.r][q.c];
      if (pet === 1) chicks++;
      else if (pet === 2) stars++;
      var pcol = st.grid[q.r][q.c];
      popped[i] = { r: q.r, c: q.c, color: (pcol === RAINBOW || pcol === BOMB) ? effective : pcol, pet: pet };
      st.grid[q.r][q.c] = 0;
      st.pets[q.r][q.c] = 0;
    }

    var floats = floatingCells(st.grid);
    var floatPets = { chicks: 0, stars: 0 };
    for (var f = 0; f < floats.length; f++) {
      var fp = floats[f];
      var fpet = st.pets[fp.r][fp.c];
      if (fpet === 1) floatPets.chicks++;
      else if (fpet === 2) floatPets.stars++;
      var fcol = st.grid[fp.r][fp.c];
      floats[f] = { r: fp.r, c: fp.c, color: (fcol === RAINBOW || fcol === BOMB) ? 1 : fcol, pet: fpet };
      st.grid[fp.r][fp.c] = 0;
      st.pets[fp.r][fp.c] = 0;
    }

    st.chicksRescued += chicks + floatPets.chicks;
    st.starsRescued += stars + floatPets.stars;
    st.dropCount += floats.length;

    if (popped.length > 0 || floats.length > 0) st.combo++;
    else st.combo = 0;
    if (st.combo > st.bestCombo) st.bestCombo = st.combo;

    var mult = 1 + 0.25 * Math.min(Math.max(0, st.combo - 1), 4);
    var gained = Math.round((10 * popped.length + 25 * floats.length) * mult);
    if (floats.length >= 5) gained += 50;
    st.score += gained;

    st.current = st.next;
    st.next = randColor(st);

    if (st.mode === 'arcade') {
      st.sinceDrop++;
      if (st.sinceDrop >= st.descentEvery) {
        st.sinceDrop = 0;
        descend(st);
        out.descended = true;
      }
    }

    var danger = false;
    for (var dr = DANGER_ROW; dr < ROWS; dr++) {
      for (var dc = 0; dc < rowLen(dr); dc++) if (st.grid[dr][dc]) { danger = true; break; }
      if (danger) break;
    }
    if (danger) st.gameOver = true;

    if (st.mode === 'stage') {
      if (st.totalPets > 0 && st.chicksRescued + st.starsRescued >= st.totalPets) st.cleared = true;
      else if (st.shots >= st.shotLimit) st.gameOver = true;
    }
    if (st.cleared) st.gameOver = false;

    out.popped = popped;
    out.dropped = floats;
    out.chicks = chicks + floatPets.chicks;
    out.stars = stars + floatPets.stars;
    out.gained = gained;
    out.combo = st.combo;
    out.cleared = st.cleared;
    out.gameOver = st.gameOver;
    return out;
  }

  function descend(st) {
    var last = ROWS - 1, lost = 0;
    for (var c = 0; c < rowLen(last); c++) if (st.grid[last][c]) lost++;
    if (lost) { st.gameOver = true; return lost; }
    for (var r = ROWS - 1; r >= 1; r--) {
      var fromLen = rowLen(r - 1), toLen = rowLen(r);
      var g = [], p = [];
      for (var i = 0; i < toLen; i++) { g.push(0); p.push(0); }
      var keep = Math.min(fromLen, toLen);
      for (var k = 0; k < keep; k++) { g[k] = st.grid[r - 1][k]; p[k] = st.pets[r - 1][k]; }
      st.grid[r] = g; st.pets[r] = p;
    }
    var top = [], tp = [];
    for (var t = 0; t < rowLen(0); t++) {
      top.push(1 + Math.floor(rndState(st) * st.colorCount));
      tp.push(0);
    }
    st.grid[0] = top; st.pets[0] = tp;
    st.ceilingDrops++;
    return 0;
  }

  function swap(st) {
    if (st.cleared || st.gameOver) return false;
    var t = st.current; st.current = st.next; st.next = t;
    return true;
  }

  function useBooster(st, kind) {
    if (st.cleared || st.gameOver) return false;
    var key = kind === 'bomb' ? 'bomb' : 'rainbow';
    if (!st.boosters[key] || st.boosters[key] <= 0) return false;
    st.boosters[key]--;
    st.current = key === 'bomb' ? BOMB : RAINBOW;
    return true;
  }

  function petCells(st) {
    var out = [];
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < rowLen(r); c++) if (st.pets[r][c]) out.push({ r: r, c: c, kind: st.pets[r][c] });
    }
    return out;
  }

  function snapshot(st) {
    return {
      grid: cloneRows(st.grid),
      pets: cloneRows(st.pets),
      score: st.score,
      shots: st.shots,
      combo: st.combo,
      current: st.current,
      next: st.next,
      chicks: st.chicksRescued,
      stars: st.starsRescued,
      cleared: st.cleared,
      gameOver: st.gameOver,
      drops: st.dropCount,
      rng: st.rng,
      ceilingDrops: st.ceilingDrops
    };
  }

  function stateFromSpec(spec) {
    var st = newState({ mode: spec.mode || 'stage', stage: spec.stage || 1, seed: spec.seed || 777 });
    if (spec.shotLimit !== undefined) { st.shotLimit = spec.shotLimit; st.shotsLeft = spec.shotLimit; }
    if (spec.colorCount) st.colorCount = spec.colorCount;
    if (spec.rows) {
      st.grid = emptyGrid();
      st.pets = emptyGrid();
      st.totalPets = 0;
      for (var r = 0; r < spec.rows.length; r++) {
        var row = spec.rows[r];
        for (var c = 0; c < row.length && c < rowLen(r); c++) {
          var ch = row[c];
          if (ch === '.' || ch === ' ' || ch === '0') continue;
          if (ch === 'r' || ch === 'R') st.grid[r][c] = RAINBOW;
          else if (ch === 'b' || ch === 'B') st.grid[r][c] = BOMB;
          else st.grid[r][c] = parseInt(ch, 10);
        }
      }
      if (spec.pets) {
        for (var pr = 0; pr < spec.pets.length; pr++) {
          for (var pc = 0; pc < spec.pets[pr].length; pc++) {
            var ph = spec.pets[pr][pc];
            if (ph === 'c' || ph === 'C') { st.pets[pr][pc] = 1; st.totalPets++; }
            else if (ph === 's' || ph === 'S') { st.pets[pr][pc] = 2; st.totalPets++; }
          }
        }
      }
    }
    st.chickTotal = 0;
    st.starTotal = 0;
    for (var tr = 0; tr < ROWS; tr++) {
      for (var tc = 0; tc < rowLen(tr); tc++) {
        if (st.pets[tr][tc] === 1) st.chickTotal++;
        else if (st.pets[tr][tc] === 2) st.starTotal++;
      }
    }
    if (spec.current) st.current = spec.current;
    if (spec.next) st.next = spec.next;
    if (spec.boosters) st.boosters = { rainbow: spec.boosters.rainbow | 0, bomb: spec.boosters.bomb | 0 };
    if (spec.sinceDrop !== undefined) st.sinceDrop = spec.sinceDrop;
    if (spec.descentEvery !== undefined) st.descentEvery = spec.descentEvery;
    if (spec.score) st.score = spec.score;
    return st;
  }

  return {
    COLS: COLS, ROWS: ROWS, R: R, D: D, ROW_H: ROW_H, W: W,
    SHOOTER_Y: SHOOTER_Y, CANVAS_H: CANVAS_H, STEP: STEP,
    MAX_BOUNCE: MAX_BOUNCE, MAX_ANGLE: MAX_ANGLE, DANGER_ROW: DANGER_ROW,
    COLORS: COLORS, RAINBOW: RAINBOW, BOMB: BOMB,
    STAGES: STAGES, ARCADE: ARCADE,
    rowLen: rowLen, valid: valid, center: center, neighbors: neighbors,
    emptyGrid: emptyGrid, flood: flood, floatingCells: floatingCells,
    makeBoard: makeBoard, newState: newState, boardColors: boardColors,
    randColor: randColor, clampAngle: clampAngle, directAngle: directAngle,
    computePath: computePath, snapCell: snapCell, resolveShot: resolveShot,
    descend: descend, swap: swap, useBooster: useBooster, petCells: petCells,
    snapshot: snapshot, stateFromSpec: stateFromSpec, stageDef: stageDef
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = BubbleCore;
