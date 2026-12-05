/* ============================================================================
   냥이 숨바꼭질 · CAT SEEK — core.js
   스테이지/테마 정의, 숨은 목표 배치(레이아웃), 히트 판정, 콤보·별점·힌트,
   타임어택 로직. 그림은 game.js 가 담당한다. (외부 라이브러리 없음)
   ========================================================================== */
(function (global) {
  'use strict';

  var COMBO_WINDOW = 3.0;     // 초 — 이 안에 연속 발견하면 콤보 상승
  var ATTACK_TIME = 60;       // 타임어택 제한 시간
  var ATTACK_ACTIVE = 6;      // 타임어택 동시 목표 수
  var HINT_COUNT = 3;         // 스테이지당 힌트
  var HINT_MS = 4200;         // 힌트 링 유지 시간
  var ZOOM_MAX = 1.8;

  /* ---------------------------------------------------------------- 유틸 */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function shuffle(arr, rnd) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /* ------------------------------------------------------------- 팔레트 */
  var THEMES = {
    living: {
      key: 'living', name: '포근한 거실', kind: 'room', pattern: 'dots', sky: null,
      pal: {
        wall1: '#ffe9d3', wall2: '#ffdcc0', floor1: '#e9c7a1', floor2: '#d9ac7d',
        wood: '#c68a5a', woodDark: '#9d6b45', fabric: '#f6a893', fabric2: '#7fc7ae',
        accent: '#ef8a70', accent2: '#79c3ad', green: '#88c17d', cream: '#fff8ec',
        ink: '#7c5844', glow: '#ffe6a6'
      },
      props: [
        { t: 'rug', x: 0.46, y: 0.87, w: 0.56, h: 0.14 },
        { t: 'window', x: 0.29, y: 0.22, w: 0.33, h: 0.29 },
        { t: 'frames', x: 0.53, y: 0.065, w: 0.19, h: 0.10 },
        { t: 'shelfWall', x: 0.77, y: 0.245, w: 0.32, h: 0.14 },
        { t: 'wallLamp', x: 0.55, y: 0.375, w: 0.12, h: 0.13 },
        { t: 'sofa', x: 0.38, y: 0.58, w: 0.46, h: 0.24 },
        { t: 'catTree', x: 0.83, y: 0.50, w: 0.19, h: 0.30 },
        { t: 'plant', x: 0.13, y: 0.56, w: 0.14, h: 0.20 },
        { t: 'sideTable', x: 0.67, y: 0.72, w: 0.17, h: 0.13 },
        { t: 'basket', x: 0.13, y: 0.82, w: 0.15, h: 0.11 },
        { t: 'cushion', x: 0.58, y: 0.91, w: 0.13, h: 0.09 }
      ]
    },
    garden: {
      key: 'garden', name: '햇살 정원', kind: 'outdoor', pattern: 'leaves',
      sky: ['#dff3e7', '#cdeedf', '#eaf7d9'],
      pal: {
        wall1: '#e8f7de', wall2: '#d5eed4', floor1: '#b9d98b', floor2: '#a3c877',
        wood: '#c99a63', woodDark: '#a3784a', fabric: '#f7b6a2', fabric2: '#9fd8c0',
        accent: '#f2917a', accent2: '#79c3ad', green: '#7ebc6e', cream: '#fffdf0',
        ink: '#6d6b45', glow: '#fff0b8'
      },
      props: [
        { t: 'fence', x: 0.50, y: 0.42, w: 0.94, h: 0.15 },
        { t: 'tree', x: 0.11, y: 0.18, w: 0.30, h: 0.30 },
        { t: 'birdHouse', x: 0.68, y: 0.17, w: 0.13, h: 0.15 },
        { t: 'sunflower', x: 0.88, y: 0.30, w: 0.16, h: 0.26 },
        { t: 'bush', x: 0.87, y: 0.55, w: 0.24, h: 0.18 },
        { t: 'bench', x: 0.70, y: 0.60, w: 0.34, h: 0.18 },
        { t: 'potRow', x: 0.30, y: 0.58, w: 0.20, h: 0.13 },
        { t: 'flowerBed', x: 0.20, y: 0.78, w: 0.32, h: 0.13 },
        { t: 'wateringCan', x: 0.44, y: 0.80, w: 0.12, h: 0.10 },
        { t: 'grassTuft', x: 0.64, y: 0.90, w: 0.13, h: 0.07 }
      ]
    },
    bakery: {
      key: 'bakery', name: '골목 베이커리', kind: 'shop', pattern: 'checks',
      sky: null,
      pal: {
        wall1: '#fff0dc', wall2: '#ffe3c4', floor1: '#e2bd98', floor2: '#cf9f78',
        wood: '#bf8452', woodDark: '#94653d', fabric: '#e8896f', fabric2: '#8fcfb6',
        accent: '#dd7256', accent2: '#7cbfa6', green: '#8bbb76', cream: '#fffaf0',
        ink: '#79543c', glow: '#ffdf9f'
      },
      props: [
        { t: 'awning', x: 0.50, y: 0.11, w: 0.96, h: 0.12 },
        { t: 'shopWindow', x: 0.28, y: 0.30, w: 0.32, h: 0.24 },
        { t: 'breadShelf', x: 0.76, y: 0.38, w: 0.34, h: 0.28 },
        { t: 'counter', x: 0.44, y: 0.66, w: 0.58, h: 0.20 },
        { t: 'crate', x: 0.10, y: 0.80, w: 0.16, h: 0.13 },
        { t: 'chalkboard', x: 0.88, y: 0.74, w: 0.16, h: 0.18 },
        { t: 'plant', x: 0.62, y: 0.90, w: 0.12, h: 0.10 },
        { t: 'crumbs', x: 0.33, y: 0.93, w: 0.12, h: 0.05 }
      ]
    },
    camp: {
      key: 'camp', name: '별빛 캠핑장', kind: 'outdoor', pattern: 'stars',
      sky: ['#ffe3c8', '#f6cdb4', '#dcd3dd'],
      pal: {
        wall1: '#f7dcc6', wall2: '#efd0c4', floor1: '#9cbb8c', floor2: '#84a677',
        wood: '#b07d4f', woodDark: '#875c37', fabric: '#f0a06f', fabric2: '#8bc2b3',
        accent: '#e8834f', accent2: '#7fc0ad', green: '#6f9e6f', cream: '#fff7e8',
        ink: '#6b5340', glow: '#ffd98a'
      },
      props: [
        { t: 'pine', x: 0.12, y: 0.26, w: 0.28, h: 0.36 },
        { t: 'pine', x: 0.85, y: 0.22, w: 0.24, h: 0.32 },
        { t: 'stringLights', x: 0.50, y: 0.22, w: 0.85, h: 0.12 },
        { t: 'tent', x: 0.66, y: 0.52, w: 0.40, h: 0.26 },
        { t: 'campfire', x: 0.34, y: 0.72, w: 0.20, h: 0.13 },
        { t: 'logSeat', x: 0.13, y: 0.66, w: 0.22, h: 0.11 },
        { t: 'backpack', x: 0.90, y: 0.70, w: 0.13, h: 0.14 },
        { t: 'mugTable', x: 0.55, y: 0.86, w: 0.15, h: 0.09 },
        { t: 'grassTuft', x: 0.26, y: 0.93, w: 0.14, h: 0.06 }
      ]
    },
    library: {
      key: 'library', name: '달빛 도서관', kind: 'room', pattern: 'stripes',
      sky: null,
      pal: {
        wall1: '#f3e6d4', wall2: '#e9d9c4', floor1: '#d9b58f', floor2: '#c79e78',
        wood: '#a9764d', woodDark: '#7f5537', fabric: '#cf8f6f', fabric2: '#87bfb0',
        accent: '#c9765a', accent2: '#6fb3a3', green: '#8ab877', cream: '#fdf6e9',
        ink: '#6d4d38', glow: '#ffe2a8'
      },
      props: [
        { t: 'rug', x: 0.50, y: 0.90, w: 0.58, h: 0.12 },
        { t: 'bookcase', x: 0.26, y: 0.40, w: 0.36, h: 0.44 },
        { t: 'ladder', x: 0.50, y: 0.40, w: 0.11, h: 0.44 },
        { t: 'oldWindow', x: 0.80, y: 0.20, w: 0.24, h: 0.20 },
        { t: 'armchair', x: 0.76, y: 0.60, w: 0.32, h: 0.22 },
        { t: 'bookStack', x: 0.58, y: 0.82, w: 0.15, h: 0.11 },
        { t: 'globeTable', x: 0.10, y: 0.74, w: 0.16, h: 0.16 },
        { t: 'cushion', x: 0.38, y: 0.89, w: 0.12, h: 0.08 }
      ]
    },
    cafe: {
      key: 'cafe', name: '바다 앞 카페', kind: 'shop', pattern: 'waves',
      sky: null,
      pal: {
        wall1: '#eaf4f2', wall2: '#dceceb', floor1: '#e6d3b7', floor2: '#d2bc9c',
        wood: '#c08e5e', woodDark: '#95673f', fabric: '#8fc9c0', fabric2: '#f2ac93',
        accent: '#e98768', accent2: '#6fb8ae', green: '#8cc07f', cream: '#fffaf1',
        ink: '#5f5a4a', glow: '#ffe6b3'
      },
      props: [
        { t: 'seaWindow', x: 0.36, y: 0.22, w: 0.48, h: 0.26 },
        { t: 'cafeCounter', x: 0.48, y: 0.56, w: 0.70, h: 0.20 },
        { t: 'stool', x: 0.20, y: 0.75, w: 0.14, h: 0.12 },
        { t: 'stool', x: 0.50, y: 0.75, w: 0.14, h: 0.12 },
        { t: 'stool', x: 0.80, y: 0.75, w: 0.14, h: 0.12 },
        { t: 'hangingPlant', x: 0.88, y: 0.16, w: 0.14, h: 0.18 },
        { t: 'chalkboard', x: 0.08, y: 0.34, w: 0.14, h: 0.16 },
        { t: 'plant', x: 0.90, y: 0.50, w: 0.13, h: 0.16 },
        { t: 'frames', x: 0.62, y: 0.075, w: 0.17, h: 0.10 }
      ]
    },
    attic: {
      key: 'attic', name: '비밀 다락방', kind: 'room', pattern: 'planks',
      sky: null,
      pal: {
        wall1: '#f6e4cd', wall2: '#ecd6bb', floor1: '#d6b189', floor2: '#c09a72',
        wood: '#b6895d', woodDark: '#8b6543', fabric: '#e0a184', fabric2: '#94c8b8',
        accent: '#d98a6a', accent2: '#7fbdae', green: '#8fbe80', cream: '#fff8ea',
        ink: '#6f523c', glow: '#ffdda0'
      },
      props: [
        { t: 'roofBeam', x: 0.50, y: 0.10, w: 1.0, h: 0.16 },
        { t: 'oldWindow', x: 0.26, y: 0.28, w: 0.28, h: 0.22 },
        { t: 'hangingBulb', x: 0.60, y: 0.24, w: 0.11, h: 0.18 },
        { t: 'easel', x: 0.82, y: 0.46, w: 0.24, h: 0.28 },
        { t: 'trunk', x: 0.22, y: 0.70, w: 0.30, h: 0.18 },
        { t: 'boxes', x: 0.58, y: 0.74, w: 0.24, h: 0.18 },
        { t: 'bookStack', x: 0.12, y: 0.88, w: 0.18, h: 0.09 },
        { t: 'basket', x: 0.78, y: 0.82, w: 0.15, h: 0.11 },
        { t: 'rug', x: 0.48, y: 0.95, w: 0.42, h: 0.08 },
        { t: 'frames', x: 0.52, y: 0.44, w: 0.18, h: 0.11 }
      ]
    }
  };

  /* ------------------------------------------------------ 목표 이름/자세 */
  var CAT_FURS = [
    { id: 'cheese', name: '치즈냥', fur: '#f2a760', fur2: '#e08b45', belly: '#ffe4c0' },
    { id: 'mackerel', name: '고등어냥', fur: '#b8b3ae', fur2: '#948e8a', belly: '#f5efe6' },
    { id: 'cow', name: '젖소냥', fur: '#fdfaf4', fur2: '#d8cfc6', belly: '#ffffff' },
    { id: 'black', name: '까망냥', fur: '#6d6461', fur2: '#544c4a', belly: '#a79d98' },
    { id: 'calico', name: '삼색냥', fur: '#f7efe1', fur2: '#e39a5f', belly: '#ffffff' },
    { id: 'cream', name: '복슬냥', fur: '#f7dfc0', fur2: '#e2c096', belly: '#fffaf1' }
  ];
  var POSES = ['sit', 'loaf', 'peek', 'stretch', 'tail'];
  var ITEM_INFO = {
    yarn: { name: '털실' }, fish: { name: '생선 인형' }, milk: { name: '우유병' },
    bell: { name: '방울' }, ribbon: { name: '리본' }, mouse: { name: '쥐돌이' },
    sock: { name: '양말' }, feather: { name: '깃털' }
  };
  var ITEM_KEYS = Object.keys(ITEM_INFO);

  /* --------------------------------------------------------- 스테이지 설계 */
  var STAGE_PLAN = [
    { theme: 'living', n: 3 }, { theme: 'living', n: 4 },
    { theme: 'garden', n: 4 }, { theme: 'garden', n: 4 },
    { theme: 'bakery', n: 4 }, { theme: 'bakery', n: 5 },
    { theme: 'camp', n: 5 }, { theme: 'library', n: 5 },
    { theme: 'cafe', n: 6 }, { theme: 'attic', n: 6 },
    { theme: 'living', n: 6 }, { theme: 'garden', n: 7 },
    { theme: 'bakery', n: 7 }, { theme: 'camp', n: 7 },
    { theme: 'library', n: 8 }, { theme: 'cafe', n: 8 },
    { theme: 'attic', n: 8 }, { theme: 'living', n: 8 },
    { theme: 'garden', n: 9 }, { theme: 'bakery', n: 9 },
    { theme: 'camp', n: 9 }, { theme: 'library', n: 10 },
    { theme: 'cafe', n: 10 }, { theme: 'attic', n: 10 }
  ];
  var STAGE_COUNT = STAGE_PLAN.length;

  function parFor(n, idx) {
    var base = 13 + n * 4;
    return idx > 12 ? base + 6 : base;
  }

  /* ----------------------------------------------------------- 앵커 정의
     각 소품의 숨을 만한 자리(월드 px). pose 는 어울리는 자세 힌트.        */
  function A(x, y, pose) { return { x: x, y: y, pose: pose || 'sit' }; }
  var ANCHORS = {
    rug: function (b) {
      return [A(b.x + b.w * 0.22, b.y + b.h * 0.52, 'loaf'),
              A(b.x + b.w * 0.80, b.y + b.h * 0.40, 'stretch')];
    },
    window: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.82, 'peek'),
              A(b.x + b.w * 0.10, b.y + b.h * 0.60, 'peek'),
              A(b.x + b.w * 0.86, b.y + b.h * 0.30, 'tail')];
    },
    frames: function (b) {
      return [A(b.x + b.w * 0.10, b.y + b.h * 0.85, 'tail'),
              A(b.x + b.w * 0.92, b.y + b.h * 0.10, 'peek')];
    },
    shelfWall: function (b) {
      return [A(b.x + b.w * 0.30, b.y + b.h * 0.16, 'peek'),
              A(b.x + b.w * 0.62, b.y + b.h * 0.14, 'sit'),
              A(b.x + b.w * 0.90, b.y + b.h * 0.55, 'tail')];
    },
    sofa: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.96, 'peek'),
              A(b.x + b.w * 0.22, b.y + b.h * 0.42, 'peek'),
              A(b.x + b.w * 0.94, b.y + b.h * 0.34, 'loaf'),
              A(b.x + b.w * 0.50, b.y + b.h * 0.02, 'peek')];
    },
    catTree: function (b) {
      return [A(b.x + b.w * 0.26, b.y + b.h * 0.36, 'sit'),
              A(b.x + b.w * 0.62, b.y + b.h * 0.62, 'peek'),
              A(b.x + b.w * 0.50, b.y + b.h * 0.06, 'tail')];
    },
    plant: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.90, 'peek'),
              A(b.x + b.w * 0.14, b.y + b.h * 0.40, 'tail'),
              A(b.x + b.w * 0.94, b.y + b.h * 0.70, 'sit')];
    },
    sideTable: function (b) {
      return [A(b.x + b.w * 0.40, b.y + b.h * 0.94, 'peek'),
              A(b.x + b.w * 0.18, b.y + b.h * 0.30, 'loaf')];
    },
    basket: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.40, 'peek'),
              A(b.x + b.w * 0.96, b.y + b.h * 0.78, 'tail'),
              A(b.x + b.w * 0.05, b.y + b.h * 0.55, 'sit')];
    },
    cushion: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.45, 'loaf')];
    },
    fence: function (b) {
      return [A(b.x + b.w * 0.30, b.y + b.h * 0.86, 'peek'),
              A(b.x + b.w * 0.66, b.y + b.h * 0.10, 'peek'),
              A(b.x + b.w * 0.90, b.y + b.h * 0.80, 'tail')];
    },
    tree: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.90, 'peek'),
              A(b.x + b.w * 0.18, b.y + b.h * 0.30, 'tail')];
    },
    birdHouse: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.62, 'peek')];
    },
    bush: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.82, 'peek'),
              A(b.x + b.w * 0.16, b.y + b.h * 0.38, 'tail')];
    },
    bench: function (b) {
      return [A(b.x + b.w * 0.46, b.y + b.h * 0.94, 'peek'),
              A(b.x + b.w * 0.14, b.y + b.h * 0.26, 'loaf'),
              A(b.x + b.w * 0.90, b.y + b.h * 0.30, 'stretch')];
    },
    potRow: function (b) {
      return [A(b.x + b.w * 0.20, b.y + b.h * 0.52, 'peek'),
              A(b.x + b.w * 0.62, b.y + b.h * 0.44, 'tail'),
              A(b.x + b.w * 0.92, b.y + b.h * 0.70, 'sit')];
    },
    flowerBed: function (b) {
      return [A(b.x + b.w * 0.26, b.y + b.h * 0.52, 'peek'),
              A(b.x + b.w * 0.72, b.y + b.h * 0.44, 'loaf')];
    },
    sunflower: function (b) {
      return [A(b.x + b.w * 0.52, b.y + b.h * 0.94, 'peek')];
    },
    wateringCan: function (b) {
      return [A(b.x + b.w * 0.86, b.y + b.h * 0.70, 'tail')];
    },
    grassTuft: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.50, 'peek')];
    },
    awning: function (b) {
      return [A(b.x + b.w * 0.20, b.y + b.h * 0.86, 'peek')];
    },
    shopWindow: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.84, 'peek'),
              A(b.x + b.w * 0.10, b.y + b.h * 0.30, 'tail'),
              A(b.x + b.w * 0.86, b.y + b.h * 0.14, 'peek')];
    },
    breadShelf: function (b) {
      return [A(b.x + b.w * 0.26, b.y + b.h * 0.40, 'peek'),
              A(b.x + b.w * 0.70, b.y + b.h * 0.36, 'sit'),
              A(b.x + b.w * 0.50, b.y + b.h * 0.78, 'loaf'),
              A(b.x + b.w * 0.92, b.y + b.h * 0.70, 'tail')];
    },
    counter: function (b) {
      return [A(b.x + b.w * 0.20, b.y + b.h * 0.92, 'peek'),
              A(b.x + b.w * 0.56, b.y + b.h * 0.20, 'loaf'),
              A(b.x + b.w * 0.86, b.y + b.h * 0.24, 'sit'),
              A(b.x + b.w * 0.40, b.y + b.h * 0.96, 'tail')];
    },
    crate: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.30, 'peek'),
              A(b.x + b.w * 0.94, b.y + b.h * 0.80, 'tail')];
    },
    chalkboard: function (b) {
      return [A(b.x + b.w * 0.10, b.y + b.h * 0.92, 'peek')];
    },
    crumbs: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.55, 'loaf')];
    },
    shelfJars: function (b) {
      return [A(b.x + b.w * 0.34, b.y + b.h * 0.26, 'peek'),
              A(b.x + b.w * 0.74, b.y + b.h * 0.18, 'tail'),
              A(b.x + b.w * 0.50, b.y + b.h * 0.92, 'peek')];
    },
    wallClock: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.98, 'peek'),
              A(b.x + b.w * 0.10, b.y + b.h * 0.20, 'tail')];
    },
    garland: function (b) {
      return [A(b.x + b.w * 0.30, b.y + b.h * 0.62, 'peek'),
              A(b.x + b.w * 0.72, b.y + b.h * 0.54, 'tail')];
    },
    wallLamp: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.94, 'peek')];
    },
    poster: function (b) {
      return [A(b.x + b.w * 0.10, b.y + b.h * 0.92, 'peek'),
              A(b.x + b.w * 0.90, b.y + b.h * 0.16, 'tail')];
    },
    rock: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.78, 'peek')];
    },
    pine: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.92, 'peek'),
              A(b.x + b.w * 0.14, b.y + b.h * 0.30, 'tail')];
    },
    stringLights: function (b) {
      return [A(b.x + b.w * 0.32, b.y + b.h * 0.52, 'peek')];
    },
    tent: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.90, 'peek'),
              A(b.x + b.w * 0.12, b.y + b.h * 0.30, 'tail'),
              A(b.x + b.w * 0.86, b.y + b.h * 0.34, 'sit')];
    },
    campfire: function (b) {
      return [A(b.x + b.w * 0.24, b.y + b.h * 0.84, 'loaf'),
              A(b.x + b.w * 0.78, b.y + b.h * 0.88, 'peek')];
    },
    logSeat: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.92, 'peek'),
              A(b.x + b.w * 0.20, b.y + b.h * 0.28, 'loaf')];
    },
    backpack: function (b) {
      return [A(b.x + b.w * 0.92, b.y + b.h * 0.75, 'tail')];
    },
    mugTable: function (b) {
      return [A(b.x + b.w * 0.44, b.y + b.h * 0.30, 'peek')];
    },
    bookcase: function (b) {
      return [A(b.x + b.w * 0.30, b.y + b.h * 0.22, 'peek'),
              A(b.x + b.w * 0.68, b.y + b.h * 0.46, 'peek'),
              A(b.x + b.w * 0.24, b.y + b.h * 0.70, 'sit'),
              A(b.x + b.w * 0.80, b.y + b.h * 0.88, 'tail'),
              A(b.x + b.w * 0.52, b.y + b.h * 0.06, 'loaf')];
    },
    ladder: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.94, 'peek'),
              A(b.x + b.w * 0.14, b.y + b.h * 0.24, 'tail')];
    },
    oldWindow: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.82, 'peek'),
              A(b.x + b.w * 0.10, b.y + b.h * 0.24, 'tail')];
    },
    armchair: function (b) {
      return [A(b.x + b.w * 0.46, b.y + b.h * 0.94, 'peek'),
              A(b.x + b.w * 0.16, b.y + b.h * 0.34, 'loaf'),
              A(b.x + b.w * 0.88, b.y + b.h * 0.18, 'tail')];
    },
    bookStack: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.28, 'peek'),
              A(b.x + b.w * 0.94, b.y + b.h * 0.80, 'tail')];
    },
    globeTable: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.94, 'peek'),
              A(b.x + b.w * 0.12, b.y + b.h * 0.40, 'sit')];
    },
    seaWindow: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.84, 'peek'),
              A(b.x + b.w * 0.06, b.y + b.h * 0.30, 'tail'),
              A(b.x + b.w * 0.92, b.y + b.h * 0.20, 'peek')];
    },
    cafeCounter: function (b) {
      return [A(b.x + b.w * 0.16, b.y + b.h * 0.92, 'peek'),
              A(b.x + b.w * 0.50, b.y + b.h * 0.18, 'loaf'),
              A(b.x + b.w * 0.82, b.y + b.h * 0.20, 'sit'),
              A(b.x + b.w * 0.66, b.y + b.h * 0.96, 'tail')];
    },
    stool: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.22, 'peek'),
              A(b.x + b.w * 0.94, b.y + b.h * 0.82, 'tail')];
    },
    hangingPlant: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.80, 'peek')];
    },
    roofBeam: function (b) {
      return [A(b.x + b.w * 0.20, b.y + b.h * 0.80, 'peek'),
              A(b.x + b.w * 0.70, b.y + b.h * 0.16, 'tail')];
    },
    hangingBulb: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.36, 'peek')];
    },
    easel: function (b) {
      return [A(b.x + b.w * 0.50, b.y + b.h * 0.94, 'peek'),
              A(b.x + b.w * 0.12, b.y + b.h * 0.42, 'tail')];
    },
    trunk: function (b) {
      return [A(b.x + b.w * 0.46, b.y + b.h * 0.30, 'peek'),
              A(b.x + b.w * 0.92, b.y + b.h * 0.82, 'tail')];
    },
    boxes: function (b) {
      return [A(b.x + b.w * 0.28, b.y + b.h * 0.34, 'peek'),
              A(b.x + b.w * 0.72, b.y + b.h * 0.70, 'sit')];
    }
  };

  /* -------------------------------------------------------- 레이아웃 생성 */
  /* 소품 기준 크기: 화면 넓이의 기하평균 — 세로로 긴 폰에서도 방이 꽉 찬다 */
  function sizeBase(W, H) {
    var minD = Math.min(W, H);
    return clamp(Math.sqrt(W * H) * 1.14, minD * 1.02, minD * 1.72);
  }

  /* 빈 벽·바닥을 채우는 작은 장식 소품 (모양별 목록) */
  var FILLERS = {
    room: ['shelfJars', 'frames', 'poster', 'wallClock', 'garland', 'bookStack'],
    outdoor: ['bush', 'grassTuft', 'potRow', 'rock', 'birdHouse', 'flowerBed'],
    shop: ['shelfJars', 'garland', 'frames', 'poster', 'wallClock']
  };

  function overlap(a, b, pad) {
    pad = pad || 0;
    return !(a.x + a.w + pad < b.x || b.x + b.w + pad < a.x ||
             a.y + a.h + pad < b.y || b.y + b.h + pad < a.y);
  }

  function placeProps(th, W, H, stageIdx, rnd) {
    var minD = Math.min(W, H);
    var base = sizeBase(W, H);
    var out = [];
    for (var i = 0; i < th.props.length; i++) {
      var p = th.props[i];
      var w = p.w * base, h = p.h * base;
      var cx = p.x * W, cy = p.y * H;
      var bx = (w > W - 6) ? cx - w / 2 : clamp(cx - w / 2, 3, Math.max(3, W - w - 3));
      var by = (h > H - 6) ? cy - h / 2 : clamp(cy - h / 2, 3, Math.max(3, H - h - 3));
      out.push({
        i: i, t: p.t, filler: false,
        box: { x: bx, y: by, w: w, h: h, cx: bx + w / 2, cy: by + h / 2 }
      });
    }

    // 빈 자리에 작은 장식 채우기 (단계가 높을수록 많아진다)
    var pool = (FILLERS[th.kind] || FILLERS.room).slice();
    shuffle(pool, rnd);
    var cands = [];
    var cols = 5, rows = 12;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var w2 = base * (0.13 + ((r * 7 + c * 3) % 4) * 0.014);
        var h2 = base * (0.09 + ((r * 5 + c * 2) % 4) * 0.012);
        var px = W * (0.10 + c * 0.20) + (rnd() - 0.5) * W * 0.04;
        var py = H * (0.06 + r * 0.079) + (rnd() - 0.5) * H * 0.014;
        var bx2 = px - w2 / 2, by2 = py - h2 / 2;
        if (bx2 < 6 || bx2 + w2 > W - 6 || by2 < 6 || by2 + h2 > H * 0.56) continue;
        var cand = { x: bx2, y: by2, w: w2, h: h2, cx: px, cy: py };
        var bad = false;
        for (var k = 0; k < out.length; k++) {
          if (overlap(out[k].box, cand, base * 0.012)) { bad = true; break; }
        }
        if (bad) continue;
        cands.push(cand);
      }
    }
    shuffle(cands, rnd);
    var nFill = Math.min(cands.length, 3 + Math.floor(stageIdx / 2));
    for (var f = 0; f < nFill; f++) {
      var cb = cands[f];
      // 이미 놓은 장식과도 겹치지 않게
      var clash = false;
      for (var q = th.props.length; q < out.length; q++) {
        if (overlap(out[q].box, cb, base * 0.02)) { clash = true; break; }
      }
      if (clash) continue;
      out.push({ i: out.length, t: pool[f % pool.length], filler: true, box: cb });
    }
    return out;
  }

  function buildAnchors(props, W, H, margin) {
    var minD = Math.min(W, H);
    var mx = Math.max(minD * 0.06, margin || 0);
    var my = Math.max(minD * 0.05, margin || 0);
    var list = [];
    for (var i = 0; i < props.length; i++) {
      var fn = ANCHORS[props[i].t];
      if (!fn) continue;
      var pts = fn(props[i].box, minD);
      for (var j = 0; j < pts.length; j++) {
        var p = pts[j];
        if (p.x < mx || p.x > W - mx) continue;
        if (p.y < my || p.y > H - my) continue;
        list.push({ x: p.x, y: p.y, pose: p.pose, prop: i, idx: list.length });
      }
    }
    return list;
  }

  /* 목표 반지름(월드 px) */
  function targetRadius(stageIdx, W, H) {
    var base = sizeBase(W, H);
    var diff = 1 - Math.min(0.2, Math.max(0, (stageIdx - 1)) * 0.009);
    return clamp(base * 0.044 * diff, base * 0.030, base * 0.052);
  }
  function hitRadius(r) { return Math.max(r * 1.42, r + 7); }

  function pickTargets(anchors, n, rnd) {
    var pool = shuffle(anchors.slice(), rnd);
    var chosen = [];
    if (!pool.length) return chosen;
    chosen.push(pool.shift());
    var tries = 0;
    while (chosen.length < n && pool.length && tries < 400) {
      tries++;
      var best = -1, bestD = -1, need = null;
      for (var i = 0; i < pool.length; i++) {
        var dmin = Infinity;
        for (var c = 0; c < chosen.length; c++) {
          var c1 = chosen[c], c2 = pool[i];
          var d = Math.hypot(c1.x - c2.x, c1.y - c2.y) - (c1.r + c2.r) * 1.35;
          if (d < dmin) dmin = d;
        }
        var score = dmin + rnd() * 8;
        if (score > bestD) { bestD = score; best = i; }
      }
      if (best < 0) break;
      if (bestD < 0) {
        // 자리가 모자라면 남은 후보 중 가장 먼 것을 그대로 사용
        var pick = 0, pd = -1;
        for (var k = 0; k < pool.length; k++) {
          var dm = Infinity;
          for (var q = 0; q < chosen.length; q++) {
            var dd = Math.hypot(chosen[q].x - pool[k].x, chosen[q].y - pool[k].y);
            if (dd < dm) dm = dd;
          }
          if (dm > pd) { pd = dm; pick = k; }
        }
        var cand = pool[pick];
        if (pd < (chosen[0].r + cand.r) * 1.0) break;
        chosen.push(pool.splice(pick, 1)[0]);
      } else {
        chosen.push(pool.splice(best, 1)[0]);
      }
    }
    return chosen;
  }

  function layout(themeKey, stageIdx, W, H) {
    var th = THEMES[themeKey] || THEMES.living;
    var plan = STAGE_PLAN[Math.max(0, Math.min(STAGE_PLAN.length - 1, stageIdx - 1))] || STAGE_PLAN[0];
    var n = plan.n;
    var rnd = mulberry32(9173 + stageIdx * 7919 + Math.round(W) * 31 + Math.round(H) * 17);
    var props = placeProps(th, W, H, stageIdx, rnd);
    var baseR = targetRadius(stageIdx, W, H);

    var anchors = buildAnchors(props, W, H, hitRadius(baseR) * 1.06);
    anchors.forEach(function (a) { a.r = hitRadius(baseR) / 1.42; });
    var picked = pickTargets(anchors, n, rnd);

    var itemRatio = stageIdx <= 4 ? 0.34 : 0.3;
    var furPool = shuffle(CAT_FURS.slice(), rnd);
    var itemPool = shuffle(ITEM_KEYS.slice(), rnd);
    var targets = [];
    picked.forEach(function (a, i) {
      var isItem = rnd() < itemRatio;
      var r = baseR * (isItem ? 0.86 : 1);
      var t = {
        id: 't' + i, x: a.x, y: a.y, r: r, hr: hitRadius(r),
        rot: (rnd() - 0.5) * 0.3, flip: rnd() < 0.5
      };
      if (isItem) {
        t.kind = 'item';
        t.art = itemPool[i % itemPool.length];
        t.name = ITEM_INFO[t.art].name;
      } else {
        t.kind = 'cat';
        t.pos = a.pose || POSES[i % POSES.length];
        var fur = furPool[i % furPool.length];
        t.fur = fur.id; t.furMain = fur.fur; t.fur2 = fur.fur2; t.belly = fur.belly;
        t.name = fur.name;
      }
      targets.push(t);
    });

    // 트레이 표시 순서: 왼쪽 → 오른쪽, 위 → 아래
    targets.sort(function (a, b) { return (a.y - b.y) || (a.x - b.x); });
    targets.forEach(function (t, i) { t.id = 't' + i; });

    return {
      theme: themeKey, themeName: th.name, kind: th.kind, pal: th.pal,
      pattern: th.pattern, sky: th.sky, stage: stageIdx, W: W, H: H,
      props: props, anchors: anchors, targets: targets, par: parFor(n, stageIdx), n: n
    };
  }

  /* --------------------------------------------------------------- 상태 */
  function makeState() {
    return {
      mode: 'stage', screen: 'home',
      stage: 1, layout: null, found: {}, foundCount: 0, misses: 0,
      combo: 0, bestCombo: 0, lastFoundAt: -99, startedAt: 0, elapsed: 0,
      hints: HINT_COUNT, hintId: null, hintUntil: 0,
      paused: false, done: false, stars: 0, score: 0,
      timeLeft: ATTACK_TIME, attackFound: 0, attackBest: 0,
      zoom: 1, cam: { x: 0, y: 0 },
      seed: 1, msg: '', msgUntil: 0, version: 1
    };
  }

  var S = makeState();
  var RNG = mulberry32(1);

  function now() { return (global.performance && global.performance.now ? global.performance.now() : Date.now()); }

  function startStage(stageIdx, W, H) {
    S = makeState();
    S.mode = 'stage';
    S.screen = 'play';
    S.stage = clamp(stageIdx | 0, 1, STAGE_COUNT);
    S.layout = layout(STAGE_PLAN[S.stage - 1].theme, S.stage, W, H);
    S.startedAt = now();
    S.batch = S.layout.targets.length;
    return S;
  }

  function startAttack(W, H, seed) {
    S = makeState();
    S.mode = 'attack';
    S.screen = 'play';
    S.seed = seed || ((Date.now() % 100000) | 0);
    var themeKeys = Object.keys(THEMES);
    var rnd = mulberry32(S.seed);
    var tk = themeKeys[Math.floor(rnd() * themeKeys.length)];
    S.layout = layout(tk, 9 + Math.floor(rnd() * 6), W, H);
    // 스테이지 레이아웃의 목표를 타임어택용으로 재구성
    S.layout.targets = S.layout.targets.slice(0, Math.min(S.layout.targets.length, ATTACK_ACTIVE));
    S.attackPool = shuffle(S.layout.anchors.slice(), rnd);
    S.timeLeft = ATTACK_TIME;
    S.startedAt = now();
    S.batch = S.layout.targets.length;
    return S;
  }

  function elapsedSec() {
    if (S.mode === 'attack') return ATTACK_TIME - S.timeLeft;
    return (now() - S.startedAt) / 1000;
  }

  function remaining() {
    return S.layout ? S.layout.targets.filter(function (t) { return !S.found[t.id]; }) : [];
  }

  function hitTest(x, y) {
    if (!S.layout) return null;
    var best = null, bestScore = Infinity;
    for (var i = 0; i < S.layout.targets.length; i++) {
      var t = S.layout.targets[i];
      if (S.found[t.id]) continue;
      var d = Math.hypot(x - t.x, y - t.y);
      if (d <= t.hr) {
        var sc = d / t.hr;
        if (sc < bestScore) { bestScore = sc; best = t; }
      }
    }
    return best;
  }

  function nearFound(x, y) {
    if (!S.layout) return null;
    for (var i = 0; i < S.layout.targets.length; i++) {
      var t = S.layout.targets[i];
      if (!S.found[t.id]) continue;
      if (Math.hypot(x - t.x, y - t.y) <= t.hr * 1.1) return t;
    }
    return null;
  }

  function starsFor(misses, seconds, par) {
    if (misses === 0 && seconds <= par) return 3;
    if (misses <= 3 && seconds <= par * 1.9) return 2;
    return 1;
  }

  function comboBonus(combo) { return Math.min(4, Math.max(0, combo - 1)); }

  /* 탭 처리 — 월드 좌표. 결과 이벤트를 돌려준다. */
  function tap(x, y, atMs) {
    if (!S.layout || S.paused || S.done) return { type: 'ignored' };
    var t = hitTest(x, y);
    var tnow = atMs != null ? atMs : now();
    if (!t) {
      var nf = nearFound(x, y);
      if (nf) return { type: 'found-before', target: nf };
      S.misses++;
      S.combo = 0;
      return { type: 'miss', x: x, y: y, misses: S.misses };
    }
    var dt = (tnow - S.lastFoundAt) / 1000;
    S.combo = dt <= COMBO_WINDOW ? S.combo + 1 : 1;
    S.bestCombo = Math.max(S.bestCombo, S.combo);
    S.lastFoundAt = tnow;
    S.found[t.id] = true;
    S.foundCount++;
    var ev = {
      type: 'found', target: t, combo: S.combo,
      bonus: comboBonus(S.combo), x: t.x, y: t.y, at: tnow
    };
    if (S.mode === 'attack') {
      S.score += 10 + 5 * Math.min(4, S.combo - 1);
      S.attackFound++;
      S.timeLeft = Math.min(99, S.timeLeft + 1.2);
      respawn();
    } else {
      if (remaining().length === 0) {
        S.done = true;
        S.elapsed = (tnow - S.startedAt) / 1000;
        S.stars = starsFor(S.misses, S.elapsed, S.layout.par);
        ev.stageClear = true;
        ev.stars = S.stars;
        ev.elapsed = S.elapsed;
      }
    }
    return ev;
  }

  function respawn() {
    var rnd = mulberry32(((S.seed || 1) + S.attackFound * 3571 + Math.floor(now())) | 0);
    var used = {};
    S.layout.targets.forEach(function (t) {
      if (!S.found[t.id]) used[t.id] = true;
    });
    var remainCount = remaining().length;
    while (remainCount < ATTACK_ACTIVE && S.attackPool.length) {
      var a = S.attackPool.shift();
      var tooClose = S.layout.targets.some(function (t) {
        return !S.found[t.id] && Math.hypot(t.x - a.x, t.y - a.y) < (t.hr + a.r * 1.42) * 1.1;
      });
      if (tooClose) continue;
      var isItem = rnd() < 0.32;
      var r = a.r;
      var t2 = {
        id: 't' + (S.layout.targets.length + 1) + '_' + Math.floor(rnd() * 999),
        x: a.x, y: a.y, r: r, hr: hitRadius(r),
        rot: (rnd() - 0.5) * 0.3, flip: rnd() < 0.5
      };
      if (isItem) {
        t2.kind = 'item';
        t2.art = ITEM_KEYS[Math.floor(rnd() * ITEM_KEYS.length)];
        t2.name = ITEM_INFO[t2.art].name;
      } else {
        t2.kind = 'cat';
        t2.pos = a.pose || POSES[Math.floor(rnd() * POSES.length)];
        var fur = CAT_FURS[Math.floor(rnd() * CAT_FURS.length)];
        t2.fur = fur.id; t2.furMain = fur.fur; t2.fur2 = fur.fur2; t2.belly = fur.belly;
        t2.name = fur.name;
      }
      S.layout.targets.push(t2);
      remainCount++;
    }
  }

  function tick(dtSec) {
    if (S.mode !== 'attack' || S.done || S.paused) return;
    S.timeLeft = Math.max(0, S.timeLeft - dtSec);
    if (S.timeLeft <= 0) {
      S.done = true;
      S.attackBest = Math.max(S.attackBest, S.score);
    }
  }

  function useHint(atMs) {
    if (!S.layout || S.done || S.paused) return null;
    if (S.hints <= 0) return { type: 'no-hint' };
    var rem = remaining();
    if (!rem.length) return null;
    S.hints--;
    var pick = rem[Math.floor(Math.random() * rem.length)];
    // 이미 힌트 중이던 목표는 피한다
    if (rem.length > 1 && S.hintId) {
      var others = rem.filter(function (t) { return t.id !== S.hintId; });
      if (others.length) pick = others[Math.floor(Math.random() * others.length)];
    }
    S.hintId = pick.id;
    S.hintUntil = (atMs != null ? atMs : now()) + HINT_MS;
    return { type: 'hint', target: pick, left: S.hints };
  }

  function hintActive(atMs) {
    if (!S.hintId || S.done) return null;
    var tnow = atMs != null ? atMs : now();
    if (tnow > S.hintUntil) return null;
    for (var i = 0; i < S.layout.targets.length; i++) {
      var t = S.layout.targets[i];
      if (t.id === S.hintId && !S.found[t.id]) return t;
    }
    return null;
  }

  function zoomTo(scale) {
    S.zoom = clamp(scale, 1, ZOOM_MAX);
    clampCam();
    return S.zoom;
  }
  function clampCam() {
    if (!S.layout) return;
    var W = S.layout.W, H = S.layout.H, s = S.zoom;
    var minX = W - W * s, minY = H - H * s;
    S.cam.x = clamp(S.cam.x, minX, 0);
    S.cam.y = clamp(S.cam.y, minY, 0);
  }
  function panBy(dx, dy) {
    S.cam.x += dx; S.cam.y += dy; clampCam();
    return S.cam;
  }

  function resize(W, H) {
    if (!S.layout) return null;
    if (S.mode === 'attack') { S.zoom = 1; S.cam.x = 0; S.cam.y = 0; return S.layout; }
    var stage = S.stage;
    var keep = S.found;
    var newL = layout(THEMES[S.layout.theme] ? S.layout.theme : 'living', stage, W, H);
    // 같은 인덱스 목표를 유지 (발견 상태 보존)
    newL.targets.forEach(function (t, i) {
      var old = S.layout.targets[i];
      if (old && keep[old.id] && i < newL.targets.length) S.found[t.id] = true;
    });
    S.layout = newL;
    S.zoom = 1; S.cam.x = 0; S.cam.y = 0;
    return newL;
  }

  /* ----------------------------------------------------------- 자체 점검 */
  function selfCheck() {
    var out = [];
    function ck(name, ok, detail) { out.push({ name: name, ok: !!ok, detail: detail == null ? '' : String(detail) }); }

    ck('스테이지 24개', STAGE_PLAN.length === 24, STAGE_PLAN.length);
    ck('1~5탄 목표 3~4개', STAGE_PLAN.slice(0, 5).every(function (p) { return p.n >= 3 && p.n <= 4; }),
      STAGE_PLAN.slice(0, 5).map(function (p) { return p.n; }).join(','));
    ck('마지막 탄 목표 10개', STAGE_PLAN[STAGE_PLAN.length - 1].n === 10);
    ck('테마 7종', Object.keys(THEMES).length === 7, Object.keys(THEMES).length);

    // 별점 경계
    ck('별점 3 — 무실수·기준시간', starsFor(0, 20, 25) === 3);
    ck('별점 2 — 실수 3·1.8배', starsFor(3, 40, 25) === 2, starsFor(3, 40, 25));
    ck('별점 1 — 실수 다수', starsFor(6, 20, 25) === 1, starsFor(6, 20, 25));
    ck('별점 1 — 시간 초과', starsFor(0, 80, 25) === 1, starsFor(0, 80, 25));

    // 콤보 보너스
    ck('콤보 보너스 상한 4', comboBonus(9) === 4 && comboBonus(1) === 0);

    // 모든 테마 레이아웃: 앵커·목표 유효성
    var W = 390, H = 690;
    var bad = [];
    var counts = [];
    for (var i = 1; i <= STAGE_COUNT; i++) {
      var th = STAGE_PLAN[i - 1].theme;
      var L = layout(th, i, W, H);
      counts.push(L.targets.length);
      if (L.targets.length !== STAGE_PLAN[i - 1].n) bad.push(i + ':개수' + L.targets.length);
      L.targets.forEach(function (t, k) {
        if (t.x - t.hr < 0 || t.x + t.hr > W || t.y - t.hr < 0 || t.y + t.hr > H) {
          bad.push(i + ':' + k + ':화면밖');
        }
        for (var j = 0; j < L.targets.length; j++) {
          if (j === k) continue;
          var o = L.targets[j];
          var d = Math.hypot(t.x - o.x, t.y - o.y);
          if (d < (t.hr + o.hr) * 0.98) bad.push(i + ':' + k + '↔' + j + ':겹침' + d.toFixed(1));
        }
      });
      if (L.anchors.length < 12) bad.push(i + ':앵커부족' + L.anchors.length);
    }
    ck('24 스테이지 목표 배치 유효', bad.length === 0, bad.slice(0, 4).join(' | '));
    ck('목표 수 단조 증가', counts.join(',') === '3,4,4,4,4,5,5,5,6,6,6,7,7,7,8,8,8,8,9,9,9,10,10,10', counts.join(','));

    return out;
  }

  /* ------------------------------------------------- 4개 뷰포트 목표 좌표 */
  function viewportReport(W, H) {
    var L = layout('living', 1, W, H);
    return {
      W: W, H: H,
      targets: L.targets.map(function (t) {
        return { x: t.x, y: t.y, r: t.r, hr: t.hr,
                 x0: t.x - t.hr, x1: t.x + t.hr, y0: t.y - t.hr, y1: t.y + t.hr };
      })
    };
  }

  /* ------------------------------------------------------------- 내보내기 */
  var CATSEEK = {
    VERSION: '1.0.0',
    THEMES: THEMES, STAGE_PLAN: STAGE_PLAN, STAGE_COUNT: STAGE_COUNT,
    COMBO_WINDOW: COMBO_WINDOW, ATTACK_TIME: ATTACK_TIME, ATTACK_ACTIVE: ATTACK_ACTIVE,
    HINT_COUNT: HINT_COUNT, HINT_MS: HINT_MS, ZOOM_MAX: ZOOM_MAX,
    layout: layout, buildAnchors: buildAnchors, placeProps: placeProps,
    targetRadius: targetRadius, hitRadius: hitRadius, starsFor: starsFor,
    startStage: startStage, startAttack: startAttack, tap: tap, tick: tick,
    hitTest: hitTest, remaining: remaining, useHint: useHint, hintActive: hintActive,
    zoomTo: zoomTo, panBy: panBy, resize: resize, clampCam: clampCam,
    elapsedSec: elapsedSec, selfCheck: selfCheck, viewportReport: viewportReport,
    parFor: parFor,
    state: function () { return S; },
    setState: function (s) { S = s; }
  };

  global.CATSEEK = CATSEEK;
  global.CATSEEK_TEST = {
    layout: function (stageIdx, W, H) { return layout(STAGE_PLAN[stageIdx - 1].theme, stageIdx, W || 390, H || 690); },
    themeLayout: function (theme, stageIdx, W, H) { return layout(theme, stageIdx, W || 390, H || 690); },
    start: function (stageIdx, W, H) { return startStage(stageIdx, W || 390, H || 690); },
    startAttack: function (seed, W, H) { return startAttack(W || 390, H || 690, seed); },
    tap: tap, tick: tick, hint: useHint, hintActive: hintActive, state: state,
    remaining: remaining, zoomTo: zoomTo, starsFor: starsFor, selfCheck: selfCheck,
    stageCount: function () { return STAGE_COUNT; },
    viewportReport: viewportReport
  };
  function state() { return S; }

})(window);
