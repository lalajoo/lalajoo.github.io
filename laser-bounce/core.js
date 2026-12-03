/* =====================================================================
   LASER BOUNCE · 레이저 바운스 — core.js
   광선 추적 엔진 · 40 스테이지 · 무한 퍼즐 역생성기.
   DOM 을 쓰지 않는다. game.js 가 화면을 그리고, verify_game.py 가 규칙을 검증한다.
   파이썬 재현(tools/engine.py)과 반드시 같은 순서로 계산한다.
   ===================================================================== */
(function (root) {
  'use strict';

  var TUNING = {
    "MAX_STEPS": 4000,
    "STAR2_EXTRA": 2,
    "ENDLESS_MAX_PAR": 5,
    "ENDLESS_MIN_CELLS": 9
  };

  /* 방향 0=E 1=SE 2=S 3=SW 4=W 5=NW 6=N 7=NE — 화면 좌표(아래가 +r) */
  var DIRS = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];

  /* 거울 반사표: REFLECT[orientation][direction] -> direction
     orientation 0=0°(가로 —) 1=45°(＼) 2=90°(세로 |) 3=135°(／) · 탭마다 45° 회전
     v' = 2(v·u)u − v 를 45° 격자에서 계산한 결과 (verify_game.py 가 공식으로 재계산해 대조) */
  var REFLECT = [
    [0, 7, 6, 5, 4, 3, 2, 1],
    [2, 1, 0, 7, 6, 5, 4, 3],
    [4, 3, 2, 1, 0, 7, 6, 5],
    [6, 5, 4, 3, 2, 1, 0, 7]
  ];

  /* 스테이지: {no,name,cols,rows,emit:[r,c,d],mirrors:[[r,c,o]],gems:[[r,c]],
                walls:[[r,c]],prisms:[[r,c]],portals:[[r1,c1,r2,c2]],par,sol:[o...],tip}
     mirrors 의 세 번째 값이 처음(섞인) 방향, sol 이 정답 방향. */
  var STAGES = [
  {"no":1,"name":"첫 빛","cols":6,"rows":8,"emit":[7,4,6],"mirrors":[[3,4,0]],"gems":[[3,2]],"walls":[],"prisms":[],"portals":[],"par":1,"sol":[1],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":2,"name":"한 번 꺾기","cols":6,"rows":8,"emit":[6,0,0],"mirrors":[[6,3,2]],"gems":[[3,3]],"walls":[],"prisms":[],"portals":[],"par":1,"sol":[3],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":3,"name":"반사 연습","cols":6,"rows":8,"emit":[0,4,2],"mirrors":[[4,4,2]],"gems":[[4,2]],"walls":[],"prisms":[],"portals":[],"par":1,"sol":[3],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":4,"name":"두 거울","cols":6,"rows":8,"emit":[7,1,6],"mirrors":[[3,1,2],[3,4,0]],"gems":[[4,4]],"walls":[],"prisms":[],"portals":[],"par":2,"sol":[3,1],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":5,"name":"오른쪽으로","cols":6,"rows":8,"emit":[0,4,2],"mirrors":[[4,4,0],[4,1,1]],"gems":[[4,2]],"walls":[],"prisms":[],"portals":[],"par":3,"sol":[3,3],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":6,"name":"왼쪽으로","cols":6,"rows":8,"emit":[6,0,0],"mirrors":[[6,2,2],[2,2,1]],"gems":[[2,3]],"walls":[],"prisms":[],"portals":[],"par":3,"sol":[3,3],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":7,"name":"쌍둥이 결정","cols":6,"rows":8,"emit":[6,0,0],"mirrors":[[6,3,1],[0,3,0]],"gems":[[4,3],[1,3]],"walls":[],"prisms":[],"portals":[],"par":2,"sol":[3,3],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":8,"name":"지그재그","cols":6,"rows":8,"emit":[7,1,6],"mirrors":[[4,1,2],[4,4,2]],"gems":[[4,3],[2,4]],"walls":[],"prisms":[],"portals":[],"par":2,"sol":[3,3],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":9,"name":"세 번의 반사","cols":6,"rows":8,"emit":[5,0,0],"mirrors":[[5,4,2],[1,4,3]],"gems":[[3,4],[1,2]],"walls":[],"prisms":[],"portals":[],"par":3,"sol":[3,1],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":10,"name":"빛의 계단","cols":6,"rows":8,"emit":[7,4,6],"mirrors":[[3,4,3],[3,0,0]],"gems":[[3,3],[2,0]],"walls":[],"prisms":[],"portals":[],"par":3,"sol":[1,1],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":11,"name":"프리즘의 시작","cols":6,"rows":8,"emit":[0,1,2],"mirrors":[[4,1,3],[4,5,2],[0,5,0]],"gems":[[4,4],[0,4]],"walls":[],"prisms":[],"portals":[],"par":4,"sol":[1,3,1],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":12,"name":"갈라진 길","cols":6,"rows":8,"emit":[4,0,0],"mirrors":[[4,5,0],[6,5,1],[6,2,0]],"gems":[[6,4],[3,2]],"walls":[],"prisms":[],"portals":[],"par":4,"sol":[1,3,1],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":13,"name":"두 갈래 빛","cols":6,"rows":8,"emit":[5,0,0],"mirrors":[[5,2,2],[2,2,1],[2,4,0]],"gems":[[2,3],[5,4]],"walls":[],"prisms":[],"portals":[],"par":4,"sol":[3,3,1],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":14,"name":"무지개 조각","cols":6,"rows":8,"emit":[0,4,2],"mirrors":[[4,4,2],[4,0,2],[6,0,0]],"gems":[[4,1],[6,2]],"walls":[],"prisms":[],"portals":[],"par":3,"sol":[3,3,1],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":15,"name":"벽을 피해","cols":6,"rows":8,"emit":[2,0,0],"mirrors":[[2,3,3],[6,3,2],[6,1,0]],"gems":[[5,0],[4,1]],"walls":[],"prisms":[[5,3]],"portals":[],"par":4,"sol":[1,3,1],"tip":"프리즘을 지나면 빛이 둘로 갈라져요 (직진 + 오른쪽)."},
  {"no":16,"name":"좁은 틈","cols":6,"rows":8,"emit":[7,4,6],"mirrors":[[4,4,0],[4,2,0],[1,2,1]],"gems":[[2,5],[1,3]],"walls":[],"prisms":[[2,2]],"portals":[],"par":4,"sol":[1,1,3],"tip":"프리즘을 지나면 빛이 둘로 갈라져요 (직진 + 오른쪽)."},
  {"no":17,"name":"우회로","cols":6,"rows":8,"emit":[2,5,4],"mirrors":[[2,2,0],[6,2,3],[6,5,1]],"gems":[[5,0],[5,5]],"walls":[],"prisms":[[5,2]],"portals":[],"par":4,"sol":[3,1,3],"tip":"프리즘을 지나면 빛이 둘로 갈라져요 (직진 + 오른쪽)."},
  {"no":18,"name":"벽 너머","cols":6,"rows":8,"emit":[7,4,6],"mirrors":[[3,4,0],[3,2,2],[0,2,2]],"gems":[[2,5],[1,2]],"walls":[],"prisms":[[2,2]],"portals":[],"par":4,"sol":[1,1,3],"tip":"프리즘을 지나면 빛이 둘로 갈라져요 (직진 + 오른쪽)."},
  {"no":19,"name":"등대","cols":6,"rows":8,"emit":[2,5,4],"mirrors":[[2,2,2],[5,2,2],[5,5,3]],"gems":[[4,2],[5,4]],"walls":[[0,4],[7,3]],"prisms":[],"portals":[],"par":4,"sol":[3,1,1],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":20,"name":"물결","cols":6,"rows":8,"emit":[6,0,0],"mirrors":[[6,4,2],[3,4,3],[3,2,2]],"gems":[[5,4],[4,2]],"walls":[[7,5],[2,3]],"prisms":[],"portals":[],"par":4,"sol":[3,1,3],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":21,"name":"회전문","cols":6,"rows":8,"emit":[6,5,4],"mirrors":[[6,2,0],[2,2,1],[2,5,2]],"gems":[[4,2],[2,4]],"walls":[[4,5],[0,2]],"prisms":[],"portals":[],"par":3,"sol":[1,3,3],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":22,"name":"네 번의 반사","cols":6,"rows":8,"emit":[7,1,6],"mirrors":[[3,1,2],[3,3,3],[7,3,2]],"gems":[[3,2],[6,3]],"walls":[[0,2],[1,4]],"prisms":[],"portals":[],"par":3,"sol":[3,1,3],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":23,"name":"미로의 입구","cols":7,"rows":9,"emit":[6,0,0],"mirrors":[[6,2,2],[4,2,2],[4,4,2],[0,4,0]],"gems":[[2,4],[0,2]],"walls":[],"prisms":[],"portals":[],"par":4,"sol":[3,3,3,1],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":24,"name":"유리 정원","cols":7,"rows":9,"emit":[0,4,2],"mirrors":[[4,4,0],[4,6,0],[6,6,2],[6,2,0]],"gems":[[6,5],[3,2]],"walls":[],"prisms":[],"portals":[],"par":4,"sol":[1,1,3,1],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":25,"name":"빛의 회랑","cols":7,"rows":9,"emit":[8,5,6],"mirrors":[[4,5,0],[4,1,2],[8,1,0],[8,3,2]],"gems":[[6,1],[5,3]],"walls":[],"prisms":[],"portals":[],"par":4,"sol":[1,3,1,3],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":26,"name":"건너편","cols":7,"rows":9,"emit":[7,0,0],"mirrors":[[7,3,2],[5,3,0],[5,0,0],[1,0,2]],"gems":[[4,0],[1,3]],"walls":[],"prisms":[],"portals":[],"par":4,"sol":[3,1,1,3],"tip":"거울을 탭하면 45°씩 돌아가요. 빛줄기를 따라가며 맞춰 보세요."},
  {"no":27,"name":"순간이동","cols":7,"rows":9,"emit":[8,5,6],"mirrors":[[5,5,0],[5,2,0],[3,2,0],[3,5,3]],"gems":[[4,6],[5,3],[3,4]],"walls":[],"prisms":[[4,2]],"portals":[],"par":5,"sol":[1,1,3,1],"tip":"프리즘을 지나면 빛이 둘로 갈라져요 (직진 + 오른쪽)."},
  {"no":28,"name":"빛의 다리","cols":7,"rows":9,"emit":[8,4,6],"mirrors":[[6,4,2],[6,6,1],[3,6,0],[3,2,0]],"gems":[[0,5],[4,6],[2,2]],"walls":[],"prisms":[[3,5]],"portals":[],"par":5,"sol":[3,3,1,1],"tip":"프리즘을 지나면 빛이 둘로 갈라져요 (직진 + 오른쪽)."},
  {"no":29,"name":"세 개의 보석","cols":7,"rows":9,"emit":[5,6,4],"mirrors":[[5,4,3],[3,4,0],[3,1,0],[0,1,2]],"gems":[[6,2],[2,1],[0,4]],"walls":[],"prisms":[[0,2]],"portals":[],"par":5,"sol":[1,1,1,3],"tip":"프리즘을 지나면 빛이 둘로 갈라져요 (직진 + 오른쪽)."},
  {"no":30,"name":"수정 동굴","cols":7,"rows":9,"emit":[8,2,6],"mirrors":[[5,2,2],[5,5,0],[8,5,2],[8,1,3]],"gems":[[7,6],[8,4],[4,1]],"walls":[],"prisms":[[7,1]],"portals":[],"par":5,"sol":[3,1,3,1],"tip":"프리즘을 지나면 빛이 둘로 갈라져요 (직진 + 오른쪽)."},
  {"no":31,"name":"포털 미로","cols":7,"rows":9,"emit":[7,6,4],"mirrors":[[7,3,0],[2,4,3],[2,2,2],[4,2,2]],"gems":[[5,3],[3,2],[4,0]],"walls":[],"prisms":[],"portals":[[4,3,3,4]],"par":5,"sol":[1,1,3,3],"tip":"같은 색 포털로 들어가면 반대편에서 같은 방향으로 나와요."},
  {"no":32,"name":"반짝이는 방","cols":7,"rows":9,"emit":[8,4,6],"mirrors":[[4,4,0],[4,2,3],[1,5,0],[1,1,2]],"gems":[[2,5],[4,1],[8,1]],"walls":[],"prisms":[],"portals":[[0,2,3,5]],"par":5,"sol":[1,1,1,3],"tip":"같은 색 포털로 들어가면 반대편에서 같은 방향으로 나와요."},
  {"no":33,"name":"오로라","cols":7,"rows":9,"emit":[0,1,2],"mirrors":[[3,1,0],[3,3,1],[0,3,0],[0,0,2]],"gems":[[2,0],[4,4],[8,4]],"walls":[],"prisms":[],"portals":[[7,0,3,4]],"par":5,"sol":[1,3,1,3],"tip":"같은 색 포털로 들어가면 반대편에서 같은 방향으로 나와요."},
  {"no":34,"name":"별의 지도","cols":7,"rows":9,"emit":[0,4,2],"mirrors":[[2,4,2],[2,1,2],[5,1,3],[6,6,2]],"gems":[[5,2],[3,6],[0,6]],"walls":[],"prisms":[],"portals":[[5,3,6,5]],"par":5,"sol":[3,3,1,3],"tip":"같은 색 포털로 들어가면 반대편에서 같은 방향으로 나와요."},
  {"no":35,"name":"마지막 반사","cols":7,"rows":9,"emit":[1,6,4],"mirrors":[[1,3,0],[5,3,1],[5,6,1],[0,6,0],[0,2,1]],"gems":[[1,0],[3,6],[3,2]],"walls":[[2,4],[2,1]],"prisms":[[1,2]],"portals":[],"par":5,"sol":[3,1,3,1,3],"tip":"프리즘을 지나면 빛이 둘로 갈라져요 (직진 + 오른쪽)."},
  {"no":36,"name":"빛의 심장","cols":7,"rows":9,"emit":[1,0,0],"mirrors":[[1,2,0],[4,2,2],[4,6,0],[6,6,2],[6,2,3]],"gems":[[5,1],[4,4],[6,4]],"walls":[[8,6],[2,6]],"prisms":[[5,6]],"portals":[],"par":5,"sol":[1,1,1,3,3],"tip":"프리즘을 지나면 빛이 둘로 갈라져요 (직진 + 오른쪽)."},
  {"no":37,"name":"프리즘 성","cols":7,"rows":9,"emit":[8,1,6],"mirrors":[[4,1,1],[4,4,1],[2,4,2],[2,6,3],[0,6,0]],"gems":[[8,3],[2,5],[0,3]],"walls":[[6,0],[3,2]],"prisms":[[4,3]],"portals":[],"par":5,"sol":[3,3,3,3,1],"tip":"프리즘을 지나면 빛이 둘로 갈라져요 (직진 + 오른쪽)."},
  {"no":38,"name":"포털 정원","cols":7,"rows":9,"emit":[0,1,2],"mirrors":[[3,1,0],[3,5,1],[1,5,0],[1,3,2],[4,3,3]],"gems":[[7,4],[2,5],[4,2]],"walls":[[2,4],[6,0]],"prisms":[[3,4]],"portals":[[4,0,7,1]],"par":5,"sol":[1,3,1,3,3],"tip":"프리즘을 지나면 빛이 둘로 갈라져요 (직진 + 오른쪽)."},
  {"no":39,"name":"유리 우주","cols":7,"rows":9,"emit":[5,0,0],"mirrors":[[5,3,2],[4,3,0],[4,1,0],[0,1,3],[0,5,0]],"gems":[[2,6],[0,2],[3,5]],"walls":[[7,1],[7,0]],"prisms":[[2,1]],"portals":[[8,3,3,3]],"par":4,"sol":[1,3,1,3,1],"tip":"프리즘을 지나면 빛이 둘로 갈라져요 (직진 + 오른쪽)."},
  {"no":40,"name":"레이저 마스터","cols":7,"rows":9,"emit":[0,5,2],"mirrors":[[2,5,0],[2,2,0],[7,2,1],[7,5,2],[4,5,0]],"gems":[[5,0],[6,2],[6,5]],"walls":[[8,0],[0,1]],"prisms":[[5,2]],"portals":[[4,3,1,1]],"par":5,"sol":[3,3,1,3,1],"tip":"프리즘을 지나면 빛이 둘로 갈라져요 (직진 + 오른쪽)."}
];

  function key(r, c) { return r * 1000 + c; }

  function orientOf(st) {
    var out = [];
    for (var i = 0; i < st.mirrors.length; i++) out.push(st.mirrors[i][2] | 0);
    return out;
  }

  function index(st) {
    if (st._ix) return st._ix;
    var ix = { mirrors: {}, walls: {}, prisms: {}, portals: {}, gems: {} };
    var i;
    for (i = 0; i < st.mirrors.length; i++) ix.mirrors[key(st.mirrors[i][0], st.mirrors[i][1])] = i;
    var walls = st.walls || [];
    for (i = 0; i < walls.length; i++) ix.walls[key(walls[i][0], walls[i][1])] = 1;
    var prisms = st.prisms || [];
    for (i = 0; i < prisms.length; i++) ix.prisms[key(prisms[i][0], prisms[i][1])] = 1;
    var portals = st.portals || [];
    for (i = 0; i < portals.length; i++) {
      ix.portals[key(portals[i][0], portals[i][1])] = i;
      ix.portals[key(portals[i][2], portals[i][3])] = i;
    }
    for (i = 0; i < st.gems.length; i++) ix.gems[key(st.gems[i][0], st.gems[i][1])] = i;
    st._ix = ix;
    return ix;
  }

  /* ------------------------------------------------------------------
     광선 추적 — 돌려준다: { rays:[{pts:[[r,c]...],end}], lit:[bool], loop, steps }
     end: out | wall | loop | portal(exit=[r,c])
     ------------------------------------------------------------------ */
  function trace(st, ori) {
    var ix = index(st), R = st.rows, C = st.cols;
    if (!ori) ori = orientOf(st);
    var lit = [];
    for (var g = 0; g < st.gems.length; g++) lit.push(false);
    var rays = [], steps = 0, loop = false;
    var queue = [[st.emit[0], st.emit[1], st.emit[2], 1]];
    var head = 0;
    while (head < queue.length) {
      var cur = queue[head++];
      var r = cur[0], c = cur[1], d = cur[2], skip = cur[3];
      var pts = [[r, c]];
      var seen = {};
      while (true) {
        steps++;
        if (steps > TUNING.MAX_STEPS) { loop = true; rays.push({ pts: pts, end: 'loop' }); break; }
        var k3 = r + ',' + c + ',' + d;
        if (seen[k3]) { loop = true; rays.push({ pts: pts, end: 'loop' }); break; }
        seen[k3] = 1;
        var cell = key(r, c), stop = false;
        if (!skip) {
          if (ix.mirrors[cell] !== undefined) {
            d = REFLECT[ori[ix.mirrors[cell]]][d];
          } else if (ix.walls[cell]) {
            rays.push({ pts: pts, end: 'wall' });
            stop = true;
          } else if (ix.prisms[cell]) {
            /* 프리즘: 직진 + 오른쪽(시계) 90° 두 갈래 */
            queue.push([r, c, (d + 2) % 8, 1]);
          } else if (ix.portals[cell] !== undefined) {
            var pr = st.portals[ix.portals[cell]];
            var ex = (key(pr[0], pr[1]) === cell) ? [pr[2], pr[3]] : [pr[0], pr[1]];
            rays.push({ pts: pts, end: 'portal', exit: ex });
            queue.push([ex[0], ex[1], d, 1]);
            stop = true;
          }
        }
        skip = 0;
        if (stop) break;
        if (ix.gems[cell] !== undefined) lit[ix.gems[cell]] = true;
        var nr = r + DIRS[d][0], nc = c + DIRS[d][1];
        if (nr < 0 || nr >= R || nc < 0 || nc >= C) { rays.push({ pts: pts, end: 'out' }); break; }
        r = nr; c = nc; pts.push([r, c]);
      }
    }
    return { rays: rays, lit: lit, loop: loop, steps: steps };
  }

  function isWin(st, ori) {
    if (!st.gems.length) return false;
    var res = trace(st, ori);
    for (var i = 0; i < res.lit.length; i++) if (!res.lit[i]) return false;
    return true;
  }

  function litCount(st, ori) {
    var res = trace(st, ori), n = 0;
    for (var i = 0; i < res.lit.length; i++) if (res.lit[i]) n++;
    return n;
  }

  /* 최소 탭 수 (BFS, 한 번에 거울 하나를 45° 한 칸) */
  function minTaps(st, start) {
    var K = st.mirrors.length;
    var s0 = (start || orientOf(st)).join('');
    if (isWin(st, start || orientOf(st))) return 0;
    var seen = {}, frontier = [s0];
    seen[s0] = 1;
    var depth = 0, cap = Math.max(12, K * 4 + 6);
    while (frontier.length && depth < cap) {
      depth++;
      var next = [];
      for (var f = 0; f < frontier.length; f++) {
        var cur = frontier[f];
        for (var i = 0; i < K; i++) {
          var nd = (parseInt(cur.charAt(i), 10) + 1) % 4;
          var ns = cur.substring(0, i) + nd + cur.substring(i + 1);
          if (seen[ns]) continue;
          seen[ns] = 1;
          var arr = [];
          for (var j = 0; j < K; j++) arr.push(parseInt(ns.charAt(j), 10));
          if (isWin(st, arr)) return depth;
          next.push(ns);
        }
      }
      frontier = next;
    }
    return -1;
  }

  function stars(taps, par) {
    if (taps <= par) return 3;
    if (taps <= par + TUNING.STAR2_EXTRA) return 2;
    return 1;
  }

  /* ------------------------------------------------------------------
     무한 퍼즐 — 정답 배치에서 거꾸로 만들어 100% 풀 수 있음을 보장한다.
     ------------------------------------------------------------------ */
  function mulberry32(a) {
    return function () {
      a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function ri(rnd, n) { return Math.floor(rnd() * n); }

  function turnOri(d, nd) {
    for (var o = 0; o < 4; o++) if (REFLECT[o][d] === nd) return o;
    return -1;
  }

  function hasMirror(mirrors, r, c) {
    for (var i = 0; i < mirrors.length; i++) if (mirrors[i][0] === r && mirrors[i][1] === c) return true;
    return false;
  }

  function tryGen(level, rnd) {
    var cols = level >= 14 ? 7 : 6;
    var rows = level >= 14 ? 9 : 8;
    var K = level < 4 ? 2 : level < 10 ? 3 : level < 18 ? 4 : 5;
    var gemTarget = level < 6 ? 1 : level < 14 ? 2 : 3;
    var maxPar = level < 6 ? 3 : TUNING.ENDLESS_MAX_PAR;

    var side = ri(rnd, 4), r, c, d;
    if (side === 0) { r = 1 + ri(rnd, rows - 2); c = 0; d = 0; }
    else if (side === 1) { r = 0; c = 1 + ri(rnd, cols - 2); d = 2; }
    else if (side === 2) { r = 1 + ri(rnd, rows - 2); c = cols - 1; d = 4; }
    else { r = rows - 1; c = 1 + ri(rnd, cols - 2); d = 6; }
    var emit = [r, c, d];

    var mirrors = [], sol = [];
    var turns = 0, since = 0, guard = 0;
    while (guard++ < 240) {
      var nr = r + DIRS[d][0], nc = c + DIRS[d][1];
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) break;
      r = nr; c = nc; since++;
      var gap = turns ? 2 : 3;
      if (turns < K && since >= gap && !hasMirror(mirrors, r, c) && (since >= 5 || rnd() < 0.7)) {
        var opts = [(d + 2) % 8, (d + 6) % 8];
        var room = [];
        for (var oi = 0; oi < 2; oi++) {
          var acc = 0, rr = r, cc = c;
          while (true) {
            rr += DIRS[opts[oi]][0]; cc += DIRS[opts[oi]][1];
            if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) break;
            acc++;
          }
          room.push(acc);
        }
        var first = 0;
        if (room[1] >= 2 && (room[0] < 2 || (room[1] > room[0] && rnd() < 0.6) ||
            (room[1] === room[0] && rnd() < 0.5))) first = 1;
        for (var oj = 0; oj < 2; oj++) {
          var wi = oj === 0 ? first : 1 - first;
          if (room[wi] < 2) continue;
          var o = turnOri(d, opts[wi]);
          if (o < 0) continue;
          mirrors.push([r, c, o]);
          sol.push(o);
          d = opts[wi];
          turns++;
          since = 0;
          break;
        }
      }
    }
    if (turns < K) return null;

    var st = {
      no: level, name: '무한 ' + level, cols: cols, rows: rows,
      emit: emit, mirrors: mirrors, gems: [], walls: [], prisms: [], portals: [],
      par: 0, sol: sol.slice(), tip: ''
    };

    var res = trace(st, sol);
    if (res.loop) return null;
    var seenCell = {}, ordered = [], i;
    for (i = 0; i < res.rays.length; i++) {
      var pts = res.rays[i].pts;
      for (var j = 0; j < pts.length; j++) {
        var kk = pts[j][0] + ',' + pts[j][1];
        if (seenCell[kk]) continue;
        seenCell[kk] = 1;
        ordered.push([pts[j][0], pts[j][1]]);
      }
    }
    if (ordered.length < TUNING.ENDLESS_MIN_CELLS) return null;

    var free = [];
    for (i = 0; i < ordered.length; i++) {
      var cell = ordered[i];
      if (cell[0] === st.emit[0] && cell[1] === st.emit[1]) continue;
      if (ixHas(st, 'mirrors', cell[0], cell[1])) continue;
      free.push(cell);
    }
    if (free.length < gemTarget + 2) return null;

    var picks = [];
    for (i = 0; i < gemTarget; i++) {
      var frac = 0.34 + 0.30 * i + (gemTarget === 1 ? 0.12 : 0);
      var idx = Math.min(free.length - 1, Math.floor(free.length * frac));
      var cand = free[idx];
      var dup = false;
      for (var q = 0; q < picks.length; q++) if (picks[q][0] === cand[0] && picks[q][1] === cand[1]) dup = true;
      if (dup) {
        for (var s = free.length - 1; s >= 0; s--) {
          var ok = true;
          for (var q2 = 0; q2 < picks.length; q2++) if (picks[q2][0] === free[s][0] && picks[q2][1] === free[s][1]) ok = false;
          if (ok) { cand = free[s]; break; }
        }
      }
      picks.push([cand[0], cand[1]]);
    }
    st.gems = picks;
    st._ix = null;

    var init = sol.slice(), changed = 0;
    for (i = 0; i < K; i++) {
      if (i < init.length && rnd() < 0.85) {
        var k2 = 1 + ri(rnd, 3);
        init[i] = (sol[i] + k2) % 4;
        changed++;
      }
    }
    if (!changed) { init[ri(rnd, init.length)] = (sol[0] + 1) % 4; }
    for (i = 0; i < init.length; i++) st.mirrors[i][2] = init[i];
    st._ix = null;
    if (isWin(st, init)) return null;

    var par = minTaps(st, init);
    if (par < 1 || par > maxPar) return null;
    st.par = par;
    st.sol = sol.slice();
    return st;
  }

  function ixHas(st, name, r, c) {
    var arr = st[name] || [];
    for (var i = 0; i < arr.length; i++) if (arr[i][0] === r && arr[i][1] === c) return true;
    return false;
  }

  function genEndless(level, seed) {
    var rnd = mulberry32(((seed >>> 0) || 1));
    for (var att = 0; att < 120; att++) {
      var st = tryGen(level, rnd);
      if (st) return st;
    }
    return fallbackStage(level);
  }

  function fallbackStage(level) {
    return {
      no: level, name: '무한 ' + level, cols: 6, rows: 8,
      emit: [3, 0, 0], mirrors: [[3, 2, 0]], gems: [[5, 2]],
      walls: [], prisms: [], portals: [], par: 3, sol: [1], tip: ''
    };
  }

  var API = {
    TUNING: TUNING,
    DIRS: DIRS,
    REFLECT: REFLECT,
    STAGES: STAGES,
    orientOf: orientOf,
    index: index,
    trace: trace,
    isWin: isWin,
    litCount: litCount,
    minTaps: minTaps,
    stars: stars,
    genEndless: genEndless,
    mulberry32: mulberry32
  };

  root.LASER = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : this);
