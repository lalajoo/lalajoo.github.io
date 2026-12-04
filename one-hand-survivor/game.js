/* =====================================================================
   한 손 서바이버 · ONE-HAND SURVIVOR — 게임 엔진
   순수 규칙은 core.js(OS), 이 파일은 상태·입력·전투·UI·렌더링을 담당한다.
   ===================================================================== */
(function () {
  'use strict';

  var T = OS.TUNING, W = OS.WEAPONS, P = OS.PASSIVES, EN = OS.ENEMIES, ST = OS.STAGES, PM = OS.PERMS;
  var $ = function (id) { return document.getElementById(id); };

  /* ============================ 저장 ============================ */
  var SAVE_KEY = 'oneHandSurvivor.v1';
  var save = loadSave();

  function loadSave() {
    var d = { gold: 0, perms: { atk: 0, hp: 0, magnet: 0, speed: 0 }, best: {}, sound: true };
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          d.gold = Math.max(0, o.gold | 0);
          d.sound = o.sound !== false;
          if (o.perms) for (var k in d.perms) d.perms[k] = OS.clamp(o.perms[k] | 0, 0, PM[k].max);
          if (o.best && typeof o.best === 'object') d.best = o.best;
        }
      }
    } catch (e) { /* 저장 없이 시작 */ }
    return d;
  }
  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* private mode */ }
  }

  /* ============================ 오디오 ============================ */
  var SFX = (function () {
    var ac = null, master = null, muted = !save.sound, noiseBuf = null, lastAt = {};
    function init() {
      if (ac) { if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} } return; }
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ac = new AC();
        master = ac.createGain();
        master.gain.value = 0.5;
        master.connect(ac.destination);
        noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.4, ac.sampleRate);
        var ch = noiseBuf.getChannelData(0);
        for (var i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      } catch (e) { ac = null; }
    }
    function tone(f0, f1, dur, type, vol, delay) {
      if (!ac || muted) return;
      var t = ac.currentTime + (delay || 0);
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(Math.max(20, f0), t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, vol || 0.15), t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + dur + 0.03);
    }
    function noise(dur, vol, freq, delay) {
      if (!ac || muted || !noiseBuf) return;
      var t = ac.currentTime + (delay || 0);
      var s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
      s.buffer = noiseBuf;
      f.type = 'bandpass'; f.frequency.value = freq || 900; f.Q.value = 0.8;
      g.gain.setValueAtTime(vol || 0.1, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(master);
      s.start(t); s.stop(t + dur + 0.02);
    }
    function gate(key, ms) {
      var now = (window.performance && performance.now) ? performance.now() : Date.now();
      if (lastAt[key] && now - lastAt[key] < ms) return false;
      lastAt[key] = now;
      return true;
    }
    return {
      init: init,
      isMuted: function () { return muted; },
      setMuted: function (m) { muted = !!m; save.sound = !muted; persist(); },
      toggle: function () { init(); muted = !muted; save.sound = !muted; persist(); if (!muted) tone(880, 1180, 0.09, 'sine', 0.12); return muted; },
      hit: function () { if (gate('hit', 45)) { tone(300, 150, 0.045, 'square', 0.045); noise(0.03, 0.035, 1500); } },
      kill: function () { if (gate('kill', 40)) { tone(340, 120, 0.1, 'triangle', 0.085); noise(0.07, 0.05, 700); } },
      gem: function (n) { if (gate('gem', 32)) { var f = 760 * Math.pow(2, Math.min(n || 0, 12) / 12); tone(f, f * 1.35, 0.055, 'sine', 0.07); } },
      coin: function () { if (gate('coin', 55)) { tone(1250, 1250, 0.05, 'square', 0.05); tone(1650, 1650, 0.07, 'square', 0.04, 0.05); } },
      heal: function () { tone(560, 900, 0.18, 'sine', 0.11); },
      levelup: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, f, 0.16, 'triangle', 0.11, i * 0.07); }); },
      boss: function () { tone(110, 70, 0.5, 'sawtooth', 0.13); tone(82, 60, 0.6, 'sawtooth', 0.11, 0.28); },
      hurt: function () { if (gate('hurt', 120)) { tone(180, 70, 0.2, 'sawtooth', 0.12); noise(0.12, 0.07, 500); } },
      select: function () { tone(880, 1320, 0.08, 'triangle', 0.11); },
      clear: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, f, 0.2, 'triangle', 0.12, i * 0.1); }); },
      fail: function () { [392, 330, 262].forEach(function (f, i) { tone(f, f * 0.9, 0.24, 'sawtooth', 0.09, i * 0.14); }); },
      start: function () { tone(392, 523, 0.1, 'triangle', 0.09); tone(659, 784, 0.12, 'triangle', 0.08, 0.09); }
    };
  })();

  /* ============================ 캔버스 / 뷰 ============================ */
  var cvs = $('game');
  var ctx = cvs.getContext('2d', { alpha: false });
  var view = { w: 390, h: 844, dpr: 1 };

  function resize() {
    var w = Math.max(280, window.innerWidth || 390);
    var h = Math.max(360, window.innerHeight || 844);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.w = w; view.h = h; view.dpr = dpr;
    cvs.width = Math.round(w * dpr);
    cvs.height = Math.round(h * dpr);
    cvs.style.width = w + 'px';
    cvs.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });

  /* ============================ 입력 ============================ */
  var input = { active: false, pid: null, bx: 0, by: 0, dx: 0, dy: 0, mag: 0 };
  var keys = {};

  function pointerPos(ev) {
    var r = cvs.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  }
  function joyUpdate(p) {
    var v = OS.joystick(p.x - input.bx, p.y - input.by);
    input.dx = v.x; input.dy = v.y; input.mag = v.mag;
  }
  cvs.addEventListener('pointerdown', function (ev) {
    if (G.state !== 'playing') return;
    ev.preventDefault();
    SFX.init();
    var p = pointerPos(ev);
    input.active = true; input.pid = ev.pointerId;
    input.bx = p.x; input.by = p.y;
    input.dx = 0; input.dy = 0; input.mag = 0;
    try { cvs.setPointerCapture(ev.pointerId); } catch (e) {}
    hideHint();
  }, { passive: false });
  cvs.addEventListener('pointermove', function (ev) {
    if (!input.active || ev.pointerId !== input.pid) return;
    ev.preventDefault();
    joyUpdate(pointerPos(ev));
  }, { passive: false });
  function pointerEnd(ev) {
    if (ev.pointerId !== input.pid) return;
    input.active = false; input.pid = null;
    input.dx = 0; input.dy = 0; input.mag = 0;
  }
  cvs.addEventListener('pointerup', pointerEnd);
  cvs.addEventListener('pointercancel', pointerEnd);
  cvs.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

  window.addEventListener('keydown', function (ev) {
    var k = ev.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) >= 0) ev.preventDefault();
    keys[k] = true;
    if (k === 'escape' || k === 'p') {
      if (G.state === 'playing') pauseRun();
      else if (G.state === 'paused') resumeRun();
    }
    if (G.state === 'levelup' && ['1', '2', '3'].indexOf(k) >= 0) {
      chooseCard(parseInt(k, 10) - 1);
    }
    if (G.state === 'playing') SFX.init();
  });
  window.addEventListener('keyup', function (ev) { keys[ev.key.toLowerCase()] = false; });
  window.addEventListener('blur', function () { keys = {}; input.active = false; input.mag = 0; });

  function moveVector() {
    if (input.active && input.mag > 0) return { x: input.dx * input.mag, y: input.dy * input.mag };
    var x = 0, y = 0;
    if (keys['a'] || keys['arrowleft']) x -= 1;
    if (keys['d'] || keys['arrowright']) x += 1;
    if (keys['w'] || keys['arrowup']) y -= 1;
    if (keys['s'] || keys['arrowdown']) y += 1;
    var l = Math.sqrt(x * x + y * y);
    if (l > 0) { x /= l; y /= l; }
    return { x: x, y: y };
  }

  /* 시각용 시계 (일시정지와 무관하게 계속 흐름) */
  var clock = 0;

  /* ============================ 게임 상태 ============================ */
  var G = {
    state: 'home',
    stageIdx: 0,
    time: 0,
    kills: 0,
    coins: 0,
    goldEarned: 0,
    level: 1,
    xp: 0,
    xpNeed: OS.xpToNext(1),
    pendingLevels: 0,
    choices: [],
    hp: 100,
    maxHp: 100,
    player: { x: 0, y: 0, face: 1 },
    cam: { x: 0, y: 0 },
    enemies: [],
    gems: [],
    pickups: [],
    projectiles: [],
    zones: [],
    rings: [],
    beams: [],
    particles: [],
    texts: [],
    weapons: {},
    passives: {},
    wcd: {},
    swordAngle: 0,
    auraTick: 0,
    bossAlive: false,
    bossSpawned: false,
    bossCycle: 0,
    bossRef: null,
    bossDefeated: false,
    clearTimer: 0,
    iframes: 0,
    hitFlash: 0,
    shake: 0,
    spawnAcc: 0.6,
    hintShown: false,
    gemChain: 0,
    gemChainT: 0
  };

  var enemySeq = 1;
  var ground = null;

  function clampToArena(x, y, pad) {
    var R = T.arenaR - (pad || 0);
    var d = Math.sqrt(x * x + y * y);
    if (d > R) { x = x / d * R; y = y / d * R; }
    return { x: x, y: y };
  }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function dist2(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }

  /* ============================ 시작 / 종료 ============================ */
  function startRun(idx) {
    idx = OS.clamp(idx | 0, 0, ST.length - 1);
    G.stageIdx = idx;
    G.time = 0; G.kills = 0; G.coins = 0; G.goldEarned = 0;
    G.level = 1; G.xp = 0; G.xpNeed = OS.xpToNext(1); G.pendingLevels = 0; G.choices = [];
    G.maxHp = Math.round(OS.maxHp(0, save.perms.hp));
    G.hp = G.maxHp;
    G.player = { x: 0, y: 0, face: 1 };
    G.cam = { x: 0, y: 0 };
    G.enemies = []; G.gems = []; G.pickups = []; G.projectiles = [];
    G.zones = []; G.rings = []; G.beams = []; G.particles = []; G.texts = [];
    G.weapons = { bolt: 1 };
    G.passives = {};
    G.wcd = { bolt: 0.25 };
    G.swordAngle = 0; G.auraTick = 0;
    G.bossAlive = false; G.bossSpawned = false; G.bossCycle = 0; G.bossRef = null;
    G.bossDefeated = false; G.clearTimer = 0;
    G.iframes = 1.0; G.hitFlash = 0; G.shake = 0;
    G.spawnAcc = 0.7; G.groupAcc = 0; G.hintShown = false; G.gemChain = 0; G.gemChainT = 0;
    enemySeq = 1;
    ground = buildGround(ST[idx].tone);
    G.state = 'playing';
    hideAllOverlays();
    $('screen-home').classList.remove('is-on');
    $('hud').classList.remove('is-hidden');
    $('hint-fade').classList.remove('is-gone');
    $('hint-fade').textContent = '화면을 터치한 채 드래그!';
    G.hintShown = false;
    SFX.init();
    SFX.start();
    // 시작부터 손맛: 가까운 슬라임 3마리
    for (var i = 0; i < 3; i++) {
      var a = (i / 3) * Math.PI * 2 + rand(-0.3, 0.3);
      var d = rand(210, 290);
      makeEnemy('slime', Math.cos(a) * d, Math.sin(a) * d);
    }
    toast(ST[idx].name + ' 시작!');
    updateHud(true);
    buildDock(true);
  }

  function endRun(victory) {
    if (G.state === 'result') return;
    G.state = 'result';
    G.pendingLevels = 0;
    $('overlay-levelup').classList.remove('is-on');
    var stage = ST[G.stageIdx];
    var reward = victory ? stage.reward : 0;
    G.goldEarned += reward;
    save.gold = Math.max(0, save.gold + G.goldEarned);
    var b = save.best[stage.id] || { time: 0, kills: 0, level: 1, cleared: false };
    if (G.time > (b.time || 0)) b.time = G.time;
    if (G.kills > (b.kills || 0)) b.kills = G.kills;
    if (G.level > (b.level || 0)) b.level = G.level;
    if (victory) b.cleared = true;
    save.best[stage.id] = b;
    persist();

    $('boss-wrap').classList.add('is-hidden');
    $('boss-banner').classList.add('is-hidden');
    if (victory) SFX.clear(); else SFX.fail();

    var ov = $('overlay-result');
    ov.classList.toggle('defeat', !victory);
    $('result-badge').textContent = victory ? 'CLEAR' : 'DOWN';
    $('result-title').textContent = victory ? (stage.id === 'ruins' ? '유적을 되찾았어요!' : '초원을 정화했어요!') : '쓰러졌어요…';
    $('result-sub').textContent = victory ? (stage.id === 'ruins' ? '고대 유적의 봉인을 풀었어요' : '숲의 수호자를 쓰러뜨렸어요') : '골드는 그대로 쌓였어요. 다시 도전!';
    $('result-time').textContent = fmtTime(G.time);
    $('result-kills').textContent = G.kills;
    $('result-level').textContent = G.level;
    $('gold-gain').textContent = '+' + G.goldEarned + ' 골드' + (reward ? ' (보상 +' + reward + ')' : '');
    ov.classList.add('is-on');
    refreshHome();
  }

  function quitRun() {
    if (G.goldEarned > 0) { save.gold += G.goldEarned; persist(); G.goldEarned = 0; }
    G.state = 'home';
    hideAllOverlays();
    $('hud').classList.add('is-hidden');
    $('screen-home').classList.add('is-on');
    refreshHome();
  }

  function pauseRun() {
    if (G.state !== 'playing') return;
    G.state = 'paused';
    input.active = false; input.mag = 0;
    $('pause-stage').textContent = ST[G.stageIdx].name;
    $('pause-time').textContent = fmtTime(G.time);
    $('pause-kills').textContent = G.kills;
    $('pause-gold').textContent = G.goldEarned;
    $('btn-pause-sound').textContent = SFX.isMuted() ? '소리 켜기' : '소리 끄기';
    $('overlay-pause').classList.add('is-on');
  }
  function resumeRun() {
    if (G.state !== 'paused') return;
    G.state = 'playing';
    $('overlay-pause').classList.remove('is-on');
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && G.state === 'playing') pauseRun();
  });

  /* ============================ 레벨업 ============================ */
  function gainXp(n) {
    if (G.level >= T.maxLevel) return;
    G.xp += n;
    var guard = 0;
    while (G.xp >= G.xpNeed && G.level < T.maxLevel && guard++ < 30) {
      G.xp -= G.xpNeed;
      G.level += 1;
      G.xpNeed = OS.xpToNext(G.level);
      G.pendingLevels += 1;
      G.rings.push({ x: G.player.x, y: G.player.y, r: 18, maxR: 120, life: 0.7, maxLife: 0.7, color: '#ffe27a', width: 5 });
      for (var i = 0; i < 14; i++) {
        var a = Math.random() * Math.PI * 2, s = rand(60, 220);
        G.particles.push({ x: G.player.x, y: G.player.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: rand(0.5, 0.9), maxLife: 0.9, r: rand(2, 4), color: '#ffe27a', grav: 120 });
      }
    }
    if (G.level >= T.maxLevel) G.xp = 0;
    if (G.pendingLevels > 0 && G.state === 'playing') openLevelUp();
  }

  function openLevelUp() {
    G.state = 'levelup';
    input.active = false; input.mag = 0;
    SFX.levelup();
    updateHud(true);
    buildCards();
    $('overlay-levelup').classList.add('is-on');
  }

  function buildCards() {
    G.choices = chooseCards();
    var html = '';
    for (var i = 0; i < G.choices.length; i++) html += cardHTML(G.choices[i], i);
    $('cards').innerHTML = html;
    var els = $('cards').querySelectorAll('.card');
    for (var k = 0; k < els.length; k++) {
      (function (k2) {
        els[k2].addEventListener('click', function () { chooseCard(k2); });
      })(k);
    }
  }

  function chooseCards() {
    var owned = Object.keys(G.weapons).length;
    var pool = [];
    OS.WEAPON_IDS.forEach(function (id) {
      var lv = G.weapons[id] || 0;
      if (lv === 0) { if (owned < 6) pool.push({ kind: 'weapon', id: id, isNew: true }); }
      else if (lv < W[id].max) pool.push({ kind: 'weapon', id: id, isNew: false });
    });
    OS.PASSIVE_IDS.forEach(function (id) {
      if ((G.passives[id] || 0) < P[id].max) pool.push({ kind: 'passive', id: id });
    });
    shuffle(pool);
    var out = [];
    if (owned < 3) {
      for (var i = 0; i < pool.length; i++) {
        if (pool[i].kind === 'weapon' && pool[i].isNew) { out.push(pool[i]); pool.splice(i, 1); break; }
      }
    }
    for (var j = 0; j < pool.length && out.length < 3; j++) out.push(pool[j]);
    var fillers = [{ kind: 'heal' }, { kind: 'gold' }];
    var fi = 0;
    while (out.length < 3) out.push(fillers[fi++ % 2]);
    return out.slice(0, 3);
  }

  function chooseCard(i) {
    if (G.state !== 'levelup') return;
    var c = G.choices[i];
    if (!c) return;
    applyChoice(c);
    SFX.select();
    G.pendingLevels = Math.max(0, G.pendingLevels - 1);
    $('overlay-levelup').classList.remove('is-on');
    if (G.pendingLevels > 0) {
      setTimeout(function () {
        if (G.pendingLevels > 0 && G.state === 'levelup') {
          buildCards();
          $('overlay-levelup').classList.add('is-on');
        }
      }, 60);
    } else {
      G.state = 'playing';
      buildDock(true);
      updateHud(true);
    }
  }

  function applyChoice(c) {
    if (c.kind === 'weapon') {
      if (c.isNew) G.weapons[c.id] = 1;
      else G.weapons[c.id] = Math.min(W[c.id].max, (G.weapons[c.id] || 0) + 1);
      G.wcd[c.id] = 0.18;
      G.rings.push({ x: G.player.x, y: G.player.y, r: 10, maxR: 90, life: 0.5, maxLife: 0.5, color: W[c.id].color, width: 4 });
      buildDock(true);
    } else if (c.kind === 'passive') {
      G.passives[c.id] = Math.min(P[c.id].max, (G.passives[c.id] || 0) + 1);
      if (c.id === 'vitality') {
        var nm = Math.round(OS.maxHp(G.passives.vitality, save.perms.hp));
        G.hp = Math.min(nm, G.hp + (nm - G.maxHp));
        G.maxHp = nm;
      }
    } else if (c.kind === 'heal') {
      G.hp = Math.min(G.maxHp, G.hp + Math.ceil(G.maxHp * 0.35));
      G.texts.push({ x: G.player.x, y: G.player.y - 26, vy: -40, life: 0.9, maxLife: 0.9, text: '+' + Math.ceil(G.maxHp * 0.35), color: '#8cf07a', size: 15 });
      SFX.heal();
    } else if (c.kind === 'gold') {
      G.goldEarned += 15;
      SFX.coin();
    }
  }

  /* ============================ 전투 ============================ */
  function makeEnemy(type, x, y) {
    var st = OS.enemyStats(type, G.stageIdx, G.time);
    var e = {
      id: enemySeq++, type: type, x: x, y: y, vx: 0, vy: 0,
      r: st.r, hp: st.hp, maxHp: st.hp, speed: st.speed, dmg: st.dmg,
      xp: st.xp, goldChance: st.gold, color: st.color, name: st.name,
      alive: true, flash: 0, swordCd: 0, wob: Math.random() * 6.28,
      phase: Math.random() * 6.28, spawnT: 0.35, minionCd: 5.5
    };
    if (type === 'boss') {
      e.hp = e.maxHp = OS.bossScaleHp(G.stageIdx, G.bossCycle);
      e.dmg = EN.boss.dmg * (1 + G.time * 0.003);
      e.spawnT = 0.7;
      e.minionCd = 4.5;
    }
    G.enemies.push(e);
    return e;
  }

  function spawnBoss() {
    G.bossSpawned = true;
    G.bossAlive = true;
    var a = Math.random() * Math.PI * 2;
    var p = clampToArena(G.player.x + Math.cos(a) * 280, G.player.y + Math.sin(a) * 280, 80);
    var e = makeEnemy('boss', p.x, p.y);
    G.bossRef = e;
    G.shake = Math.max(G.shake, 9);
    SFX.boss();
    var ban = $('boss-banner');
    ban.classList.remove('is-hidden');
    ban.textContent = G.stageIdx === 2 ? 'BOSS ' + (G.bossCycle + 1) : 'BOSS!';
    setTimeout(function () { ban.classList.add('is-hidden'); }, 2100);
    $('boss-wrap').classList.remove('is-hidden');
    $('boss-wrap').querySelector('.boss-label').textContent = '숲의 수호자' + (G.stageIdx === 2 ? ' Lv.' + (G.bossCycle + 1) : '');
  }

  function hitEnemy(e, dmg, sx, sy, color, big) {
    if (!e.alive) return;
    e.hp -= dmg;
    e.flash = 0.12;
    var ang = Math.atan2(e.y - sy, e.x - sx) || 0;
    var kb = e.type === 'boss' ? 2 : (e.type === 'brute' ? 4 : 8);
    e.vx += Math.cos(ang) * kb;
    e.vy += Math.sin(ang) * kb;
    var txt = Math.round(dmg);
    if (G.texts.length < 26 && (big || Math.random() < 0.6)) {
      G.texts.push({
        x: e.x + rand(-5, 5), y: e.y - e.r - 4, vy: -50, life: 0.52, maxLife: 0.52,
        text: txt, color: big ? '#ffe27a' : '#ffffff', size: big ? 16 : 11
      });
    }
    for (var i = 0; i < 2; i++) {
      var a2 = Math.random() * Math.PI * 2, sp = rand(30, 130);
      G.particles.push({ x: e.x, y: e.y, vx: Math.cos(a2) * sp, vy: Math.sin(a2) * sp, life: rand(0.18, 0.34), maxLife: 0.34, r: rand(1.5, 3), color: color || '#ffffff', grav: 0 });
    }
    if (e.hp <= 0) killEnemy(e);
    else SFX.hit();
  }

  function killEnemy(e) {
    if (!e.alive) return;
    e.alive = false;
    G.kills += 1;
    if (e.type === 'boss') {
      G.bossAlive = false;
      G.bossRef = null;
      G.bossDefeated = true;
      G.shake = 16;
      SFX.boss();
      for (var b = 0; b < 10; b++) {
        var pa = Math.random() * Math.PI * 2, pd = rand(10, 80);
        G.pickups.push({ kind: 'coin', x: e.x + Math.cos(pa) * pd, y: e.y + Math.sin(pa) * pd, value: 3, bob: Math.random() * 6.28 });
      }
      for (var g = 0; g < 6; g++) {
        var ga = Math.random() * Math.PI * 2, gd = rand(10, 70);
        G.gems.push({ x: e.x + Math.cos(ga) * gd, y: e.y + Math.sin(ga) * gd, value: 5, vx: 0, vy: 0, mag: false, phase: Math.random() * 6.28, pulled: 0 });
      }
      G.pickups.push({ kind: 'potion', x: e.x, y: e.y + 20, value: 0, bob: 0 });
      for (var q = 0; q < 42; q++) {
        var qa = Math.random() * Math.PI * 2, qs = rand(60, 320);
        G.particles.push({ x: e.x, y: e.y, vx: Math.cos(qa) * qs, vy: Math.sin(qa) * qs, life: rand(0.5, 1.1), maxLife: 1.1, r: rand(2, 5), color: Math.random() < 0.5 ? '#ff9db1' : '#ffffff', grav: 160 });
      }
      if (G.stageIdx === 2) {
        G.bossCycle += 1;
        G.bossSpawned = false;
        $('boss-wrap').classList.add('is-hidden');
        toast('보스 ' + G.bossCycle + ' 처치! 다음 보스는 100초 뒤');
        setTimeout(function () { if (G.state === 'playing' || G.state === 'levelup') $('boss-wrap').classList.add('is-hidden'); }, 100);
      } else {
        G.clearTimer = T.clearDelay;
        toast('보스 처치! 초원을 정화했어요');
      }
      return;
    }
    SFX.kill();
    // 경험치
    G.gems.push({ x: e.x, y: e.y, value: e.xp, vx: rand(-30, 30), vy: rand(-30, 30), mag: false, phase: Math.random() * 6.28, pulled: 0 });
    // 회복 / 자석 / 코인
    if (Math.random() < 0.10) G.pickups.push({ kind: 'potion', x: e.x + rand(-4, 4), y: e.y + rand(-4, 4), value: 0, bob: Math.random() * 6.28 });
    if (Math.random() < 0.022) G.pickups.push({ kind: 'magnet', x: e.x + rand(-4, 4), y: e.y + rand(-4, 4), value: 0, bob: Math.random() * 6.28 });
    if (Math.random() < e.goldChance) {
      G.pickups.push({ kind: 'coin', x: e.x + rand(-6, 6), y: e.y + rand(-6, 6), value: e.type === 'brute' ? 2 : 1, bob: Math.random() * 6.28 });
    }
    for (var i = 0; i < 7; i++) {
      var a = Math.random() * Math.PI * 2, s = rand(40, 170);
      G.particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, life: rand(0.3, 0.6), maxLife: 0.6, r: rand(2, 4.5), color: e.color, grav: 140 });
    }
  }

  function damagePlayer(dmg, e) {
    if (G.state !== 'playing' || G.iframes > 0) return;
    G.hp -= dmg;
    G.iframes = T.iframes;
    G.hitFlash = 0.5;
    G.shake = Math.max(G.shake, 7);
    SFX.hurt();
    G.texts.push({ x: G.player.x, y: G.player.y - 24, vy: -46, life: 0.6, maxLife: 0.6, text: '-' + Math.round(dmg), color: '#ff6f6f', size: 15 });
    // 피격 시 주변 적을 밀어내 잠깐 숨 쉴 틈을 준다
    for (var i = 0; i < G.enemies.length; i++) {
      var e2 = G.enemies[i];
      if (!e2.alive) continue;
      var dx2 = e2.x - G.player.x, dy2 = e2.y - G.player.y;
      var d2 = Math.sqrt(dx2 * dx2 + dy2 * dy2) || 1;
      if (d2 < 96) {
        var push = (96 - d2) * 0.55 + 8;
        e2.x += dx2 / d2 * push;
        e2.y += dy2 / d2 * push;
      }
    }
    G.rings.push({ x: G.player.x, y: G.player.y, r: 12, maxR: 96, life: 0.35, maxLife: 0.35, color: '#ff8f8f', width: 3 });
    if (G.hp <= 0) { G.hp = 0; endRun(false); }
  }

  function nearestList(px, py, range, count) {
    var arr = [];
    for (var i = 0; i < G.enemies.length; i++) {
      var e = G.enemies[i];
      if (!e.alive) continue;
      var d2 = dist2(e.x, e.y, px, py);
      if (d2 <= range * range) arr.push({ e: e, d: d2 });
    }
    arr.sort(function (a, b) { return a.d - b.d; });
    var out = [];
    for (var k = 0; k < arr.length && out.length < count; k++) out.push(arr[k].e);
    return out;
  }

  /* ============================ 업데이트 ============================ */
  function update(dt) {
    G.time += dt;
    updatePlayer(dt);
    updateDirector(dt);
    updateEnemies(dt);
    updateWeapons(dt);
    updateProjectiles(dt);
    updateZones(dt);
    updatePickups(dt);
    updateParticles(dt);
    updateRings(dt);
    updateBeams(dt);
    if (G.clearTimer > 0 && G.state === 'playing') {
      G.clearTimer -= dt;
      if (G.clearTimer <= 0) endRun(true);
    }
    var targetX = G.player.x, targetY = G.player.y;
    var k = Math.min(1, dt * 7.5);
    G.cam.x += (targetX - G.cam.x) * k;
    G.cam.y += (targetY - G.cam.y) * k;
    G.shake *= Math.pow(0.0016, dt);
    if (G.hitFlash > 0) G.hitFlash = Math.max(0, G.hitFlash - dt * 1.8);
    if (G.iframes > 0) G.iframes = Math.max(0, G.iframes - dt);
    if (G.gemChainT > 0) { G.gemChainT -= dt; if (G.gemChainT <= 0) G.gemChain = 0; }
    updateHud(false);
    if (!G.hintShown && G.time > 2.6) hideHint();
  }

  function hideHint() {
    if (G.hintShown) return;
    G.hintShown = true;
    $('hint-fade').classList.add('is-gone');
  }

  function updatePlayer(dt) {
    var mv = moveVector();
    var sp = T.baseSpeed * OS.speedMul(G.passives.speed || 0, save.perms.speed);
    G.player.x += mv.x * sp * dt;
    G.player.y += mv.y * sp * dt;
    var p = clampToArena(G.player.x, G.player.y, T.playerR + 6);
    G.player.x = p.x; G.player.y = p.y;
    if (Math.abs(mv.x) > 0.05) G.player.face = mv.x > 0 ? 1 : -1;
    G.player.moving = Math.abs(mv.x) + Math.abs(mv.y) > 0.05;
    G.player.bob = (G.player.bob || 0) + dt * 11;
  }

  function updateDirector(dt) {
    var stage = ST[G.stageIdx];
    // 보스 스폰
    if (G.stageIdx === 2) {
      if (!G.bossSpawned && G.time >= stage.bossAt + G.bossCycle * 100) spawnBoss();
    } else if (!G.bossSpawned && G.time >= stage.bossAt) {
      spawnBoss();
    }
    // 일반 웨이브
    if (!G.freezeSpawns) {
      var rate = OS.spawnRate(G.time, G.stageIdx) * (G.bossAlive ? 0.62 : 1);
      G.spawnAcc += rate * dt;
      var guard = 0;
      while (G.spawnAcc >= 1 && guard++ < 8) {
        G.spawnAcc -= 1;
        if (G.enemies.length < T.maxEnemies) spawnRandom();
      }
    }
    // 몰려오는 웨이브: 일정 간격으로 한 방향에서 무리 지어 등장
    if (!G.freezeSpawns) {
      G.groupAcc = (G.groupAcc || 0) + dt;
      if (G.groupAcc >= 7.5 && G.enemies.length < T.maxEnemies - 6) {
        G.groupAcc = 0;
        var ga = Math.random() * Math.PI * 2;
        var gc = 3 + Math.floor(G.time / 45);
        for (var gi = 0; gi < gc; gi++) {
          if (G.enemies.length >= T.maxEnemies) break;
          var gd = rand(430, 580);
          var gp = clampToArena(G.player.x + Math.cos(ga + rand(-0.4, 0.4)) * gd, G.player.y + Math.sin(ga + rand(-0.4, 0.4)) * gd, 30);
          makeEnemy(OS.pickEnemy(G.time, G.stageIdx, Math.random()), gp.x, gp.y);
        }
      }
    }
  }

  function spawnRandom() {
    var type = OS.pickEnemy(G.time, G.stageIdx, Math.random());
    var a = Math.random() * Math.PI * 2;
    var d = rand(500, 640);
    var p = clampToArena(G.player.x + Math.cos(a) * d, G.player.y + Math.sin(a) * d, 30);
    makeEnemy(type, p.x, p.y);
  }

  function updateEnemies(dt) {
    var px = G.player.x, py = G.player.y;
    var i, e;
    for (i = 0; i < G.enemies.length; i++) {
      e = G.enemies[i];
      if (!e.alive) continue;
      if (e.spawnT > 0) e.spawnT -= dt;
      if (e.flash > 0) e.flash -= dt;
      if (e.swordCd > 0) e.swordCd -= dt;
      var dx = px - e.x, dy = py - e.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      var sp = e.speed;
      var vx = dx / d * sp, vy = dy / d * sp;
      if (e.type === 'wisp') {
        var side = Math.sin(G.time * 5 + e.phase) * 0.75;
        vx += -dy / d * sp * side;
        vy += dx / d * sp * side;
      }
      if (e.type === 'boss') {
        e.minionCd -= dt;
        if (e.minionCd <= 0) {
          e.minionCd = 6.0;
          for (var m = 0; m < 3; m++) {
            var ma = Math.random() * Math.PI * 2;
            makeEnemy('slime', e.x + Math.cos(ma) * 54, e.y + Math.sin(ma) * 54);
          }
          G.rings.push({ x: e.x, y: e.y, r: 20, maxR: 120, life: 0.5, maxLife: 0.5, color: '#ff6b8b', width: 3 });
        }
      }
      e.x += (vx + e.vx) * dt;
      e.y += (vy + e.vy) * dt;
      var damp = Math.pow(0.0009, dt);
      e.vx *= damp; e.vy *= damp;
      // 접촉 피해
      if (OS.circleHit(e.x, e.y, e.r, px, py, T.playerR)) damagePlayer(e.dmg, e);
      if (e.alive) {
        var cp = clampToArena(e.x, e.y, e.r);
        if (cp.x !== e.x || cp.y !== e.y) { e.x = cp.x; e.y = cp.y; }
      }
    }
    separateEnemies();
    // 사망 정리
    if (G.enemies.length) {
      var live = [];
      for (i = 0; i < G.enemies.length; i++) if (G.enemies[i].alive) live.push(G.enemies[i]);
      G.enemies = live;
    }
  }

  function separateEnemies() {
    var CELL = 54, map = {};
    var i, e, k;
    for (i = 0; i < G.enemies.length; i++) {
      e = G.enemies[i];
      if (!e.alive) continue;
      k = Math.floor(e.x / CELL) + ',' + Math.floor(e.y / CELL);
      (map[k] || (map[k] = [])).push(e);
    }
    for (i = 0; i < G.enemies.length; i++) {
      e = G.enemies[i];
      if (!e.alive) continue;
      var cx = Math.floor(e.x / CELL), cy = Math.floor(e.y / CELL);
      for (var ox = -1; ox <= 1; ox++) {
        for (var oy = -1; oy <= 1; oy++) {
          var cell = map[(cx + ox) + ',' + (cy + oy)];
          if (!cell) continue;
          for (var j = 0; j < cell.length; j++) {
            var o = cell[j];
            if (o === e || !o.alive || o.id < e.id) continue;
            var dx = o.x - e.x, dy = o.y - e.y;
            var min = (o.r + e.r) * 0.82;
            var d2 = dx * dx + dy * dy;
            if (d2 > 0.0001 && d2 < min * min) {
              var d = Math.sqrt(d2);
              var push = (min - d) * 0.62;
              var nx = dx / d, ny = dy / d;
              var wE = e.type === 'boss' ? 0.15 : 1, wO = o.type === 'boss' ? 0.15 : 1;
              var tot = wE + wO;
              e.x -= nx * push * (wO / tot) * 2;
              e.y -= ny * push * (wO / tot) * 2;
              o.x += nx * push * (wE / tot) * 2;
              o.y += ny * push * (wE / tot) * 2;
            }
          }
        }
      }
    }
  }

  /* ============================ 무기 ============================ */
  function updateWeapons(dt) {
    var px = G.player.x, py = G.player.y;
    var power = OS.powerMul(G.passives.power || 0, save.perms.atk);

    if (G.weapons.bolt) {
      G.wcd.bolt = (G.wcd.bolt || 0) - dt;
      if (G.wcd.bolt <= 0) {
        var sb = OS.weaponStats('bolt', G.weapons.bolt);
        var targets = nearestList(px, py, sb.range, sb.count);
        if (targets.length) {
          for (var t = 0; t < targets.length; t++) {
            var tg = targets[t];
            var a = Math.atan2(tg.y - py, tg.x - px);
            G.projectiles.push({
              type: 'bolt', x: px + Math.cos(a) * 18, y: py + Math.sin(a) * 18,
              vx: Math.cos(a) * sb.speed, vy: Math.sin(a) * sb.speed,
              dmg: sb.damage * power, life: 1.4, target: tg, color: W.bolt.color, r: 7
            });
          }
          G.wcd.bolt = sb.cd;
        } else G.wcd.bolt = 0.08;
      }
    }

    if (G.weapons.sword) {
      var ss = OS.weaponStats('sword', G.weapons.sword);
      G.swordAngle += dt * ss.spin;
      G.swordRadius = ss.orbit;
      G.swordCount = ss.count;
      for (var b = 0; b < ss.count; b++) {
        var ang = G.swordAngle + (b * Math.PI * 2 / ss.count);
        var bx = px + Math.cos(ang) * ss.orbit, by = py + Math.sin(ang) * ss.orbit;
        for (var i = 0; i < G.enemies.length; i++) {
          var e = G.enemies[i];
          if (!e.alive || e.swordCd > 0) continue;
          if (OS.circleHit(bx, by, 17, e.x, e.y, e.r)) {
            hitEnemy(e, ss.damage * power, px, py, W.sword.color, false);
            e.swordCd = ss.tick;
          }
        }
      }
    }

    if (G.weapons.lightning) {
      G.wcd.lightning = (G.wcd.lightning || 0) - dt;
      if (G.wcd.lightning <= 0) {
        var sl = OS.weaponStats('lightning', G.weapons.lightning);
        var first = nearestList(px, py, sl.range, 1)[0];
        if (first) {
          var chainPts = [{ x: px, y: py }, { x: first.x, y: first.y }];
          hitEnemy(first, sl.damage * power, px, py, W.lightning.color, false);
          var hitIds = {}; hitIds[first.id] = true;
          var cur = first;
          for (var c = 0; c < sl.chains; c++) {
            var nxt = null, nd = sl.chainRange * sl.chainRange;
            for (var n = 0; n < G.enemies.length; n++) {
              var ne = G.enemies[n];
              if (!ne.alive || hitIds[ne.id]) continue;
              var dd = dist2(ne.x, ne.y, cur.x, cur.y);
              if (dd < nd) { nd = dd; nxt = ne; }
            }
            if (!nxt) break;
            hitIds[nxt.id] = true;
            chainPts.push({ x: nxt.x, y: nxt.y });
            hitEnemy(nxt, sl.damage * power * (1 - c * 0.08), cur.x, cur.y, W.lightning.color, false);
            cur = nxt;
          }
          G.beams.push({ pts: chainPts, life: 0.2, maxLife: 0.2, color: W.lightning.color });
          G.wcd.lightning = sl.cd;
        } else G.wcd.lightning = 0.1;
      }
    }

    if (G.weapons.axe) {
      G.wcd.axe = (G.wcd.axe || 0) - dt;
      if (G.wcd.axe <= 0) {
        var sa = OS.weaponStats('axe', G.weapons.axe);
        var list = nearestList(px, py, 520, sa.count);
        if (list.length) {
          for (var ax = 0; ax < sa.count; ax++) {
            var tgt = list[ax] || list[0];
            var ang2 = Math.atan2(tgt.y - py, tgt.x - px) + (ax - (sa.count - 1) / 2) * 0.34;
            G.projectiles.push({
              type: 'axe', x: px, y: py, ox: px, oy: py, angle: ang2, dist: 0,
              reach: sa.reach, speed: sa.speed, dmg: sa.damage * power, dir: 1,
              color: W.axe.color, hit: {}, spin: 0, r: 14
            });
          }
          G.wcd.axe = sa.cd;
        } else G.wcd.axe = 0.12;
      }
    }

    if (G.weapons.flame) {
      G.wcd.flame = (G.wcd.flame || 0) - dt;
      if (G.wcd.flame <= 0) {
        var sf = OS.weaponStats('flame', G.weapons.flame);
        var target = nearestList(px, py, 360, 1)[0];
        if (target) {
          G.zones.push({
            x: target.x, y: target.y, r: sf.radius, life: sf.duration, maxLife: sf.duration,
            tick: 0, interval: sf.tick, dmg: sf.damage * power, color: W.flame.color
          });
          G.wcd.flame = sf.cd;
        } else G.wcd.flame = 0.15;
      }
    }

    if (G.weapons.aura) {
      var su = OS.weaponStats('aura', G.weapons.aura);
      G.auraRadius = su.radius;
      G.auraTick -= dt;
      if (G.auraTick <= 0) {
        G.auraTick = su.tick;
        var hitAny = false;
        for (var q = 0; q < G.enemies.length; q++) {
          var ae = G.enemies[q];
          if (!ae.alive) continue;
          if (dist2(ae.x, ae.y, px, py) <= (su.radius + ae.r) * (su.radius + ae.r)) {
            hitEnemy(ae, su.damage * power, px, py, W.aura.color, false);
            hitAny = true;
          }
        }
        if (hitAny) G.rings.push({ x: px, y: py, r: su.radius * 0.7, maxR: su.radius, life: 0.35, maxLife: 0.35, color: W.aura.color, width: 3 });
      }
    }
  }

  function updateProjectiles(dt) {
    var out = [];
    for (var i = 0; i < G.projectiles.length; i++) {
      var p = G.projectiles[i];
      var keep = true;
      if (p.type === 'bolt') {
        p.life -= dt;
        if (p.target && p.target.alive) {
          var ta = Math.atan2(p.target.y - p.y, p.target.x - p.x);
          var sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
          p.vx += (Math.cos(ta) * sp - p.vx) * Math.min(1, dt * 9);
          p.vy += (Math.sin(ta) * sp - p.vy) * Math.min(1, dt * 9);
        }
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.life <= 0) keep = false;
        for (var j = 0; j < G.enemies.length && keep; j++) {
          var e = G.enemies[j];
          if (!e.alive) continue;
          if (OS.circleHit(p.x, p.y, p.r, e.x, e.y, e.r)) {
            hitEnemy(e, p.dmg, p.x - p.vx * 0.02, p.y - p.vy * 0.02, p.color, false);
            keep = false;
          }
        }
      } else if (p.type === 'axe') {
        p.spin += dt * 22;
        if (p.dir === 1) {
          p.dist += p.speed * dt;
          if (p.dist >= p.reach) { p.dist = p.reach; p.dir = -1; }
        } else {
          p.dist -= p.speed * dt;
          if (p.dist <= 0) { p.dist = 0; keep = false; }
        }
        p.x = p.ox + Math.cos(p.angle) * p.dist;
        p.y = p.oy + Math.sin(p.angle) * p.dist;
        for (var k = 0; k < G.enemies.length; k++) {
          var ae = G.enemies[k];
          if (!ae.alive || p.hit[ae.id]) continue;
          if (OS.circleHit(p.x, p.y, p.r, ae.x, ae.y, ae.r)) {
            p.hit[ae.id] = true;
            hitEnemy(ae, p.dmg, p.ox, p.oy, p.color, false);
          }
        }
      }
      if (keep) out.push(p);
    }
    G.projectiles = out;
  }

  function updateZones(dt) {
    var out = [];
    for (var i = 0; i < G.zones.length; i++) {
      var z = G.zones[i];
      z.life -= dt;
      z.tick -= dt;
      if (z.tick <= 0) {
        z.tick = z.interval;
        for (var j = 0; j < G.enemies.length; j++) {
          var e = G.enemies[j];
          if (!e.alive) continue;
          if (dist2(e.x, e.y, z.x, z.y) <= (z.r + e.r) * (z.r + e.r)) hitEnemy(e, z.dmg, z.x, z.y, z.color, false);
        }
        for (var p = 0; p < 3; p++) {
          var a = Math.random() * Math.PI * 2, d = Math.random() * z.r;
          G.particles.push({ x: z.x + Math.cos(a) * d, y: z.y + Math.sin(a) * d, vx: rand(-14, 14), vy: rand(-70, -30), life: rand(0.3, 0.6), maxLife: 0.6, r: rand(2, 4.5), color: Math.random() < 0.5 ? '#ffb347' : '#ff6a3d', grav: -30 });
        }
      }
      if (z.life > 0) out.push(z);
    }
    G.zones = out;
  }

  function updatePickups(dt) {
    var px = G.player.x, py = G.player.y;
    var magnetR = OS.magnetRadius(G.passives.magnet || 0, save.perms.magnet);
    G.magnetR = magnetR;
    var outGems = [];
    for (var i = 0; i < G.gems.length; i++) {
      var g = G.gems[i];
      var dx = px - g.x, dy = py - g.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d < magnetR || g.mag) {
        var pull = g.mag ? 900 : Math.min(760, 220 + (magnetR - Math.min(d, magnetR)) * 4.2);
        g.x += dx / d * pull * dt;
        g.y += dy / d * pull * dt;
        g.pulled = 1;
        if (d < 200 && Math.random() < 0.35) {
          G.particles.push({ x: g.x, y: g.y, vx: 0, vy: 0, life: 0.25, maxLife: 0.25, r: 3, color: '#9df3ff', grav: 0 });
        }
      } else {
        g.x += g.vx * dt; g.y += g.vy * dt;
        g.vx *= Math.pow(0.01, dt); g.vy *= Math.pow(0.01, dt);
      }
      if (d < T.pickupR + 4) {
        gainXp(g.value);
        G.gemChain = Math.min(14, G.gemChain + 1);
        G.gemChainT = 0.9;
        SFX.gem(G.gemChain);
        continue;
      }
      outGems.push(g);
    }
    G.gems = outGems;

    var outP = [];
    for (var k = 0; k < G.pickups.length; k++) {
      var p = G.pickups[k];
      var ddx = px - p.x, ddy = py - p.y;
      var dd = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
      if (p.kind !== 'potion' && dd < magnetR * 1.25) {
        var pull2 = Math.min(820, 260 + (magnetR - Math.min(dd, magnetR)) * 5);
        p.x += ddx / dd * pull2 * dt;
        p.y += ddy / dd * pull2 * dt;
      }
      if (dd < 24) {
        if (p.kind === 'coin') {
          G.goldEarned += p.value;
          G.coins += p.value;
          SFX.coin();
          G.texts.push({ x: p.x, y: p.y - 10, vy: -46, life: 0.6, maxLife: 0.6, text: '+' + p.value, color: '#ffe27a', size: 12 });
        } else if (p.kind === 'potion') {
          var heal = Math.ceil(G.maxHp * 0.22);
          G.hp = Math.min(G.maxHp, G.hp + heal);
          SFX.heal();
          G.rings.push({ x: px, y: py, r: 8, maxR: 48, life: 0.45, maxLife: 0.45, color: '#8cf07a', width: 3 });
          G.texts.push({ x: p.x, y: p.y - 12, vy: -50, life: 0.8, maxLife: 0.8, text: '+' + heal, color: '#8cf07a', size: 14 });
        } else if (p.kind === 'magnet') {
          for (var m = 0; m < G.gems.length; m++) G.gems[m].mag = true;
          SFX.gem(8);
          G.rings.push({ x: px, y: py, r: 20, maxR: 260, life: 0.6, maxLife: 0.6, color: '#35d0e8', width: 4 });
          G.texts.push({ x: px, y: py - 30, vy: -40, life: 0.8, maxLife: 0.8, text: '자석!', color: '#9df3ff', size: 14 });
        }
        continue;
      }
      outP.push(p);
    }
    G.pickups = outP;
  }

  function updateParticles(dt) {
    var out = [];
    for (var i = 0; i < G.particles.length; i++) {
      var p = G.particles[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.grav) p.vy += p.grav * dt;
      p.vx *= Math.pow(0.2, dt);
      out.push(p);
    }
    if (out.length > 340) out = out.slice(out.length - 340);
    G.particles = out;

    var to = [];
    for (var k = 0; k < G.texts.length; k++) {
      var t = G.texts[k];
      t.life -= dt;
      if (t.life <= 0) continue;
      t.y += t.vy * dt;
      t.vy *= Math.pow(0.4, dt);
      to.push(t);
    }
    G.texts = to;
  }

  function updateRings(dt) {
    var out = [];
    for (var i = 0; i < G.rings.length; i++) {
      var r = G.rings[i];
      r.life -= dt;
      if (r.life <= 0) continue;
      var k = 1 - r.life / r.maxLife;
      r.drawR = r.r + (r.maxR - r.r) * k;
      out.push(r);
    }
    G.rings = out;
  }

  function updateBeams(dt) {
    var out = [];
    for (var i = 0; i < G.beams.length; i++) {
      var b = G.beams[i];
      b.life -= dt;
      if (b.life > 0) out.push(b);
    }
    G.beams = out;
  }

  /* ============================ HUD / 홈 ============================ */
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  var hudCache = {};
  function updateHud(force) {
    if (G.state === 'home') return;
    var hp = Math.max(0, G.hp) / G.maxHp;
    var xp = G.level >= T.maxLevel ? 1 : Math.max(0, G.xp) / G.xpNeed;
    $('hud-hp-fill').style.transform = 'scaleX(' + hp.toFixed(3) + ')';
    $('hud-xp-fill').style.transform = 'scaleX(' + xp.toFixed(3) + ')';
    $('hud-hp-text').textContent = Math.ceil(Math.max(0, G.hp)) + ' / ' + G.maxHp;
    $('hud-xp-text').textContent = Math.floor(G.xp) + ' / ' + G.xpNeed;
    $('hud-hp-fill').parentNode.classList.toggle('low', hp < 0.3);
    if (force || hudCache.level !== G.level) { $('hud-level').textContent = G.level; hudCache.level = G.level; }
    var t = fmtTime(G.time);
    if (force || hudCache.timer !== t) { $('hud-timer').textContent = t; hudCache.timer = t; }
    if (force || hudCache.gold !== G.goldEarned) { $('hud-gold').textContent = G.goldEarned; hudCache.gold = G.goldEarned; }
    if (force || hudCache.kills !== G.kills) { $('hud-kills').textContent = G.kills; hudCache.kills = G.kills; }
    if (force) $('hud-stage').textContent = ST[G.stageIdx].name + (ST[G.stageIdx].duration ? ' · ' + fmtTime(ST[G.stageIdx].duration) : '');
    if (G.bossRef && G.bossAlive) {
      var f = Math.max(0, G.bossRef.hp / G.bossRef.maxHp);
      $('boss-fill').style.transform = 'scaleX(' + f.toFixed(3) + ')';
    }
  }

  function iconSVG(kind, id, color) {
    var c = color || '#7ac85a';
    if (kind === 'weapon') {
      if (id === 'bolt') return '<svg viewBox="0 0 32 32"><path d="M18.5 3L8 18h6.5L12 29l11-16h-6.8z" fill="#5cc8ff" stroke="#2a9fd8" stroke-width="1.4" stroke-linejoin="round"/></svg>';
      if (id === 'sword') return '<svg viewBox="0 0 32 32"><path d="M16 3l4 6v12l-4 4-4-4V9z" fill="#fff3c4" stroke="#e0a92c" stroke-width="1.4"/><rect x="10" y="24" width="12" height="3" rx="1.5" fill="#e0a92c"/><rect x="14.6" y="26" width="2.8" height="4" rx="1.2" fill="#a9713f"/></svg>';
      if (id === 'lightning') return '<svg viewBox="0 0 32 32"><path d="M20 3L7 18h7l-3 11 14-16h-8z" fill="#b78bff" stroke="#7b4ddb" stroke-width="1.4" stroke-linejoin="round"/></svg>';
      if (id === 'axe') return '<svg viewBox="0 0 32 32"><rect x="14.5" y="8" width="3" height="20" rx="1.5" fill="#a9713f"/><path d="M17 6c6 0 10 3.6 10 7s-4 7-10 7z" fill="#ffb27a" stroke="#e07a36" stroke-width="1.3"/></svg>';
      if (id === 'flame') return '<svg viewBox="0 0 32 32"><path d="M16 3c2 7 8 8 8 15a8 8 0 0 1-16 0c0-4 2-6 4-9 1 3 2 4 3 4 2-3 1-6 1-10z" fill="#ff8a4d" stroke="#e0561f" stroke-width="1.3"/><path d="M16 16c1 3 3 3.5 3 6a3 3 0 0 1-6 0c0-2 1-3 2-4 .3 1 .6 1.4 1 1.4.4-1 0-2 0-3.4z" fill="#ffe27a"/></svg>';
      if (id === 'aura') return '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="5" fill="#7df0c8"/><circle cx="16" cy="16" r="9.5" fill="none" stroke="#43c99e" stroke-width="2" stroke-dasharray="3 4"/><circle cx="16" cy="16" r="13" fill="none" stroke="#43c99e" stroke-width="1.2" opacity=".5"/></svg>';
    }
    if (kind === 'passive') {
      if (id === 'magnet') return '<svg viewBox="0 0 32 32"><path d="M8 6v10a8 8 0 0 0 16 0V6h-5v10a3 3 0 0 1-6 0V6z" fill="#35d0e8" stroke="#1d9cb4" stroke-width="1.4"/><rect x="8" y="3" width="5" height="4" fill="#ff6b8b"/><rect x="19" y="3" width="5" height="4" fill="#ff6b8b"/></svg>';
      if (id === 'speed') return '<svg viewBox="0 0 32 32"><path d="M4 20c4-1 7-4 9-8l3 2c-2 4-3 8-2 12-4 0-8-1-10-6z" fill="#7ed957" stroke="#4fa838" stroke-width="1.4"/><path d="M18 8h9M20 13h8M17 18h7" stroke="#5fbf46" stroke-width="2.4" stroke-linecap="round"/></svg>';
      if (id === 'power') return '<svg viewBox="0 0 32 32"><path d="M16 3l3.6 7.6 8.4 1.2-6 6 1.4 8.3L16 22.2 8.6 26l1.4-8.3-6-6 8.4-1.2z" fill="#ff6b8b" stroke="#d13c5f" stroke-width="1.3" stroke-linejoin="round"/></svg>';
      if (id === 'vitality') return '<svg viewBox="0 0 32 32"><path d="M16 27S5 20 5 12.5A6.5 6.5 0 0 1 16 8a6.5 6.5 0 0 1 11 4.5C27 20 16 27 16 27z" fill="#ffb347" stroke="#e0801f" stroke-width="1.4"/></svg>';
    }
    if (kind === 'perm') {
      if (id === 'atk') return iconSVG('passive', 'power');
      if (id === 'hp') return iconSVG('passive', 'vitality');
      if (id === 'magnet') return iconSVG('passive', 'magnet');
      if (id === 'speed') return iconSVG('passive', 'speed');
    }
    if (kind === 'heal') return '<svg viewBox="0 0 32 32"><path d="M16 27S5 20 5 12.5A6.5 6.5 0 0 1 16 8a6.5 6.5 0 0 1 11 4.5C27 20 16 27 16 27z" fill="#8cf07a" stroke="#4fb53c" stroke-width="1.4"/><path d="M16 12v9M11.5 16.5h9" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>';
    if (kind === 'goldcard') return '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="10" fill="#ffcf4a" stroke="#dca322" stroke-width="1.6"/><path d="M16 10v12M12 13h8M12 19h8" stroke="#a9711a" stroke-width="2" stroke-linecap="round"/></svg>';
    return '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="11" fill="' + c + '"/></svg>';
  }

  function cardHTML(c, i) {
    var icon, name, desc, kindLabel, color, pips = '', isNew = false;
    if (c.kind === 'weapon') {
      var w = W[c.id];
      var lv = G.weapons[c.id] || 0;
      var nlv = c.isNew ? 1 : lv + 1;
      icon = iconSVG('weapon', c.id, w.color);
      name = w.name;
      kindLabel = '무기';
      color = w.color;
      isNew = c.isNew;
      var prevDmg = lv ? OS.weaponStats(c.id, lv).damage : 0;
      var nextDmg = OS.weaponStats(c.id, nlv).damage;
      desc = c.isNew ? w.desc : ('피해 ' + prevDmg + ' → ' + nextDmg);
      pips = pipsHTML(w.max, lv, nlv);
    } else if (c.kind === 'passive') {
      var p = P[c.id];
      var lvp = G.passives[c.id] || 0;
      icon = iconSVG('passive', c.id, p.color);
      name = p.name;
      kindLabel = '패시브';
      color = p.color;
      desc = p.desc;
      pips = pipsHTML(p.max, lvp, lvp + 1);
    } else if (c.kind === 'heal') {
      icon = iconSVG('heal'); name = '체력 회복'; kindLabel = '회복'; color = '#8cf07a';
      desc = '최대 체력의 35%를 바로 회복해요';
    } else {
      icon = iconSVG('goldcard'); name = '골드 보너스'; kindLabel = '보너스'; color = '#ffcf4a';
      desc = '이번 판 골드 +15';
    }
    return '<button class="card" style="--c:' + color + '22" data-i="' + i + '">' +
      (isNew ? '<span class="c-new">NEW</span>' : '') +
      '<span class="c-icon" style="--c:' + color + '2e">' + icon + '</span>' +
      '<span class="c-kind">' + kindLabel + '</span>' +
      '<span class="c-name">' + name + '</span>' +
      '<span class="c-desc">' + desc + '</span>' +
      '<span class="c-pips">' + pips + '</span>' +
      '</button>';
  }

  function pipsHTML(max, cur, next) {
    var s = '';
    for (var i = 0; i < max; i++) {
      var cls = i < cur ? 'on' : (i === cur ? 'next' : '');
      s += '<i class="' + cls + '"></i>';
    }
    return s;
  }

  function buildDock(force) {
    var key = JSON.stringify(G.weapons);
    if (!force && hudCache.dock === key) return;
    hudCache.dock = key;
    var html = '';
    OS.WEAPON_IDS.forEach(function (id) {
      var lv = G.weapons[id];
      if (!lv) return;
      var w = W[id];
      var pips = '';
      for (var i = 0; i < w.max; i++) pips += '<i class="' + (i < lv ? 'on' : '') + '"></i>';
      html += '<div class="wslot" title="' + w.name + ' Lv.' + lv + '" style="color:' + w.color + '">' + iconSVG('weapon', id, w.color) + '<span class="pips">' + pips + '</span></div>';
    });
    $('weapon-dock').innerHTML = html;
  }

  function refreshHome() {
    $('home-gold').textContent = save.gold;
    $('up-gold').textContent = save.gold;
    var list = $('stage-list');
    var html = '';
    var icons = {
      meadow: '<svg viewBox="0 0 32 32"><circle cx="24.5" cy="7.5" r="4.2" fill="#ffd85e"/><path d="M1 25c4-7 7-9 11-9s6 2 8 4c2-1 4-2 7-1 2 .6 3 2 4 3v4H1z" fill="#7ccc5c"/><path d="M7 25v-8" stroke="#8a5a32" stroke-width="2" stroke-linecap="round"/><circle cx="7" cy="12" r="5" fill="#4ea84f"/><circle cx="4" cy="15" r="3" fill="#63bd5d"/></svg>',
      ruins: '<svg viewBox="0 0 32 32"><rect x="8" y="6" width="16" height="5" rx="1.2" fill="#d9caa2"/><rect x="10.5" y="11" width="11" height="15" rx="1" fill="#e8ddc0"/><path d="M16 12v13M10.5 18h11" stroke="#cabd94" stroke-width="1.2"/><rect x="3" y="25" width="9" height="4.5" rx="1" fill="#d2c39c" transform="rotate(-10 7.5 27)"/><path d="M12 24c1-3 3-4 5-1" stroke="#7fbf5c" stroke-width="2" fill="none"/></svg>',
      endless: '<svg viewBox="0 0 32 32"><path d="M9 11c-4 0-6 2.4-6 5s2 5 6 5c5 0 6-10 11-10 4 0 6 2.4 6 5s-2 5-6 5c-5 0-6-10-11-10z" fill="none" stroke="#ff8a3d" stroke-width="3" stroke-linecap="round"/></svg>'
    };
    for (var i = 0; i < ST.length; i++) {
      var s = ST[i];
      var b = save.best[s.id];
      var bestTxt = '기록 없음';
      if (b) bestTxt = '최고 ' + fmtTime(b.time) + ' · 처치 ' + (b.kills || 0) + (b.cleared ? ' · 클리어' : '');
      var tint = i === 0 ? '#dcf5c4' : (i === 1 ? '#f3e7c5' : '#ffe0c9');
      html += '<button class="stage-card" data-stage="' + i + '" style="--tint:' + tint + '">' +
        '<span class="s-icon">' + icons[s.id] + '</span>' +
        '<span class="s-body"><span class="s-name">' + s.name + (b && b.cleared ? ' <em>CLEAR</em>' : '') + '</span>' +
        '<span class="s-sub">' + s.sub + '</span>' +
        '<span class="s-best">' + bestTxt + '</span></span>' +
        '<span class="s-go"><svg viewBox="0 0 24 24"><path d="M7 5l11 7-11 7z" fill="currentColor"/></svg></span>' +
        '</button>';
    }
    list.innerHTML = html;
    var cards = list.querySelectorAll('.stage-card');
    for (var k = 0; k < cards.length; k++) {
      cards[k].addEventListener('click', function () {
        SFX.init();
        startRun(parseInt(this.getAttribute('data-stage'), 10));
      });
    }
    buildUpgradeList();
    $('btn-sound').classList.toggle('is-muted', SFX.isMuted());
    $('btn-pause-sound').textContent = SFX.isMuted() ? '소리 켜기' : '소리 끄기';
  }

  function buildUpgradeList() {
    var html = '';
    OS.PERM_IDS.forEach(function (id) {
      var p = PM[id];
      var lv = save.perms[id] || 0;
      var cost = OS.permCost(id, lv);
      var pips = '';
      for (var i = 0; i < p.max; i++) pips += '<i class="' + (i < lv ? 'on' : '') + '"></i>';
      var btn;
      if (cost === null) btn = '<span class="u-buy maxed">MAX</span>';
      else {
        var can = save.gold >= cost;
        btn = '<button class="u-buy" data-perm="' + id + '"' + (can ? '' : ' disabled') + '>' +
          '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#ffcf4a" stroke="#c99a1c" stroke-width="1.4"/><path d="M12 7.5v9M9 10h6M9 14h6" stroke="#8a5a11" stroke-width="1.7" stroke-linecap="round"/></svg>' + cost + '</button>';
      }
      html += '<div class="up-row">' +
        '<span class="u-icon" style="color:' + (id === 'atk' ? '#ff6b8b' : id === 'hp' ? '#ffb347' : id === 'magnet' ? '#35d0e8' : '#7ed957') + '">' + iconSVG('perm', id) + '</span>' +
        '<span class="u-body"><span class="u-name">' + p.name + ' <span>Lv.' + lv + '/' + p.max + '</span></span>' +
        '<span class="u-desc">' + p.desc + '</span><span class="u-pips">' + pips + '</span></span>' +
        btn + '</div>';
    });
    var el = $('up-list');
    el.innerHTML = html;
    var btns = el.querySelectorAll('.u-buy[data-perm]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () { buyPerm(this.getAttribute('data-perm')); });
    }
  }

  function buyPerm(id) {
    var lv = save.perms[id] || 0;
    var cost = OS.permCost(id, lv);
    if (cost === null || save.gold < cost) { toast('골드가 부족해요'); return; }
    save.gold -= cost;
    save.perms[id] = lv + 1;
    persist();
    SFX.coin();
    refreshHome();
    toast(PM[id].name + ' Lv.' + (lv + 1) + ' 달성!');
  }

  /* ============================ 토스트 / 오버레이 ============================ */
  var toastT = null;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { el.classList.remove('is-on'); }, 1900);
  }
  function hideAllOverlays() {
    ['overlay-levelup', 'overlay-pause', 'overlay-result', 'overlay-upgrade', 'overlay-help'].forEach(function (id) {
      $(id).classList.remove('is-on');
    });
  }

  /* ============================ 버튼 ============================ */
  $('btn-pause').addEventListener('click', function () { pauseRun(); });
  $('btn-resume').addEventListener('click', function () { resumeRun(); });
  $('btn-quit').addEventListener('click', function () { quitRun(); });
  $('btn-again').addEventListener('click', function () { startRun(G.stageIdx); });
  $('btn-result-home').addEventListener('click', function () { quitRun(); });
  $('btn-upgrade').addEventListener('click', function () { refreshHome(); $('overlay-upgrade').classList.add('is-on'); });
  $('btn-up-close').addEventListener('click', function () { $('overlay-upgrade').classList.remove('is-on'); });
  $('btn-help').addEventListener('click', function () { $('overlay-help').classList.add('is-on'); });
  $('btn-help-close').addEventListener('click', function () { $('overlay-help').classList.remove('is-on'); });
  $('btn-sound').addEventListener('click', function () {
    SFX.toggle();
    $('btn-sound').classList.toggle('is-muted', SFX.isMuted());
    $('btn-pause-sound').textContent = SFX.isMuted() ? '소리 켜기' : '소리 끄기';
  });
  $('btn-pause-sound').addEventListener('click', function () {
    SFX.toggle();
    $('btn-sound').classList.toggle('is-muted', SFX.isMuted());
    this.textContent = SFX.isMuted() ? '소리 켜기' : '소리 끄기';
  });

  /* ============================ 디버그 API ============================ */
  window.__OS = {
    version: '1.0.0',
    get state() { return G.state; },
    snapshot: function () {
      return {
        state: G.state, stageIdx: G.stageIdx, time: Math.round(G.time * 100) / 100,
        level: G.level, xp: Math.round(G.xp * 100) / 100, xpNeed: G.xpNeed,
        hp: Math.round(G.hp * 10) / 10, maxHp: G.maxHp,
        weapons: JSON.parse(JSON.stringify(G.weapons)),
        passives: JSON.parse(JSON.stringify(G.passives)),
        kills: G.kills, gold: G.goldEarned, coins: G.coins,
        enemies: G.enemies.length, gems: G.gems.length, pickups: G.pickups.length,
        projectiles: G.projectiles.length, zones: G.zones.length,
        boss: !!(G.bossRef && G.bossAlive), bossSpawned: G.bossSpawned, bossDefeated: G.bossDefeated,
        bossHp: G.bossRef ? Math.round(G.bossRef.hp) : 0,
        player: { x: Math.round(G.player.x * 10) / 10, y: Math.round(G.player.y * 10) / 10 },
        iframes: Math.round(G.iframes * 100) / 100,
        cards: G.choices.length,
        joystick: input.active ? { mag: input.mag, dx: input.dx, dy: input.dy } : null,
        cam: { x: Math.round(G.cam.x), y: Math.round(G.cam.y) }
      };
    },
    rules: function () { return OS.ruleVector(); },
    start: function (i) { startRun(i || 0); },
    spawn: function (type, x, y) { var e = makeEnemy(type || 'slime', x || G.player.x + 60, y || G.player.y); return e.id; },
    spawnNear: function (type, dist) {
      var a = Math.random() * Math.PI * 2;
      var d = dist || 90;
      return makeEnemy(type || 'slime', G.player.x + Math.cos(a) * d, G.player.y + Math.sin(a) * d).id;
    },
    addXp: function (n) { gainXp(n || 5); return G.level; },
    setTime: function (t) { G.time = Math.max(0, t); return G.time; },
    setHp: function (hp) { G.hp = Math.max(1, Math.min(G.maxHp, hp)); return G.hp; },
    hurt: function (n) { G.iframes = 0; damagePlayer(n == null ? 9999 : n); return G.state; },
    killBoss: function () { if (G.bossRef) { hitEnemy(G.bossRef, G.bossRef.hp + 10, G.bossRef.x - 30, G.bossRef.y, '#fff', true); } return G.bossDefeated; },
    killAll: function () { for (var i = 0; i < G.enemies.length; i++) if (G.enemies[i].alive) hitEnemy(G.enemies[i], 1e9, G.player.x, G.player.y, '#fff', false); return G.kills; },
    freeze: function (on) { G.freezeSpawns = !!on; return G.freezeSpawns; },
    clearEnemies: function () { G.enemies.length = 0; G.gems.length = 0; G.pickups.length = 0; G.projectiles.length = 0; return true; },
    gemAt: function (dx, dy, val) {
      G.gems.push({ x: G.player.x + dx, y: G.player.y + dy, value: val || 1, vx: 0, vy: 0, mag: false, phase: 0, pulled: 0 });
    },
    movePlayer: function (x, y) { G.player.x = x; G.player.y = y; return G.player; },
    setCam: function () { G.cam.x = G.player.x; G.cam.y = G.player.y; },
    pause: pauseRun, resume: resumeRun,
    chooseCard: function (i) { chooseCard(i); return G.state; },
    cardInfo: function () { return G.choices.map(function (c) { return { kind: c.kind, id: c.id || null, isNew: !!c.isNew }; }); },
    gold: function () { return save.gold; },
    giveGold: function (n) { save.gold += n; persist(); refreshHome(); return save.gold; },
    perms: function () { return JSON.parse(JSON.stringify(save.perms)); },
    openUpgrade: function () { refreshHome(); $('overlay-upgrade').classList.add('is-on'); },
    buyPerm: buyPerm,
    resetSave: function () { save = loadSave(); localStorage.removeItem(SAVE_KEY); save = { gold: 0, perms: { atk: 0, hp: 0, magnet: 0, speed: 0 }, best: {}, sound: true }; persist(); refreshHome(); },
    hideHint: hideHint,
    enemiesList: function () { return G.enemies.slice(0, 40).map(function (e) { return { id: e.id, type: e.type, x: Math.round(e.x), y: Math.round(e.y), hp: Math.round(e.hp) }; }); }
  };

  /* ============================ 메인 루프 ============================ */
  var lastT = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    var dt = lastT ? Math.min(0.05, (ts - lastT) / 1000) : 0.016;
    lastT = ts;
    clock += dt;
    if (G.state === 'playing') {
      update(dt);
    } else if (G.state === 'result' || G.state === 'levelup' || G.state === 'paused') {
      // 정지 상태에서도 연출은 계속 흐른다
      updateParticles(dt);
      updateRings(dt);
      updateBeams(dt);
      G.shake *= Math.pow(0.002, dt);
      if (G.hitFlash > 0) G.hitFlash = Math.max(0, G.hitFlash - dt * 1.8);
    }
    draw(dt);
  }

  /* 초기화 */
  resize();
  refreshHome();
  draw(0.016);
  requestAnimationFrame(frame);

  /* ============================ 렌더링 ============================ */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t = t ^ (t + Math.imul(t ^ (t >>> 7), t | 61));
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildGround(tone) {
    var rnd = mulberry32(tone === 'ruins' ? 8701 : (tone === 'endless' ? 5150 : 3301));
    var R = T.arenaR;
    var g = { tone: tone, tufts: [], flowers: [], stones: [], trees: [], tiles: [], patches: [], border: [], bushes: [], mushrooms: [] };
    var i, a, d;
    for (i = 0; i < 520; i++) {
      a = rnd() * Math.PI * 2; d = Math.sqrt(rnd()) * (R + 320);
      g.tufts.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, s: 0.7 + rnd() * 0.75, k: rnd() < 0.5 ? 0 : 1 });
    }
    for (i = 0; i < 130; i++) {
      a = rnd() * Math.PI * 2; d = Math.sqrt(rnd()) * (R + 180);
      g.flowers.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, c: ['#fff6a8', '#ffd0e0', '#ffffff', '#d9c4ff'][(rnd() * 4) | 0], s: 0.8 + rnd() * 0.5 });
    }
    for (i = 0; i < 90; i++) {
      a = rnd() * Math.PI * 2; d = Math.sqrt(rnd()) * (R + 260);
      g.stones.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: 3 + rnd() * 7, c: rnd() < 0.5 ? '#b9c4a0' : '#a9b48e' });
    }
    for (i = 0; i < 13; i++) {
      a = rnd() * Math.PI * 2; d = rnd() * (R + 220);
      g.patches.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, rx: 90 + rnd() * 150, ry: 60 + rnd() * 100, c: rnd() < 0.5 ? '#9fe078' : '#84cf63' });
    }
    for (i = 0; i < 55; i++) {
      a = rnd() * Math.PI * 2; d = Math.sqrt(rnd()) * (R - 40);
      g.bushes.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, s: 0.75 + rnd() * 0.8 });
    }
    for (i = 0; i < 42; i++) {
      a = rnd() * Math.PI * 2; d = Math.sqrt(rnd()) * (R - 50);
      g.mushrooms.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, s: 0.7 + rnd() * 0.5, c: rnd() < 0.6 ? '#f06a6a' : '#f0b46a' });
    }
    if (tone === 'ruins') {
      var step = 92;
      for (var gx = -R - 340; gx <= R + 340; gx += step) {
        for (var gy = -R - 340; gy <= R + 340; gy += step) {
          if (gx * gx + gy * gy > (R + 330) * (R + 330)) continue;
          g.tiles.push({
            x: gx + (rnd() - 0.5) * 8, y: gy + (rnd() - 0.5) * 8,
            w: step - 5, h: step - 5, c: ['#dccfa8', '#d2c49b', '#e5d9b5', '#cabc92'][(rnd() * 4) | 0],
            crack: rnd() < 0.18
          });
        }
      }
    }
    // 경계 숲/바위
    var n = 64;
    for (i = 0; i < n; i++) {
      a = (i / n) * Math.PI * 2 + rnd() * 0.03;
      var rr = R + 18 + rnd() * 46;
      g.border.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr, kind: rnd() < 0.62 ? 'tree' : 'rock', s: 0.8 + rnd() * 0.7 });
    }
    for (i = 0; i < 30; i++) {
      a = rnd() * Math.PI * 2; d = R * 0.55 + rnd() * R * 0.42;
      if (d > R - 70) d = R - 70 - rnd() * 60;
      g.trees.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, s: 0.85 + rnd() * 0.5 });
    }
    g.trees.sort(function (p, q) { return p.y - q.y; });
    return g;
  }

  function inView(x, y, pad) {
    pad = pad || 90;
    var hw = view.w / (2 * (G.zoom || 1)), hh = view.h / (2 * (G.zoom || 1));
    return x > G.cam.x - hw - pad && x < G.cam.x + hw + pad &&
      y > G.cam.y - hh - pad && y < G.cam.y + hh + pad;
  }

  function drawGround() {
    var tone = ground ? ground.tone : 'meadow';
    var R = T.arenaR;
    var big = R + 700;
    // 바닥은 화면 끝까지 이어지고, 경기장 밖은 어둡게 가라앉힌다
    ctx.fillStyle = tone === 'ruins' ? '#cabb92' : (tone === 'endless' ? '#7fce5d' : '#8fd66a');
    ctx.fillRect(G.cam.x - big, G.cam.y - big, big * 2, big * 2);
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, R + 700, 0, Math.PI * 2);
    ctx.arc(0, 0, R + 40, 0, Math.PI * 2, true);
    ctx.fillStyle = tone === 'ruins' ? 'rgba(78,84,48,0.34)' : 'rgba(44,92,36,0.34)';
    ctx.fill('evenodd');
    ctx.restore();
    // 경계 흙길
    ctx.strokeStyle = tone === 'ruins' ? 'rgba(120,105,70,0.42)' : 'rgba(94,150,66,0.4)';
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.arc(0, 0, R + 34, 0, Math.PI * 2);
    ctx.stroke();

    if (!ground) return;

    var i, o;
    if (tone !== 'ruins') {
      for (i = 0; i < ground.patches.length; i++) {
        o = ground.patches[i];
        if (!inView(o.x, o.y, 260)) continue;
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = o.c;
        ctx.beginPath();
        ctx.ellipse(o.x, o.y, o.rx, o.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    } else {
      for (i = 0; i < ground.tiles.length; i++) {
        o = ground.tiles[i];
        if (!inView(o.x, o.y, 120)) continue;
        ctx.fillStyle = o.c;
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.fillStyle = 'rgba(120,105,70,0.16)';
        ctx.fillRect(o.x, o.y + o.h - 3, o.w, 3);
        ctx.fillRect(o.x + o.w - 3, o.y, 3, o.h);
        if (o.crack) {
          ctx.strokeStyle = 'rgba(110,95,62,0.35)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(o.x + 14, o.y + 18);
          ctx.lineTo(o.x + 26, o.y + 34);
          ctx.lineTo(o.x + 22, o.y + 52);
          ctx.stroke();
        }
        if ((i % 7) === 0) {
          ctx.fillStyle = 'rgba(112,168,84,0.22)';
          ctx.beginPath();
          ctx.ellipse(o.x + 44, o.y + 58, 26, 15, 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 풀 / 꽃 / 돌
    for (i = 0; i < ground.tufts.length; i++) {
      o = ground.tufts[i];
      if (!inView(o.x, o.y, 40)) continue;
      ctx.strokeStyle = tone === 'ruins' ? (o.k ? 'rgba(126,160,88,0.55)' : 'rgba(104,140,70,0.45)') : (o.k ? '#6cbb4b' : '#7fce5b');
      ctx.lineWidth = 2 * o.s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(o.x, o.y);
      ctx.lineTo(o.x - 3 * o.s, o.y - 7 * o.s);
      ctx.moveTo(o.x, o.y);
      ctx.lineTo(o.x + 1 * o.s, o.y - 9 * o.s);
      ctx.moveTo(o.x, o.y);
      ctx.lineTo(o.x + 4 * o.s, o.y - 6 * o.s);
      ctx.stroke();
    }
    for (i = 0; i < ground.flowers.length; i++) {
      o = ground.flowers[i];
      if (!inView(o.x, o.y, 30)) continue;
      ctx.fillStyle = o.c;
      for (var k = 0; k < 4; k++) {
        var fa = k * Math.PI / 2 + 0.5;
        ctx.beginPath();
        ctx.arc(o.x + Math.cos(fa) * 3 * o.s, o.y + Math.sin(fa) * 3 * o.s, 2.1 * o.s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffcf4a';
      ctx.beginPath();
      ctx.arc(o.x, o.y, 1.8 * o.s, 0, Math.PI * 2);
      ctx.fill();
    }
    for (i = 0; i < ground.stones.length; i++) {
      o = ground.stones[i];
      if (!inView(o.x, o.y, 30)) continue;
      ctx.fillStyle = o.c;
      ctx.beginPath();
      ctx.ellipse(o.x, o.y, o.r, o.r * 0.72, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (i = 0; i < ground.bushes.length; i++) {
      o = ground.bushes[i];
      if (!inView(o.x, o.y, 60)) continue;
      drawShadow(o.x, o.y + 2, 18 * o.s, 6 * o.s);
      ctx.fillStyle = '#3f8f45';
      ctx.beginPath();
      ctx.arc(o.x - 8 * o.s, o.y - 4 * o.s, 11 * o.s, 0, Math.PI * 2);
      ctx.arc(o.x + 8 * o.s, o.y - 3 * o.s, 10 * o.s, 0, Math.PI * 2);
      ctx.arc(o.x, o.y - 10 * o.s, 12 * o.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#59b055';
      ctx.beginPath();
      ctx.arc(o.x - 4 * o.s, o.y - 12 * o.s, 7 * o.s, 0, Math.PI * 2);
      ctx.fill();
    }
    for (i = 0; i < ground.mushrooms.length; i++) {
      o = ground.mushrooms[i];
      if (!inView(o.x, o.y, 30)) continue;
      ctx.fillStyle = '#f4ead4';
      ctx.fillRect(o.x - 1.6 * o.s, o.y - 3 * o.s, 3.2 * o.s, 7 * o.s);
      ctx.fillStyle = o.c;
      ctx.beginPath();
      ctx.ellipse(o.x, o.y - 3 * o.s, 6.5 * o.s, 4.6 * o.s, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(o.x - 2 * o.s, o.y - 5.4 * o.s, 1.2 * o.s, 0, Math.PI * 2);
      ctx.arc(o.x + 2.4 * o.s, o.y - 4.6 * o.s, 1 * o.s, 0, Math.PI * 2);
      ctx.fill();
    }

    // 경계 숲
    for (i = 0; i < ground.border.length; i++) {
      o = ground.border[i];
      if (!inView(o.x, o.y, 120)) continue;
      drawBorderProp(o);
    }
    // 배경 나무
    for (i = 0; i < ground.trees.length; i++) {
      o = ground.trees[i];
      if (!inView(o.x, o.y, 150)) continue;
      drawTree(o.x, o.y, o.s);
    }
  }

  function drawBorderProp(o) {
    if (o.kind === 'rock') {
      ctx.fillStyle = '#9fb08a';
      ctx.beginPath();
      ctx.ellipse(o.x, o.y, 18 * o.s, 13 * o.s, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b8c7a2';
      ctx.beginPath();
      ctx.ellipse(o.x - 3 * o.s, o.y - 4 * o.s, 11 * o.s, 7 * o.s, 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      drawTree(o.x, o.y, o.s * 0.9);
    }
  }

  function drawTree(x, y, s) {
    ctx.fillStyle = 'rgba(40,80,30,0.18)';
    ctx.beginPath();
    ctx.ellipse(x, y + 4 * s, 22 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9a6b3f';
    ctx.fillRect(x - 4 * s, y - 26 * s, 8 * s, 30 * s);
    ctx.fillStyle = '#3f8f45';
    ctx.beginPath();
    ctx.arc(x, y - 40 * s, 24 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4fa64e';
    ctx.beginPath();
    ctx.arc(x - 13 * s, y - 30 * s, 15 * s, 0, Math.PI * 2);
    ctx.arc(x + 14 * s, y - 32 * s, 14 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6cc75f';
    ctx.beginPath();
    ctx.arc(x - 5 * s, y - 50 * s, 10 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawShadow(x, y, rx, ry) {
    ctx.fillStyle = 'rgba(35,70,25,0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawGems() {
    for (var i = 0; i < G.gems.length; i++) {
      var g = G.gems[i];
      if (!inView(g.x, g.y, 40)) continue;
      var b = Math.sin(clock * 4 + g.phase) * 2.2;
      ctx.save();
      ctx.translate(g.x, g.y + b);
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#66e6ff';
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(0, -9); ctx.lineTo(6.5, 0); ctx.lineTo(0, 8); ctx.lineTo(-6.5, 0);
      ctx.closePath();
      ctx.fillStyle = '#4dd7f2';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -9); ctx.lineTo(6.5, 0); ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = '#b9f7ff';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
    for (var k = 0; k < G.pickups.length; k++) {
      var p = G.pickups[k];
      if (!inView(p.x, p.y, 40)) continue;
      var bob = Math.sin(clock * 3 + p.bob) * 2;
      drawShadow(p.x, p.y + 8, 7, 3);
      ctx.save();
      ctx.translate(p.x, p.y + bob);
      if (p.kind === 'coin') {
        ctx.fillStyle = '#ffd04a';
        ctx.beginPath(); ctx.arc(0, 0, 8.4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#e0a91c'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#fff3b8';
        ctx.beginPath(); ctx.arc(-2.4, -2.4, 2.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#d9971a';
        ctx.beginPath();
        ctx.moveTo(0, -4); ctx.lineTo(1.4, -1.2); ctx.lineTo(4.2, -0.8); ctx.lineTo(2.1, 1.2);
        ctx.lineTo(2.8, 4); ctx.lineTo(0, 2.6); ctx.lineTo(-2.8, 4); ctx.lineTo(-2.1, 1.2);
        ctx.lineTo(-4.2, -0.8); ctx.lineTo(-1.4, -1.2);
        ctx.closePath(); ctx.fill();
      } else if (p.kind === 'potion') {
        ctx.fillStyle = '#e9f6ef';
        ctx.beginPath(); ctx.arc(0, 2, 8.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ff5d73';
        ctx.beginPath(); ctx.arc(0, 3, 6.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(-2.2, 0.5, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#cfe3d4';
        ctx.fillRect(-2.6, -9, 5.2, 4);
      } else if (p.kind === 'magnet') {
        ctx.strokeStyle = '#35d0e8';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, 7, Math.PI, 0);
        ctx.moveTo(-7, 0); ctx.lineTo(-7, 6);
        ctx.moveTo(7, 0); ctx.lineTo(7, 6);
        ctx.stroke();
        ctx.fillStyle = '#ff6b8b';
        ctx.fillRect(-9.4, 5, 5, 5);
        ctx.fillRect(4.4, 5, 5, 5);
      }
      ctx.restore();
    }
  }

  function drawZones() {
    for (var i = 0; i < G.zones.length; i++) {
      var z = G.zones[i];
      var a = Math.min(1, z.life / 0.4) * 0.55;
      var flick = 1 + Math.sin(clock * 14 + i) * 0.04;
      ctx.save();
      ctx.globalAlpha = 0.28 * a + 0.12;
      ctx.fillStyle = '#ff5a2d';
      ctx.beginPath();
      ctx.ellipse(z.x, z.y, z.r * flick, z.r * 0.82 * flick, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(z.x, z.y, z.r * 0.9, z.r * 0.74, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (var k = 0; k < 5; k++) {
        var ang = clock * 3 + k * 1.26;
        var rr = z.r * 0.6;
        ctx.globalAlpha = 0.55 + Math.sin(clock * 9 + k) * 0.2;
        ctx.fillStyle = k % 2 ? '#ffd166' : '#ff8a4d';
        ctx.beginPath();
        ctx.ellipse(z.x + Math.cos(ang) * rr, z.y + Math.sin(ang) * rr * 0.75, 4, 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawAura() {
    if (!G.weapons.aura) return;
    var r = G.auraRadius || 70;
    ctx.save();
    ctx.globalAlpha = 0.16 + Math.sin(clock * 3) * 0.04;
    ctx.fillStyle = '#7df0c8';
    ctx.beginPath();
    ctx.arc(G.player.x, G.player.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = '#7df0c8';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 8]);
    ctx.lineDashOffset = -clock * 30;
    ctx.beginPath();
    ctx.arc(G.player.x, G.player.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawPlayer() {
    var p = G.player;
    var moving = p.moving;
    var bob = moving ? Math.sin(p.bob) * 2.4 : Math.sin(clock * 2.2) * 0.9;
    var x = p.x, y = p.y + bob;
    drawShadow(p.x, p.y + 14, 13, 5);
    ctx.save();
    ctx.translate(x, y);
    if (G.iframes > 0 && Math.floor(clock * 16) % 2 === 0) ctx.globalAlpha = 0.5;
    ctx.scale(p.face, 1);
    // 망토
    ctx.fillStyle = '#e8533f';
    ctx.beginPath();
    ctx.moveTo(-4, -6);
    ctx.quadraticCurveTo(-17 - Math.sin(clock * 9) * 2, 0, -12, 12);
    ctx.quadraticCurveTo(-6, 8, -2, 6);
    ctx.fill();
    // 다리
    ctx.fillStyle = '#47678c';
    ctx.fillRect(-7, 7, 5.5, 8);
    ctx.fillRect(1.5, 7, 5.5, 8);
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(-8, 13, 7, 3.4);
    ctx.fillRect(1, 13, 7, 3.4);
    // 몸통
    ctx.fillStyle = '#4fae62';
    ctx.beginPath();
    ctx.moveTo(-9, -4);
    ctx.lineTo(9, -4);
    ctx.lineTo(7.5, 9);
    ctx.quadraticCurveTo(0, 12, -7.5, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#61c273';
    ctx.beginPath();
    ctx.moveTo(-9, -4);
    ctx.lineTo(-1, -4);
    ctx.lineTo(-2, 8);
    ctx.lineTo(-7.5, 8);
    ctx.closePath();
    ctx.fill();
    // 벨트
    ctx.fillStyle = '#8a5a32';
    ctx.fillRect(-7.6, 3.2, 15.2, 3.4);
    ctx.fillStyle = '#ffd45e';
    ctx.fillRect(-1.8, 2.6, 3.6, 4.6);
    // 팔
    ctx.fillStyle = '#ffd9b0';
    ctx.beginPath();
    ctx.arc(-9.5, 1 + Math.sin(clock * 9) * 1.5, 3.2, 0, Math.PI * 2);
    ctx.arc(9.5, 1 - Math.sin(clock * 9) * 1.5, 3.2, 0, Math.PI * 2);
    ctx.fill();
    // 머리
    ctx.fillStyle = '#6b4a2f';
    ctx.beginPath();
    ctx.arc(0, -12, 11.4, Math.PI * 0.95, Math.PI * 2.1);
    ctx.fill();
    ctx.fillStyle = '#ffd9b0';
    ctx.beginPath();
    ctx.arc(0, -11.5, 10.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b4a2f';
    ctx.beginPath();
    ctx.moveTo(-10, -13);
    ctx.quadraticCurveTo(-8, -23, 2, -21.5);
    ctx.quadraticCurveTo(9, -21, 10, -13);
    ctx.quadraticCurveTo(4, -17.5, -2, -16);
    ctx.quadraticCurveTo(-7, -15, -10, -13);
    ctx.fill();
    // 눈
    ctx.fillStyle = '#3c2a1e';
    ctx.beginPath();
    ctx.arc(-3.4, -11, 1.5, 0, Math.PI * 2);
    ctx.arc(3.6, -11, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b5764f';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0.2, -7.6, 3, 0.25, Math.PI - 0.25);
    ctx.stroke();
    // 볼
    ctx.fillStyle = 'rgba(255,130,130,0.4)';
    ctx.beginPath();
    ctx.arc(-6.6, -8, 2, 0, Math.PI * 2);
    ctx.arc(6.8, -8, 2, 0, Math.PI * 2);
    ctx.fill();
    // 등 뒤 검
    ctx.strokeStyle = '#dfe6ee';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-8, 6);
    ctx.lineTo(-12, -8);
    ctx.stroke();
    ctx.strokeStyle = '#ffd45e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-13, -8.5);
    ctx.lineTo(-10.6, -7.5);
    ctx.stroke();
    ctx.restore();
  }

  function drawSwordBlades() {
    if (!G.weapons.sword) return;
    var ss = OS.weaponStats('sword', G.weapons.sword);
    var px = G.player.x, py = G.player.y;
    for (var i = 0; i < ss.count; i++) {
      var a = G.swordAngle + i * Math.PI * 2 / ss.count;
      var bx = px + Math.cos(a) * ss.orbit;
      var by = py + Math.sin(a) * ss.orbit;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(a + Math.PI / 2 + clock * 3);
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = '#ffe9a0';
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff7d6';
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(3.4, -2);
      ctx.lineTo(0, 10);
      ctx.lineTo(-3.4, -2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#e0a92c';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#e0a92c';
      ctx.fillRect(-5, 8, 10, 2.4);
      ctx.restore();
    }
  }

  function drawEnemy(e) {
    var bob = Math.sin(clock * 5 + e.phase) * (e.type === 'boss' ? 2.2 : 1.4);
    var x = e.x, y = e.y + bob;
    var sc = e.spawnT > 0 ? 1 - Math.max(0, e.spawnT) * 0.5 : 1;
    drawShadow(e.x, e.y + e.r * 0.72, e.r * 0.85, e.r * 0.32);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    if (e.type === 'slime') drawSlime(e);
    else if (e.type === 'wisp') drawWisp(e);
    else if (e.type === 'goblin') drawGoblin(e);
    else if (e.type === 'skeleton') drawSkeleton(e);
    else if (e.type === 'brute') drawBrute(e);
    else if (e.type === 'boss') drawBoss(e);
    if (e.flash > 0) {
      ctx.globalAlpha = Math.min(0.85, e.flash * 7);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, e.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (e.hp < e.maxHp && (e.type === 'brute' || e.type === 'boss')) {
      var w = Math.max(18, e.r * 2);
      ctx.fillStyle = 'rgba(30,50,25,0.45)';
      ctx.fillRect(e.x - w / 2, e.y - e.r - 9, w, 4);
      ctx.fillStyle = '#ff6b8b';
      ctx.fillRect(e.x - w / 2, e.y - e.r - 9, w * Math.max(0, e.hp / e.maxHp), 4);
    }
  }

  function drawSlime(e) {
    var sq = 1 + Math.sin(clock * 5 + e.phase) * 0.07;
    ctx.fillStyle = e.color;
    ctx.beginPath();
    ctx.ellipse(0, 2, 13 * sq, 11 / sq, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a6e877';
    ctx.beginPath();
    ctx.ellipse(-3, -2, 8 * sq, 5.4 / sq, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f5a2a';
    ctx.beginPath();
    ctx.arc(-4.6, -0.5, 1.8, 0, Math.PI * 2);
    ctx.arc(4.6, -0.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2f5a2a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 3.4, 3.4, 0.25, Math.PI - 0.25);
    ctx.stroke();
  }
  function drawWisp(e) {
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#ffdf80';
    ctx.beginPath();
    ctx.arc(0, 0, e.r + 8 + Math.sin(clock * 8 + e.phase) * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffc94d';
    ctx.beginPath();
    ctx.arc(0, 0, e.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath();
    ctx.arc(-2, -2, e.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5a3a12';
    ctx.beginPath();
    ctx.arc(-3, 0, 1.5, 0, Math.PI * 2);
    ctx.arc(3, 0, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  function drawGoblin(e) {
    ctx.fillStyle = '#c97439';
    ctx.beginPath();
    ctx.moveTo(-8, -6); ctx.lineTo(-17, -12); ctx.lineTo(-9, 2); ctx.closePath();
    ctx.moveTo(8, -6); ctx.lineTo(17, -12); ctx.lineTo(9, 2); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = e.color;
    ctx.beginPath();
    ctx.ellipse(0, 2, 12, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f0a86a';
    ctx.beginPath();
    ctx.ellipse(0, 2, 8, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#37241a';
    ctx.beginPath();
    ctx.arc(-4, 0, 1.9, 0, Math.PI * 2);
    ctx.arc(4, 0, 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7c4a22';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-3, 7); ctx.quadraticCurveTo(0, 9.5, 3, 7);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-2.4, 6); ctx.lineTo(-0.6, 6); ctx.lineTo(-1.5, 8.4); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a5a32';
    ctx.fillRect(11, 4, 4, 11);
    ctx.fillStyle = '#a9713f';
    ctx.beginPath();
    ctx.ellipse(13, 4, 4.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  function drawSkeleton(e) {
    ctx.fillStyle = '#d8d4c4';
    ctx.beginPath();
    ctx.ellipse(0, 4, 10, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2efe2';
    ctx.beginPath();
    ctx.arc(0, -7, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-6, -1, 12, 6);
    ctx.fillStyle = '#3a3a34';
    ctx.beginPath();
    ctx.arc(-3.6, -8, 2.6, 0, Math.PI * 2);
    ctx.arc(3.6, -8, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a3a34';
    ctx.fillRect(-3.4, -1.4, 1.2, 4);
    ctx.fillRect(0.4, -1.4, 1.2, 4);
    ctx.fillStyle = '#b9b5a4';
    ctx.fillRect(-1, 6, 2, 4);
    ctx.strokeStyle = '#f2efe2';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-7, 2); ctx.lineTo(-12, 8);
    ctx.moveTo(7, 2); ctx.lineTo(12, 8);
    ctx.stroke();
  }
  function drawBrute(e) {
    ctx.fillStyle = '#6d54ad';
    ctx.beginPath();
    ctx.ellipse(0, 5, 20, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a6bd1';
    ctx.beginPath();
    ctx.ellipse(0, 2, 15, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9aa7b4';
    ctx.beginPath();
    ctx.arc(0, -6, 14, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-14, -6, 28, 5);
    ctx.fillStyle = '#c9d3dc';
    ctx.beginPath();
    ctx.moveTo(-13, -6); ctx.lineTo(-18, -16); ctx.lineTo(-8, -10); ctx.closePath();
    ctx.moveTo(13, -6); ctx.lineTo(18, -16); ctx.lineTo(8, -10); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd45e';
    ctx.beginPath();
    ctx.arc(-5, -3, 2.2, 0, Math.PI * 2);
    ctx.arc(5, -3, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3d2f5c';
    ctx.fillRect(-6, 4, 12, 4);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-4, 4); ctx.lineTo(-2.6, 4); ctx.lineTo(-3.3, 7); ctx.closePath();
    ctx.moveTo(4, 4); ctx.lineTo(2.6, 4); ctx.lineTo(3.3, 7); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a5a32';
    ctx.fillRect(19, 0, 5, 16);
    ctx.fillStyle = '#6d54ad';
    ctx.beginPath();
    ctx.arc(21.5, 0, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  function drawBoss(e) {
    var sq = 1 + Math.sin(clock * 3.2 + e.phase) * 0.04;
    ctx.save();
    ctx.scale(sq, 1 / sq);
    ctx.fillStyle = '#d94f74';
    ctx.beginPath();
    ctx.ellipse(0, 6, 46, 40, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff7d9b';
    ctx.beginPath();
    ctx.ellipse(0, 0, 40, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffa3b8';
    ctx.beginPath();
    ctx.ellipse(-10, -12, 22, 14, -0.3, 0, Math.PI * 2);
    ctx.fill();
    // 눈
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-15, -2, 9, 11, 0, 0, Math.PI * 2);
    ctx.ellipse(15, -2, 9, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5b1026';
    ctx.beginPath();
    ctx.arc(-13, 1, 4.6, 0, Math.PI * 2);
    ctx.arc(17, 1, 4.6, 0, Math.PI * 2);
    ctx.fill();
    // 눈썹
    ctx.strokeStyle = '#7a1834';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-24, -11); ctx.lineTo(-6, -5);
    ctx.moveTo(24, -11); ctx.lineTo(6, -5);
    ctx.stroke();
    // 입
    ctx.fillStyle = '#6b1229';
    ctx.beginPath();
    ctx.ellipse(0, 20, 14, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-10, 13); ctx.lineTo(-5, 13); ctx.lineTo(-7.5, 20); ctx.closePath();
    ctx.moveTo(10, 13); ctx.lineTo(5, 13); ctx.lineTo(7.5, 20); ctx.closePath();
    ctx.fill();
    // 왕관
    ctx.fillStyle = '#ffcf4a';
    ctx.beginPath();
    ctx.moveTo(-20, -28); ctx.lineTo(-14, -44); ctx.lineTo(-6, -33); ctx.lineTo(0, -48); ctx.lineTo(6, -33); ctx.lineTo(14, -44); ctx.lineTo(20, -28); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#d9a319';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ff6b8b';
    ctx.beginPath();
    ctx.arc(0, -34, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawProjectiles() {
    for (var i = 0; i < G.projectiles.length; i++) {
      var p = G.projectiles[i];
      if (!inView(p.x, p.y, 60)) continue;
      if (p.type === 'bolt') {
        ctx.globalAlpha = 0.32;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x - p.vx * 0.012, p.y - p.vy * 0.012, 10, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.65;
        ctx.beginPath(); ctx.arc(p.x, p.y, 7.5, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#f2fcff';
        ctx.beginPath(); ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2); ctx.fill();
      } else if (p.type === 'axe') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.spin);
        ctx.strokeStyle = '#a9713f';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(9, 0); ctx.stroke();
        ctx.fillStyle = '#ffb27a';
        ctx.beginPath();
        ctx.moveTo(4, -3); ctx.quadraticCurveTo(16, -12, 18, 0); ctx.quadraticCurveTo(16, 12, 4, 3);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#e07a36';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawBeams() {
    for (var i = 0; i < G.beams.length; i++) {
      var b = G.beams[i];
      var al = Math.max(0, b.life / b.maxLife);
      ctx.save();
      ctx.globalAlpha = al;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (var pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass === 0 ? 'rgba(183,139,255,0.45)' : '#f0e6ff';
        ctx.lineWidth = pass === 0 ? 9 : 2.4;
        ctx.beginPath();
        for (var s = 0; s < b.pts.length - 1; s++) {
          var a = b.pts[s], c = b.pts[s + 1];
          ctx.moveTo(a.x, a.y);
          var segs = 4;
          for (var q = 1; q <= segs; q++) {
            var t = q / segs;
            var x = a.x + (c.x - a.x) * t;
            var y = a.y + (c.y - a.y) * t;
            if (q < segs) {
              x += Math.sin(clock * 40 + s * 3 + q * 7) * 5;
              y += Math.cos(clock * 44 + s * 2 + q * 5) * 5;
            }
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawParticles() {
    for (var i = 0; i < G.particles.length; i++) {
      var p = G.particles[i];
      if (!inView(p.x, p.y, 40)) continue;
      var a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.5 + a * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawRings() {
    for (var i = 0; i < G.rings.length; i++) {
      var r = G.rings[i];
      var a = Math.max(0, r.life / r.maxLife);
      ctx.globalAlpha = a * 0.75;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * a + 0.6;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.drawR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawTexts() {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var i = 0; i < G.texts.length; i++) {
      var t = G.texts[i];
      var a = Math.min(1, t.life / t.maxLife * 2);
      ctx.globalAlpha = a;
      ctx.font = '800 ' + t.size + 'px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(40,55,30,0.55)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  function drawJoystick() {
    if (!input.active) return;
    var bx = input.bx, by = input.by;
    var kx = bx + input.dx * input.mag * T.joystickMax;
    var ky = by + input.dy * input.mag * T.joystickMax;
    ctx.save();
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.beginPath();
    ctx.arc(bx, by, T.joystickMax + 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(kx, ky, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4faa43';
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#4faa43';
    ctx.beginPath();
    ctx.arc(kx, ky, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function draw(dt) {
    var w = view.w, h = view.h;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (G.state === 'home') return;

    var shakeX = (Math.random() - 0.5) * G.shake;
    var shakeY = (Math.random() - 0.5) * G.shake;
    var Z = view.w <= 480 ? 1.26 : (view.w <= 900 ? 1.12 : 1.0);
    G.zoom = Z;
    ctx.save();
    ctx.translate(w / 2 - G.cam.x * Z + shakeX, h / 2 - G.cam.y * Z + shakeY);
    ctx.scale(Z, Z);

    drawGround();
    drawZones();
    drawAura();
    drawGems();

    // y 정렬로 앞뒤 표현
    var list = [];
    for (var i = 0; i < G.enemies.length; i++) {
      var e = G.enemies[i];
      if (e.alive && inView(e.x, e.y, e.r + 60)) list.push({ y: e.y, e: e });
    }
    list.sort(function (a, b) { return a.y - b.y; });
    var drawn = false;
    for (var k = 0; k < list.length; k++) {
      if (!drawn && G.player.y < list[k].y) { drawPlayer(); drawn = true; }
      drawEnemy(list[k].e);
    }
    if (!drawn) drawPlayer();

    drawSwordBlades();
    drawProjectiles();
    drawBeams();
    drawRings();
    drawParticles();
    drawTexts();

    ctx.restore();

    if (G.hitFlash > 0) {
      ctx.fillStyle = 'rgba(255,60,70,' + (G.hitFlash * 0.28).toFixed(3) + ')';
      ctx.fillRect(0, 0, w, h);
    }

    drawJoystick();
  }
})();
