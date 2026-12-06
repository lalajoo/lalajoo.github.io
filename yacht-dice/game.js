/* ==========================================================================
   요트 다이스 · YACHT DICE — 화면·입력·소리·저장 (UI)
   core.js 의 순수 규칙 위에 그리기만 얹는다.
   ========================================================================== */
(function () {
  'use strict';

  var C = YACHT_CORE;
  var T = C.T;
  var $ = function (id) { return document.getElementById(id); };
  var DIFF_KO = { easy: '쉬움', normal: '보통', hard: '어려움' };

  var G = null;
  var SAVE = loadSave();
  var busy = false;
  var animToken = 0;
  var settled = false;
  var screenName = 'home';
  var cellEls = {};
  var dieEls = [];
  var SPEED = 1;
  var gameToken = 0;

  function delay(ms) { return Math.round(ms / SPEED); }

  /* ------------------------------------------------------------------ 소리 */
  var Snd = (function () {
    var ctx = null, master = null, noiseBuf = null, muted = false;

    function ac() {
      if (ctx) return ctx;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
      return ctx;
    }
    function ready() {
      var a = ac();
      if (!a) return null;
      if (a.state === 'suspended') { try { a.resume(); } catch (e) {} }
      return a;
    }
    function tone(freq, dur, type, gain, at) {
      if (muted) return;
      var a = ready(); if (!a) return;
      var o = a.createOscillator(), g = a.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      var t0 = a.currentTime + (at || 0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain || 0.1, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.03);
    }
    function noise(dur, gain, freq, at) {
      if (muted) return;
      var a = ready(); if (!a) return;
      if (!noiseBuf) {
        noiseBuf = a.createBuffer(1, Math.floor(a.sampleRate * 0.4), a.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      var src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      src.buffer = noiseBuf;
      f.type = 'bandpass'; f.frequency.value = freq || 1600; f.Q.value = 0.9;
      var t0 = a.currentTime + (at || 0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain || 0.08, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.02);
    }
    return {
      unlock: function () { ready(); },
      setMuted: function (m) { muted = !!m; },
      isMuted: function () { return muted; },
      roll: function () {
        if (muted) return;
        for (var i = 0; i < 7; i++) noise(0.05, 0.075, 1500 + Math.random() * 2400, i * 0.042 + Math.random() * 0.012);
        tone(110, 0.15, 'sine', 0.08, 0.01);
      },
      keep: function () { tone(780, 0.045, 'square', 0.04); tone(1180, 0.04, 'square', 0.026, 0.018); },
      score: function (p) {
        var base = p >= 25 ? 392 : 330;
        tone(base, 0.11, 'triangle', 0.07);
        tone(base * 1.5, 0.14, 'triangle', 0.055, 0.07);
      },
      nudge: function () { tone(190, 0.09, 'sine', 0.06); },
      bonus: function () {
        [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.16, 'triangle', 0.06, i * 0.075); });
      },
      fanfare: function () {
        [523, 659, 784, 1047, 1319, 1568].forEach(function (f, i) { tone(f, 0.2, 'triangle', 0.07, i * 0.085); });
        noise(0.25, 0.05, 2600, 0.1);
      },
      chime: function () {
        [659, 880, 1175].forEach(function (f, i) { tone(f, 0.14, 'sine', 0.05, i * 0.06); });
      },
      win: function () {
        [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.2, 'triangle', 0.07, i * 0.11); });
      },
      lose: function () {
        [392, 330, 262].forEach(function (f, i) { tone(f, 0.22, 'sine', 0.06, i * 0.12); });
      }
    };
  })();

  /* ------------------------------------------------------------------ 저장 */
  function loadSave() {
    try {
      return C.normalizeSave(JSON.parse(localStorage.getItem(C.T.saveKey)));
    } catch (e) {
      return C.newSave();
    }
  }
  function persist() {
    try { localStorage.setItem(C.T.saveKey, JSON.stringify(SAVE)); } catch (e) {}
  }
  function applyMute() {
    Snd.setMuted(SAVE.muted);
    ['btn-sound-home', 'btn-sound-play'].forEach(function (id) {
      var b = $(id);
      if (!b) return;
      b.classList.toggle('is-muted', SAVE.muted);
      b.setAttribute('aria-pressed', SAVE.muted ? 'true' : 'false');
    });
  }
  function toggleMute() {
    SAVE.muted = !SAVE.muted;
    persist(); applyMute();
    if (!SAVE.muted) { Snd.unlock(); Snd.keep(); }
    renderAll();
  }

  /* --------------------------------------------------------------- 화면 전환 */
  function showScreen(name) {
    screenName = name;
    ['home', 'diff', 'stats', 'howto', 'game'].forEach(function (k) {
      var el = $('screen-' + k);
      if (el) el.classList.toggle('is-on', k === name);
    });
  }

  function goHome() {
    G = null; busy = false; settled = false;
    $('overlay').hidden = true;
    renderHome();
    showScreen('home');
  }

  /* ---------------------------------------------------------------- 주사위 그림 */
  var PIPS = { 0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

  function paint(el, v) {
    var pips = el.querySelectorAll('.pip');
    var on = PIPS[v] || [];
    for (var i = 0; i < 9; i++) pips[i].classList.toggle('on', on.indexOf(i) >= 0);
    el.dataset.value = v;
  }

  function buildDice() {
    var host = $('dice');
    host.innerHTML = '';
    dieEls = [];
    for (var i = 0; i < 5; i++) {
      (function (idx) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'die is-empty';
        b.id = 'die-' + idx;
        b.dataset.i = idx;
        b.setAttribute('aria-label', '주사위 ' + (idx + 1));
        var face = document.createElement('span');
        face.className = 'die__face';
        for (var k = 0; k < 9; k++) {
          var p = document.createElement('i');
          p.className = 'pip';
          face.appendChild(p);
        }
        var tag = document.createElement('span');
        tag.className = 'die__tag';
        tag.textContent = 'KEEP';
        b.appendChild(tag);
        b.appendChild(face);
        b.addEventListener('click', function () { doKeep(idx); });
        host.appendChild(b);
        dieEls.push(b);
      })(i);
    }
  }

  function buildHero() {
    var host = $('hero-dice');
    if (!host) return;
    host.innerHTML = '';
    [5, 5, 5, 2, 2].forEach(function (v) {
      var d = document.createElement('span');
      d.className = 'die';
      var face = document.createElement('span');
      face.className = 'die__face';
      for (var k = 0; k < 9; k++) {
        var p = document.createElement('i');
        p.className = 'pip';
        face.appendChild(p);
      }
      d.appendChild(face);
      host.appendChild(d);
      paint(d, v);
    });
  }

  function renderDice(values, keeps) {
    values = values || (G ? G.dice : [0, 0, 0, 0, 0]);
    keeps = keeps || (G ? G.keep : [false, false, false, false, false]);
    for (var i = 0; i < 5; i++) {
      var el = dieEls[i];
      if (!el) continue;
      var v = values[i] || 0;
      paint(el, v);
      el.classList.toggle('is-empty', v === 0);
      el.classList.toggle('is-kept', v > 0 && !!keeps[i]);
      var locked = busy || !G || G.done || G.turn !== 1 || G.rolls < 1 || G.rolls >= 3;
      el.disabled = locked;
      el.setAttribute('aria-pressed', v > 0 && keeps[i] ? 'true' : 'false');
      el.setAttribute('aria-label', '주사위 ' + (i + 1) + (v ? ' 눈 ' + v : '') + (v > 0 && keeps[i] ? ' 잠김' : ''));
    }
  }

  function animateRoll() {
    var token = ++animToken;
    dieEls.forEach(function (el) { el.classList.add('is-rolling'); });
    Snd.roll();
    var ticks = 0;
    var iv = setInterval(function () {
      if (token !== animToken) { clearInterval(iv); return; }
      ticks += 1;
      for (var i = 0; i < dieEls.length; i++) {
        if (G && G.keep[i]) continue;
        paint(dieEls[i], 1 + Math.floor(Math.random() * 6));
        dieEls[i].classList.remove('is-empty');
      }
      if (ticks >= 6) {
        clearInterval(iv);
        dieEls.forEach(function (el) { el.classList.remove('is-rolling'); });
        renderDice();
      }
    }, 52);
  }

  /* ----------------------------------------------------------------- 점수표 */
  function buildSheet() {
    cellEls = {};
    $('col-upper').innerHTML = '';
    $('col-lower').innerHTML = '';
    T.cats.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cell' + (G.mode === 'battle' ? ' cell--battle' : '');
      b.dataset.cat = c.key;
      b.innerHTML = '<span class="cell__label"><b>' + c.name + '</b><em>' + c.en + '</em></span>'
        + '<span class="cell__score">·</span>'
        + (G.mode === 'battle' ? '<span class="cell__ai">·</span>' : '');
      b.addEventListener('click', function () { doCommit(c.key); });
      (c.col === 'up' ? $('col-upper') : $('col-lower')).appendChild(b);
      cellEls[c.key] = b;
    });
    $('sheet').classList.toggle('is-locked', false);
  }

  function renderSheet() {
    if (!G) return;
    var me = G.players[0];
    var ai = G.players[1];
    var pv = (G.turn === 1 && G.rolls > 0 && !G.done) ? C.previewMap(G) : null;
    var best = pv ? C.bestPreview(G) : null;
    var battle = G.mode === 'battle';

    T.cats.forEach(function (c) {
      var el = cellEls[c.key];
      if (!el) return;
      var mine = me.scores[c.key];
      var prev = pv ? pv[c.key] : null;
      var scoreEl = el.querySelector('.cell__score');
      var aiEl = el.querySelector('.cell__ai');
      el.classList.toggle('is-taken', mine != null);
      el.classList.toggle('is-preview', mine == null && prev != null);
      el.classList.toggle('is-best', mine == null && prev != null && c.key === best && prev > 0);
      if (mine != null) scoreEl.textContent = mine;
      else if (prev != null) scoreEl.textContent = prev;
      else scoreEl.textContent = '–';
      scoreEl.classList.toggle('is-zero', mine == null && prev === 0);
      if (battle && aiEl) {
        var aiv = ai.scores[c.key];
        aiEl.textContent = aiv == null ? '' : aiv;
      }
      el.disabled = !(G.turn === 1 && !busy && !G.done && G.rolls > 0 && mine == null);
    });

    var bh = $('best-hint');
    if (best && G.turn === 1 && !busy && !G.done) {
      var binfo = C.catInfo(best);
      $('best-name').textContent = binfo ? binfo.name : '';
      $('best-score').textContent = pv[best] + '점';
      bh.hidden = false;
    } else {
      bh.hidden = true;
    }

    var up = C.upperTotal(me);
    $('upper-progress').textContent = up + ' / ' + T.bonusThreshold;    $('bonus-row').classList.toggle('is-on', up >= T.bonusThreshold);
    $('bonus-val').textContent = up >= T.bonusThreshold ? '+35 획득' : '+35';
    $('total-val').textContent = C.totalOf(me);
    $('sheet').classList.toggle('is-locked', busy || G.turn !== 1 || G.done);
  }

  function renderHud() {
    if (!G) return;
    var me = G.players[0];
    var ai = G.players[1];
    var info = C.AI[G.difficulty];
    $('hud-mode').textContent = G.mode === 'battle'
      ? 'AI 대전 · ' + info.face + ' ' + info.name
      : '솔로 도전';
    $('hud-round').textContent = '라운드 ' + Math.min(G.round, T.rounds) + ' / ' + T.rounds;
    $('hud-rolls').textContent = G.done
      ? '완료'
      : (G.turn === 2 ? info.name + ' 차례' : (G.rolls >= 3 ? '칸 선택' : '굴리기 ' + (T.maxRolls - G.rolls) + '회'));
    $('hud-score').textContent = C.totalOf(me);
    var aiBox = $('hud-ai');
    aiBox.hidden = G.mode !== 'battle';
    if (G.mode === 'battle') {
      $('ai-face').textContent = info.face;
      $('ai-score').textContent = C.totalOf(ai);
    }
    var left = T.maxRolls - G.rolls;
    $('roll-count').textContent = Math.max(0, left);
    var label = '굴리기';
    if (G.done) label = '완료';
    else if (G.turn === 2) label = '상대 차례';
    else if (G.rolls >= T.maxRolls) label = '칸 선택';
    else if (G.rolls > 0) label = '한 번 더';
    $('roll-label').textContent = label;
    $('btn-roll').disabled = busy || G.done || G.turn !== 1 || G.rolls >= T.maxRolls;
    var pips = $('roll-pips').children;
    for (var i = 0; i < pips.length; i++) pips[i].classList.toggle('on', i < G.rolls);
  }

  function hintLine(text) {
    if (!G) return;
    if (text) { $('hint-line').textContent = text; return; }
    if (G.done) { $('hint-line').textContent = '12라운드 완료!'; return; }
    if (G.turn === 2) { $('hint-line').textContent = C.AI[G.difficulty].name + '가 굴리는 중…'; return; }
    if (G.rolls === 0) { $('hint-line').textContent = '굴리기 버튼을 눌러 시작하세요'; return; }
    if (G.rolls >= T.maxRolls) { $('hint-line').textContent = '세 번 굴렸어요 · 점수표에서 기록할 칸을 고르세요'; return; }
    $('hint-line').textContent = '주사위를 탭해 잠그고, 남은 주사위만 다시 굴리세요';
  }

  function renderAll() {
    if (!G) return;
    renderHud();
    renderDice();
    renderSheet();
    hintLine();
  }

  /* ------------------------------------------------------------------ 배너 */
  function showBanner(hand, who) {
    var info = C.HANDS[hand];
    if (!info) return;
    var el = $('banner');
    el.querySelector('b').textContent = (who === 'ai' ? C.AI[G.difficulty].name + ' ' : '') + info.title;
    el.querySelector('span').textContent = info.sub;
    el.classList.remove('is-on');
    void el.offsetWidth;
    el.classList.add('is-on');
  }

  function maybeHand(dice, who) {
    var hand = C.handOf(dice);
    if (hand === 'none') return;
    showBanner(hand, who);
    if (hand === 'yacht') Snd.fanfare();
    else Snd.chime();
  }

  /* ------------------------------------------------------------------ 홈/기록 */
  function renderHome() {
    var best = SAVE.best || 0;
    $('home-best').textContent = best;
    var g = best > 0 ? C.gradeOf(best) : null;
    var chip = $('home-grade');
    chip.textContent = g ? g.grade : '?';
    chip.dataset.grade = g ? g.grade : 'C';
    $('home-best-note').textContent = best > 0
      ? (g ? g.label : '') + ' · 최고 기록을 세웠어요'
      : '아직 기록이 없어요 · 첫 항해를 시작해 보세요';
    var info = C.AI[SAVE.lastDiff] || C.AI.normal;
    $('battle-sub').textContent = info.name + ' · ' + DIFF_KO[SAVE.lastDiff];
    $('home-games').textContent = SAVE.games;
    $('home-yachts').textContent = SAVE.yachts;
    $('home-winrate').textContent = C.winRate(SAVE) + '%';
  }

  function renderDiff() {
    var host = $('diff-list');
    host.innerHTML = ['easy', 'normal', 'hard'].map(function (k) {
      var a = C.AI[k], b = SAVE.battles[k], n = b.w + b.l + b.d;
      var rec = n ? (b.w + '승 ' + b.l + '패' + (b.d ? ' ' + b.d + '무' : '')) : '첫 대전';
      return '<button type="button" class="diff-card' + (k === SAVE.lastDiff ? ' is-last' : '') + '" data-diff="' + k + '">'
        + '<span class="diff-card__face" aria-hidden="true">' + a.face + '</span>'
        + '<span class="diff-card__body"><b>' + a.name + ' · ' + DIFF_KO[k] + '</b><em>' + a.desc + '</em></span>'
        + '<span class="diff-card__rec">' + rec + '</span></button>';
    }).join('');
    [].forEach.call(host.querySelectorAll('.diff-card'), function (el) {
      el.addEventListener('click', function () {
        Snd.unlock(); Snd.keep();
        startGame('battle', el.dataset.diff);
      });
    });
  }

  function renderStats() {
    $('stats-best').textContent = SAVE.best || 0;
    $('stats-grade').textContent = SAVE.best > 0
      ? '등급 ' + C.gradeOf(SAVE.best).grade + ' · ' + C.gradeOf(SAVE.best).label
      : '등급 —';
    $('stats-games').textContent = SAVE.games;
    $('stats-rounds').textContent = SAVE.rounds;
    $('stats-yachts').textContent = SAVE.yachts;
    $('stats-straights').textContent = SAVE.straights;
    $('battle-table').innerHTML = ['easy', 'normal', 'hard'].map(function (k) {
      var a = C.AI[k], b = SAVE.battles[k], n = b.w + b.l + b.d;
      var rate = n ? Math.round(b.w / n * 100) + '%' : '—';
      return '<div class="battle-row"><b>' + a.face + ' ' + a.name + ' <small>' + DIFF_KO[k] + '</small></b>'
        + '<span class="rec rec--w">' + b.w + '승</span>'
        + '<span class="rec rec--l">' + b.l + '패</span>'
        + '<span class="rec">' + rate + '</span></div>';
    }).join('');
  }

  /* ---------------------------------------------------------------- 게임 시작 */
  function startGame(mode, diff, seed) {
    Snd.unlock();
    G = C.newGame({
      mode: mode,
      difficulty: diff || SAVE.lastDiff,
      seed: seed == null ? ((Math.random() * 4294967295) >>> 0) : seed
    });
    gameToken += 1;
    busy = false; settled = false;
    $('overlay').hidden = true;
    $('banner').classList.remove('is-on');
    buildSheet();
    buildDice();
    renderRollPips();
    showScreen('game');
    renderAll();
    persist();
    return G;
  }

  function renderRollPips() {
    var host = $('roll-pips');
    if (!host.children.length) {
      for (var i = 0; i < T.maxRolls; i++) host.appendChild(document.createElement('i'));
    }
  }

  /* ------------------------------------------------------------------ 입력 */
  function doRoll() {
    if (!G || busy || G.done || G.turn !== 1) return;
    var r = C.roll(G);
    if (r !== 'rolled') { hintLine('세 번 굴렸어요 · 점수표에서 칸을 고르세요'); Snd.nudge(); return; }
    animateRoll();
    renderHud(); renderSheet(); hintLine();
    var dice = G.dice.slice(0);
    var tok = gameToken;
    setTimeout(function () { if (tok === gameToken && G && !G.done) maybeHand(dice, 'me'); }, delay(240));
  }

  function doKeep(i) {
    if (!G || busy || G.done || G.turn !== 1) return;
    var r = C.toggleKeep(G, i);
    if (r === 'noroll') { hintLine('먼저 굴리기 버튼을 누르세요'); Snd.nudge(); return; }
    if (r === 'last') { hintLine('세 번 굴렸어요 · 이제 칸을 고르면 기록됩니다'); Snd.nudge(); return; }
    Snd.keep();
    renderDice(); hintLine();
  }

  function doCommit(cat) {
    if (!G || busy || G.done || G.turn !== 1) return;
    if (G.rolls < 1) { hintLine('먼저 주사위를 굴리세요'); Snd.nudge(); return; }
    var me = G.players[0];
    if (me.scores[cat] != null) return;
    var res = C.commit(G, cat);
    if (!res.ok) return;
    Snd.score(res.score);
    if (res.bonus) setTimeout(function () { Snd.bonus(); }, delay(240));
    var el = cellEls[cat];
    if (el) { el.classList.remove('is-hit'); void el.offsetWidth; el.classList.add('is-hit'); }

    busy = true;
    renderAll();
    var tok = gameToken;
    if (G.done) {
      setTimeout(function () { if (tok !== gameToken) return; busy = false; showResult(); }, delay(620));
      return;
    }
    if (G.mode === 'battle' && G.turn === 2) {
      hintLine(C.AI[G.difficulty].name + ' 차례…');
      setTimeout(function () { if (tok !== gameToken) return; busy = false; runAI(); }, delay(520));
    } else {
      busy = false;
      renderAll();
    }
  }

  /* ---------------------------------------------------------------- AI 턴 연출 */
  function runAI() {
    if (!G || G.mode !== 'battle' || G.turn !== 2 || G.done) return;
    busy = true;
    renderAll();
    var rec = C.aiTurn(G);
    var i = 0;
    function step() {
      if (!G) return;
      if (i < rec.rolls.length) {
        var vals = rec.rolls[i];
        var keeps = i > 0 ? rec.keeps[i - 1] : [false, false, false, false, false];
        renderDice(vals, keeps);
        Snd.roll();
        if (i > 0) maybeHand(vals, 'ai');
        i += 1;
        setTimeout(step, delay(640));
        return;
      }
      Snd.score(rec.score);
      if (rec.bonus) setTimeout(function () { Snd.bonus(); }, delay(240));
      var el = cellEls[rec.cat];
      if (el) { el.classList.remove('is-hit'); void el.offsetWidth; el.classList.add('is-hit'); }
      busy = false;
      renderAll();
      if (G.done) setTimeout(function () { if (G) showResult(); }, delay(760));
    }
    step();
  }

  /* ------------------------------------------------------------------ 결과 */
  function dialog(badge, title, sub, body, actions) {
    var b = $('dlg-badge');
    b.textContent = badge.text || '';
    b.dataset.kind = badge.kind || '';
    b.dataset.grade = badge.grade || '';
    $('dlg-title').textContent = title;
    $('dlg-sub').textContent = sub;
    $('dlg-body').innerHTML = body;
    $('dlg-actions').innerHTML = actions;
    $('overlay').hidden = false;
  }

  function showResult() {
    if (!G || settled) return;
    settled = true;
    if (G.mode === 'solo') {
      var out = C.settleSolo(SAVE, G);
      persist(); renderHome();
      var g = C.gradeOf(out.total);
      var body = '<div class="big-total">' + out.total + '<small>점</small></div>'
        + '<div class="dlg-row"><span>위쪽 합계</span><b>' + C.upperTotal(G.players[0]) + ' / 63</b></div>'
        + '<div class="dlg-row' + (C.bonusOf(G.players[0]) ? ' is-gold' : '') + '"><span>보너스</span><b>'
        + (C.bonusOf(G.players[0]) ? '+35 획득' : '아쉽게 미달') + '</b></div>'
        + '<div class="dlg-row"><span>아래쪽 합계</span><b>' + C.lowerTotal(G.players[0]) + '</b></div>'
        + '<div class="dlg-row"><span>요트</span><b>' + G.players[0].yachts + '회</b></div>'
        + (out.best
          ? '<p class="dlg-note"><b>최고 점수 갱신!</b> 이전 기록 ' + out.prevBest + '점을 넘었어요.</p>'
          : '<p class="dlg-note">최고 기록 ' + SAVE.best + '점 · ' + C.gradeOf(SAVE.best).label + '</p>');
      dialog({ text: out.grade, grade: out.grade }, '12라운드 완료', g.label, body,
        '<button class="btn btn--primary" data-act="again">다시 도전</button>'
        + '<button class="btn btn--ghost" data-act="home">홈으로</button>');
      Snd.win();
      return;
    }

    var res = C.settleBattle(SAVE, G);
    persist(); renderHome();
    var title = res.win ? '승리!' : (res.draw ? '무승부' : '아쉬운 패배');
    var info = C.AI[G.difficulty];
    var badge = { text: res.win ? '🏆' : (res.draw ? '🤝' : '🎲'), kind: res.win ? 'win' : (res.draw ? 'draw' : 'lose') };
    var body2 = '<div class="vs-total">'
      + '<div class="me"><b>' + res.my + '</b><span>나</span></div>'
      + '<div class="colon">:</div>'
      + '<div class="ai"><b>' + res.ai + '</b><span>' + info.face + ' ' + info.name + '</span></div></div>'
      + '<div class="dlg-row"><span>내 위쪽 / 아래쪽</span><b>' + C.upperTotal(G.players[0]) + ' / ' + C.lowerTotal(G.players[0]) + '</b></div>'
      + '<div class="dlg-row"><span>내 요트</span><b>' + G.players[0].yachts + '회</b></div>'
      + '<p class="dlg-note">' + (res.win ? '한 수 위였어요!' : (res.draw ? '막상막하 승부였어요.' : '다음 판엔 이길 수 있어요.')) + '</p>';
    dialog(badge, title, info.name + '와의 12라운드 승부', body2,
      '<button class="btn btn--primary" data-act="again">한 판 더</button>'
      + '<button class="btn btn--ghost" data-act="home">홈으로</button>');
    if (res.win) Snd.win(); else if (res.lose) Snd.lose();
  }

  function askQuit() {
    if (!G || G.done) return;
    dialog({ text: '🚪', kind: 'quit' }, '잠시 쉴까요?', '이번 판 기록은 저장되지 않아요.',
      '<p class="dlg-note">진행 중인 12라운드는 사라지고, 최고 점수·전적만 남습니다.</p>',
      '<button class="btn btn--primary" data-act="resume">계속하기</button>'
      + '<button class="btn btn--ghost" data-act="leave">그만두기</button>');
  }

  /* --------------------------------------------------------------- 이벤트 연결 */
  function bind() {
    $('btn-solo').addEventListener('click', function () { startGame('solo'); });
    $('btn-battle').addEventListener('click', function () { Snd.unlock(); renderDiff(); showScreen('diff'); });
    $('btn-stats').addEventListener('click', function () { renderStats(); showScreen('stats'); });
    $('btn-howto').addEventListener('click', function () { showScreen('howto'); });
    $('btn-diff-back').addEventListener('click', function () { showScreen('home'); });
    $('btn-stats-back').addEventListener('click', function () { showScreen('home'); });
    $('btn-howto-back').addEventListener('click', function () { showScreen('home'); });
    $('btn-sound-home').addEventListener('click', toggleMute);
    $('btn-sound-play').addEventListener('click', toggleMute);
    $('btn-roll').addEventListener('click', doRoll);
    $('btn-quit').addEventListener('click', askQuit);

    $('dlg-actions').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var act = b.dataset.act;
      if (act === 'again') { startGame(G.mode, G.difficulty); return; }
      if (act === 'home') { goHome(); return; }
      if (act === 'resume') { $('overlay').hidden = true; return; }
      if (act === 'leave') { goHome(); return; }
    });

    document.addEventListener('pointerdown', function () { Snd.unlock(); }, { once: true });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && screenName === 'diff') showScreen('home');
      if (e.key === ' ' && screenName === 'game' && !busy) { e.preventDefault(); doRoll(); }
    });
  }

  /* ------------------------------------------------------------------ 검증 훅 */
  function snapshotUI() {
    return {
      core: G ? C.snapshot(G) : null,
      screen: screenName,
      busy: busy,
      cells: document.querySelectorAll('.cell').length,
      kept: document.querySelectorAll('.die.is-kept').length,
      previews: document.querySelectorAll('.cell.is-preview').length,
      bestCells: document.querySelectorAll('.cell.is-best').length,
      taken: document.querySelectorAll('.cell.is-taken').length,
      rollLabel: $('roll-label').textContent,
      rollDisabled: $('btn-roll').disabled,
      hudScore: $('hud-score').textContent,
      hudRound: $('hud-round').textContent,
      upper: $('upper-progress').textContent,
      total: $('total-val').textContent,
      diceValues: dieEls.map(function (el) { return Number(el.dataset.value || 0); }),
      overlay: !$('overlay').hidden,
      dialogTitle: $('dlg-title').textContent,
      dialogText: $('dlg-body').textContent
    };
  }

  window.YACHT_TEST = {
    start: function (mode, diff, seed) { startGame(mode || 'solo', diff || 'normal', seed); return snapshotUI(); },
    roll: doRoll,
    keep: doKeep,
    commit: doCommit,
    aiNow: function () {
      if (!G || G.mode !== 'battle') return null;
      busy = false;
      var rec = C.aiTurn(G);
      busy = false;
      renderAll();
      if (G.done) showResult();
      return rec;
    },
    autoPlay: function () {
      if (!G) return null;
      var guard = 0;
      while (!G.done && guard < 40) {
        guard += 1;
        if (G.turn === 1) C.autoTurn(G); else C.aiTurn(G);
      }
      busy = false;
      renderAll();
      if (G.done) showResult();
      return snapshotUI();
    },
    snap: snapshotUI,
    previews: function () { return G ? C.previewMap(G) : null; },
    best: function () { return G ? C.bestPreview(G) : null; },
    save: function () { return SAVE; },
    muted: function () { return SAVE.muted; },
    speed: function (v) { SPEED = Math.max(1, v || 1); },
    setDice: function (vals) {
      if (!G) return null;
      G.dice = vals.slice(0, 5);
      if (G.rolls < 1) G.rolls = 1;
      G.phase = 'rolled';
      renderAll();
      return snapshotUI();
    },
    handBanner: function (dice) {
      var d = dice || (G && G.dice);
      var h = C.handOf(d);
      if (h !== 'none') maybeHand(d, 'me');
      return C.HANDS[h] ? C.HANDS[h].title : '';
    },
    runScript: function (cfg) { return C.runScript(cfg); },
    soloAuto: function (seed) {
      var g = C.newGame({ mode: 'solo', seed: seed }), guard = 0;
      while (!g.done && guard < 40) { guard += 1; C.autoTurn(g); }
      var p = g.players[0];
      return { done: g.done, round: g.round, total: C.totalOf(p), upper: C.upperTotal(p), scores: p.scores, grade: C.gradeOf(C.totalOf(p)).grade };
    },
    battleAuto: function (seed, diff) {
      var g = C.newGame({ mode: 'battle', difficulty: diff || 'normal', seed: seed }), guard = 0;
      while (!g.done && guard < 60) {
        guard += 1;
        if (g.turn === 1) C.autoTurn(g); else C.aiTurn(g);
      }
      return { done: g.done, round: g.round, my: C.totalOf(g.players[0]), ai: C.totalOf(g.players[1]), winner: g.winner };
    },
    scoreDice: function (cat, dice) { return C.scoreCategory(cat, dice); },
    hand: function (dice) { return C.handOf(dice); },
    grade: function (s) { return C.gradeOf(s); },
    layout: function () {
      function r(el) { var b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; }
      var dice = [].map.call(document.querySelectorAll('#dice .die'), r);
      var cells = [].map.call(document.querySelectorAll('.cell'), r);
      return {
        vw: innerWidth, vh: innerHeight,
        scrollW: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
        scrollH: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight),
        hud: r(document.querySelector('#screen-game .hud')),
        tray: r(document.querySelector('.tray')),
        sheet: r($('sheet')),
        dice: dice, cells: cells
      };
    },
    homeLayout: function () {
      function r(el) { var b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; }
      var q = function (sel) { var el = document.querySelector(sel); return el ? r(el) : null; };
      return {
        vw: innerWidth, vh: innerHeight,
        scrollW: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
        scrollH: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight),
        home: q('.home'), brand: q('.brand'), hero: q('.hero-tray'), record: q('.home__record'),
        actions: q('.home__actions'), nav: q('.home__nav'), stats: q('.home__stats')
      };
    }
  };

  /* ------------------------------------------------------------------ 시작 */
  function init() {
    buildHero();
    buildDice();
    renderRollPips();
    bind();
    applyMute();
    renderHome();
    renderDiff();
    renderStats();
    showScreen('home');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
