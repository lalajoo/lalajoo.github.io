/*!
 * ⛏️ 두더지 광산 탐험 · MOLE MINE QUEST — game / render / audio
 * 청솔제이 (com.csjlabs.molemine)
 */
(function () {
  'use strict';

  const C = window.MINECORE;
  const T = C.T;
  const COLS = T.cols;
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.prototype.slice.call(document.querySelectorAll(sel));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ============================================================ 상태 */
  let G = null;          // 영구 게임 (코인·업그레이드·도감·터널)
  let S = null;          // 이번 탐험
  let screen = 'home';
  const input = { dir: null };
  let toastT = 0;
  let paused = false;    // 검증용 프리즈

  /* ============================================================ 사운드 */
  const Sfx = {
    ac: null,
    on: true,
    lastDig: 0,
    ensure() {
      if (!this.ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { this.ac = new AC(); } catch (e) { return null; }
      }
      if (this.ac.state === 'suspended') { try { this.ac.resume(); } catch (e) {} }
      return this.ac;
    },
    tone(freq, dur, type, gain, slideTo) {
      if (!this.on) return;
      const ac = this.ensure(); if (!ac) return;
      const t0 = ac.currentTime;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain || 0.08, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(t0); o.stop(t0 + dur + 0.03);
    },
    noise(dur, gain, type, freq, q) {
      if (!this.on) return;
      const ac = this.ensure(); if (!ac) return;
      const t0 = ac.currentTime;
      const n = Math.floor(ac.sampleRate * dur);
      const buf = ac.createBuffer(1, n, ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const src = ac.createBufferSource();
      src.buffer = buf;
      const f = ac.createBiquadFilter();
      f.type = type || 'bandpass';
      f.frequency.setValueAtTime(freq || 800, t0);
      f.Q.value = q || 1;
      const g = ac.createGain();
      g.gain.setValueAtTime(gain || 0.08, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(ac.destination);
      src.start(t0);
    },
    dig() {
      const now = performance.now();
      if (now - this.lastDig < 110) return;
      this.lastDig = now;
      this.noise(0.07, 0.05, 'bandpass', 950, 1.4);
      this.tone(150 + Math.random() * 40, 0.05, 'triangle', 0.03);
    },
    breakRock() { this.noise(0.13, 0.085, 'lowpass', 520, 0.9); },
    get(v) {
      const base = 660 + Math.min(6, Math.log2(Math.max(1, v)) * 90);
      this.tone(base, 0.12, 'triangle', 0.06);
      this.tone(base * 1.5, 0.16, 'sine', 0.05);
    },
    sell() {
      const seq = [523, 659, 784, 1046];
      for (let i = 0; i < seq.length; i++) setTimeout(() => this.tone(seq[i], 0.13, 'triangle', 0.05), i * 70);
    },
    boom() {
      this.noise(0.45, 0.16, 'lowpass', 320, 0.7);
      this.tone(110, 0.4, 'sine', 0.12, 38);
    },
    full() { this.tone(210, 0.1, 'square', 0.04, 160); },
    buy() {
      const seq = [659, 880, 1174];
      for (let i = 0; i < seq.length; i++) setTimeout(() => this.tone(seq[i], 0.12, 'triangle', 0.05), i * 60);
    },
    lift() { this.tone(320, 0.5, 'sine', 0.05, 900); },
    rescue() { this.tone(880, 0.25, 'sine', 0.05, 440); this.tone(660, 0.3, 'triangle', 0.04, 330); },
    step() { if (Math.random() < 0.35) this.noise(0.04, 0.025, 'lowpass', 400, 1); },
  };

  function setSoundUI() {
    const icon = G && G.sound === false ? '🔇' : '🔊';
    $$('[data-sound-icon]').forEach((el) => { el.textContent = icon; });
    Sfx.on = !(G && G.sound === false);
  }
  function toggleSound() {
    G.sound = !G.sound;
    setSoundUI();
    save();
    if (G.sound) Sfx.buy();
  }

  /* ============================================================ 저장 */
  function save() { if (G) C.save(G, window.localStorage); }
  function loadGame() {
    let g = null;
    try { g = C.load(window.localStorage); } catch (e) { g = null; }
    if (!g) g = C.newGame((Date.now() ^ Math.floor(Math.random() * 0xffffff)) >>> 0);
    return g;
  }

  /* ============================================================ 화면 */
  function goto(name) {
    screen = name;
    $$('.screen').forEach((el) => el.classList.toggle('is-active', el.id === 'screen-' + name));
    if (name === 'home') renderHome();
    if (name === 'shop') renderShop();
    if (name === 'codex') renderCodex();
    if (name === 'mine') { resize(); }
  }

  function startRun() {
    S = C.newRun(G);
    input.dir = null;
    $('#panel-result').classList.add('hidden');
    $('#panel-result').setAttribute('aria-hidden', 'true');
    camY = null;
    goto('mine');
    syncHud(true);
    setTimeout(resize, 30);
    Sfx.ensure();
  }

  function goHome() {
    $('#panel-result').classList.add('hidden');
    goto('home');
    save();
  }

  /* ============================================================ 홈 UI */
  function renderHome() {
    $('#home-coins').textContent = fmt(G.coins);
    $('#home-depth').textContent = G.depthBest + ' m';
    $('#home-codex').textContent = C.codexCount(G) + ' / ' + C.CODEX_KEYS.length;
    let afford = 0;
    ['pick', 'bag', 'tank', 'dyn'].forEach((k) => { if (C.upgradeInfo(G, k).canBuy) afford++; });
    const badge = $('#shop-badge');
    badge.textContent = afford;
    badge.classList.toggle('off', afford === 0);
    const btn = $('#btn-enter-label');
    btn.textContent = G.runs > 0 ? '다시 입장' : '광산 입장';
  }

  function fmt(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /* ============================================================ 상점 UI */
  function renderShop() {
    $('#shop-coins').textContent = fmt(G.coins);
    ['pick', 'bag', 'tank', 'dyn'].forEach((k) => {
      const info = C.upgradeInfo(G, k);
      $('#lv-' + k).textContent = k === 'dyn' && info.level === 0 ? '없음' : 'Lv.' + info.level;
      const valEl = $('#val-' + k);
      const nextEl = $('#next-' + k);
      if (k === 'pick') valEl.textContent = '위력 ' + info.now.toFixed(1) + (info.level === 1 ? '' : '');
      else if (k === 'bag') valEl.textContent = info.now + '칸';
      else if (k === 'tank') valEl.textContent = info.now;
      else valEl.textContent = info.now + '개';
      if (info.maxed) {
        nextEl.textContent = '최고';
        valEl.parentElement.classList.add('maxed');
      } else {
        nextEl.textContent = k === 'pick' ? '위력 ' + info.next.toFixed(1)
          : k === 'bag' ? info.next + '칸'
          : k === 'tank' ? String(info.next)
          : info.next + '개';
        valEl.parentElement.classList.remove('maxed');
      }
      const pips = $('#pip-' + k);
      pips.innerHTML = '';
      for (let i = 1; i <= info.max; i++) {
        const d = document.createElement('span');
        d.className = 'pip' + (i <= info.level ? ' on' : '');
        pips.appendChild(d);
      }
      const btn = $('#buy-' + k);
      const cost = $('#cost-' + k);
      if (info.maxed) {
        btn.disabled = true;
        btn.classList.add('maxed');
        cost.textContent = 'MAX';
        btn.querySelector('.buy-txt').textContent = '최고 등급';
      } else {
        btn.classList.remove('maxed');
        cost.textContent = fmt(info.cost);
        btn.querySelector('.buy-txt').textContent = '업그레이드';
        btn.disabled = !info.canBuy;
      }
    });
  }

  function doBuy(key) {
    const r = C.buy(G, key);
    if (r.ok) {
      Sfx.buy();
      renderShop();
      renderHome();
      save();
      toast(key === 'pick' ? '곡괭이 강화! 더 빨리 파요' :
            key === 'bag' ? '배낭이 커졌어요!' :
            key === 'tank' ? '산소가 늘었어요!' : '다이너마이트를 샀어요!');
    } else if (r.reason === 'coin') {
      Sfx.full();
      toast('코인이 ' + fmt(r.cost - G.coins) + '개 부족해요');
    }
  }

  /* ============================================================ 도감 UI */
  const ART_EMOJI = {
    bronze_lamp: '🏮', old_pick: '⛏️', crystal_skull: '💀',
    gold_mole: '🗿', rune_tablet: '📜', amber_beetle: '🪲',
  };

  function gemHtml(key) {
    const o = C.ORES[key];
    return '<i class="gemdot" style="--c:' + o.glyph + '"></i>';
  }

  function renderCodex() {
    const grid = $('#codex-grid');
    const total = C.CODEX_KEYS.length;
    const got = C.codexCount(G);
    $('#codex-count').textContent = got + '/' + total;
    $('#codex-fill').style.width = (got / total * 100) + '%';
    grid.innerHTML = '';
    C.CODEX_KEYS.forEach((k) => {
      const unlocked = !!G.codex[k];
      const art = !!C.ARTIFACTS[k];
      const cell = document.createElement('div');
      cell.className = 'codex-cell' + (unlocked ? '' : ' locked') + (art ? ' rare' : '');
      const icon = art
        ? '<div class="cx-icon">' + (unlocked ? ART_EMOJI[k] : '❔') + '</div>'
        : '<div class="cx-icon">' + (unlocked ? gemHtml(k) : '❔') + '</div>';
      const name = unlocked ? C.nameOf(k) : '???';
      const cnt = unlocked ? (G.codex[k] > 1 ? G.codex[k] + '개 발견' : '발견!') : hintFor(k);
      cell.innerHTML = icon + '<div class="cx-name">' + name + '</div>' +
        '<div class="cx-count">' + cnt + '</div>';
      grid.appendChild(cell);
    });
  }

  function hintFor(k) {
    if (C.ARTIFACTS[k]) return '깊은 곳에서';
    const t = C.ORES[k].tier;
    return ['표토부터', '점토쯤', '암반 아래', '수정동굴', '유적에서'][t] || '더 깊이';
  }

  /* ============================================================ 결과 */
  function showResult() {
    if (!S) return;
    const out = C.settle(G, S);
    save();
    $('#res-title').textContent = out.rescue ? '긴급 구조 도착!' : '지상 도착!';
    $('#res-sub').textContent = out.rescue
      ? '무료 구조대가 데려왔어요 · 보석은 그대로'
      : (out.depth > 0 ? '깊이 ' + out.depth + 'm · 보석 ' + out.count + '개' : '아직 아무것도 못 캤어요');

    const box = $('#res-items');
    box.innerHTML = '';
    const groups = {};
    out.items.forEach((it) => {
      if (!groups[it.k]) groups[it.k] = { n: 0, v: it.v, kind: it.kind };
      groups[it.k].n++;
    });
    Object.keys(groups).forEach((k) => {
      const g = groups[k];
      const el = document.createElement('div');
      el.className = 'res-item' + (g.kind === 'artifact' ? ' art' : '');
      const dot = C.ARTIFACTS[k] ? ART_EMOJI[k] : gemHtml(k);
      el.innerHTML = dot + C.nameOf(k) + ' <small>×' + g.n + '</small>';
      box.appendChild(el);
    });
    if (!out.items.length) {
      box.innerHTML = '<div class="res-item">아직 빈 배낭이에요</div>';
    }

    $('#res-ore').textContent = '🪙 ' + fmt(out.oreCoins);
    $('#res-depth').textContent = '🪙 ' + fmt(out.depthBonus);
    $('#res-depth-note').textContent = '(' + out.depth + 'm × ' + T.depthBonus + ')';
    $('#res-codex').textContent = '🪙 ' + fmt(out.codexBonus);
    $('#res-codex-row').classList.toggle('hide', out.codexBonus <= 0);
    $('#res-total').textContent = '🪙 ' + fmt(out.total);

    const panel = $('#panel-result');
    panel.classList.remove('hidden');
    panel.setAttribute('aria-hidden', 'false');
    Sfx.sell();
  }

  /* ============================================================ 캔버스 */
  const cv = $('#mine');
  const ctx = cv.getContext('2d');
  let DPR = 1, VW = 0, VH = 0, TS = 44, OX = 0, camY = null;

  function resize() {
    const wrap = $('#mine-wrap');
    if (!wrap) return;
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w || !h) return;
    DPR = Math.min(2, window.devicePixelRatio || 1);
    VW = w; VH = h;
    cv.width = Math.round(w * DPR);
    cv.height = Math.round(h * DPR);
    TS = Math.max(22, Math.min(64, Math.floor(Math.min((w - 12) / COLS, (h - 6) / 10.4))));
    OX = Math.round((w - TS * COLS) / 2);
    if (camY === null && S) camY = S.mole.r * TS - VH * 0.5;
  }

  function hash01(r, c, k) { return C.rand(G.seed, c, r, k); }

  const PAL = {
    soil:    { a: '#a97246', b: '#9d6840', dot: '#7f5330', light: '#bb8455' },
    clay:    { a: '#b98450', b: '#ad7846', dot: '#8d5f37', light: '#c99765' },
    rock:    { a: '#8f8171', b: '#837666', dot: '#5f5546', light: '#a2947f' },
    crystal: { a: '#75928c', b: '#6b8781', dot: '#4f655f', light: '#8aaba3' },
    ruins:   { a: '#a98a5c', b: '#9d7f53', dot: '#7a6140', light: '#c0a173' },
    sky:     { a: '#8fc46b', b: '#86bd62', dot: '#6aa04a', light: '#a8d68a' },
  };

  function hexRgb(h) {
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function shade(hex, k) {
    const c = hexRgb(hex);
    const f = k < 0 ? 0 : 255;
    const a = Math.abs(k);
    return 'rgb(' + Math.round(c[0] + (f - c[0]) * a) + ',' +
      Math.round(c[1] + (f - c[1]) * a) + ',' + Math.round(c[2] + (f - c[2]) * a) + ')';
  }

  function roundRect(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawOre(key, cx, cy, s) {
    const o = C.ORES[key];
    if (!o) return;
    const r = s * 0.255;
    ctx.save();
    if (key === 'coal') {
      ctx.fillStyle = '#3d3a44';
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.15, r, r * 0.82, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#565260';
      ctx.beginPath();
      ctx.ellipse(cx - r * 0.25, cy - r * 0.2, r * 0.44, r * 0.34, -0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (key === 'gold' || key === 'copper' || key === 'silver') {
      const col = o.glyph;
      ctx.fillStyle = 'rgba(40,26,14,.28)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.12, r * 1.02, r * 0.96, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.72)';
      ctx.beginPath();
      ctx.ellipse(cx - r * 0.28, cy - r * 0.32, r * 0.32, r * 0.19, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.14)';
      ctx.beginPath();
      ctx.ellipse(cx + r * 0.16, cy + r * 0.4, r * 0.5, r * 0.22, 0.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 보석: 마름모
      ctx.translate(cx, cy);
      ctx.fillStyle = o.glyph;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.15);
      ctx.lineTo(r * 0.92, 0);
      ctx.lineTo(0, r * 1.15);
      ctx.lineTo(-r * 0.92, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.15);
      ctx.lineTo(0, 0);
      ctx.lineTo(-r * 0.92, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.16)';
      ctx.beginPath();
      ctx.moveTo(0, r * 1.15);
      ctx.lineTo(r * 0.92, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawArtifact(cx, cy, s) {
    const r = s * 0.275;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#f2c85a';
    roundRect(-r, -r * 0.55, r * 2, r * 1.15, r * 0.3);
    ctx.fill();
    ctx.fillStyle = '#c99a2a';
    roundRect(-r, -r * 0.2, r * 2, r * 0.2, r * 0.1);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    roundRect(-r * 0.42, -r * 1.02, r * 0.84, r * 0.55, r * 0.2);
    ctx.fill();
    ctx.fillStyle = '#8fdcea';
    ctx.beginPath();
    ctx.arc(0, -r * 0.75, r * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBomb(cx, cy, s, t) {
    const r = s * 0.27;
    ctx.save();
    ctx.fillStyle = '#3c3a42';
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.15, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.32)';
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.3, cy - r * 0.15, r * 0.26, r * 0.18, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a5a34';
    ctx.lineWidth = Math.max(1.4, s * 0.045);
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.3, cy - r * 0.6);
    ctx.quadraticCurveTo(cx + r * 0.9, cy - r * 1.1, cx + r * 0.6, cy - r * 1.4);
    ctx.stroke();
    const fl = 0.65 + Math.sin(t * 9) * 0.35;
    ctx.fillStyle = 'rgba(255,190,80,' + fl.toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(cx + r * 0.6, cy - r * 1.45, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTile(r, c, x, y, cell, t) {
    const p = PAL[cell.layer] || PAL.soil;
    const v = hash01(r, c, 7);
    const gap = Math.max(0.6, TS * 0.018);
    const w = TS - gap * 2;
    const rad = TS * 0.1;

    if (cell.layer === 'sky') {
      ctx.fillStyle = v > 0.5 ? '#8fc46b' : '#86bd62';
      roundRect(x + gap, y + gap, w, w, rad);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,250,225,.22)';
      roundRect(x + gap, y + gap, w, w * 0.4, rad);
      ctx.fill();
      return;
    }

    ctx.fillStyle = shade(v > 0.5 ? p.a : p.b, (hash01(r, c, 8) - 0.45) * 0.17);
    roundRect(x + gap, y + gap, w, w, rad);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56,32,16,.16)';
    ctx.lineWidth = Math.max(0.8, TS * 0.014);
    ctx.stroke();

    const gg = ctx.createLinearGradient(x, y, x, y + TS);
    gg.addColorStop(0, 'rgba(255,246,228,.17)');
    gg.addColorStop(0.42, 'rgba(255,246,228,0)');
    gg.addColorStop(1, 'rgba(46,26,12,.22)');
    ctx.fillStyle = gg;
    roundRect(x + gap, y + gap, w, w, rad);
    ctx.fill();

    ctx.save();
    roundRect(x + gap, y + gap, w, w, rad);
    ctx.clip();

    const L = cell.layer;
    if (L === 'rock') {
      ctx.fillStyle = 'rgba(255,255,255,.10)';
      for (let i = 0; i < 2; i++) {
        const bx = x + w * (0.16 + hash01(r, c, 40 + i) * 0.55);
        const by = y + w * (0.2 + hash01(r, c, 50 + i) * 0.55);
        const br = w * (0.16 + hash01(r, c, 60 + i) * 0.12);
        ctx.beginPath();
        ctx.moveTo(bx, by - br);
        ctx.lineTo(bx + br, by);
        ctx.lineTo(bx + br * 0.4, by + br);
        ctx.lineTo(bx - br * 0.8, by + br * 0.5);
        ctx.closePath();
        ctx.fill();
      }
    } else if (L === 'clay') {
      ctx.strokeStyle = 'rgba(120,78,42,.22)';
      ctx.lineWidth = Math.max(1, TS * 0.035);
      for (let i = 0; i < 2; i++) {
        const yy = y + w * (0.32 + i * 0.34);
        ctx.beginPath();
        ctx.moveTo(x + gap, yy);
        ctx.bezierCurveTo(x + w * 0.36, yy - w * 0.1, x + w * 0.6, yy + w * 0.1, x + gap + w, yy);
        ctx.stroke();
      }
    } else if (L === 'crystal') {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#a9e6cf';
      for (let i = 0; i < 2; i++) {
        const cx0 = x + w * (0.22 + hash01(r, c, 70 + i) * 0.56);
        const cy0 = y + w * (0.32 + hash01(r, c, 80 + i) * 0.42);
        const sz = w * (0.12 + hash01(r, c, 90 + i) * 0.1);
        ctx.beginPath();
        ctx.moveTo(cx0, cy0 - sz);
        ctx.lineTo(cx0 + sz * 0.72, cy0);
        ctx.lineTo(cx0, cy0 + sz);
        ctx.lineTo(cx0 - sz * 0.72, cy0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (L === 'ruins') {
      ctx.strokeStyle = 'rgba(230,196,106,.30)';
      ctx.lineWidth = Math.max(1, TS * 0.03);
      ctx.beginPath();
      ctx.moveTo(x + gap, y + w * 0.5);
      ctx.lineTo(x + gap + w, y + w * 0.5);
      ctx.moveTo(x + w * 0.5, y + gap);
      ctx.lineTo(x + w * 0.5, y + w * 0.5);
      ctx.moveTo(x + w * 0.28, y + w * 0.5);
      ctx.lineTo(x + w * 0.28, y + gap + w);
      ctx.moveTo(x + w * 0.74, y + w * 0.5);
      ctx.lineTo(x + w * 0.74, y + gap + w);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.dot;
      ctx.globalAlpha = 0.45;
      for (let i = 0; i < 3; i++) {
        const dx = x + gap + w * (0.18 + hash01(r, c, 10 + i) * 0.64);
        const dy = y + gap + w * (0.18 + hash01(r, c, 20 + i) * 0.64);
        const rr = w * (0.03 + hash01(r, c, 30 + i) * 0.045);
        ctx.beginPath();
        ctx.arc(dx, dy, rr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    if (cell.mod === 'hard') {
      ctx.save();
      ctx.fillStyle = 'rgba(58,42,28,.30)';
      ctx.beginPath();
      ctx.ellipse(x + TS * 0.5, y + TS * 0.55, TS * 0.35, TS * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(226,214,196,.42)';
      ctx.beginPath();
      ctx.moveTo(x + TS * 0.24, y + TS * 0.56);
      ctx.quadraticCurveTo(x + TS * 0.34, y + TS * 0.26, x + TS * 0.56, y + TS * 0.3);
      ctx.quadraticCurveTo(x + TS * 0.74, y + TS * 0.34, x + TS * 0.78, y + TS * 0.58);
      ctx.quadraticCurveTo(x + TS * 0.6, y + TS * 0.46, x + TS * 0.46, y + TS * 0.56);
      ctx.quadraticCurveTo(x + TS * 0.34, y + TS * 0.64, x + TS * 0.24, y + TS * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(64,46,30,.4)';
      ctx.lineWidth = Math.max(1, TS * 0.03);
      ctx.beginPath();
      ctx.moveTo(x + TS * 0.42, y + TS * 0.36);
      ctx.lineTo(x + TS * 0.48, y + TS * 0.52);
      ctx.lineTo(x + TS * 0.4, y + TS * 0.62);
      ctx.stroke();
      ctx.restore();
    }

    if (cell.kind === 'bomb') {
      drawBomb(x + TS / 2, y + TS / 2, TS, t);
    } else if (cell.kind === 'artifact') {
      drawArtifact(x + TS / 2, y + TS / 2, TS);
    } else if (cell.ore) {
      drawOre(cell.ore, x + TS / 2, y + TS / 2, TS);
    }
  }

  function drawTunnel(r, c, x, y) {
    const gap = Math.max(0.6, TS * 0.018);
    const w = TS - gap * 2;
    const rad = TS * 0.1;
    ctx.fillStyle = r === 0 ? '#7cb35c' : '#4a2f1e';
    roundRect(x + gap, y + gap, w, w, rad);
    ctx.fill();
    if (r === 0) return;
    const g = ctx.createLinearGradient(x, y, x, y + TS);
    g.addColorStop(0, 'rgba(24,12,4,.34)');
    g.addColorStop(0.5, 'rgba(24,12,4,.06)');
    g.addColorStop(1, 'rgba(255,214,166,.07)');
    ctx.fillStyle = g;
    roundRect(x + gap, y + gap, w, w, rad);
    ctx.fill();

    if (!C.isDug(G, r - 1, c)) {
      ctx.fillStyle = 'rgba(196,150,102,.22)';
      roundRect(x + gap, y + gap, w, w * 0.15, rad);
      ctx.fill();
    }
    if (c > 0 && !C.isDug(G, r, c - 1)) {
      ctx.fillStyle = 'rgba(196,150,102,.13)';
      roundRect(x + gap, y + gap, w * 0.1, w, rad);
      ctx.fill();
    }
    if (c < COLS - 1 && !C.isDug(G, r, c + 1)) {
      ctx.fillStyle = 'rgba(196,150,102,.13)';
      roundRect(x + gap + w * 0.9, y + gap, w * 0.1, w, rad);
      ctx.fill();
    }
  }

  function drawMole(x, y, t) {
    if (!S) return;
    const digging = S.act && S.act.kind === 'dig';
    const moving = S.act && S.act.kind === 'move';
    const dir = S.act ? S.act.dir : 'down';
    const face = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    const bob = digging ? Math.sin(t * 20) * TS * 0.03 : Math.sin(t * 2.6) * TS * 0.018;
    const cx = x + TS / 2;
    const cy = y + TS / 2 + bob;
    const b = TS * 0.40;

    ctx.save();

    // 뒤쪽 빛무리 (터널 속에서 캐릭터가 떠 보이게)
    const halo = ctx.createRadialGradient(cx, cy, b * 0.2, cx, cy, b * 1.8);
    halo.addColorStop(0, 'rgba(255,226,160,.20)');
    halo.addColorStop(1, 'rgba(255,226,160,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, b * 1.8, 0, Math.PI * 2);
    ctx.fill();

    // 그림자
    ctx.fillStyle = 'rgba(0,0,0,.20)';
    ctx.beginPath();
    ctx.ellipse(cx, y + TS * 0.88, b * 0.86, b * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();

    // 몸통
    ctx.fillStyle = '#8a5a34';
    ctx.beginPath();
    ctx.ellipse(cx, cy + b * 0.30, b * 0.80, b * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();

    // 배
    ctx.fillStyle = '#d1a479';
    ctx.beginPath();
    ctx.ellipse(cx + face * b * 0.04, cy + b * 0.55, b * 0.50, b * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();

    // 주둥이
    ctx.fillStyle = '#e2bb92';
    ctx.beginPath();
    ctx.ellipse(cx + face * b * 0.10, cy + b * 0.16, b * 0.40, b * 0.27, 0, 0, Math.PI * 2);
    ctx.fill();

    // 눈
    const blink = (Math.sin(t * 1.7) > 0.985) ? 0.15 : 1;
    ctx.fillStyle = '#2f2118';
    [-1, 1].forEach((sg) => {
      ctx.beginPath();
      ctx.ellipse(cx + sg * b * 0.30 + face * b * 0.07, cy - b * 0.04, b * 0.115, b * 0.145 * blink, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    if (blink === 1) {
      ctx.fillStyle = '#fff';
      [-1, 1].forEach((sg) => {
        ctx.beginPath();
        ctx.arc(cx + sg * b * 0.30 + face * b * 0.07 + b * 0.035, cy - b * 0.09, b * 0.042, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // 코
    ctx.fillStyle = '#e8735a';
    ctx.beginPath();
    ctx.ellipse(cx + face * b * 0.16, cy + b * 0.10, b * 0.095, b * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
    // 입
    ctx.strokeStyle = 'rgba(70,44,26,.6)';
    ctx.lineWidth = Math.max(1, b * 0.05);
    ctx.beginPath();
    ctx.arc(cx + face * b * 0.16, cy + b * 0.2, b * 0.14, 0.25, Math.PI - 0.25);
    ctx.stroke();

    // 헬멧
    ctx.fillStyle = '#f2b544';
    ctx.beginPath();
    ctx.arc(cx, cy - b * 0.36, b * 0.56, Math.PI * 1.02, Math.PI * 1.98);
    ctx.fill();
    ctx.fillStyle = '#f7ca64';
    ctx.beginPath();
    ctx.ellipse(cx, cy - b * 0.40, b * 0.74, b * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dc9a24';
    ctx.beginPath();
    ctx.ellipse(cx, cy - b * 0.30, b * 0.56, b * 0.06, 0, 0, Math.PI);
    ctx.fill();

    // 램프
    const glow = 0.6 + Math.sin(t * 4) * 0.12;
    ctx.fillStyle = 'rgba(255,240,180,' + (glow * 0.28).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(cx, cy - b * 0.86, b * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4b3a68';
    ctx.beginPath();
    ctx.arc(cx, cy - b * 0.86, b * 0.19, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9a3';
    ctx.beginPath();
    ctx.arc(cx, cy - b * 0.86, b * 0.11, 0, Math.PI * 2);
    ctx.fill();

    // 곡괭이
    const swing = digging ? Math.sin(t * 18) * 0.55 : 0;
    // 광산 좌우 끝에서는 곡괭이가 화면 밖으로 나가지 않게 안쪽으로
    const col = S ? S.mole.c : 4;
    const side = face === -1 ? -1 : col >= COLS - 1 ? -1 : 1;
    ctx.save();
    ctx.translate(cx + side * b * 0.98, cy + b * 0.30);
    ctx.rotate(side * (0.26 + swing));
    ctx.fillStyle = '#b07a45';
    roundRect(-b * 0.055, -b * 1.05, b * 0.11, b * 1.25, b * 0.05);
    ctx.fill();
    ctx.fillStyle = '#c08a52';
    roundRect(-b * 0.055, -b * 1.05, b * 0.045, b * 1.25, b * 0.02);
    ctx.fill();
    ctx.fillStyle = '#9aa4ae';
    ctx.beginPath();
    ctx.moveTo(-b * 0.42, -b * 1.16);
    ctx.quadraticCurveTo(0, -b * 1.56, b * 0.42, -b * 1.16);
    ctx.quadraticCurveTo(0, -b * 1.32, -b * 0.42, -b * 1.16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath();
    ctx.moveTo(-b * 0.3, -b * 1.2);
    ctx.quadraticCurveTo(0, -b * 1.44, b * 0.3, -b * 1.2);
    ctx.quadraticCurveTo(0, -b * 1.3, -b * 0.3, -b * 1.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 발
    const step = moving ? Math.sin(t * 26) * b * 0.1 : 0;
    ctx.fillStyle = '#6d4526';
    ctx.beginPath();
    ctx.ellipse(cx - b * 0.32, cy + b * 0.98 + step, b * 0.19, b * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + b * 0.32, cy + b * 0.98 - step, b * 0.19, b * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /* ------------------------------------------------ 입자·글자 */
  const parts = [];
  const texts = [];

  function spawnDust(x, y, tint, n) {
    for (let i = 0; i < (n || 3); i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = TS * (0.6 + Math.random() * 1.2);
      parts.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - TS * 0.6,
        life: 0.45 + Math.random() * 0.3, max: 0.75,
        size: TS * (0.03 + Math.random() * 0.045),
        color: tint || '#c79a68', g: 320, type: 'dot',
      });
    }
  }
  function spawnBurst(x, y, color, n) {
    for (let i = 0; i < (n || 10); i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = TS * (1.2 + Math.random() * 2.6);
      parts.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.4 + Math.random() * 0.45, max: 0.85,
        size: TS * (0.03 + Math.random() * 0.05),
        color: color, g: 520, type: 'dot',
      });
    }
  }
  function spawnRing(x, y, color) {
    parts.push({ x: x, y: y, vx: 0, vy: 0, life: 0.5, max: 0.5, size: TS * 0.2, color: color, g: 0, type: 'ring' });
  }
  function spawnStar(x, y, color) {
    parts.push({ x: x, y: y, vx: 0, vy: -TS * 0.5, life: 0.55, max: 0.55, size: TS * 0.16, color: color, g: 0, type: 'star' });
  }
  function floatText(x, y, text, color) {
    texts.push({ x: x, y: y, text: text, color: color, life: 0.85, max: 0.85 });
  }

  function updateFx(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.g * dt;
      p.vx *= 0.98;
    }
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i];
      t.life -= dt;
      t.y -= TS * 0.9 * dt;
      if (t.life <= 0) texts.splice(i, 1);
    }
  }

  function drawParts() {
    parts.forEach((p) => {
      const k = p.life / p.max;
      ctx.globalAlpha = k < 1 ? k : 1;
      if (p.type === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(2, TS * 0.07 * k);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 + (1 - k) * 3.4), 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.type === 'star') {
        ctx.fillStyle = p.color;
        const sz = p.size * (0.6 + k * 0.8);
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI / 4) * i;
          const rr = i % 2 === 0 ? sz : sz * 0.4;
          const px = p.x + Math.cos(a) * rr, py = p.y + Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + k * 0.8), 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.globalAlpha = 1;
  }

  function drawTexts() {
    texts.forEach((t) => {
      const k = t.life / t.max;
      ctx.globalAlpha = (k < 0.7 ? k / 0.7 : 1) * 0.95;
      ctx.font = '900 ' + Math.round(TS * 0.24) + 'px "Apple SD Gothic Neo", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = Math.max(2, TS * 0.06);
      ctx.strokeStyle = 'rgba(255,250,235,.9)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
      ctx.textAlign = 'left';
    });
    ctx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------ 렌더 */
  function render(t) {
    if (!VW || !S) return;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, VW, VH);

    // 배경
    const bg = ctx.createLinearGradient(0, 0, 0, VH);
    bg.addColorStop(0, '#6b4630');
    bg.addColorStop(1, '#3f2818');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, VW, VH);

    // 카메라 (귀환·긴급구조 중에는 지상까지 함께 올라간다)
    let moleWorldY = S.mole.r * TS;
    const lifting = S.phase === 'lift' || S.phase === 'rescue';
    if (lifting) {
      const k = Math.min(1, S.liftT / T.liftSec);
      moleWorldY -= k * k * (S.mole.r * TS + TS * 0.6);
    }
    const targetCam = moleWorldY - VH * 0.56;
    if (camY === null) camY = targetCam;
    camY += (targetCam - camY) * 0.16;
    const maxCam = Math.max(0, T.maxRows * TS - VH);
    camY = clamp(camY, -TS * 0.6, maxCam);

    const shake = S.shake > 0 ? S.shake : 0;
    const sx = Math.sin(t * 74) * 7 * shake;
    const sy = Math.cos(t * 61) * 6 * shake;
    ctx.save();
    ctx.translate(sx, sy);

    const row0 = Math.floor(camY / TS) - 1;
    const row1 = row0 + Math.ceil(VH / TS) + 3;

    for (let r = Math.max(0, row0); r <= row1; r++) {
      const y = r * TS - camY;
      for (let c = 0; c < COLS; c++) {
        const x = OX + c * TS;
        if (C.isDug(G, r, c)) { drawTunnel(r, c, x, y); continue; }
        const cell = C.cellAt(G, r, c);
        drawTile(r, c, x, y, cell, t);
        // 파는 중 표시
        const p = C.digProgress(G, r, c);
        if (p > 0) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255,236,190,.5)';
          ctx.lineWidth = Math.max(1.6, TS * 0.05);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(x + TS / 2, y + TS / 2, TS * 0.31, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
          ctx.stroke();
          ctx.fillStyle = 'rgba(30,16,6,.16)';
          ctx.beginPath();
          ctx.arc(x + TS / 2, y + TS / 2, TS * 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        // 곡괭이 부족 표시
        if (cell.tier > G.up.pick) {
          ctx.save();
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = '#2b1c12';
          roundRect(x + TS * 0.28, y + TS * 0.66, TS * 0.44, TS * 0.22, TS * 0.08);
          ctx.fill();
          ctx.fillStyle = '#ffe1a8';
          ctx.font = '900 ' + Math.round(TS * 0.15) + 'px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Lv.' + cell.tier, x + TS / 2, y + TS * 0.82);
          ctx.textAlign = 'left';
          ctx.restore();
        }
      }
    }

    // 깊이 표시
    if (OX > 26) {
      ctx.save();
      ctx.font = '800 ' + Math.round(TS * 0.17) + 'px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,240,210,.32)';
      ctx.textAlign = 'right';
      const startMark = Math.max(1, Math.floor(row0 / 10) * 10);
      for (let r = startMark; r <= row1; r += 10) {
        if (r <= 0) continue;
        const y = r * TS - camY;
        ctx.fillText(r + 'm', OX - 3, y + TS * 0.62);
      }
      ctx.textAlign = 'left';
      ctx.restore();
    }

    // 지상 표지
    if (camY < TS * 3) {
      const y = 0 - camY;
      ctx.save();
      ctx.fillStyle = 'rgba(255,250,235,.92)';
      roundRect(OX + T.startCol * TS + TS * 0.08, y + TS * 0.1, TS * 0.84, TS * 0.34, TS * 0.12);
      ctx.fill();
      ctx.fillStyle = '#6b4325';
      ctx.font = '900 ' + Math.round(TS * 0.18) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('지상', OX + T.startCol * TS + TS / 2, y + TS * 0.36);
      ctx.textAlign = 'left';
      ctx.restore();
    }

    // 줄 (귀환 중)
    if (lifting) {
      const ropeX = OX + S.mole.c * TS + TS / 2;
      const ropeTop = -camY - 20;
      ctx.strokeStyle = 'rgba(214,176,120,.85)';
      ctx.lineWidth = Math.max(2, TS * 0.055);
      ctx.beginPath();
      ctx.moveTo(ropeX, ropeTop);
      ctx.lineTo(ropeX, moleWorldY - camY - TS * 0.1);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,235,180,.25)';
      ctx.beginPath();
      ctx.arc(OX + S.mole.c * TS + TS / 2, moleWorldY - camY, TS * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 조각 → 두더지 → 숫자 (두더지가 항상 보이도록)
    drawParts();
    drawMole(OX + S.mole.c * TS, moleWorldY - camY, t);
    drawTexts();
    ctx.restore();

    // 비네트
    const vg = ctx.createRadialGradient(VW / 2, VH * 0.45, VH * 0.25, VW / 2, VH * 0.5, VH * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(30,16,8,.34)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, VW, VH);
  }

  /* ------------------------------------------------------------ HUD */
  let hudT = 0;
  let saveT = 0;
  function syncHud(force) {
    if (!S) return;
    const oxPct = clamp(S.ox / S.oxMax * 100, 0, 100);
    const bagPct = clamp(S.bag.length / S.cap * 100, 0, 100);
    const oxFill = $('#ox-fill'), bagFill = $('#bag-fill');
    oxFill.style.width = oxPct.toFixed(1) + '%';
    bagFill.style.width = bagPct.toFixed(1) + '%';
    oxFill.classList.toggle('low', oxPct <= 26);
    bagFill.classList.toggle('low', bagPct >= 82);
    $('#ox-label').textContent = '산소 ' + Math.ceil(S.ox);
    $('#bag-label').textContent = '배낭 ' + S.bag.length + '/' + S.cap;
    $('#hud-depth').textContent = S.mole.r;
    $('#hud-layer').textContent = C.layerName(S.mole.r);
    let v = 0;
    for (let i = 0; i < S.bag.length; i++) v += S.bag[i].v;
    $('#hud-gems').textContent = '💎 ' + fmt(v);
    $('#dyn-count').textContent = S.dyn;
    const dynBtn = $('#btn-dyn');
    dynBtn.classList.toggle('empty', S.dyn <= 0);
    const lift = $('#btn-lift');
    lift.style.transform = (bagPct >= 100 || oxPct <= 22) ? 'scale(1.04)' : '';
    lift.style.boxShadow = (bagPct >= 100 || oxPct <= 22) ? '0 0 0 3px rgba(232,115,90,.45), 0 3px 0 #e2bd75' : '';
  }

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    toastT = 1.7;
  }

  /* ------------------------------------------------------------ 이벤트 처리 */
  function handleEvents() {
    if (!S) return;
    for (let i = 0; i < S.events.length; i++) {
      const e = S.events[i];
      const wx = OX + (e.c !== undefined ? e.c : S.mole.c) * TS + TS / 2;
      const wy = (e.r !== undefined ? e.r : S.mole.r) * TS - (camY || 0) + TS / 2;
      if (e.t === 'dig') {
        Sfx.dig();
        if (Math.random() < 0.5) spawnDust(wx + (Math.random() - 0.5) * TS * 0.4, wy + TS * 0.1, '#c79a68', 2);
      } else if (e.t === 'break') {
        Sfx.breakRock();
        spawnBurst(wx, wy, e.mod === 'hard' ? '#b3a48f' : '#c79a68', e.mod === 'hard' ? 12 : 8);
        spawnDust(wx, wy, '#b98a5a', 5);
      } else if (e.t === 'get') {
        Sfx.get(e.v);
        if (clock - saveT > 2.5) { saveT = clock; save(); }
        const col = C.ORES[e.k] ? C.ORES[e.k].glyph : '#f2c85a';
        spawnStar(wx, wy, '#fff6c9');
        spawnBurst(wx, wy, col, e.art ? 16 : 8);
        floatText(wx + TS * 0.22, wy - TS * 0.34, '+' + e.v, e.art ? '#c9871b' : '#557a2a');
        if (e.first) toast(e.art ? '새 유물 발견! ' + C.nameOf(e.k) : '도감 등록! ' + C.nameOf(e.k));
      } else if (e.t === 'boom') {
        Sfx.boom();
        spawnRing(wx, wy, '#ffd27a');
        spawnRing(wx, wy, '#ff9b6a');
        spawnBurst(wx, wy, '#ffb36b', 22);
        floatText(wx, wy - TS * 0.5, '쾅!', '#d9542f');
      } else if (e.t === 'full') {
        Sfx.full();
        toast('배낭이 가득! 귀환하세요');
      } else if (e.t === 'blocked') {
        Sfx.full();
        toast('더 단단한 바위! 곡괭이 Lv.' + e.need + ' 필요');
      } else if (e.t === 'step') {
        Sfx.step();
        if (clock - saveT > 2.5) { saveT = clock; save(); }
      } else if (e.t === 'rescue') {
        Sfx.rescue();
        toast('산소 0! 무료 긴급 구조 출발');
      } else if (e.t === 'lift') {
        Sfx.lift();
      } else if (e.t === 'codexAll') {
        toast('도감 완성! 보너스 ' + e.v + ' 코인');
        Sfx.buy();
      } else if (e.t === 'arrive') {
        showResult();
      }
    }
  }

  /* ------------------------------------------------------------ 루프 */
  let last = 0;
  let clock = 0;
  function frame(ms) {
    requestAnimationFrame(frame);
    const now = ms / 1000;
    let dt = last ? now - last : 1 / 60;
    last = now;
    if (dt > 0.06) dt = 0.06;
    if (dt < 0) dt = 0;
    clock += dt;

    if (screen === 'mine' && S && !paused) {
      if (S.phase === 'dig' || S.phase === 'lift' || S.phase === 'rescue') {
        C.step(G, S, dt, input.dir ? { dir: input.dir } : null);
        handleEvents();
        if (S.phase === 'done') { /* arrive 이벤트에서 결과 표시 */ }
      }
      hudT += dt;
      if (hudT > 0.08) { hudT = 0; syncHud(); }
    }
    if (toastT > 0) {
      toastT -= dt;
      if (toastT <= 0) $('#toast').classList.remove('show');
    }
    updateFx(dt);
    if (screen === 'mine') render(clock);
  }

  /* ------------------------------------------------------------ 입력 */
  const DIR_KEYS = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'down', ArrowUp: 'up',
    a: 'left', d: 'right', s: 'down', w: 'up', A: 'left', D: 'right', S: 'down', W: 'up',
  };

  function setupInput() {
    $$('.pad-btn[data-dir]').forEach((btn) => {
      const dir = btn.getAttribute('data-dir');
      const on = (ev) => {
        ev.preventDefault();
        if (!S || S.phase !== 'dig') return;
        input.dir = dir;
        btn.classList.add('on');
        Sfx.ensure();
      };
      const off = () => { btn.classList.remove('on'); if (input.dir === dir) input.dir = null; };
      btn.addEventListener('pointerdown', on);
      btn.addEventListener('pointerup', off);
      btn.addEventListener('pointercancel', off);
      btn.addEventListener('pointerleave', off);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    });

    $('#btn-dyn').addEventListener('click', () => {
      if (!S || S.phase !== 'dig') return;
      const r = C.useDynamite(G, S);
      if (!r.ok) { toast(r.reason === 'empty' ? '다이너마이트가 없어요 (상점)' : '지금은 쓸 수 없어요'); Sfx.full(); }
      else { handleEvents(); syncHud(true); }
    });

    $('#btn-lift').addEventListener('click', () => {
      if (!S || S.phase !== 'dig') return;
      C.lift(G, S);
      handleEvents();
    });

    window.addEventListener('keydown', (e) => {
      if (screen !== 'mine' || !S) return;
      const d = DIR_KEYS[e.key];
      if (d) { e.preventDefault(); input.dir = d; }
      if (e.key === ' ') { e.preventDefault(); $('#btn-lift').click(); }
      if (e.key === 'Escape') { input.dir = null; }
    });
    window.addEventListener('keyup', (e) => {
      const d = DIR_KEYS[e.key];
      if (d) { e.preventDefault(); if (input.dir === d) input.dir = null; }
    });

    // 스와이프
    let sx = 0, sy = 0, swiping = false, st = 0;
    const wrap = $('#mine-wrap');
    wrap.addEventListener('pointerdown', (e) => {
      if (!S || S.phase !== 'dig') return;
      swiping = true; sx = e.clientX; sy = e.clientY; st = performance.now();
      Sfx.ensure();
    });
    wrap.addEventListener('pointerup', (e) => {
      if (!swiping) return;
      swiping = false;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      const ad = Math.abs(dx), ay = Math.abs(dy);
      if (Math.max(ad, ay) < 22) return;
      input.dir = ad > ay ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      setTimeout(() => { input.dir = null; }, 90);
    });
    wrap.addEventListener('pointercancel', () => { swiping = false; });

    $$('[data-sound-icon]').forEach((el) => {
      el.parentElement.addEventListener('click', toggleSound);
    });

    $('#btn-enter').addEventListener('click', () => { Sfx.ensure(); startRun(); });
    $('#btn-shop').addEventListener('click', () => goto('shop'));
    $('#btn-codex').addEventListener('click', () => goto('codex'));
    $('#btn-shop-back').addEventListener('click', () => goto('home'));
    $('#btn-codex-back').addEventListener('click', () => goto('home'));
    $('#btn-again').addEventListener('click', () => startRun());
    $('#btn-home').addEventListener('click', goHome);
    ['pick', 'bag', 'tank', 'dyn'].forEach((k) => {
      $('#buy-' + k).addEventListener('click', () => doBuy(k));
    });

    $('#btn-help').addEventListener('click', () => {
      $('#modal-help').classList.remove('hidden');
      $('#modal-help').setAttribute('aria-hidden', 'false');
    });
    $('#btn-help-close').addEventListener('click', () => {
      $('#modal-help').classList.add('hidden');
      $('#modal-help').setAttribute('aria-hidden', 'true');
    });
    $('#btn-reset').addEventListener('click', () => {
      if (!window.confirm('모든 기록(코인·장비·도감·터널)을 지울까요?')) return;
      try { window.localStorage.removeItem(T.saveKey); } catch (e) {}
      G = C.newGame((Date.now() ^ 0x5f3759df) >>> 0);
      S = null;
      save();
      $('#modal-help').classList.add('hidden');
      renderHome();
      setSoundUI();
    });

    window.addEventListener('resize', () => { resize(); });
    window.addEventListener('orientationchange', () => setTimeout(resize, 250));
    document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
    window.addEventListener('pagehide', save);
  }

  /* ------------------------------------------------------------ 부팅 */
  function boot() {
    G = loadGame();
    if (!G.coins && !G.runs && !G.dug.length) G.sound = true;
    setSoundUI();
    setupInput();
    renderHome();
    goto('home');
    resize();
    requestAnimationFrame(frame);
    // 첫 제스처에서 오디오 준비
    const unlock = () => { Sfx.ensure(); window.removeEventListener('pointerdown', unlock); };
    window.addEventListener('pointerdown', unlock);
  }

  /* ------------------------------------------------------------ 테스트 훅 */
  window.MOLE_TEST = {
    freeze(v) { paused = !!v; },
    game() { return G; },
    run() { return S; },
    screen() { return screen; },
    goto: goto,
    enter: startRun,
    home: goHome,
    tick(n, dir) {
      if (!S) return null;
      for (let i = 0; i < n; i++) {
        C.step(G, S, 1 / 60, dir ? { dir: dir } : null);
        handleEvents();
      }
      syncHud(true);
      render(clock);
      return C.summary(G, S);
    },
    press(dir, on) { input.dir = on === false ? null : dir; },
    lift() { if (S) { C.lift(G, S); handleEvents(); } },
    dynamite() { if (!S) return null; const r = C.useDynamite(G, S); handleEvents(); syncHud(true); return r; },
    settleNow() { if (S && !S.settled) { this.finish(); } return S ? S.settled : null; },
    finish() { if (S) { C.lift(G, S); for (let i = 0; i < 120 && S.phase !== 'done'; i++) C.step(G, S, 1 / 60, null); showResult(); } return S ? S.settled : null; },
    state() { return S ? C.summary(G, S) : null; },
    give(n) { G.coins += n; renderHome(); renderShop(); save(); return G.coins; },
    buy(k) { const r = C.buy(G, k); renderShop(); renderHome(); save(); return r; },
    setMole(r, c) { if (S) { S.mole = { r: r, c: c }; if (r > S.maxDepth) S.maxDepth = r; camY = null; syncHud(true); render(clock); } },
    cellAt(r, c) { return C.cellAt(G, r, c); },
    findOre(minRow, maxRow) {
      for (let r = minRow; r <= maxRow; r++) {
        for (let c = 0; c < COLS; c++) {
          if (C.isDug(G, r, c)) continue;
          const cell = C.cellAt(G, r, c);
          if (cell.ore && cell.mod !== 'hard') return { r: r, c: c, k: cell.ore };
        }
      }
      return null;
    },
    digTo(r, c) {
      // 검증용: 목표 칸까지 실제 규칙으로 파고 내려간다 (시간은 넉넉히)
      if (!S) return false;
      const used = [];
      let guard = 0;
      while (S.mole.c !== c) {
        if (S.mole.c < c) { input.dir = 'right'; C.step(G, S, 1 / 60, { dir: 'right' }); }
        else { input.dir = 'left'; C.step(G, S, 1 / 60, { dir: 'left' }); }
        S.ox = Math.min(S.oxMax, S.ox + 1);
        if (++guard > 4000) return false;
      }
      while (S.mole.r !== r) {
        C.step(G, S, 1 / 60, { dir: 'down' });
        S.ox = Math.min(S.oxMax, S.ox + 1);
        if (++guard > 8000) return false;
      }
      return true;
    },
    layout() {
      const d = document.documentElement, b = document.body;
      const wrap = $('#mine-wrap');
      return {
        sw: Math.max(d.scrollWidth, b.scrollWidth),
        sh: Math.max(d.scrollHeight, b.scrollHeight),
        iw: window.innerWidth, ih: window.innerHeight,
        ts: TS, ox: OX, vw: VW, vh: VH,
        wrap: wrap ? { w: wrap.clientWidth, h: wrap.clientHeight } : null,
        canvas: { w: cv.width, h: cv.height },
        cols: COLS,
        boardW: TS * COLS,
      };
    },
    hudText() {
      return {
        depth: $('#hud-depth').textContent,
        layer: $('#hud-layer').textContent,
        ox: $('#ox-label').textContent,
        bag: $('#bag-label').textContent,
        gems: $('#hud-gems').textContent,
        dyn: $('#dyn-count').textContent,
        toast: $('#toast').textContent,
        toastShown: $('#toast').classList.contains('show'),
        resultHidden: $('#panel-result').classList.contains('hidden'),
        total: $('#res-total').textContent,
      };
    },
    canvasInk() {
      // 캔버스에 실제로 그림이 그려졌는지 (픽셀 다양성)
      const w = cv.width, h = cv.height;
      if (!w || !h) return { ok: false, colors: 0 };
      const data = ctx.getImageData(0, 0, w, h).data;
      const seen = {};
      let n = 0;
      for (let i = 0; i < data.length; i += 4 * 97) {
        const k = (data[i] >> 4) + ',' + (data[i + 1] >> 4) + ',' + (data[i + 2] >> 4);
        if (!seen[k]) { seen[k] = 1; n++; }
      }
      return { ok: n > 8, colors: n };
    },
    save: save,
    resetSave() {
      try { window.localStorage.removeItem(T.saveKey); } catch (e) {}
      G = C.newGame(424242);
      S = null;
      save();
      renderHome();
      return G.seed;
    },
    sim(cfg) {
      const g = C.newGame(cfg.seed);
      if (cfg.up) Object.assign(g.up, cfg.up);
      const s = C.newRun(g);
      const snaps = {}, log = [];
      let dir = null, next = 0;
      const steps = cfg.steps;
      for (let i = 0; i < steps; i++) {
        while (cfg.script && next < cfg.script.length && cfg.script[next][0] === i) {
          dir = cfg.script[next][1]; next++;
        }
        C.step(g, s, cfg.dt, dir ? { dir: dir } : null);
        for (let j = 0; j < s.events.length; j++) {
          const e = s.events[j];
          log.push([i, e.t, e.k || e.mod || '', e.c === undefined ? -1 : e.c, e.r === undefined ? -1 : e.r]);
        }
        if (cfg.snapSteps.indexOf(i) >= 0) snaps['' + i] = this.snap(g, s);
      }
      const cells = (cfg.cells || []).map(function (rc) {
        const cell = C.cellAt(g, rc[0], rc[1]);
        return { r: cell.r, c: cell.c, hard: cell.hard, tier: cell.tier, ore: cell.ore, mod: cell.mod, kind: cell.kind, layer: cell.layer };
      });
      return { snaps: snaps, log: log, final: this.snap(g, s), cells: cells };
    },
    snap(g, s) {
      const col = Object.keys(s.collected).sort();
      return {
        phase: s.phase,
        ox: s.ox,
        moleR: s.mole.r,
        moleC: s.mole.c,
        bag: s.bag.length,
        bagValue: s.bag.reduce(function (a, b) { return a + b.v; }, 0),
        maxDepth: s.maxDepth,
        bonus: s.bonus,
        dyn: s.dyn,
        coins: g.coins,
        codex: C.codexCount(g),
        collected: col.map(function (k) { return [k, s.collected[k]]; }),
      };
    },
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
