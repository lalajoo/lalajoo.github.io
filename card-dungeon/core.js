/* =========================================================================
   한 손 카드 던전 · CARD DUNGEON — 규칙 엔진 (DOM 없음 · 결정적 난수)
   카드 · 유물 · 몬스터 · 전투 · 층 진행의 모든 규칙이 여기에 있다.
   game.js 는 이 상태를 그리기만 한다.
   ========================================================================= */
(function (global) {
  'use strict';

  /* ---------------------------------------------------------------- 상수 */
  var T = {
    version: 1,
    startHp: 75,
    maxEnergy: 3,
    handSize: 5,
    handLimit: 10,
    floors: 10,
    campHeal: 0.35,
    hpScale: 0.07,      // 층당 적 체력 증가
    atkEvery: 3,        // 3층마다 적 공격 +1
    ascHp: 0.22,        // 승천 1단계당 적 체력 +22%
    ascAtk: 2,          // 승천 1단계당 적 공격 +2
    rewardCount: 3,
    gold: { battle: [12, 20], elite: [38, 52], boss: 120 }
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

  /* ---------------------------------------------------------------- 카드 */
  /* fx: dmg / dmgAll / block / draw / poison / poisonAll / weak / vuln /
         strength / heal / energy                                       */
  var CARDS = {
    strike:   { name: '일격',      type: 'attack',  cost: 1, rarity: 'basic', art: 'sword',    fx: [{ k: 'dmg', v: 6 }], up: { fx: [{ k: 'dmg', v: 9 }] } },
    defend:   { name: '방패',      type: 'defense', cost: 1, rarity: 'basic', art: 'shield',   fx: [{ k: 'block', v: 6 }], up: { fx: [{ k: 'block', v: 9 }] } },
    sting:    { name: '독침',      type: 'attack',  cost: 1, rarity: 'common', art: 'venom',   fx: [{ k: 'dmg', v: 3 }, { k: 'poison', v: 3 }], up: { fx: [{ k: 'dmg', v: 4 }, { k: 'poison', v: 4 }] } },
    twin:     { name: '연격',      type: 'attack',  cost: 1, rarity: 'common', art: 'twin',    fx: [{ k: 'dmg', v: 4, n: 2 }], up: { fx: [{ k: 'dmg', v: 5, n: 2 }] } },
    heavy:    { name: '강타',      type: 'attack',  cost: 2, rarity: 'common', art: 'axe',     fx: [{ k: 'dmg', v: 14 }], up: { fx: [{ k: 'dmg', v: 20 }] } },
    riposte:  { name: '반격',      type: 'attack',  cost: 1, rarity: 'common', art: 'riposte', fx: [{ k: 'block', v: 5 }, { k: 'dmg', v: 3 }], up: { fx: [{ k: 'block', v: 7 }, { k: 'dmg', v: 4 }] } },
    dagger:   { name: '단검',      type: 'attack',  cost: 0, rarity: 'common', art: 'dagger',  fx: [{ k: 'dmg', v: 3 }, { k: 'draw', v: 1 }], up: { fx: [{ k: 'dmg', v: 5 }, { k: 'draw', v: 1 }] } },
    whirl:    { name: '회전베기',  type: 'attack',  cost: 2, rarity: 'rare', art: 'whirl',     fx: [{ k: 'dmgAll', v: 6 }], up: { fx: [{ k: 'dmgAll', v: 9 }] } },
    drain:    { name: '흡혈',      type: 'attack',  cost: 2, rarity: 'rare', art: 'fangs',     fx: [{ k: 'dmg', v: 7 }, { k: 'heal', v: 4 }], up: { fx: [{ k: 'dmg', v: 10 }, { k: 'heal', v: 6 }] } },
    judgment: { name: '심판',      type: 'attack',  cost: 3, rarity: 'rare', art: 'judge',     fx: [{ k: 'dmg', v: 22 }], up: { fx: [{ k: 'dmg', v: 30 }] } },
    ironwall: { name: '철벽',      type: 'defense', cost: 2, rarity: 'common', art: 'wall',    fx: [{ k: 'block', v: 15 }], up: { fx: [{ k: 'block', v: 21 }] } },
    guardian: { name: '수호',      type: 'defense', cost: 1, rarity: 'common', art: 'guard',   fx: [{ k: 'block', v: 5 }, { k: 'draw', v: 1 }], up: { fx: [{ k: 'block', v: 7 }, { k: 'draw', v: 1 }] } },
    fortify:  { name: '단련',      type: 'defense', cost: 1, rarity: 'rare', art: 'fist',      fx: [{ k: 'block', v: 3 }, { k: 'strength', v: 1 }], up: { fx: [{ k: 'block', v: 5 }, { k: 'strength', v: 2 }] } },
    focus:    { name: '집중',      type: 'skill',   cost: 0, rarity: 'common', art: 'eye',      fx: [{ k: 'energy', v: 1 }, { k: 'draw', v: 1 }], up: { fx: [{ k: 'energy', v: 1 }, { k: 'draw', v: 2 }] } },
    prayer:   { name: '힘의 기도', type: 'skill',   cost: 1, rarity: 'rare', art: 'pray',       fx: [{ k: 'strength', v: 2 }], up: { fx: [{ k: 'strength', v: 3 }] } },
    weaken:   { name: '약화',      type: 'skill',   cost: 1, rarity: 'common', art: 'curse',    fx: [{ k: 'weak', v: 2 }], up: { fx: [{ k: 'weak', v: 3 }] } },
    mist:     { name: '독안개',    type: 'skill',   cost: 1, rarity: 'rare', art: 'mist',       fx: [{ k: 'poisonAll', v: 3 }], up: { fx: [{ k: 'poisonAll', v: 4 }] } },
    mending:  { name: '치유의 빛', type: 'skill',   cost: 1, rarity: 'common', art: 'heal',     fx: [{ k: 'heal', v: 6 }], exhaust: true, up: { fx: [{ k: 'heal', v: 9 }] } },
    smoke:    { name: '연막',      type: 'skill',   cost: 1, rarity: 'common', art: 'smoke',    fx: [{ k: 'block', v: 10 }], exhaust: true, up: { fx: [{ k: 'block', v: 14 }] } },
    insight:  { name: '통찰',      type: 'skill',   cost: 1, rarity: 'common', art: 'book',     fx: [{ k: 'draw', v: 3 }], up: { fx: [{ k: 'draw', v: 4 }] } },
    curse:    { name: '저주받은 검', type: 'attack', cost: 1, rarity: 'rare', art: 'hex',      fx: [{ k: 'dmg', v: 11 }, { k: 'heal', v: -3 }], up: { fx: [{ k: 'dmg', v: 15 }, { k: 'heal', v: -3 }] } }
  };

  var CARD_IDS = Object.keys(CARDS);
  var REWARD_POOL = CARD_IDS.filter(function (id) { return CARDS[id].rarity !== 'basic'; });

  var TYPE_LABEL = { attack: '공격', defense: '방어', skill: '스킬' };

  function isPlus(id) { return typeof id === 'string' && id.charAt(id.length - 1) === '+'; }
  function baseId(id) { return isPlus(id) ? id.slice(0, -1) : id; }

  function cardDef(id) {
    var base = CARDS[baseId(id)];
    if (!base) return null;
    var def = {
      id: id, base: baseId(id), name: base.name, type: base.type, cost: base.cost,
      rarity: base.rarity, art: base.art, fx: base.fx, exhaust: !!base.exhaust, plus: isPlus(id)
    };
    if (def.plus && base.up) {
      if (base.up.fx) def.fx = base.up.fx;
      if (base.up.cost != null) def.cost = base.up.cost;
      def.name = base.name + '+';
    }
    return def;
  }

  function effectText(fx, exhaust) {
    var parts = [];
    for (var i = 0; i < fx.length; i++) {
      var e = fx[i];
      if (e.k === 'dmg') parts.push(e.n > 1 ? '피해 ' + e.v + '×' + e.n : '피해 ' + e.v);
      else if (e.k === 'dmgAll') parts.push('전체 ' + e.v + ' 피해');
      else if (e.k === 'block') parts.push('방어 ' + e.v);
      else if (e.k === 'draw') parts.push('드로우 ' + e.v);
      else if (e.k === 'poison') parts.push('독 ' + e.v);
      else if (e.k === 'poisonAll') parts.push('전체 독 ' + e.v);
      else if (e.k === 'weak') parts.push('약화 ' + e.v);
      else if (e.k === 'vuln') parts.push('취약 ' + e.v);
      else if (e.k === 'strength') parts.push('힘 +' + e.v);
      else if (e.k === 'heal') parts.push(e.v >= 0 ? '회복 ' + e.v : '체력 ' + e.v);
      else if (e.k === 'energy') parts.push('에너지 +' + e.v);
    }
    if (exhaust) parts.push('소멸');
    return parts.join(' · ');
  }
  function cardText(id) { var d = cardDef(id); return d ? effectText(d.fx, d.exhaust) : ''; }
  function cardName(id) { var d = cardDef(id); return d ? d.name : id; }
  function cardCost(id) { var d = cardDef(id); return d ? d.cost : 0; }

  /* ---------------------------------------------------------------- 유물 */
  var RELICS = {
    rune:    { name: '붉은 룬',       art: 'rune',   desc: '전투 시작 시 힘 +1' },
    chalice: { name: '수호의 성배',   art: 'chalice', desc: '전투 시작 시 방어도 8' },
    fang:    { name: '독사의 이빨',   art: 'fang',   desc: '전투 시작 시 모든 적에게 독 2' },
    pouch:   { name: '탐욕의 주머니', art: 'pouch',  desc: '전투 승리 시 골드 +25' },
    heart:   { name: '불멸의 심장',   art: 'heart',  desc: '최대 체력 +12 (즉시 회복)' },
    gloves:  { name: '도적의 장갑',   art: 'glove',  desc: '카드 보상이 4장 중 1장' },
    crystal: { name: '현자의 수정',   art: 'crystal', desc: '매 턴 카드 +1장 드로우' },
    banner:  { name: '전사의 깃발',   art: 'banner', desc: '공격 카드 피해 +2' },
    lantern: { name: '밤의 등불',     art: 'lantern', desc: '캠프파이어 회복량 +50%' },
    mirror:  { name: '저주의 거울',   art: 'mirror', desc: '적 처치 시 체력 4 회복' },
    key:     { name: '황금 열쇠',     art: 'key',    desc: '보물방에서 골드 +80' },
    ring:    { name: '룬의 반지',     art: 'ring',   desc: '매 턴 에너지 +1' },
    hourglass: { name: '모래시계',    art: 'hourglass', desc: '첫 턴에 카드 2장 추가 드로우' }
  };
  var RELIC_IDS = Object.keys(RELICS);

  /* ---------------------------------------------------------------- 적 */
  var ENEMIES = {
    slime:    { name: '점액 슬라임', hp: 16, art: 'slime',    size: 'sm',
                pattern: [{ atk: 6 }, { atk: 5 }, { block: 5 }] },
    bat:      { name: '동굴 박쥐',   hp: 12, art: 'bat',      size: 'sm',
                pattern: [{ atk: 4, hits: 2 }, { atk: 3, hits: 2 }, { atk: 5 }] },
    goblin:   { name: '고블린 약탈자', hp: 24, art: 'goblin', size: 'md',
                pattern: [{ atk: 8 }, { atk: 5 }, { buff: 2 }] },
    skeleton: { name: '해골 병사',   hp: 30, art: 'skeleton', size: 'md',
                pattern: [{ atk: 9 }, { atk: 6, block: 6 }, { block: 8 }] },
    wraith:   { name: '망령',        hp: 26, art: 'wraith',   size: 'md',
                pattern: [{ poison: 4 }, { atk: 7 }, { poison: 3, atk: 4 }] },
    gargoyle: { name: '가고일',      hp: 46, art: 'gargoyle', size: 'lg', elite: true,
                pattern: [{ atk: 13 }, { block: 10, atk: 4 }, { debuff: 2, atk: 6 }] },
    knight:   { name: '해골 기사',   hp: 54, art: 'knight',   size: 'lg', elite: true,
                pattern: [{ atk: 15 }, { atk: 8, hits: 2 }, { block: 12, atk: 5 }] },
    dragon:   { name: '고대 드래곤', hp: 116, art: 'dragon',  size: 'boss', boss: true,
                pattern: [{ atk: 14 }, { block: 12, atk: 5 }, { poison: 3, atk: 7 }, { buff: 3 }] }
  };

  var START_DECK = [
    'strike', 'strike', 'strike', 'strike', 'strike',
    'defend', 'defend', 'defend', 'defend', 'sting'
  ];

  /* 층별 방 구성 — 같은 층에서 두 개 중 하나를 고른다 */
  var PLAN = {
    1: ['battle'],
    2: ['battle', 'treasure'],
    3: ['battle'],
    4: ['elite', 'campfire'],
    5: ['battle'],
    6: ['treasure', 'campfire'],
    7: ['battle'],
    8: ['elite', 'treasure'],
    9: ['campfire'],
    10: ['boss']
  };

  var ROOM_INFO = {
    battle:   { name: '전투',       sub: '몬스터 무리',   art: 'sword' },
    elite:    { name: '정예',       sub: '강력한 수호자', art: 'skull' },
    campfire: { name: '캠프파이어', sub: '회복 또는 강화', art: 'fire' },
    treasure: { name: '보물상자',   sub: '유물 획득',     art: 'chest' },
    boss:     { name: '보스',       sub: '고대 드래곤',   art: 'dragon' }
  };

  /* ---------------------------------------------------------------- 생성 */
  function newRun(seed, asc) {
    var run = {
      version: T.version,
      seed: (seed == null ? Date.now() : seed) >>> 0,
      rng: (seed == null ? Date.now() : seed) >>> 0,
      asc: Math.max(0, asc | 0),
      floor: 1,
      room: null,
      rooms: [],
      hp: T.startHp,
      maxHp: T.startHp,
      maxEnergy: T.maxEnergy,
      gold: 0,
      deck: START_DECK.slice(),
      relics: [],
      phase: 'map',
      endless: false,
      battle: null,
      reward: null,
      rewardKind: null,
      treasure: null,
      treasureGold: 0,
      uid: 1,
      cardUid: 1,
      stats: { battles: 0, kills: 0, played: 0, dmg: 0, turns: 0 }
    };
    run.rooms = roomsFor(run, 1);
    return run;
  }

  function roomsFor(run, floor) {
    if (floor > T.floors) {
      var opts = [];
      if (floor % 10 === 0) return ['boss'];
      var pool = ['battle', 'battle', 'battle', 'elite', 'treasure', 'campfire'];
      while (opts.length < 2) {
        var p = pool[ri(run, 0, pool.length - 1)];
        if (opts.indexOf(p) < 0) opts.push(p);
      }
      return opts;
    }
    return (PLAN[floor] || ['battle']).slice();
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
    if (it.atk) it.atk += e.atkBonus;
    return it;
  }

  function makeEnemies(run, kind) {
    var f = run.floor;
    var list;
    if (kind === 'boss') list = ['dragon'];
    else if (kind === 'elite') list = [ri(run, 0, 1) ? 'gargoyle' : 'knight'];
    else {
      var pools;
      if (f <= 2) pools = [['goblin'], ['slime', 'slime'], ['bat', 'bat']];
      else if (f <= 4) pools = [['skeleton'], ['goblin', 'slime'], ['bat', 'goblin']];
      else if (f <= 6) pools = [['skeleton', 'bat'], ['wraith'], ['goblin', 'goblin']];
      else if (f <= 8) pools = [['skeleton', 'skeleton'], ['wraith', 'goblin'], ['skeleton', 'wraith']];
      else pools = [['wraith', 'skeleton'], ['skeleton', 'goblin'], ['wraith', 'bat']];
      list = pools[ri(run, 0, pools.length - 1)].slice();
    }

    var hpMul = 1 + T.hpScale * (f - 1) + T.ascHp * run.asc;
    var atkBonus = Math.floor((f - 1) / T.atkEvery) + T.ascAtk * run.asc;
    var used = {};
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var kindId = list[i];
      var base = ENEMIES[kindId];
      var hp = Math.round(base.hp * (base.boss ? (1 + T.ascHp * run.asc + 0.04 * ((f - 1) % 10)) : hpMul));
      var name = base.name;
      used[kindId] = (used[kindId] || 0) + 1;
      var dup = list.filter(function (k) { return k === kindId; }).length > 1;
      if (dup) name = name + ' ' + (used[kindId] === 1 ? 'A' : 'B');
      var e = {
        uid: run.uid++,
        kind: kindId,
        name: name,
        hp: hp, maxHp: hp,
        block: 0, poison: 0, weak: 0, vuln: 0, strength: 0,
        moveIdx: ri(run, 0, base.pattern.length - 1),
        atkBonus: atkBonus,
        art: base.art, size: base.size,
        intent: null
      };
      e.intent = intentFor(run, e);
      out.push(e);
    }
    return out;
  }

  function goldFor(run, kind) {
    var g = T.gold[kind] || T.gold.battle;
    if (kind === 'boss') return T.gold.boss;
    var v = ri(run, g[0], g[1]) + run.floor * 2;
    if (kind === 'elite') v += 10;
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
      drawPile: [],
      hand: [],
      discard: [],
      exhaust: [],
      energy: run.maxEnergy,
      block: 0,
      strength: 0,
      weak: 0,
      vuln: 0,
      poison: 0,
      turn: 1,
      over: false,
      won: false,
      shuffles: 0,
      log: [],
      target: 0,
      played: 0,
      dmgDealt: 0,
      kills: 0,
      gold: goldFor(run, kind)
    };
    b.drawPile = shuffle(run, run.deck.slice());
    if (hasRelic(run, 'rune')) b.strength += 1;
    if (hasRelic(run, 'chalice')) b.block += 8;
    if (hasRelic(run, 'fang')) {
      for (var i = 0; i < b.enemies.length; i++) b.enemies[i].poison += 2;
    }
    b.target = b.enemies[0].uid;
    var draw = T.handSize + (hasRelic(run, 'crystal') ? 1 : 0);
    if (hasRelic(run, 'hourglass')) draw += 2;
    drawCards(run, b, draw);
    pushLog(b, nameOfRoom(kind) + ' — ' + b.enemies.map(function (e) { return e.name; }).join(', '));
    run.battle = b;
    run.phase = 'battle';
    run.stats.battles++;
    return b;
  }

  function nameOfRoom(kind) {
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
        run.phase = 'dead';
        pushLog(b, '쓰러졌다…');
      }
    }
    return d;
  }

  function hitEnemy(run, b, e, base, ctx) {
    if (!e || e.hp <= 0) return 0;
    var d = base + b.strength;
    if (ctx && ctx.card && hasRelic(run, 'banner')) d += 2;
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
        if (vt) vt.vuln += e.v;
      } else if (e.k === 'strength') {
        b.strength += e.v;
        pushLog(b, '힘 +' + e.v);
      } else if (e.k === 'heal') {
        var got = e.v > 0 ? healRun(run, e.v) : -hurtPlayer(run, b, -e.v, true);
        if (got) pushLog(b, got > 0 ? '체력 +' + got : '체력 ' + got);
      } else if (e.k === 'energy') {
        b.energy += e.v;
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
    b.played++;
    run.stats.played++;
    if (def.exhaust) b.exhaust.push(card.id);
    else b.discard.push(card.id);
    pushLog(b, def.name + ' 사용');

    if (allDead(b)) winBattle(run, b);
    return { ok: true, card: def.id };
  }

  function startPlayerTurn(run, b) {
    b.turn++;
    b.block = 0;
    b.energy = run.maxEnergy;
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

    /* 적의 독 피해 → 행동 */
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
          if (run.phase === 'dead') return true;
        }
      }
      if (it.poison) { b.poison += it.poison; pushLog(b, '독 ' + it.poison + ' 부여'); }
      if (it.buff) { e.strength += it.buff; pushLog(b, e.name + ' 힘 +' + it.buff); }
      if (it.debuff) { b.weak += it.debuff; pushLog(b, '약화 ' + it.debuff); }
      if (e.weak > 0) e.weak--;
      if (e.vuln > 0) e.vuln--;
      e.moveIdx++;
      e.intent = intentFor(run, e);
      if (run.phase === 'dead') return true;
    }

    startPlayerTurn(run, b);
    return true;
  }

  function winBattle(run, b) {
    b.over = true;
    b.won = true;
    run.gold += b.gold;
    pushLog(b, '승리! +' + b.gold + ' 골드');
    if (b.kind === 'boss') {
      run.phase = 'victory';
      run.battle = null;
      return;
    }
    run.rewardKind = b.kind;
    run.reward = rewardOptions(run, b.kind);
    run.phase = 'reward';
  }

  function rewardOptions(run, kind) {
    var n = hasRelic(run, 'gloves') ? 4 : T.rewardCount;
    var pool = REWARD_POOL.slice();
    var out = [];
    var guard = 0;
    while (out.length < n && guard++ < 300) {
      var total = 0;
      var weights = [];
      for (var i = 0; i < pool.length; i++) {
        var w = CARDS[pool[i]].rarity === 'rare' ? (kind === 'elite' ? 1.1 : 0.55) : 1;
        weights.push(w);
        total += w;
      }
      var r = rand(run) * total, acc = 0, pick = 0;
      for (var j = 0; j < pool.length; j++) { acc += weights[j]; if (r <= acc) { pick = j; break; } }
      out.push(pool.splice(pick, 1)[0]);
    }
    return out;
  }

  function pickReward(run, id) {
    if (run.phase !== 'reward' || !run.reward) return false;
    if (run.reward.indexOf(id) < 0) return false;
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
    run.rewardKind = null;
    run.treasure = null;
    run.treasureGold = 0;
    run.floor += 1;
    run.room = null;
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
    run.treasure = null;
    nextRoom(run);
    return true;
  }

  function campHeal(run) {
    if (run.phase !== 'campfire') return false;
    var amount = Math.round(run.maxHp * T.campHeal * (hasRelic(run, 'lantern') ? 1.5 : 1));
    healRun(run, amount);
    nextRoom(run);
    return true;
  }

  function campUpgrade(run, deckIdx) {
    if (run.phase !== 'campfire') return false;
    var id = run.deck[deckIdx];
    if (!id || isPlus(id)) return false;
    run.deck[deckIdx] = id + '+';
    nextRoom(run);
    return true;
  }

  function campLeave(run) {
    if (run.phase !== 'campfire') return false;
    nextRoom(run);
    return true;
  }

  function enterAbyss(run) {
    if (run.phase !== 'victory') return false;
    run.endless = true;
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
    T: T,
    CARDS: CARDS,
    CARD_IDS: CARD_IDS,
    RELICS: RELICS,
    RELIC_IDS: RELIC_IDS,
    ENEMIES: ENEMIES,
    ROOM_INFO: ROOM_INFO,
    PLAN: PLAN,
    TYPE_LABEL: TYPE_LABEL,
    START_DECK: START_DECK,
    cardDef: cardDef,
    cardText: cardText,
    cardName: cardName,
    cardCost: cardCost,
    effectText: effectText,
    isPlus: isPlus,
    newRun: newRun,
    roomsFor: roomsFor,
    startBattle: startBattle,
    playCard: playCard,
    endTurn: endTurn,
    drawCards: drawCards,
    startPlayerTurn: startPlayerTurn,
    aliveEnemies: aliveEnemies,
    firstAlive: firstAlive,
    enemyByUid: enemyByUid,
    intentFor: intentFor,
    intentParts: intentParts,
    rewardOptions: rewardOptions,
    pickReward: pickReward,
    skipReward: skipReward,
    enterRoom: enterRoom,
    takeRelic: takeRelic,
    leaveTreasure: leaveTreasure,
    campHeal: campHeal,
    campUpgrade: campUpgrade,
    campLeave: campLeave,
    enterAbyss: enterAbyss,
    hasRelic: hasRelic,
    healRun: healRun,
    hitEnemy: hitEnemy,
    hurtPlayer: hurtPlayer,
    winBattle: winBattle,
    rand: rand,
    ri: ri,
    shuffle: shuffle,
    relicName: relicName,
    goldFor: goldFor
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = CORE;
  global.CORE = CORE;
})(typeof window !== 'undefined' ? window : globalThis);
