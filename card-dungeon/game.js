/* =========================================================================
   한 손 카드 던전 · ONE-HAND CARD DUNGEON — 화면 · 입력 · 사운드 · 저장
   규칙은 core.js, 그림은 art.js. 여기서는 그리기와 입력만 담당한다.
   ========================================================================= */
(function () {
  'use strict';

  var C = window.CORE;
  var A = window.ART;
  var $ = function (id) { return document.getElementById(id); };
  var LS_KEY = 'onehandcarddungeon.v1';

  /* =====================================================================
     0. 상태
     ===================================================================== */
  var S = {
    run: null,
    meta: null,
    screen: 'home',
    codexTab: 'cards',
    busy: false,
    drag: null,
    suppressClick: false,
    toastTimer: 0
  };

  function freshMeta() {
    return {
      v: 1,
      gold: 0,
      muted: false,
      unlocked: { adventurer: true, rogue: false, mage: false },
      up: { hp: 0, gold: 0, relic: 0 },
      best: 0,
      bestAbyss: 0,
      victories: 0,
      runs: 0,
      kills: 0,
      played: 0,
      seen: { cards: [], relics: [], enemies: [] },
      run: null
    };
  }

  function loadMeta() {
    var m = freshMeta();
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && s.v === 1) {
          m = Object.assign(m, s);
          m.unlocked = Object.assign({ adventurer: true, rogue: false, mage: false }, s.unlocked || {});
          m.up = Object.assign({ hp: 0, gold: 0, relic: 0 }, s.up || {});
          m.seen = Object.assign({ cards: [], relics: [], enemies: [] }, s.seen || {});
        }
      }
    } catch (e) { /* 저장 없이 시작 */ }
    S.meta = m;
    Snd.on = !m.muted;
  }

  function saveMeta() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(S.meta)); } catch (e) { /* 용량 초과 무시 */ }
  }

  function markSeen(kind, id) {
    var arr = S.meta.seen[kind];
    if (arr && arr.indexOf(id) < 0) { arr.push(id); saveMeta(); }
  }

  /* =====================================================================
     1. 사운드 (Web Audio 합성 · 외부 파일 없음)
     ===================================================================== */
  var Snd = {
    ctx: null,
    on: true,
    ensure: function () {
      if (this.ctx) return this.ctx;
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = AC ? new AC() : null;
      } catch (e) { this.ctx = null; }
      return this.ctx;
    },
    blip: function (freq, dur, type, vol, to, delay) {
      if (!this.on) return;
      var ctx = this.ensure();
      if (!ctx) return;
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
      try {
        var t0 = ctx.currentTime + (delay || 0);
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, t0);
        if (to) o.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(vol || 0.07, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g); g.connect(ctx.destination);
        o.start(t0); o.stop(t0 + dur + 0.04);
      } catch (e) { /* 오디오 실패는 게임에 영향 없음 */ }
    },
    noise: function (dur, vol, filterFreq) {
      if (!this.on) return;
      var ctx = this.ensure();
      if (!ctx) return;
      try {
        var len = Math.floor(ctx.sampleRate * dur);
        var buf = ctx.createBuffer(1, len, ctx.sampleRate);
        var data = buf.getChannelData(0);
        for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        var src = ctx.createBufferSource(); src.buffer = buf;
        var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq || 900;
        var g = ctx.createGain(); g.gain.value = vol || 0.06;
        src.connect(f); f.connect(g); g.connect(ctx.destination);
        src.start();
      } catch (e) {}
    },
    click: function () { this.blip(520, 0.05, 'triangle', 0.035, 420); },
    card: function (type) {
      if (type === 'attack') this.blip(300, 0.09, 'sawtooth', 0.04, 150);
      else if (type === 'defense') this.blip(430, 0.13, 'triangle', 0.05, 640);
      else this.blip(680, 0.14, 'sine', 0.045, 980);
      this.noise(0.05, 0.02, 2400);
    },
    hit: function () { this.blip(150, 0.12, 'square', 0.05, 66); this.noise(0.09, 0.05, 700); },
    block: function () { this.blip(760, 0.09, 'triangle', 0.045, 1040); },
    poison: function () { this.blip(330, 0.18, 'sine', 0.045, 210); },
    heal: function () { var self = this; this.blip(520, 0.16, 'sine', 0.05, 780); setTimeout(function () { self.blip(780, 0.2, 'sine', 0.04, 1040); }, 90); },
    coin: function () { this.blip(980, 0.06, 'square', 0.04, 1280); },
    draw: function () { this.noise(0.06, 0.035, 3000); this.blip(900, 0.04, 'triangle', 0.02, 1100); },
    relic: function () {
      var self = this;
      [660, 880, 1100].forEach(function (f, i) { self.blip(f, 0.2, 'triangle', 0.05, f * 1.2, i * 0.09); });
    },
    levelup: function () {
      var self = this;
      [523, 659, 784, 1046].forEach(function (f, i) { self.blip(f, 0.18, 'triangle', 0.055, f, i * 0.09); });
    },
    turn: function () { this.blip(240, 0.1, 'triangle', 0.04, 190); },
    win: function () {
      var self = this;
      [523, 659, 784, 1046, 1318].forEach(function (f, i) { self.blip(f, 0.24, 'triangle', 0.06, null, i * 0.1); });
    },
    lose: function () {
      var self = this;
      [392, 330, 262, 196].forEach(function (f, i) { self.blip(f, 0.34, 'sine', 0.06, null, i * 0.16); });
    },
    deny: function () { this.blip(150, 0.12, 'square', 0.045, 88); }
  };

  /* =====================================================================
     2. 화면 전환
     ===================================================================== */
  var SCREENS = ['home', 'classes', 'map', 'battle', 'reward', 'campfire', 'treasure', 'shop', 'event', 'result', 'codex', 'records', 'upgrade'];

  function show(name) {
    S.screen = name;
    for (var i = 0; i < SCREENS.length; i++) {
      var el = $('screen-' + SCREENS[i]);
      if (el) el.classList.toggle('is-on', SCREENS[i] === name);
    }
    closeSheet();
  }

  function screenForPhase(run) {
    switch (run.phase) {
      case 'battle': return 'battle';
      case 'reward': return 'reward';
      case 'campfire': return 'campfire';
      case 'treasure': return 'treasure';
      case 'shop': return 'shop';
      case 'event': return 'event';
      case 'victory':
      case 'dead': return 'result';
      default: return 'map';
    }
  }

  function sync() {
    if (!S.run) { renderHome(); show('home'); return; }
    var name = screenForPhase(S.run);
    if (name === 'map') renderMap();
    else if (name === 'battle') renderBattle();
    else if (name === 'reward') renderReward();
    else if (name === 'campfire') renderCampfire();
    else if (name === 'treasure') renderTreasure();
    else if (name === 'shop') renderShop();
    else if (name === 'event') renderEvent();
    else if (name === 'result') renderResult();
    if (S.screen !== name) show(name);
    persistRun();
  }

  function persistRun() {
    if (!S.run) { S.meta.run = null; saveMeta(); return; }
    if (S.run.phase === 'dead' || S.run.phase === 'victory') { S.meta.run = null; }
    else { S.meta.run = S.run; }
    saveMeta();
  }

  /* =====================================================================
     3. 공통 조각
     ===================================================================== */
  function icon(name) { return A.icon(name); }

  function cardHTML(id, opts) {
    opts = opts || {};
    var d = C.cardDef(id);
    if (!d) return '';
    var cls = 'card t-' + d.type + (d.plus ? ' plus' : '') + (opts.cls ? ' ' + opts.cls : '');
    var attrs = opts.attrs || '';
    var price = opts.price != null ? '<span class="price-tag">' + opts.price + ' G</span>' : '';
    var rar = opts.rarity ? '<span class="c-rarity">' + d.rarityLabel + '</span>' : '';
    return '<button class="' + cls + '" ' + attrs + ' type="button" aria-label="' + d.name + ' · ' + C.effectText(d.fx, d.exhaust) + '">' +
      '<span class="cost">' + d.cost + '</span>' +
      '<span class="c-name">' + d.name + '</span>' +
      '<span class="c-art">' + icon(d.art) + '</span>' +
      '<span class="c-text">' + C.effectText(d.fx, d.exhaust) + '</span>' + rar + price +
      '</button>';
  }

  function relicHTML(id, opts) {
    opts = opts || {};
    var r = C.RELICS[id];
    if (!r) return '';
    var tag = opts.button ? 'button' : 'div';
    return '<' + tag + ' class="relic' + (opts.cls ? ' ' + opts.cls : '') + '" ' + (opts.attrs || '') + (opts.button ? ' type="button"' : '') + '>' +
      '<span class="relic-ic">' + icon(r.art) + '</span>' +
      '<span class="relic-txt"><span class="relic-name">' + r.name + '</span><span class="relic-desc">' + r.desc + '</span></span>' +
      (opts.price != null ? '<span class="price-tag">' + opts.price + ' G</span>' : '') +
      '</' + tag + '>';
  }

  function hpBar(el, run) {
    if (!el) return;
    el.style.width = Math.max(0, Math.min(100, (run.hp / run.maxHp) * 100)) + '%';
  }

  function levelBar(run) {
    var need = C.xpNeed(run.level);
    return '<span class="chip">Lv.' + run.level + '</span>';
  }

  function toast(text) {
    var t = $('toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(S.toastTimer);
    S.toastTimer = setTimeout(function () { t.hidden = true; }, 1800);
  }

  /* =====================================================================
     4. 홈
     ===================================================================== */
  function renderHome() {
    var m = S.meta;
    $('home-wallet').innerHTML = '금화 <b>' + m.gold.toLocaleString('ko-KR') + '</b> · 최고 <b>' + (m.best || 0) + '층</b>' +
      (m.bestAbyss ? ' · 심연 <b>' + m.bestAbyss + '</b>층' : '');
    $('home-stats').textContent = m.runs ? ('원정 ' + m.runs + '회 · 승리 ' + m.victories + '회 · 쓰러뜨린 몬스터 ' + m.kills + '마리') : '아직 기록이 없습니다 · 첫 원정을 떠날 준비가 되셨나요?';
    $('btn-continue').hidden = !m.run;
    $('btn-sound').textContent = m.muted ? '🔇' : '♪';
    $('btn-sound').setAttribute('aria-pressed', m.muted ? 'true' : 'false');
  }

  function backHome() {
    if (S.run && S.run.phase !== 'dead' && S.run.phase !== 'victory') persistRun();
    S.run = null;
    renderHome();
    show('home');
  }

  /* =====================================================================
     5. 직업 선택
     ===================================================================== */
  function showClasses() {
    $('cls-gold').textContent = S.meta.gold.toLocaleString('ko-KR') + ' G';
    var html = '';
    C.CLASS_IDS.forEach(function (id) {
      var cl = C.CLASSES[id];
      var unlocked = !!S.meta.unlocked[id];
      var art = id === 'adventurer' ? 'shield' : id === 'rogue' ? 'dagger' : 'orb';
      var deckCount = {};
      cl.deck.forEach(function (c) { deckCount[c] = (deckCount[c] || 0) + 1; });
      var chips = Object.keys(deckCount).map(function (c) {
        return '<span class="deck-chip">' + C.cardName(c) + (deckCount[c] > 1 ? ' ×' + deckCount[c] : '') + '</span>';
      }).join('');
      html += '<div class="cls-card' + (unlocked ? '' : ' locked') + '">' +
        '<div class="cls-head"><span class="cls-icon">' + icon(art) + '</span>' +
        '<span><span class="cls-name">' + cl.name + '</span><br><span class="cls-tag">' + cl.sub + ' · ' + cl.tag + '</span></span></div>' +
        '<p class="cls-desc">' + cl.desc + '</p>' +
        '<div class="cls-passive">✦ ' + cl.passive + '</div>' +
        '<div class="cls-deck">' + chips + '</div>' +
        (unlocked
          ? '<button class="btn btn-primary cls-btn" data-class="' + id + '" type="button">이 모험가로 시작</button>'
          : '<button class="btn cls-btn lock" data-unlock="' + id + '" type="button">🔒 금화 ' + cl.unlock + ' G로 해금</button>') +
        '</div>';
    });
    $('class-list').innerHTML = html;
    show('classes');
  }

  function tryUnlock(id) {
    var cl = C.CLASSES[id];
    if (S.meta.gold < cl.unlock) { Snd.deny(); toast('금화가 부족합니다 · ' + cl.unlock + ' G 필요'); return; }
    S.meta.gold -= cl.unlock;
    S.meta.unlocked[id] = true;
    Snd.relic();
    saveMeta();
    showClasses();
    toast(cl.name + ' 해금!');
  }

  function startRun(cls) {
    S.meta.runs++;
    S.run = C.newRun({ cls: cls, seed: (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0, meta: S.meta });
    S.run.deck.forEach(function (id) { markSeen('cards', C.baseId(id)); });
    Snd.click();
    saveMeta();
    sync();
  }

  function continueRun() {
    if (!S.meta.run) return;
    try { S.run = JSON.parse(JSON.stringify(S.meta.run)); } catch (e) { S.run = null; }
    if (!S.run) { renderHome(); return; }
    if (!S.run.battle && S.run.phase === 'battle') S.run.phase = 'map';
    sync();
  }

  /* =====================================================================
     6. 지도
     ===================================================================== */
  function renderMap() {
    var run = S.run;
    $('map-hp').textContent = run.hp + '/' + run.maxHp;
    hpBar($('map-hpbar'), run);
    $('map-floor').textContent = run.floor + '층';
    $('map-gold').textContent = run.gold + ' G';
    $('map-relic-count').textContent = run.relics.length;

    var dots = '';
    var top = Math.min(run.floor, C.T.floors);
    for (var f = 1; f <= C.T.floors; f++) {
      var cls = f < run.floor ? 'done' : f === run.floor ? 'now' : '';
      if (f === 5 || f === 10 || f === 15) cls += ' boss';
      dots += '<span class="dot ' + cls + '"></span>';
    }
    if (run.endless) dots += '<span class="dot now"></span><span class="dot"></span><span class="dot"></span>';
    $('map-dots').innerHTML = dots;

    var roman = ['I', 'II', 'III', 'IV', 'V', 'VI'];
    var html = '';
    run.rooms.forEach(function (type, i) {
      var info = C.ROOM_INFO[type];
      var art;
      if (type === 'battle' || type === 'elite' || type === 'boss') {
        var mk = type === 'boss' ? C.bossForFloor(run.floor)
          : type === 'elite' ? (run.floor <= 8 ? 'gargoyle' : 'knight')
          : (run.floor <= 2 ? 'slime' : run.floor <= 5 ? 'goblin' : run.floor <= 9 ? 'skeleton' : 'wraith');
        art = '<span class="dcard-art mon">' + A.monster(mk) + '</span>';
      } else {
        art = '<span class="dcard-art">' + icon(info.art) + '</span>';
      }
      var sub = info.sub;
      if (type === 'campfire') sub = run.hp < run.maxHp * 0.5 ? '지금 회복이 좋아요' : '회복 또는 강화';
      if (type === 'treasure') sub = run.relics.length >= 6 ? '유물 ' + run.relics.length + '개 보유' : '유물 3종 중 1';
      if (type === 'shop') sub = '골드 ' + run.gold + ' G';
      if (type === 'boss') sub = '보스 · 큰 보상';
      if (type === 'event') sub = '알 수 없는 일';
      var tips = {
        battle: '카드 보상 · 골드', elite: '희귀 카드 확률 UP', boss: '유물 3종 중 1',
        treasure: '즉시 유물 1개 획득', campfire: '회복 33% / 카드 강화',
        shop: '카드 · 유물 · 카드 제거', event: '선택지 3 · 뜻밖의 변수'
      };
      html += '<button class="dcard" data-room="' + type + '" type="button">' +
        '<span class="dcard-num">' + roman[i] + '</span>' + art +
        '<span class="dcard-name">' + info.name + '</span>' +
        '<span class="dcard-sub">' + sub + '</span>' +
        '<span class="dcard-rule"></span>' +
        '<span class="dcard-tip">' + (tips[type] || '') + '</span>' +
        '<span class="dcard-band" style="background:' + info.color + '"></span></button>';
    });
    $('map-cards').innerHTML = html;
  }

  function enterRoom(type) {
    if (S.busy) return;
    var ok = C.enterRoom(S.run, type);
    if (!ok) return;
    Snd.click();
    if (S.run.phase === 'battle') {
      var b = S.run.battle;
      b.enemies.forEach(function (e) { markSeen('enemies', e.kind); });
      Snd.turn();
      setTimeout(function () { Snd.draw(); }, 120);
    }
    sync();
  }

  /* =====================================================================
     7. 전투
     ===================================================================== */
  function intentHTML(e) {
    var parts = C.intentParts(e.intent);
    var html = '';
    parts.forEach(function (p) {
      var cls = 'it-chip it-' + p.k;
      var val = p.v;
      if (p.k === 'atk') html += '<span class="' + cls + '">' + icon('atk') + val + (p.hits ? '×' + p.hits : '') + '</span>';
      else if (p.k === 'block') html += '<span class="' + cls + '">' + icon('block') + val + '</span>';
      else if (p.k === 'poison') html += '<span class="' + cls + '">' + icon('poison') + val + '</span>';
      else if (p.k === 'buff') html += '<span class="' + cls + '">' + icon('buff') + val + '</span>';
      else if (p.k === 'debuff') html += '<span class="' + cls + '">' + icon('debuff') + val + '</span>';
    });
    return html;
  }

  function enemyHTML(e) {
    var b = S.run.battle;
    var targeted = e.uid === b.target;
    var hpPct = Math.max(0, (e.hp / e.maxHp) * 100);
    return '<div class="enemy' + (targeted ? ' is-target' : '') + '" data-enemy="' + e.uid + '" role="button" aria-label="' + e.name + ' 대상 선택">' +
      '<div class="intent">' + intentHTML(e) + '</div>' +
      '<div class="enemy-art">' + A.monster(e.art) + '</div>' +
      (e.block > 0 ? '<span class="e-block">🛡 ' + e.block + '</span>' : '') +
      '<div class="e-name">' + e.name + '</div>' +
      '<div class="e-hpbar"><i style="width:' + hpPct + '%"></i></div>' +
      '<div class="e-hp">' + e.hp + ' / ' + e.maxHp + '</div>' +
      '</div>';
  }

  function statusHTML() {
    var b = S.run.battle;
    var out = '';
    if (b.block > 0) out += '<span class="st-chip st-block">🛡 방어 ' + b.block + '</span>';
    if (b.strength > 0) out += '<span class="st-chip st-strength">힘 +' + b.strength + '</span>';
    if (b.weak > 0) out += '<span class="st-chip st-weak">약화 ' + b.weak + '</span>';
    if (b.vuln > 0) out += '<span class="st-chip st-vuln">취약 ' + b.vuln + '</span>';
    if (b.thorns > 0) out += '<span class="st-chip st-thorns">가시 ' + b.thorns + '</span>';
    if (b.poison > 0) out += '<span class="st-chip st-poison">독 ' + b.poison + '</span>';
    return out;
  }

  function renderBattle() {
    var run = S.run;
    var b = run.battle;
    if (!b) { sync(); return; }
    $('btl-hp').textContent = run.hp + '/' + run.maxHp;
    hpBar($('btl-hpbar'), run);
    $('btl-floor').textContent = run.floor + '층';
    $('btl-level').textContent = 'Lv.' + run.level;
    $('btl-gold').textContent = run.gold + ' G';

    var zone = $('enemy-zone');
    zone.className = 'enemy-zone' + (b.enemies.length === 1 ? ' solo' : '') + (b.enemies.length === 3 ? ' trio' : '');
    zone.innerHTML = b.enemies.map(enemyHTML).join('');

    var log = b.log.length ? b.log[b.log.length - 1] : '';
    $('battle-log').textContent = log;
    $('player-status').innerHTML = statusHTML();

    var orbs = '';
    var total = Math.max(b.maxEnergy, b.energy);
    for (var i = 0; i < total; i++) {
      orbs += '<span class="orb ' + (i < b.energy ? (i >= b.maxEnergy ? 'extra' : 'on') : '') + '"></span>';
    }
    $('energy').innerHTML = orbs;
    $('pile-draw').textContent = b.drawPile.length;
    $('pile-discard').textContent = b.discard.length;

    $('hand').innerHTML = b.hand.map(function (c, idx) {
      return cardHTML(c.id, { attrs: 'data-hand="' + idx + '"' });
    }).join('');

    var target = C.enemyByUid(b, b.target);
    $('target-label').textContent = target && target.hp > 0 ? ('대상 ▸ ' + target.name) : '대상 ▸ 없음';
    $('btn-end').disabled = false;
  }

  function playHandIndex(idx) {
    var run = S.run;
    var b = run.battle;
    if (!b || run.phase !== 'battle' || S.busy) return;
    var card = b.hand[idx];
    if (!card) return;
    var def = C.cardDef(card.id);
    if (!def) return;
    if (def.cost > b.energy) {
      Snd.deny();
      var el = document.querySelector('#hand .card[data-hand="' + idx + '"]');
      if (el) { el.classList.add('is-deny'); setTimeout(function () { el.classList.remove('is-deny'); }, 330); }
      return;
    }

    var before = { hp: run.hp, enemies: b.enemies.map(function (e) { return e.hp; }) };
    var levelBefore = run.level;
    var res = C.playCard(run, idx, b.target);
    if (!res.ok) { Snd.deny(); return; }
    Snd.card(def.type);
    if (def.fx.some(function (f) { return f.k === 'block'; })) Snd.block();
    if (def.fx.some(function (f) { return f.k === 'heal'; })) Snd.heal();
    if (def.fx.some(function (f) { return f.k === 'poison' || f.k === 'poisonAll'; })) Snd.poison();
    if (def.fx.some(function (f) { return f.k === 'gold'; })) Snd.coin();
    if (run.level > levelBefore) { setTimeout(function () { Snd.levelup(); toast('레벨 업! Lv.' + run.level + ' · 최대 체력 +6'); }, 160); }

    var after = { hp: run.hp, enemies: b.enemies.map(function (e) { return e.hp; }) };
    var hand = $('hand');
    if (hand) {
      var el = hand.querySelector('.card[data-hand="' + idx + '"]');
      if (el) el.classList.add('is-play');
    }
    S.hitFlash = true;
    if (before.hp !== after.hp || after.enemies.some(function (v, i) { return v < before.enemies[i]; })) {
      setTimeout(function () { Snd.hit(); }, 70);
    }

    setTimeout(function () {
      if (run.phase !== 'battle') { sync(); }
      else renderBattle();
      persistRun();
    }, 170);
  }

  function endBattleTurn() {
    var run = S.run;
    if (!run.battle || S.busy) return;
    S.busy = true;
    Snd.turn();
    var levelBefore = run.level;
    C.endTurn(run);
    if (run.level > levelBefore) { Snd.levelup(); toast('레벨 업! Lv.' + run.level + ' · 최대 체력 +6'); }
    setTimeout(function () {
      S.busy = false;
      sync();
      if (run.phase === 'battle') { renderBattle(); Snd.draw(); }
    }, 380);
  }

  /* =====================================================================
     8. 보상
     ===================================================================== */
  function renderReward() {
    var run = S.run;
    var r = run.reward;
    if (!r) { sync(); return; }
    $('reward-title').textContent = r.kind === 'elite' ? '정예 격파!' : '전투 승리!';
    $('reward-gold').textContent = '보유 골드 ' + run.gold + ' G';
    $('reward-cards').innerHTML = r.cards.map(function (id) {
      markSeen('cards', id);
      return cardHTML(id, { cls: 'big', rarity: true, attrs: 'data-reward="' + id + '"' });
    }).join('');
    $('btn-skip').hidden = false;
  }

  function takeReward(id) {
    if (!S.run.reward || S.run.reward.cards.indexOf(id) < 0) return;
    var name = C.cardName(id);
    C.pickReward(S.run, id);
    Snd.relic();
    toast('«' + name + '» 덱에 추가');
    sync();
  }

  /* =====================================================================
     9. 캠프파이어 · 보물
     ===================================================================== */
  function renderCampfire() {
    var run = S.run;
    $('camp-art').innerHTML = A.campfire();
    var heal = Math.round(run.maxHp * C.T.campHeal * (C.hasRelic(run, 'lantern') ? 1.5 : 1));
    $('btn-camp-heal').innerHTML = '<b>휴식</b><span>최대 체력의 33% 회복 · +' + heal + ' (현재 ' + run.hp + '/' + run.maxHp + ')</span>';
    $('btn-camp-up').innerHTML = '<b>단련</b><span>카드 1장을 강화합니다 (+)</span>';
    var has = run.deck.some(function (id) { return !C.isPlus(id); });
    $('btn-camp-up').disabled = !has;
  }

  function campUpgradeSheet() {
    var run = S.run;
    var html = '<p class="fine">강화할 카드를 고르세요. 카드마다 한 번만 강화할 수 있습니다.</p><div class="sheet-cards">';
    var any = false;
    run.deck.forEach(function (id, idx) {
      if (C.isPlus(id)) return;
      any = true;
      html += cardHTML(id, { attrs: 'data-up="' + idx + '"', rarity: true });
    });
    html += '</div>';
    if (!any) html = '<p class="fine">강화할 카드가 없습니다.</p>';
    openSheet('카드 단련', html);
  }

  function renderTreasure() {
    var run = S.run;
    if (!run.treasure) { sync(); return; }
    $('treasure-title').textContent = run.bossReward ? '보스 전리품' : '보물상자';
    $('treasure-sub').textContent = run.bossReward ? '보스를 쓰러뜨리고 전리품을 골라 챙깁니다.' : '유물은 이번 원정 내내 효과를 냅니다.';
    $('treasure-relics').innerHTML = run.treasure.map(function (id, idx) {
      markSeen('relics', id);
      return relicHTML(id, { button: true, attrs: 'data-relic="' + idx + '"' });
    }).join('');
    $('btn-treasure-leave').textContent = '골드 ' + (40 + (run.treasureGold || 0)) + ' G만 챙기고 떠나기';
  }

  function takeRelic(idx) {
    var run = S.run;
    var id = run.treasure && run.treasure[idx];
    if (!id) return;
    var name = C.RELICS[id].name;
    C.takeRelic(run, idx);
    Snd.relic();
    toast('«' + name + '» 획득');
    sync();
  }

  /* =====================================================================
     10. 상점
     ===================================================================== */
  function renderShop() {
    var run = S.run;
    var shop = run.shop;
    if (!shop) { sync(); return; }
    $('shop-gold').textContent = run.gold + ' G';

    $('shop-cards').innerHTML = shop.cards.map(function (c, idx) {
      markSeen('cards', c.id);
      var sold = c.sold;
      var afford = run.gold >= c.price;
      if (!sold) markSeen('cards', c.id);
      return '<div class="shop-item' + (sold ? ' sold' : '') + '" style="flex:1 1 0;min-width:0;display:flex;flex-direction:column">' +
        cardHTML(c.id, { cls: 'big', attrs: 'data-buy-card="' + idx + '"' + (!sold && !afford ? ' disabled' : '') }) +
        '<div class="price-tag">' + (sold ? '판매됨' : c.price + ' G') + '</div></div>';
    }).join('');

    if (shop.relic) {
      markSeen('relics', shop.relic.id);
      $('shop-relic').innerHTML = relicHTML(shop.relic.id, {
        button: true, price: shop.relic.price,
        cls: (shop.relic.sold ? 'sold' : '') + (run.gold < shop.relic.price && !shop.relic.sold ? ' locked' : ''),
        attrs: 'data-buy-relic="1"'
      });
    } else {
      $('shop-relic').innerHTML = '<p class="fine">유물이 모두 팔렸습니다.</p>';
    }

    var svc = '';
    svc += '<div class="svc-row"><b>회복 물약</b><span>최대 체력 30% 회복</span>' +
      '<button class="btn btn-ghost" data-buy-heal="1" type="button"' + (shop.heal.sold || run.gold < shop.heal.price ? ' disabled' : '') + '>' +
      (shop.heal.sold ? '판매됨' : shop.heal.price + ' G') + '</button></div>';
    svc += '<div class="svc-row"><b>카드 제거</b><span>덱에서 1장 제거</span>' +
      '<button class="btn btn-ghost" data-buy-remove="1" type="button"' + (shop.remove.sold || run.gold < shop.remove.price ? ' disabled' : '') + '>' +
      (shop.remove.sold ? '판매됨' : shop.remove.price + ' G') + '</button></div>';
    $('shop-services').innerHTML = svc;
  }

  function buyCard(idx) {
    var res = C.shopBuy(S.run, 'card', idx);
    if (!res.ok) { Snd.deny(); toast(res.reason === 'gold' ? '골드가 부족합니다' : '살 수 없습니다'); return; }
    Snd.coin();
    toast('«' + res.got + '» 구매');
    renderShop();
    persistRun();
  }

  function buyRelic() {
    var res = C.shopBuy(S.run, 'relic');
    if (!res.ok) { Snd.deny(); toast(res.reason === 'gold' ? '골드가 부족합니다' : '살 수 없습니다'); return; }
    Snd.relic();
    toast('«' + res.got + '» 구매');
    renderShop();
    persistRun();
  }

  function buyHeal() {
    var res = C.shopBuy(S.run, 'heal');
    if (!res.ok) { Snd.deny(); toast(res.reason === 'gold' ? '골드가 부족합니다' : '살 수 없습니다'); return; }
    Snd.heal();
    toast('체력 회복');
    renderShop();
    persistRun();
  }

  function removeSheet() {
    var run = S.run;
    var html = '<p class="fine">제거할 카드를 고르세요 · ' + run.shop.remove.price + ' G</p><div class="sheet-cards">';
    run.deck.forEach(function (id, idx) {
      html += cardHTML(id, { attrs: 'data-remove="' + idx + '"' });
    });
    html += '</div>';
    openSheet('카드 제거', html);
  }

  /* =====================================================================
     11. 이벤트
     ===================================================================== */
  function renderEvent() {
    var run = S.run;
    var ev = C.currentEvent(run);
    if (!ev) { sync(); return; }
    $('event-art').innerHTML = '<span class="medal pale">' + icon(ev.art) + '</span>';
    $('event-title').textContent = ev.title;
    $('event-text').textContent = ev.text;
    var done = run.event && run.event.done;
    $('event-choices').innerHTML = ev.choices.map(function (ch, idx) {
      return '<button class="choice-btn" data-choice="' + idx + '" type="button"' + (done ? ' disabled' : '') + '>' +
        '<b>' + ch.label + '</b>' + (ch.sub ? '<span>' + ch.sub + '</span>' : '') + '</button>';
    }).join('');
    var res = $('event-result');
    res.hidden = !done;
    res.textContent = run.event.result || '';
    $('btn-event-leave').hidden = !done;
    $('event-choices').style.opacity = done ? '.45' : '1';
  }

  function chooseEvent(idx) {
    var res = C.eventChoice(S.run, idx);
    if (!res) return;
    Snd.click();
    if (res.dead) {
      Snd.lose();
      setTimeout(function () { sync(); }, 600);
      return;
    }
    if (res.lines.some(function (l) { return l.indexOf('유물') >= 0; })) Snd.relic();
    else if (res.lines.some(function (l) { return l.indexOf('골드') >= 0; })) Snd.coin();
    else Snd.heal();
    renderEvent();
    persistRun();
  }

  /* =====================================================================
     12. 결과
     ===================================================================== */
  function finalize(kind) {
    var run = S.run;
    if (!run || run._finalized) return;
    run._finalized = true;
    var gained = run.floor * 15 + (kind === 'victory' ? 300 : 0);
    S.meta.gold += gained;
    S.meta.kills += run.stats.kills || 0;
    S.meta.played += run.stats.played || 0;
    S.meta.best = Math.max(S.meta.best || 0, Math.min(run.floor, C.T.floors));
    if (run.endless) S.meta.bestAbyss = Math.max(S.meta.bestAbyss || 0, run.floor);
    if (kind === 'victory') S.meta.victories++;
    run.rewardGold = gained;
    S.meta.run = null;
    saveMeta();
  }

  function renderResult() {
    var run = S.run;
    var victory = run.phase === 'victory';
    finalize(victory ? 'victory' : 'dead');
    $('result-kicker').textContent = victory ? '던전 정복' : '원정 종료';
    $('result-title').textContent = victory ? '고대 드래곤을 쓰러뜨렸다!' : '쓰러졌습니다';
    $('result-sub').textContent = victory
      ? '15층의 주인이 무너졌습니다. 이제 끝없이 이어지는 심연이 열립니다.'
      : '어둠이 짙어집니다. 모은 금화로 모험가를 강화하고 다시 도전하세요.';
    $('result-art').innerHTML = victory
      ? '<span class="medal">' + A.monster('dragon') + '</span>'
      : '<span class="medal">' + icon('skull') + '</span>';
    $('result-stats').innerHTML =
      '<span>도달 층 <b>' + run.floor + '층</b></span>' +
      '<span>레벨 <b>Lv.' + run.level + '</b></span>' +
      '<span>처치 <b>' + (run.stats.kills || 0) + '마리</b></span>' +
      '<span>사용 카드 <b>' + (run.stats.played || 0) + '장</b></span>' +
      '<span>덱 <b>' + run.deck.length + '장</b></span>' +
      '<span>유물 <b>' + run.relics.length + '개</b></span>';
    $('result-reward').textContent = '금화 +' + run.rewardGold + ' G 획득 (보유 ' + S.meta.gold + ' G)';
    $('btn-result-abyss').hidden = !victory;
    $('btn-result-home').textContent = victory ? '홈으로' : '홈으로';
    if (victory) Snd.win(); else Snd.lose();
  }

  function goAbyss() {
    if (!S.run) { backHome(); return; }
    C.enterAbyss(S.run);
    markSeen('enemies', 'troll');
    toast('무한 심연 · 16층');
    sync();
  }

  /* =====================================================================
     13. 도감
     ===================================================================== */
  function renderCodex() {
    var seen = S.meta.seen;
    var body = $('codex-body');
    var count = '';
    if (S.codexTab === 'cards') {
      var ids = C.CARD_IDS.slice().sort(function (a, b) {
        var order = { attack: 0, defense: 1, skill: 2 };
        return (order[C.CARDS[a].type] - order[C.CARDS[b].type]) || (C.CARDS[a].cost - C.CARDS[b].cost);
      });
      count = seen.cards.length + '/' + C.CARD_IDS.length;
      var html = '';
      var lastType = '';
      ids.forEach(function (id) {
        var d = C.cardDef(id);
        var got = seen.cards.indexOf(id) >= 0;
        if (d.type !== lastType) {
          if (lastType) html += '</div>';
          lastType = d.type;
          html += '<div class="type-head">' + C.TYPE_LABEL[d.type] + '</div><div class="codex-body">';
        }
        html += '<div class="codex-item' + (got ? '' : ' locked') + '">' +
          '<span class="cx-art">' + icon(got ? d.art : 'lock') + '</span>' +
          '<span class="cx-name">' + (got ? d.name : '???') + '</span>' +
          '<span class="cx-sub">' + (got ? d.cost + '코 · ' + C.effectText(d.fx, d.exhaust) : d.cost + '코 · 미발견') + '</span></div>';
      });
      if (lastType) html += '</div>';
      body.className = 'codex-wrap';
      body.innerHTML = html;
    } else if (S.codexTab === 'relics') {
      count = seen.relics.length + '/' + C.RELIC_IDS.length;
      body.className = 'codex-body';
      body.innerHTML = C.RELIC_IDS.map(function (id) {
        var got = seen.relics.indexOf(id) >= 0;
        var r = C.RELICS[id];
        return '<div class="codex-item codex-relic' + (got ? '' : ' locked') + '">' +
          '<span class="cx-art">' + icon(got ? r.art : 'lock') + '</span>' +
          '<span class="cx-name">' + (got ? r.name : '???') + '</span>' +
          '<span class="cx-sub">' + (got ? r.desc : '미발견') + '</span></div>';
      }).join('');
    } else {
      count = seen.enemies.length + '/' + C.ENEMY_IDS.length;
      body.className = 'codex-body';
      body.innerHTML = C.ENEMY_IDS.map(function (id) {
        var got = seen.enemies.indexOf(id) >= 0;
        var e = C.ENEMIES[id];
        return '<div class="codex-item' + (got ? '' : ' locked') + '">' +
          '<span class="cx-art">' + icon(got ? 'skull' : 'lock') + '</span>' +
          '<span class="cx-name">' + (got ? e.name : '???') + '</span>' +
          '<span class="cx-sub">' + (got ? '체력 ' + e.hp + (e.boss ? ' · 보스' : e.elite ? ' · 정예' : '') : '미발견') + '</span></div>';
      }).join('');
    }
    $('codex-count').textContent = count;
  }

  /* =====================================================================
     14. 기록
     ===================================================================== */
  function renderRecords() {
    var m = S.meta;
    var rows = [
      ['최고 도달 층', (m.best || 0) + '층'],
      ['무한 심연 최고', m.bestAbyss ? m.bestAbyss + '층' : '—'],
      ['보스 격파(클리어)', (m.victories || 0) + '회'],
      ['총 원정', (m.runs || 0) + '회'],
      ['처치한 몬스터', (m.kills || 0) + '마리'],
      ['사용한 카드', (m.played || 0) + '장'],
      ['보유 금화', (m.gold || 0) + ' G'],
      ['해금한 직업', C.CLASS_IDS.filter(function (id) { return m.unlocked[id]; }).length + ' / 3']
    ];
    $('records-body').innerHTML = rows.map(function (r) {
      return '<div class="rec-row"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>';
    }).join('');
  }

  /* =====================================================================
     15. 모험가 강화
     ===================================================================== */
  function renderUpgrade() {
    $('up-gold').textContent = S.meta.gold.toLocaleString('ko-KR') + ' G';
    var html = '';
    Object.keys(C.META_UPGRADES).forEach(function (key) {
      var u = C.META_UPGRADES[key];
      var lv = S.meta.up[key] || 0;
      var cost = C.upgradeCost(key, lv);
      var max = lv >= u.max;
      var afford = !max && S.meta.gold >= cost;
      var pips = '';
      for (var i = 0; i < u.max; i++) pips += (i < lv ? '●' : '○');
      html += '<div class="up-row">' +
        '<div class="up-head"><b>' + u.name + '</b><span class="up-lv">' + pips + '</span></div>' +
        '<div class="up-desc">' + u.desc + ' · 현재 ' + (key === 'relic' ? (lv ? '1개' : '없음') : '+' + (key === 'hp' ? lv * 5 : lv * 40)) + '</div>' +
        (max
          ? '<button class="btn max" type="button" disabled>최대 레벨</button>'
          : '<button class="btn ' + (afford ? 'btn-primary' : 'btn-ghost') + '" data-upgrade="' + key + '" type="button"' + (afford ? '' : ' disabled') + '>금화 ' + cost + ' G로 강화</button>') +
        '</div>';
    });
    $('upgrade-list').innerHTML = html;
  }

  function buyUpgrade(key) {
    var u = C.META_UPGRADES[key];
    var lv = S.meta.up[key] || 0;
    var cost = C.upgradeCost(key, lv);
    if (cost == null) return;
    if (S.meta.gold < cost) { Snd.deny(); toast('금화가 부족합니다'); return; }
    S.meta.gold -= cost;
    S.meta.up[key] = lv + 1;
    Snd.levelup();
    saveMeta();
    renderUpgrade();
    toast(u.name + ' 강화!');
  }

  /* =====================================================================
     16. 오버레이
     ===================================================================== */
  function openSheet(title, html) {
    $('sheet-title').textContent = title;
    $('sheet-body').innerHTML = html;
    $('overlay').hidden = false;
  }

  function closeSheet() {
    $('overlay').hidden = true;
  }

  function deckSheet() {
    var run = S.run;
    if (!run) return;
    var counts = {};
    run.deck.forEach(function (id) { counts[id] = (counts[id] || 0) + 1; });
    var order = ['attack', 'defense', 'skill'];
    var html = '';
    order.forEach(function (t) {
      var ids = Object.keys(counts).filter(function (id) { return C.cardDef(id).type === t; });
      if (!ids.length) return;
      html += '<div class="type-head">' + C.TYPE_LABEL[t] + '</div><div class="sheet-cards">';
      ids.forEach(function (id) {
        html += cardHTML(id, { rarity: true, attrs: 'data-noop="1"' });
      });
      html += '</div>';
    });
    html += '<p class="fine">덱 ' + run.deck.length + '장 · 카드를 탭해도 사용되지 않습니다.</p>';
    openSheet('덱 (' + run.deck.length + '장)', html);
  }

  function relicsSheet() {
    var run = S.run;
    if (!run) return;
    var html = '<div class="sheet-relic">';
    if (!run.relics.length) html += '<p class="fine">아직 유물이 없습니다. 보물상자나 상점에서 얻을 수 있습니다.</p>';
    run.relics.forEach(function (id) { html += relicHTML(id); });
    html += '</div>';
    openSheet('유물 (' + run.relics.length + ')', html);
  }

  function helpSheet() {
    openSheet('도움말', '<div class="help-list">' +
      '<b>1. 갈림길</b> — 매 층 세 장의 던전 카드 중 한 장을 탭해 들어갑니다.<br>' +
      '<b>2. 전투</b> — 아래 손패 카드를 탭하면 바로 발동. 위로 살짝 밀어도 됩니다.<br>' +
      '<b>3. 에너지</b> — 매 턴 <span class="hl">3</span>. 카드 왼쪽 위 숫자만큼 소모하고 남으면 사라집니다.<br>' +
      '<b>4. 적 의도</b> — 몬스터 머리 위 칩이 다음 행동입니다. ⚔피해 · 🛡방어 · ☠독 · ▲강화 · ▼약화.<br>' +
      '<b>5. 대상</b> — 적을 탭해 대상을 바꿉니다.<br>' +
      '<b>6. 방어도</b> — 내 턴이 시작되면 사라집니다. 턴 종료 전에 미리 쌓으세요.<br>' +
      '<b>7. 성장</b> — 카드 보상·유물·캠프 강화로 덱을 만듭니다. 5·10층 중간보스, 15층 고대 드래곤.<br>' +
      '<b>8. 심연</b> — 15층을 깨면 끝없이 이어지는 무한 심연이 열립니다.' +
      '</div>');
  }

  /* =====================================================================
     17. 입력 연결
     ===================================================================== */
  function bind() {
    $('btn-start').addEventListener('click', function () { Snd.click(); showClasses(); });
    $('btn-continue').addEventListener('click', function () { Snd.click(); continueRun(); });
    $('btn-codex').addEventListener('click', function () { Snd.click(); renderCodex(); show('codex'); });
    $('btn-upgrade').addEventListener('click', function () { Snd.click(); renderUpgrade(); show('upgrade'); });
    $('btn-help').addEventListener('click', function () { Snd.click(); helpSheet(); });
    $('btn-records').addEventListener('click', function () { Snd.click(); renderRecords(); show('records'); });
    $('btn-sound').addEventListener('click', function () {
      S.meta.muted = !S.meta.muted;
      Snd.on = !S.meta.muted;
      saveMeta();
      renderHome();
      if (!S.meta.muted) Snd.click();
    });

    document.querySelectorAll('[data-act="home"]').forEach(function (b) {
      b.addEventListener('click', function () { Snd.click(); backHome(); });
    });
    document.querySelectorAll('[data-act="close"]').forEach(function (b) {
      b.addEventListener('click', function () { Snd.click(); closeSheet(); });
    });
    $('overlay').addEventListener('click', function (e) {
      if (e.target === $('overlay')) closeSheet();
    });

    $('class-list').addEventListener('click', function (e) {
      var start = e.target.closest('[data-class]');
      var unlock = e.target.closest('[data-unlock]');
      if (start) { startRun(start.getAttribute('data-class')); }
      else if (unlock) { tryUnlock(unlock.getAttribute('data-unlock')); }
    });

    $('map-cards').addEventListener('click', function (e) {
      var card = e.target.closest('[data-room]');
      if (card) enterRoom(card.getAttribute('data-room'));
    });
    $('btn-map-deck').addEventListener('click', function () { Snd.click(); deckSheet(); });
    $('btn-map-relics').addEventListener('click', function () { Snd.click(); relicsSheet(); });
    $('btn-map-help').addEventListener('click', function () { Snd.click(); helpSheet(); });
    $('btn-map-home').addEventListener('click', function () { Snd.click(); backHome(); });

    /* 전투 손패: 탭 + 위로 드래그 */
    var hand = $('hand');
    hand.addEventListener('pointerdown', function (e) {
      var el = e.target.closest('.card');
      if (!el) return;
      S.drag = { x: e.clientX, y: e.clientY, idx: parseInt(el.getAttribute('data-hand'), 10) };
    });
    hand.addEventListener('pointerup', function (e) {
      if (!S.drag) return;
      var d = S.drag;
      S.drag = null;
      if (d.y - e.clientY > 26) {
        S.suppressClick = true;
        playHandIndex(d.idx);
      }
    });
    hand.addEventListener('pointercancel', function () { S.drag = null; });
    hand.addEventListener('click', function (e) {
      if (S.suppressClick) { S.suppressClick = false; return; }
      var el = e.target.closest('.card');
      if (!el) return;
      playHandIndex(parseInt(el.getAttribute('data-hand'), 10));
    });
    $('enemy-zone').addEventListener('click', function (e) {
      var el = e.target.closest('[data-enemy]');
      if (!el || !S.run || !S.run.battle) return;
      S.run.battle.target = parseInt(el.getAttribute('data-enemy'), 10);
      Snd.click();
      renderBattle();
    });
    $('btn-end').addEventListener('click', endBattleTurn);

    $('reward-cards').addEventListener('click', function (e) {
      var el = e.target.closest('[data-reward]');
      if (el) takeReward(el.getAttribute('data-reward'));
    });
    $('btn-skip').addEventListener('click', function () { Snd.click(); C.skipReward(S.run); sync(); });

    $('btn-camp-heal').addEventListener('click', function () {
      var run = S.run;
      var amt = Math.round(run.maxHp * C.T.campHeal * (C.hasRelic(run, 'lantern') ? 1.5 : 1));
      C.campHeal(run); Snd.heal(); toast('체력 +' + amt); sync();
    });
    $('btn-camp-up').addEventListener('click', function () { Snd.click(); campUpgradeSheet(); });
    $('btn-camp-leave').addEventListener('click', function () { Snd.click(); C.campLeave(S.run); sync(); });

    $('sheet-body').addEventListener('click', function (e) {
      var up = e.target.closest('[data-up]');
      if (up) {
        var idx = parseInt(up.getAttribute('data-up'), 10);
        var run = S.run;
        var name = C.cardName(run.deck[idx]);
        C.campUpgrade(run, idx);
        Snd.relic();
        closeSheet();
        toast('«' + name + '» 강화');
        sync();
        return;
      }
      var resetYes = e.target.closest('[data-reset-yes]');
      if (resetYes) {
        S.meta = freshMeta();
        S.run = null;
        saveMeta();
        closeSheet();
        renderHome();
        show('home');
        toast('기록을 초기화했습니다');
        return;
      }
      var rm = e.target.closest('[data-remove]');
      if (rm) {
        var idx2 = parseInt(rm.getAttribute('data-remove'), 10);
        var res = C.shopBuy(S.run, 'remove', idx2);
        if (!res.ok) { Snd.deny(); toast('제거할 수 없습니다'); return; }
        Snd.coin();
        closeSheet();
        toast(res.got);
        renderShop();
        persistRun();
      }
    });

    $('treasure-relics').addEventListener('click', function (e) {
      var el = e.target.closest('[data-relic]');
      if (el) takeRelic(parseInt(el.getAttribute('data-relic'), 10));
    });
    $('btn-treasure-leave').addEventListener('click', function () { Snd.coin(); C.leaveTreasure(S.run); sync(); });

    $('shop-cards').addEventListener('click', function (e) {
      var el = e.target.closest('[data-buy-card]');
      if (el) buyCard(parseInt(el.getAttribute('data-buy-card'), 10));
    });
    $('shop-relic').addEventListener('click', function (e) {
      if (e.target.closest('[data-buy-relic]')) buyRelic();
    });
    $('shop-services').addEventListener('click', function (e) {
      if (e.target.closest('[data-buy-heal]')) buyHeal();
      else if (e.target.closest('[data-buy-remove]')) { Snd.click(); removeSheet(); }
    });
    $('btn-shop-leave').addEventListener('click', function () { Snd.click(); C.shopLeave(S.run); sync(); });

    $('event-choices').addEventListener('click', function (e) {
      var el = e.target.closest('[data-choice]');
      if (el) chooseEvent(parseInt(el.getAttribute('data-choice'), 10));
    });
    $('btn-event-leave').addEventListener('click', function () { Snd.click(); C.eventLeave(S.run); sync(); });

    $('btn-result-abyss').addEventListener('click', goAbyss);
    $('btn-result-home').addEventListener('click', backHome);

    $('codex-tabs').addEventListener('click', function (e) {
      var tab = e.target.closest('[data-tab]');
      if (!tab) return;
      S.codexTab = tab.getAttribute('data-tab');
      document.querySelectorAll('#codex-tabs .tab').forEach(function (t) {
        t.classList.toggle('is-on', t === tab);
      });
      Snd.click();
      renderCodex();
    });
    $('btn-reset').addEventListener('click', function () {
      openSheet('기록 초기화', '<p class="help-list">모든 기록과 해금, 금화가 사라집니다. 되돌릴 수 없습니다.</p>' +
        '<button class="btn danger" data-reset-yes="1" type="button" style="margin-top:10px">정말 초기화합니다</button>');
    });

    $('upgrade-list').addEventListener('click', function (e) {
      var el = e.target.closest('[data-upgrade]');
      if (el) buyUpgrade(el.getAttribute('data-upgrade'));
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeSheet();
    });
  }

  /* =====================================================================
     18. 부팅 · 테스트 훅
     ===================================================================== */
  function boot() {
    loadMeta();
    $('hero-frame').innerHTML = '<span class="hero-corner tl"></span><span class="hero-corner tr"></span><span class="hero-corner bl"></span><span class="hero-corner br"></span>' + A.heroCard();
    bind();
    renderHome();
    show('home');
    if (S.meta.muted) Snd.on = false;
  }

  window.CD_TEST = {
    state: function () {
      if (!S.run) return null;
      var b = S.run.battle;
      return {
        phase: S.run.phase, floor: S.run.floor, hp: S.run.hp, maxHp: S.run.maxHp,
        gold: S.run.gold, level: S.run.level, xp: S.run.xp, cls: S.run.cls,
        relics: S.run.relics.slice(), deck: S.run.deck.slice(), endless: S.run.endless,
        rooms: (S.run.rooms || []).slice(),
        battle: b ? {
          turn: b.turn, energy: b.energy, maxEnergy: b.maxEnergy, block: b.block,
          hand: b.hand.map(function (c) { return c.id; }),
          draw: b.drawPile.length, discard: b.discard.length,
          over: b.over, won: b.won, target: b.target,
          enemies: b.enemies.map(function (e) { return { kind: e.kind, name: e.name, hp: e.hp, maxHp: e.maxHp, block: e.block, intent: e.intent, poison: e.poison, boss: e.boss }; })
        } : null
      };
    },
    screen: function () { return S.screen; },
    meta: function () { return S.meta; },
    start: function (cls, seed) { S.run = C.newRun({ cls: cls || 'adventurer', seed: seed || 7, meta: S.meta }); sync(); return S.run; },
    enter: function (type) { enterRoom(type); },
    battle: function (kind, floor, seed) {
      if (!S.run) S.run = C.newRun({ cls: 'adventurer', seed: seed || 7, meta: S.meta });
      if (floor) { S.run.floor = floor; S.run.rooms = C.roomsFor(S.run, floor); }
      C.startBattle(S.run, kind || 'battle');
      S.run.battle.enemies.forEach(function (e) { markSeen('enemies', e.kind); });
      sync();
      return S.run.battle;
    },
    play: function (idx) { playHandIndex(idx); },
    endTurn: function () { endBattleTurn(); },
    give: function (id) { if (S.run) { S.run.deck.push(id); } },
    damage: function (hp) { if (S.run && S.run.battle) { S.run.battle.enemies.forEach(function (e) { e.hp = Math.min(e.hp, hp); if (e.hp <= 0) { e.hp = 1; } }); } },
    setHp: function (hp) { if (S.run) S.run.hp = Math.min(S.run.maxHp, hp); },
    openSheet: openSheet,
    closeSheet: closeSheet,
    sheetOpen: function () { return !$('overlay').hidden; },
    panelText: function () { return $('sheet-body').textContent || ''; },
    save: function () { saveMeta(); },
    fresh: function () { S.meta = freshMeta(); saveMeta(); },
    render: function () { sync(); },
    home: function () { backHome(); },
    showCodex: function (tab) { S.codexTab = tab || 'cards'; renderCodex(); show('codex'); },
    showRecords: function () { renderRecords(); show('records'); },
    showUpgrade: function () { renderUpgrade(); show('upgrade'); },
    showClasses: function () { showClasses(); },
    continueRun: function () { continueRun(); },
    run: function () { return S.run; },
    show: function (name) { show(name); },
    CORE: C
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
