/* =========================================================================
   컬러 파이프 잇기 · COLOR PIPE — 게임 규칙 코어 (순수 로직, DOM 없음)
   -------------------------------------------------------------------------
   • N×N 격자, 같은 색 점 두 개를 한붓그리기로 잇는다.
   • 선은 겹칠 수 없고, 보드의 모든 칸을 채워야 완성(PERFECT).
   • 다른 색 선을 건드리면 그 선은 건드린 지점에서 잘린다.
   • 되돌리기 / 초기화 / 힌트(정답 경로 한 색 완성) 지원.
   ========================================================================= */
(function (global) {
  'use strict';

  /* 파스텔 젤리 팔레트 — 다크 네온 없음 */
  var PALETTE = [
    { key: 'coral', name: '코랄',   main: '#ff8f9a', deep: '#e05d6c', light: '#ffe0e4' },
    { key: 'mango', name: '망고',   main: '#ffa95e', deep: '#d9771f', light: '#ffe6cf' },
    { key: 'lemon', name: '레몬',   main: '#ffe15c', deep: '#c7a019', light: '#fff7c7' },
    { key: 'mint',  name: '민트',   main: '#7fe0a4', deep: '#1fa568', light: '#d7f8e4' },
    { key: 'sky',   name: '하늘',   main: '#8cc4f7', deep: '#3a88cf', light: '#dcf0ff' },
    { key: 'grape', name: '포도',   main: '#b99cf3', deep: '#7a4fd0', light: '#ece2ff' },
    { key: 'rose',  name: '로즈',   main: '#f793c9', deep: '#d65897', light: '#ffe0f1' },
    { key: 'teal',  name: '청록',   main: '#6fd8e0', deep: '#1b9aa8', light: '#d4f6f9' }
  ];

  function idx(n, r, c) { return r * n + c; }

  function inB(n, r, c) { return r >= 0 && c >= 0 && r < n && c < n; }

  function adjacent(n, a, b) {
    var ar = Math.floor(a / n), ac = a % n, br = Math.floor(b / n), bc = b % n;
    return Math.abs(ar - br) + Math.abs(ac - bc) === 1;
  }

  function samePath(p, q) {
    if (!p || !q || p.length !== q.length) return false;
    var fwd = true, rev = true, i;
    for (i = 0; i < p.length; i++) if (p[i] !== q[i]) { fwd = false; break; }
    if (fwd) return true;
    for (i = 0; i < p.length; i++) if (p[i] !== q[q.length - 1 - i]) { rev = false; break; }
    return rev;
  }

  /* 보드 상태 --------------------------------------------------------------- */
  function Board(stage) {
    var n = stage.size;
    this.stage = stage;
    this.n = n;
    this.k = stage.colors.length;
    this.paths = new Array(this.k);
    for (var i = 0; i < this.k; i++) this.paths[i] = null;
    this.owner = new Int16Array(n * n);
    this.owner.fill(-1);
    this.dots = new Int16Array(n * n);
    this.dots.fill(-1);
    for (i = 0; i < this.k; i++) {
      var c = stage.colors[i];
      this.dots[idx(n, c.a[0], c.a[1])] = i;
      this.dots[idx(n, c.b[0], c.b[1])] = i;
    }
    this.history = [];
    this.moves = 0;
    this.hintUsed = 0;
    this.stroke = null;
  }

  Board.prototype.cellOf = function (color, which) {
    var c = this.stage.colors[color];
    return idx(this.n, c[which][0], c[which][1]);
  };

  Board.prototype.clonePaths = function () {
    return this.paths.map(function (p) { return p ? p.slice() : null; });
  };

  Board.prototype.pushHistory = function () {
    this.history.push(this.clonePaths());
    if (this.history.length > 160) this.history.shift();
  };

  /* 한 색의 선을 통째로 교체 (owner 동기화) */
  Board.prototype.setColorPath = function (color, path) {
    var old = this.paths[color], i;
    if (old) {
      for (i = 0; i < old.length; i++) if (this.owner[old[i]] === color) this.owner[old[i]] = -1;
    }
    this.paths[color] = path;
    if (path) {
      for (i = 0; i < path.length; i++) this.owner[path[i]] = color;
    }
    return path;
  };

  /* 점이 아닌 칸에서 시작: 그 색 선을 그 칸까지만 남기고 이어 그리기 */
  Board.prototype.begin = function (r, c) {
    if (!inB(this.n, r, c)) return -1;
    var cell = idx(this.n, r, c);
    var dot = this.dots[cell];
    this.pushHistory();
    if (dot >= 0) {
      this.stroke = { color: dot, head: cell, started: false, changed: false, finish: false };
      if (this.paths[dot]) { this.setColorPath(dot, null); this.stroke.changed = true; }
      return dot;
    }
    var o = this.owner[cell];
    if (o < 0) { this.history.pop(); this.stroke = null; return -1; }
    var p = this.paths[o];
    var at = p.indexOf(cell);
    if (at < 0) { this.history.pop(); this.stroke = null; return -1; }
    if (at < p.length - 1) this.stroke = { color: o, head: cell, started: true, changed: true, finish: false };
    else this.stroke = { color: o, head: cell, started: true, changed: false, finish: false };
    this.setColorPath(o, p.slice(0, at + 1));
    return o;
  };

  /* 한 칸 이동 */
  Board.prototype.step = function (r, c) {
    var st = this.stroke;
    if (!st) return { ok: false, reason: 'no-stroke' };
    if (!inB(this.n, r, c)) return { ok: false, reason: 'outside' };
    var cell = idx(this.n, r, c);
    var color = st.color;
    if (cell === st.head) return { ok: true, kind: 'same' };
    if (!adjacent(this.n, st.head, cell)) return { ok: false, reason: 'far' };
    var p = this.paths[color];
    var dot = this.dots[cell];

    /* 자기 선을 한 칸 되짚으면 지우기 */
    if (st.started && p && p.length >= 2 && p[p.length - 2] === cell) {
      var tail = p.pop();
      if (this.owner[tail] === color) this.owner[tail] = -1;
      st.head = cell;
      st.changed = true;
      return { ok: true, kind: 'back' };
    }

    /* 점 */
    if (dot >= 0) {
      if (dot !== color) return { ok: false, reason: 'other-dot' };
      if (!st.started) { this.setColorPath(color, [st.head, cell]); st.started = true; }
      else { p.push(cell); this.owner[cell] = color; }
      st.head = cell;
      st.changed = true;
      st.finish = true;
      return { ok: true, kind: 'finish' };
    }

    /* 자기 선 위의 다른 지점 → 그 지점에서 잘라 이어 그리기 */
    var o = this.owner[cell];
    if (o === color) {
      var at = p.indexOf(cell);
      if (at >= 0 && at < p.length - 1) {
        var gone = p.splice(at + 1);
        for (var i = 0; i < gone.length; i++) if (this.owner[gone[i]] === color) this.owner[gone[i]] = -1;
        st.head = cell;
        st.changed = true;
        return { ok: true, kind: 'trim' };
      }
      return { ok: false, reason: 'self' };
    }

    /* 다른 색 선을 건드리면 그 선은 이 지점에서 끊긴다 */
    if (o >= 0) {
      var op = this.paths[o];
      var cut = op.indexOf(cell);
      if (cut >= 0) {
        var removed = op.splice(cut + 1);
        for (var j = 0; j < removed.length; j++) this.owner[removed[j]] = -1;
        st.changed = true;
      }
    }

    if (!st.started) { this.setColorPath(color, [st.head, cell]); st.started = true; }
    else { p.push(cell); this.owner[cell] = color; }
    st.head = cell;
    st.changed = true;
    return { ok: true, kind: 'extend' };
  };

  Board.prototype.end = function () {
    var st = this.stroke;
    this.stroke = null;
    if (!st) return { changed: false, status: this.status() };
    if (!st.changed) {
      this.history.pop();
    } else {
      this.moves++;
    }
    return { changed: st.changed, status: this.status(), finish: st.finish, color: st.color };
  };

  /* 점 탭 → 그 색 선 초기화 */
  Board.prototype.tap = function (r, c) {
    if (!inB(this.n, r, c)) return false;
    var dot = this.dots[idx(this.n, r, c)];
    if (dot < 0) return false;
    if (!this.paths[dot]) return false;
    this.pushHistory();
    this.setColorPath(dot, null);
    this.moves++;
    return true;
  };

  Board.prototype.status = function () {
    var n = this.n, connected = 0, filled = 0, i, cell;
    for (i = 0; i < this.k; i++) {
      var p = this.paths[i];
      if (!p || p.length < 2) continue;
      var a = this.cellOf(i, 'a'), b = this.cellOf(i, 'b');
      var e0 = p[0], e1 = p[p.length - 1];
      if ((e0 === a && e1 === b) || (e0 === b && e1 === a)) connected++;
    }
    for (cell = 0; cell < this.owner.length; cell++) if (this.owner[cell] >= 0) filled++;
    var total = n * n;
    return {
      connected: connected,
      total: this.k,
      filled: filled,
      empty: total - filled,
      cells: total,
      allConnected: connected === this.k,
      full: filled === total,
      complete: connected === this.k && filled === total
    };
  };

  Board.prototype.undo = function () {
    if (!this.history.length) return false;
    this.restore(this.history.pop());
    return true;
  };

  Board.prototype.restore = function (paths) {
    this.paths = new Array(this.k);
    var i;
    for (i = 0; i < this.k; i++) this.paths[i] = paths[i] ? paths[i].slice() : null;
    this.owner.fill(-1);
    for (i = 0; i < this.k; i++) {
      var p = this.paths[i];
      if (!p) continue;
      for (var j = 0; j < p.length; j++) this.owner[p[j]] = i;
    }
    this.stroke = null;
  };

  Board.prototype.reset = function () {
    if (this.status().filled === 0 && this.moves === 0) return false;
    var any = this.paths.some(function (p) { return !!p; });
    this.pushHistory();
    for (var i = 0; i < this.k; i++) this.setColorPath(i, null);
    if (any) this.moves++;
    return any;
  };

  /* 힌트 — 정답 경로 중 아직 맞지 않는 색 하나를 완성한다 */
  Board.prototype.hint = function () {
    var n = this.n, i, j;
    var target = -1;
    for (i = 0; i < this.k; i++) {
      var sol = this.stage.colors[i].path.map(function (x) { return x[0] * n + x[1]; });
      if (!samePath(this.paths[i], sol)) { target = i; break; }
    }
    if (target < 0) return -1;
    var want = this.stage.colors[target].path.map(function (x) { return x[0] * n + x[1]; });
    var wantSet = {};
    for (i = 0; i < want.length; i++) wantSet[want[i]] = true;
    this.pushHistory();

    /* 겹치는 다른 색 선은 그 지점에서 자른다 */
    for (j = 0; j < this.k; j++) {
      if (j === target) continue;
      var p = this.paths[j];
      if (!p) continue;
      var cut = -1;
      for (var t = 0; t < p.length; t++) if (wantSet[p[t]]) { cut = t; break; }
      if (cut >= 0) this.setColorPath(j, cut === 0 ? null : p.slice(0, cut));
    }
    this.setColorPath(target, want);
    this.hintUsed++;
    this.moves++;
    return target;
  };

  Board.prototype.solutionValid = function () {
    var seen = {};
    for (var i = 0; i < this.k; i++) {
      var p = this.stage.colors[i].path;
      if (!p || p.length < 2) return false;
      var a = this.cellOf(i, 'a'), b = this.cellOf(i, 'b');
      var s = p[0][0] * this.n + p[0][1], e = p[p.length - 1][0] * this.n + p[p.length - 1][1];
      if (!((s === a && e === b) || (s === b && e === a))) return false;
      for (var t = 0; t < p.length; t++) {
        var cell = p[t][0] * this.n + p[t][1];
        if (seen[cell]) return false;
        seen[cell] = true;
        if (t > 0) {
          var pr = p[t - 1][0], pc = p[t - 1][1];
          if (Math.abs(pr - p[t][0]) + Math.abs(pc - p[t][1]) !== 1) return false;
        }
      }
    }
    return Object.keys(seen).length === this.n * this.n;
  };

  /* 오늘의 퍼즐 — 날짜 문자열로 고정 선택 ---------------------------------- */
  function dailyIndex(dateStr, count) {
    var s = String(dateStr || '');
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h ^= h >>> 13;
    return Math.abs(h) % count;
  }

  function todayKey(d) {
    d = d || new Date();
    var y = d.getFullYear();
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var day = ('0' + d.getDate()).slice(-2);
    return '' + y + m + day;
  }

  /* 자체 점검 -------------------------------------------------------------- */
  function selfTest() {
    var out = [];
    function t(name, ok, detail) { out.push({ name: name, ok: !!ok, detail: detail || '' }); }
    var stages = global.FLOW_STAGES || [];
    var daily = global.FLOW_DAILY || [];

    t('캠페인 40 스테이지', stages.length === 40, stages.length + '개');
    t('데일리 퍼즐 풀 60', daily.length === 60, daily.length + '개');
    t('팔레트 8색', PALETTE.length === 8, PALETTE.length + '색');

    var sizes = {};
    stages.forEach(function (s) { sizes[s.size] = (sizes[s.size] || 0) + 1; });
    t('5·6·7·8 크기별 10판', sizes[5] === 10 && sizes[6] === 10 && sizes[7] === 10 && sizes[8] === 10,
      JSON.stringify(sizes));

    var allColor = true, allSolution = true, minLen = 99, kRange = [99, 0];
    stages.concat(daily).forEach(function (s) {
      s.colors.forEach(function (c) { minLen = Math.min(minLen, c.path.length); });
      kRange[0] = Math.min(kRange[0], s.colors.length);
      kRange[1] = Math.max(kRange[1], s.colors.length);
      var b = new Board(s);
      if (!b.solutionValid()) allSolution = false;
    });
    t('모든 퍼즐 정답 경로가 규칙에 맞음 (연결·전칸·겹침0)', allSolution);
    t('모든 경로 길이 4 이상', minLen >= 4, '최소 ' + minLen + '칸');
    t('색 수 4~8', kRange[0] >= 4 && kRange[1] <= 8, kRange.join('~'));

    var b1 = new Board(stages[0]);
    var c0 = stages[0].colors[0];
    var A = idx(b1.n, c0.a[0], c0.a[1]);
    var B = idx(b1.n, c0.b[0], c0.b[1]);
    t('점 위치 기록', b1.dots[A] === 0 && b1.dots[B] === 0, A + ',' + B);

    b1.begin(c0.a[0], c0.a[1]);
    t('점에서 드래그 시작', b1.stroke && b1.stroke.color === 0);
    b1.end();

    b1.begin(c0.a[0], c0.a[1]);
    var p0 = stages[0].colors[0].path;
    var r1 = b1.step(p0[1][0], p0[1][1]);
    t('인접 칸으로 이어짐', r1.ok && r1.kind === 'extend' && b1.paths[0].length === 2, JSON.stringify(r1));
    var far = b1.step(p0[1][0] + 2, p0[1][1] + 2);
    t('떨어진 칸 거절', !far.ok && far.reason === 'far', far.reason);
    b1.end();

    /* 되짚기 */
    b1.begin(p0[1][0], p0[1][1]);
    var back = b1.step(c0.a[0], c0.a[1]);
    b1.end();
    t('되짚으면 선이 줄어듦', back.ok && back.kind === 'back' && b1.paths[0].length === 1,
      b1.paths[0] ? b1.paths[0].length + '칸' : 'null');

    /* 정답 경로로 완성 */
    var bs = new Board(stages[0]);
    stages[0].colors.forEach(function (c, ci) {
      bs.begin(c.path[0][0], c.path[0][1]);
      for (var i = 1; i < c.path.length; i++) bs.step(c.path[i][0], c.path[i][1]);
      bs.end();
    });
    var st1 = bs.status();
    t('1탄 정답 경로로 완성', st1.complete && st1.connected === st1.total && st1.empty === 0,
      JSON.stringify(st1));

    /* 교차 = 다른 선 끊김 (3×3 합성 보드) */
    var syn = {
      size: 3,
      colors: [
        { a: [0, 0], b: [2, 0], path: [[0, 0], [0, 1], [1, 1], [2, 1], [2, 0]] },
        { a: [1, 0], b: [1, 2], path: [[1, 0], [1, 1], [1, 2]] }
      ]
    };
    var bx = new Board(syn);
    bx.begin(1, 0); bx.step(1, 1); bx.step(1, 2); bx.end();
    var lenB = bx.paths[1].length;
    bx.begin(0, 0);
    bx.step(0, 1);
    var cross = bx.step(1, 1);
    bx.end();
    t('다른 선 위로 그으면 그 선이 끊김',
      cross.ok && bx.paths[1].length === 2 && bx.paths[0].indexOf(idx(3, 1, 1)) >= 0,
      'B ' + lenB + '→' + bx.paths[1].length + ' · ' + cross.kind);
    t('교차한 칸은 새 선의 소유', bx.owner[idx(3, 1, 1)] === 0, String(bx.owner[idx(3, 1, 1)]));

    /* 자기 선 중간에서 이어 그리기 */
    var cA = stages[0].colors[0];
    var bt = new Board(stages[0]);
    bt.begin(cA.path[0][0], cA.path[0][1]);
    for (var i2 = 1; i2 < cA.path.length; i2++) bt.step(cA.path[i2][0], cA.path[i2][1]);
    bt.end();
    var midI = Math.floor(cA.path.length / 2);
    var midCell = cA.path[midI];
    bt.begin(midCell[0], midCell[1]);
    t('선 중간 지점에서 다시 그리기', bt.paths[0].length === midI + 1,
      bt.paths[0].length + '/' + (midI + 1));
    bt.end();

    /* 점 탭 초기화 */
    var bp = new Board(stages[0]);
    bp.begin(cA.path[0][0], cA.path[0][1]);
    for (var i3 = 1; i3 < cA.path.length; i3++) bp.step(cA.path[i3][0], cA.path[i3][1]);
    bp.end();
    var hadPath = !!bp.paths[0];
    var tapped = bp.tap(cA.path[0][0], cA.path[0][1]);
    t('점 탭 → 그 색 선만 초기화', hadPath && tapped && bp.paths[0] === null);

    /* 되돌리기 */
    var bu = new Board(stages[0]);
    bu.begin(cA.path[0][0], cA.path[0][1]);
    bu.step(cA.path[1][0], cA.path[1][1]);
    bu.end();
    var two = bu.paths[0].length;
    var okUndo = bu.undo();
    t('되돌리기 — 직전 상태 복원', okUndo && bu.paths[0] === null, '2칸→' + (bu.paths[0] ? bu.paths[0].length : '없음'));

    /* 초기화 */
    var br = new Board(stages[0]);
    br.begin(cA.path[0][0], cA.path[0][1]);
    br.step(cA.path[1][0], cA.path[1][1]);
    br.end();
    br.reset();
    t('초기화 — 모든 선 제거', br.paths.every(function (p) { return p === null; }));

    /* 힌트 */
    var bh = new Board(stages[0]);
    var hc = bh.hint();
    var hs = bh.status();
    var solPath = stages[0].colors[hc].path.map(function (x) { return x[0] * bh.n + x[1]; });
    t('힌트 — 한 색을 정답 경로로 완성', hc === 0 && samePath(bh.paths[hc], solPath), '색 ' + hc);
    t('힌트 뒤에도 겹침 없음', (function () {
      var seen = {};
      for (var i4 = 0; i4 < bh.k; i4++) {
        var pp = bh.paths[i4];
        if (!pp) continue;
        for (var j4 = 0; j4 < pp.length; j4++) {
          if (seen[pp[j4]]) return false;
          seen[pp[j4]] = true;
        }
      }
      return true;
    })(), hs.filled + '칸');

    /* 힌트로 전체 완성까지 */
    var bh2 = new Board(stages[2]);
    for (var guard = 0; guard < 12; guard++) {
      if (bh2.status().complete) break;
      bh2.hint();
    }
    t('힌트 반복 → 결국 완성', bh2.status().complete, JSON.stringify(bh2.status()));

    /* 빈 칸 상태 감지 */
    var bf = new Board(stages[0]);
    bf.begin(cA.path[0][0], cA.path[0][1]);
    bf.step(cA.path[1][0], cA.path[1][1]);
    bf.end();
    var sf = bf.status();
    t('일부만 이은 상태 = 미완성', !sf.allConnected && !sf.full, JSON.stringify(sf));

    /* 데일리 결정성 */
    t('데일리 날짜 인덱스 고정', dailyIndex('20261206', daily.length) === dailyIndex('20261206', daily.length) &&
      dailyIndex('20261207', daily.length) === dailyIndex('20261207', daily.length));
    t('데일리 날짜마다 다른 퍼즐', dailyIndex('20261206', daily.length) !== dailyIndex('20261207', daily.length),
      dailyIndex('20261206', daily.length) + ' vs ' + dailyIndex('20261207', daily.length));
    t('데일리 퍼즐 정답 검증', daily.every(function (s) { return new Board(s).solutionValid(); }));

    t('40 스테이지 해법 존재(정답 경로)', stages.every(function (s) { return new Board(s).solutionValid(); }));

    return out;
  }

  global.FlowCore = {
    PALETTE: PALETTE,
    Board: Board,
    idx: idx,
    adjacent: adjacent,
    samePath: samePath,
    dailyIndex: dailyIndex,
    todayKey: todayKey,
    selfTest: selfTest
  };
})(typeof window !== 'undefined' ? window : globalThis);
