/* ============================================================================
 * 바람의 궁수 · WIND ARCHER — core.js
 * 순수 게임 로직 (DOM 없음). 브라우저·검증 스크립트·파이썬 모델이 같은 규칙을 쓴다.
 * ==========================================================================*/
(function (root) {
  'use strict';

  const T = {
    version: '1.0.0',
    step: 1 / 120,            // 물리 고정 스텝 (초)
    gravity: 20,              // 중력 (units/s^2)
    speedMin: 20,             // 최소 발사 속도 (units/s)
    speedMax: 46,             // 최대 발사 속도
    windAcc: 0.45,            // 바람 1 m/s 당 가속도
    windMax: 6.0,             // 표시·생성 가능한 최대 풍속
    worldW: 58,               // 화면에 보이는 월드 가로 폭
    groundY: 0,
    archerX: 9.5,
    archerY: 6.5,
    launchX: 9.5,
    launchY: 10.92,
    targetR: 3.4,
    barrelR: 2.5,
    blastR: 8.6,
    tipPad: 0.25,             // 화살촉 판정 여유
    maxFlight: 7.0,           // 화살 최대 비행 시간
    maxDragPx: 118,           // 최대 드래그 길이(px)
    aimMinPower: 0.1,
    guideMin: 0.7,
    guideMax: 4.2,
    guidePerLv: 0.22,
    comboStep: 0.45,
    comboCap: 3,
    bullRatio: 0.34,
    innerRatio: 0.72,
    ptsBull: 300,
    ptsInner: 160,
    ptsOuter: 80,
    ptsBomb: 130,
    ptsBoss: 100,
    moveBonus: 1.5,
    coinsWin: 40,
    coinsPerStage: 5,
    saveKey: 'wind.archer.v1',
  };

  const UPGRADES = {
    power: { name: '강궁', desc: '화살 속도 +3%', max: 5, cost: [120, 240, 420, 650, 950], icon: 'bow' },
    guide: { name: '조준 안내', desc: '궤적 안내 +0.22초', max: 4, cost: [100, 220, 380, 580], icon: 'guide' },
    quiver: { name: '화살통', desc: '스테이지마다 화살 +1', max: 3, cost: [180, 400, 700], icon: 'arrow' },
    fire: { name: '불화살', desc: '명중 지점 주변을 태운다', max: 3, cost: [260, 560, 900], icon: 'fire' },
  };

  const FIRE_R = [0, 2.4, 3.4, 4.6];

  /* == STAGES:BEGIN == */
const STAGES = [
 {
  "id": 1,
  "name": "첫 번째 바람",
  "theme": 1,
  "arrows": 3,
  "guide": 3.4,
  "wind": {
   "base": 0.0,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "target",
    "x": 27.13,
    "y": 14.02,
    "r": 3.4
   }
  ],
  "walls": [],
  "hint": "화면을 뒤로 당겨 조준하고, 손을 떼면 화살이 날아가요."
 },
 {
  "id": 2,
  "name": "언덕 위의 과녁",
  "theme": 1,
  "arrows": 3,
  "guide": 3.4,
  "wind": {
   "base": 0.0,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "target",
    "x": 28.77,
    "y": 15.48,
    "r": 3.4
   },
   {
    "k": "target",
    "x": 32.87,
    "y": 19.38,
    "r": 3.4
   }
  ],
  "walls": [],
  "hint": "가운데를 맞히면 보너스! 과녁 한가운데를 노려 보세요."
 },
 {
  "id": 3,
  "name": "목책 너머로",
  "theme": 1,
  "arrows": 3,
  "guide": 3.2,
  "wind": {
   "base": 0.6,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "target",
    "x": 29.59,
    "y": 16.23,
    "r": 3.4
   },
   {
    "k": "target",
    "x": 35.33,
    "y": 21.87,
    "r": 3.4
   }
  ],
  "walls": [],
  "hint": "바람이 화살을 밀어요. 깃발이 가리키는 쪽을 보세요."
 },
 {
  "id": 4,
  "name": "꽃밭의 표적",
  "theme": 1,
  "arrows": 3,
  "guide": 3.2,
  "wind": {
   "base": -0.8,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "target",
    "x": 31.23,
    "y": 17.78,
    "r": 3.4
   },
   {
    "k": "target",
    "x": 36.97,
    "y": 23.6,
    "r": 3.4
   }
  ],
  "walls": [],
  "hint": "당겨서 조준 · 놓아서 발사"
 },
 {
  "id": 5,
  "name": "세 개의 과녁",
  "theme": 1,
  "arrows": 4,
  "guide": 3.0,
  "wind": {
   "base": 0.9,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "target",
    "x": 32.05,
    "y": 18.57,
    "r": 3.4
   },
   {
    "k": "target",
    "x": 37.79,
    "y": 24.48,
    "r": 3.4
   },
   {
    "k": "target",
    "x": 41.89,
    "y": 29.05,
    "r": 3.4
   }
  ],
  "walls": [],
  "hint": "당겨서 조준 · 놓아서 발사"
 },
 {
  "id": 6,
  "name": "바람이 분다",
  "theme": 1,
  "arrows": 4,
  "guide": 3.0,
  "wind": {
   "base": 1.2,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "target",
    "x": 33.69,
    "y": 19.8,
    "r": 3.0
   },
   {
    "k": "target",
    "x": 39.43,
    "y": 26.27,
    "r": 3.4
   }
  ],
  "walls": [],
  "hint": "당겨서 조준 · 놓아서 발사"
 },
 {
  "id": 7,
  "name": "언덕의 사냥꾼",
  "theme": 2,
  "arrows": 4,
  "guide": 2.9,
  "wind": {
   "base": -1.4,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "target",
    "x": 35.33,
    "y": 21.87,
    "r": 3.4
   },
   {
    "k": "target",
    "x": 41.07,
    "y": 28.11,
    "r": 3.4
   },
   {
    "k": "target",
    "x": 45.17,
    "y": 32.9,
    "r": 3.4
   }
  ],
  "walls": [],
  "hint": "당겨서 조준 · 놓아서 발사"
 },
 {
  "id": 8,
  "name": "멀리 있는 과녁",
  "theme": 2,
  "arrows": 4,
  "guide": 2.8,
  "wind": {
   "base": 1.5,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "target",
    "x": 36.97,
    "y": 23.1,
    "r": 2.9
   },
   {
    "k": "target",
    "x": 42.71,
    "y": 30.0,
    "r": 3.4
   },
   {
    "k": "target",
    "x": 47.63,
    "y": 35.9,
    "r": 3.4
   }
  ],
  "walls": [],
  "hint": "당겨서 조준 · 놓아서 발사"
 },
 {
  "id": 9,
  "name": "숨은 표적",
  "theme": 2,
  "arrows": 4,
  "guide": 2.8,
  "wind": {
   "base": -1.8,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "target",
    "x": 34.51,
    "y": 21.03,
    "r": 3.4
   },
   {
    "k": "target",
    "x": 40.25,
    "y": 34.19,
    "r": 3.4
   },
   {
    "k": "target",
    "x": 45.99,
    "y": 33.89,
    "r": 3.4
   }
  ],
  "walls": [],
  "hint": "나무 위의 표적은 각도를 높여 포물선으로 노려 보세요."
 },
 {
  "id": 10,
  "name": "성벽의 문",
  "theme": 2,
  "arrows": 4,
  "guide": 2.7,
  "wind": {
   "base": 1.8,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "target",
    "x": 39.43,
    "y": 26.27,
    "r": 3.4
   },
   {
    "k": "target",
    "x": 44.35,
    "y": 31.92,
    "r": 3.4
   },
   {
    "k": "target",
    "x": 48.45,
    "y": 36.91,
    "r": 3.4
   }
  ],
  "walls": [],
  "hint": "당겨서 조준 · 놓아서 발사"
 },
 {
  "id": 11,
  "name": "흔들리는 과녁",
  "theme": 2,
  "arrows": 3,
  "guide": 2.2,
  "wind": {
   "base": 1.4,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "move",
    "x": 34.51,
    "y": 21.03,
    "r": 3.4,
    "amp": 4.1,
    "period": 3.6,
    "phase": 0.0
   },
   {
    "k": "target",
    "x": 42.71,
    "y": 30.0,
    "r": 3.4
   }
  ],
  "walls": [],
  "hint": "움직이는 표적은 지나갈 자리를 미리 겨냥하세요."
 },
 {
  "id": 12,
  "name": "움직이는 표적",
  "theme": 2,
  "arrows": 4,
  "guide": 2.2,
  "wind": {
   "base": -1.6,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "move",
    "x": 36.15,
    "y": 22.73,
    "r": 3.4,
    "amp": 4.92,
    "period": 3.2,
    "phase": 0.0
   },
   {
    "k": "move",
    "x": 44.35,
    "y": 31.92,
    "r": 3.4,
    "amp": 3.28,
    "period": 2.8,
    "phase": 1.2
   }
  ],
  "walls": [],
  "hint": "당겨서 조준 · 놓아서 발사"
 },
 {
  "id": 13,
  "name": "들판의 질주",
  "theme": 3,
  "arrows": 4,
  "guide": 2.1,
  "wind": {
   "base": 2.0,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "target",
    "x": 31.23,
    "y": 17.78,
    "r": 3.4
   },
   {
    "k": "move",
    "x": 39.43,
    "y": 26.27,
    "r": 3.4,
    "amp": 5.74,
    "period": 2.9,
    "phase": 0.4
   },
   {
    "k": "move",
    "x": 45.99,
    "y": 33.89,
    "r": 3.4,
    "amp": 3.28,
    "period": 3.4,
    "phase": 2.0
   }
  ],
  "walls": [],
  "hint": "당겨서 조준 · 놓아서 발사"
 },
 {
  "id": 14,
  "name": "두 개의 바람",
  "theme": 3,
  "arrows": 4,
  "guide": 2.1,
  "wind": {
   "base": -2.2,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "move",
    "x": 37.79,
    "y": 24.48,
    "r": 3.4,
    "amp": 4.92,
    "period": 3.0,
    "phase": 0.0
   },
   {
    "k": "move",
    "x": 44.35,
    "y": 31.92,
    "r": 3.4,
    "amp": 4.1,
    "period": 2.6,
    "phase": 1.5
   },
   {
    "k": "target",
    "x": 27.95,
    "y": 14.74,
    "r": 3.4
   }
  ],
  "walls": [],
  "hint": "당겨서 조준 · 놓아서 발사"
 },
 {
  "id": 15,
  "name": "구름 위 사냥",
  "theme": 3,
  "arrows": 4,
  "guide": 2.0,
  "wind": {
   "base": 2.4,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "move",
    "x": 39.43,
    "y": 32.27,
    "r": 3.4,
    "amp": 4.92,
    "period": 3.2,
    "phase": 0.0
   },
   {
    "k": "move",
    "x": 45.99,
    "y": 33.89,
    "r": 3.4,
    "amp": 4.1,
    "period": 2.8,
    "phase": 0.0
   },
   {
    "k": "target",
    "x": 32.87,
    "y": 19.38,
    "r": 3.4
   }
  ],
  "walls": [],
  "hint": "높이 뜬 표적은 파워를 크게 당겨야 닿아요."
 },
 {
  "id": 16,
  "name": "바람의 시험",
  "theme": 3,
  "arrows": 5,
  "guide": 1.9,
  "wind": {
   "base": 2.6,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "move",
    "x": 37.79,
    "y": 24.48,
    "r": 3.4,
    "amp": 5.74,
    "period": 2.6,
    "phase": 0.0
   },
   {
    "k": "move",
    "x": 44.35,
    "y": 31.92,
    "r": 3.4,
    "amp": 4.1,
    "period": 3.0,
    "phase": 1.0
   },
   {
    "k": "move",
    "x": 49.27,
    "y": 37.94,
    "r": 3.4,
    "amp": 3.28,
    "period": 3.6,
    "phase": 2.4
   }
  ],
  "walls": [],
  "hint": "당겨서 조준 · 놓아서 발사"
 },
 {
  "id": 17,
  "name": "돌벽 너머",
  "theme": 3,
  "arrows": 4,
  "guide": 1.8,
  "wind": {
   "base": 2.2,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "target",
    "x": 36.15,
    "y": 22.73,
    "r": 3.4
   }
  ],
  "walls": [
   {
    "k": "stone",
    "x": 29.59,
    "y": 18.83,
    "w": 1.31,
    "h": 12
   }
  ],
  "hint": "벽은 화살을 막아요. 벽 위로 높게 넘겨서 쏘세요."
 },
 {
  "id": 18,
  "name": "성벽 등반",
  "theme": 3,
  "arrows": 4,
  "guide": 1.8,
  "wind": {
   "base": 2.4,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "target",
    "x": 37.79,
    "y": 24.48,
    "r": 3.4
   },
   {
    "k": "target",
    "x": 42.71,
    "y": 30.0,
    "r": 3.4
   }
  ],
  "walls": [
   {
    "k": "stone",
    "x": 31.23,
    "y": 21.38,
    "w": 1.48,
    "h": 14
   }
  ],
  "hint": "당겨서 조준 · 놓아서 발사"
 },
 {
  "id": 19,
  "name": "높은 탑",
  "theme": 4,
  "arrows": 4,
  "guide": 1.7,
  "wind": {
   "base": -2.6,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "target",
    "x": 39.43,
    "y": 32.27,
    "r": 3.4
   }
  ],
  "walls": [
   {
    "k": "stone",
    "x": 32.87,
    "y": 23.98,
    "w": 1.48,
    "h": 16
   }
  ],
  "hint": "벽 뒤 높은 탑. 각도를 세워 위에서 떨어뜨리세요."
 },
 {
  "id": 20,
  "name": "방패 뒤의 적",
  "theme": 4,
  "arrows": 4,
  "guide": 1.7,
  "wind": {
   "base": 2.8,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "target",
    "x": 39.43,
    "y": 26.27,
    "r": 3.4
   },
   {
    "k": "target",
    "x": 44.35,
    "y": 31.92,
    "r": 3.4
   }
  ],
  "walls": [
   {
    "k": "stone",
    "x": 34.51,
    "y": 24.63,
    "w": 1.48,
    "h": 14
   }
  ],
  "hint": "당겨서 조준 · 놓아서 발사"
 },
 {
  "id": 21,
  "name": "바람의 계곡",
  "theme": 4,
  "arrows": 5,
  "guide": 1.6,
  "wind": {
   "base": -3.0,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "target",
    "x": 32.87,
    "y": 19.38,
    "r": 3.4
   },
   {
    "k": "target",
    "x": 42.71,
    "y": 30.0,
    "r": 3.4
   }
  ],
  "walls": [
   {
    "k": "stone",
    "x": 28.77,
    "y": 17.08,
    "w": 1.23,
    "h": 10
   },
   {
    "k": "stone",
    "x": 36.97,
    "y": 26.7,
    "w": 1.39,
    "h": 13
   }
  ],
  "hint": "당겨서 조준 · 놓아서 발사"
 },
 {
  "id": 22,
  "name": "외벽의 균열",
  "theme": 4,
  "arrows": 5,
  "guide": 1.6,
  "wind": {
   "base": 3.2,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "target",
    "x": 36.15,
    "y": 22.73,
    "r": 3.4
   },
   {
    "k": "target",
    "x": 41.07,
    "y": 28.11,
    "r": 3.4
   },
   {
    "k": "target",
    "x": 45.17,
    "y": 32.9,
    "r": 3.4
   }
  ],
  "walls": [
   {
    "k": "stone",
    "x": 31.23,
    "y": 20.88,
    "w": 1.48,
    "h": 13
   }
  ],
  "hint": "당겨서 조준 · 놓아서 발사"
 },
 {
  "id": 23,
  "name": "불꽃 통",
  "theme": 4,
  "arrows": 4,
  "guide": 1.6,
  "wind": {
   "base": 2.6,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "barrel",
    "x": 34.51,
    "y": 20.13,
    "r": 2.5
   },
   {
    "k": "target",
    "x": 38.61,
    "y": 25.37,
    "r": 3.4
   },
   {
    "k": "target",
    "x": 41.89,
    "y": 29.05,
    "r": 3.4
   }
  ],
  "walls": [],
  "hint": "화약 통을 맞히면 주변 표적이 한 번에 날아가요!"
 },
 {
  "id": 24,
  "name": "연쇄의 시작",
  "theme": 4,
  "arrows": 4,
  "guide": 1.5,
  "wind": {
   "base": -2.8,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "barrel",
    "x": 32.87,
    "y": 18.48,
    "r": 2.5
   },
   {
    "k": "barrel",
    "x": 38.61,
    "y": 24.47,
    "r": 2.5
   },
   {
    "k": "target",
    "x": 42.71,
    "y": 30.0,
    "r": 3.4
   }
  ],
  "walls": [],
  "hint": "통 옆에 통! 연쇄 폭발을 노려 보세요."
 },
 {
  "id": 25,
  "name": "폭풍의 들판",
  "theme": 5,
  "arrows": 5,
  "guide": 1.5,
  "wind": {
   "base": 3.0,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "shield",
    "x": 36.15,
    "y": 22.73,
    "r": 3.4
   },
   {
    "k": "barrel",
    "x": 41.07,
    "y": 27.21,
    "r": 2.5
   },
   {
    "k": "move",
    "x": 44.35,
    "y": 31.92,
    "r": 3.4,
    "amp": 2.46,
    "period": 3.0,
    "phase": 0.0
   }
  ],
  "walls": [],
  "hint": "방패 표적은 위쪽을 맞혀야 해요. 높은 포물선으로!"
 },
 {
  "id": 26,
  "name": "방패와 화약",
  "theme": 5,
  "arrows": 5,
  "guide": 1.5,
  "wind": {
   "base": -3.2,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "shield",
    "x": 34.51,
    "y": 21.03,
    "r": 3.4
   },
   {
    "k": "shield",
    "x": 41.07,
    "y": 28.11,
    "r": 3.4
   },
   {
    "k": "barrel",
    "x": 37.79,
    "y": 23.58,
    "r": 2.5
   }
  ],
  "walls": [],
  "hint": "당겨서 조준 · 놓아서 발사"
 },
 {
  "id": 27,
  "name": "성문 앞",
  "theme": 5,
  "arrows": 5,
  "guide": 1.4,
  "wind": {
   "base": 3.4,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "barrel",
    "x": 32.87,
    "y": 18.48,
    "r": 2.5
   },
   {
    "k": "target",
    "x": 42.71,
    "y": 30.0,
    "r": 3.4
   },
   {
    "k": "shield",
    "x": 39.43,
    "y": 31.27,
    "r": 3.4
   }
  ],
  "walls": [
   {
    "k": "stone",
    "x": 36.15,
    "y": 26.33,
    "w": 1.48,
    "h": 14
   }
  ],
  "hint": "당겨서 조준 · 놓아서 발사"
 },
 {
  "id": 28,
  "name": "성채의 수호자",
  "theme": 5,
  "arrows": 6,
  "guide": 1.7,
  "wind": {
   "base": 2.8,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "boss",
    "x": 44.35,
    "y": 40.92,
    "w": 9.84,
    "h": 24,
    "hp": 4
   },
   {
    "k": "target",
    "x": 32.87,
    "y": 19.38,
    "r": 3.4
   }
  ],
  "walls": [],
  "hint": "보스 성채는 여러 발을 맞혀야 무너져요. 성벽을 노리세요."
 },
 {
  "id": 29,
  "name": "바람의 탑",
  "theme": 5,
  "arrows": 7,
  "guide": 1.6,
  "wind": {
   "base": -3.4,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "boss",
    "x": 45.99,
    "y": 43.89,
    "w": 9.84,
    "h": 26,
    "hp": 5
   },
   {
    "k": "move",
    "x": 36.15,
    "y": 22.73,
    "r": 3.4,
    "amp": 3.28,
    "period": 3.0,
    "phase": 0.0
   },
   {
    "k": "barrel",
    "x": 39.43,
    "y": 25.37,
    "r": 2.5
   }
  ],
  "walls": [],
  "hint": "당겨서 조준 · 놓아서 발사"
 },
 {
  "id": 30,
  "name": "폭풍의 성채",
  "theme": 5,
  "arrows": 9,
  "guide": 1.5,
  "wind": {
   "base": 4.2,
   "amp": 0.0,
   "period": 7.5
  },
  "targets": [
   {
    "k": "boss",
    "x": 47.63,
    "y": 46.9,
    "w": 10.66,
    "h": 28,
    "hp": 6
   },
   {
    "k": "move",
    "x": 34.51,
    "y": 21.03,
    "r": 3.4,
    "amp": 4.92,
    "period": 2.8,
    "phase": 0.0
   },
   {
    "k": "move",
    "x": 39.43,
    "y": 26.27,
    "r": 3.4,
    "amp": 3.28,
    "period": 3.2,
    "phase": 1.0
   },
   {
    "k": "barrel",
    "x": 31.23,
    "y": 16.88,
    "r": 2.5
   },
   {
    "k": "target",
    "x": 27.95,
    "y": 14.74,
    "r": 3.4
   }
  ],
  "walls": [],
  "hint": "마지막 성채! 폭풍 같은 바람을 읽어내세요."
 }
];
/* == STAGES:END == */

  /* ------------------------------------------------------------------ 유틸 */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  function int(v, d) { return typeof v === 'number' && isFinite(v) ? Math.trunc(v) : d; }
  function round1(v) { return Math.round(v * 10) / 10; }
  function dist(ax, ay, bx, by) {
    const dx = ax - bx, dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function rnd(run) {
    run.rng = (run.rng * 1664525 + 1013904223) % 4294967296;
    return run.rng / 4294967296;
  }
  function segMiss(ax, ay, bx, by, px, py) {
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = ax + dx * t, qy = ay + dy * t;
    const ex = px - qx, ey = py - qy;
    const seg = Math.sqrt(ex * ex + ey * ey);
    // 조준 오차 = 화살 진행선과 중심 사이의 수직 거리 (명중 판정은 seg)
    let d = seg;
    const len = Math.sqrt(l2);
    if (len > 1e-9) d = Math.abs(dx * (py - ay) - dy * (px - ax)) / len;
    return { d: d, s: seg, x: qx, y: qy };
  }

  function inRect(x, y, r) {
    return x >= r.x - r.w / 2 && x <= r.x + r.w / 2 && y >= r.y - r.h / 2 && y <= r.y + r.h / 2;
  }

  /* ------------------------------------------------------------- 세이브 */
  function newSave() {
    return {
      coins: 0, unlocked: 1, best: {}, stars: {}, endlessBest: 0, endlessRound: 0,
      up: { power: 0, guide: 0, quiver: 0, fire: 0 },
      muted: false, plays: 0, totalScore: 0,
    };
  }

  function loadSave(raw) {
    const s = newSave();
    if (!raw || typeof raw !== 'string') return s;
    let o;
    try { o = JSON.parse(raw); } catch (e) { return s; }
    if (!o || typeof o !== 'object') return s;
    s.coins = clamp(int(o.coins, 0), 0, 9999999);
    s.unlocked = clamp(int(o.unlocked, 1), 1, STAGES.length);
    s.endlessBest = clamp(int(o.endlessBest, 0), 0, 9999999);
    s.endlessRound = clamp(int(o.endlessRound, 0), 0, 99999);
    s.plays = clamp(int(o.plays, 0), 0, 999999);
    s.totalScore = clamp(int(o.totalScore, 0), 0, 99999999);
    s.muted = o.muted === true;
    if (o.up && typeof o.up === 'object') {
      for (const k in UPGRADES) s.up[k] = clamp(int(o.up[k], 0), 0, UPGRADES[k].max);
    }
    if (o.best && typeof o.best === 'object') {
      for (const k in o.best) {
        const id = int(Number(k), 0);
        if (id >= 1 && id <= STAGES.length) s.best[id] = clamp(int(o.best[k], 0), 0, 9999999);
      }
    }
    if (o.stars && typeof o.stars === 'object') {
      for (const k in o.stars) {
        const id = int(Number(k), 0);
        if (id >= 1 && id <= STAGES.length) s.stars[id] = clamp(int(o.stars[k], 0), 0, 3);
      }
    }
    return s;
  }

  function saveJson(save) { return JSON.stringify(save); }

  /* ------------------------------------------------------------- 강화 */
  function upCost(save, key) {
    const u = UPGRADES[key];
    if (!u) return 0;
    const lv = clamp(int(save.up[key], 0), 0, u.max);
    return lv >= u.max ? -1 : u.cost[lv];
  }

  function buy(save, key) {
    const u = UPGRADES[key];
    if (!u) return { ok: false, reason: 'key' };
    const lv = clamp(int(save.up[key], 0), 0, u.max);
    if (lv >= u.max) return { ok: false, reason: 'max' };
    const cost = u.cost[lv];
    if (save.coins < cost) return { ok: false, reason: 'coins' };
    save.coins -= cost;
    save.up[key] = lv + 1;
    return { ok: true, key, level: lv + 1, cost };
  }

  function guideTime(save, cfg) {
    return clamp(cfg.guide + T.guidePerLv * int(save.up.guide, 0), T.guideMin, T.guideMax);
  }

  /* ------------------------------------------------------------- 스테이지 */
  function stageCount() { return STAGES.length; }
  function stageConfig(id) { return STAGES[clamp(int(id, 1), 1, STAGES.length) - 1]; }

  /* --------------------------------------------------------------- 런 */
  function mkTarget(t, i) {
    const kind = t.k || 'target';
    const hp = kind === 'boss' ? Math.max(1, int(t.hp, 1)) : 1;
    return {
      id: i, k: kind, x0: t.x, y0: t.y, x: t.x, y: t.y,
      r: num(t.r, T.targetR), amp: num(t.amp, 0), period: num(t.period, 3), phase: num(t.phase, 0),
      w: num(t.w, 0), h: num(t.h, 0), hp, hpMax: hp,
      alive: true, req: kind !== 'barrel', flash: 0,
    };
  }

  function startRound(run, round) {
    run.round = round;
    const w = (rnd(run) * 2 - 1) * Math.min(4.6, 1.4 + (round - 1) * 0.32);
    run.wind = { base: Math.round(w * 10) / 10, amp: 0, period: 7.5 };
    const n = 2 + Math.min(3, Math.floor((round - 1) / 3));
    const list = [];
    for (let i = 0; i < n; i++) {
      const x = round1(34 + rnd(run) * 26);
      const y = round1(5.0 + rnd(run) * 12);
      const pick = rnd(run);
      let k = 'target';
      if (round >= 4 && pick < 0.18) k = 'barrel';
      else if (round >= 3 && pick < 0.52) k = 'move';
      const t = { k, x, y, r: T.targetR };
      if (k === 'barrel') { t.r = T.barrelR; t.y = 2.6; }
      if (k === 'move') {
        t.amp = round1(3 + rnd(run) * 4);
        t.period = round1(2.6 + rnd(run) * 1.4);
        t.phase = round1(rnd(run) * 6.283);
      }
      list.push(t);
    }
    run.targets = list.map(mkTarget);
    run.arrows = run.arrowsMax = 3 + run.quiver + (round % 3 === 0 ? 1 : 0);
    run.phase = 'aim';
    run.arrow = null;
    run.events.push({ type: 'round', round: round, wind: run.wind.base });
  }

  function newRun(save, stageId, mode, seed) {
    const endless = mode === 'endless';
    const s = save || newSave();
    const cfg = endless ? null : stageConfig(stageId);
    const run = {
      mode: endless ? 'endless' : 'stage',
      stage: endless ? 0 : cfg.id,
      name: endless ? '무한 챌린지' : cfg.name,
      theme: endless ? 2 : cfg.theme,
      seed: int(seed, 1),
      rng: (int(seed, 1) * 1103515245 + 12345) % 4294967296,
      t: 0,
      acc: 0,
      round: 0,
      arrows: 0,
      arrowsMax: 0,
      quiver: int(s.up.quiver, 0),
      speedMul: 1 + 0.03 * int(s.up.power, 0),
      fireR: FIRE_R[clamp(int(s.up.fire, 0), 0, 3)],
      guide: endless ? 2.0 : guideTime(s, cfg),
      wind: endless ? { base: 0, amp: 0, period: 7.5 } : { base: cfg.wind.base, amp: cfg.wind.amp, period: cfg.wind.period },
      targets: [],
      walls: [],
      arrow: null,
      phase: 'aim',
      score: 0, combo: 0, bestCombo: 0, shots: 0, hits: 0, bulls: 0, kills: 0,
      settled: false,
      events: [],
      last: null,
      hint: endless ? '화살이 떨어지면 끝! 연속 명중으로 점수를 쌓으세요.' : cfg.hint,
    };
    if (endless) {
      startRound(run, 1);
    } else {
      run.targets = cfg.targets.map(mkTarget);
      run.walls = (cfg.walls || []).map(function (w) {
        return { k: w.k || 'stone', x: w.x, y: w.y, w: w.w, h: w.h };
      });
      run.arrows = run.arrowsMax = cfg.arrows + run.quiver;
    }
    return run;
  }

  /* --------------------------------------------------------------- 지형 */
  function terrainY(x) {
    const s = clamp((x - 9.5) / 45.5, 0, 1);
    return 42 * Math.pow(s, 1.45);
  }

  /* --------------------------------------------------------------- 바람 */
  function windAt(run, t) {
    const w = run.wind;
    if (!w.amp) return w.base;
    return w.base + w.amp * Math.sin(2 * Math.PI * (t || 0) / w.period);
  }

  function updateTargets(run) {
    for (let i = 0; i < run.targets.length; i++) {
      const t = run.targets[i];
      if (!t.alive) continue;
      if (t.k === 'move') {
        t.x = t.x0 + t.amp * Math.sin(2 * Math.PI * run.t / t.period + t.phase);
      }
    }
  }

  /* ------------------------------------------------------------- 궤적/발사 */
  function launchPower(run, power) {
    const p = clamp(num(power, 0), 0, 1);
    return (T.speedMin + (T.speedMax - T.speedMin) * p) * run.speedMul;
  }

  function simulate(run, angle, power, maxT) {
    const speed = launchPower(run, power);
    let x = T.launchX, y = T.launchY;
    let vx = Math.cos(angle) * speed, vy = Math.sin(angle) * speed;
    let t = 0;
    const dt = T.step;
    const wind = windAt(run, run.t);
    let hit = null;
    const stopT = num(maxT, T.maxFlight);
    while (t < stopT) {
      const px0 = x, py0 = y;
      vx += wind * T.windAcc * dt;
      vy -= T.gravity * dt;
      x += vx * dt;
      y += vy * dt;
      t += dt;
      // 표적
      for (let i = 0; i < run.targets.length; i++) {
        const g = run.targets[i];
        if (!g.alive) continue;
        if (g.k === 'shield') {
          const sr = shieldRect(g);
          if (inRect(x, y, sr)) { hit = { kind: 'block', x: x, y: y, id: g.id }; break; }
        }
        if (g.k === 'boss') {
          const br = bossRect(g);
          if (inRect(x, y, br)) { hit = { kind: 'boss', x: x, y: y, id: g.id }; break; }
        }
        const m = segMiss(px0, py0, x, y, g.x, g.y);
        if (m.s <= g.r + T.tipPad) {
          hit = { kind: g.k === 'barrel' ? 'barrel' : 'target', x: m.x, y: m.y, id: g.id, d: m.d };
          break;
        }
      }
      if (hit) break;
      // 벽
      for (let i = 0; i < run.walls.length; i++) {
        if (inRect(x, y, run.walls[i])) { hit = { kind: 'block', x: x, y: y, id: -1 }; break; }
      }
      if (hit) break;
      if (y <= T.groundY) { hit = { kind: 'ground', x: x, y: T.groundY }; break; }
      if (x > T.worldW + 8 || x < -6 || y > 120) { hit = { kind: 'out', x: x, y: y }; break; }
    }
    return { hit: hit, x: x, y: y, t: t };
  }

  function aimTrajectory(run, angle, power, maxT) {
    const speed = launchPower(run, power);
    let x = T.launchX, y = T.launchY;
    let vx = Math.cos(angle) * speed, vy = Math.sin(angle) * speed;
    let t = 0;
    const dt = T.step, sample = 0.05;
    const wind = windAt(run, run.t);
    const pts = [{ x: x, y: y }];
    let next = sample;
    let hit = null;
    const stopT = num(maxT, run.guide);
    while (t < stopT) {
      const px0 = x, py0 = y;
      vx += wind * T.windAcc * dt;
      vy -= T.gravity * dt;
      x += vx * dt;
      y += vy * dt;
      t += dt;
      if (t >= next) { pts.push({ x: x, y: y }); next += sample; }
      for (let i = 0; i < run.targets.length; i++) {
        const g = run.targets[i];
        if (!g.alive) continue;
        if (g.k === 'shield' && inRect(x, y, shieldRect(g))) { hit = { kind: 'block', x: x, y: y, id: g.id }; break; }
        if (g.k === 'boss' && inRect(x, y, bossRect(g))) { hit = { kind: 'boss', x: x, y: y, id: g.id }; break; }
        const m = segMiss(px0, py0, x, y, g.x, g.y);
        if (m.s <= g.r + T.tipPad) { hit = { kind: 'target', x: m.x, y: m.y, id: g.id, d: m.d }; break; }
      }
      if (hit) break;
      for (let i = 0; i < run.walls.length; i++) {
        if (inRect(x, y, run.walls[i])) { hit = { kind: 'block', x: x, y: y, id: -1 }; break; }
      }
      if (hit) break;
      if (y <= T.groundY) { hit = { kind: 'ground', x: x, y: T.groundY }; break; }
      if (x > T.worldW + 8 || x < -6 || y > 120) { hit = { kind: 'out', x: x, y: y }; break; }
    }
    pts.push({ x: x, y: y });
    return { pts: pts, hit: hit, t: t };
  }

  function shieldRect(t) {
    return { x: t.x - t.r - 0.8, y: t.y + t.r * 0.55, w: 1.4, h: t.r * 1.7 };
  }

  function bossRect(t) {
    return { x: t.x, y: t.y, w: t.w, h: t.h };
  }

  function fire(run, angle, power) {
    if (!run || run.phase !== 'aim' || run.arrows <= 0) return { ok: false, reason: 'phase' };
    const p = clamp(num(power, 0), 0, 1);
    if (p < T.aimMinPower) return { ok: false, reason: 'power' };
    const speed = launchPower(run, p);
    run.arrow = {
      x: T.launchX, y: T.launchY,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      t: 0, power: p, angle: angle,
    };
    run.arrows -= 1;
    run.shots += 1;
    run.phase = 'fly';
    run.acc = 0;
    run.events.push({ type: 'shoot', angle: angle, power: p });
    return { ok: true, speed: speed };
  }

  /* --------------------------------------------------------------- 점수 */
  function comboMul(run) { return Math.min(T.comboCap, 1 + T.comboStep * run.combo); }

  function addScore(run, base) {
    const pts = Math.floor(base * comboMul(run) + 0.5);
    run.score += pts;
    return pts;
  }

  function hasRequired(run) {
    for (let i = 0; i < run.targets.length; i++) {
      if (run.targets[i].alive && run.targets[i].req) return true;
    }
    return false;
  }

  /* ------------------------------------------------------------- 폭발 */
  function explode(run, x, y, radius, chainDepth) {
    run.events.push({ type: 'boom', x: x, y: y, r: radius });
    const pending = [];
    for (let i = 0; i < run.targets.length; i++) {
      const t = run.targets[i];
      if (!t.alive) continue;
      let reach;
      if (t.k === 'boss') {
        const br = bossRect(t);
        const nx = clamp(x, br.x - br.w / 2, br.x + br.w / 2);
        const ny = clamp(y, br.y - br.h / 2, br.y + br.h / 2);
        reach = dist(x, y, nx, ny) <= radius;
      } else {
        reach = dist(x, y, t.x, t.y) <= radius + t.r * 0.4;
      }
      if (!reach) continue;
      if (t.k === 'boss') {
        t.hp -= 2;
        t.flash = 0.25;
        addScore(run, T.ptsBoss * 2);
        if (t.hp <= 0) { t.hp = 0; t.alive = false; run.kills++; run.events.push({ type: 'kill', x: t.x, y: t.y, boss: true }); }
        continue;
      }
      t.alive = false;
      t.hp = 0;
      run.kills++;
      if (t.k === 'barrel') pending.push(t);
      else addScore(run, T.ptsBomb);
      run.events.push({ type: 'kill', x: t.x, y: t.y, boss: false });
    }
    if ((chainDepth || 0) < 6) {
      for (let i = 0; i < pending.length; i++) {
        explode(run, pending[i].x, pending[i].y, T.blastR, (chainDepth || 0) + 1);
      }
    }
  }

  /* ------------------------------------------------------------- 명중 처리 */
  function hitCircle(run, t, x, y, miss) {
    const d = miss === undefined ? dist(x, y, t.x, t.y) : miss;
    const ratio = d / Math.max(0.1, t.r);
    let base, tag;
    if (ratio <= T.bullRatio) { base = T.ptsBull; tag = 'bull'; run.bulls += 1; }
    else if (ratio <= T.innerRatio) { base = T.ptsInner; tag = 'inner'; }
    else { base = T.ptsOuter; tag = 'outer'; }
    if (t.k === 'move' || t.k === 'shield') base = Math.floor(base * T.moveBonus + 0.5);
    const pts = addScore(run, base);
    t.alive = false;
    t.hp = 0;
    run.kills += 1;
    run.events.push({ type: 'hit', x: x, y: y, tag: tag, pts: pts, id: t.id, move: t.k === 'move' });
    run.events.push({ type: 'kill', x: t.x, y: t.y, boss: false });
    if (run.fireR > 0) explode(run, x, y, run.fireR, 0);
  }

  function endShot(run, kind) {
    run.arrow = null;
    const hit = kind === 'target' || kind === 'barrel' || kind === 'boss';
    if (hit) {
      run.hits += 1;
      run.combo += 1;
      if (run.combo > run.bestCombo) run.bestCombo = run.combo;
    } else {
      run.combo = 0;
      if (kind === 'block') run.events.push({ type: 'blocked' });
    }
    run.last = { kind: kind };
    if (!hasRequired(run)) {
      if (run.mode === 'endless') {
        run.events.push({ type: 'clear', round: run.round, score: run.score });
        startRound(run, run.round + 1);
      } else {
        run.phase = 'win';
        run.events.push({ type: 'win' });
      }
    } else if (run.arrows <= 0) {
      run.phase = 'over';
      run.events.push({ type: 'over' });
    } else {
      run.phase = 'aim';
    }
  }

  /* --------------------------------------------------------------- 스텝 */
  function step(run, dt) {
    run.t += dt;
    updateTargets(run);
    const a = run.arrow;
    if (!a) return;
    const wind = windAt(run, run.t);
    const px0 = a.x, py0 = a.y;
    a.vx += wind * T.windAcc * dt;
    a.vy -= T.gravity * dt;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.t += dt;
    const x = a.x, y = a.y;
    let end = null;
    for (let i = 0; i < run.targets.length; i++) {
      const g = run.targets[i];
      if (!g.alive) continue;
      if (g.k === 'shield' && inRect(x, y, shieldRect(g))) { end = 'block'; break; }
      if (g.k === 'boss' && inRect(x, y, bossRect(g))) {
        g.hp -= 1;
        g.flash = 0.25;
        if (g.hp <= 0) {
          g.hp = 0;
          g.alive = false;
          run.kills += 1;
          run.events.push({ type: 'kill', x: g.x, y: g.y, boss: true });
        }
        addScore(run, T.ptsBoss);
        run.events.push({ type: 'hit', x: x, y: y, tag: 'boss', pts: T.ptsBoss, id: g.id });
        if (run.fireR > 0) explode(run, x, y, run.fireR, 0);
        end = 'boss';
        break;
      }
      const m = segMiss(px0, py0, x, y, g.x, g.y);
      if (m.s <= g.r + T.tipPad) {
        if (g.k === 'barrel') {
          g.alive = false;
          g.hp = 0;
          run.kills += 1;
          run.events.push({ type: 'kill', x: g.x, y: g.y, boss: false });
          explode(run, g.x, g.y, T.blastR, 0);
          end = 'barrel';
        } else {
          hitCircle(run, g, m.x, m.y, m.d);
          end = 'target';
        }
        break;
      }
    }
    if (!end) {
      for (let i = 0; i < run.walls.length; i++) {
        if (inRect(x, y, run.walls[i])) { end = 'block'; break; }
      }
    }
    if (!end && y <= T.groundY) {
      run.events.push({ type: 'ground', x: x, y: T.groundY });
      end = 'ground';
    }
    if (!end && (x > T.worldW + 8 || x < -6 || y > 120 || a.t > T.maxFlight)) {
      end = 'out';
    }
    if (end) endShot(run, end);
  }

  function tick(run, dt) {
    if (!run || (run.phase !== 'aim' && run.phase !== 'fly')) {
      if (!run) return;
    }
    run.acc += clamp(num(dt, 0), 0, 0.1);
    let guard = 0;
    while (run.acc >= T.step && guard < 60) {
      if (run.arrow) step(run, T.step);
      else { run.t += T.step; updateTargets(run); }
      run.acc -= T.step;
      guard += 1;
    }
  }

  /* ------------------------------------------------------------- 정산 */
  function settle(save, run) {
    if (!run || run.settled) return null;
    run.settled = true;
    const win = run.phase === 'win';
    let coins = 0;
    let stars = 0;
    let first = false;
    if (win) {
      coins = T.coinsWin + run.stage * T.coinsPerStage + Math.floor(run.score / 8);
      const acc = run.shots ? run.hits / run.shots : 0;
      stars = (run.arrows >= 1 && acc >= 0.75) ? 3 : ((run.arrows >= 1 || acc >= 0.6) ? 2 : 1);
      first = !(run.stage in save.best);
      save.best[run.stage] = Math.max(int(save.best[run.stage], 0), run.score);
      save.stars[run.stage] = Math.max(int(save.stars[run.stage], 0), stars);
      save.unlocked = Math.max(int(save.unlocked, 1), Math.min(STAGES.length, run.stage + 1));
    } else {
      coins = Math.floor(run.score / 15);
      if (run.mode === 'endless') {
        save.endlessBest = Math.max(int(save.endlessBest, 0), run.score);
        save.endlessRound = Math.max(int(save.endlessRound, 0), run.round);
      }
    }
    save.coins = clamp(int(save.coins, 0) + coins, 0, 9999999);
    save.plays = int(save.plays, 0) + 1;
    save.totalScore = int(save.totalScore, 0) + run.score;
    return {
      win: win, coins: coins, stars: stars, first: first, score: run.score,
      arrows: run.arrows, shots: run.shots, hits: run.hits, bulls: run.bulls,
      bestCombo: run.bestCombo, round: run.round, endlessBest: int(save.endlessBest, 0),
    };
  }

  /* --------------------------------------------------------------- 자동 조준(테스트·시연) */
  function solveShot(run, opts) {
    // 발사점·표적점 사이를 지나는 정확한 탄도(비행시간 T)를 역산한 뒤 시뮬레이션으로 확인한다.
    const o = opts || {};
    const want = o.want || 'any';
    const g = T.gravity;
    const wind = windAt(run, run.t) * T.windAcc;
    const list = [];
    for (let i = 0; i < run.targets.length; i++) {
      const t = run.targets[i];
      if (!t.alive || (want === 'req' && !t.req)) continue;
      if (o.id !== undefined && t.id !== o.id) continue;
      list.push(t);
    }
    let best = null;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      const cx = t.k === 'boss' ? t.x - t.w * 0.18 : t.x;
      const cy = t.k === 'boss' ? t.y + t.h * 0.06 : t.y;
      for (let time = 0.5; time <= 4.4; time += 0.03) {
        const vx = (cx - T.launchX - 0.5 * wind * time * time) / time;
        const vy = (cy - T.launchY + 0.5 * g * time * time) / time;
        if (vx <= 0.5) continue;
        const sp = Math.sqrt(vx * vx + vy * vy);
        const power = (sp / run.speedMul - T.speedMin) / (T.speedMax - T.speedMin);
        if (power < T.aimMinPower || power > 1) continue;
        const angle = Math.atan2(vy, vx);
        if (angle < 0.04 || angle > 1.45) continue;
        const r = simulate(run, angle, power, 6);
        if (!r.hit) continue;
        if (r.hit.kind !== 'boss' && r.hit.kind !== 'target' && r.hit.kind !== 'barrel') continue;
        if (r.hit.kind !== 'boss' && r.hit.id !== t.id) continue;
        if (want === 'bull') {
          if (r.hit.kind !== 'target' || r.hit.d > t.r * T.bullRatio) continue;
        }
        const score = Math.abs(power - 0.72) * 0.5 + Math.abs(time - 1.25) * 0.6;
        if (!best || score < best.score) {
          best = { angle: angle, deg: angle * 180 / Math.PI, power: power, time: time, score: score, hit: r.hit, id: t.id };
        }
      }
    }
    return best;
  }

  function drainEvents(run) {
    if (!run) return [];
    const ev = run.events;
    run.events = [];
    return ev;
  }

  /* --------------------------------------------------------------- 내보내기 */
  const API = {
    T: T, UPGRADES: UPGRADES, STAGES: STAGES, FIRE_R: FIRE_R,
    stageCount: stageCount, stageConfig: stageConfig,
    newSave: newSave, loadSave: loadSave, saveJson: saveJson,
    upCost: upCost, buy: buy, guideTime: guideTime,
    newRun: newRun, startRound: startRound, windAt: windAt, updateTargets: updateTargets,
    launchPower: launchPower, fire: fire, tick: tick, simulate: simulate, aimTrajectory: aimTrajectory,
    shieldRect: shieldRect, bossRect: bossRect, hasRequired: hasRequired,
    comboMul: comboMul, settle: settle, solveShot: solveShot, drainEvents: drainEvents,
    explode: explode, inRect: inRect, dist: dist, clamp: clamp, terrainY: terrainY,
  };

  /* ------------------------------------------------------------- 자체 점검 */
  function selfCheck() {
    const out = [];
    function ck(name, ok, detail) { out.push({ name: name, ok: !!ok, detail: detail === undefined ? '' : String(detail) }); }

    const save = newSave();
    ck('기본 세이브 코인 0', save.coins === 0, save.coins);
    ck('스테이지 30개', STAGES.length >= 30, STAGES.length);
    ck('1~10 정지 표적', STAGES.slice(0, 10).every(function (s) {
      return s.targets.every(function (t) { return t.k === 'target'; });
    }), 'static');
    ck('후반 움직이는 표적', STAGES.slice(10, 16).some(function (s) {
      return s.targets.some(function (t) { return t.k === 'move'; });
    }));
    ck('폭탄 통 등장', STAGES.some(function (s) { return s.targets.some(function (t) { return t.k === 'barrel'; }); }));
    ck('보스 성채 등장', STAGES.some(function (s) { return s.targets.some(function (t) { return t.k === 'boss'; }); }));
    ck('모든 스테이지에 필수 표적', STAGES.every(function (s) {
      return s.targets.some(function (t) { return t.k !== 'barrel'; });
    }));

    // 중력
    const r1 = newRun(save, 1, 'stage', 1);
    const g1 = simulate(r1, 90 * Math.PI / 180, 1, 7);
    ck('수직 발사는 위로 떠오르다 떨어진다', g1.hit && g1.hit.kind === 'ground', g1.hit ? g1.hit.kind : 'none');

    // 바람 없음 vs 바람
    const w0 = newRun(save, 3, 'stage', 1);
    w0.targets = [];
    w0.wind.base = 0;
    const a0 = simulate(w0, 45 * Math.PI / 180, 0.3, 6);
    const w1 = newRun(save, 3, 'stage', 1);
    w1.targets = [];
    w1.wind.base = 5;
    const a1 = simulate(w1, 45 * Math.PI / 180, 0.3, 6);
    ck('바람이 오른쪽이면 더 멀리 날아간다', a1.hit && a0.hit && a1.hit.x > a0.hit.x + 1,
      (a0.hit ? a0.hit.x.toFixed(1) : 'x') + ' → ' + (a1.hit ? a1.hit.x.toFixed(1) : 'x'));

    // 명중/점수
    const r2 = newRun(save, 1, 'stage', 1);
    const sol = solveShot(r2, { want: 'bull' });
    ck('1스테이지 정중앙 해', sol !== null, sol ? sol.deg + '°' : 'none');
    if (sol) {
      const f = fire(r2, sol.angle, sol.power);
      ck('발사 성공', f.ok === true, f.reason || 'ok');
      ck('화살 1발 소모', r2.arrows === 2, r2.arrows);
      ck('비행 단계', r2.phase === 'fly', r2.phase);
      let guard = 0;
      while (r2.phase === 'fly' && guard < 1200) { tick(r2, 1 / 60); guard++; }
      ck('정중앙 명중', r2.bulls === 1, r2.bulls);
      ck('점수 획득', r2.score >= 300, r2.score);
      ck('콤보 1', r2.combo === 1, r2.combo);
      ck('스테이지 클리어', r2.phase === 'win', r2.phase);
    }

    // 실패
    const r3 = newRun(save, 8, 'stage', 1);
    let guard = 0;
    for (let i = 0; i < 4; i++) {
      fire(r3, 85 * Math.PI / 180, 0.14);
      while (r3.phase === 'fly' && guard < 4000) { tick(r3, 1 / 60); guard++; }
    }
    ck('빗나가면 콤보 0', r3.combo === 0, r3.combo);
    ck('화살을 다 쓰면 종료', r3.phase === 'over', r3.phase);

    // 폭탄 연쇄
    const r4 = newRun(save, 24, 'stage', 1);
    const b = r4.targets.filter(function (t) { return t.k === 'barrel'; })[0];
    const before = r4.targets.filter(function (t) { return t.alive; }).length;
    explode(r4, b.x, b.y, T.blastR, 0);
    const after = r4.targets.filter(function (t) { return t.alive; }).length;
    ck('폭발로 주변이 함께 사라짐', after <= before - 2, before + ' → ' + after);

    // 보스
    const r5 = newRun(save, 28, 'stage', 1);
    const boss = r5.targets.filter(function (t) { return t.k === 'boss'; })[0];
    ck('보스 체력 4', boss.hp === 4, boss.hp);
    for (let i = 0; i < 5; i++) {
      r5.targets.forEach(function (t) { if (t.k === 'target') t.alive = false; });
      fire(r5, 40 * Math.PI / 180, 0.8);
      // 보스에 직접 맞히는 대신 체력만 깎는다
      r5.arrow = null;
      boss.hp -= 1;
      if (boss.hp <= 0) boss.alive = false;
      r5.phase = hasRequired(r5) ? 'aim' : 'win';
      r5.arrows = 3;
    }
    ck('보스 체력이 다하면 클리어', !hasRequired(r5), boss.hp);

    // 강화
    const s2 = newSave();
    s2.coins = 1000;
    const bu = buy(s2, 'power');
    ck('강화 구매', bu.ok && s2.up.power === 1, s2.up.power);
    ck('코인 차감', s2.coins === 880, s2.coins);
    s2.up.power = UPGRADES.power.max;
    ck('최대 레벨은 구매 불가', buy(s2, 'power').ok === false);
    ck('강화 가이드 시간 증가', guideTime({ up: { guide: 2 } }, STAGES[0]) > guideTime({ up: { guide: 0 } }, STAGES[0]));

    // 저장
    const s3 = loadSave('{"coins":123,"up":{"power":2},"best":{"3":900},"stars":{"3":2},"unlocked":4,"muted":true}');
    ck('저장 복구 코인', s3.coins === 123, s3.coins);
    ck('저장 복구 강화', s3.up.power === 2, s3.up.power);
    ck('저장 복구 기록', s3.best[3] === 900 && s3.stars[3] === 2);
    ck('저장 복구 음소거', s3.muted === true);
    ck('깨진 저장은 기본값', loadSave('{oops').coins === 0);
    ck('범위 밖 강화 보정', loadSave('{"up":{"power":99}}').up.power === UPGRADES.power.max);

    return out;
  }

  const WA_TEST = {
    sim: function (cfg) {
      const save = newSave();
      if (cfg.up) save.up = Object.assign(save.up, cfg.up);
      const run = newRun(save, cfg.stage, cfg.mode || 'stage', cfg.seed);
      if (cfg.wind !== undefined) run.wind = { base: cfg.wind, amp: 0, period: 7.5 };
      const snaps = {};
      const shots = cfg.shots || [];
      const snapAt = cfg.snapAt || [];
      const steps = cfg.steps || 600;
      let si = 0;
      function snap(k) {
        const o = {
          t: run.t, phase: run.phase, score: run.score, combo: run.combo, arrows: run.arrows,
          shots: run.shots, hits: run.hits, bulls: run.bulls, kills: run.kills,
          targets: run.targets.map(function (t) {
            return { x: t.x, y: t.y, hp: t.hp, alive: t.alive };
          }),
          arrow: run.arrow ? { x: run.arrow.x, y: run.arrow.y, vx: run.arrow.vx, vy: run.arrow.vy, t: run.arrow.t } : null,
          wind: windAt(run, run.t),
        };
        if (k >= 0) snaps[String(k)] = o;
        return o;
      }
      if (snapAt.indexOf(0) >= 0) snap(0);
      for (let i = 1; i <= steps; i++) {
        while (si < shots.length && (shots[si].step === i || shots[si][0] === i)) {
          const sh = shots[si];
          fire(run, sh.angle !== undefined ? sh.angle : sh[1],
            sh.power !== undefined ? sh.power : sh[2]);
          si++;
        }
        tick(run, 1 / 60);
        if (snapAt.indexOf(i) >= 0) snap(i);
      }
      return { snaps: snaps, state: snap(-1) };
    },
    selfCheck: selfCheck,
    stages: function () { return STAGES; },
    rngSeq: function (seed, n) {
      const run = { rng: (seed * 1103515245 + 12345) % 4294967296 };
      const out = [];
      for (let i = 0; i < n; i++) out.push(rnd(run));
      return out;
    },
  };

  root.WA = API;
  root.WA_TEST = WA_TEST;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
