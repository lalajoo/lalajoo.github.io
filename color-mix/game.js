/* ============================================================
   🎨 컬러 믹스 공방 · COLOR MIX STUDIO
   game.js — 화면 · 입력 · 사운드 · 애니메이션
   ============================================================ */
(function () {
  'use strict';

  var CMS = window.CMS;
  var T = CMS.TUNING;
  var S = CMS.S;

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  var TUBE_COLORS = {
    red:    { pc: '#e8453c', light: '#ff8f83', dark: '#b3291f', ink: '#fff' },
    yellow: { pc: '#f5c518', light: '#ffe27a', dark: '#c39709', ink: '#fff' },
    blue:   { pc: '#3b6fd4', light: '#85a9f2', dark: '#24489c', ink: '#fff' },
    white:  { pc: '#fffdf7', light: '#ffffff', dark: '#e4d7c3', ink: '#7a6555' },
    black:  { pc: '#3a3540', light: '#6f6878', dark: '#181420', ink: '#fff' }
  };

  /* ------------------------------------------------------------
     사운드 (Web Audio 합성 — 외부 파일 없음)
     ------------------------------------------------------------ */
  var Audio = (function () {
    var ctx = null;
    var master = null;

    function ensure() {
      if (S.muted) return null;
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.34;
          master.connect(ctx.destination);
        } catch (e) { ctx = null; return null; }
      }
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* noop */ } }
      return ctx;
    }

    function tone(freq, dur, type, gain, when, glideTo) {
      var c = ensure();
      if (!c) return;
      var t0 = c.currentTime + (when || 0);
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain || 0.24, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + dur + 0.03);
    }

    var NOISE = null;
    function noiseBuffer(c) {
      if (NOISE) return NOISE;
      var len = Math.floor(c.sampleRate * 0.5);
      var buf = c.createBuffer(1, len, c.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      NOISE = buf;
      return buf;
    }

    function squish(dur, freqLow, gain) {
      var c = ensure();
      if (!c) return;
      var src = c.createBufferSource();
      src.buffer = noiseBuffer(c);
      var bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freqLow;
      bp.Q.value = 1.1;
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, c.currentTime);
      g.gain.exponentialRampToValueAtTime(gain || 0.16, c.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
      src.connect(bp); bp.connect(g); g.connect(master);
      src.start(); src.stop(c.currentTime + dur + 0.02);
    }

    var DROP_FREQ = { red: 392.0, yellow: 523.25, blue: 329.63, white: 659.25, black: 246.94 };

    return {
      unlock: function () { ensure(); },
      drop: function (id) {
        var f = DROP_FREQ[id] || 440;
        tone(f, 0.16, 'triangle', 0.22, 0, f * 1.32);
        tone(f * 2, 0.08, 'sine', 0.07);
        setTimeout(function () { squish(0.16, 620); }, 90);
      },
      mix: function () { squish(0.26, 380, 0.10); },
      undo: function () { tone(430, 0.14, 'sine', 0.16, 0, 300); },
      clear: function () { tone(520, 0.28, 'sine', 0.14, 0, 190); squish(0.3, 300, 0.07); },
      perfect: function () {
        [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
          tone(f, 0.34, 'triangle', 0.2, i * 0.085);
          tone(f * 2, 0.2, 'sine', 0.05, i * 0.085);
        });
      },
      good: function () {
        [523.25, 659.25, 783.99].forEach(function (f, i) {
          tone(f, 0.24, 'triangle', 0.16, i * 0.075);
        });
      },
      pop: function () { tone(660, 0.1, 'sine', 0.14, 0, 880); },
      tick: function () { tone(880, 0.05, 'square', 0.05); },
      timeup: function () {
        [659.25, 587.33, 523.25, 392.0].forEach(function (f, i) {
          tone(f, 0.3, 'triangle', 0.16, i * 0.11);
        });
      }
    };
  })();

  /* ------------------------------------------------------------
     화면 전환 · 토스트
     ------------------------------------------------------------ */
  var SCREENS = { home: 'scr-home', select: 'scr-select', play: 'scr-play' };

  function showScreen(name) {
    S.screen = name;
    Object.keys(SCREENS).forEach(function (k) {
      var node = $(SCREENS[k]);
      if (node) node.classList.toggle('active', k === name);
    });
  }

  var toastEl = null, toastTimer = 0;
  function toast(msg) {
    if (!toastEl) {
      toastEl = el('div', 'toast');
      $('app').appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 1500);
  }

  /* ------------------------------------------------------------
     튜브 · 홈
     ------------------------------------------------------------ */
  function buildTubes() {
    var wrap = $('tubes');
    wrap.innerHTML = '';
    CMS.PIGMENTS.forEach(function (p) {
      var c = TUBE_COLORS[p.id];
      var b = el('button', 'tube');
      b.type = 'button';
      b.setAttribute('data-pig', p.id);
      b.setAttribute('aria-label', p.name + ' 물감 한 방울');
      b.style.setProperty('--pc', c.pc);
      b.style.setProperty('--pc-light', c.light);
      b.style.setProperty('--pc-dark', c.dark);
      var cap = el('span', 'tube-cap');
      var body = el('span', 'tube-body');
      var name = el('span', 'tube-name', p.name);
      if (p.id === 'white') name.style.color = '#8a7361';
      b.appendChild(cap); b.appendChild(body); b.appendChild(name);
      b.addEventListener('click', function () { onTube(p.id, b); });
      wrap.appendChild(b);
    });
  }

  function updateHome() {
    $('home-progress').textContent = CMS.highestUnlocked() + ' / ' + T.stages;
    $('home-best').textContent = '최고 ' + S.best;
    $('home-dex').textContent = CMS.dexCount() + ' / ' + T.stages;
    $('select-count').textContent = Object.keys(S.cleared).length + ' / ' + T.stages;
  }

  function updateSoundButtons() {
    ['btn-sound', 'btn-sound2'].forEach(function (id) {
      var b = $(id);
      if (!b) return;
      b.classList.toggle('muted', S.muted);
      b.setAttribute('aria-label', S.muted ? '소리 켜기' : '소리 끄기');
    });
  }

  /* ------------------------------------------------------------
     플레이 렌더
     ------------------------------------------------------------ */
  var lastSubmitted = false;
  var autoTimer = 0;
  var paused = false;

  function renderTarget() {
    var t = S.target;
    if (!t) return;
    $('target-swatch').style.background = t.hex;
    $('cmp-target').style.background = t.hex;
    $('target-name').textContent = t.name;
    $('mode-name').textContent = S.mode === 'infinite' ? '무한 조색' : ('STAGE ' + S.stage);
    $('mode-sub').textContent = S.mode === 'infinite'
      ? ('라운드 ' + S.roundNo)
      : (t.name + ' · ' + sumRecipe(t.recipe) + '방울');
    $('infinite-bar').hidden = S.mode !== 'infinite';
  }

  function sumRecipe(r) {
    return (r.red || 0) + (r.yellow || 0) + (r.blue || 0) + (r.white || 0) + (r.black || 0);
  }

  function renderMix() {
    var m = CMS.currentMix();
    var sc = CMS.currentScore();
    var shown = sc >= 99.5 ? 100 : Math.round(sc);
    var bowl = $('bowl');
    var liquid = $('bowl-liquid');

    if (m.empty) {
      liquid.style.background = 'linear-gradient(180deg, #f2e4cf, #e9d8bf)';
    } else {
      liquid.style.background = m.hex;
    }
    $('bowl-hint').classList.toggle('off', !m.empty);
    var cmp = $('cmp-cur');
    cmp.style.background = m.empty ? '#f4e8d6' : m.hex;

    var ring = $('score-ring');
    ring.style.setProperty('--p', shown.toFixed(1));
    ring.style.setProperty('--ring', sc >= T.threeStar ? '#8fb98a' : (sc >= T.passScore ? '#e9b455' : '#dcae93'));
    $('score-value').textContent = shown;

    $('drop-count').textContent = S.drops.length + ' 방울';
    $('btn-undo').disabled = S.drops.length === 0;
    $('btn-clear').disabled = S.drops.length === 0;

    var submit = $('btn-submit');
    submit.classList.toggle('ready', sc >= T.passScore);
    submit.disabled = S.drops.length === 0;

    renderChips();
    updateInfiniteHud();
  }

  function renderChips() {
    var wrap = $('recipe-chips');
    var counts = CMS.currentCounts();
    var used = CMS.PIGMENTS.filter(function (p) { return counts[p.id] > 0; });
    if (!used.length) {
      wrap.innerHTML = '<span class="chip-empty">튜브를 눌러 물감을 짜 보세요</span>';
      return;
    }
    wrap.innerHTML = '';
    used.forEach(function (p) {
      var chip = el('span', 'chip');
      var dot = el('span', 'chip-dot');
      dot.style.background = p.id === 'white' ? '#fffdf7' : p.css;
      chip.appendChild(dot);
      chip.appendChild(el('span', '', p.name + ' ×' + counts[p.id]));
      wrap.appendChild(chip);
    });
  }

  function updateInfiniteHud() {
    if (S.mode !== 'infinite') return;
    $('inf-time').textContent = Math.ceil(S.infLeft);
    $('inf-score').textContent = S.infScore;
    $('inf-combo').textContent = '×' + S.combo;
    var pct = clamp(S.infLeft / T.infiniteTime, 0, 1) * 100;
    var fill = $('inf-fill');
    fill.style.width = pct.toFixed(2) + '%';
    fill.classList.toggle('low', S.infLeft <= 10);
  }

  /* 물감 한 방울 */
  function onTube(id, btn) {
    Audio.unlock();
    var r = CMS.addPigment(id);
    if (!r.ok) {
      if (r.reason === 'full') toast('그릇이 가득 찼어요');
      return;
    }
    lastSubmitted = false;
    animateDrop(id, btn);
    Audio.drop(id);
    var bowl = $('bowl');
    bowl.classList.remove('wobble');
    void bowl.offsetWidth;
    bowl.classList.add('wobble');
    if (navigator.vibrate) { try { navigator.vibrate(8); } catch (e) { /* noop */ } }
    renderMix();
    if (r.score >= 99.5) scheduleAutoSubmit();
  }

  function animateDrop(id, btn) {
    var color = TUBE_COLORS[id];
    var area = $('drop-layer');
    var bowl = $('bowl');
    var br = bowl.getBoundingClientRect();
    var tr = btn.getBoundingClientRect();
    var sx = tr.left + tr.width / 2;
    var sy = tr.top + 12;
    var bx = br.left + br.width / 2;
    var by = br.top + br.height * 0.46;

    var d = el('div', 'droplet');
    d.style.left = sx + 'px';
    d.style.top = sy + 'px';
    d.style.background = 'radial-gradient(circle at 34% 28%, ' + color.light + ', ' + color.pc + ' 62%, ' + color.dark + ')';
    d.style.setProperty('--tx', (bx - sx) + 'px');
    d.style.setProperty('--ty', (by - sy) + 'px');
    area.appendChild(d);
    d.classList.add('fly');

    var splash = el('div', 'splash');
    splash.style.left = bx + 'px';
    splash.style.top = by + 'px';
    setTimeout(function () { area.appendChild(splash); Audio.mix(); }, 300);
    setTimeout(function () {
      if (d.parentNode) d.parentNode.removeChild(d);
      if (splash.parentNode) splash.parentNode.removeChild(splash);
    }, 720);
  }

  function scheduleAutoSubmit() {
    clearTimeout(autoTimer);
    var bowl = $('bowl');
    bowl.classList.add('perfect');
    Audio.perfect();
    autoTimer = setTimeout(function () {
      bowl.classList.remove('perfect');
      if (S.running && CMS.currentScore() >= 99.5) doSubmit();
    }, 760);
  }

  function doSubmit() {
    if (!S.running || lastSubmitted) return;
    clearTimeout(autoTimer);
    var res = CMS.submit();
    if (!res) return;
    lastSubmitted = true;
    openResult(res);
  }

  /* ------------------------------------------------------------
     결과 카드
     ------------------------------------------------------------ */
  var resultMode = null;

  function openResult(res) {
    resultMode = res.mode;
    var passed = res.passed;
    var stars = res.stars;
    var perfect = res.score >= 99.5;

    if (resultMode === 'infinite') {
      passed = res.score >= T.infinitePass;
    }

    $('result-cap').textContent = resultMode === 'infinite'
      ? ('ROUND ' + S.roundNo)
      : ('STAGE ' + S.stage);
    $('result-swatch').style.background = res.hex;

    var starWrap = $('result-stars');
    starWrap.innerHTML = '';
    var showStars = resultMode === 'infinite' ? (passed ? 3 : 0) : stars;
    for (var i = 0; i < 3; i++) {
      var st = el('span', 'star' + (i < showStars ? ' on' : ''));
      starWrap.appendChild(st);
    }

    var title;
    if (resultMode === 'infinite') {
      title = passed ? (res.combo >= 2 ? res.combo + ' 콤보!' : '성공!') : '아깝다!';
    } else if (perfect) title = '완벽한 색이에요!';
    else if (stars === 3) title = '거의 똑같아요!';
    else if (stars === 2) title = '아주 가까워요!';
    else if (passed) title = '통과! 잘 섞었어요';
    else title = '조금 더 섞어 볼까요?';

    $('result-title').textContent = title;
    $('result-score').textContent = resultMode === 'infinite'
      ? ('이번 색 ' + Math.round(res.score) + '% · 총 ' + res.total + '점')
      : ('일치율 ' + (res.score >= 99.5 ? 100 : Math.round(res.score)) + '%');

    var bonus = $('result-bonus');
    if (resultMode === 'infinite') {
      bonus.textContent = res.gain ? ('+' + res.gain + '점 · 콤보 ×' + res.combo) : '90%를 넘겨야 콤보가 이어져요';
    } else if (stars === 3 && S.dex[S.stage]) {
      bonus.textContent = '도감에 「' + (S.target ? S.target.name : '') + '」을 담았어요';
    } else if (!passed) {
      bonus.textContent = '88%부터 통과예요';
    } else {
      bonus.textContent = '';
    }

    var retry = $('btn-retry');
    var next = $('btn-next');

    if (resultMode === 'infinite') {
      retry.textContent = '그만두기';
      next.textContent = '계속하기';
      retry.onclick = function () { closeResult(); finishInfinite(); };
      next.onclick = function () { closeResult(); paused = false; CMS.newInfiniteRound(); renderAll(); };
      paused = true;
    } else if (passed) {
      retry.textContent = '다시 하기';
      next.textContent = '다음 스테이지';
      retry.onclick = function () { closeResult(); CMS.startStage(S.stage); renderAll(); };
      next.onclick = function () {
        closeResult();
        var n = CMS.nextRoundOrStage();
        if (n.done) { toast('마지막 스테이지예요!'); goHome(); return; }
        renderAll();
      };
    } else {
      retry.textContent = '다시 하기';
      next.textContent = '계속 조색';
      retry.onclick = function () { closeResult(); CMS.startStage(S.stage); renderAll(); };
      next.onclick = function () { closeResult(); lastSubmitted = false; };
    }

    $('result').hidden = false;
    if (passed) {
      if (res.score >= 99.5) Audio.perfect();
      else Audio.good();
      if (navigator.vibrate) { try { navigator.vibrate([12, 40, 18]); } catch (e) { /* noop */ } }
    }
    updateHome();
  }

  function closeResult() {
    $('result').hidden = true;
    $('bowl').classList.remove('perfect');
  }

  function finishInfinite() {
    var score = S.infScore;
    CMS.leavePlay();
    goHome();
    if (score > 0) toast('무한 조색 ' + score + '점 · 최고 ' + S.best + '점');
    Audio.timeup();
  }

  /* ------------------------------------------------------------
     화면 렌더
     ------------------------------------------------------------ */
  function renderAll() {
    renderTarget();
    renderMix();
    updateHome();
    updateSoundButtons();
  }

  function goHome() {
    CMS.leavePlay();
    closeResult();
    showScreen('home');
    updateHome();
    renderStageGrid();
  }

  function openSelect() {
    Audio.unlock();
    renderStageGrid();
    showScreen('select');
  }

  function enterPlay() {
    closeResult();
    $('dex').hidden = true;
    $('help').hidden = true;
    clearTimeout(autoTimer);
    $('bowl').classList.remove('perfect');
    showScreen('play');
    lastSubmitted = false;
    paused = false;
    renderAll();
  }

  function startStage(no) {
    Audio.unlock();
    CMS.startStage(no);
    enterPlay();
  }

  function startInfinite() {
    Audio.unlock();
    CMS.startInfinite();
    enterPlay();
  }

  /* ------------------------------------------------------------
     스테이지 선택
     ------------------------------------------------------------ */
  function renderStageGrid() {
    var grid = $('stage-grid');
    if (!grid) return;
    grid.innerHTML = '';
    var unlocked = CMS.highestUnlocked();
    $('select-count').textContent = Object.keys(S.cleared).length + ' / ' + T.stages;
    CMS.STAGES.forEach(function (st) {
      var locked = st.no > unlocked;
      var tile = el('button', 'stage-tile' + (locked ? ' locked' : (S.cleared[st.no] ? ' cleared' : '')));
      tile.type = 'button';
      if (locked) tile.appendChild(el('span', 'tile-lock', '🔒'));
      tile.appendChild(el('span', 'tile-no', String(st.no)));
      var starsGot = S.cleared[st.no] || 0;
      tile.appendChild(el('span', 'tile-stars', starsGot ? '★★★'.slice(0, starsGot) : ''));
      var c = el('span', 'tile-color');
      c.style.background = locked ? 'rgba(122,92,68,0.12)' : st.hex;
      tile.appendChild(c);
      if (!locked) {
        tile.addEventListener('click', function () { startStage(st.no); });
      } else {
        tile.addEventListener('click', function () { toast('이전 스테이지를 먼저 통과해 주세요'); });
      }
      grid.appendChild(tile);
    });
  }

  /* ------------------------------------------------------------
     도감
     ------------------------------------------------------------ */
  function openDex() {
    var grid = $('dex-grid');
    grid.innerHTML = '';
    CMS.STAGES.forEach(function (st) {
      var got = !!S.dex[st.no];
      var tile = el('div', 'dex-tile' + (got ? ' got' : ''));
      if (got) tile.style.background = st.hex;
      tile.appendChild(el('span', '', got ? '' : '?'));
      if (got) {
        var nm = el('span', 'dex-name', st.name);
        nm.title = st.name;
        tile.appendChild(nm);
      }
      grid.appendChild(tile);
    });
    $('dex-summary').textContent = CMS.dexCount() + ' / ' + T.stages + ' 수집 · 별 ' + CMS.totalStars() + '개';
    $('dex').hidden = false;
  }

  /* ------------------------------------------------------------
     무한 챌린지 타이머
     ------------------------------------------------------------ */
  var lastTick = 0;
  var lastSecond = 0;

  function loop(ts) {
    if (!lastTick) lastTick = ts;
    var dt = Math.min(0.25, (ts - lastTick) / 1000);
    lastTick = ts;

    if (S.mode === 'infinite' && S.running && !paused) {
      var over = CMS.tickInfinite(dt);
      updateInfiniteHud();
      var sec = Math.ceil(S.infLeft);
      if (sec !== lastSecond) {
        lastSecond = sec;
        if (sec <= 5 && sec > 0) Audio.tick();
      }
      if (over) {
        lastSubmitted = true;
        Audio.timeup();
        openResult({ mode: 'infinite', score: 0, stars: 0, passed: false, hex: CMS.currentMix().hex, gain: 0, combo: 0, total: S.infScore });
        setTimeout(function () {
          $('result-title').textContent = '시간 종료!';
          $('result-score').textContent = '무한 조색 ' + S.infScore + '점';
          $('result-bonus').textContent = '최고 기록 ' + S.best + '점';
          $('btn-retry').textContent = '홈으로';
          $('btn-next').textContent = '한 번 더';
          $('btn-retry').onclick = function () { closeResult(); goHome(); };
          $('btn-next').onclick = function () { closeResult(); startInfinite(); };
        }, 0);
      }
    }
    requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------
     이벤트 연결
     ------------------------------------------------------------ */
  function bind() {
    $('btn-stage').addEventListener('click', function () {
      Audio.unlock();
      var unlocked = CMS.highestUnlocked();
      startStage(unlocked);
    });
    $('btn-infinite').addEventListener('click', startInfinite);
    $('btn-dex').addEventListener('click', openDex);
    $('btn-dex-close').addEventListener('click', function () { $('dex').hidden = true; });

    $('btn-back').addEventListener('click', function () {
      if (S.mode === 'infinite' && S.infScore > 0) {
        if (!confirm('무한 조색을 그만둘까요? 지금 점수 ' + S.infScore + '점')) return;
      }
      goHome();
    });
    $('btn-select-back').addEventListener('click', goHome);
    $('btn-stages').addEventListener('click', openSelect);

    $('btn-undo').addEventListener('click', function () {
      var r = CMS.undo();
      if (!r.ok) return;
      Audio.undo();
      lastSubmitted = false;
      clearTimeout(autoTimer);
      $('bowl').classList.remove('perfect');
      renderMix();
    });
    $('btn-clear').addEventListener('click', function () {
      if (!S.drops.length) return;
      Audio.clear();
      lastSubmitted = false;
      clearTimeout(autoTimer);
      $('bowl').classList.remove('perfect');
      CMS.clearBowl();
      renderMix();
    });
    $('btn-submit').addEventListener('click', doSubmit);

    $('btn-hint').addEventListener('click', function () { $('help').hidden = false; });
    $('btn-help-close').addEventListener('click', function () { $('help').hidden = true; });

    var toggle = function () {
      Audio.unlock();
      CMS.toggleMute();
      updateSoundButtons();
      if (!S.muted) Audio.pop();
    };
    $('btn-sound').addEventListener('click', toggle);
    $('btn-sound2').addEventListener('click', toggle);

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) paused = true;
      else if (!S.mode || S.mode !== 'infinite') paused = false;
      else if ($('result').hidden) paused = false;
    });

    // 키보드 (데스크톱 편의)
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!$('help').hidden) { $('help').hidden = true; return; }
        if (!$('dex').hidden) { $('dex').hidden = true; return; }
      }
      if (S.screen !== 'play') return;
      var map = { '1': 'red', '2': 'yellow', '3': 'blue', '4': 'white', '5': 'black' };
      if (map[e.key]) {
        var btn = document.querySelector('.tube[data-pig="' + map[e.key] + '"]');
        if (btn) onTube(map[e.key], btn);
      } else if (e.key === 'z' || e.key === 'Z') {
        $('btn-undo').click();
      } else if (e.key === 'Enter') {
        if (!lastSubmitted) doSubmit();
      }
    });
  }

  /* ------------------------------------------------------------
     초기화
     ------------------------------------------------------------ */
  function init() {
    CMS.load();
    buildTubes();
    bind();
    renderStageGrid();
    updateHome();
    updateSoundButtons();
    showScreen('home');
    requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------
     검증용 훅
     ------------------------------------------------------------ */
  var TESTS = {
    state: function () {
      return {
        screen: S.screen, mode: S.mode, stage: S.stage, drops: S.drops.slice(),
        score: CMS.currentScore(), running: S.running,
        cleared: JSON.parse(JSON.stringify(S.cleared)), dex: JSON.parse(JSON.stringify(S.dex)),
        best: S.best, muted: S.muted, infLeft: S.infLeft, infScore: S.infScore,
        combo: S.combo, roundNo: S.roundNo,
        target: S.target ? { name: S.target.name, hex: S.target.hex, stageNo: S.target.stageNo } : null,
        overlay: !$('result').hidden
      };
    },
    addPigment: function (id) { var r = CMS.addPigment(id); renderMix(); return r; },
    undo: function () { var r = CMS.undo(); renderMix(); return r; },
    clear: function () { var r = CMS.clearBowl(); renderMix(); return r; },
    submit: function () { lastSubmitted = false; doSubmit(); return CMS.S.lastResult; },
    startStage: function (no) { startStage(no); return TESTS.state(); },
    startInfinite: function () { startInfinite(); return TESTS.state(); },
    playRecipe: function (recipe) {
      CMS.clearBowl();
      var order = [];
      CMS.PID.forEach(function (id) { for (var i = 0; i < (recipe[id] || 0); i++) order.push(id); });
      order.forEach(function (id) { CMS.addPigment(id); });
      renderMix();
      return { drops: S.drops.slice(), score: CMS.currentScore(), hex: CMS.currentMix().hex };
    },
    goHome: goHome,
    openSelect: openSelect,
    openDex: openDex,
    closeOverlays: function () {
      $('result').hidden = true; $('dex').hidden = true; $('help').hidden = true;
    },
    layout: function () {
      function box(sel) {
        var n = document.querySelector(sel);
        if (!n) return null;
        var r = n.getBoundingClientRect();
        var visible = r.width > 0 && r.height > 0;
        return { x: r.left, y: r.top, w: r.width, h: r.height, visible: visible };
      }
      var tubes = [];
      document.querySelectorAll('.tube').forEach(function (b) {
        var r = b.getBoundingClientRect();
        tubes.push({ id: b.getAttribute('data-pig'), x: r.left, y: r.top, w: r.width, h: r.height });
      });
      return {
        viewport: { w: innerWidth, h: innerHeight },
        top: box('.play-top'),
        target: box('.target-card'),
        score: box('.score-card'),
        bowl: box('#bowl'),
        chips: box('#recipe-chips'),
        tools: box('.tools-row'),
        tubes: box('#tubes'),
        submit: box('#btn-submit'),
        tubeItems: tubes,
        infbar: box('#infinite-bar'),
        app: box('#app'),
        doc: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight }
      };
    },
    text: function (sel) { var n = document.querySelector(sel); return n ? n.textContent : null; },
    selfCheck: function () {
      var out = [];
      function t(name, ok, detail) { out.push({ name: name, ok: !!ok, detail: detail == null ? '' : String(detail) }); }

      var ry = CMS.mix({ red: 1, yellow: 1 });
      var yb = CMS.mix({ yellow: 1, blue: 1 });
      var rb = CMS.mix({ red: 1, blue: 1 });
      var rw = CMS.mix({ red: 1, white: 1 });

      function hueOf(m) { return m.hsl[0]; }
      t('빨강+노랑 = 주황 계열', Math.abs(hueOf(ry) - 26) < 12, ry.hex + ' h' + Math.round(hueOf(ry)));
      t('노랑+파랑 = 초록 계열', hueOf(yb) > 90 && hueOf(yb) < 160, yb.hex + ' h' + Math.round(hueOf(yb)));
      t('빨강+파랑 = 보라 계열', hueOf(rb) > 250 && hueOf(rb) < 320, rb.hex + ' h' + Math.round(hueOf(rb)));
      t('빨강+하양 = 분홍 계열', rw.rgb[0] > 0.7 && rw.rgb[2] > 0.4 && rw.hsl[2] > 0.6, rw.hex);
      t('노랑+파랑은 회색이 아님', yb.hsl[1] > 0.3 && yb.rgb[1] > yb.rgb[0] && yb.rgb[1] > yb.rgb[2], yb.hex);
      t('세 원색 = 무채색', CMS.mix({ red: 1, yellow: 1, blue: 1 }).hsl[1] < 0.02,
        CMS.mix({ red: 1, yellow: 1, blue: 1 }).hex);
      t('검정이 섞이면 어두워짐', CMS.mix({ red: 1, black: 1 }).hsl[2] < CMS.mix({ red: 1 }).hsl[2], '');
      t('하양이 섞이면 밝아짐', CMS.mix({ red: 1, white: 1 }).hsl[2] > CMS.mix({ red: 1 }).hsl[2], '');
      t('같은 레시피 = 100%', Math.abs(CMS.matchScore(ry.rgb, ry.rgb) - 100) < 1e-9, '');
      t('먼 색은 낮은 점수', CMS.matchScore(ry.rgb, yb.rgb) < 70, Math.round(CMS.matchScore(ry.rgb, yb.rgb)));
      t('별 기준', CMS.stars(88) === 1 && CMS.stars(94) === 2 && CMS.stars(98) === 3 && CMS.stars(87) === 0, '');
      t('스테이지 36개', CMS.STAGES.length === 36, CMS.STAGES.length);
      t('1~5탄은 2방울', CMS.STAGES.slice(0, 5).every(function (s) { return s.drops === 2; }), '');
      return out;
    },
    saveState: function () {
      return { cleared: S.cleared, dex: S.dex, best: S.best, muted: S.muted };
    },
    reset: function () { CMS.resetAll(); renderAll(); renderStageGrid(); }
  };

  window.CMS_TEST = TESTS;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
