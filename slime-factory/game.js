/* ==========================================================================
   🧊 슬라임 팩토리 · SLIME FACTORY — game.js
   화면 · 입력 · 사운드 · 저장 연결
   ========================================================================== */
(function () {
  'use strict';

  var SF = window.SF;
  var L = SF.LEVELS;
  var T = SF.TUNING;

  var $ = function (id) { return document.getElementById(id); };

  var state = null;
  var paused = false;
  var testMode = false;
  var started = false;
  var selected = -1;
  var cells = [];
  var drag = null;
  var particles = [];
  var svgSeq = 0;
  var lastFrame = 0;
  var saveTimer = 0;
  var toastTimer = 0;
  var hudCoins = '';
  var hudRate = '';
  var feverWasOn = false;

  /* ── SVG 슬라임 그리기 ─────────────────────────────────────────── */
  function starPath(cx, cy, R, r, n) {
    n = n || 5;
    var pts = [];
    for (var i = 0; i < n * 2; i++) {
      var ang = -Math.PI / 2 + i * Math.PI / n;
      var rad = (i % 2 === 0) ? R : r;
      pts.push([cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad]);
    }
    var N = pts.length;
    var d = '';
    for (var j = 0; j < N; j++) {
      var p = pts[j], prev = pts[(j - 1 + N) % N], next = pts[(j + 1) % N];
      var a = [p[0] + (prev[0] - p[0]) * 0.18, p[1] + (prev[1] - p[1]) * 0.18];
      var b = [p[0] + (next[0] - p[0]) * 0.18, p[1] + (next[1] - p[1]) * 0.18];
      if (j === 0) d += 'M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1);
      d += 'Q' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ' ' + b[0].toFixed(1) + ' ' + b[1].toFixed(1);
      var nb = pts[(j + 1) % N];
      var na = [nb[0] + (p[0] - nb[0]) * 0.18, nb[1] + (p[1] - nb[1]) * 0.18];
      d += 'L' + na[0].toFixed(1) + ' ' + na[1].toFixed(1);
    }
    return d + 'Z';
  }

  var BODY = {
    round: 'M50 17c-17.5 0-30 13-30 31.5C20 69 33 82 50 82s30-13 30-33.5C80 30 67.5 17 50 17z',
    drop: 'M50 10c3.6 0 6 2.6 8.8 7.8C64.8 28.6 80 42 80 57c0 17-13.4 27-30 27S20 74 20 57c0-15 15.2-28.4 21.2-39.2C44 12.6 46.4 10 50 10z',
    blob: 'M50 18c-18 0-31 12.4-31 30 0 9.4 4.2 17.2 8.8 22.4 2.4 2.8.4 5.4-2.8 6.2 5.8 4.2 13.4 5.4 25 5.4s19.2-1.2 25-5.4c-3.2-.8-5.2-3.4-2.8-6.2C76.8 65.2 81 57.4 81 48c0-17.6-13-30-31-30z',
    tall: 'M50 13c-14.4 0-25 10.6-25 25v20.5c0 15.4 11.2 25.5 25 25.5s25-10.1 25-25.5V38c0-14.4-10.6-25-25-25z',
    crystal: 'M50 9l27 17v30L50 90 23 56V26z',
    star: starPath(50, 54, 38, 17.5, 5)
  };

  function bodyPath(shape) { return BODY[shape] || BODY.round; }

  function faceY(shape) {
    return { round: 50, drop: 55, blob: 50, tall: 47, crystal: 52, star: 54 }[shape] || 50;
  }

  function eyeMarkup(style, y) {
    var dark = '#2d4f47', lx = 39.5, rx = 60.5;
    if (style === 'sleepy') {
      return '<path d="M34 ' + y + 'q5.5 5 11 0" stroke="' + dark + '" stroke-width="3.2" fill="none" stroke-linecap="round"/>' +
             '<path d="M55 ' + y + 'q5.5 5 11 0" stroke="' + dark + '" stroke-width="3.2" fill="none" stroke-linecap="round"/>';
    }
    if (style === 'happy') {
      return '<path d="M34 ' + (y + 2) + 'q5.5 -7 11 0" stroke="' + dark + '" stroke-width="3.2" fill="none" stroke-linecap="round"/>' +
             '<path d="M55 ' + (y + 2) + 'q5.5 -7 11 0" stroke="' + dark + '" stroke-width="3.2" fill="none" stroke-linecap="round"/>';
    }
    if (style === 'sparkle') {
      return '<ellipse cx="' + lx + '" cy="' + y + '" rx="4.6" ry="5.2" fill="' + dark + '"/>' +
             '<ellipse cx="' + rx + '" cy="' + y + '" rx="4.6" ry="5.2" fill="' + dark + '"/>' +
             '<circle cx="' + (lx - 1.6) + '" cy="' + (y - 2) + '" r="1.7" fill="#fff"/>' +
             '<circle cx="' + (rx - 1.6) + '" cy="' + (y - 2) + '" r="1.7" fill="#fff"/>';
    }
    if (style === 'wink') {
      return '<ellipse cx="' + lx + '" cy="' + y + '" rx="4.2" ry="4.8" fill="' + dark + '"/>' +
             '<circle cx="' + (lx - 1.4) + '" cy="' + (y - 1.8) + '" r="1.5" fill="#fff"/>' +
             '<path d="M55 ' + (y + 2) + 'q5.5 -6 11 0" stroke="' + dark + '" stroke-width="3.2" fill="none" stroke-linecap="round"/>';
    }
    return '<ellipse cx="' + lx + '" cy="' + y + '" rx="4" ry="4.6" fill="' + dark + '"/>' +
           '<ellipse cx="' + rx + '" cy="' + y + '" rx="4" ry="4.6" fill="' + dark + '"/>' +
           '<circle cx="' + (lx - 1.3) + '" cy="' + (y - 1.8) + '" r="1.3" fill="#fff" opacity=".9"/>' +
           '<circle cx="' + (rx - 1.3) + '" cy="' + (y - 1.8) + '" r="1.3" fill="#fff" opacity=".9"/>';
  }

  function mouthMarkup(style, y) {
    var dark = '#2d4f47';
    if (style === 'open') {
      return '<ellipse cx="50" cy="' + (y + 3) + '" rx="5" ry="6" fill="' + dark + '"/>' +
             '<ellipse cx="50" cy="' + (y + 6) + '" rx="3.2" ry="2.8" fill="#ff9db8"/>';
    }
    if (style === 'cat') {
      return '<path d="M43 ' + y + 'q3.5 4.5 7 0q3.5 4.5 7 0" stroke="' + dark + '" stroke-width="2.8" fill="none" stroke-linecap="round"/>';
    }
    if (style === 'grin') {
      return '<path d="M41 ' + (y - 1) + 'q9 10 18 0q-9 3-18 0z" fill="' + dark + '"/>' +
             '<path d="M44 ' + (y + 1) + 'q6 1.6 12 0" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round"/>';
    }
    if (style === 'small') {
      return '<path d="M46.5 ' + y + 'q3.5 3 7 0" stroke="' + dark + '" stroke-width="2.8" fill="none" stroke-linecap="round"/>';
    }
    return '<path d="M43.5 ' + y + 'q6.5 5.5 13 0" stroke="' + dark + '" stroke-width="3" fill="none" stroke-linecap="round"/>';
  }

  function decoMarkup(deco) {
    switch (deco) {
      case 'sparkle':
        return '<path d="M78 22l2.4 6 6 2.4-6 2.4-2.4 6-2.4-6-6-2.4 6-2.4z" fill="#fff6c9" opacity=".95"/>' +
               '<path d="M20 34l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z" fill="#fff" opacity=".85"/>';
      case 'star':
        return '<path d="M80 18l2.2 5.4 5.4 2.2-5.4 2.2-2.2 5.4-2.2-5.4-5.4-2.2 5.4-2.2z" fill="#fffbe0"/>' +
               '<circle cx="16" cy="30" r="2.6" fill="#fff" opacity=".9"/>';
      case 'rainbow':
        return '<path d="M26 24a24 24 0 0 1 48 0" fill="none" stroke="#ff9db8" stroke-width="4" stroke-linecap="round" opacity=".8"/>' +
               '<path d="M31 24a19 19 0 0 1 38 0" fill="none" stroke="#ffd76a" stroke-width="3.4" stroke-linecap="round" opacity=".85"/>' +
               '<path d="M36 24a14 14 0 0 1 28 0" fill="none" stroke="#8fe0ff" stroke-width="3" stroke-linecap="round" opacity=".9"/>';
      case 'crown':
        return '<path d="M34 18l6 8 10-11 10 11 6-8 2 13H32z" fill="#ffcf4a" stroke="#e2a91e" stroke-width="1.6" stroke-linejoin="round"/>' +
               '<circle cx="50" cy="14" r="2.6" fill="#fff2b0"/>';
      case 'glint':
        return '<path d="M66 30l14 14" stroke="#fff" stroke-width="4" opacity=".7" stroke-linecap="round"/>' +
               '<path d="M28 62l10 10" stroke="#fff" stroke-width="3" opacity=".45" stroke-linecap="round"/>';
      case 'ring':
        return '<ellipse cx="50" cy="70" rx="42" ry="9" fill="none" stroke="#e9d7ff" stroke-width="3" opacity=".85"/>' +
               '<circle cx="80" cy="26" r="2.6" fill="#fff"/>' +
               '<circle cx="20" cy="44" r="2" fill="#fff" opacity=".85"/>';
      case 'halo':
        return '<circle cx="50" cy="52" r="41" fill="none" stroke="#ffd9f2" stroke-width="3" opacity=".7"/>' +
               '<circle cx="50" cy="52" r="47" fill="none" stroke="#fff1fb" stroke-width="1.6" opacity=".7"/>' +
               '<path d="M80 20l2.6 6.4 6.4 2.6-6.4 2.6L80 38l-2.6-6.4-6.4-2.6 6.4-2.6z" fill="#fff"/>';
      default: return '';
    }
  }

  function slimeSVG(lv) {
    var d = L[lv - 1] || L[0];
    var uid = 'sf' + (++svgSeq);
    var fy = faceY(d.shape);
    var isLegend = lv === 12;
    var body = bodyPath(d.shape);
    var g1 = isLegend ? '#ffe6f7' : d.c1;
    var g2 = isLegend ? '#ff8ad8' : d.c2;
    var s = '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">';
    s += '<defs><linearGradient id="' + uid + '" x1="0" y1="0" x2="0.15" y2="1">' +
         '<stop offset="0" stop-color="' + g1 + '"/><stop offset="0.62" stop-color="' + d.c2 + '"/>' +
         '<stop offset="1" stop-color="' + (isLegend ? '#c94fc0' : d.c2) + '"/></linearGradient>' +
         '<radialGradient id="' + uid + 'b" cx="0.34" cy="0.28" r="0.5">' +
         '<stop offset="0" stop-color="#ffffff" stop-opacity="0.85"/>' +
         '<stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient></defs>';
    s += '<ellipse cx="50" cy="88" rx="27" ry="5.4" fill="#7fbfae" opacity="0.22"/>';
    s += '<path d="' + body + '" fill="url(#' + uid + ')"/>';
    s += '<path d="' + body + '" fill="url(#' + uid + 'b)" opacity="0.55"/>';
    s += '<path d="' + body + '" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="1.6"/>';
    if (d.shape === 'crystal') {
      s += '<path d="M50 9l0 45" stroke="#fff" stroke-opacity=".45" stroke-width="1.4"/>' +
           '<path d="M23 30l27 24 27-24" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.2"/>';
    }
    s += '<ellipse cx="33" cy="' + (fy + 12) + '" rx="5.4" ry="3.2" fill="#ff9dbb" opacity="0.4"/>';
    s += '<ellipse cx="67" cy="' + (fy + 12) + '" rx="5.4" ry="3.2" fill="#ff9dbb" opacity="0.4"/>';
    s += eyeMarkup(d.eyes, fy);
    s += mouthMarkup(d.mouth, fy + 11);
    s += decoMarkup(d.deco);
    s += '</svg>';
    return s;
  }

  /* ── 사운드 ───────────────────────────────────────────────────── */
  var Sound = {
    ctx: null,
    muted: false,
    ready: function () {
      if (this.muted) return null;
      try {
        if (!this.ctx) {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          this.ctx = new AC();
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return this.ctx;
      } catch (e) { return null; }
    },
    blip: function (freq, dur, type, vol, to) {
      var ctx = this.ready();
      if (!ctx) return;
      try {
        var t = ctx.currentTime;
        var o = ctx.createOscillator();
        var g = ctx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, t);
        if (to) o.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol || 0.07, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(ctx.destination);
        o.start(t);
        o.stop(t + dur + 0.02);
      } catch (e) { /* 소리 실패는 게임을 막지 않는다 */ }
    },
    merge: function (lv) {
      var base = 300 * Math.pow(2, Math.min(8, lv) / 6);
      this.blip(base, 0.14, 'sine', 0.085, base * 1.9);
      var self = this;
      setTimeout(function () { self.blip(base * 2, 0.12, 'triangle', 0.05, base * 2.6); }, 45);
    },
    spawn: function () { this.blip(360, 0.1, 'sine', 0.05, 240); },
    coin: function () { this.blip(1180, 0.07, 'triangle', 0.045, 1760); },
    tap: function () { this.blip(680, 0.06, 'square', 0.028, 900); },
    levelup: function () {
      var self = this, notes = [523, 659, 784, 1046];
      notes.forEach(function (n, i) {
        setTimeout(function () { self.blip(n, 0.18, 'triangle', 0.07); }, i * 85);
      });
    },
    fever: function () {
      var self = this, notes = [440, 554, 659, 880, 1108];
      notes.forEach(function (n, i) {
        setTimeout(function () { self.blip(n, 0.2, 'sine', 0.06); }, i * 70);
      });
    },
    no: function () { this.blip(180, 0.12, 'sawtooth', 0.035, 130); },
    setMuted: function (m) { this.muted = !!m; }
  };

  /* ── 화면 구성 ─────────────────────────────────────────────────── */
  function buildBench() {
    var bench = $('bench');
    bench.innerHTML = '';
    cells = [];
    for (var i = 0; i < T.cols * T.rows; i++) {
      var c = document.createElement('div');
      c.className = 'cell is-empty';
      c.dataset.idx = String(i);
      var s = document.createElement('div');
      s.className = 'slime';
      c.appendChild(s);
      bench.appendChild(c);
      cells.push({ el: c, slime: s, lvl: 0 });
    }
  }

  function paintCells(force) {
    var best = 0;
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i];
      var g = state.grid[i];
      var lv = g ? g.lv : 0;
      if (force || lv !== c.lvl) {
        if (lv) {
          c.slime.innerHTML = slimeSVG(lv);
          c.el.classList.add('has-slime');
          c.el.classList.remove('is-empty');
        } else {
          c.slime.innerHTML = '';
          c.el.classList.remove('has-slime');
          c.el.classList.add('is-empty');
        }
        c.lvl = lv;
      }
      if (lv > best) best = lv;
      c.el.classList.toggle('selected', selected === i);
    }
    $('bench-count').textContent = (state.grid.length - SF.emptyCount(state)) + '/' + state.grid.length;
    return best;
  }

  function updateHud() {
    var c = SF.fmtCoins(state.coins);
    if (c !== hudCoins) { $('coins').textContent = c; hudCoins = c; }
    var r = SF.fmtRate(SF.rate(state));
    if (r !== hudRate) { $('rate').textContent = r; hudRate = r; }
    $('dex-badge').textContent = String(SF.dexCount(state));
    var up = 0;
    for (var i = 0; i < SF.UPG_ORDER.length; i++) up += state.upg[SF.UPG_ORDER[i]];
    $('upg-badge').textContent = String(up);
    $('buy-cost').textContent = SF.fmt(SF.instantCost(state));
    $('btn-buy').disabled = state.coins < SF.instantCost(state) || SF.emptyCount(state) === 0;

    var full = SF.emptyCount(state) === 0;
    var cool = state.spawnTimer > 0;
    var btn = $('btn-spawn');
    btn.classList.toggle('is-full', full);
    btn.classList.toggle('is-cool', !full && cool);
    var cd = SF.spawnCooldown(state);
    var p = cool ? 1 - state.spawnTimer / cd : 1;
    $('spawn-ring').style.setProperty('--p', p.toFixed(3) + 'turn');
    if (!started) {
      $('spawn-sub').textContent = '준비 완료';
    } else if (full) {
      $('spawn-sub').textContent = '만석! 합쳐서 자리 내기';
    } else if (cool) {
      $('spawn-sub').textContent = state.spawnTimer.toFixed(1) + '초 뒤 소환';
    } else {
      $('spawn-sub').textContent = state.upg.auto > 0 ? '자동 소환 중' : '탭해서 소환';
    }

    /* 피버 게이지 */
    var f = state.feverTime > 0 ? 100 : Math.min(100, state.fever / T.feverMax * 100);
    $('fever-fill').style.right = (100 - f) + '%';
    var hot = state.feverTime > 0;
    $('fever').classList.toggle('is-hot', hot);
    $('app').classList.toggle('fever-on', hot);
    if (hot) {
      $('fever-tag').textContent = '피버 ' + state.feverTime.toFixed(0) + 's';
    } else {
      $('fever-tag').textContent = '피버';
    }
    if (hot !== feverWasOn) {
      feverWasOn = hot;
    }
    /* 힌트 */
    var hint = '같은 슬라임을 합쳐보세요!';
    if (full) hint = '가득 찼어요! 합체로 자리를 비워요';
    else if (state.dexMax < 4) hint = 'Lv.1 두 마리를 합쳐보세요';
    else if (state.upg.auto === 0) hint = '업그레이드로 공장을 키워요';
    else hint = '피버를 터뜨려 생산 3배!';
    $('bench-hint').textContent = hint;
    return f;
  }

  /* ── 토스트 / 연출 ─────────────────────────────────────────────── */
  function toast(msg, ms) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, ms || 1500);
  }

  function cellCenter(i) {
    var r = cells[i].el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function floatGain(i, text, cls) {
    var r = cells[i].el.getBoundingClientRect();
    var el = document.createElement('div');
    el.className = 'float-gain' + (cls ? ' ' + cls : '');
    el.textContent = text;
    el.style.left = (r.left + r.width / 2) + 'px';
    el.style.top = (r.top + r.height * 0.34) + 'px';
    el.style.position = 'fixed';
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 900);
  }

  function sparkle(i, kind) {
    var r = cells[i].el.getBoundingClientRect();
    for (var k = 0; k < 7; k++) {
      var el = document.createElement('div');
      el.className = 'spark' + (kind ? ' ' + kind : '');
      var ang = (Math.PI * 2 * k) / 7 + Math.random() * 0.5;
      var dist = 26 + Math.random() * 24;
      el.style.position = 'fixed';
      el.style.left = (r.left + r.width / 2) + 'px';
      el.style.top = (r.top + r.height / 2) + 'px';
      el.style.transform = 'translate(-50%,-50%)';
      el.style.opacity = '1';
      document.body.appendChild(el);
      (function (node, dx, dy) {
        node.animate([
          { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
          { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(0.2)', opacity: 0 }
        ], { duration: 480 + Math.random() * 220, easing: 'cubic-bezier(.2,.7,.3,1)' })
          .onfinish = function () { node.remove(); };
      })(el, Math.cos(ang) * dist, Math.sin(ang) * dist - 10);
    }
  }

  /* ── 코인 방울 ─────────────────────────────────────────────────── */
  function spawnDrip(value) {
    var occupied = [];
    for (var i = 0; i < state.grid.length; i++) if (state.grid[i]) occupied.push(i);
    if (!occupied.length) return;
    var idx = occupied[Math.floor(Math.random() * occupied.length)];
    var belt = $('belt-coins');
    var br = belt.getBoundingClientRect();
    var cc = cellCenter(idx);
    var el = document.createElement('div');
    el.className = 'belt-coin';
    el.dataset.value = String(value);
    belt.appendChild(el);
    var p = { el: el, x: cc.x - br.left, y: cc.y - br.top + cells[idx].el.getBoundingClientRect().height * 0.34, vy: 40, phase: 'fall', value: value, beltH: br.height, beltW: br.width, t: 0 };
    el.style.transform = 'translate(' + (p.x - 9) + 'px,' + (p.y - 9) + 'px)';
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      collectCoin(p);
    });
    particles.push(p);
    if (particles.length > 26) {
      var old = particles.shift();
      if (old && old.el) old.el.remove();
    }
  }

  function collectCoin(p) {
    if (p.dead) return;
    p.dead = true;
    var r = SF.tapCoin(state, p.value);
    if (p.el) {
      var rect = p.el.getBoundingClientRect();
      var el = document.createElement('div');
      el.className = 'float-gain';
      el.textContent = '+' + SF.fmt(r.gain);
      el.style.position = 'fixed';
      el.style.left = (rect.left + rect.width / 2) + 'px';
      el.style.top = rect.top + 'px';
      document.body.appendChild(el);
      setTimeout(function () { el.remove(); }, 900);
      p.el.remove();
      p.el = null;
    }
    Sound.coin();
    if (r.fever) onFeverStart();
  }

  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      if (p.dead) { particles.splice(i, 1); continue; }
      p.t += dt;
      if (p.phase === 'fall') {
        p.vy += 1500 * dt;
        p.y += p.vy * dt;
        if (p.y >= p.beltH * 0.46) {
          p.y = p.beltH * 0.46;
          p.phase = 'slide';
        }
      } else {
        p.x += 300 * dt;
        p.y = p.beltH * 0.46 + Math.sin(p.t * 14) * 1.6;
        if (p.x >= p.beltW - 26) {
          p.dead = true;
          if (p.el) { p.el.remove(); p.el = null; }
          var mouth = document.querySelector('.belt-mouth');
          if (mouth) { mouth.classList.add('is-pulse'); setTimeout(function () { mouth.classList.remove('is-pulse'); }, 340); }
          Sound.coin();
          particles.splice(i, 1);
          continue;
        }
      }
      if (p.el) p.el.style.transform = 'translate(' + (p.x - 9).toFixed(1) + 'px,' + (p.y - 9).toFixed(1) + 'px)';
    }
  }

  /* ── 액션 ─────────────────────────────────────────────────────── */
  function onFeverStart() {
    Sound.fever();
    var app = $('app');
    app.classList.add('fever-on');
    toast('🔥 피버! 생산 3배 · ' + SF.feverDuration(state) + '초', 1800);
  }

  function doSpawn(paid) {
    var before = state.coins;
    var r = SF.spawn(state, !!paid);
    if (!r.ok) {
      if (r.reason === 'full') { toast('작업대가 가득! 같은 슬라임을 합쳐보세요'); Sound.no(); }
      else if (r.reason === 'coins') { toast('코인이 모자라요 (필요 ' + SF.fmt(r.need) + ')'); Sound.no(); }
      else if (r.reason === 'cooldown') { Sound.no(); }
      return r;
    }
    Sound.spawn();
    paintCells();
    var gl = cells[r.index].slime;
    gl.classList.remove('pop');
    void gl.offsetWidth;
    gl.classList.add('pop');
    if (paid) floatGain(r.index, '-' + SF.fmt(before - state.coins), 'cost');
    updateHud();
    if (state.dexMax === r.level && r.level > 1) {
      toast('🎉 도감 등록! Lv.' + r.level + ' ' + L[r.level - 1].name);
    }
    return r;
  }

  function doMerge(from, to) {
    var r = SF.merge(state, from, to);
    if (!r.ok) {
      if (r.reason === 'level') { toast('같은 레벨끼리만 합쳐져요'); Sound.no(); }
      else if (r.reason === 'max') { toast('Lv.12 전설 슬라임은 최고예요!'); Sound.no(); }
      return r;
    }
    selected = -1;
    paintCells();
    var el = cells[to].slime;
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    sparkle(to, r.level >= 8 ? 'pink' : 'gold');
    Sound.merge(r.level);
    if (r.level >= 6) Sound.levelup();
    if (r.isNew) {
      toast('🎉 새 슬라임! Lv.' + r.level + ' ' + L[r.level - 1].name, 1900);
      floatGain(to, 'NEW!', 'cost');
    }
    if (r.fever) onFeverStart();
    updateHud();
    return r;
  }

  function onCellTap(i) {
    var g = state.grid[i];
    if (!g) { selected = -1; paintCells(); return; }
    /* 탭 = 2배 부스트 + 피버 게이지 */
    var t = SF.tapCell(state, i);
    if (t.ok) {
      floatGain(i, '+' + SF.fmt(t.gain));
      var el = cells[i].slime;
      el.classList.remove('wobble'); void el.offsetWidth; el.classList.add('wobble');
      Sound.tap();
      if (t.fever) onFeverStart();
    }
    if (selected === i) { selected = -1; paintCells(); return; }
    if (selected >= 0) {
      var a = state.grid[selected];
      if (a && a.lv === g.lv && selected !== i) {
        doMerge(selected, i);
        return;
      }
    }
    selected = i;
    paintCells();
    updateHud();
  }

  /* ── 시트 ─────────────────────────────────────────────────────── */
  function openSheet(which) {
    if (which === 'upgrade') renderUpgrade();
    if (which === 'dex') renderDex();
    var el = $('sheet-' + which);
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
  }
  function closeSheet(which) {
    var el = $('sheet-' + which);
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
  }

  function renderUpgrade() {
    var list = $('upg-list');
    list.innerHTML = '';
    SF.UPG_ORDER.forEach(function (key) {
      var u = SF.UPG[key];
      var lv = state.upg[key];
      var isMax = lv >= u.max;
      var cost = SF.upgCost(key, lv);
      var can = !isMax && state.coins >= cost;
      var row = document.createElement('div');
      row.className = 'upg-row' + (isMax ? ' is-max' : '');
      row.innerHTML =
        '<div class="upg-ico">' + u.icon + '</div>' +
        '<div class="upg-main">' +
          '<div class="upg-name">' + u.name + ' <span class="upg-lv">Lv.' + lv + (isMax ? ' MAX' : '') + '</span></div>' +
          '<div class="upg-desc">' + u.desc + '</div>' +
        '</div>';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'upg-buy' + (isMax ? ' is-max' : '');
      btn.innerHTML = isMax ? '완료' : '<span class="coin-mini">🪙</span>' + SF.fmt(cost);
      btn.disabled = !can;
      btn.dataset.key = key;
      btn.addEventListener('click', function () {
        var r = SF.buy(state, key);
        if (r.ok) {
          Sound.levelup();
          toast(u.name + ' Lv.' + r.level + ' 완료!');
          renderUpgrade();
          paintCells();
          updateHud();
        } else if (r.reason === 'coins') {
          toast('코인이 모자라요 (필요 ' + SF.fmt(r.need) + ')');
          Sound.no();
        }
      });
      row.appendChild(btn);
      list.appendChild(row);
    });
  }

  function renderDex() {
    var g = $('dex-grid');
    g.innerHTML = '';
    var max = SF.dexCount(state);
    $('dex-progress').textContent = max + ' / 12';
    L.forEach(function (d) {
      var open = d.lv <= max;
      var card = document.createElement('div');
      card.className = 'dex-card' + (open ? '' : ' is-locked');
      card.innerHTML =
        '<div class="dex-art">' + slimeSVG(d.lv) + '</div>' +
        '<div class="dex-lv">Lv.' + d.lv + '</div>' +
        '<div class="dex-name">' + (open ? d.name : '???') + '</div>' +
        '<div class="dex-en">' + (open ? d.en : 'LOCKED') + '</div>';
      g.appendChild(card);
    });
  }

  /* ── 시작 / 저장 ──────────────────────────────────────────────── */
  function loadGame() {
    var raw = null;
    try { raw = localStorage.getItem(SF.SAVE_KEY); } catch (e) { raw = null; }
    state = SF.parse(raw, Date.now());
    Sound.setMuted(state.muted);
    $('btn-sound').classList.toggle('is-off', state.muted);
    if (raw) {
      var off = SF.offline(state, Date.now());
      if (off) {
        $('offline-time').textContent = SF.fmtTime(off.seconds) + ' 동안';
        $('offline-coins').textContent = SF.fmt(off.coins);
        $('offline').classList.add('open');
        $('offline').setAttribute('aria-hidden', 'false');
      }
    }
    state.lastSeen = Date.now();
    if (raw) {
      started = true;
      $('tutorial').classList.add('hidden');
    }
  }

  function saveGame() {
    if (!state) return;
    try { localStorage.setItem(SF.SAVE_KEY, SF.serialize(state)); } catch (e) { /* 저장 실패 무시 */ }
  }

  function startGame() {
    started = true;
    state.plays = (state.plays || 0) + 1;
    $('tutorial').classList.add('hidden');
    if (!state.grid.some(function (c) { return c; })) {
      for (var i = 0; i < 3; i++) { state.spawnTimer = 0; SF.spawn(state, false); }
      state.spawnTimer = 0;
    }
    paintCells(true);
    updateHud();
    Sound.ready();
    Sound.levelup();
    saveGame();
    toast('슬라임을 합쳐 공장을 가동해요!', 1700);
  }

  /* ── 메인 루프 ─────────────────────────────────────────────────── */
  function tick(dt) {
    if (!state) return;
    var ev = SF.step(state, dt);
    if (ev) {
      if (ev.drip > 0) spawnDrip(ev.drip);
      if (ev.feverEnd) toast('피버 종료 — 다시 모아보세요!', 1200);
      if (ev.spawn) {
        paintCells();
        var el = cells[ev.spawn.index].slime;
        el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
      }
    }
    updateParticles(dt);
    if (state.feverTime === 0 && state.fever > 0) state.fever = Math.min(state.fever, T.feverMax);
  }

  function frame(ts) {
    if (!lastFrame) lastFrame = ts;
    var dt = Math.min(0.25, (ts - lastFrame) / 1000);
    lastFrame = ts;
    if (!paused && started) tick(dt);
    updateHud();
    saveTimer += dt;
    if (saveTimer > 5) { saveTimer = 0; saveGame(); state.lastSeen = Date.now(); }
    requestAnimationFrame(frame);
  }

  /* ── 입력 연결 ─────────────────────────────────────────────────── */
  function setupInput() {
    var bench = $('bench');

    bench.addEventListener('pointerdown', function (e) {
      var cellEl = e.target.closest('.cell');
      if (!cellEl || !started) return;
      var idx = Number(cellEl.dataset.idx);
      if (!state.grid[idx]) { onCellTap(idx); return; }
      var startX = e.clientX, startY = e.clientY;
      var moved = false;
      var ghost = null;
      drag = { idx: idx, moved: false };

      function onMove(ev) {
        var dx = ev.clientX - startX, dy = ev.clientY - startY;
        if (!moved && Math.hypot(dx, dy) > 9) {
          moved = true;
          drag.moved = true;
          ghost = document.createElement('div');
          ghost.className = 'drag-ghost';
          ghost.innerHTML = cells[idx].slime.innerHTML;
          document.body.appendChild(ghost);
          cells[idx].slime.classList.add('is-dragged');
          selected = -1;
          paintCells();
        }
        if (!moved) return;
        ghost.style.left = ev.clientX + 'px';
        ghost.style.top = ev.clientY + 'px';
        var over = document.elementFromPoint(ev.clientX, ev.clientY);
        var cellOver = over && over.closest ? over.closest('.cell') : null;
        for (var i = 0; i < cells.length; i++) {
          cells[i].el.classList.remove('drop-ok', 'drop-bad');
        }
        if (cellOver) {
          var oi = Number(cellOver.dataset.idx);
          var og = state.grid[oi];
          if (oi !== idx) {
            cellEl.classList.remove('drop-ok');
            if (!og || og.lv === state.grid[idx].lv) cellOver.classList.add('drop-ok');
            else cellOver.classList.add('drop-bad');
          }
        }
      }

      function onUp(ev) {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onUp);
        for (var i = 0; i < cells.length; i++) cells[i].el.classList.remove('drop-ok', 'drop-bad');
        cells[idx].slime.classList.remove('is-dragged');
        if (ghost) ghost.remove();
        drag = null;
        if (!moved) { onCellTap(idx); return; }
        var over = document.elementFromPoint(ev.clientX, ev.clientY);
        var cellOver = over && over.closest ? over.closest('.cell') : null;
        if (!cellOver) return;
        var oi = Number(cellOver.dataset.idx);
        if (oi === idx) return;
        var og = state.grid[oi];
        if (og && og.lv === state.grid[idx].lv) doMerge(idx, oi);
        else if (!og) {
          state.grid[oi] = state.grid[idx];
          state.grid[idx] = null;
          paintCells();
          updateHud();
          Sound.tap();
        } else {
          toast('같은 레벨끼리만 합쳐져요');
          Sound.no();
        }
      }

      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', onUp);
    });

    $('btn-spawn').addEventListener('click', function () { if (started) doSpawn(false); });
    $('btn-buy').addEventListener('click', function () {
      if (!started) return;
      var r = doSpawn(true);
      if (r.ok) saveGame();
    });
    $('btn-upgrade').addEventListener('click', function () { openSheet('upgrade'); });
    $('btn-dex').addEventListener('click', function () { openSheet('dex'); });
    $('btn-help').addEventListener('click', function () {
      $('tutorial').classList.remove('hidden');
    });
    $('btn-start').addEventListener('click', startGame);
    $('btn-sound').addEventListener('click', function () {
      state.muted = !state.muted;
      Sound.setMuted(state.muted);
      $('btn-sound').classList.toggle('is-off', state.muted);
      if (!state.muted) Sound.coin();
      saveGame();
    });
    $('btn-offline-ok').addEventListener('click', function () {
      $('offline').classList.remove('open');
      $('offline').setAttribute('aria-hidden', 'true');
      updateHud();
      saveGame();
    });

    document.querySelectorAll('[data-close]').forEach(function (el) {
      el.addEventListener('click', function () { closeSheet(el.dataset.close); });
    });

    window.addEventListener('pagehide', saveGame);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { saveGame(); state.lastSeen = Date.now(); }
      else { lastFrame = 0; }
    });
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  }

  /* ── 검증용 API ───────────────────────────────────────────────── */
  var TEST = {
    freeze: function (v) { paused = !!v; return paused; },
    state: function () {
      return {
        coins: state.coins,
        rate: SF.rate(state),
        baseRate: SF.rate(state) / SF.feverMul(state),
        grid: state.grid.map(function (c) { return c ? c.lv : 0; }),
        count: state.grid.length - SF.emptyCount(state),
        upg: JSON.parse(JSON.stringify(state.upg)),
        fever: state.fever,
        feverTime: state.feverTime,
        feverDur: SF.feverDuration(state),
        spawnTimer: state.spawnTimer,
        spawnCd: SF.spawnCooldown(state),
        spawnLevel: SF.spawnLevel(state),
        instantCost: SF.instantCost(state),
        dex: SF.dexCount(state),
        dexMax: state.dexMax,
        merges: state.merges,
        taps: state.taps,
        muted: state.muted,
        started: started,
        screen: started ? 'play' : 'tutorial',
        best: SF.bestLevel(state),
        coinsText: $('coins').textContent,
        rateText: $('rate').textContent,
        particles: particles.length
      };
    },
    screen: function () { return started ? 'play' : 'tutorial'; },
    start: function () { startGame(); return TEST.state(); },
    reset: function (keepStart) {
      try { localStorage.removeItem(SF.SAVE_KEY); } catch (e) {}
      state = SF.newState(Date.now());
      selected = -1; particles.forEach(function (p) { if (p.el) p.el.remove(); }); particles = [];
      started = false;
      $('tutorial').classList.remove('hidden');
      $('offline').classList.remove('open');
      paintCells(true); updateHud();
      if (keepStart) startGame();
      return TEST.state();
    },
    spawnFree: function () { return doSpawn(false); },
    spawnPaid: function () { return doSpawn(true); },
    merge: function (a, b) { return doMerge(a, b); },
    tap: function (i) { onCellTap(i); return TEST.state(); },
    buy: function (key) { var r = SF.buy(state, key); paintCells(); updateHud(); return r; },
    setCoins: function (n) { state.coins = n; updateHud(); return state.coins; },
    feverNow: function () {
      state.fever = 100;
      state.feverTime = SF.feverDuration(state);
      onFeverStart(); updateHud();
      return TEST.state();
    },
    setGrid: function (arr) {
      state.grid = arr.map(function (lv) { return lv ? { lv: lv, id: Math.random() } : null; });
      paintCells(true); updateHud();
      return TEST.state();
    },
    advance: function (sec) {
      var left = Math.max(0, sec);
      var stepN = 0;
      while (left > 0 && stepN < 20000) {
        var d = Math.min(0.05, left);
        tick(d);
        left -= d; stepN++;
      }
      paintCells(); updateHud();
      return TEST.state();
    },
    layout: function () { return measure(); },
    cells: function () {
      return cells.map(function (c, i) {
        var r = c.el.getBoundingClientRect();
        return { i: i, lvl: c.lvl, x: r.left, y: r.top, w: r.width, h: r.height, empty: c.el.classList.contains('is-empty') };
      });
    },
    cell: function (i) { var r = cells[i].el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; },
    selfCheck: function () { return SF.selfCheck(); },
    save: function () { saveGame(); return 'ok'; },
    load: function () { loadGame(); paintCells(true); updateHud(); return TEST.state(); },
    openSheet: openSheet,
    closeSheet: closeSheet,
    offline: function (seconds) {
      state.lastSeen = Date.now() - Math.max(0, seconds) * 1000;
      var r = SF.offline(state, Date.now());
      return r;
    },
    info: function () {
      return {
        title: document.title,
        levels: L.length,
        cells: cells.length,
        tutorialHidden: $('tutorial').classList.contains('hidden'),
        svgCount: document.querySelectorAll('#bench svg').length
      };
    }
  };

  function measure() {
    var d = document.documentElement;
    var bench = $('bench').getBoundingClientRect();
    var dock = document.querySelector('.dock').getBoundingClientRect();
    var cellArr = cells.map(function (c) { var r = c.el.getBoundingClientRect(); return { w: r.width, h: r.height, top: r.top, bottom: r.bottom, left: r.left, right: r.right }; });
    return {
      sw: d.scrollWidth, sh: d.scrollHeight, w: window.innerWidth, h: window.innerHeight,
      benchTop: bench.top, benchBottom: bench.bottom, benchW: bench.width, benchH: bench.height,
      dockTop: dock.top, dockBottom: dock.bottom,
      minCellW: Math.min.apply(null, cellArr.map(function (c) { return c.w; })),
      minCellH: Math.min.apply(null, cellArr.map(function (c) { return c.h; })),
      cellBottom: Math.max.apply(null, cellArr.map(function (c) { return c.bottom; })),
      cellRight: Math.max.apply(null, cellArr.map(function (c) { return c.right; })),
      cell0: cellArr[0]
    };
  }

  /* ── 부팅 ─────────────────────────────────────────────────────── */
  function boot() {
    buildBench();
    loadGame();
    setupInput();
    paintCells(true);
    updateHud();
    Sound.setMuted(state.muted);
    if (state.started !== undefined) { /* noop */ }
    requestAnimationFrame(frame);
    window.SLIME_TEST = TEST;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
