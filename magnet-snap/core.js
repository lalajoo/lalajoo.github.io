/* =====================================================================
   MAGNET SNAP · 자석 스냅 — core.js
   순수 로직(물리 · 스테이지 · 무한 생성기) — DOM 접근 없음.
   game.js 가 렌더/입력/사운드/저장을 담당한다.
   ===================================================================== */
(function (root) {
'use strict';

/* ---------------------------------------------------------------------
   TUNING — 파이썬 검증기(verify_game.py)가 이 JSON 블록을 그대로 읽는다.
   좌표계: 월드 x ∈ [-50, 50], y ∈ [-75, 75] (y 위쪽이 +)
   --------------------------------------------------------------------- */
var TUNING = {
"W": 100,
"H": 150,
"PAD": [0, -64],
"LAUNCH_V": 95,
"DRAG": 0.25,
"R": 27,
"K_PIN": 420,
"CORE_R": 4.4,
"COIL_R": 24,
"K_COIL": 120,
"CORE_RADIUS": 1.55,
"DT": 0.004166666666666667,
"LIFE": 4.2,
"BOUNCE": 0.66,
"PREVIEW_EVERY": 2,
"TARGET_R": 3.4
};

var TAU = Math.PI * 2;

/* ---------------------------------------------------------------------
   STAGES — 40 스테이지
   pins: [{x,y,p(+1 N코랄 / -1 S시안), lock(0/1), mv:[ax,ay,amp,freq,phase]}]
   --------------------------------------------------------------------- */
/* @STAGES:BEGIN@ */
var STAGES = [
{"no":1,"name":"첫 스냅","pins":[{"x":12.0,"y":46.0,"p":-1,"lock":0,"mv":null}],"coils":[],"walls":[],"target":{"x":-12.9,"y":62.2,"r":4.6},"par":1,"tip":""},
{"no":2,"name":"반대편으로","pins":[{"x":12.0,"y":41.0,"p":-1,"lock":0,"mv":null}],"coils":[],"walls":[],"target":{"x":-14.1,"y":59.9,"r":4.6},"par":1,"tip":""},
{"no":3,"name":"두 개의 핀","pins":[{"x":-12.0,"y":41.0,"p":-1,"lock":0,"mv":null},{"x":12.0,"y":46.0,"p":1,"lock":0,"mv":null}],"coils":[],"walls":[],"target":{"x":-4.3,"y":57.0,"r":4.2},"par":1,"tip":""},
{"no":4,"name":"밀어내기","pins":[{"x":-12.0,"y":-19.0,"p":1,"lock":0,"mv":null},{"x":12.0,"y":-19.0,"p":-1,"lock":0,"mv":null}],"coils":[],"walls":[],"target":{"x":0.0,"y":9.0,"r":4.2},"par":1,"tip":""},
{"no":5,"name":"당겨오기","pins":[{"x":-12.0,"y":11.0,"p":1,"lock":0,"mv":null},{"x":12.0,"y":11.0,"p":-1,"lock":0,"mv":null}],"coils":[],"walls":[],"target":{"x":0.0,"y":19.3,"r":4.2},"par":1,"tip":""},
{"no":6,"name":"사이드 훅","pins":[{"x":-23.0,"y":-19.0,"p":1,"lock":0,"mv":null},{"x":23.0,"y":-19.0,"p":-1,"lock":0,"mv":null}],"coils":[],"walls":[],"target":{"x":-4.4,"y":61.1,"r":3.9},"par":2,"tip":""},
{"no":7,"name":"좁은 문","pins":[{"x":-23.0,"y":-34.0,"p":-1,"lock":0,"mv":null},{"x":23.0,"y":-34.0,"p":1,"lock":0,"mv":null}],"coils":[],"walls":[],"target":{"x":4.5,"y":56.8,"r":3.9},"par":2,"tip":""},
{"no":8,"name":"세 갈래","pins":[{"x":-23.0,"y":-4.0,"p":1,"lock":0,"mv":null},{"x":23.0,"y":-4.0,"p":-1,"lock":0,"mv":null}],"coils":[],"walls":[],"target":{"x":-3.9,"y":61.1,"r":3.9},"par":2,"tip":""},
{"no":9,"name":"되돌아오는 길","pins":[{"x":-23.0,"y":-19.0,"p":-1,"lock":0,"mv":null},{"x":23.0,"y":-19.0,"p":1,"lock":0,"mv":null}],"coils":[],"walls":[],"target":{"x":4.5,"y":63.2,"r":3.9},"par":2,"tip":""},
{"no":10,"name":"스위치","pins":[{"x":0.0,"y":26.0,"p":-1,"lock":0,"mv":null},{"x":-23.0,"y":26.0,"p":-1,"lock":0,"mv":null},{"x":23.0,"y":21.0,"p":-1,"lock":0,"mv":null}],"coils":[],"walls":[],"target":{"x":-11.9,"y":-17.1,"r":3.7},"par":2,"tip":""},
{"no":11,"name":"벽의 각도","pins":[{"x":-23.0,"y":-34.0,"p":1,"lock":0,"mv":null},{"x":23.0,"y":-34.0,"p":1,"lock":0,"mv":null},{"x":23.0,"y":31.0,"p":1,"lock":0,"mv":null}],"coils":[],"walls":[],"target":{"x":9.9,"y":60.8,"r":3.7},"par":2,"tip":""},
{"no":12,"name":"코너 샷","pins":[{"x":-23.0,"y":26.0,"p":-1,"lock":0,"mv":null},{"x":23.0,"y":31.0,"p":1,"lock":0,"mv":null},{"x":-23.0,"y":-19.0,"p":-1,"lock":0,"mv":null}],"coils":[],"walls":[],"target":{"x":3.6,"y":59.1,"r":3.7},"par":2,"tip":""},
{"no":13,"name":"교차로","pins":[{"x":-34.0,"y":11.0,"p":1,"lock":0,"mv":null},{"x":34.0,"y":6.0,"p":-1,"lock":0,"mv":null},{"x":34.0,"y":46.0,"p":-1,"lock":0,"mv":null}],"coils":[],"walls":[[-8.2,-3.8,8.2,18.7,3.0]],"target":{"x":39.9,"y":36.3,"r":3.6},"par":2,"tip":"벽에 튕겨 각도를 바꿀 수 있어요"},
{"no":14,"name":"잠긴 극","pins":[{"x":0.0,"y":11.0,"p":1,"lock":0,"mv":null},{"x":-12.0,"y":-19.0,"p":-1,"lock":0,"mv":null},{"x":12.0,"y":-19.0,"p":-1,"lock":0,"mv":null}],"coils":[],"walls":[[9.6,-5.2,-9.6,15.6,3.0]],"target":{"x":-38.9,"y":-3.9,"r":3.6},"par":2,"tip":"벽에 튕겨 각도를 바꿀 수 있어요"},
{"no":15,"name":"반사 신공","pins":[{"x":0.0,"y":-4.0,"p":1,"lock":0,"mv":null},{"x":-12.0,"y":-34.0,"p":-1,"lock":0,"mv":null},{"x":12.0,"y":-34.0,"p":-1,"lock":0,"mv":null}],"coils":[],"walls":[[10.5,-2.2,-10.5,-25.2,3.0]],"target":{"x":38.4,"y":-11.9,"r":3.6},"par":2,"tip":"벽에 튕겨 각도를 바꿀 수 있어요"},
{"no":16,"name":"위로 띄우기","pins":[{"x":-23.0,"y":41.0,"p":1,"lock":0,"mv":null},{"x":23.0,"y":46.0,"p":1,"lock":0,"mv":null},{"x":-12.0,"y":-4.0,"p":-1,"lock":0,"mv":null}],"coils":[],"walls":[[9.5,-8.1,6.0,26.8,3.0]],"target":{"x":-38.6,"y":54.2,"r":3.6},"par":2,"tip":"벽에 튕겨 각도를 바꿀 수 있어요"},
{"no":17,"name":"S자 커브","pins":[{"x":0.0,"y":26.0,"p":-1,"lock":0,"mv":null},{"x":-12.0,"y":-19.0,"p":1,"lock":0,"mv":null},{"x":12.0,"y":-14.0,"p":-1,"lock":1,"mv":null}],"coils":[],"walls":[[-9.0,-8.9,1.3,19.9,3.0]],"target":{"x":39.9,"y":29.6,"r":3.4},"par":2,"tip":"잠긴 핀은 극성을 바꿀 수 없습니다"},
{"no":18,"name":"게이트","pins":[{"x":-12.0,"y":-19.0,"p":1,"lock":0,"mv":null},{"x":12.0,"y":-19.0,"p":1,"lock":0,"mv":null},{"x":-23.0,"y":26.0,"p":1,"lock":1,"mv":null}],"coils":[],"walls":[[-7.2,-16.5,7.2,12.2,3.0]],"target":{"x":39.1,"y":17.4,"r":3.4},"par":2,"tip":"잠긴 핀은 극성을 바꿀 수 없습니다"},
{"no":19,"name":"핀 사이","pins":[{"x":-12.0,"y":-19.0,"p":1,"lock":0,"mv":null},{"x":12.0,"y":-24.0,"p":-1,"lock":1,"mv":null},{"x":34.0,"y":-4.0,"p":1,"lock":0,"mv":null}],"coils":[],"walls":[[-4.5,-12.6,11.8,13.0,3.0]],"target":{"x":37.1,"y":13.5,"r":3.4},"par":2,"tip":"잠긴 핀은 극성을 바꿀 수 없습니다"},
{"no":20,"name":"더블 바운스","pins":[{"x":0.0,"y":11.0,"p":-1,"lock":0,"mv":null},{"x":-34.0,"y":26.0,"p":1,"lock":1,"mv":null},{"x":34.0,"y":21.0,"p":1,"lock":0,"mv":null}],"coils":[],"walls":[[-7.2,-17.0,7.2,5.3,3.0]],"target":{"x":39.3,"y":10.7,"r":3.4},"par":2,"tip":"잠긴 핀은 극성을 바꿀 수 없습니다"},
{"no":21,"name":"반발 코일","pins":[{"x":-23.0,"y":-19.0,"p":-1,"lock":0,"mv":null},{"x":23.0,"y":-14.0,"p":1,"lock":0,"mv":null},{"x":-23.0,"y":41.0,"p":1,"lock":0,"mv":null}],"coils":[[10.3,-27.9]],"walls":[],"target":{"x":-14.5,"y":62.3,"r":3.3},"par":2,"tip":"코일은 극성과 상관없이 밀어냅니다"},
{"no":22,"name":"코일 회랑","pins":[{"x":-12.0,"y":26.0,"p":-1,"lock":0,"mv":null},{"x":12.0,"y":26.0,"p":-1,"lock":0,"mv":null},{"x":-23.0,"y":-34.0,"p":1,"lock":0,"mv":null}],"coils":[[-13.7,-19.7]],"walls":[],"target":{"x":-3.2,"y":52.7,"r":3.3},"par":2,"tip":"코일은 극성과 상관없이 밀어냅니다"},
{"no":23,"name":"자석 미로","pins":[{"x":0.0,"y":-4.0,"p":-1,"lock":0,"mv":null},{"x":-12.0,"y":-34.0,"p":1,"lock":0,"mv":null},{"x":12.0,"y":-34.0,"p":-1,"lock":0,"mv":null}],"coils":[[-11.5,-14.8]],"walls":[],"target":{"x":34.1,"y":-17.3,"r":3.3},"par":2,"tip":"코일은 극성과 상관없이 밀어냅니다"},
{"no":24,"name":"바깥 궤도","pins":[{"x":0.0,"y":11.0,"p":-1,"lock":0,"mv":null},{"x":-12.0,"y":-34.0,"p":1,"lock":0,"mv":null},{"x":12.0,"y":-39.0,"p":-1,"lock":0,"mv":null}],"coils":[[-7.3,-9.7]],"walls":[],"target":{"x":39.7,"y":27.7,"r":3.3},"par":2,"tip":"코일은 극성과 상관없이 밀어냅니다"},
{"no":25,"name":"삼각 구간","pins":[{"x":-34.0,"y":41.0,"p":-1,"lock":1,"mv":null},{"x":34.0,"y":36.0,"p":-1,"lock":0,"mv":null},{"x":-12.0,"y":-19.0,"p":1,"lock":0,"mv":null},{"x":12.0,"y":-24.0,"p":1,"lock":0,"mv":null}],"coils":[[-11.0,-0.8]],"walls":[],"target":{"x":14.4,"y":59.6,"r":3.2},"par":2,"tip":"코일은 극성과 상관없이 밀어냅니다"},
{"no":26,"name":"이동 자석","pins":[{"x":-34.0,"y":11.0,"p":-1,"lock":1,"mv":null},{"x":34.0,"y":6.0,"p":-1,"lock":0,"mv":null},{"x":-23.0,"y":-34.0,"p":-1,"lock":0,"mv":null},{"x":23.0,"y":-34.0,"p":1,"lock":0,"mv":null}],"coils":[[-9.8,-18.9]],"walls":[],"target":{"x":15.4,"y":59.6,"r":3.2},"par":2,"tip":"코일은 극성과 상관없이 밀어냅니다"},
{"no":27,"name":"흔들리는 핀","pins":[{"x":-12.0,"y":-4.0,"p":1,"lock":0,"mv":null},{"x":12.0,"y":-4.0,"p":1,"lock":0,"mv":null},{"x":-23.0,"y":-34.0,"p":-1,"lock":0,"mv":null},{"x":23.0,"y":-34.0,"p":-1,"lock":1,"mv":null}],"coils":[[14.8,-22.1]],"walls":[],"target":{"x":-14.0,"y":60.2,"r":3.2},"par":2,"tip":"코일은 극성과 상관없이 밀어냅니다"},
{"no":28,"name":"타이밍","pins":[{"x":-12.0,"y":-4.0,"p":1,"lock":0,"mv":null},{"x":12.0,"y":-9.0,"p":1,"lock":0,"mv":null},{"x":-23.0,"y":-34.0,"p":-1,"lock":0,"mv":null},{"x":23.0,"y":-34.0,"p":-1,"lock":0,"mv":null}],"coils":[],"walls":[[-7.8,-6.1,6.5,23.4,3.0]],"target":{"x":39.5,"y":33.4,"r":3.1},"par":3,"tip":"벽에 튕겨 각도를 바꿀 수 있어요"},
{"no":29,"name":"이중 이동","pins":[{"x":-12.0,"y":11.0,"p":-1,"lock":0,"mv":null},{"x":12.0,"y":11.0,"p":-1,"lock":0,"mv":null},{"x":-12.0,"y":-34.0,"p":-1,"lock":0,"mv":null},{"x":12.0,"y":-34.0,"p":1,"lock":0,"mv":null}],"coils":[],"walls":[[10.5,-35.5,20.6,-2.3,3.0]],"target":{"x":-37.2,"y":23.4,"r":3.1},"par":3,"tip":"벽에 튕겨 각도를 바꿀 수 있어요"},
{"no":30,"name":"협곡","pins":[{"x":-12.0,"y":-19.0,"p":-1,"lock":0,"mv":null},{"x":12.0,"y":-19.0,"p":-1,"lock":0,"mv":null},{"x":-23.0,"y":11.0,"p":-1,"lock":0,"mv":null},{"x":23.0,"y":6.0,"p":-1,"lock":0,"mv":null}],"coils":[],"walls":[[-7.9,-19.9,7.9,11.5,3.0]],"target":{"x":10.9,"y":20.7,"r":3.1},"par":3,"tip":"벽에 튕겨 각도를 바꿀 수 있어요"},
{"no":31,"name":"반발 벽","pins":[{"x":-23.0,"y":-34.0,"p":1,"lock":1,"mv":null},{"x":23.0,"y":-34.0,"p":1,"lock":0,"mv":null},{"x":-23.0,"y":-4.0,"p":1,"lock":0,"mv":[1,0,9.0,0.16,3.33]},{"x":23.0,"y":-9.0,"p":1,"lock":0,"mv":null}],"coils":[],"walls":[[7.4,-12.4,-3.2,11.7,3.0]],"target":{"x":-36.2,"y":30.9,"r":3.0},"par":3,"tip":"움직이는 핀의 타이밍을 노려 보세요"},
{"no":32,"name":"나선","pins":[{"x":-23.0,"y":-19.0,"p":1,"lock":0,"mv":null},{"x":23.0,"y":-14.0,"p":1,"lock":0,"mv":[1,0,9.0,0.16,3.8]},{"x":-23.0,"y":26.0,"p":1,"lock":0,"mv":null},{"x":23.0,"y":31.0,"p":1,"lock":1,"mv":null}],"coils":[],"walls":[[11.6,0.6,10.8,27.8,3.0]],"target":{"x":-18.4,"y":63.7,"r":3.0},"par":3,"tip":"움직이는 핀의 타이밍을 노려 보세요"},
{"no":33,"name":"잠금 장치","pins":[{"x":-12.0,"y":-4.0,"p":1,"lock":0,"mv":[1,0,9.0,0.16,5.69]},{"x":12.0,"y":-9.0,"p":1,"lock":0,"mv":null},{"x":-23.0,"y":11.0,"p":-1,"lock":1,"mv":null},{"x":23.0,"y":6.0,"p":-1,"lock":0,"mv":null}],"coils":[],"walls":[[-6.8,-16.2,10.1,9.8,3.0]],"target":{"x":29.2,"y":-16.6,"r":3.0},"par":3,"tip":"움직이는 핀의 타이밍을 노려 보세요"},
{"no":34,"name":"미로와 코일","pins":[{"x":-23.0,"y":-34.0,"p":-1,"lock":1,"mv":null},{"x":23.0,"y":-29.0,"p":1,"lock":0,"mv":null},{"x":-12.0,"y":-4.0,"p":-1,"lock":0,"mv":null},{"x":12.0,"y":-4.0,"p":1,"lock":0,"mv":null}],"coils":[[12.2,-36.5]],"walls":[[-11.7,-25.7,7.4,-3.0,3.0]],"target":{"x":39.4,"y":12.3,"r":2.9},"par":3,"tip":"코일은 극성과 상관없이 밀어냅니다"},
{"no":35,"name":"정밀 스냅","pins":[{"x":-12.0,"y":41.0,"p":1,"lock":1,"mv":null},{"x":12.0,"y":41.0,"p":-1,"lock":0,"mv":null},{"x":-23.0,"y":-4.0,"p":-1,"lock":0,"mv":null},{"x":23.0,"y":-4.0,"p":1,"lock":0,"mv":null}],"coils":[[-13.4,-19.4]],"walls":[[13.8,36.4,-16.5,35.2,3.0]],"target":{"x":6.9,"y":-16.7,"r":2.9},"par":3,"tip":"코일은 극성과 상관없이 밀어냅니다"},
{"no":36,"name":"좁은 틈","pins":[{"x":-23.0,"y":11.0,"p":-1,"lock":0,"mv":null},{"x":23.0,"y":11.0,"p":-1,"lock":0,"mv":null},{"x":-12.0,"y":41.0,"p":-1,"lock":0,"mv":null},{"x":12.0,"y":41.0,"p":1,"lock":1,"mv":null}],"coils":[[-10.6,-11.1]],"walls":[[8.0,-17.1,-5.1,15.2,3.0]],"target":{"x":17.5,"y":-15.0,"r":2.9},"par":3,"tip":"코일은 극성과 상관없이 밀어냅니다"},
{"no":37,"name":"다중 코일","pins":[{"x":-23.0,"y":26.0,"p":-1,"lock":0,"mv":null},{"x":23.0,"y":21.0,"p":1,"lock":1,"mv":null},{"x":-34.0,"y":-19.0,"p":1,"lock":0,"mv":null},{"x":34.0,"y":-19.0,"p":-1,"lock":0,"mv":null},{"x":-12.0,"y":41.0,"p":-1,"lock":0,"mv":[1,0,9.0,0.2,4.74]}],"coils":[[12.6,-11.1]],"walls":[[-5.7,-13.3,3.6,11.8,3.0]],"target":{"x":38.6,"y":18.6,"r":2.8},"par":3,"tip":"움직이는 핀의 타이밍을 노려 보세요"},
{"no":38,"name":"최종 게이트","pins":[{"x":0.0,"y":11.0,"p":-1,"lock":0,"mv":null},{"x":-23.0,"y":41.0,"p":-1,"lock":0,"mv":null},{"x":23.0,"y":36.0,"p":1,"lock":0,"mv":null},{"x":-34.0,"y":-4.0,"p":1,"lock":1,"mv":null},{"x":34.0,"y":-4.0,"p":-1,"lock":0,"mv":[1,0,9.0,0.24,3.02]}],"coils":[[11.2,-19.4]],"walls":[[-9.6,-16.1,4.9,13.2,3.0]],"target":{"x":32.2,"y":42.6,"r":2.8},"par":3,"tip":"움직이는 핀의 타이밍을 노려 보세요"},
{"no":39,"name":"자력 폭풍","pins":[{"x":0.0,"y":11.0,"p":-1,"lock":0,"mv":null},{"x":-12.0,"y":-19.0,"p":-1,"lock":0,"mv":null},{"x":12.0,"y":-19.0,"p":-1,"lock":0,"mv":null},{"x":-23.0,"y":-4.0,"p":-1,"lock":0,"mv":[1,0,9.0,0.2,3.62]},{"x":23.0,"y":-4.0,"p":-1,"lock":1,"mv":null}],"coils":[[13.8,-33.7],[-10.6,-34.4]],"walls":[[-11.1,14.4,12.2,-2.4,3.0]],"target":{"x":-27.5,"y":-17.2,"r":2.7},"par":4,"tip":"움직이는 핀의 타이밍을 노려 보세요"},
{"no":40,"name":"마스터 스냅","pins":[{"x":-23.0,"y":-4.0,"p":1,"lock":0,"mv":null},{"x":23.0,"y":-4.0,"p":1,"lock":0,"mv":null},{"x":-23.0,"y":26.0,"p":-1,"lock":0,"mv":[1,0,9.0,0.2,2.27]},{"x":23.0,"y":31.0,"p":-1,"lock":1,"mv":null},{"x":12.0,"y":-24.0,"p":-1,"lock":0,"mv":null}],"coils":[[-14.0,-37.7],[-11.0,-29.0]],"walls":[[-16.5,31.4,7.5,9.9,3.0]],"target":{"x":40.0,"y":-1.5,"r":2.7},"par":4,"tip":"움직이는 핀의 타이밍을 노려 보세요"}
];
/* @STAGES:END@ */

/* ---------------------------------------------------------------------
   무한 챌린지 생성기 — mulberry32 + 결정적 배치
   --------------------------------------------------------------------- */
var SLOTS = [
  [-33, -34], [-33, -14], [-33, 6], [-33, 26],
  [-22, -44], [-22, -24], [-22, -4], [-22, 16], [-22, 36],
  [-11, -34], [-11, -14], [-11, 6], [-11, 26], [-11, 46],
  [0, -44], [0, -24], [0, -4], [0, 16], [0, 36], [0, 56],
  [11, -34], [11, -14], [11, 6], [11, 26], [11, 46],
  [22, -44], [22, -24], [22, -4], [22, 16], [22, 36],
  [33, -34], [33, -14], [33, 6], [33, 26]
];

var ENDLESS_NAMES = ['자력 회랑', '핀 사이', 'S자 커브', '바운스 존', '코일 구역',
  '자석 미로', '협곡', '자력 폭풍'];

function mulberry32(seed) {
  var a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
    t = (t ^ (t + Math.imul(t ^ (t >>> 7), t | 61))) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------------------------------------------------------------
   스테이지 빌드
   --------------------------------------------------------------------- */
function build(row) {
  var pins = [];
  for (var i = 0; i < row.pins.length; i++) {
    var p = row.pins[i];
    pins.push({
      i: i,
      x: p.x, y: p.y, p: p.p,
      lock: !!p.lock,
      mv: p.mv ? {ax: p.mv[0], ay: p.mv[1], amp: p.mv[2], freq: p.mv[3], ph: p.mv[4]} : null
    });
  }
  return {
    no: row.no,
    name: row.name,
    pins: pins,
    coils: (row.coils || []).map(function (c) { return {x: c[0], y: c[1]}; }),
    walls: (row.walls || []).map(function (w) { return w.slice(0); }),
    target: {x: row.target.x, y: row.target.y, r: row.target.r},
    par: row.par || 1,
    tip: row.tip || '',
    init: row.pins.map(function (p) { return p.p; })
  };
}

function stageRow(no) {
  return STAGES[no - 1];
}

function buildStage(no) {
  var row = stageRow(no);
  return row ? build(row) : null;
}

/* ---------------------------------------------------------------------
   물리 — 파이썬 engine.simulate() 와 동일한 연산 순서
   --------------------------------------------------------------------- */
function pinPos(pin, t) {
  var mv = pin.mv;
  if (!mv) return [pin.x, pin.y];
  var s = Math.sin(TAU * mv.freq * t + mv.ph) * mv.amp;
  return [pin.x + mv.ax * s, pin.y + mv.ay * s];
}

function simulate(stage, pol, t0, opt) {
  opt = opt || {};
  var T = TUNING;
  var dt = T.DT;
  var x = T.PAD[0], y = T.PAD[1];
  var vx = 0, vy = T.LAUNCH_V;
  var path = [[x, y]], times = [0];
  var t = 0;
  var n = Math.round(T.LIFE / dt);
  var event = 'time', evIndex = n, bounces = 0;
  var tg = stage.target, R = T.R, CR = T.CORE_R;
  var pins = stage.pins, coils = stage.coils, walls = stage.walls;
  var every = opt.sample || 1;
  for (var i = 1; i <= n; i++) {
    var ax = 0, ay = 0;
    for (var j = 0; j < pins.length; j++) {
      var pin = pins[j];
      var pp = pinPos(pin, t0 + t);
      var px = pp[0], py = pp[1];
      var dx = x - px, dy = y - py;
      var r = Math.sqrt(dx * dx + dy * dy);
      if (r > R) continue;
      if (r < CR) {
        if (pol[j] < 0) { event = 'capture'; evIndex = i; break; }
        var nx = r > 1e-9 ? dx / r : 1, ny = r > 1e-9 ? dy / r : 0;
        var vr = vx * nx + vy * ny;
        if (vr < 0) {
          vx -= (1 + T.BOUNCE) * vr * nx;
          vy -= (1 + T.BOUNCE) * vr * ny;
        }
        x = px + nx * CR;
        y = py + ny * CR;
        continue;
      }
      var fall = (R - r) / (R - CR);
      var f = T.K_PIN * fall * fall * (pol[j] < 0 ? 1 : -1);
      ax += f * (px - x) / r;
      ay += f * (py - y) / r;
    }
    if (event === 'capture') break;
    for (var c = 0; c < coils.length; c++) {
      var co = coils[c];
      var cdx = x - co.x, cdy = y - co.y;
      var cdr = Math.sqrt(cdx * cdx + cdy * cdy);
      if (cdr > T.COIL_R) continue;
      if (cdr < CR) {
        var cnx = cdr > 1e-9 ? cdx / cdr : 1, cny = cdr > 1e-9 ? cdy / cdr : 0;
        var cvr = vx * cnx + vy * cny;
        if (cvr < 0) {
          vx -= (1 + T.BOUNCE) * cvr * cnx;
          vy -= (1 + T.BOUNCE) * cvr * cny;
        }
        x = co.x + cnx * CR;
        y = co.y + cny * CR;
        continue;
      }
      var cfall = (T.COIL_R - cdr) / (T.COIL_R - CR);
      var cf = T.K_COIL * cfall * cfall;
      ax += cf * (cdx / cdr);
      ay += cf * (cdy / cdr);
    }
    ax -= T.DRAG * vx;
    ay -= T.DRAG * vy;
    vx += ax * dt;
    vy += ay * dt;
    x += vx * dt;
    y += vy * dt;
    t += dt;
    var cr = T.CORE_RADIUS;
    for (var w = 0; w < walls.length; w++) {
      var wl = walls[w];
      var wax = wl[0], way = wl[1], wbx = wl[2], wby = wl[3];
      var wth = wl.length > 4 ? wl[4] : 3.0;
      var wdx = wbx - wax, wdy = wby - way;
      var wl2 = wdx * wdx + wdy * wdy;
      if (wl2 < 1e-12) continue;
      var tpar = ((x - wax) * wdx + (y - way) * wdy) / wl2;
      if (tpar < 0) tpar = 0; else if (tpar > 1) tpar = 1;
      var cx2 = wax + tpar * wdx, cy2 = way + tpar * wdy;
      var ddx = x - cx2, ddy = y - cy2;
      var dd = Math.sqrt(ddx * ddx + ddy * ddy);
      var reach = wth * 0.5 + cr;
      if (dd < reach && dd > 1e-9) {
        var nx2 = ddx / dd, ny2 = ddy / dd;
        x = cx2 + nx2 * reach;
        y = cy2 + ny2 * reach;
        var vr2 = vx * nx2 + vy * ny2;
        if (vr2 < 0) {
          vx -= (1 + T.BOUNCE) * vr2 * nx2;
          vy -= (1 + T.BOUNCE) * vr2 * ny2;
          bounces++;
        }
      }
    }
    if (i % every === 0) { path.push([x, y]); times.push(t); }
    var tdx = x - tg.x, tdy = y - tg.y;
    if (Math.sqrt(tdx * tdx + tdy * tdy) < tg.r) {
      event = 'hit'; evIndex = i;
      path.push([x, y]); times.push(t);
      break;
    }
    if (Math.abs(x) > T.W / 2 + 2 || y > T.H / 2 + 2 || y < -T.H / 2 - 2) {
      event = 'escape'; evIndex = i;
      path.push([x, y]); times.push(t);
      break;
    }
  }
  return {path: path, times: times, event: event, t: t, index: evIndex,
          bounces: bounces};
}

function closest(path, x, y) {
  var best = 1e9;
  for (var i = 0; i < path.length; i++) {
    var dx = path[i][0] - x, dy = path[i][1] - y;
    var d = dx * dx + dy * dy;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/* 미리보기: 지금 상태로 발사하면 어디로 가는가 */
function predict(stage, pol, t0) {
  var r = simulate(stage, pol, t0 || 0, {sample: TUNING.PREVIEW_EVERY});
  r.willHit = r.event === 'hit';
  return r;
}

function flippable(stage) {
  var out = [];
  for (var i = 0; i < stage.pins.length; i++) if (!stage.pins[i].lock) out.push(i);
  return out;
}

/* 별점: par(최소 조작) 이내 3성, +2 이내 2성, 그 외 1성 */
function starsFor(par, toggles) {
  if (toggles <= par) return 3;
  if (toggles <= par + 2) return 2;
  return 1;
}

/* ---------------------------------------------------------------------
   무한 챌린지 생성기
   --------------------------------------------------------------------- */
function genOnce(level, seed) {
  var lv = Math.max(1, level);
  var rng = mulberry32((seed * 2654435761 + lv * 40503) >>> 0);
  var pinCount = Math.min(6, 2 + Math.floor((lv - 1) / 3));
  var coilsOn = lv >= 12 ? 1 : 0;
  var moving = lv >= 16 ? 1 : 0;
  var radius = Math.max(2.6, 4.2 - lv * 0.06);
  var pool = [];
  for (var si = 0; si < SLOTS.length; si++) {
    if (SLOTS[si][1] >= -24) pool.push(SLOTS[si]);
  }
  for (var i = pool.length - 1; i > 0; i--) {
    var j = Math.floor(rng() * (i + 1));
    var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
  }
  var pins = [];
  for (var k = 0; k < pool.length && pins.length < pinCount; k++) {
    var sl = pool[k];
    var ok = true;
    for (var q = 0; q < pins.length; q++) {
      var ddx = pins[q].x - sl[0], ddy = pins[q].y - sl[1];
      if (Math.sqrt(ddx * ddx + ddy * ddy) < 20) { ok = false; break; }
    }
    if (!ok) continue;
    pins.push({x: sl[0], y: sl[1], p: rng() < 0.5 ? -1 : 1, lock: 0, mv: null});
  }
  if (pins.length < 2) return null;
  if (moving) {
    var mi = Math.floor(rng() * pins.length);
    pins[mi].mv = {ax: 1, ay: 0, amp: 10, freq: 0.18 + rng() * 0.1, ph: rng() * TAU};
  }
  var coilPts = [];
  if (coilsOn) {
    coilPts.push({x: rng() < 0.5 ? -14 : 14, y: 26 + Math.floor(rng() * 3) * 10});
  }
  var sol = pins.map(function () { return rng() < 0.5 ? -1 : 1; });
  for (var a0 = 0; a0 < pins.length; a0++) pins[a0].p = sol[a0];
  var stage = {
    no: 0, name: ENDLESS_NAMES[lv % ENDLESS_NAMES.length],
    pins: pins, coils: coilPts, walls: [],
    target: {x: 0, y: 99, r: 0.5},
    par: 1, tip: '', init: sol.slice(0)
  };
  var res = simulate(stage, sol, 0, {sample: 4});
  if (res.event === 'hit' || res.event === 'capture' || res.path.length <= 40) return null;
  var anchor = [rng() * 66 - 33, rng() * 76 - 32];
  var best = -1, bd = 1e18;
  for (var pi = 2; pi < res.path.length - 3; pi++) {
    var pt = res.path[pi];
    if (Math.abs(pt[0]) > TUNING.W / 2 - 7 || Math.abs(pt[1]) > TUNING.H / 2 - 7) continue;
    if (pt[1] < TUNING.PAD[1] + 60) continue;
    var dx2 = pt[0] - anchor[0], dy2 = pt[1] - anchor[1];
    var dd = dx2 * dx2 + dy2 * dy2;
    if (dd < bd) { bd = dd; best = pi; }
  }
  if (best < 0) return null;
  stage.target = {x: res.path[best][0], y: res.path[best][1], r: radius + 0.6};
  /* 초기 상태: 해답에서 1~2개 뒤집되, 절대 이미 맞지 않게 */
  var baseFlips = lv >= 8 ? 2 : 1;
  if (baseFlips > pins.length) baseFlips = pins.length;
  for (var attempt = 0; attempt < 12; attempt++) {
    var flips = attempt < 9 ? baseFlips : Math.min(pins.length, baseFlips + 1);
    var order = pins.map(function (_, i2) { return i2; });
    for (var z = order.length - 1; z > 0; z--) {
      var zz = Math.floor(rng() * (z + 1));
      var t2 = order[z]; order[z] = order[zz]; order[zz] = t2;
    }
    var init = sol.slice(0);
    for (var f = 0; f < flips; f++) init[order[f]] = -init[order[f]];
    for (var q2 = 0; q2 < pins.length; q2++) pins[q2].p = init[q2];
    if (simulate(stage, init, 0, {sample: 4}).event !== 'hit') {
      stage.init = init.slice(0);
      stage.par = flips;
      stage.sol = sol.slice(0);
      return stage;
    }
  }
  return null;
}

/* 안전망 — 고정 배치에서 경로를 계산해 항상 풀 수 있는 퍼즐을 만든다 */
function genFallback() {
  var pins = [{x: 16, y: 4, p: 1, lock: 0, mv: null}, {x: -20, y: -6, p: 1, lock: 0, mv: null}];
  var sol = [1, 1];
  var stage = {
    no: 0, name: ENDLESS_NAMES[0], pins: pins, coils: [], walls: [],
    target: {x: 0, y: 99, r: 0.5}, par: 1, tip: '', init: sol.slice(0)
  };
  var res = simulate(stage, sol, 0, {sample: 4});
  var best = -1, bd = 1e18;
  for (var i = 2; i < res.path.length - 3; i++) {
    var pt = res.path[i];
    if (Math.abs(pt[0]) > TUNING.W / 2 - 8 || Math.abs(pt[1]) > TUNING.H / 2 - 8) continue;
    if (pt[1] < TUNING.PAD[1] + 60) continue;
    var dd = (pt[0] + 16) * (pt[0] + 16) + (pt[1] - 32) * (pt[1] - 32);
    if (dd < bd) { bd = dd; best = i; }
  }
  if (best < 0) best = Math.floor(res.path.length * 0.6);
  stage.target = {x: res.path[best][0], y: res.path[best][1], r: 4.6};
  stage.init = [-1, -1];
  stage.pins[0].p = -1;
  stage.pins[1].p = -1;
  stage.sol = sol.slice(0);
  stage.par = 2;
  return stage;
}

function genEndless(level, seed) {
  for (var n = 0; n < 12; n++) {
    var g = genOnce(level, (seed + n * 7919) >>> 0);
    if (g) return g;
  }
  return genFallback();
}

/* ---------------------------------------------------------------------
   자체 점검 (브라우저/검증기에서 호출)
   --------------------------------------------------------------------- */
function selfTest() {
  var out = [];
  function add(name, ok, detail) { out.push({name: name, ok: !!ok, detail: detail || ''}); }

  add('스테이지 40개', STAGES.length === 40, String(STAGES.length));

  var dummy = {
    no: 0, name: 't', pins: [], coils: [], walls: [],
    target: {x: 0, y: 99, r: 0.5}, par: 1, tip: '', init: []
  };
  var straight = simulate(dummy, [], 0, {sample: 1});
  add('핀 없음 → 직선 상승', Math.abs(straight.path[6][0]) < 1e-9 &&
      straight.path[6][1] > straight.path[3][1], 'x=' + straight.path[6][0].toFixed(6));
  add('핀 없음 → 위쪽으로 보드 이탈', straight.event === 'escape' || straight.event === 'time',
      straight.event);

  /* S극(당김) 핀은 코어를 끌어당긴다 */
  var attract = {
    no: 0, name: 'a', pins: [{i: 0, x: 12, y: 0, p: -1, lock: true, mv: null}],
    coils: [], walls: [], target: {x: 0, y: 99, r: 0.5}, par: 1, tip: '', init: [-1]
  };
  var ra = simulate(attract, [-1], 0, {sample: 2});
  var lastA = ra.path[ra.path.length - 1];
  add('S극 핀 → 오른쪽으로 휜다', lastA[0] > 3 || ra.event === 'capture', 'x=' + lastA[0].toFixed(2));

  /* N극(척력) 핀은 반대로 민다 */
  var repel = JSON.parse(JSON.stringify(attract));
  repel.pins[0].p = 1;
  var rr = simulate(repel, [1], 0, {sample: 2});
  var lastR = rr.path[rr.path.length - 1];
  add('N극 핀 → 반대로 휜다', lastR[0] < lastA[0] - 1, 'x=' + lastR[0].toFixed(2));

  /* 목표 스냅 */
  var snapStage = JSON.parse(JSON.stringify(dummy));
  snapStage.target = {x: 0, y: -20, r: 3};
  var rs = simulate(snapStage, [], 0, {sample: 1});
  add('목표 원에 닿으면 hit', rs.event === 'hit', rs.event);

  /* 달라붙음 */
  var cap = JSON.parse(JSON.stringify(dummy));
  cap.pins = [{i: 0, x: 0, y: -20, p: -1, lock: true, mv: null}];
  cap.target = {x: 0, y: 99, r: 0.5};
  var rc = simulate(cap, [-1], 0, {sample: 1});
  add('끌려붙으면 capture', rc.event === 'capture', rc.event);

  /* 벽 반사 */
  var wallStage = JSON.parse(JSON.stringify(dummy));
  wallStage.walls = [[-20, -30, 20, -10]];
  wallStage.target = {x: 0, y: 99, r: 0.5};
  var rw = simulate(wallStage, [], 0, {sample: 1});
  add('벽에 부딪히면 반사', rw.bounces > 0 && rw.path[rw.path.length - 1][1] < -10,
      'bounces=' + rw.bounces);

  /* 이동 핀은 시간에 따라 움직인다 */
  var mp = pinPos({x: 0, y: 0, mv: {ax: 1, ay: 0, amp: 10, freq: 0.5, ph: 0}}, 0.5);
  add('이동 핀 위치 변화', Math.abs(mp[0] - 10) < 1e-6, 'x=' + mp[0].toFixed(3));

  /* 별점 */
  add('별점 계산', starsFor(2, 2) === 3 && starsFor(2, 3) === 2 && starsFor(2, 5) === 1,
      [starsFor(2, 2), starsFor(2, 3), starsFor(2, 5)].join('/'));

  /* 스테이지 데이터 기본 무결성 */
  var bad = STAGES.filter(function (r) {
    return !r || !r.pins || !r.pins.length || !r.target || r.par < 1;
  });
  add('모든 스테이지 필수 필드', bad.length === 0, bad.length + '건');

  /* 무한 생성기 결정성 */
  var g1 = genEndless(4, 1234), g2 = genEndless(4, 1234);
  add('무한 생성기 결정적', JSON.stringify(g1.pins) === JSON.stringify(g2.pins) &&
      g1.target.x === g2.target.x, 'pins=' + g1.pins.length);

  var g3 = genEndless(9, 99);
  add('무한 생성기 목표 존재', !!g3.target && Math.abs(g3.target.y) < 80, 'y=' + g3.target.y.toFixed(1));

  return out;
}

root.MagnetCore = {
  TUNING: TUNING,
  STAGES: STAGES,
  build: build,
  buildStage: buildStage,
  stageRow: stageRow,
  simulate: simulate,
  predict: predict,
  pinPos: pinPos,
  closest: closest,
  flippable: flippable,
  starsFor: starsFor,
  genEndless: genEndless,
  mulberry32: mulberry32,
  selfTest: selfTest,
  TAU: TAU
};

})(typeof window !== 'undefined' ? window : this);
