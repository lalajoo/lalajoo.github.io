/* ============================================================================
 * SEESAW BALANCE — 물리 튜닝 상수
 * 이 파일의 값은 verify_game.py 가 그대로 읽어 파이썬 시뮬레이션에 사용합니다.
 * 숫자를 바꾸면 자동 검증이 같은 값으로 다시 돌아갑니다.
 * ========================================================================== */
window.SEESAW_TUNING = {
  "DT": 0.008333333333333333,
  "G": 9.8,
  "SPRING": 42,
  "ZETA": 0.62,
  "INERTIA_BASE": 0.22,
  "PLANK_MASS": 2.2,
  "MAX_OMEGA": 6,
  "MAX_THETA": 1.6,
  "MU_STATIC": 0.34,
  "MU_KINETIC": 0.24,
  "SLIDE_STOP": 0.02,
  "MAX_SLIDE": 2.6,
  "WIND_FREQ": 1.7,
  "LAND_KICK": 0.22,
  "LAND_KICK_MAX": 0.85,
  "MAX_STACK_DEFAULT": 3,
  "BLOCK_SPECS": {
    "1": { "w": 0.185, "h": 0.135, "color": "#5fe0bd" },
    "2": { "w": 0.225, "h": 0.15, "color": "#ffc65c" },
    "3": { "w": 0.275, "h": 0.165, "color": "#ff7e90" },
    "4": { "w": 0.33, "h": 0.18, "color": "#b3a4ff" }
  }
};
