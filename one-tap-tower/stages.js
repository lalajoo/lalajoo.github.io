/* ==========================================================================
   하늘 높이 원탭 타워 · ONE-TAP TOWER
   stages.js — 목표 챌린지 30 스테이지
   floors  : 클리어에 필요한 층수
   combo   : 클리어에 필요한 최대 연속 PERFECT 수 (0 = 조건 없음)
   width   : 시작 블록 폭
   speed   : 기본 이동 속도 배율
   tolerance: PERFECT 판정 배율 (1.0 = 표준, 높을수록 관대)
   wind    : 좌우로 부는 바람의 세기(디자인 단위), windPeriod = 한 주기(초)
   ========================================================================== */
(function (global) {
  'use strict';

  var STAGES = [
    { n: 1, name: '첫 계단', floors: 5, combo: 0, width: 236, speed: 0.70, tolerance: 1.30, wind: 0, windPeriod: 8.0, hint: '블록이 아래층 위에 올 때 가볍게 탭!' },
    { n: 2, name: '구름 발판', floors: 5, combo: 0, width: 232, speed: 0.74, tolerance: 1.28, wind: 0, windPeriod: 8.0, hint: '천천히 움직여요. 가운데만 노리면 돼요.' },
    { n: 3, name: '산들바람', floors: 6, combo: 0, width: 228, speed: 0.78, tolerance: 1.26, wind: 0, windPeriod: 8.0, hint: '여섯 층이면 클리어! 서두르지 않아도 돼요.' },
    { n: 4, name: '첫 콤보', floors: 6, combo: 1, width: 224, speed: 0.82, tolerance: 1.24, wind: 0, windPeriod: 8.0, hint: '한 번만 PERFECT! 금빛 순간을 노려 보세요.' },
    { n: 5, name: '일곱 계단', floors: 7, combo: 1, width: 220, speed: 0.86, tolerance: 1.22, wind: 0, windPeriod: 8.0, hint: 'PERFECT는 블록을 깎지 않아요. 폭을 지켜요.' },
    { n: 6, name: '하늘 계단', floors: 8, combo: 2, width: 216, speed: 0.92, tolerance: 1.20, wind: 0, windPeriod: 8.0, hint: '2연속 PERFECT면 콤보 배지가 빛나요.' },
    { n: 7, name: '노을 오르기', floors: 8, combo: 2, width: 212, speed: 0.98, tolerance: 1.18, wind: 0, windPeriod: 8.0, hint: '11층부터 노을! 목표는 그 전에 끝나요.' },
    { n: 8, name: '바람길', floors: 9, combo: 2, width: 208, speed: 1.02, tolerance: 1.16, wind: 6, windPeriod: 7.6, hint: '바람이 블록을 살짝 밀어요. 흐름을 읽어요.' },
    { n: 9, name: '구름 다리', floors: 10, combo: 3, width: 204, speed: 1.08, tolerance: 1.14, wind: 0, windPeriod: 8.0, hint: '10층까지! 이제 진짜 하늘 높이예요.' },
    { n: 10, name: '무지개 층', floors: 10, combo: 3, width: 200, speed: 1.12, tolerance: 1.12, wind: 0, windPeriod: 8.0, hint: '콤보 3을 노려 별 3개에 도전!' },
    { n: 11, name: '노을 블록', floors: 11, combo: 3, width: 196, speed: 1.18, tolerance: 1.10, wind: 0, windPeriod: 8.0, hint: '노을 구간 진입. 색이 바뀌는 걸 즐겨요.' },
    { n: 12, name: '별의 시작', floors: 12, combo: 4, width: 192, speed: 1.22, tolerance: 1.08, wind: 0, windPeriod: 7.8, hint: '조금 빨라졌어요. 손가락을 가볍게!' },
    { n: 13, name: '반짝 콤보', floors: 12, combo: 4, width: 188, speed: 1.26, tolerance: 1.06, wind: 5, windPeriod: 7.4, hint: '4연속 PERFECT로 블록을 넓혀요.' },
    { n: 14, name: '바람의 계단', floors: 13, combo: 4, width: 184, speed: 1.30, tolerance: 1.04, wind: 8, windPeriod: 7.0, hint: '바람이 방향을 바꿔요. 되돌아올 때를 노려요.' },
    { n: 15, name: '밤하늘 오르기', floors: 14, combo: 5, width: 180, speed: 1.36, tolerance: 1.02, wind: 0, windPeriod: 7.6, hint: '14층이면 밤하늘 한가운데!' },
    { n: 16, name: '달빛 블록', floors: 15, combo: 5, width: 176, speed: 1.42, tolerance: 1.00, wind: 0, windPeriod: 7.6, hint: '달빛 아래에서 5콤보에 도전해요.' },
    { n: 17, name: '별빛 콤보', floors: 16, combo: 5, width: 172, speed: 1.48, tolerance: 0.98, wind: 0, windPeriod: 7.4, hint: '판정이 조금 엄격해졌어요. 중심을 봐요.' },
    { n: 18, name: '좁은 발판', floors: 16, combo: 6, width: 168, speed: 1.52, tolerance: 0.96, wind: 0, windPeriod: 7.4, hint: '시작 폭이 좁아요. 첫 층부터 신중하게.' },
    { n: 19, name: '은하수', floors: 18, combo: 6, width: 164, speed: 1.58, tolerance: 0.94, wind: 7, windPeriod: 6.8, hint: '은하수 바람을 타고 18층까지!' },
    { n: 20, name: '유성우', floors: 19, combo: 6, width: 160, speed: 1.64, tolerance: 0.92, wind: 9, windPeriod: 6.4, hint: '빠른 블록과 바람, 둘 다 이겨내요.' },
    { n: 21, name: '성운 넘기', floors: 20, combo: 7, width: 158, speed: 1.70, tolerance: 0.90, wind: 0, windPeriod: 6.8, hint: '20층 고지. 콤보 7이 열쇠예요.' },
    { n: 22, name: '행성 궤도', floors: 21, combo: 7, width: 156, speed: 1.74, tolerance: 0.88, wind: 8, windPeriod: 6.2, hint: '행성의 중력이 블록을 흔들어요.' },
    { n: 23, name: '우주 정거장', floors: 22, combo: 8, width: 154, speed: 1.80, tolerance: 0.86, wind: 0, windPeriod: 6.4, hint: '22층 정거장에 도킹! 침착하게.' },
    { n: 24, name: '별가루', floors: 23, combo: 8, width: 152, speed: 1.84, tolerance: 0.84, wind: 10, windPeriod: 6.0, hint: '별가루가 흩날려요. 흔들림을 예상해요.' },
    { n: 25, name: '은하 나선', floors: 24, combo: 8, width: 150, speed: 1.88, tolerance: 0.82, wind: 10, windPeriod: 5.8, hint: '나선을 따라 24층까지 올라요.' },
    { n: 26, name: '성단', floors: 25, combo: 9, width: 148, speed: 1.92, tolerance: 0.80, wind: 0, windPeriod: 6.0, hint: '성단의 중심, 25층! 콤보 9에 도전.' },
    { n: 27, name: '심우주', floors: 26, combo: 9, width: 146, speed: 1.96, tolerance: 0.78, wind: 12, windPeriod: 5.6, hint: '46층부터는 우주! 그 끝을 향해.' },
    { n: 28, name: '블랙홀 가장자리', floors: 28, combo: 10, width: 144, speed: 2.00, tolerance: 0.76, wind: 12, windPeriod: 5.2, hint: '강한 바람. 블록이 끝에 닿을 때 탭!' },
    { n: 29, name: '별의 끝', floors: 30, combo: 10, width: 142, speed: 2.05, tolerance: 0.74, wind: 14, windPeriod: 5.0, hint: '30층, 별의 끝. 콤보 10을 모아요.' },
    { n: 30, name: '하늘 높이', floors: 32, combo: 12, width: 140, speed: 2.10, tolerance: 0.72, wind: 15, windPeriod: 4.8, hint: '마지막! 32층과 콤보 12, 하늘 높이!' }
  ];

  global.TOWER_STAGES = STAGES;
})(typeof window !== 'undefined' ? window : this);
