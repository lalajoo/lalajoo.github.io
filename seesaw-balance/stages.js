/* ============================================================================
 * SEESAW BALANCE — 스테이지 데이터 (40단계)
 * half     : 시소 반길이(월드 단위). 작을수록 좁다.
 * tilt     : 뒤집힘 한계 각도(rad).
 * goal     : 동시에 올려야 하는 블록 수.
 * drops    : 주어진 낙하 횟수.
 * hold     : 목표 달성 후 버텨야 하는 시간(초).
 * wind     : 바람 토크 진폭(0이면 없음).
 * friction : 마찰 배율(클수록 미끄러지지 않음).
 * stack    : 한 기둥에 쌓을 수 있는 최대 블록 수.
 * masses   : 떨어지는 블록 무게 순서.
 * ========================================================================== */
window.SEESAW_STAGES = [
  { "id": 1,  "name": "첫 균형",      "half": 1.05, "tilt": 0.78, "goal": 3,  "drops": 8,  "hold": 0, "wind": 0,   "friction": 1.8, "stack": 4, "masses": [1, 1, 1],             "tip": "좌우로 옮기고 손을 떼면 블록이 떨어져요" },
  { "id": 2,  "name": "하나 더",      "half": 1.05, "tilt": 0.78, "goal": 4,  "drops": 8,  "hold": 0, "wind": 0,   "friction": 1.8, "stack": 4, "masses": [1, 1, 1, 1],          "tip": "무거운 쪽으로 시소가 기울어요" },
  { "id": 3,  "name": "무게 차이",     "half": 1.0,  "tilt": 0.74, "goal": 4,  "drops": 8,  "hold": 0, "wind": 0,   "friction": 1.7, "stack": 4, "masses": [1, 1, 2, 1],          "tip": "노란 블록은 무게 2 — 반대쪽에 놓아보세요" },
  { "id": 4,  "name": "양쪽으로",      "half": 1.0,  "tilt": 0.72, "goal": 5,  "drops": 9,  "hold": 0, "wind": 0,   "friction": 1.6, "stack": 4, "masses": [1, 2, 1, 1, 2],       "tip": "양쪽을 번갈아 쓰면 훨씬 안정적이에요" },
  { "id": 5,  "name": "다섯 층",      "half": 0.95, "tilt": 0.7,  "goal": 5,  "drops": 9,  "hold": 0, "wind": 0,   "friction": 1.6, "stack": 3, "masses": [2, 1, 1, 2, 1],       "tip": "한 기둥에 3개까지만 쌓을 수 있어요" },
  { "id": 6,  "name": "살랑바람",      "half": 0.95, "tilt": 0.68, "goal": 5,  "drops": 9,  "hold": 0, "wind": 1.6, "friction": 1.5, "stack": 3, "masses": [1, 2, 1, 2, 1],       "tip": "바람이 시소를 밀어요. 흔들림을 예상하세요" },
  { "id": 7,  "name": "무거운 손님",   "half": 0.92, "tilt": 0.66, "goal": 6,  "drops": 10, "hold": 0, "wind": 0,   "friction": 1.5, "stack": 3, "masses": [1, 1, 3, 1, 2, 1],    "tip": "빨간 블록은 무게 3 — 중심 가까이에" },
  { "id": 8,  "name": "좁은 발판",     "half": 0.86, "tilt": 0.64, "goal": 6,  "drops": 10, "hold": 0, "wind": 0,   "friction": 1.4, "stack": 3, "masses": [1, 2, 1, 2, 1, 2],    "tip": "끝에서 떨어지지 않게 조심하세요" },
  { "id": 9,  "name": "바람과 함께",   "half": 0.9,  "tilt": 0.64, "goal": 6,  "drops": 10, "hold": 0, "wind": 2.4, "friction": 1.3, "stack": 3, "masses": [1, 2, 2, 1, 2, 1],    "tip": "바람의 방향이 바뀌어요" },
  { "id": 10, "name": "첫 번째 고비",  "half": 0.86, "tilt": 0.6,  "goal": 7,  "drops": 11, "hold": 0, "wind": 2.2, "friction": 1.3, "stack": 3, "masses": [2, 1, 3, 1, 2, 1, 1], "tip": "한 번에 욕심내지 말고 균형부터" },
  { "id": 11, "name": "3초 버티기",   "half": 0.92, "tilt": 0.64, "goal": 5,  "drops": 9,  "hold": 3, "wind": 0,   "friction": 1.4, "stack": 3, "masses": [1, 2, 1, 2, 1],       "tip": "목표를 채운 뒤 3초를 버티면 클리어" },
  { "id": 12, "name": "무게의 법칙",   "half": 0.88, "tilt": 0.62, "goal": 6,  "drops": 10, "hold": 0, "wind": 1.8, "friction": 1.3, "stack": 3, "masses": [2, 1, 2, 2, 1, 1],    "tip": "무거운 블록은 중심 근처가 안전해요" },
  { "id": 13, "name": "미끄러운 시소", "half": 0.9,  "tilt": 0.58, "goal": 6,  "drops": 10, "hold": 0, "wind": 0,   "friction": 0.78, "stack": 3, "masses": [1, 2, 1, 2, 1, 2],  "tip": "많이 기울면 블록이 미끄러져요" },
  { "id": 14, "name": "거센 바람",     "half": 0.88, "tilt": 0.58, "goal": 6,  "drops": 10, "hold": 2, "wind": 3.2, "friction": 1.2, "stack": 3, "masses": [1, 2, 2, 1, 1, 2],    "tip": "바람이 멎는 순간을 노리세요" },
  { "id": 15, "name": "열다섯 계단",   "half": 0.84, "tilt": 0.56, "goal": 7,  "drops": 11, "hold": 0, "wind": 2.6, "friction": 1.1, "stack": 3, "masses": [2, 1, 2, 3, 1, 1, 2], "tip": "이제부터 진짜 밸런스" },
  { "id": 16, "name": "높이 쌓기",     "half": 0.82, "tilt": 0.56, "goal": 8,  "drops": 12, "hold": 0, "wind": 1.6, "friction": 1.2, "stack": 3, "masses": [1, 1, 2, 1, 2, 1, 2, 1], "tip": "기둥을 고르게 나눠 쓰세요" },
  { "id": 17, "name": "무거워진 하늘", "half": 0.82, "tilt": 0.54, "goal": 7,  "drops": 11, "hold": 0, "wind": 2.4, "friction": 1.0, "stack": 3, "masses": [2, 1, 3, 2, 1, 1, 2], "tip": "무게 3은 반대편 무게로 상쇄하세요" },
  { "id": 18, "name": "균형의 시간",   "half": 0.86, "tilt": 0.54, "goal": 6,  "drops": 10, "hold": 4, "wind": 2.0, "friction": 1.1, "stack": 3, "masses": [1, 2, 1, 2, 1, 2],    "tip": "4초를 버티면 클리어" },
  { "id": 19, "name": "좁고 미끄럽게", "half": 0.76, "tilt": 0.52, "goal": 7,  "drops": 11, "hold": 0, "wind": 0,   "friction": 0.7,  "stack": 3, "masses": [1, 2, 1, 2, 1, 2, 1], "tip": "작은 기울기도 블록을 밀어내요" },
  { "id": 20, "name": "스무 번째",     "half": 0.78, "tilt": 0.52, "goal": 7,  "drops": 11, "hold": 2, "wind": 3.0, "friction": 0.95, "stack": 3, "masses": [2, 1, 2, 2, 1, 3, 1], "tip": "20단계 돌파!" },
  { "id": 21, "name": "돌풍",          "half": 0.78, "tilt": 0.5,  "goal": 7,  "drops": 11, "hold": 0, "wind": 4.0, "friction": 1.0, "stack": 3, "masses": [1, 2, 1, 3, 1, 2, 2], "tip": "갑작스러운 돌풍을 조심하세요" },
  { "id": 22, "name": "단단한 땅",     "half": 0.8,  "tilt": 0.5,  "goal": 8,  "drops": 12, "hold": 0, "wind": 2.0, "friction": 1.5, "stack": 4, "masses": [2, 2, 1, 1, 3, 1, 2, 1], "tip": "마찰이 세서 미끄러지진 않아요" },
  { "id": 23, "name": "바람의 계곡",   "half": 0.76, "tilt": 0.5,  "goal": 7,  "drops": 11, "hold": 3, "wind": 3.6, "friction": 0.9, "stack": 3, "masses": [1, 2, 2, 1, 2, 1, 2], "tip": "버티는 동안에도 바람은 분다" },
  { "id": 24, "name": "한 발짝",       "half": 0.72, "tilt": 0.48, "goal": 7,  "drops": 10, "hold": 0, "wind": 2.4, "friction": 1.0, "stack": 3, "masses": [2, 1, 2, 1, 3, 1, 2], "tip": "낙하 횟수가 빠듯해요" },
  { "id": 25, "name": "미끄럼 주의",   "half": 0.74, "tilt": 0.48, "goal": 8,  "drops": 11, "hold": 0, "wind": 2.8, "friction": 0.65, "stack": 3, "masses": [1, 2, 1, 3, 1, 2, 1, 2], "tip": "기울기 15°만 넘어도 미끄러져요" },
  { "id": 26, "name": "무게 4",        "half": 0.78, "tilt": 0.5,  "goal": 7,  "drops": 11, "hold": 0, "wind": 2.2, "friction": 1.2, "stack": 3, "masses": [1, 4, 1, 2, 1, 2, 2], "tip": "보라 블록은 무게 4 — 아주 무거워요" },
  { "id": 27, "name": "버티기 장인",   "half": 0.8,  "tilt": 0.48, "goal": 6,  "drops": 10, "hold": 5, "wind": 3.4, "friction": 1.0, "stack": 3, "masses": [2, 1, 2, 1, 3, 1],    "tip": "5초를 버텨야 해요" },
  { "id": 28, "name": "끝자락",        "half": 0.7,  "tilt": 0.46, "goal": 7,  "drops": 10, "hold": 0, "wind": 2.6, "friction": 0.95, "stack": 3, "masses": [1, 2, 3, 1, 2, 1, 2], "tip": "시소 끝은 무서워요" },
  { "id": 29, "name": "거친 바다",     "half": 0.72, "tilt": 0.46, "goal": 8,  "drops": 11, "hold": 2, "wind": 4.4, "friction": 0.85, "stack": 3, "masses": [2, 1, 2, 3, 1, 1, 2, 1], "tip": "바람과 무게, 둘 다 조심" },
  { "id": 30, "name": "서른 고지",     "half": 0.74, "tilt": 0.46, "goal": 8,  "drops": 11, "hold": 3, "wind": 3.8, "friction": 0.9, "stack": 3, "masses": [1, 3, 2, 1, 2, 1, 3, 1], "tip": "30단계! 절반을 넘었어요" },
  { "id": 31, "name": "정밀한 손",     "half": 0.68, "tilt": 0.44, "goal": 8,  "drops": 11, "hold": 0, "wind": 3.0, "friction": 0.95, "stack": 3, "masses": [2, 1, 2, 2, 1, 3, 1, 2], "tip": "좁은 발판에 정확히" },
  { "id": 32, "name": "바람의 벽",     "half": 0.7,  "tilt": 0.44, "goal": 8,  "drops": 11, "hold": 2, "wind": 5.0, "friction": 0.9, "stack": 3, "masses": [1, 2, 1, 3, 2, 1, 2, 1], "tip": "바람이 아주 강해요" },
  { "id": 33, "name": "쌓고 또 쌓고",  "half": 0.66, "tilt": 0.42, "goal": 9,  "drops": 12, "hold": 0, "wind": 2.4, "friction": 1.1, "stack": 3, "masses": [1, 2, 1, 2, 1, 3, 1, 2, 1], "tip": "9개를 동시에 올려야 해요" },
  { "id": 34, "name": "미끄러진다",    "half": 0.68, "tilt": 0.42, "goal": 8,  "drops": 11, "hold": 0, "wind": 2.8, "friction": 0.6,  "stack": 3, "masses": [2, 1, 2, 1, 2, 1, 3, 1], "tip": "마찰이 아주 약해요" },
  { "id": 35, "name": "긴 버티기",    "half": 0.7,  "tilt": 0.42, "goal": 7,  "drops": 10, "hold": 5, "wind": 3.2, "friction": 0.95, "stack": 3, "masses": [1, 2, 2, 1, 3, 1, 2], "tip": "5초를 버텨야 해요" },
  { "id": 36, "name": "무게의 정점",   "half": 0.72, "tilt": 0.42, "goal": 8,  "drops": 11, "hold": 0, "wind": 3.2, "friction": 1.0, "stack": 3, "masses": [4, 1, 2, 1, 2, 1, 2, 1], "tip": "무게 4를 버틸 수 있나요?" },
  { "id": 37, "name": "외나무다리",    "half": 0.62, "tilt": 0.4,  "goal": 8,  "drops": 11, "hold": 0, "wind": 3.0, "friction": 0.85, "stack": 3, "masses": [1, 2, 1, 2, 1, 2, 1, 2], "tip": "아주 좁은 다리 위에서" },
  { "id": 38, "name": "폭풍전야",      "half": 0.64, "tilt": 0.4,  "goal": 8,  "drops": 11, "hold": 3, "wind": 5.4, "friction": 0.8, "stack": 3, "masses": [2, 1, 3, 1, 2, 1, 2, 1], "tip": "폭풍이 몰아쳐요" },
  { "id": 39, "name": "마지막 균형",   "half": 0.64, "tilt": 0.38, "goal": 9,  "drops": 12, "hold": 2, "wind": 4.0, "friction": 0.85, "stack": 3, "masses": [1, 3, 2, 1, 2, 1, 3, 1, 2], "tip": "마지막 직전!" },
  { "id": 40, "name": "시소의 왕",     "half": 0.64, "tilt": 0.38, "goal": 9,  "drops": 12, "hold": 4, "wind": 4.8, "friction": 0.75, "stack": 3, "masses": [2, 1, 3, 2, 1, 2, 1, 3, 1], "tip": "모든 것을 시험하는 마지막 스테이지" }
];
