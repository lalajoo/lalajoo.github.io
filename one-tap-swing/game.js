/* ONE-TAP SWING — game.js
   렌더링 · 입력 · 화면 흐름 · 사운드. 외부 라이브러리 없음. */
(function () {
  'use strict';

  var C = window.SwingCore;
  var T = C.TUNING;
  var DT = T.DT;
  var STAGES = window.SWING_STAGES || [];

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d', { alpha: false });
  var DPR = 1, VW = 390, VH = 844;

  // ---------------------------------------------------------------- 저장
  var store = {
    get: function (k, d) {
      try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); }
      catch (e) { return d; }
    },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  var best = store.get('ots.best', 0) | 0;
  var cleared = store.get('ots.cleared', {});     // { "12": 3 }
  var muted = !!store.get('ots.muted', false);

  // ---------------------------------------------------------------- 사운드
  var audio = {
    ac: null,
    init: function () {
      if (this.ac) return;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ac = new AC(); } catch (e) { this.ac = null; }
    },
    resume: function () {
      this.init();
      if (this.ac && this.ac.state === 'suspended') { this.ac.resume().catch(function () {}); }
    },
    tone: function (freq, dur, type, gain, slideTo) {
      if (muted || !this.ac) return;
      var ac = this.ac, t0 = ac.currentTime;
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain || 0.14, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    },
    noise: function (dur, gain, from, to) {
      if (muted || !this.ac) return;
      var ac = this.ac, t0 = ac.currentTime;
      var n = Math.floor(ac.sampleRate * dur);
      var buf = ac.createBuffer(1, n, ac.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      var src = ac.createBufferSource(); src.buffer = buf;
      var bp = ac.createBiquadFilter(); bp.type = 'bandpass';
      bp.frequency.setValueAtTime(from || 700, t0);
      bp.frequency.exponentialRampToValueAtTime(to || 2200, t0 + dur);
      bp.Q.value = 1.1;
      var g = ac.createGain();
      g.gain.setValueAtTime(gain || 0.1, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(bp); bp.connect(g); g.connect(ac.destination);
      src.start(t0);
    },
    attach: function () { this.tone(520, 0.09, 'triangle', 0.10, 760); },
    release: function () { this.noise(0.16, 0.07, 500, 1800); },
    perfect: function () {
      this.tone(880, 0.1, 'square', 0.09, 1180);
      var self = this;
      setTimeout(function () { self.tone(1320, 0.12, 'triangle', 0.08, 1560); }, 70);
    },
    pick: function () { this.tone(1320, 0.07, 'sine', 0.07, 1760); },
    die: function () { this.tone(220, 0.34, 'sawtooth', 0.10, 70); },
    clear: function () {
      var self = this, notes = [523, 659, 784, 1046];
      notes.forEach(function (f, i) {
        setTimeout(function () { self.tone(f, 0.26, 'triangle', 0.09); }, i * 90);
      });
    }
  };

  // ---------------------------------------------------------------- 상태
  var state = 'home';
  var world = null;
  var mode = 'endless';
  var stageNo = 0;
  var acc = 0, last = performance.now();
  var cam = { x: 0, y: 0, sx: 0, sy: 0 };
  var shakeAmt = 0;
  var flash = 0;
  var timeNow = 0;
  var modalTimer = 0;

  var trail = [];
  var parts = [];
  var texts = [];
  var rings = [];
  var stars = [];

  function makeStars() {
    stars = [];
    for (var i = 0; i < 90; i++) {
      stars.push({
        x: Math.random(), y: Math.random(),
        z: 0.25 + Math.random() * 0.75,
        r: 0.6 + Math.random() * 1.6,
        p: Math.random() * Math.PI * 2
      });
    }
  }
  makeStars();

  // ---------------------------------------------------------------- DOM
  var el = {
    hud: document.getElementById('hud'),
    label: document.getElementById('hud-label'),
    sub: document.getElementById('hud-sub'),
    score: document.getElementById('hud-score'),
    best: document.getElementById('hud-best'),
    combo: document.getElementById('combo'),
    home: document.getElementById('home'),
    homeBest: document.getElementById('home-best'),
    homeStars: document.getElementById('home-stars'),
    stages: document.getElementById('stages'),
    stageGrid: document.getElementById('stage-grid'),
    stageStars: document.getElementById('stage-stars'),
    modal: document.getElementById('modal'),
    kicker: document.getElementById('modal-kicker'),
    title: document.getElementById('modal-title'),
    desc: document.getElementById('modal-desc'),
    modalStars: document.getElementById('modal-stars'),
    stats: document.getElementById('modal-stats'),
    buttons: document.getElementById('modal-buttons'),
    pause: document.getElementById('btn-pause'),
    sound: document.getElementById('btn-sound'),
    rotate: document.getElementById('rotate')
  };

  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function totalStars() {
    var s = 0;
    for (var k in cleared) s += cleared[k] | 0;
    return s;
  }

  function refreshHome() {
    el.homeBest.textContent = fmt(best);
    var st = totalStars();
    el.homeStars.innerHTML = '별 <b>' + st + '</b>/120';
    el.stageStars.textContent = st;
    el.sound.classList.toggle('off', muted);
  }

  function buildStageGrid() {
    el.stageGrid.innerHTML = '';
    for (var i = 0; i < STAGES.length; i++) {
      var no = i + 1;
      var got = cleared[no] | 0;
      var b = document.createElement('button');
      b.className = 'stage-cell' + (got ? ' cleared' : '') + (no % 10 === 0 ? ' boss' : '');
      b.setAttribute('data-stage', String(no));
      b.setAttribute('aria-label', no + ' 스테이지');
      var s = '';
      for (var k = 0; k < 3; k++) s += (k < got ? '★' : '☆');
      b.innerHTML = '<span class="st-no">' + no + '</span><span class="st-stars">' + s + '</span>';
      (function (n) {
        b.addEventListener('click', function (ev) { ev.stopPropagation(); startStage(n); });
      })(no);
      el.stageGrid.appendChild(b);
    }
  }

  // ---------------------------------------------------------------- 흐름
  function showModal(kicker, title, desc, buttons, opts) {
    opts = opts || {};
    el.kicker.textContent = kicker || '';
    el.title.textContent = title || '';
    el.desc.textContent = desc || '';
    el.modalStars.innerHTML = '';
    if (opts.stars !== undefined) {
      for (var i = 0; i < 3; i++) {
        var sp = document.createElement('span');
        sp.textContent = '★';
        if (i < opts.stars) sp.className = 'on';
        el.modalStars.appendChild(sp);
      }
    }
    el.stats.innerHTML = '';
    if (opts.stats) {
      opts.stats.forEach(function (st) {
        var d = document.createElement('div');
        d.innerHTML = st[0] + '<b>' + st[1] + '</b>';
        el.stats.appendChild(d);
      });
    }
    el.buttons.innerHTML = '';
    (buttons || []).forEach(function (b) {
      var btn = document.createElement('button');
      btn.textContent = b.label;
      if (b.cls) btn.className = b.cls;
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        audio.resume();
        b.fn();
      });
      el.buttons.appendChild(btn);
    });
    el.modal.classList.remove('hidden');
  }
  function hideModal() { el.modal.classList.add('hidden'); }

  function setHud(on) { el.hud.classList.toggle('on', !!on); }

  function resetVisuals() {
    trail = []; parts = []; texts = []; rings = [];
    shakeAmt = 0; flash = 0; acc = 0;
  }

  function snapCam() {
    if (!world) return;
    cam.x = world.x + 60; cam.y = world.y - 30;
  }

  function startStage(no) {
    if (!STAGES.length) return;
    no = clamp(no | 0, 1, STAGES.length);
    stageNo = no;
    mode = 'stage';
    world = new C.World({ mode: 'stage', stage: STAGES[no - 1] });
    resetVisuals(); snapCam();
    el.home.classList.add('hidden');
    el.stages.classList.add('hidden');
    setHud(true);
    el.label.textContent = 'STAGE ' + (no < 10 ? '0' + no : no);
    el.sub.textContent = STAGES[no - 1].name;
    state = 'ready';
    showModal('STAGE ' + no, STAGES[no - 1].name,
      '탭하여 줄을 걸고, 다시 탭하여 날아가세요.\n금빛 구간에서 놓으면 PERFECT!',
      [
        { label: '스윙 시작', cls: 'primary', fn: beginPlay },
        { label: '스테이지 목록', cls: 'ghost', fn: openStages }
      ]);
  }

  function startEndless() {
    mode = 'endless';
    stageNo = 0;
    world = new C.World({ mode: 'endless' });
    resetVisuals(); snapCam();
    el.home.classList.add('hidden');
    el.stages.classList.add('hidden');
    setHud(true);
    el.label.textContent = '무한 스윙';
    el.sub.textContent = '앵커 0개';
    state = 'ready';
    showModal('ENDLESS', '무한 스윙', '끝없이 이어지는 네온 항로.\n떨어지면 끝 — 어디까지 갈 수 있나요?',
      [
        { label: '스윙 시작', cls: 'primary', fn: beginPlay },
        { label: '홈으로', cls: 'ghost', fn: goHome }
      ]);
  }

  function beginPlay() {
    audio.resume();
    hideModal();
    state = 'play';
    acc = 0;
  }

  function goHome() {
    state = 'home';
    world = null;
    hideModal();
    setHud(false);
    el.home.classList.remove('hidden');
    el.stages.classList.add('hidden');
    refreshHome();
  }

  function openStages() {
    state = 'stages';
    hideModal();
    setHud(false);
    el.home.classList.add('hidden');
    el.stages.classList.remove('hidden');
    buildStageGrid();
    refreshHome();
  }

  function pauseGame() {
    if (state !== 'play') return;
    state = 'paused';
    showModal('PAUSE', '일시정지', '잠깐 숨을 고르세요.',
      [
        { label: '계속하기', cls: 'primary', fn: function () { hideModal(); state = 'play'; acc = 0; } },
        { label: '다시 시작', cls: '', fn: function () { if (mode === 'stage') startStage(stageNo); else startEndless(); } },
        { label: '홈으로', cls: 'ghost', fn: goHome }
      ]);
  }

  function stageStarsFor(w) {
    var total = w.anchors.length || 1;
    var ratio = w.perfects / total;
    var s = 1;
    if (ratio >= 0.5) s = 2;
    if (ratio >= 0.85) s = 3;
    return s;
  }

  function onClear() {
    state = 'clear';
    audio.clear();
    var st = stageStarsFor(world);
    var prev = cleared[stageNo] | 0;
    if (st > prev) { cleared[stageNo] = st; store.set('ots.cleared', cleared); }
    var isLast = stageNo >= STAGES.length;
    if (mode === 'stage') {
      modalTimer = 0.55;
      setTimeout(function () {
        if (state !== 'clear') return;
        showModal('STAGE CLEAR', isLast ? '모든 스테이지 클리어!' : '스테이지 클리어',
          isLast ? '40개 항로를 모두 통과했습니다. 당신은 원탭 마스터!' : '완벽한 스윙이었습니다.',
          [
            { label: isLast ? '무한 스윙 도전' : '다음 스테이지', cls: 'primary',
              fn: function () { if (isLast) startEndless(); else startStage(stageNo + 1); } },
            { label: '다시 하기', cls: '', fn: function () { startStage(stageNo); } },
            { label: '스테이지 목록', cls: 'ghost', fn: openStages }
          ],
          { stars: st, stats: [['점수', fmt(world.score)], ['PERFECT', world.perfects + '/' + world.anchors.length]] });
      }, 600);
    }
    refreshHome();
  }

  function onDead() {
    state = 'dead';
    audio.die();
    shakeAmt = 12; flash = 0.5;
    for (var i = 0; i < 22; i++) {
      spawnPart(world.x, world.y, (Math.random() - 0.5) * 260, (Math.random() - 0.7) * 260, '#ff5468', 3);
    }
    var score = mode === 'endless' ? world.score : 0;
    if (mode === 'endless' && score > best) { best = score; store.set('ots.best', best); }
    setTimeout(function () {
      if (state !== 'dead') return;
      if (mode === 'stage') {
        showModal('MISS', world.deadReason === 'hazard' ? '장애물에 부딪혔습니다' : '추락했습니다',
          '앵커에 줄이 닿지 않았어요. 조금 더 가까울 때 탭해 보세요.',
          [
            { label: '다시 도전', cls: 'primary', fn: function () { startStage(stageNo); } },
            { label: '스테이지 목록', cls: 'ghost', fn: openStages }
          ],
          { stats: [['PERFECT', world.perfects + '/' + world.anchors.length]] });
      } else {
        var isBest = score >= best && score > 0;
        showModal(isBest ? 'NEW BEST' : 'GAME OVER', isBest ? '신기록!' : '여기까지!',
          '앵커 ' + world.hops + '개를 통과했습니다.',
          [
            { label: '다시 도전', cls: 'primary', fn: startEndless },
            { label: '홈으로', cls: 'ghost', fn: goHome }
          ],
          { stats: [['점수', fmt(score)], ['앵커', world.hops], ['최고', fmt(best)]] });
      }
      refreshHome();
    }, 700);
  }

  function checkEnd() {
    if (!world) return;
    if (world.phase === 'clear' && state === 'play') onClear();
    else if (world.phase === 'dead' && state === 'play') onDead();
  }

  // ---------------------------------------------------------------- 시각효과
  function spawnPart(x, y, vx, vy, color, size) {
    parts.push({ x: x, y: y, vx: vx, vy: vy, life: 0.55 + Math.random() * 0.5,
      max: 1.05, color: color, size: size || 2.6 });
  }
  function spawnRing(x, y, color, maxR, life) {
    rings.push({ x: x, y: y, r: 6, maxR: maxR || 90, life: life || 0.45, max: life || 0.45, color: color });
  }
  function spawnText(x, y, txt, color, size) {
    texts.push({ x: x, y: y, txt: txt, color: color, size: size || 16, life: 0.9, max: 0.9 });
  }

  function combo(text) {
    el.combo.textContent = text;
    el.combo.classList.remove('pop');
    void el.combo.offsetWidth;
    el.combo.classList.add('pop');
  }

  function handleWorldEvents() {
    var ev = world.events;
    if (!ev.length) return;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e === 'attach') {
        audio.attach();
        var p = C.anchorPos(world.anchors[world.attached], world.t);
        spawnRing(p[0], p[1], 'rgba(86,247,255,.75)', 52, 0.34);
      } else if (e === 'release') {
        audio.release();
        for (var k = 0; k < 9; k++) {
          spawnPart(world.x, world.y, (Math.random() - 0.5) * 180, (Math.random() - 0.5) * 180, '#56f7ff', 2.4);
        }
      } else if (e === 'perfect') {
        audio.perfect();
        shakeAmt = Math.max(shakeAmt, 5);
        var n = world.combo;
        combo('PERFECT' + (n > 1 ? ' ×' + n : '!'));
        spawnRing(world.x, world.y, 'rgba(255,209,102,.9)', 110, 0.5);
        for (var j = 0; j < 16; j++) {
          var a = Math.random() * Math.PI * 2, sp = 90 + Math.random() * 240;
          spawnPart(world.x, world.y, Math.cos(a) * sp, Math.sin(a) * sp, '#ffd166', 2.8);
        }
        spawnText(world.x, world.y - 34, '+' + (25 * Math.min(n, 9)), '#ffd166', 15);
      } else if (e === 'pick') {
        audio.pick();
        spawnRing(world.x, world.y, 'rgba(255,209,102,.6)', 40, 0.3);
      } else if (e === 'miss') {
        spawnText(world.x, world.y - 28, 'MISS', '#ff8fa0', 13);
      }
    }
    ev.length = 0;
  }

  // ---------------------------------------------------------------- 입력
  function doTap() {
    if (state === 'ready') { beginPlay(); return; }
    if (state !== 'play' || !world) return;
    if (world.phase !== 'free' && world.phase !== 'swing') return;
    world.tap();
    handleWorldEvents();
  }

  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    audio.resume();
    doTap();
  }, { passive: false });

  window.addEventListener('keydown', function (e) {
    if (e.code === 'Space' || e.code === 'Enter' || e.key === ' ') {
      if (state === 'play' || state === 'ready') { e.preventDefault(); audio.resume(); doTap(); }
      else if (state === 'paused') { /* modal handles */ }
    } else if (e.code === 'Escape') {
      if (state === 'play') pauseGame();
    }
  });

  el.pause.addEventListener('click', function (e) { e.stopPropagation(); pauseGame(); });
  el.sound.addEventListener('click', function (e) {
    e.stopPropagation();
    muted = !muted; store.set('ots.muted', muted);
    el.sound.classList.toggle('off', muted);
    if (!muted) { audio.resume(); audio.tone(880, 0.08, 'triangle', 0.08, 1200); }
  });

  document.getElementById('btn-endless').addEventListener('click', function () { audio.resume(); startEndless(); });
  document.getElementById('btn-stages').addEventListener('click', function () { audio.resume(); openStages(); });
  document.getElementById('btn-back').addEventListener('click', goHome);

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && state === 'play') pauseGame();
  });

  window.addEventListener('resize', resize);

  // ---------------------------------------------------------------- 렌더
  function resize() {
    DPR = Math.min(2.5, window.devicePixelRatio || 1);
    VW = window.innerWidth;
    VH = window.innerHeight;
    canvas.width = Math.round(VW * DPR);
    canvas.height = Math.round(VH * DPR);
    canvas.style.width = VW + 'px';
    canvas.style.height = VH + 'px';
    el.rotate.classList.toggle('hidden', VH >= 420);
  }

  function scaleFactor() {
    return clamp(Math.min(VW / 390, VH / 780), 0.66, 1.55);
  }

  function bgGradient() {
    var g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#050912');
    g.addColorStop(0.45, '#0a1730');
    g.addColorStop(1, '#04070f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VW, VH);

    var glow = ctx.createRadialGradient(VW * 0.5, VH * 0.12, 10, VW * 0.5, VH * 0.12, VH * 0.7);
    glow.addColorStop(0, 'rgba(86,247,255,.10)');
    glow.addColorStop(0.55, 'rgba(60,90,220,.06)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, VW, VH);
  }

  function drawStars(t, parallax) {
    var px = parallax ? cam.x * 0.03 : 0;
    var py = parallax ? cam.y * 0.03 : 0;
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var x = ((s.x * VW - px * s.z) % VW + VW) % VW;
      var y = ((s.y * VH - py * s.z) % VH + VH) % VH;
      var a = 0.25 + 0.55 * s.z * (0.65 + 0.35 * Math.sin(t * 1.6 + s.p));
      ctx.globalAlpha = a;
      ctx.fillStyle = s.z > 0.72 ? '#bfe9ff' : '#6f8db8';
      ctx.beginPath();
      ctx.arc(x, y, s.r * s.z, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawHomeArt(t) {
    var s = scaleFactor();
    var cx = VW / 2, cy = VH * 0.33;
    ctx.save();
    ctx.translate(cx, cy);
    for (var i = 0; i < 3; i++) {
      var r = (58 + i * 46) * s * 0.9;
      var ph = t * (0.5 + i * 0.18) + i * 1.9;
      ctx.globalAlpha = 0.20 - i * 0.04;
      ctx.strokeStyle = ['#56f7ff', '#8b7bff', '#ff4fd8'][i];
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      var ang = ph % (Math.PI * 2);
      var dx = Math.cos(ang) * r, dy = Math.sin(ang) * r;
      ctx.globalAlpha = 0.85 - i * 0.2;
      ctx.fillStyle = ['#56f7ff', '#8b7bff', '#ff4fd8'][i];
      ctx.beginPath();
      ctx.arc(dx, dy, 4.2 - i * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.9;
    var pg = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
    pg.addColorStop(0, '#ffffff');
    pg.addColorStop(0.35, '#9ef7ff');
    pg.addColorStop(1, 'rgba(86,247,255,0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function worldPos(a) { return C.anchorPos(a, world.t); }

  function drawHazards() {
    for (var i = 0; i < world.hazards.length; i++) {
      var h = world.hazards[i];
      if (h.kind === 'spike') {
        var pulse = 0.75 + 0.25 * Math.sin(world.t * 4 + i);
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.rotate(world.t * 0.6 + i);
        ctx.strokeStyle = 'rgba(255,84,104,' + (0.55 * pulse + 0.35) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        var spikes = 9, R = h.r || 16;
        for (var k = 0; k < spikes * 2; k++) {
          var ang = (k / (spikes * 2)) * Math.PI * 2;
          var rr = k % 2 === 0 ? R + 7 : R - 3;
          var px = Math.cos(ang) * rr, py = Math.sin(ang) * rr;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,84,104,' + (0.10 * pulse + 0.05) + ')';
        ctx.fill();
        ctx.restore();
      } else {
        var on = 0.6 + 0.4 * Math.sin(world.t * 6 + i * 1.7);
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(255,84,104,' + (0.35 + 0.4 * on) + ')';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(h.x1, h.y1); ctx.lineTo(h.x2, h.y2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,220,225,' + (0.55 + 0.35 * on) + ')';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(h.x1, h.y1); ctx.lineTo(h.x2, h.y2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawPicks() {
    for (var i = 0; i < world.picks.length; i++) {
      var p = world.picks[i];
      if (p.taken) continue;
      var bob = Math.sin(world.t * 2.4 + i) * 3;
      ctx.save();
      ctx.translate(p.x, p.y + bob);
      ctx.rotate(world.t * 1.4 + i);
      if (p.kind === 'star') {
        ctx.fillStyle = 'rgba(255,209,102,.95)';
        ctx.strokeStyle = 'rgba(255,240,190,.9)';
        ctx.lineWidth = 1.2;
        var R = 9, r2 = 4;
        ctx.beginPath();
        for (var k = 0; k < 10; k++) {
          var ang = -Math.PI / 2 + k * Math.PI / 5;
          var rr = k % 2 === 0 ? R : r2;
          var x = Math.cos(ang) * rr, y = Math.sin(ang) * rr;
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(90,220,255,.9)';
        ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(220,250,255,.85)';
        ctx.lineWidth = 1.2; ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawGoal() {
    if (!world.goal) return;
    var g = world.goal;
    var pulse = 0.5 + 0.5 * Math.sin(world.t * 3);
    ctx.save();
    ctx.translate(g.x, g.y);
    var grd = ctx.createRadialGradient(0, 0, 4, 0, 0, T.GOAL_R + 18);
    grd.addColorStop(0, 'rgba(120,255,220,.42)');
    grd.addColorStop(0.6, 'rgba(86,247,255,.16)');
    grd.addColorStop(1, 'rgba(86,247,255,0)');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(0, 0, T.GOAL_R + 18, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(150,255,230,' + (0.55 + 0.35 * pulse) + ')';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, 0, T.GOAL_R, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.5)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, T.GOAL_R - 9 - pulse * 3, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(200,255,245,.9)';
    ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function anchorColor(a) {
    if (a.type === 'moving') return '#8b7bff';
    if (a.type === 'fragile') return '#ffa45c';
    return '#56f7ff';
  }

  function drawAnchors() {
    var nextIdx = world.phase === 'free' ? world.attachable() : -1;
    for (var i = 0; i < world.anchors.length; i++) {
      var a = world.anchors[i];
      var p = worldPos(a);
      var col = anchorColor(a);
      var isNext = (i === nextIdx);
      var isCur = (i === world.attached);
      var used = a.used;
      var R = 15;

      if (isNext && !used) {
        ctx.globalAlpha = 0.22 + 0.12 * Math.sin(timeNow * 6);
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(p[0], p[1], R + 12, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.save();
      ctx.translate(p[0], p[1]);
      if (isCur) {
        // 스윗 스팟 아크
        ctx.strokeStyle = 'rgba(255,209,102,.95)';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.arc(0, 0, R + 6, T.PERFECT_A0 * Math.PI / 180, T.PERFECT_A1 * Math.PI / 180);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,209,102,.22)';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(0, 0, R + 6, T.PERFECT_A0 * Math.PI / 180, T.PERFECT_A1 * Math.PI / 180);
        ctx.stroke();
      }
      ctx.globalAlpha = used ? 0.32 : 1;
      ctx.strokeStyle = col;
      ctx.lineWidth = a.type === 'fragile' ? 2 : 3;
      if (a.type === 'fragile') ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = used ? 'rgba(255,255,255,.08)' : 'rgba(10,24,40,.55)';
      ctx.beginPath(); ctx.arc(0, 0, R - 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(0, 0, a.type === 'moving' ? 4.6 : 3.6, 0, Math.PI * 2); ctx.fill();
      if (a.type === 'fragile' && !used) {
        ctx.strokeStyle = 'rgba(255,255,255,.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-5, -6); ctx.lineTo(1, -1); ctx.lineTo(-2, 4); ctx.lineTo(5, 8);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }

  function playerScreen() {
    var s = scaleFactor();
    return { x: (world.x - cam.x) * s + VW / 2, y: (world.y - cam.y) * s + VH / 2 };
  }

  function drawTrail() {
    if (trail.length < 2) return;
    for (var i = 1; i < trail.length; i++) {
      var a = i / trail.length;
      ctx.strokeStyle = 'rgba(86,247,255,' + (0.20 * a) + ')';
      ctx.lineWidth = 1 + 3.4 * a;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    }
  }

  function drawRope() {
    if (world.phase !== 'swing' || world.attached < 0) return;
    var p = worldPos(world.anchors[world.attached]);
    ctx.strokeStyle = 'rgba(200,245,255,.85)';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(world.x, world.y); ctx.lineTo(p[0], p[1]); ctx.stroke();
    ctx.strokeStyle = 'rgba(86,247,255,.22)';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(world.x, world.y); ctx.lineTo(p[0], p[1]); ctx.stroke();
  }

  function drawAim() {
    if (world.phase === 'free' && state === 'play') {
      var ni = world.attachable();
      if (ni >= 0) {
        var np = worldPos(world.anchors[ni]);
        ctx.setLineDash([3, 9]);
        ctx.strokeStyle = 'rgba(120,235,255,.16)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(world.x, world.y);
        ctx.lineTo(np[0], np[1]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    if (world.phase === 'swing') {
      var ux = Math.sin(world.theta), uy = -Math.cos(world.theta);
      var sweet = world.inSweet();
      var len = 62;
      ctx.strokeStyle = sweet ? 'rgba(255,209,102,.95)' : 'rgba(86,247,255,.55)';
      ctx.lineWidth = sweet ? 3.4 : 2;
      ctx.beginPath();
      ctx.moveTo(world.x, world.y);
      ctx.lineTo(world.x + ux * len, world.y + uy * len);
      ctx.stroke();
      ctx.fillStyle = sweet ? 'rgba(255,209,102,.95)' : 'rgba(86,247,255,.55)';
      ctx.beginPath();
      ctx.arc(world.x + ux * len, world.y + uy * len, sweet ? 4.4 : 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (world.phase === 'free' && state === 'play') {
      var x = world.x, y = world.y, vx = world.vx, vy = world.vy;
      ctx.setLineDash([5, 7]);
      ctx.strokeStyle = 'rgba(150,220,255,.30)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (var i = 0; i < 16; i++) {
        vy += T.G * 0.045;
        x += vx * 0.045;
        y += vy * 0.045;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawPlayer() {
    var r = T.PLAYER_R;
    var pulse = 0.6 + 0.4 * Math.sin(timeNow * 5);
    var g = ctx.createRadialGradient(world.x, world.y, 1, world.x, world.y, r * 3.2);
    g.addColorStop(0, 'rgba(255,255,255,.98)');
    g.addColorStop(0.25, 'rgba(160,250,255,.9)');
    g.addColorStop(0.55, 'rgba(86,247,255,.42)');
    g.addColorStop(1, 'rgba(86,247,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(world.x, world.y, r * 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#eafcff';
    ctx.beginPath(); ctx.arc(world.x, world.y, r * 0.62, 0, Math.PI * 2); ctx.fill();
    if (world.phase === 'free' && world.canAttach()) {
      ctx.strokeStyle = 'rgba(86,247,255,' + (0.25 + 0.2 * pulse) + ')';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(world.x, world.y, r + 8 + pulse * 5, 0, Math.PI * 2); ctx.stroke();
    }
  }

  function drawParts(dt) {
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.97; p.vy *= 0.97; p.vy += 260 * dt;
      var a = Math.max(0, p.life / p.max);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + a * 0.8), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (var k = rings.length - 1; k >= 0; k--) {
      var r = rings[k];
      r.life -= dt;
      if (r.life <= 0) { rings.splice(k, 1); continue; }
      var t = 1 - r.life / r.max;
      ctx.globalAlpha = (1 - t) * 0.8;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.4 * (1 - t) + 0.6;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r + (r.maxR - r.r) * t, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawTexts(dt) {
    for (var i = texts.length - 1; i >= 0; i--) {
      var t = texts[i];
      t.life -= dt;
      if (t.life <= 0) { texts.splice(i, 1); continue; }
      var a = Math.min(1, t.life / t.max * 1.6);
      ctx.globalAlpha = a;
      ctx.fillStyle = t.color;
      ctx.font = '900 ' + t.size + 'px -apple-system,"Apple SD Gothic Neo",system-ui,sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t.txt, t.x, t.y - (1 - t.life / t.max) * 26);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  function nextTargetIndex() {
    if (!world) return -1;
    if (world.phase === 'free') return world.attachable();
    if (world.phase === 'swing' && world.attached >= 0) {
      var j = world.attached + 1;
      if (j < world.anchors.length) return j;
    }
    return -1;
  }

  function drawOffscreenCue() {
    var idx = nextTargetIndex();
    if (idx < 0) return;
    var p = worldPos(world.anchors[idx]);
    var s = scaleFactor();
    var sx = (p[0] - cam.x) * s + VW / 2;
    var sy = (p[1] - cam.y) * s + VH / 2;
    var m = 46;
    if (sx > m && sx < VW - m && sy > m + 40 && sy < VH - m) return;
    var cx = VW / 2, cy = VH / 2;
    var dx = sx - cx, dy = sy - cy;
    var ang = Math.atan2(dy, dx);
    var rx = (VW / 2 - m), ry = (VH / 2 - m - 20);
    var k = Math.min(Math.abs(rx / (Math.cos(ang) || 1e-6)), Math.abs(ry / (Math.sin(ang) || 1e-6)));
    var ex = cx + Math.cos(ang) * k, ey = cy + Math.sin(ang) * k;
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(ang);
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = world.anchors[idx].type === 'moving' ? '#8b7bff' : '#56f7ff';
    ctx.beginPath();
    ctx.moveTo(12, 0); ctx.lineTo(-6, -8); ctx.lineTo(-2, 0); ctx.lineTo(-6, 8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function render(dt) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    bgGradient();
    drawStars(timeNow, state !== 'home');

    if (state === 'home' || state === 'stages') {
      drawStars(timeNow + 10, false);
      drawHomeArt(timeNow);
      return;
    }
    if (!world) return;

    var s = scaleFactor();
    var shx = shakeAmt ? (Math.random() - 0.5) * shakeAmt : 0;
    var shy = shakeAmt ? (Math.random() - 0.5) * shakeAmt : 0;

    ctx.setTransform(DPR * s, 0, 0, DPR * s,
      DPR * (VW / 2 - cam.x * s + shx), DPR * (VH / 2 - cam.y * s + shy));

    drawGoal();
    drawHazards();
    drawPicks();
    drawAnchors();
    drawAim();
    drawTrail();
    drawRope();
    drawParts(dt);
    drawPlayer();
    drawTexts(dt);

    // 비네트 + 플래시
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    drawOffscreenCue();
    if (flash > 0) {
      ctx.fillStyle = 'rgba(255,90,120,' + (flash * 0.35) + ')';
      ctx.fillRect(0, 0, VW, VH);
    }
    var vg = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.35, VW / 2, VH / 2, Math.max(VW, VH) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, VW, VH);
  }

  // ---------------------------------------------------------------- 루프
  function updateCamera(dt) {
    if (!world) return;
    var lead = clamp(world.vx * 0.26, -100, 170);
    var tx = world.x + lead;
    var ty = world.y - 26;
    var kx = 1 - Math.pow(0.0016, dt);
    var ky = 1 - Math.pow(0.0032, dt);
    cam.x += (tx - cam.x) * kx;
    cam.y += (ty - cam.y) * ky;
  }

  function updateHud() {
    if (!world) return;
    el.score.textContent = fmt(world.score);
    el.best.textContent = fmt(best);
    if (mode === 'stage') {
      el.sub.textContent = STAGES[stageNo - 1].name + ' · ' + world.hops + '/' + world.anchors.length;
    } else {
      el.sub.textContent = '앵커 ' + world.hops + '개';
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.08, (now - last) / 1000);
    last = now;
    timeNow += dt;

    if (state === 'play' && world) {
      acc += dt;
      var steps = 0;
      while (acc >= DT && steps < 8) {
        world.step(DT);
        acc -= DT;
        steps++;
        handleWorldEvents();
        if (world.phase === 'clear' || world.phase === 'dead') break;
      }
      if (steps >= 8) acc = 0;
      if (world.phase === 'free' || world.phase === 'swing') {
        trail.push({ x: world.x, y: world.y });
        if (trail.length > 16) trail.shift();
      }
      checkEnd();
    } else if (state === 'ready' || state === 'paused') {
      if (world && world.phase === 'free') {
        trail.push({ x: world.x, y: world.y });
        if (trail.length > 16) trail.shift();
      }
    }

    if (shakeAmt > 0) shakeAmt = Math.max(0, shakeAmt - dt * 40);
    if (flash > 0) flash = Math.max(0, flash - dt * 2.2);

    updateCamera(dt);
    updateHud();
    render(dt);
  }

  // ---------------------------------------------------------------- 부트
  resize();
  refreshHome();
  buildStageGrid();
  el.sound.classList.toggle('off', muted);
  el.home.classList.remove('hidden');
  requestAnimationFrame(function (t) { last = t; requestAnimationFrame(frame); });

  // 검증용 훅
  window.__OTS = {
    get state() { return state; },
    get world() { return world; },
    get mode() { return mode; },
    get stageNo() { return stageNo; },
    stages: STAGES,
    startStage: startStage,
    startEndless: startEndless,
    beginPlay: beginPlay,
    tap: doTap,
    goHome: goHome,
    pause: pauseGame,
    cam: cam,
    scaleFactor: scaleFactor,
    version: '1.0.0'
  };
})();
