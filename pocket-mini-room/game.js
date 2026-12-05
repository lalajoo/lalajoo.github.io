/* ==========================================================================
   포켓 미니 룸 · game.js
   방 렌더 · 보드 · 입력(탭/드래그) · 사운드 · 저장 · 패널
   ========================================================================== */
(function () {
  'use strict';

  var C = window.PMR_CORE;
  var ART = window.PMR_ART;
  var $ = function (id) { return document.getElementById(id); };
  var now = function () { return Date.now(); };

  var state = null;
  var screen = 'home';
  var selected = null;          // 보드에서 선택된 칸
  var editing = false;          // 방 꾸미기 모드
  var photoMode = false;
  var drag = null;
  var toastTimer = null;
  var lastRenderAt = 0;

  /* ================================ 저장 ================================= */
  function loadState() {
    var raw = null;
    try { raw = localStorage.getItem(C.SAVE_KEY); } catch (e) { raw = null; }
    state = C.deserialize(raw, now());
    C.tickEnergy(state, now());
  }
  function persist() {
    try { localStorage.setItem(C.SAVE_KEY, C.serialize(state)); } catch (e) { /* 사생활 보호 모드 */ }
  }

  /* ================================ 사운드 =============================== */
  var actx = null;
  function ac() {
    if (!actx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { actx = new AC(); } catch (e) { return null; }
    }
    if (actx.state === 'suspended') { try { actx.resume(); } catch (e) { } }
    return actx;
  }
  function tone(freq, at, dur, type, vol) {
    var a = ac(); if (!a) return;
    var t0 = a.currentTime + at;
    var osc = a.createOscillator();
    var g = a.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.09, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(a.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  function glide(f1, f2, at, dur, type, vol) {
    var a = ac(); if (!a) return;
    var t0 = a.currentTime + at;
    var osc = a.createOscillator(); var g = a.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(f1, t0);
    osc.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.08, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(a.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  var SFX = {
    open: function () { tone(660, 0, 0.09, 'triangle', 0.1); tone(990, 0.06, 0.12, 'sine', 0.07); },
    pick: function () { tone(520, 0, 0.06, 'sine', 0.05); },
    merge: function () { tone(740, 0, 0.1, 'triangle', 0.08); tone(1110, 0.08, 0.16, 'sine', 0.07); },
    big: function () { tone(880, 0, 0.1, 'triangle', 0.08); tone(1320, 0.08, 0.1, 'sine', 0.07); tone(1760, 0.16, 0.22, 'sine', 0.06); },
    place: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 0.07, 0.22, 'triangle', 0.08); }); },
    coin: function () { tone(1318, 0, 0.07, 'square', 0.04); tone(1760, 0.06, 0.1, 'square', 0.035); },
    error: function () { glide(320, 200, 0, 0.16, 'sine', 0.06); },
    gift: function () { [659, 784, 988, 1319].forEach(function (f, i) { tone(f, i * 0.08, 0.24, 'sine', 0.07); }); },
    meow: function () { glide(720, 980, 0, 0.16, 'triangle', 0.06); glide(980, 640, 0.16, 0.2, 'triangle', 0.05); },
    lamp: function () { tone(1200, 0, 0.05, 'square', 0.03); tone(1600, 0.04, 0.06, 'square', 0.025); },
    brew: function () { glide(220, 520, 0, 0.5, 'sawtooth', 0.03); },
    record: function () { tone(392, 0, 0.3, 'sine', 0.05); tone(523, 0.1, 0.4, 'sine', 0.04); },
    tick: function () { tone(900, 0, 0.04, 'square', 0.02); },
    complete: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, i * 0.11, 0.5, 'triangle', 0.08); }); }
  };
  function sfx(name) { if (state && state.muted) return; if (SFX[name]) { try { SFX[name](); } catch (e) { } } }

  /* ============================== 방 기하 ================================ */
  function floorPoint(u, v) { return { x: 30 + 170 * u + 170 * v, y: 210 - 80 * u + 80 * v }; }
  function wallPoint(side, s, h) {
    return side === 'left'
      ? { x: 30 + 170 * s, y: 210 - 80 * s - 100 * h }
      : { x: 200 + 170 * s, y: 130 + 80 * s - 100 * h };
  }
  function slotGeom(slot) {
    var p = slot.place;
    if (p.area === 'floor') {
      var pt = floorPoint(p.u, p.v);
      var t = (p.u + p.v) / 2;
      return { x: pt.x, y: pt.y, sc: (0.60 + 0.34 * t) * (slot.scMul || 1), area: 'floor', lift: slot.lift || 0 };
    }
    if (p.area === 'left' || p.area === 'right') {
      var w = wallPoint(p.area, p.s, p.h);
      return { x: w.x, y: w.y, sc: 0.46, area: p.area, lift: 0 };
    }
    return { x: p.x, y: p.y, sc: p.sc || 0.6, area: 'free', lift: 0 };
  }
  function slotScale(slot) { return slotGeom(slot).sc; }

  /* =============================== 방 그리기 ============================= */
  function wallAndFloor(room) {
    var edge = shade(room.wall, -26), edge2 = shade(room.floor, -30);
    return ''
      + '<defs>'
      + '<linearGradient id="wallL" x1="0" y1="0" x2="0.2" y2="1"><stop offset="0" stop-color="' + room.wall + '"/><stop offset="1" stop-color="' + shade(room.wall, -8) + '"/></linearGradient>'
      + '<linearGradient id="wallR" x1="0" y1="0" x2="1" y2="0.4"><stop offset="0" stop-color="' + shade(room.wall, -14) + '"/><stop offset="1" stop-color="' + room.wall2 + '"/></linearGradient>'
      + '<linearGradient id="floorG" x1="0.2" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="' + shade(room.floor, 18) + '"/><stop offset="1" stop-color="' + shade(room.floor, -34) + '"/></linearGradient>'
      + '<radialGradient id="roomGlow" cx="0.5" cy="0.15" r="0.75"><stop offset="0" stop-color="' + room.glow + '" stop-opacity="0.9"/><stop offset="1" stop-color="' + room.glow + '" stop-opacity="0"/></radialGradient>'
      + '<linearGradient id="beam" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.34"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>'
      + '<filter id="roomShadow" x="-12%" y="-12%" width="124%" height="128%"><feDropShadow dx="0" dy="8" stdDeviation="9" flood-color="#b0805a" flood-opacity="0.20"/></filter>'
      + '</defs>'
      + '<g filter="url(#roomShadow)">'
      + '<path d="M30 210 L30 110 L200 30 L200 130 Z" fill="url(#wallL)"/>'
      + '<path d="M200 130 L200 30 L370 110 L370 210 Z" fill="url(#wallR)"/>'
      + '<path d="M30 210 L200 130 L370 210 L200 290 Z" fill="url(#floorG)"/>'
      + '</g>'
      // 벽 하단 몰딩
      + '<path d="M30 202 L200 122 L200 130 L30 210 Z" fill="#fff8ee" opacity="0.7"/>'
      + '<path d="M200 122 L370 202 L370 210 L200 130 Z" fill="#fff2e4" opacity="0.5"/>'
      + '<path d="M30 202 L200 122 L370 202" fill="none" stroke="' + edge + '" stroke-width="1.6" opacity="0.55"/>'
      // 모서리·상단 트임
      + '<path d="M30 110 L200 30 L370 110" fill="none" stroke="' + edge + '" stroke-width="4" stroke-linejoin="round"/>'
      + '<path d="M200 30 L200 130" stroke="' + edge + '" stroke-width="2.4" opacity="0.5"/>'
      + '<path d="M30 110 L30 206" stroke="' + edge + '" stroke-width="2.4" opacity="0.4"/>'
      + '<path d="M370 110 L370 206" stroke="' + edge + '" stroke-width="2.4" opacity="0.4"/>'
      + '<path d="M30 210 L200 290 L370 210" fill="none" stroke="' + edge2 + '" stroke-width="3" stroke-linejoin="round" opacity="0.55"/>'
      + '<path d="M30 210 L30 110 L200 30 L370 110 L370 210" fill="none" stroke="' + edge + '" stroke-width="1.2" opacity="0.25"/>'
      // 바닥 나뭇결
      + '<path d="M92 235 L232 148 M128 258 L284 168 M60 216 L188 138" stroke="' + edge2 + '" stroke-width="1" opacity="0.18"/>'
      // 햇살 · 은은한 빛
      + '<path d="M30 110 L200 30 L248 30 L108 130 Z" fill="url(#beam)"/>'
      + '<ellipse cx="200" cy="118" rx="148" ry="66" fill="url(#roomGlow)"/>'
      + '<ellipse cx="200" cy="205" rx="120" ry="46" fill="' + room.glow + '" opacity="0.10"/>';
  }
  function shade(hex, amt) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    r = Math.max(0, Math.min(255, r + amt)); g = Math.max(0, Math.min(255, g + amt)); b = Math.max(0, Math.min(255, b + amt));
    return '#' + [r, g, b].map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
  }

  function artInner(id) {
    return ART.svg(id).replace(/^<g class="art art-[^"]*" data-art="[^"]*">/, '').replace(/<\/g>$/, '');
  }

  function furnGroup(slot, i, st, geom) {
    var m = ART.size(slot.art);
    var w = m.w, h = m.h;
    var dx = st ? st.dx : 0, dy = st ? st.dy : 0;
    var tone = st ? st.tone : 0;
    var shadow = geom.area === 'floor'
      ? '<ellipse cx="0" cy="0" rx="' + (w * 0.40) + '" ry="' + (w * 0.10) + '" fill="' + shade('#c9a583', -18) + '" opacity="0.26"/>'
      : '';
    return '<g class="furn tone-' + tone + '" data-slot="' + i + '" data-art="' + slot.art + '" '
      + 'transform="translate(' + (geom.x + dx) + ' ' + (geom.y + dy - geom.lift) + ') scale(' + geom.sc + ')">'
      + shadow
      + '<rect x="' + (-w / 2) + '" y="' + (-h) + '" width="' + w + '" height="' + h + '" fill="transparent" pointer-events="all"/>'
      + '<g class="art-wrap"><g class="art">' + artInner(slot.art) + '</g></g>'
      + '</g>';
  }

  function ghostGroup(slot, i, geom) {
    var m = ART.size(slot.art);
    var sc = geom.sc;
    var plusX = m.w * sc * 0.30, plusY = -m.h * sc * 0.55;
    return '<g class="ghost" data-slot="' + i + '" transform="translate(' + geom.x + ' ' + (geom.y - geom.lift) + ')">'
      + '<ellipse class="ghost-ring" cx="0" cy="0" rx="' + Math.max(16, m.w * sc * 0.30) + '" ry="' + Math.max(6, m.w * sc * 0.10) + '"/>'
      + '<g class="ghost-art tone-0" transform="scale(' + sc + ')">' + artInner(slot.art) + '</g>'
      + '<g class="ghost-badge" transform="translate(' + plusX + ' ' + plusY + ')">'
      + '<circle r="9" fill="#fffdf8" stroke="#d9b795" stroke-width="1.4" stroke-dasharray="3 2.5"/>'
      + '<text y="4.2" text-anchor="middle" font-size="13" font-weight="800" fill="#c08f6a" stroke="none">+</text>'
      + '</g></g>';
  }

  function renderRoom() {
    var room = C.ROOMS[state.room];
    var out = [wallAndFloor(room)];
    var floorItems = [];
    room.slots.forEach(function (slot, i) {
      var st = C.slotState(state, state.room, i);
      var geom = slotGeom(slot);
      if (st) {
        if (geom.area === 'floor') floorItems.push({ slot: slot, i: i, st: st, geom: geom, flat: !!slot.flat });
        else out.push(furnGroup(slot, i, st, geom));
      } else if (!photoMode) {
        out.push(ghostGroup(slot, i, geom));
      }
    });
    floorItems.sort(function (a, b) {
      if (a.flat !== b.flat) return a.flat ? -1 : 1;
      return a.geom.y - b.geom.y;
    });
    floorItems.forEach(function (it) { out.push(furnGroup(it.slot, it.i, it.st, it.geom)); });
    $('room-svg').innerHTML = out.join('');
  }

  /* ============================== 보드 그리기 ============================ */
  function iconSvg(id, cls) {
    var m = ART.has(id) ? ART.size(id) : { w: 60, h: 50 };
    return '<svg class="' + (cls || '') + '" viewBox="' + (-m.w / 2) + ' ' + (-m.h) + ' ' + m.w + ' ' + (m.h + 6) + '">'
      + '<ellipse cx="0" cy="1" rx="' + (m.w * 0.32) + '" ry="' + (m.w * 0.07) + '" fill="#d9b795" opacity="0.35"/>'
      + '<g class="art">' + artInner(id) + '</g></svg>';
  }

  function renderBoard() {
    var board = $('board');
    var html = '';
    for (var i = 0; i < C.BOARD_SIZE; i++) {
      var id = state.board[i];
      var cls = 'cell';
      if (!id) cls += ' is-empty';
      if (id === 'box') cls += ' is-box';
      if (id && id !== 'box') cls += ' has';
      if (selected === i) cls += ' is-sel';
      html += '<div class="' + cls + '" data-i="' + i + '" role="gridcell">';
      if (id) html += iconSvg(id);
      html += '</div>';
    }
    board.innerHTML = html;
    var free = C.countFree(state);
    $('board-free').textContent = free + '칸 비어 있음';
  }

  /* ================================ HUD ================================= */
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  function renderHud() {
    $('stat-stars').querySelector('b').textContent = fmt(state.stars);
    $('stat-coins').querySelector('b').textContent = fmt(state.coins);
    $('stat-energy').querySelector('b').textContent = state.energy + '/' + C.ENERGY_MAX;
    var em = $('stat-energy').querySelector('em');
    var left = C.energyIn(state, now());
    em.textContent = state.energy >= C.ENERGY_MAX ? '가득' : Math.ceil(left / 1000) + '초';
    var giftBtn = $('btn-gift');
    if (C.dailyReady(state, now())) giftBtn.classList.add('is-ready');
    else giftBtn.classList.remove('is-ready');
    var muteBtn = $('btn-mute'), muteHome = $('btn-mute-home');
    if (muteBtn) muteBtn.textContent = state.muted ? '🔕' : '🔔';
    if (muteHome) muteHome.textContent = state.muted ? '🔕' : '🔔';
    $('btn-box').innerHTML = (state.energy > 0 ? '상자 열기 <small>⚡1</small>' : '상자 열기 <small>●30</small>');
  }

  function renderRoomHead() {
    var room = C.ROOMS[state.room];
    $('room-name').textContent = room.name;
    $('room-tag').textContent = room.tagline;
    var prog = C.roomProgress(state, state.room);
    $('room-badge').textContent = prog.filled + ' / ' + prog.total + (prog.done ? ' 완성!' : '');
    var tabs = '';
    C.ROOMS.forEach(function (r, i) {
      var cls = 'room-tab';
      if (i === state.room) cls += ' is-on';
      if (!state.unlocked[i]) cls += ' is-locked';
      if (state.completed[i]) cls += ' is-done';
      tabs += '<button class="' + cls + '" data-room="' + i + '" aria-label="' + r.name + '">' + (state.unlocked[i] ? (i + 1) : '🔒') + '</button>';
    });
    $('room-tabs').innerHTML = tabs;
    $('room-tip').textContent = editing ? '가구를 탭해 색·위치를 바꿔요' : '빈 자리를 탭해 가구를 놓아요';
    $('btn-edit').setAttribute('aria-pressed', editing ? 'true' : 'false');
  }

  function render() {
    renderHud();
    renderRoomHead();
    renderRoom();
    renderBoard();
    lastRenderAt = now();
  }

  /* ================================ 토스트 ============================== */
  function toast(msg, ms) {
    var el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, ms || 1600);
  }
  function roomToast(msg) {
    var el = $('room-toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.hidden = true; }, 1800);
  }

  /* ================================ 이펙트 ============================== */
  function floatText(text, cx, cy, color) {
    var el = document.createElement('div');
    el.className = 'fx-float';
    el.textContent = text;
    el.style.left = cx + 'px';
    el.style.top = cy + 'px';
    if (color) el.style.color = color;
    $('fx').appendChild(el);
    setTimeout(function () { el.remove(); }, 950);
  }
  function sparkle(cx, cy, color) {
    for (var i = 0; i < 6; i++) {
      var s = document.createElement('i');
      s.className = 'fx-spark';
      s.style.left = (cx + (Math.random() - 0.5) * 40) + 'px';
      s.style.top = (cy + (Math.random() - 0.5) * 30) + 'px';
      s.style.background = color || '#f7cf83';
      s.style.setProperty('--dx', ((Math.random() - 0.5) * 60) + 'px');
      s.style.setProperty('--dy', (-20 - Math.random() * 40) + 'px');
      $('fx').appendChild(s);
      (function (node) { setTimeout(function () { node.remove(); }, 750); })(s);
    }
  }
  function cellCenter(i) {
    var el = $('board').querySelector('[data-i="' + i + '"]');
    if (!el) return { x: innerWidth / 2, y: innerHeight / 2 };
    var r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  /* ============================== 방 인터랙션 =========================== */
  var INTERACT = {
    lamp: { cls: 'pop-light', sfx: 'lamp', note: '반짝' }, floorlamp: { cls: 'pop-light', sfx: 'lamp', note: '반짝' },
    sconce: { cls: 'pop-light', sfx: 'lamp', note: '반짝' }, moonlamp: { cls: 'pop-light', sfx: 'lamp', note: '반짝' },
    chandelier: { cls: 'pop-light', sfx: 'lamp', note: '반짝' }, stringlights: { cls: 'pop-light', sfx: 'lamp', note: '반짝' },
    desklamp: { cls: 'pop-light', sfx: 'lamp', note: '반짝' }, candles: { cls: 'pop-light', sfx: 'lamp', note: '반짝' },
    catbed: { cls: 'wiggle', sfx: 'meow', note: '야옹' }, cattower: { cls: 'wiggle', sfx: 'meow', note: '야옹' },
    catbowl: { cls: 'wiggle', sfx: 'meow', note: '냠냠' }, toyball: { cls: 'wiggle', sfx: 'meow', note: '톡' },
    scratcher: { cls: 'wiggle', sfx: 'meow', note: '긁적' },
    coffee: { cls: 'squish', sfx: 'brew', note: '모락모락' }, record: { cls: 'spin', sfx: 'record', note: '♪' },
    clock: { cls: 'wiggle', sfx: 'tick', note: '째깍' }, tent: { cls: 'squish', sfx: 'tick', note: '아늑' },
    plant: { cls: 'sway', sfx: 'tick', note: '살랑' }, bigtree: { cls: 'sway', sfx: 'tick', note: '살랑' },
    bear: { cls: 'squish', sfx: 'tick', note: '안녕' }, bed: { cls: 'squish', sfx: 'tick', note: '폭신' },
    rug: { cls: 'squish', sfx: 'tick', note: '폭신' }, beanbag: { cls: 'squish', sfx: 'tick', note: '폭신' },
    sofa: { cls: 'squish', sfx: 'tick', note: '폭신' }, cloudsofa: { cls: 'squish', sfx: 'tick', note: '폭신' },
    teacups: { cls: 'squish', sfx: 'tick', note: '홀짝' }, cafetable: { cls: 'squish', sfx: 'tick', note: '딸깍' },
    cakestand: { cls: 'wiggle', sfx: 'tick', note: '달콤' }, breadboard: { cls: 'wiggle', sfx: 'tick', note: '바삭' },
    telescope: { cls: 'wiggle', sfx: 'tick', note: '반짝' }, starmap: { cls: 'pop-light', sfx: 'tick', note: '별' },
    vase: { cls: 'sway', sfx: 'tick', note: '향긋' }, picture: { cls: 'wiggle', sfx: 'tick', note: '예쁨' },
    menuboard: { cls: 'wiggle', sfx: 'tick', note: '오늘의 메뉴' }, hutch: { cls: 'wiggle', sfx: 'tick', note: '반짝' },
    monitor: { cls: 'pop-light', sfx: 'tick', note: '켜짐' }, books: { cls: 'wiggle', sfx: 'tick', note: '사각' },
    bookshelf: { cls: 'wiggle', sfx: 'tick', note: '사각' }, bookcase: { cls: 'wiggle', sfx: 'tick', note: '사각' },
    paperbasket: { cls: 'wiggle', sfx: 'tick', note: '휙' }, basket: { cls: 'wiggle', sfx: 'tick', note: '휙' },
    curtain: { cls: 'sway', sfx: 'tick', note: '사아' }, blanketbox: { cls: 'wiggle', sfx: 'tick', note: '폭신' },
    record2: { cls: 'spin', sfx: 'record', note: '♪' }, teatable: { cls: 'squish', sfx: 'tick', note: '딸깍' },
    workdesk: { cls: 'wiggle', sfx: 'tick', note: '딸깍' }, desk: { cls: 'wiggle', sfx: 'tick', note: '딸깍' },
    chair: { cls: 'wiggle', sfx: 'tick', note: '끼익' }, cafechair: { cls: 'wiggle', sfx: 'tick', note: '끼익' },
    bench: { cls: 'wiggle', sfx: 'tick', note: '폭신' }, shelf: { cls: 'wiggle', sfx: 'tick', note: '사각' },
    cushion: { cls: 'squish', sfx: 'tick', note: '폭신' }, blanket: { cls: 'sway', sfx: 'tick', note: '폭신' },
    plantpot: { cls: 'sway', sfx: 'tick', note: '살랑' }, lamp: { cls: 'pop-light', sfx: 'lamp', note: '반짝' }
  };

  function interactSlot(i) {
    var slot = C.ROOMS[state.room].slots[i];
    if (!slot) return false;
    var st = C.slotState(state, state.room, i);
    if (!st) return false;
    var g = $('room-svg').querySelector('.furn[data-slot="' + i + '"]');
    if (!g) return false;
    var cfg = INTERACT[slot.art] || { cls: 'wiggle', sfx: 'tick', note: '톡' };
    var inner = g.querySelector('.art-wrap');
    [inner, g].forEach(function (el) { if (el) el.classList.remove('spin', 'wiggle', 'squish', 'sway', 'pop-light'); });
    void g.offsetWidth;
    if (inner) inner.classList.add(cfg.cls);
    setTimeout(function () { if (inner) inner.classList.remove(cfg.cls); }, 1300);
    sfx(cfg.sfx);
    // 말풍선
    var rect = g.getBoundingClientRect();
    floatText(cfg.note, rect.left + rect.width / 2, rect.top + 4, '#a4836a');
    sparkle(rect.left + rect.width / 2, rect.top + rect.height / 2, '#ffe3a8');
    if (slot.art === 'coffee') steamAt(g);
    C.tap(state, now());
    persist();
    return true;
  }
  function steamAt(g) {
    var svg = $('room-svg');
    var geo = slotGeom(C.ROOMS[state.room].slots[Number(g.getAttribute('data-slot'))]);
    var ns = 'http://www.w3.org/2000/svg';
    for (var k = 0; k < 3; k++) {
      var circle = document.createElementNS(ns, 'circle');
      circle.setAttribute('cx', geo.x - 4 + k * 8);
      circle.setAttribute('cy', geo.y - 80 - geo.lift);
      circle.setAttribute('r', 4 + k);
      circle.setAttribute('fill', '#ffffff');
      circle.setAttribute('opacity', '0.8');
      circle.setAttribute('class', 'fx-steam');
      circle.style.animationDelay = (k * 0.16) + 's';
      svg.appendChild(circle);
      (function (n) { setTimeout(function () { n.remove(); }, 1900); })(circle);
    }
  }

  /* ============================== 방 탭 처리 ============================ */
  function onRoomTap(e) {
    var ghost = e.target.closest ? e.target.closest('.ghost') : null;
    var furn = e.target.closest ? e.target.closest('.furn') : null;
    if (ghost) {
      var gi = Number(ghost.getAttribute('data-slot'));
      openSlotSheet(gi);
      return;
    }
    if (furn) {
      var fi = Number(furn.getAttribute('data-slot'));
      if (editing) openCustomizeSheet(fi);
      else interactSlot(fi);
    }
  }

  /* ================================ 보드 입력 =========================== */
  function tapCell(i) {
    C.tap(state, now());
    var id = state.board[i];
    if (!id) { selected = null; render(); return; }
    if (id === 'box') { doOpenBox(i); return; }
    var f = C.findChain(id);
    if (selected === null && f && f.tier === f.len) { openMaxSheet(i); return; }
    if (selected === null) {
      selected = i; sfx('pick'); render(); return;
    }
    if (selected === i) { selected = null; render(); return; }
    var from = selected;
    if (state.board[from] === id) {
      doMerge(from, i);
      return;
    }
    selected = i;
    sfx('pick');
    render();
  }

  function doOpenBox(i) {
    var res = C.openBox(state, i);
    if (!res.ok) { sfx('error'); toast('상자가 아니에요'); return; }
    sfx('open');
    res.placed.forEach(function (cell) {
      var el = $('board').querySelector('[data-i="' + cell + '"]');
      if (el) { el.classList.add('pop'); }
    });
    var c = cellCenter(i);
    if (res.coins) { floatText('+' + res.coins + '●', c.x, c.y - 10, '#e1a03f'); sfx('coin'); }
    floatText('톡!', c.x, c.y - 6, '#9a7d68');
    sparkle(c.x, c.y, '#ffd9a8');
    if (res.placed.length < 3) toast('보드가 가득 차서 일부만 들어왔어요');
    persist(); render();
  }

  function doMerge(a, b) {
    var res = C.merge(state, b, a);
    if (!res.ok) {
      sfx('error');
      selected = null; render();
      toast(res.reason === 'diff' ? '같은 소품끼리만 합칠 수 있어요' : '합칠 수 없어요');
      return;
    }
    selected = null;
    var c = cellCenter(b);
    if (res.max) {
      sfx('big');
      floatText('★+' + res.stars + ' ●+' + res.coins, c.x, c.y - 12, '#d97f66');
      sparkle(c.x, c.y, '#ffe08a');
      toast('최고 등급 소품을 합쳐 별을 얻었어요!');
    } else {
      sfx('merge');
      floatText('★+' + res.stars, c.x, c.y - 12, '#e0a84a');
      sparkle(c.x, c.y, '#ffd9a8');
      if (res.tier === 5) toast('최고 등급 완성! 방에 바로 놓을 수 있어요');
    }
    persist(); render();
    var el = $('board').querySelector('[data-i="' + b + '"]');
    if (el) el.classList.add('pop');
  }

  /* -------------------------------- 드래그 ------------------------------- */
  function boardPointerDown(e) {
    var cell = e.target.closest ? e.target.closest('.cell') : null;
    if (!cell) return;
    var i = Number(cell.getAttribute('data-i'));
    drag = { from: i, x0: e.clientX, y0: e.clientY, moved: false, ghost: null, id: state.board[i] };
  }
  function boardPointerMove(e) {
    if (!drag) return;
    var dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 10) {
      if (!drag.id || drag.id === 'box') { drag = null; return; }
      drag.moved = true;
      var ghost = document.createElement('div');
      ghost.id = 'drag-ghost';
      ghost.innerHTML = iconSvg(drag.id);
      document.body.appendChild(ghost);
      drag.ghost = ghost;
      var src = $('board').querySelector('[data-i="' + drag.from + '"]');
      if (src) src.classList.add('drag-src');
    }
    if (drag.moved && drag.ghost) {
      drag.ghost.style.left = e.clientX + 'px';
      drag.ghost.style.top = e.clientY + 'px';
      var over = document.elementFromPoint(e.clientX, e.clientY);
      var cell = over && over.closest ? over.closest('.cell') : null;
      Array.prototype.forEach.call($('board').children, function (c) { c.classList.remove('is-drop'); });
      if (cell && Number(cell.getAttribute('data-i')) !== drag.from) {
        var t = Number(cell.getAttribute('data-i'));
        if (state.board[t] === drag.id) cell.classList.add('is-drop');
      }
    }
  }
  function boardPointerUp(e) {
    if (!drag) return;
    var d = drag; drag = null;
    if (d.ghost) d.ghost.remove();
    var src = $('board').querySelector('[data-i="' + d.from + '"]');
    if (src) src.classList.remove('drag-src');
    Array.prototype.forEach.call($('board').children, function (c) { c.classList.remove('is-drop'); });
    if (!d.moved) { tapCell(d.from); return; }
    var over = document.elementFromPoint(e.clientX, e.clientY);
    var cell = over && over.closest ? over.closest('.cell') : null;
    if (cell) {
      var t = Number(cell.getAttribute('data-i'));
      if (t !== d.from && state.board[t] === d.id) { doMerge(d.from, t); return; }
    }
    selected = null;
    render();
  }

  /* =============================== 상자 열기 ============================ */
  function spawnBox() {
    var res = C.spawnBox(state, now(), state.energy === 0);
    if (!res.ok) {
      sfx('error');
      if (res.reason === 'boardFull') toast('보드가 가득 찼어요. 합쳐서 자리를 만들어요');
      else toast('에너지도 코인도 부족해요');
      return;
    }
    sfx('open');
    var c = cellCenter(res.cell);
    sparkle(c.x, c.y, '#ffd9a8');
    persist(); render();
    var el = $('board').querySelector('[data-i="' + res.cell + '"]');
    if (el) el.classList.add('pop');
  }

  /* ================================ 시트 ================================ */
  function openSheet(html) {
    $('sheet-body').innerHTML = html;
    $('overlay').hidden = false;
    $('sheet').scrollTop = 0;
  }
  function closeSheet() { $('overlay').hidden = true; }

  function openSlotSheet(i) {
    var room = C.ROOMS[state.room];
    var slot = room.slots[i];
    if (!slot) return;
    if (C.slotState(state, state.room, i)) return;
    var cost = slot.cost;
    var needOwned = slot.need ? state.board.indexOf(slot.need) : -1;
    var canStars = state.stars >= cost;
    var html = '<div class="art-big">' + iconSvg(slot.art) + '</div>'
      + '<h2>' + ART.name(slot.art) + '</h2>'
      + '<p class="sub">' + room.name + ' · ' + (i + 1) + '번째 자리</p>';
    if (needOwned >= 0) {
      html += '<p class="price"><span class="free">' + C.itemLabel(slot.need) + '를 보드에서 바로 놓을 수 있어요</span></p>'
        + '<button class="btn btn-primary btn-full" data-act="fill-need" data-slot="' + i + '">가구 그대로 놓기 (무료)</button>'
        + '<div class="divider"></div>'
        + '<button class="btn btn-soft btn-full" data-act="fill-stars" data-slot="' + i + '"' + (canStars ? '' : ' disabled') + '>별 ' + cost + '개로 놓기</button>';
    } else if (slot.need) {
      html += '<p class="price">별 <b>' + cost + '</b>개 <span style="color:#bda58f;font-weight:700">또는 ' + C.itemLabel(slot.need) + ' 가구</span></p>'
        + '<button class="btn btn-primary btn-full" data-act="fill-stars" data-slot="' + i + '"' + (canStars ? '' : ' disabled') + '>별 ' + cost + '개로 놓기</button>'
        + '<p class="help-note">' + C.itemLabel(slot.need) + '를 머지로 완성하면 별 없이 바로 놓을 수 있어요.</p>';
    } else {
      html += '<p class="price">별 <b>' + cost + '</b>개</p>'
        + '<button class="btn btn-primary btn-full" data-act="fill-stars" data-slot="' + i + '"' + (canStars ? '' : ' disabled') + '>방에 놓기</button>'
        + (canStars ? '' : '<p class="help-note">별이 모자라요. 보드에서 같은 소품을 합치면 별을 얻어요.</p>');
    }
    openSheet(html);
  }

  function fillSlotAction(i, mode) {
    var room = C.ROOMS[state.room];
    var slot = room.slots[i];
    if (!slot) return;
    var itemIdx = null;
    if (mode === 'need') {
      itemIdx = state.board.indexOf(slot.need);
      if (itemIdx < 0) { sfx('error'); toast('가구가 보드에 없어요'); return; }
    }
    var res = C.fillSlot(state, state.room, i, itemIdx === null ? undefined : itemIdx);
    if (!res.ok) {
      if (res.reason === 'noStars') { sfx('error'); toast('별이 ' + (res.cost - state.stars) + '개 더 필요해요'); }
      else { sfx('error'); toast('지금은 놓을 수 없어요'); }
      return;
    }
    closeSheet();
    sfx('place');
    render();
    var g = $('room-svg').querySelector('.furn[data-slot="' + i + '"]');
    if (g) {
      var r = g.getBoundingClientRect();
      sparkle(r.left + r.width / 2, r.top + r.height / 2, '#ffe08a');
      floatText('짠!', r.left + r.width / 2, r.top + 6, '#d97f66');
      var inner = g.querySelector('.art-wrap') || g;
      inner.animate([{ transform: 'scale(0.6)', opacity: 0 }, { transform: 'scale(1.06)', opacity: 1 }, { transform: 'scale(1)', opacity: 1 }],
        { duration: 520, easing: 'cubic-bezier(.2,1.2,.4,1)' });
    }
    roomToast(ART.name(slot.art) + ' 놓았어요!');
    if (res.complete) {
      setTimeout(function () { celebrateRoom(res); }, 700);
    } else if (mode === 'need') {
      toast('완성한 가구로 별 없이 놓았어요');
    }
    persist(); render();
  }

  function celebrateRoom(res) {
    sfx('complete');
    var room = C.ROOMS[state.room];
    var next = res.unlocked >= 0 ? C.ROOMS[res.unlocked] : null;
    openSheet('<div class="big-celebrate"><div class="emoji">🎉</div>'
      + '<h2 style="text-align:center;margin:6px 0">' + room.name + ' 완성!</h2>'
      + '<p class="sub" style="text-align:center">방을 가득 채웠어요. 보너스 별 <b>+' + res.bonusStars + '</b> · 코인 <b>+' + res.bonusCoins + '</b></p>'
      + (next ? '<button class="btn btn-primary btn-full" data-act="go-room" data-room="' + res.unlocked + '">' + next.name + ' 열기</button>'
        : '<p class="help-note">모든 방을 완성했어요! 마음에 드는 방으로 돌아가 꾸며 보세요.</p>'
          + '<div class="row2"><button class="btn btn-primary" data-act="go-room" data-room="0">첫 방 보기</button>'
          + '<button class="btn btn-soft" data-act="close">계속 꾸미기</button></div>')
      + '</div>');
    for (var k = 0; k < 12; k++) {
      (function (n) { setTimeout(function () { sparkle(innerWidth / 2 + (Math.random() - 0.5) * 220, innerHeight * 0.3 + (Math.random() - 0.5) * 120, ['#ffd9a8', '#9cd3bd', '#f2a48c'][n % 3]); }, n * 90); })(k);
    }
  }

  function openCustomizeSheet(i) {
    var slot = C.ROOMS[state.room].slots[i];
    var st = C.slotState(state, state.room, i);
    if (!slot || !st) return;
    var tones = ['#f2a48c', '#9cd3bd', '#f6cf83', '#c9b4e0'];
    var dots = tones.map(function (c, k) {
      return '<button class="tone-dot' + (st.tone === k ? ' is-on' : '') + '" data-act="tone" data-slot="' + i + '" data-tone="' + k + '" style="background:' + c + '" aria-label="톤 ' + (k + 1) + '"></button>';
    }).join('');
    openSheet('<div class="art-big tone-' + st.tone + '">' + iconSvg(slot.art) + '</div>'
      + '<h2>' + ART.name(slot.art) + '</h2>'
      + '<p class="sub">색을 바꾸고 위치를 조금씩 옮겨 보세요</p>'
      + '<div class="tone-row">' + dots + '</div>'
      + '<div class="nudge-grid">'
      + '<button data-act="nudge" data-slot="' + i + '" data-axis="x" data-d="-4">←</button>'
      + '<button data-act="nudge" data-slot="' + i + '" data-axis="y" data-d="-4">↑</button>'
      + '<button data-act="nudge" data-slot="' + i + '" data-axis="x" data-d="4">→</button>'
      + '<button data-act="nudge" data-slot="' + i + '" data-axis="y" data-d="4">↓</button>'
      + '</div>'
      + '<div class="divider"></div>'
      + '<button class="btn btn-soft btn-full" data-act="close">다 됐어요</button>');
  }

  function openMaxSheet(i) {
    var id = state.board[i];
    var target = C.itemSlotTarget(state, id);
    var html = '<div class="art-big">' + iconSvg(id) + '</div>'
      + '<h2>' + C.itemLabel(id) + '</h2>'
      + '<p class="sub">최고 등급이에요. 방에 놓거나 별로 바꿀 수 있어요.</p>';
    if (target >= 0) {
      html += '<button class="btn btn-primary btn-full" data-act="use-item" data-cell="' + i + '">' + C.ROOMS[state.room].name + '에 놓기 (무료)</button>'
        + '<div class="divider"></div>'
        + '<button class="btn btn-soft btn-full" data-act="convert-item" data-cell="' + i + '">별 ' + C.ITEM_TO_STARS + '개로 바꾸기</button>';
    } else {
      html += '<p class="price"><b>' + C.ITEM_TO_STARS + '</b> 별로 바꿀 수 있어요</p>'
        + '<button class="btn btn-primary btn-full" data-act="convert-item" data-cell="' + i + '">별 ' + C.ITEM_TO_STARS + '개로 바꾸기</button>'
        + '<p class="help-note">이 가구가 필요한 방 자리가 열리면 별 없이 바로 놓을 수 있어요.</p>';
    }
    openSheet(html);
  }

  function openDex() {
    var ids = C.dexList();
    var got = ids.filter(function (id) { return state.dex[id] > 0; }).length;
    var items = ids.map(function (id) {
      var on = state.dex[id] > 0;
      return '<div class="dex-item' + (on ? '' : ' is-locked') + '" data-art="' + id + '">'
        + iconSvg(id) + '<span class="dex-n">' + (on ? ART.name(id) : '???') + '</span></div>';
    }).join('');
    openSheet('<h2>가구 도감</h2><p class="sub">' + got + ' / ' + ids.length + '종을 모았어요. 방에 놓거나 머지하면 기록돼요.</p>'
      + '<div class="dex-grid">' + items + '</div>'
      + '<div class="divider"></div><button class="btn btn-soft btn-full" data-act="close">닫기</button>');
  }

  function openHelp() {
    openSheet('<h2>놀이 방법</h2>'
      + '<ol class="help-list">'
      + '<li><b>상자 열기</b>를 눌러 보드에 상자를 내려놓아요. (에너지 1)</li>'
      + '<li>상자를 <b>탭</b>하면 소품 3개가 나와요.</li>'
      + '<li>같은 소품 두 개를 <b>탭</b>하거나 <b>끌어서</b> 합치면 한 단계 위 소품 + <b>별</b>을 얻어요.</li>'
      + '<li>방의 <b>빈 자리</b>를 탭하고 별로 가구를 놓아요. 최고 등급 가구는 별 없이 바로 놓을 수 있어요.</li>'
      + '<li>놓인 가구를 탭하면 램프·고양이·커피 같은 소소한 반응이 일어나요.</li>'
      + '<li><b>꾸미기</b>를 켜고 가구를 탭하면 색과 위치를 바꿀 수 있어요.</li>'
      + '<li>방 4개를 모두 완성하고 <b>포토</b>로 사진을 저장해 보세요.</li>'
      + '</ol>'
      + '<p class="help-note">에너지는 30초에 1씩 저절로 차고, 25번 탭할 때마다 1이 더 채워져요. 매일 선물 상자도 챙겨요!</p>'
      + '<button class="btn btn-primary btn-full" data-act="close" style="margin-top:12px">알겠어요</button>');
  }

  function openGift() {
    if (!C.dailyReady(state, now())) {
      openSheet('<div class="big-celebrate"><div class="emoji">🎁</div><h2 style="text-align:center">오늘 선물은 이미 받았어요</h2>'
        + '<p class="sub" style="text-align:center">내일 또 만나요!</p>'
        + '<button class="btn btn-soft btn-full" data-act="close">닫기</button></div>');
      return;
    }
    var r = C.claimDaily(state, now());
    if (!r.ok) { toast('내일 또 만나요'); return; }
    sfx('gift');
    persist(); render();
    openSheet('<div class="big-celebrate"><div class="emoji">🎁</div>'
      + '<h2 style="text-align:center">오늘의 선물</h2>'
      + '<p class="sub" style="text-align:center">별 <b>+' + r.stars + '</b> · 코인 <b>+' + r.coins + '</b> · 에너지 <b>+' + r.energy + '</b></p>'
      + (r.items.length ? '<p class="sub" style="text-align:center">소품 ' + r.items.map(function (id) { return ART.name(id); }).join(', ') + ' 도 받았어요</p>' : '')
      + '<button class="btn btn-primary btn-full" data-act="close">좋아요</button></div>');
    for (var k = 0; k < 8; k++) {
      (function (n) { setTimeout(function () { sparkle(innerWidth / 2 + (Math.random() - 0.5) * 160, innerHeight * 0.35, '#ffd9a8'); }, n * 80); })(k);
    }
  }

  function openSettingsHome() {
    openSheet('<h2>포켓 미니 룸</h2>'
      + '<p class="sub">따뜻한 미니어처 방을 완성하는 힐링 인테리어 머지 게임</p>'
      + '<div class="divider"></div>'
      + '<button class="btn btn-soft btn-full" data-act="help">놀이 방법</button>'
      + '<div style="height:8px"></div>'
      + '<button class="btn btn-soft btn-full" data-act="mute">소리 ' + (state.muted ? '켜기' : '끄기') + '</button>'
      + '<p class="help-note">진행 상황은 이 기기에만 저장돼요. 광고와 결제, 개인정보 수집이 없어요.</p>'
      + '<p class="home-foot" style="text-align:center">만든 사람 · 청솔제이</p>');
  }

  /* ============================== 포토 모드 ============================= */
  function enterPhoto() {
    photoMode = true;
    document.body.classList.add('photo-mode');
    $('photo-bar').hidden = false;
    render();
    toast('프레임 안의 방을 사진으로 저장할 수 있어요');
  }
  function exitPhoto() {
    photoMode = false;
    document.body.classList.remove('photo-mode');
    $('photo-bar').hidden = true;
    render();
  }

  var EXPORT_CSS = '.art{stroke:#7b5b47;stroke-width:1.5;stroke-linejoin:round;stroke-linecap:round;paint-order:stroke fill}'
    + '.tone-0{--a:#f2a48c;--b:#ffd9c7;--c:#dd8268;--cream:#fffaf1;--wood:#d3a273;--wood2:#b07f52;--leaf:#93c48d;--leaf2:#6fa76d;--metal:#c9c4bb;--glass:#cfe8e8}'
    + '.tone-1{--a:#9cd3bd;--b:#dbf1e7;--c:#66b092;--cream:#fdfbf2;--wood:#d9b48d;--wood2:#b58a63;--leaf:#8cc9a5;--leaf2:#63a982;--metal:#cfd8d3;--glass:#d6ecef}'
    + '.tone-2{--a:#f6cf83;--b:#fdecc9;--c:#dda44f;--cream:#fffdf4;--wood:#d6a87a;--wood2:#b3855a;--leaf:#a9c98d;--leaf2:#82ad68;--metal:#d6cfc2;--glass:#d8e9e4}'
    + '.tone-3{--a:#c9b4e0;--b:#eee5f8;--c:#a184c6;--cream:#fffbf6;--wood:#d2a87f;--wood2:#ab8058;--leaf:#9fc9a8;--leaf2:#78a983;--metal:#d0cbd6;--glass:#dfe4f0}';

  function buildPhotoSvg() {
    var clone = $('room-svg').cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', '800');
    clone.setAttribute('height', '600');
    var style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    style.textContent = EXPORT_CSS;
    clone.insertBefore(style, clone.firstChild);
    return new XMLSerializer().serializeToString(clone);
  }

  function savePhoto() {
    var svgStr = buildPhotoSvg();
    var blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var img = new Image();
    img.onload = function () {
      var cv = document.createElement('canvas');
      cv.width = 800; cv.height = 600;
      var ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff6ec';
      ctx.fillRect(0, 0, 800, 600);
      ctx.drawImage(img, 0, 0, 800, 600);
      URL.revokeObjectURL(url);
      var name = 'pocket-mini-room-' + C.dayString(now()) + '.png';
      cv.toBlob(function (b) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = name;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
        toast('사진을 저장했어요');
        sfx('big');
      }, 'image/png');
    };
    img.onerror = function () { toast('사진을 만들지 못했어요'); };
    img.src = url;
  }

  /* =============================== 화면 이동 ============================ */
  function goHome() {
    screen = 'home';
    $('screen-home').classList.add('is-on');
    $('screen-play').classList.remove('is-on');
    renderHomeArt();
  }
  function goPlay() {
    screen = 'play';
    $('screen-home').classList.remove('is-on');
    $('screen-play').classList.add('is-on');
    selected = null;
    render();
  }

  function renderHomeArt() {
    var room = C.ROOMS[state.completed[0] ? state.room : 0];
    var savedRoom = state.room;
    // 홈 미리보기: 첫 방을 모두 채운 모습
    var fake = JSON.parse(JSON.stringify(state));
    fake.room = 0;
    C.ROOMS[0].slots.forEach(function (s, i) {
      var tones = [0, 1, 0, 0, 2, 0, 1, 0, 0, 0, 2];
      fake.slots[0][i] = { tone: tones[i] || 0, dx: 0, dy: 0 };
    });
    var prev = state;
    state = fake;
    var html = '<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid meet">' + wallAndFloor(C.ROOMS[0]) + '</svg>';
    // 아이템은 별도 그룹으로 (정렬 유지)
    var tmp = { items: [] };
    var floorItems = [];
    var wallItems = [];
    C.ROOMS[0].slots.forEach(function (slot, i) {
      var st = fake.slots[0][i];
      var geom = slotGeom(slot);
      if (geom.area === 'floor') floorItems.push({ slot: slot, i: i, st: st, geom: geom, flat: !!slot.flat });
      else wallItems.push({ slot: slot, i: i, st: st, geom: geom });
    });
    floorItems.sort(function (a, b) { if (a.flat !== b.flat) return a.flat ? -1 : 1; return a.geom.y - b.geom.y; });
    var inner = wallItems.map(function (it) { return furnGroup(it.slot, it.i, it.st, it.geom); });
    floorItems.forEach(function (it) { inner.push(furnGroup(it.slot, it.i, it.st, it.geom)); });
    state = prev;
    $('home-art').innerHTML = '<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid meet">' + wallAndFloor(C.ROOMS[0]) + inner.join('') + '</svg>';
  }

  /* ============================== 이벤트 연결 =========================== */
  function bind() {
    $('btn-continue').addEventListener('click', function () { ac(); goPlay(); });
    $('btn-new').addEventListener('click', function () {
      openSheet('<h2>처음부터 새로 시작할까요?</h2><p class="sub">지금까지 꾸민 방과 모은 가구가 모두 사라져요.</p>'
        + '<div class="row2"><button class="btn btn-primary" data-act="reset-yes">새로 시작</button>'
        + '<button class="btn btn-soft" data-act="close">그냥 둘게요</button></div>');
    });
    $('btn-dex-home').addEventListener('click', openDex);
    $('btn-help').addEventListener('click', openHelp);
    $('btn-mute-home').addEventListener('click', toggleMute);
    $('btn-mute').addEventListener('click', toggleMute);
    $('btn-home').addEventListener('click', function () { goHome(); });
    $('btn-dex').addEventListener('click', openDex);
    $('btn-photo').addEventListener('click', enterPhoto);
    $('btn-photo-exit').addEventListener('click', exitPhoto);
    $('btn-photo-save').addEventListener('click', savePhoto);
    $('btn-edit').addEventListener('click', function () {
      editing = !editing;
      renderRoomHead();
      roomToast(editing ? '꾸미기 모드 — 가구를 탭해 보세요' : '꾸미기 모드 꺼짐');
    });
    $('btn-box').addEventListener('click', spawnBox);
    $('btn-gift').addEventListener('click', openGift);
    $('sheet-close').addEventListener('click', closeSheet);
    $('overlay').addEventListener('click', function (e) { if (e.target === $('overlay')) closeSheet(); });

    $('room-tabs').addEventListener('click', function (e) {
      var b = e.target.closest('[data-room]');
      if (!b) return;
      var r = Number(b.getAttribute('data-room'));
      if (!state.unlocked[r]) { toast('앞의 방을 완성하면 열려요'); sfx('error'); return; }
      C.setRoom(state, r);
      selected = null;
      sfx('pick');
      persist(); render();
    });
    $('room-svg').addEventListener('click', onRoomTap);

    var board = $('board');
    board.addEventListener('pointerdown', boardPointerDown);
    window.addEventListener('pointermove', boardPointerMove, { passive: true });
    window.addEventListener('pointerup', boardPointerUp);
    window.addEventListener('pointercancel', function () { if (drag) { if (drag.ghost) drag.ghost.remove(); drag = null; } });

    $('sheet-body').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var act = b.getAttribute('data-act');
      var slot = Number(b.getAttribute('data-slot'));
      if (act === 'close') closeSheet();
      else if (act === 'use-item') {
        var cellIdx = Number(b.getAttribute('data-cell'));
        var res2 = C.useItem(state, cellIdx);
        if (res2.ok) {
          closeSheet(); sfx('place'); render();
          var pg = C.roomProgress(state, state.room);
          toast(pg.done ? '방을 완성했어요!' : '가구를 방에 놓았어요');
          if (res2.complete) setTimeout(function () { celebrateRoom(res2); }, 500);
          persist();
        } else { sfx('error'); toast('지금은 놓을 수 없어요'); }
      } else if (act === 'convert-item') {
        var ci = Number(b.getAttribute('data-cell'));
        var r3 = C.useItem(state, ci);
        if (r3.ok) { closeSheet(); sfx('big'); floatText('★+' + (r3.stars || 0), innerWidth / 2, innerHeight / 2 - 40, '#e0a84a'); toast('별 ' + (r3.stars || 0) + '개로 바꿨어요'); persist(); render(); }
        else { sfx('error'); toast('바꿀 수 없어요'); }
      }
      else if (act === 'fill-stars') fillSlotAction(slot, 'stars');
      else if (act === 'fill-need') fillSlotAction(slot, 'need');
      else if (act === 'tone') {
        var t = C.setTone(state, state.room, slot, Number(b.getAttribute('data-tone')));
        persist(); render();
        openCustomizeSheet(slot);
        sfx('pick');
      } else if (act === 'nudge') {
        C.nudge(state, state.room, slot, b.getAttribute('data-axis'), Number(b.getAttribute('data-d')));
        persist(); render(); sfx('tick');
      } else if (act === 'go-room') {
        var r = Number(b.getAttribute('data-room'));
        C.setRoom(state, r);
        closeSheet(); persist(); render();
        sfx('pick');
      } else if (act === 'reset-yes') {
        state = C.newSave(now(), Math.floor(Math.random() * 1e9));
        persist(); closeSheet(); render(); goPlay();
        sfx('complete');
      } else if (act === 'help') { openHelp(); }
      else if (act === 'mute') { toggleMute(); openSettingsHome(); }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeSheet();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') persist();
    });
    window.addEventListener('beforeunload', persist);
    setInterval(function () {
      if (!state) return;
      var g = C.tickEnergy(state, now());
      if (g > 0) { persist(); }
      renderHud();
    }, 1000);
  }

  function toggleMute() {
    state.muted = !state.muted;
    persist();
    renderHud();
    if (!state.muted) sfx('pick');
    toast(state.muted ? '소리를 껐어요' : '소리를 켰어요');
  }

  /* ================================ 테스트 ============================== */
  function testState() { return JSON.parse(JSON.stringify(state)); }

  window.PMR_TEST = {
    state: testState,
    screen: function () { return screen; },
    reset: function (seed) {
      state = C.newSave(now(), seed || 777);
      selected = null; editing = false; photoMode = false;
      document.body.classList.remove('photo-mode');
      $('photo-bar').hidden = true;
      goPlay();
      persist();
      return testState();
    },
    setBoard: function (arr) {
      state.board = arr.slice(0, C.BOARD_SIZE);
      while (state.board.length < C.BOARD_SIZE) state.board.push(null);
      render(); return testState();
    },
    cellRect: function (i) {
      var el = $('board').querySelector('[data-i="' + i + '"]');
      var r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
    },
    slotScreenPoint: function (i) {
      var slot = C.ROOMS[state.room].slots[i];
      var geom = slotGeom(slot);
      var svg = $('room-svg');
      var pt = svg.createSVGPoint();
      pt.x = geom.x; pt.y = geom.y - geom.lift;
      var p = pt.matrixTransform(svg.getScreenCTM());
      return { x: p.x, y: p.y };
    },
    slotGeom: function (i) { return slotGeom(C.ROOMS[state.room].slots[i]); },
    slotCenter: function (i) {
      var g = $('room-svg').querySelector('.furn[data-slot="' + i + '"]') || $('room-svg').querySelector('.ghost[data-slot="' + i + '"]');
      if (!g) return null;
      var r = g.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
    },
    ghostCenter: function (i) {
      var g = $('room-svg').querySelector('.ghost[data-slot="' + i + '"]');
      if (!g) return null;
      var r = g.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
    },
    furnCount: function () { return $('room-svg').querySelectorAll('.furn').length; },
    ghostCount: function () { return $('room-svg').querySelectorAll('.ghost').length; },
    fillSlot: function (i) { var r = C.fillSlot(state, state.room, i); persist(); render(); return r; },
    fillAll: function () {
      var room = C.ROOMS[state.room];
      room.slots.forEach(function (s, i) { if (!C.slotState(state, state.room, i)) { state.stars += s.cost; C.fillSlot(state, state.room, i); } });
      persist(); render();
      return testState();
    },
    addStars: function (n) { state.stars += n; persist(); render(); return state.stars; },
    setEnergy: function (n) { state.energy = n; persist(); render(); return state.energy; },
    addCoins: function (n) { state.coins += n; persist(); render(); return state.coins; },
    spawnBox: function () { var r = C.spawnBox(state, now(), state.energy === 0); persist(); render(); return r; },
    openBox: function (i) { var r = C.openBox(state, i); persist(); render(); return r; },
    merge: function (a, b) { var r = C.merge(state, b, a); persist(); render(); return r; },
    useItem: function (i) { var r = C.useItem(state, i); persist(); render(); return r; },
    interact: function (i) { return interactSlot(i); },
    editing: function (v) { editing = v; render(); return editing; },
    claimDaily: function () { var r = C.claimDaily(state, now()); persist(); render(); return r; },
    dailyReady: function () { return C.dailyReady(state, now()); },
    room: function (r) { C.setRoom(state, r); persist(); render(); return state.room; },
    unlockAll: function () {
      state.unlocked = state.unlocked.map(function () { return true; });
      persist(); render(); return state.unlocked;
    },
    save: function () { persist(); return localStorage.getItem(C.SAVE_KEY); },
    reload: function () { loadState(); render(); return testState(); },
    clearSave: function () { try { localStorage.removeItem(C.SAVE_KEY); } catch (e) { } },
    photoSvg: function () { return buildPhotoSvg(); },
    layout: function () {
      var d = document.documentElement;
      var roomEl = $('room-svg').getBoundingClientRect();
      var boardEl = $('board').getBoundingClientRect();
      var cells = [];
      for (var i = 0; i < C.BOARD_SIZE; i++) {
        var el = $('board').querySelector('[data-i="' + i + '"]');
        var r = el.getBoundingClientRect();
        cells.push({ i: i, x: r.left, y: r.top, w: r.width, h: r.height });
      }
      return {
        sw: d.scrollWidth, sh: d.scrollHeight, w: innerWidth, h: innerHeight,
        room: { x: roomEl.left, y: roomEl.top, w: roomEl.width, h: roomEl.height },
        board: { x: boardEl.left, y: boardEl.top, w: boardEl.width, h: boardEl.height },
        cells: cells
      };
    },
    artIds: function () { return ART.ids(); },
    dexCount: function () { return C.dexList().length; },
    core: C
  };

  /* ================================ 시작 ================================ */
  function boot() {
    loadState();
    bind();
    renderHomeArt();
    render();
    // 첫 방문이면 홈에서 안내
    if (state.stats.filled === 0 && state.stats.opened === 0) {
      // 아무것도 하지 않음 — 홈 화면에서 시작
    }
    screen = 'home';
    $('screen-home').classList.add('is-on');
    $('screen-play').classList.remove('is-on');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
