/* ==========================================================================
   비트 탭 리듬 · BEAT TAP RHYTHM — 화면 · 사운드 · 입력
   코어(core.js)의 판정 엔진 위에 파스텔 아케이드 캔버스와 Web Audio 를 얹는다.
   © 2026 청솔제이 (CSJLABS)
   ========================================================================== */
(function () {
  "use strict";

  var B = window.BEAT;
  var T = B.T;
  var $ = function (id) { return document.getElementById(id); };

  var LANE_COLORS = ["#ff9d8a", "#ffd166", "#5fe0c0", "#6cc6ff"];
  var LANE_DARK = ["#ee7c69", "#e9b342", "#34c1a2", "#3ea6dc"];

  /* ---------------- 상태 ---------------- */
  var state = {
    screen: "home", songId: null, chart: null, run: null,
    playing: false, paused: false, ended: false,
    clockStart: 0, clockMode: "perf", pausedAt: 0,
    music: [], musicIdx: 0,
    effects: [], particles: [],
    best: {}, muted: false,
    lastJudgeRef: null, judgeSeq: 0,
    feverWas: false, comboShown: 0,
    result: null, resultReason: "finish", finalTime: 0,
    laneCount: 4, countText: ""
  };

  /* ---------------- 저장 ---------------- */
  var STORE_KEY = "beattap.v1";

  function loadStore() {
    var data = { best: {}, muted: false };
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      if (raw) {
        var obj = JSON.parse(raw);
        if (obj && typeof obj === "object") {
          if (obj.best && typeof obj.best === "object") data.best = obj.best;
          data.muted = !!obj.muted;
        }
      }
    } catch (e) { /* 저장소가 없어도 게임은 돈다 */ }
    return data;
  }

  function saveStore() {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify({ best: state.best, muted: state.muted }));
    } catch (e) { /* 무시 */ }
  }

  /* ---------------- 사운드 (Web Audio 합성) ---------------- */
  var Audio = (function () {
    var ctx = null, master = null, musicBus = null, sfxBus = null, noiseBuf = null;

    function makeNoise(context) {
      var len = Math.floor(context.sampleRate * 0.8);
      var buf = context.createBuffer(1, len, context.sampleRate);
      var d = buf.getChannelData(0);
      var seed = 12345;
      for (var i = 0; i < len; i++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        d[i] = (seed / 0x3fffffff) - 1;
      }
      return buf;
    }

    function ensure() {
      if (ctx) {
        if (ctx.state === "suspended") { try { ctx.resume(); } catch (e) {} }
        return ctx;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = state.muted ? 0 : 0.85;
        master.connect(ctx.destination);
        musicBus = ctx.createGain();
        musicBus.gain.value = 0.8;
        musicBus.connect(master);
        sfxBus = ctx.createGain();
        sfxBus.gain.value = 0.95;
        sfxBus.connect(master);
        noiseBuf = makeNoise(ctx);
      } catch (e) { ctx = null; }
      return ctx;
    }

    function resume() { var c = ensure(); if (c && c.state === "suspended") { try { c.resume(); } catch (e) {} } }
    function ready() { return !!(ctx && ctx.state === "running" && !state.muted); }
    function now() { return ctx ? ctx.currentTime : 0; }

    function env(g, when, peak, attack, decay) {
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(peak, when + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, when + attack + decay);
    }

    function kick(when) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(148, when);
      o.frequency.exponentialRampToValueAtTime(46, when + 0.13);
      env(g, when, 0.85, 0.004, 0.24);
      o.connect(g); g.connect(musicBus);
      o.start(when); o.stop(when + 0.3);
    }

    function snare(when) {
      var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf;
      f.type = "highpass"; f.frequency.value = 1300;
      env(g, when, 0.22, 0.003, 0.13);
      s.connect(f); f.connect(g); g.connect(musicBus);
      s.start(when); s.stop(when + 0.2);
      var o = ctx.createOscillator(), og = ctx.createGain();
      o.type = "triangle"; o.frequency.setValueAtTime(196, when);
      env(og, when, 0.1, 0.002, 0.08);
      o.connect(og); og.connect(musicBus);
      o.start(when); o.stop(when + 0.12);
    }

    function hat(when, gain) {
      var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf;
      f.type = "highpass"; f.frequency.value = 7600;
      env(g, when, gain || 0.055, 0.001, 0.045);
      s.connect(f); f.connect(g); g.connect(musicBus);
      s.start(when); s.stop(when + 0.07);
    }

    function bass(when, f, dur) {
      var o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
      o.type = "triangle"; o.frequency.value = f;
      lp.type = "lowpass"; lp.frequency.value = 460; lp.Q.value = 0.9;
      env(g, when, 0.26, 0.008, dur || 0.3);
      o.connect(lp); lp.connect(g); g.connect(musicBus);
      o.start(when); o.stop(when + (dur || 0.3) + 0.08);
    }

    function pad(when, f, dur) {
      var lp = ctx.createBiquadFilter(), g = ctx.createGain();
      lp.type = "lowpass"; lp.frequency.value = 1250; lp.Q.value = 0.5;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(0.05, when + 0.06);
      g.gain.linearRampToValueAtTime(0.032, when + dur * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      lp.connect(g); g.connect(musicBus);
      [1, 1.25, 1.5].forEach(function (m) {
        var o = ctx.createOscillator(), og = ctx.createGain();
        o.type = "triangle"; o.frequency.value = f * m;
        og.gain.value = 0.5;
        o.connect(og); og.connect(lp);
        o.start(when); o.stop(when + dur + 0.05);
      });
    }

    function lead(when, f, dur) {
      var g = ctx.createGain(), lp = ctx.createBiquadFilter();
      lp.type = "lowpass"; lp.frequency.value = 3400; lp.Q.value = 0.6;
      env(g, when, 0.062, 0.006, dur || 0.16);
      lp.connect(g); g.connect(musicBus);
      var a = ctx.createOscillator(), b = ctx.createOscillator();
      a.type = "triangle"; a.frequency.value = f;
      b.type = "sine"; b.frequency.value = f * 2.004;
      var bg = ctx.createGain(); bg.gain.value = 0.28;
      a.connect(lp); b.connect(bg); bg.connect(lp);
      a.start(when); b.start(when);
      a.stop(when + (dur || 0.16) + 0.06); b.stop(when + (dur || 0.16) + 0.06);
    }

    function tick(when, high) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = high ? 1320 : 880;
      env(g, when, 0.12, 0.002, 0.05);
      o.connect(g); g.connect(sfxBus);
      o.start(when); o.stop(when + 0.08);
    }

    /* --- 즉시 효과음 --- */
    function sfx(kind, lane) {
      if (!ready()) return;
      var when = ctx.currentTime + 0.001;
      var f = [523.25, 587.33, 659.25, 783.99][lane % 4];
      if (kind === "perfect") {
        blip(when, f * 2, 0.16, 0.16, "sine");
        blip(when + 0.03, f * 3, 0.12, 0.12, "sine");
      } else if (kind === "good") {
        blip(when, f * 1.5, 0.13, 0.12, "triangle");
      } else if (kind === "miss") {
        blip(when, 150, 0.14, 0.18, "sawtooth", 90);
      } else if (kind === "hold") {
        blip(when, f * 2.5, 0.11, 0.2, "sine");
      } else if (kind === "fever") {
        [0, 0.07, 0.14, 0.21].forEach(function (d, i) {
          blip(when + d, 660 * Math.pow(2, i / 4), 0.11, 0.16, "triangle");
        });
      } else {
        blip(when, 320, 0.045, 0.035, "sine");
      }
    }

    function blip(when, f, gain, dur, type, toF) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || "sine";
      o.frequency.setValueAtTime(f, when);
      if (toF) o.frequency.exponentialRampToValueAtTime(toF, when + dur);
      env(g, when, gain, 0.003, dur);
      o.connect(g); g.connect(sfxBus);
      o.start(when); o.stop(when + dur + 0.05);
    }

    function play(kind, when, f, dur) {
      if (!ctx) return false;
      if (kind === "kick") kick(when);
      else if (kind === "snare") snare(when);
      else if (kind === "hat") hat(when, 0.05);
      else if (kind === "bass") bass(when, f, dur);
      else if (kind === "pad") pad(when, f, dur);
      else if (kind === "lead") lead(when, f, dur);
      else if (kind === "tick") tick(when, true);
      else if (kind === "ticklo") tick(when, false);
      return true;
    }

    function setMusic(level, immediate) {
      if (!ctx) return;
      var t = ctx.currentTime;
      musicBus.gain.cancelScheduledValues(t);
      if (immediate) musicBus.gain.setValueAtTime(level, t);
      else musicBus.gain.linearRampToValueAtTime(level, t + 0.25);
    }

    function setMuted(m) {
      if (!ctx) return;
      master.gain.linearRampToValueAtTime(m ? 0 : 0.85, ctx.currentTime + 0.08);
    }

    return {
      ensure: ensure, resume: resume, ready: ready, now: now,
      play: play, sfx: sfx, setMusic: setMusic, setMuted: setMuted,
      get ctx() { return ctx; }
    };
  })();

  /* ---------------- 화면 전환 ---------------- */
  function show(name) {
    state.screen = name;
    var screens = document.querySelectorAll(".screen");
    for (var i = 0; i < screens.length; i++) {
      screens[i].classList.toggle("active", screens[i].id === "screen-" + name);
    }
    if (name === "select") renderSongList();
    if (name === "home") renderHomeBest();
  }

  /* ---------------- 홈 / 곡 목록 ---------------- */
  function bestOverall() {
    var best = null;
    B.SONGS.forEach(function (song) {
      var rec = state.best[song.id];
      if (!rec) return;
      if (!best || (rec.score || 0) > (best.rec.score || 0)) best = { song: song, rec: rec };
    });
    return best;
  }

  function renderHomeBest() {
    var el = $("home-best");
    var b = bestOverall();
    if (!b) {
      el.innerHTML = "아직 기록이 없어요 · 첫 곡을 눌러보세요";
      return;
    }
    el.innerHTML = "최고 기록 <b>" + b.rec.grade + "</b> · " + b.song.title + " · " +
      Number(b.rec.score || 0).toLocaleString("ko-KR") + "점";
  }

  function stars(n) {
    var s = "";
    for (var i = 0; i < 3; i++) s += i < n ? "★" : "☆";
    return s;
  }

  function renderSongList() {
    var list = $("song-list");
    list.innerHTML = "";
    B.SONGS.forEach(function (song, i) {
      var rec = state.best[song.id];
      var card = document.createElement("button");
      card.type = "button";
      card.className = "song-card";
      card.dataset.song = song.id;
      card.style.setProperty("--accent", song.accent);
      card.style.setProperty("--soft", song.soft);
      card.innerHTML =
        '<span class="song-index">' + (i + 1) + '</span>' +
        '<span class="song-main">' +
          '<span class="song-name"><b>' + song.title + '</b>' +
            '<span class="song-tag">' + song.tag + '</span></span>' +
          '<span class="song-en">' + song.en + '</span>' +
          '<span class="song-meta"><span class="stars">' + stars(song.stars) + '</span>' +
            '<span>' + song.bpm + " BPM</span>" +
            '<span class="lanes">' + song.lanes + "레인" + (song.endless ? " · 무한" : "") + '</span></span>' +
        '</span>' +
        '<span class="song-right">' +
          (rec
            ? '<span class="song-best-grade">' + rec.grade + '</span>' +
              '<span class="song-best-score">' + Number(rec.score || 0).toLocaleString("ko-KR") + '</span>'
            : '<span class="song-best-grade empty">–</span><span class="song-best-score">NEW</span>') +
        '</span>' +
        '<span class="song-go">▶</span>';
      card.addEventListener("click", function () { startPlay(song.id); });
      list.appendChild(card);
    });
    $("select-total").textContent = B.SONGS.length + "곡";
  }

  /* ---------------- 곡 시작 ---------------- */
  function startPlay(id, seed) {
    Audio.ensure();
    Audio.resume();

    var song = B.songById(id);
    var useSeed = (seed === undefined || seed === null)
      ? (song.endless ? (Date.now() % 90000) : undefined)
      : seed;

    state.songId = id;
    state.run = B.createRun(id, { seed: useSeed });
    state.chart = state.run.chart;
    state.ended = false;
    state.paused = false;
    state.playing = true;
    state.effects = [];
    state.particles = [];
    state.lastJudgeRef = null;
    state.feverWas = false;
    state.comboShown = 0;
    state.result = null;
    state.laneCount = state.chart.lanes;
    state.music = buildMusic(state.chart);
    state.musicIdx = 0;

    state.clockMode = (Audio.ctx && Audio.ctx.state === "running") ? "audio" : "perf";
    state.clockStart = clockNow();

    Audio.setMuted(state.muted);
    Audio.setMusic(0.8, true);

    setupPads(state.chart.lanes);
    $("hud-title").textContent = song.title;
    $("hud-en").textContent = song.en;
    $("hud-score").textContent = "0";
    $("combo").classList.remove("on");
    $("combo-num").textContent = "0";
    $("judge").classList.remove("show");
    $("fever-frame").classList.remove("on");
    $("fever-badge").classList.remove("on");
    $("count-in").classList.remove("on");
    $("progress").querySelector("i").style.width = "0%";
    $("fever-meter").querySelector("i").style.width = "0%";

    show("play");
    resize();
    // 화면 전환 뒤 한 번 더 (레이아웃 확정 후)
    window.setTimeout(resize, 40);
  }

  function clockNow() {
    if (state.clockMode === "audio" && Audio.ctx) return Audio.ctx.currentTime;
    return performance.now() / 1000;
  }

  function songTime() {
    if (!state.playing && !state.paused) return 0;
    return clockNow() - state.clockStart;
  }

  /* ---------------- 패드 / 입력 ---------------- */
  function setupPads(lanes) {
    var pads = $("pads");
    pads.innerHTML = "";
    pads.style.setProperty("--lanes", lanes);
    var keys = B.LANE_KEYS[lanes] || B.LANE_KEYS[4];
    for (var i = 0; i < lanes; i++) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "pad";
      b.dataset.lane = String(i);
      b.style.setProperty("--lane", LANE_COLORS[i]);
      b.setAttribute("aria-label", (i + 1) + "번 레인");
      b.innerHTML = '<span class="key">' + keys[i] + '</span><span class="hit-ring"></span>';
      b.addEventListener("pointerdown", onPadDown);
      b.addEventListener("pointerup", onPadUp);
      b.addEventListener("pointercancel", onPadUp);
      b.addEventListener("lostpointercapture", onPadUp);
      b.addEventListener("contextmenu", function (e) { e.preventDefault(); });
      pads.appendChild(b);
    }
  }

  function laneOfPad(el) {
    var p = el.closest ? el.closest(".pad") : null;
    return p ? parseInt(p.dataset.lane, 10) : -1;
  }

  var heldPointers = {};

  function onPadDown(e) {
    e.preventDefault();
    Audio.resume();
    var pad = e.currentTarget;
    var lane = laneOfPad(pad);
    if (lane < 0) return;
    heldPointers[e.pointerId] = lane;
    pad.classList.add("down");
    try { pad.setPointerCapture(e.pointerId); } catch (err) {}
    pressLane(lane);
  }

  function onPadUp(e) {
    var lane = heldPointers[e.pointerId];
    if (lane === undefined) lane = laneOfPad(e.currentTarget);
    delete heldPointers[e.pointerId];
    var pad = document.querySelector('.pad[data-lane="' + lane + '"]');
    if (pad) pad.classList.remove("down");
    if (lane >= 0) releaseLane(lane);
  }

  function keyLane(k) {
    var keys = B.LANE_KEYS[state.chart ? state.chart.lanes : 4] || B.LANE_KEYS[4];
    for (var i = 0; i < keys.length; i++) if (keys[i].toLowerCase() === k) return i;
    return -1;
  }

  window.addEventListener("keydown", function (e) {
    if (state.screen !== "play") return;
    if (e.key === "Escape") { togglePause(); return; }
    var lane = keyLane(e.key.toLowerCase());
    if (lane < 0) return;
    e.preventDefault();
    if (e.repeat) return;
    Audio.resume();
    var pad = document.querySelector('.pad[data-lane="' + lane + '"]');
    if (pad) pad.classList.add("down");
    pressLane(lane);
  });

  window.addEventListener("keyup", function (e) {
    if (state.screen !== "play") return;
    var lane = keyLane(e.key.toLowerCase());
    if (lane < 0) return;
    var pad = document.querySelector('.pad[data-lane="' + lane + '"]');
    if (pad) pad.classList.remove("down");
    releaseLane(lane);
  });

  function pressLane(lane) {
    if (state.screen !== "play" || !state.run || state.paused || state.ended) return;
    var now = songTime();
    if (now < 0) return;
    var res = B.press(state.run, lane, now);
    if (res) {
      Audio.sfx(res.kind, lane);
      flashPad(lane);
      addHitEffect(lane, res.kind);
    } else {
      Audio.sfx("tap", lane);
    }
    syncJudge();
  }

  function releaseLane(lane) {
    if (!state.run || state.ended || state.paused) return;
    var res = B.release(state.run, lane, songTime());
    if (res && res.kind === "hold") {
      Audio.sfx("hold", lane);
      addHitEffect(lane, "hold");
    }
  }

  function flashPad(lane) {
    var pad = document.querySelector('.pad[data-lane="' + lane + '"]');
    if (!pad) return;
    pad.classList.remove("flash");
    void pad.offsetWidth;
    pad.classList.add("flash");
  }

  /* ---------------- 판정 표시 ---------------- */
  function syncJudge() {
    var run = state.run;
    if (!run || !run.last || run.last === state.lastJudgeRef) return;
    state.lastJudgeRef = run.last;
    var last = run.last;
    var word = $("judge-word");
    var box = $("judge");
    if (last.kind === "miss") {
      word.textContent = "MISS";
      box.className = "miss";
    } else if (last.kind === "good") {
      word.textContent = "GOOD";
      box.className = "good";
    } else {
      word.textContent = last.mult > 1 ? "PERFECT ×2" : "PERFECT";
      box.className = "";
    }
    box.classList.remove("show");
    void box.offsetWidth;
    box.classList.add("show");

    if (last.kind === "miss" && last.lane >= 0) {
      var pad = document.querySelector('.pad[data-lane="' + last.lane + '"]');
      if (pad) {
        pad.style.filter = "saturate(0.5) brightness(0.96)";
        window.setTimeout(function () { pad.style.filter = ""; }, 130);
      }
    }
    updateCombo();
  }

  function updateCombo() {
    var run = state.run;
    if (!run) return;
    var el = $("combo");
    if (run.combo >= 2) {
      $("combo-num").textContent = run.combo;
      el.classList.add("on");
      if (run.combo !== state.comboShown) {
        el.classList.remove("on");
        void el.offsetWidth;
        el.classList.add("on");
      }
    } else {
      el.classList.remove("on");
    }
    state.comboShown = run.combo;
  }

  function updateFever(now) {
    var run = state.run;
    if (!run) return;
    if (run.feverActive && !state.feverWas) {
      Audio.sfx("fever", 0);
      $("fever-badge").classList.add("on");
    }
    if (!run.feverActive && state.feverWas) {
      $("fever-badge").classList.remove("on");
    }
    state.feverWas = run.feverActive;
    $("fever-frame").classList.toggle("on", run.feverActive);
    var meter = $("fever-meter").querySelector("i");
    if (run.feverActive) {
      var left = Math.max(0, run.feverEnd - now);
      meter.style.width = Math.max(4, (left / T.feverTime) * 100) + "%";
    } else {
      meter.style.width = Math.min(100, (run.feverMeter / T.feverNeed) * 100) + "%";
    }
  }

  function updateHud(now) {
    var run = state.run;
    if (!run || !state.chart) return;
    $("hud-score").textContent = Number(run.score).toLocaleString("ko-KR");
    var pct;
    if (state.chart.endless) {
      pct = ((now % 30) / 30) * 100;
    } else {
      pct = ((now - state.chart.lead) / (state.chart.duration - state.chart.lead - 2)) * 100;
    }
    $("progress").querySelector("i").style.width =
      Math.max(0, Math.min(100, pct)) + "%";
  }

  function updateCountIn(now) {
    var chart = state.chart;
    if (!chart) return;
    var beat = 60 / chart.bpm;
    var txt = "";
    if (now < chart.lead - 0.02) {
      var left = chart.lead - now;
      txt = left <= beat * 4.4 ? String(Math.max(1, Math.min(4, Math.ceil(left / beat)))) : "READY";
    } else if (now < chart.lead + 0.45) {
      txt = "GO!";
    }
    if (txt !== state.countText) {
      state.countText = txt;
      var el = $("count-in");
      el.textContent = txt;
      el.classList.toggle("on", !!txt);
    }
  }

  /* ---------------- 캔버스 ---------------- */
  var cvs = null, g2 = null, DPR = 1, W = 0, H = 0;

  function resize() {
    cvs = $("board");
    if (!cvs) return;
    g2 = cvs.getContext("2d");
    var rect = cvs.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2.5);
    W = Math.max(1, rect.width);
    H = Math.max(1, rect.height);
    cvs.width = Math.round(W * DPR);
    cvs.height = Math.round(H * DPR);
    g2.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function layout() {
    var lanes = state.laneCount || 4;
    var pad = Math.max(8, Math.min(22, W * 0.035));
    var w = (W - pad * 2) / lanes;
    return {
      lanes: lanes, x0: pad, w: w,
      judgeY: H - 44,
      top: 8
    };
  }

  function roundRect(c, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.lineTo(x + w - rr, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rr);
    c.lineTo(x + w, y + h - rr);
    c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    c.lineTo(x + rr, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rr);
    c.lineTo(x, y + rr);
    c.quadraticCurveTo(x, y, x + rr, y);
    c.closePath();
  }

  function draw(now) {
    if (!g2 || !state.chart) return;
    var L = layout();
    g2.clearRect(0, 0, W, H);

    // 레인 우물
    for (var i = 0; i < L.lanes; i++) {
      var x = L.x0 + i * L.w;
      var g = g2.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "rgba(255,255,255,0.26)");
      g.addColorStop(0.55, "rgba(255,255,255,0.56)");
      g.addColorStop(1, "rgba(255,255,255,0.88)");
      roundRect(g2, x + 2, 0, L.w - 4, H - 2, 16);
      g2.fillStyle = g;
      g2.fill();
      g2.strokeStyle = "rgba(120,175,205,0.15)";
      g2.lineWidth = 1;
      g2.stroke();
      // 레인 상단 색 힌트
      var lg = g2.createLinearGradient(0, 0, 0, 46);
      lg.addColorStop(0, hexA(LANE_COLORS[i], 0.28));
      lg.addColorStop(1, hexA(LANE_COLORS[i], 0));
      roundRect(g2, x + 3, 0, L.w - 6, 46, 14);
      g2.fillStyle = lg;
      g2.fill();
    }

    drawJudgeLine(L);
    drawNotes(now, L);
    drawEffects(now, L);
  }

  function hexA(hex, a) {
    var h = hex.replace("#", "");
    var r = parseInt(h.slice(0, 2), 16);
    var g = parseInt(h.slice(2, 4), 16);
    var b = parseInt(h.slice(4, 6), 16);
    return "rgba(" + r + "," + g + "," + b + "," + a + ")";
  }

  function drawJudgeLine(L) {
    var y = L.judgeY;
    g2.save();
    g2.shadowColor = "rgba(90,190,220,0.5)";
    g2.shadowBlur = 14;
    g2.fillStyle = "rgba(255,255,255,0.96)";
    roundRect(g2, L.x0 + 4, y - 4, L.lanes * L.w - 8, 8, 4);
    g2.fill();
    g2.restore();
    for (var i = 0; i < L.lanes; i++) {
      var cx = L.x0 + i * L.w + L.w / 2;
      g2.fillStyle = hexA(LANE_COLORS[i], 0.9);
      g2.beginPath();
      g2.arc(cx, y, 4.5, 0, Math.PI * 2);
      g2.fill();
    }
  }

  function drawNotes(now, L) {
    var chart = state.chart;
    var travel = T.travel;
    var span = L.judgeY + 30;
    var yOf = function (dt) { return L.judgeY - (dt / travel) * span; };

    for (var i = 0; i < chart.notes.length; i++) {
      var n = state.run.notes[i];
      if (!n) continue;
      var dt = n.t - now;
      if (dt > travel + 0.12) break;
      if (n.hit === "miss") continue;
      if (n.hit && n.len === 0) continue;
      if (dt < -0.24 && !n.holding) continue;

      var lane = n.lane, x = L.x0 + lane * L.w;
      var w = L.w * 0.56;
      var cx = x + L.w / 2;
      var headY = yOf(dt);

      // 롱노트 몸통
      if (n.len > 0) {
        var tailY = yOf(n.t + n.len - now);
        var top = Math.min(headY, tailY);
        var bot = Math.max(headY, tailY);
        if (n.tail) { top = L.judgeY - 6; }
        bot = Math.min(bot, L.judgeY + 12);
        top = Math.max(top, -26);
        if (bot > top + 4) {
          roundRect(g2, cx - w * 0.36, top, w * 0.72, bot - top, 10);
          g2.fillStyle = hexA(LANE_COLORS[lane], 0.42);
          g2.fill();
          roundRect(g2, cx - w * 0.18, top + 3, w * 0.36, Math.max(4, bot - top - 6), 6);
          g2.fillStyle = hexA(LANE_COLORS[lane], 0.35);
          g2.fill();
        }
      }

      if (n.hit) continue; // 이미 친 롱노트 머리
      if (headY < -30 || headY > H + 30) continue;

      var hgt = Math.max(16, Math.min(24, L.w * 0.30));
      roundRect(g2, cx - w / 2, headY - hgt / 2, w, hgt, hgt / 2);
      var grd = g2.createLinearGradient(0, headY - hgt / 2, 0, headY + hgt / 2);
      grd.addColorStop(0, "#ffffff");
      grd.addColorStop(0.28, LANE_COLORS[lane]);
      grd.addColorStop(1, LANE_DARK[lane]);
      g2.fillStyle = grd;
      g2.shadowColor = hexA(LANE_COLORS[lane], 0.55);
      g2.shadowBlur = 10;
      g2.fill();
      g2.shadowBlur = 0;
      roundRect(g2, cx - w * 0.34, headY - hgt * 0.30, w * 0.68, hgt * 0.22, hgt * 0.11);
      g2.fillStyle = "rgba(255,255,255,0.75)";
      g2.fill();
    }
  }

  function drawEffects(now, L) {
    var keep = [];
    for (var i = 0; i < state.effects.length; i++) {
      var e = state.effects[i];
      var age = now - e.t0;
      if (age > 0.42) continue;
      keep.push(e);
      var k = age / 0.42;
      var cx = L.x0 + e.lane * L.w + L.w / 2;
      var y = L.judgeY;
      var color = LANE_COLORS[e.lane];
      g2.save();
      g2.globalAlpha = (1 - k) * 0.85;
      g2.strokeStyle = e.kind === "perfect" ? "#ffffff" : color;
      g2.lineWidth = 3 * (1 - k) + 1;
      g2.beginPath();
      g2.arc(cx, y, 8 + k * (L.w * 0.5), 0, Math.PI * 2);
      g2.stroke();
      g2.globalAlpha = (1 - k) * 0.5;
      g2.strokeStyle = color;
      g2.beginPath();
      g2.arc(cx, y, 4 + k * (L.w * 0.34), 0, Math.PI * 2);
      g2.stroke();
      g2.restore();
    }
    state.effects = keep;

    var keepP = [];
    for (var j = 0; j < state.particles.length; j++) {
      var p = state.particles[j];
      var a = (now - p.t0) / 0.6;
      if (a > 1) continue;
      keepP.push(p);
      var px = p.x + p.vx * (now - p.t0);
      var py = p.y + p.vy * (now - p.t0) + 220 * Math.pow(now - p.t0, 2);
      g2.globalAlpha = 1 - a;
      g2.fillStyle = p.color;
      g2.beginPath();
      g2.arc(px, py, p.r * (1 - a * 0.5), 0, Math.PI * 2);
      g2.fill();
      g2.globalAlpha = 1;
    }
    state.particles = keepP;
  }

  function addHitEffect(lane, kind) {
    var now = songTime();
    state.effects.push({ lane: lane, kind: kind, t0: now });
    if (kind === "miss") return;
    var L = layout();
    var cx = L.x0 + lane * L.w + L.w / 2;
    var count = kind === "perfect" ? 7 : 4;
    for (var i = 0; i < count; i++) {
      var ang = -Math.PI / 2 + (i - (count - 1) / 2) * 0.5 + (i % 2 ? 0.2 : -0.1);
      var sp = 90 + (i % 3) * 40;
      state.particles.push({
        x: cx, y: L.judgeY - 4,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        r: 3 + (i % 3), t0: now,
        color: i % 2 ? "#ffffff" : LANE_COLORS[lane]
      });
    }
  }

  /* ---------------- 음악 ---------------- */
  function buildMusic(chart) {
    var ev = [];
    var beat = 60 / chart.bpm;
    var barDur = chart.barDur;
    var roots = [130.81, 196.0, 220.0, 174.61];
    var scale = [0, 2, 4, 7, 9, 12, 14, 16];

    // 카운트인 (마지막 4박)
    for (var c = 4; c >= 1; c--) {
      ev.push({ t: chart.lead - c * beat, k: c === 4 ? "ticklo" : "tick" });
    }

    for (var b = 0; b < chart.bars; b++) {
      var t0 = chart.lead + b * barDur;
      var root = roots[b % 4];
      ev.push({ t: t0, k: "pad", f: root, d: barDur * 0.96 });
      ev.push({ t: t0, k: "bass", f: root / 2, d: 0.34 });
      ev.push({ t: t0 + 2 * beat, k: "bass", f: root / 2, d: 0.3 });
      for (var h = 0; h < 8; h++) ev.push({ t: t0 + h * beat / 2, k: "hat" });
      ev.push({ t: t0, k: "kick" });
      ev.push({ t: t0 + 2 * beat, k: "kick" });
      if (chart.bpm >= 128) ev.push({ t: t0 + 3.5 * beat, k: "kick" });
      ev.push({ t: t0 + beat, k: "snare" });
      ev.push({ t: t0 + 3 * beat, k: "snare" });
    }

    var seen = {};
    for (var i = 0; i < chart.notes.length; i++) {
      var n = chart.notes[i];
      var key = n.t.toFixed(4);
      if (seen[key]) continue;
      seen[key] = 1;
      var deg = (n.lane * 2 + Math.floor(n.t / beat)) % scale.length;
      var f = 523.25 * Math.pow(2, scale[deg] / 12);
      ev.push({ t: n.t, k: "lead", f: f, d: 0.17 });
      if (n.len > 0) ev.push({ t: n.t + n.len, k: "lead", f: f * 1.5, d: 0.22 });
    }

    ev.sort(function (a, b) { return a.t - b.t; });
    return ev;
  }

  function scheduleMusic(now) {
    if (!state.music.length) return;
    if (!Audio.ready()) {
      while (state.musicIdx < state.music.length &&
             state.music[state.musicIdx].t < now - 0.5) state.musicIdx++;
      return;
    }
    var horizon = now + 0.3;
    while (state.musicIdx < state.music.length && state.music[state.musicIdx].t <= horizon) {
      var e = state.music[state.musicIdx++];
      if (e.t < now - 0.08) continue;
      var when = Audio.ctx.currentTime + Math.max(0, e.t - now);
      Audio.play(e.k, when, e.f, e.d);
    }
  }

  /* ---------------- 진행 / 종료 ---------------- */
  function endRun(reason) {
    if (state.ended || !state.run) return;
    state.ended = true;
    state.resultReason = reason;
    state.finalTime = Math.max(0, songTime());
    state.playing = false;
    var s = reason === "gameover" ? B.summary(state.run) : B.finish(state.run);
    s.time = state.finalTime;
    s.endless = !!state.chart.endless;
    s.songTitle = B.songById(state.songId).title;
    var meta = recordBest(s);
    s.isNew = meta.isNew;
    s.prev = meta.prev;
    state.result = s;
    Audio.setMusic(0.0);
    showResult(s);
  }

  function recordBest(s) {
    var prev = state.best[s.songId] || null;
    var isNew;
    if (state.chart.endless) isNew = !prev || (s.time || 0) > (prev.time || 0);
    else isNew = !prev || (s.score || 0) > (prev.score || 0);
    if (isNew) {
      state.best[s.songId] = {
        score: s.score, grade: s.grade, maxCombo: s.maxCombo,
        acc: s.accuracy, time: Math.round(s.time * 10) / 10
      };
      saveStore();
    }
    return { isNew: isNew, prev: prev };
  }

  function showResult(s) {
    var song = B.songById(s.songId);
    var grade = s.grade;
    $("result-kicker").textContent = state.resultReason === "gameover"
      ? "무한 모드 종료"
      : (s.cleared ? "곡 완주!" : "아쉬워요");
    $("grade-badge").dataset.grade = grade;
    $("grade-letter").textContent = grade;
    $("result-song").textContent = song.title + " · " + song.en;
    $("stat-acc").textContent = Math.round(s.accuracy * 1000) / 10 + "%";
    $("stat-score").textContent = Number(s.score).toLocaleString("ko-KR");
    $("stat-combo").textContent = s.maxCombo;
    $("stat-perfect").textContent = s.perfect;
    $("stat-good").textContent = s.good;
    $("stat-miss").textContent = s.miss;

    var msg;
    if (state.resultReason === "gameover") {
      msg = "미스 5번으로 끝났어요 · " + s.time.toFixed(1) + "초 버텼어요";
    } else if (grade === "S") msg = "완벽에 가까워요! 손끝이 음악이 됐어요 ✨";
    else if (grade === "A") msg = "아주 좋아요! 리듬을 잘 타고 있어요";
    else if (grade === "B") msg = "잘했어요! 한 번 더 치면 더 올라가요";
    else if (grade === "C") msg = "클리어! 다음엔 콤보를 이어봐요";
    else msg = "조금만 더! 노트에 맞춰 가볍게 톡톡";
    $("result-msg").textContent = msg;

    var bestEl = $("result-best");
    if (s.isNew) {
      bestEl.textContent = state.chart.endless
        ? "신기록! 최고 " + s.time.toFixed(1) + "초"
        : "신기록! 최고 " + Number(s.score).toLocaleString("ko-KR") + "점";
      bestEl.className = "result-best best-new";
    } else if (s.prev) {
      bestEl.textContent = state.chart.endless
        ? "최고 기록 " + (s.prev.time || 0).toFixed(1) + "초"
        : "최고 기록 " + s.prev.grade + " · " + Number(s.prev.score || 0).toLocaleString("ko-KR") + "점";
      bestEl.className = "result-best";
    } else {
      bestEl.textContent = "";
      bestEl.className = "result-best";
    }

    show("result");
  }

  /* ---------------- 일시정지 / 오버레이 ---------------- */
  function openOverlay(title, body, actions) {
    $("ov-title").textContent = title;
    $("ov-body").textContent = body;
    var box = $("ov-actions");
    box.innerHTML = "";
    actions.forEach(function (a) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = a.label;
      if (a.primary) btn.className = "primary";
      btn.dataset.act = a.action;
      btn.addEventListener("click", function () {
        if (a.action === "resume") resumeGame();
        else if (a.action === "restart") { closeOverlay(); startPlay(state.songId); }
        else if (a.action === "quit") { closeOverlay(); quitGame(); }
      });
      box.appendChild(btn);
    });
    $("overlay").classList.remove("hide");
  }

  function closeOverlay() { $("overlay").classList.add("hide"); }

  function togglePause() {
    if (state.screen !== "play" || state.ended) return;
    if (state.paused) resumeGame(); else pauseGame();
  }

  function pauseGame() {
    if (!state.playing || state.paused || state.ended) return;
    state.paused = true;
    state.pausedAt = songTime();
    Audio.setMusic(0.0);
    openOverlay("잠시 멈춤", "숨 한 번 고르고 이어서 가요.", [
      { label: "이어서 하기", action: "resume", primary: true },
      { label: "다시 시작", action: "restart" },
      { label: "그만두기", action: "quit" }
    ]);
  }

  function resumeGame() {
    if (!state.paused) { closeOverlay(); return; }
    state.clockStart = clockNow() - state.pausedAt;
    state.paused = false;
    state.pausedAt = 0;
    Audio.setMusic(0.8);
    // 일시정지 동안 지난 음악 이벤트는 건너뛴다
    while (state.musicIdx < state.music.length && state.music[state.musicIdx].t < songTime() - 0.05) {
      state.musicIdx++;
    }
    closeOverlay();
  }

  function quitGame() {
    state.playing = false;
    state.paused = false;
    state.ended = true;
    Audio.setMusic(0.0);
    show("select");
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden && state.screen === "play" && state.playing && !state.paused) pauseGame();
  });

  /* ---------------- 메인 루프 ---------------- */
  function frame() {
    window.requestAnimationFrame(frame);
    if (state.screen === "play" && state.run) {
      if (state.paused) {
        draw(Math.max(0, state.pausedAt));
        return;
      }
      if (!state.ended) {
        var now = songTime();
        if (now >= 0) {
          B.update(state.run, now);
          syncJudge();
          scheduleMusic(now);
          updateHud(now);
          updateFever(now);
          updateCountIn(now);
          if (state.run.ended) {
            endRun("gameover");
            return;
          }
          if (now >= state.chart.duration) {
            endRun("finish");
            return;
          }
        }
        draw(Math.max(0, now));
      }
    }
  }

  /* ---------------- 버튼 연결 ---------------- */
  function bind() {
    $("btn-start").addEventListener("click", function () {
      Audio.ensure(); Audio.resume();
      startPlay("breeze");
    });
    $("btn-select").addEventListener("click", function () { show("select"); });
    $("btn-select-back").addEventListener("click", function () { show("home"); });
    $("btn-pause").addEventListener("click", togglePause);
    $("btn-retry").addEventListener("click", function () { startPlay(state.songId); });
    $("btn-songs").addEventListener("click", function () { show("select"); });
    $("btn-home").addEventListener("click", function () { show("home"); });
    $("btn-sound").addEventListener("click", function () { toggleMute(); });

    // 캔버스 직접 탭 (패드 밖 상단 영역에서도)
    var board = $("board");
    var boardPointers = {};
    board.addEventListener("pointerdown", function (e) {
      if (!state.run) return;
      Audio.resume();
      var lane = laneAtX(e.clientX);
      if (lane < 0) return;
      boardPointers[e.pointerId] = lane;
      pressLane(lane);
    });
    var up = function (e) {
      var lane = boardPointers[e.pointerId];
      if (lane === undefined) return;
      delete boardPointers[e.pointerId];
      releaseLane(lane);
    };
    board.addEventListener("pointerup", up);
    board.addEventListener("pointercancel", up);

    window.addEventListener("resize", function () { if (state.screen === "play") resize(); });
    if (window.ResizeObserver) {
      new ResizeObserver(function () { if (state.screen === "play") resize(); }).observe($("board-wrap"));
    }
  }

  function laneAtX(clientX) {
    if (!state.chart) return -1;
    var rect = $("board").getBoundingClientRect();
    var L = layout();
    var x = clientX - rect.left;
    var lane = Math.floor((x - L.x0) / L.w);
    if (lane < 0 || lane >= state.laneCount) return -1;
    return lane;
  }

  function toggleMute() {
    state.muted = !state.muted;
    Audio.ensure();
    Audio.setMuted(state.muted);
    saveStore();
    var b = $("btn-sound");
    b.classList.toggle("muted", state.muted);
    b.setAttribute("aria-label", state.muted ? "소리 켜기" : "소리 끄기");
  }

  /* ---------------- 검증 훅 ---------------- */
  window.BEAT_TEST = {
    screen: function () { return state.screen; },
    now: function () { return songTime(); },
    start: function (id, seed) { startPlay(id, seed); },
    aim: function () {
      if (!state.run) return null;
      var a = B.aim(state.run, songTime());
      if (!a) return null;
      return { lane: a.lane, t: a.t, dt: a.dt, len: a.len, index: a.index, now: songTime() };
    },
    tap: function (lane) { pressLane(lane); },
    lift: function (lane) { releaseLane(lane); },
    run: function () { return state.run ? B.summary(state.run) : null; },
    extra: function () {
      return {
        lanes: state.laneCount,
        chartTotal: state.chart ? state.chart.total : 0,
        ended: state.ended, paused: state.paused,
        score: state.run ? state.run.score : 0,
        combo: state.run ? state.run.combo : 0,
        mode: state.clockMode,
        muted: state.muted,
        screen: state.screen
      };
    },
    finish: function () { endRun("finish"); return state.result; },
    pause: function () { pauseGame(); },
    resume: function () { resumeGame(); },
    setTime: function (sec) { state.clockStart = clockNow() - sec; },
    chart: function (id, seed) { return B.buildChart(id, seed); },
    simulate: function (id, events, seed) {
      return B.simulate(id, events, seed === undefined ? undefined : { seed: seed });
    },
    best: function () { return state.best; },
    store: function () { return loadStore(); }
  };

  /* ---------------- 시작 ---------------- */
  function init() {
    var store = loadStore();
    state.best = store.best || {};
    state.muted = !!store.muted;
    bind();
    renderSongList();
    renderHomeBest();
    show("home");
    resize();
    confetti();
    window.requestAnimationFrame(frame);
  }

  function confetti() {
    var box = $("confetti");
    if (!box) return;
    var colors = ["#ffd166", "#ff9d9a", "#8fe6cf", "#8fd0f5", "#c3b4f7"];
    for (var i = 0; i < 16; i++) {
      var s = document.createElement("i");
      s.style.left = (4 + (i * 6.3) % 96) + "%";
      s.style.top = (6 + (i * 13) % 82) + "%";
      s.style.background = colors[i % colors.length];
      s.style.animationDelay = (-i * 0.7) + "s";
      s.style.transform = "rotate(" + (i * 23) + "deg)";
      box.appendChild(s);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
