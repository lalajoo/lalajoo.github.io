/* 🍱 도시락 쏙쏙 정리 — core.js
 *  · 폴리오미노 회전/배치 판정
 *  · 백트래킹 정답 탐색 (힌트 · 검증용)
 *  · 날짜 시드 데일리 퍼즐 생성기 (정답이 보장되는 분할 방식)
 */
(function () {
  "use strict";

  // ─────────────────────────────── 좌표 · 회전
  function norm(cells) {
    var mr = Infinity, mc = Infinity, i;
    for (i = 0; i < cells.length; i++) {
      if (cells[i][0] < mr) mr = cells[i][0];
      if (cells[i][1] < mc) mc = cells[i][1];
    }
    var out = cells.map(function (c) { return [c[0] - mr, c[1] - mc]; });
    out.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    return out;
  }

  function sig(cells) {
    return cells.map(function (c) { return c[0] + "," + c[1]; }).join(";");
  }

  // 90° 시계방향 회전 → (r,c) => (c, -r)
  function rotOnce(cells) {
    return norm(cells.map(function (c) { return [c[1], -c[0]]; }));
  }

  function orientations(cells) {
    var out = [], seen = {}, cur = norm(cells);
    for (var k = 0; k < 4; k++) {
      var s = sig(cur);
      if (!seen[s]) { seen[s] = 1; out.push(cur); }
      cur = rotOnce(cur);
    }
    return out;
  }

  function bbox(cells) {
    var w = 0, h = 0;
    cells.forEach(function (c) {
      if (c[0] + 1 > h) h = c[0] + 1;
      if (c[1] + 1 > w) w = c[1] + 1;
    });
    return { w: w, h: h };
  }

  // ─────────────────────────────── 판 모델
  function boardModel(b) {
    var rows = b.rows, cols = b.cols;
    var blocked = {}, hw = {}, vw = {}, i;
    (b.blocked || []).forEach(function (p) { blocked[p[0] + "," + p[1]] = 1; });
    (b.hwalls || []).forEach(function (p) { hw[p[0] + "," + p[1]] = 1; });
    (b.vwalls || []).forEach(function (p) { vw[p[0] + "," + p[1]] = 1; });

    var cells = [], index = {};
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        if (blocked[r + "," + c]) continue;
        index[r + "," + c] = cells.length;
        cells.push([r, c]);
      }
    }
    return {
      rows: rows, cols: cols, cells: cells, index: index,
      blocked: blocked, hw: hw, vw: vw,
      wallH: function (r, c) { return !!hw[r + "," + c]; },
      wallV: function (r, c) { return !!vw[r + "," + c]; },
      isBlocked: function (r, c) { return !!blocked[r + "," + c]; }
    };
  }

  // 조각을 (r,c) 에 놓을 수 있는가 (판 범위·소스컵·칸막이 통과 금지)
  function fits(model, cells, r, c) {
    var i, rr, cc;
    for (i = 0; i < cells.length; i++) {
      rr = cells[i][0] + r;
      cc = cells[i][1] + c;
      if (rr < 0 || rr >= model.rows || cc < 0 || cc >= model.cols) return false;
      if (model.isBlocked(rr, cc)) return false;
    }
    // 조각 내부에서 맞닿은 두 칸 사이에 칸막이가 있으면 안 됨
    var set = {};
    for (i = 0; i < cells.length; i++) set[(cells[i][0] + r) + "," + (cells[i][1] + c)] = 1;
    for (i = 0; i < cells.length; i++) {
      rr = cells[i][0] + r;
      cc = cells[i][1] + c;
      if (set[rr + "," + (cc + 1)] && model.wallV(rr, cc)) return false;
      if (set[(rr + 1) + "," + cc] && model.wallH(rr, cc)) return false;
    }
    return true;
  }

  // 조각 하나의 모든 놓을 자리 (회전 포함)
  function placements(model, cells) {
    var out = [], outs = orientations(cells);
    for (var o = 0; o < outs.length; o++) {
      var sh = outs[o], bb = bbox(sh);
      for (var r = 0; r <= model.rows - bb.h; r++) {
        for (var c = 0; c <= model.cols - bb.w; c++) {
          if (!fits(model, sh, r, c)) continue;
          var idxs = sh.map(function (p) { return model.index[(p[0] + r) + "," + (p[1] + c)]; });
          out.push({ rot: o, r: r, c: c, cells: sh, idx: idxs });
        }
      }
    }
    return out;
  }

  // ─────────────────────────────── 정답 탐색
  // placed: { pieceId: {r, c, rot} }  → 남은 조각으로 빈 칸을 다 채우는 배치를 찾는다
  function solveState(stage, placed) {
    var model = boardModel(stage);
    var n = model.cells.length;
    var avail = new Uint8Array(n);
    for (var i = 0; i < n; i++) avail[i] = 1;
    placed = placed || {};

    Object.keys(placed).forEach(function (pid) {
      var p = placed[pid], piece = stage.pieces[+pid];
      if (!piece) return;
      var sh = orientations(piece.cells)[p.rot || 0];
      sh.forEach(function (e) {
        var k = model.index[(e[0] + p.r) + "," + (e[1] + p.c)];
        if (k !== undefined) avail[k] = 0;
      });
    });

    var remain = [], all = [];
    stage.pieces.forEach(function (piece, pi) {
      var key = String(pi);
      if (placed[key]) return;
      var pls = placements(model, piece.cells);
      remain.push(pi);
      all[pi] = pls;
    });
    if (!remain.length) {
      for (var q = 0; q < n; q++) if (avail[q]) return null;
      return [];
    }

    var byCell = {};
    for (var t = 0; t < remain.length; t++) {
      var pi = remain[t];
      all[pi].forEach(function (pl) {
        pl.idx.forEach(function (ci) {
          (byCell[ci] = byCell[ci] || []).push([pi, pl]);
        });
      });
    }

    var result = null;
    var used = {};

    function rec(left) {
      if (!left.length) {
        for (var q2 = 0; q2 < n; q2++) if (avail[q2]) return false;
        return true;
      }
      // 빈 칸 중 놓을 수 있는 방법이 가장 적은 칸
      var bestCell = -1, bestOpts = null;
      for (var ci = 0; ci < n; ci++) {
        if (!avail[ci]) continue;
        var opts = [];
        var list = byCell[ci] || [];
        for (var k = 0; k < list.length; k++) {
          var p2 = list[k][0], pl2 = list[k][1];
          if (used[p2]) continue;
          var ok = true;
          for (var z = 0; z < pl2.idx.length; z++) if (!avail[pl2.idx[z]]) { ok = false; break; }
          if (ok) opts.push([p2, pl2]);
        }
        if (!opts.length) return false;
        if (bestOpts === null || opts.length < bestOpts.length) {
          bestCell = ci; bestOpts = opts;
        }
        if (opts.length === 1) break;
      }
      if (bestCell < 0) return false;
      for (var oi = 0; oi < bestOpts.length; oi++) {
        var pid2 = bestOpts[oi][0], placement = bestOpts[oi][1];
        used[pid2] = 1;
        placement.idx.forEach(function (x) { avail[x] = 0; });
        var next = left.filter(function (x) { return x !== pid2; });
        if (rec(next)) {
          place.push([pid2, placement]);
          used[pid2] = 0;
          placement.idx.forEach(function (x) { avail[x] = 1; });
          return true;
        }
        used[pid2] = 0;
        placement.idx.forEach(function (x) { avail[x] = 1; });
      }
      return false;
    }

    var place = [];
    if (!rec(remain)) return null;
    return place.reverse().map(function (e) {
      return { pieceId: e[0], rot: e[1].rot, r: e[1].r, c: e[1].c, cells: e[1].cells };
    });
  }

  // ─────────────────────────────── 데일리 생성기 (결정적)
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function rngFor(seed) {
    var a = seed >>> 0;
    var f = function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.int = function (n) { return Math.floor(f() * n); };
    f.pick = function (arr) { return arr[f.int(arr.length)]; };
    f.shuffle = function (arr) {
      for (var i = arr.length - 1; i > 0; i--) {
        var j = f.int(i + 1), t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      return arr;
    };
    return f;
  }

  function wallBetween(a, b, hw, vw) {
    if (a[0] === b[0] && Math.abs(a[1] - b[1]) === 1) return !!vw[a[0] + "," + Math.min(a[1], b[1])];
    if (a[1] === b[1] && Math.abs(a[0] - b[0]) === 1) return !!hw[Math.min(a[0], b[0]) + "," + a[1]];
    return true;
  }

  function neighbours(cell, rows, cols) {
    var out = [], d = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (var i = 0; i < 4; i++) {
      var r = cell[0] + d[i][0], c = cell[1] + d[i][1];
      if (r >= 0 && r < rows && c >= 0 && c < cols) out.push([r, c]);
    }
    return out;
  }

  function regionsOf(spec) {
    var rows = spec.rows, cols = spec.cols;
    var hw = {}, vw = {}, blocked = {}, out = [], seen = {};
    (spec.hwalls || []).forEach(function (p) { hw[p[0] + "," + p[1]] = 1; });
    (spec.vwalls || []).forEach(function (p) { vw[p[0] + "," + p[1]] = 1; });
    (spec.blocked || []).forEach(function (p) { blocked[p[0] + "," + p[1]] = 1; });
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var key = r + "," + c;
        if (blocked[key] || seen[key]) continue;
        var comp = [], stack = [[r, c]];
        seen[key] = 1;
        while (stack.length) {
          var cur = stack.pop();
          comp.push(cur);
          var nbs = neighbours(cur, rows, cols);
          for (var i = 0; i < nbs.length; i++) {
            var nb = nbs[i], k2 = nb[0] + "," + nb[1];
            if (blocked[k2] || seen[k2] || wallBetween(cur, nb, hw, vw)) continue;
            seen[k2] = 1; stack.push(nb);
          }
        }
        out.push(comp);
      }
    }
    return { comps: out, hw: hw, vw: vw, blocked: blocked };
  }

  function connected(cells, ctx, rows, cols) {
    if (!cells.length) return true;
    var set = {}, i;
    cells.forEach(function (c) { set[c[0] + "," + c[1]] = 1; });
    var start = cells[0], stack = [start], seen = {};
    seen[start[0] + "," + start[1]] = 1;
    var count = 1;
    while (stack.length) {
      var cur = stack.pop(), nbs = neighbours(cur, rows, cols);
      for (i = 0; i < nbs.length; i++) {
        var nb = nbs[i], k = nb[0] + "," + nb[1];
        if (!set[k] || seen[k]) continue;
        if (wallBetween(cur, nb, ctx.hw, ctx.vw)) continue;
        seen[k] = 1; count++; stack.push(nb);
      }
    }
    return count === cells.length;
  }

  function splitArea(area, k, rnd, maxSize, minSize) {
    if (k * minSize > area || k * maxSize < area) return null;
    var sizes = [], i;
    for (i = 0; i < k; i++) sizes.push(minSize);
    var left = area - k * minSize;
    var base = Math.floor(left / k), rem = left % k;
    for (i = 0; i < k; i++) sizes[i] += base;
    var idxs = sizes.map(function (_, j) { return j; });
    rnd.shuffle(idxs);
    for (i = 0; i < rem; i++) sizes[idxs[i]] += 1;
    for (var t = 0; t < 2 + rnd.int(4); t++) {
      var a = rnd.int(k), b = rnd.int(k);
      if (a !== b && sizes[a] < maxSize && sizes[b] > minSize) { sizes[a]++; sizes[b]--; }
    }
    return sizes;
  }

  function growBlob(left, start, size, ctx, rows, cols, rnd) {
    var blob = [start], used = {}, frontier = [], i;
    used[start[0] + "," + start[1]] = 1;
    neighbours(start, rows, cols).forEach(function (nb) {
      if (left[nb[0] + "," + nb[1]] && !wallBetween(start, nb, ctx.hw, ctx.vw)) frontier.push(nb);
    });
    while (blob.length < size) {
      if (!frontier.length) return null;
      var weights = [], total = 0;
      for (i = 0; i < frontier.length; i++) {
        var nb2 = frontier[i], free = 0;
        neighbours(nb2, rows, cols).forEach(function (x) {
          var k = x[0] + "," + x[1];
          if (left[k] && !used[k] && !wallBetween(nb2, x, ctx.hw, ctx.vw)) free++;
        });
        var w = 1 + Math.max(0, 4 - free) * 2;
        weights.push(w); total += w;
      }
      var pick = total * rnd(), acc = 0, chosen = frontier[0];
      for (i = 0; i < frontier.length; i++) {
        acc += weights[i];
        if (pick <= acc) { chosen = frontier[i]; break; }
      }
      frontier.splice(frontier.indexOf(chosen), 1);
      var ck = chosen[0] + "," + chosen[1];
      if (used[ck]) continue;
      blob.push(chosen);
      used[ck] = 1;
      neighbours(chosen, rows, cols).forEach(function (nb) {
        var k = nb[0] + "," + nb[1];
        if (left[k] && !used[k] && !wallBetween(chosen, nb, ctx.hw, ctx.vw) &&
            frontier.indexOf(nb) < 0) frontier.push(nb);
      });
    }
    return blob;
  }

  function tryPartition(spec, target, rnd) {
    var ctx = regionsOf(spec);
    var rows = spec.rows, cols = spec.cols;
    var total = ctx.comps.reduce(function (a, c) { return a + c.length; }, 0);
    if (total < target) return null;
    var plan = ctx.comps.map(function (comp) {
      return { comp: comp, k: Math.max(1, Math.round(comp.length * target / total)) };
    });
    var sumK = plan.reduce(function (a, p) { return a + p.k; }, 0);
    if (Math.abs(sumK - target) > 1) return null;

    var pieces = [];
    for (var pi = 0; pi < plan.length; pi++) {
      var comp = plan[pi].comp, k = plan[pi].k;
      var left = {};
      comp.forEach(function (c) { left[c[0] + "," + c[1]] = 1; });
      var sizes = splitArea(comp.length, k, rnd, 6, 1);
      if (!sizes) return null;
      sizes.sort(function (a, b) { return b - a; });
      for (var si = 0; si < sizes.length; si++) {
        var size = sizes[si];
        var leftCells = Object.keys(left).map(function (s) {
          return [parseInt(s.split(",")[0], 10), parseInt(s.split(",")[1], 10)];
        });
        if (si === sizes.length - 1) {
          if (leftCells.length !== size) return null;
          if (!connected(leftCells, ctx, rows, cols)) return null;
          pieces.push(norm(leftCells));
          left = {};
          continue;
        }
        var cand = leftCells.slice();
        rnd.shuffle(cand);
        cand.sort(function (a, b) {
          function deg(x) {
            var n = 0;
            neighbours(x, rows, cols).forEach(function (nb) {
              if (left[nb[0] + "," + nb[1]] && !wallBetween(x, nb, ctx.hw, ctx.vw)) n++;
            });
            return n;
          }
          return deg(a) - deg(b);
        });
        var blob = null;
        for (var ci = 0; ci < Math.min(10, cand.length); ci++) {
          var b = growBlob(left, cand[ci], size, ctx, rows, cols, rnd);
          if (!b) continue;
          var rest = leftCells.filter(function (x) {
            return !b.some(function (y) { return y[0] === x[0] && y[1] === x[1]; });
          });
          var restOk = true;
          // 남은 칸이 연결돼 있어야 한다
          (function () {
            if (!rest.length) { restOk = false; return; }
            var set = {};
            rest.forEach(function (c) { set[c[0] + "," + c[1]] = 1; });
            var st = [rest[0]], seen = {};
            seen[rest[0][0] + "," + rest[0][1]] = 1;
            var cnt = 1;
            while (st.length) {
              var cur = st.pop(), nbs = neighbours(cur, rows, cols);
              for (var q = 0; q < nbs.length; q++) {
                var nb3 = nbs[q], kk = nb3[0] + "," + nb3[1];
                if (!set[kk] || seen[kk]) continue;
                if (wallBetween(cur, nb3, ctx.hw, ctx.vw)) continue;
                seen[kk] = 1; cnt++; st.push(nb3);
              }
            }
            if (cnt !== rest.length) restOk = false;
          })();
          if (!restOk) continue;
          blob = b;
          break;
        }
        if (!blob) return null;
        pieces.push(norm(blob));
        blob.forEach(function (c) { delete left[c[0] + "," + c[1]]; });
      }
      if (Object.keys(left).length) return null;
    }
    return pieces;
  }

  var DAILY_FOODS = ["egg", "rice", "sausage", "shrimp", "broccoli", "tomato", "cutlet", "salmon", "bulgogi"];

  var DAILY_PRESETS = [
    { rows: 5, cols: 5, pieces: 6, hwalls: [], vwalls: [] },
    { rows: 5, cols: 6, pieces: 7, hwalls: [[1, 0], [1, 1], [1, 2], [1, 3], [1, 4], [1, 5]], vwalls: [] },
    { rows: 6, cols: 6, pieces: 9,
      hwalls: [[1, 0], [1, 1], [1, 2], [1, 3], [1, 4], [1, 5], [3, 0], [3, 1], [3, 2], [3, 3], [3, 4], [3, 5]],
      vwalls: [[4, 2], [5, 2]] },
    { rows: 5, cols: 6, pieces: 8,
      hwalls: [[2, 0], [2, 1], [2, 2], [2, 3], [2, 4], [2, 5]],
      vwalls: [[3, 1], [4, 1]] }
  ];

  var DAILY_NAMES = ["오늘의 도시락", "햇살 도시락", "정성 도시락", "동그랑 도시락", "소풍 도시락"];

  function makeDaily(dateKey) {
    var seed = hash("bento:" + dateKey);
    var rnd = rngFor(seed);
    var preset = DAILY_PRESETS[seed % DAILY_PRESETS.length];
    for (var attempt = 0; attempt < 400; attempt++) {
      var spec = {
        rows: preset.rows, cols: preset.cols,
        blocked: [], hwalls: preset.hwalls.slice(), vwalls: preset.vwalls.slice()
      };
      var pieces = tryPartition(spec, preset.pieces, rnd);
      if (!pieces) continue;
      var area = spec.rows * spec.cols;
      if (pieces.reduce(function (a, p) { return a + p.length; }, 0) !== area) continue;
      var order = pieces.map(function (_, i) { return i; });
      rnd.shuffle(order);
      var foods = DAILY_FOODS.slice();
      rnd.shuffle(foods);
      var out = order.map(function (pi, ti) {
        return { food: foods[ti % foods.length], cells: pieces[pi], sol: pieces[pi] };
      });
      return {
        id: 0, name: rnd.pick(DAILY_NAMES), diff: 2, diffName: "데일리",
        rows: spec.rows, cols: spec.cols, blocked: [], hwalls: spec.hwalls, vwalls: spec.vwalls,
        pieces: out, hints: 2, moves3: out.length + 2, moves2: out.length + 5,
        dailyKey: dateKey
      };
    }
    return null;
  }

  window.BentoCore = {
    norm: norm, sig: sig, orientations: orientations, bbox: bbox,
    boardModel: boardModel, fits: fits, placements: placements, solveState: solveState,
    hash: hash, rngFor: rngFor, makeDaily: makeDaily,
    DAILY_PRESETS: DAILY_PRESETS
  };
})();
