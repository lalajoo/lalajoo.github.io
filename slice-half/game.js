/* ============================================================================
   싹둑 50:50  ·  SLICE HALF   —   game.js
   화면 · 입력 · 사운드 · 저장.  규칙과 기하는 core.js.
   ========================================================================== */
(function () {
  'use strict';

  var C = window.SliceCore;
  var NS = 'http://www.w3.org/2000/svg';
  var SAVE_KEY = 'slice.half.v1';
  var $ = function (id) { return document.getElementById(id); };

  /* ---------------------------------------------------------------- 저장 */
  function loadSave() {
    var base = { v: 1, stars: {}, best: 0, muted: false };
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return base;
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return base;
      base.stars = s.stars && typeof s.stars === 'object' ? s.stars : {};
      base.best = Number(s.best) || 0;
      base.muted = !!s.muted;
      return base;
    } catch (e) { return base; }
  }
  var save = loadSave();
  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* 저장 불가 환경 무시 */ }
  }

  /* ---------------------------------------------------------------- 사운드 */
  var AC = null, noiseBuf = null;

  function audio() {
    if (save.muted) return null;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!AC) {
      try { AC = new Ctor(); } catch (e) { return null; }
    }
    if (AC.state === 'suspended') { try { AC.resume(); } catch (e) { /* noop */ } }
    return AC;
  }

  function blip(freq, dur, type, vol, delay, slideTo) {
    var ac = audio();
    if (!ac) return;
    var o = ac.createOscillator(), g = ac.createGain();
    var t0 = ac.currentTime + (delay || 0);
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) {
      try { o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur); } catch (e) { /* noop */ }
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0015, vol), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(ac.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.04);
  }

  function noise(dur, freq, vol, delay, type) {
    var ac = audio();
    if (!ac) return;
    if (!noiseBuf) {
      noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.6), ac.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var src = ac.createBufferSource();
    src.buffer = noiseBuf;
    var f = ac.createBiquadFilter();
    f.type = type || 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 1.2;
    var g = ac.createGain();
    var t0 = ac.currentTime + (delay || 0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.002, vol), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(ac.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  var sfx = {
    tap: function () { blip(560, 0.06, 'triangle', 0.08, 0); },
    snip: function () {
      noise(0.055, 4600, 0.16, 0, 'highpass');
      blip(1500, 0.05, 'square', 0.05, 0, 900);
    },
    tear: function () { noise(0.3, 1500, 0.11, 0.02, 'bandpass'); },
    perfect: function () {
      [784, 988, 1175, 1568].forEach(function (f, i) { blip(f, 0.18, 'triangle', 0.13, i * 0.075); });
      blip(2093, 0.3, 'sine', 0.08, 0.3);
    },
    great: function () {
      [740, 988].forEach(function (f, i) { blip(f, 0.16, 'triangle', 0.11, i * 0.08); });
    },
    good: function () { blip(660, 0.14, 'triangle', 0.1, 0); blip(784, 0.16, 'triangle', 0.09, 0.09); },
    miss: function () {
      blip(420, 0.26, 'sawtooth', 0.08, 0, 210);
      noise(0.2, 700, 0.07, 0.02, 'lowpass');
    },
    clear: function () {
      [523, 659, 784, 1047].forEach(function (f, i) { blip(f, 0.24, 'triangle', 0.12, i * 0.1); });
    },
    heart: function () { blip(300, 0.14, 'sine', 0.1, 0, 170); },
    over: function () {
      [520, 440, 350, 260].forEach(function (f, i) { blip(f, 0.22, 'triangle', 0.1, i * 0.13); });
    }
  };

  /* ---------------------------------------------------------------- 요소 */
  var board = $('board');
  var layerPieces = $('layer-pieces');
  var layerStickers = $('layer-stickers');
  var layerCuts = $('layer-cuts');
  var layerGuide = $('layer-guide');
  var layerHint = $('layer-hint');
  var ratioBanner = $('ratio-banner');
  var verdictEl = $('verdict');
  var tipEl = $('tip');

  var PIECE_COLORS = [
    ['#bfe8cf', '#5f9f7d'],   // 민트
    ['#ffd9c2', '#d08767'],   // 살구
    ['#ffeaa7', '#c8a13a'],   // 버터
    ['#ddd3f5', '#8a76c4']    // 라일락
  ];

  /* ---------------------------------------------------------------- 상태 */
  var G = {
    mode: 'stage',
    stage: null,
    stageId: 1,
    shapeName: 'square',
    pieces: [],
    cutsLeft: 1,
    cutLines: [],
    total: 1,
    phase: 'aim',
    ch: null,
    last: null
  };
  var screenName = 'home';

  /* ---------------------------------------------------------------- 유틸 */
  function svgEl(tag, attrs, text) {
    var e = document.createElementNS(NS, tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function pathOf(ring) {
    var d = '';
    for (var i = 0; i < ring.length; i++) {
      d += (i ? 'L' : 'M') + ring[i][0].toFixed(4) + ' ' + ring[i][1].toFixed(4);
    }
    return d + 'Z';
  }

  function setTip(text, warn) {
    tipEl.textContent = text;
    tipEl.classList.toggle('is-warn', !!warn);
  }

  function showScreen(name) {
    screenName = name;
    ['home', 'stages', 'play'].forEach(function (n) {
      $('screen-' + n).classList.toggle('is-active', n === name);
    });
    if (name === 'home') renderHome();
    if (name === 'stages') renderStages();
  }

  function fmt(n) { return Number(n).toLocaleString('ko-KR'); }

  /* ---------------------------------------------------------------- 렌더 */
  function renderHome() {
    $('home-stars').textContent = '★ ' + C.totalStars(save) + ' / 108';
    var ic = save.muted ? '🔇' : '🔊';
    $('btn-sound-icon').textContent = ic;
    $('btn-sound-icon2').textContent = ic;
  }

  function renderStages() {
    var grid = $('stage-grid');
    grid.innerHTML = '';
    var nextId = 1;
    C.STAGES.forEach(function (st) {
      if (!save.stars[st.id] && C.unlocked(st.id, save) && nextId === 1) nextId = st.id;
    });
    C.STAGES.forEach(function (st) {
      var stars = save.stars[st.id] || 0;
      var open = C.unlocked(st.id, save);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'stage-cell' + (open ? '' : ' is-locked') + (stars ? ' is-clear' : '') +
        (st.id === nextId && open ? ' is-current' : '');
      b.dataset.stage = String(st.id);
      var s = '';
      for (var i = 1; i <= 3; i++) s += '<span class="' + (stars >= i ? '' : 'off') + '">★</span>';
      b.innerHTML = '<span class="cell-num">' + st.id + '</span>' +
        '<span class="cell-stars">' + s + '</span>' +
        (st.cuts > 1 ? '<span class="cell-badge">✂</span>' : '') +
        (st.stickers ? '<span class="cell-badge">⭐</span>' : '');
      b.addEventListener('click', function () {
        if (!C.unlocked(st.id, save)) { setTip('이전 스테이지를 먼저 클리어해 주세요'); sfx.miss(); return; }
        sfx.tap();
        startStage(st.id);
      });
      grid.appendChild(b);
    });
    $('stages-stars').textContent = '★ ' + C.totalStars(save) + ' / 108';
  }

  function renderPieces() {
    layerPieces.innerHTML = '';
    layerStickers.innerHTML = '';
    G.pieces.forEach(function (piece, i) {
      var pal = PIECE_COLORS[i % PIECE_COLORS.length];
      var g = svgEl('g', { 'class': 'piece', 'data-i': i });
      var p = svgEl('path', {
        d: pathOf(piece.ring),
        fill: pal[0],
        stroke: pal[1],
        'stroke-width': '0.011',
        'fill-rule': 'evenodd'
      });
      g.appendChild(p);
      layerPieces.appendChild(g);
    });
    if (G.stage && G.stage.stickers) {
      G.stage.stickers.forEach(function (pt) {
        layerStickers.appendChild(svgEl('path', {
          d: starPath(pt[0], pt[1], 0.062, 0.028),
          fill: '#ffcf4d', stroke: '#d79f21', 'stroke-width': '0.008', 'stroke-linejoin': 'round'
        }));
      });
    }
  }

  /* 별 모양 path (SVG text 글꼴 의존 없이 그립니다) */
  function starPath(cx, cy, rOut, rIn) {
    var d = '';
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var r = (i % 2 === 0) ? rOut : rIn;
      d += (i ? 'L' : 'M') + (cx + Math.cos(a) * r).toFixed(4) + ' ' + (cy + Math.sin(a) * r).toFixed(4);
    }
    return d + 'Z';
  }

  function renderCuts(finalOne) {
    layerCuts.innerHTML = '';
    if (!finalOne) return;
    G.cutLines.forEach(function (ln) {
      layerCuts.appendChild(svgEl('line', {
        x1: ln.p0[0].toFixed(3), y1: ln.p0[1].toFixed(3),
        x2: ln.p1[0].toFixed(3), y2: ln.p1[1].toFixed(3),
        'class': 'cut-seam'
      }));
    });
  }

  function clearGuide() { layerGuide.innerHTML = ''; }
  function clearHintLayer() { layerHint.innerHTML = ''; }

  /* ------------------------------------------------------------ HUD/표시 */
  function updateHud() {
    var mode = $('hud-mode'), tgt = $('hud-target');
    if (G.mode === 'challenge') {
      mode.textContent = 'CHALLENGE';
      tgt.textContent = '목표 50 : 50';
    } else {
      mode.textContent = 'STAGE ' + (G.stageId < 10 ? '0' : '') + G.stageId;
      var t = G.stage.target;
      tgt.textContent = G.stage.cuts > 1 ? '목표 33 : 33 : 33' : ('목표 ' + Math.round(t) + ' : ' + Math.round(100 - t));
    }
    var chip = $('hud-cuts');
    if (G.cutsLeft > 1) chip.textContent = G.cutsLeft + '번 컷';
    else if (G.stage && G.stage.cuts > 1) chip.textContent = '마지막 컷';
    else chip.textContent = '1번 컷';

    var hearts = $('hud-hearts'), score = $('hud-score');
    if (G.mode === 'challenge') {
      hearts.hidden = false;
      score.hidden = false;
      var h = '';
      for (var i = 0; i < C.TUNING.hearts; i++) {
        h += '<span class="' + (i < G.ch.hearts ? '' : 'off') + '">' + (i < G.ch.hearts ? '❤️' : '🤍') + '</span>';
      }
      hearts.innerHTML = h;
      score.textContent = fmt(G.ch.score);
    } else {
      hearts.hidden = true;
      score.hidden = true;
    }
  }

  var GAUGE_SPAN = 8;

  function updateGauge(shares) {
    var multi = !!(G.stage && G.stage.cuts > 1);
    $('gauge').hidden = multi;
    $('strip').hidden = !multi;
    if (multi) { renderStrip(shares); return; }
    var tol = (G.stage && G.stage.tol) || 6;
    var tp = (G.stage && G.stage.tp) || 1.6;
    $('gauge-tol').textContent = '통과 ±' + (String(tol).replace('.0', '')) + '%p';
    var pct = function (v) { return 50 + Math.max(-GAUGE_SPAN, Math.min(GAUGE_SPAN, v)) / GAUGE_SPAN * 50; };
    var band = $('gauge-band'), perf = $('gauge-perfect'), pin = $('gauge-pin');
    band.style.left = pct(-tol) + '%';
    band.style.width = (pct(tol) - pct(-tol)) + '%';
    perf.style.left = pct(-tp) + '%';
    perf.style.width = (pct(tp) - pct(-tp)) + '%';
    if (shares && shares.length >= 2) {
      var target = (G.stage && G.stage.target) || 50;
      var dev = Math.min(Math.abs(shares[0] - target), Math.abs(shares[1] - target));
      var sign = shares[0] >= 50 ? 1 : -1;
      pin.hidden = false;
      pin.style.left = pct(sign * dev) + '%';
    } else {
      pin.hidden = true;
      pin.style.left = '50%';
    }
  }

  function renderStrip(shares) {
    var el = $('strip');
    el.innerHTML = '';
    var n = (G.stage && G.stage.cuts ? G.stage.cuts + 1 : 3);
    for (var i = 0; i < n; i++) {
      var d = document.createElement('div');
      d.className = 'strip-item';
      var v = (shares && shares[i] != null) ? shares[i] : 100 / n;
      var dev = Math.abs(v - 100 / n);
      if (shares && shares[i] != null) {
        d.className += dev <= (G.stage.tp || 2) ? ' is-ok is-on' : (dev <= (G.stage.tol || 6) ? ' is-on' : ' is-off');
      }
      var names = n === 3 ? ['큰 조각', '중간 조각', '작은 조각'] : ['큰 조각', '작은 조각'];
      d.innerHTML = '<div class="si-label">' + (names[i] || ('조각 ' + (i + 1))) + '</div>' +
        '<div class="si-val">' + v.toFixed(1) + '%</div>';
      el.appendChild(d);
    }
  }

  function showRatio(shares) {    var a = shares[0], b = shares[1];
    $('ratio-a').textContent = a.toFixed(1) + '%';
    $('ratio-b').textContent = (b === undefined ? '—' : b.toFixed(1) + '%');
    $('ratio-a').style.display = '';
    document.querySelector('.ratio-colon').style.display = b === undefined ? 'none' : '';
    ratioBanner.hidden = false;
    requestAnimationFrame(function () { ratioBanner.classList.add('is-on'); });
  }
  function hideRatio() {
    ratioBanner.classList.remove('is-on');
    ratioBanner.hidden = true;
  }

  function showVerdict(label, extra) {
    var map = {
      PERFECT: ['PERFECT!', 'v-perfect'],
      GREAT: ['GREAT', 'v-great'],
      GOOD: ['GOOD', 'v-good'],
      MISS: ['MISS', 'v-miss']
    };
    var m = map[label] || map.MISS;
    verdictEl.textContent = m[0] + (extra ? ' ' + extra : '');
    verdictEl.className = 'verdict ' + m[1] + ' is-on';
    verdictEl.hidden = false;
  }
  function hideVerdict() {
    verdictEl.className = 'verdict';
    verdictEl.hidden = true;
  }

  /* ------------------------------------------------------------- 시작 */
  function startStage(id) {
    var st = C.stage(id);
    var poly = C.SHAPES[st.shape].poly;
    G = {
      mode: 'stage', stage: st, stageId: id, shapeName: st.shape,
      pieces: [{ ring: poly.slice(), area: C.area(poly) }],
      cutsLeft: st.cuts, cutLines: [], total: C.area(poly),
      phase: 'aim', ch: null, last: null
    };
    showScreen('play');
    renderPieces();
    renderCuts(false);
    clearGuide();
    hideRatio();
    hideVerdict();
    updateHud();
    updateGauge(null);
    if (st.stickers) {
      setTip(st.hint + ' · 스티커 ' + st.stickerTarget.slice().sort(function (a, b) { return b - a; }).join(' : '));
    } else {
      setTip(st.hint);
    }
    closePanel();
    if (id === 1) playIntroHint();
  }

  /* 첫 탄: 어떻게 그어야 하는지 한 번 보여 주는 안내 애니메이션 */
  function playIntroHint() {
    layerHint.innerHTML = '';
    var a = [-1.02, 0.02], b = [1.02, 0.12];
    var g = svgEl('g', { opacity: '0.9' });
    var line = svgEl('line', {
      x1: a[0], y1: a[1], x2: a[0], y2: a[1], 'class': 'guide-line', 'stroke-width': '0.017'
    });
    var sc = svgEl('text', { x: a[0], y: a[1], 'text-anchor': 'middle', 'font-size': '0.26' }, '✂️');
    g.appendChild(line); g.appendChild(sc);
    layerHint.appendChild(g);
    setTip('이렇게 한 번 쓱 그으면 돼요');
    var t0 = 0;
    function step(t) {
      if (!t0) t0 = t;
      var k = Math.min(1, (t - t0) / 820);
      var e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      var x = a[0] + (b[0] - a[0]) * e;
      var y = a[1] + (b[1] - a[1]) * e;
      line.setAttribute('x2', x.toFixed(3));
      line.setAttribute('y2', y.toFixed(3));
      sc.setAttribute('x', x.toFixed(3));
      sc.setAttribute('y', y.toFixed(3));
      if (k < 1) requestAnimationFrame(step);
      else setTimeout(function () {
        g.style.transition = 'opacity .5s';
        g.style.opacity = '0';
        setTimeout(function () {
          if (g.parentNode) g.parentNode.removeChild(g);
          if (G.stage && G.stage.hint) setTip(G.stage.hint);
        }, 560);
      }, 380);
    }
    requestAnimationFrame(step);
  }

  function startChallenge() {
    var ch = C.challengeStart();
    newChallengeRound(ch);
  }

  function newChallengeRound(ch) {
    var name = C.challengeShape(ch.round);
    var poly = C.SHAPES[name].poly;
    G = {
      mode: 'challenge', stage: { cuts: 1, target: 50, name: '무한 챌린지' }, stageId: 0,
      shapeName: name, pieces: [{ ring: poly.slice(), area: C.area(poly) }],
      cutsLeft: 1, cutLines: [], total: C.area(poly), phase: 'aim', ch: ch, last: null
    };
    showScreen('play');
    renderPieces();
    renderCuts(false);
    clearGuide();
    hideRatio();
    hideVerdict();
    updateHud();
    updateGauge(null);
    setTip('±6% 안에 들면 살아남아요');
    closePanel();
  }

  /* ------------------------------------------------------------- 컷 처리 */
  function toBoard(ev) {
    var pt = board.createSVGPoint();
    pt.x = ev.clientX;
    pt.y = ev.clientY;
    var m = board.getScreenCTM();
    if (!m) return [0, 0];
    var q = pt.matrixTransform(m.inverse());
    return [q.x, q.y];
  }

  function drawPreview(a, b) {
    clearGuide();
    var dx = b[0] - a[0], dy = b[1] - a[1];
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-5) return;
    var ux = dx / len, uy = dy / len;
    var ext = 2.9;
    var p0 = [a[0] - ux * ext, a[1] - uy * ext];
    var p1 = [b[0] + ux * ext, b[1] + uy * ext];
    layerGuide.appendChild(svgEl('line', {
      x1: p0[0].toFixed(3), y1: p0[1].toFixed(3),
      x2: p1[0].toFixed(3), y2: p1[1].toFixed(3),
      'class': 'guide-line'
    }));
    layerGuide.appendChild(svgEl('circle', {
      cx: a[0].toFixed(3), cy: a[1].toFixed(3), r: '0.035', 'class': 'guide-dot'
    }));
    var ang = Math.atan2(uy, ux) * 180 / Math.PI;
    var sc = svgEl('text', {
      x: (b[0] + ux * 0.14).toFixed(3), y: (b[1] + uy * 0.14).toFixed(3),
      'text-anchor': 'middle', 'font-size': '0.24',
      transform: 'rotate(' + ang.toFixed(1) + ' ' + (b[0] + ux * 0.14).toFixed(3) + ' ' + (b[1] + uy * 0.14).toFixed(3) + ')'
    }, '✂️');
    layerGuide.appendChild(sc);
  }

  var dragA = null, dragging = false;

  function onDown(ev) {
    if (G.phase !== 'aim') return;
    ev.preventDefault();
    dragging = true;
    dragA = toBoard(ev);
    try { board.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ }
    drawPreview(dragA, dragA);
  }

  function onMove(ev) {
    if (!dragging || !dragA) return;
    ev.preventDefault();
    drawPreview(dragA, toBoard(ev));
  }

  function onUp(ev) {
    if (!dragging || !dragA) return;
    dragging = false;
    var b = toBoard(ev);
    try {
      if (board.hasPointerCapture && board.hasPointerCapture(ev.pointerId)) board.releasePointerCapture(ev.pointerId);
    } catch (e) { /* noop */ }
    clearGuide();
    var dx = b[0] - dragA[0], dy = b[1] - dragA[1];
    var a = dragA;
    dragA = null;
    if (Math.sqrt(dx * dx + dy * dy) < C.TUNING.minDrag) {
      setTip('조금 더 길게 그어 주세요', true);
      nudgeBoard();
      return;
    }
    applyCut(a, b);
  }

  function onCancel() {
    dragging = false;
    dragA = null;
    clearGuide();
  }

  function nudgeBoard() {
    board.classList.remove('is-shake');
    void board.offsetWidth;
    board.classList.add('is-shake');
    setTimeout(function () { board.classList.remove('is-shake'); }, 380);
  }

  function applyCut(a, b) {
    if (G.phase !== 'aim') return false;
    var next = C.cutPieces(G.pieces, a, b);
    if (next.length === G.pieces.length) {
      setTip('도형을 가로질러 잘라 주세요', true);
      nudgeBoard();
      sfx.miss();
      return false;
    }
    sfx.snip();
    setTimeout(function () { sfx.tear(); }, 60);
    var d = [b[0] - a[0], b[1] - a[1]];
    var len = Math.sqrt(d[0] * d[0] + d[1] * d[1]) || 1;
    G.cutLines.push({ p0: a.slice(), p1: [a[0] + d[0] / len * 2.2, a[1] + d[1] / len * 2.2] });
    G.pieces = next.map(function (p) { return { ring: p.ring, area: C.area(p.ring) }; });
    G.cutsLeft -= 1;
    renderPieces();
    updateHud();

    if (G.cutsLeft > 0) {
      renderCuts(true);
      updateGauge(null);
      setTip((G.stage && G.stage.cutsHint) ? G.stage.cutsHint : '한 번 더 그어 주세요');
      return true;
    }
    finish();
    return true;
  }

  /* ------------------------------------------------------------- 결과 */
  function animateSeparation() {
    var line = G.cutLines[G.cutLines.length - 1];
    if (!line) return;
    var dx = line.p1[0] - line.p0[0], dy = line.p1[1] - line.p0[1];
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var lnx = -dy / len, lny = dx / len;
    var poly = C.SHAPES[G.shapeName] ? C.SHAPES[G.shapeName].poly : null;
    var center = poly ? C.centroid(poly) : [0, 0];
    var gs = layerPieces.querySelectorAll('.piece');
    var items = [];
    G.pieces.forEach(function (piece, i) {
      var g = gs[i];
      if (!g) return;
      var c = C.centroid(piece.ring);
      var vx = c[0] - center[0], vy = c[1] - center[1];
      var L = Math.sqrt(vx * vx + vy * vy);
      var nx, ny;
      if (L < 0.05) {
        var side = ((c[0] - line.p0[0]) * lnx + (c[1] - line.p0[1]) * lny) >= 0 ? 1 : -1;
        nx = lnx * side; ny = lny * side;
      } else {
        nx = vx / L; ny = vy / L;
      }
      var dist = C.TUNING.sep;
      items.push({ g: g, cx: c[0], cy: c[1], tx: nx * dist, ty: ny * dist, rot: (nx >= 0 ? 2.2 : -2.2) });
    });
    var t0 = 0;
    function step(t) {
      if (!t0) t0 = t;
      var k = Math.min(1, (t - t0) / 420);
      var e = 1 - Math.pow(1 - k, 3);
      items.forEach(function (it) {
        it.g.setAttribute('transform',
          'translate(' + (it.tx * e).toFixed(4) + ' ' + (it.ty * e).toFixed(4) + ') ' +
          'rotate(' + (it.rot * e).toFixed(2) + ' ' + it.cx.toFixed(4) + ' ' + it.cy.toFixed(4) + ')');
      });
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function finish() {
    G.phase = 'anim';
    renderCuts(false);
    var pieces = G.pieces.map(function (p) { return { ring: p.ring, area: p.area }; });
    var result;
    if (G.mode === 'challenge') {
      result = C.challengeResolve(G.ch, pieces, G.total);
      if (G.ch.score > save.best) { save.best = G.ch.score; persist(); }
      updateHud();
      if (result.ok) { if (result.label === 'PERFECT') sfx.perfect(); else sfx.great(); }
      else if (G.ch.over) sfx.over(); else sfx.heart();
    } else {
      result = C.evaluate(G.stage, pieces, G.total);
      if (result.stars > (save.stars[G.stageId] || 0)) {
        save.stars[G.stageId] = result.stars;
        persist();
      }
      if (result.label === 'PERFECT') sfx.perfect();
      else if (result.label === 'GREAT') sfx.great();
      else if (result.label === 'GOOD') sfx.clear();
      else sfx.miss();
    }
    G.last = result;
    animateSeparation();
    if (G.stage && G.stage.cuts > 1) hideRatio(); else showRatio(result.shares);
    updateGauge(result.shares);
    setTip(result.ok ? '좋아요! 이 조각 그대로예요' : '조금 더 정확하게 노려 보세요', !result.ok);

    var delay = 520;
    setTimeout(function () {
      var extra = '';
      if (G.mode === 'challenge' && result.ok) extra = '+' + result.gain;
      showVerdict(result.label, extra);
    }, delay);
    setTimeout(function () { openResult(result); }, delay + 520);
  }

  /* -------------------------------------------------------------- 패널 */
  function openPanel(title, bodyHtml, actions) {
    $('panel-title').innerHTML = title;
    $('panel-body').innerHTML = bodyHtml;
    var wrap = $('panel-actions');
    wrap.innerHTML = '';
    actions.forEach(function (a) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn ' + (a.cls || '');
      b.textContent = a.label;
      b.dataset.act = a.act;
      b.addEventListener('click', a.fn);
      wrap.appendChild(b);
    });
    $('panel').hidden = false;
  }

  function closePanel() { $('panel').hidden = true; }

  function starRow(n) {
    var s = '';
    for (var i = 1; i <= 3; i++) s += '<span class="' + (n >= i ? 'on' : '') + '">★</span>';
    return '<div class="panel-stars">' + s + '</div>';
  }

  function openResult(r) {
    if (G.mode === 'challenge') {
      var over = G.ch.over;
      var title = over ? '게임 오버' : (r.ok ? r.label + '!' : '하트 -1');
      var body = '';
      body += '<div class="panel-ratio">' + r.shares[0].toFixed(1) + '% <span>:</span> ' + r.shares[1].toFixed(1) + '%</div>';
      body += '<div>오차 <b>' + r.dev.toFixed(1) + '%p</b>' + (r.gain ? ' · <b>+' + fmt(r.gain) + '</b>점' : '') + '</div>';
      body += '<div style="margin-top:8px">점수 <b>' + fmt(G.ch.score) + '</b> · 최고 <b>' + fmt(save.best) + '</b></div>';
      body += '<div>콤보 <b>x' + G.ch.combo + '</b> · 라운드 <b>' + G.ch.round + '</b></div>';
      var acts = [];
      if (over) {
        acts.push({ label: '다시 도전', cls: 'btn-main', act: 'restart', fn: function () { sfx.tap(); startChallenge(); } });
      } else {
        acts.push({ label: '계속 싹둑', cls: 'btn-main', act: 'continue', fn: function () { sfx.tap(); newChallengeRound(G.ch); } });
      }
      acts.push({ label: '홈으로', cls: 'btn-sub', act: 'home', fn: function () { sfx.tap(); goHome(); } });
      openPanel(title, body, acts);
      return;
    }

    var ok = r.ok;
    var head = ok ? (r.label === 'PERFECT' ? 'PERFECT!' : r.label + '!') : '아쉬워요';
    var html = '';
    html += starRow(r.stars);
    if (r.shares.length === 2) {
      html += '<div class="panel-ratio">' + r.shares[0].toFixed(1) + '% <span>:</span> ' + r.shares[1].toFixed(1) + '%</div>';
    } else {
      html += '<div class="panel-ratio">' + r.shares.map(function (s) { return s.toFixed(1) + '%'; }).join(' <span>·</span> ') + '</div>';
    }
    html += '<div>오차 <b>' + r.dev.toFixed(1) + '%p</b> · 목표 ' +
      (G.stage.cuts > 1 ? '33 : 33 : 33' : Math.round(G.stage.target) + ' : ' + Math.round(100 - G.stage.target)) + '</div>';
    if (r.reason) html += '<div style="margin-top:8px;color:#e8734f">' + r.reason + '</div>';
    if (r.stars === 3) html += '<div style="margin-top:8px">완벽한 한 컷이에요 🎉</div>';

    var acts2 = [];
    if (ok && G.stageId < C.STAGES.length) {
      acts2.push({
        label: '다음 스테이지', cls: 'btn-main', act: 'next',
        fn: function () { sfx.tap(); startStage(G.stageId + 1); }
      });
      acts2.push({ label: '다시 하기', cls: 'btn-sub', act: 'retry', fn: function () { sfx.tap(); startStage(G.stageId); } });
    } else if (ok) {
      html += '<div style="margin-top:8px">모든 스테이지를 마쳤어요! ★' + C.totalStars(save) + ' / 108</div>';
      acts2.push({ label: '스테이지 다시 보기', cls: 'btn-main', act: 'stages', fn: function () { sfx.tap(); showScreen('stages'); closePanel(); } });
      acts2.push({ label: '다시 하기', cls: 'btn-sub', act: 'retry', fn: function () { sfx.tap(); startStage(G.stageId); } });
    } else {
      acts2.push({ label: '다시 하기', cls: 'btn-main', act: 'retry', fn: function () { sfx.tap(); startStage(G.stageId); } });
    }
    acts2.push({ label: '홈으로', cls: 'btn-sub', act: 'home', fn: function () { sfx.tap(); goHome(); } });
    openPanel(head, html, acts2);
  }

  function goHome() {
    closePanel();
    hideRatio();
    hideVerdict();
    G.phase = 'idle';
    showScreen('home');
  }

  /* --------------------------------------------------------- 게임 방법 */
  function openHelp() {
    var html = '<ul class="howto">' +
      '<li>화면 가운데 도형 위를 <b>한 번 쓱</b> 그어 자릅니다.</li>' +
      '<li>잘린 두 조각의 넓이 비율이 바로 나와요. 예: 50.2% : 49.8%</li>' +
      '<li>목표 비율에 가까울수록 <b>PERFECT</b>! ★★★</li>' +
      '<li>1~5탄은 아주 관대해요. 44~56%면 통과!</li>' +
      '<li>별 스티커 탄은 넓이와 함께 <b>스티커 개수</b>도 맞춰야 해요.</li>' +
      '<li>두 번 자르는 탄은 세 조각이 고르게 되도록 그어 주세요.</li>' +
      '<li>무한 챌린지는 ±6% 안에 들면 생존, 하트 3개!</li>' +
      '</ul>';
    openPanel('싹둑 50:50 하는 법', html, [
      { label: '알겠어요', cls: 'btn-main', act: 'close', fn: function () { sfx.tap(); closePanel(); } }
    ]);
  }

  function openPause() {
    var html = '<div>지금 그만두면 이번 판은 기록되지 않아요.</div>';
    var acts;
    if (G.mode === 'challenge') {
      acts = [
        { label: '계속하기', cls: 'btn-main', act: 'resume', fn: function () { closePanel(); } },
        { label: '그만두기', cls: 'btn-sub', act: 'quit', fn: function () { sfx.tap(); closePanel(); showScreen('home'); } }
      ];
    } else {
      acts = [
        { label: '계속하기', cls: 'btn-main', act: 'resume', fn: function () { closePanel(); } },
        { label: '스테이지 목록', cls: 'btn-sub', act: 'quit', fn: function () { sfx.tap(); closePanel(); showScreen('stages'); } },
        { label: '홈으로', cls: 'btn-sub', act: 'home', fn: function () { sfx.tap(); closePanel(); showScreen('home'); } }
      ];
    }
    openPanel('잠깐 쉬어갈까요?', html, acts);
  }

  /* ------------------------------------------------------------- 이벤트 */
  board.addEventListener('pointerdown', onDown, { passive: false });
  board.addEventListener('pointermove', onMove, { passive: false });
  board.addEventListener('pointerup', onUp);
  board.addEventListener('pointercancel', onCancel);
  board.addEventListener('pointerleave', function (ev) { if (dragging && ev.buttons === 0) onCancel(); });
  board.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

  /* 보드 밖에서 손을 뗀 경우에도 컷이 끝나도록 (한 손 드래그 대비) */
  document.addEventListener('pointerup', function (ev) {
    if (!dragging) return;
    onUp(ev);
  });

  $('btn-play').addEventListener('click', function () {
    sfx.tap();
    var next = 1;
    C.STAGES.forEach(function (st) {
      if (next === 1 && !save.stars[st.id] && C.unlocked(st.id, save)) next = st.id;
    });
    startStage(next);
  });
  $('btn-stages').addEventListener('click', function () { sfx.tap(); showScreen('stages'); });
  $('btn-challenge').addEventListener('click', function () { sfx.tap(); startChallenge(); });
  $('btn-help').addEventListener('click', function () { sfx.tap(); openHelp(); });
  $('btn-back-stages').addEventListener('click', function () { sfx.tap(); showScreen('home'); });
  $('btn-back').addEventListener('click', function () { sfx.tap(); openPause(); });

  function toggleSound() {
    save.muted = !save.muted;
    persist();
    renderHome();
    if (!save.muted) sfx.tap();
  }
  $('btn-sound').addEventListener('click', toggleSound);
  $('btn-sound2').addEventListener('click', toggleSound);

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') {
      if (!$('panel').hidden) { closePanel(); return; }
      if (screenName === 'play') openPause();
      else if (screenName === 'stages') showScreen('home');
    }
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) onCancel();
  });

  /* ------------------------------------------------------------ 초기화 */
  renderHome();
  showScreen('home');

  /* ------------------------------------------------- 검증용 테스트 훅 */
  window.SLICE_TEST = {
    core: C,
    state: function () {
      return {
        screen: screenName,
        mode: G.mode,
        phase: G.phase,
        stageId: G.stageId,
        shape: G.shapeName,
        cutsLeft: G.cutsLeft,
        cutCount: G.cutLines.length,
        pieces: G.pieces.length,
        total: G.total,
        shares: G.pieces.map(function (p) { return p.area / G.total * 100; }),
        last: G.last,
        ch: G.ch ? { hearts: G.ch.hearts, score: G.ch.score, round: G.ch.round, combo: G.ch.combo, over: G.ch.over } : null,
        panelOpen: !$('panel').hidden,
        verdict: verdictEl.hidden ? '' : verdictEl.textContent,
        ratio: ratioBanner.hidden ? '' : ($('ratio-a').textContent + ' : ' + $('ratio-b').textContent),
        tip: $('tip').textContent
      };
    },
    startStage: startStage,
    startChallenge: startChallenge,
    cut: function (a, b) { return applyCut(a, b); },
    preview: function (a, b) { drawPreview(a, b); },
    goHome: goHome,
    openStages: function () { showScreen('stages'); },
    closePanel: closePanel,
    resetSave: function () {
      save = { v: 1, stars: {}, best: 0, muted: true };
      persist();
      renderHome();
    },
    saveState: function () { return JSON.parse(JSON.stringify(save)); },
    setSave: function (patch) {
      Object.keys(patch).forEach(function (k) { save[k] = patch[k]; });
      persist();
      renderHome();
      renderStages();
    },
    layout: function () {
      function r(sel) {
        var e = document.querySelector(sel);
        if (!e) return null;
        var b = e.getBoundingClientRect();
        var cs = getComputedStyle(e);
        return {
          x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height),
          display: cs.display, vis: cs.visibility
        };
      }
      return {
        hud: r('.play-hud'), board: r('#board'), foot: r('.play-foot'),
        mode: r('#hud-mode'), target: r('#hud-target'), hearts: r('#hud-hearts'),
        score: r('#hud-score'), sound: r('#btn-sound2'), back: r('#btn-back'),
        cut: r('#hud-cuts'), tip: r('#tip'), ratio: r('#ratio-banner'),
        verdict: r('#verdict'), app: r('#app'), grid: r('#stage-grid'),
        gauge: r('#gauge'), strip: r('#strip'), under: r('.under-board'),
        panelCard: r('.panel-card')
      };
    },
    selfCheck: C.selfCheck
  };
})();
