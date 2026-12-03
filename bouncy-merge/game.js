/* =====================================================================
   BOUNCY MERGE · 통통 숫자 합체  —  game.js
   화면 · 입력 · 렌더링 · 사운드 · 저장 (물리/규칙은 core.js)
   ===================================================================== */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var TAU = Math.PI * 2;
  var STORE_KEY = 'bouncy.merge.v1';

  /* ---------------------------------------------------------------
     저장
  --------------------------------------------------------------- */
  function loadStore() {
    var base = { best: 0, bestLvl: 0, stages: {}, sound: true };
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return base;
      var o = JSON.parse(raw);
      return {
        best: Math.max(0, o.best || 0),
        bestLvl: Math.max(0, o.bestLvl || 0),
        stages: (o.stages && typeof o.stages === 'object') ? o.stages : {},
        sound: o.sound !== false
      };
    } catch (e) { return base; }
  }
  var store = loadStore();
  function saveStore() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) {}
  }

  /* ---------------------------------------------------------------
     사운드 (Web Audio 합성)
  --------------------------------------------------------------- */
  var AC = null, MASTER = null;
  function audio() {
    if (!store.sound) return null;
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    if (!AC) {
      try {
        AC = new C();
        MASTER = AC.createGain();
        MASTER.gain.value = 0.20;
        MASTER.connect(AC.destination);
      } catch (e) { return null; }
    }
    if (AC.state === 'suspended') { try { AC.resume(); } catch (e) {} }
    return AC;
  }
  function tone(freq, dur, type, vol, delay) {
    var ac = audio(); if (!ac || !MASTER) return;
    var t0 = ac.currentTime + (delay || 0);
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.4), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(MASTER);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }
  var SFX = {
    drop: function () {
      tone(240, 0.09, 'triangle', 0.22);
      tone(150, 0.12, 'sine', 0.18, 0.02);
    },
    merge: function (lvl, combo) {
      var scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
      var note = scale[Math.max(0, Math.min(scale.length - 1, lvl))];
      var f = 392 * Math.pow(2, note / 12);
      tone(f, 0.20, 'sine', 0.34);
      tone(f * 1.5, 0.16, 'triangle', 0.16, 0.015);
      if (combo >= 2) tone(f * Math.pow(2, Math.min(combo, 5) / 12), 0.24, 'sine', 0.22, 0.04);
    },
    over: function () {
      tone(330, 0.22, 'sine', 0.30);
      tone(262, 0.26, 'sine', 0.28, 0.16);
      tone(196, 0.42, 'sine', 0.26, 0.34);
    },
    clear: function () {
      [523, 659, 784, 1047].forEach(function (f, i) {
        tone(f, 0.22, 'triangle', 0.28, i * 0.085);
      });
    },
    fail: function () {
      tone(300, 0.2, 'sawtooth', 0.14);
      tone(220, 0.3, 'sine', 0.22, 0.12);
    },
    tap: function () { tone(600, 0.05, 'square', 0.08); }
  };

  /* ---------------------------------------------------------------
     상태
  --------------------------------------------------------------- */
  var state = {
    screen: 'home',
    mode: 'classic',
    stage: 0,
    sim: null,
    paused: false,
    ended: false,
    overlay: '',
    aimX: BM.W / 2,
    aiming: false,
    cool: 0,
    acc: 0,
    time: 0,
    movesLeft: 0,
    stageMoves: 0,
    shake: 0,
    undo: null,
    lastDropAt: -9
  };
  var view = { scale: 1, ox: 0, oy: 0, dpr: 1, cw: 0, ch: 0 };
  var cv = $('cv');
  var ctx = cv.getContext('2d');
  var boardEl = $('board');
  var fx = { parts: [], rings: [] };
  var hudCache = {};

  /* ---------------------------------------------------------------
     화면 전환
  --------------------------------------------------------------- */
  function show(name) {
    state.screen = name;
    ['home', 'stages', 'game'].forEach(function (n) {
      $('screen-' + n).classList.toggle('is-active', n === name);
    });
    if (name === 'home') {
      $('home-best').textContent = store.best.toLocaleString();
      $('home-best-lvl').textContent = BM.LEVELS[store.bestLvl] || 2;
      var cleared = 0;
      for (var i = 1; i <= 40; i++) if (store.stages[i]) cleared++;
      $('home-stage-progress').textContent = cleared;
    }
    if (name === 'stages') buildStages();
    if (name === 'game') { resize(); }
  }

  /* ---------------------------------------------------------------
     캔버스 크기/좌표
  --------------------------------------------------------------- */
  function resize() {
    var r = boardEl.getBoundingClientRect();
    var cw = Math.max(1, Math.round(r.width));
    var ch = Math.max(1, Math.round(r.height));
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) {
      cv.width = Math.round(cw * dpr);
      cv.height = Math.round(ch * dpr);
    }
    cv.style.width = cw + 'px';
    cv.style.height = ch + 'px';
    var sc = Math.min(cw / BM.W, ch / BM.H);
    view.scale = sc;
    view.ox = (cw - BM.W * sc) / 2;
    view.oy = (ch - BM.H * sc) / 2;
    view.dpr = dpr;
    view.cw = cw; view.ch = ch;
  }

  function worldXFromEvent(clientX) {
    var r = cv.getBoundingClientRect();
    return (clientX - r.left - view.ox) / (view.scale || 1);
  }

  function clampAim(x) {
    var lvl = state.sim ? BM.nextLevel(state.sim) : 0;
    var range = BM.dropRange(state.sim || BM.newSim({}), lvl);
    return BM.clamp(x, range[0], range[1]);
  }

  /* ---------------------------------------------------------------
     게임 시작
  --------------------------------------------------------------- */
  function resetFx() { fx.parts.length = 0; fx.rings.length = 0; state.shake = 0; }

  function startClassic() {
    state.mode = 'classic';
    state.stage = 0;
    state.sim = BM.newSim({
      mode: 'classic', pool: BM.CLASSIC_POOL, seqLen: 600,
      seed: (Date.now() & 0x7fffffff) >>> 0
    });
    state.movesLeft = Infinity;
    state.stageMoves = 0;
    state.paused = false;
    state.ended = false;
    state.overlay = '';
    state.acc = 0;
    state.cool = 0.25;
    state.aimX = BM.W / 2;
    state.lastDropAt = -9;
    state.undo = null;
    resetFx();
    closeOverlay();
    show('game');
    updateHud(true);
    flashToast('같은 숫자끼리 붙여 보세요!');
  }

  function startStage(no) {
    var st = BM_STAGES[no - 1];
    if (!st) return;
    state.mode = 'stage';
    state.stage = no;
    state.sim = BM.newSim({
      mode: 'stage', stage: no, seed: st.seed, pool: st.pool,
      goal: st.goal, bumpers: st.bumpers, walls: st.walls, seqLen: 400
    });
    state.movesLeft = st.moves;
    state.stageMoves = st.moves;
    state.paused = false;
    state.ended = false;
    state.overlay = '';
    state.acc = 0;
    state.cool = 0.2;
    state.aimX = BM.W / 2;
    state.lastDropAt = -9;
    state.undo = null;
    resetFx();
    closeOverlay();
    show('game');
    updateHud(true);
    flashToast(st.tip || '목표 숫자를 만들어 보세요!');
  }

  function restartCurrent() {
    if (state.mode === 'classic') startClassic();
    else startStage(state.stage);
  }

  /* ---------------------------------------------------------------
     드롭
  --------------------------------------------------------------- */
  function doDrop(x) {
    var sim = state.sim;
    if (!sim || state.screen !== 'game' || state.paused || state.overlay || state.ended) return false;
    if (sim.over) return false;
    if (state.cool > 0) return false;
    if (state.mode === 'stage' && state.movesLeft <= 0) {
      flashToast('드롭을 다 썼어요');
      return false;
    }
    if (BM.blockedAt(sim, x)) {
      flashToast('아직 자리가 없어요');
      return false;
    }
    var snap = BM.cloneSim(sim);
    var prevMoves = state.movesLeft;
    var b = BM.drop(sim, x);
    if (!b) return false;
    state.undo = { sim: snap, moves: prevMoves };
    state.cool = 0.26;
    state.lastDropAt = state.time;
    if (state.mode === 'stage') state.movesLeft--;
    state.aimX = BM.clamp(x, BM.dropRange(sim, BM.nextLevel(sim))[0], BM.dropRange(sim, BM.nextLevel(sim))[1]);
    SFX.drop();
    syncNext(true);
    return true;
  }

  function flashToast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(flashToast._t);
    flashToast._t = setTimeout(function () { el.classList.remove('show'); }, 1500);
  }

  var comboHideT = null;
  function showCombo(n) {
    var el = $('combo');
    $('combo-n').textContent = 'x' + n;
    el.hidden = false;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(comboHideT);
    comboHideT = setTimeout(function () {
      el.classList.remove('show');
      setTimeout(function () { el.hidden = true; }, 200);
    }, 650);
  }

  /* ---------------------------------------------------------------
     이벤트 소비 (합체/드롭/게임오버)
  --------------------------------------------------------------- */
  function consumeEvents() {
    var sim = state.sim;
    if (!sim) return;
    var ev = BM.takeEvents(sim);
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.type === 'merge') {
        SFX.merge(e.lvl, e.combo);
        burst(e.x, e.y, BM.COLORS[e.lvl][1], 8 + Math.min(18, e.combo * 4), e.r);
        if (e.combo >= 2) showCombo(e.combo);
        if (e.lvl >= 5) state.shake = Math.min(9, 3 + e.lvl * 0.7);
      } else if (e.type === 'over') {
        SFX.over();
      }
    }
  }

  function burst(x, y, color, n, r) {
    var i;
    for (i = 0; i < n; i++) {
      var a = Math.random() * TAU;
      var sp = 70 + Math.random() * 230;
      fx.parts.push({
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        r: 1.6 + Math.random() * (r ? r * 0.09 : 3),
        life: 0.42 + Math.random() * 0.4, max: 0.82, color: color
      });
    }
    fx.rings.push({ x: x, y: y, r0: r ? r * 0.5 : 8, r1: (r ? r : 12) * 1.7, life: 0.42, max: 0.42, color: color });
  }

  /* ---------------------------------------------------------------
     결과 처리
  --------------------------------------------------------------- */
  function starsFor(remain, total) {
    if (!total) return 1;
    var f = remain / total;
    return f >= 0.35 ? 3 : (f >= 0.12 ? 2 : 1);
  }

  function endStageClear() {
    if (state.ended) return;
    state.ended = true;
    SFX.clear();
    var st = BM_STAGES[state.stage - 1];
    var stars = starsFor(state.movesLeft, state.stageMoves);
    if (!store.stages[state.stage] || store.stages[state.stage] < stars) {
      store.stages[state.stage] = stars;
    }
    saveStore();
    var isLast = state.stage >= 40;
    var html = '';
    html += '<h3>' + (isLast ? '모든 스테이지 클리어!' : '스테이지 클리어!') + '</h3>';
    html += '<p class="sub">' + st.name + ' · ' + goalText(st.goal) + '</p>';
    html += '<div class="stars-big">' + starMarkup(stars) + '</div>';
    html += '<div class="stat-line"><span>점수</span><b>' + state.sim.score.toLocaleString() + '</b></div>';
    html += '<div class="stat-line"><span>남은 드롭</span><b>' + state.movesLeft + ' / ' + state.stageMoves + '</b></div>';
    html += '<div class="stat-line"><span>최고 숫자</span><b>' + BM.LEVELS[state.sim.maxLevel] + '</b></div>';
    html += '<div class="row">';
    if (!isLast) html += '<button class="btn btn-primary" type="button" data-act="next-stage"><span class="btn-label">다음 스테이지</span></button>';
    html += '<button class="' + (isLast ? 'btn btn-primary' : 'ghost-btn') + '" type="button" data-act="stages">' +
      (isLast ? '<span class="btn-label">스테이지 목록</span>' : '목록') + '</button>';
    html += '</div>';
    html += '<div class="row"><button class="ghost-btn" type="button" data-act="restart">다시하기</button>' +
      '<button class="ghost-btn" type="button" data-act="home">홈으로</button></div>';
    openOverlay(html, 'clear');
  }

  function endStageFail(reason) {
    if (state.ended) return;
    state.ended = true;
    SFX.fail();
    var st = BM_STAGES[state.stage - 1];
    var prog = BM.goalProgress(state.sim, st.goal);
    var html = '';
    html += '<h3>' + (reason === 'danger' ? '위험선을 넘었어요' : '드롭을 다 썼어요') + '</h3>';
    html += '<p class="sub">' + st.name + ' · 목표 ' + goalText(st.goal) + '</p>';
    html += '<div class="help-list">';
    for (var i = 0; i < prog.length; i++) {
      html += '<li><i>›</i><span>' + prog[i].value + ' 만들기 <b>' + Math.min(prog[i].have, prog[i].need) + '/' + prog[i].need + '</b></span></li>';
    }
    html += '</div>';
    html += '<div class="row"><button class="btn btn-primary" type="button" data-act="restart"><span class="btn-label">다시하기</span></button></div>';
    html += '<div class="row"><button class="ghost-btn" type="button" data-act="stages">스테이지 목록</button>' +
      '<button class="ghost-btn" type="button" data-act="home">홈으로</button></div>';
    openOverlay(html, 'fail');
  }

  function endClassic() {
    if (state.ended) return;
    state.ended = true;
    var sim = state.sim;
    var isBest = sim.score > store.best;
    if (isBest) store.best = sim.score;
    if (sim.maxLevel > store.bestLvl) store.bestLvl = sim.maxLevel;
    saveStore();
    var html = '';
    html += '<h3>게임 오버</h3>';
    html += '<p class="sub">위험선 위로 버블이 넘쳤어요</p>';
    html += '<div class="big">' + sim.score.toLocaleString() + '</div>';
    html += '<p class="sub" style="margin-top:2px">' + (isBest ? '★ 신기록!' : '최고 ' + store.best.toLocaleString() + '점') + '</p>';
    html += '<div class="stat-line"><span>최고 숫자</span><b>' + BM.LEVELS[sim.maxLevel] + '</b></div>';
    html += '<div class="stat-line"><span>최고 콤보</span><b>x' + Math.max(1, sim.bestCombo) + '</b></div>';
    html += '<div class="stat-line"><span>합체 횟수</span><b>' + sim.merges + '</b></div>';
    html += '<div class="row"><button class="btn btn-primary" type="button" data-act="restart"><span class="btn-label">다시하기</span></button></div>';
    html += '<div class="row"><button class="ghost-btn" type="button" data-act="home">홈으로</button></div>';
    openOverlay(html, 'over');
  }

  function starMarkup(n) {
    var s = '';
    for (var i = 0; i < 3; i++) s += '<span class="' + (i < n ? '' : 'off') + '">★</span>';
    return s;
  }
  function starStr(n) {
    var s = '';
    for (var i = 0; i < 3; i++) s += (i < n ? '★' : '☆');
    return n ? s : '';
  }
  function goalText(goal) {
    return goal.map(function (g) { return BM.LEVELS[g.lvl] + (g.n > 1 ? ' ×' + g.n : ''); }).join(' + ');
  }

  /* ---------------------------------------------------------------
     오버레이 / 패널
  --------------------------------------------------------------- */
  function openOverlay(html, kind) {
    state.overlay = kind || 'panel';
    state.paused = true;
    var ov = $('overlay');
    $('panel').innerHTML = html;
    ov.hidden = false;
  }
  function closeOverlay() {
    state.overlay = '';
    $('overlay').hidden = true;
    if (!state.ended) state.paused = false;
  }

  function togglePause() {
    if (state.screen !== 'game' || state.ended) return;
    if (state.overlay === 'pause') { closeOverlay(); return; }
    if (state.overlay) return;
    var sim = state.sim;
    var prog = state.mode === 'stage' ? BM.goalProgress(sim, sim.goal) : [];
    var html = '<h3>잠시 멈춤</h3>';
    html += '<p class="sub">' + (state.mode === 'classic' ? '무한 합체' : '스테이지 ' + state.stage) + '</p>';
    html += '<div class="stat-line"><span>점수</span><b>' + sim.score.toLocaleString() + '</b></div>';
    html += '<div class="stat-line"><span>최고 숫자</span><b>' + BM.LEVELS[sim.maxLevel] + '</b></div>';
    if (state.mode === 'stage') {
      html += '<div class="stat-line"><span>남은 드롭</span><b>' + state.movesLeft + '</b></div>';
      for (var i = 0; i < prog.length; i++) {
        html += '<div class="stat-line"><span>목표 ' + prog[i].value + '</span><b>' +
          Math.min(prog[i].have, prog[i].need) + '/' + prog[i].need + '</b></div>';
      }
    }
    html += '<div class="row"><button class="btn btn-primary" type="button" data-act="resume"><span class="btn-label">계속하기</span></button></div>';
    if (state.undo) {
      html += '<div class="row"><button class="ghost-btn" type="button" data-act="undo">↺ 한 수 되돌리기</button></div>';
    }
    html += '<div class="row"><button class="ghost-btn" type="button" data-act="restart">다시하기</button>' +
      '<button class="ghost-btn" type="button" data-act="home">홈으로</button></div>';
    openOverlay(html, 'pause');
  }

  function openHelp() {
    var html = '<h3>게임 방법</h3>';
    html += '<p class="sub">3초면 충분해요</p>';
    html += '<ul class="help-list">' +
      '<li><i>1</i><span>좌우로 움직여 숫자 버블을 떨어뜨리세요.</span></li>' +
      '<li><i>2</i><span>같은 숫자 두 개가 닿으면 <b>톡!</b> 하고 한 단계 큰 숫자로 합쳐져요.</span></li>' +
      '<li><i>3</i><span>연쇄로 합치면 콤보! 점수가 배로 올라요.</span></li>' +
      '<li><i>4</i><span>위험선 위에 버블이 2.5초 머물면 게임 오버예요.</span></li>' +
      '<li><i>5</i><span>스테이지는 정해진 드롭 안에 목표 숫자를 만들면 클리어!</span></li>' +
      '</ul>';
    html += '<div class="lv-table">';
    for (var i = 0; i < BM.LEVELS.length; i++) {
      html += '<span class="lv-chip" style="background:' + BM.COLORS[i][0] + '">' + BM.LEVELS[i] + '</span>';
    }
    html += '</div>';
    html += '<div class="row"><button class="btn btn-primary" type="button" data-act="close"><span class="btn-label">알겠어요</span></button></div>';
    openOverlay(html, 'help');
  }

  $('panel').addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act');
    SFX.tap();
    if (act === 'resume' || act === 'close') { closeOverlay(); return; }
    if (act === 'undo') {
      if (state.undo && state.sim && !state.ended) {
        state.sim = state.undo.sim;
        state.movesLeft = state.undo.moves;
        state.undo = null;
        state.paused = false;
        state.overlay = '';
        $('overlay').hidden = true;
        updateHud(true);
        flashToast('한 수 되돌렸어요');
      }
      return;
    }
    if (act === 'restart') { restartCurrent(); return; }
    if (act === 'stages') { state.ended = false; state.paused = false; state.overlay = ''; $('overlay').hidden = true; show('stages'); return; }
    if (act === 'next-stage') {
      var n = Math.min(40, state.stage + 1);
      state.ended = false; state.paused = false; state.overlay = ''; $('overlay').hidden = true;
      startStage(n);
      return;
    }
    if (act === 'home') {
      state.ended = false; state.paused = false; state.overlay = ''; $('overlay').hidden = true;
      if (state.sim && !state.sim.over) { /* 진행 중이던 판은 버림 */ }
      state.sim = null;
      show('home');
    }
  });

  /* ---------------------------------------------------------------
     HUD
  --------------------------------------------------------------- */
  function syncNext(pop) {
    var sim = state.sim;
    if (!sim) return;
    var lvl = BM.nextLevel(sim);
    var el = $('next-bubble');
    var label = String(BM.LEVELS[lvl]);
    if (hudCache.next !== label) {
      hudCache.next = label;
      el.textContent = label;
      var c = BM.COLORS[lvl];
      el.style.background = 'radial-gradient(circle at 34% 28%, #fff 0%, ' + c[0] + ' 28%, ' + c[1] + ' 72%, ' + c[2] + ' 100%)';
      el.style.fontSize = label.length > 2 ? '12px' : '15px';
    }
    if (pop) {
      el.classList.remove('pop');
      void el.offsetWidth;
      el.classList.add('pop');
      setTimeout(function () { el.classList.remove('pop'); }, 160);
    }
  }

  function updateHud(force) {
    var sim = state.sim;
    if (!sim) return;
    var score = sim.score.toLocaleString();
    if (force || hudCache.score !== score) { hudCache.score = score; $('hud-score').textContent = score; }
    var modeText = state.mode === 'classic' ? '무한 합체' : ('스테이지 ' + state.stage + (state.mode === 'stage' ? ' · ' + BM_STAGES[state.stage - 1].name : ''));
    if (force || hudCache.mode !== modeText) { hudCache.mode = modeText; $('hud-mode').textContent = modeText; }
    syncNext(false);

    var goalEl = $('hud-goal');
    if (state.mode === 'stage') {
      var prog = BM.goalProgress(sim, sim.goal);
      var key = JSON.stringify(prog.map(function (p) { return p.have; }));
      if (force || hudCache.goal !== key) {
        hudCache.goal = key;
        var html = '';
        for (var i = 0; i < prog.length; i++) {
          html += '<span class="goal-chip' + (prog[i].done ? ' done' : '') + '">' +
            prog[i].value + ' <b>' + Math.min(prog[i].have, prog[i].need) + '/' + prog[i].need + '</b></span>';
        }
        goalEl.innerHTML = html;
      }
    } else if (goalEl.innerHTML) {
      goalEl.innerHTML = '';
    }

    var movesEl = $('moves-chip');
    if (state.mode === 'stage') {
      movesEl.style.display = '';
      var mv = String(state.movesLeft);
      if (force || hudCache.moves !== mv) {
        hudCache.moves = mv;
        $('moves-left').textContent = mv;
        movesEl.classList.toggle('low', state.movesLeft <= 5);
      }
      $('dock-hint').textContent = '목표 ' + goalText(BM_STAGES[state.stage - 1].goal);
    } else {
      movesEl.style.display = 'none';
      $('dock-hint').textContent = '최고 ' + store.best.toLocaleString() + '점 · 최고 숫자 ' + (BM.LEVELS[store.bestLvl] || 2);
    }
  }

  /* ---------------------------------------------------------------
     프레임 루프
  --------------------------------------------------------------- */
  var lastTs = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    state.time += dt;

    if (state.screen === 'game' && state.sim && !state.paused) {
      if (state.cool > 0) state.cool = Math.max(0, state.cool - dt);
      state.acc += dt;
      var steps = 0;
      while (state.acc >= BM.DT && steps < 14) {
        BM.step(state.sim, BM.DT);
        state.acc -= BM.DT;
        steps++;
      }
      consumeEvents();
      updateHud(false);
      checkOutcome();
    }
    updateFx(dt);
    draw();
  }

  function checkOutcome() {
    var sim = state.sim;
    if (!sim || state.ended || state.overlay) return;
    if (sim.over) {
      if (state.mode === 'classic') endClassic();
      else endStageFail('danger');
      return;
    }
    if (state.mode === 'stage') {
      if (BM.goalDone(sim, sim.goal)) {
        if (sim.settleT > 0.16) endStageClear();
      } else if (state.movesLeft <= 0 && sim.settleT > 0.28) {
        endStageFail('moves');
      }
    }
  }

  function updateFx(dt) {
    var i;
    for (i = fx.parts.length - 1; i >= 0; i--) {
      var p = fx.parts[i];
      p.life -= dt;
      if (p.life <= 0) { fx.parts.splice(i, 1); continue; }
      p.vy += 620 * dt;
      p.vx *= 0.99;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (i = fx.rings.length - 1; i >= 0; i--) {
      var r = fx.rings[i];
      r.life -= dt;
      if (r.life <= 0) fx.rings.splice(i, 1);
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);
  }

  /* ---------------------------------------------------------------
     렌더링
  --------------------------------------------------------------- */
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (state.screen !== 'game') return;

    var d = view.dpr, sc = view.scale;
    var sh = state.shake;
    var sx = sh ? (Math.random() - 0.5) * sh : 0;
    var sy = sh ? (Math.random() - 0.5) * sh : 0;
    ctx.setTransform(d * sc, 0, 0, d * sc, d * view.ox + sx * d, d * view.oy + sy * d);

    drawField();
    if (state.sim) {
      drawDanger(state.sim);
      drawStatics(state.sim);
      drawAim(state.sim);
      var bs = state.sim.bubbles;
      for (var i = 0; i < bs.length; i++) {
        var b = bs[i];
        drawBubble(b.x, b.y, b.r, b.lvl, 1, b.pop, b.rot);
      }
      drawDropPreview(state.sim);
    }
    drawFx();
  }

  function drawField() {
    var g = ctx.createLinearGradient(0, 0, 0, BM.H);
    g.addColorStop(0, '#0d1730');
    g.addColorStop(0.55, '#0a1225');
    g.addColorStop(1, '#070d1c');
    roundRect(0, 0, BM.W, BM.H, 20);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(126,168,255,.16)';
    ctx.stroke();

    /* 벽 */
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(126,168,255,.20)';
    ctx.beginPath();
    ctx.moveTo(BM.WALL_L, 40);
    ctx.lineTo(BM.WALL_L, BM.FLOOR);
    ctx.moveTo(BM.WALL_R, 40);
    ctx.lineTo(BM.WALL_R, BM.FLOOR);
    ctx.stroke();

    /* 바닥 */
    var fg = ctx.createLinearGradient(0, BM.FLOOR - 10, 0, BM.H);
    fg.addColorStop(0, 'rgba(126,168,255,.22)');
    fg.addColorStop(1, 'rgba(126,168,255,.02)');
    ctx.fillStyle = fg;
    ctx.fillRect(BM.WALL_L, BM.FLOOR, BM.WALL_R - BM.WALL_L, BM.H - BM.FLOOR);
  }

  function drawDanger(sim) {
    var y = BM.DANGER_Y;
    var d = Math.min(1, sim.dangerT / BM.DANGER_GRACE);
    if (d > 0) {
      var pulse = 0.55 + 0.45 * Math.sin(state.time * 12);
      var gg = ctx.createLinearGradient(0, y - 46, 0, y);
      gg.addColorStop(0, 'rgba(255,70,110,0)');
      gg.addColorStop(1, 'rgba(255,70,110,' + (0.16 + 0.16 * pulse) + ')');
      ctx.fillStyle = gg;
      ctx.fillRect(BM.WALL_L, y - 46, BM.WALL_R - BM.WALL_L, 46);
    }
    ctx.save();
    ctx.setLineDash([8, 7]);
    ctx.lineWidth = d > 0 ? 2.2 : 1.4;
    ctx.strokeStyle = d > 0
      ? 'rgba(255,86,120,' + (0.55 + 0.4 * Math.sin(state.time * 12)) + ')'
      : 'rgba(255,118,146,.30)';
    ctx.beginPath();
    ctx.moveTo(BM.WALL_L, y);
    ctx.lineTo(BM.WALL_R, y);
    ctx.stroke();
    ctx.restore();

    ctx.font = '700 9px system-ui,-apple-system,sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = d > 0 ? 'rgba(255,150,170,.95)' : 'rgba(255,150,170,.45)';
    ctx.fillText('위험선', BM.WALL_R - 6, y - 6);

    if (d > 0) {
      var bx = BM.WALL_L + 4, bw = (BM.WALL_R - BM.WALL_L - 8) * d;
      var bg = ctx.createLinearGradient(bx, 0, bx + (BM.WALL_R - BM.WALL_L), 0);
      bg.addColorStop(0, '#ffd166');
      bg.addColorStop(0.6, '#ff8a3d');
      bg.addColorStop(1, '#ff3d6e');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(bx, y + 4, Math.max(2, bw), 5, 3) : ctx.rect(bx, y + 4, Math.max(2, bw), 5);
      ctx.fill();
    }
  }

  function drawStatics(sim) {
    var i, p;
    for (i = 0; i < sim.bumpers.length; i++) {
      p = sim.bumpers[i];
      var g = ctx.createRadialGradient(p.x - p.r * 0.3, p.y - p.r * 0.35, p.r * 0.15, p.x, p.y, p.r);
      g.addColorStop(0, 'rgba(190,225,255,.42)');
      g.addColorStop(1, 'rgba(60,110,220,.22)');
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(150,200,255,.72)';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 0.28, 0, TAU);
      ctx.fillStyle = 'rgba(220,240,255,.55)';
      ctx.fill();
    }
    for (i = 0; i < sim.walls.length; i++) {
      var w = sim.walls[i];
      ctx.lineCap = 'round';
      ctx.lineWidth = 9;
      ctx.strokeStyle = 'rgba(80,120,220,.26)';
      ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(170,210,255,.66)';
      ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke();
      ctx.lineCap = 'butt';
    }
  }

  function drawAim(sim) {
    if (state.mode === 'stage' && state.movesLeft <= 0) return;
    if (state.ended) return;
    var x = state.aimX;
    var g = ctx.createLinearGradient(0, BM.DROP_Y, 0, BM.FLOOR);
    g.addColorStop(0, 'rgba(140,210,255,.30)');
    g.addColorStop(1, 'rgba(140,210,255,.03)');
    ctx.save();
    ctx.setLineDash([5, 9]);
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = g;
    ctx.beginPath();
    ctx.moveTo(x, BM.DROP_Y + 16);
    ctx.lineTo(x, BM.FLOOR - 6);
    ctx.stroke();
    ctx.restore();
    /* 조준 삼각형 */
    ctx.beginPath();
    ctx.moveTo(x - 5, BM.DROP_Y + 34);
    ctx.lineTo(x + 5, BM.DROP_Y + 34);
    ctx.lineTo(x, BM.DROP_Y + 42);
    ctx.closePath();
    ctx.fillStyle = 'rgba(140,210,255,.45)';
    ctx.fill();
  }

  function drawDropPreview(sim) {
    if (state.ended) return;
    var lvl = BM.nextLevel(sim);
    var r = BM.RADII[lvl];
    var x = BM.clamp(state.aimX, BM.WALL_L + r, BM.WALL_R - r);
    var alpha = (state.cool > 0 || (state.mode === 'stage' && state.movesLeft <= 0)) ? 0.32 : 0.95;
    drawBubble(x, BM.DROP_Y, r, lvl, alpha, 0, 0);
  }

  function drawBubble(x, y, r, lvl, alpha, pop, rot) {
    var c = BM.COLORS[lvl];
    var s = 1;
    if (pop > 0) s = 1 + Math.sin((pop / 0.26) * Math.PI) * 0.11;
    var rr = r * s;
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.shadowColor = c[1];
    ctx.shadowBlur = Math.max(5, rr * 0.45);
    var g = ctx.createRadialGradient(x - rr * 0.34, y - rr * 0.4, rr * 0.08, x, y, rr);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.16, c[0]);
    g.addColorStop(0.62, c[1]);
    g.addColorStop(1, c[2]);
    ctx.beginPath();
    ctx.arc(x, y, rr, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(1.1, rr * 0.055);
    ctx.strokeStyle = 'rgba(255,255,255,.5)';
    ctx.stroke();

    /* 회전 무늬 */
    if (r > 22) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot || 0);
      ctx.beginPath();
      ctx.arc(0, 0, rr * 0.74, -0.55, 0.55);
      ctx.strokeStyle = 'rgba(255,255,255,.22)';
      ctx.lineWidth = Math.max(1, rr * 0.05);
      ctx.stroke();
      ctx.restore();
    }
    /* 광택 */
    ctx.beginPath();
    ctx.ellipse(x - rr * 0.3, y - rr * 0.36, rr * 0.33, rr * 0.2, -0.6, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,.30)';
    ctx.fill();

    /* 숫자 */
    var label = String(BM.LEVELS[lvl]);
    var fs = rr * (label.length <= 2 ? 0.92 : (label.length === 3 ? 0.68 : 0.52));
    fs = Math.max(8, fs);
    ctx.font = '900 ' + fs.toFixed(1) + 'px system-ui,-apple-system,"Segoe UI",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, fs * 0.15);
    ctx.strokeStyle = 'rgba(6,16,32,.42)';
    ctx.strokeText(label, x, y + rr * 0.04);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x, y + rr * 0.04);
    ctx.restore();
  }

  function drawFx() {
    var i;
    for (i = 0; i < fx.rings.length; i++) {
      var r = fx.rings[i];
      var k = 1 - r.life / r.max;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * k, 0, TAU);
      ctx.lineWidth = 3 * (1 - k) + 0.5;
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = (1 - k) * 0.7;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (i = 0; i < fx.parts.length; i++) {
      var p = fx.parts[i];
      var a = Math.max(0, p.life / p.max);
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.6 + 0.4 * a), 0, TAU);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  /* ---------------------------------------------------------------
     스테이지 목록
  --------------------------------------------------------------- */
  function goalShort(goal) {
    return goal.map(function (g) { return BM.LEVELS[g.lvl] + (g.n > 1 ? '×' + g.n : ''); }).join('·');
  }

  function buildStages() {
    var grid = $('stage-grid');
    var frag = document.createDocumentFragment();
    var cleared = 0, i;
    for (i = 1; i <= 40; i++) if (store.stages[i]) cleared++;
    for (i = 1; i <= 40; i++) {
      var st = BM_STAGES[i - 1];
      var stars = store.stages[i] || 0;
      var unlocked = i === 1 || (store.stages[i - 1] || 0) > 0;
      var el = document.createElement('button');
      el.type = 'button';
      el.className = 'stage-cell' + (stars ? ' cleared' : '') + (unlocked ? '' : ' locked') +
        (!stars && unlocked ? ' next' : '');
      el.setAttribute('data-stage', String(i));
      el.setAttribute('aria-label', '스테이지 ' + i + ' ' + st.name + (unlocked ? '' : ' 잠김'));
      el.innerHTML = '<span class="no">' + i + '</span>' +
        '<span class="goal">' + goalShort(st.goal) + '</span>' +
        '<span class="stars">' + starStr(stars) + '</span>';
      frag.appendChild(el);
    }
    grid.innerHTML = '';
    grid.appendChild(frag);
    $('stage-cleared').textContent = cleared;
    $('home-stage-progress').textContent = cleared;
  }

  $('stage-grid').addEventListener('click', function (e) {
    var cell = e.target.closest('.stage-cell');
    if (!cell) return;
    var no = parseInt(cell.getAttribute('data-stage'), 10);
    if (cell.classList.contains('locked')) {
      flashToast('이전 스테이지를 먼저 클리어하세요');
      return;
    }
    SFX.tap();
    startStage(no);
  });

  /* ---------------------------------------------------------------
     입력
  --------------------------------------------------------------- */
  boardEl.addEventListener('pointerdown', function (e) {
    if (state.screen !== 'game' || !state.sim) return;
    if (state.paused || state.overlay || state.ended) return;
    state.aiming = true;
    state.aimX = clampAim(worldXFromEvent(e.clientX));
    if (boardEl.setPointerCapture) { try { boardEl.setPointerCapture(e.pointerId); } catch (err) {} }
    e.preventDefault();
  });
  boardEl.addEventListener('pointermove', function (e) {
    if (!state.aiming) return;
    state.aimX = clampAim(worldXFromEvent(e.clientX));
    e.preventDefault();
  });
  function endAim(e) {
    if (!state.aiming) return;
    state.aiming = false;
    if (state.screen === 'game' && state.sim) {
      state.aimX = clampAim(worldXFromEvent(e.clientX));
      doDrop(state.aimX);
    }
    if (e && e.preventDefault) e.preventDefault();
  }
  boardEl.addEventListener('pointerup', endAim);
  boardEl.addEventListener('pointercancel', function (e) {
    state.aiming = false;
    if (e && e.preventDefault) e.preventDefault();
  });

  $('btn-drop').addEventListener('click', function () { doDrop(state.aimX); });

  $('btn-classic').addEventListener('click', function () { SFX.tap(); startClassic(); });
  $('btn-stage').addEventListener('click', function () { SFX.tap(); show('stages'); });
  $('btn-back-home').addEventListener('click', function () { SFX.tap(); show('home'); });
  $('btn-help').addEventListener('click', function () { SFX.tap(); openHelp(); });
  $('btn-pause').addEventListener('click', function () { SFX.tap(); togglePause(); });
  $('btn-restart').addEventListener('click', function () { SFX.tap(); restartCurrent(); });
  $('btn-home').addEventListener('click', function () {
    SFX.tap();
    state.ended = true;
    state.paused = false;
    state.overlay = '';
    $('overlay').hidden = true;
    state.sim = null;
    saveStore();
    show('home');
  });

  function toggleSound() {
    store.sound = !store.sound;
    saveStore();
    updateSoundIcons();
    if (store.sound) SFX.tap();
  }
  function updateSoundIcons() {
    var icons = document.querySelectorAll('[data-sound-icon]');
    for (var i = 0; i < icons.length; i++) {
      icons[i].textContent = store.sound ? '🔊' : '🔇';
      var btn = icons[i].closest('.icon-btn');
      if (btn) btn.classList.toggle('off', !store.sound);
    }
  }
  $('btn-sound').addEventListener('click', toggleSound);
  $('btn-sound-home').addEventListener('click', toggleSound);

  document.addEventListener('keydown', function (e) {
    if (state.screen !== 'game' || !state.sim) return;
    if (e.key === 'ArrowLeft') { state.aimX = clampAim(state.aimX - 16); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { state.aimX = clampAim(state.aimX + 16); e.preventDefault(); }
    else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown') { doDrop(state.aimX); e.preventDefault(); }
    else if (e.key === 'Escape') { togglePause(); e.preventDefault(); }
    else if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') {
      if (state.undo && !state.overlay) {
        state.sim = state.undo.sim;
        state.movesLeft = state.undo.moves;
        state.undo = null;
        updateHud(true);
        flashToast('한 수 되돌렸어요');
        e.preventDefault();
      }
    }
  });

  window.addEventListener('resize', function () { resize(); });
  if (window.ResizeObserver) {
    try { new ResizeObserver(function () { resize(); }).observe(boardEl); } catch (e) {}
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && state.screen === 'game' && !state.ended && !state.overlay) togglePause();
  });

  /* ---------------------------------------------------------------
     자동 검증용 훅 (게임 동작에는 영향 없음)
  --------------------------------------------------------------- */
  window.BOUNCY_TEST = {
    version: BM.VERSION,
    stages: function () { return BM_STAGES; },
    layout: function () {
      return {
        docW: document.documentElement.scrollWidth,
        docH: document.documentElement.scrollHeight,
        winW: window.innerWidth,
        winH: window.innerHeight,
        bodyW: document.body.scrollWidth,
        bodyH: document.body.scrollHeight,
        cvW: cv.clientWidth, cvH: cv.clientHeight,
        scale: view.scale, ox: view.ox, oy: view.oy,
        boardW: boardEl.clientWidth, boardH: boardEl.clientHeight
      };
    },
    state: function () {
      var sim = state.sim;
      return {
        screen: state.screen, mode: state.mode, stage: state.stage,
        overlay: state.overlay, paused: state.paused, ended: state.ended,
        score: sim ? sim.score : 0,
        bubbles: sim ? sim.bubbles.length : 0,
        maxLevel: sim ? sim.maxLevel : 0,
        movesLeft: state.movesLeft,
        settled: sim ? sim.settleT > 0.2 : false,
        over: sim ? sim.over : false,
        aimX: state.aimX,
        next: sim ? BM.nextLevel(sim) : 0,
        goal: sim ? BM.goalProgress(sim, sim.goal) : []
      };
    },
    sim: function () { return state.sim; },
    startClassic: function (seed) {
      startClassic();
      if (seed != null) {
        state.sim = BM.newSim({ mode: 'classic', pool: BM.CLASSIC_POOL, seqLen: 600, seed: seed });
      }
      return true;
    },
    startStage: function (no) { startStage(no); return true; },
    aim: function (wx) { state.aimX = clampAim(wx); return state.aimX; },
    dropAt: function (wx) { state.aimX = clampAim(wx); state.cool = 0; return doDrop(state.aimX); },
    toScreen: function (wx, wy) {
      var r = cv.getBoundingClientRect();
      return {
        x: r.left + view.ox + wx * view.scale,
        y: r.top + view.oy + wy * view.scale
      };
    },
    replay: function (no, xs) {
      var st = null, i;
      for (i = 0; i < BM_STAGES.length; i++) if (BM_STAGES[i].no === no) st = BM_STAGES[i];
      if (!st) return { error: 'no such stage' };
      var sim = BM.newSim({
        mode: 'stage', stage: no, seed: st.seed, pool: st.pool,
        goal: st.goal, bumpers: st.bumpers, walls: st.walls, seqLen: 400
      });
      var used = 0;
      for (i = 0; i < xs.length && used < st.moves; i++) {
        if (BM.goalDone(sim, st.goal) || sim.over) break;
        BM.drop(sim, xs[i]);
        used++;
        BM.runUntilSettled(sim, 7);
      }
      var prog = BM.goalProgress(sim, st.goal);
      return {
        cleared: !sim.over && BM.goalDone(sim, st.goal),
        over: sim.over, drops: sim.drops, score: sim.score, maxLevel: sim.maxLevel,
        progress: prog, topY: BM.topY(sim), moves: st.moves
      };
    },
    forceDanger: function () {
      var sim = state.sim;
      if (!sim) return false;
      sim.bubbles.push({ id: 99999, lvl: 4, x: BM.W / 2, y: BM.DANGER_Y - 6, vx: 0, vy: 0, r: 40, rot: 0, vrot: 0, age: 3, pop: 0, dead: false });
      sim.dangerT = BM.DANGER_GRACE - 0.05;
      return true;
    }
  };

  /* ---------------------------------------------------------------
     부트
  --------------------------------------------------------------- */
  updateSoundIcons();
  buildStages();
  show('home');
  resize();
  requestAnimationFrame(frame);
})();
