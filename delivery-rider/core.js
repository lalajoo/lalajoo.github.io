/* =====================================================================
   우리 동네 배달 라이더 · OUR TOWN DELIVERY RIDER
   core.js — 게임 데이터와 규칙 (DOM 없음 · 그대로 테스트 가능)
   ===================================================================== */
(function (global) {
  'use strict';

  const CONFIG = {
    version: '1.0.0',
    saveKey: 'otdr.save.v1',
    lanes: 3,
    playerY: 0.76,          // 화면 높이에서 라이더가 있는 위치(0~1)
    viewMeters: 62,         // 화면에 보이는 앞쪽 거리(m)
    baseSpeed: 11.5,        // m/s
    speedLv: [0, 1.2, 2.4, 3.6, 4.8],
    boostMul: 1.55,
    boostTime: 2.1,
    boostCooldown: 5.2,
    feverMul: 1.3,
    feverTime: 9,
    hitSlow: 1.25,
    hitMul: 0.55,
    tempStart: 100,
    tempFloor: 4,
    tempBase: 14,           // 기본 장비로 깨끗하게 달렸을 때 잃는 온도
    starBands: [88, 76, 62, 45],
    pickupWindow: 9,
    doorWindow: 8,
    perfectLaneTemp: 3,
    doorLaneTemp: 2,
    hitTemp: 6,
    coinValue: 3,
    tipCoinValue: 9,
    heatValue: 6,
    magnetLane: 2,
    feverPerStar: 5.5,
    comboStep: 0.1,
  };

  const STAR_LABELS = ['', '식었어요', '미지근', '따뜻', '뜨끈뜨끈', '완벽 배달'];

  /* ---------------------------------------------------------------- 음식 12종 */
  const FOODS = [
    { id: 'chicken',  name: '치킨',       emoji: '🍗', keep: 1.00, tipBonus: 0.10, tag: '바삭함이 생명' },
    { id: 'pizza',    name: '피자',       emoji: '🍕', keep: 0.95, tipBonus: 0.06, tag: '치즈가 굳으면 끝' },
    { id: 'tteok',    name: '떡볶이',     emoji: '🍢', keep: 0.90, tipBonus: 0.08, tag: '국물이 핵심' },
    { id: 'jjajang',  name: '짜장면',     emoji: '🍜', keep: 0.82, tipBonus: 0.05, tag: '면이 붇지 않게' },
    { id: 'burger',   name: '버거',       emoji: '🍔', keep: 0.92, tipBonus: 0.06, tag: '번이 촉촉해야' },
    { id: 'sushi',    name: '초밥',       emoji: '🍣', keep: 0.78, tipBonus: 0.12, tag: '신선함이 전부' },
    { id: 'pasta',    name: '파스타',     emoji: '🍝', keep: 0.84, tipBonus: 0.07, tag: '알단테 유지' },
    { id: 'bungeo',   name: '붕어빵',     emoji: '🐟', keep: 1.12, tipBonus: 0.05, tag: '따뜻할 때 팥이 맛' },
    { id: 'coffee',   name: '커피',       emoji: '☕', keep: 0.86, tipBonus: 0.09, tag: '식으면 쓴맛' },
    { id: 'cake',     name: '케이크',     emoji: '🍰', keep: 0.80, tipBonus: 0.10, tag: '크림이 녹기 전에' },
    { id: 'salad',    name: '샐러드',     emoji: '🥗', keep: 1.05, tipBonus: 0.04, tag: '아삭함 유지' },
    { id: 'icecream', name: '아이스크림', emoji: '🍦', keep: 0.72, tipBonus: 0.15, tag: '녹으면 끝' },
  ];

  /* --------------------------------------------------------------- 구역 5곳 */
  const DISTRICTS = [
    { id: 'sunny',  name: '햇살 주택가',    short: '햇살',  emoji: '🏡', blurb: '낮잠 자는 고양이가 많은 동네',
      sky: '#fff3d9', grass: '#e7f4cf', road: '#ffeccf', wall: '#ffe1b8', accent: '#ffb45e', speedMul: 1.00 },
    { id: 'campus', name: '대학가 골목',    short: '대학가', emoji: '🎒', blurb: '시험 기간엔 야식이 폭주한다',
      sky: '#eaf3ff', grass: '#ddf0e4', road: '#ffeed6', wall: '#d9e8ff', accent: '#7aa9e8', speedMul: 1.03 },
    { id: 'beach',  name: '해변 카페거리',  short: '해변',  emoji: '🌊', blurb: '파도 소리와 커피 향',
      sky: '#e2f6ff', grass: '#e8f7dd', road: '#fff0da', wall: '#c9edf5', accent: '#51bdd6', speedMul: 1.06 },
    { id: 'office', name: '오피스 타운',    short: '오피스', emoji: '🏢', blurb: '회의는 길고 점심은 짧다',
      sky: '#eef0fb', grass: '#e3eedd', road: '#f7ecd9', wall: '#dfe1f5', accent: '#8a8fd6', speedMul: 1.09 },
    { id: 'night',  name: '야시장 거리',    short: '야시장', emoji: '🏮', blurb: '네온이 켜지면 배달이 몰린다',
      sky: '#2b2440', grass: '#3b3355', road: '#5b5270', wall: '#6b5f86', accent: '#ff9f6b', speedMul: 1.12, night: true },
  ];

  /* --------------------------------------------------- 미션 25개 (5구역 × 5개) */
  // [구역, 음식, 가게, 손님, 픽업거리, 배달거리, 목표별, 장애물간격, 장애물확률]
  const MISSION_TABLE = [
    ['sunny',  'chicken', '햇살치킨',       '101호 김민수',      78, 88, 2, 999, 0.00],
    ['sunny',  'tteok',   '동네분식',       '202호 박서연',      90, 104, 2, 46, 0.45],
    ['sunny',  'pizza',   '반짝피자',       '별빛빌라 3호',     102, 120, 3, 40, 0.58],
    ['sunny',  'bungeo',  '겨울붕어빵',     '행복아파트 102동', 112, 134, 3, 36, 0.66],
    ['sunny',  'coffee',  '햇살카페',       '101호 할머니',     126, 150, 3, 32, 0.74],

    ['campus', 'jjajang', '골목짜장',       '기숙사 302호',     120, 132, 3, 34, 0.62],
    ['campus', 'burger',  '캠퍼스버거',     '공대 2호관',       132, 148, 3, 32, 0.68],
    ['campus', 'pasta',   '파스타공방',     '미대 앞 하숙집',   144, 162, 3, 30, 0.74],
    ['campus', 'sushi',   '초밥한상',       '학생회관',         154, 176, 4, 28, 0.78],
    ['campus', 'tteok',   '분식이모',       '자취방 201호',     164, 186, 4, 27, 0.80],

    ['beach',  'sushi',   '바다초밥',       '해변 2호 펜션',    150, 168, 3, 30, 0.70],
    ['beach',  'coffee',  '파도커피',       '서핑하우스',       162, 182, 3, 29, 0.74],
    ['beach',  'cake',    '등대케이크',     '해안가 8호',       172, 196, 4, 27, 0.78],
    ['beach',  'salad',   '싱그러운샐러드', '오션뷰 1201호',    182, 208, 4, 26, 0.80],
    ['beach',  'pasta',   '노을파스타',     '해변 5호',         192, 220, 4, 25, 0.82],

    ['office', 'burger',  '오피스버거',     '타워 15층 김팀장',  174, 192, 3, 28, 0.72],
    ['office', 'salad',   '샐러드데이',     '타워 9층 회의실',   186, 206, 4, 27, 0.76],
    ['office', 'coffee',  '모닝커피',       '타워 3층 데스크',   196, 218, 4, 26, 0.80],
    ['office', 'sushi',   '비즈니스초밥',   '타워 21층 이사님',  206, 230, 4, 25, 0.82],
    ['office', 'pizza',   '야근피자',       '타워 12층 개발팀',  216, 242, 4, 24, 0.84],

    ['night',  'chicken', '야시장통닭',     '포장마차 뒤 3호',   190, 208, 3, 27, 0.74],
    ['night',  'tteok',   '달빛떡볶이',     '골목 7호',         200, 220, 4, 26, 0.78],
    ['night',  'bungeo',  '별밤붕어빵',     '버스정류장 앞',     210, 232, 4, 25, 0.82],
    ['night',  'icecream','반짝아이스크림', '놀이터 옆 5호',     220, 244, 4, 24, 0.84],
    ['night',  'jjajang', '심야짜장',       '야시장 입구 1호',   230, 252, 4, 23, 0.86],
  ];

  const OBSTACLES = [
    { id: 'sign',   name: '공사 표지판', emoji: '🚧', weight: 3, temp: 1.0, w: 30, h: 34 },
    { id: 'puddle', name: '웅덩이',      emoji: '💧', weight: 3, temp: 0.6, w: 44, h: 26 },
    { id: 'car',    name: '서행 차량',   emoji: '🚗', weight: 3, temp: 1.2, w: 40, h: 60 },
    { id: 'bike',   name: '자전거',      emoji: '🚲', weight: 2, temp: 0.8, w: 26, h: 46 },
  ];

  const UPGRADES = [
    { id: 'speed',  name: '최고 속도',  emoji: '💨', desc: '스쿠터 최고 속도 +1.2 m/s', max: 4, costs: [120, 260, 480, 800] },
    { id: 'bag',    name: '보온 가방',  emoji: '🎒', desc: '음식 온도 유지력 +8%',      max: 4, costs: [100, 220, 420, 700] },
    { id: 'magnet', name: '코인 자석',  emoji: '🧲', desc: '옆 차선 코인까지 끌어당김', max: 4, costs: [80, 180, 340, 560] },
    { id: 'bumper', name: '튼튼 범퍼',  emoji: '🛡️', desc: '충돌 피해 -12% · 감속 완화', max: 4, costs: [90, 200, 380, 640] },
  ];

  const SKINS = [
    { id: 'mint',   name: '클래식 민트',  cost: 0,    body: '#7fd3b5', accent: '#48a98a', box: '#ffc247' },
    { id: 'sport',  name: '빨간 스포츠',  cost: 400,  body: '#ff8a70', accent: '#d95b45', box: '#ffd166' },
    { id: 'box',    name: '노란 배달통',  cost: 700,  body: '#ffc94d', accent: '#dfa22a', box: '#ff8f7a' },
    { id: 'rocket', name: '우주 로켓',    cost: 1200, body: '#9b8cff', accent: '#6f5dd6', box: '#7fe0d0' },
  ];

  /* ------------------------------------------------------------------ 유틸 */
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function dayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function starsForTemp(t) {
    const b = CONFIG.starBands;
    if (t >= b[0]) return 5;
    if (t >= b[1]) return 4;
    if (t >= b[2]) return 3;
    if (t >= b[3]) return 2;
    return 1;
  }

  function starLabel(n) { return STAR_LABELS[clamp(Math.round(n), 0, 5)] || ''; }

  function money(n) { return Math.round(n / 100) * 100; }

  function tipFor(food, stars, temp, combo) {
    const base = 1000 + stars * 700 + Math.round(temp) * 10;
    const bonus = 1 + (food ? food.tipBonus : 0);
    const cmb = 1 + Math.min(1, Math.max(0, (combo || 1) - 1) * CONFIG.comboStep);
    return money(base * bonus * cmb);
  }

  function foodDecayMul(food) {
    const k = food && food.keep ? food.keep : 1;
    return 1 / (k * k);
  }

  /* --------------------------------------------------------------- 미션 생성 */
  const MISSIONS = [];
  (function buildMissions() {
    const perDistrict = {};
    MISSION_TABLE.forEach(function (row, i) {
      const d = DISTRICTS.find(function (x) { return x.id === row[0]; });
      const di = DISTRICTS.indexOf(d);
      perDistrict[di] = (perDistrict[di] || 0) + 1;
      const no = perDistrict[di];
      const leg = row[5];
      const pace = leg / (CONFIG.baseSpeed * d.speedMul);
      const m = {
        id: 'm' + (i + 1),
        index: i,
        district: d.id,
        districtIndex: di,
        no: no,
        food: row[1],
        store: row[2],
        customer: row[3],
        pickup: row[4],
        leg: leg,
        targetStars: row[6],
        gap: row[7],
        block: row[8],
        paceTime: pace,
        timeLimit: Math.round(pace * (1.30 - Math.min(0.12, i * 0.005)) * 10) / 10,
        seed: 7919 * (i + 1) + 13,
        speedMul: d.speedMul,
      };
      m.label = d.short + ' ' + m.no;
      MISSIONS.push(m);
      d.missions = d.missions || [];
      d.missions.push(m);
    });
  })();

  function missionById(id) {
    return MISSIONS.find(function (m) { return m.id === id; }) || MISSIONS[0];
  }

  function missionAt(di, no) { return DISTRICTS[di].missions[no]; }

  /* ------------------------------------------------------------------ 저장 */
  function defaultSave() {
    return {
      v: 1,
      coins: 0,
      stars: {},
      upgrades: { speed: 0, bag: 0, magnet: 0, bumper: 0 },
      skins: ['mint'],
      skin: 'mint',
      dex: {},
      today: { date: '', deliveries: 0, earnings: 0, stars: 0, bestTip: 0, coins: 0, missions: [] },
      total: { deliveries: 0, earnings: 0 },
      best: { earnings: 0, stars: 0, deliveries: 0 },
      perfectStreak: 0,
      feverReady: false,
      peakBest: 0,
      muted: false,
      seenIntro: false,
    };
  }

  function normalizeSave(raw) {
    const base = defaultSave();
    if (!raw || typeof raw !== 'object') return base;
    const s = Object.assign(base, raw);
    s.upgrades = Object.assign({ speed: 0, bag: 0, magnet: 0, bumper: 0 }, raw.upgrades || {});
    Object.keys(s.upgrades).forEach(function (k) {
      s.upgrades[k] = clamp(Number(s.upgrades[k]) || 0, 0, 4);
    });
    s.stars = raw.stars && typeof raw.stars === 'object' ? raw.stars : {};
    s.dex = raw.dex && typeof raw.dex === 'object' ? raw.dex : {};
    s.skins = Array.isArray(raw.skins) && raw.skins.length ? raw.skins : ['mint'];
    if (!SKINS.some(function (k) { return k.id === s.skin; })) s.skin = 'mint';
    s.coins = Math.max(0, Number(raw.coins) || 0);
    s.today = Object.assign(defaultSave().today, raw.today || {});
    s.total = Object.assign(defaultSave().total, raw.total || {});
    s.best = Object.assign(defaultSave().best, raw.best || {});
    return s;
  }

  function loadSave(storage) {
    try {
      const st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (!st) return defaultSave();
      const raw = st.getItem(CONFIG.saveKey);
      return normalizeSave(raw ? JSON.parse(raw) : null);
    } catch (e) {
      return defaultSave();
    }
  }

  function saveSave(save, storage) {
    try {
      const st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (st) st.setItem(CONFIG.saveKey, JSON.stringify(save));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ------------------------------------------------------------- 해금 판정 */
  function missionUnlocked(save, mission) {
    if (!mission) return false;
    if (mission.districtIndex === 0) {
      return mission.no === 1 || (save.stars[DISTRICTS[0].missions[mission.no - 2].id] || 0) >= 1;
    }
    const prev = DISTRICTS[mission.districtIndex - 1];
    const prevDone = prev.missions.every(function (m) { return (save.stars[m.id] || 0) >= 1; });
    if (!prevDone) return false;
    return mission.no === 1 || (save.stars[DISTRICTS[mission.districtIndex].missions[mission.no - 2].id] || 0) >= 1;
  }

  function districtUnlocked(save, di) {
    if (di <= 0) return true;
    const prev = DISTRICTS[di - 1];
    return prev.missions.every(function (m) { return (save.stars[m.id] || 0) >= 1; });
  }

  function nextMission(save) {
    for (let i = 0; i < MISSIONS.length; i++) {
      const m = MISSIONS[i];
      if (missionUnlocked(save, m) && !(save.stars[m.id] >= 1)) return m;
    }
    return MISSIONS[MISSIONS.length - 1];
  }

  function totalStars(save) {
    return MISSIONS.reduce(function (a, m) { return a + (save.stars[m.id] || 0); }, 0);
  }

  function comboMultiplier(streak) {
    return 1 + Math.min(1, Math.max(0, (streak || 1) - 1) * CONFIG.comboStep);
  }

  /* =================================================================
     DeliveryRun — 한 번의 배달(한 미션) 상태 기계
     ================================================================= */
  class DeliveryRun {
    constructor(mission, save, opts) {
      opts = opts || {};
      this.mission = mission;
      this.save = save || defaultSave();
      this.food = FOODS.find(function (f) { return f.id === mission.food; }) || FOODS[0];
      this.district = DISTRICTS[mission.districtIndex];
      this.rng = mulberry32(mission.seed + (opts.seedOffset || 0));
      this.peak = !!opts.peak;

      this.lane = 1;
      this.laneF = 1;
      this.distance = 0;
      this.elapsed = 0;
      this.deliverElapsed = 0;
      this.phase = 'pickup';            // pickup → deliver → done
      this.temp = CONFIG.tempStart;
      this.tempActive = false;
      this.coins = 0;
      this.coinCount = 0;
      this.hits = 0;
      this.pickedUp = false;
      this.delivered = false;
      this.pulledOver = 0;
      this.boostUntil = -1;
      this.boostReadyAt = 0;
      this.hitUntil = -1;
      this.feverUntil = opts.feverStart ? CONFIG.feverTime : -1;
      this.events = [];
      this.finished = false;
      this.result = null;
      this.shake = 0;
      this.streak = opts.streak || 1;

      const up = this.save.upgrades || {};
      this.speedBonus = CONFIG.speedLv[clamp(up.speed || 0, 0, 4)];
      this.bagLv = clamp(up.bag || 0, 0, 4);
      this.magnetLv = clamp(up.magnet || 0, 0, 4);
      this.bumperLv = clamp(up.bumper || 0, 0, 4);

      this.shop = { at: mission.pickup, lane: Math.floor(this.rng() * 3), done: false };
      this.door = { at: mission.pickup + mission.leg, lane: Math.floor(this.rng() * 3), done: false };
      if (this.peak) {
        // 무한 모드는 픽업이 짧고 배달이 계속 이어진다
        this.shop.at = 46 + Math.floor(this.rng() * 20);
        this.door.at = this.shop.at + mission.leg;
        this.timeLimit = Math.round((mission.leg / (CONFIG.baseSpeed * mission.speedMul)) * 1.42 * 10) / 10;
      }
      this.timeLimit = this.peak ? this.timeLimit : mission.timeLimit;
      this.obstacles = [];
      this.pickups = [];
      this.decor = [];
      this.buildRoad();
    }

    /* ---------------------------------------------------- 도로 위 물건 배치 */
    buildRoad() {
      const rng = this.rng;
      const shopAt = this.shop.at;
      const doorAt = this.door.at;
      const used = [];   // 가까운 거리에서 3차선을 모두 막지 않도록 기록

      function lanesNear(dist) {
        return used.filter(function (u) { return Math.abs(u.at - dist) < 7; })
          .reduce(function (acc, u) { return acc.concat(u.lanes); }, []);
      }

      let d = 34;
      const gap = this.mission.gap;
      const block = this.mission.block;
      let guard = 0;
      while (d < doorAt - 14 && guard++ < 400) {
        const nearShop = Math.abs(d - shopAt) < 20;
        const nearDoor = Math.abs(d - doorAt) < 18;
        if (!nearShop && !nearDoor && rng() < block && gap < 900) {
          const lane = Math.floor(rng() * 3);
          const blocked = lanesNear(d);
          if (blocked.indexOf(lane) === -1) {
            const ob = OBSTACLES[Math.floor(rng() * OBSTACLES.length)];
            this.obstacles.push({
              id: 'o' + this.obstacles.length, at: Math.round(d), lane: lane,
              type: ob.id, emoji: ob.emoji, hit: false, bump: 0,
            });
            used.push({ at: d, lanes: [lane] });
            // 후반 구역은 두 차선을 동시에 막는다 (세 차선은 절대 막지 않음)
            if (block > 0.7 && rng() < 0.30) {
              const lane2 = (lane + 1 + Math.floor(rng() * 2)) % 3;
              const b2 = lanesNear(d);
              if (b2.indexOf(lane2) === -1 && b2.concat([lane]).length < 3) {
                const ob2 = OBSTACLES[Math.floor(rng() * OBSTACLES.length)];
                this.obstacles.push({
                  id: 'o' + this.obstacles.length, at: Math.round(d), lane: lane2,
                  type: ob2.id, emoji: ob2.emoji, hit: false, bump: 0,
                });
                used.push({ at: d, lanes: [lane2] });
              }
            }
          }
        }
        // 코인 · 보온팩 (장애물과 겹치지 않게)
        if (!nearShop && !nearDoor && rng() < 0.85) {
          const lane = Math.floor(rng() * 3);
          const kind = rng() < 0.14 ? 'heat' : 'coin';
          const at = Math.round(d) + 3;
          const clash = this.obstacles.some(function (o) { return o.lane === lane && Math.abs(o.at - at) < 7; });
          if (!clash) this.pickups.push({ id: 'c' + this.pickups.length, at: at, lane: lane, kind: kind, taken: false });
        }
        d += gap * (0.75 + rng() * 0.55);
      }
      // 픽업 지점 근처에 안내 코인 한 줄
      for (let i = 0; i < 3; i++) {
        this.pickups.push({ id: 'g' + i, at: shopAt - 18 + i * 6, lane: this.shop.lane, kind: 'coin', taken: false });
      }
      // 빨리 식는 음식은 중간에 보온팩을 하나 놓아 준다
      if (this.food.keep < 0.85) {
        this.pickups.push({
          id: 'heat-guaranteed', at: Math.round(shopAt + (doorAt - shopAt) * 0.55),
          lane: this.door.lane, kind: 'heat', taken: false,
        });
      }
      this.obstacles.sort(function (a, b) { return a.at - b.at; });
      this.pickups.sort(function (a, b) { return a.at - b.at; });
    }

    /* ------------------------------------------------------------- 속도·온도 */
    baseSpeedNow() {
      return (CONFIG.baseSpeed + this.speedBonus) * this.mission.speedMul;
    }

    currentSpeed() {
      let s = this.baseSpeedNow();
      if (this.elapsed < this.boostUntil) s *= CONFIG.boostMul;
      if (this.elapsed < this.feverUntil) s *= CONFIG.feverMul;
      if (this.elapsed < this.hitUntil) s *= CONFIG.hitMul;
      return s;
    }

    decayRate() {
      const base = CONFIG.tempBase / Math.max(1, this.mission.leg / this.baseSpeedNow());
      const bag = 1 - 0.08 * this.bagLv;
      let r = base * foodDecayMul(this.food) * bag;
      if (this.elapsed < this.feverUntil) r *= 0.55;
      return r;
    }

    get fever() { return this.elapsed < this.feverUntil; }
    get boosting() { return this.elapsed < this.boostUntil; }
    get boostReady() { return this.elapsed >= this.boostReadyAt && !this.boosting; }

    metersLeft() {
      if (this.phase === 'pickup') return Math.max(0, this.shop.at - this.distance);
      return Math.max(0, this.door.at - this.distance);
    }

    /* ---------------------------------------------------------------- 입력 */
    move(dir) {
      if (this.finished) return false;
      const next = clamp(this.lane + dir, 0, CONFIG.lanes - 1);
      if (next === this.lane) return false;
      this.lane = next;
      this.events.push({ type: 'lane', lane: next });
      return true;
    }

    tilt(dir) {
      this.laneF = clamp(this.laneF + dir * 0.45, 0, CONFIG.lanes - 1);
    }

    boost() {
      if (this.finished || !this.boostReady) return false;
      this.boostUntil = this.elapsed + CONFIG.boostTime;
      this.boostReadyAt = this.elapsed + CONFIG.boostCooldown;
      this.events.push({ type: 'boost' });
      return true;
    }

    /* ---------------------------------------------------------------- 진행 */
    update(dt) {
      if (this.finished) return;
      dt = Math.min(Math.max(dt, 0), 0.05);
      this.elapsed += dt;
      if (this.phase === 'deliver') this.deliverElapsed += dt;

      const v = this.currentSpeed();
      this.distance += v * dt;
      this.laneF += (this.lane - this.laneF) * Math.min(1, dt * 13);
      if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 3.2);

      if (this.tempActive) {
        this.temp -= this.decayRate() * dt;
        if (this.temp < CONFIG.tempFloor) this.temp = CONFIG.tempFloor;
      }

      this.checkPickup();
      this.checkCollisions();
      this.checkPickups();
      this.checkDoor();
      this.checkTimeout();
    }

    checkPickup() {
      if (this.pickedUp) return;
      if (this.phase !== 'pickup') return;
      if (this.distance < this.shop.at - CONFIG.pickupWindow) return;
      if (this.distance < this.shop.at) {
        // 창 안에 들어왔다 — 차선이 다르면 살짝 붙여 준다(한 손 조작 배려)
        if (Math.abs(this.laneF - this.shop.lane) < 2.2) this.pulledOver = 1;
        return;
      }
      const perfect = this.lane === this.shop.lane;
      this.pickedUp = true;
      this.shop.done = true;
      this.phase = 'deliver';
      this.tempActive = true;
      this.temp = CONFIG.tempStart + (perfect ? CONFIG.perfectLaneTemp : 0);
      this.deliverElapsed = 0;
      this.door.laneShown = this.door.lane;
      this.events.push({ type: 'pickup', perfect: perfect });
    }

    checkCollisions() {
      const invincible = this.fever;
      for (let i = 0; i < this.obstacles.length; i++) {
        const o = this.obstacles[i];
        if (o.hit) continue;
        if (Math.abs(o.at - this.distance) > 1.9) continue;
        if (o.lane !== this.lane) continue;
        o.hit = true;
        o.bump = 0.35;
        if (invincible) {
          o.smashed = true;
          this.coins += 2;
          this.events.push({ type: 'smash' });
          continue;
        }
        this.hits += 1;
        const num = OBSTACLES.find(function (x) { return x.id === o.type; }) || { temp: 1 };
        const dmg = CONFIG.hitTemp * num.temp * (1 - 0.12 * this.bumperLv);
        this.temp = Math.max(CONFIG.tempFloor, this.temp - dmg);
        this.hitUntil = this.elapsed + CONFIG.hitSlow * (1 - 0.12 * this.bumperLv);
        this.shake = 1;
        this.events.push({ type: 'hit', kind: o.type, lane: o.lane });
      }
      if (this.obstacles.length && this.events.length > 20) this.events.splice(0, this.events.length - 20);
    }

    checkPickups() {
      for (let i = 0; i < this.pickups.length; i++) {
        const p = this.pickups[i];
        if (p.taken) continue;
        if (Math.abs(p.at - this.distance) > 2.4) continue;
        let near = p.lane === this.lane;
        if (!near && this.magnetLv >= CONFIG.magnetLane && Math.abs(p.lane - this.lane) === 1) near = true;
        if (!near && this.magnetLv >= 4) near = true;
        if (!near) continue;
        p.taken = true;
        if (p.kind === 'heat') {
          this.temp = Math.min(CONFIG.tempStart + 6, this.temp + CONFIG.heatValue);
          this.events.push({ type: 'heat' });
        } else {
          const gain = this.fever ? CONFIG.coinValue * 2 : CONFIG.coinValue;
          this.coins += gain;
          this.coinCount += 1;
          this.events.push({ type: 'coin', at: p.at });
        }
      }
    }

    checkDoor() {
      if (this.phase !== 'deliver') return;
      if (this.distance < this.door.at) return;
      const perfect = this.lane === this.door.lane;
      if (perfect) this.temp = Math.min(CONFIG.tempStart + 10, this.temp + CONFIG.doorLaneTemp);
      this.door.done = true;
      this.finish(true, perfect);
    }

    checkTimeout() {
      if (this.phase !== 'deliver') return;
      if (this.deliverElapsed > this.timeLimit) this.finish(false);
    }

    /* ------------------------------------------------------------- 결과 처리 */
    finish(ok, perfectLane) {
      if (this.finished) return;
      this.finished = true;
      this.phase = 'done';
      const temp = Math.round(this.temp * 10) / 10;
      const stars = ok ? starsForTemp(temp) : 0;
      const combo = this.streak;
      const tip = ok ? tipFor(this.food, stars, temp, combo) : 0;
      const reward = ok ? 10 + stars * 4 : 0;
      this.result = {
        ok: ok,
        missionId: this.mission.id,
        stars: stars,
        temp: temp,
        tempLabel: starLabel(stars),
        tip: tip,
        coins: this.coins + reward,
        collected: this.coins,
        reward: reward,
        hits: this.hits,
        timeUsed: Math.round(this.deliverElapsed * 10) / 10,
        timeLimit: this.timeLimit,
        perfectLane: !!perfectLane,
        perfect: ok && stars === 5,
        combo: combo,
        food: this.food.id,
        fever: this.fever,
      };
      this.events.push({ type: ok ? 'deliver' : 'fail' });
      return this.result;
    }
  }

  DeliveryRun.prototype.state = function () {
    return {
      phase: this.phase,
      missionId: this.mission.id,
      distance: this.distance,
      speed: this.currentSpeed(),
      lane: this.lane,
      laneF: this.laneF,
      temp: this.temp,
      tempActive: this.tempActive,
      elapsed: this.elapsed,
      deliverElapsed: this.deliverElapsed,
      timeLimit: this.timeLimit,
      coins: this.coins,
      coinCount: this.coinCount,
      hits: this.hits,
      metersLeft: this.metersLeft(),
      fever: this.fever,
      boosting: this.boosting,
      boostReady: this.boostReady,
      pickedUp: this.pickedUp,
      finished: this.finished,
      shop: this.shop,
      door: this.door,
      result: this.result,
    };
  };

  /* ------------------------------------------------------- 결과를 저장에 반영 */
  function applyResult(save, mission, result, now) {
    const day = dayKey(now);
    if (!save.today || save.today.date !== day) {
      save.today = { date: day, deliveries: 0, earnings: 0, stars: 0, bestTip: 0, coins: 0, missions: [] };
    }
    // 주운 코인은 실패해도 남는다
    save.coins += result.coins || 0;
    if (!result.ok) return save;

    save.stars[mission.id] = Math.max(save.stars[mission.id] || 0, result.stars);
    if (save.stars[mission.id] > (save.best.stars || 0)) save.best.stars = save.stars[mission.id];
    const t = save.today;
    t.deliveries += 1;
    t.earnings += result.tip;
    t.stars += result.stars;
    t.coins += result.coins || 0;
    t.bestTip = Math.max(t.bestTip, result.tip);
    if (t.missions.indexOf(mission.id) === -1) t.missions.push(mission.id);

    save.total.deliveries += 1;
    save.total.earnings += result.tip;
    save.best.earnings = Math.max(save.best.earnings, result.tip);

    save.dex[mission.food] = save.dex[mission.food] || { count: 0, best: 0 };
    save.dex[mission.food].count += 1;
    save.dex[mission.food].best = Math.max(save.dex[mission.food].best, result.stars);

    save.perfectStreak = result.stars >= 5 ? (save.perfectStreak || 0) + 1 : 0;
    if (save.perfectStreak > 0 && save.perfectStreak % 2 === 0) save.feverReady = true;
    return save;
  }

  function feverStartFor(save) {
    if (save.feverReady) { save.feverReady = false; return true; }
    return false;
  }

  function upgradeCost(id, lv) {
    const u = UPGRADES.find(function (x) { return x.id === id; });
    if (!u || lv >= u.max) return null;
    return u.costs[lv];
  }

  function buyUpgrade(save, id) {
    const lv = save.upgrades[id] || 0;
    const cost = upgradeCost(id, lv);
    if (cost === null || save.coins < cost) return false;
    save.coins -= cost;
    save.upgrades[id] = lv + 1;
    return true;
  }

  function buySkin(save, id) {
    const sk = SKINS.find(function (s) { return s.id === id; });
    if (!sk) return false;
    if (save.skins.indexOf(id) >= 0) { save.skin = id; return true; }
    if (save.coins < sk.cost) return false;
    save.coins -= sk.cost;
    save.skins.push(id);
    save.skin = id;
    return true;
  }

  /* =================================================================
     자체 점검 — 브라우저에서 30가지 이상 규칙을 확인한다
     ================================================================= */
  function selfTest() {
    const out = [];
    function t(name, fn) {
      let ok = false, detail = '';
      try {
        const r = fn();
        if (Array.isArray(r)) { ok = !!r[0]; detail = String(r[1] === undefined ? '' : r[1]); }
        else { ok = !!r; }
      } catch (e) { ok = false; detail = '예외: ' + e.message; }
      out.push({ name: name, ok: ok, detail: detail });
      return ok;
    }
    function fresh() { return defaultSave(); }
    function run(m, save, opts) { return new DeliveryRun(m, save || fresh(), opts); }

    t('음식 12종 · id 중복 없음', function () {
      const ids = FOODS.map(function (f) { return f.id; });
      return [FOODS.length === 12 && new Set(ids).size === 12, FOODS.length + '종'];
    });
    t('음식마다 이모지·유지력·보너스', function () {
      return FOODS.every(function (f) { return f.emoji && f.keep > 0 && f.tipBonus >= 0 && f.name; });
    });
    t('구역 5곳', function () { return [DISTRICTS.length === 5, DISTRICTS.map(function (d) { return d.name; }).join(',')]; });
    t('구역마다 미션 5개 · 총 25개', function () {
      return [DISTRICTS.every(function (d) { return d.missions.length === 5; }) && MISSIONS.length === 25, MISSIONS.length + '개'];
    });
    t('미션 id 중복 없음', function () { return new Set(MISSIONS.map(function (m) { return m.id; })).size === 25; });
    t('미션 거리·시간 양수', function () {
      return MISSIONS.every(function (m) { return m.pickup > 0 && m.leg > 0 && m.timeLimit > 0; });
    });
    t('구역이 갈수록 멀고 어렵다', function () {
      const a = MISSIONS[0], z = MISSIONS[24];
      return [z.pickup > a.pickup && z.leg > a.leg && z.block > a.block && z.targetStars >= a.targetStars,
        a.pickup + '+' + a.leg + 'm → ' + z.pickup + '+' + z.leg + 'm'];
    });
    t('1탄은 장애물 없음 (첫 배달 배려)', function () {
      const r = run(MISSIONS[0]);
      return [r.obstacles.length === 0 && r.mission.pickup + r.mission.leg < 180, r.obstacles.length + '개 · ' + (r.mission.pickup + r.mission.leg) + 'm'];
    });
    t('별점 경계값 (88/76/62/45)', function () {
      return starsForTemp(95) === 5 && starsForTemp(88) === 5 && starsForTemp(87) === 4 &&
        starsForTemp(76) === 4 && starsForTemp(75) === 3 && starsForTemp(62) === 3 &&
        starsForTemp(61) === 2 && starsForTemp(45) === 2 && starsForTemp(44) === 1;
    });
    t('팁은 별점·온도가 높을수록 크다', function () {
      const f = FOODS[0];
      const a = tipFor(f, 1, 20, 1), b = tipFor(f, 3, 60, 1), c = tipFor(f, 5, 95, 1);
      return [a < b && b < c, a + ' → ' + b + ' → ' + c];
    });
    t('연속 배달 콤보가 팁을 올린다', function () {
      const f = FOODS[0];
      return [tipFor(f, 5, 90, 4) > tipFor(f, 5, 90, 1), tipFor(f, 5, 90, 1) + ' → ' + tipFor(f, 5, 90, 4)];
    });
    t('유지력 낮은 음식이 더 빨리 식는다', function () {
      const a = foodDecayMul(FOODS.find(function (f) { return f.id === 'icecream'; }));
      const b = foodDecayMul(FOODS.find(function (f) { return f.id === 'bungeo'; }));
      return [a > b, a.toFixed(2) + ' > ' + b.toFixed(2)];
    });
    t('차선 이동은 0~2 안에서만', function () {
      const r = run(MISSIONS[3]);
      r.move(-1); r.move(-1); r.move(-1);
      const lo = r.lane;
      r.move(1); r.move(1); r.move(1); r.move(1);
      const hi = r.lane;
      return [lo === 0 && hi === 2, lo + '~' + hi];
    });
    t('부스트는 속도를 올리고 쿨다운이 있다', function () {
      const r = run(MISSIONS[3]);
      const v0 = r.currentSpeed();
      const ok1 = r.boost();
      const v1 = r.currentSpeed();
      const ok2 = r.boost();
      return [ok1 && v1 > v0 * 1.4 && !ok2, v0.toFixed(1) + ' → ' + v1.toFixed(1)];
    });
    t('속도 업그레이드가 최고 속도를 올린다', function () {
      const a = run(MISSIONS[6], fresh());
      const s = fresh(); s.upgrades.speed = 4;
      const b = run(MISSIONS[6], s);
      return [b.currentSpeed() > a.currentSpeed() + 3, a.currentSpeed().toFixed(1) + ' → ' + b.currentSpeed().toFixed(1)];
    });
    t('보온 가방이 온도 하락을 줄인다', function () {
      const s0 = fresh(), s4 = fresh(); s4.upgrades.bag = 4;
      const a = run(MISSIONS[8], s0), b = run(MISSIONS[8], s4);
      a.phase = 'deliver'; a.tempActive = true;
      b.phase = 'deliver'; b.tempActive = true;
      return [b.decayRate() < a.decayRate(), a.decayRate().toFixed(2) + ' → ' + b.decayRate().toFixed(2)];
    });
    t('같은 차선 장애물은 충돌·온도 하락', function () {
      const r = run(MISSIONS[6]);
      r.phase = 'deliver'; r.tempActive = true; r.temp = 90;
      const o = r.obstacles[0];
      r.lane = o.lane; r.laneF = o.lane;
      r.distance = o.at - 3;
      const before = r.temp;
      for (let i = 0; i < 12; i++) r.update(0.03);
      return [r.hits === 1 && r.temp < before, '온도 ' + before.toFixed(1) + ' → ' + r.temp.toFixed(1) + ' · 충돌 ' + r.hits];
    });
    t('다른 차선 장애물은 통과', function () {
      const r = run(MISSIONS[6]);
      r.phase = 'deliver'; r.tempActive = true; r.temp = 90;
      const o = r.obstacles.find(function (x) { return x.lane !== r.lane; }) || r.obstacles[0];
      r.lane = (o.lane + 1) % 3; r.laneF = r.lane;
      r.distance = o.at - 3;
      for (let i = 0; i < 12; i++) r.update(0.03);
      return [r.hits === 0, '충돌 ' + r.hits];
    });
    t('범퍼 업그레이드가 충돌 피해를 줄인다', function () {
      function dmg(lv) {
        const s = fresh(); s.upgrades.bumper = lv;
        const r = run(MISSIONS[6], s);
        r.phase = 'deliver'; r.tempActive = true; r.temp = 90;
        const o = r.obstacles[0];
        r.lane = o.lane; r.laneF = o.lane; r.distance = o.at - 3;
        for (let i = 0; i < 12; i++) r.update(0.03);
        return 90 - r.temp;
      }
      return [dmg(4) < dmg(0), dmg(0).toFixed(1) + ' → ' + dmg(4).toFixed(1)];
    });
    t('가게를 지나면 자동 픽업 · 온도 시작', function () {
      const r = run(MISSIONS[0]);
      r.lane = 0; r.laneF = 0;
      r.distance = r.shop.at - 0.5;
      r.update(0.05);
      return [r.pickedUp && r.phase === 'deliver' && r.tempActive && r.temp >= 100, '온도 ' + r.temp.toFixed(0)];
    });
    t('같은 차선 픽업은 보너스 온도', function () {
      const a = run(MISSIONS[1]);
      a.lane = a.shop.lane; a.laneF = a.shop.lane; a.distance = a.shop.at - 0.5;
      a.update(0.05);
      const b = run(MISSIONS[1]);
      b.lane = (a.shop.lane + 1) % 3; b.laneF = b.lane; b.distance = b.shop.at - 0.5;
      b.update(0.05);
      return [a.temp > b.temp, a.temp.toFixed(0) + ' vs ' + b.temp.toFixed(0)];
    });
    t('도착 지점에서 배달 완료 · 별점·팁', function () {
      const r = run(MISSIONS[0]);
      r.phase = 'deliver'; r.tempActive = true; r.temp = 91; r.pickedUp = true;
      r.distance = r.door.at - 0.5;
      r.update(0.05);
      const res = r.result || {};
      return [res.ok && res.stars === 5 && res.tip > 0 && res.coins >= 10, '★' + res.stars + ' · ' + res.tip + '원'];
    });
    t('배달 시간 초과는 실패', function () {
      const r = run(MISSIONS[4]);
      r.phase = 'deliver'; r.pickedUp = true; r.tempActive = true; r.deliverElapsed = r.timeLimit + 1;
      r.update(0.02);
      return [r.finished && r.result.ok === false, 'limit ' + r.timeLimit + 's'];
    });
    t('차선에 맞춰 도착하면 온도 보너스', function () {
      const a = run(MISSIONS[2]);
      a.phase = 'deliver'; a.pickedUp = true; a.tempActive = true; a.temp = 70;
      a.lane = a.door.lane; a.laneF = a.door.lane; a.distance = a.door.at - 0.5;
      a.update(0.05);
      const b = run(MISSIONS[2]);
      b.phase = 'deliver'; b.pickedUp = true; b.tempActive = true; b.temp = 70;
      b.lane = (b.door.lane + 1) % 3; b.laneF = b.lane; b.distance = b.door.at - 0.5;
      b.update(0.05);
      return [a.result.temp > b.result.temp, a.result.temp + ' vs ' + b.result.temp];
    });
    t('코인을 주우면 코인이 쌓인다', function () {
      const r = run(MISSIONS[2]);
      const c = r.pickups.find(function (p) { return p.kind === 'coin'; });
      r.lane = c.lane; r.laneF = c.lane; r.distance = c.at - 1;
      const before = r.coins;
      r.update(0.2);
      return [r.coins > before && c.taken, before + ' → ' + r.coins];
    });
    t('코인 자석 4레벨은 모든 차선 코인을 끈다', function () {
      const s = fresh(); s.upgrades.magnet = 4;
      const r = run(MISSIONS[3], s);
      const c = r.pickups.find(function (p) { return p.lane !== r.lane; });
      r.distance = c.at - 1;
      r.update(0.2);
      return [c.taken, '차선 ' + c.lane + ' / 라이더 ' + r.lane];
    });
    t('보온팩은 온도를 올린다', function () {
      const r = run(MISSIONS[3]);
      r.phase = 'deliver'; r.tempActive = true; r.temp = 60;
      let p = r.pickups.find(function (x) { return x.kind === 'heat'; });
      if (!p) { p = { id: 'hx', at: r.distance + 2, lane: r.lane, kind: 'heat', taken: false }; r.pickups.push(p); }
      r.lane = p.lane; r.laneF = p.lane; r.distance = p.at - 1;
      r.update(0.2);
      return [r.temp > 60, '60 → ' + r.temp.toFixed(0)];
    });
    t('피버 중에는 충돌해도 안전', function () {
      const r = run(MISSIONS[6], fresh(), { feverStart: true });
      r.phase = 'deliver'; r.tempActive = true; r.temp = 90;
      const o = r.obstacles[0];
      r.lane = o.lane; r.laneF = o.lane; r.distance = o.at - 3;
      for (let i = 0; i < 10; i++) r.update(0.03);
      return [r.hits === 0 && o.hit && r.fever, '충돌 ' + r.hits];
    });
    t('장애물이 세 차선을 동시에 막지 않는다', function () {
      let bad = 0;
      MISSIONS.forEach(function (m) {
        for (let k = 0; k < 6; k++) {
          const r = run(m, fresh(), { seedOffset: k * 131 });
          const byAt = {};
          r.obstacles.forEach(function (o) {
            const key = Math.round(o.at / 5);
            byAt[key] = byAt[key] || [];
            if (byAt[key].indexOf(o.lane) === -1) byAt[key].push(o.lane);
          });
          Object.keys(byAt).forEach(function (k2) { if (byAt[k2].length >= 3) bad++; });
        }
      });
      return [bad === 0, '위반 ' + bad + '건'];
    });
    t('같은 시드는 같은 도로를 만든다', function () {
      const a = run(MISSIONS[12]), b = run(MISSIONS[12]);
      return JSON.stringify(a.obstacles) === JSON.stringify(b.obstacles) &&
        JSON.stringify(a.pickups) === JSON.stringify(b.pickups);
    });
    t('미션1은 기본 장비로 목표 별점 달성 가능', function () {
      const r = run(MISSIONS[0]);
      const temp = CONFIG.tempStart - CONFIG.tempBase;
      return [starsForTemp(temp) >= MISSIONS[0].targetStars, '도착 온도 ' + temp + ' → ★' + starsForTemp(temp)];
    });
    t('모든 미션은 최고 장비로 목표 별점 달성 가능', function () {
      const s = fresh(); s.upgrades.bag = 4; s.upgrades.speed = 4;
      const bad = [];
      MISSIONS.forEach(function (m) {
        const r = run(m, s);
        const loss = (CONFIG.tempBase) * foodDecayMul(r.food) * (1 - 0.08 * 4) * (m.leg / (r.baseSpeedNow() * 1.55)) / (m.leg / r.baseSpeedNow());
        const arrive = CONFIG.tempStart - loss;
        if (starsForTemp(arrive) < m.targetStars) bad.push(m.id + '(★' + starsForTemp(arrive) + ')');
      });
      return [bad.length === 0, bad.join(',') || '전부 가능'];
    });
    t('저장 · 불러오기 왕복', function () {
      const mem = { d: {}, getItem: function (k) { return this.d[k] || null; }, setItem: function (k, v) { this.d[k] = v; } };
      const s = fresh();
      s.coins = 777; s.stars.m3 = 3; s.upgrades.speed = 2; s.dex.chicken = { count: 4, best: 5 };
      saveSave(s, mem);
      const back = loadSave(mem);
      return [back.coins === 777 && back.stars.m3 === 3 && back.upgrades.speed === 2 && back.dex.chicken.count === 4, JSON.stringify(back.stars)];
    });
    t('별을 쌓으면 다음 구역이 열린다', function () {
      const s = fresh();
      const before = districtUnlocked(s, 1);
      DISTRICTS[0].missions.forEach(function (m) { s.stars[m.id] = 2; });
      const after = districtUnlocked(s, 1);
      return [!before && after, '햇살 완료 → 대학가 해금'];
    });
    t('다음 미션은 순서대로 열린다', function () {
      const s = fresh();
      const a = nextMission(s);
      s.stars[a.id] = 3;
      const b = nextMission(s);
      return [a.id === 'm1' && b.id === 'm2', a.id + ' → ' + b.id];
    });
    t('업그레이드 구매는 코인을 쓰고 최대 4레벨', function () {
      const s = fresh(); s.coins = 1000;
      const ok1 = buyUpgrade(s, 'speed');
      s.upgrades.speed = 4;
      const ok2 = buyUpgrade(s, 'speed');
      return [ok1 && !ok2 && s.coins === 880, '코인 ' + s.coins];
    });
    t('스킨 구매·착용', function () {
      const s = fresh(); s.coins = 500;
      const ok = buySkin(s, 'sport');
      return [ok && s.skin === 'sport' && s.skins.indexOf('sport') >= 0 && s.coins === 100, '코인 ' + s.coins];
    });
    t('스킨 4종 데이터', function () {
      return [SKINS.length === 4 && SKINS.every(function (k) { return k.body && k.name; }), SKINS.map(function (k) { return k.name; }).join(',')];
    });
    t('업그레이드 4종 × 4레벨', function () {
      return [UPGRADES.length === 4 && UPGRADES.every(function (u) { return u.max === 4 && u.costs.length === 4; })];
    });
    t('하루 정산은 날짜가 바뀌면 새로 시작', function () {
      const s = fresh();
      const m = MISSIONS[0];
      const res = { ok: true, stars: 5, tip: 5000, coins: 20 };
      applyResult(s, m, res, new Date(2026, 11, 5, 12));
      const d1 = s.today.deliveries;
      applyResult(s, m, res, new Date(2026, 11, 6, 9));
      return [d1 === 1 && s.today.deliveries === 1 && s.today.date === '2026-12-06', s.today.date];
    });
    t('실패해도 주운 코인은 남는다', function () {
      const s = fresh();
      applyResult(s, MISSIONS[0], { ok: false, stars: 0, tip: 0, coins: 12, collected: 12 }, new Date(2026, 11, 5));
      return [s.coins === 12 && !s.stars[MISSIONS[0].id], '코인 ' + s.coins];
    });
    t('완벽 배달 2회 → 다음 판 피버 준비', function () {
      const s = fresh();
      const m = MISSIONS[0];
      applyResult(s, m, { ok: true, stars: 5, tip: 100, coins: 1 }, new Date(2026, 11, 5));
      const one = s.feverReady;
      applyResult(s, m, { ok: true, stars: 5, tip: 100, coins: 1 }, new Date(2026, 11, 5));
      const two = feverStartFor(s);
      return [!one && two && !s.feverReady, '2회차에 발동'];
    });
    t('별점 5 도감 기록', function () {
      const s = fresh();
      applyResult(s, MISSIONS[0], { ok: true, stars: 5, tip: 10, coins: 1 }, new Date(2026, 11, 5));
      return [s.dex.chicken.count === 1 && s.dex.chicken.best === 5];
    });
    t('무한 모드는 픽업이 짧고 시간 제한이 있다', function () {
      const r = run(MISSIONS[10], fresh(), { peak: true });
      return [r.shop.at < 70 && r.timeLimit > 0 && r.door.at > r.shop.at, '픽업 ' + r.shop.at + 'm · 제한 ' + r.timeLimit + 's'];
    });
    t('빨리 식는 음식은 보온팩이 하나 보장된다', function () {
      const harsh = MISSIONS.filter(function (m) {
        const f = FOODS.find(function (x) { return x.id === m.food; });
        return f.keep < 0.85;
      });
      const bad = harsh.filter(function (m) {
        const r = run(m);
        return !r.pickups.some(function (p) { return p.kind === 'heat'; });
      });
      return [harsh.length > 0 && bad.length === 0, harsh.length + '개 미션 · 누락 ' + bad.length];
    });
    t('온도는 4 아래로 떨어지지 않는다', function () {
      const r = run(MISSIONS[18]);
      r.phase = 'deliver'; r.tempActive = true; r.temp = 5;
      for (let i = 0; i < 40; i++) r.update(0.05);
      return [r.temp >= CONFIG.tempFloor, r.temp.toFixed(1)];
    });

    return out;
  }

  /* --------------------------------------------------------------- 내보내기 */
  const API = {
    CONFIG: CONFIG,
    FOODS: FOODS,
    DISTRICTS: DISTRICTS,
    MISSIONS: MISSIONS,
    OBSTACLES: OBSTACLES,
    UPGRADES: UPGRADES,
    SKINS: SKINS,
    DeliveryRun: DeliveryRun,
    clamp: clamp,
    lerp: lerp,
    starsForTemp: starsForTemp,
    starLabel: starLabel,
    tipFor: tipFor,
    foodDecayMul: foodDecayMul,
    money: money,
    dayKey: dayKey,
    defaultSave: defaultSave,
    normalizeSave: normalizeSave,
    loadSave: loadSave,
    saveSave: saveSave,
    missionById: missionById,
    missionAt: missionAt,
    missionUnlocked: missionUnlocked,
    districtUnlocked: districtUnlocked,
    nextMission: nextMission,
    totalStars: totalStars,
    comboMultiplier: comboMultiplier,
    applyResult: applyResult,
    feverStartFor: feverStartFor,
    upgradeCost: upgradeCost,
    buyUpgrade: buyUpgrade,
    buySkin: buySkin,
    selfTest: selfTest,
  };

  global.GameCore = API;
  global.OTDR = API;
})(typeof window !== 'undefined' ? window : globalThis);
