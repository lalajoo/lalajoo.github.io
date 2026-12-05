/* =====================================================================
   쓱쓱 주차장 탈출 · PARKING JAM — game.js
   화면 그리기 · 터치/드래그 입력 · Web Audio · 저장 · UI 흐름.
   규칙과 해법은 core.js(PARKING)가 갖고 있다.
   ===================================================================== */
(function () {
  'use strict';

  var P = window.PARKING;
  var STAGES = P.STAGES;
  var N = P.N;
  var OUT = P.OUT;

  /* ---------------- 저장 ---------------- */
  var KEY = 'parkingjam.save.v1';
  var save = { stars: {}, jamStars: {}, best: {}, jamBest: {}, sound: true, lastStage: 1 };

  function loadSave() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          save.stars = o.stars || {};
          save.jamStars = o.jamStars || {};
          save.best = o.best || {};
          save.jamBest = o.jamBest || {};
          save.sound = o.sound !== false;
          save.lastStage = o.lastStage || 1;
        }
      }
    } catch (e) { /* 저장소를 못 쓰면 그냥 진행 */ }
  }
  function writeSave() {
    try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* 무시 */ }
  }
  loadSave();

  /* ---------------- DOM ---------------- */
  function $(id) { return document.getElementById(id); }
  var canvas = $('cv'), ctx = canvas.getContext('2d');
  var elToast = $('toast');
  var SCREENS = { home: $('screen-home'), stages: $('screen-stages'), game: $('screen-game') };

  /* ---------------- 게임 상태 ---------------- */
  var G = {
    screen: 'home',
    mode: 'classic',
    stageNo: 1,
    stage: null,
    pos: [],
    moves: 0,
    history: [],
    cleared: false,
    hint: null,
    sel: -1,
    drag: null,
    exits: [],       // 떠나는 차 애니메이션
    parts: [],       // 반짝이/먼지
    over: false,
    size: 320,
    u: 1,
    t: 0,
    lastWin: null
  };

  var COLORS = {
    red:    { a: '#ff8291', b: '#e8455a', c: '#b93248', d: '#8e2136', glass: '#ffe4e8' },
    sky:    { a: '#9ed3f2', b: '#6fb7e8', c: '#3d85b8', d: '#2b6389', glass: '#e8f6ff' },
    mint:   { a: '#8fe7c7', b: '#57cfa6', c: '#2f9c78', d: '#1f7157', glass: '#e6fbf4' },
    lemon:  { a: '#ffe58a', b: '#f3c93f', c: '#c79a19', d: '#94700b', glass: '#fff8dd' },
    lilac:  { a: '#c7bdf7', b: '#a99bea', c: '#7a6cc4', d: '#584c99', glass: '#f1eeff' },
    peach:  { a: '#ffc79c', b: '#f6a26a', c: '#c86f38', d: '#965026', glass: '#fff0e3' },
    teal:   { a: '#8fe0e4', b: '#4fc2c9', c: '#2b8f96', d: '#1c6a70', glass: '#e6fbfc' },
    rose:   { a: '#ffb9cb', b: '#ef8aa5', c: '#c35c78', d: '#953f57', glass: '#ffeaf0' },
    olive:  { a: '#c8da92', b: '#a8bd63', c: '#7c9040', d: '#5b6b2b', glass: '#f3f9df' }
  };

  /* ---------------- 오디오 ---------------- */
  var audio = { ctx: null, master: null, on: save.sound !== false };
  function ac() {
    if (!audio.ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audio.ctx = new AC();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.16;
      audio.master.connect(audio.ctx.destination);
    }
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return audio.ctx;
  }
  function tone(freq, dur, type, vol, when, slideTo) {
    if (!audio.on) return;
    var c = ac();
    if (!c) return;
    var t0 = c.currentTime + (when || 0);
    var o = c.createOscillator();
    var g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol == null ? 0.5 : vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(audio.master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol, when, freq) {
    if (!audio.on) return;
    var c = ac();
    if (!c) return;
    var t0 = c.currentTime + (when || 0);
    var len = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, len, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource();
    var f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq || 900;
    var g = c.createGain();
    g.gain.value = vol == null ? 0.5 : vol;
    src.buffer = buf; src.connect(f); f.connect(g); g.connect(audio.master);
    src.start(t0);
  }
  var SFX = {
    tick: function () { tone(880, 0.05, 'triangle', 0.25); },
    slide: function () { noise(0.14, 0.18, 0, 1400); },
    bump: function () { tone(150, 0.12, 'sine', 0.5, 0, 90); noise(0.09, 0.25, 0, 500); },
    exit: function () {
      tone(415, 0.09, 'square', 0.28);
      tone(520, 0.1, 'square', 0.24, 0.09);
      tone(96, 0.34, 'sawtooth', 0.22, 0.02, 210);
      noise(0.22, 0.1, 0.04, 700);
    },
    star: function (i) { tone([660, 880, 1180][i] || 880, 0.22, 'triangle', 0.3, i * 0.11); },
    win: function () {
      [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.3, 'triangle', 0.3, i * 0.1); });
      tone(1568, 0.4, 'sine', 0.18, 0.42);
    },
    hint: function () { tone(1180, 0.1, 'sine', 0.22); tone(1560, 0.12, 'sine', 0.18, 0.09); }
  };

  /* ---------------- 화면 전환 ---------------- */
  function showScreen(name) {
    G.screen = name;
    Object.keys(SCREENS).forEach(function (k) {
      SCREENS[k].classList.toggle('is-active', k === name);
    });
    if (name === 'stages') renderStageGrid();
    if (name === 'home') renderHome();
  }

  function renderHome() {
    var stars = 0, jam = 0, cleared = 0, jamCleared = 0;
    STAGES.forEach(function (s) {
      stars += (save.stars[s.no] || 0);
      jam += (save.jamStars[s.no] || 0);
      if ((save.stars[s.no] || 0) > 0) cleared++;
      if ((save.jamStars[s.no] || 0) > 0) jamCleared++;
    });
    $('home-stars').textContent = stars;
    $('home-jamstars').textContent = jam;
    $('home-cleared').textContent = cleared;
    $('home-jam').textContent = jamCleared;
  }

  /* ---------------- 스테이지 목록 ---------------- */
  function unlocked(no, mode) {
    if (mode === 'jam') return true;
    if (no <= 1) return true;
    if ((save.stars[no] || 0) > 0) return true;      // 이미 깬 판은 항상 열림
    return (save.stars[no - 1] || 0) > 0;
  }

  function renderStageGrid() {
    var grid = $('stage-grid');
    var mode = G.mode;
    grid.innerHTML = '';
    var cleared = 0;
    STAGES.forEach(function (s) {
      var starMap = mode === 'jam' ? save.jamStars : save.stars;
      var st = starMap[s.no] || 0;
      if (st > 0) cleared++;
      var cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'stage-cell' + (st > 0 ? ' cleared' : '') +
        (unlocked(s.no, mode) ? '' : ' locked') + (mode === 'jam' ? ' jam' : '');
      cell.setAttribute('data-stage', String(s.no));
      cell.setAttribute('aria-label', s.no + '번 ' + s.name + (st ? ' 별 ' + st : ''));
      cell.innerHTML = '<span class="no">' + s.no + '</span>' +
        '<span class="nm">' + s.name + '</span>' +
        '<span class="st">' + (st ? '★★★'.slice(0, st) : '☆☆☆') + '</span>';
      if (unlocked(s.no, mode)) {
        cell.addEventListener('click', function () { startStage(s.no, mode); });
      }
      grid.appendChild(cell);
    });
    $('stage-cleared').textContent = cleared;
    $('stage-note').innerHTML = mode === 'jam'
      ? 'Jam 모드는 <b>40개 전부 열려 있어요</b> · 모든 차를 빼면 클리어'
      : '별 3개는 <b>최소 이동</b>으로 풀었을 때 · 순서대로 열려요';
  }

  function setMode(mode) {
    G.mode = mode;
    $('tab-classic').classList.toggle('is-on', mode === 'classic');
    $('tab-jam').classList.toggle('is-on', mode === 'jam');
    renderStageGrid();
  }

  /* ---------------- 게임 시작 ---------------- */
  function startStage(no, mode) {
    mode = mode || 'classic';
    var stage = null;
    for (var i = 0; i < STAGES.length; i++) if (STAGES[i].no === no) stage = STAGES[i];
    if (!stage) return;
    G.mode = mode;
    G.stageNo = no;
    G.stage = stage;
    G.pos = P.initState(stage);
    G.moves = 0;
    G.history = [];
    G.cleared = false;
    G.hint = null;
    G.sel = -1;
    G.drag = null;
    G.exits = [];
    G.parts = [];
    G.over = false;
    save.lastStage = no;
    writeSave();
    showScreen('game');
    $('hud-title').textContent = '스테이지 ' + stage.no + ' · ' + stage.name;
    var chip = $('hud-mode');
    chip.textContent = mode === 'jam' ? 'Jam 올클리어' : '내 차만';
    chip.classList.toggle('jam', mode === 'jam');
    $('hud-par').textContent = mode === 'jam' ? stage.parJam : stage.par;
    $('tip').textContent = mode === 'jam'
      ? '주차장의 모든 차를 도로로 빼면 클리어! (' + stage.cars.length + '대)'
      : (stage.tip || '내 차를 도로로 빼면 클리어!');
    updateHud();
    fit();
  }

  function updateHud() {
    $('hud-moves').querySelector('b').textContent = G.moves;
    $('btn-undo').disabled = G.history.length === 0;
  }

  function carsLeft() {
    var n = 0;
    for (var i = 0; i < G.pos.length; i++) if (G.pos[i] < OUT) n++;
    return n;
  }

  /* ---------------- 보드 기하 ---------------- */
  var PAD = 0.34, ROAD = 0.94, CURB = 0.16, LOT = N;
  var TOTAL = PAD * 2 + LOT + CURB + ROAD;
  var lotX = PAD, lotY = PAD;

  function fit() {
    var wrap = $('stage-wrap');
    var availW = wrap.clientWidth - 6;
    var availH = wrap.clientHeight - 6;
    var S = Math.floor(Math.max(200, Math.min(availW, availH)));
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.style.width = S + 'px';
    canvas.style.height = S + 'px';
    canvas.width = Math.round(S * dpr);
    canvas.height = Math.round(S * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    G.size = S;
    G.u = S / TOTAL;
  }

  function cellPx() { return G.u; }
  function cellCenter(r, c) {
    return { x: (lotX + c + 0.5) * G.u, y: (lotY + r + 0.5) * G.u };
  }

  /* ---------------- 그리기 도우미 ---------------- */
  function rr(x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawGround() {
    var S = G.size, u = G.u;
    ctx.fillStyle = '#e7dfcc';
    ctx.fillRect(0, 0, S, S);

    /* 잔디·화단 */
    ctx.fillStyle = '#cfe0b4';
    rr(0, 0, S, (PAD + 0.02) * u, 0, 0);
    ctx.fill();
    ctx.fillStyle = '#bcd6a0';
    rr(0, 0, (PAD + 0.02) * u, S, 0, 0);
    ctx.fill();

    /* 화단 꽃 */
    var flowers = ['#f78fa7', '#f6c93f', '#ffffff', '#ef8aa5'];
    for (var i = 0; i < 26; i++) {
      var fx = (0.06 + (i % 2) * 0.14) * u + (i > 12 ? 0 : 0);
      var fy = (0.08 + i * 0.28) * u;
      if (fy > S) break;
      ctx.fillStyle = flowers[i % flowers.length];
      ctx.beginPath(); ctx.arc(fx + u * 0.1, fy, u * 0.035, 0, Math.PI * 2); ctx.fill();
    }
    for (var j = 0; j < 18; j++) {
      var gx = (0.1 + j * 0.36) * u;
      if (gx > S) break;
      ctx.fillStyle = flowers[(j + 1) % flowers.length];
      ctx.beginPath(); ctx.arc(gx, (0.06 + (j % 2) * 0.12) * u, u * 0.035, 0, Math.PI * 2); ctx.fill();
    }

    /* 도로 (오른쪽 + 아래) */
    var roadX = (lotX + LOT + CURB) * u;
    var roadY = (lotY + LOT + CURB) * u;
    var roadW = ROAD * u;
    ctx.fillStyle = '#8a9099';
    rr(roadX, 0, S - roadX, S, 10, 0);
    ctx.fill();
    ctx.fillStyle = '#8a9099';
    rr(0, roadY, S, S - roadY, 0, 10);
    ctx.fill();

    /* 도로 텍스처 */
    ctx.fillStyle = 'rgba(255,255,255,.05)';
    for (var k = 0; k < 90; k++) {
      var px = roadX + ((k * 37) % Math.max(1, Math.floor(roadW)));
      var py = (k * 53) % S;
      ctx.fillRect(px, py, 2, 2);
    }

    /* 중앙선 */
    ctx.strokeStyle = 'rgba(255,255,255,.75)';
    ctx.lineWidth = Math.max(2, u * 0.06);
    ctx.setLineDash([u * 0.3, u * 0.26]);
    ctx.beginPath();
    ctx.moveTo(roadX + roadW * 0.5, u * 0.2);
    ctx.lineTo(roadX + roadW * 0.5, S - u * 0.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(u * 0.2, roadY + roadW * 0.5);
    ctx.lineTo(S - u * 0.2, roadY + roadW * 0.5);
    ctx.stroke();
    ctx.setLineDash([]);

    /* 횡단보도 */
    var zebra = function (x, y, w, h, vertical) {
      ctx.fillStyle = 'rgba(255,255,255,.86)';
      var n = 5;
      for (var i2 = 0; i2 < n; i2++) {
        if (vertical) {
          ctx.fillRect(x, y + (i2 + 0.5) * (h / n) - h / (n * 2.6), w, h / (n * 1.9));
        } else {
          ctx.fillRect(x + (i2 + 0.5) * (w / n) - w / (n * 2.6), y, w / (n * 1.9), h);
        }
      }
    };
    zebra(roadX + roadW * 0.12, (lotY + LOT + CURB) * u - u * 1.15, roadW * 0.76, u * 0.95, true);
    zebra((lotX + LOT + CURB) * u - u * 1.15, roadY + roadW * 0.12, u * 0.95, roadW * 0.76, false);

    /* 도로 방향 화살표 */
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    var arrow = function (cx, cy, ang, s2) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(-s2, -s2 * 0.55); ctx.lineTo(s2 * 0.25, -s2 * 0.55);
      ctx.lineTo(s2 * 0.25, -s2); ctx.lineTo(s2, 0);
      ctx.lineTo(s2 * 0.25, s2); ctx.lineTo(s2 * 0.25, s2 * 0.55);
      ctx.lineTo(-s2, s2 * 0.55); ctx.closePath(); ctx.fill();
      ctx.restore();
    };
    arrow(roadX + roadW * 0.5, u * 1.35, 0, u * 0.24);
    arrow(roadX + roadW * 0.5, S - u * 2.0, Math.PI / 2, u * 0.24);
    arrow(u * 1.5, roadY + roadW * 0.5, Math.PI / 2, u * 0.24);
    arrow(S - u * 2.2, roadY + roadW * 0.5, 0, u * 0.24);

    /* 보도(연석) */
    ctx.fillStyle = '#efe6d4';
    ctx.fillRect((lotX + LOT) * u, lotY * u, CURB * u, (LOT + CURB) * u);
    ctx.fillRect(lotX * u, (lotY + LOT) * u, (LOT + CURB) * u, CURB * u);
    ctx.fillStyle = 'rgba(90,84,74,.10)';
    for (var t2 = 0; t2 < LOT + CURB; t2 += 0.5) {
      ctx.fillRect((lotX + LOT) * u, (lotY + t2) * u, CURB * u, 1);
      ctx.fillRect((lotX + t2) * u, (lotY + LOT) * u, 1, CURB * u);
    }
  }

  function drawLot() {
    var u = G.u;
    var x = lotX * u, y = lotY * u, w = LOT * u, h = LOT * u;

    /* 주차장 바닥 */
    var g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#9aa0a8');
    g.addColorStop(1, '#878d96');
    ctx.fillStyle = g;
    rr(x, y, w, h, u * 0.16);
    ctx.fill();

    /* 아스팔트 점박이 */
    ctx.fillStyle = 'rgba(255,255,255,.05)';
    for (var i = 0; i < 120; i++) {
      var px = x + ((i * 71) % w);
      var py = y + ((i * 113) % h);
      ctx.fillRect(px, py, 2, 2);
    }

    /* 주차선 */
    ctx.strokeStyle = 'rgba(247,244,236,.72)';
    ctx.lineWidth = Math.max(1.5, u * 0.035);
    ctx.setLineDash([u * 0.16, u * 0.1]);
    for (var c = 1; c < N; c++) {
      ctx.beginPath();
      ctx.moveTo(x + c * u, y + u * 0.06);
      ctx.lineTo(x + c * u, y + h - u * 0.06);
      ctx.stroke();
    }
    for (var r = 1; r < N; r++) {
      ctx.beginPath();
      ctx.moveTo(x + u * 0.06, y + r * u);
      ctx.lineTo(x + w - u * 0.06, y + r * u);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(247,244,236,.85)';
    ctx.lineWidth = Math.max(1.6, u * 0.045);
    rr(x + u * 0.04, y + u * 0.04, w - u * 0.08, h - u * 0.08, u * 0.12);
    ctx.stroke();

    /* 기름때 */
    ctx.fillStyle = 'rgba(70,72,80,.12)';
    [[1.4, 2.2, 0.35, 0.18], [3.6, 1.1, 0.28, 0.14], [2.2, 4.4, 0.4, 0.2], [4.6, 3.7, 0.3, 0.16]].forEach(function (o) {
      ctx.beginPath();
      ctx.ellipse(x + o[0] * u, y + o[1] * u, o[2] * u, o[3] * u, 0.4, 0, Math.PI * 2);
      ctx.fill();
    });

    /* 도로 쪽 출구 표시 (연석 컷 + 셔브론) */
    ctx.fillStyle = '#f6c93f';
    for (var k2 = 0; k2 < 3; k2++) {
      var cx2 = (lotX + LOT - 0.9 - k2 * 0.85) * u;
      ctx.save();
      ctx.translate(cx2, (lotY + LOT + CURB * 0.55) * u);
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(-u * 0.1, -u * 0.16); ctx.lineTo(u * 0.08, 0); ctx.lineTo(-u * 0.1, u * 0.16);
      ctx.lineTo(-u * 0.16, u * 0.16); ctx.lineTo(-u * 0.0, 0); ctx.lineTo(-u * 0.16, -u * 0.16);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  function drawBlocked(b) {
    var u = G.u;
    var p = cellCenter(b.r, b.c);
    if (b.kind === 'cone') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = 'rgba(40,38,48,.2)';
      ctx.beginPath(); ctx.ellipse(u * 0.04, u * 0.26, u * 0.24, u * 0.09, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3a3a42';
      rr(-u * 0.24, u * 0.18, u * 0.48, u * 0.1, u * 0.04); ctx.fill();
      var grd = ctx.createLinearGradient(-u * 0.2, 0, u * 0.2, 0);
      grd.addColorStop(0, '#ff9a4d'); grd.addColorStop(0.5, '#f2741f'); grd.addColorStop(1, '#c9520d');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.moveTo(0, -u * 0.3); ctx.lineTo(u * 0.2, u * 0.2); ctx.lineTo(-u * 0.2, u * 0.2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff6e8';
      ctx.beginPath();
      ctx.moveTo(-u * 0.09, -u * 0.12); ctx.lineTo(u * 0.09, -u * 0.12);
      ctx.lineTo(u * 0.12, u * 0.02); ctx.lineTo(-u * 0.12, u * 0.02); ctx.closePath(); ctx.fill();
      ctx.restore();
      return;
    }
    /* 기둥 */
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(40,38,48,.22)';
    rr(-u * 0.3, -u * 0.24, u * 0.66, u * 0.62, u * 0.1); ctx.fill();
    var g2 = ctx.createLinearGradient(-u * 0.34, -u * 0.34, u * 0.34, u * 0.34);
    g2.addColorStop(0, '#d8d5cc'); g2.addColorStop(0.5, '#b9b6ae'); g2.addColorStop(1, '#8f8c85');
    ctx.fillStyle = g2;
    rr(-u * 0.32, -u * 0.32, u * 0.64, u * 0.64, u * 0.09);
    ctx.fill();
    ctx.strokeStyle = '#7e7b74';
    ctx.lineWidth = Math.max(1, u * 0.025);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.4)';
    rr(-u * 0.22, -u * 0.24, u * 0.2, u * 0.16, u * 0.04); ctx.fill();
    ctx.restore();
  }

  /* 차 한 대 그리기: (cx, cy) 중심, 앞 방향 +x */
  function drawCarShape(car, cx, cy, scale, selected) {
    var u = G.u;
    var col = COLORS[car.color] || COLORS.sky;
    var L = car.len * u * 0.9 * scale;
    var W = u * 0.8 * scale;

    ctx.save();
    ctx.translate(cx, cy);
    if (car.dir === 'v') ctx.rotate(Math.PI / 2);

    /* 그림자 */
    ctx.fillStyle = 'rgba(38,36,46,.26)';
    rr(-L / 2 + u * 0.02, -W / 2 + u * 0.1, L, W, W * 0.34);
    ctx.fill();

    /* 바퀴 */
    ctx.fillStyle = '#2c2c35';
    [-L * 0.3, L * 0.3].forEach(function (wx) {
      rr(wx - W * 0.12, -W * 0.56, W * 0.24, W * 0.2, u * 0.035); ctx.fill();
      rr(wx - W * 0.12, W * 0.36, W * 0.24, W * 0.2, u * 0.035); ctx.fill();
    });

    /* 차체 */
    var body = ctx.createLinearGradient(0, -W / 2, 0, W / 2);
    body.addColorStop(0, col.a);
    body.addColorStop(0.4, col.b);
    body.addColorStop(1, col.c);
    ctx.fillStyle = body;
    rr(-L / 2, -W / 2, L, W, W * 0.32);
    ctx.fill();
    ctx.strokeStyle = col.d;
    ctx.lineWidth = Math.max(1, u * 0.022 * scale);
    ctx.stroke();

    /* 지붕 하이라이트 */
    ctx.fillStyle = 'rgba(255,255,255,.16)';
    rr(-L * 0.42, -W * 0.36, L * 0.3, W * 0.3, W * 0.1); ctx.fill();

    var glass = '#e9f6ff';
    if (car.kind === 'convertible') {
      /* 오픈카: 열린 실내 + 두 좌석 + 운전자 */
      ctx.fillStyle = '#b34357';
      rr(-L * 0.26, -W * 0.3, L * 0.44, W * 0.6, W * 0.16); ctx.fill();
      ctx.fillStyle = '#7c2434';
      rr(-L * 0.2, -W * 0.24, L * 0.1, W * 0.48, W * 0.1); ctx.fill();
      ctx.fillStyle = '#ffe0c4';
      ctx.beginPath(); ctx.arc(-L * 0.08, 0, W * 0.14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#57423a';
      ctx.beginPath(); ctx.arc(-L * 0.08, 0, W * 0.14, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
      /* 앞유리 */
      ctx.fillStyle = glass;
      rr(L * 0.22, -W * 0.32, L * 0.06, W * 0.64, W * 0.12); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      rr(-L * 0.44, -W * 0.1, L * 0.82, W * 0.06, W * 0.03); ctx.fill();
    } else if (car.kind === 'bus') {
      ctx.fillStyle = glass;
      for (var b = 0; b < 4; b++) {
        rr(-L * 0.36 + b * L * 0.19, -W * 0.44, L * 0.13, W * 0.16, W * 0.06); ctx.fill();
        rr(-L * 0.36 + b * L * 0.19, W * 0.28, L * 0.13, W * 0.16, W * 0.06); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      rr(-L * 0.36, -W * 0.16, L * 0.72, W * 0.06, W * 0.03); ctx.fill();
      ctx.fillStyle = glass;
      rr(L * 0.34, -W * 0.32, L * 0.06, W * 0.64, W * 0.12); ctx.fill();
    } else if (car.kind === 'truck') {
      /* 적재함 */
      ctx.fillStyle = 'rgba(255,255,255,.3)';
      rr(-L * 0.44, -W * 0.4, L * 0.52, W * 0.8, W * 0.08); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.22)';
      ctx.lineWidth = Math.max(1, u * 0.022);
      rr(-L * 0.44, -W * 0.4, L * 0.52, W * 0.8, W * 0.08); ctx.stroke();
      for (var t = 0; t < 3; t++) {
        ctx.beginPath();
        ctx.moveTo(-L * 0.44 + (t + 1) * L * 0.13, -W * 0.38);
        ctx.lineTo(-L * 0.44 + (t + 1) * L * 0.13, W * 0.38);
        ctx.stroke();
      }
      /* 운전석 */
      ctx.fillStyle = glass;
      rr(L * 0.14, -W * 0.24, L * 0.09, W * 0.48, W * 0.1); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.12)';
      rr(L * 0.05, -W * 0.3, L * 0.05, W * 0.6, W * 0.04); ctx.fill();
    } else {
      /* 승용차·택시: 앞유리 - 지붕 - 뒷유리 */
      ctx.fillStyle = glass;
      rr(L * 0.14, -W * 0.34, L * 0.12, W * 0.68, W * 0.14); ctx.fill();
      rr(-L * 0.32, -W * 0.3, L * 0.1, W * 0.6, W * 0.12); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.2)';
      rr(-L * 0.2, -W * 0.34, L * 0.32, W * 0.68, W * 0.16); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.45)';
      rr(L * 0.16, -W * 0.28, L * 0.03, W * 0.56, W * 0.02); ctx.fill();
      if (car.kind === 'taxi') {
        /* 체커 줄무늬 */
        ctx.fillStyle = '#2f2f38';
        for (var q = 0; q < 4; q++) {
          ctx.fillRect(-L * 0.2 + q * L * 0.1, -W * 0.06, L * 0.05, W * 0.12);
        }
        ctx.fillStyle = '#f6c93f';
        rr(L * 0.0, -W * 0.56, L * 0.12, W * 0.12, W * 0.04); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.25)';
        ctx.lineWidth = Math.max(1, u * 0.015);
        rr(L * 0.0, -W * 0.56, L * 0.12, W * 0.12, W * 0.04); ctx.stroke();
      }
    }

    /* 헤드·테일 램프 */
    ctx.fillStyle = '#fff3c4';
    rr(L * 0.44, -W * 0.34, u * 0.055 * scale, W * 0.16, u * 0.02); ctx.fill();
    rr(L * 0.44, W * 0.18, u * 0.055 * scale, W * 0.16, u * 0.02); ctx.fill();
    ctx.fillStyle = '#ff5a6a';
    rr(-L * 0.49, -W * 0.32, u * 0.045 * scale, W * 0.14, u * 0.02); ctx.fill();
    rr(-L * 0.49, W * 0.18, u * 0.045 * scale, W * 0.14, u * 0.02); ctx.fill();

    if (selected) {
      ctx.strokeStyle = 'rgba(255,255,255,.95)';
      ctx.lineWidth = Math.max(2, u * 0.05);
      rr(-L / 2 - 2.5, -W / 2 - 2.5, L + 5, W + 5, W * 0.36);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* 차의 '중심'은 첫 칸의 가운데가 아니라 차체 한가운데다 */
  function carCenterUnits(car, r, c) {
    var half = car.len / 2;
    return {
      x: lotX + c + (car.dir === 'h' ? half : 0.5),
      y: lotY + r + (car.dir === 'v' ? half : 0.5)
    };
  }

  function carViewPos(i) {
    var car = G.stage.cars[i];
    var r = Math.floor(G.pos[i] / N), c = G.pos[i] % N;
    var base = carCenterUnits(car, car.r, car.c);
    var now = carCenterUnits(car, r < 0 ? car.r : r, c < 0 ? car.c : c);
    var dx = (now.x - base.x) * G.u;
    var dy = (now.y - base.y) * G.u;
    if (G.drag && G.drag.car === i) {
      if (car.dir === 'h') dx += G.drag.off;
      else dy += G.drag.off;
    }
    return { x: base.x * G.u + dx, y: base.y * G.u + dy };
  }

  var _drawnIdx = [];
  function drawCars() {
    var u = G.u;
    _drawnIdx = [];
    for (var i = 0; i < G.stage.cars.length; i++) {
      if (G.pos[i] >= OUT) continue;
      _drawnIdx.push(i);
      var car = G.stage.cars[i];
      var v = carViewPos(i);
      drawCarShape(car, v.x, v.y, 1, G.sel === i || (G.hint && G.hint.car === i));
      if (G.hint && G.hint.car === i) drawHintArrow(car, v);
    }
    /* 떠나는 차들 */
    for (var k = 0; k < G.exits.length; k++) {
      var ex = G.exits[k];
      var t = Math.min(1, (G.t - ex.t0) / ex.dur);
      var e = t * t;
      var dist = (u * (N + 2.4)) * e;
      var x = ex.x, y = ex.y;
      if (ex.dir === 'h') x += dist; else y += dist;
      ctx.globalAlpha = 1 - Math.max(0, (t - 0.65) / 0.35);
      drawCarShape(ex.car, x, y, 1, false);
      ctx.globalAlpha = 1;
      /* 속도선 */
      if (t < 0.8) {
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.55 * (1 - t)) + ')';
        ctx.lineWidth = Math.max(1.5, u * 0.03);
        for (var s = 0; s < 3; s++) {
          var off = (s - 1) * u * 0.19;
          ctx.beginPath();
          if (ex.dir === 'h') {
            ctx.moveTo(x - u * 0.9 - s * u * 0.12, y + off);
            ctx.lineTo(x - u * 0.38 - s * u * 0.12, y + off);
          } else {
            ctx.moveTo(x + off, y - u * 0.9 - s * u * 0.12);
            ctx.lineTo(x + off, y - u * 0.38 - s * u * 0.12);
          }
          ctx.stroke();
        }
      }
    }
  }

  function drawHintArrow(car, v) {
    var u = G.u;
    var t = (Math.sin(G.t * 5) + 1) / 2;
    ctx.save();
    ctx.translate(v.x, v.y);
    if (car.dir === 'v') ctx.rotate(Math.PI / 2);
    ctx.globalAlpha = 0.55 + t * 0.45;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#2f9c78';
    ctx.lineWidth = Math.max(1.5, u * 0.03);
    var ax = car.len * u * 0.5 + u * (0.24 + t * 0.1);
    for (var i = 0; i < 2; i++) {
      var x0 = ax + i * u * 0.26;
      ctx.beginPath();
      ctx.moveTo(x0, -u * 0.2);
      ctx.lineTo(x0 + u * 0.2, 0);
      ctx.lineTo(x0, u * 0.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawParts() {
    for (var i = 0; i < G.parts.length; i++) {
      var p = G.parts[i];
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (p.life / p.max), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function spawnBounce(i) {
    var car = G.stage.cars[i];
    var v = carViewPos(i);
    for (var k = 0; k < 7; k++) {
      var a = Math.random() * Math.PI * 2;
      var sp = 20 + Math.random() * 45;
      G.parts.push({
        x: v.x, y: v.y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 12,
        r: 2 + Math.random() * 3.4, life: 0.5, max: 0.5,
        color: k % 2 ? 'rgba(255,255,255,.9)' : 'rgba(120,116,130,.55)'
      });
    }
  }

  function draw() {
    var S = G.size;
    ctx.clearRect(0, 0, S, S);
    drawGround();
    drawLot();
    var blocks = G.stage ? (G.stage.blocks || []) : [];
    for (var b = 0; b < blocks.length; b++) drawBlocked(blocks[b]);
    if (G.stage) drawCars();
    drawParts();
  }

  /* ---------------- 루프 ---------------- */
  var lastT = 0;
  function loop(ts) {
    var dt = Math.min(0.05, (ts - lastT) / 1000 || 0.016);
    lastT = ts;
    G.t += dt;
    for (var i = G.parts.length - 1; i >= 0; i--) {
      var p = G.parts[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 140 * dt;
      if (p.life <= 0) G.parts.splice(i, 1);
    }
    for (var k = G.exits.length - 1; k >= 0; k--) {
      if (G.t - G.exits[k].t0 > G.exits[k].dur + 0.12) G.exits.splice(k, 1);
    }
    if (G.screen === 'game' && G.stage) draw();
    requestAnimationFrame(loop);
  }

  /* ---------------- 이동 ---------------- */
  function maxForward(i) {
    var pos = P.decode(G.pos);
    return P.shifts(pos, G.stage, i).fwd;
  }
  function canExit(i) {
    var pos = P.decode(G.pos);
    return P.shifts(pos, G.stage, i).exit;
  }

  function snapshot() {
    return { pos: G.pos.slice(), moves: G.moves };
  }

  function commitMove(i, dist) {
    if (dist <= 0) return;
    G.history.push(snapshot());
    G.moves++;
    G.pos = P.applyShift(G.pos, G.stage, i, dist, false);
    afterMove(i, false);
  }

  function commitExit(i) {
    G.history.push(snapshot());
    G.moves++;
    var car = G.stage.cars[i];
    var v = carViewPos(i);
    G.exits.push({ car: car, x: v.x, y: v.y, dir: car.dir, t0: G.t, dur: 0.46 });
    G.pos = P.applyShift(G.pos, G.stage, i, 0, true);
    SFX.exit();
    afterMove(i, true);
  }

  function afterMove(i, left) {
    G.hint = null;
    G.sel = -1;
    SFX.slide();
    updateHud();
    $('hud-moves').classList.remove('bump');
    void $('hud-moves').offsetWidth;
    $('hud-moves').classList.add('bump');
    checkGoal();
  }

  function toggleSound() {
    audio.on = !audio.on;
    save.sound = audio.on;
    writeSave();
    document.body.classList.toggle('muted', !audio.on);
    if (audio.on) SFX.tick();
  }

  function checkGoal() {
    if (G.cleared) return;
    var done = G.mode === 'jam' ? carsLeft() === 0 : G.pos[0] >= OUT;
    if (!done) return;
    G.cleared = true;
    var par = G.mode === 'jam' ? G.stage.parJam : G.stage.par;
    var extra = G.mode === 'jam' ? P.TUNING.JAM_STAR2_EXTRA : P.TUNING.STAR2_EXTRA;
    var st = P.stars(G.moves, par, extra);
    var map = G.mode === 'jam' ? save.jamStars : save.stars;
    var bestMap = G.mode === 'jam' ? save.jamBest : save.best;
    var prev = map[G.stageNo] || 0;
    if (st > prev) map[G.stageNo] = st;
    if (!bestMap[G.stageNo] || G.moves < bestMap[G.stageNo]) bestMap[G.stageNo] = G.moves;
    writeSave();
    G.lastWin = { stars: st, par: par, moves: G.moves, mode: G.mode, no: G.stageNo };
    var flash = document.querySelector('.flash');
    if (flash) { flash.classList.add('on'); setTimeout(function () { flash.classList.remove('on'); }, 460); }
    setTimeout(function () { SFX.win(); }, 220);
    setTimeout(function () { showPanelWin(G.lastWin); }, 520);
  }

  /* ---------------- 패널 ---------------- */
  function openPanel(html) {
    $('panel').innerHTML = html;
    $('overlay').hidden = false;
  }
  function closePanel() {
    $('overlay').hidden = true;
  }

  function starMarkup(n) {
    var out = '';
    for (var i = 0; i < 3; i++) {
      out += '<span class="' + (i < n ? 'on pop' : '') + '" style="animation-delay:' + (i * 0.12) + 's">★</span>';
    }
    return out;
  }

  function showPanelWin(w) {
    var stage = G.stage;
    var isJam = w.mode === 'jam';
    var nextNo = stage.no + 1;
    var hasNext = nextNo <= STAGES.length;
    var title = isJam ? 'Jam 올클리어!' : (w.stars === 3 ? '완벽해요!' : '탈출 성공!');
    var sub = isJam ? '주차장을 완전히 비웠어요 · ' + stage.cars.length + '대 모두 탈출'
      : (w.stars === 3 ? '최소 이동으로 정확히 풀었어요' : '쉬운 길도 있었지만 잘 빠져나왔어요');
    var html = '<h3>' + title + '</h3>' +
      '<p class="sub">' + sub + '</p>' +
      '<div class="stars">' + starMarkup(w.stars) + '</div>' +
      '<div class="stat-row">' +
      '<div class="stat">이동<b>' + w.moves + '수</b></div>' +
      '<div class="stat">최소<b>' + w.par + '수</b></div>' +
      '<div class="stat">스테이지<b>' + stage.no + '</b></div>' +
      '</div>' +
      '<div class="panel-btns">' +
      (hasNext ? '<button class="pbtn primary" data-act="next">다음 스테이지 ›</button>' : '') +
      '<button class="pbtn" data-act="retry">다시 풀기</button>' +
      '<button class="pbtn ghost" data-act="list">스테이지 목록</button>' +
      '<button class="pbtn ghost" data-act="home">홈으로</button>' +
      '</div>';
    openPanel(html);
    $('panel').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-act]');
      if (!btn) return;
      var act = btn.getAttribute('data-act');
      closePanel();
      if (act === 'next') {
        if (isJam) startStage(Math.min(STAGES.length, nextNo), 'jam');
        else startStage(nextNo, 'classic');
      } else if (act === 'retry') {
        startStage(stage.no, w.mode);
      } else if (act === 'list') {
        G.mode = w.mode;
        setMode(w.mode);
        showScreen('stages');
      } else if (act === 'home') {
        showScreen('home');
      }
    }, { once: true });
  }

  function showHelp() {
    openPanel('<h3>게임 방법</h3>' +
      '<p class="sub">주차장에서 내 차를 도로로 빼면 끝!</p>' +
      '<ul class="how-list">' +
      '<li><i>1</i><span>차를 손가락으로 <b>앞으로 쓱</b> 밀어요. 차는 앞으로만 나아가요.</span></li>' +
      '<li><i>2</i><span>가로 차는 <b>오른쪽 도로</b>, 세로 차는 <b>아래쪽 도로</b>로 나가요.</span></li>' +
      '<li><i>3</i><span>앞이 막혀 있으면 <b>톡</b> 튕겨요. 막은 차부터 앞으로 밀어 비켜 주세요.</span></li>' +
      '<li><i>4</i><span>기둥·콘은 못 움직여요. 길을 잘 골라야 해요.</span></li>' +
      '<li><i>5</i><span>도로까지 길이 트이면 그대로 <b>슝~</b> 빠져나가요.</span></li>' +
      '</ul>' +
      '<div class="panel-btns"><button class="pbtn primary" data-act="close">알겠어요</button></div>');
    $('panel').addEventListener('click', function (e) {
      if (e.target.closest('[data-act="close"]')) closePanel();
    }, { once: true });
  }

  /* ---------------- 입력 ---------------- */
  function pointToCell(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    var x = (clientX - rect.left) / rect.width * G.size;
    var y = (clientY - rect.top) / rect.height * G.size;
    var c = Math.floor(x / G.u - lotX);
    var r = Math.floor(y / G.u - lotY);
    if (r < 0 || r >= N || c < 0 || c >= N) return null;
    return { r: r, c: c, x: x, y: y };
  }

  function carAt(r, c) {
    for (var i = 0; i < G.stage.cars.length; i++) {
      if (G.pos[i] >= OUT) continue;
      var car = G.stage.cars[i];
      var rr2 = Math.floor(G.pos[i] / N), cc = G.pos[i] % N;
      var cells = P.cellsOf(car, rr2, cc);
      for (var k = 0; k < cells.length; k++) {
        if (cells[k][0] === r && cells[k][1] === c) return i;
      }
    }
    return -1;
  }

  function onDown(e) {
    if (G.over || G.cleared) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var hit = pointToCell(e.clientX, e.clientY);
    if (!hit) return;
    var i = carAt(hit.r, hit.c);
    if (i < 0) { G.sel = -1; return; }
    ac();
    var car = G.stage.cars[i];
    G.sel = i;
    G.drag = {
      car: i, id: e.pointerId,
      startX: e.clientX, startY: e.clientY,
      off: 0, moved: false, fwd: maxForward(i), exit: canExit(i)
    };
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    SFX.tick();
  }

  function onMove(e) {
    if (!G.drag || e.pointerId !== G.drag.id) return;
    var car = G.stage.cars[G.drag.car];
    var dx = e.clientX - G.drag.startX;
    var dy = e.clientY - G.drag.startY;
    var d = car.dir === 'h' ? dx : dy;
    if (Math.abs(d) > 4) G.drag.moved = true;
    var limit = G.drag.fwd * G.u + G.u * (G.drag.exit ? 0.9 : 0.18);
    G.drag.off = Math.max(-G.u * 0.16, Math.min(limit, d));
    e.preventDefault && e.preventDefault();
  }

  function onUp(e) {
    if (!G.drag || e.pointerId !== G.drag.id) return;
    var d = G.drag;
    G.drag = null;
    var car = G.stage.cars[d.car];
    if (!d.moved) {
      /* 탭: 나갈 수 있으면 나가고, 아니면 1칸 */
      if (d.exit) { commitExit(d.car); }
      else if (d.fwd > 0) { commitMove(d.car, 1); }
      else { bump(d.car); }
      return;
    }
    var cells = Math.round(Math.abs(d.off) / G.u);
    if (d.off <= 0) { bump(d.car); return; }        // 뒤로 미는 건 앞으로만!
    if (d.exit && cells >= d.fwd) { commitExit(d.car); return; }
    var dist = Math.max(0, Math.min(d.fwd, cells));
    if (dist <= 0) { bump(d.car); return; }
    commitMove(d.car, dist);
    void car;
  }

  function bump(i) {
    SFX.bump();
    spawnBounce(i);
    showToast(pick(['톡!', '앞이 막혔어요', '쓱!', '비켜 줄 차가 필요해요']));
    var car = G.stage.cars[i];
    void car;
  }

  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

  var toastTimer = null;
  function showToast(text) {
    elToast.textContent = text;
    elToast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { elToast.classList.remove('on'); }, 780);
  }

  /* ---------------- 도구 ---------------- */
  function undo() {
    if (G.cleared && !G.history.length) return;
    if (!G.history.length) return;
    var h = G.history.pop();
    G.pos = h.pos;
    G.moves = h.moves;
    G.cleared = false;
    G.hint = null;
    SFX.tick();
    updateHud();
  }

  function restart() {
    G.pos = P.initState(G.stage);
    G.moves = 0;
    G.history = [];
    G.cleared = false;
    G.hint = null;
    G.sel = -1;
    G.exits = [];
    updateHud();
    showToast('처음부터');
    SFX.tick();
  }

  function hint() {
    var mode = G.mode;
    var h = P.nextHint(G.stage, G.pos, mode);
    if (!h) {
      /* 이미 풀 수 있거나 계산이 큰 경우: 지금 나갈 수 있는 차를 알려 준다 */
      for (var i = 0; i < G.stage.cars.length; i++) {
        if (G.pos[i] < OUT && canExit(i)) {
          h = { car: i, dist: 0, exit: true };
          break;
        }
      }
    }
    if (!h) { showToast('지금은 힌트가 없어요'); return; }
    G.hint = h;
    var car = G.stage.cars[h.car];
    var name = h.car === 0 ? '내 차' : car.kind === 'bus' || car.kind === 'truck' ? '큰 차' : '차';
    $('tip').textContent = h.exit ? name + '를 도로로 쓱 빼면 돼요!' : name + '를 앞으로 ' + h.dist + '칸 밀어 보세요';
    $('btn-hint').classList.add('hint-on');
    setTimeout(function () { $('btn-hint').classList.remove('hint-on'); }, 1600);
    SFX.hint();
  }

  /* ---------------- 이벤트 연결 ---------------- */
  $('btn-stages').addEventListener('click', function () { G.mode = 'classic'; setMode('classic'); showScreen('stages'); ac(); SFX.tick(); });
  $('btn-jam').addEventListener('click', function () { G.mode = 'jam'; setMode('jam'); showScreen('stages'); ac(); SFX.tick(); });
  $('btn-endless').addEventListener('click', function () { startEndless(); ac(); });
  $('btn-back-home').addEventListener('click', function () { showScreen('home'); SFX.tick(); });
  $('btn-home').addEventListener('click', function () { showScreen('home'); SFX.tick(); });
  $('btn-help').addEventListener('click', showHelp);
  $('btn-sound-home').addEventListener('click', toggleSound);
  $('btn-sound').addEventListener('click', toggleSound);
  $('tab-classic').addEventListener('click', function () { setMode('classic'); SFX.tick(); });
  $('tab-jam').addEventListener('click', function () { setMode('jam'); SFX.tick(); });
  $('btn-undo').addEventListener('click', undo);
  $('btn-reset').addEventListener('click', restart);
  $('btn-hint').addEventListener('click', hint);

  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove, { passive: false });
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);

  window.addEventListener('keydown', function (e) {
    if (G.screen !== 'game' || !G.stage) return;
    var key = e.key;
    if (key === 'ArrowRight' || key === 'ArrowDown') {
      e.preventDefault();
      var k = G.sel >= 0 ? G.sel : 0;
      var car = G.stage.cars[k];
      var want = car.dir === 'h' ? 'ArrowRight' : 'ArrowDown';
      if (key !== want) return;
      if (canExit(k)) commitExit(k);
      else if (maxForward(k) > 0) commitMove(k, 1);
      else bump(k);
    } else if (key === 'ArrowLeft' || key === 'ArrowUp') {
      var k2 = G.sel >= 0 ? G.sel : 0;
      bump(k2);
    } else if (key === 'Tab') {
      e.preventDefault();
      var live = [];
      for (var i = 0; i < G.stage.cars.length; i++) if (G.pos[i] < OUT) live.push(i);
      if (live.length) {
        var idx = live.indexOf(G.sel);
        G.sel = live[(idx + 1) % live.length];
      }
    } else if (key === 'z' || key === 'Z') {
      undo();
    } else if (key === 'r' || key === 'R') {
      restart();
    } else if (key === 'h' || key === 'H') {
      hint();
    } else if (key === 'Escape') {
      closePanel();
    }
  });

  window.addEventListener('resize', function () { if (G.screen === 'game') fit(); });

  /* ---------------- 무한 퍼즐 ---------------- */
  var endless = { level: 1, seed: 0, streak: 0 };
  function startEndless() {
    endless.level = 1;
    endless.seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
    endless.streak = 0;
    nextEndless();
  }
  function nextEndless() {
    var st = P.genEndless(endless.level, endless.seed + endless.level * 7919);
    st.no = 0;
    st.name = '무한 ' + endless.level;
    st.tip = endless.level <= 2 ? '끝없이 이어지는 퍼즐! 내 차를 도로로 빼면 다음 판이 열려요.' : '';
    G.mode = 'classic';
    G.stageNo = 0;
    G.stage = st;
    G.pos = P.initState(st);
    G.moves = 0;
    G.history = [];
    G.cleared = false;
    G.hint = null;
    G.sel = -1;
    G.drag = null;
    G.exits = [];
    G.over = false;
    showScreen('game');
    $('hud-title').textContent = '무한 퍼즐 Lv.' + endless.level;
    $('hud-mode').textContent = '무한' + (endless.streak > 0 ? ' · 연속 ' + endless.streak : '');
    $('hud-mode').classList.remove('jam');
    $('hud-par').textContent = st.par;
    $('tip').textContent = st.tip || ('Lv.' + endless.level + ' · 내 차를 도로로 빼면 다음 퍼즐!');
    updateHud();
    fit();
  }
  function endlessWin() {
    endless.streak++;
    var html = '<h3>무한 퍼즐 클리어!</h3>' +
      '<p class="sub">Lv.' + endless.level + ' 탈출 · 연속 ' + endless.streak + '판</p>' +
      '<div class="stars">' + starMarkup(P.stars(G.moves, G.stage.par)) + '</div>' +
      '<div class="stat-row"><div class="stat">이동<b>' + G.moves + '수</b></div>' +
      '<div class="stat">최소<b>' + G.stage.par + '수</b></div></div>' +
      '<div class="panel-btns"><button class="pbtn primary" data-act="next">다음 퍼즐 ›</button>' +
      '<button class="pbtn ghost" data-act="home">홈으로</button></div>';
    openPanel(html);
    $('panel').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      closePanel();
      if (b.getAttribute('data-act') === 'next') { endless.level++; nextEndless(); }
      else showScreen('home');
    }, { once: true });
  }

  /* 무한 퍼즐은 자체 승리 처리가 필요하다 */
  var origCheckGoal = checkGoal;
  checkGoal = function () {
    if (G.cleared) return;
    if (G.stageNo === 0) {
      if (G.pos[0] >= OUT) {
        G.cleared = true;
        setTimeout(function () { SFX.win(); endlessWin(); }, 460);
      }
      return;
    }
    origCheckGoal();
  };

  /* ---------------- 테스트 훅 ---------------- */
  window.PARK_TEST = {
    state: function () {
      return {
        screen: G.screen, mode: G.mode, stage: G.stageNo, moves: G.moves,
        cleared: G.cleared, left: G.stage ? carsLeft() : 0,
        pos: G.pos.slice(), stagePar: G.stage ? G.stage.par : 0,
        stageParJam: G.stage ? G.stage.parJam : 0, hint: G.hint,
        selected: G.sel, cars: G.stage ? G.stage.cars.length : 0,
        level: endless.level, streak: endless.streak
      };
    },
    layout: function () {
      var wrap = $('stage-wrap');
      var cv = canvas.getBoundingClientRect();
      return {
        docW: document.documentElement.scrollWidth,
        docH: document.documentElement.scrollHeight,
        winW: window.innerWidth, winH: window.innerHeight,
        cvW: cv.width, cvH: cv.height,
        wrapW: wrap.clientWidth, wrapH: wrap.clientHeight,
        hudBottom: $('hud-title').getBoundingClientRect().bottom,
        tipTop: $('tip').getBoundingClientRect().top,
        stageTop: $('hud-title').getBoundingClientRect().top
      };
    },
    startStage: startStage,
    setMode: setMode,
    showScreen: showScreen,
    cellCenter: function (r, c) { var p = cellCenter(r, c); return { x: p.x, y: p.y }; },
    carPos: function (i) { return { p: G.pos[i], r: Math.floor(G.pos[i] / N), c: G.pos[i] % N }; },
    shiftInfo: function (i) {
      var pos = P.decode(G.pos);
      var sh = P.shifts(pos, G.stage, i);
      return { fwd: sh.fwd, exit: sh.exit };
    },
    tipText: function () { return $('tip').textContent; },
    panelText: function () { return $('panel').textContent; },
    dockTop: function () { return $('btn-undo').getBoundingClientRect().top; },
    carCenter: function (i) {
      var v = carViewPos(i); return { x: v.x, y: v.y };
    },
    cssPoint: function (x, y) {
      var rect = canvas.getBoundingClientRect();
      return { x: rect.left + x / G.size * rect.width, y: rect.top + y / G.size * rect.height };
    },
    applySolution: function (mode) {
      var res = P.solve(G.stage, mode || G.mode, G.pos);
      for (var i = 0; i < res.path.length; i++) {
        var m = res.path[i];
        if (m[2]) commitExit(m[0]); else commitMove(m[0], m[1]);
      }
      return res.par;
    },
    moves: function (i, dist) { commitMove(i, dist); },
    exitCar: function (i) { commitExit(i); },
    hint: hint,
    undo: undo,
    restart: restart,
    save: function () { return JSON.parse(JSON.stringify(save)); },
    clearSave: function () { try { localStorage.removeItem(KEY); } catch (e) { } loadSave(); },
    setAudio: function (on) { audio.on = on; },
    stageData: function () {
      return { cars: G.stage.cars, blocks: G.stage.blocks, par: G.stage.par, parJam: G.stage.parJam };
    },
    tick: function () { return G.t; },
    exits: function () { return G.exits.length; },
    drawnIdx: function () { return _drawnIdx.slice(); },
    drawn: function () {
      var n = 0;
      for (var i = 0; i < G.stage.cars.length; i++) if (G.pos[i] < OUT) n++;
      return n;
    },
    nextEndless: nextEndless,
    endlessLevel: function () { return endless.level; },
    solve: function (mode, start) { return P.solve(G.stage, mode, start || G.pos); }
  };

  /* ---------------- 시작 ---------------- */
  document.body.classList.toggle('muted', !audio.on);
  renderHome();
  renderStageGrid();
  fit();
  requestAnimationFrame(loop);
})();
