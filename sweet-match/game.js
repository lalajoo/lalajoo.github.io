/* ==========================================================================
   🧁 스위트 3매치 · SWEET MATCH 3 — 화면 · 입력 · 사운드 (game.js)
   ========================================================================== */
(function () {
  'use strict';

  var C = window.SweetCore;
  var N = 8;
  var SAVE_KEY = 'sweet.match.v1';
  var BOOSTER_COST = { spoon: 40, shuffle: 60, plus: 80 };

  var S = {
    save: null,
    state: null,
    screen: 'home',
    busy: false,
    selected: null,
    aiming: false,
    freebies: { spoon: 0, shuffle: 0, plus: 0 },
    hintTimer: null,
    hintPair: null,
    tileEls: new Map(),
    bgEls: [],
    toastTimer: null,
    comboTimer: null,
    resultShown: false,
    pendingFrame: null
  };

  function $(id) { return document.getElementById(id); }
  function fmt(n) { return (n || 0).toLocaleString('ko-KR'); }

  /* ------------------------------------------------------------------ 저장 */
  function defaultSave() { return { coins: 200, stars: {}, best: 0, muted: false, unlocked: 1 }; }

  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        var s = JSON.parse(raw);
        var d = defaultSave();
        return {
          coins: typeof s.coins === 'number' ? s.coins : d.coins,
          stars: s.stars && typeof s.stars === 'object' ? s.stars : {},
          best: typeof s.best === 'number' ? s.best : 0,
          muted: !!s.muted,
          unlocked: Math.min(30, Math.max(1, s.unlocked || 1))
        };
      }
    } catch (e) { /* ignore */ }
    return defaultSave();
  }

  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S.save)); } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------------ 사운드 */
  var Sfx = {
    ctx: null,
    muted: false,
    ensure: function () {
      if (!this.ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) { try { this.ctx = new AC(); } catch (e) { this.ctx = null; } }
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    tone: function (freq, dur, opt) {
      if (this.muted) return;
      var ctx = this.ensure();
      if (!ctx) return;
      opt = opt || {};
      var t0 = ctx.currentTime + (opt.delay || 0);
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = opt.type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (opt.to) osc.frequency.exponentialRampToValueAtTime(Math.max(40, opt.to), t0 + dur);
      var vol = (opt.vol == null ? 0.09 : opt.vol);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    },
    swap: function () { this.tone(360, 0.07, { type: 'sine', to: 480, vol: 0.06 }); },
    invalid: function () { this.tone(150, 0.12, { type: 'square', to: 110, vol: 0.045 }); },
    pop: function (combo) {
      var semis = Math.min(10, (combo - 1) * 2);
      var f = 520 * Math.pow(2, semis / 12);
      this.tone(f, 0.1, { type: 'triangle', to: f * 1.35, vol: 0.1 });
      if (combo >= 2) this.tone(f * 1.5, 0.09, { type: 'sine', delay: 0.04, vol: 0.05 });
    },
    special: function (kind) {
      if (kind === 'rainbow') {
        [660, 880, 1100, 1320].forEach(function (f, i) {
          Sfx.tone(f, 0.16, { type: 'sine', delay: i * 0.045, vol: 0.07 });
        });
      } else if (kind === 'bomb') {
        this.tone(120, 0.24, { type: 'sawtooth', to: 60, vol: 0.09 });
        this.tone(300, 0.16, { type: 'square', to: 90, vol: 0.04 });
      } else {
        this.tone(720, 0.16, { type: 'triangle', to: 1300, vol: 0.075 });
      }
    },
    coin: function () { this.tone(980, 0.07, { type: 'square', vol: 0.05 }); this.tone(1320, 0.09, { type: 'square', delay: 0.06, vol: 0.04 }); },
    win: function () {
      [523, 659, 784, 1046, 1318].forEach(function (f, i) {
        Sfx.tone(f, 0.32, { type: 'triangle', delay: i * 0.09, vol: 0.08 });
      });
    },
    lose: function () {
      [440, 392, 330, 262].forEach(function (f, i) {
        Sfx.tone(f, 0.26, { type: 'sine', delay: i * 0.12, vol: 0.06 });
      });
    }
  };

  /* ------------------------------------------------------------------ 화면 */
  function show(name) {
    ['home', 'map', 'play'].forEach(function (k) {
      $('screen-' + k).classList.toggle('is-on', k === name);
    });
    S.screen = name;
    if (name !== 'play') clearHint();
    if (name === 'map') hideToast();
  }

  function hideToast() {
    clearTimeout(S.toastTimer);
    $('toast').classList.remove('show');
  }

  function renderHome() {
    $('home-coins').textContent = fmt(S.save.coins);
    $('best-score').textContent = fmt(S.save.best);
    var n = Math.min(30, Math.max(1, S.save.unlocked));
    var def = C.STAGES[n - 1];
    $('home-stage-label').textContent = 'STAGE ' + n + ' · ' + def.title;
  }

  function renderMap() {
    $('map-coins').textContent = fmt(S.save.coins);
    var grid = $('stage-grid');
    grid.innerHTML = '';
    for (var n = 1; n <= 30; n++) {
      (function (no) {
        var locked = no > S.save.unlocked;
        var stars = S.save.stars[no] || 0;
        var b = document.createElement('button');
        b.className = 'stage-btn' + (locked ? ' is-locked' : '') + (no === S.save.unlocked ? ' is-current' : '');
        b.dataset.stage = no;
        b.setAttribute('aria-label', '스테이지 ' + no + (locked ? ' 잠김' : ''));
        var ic = '';
        if (locked) ic = '<svg class="lock" viewBox="0 0 24 24"><use href="#i-lock"/></svg>';
        else ic = '<span class="stars"><i class="' + (stars > 0 ? 'on' : '') + '"></i><i class="' + (stars > 1 ? 'on' : '') + '"></i><i class="' + (stars > 2 ? 'on' : '') + '"></i></span>';
        b.innerHTML = '<span class="num">' + no + '</span>' + ic;
        if (!locked) b.addEventListener('click', function () { startStage(no); });
        else b.addEventListener('click', function () { toast('앞 스테이지를 먼저 클리어해 주세요'); bump(b); });
        grid.appendChild(b);
      })(n);
    }
  }

  /* --------------------------------------------------------------- 게임 시작 */
  function resetRun() {
    S.selected = null;
    S.aiming = false;
    S.busy = false;
    S.resultShown = false;
    S.freebies = { spoon: 1, shuffle: 1, plus: 1 };
    $('aim-note').classList.remove('show');
    $('board').classList.remove('aiming');
    clearHint();
  }

  function startStage(no) {
    if (no < 1 || no > 30) return;
    S.state = C.newGame({ stage: no });
    resetRun();
    closePanel();
    show('play');
    buildBoard();
    updateAll(true);
    setTip();
    showToastStage();
    setHintTimer();
  }

  function startEndless() {
    S.state = C.newGame({ def: C.ENDLESS });
    resetRun();
    closePanel();
    show('play');
    buildBoard();
    updateAll(true);
    setTip();
    Sfx.ensure();
    toast('무한 달콤 챌린지! 1,000점마다 이동 +1');
    setHintTimer();
  }

  function showToastStage() {
    var def = S.state;
    toast(def.mode === 'endless' ? '무한 달콤 챌린지' : 'STAGE ' + def.stageNo + ' · ' + def.title);
  }

  function buildBoard() {
    var grid = $('board-grid');
    grid.innerHTML = '';
    S.bgEls = [];
    for (var r = 0; r < N; r++) {
      S.bgEls.push([]);
      for (var c = 0; c < N; c++) {
        var cell = document.createElement('div');
        cell.className = 'bg-cell';
        cell.style.setProperty('--r', r);
        cell.style.setProperty('--c', c);
        grid.appendChild(cell);
        S.bgEls[r].push(cell);
      }
    }
    var layer = $('tile-layer');
    layer.innerHTML = '';
    S.tileEls = new Map();
    $('fx-layer').innerHTML = '';
    applyView({
      tiles: S.state.board, jelly: S.state.jelly, choco: S.state.choco,
      cleared: [], created: [], blasts: [], spawned: [], gained: 0
    }, true);
  }

  function createTileEl(t) {
    var el = document.createElement('div');
    el.className = 'tile';
    el.dataset.id = t.id;
    el.innerHTML = '<div class="tile-in">' +
      '<svg class="art" viewBox="0 0 100 100"><use href="#d-' + (t.color < 0 ? 'rb' : t.color) + '"/></svg>' +
      '<svg class="sp-ico" viewBox="0 0 100 100"><use href="#sp-bomb"/></svg>' +
      '</div>';
    updateTileEl(el, t);
    return el;
  }

  function updateTileEl(el, t) {
    var cls = 'tile' + (t.sp ? ' sp-' + t.sp : '');
    if (el.className !== cls) el.className = cls;
    var art = el.querySelector('.tile-in > .art use');
    var want = '#d-' + (t.color < 0 ? 'rb' : t.color);
    if (art.getAttribute('href') !== want) art.setAttribute('href', want);
    var ico = el.querySelector('.sp-ico use');
    var wantIco = t.sp === 'rainbow' ? '#i-star' : '#sp-bomb';
    if (ico.getAttribute('href') !== wantIco) ico.setAttribute('href', wantIco);
    var tint = t.sp === 'rainbow' ? '#efe4ff' : (t.color >= 0 ? C.COLORS[t.color].light : '#f0e6da');
    el.style.setProperty('--tint', tint);
  }

  /* --------------------------------------------------------------- 렌더링 */
  function applyView(fr, instant) {
    var layer = $('tile-layer');

    if (fr.cleared) {
      fr.cleared.forEach(function (cl) {
        var el = S.tileEls.get(cl.id);
        if (!el) return;
        el.classList.add('is-pop');
        (function (node) {
          setTimeout(function () {
            if (node.parentNode) node.parentNode.removeChild(node);
            S.tileEls.delete(cl.id);
          }, 250);
        })(el);
      });
    }

    // 젤리 · 초콜릿 칸
    for (var r = 0; r < N; r++) {
      for (var c = 0; c < N; c++) {
        var bg = S.bgEls[r][c];
        var jl = fr.jelly ? fr.jelly[r][c] : 0;
        var ch = fr.choco ? fr.choco[r][c] : 0;
        var want = 'bg-cell' + (jl > 0 ? ' jelly' + (jl >= 2 ? ' j2' : '') : '') + (ch ? ' choco-cell' : '');
        if (bg.className !== want) bg.className = want;
        if (ch && !bg.firstChild) {
          bg.innerHTML = '<div class="choco"><svg viewBox="0 0 100 100"><use href="#s-choco"/></svg></div>';
        } else if (!ch && bg.firstChild) {
          bg.innerHTML = '';
        }
      }
    }

    // 타일
    for (r = 0; r < N; r++) {
      for (c = 0; c < N; c++) {
        var t = fr.tiles[r][c];
        if (!t) continue;
        var el = S.tileEls.get(t.id);
        if (!el) {
          el = createTileEl(t);
          var startR = instant ? r : Math.max(-1.6, r - 1.6);
          el.style.setProperty('--r', startR);
          el.style.setProperty('--c', c);
          el.classList.add('no-anim');
          layer.appendChild(el);
          S.tileEls.set(t.id, el);
          if (!instant) {
            (function (node, rr, cc) {
              requestAnimationFrame(function () {
                requestAnimationFrame(function () {
                  node.classList.remove('no-anim');
                  node.style.setProperty('--r', rr);
                  node.style.setProperty('--c', cc);
                });
              });
            })(el, r, c);
          }
        } else {
          el.style.setProperty('--r', r);
          el.style.setProperty('--c', c);
          updateTileEl(el, t);
        }
      }
    }
  }

  function cellXY(r, c) {
    return { left: ((c + 0.5) / N) * 100, top: ((r + 0.5) / N) * 100 };
  }

  function spawnFx(fr) {
    var fx = $('fx-layer');
    (fr.cleared || []).forEach(function (cl) {
      var pos = cellXY(cl.r, cl.c);
      var col = cl.color >= 0 ? C.COLORS[cl.color].hex : '#a9714f';
      for (var i = 0; i < 3; i++) {
        var sp = document.createElement('i');
        sp.className = 'spark';
        var ang = Math.random() * Math.PI * 2;
        var dist = 12 + Math.random() * 18;
        sp.style.left = pos.left + '%';
        sp.style.top = pos.top + '%';
        sp.style.background = col;
        sp.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
        sp.style.setProperty('--dy', (Math.sin(ang) * dist - 8) + 'px');
        fx.appendChild(sp);
        (function (node) { setTimeout(function () { node.remove(); }, 620); })(sp);
      }
    });
    (fr.blasts || []).forEach(function (b) {
      var pos = cellXY(b.r, b.c);
      var el;
      if (b.kind === 'stripeH') {
        el = document.createElement('div');
        el.className = 'beam';
        el.style.left = '50%'; el.style.top = pos.top + '%';
        el.style.width = '104%'; el.style.height = '7%';
      } else if (b.kind === 'stripeV') {
        el = document.createElement('div');
        el.className = 'beam';
        el.style.left = pos.left + '%'; el.style.top = '50%';
        el.style.width = '7%'; el.style.height = '104%';
      } else if (b.kind === 'rainbow') {
        el = document.createElement('div');
        el.className = 'blast-ring';
        el.style.left = '50%'; el.style.top = '50%';
        el.style.width = '120%'; el.style.height = '120%';
        el.style.borderColor = 'rgba(255,190,230,.95)';
      } else {
        el = document.createElement('div');
        el.className = 'blast-ring';
        el.style.left = pos.left + '%'; el.style.top = pos.top + '%';
        el.style.width = '38%'; el.style.height = '38%';
      }
      fx.appendChild(el);
      (function (node) { setTimeout(function () { node.remove(); }, 560); })(el);
    });
    if (fr.gained > 0) {
      var pop = document.createElement('div');
      pop.className = 'score-pop';
      pop.textContent = '+' + fmt(fr.gained);
      pop.style.left = (44 + Math.random() * 12) + '%';
      pop.style.top = (40 + Math.random() * 16) + '%';
      fx.appendChild(pop);
      (function (node) { setTimeout(function () { node.remove(); }, 900); })(pop);
    }
  }

  function comboText(combo) {
    if (combo <= 1) return '';
    if (combo === 2) return '달콤!';
    if (combo === 3) return '환상!';
    return '슈퍼 콤보!';
  }

  function flashCombo(combo) {
    var text = comboText(combo);
    if (!text) return;
    var el = $('combo-flash');
    el.textContent = text;
    el.className = 'combo-flash c' + Math.min(4, combo);
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(S.comboTimer);
    S.comboTimer = setTimeout(function () { el.classList.remove('show'); }, 900);
  }

  /* --------------------------------------------------------------- HUD */
  function goalIcon(g) {
    if (g.type === 'score') return '<svg class="gi" viewBox="0 0 24 24"><use href="#i-star"/></svg>';
    if (g.type === 'jelly') return '<svg class="gi" viewBox="0 0 24 24"><use href="#i-jelly"/></svg>';
    return '<svg class="gi" viewBox="0 0 100 100"><use href="#d-' + g.color + '"/></svg>';
  }

  function renderGoals(instant) {
    var box = $('goal-chips');
    if (!S.state) { box.innerHTML = ''; return; }
    var st = S.state;
    if (st.mode === 'endless') {
      box.innerHTML = '<span class="goal"><svg class="gi" viewBox="0 0 24 24"><use href="#i-star"/></svg><b>' +
        fmt(st.score) + '</b><em>BEST ' + fmt(S.save.best) + '</em></span>';
      return;
    }
    var html = '';
    st.goals.forEach(function (g) {
      var got, need, done;
      if (g.type === 'score') { got = Math.min(st.score, g.n); need = g.n; done = st.score >= g.n; }
      else if (g.type === 'collect') { got = Math.min(st.collected[g.color] || 0, g.n); need = g.n; done = (st.collected[g.color] || 0) >= g.n; }
      else { need = st.jellyTotal; got = st.jellyTotal - st.jellyLeft; done = st.jellyLeft <= 0; }
      html += '<span class="goal' + (done ? ' is-done' : '') + '">' + goalIcon(g) +
        '<b>' + fmt(got) + '</b><em>/' + fmt(need) + '</em></span>';
    });
    box.innerHTML = html;
  }

  function renderBoosters() {
    ['spoon', 'shuffle', 'plus'].forEach(function (k) {
      var btn = document.querySelector('.booster[data-b="' + k + '"]');
      if (!btn) return;
      var free = S.freebies[k] > 0;
      var cost = btn.querySelector('.booster-cost');
      cost.textContent = free ? ('무료 ' + S.freebies[k]) : ('🪙 ' + BOOSTER_COST[k]);
      cost.className = 'booster-cost ' + (free ? 'free' : 'paid');
      btn.classList.toggle('is-off', !free && S.save.coins < BOOSTER_COST[k]);
    });
  }

  function renderCoins() {
    ['home-coins', 'map-coins', 'play-coins'].forEach(function (id) {
      var el = $(id); if (el) el.textContent = fmt(S.save.coins);
    });
  }

  function updateAll(instant) {
    if (!S.state) return;
    var st = S.state;
    $('moves-left').textContent = st.moves;
    document.querySelector('.moves-badge').classList.toggle('is-low', st.moves <= 5);
    $('score-label').textContent = fmt(st.score);
    $('stage-label').textContent = st.mode === 'endless' ? 'ENDLESS' : 'STAGE ' + st.stageNo;
    renderGoals(instant);
    renderBoosters();
    renderCoins();
    updateStarRibbon();
    updateStageCard();
  }

  function updateStageCard() {
    var st = S.state;
    if (!st) return;
    var card = document.querySelector('.stage-card');
    if (!card) return;
    $('sc-title').textContent = st.mode === 'endless' ? '무한 달콤 챌린지' : st.title;
    if (st.mode === 'endless') {
      $('sc-sub').textContent = '이동 ' + st.moves + ' · 1,000점마다 이동 +1';
    } else {
      var parts = st.goals.map(function (g) {
        if (g.type === 'score') return '점수 ' + fmt(g.n);
        if (g.type === 'collect') return C.COLORS[g.color].label.split(' ')[0] + ' ' + g.n + '개';
        return '젤리 ' + st.jellyTotal + '칸';
      });
      var sub = '이동 ' + st.moves + ' · ' + parts.slice(0, 2).join(' · ');
      if (parts.length > 2) sub += ' 외 ' + (parts.length - 2);
      $('sc-sub').textContent = sub;
    }
    document.querySelector('.sc-stars').style.display = st.mode === 'endless' ? 'none' : 'flex';
    var marks = document.querySelectorAll('#sc-stars i');
    for (var i = 0; i < marks.length; i++) {
      marks[i].classList.toggle('on', st.score >= (st.star[i] || 0));
    }
  }

  function updateStarRibbon() {
    var st = S.state;
    var ribbon = document.querySelector('.star-ribbon');
    if (!ribbon) return;
    if (st.mode === 'endless') { ribbon.style.display = 'none'; return; }
    ribbon.style.display = 'flex';
    var stt = st.star || [0, 0, 0];
    var filled = stt[2] > 0 ? Math.min(1, st.score / stt[2]) : 0;
    $('sr-fill').style.width = (filled * 100).toFixed(1) + '%';
    var marks = document.querySelectorAll('.sr-marks b');
    for (var i = 0; i < marks.length; i++) {
      marks[i].classList.toggle('on', st.score >= (stt[i] || 0));
    }
    var next = st.score < stt[1] ? stt[1] : stt[2];
    if (st.score >= stt[2]) $('star-hint').textContent = '별 3개 완성!';
    else if (st.score >= stt[1]) $('star-hint').textContent = '별 3개까지 ' + fmt(Math.max(0, next - st.score)) + '점';
    else $('star-hint').textContent = '다음 별까지 ' + fmt(Math.max(0, next - st.score)) + '점';
  }

  function setTip() {
    var st = S.state;
    var tip = '4개를 맞추면 줄무늬 캔디가 생겨요!';
    if (st.mode === 'endless') tip = '1,000점마다 이동 +1 · 끝없이 달콤하게!';
    else if (st.jellyTotal > 0 && st.choco.some(function (row) { return row.some(Boolean); })) tip = '젤리를 깨고 초콜릿은 옆에서 터뜨려 부숴요';
    else if (st.jellyTotal > 0) tip = '젤리 위에서 터뜨려야 젤리가 벗겨져요';
    else if (st.goals.some(function (g) { return g.type === 'collect'; })) tip = '목표 디저트를 콕 집어 맞춰 보세요';
    else if (st.goals.some(function (g) { return g.type === 'score'; })) tip = '5개를 맞추면 무지개 마카롱이 생겨요!';
    $('tip-text').textContent = tip;
  }

  /* --------------------------------------------------------------- 입력 */
  function cellFromEvent(e) {
    var board = $('board');
    var rect = board.getBoundingClientRect();
    var x = (e.clientX - rect.left) / rect.width;
    var y = (e.clientY - rect.top) / rect.height;
    if (x < 0 || y < 0 || x >= 1 || y >= 1) return null;
    return [Math.floor(y * N), Math.floor(x * N)];
  }

  function selectCell(cell) {
    clearHint();
    S.selected = cell;
    var t = S.state.board[cell[0]][cell[1]];
    document.querySelectorAll('.tile.is-sel').forEach(function (el) { el.classList.remove('is-sel'); });
    if (!t) { S.selected = null; return; }
    var el = S.tileEls.get(t.id);
    if (el) el.classList.add('is-sel');
  }

  function deselect() {
    S.selected = null;
    document.querySelectorAll('.tile.is-sel').forEach(function (el) { el.classList.remove('is-sel'); });
  }

  function tapCell(cell) {
    var t = S.state.board[cell[0]][cell[1]];
    if (!t) { deselect(); return; }
    if (!S.selected) { selectCell(cell); return; }
    if (S.selected[0] === cell[0] && S.selected[1] === cell[1]) { deselect(); return; }
    if (C.adjacent(S.selected, cell)) {
      var a = S.selected;
      deselect();
      trySwap(a, cell);
    } else {
      selectCell(cell);
    }
  }

  function trySwap(a, b) {
    if (S.busy || !S.state || S.state.status !== 'play') return;
    clearHint();
    deselect();
    var A = S.state.board[a[0]][a[1]];
    var B = S.state.board[b[0]][b[1]];
    if (!A || !B) return;
    Sfx.ensure();
    var res = C.applyMove(S.state, a, b);
    if (!res.ok) {
      Sfx.invalid();
      bumpTiles([A.id, B.id]);
      if (res.reason === 'no-match') toast('3개 이상 맞출 수 있는 자리로 옮겨 보세요');
      setHintTimer();
      return;
    }
    Sfx.swap();
    // 스왑한 두 타일을 먼저 미끄러뜨린다
    var ea = S.tileEls.get(A.id), eb = S.tileEls.get(B.id);
    if (ea) { ea.style.setProperty('--r', b[0]); ea.style.setProperty('--c', b[1]); }
    if (eb) { eb.style.setProperty('--r', a[0]); eb.style.setProperty('--c', a[1]); }
    playFrames(res.frames, 90);
  }

  function bumpTiles(ids) {
    ids.forEach(function (id) {
      var el = S.tileEls.get(id);
      if (!el) return;
      el.classList.remove('is-shake');
      void el.offsetWidth;
      el.classList.add('is-shake');
      setTimeout(function () { el.classList.remove('is-shake'); }, 320);
    });
    var b = document.querySelector('.moves-badge');
    b.classList.remove('is-bump');
    void b.offsetWidth;
    b.classList.add('is-bump');
  }

  /* --------------------------------------------------------------- 프레임 재생 */
  function sleep(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }

  function playFrames(frames, preDelay) {
    if (!frames || !frames.length) { finishTurn(); return; }
    S.busy = true;
    clearHint();
    var idx = 0;
    function step() {
      if (idx >= frames.length) { finishTurn(); return; }
      var fr = frames[idx++];
      if ((fr.cleared || []).length) Sfx.pop(fr.combo || 1);
      spawnFx(fr);
      if (fr.combo >= 2) flashCombo(fr.combo);
      applyView(fr, false);
      updateAll();
      var blasts = fr.blasts || [];
      if (blasts.length) {
        var kinds = {};
        blasts.forEach(function (b) { kinds[b.kind] = 1; });
        if (kinds.rainbow) Sfx.special('rainbow');
        else if (kinds.bomb) Sfx.special('bomb');
        else Sfx.special('stripeH');
      }
      var wait = 260;
      setTimeout(step, wait);
    }
    setTimeout(step, preDelay || 20);
  }

  function finishTurn() {
    S.busy = false;
    updateAll();
    if (S.state.status === 'won') { showWin(); return; }
    if (S.state.status === 'lost') {
      if (S.state.mode === 'endless') showEndlessEnd(); else showLose();
      return;
    }
    setHintTimer();
  }

  /* --------------------------------------------------------------- 힌트 */
  function clearHint() {
    clearTimeout(S.hintTimer);
    S.hintTimer = null;
    if (S.hintPair) {
      S.hintPair = null;
      document.querySelectorAll('.tile.is-hint').forEach(function (el) { el.classList.remove('is-hint'); });
    }
  }

  function setHintTimer() {
    clearHint();
    if (!S.state || S.state.status !== 'play') return;
    S.hintTimer = setTimeout(function () {
      if (S.screen !== 'play' || S.busy || !S.state || S.state.status !== 'play') return;
      var pair = C.findHint(S.state);
      if (!pair) return;
      S.hintPair = pair;
      [pair.a, pair.b].forEach(function (p) {
        var t = S.state.board[p[0]][p[1]];
        if (!t) return;
        var el = S.tileEls.get(t.id);
        if (el) el.classList.add('is-hint');
      });
    }, 5000);
  }

  /* --------------------------------------------------------------- 부스터 */
  function canUse(kind) {
    if (S.freebies[kind] > 0) return true;
    return S.save.coins >= BOOSTER_COST[kind];
  }

  function consumeBoost(kind) {
    if (S.freebies[kind] > 0) S.freebies[kind]--;
    else S.save.coins -= BOOSTER_COST[kind];
    persist();
    renderBoosters();
    renderCoins();
  }

  function bump(el) {
    if (!el) return;
    el.classList.remove('is-bump'); void el.offsetWidth; el.classList.add('is-bump');
  }

  function boosterClick(kind, btn) {
    if (S.busy || !S.state || S.state.status !== 'play') return;
    clearHint();
    Sfx.ensure();
    if (kind === 'spoon') {
      if (S.aiming) { S.aiming = false; $('board').classList.remove('aiming'); $('aim-note').classList.remove('show'); return; }
      if (!canUse('spoon')) { toast('코인이 부족해요 · 숟가락 40코인'); bump(btn); return; }
      S.aiming = true;
      deselect();
      $('board').classList.add('aiming');
      $('aim-note').classList.add('show');
      setTimeout(function () {
        if (S.aiming) $('aim-note').classList.remove('show');
      }, 2600);
      return;
    }
    if (!canUse(kind)) { toast('코인이 부족해요'); bump(btn); return; }
    consumeBoost(kind);
    if (kind === 'shuffle') {
      var res = C.applyBooster(S.state, 'shuffle');
      Sfx.special('stripeH');
      if (res.ok) playFrames(res.frames);
    } else if (kind === 'plus') {
      var res2 = C.applyBooster(S.state, 'plus');
      Sfx.coin();
      updateAll();
      toast('이동 +5회!');
      if (res2.ok) playFrames(res2.frames, 30);
      if (S.state.mode === 'endless') renderGoals();
    }
  }

  function useSpoon(cell) {
    S.aiming = false;
    $('board').classList.remove('aiming');
    $('aim-note').classList.remove('show');
    if (!canUse('spoon')) { toast('코인이 부족해요'); return; }
    var res = C.applyBooster(S.state, 'spoon', cell);
    if (!res.ok) return;
    consumeBoost('spoon');
    Sfx.special('bomb');
    playFrames(res.frames);
  }

  /* --------------------------------------------------------------- 결과 */
  function rewardFor(stars, firstClear) {
    if (!firstClear) return 8;
    return 20 + stars * 20;
  }

  function showWin() {
    if (S.resultShown) return;
    S.resultShown = true;
    Sfx.win();
    var st = S.state;
    var stars = C.starsFor(st);
    var prev = S.save.stars[st.stageNo] || 0;
    var first = prev === 0;
    var reward = rewardFor(stars, first);
    S.save.stars[st.stageNo] = Math.max(prev, stars);
    S.save.unlocked = Math.max(S.save.unlocked, Math.min(30, st.stageNo + 1));
    S.save.coins += reward;
    persist();
    renderCoins();
    renderMap();
    renderHome();

    var starsHtml = '<div class="result-stars">' + [1, 2, 3].map(function (i) {
      return '<i class="' + (i <= stars ? 'on' : '') + '"></i>';
    }).join('') + '</div>';
    var nextLabel = st.stageNo < 30 ? '다음 스테이지' : '무한 챌린지';
    var nextAct = st.stageNo < 30 ? 'next' : 'endless';
    openPanel(
      '<h2>달콤 성공!</h2><p class="p-sub">STAGE ' + st.stageNo + ' · ' + st.title + '</p>' +
      starsHtml +
      '<div class="result-score"><small>SCORE</small>' + fmt(st.score) + '</div>' +
      '<div class="result-meta"><span>+ ' + reward + ' 코인</span><span>남은 이동 ' + st.moves + '</span><span>최고 콤보 x' + st.comboMax + '</span></div>' +
      '<div class="panel-actions">' +
      '<button class="p-btn primary" data-act="' + nextAct + '">' + nextLabel + '</button>' +
      '<button class="p-btn" data-act="retry">다시 하기</button>' +
      '<button class="p-btn" data-act="map">스테이지 목록</button>' +
      '</div><button class="p-close" data-act="home">홈으로</button>', true
    );
    S.deselectOnClose = true;
  }

  function showLose() {
    if (S.resultShown) return;
    S.resultShown = true;
    Sfx.lose();
    var st = S.state;
    var remain = st.goals.map(function (g) {
      if (g.type === 'score') return '점수 ' + fmt(g.n - st.score) + '점 부족';
      if (g.type === 'collect') return C.COLORS[g.color].label + ' ' + (g.n - (st.collected[g.color] || 0)) + '개 부족';
      return '젤리 ' + st.jellyLeft + '칸 남음';
    }).join(' · ');
    openPanel(
      '<h2>아쉬워요!</h2><p class="p-sub">이동 횟수를 다 썼어요</p>' +
      '<div class="result-score"><small>SCORE</small>' + fmt(st.score) + '</div>' +
      '<div class="result-meta"><span>' + remain + '</span></div>' +
      '<div class="panel-actions">' +
      '<button class="p-btn primary" data-act="retry">다시 도전</button>' +
      '<button class="p-btn" data-act="map">스테이지 목록</button>' +
      '</div><button class="p-close" data-act="home">홈으로</button>', true
    );
  }

  function showEndlessEnd() {
    if (S.resultShown) return;
    S.resultShown = true;
    Sfx.win();
    var st = S.state;
    var isBest = st.score > S.save.best;
    if (isBest) S.save.best = st.score;
    var reward = Math.floor(st.score / 300);
    S.save.coins += reward;
    persist();
    renderCoins(); renderHome(); renderMap();
    openPanel(
      '<h2>달콤 챌린지 끝!</h2><p class="p-sub">' + (isBest ? '새로운 최고 기록이에요!' : 'BEST ' + fmt(S.save.best) + '점') + '</p>' +
      '<div class="result-score"><small>SCORE</small>' + fmt(st.score) + '</div>' +
      '<div class="result-meta"><span>+ ' + reward + ' 코인</span><span>최고 콤보 x' + st.comboMax + '</span></div>' +
      '<div class="panel-actions">' +
      '<button class="p-btn primary" data-act="endless">한 번 더</button>' +
      '<button class="p-btn" data-act="home">홈으로</button>' +
      '</div>', true
    );
  }

  /* --------------------------------------------------------------- 패널 */
  function openPanel(html, lock) {
    var card = $('panel-card');
    card.innerHTML = html;
    $('panel').hidden = false;
    $('panel-card').scrollTop = 0;
    S.panelLock = !!lock;
    if (S.busy) S.busy = false;
  }

  function closePanel() {
    $('panel').hidden = true;
    $('panel-card').innerHTML = '';
    S.panelLock = false;
  }

  function helpHtml() {
    return '<h2>이렇게 놀아요</h2><p class="p-sub">3개를 맞추면 팡! 터져요</p>' +
      '<div class="help-list">' +
      '<div class="help-row"><span class="hi"><svg viewBox="0 0 100 100"><use href="#d-0"/></svg></span><span class="ht"><b>스와이프 또는 두 번 탭</b>옆 칸 디저트와 자리를 바꿔 가로·세로 3개 이상 맞추세요.</span></div>' +
      '<div class="help-row"><span class="hi"><svg viewBox="0 0 24 24"><use href="#i-jelly"/></svg></span><span class="ht"><b>젤리 · 초콜릿 칸</b>젤리 위에서 터뜨리면 젤리가 한 겹 벗겨져요. 초콜릿은 옆에서 터뜨리면 부서져요.</span></div>' +
      '<div class="help-row"><span class="hi"><svg viewBox="0 0 24 24"><use href="#i-star"/></svg></span><span class="ht"><b>목표를 채우면 클리어</b>이동 횟수 안에 점수·수집·젤리를 모두 끝내세요. 별 3개에 보너스 코인!</span></div>' +
      '</div>' +
      '<div class="special-grid">' +
      '<div class="special-item"><svg viewBox="0 0 100 100"><use href="#d-2"/></svg><div><b>줄무늬 캔디</b>4개 일자 → 줄 전체 제거</div></div>' +
      '<div class="special-item"><svg viewBox="0 0 100 100"><use href="#sp-bomb"/></svg><div><b>봉지 폭탄</b>L·T자 5개 → 3×3 제거</div></div>' +
      '<div class="special-item"><svg viewBox="0 0 100 100"><use href="#d-rb"/></svg><div><b>무지개 마카롱</b>5개 일자 → 한 색 전체 제거</div></div>' +
      '<div class="special-item"><svg viewBox="0 0 24 24"><use href="#i-shuffle"/></svg><div><b>특수 + 특수</b>더 큰 연쇄 폭발!</div></div>' +
      '</div>' +
      '<p class="p-sub" style="margin:12px 0 0">부스터 · 숟가락(블록 제거) · 섞기(보드 재배치) · 이동 +5</p>' +
      '<div class="panel-actions"><button class="p-btn primary" data-act="close">알겠어요</button></div>';
  }

  function pauseHtml() {
    return '<h2>잠시 쉬어가요</h2><p class="p-sub">' +
      (S.state.mode === 'endless' ? '무한 달콤 챌린지' : 'STAGE ' + S.state.stageNo + ' · ' + S.state.title) + '</p>' +
      '<div class="pause-grid">' +
      '<button class="p-btn primary" data-act="resume">계속하기</button>' +
      '<button class="p-btn" data-act="retry">다시 시작</button>' +
      '<div class="toggle-row"><span>효과음</span><button class="switch ' + (Sfx.muted ? '' : 'on') + '" data-act="sound" aria-label="효과음 켜기/끄기"></button></div>' +
      '<button class="p-btn" data-act="help">놀이 방법</button>' +
      '<button class="p-btn" data-act="map">스테이지 목록</button>' +
      '</div><button class="p-close" data-act="home">홈으로</button>';
  }

  /* --------------------------------------------------------------- 토스트 */
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(S.toastTimer);
    S.toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2100);
  }

  /* --------------------------------------------------------------- 바인딩 */
  function bind() {
    $('btn-play').addEventListener('click', function () {
      Sfx.ensure();
      startStage(Math.min(30, S.save.unlocked));
    });
    $('btn-endless').addEventListener('click', function () { Sfx.ensure(); startEndless(); });
    $('btn-help').addEventListener('click', function () { openPanel(helpHtml()); });
    $('btn-map-back').addEventListener('click', function () { show('home'); renderHome(); });
    $('btn-pause').addEventListener('click', function () {
      if (S.busy || !S.state) return;
      openPanel(pauseHtml());
    });

    $('btn-sound').addEventListener('click', function () {
      Sfx.muted = !Sfx.muted;
      S.save.muted = Sfx.muted;
      persist();
      document.body.classList.toggle('is-muted', Sfx.muted);
      if (!Sfx.muted) Sfx.coin();
      toast(Sfx.muted ? '효과음을 껐어요' : '효과음을 켰어요');
    });

    document.querySelectorAll('.booster').forEach(function (btn) {
      btn.addEventListener('click', function () { boosterClick(btn.dataset.b, btn); });
    });

    var board = $('board');
    board.addEventListener('pointerdown', function (e) {
      if (S.screen !== 'play' || !S.state) return;
      Sfx.ensure();
      if (S.busy || S.state.status !== 'play') return;
      var cell = cellFromEvent(e);
      if (!cell) return;
      if (S.aiming) { useSpoon(cell); return; }
      S.downCell = cell;
      e.preventDefault();
    });
    board.addEventListener('pointerup', function (e) {
      if (S.screen !== 'play' || !S.state || S.busy || S.aiming) return;
      if (!S.downCell) return;
      var down = S.downCell;
      S.downCell = null;
      var cell = cellFromEvent(e);
      if (!cell) return;
      if (cell[0] === down[0] && cell[1] === down[1]) { tapCell(down); return; }
      if (C.adjacent(down, cell)) { clearHint(); trySwap(down, cell); }
      else { tapCell(cell); }
    });
    board.addEventListener('pointercancel', function () { S.downCell = null; });
    board.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    $('panel').addEventListener('click', function (e) {
      if (e.target === $('panel') && !S.panelLock) { closePanel(); }
    });
    $('panel-card').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-act]');
      if (!btn) return;
      var act = btn.dataset.act;
      if (act === 'close' || act === 'resume') { closePanel(); return; }
      if (act === 'help') { openPanel(helpHtml()); return; }
      if (act === 'sound') {
        Sfx.muted = !Sfx.muted;
        S.save.muted = Sfx.muted;
        persist();
        document.body.classList.toggle('is-muted', Sfx.muted);
        btn.classList.toggle('on', !Sfx.muted);
        return;
      }
      if (act === 'next') { var n = S.state.stageNo + 1; closePanel(); startStage(n); return; }
      if (act === 'retry') { closePanel(); startStage(S.state.stageNo); return; }
      if (act === 'endless') { closePanel(); startEndless(); return; }
      if (act === 'map') { closePanel(); renderMap(); show('map'); return; }
      if (act === 'home') { closePanel(); show('home'); renderHome(); return; }
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) clearHint();
    });
  }

  /* --------------------------------------------------------------- 초기화 */
  function init() {
    S.save = loadSave();
    Sfx.muted = S.save.muted;
    document.body.classList.toggle('is-muted', Sfx.muted);
    renderHome();
    renderMap();
    bind();
  }

  /* --------------------------------------------------------------- 검증용 노출 */
  window.SWEET_TEST = {
    core: C,
    game: S,
    get state() { return S.state; },
    screen: function () { return S.screen; },
    busy: function () { return S.busy; },
    saveState: function () { return JSON.parse(JSON.stringify(S.save)); },
    setSave: function (mut) {
      Object.assign(S.save, mut);
      persist();
      renderHome(); renderMap(); renderCoins();
    },
    startStage: startStage,
    startEndless: startEndless,
    backHome: function () { closePanel(); show('home'); renderHome(); },
    reset: function () {
      localStorage.removeItem(SAVE_KEY);
      S.save = defaultSave();
      persist();
      renderHome(); renderMap(); renderCoins();
    },
    openHelp: function () { openPanel(helpHtml()); },
    openPause: function () { openPanel(pauseHtml()); },
    closePanel: closePanel,
    booster: boosterClick,
    applyMove: function (a, b) { return C.applyMove(S.state, a, b); },
    hint: function () { return C.findHint(S.state); },
    showHintNow: function () {
      clearHint();
      var pair = C.findHint(S.state);
      if (!pair) return null;
      S.hintPair = pair;
      [pair.a, pair.b].forEach(function (p) {
        var t = S.state.board[p[0]][p[1]];
        var el = t ? S.tileEls.get(t.id) : null;
        if (el) el.classList.add('is-hint');
      });
      return pair;
    },
    cellCenter: function (r, c) {
      var rect = $('board').getBoundingClientRect();
      return { x: rect.left + (c + 0.5) * rect.width / N, y: rect.top + (r + 0.5) * rect.height / N };
    },
    boardRect: function () {
      var rect = $('board').getBoundingClientRect();
      return { x: rect.x, y: rect.y, w: rect.width, h: rect.height, right: rect.right, bottom: rect.bottom };
    },
    layout: function () {
      function box(el) {
        if (!el) return null;
        var b = el.getBoundingClientRect();
        return { x: b.x, y: b.y, w: b.width, h: b.height, right: b.right, bottom: b.bottom };
      }
      var tiles = [];
      document.querySelectorAll('#tile-layer .tile').forEach(function (el) {
        var b = el.getBoundingClientRect();
        tiles.push({ x: b.x, y: b.y, w: b.width, h: b.height, right: b.right, bottom: b.bottom });
      });
      return {
        vw: window.innerWidth, vh: window.innerHeight,
        hud: box(document.querySelector('.hud')),
        sub: box(document.querySelector('.play-sub')),
        board: box($('board')),
        boosters: box(document.querySelector('.boosters')),
        goals: Array.prototype.map.call(document.querySelectorAll('.goal'), box),
        tiles: tiles,
        boosterBtns: Array.prototype.map.call(document.querySelectorAll('.booster'), box),
        app: box($('app')),
        tileCount: tiles.length,
        moves: $('moves-left').textContent,
        score: $('score-label').textContent,
        panelOpen: !$('panel').hidden,
        screen: S.screen,
        state: S.state ? {
          moves: S.state.moves, score: S.state.score, status: S.state.status,
          jellyLeft: S.state.jellyLeft, jellyTotal: S.state.jellyTotal
        } : null
      };
    },
    frameTiles: function () {
      var out = [];
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          var t = S.state.board[r][c];
          out.push(t ? { r: r, c: c, color: t.color, sp: t.sp, id: t.id } : { r: r, c: c, empty: true });
        }
      }
      return out;
    },
    sleep: function (ms) { return new Promise(function (res) { setTimeout(res, ms); }); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
