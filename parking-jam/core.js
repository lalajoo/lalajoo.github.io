/* =====================================================================
   쓱쓱 주차장 탈출 · PARKING JAM — core.js
   6x6 주차장 규칙 엔진 · BFS 솔버 · 40 스테이지 · 무한 퍼즐 생성기.
   DOM 을 쓰지 않는다. game.js 가 화면을 그리고, verify_game.py 가 규칙을 검증한다.
   파이썬 재현(tools/engine.py)과 반드시 같은 순서로 계산한다.

   규칙
     · 6x6 격자. 차는 가로(h)/세로(v) 2칸 또는 3칸.
     · 차는 앞으로만 나아간다 — 가로차는 오른쪽, 세로차는 아래쪽.
     · 오른쪽·아래쪽 바깥이 도로(출구). 차선이 뚫려 있으면 한 번에 도로로 빠져나간다.
     · 기둥·콘은 못 움직이는 장애물.
     · 한 수(gesture) = 차 한 대를 앞으로 1칸 이상 밀거나, 도로로 빼는 것.
   ===================================================================== */
(function (root) {
  'use strict';

  var TUNING = {
    "N": 6,
    "MAX_STATES": 250000,
    "STAR2_EXTRA": 2,
    "JAM_STAR2_EXTRA": 3
  };

  var N = TUNING.N;
  var RED_ID = 0;
  var OUT = 36;

  /* cars[0] 이 내 차(빨간 오픈카) */
  var STAGES = [
  {"name":"첫 시동","tip":"내 차(빨간 오픈카)를 도로로 빼면 끝! 차를 손가락으로 앞으로 쓱 밀어 보세요.","cars":[{"dir":"v","len":2,"r":1,"c":1,"kind":"convertible","color":"red"},{"dir":"h","len":2,"r":4,"c":4,"kind":"taxi","color":"mint"}],"blocks":[],"no":1,"par":1,"parJam":2},
  {"name":"옆 차 살짝","tip":"가는 길을 막은 차를 먼저 밀어 두면 내 차가 지나갈 수 있어요.","cars":[{"dir":"h","len":2,"r":2,"c":0,"kind":"convertible","color":"red"},{"dir":"h","len":2,"r":2,"c":3,"kind":"taxi","color":"mint"}],"blocks":[],"no":2,"par":2,"parJam":2},
  {"name":"두 칸만","tip":"차는 앞으로만 밀려요. 옆으로는 절대 못 가요.","cars":[{"dir":"h","len":2,"r":1,"c":0,"kind":"convertible","color":"red"},{"dir":"v","len":2,"r":1,"c":2,"kind":"taxi","color":"mint"},{"dir":"h","len":3,"r":3,"c":2,"kind":"bus","color":"lemon"}],"blocks":[],"no":3,"par":3,"parJam":3},
  {"no":4,"name":"한 칸 비켜","tip":"막힌 차를 밀면 톡 튕겨 돌아와요. 갈 수 있는 데까지만 밀려요.","cars":[{"dir":"v","len":2,"r":1,"c":3,"kind":"convertible","color":"red"},{"dir":"h","len":3,"r":5,"c":1,"kind":"bus","color":"mint"},{"dir":"v","len":3,"r":3,"c":5,"kind":"truck","color":"lemon"}],"blocks":[],"par":3,"parJam":3},
  {"no":5,"name":"좁은 골목","tip":"가로차는 오른쪽 도로, 세로차는 아래쪽 도로로 나가요. 도로 화살표를 보세요.","cars":[{"dir":"v","len":2,"r":0,"c":3,"kind":"convertible","color":"red"},{"dir":"h","len":3,"r":5,"c":1,"kind":"truck","color":"mint"},{"dir":"v","len":3,"r":3,"c":4,"kind":"truck","color":"lemon"}],"blocks":[],"par":3,"parJam":3},
  {"no":6,"name":"오후의 주차장","tip":"힌트 버튼은 지금 가장 좋은 한 수를 알려 줘요. 무료예요!","cars":[{"dir":"h","len":2,"r":2,"c":0,"kind":"convertible","color":"red"},{"dir":"v","len":3,"r":1,"c":2,"kind":"bus","color":"mint"},{"dir":"h","len":2,"r":5,"c":2,"kind":"car","color":"lemon"},{"dir":"h","len":2,"r":0,"c":2,"kind":"car","color":"lilac"}],"blocks":[],"par":3,"parJam":4},
  {"no":7,"name":"택배 트럭","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"h","len":2,"r":3,"c":2,"kind":"convertible","color":"red"},{"dir":"v","len":3,"r":1,"c":5,"kind":"bus","color":"mint"},{"dir":"h","len":3,"r":4,"c":3,"kind":"truck","color":"lemon"},{"dir":"h","len":2,"r":0,"c":4,"kind":"car","color":"lilac"}],"blocks":[{"r":5,"c":2,"kind":"cone"}],"par":3,"parJam":4},
  {"no":8,"name":"나들이 오후","tip":"되돌리기는 몇 번이든 공짜예요. 편하게 시도해 보세요.","cars":[{"dir":"v","len":2,"r":1,"c":2,"kind":"convertible","color":"red"},{"dir":"h","len":2,"r":5,"c":2,"kind":"taxi","color":"mint"},{"dir":"v","len":3,"r":3,"c":4,"kind":"bus","color":"lemon"}],"blocks":[],"par":3,"parJam":3},
  {"no":9,"name":"주차선 사이","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"v","len":2,"r":1,"c":1,"kind":"convertible","color":"red"},{"dir":"h","len":3,"r":5,"c":0,"kind":"bus","color":"mint"},{"dir":"v","len":3,"r":3,"c":4,"kind":"bus","color":"lemon"},{"dir":"h","len":2,"r":0,"c":0,"kind":"car","color":"lilac"}],"blocks":[{"r":1,"c":3,"kind":"pillar"}],"par":3,"parJam":4},
  {"no":10,"name":"꼬리 물기","tip":"기둥은 절대 못 움직여요. 기둥 사이 틈을 잘 보세요.","cars":[{"dir":"h","len":2,"r":2,"c":0,"kind":"convertible","color":"red"},{"dir":"v","len":3,"r":1,"c":3,"kind":"bus","color":"mint"},{"dir":"h","len":3,"r":5,"c":1,"kind":"truck","color":"lemon"}],"blocks":[],"par":3,"parJam":3},
  {"no":11,"name":"화단 옆자리","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"h","len":2,"r":2,"c":1,"kind":"convertible","color":"red"},{"dir":"v","len":2,"r":2,"c":4,"kind":"car","color":"mint"},{"dir":"h","len":3,"r":4,"c":3,"kind":"bus","color":"lemon"},{"dir":"v","len":2,"r":1,"c":0,"kind":"car","color":"lilac"},{"dir":"v","len":2,"r":3,"c":1,"kind":"taxi","color":"peach"}],"blocks":[{"r":1,"c":5,"kind":"cone"}],"par":3,"parJam":5},
  {"no":12,"name":"기둥 사이","tip":"버스·트럭은 3칸이에요. 길을 비켜 줄 때 더 넓은 공간이 필요해요.","cars":[{"dir":"h","len":2,"r":3,"c":2,"kind":"convertible","color":"red"},{"dir":"v","len":3,"r":1,"c":5,"kind":"truck","color":"mint"},{"dir":"h","len":3,"r":4,"c":3,"kind":"bus","color":"lemon"},{"dir":"v","len":2,"r":2,"c":1,"kind":"car","color":"lilac"},{"dir":"h","len":2,"r":0,"c":4,"kind":"car","color":"peach"}],"blocks":[{"r":5,"c":2,"kind":"cone"}],"par":3,"parJam":5},
  {"no":13,"name":"콘 하나","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"v","len":2,"r":2,"c":2,"kind":"convertible","color":"red"},{"dir":"h","len":3,"r":4,"c":1,"kind":"truck","color":"mint"},{"dir":"v","len":2,"r":4,"c":5,"kind":"car","color":"lemon"},{"dir":"h","len":2,"r":0,"c":2,"kind":"car","color":"lilac"},{"dir":"v","len":2,"r":3,"c":0,"kind":"car","color":"peach"}],"blocks":[{"r":2,"c":0,"kind":"pillar"}],"par":3,"parJam":5},
  {"no":14,"name":"횡단보도 앞","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"v","len":2,"r":0,"c":0,"kind":"convertible","color":"red"},{"dir":"h","len":3,"r":5,"c":0,"kind":"truck","color":"mint"},{"dir":"v","len":3,"r":3,"c":4,"kind":"truck","color":"lemon"},{"dir":"v","len":3,"r":3,"c":3,"kind":"bus","color":"lilac"},{"dir":"h","len":2,"r":3,"c":1,"kind":"car","color":"peach"}],"blocks":[{"r":0,"c":3,"kind":"pillar"},{"r":0,"c":1,"kind":"cone"}],"par":3,"parJam":5},
  {"no":15,"name":"빨간불","tip":"출구 앞 한 칸을 비워 두면 마지막에 한 번에 빠져나갈 수 있어요.","cars":[{"dir":"v","len":2,"r":2,"c":3,"kind":"convertible","color":"red"},{"dir":"h","len":3,"r":5,"c":1,"kind":"bus","color":"mint"},{"dir":"v","len":2,"r":4,"c":0,"kind":"car","color":"lemon"},{"dir":"h","len":2,"r":2,"c":0,"kind":"car","color":"lilac"},{"dir":"h","len":2,"r":4,"c":3,"kind":"car","color":"peach"}],"blocks":[{"r":1,"c":3,"kind":"pillar"},{"r":3,"c":0,"kind":"pillar"}],"par":3,"parJam":5},
  {"no":16,"name":"우회전","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"h","len":2,"r":2,"c":0,"kind":"convertible","color":"red"},{"dir":"v","len":2,"r":2,"c":3,"kind":"car","color":"mint"},{"dir":"h","len":3,"r":4,"c":1,"kind":"bus","color":"lemon"},{"dir":"v","len":3,"r":3,"c":4,"kind":"bus","color":"lilac"},{"dir":"h","len":2,"r":0,"c":3,"kind":"taxi","color":"peach"}],"blocks":[{"r":4,"c":0,"kind":"cone"},{"r":0,"c":2,"kind":"cone"}],"par":4,"parJam":5},
  {"no":17,"name":"나선 주차장","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"h","len":2,"r":2,"c":1,"kind":"convertible","color":"red"},{"dir":"v","len":2,"r":2,"c":3,"kind":"car","color":"mint"},{"dir":"h","len":3,"r":4,"c":1,"kind":"truck","color":"lemon"},{"dir":"v","len":3,"r":3,"c":5,"kind":"truck","color":"lilac"},{"dir":"h","len":2,"r":1,"c":2,"kind":"taxi","color":"peach"}],"blocks":[{"r":0,"c":1,"kind":"pillar"}],"par":4,"parJam":5},
  {"no":18,"name":"지하 1층","tip":"별 3개는 최소 이동으로 풀었을 때만! 천천히 먼저 풀고 다시 도전해 보세요.","cars":[{"dir":"h","len":2,"r":3,"c":0,"kind":"convertible","color":"red"},{"dir":"v","len":3,"r":1,"c":3,"kind":"truck","color":"mint"},{"dir":"h","len":3,"r":5,"c":1,"kind":"bus","color":"lemon"},{"dir":"v","len":3,"r":3,"c":4,"kind":"truck","color":"lilac"},{"dir":"v","len":2,"r":4,"c":0,"kind":"car","color":"peach"}],"blocks":[{"r":0,"c":2,"kind":"cone"}],"par":4,"parJam":5},
  {"no":19,"name":"지하 2층","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"h","len":2,"r":2,"c":1,"kind":"convertible","color":"red"},{"dir":"v","len":3,"r":1,"c":3,"kind":"truck","color":"mint"},{"dir":"h","len":3,"r":4,"c":1,"kind":"truck","color":"lemon"},{"dir":"v","len":3,"r":3,"c":4,"kind":"bus","color":"lilac"},{"dir":"v","len":2,"r":1,"c":0,"kind":"taxi","color":"peach"}],"blocks":[{"r":5,"c":2,"kind":"pillar"}],"par":4,"parJam":5},
  {"no":20,"name":"통로 막힘","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"v","len":2,"r":2,"c":1,"kind":"convertible","color":"red"},{"dir":"h","len":3,"r":5,"c":0,"kind":"bus","color":"mint"},{"dir":"v","len":2,"r":4,"c":5,"kind":"car","color":"lemon"},{"dir":"h","len":2,"r":0,"c":0,"kind":"car","color":"lilac"},{"dir":"h","len":2,"r":1,"c":4,"kind":"car","color":"peach"},{"dir":"h","len":2,"r":5,"c":3,"kind":"car","color":"teal"}],"blocks":[{"r":4,"c":4,"kind":"pillar"}],"par":4,"parJam":6},
  {"no":21,"name":"만차","tip":"Jam 모드에서는 주차장의 모든 차를 빼야 해요. 순서를 잘 정해 보세요.","cars":[{"dir":"h","len":2,"r":3,"c":0,"kind":"convertible","color":"red"},{"dir":"v","len":3,"r":1,"c":3,"kind":"truck","color":"mint"},{"dir":"h","len":3,"r":4,"c":1,"kind":"bus","color":"lemon"},{"dir":"v","len":2,"r":4,"c":5,"kind":"car","color":"lilac"},{"dir":"h","len":2,"r":0,"c":3,"kind":"car","color":"peach"},{"dir":"v","len":2,"r":4,"c":0,"kind":"car","color":"teal"},{"dir":"v","len":2,"r":1,"c":1,"kind":"car","color":"rose"}],"blocks":[{"r":2,"c":4,"kind":"pillar"},{"r":2,"c":5,"kind":"pillar"}],"par":4,"parJam":7},
  {"no":22,"name":"이중 주차","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"v","len":2,"r":0,"c":1,"kind":"convertible","color":"red"},{"dir":"h","len":3,"r":2,"c":1,"kind":"bus","color":"mint"},{"dir":"v","len":2,"r":2,"c":4,"kind":"car","color":"lemon"},{"dir":"v","len":2,"r":2,"c":0,"kind":"car","color":"lilac"},{"dir":"h","len":2,"r":1,"c":4,"kind":"taxi","color":"peach"},{"dir":"v","len":3,"r":3,"c":3,"kind":"bus","color":"teal"},{"dir":"h","len":2,"r":5,"c":0,"kind":"car","color":"rose"}],"blocks":[{"r":0,"c":3,"kind":"pillar"},{"r":0,"c":5,"kind":"pillar"}],"par":5,"parJam":7},
  {"no":23,"name":"견인 준비","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"h","len":2,"r":2,"c":0,"kind":"convertible","color":"red"},{"dir":"v","len":3,"r":1,"c":3,"kind":"truck","color":"mint"},{"dir":"h","len":2,"r":0,"c":2,"kind":"car","color":"lemon"},{"dir":"v","len":2,"r":3,"c":4,"kind":"car","color":"lilac"},{"dir":"v","len":2,"r":2,"c":2,"kind":"car","color":"peach"},{"dir":"h","len":2,"r":5,"c":1,"kind":"car","color":"teal"},{"dir":"v","len":3,"r":0,"c":4,"kind":"truck","color":"rose"}],"blocks":[{"r":0,"c":0,"kind":"pillar"},{"r":1,"c":0,"kind":"pillar"}],"par":5,"parJam":7},
  {"no":24,"name":"시계 방향","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"v","len":2,"r":0,"c":2,"kind":"convertible","color":"red"},{"dir":"h","len":3,"r":2,"c":1,"kind":"bus","color":"mint"},{"dir":"v","len":2,"r":2,"c":0,"kind":"car","color":"lemon"},{"dir":"h","len":3,"r":3,"c":2,"kind":"truck","color":"lilac"},{"dir":"h","len":3,"r":1,"c":3,"kind":"bus","color":"peach"},{"dir":"h","len":2,"r":2,"c":4,"kind":"taxi","color":"teal"},{"dir":"h","len":3,"r":4,"c":0,"kind":"truck","color":"rose"}],"blocks":[{"r":0,"c":0,"kind":"cone"},{"r":3,"c":1,"kind":"cone"}],"par":5,"parJam":7},
  {"no":25,"name":"반시계 방향","tip":"막힌 것 같으면 다른 차부터. 한 대를 빼면 길이 확 트여요.","cars":[{"dir":"v","len":2,"r":1,"c":2,"kind":"convertible","color":"red"},{"dir":"h","len":3,"r":3,"c":1,"kind":"bus","color":"mint"},{"dir":"v","len":3,"r":1,"c":5,"kind":"bus","color":"lemon"},{"dir":"h","len":2,"r":0,"c":4,"kind":"car","color":"lilac"},{"dir":"v","len":2,"r":1,"c":1,"kind":"taxi","color":"peach"},{"dir":"h","len":2,"r":4,"c":1,"kind":"car","color":"teal"},{"dir":"v","len":2,"r":4,"c":4,"kind":"car","color":"rose"}],"blocks":[{"r":0,"c":1,"kind":"pillar"}],"par":5,"parJam":7},
  {"no":26,"name":"버스 정류장","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"v","len":2,"r":0,"c":1,"kind":"convertible","color":"red"},{"dir":"h","len":3,"r":3,"c":0,"kind":"truck","color":"mint"},{"dir":"v","len":3,"r":1,"c":4,"kind":"bus","color":"lemon"},{"dir":"h","len":2,"r":0,"c":3,"kind":"car","color":"lilac"},{"dir":"h","len":2,"r":2,"c":0,"kind":"car","color":"peach"},{"dir":"v","len":2,"r":3,"c":5,"kind":"car","color":"teal"},{"dir":"v","len":2,"r":1,"c":3,"kind":"taxi","color":"rose"}],"blocks":[{"r":5,"c":2,"kind":"cone"}],"par":5,"parJam":7},
  {"no":27,"name":"짐 싣는 날","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"h","len":2,"r":3,"c":0,"kind":"convertible","color":"red"},{"dir":"v","len":3,"r":1,"c":3,"kind":"truck","color":"mint"},{"dir":"v","len":2,"r":2,"c":4,"kind":"taxi","color":"lemon"},{"dir":"h","len":3,"r":4,"c":3,"kind":"truck","color":"lilac"},{"dir":"h","len":2,"r":1,"c":1,"kind":"car","color":"peach"},{"dir":"v","len":2,"r":1,"c":0,"kind":"car","color":"teal"},{"dir":"v","len":3,"r":3,"c":2,"kind":"truck","color":"rose"}],"blocks":[{"r":5,"c":1,"kind":"pillar"},{"r":0,"c":3,"kind":"pillar"},{"r":2,"c":5,"kind":"pillar"}],"par":5,"parJam":7},
  {"no":28,"name":"오뚝이 콘","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"v","len":2,"r":0,"c":1,"kind":"convertible","color":"red"},{"dir":"h","len":3,"r":2,"c":1,"kind":"truck","color":"mint"},{"dir":"v","len":2,"r":1,"c":0,"kind":"car","color":"lemon"},{"dir":"h","len":2,"r":3,"c":3,"kind":"car","color":"lilac"},{"dir":"v","len":2,"r":1,"c":4,"kind":"car","color":"peach"},{"dir":"h","len":2,"r":0,"c":2,"kind":"car","color":"teal"},{"dir":"v","len":2,"r":4,"c":1,"kind":"taxi","color":"rose"},{"dir":"v","len":2,"r":1,"c":5,"kind":"car","color":"olive"}],"blocks":[{"r":4,"c":3,"kind":"cone"},{"r":1,"c":3,"kind":"cone"}],"par":5,"parJam":8},
  {"no":29,"name":"기둥 미로","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"h","len":2,"r":2,"c":0,"kind":"convertible","color":"red"},{"dir":"v","len":3,"r":1,"c":3,"kind":"truck","color":"mint"},{"dir":"h","len":3,"r":5,"c":1,"kind":"truck","color":"lemon"},{"dir":"v","len":3,"r":3,"c":4,"kind":"truck","color":"lilac"},{"dir":"h","len":2,"r":0,"c":2,"kind":"car","color":"peach"},{"dir":"v","len":2,"r":4,"c":0,"kind":"car","color":"teal"},{"dir":"v","len":2,"r":2,"c":5,"kind":"car","color":"rose"},{"dir":"h","len":2,"r":3,"c":0,"kind":"car","color":"olive"}],"blocks":[{"r":1,"c":0,"kind":"pillar"},{"r":0,"c":0,"kind":"cone"}],"par":5,"parJam":8},
  {"no":30,"name":"틈새 주차","tip":"가로·세로 차가 서로 길을 막고 있어요. 누가 먼저 나가야 할지 생각해 보세요.","cars":[{"dir":"h","len":2,"r":0,"c":0,"kind":"convertible","color":"red"},{"dir":"v","len":3,"r":0,"c":2,"kind":"truck","color":"mint"},{"dir":"h","len":2,"r":3,"c":2,"kind":"car","color":"lemon"},{"dir":"v","len":3,"r":1,"c":4,"kind":"bus","color":"lilac"},{"dir":"v","len":2,"r":2,"c":1,"kind":"car","color":"peach"},{"dir":"h","len":2,"r":0,"c":3,"kind":"car","color":"teal"},{"dir":"h","len":2,"r":5,"c":1,"kind":"taxi","color":"rose"},{"dir":"v","len":2,"r":1,"c":5,"kind":"car","color":"olive"}],"blocks":[{"r":4,"c":0,"kind":"cone"},{"r":1,"c":1,"kind":"pillar"}],"par":5,"parJam":8},
  {"no":31,"name":"막힌 사거리","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"v","len":2,"r":0,"c":1,"kind":"convertible","color":"red"},{"dir":"h","len":3,"r":3,"c":1,"kind":"bus","color":"mint"},{"dir":"v","len":3,"r":1,"c":4,"kind":"truck","color":"lemon"},{"dir":"v","len":2,"r":3,"c":0,"kind":"car","color":"lilac"},{"dir":"h","len":2,"r":0,"c":3,"kind":"car","color":"peach"},{"dir":"h","len":2,"r":2,"c":0,"kind":"car","color":"teal"},{"dir":"v","len":2,"r":4,"c":4,"kind":"taxi","color":"rose"},{"dir":"v","len":2,"r":0,"c":0,"kind":"car","color":"olive"}],"blocks":[{"r":1,"c":3,"kind":"pillar"},{"r":4,"c":5,"kind":"pillar"}],"par":5,"parJam":8},
  {"no":32,"name":"출구는 하나","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"h","len":2,"r":0,"c":0,"kind":"convertible","color":"red"},{"dir":"v","len":3,"r":0,"c":2,"kind":"bus","color":"mint"},{"dir":"h","len":3,"r":3,"c":1,"kind":"bus","color":"lemon"},{"dir":"v","len":3,"r":1,"c":4,"kind":"bus","color":"lilac"},{"dir":"h","len":2,"r":4,"c":4,"kind":"car","color":"peach"},{"dir":"v","len":2,"r":3,"c":0,"kind":"car","color":"teal"}],"blocks":[{"r":4,"c":3,"kind":"pillar"},{"r":5,"c":1,"kind":"pillar"}],"par":5,"parJam":6},
  {"no":33,"name":"소방차 길","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"h","len":2,"r":0,"c":0,"kind":"convertible","color":"red"},{"dir":"v","len":3,"r":0,"c":2,"kind":"bus","color":"mint"},{"dir":"h","len":3,"r":3,"c":1,"kind":"bus","color":"lemon"},{"dir":"v","len":3,"r":1,"c":4,"kind":"bus","color":"lilac"},{"dir":"h","len":3,"r":5,"c":3,"kind":"truck","color":"peach"},{"dir":"v","len":2,"r":2,"c":0,"kind":"car","color":"teal"},{"dir":"h","len":2,"r":0,"c":4,"kind":"car","color":"rose"},{"dir":"v","len":2,"r":4,"c":1,"kind":"car","color":"olive"}],"blocks":[{"r":2,"c":5,"kind":"cone"},{"r":2,"c":1,"kind":"cone"}],"par":6,"parJam":8},
  {"no":34,"name":"퇴근 러시","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"v","len":2,"r":0,"c":1,"kind":"convertible","color":"red"},{"dir":"h","len":2,"r":5,"c":1,"kind":"car","color":"mint"},{"dir":"v","len":2,"r":4,"c":0,"kind":"car","color":"lemon"},{"dir":"v","len":2,"r":2,"c":5,"kind":"taxi","color":"lilac"},{"dir":"h","len":2,"r":3,"c":2,"kind":"car","color":"peach"},{"dir":"h","len":2,"r":2,"c":1,"kind":"taxi","color":"teal"},{"dir":"v","len":2,"r":1,"c":3,"kind":"car","color":"rose"},{"dir":"h","len":2,"r":0,"c":2,"kind":"car","color":"olive"}],"blocks":[{"r":3,"c":0,"kind":"pillar"},{"r":4,"c":4,"kind":"pillar"},{"r":1,"c":2,"kind":"cone"}],"par":6,"parJam":8},
  {"no":35,"name":"야간 순찰","tip":"Jam 모드의 진짜 실력은 '순서'예요. 마지막 차까지 빠져나가게 해 보세요.","cars":[{"dir":"v","len":2,"r":0,"c":3,"kind":"convertible","color":"red"},{"dir":"h","len":3,"r":4,"c":1,"kind":"truck","color":"mint"},{"dir":"v","len":2,"r":4,"c":5,"kind":"car","color":"lemon"},{"dir":"v","len":2,"r":3,"c":0,"kind":"car","color":"lilac"},{"dir":"h","len":2,"r":3,"c":4,"kind":"car","color":"peach"},{"dir":"h","len":2,"r":3,"c":2,"kind":"car","color":"teal"},{"dir":"v","len":2,"r":1,"c":5,"kind":"car","color":"rose"},{"dir":"h","len":3,"r":5,"c":1,"kind":"bus","color":"olive"},{"dir":"h","len":2,"r":0,"c":0,"kind":"car","color":"sky"}],"blocks":[{"r":1,"c":1,"kind":"cone"},{"r":2,"c":4,"kind":"pillar"},{"r":1,"c":2,"kind":"pillar"}],"par":6,"parJam":9},
  {"no":36,"name":"주말 대청소","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"h","len":2,"r":2,"c":0,"kind":"convertible","color":"red"},{"dir":"v","len":3,"r":1,"c":3,"kind":"bus","color":"mint"},{"dir":"h","len":3,"r":4,"c":1,"kind":"bus","color":"lemon"},{"dir":"h","len":2,"r":0,"c":2,"kind":"car","color":"lilac"},{"dir":"v","len":2,"r":4,"c":0,"kind":"taxi","color":"peach"},{"dir":"h","len":2,"r":0,"c":4,"kind":"car","color":"teal"},{"dir":"v","len":2,"r":1,"c":5,"kind":"car","color":"rose"},{"dir":"h","len":3,"r":5,"c":2,"kind":"truck","color":"olive"},{"dir":"v","len":2,"r":3,"c":4,"kind":"car","color":"sky"}],"blocks":[{"r":0,"c":1,"kind":"cone"},{"r":3,"c":0,"kind":"pillar"}],"par":6,"parJam":9},
  {"no":37,"name":"수직 주차","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"v","len":2,"r":1,"c":2,"kind":"convertible","color":"red"},{"dir":"h","len":2,"r":4,"c":2,"kind":"car","color":"mint"},{"dir":"h","len":2,"r":3,"c":1,"kind":"car","color":"lemon"},{"dir":"h","len":2,"r":5,"c":1,"kind":"car","color":"lilac"},{"dir":"v","len":2,"r":3,"c":5,"kind":"taxi","color":"peach"},{"dir":"h","len":2,"r":4,"c":0,"kind":"car","color":"teal"},{"dir":"v","len":2,"r":1,"c":5,"kind":"car","color":"rose"},{"dir":"v","len":2,"r":0,"c":4,"kind":"car","color":"olive"},{"dir":"h","len":2,"r":3,"c":3,"kind":"car","color":"sky"}],"blocks":[{"r":1,"c":3,"kind":"cone"},{"r":5,"c":0,"kind":"cone"}],"par":6,"parJam":9},
  {"no":38,"name":"수평 주차","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"v","len":2,"r":0,"c":2,"kind":"convertible","color":"red"},{"dir":"h","len":3,"r":2,"c":1,"kind":"bus","color":"mint"},{"dir":"v","len":3,"r":1,"c":5,"kind":"bus","color":"lemon"},{"dir":"h","len":3,"r":4,"c":3,"kind":"truck","color":"lilac"},{"dir":"v","len":2,"r":1,"c":0,"kind":"car","color":"peach"},{"dir":"h","len":2,"r":0,"c":4,"kind":"car","color":"teal"},{"dir":"v","len":2,"r":3,"c":1,"kind":"car","color":"rose"},{"dir":"h","len":2,"r":3,"c":2,"kind":"car","color":"olive"},{"dir":"h","len":3,"r":5,"c":3,"kind":"bus","color":"sky"}],"blocks":[{"r":1,"c":4,"kind":"pillar"}],"par":6,"parJam":9},
  {"no":39,"name":"마지막 한 칸","tip":"내 차를 출구로 빼면 클리어! 모든 차를 빼면 Jam 올클리어예요.","cars":[{"dir":"v","len":2,"r":0,"c":1,"kind":"convertible","color":"red"},{"dir":"h","len":3,"r":5,"c":1,"kind":"truck","color":"mint"},{"dir":"v","len":2,"r":4,"c":0,"kind":"taxi","color":"lemon"},{"dir":"h","len":2,"r":2,"c":0,"kind":"car","color":"lilac"},{"dir":"h","len":2,"r":2,"c":2,"kind":"taxi","color":"peach"},{"dir":"v","len":2,"r":3,"c":2,"kind":"car","color":"teal"},{"dir":"v","len":2,"r":3,"c":1,"kind":"taxi","color":"rose"},{"dir":"v","len":2,"r":3,"c":3,"kind":"taxi","color":"olive"},{"dir":"v","len":3,"r":0,"c":4,"kind":"truck","color":"sky"}],"blocks":[{"r":1,"c":0,"kind":"pillar"}],"par":6,"parJam":9},
  {"no":40,"name":"탈출 성공","tip":"마지막 스테이지! 주차장을 완전히 비우면 진짜 주차 달인이에요.","cars":[{"dir":"v","len":2,"r":0,"c":0,"kind":"convertible","color":"red"},{"dir":"h","len":3,"r":2,"c":0,"kind":"truck","color":"mint"},{"dir":"v","len":3,"r":1,"c":3,"kind":"truck","color":"lemon"},{"dir":"h","len":3,"r":4,"c":1,"kind":"bus","color":"lilac"},{"dir":"h","len":2,"r":0,"c":2,"kind":"taxi","color":"peach"},{"dir":"v","len":2,"r":3,"c":0,"kind":"car","color":"teal"},{"dir":"v","len":2,"r":0,"c":5,"kind":"car","color":"rose"},{"dir":"h","len":2,"r":4,"c":4,"kind":"car","color":"olive"},{"dir":"v","len":2,"r":2,"c":4,"kind":"car","color":"sky"}],"blocks":[{"r":3,"c":1,"kind":"pillar"}],"par":6,"parJam":9}
  ];

  /* ------------------------------------------------------------------ */
  /* 상태 · 기하                                                          */
  /* ------------------------------------------------------------------ */
  function cellsOf(car, r, c) {
    var out = [], k;
    if (car.dir === 'h') {
      for (k = 0; k < car.len; k++) out.push([r, c + k]);
    } else {
      for (k = 0; k < car.len; k++) out.push([r + k, c]);
    }
    return out;
  }

  function initState(stage) {
    var s = [], i;
    for (i = 0; i < stage.cars.length; i++) s.push(stage.cars[i].r * N + stage.cars[i].c);
    return s;
  }

  function decode(state) {
    var out = [], i;
    for (i = 0; i < state.length; i++) {
      out.push(state[i] >= OUT ? [-1, -1] : [Math.floor(state[i] / N), state[i] % N]);
    }
    return out;
  }

  function occupancy(pos, stage) {
    var occ = [], i, k, cells, blocks = stage.blocks || [];
    for (i = 0; i < N * N; i++) occ.push(0);
    for (i = 0; i < stage.cars.length; i++) {
      if (pos[i][0] < 0) continue;
      cells = cellsOf(stage.cars[i], pos[i][0], pos[i][1]);
      for (k = 0; k < cells.length; k++) occ[cells[k][0] * N + cells[k][1]] = 1;
    }
    for (i = 0; i < blocks.length; i++) occ[blocks[i].r * N + blocks[i].c] = 1;
    return occ;
  }

  /* i번 차가 앞으로 밀릴 수 있는 칸 수와 지금 도로로 나갈 수 있는지 */
  function shifts(pos, stage, i) {
    var car = stage.cars[i], res = { fwd: 0, exit: false };
    var r = pos[i][0], c = pos[i][1];
    if (r < 0) return res;
    var occ = occupancy(pos, stage), k, cells = cellsOf(car, r, c);
    for (k = 0; k < cells.length; k++) occ[cells[k][0] * N + cells[k][1]] = 0;
    var front = car.dir === 'h' ? c + car.len - 1 : r + car.len - 1;
    if (car.dir === 'h') {
      while (front + res.fwd + 1 <= N - 1 && !occ[r * N + (front + res.fwd + 1)]) res.fwd++;
    } else {
      while (front + res.fwd + 1 <= N - 1 && !occ[(front + res.fwd + 1) * N + c]) res.fwd++;
    }
    res.exit = (front + res.fwd === N - 1);
    return res;
  }

  function applyShift(state, stage, i, dist, leaving) {
    var out = state.slice(), car = stage.cars[i], r, c;
    if (leaving) { out[i] = OUT; return out; }
    r = Math.floor(state[i] / N); c = state[i] % N;
    if (car.dir === 'h') out[i] = r * N + (c + dist);
    else out[i] = (r + dist) * N + c;
    return out;
  }

  /* 가능한 수: [carIndex, dist, leaving] — 앞으로만 */
  function moves(state, stage) {
    var pos = decode(state), out = [], i, lim, d;
    for (i = 0; i < stage.cars.length; i++) {
      if (pos[i][0] < 0) continue;
      lim = shifts(pos, stage, i);
      for (d = 1; d <= lim.fwd; d++) out.push([i, d, false]);
      if (lim.exit) out.push([i, 0, true]);
    }
    return out;
  }

  function isGoal(state, stage, mode) {
    var i;
    if (mode === 'jam') {
      for (i = 0; i < state.length; i++) if (state[i] < OUT) return false;
      return true;
    }
    return state[RED_ID] >= OUT;
  }

  function pack(pos) {
    var v = 0, i;
    for (i = pos.length - 1; i >= 0; i--) v = v * 37 + pos[i];
    return v;
  }

  function unpack(v, n) {
    var out = [], i;
    for (i = 0; i < n; i++) { out.push(v % 37); v = Math.floor(v / 37); }
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* BFS 솔버 (최소 gesture)                                              */
  /* ------------------------------------------------------------------ */
  function solve(stage, mode, start, maxStates) {
    mode = mode || 'classic';
    maxStates = maxStates || TUNING.MAX_STATES;
    var n = stage.cars.length;
    var blockCells = (stage.blocks || []).map(function (b) { return b.r * N + b.c; });
    var s0 = start ? start.slice() : initState(stage);
    if (isGoal(s0, stage, mode)) return { par: 0, path: [], states: 1 };
    var k0 = pack(s0);
    var seen = {}, parent = {}, queue = [k0], head = 0, count = 1;
    seen[k0] = 1;
    var goalKey = null, cur, pos, occ, i, k, car, x, r, c, lim, d, nxt, key, cells;
    while (head < queue.length) {
      cur = queue[head++];
      pos = unpack(cur, n);
      occ = [];
      for (i = 0; i < N * N; i++) occ.push(0);
      for (i = 0; i < blockCells.length; i++) occ[blockCells[i]] = 1;
      for (i = 0; i < n; i++) {
        if (pos[i] >= OUT) continue;
        r = Math.floor(pos[i] / N); c = pos[i] % N;
        cells = cellsOf(stage.cars[i], r, c);
        for (k = 0; k < cells.length; k++) occ[cells[k][0] * N + cells[k][1]] = 1;
      }
      for (i = 0; i < n; i++) {
        x = pos[i];
        if (x >= OUT) continue;
        car = stage.cars[i];
        r = Math.floor(x / N); c = x % N;
        cells = cellsOf(car, r, c);
        for (k = 0; k < cells.length; k++) occ[cells[k][0] * N + cells[k][1]] = 0;
        lim = { fwd: 0, exit: false };
        var front = car.dir === 'h' ? c + car.len - 1 : r + car.len - 1;
        if (car.dir === 'h') {
          while (front + lim.fwd + 1 <= N - 1 && !occ[r * N + (front + lim.fwd + 1)]) lim.fwd++;
        } else {
          while (front + lim.fwd + 1 <= N - 1 && !occ[(front + lim.fwd + 1) * N + c]) lim.fwd++;
        }
        lim.exit = (front + lim.fwd === N - 1);
        for (k = 0; k < cells.length; k++) occ[cells[k][0] * N + cells[k][1]] = 1;

        for (d = 1; d <= lim.fwd; d++) {
          nxt = pos.slice();
          nxt[i] = car.dir === 'h' ? x + d : x + d * N;
          key = pack(nxt);
          if (seen[key]) continue;
          seen[key] = 1; parent[key] = [cur, [i, d, false]]; count++;
          if (isGoal(nxt, stage, mode)) { goalKey = key; break; }
          if (count > maxStates) return { par: -1, path: [], states: count, aborted: true };
          queue.push(key);
        }
        if (goalKey) break;
        if (lim.exit) {
          nxt = pos.slice(); nxt[i] = OUT;
          key = pack(nxt);
          if (!seen[key]) {
            seen[key] = 1; parent[key] = [cur, [i, 0, true]]; count++;
            if (isGoal(nxt, stage, mode)) { goalKey = key; break; }
            queue.push(key);
          }
        }
      }
      if (goalKey) break;
    }
    if (!goalKey) return { par: -1, path: [], states: count };
    var path = [], node = goalKey;
    while (parent[node]) { path.push(parent[node][1]); node = parent[node][0]; }
    path.reverse();
    return { par: path.length, path: path, states: count };
  }

  function stars(moves, par, extra) {
    if (par < 0) return 0;
    if (moves <= par) return 3;
    if (moves <= par + (extra == null ? TUNING.STAR2_EXTRA : extra)) return 2;
    return 1;
  }

  function nextHint(stage, start, mode) {
    var res = solve(stage, mode, start);
    if (res.par <= 0 || !res.path.length) return null;
    var m = res.path[0];
    return { car: m[0], dist: m[1], exit: m[2], par: res.par };
  }

  /* ------------------------------------------------------------------ */
  /* 무한 퍼즐 생성 (사슬 저작 + BFS 검증)                                */
  /* ------------------------------------------------------------------ */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var PALETTE = ['sky', 'mint', 'lemon', 'lilac', 'peach', 'teal', 'rose', 'olive'];

  function chainLayout(rng, carCount, blockCount, chain) {
    var grid = [], r, c, i, k;
    for (r = 0; r < N; r++) { grid.push([]); for (c = 0; c < N; c++) grid[r].push(null); }
    var cars = [], blocks = [];

    function fits(dir, len, rr, cc) {
      if (rr < 0 || cc < 0) return false;
      if (dir === 'h' && cc + len > N) return false;
      if (dir === 'v' && rr + len > N) return false;
      for (k = 0; k < len; k++) {
        var a = dir === 'v' ? rr + k : rr, b = dir === 'h' ? cc + k : cc;
        if (grid[a][b] !== null) return false;
      }
      return true;
    }
    function newCar(dir, len, rr, cc, kind, color) {
      var car = { dir: dir, len: len, r: rr, c: cc,
        kind: kind || (len === 3 ? (rng() < 0.5 ? 'truck' : 'bus') : (rng() < 0.2 ? 'taxi' : 'car')),
        color: color || PALETTE[cars.length % PALETTE.length] };
      for (k = 0; k < len; k++) {
        var a = dir === 'v' ? rr + k : rr, b = dir === 'h' ? cc + k : cc;
        grid[a][b] = car;
      }
      cars.push(car);
      return car;
    }
    function forward(car) {
      var out = [];
      if (car.dir === 'h') { for (var cc = car.c + car.len; cc < N; cc++) out.push([car.r, cc]); }
      else { for (var rr = car.r + car.len; rr < N; rr++) out.push([rr, car.c]); }
      return out;
    }
    function backward(car) {
      var out = [];
      if (car.dir === 'h') { for (var cc = car.c - 1; cc >= 0; cc--) out.push([car.r, cc]); }
      else { for (var rr = car.r - 1; rr >= 0; rr--) out.push([rr, car.c]); }
      return out;
    }
    function shuffle(a) {
      for (var q = a.length - 1; q > 0; q--) {
        var j = Math.floor(rng() * (q + 1)), t = a[q]; a[q] = a[j]; a[j] = t;
      }
      return a;
    }
    function blockForward(car) {
      var cells = [], i2, cell;
      var fw = forward(car);
      for (i2 = 0; i2 < fw.length; i2++) {
        cell = fw[i2];
        if (grid[cell[0]][cell[1]] === null) cells.push(cell);
      }
      if (!cells.length) return null;
      var perp = car.dir === 'h' ? 'v' : 'h';
      var options = [];
      for (i2 = 0; i2 < cells.length; i2++) {
        for (var ln = 2; ln <= 3; ln++) {
          for (var off = 0; off < ln; off++) {
            var r0 = perp === 'v' ? cells[i2][0] - off : cells[i2][0];
            var c0 = perp === 'h' ? cells[i2][1] - off : cells[i2][1];
            if (!fits(perp, ln, r0, c0)) continue;
            var room = perp === 'v' ? (N - (r0 + ln)) : (N - (c0 + ln));
            options.push([room, r0, c0, ln]);
          }
        }
      }
      if (!options.length) return null;
      var roomy = [];
      for (i2 = 0; i2 < options.length; i2++) if (options[i2][0] >= 2) roomy.push(options[i2]);
      var pool = roomy.length ? roomy : options;
      pool.sort(function (a, b) { return a[0] - b[0]; });
      var cut = pool.slice(0, Math.max(1, Math.floor(pool.length / 2)));
      var pick = cut[Math.floor(rng() * cut.length)];
      return newCar(perp, pick[3], pick[1], pick[2]);
    }
    function blockBack(car) {
      var cells = [], i2, cell;
      var bw = backward(car);
      for (i2 = 0; i2 < bw.length; i2++) {
        cell = bw[i2];
        if (grid[cell[0]][cell[1]] === null) cells.push(cell);
      }
      if (!cells.length) return null;
      shuffle(cells);
      var perp = car.dir === 'h' ? 'v' : 'h';
      for (i2 = 0; i2 < Math.min(3, cells.length); i2++) {
        for (var ln = 2; ln <= 3; ln++) {
          var offs = shuffle([0, 1, 2].slice(0, ln));
          for (var q = 0; q < offs.length; q++) {
            var r0 = perp === 'v' ? cells[i2][0] - offs[q] : cells[i2][0];
            var c0 = perp === 'h' ? cells[i2][1] - offs[q] : cells[i2][1];
            if (fits(perp, ln, r0, c0)) return newCar(perp, ln, r0, c0);
          }
        }
      }
      return null;
    }

    var redDir = rng() < 0.5 ? 'h' : 'v', placed = false;
    for (var t = 0; t < 80 && !placed; t++) {
      if (redDir === 'h') { r = Math.floor(rng() * N); c = Math.floor(rng() * (N - 3)); }
      else { r = Math.floor(rng() * (N - 3)); c = Math.floor(rng() * N); }
      if (fits(redDir, 2, r, c)) { newCar(redDir, 2, r, c, 'convertible', 'red'); placed = true; }
    }
    if (!placed) return null;

    var chainCars = [cars[0]], cur = cars[0];
    for (i = 1; i < chain; i++) {
      var nx = blockForward(cur);
      if (!nx) break;
      chainCars.push(nx); cur = nx;
    }
    if (chainCars.length < Math.max(2, chain - 2)) return null;

    for (i = 0; i < chainCars.length; i++) {
      if (cars.length >= carCount) break;
      if (rng() < 0.85) blockBack(chainCars[i]);
    }
    for (var g = 0; g < carCount * 10; g++) {
      if (cars.length >= carCount) break;
      var dir = rng() < 0.55 ? 'h' : 'v';
      var len = rng() < 0.72 ? 2 : 3;
      var rr = Math.floor(rng() * N), cc = Math.floor(rng() * N);
      if (fits(dir, len, rr, cc)) newCar(dir, len, rr, cc);
    }

    var lanes = {};
    for (i = 0; i < cars.length; i++) {
      var fw2 = forward(cars[i]);
      for (k = 0; k < fw2.length; k++) lanes[fw2[k][0] * N + fw2[k][1]] = 1;
    }
    for (i = 0; i < blockCount * 6; i++) {
      if (blocks.length >= blockCount) break;
      var br = Math.floor(rng() * N), bc = Math.floor(rng() * N);
      if (grid[br][bc] !== null || lanes[br * N + bc]) continue;
      grid[br][bc] = 'block';
      blocks.push({ r: br, c: bc, kind: rng() < 0.6 ? 'pillar' : 'cone' });
    }
    if (cars.length < 2) return null;
    return { cars: cars, blocks: blocks };
  }

  function genEndless(level, seed) {
    level = Math.max(1, level | 0);
    var rng = mulberry32((seed | 0) >>> 0 || 1);
    var chain = Math.min(2 + Math.floor(level / 2), 6);
    var carCount = Math.min(3 + Math.floor(level / 2), 9);
    var blockCount = level >= 4 ? (level >= 11 ? 2 : 1) : 0;
    var maxPar = 2 + Math.floor(level * 0.8);
    var attempt;
    for (attempt = 0; attempt < 120; attempt++) {
      var lay = chainLayout(rng, carCount, blockCount, chain);
      if (!lay) continue;
      var st = { no: level, name: '무한 ' + level, tip: '', cars: lay.cars,
                 blocks: lay.blocks, par: 0, parJam: 0 };
      var p = solve(st, 'classic', null, 80000);
      if (p.par < 2 || p.par > maxPar) continue;
      if (shifts(decode(initState(st)), st, 0).exit) continue;
      var j = solve(st, 'jam', null, 80000);
      if (j.par < 0) continue;
      st.par = p.par;
      st.parJam = j.par;
      return st;
    }
    /* 마지막 안전판: 아주 단순한 2대 */
    var fb = { no: level, name: '무한 ' + level, tip: '', blocks: [],
      cars: [{ dir: 'h', len: 2, r: 2, c: 0, kind: 'convertible', color: 'red' },
             { dir: 'v', len: 2, r: 2, c: 3, kind: 'car', color: 'sky' }], par: 0, parJam: 0 };
    fb.par = solve(fb, 'classic').par;
    fb.parJam = solve(fb, 'jam').par;
    return fb;
  }

  root.PARKING = {
    TUNING: TUNING, N: N, RED_ID: RED_ID, OUT: OUT, STAGES: STAGES,
    cellsOf: cellsOf, initState: initState, decode: decode,
    occupancy: occupancy, shifts: shifts, applyShift: applyShift, moves: moves,
    isGoal: isGoal, pack: pack, unpack: unpack,
    solve: solve, stars: stars, nextHint: nextHint,
    mulberry32: mulberry32, genEndless: genEndless, chainLayout: chainLayout
  };
})(typeof window !== 'undefined' ? window : this);
