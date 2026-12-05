/* ============================================================================
 * TRIPLE TILE JAM — game.js
 * 화면 흐름 · 보드 렌더 · 입력 · 사운드 · 저장 · 자동 검증 훅
 * ==========================================================================*/
(function () {
  'use strict';

  var TTJ = window.TripleTileJam;
  var TUNING = TTJ.TUNING;
  var SAVE_KEY = 'csjlabs.tripletilejam.save.v1';

  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  /* ------------------------------------------------------------- 저장 */
  function defaultSave() {
    return {
      v: 1, coins: 0, stars: {}, unlocked: ['farm'], skin: 'farm',
      muted: false, stage: 1, bestScore: 0, bestCombo: 0, matches: 0, plays: 0,
      daily: { date: '', best: 0, streak: 0 }
    };
  }
  function loadSave() {
    var d = defaultSave();
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return d;
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return d;
      if (s.coins != null) d.coins = s.coins | 0;
      if (s.stars && typeof s.stars === 'object') d.stars = s.stars;
      if (Array.isArray(s.unlocked) && s.unlocked.length) d.unlocked = s.unlocked;
      if (s.skin) d.skin = s.skin;
      if (typeof s.muted === 'boolean') d.muted = s.muted;
      if (s.stage) d.stage = s.stage;
      if (s.bestScore) d.bestScore = s.bestScore;
      if (s.bestCombo) d.bestCombo = s.bestCombo;
      if (s.matches) d.matches = s.matches;
      if (s.plays) d.plays = s.plays;
      if (s.daily && typeof s.daily === 'object') d.daily = s.daily;
      if (TTJ.skinById(d.skin).cost > 0 && d.unlocked.indexOf(d.skin) < 0) d.skin = 'farm';
    } catch (e) { /* 손상된 저장은 기본값으로 */ }
    return d;
  }
  var S = loadSave();
  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { }
  }

  /* ------------------------------------------------------------- 사운드 */
  var Sound = {
    ctx: null,
    muted: !!S.muted,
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
    tone: function (freq, dur, type, vol, delay, slideTo) {
      var ctx = this.ready();
      if (!ctx) return;
      var t0 = ctx.currentTime + (delay || 0);
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol == null ? 0.18 : vol, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    },
    pick: function () { this.tone(620, 0.09, 'triangle', 0.12, 0, 400); },
    thaw: function () { this.tone(300, 0.12, 'square', 0.06, 0, 180); },
    match: function (combo) {
      var base = 523.25 * Math.pow(1.0595, Math.min(7, combo - 1) * 2);
      this.tone(base, 0.12, 'sine', 0.16, 0);
      this.tone(base * 1.25, 0.12, 'sine', 0.13, 0.05);
      this.tone(base * 1.5, 0.16, 'sine', 0.12, 0.1);
    },
    fail: function () {
      this.tone(330, 0.2, 'sine', 0.15, 0);
      this.tone(247, 0.3, 'sine', 0.14, 0.14);
      this.tone(165, 0.45, 'sine', 0.13, 0.3);
    },
    clear: function () {
      [523, 659, 784, 1046].forEach(function (f, i) { Sound.tone(f, 0.22, 'sine', 0.16, i * 0.1); });
      Sound.tone(1318, 0.5, 'sine', 0.10, 0.42);
    },
    ui: function () { this.tone(760, 0.06, 'sine', 0.07); },
    coin: function () { this.tone(1050, 0.08, 'square', 0.06, 0); this.tone(1400, 0.1, 'square', 0.05, 0.06); },
    boost: function () { this.tone(420, 0.1, 'sawtooth', 0.07, 0, 720); },
    setMuted: function (m) {
      this.muted = m;
      S.muted = m;
      persist();
      var btn = $('#btn-sound');
      if (btn) btn.setAttribute('aria-pressed', m ? 'true' : 'false');
    }
  };

  /* --------------------------------------------------------------- 상태 */
  var G = {
    eng: null,
    mode: 'stage',
    screen: 'home',
    metrics: { u: 32, LIFT: 0.14 },
    dailyIndex: 0,
    dailyBase: 0,
    busy: false,
    lastPickAt: 0
  };
  var tileEls = {};
  var boardEl = null, trayEl = null, fxEl = null;

  function todayStr() {
    var d = new Date();
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var day = ('0' + d.getDate()).slice(-2);
    return d.getFullYear() + '-' + m + '-' + day;
  }

  /* --------------------------------------------------------------- 화면 */
  function show(name) {
    $$('.screen').forEach(function (s) { s.classList.remove('is-on'); });
    var target = $('#screen-' + name);
    if (target) target.classList.add('is-on');
    G.screen = name;
    if (name === 'home') refreshHome();
    if (name === 'stages') buildStageGrid();
    if (name === 'skins') buildSkinGrid();
  }

  function applySkin(skinId) {
    var skin = TTJ.skinById(skinId || S.skin);
    document.getElementById('app').setAttribute('data-skin', skin.id);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', skin.bg);
    renderHero();
  }

  function renderHero() {
    var tiles = $$('.hero-tile');
    var picks = [0, 4, 8, 2, 6, 10, 1];
    tiles.forEach(function (node, i) {
      var icon = TTJ.iconFor(S.skin, picks[i % picks.length]);
      node.style.borderColor = icon.tint;
      node.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true">' + icon.svg + '</svg>';
    });
  }

  function refreshHome() {
    var next = 1;
    for (var i = 1; i <= TUNING.stageCount; i++) {
      if (!S.stars[i]) { next = i; break; }
      next = TUNING.stageCount;
    }
    var playStage = $('#play-stage');
    if (playStage) playStage.textContent = '스테이지 ' + next;
    var totalStars = 0;
    for (var k in S.stars) totalStars += (S.stars[k] | 0);
    $('#home-stars').textContent = totalStars;
    $('#home-coins').textContent = S.coins;
    $('#home-best').textContent = S.bestScore;
    var dailySub = $('#daily-sub');
    if (dailySub) {
      dailySub.textContent = (S.daily && S.daily.date === todayStr())
        ? '오늘 최고 ' + S.daily.best + '점' : '무한 도전';
    }
    $('#btn-sound').setAttribute('aria-pressed', S.muted ? 'true' : 'false');
    applySkin();
  }

  /* ------------------------------------------------------------- 스테이지 */
  function buildStageGrid() {
    var grid = $('#stage-grid');
    grid.innerHTML = '';
    var total = 0;
    for (var k in S.stars) total += (S.stars[k] | 0);
    $('#stage-total').textContent = (S.stage || 1) + ' / ' + TUNING.stageCount;
    $('#stages-coins').textContent = S.coins;
    for (var n = 1; n <= TUNING.stageCount; n++) {
      var unlocked = n === 1 || (S.stars[n - 1] | 0) > 0 || n <= (S.stage | 0);
      var cell = el('button', 'stage-cell');
      cell.setAttribute('data-stage', String(n));
      if (!unlocked) cell.classList.add('stage-cell--locked');
      if (unlocked && !S.stars[n]) cell.classList.add('stage-cell--current');
      var stars = S.stars[n] | 0;
      cell.innerHTML = '<span class="stage-cell__num">' + n + '</span>' +
        '<span class="stage-cell__stars">' + (stars ? '★★★'.slice(0, stars) : '') + '</span>' +
        (unlocked ? '' : '<svg class="stage-cell__lock" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="3" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.6"/></svg>');
      if (unlocked) {
        cell.addEventListener('click', function (ev) {
          var st = parseInt(ev.currentTarget.getAttribute('data-stage'), 10);
          Sound.ui();
          startStage(st);
        });
      } else {
        cell.disabled = true;
      }
      grid.appendChild(cell);
    }
  }

  /* --------------------------------------------------------------- 스킨 */
  function buildSkinGrid() {
    var grid = $('#skin-grid');
    grid.innerHTML = '';
    $('#skins-coins').textContent = S.coins;
    TTJ.SKINS.forEach(function (skin) {
      var owned = skin.cost === 0 || S.unlocked.indexOf(skin.id) >= 0;
      var active = S.skin === skin.id;
      var card = el('button', 'skin-card' + (active ? ' skin-card--active' : owned ? ' skin-card--owned' : ' skin-card--locked'));
      card.setAttribute('data-skin-id', skin.id);
      var preview = '<div class="skin-card__preview">';
      [0, 4, 8].forEach(function (idx) {
        preview += '<svg viewBox="0 0 100 100">' + skin.icons[idx].svg + '</svg>';
      });
      preview += '</div>';
      card.innerHTML = preview +
        '<div class="skin-card__name">' + skin.name + '</div>' +
        '<div class="skin-card__price">' + (active ? '사용 중' : owned ? '보유' : skin.cost + ' 코인') + '</div>';
      card.addEventListener('click', function () {
        if (active) { Sound.ui(); return; }
        if (!owned) {
          if (S.coins < skin.cost) { Sound.fail(); toast('코인이 부족해요'); return; }
          S.coins -= skin.cost;
          S.unlocked.push(skin.id);
          Sound.coin();
        } else { Sound.ui(); }
        S.skin = skin.id;
        persist();
        applySkin();
        buildSkinGrid();
        refreshHome();
      });
      grid.appendChild(card);
    });
  }

  function toast(msg) {
    var t = el('div', 'combo-banner', msg);
    t.style.fontSize = '19px';
    document.getElementById('fx').appendChild(t);
    setTimeout(function () { t.remove(); }, 900);
  }

  /* ---------------------------------------------------------------- 게임 */
  function startStage(n) {
    G.mode = 'stage';
    G.eng = new TTJ.Engine({ stage: n, seed: TTJ.stageSeed(n) });
    S.stage = Math.max(S.stage || 1, n);
    S.plays++;
    persist();
    show('game');
    mountBoard();
    hideOverlay();
    updateHud();
  }

  function startDaily() {
    G.mode = 'daily';
    G.dailyIndex = 0;
    var base = TTJ.dailySeed(todayStr());
    G.dailyBase = base;
    G.eng = new TTJ.Engine({ mode: 'daily', stage: 26, seed: base, clock: function () { return Date.now(); } });
    G.eng.score = 0;
    G.eng.boosters = { undo: 1, shuffle: 1, magnet: 1 };
    G.eng.revives = 1;
    show('game');
    mountBoard();
    hideOverlay();
    updateHud();
  }

  function nextDailyBoard() {
    G.dailyIndex++;
    var stage = Math.min(34, 26 + Math.floor(G.dailyIndex / 2));
    var seed = (G.dailyBase + G.dailyIndex * 7919) >>> 0;
    var keptScore = G.eng.score;
    G.eng.loadBoard(stage, seed);
    G.eng.score = keptScore;
    G.eng.boosters = { undo: 1, shuffle: 1, magnet: 1 };
    G.eng.revives = 1;
    mountBoard();
    updateHud();
  }

  function mountBoard() {
    boardEl = $('#board');
    trayEl = $('#tray');
    fxEl = $('#fx');
    boardEl.innerHTML = '';
    tileEls = {};
    layoutBoard();
    G.eng.tiles.forEach(function (t) {
      if (t.state !== 'board') return;
      var b = makeTileEl(t);
      boardEl.appendChild(b);
      tileEls[t.id] = b;
      placeTile(b, t);
    });
    renderTray();
    renderBoardState();
  }

  function makeTileEl(t) {
    var b = el('button', 'tile');
    b.setAttribute('data-id', t.id);
    b.setAttribute('data-layer', String(t.layer));
    b.setAttribute('type', 'button');
    b.setAttribute('aria-label', '타일');
    if (t.ice > 0) b.classList.add('is-ice');
    if (t.mystery) b.classList.add('is-mystery');
    var icon = TTJ.iconFor(S.skin, t.type);
    var inner;
    if (t.mystery) {
      inner = '<span class="mystery-mark">?</span>';
    } else {
      inner = '<svg viewBox="0 0 100 100" aria-hidden="true">' + icon.svg + '</svg>';
    }
    b.innerHTML = '<span class="tile__plate" style="--tint:' + icon.tint + '">' + inner + '</span>' +
      (t.ice > 0 ? '<span class="tile__frost"></span>' : '');
    b.addEventListener('click', function (ev) {
      ev.preventDefault();
      onTileTap(t.id);
    });
    return b;
  }

  function placeTile(node, t) {
    var u = G.metrics.u;
    var gap = u * 0.07;
    var size = u * 2 - gap * 2;
    node.style.width = size + 'px';
    node.style.height = size + 'px';
    node.style.transform = 'translate3d(' + (t.x * u + gap) + 'px,' + (t.y * u - t.layer * G.metrics.LIFT * u + gap) + 'px,0)';
    node.style.zIndex = String(100 + t.layer * 40 + (G.eng.meta.rows * 2 - t.y));
  }

  function renderBoardState() {
    G.eng.tiles.forEach(function (t) {
      var node = tileEls[t.id];
      if (!node) return;
      var free = t.state === 'board' && G.eng.isFree(t.id);
      node.classList.toggle('is-blocked', !free);
      node.setAttribute('aria-disabled', free ? 'false' : 'true');
    });
  }

  function layoutBoard() {
    if (!G.eng) return;
    var area = $('#board-area');
    var aw = area.clientWidth - 4;
    var ah = area.clientHeight - 4;
    var m = G.eng.meta;
    var W2 = 2 * m.cols, H2 = 2 * m.rows;
    var LIFT = 0.24;
    var u = Math.min(aw / W2, ah / (H2), 54);
    u = Math.max(12, u);
    G.metrics.u = u;
    G.metrics.LIFT = LIFT;
    var bw = W2 * u, bh = H2 * u;
    boardEl.style.width = bw + 'px';
    boardEl.style.height = bh + 'px';
    boardEl.style.setProperty('--u', u.toFixed(2) + 'px');
    G.eng.tiles.forEach(function (t) {
      if (tileEls[t.id]) placeTile(tileEls[t.id], t);
    });
  }

  function trayFaceHTML(t) {
    var icon = TTJ.iconFor(S.skin, t.type);
    var inner = '<svg viewBox="0 0 100 100" aria-hidden="true">' + icon.svg + '</svg>';
    return '<span class="tray__tile" data-id="' + t.id + '" style="--tint:' + icon.tint + '">' + inner + '</span>';
  }

  var trayTimer = null;
  function renderTray() {
    trayEl.innerHTML = '';
    for (var i = 0; i < TUNING.traySize; i++) {
      var slot = el('div', 'tray__slot');
      slot.setAttribute('data-slot', String(i));
      var id = G.eng.tray[i];
      if (id) slot.innerHTML = trayFaceHTML(G.eng.byId[id]);
      if (G.eng.tray.length >= TUNING.traySize - 1) slot.classList.add('is-warn');
      trayEl.appendChild(slot);
    }
  }
  function renderTraySoon(ms) {
    if (trayTimer) clearTimeout(trayTimer);
    trayTimer = setTimeout(function () { trayTimer = null; if (G.eng) renderTray(); }, ms || 0);
  }

  function updateHud() {
    if (!G.eng) return;
    var e = G.eng;
    var stageLabel = G.mode === 'daily'
      ? '오늘의 챌린지 · 보드 ' + (G.dailyIndex + 1)
      : '스테이지 ' + e.stage;
    $('#hud-stage').textContent = stageLabel;
    $('#hud-score').textContent = e.score;
    var par = e.par();
    var s2 = Math.round(par * TUNING.starTwoAt);
    var s3 = Math.round(par * TUNING.starThreeAt);
    var fill = $('#star-fill');
    var pct = Math.min(100, (e.score / (s3 || 1)) * 100);
    fill.style.width = pct.toFixed(1) + '%';
    fill.classList.toggle('is-par', e.score >= s2 && e.score < s3);
    fill.classList.toggle('is-star3', e.score >= s3);
    var txt = $('#star-text');
    if (e.score >= s3) txt.textContent = '★3 달성!';
    else if (e.score >= s2) txt.textContent = '★★2 · ★3 ' + s3;
    else txt.textContent = '★1 · ★2 ' + s2;
    ['undo', 'shuffle', 'magnet'].forEach(function (k) {
      var btn = $('#booster-' + k);
      var badge = btn.querySelector('[data-count]');
      badge.textContent = e.boosters[k];
      btn.classList.toggle('is-empty', e.boosters[k] <= 0);
    });
  }

  /* ------------------------------------------------------------- 이펙트 */
  function sparks(cx, cy, color, n) {
    if (!fxEl) return;
    for (var i = 0; i < (n || 8); i++) {
      var s = el('div', 'spark');
      var ang = (Math.PI * 2 * i) / (n || 8) + Math.random() * 0.6;
      var dist = 26 + Math.random() * 34;
      s.style.left = (cx - 4) + 'px';
      s.style.top = (cy - 4) + 'px';
      s.style.background = color || '#f7c948';
      s.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      s.style.setProperty('--dy', Math.sin(ang) * dist + 'px');
      fxEl.appendChild(s);
      (function (node) { setTimeout(function () { node.remove(); }, 560); })(s);
    }
  }

  function floatScore(text, cx, cy) {
    if (!fxEl) return;
    var f = el('div', 'float-score', text);
    f.style.left = cx + 'px';
    f.style.top = cy + 'px';
    fxEl.appendChild(f);
    setTimeout(function () { f.remove(); }, 800);
  }

  function comboBanner(text) {
    if (!fxEl) return;
    var b = el('div', 'combo-banner', text);
    fxEl.appendChild(b);
    setTimeout(function () { b.remove(); }, 860);
  }

  function flyGhost(tileNode, slotIndex) {
    if (!tileNode || !fxEl) return;
    var slot = trayEl.children[slotIndex];
    if (!slot) return;
    var from = tileNode.getBoundingClientRect();
    var to = slot.getBoundingClientRect();
    var ghost = el('div', 'ghost');
    ghost.style.left = from.left + 'px';
    ghost.style.top = from.top + 'px';
    ghost.style.width = from.width + 'px';
    ghost.style.height = from.height + 'px';
    ghost.innerHTML = tileNode.innerHTML;
    fxEl.appendChild(ghost);
    var dx = (to.left + to.width / 2) - (from.left + from.width / 2);
    var dy = (to.top + to.height / 2) - (from.top + from.height / 2);
    var scale = to.width / from.width;
    requestAnimationFrame(function () {
      ghost.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + scale.toFixed(3) + ')';
    });
    setTimeout(function () { ghost.remove(); }, 300);
  }

  /* --------------------------------------------------------------- 입력 */
  function onTileTap(id) {
    if (!G.eng) return;
    var tile = G.eng.byId[id];
    if (!tile) return;
    var node = tileEls[id];
    if (!G.eng.isFree(id)) return;

    var res = G.eng.pick(id);
    if (!res.ok) return;

    if (res.thawed) {
      Sound.thaw();
      if (node) {
        node.classList.remove('is-ice');
        var frost = node.querySelector('.tile__frost');
        if (frost) frost.remove();
        var r = node.getBoundingClientRect();
        sparks(r.left + r.width / 2, r.top + r.height / 2, '#bfe7f7', 6);
      }
      renderBoardState();
      return;
    }

    Sound.pick();
    if (node) {
      flyGhost(node, Math.max(0, Math.min(TUNING.traySize - 1, res.slot)));
      var rect = node.getBoundingClientRect();
      sparks(rect.left + rect.width / 2, rect.top + rect.height / 2, '#f4d79a', 4);
      node.remove();
      delete tileEls[id];
    }
    renderBoardState();

    if (res.matched && res.matched.length) {
      Sound.match(res.combo);
      // 트레이에 남아 있던 짝 2개를 팝 애니메이션으로 터뜨린 뒤 다시 그린다
      var popNodes = [];
      (res.removedIds || []).forEach(function (rid) {
        var n = trayEl.querySelector('.tray__tile[data-id="' + rid + '"]');
        if (n) popNodes.push(n);
      });
      var rects = popNodes.map(function (n) {
        n.classList.add('is-match');
        return n.getBoundingClientRect();
      });
      rects.forEach(function (r) {
        sparks(r.left + r.width / 2, r.top + r.height / 2, '#ffd978', 7);
      });
      var anchor = rects.length ? rects[0] : trayEl.getBoundingClientRect();
      floatScore('+' + res.gained, anchor.left + anchor.width / 2, anchor.top - 4);
      if (res.combo >= TUNING.feverAt) comboBanner('FEVER ×' + res.combo + '!');
      else if (res.combo >= 2) comboBanner('COMBO ×' + res.combo);
      renderTraySoon(260);
      if (res.combo > (S.bestCombo || 0)) { S.bestCombo = res.combo; }
      S.matches = (S.matches || 0) + 1;
    } else {
      renderTray();
    }

    updateHud();
    persist();

    if (res.cleared) { setTimeout(function () { onCleared(); }, 340); return; }
    if (res.failed) { setTimeout(function () { onFailed(); }, 320); return; }
  }

  function onCleared() {
    Sound.clear();
    var e = G.eng;
    var stars = e.stars();
    var coins;
    if (G.mode === 'daily') {
      coins = 20 + Math.round(e.score / 120);
      if (!S.daily || S.daily.date !== todayStr()) S.daily = { date: todayStr(), best: 0, streak: (S.daily && S.daily.streak) || 0 };
      S.daily.best = Math.max(S.daily.best || 0, e.score);
      S.daily.streak = (S.daily.streak || 0) + 1;
      S.coins += coins;
      S.bestScore = Math.max(S.bestScore || 0, e.score);
      persist();
      showOverlay({
        title: '보드 클리어!',
        stars: 0,
        text: '오늘의 챌린지 ' + (G.dailyIndex + 1) + '보드 완료 · ' + e.score + '점\n코인 +' + coins,
        actions: [
          { label: '계속 도전', cls: 'btn--primary', fn: function () { hideOverlay(); nextDailyBoard(); } },
          { label: '그만하기', cls: 'btn--ghost', fn: function () { hideOverlay(); show('home'); } }
        ]
      });
      return;
    }

    var first = !S.stars[e.stage];
    var prev = S.stars[e.stage] | 0;
    var bestStars = Math.max(prev, stars);
    S.stars[e.stage] = bestStars;
    coins = TTJ.coinsFor(e.stage, stars) + (first ? 10 : 0);
    S.coins += coins;
    S.bestScore = Math.max(S.bestScore || 0, e.score);
    if (e.stage + 1 <= TUNING.stageCount) S.stage = Math.max(S.stage || 1, e.stage + 1);
    persist();
    Sound.coin();

    var nextStage = Math.min(TUNING.stageCount, e.stage + 1);
    var actions = [];
    if (e.stage < TUNING.stageCount) {
      actions.push({ label: '다음 스테이지', cls: 'btn--primary', fn: function () { hideOverlay(); startStage(nextStage); } });
    } else {
      actions.push({ label: '홈으로', cls: 'btn--primary', fn: function () { hideOverlay(); show('home'); } });
    }
    actions.push({ label: '다시 하기', cls: 'btn--ghost', fn: function () { hideOverlay(); startStage(e.stage); } });
    showOverlay({
      title: first ? '스테이지 클리어!' : '다시 클리어!',
      stars: stars,
      text: '점수 ' + e.score + '점 · 코인 +' + coins + (bestStars < 3 ? '\n별 3개를 모으면 보너스 코인!' : ''),
      actions: actions
    });
  }

  function onFailed() {
    Sound.fail();
    var e = G.eng;
    var actions = [];
    if (G.mode === 'daily') {
      var dcoins = 10 + Math.round(e.score / 200);
      if (!S.daily || S.daily.date !== todayStr()) S.daily = { date: todayStr(), best: 0, streak: (S.daily && S.daily.streak) || 0 };
      S.daily.best = Math.max(S.daily.best || 0, e.score);
      S.coins += dcoins;
      S.bestScore = Math.max(S.bestScore || 0, e.score);
      persist();
      if (e.revives > 0) {
        actions.push({ label: '3칸 비우고 계속', cls: 'btn--primary', fn: function () { hideOverlay(); doRevive(); } });
      }
      actions.push({ label: '다시 도전', cls: e.revives > 0 ? 'btn--ghost' : 'btn--primary', fn: function () { hideOverlay(); startDaily(); } });
      actions.push({ label: '홈으로', cls: 'btn--ghost', fn: function () { hideOverlay(); show('home'); } });
      showOverlay({
        title: '트레이가 가득!',
        stars: 0,
        text: '오늘의 챌린지 ' + e.score + '점 · 코인 +' + dcoins,
        actions: actions
      });
      return;
    }
    if (e.revives > 0) {
      actions.push({ label: '부활하기 (3칸 비우기)', cls: 'btn--primary', fn: function () { hideOverlay(); doRevive(); } });
    }
    actions.push({ label: '다시 하기', cls: e.revives > 0 ? 'btn--ghost' : 'btn--primary', fn: function () { hideOverlay(); startStage(e.stage); } });
    actions.push({ label: '홈으로', cls: 'btn--ghost', fn: function () { hideOverlay(); show('home'); } });
    showOverlay({
      title: '트레이가 가득 찼어요',
      stars: 0,
      text: '트레이 7칸이 모두 찼어요.\n부활하면 3칸을 비우고 이어서 할 수 있어요.',
      actions: actions
    });
  }

  function doRevive() {
    var r = G.eng.revive();
    if (!r.ok) return;
    Sound.boost();
    renderTray();
    renderBoardState();
    updateHud();
    comboBanner('부활!');
  }

  /* ------------------------------------------------------------- 오버레이 */
  function showOverlay(cfg) {
    var ov = $('#overlay');
    $('#overlay-title').textContent = cfg.title || '';
    var starsRow = $('#overlay-stars');
    starsRow.innerHTML = '';
    if (cfg.stars) {
      for (var i = 1; i <= 3; i++) {
        var s = el('span', i <= cfg.stars ? 'on' : '', '★');
        starsRow.appendChild(s);
      }
    }
    $('#overlay-text').textContent = cfg.text || '';
    var acts = $('#overlay-actions');
    acts.innerHTML = '';
    (cfg.actions || []).forEach(function (a) {
      var b = el('button', 'btn ' + (a.cls || 'btn--ghost'), a.label);
      b.addEventListener('click', function () { Sound.ui(); a.fn(); });
      acts.appendChild(b);
    });
    ov.hidden = false;
  }
  function hideOverlay() { $('#overlay').hidden = true; }

  /* ------------------------------------------------------------- 부스터 */
  function doUndo() {
    if (!G.eng) return;
    var r = G.eng.undo();
    if (!r.ok) { Sound.fail(); return; }
    Sound.boost();
    mountBoard();
    updateHud();
  }
  function doShuffle() {
    if (!G.eng) return;
    var r = G.eng.shuffle();
    if (!r.ok) { Sound.fail(); return; }
    Sound.boost();
    boardEl.classList.add('is-shuffling');
    mountBoard();
    updateHud();
    setTimeout(function () { boardEl.classList.remove('is-shuffling'); }, 320);
  }
  function doMagnet() {
    if (!G.eng) return;
    var r = G.eng.magnet();
    if (!r.ok) { Sound.fail(); return; }
    Sound.match(r.combo);
    mountBoard();
    updateHud();
    var rect = trayEl.getBoundingClientRect();
    sparks(rect.left + rect.width / 2, rect.top + rect.height / 2, '#ffd978', 12);
    floatScore('+' + r.gained, rect.left + rect.width / 2, rect.top - 6);
    if (r.cleared) setTimeout(function () { onCleared(); }, 300);
  }

  /* --------------------------------------------------------------- 일시정지 */
  function showPause() {
    var e = G.eng;
    if (!e || e.cleared || e.failed) { show('home'); return; }
    showOverlay({
      title: '잠시 쉬어가기',
      stars: 0,
      text: (G.mode === 'daily' ? '오늘의 챌린지' : '스테이지 ' + e.stage) + ' · ' + e.score + '점',
      actions: [
        { label: '계속하기', cls: 'btn--primary', fn: hideOverlay },
        { label: '다시 시작', cls: 'btn--ghost', fn: function () { hideOverlay(); G.mode === 'daily' ? startDaily() : startStage(e.stage); } },
        { label: '홈으로', cls: 'btn--ghost', fn: function () { hideOverlay(); show('home'); } }
      ]
    });
  }

  /* --------------------------------------------------------------- 도움말 */
  function showHowTo() {
    showOverlay({
      title: '이렇게 놀아요',
      stars: 0,
      text: '① 위 타일에 가려지지 않은 타일을 탭해 아래 트레이로 옮겨요.\n' +
        '② 같은 그림 3개가 모이면 저절로 사라져요.\n' +
        '③ 트레이 7칸이 가득 차면 끝! 되돌리기·섞기·자석을 써보세요.\n' +
        '④ 얼음 타일은 두 번, ? 타일은 집는 순간 그림이 드러나요.',
      actions: [{ label: '알겠어요', cls: 'btn--primary', fn: hideOverlay }]
    });
  }

  /* --------------------------------------------------------------- 이벤트 */
  function bind() {
    $('#btn-play').addEventListener('click', function () {
      Sound.ui();
      var next = 1;
      for (var i = 1; i <= TUNING.stageCount; i++) {
        if (!S.stars[i]) { next = i; break; }
        next = TUNING.stageCount;
      }
      startStage(next);
    });
    $('#btn-daily').addEventListener('click', function () { Sound.ui(); startDaily(); });
    $('#btn-stages').addEventListener('click', function () { Sound.ui(); show('stages'); });
    $('#btn-skins').addEventListener('click', function () { Sound.ui(); show('skins'); });
    $('#btn-howto').addEventListener('click', showHowTo);
    $('#btn-stages-back').addEventListener('click', function () { Sound.ui(); show('home'); });
    $('#btn-skins-back').addEventListener('click', function () { Sound.ui(); show('home'); });
    $('#btn-game-back').addEventListener('click', function () { Sound.ui(); showPause(); });
    $('#btn-pause').addEventListener('click', function () { Sound.ui(); showPause(); });
    $('#btn-sound').addEventListener('click', function () {
      Sound.setMuted(!Sound.muted);
      if (!Sound.muted) Sound.ui();
      applySkin();
    });
    $('#booster-undo').addEventListener('click', doUndo);
    $('#booster-shuffle').addEventListener('click', doShuffle);
    $('#booster-magnet').addEventListener('click', doMagnet);

    window.addEventListener('resize', function () {
      if (G.eng && G.screen === 'game') layoutBoard();
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { if (G.eng && G.screen === 'game') layoutBoard(); }, 260);
    });
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  }

  /* ----------------------------------------------------- 자동 검증 훅 */
  function rectOf(sel) {
    var node = typeof sel === 'string' ? $(sel) : sel;
    if (!node) return null;
    var r = node.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
  }

  function layoutReport() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var v = [];
    if (G.screen === 'game') {
      ['.hud', '.meter', '#board-area', '.tray-wrap', '.boosters'].forEach(function (sel) {
        var r = rectOf(sel);
        if (!r) { v.push(sel + ':missing'); return; }
        if (r.w <= 0 || r.h <= 0) v.push(sel + ':zero');
        if (r.x < -0.6 || r.y < -0.6 || r.right > vw + 0.6 || r.bottom > vh + 0.6) v.push(sel + ':overflow');
      });
      var area = rectOf('#board-area');
      var board = rectOf('#board');
      if (area && board) {
        if (board.x < area.x - 0.6 || board.y < area.y - 0.6 ||
            board.right > area.right + 0.6 || board.bottom > area.bottom + 0.6) v.push('board:overflow');
      }
      var tiles = $$('#board .tile');
      for (var i = 0; i < tiles.length; i++) {
        var tr = rectOf(tiles[i]);
        if (!tr || tr.w < 6 || tr.h < 6) { v.push('tile:tiny'); break; }
        if (board && (tr.x < board.x - 1 || tr.y < board.y - 1 ||
          tr.right > board.right + 1 || tr.bottom > board.bottom + 1)) { v.push('tile:outside'); break; }
      }
      var hud = rectOf('.hud'), meter = rectOf('.meter'), tray = rectOf('.tray-wrap'), boost = rectOf('.boosters');
      if (hud && meter && hud.bottom > meter.y + 0.8) v.push('hud/meter:overlap');
      if (meter && area && meter.bottom > area.y + 0.8) v.push('meter/board:overlap');
      if (area && tray && area.bottom > tray.y + 0.8) v.push('board/tray:overlap');
      if (tray && boost && tray.bottom > boost.y + 0.8) v.push('tray/boosters:overlap');
      var slots = $$('#tray .tray__slot');
      if (slots.length !== TUNING.traySize) v.push('tray:slots');
      for (var s = 0; s < slots.length; s++) {
        var sr = rectOf(slots[s]);
        if (!sr || sr.w < 18 || sr.h < 18) { v.push('slot:small'); break; }
      }
    }
    if (document.documentElement.scrollWidth > vw + 1) v.push('h-scroll');
    if (document.documentElement.scrollHeight > vh + 1) v.push('v-scroll');
    return { violations: v, board: rectOf('#board'), tray: rectOf('#tray'), tiles: $$('#board .tile').length };
  }

  window.TTJ_TEST = {
    state: function () {
      var e = G.eng;
      var stars = 0;
      for (var k in S.stars) stars += (S.stars[k] | 0);
      return {
        screen: G.screen, mode: G.mode, stage: e ? e.stage : 0,
        score: e ? e.score : 0, tray: e ? e.tray.length : 0,
        board: e ? e.boardTiles().length : 0,
        free: e ? e.freeIds().length : 0,
        combo: e ? e.combo : 0, cleared: e ? e.cleared : false, failed: e ? e.failed : false,
        boosters: e ? JSON.parse(JSON.stringify(e.boosters)) : {},
        revives: e ? e.revives : 0,
        skin: S.skin, coins: S.coins, stars: stars, daily: S.daily
      };
    },
    board: function () {
      var e = G.eng;
      if (!e) return null;
      return {
        stage: e.stage, cols: e.meta.cols, rows: e.meta.rows, layers: e.meta.layers,
        typeCount: e.meta.typeCount, total: e.tiles.length,
        tiles: e.tiles.map(function (t) {
          return { id: t.id, x: t.x, y: t.y, layer: t.layer, type: t.type, state: t.state, ice: t.ice, mystery: !!t.mystery };
        })
      };
    },
    freeIds: function () { return G.eng ? G.eng.freeIds() : []; },
    pick: function (id) { onTileTap(id); },
    tileRect: function (id) {
      var n = tileEls[id];
      return n ? rectOf(n) : null;
    },
    layout: layoutReport,
    startStage: startStage,
    startDaily: startDaily,
    show: show,
    solve: function (cap) { return G.eng ? G.eng.solvable(cap || 200000) : null; },
    undo: doUndo, shuffle: doShuffle, magnet: doMagnet, revive: doRevive,
    overlay: function () { return { visible: !$('#overlay').hidden, title: $('#overlay-title').textContent, text: $('#overlay-text').textContent }; },
    closeOverlay: hideOverlay,
    save: function () { return JSON.parse(JSON.stringify(S)); },
    setSave: function (patch) {
      for (var k in patch) S[k] = patch[k];
      persist();
      applySkin();
      refreshHome();
    },
    resetSave: function () { S = defaultSave(); persist(); applySkin(); refreshHome(); },
    openSkin: function (id) {
      var skin = TTJ.skinById(id);
      if (S.unlocked.indexOf(skin.id) < 0 && skin.cost > 0) {
        if (S.coins < skin.cost) return { ok: false, reason: 'coins' };
        S.coins -= skin.cost; S.unlocked.push(skin.id);
      }
      S.skin = skin.id; persist(); applySkin();
      return { ok: true, skin: S.skin, coins: S.coins };
    },
    metrics: function () { return G.metrics; },
    audio: function () { return { muted: Sound.muted, ctx: !!Sound.ctx, state: Sound.ctx ? Sound.ctx.state : 'none' }; },
    deleteGhosts: function () { FX().forEach(function (n) { if (n.classList.contains('ghost')) n.remove(); }); }
  };

  function FX() { return Array.prototype.slice.call(document.querySelectorAll('#fx > *')); }

  /* --------------------------------------------------------------- 시작 */
  function boot() {
    applySkin();
    bind();
    refreshHome();
    $('#btn-sound').setAttribute('aria-pressed', S.muted ? 'true' : 'false');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
