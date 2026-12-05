/* =========================================================================
   한 손 카드 던전 · ONE-HAND CARD DUNGEON — 규칙 엔진 (DOM 없음 · 결정적 난수)
   카드 · 유물 · 몬스터 · 전투 · 15층 던전 · 상점 · 이벤트 · 심연의 모든 규칙.
   game.js 는 이 상태를 그리기만 한다.
   ========================================================================= */
(function (global) {
  'use strict';

  /* ---------------------------------------------------------------- 상수 */
  var T = {
    version: 2,
    floors: 15,
    maxEnergy: 3,
    handSize: 5,
    handLimit: 10,
    campHeal: 0.33,
    hpScale: 0.078,      // 층당 일반 몬스터 체력 증가
    atkEvery: 4,         // 4층마다 적 공격 +1
    rewardCount: 3
  };

  /* ---------------------------------------------------------------- 난수 */
  function rand(run) {
    run.rng = (run.rng + 0x6D2B79F5) >>> 0;
    var t = run.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function ri(run, a, b) { return a + Math.floor(rand(run) * (b - a + 1)); }
  function shuffle(run, arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rand(run) * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  /* ---------------------------------------------------------------- 직업 */
  var CLASSES = {
    adventurer: {
      id: 'adventurer', name: '초보 모험가', sub: 'ADVENTURER', art: 'knight',
      hp: 78, energy: 3, unlock: 0,
      tag: '균형 · 입문',
      desc: '검과 방패의 기본기. 어떤 카드와도 어울리는 안정적인 시작.',
      passive: '전투에서 이기면 체력 3 회복',
      deck: ['strike', 'strike', 'strike', 'strike', 'defend', 'defend', 'defend', 'defend', 'sting']
    },
    rogue: {
      id: 'rogue', name: '그림자 도적', sub: 'ROGUE', art: 'rogue',
      hp: 64, energy: 3, unlock: 350,
      tag: '연타 · 독',
      desc: '0코스트 단검으로 손패를 돌리고 독을 쌓아 녹인다.',
      passive: '전투 시작 시 카드 1장 추가 드로우 · 적 처치마다 2 골드',
      deck: ['dagger', 'dagger', 'defend', 'defend', 'twin', 'twin', 'sting', 'guardian']
    },
    mage: {
      id: 'mage', name: '불꽃 마법사', sub: 'MAGE', art: 'mage',
      hp: 66, energy: 3, unlock: 600,
      tag: '광역 · 번개',
      desc: '한 장으로 판을 지우는 광역 마법. 대신 체력이 낮다.',
      passive: '스킬 카드를 쓸 때마다 방어도 +3',
      deck: ['arcane', 'arcane', 'defend', 'defend', 'defend', 'lightning', 'lightning', 'focus', 'insight']
    }
  };
  var CLASS_IDS = ['adventurer', 'rogue', 'mage'];

  /* ---------------------------------------------------------------- 카드 */
  var CARDS = {
    /* 기본 */
    strike:    { name: '일격',        type: 'attack',  cost: 1, rarity: 'basic',  art: 'sword',  fx: [{ k: 'dmg', v: 6 }] },
    defend:    { name: '방패',        type: 'defense', cost: 1, rarity: 'basic',  art: 'shield', fx: [{ k: 'block', v: 6 }] },
    arcane:    { name: '비전 화살',   type: 'attack',  cost: 1, rarity: 'basic',  art: 'orb',    fx: [{ k: 'dmg', v: 6 }] },
    /* 공격 */
    sting:     { name: '독침',        type: 'attack',  cost: 1, rarity: 'common', art: 'venom',  fx: [{ k: 'dmg', v: 3 }, { k: 'poison', v: 3 }] },
    twin:      { name: '연격',        type: 'attack',  cost: 1, rarity: 'common', art: 'twin',   fx: [{ k: 'dmg', v: 4, n: 2 }] },
    heavy:     { name: '강타',        type: 'attack',  cost: 2, rarity: 'common', art: 'axe',    fx: [{ k: 'dmg', v: 14 }] },
    riposte:   { name: '반격',        type: 'attack',  cost: 1, rarity: 'common', art: 'riposte',fx: [{ k: 'block', v: 5 }, { k: 'dmg', v: 3 }] },
    dagger:    { name: '단검',        type: 'attack',  cost: 0, rarity: 'common', art: 'dagger', fx: [{ k: 'dmg', v: 3 }, { k: 'draw', v: 1 }] },
    flame:     { name: '화염구',      type: 'attack',  cost: 2, rarity: 'common', art: 'flame',  fx: [{ k: 'dmg', v: 15 }] },
    whirl:     { name: '회전베기',    type: 'attack',  cost: 2, rarity: 'rare',   art: 'whirl',  fx: [{ k: 'dmgAll', v: 6 }] },
    drain:     { name: '흡혈',        type: 'attack',  cost: 2, rarity: 'rare',   art: 'fangs',  fx: [{ k: 'dmg', v: 7 }, { k: 'heal', v: 4 }] },
    judgment:  { name: '심판',        type: 'attack',  cost: 3, rarity: 'rare',   art: 'judge',  fx: [{ k: 'dmg', v: 22 }] },
    lightning: { name: '번개',        type: 'attack',  cost: 2, rarity: 'rare',   art: 'bolt',   fx: [{ k: 'dmgAll', v: 9 }] },
    slam:      { name: '방패 강타',   type: 'attack',  cost: 1, rarity: 'rare',   art: 'bash',   fx: [{ k: 'dmgBlock', v: 1 }] },
    backstab:  { name: '급습',        type: 'attack',  cost: 0, rarity: 'rare',   art: 'backstab', fx: [{ k: 'dmg', v: 8 }], exhaust: true },
    curseblade:{ name: '저주받은 검', type: 'attack',  cost: 1, rarity: 'rare',   art: 'hex',    fx: [{ k: 'dmg', v: 11 }, { k: 'selfHp', v: 3 }] },
    /* 방어 */
    ironwall:  { name: '철벽',        type: 'defense', cost: 2, rarity: 'common', art: 'wall',   fx: [{ k: 'block', v: 15 }] },
    guardian:  { name: '수호',        type: 'defense', cost: 1, rarity: 'common', art: 'guard',  fx: [{ k: 'block', v: 5 }, { k: 'draw', v: 1 }] },
    fortify:   { name: '단련',        type: 'defense', cost: 1, rarity: 'rare',   art: 'fist',   fx: [{ k: 'block', v: 4 }, { k: 'strength', v: 1 }] },
    thorns:    { name: '가시 갑옷',   type: 'defense', cost: 1, rarity: 'rare',   art: 'thorn',  fx: [{ k: 'block', v: 6 }, { k: 'thorns', v: 3 }] },
    /* 스킬 */
    focus:     { name: '집중',        type: 'skill',   cost: 0, rarity: 'common', art: 'eye',    fx: [{ k: 'energy', v: 1 }, { k: 'draw', v: 1 }] },
    insight:   { name: '통찰',        type: 'skill',   cost: 1, rarity: 'common', art: 'book',   fx: [{ k: 'draw', v: 3 }] },
    weaken:    { name: '약화',        type: 'skill',   cost: 1, rarity: 'common', art: 'curse',  fx: [{ k: 'weak', v: 2 }] },
    crack:     { name: '균열',        type: 'skill',   cost: 1, rarity: 'common', art: 'crack',  fx: [{ k: 'vuln', v: 2 }] },
    mending:   { name: '치유의 빛',   type: 'skill',   cost: 1, rarity: 'common', art: 'heal',   fx: [{ k: 'heal', v: 6 }], exhaust: true },
    smoke:     { name: '연막',        type: 'skill',   cost: 1, rarity: 'common', art: 'smoke',  fx: [{ k: 'block', v: 10 }], exhaust: true },
    goldcoin:  { name: '행운의 동전', type: 'skill',   cost: 0, rarity: 'common', art: 'coin',   fx: [{ k: 'gold', v: 20 }], exhaust: true },
    prayer:    { name: '힘의 기도',   type: 'skill',   cost: 1, rarity: 'rare',   art: 'pray',   fx: [{ k: 'strength', v: 2 }] },
    mist:      { name: '독안개',      type: 'skill',   cost: 1, rarity: 'rare',   art: 'mist',   fx: [{ k: 'poisonAll', v: 3 }] },
    adrenaline:{ name: '아드레날린',  type: 'skill',   cost: 0, rarity: 'rare',   art: 'potion', fx: [{ k: 'energy', v: 2 }], exhaust: true },
    /* 초상급 — 상점·보스 보상 전용 */
    meteor:    { name: '유성',        type: 'attack',  cost: 3, rarity: 'epic',   art: 'meteor', fx: [{ k: 'dmgAll', v: 14 }] },
    soulreap:  { name: '영혼 수확',   type: 'attack',  cost: 2, rarity: 'epic',   art: 'scythe', fx: [{ k: 'dmg', v: 10 }, { k: 'heal', v: 6 }, { k: 'gold', v: 15 }] }
  };

  var CARD_IDS = Object.keys(CARDS);
  var UPGRADE_OVERRIDE = {
    focus: { extra: [{ k: 'draw', v: 1 }] },
    adrenaline: { extra: [{ k: 'draw', v: 1 }] },
    goldcoin: { extra: [{ k: 'gold', v: 15 }] },
    slam: { extra: [{ k: 'block', v: 2 }] },
    soulreap: { extra: [{ k: 'heal', v: 3 }] }
  };

  var TYPE_LABEL = { attack: '공격', defense: '방어', skill: '스킬' };
  var RARITY_LABEL = { basic: '기본', common: '일반', rare: '희귀', epic: '전설' };

  function isPlus(id) { return typeof id === 'string' && id.charAt(id.length - 1) === '+'; }
  function baseId(id) { return isPlus(id) ? id.slice(0, -1) : id; }

  function upValue(e) {
    switch (e.k) {
      case 'dmg': return { k: 'dmg', v: e.v + (e.n ? 2 : 3), n: e.n };
      case 'dmgAll': return { k: 'dmgAll', v: e.v + 3 };
      case 'dmgBlock': return { k: 'dmgBlock', v: e.v + 2 };
      case 'block': return { k: 'block', v: e.v + 3 };
      case 'draw': return { k: 'draw', v: e.v + 1 };
      case 'poison': return { k: 'poison', v: e.v + 2 };
      case 'poisonAll': return { k: 'poisonAll', v: e.v + 2 };
      case 'weak': return { k: 'weak', v: e.v + 1 };
      case 'vuln': return { k: 'vuln', v: e.v + 1 };
      case 'strength': return { k: 'strength', v: e.v + 1 };
      case 'heal': return { k: 'heal', v: e.v + 3 };
      case 'thorns': return { k: 'thorns', v: e.v + 2 };
      case 'selfHp': return { k: 'selfHp', v: Math.max(1, e.v - 1) };
      case 'gold': return { k: 'gold', v: e.v + 10 };
      default: return e;
    }
  }

  function cardDef(id) {
    var base = CARDS[baseId(id)];
    if (!base) return null;
    var plus = isPlus(id);
    var fx = base.fx;
    if (plus) {
      fx = base.fx.map(upValue);
      var ov = UPGRADE_OVERRIDE[baseId(id)];
      if (ov && ov.extra) fx = fx.concat(ov.extra);
    }
    return {
      id: baseId(id) + (plus ? '+' : ''), base: baseId(id), name: base.name + (plus ? '+' : ''),
      type: base.type, cost: base.cost, rarity: base.rarity, art: base.art,
      fx: fx, exhaust: !!base.exhaust, plus: plus,
      rarityLabel: RARITY_LABEL[base.rarity]
    };
  }

  function effectText(fx, exhaust) {
    var parts = [];
    for (var i = 0; i < fx.length; i++) {
      var e = fx[i];
      if (e.k === 'dmg') parts.push(e.n > 1 ? '피해 ' + e.v + '×' + e.n : '피해 ' + e.v);
      else if (e.k === 'dmgAll') parts.push('전체 ' + e.v + ' 피해');
      else if (e.k === 'dmgBlock') parts.push('방어도만큼 피해');
      else if (e.k === 'block') parts.push('방어 ' + e.v);
      else if (e.k === 'draw') parts.push('드로우 ' + e.v);
      else if (e.k === 'poison') parts.push('독 ' + e.v);
      else if (e.k === 'poisonAll') parts.push('전체 독 ' + e.v);
      else if (e.k === 'weak') parts.push('약화 ' + e.v);
      else if (e.k === 'vuln') parts.push('취약 ' + e.v);
      else if (e.k === 'strength') parts.push('힘 +' + e.v);
      else if (e.k === 'heal') parts.push('회복 ' + e.v);
      else if (e.k === 'selfHp') parts.push('체력 −' + e.v);
      else if (e.k === 'energy') parts.push('에너지 +' + e.v);
      else if (e.k === 'thorns') parts.push('가시 ' + e.v);
      else if (e.k === 'gold') parts.push('골드 +' + e.v);
    }
    if (exhaust) parts.push('소멸');
    return parts.join(' · ');
  }
  function cardText(id) { var d = cardDef(id); return d ? effectText(d.fx, d.exhaust) : ''; }
  function cardName(id) { var d = cardDef(id); return d ? d.name : id; }
  function cardCost(id) { var d = cardDef(id); return d ? d.cost : 0; }

  /* ---------------------------------------------------------------- 유물 */
  var RELICS = {
    rune:      { name: '붉은 룬',       art: 'rune',      desc: '전투 시작 시 힘 +1' },
    chalice:   { name: '수호의 성배',   art: 'chalice',   desc: '전투 시작 시 방어도 8' },
    fang:      { name: '독사의 이빨',   art: 'fang',      desc: '전투 시작 시 모든 적에게 독 2' },
    pouch:     { name: '탐욕의 주머니', art: 'pouch',     desc: '전투 승리 골드 +25' },
    heart:     { name: '불멸의 심장',   art: 'heart',     desc: '최대 체력 +12 (즉시 회복)' },
    gloves:    { name: '도적의 장갑',   art: 'glove',     desc: '카드 보상이 4장 중 1장' },
    crystal:   { name: '현자의 수정',   art: 'crystal',   desc: '매 턴 카드 +1장 드로우' },
    banner:    { name: '전사의 깃발',   art: 'banner',    desc: '공격 카드 피해 +2' },
    lantern:   { name: '밤의 등불',     art: 'lantern',   desc: '캠프파이어 회복량 +50%' },
    mirror:    { name: '저주의 거울',   art: 'mirror',    desc: '적 처치 시 체력 4 회복' },
    key:       { name: '황금 열쇠',     art: 'key',       desc: '보물방에서 골드 +80' },
    ring:      { name: '룬의 반지',     art: 'ring',      desc: '매 턴 에너지 +1' },
    hourglass: { name: '모래시계',      art: 'hourglass', desc: '첫 턴에 카드 2장 추가 드로우' },
    emblem:    { name: '철의 문장',     art: 'emblem',    desc: '매 턴 시작 시 방어도 3' },
    ember:     { name: '불씨의 부적',   art: 'ember',     desc: '정예·보스 승리 시 체력 12 회복' },
    coin:      { name: '행운의 주화',   art: 'coin',      desc: '상점 가격 25% 할인' },
    totem:     { name: '늑대 토템',     art: 'totem',     desc: '적이 하나뿐이면 피해 +3' },
    map:       { name: '고대 지도',     art: 'map',       desc: '지도에서 방 4개 중 선택' },
    crown:     { name: '여명의 왕관',   art: 'crown',     desc: '첫 턴 에너지 +2' }
  };
  var RELIC_IDS = Object.keys(RELICS);

  /* ---------------------------------------------------------------- 적 */
  var ENEMIES = {
    slime:    { name: '점액 슬라임', hp: 14, art: 'slime',    tier: 1, xp: 6,
                pattern: [{ atk: 4 }, { atk: 5 }, { block: 4 }] },
    bat:      { name: '동굴 박쥐',   hp: 11, art: 'bat',      tier: 1, xp: 6,
                pattern: [{ atk: 3, hits: 2 }, { atk: 4 }, { atk: 3, hits: 2 }] },
    goblin:   { name: '고블린 약탈자', hp: 20, art: 'goblin', tier: 2, xp: 9,
                pattern: [{ atk: 6 }, { atk: 4 }, { buff: 2 }] },
    spider:   { name: '독거미',      hp: 21, art: 'spider',   tier: 2, xp: 9,
                pattern: [{ poison: 3 }, { atk: 5 }, { poison: 2, atk: 3 }] },
    skeleton: { name: '해골 병사',   hp: 29, art: 'skeleton', tier: 3, xp: 12,
                pattern: [{ atk: 8 }, { atk: 5, block: 5 }, { block: 7 }] },
    wolf:     { name: '굶주린 늑대', hp: 25, art: 'wolf',     tier: 3, xp: 12,
                pattern: [{ atk: 5, hits: 2 }, { atk: 9 }, { buff: 2 }] },
    wraith:   { name: '망령',        hp: 23, art: 'wraith',   tier: 3, xp: 12,
                pattern: [{ poison: 4 }, { atk: 7 }, { poison: 2, atk: 4 }] },
    cultist:  { name: '광신도',      hp: 27, art: 'cultist',  tier: 3, xp: 12,
                pattern: [{ buff: 3 }, { atk: 6 }, { debuff: 2, atk: 4 }] },
    gargoyle: { name: '가고일',      hp: 44, art: 'gargoyle', tier: 5, xp: 24, elite: true,
                pattern: [{ atk: 11 }, { block: 8, atk: 4 }, { debuff: 2, atk: 5 }] },
    knight:   { name: '해골 기사',   hp: 52, art: 'knight',   tier: 6, xp: 27, elite: true,
                pattern: [{ atk: 13 }, { atk: 7, hits: 2 }, { block: 10, atk: 5 }] },
    ogre:     { name: '오우거',      hp: 58, art: 'ogre',     tier: 6, xp: 30, elite: true,
                pattern: [{ atk: 15 }, { block: 10 }, { atk: 8, hits: 2 }] },
    troll:    { name: '동굴 트롤',   hp: 80, art: 'ogre',     tier: 8, xp: 55, boss: true,
                pattern: [{ atk: 12 }, { block: 12 }, { atk: 8, hits: 2 }, { buff: 3 }] },
    lich:     { name: '해골 대왕',   hp: 104, art: 'lich',    tier: 12, xp: 100, boss: true,
                pattern: [{ poison: 5 }, { atk: 13 }, { block: 14, atk: 6 }, { buff: 4 }] },
    dragon:   { name: '고대 드래곤', hp: 160, art: 'dragon',  tier: 16, xp: 160, boss: true,
                pattern: [{ atk: 16 }, { block: 16, atk: 6 }, { poison: 3, atk: 9 }, { buff: 4 }] }
  };
  var ENEMY_IDS = Object.keys(ENEMIES);

  var ROOM_INFO = {
    battle:   { name: '몬스터',   sub: '전투',        art: 'sword',  color: '#9e2b25' },
    elite:    { name: '정예',     sub: '강력한 수호자', art: 'skull',  color: '#7a3b8f' },
    boss:     { name: '보스',     sub: '층의 주인',   art: 'dragon', color: '#8a1f1a' },
    treasure: { name: '보물상자', sub: '유물 획득',   art: 'chest',  color: '#a8761c' },
    campfire: { name: '캠프파이어', sub: '회복 · 강화', art: 'fire',   color: '#b4561c' },
    shop:     { name: '상인',     sub: '카드 · 유물',  art: 'shop',   color: '#2f6b5a' },
    event:    { name: '이벤트',   sub: '알 수 없는 일', art: 'event',  color: '#3d5a8a' }
  };

  /* ---------------------------------------------------------------- 영구 성장 */
  var META_UPGRADES = {
    hp: { key: 'hp', name: '단단한 육체', desc: '시작 최대 체력 +5', max: 8, base: 90, step: 60, unit: '+5' },
    gold: { key: 'gold', name: '든든한 주머니', desc: '시작 골드 +40', max: 5, base: 80, step: 50, unit: '+40' },
    relic: { key: 'relic', name: '가보의 인연', desc: '원정 시작 시 유물 1개', max: 1, base: 400, step: 0, unit: '1개' }
  };
  function upgradeCost(key, level) {
    var u = META_UPGRADES[key];
    if (!u || level >= u.max) return null;
    return u.base + u.step * level;
  }

  /* ---------------------------------------------------------------- 이벤트 */
  var EVENTS = [
    {
      id: 'spring', title: '빛나는 샘', art: 'heal',
      text: '동굴 벽 틈에서 푸른 빛이 새어 나온다. 수정처럼 맑은 물이 고여 있고, 물결이 스스로 반짝인다.',
      choices: [
        { label: '물을 마신다', sub: '회복 또는 최대 체력', fx: { gamble: [0.6, { healPct: 0.3 }, { maxHp: 4, heal: 4 }] } },
        { label: '얼굴을 씻는다', sub: '체력 10 회복', fx: { heal: 10 } },
        { label: '떠난다', sub: '', fx: {} }
      ]
    },
    {
      id: 'altar', title: '피의 제단', art: 'pray',
      text: '검게 그을린 제단 위에 낡은 유물 하나가 놓여 있다. 가까이 가니 제단이 낮게 울린다.',
      choices: [
        { label: '피를 바친다', sub: '체력 8 소모 · 유물 획득', fx: { hp: -8, relic: true } },
        { label: '기도한다', sub: '체력 8 회복', fx: { heal: 8 } },
        { label: '떠난다', sub: '', fx: {} }
      ]
    },
    {
      id: 'chest', title: '버려진 상자', art: 'chest',
      text: '먼지 쌓인 나무 상자가 통로를 막고 있다. 자물쇠는 이미 부서져 있다.',
      choices: [
        { label: '그냥 연다', sub: '골드 … 가끔 함정', fx: { gamble: [0.7, { gold: 95 }, { gold: 35, hp: -9 }] } },
        { label: '함정을 살핀다', sub: '골드 45 확정', fx: { gold: 45 } },
        { label: '떠난다', sub: '', fx: {} }
      ]
    },
    {
      id: 'traveler', title: '길 잃은 모험가', art: 'guard',
      text: '찢어진 망토의 모험가가 벽에 기대어 앉아 있다. 다친 다리를 붙잡고 있다.',
      choices: [
        { label: '치료해 준다', sub: '체력 12 회복 · 최대 체력 +2', fx: { heal: 12, maxHp: 2 } },
        { label: '장비를 산다', sub: '골드 40 · 카드 1장', fx: { gold: -40, card: true } },
        { label: '떠난다', sub: '', fx: {} }
      ]
    },
    {
      id: 'statue', title: '부서진 우상', art: 'skull',
      text: '반쯤 부서진 거대한 석상. 손바닥 위에 동전 몇 닢이 쌓여 있다.',
      choices: [
        { label: '우상을 부순다', sub: '최대 체력 +6 · 체력 10 소모', fx: { maxHp: 6, hp: -10 } },
        { label: '동전을 챙긴다', sub: '골드 70', fx: { gold: 70 } },
        { label: '떠난다', sub: '', fx: {} }
      ]
    },
    {
      id: 'corpse', title: '상인의 시체', art: 'pouch',
      text: '짐을 잔뜩 진 상인이 쓰러져 있다. 아직 온기가 남은 것 같기도 하다.',
      choices: [
        { label: '주머니를 뒤진다', sub: '골드 80 … 가끔 손길', fx: { gamble: [0.75, { gold: 80 }, { gold: 40, hp: -7 }] } },
        { label: '묻어 준다', sub: '체력 15 회복', fx: { heal: 15 } },
        { label: '떠난다', sub: '', fx: {} }
      ]
    }
  ];

  /* ---------------------------------------------------------------- 생성 */
  function newRun(opts) {
    opts = opts || {};
    var cls = CLASSES[opts.cls] ? opts.cls : 'adventurer';
    var meta = opts.meta || {};
    var seed = (opts.seed == null ? Date.now() : opts.seed) >>> 0;
    var up = meta.up || {};
    var maxHp = CLASSES[cls].hp + 5 * (up.hp | 0);
    var deck = CLASSES[cls].deck.slice();
    var run = {
      version: T.version,
      seed: seed,
      rng: seed,
      cls: cls,
      floor: 1,
      rooms: [],
      room: null,
      phase: 'map',
      hp: maxHp,
      maxHp: maxHp,
      maxEnergy: CLASSES[cls].energy,
      level: 1,
      xp: 0,
      gold: 40 * (up.gold | 0),
      deck: deck,
      relics: [],
      battle: null,
      reward: null,
      treasure: null,
      treasureGold: 0,
      shop: null,
      event: null,
      endless: false,
      bossReward: false,
      uid: 1,
      cardUid: 1,
      log: [],
      stats: { battles: 0, kills: 0, played: 0, dmg: 0, turns: 0, gold: 0, floors: 0 },
      startedAt: Date.now()
    };
    if (up.relic) {
      var pool = RELIC_IDS.slice();
      shuffle(run, pool);
      var rid = pool[0];
      run.relics.push(rid);
      if (rid === 'heart') { run.maxHp += 12; run.hp += 12; }
      if (rid === 'ring') run.maxEnergy += 1;
    }
    run.rooms = roomsFor(run, 1);
    return run;
  }

  /* ---------------------------------------------------------------- 지도 */
  function bossForFloor(floor) {
    var table = [[5, 'troll'], [10, 'lich'], [15, 'dragon']];
    for (var i = 0; i < table.length; i++) {
      if (floor === table[i][0]) return table[i][1];
      if (floor < table[i][0]) return table[i][1];
    }
    var cycle = ['troll', 'lich', 'dragon'];
    return cycle[Math.floor(floor / 10) % 3];
  }

  function roomsFor(run, floor) {
    var n = hasRelic(run, 'map') ? 4 : 3;
    if (!run.endless && floor === T.floors) return ['boss'];
    if (floor === 5 || floor === 10 || (run.endless && floor % 10 === 0)) {
      return ['boss', 'campfire', 'shop', 'event'].slice(0, n);
    }
    if (floor === 1) return ['battle', 'treasure', 'campfire'].slice(0, n);

    var pool = ['battle', 'battle', 'battle', 'battle', 'elite', 'treasure', 'campfire', 'shop', 'event'];
    var out = [];
    var guard = 0;
    while (out.length < n && guard++ < 60) {
      var p = pool[ri(run, 0, pool.length - 1)];
      if (out.indexOf(p) < 0) out.push(p);
    }
    if (floor <= 3 && out.indexOf('battle') < 0) out[0] = 'battle';
    if (out.indexOf('battle') < 0 && out.indexOf('boss') < 0) out[out.length - 1] = 'battle';
    return out;
  }

  function hasRelic(run, id) { return run.relics.indexOf(id) >= 0; }
  function aliveEnemies(b) {
    var out = [];
    for (var i = 0; i < b.enemies.length; i++) if (b.enemies[i].hp > 0) out.push(b.enemies[i]);
    return out;
  }
  function allDead(b) { return aliveEnemies(b).length === 0; }
  function firstAlive(b) { return aliveEnemies(b)[0] || null; }
  function enemyByUid(b, uid) {
    for (var i = 0; i < b.enemies.length; i++) if (b.enemies[i].uid === uid) return b.enemies[i];
    return null;
  }

  function intentFor(run, e) {
    var base = ENEMIES[e.kind];
    var pat = base.pattern[e.moveIdx % base.pattern.length];
    var it = {
      atk: pat.atk || 0, hits: pat.hits || 1, block: pat.block || 0,
      poison: pat.poison || 0, buff: pat.buff || 0, debuff: pat.debuff || 0
    };
    if (it.atk) it.atk = Math.max(1, it.atk + e.atkBonus);
    return it;
  }

  function makeEnemies(run, kind) {
    var f = run.floor;
    var list;
    if (kind === 'boss') list = [bossForFloor(f)];
    else if (kind === 'elite') {
      var ep = f <= 6 ? ['gargoyle', 'gargoyle', 'ogre'] : f <= 11 ? ['knight', 'ogre', 'gargoyle'] : ['knight', 'ogre', 'ogre'];
      list = [ep[ri(run, 0, ep.length - 1)]];
    } else {
      var pools;
      if (f <= 2) pools = [['slime'], ['bat'], ['goblin'], ['slime', 'bat']];
      else if (f <= 4) pools = [['goblin'], ['skeleton'], ['spider'], ['bat', 'goblin'], ['slime', 'slime']];
      else if (f <= 6) pools = [['skeleton'], ['wolf'], ['spider', 'bat'], ['goblin', 'goblin'], ['wraith']];
      else if (f <= 8) pools = [['wraith'], ['wolf', 'wolf'], ['skeleton', 'spider'], ['cultist'], ['skeleton', 'wolf']];
      else if (f <= 10) pools = [['cultist', 'wraith'], ['skeleton', 'skeleton'], ['wolf', 'cultist'], ['wraith', 'spider']];
      else pools = [['skeleton', 'cultist'], ['wolf', 'wolf', 'wolf'], ['wraith', 'wraith'], ['cultist', 'spider']];
      list = pools[ri(run, 0, pools.length - 1)].slice();
    }

    var hpMul = 1 + T.hpScale * (f - 1);
    var atkBonus = Math.floor((f - 1) / T.atkEvery);
    if (run.endless) { hpMul += 0.10 * (f - T.floors); atkBonus += Math.floor((f - T.floors) / 2); }

    var used = {};
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var kindId = list[i];
      var base = ENEMIES[kindId];
      var mul = base.boss ? 1 + 0.06 * Math.max(0, f - (kindId === 'dragon' ? 15 : kindId === 'lich' ? 10 : 5)) : hpMul;
      if (kind === 'boss' && base.boss) mul = Math.max(mul, 1);
      var hp = Math.round(base.hp * mul);
      used[kindId] = (used[kindId] || 0) + 1;
      var dup = list.filter(function (k) { return k === kindId; }).length > 1;
      var name = base.name;
      if (dup) name = name + ' ' + (used[kindId] === 1 ? 'A' : used[kindId] === 2 ? 'B' : 'C');
      var e = {
        uid: run.uid++,
        kind: kindId,
        name: name,
        hp: hp, maxHp: hp,
        block: 0, poison: 0, weak: 0, vuln: 0, strength: 0,
        moveIdx: ri(run, 0, base.pattern.length - 1),
        atkBonus: atkBonus,
        art: base.art,
        tier: base.tier,
        xp: base.xp,
        boss: !!base.boss,
        elite: !!base.elite,
        intent: null
      };
      e.intent = intentFor(run, e);
      out.push(e);
    }
    return out;
  }

  function goldFor(run, kind) {
    var v;
    if (kind === 'boss') v = 110 + run.floor * 2;
    else if (kind === 'elite') v = ri(run, 34, 48) + run.floor * 2;
    else v = ri(run, 11, 17) + run.floor * 2;
    if (hasRelic(run, 'pouch')) v += 25;
    return v;
  }

  /* ---------------------------------------------------------------- 덱 */
  function drawCards(run, b, n) {
    var drawn = 0;
    for (var i = 0; i < n; i++) {
      if (b.hand.length >= T.handLimit) break;
      if (b.drawPile.length === 0) {
        if (b.discard.length === 0) break;
        b.drawPile = shuffle(run, b.discard.slice());
        b.discard = [];
        b.shuffles++;
      }
      var id = b.drawPile.pop();
      b.hand.push({ uid: run.cardUid++, id: id });
      drawn++;
    }
    return drawn;
  }

  /* ---------------------------------------------------------------- 전투 */
  function startBattle(run, kind) {
    var b = {
      kind: kind,
      enemies: makeEnemies(run, kind),
      drawPile: [], hand: [], discard: [], exhaust: [],
      energy: run.maxEnergy, maxEnergy: run.maxEnergy,
      block: 0, strength: 0, weak: 0, vuln: 0, poison: 0, thorns: 0,
      turn: 1, over: false, won: false, shuffles: 0,
      log: [], target: 0, played: 0, dmgDealt: 0, kills: 0,
      gold: goldFor(run, kind)
    };
    b.drawPile = shuffle(run, run.deck.slice());
    if (hasRelic(run, 'rune')) b.strength += 1;
    if (hasRelic(run, 'chalice')) b.block += 8;
    if (hasRelic(run, 'emblem')) b.block += 3;
    if (hasRelic(run, 'fang')) {
      for (var i = 0; i < b.enemies.length; i++) b.enemies[i].poison += 2;
    }
    if (hasRelic(run, 'crown')) b.energy += 2;
    b.target = b.enemies[0].uid;
    var draw = T.handSize + (hasRelic(run, 'crystal') ? 1 : 0) + (hasRelic(run, 'hourglass') ? 2 : 0) + (run.cls === 'rogue' ? 1 : 0);
    drawCards(run, b, draw);
    pushLog(b, roomName(kind) + ' — ' + b.enemies.map(function (e) { return e.name; }).join(', '));
    run.battle = b;
    run.phase = 'battle';
    run.stats.battles++;
    return b;
  }

  function roomName(kind) {
    if (kind === 'boss') return '보스전';
    if (kind === 'elite') return '정예전';
    return '전투';
  }

  function pushLog(b, text) {
    b.log.push(text);
    if (b.log.length > 40) b.log.shift();
  }

  function hurtPlayer(run, b, amount, ignoreBlock) {
    var d = Math.max(0, Math.round(amount));
    if (b.vuln > 0) d = Math.floor(d * 1.5);
    if (!ignoreBlock) {
      var absorbed = Math.min(b.block, d);
      b.block -= absorbed;
      d -= absorbed;
    }
    if (d > 0) {
      run.hp -= d;
      if (run.hp <= 0) {
        run.hp = 0;
        b.over = true;
        b.won = false;
        run.phase = 'dead';
        pushLog(b, '쓰러졌다…');
      }
    }
    return d;
  }

  function hitEnemy(run, b, e, base, ctx) {
    if (!e || e.hp <= 0) return 0;
    var d = base + b.strength;
    if (ctx && ctx.card && ctx.card.type === 'attack' && hasRelic(run, 'banner')) d += 2;
    if (hasRelic(run, 'totem') && aliveEnemies(b).length === 1) d += 3;
    if (b.weak > 0) d = Math.floor(d * 0.75);
    if (e.vuln > 0) d = Math.floor(d * 1.5);
    d = Math.max(0, d);
    var absorbed = Math.min(e.block, d);
    e.block -= absorbed;
    var hp = d - absorbed;
    e.hp -= hp;
    b.dmgDealt += hp;
    run.stats.dmg += hp;
    if (hp > 0) pushLog(b, e.name + '에게 ' + hp + ' 피해');
    if (e.hp <= 0) {
      e.hp = 0;
      onKill(run, b, e);
    }
    return hp;
  }

  function onKill(run, b, e) {
    b.kills++;
    run.stats.kills++;
    pushLog(b, e.name + ' 처치!');
    if (hasRelic(run, 'mirror')) healRun(run, 4);
    if (run.cls === 'rogue') run.gold += 2;
    gainXp(run, e.xp || 8);
  }

  function xpNeed(level) { return 15 + 15 * (level - 1); }
  function gainXp(run, amount) {
    run.xp += amount;
    while (run.xp >= xpNeed(run.level)) {
      run.xp -= xpNeed(run.level);
      run.level++;
      run.maxHp += 6;
      run.hp = Math.min(run.maxHp, run.hp + 8);
      run.levelUps = (run.levelUps || 0) + 1;
      run.lastLevel = run.level;
    }
  }

  function healRun(run, amount) {
    var before = run.hp;
    run.hp = Math.min(run.maxHp, run.hp + Math.max(0, amount));
    return run.hp - before;
  }

  function pickTarget(b, preferred) {
    if (preferred && preferred.hp > 0) return preferred;
    var alive = aliveEnemies(b);
    if (!alive.length) return null;
    var cur = enemyByUid(b, b.target);
    if (cur && cur.hp > 0) return cur;
    return alive[0];
  }

  function applyFx(run, b, fx, target, ctx) {
    for (var i = 0; i < fx.length; i++) {
      var e = fx[i];
      if (e.k === 'dmg') {
        var hits = e.n || 1;
        for (var h = 0; h < hits; h++) {
          var t = pickTarget(b, target);
          if (!t) break;
          hitEnemy(run, b, t, e.v, ctx);
          target = t;
        }
      } else if (e.k === 'dmgAll') {
        var all = aliveEnemies(b);
        for (var j = 0; j < all.length; j++) hitEnemy(run, b, all[j], e.v, ctx);
      } else if (e.k === 'dmgBlock') {
        var bt = pickTarget(b, target);
        if (bt) hitEnemy(run, b, bt, b.block * e.v, ctx);
      } else if (e.k === 'block') {
        b.block += e.v;
      } else if (e.k === 'draw') {
        drawCards(run, b, e.v);
      } else if (e.k === 'poison') {
        var pt = pickTarget(b, target);
        if (pt) { pt.poison += e.v; pushLog(b, pt.name + ' 독 ' + e.v); }
      } else if (e.k === 'poisonAll') {
        var alive2 = aliveEnemies(b);
        for (var k = 0; k < alive2.length; k++) alive2[k].poison += e.v;
        pushLog(b, '모든 적에게 독 ' + e.v);
      } else if (e.k === 'weak') {
        var wt = pickTarget(b, target);
        if (wt) { wt.weak += e.v; pushLog(b, wt.name + ' 약화 ' + e.v); }
      } else if (e.k === 'vuln') {
        var vt = pickTarget(b, target);
        if (vt) { vt.vuln += e.v; pushLog(b, vt.name + ' 취약 ' + e.v); }
      } else if (e.k === 'strength') {
        b.strength += e.v;
        pushLog(b, '힘 +' + e.v);
      } else if (e.k === 'heal') {
        var got = healRun(run, e.v);
        if (got) pushLog(b, '체력 +' + got);
      } else if (e.k === 'selfHp') {
        hurtPlayer(run, b, e.v, true);
        pushLog(b, '체력 −' + e.v);
      } else if (e.k === 'energy') {
        b.energy += e.v;
      } else if (e.k === 'thorns') {
        b.thorns += e.v;
      } else if (e.k === 'gold') {
        run.gold += e.v;
        run.stats.gold += e.v;
        pushLog(b, '골드 +' + e.v);
      }
    }
  }

  function playCard(run, handIdx, targetUid) {
    var b = run.battle;
    if (!b || run.phase !== 'battle' || b.over) return { ok: false, reason: 'over' };
    var card = b.hand[handIdx];
    if (!card) return { ok: false, reason: 'invalid' };
    var def = cardDef(card.id);
    if (!def) return { ok: false, reason: 'invalid' };
    if (def.cost > b.energy) return { ok: false, reason: 'energy' };

    b.energy -= def.cost;
    b.hand.splice(handIdx, 1);
    var target = targetUid != null ? enemyByUid(b, targetUid) : enemyByUid(b, b.target);
    if (target && target.hp <= 0) target = firstAlive(b);
    applyFx(run, b, def.fx, target, { card: def });
    if (run.cls === 'mage' && def.type === 'skill') b.block += 3;
    b.played++;
    run.stats.played++;
    if (def.exhaust) b.exhaust.push(card.id);
    else b.discard.push(card.id);
    pushLog(b, def.name + ' 사용');

    if (run.phase === 'battle' && allDead(b)) winBattle(run, b);
    return { ok: true, card: def.id };
  }

  function startPlayerTurn(run, b) {
    b.turn++;
    b.block = 0;
    b.energy = run.maxEnergy;
    if (hasRelic(run, 'emblem')) b.block += 3;
    if (b.weak > 0) b.weak--;
    if (b.vuln > 0) b.vuln--;
    if (b.poison > 0) {
      var p = b.poison;
      b.poison--;
      hurtPlayer(run, b, p, true);
      pushLog(b, '독 피해 ' + p);
      if (run.phase === 'dead') return;
    }
    var n = T.handSize + (hasRelic(run, 'crystal') ? 1 : 0);
    drawCards(run, b, n);
    run.stats.turns++;
  }

  function endTurn(run) {
    var b = run.battle;
    if (!b || run.phase !== 'battle' || b.over) return false;

    for (var i = 0; i < b.hand.length; i++) b.discard.push(b.hand[i].id);
    b.hand = [];

    var alive = aliveEnemies(b);
    for (var j = 0; j < alive.length; j++) {
      var e0 = alive[j];
      if (e0.poison > 0) {
        var pd = e0.poison;
        e0.poison--;
        e0.hp -= pd;
        b.dmgDealt += pd;
        pushLog(b, e0.name + ' 독 피해 ' + pd);
        if (e0.hp <= 0) { e0.hp = 0; onKill(run, b, e0); }
      }
    }
    if (allDead(b)) { winBattle(run, b); return true; }

    alive = aliveEnemies(b);
    for (var k = 0; k < alive.length; k++) {
      var e = alive[k];
      if (e.hp <= 0) continue;
      var it = e.intent;
      e.block = 0;
      if (it.block) e.block += it.block;
      if (it.atk) {
        var dmg = it.atk + e.strength;
        if (e.weak > 0) dmg = Math.floor(dmg * 0.75);
        var hits = it.hits || 1;
        for (var h = 0; h < hits; h++) {
          hurtPlayer(run, b, dmg, false);
          pushLog(b, e.name + ' 공격 ' + dmg);
          if (b.thorns > 0 && e.hp > 0) {
            e.hp -= b.thorns;
            pushLog(b, e.name + ' 가시 피해 ' + b.thorns);
            if (e.hp <= 0) { e.hp = 0; onKill(run, b, e); break; }
          }
          if (run.phase === 'dead') return true;
        }
      }
      if (e.hp <= 0) continue;
      if (it.poison) { b.poison += it.poison; pushLog(b, '독 ' + it.poison + ' 부여'); }
      if (it.buff) { e.strength += it.buff; pushLog(b, e.name + ' 힘 +' + it.buff); }
      if (it.debuff) { b.weak += it.debuff; pushLog(b, '약화 ' + it.debuff); }
      if (e.weak > 0) e.weak--;
      if (e.vuln > 0) e.vuln--;
      e.moveIdx++;
      e.intent = intentFor(run, e);
      if (run.phase === 'dead') return true;
    }

    if (allDead(b)) { winBattle(run, b); return true; }
    startPlayerTurn(run, b);
    return true;
  }

  function winBattle(run, b) {
    b.over = true;
    b.won = true;
    run.gold += b.gold;
    run.stats.gold += b.gold;
    pushLog(b, '승리! +' + b.gold + ' 골드');
    if (hasRelic(run, 'ember') && (b.kind === 'elite' || b.kind === 'boss')) healRun(run, 12);
    if (run.cls === 'adventurer') healRun(run, 4);

    if (b.kind === 'boss') {
      if (!run.endless && run.floor === T.floors) {
        run.phase = 'victory';
        run.endlessReady = true;
        run.battle = null;
        return;
      }
      run.battle = null;
      run.bossReward = true;
      run.treasure = pickRelics(run, 3);
      run.treasureGold = 0;
      run.phase = 'treasure';
      return;
    }
    run.reward = { cards: rewardOptions(run, b.kind), kind: b.kind, gold: 0 };
    run.phase = 'reward';
  }

  function rewardOptions(run, kind) {
    var n = hasRelic(run, 'gloves') ? 4 : T.rewardCount;
    if (kind === 'elite') n = Math.max(n, 4);
    var rareChance = kind === 'elite' ? 0.34 : 0.18;
    var pool = CARD_IDS.filter(function (id) { return CARDS[id].rarity === 'common' || CARDS[id].rarity === 'rare'; });
    var out = [];
    var guard = 0;
    while (out.length < n && guard++ < 400) {
      var rare = rand(run) < rareChance;
      var cands = pool.filter(function (id) { return (CARDS[id].rarity === 'rare') === rare; });
      var pick = cands[Math.floor(rand(run) * cands.length)];
      if (pick && out.indexOf(pick) < 0) out.push(pick);
    }
    return out;
  }

  function pickReward(run, id) {
    if (run.phase !== 'reward' || !run.reward) return false;
    if (run.reward.cards.indexOf(id) < 0) return false;
    run.deck.push(id);
    run.reward = null;
    nextRoom(run);
    return true;
  }

  function skipReward(run) {
    if (run.phase !== 'reward') return false;
    run.reward = null;
    nextRoom(run);
    return true;
  }

  function nextRoom(run) {
    run.battle = null;
    run.reward = null;
    run.treasure = null;
    run.treasureGold = 0;
    run.shop = null;
    run.event = null;
    run.bossReward = false;
    run.floor += 1;
    run.room = null;
    run.stats.floors = Math.max(run.stats.floors || 0, run.floor - 1);
    run.rooms = roomsFor(run, run.floor);
    run.phase = 'map';
  }

  /* ---------------------------------------------------------------- 방 */
  function enterRoom(run, type) {
    if (run.phase !== 'map') return false;
    if (!run.rooms || run.rooms.indexOf(type) < 0) return false;
    run.room = type;
    if (type === 'battle' || type === 'elite' || type === 'boss') {
      startBattle(run, type);
    } else if (type === 'campfire') {
      run.phase = 'campfire';
    } else if (type === 'treasure') {
      run.treasure = pickRelics(run, 3);
      run.treasureGold = hasRelic(run, 'key') ? 80 : 0;
      run.phase = 'treasure';
    } else if (type === 'shop') {
      run.shop = makeShop(run);
      run.phase = 'shop';
    } else if (type === 'event') {
      var ev = EVENTS[ri(run, 0, EVENTS.length - 1)];
      run.event = { id: ev.id, done: false, result: '' };
      run.phase = 'event';
    }
    return true;
  }

  function pickRelics(run, n) {
    var pool = RELIC_IDS.filter(function (id) { return !hasRelic(run, id); });
    shuffle(run, pool);
    return pool.slice(0, n);
  }

  function takeRelic(run, idx) {
    if (run.phase !== 'treasure' || !run.treasure) return false;
    var id = run.treasure[idx];
    if (!id) return false;
    if (hasRelic(run, id)) return false;
    run.relics.push(id);
    if (id === 'heart') { run.maxHp += 12; healRun(run, 12); }
    if (id === 'ring') run.maxEnergy += 1;
    run.treasure = null;
    nextRoom(run);
    return true;
  }

  function leaveTreasure(run) {
    if (run.phase !== 'treasure') return false;
    run.gold += 40 + run.treasureGold;
    run.stats.gold += 40 + run.treasureGold;
    run.treasure = null;
    nextRoom(run);
    return true;
  }

  function campHeal(run) {
    if (run.phase !== 'campfire') return false;
    var amount = Math.round(run.maxHp * T.campHeal * (hasRelic(run, 'lantern') ? 1.5 : 1));
    healRun(run, amount);
    run.campResult = '체력 ' + amount + ' 회복';
    nextRoom(run);
    return true;
  }

  function campUpgrade(run, deckIdx) {
    if (run.phase !== 'campfire') return false;
    var id = run.deck[deckIdx];
    if (!id || isPlus(id)) return false;
    run.deck[deckIdx] = id + '+';
    run.campResult = cardName(id) + ' 강화';
    nextRoom(run);
    return true;
  }

  function campLeave(run) {
    if (run.phase !== 'campfire') return false;
    nextRoom(run);
    return true;
  }

  /* ---------------------------------------------------------------- 상점 */
  function makeShop(run) {
    var pool = CARD_IDS.filter(function (id) { return CARDS[id].rarity !== 'basic'; });
    shuffle(run, pool);
    var cards = [];
    for (var i = 0; i < pool.length && cards.length < 3; i++) {
      var id = pool[i];
      var price = CARDS[id].rarity === 'rare' ? 85 : CARDS[id].rarity === 'epic' ? 130 : 50;
      price += Math.floor(run.floor / 5) * 10;
      if (hasRelic(run, 'coin')) price = Math.round(price * 0.75);
      cards.push({ id: id, price: price, sold: false });
    }
    var relicPool = RELIC_IDS.filter(function (id) { return !hasRelic(run, id); });
    shuffle(run, relicPool);
    var relicPrice = 135 + Math.floor(run.floor / 5) * 15;
    if (hasRelic(run, 'coin')) relicPrice = Math.round(relicPrice * 0.75);
    var healPrice = 45;
    var removePrice = 65;
    if (hasRelic(run, 'coin')) { healPrice = Math.round(healPrice * 0.75); removePrice = Math.round(removePrice * 0.75); }
    return {
      cards: cards,
      relic: relicPool.length ? { id: relicPool[0], price: relicPrice, sold: false } : null,
      heal: { price: healPrice, sold: false },
      remove: { price: removePrice, sold: false }
    };
  }

  function shopBuy(run, what, idx) {
    if (run.phase !== 'shop' || !run.shop) return { ok: false, reason: 'phase' };
    var s = run.shop;
    if (what === 'card') {
      var c = s.cards[idx];
      if (!c || c.sold) return { ok: false, reason: 'sold' };
      if (run.gold < c.price) return { ok: false, reason: 'gold' };
      run.gold -= c.price;
      c.sold = true;
      run.deck.push(c.id);
      return { ok: true, got: cardName(c.id) };
    }
    if (what === 'relic') {
      var r = s.relic;
      if (!r || r.sold) return { ok: false, reason: 'sold' };
      if (run.gold < r.price) return { ok: false, reason: 'gold' };
      run.gold -= r.price;
      r.sold = true;
      run.relics.push(r.id);
      if (r.id === 'heart') { run.maxHp += 12; healRun(run, 12); }
      if (r.id === 'ring') run.maxEnergy += 1;
      return { ok: true, got: RELICS[r.id].name };
    }
    if (what === 'heal') {
      if (s.heal.sold) return { ok: false, reason: 'sold' };
      if (run.gold < s.heal.price) return { ok: false, reason: 'gold' };
      run.gold -= s.heal.price;
      s.heal.sold = true;
      healRun(run, Math.round(run.maxHp * 0.3));
      return { ok: true, got: '체력 회복' };
    }
    if (what === 'remove') {
      if (s.remove.sold) return { ok: false, reason: 'sold' };
      if (run.gold < s.remove.price) return { ok: false, reason: 'gold' };
      if (idx == null || !run.deck[idx]) return { ok: false, reason: 'invalid' };
      run.gold -= s.remove.price;
      s.remove.sold = true;
      var removed = cardName(run.deck[idx]);
      run.deck.splice(idx, 1);
      return { ok: true, got: removed + ' 제거' };
    }
    return { ok: false, reason: 'invalid' };
  }

  function shopLeave(run) {
    if (run.phase !== 'shop') return false;
    nextRoom(run);
    return true;
  }

  /* ---------------------------------------------------------------- 이벤트 */
  function currentEvent(run) {
    if (!run.event) return null;
    for (var i = 0; i < EVENTS.length; i++) if (EVENTS[i].id === run.event.id) return EVENTS[i];
    return null;
  }

  function eventChoice(run, idx) {
    if (run.phase !== 'event' || !run.event || run.event.done) return null;
    var ev = currentEvent(run);
    if (!ev) return null;
    var ch = ev.choices[idx];
    if (!ch) return null;
    var fx = ch.fx || {};
    var lines = [];
    if (fx.gamble) {
      var win = rand(run) < fx.gamble[0];
      fx = win ? fx.gamble[1] : fx.gamble[2];
      lines.push(win ? '좋은 결과였다.' : '좋지 않은 결과였다.');
    }
    if (fx.gold) { run.gold = Math.max(0, run.gold + fx.gold); run.stats.gold += Math.max(0, fx.gold); lines.push('골드 ' + (fx.gold > 0 ? '+' : '') + fx.gold); }
    if (fx.healPct) { var h = healRun(run, Math.round(run.maxHp * fx.healPct)); lines.push('체력 +' + h); }
    if (fx.heal) { var h2 = healRun(run, fx.heal); lines.push('체력 +' + h2); }
    if (fx.maxHp) { run.maxHp += fx.maxHp; run.hp = Math.min(run.maxHp, run.hp + fx.maxHp); lines.push('최대 체력 +' + fx.maxHp); }
    if (fx.hp) {
      if (fx.hp < 0) { hurtPlayer(run, { block: 0, vuln: 0, over: false, enemies: [] }, -fx.hp, true); lines.push('체력 ' + fx.hp); }
      else { var h3 = healRun(run, fx.hp); lines.push('체력 +' + h3); }
    }
    if (fx.relic) {
      var got = pickRelics(run, 1);
      if (got.length) {
        run.relics.push(got[0]);
        if (got[0] === 'heart') { run.maxHp += 12; healRun(run, 12); }
        if (got[0] === 'ring') run.maxEnergy += 1;
        lines.push('유물 «' + RELICS[got[0]].name + '» 획득');
      }
    }
    if (fx.card) {
      var opts = rewardOptions(run, 'battle');
      var pick = opts[Math.floor(rand(run) * opts.length)];
      run.deck.push(pick);
      lines.push('카드 «' + cardName(pick) + '» 획득');
    }
    if (run.hp <= 0) {
      run.phase = 'dead';
      run.event.done = true;
      run.event.result = lines.join(' · ');
      return { lines: lines, dead: true };
    }
    run.event.done = true;
    run.event.result = lines.length ? lines.join(' · ') : '아무 일도 일어나지 않았다.';
    return { lines: lines, dead: false };
  }

  function eventLeave(run) {
    if (run.phase !== 'event' || !run.event) return false;
    nextRoom(run);
    return true;
  }

  /* ---------------------------------------------------------------- 심연 */
  function enterAbyss(run) {
    if (run.phase !== 'victory') return false;
    run._finalized = false;
    run.rewardGold = 0;
    run.endless = true;
    run.endlessReady = false;
    run.floor = T.floors + 1;
    run.rooms = roomsFor(run, run.floor);
    run.phase = 'map';
    return true;
  }

  /* ---------------------------------------------------------------- 표시 */
  function intentParts(it) {
    var out = [];
    if (it.atk) out.push({ k: 'atk', v: it.atk, hits: it.hits > 1 ? it.hits : 0 });
    if (it.block) out.push({ k: 'block', v: it.block });
    if (it.poison) out.push({ k: 'poison', v: it.poison });
    if (it.buff) out.push({ k: 'buff', v: it.buff });
    if (it.debuff) out.push({ k: 'debuff', v: it.debuff });
    return out;
  }

  function relicName(id) { return RELICS[id] ? RELICS[id].name : id; }

  /* ---------------------------------------------------------------- 내보내기 */
  var CORE = {
    T: T, CLASSES: CLASSES, CLASS_IDS: CLASS_IDS,
    CARDS: CARDS, CARD_IDS: CARD_IDS, TYPE_LABEL: TYPE_LABEL, RARITY_LABEL: RARITY_LABEL,
    RELICS: RELICS, RELIC_IDS: RELIC_IDS, ENEMIES: ENEMIES, ENEMY_IDS: ENEMY_IDS,
    ROOM_INFO: ROOM_INFO, META_UPGRADES: META_UPGRADES, EVENTS: EVENTS,
    cardDef: cardDef, cardText: cardText, cardName: cardName, cardCost: cardCost,
    effectText: effectText, isPlus: isPlus, baseId: baseId,
    newRun: newRun, roomsFor: roomsFor, bossForFloor: bossForFloor,
    startBattle: startBattle, playCard: playCard, endTurn: endTurn, drawCards: drawCards,
    aliveEnemies: aliveEnemies, firstAlive: firstAlive, enemyByUid: enemyByUid,
    intentFor: intentFor, intentParts: intentParts,
    rewardOptions: rewardOptions, pickReward: pickReward, skipReward: skipReward,
    enterRoom: enterRoom, takeRelic: takeRelic, leaveTreasure: leaveTreasure,
    campHeal: campHeal, campUpgrade: campUpgrade, campLeave: campLeave,
    makeShop: makeShop, shopBuy: shopBuy, shopLeave: shopLeave,
    currentEvent: currentEvent, eventChoice: eventChoice, eventLeave: eventLeave,
    enterAbyss: enterAbyss, hasRelic: hasRelic, healRun: healRun,
    hitEnemy: hitEnemy, hurtPlayer: hurtPlayer, winBattle: winBattle,
    gainXp: gainXp, xpNeed: xpNeed, upgradeCost: upgradeCost,
    nextRoom: nextRoom, pickRelics: pickRelics, goldFor: goldFor,
    rand: rand, ri: ri, shuffle: shuffle, relicName: relicName
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = CORE;
  global.CORE = CORE;
})(typeof window !== 'undefined' ? window : globalThis);
