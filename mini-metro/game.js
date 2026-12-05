/* ============================================================================
   미니 메트로 노선 · MINI METRO — 화면 · 입력 · 사운드
   ========================================================================== */
(function () {
  'use strict';

  const C = window.MM_CORE;
  const W = C.WORLD;
  const SH = C.SHAPE_NAME;
  const SAVE_KEY = 'mini.metro.v1';

  const $ = (sel) => document.querySelector(sel);
  const cv = $('#map');
  const ctx = cv.getContext('2d');

  const el = {
    home: $('#home'), play: $('#play'),
    cityList: $('#city-list'),
    hudCity: $('#hud-city'), hudWeek: $('#hud-week'),
    hudDelivered: $('#hud-delivered'), hudGoal: $('#hud-goal'),
    hudStars: $('#hud-stars'), goalFill: $('#goal-fill'),
    chips: $('#line-chips'), bridgeNum: $('#bridge-num'),
    tip: $('#tip'), toast: $('#toast'), netchip: $('#netchip'), netchipText: $('#netchip-text'),
    overlay: $('#overlay'), sheetTitle: $('#sheet-title'), sheetSub: $('#sheet-sub'),
    sheetBody: $('#sheet-body'), sheetFoot: $('#sheet-foot')
  };

  /* --------------------------------------------------------------- 저장 */
  function loadSave() {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        return { best: raw.best || {}, muted: !!raw.muted, games: raw.games || 0 };
      }
    } catch (e) { /* 저장소를 못 쓰면 새로 시작 */ }
    return { best: {}, muted: false, games: 0 };
  }
  function writeSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* noop */ }
  }
  let save = loadSave();

  /* --------------------------------------------------------------- 사운드 */
  const sound = {
    ctx: null,
    ensure() {
      if (!sound.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) { try { sound.ctx = new AC(); } catch (e) { sound.ctx = null; } }
      }
      if (sound.ctx && sound.ctx.state === 'suspended') sound.ctx.resume().catch(() => {});
    },
    tone(freq, dur, type, vol, slideTo, delay) {
      if (!sound.ctx || save.muted) return;
      const t0 = sound.ctx.currentTime + (delay || 0);
      const osc = sound.ctx.createOscillator();
      const gain = sound.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol || 0.07, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(sound.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    },
    connect() { sound.tone(620, 0.07, 'triangle', 0.06); sound.tone(920, 0.07, 'triangle', 0.045, null, 0.055); },
    ding() { sound.tone(880, 0.09, 'sine', 0.05); sound.tone(1320, 0.12, 'sine', 0.04, null, 0.06); },
    board() { sound.tone(520, 0.05, 'sine', 0.03); },
    warn() { sound.tone(300, 0.14, 'square', 0.035); },
    goal() { sound.tone(660, 0.1, 'triangle', 0.05); sound.tone(880, 0.1, 'triangle', 0.05, null, 0.09); sound.tone(1180, 0.16, 'triangle', 0.05, null, 0.18); },
    upgrade() { sound.tone(520, 0.1, 'triangle', 0.05); sound.tone(780, 0.12, 'triangle', 0.05, null, 0.09); },
    over() { sound.tone(440, 0.18, 'sine', 0.055, 300); sound.tone(300, 0.26, 'sine', 0.05, 180, 0.16); },
    tap() { sound.tone(760, 0.04, 'sine', 0.035); },
    chug() { sound.tone(120, 0.07, 'sine', 0.014, 88); }
  };

  /* ---------------------------------------------------------------- 상태 */
  let game = null;
  let selected = 0;
  let drag = null;
  let view = { w: 0, h: 0, dpr: 1, scale: 1, ox: 0, oy: 0, cardW: 0, cardH: 0 };
  let lastT = 0;
  let clock = 0;
  let effects = [];
  let toastTimer = 0;
  let tipTimer = 0;
  let shake = 0;
  let lastHud = {};

  const terrain = document.createElement('canvas');
  const tctx = terrain.getContext('2d');

  /* --------------------------------------------------------------- helpers */
  function roundRect(g, x, y, w, h, r) {
    const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.arcTo(x + w, y, x + w, y + h, rr);
    g.arcTo(x + w, y + h, x, y + h, rr);
    g.arcTo(x, y + h, x, y, rr);
    g.arcTo(x, y, x + w, y, rr);
    g.closePath();
  }

  function shapePath(g, shape, x, y, r) {
    g.beginPath();
    if (shape === 'circle') {
      g.arc(x, y, r, 0, Math.PI * 2);
    } else if (shape === 'triangle') {
      const h = r * 1.12;
      g.moveTo(x, y - h);
      g.lineTo(x + r * 1.04, y + h * 0.74);
      g.lineTo(x - r * 1.04, y + h * 0.74);
      g.closePath();
    } else if (shape === 'square') {
      const s = r * 0.86;
      g.rect(x - s, y - s, s * 2, s * 2);
    } else if (shape === 'star') {
      const R = r * 1.14, r2 = r * 0.47;
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 ? r2 : R;
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath();
    } else {
      g.moveTo(x, y - r * 1.1);
      g.lineTo(x + r * 0.9, y);
      g.lineTo(x, y + r * 1.1);
      g.lineTo(x - r * 0.9, y);
      g.closePath();
    }
  }

  function pointAt(geo, pos) {
    const cum = geo.cum;
    let i = 1;
    while (i < cum.length - 1 && cum[i] < pos) i++;
    const a = geo.pts[i - 1], b = geo.pts[i];
    const seg = cum[i] - cum[i - 1] || 1;
    const t = Math.max(0, Math.min(1, (pos - cum[i - 1]) / seg));
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      ang: Math.atan2(b.y - a.y, b.x - a.x)
    };
  }

  /* --------------------------------------------------------------- 홈 화면 */
  function svgShape(shape, x, y, r, fill, stroke, sw) {
    const f = fill || '#fffefb';
    const s = stroke || '#3f4348';
    const w = sw || 1.5;
    if (shape === 'circle') return `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`;
    if (shape === 'square') return `<rect x="${x - r * 0.86}" y="${y - r * 0.86}" width="${r * 1.72}" height="${r * 1.72}" rx="1" fill="${f}" stroke="${s}" stroke-width="${w}"/>`;
    if (shape === 'triangle') return `<path d="M${x} ${y - r * 1.12} L${x + r * 1.04} ${y + r * 0.74} L${x - r * 1.04} ${y + r * 0.74} Z" fill="${f}" stroke="${s}" stroke-width="${w}"/>`;
    if (shape === 'diamond') return `<path d="M${x} ${y - r * 1.1} L${x + r * 0.9} ${y} L${x} ${y + r * 1.1} L${x - r * 0.9} ${y} Z" fill="${f}" stroke="${s}" stroke-width="${w}"/>`;
    let pts = '';
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.47 : r * 1.14;
      pts += `${(x + Math.cos(a) * rr).toFixed(1)},${(y + Math.sin(a) * rr).toFixed(1)} `;
    }
    return `<polygon points="${pts.trim()}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`;
  }

  function miniMap(city) {
    const MW = 100, MH = 72;
    const mx = (x) => ((x + 30) / 460) * MW;
    const my = (y) => (y / W.h) * MH;
    const riverPts = city.river.pts.map(([x, y]) => `${mx(x).toFixed(1)},${my(y).toFixed(1)}`).join(' ');
    const rw = Math.max(3, (city.river.w / 460) * MW);
    const parks = city.parks.map(([x, y, r]) =>
      `<ellipse cx="${mx(x).toFixed(1)}" cy="${my(y).toFixed(1)}" rx="${((r / 460) * MW).toFixed(1)}" ry="${((r / 460) * MW * 1.1).toFixed(1)}" fill="#e6efdb"/>`
    ).join('');
    const pts = {
      seoul: [[0.18, 0.16], [0.46, 0.2], [0.78, 0.3], [0.34, 0.62], [0.66, 0.82]],
      tokyo: [[0.22, 0.3], [0.5, 0.14], [0.74, 0.34], [0.3, 0.68], [0.62, 0.6]],
      london: [[0.16, 0.24], [0.4, 0.12], [0.62, 0.28], [0.76, 0.6], [0.36, 0.72]],
      paris: [[0.2, 0.14], [0.44, 0.28], [0.7, 0.18], [0.28, 0.6], [0.66, 0.74]],
      endless: [[0.18, 0.22], [0.5, 0.34], [0.8, 0.24], [0.36, 0.66], [0.7, 0.7]]
    }[city.id] || [[0.18, 0.16], [0.46, 0.2], [0.78, 0.3], [0.34, 0.62], [0.66, 0.82]];
    const route = [pts[0], pts[1], pts[2]].map(p => `${(p[0] * MW).toFixed(1)},${(p[1] * MH).toFixed(1)}`).join(' ');
    const route2 = [pts[3], pts[1], pts[4]].map(p => `${(p[0] * MW).toFixed(1)},${(p[1] * MH).toFixed(1)}`).join(' ');
    const shapes = ['circle', 'triangle', 'square', 'star', 'diamond'];
    const st = pts.map((p, i) => svgShape(shapes[i % 4], p[0] * MW, p[1] * MH, i === 3 ? 3.4 : 3, '#fffefb', '#41464c', 1.2)).join('');
    return `<svg viewBox="0 0 ${MW} ${MH}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="${MW}" height="${MH}" fill="#fbf7ee"/>
      ${parks}
      <polyline points="${riverPts}" fill="none" stroke="#cfe2ea" stroke-width="${rw.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>
      <polyline points="${route2}" fill="none" stroke="#fffdf8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <polyline points="${route2}" fill="none" stroke="#5aa9dd" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
      <polyline points="${route}" fill="none" stroke="#fffdf8" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
      <polyline points="${route}" fill="none" stroke="#e8755f" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      ${st}
    </svg>`;
  }

  function starRow(n) {
    return '★'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n));
  }

  function renderHome() {
    el.cityList.innerHTML = C.CITIES.map((city) => {
      const b = save.best[city.id] || { delivered: 0, stars: 0 };
      return `<button class="city-card${city.goals ? '' : ' endless'}" data-city="${city.id}">
        <div class="city-map">${miniMap(city)}</div>
        <div class="city-info">
          <h2>${city.name} <small>${city.tag}</small></h2>
          <p>${city.desc}</p>
          <div class="city-meta"><span class="stars">${starRow(b.stars || 0)}</span><span>최고 ${b.delivered || 0} 수송</span></div>
        </div>
        <span class="city-go" aria-hidden="true">▶</span>
      </button>`;
    }).join('');
    el.cityList.querySelectorAll('.city-card').forEach((btn) => {
      btn.addEventListener('click', () => { sound.ensure(); sound.tap(); startGame(btn.dataset.city); });
    });

    const rows = Object.values(save.best);
    const totalStars = rows.reduce((a, b) => a + (b.stars || 0), 0);
    const bestAll = rows.reduce((a, b) => Math.max(a, b.delivered || 0), 0);
    const cleared = rows.filter(b => (b.stars || 0) > 0).length;
    $('#stat-stars').textContent = totalStars;
    $('#stat-best').textContent = bestAll;
    $('#stat-cities').textContent = cleared;
    $('#sound-label').textContent = save.muted ? '소리 꺼짐' : '소리 켜짐';
  }

  /* --------------------------------------------------------------- 화면 전환 */
  function show(name) {
    el.home.classList.toggle('is-on', name === 'home');
    el.play.classList.toggle('is-on', name === 'play');
  }

  /* --------------------------------------------------------------- 시작 */
  function startGame(cityId, seed) {
    game = C.newGame(cityId, seed);
    selected = 0;
    effects = [];
    drag = null;
    shake = 0;
    lastHud = {};
    hideOverlay();
    show('play');
    requestAnimationFrame(() => {
      resize();
      paintChips();
      syncHud(true);
      el.tip.textContent = '역을 드래그해 이으면 열차가 달려요!';
      el.tip.classList.remove('is-hidden');
      clearTimeout(tipTimer);
      tipTimer = setTimeout(() => el.tip.classList.add('is-hidden'), 6500);
      lastT = performance.now();
    });
  }

  function endGameToHome() {
    if (game) recordBest();
    game = null;
    hideOverlay();
    show('home');
    renderHome();
  }

  function recordBest() {
    if (!game) return;
    const id = game.cityId;
    const cur = save.best[id] || { delivered: 0, stars: 0 };
    save.best[id] = {
      delivered: Math.max(cur.delivered || 0, game.delivered),
      stars: Math.max(cur.stars || 0, game.stars)
    };
    save.games = (save.games || 0) + 1;
    writeSave();
  }

  /* --------------------------------------------------------------- 크기 */
  function resize() {
    const wrap = $('#map-wrap');
    const r = wrap.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    view.w = r.width;
    view.h = r.height;
    view.dpr = dpr;
    const pad = 10;
    view.scale = Math.min((view.w - pad * 2) / W.w, (view.h - pad * 2) / W.h);
    view.cardW = W.w * view.scale;
    view.cardH = W.h * view.scale;
    view.ox = (view.w - view.cardW) / 2;
    view.oy = (view.h - view.cardH) / 2;
    cv.width = Math.round(view.w * dpr);
    cv.height = Math.round(view.h * dpr);
    cv.style.width = view.w + 'px';
    cv.style.height = view.h + 'px';
    buildTerrain();
  }

  /* --------------------------------------------------------------- 지형 캐시 */
  function buildTerrain() {
    if (!game || !view.cardW) return;
    const dpr = view.dpr;
    const pw = Math.max(2, Math.round(view.cardW * dpr));
    const ph = Math.max(2, Math.round(view.cardH * dpr));
    terrain.width = pw;
    terrain.height = ph;
    const g = tctx;
    g.setTransform(pw / W.w, 0, 0, ph / W.h, 0, 0);
    g.clearRect(0, 0, W.w, W.h);

    // 종이 바탕
    g.fillStyle = '#fdfbf6';
    g.fillRect(0, 0, W.w, W.h);

    // 은은한 점 격자
    g.fillStyle = 'rgba(214, 201, 178, .38)';
    for (let x = 16; x < W.w; x += 20) {
      for (let y = 16; y < W.h; y += 20) {
        g.beginPath();
        g.arc(x, y, 0.85, 0, Math.PI * 2);
        g.fill();
      }
    }

    // 공원
    for (const [x, y, r] of (game.city.parks || [])) {
      g.beginPath();
      g.ellipse(x, y, r, r * 1.06, -0.3, 0, Math.PI * 2);
      g.fillStyle = '#e6efdb';
      g.fill();
      g.strokeStyle = '#dae6cb';
      g.lineWidth = 1.2;
      g.stroke();
      g.fillStyle = 'rgba(150, 176, 126, .55)';
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.6;
        g.beginPath();
        g.arc(x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45, 1.6, 0, Math.PI * 2);
        g.fill();
      }
    }

    // 강
    const river = game.city.river;
    const path = () => {
      g.beginPath();
      river.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    };
    g.lineJoin = 'round';
    g.lineCap = 'round';
    path();
    g.strokeStyle = '#bedae4';
    g.lineWidth = river.w + 2.5;
    g.stroke();
    path();
    g.strokeStyle = '#cfe3ea';
    g.lineWidth = river.w;
    g.stroke();
    path();
    g.strokeStyle = 'rgba(232, 244, 248, .75)';
    g.lineWidth = Math.max(3, river.w - 11);
    g.stroke();

    // 강 이름
    const mid = river.pts[Math.floor(river.pts.length / 2)];
    g.save();
    g.translate(mid[0], mid[1] - river.w * 0.18);
    g.fillStyle = 'rgba(112, 150, 164, .5)';
    g.font = '600 9px "Apple SD Gothic Neo", -apple-system, "Noto Sans KR", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(game.city.tag, 0, 0);
    g.restore();

    // 도시 표기
    g.fillStyle = 'rgba(178, 164, 141, .95)';
    g.font = '700 8px "Apple SD Gothic Neo", -apple-system, "Noto Sans KR", sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(`${game.city.en} · ${game.city.tag}`, 14, 12);
    g.strokeStyle = 'rgba(226, 215, 196, .9)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(14, 25);
    g.lineTo(14 + 26, 25);
    g.stroke();
  }

  /* --------------------------------------------------------------- 렌더 */
  function render() {
    const { w, h, dpr } = view;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // 배경
    const bgGrad = ctx.createRadialGradient(w * 0.2, -40, 40, w * 0.2, -40, h * 1.2);
    bgGrad.addColorStop(0, '#f9f4ea');
    bgGrad.addColorStop(1, '#f2ecdf');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    if (!game) return;

    if (shake > 0) {
      ctx.save();
      ctx.translate(Math.sin(clock * 60) * shake * 1.6, Math.cos(clock * 71) * shake * 1.2);
    }

    // 카드 그림자
    ctx.save();
    ctx.shadowColor = 'rgba(120, 100, 68, .16)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 7;
    roundRect(ctx, view.ox, view.oy, view.cardW, view.cardH, 20 * view.scale);
    ctx.fillStyle = '#fdfbf6';
    ctx.fill();
    ctx.restore();

    // 지형
    if (terrain.width) ctx.drawImage(terrain, view.ox, view.oy, view.cardW, view.cardH);

    ctx.save();
    roundRect(ctx, view.ox, view.oy, view.cardW, view.cardH, 20 * view.scale);
    ctx.clip();
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.scale, view.scale);

    drawLines();
    drawDrag();
    drawTrains();
    drawStations();
    drawEffects();

    ctx.restore();

    if (shake > 0) ctx.restore();

    drawSideInfo();
  }

  function drawLines() {
    const g = ctx;
    for (let i = 0; i < game.lines.length; i++) {
      const line = game.lines[i];
      const geo = line.geo;
      if (!geo || geo.pts.length < 2) continue;
      const on = i === selected;
      g.beginPath();
      geo.pts.forEach((p, k) => (k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      g.lineJoin = 'round';
      g.lineCap = 'round';
      g.strokeStyle = 'rgba(255, 253, 248, .97)';
      g.lineWidth = (on ? 9.2 : 7.5);
      g.stroke();
      g.strokeStyle = line.hex;
      g.lineWidth = on ? 5.8 : 4.7;
      g.stroke();
      // 다리 구간 표시
      for (let k = 1; k < geo.pts.length; k++) {
        if (!geo.water[k]) continue;
        const a = geo.pts[k - 1], b = geo.pts[k];
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        g.save();
        g.translate(mx, my);
        g.rotate(ang);
        g.fillStyle = 'rgba(255, 253, 248, .95)';
        for (const dx of [-3.2, 3.2]) {
          roundRect(g, dx - 1.1, -6, 2.2, 12, 1);
          g.fill();
        }
        g.restore();
      }
    }
  }

  function drawDrag() {
    if (!drag || !drag.active) return;
    const from = C.stationById(game, drag.from);
    if (!from) return;
    const line = game.lines[drag.line];
    const color = line ? line.hex : '#e8755f';
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(drag.x, drag.y);
    ctx.stroke();
    ctx.restore();

    if (drag.target != null) {
      const t = C.stationById(game, drag.target);
      if (t) {
        ctx.beginPath();
        ctx.arc(t.x, t.y, 18, 0, Math.PI * 2);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }
    }
    ctx.beginPath();
    ctx.arc(from.x, from.y, 16, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawStations() {
    const g = ctx;
    const selLine = game.lines[selected];
    for (const st of game.stations) {
      const onSel = selLine && selLine.stations.includes(st.id);
      // 선택 노선 표시 링 (노선 색은 은은하게)
      if (onSel) {
        g.save();
        g.globalAlpha = 0.55;
        g.setLineDash([2.6, 3.2]);
        g.beginPath();
        g.arc(st.x, st.y, 16.6, 0, Math.PI * 2);
        g.strokeStyle = selLine.hex;
        g.lineWidth = 2.4;
        g.stroke();
        g.restore();
      }
      // 도착 펄스
      if (st.justArrived > 0) {
        g.beginPath();
        g.arc(st.x, st.y, 13 + (1 - st.justArrived) * 10, 0, Math.PI * 2);
        g.strokeStyle = `rgba(90, 169, 221, ${0.35 * st.justArrived})`;
        g.lineWidth = 1.6;
        g.stroke();
      }
      // 과부하 링
      if (st.overload > 0) {
        const p = Math.min(1, st.overload / C.OVERLOAD_TIME);
        g.beginPath();
        g.arc(st.x, st.y, 17, 0, Math.PI * 2);
        g.strokeStyle = 'rgba(224, 96, 78, .18)';
        g.lineWidth = 3;
        g.stroke();
        g.beginPath();
        g.arc(st.x, st.y, 17, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
        g.strokeStyle = '#e0604e';
        g.lineWidth = 3;
        g.lineCap = 'round';
        g.stroke();
      }
      shapePath(g, st.shape, st.x, st.y, 11.2);
      g.fillStyle = '#fffefb';
      g.fill();
      g.strokeStyle = st.overload > 0 ? '#c9503c' : '#3f4348';
      g.lineWidth = 2.4;
      g.stroke();

      drawWaiting(st);
    }
  }

  function drawWaiting(st) {
    const n = st.wait.length;
    if (!n) return;
    const g = ctx;
    const shown = Math.min(n, 6);
    const iw = 5.6, gap = 2.4;
    const extra = n > 6 ? 8.5 : 0;
    const wid = shown * (iw + gap) + 3 + extra;
    const bh = 11.6;
    const bx = st.x - wid / 2;
    const by = st.y + 14.5;
    roundRect(g, bx, by, wid, bh, bh / 2);
    g.fillStyle = 'rgba(255, 253, 247, .96)';
    g.fill();
    g.strokeStyle = st.wait.length >= C.OVERLOAD_LIMIT ? '#eab5a7' : '#e9e0ce';
    g.lineWidth = 0.9;
    g.stroke();
    let x = bx + 2.2 + iw / 2;
    for (let i = 0; i < shown; i++) {
      shapePath(g, st.wait[i].dest, x, by + bh / 2, 2.9);
      g.fillStyle = st.wait.length >= C.OVERLOAD_LIMIT ? '#c9503c' : '#5c626a';
      g.fill();
      x += iw + gap;
    }
    if (n > 6) {
      g.fillStyle = '#8d8477';
      g.font = '700 6px -apple-system, "Noto Sans KR", sans-serif';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText('+' + (n - 6), bx + wid - 7.4, by + bh / 2 + 0.2);
    }
  }

  function drawTrains() {
    const g = ctx;
    for (const line of game.lines) {
      if (!line.geo || line.geo.total <= 0) continue;
      for (const tr of line.trains) {
        let pos = tr.pos;
        if (tr.dwell > 0) {
          const back = tr.inDir || tr.dir;
          pos = Math.max(0, Math.min(line.geo.total, pos - back * 12));
        }
        const p = pointAt(line.geo, pos);
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.ang);
        const bob = tr.anim * 0.5;
        roundRect(g, -10, -5 - bob, 20, 10, 4);
        g.fillStyle = '#fffdf8';
        g.fill();
        g.strokeStyle = line.hex;
        g.lineWidth = 1.9;
        g.stroke();
        g.save();
        roundRect(g, -10, -5 - bob, 20, 10, 4);
        g.clip();
        g.fillStyle = line.hex;
        g.fillRect(-10, -5 - bob, 20, 3.1);
        g.restore();
        g.fillStyle = 'rgba(63, 67, 72, .55)';
        roundRect(g, -6.4, -0.9 - bob, 3.4, 4.2, 1.1);
        g.fill();
        roundRect(g, -1.6, -0.9 - bob, 3.4, 4.2, 1.1);
        g.fill();
        roundRect(g, 3.2, -0.9 - bob, 2.8, 4.2, 1.1);
        g.fill();
        g.restore();
      }
    }
  }

  function drawEffects() {
    const g = ctx;
    for (let i = effects.length - 1; i >= 0; i--) {
      const fx = effects[i];
      fx.life -= 0.016;
      if (fx.life <= 0) { effects.splice(i, 1); continue; }
      const t = 1 - fx.life / fx.max;
      g.globalAlpha = Math.max(0, fx.life / fx.max);
      g.fillStyle = fx.color;
      g.font = `800 ${fx.size}px -apple-system, "Noto Sans KR", sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(fx.text, fx.x, fx.y - t * 16);
      g.globalAlpha = 1;
    }
  }

  function drawSideInfo() {
    const spare = view.ox;
    if (spare < 250) return;
    const g = ctx;
    const pw = Math.min(210, spare - 34);
    const x = view.ox - pw - 18;
    const y = view.oy + 14;

    g.save();
    g.shadowColor = 'rgba(120, 100, 68, .10)';
    g.shadowBlur = 14;
    g.shadowOffsetY = 5;
    roundRect(g, x, y, pw, 196, 16);
    g.fillStyle = '#fdfbf6';
    g.fill();
    g.restore();

    g.fillStyle = '#b7a98f';
    g.font = '800 9px -apple-system, "Noto Sans KR", sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText('MINI METRO', x + 16, y + 16);
    g.fillStyle = '#34383d';
    g.font = '800 15px "Apple SD Gothic Neo", -apple-system, "Noto Sans KR", sans-serif';
    g.fillText(`${game.city.name} 노선`, x + 16, y + 30);

    const shapes = ['circle', 'triangle', 'square', 'star', 'diamond'];
    shapes.forEach((sh, i) => {
      const sx = x + 20 + i * ((pw - 34) / 5);
      shapePath(g, sh, sx, y + 66, 6.4);
      g.fillStyle = '#fffefb';
      g.fill();
      g.strokeStyle = '#4a4f55';
      g.lineWidth = 1.4;
      g.stroke();
    });
    g.fillStyle = '#9a9184';
    g.font = '600 8.5px "Apple SD Gothic Neo", -apple-system, "Noto Sans KR", sans-serif';
    g.textAlign = 'center';
    g.fillText('역 모양 = 승객의 목적지', x + pw / 2, y + 78);

    const rows = [
      ['✥', '역에서 역으로 쓱 끌어 노선을 이어요'],
      ['⇄', '같은 역을 지나는 노선끼리 갈아타요'],
      ['!', '대기 7명이 10초 넘으면 과부하!']
    ];
    rows.forEach((r, i) => {
      const ry = y + 104 + i * 28;
      roundRect(g, x + 14, ry, 18, 18, 6);
      g.fillStyle = '#f6f0e3';
      g.fill();
      g.fillStyle = '#8a8275';
      g.font = '800 9px -apple-system, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(r[0], x + 23, ry + 9.5);
      g.fillStyle = '#6f6a60';
      g.font = '600 8.6px "Apple SD Gothic Neo", -apple-system, "Noto Sans KR", sans-serif';
      g.textAlign = 'left';
      g.fillText(r[1], x + 38, ry + 9.5);
    });
    g.textBaseline = 'alphabetic';
  }

  /* --------------------------------------------------------------- HUD */
  function syncHud(force) {
    if (!game) return;
    const goals = game.city.goals;
    const lastGoal = goals ? goals[goals.length - 1] : 0;
    const h = {
      city: game.city.name,
      week: `${game.week}주차`,
      delivered: game.delivered,
      goal: goals ? goals[Math.min(game.stars, goals.length - 1)] : '∞',
      stars: starRow(game.stars),
      bridges: game.bridges,
      speed: game.speed,
      waiting: C.waitingTotal(game),
      danger: game.stations.some(s => s.wait.length >= C.OVERLOAD_LIMIT)
    };
    if (force || h.city !== lastHud.city) el.hudCity.textContent = h.city;
    if (force || h.week !== lastHud.week) el.hudWeek.textContent = h.week;
    if (force || h.delivered !== lastHud.delivered) el.hudDelivered.textContent = h.delivered;
    if (force || h.goal !== lastHud.goal) el.hudGoal.textContent = h.goal;
    if (force || h.stars !== lastHud.stars) el.hudStars.textContent = h.stars;
    if (force || h.bridges !== lastHud.bridges) el.bridgeNum.textContent = h.bridges - game.bridgesUsed >= 0 ? h.bridges - game.bridgesUsed : 0;
    el.bridgeNum.textContent = Math.max(0, game.bridges - game.bridgesUsed);
    el.goalFill.style.width = goals ? Math.min(100, (game.delivered / lastGoal) * 100) + '%' : Math.min(100, (game.week / 8) * 100) + '%';
    if (game.speed === 0) el.netchipText.textContent = '일시정지';
    else el.netchipText.textContent = `대기 ${h.waiting}`;
    el.netchip.classList.toggle('is-warn', h.danger);
    if (force || h.speed !== lastHud.speed) paintSpeed();
    lastHud = h;
  }

  function paintSpeed() {
    document.querySelectorAll('.sp').forEach((b) => {
      const v = +b.dataset.speed;
      b.classList.toggle('is-on', game && v !== 0 ? game.speed === v : game && game.speed === 0);
    });
  }

  function paintChips() {
    if (!game) return;
    el.chips.innerHTML = '';
    game.lines.forEach((line, i) => {
      const b = document.createElement('button');
      b.className = 'chip' + (i === selected ? ' is-on' : '') + (line.stations.length ? '' : ' empty');
      b.style.setProperty('--c', line.hex);
      b.textContent = line.stations.length ? String(line.stations.length) : '＋';
      b.title = `${C.lineColor(line.color).name} 노선`;
      b.addEventListener('click', () => {
        sound.ensure();
        sound.tap();
        selected = i;
        paintChips();
      });
      el.chips.appendChild(b);
    });
  }

  /* --------------------------------------------------------------- 토스트 */
  function toast(msg, ms) {
    el.toast.textContent = msg;
    el.toast.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('is-on'), ms || 1900);
  }

  /* --------------------------------------------------------------- 이벤트 */
  function handleEvents(evs) {
    for (const ev of evs) {
      if (ev.type === 'alight') {
        const st = C.stationById(game, ev.station);
        if (st) {
          effects.push({ x: st.x, y: st.y - 15, text: '+' + ev.count, color: '#3fa984', size: 9, life: 0.9, max: 0.9 });
        }
        sound.ding();
      } else if (ev.type === 'board') {
        sound.board();
      } else if (ev.type === 'depart') {
        sound.chug();
      } else if (ev.type === 'overload') {
        const st = C.stationById(game, ev.station);
        toast(`${SH[st.shape]} 역에 승객이 가득!`, 2200);
        sound.warn();
        shake = 0.7;
      } else if (ev.type === 'goal') {
        const st = C.stationById(game, ev.at);
        if (st) effects.push({ x: st.x, y: st.y - 18, text: `★ ${ev.stars}`, color: '#dba83a', size: 13, life: 1.4, max: 1.4 });
        toast(`목표 ${ev.stars}단계 달성!`, 2000);
        sound.goal();
      } else if (ev.type === 'week') {
        openWeek();
      } else if (ev.type === 'gameover') {
        game.speed = 0;
        sound.over();
        shake = 1.4;
        setTimeout(openOver, 420);
      }
    }
  }

  /* --------------------------------------------------------------- 입력 */
  function toWorld(e) {
    const r = cv.getBoundingClientRect();
    return {
      x: (e.clientX - r.left - view.ox) / view.scale,
      y: (e.clientY - r.top - view.oy) / view.scale
    };
  }

  function pick(stationX, stationY, maxR) {
    let best = null, bd = Infinity;
    for (const st of game.stations) {
      const d = Math.hypot(st.x - stationX, st.y - stationY);
      if (d <= maxR && d < bd) { bd = d; best = st; }
    }
    return best;
  }

  function lineOwners(stationId) {
    const out = [];
    game.lines.forEach((l, i) => { if (l.stations.includes(stationId)) out.push(i); });
    return out;
  }

  function onDown(e) {
    sound.ensure();
    if (!game || game.status !== 'playing') return;
    if (game.pendingUpgrade) return;
    if (el.overlay && !el.overlay.hidden) return;
    const p = toWorld(e);
    const st = pick(p.x, p.y, 22);
    if (!st) return;
    e.preventDefault();
    el.tip.classList.add('is-hidden');

    const owners = lineOwners(st.id);
    let li;
    if (owners.includes(selected)) {
      li = selected;
    } else if (game.lines[selected] && game.lines[selected].stations.length === 0) {
      // 고른 빈 노선을 이 역에서 시작
      li = selected;
    } else if (owners.length) {
      li = owners[0];
    } else {
      li = selected;
      if (!game.lines[li]) li = 0;
    }
    if (game.lines[li] && game.lines[li].stations.length && !game.lines[li].stations.includes(st.id)) {
      // 고른 노선의 끝 역부터 이어야 한다
      const line = game.lines[li];
      const a = C.stationById(game, line.stations[0]);
      const b = C.stationById(game, line.stations[line.stations.length - 1]);
      const da = a ? Math.hypot(a.x - st.x, a.y - st.y) : 0;
      const db = b ? Math.hypot(b.x - st.x, b.y - st.y) : 0;
      const from = da <= db ? line.stations[0] : line.stations[line.stations.length - 1];
      // 끝 역에서 이 역으로 끌어 오는 것과 같게 처리
      if (owners.length === 0) {
        const res = C.connect(game, li, from, st.id);
        if (!res.ok) {
          toast(res.reason === 'bridge' ? '다리가 부족해요 · 주간 보상에서 다리를 받으세요' : '이 역은 이 노선에 이을 수 없어요');
          return;
        }
        sound.connect();
        paintChips();
        drag = { active: true, from: st.id, line: li, x: p.x, y: p.y, target: null, pid: e.pointerId };
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
        return;
      }
    }
    selected = li;
    paintChips();
    drag = { active: true, from: st.id, line: li, x: p.x, y: p.y, target: null, pid: e.pointerId };
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
  }

  function onMove(e) {
    if (!drag || !drag.active) return;
    const p = toWorld(e);
    drag.x = p.x;
    drag.y = p.y;
    const st = pick(p.x, p.y, 24);
    drag.target = st && st.id !== drag.from ? st.id : null;
  }

  function onUp(e) {
    if (!drag || !drag.active) return;
    const dragCopy = drag;
    drag = null;
    try { cv.releasePointerCapture(dragCopy.pid); } catch (err) { /* noop */ }
    if (!game || game.status !== 'playing' || game.pendingUpgrade) return;
    const p = toWorld(e);
    const st = pick(p.x, p.y, 26);
    if (!st || st.id === dragCopy.from) return;
    const res = C.connect(game, dragCopy.line, dragCopy.from, st.id);
    if (res.ok) {
      sound.connect();
      paintChips();
      if (game.lines[dragCopy.line].stations.length === 2 && game.lineCount !== undefined) { /* noop */ }
    } else if (res.reason === 'bridge') {
      toast('다리가 부족해요 · 주간 보상에서 다리를 받으세요', 2300);
      sound.warn();
    } else if (res.reason === 'already') {
      toast('이미 지나가는 역이에요');
    } else if (res.reason === 'interior') {
      toast('구간을 지우려면 그 노선의 끝 역에서 끌어 주세요');
    } else if (res.reason === 'dup') {
      toast('같은 역은 한 번만 지나갈 수 있어요');
    } else if (res.reason === 'notInLine') {
      toast('이 역이 포함된 노선에서 끌어 주세요');
    }
  }

  /* --------------------------------------------------------------- 패널 */
  function showOverlay() {
    el.overlay.hidden = false;
  }
  function hideOverlay() {
    el.overlay.hidden = true;
  }

  let weekPicks = [];

  function upIcon(id) {
    const s = 'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"';
    if (id === 'train') return `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><rect x="4.5" y="3.5" width="15" height="11.5" rx="3.6" ${s}/><path d="M4.5 9.6h15M7.4 15v2.6M16.6 15v2.6M3.4 20.4h17.2" ${s}/><circle cx="8.6" cy="17.6" r="1.3" fill="currentColor" stroke="none"/><circle cx="15.4" cy="17.6" r="1.3" fill="currentColor" stroke="none"/></svg>`;
    if (id === 'line') return `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M3 17.5 8.4 8.5 14.6 14.4 21 4.8" ${s}/><circle cx="3" cy="17.5" r="1.9" fill="#fffdf8" ${s}/><circle cx="8.4" cy="8.5" r="1.9" fill="#fffdf8" ${s}/><circle cx="14.6" cy="14.4" r="1.9" fill="#fffdf8" ${s}/><circle cx="21" cy="4.8" r="1.9" fill="#fffdf8" ${s}/></svg>`;
    if (id === 'carriage') return `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><rect x="2.5" y="6.5" width="10.5" height="10" rx="2.6" ${s}/><rect x="14.5" y="8.5" width="7" height="8" rx="2.2" ${s}/><path d="M13 11.5h1.5" ${s}/><circle cx="6" cy="18.6" r="1.2" fill="currentColor" stroke="none"/><circle cx="10" cy="18.6" r="1.2" fill="currentColor" stroke="none"/><circle cx="18" cy="18.6" r="1.2" fill="currentColor" stroke="none"/></svg>`;
    return `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M2.5 15.5c4-8 15-8 19 0" ${s}/><path d="M1.5 15.5h21M4.5 15.5v4M19.5 15.5v4M8.5 9.6v5.9M15.5 9.6v5.9" ${s}/></svg>`;
  }

  function openWeek() {
    weekPicks = [];
    sound.upgrade();
    const opts = C.upgradeOptions(game);
    el.sheetTitle.textContent = `${game.week}주차 보상`;
    el.sheetSub.textContent = '2가지를 골라 노선망을 키우세요';
    el.sheetBody.innerHTML = '<div class="opts">' + opts.map((o) => `
      <button class="opt" data-pick="${o.id}" ${o.available ? '' : 'disabled'}>
        <span class="ico">${upIcon(o.id)}</span>
        <span class="lb">${o.label}</span>
        <span class="ds">${o.desc}</span>
      </button>`).join('') + '</div>';
    el.sheetFoot.innerHTML = '<button class="btn" id="btn-upgrade" disabled>2가지를 고르세요</button>';
    el.sheetBody.querySelectorAll('.opt').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.pick;
        if (weekPicks.includes(id)) {
          weekPicks = weekPicks.filter(x => x !== id);
        } else {
          if (weekPicks.length >= 2) weekPicks.shift();
          weekPicks.push(id);
        }
        paintOpts();
      });
    });
    $('#btn-upgrade').addEventListener('click', confirmWeek);
    paintOpts();
    showOverlay();
  }

  function paintOpts() {
    el.sheetBody.querySelectorAll('.opt').forEach((b) => {
      b.classList.toggle('is-on', weekPicks.includes(b.dataset.pick));
    });
    const btn = $('#btn-upgrade');
    if (!btn) return;
    if (weekPicks.length === 2) {
      btn.disabled = false;
      btn.textContent = '노선망 확장';
    } else {
      btn.disabled = true;
      btn.textContent = `${weekPicks.length}/2 선택`;
    }
  }

  function confirmWeek() {
    const res = C.applyUpgrade(game, weekPicks);
    if (!res.ok) { toast('지금은 고를 수 없어요'); return; }
    sound.upgrade();
    const addedLine = res.applied.includes('line');
    hideOverlay();
    paintChips();
    if (addedLine) {
      selected = game.lines.length - 1;
      paintChips();
      toast('새 노선이 생겼어요 · 빈 색을 골라 이어 보세요', 2400);
    } else {
      toast('노선망이 커졌어요!');
    }
    if (game.speed === 0) setSpeed(1);
    lastT = performance.now();
  }

  function openOver() {
    recordBest();
    const st = game.over ? C.stationById(game, game.over.station) : null;
    el.sheetTitle.textContent = '과부하로 멈췄어요';
    el.sheetSub.textContent = st
      ? `${SH[st.shape]} 역에 승객이 너무 많이 쌓였어요`
      : '승객이 너무 많이 쌓였어요';
    const best = save.best[game.cityId] || { delivered: game.delivered, stars: game.stars };
    el.sheetBody.innerHTML = `
      <div class="result">
        <div><b class="big">${game.delivered}</b><span>수송한 승객</span></div>
        <div><b>${game.week}</b><span>버틴 주차</span></div>
        <div><b>${starRow(game.stars)}</b><span>별점</span></div>
      </div>
      <p style="font-size:11px;color:#9a9184;margin:8px 0 0">이 도시 최고 기록 ${best.delivered} 수송</p>`;
    el.sheetFoot.innerHTML = `
      <button class="btn ghost2" id="btn-home2">도시 선택</button>
      <button class="btn" id="btn-retry">다시 하기</button>`;
    $('#btn-home2').addEventListener('click', () => { hideOverlay(); endGameToHome(); });
    $('#btn-retry').addEventListener('click', () => { hideOverlay(); startGame(game.cityId); });
    showOverlay();
  }

  function openHelp() {
    el.sheetTitle.textContent = '플레이 방법';
    el.sheetSub.textContent = '역을 이어 승객을 실어 나르세요';
    el.sheetBody.innerHTML = `
      <div class="help-row"><span class="k">✥</span><span><b>역을 끌어 이으세요.</b> 아래 색 노선을 고르고 역에서 역으로 쓱 끌면 열차가 달려요. 끝 역에서 다시 끌면 노선이 늘어나고, 지나던 역으로 끌면 그 구간이 사라져요.</span></div>
      <div class="help-row"><span class="k">○</span><span><b>승객은 목적지 모양을 들고 있어요.</b> 코랄·스카이·머스타드·에메랄드 노선에 목적지 역이 있으면 타요. 같은 역을 지나는 노선끼리는 갈아탈 수 있어요.</span></div>
      <div class="help-row"><span class="k">!</span><span><b>역 하나에 7명부터 위험.</b> 빨간 링이 다 차기 전(10초)에 승객을 실어 내보내세요. 차면 바로 게임오버!</span></div>
      <div class="help-row"><span class="k">★</span><span><b>35초마다 주간 보상.</b> 새 열차 · 새 노선 · 객차 · 다리 중 2가지를 골라 노선망을 키워요.</span></div>
      <div class="help-row"><span class="k">≈</span><span><b>강을 건너려면 다리가 필요해요.</b> 남은 다리는 노선 팔레트에 표시돼요.</span></div>
      <div class="help-row"><span class="k">❚❚</span><span><b>일시정지하고 그리세요.</b> 상단 속도 버튼으로 멈추면 편하게 노선을 고칠 수 있어요.</span></div>`;
    el.sheetFoot.innerHTML = '<button class="btn" id="btn-help-close">알겠어요</button>';
    $('#btn-help-close').addEventListener('click', hideOverlay);
    showOverlay();
  }

  /* --------------------------------------------------------------- 속도 */
  let lastSpeed = 1;
  function setSpeed(v) {
    if (!game) return;
    if (v === 0) {
      if (game.speed !== 0) lastSpeed = game.speed || 1;
      game.speed = 0;
    } else {
      game.speed = v;
      lastSpeed = v;
    }
    paintSpeed();
    syncHud(true);
  }

  /* --------------------------------------------------------------- 루프 */
  function loop(t) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.06, Math.max(0, (t - lastT) / 1000));
    lastT = t;
    clock += dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 2.6);

    if (game) {
      if (game.status === 'playing' && game.speed > 0 && !game.pendingUpgrade) {
        const evs = C.tick(game, dt * game.speed);
        if (evs.length) handleEvents(evs);
      }
      // 이펙트 수명
      for (let i = effects.length - 1; i >= 0; i--) {
        effects[i].life -= dt;
        if (effects[i].life <= 0) effects.splice(i, 1);
      }
      render();
      syncHud(false);
    }
  }

  /* --------------------------------------------------------------- 바인딩 */
  cv.addEventListener('pointerdown', onDown, { passive: false });
  cv.addEventListener('pointermove', onMove, { passive: false });
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', () => { drag = null; });

  document.querySelectorAll('.sp').forEach((b) => {
    b.addEventListener('click', () => {
      sound.ensure();
      sound.tap();
      const v = +b.dataset.speed;
      if (v === 0 && game && game.speed === 0) setSpeed(lastSpeed || 1);
      else setSpeed(v);
    });
  });

  $('#btn-home').addEventListener('click', () => {
    if (!game) { show('home'); return; }
    // 진행 중이던 기록은 남기고 나간다
    recordBest();
    game = null;
    hideOverlay();
    show('home');
    renderHome();
  });
  $('#btn-help').addEventListener('click', () => { sound.ensure(); openHelp(); });
  $('#btn-help2').addEventListener('click', () => { sound.ensure(); openHelp(); });
  $('#btn-sound').addEventListener('click', () => {
    save.muted = !save.muted;
    writeSave();
    $('#sound-label').textContent = save.muted ? '소리 꺼짐' : '소리 켜짐';
    sound.ensure();
    if (!save.muted) sound.tap();
  });

  window.addEventListener('resize', () => { resize(); });
  if (window.ResizeObserver) {
    new ResizeObserver(() => resize()).observe($('#map-wrap'));
  }
  document.addEventListener('visibilitychange', () => { lastT = performance.now(); });

  /* --------------------------------------------------------------- 시작 */
  renderHome();
  requestAnimationFrame((t) => { lastT = t; loop(t); });

  /* --------------------------------------------------------------- 테스트 훅 */
  window.MM_TEST = {
    reset(seed, cityId) { startGame(cityId || 'seoul', seed); },
    city(id, seed) { startGame(id, seed); },
    screen() { return el.play.classList.contains('is-on') ? 'play' : 'home'; },
    state() {
      if (!game) return null;
      return {
        cityId: game.cityId, status: game.status, week: game.week, speed: game.speed,
        delivered: game.delivered, stars: game.stars,
        bridges: game.bridges, bridgesUsed: game.bridgesUsed, maxLines: game.maxLines,
        pending: game.pendingUpgrade ? game.pendingUpgrade.week : null,
        waiting: C.waitingTotal(game),
        stations: game.stations.map((s) => ({
          id: s.id, x: s.x, y: s.y, shape: s.shape,
          wait: s.wait.length, overload: s.overload
        })),
        lines: game.lines.map((l) => ({
          color: l.color, hex: l.hex, stations: l.stations.slice(),
          trains: l.trains.map((t) => ({ pos: t.pos, pax: t.pax.length, cap: t.cap, dir: t.dir }))
        }))
      };
    },
    stationScreen(id) {
      const st = C.stationById(game, id);
      if (!st) return null;
      const r = cv.getBoundingClientRect();
      return {
        x: r.left + view.ox + st.x * view.scale,
        y: r.top + view.oy + st.y * view.scale,
        worldX: st.x, worldY: st.y
      };
    },
    tick(sec) {
      if (!game) return null;
      const evs = C.tick(game, sec);
      handleEvents(evs);
      syncHud(true);
      return evs.map((e) => e.type);
    },
    connect(fromId, toId, lineIdx) {
      const res = C.connect(game, lineIdx === undefined ? selected : lineIdx, fromId, toId);
      if (res.ok) { paintChips(); }
      return res;
    },
    addWaiting(id, dest, n) {
      const st = C.stationById(game, id);
      if (!st) return 0;
      const shape = dest || (game.stations.find(s => s.id !== id) || {}).shape || 'circle';
      for (let i = 0; i < (n || 1); i++) st.wait.push({ dest: shape, via: [] });
      return st.wait.length;
    },
    clearWaiting(id) {
      const st = C.stationById(game, id);
      if (st) st.wait = [];
    },
    addStations(n) {
      // 테스트용: 코어 규칙대로 역을 더 만든다
      const added = [];
      for (let i = 0; i < (n || 1) && game.stations.length < game.city.maxStations; i++) {
        const before = game.stations.length;
        game.stationTimer = 0;
        C.tick(game, 0.04);
        if (game.stations.length > before) added.push(game.stations[game.stations.length - 1].id);
      }
      return added;
    },
    bridges(n) { if (game) { game.bridges = n; game.bridgesUsed = C.totalBridges(game); } },
    setWeekTimer(v) { if (game) game.weekTimer = v; },
    clearPending() { if (game) { game.pendingUpgrade = null; hideOverlay(); } },
    week() { return game.week; },
    upgradeOptions() { return C.upgradeOptions(game); },
    pickUpgrade(picks) {
      const res = C.applyUpgrade(game, picks);
      if (res.ok) { hideOverlay(); paintChips(); syncHud(true); }
      return res;
    },
    endWeek() {
      if (!game) return null;
      game.weekTimer = game.city.weekLen;
      const evs = C.tick(game, 0.05);
      handleEvents(evs);
      return game.pendingUpgrade ? game.pendingUpgrade.week : null;
    },
    overlayOpen() { return !el.overlay.hidden; },
    toastText() { return el.toast.textContent; },
    chips() { return Array.from(el.chips.querySelectorAll('.chip')).map(c => c.textContent); },
    setSpeed(v) { setSpeed(v); },
    layout() {
      const wrap = $('#map-wrap').getBoundingClientRect();
      const hud = $('#hud').getBoundingClientRect();
      const pal = $('#palette').getBoundingClientRect();
      return {
        sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
        w: window.innerWidth, h: window.innerHeight,
        wrap: { x: wrap.x, y: wrap.y, w: wrap.width, h: wrap.height },
        hud: { x: hud.x, y: hud.y, w: hud.width, h: hud.height },
        pal: { x: pal.x, y: pal.y, w: pal.width, h: pal.height },
        card: { x: wrap.x + view.ox, y: wrap.y + view.oy, w: view.cardW, h: view.cardH },
        scale: view.scale
      };
    }
  };
})();
