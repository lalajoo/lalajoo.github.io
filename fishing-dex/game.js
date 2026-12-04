/* ==========================================================================
   손맛 낚시 도감 · REEL & CATCH — 화면 · 소리 · 입력
   core.js 의 상태를 그리고, 손가락 입력을 규칙으로 넘긴다.
   ========================================================================== */
(function () {
  "use strict";

  var Core = window.FishingCore;
  var T = Core.TUNING;
  var SAVE_KEY = "reel.catch.v1";
  var $ = function (id) { return document.getElementById(id); };

  /* ---------------------------------------------------------------- 저장 */
  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      return Core.sanitizeSave(raw ? JSON.parse(raw) : null);
    } catch (e) {
      return Core.newSave();
    }
  }

  var save = loadSave();
  var screen = "home";
  var run = null;
  var acc = 0;
  var lastPhase = "";
  var panelName = "";
  var resultTimer = 0;
  var failTimer = 0;
  var pendingResult = null;

  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* 사파리 프라이빗 */ }
  }

  /* ---------------------------------------------------------------- 소리 */
  var audio = { ctx: null, muted: save.muted === true, lastTick: 0 };

  function actx() {
    if (audio.muted) return null;
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    if (!audio.ctx) {
      try { audio.ctx = new C(); } catch (e) { return null; }
    }
    if (audio.ctx.state === "suspended") { audio.ctx.resume(); }
    return audio.ctx;
  }

  function tone(freq, dur, type, vol, when, slideTo) {
    var c = actx();
    if (!c) return;
    var t0 = c.currentTime + (when || 0);
    var o = c.createOscillator();
    var g = c.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(c.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, freq, when, q) {
    var c = actx();
    if (!c) return;
    var t0 = c.currentTime + (when || 0);
    var len = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, len, c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource();
    src.buffer = buf;
    var bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = freq || 900;
    bp.Q.value = q || 0.9;
    var g = c.createGain();
    g.gain.value = vol;
    src.connect(bp).connect(g).connect(c.destination);
    src.start(t0);
  }

  var sfx = {
    cast: function () { noise(0.22, 0.16, 1500, 0, 0.7); noise(0.12, 0.1, 2600, 0.05, 1.2); },
    splash: function () { noise(0.3, 0.22, 640, 0, 0.6); tone(220, 0.16, "sine", 0.1, 0, 90); },
    nibble: function () { tone(1180, 0.05, "triangle", 0.05, 0, 900); },
    bite: function () { tone(980, 0.09, "square", 0.09); tone(1420, 0.12, "square", 0.07, 0.06); },
    reel: function (tension) {
      var c = actx(); if (!c) return;
      if (c.currentTime - audio.lastTick < 0.085) return;
      audio.lastTick = c.currentTime;
      noise(0.04, tension > 0.86 ? 0.09 : 0.05, tension > 0.86 ? 2400 : 1700, 0, 1.6);
    },
    snap: function () { noise(0.16, 0.24, 380, 0, 0.8); tone(300, 0.3, "sawtooth", 0.09, 0, 80); },
    miss: function () { tone(420, 0.16, "sine", 0.07, 0, 260); },
    land: function () {
      var seq = [523, 659, 784, 1046];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.22, "triangle", 0.1, i * 0.075);
    },
    big: function () {
      var seq = [659, 784, 988, 1046, 1318];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.26, "triangle", 0.11, i * 0.07);
    },
    coin: function () { tone(1046, 0.08, "triangle", 0.07); tone(1568, 0.1, "triangle", 0.06, 0.06); },
    tap: function () { tone(660, 0.05, "sine", 0.06); },
    unlock: function () { var s = [523, 784, 1046]; for (var i = 0; i < s.length; i++) tone(s[i], 0.2, "triangle", 0.09, i * 0.09); }
  };

  function applyMute() {
    document.body.classList.toggle("is-muted", audio.muted);
    save.muted = audio.muted;
    persist();
  }

  /* ---------------------------------------------------------------- 어종 그림 */
  function fishSVG(sp, opt) {
    opt = opt || {};
    var lk = !!opt.locked;
    var b = lk ? "#d3e3ea" : sp.body;
    var be = lk ? "#eaf4f8" : sp.belly;
    var f = lk ? "#bcd2dc" : sp.fin;
    var e = lk ? "#b1c8d2" : "#16303a";
    var s = '<svg viewBox="0 0 100 62" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">';
    var sh = sp.shape || "long";
    var eye = '<circle cx="72" cy="27" r="3.2" fill="#ffffff"/><circle cx="72.9" cy="27" r="1.7" fill="' + e + '"/>';
    var shine = '<ellipse cx="44" cy="22" rx="17" ry="6" fill="#ffffff" opacity="0.22"/>';
    var p;

    if (sh === "round" || sh === "cat" || sh === "angler") {
      s += '<path d="M17 32 L2 17 Q9 32 2 47 Z" fill="' + f + '"/>';
      s += '<ellipse cx="49" cy="33" rx="31" ry="19" fill="' + b + '"/>';
      s += '<path d="M28 41 Q48 53 74 39 Q58 49 42 48 Q33 47 28 41 Z" fill="' + be + '" opacity="0.9"/>';
      s += '<path d="M39 15 Q50 3 62 14 Q50 10 39 15 Z" fill="' + f + '"/>';
      s += '<path d="M45 46 Q39 57 51 57 Q48 49 57 45 Z" fill="' + f + '" opacity="0.85"/>';
      s += shine + eye;
      s += '<path d="M62 20 Q69 24 62 29" stroke="' + f + '" stroke-width="2" fill="none" opacity="0.55"/>';
      if (sh === "cat") {
        s += '<path d="M76 30 q10 -4 16 -1" stroke="' + f + '" stroke-width="1.6" fill="none"/>';
        s += '<path d="M76 34 q10 3 15 6" stroke="' + f + '" stroke-width="1.6" fill="none"/>';
        s += '<path d="M36 15 Q34 20 40 20" stroke="' + f + '" stroke-width="1.4" fill="none" opacity="0.7"/>';
      }
      if (sh === "angler") {
        s += '<path d="M60 13 Q66 2 76 8" stroke="' + f + '" stroke-width="2.2" fill="none"/>';
        s += '<circle cx="77" cy="9" r="4" fill="#ffe98f"/>';
        s += '<circle cx="77" cy="9" r="8" fill="#ffe98f" opacity="0.22"/>';
        s += '<path d="M70 38 l4 -4 l3 4 l4 -4 l3 4" stroke="#ffffff" stroke-width="2" fill="none" opacity="0.9"/>';
      }
    } else if (sh === "tuna" || sh === "shark" || sh === "marlin") {
      s += '<path d="M16 32 L0 18 Q8 32 0 46 Z" fill="' + f + '"/>';
      s += '<path d="M16 32 L0 18 Q8 32 0 46 Z" fill="' + b + '" opacity="0.35"/>';
      s += '<path d="M14 32 Q34 12 62 18 Q80 22 86 32 Q80 42 62 46 Q34 52 14 32 Z" fill="' + b + '"/>';
      s += '<path d="M24 38 Q46 50 78 36 Q60 46 40 45 Q30 44 24 38 Z" fill="' + be + '" opacity="0.9"/>';
      s += '<path d="M48 18 Q54 4 66 15 Q56 13 48 18 Z" fill="' + f + '"/>';
      s += '<path d="M58 44 Q54 54 66 48 Q62 46 60 42 Z" fill="' + f + '" opacity="0.8"/>';
      s += shine + eye;
      if (sh === "marlin") {
        s += '<path d="M86 30 L100 24 L86 33 Z" fill="' + f + '"/>';
        s += '<path d="M50 17 Q58 -6 70 8 Q58 6 50 17 Z" fill="' + f + '" opacity="0.95"/>';
        s += '<path d="M30 32 h44" stroke="#ffffff" stroke-width="1.6" opacity="0.28"/>';
      }
      if (sh === "shark") {
        s += '<path d="M22 18 Q30 6 44 16 Q32 16 22 18 Z" fill="' + f + '"/>';
        s += '<path d="M86 32 Q92 26 96 30 Q92 32 90 34 Z" fill="' + be + '" opacity="0.8"/>';
      }
    } else if (sh === "ray") {
      s += '<path d="M8 32 Q26 6 50 12 Q74 6 92 32 Q74 58 50 50 Q26 58 8 32 Z" fill="' + b + '"/>';
      s += '<path d="M14 32 Q30 44 50 44 Q70 44 86 32 Q70 52 50 46 Q30 52 14 32 Z" fill="' + be + '" opacity="0.85"/>';
      s += '<path d="M50 12 Q58 2 66 14" stroke="' + f + '" stroke-width="3" fill="none" stroke-linecap="round"/>';
      s += '<circle cx="50" cy="26" r="2.6" fill="' + e + '"/><circle cx="58" cy="28" r="2.6" fill="' + e + '"/>';
      s += '<path d="M46 34 Q50 40 54 34" stroke="' + e + '" stroke-width="1.6" fill="none" opacity="0.6"/>';
      s += '<path d="M38 18 Q34 8 28 12" stroke="' + f + '" stroke-width="2" fill="none" opacity="0.8"/>';
    } else if (sh === "eel") {
      s += '<path d="M8 44 C22 14 40 52 56 26 C66 12 78 18 84 26" stroke="' + b + '" stroke-width="13" fill="none" stroke-linecap="round"/>';
      s += '<path d="M10 45 C24 20 40 50 56 29 C66 17 76 22 82 29" stroke="' + be + '" stroke-width="5" fill="none" stroke-linecap="round" opacity="0.75"/>';
      s += '<path d="M84 26 l12 -5 v11 z" fill="' + f + '"/>';
      s += '<path d="M30 30 l-4 -9 M46 34 l-1 -10 M62 22 l2 -9" stroke="' + f + '" stroke-width="2" stroke-linecap="round" opacity="0.75"/>';
      s += '<circle cx="78" cy="22" r="2.6" fill="#ffffff"/><circle cx="78.8" cy="22" r="1.4" fill="' + e + '"/>';
    } else if (sh === "squid") {
      s += '<path d="M50 6 C66 10 74 26 66 40 C60 50 40 50 34 40 C26 26 34 10 50 6 Z" fill="' + b + '"/>';
      s += '<path d="M42 22 C46 30 46 38 42 44 C38 38 38 28 42 22 Z" fill="' + be + '" opacity="0.5"/>';
      s += '<path d="M34 14 L24 4 L44 10 Z" fill="' + f + '"/><path d="M66 14 L76 4 L56 10 Z" fill="' + f + '"/>';
      p = [[40, 44], [46, 46], [52, 46], [58, 44], [44, 50], [56, 50]];
      for (var i = 0; i < p.length; i++) {
        s += '<path d="M' + p[i][0] + ' ' + p[i][1] + ' q' + (i % 2 ? 5 : -5) + ' 8 ' + (i % 2 ? -2 : 2) + ' 12" stroke="' + f + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>';
      }
      s += '<circle cx="42" cy="28" r="3.4" fill="#ffffff"/><circle cx="43" cy="28" r="1.8" fill="' + e + '"/>';
      s += '<circle cx="58" cy="28" r="3.4" fill="#ffffff"/><circle cx="59" cy="28" r="1.8" fill="' + e + '"/>';
    } else if (sh === "dragon") {
      s += '<path d="M10 46 C24 40 20 24 34 20 C48 16 44 34 58 30 C68 27 66 16 78 16" stroke="' + b + '" stroke-width="12" fill="none" stroke-linecap="round"/>';
      s += '<path d="M10 47 C24 42 20 26 34 22 C48 18 44 36 58 32 C68 29 66 18 78 18" stroke="' + be + '" stroke-width="4.5" fill="none" stroke-linecap="round" opacity="0.6"/>';
      s += '<path d="M22 28 l-8 -10 l10 3 M40 18 l-2 -11 l8 6 M60 26 l2 -10 l6 7" fill="' + f + '"/>';
      s += '<path d="M80 16 q8 -6 12 0 q-6 6 -12 0 z" fill="' + b + '"/>';
      s += '<circle cx="86" cy="14" r="2.4" fill="#ffffff"/><circle cx="86.6" cy="14" r="1.3" fill="' + e + '"/>';
      s += '<path d="M92 18 q6 4 2 9" stroke="' + f + '" stroke-width="2" fill="none"/>';
    } else {
      /* long — 잉어·고등어·송어 계열 */
      s += '<path d="M18 32 L2 18 Q10 32 2 46 Z" fill="' + f + '"/>';
      s += '<ellipse cx="50" cy="32" rx="33" ry="16" fill="' + b + '"/>';
      s += '<path d="M22 38 Q48 50 80 34 Q60 45 40 44 Q28 43 22 38 Z" fill="' + be + '" opacity="0.9"/>';
      s += '<path d="M40 17 Q52 6 64 16 Q52 13 40 17 Z" fill="' + f + '"/>';
      s += '<path d="M48 43 Q44 53 56 47 Q52 45 51 41 Z" fill="' + f + '" opacity="0.8"/>';
      s += shine + eye;
      s += '<path d="M66 22 Q72 26 66 31" stroke="' + f + '" stroke-width="1.8" fill="none" opacity="0.55"/>';
    }
    s += "</svg>";
    return s;
  }

  /* ---------------------------------------------------------------- 화면 전환 */
  var els = {};
  function bind() {
    els.home = $("screen-home");
    els.play = $("screen-play");
    els.canvas = $("scene");
    els.ctx = els.canvas.getContext("2d");
    els.overlay = $("overlay");
    els.panel = $("panel");
    els.panelTitle = $("panel-title");
    els.panelBody = $("panel-body");
    els.hint = $("hint");
    els.bite = $("bite-bubble");
    els.tenWrap = $("ten-wrap");
    els.tenFill = $("ten-fill");
    els.tenNeedle = $("ten-needle");
    els.tenState = $("ten-state");
    els.fever = $("fever-badge");
    els.feverX = $("fever-x");
    els.comboPill = $("combo-pill");
    els.comboN = $("combo-n");
    els.action = $("btn-action");
    els.toast = $("toast");
  }

  function showScreen(name) {
    screen = name;
    els.home.classList.toggle("is-on", name === "home");
    els.play.classList.toggle("is-on", name === "play");
    if (name === "play") { resize(); }
    document.body.classList.toggle("is-playing", name === "play");
  }

  /* ---------------------------------------------------------------- HUD */
  function zoneShort() {
    return Core.zone(save.zone).name;
  }

  function refreshHud() {
    $("chip-gold").innerHTML = '<i class="dot gold"></i><b>' + save.gold + '</b> 골드';
    $("chip-dex").innerHTML = '<i class="dot teal"></i>도감 <b>' + Core.dexCount(save) + '</b>/' + Core.SPECIES.length;
    $("chip-zone").innerHTML = '<i class="dot"></i><b>' + zoneShort() + '</b>';
    $("hud-gold").textContent = String(save.gold);
    $("hud-dex").textContent = String(Core.dexCount(save));
    var z = Core.zone(save.zone);
    $("hud-zone").textContent = z.name;
    $("hud-tag").textContent = z.tag;
    var fever = save.combo >= T.feverCombo;
    els.fever.classList.toggle("is-on", fever);
    els.comboPill.classList.toggle("is-on", save.combo >= 2 && !fever);
    els.comboN.textContent = String(save.combo);
    document.body.classList.toggle("is-muted", audio.muted);
  }

  function actionLabel() {
    if (!run) return "던지기";
    switch (run.phase) {
      case "idle": return "던지기";
      case "cast": return "던지는 중…";
      case "wait": return "입질을 기다리는 중";
      case "bite": return "챙기기!";
      case "reel": return "꾹 눌러 감기";
      case "land": return "계속";
      case "fail": return "다시 던지기";
      default: return "던지기";
    }
  }

  function setHint(text, hot) {
    if (els.hint.textContent !== text) els.hint.textContent = text;
    els.hint.classList.toggle("is-hot", !!hot);
  }

  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add("is-on");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { els.toast.classList.remove("is-on"); }, 1800);
  }

  /* ---------------------------------------------------------------- 오디오 트리거 */
  function applyZoneChrome() {
    if (!run) return;
    var zz = Core.ZONES[run.zone];
    els.play.classList.toggle("is-deep", !!zz.dark);
    els.play.dataset.zone = zz.id;
  }

  function onPhase(prev, next) {
    els.play.classList.toggle("is-reel", next === "reel");
    els.play.dataset.phase = next;
    switch (next) {
      case "cast":
        sfx.cast();
        setHint("멀리 던졌다!");
        break;
      case "wait":
        setHint("입질을 기다리는 중…");
        break;
      case "bite":
        sfx.bite();
        setHint("지금! 화면을 탭!", true);
        els.bite.classList.add("is-on");
        break;
      case "reel":
        els.bite.classList.remove("is-on");
        setHint(save.catches < 2 ? "꾹 누르면 감기 · 떼면 텐션↓" : "꾹 눌러 감고, 빨개지면 손 떼기");
        break;
      case "land":
        els.bite.classList.remove("is-on");
        spawnCatchFx();
        setHint("낚았다! 결과 확인 중…");
        resultTimer = 0.85;
        break;
      case "fail":
        els.bite.classList.remove("is-on");
        failTimer = 1.5;
        if (run.reason === "line") {
          sfx.snap();
          toast("줄이 끊겼다! 빨간 구간에서 손을 떼세요");
          setHint("텐션이 빨가면 손을 떼세요", true);
          fx.shake = 0.35;
        } else if (run.reason === "miss") {
          sfx.miss();
          toast("놓쳤다… 다음 입질에 탭!");
          setHint("! 가 뜰 때 탭해야 챙길 수 있어요", true);
        } else {
          sfx.miss();
          toast("너무 일렀다! 찌가 잠길 때까지 기다려요");
          setHint("찌가 쑥 잠기면 탭", true);
        }
        break;
      default:
        setHint("화면을 눌러 찌를 던지세요");
        break;
    }
    els.action.textContent = actionLabel();
  }

  /* ---------------------------------------------------------------- 효과 */
  var fx = { particles: [], ripples: [], shake: 0, nibbleSeen: 0, jump: 0, land: null };
  var vis = { t: 0, bobX: 0, bobY: 0, dip: 0, prog: 0, lineBend: 0, ready: false };

  function splash(x, y, n, power) {
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
      var sp = (0.6 + Math.random()) * (power || 1) * 120;
      fx.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp * (0.6 + Math.random() * 0.5),
        vy: Math.sin(a) * sp,
        life: 0.5 + Math.random() * 0.5, max: 1,
        size: 1.6 + Math.random() * 2.6, color: "rgba(255,255,255,0.92)", g: 520
      });
    }
    fx.ripples.push({ x: x, y: y, r: 3, max: 46 + 26 * (power || 1), life: 1, speed: 62 });
  }

  function sparkle(x, y, n, color) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = 40 + Math.random() * 130;
      fx.particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        life: 0.6 + Math.random() * 0.6, max: 1.2, size: 1.4 + Math.random() * 2.4,
        color: color || "rgba(255,246,204,0.95)", g: 120
      });
    }
  }

  function spawnCatchFx() {
    var L = run.land;
    var p = bobberScreen();
    splash(p.x, p.y, 22, 1.5);
    sparkle(p.x, p.y - 10, L && L.big ? 26 : 12, L && L.big ? "rgba(255,214,120,0.95)" : "rgba(255,255,255,0.95)");
    fx.jump = 0.001;
    fx.land = L;
    sfx.splash();
    if (L && L.big) sfx.big(); else sfx.land();
  }

  /* ---------------------------------------------------------------- 캔버스 */
  var W = 390, H = 844, DPR = 2;

  function resize() {
    var c = els.canvas;
    var r = c.getBoundingClientRect();
    W = Math.max(1, r.width);
    H = Math.max(1, r.height);
    DPR = Math.min(window.devicePixelRatio || 1, 3);
    c.width = Math.round(W * DPR);
    c.height = Math.round(H * DPR);
    els.ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    vis.ready = true;
  }

  function horizonY() { return H * 0.335; }
  function rodTip() { return { x: W * 0.315, y: H * 0.44 }; }
  function rodBase() { return { x: W * 0.115, y: H * 0.815 }; }
  function farPoint() { return { x: W * 0.715, y: horizonY() + H * 0.038 }; }
  function nearPoint() { return { x: W * 0.45, y: horizonY() + H * 0.026 }; }

  function bobberScreen() {
    if (!run) return farPoint();
    var far = farPoint(), near = nearPoint();
    var p = 0;
    if (run.phase === "reel" && run.distMax > 0) p = 1 - run.dist / run.distMax;
    if (run.phase === "land" || run.phase === "fail") p = 1 - run.dist / Math.max(1, run.distMax);
    p = Math.max(0, Math.min(1, p));
    if (run.phase === "cast") {
      var t = Math.min(1, run.castT / T.castTime);
      var e = 1 - Math.pow(1 - t, 1.7);
      var tip = rodTip();
      return {
        x: tip.x + (far.x - tip.x) * e,
        y: tip.y + (far.y - tip.y) * e - Math.sin(Math.PI * t) * H * 0.17,
        flying: t < 1
      };
    }
    var bob = Math.sin(vis.t * 2.4) * 2.2;
    var sink = 0;
    if (run.phase === "bite") sink = 9 + Math.sin(vis.t * 26) * 2;
    sink += vis.dip;
    return {
      x: near.x + (far.x - near.x) * (1 - p) * 1.0,
      y: near.y + (far.y - near.y) * (1 - p) + bob + sink
    };
  }

  function zoneOf() { return Core.ZONES[run ? run.zone : Core.zoneIndex(save.zone)]; }

  function drawScene(dt) {
    var c = els.ctx;
    var z = zoneOf();
    var hy = horizonY();
    c.clearRect(0, 0, W, H);

    /* 하늘 */
    var sky = c.createLinearGradient(0, 0, 0, hy + 4);
    sky.addColorStop(0, z.sky[0]);
    sky.addColorStop(1, z.sky[1]);
    c.fillStyle = sky;
    c.fillRect(0, 0, W, hy + 4);

    /* 해·빛 */
    if (z.id !== "deep") {
      var sunX = W * 0.78, sunY = H * 0.14, sunR = Math.min(W, H) * 0.26;
      var gl = c.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR);
      gl.addColorStop(0, "rgba(255,246,206,0.95)");
      gl.addColorStop(0.42, "rgba(255,232,164,0.42)");
      gl.addColorStop(1, "rgba(255,232,164,0)");
      c.fillStyle = gl;
      c.fillRect(0, 0, W, hy + 10);
      c.fillStyle = "rgba(255,245,206,0.96)";
      c.beginPath();
      c.arc(W * 0.80, H * 0.115, Math.min(W, H) * 0.052, 0, Math.PI * 2);
      c.fill();
    } else {
      var ray = c.createLinearGradient(W * 0.5, 0, W * 0.5, H);
      ray.addColorStop(0, "rgba(180,250,255,0.35)");
      ray.addColorStop(0.5, "rgba(120,220,240,0.10)");
      ray.addColorStop(1, "rgba(20,80,110,0)");
      c.fillStyle = ray;
      c.fillRect(0, 0, W, H);
      for (var k = 0; k < 5; k++) {
        var rx = W * (0.18 + k * 0.17) + Math.sin(vis.t * 0.4 + k) * 10;
        c.fillStyle = "rgba(160,245,255," + (0.045 + 0.02 * Math.sin(vis.t + k)) + ")";
        c.beginPath();
        c.moveTo(rx, 0);
        c.lineTo(rx + W * 0.055, 0);
        c.lineTo(rx + W * 0.14, H * 0.7);
        c.lineTo(rx + W * 0.03, H * 0.7);
        c.closePath();
        c.fill();
      }
    }

    /* 구름 */
    if (z.id === "lake" || z.id === "reef" || z.id === "open") {
      c.fillStyle = z.id === "open" ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.82)";
      var clouds = [[0.18, 0.13, 1.0], [0.52, 0.08, 0.7], [0.83, 0.2, 0.8]];
      for (var ci = 0; ci < clouds.length; ci++) {
        var cx = ((clouds[ci][0] * W + vis.t * (5 + ci * 2)) % (W + 160)) - 80;
        var cy = H * clouds[ci][1];
        var cs = clouds[ci][2] * Math.min(W, 520) * 0.085;
        c.beginPath();
        c.ellipse(cx, cy, cs * 2.2, cs * 0.62, 0, 0, Math.PI * 2);
        c.ellipse(cx + cs * 1.2, cy - cs * 0.34, cs * 1.3, cs * 0.6, 0, 0, Math.PI * 2);
        c.ellipse(cx - cs * 1.1, cy + cs * 0.1, cs * 1.1, cs * 0.5, 0, 0, Math.PI * 2);
        c.fill();
      }
    }

    /* 새 */
    if (z.id !== "deep") {
      c.strokeStyle = z.id === "open" ? "rgba(90,118,134,0.55)" : "rgba(62,110,124,0.5)";
      c.lineWidth = 1.7;
      c.lineCap = "round";
      for (var bi = 0; bi < 3; bi++) {
        var bx0 = ((W * (0.18 + bi * 0.12) + vis.t * (6 + bi * 3)) % (W + 90)) - 45;
        var by0 = H * (0.10 + bi * 0.028) + Math.sin(vis.t * 0.9 + bi) * 5;
        var bs = 4.6 + bi * 1.2;
        c.beginPath();
        c.moveTo(bx0 - bs, by0);
        c.quadraticCurveTo(bx0 - bs * 0.4, by0 - bs * 0.9, bx0, by0);
        c.quadraticCurveTo(bx0 + bs * 0.5, by0 - bs * 0.9, bx0 + bs, by0);
        c.stroke();
      }
    }

    /* 먼 풍경 */
    drawDistant(z, hy);

    /* 물 */
    var wg = c.createLinearGradient(0, hy, 0, H);
    wg.addColorStop(0, z.sea[0]);
    wg.addColorStop(0.45, z.sea[1]);
    wg.addColorStop(1, z.sea[2]);
    c.fillStyle = wg;
    c.fillRect(0, hy, W, H - hy);

    /* 물빛 반사 */
    if (z.id !== "deep") {
      c.fillStyle = "rgba(255,248,220,0.5)";
      for (var gl2 = 0; gl2 < 26; gl2++) {
        var gx2 = W * 0.66 + ((gl2 * 37 + Math.sin(vis.t * 0.6 + gl2) * 14) % (W * 0.3));
        var gy2 = hy + 6 + ((gl2 * 53) % (H - hy) * 0.72);
        var gw = 6 + (gl2 % 4) * 5;
        c.globalAlpha = 0.10 + 0.10 * Math.sin(vis.t * 1.4 + gl2);
        c.beginPath();
        c.ellipse(gx2, gy2, gw, 1.6, 0, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
    }

    /* 수면 띠 */
    for (var b = 1; b <= 7; b++) {
      var yy = hy + (H - hy) * (b / 8);
      var amp = 1.6 + b * 0.5;
      c.beginPath();
      for (var x = -20; x <= W + 20; x += 14) {
        var y2 = yy + Math.sin((x * 0.02) + vis.t * (1.1 + b * 0.05) + b) * amp;
        if (x === -20) c.moveTo(x, y2); else c.lineTo(x, y2);
      }
      c.strokeStyle = "rgba(255,255,255," + (0.20 - b * 0.017) + ")";
      c.lineWidth = 1.4;
      c.stroke();
    }

    /* 물속 */
    drawWaterLife(c, z, hy);

    /* 물속 그림자 · 물고기 */
    var bp = bobberScreen();
    if (run && (run.phase === "reel" || run.phase === "wait" || run.phase === "bite" || run.phase === "cast")) {
      drawShadowFish(c, bp, z);
    }

    /* 찌 물결 */
    if (run && run.phase !== "cast") {
      c.strokeStyle = "rgba(255,255,255,0.55)";
      c.lineWidth = 1.3;
      var rr = 9 + Math.sin(vis.t * 3) * 2.4;
      for (var ri = 0; ri < 2; ri++) {
        c.globalAlpha = 0.5 - ri * 0.22;
        c.beginPath();
        c.ellipse(bp.x, bp.y + 3, rr + ri * 9, (rr + ri * 9) * 0.3, 0, 0, Math.PI * 2);
        c.stroke();
      }
      c.globalAlpha = 1;
    }

    /* 낚싯줄 */
    var tip = rodTip();
    var bend = 0;
    if (run && run.phase === "reel") bend = Math.min(1, run.tension) * 16 + (run.hold ? 4 : 0);
    if (run && run.phase === "bite") bend = 8;
    var ctrl = { x: (tip.x + bp.x) / 2, y: tip.y + (bp.y - tip.y) * 0.62 + 16 + bend };
    c.strokeStyle = "rgba(255,255,255,0.9)";
    c.lineWidth = 1.15;
    c.beginPath();
    c.moveTo(tip.x, tip.y);
    c.quadraticCurveTo(ctrl.x, ctrl.y, bp.x, bp.y - 6);
    c.stroke();
    c.strokeStyle = "rgba(12,60,74,0.16)";
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(tip.x, tip.y + 1.4);
    c.quadraticCurveTo(ctrl.x, ctrl.y + 1.4, bp.x, bp.y - 4.6);
    c.stroke();

    /* 찌 */
    c.save();
    c.translate(bp.x, bp.y);
    var dipScale = run && run.phase === "bite" ? 0.86 : 1;
    c.scale(1, dipScale);
    c.fillStyle = "rgba(8,50,64,0.22)";
    c.beginPath();
    c.ellipse(0, 6, 7, 2.6, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#fff";
    c.beginPath();
    c.ellipse(0, 1.6, 5.4, 5, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#ff6f61";
    c.beginPath();
    c.arc(0, -2.4, 4.6, Math.PI, 0);
    c.fill();
    c.fillStyle = "#ffe27a";
    c.beginPath();
    c.arc(0, -2.4, 4.6, Math.PI, 0);
    c.globalAlpha = 0.0;
    c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = "#ff6f61";
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(0, -4); c.lineTo(0, -12);
    c.stroke();
    c.fillStyle = "#ffe27a";
    c.beginPath();
    c.arc(0, -12.6, 1.9, 0, Math.PI * 2);
    c.fill();
    c.restore();

    /* 낚싯대 · 사람 */
    drawAngler(c, z, bend);

    /* 물고기 점프 */
    if (fx.jump > 0) {
      fx.jump += dt;
      var jt = Math.min(1, fx.jump / 0.8);
      var jx = nearPoint().x + 10 + jt * 34;
      var jy = nearPoint().y - Math.sin(Math.PI * jt) * H * 0.115;
      var L = fx.land;
      if (L) {
        var sp = Core.species(L.id) || { body: "#cfe0e6", belly: "#fff", fin: "#9fb6c2", shape: "long" };
        c.save();
        c.globalAlpha = jt > 0.92 ? 0.1 : 1;
        drawFishShape(c, jx, jy, 0.42 + Math.min(0.45, L.size / 420), -0.55 + jt * 1.25, sp, true);
        c.restore();
      }
      if (fx.jump > 0.86) {
        splash(nearPoint().x + 40, nearPoint().y + 4, 14, 1.3);
        fx.jump = 0;
        fx.land = null;
      }
    }

    /* 물보라 · 반짝임 */
    for (var pi = fx.particles.length - 1; pi >= 0; pi--) {
      var p = fx.particles[pi];
      p.life -= dt;
      if (p.life <= 0) { fx.particles.splice(pi, 1); continue; }
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      c.globalAlpha = Math.max(0, Math.min(1, p.life / (p.max || 1)));
      c.fillStyle = p.color;
      c.beginPath();
      c.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;

    /* 파문 */
    for (var qi = fx.ripples.length - 1; qi >= 0; qi--) {
      var q = fx.ripples[qi];
      q.life -= dt * 1.4;
      if (q.life <= 0) { fx.ripples.splice(qi, 1); continue; }
      q.r += q.speed * dt;
      c.globalAlpha = Math.max(0, q.life) * 0.55;
      c.strokeStyle = "#ffffff";
      c.lineWidth = 1.6;
      c.beginPath();
      c.ellipse(q.x, q.y, q.r, q.r * 0.34, 0, 0, Math.PI * 2);
      c.stroke();
    }
    c.globalAlpha = 1;

    /* 하단·상단 그라디언트 (가독성) */
    var vt = c.createLinearGradient(0, H * 0.62, 0, H);
    vt.addColorStop(0, "rgba(8,48,62,0)");
    vt.addColorStop(1, "rgba(8,48,62,0.34)");
    c.fillStyle = vt;
    c.fillRect(0, H * 0.62, W, H * 0.38);
    var vh = c.createLinearGradient(0, 0, 0, H * 0.16);
    vh.addColorStop(0, "rgba(8,48,62,0.20)");
    vh.addColorStop(1, "rgba(8,48,62,0)");
    c.fillStyle = vh;
    c.fillRect(0, 0, W, H * 0.16);

    /* 화면 흔들림 */
    if (fx.shake > 0) {
      fx.shake -= dt;
      var sh = fx.shake * 9;
      c.setTransform(DPR, 0, 0, DPR, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
    } else {
      c.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
  }

  function drawWaterLife(c, z, hy) {
    var deep = z.id === "deep";
    /* 물속 빛줄기 */
    if (!deep) {
      for (var r = 0; r < 3; r++) {
        var rx = W * (0.34 + r * 0.22) + Math.sin(vis.t * 0.5 + r) * 8;
        c.globalAlpha = 0.07 + 0.015 * Math.sin(vis.t + r);
        c.fillStyle = "#ffffff";
        c.beginPath();
        c.moveTo(rx, hy + 2);
        c.lineTo(rx + W * 0.05, hy + 2);
        c.lineTo(rx + W * 0.14, H * 0.86);
        c.lineTo(rx + W * 0.02, H * 0.86);
        c.closePath();
        c.fill();
      }
      c.globalAlpha = 1;
    }
    /* 멀리 헤엄치는 물고기 떼 */
    var shoal = deep ? 3 : 5;
    for (var i = 0; i < shoal; i++) {
      var dir = i % 2 === 0 ? 1 : -1;
      var speed = 9 + (i % 3) * 4;
      var sx = ((vis.t * speed + i * 120) % (W + 160)) - 80;
      if (dir < 0) sx = W - sx;
      var sy = hy + (H - hy) * (0.22 + (i % 4) * 0.1) + Math.sin(vis.t * 1.3 + i) * 5;
      var sc = 0.32 + (i % 3) * 0.12;
      c.save();
      c.globalAlpha = deep ? 0.30 : 0.16;
      c.fillStyle = deep ? "#a9f6e8" : "#0b4a5e";
      c.translate(sx, sy);
      c.scale(dir * sc, sc);
      c.beginPath();
      c.ellipse(0, 0, 26, 10, 0, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.moveTo(-24, 0);
      c.lineTo(-40, -9);
      c.lineTo(-40, 9);
      c.closePath();
      c.fill();
      c.restore();
    }
    /* 심해 발광 */
    if (deep) {
      for (var d = 0; d < 14; d++) {
        var dx = W * ((d * 0.081 + 0.05) % 1);
        var dy = hy + ((d * 97 + vis.t * 12) % (H - hy));
        c.globalAlpha = 0.25 + 0.25 * Math.sin(vis.t * 1.6 + d);
        c.fillStyle = "#8ff5e6";
        c.beginPath();
        c.arc(dx + Math.sin(vis.t + d) * 6, dy, 1.4 + (d % 3) * 0.7, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
    } else {
      /* 수초 · 산호 실루엣 */
      c.globalAlpha = 0.22;
      c.strokeStyle = z.id === "reef" ? "#c96f8a" : "#2f6d4c";
      c.lineWidth = 5;
      c.lineCap = "round";
      for (var k = 0; k < 4; k++) {
        var kx = W * (0.62 + k * 0.1) + Math.sin(vis.t * 0.8 + k) * 5;
        var kh = H * (0.09 + (k % 2) * 0.04);
        c.beginPath();
        c.moveTo(kx, H * 0.94);
        c.quadraticCurveTo(kx - 12, H * 0.94 - kh * 0.7, kx + 6, H * 0.94 - kh);
        c.stroke();
      }
      c.globalAlpha = 1;
    }
  }

  function drawDistant(z, hy) {
    var c = els.ctx;
    var t = z.distant;
    c.save();
    if (t === "hills") {
      c.fillStyle = "rgba(122,196,170,0.55)";
      c.beginPath();
      c.moveTo(0, hy);
      for (var x = 0; x <= W; x += 12) {
        var y = hy - (W * 0.06 + Math.sin(x / W * 5.2) * W * 0.045 + Math.sin(x / W * 11) * W * 0.012);
        c.lineTo(x, y);
      }
      c.lineTo(W, hy); c.closePath(); c.fill();
      c.fillStyle = "rgba(70,158,124,0.85)";
      c.beginPath();
      c.moveTo(0, hy);
      for (var x2 = 0; x2 <= W; x2 += 10) {
        var y2 = hy - (W * 0.032 + Math.sin(x2 / W * 3.4 + 1.2) * W * 0.03);
        c.lineTo(x2, y2);
      }
      c.lineTo(W, hy); c.closePath(); c.fill();
      /* 갈대 */
      for (var g = 0; g < 9; g++) {
        var gx = W * (0.05 + g * 0.035);
        c.strokeStyle = "rgba(38,110,86,0.8)";
        c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(gx, hy + 2);
        c.quadraticCurveTo(gx - 3, hy - 14, gx + Math.sin(vis.t + g) * 4, hy - 26);
        c.stroke();
      }
    } else if (t === "palm") {
      /* 야자 섬 */
      c.fillStyle = "rgba(120,180,150,0.55)";
      c.beginPath();
      c.moveTo(W * 0.04, hy);
      c.quadraticCurveTo(W * 0.16, hy - W * 0.05, W * 0.34, hy - W * 0.006);
      c.quadraticCurveTo(W * 0.22, hy + W * 0.004, W * 0.04, hy);
      c.fill();
      c.fillStyle = "rgba(70,150,118,0.8)";
      c.beginPath();
      c.moveTo(W * 0.06, hy);
      c.quadraticCurveTo(W * 0.15, hy - W * 0.032, W * 0.3, hy - W * 0.002);
      c.quadraticCurveTo(W * 0.2, hy + W * 0.002, W * 0.06, hy);
      c.fill();
      /* 야자수 */
      for (var pi2 = 0; pi2 < 2; pi2++) {
        var pxs = W * (0.13 + pi2 * 0.07);
        var ph = W * (0.075 - pi2 * 0.012);
        c.strokeStyle = "rgba(74,110,86,0.85)";
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(pxs, hy - 1);
        c.quadraticCurveTo(pxs + 4, hy - ph * 0.6, pxs + 2, hy - ph);
        c.stroke();
        c.fillStyle = "rgba(64,130,96,0.85)";
        for (var lf = 0; lf < 4; lf++) {
          var la = -0.4 + lf * 0.55;
          c.beginPath();
          c.ellipse(pxs + 2 + Math.cos(la) * 8, hy - ph + Math.sin(la) * 3,
                    9, 2.6, la - 0.5 + Math.sin(vis.t * 0.8 + lf) * 0.05, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.fillStyle = "rgba(255,255,255,0.55)";
      c.fillRect(0, hy - 1.5, W, 3);
    } else if (t === "islands") {
      c.fillStyle = "rgba(120,146,162,0.55)";
      c.beginPath();
      c.moveTo(0, hy);
      c.lineTo(W * 0.08, hy - W * 0.035);
      c.lineTo(W * 0.2, hy - W * 0.012);
      c.lineTo(W * 0.34, hy - W * 0.05);
      c.lineTo(W * 0.44, hy - W * 0.008);
      c.lineTo(W * 0.62, hy - W * 0.028);
      c.lineTo(W * 0.78, hy - W * 0.006);
      c.lineTo(W * 0.92, hy - W * 0.032);
      c.lineTo(W, hy - W * 0.01);
      c.lineTo(W, hy);
      c.closePath();
      c.fill();
      c.fillStyle = "rgba(232,241,245,0.6)";
      for (var m = 0; m < 4; m++) {
        var mx = ((W * (0.1 + m * 0.26) + vis.t * 7) % (W + 200)) - 100;
        c.beginPath();
        c.ellipse(mx, hy - 6 - m * 5, W * 0.14, 8, 0, 0, Math.PI * 2);
        c.fill();
      }
    } else {
      c.fillStyle = "rgba(12,52,74,0.85)";
      c.beginPath();
      c.moveTo(0, hy);
      for (var k = 0; k <= W; k += 16) {
        var yk = hy - (W * 0.05 + Math.sin(k / W * 7.1) * W * 0.036 + Math.sin(k / W * 2.3) * W * 0.02);
        c.lineTo(k, yk);
      }
      c.lineTo(W, hy);
      c.closePath();
      c.fill();
      c.fillStyle = "rgba(120,240,230,0.22)";
      for (var d = 0; d < 12; d++) {
        var dx = W * ((d * 0.087 + 0.03) % 1);
        var dy = hy - 10 - ((d * 37) % 34);
        c.beginPath();
        c.arc(dx, dy, 1.8 + (d % 3) * 0.7, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }

  function drawShadowFish(c, bp, z) {
    var depth = horizonY() + H * 0.16;
    var prog = 0;
    if (run && run.distMax) prog = 1 - run.dist / run.distMax;
    var wig = Math.sin(vis.t * (run && run.tugging ? 9 : 3.4)) * 6;
    var fx0 = bp.x + (W * 0.16) * (1 - prog) + wig;
    var fy0 = depth + Math.sin(vis.t * 1.6) * 4 + (run ? Math.min(60, run.dist * 0.18) : 0);
    var size = run && run.fish ? 0.42 + Math.min(0.85, run.fish.size / 320) : 0.6;
    c.save();
    c.globalAlpha = z.id === "deep" ? 0.22 : 0.18;
    c.fillStyle = z.id === "deep" ? "#04141f" : "#0b4256";
    c.beginPath();
    c.ellipse(fx0, fy0, 26 * size, 11 * size, 0.06, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.moveTo(fx0 - 24 * size, fy0);
    c.lineTo(fx0 - 38 * size, fy0 - 9 * size);
    c.lineTo(fx0 - 38 * size, fy0 + 9 * size);
    c.closePath();
    c.fill();
    c.restore();
  }

  function drawFishShape(c, x, y, sc, ang, sp, flip) {
    c.save();
    c.translate(x, y);
    c.rotate(ang || 0);
    c.scale(flip ? -sc : sc, sc);
    c.fillStyle = sp.fin;
    c.beginPath();
    c.moveTo(-16, 0);
    c.lineTo(-32, -12);
    c.quadraticCurveTo(-25, 0, -32, 12);
    c.closePath();
    c.fill();
    c.fillStyle = sp.body;
    c.beginPath();
    c.ellipse(0, 0, 23, 13.5, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = sp.belly;
    c.globalAlpha = 0.85;
    c.beginPath();
    c.ellipse(2, 5.5, 17, 6.5, 0, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
    c.fillStyle = sp.fin;
    c.beginPath();
    c.moveTo(-4, -12);
    c.quadraticCurveTo(3, -23, 14, -11);
    c.closePath();
    c.fill();
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.arc(12, -3, 3.1, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#173038";
    c.beginPath();
    c.arc(12.8, -3, 1.6, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function drawAngler(c, z, bend) {
    var base = rodBase();
    var tip = rodTip();
    var deep = z.id === "deep";
    var bankTop = base.y + 4;

    /* 물가 둔덕 */
    var grass = deep ? "#0a2a3c" : (z.id === "reef" ? "#e3cf9f" : "#7cb86c");
    var grassDark = deep ? "#061c28" : (z.id === "reef" ? "#c9a97a" : "#5b9a55");
    c.fillStyle = grass;
    c.beginPath();
    c.moveTo(-16, H + 16);
    c.lineTo(-16, bankTop + 12);
    c.quadraticCurveTo(W * 0.05, bankTop - 18, W * 0.185, bankTop - 12);
    c.quadraticCurveTo(W * 0.275, bankTop - 8, W * 0.3, bankTop + 34);
    c.quadraticCurveTo(W * 0.325, bankTop + 96, W * 0.34, H + 16);
    c.closePath();
    c.fill();
    /* 풀 그림자 띠 */
    c.fillStyle = grassDark;
    c.globalAlpha = 0.55;
    c.beginPath();
    c.moveTo(-16, bankTop + 14);
    c.quadraticCurveTo(W * 0.05, bankTop - 14, W * 0.185, bankTop - 8);
    c.quadraticCurveTo(W * 0.27, bankTop - 4, W * 0.298, bankTop + 30);
    c.quadraticCurveTo(W * 0.2, bankTop + 16, -16, bankTop + 32);
    c.closePath();
    c.fill();
    c.globalAlpha = 1;
    /* 물가 거품 */
    c.strokeStyle = "rgba(255,255,255,0.55)";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-10, bankTop + 30);
    c.quadraticCurveTo(W * 0.06, bankTop - 2, W * 0.19, bankTop + 4);
    c.quadraticCurveTo(W * 0.27, bankTop + 8, W * 0.295, bankTop + 48);
    c.stroke();

    /* 둔덕 위 풀 · 갈대 */
    c.strokeStyle = deep ? "#12455c" : (z.id === "reef" ? "#b3894f" : (z.id === "open" ? "#7d8c95" : "#4e8f5c"));
    c.lineWidth = 2.2;
    c.lineCap = "round";
    for (var g = 0; g < 7; g++) {
      var gx = W * (0.015 + g * 0.042) + Math.sin(vis.t * 1.1 + g) * 2.4;
      var gh = 14 + (g % 3) * 8;
      c.beginPath();
      c.moveTo(gx, bankTop + 2);
      c.quadraticCurveTo(gx - 4, bankTop - gh * 0.6, gx + 1, bankTop - gh);
      c.stroke();
    }
    /* 작은 돌 */
    c.fillStyle = deep ? "#0d3346" : "rgba(90,110,120,0.55)";
    c.beginPath();
    c.ellipse(W * 0.235, bankTop + 12, 13, 7, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.ellipse(W * 0.275, bankTop + 22, 8, 5, 0, 0, Math.PI * 2);
    c.fill();

    if (deep) {
      var lx = W * 0.148, ly = base.y - 66;
      var lg = c.createRadialGradient(lx, ly, 4, lx, ly, Math.min(W, H) * 0.22);
      lg.addColorStop(0, "rgba(190,255,240,0.30)");
      lg.addColorStop(0.5, "rgba(140,230,220,0.12)");
      lg.addColorStop(1, "rgba(120,220,210,0)");
      c.fillStyle = lg;
      c.beginPath();
      c.arc(lx, ly, Math.min(W, H) * 0.22, 0, Math.PI * 2);
      c.fill();
    }

    /* 사람 */
    var px = W * 0.148, py = base.y - 6;
    var cloth = deep ? "#0b2f42" : "#3d5d6b";
    var skin = deep ? "#14455c" : "#f0c9a4";
    /* 다리 */
    c.strokeStyle = cloth;
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(px - 4, py - 18);
    c.lineTo(px - 8, py + 2);
    c.moveTo(px + 4, py - 18);
    c.lineTo(px + 9, py + 2);
    c.stroke();
    /* 몸통 */
    c.fillStyle = cloth;
    c.beginPath();
    c.moveTo(px - 12, py - 16);
    c.quadraticCurveTo(px - 13, py - 42, px, py - 48);
    c.quadraticCurveTo(px + 13, py - 42, px + 12, py - 16);
    c.closePath();
    c.fill();
    /* 머리 */
    c.fillStyle = skin;
    c.beginPath();
    c.arc(px + 1, py - 56, 8.4, 0, Math.PI * 2);
    c.fill();
    /* 머리카락 */
    c.fillStyle = deep ? "#0a2534" : "#3a3f3c";
    c.beginPath();
    c.arc(px + 1, py - 58, 8.4, Math.PI * 1.05, Math.PI * 2.05);
    c.fill();
    /* 밀짚모자 */
    c.fillStyle = deep ? "#1b4c5e" : "#e8cf94";
    c.beginPath();
    c.ellipse(px + 1, py - 63, 14, 4.2, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.ellipse(px + 1, py - 66, 8, 5.4, 0, Math.PI, 0);
    c.fill();
    c.strokeStyle = deep ? "#2a6b80" : "#c9a35f";
    c.lineWidth = 1.6;
    c.beginPath();
    c.ellipse(px + 1, py - 64, 8.6, 3, 0, 0, Math.PI * 2);
    c.stroke();
    /* 팔 */
    c.strokeStyle = cloth;
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(px + 6, py - 40);
    c.quadraticCurveTo(px + 18, py - 52, W * 0.163, base.y - 52);
    c.stroke();
    c.fillStyle = skin;
    c.beginPath();
    c.arc(W * 0.163, base.y - 52, 3.4, 0, Math.PI * 2);
    c.fill();

    /* 낚싯대 */
    var hand = { x: W * 0.163, y: base.y - 52 };
    var curve = bend * 0.55;
    c.strokeStyle = deep ? "#14455c" : "#6b4a2a";
    c.lineWidth = 3.6;
    c.beginPath();
    c.moveTo(hand.x - 6, hand.y + 10);
    c.quadraticCurveTo((hand.x + tip.x) * 0.55, hand.y - 76 + curve, tip.x, tip.y - curve * 0.5);
    c.stroke();
    c.strokeStyle = "rgba(255,255,255,0.34)";
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(hand.x - 5, hand.y + 9);
    c.quadraticCurveTo((hand.x + tip.x) * 0.55, hand.y - 76 + curve, tip.x, tip.y - curve * 0.5);
    c.stroke();
    /* 릴 */
    c.fillStyle = deep ? "#1d5a70" : "#d9dee2";
    c.beginPath();
    c.arc(hand.x + 4, hand.y + 4, 6.2, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = deep ? "#2f7f93" : "#9aa5ad";
    c.lineWidth = 1.4;
    c.beginPath();
    c.arc(hand.x + 4, hand.y + 4, 6.2, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = deep ? "#2f7f93" : "#6f7d86";
    c.beginPath();
    c.arc(hand.x + 4, hand.y + 4, 2.1, 0, Math.PI * 2);
    c.fill();
  }

  /* ---------------------------------------------------------------- 진행 */
  function stepOnce() {
    Core.step(run);
    if (run.phase !== lastPhase) {
      var prev = lastPhase;
      lastPhase = run.phase;
      onPhase(prev, run.phase);
    }
  }

  function update(dt) {
    vis.t += dt;
    if (!run) return;
    if (!els.overlay.hidden) return;

    acc += dt;
    var guard = 0;
    while (acc >= T.dt && guard < 12) {
      stepOnce();
      acc -= T.dt;
      guard += 1;
      if (run.phase === "land" && !run.settled) settleNow();
      if (run.phase === "fail" && !run.failSettled) { Core.settleFail(save, run); run.failSettled = true; persist(); refreshHud(); }
      if (run.phase === "land" || run.phase === "fail") break;
    }
    while (acc >= T.dt) acc -= T.dt;

    if (run.phase === "reel" && run.hold) {
      sfx.reel(run.tension);
      if (Math.random() < 0.3) {
        var p = bobberScreen();
        fx.particles.push({ x: p.x + (Math.random() - 0.5) * 12, y: p.y, vx: (Math.random() - 0.5) * 40, vy: -30 - Math.random() * 40, life: 0.3, max: 0.3, size: 1 + Math.random() * 1.6, color: "rgba(255,255,255,0.85)", g: 300 });
      }
    }

    if (run.nibbles !== fx.nibbleSeen) {
      fx.nibbleSeen = run.nibbles;
      vis.dip = 5;
      if (run.phase === "wait") { sfx.nibble(); sfx.splash(); splash(bobberScreen().x, bobberScreen().y, 4, 0.4); }
    }
    vis.dip += (0 - vis.dip) * Math.min(1, dt * 9);

    if (run.phase === "land") {
      resultTimer -= dt;
      if (resultTimer <= 0 && run.land) { openResult(run.land); resultTimer = 999; }
    }
    if (run.phase === "fail") {
      failTimer -= dt;
      if (failTimer <= 0) backToIdle();
    }
  }

  function settleNow() {
    var L = Core.settleLand(save, run);
    persist();
    refreshHud();
    if (L && L.first) toast(L.name + " 첫 등록! +" + T.firstBonus + " 보너스");
    if (L && L.opened && L.opened.length) {
      var nm = L.opened.map(function (id) { return Core.zone(id).name; }).join(", ");
      setTimeout(function () { toast("새 어장 해금: " + nm); sfx.unlock(); }, 1200);
    }
    return L;
  }

  function backToIdle() {
    if (!run) return;
    run.phase = "idle";
    run.dist = 0;
    run.tension = 0;
    run.redTimer = 0;
    run.hold = false;
    run.land = null;
    run.reason = "";
    run.fish = null;
    run.failSettled = false;
    lastPhase = "idle";
    onPhase("fail", "idle");
    els.play.classList.remove("is-reel");
  }

  /* ---------------------------------------------------------------- 입력 */
  function doTap() {
    if (!run) return;
    if (run.phase === "land") {
      if (run.land) openResult(run.land);
      return;
    }
    if (run.phase === "fail") { backToIdle(); return; }
    Core.tap(run);
    if (run.phase !== lastPhase) {
      var prev = lastPhase;
      lastPhase = run.phase;
      onPhase(prev, run.phase);
    }
    els.action.textContent = actionLabel();
  }

  function setHold(v) {
    if (!run) return;
    Core.setHold(run, v);
  }

  var lastNibbleTouch = 0;

  function bindInput() {
    var play = els.play;
    play.addEventListener("pointerdown", function (e) {
      var btn = e.target.closest("button");
      if (btn && btn.id !== "btn-action") return;
      if (!els.overlay.hidden) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      try { play.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
      if (run && run.phase === "reel") { setHold(true); return; }
      doTap();
      if (run && run.phase === "reel") setHold(true);
    }, { passive: false });

    var release = function () { if (run && run.phase === "reel") setHold(false); };
    play.addEventListener("pointerup", release);
    play.addEventListener("pointercancel", release);
    window.addEventListener("blur", release);

    document.addEventListener("keydown", function (e) {
      if (screen !== "play" || !els.overlay.hidden) return;
      if (e.code === "Space" || e.code === "ArrowUp") {
        e.preventDefault();
        if (run && run.phase === "reel") setHold(true);
        else doTap();
        if (run && run.phase === "reel") setHold(true);
      }
      if (e.code === "Escape") openPanel("help");
    });
    document.addEventListener("keyup", function (e) {
      if (e.code === "Space" || e.code === "ArrowUp") release();
    });
  }

  /* ---------------------------------------------------------------- 패널 */
  function openPanel(name) {
    panelName = name;
    if (name === "dex") renderDex();
    else if (name === "shop") renderShop();
    else if (name === "zones") renderZones();
    else if (name === "help") renderHelp();
    els.overlay.hidden = false;
    els.panel.scrollTop = 0;
    els.panelBody.scrollTop = 0;
  }

  function closePanel() {
    els.overlay.hidden = true;
    panelName = "";
    if (pendingResult) {
      pendingResult = null;
      backToIdle();
    }
  }

  function renderDex() {
    els.panelTitle.textContent = "어종 도감 " + Core.dexCount(save) + " / " + Core.SPECIES.length;
    var html = "";
    for (var zi = 0; zi < Core.ZONES.length; zi++) {
      var z = Core.ZONES[zi];
      var list = Core.zoneSpecies(z.id);
      var got = Core.zoneCount(save, z.id);
      html += '<div class="dex-zone-head">' + z.name + '<span>' + got + ' / ' + list.length + '</span></div>';
      html += '<div class="dex-grid">';
      for (var i = 0; i < list.length; i++) {
        var sp = list[i];
        var e = save.dex[sp.id];
        var rar = Core.RARITY[sp.rarity];
        html += '<div class="dex-card' + (e ? "" : " is-locked") + '">' +
          fishSVG(sp, { locked: !e }) +
          '<div class="n">' + (e ? sp.name : "???") + '</div>' +
          '<div class="s">' + (e ? e.best.toFixed(1) + "cm · " + e.n + "마리" : "미발견") + '</div>' +
          '<div class="r" style="color:' + rar.color + '">' + rar.name + '</div>' +
          '</div>';
      }
      html += '</div>';
    }
    els.panelBody.innerHTML = html;
  }

  function renderShop() {
    els.panelTitle.textContent = "장비 상점";
    var html = '<div class="gold-line"><span>보유 골드</span><b>' + save.gold + " G</b></div>";
    var icons = {
      rod: '<svg viewBox="0 0 24 24"><path d="M4 20L19 5"/><path d="M15 5h4v4"/><path d="M4 20c2-6 4-8 8-10"/></svg>',
      reel: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="7"/><circle cx="12" cy="13" r="2.4"/><path d="M12 6V3h4"/></svg>',
      bait: '<svg viewBox="0 0 24 24"><path d="M12 3c4 4 6 7 6 10a6 6 0 0 1-12 0c0-3 2-6 6-10z"/><path d="M9 14a3 3 0 0 0 3 3"/></svg>'
    };
    var keys = ["rod", "reel", "bait"];
    for (var i = 0; i < keys.length; i++) {
      var info = Core.upgradeInfo(save, keys[i]);
      var pips = "";
      for (var p = 0; p < info.max; p++) pips += '<i class="' + (p < info.tier ? "on" : "") + '"></i>';
      var label = info.maxed ? "최대" : info.cost + " G";
      html += '<div class="up-card">' +
        '<div class="up-icon">' + icons[keys[i]] + '</div>' +
        '<div class="up-main"><strong>' + info.name + ' Lv.' + info.tier + '</strong>' +
        '<small>' + info.desc + (info.maxed ? "" : " · 다음 " + fmtUp(keys[i], info.next)) + '</small>' +
        '<div class="pips">' + pips + '</div></div>' +
        '<button class="up-buy' + (info.maxed ? " is-max" : "") + '" data-up="' + keys[i] + '"' +
        (info.maxed || !info.affordable ? " disabled" : "") + '>' + label + '</button>' +
        '</div>';
    }
    html += '<div class="result-note">낚싯대는 감는 힘, 릴은 텐션 안정과 줄 강도, 미끼는 희귀·전설 확률을 올려 줍니다.</div>';
    els.panelBody.innerHTML = html;
  }

  function fmtUp(key, v) {
    if (key === "rod") return "힘 " + v;
    if (key === "reel") return "텐션 ×" + v.toFixed(2);
    return "확률 ×" + v.toFixed(2);
  }

  function renderZones() {
    els.panelTitle.textContent = "어장 선택";
    var html = "";
    for (var i = 0; i < Core.ZONES.length; i++) {
      var z = Core.ZONES[i];
      var info = Core.unlockInfo(save, z.id);
      var got = Core.zoneCount(save, z.id);
      var sub;
      if (info.unlocked) {
        sub = "도감 " + got + "/7 · " + z.mood;
      } else {
        sub = "해금 " + info.cost + " G 또는 " + info.catch + "마리 (현재 " + save.catches + "마리)";
      }
      html += '<div class="zone-card' + (info.unlocked ? "" : " is-locked") + '">' +
        '<div class="zone-thumb">' + zoneThumb(z) + '</div>' +
        '<div class="zone-main"><strong>' + z.name + '</strong><small>' + sub + '</small></div>' +
        '<button class="zone-go' + (info.unlocked ? "" : " is-locked") + '" data-zone="' + z.id + '"' +
        (!info.unlocked && !info.affordable ? " disabled" : "") + '>' +
        (info.unlocked ? "입장" : (info.affordable ? info.cost + " G" : "골드 부족")) + '</button>' +
        '</div>';
    }
    els.panelBody.innerHTML = html;
  }

  function zoneThumb(z) {
    var sky = z.sky[0], sea = z.sea[1];
    return '<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="' + sky + '"/>' +
      '<rect y="52" width="100" height="48" fill="' + sea + '"/>' +
      '<path d="M0 54 q14 -10 26 0 q16 -14 30 -2 q16 -8 26 2 l18 0 v8 H0z" fill="' + z.accent + '" opacity="0.7"/>' +
      '<path d="M0 62 h100 v40 H0z" fill="' + z.sea[2] + '" opacity="0.65"/>' +
      '<circle cx="72" cy="24" r="11" fill="#fff8d8" opacity="0.85"/></svg>';
  }

  function renderHelp() {
    els.panelTitle.textContent = "놀이 방법";
    els.panelBody.innerHTML =
      '<ul class="help-list">' +
      '<li><b>던지기</b> — 화면을 한 번 탭하면 찌가 날아갑니다.</li>' +
      '<li><b>챙기기</b> — 찌가 쑥 잠기고 <b>!</b> 가 뜰 때 탭! 너무 빠르면 물고기가 달아납니다.</li>' +
      '<li><b>감아 올리기</b> — 화면을 <b>꾹 누르면</b> 릴이 감기며 텐션이 올라가고, <b>손을 떼면</b> 풀립니다. 초록 구간을 유지하면 빠르게 끌려옵니다.</li>' +
      '<li><b>줄 끊김</b> — 빨간 구간이 1.8초 넘게 이어지면 줄이 끊깁니다. 빨개지면 손을 떼세요.</li>' +
      '<li><b>도감</b> — 4개 어장 28종. 잡을 때마다 크기가 기록되고 첫 발견은 보너스 골드.</li>' +
      '<li><b>피버</b> — 3마리 연속 성공하면 희귀·전설 확률이 오릅니다.</li>' +
      '</ul>' +
      '<div class="help-key">' +
      '<div><kbd>탭</kbd> 던지기 · 챙기기</div>' +
      '<div><kbd>꾹</kbd> 감기 (떼면 텐션 풀림)</div>' +
      '<div><kbd>Space</kbd> 데스크톱에서도 동일</div>' +
      '</div>';
  }

  function openResult(L) {
    if (panelName === "result") return;
    var sp = Core.species(L.id) || { name: L.name, body: "#cfe0e6", belly: "#fff", fin: "#9fb6c2", shape: "long" };
    var rar = Core.RARITY[L.rarity];
    var stars = "";
    for (var i = 0; i < 4; i++) stars += '<span style="color:' + (i <= rar.rank ? rar.color : "#dce8ed") + '">★</span>';
    els.panelTitle.textContent = L.first ? "새로운 어종!" : "낚았다!";
    els.panelBody.innerHTML =
      '<div class="result">' +
      '<div class="result-badge' + (L.big ? " is-big" : "") + '">' + (L.big ? "대어!" : rar.name) + " · " + stars + '</div>' +
      '<div class="result-fish">' + fishSVG(sp) + '</div>' +
      '<h3>' + sp.name + '</h3>' +
      '<div class="size">' + L.size.toFixed(1) + ' cm · ' + (L.tutorial ? "첫 낚시" : "기록 " + (save.dex[L.id] ? save.dex[L.id].best.toFixed(1) : L.size.toFixed(1)) + "cm") + '</div>' +
      '<div class="gold-gain">+' + L.gain + ' G</div>' +
      (L.first ? '<div class="newline">도감 등록! 첫 발견 보너스 +' + T.firstBonus + ' G</div>' : "") +
      (L.opened && L.opened.length ? '<div class="result-note">새 어장 해금: ' + L.opened.map(function (id) { return Core.zone(id).name; }).join(", ") + '</div>' : "") +
      '<div class="result-actions">' +
      '<button class="btn btn-soft" data-act="dex">도감 보기</button>' +
      '<button class="btn btn-primary" data-act="again">계속 낚시</button>' +
      '</div></div>';
    panelName = "result";
    els.overlay.hidden = false;
    els.panelBody.scrollTop = 0;
    sfx.coin();
    pendingResult = L;
  }

  /* ---------------------------------------------------------------- 패널 클릭 */
  function bindPanels() {
    $("btn-close").addEventListener("click", function () {
      if (panelName === "result") { closePanel(); } else closePanel();
    });
    els.overlay.addEventListener("click", function (e) {
      if (e.target === els.overlay) closePanel();
    });
    els.panelBody.addEventListener("click", function (e) {
      var t = e.target.closest("[data-up],[data-zone],[data-act]");
      if (!t) return;
      if (t.dataset.up) {
        var key = t.dataset.up;
        if (Core.buy(save, key)) {
          sfx.coin();
          persist();
          refreshHud();
          renderShop();
          toast(Core.upgradeInfo(save, key).name + " 강화 완료!");
        }
        return;
      }
      if (t.dataset.zone) {
        var zid = t.dataset.zone;
        var info = Core.unlockInfo(save, zid);
        if (!info.unlocked) {
          if (Core.unlockZone(save, zid)) {
            persist();
            refreshHud();
            sfx.unlock();
            toast(Core.zone(zid).name + " 해금!");
            els.overlay.hidden = true;
            panelName = "";
            startGame(zid);
          }
          return;
        }
        closePanel();
        startGame(zid);
        return;
      }
      var act = t.dataset.act;
      if (act === "again") { closePanel(); }
      if (act === "dex") {
        pendingResult = "stay";
        renderDex();
        panelName = "dex";
        els.panelTitle.textContent = "어종 도감 " + Core.dexCount(save) + " / " + Core.SPECIES.length;
      }
    });
  }

  /* ---------------------------------------------------------------- 시작 */
  function startGame(zid) {
    var i = Core.zoneIndex(zid);
    if (i < 0) i = 0;
    var id = Core.ZONES[i].id;
    if (!Core.zoneUnlocked(save, id)) { openPanel("zones"); return false; }
    save.zone = id;
    save.plays = (save.plays || 0) + 1;
    persist();
    run = Core.newRun(save, id, (Math.random() * 4294967296) >>> 0);
    run.failSettled = false;
    lastPhase = "idle";
    acc = 0;
    applyZoneChrome();
    fx.particles.length = 0;
    fx.ripples.length = 0;
    fx.nibbleSeen = 0;
    fx.jump = 0;
    fx.land = null;
    vis.t = 0;
    vis.dip = 0;
    showScreen("play");
    refreshHud();
    onPhase("", "idle");
    els.action.textContent = "던지기";
    els.overlay.hidden = true;
    panelName = "";
    pendingResult = null;
    return true;
  }

  function goHome() {
    run = null;
    showScreen("home");
    refreshHud();
    els.overlay.hidden = true;
    panelName = "";
  }

  /* ---------------------------------------------------------------- 버튼 */
  function bindButtons() {
    $("btn-play").addEventListener("click", function () {
      sfx.tap();
      if (!Core.zoneUnlocked(save, save.zone)) { openPanel("zones"); return; }
      startGame(save.zone);
    });
    $("btn-home-dex").addEventListener("click", function () { sfx.tap(); openPanel("dex"); });
    $("btn-home-shop").addEventListener("click", function () { sfx.tap(); openPanel("shop"); });
    $("btn-home-zone").addEventListener("click", function () { sfx.tap(); openPanel("zones"); });
    $("btn-help-home").addEventListener("click", function () { sfx.tap(); openPanel("help"); });
    $("btn-back").addEventListener("click", function () { sfx.tap(); goHome(); });
    $("btn-zone").addEventListener("click", function () { sfx.tap(); openPanel("zones"); });
    $("btn-dex").addEventListener("click", function () { sfx.tap(); openPanel("dex"); });
    $("btn-shop").addEventListener("click", function () { sfx.tap(); openPanel("shop"); });
    var toggleSound = function () {
      audio.muted = !audio.muted;
      applyMute();
      if (!audio.muted) sfx.tap();
    };
    $("btn-sound-home").addEventListener("click", toggleSound);
    $("btn-sound").addEventListener("click", toggleSound);
  }

  /* ---------------------------------------------------------------- 루프 */
  var last = 0;
  function frame(ts) {
    var dt = last ? Math.min(0.06, (ts - last) / 1000) : 0.016;
    last = ts;
    if (screen === "play" && run) {
      update(dt);
      if (vis.ready) drawScene(dt);
      var bp = bobberScreen();
      vis.bobX = bp.x; vis.bobY = bp.y;
      if (run.phase === "bite") {
        els.bite.style.left = bp.x + "px";
        els.bite.style.top = (bp.y - 50) + "px";
      }
      /* 텐션 UI */
      var tv = run.phase === "reel" ? run.tension : 0;
      els.tenFill.style.width = (tv * 100).toFixed(1) + "%";
      els.tenNeedle.style.left = (tv * 100).toFixed(1) + "%";
      var st = "안전", cls = "";
      if (tv >= T.redTension) { st = "위험! 손 떼기"; cls = "is-danger"; }
      else if (tv >= T.safeTension) { st = "주의"; cls = "is-warn"; }
      if (els.tenState.textContent !== st) els.tenState.textContent = st;
      els.tenState.className = "ten-state " + cls;
      els.tenWrap.classList.toggle("is-danger", tv >= T.redTension);
    }
    requestAnimationFrame(frame);
  }

  /* ---------------------------------------------------------------- 부팅 */
  function boot() {
    bind();
    bindInput();
    bindButtons();
    bindPanels();
    resize();
    window.addEventListener("resize", function () { if (screen === "play") resize(); });
    window.addEventListener("orientationchange", function () { setTimeout(function () { if (screen === "play") resize(); }, 260); });
    applyMute();
    refreshHud();
    showScreen("home");
    requestAnimationFrame(frame);
  }

  /* ---------------------------------------------------------------- 검증 훅 */
  window.FISHING_TEST = {
    state: function () {
      if (!run) return null;
      return {
        phase: run.phase, tension: run.tension, redTimer: run.redTimer,
        dist: run.dist, distMax: run.distMax, hold: run.hold,
        zone: Core.ZONES[run.zone].id, combo: run.combo, caught: run.caught,
        reason: run.reason, tutorial: run.tutorial,
        fish: run.fish ? { id: run.fish.id, name: run.fish.name, size: run.fish.size, rarity: run.fish.rarity } : null,
        land: run.land ? { id: run.land.id, size: run.land.size, gain: run.land.gain, first: run.land.first, big: run.land.big } : null
      };
    },
    screen: function () { return screen; },
    save: function () { return JSON.parse(JSON.stringify(save)); },
    setSave: function (o) {
      save = Core.sanitizeSave(o);
      persist();
      refreshHud();
      if (run) {
        run = Core.newRun(save, save.zone, 424242);
        lastPhase = "idle";
        onPhase("", "idle");
      }
    },
    reset: function () {
      save = Core.newSave();
      persist();
      run = null;
      goHome();
      refreshHud();
    },
    start: function (zid) { return startGame(zid); },
    tap: function () { doTap(); },
    hold: function (v) { setHold(!!v); },
    autoFish: function (sec) {
      if (!run) return null;
      var n = Math.ceil(sec / T.dt);
      var caught = 0, fails = 0, gold0 = save.gold;
      for (var i = 0; i < n; i++) {
        if (run.phase === "idle") Core.tap(run);
        else if (run.phase === "bite") Core.tap(run);
        else if (run.phase === "reel") Core.setHold(run, run.tension < 0.62);
        Core.step(run);
        if (run.phase === "land") {
          var L = Core.settleLand(save, run);
          if (L) caught += 1;
          run.phase = "idle"; run.land = null; run.fish = null;
          run.dist = 0; run.tension = 0; run.redTimer = 0; run.hold = false;
          lastPhase = "idle";
        } else if (run.phase === "fail") {
          Core.settleFail(save, run);
          fails += 1;
          run.phase = "idle"; run.fish = null; run.dist = 0; run.tension = 0;
          lastPhase = "idle";
        }
      }
      refreshHud();
      persist();
      return { caught: caught, fails: fails, gold: save.gold - gold0 };
    },
    sim: function (cfg) {
      var sv = Core.sanitizeSave(cfg.save || { catches: 5, gold: 100 });
      var r = Core.newRun(sv, cfg.zone || "lake", cfg.seed || 7);
      var snaps = {};
      var steps = cfg.steps || 900;
      var mode = cfg.mode || "chaos";
      var holdAt = cfg.holdAt === undefined ? 0.62 : cfg.holdAt;
      for (var k = 0; k < steps; k++) {
        if (mode === "chaos") {
          var h = (Math.imul(k, 2654435761) ^ (k >>> 3)) >>> 0;
          if (h % 101 < 3) Core.tap(r);
          Core.setHold(r, ((h >>> 9) % 17) < 9);
        } else {
          if (r.phase === "idle" || r.phase === "bite") Core.tap(r);
          else if (r.phase === "reel") Core.setHold(r, r.tension < holdAt);
        }
        Core.step(r);
        if (r.phase === "land") {
          Core.settleLand(sv, r);
          r.phase = "idle"; r.land = null; r.fish = null;
          r.dist = 0; r.tension = 0; r.redTimer = 0; r.hold = false;
        } else if (r.phase === "fail") {
          Core.settleFail(sv, r);
          r.phase = "idle"; r.fish = null;
          r.dist = 0; r.tension = 0; r.redTimer = 0; r.hold = false; r.reason = "";
        }
        if (cfg.snapSteps && cfg.snapSteps.indexOf(k + 1) >= 0) snaps[k + 1] = Core.snapshot(r);
      }
      return { snaps: snaps, state: Core.snapshot(r), save: sv };
    },
    simCatch: function (cfg) {
      cfg = cfg || {};
      var sv = Core.sanitizeSave(cfg.save || { catches: 5, zones: { lake: true, reef: true, open: true, deep: true } });
      var r = Core.newRun(sv, cfg.zone || "lake", cfg.seed || 11);
      var n = Math.ceil((cfg.sec || 60) / T.dt);
      var caught = 0, fails = 0, gold0 = sv.gold, species = [];
      for (var i = 0; i < n; i++) {
        if (r.phase === "idle") Core.tap(r);
        else if (r.phase === "bite") Core.tap(r);
        else if (r.phase === "reel") Core.setHold(r, cfg.blind ? true : r.tension < 0.62);
        Core.step(r);
        if (r.phase === "land") {
          var L = Core.settleLand(sv, r);
          if (L) { caught += 1; species.push(L.id); }
          r.phase = "idle"; r.land = null; r.fish = null;
          r.dist = 0; r.tension = 0; r.redTimer = 0; r.hold = false;
        } else if (r.phase === "fail") {
          Core.settleFail(sv, r);
          fails += 1;
          r.phase = "idle"; r.fish = null; r.dist = 0; r.tension = 0;
        }
      }
      return { caught: caught, fails: fails, gold: sv.gold - gold0, species: species, dex: Object.keys(sv.dex).length };
    },
    selfCheck: function () {
      var out = [];
      function ck(name, ok, detail) { out.push({ name: name, ok: !!ok, detail: detail || "" }); }
      ck("어종 28종", Core.SPECIES.length === 28, String(Core.SPECIES.length));
      ck("어장 4곳", Core.ZONES.length === 4, String(Core.ZONES.length));
      ck("어장별 7종", Core.ZONES.every(function (z) { return Core.zoneSpecies(z.id).length === 7; }));
      ck("id 중복 없음", (function () {
        var s = {}, dup = false;
        Core.SPECIES.forEach(function (p) { if (s[p.id]) dup = true; s[p.id] = 1; });
        return !dup;
      })());
      var c0 = 0;
      Core.SPECIES.forEach(function (p) { c0 += Core.RARITY[p.rarity].w; });
      ck("등급 가중치 합", c0 > 300, c0.toFixed(1));
      var sv = Core.newSave();
      ck("첫 저장 골드 0", sv.gold === 0 && Core.dexCount(sv) === 0);
      ck("호수만 열림", Core.zoneUnlocked(sv, "lake") && !Core.zoneUnlocked(sv, "reef"));
      var r = Core.newRun(sv, "lake", 1);
      ck("첫 낚시는 튜토리얼", r.tutorial === true, String(r.tutorial));
      Core.tap(r);
      ck("탭하면 캐스팅", r.phase === "cast" && r.fish.id === "carp", r.fish && r.fish.id);
      for (var i = 0; i < 60 * 30; i++) {
        if (r.phase === "idle") Core.tap(r);
        else if (r.phase === "bite") Core.tap(r);
        else if (r.phase === "reel") Core.setHold(r, true);
        Core.step(r);
        if (r.phase === "land") break;
      }
      ck("첫 물고기는 그냥 꾹 눌러도 잡힌다", r.phase === "land", r.phase + "/" + r.reason);
      var L = Core.settleLand(sv, r);
      ck("도감 등록", !!L && Core.dexCount(sv) === 1, String(Core.dexCount(sv)));
      ck("골드 적립", sv.gold === L.gain, sv.gold + " vs " + L.gain);
      ck("저장 왕복", JSON.stringify(Core.sanitizeSave(JSON.parse(JSON.stringify(sv)))) === JSON.stringify(sv));
      var bad = Core.sanitizeSave({ gold: -5, up: { rod: 99 }, dex: { nope: { n: 1, best: 1 } }, zones: { deep: true } });
      ck("깨진 저장 정리", bad.gold === 0 && bad.up.rod === 3 && !bad.dex.nope, JSON.stringify(bad.up));
      var s2 = Core.newSave(); s2.gold = 1000;
      ck("장비 구매", Core.buy(s2, "rod") && s2.up.rod === 1 && s2.gold === 840, String(s2.gold));
      ck("장비 최대 제한", (function () { s2.gold = 99999; Core.buy(s2, "rod"); Core.buy(s2, "rod"); return !Core.buy(s2, "rod"); })());
      var s3 = Core.newSave(); s3.gold = 300;
      ck("골드로 어장 해금", Core.unlockZone(s3, "reef") && s3.gold === 0);
      var s4 = Core.newSave(); s4.catches = 6; Core.autoUnlock(s4);
      ck("도감 수로 자동 해금", Core.zoneUnlocked(s4, "reef"));
      return out;
    },
    layout: function () {
      var r = els.canvas.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    },
    bobber: function () { return { x: vis.bobX, y: vis.bobY }; },
    panel: function () { return els.overlay.hidden ? null : els.panelTitle.textContent; },
    closePanel: function () { closePanel(); },
    open: function (name) { openPanel(name); },
    muted: function () { return audio.muted; },
    dex: function () { return Core.dexCount(save); },
    toastText: function () { return els.toast.textContent; },
    hintText: function () { return els.hint.textContent; },
    actionLabel: function () { return els.action.textContent; }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
