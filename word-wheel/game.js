/* 🔤 단어 휠 크로스 — 화면 · 입력(드래그/탭) · 사운드 · 저장
   ========================================================================
   - core.js 의 규칙 엔진을 그린다.
   - 글자 휠: 한 붓 그리기(스와이프) 또는 차례로 눌러 제출.
   - Web Audio 종이/타일 소리, localStorage 진행 저장.
   ======================================================================== */
(function () {
  'use strict';

  const Core = WheelCore;
  const SAVE_KEY = 'wordwheel.v1';
  const $ = function (id) { return document.getElementById(id); };
  const SVGNS = 'http://www.w3.org/2000/svg';

  /* ------------------------------------------------------------- 저장 */
  function defaultSave() {
    return { coins: 0, cleared: {}, found: {}, words: {}, mute: false, last: 0, daily: {} };
  }
  function loadSave() {
    const base = defaultSave();
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return base;
      const d = JSON.parse(raw);
      return Object.assign(base, d || {});
    } catch (e) { return base; }
  }
  let save = loadSave();
  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* 사생활 보호 모드 등 */ }
  }

  /* ------------------------------------------------------------- 상태 */
  const view = {
    screen: 'home',
    mode: 'stage',      /* 'stage' | 'daily' */
    stage: 0,
    state: null,
    sel: [],
    cellEls: {},
    letterEls: [],
    earned: 0,
    drag: null,
    busy: false,
    wheelSize: 300,
    letterSize: 58
  };

  /* ------------------------------------------------------------- 소리 */
  let actx = null;
  function audio() {
    if (save.mute) return null;
    try {
      if (!actx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        actx = new AC();
      }
      if (actx.state === 'suspended') actx.resume();
      return actx;
    } catch (e) { return null; }
  }
  function tone(freq, dur, type, gain, delay) {
    const ac = audio(); if (!ac) return;
    const t0 = ac.currentTime + (delay || 0);
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.05, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  function paperNoise(dur, gain, delay) {
    const ac = audio(); if (!ac) return;
    const t0 = ac.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(ac.sampleRate * (dur || 0.12)));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const k = 1 - i / len;
      data[i] = (Math.random() * 2 - 1) * k * k * 0.7;
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filt = ac.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 1850;
    filt.Q.value = 0.7;
    const g = ac.createGain();
    g.gain.value = gain || 0.16;
    src.connect(filt).connect(g).connect(ac.destination);
    src.start(t0);
  }
  const sfx = {
    pick: function () { tone(760, 0.06, 'triangle', 0.035); },
    undo: function () { tone(480, 0.06, 'triangle', 0.03); },
    word: function (n) {
      paperNoise(0.13, 0.13);
      const base = [523.25, 659.25, 783.99, 1046.5];
      base.forEach(function (f, i) { tone(f * (1 + 0.02 * (n % 3)), 0.16, 'sine', 0.05, 0.05 + i * 0.055); });
    },
    bonus: function () {
      tone(880, 0.1, 'triangle', 0.045);
      tone(1174.7, 0.12, 'triangle', 0.04, 0.075);
      tone(1567.98, 0.16, 'sine', 0.03, 0.15);
    },
    no: function () {
      tone(196, 0.12, 'sawtooth', 0.028);
      tone(164.8, 0.16, 'sine', 0.035, 0.06);
    },
    hint: function () {
      paperNoise(0.09, 0.08);
      tone(987.8, 0.1, 'sine', 0.04, 0.03);
      tone(1318.5, 0.12, 'sine', 0.03, 0.11);
    },
    clear: function () {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach(function (f, i) {
        tone(f, 0.24, 'sine', 0.05, i * 0.1);
      });
      paperNoise(0.3, 0.1, 0.02);
    }
  };
  function updateSoundButtons() {
    const ico = save.mute ? '🔇' : '🔊';
    ['btn-sound-home', 'btn-sound', 'btn-sound-stages'].forEach(function (id) {
      const el = $(id); if (el) el.textContent = ico;
    });
  }
  function toggleMute() {
    save.mute = !save.mute;
    persist();
    updateSoundButtons();
    if (!save.mute) tone(660, 0.09, 'sine', 0.04);
    showToast(save.mute ? '소리를 껐어요' : '소리를 켰어요', 1100);
  }

  /* ------------------------------------------------------------- 화면 전환 */
  function show(name) {
    view.screen = name;
    ['home', 'stages', 'play'].forEach(function (n) {
      const el = $('screen-' + n);
      if (el) el.classList.toggle('hidden', n !== name);
    });
    if (name === 'home') renderHome();
    if (name === 'stages') renderStages();
    if (name === 'play') requestAnimationFrame(layout);
  }

  /* ------------------------------------------------------------- 홈 */
  function clearedCount() { return Object.keys(save.cleared).length; }
  function wordCount() { return Object.keys(save.words).length; }
  function nextStage() {
    for (let i = 0; i < Core.stageCount(); i++) {
      if (!save.cleared[i]) return i;
    }
    return Core.stageCount() - 1;
  }
  function continueIndex() {
    const last = Math.max(0, Math.min(Core.stageCount() - 1, save.last | 0));
    if (!save.cleared[last]) return last;
    return nextStage();
  }
  function renderHome() {
    $('home-coins').textContent = save.coins;
    $('home-stages').innerHTML = clearedCount() + '<span class="stat-of">/' + Core.stageCount() + '</span>';
    $('home-words').textContent = wordCount();
    const next = continueIndex();
    $('continue-note').textContent = '스테이지 ' + (next + 1) + (save.cleared[next] ? ' · 마지막 판' : '');
    const today = todayStr();
    const done = save.daily && save.daily.date === today && save.daily.done;
    $('daily-note').textContent = done ? '오늘 완료 ✓ · 복습으로 한 판 더' : '오늘의 한 판';
  }

  /* ------------------------------------------------------------- 스테이지 */
  function renderStages() {
    const grid = $('stage-grid');
    grid.innerHTML = '';
    $('stages-cleared').textContent = clearedCount();
    for (let i = 0; i < Core.stageCount(); i++) {
      const st = Core.getStage(i);
      const b = document.createElement('button');
      b.className = 'stage-card' + (save.cleared[i] ? ' done' : '') +
        (i === continueIndex() && !save.cleared[i] ? ' now' : '');
      b.dataset.stage = String(i);
      b.innerHTML = '<span class="sc-num">' + (i + 1) + '</span>' +
        '<span class="sc-len">' + st.letters.length + '글자</span>';
      b.addEventListener('click', function () { startStage(i, 'stage'); });
      grid.appendChild(b);
    }
  }

  /* ------------------------------------------------------------- 플레이 시작 */
  function todayStr(d) { return Core.todayKey(d); }

  function startStage(idx, mode) {
    view.mode = mode || 'stage';
    view.stage = Math.max(0, Math.min(Core.stageCount() - 1, idx));
    const seed = view.mode === 'daily'
      ? 90210 + Core.dailyIndex(todayStr()) * 131
      : view.stage * 7919 + 1301;
    view.state = Core.newState(view.stage, seed);
    view.sel = [];
    view.earned = 0;
    view.busy = false;
    view.drag = null;
    $('meaning-flash').classList.add('hidden');
    $('overlay-result').classList.add('hidden');
    $('bonus-count').textContent = '0';
    renderPlay();
    show('play');
  }

  function startDaily() {
    const idx = Core.dailyIndex(todayStr());
    startStage(idx, 'daily');
  }

  function renderPlay() {
    const st = view.state;
    if (!st) return;
    const stage = Core.getStage(st.stage);
    if (view.mode === 'daily') {
      const d = new Date();
      $('stage-label').textContent = '오늘의 퍼즐';
      $('stage-sub').textContent = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 · ' +
        stage.letters.length + '글자 · ' + st.slots.length + '단어';
    } else {
      $('stage-label').textContent = '스테이지 ' + (st.stage + 1);
      $('stage-sub').textContent = stage.letters.length + '글자 · ' + st.slots.length + '단어';
    }
    $('play-coins').textContent = save.coins;
    buildBoard();
    buildWheel();
    updateCombo();
    updateHintCount();
    requestAnimationFrame(layout);
  }

  /* ------------------------------------------------------------- 보드 */
  function buildBoard() {
    const board = $('board');
    board.innerHTML = '';
    view.cellEls = {};
    const st = view.state;
    Object.keys(st.board).forEach(function (key) {
      const cell = st.board[key];
      const el = document.createElement('div');
      el.className = 'cell ' + (cell.filled ? 'filled' : 'blank');
      el.dataset.key = key;
      el.textContent = cell.filled ? cell.ch.toUpperCase() : '';
      board.appendChild(el);
      view.cellEls[key] = el;
    });
    sizeBoard();
  }

  function refreshCell(key, opts) {
    const el = view.cellEls[key];
    const cell = view.state.board[key];
    if (!el || !cell) return;
    el.className = 'cell ' + (cell.filled ? 'filled' : 'blank');
    el.textContent = cell.filled ? cell.ch.toUpperCase() : '';
    if (opts && opts.pop) {
      el.classList.add('pop');
      el.style.animationDelay = (opts.delay || 0) + 'ms';
    }
    if (opts && opts.reveal) el.classList.add('reveal');
    if (opts && opts.glow) el.classList.add('glow');
  }

  function sizeBoard() {
    const st = view.state;
    if (!st) return;
    const wrap = $('board-wrap');
    const board = $('board');
    if (!wrap || !board) return;
    const gap = st.cols >= 6 ? 3 : 4;
    const availW = Math.max(120, wrap.clientWidth - 16);
    const availH = Math.max(90, wrap.clientHeight - 8);
    let cell = Math.min(
      (availW - gap * (st.cols - 1)) / st.cols,
      (availH - gap * (st.rows - 1)) / st.rows,
      56
    );
    cell = Math.max(20, Math.floor(cell));
    const w = st.cols * cell + gap * (st.cols - 1);
    const h = st.rows * cell + gap * (st.rows - 1);
    board.style.width = w + 'px';
    board.style.height = h + 'px';
    Object.keys(view.cellEls).forEach(function (key) {
      const c = st.board[key];
      const el = view.cellEls[key];
      el.style.width = cell + 'px';
      el.style.height = cell + 'px';
      el.style.left = (c.c * (cell + gap)) + 'px';
      el.style.top = (c.r * (cell + gap)) + 'px';
      el.style.fontSize = Math.round(cell * 0.52) + 'px';
      el.style.borderRadius = Math.max(5, Math.round(cell * 0.18)) + 'px';
    });
  }

  /* ------------------------------------------------------------- 휠 */
  function buildWheel() {
    const wheel = $('wheel');
    wheel.innerHTML = '';
    view.letterEls = [];
    const st = view.state;
    st.order.forEach(function (ch, i) {
      const b = document.createElement('button');
      b.className = 'wheel-letter tone-' + (i % 4);
      b.dataset.i = String(String(i));
      b.dataset.ch = ch;
      b.textContent = ch.toUpperCase();
      b.setAttribute('aria-label', '글자 ' + ch.toUpperCase());
      b.addEventListener('pointerdown', onLetterDown);
      wheel.appendChild(b);
      view.letterEls.push(b);
    });
    positionLetters();
  }

  function wheelMetrics() {
    const wrap = $('wheel-wrap');
    const size = wrap.clientWidth || view.wheelSize;
    const letter = parseFloat(getComputedStyle(document.documentElement)
      .getPropertyValue('--letter')) || 58;
    const radius = size / 2 - letter / 2 - Math.max(3, size * 0.012);
    return { size: size, letter: letter, radius: radius };
  }

  function positionLetters() {
    const m = wheelMetrics();
    const n = view.letterEls.length;
    view.points = [];
    view.letterEls.forEach(function (el, i) {
      const ang = (-90 + (360 / n) * i) * Math.PI / 180;
      const cx = m.size / 2 + Math.cos(ang) * m.radius;
      const cy = m.size / 2 + Math.sin(ang) * m.radius;
      el.style.left = cx + 'px';
      el.style.top = cy + 'px';
      view.points[i] = { x: cx, y: cy };
    });
    drawLines();
  }

  function drawLines() {
    const svg = $('wheel-lines');
    if (!svg) return;
    const m = wheelMetrics();
    svg.setAttribute('viewBox', '0 0 ' + m.size + ' ' + m.size);
    svg.innerHTML = '';
    const ring = document.createElementNS(SVGNS, 'circle');
    ring.setAttribute('class', 'ring');
    ring.setAttribute('cx', m.size / 2);
    ring.setAttribute('cy', m.size / 2);
    ring.setAttribute('r', m.radius);
    svg.appendChild(ring);
    if (!view.sel.length || !view.points) return;
    const poly = document.createElementNS(SVGNS, 'polyline');
    poly.setAttribute('points', view.sel.map(function (i) {
      const p = view.points[i];
      return p ? p.x + ',' + p.y : '';
    }).join(' '));
    svg.appendChild(poly);
  }

  function renderSelection() {
    view.letterEls.forEach(function (el, i) {
      el.classList.toggle('sel', view.sel.indexOf(i) >= 0);
    });
    drawLines();
    updateCombo();
  }

  function lastSelected() { return view.sel.length ? view.sel[view.sel.length - 1] : -1; }

  function hideFlash() { $('meaning-flash').classList.add('hidden'); }

  function onLetterDown(ev) {
    if (view.busy || !view.state) return;
    ev.preventDefault();
    hideFlash();
    const el = ev.currentTarget;
    const i = Number(el.dataset.i);
    if (view.sel.length && lastSelected() === i) {
      view.sel.pop();
      sfx.undo();
      renderSelection();
      view.drag = null;
      return;
    }
    if (view.sel.indexOf(i) < 0) {
      view.sel.push(i);
      sfx.pick();
      el.classList.remove('tap');
      void el.offsetWidth;
      el.classList.add('tap');
      renderSelection();
    }
    view.drag = { id: ev.pointerId, moved: false, x: ev.clientX, y: ev.clientY };
    try { $('wheel-wrap').setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
  }

  function onWheelMove(ev) {
    if (!view.drag || ev.pointerId !== view.drag.id || view.busy) return;
    if (Math.abs(ev.clientX - view.drag.x) + Math.abs(ev.clientY - view.drag.y) > 7) {
      view.drag.moved = true;
    }
    const i = hitLetter(ev.clientX, ev.clientY);
    if (i < 0) return;
    const at = view.sel.indexOf(i);
    if (at >= 0) {
      if (at === view.sel.length - 2) {        /* 되돌아오면 한 글자 취소 */
        view.sel.pop();
        view.drag.moved = true;
        sfx.undo();
        renderSelection();
      }
      return;
    }
    view.sel.push(i);
    view.drag.moved = true;
    sfx.pick();
    renderSelection();
  }

  function onWheelUp(ev) {
    if (!view.drag) return;
    const wasDrag = view.drag.moved;
    view.drag = null;
    try { $('wheel-wrap').releasePointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
    if (wasDrag && view.sel.length >= Core.MIN_WORD) submitCurrent();
  }

  function hitLetter(clientX, clientY) {
    const wrap = $('wheel-wrap');
    const r = wrap.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    const m = wheelMetrics();
    const limit = m.letter * 0.82;
    let best = -1, bestD = limit * limit;
    (view.points || []).forEach(function (p, i) {
      const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bestD) { bestD = d; best = i; }
    });
    return best;
  }

  function clearSelection() {
    view.sel = [];
    renderSelection();
  }

  /* ------------------------------------------------------------- 조합 미리보기 */
  function updateCombo() {
    const box = $('combo-preview');
    if (!box) return;
    box.innerHTML = '';
    if (!view.sel.length) {
      const hint = document.createElement('span');
      hint.className = 'combo-empty';
      hint.textContent = '글자를 이어 단어를 만들어 보세요';
      box.appendChild(hint);
    } else {
      view.sel.forEach(function (i) {
        const chip = document.createElement('span');
        chip.className = 'combo-chip';
        chip.textContent = view.state.order[i].toUpperCase();
        box.appendChild(chip);
      });
    }
    const submit = $('btn-submit');
    const ready = view.sel.length >= Core.MIN_WORD && !view.busy;
    submit.disabled = !ready;
    submit.textContent = view.sel.length ? '제출 ' + view.sel.length : '제출';
  }

  /* ------------------------------------------------------------- 제출 */
  function currentWord() {
    return view.sel.map(function (i) { return view.state.order[i]; }).join('');
  }

  function submitCurrent() {
    if (view.busy) return;
    if (view.sel.length < Core.MIN_WORD) {
      showToast(view.sel.length ? '3글자 이상 이어 주세요' : '먼저 글자를 골라 주세요', 1200);
      return;
    }
    submitWord(currentWord());
  }

  function submitWord(word) {
    if (!view.state || view.busy) return null;
    const res = Core.submit(view.state, word);
    handleResult(res);
    return res;
  }

  function handleResult(res) {
    const st = view.state;
    if (!res) return;
    if (res.type === 'board') {
      sfx.word(st.found.length);
      view.earned += 10;
      save.coins += 10;
      save.cleared = save.cleared || {};
      save.found[st.stage] = save.found[st.stage] || [];
      if (save.found[st.stage].indexOf(res.word) < 0) save.found[st.stage].push(res.word);
      save.words[res.word] = 1;
      persist();
      $('play-coins').textContent = save.coins;
      flashMeaning(res.word, res.meaning);
      const slot = st.slots[res.slot];
      let k = 0;
      slot.cells.forEach(function (key) {
        const delay = k * 55;
        k += 1;
        setTimeout(function () {
          refreshCell(key, { pop: true, delay: 0 });
        }, delay);
      });
      clearSelection();
      const left = Core.remaining(st).length;
      $('stage-sub').textContent = stageSubText(left);
      if (res.complete) onComplete();
    } else if (res.type === 'bonus') {
      sfx.bonus();
      view.earned += 5;
      save.coins += 5;
      save.bonus = save.bonus || {};
      save.words[res.word] = 1;
      persist();
      $('play-coins').textContent = save.coins;
      $('bonus-count').textContent = st.bonus.length;
      showToast('보너스 단어! ' + res.word.toUpperCase() + ' · ' + res.meaning + '  +5', 1700);
      paintBonus(st.bonus.length);
      clearSelection();
    } else if (res.type === 'repeat') {
      showToast('이미 찾은 단어예요 · ' + res.meaning, 1400);
      clearSelection();
    } else if (res.type === 'invalid') {
      sfx.no();
      const msg = res.reason === 'letters' ? '휠에 있는 글자로만 만들 수 있어요'
        : '사전에 없는 단어예요 · 다시 해 볼까요?';
      showToast(msg, 1500);
      shakeCombo();
      setTimeout(function () { if (!view.busy) clearSelection(); }, 380);
    } else if (res.type === 'short') {
      showToast('3글자 이상 이어 주세요', 1200);
    }
  }

  function stageSubText(left) {
    const stage = Core.getStage(view.state.stage);
    if (view.mode === 'daily') {
      const d = new Date();
      return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 · ' +
        stage.letters.length + '글자 · ' + (left ? left + '단어 남음' : '완성!');
    }
    return stage.letters.length + '글자 · ' + (left ? left + '단어 남음' : '완성!');
  }

  function paintBonus(n) {
    const jar = $('bonus-jar');
    jar.classList.remove('pulse');
    void jar.offsetWidth;
    jar.classList.add('pulse');
    $('bonus-count').textContent = n;
    const wrap = $('board-wrap');
    const r = wrap.getBoundingClientRect();
    const float = document.createElement('div');
    float.className = 'float-coin';
    float.textContent = '+5';
    float.style.left = Math.round(r.width * 0.5) + 'px';
    float.style.top = Math.round(r.height * 0.55) + 'px';
    wrap.appendChild(float);
    setTimeout(function () { float.remove(); }, 900);
  }

  function flashMeaning(word, mean) {
    const el = $('meaning-flash');
    el.innerHTML = '<b>' + word.toUpperCase() + '</b> ' + mean;
    el.classList.remove('hidden');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.add('hidden'); }, 1900);
  }

  function shakeCombo() {
    const box = $('combo-preview');
    box.classList.remove('shake');
    void box.offsetWidth;
    box.classList.add('shake');
    box.querySelectorAll('.combo-chip').forEach(function (c) { c.classList.add('bad'); });
  }

  /* ------------------------------------------------------------- 클리어 */
  function onComplete() {
    const st = view.state;
    view.busy = true;
    sfx.clear();
    save.cleared[st.stage] = 1;
    save.coins += 25;
    view.earned += 25;
    save.last = Math.min(Core.stageCount() - 1, st.stage + 1);
    if (view.mode === 'daily') {
      save.daily = { date: todayStr(), done: true, stage: st.stage };
    }
    persist();
    $('play-coins').textContent = save.coins;
    setTimeout(showResult, 850);
  }

  function showResult() {
    const st = view.state;
    const isDaily = view.mode === 'daily';
    $('result-mark').textContent = isDaily ? '🌿' : '🌼';
    $('result-title').textContent = isDaily ? '오늘의 퍼즐 완료!' : '스테이지 클리어!';
    $('result-sub').textContent = Core.getStage(st.stage).letters.length + '글자 판 · ' +
      st.slots.length + '단어를 모두 채웠어요';
    $('result-words').textContent = st.found.length;
    $('result-bonus').textContent = st.bonus.length;
    $('result-coins').textContent = view.earned;
    const meanings = st.slots.slice().sort(function (a, b) {
      return b.word.length - a.word.length;
    }).map(function (s) {
      return s.word.toUpperCase() + ' ' + (Core.meaning(s.word) || '');
    }).join(' · ');
    $('result-meanings').textContent = meanings;
    const last = st.stage >= Core.stageCount() - 1;
    $('btn-next').textContent = last && !isDaily ? '홈으로' : (isDaily ? '스테이지로 이어서' : '다음 스테이지');
    $('overlay-result').classList.remove('hidden');
  }

  function closeResult() {
    $('overlay-result').classList.add('hidden');
  }

  /* ------------------------------------------------------------- 편의 기능 */
  function updateHintCount() {
    const st = view.state;
    if (!st) return;
    const left = Math.max(0, 3 - st.hintsUsed);
    $('hint-count').textContent = left > 0 ? left : '15◉';
  }

  function doHint() {
    const st = view.state;
    if (!st || view.busy) return null;
    if (st.hintsUsed >= 3) {
      if (save.coins < 15) { showToast('힌트는 코인 15개가 필요해요', 1400); sfx.no(); return null; }
      save.coins -= 15;
      persist();
      $('play-coins').textContent = save.coins;
    }
    const h = Core.hint(st);
    if (!h) { showToast('열 칸이 없어요', 1200); return null; }
    sfx.hint();
    refreshCell(h.key, { reveal: true, glow: true, pop: true });
    updateHintCount();
    return h;
  }

  function doShuffle() {
    if (!view.state || view.busy) return null;
    Core.shuffle(view.state);
    view.sel = [];
    const wheel = $('wheel');
    wheel.querySelectorAll('.wheel-letter').forEach(function (el, i) {
      el.dataset.ch = view.state.order[i];
      el.textContent = view.state.order[i].toUpperCase();
      el.classList.toggle('sel', false);
      el.classList.remove('tap');
    });
    positionLetters();
    updateCombo();
    sfx.pick();
    return view.state.order.slice();
  }

  /* ------------------------------------------------------------- 사전 시트 */
  function openDict() {
    const st = view.state;
    if (!st) return;
    const list = $('dict-list');
    list.innerHTML = '';
    const words = Core.allWords(st);
    const boards = words.filter(function (w) { return w.board; });
    const bonuses = words.filter(function (w) { return !w.board; });

    const sec1 = document.createElement('div');
    sec1.className = 'dict-section';
    sec1.innerHTML = '<h3>보드 단어 ' + boards.filter(function (w) { return w.found; }).length +
      ' / ' + boards.length + '</h3>';
    boards.forEach(function (w) {
      const row = document.createElement('div');
      row.className = 'dict-item' + (w.found ? '' : ' locked');
      row.innerHTML = '<span class="dw">' +
        (w.found ? w.word.toUpperCase() : '·'.repeat(w.word.length)) + '</span>' +
        '<span class="dm">' + w.meaning + '</span>' +
        '<span class="dcheck">' + (w.found ? '✓' : '') + '</span>';
      sec1.appendChild(row);
    });
    list.appendChild(sec1);

    const sec2 = document.createElement('div');
    sec2.className = 'dict-section';
    const foundBonus = bonuses.filter(function (w) { return w.found; });
    sec2.innerHTML = '<h3>보너스 단어 ' + foundBonus.length + ' / ' + bonuses.length + '</h3>';
    bonuses.slice(0, 40).forEach(function (w) {
      if (!w.found) return;
      const row = document.createElement('div');
      row.className = 'dict-item';
      row.innerHTML = '<span class="dw">' + w.word.toUpperCase() + '</span>' +
        '<span class="dm">' + w.meaning + '</span><span class="dcheck">+5</span>';
      sec2.appendChild(row);
    });
    if (!foundBonus.length) {
      const p = document.createElement('p');
      p.className = 'dict-empty';
      p.textContent = '보드에 없는 단어도 사전에 있으면 보너스 코인이 쌓여요.';
      sec2.appendChild(p);
    }
    list.appendChild(sec2);

    $('dict-sub').textContent = (view.mode === 'daily' ? '오늘의 퍼즐' : '스테이지 ' + (st.stage + 1)) +
      ' · 만들 수 있는 단어와 뜻';
    $('dict-scrim').classList.remove('hidden');
    $('sheet-dict').classList.remove('hidden');
  }
  function closeDict() {
    $('dict-scrim').classList.add('hidden');
    $('sheet-dict').classList.add('hidden');
  }

  /* ------------------------------------------------------------- 토스트 */
  let toastTimer = null;
  function showToast(msg, ms) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, ms || 1500);
  }

  /* ------------------------------------------------------------- 레이아웃 */
  function layout() {
    const vw = Math.min(window.innerWidth, 520);
    const vh = window.innerHeight;
    if (view.screen === 'play') {
      const header = document.querySelector('#screen-play .hud');
      const dock = document.querySelector('#screen-play .dock');
      const combo = document.querySelector('.combo-row');
      const used = (header ? header.offsetHeight : 56) + (dock ? dock.offsetHeight : 62) +
        (combo ? combo.offsetHeight : 40) + 16;
      const room = vh - used;
      /* 보드에 절반, 휠에 절반 조금 못 되게 */
      let wheel = Math.min(vw * 0.86, room * 0.56, 336);
      wheel = Math.max(196, wheel);
      view.wheelSize = wheel;
      const letter = Math.max(44, Math.min(64, wheel * 0.205));
      view.letterSize = letter;
      document.documentElement.style.setProperty('--wheel-size', Math.round(wheel) + 'px');
      document.documentElement.style.setProperty('--letter', Math.round(letter) + 'px');
      positionLetters();
      sizeBoard();
    } else {
      document.documentElement.style.setProperty('--wheel-size', '300px');
    }
  }

  /* ------------------------------------------------------------- 이벤트 연결 */
  function bind() {
    $('btn-sound-home').addEventListener('click', toggleMute);
    $('btn-sound').addEventListener('click', toggleMute);
    const ss = $('btn-sound-stages');
    if (ss) ss.addEventListener('click', toggleMute);

    $('btn-daily').addEventListener('click', startDaily);
    $('btn-continue').addEventListener('click', function () { startStage(continueIndex(), 'stage'); });
    $('btn-select').addEventListener('click', function () { show('stages'); });
    $('btn-stages-back').addEventListener('click', function () { show('home'); });

    $('btn-back').addEventListener('click', function () {
      if (view.state && !save.cleared[view.state.stage]) save.last = view.state.stage;
      persist();
      show('home');
    });

    $('btn-submit').addEventListener('click', submitCurrent);
    $('btn-hint').addEventListener('click', doHint);
    $('btn-shuffle').addEventListener('click', doShuffle);
    $('btn-dict').addEventListener('click', openDict);
    $('btn-dict-close').addEventListener('click', closeDict);
    $('dict-scrim').addEventListener('click', closeDict);

    $('btn-next').addEventListener('click', function () {
      const st = view.state;
      closeResult();
      if (view.mode === 'daily') { show('stages'); return; }
      if (st && st.stage >= Core.stageCount() - 1) { show('home'); return; }
      startStage(st.stage + 1, 'stage');
    });
    $('btn-retry').addEventListener('click', function () {
      closeResult();
      startStage(view.stage, view.mode);
    });
    $('btn-result-stages').addEventListener('click', function () {
      closeResult();
      show('stages');
    });

    const wrap = $('wheel-wrap');
    wrap.addEventListener('pointermove', onWheelMove);
    wrap.addEventListener('pointerup', onWheelUp);
    wrap.addEventListener('pointercancel', function (ev) {
      view.drag = null;
    });
    wrap.addEventListener('pointerleave', function () { /* 드래그는 캡처로 이어짐 */ });

    let rt = null;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(layout, 120);
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(layout, 260);
    });
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  }

  /* ------------------------------------------------------------- 검증 훅 */
  window.WHEEL_TEST = {
    start: function (idx, mode) { startStage(idx, mode || 'stage'); },
    daily: function () { startDaily(); },
    home: function () { show('home'); },
    stages: function () { show('stages'); },
    screen: function () { return view.screen; },
    state: function () {
      const st = view.state;
      if (!st) return null;
      return {
        stage: st.stage, letters: st.letters.slice(), order: st.order.slice(),
        found: st.found.slice(), bonus: st.bonus.slice(), sel: view.sel.slice(),
        complete: Core.isComplete(st), hints: st.hintsUsed,
        cells: Object.keys(st.board).map(function (k) {
          const c = st.board[k];
          return { r: c.r, c: c.c, ch: c.ch, filled: c.filled };
        })
      };
    },
    submit: function (word) { clearSelection(); return submitWord(word); },
    build: function (word) {
      /* 글자 조합을 실제로 골라 제출한다 (탭 입력 경로) */
      const st = view.state;
      view.sel = [];
      const used = [];
      for (let i = 0; i < word.length; i++) {
        let pick = -1;
        for (let j = 0; j < st.order.length; j++) {
          if (st.order[j] === word[i] && used.indexOf(j) < 0) { pick = j; break; }
        }
        if (pick < 0) return { type: 'missing', word: word };
        used.push(pick);
        view.sel.push(pick);
      }
      renderSelection();
      return submitCurrent();
    },
    hint: function () { return doHint(); },
    shuffle: function () { return doShuffle(); },
    dict: function () { openDict(); return document.querySelectorAll('.dict-item').length; },
    closeDict: function () { closeDict(); },
    coins: function () { return save.coins; },
    save: function () { return JSON.parse(JSON.stringify(save)); },
    centers: function () {
      const wrap = $('wheel-wrap').getBoundingClientRect();
      return (view.points || []).map(function (p, i) {
        return { i: i, ch: view.state.order[i], x: wrap.left + p.x, y: wrap.top + p.y };
      });
    },
    layout: function () {
      const r = function (sel) {
        const el = document.querySelector(sel);
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { x: b.left, y: b.top, w: b.width, h: b.height, bottom: b.bottom, right: b.right };
      };
      const board = r('#board'), wheel = r('#wheel-wrap'), dock = r('.dock'),
        combo = r('.combo-row'), hud = r('#screen-play .hud');
      return {
        viewport: { w: window.innerWidth, h: window.innerHeight },
        board: board, wheel: wheel, dock: dock, combo: combo, hud: hud,
        gapBoardWheel: wheel && board ? wheel.y - board.bottom : null,
        gapComboWheel: wheel && combo ? wheel.y - combo.bottom : null,
        gapWheelDock: dock && wheel ? dock.y - wheel.bottom : null,
        cellSize: (function () {
          const c = document.querySelector('.cell');
          return c ? c.getBoundingClientRect().width : 0;
        })(),
        letter: (function () {
          const c = document.querySelector('.wheel-letter');
          return c ? c.getBoundingClientRect().width : 0;
        })()
      };
    }
  };

  /* ------------------------------------------------------------- 시작 */
  function boot() {
    updateSoundButtons();
    bind();
    renderHome();
    persist();
    show('home');
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
