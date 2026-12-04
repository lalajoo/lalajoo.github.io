/* =====================================================================
   한 손 서바이버 · ONE-HAND SURVIVOR — 규칙 코어
   DOM 을 모르는 순수 함수/데이터만 담는다. game.js 가 이 코어를 사용하고,
   tools/model.py 가 같은 표를 읽어 규칙을 재현·검증한다.
   ===================================================================== */
var OS = (function () {
  'use strict';

  var TUNING = {
    playerR: 15,
    baseSpeed: 198,
    baseHp: 100,
    baseMagnet: 82,
    pickupR: 17,
    joystickMax: 64,
    joystickDead: 7,
    iframes: 1.0,
    maxEnemies: 150,
    maxLevel: 40,
    arenaR: 820,
    bossBannerTime: 2.2,
    clearDelay: 1.35
  };

  /* 무기 6종 — 레벨 1~5 의 수치를 표로 고정 (JS/Python 동일) */
  var WEAPONS = {
    bolt: {
      name: '매직 볼트', short: '볼트', color: '#5cc8ff', max: 5,
      damage: [16, 21, 26, 31, 37], cd: [0.70, 0.64, 0.58, 0.52, 0.46],
      count: [1, 1, 2, 2, 3], speed: [540, 560, 580, 600, 620], range: [470, 490, 510, 530, 550],
      desc: '가장 가까운 적을 향해 빛의 볼트를 쏜다'
    },
    sword: {
      name: '회전 수호검', short: '수호검', color: '#ffd45e', max: 5,
      damage: [12, 16, 20, 25, 30], orbit: [48, 54, 60, 66, 72],
      spin: [2.6, 2.8, 3.0, 3.2, 3.4], count: [1, 2, 2, 3, 3], tick: 0.42,
      desc: '내 주위를 도는 검으로 닿는 적을 벤다'
    },
    lightning: {
      name: '체인 라이트닝', short: '라이트닝', color: '#b78bff', max: 5,
      damage: [20, 28, 36, 45, 55], cd: [2.3, 2.1, 1.9, 1.7, 1.5],
      chains: [2, 3, 3, 4, 5], range: [250, 265, 280, 295, 310], chainRange: 150,
      desc: '번개가 적을 옮겨 타며 연쇄로 내리친다'
    },
    axe: {
      name: '부메랑 도끼', short: '도끼', color: '#ff9a5c', max: 5,
      damage: [18, 24, 31, 38, 46], cd: [1.7, 1.55, 1.4, 1.25, 1.1],
      count: [1, 1, 2, 2, 3], speed: [400, 420, 440, 460, 480], reach: [210, 230, 250, 270, 290],
      desc: '적에게 도끼를 던져 관통하고 되돌아온다'
    },
    flame: {
      name: '화염 장판', short: '화염', color: '#ff7a4d', max: 5,
      damage: [6, 8, 11, 14, 18], cd: [3.2, 3.0, 2.8, 2.6, 2.4],
      radius: [54, 62, 70, 78, 86], duration: [2.6, 2.9, 3.2, 3.5, 3.8], tick: 0.4,
      desc: '적 무리 밑에 불길이 타오르는 장판을 만든다'
    },
    aura: {
      name: '성광 오라', short: '오라', color: '#7df0c8', max: 5,
      damage: [5, 7, 9, 12, 15], radius: [64, 74, 84, 94, 104], tick: 0.5,
      desc: '몸에서 빛이 퍼져 주위 적을 계속 태운다'
    }
  };

  var WEAPON_IDS = ['bolt', 'sword', 'lightning', 'axe', 'flame', 'aura'];

  /* 패시브 4종 */
  var PASSIVES = {
    magnet: { name: '자석 범위', short: '자석', color: '#35d0e8', per: 22, max: 5, desc: '경험치 젬 흡수 범위 +22' },
    speed: { name: '이동 속도', short: '이속', color: '#7ed957', per: 0.07, max: 5, desc: '이동 속도 +7%' },
    power: { name: '공격력', short: '공격', color: '#ff6b8b', per: 0.10, max: 5, desc: '모든 무기 피해 +10%' },
    vitality: { name: '최대 체력', short: '체력', color: '#ffb347', per: 14, max: 5, desc: '최대 체력 +14, 즉시 회복' }
  };

  var PASSIVE_IDS = ['magnet', 'speed', 'power', 'vitality'];

  /* 적 6종 */
  var ENEMIES = {
    slime: { name: '슬라임', hp: 12, speed: 64, dmg: 4, r: 13, xp: 1, gold: 0.20, color: '#7fd35a' },
    wisp: { name: '불꽃 정령', hp: 9, speed: 118, dmg: 4, r: 10, xp: 1, gold: 0.14, color: '#ffd166' },
    goblin: { name: '고블린', hp: 26, speed: 84, dmg: 6, r: 14, xp: 2, gold: 0.30, color: '#e08a4a' },
    skeleton: { name: '해골 병사', hp: 40, speed: 72, dmg: 8, r: 15, xp: 3, gold: 0.42, color: '#eae7da' },
    brute: { name: '투구 오크', hp: 98, speed: 56, dmg: 13, r: 22, xp: 6, gold: 1.00, color: '#8a6bd1' },
    boss: { name: '숲의 수호자', hp: 1200, speed: 58, dmg: 20, r: 46, xp: 30, gold: 25, color: '#ff6b8b' }
  };

  /* 스테이지 3종 */
  var STAGES = [
    { id: 'meadow', name: '입문 초원', sub: '2분 30초 · 숲의 수호자', duration: 150, bossAt: 120, hpMul: 1.00, spawnMul: 1.00, tier: 0, bossHp: 1200, reward: 90, tone: 'meadow' },
    { id: 'ruins', name: '고대 유적', sub: '3분 30초 · 강화 웨이브', duration: 210, bossAt: 175, hpMul: 1.50, spawnMul: 1.30, tier: 30, bossHp: 2600, reward: 170, tone: 'ruins' },
    { id: 'endless', name: '무한 생존', sub: '100초마다 보스 · 끝없이', duration: 0, bossAt: 100, hpMul: 1.15, spawnMul: 1.0, tier: 45, bossHp: 2200, reward: 0, tone: 'endless' }
  ];

  /* 영구 강화 4종 (골드 사용) */
  var PERMS = {
    atk: { name: '공격 훈련', short: '공격', per: 0.06, max: 10, desc: '모든 무기 피해 +6%', cost: [40, 65, 100, 150, 225, 330, 480, 700, 1000, 1400] },
    hp: { name: '체력 단련', short: '체력', per: 8, max: 10, desc: '최대 체력 +8', cost: [35, 55, 85, 130, 195, 285, 415, 600, 860, 1200] },
    magnet: { name: '자석 손길', short: '자석', per: 8, max: 8, desc: '젬 흡수 범위 +8', cost: [30, 50, 80, 120, 180, 260, 370, 520] },
    speed: { name: '가벼운 발', short: '이속', per: 0.03, max: 8, desc: '이동 속도 +3%', cost: [45, 70, 110, 165, 240, 340, 480, 660] }
  };

  var PERM_IDS = ['atk', 'hp', 'magnet', 'speed'];

  /* ---------- 규칙 함수 ---------- */

  function xpToNext(level) {
    return 5 + (level - 1) * 4 + Math.floor((level - 1) * (level - 1) * 0.6);
  }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /* 터치 시작점 기준 플로팅 조이스틱 벡터 */
  function joystick(dx, dy) {
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len <= TUNING.joystickDead) return { x: 0, y: 0, mag: 0 };
    var m = Math.min(len, TUNING.joystickMax);
    return { x: dx / len, y: dy / len, mag: m / TUNING.joystickMax };
  }

  function circleHit(ax, ay, ar, bx, by, br) {
    var dx = ax - bx, dy = ay - by, r = ar + br;
    return dx * dx + dy * dy <= r * r;
  }

  /* range 안에서 가장 가까운 적 index (없으면 -1) */
  function nearestEnemy(px, py, enemies, range) {
    var best = -1, bestD = range * range;
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e.alive) continue;
      var dx = e.x - px, dy = e.y - py, d = dx * dx + dy * dy;
      if (d <= bestD) { bestD = d; best = i; }
    }
    return best;
  }

  function weaponStats(id, level) {
    var w = WEAPONS[id];
    var i = clamp(level, 1, w.max) - 1;
    var out = {};
    for (var k in w) {
      if (Array.isArray(w[k])) out[k] = w[k][i];
      else out[k] = w[k];
    }
    out.level = clamp(level, 1, w.max);
    return out;
  }

  function weaponDamage(id, level, powerMul) {
    return weaponStats(id, level).damage * powerMul;
  }

  function passiveBonus(id, level) {
    if (!level) return id === 'speed' ? 1 : 0;
    var p = PASSIVES[id];
    if (id === 'speed') return 1 + p.per * level;
    return p.per * level;
  }

  function magnetRadius(passiveLevel, permLevel) {
    return TUNING.baseMagnet + passiveBonus('magnet', passiveLevel) + PERMS.magnet.per * permLevel;
  }

  function maxHp(vitalityLevel, permHpLevel) {
    return TUNING.baseHp + passiveBonus('vitality', vitalityLevel) + PERMS.hp.per * permHpLevel;
  }

  function speedMul(speedLevel, permSpeedLevel) {
    return passiveBonus('speed', speedLevel) * (1 + PERMS.speed.per * permSpeedLevel);
  }

  function powerMul(powerLevel, permAtkLevel) {
    return 1 + passiveBonus('power', powerLevel) + PERMS.atk.per * permAtkLevel;
  }

  /* 적 능력치: 시간에 따라 완만하게 상승 */
  function enemyStats(type, stageIdx, t) {
    var e = ENEMIES[type];
    var st = STAGES[clamp(stageIdx, 0, STAGES.length - 1)];
    var ramp = stageIdx === 2 ? 1.45 : 1;
    var timeMul = 1 + t * 0.008 * ramp;
    var speedMulT = 1 + Math.min(t, 240) * 0.0007;
    if (type === 'boss') {
      return { hp: e.hp * st.hpMul, speed: e.speed, dmg: e.dmg, r: e.r, xp: e.xp, gold: e.gold, color: e.color, name: e.name };
    }
    return {
      hp: e.hp * st.hpMul * timeMul,
      speed: e.speed * speedMulT,
      dmg: e.dmg * (1 + t * 0.003),
      r: e.r, xp: e.xp, gold: e.gold, color: e.color, name: e.name
    };
  }

  function bossScaleHp(stageIdx, cycle) {
    var st = STAGES[clamp(stageIdx, 0, STAGES.length - 1)];
    if (stageIdx === 2) return st.bossHp * Math.pow(1.35, cycle);
    return st.bossHp;
  }

  function spawnRate(t, stageIdx) {
    var st = STAGES[clamp(stageIdx, 0, STAGES.length - 1)];
    var ramp = stageIdx === 2 ? (1 + Math.min(t, 600) / 220) : 1;
    return Math.min(stageIdx === 2 ? 9 : 5.2, (2.0 + t * 0.036) * st.spawnMul * ramp);
  }

  /* 시간대별 웨이브 표 — [type, weight] 누적 선택 */
  function waveTable(t) {
    if (t < 20) return [['slime', 1]];
    if (t < 45) return [['slime', 0.82], ['wisp', 0.18]];
    if (t < 80) return [['slime', 0.55], ['wisp', 0.25], ['goblin', 0.20]];
    if (t < 120) return [['slime', 0.32], ['wisp', 0.18], ['goblin', 0.34], ['skeleton', 0.16]];
    if (t < 170) return [['slime', 0.18], ['wisp', 0.12], ['goblin', 0.38], ['skeleton', 0.26], ['brute', 0.06]];
    return [['slime', 0.10], ['wisp', 0.10], ['goblin', 0.34], ['skeleton', 0.30], ['brute', 0.16]];
  }

  function pickEnemy(t, stageIdx, r) {
    var st = STAGES[clamp(stageIdx, 0, STAGES.length - 1)];
    var table = waveTable(t + st.tier);
    var total = 0, i;
    for (i = 0; i < table.length; i++) total += table[i][1];
    var acc = 0, x = clamp(r, 0, 0.999999) * total;
    for (i = 0; i < table.length; i++) {
      acc += table[i][1];
      if (x < acc) return table[i][0];
    }
    return table[table.length - 1][0];
  }

  function isCleared(stageIdx, bossDefeated) {
    return stageIdx !== 2 && !!bossDefeated;
  }

  function permCost(id, level) {
    var p = PERMS[id];
    if (level >= p.max) return null;
    return p.cost[level];
  }

  /* -------------------- 디버그/테스트용 순수 함수 묶음 -------------------- */
  function ruleVector() {
    var out = { xp: [], joystick: [], nearest: [], weapon: [], passive: {}, enemy: [], spawn: [], wave: [], pick: [], perm: {}, maxHp: [], clear: [] };
    var lv;
    for (lv = 1; lv <= 40; lv++) out.xp.push(xpToNext(lv));
    var joy = [[0, 0], [4, 3], [30, 40], [64, 0], [100, -100], [-12, 5]];
    for (var i = 0; i < joy.length; i++) out.joystick.push(joystick(joy[i][0], joy[i][1]));
    var foes = [{ x: 100, y: 0, r: 12, alive: true }, { x: 0, y: 60, r: 12, alive: true }, { x: 300, y: 0, r: 12, alive: true }, { x: 10, y: 10, r: 12, alive: false }];
    out.nearest.push(nearestEnemy(0, 0, foes, 400), nearestEnemy(0, 0, foes, 50));
    for (var id in WEAPONS) {
      for (lv = 1; lv <= 5; lv++) out.weapon.push(weaponStats(id, lv).damage);
    }
    for (var pid in PASSIVES) out.passive[pid] = [passiveBonus(pid, 0), passiveBonus(pid, 1), passiveBonus(pid, 5)];
    var times = [0, 19, 25, 60, 100, 150, 200];
    for (var s = 0; s < 3; s++) {
      for (var ti = 0; ti < times.length; ti++) {
        var es = enemyStats('goblin', s, times[ti]);
        out.enemy.push([Math.round(es.hp * 1000) / 1000, Math.round(es.speed * 1000) / 1000, Math.round(es.dmg * 1000) / 1000]);
        out.spawn.push(Math.round(spawnRate(times[ti], s) * 10000) / 10000);
        out.pick.push(pickEnemy(times[ti], s, 0.37));
      }
    }
    out.wave.push(waveTable(0), waveTable(30), waveTable(60), waveTable(100), waveTable(140), waveTable(180));
    for (var p2 in PERMS) out.perm[p2] = [permCost(p2, 0), permCost(p2, 3), permCost(p2, PERMS[p2].max - 1), permCost(p2, PERMS[p2].max)];
    out.maxHp.push(maxHp(0, 0), maxHp(5, 10), maxHp(2, 3));
    out.clear.push(isCleared(0, false), isCleared(0, true), isCleared(1, true), isCleared(2, true));
    return out;
  }

  return {
    TUNING: TUNING,
    WEAPONS: WEAPONS, WEAPON_IDS: WEAPON_IDS,
    PASSIVES: PASSIVES, PASSIVE_IDS: PASSIVE_IDS,
    ENEMIES: ENEMIES, STAGES: STAGES, PERMS: PERMS, PERM_IDS: PERM_IDS,
    xpToNext: xpToNext, clamp: clamp, joystick: joystick, circleHit: circleHit,
    nearestEnemy: nearestEnemy, weaponStats: weaponStats, weaponDamage: weaponDamage,
    passiveBonus: passiveBonus, magnetRadius: magnetRadius, maxHp: maxHp,
    speedMul: speedMul, powerMul: powerMul, enemyStats: enemyStats,
    bossScaleHp: bossScaleHp, spawnRate: spawnRate, waveTable: waveTable,
    pickEnemy: pickEnemy, isCleared: isCleared, permCost: permCost, ruleVector: ruleVector
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = OS;
