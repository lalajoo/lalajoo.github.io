/* ===========================================================================
   🏰 오솔길 타워 디펜스 · PATH DEFENSE — game.js
   화면 전환 · 캔버스 일러스트 · 입력 · 소리 · 저장 UI
   =========================================================================== */
(function () {
  'use strict';
  const PD = window.PD;
  const W = PD.WORLD_W, H = PD.WORLD_H, CELL = PD.CELL;
  const $ = (id) => document.getElementById(id);

  /* 타워 아이콘 — 폰트 그림문자 대신 어디서나 같은 모양의 작은 SVG */
  const TICON = {
    archer: '<svg viewBox="0 0 24 24" class="ticon" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#eaf7dd" stroke="#6cae5a" stroke-width="2"/><path d="M7.5 16.5L16.5 7.5M16.5 7.5h-5.2M16.5 7.5v5.2" fill="none" stroke="#548b3e" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    cannon: '<svg viewBox="0 0 24 24" class="ticon" aria-hidden="true"><circle cx="11" cy="14" r="6.4" fill="#8b7f6d" stroke="#6b6157" stroke-width="2"/><path d="M13.5 8.4c.2-2 2-2.2 2.2-4.2" fill="none" stroke="#c4823f" stroke-width="2" stroke-linecap="round"/><circle cx="16.6" cy="3.6" r="1.7" fill="#ffb84d"/></svg>',
    mage: '<svg viewBox="0 0 24 24" class="ticon" aria-hidden="true"><path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.3l6.1-.7z" fill="#a691ea" stroke="#7b64c4" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    frost: '<svg viewBox="0 0 24 24" class="ticon" aria-hidden="true"><g stroke="#4fa9cc" stroke-width="2.2" stroke-linecap="round"><path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/></g><circle cx="12" cy="12" r="2.2" fill="#bfe9f8"/></svg>',
  };

  const S = {
    save: PD.reloadSave(),
    screen: 'home',
    game: null,
    selected: null,       // [c,r]
    meteorArm: false,
    paused: false,
    loopOn: true,
    last: 0,
    raf: 0,
    base: null,           // 배경 캐시 캔버스
    hover: null,
    resultShown: false,
    lastWaveSeen: 0,
    t: 0,
  };

  /* =====================================================================
     소리 — Web Audio 합성 (외부 파일 없음)
     ===================================================================== */
  const Sound = {
    ctx: null,
    muted: !!S.save.mute,
    budget: 12,
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    tone(freq, dur, type, vol, slideTo, delay) {
      const c = this.ctx;
      if (!c) return;
      const t0 = c.currentTime + (delay || 0);
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.12, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(c.destination);
      o.start(t0); o.stop(t0 + dur + 0.03);
    },
    noise(dur, vol, cutoff) {
      const c = this.ctx;
      if (!c) return;
      const len = Math.floor(c.sampleRate * dur);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buf;
      const f = c.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = cutoff || 900;
      const g = c.createGain(); g.gain.value = vol || 0.14;
      src.connect(f).connect(g).connect(c.destination);
      src.start();
    },
    play(name) {
      if (this.muted) return;
      if (!this.ensure()) return;
      switch (name) {
        case 'bow': this.tone(680, 0.07, 'triangle', 0.07, 380); break;
        case 'cannon': this.noise(0.16, 0.11, 700); this.tone(120, 0.16, 'sine', 0.1, 60); break;
        case 'magic': this.tone(880, 0.08, 'triangle', 0.06, 1180); this.tone(1180, 0.1, 'sine', 0.04, 1560, 0.05); break;
        case 'frost': this.tone(1420, 0.12, 'sine', 0.05, 980); break;
        case 'coin': if (this.budget <= 0) return; this.budget--; this.tone(980, 0.06, 'triangle', 0.05); this.tone(1420, 0.07, 'triangle', 0.04, null, 0.05); break;
        case 'pop': if (this.budget <= 0) return; this.budget--; this.tone(320, 0.09, 'sine', 0.06, 150); break;
        case 'build': this.tone(420, 0.09, 'triangle', 0.07, 620); this.noise(0.08, 0.05, 500); break;
        case 'upgrade': this.tone(620, 0.08, 'triangle', 0.07); this.tone(820, 0.08, 'triangle', 0.06, null, 0.07); this.tone(1080, 0.12, 'triangle', 0.06, null, 0.14); break;
        case 'sell': this.tone(520, 0.1, 'triangle', 0.06, 300); break;
        case 'gate': this.tone(170, 0.24, 'sawtooth', 0.07, 80); this.noise(0.18, 0.08, 400); break;
        case 'wave': this.tone(330, 0.14, 'sine', 0.07); this.tone(440, 0.18, 'sine', 0.07, null, 0.12); break;
        case 'click': this.tone(560, 0.05, 'sine', 0.04); break;
        case 'skill': this.tone(220, 0.25, 'sawtooth', 0.06, 90); this.noise(0.3, 0.1, 600); break;
        case 'win': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.07, null, i * 0.12)); break;
        case 'lose': [440, 370, 294, 220].forEach((f, i) => this.tone(f, 0.24, 'sine', 0.07, null, i * 0.14)); break;
        default: break;
      }
    },
    setMuted(v) {
      this.muted = !!v;
      S.save.mute = this.muted;
      PD.writeSave(S.save);
      $('mute-ico').textContent = this.muted ? '🔇' : '🔊';
      $('mute-home-ico').textContent = this.muted ? '🔇' : '🔊';
    },
  };
  setInterval(() => { Sound.budget = Math.min(12, Sound.budget + 3); }, 120);
  Sound.setMuted(Sound.muted);

  /* =====================================================================
     화면
     ===================================================================== */
  function showScreen(name) {
    S.screen = name;
    ['home', 'stages', 'play'].forEach((n) => {
      $('screen-' + n).classList.toggle('is-active', n === name);
    });
    if (name === 'home') renderHome();
    if (name === 'stages') renderStages();
    if (name === 'play') { layoutCanvas(); }
    if (name !== 'play') { $('panel').classList.add('hidden'); }
  }

  function renderHome() {
    const s = PD.loadSave(); S.save = s;
    $('home-stars').textContent = '★ ' + PD.totalStars(s);
    $('home-best').textContent = '최고 ' + (s.endlessBest || 0) + ' 웨이브';
    const cleared = Object.keys(s.stars).filter((k) => s.stars[k] > 0).length;
    $('screen-home').dataset.cleared = String(cleared);
  }

  function starsHtml(n, max) {
    max = max || 3;
    let out = '';
    for (let i = 0; i < max; i++) out += i < n ? '★' : '<span class="off">★</span>';
    return out;
  }

  function renderStages() {
    const s = PD.loadSave(); S.save = s;
    $('stage-stars').textContent = '★ ' + PD.totalStars(s);
    const list = $('stage-list');
    list.innerHTML = '';
    PD_STAGES.stages.forEach((st) => {
      const unlocked = PD.isUnlocked(s, st.n);
      const got = s.stars[String(st.n)] || 0;
      const b = document.createElement('button');
      b.className = 'stage-card ' + st.biome + (unlocked ? '' : ' locked');
      b.dataset.stage = String(st.n);
      b.innerHTML =
        '<span class="no">STAGE ' + String(st.n).padStart(2, '0') + ' · ' + PD_STAGES.biomes[st.biome].label + '</span>' +
        '<span class="nm">' + st.name + '</span>' +
        '<span class="st">' + starsHtml(got) + '</span>' +
        (unlocked ? '' : '<span class="lock">🔒</span>');
      b.addEventListener('click', () => {
        Sound.play('click');
        if (!unlocked) { toast('앞 오솔길을 먼저 지켜야 열려요'); return; }
        startStage(st.n);
      });
      list.appendChild(b);
    });
  }

  /* =====================================================================
     게임 시작
     ===================================================================== */
  function startStage(n) {
    const g = PD.newGame('campaign', n);
    beginGame(g);
  }

  function startEndless() {
    const g = PD.newGame('endless', 1, (S.save.endlessRuns || 0) % 15);
    beginGame(g);
  }

  function beginGame(g) {
    S.game = g;
    S.selected = null;
    S.meteorArm = false;
    S.paused = false;
    S.resultShown = false;
    S.lastWaveSeen = 0;
    S.last = 0;
    Sound.ensure();
    buildBase();
    showScreen('play');
    $('pause').classList.add('hidden');
    $('result').classList.add('hidden');
    $('panel').classList.add('hidden');
    $('toast').classList.remove('show');
    updateHud(true);
    toast(g.mode === 'endless' ? '무한 서바이벌 — 오솔길이 이어져요!' : g.stage.name + ' — 빈 터를 눌러 타워를 세워요');
    if (!S.raf) loop(0);
  }

  /* =====================================================================
     캔버스 배경 (스테이지마다 한 번 그려 캐시)
     ===================================================================== */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const cx = (c) => c * CELL + CELL / 2;
  const cy = (r) => r * CELL + CELL / 2;

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function buildBase() {
    const g = S.game;
    const bio = PD_STAGES.biomes[g.biome];
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const b = cv.getContext('2d');
    const rnd = mulberry32(700 + g.stageNo * 131 + (g.mode === 'endless' ? 7 : 0));

    // 잔디
    const grad = b.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, bio.grass[2]);
    grad.addColorStop(0.55, bio.grass[0]);
    grad.addColorStop(1, bio.grass[1]);
    b.fillStyle = grad;
    b.fillRect(0, 0, W, H);

    // 잔디 결
    for (let i = 0; i < 260; i++) {
      const x = rnd() * W, y = rnd() * H;
      b.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.16)' : 'rgba(96,140,60,.07)';
      b.beginPath();
      b.ellipse(x, y, 10 + rnd() * 26, 4 + rnd() * 8, rnd() * 3, 0, Math.PI * 2);
      b.fill();
    }
    // 작은 풀포기
    for (let i = 0; i < 90; i++) {
      const x = rnd() * W, y = rnd() * H;
      b.strokeStyle = bio.tuft || 'rgba(90,140,60,.28)';
      b.globalAlpha = 0.32;
      b.lineWidth = 2;
      b.beginPath();
      b.moveTo(x, y); b.quadraticCurveTo(x + 4, y - 9, x + 1, y - 14);
      b.stroke();
    }
    b.globalAlpha = 1;

    // 오솔길
    const pts = g.path.points;
    const line = (w, color, alpha) => {
      b.globalAlpha = alpha == null ? 1 : alpha;
      b.strokeStyle = color;
      b.lineWidth = w;
      b.lineJoin = 'round';
      b.lineCap = 'round';
      b.beginPath();
      b.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) b.lineTo(pts[i].x, pts[i].y);
      b.stroke();
      b.globalAlpha = 1;
    };
    // 길 아래 그림자로 살짝 떠 보이게
    b.save();
    b.translate(0, 6);
    line(54, 'rgba(120, 96, 62, .16)');
    b.restore();
    line(58, bio.edge, 0.5);
    line(50, bio.path, 1);
    line(34, bio.pathIn, 0.95);
    line(10, 'rgba(255,255,255,.10)');

    // 자갈
    let acc = 30;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], c = pts[i];
      const len = Math.hypot(c.x - a.x, c.y - a.y);
      let d = acc;
      while (d < len) {
        const t = d / len;
        const x = a.x + (c.x - a.x) * t + (rnd() - 0.5) * 22;
        const y = a.y + (c.y - a.y) * t + (rnd() - 0.5) * 22;
        b.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.5)' : 'rgba(150,120,84,.35)';
        b.beginPath();
        b.ellipse(x, y, 2.4 + rnd() * 3, 1.8 + rnd() * 2.4, rnd() * 3, 0, Math.PI * 2);
        b.fill();
        d += 26 + rnd() * 22;
      }
      acc = 0;
    }

    // 출발 표지판
    const start = pts[0];
    drawSign(b, start.x, 26);
    // 성문
    drawGate(b, pts[pts.length - 1].x, pts[pts.length - 1].y);

    // 화산이면 뜨거운 균열을 몇 줄
    if (g.biome === 'volcano') {
      for (let i = 0; i < 9; i++) {
        const x = 40 + rnd() * (W - 80), y = 60 + rnd() * (H - 140);
        b.strokeStyle = 'rgba(242, 132, 82, .55)';
        b.lineWidth = 4;
        b.lineCap = 'round';
        b.beginPath();
        b.moveTo(x - 26, y - 8);
        b.lineTo(x - 8, y + 4);
        b.lineTo(x + 6, y - 6);
        b.lineTo(x + 26, y + 6);
        b.stroke();
        b.strokeStyle = 'rgba(255, 214, 148, .75)';
        b.lineWidth = 1.6;
        b.stroke();
      }
    }

    // 나무 · 바위 · 꽃
    g.stage.deco.forEach((d) => {
      const x = cx(d.c) + (rnd() - 0.5) * 10;
      const y = cy(d.r) + (rnd() - 0.5) * 10;
      if (d.k === 'tree') drawTree(b, x, y, d.s, d.v);
      else if (d.k === 'pine') drawPine(b, x, y, d.s, d.v);
      else if (d.k === 'cactus') drawCactus(b, x, y, d.s, d.v);
      else if (d.k === 'rock') drawRock(b, x, y, d.s, d.v);
      else drawFlower(b, x, y, d.s, d.v);
    });

    S.base = cv;
  }

  function drawSign(b, x, y) {
    b.fillStyle = 'rgba(90,70,40,.18)';
    b.beginPath(); b.ellipse(x, y + 20, 26, 7, 0, 0, Math.PI * 2); b.fill();
    b.fillStyle = '#b1834f';
    roundRect(b, x - 3, y - 12, 6, 30, 3); b.fill();
    b.fillStyle = '#e6c68e';
    roundRect(b, x - 26, y - 26, 52, 22, 6); b.fill();
    b.strokeStyle = '#c39c63'; b.lineWidth = 2; b.stroke();
    b.fillStyle = '#8a6335';
    b.font = 'bold 13px system-ui, sans-serif';
    b.textAlign = 'center'; b.textBaseline = 'middle';
    b.fillText('출발', x, y - 14);
  }

  function drawGate(b, x, y) {
    const w = 168, h = 74;
    const top = Math.min(H - h - 2, y - 18);
    b.fillStyle = 'rgba(90,70,40,.2)';
    b.beginPath(); b.ellipse(x, H - 6, w * 0.62, 12, 0, 0, Math.PI * 2); b.fill();
    // 성벽
    b.fillStyle = '#e9dcc2';
    roundRect(b, x - w / 2, top, w, h + 14, 12); b.fill();
    b.strokeStyle = '#cbb491'; b.lineWidth = 3; b.stroke();
    // 벽돌 결
    b.strokeStyle = 'rgba(180,158,124,.55)'; b.lineWidth = 1.5;
    for (let i = 1; i < 4; i++) {
      b.beginPath(); b.moveTo(x - w / 2 + 6, top + (h / 4) * i); b.lineTo(x + w / 2 - 6, top + (h / 4) * i); b.stroke();
    }
    // 문
    b.fillStyle = '#a9744a';
    b.beginPath();
    b.moveTo(x - 28, top + h);
    b.lineTo(x - 28, top + 26);
    b.quadraticCurveTo(x, top - 2, x + 28, top + 26);
    b.lineTo(x + 28, top + h);
    b.closePath(); b.fill();
    b.strokeStyle = '#8a5b34'; b.lineWidth = 3; b.stroke();
    b.strokeStyle = 'rgba(255,235,200,.5)'; b.lineWidth = 1.5;
    for (let i = -1; i <= 1; i++) {
      b.beginPath(); b.moveTo(x + i * 14, top + h); b.lineTo(x + i * 14, top + 25); b.stroke();
    }
    // 깃발
    [[-1, '#f28b72'], [1, '#8fce6b']].forEach(([sdx, col]) => {
      const px = x + sdx * (w / 2 - 10);
      b.strokeStyle = '#b1834f'; b.lineWidth = 3;
      b.beginPath(); b.moveTo(px, top + 6); b.lineTo(px, top - 26); b.stroke();
      b.fillStyle = col;
      b.beginPath();
      b.moveTo(px, top - 26); b.lineTo(px + sdx * 20, top - 20); b.lineTo(px, top - 12);
      b.closePath(); b.fill();
    });
  }

  function drawTree(b, x, y, s, v) {
    s = s || 1;
    b.save(); b.translate(x, y); b.scale(s, s);
    b.fillStyle = 'rgba(70,50,30,.14)';
    b.beginPath(); b.ellipse(0, 12, 16, 6, 0, 0, Math.PI * 2); b.fill();
    b.fillStyle = '#a97a4d';
    roundRect(b, -4, -2, 8, 16, 3); b.fill();
    const cols = ['#6cbf55', '#5cae49', '#7fce62'];
    b.fillStyle = cols[v % 3];
    b.beginPath(); b.arc(-8, -8, 12, 0, Math.PI * 2); b.fill();
    b.beginPath(); b.arc(8, -9, 11, 0, Math.PI * 2); b.fill();
    b.beginPath(); b.arc(0, -18, 13, 0, Math.PI * 2); b.fill();
    b.fillStyle = 'rgba(255,255,255,.22)';
    b.beginPath(); b.arc(-3, -21, 6, 0, Math.PI * 2); b.fill();
    b.restore();
  }

  function drawPine(b, x, y, s, v) {
    s = s || 1;
    b.save(); b.translate(x, y); b.scale(s, s);
    b.fillStyle = 'rgba(70,50,30,.12)';
    b.beginPath(); b.ellipse(0, 12, 14, 5, 0, 0, Math.PI * 2); b.fill();
    b.fillStyle = '#a97a4d';
    roundRect(b, -3, 0, 6, 13, 2); b.fill();
    const cols = ['#63a98c', '#579c80', '#6db598'];
    for (let i = 0; i < 3; i++) {
      const wd = 18 - i * 4, yy = 4 - i * 11;
      b.fillStyle = cols[(v + i) % 3];
      b.beginPath(); b.moveTo(0, yy - 16); b.lineTo(wd, yy); b.lineTo(-wd, yy); b.closePath(); b.fill();
      b.fillStyle = 'rgba(255,255,255,.75)';
      b.beginPath(); b.moveTo(0, yy - 16); b.lineTo(wd * 0.55, yy - 5); b.lineTo(-wd * 0.55, yy - 5); b.closePath(); b.fill();
    }
    b.restore();
  }

  function drawCactus(b, x, y, s, v) {
    s = s || 1;
    b.save(); b.translate(x, y); b.scale(s, s);
    b.fillStyle = 'rgba(120,90,40,.12)';
    b.beginPath(); b.ellipse(0, 14, 12, 5, 0, 0, Math.PI * 2); b.fill();
    b.fillStyle = ['#77b268', '#6aa75c'][v % 2];
    roundRect(b, -7, -18, 14, 32, 7); b.fill();
    roundRect(b, -18, -8, 10, 8, 4); b.fill();
    roundRect(b, -18, -8, 6, 16, 3); b.fill();
    roundRect(b, 8, -2, 10, 7, 3.5); b.fill();
    roundRect(b, 12, -12, 6, 14, 3); b.fill();
    b.fillStyle = 'rgba(255,255,255,.28)';
    roundRect(b, -3, -15, 3, 24, 2); b.fill();
    b.fillStyle = '#f6a1b9';
    b.beginPath(); b.arc(0, -19, 3.4, 0, Math.PI * 2); b.fill();
    b.restore();
  }

  function drawRock(b, x, y, s, v) {
    s = s || 1;
    b.save(); b.translate(x, y); b.scale(s, s);
    b.fillStyle = 'rgba(90,60,40,.14)';
    b.beginPath(); b.ellipse(0, 10, 16, 5, 0, 0, Math.PI * 2); b.fill();
    b.fillStyle = ['#b99a86', '#ab8b78', '#c6a892'][v % 3];
    b.beginPath();
    b.moveTo(-14, 8); b.lineTo(-9, -9); b.lineTo(3, -13); b.lineTo(14, -2); b.lineTo(11, 8);
    b.closePath(); b.fill();
    b.fillStyle = 'rgba(255,255,255,.25)';
    b.beginPath(); b.moveTo(-9, -9); b.lineTo(3, -13); b.lineTo(1, -4); b.lineTo(-7, -3); b.closePath(); b.fill();
    b.restore();
  }

  function drawFlower(b, x, y, s, v) {
    s = s || 1;
    const cols = ['#ffd166', '#f7a1c4', '#ffffff', '#b9a7f0'];
    b.save(); b.translate(x, y); b.scale(s, s);
    b.strokeStyle = 'rgba(90,140,60,.6)'; b.lineWidth = 2;
    b.beginPath(); b.moveTo(0, 6); b.lineTo(0, -2); b.stroke();
    b.fillStyle = cols[v % cols.length];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      b.beginPath(); b.arc(Math.cos(a) * 4.2, -4 + Math.sin(a) * 4.2, 2.8, 0, Math.PI * 2); b.fill();
    }
    b.fillStyle = '#ffb703';
    b.beginPath(); b.arc(0, -4, 2, 0, Math.PI * 2); b.fill();
    b.restore();
  }

  /* =====================================================================
     본 그리기
     ===================================================================== */
  let ctx = null, view = { scale: 1, ox: 0, oy: 0 };

  function layoutCanvas() {
    const cv = $('board'), wrap = $('board-wrap');
    if (!cv || !wrap || !cv.width) return;
    const rect = wrap.getBoundingClientRect();
    const availW = Math.max(80, rect.width - 12);
    const availH = Math.max(80, rect.height - 12);
    const scale = Math.min(availW / W, availH / H);
    const cssW = Math.floor(W * scale), cssH = Math.floor(H * scale);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.style.width = cssW + 'px';
    cv.style.height = cssH + 'px';
    cv.width = Math.round(cssW * dpr);
    cv.height = Math.round(cssH * dpr);
    ctx = cv.getContext('2d');
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
    view = { scale, cssW, cssH, ox: 0, oy: 0 };
  }

  function draw() {
    const g = S.game;
    if (!g || !ctx) return;
    const cv = $('board');
    const dpr = cv.width / (view.cssW || 1);
    ctx.setTransform(view.scale * dpr, 0, 0, view.scale * dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (S.base) ctx.drawImage(S.base, 0, 0);
    drawSlots();
    drawRange();
    g.towers.forEach(drawTower);
    g.enemies.forEach(drawEnemy);
    drawShots();
    drawEffects();
    if (S.meteorArm) drawAimHint();
  }

  function drawSlots() {
    const g = S.game;
    g.stage.slots.forEach((cell) => {
      const x = cx(cell[0]), y = cy(cell[1]);
      const used = g.towerAt(cell);
      if (used) return;
      const sel = S.selected && S.selected[0] === cell[0] && S.selected[1] === cell[1];
      ctx.save();
      ctx.translate(x, y);
      // 흙 터
      ctx.fillStyle = 'rgba(120,92,54,.16)';
      ctx.beginPath(); ctx.ellipse(0, 10, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = sel ? '#f7e8c0' : '#f0e0bd';
      roundRect(ctx, -21, -19, 42, 38, 10); ctx.fill();
      ctx.strokeStyle = sel ? '#e0a93c' : '#cdb184';
      ctx.lineWidth = sel ? 3 : 2;
      ctx.setLineDash(sel ? [] : [6, 4]);
      roundRect(ctx, -21, -19, 42, 38, 10); ctx.stroke();
      ctx.setLineDash([]);
      // 흙 결
      ctx.fillStyle = 'rgba(178,144,96,.42)';
      [[-7, -4], [6, 3], [2, -8], [-5, 7], [9, -6]].forEach(([a, b]) => {
        ctx.beginPath(); ctx.arc(a, b, 2, 0, Math.PI * 2); ctx.fill();
      });
      // 말뚝
      ctx.fillStyle = '#c39a63';
      [[-17, -15], [15, -15], [-17, 13], [15, 13]].forEach(([a, b]) => {
        roundRect(ctx, a - 2, b - 2, 4, 4, 1.5); ctx.fill();
      });
      // ＋
      ctx.strokeStyle = sel ? '#a9742c' : 'rgba(160,124,74,.8)';
      ctx.lineWidth = 3.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.moveTo(0, -6); ctx.lineTo(0, 6); ctx.stroke();
      ctx.restore();
    });
  }

  function drawRange() {
    const g = S.game;
    if (!S.selected) return;
    const t = g.towerAt(S.selected);
    if (!t) return;
    const r = PD.statsFor(t.type, t.level, g.perm).range;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx(t.c), cy(t.r), r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 244, 200, .22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(214, 168, 74, .85)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([9, 7]);
    ctx.stroke();
    ctx.restore();
  }

  function drawTower(t) {
    const x = cx(t.c), y = cy(t.r);
    const spec = PD.TOWERS[t.type];
    const bounce = t.flash > 0 ? 1 + t.flash * 0.9 : 1;
    const K = 1.3;   // 칸보다 조금 크게 그려 존재감을 준다
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(K, K);
    ctx.fillStyle = 'rgba(90,70,40,.2)';
    ctx.beginPath(); ctx.ellipse(0, 13, 20, 8, 0, 0, Math.PI * 2); ctx.fill();
    // 기단
    ctx.fillStyle = '#d9c9a8';
    ctx.beginPath(); ctx.ellipse(0, 9, 19, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c7b592';
    ctx.beginPath(); ctx.ellipse(0, 7, 19, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.scale(bounce, bounce);
    if (t.type === 'archer') drawArcherTower(t, spec);
    else if (t.type === 'cannon') drawCannonTower(t, spec);
    else if (t.type === 'mage') drawMageTower(t, spec);
    else drawFrostTower(t, spec);
    // 레벨 표시
    for (let i = 0; i < t.level; i++) {
      ctx.fillStyle = '#f5b731';
      ctx.strokeStyle = '#fff8e0';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(-8 + i * 8, -34, 3.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  function drawArcherTower(t, spec) {
    // 나무 기둥
    ctx.fillStyle = '#b98b58';
    roundRect(ctx, -9, -22, 18, 30, 4); ctx.fill();
    ctx.strokeStyle = '#9a6f42'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,235,200,.45)';
    ctx.beginPath(); ctx.moveTo(-4, -20); ctx.lineTo(-4, 6); ctx.stroke();
    // 지붕
    ctx.fillStyle = '#79bf5d';
    ctx.beginPath();
    ctx.moveTo(0, -40); ctx.lineTo(20, -22); ctx.lineTo(-20, -22); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5c9f45'; ctx.lineWidth = 2; ctx.stroke();
    // 활
    ctx.save();
    ctx.translate(0, -10);
    ctx.rotate(t.angle + Math.PI / 2);
    ctx.strokeStyle = '#8a5b34'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, -2, 11, -1.1, 1.1); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(4.9, -11.9); ctx.lineTo(0, 9); ctx.lineTo(4.9, 7.1); ctx.stroke();
    ctx.restore();
    if (t.flash > 0) glow(0, -10, 16, 'rgba(255,236,160,.7)');
  }

  function drawCannonTower(t, spec) {
    ctx.fillStyle = '#9c8f7c';
    roundRect(ctx, -16, -12, 32, 22, 6); ctx.fill();
    ctx.strokeStyle = '#7d7160'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#8a7c69';
    ctx.beginPath(); ctx.arc(0, -8, 13, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(0, -10);
    ctx.rotate(t.angle);
    ctx.fillStyle = '#6b6157';
    roundRect(ctx, -2, -5, 26, 10, 5); ctx.fill();
    ctx.fillStyle = '#4f4740';
    ctx.beginPath(); ctx.arc(24, 0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#c9a24a';
    ctx.beginPath(); ctx.arc(-12, 4, 3, 0, Math.PI * 2); ctx.fill();
    if (t.flash > 0) glow(24 * Math.cos(t.angle), -10 + 24 * Math.sin(t.angle), 16, 'rgba(255,190,110,.85)');
  }

  function drawMageTower(t, spec) {
    ctx.fillStyle = '#8f7bd6';
    ctx.beginPath();
    ctx.moveTo(-15, 6); ctx.lineTo(15, 6); ctx.lineTo(9, -20); ctx.lineTo(-9, -20);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7261b8'; ctx.lineWidth = 2; ctx.stroke();
    // 모자
    ctx.fillStyle = '#a691ea';
    ctx.beginPath();
    ctx.moveTo(-16, -20); ctx.lineTo(16, -20); ctx.lineTo(2, -42); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(2, -42, 3.5, 0, Math.PI * 2); ctx.fill();
    // 별
    ctx.fillStyle = '#fff3b0';
    star(0, -4, 4.5, 2.2);
    // 마법 구슬
    const ox = Math.cos(t.angle) * 15, oy = -12 + Math.sin(t.angle) * 8;
    ctx.fillStyle = 'rgba(190,240,255,.92)';
    ctx.beginPath(); ctx.arc(ox, oy, 5, 0, Math.PI * 2); ctx.fill();
    if (t.flash > 0) glow(ox, oy, 18, 'rgba(200,225,255,.8)');
  }

  function drawFrostTower(t, spec) {
    ctx.fillStyle = '#bfe8f6';
    ctx.beginPath(); ctx.ellipse(0, 4, 16, 8, 0, 0, Math.PI * 2); ctx.fill();
    const spikes = [[-9, 2, -4, -26], [0, 4, 2, -38], [8, 2, 12, -24]];
    spikes.forEach(([x1, y1, x2, y2], i) => {
      ctx.fillStyle = ['#8fd6ee', '#b7e9f8', '#a4e0f3'][i];
      ctx.beginPath();
      ctx.moveTo(x1 - 6, y1); ctx.lineTo(x2, y2); ctx.lineTo(x1 + 6, y1);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.5; ctx.stroke();
    });
    if (t.flash > 0) glow(0, -16, 20, 'rgba(210,245,255,.8)');
  }

  function glow(x, y, r, color) {
    const grd = ctx.createRadialGradient(x, y, 1, x, y, r);
    grd.addColorStop(0, color);
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  function star(x, y, R, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 ? r : R;
      const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  }

  function drawEnemy(e) {
    const bob = Math.sin(e.wob) * 2;
    ctx.save();
    ctx.translate(e.x, e.y + bob);
    ctx.fillStyle = 'rgba(80,60,40,.18)';
    ctx.beginPath(); ctx.ellipse(0, e.radius * 0.9 - bob, e.radius * 0.8, e.radius * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    if (e.slowUntil > S.game.time) {
      ctx.strokeStyle = 'rgba(150,220,245,.9)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, e.radius + 5, 0, Math.PI * 2); ctx.stroke();
    }
    const hit = e.flash > 0;
    ctx.globalAlpha = hit ? 0.72 : 1;
    if (e.type === 'goblin') drawGoblin(e);
    else if (e.type === 'slime' || e.type === 'slimelet') drawSlime(e);
    else if (e.type === 'golem') drawGolem(e);
    else drawOrc(e);
    ctx.globalAlpha = 1;
    ctx.restore();
    // 체력바
    if (e.hp < e.maxHp) {
      const w = Math.max(20, e.radius * 2);
      const y = e.y + bob - e.radius - 10;
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      roundRect(ctx, e.x - w / 2, y, w, 5, 2.5); ctx.fill();
      const ratio = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = ratio > 0.5 ? '#6cc45a' : ratio > 0.25 ? '#f0b33c' : '#ef7d63';
      roundRect(ctx, e.x - w / 2, y, w * ratio, 5, 2.5); ctx.fill();
    }
  }

  function drawGoblin(e) {
    const r = e.radius;
    ctx.fillStyle = '#7fbf62';
    ctx.strokeStyle = 'rgba(76,124,54,.6)';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#6aa950';
    // 귀
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.moveTo(s * r * 0.7, -r * 0.35);
      ctx.lineTo(s * r * 1.55, -r * 0.75);
      ctx.lineTo(s * r * 0.95, r * 0.1);
      ctx.closePath(); ctx.fill();
    });
    // 눈
    ctx.fillStyle = '#fffdf4';
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.arc(s * r * 0.34, -r * 0.12, r * 0.26, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#3d3a2c';
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.arc(s * r * 0.34, -r * 0.1, r * 0.13, 0, Math.PI * 2); ctx.fill(); });
    // 입
    ctx.strokeStyle = '#4b6b34'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(0, r * 0.28, r * 0.32, 0.15, Math.PI - 0.15); ctx.stroke();
    // 발
    ctx.fillStyle = '#5f9647';
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.ellipse(s * r * 0.36, r * 0.94, r * 0.26, r * 0.16, 0, 0, Math.PI * 2); ctx.fill(); });
  }

  function drawSlime(e) {
    const r = e.radius;
    const squash = 1 + Math.sin(e.wob) * 0.08;
    ctx.fillStyle = e.type === 'slime' ? 'rgba(140,214,120,.95)' : 'rgba(160,224,140,.95)';
    ctx.strokeStyle = 'rgba(96,160,78,.55)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * squash, r / squash, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.4)';
    ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.34, r * 0.28, r * 0.18, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fffdf4';
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.arc(s * r * 0.32, -r * 0.08, r * 0.22, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#3d3a2c';
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.arc(s * r * 0.32, -r * 0.05, r * 0.11, 0, Math.PI * 2); ctx.fill(); });
  }

  function drawGolem(e) {
    const r = e.radius;
    ctx.fillStyle = '#a99a88';
    ctx.beginPath();
    ctx.moveTo(-r, r * 0.6); ctx.lineTo(-r * 0.8, -r * 0.5); ctx.lineTo(-r * 0.2, -r);
    ctx.lineTo(r * 0.75, -r * 0.6); ctx.lineTo(r, r * 0.5); ctx.lineTo(r * 0.5, r);
    ctx.lineTo(-r * 0.5, r); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8f8271';
    ctx.beginPath(); ctx.arc(-r * 0.4, -r * 0.2, r * 0.28, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.42, r * 0.15, r * 0.22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7f9c5f';
    ctx.beginPath(); ctx.ellipse(-r * 0.15, -r * 0.62, r * 0.22, r * 0.12, 0.4, 0, Math.PI * 2); ctx.fill();
    // 눈
    ctx.fillStyle = '#fffdf4';
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.arc(s * r * 0.3, -r * 0.05, r * 0.2, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#3d3a2c';
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.arc(s * r * 0.3, 0, r * 0.1, 0, Math.PI * 2); ctx.fill(); });
    ctx.strokeStyle = '#6f6354'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-r * 0.2, r * 0.42); ctx.lineTo(r * 0.24, r * 0.42); ctx.stroke();
  }

  function drawOrc(e) {
    const r = e.radius;
    ctx.fillStyle = '#6f9c58';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5e8749';
    [-1, 1].forEach((s) => {
      ctx.beginPath(); ctx.arc(s * r * 0.85, -r * 0.1, r * 0.28, 0, Math.PI * 2); ctx.fill();
    });
    // 왕관
    ctx.fillStyle = '#f5c74a';
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, -r * 0.85); ctx.lineTo(-r * 0.35, -r * 1.25); ctx.lineTo(-r * 0.1, -r * 0.9);
    ctx.lineTo(r * 0.12, -r * 1.3); ctx.lineTo(r * 0.36, -r * 0.92); ctx.lineTo(r * 0.58, -r * 1.22);
    ctx.lineTo(r * 0.6, -r * 0.7); ctx.lineTo(-r * 0.55, -r * 0.7);
    ctx.closePath(); ctx.fill();
    // 눈썹 · 눈
    ctx.fillStyle = '#4c3a2a';
    ctx.fillRect(-r * 0.55, -r * 0.35, r * 0.4, r * 0.1);
    ctx.fillRect(r * 0.15, -r * 0.35, r * 0.4, r * 0.1);
    ctx.fillStyle = '#fffdf4';
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.arc(s * r * 0.32, -r * 0.08, r * 0.2, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#3d3a2c';
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.arc(s * r * 0.32, -r * 0.05, r * 0.1, 0, Math.PI * 2); ctx.fill(); });
    // 엄니
    ctx.fillStyle = '#fffdf0';
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.moveTo(s * r * 0.3, r * 0.32);
      ctx.lineTo(s * r * 0.42, r * 0.02);
      ctx.lineTo(s * r * 0.14, r * 0.3);
      ctx.closePath(); ctx.fill();
    });
    // 도끼
    ctx.strokeStyle = '#8a5b34'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(r * 0.95, -r * 0.2); ctx.lineTo(r * 1.1, r * 0.9); ctx.stroke();
    ctx.fillStyle = '#b9c3c9';
    ctx.beginPath();
    ctx.moveTo(r * 0.9, -r * 0.2); ctx.lineTo(r * 1.5, -r * 0.5); ctx.lineTo(r * 1.45, r * 0.1); ctx.closePath();
    ctx.fill();
  }

  function drawShots() {
    const g = S.game;
    g.shots.forEach((s) => {
      const k = Math.min(1, s.t / s.dur);
      const x = s.x + (s.tx - s.x) * k, y = s.y + (s.ty - s.y) * k;
      ctx.save();
      if (s.type === 'single') {
        ctx.strokeStyle = '#8a5b34'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        const a = Math.atan2(s.ty - s.y, s.tx - s.x);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(a) * 15, y - Math.sin(a) * 15); ctx.stroke();
        ctx.fillStyle = '#efe2c4';
        ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
      } else if (s.type === 'splash') {
        ctx.fillStyle = '#5d5348';
        ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
      } else if (s.type === 'magic') {
        ctx.fillStyle = 'rgba(166,145,234,.95)';
        star(x, y, 6, 2.6);
      } else {
        ctx.fillStyle = 'rgba(190,235,250,.95)';
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          ctx.beginPath(); ctx.arc(x, y, 2.2, a, a + 0.4); ctx.fill();
        }
      }
      ctx.restore();
    });
  }

  function drawEffects() {
    const g = S.game;
    g.effects.forEach((f) => {
      const k = f.t / f.ttl;
      ctx.save();
      if (f.kind === 'coin') {
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = '#f0b33c';
        ctx.beginPath(); ctx.arc(f.x, f.y - 14 - k * 22, 5.5 * (1 - k * 0.4), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath(); ctx.arc(f.x - 1.5, f.y - 15.5 - k * 22, 2, 0, Math.PI * 2); ctx.fill();
      } else if (f.kind === 'pop') {
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(f.x, f.y, 6 + k * 20, 0, Math.PI * 2); ctx.stroke();
      } else if (f.kind === 'boom') {
        ctx.globalAlpha = (1 - k) * 0.85;
        const grd = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, 20 + k * 34);
        grd.addColorStop(0, 'rgba(255,236,180,.95)');
        grd.addColorStop(0.6, 'rgba(255,170,90,.55)');
        grd.addColorStop(1, 'rgba(255,170,90,0)');
        ctx.fillStyle = grd;
        ctx.beginPath(); ctx.arc(f.x, f.y, 20 + k * 34, 0, Math.PI * 2); ctx.fill();
      } else if (f.kind === 'meteor') {
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = 'rgba(255,190,120,.9)'; ctx.lineWidth = 8 * (1 - k);
        ctx.beginPath(); ctx.arc(f.x, f.y, 20 + k * 90, 0, Math.PI * 2); ctx.stroke();
        const grd = ctx.createRadialGradient(f.x, f.y, 4, f.x, f.y, 70);
        grd.addColorStop(0, 'rgba(255,240,190,.9)');
        grd.addColorStop(1, 'rgba(255,190,120,0)');
        ctx.fillStyle = grd;
        ctx.beginPath(); ctx.arc(f.x, f.y, 70, 0, Math.PI * 2); ctx.fill();
      } else if (f.kind === 'freeze') {
        ctx.globalAlpha = (1 - k) * 0.4;
        ctx.fillStyle = '#bfe9fb';
        ctx.fillRect(0, 0, W, H);
      } else if (f.kind === 'snow') {
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = '#e8f7ff';
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + k;
          ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * (8 + k * 14), f.y + Math.sin(a) * (8 + k * 14), 2.4, 0, Math.PI * 2); ctx.fill();
        }
      } else if (f.kind === 'spark') {
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = '#c9b6ff';
        star(f.x, f.y - k * 12, 8 * (1 - k), 3 * (1 - k));
      } else if (f.kind === 'build' || f.kind === 'up' || f.kind === 'sell') {
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = f.kind === 'sell' ? '#f0b33c' : '#fff3cf';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(f.x, f.y, 10 + k * 26, 0, Math.PI * 2); ctx.stroke();
      } else if (f.kind === 'gate') {
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = 'rgba(242,120,90,.9)'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(f.x, f.y, 14 + k * 26, 0, Math.PI * 2); ctx.stroke();
      } else if (f.kind === 'wave') {
        ctx.globalAlpha = Math.min(1, (1 - k) * 1.6);
        ctx.fillStyle = 'rgba(91,70,50,.85)';
        ctx.font = 'bold 34px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('웨이브 ' + g.wave, W / 2, 120 - k * 14);
      }
      ctx.restore();
    });
  }

  function drawAimHint() {
    ctx.save();
    ctx.strokeStyle = 'rgba(240,140,90,.85)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]);
    ctx.beginPath(); ctx.arc(W / 2, H / 2, 60, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  /* =====================================================================
     루프
     ===================================================================== */
  function loop(ts) {
    S.raf = requestAnimationFrame(loop);
    const now = ts / 1000;
    if (!S.last) S.last = now;
    let dt = Math.min(0.05, Math.max(0, now - S.last));
    S.last = now;
    S.t += dt;
    if (!S.loopOn) { draw(); return; }
    const g = S.game;
    if (S.screen === 'play' && g) {
      if (!S.paused && g.status === 'playing') {
        const before = g.wave;
        g.step(dt * g.speed);
        if (g.wave !== before) { Sound.play('wave'); S.lastWaveSeen = g.wave; updateHud(true); }
        if (g.status !== 'playing' && !S.resultShown) showResult();
      }
      updateHud(false);
      draw();
    }
  }

  /* =====================================================================
     HUD
     ===================================================================== */
  function updateHud(force) {
    const g = S.game;
    if (!g) return;
    const ratio = g.hpMax ? g.hp / g.hpMax : 0;
    const fill = $('gate-fill');
    fill.style.width = Math.max(0, Math.min(100, ratio * 100)) + '%';
    fill.parentElement.classList.toggle('low', ratio <= 0.35);
    $('gate-text').textContent = g.hp + ' / ' + g.hpMax;
    $('wave-text').textContent = '웨이브 ' + (g.mode === 'endless' ? g.wave : Math.min(g.wave, g.maxWaves) + '/' + g.maxWaves);
    $('wave-timer').textContent = g.waveActive ? '진행 중' : (g.wave >= g.maxWaves ? '마지막' : Math.max(0, g.between).toFixed(1) + '초');
    $('gold-text').textContent = g.gold;
    $('btn-speed').textContent = g.speed + '×';
    $('btn-speed').classList.toggle('armed', false);
    // 스킬 쿨다운
    [['meteor', 'btn-meteor'], ['freeze', 'btn-freeze']].forEach(([k, id]) => {
      const st = g.skillState(k);
      const btn = $(id);
      btn.classList.toggle('cooling', !st.ready);
      btn.querySelector('.cd').textContent = st.ready ? '' : Math.ceil(st.left) + 's';
    });
    // 다음 웨이브 버튼
    const call = $('btn-call');
    const canCall = !g.waveActive && g.wave < g.maxWaves && g.status === 'playing';
    call.classList.toggle('disabled', !canCall);
    $('call-bonus').textContent = '+' + (6 + Math.ceil(Math.max(0, g.between)) * 3);
    $('call-label').textContent = g.waveActive ? '웨이브 진행 중' : (g.wave === 0 ? '첫 웨이브' : '다음 웨이브');
    if (force && S.selected) renderPanel();
  }

  /* =====================================================================
     타워 패널
     ===================================================================== */
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._ht);
    el._ht = setTimeout(() => el.classList.remove('show'), 1700);
  }

  function selectSlot(cell) {
    S.selected = cell;
    renderPanel();
  }

  function panelPos(cell) {
    const p = $('panel'), wrap = $('board-wrap'), cv = $('board');
    const wr = wrap.getBoundingClientRect(), cr = cv.getBoundingClientRect();
    const cwp = cx(cell[0]) * view.scale, chp = cy(cell[1]) * view.scale;
    const px = cr.left - wr.left + cwp;
    const py = cr.top - wr.top + chp;
    const pw = p.offsetWidth, ph = p.offsetHeight;
    let left = px - pw / 2;
    left = Math.max(6, Math.min(wr.width - pw - 6, left));
    let top = py - ph - 46;
    if (top < 6) top = Math.min(wr.height - ph - 6, py + 46);
    top = Math.max(6, Math.min(wr.height - ph - 6, top));
    p.style.left = left + 'px';
    p.style.top = top + 'px';
  }

  function renderPanel() {
    const g = S.game;
    const p = $('panel');
    if (!g || !S.selected) { p.classList.add('hidden'); return; }
    const cell = S.selected;
    const t = g.towerAt(cell);
    if (!t) {
      if (!g.isSlot(cell)) { p.classList.add('hidden'); return; }
      p.innerHTML = '';
      const head = document.createElement('div');
      head.className = 'panel-head';
      head.innerHTML = '<h4>🏗️ 어떤 타워를 세울까요?</h4><button class="panel-close" aria-label="닫기">✕</button>';
      p.appendChild(head);
      const grid = document.createElement('div');
      grid.className = 'tower-grid';
      PD.TOWER_ORDER.forEach((key) => {
        const spec = PD.TOWERS[key];
        const b = document.createElement('button');
        b.className = 'tower-opt' + (g.gold < spec.cost ? ' poor' : '');
        b.dataset.tower = key;
        b.innerHTML =
          '<span class="nm">' + TICON[key] + ' ' + spec.short + '</span>' +
          '<span class="ds">' + spec.desc + '</span>' +
          '<span class="cost">🪙 ' + spec.cost + '</span>';
        b.addEventListener('click', () => {
          const r = g.build(cell, key);
          if (!r.ok) {
            toast(r.reason === 'gold' ? '골드가 모자라요' : '여기엔 세울 수 없어요');
            return;
          }
          Sound.play('build');
          S.selected = cell;
          renderPanel();
          updateHud(true);
          draw();
        });
        grid.appendChild(b);
      });
      p.appendChild(grid);
    } else {
      const st = g.stats(cell);
      const spec = PD.TOWERS[t.type];
      p.innerHTML = '';
      const head = document.createElement('div');
      head.className = 'panel-head';
      head.innerHTML = '<h4>' + TICON[t.type] + ' ' + spec.name + '</h4>' +
        '<span class="lvl">Lv.' + t.level + '</span>' +
        '<button class="panel-close" aria-label="닫기">✕</button>';
      p.appendChild(head);
      const stats = document.createElement('div');
      stats.className = 'panel-stats';
      stats.innerHTML =
        '<span>공격 ' + st.damage + '</span><span>사거리 ' + Math.round(st.range) + '</span>' +
        '<span>초당 ' + st.rate.toFixed(2) + '회</span>' +
        (st.splash ? '<span>폭발 ' + Math.round(st.splash) + '</span>' : '') +
        (st.slow ? '<span>둔화 ' + Math.round((1 - st.slow) * 100) + '%</span>' : '');
      p.appendChild(stats);
      const actions = document.createElement('div');
      actions.className = 'panel-actions';
      const up = document.createElement('button');
      if (st.nextCost == null) {
        up.className = 'btn-max';
        up.textContent = '최고 레벨';
        up.disabled = true;
      } else {
        up.className = 'btn-up' + (g.gold < st.nextCost ? ' poor' : '');
        up.textContent = '업그레이드 🪙' + st.nextCost;
        up.addEventListener('click', () => {
          const r = g.upgrade(cell);
          if (!r.ok) { toast(r.reason === 'gold' ? '골드가 모자라요' : '지금은 안 돼요'); return; }
          Sound.play('upgrade');
          renderPanel(); updateHud(true); draw();
        });
      }
      const sell = document.createElement('button');
      sell.className = 'btn-sell';
      sell.textContent = '철거 +🪙' + Math.floor(t.invested * PD.SELL_RATE);
      sell.addEventListener('click', () => {
        const r = g.sell(cell);
        if (!r.ok) return;
        Sound.play('sell');
        S.selected = null;
        $('panel').classList.add('hidden');
        updateHud(true); draw();
        toast('타워를 철거하고 ' + r.refund + '골드를 돌려받았어요');
      });
      actions.appendChild(up);
      actions.appendChild(sell);
      p.appendChild(actions);
    }
    p.classList.remove('hidden');
    p.querySelector('.panel-close').addEventListener('click', () => {
      Sound.play('click');
      S.selected = null;
      p.classList.add('hidden');
      draw();
    });
    requestAnimationFrame(() => panelPos(cell));
  }

  function closePanel() {
    S.selected = null;
    $('panel').classList.add('hidden');
    draw();
  }

  /* =====================================================================
     입력
     ===================================================================== */
  function toWorld(clientX, clientY) {
    const cr = $('board').getBoundingClientRect();
    return { x: (clientX - cr.left) / view.scale, y: (clientY - cr.top) / view.scale };
  }

  function slotNear(x, y) {
    const g = S.game;
    if (!g) return null;
    let best = null, bd = 1e9;
    g.stage.slots.forEach((c) => {
      const d = Math.hypot(x - cx(c[0]), y - cy(c[1]));
      if (d < 42 && d < bd) { bd = d; best = c; }
    });
    return best;
  }

  function onBoardPointer(ev) {
    if (!S.game || S.screen !== 'play') return;
    ev.preventDefault();
    Sound.ensure();
    const p = toWorld(ev.clientX, ev.clientY);
    if (S.meteorArm) {
      const r = S.game.useSkill('meteor', p.x, p.y);
      S.meteorArm = false;
      $('btn-meteor').classList.remove('armed');
      if (r.ok) { Sound.play('skill'); toast(r.hit ? '운석이 ' + r.hit + '마리를 덮쳤어요!' : '운석이 떨어졌어요'); }
      else if (r.reason === 'cooldown') toast('아직 준비 중이에요 (' + Math.ceil(r.left) + '초)');
      draw();
      return;
    }
    const cell = slotNear(p.x, p.y);
    if (cell) {
      Sound.play('click');
      selectSlot(cell);
    } else if (S.selected) {
      closePanel();
    }
  }

  /* =====================================================================
     결과 / 강화 / 일시정지
     ===================================================================== */
  function showResult() {
    const g = S.game;
    S.resultShown = true;
    const win = g.status === 'clear';
    const endless = g.mode === 'endless';
    $('result').classList.remove('hidden');
    $('result-badge').textContent = win ? (endless ? '🌟' : '🏆') : '💥';
    if (endless) {
      const best = g.save.endlessBest || g.wave;
      $('result-title').textContent = win ? '기록을 세웠어요!' : '무한 서바이벌 끝!';
      $('result-sub').textContent = g.wave + ' 웨이브 도달 · 최고 기록 ' + best + ' 웨이브';
      $('result-stars').innerHTML = starsHtml(win ? 3 : 0);
    } else {
      $('result-title').textContent = win ? '성문을 지켜냈어요!' : '성문이 무너졌어요…';
      $('result-sub').textContent = g.stage.name + ' · ' + (win ? g.maxWaves : g.wave) + ' 웨이브';
      $('result-stars').innerHTML = starsHtml(win ? g.starsEarned : 0);
    }
    $('result-stats').innerHTML =
      '<div>처치<b>' + g.kills + '</b></div>' +
      '<div>남은 성문<b>' + g.hp + '/' + g.hpMax + '</b></div>' +
      '<div>모은 골드<b>' + g.earned + '</b></div>';
    const next = $('btn-next');
    const hasNext = !endless && win && g.stageNo < 15;
    next.textContent = hasNext ? (g.stageNo + 1) + '번 오솔길' : (win ? '정말 잘했어요!' : '다시 도전');
    next.disabled = !hasNext;
    next.style.display = hasNext ? '' : 'none';
    Sound.play(win ? 'win' : 'lose');
    S.save = PD.loadSave();
  }

  function renderPerm() {
    const s = PD.loadSave(); S.save = s;
    $('perm-medals').textContent = s.medals || 0;
    const list = $('perm-list');
    list.innerHTML = '';
    Object.keys(PD.PERM).forEach((key) => {
      const spec = PD.PERM[key];
      const lv = (s.perm && s.perm[key]) || 0;
      const cost = lv >= spec.max ? null : spec.costs[lv];
      const row = document.createElement('div');
      row.className = 'perm-row';
      row.innerHTML =
        '<span class="pic">' + spec.icon + '</span>' +
        '<div class="pinfo"><div class="pname">' + spec.name + '</div>' +
        '<div class="pdesc">' + spec.desc + ' (Lv.' + lv + '/' + spec.max + ')</div>' +
        '<div class="pips">' + [0, 1, 2].map((i) => '<i class="' + (i < lv ? 'on' : '') + '"></i>').join('') + '</div></div>';
      const b = document.createElement('button');
      b.textContent = cost == null ? '최고' : '★' + cost;
      b.disabled = cost == null || (s.medals || 0) < cost;
      b.addEventListener('click', () => {
        const cur = PD.loadSave();
        const curLv = cur.perm[key] || 0;
        const need = spec.costs[curLv];
        if (curLv >= spec.max || (cur.medals || 0) < need) return;
        cur.medals -= need;
        cur.perm[key] = curLv + 1;
        PD.writeSave(cur);
        S.save = cur;
        Sound.play('upgrade');
        renderPerm(); renderHome();
        toast(spec.name + ' Lv.' + (curLv + 1) + ' 달성!');
      });
      row.appendChild(b);
      list.appendChild(row);
    });
  }

  /* =====================================================================
     이벤트 연결
     ===================================================================== */
  $('btn-campaign').addEventListener('click', () => { Sound.play('click'); showScreen('stages'); });
  $('btn-endless').addEventListener('click', () => { Sound.play('click'); startEndless(); });
  $('btn-perm').addEventListener('click', () => { Sound.play('click'); renderPerm(); $('perm').classList.remove('hidden'); });
  $('btn-perm-close').addEventListener('click', () => { Sound.play('click'); $('perm').classList.add('hidden'); });
  $('btn-stages-back').addEventListener('click', () => { Sound.play('click'); showScreen('home'); });
  $('btn-mute-home').addEventListener('click', () => { Sound.setMuted(!Sound.muted); if (!Sound.muted) Sound.play('click'); });
  $('btn-mute').addEventListener('click', () => { Sound.setMuted(!Sound.muted); if (!Sound.muted) Sound.play('click'); });

  $('btn-speed').addEventListener('click', () => {
    const g = S.game; if (!g) return;
    g.speed = g.speed === 1 ? 2 : 1;
    Sound.play('click');
    toast(g.speed === 2 ? '2배속으로 달려요!' : '1배속');
    updateHud(true);
  });

  $('btn-pause').addEventListener('click', () => {
    S.paused = true;
    $('pause').classList.remove('hidden');
    Sound.play('click');
  });
  $('btn-resume').addEventListener('click', () => {
    S.paused = false;
    $('pause').classList.add('hidden');
    Sound.play('click');
  });
  $('btn-quit').addEventListener('click', () => {
    S.paused = false;
    $('pause').classList.add('hidden');
    showScreen('stages');
    S.game = null;
  });

  $('btn-meteor').addEventListener('click', () => {
    const g = S.game; if (!g) return;
    const st = g.skillState('meteor');
    if (!st.ready) { toast('운석 준비 중 (' + Math.ceil(st.left) + '초)'); return; }
    S.meteorArm = !S.meteorArm;
    $('btn-meteor').classList.toggle('armed', S.meteorArm);
    Sound.play('click');
    toast(S.meteorArm ? '오솔길을 눌러 운석을 떨어뜨려요' : '운석 취소');
  });
  $('btn-freeze').addEventListener('click', () => {
    const g = S.game; if (!g) return;
    const r = g.useSkill('freeze');
    if (!r.ok) { toast('아직 준비 중이에요 (' + Math.ceil(r.left || 0) + '초)'); return; }
    Sound.play('skill');
    toast('오솔길이 살랑 얼었어요!');
    draw();
  });
  $('btn-call').addEventListener('click', () => {
    const g = S.game; if (!g) return;
    if (g.waveActive || g.wave >= g.maxWaves) return;
    const r = g.callWave();
    if (r.ok) {
      Sound.play('wave');
      toast('다음 웨이브 호출! +' + r.bonus + '골드');
      updateHud(true); draw();
    }
  });

  $('btn-next').addEventListener('click', () => {
    const g = S.game;
    $('result').classList.add('hidden');
    if (g && g.stageNo < 15) startStage(g.stageNo + 1);
  });
  $('btn-retry').addEventListener('click', () => {
    const g = S.game;
    $('result').classList.add('hidden');
    if (!g) return;
    if (g.mode === 'endless') startEndless(); else startStage(g.stageNo);
  });
  $('btn-result-home').addEventListener('click', () => {
    $('result').classList.add('hidden');
    S.game = null;
    showScreen('home');
  });

  $('board').addEventListener('pointerdown', onBoardPointer);
  window.addEventListener('resize', () => {
    if (S.screen === 'play') { layoutCanvas(); if (S.selected) panelPos(S.selected); }
  });
  window.addEventListener('orientationchange', () => setTimeout(layoutCanvas, 120));
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  /* =====================================================================
     검증용 공개 훅 (PDUI)
     ===================================================================== */
  window.PDUI = {
    get state() { return S; },
    get save() { return S.save; },
    get game() { return S.game; },
    get screen() { return S.screen; },
    showScreen,
    renderStages,
    renderPerm,
    startStage,
    startEndless,
    selectSlot,
    closePanel,
    panelOpen() { return !$('panel').classList.contains('hidden'); },
    panelRects() {
      const p = $('panel').getBoundingClientRect();
      return { x: p.left, y: p.top, w: p.width, h: p.height };
    },
    chooseTower(key) { const b = $('panel').querySelector('[data-tower="' + key + '"]'); if (b) { b.click(); return true; } return false; },
    upgrade() { const b = $('panel').querySelector('.btn-up'); if (b) { b.click(); return true; } return false; },
    sell() { const b = $('panel').querySelector('.btn-sell'); if (b) { b.click(); return true; } return false; },
    speed() { $('btn-speed').click(); },
    armMeteor() { $('btn-meteor').click(); },
    freeze() { $('btn-freeze').click(); },
    callWave() { $('btn-call').click(); },
    pause() { $('btn-pause').click(); },
    resume() { $('btn-resume').click(); },
    mute(v) { Sound.setMuted(v); },
    toast,
    setLoop(on) { S.loopOn = !!on; },
    advance(sec) {
      const g = S.game;
      if (!g) return;
      let left = sec * g.speed;
      while (left > 1e-6) {
        const s = Math.min(0.5, left);
        g.step(s);
        left -= s;
        if (g.status !== 'playing') break;
      }
      if (g.status !== 'playing' && !S.resultShown) showResult();
      updateHud(true); draw();
    },
    worldToClient(cxWorld, cyWorld) {
      const cr = $('board').getBoundingClientRect();
      return { x: cr.left + cxWorld * view.scale, y: cr.top + cyWorld * view.scale };
    },
    cellToClient(c, r) { return this.worldToClient(cx(c), cy(r)); },
    layoutCanvas,
    rects() {
      const grab = (sel) => Array.from(document.querySelectorAll(sel)).map((el) => {
        const r = el.getBoundingClientRect();
        return { sel: sel + (el.id ? '#' + el.id : ''), x: r.left, y: r.top, w: r.width, h: r.height, vis: r.width > 0 && r.height > 0 };
      });
      const cv = $('board').getBoundingClientRect();
      return {
        viewport: { w: innerWidth, h: innerHeight },
        scroll: { w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight },
        hud: grab('#hud-gate, #hud-wave, #hud-gold, .hud-buttons'),
        controls: grab('#btn-meteor, #btn-freeze, #btn-call, #btn-mute'),
        canvas: { x: cv.left, y: cv.top, w: cv.width, h: cv.height },
        wrap: (() => { const r = $('board-wrap').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })(),
        used: !!S.game,
      };
    },
    stageCards() {
      return Array.from(document.querySelectorAll('.stage-card')).map((el) => {
        const r = el.getBoundingClientRect();
        return { stage: el.dataset.stage, locked: el.classList.contains('locked'), x: r.left, y: r.top, w: r.width, h: r.height };
      });
    },
  };

  /* 시작 */
  layoutCanvas();
  renderHome();
  showScreen('home');
})();
