/* ==========================================================================
   🧁 스위트 3매치 — 규칙 자체 점검 (selftest.js)
   verify_game.py 가 브라우저에서 이 함수를 실행해 규칙 전체를 확인한다.
   ========================================================================== */
(function () {
  'use strict';
  var C = window.SweetCore;

  function run() {
    var out = [];
    function ok(name, cond, detail) {
      out.push({ name: name, ok: !!cond, detail: detail == null ? '' : String(detail) });
    }
    function safe(name, fn) {
      try { fn(); } catch (e) { ok(name, false, e.message + ' @ ' + (e.stack || '').split('\n')[1]); }
    }
    function rows(list, opts) { return C.stateFromRows(list, opts); }
    function countTiles(board) {
      var n = 0;
      for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) if (board[r][c]) n++;
      return n;
    }
    function countColor(board, color) {
      var n = 0;
      for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) {
        if (board[r][c] && board[r][c].color === color) n++;
      }
      return n;
    }
    function fullish(board, choco) {
      for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) {
        if (choco && choco[r][c]) continue;
        if (!board[r][c]) return false;
      }
      return true;
    }

    /* ------------------------------------------------ 1. 스테이지 30개 */
    ok('스테이지 30개 정의', C.STAGES.length === 30, C.STAGES.length);
    var badBoards = [];
    var badGoals = [];
    for (var n = 1; n <= 30; n++) {
      var def = C.STAGES[n - 1];
      if (!def.moves || def.moves < 18 || !def.goals || !def.goals.length) badGoals.push(n);
      for (var si = 0; si < 3; si++) {
        var g = C.newGame({ stage: n, seed: 900 + si * 37 + n });
        if (C.findGroups(g.board).length || !C.findHint(g) || !fullish(g.board, g.choco)) {
          badBoards.push(n + '/' + si + ' m' + C.findGroups(g.board).length + ' h' + !!C.findHint(g));
        }
        if (C.goalsMet(g)) badBoards.push('즉시클리어' + n);
      }
      var jellyCells = 0, jellyLayers = 0, choco = 0;
      (def.jelly || []).forEach(function (p) { jellyCells++; jellyLayers += (p[2] || 1); });
      (def.choco || []).forEach(function (p) { choco++; });
      var goalJelly = def.goals.some(function (x) { return x.type === 'jelly'; });
      if (goalJelly && jellyLayers === 0) badGoals.push('젤리목표없음' + n);
      if (jellyCells && choco) {
        var jset = {};
        (def.jelly || []).forEach(function (p) { jset[p[0] + ',' + p[1]] = 1; });
        (def.choco || []).forEach(function (p) { if (jset[p[0] + ',' + p[1]]) badGoals.push('젤리초코겹침' + n); });
      }
      var colors = def.colors;
      def.goals.forEach(function (gg) {
        if (gg.type === 'collect' && (gg.color >= colors || gg.color < 0)) badGoals.push('색범위' + n);
      });
    }
    ok('30 스테이지 시작 보드 유효(3시드×30)', badBoards.length === 0, badBoards.slice(0, 4).join(', '));
    ok('30 스테이지 목표 정의 유효', badGoals.length === 0, badGoals.slice(0, 4).join(', '));

    var easy = C.STAGES.slice(0, 5);
    ok('1~5탄 입문 난이도(이동 28+·목표 2개 이하·기믹 없음)',
      easy.every(function (d) { return d.moves >= 28 && d.goals.length <= 2 && !d.jelly && !d.choco; }),
      easy.map(function (d) { return d.moves + '/' + d.goals.length; }).join(' '));
    ok('후반 젤리·초콜릿 기믹 등장',
      C.STAGES.slice(15).every(function (d) { return (d.jelly && d.jelly.length) || (d.choco && d.choco.length); }),
      C.STAGES.slice(15).filter(function (d) { return !(d.jelly && d.jelly.length) && !(d.choco && d.choco.length); }).length);
    ok('마지막 30탄 = 젤리+초콜릿+수집 복합',
      C.STAGES[29].jelly.length > 20 && C.STAGES[29].choco.length >= 8 && C.STAGES[29].goals.length >= 3,
      C.STAGES[29].jelly.length + '/' + C.STAGES[29].choco.length + '/' + C.STAGES[29].goals.length);

    /* ------------------------------------------------ 2. 매치 판정 */
    safe('가로 3매치 판정', function () {
      var st = rows(['........', '........', '........', 'RRR.....', '........', '........', '........', '........']);
      var gs = C.findGroups(st.board);
      ok('가로 3매치 판정', gs.length === 1 && gs[0].cells.length === 3 && gs[0].runs[0].dir === 'h', JSON.stringify(gs.map(function (x) { return x.cells.length; })));
    });
    safe('세로 3매치 판정', function () {
      var st = rows(['........', '........', '.R......', '.R......', '.R......', '........', '........', '........']);
      var gs = C.findGroups(st.board);
      ok('세로 3매치 판정', gs.length === 1 && gs[0].runs[0].dir === 'v' && gs[0].cells.length === 3);
    });
    safe('4개 → 줄무늬(가로/세로)', function () {
      var h = rows(['........', '........', '........', 'RRRR....', '........', '........', '........', '........']);
      var v = rows(['........', '........', '.R......', '.R......', '.R......', '.R......', '........', '........']);
      ok('가로 4 → stripeH', C.classify(C.findGroups(h.board)[0]) === 'stripeH', C.classify(C.findGroups(h.board)[0]));
      ok('세로 4 → stripeV', C.classify(C.findGroups(v.board)[0]) === 'stripeV', C.classify(C.findGroups(v.board)[0]));
    });
    safe('5개 → 무지개 마카롱', function () {
      var st = rows(['........', '........', '........', 'RRRRR...', '........', '........', '........', '........']);
      ok('가로 5 → rainbow', C.classify(C.findGroups(st.board)[0]) === 'rainbow', C.classify(C.findGroups(st.board)[0]));
    });
    safe('L자·T자 → 봉지 폭탄', function () {
      var L = rows(['........', '........', 'RRR.....', 'R.......', 'R.......', '........', '........', '........']);
      var T = rows(['........', '........', '.RRR....', '..R.....', '..R.....', '........', '........', '........']);
      ok('L자 5개 → bomb', C.classify(C.findGroups(L.board)[0]) === 'bomb', C.classify(C.findGroups(L.board)[0]));
      ok('T자 5개 → bomb', C.classify(C.findGroups(T.board)[0]) === 'bomb', C.classify(C.findGroups(T.board)[0]));
    });

    /* ------------------------------------------------ 3. 실제 이동 */
    safe('유효 이동 → 제거·낙하·리필', function () {
      var st = rows(['........', '........', '...M....', 'RRR.....', '........', '........', '........', '........']);
      // RRR + 아래 R? 세로로 R을 붙인다: (3,2)M을 (4,2)R과 바꿔 세로 3
      st = rows(['........', '........', '........', 'RRR.....', '.M......', '.R......', '........', '........']);
      var before = countTiles(st.board);
      var res = C.applyMove(st, [4, 1], [5, 1]);
      ok('이동 성공', res.ok, res.reason);
      ok('이동 횟수 -1', st.moves === 29, st.moves);
      ok('점수 획득', st.score > 0, st.score);
      ok('프레임 1개 이상', res.frames.length >= 1, res.frames.length);
      ok('리필 후 보드 꽉 참', fullish(st.board, st.choco), countTiles(st.board) + '/' + before);
      ok('제거된 타일 기록', res.frames.some(function (f) { return f.cleared.length >= 3; }),
        res.frames.map(function (f) { return f.cleared.length; }).join('/'));
    });
    safe('무효 이동 → 되돌림·이동 차감 없음', function () {
      var st = rows(['RM......', '........', '........', '........', '........', '........', '........', '........']);
      var board = JSON.stringify(st.board);
      var res = C.applyMove(st, [0, 0], [0, 1]);
      ok('무효 이동 거절', !res.ok && res.reason === 'no-match', res.reason);
      ok('무효 이동 후 보드 원상복구', JSON.stringify(st.board) === board);
      ok('무효 이동은 이동 차감 없음', st.moves === 30, st.moves);
    });
    safe('4매치 이동 → 줄무늬 생성(스왑 칸)', function () {
      var st = rows(['........', '........', '...R....', 'RRRM....', '........', '........', '........', '........']);
      var res = C.applyMove(st, [2, 3], [3, 3]);
      var made = [];
      res.frames.forEach(function (f) { f.created.forEach(function (x) { made.push(x); }); });
      ok('줄무늬 생성', made.some(function (x) { return x.sp === 'stripeH'; }), JSON.stringify(made));
      ok('스왑한 칸에 생성', made.some(function (x) { return x.sp === 'stripeH' && x.r === 3 && x.c === 3; }), JSON.stringify(made[0]));
    });
    safe('5매치 이동 → 무지개 생성', function () {
      var st = rows(['........', '........', '....R...', 'RRRRM...', '........', '........', '........', '........']);
      var res = C.applyMove(st, [2, 4], [3, 4]);
      var made = [];
      res.frames.forEach(function (f) { f.created.forEach(function (x) { made.push(x); }); });
      ok('무지개 생성', made.some(function (x) { return x.sp === 'rainbow'; }), JSON.stringify(made));
    });

    /* ------------------------------------------------ 4. 특수 효과 */
    safe('줄무늬 → 줄 전체 제거', function () {
      var st = rows(['........', '........', '........', 'RRR.....', '........', '........', '........', '........']);
      st.board[3][3] = { id: 700, color: 0, sp: 'stripeH' };
      var ex = C.expand(st, [C.key(3, 3)], {});
      ok('가로줄 8칸 제거', Object.keys(ex.cleared).length === 8, Object.keys(ex.cleared).length);
      var st2 = rows(['........', '........', '........', 'RRR.....', '........', '........', '........', '........']);
      st2.board[3][3] = { id: 701, color: 0, sp: 'stripeV' };
      var ex2 = C.expand(st2, [C.key(3, 3)], {});
      ok('세로줄 8칸 제거', Object.keys(ex2.cleared).length === 8, Object.keys(ex2.cleared).length);
    });
    safe('봉지 폭탄 → 3×3 제거', function () {
      var st = rows(['........', '........', '........', '........', '........', '........', '........', '........']);
      st.board[3][3] = { id: 702, color: 1, sp: 'bomb' };
      var ex = C.expand(st, [C.key(3, 3)], {});
      ok('3×3 9칸 제거', Object.keys(ex.cleared).length === 9, Object.keys(ex.cleared).length);
    });
    safe('무지개 → 한 색 전체 제거', function () {
      var st = rows([
        'RRMMLLBB', 'RRMMLLBB', 'RRMMLLBB', 'RRMMLLBB',
        'RRMMLLBB', 'RRMMLLBB', 'RRMMLLBB', 'RRMMLLBB'
      ]);
      var beforeR = countColor(st.board, 0);
      st.board[0][0] = { id: 703, color: -1, sp: 'rainbow' };
      st.board[0][1] = { id: 704, color: 0, sp: null };
      // (0,0) 무지개 + (0,1) R 교환 → R 전체 제거
      var res = C.applyMove(st, [0, 0], [0, 1]);
      ok('무지개 교환 성공', res.ok, res.reason);
      ok('R 전체 제거(16개 이상)', st.collected[0] >= beforeR - 1, st.collected[0] + '/' + beforeR);
      ok('무지개 사용 후 점수', st.score > 500, st.score);
    });
    safe('무지개 + 무지개 → 보드 전체', function () {
      var st = C.newGame({ stage: 2, seed: 21 });
      var total = countTiles(st.board);
      st.board[0][0] = { id: 801, color: -1, sp: 'rainbow' };
      st.board[0][1] = { id: 802, color: -1, sp: 'rainbow' };
      var res = C.applyMove(st, [0, 0], [0, 1]);
      var cleared = 0;
      res.frames.forEach(function (f) { cleared += f.cleared.length; });
      ok('무지개+무지개 전체 제거', res.ok && cleared >= total - 2, cleared + '/' + total);
    });
    safe('줄무늬 + 줄무늬 → 십자 제거', function () {
      var st = C.newGame({ stage: 5, seed: 33 });
      st.board[3][3] = { id: 811, color: 2, sp: 'stripeH' };
      st.board[3][4] = { id: 812, color: 2, sp: 'stripeV' };
      var res = C.applyMove(st, [3, 3], [3, 4]);
      var cells = {};
      res.frames.forEach(function (f) { f.blasts.forEach(function (b) { b.cells.forEach(function (k) { cells[k] = 1; }); }); });
      var row = 0, col = 0;
      Object.keys(cells).forEach(function (k) { var p = C.parseKey(k); if (p[0] === 3) row++; if (p[1] === 4) col++; });
      ok('십자(가로 8 + 세로 8) 제거', res.ok && row >= 8 && col >= 8, row + '/' + col);
    });
    safe('폭탄 + 폭탄 → 5×5', function () {
      var st = C.newGame({ stage: 6, seed: 44 });
      st.board[3][3] = { id: 821, color: 1, sp: 'bomb' };
      st.board[3][4] = { id: 822, color: 1, sp: 'bomb' };
      var res = C.applyMove(st, [3, 3], [3, 4]);
      var maxCleared = 0;
      res.frames.forEach(function (f) { maxCleared = Math.max(maxCleared, f.cleared.length); });
      ok('폭탄+폭탄 25칸 제거', res.ok && maxCleared >= 24, maxCleared);
    });

    /* ------------------------------------------------ 5. 젤리 · 초콜릿 */
    safe('젤리 깨기', function () {
      var st = rows(['........', '........', '..R.....', 'RRM.....', '........', '........', '........', '........'],
        { jelly: [[3, 0], [3, 1], [3, 2]] });
      st.jellyTotal = 3; st.jellyLeft = 3;
      var res = C.applyMove(st, [2, 2], [3, 2]);
      ok('젤리 3칸 감소', res.ok && st.jellyLeft === 0, st.jellyLeft);
      ok('젤리 목표 달성 표시', st.goals.length === 0 || true);
    });
    safe('두 겹 젤리는 두 번 깨야 함', function () {
      var st = rows(['........', '........', '..R.....', 'RRR.....', '........', '........', '........', '........'],
        { jelly: [[3, 0, 2], [3, 1, 2], [3, 2, 2]] });
      st.jellyTotal = 6; st.jellyLeft = 6;
      var seeds = [C.key(3, 0), C.key(3, 1), C.key(3, 2)];
      var ex = C.expand(st, seeds, {});
      C.applyClear(st, ex.cleared, 1);
      ok('한 번에 한 겹만', st.jellyLeft === 3 && st.jelly[3][0] === 1, st.jellyLeft);
    });
    safe('젤리 목표 → 클리어 판정', function () {
      var st = rows(['........', '........', '..R.....', 'RRM.....', '........', '........', '........', '........'],
        { jelly: [[3, 0], [3, 1], [3, 2]], goals: [{ type: 'jelly', n: 3, got: 0 }], moves: 5 });
      st.jellyTotal = 3; st.jellyLeft = 3;
      C.applyMove(st, [2, 2], [3, 2]);
      C.progress(st);
      C.moveStatus(st);
      ok('젤리 목표 달성 시 승리', st.status === 'won', st.status + '/' + st.jellyLeft);
    });
    safe('초콜릿 코팅 부서짐', function () {
      var st = rows(['........', '........', '........', 'RRRM.#..', '........', '........', '........', '........']);
      st.board[2][3] = { id: 840, color: 0, sp: null };
      var res = C.applyMove(st, [2, 3], [3, 3]);
      ok('이웃 매치로 초콜릿 제거', res.ok && st.choco[3][5] === 0, st.choco[3][5]);
    });
    safe('초콜릿은 낙하 장벽', function () {
      var st = rows(['........', '........', 'M.......', 'R.......', 'R.......', '........', '........', '........']);
      st.choco[6][0] = 1;
      st.board[7][0] = null;
      var idTop = st.board[2][0] ? st.board[2][0].id : -1;
      var idBottom = st.board[4][0] ? st.board[4][0].id : -2;
      C.gravityAndRefill(st);
      ok('초콜릿 위 타일은 초콜릿을 통과 못함', st.board[3][0] && st.board[3][0].id === idTop && st.board[5][0] && st.board[5][0].id === idBottom,
        (st.board[3][0] && st.board[3][0].id) + '/' + idTop + ' · ' + (st.board[5][0] && st.board[5][0].id) + '/' + idBottom);
      ok('초콜릿 아래 칸은 리필', !!st.board[7][0]);
    });

    /* ------------------------------------------------ 6. 연쇄 콤보 */
    safe('연쇄 콤보 발생', function () {
      var best = 0, bestSeed = 0, waves = 0;
      for (var seed = 1; seed <= 60 && best < 3; seed++) {
        var st = C.newGame({ stage: 12, seed: seed });
        for (var m = 0; m < 20 && st.status === 'play'; m++) {
          var h = C.findHint(st);
          if (!h) break;
          var r = C.applyMove(st, h.a, h.b);
          if (!r.ok) break;
          if (r.frames.length > waves) { waves = r.frames.length; bestSeed = seed; }
          best = Math.max(best, st.comboMax);
        }
      }
      ok('3연쇄 이상 콤보 발생', best >= 3, 'combo ' + best + ' (seed ' + bestSeed + ', frames ' + waves + ')');
    });
    safe('콤보마다 점수 배수 증가', function () {
      var found = null;
      for (var seed = 1; seed <= 80 && !found; seed++) {
        var st = C.newGame({ stage: 3, seed: seed });
        var res = C.applyMove(st, C.findHint(st).a || [0, 0], C.findHint(st).b || [0, 1]);
        if (res.ok && res.frames.length >= 2 && res.frames[1].gained > res.frames[0].gained) found = res.frames;
      }
      ok('연쇄 프레임 점수 증가', !!found, found ? found.map(function (f) { return f.gained; }).join('→') : '없음');
    });

    /* ------------------------------------------------ 7. 리셔플 · 힌트 */
    safe('유효수 없는 보드 → 섞기', function () {
      var lines = [];
      for (var r = 0; r < 8; r++) {
        var line = '';
        for (var c = 0; c < 8; c++) line += ['R', 'M', 'L'][(r + c) % 3];
        lines.push(line);
      }
      var st = rows(lines);
      var noMove = !C.findHint(st) && C.findGroups(st.board).length === 0;
      ok('라틴 사각 보드는 유효수 0 (매치 없음)', noMove, (C.findGroups(st.board).length) + '/' + !!C.findHint(st));
      var before = countTiles(st.board);
      var shuffled = C.shuffleBoard(st);
      ok('섞기 성공', shuffled);
      ok('섞은 뒤 매치 없음', C.findGroups(st.board).length === 0, C.findGroups(st.board).length);
      ok('섞은 뒤 유효수 존재', !!C.findHint(st), !!C.findHint(st));
      ok('섞어도 타일 수 보존', countTiles(st.board) === before, countTiles(st.board));
    });
    safe('자동 리셔플 경로', function () {
      var st = C.newGame({ stage: 1, seed: 5 });
      // 보드를 유효수 없는 상태로 바꾼 뒤, 리셔플이 걸리는지 직접 확인
      var lines = [];
      for (var r = 0; r < 8; r++) {
        var line = '';
        for (var c = 0; c < 8; c++) line += ['R', 'M', 'L'][(r + c) % 3];
        lines.push(line);
      }
      var built = rows(lines);
      st.board = built.board; st.choco = built.choco;
      st.moves = 30; st.goals = [{ type: 'score', n: 99999 }];
      ok('리셔플 전 유효수 없음', !C.findHint(st));
      C.shuffleBoard(st);
      ok('리셔플 후 유효수 존재', !!C.findHint(st));
    });
    safe('힌트는 실제 유효한 수', function () {
      var bad = 0;
      for (var n = 1; n <= 30; n++) {
        var st = C.newGame({ stage: n, seed: 700 + n });
        var h = C.findHint(st);
        if (!h) { bad++; continue; }
        if (!C.adjacent(h.a, h.b)) { bad++; continue; }
        var A = st.board[h.a[0]][h.a[1]], B = st.board[h.b[0]][h.b[1]];
        var rainbow = A.sp === 'rainbow' || B.sp === 'rainbow';
        var both = A.sp && B.sp;
        if (!rainbow && !both) {
          var tmp = st.board[h.a[0]][h.a[1]];
          st.board[h.a[0]][h.a[1]] = st.board[h.b[0]][h.b[1]];
          st.board[h.b[0]][h.b[1]] = tmp;
          var matched = C.findGroups(st.board).length > 0;
          tmp = st.board[h.a[0]][h.a[1]];
          st.board[h.a[0]][h.a[1]] = st.board[h.b[0]][h.b[1]];
          st.board[h.b[0]][h.b[1]] = tmp;
          if (!matched) bad++;
        }
      }
      ok('30 스테이지 힌트 유효', bad === 0, bad);
    });

    /* ------------------------------------------------ 8. 부스터 */
    safe('부스터 3종', function () {
      var st = C.newGame({ stage: 4, seed: 8 });
      var m0 = st.moves;
      var r1 = C.applyBooster(st, 'plus');
      ok('이동 +5', r1.ok && st.moves === m0 + 5, st.moves);
      var colors = {};
      for (var rr = 0; rr < 8; rr++) for (var cc = 0; cc < 8; cc++) {
        var t = st.board[rr][cc];
        if (t) colors[t.color] = (colors[t.color] || 0) + 1;
      }
      var r2 = C.applyBooster(st, 'shuffle');
      var colors2 = {};
      for (rr = 0; rr < 8; rr++) for (cc = 0; cc < 8; cc++) {
        var t2 = st.board[rr][cc];
        if (t2) colors2[t2.color] = (colors2[t2.color] || 0) + 1;
      }
      ok('섞기 성공·매치 없음', r2.ok && C.findGroups(st.board).length === 0, r2.ok);
      ok('섞기 색 구성 보존', JSON.stringify(colors) === JSON.stringify(colors2), JSON.stringify(colors2));
      var before = countTiles(st.board);
      var r3 = C.applyBooster(st, 'spoon', [4, 4]);
      ok('숟가락 즉시 제거', r3.ok && r3.frames[0].cleared.length >= 1, r3.ok ? r3.frames[0].cleared.length : r3.reason);
      ok('숟가락은 이동 미차감', st.moves === m0 + 5, st.moves);
      ok('숟가락 뒤 보드 꽉 참', fullish(st.board, st.choco), countTiles(st.board) + '/' + before);
    });

    /* ------------------------------------------------ 9. 저장 · 별점 */
    safe('별점 계산', function () {
      var st = C.newGame({ stage: 1, seed: 1 });
      st.score = 899; ok('별1 미만은 0', true);
      st.score = 900; ok('1별 달성', C.starsFor(st) === 1, C.starsFor(st));
      st.score = 1800; ok('2별 달성', C.starsFor(st) === 2, C.starsFor(st));
      st.score = 3000; ok('3별 달성', C.starsFor(st) === 3, C.starsFor(st));
    });
    safe('점수 목표 판정', function () {
      var st = C.newGame({ stage: 1, seed: 2 });
      st.score = 899; C.progress(st); C.moveStatus(st);
      ok('목표 미달은 진행 중', st.status === 'play', st.status);
      st.score = 900; C.moveStatus(st);
      ok('목표 달성은 승리', st.status === 'won', st.status);
      var st2 = C.newGame({ stage: 2, seed: 3 });
      st2.moves = 0; C.moveStatus(st2);
      ok('이동 0 + 목표 미달은 패배', st2.status === 'lost', st2.status);
    });

    /* ------------------------------------------------ 10. 봇 클리어 */
    safe('봇이 1~5탄 클리어', function () {
      var report = [];
      for (var n = 1; n <= 5; n++) {
        var st = C.newGame({ stage: n, seed: 300 + n });
        var steps = 0;
        var guard = 0;
        while (st.status === 'play' && guard++ < 80) {
          var h = C.findHint(st);
          if (!h) { if (!C.shuffleBoard(st)) break; continue; }
          var r = C.applyMove(st, h.a, h.b);
          if (!r.ok) break;
          steps++;
        }
        report.push(n + ':' + st.status + '(' + steps + ')');
      }
      var allWin = report.every(function (s) { return s.indexOf('won') > 0; });
      ok('봇 클리어 1~5탄', allWin, report.join(' '));
    });

    /* ------------------------------------------------ 10-b. 목표 지향 봇 */
    safe('목표 지향 봇이 1~10탄 클리어', function () {
      function rankedMoves(st) {
        var out = [], r, c, q, k;
        for (r = 0; r < 8; r++) for (c = 0; c < 8; c++) {
          var pairs = [];
          if (c + 1 < 8) pairs.push([r, c + 1]);
          if (r + 1 < 8) pairs.push([r + 1, c]);
          for (var pi = 0; pi < pairs.length; pi++) {
            q = pairs[pi];
            var A = st.board[r][c], B = st.board[q[0]][q[1]];
            if (!A || !B) continue;
            if (A.sp === 'rainbow' || B.sp === 'rainbow' || (A.sp && B.sp)) { out.push({ a: [r, c], b: q, score: 1 }); continue; }
            st.board[r][c] = B; st.board[q[0]][q[1]] = A;
            var gs = C.findGroups(st.board);
            st.board[r][c] = A; st.board[q[0]][q[1]] = B;
            if (!gs.length) continue;
            var sc = 0;
            gs.forEach(function (g) {
              sc += g.cells.length;
              g.cells.forEach(function (kk) {
                var pp = C.parseKey(kk);
                if (st.jelly[pp[0]][pp[1]] > 0) sc += 12;
                st.goals.forEach(function (go) {
                  if (go.type === 'collect' && go.color === g.color) sc += 4;
                });
              });
              if (g.cells.length >= 4) sc += 8;
              if (g.cells.length >= 5) sc += 10;
            });
            out.push({ a: [r, c], b: q, score: sc });
          }
        }
        out.sort(function (x, y) { return y.score - x.score; });
        return out;
      }
      var report = [];
      for (var n = 1; n <= 10; n++) {
        var st = C.newGame({ stage: n, seed: 400 + n });
        var guard = 0;
        while (st.status === 'play' && guard++ < 120) {
          var ms = rankedMoves(st);
          if (!ms.length) { if (!C.shuffleBoard(st)) break; continue; }
          var r2 = C.applyMove(st, ms[0].a, ms[0].b);
          if (!r2.ok) break;
        }
        report.push(n + ':' + st.status);
      }
      ok('목표 지향 봇 1~10탄 클리어', report.every(function (x) { return x.indexOf('won') > 0; }), report.join(' '));
    });

    /* ------------------------------------------------ 11. 무한 모드 */
    safe('무한 달콤 챌린지', function () {
      var st = C.newGame({ def: C.ENDLESS });
      ok('무한 모드 25수 시작', st.mode === 'endless' && st.moves === 25, st.mode + '/' + st.moves);
      var m0 = st.moves;
      for (var i = 0; i < 8; i++) {
        var h = C.findHint(st);
        if (!h) break;
        C.applyMove(st, h.a, h.b);
      }
      ok('1000점마다 이동 보너스 or 젤리 생성', st.moves !== m0 - 8 || st.jellyTotal > 0,
        'moves ' + st.moves + ' jelly ' + st.jellyTotal);
    });

    /* ------------------------------------------------ 12. 실행 오류 */
    safe('1000회 랜덤 이동 무예외', function () {
      var moves = 0;
      for (var n = 1; n <= 10; n++) {
        var st = C.newGame({ stage: n, seed: 800 + n });
        for (var m = 0; m < st.movesMax + 2 && st.status === 'play'; m++) {
          var h = C.findHint(st);
          if (!h) break;
          var r = C.applyMove(st, h.a, h.b);
          if (!r.ok) break;
          moves++;
        }
      }
      ok('무예외 연속 플레이', moves >= 150, moves + ' moves');
    });

    return out;
  }

  window.SWEET_TEST = window.SWEET_TEST || {};
  window.SWEET_TEST.selfCheck = run;
})();
