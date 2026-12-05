/* =====================================================================
   나사 톡톡 풀기 · SCREW JAM — core.js
   6x8 격자 · 겹친 아크릴 판재 · 나사 풀기 규칙 엔진 · DFS 솔버 · 무한 생성기.
   DOM 을 모른다. game.js 가 화면을 그리고, verify_game.py 가 규칙을 검증한다.
   tools/engine.py 와 **같은 순서**로 계산한다(교차 검증).

   규칙
     · 판재는 배열 순서대로 아래 → 위로 쌓인다(lv = index).
     · 위 판재가 덮은 칸의 나사는 누를 수 없다(흐리게 표시).
     · 누른 나사가 지금 열린 상자 색이면 상자로, 아니면 임시 대기 홀(5칸)로.
     · 상자가 3칸 차면 닫히고 다음 상자가 열리며, 대기 홀의 같은 색은 자동으로 날아간다.
     · 판재의 나사가 모두 빠지면 판재가 아래로 툭 떨어진다.
     · 대기 홀이 꽉 찼는데 지금 상자 색 나사를 누를 수 없으면 실패.
   ===================================================================== */
(function (root) {
  'use strict';

  var COLS = 6, ROWS = 8, BOX = 3, TRAY = 5;
  var COLORS = ['red', 'blue', 'yellow', 'mint', 'purple'];
  var TINTS = ['rose', 'sky', 'lemon', 'mint', 'lilac'];
  var STAGES = root.SCREW_STAGES || [];

  /* ------------------------------------------------------------------ */
  /* 준비                                                                */
  /* ------------------------------------------------------------------ */
  function prep(stage) {
    if (stage.__p) return stage.__p;
    var screws = [], plates = [], pi, p, sc, i, q;
    var cells = [];
    for (pi = 0; pi < stage.plates.length; pi++) {
      p = stage.plates[pi];
      plates.push({
        x: p.x, y: p.y, w: p.w, h: p.h, lv: pi,
        tint: p.tint || TINTS[pi % TINTS.length], screws: []
      });
      for (var j = 0; j < p.screws.length; j++) {
        sc = p.screws[j];
        i = screws.length;
        screws.push({ i: i, p: pi, x: sc.x, y: sc.y, color: sc.color });
        plates[pi].screws.push(i);
      }
    }
    for (pi = 0; pi < plates.length; pi++) {
      var set = {}; var pp = plates[pi];
      for (var a = 0; a < pp.w; a++) for (var b = 0; b < pp.h; b++) set[(pp.x + a) + ',' + (pp.y + b)] = 1;
      cells.push(set);
    }
    var blockers = [];
    for (i = 0; i < screws.length; i++) {
      var bl = [];
      for (q = screws[i].p + 1; q < plates.length; q++) {
        if (cells[q][screws[i].x + ',' + screws[i].y]) bl.push(q);
      }
      blockers.push(bl);
    }
    var pmask = [];
    for (pi = 0; pi < plates.length; pi++) {
      var m = 0;
      for (var k = 0; k < plates[pi].screws.length; k++) m |= (1 << plates[pi].screws[k]);
      pmask.push(m);
    }
    var colors = [];
    for (i = 0; i < screws.length; i++) colors.push(screws[i].color);
    var boxes = [];
    for (i = 0; i < stage.boxes.length; i++) boxes.push({ color: stage.boxes[i].color });
    var out = {
      stage: stage, screws: screws, plates: plates, boxes: boxes,
      n: screws.length, nb: boxes.length, blockers: blockers, pmask: pmask, colors: colors
    };
    Object.defineProperty(stage, '__p', { value: out, enumerable: false, configurable: true });
    return out;
  }

  function initial(n, nb) {
    var fills = [];
    for (var i = 0; i < nb; i++) fills.push(0);
    return { mask: (n >= 31 ? -1 : ((1 << n) - 1)), idx: 0, fills: fills, tray: [] };
  }

  function alivePlates(P, mask) {
    var out = [];
    for (var i = 0; i < P.pmask.length; i++) out.push((mask & P.pmask[i]) !== 0);
    return out;
  }

  function covered(P, mask, i) {
    var alive = alivePlates(P, mask), bl = P.blockers[i];
    for (var k = 0; k < bl.length; k++) if (alive[bl[k]]) return true;
    return false;
  }

  function tappable(P, mask) {
    var alive = alivePlates(P, mask), out = [], i, k;
    for (i = 0; i < P.screws.length; i++) {
      if (!((mask >> i) & 1)) continue;
      var bl = P.blockers[i], blocked = false;
      for (k = 0; k < bl.length; k++) if (alive[bl[k]]) { blocked = true; break; }
      if (!blocked) out.push(i);
    }
    return out;
  }

  function plateDone(P, mask, pi) { return (mask & P.pmask[pi]) === 0; }

  function sortTray(t) {
    return t.slice().sort(function (a, b) { return a < b ? -1 : (a > b ? 1 : 0); });
  }

  function settle(P, idx, fills, tray) {
    var nb = P.nb, guard = 0;
    while (guard++ < 200) {
      if (idx < nb && fills[idx] >= BOX) { idx++; continue; }
      if (idx >= nb) break;
      var c = P.boxes[idx].color, cnt = 0, i;
      for (i = 0; i < tray.length; i++) if (tray[i] === c) cnt++;
      if (cnt <= 0) break;
      var take = Math.min(BOX - fills[idx], cnt);
      fills[idx] += take;
      var left = [], drop = take, i;
      for (i = 0; i < tray.length; i++) {
        if (tray[i] === c && drop > 0) { drop--; continue; }
        left.push(tray[i]);
      }
      tray = sortTray(left);
      if (fills[idx] < BOX) break;
    }
    return { idx: idx, fills: fills, tray: tray };
  }

  /* 나사 하나 누르기. 불가능하면 null */
  function step(P, st, i, cap) {
    cap = cap || TRAY;
    if (!((st.mask >> i) & 1)) return null;
    if (covered(P, st.mask, i)) return null;
    var c = P.colors[i];
    var mask = st.mask & ~(1 << i);
    var fills = st.fills.slice(), tray = st.tray.slice();
    var where;
    if (st.idx < P.nb && P.boxes[st.idx].color === c && fills[st.idx] < BOX) {
      fills[st.idx]++;
      where = { to: 'box', box: st.idx };
    } else {
      if (tray.length >= cap) return null;
      tray.push(c); tray = sortTray(tray);
      where = { to: 'tray', slot: tray.length - 1 };
    }
    var s2 = settle(P, st.idx, fills, tray);
    return { state: { mask: mask, idx: s2.idx, fills: s2.fills, tray: s2.tray }, where: where };
  }

  /* 망치: 판재 하나 통째로 제거. 그 판재의 나사는 색 상자로 직행 */
  function hammer(P, st, pi, cap) {
    cap = cap || TRAY;
    if ((st.mask & P.pmask[pi]) === 0) return null;
    var mask = st.mask, fills = st.fills.slice(), tray = st.tray.slice();
    var list = P.plates[pi].screws;
    for (var k = 0; k < list.length; k++) {
      var i = list[k];
      if (!((mask >> i) & 1)) continue;
      mask &= ~(1 << i);
      var c = P.colors[i], j = -1;
      for (var q = st.idx; q < P.nb; q++) if (P.boxes[q].color === c && fills[q] < BOX) { j = q; break; }
      if (j < 0) {
        if (tray.length >= cap) return null;
        tray.push(c); tray = sortTray(tray);
      } else fills[j]++;
    }
    var s2 = settle(P, st.idx, fills, tray);
    return { mask: mask, idx: s2.idx, fills: s2.fills, tray: s2.tray };
  }

  function won(P, st) { return st.mask === 0; }

  function stuck(P, st, cap) {
    cap = cap || TRAY;
    if (st.mask === 0 || st.idx >= P.nb) return false;
    if (st.tray.length < cap) return false;
    var c = P.boxes[st.idx].color, cands = tappable(P, st.mask);
    for (var k = 0; k < cands.length; k++) if (P.colors[cands[k]] === c) return false;
    return true;
  }

  function status(P, st, cap) {
    if (won(P, st)) return 'win';
    if (stuck(P, st, cap)) return 'stuck';
    return 'play';
  }

  /* ------------------------------------------------------------------ */
  /* 솔버                                                                */
  /* ------------------------------------------------------------------ */
  function keyOf(st) {
    return st.mask + '|' + st.idx + '|' + st.fills.join(',') + '|' + st.tray.join(',');
  }

  function solve(stage, cap, limit) {
    cap = cap || TRAY; limit = limit || 300000;
    var P = prep(stage), start = initial(P.n, P.nb);
    var seen = {}, path = [], nodes = 0, hit = false;

    function dfs(st) {
      if (won(P, st)) return true;
      if (stuck(P, st, cap)) return false;
      if (++nodes > limit) return false;
      var k = keyOf(st);
      if (seen[k]) return false;
      seen[k] = 1;
      var active = st.idx < P.nb ? P.boxes[st.idx].color : null;
      var cands = tappable(P, st.mask);
      cands.sort(function (a, b) {
        var ca = P.colors[a], cb = P.colors[b];
        var ma = (ca === active ? 0 : 1), mb = (cb === active ? 0 : 1);
        if (ma !== mb) return ma - mb;
        var da = plateDone(P, st.mask, P.screws[a].p) ? 0 : 1;
        var db = plateDone(P, st.mask, P.screws[b].p) ? 0 : 1;
        if (da !== db) return da - db;
        return a - b;
      });
      for (var k2 = 0; k2 < cands.length; k2++) {
        var r = step(P, st, cands[k2], cap);
        if (!r) continue;
        path.push(cands[k2]);
        if (dfs(r.state)) return true;
        path.pop();
      }
      return false;
    }
    hit = dfs(start);
    return { ok: hit, path: hit ? path.slice() : [], nodes: nodes };
  }

  function trayPeak(stage, path) {
    var P = prep(stage), st = initial(P.n, P.nb), peak = 0;
    for (var i = 0; i < path.length; i++) {
      var r = step(P, st, path[i]);
      if (!r) break;
      st = r.state;
      if (st.tray.length > peak) peak = st.tray.length;
    }
    return peak;
  }

  /* ------------------------------------------------------------------ */
  /* 무한 스테이지 생성기 (tools/engine.py 와 같은 계산)                  */
  /* ------------------------------------------------------------------ */
  var MASK31 = 2147483647;
  function LCG(seed) {
    var s = seed % MASK31;
    if (s <= 0) s += MASK31 - 1;
    this.s = s;
  }
  LCG.prototype.next = function () { this.s = (this.s * 16807) % MASK31; return this.s; };
  LCG.prototype.int = function (n) { return this.next() % n; };
  LCG.prototype.pick = function (a) { return a[this.int(a.length)]; };
  LCG.prototype.shuffle = function (a) {
    for (var i = a.length - 1; i > 0; i--) { var j = this.int(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  };

  var SHAPES = [[2, 2], [2, 2], [2, 3], [3, 2], [3, 3], [2, 1], [1, 2], [1, 1]];

  function totalOf(plates) {
    var t = 0;
    for (var i = 0; i < plates.length; i++) t += plates[i].screws.length;
    return t;
  }

  function fixMultiple3(plates, rng, capTotal) {
    var guard = 0;
    while (totalOf(plates) % 3 !== 0 && guard++ < 40) {
      if (totalOf(plates) < 3) {
        var p0 = rng.pick(plates), taken = {}, free = [], a, b, q, k;
        for (q = 0; q < plates.length; q++) for (k = 0; k < plates[q].screws.length; k++) {
          taken[plates[q].screws[k].x + ',' + plates[q].screws[k].y] = 1;
        }
        for (a = 0; a < p0.w; a++) for (b = 0; b < p0.h; b++) {
          if (!taken[(p0.x + a) + ',' + (p0.y + b)]) free.push([p0.x + a, p0.y + b]);
        }
        if (free.length) {
          var c = rng.pick(free);
          p0.screws.push({ x: c[0], y: c[1], color: 'red' });
        }
        continue;
      }
      var cand = [];
      for (var i = 0; i < plates.length; i++) if (plates[i].screws.length >= 2) cand.push(plates[i]);
      if (!cand.length) return;
      var p = rng.pick(cand);
      p.screws.splice(rng.int(p.screws.length), 1);
    }
    while (totalOf(plates) > capTotal) {
      if (plates.length <= 3) return;
      plates.pop();
      while (totalOf(plates) % 3 !== 0 && totalOf(plates) > 0) {
        var cand2 = [];
        for (var j = 0; j < plates.length; j++) if (plates[j].screws.length >= 2) cand2.push(plates[j]);
        if (!cand2.length) return;
        var p2 = rng.pick(cand2);
        p2.screws.splice(rng.int(p2.screws.length), 1);
      }
    }
  }

  function flatOf(plates) {
    var out = [], base = 0;
    for (var pi = 0; pi < plates.length; pi++) {
      for (var k = 0; k < plates[pi].screws.length; k++) {
        out.push([pi, plates[pi].screws[k].x, plates[pi].screws[k].y, base]);
        base++;
      }
    }
    return out;
  }

  function tappableMask(plates, mask) {
    var flat = flatOf(plates), starts = [], acc = 0, q, j;
    for (var i = 0; i < plates.length; i++) { starts.push(acc); acc += plates[i].screws.length; }
    var alive = [];
    for (q = 0; q < plates.length; q++) {
      var a = false;
      for (j = 0; j < plates[q].screws.length; j++) if ((mask >> (starts[q] + j)) & 1) { a = true; break; }
      alive.push(a);
    }
    var out = [];
    for (var f = 0; f < flat.length; f++) {
      if (!((mask >> f) & 1)) continue;
      var pi = flat[f][0], x = flat[f][1], y = flat[f][2], blocked = false;
      for (q = pi + 1; q < plates.length; q++) {
        var qp = plates[q];
        if (alive[q] && qp.x <= x && x < qp.x + qp.w && qp.y <= y && y < qp.y + qp.h) { blocked = true; break; }
      }
      if (!blocked) out.push(f);
    }
    return out;
  }

  function validOrder(plates, rng) {
    var n = totalOf(plates), mask = (1 << n) - 1, order = [];
    while (mask) {
      var cands = tappableMask(plates, mask);
      var i = cands[rng.int(cands.length)];
      mask &= ~(1 << i);
      order.push(i);
    }
    return order;
  }

  function tryGen(level, seed) {
    var rng = new LCG(seed);
    var nPlates = Math.min(3 + Math.floor(level / 3), 10);
    var nColors = Math.min(2 + Math.floor(level / 6), COLORS.length);
    var plates = [], guard = 0;
    while (plates.length < nPlates && guard++ < 400) {
      var sh = rng.pick(SHAPES), w = sh[0], h = sh[1];
      var x = rng.int(COLS - w + 1), y = rng.int(ROWS - h + 1);
      var cells = {}, a, b;
      for (a = 0; a < w; a++) for (b = 0; b < h; b++) cells[(x + a) + ',' + (y + b)] = 1;
      var bad = false;
      for (var pi = 0; pi < plates.length; pi++) {
        var p = plates[pi], pc = {}, cnt = 0;
        for (a = 0; a < p.w; a++) for (b = 0; b < p.h; b++) {
          var k2 = (p.x + a) + ',' + (p.y + b);
          pc[k2] = 1;
          if (cells[k2]) cnt++;
        }
        var pArea = p.w * p.h, cArea = w * h;
        if (cnt === pArea) { bad = true; break; }     /* 기존 판재를 통째로 삼킴 */
        if (cnt === cArea) { bad = true; break; }     /* 같은 자리에 완전히 깔림 */
      }
      if (bad) continue;
      plates.push({ x: x, y: y, w: w, h: h, tint: TINTS[plates.length % TINTS.length], screws: [] });
      var k = 1 + rng.int(Math.min(4, w * h));
      var all = [];
      for (a = 0; a < w; a++) for (b = 0; b < h; b++) all.push([x + a, y + b]);
      rng.shuffle(all);
      var taken2 = {}, qq, kk;
      for (qq = 0; qq < plates.length; qq++) for (kk = 0; kk < plates[qq].screws.length; kk++) {
        taken2[plates[qq].screws[kk].x + ',' + plates[qq].screws[kk].y] = 1;
      }
      for (var t = 0; t < all.length; t++) {
        if (plates[plates.length - 1].screws.length >= k) break;
        var key2 = all[t][0] + ',' + all[t][1];
        if (taken2[key2]) continue;
        plates[plates.length - 1].screws.push({ x: all[t][0], y: all[t][1], color: 'red' });
        taken2[key2] = 1;
      }
      if (!plates[plates.length - 1].screws.length) plates.pop();
    }
    if (plates.length < 3) return null;
    fixMultiple3(plates, rng, 27);
    var total = totalOf(plates);
    if (total < 6 || total > 27 || total % 3 !== 0) return null;

    var order = validOrder(plates, rng);
    var flatColors = [], i;
    for (i = 0; i < total; i++) flatColors.push('red');
    var chunkColors = [], prev = null;
    for (var base = 0; base < total; base += 3) {
      var choices = [];
      for (i = 0; i < nColors; i++) if (COLORS[i] !== prev) choices.push(COLORS[i]);
      if (!choices.length) for (i = 0; i < nColors; i++) choices.push(COLORS[i]);
      var c = rng.pick(choices);
      prev = c;
      chunkColors.push(c);
      for (var t2 = 0; t2 < 3; t2++) flatColors[order[base + t2]] = c;
    }
    var idx = 0;
    for (var pi2 = 0; pi2 < plates.length; pi2++) {
      for (var s2 = 0; s2 < plates[pi2].screws.length; s2++) {
        plates[pi2].screws[s2].color = flatColors[idx++];
      }
    }
    var swaps = Math.min(14, level + 2);
    for (var sw = 0; sw < swaps; sw++) {
      var ia = rng.int(total), ib = rng.int(total);
      if (flatColors[ia] !== flatColors[ib]) {
        var sa = null, sb = null, kk = 0, pp, ss;
        for (pp = 0; pp < plates.length; pp++) {
          for (ss = 0; ss < plates[pp].screws.length; ss++) {
            if (kk === ia) sa = plates[pp].screws[ss];
            if (kk === ib) sb = plates[pp].screws[ss];
            kk++;
          }
        }
        if (sa && sb) {
          var tmp = sa.color; sa.color = sb.color; sb.color = tmp;
          var tc = flatColors[ia]; flatColors[ia] = flatColors[ib]; flatColors[ib] = tc;
        }
      }
    }
    var boxes = [];
    for (var bx = 0; bx < chunkColors.length; bx++) boxes.push({ color: chunkColors[bx] });
    return { no: 0, name: '', tip: '', boxes: boxes, plates: plates };
  }

  function gen(level, seed, maxTries) {
    maxTries = maxTries || 240;
    var lvl = Math.max(1, level | 0);
    for (var t = 0; t < maxTries; t++) {
      var s = (seed + t * 7919) % MASK31;
      if (s <= 0) s = 1;
      var st = tryGen(lvl, s);
      if (!st) continue;
      if (solve(st, TRAY, 60000).ok) return st;
    }
    return null;
  }

  root.SCREW = {
    COLS: COLS, ROWS: ROWS, BOX: BOX, TRAY: TRAY,
    COLORS: COLORS, TINTS: TINTS, STAGES: STAGES,
    prep: prep, initial: initial, alivePlates: alivePlates, covered: covered,
    tappable: tappable, plateDone: plateDone, step: step, hammer: hammer,
    won: won, stuck: stuck, status: status, solve: solve, trayPeak: trayPeak,
    gen: gen, LCG: LCG, _tryGen: tryGen, _settle: settle
  };
})(typeof window !== 'undefined' ? window : globalThis);
