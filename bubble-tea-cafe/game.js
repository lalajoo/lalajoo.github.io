/* ==========================================================================
   🧋 뚝딱 버블티 카페 · BOBA CAFE RUSH — 화면 · 입력 · 사운드 · 저장
   규칙은 전부 www/core.js 에 있고, 이 파일은 그리기와 손맛만 담당한다.
   ========================================================================== */
(function () {
  "use strict";

  var C = window.BobaCore;
  var T = C.TUNING;
  var KEY = "boba.cafe.v1";

  var el = {};
  var save, run = null, screen = "home", paused = false;
  var lastResult = null, acc = 0, lastTs = 0;
  var customKey = "", cupKey = "", barRefs = {};
  var reduce = false;
  try {
    reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) { reduce = false; }

  /* ------------------------------ 저장 --------------------------------- */
  function loadSave() {
    var base = C.newSave();
    try {
      var raw = window.localStorage.getItem(KEY);
      if (!raw) return base;
      var d = JSON.parse(raw);
      if (!d || typeof d !== "object") return base;
      base.coins = Math.max(0, d.coins | 0);
      base.day = Math.min(T.days + 1, Math.max(1, d.day | 0));
      base.served = Math.max(0, d.served | 0);
      base.muted = !!d.muted;
      if (d.up) {
        for (var k in base.up) base.up[k] = Math.min(C.UPGRADES[k].max, Math.max(0, d.up[k] | 0));
      }
      if (d.best) {
        base.best.revenue = Math.max(0, d.best.revenue | 0);
        base.best.rush = Math.max(0, d.best.rush | 0);
      }
      if (d.dex && typeof d.dex === "object") {
        for (var key in d.dex) {
          if (d.dex[key]) base.dex[key] = 1;
        }
      }
    } catch (e) { /* 저장소가 막혀 있으면 새 데이터로 시작 */ }
    return base;
  }

  function persist() {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(save));
    } catch (e) { /* 사생활 보호 모드 등 — 저장만 건너뛴다 */ }
  }

  /* ------------------------------ 사운드 -------------------------------- */
  var Sfx = (function () {
    var ctx = null;
    function ac() {
      if (ctx) {
        if (ctx.state === "suspended") { try { ctx.resume(); } catch (e) {} }
        return ctx;
      }
      var A = window.AudioContext || window.webkitAudioContext;
      if (!A) return null;
      try { ctx = new A(); } catch (e) { ctx = null; }
      return ctx;
    }
    function tone(freq, dur, type, vol, when, slide) {
      var c = ac();
      if (!c) return;
      var t0 = c.currentTime + (when || 0);
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.12, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(c.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    }
    var noiseBuf = null;
    function noise(dur, freq, q, vol, when) {
      var c = ac();
      if (!c) return;
      if (!noiseBuf) {
        noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.5), c.sampleRate);
        var data = noiseBuf.getChannelData(0);
        for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      var t0 = c.currentTime + (when || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = freq || 900;
      f.Q.value = q || 1.2;
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.09, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(c.destination);
      src.start(t0); src.stop(t0 + dur + 0.02);
    }
    function play(name, arg) {
      if (save.muted) return;
      var c = ac();
      if (!c) return;
      switch (name) {
        case "pour": noise(0.18, 1000, 0.9, 0.07); tone(320, 0.16, "sine", 0.06, 0, 190); break;
        case "ice": noise(0.09, 3400, 2.4, 0.08); tone(1400, 0.06, "triangle", 0.05); break;
        case "pearl": tone(190, 0.07, "square", 0.05); tone(150, 0.08, "square", 0.045, 0.07); break;
        case "sugar": tone(700, 0.05, "triangle", 0.04); break;
        case "foam": noise(0.14, 700, 1.2, 0.06); break;
        case "tap": tone(620, 0.045, "sine", 0.05); break;
        case "shake": noise(0.08, 1800, 1.6, 0.09); noise(0.08, 2100, 1.6, 0.08, 0.11); noise(0.08, 1600, 1.6, 0.07, 0.22); break;
        case "serve":
          tone(880, 0.28, "sine", 0.11); tone(1320, 0.34, "sine", 0.085, 0.07);
          tone(1760, 0.26, "triangle", 0.04, 0.12);
          break;
        case "coin": tone(1568, 0.08, "triangle", 0.06); tone(2093, 0.1, "triangle", 0.05, 0.06); break;
        case "combo": {
          var n = Math.min(10, arg || 1);
          tone(560 + n * 48, 0.1, "triangle", 0.06);
          tone(840 + n * 60, 0.12, "sine", 0.045, 0.06);
          break;
        }
        case "fever":
          [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.22, "sine", 0.08, i * 0.09); });
          break;
        case "miss": tone(200, 0.18, "sawtooth", 0.05, 0, 120); break;
        case "angry": tone(240, 0.26, "sawtooth", 0.055, 0, 150); break;
        case "levelup": [660, 880, 1100].forEach(function (f, i) { tone(f, 0.2, "sine", 0.07, i * 0.08); }); break;
        default: break;
      }
    }
    return { play: play, unlock: function () { ac(); } };
  })();

  /* ------------------------------ 동물 손님 ----------------------------- */
  var PETS = [
    {"kind": "bear", "body": "#f7d9b8", "ear": "#eec79f", "muzzle": "#fff2df", "nose": "#6b4a33"},
    {"kind": "cat", "body": "#f9cdd8", "ear": "#f2b0c1", "muzzle": "#fff4f7", "nose": "#d1738a"},
    {"kind": "rabbit", "body": "#f4e6d6", "ear": "#e7c9b4", "muzzle": "#fffaf3", "nose": "#c98d76"},
    {"kind": "fox", "body": "#f8bf9a", "ear": "#ee9c72", "muzzle": "#fff3e6", "nose": "#8a4f34"},
    {"kind": "panda", "body": "#fffaf3", "ear": "#6b5548", "muzzle": "#ffffff", "nose": "#4b3a30"},
    {"kind": "frog", "body": "#cfe4b8", "ear": "#b6d29b", "muzzle": "#f6fbee", "nose": "#6f8f52"}
  ];

  function petSvg(i) {
    var p = PETS[i % PETS.length];
    var ears;
    if (p.kind === "rabbit") {
      ears = '<ellipse cx="25" cy="12" rx="5" ry="13" fill="' + p.ear + '"/>' +
             '<ellipse cx="39" cy="12" rx="5" ry="13" fill="' + p.ear + '"/>';
    } else if (p.kind === "fox") {
      ears = '<path d="M12 20L8 2l16 9z" fill="' + p.ear + '"/>' +
             '<path d="M52 20L56 2 40 11z" fill="' + p.ear + '"/>';
    } else if (p.kind === "frog") {
      ears = '<circle cx="22" cy="14" r="7" fill="' + p.body + '"/>' +
             '<circle cx="42" cy="14" r="7" fill="' + p.body + '"/>';
    } else {
      ears = '<circle cx="16" cy="16" r="8" fill="' + p.ear + '"/>' +
             '<circle cx="48" cy="16" r="8" fill="' + p.ear + '"/>';
    }
    return '<svg viewBox="0 0 64 64" aria-hidden="true">' + ears +
      '<circle cx="32" cy="34" r="20" fill="' + p.body + '"/>' +
      '<ellipse cx="32" cy="41" rx="11" ry="8" fill="' + p.muzzle + '"/>' +
      '<circle cx="25" cy="31" r="2.4" fill="#5b4232"/>' +
      '<circle cx="39" cy="31" r="2.4" fill="#5b4232"/>' +
      '<ellipse cx="32" cy="38" rx="2.8" ry="2" fill="' + p.nose + '"/>' +
      '<path d="M26 43q6 5 12 0" fill="none" stroke="' + p.nose + '" stroke-width="1.8" stroke-linecap="round"/>' +
      '<circle cx="19" cy="39" r="3" fill="#ffb8c6" opacity="0.55"/>' +
      '<circle cx="45" cy="39" r="3" fill="#ffb8c6" opacity="0.55"/>' +
      '</svg>';
  }

  /* ------------------------------ 요소 캐시 ----------------------------- */
  function $(id) { return document.getElementById(id); }

  function cacheEls() {
    ["app", "screen-home", "screen-play", "btn-sound", "btn-help", "st-coins", "st-best",
      "st-served", "btn-day", "day-label", "btn-rush", "rush-best", "btn-upgrade", "up-count",
      "btn-dex", "dex-count", "hud-coins", "combo-chip", "combo-x", "fever-chip", "fever-left",
      "hud-mode", "target-text", "hud-clock", "hud-meter", "hud-hearts", "btn-pause",
      "stage", "fx", "customers", "cup-svg", "cup-fill", "cup-face", "cup-status",
      "toast", "floats", "btn-clear", "btn-shake", "ingredients", "overlay", "panel"
    ].forEach(function (id) { el[id] = $(id); });
  }

  /* ------------------------------ 화면 전환 ----------------------------- */
  function setScreen(name) {
    screen = name;
    el["screen-home"].classList.toggle("is-on", name === "home");
    el["screen-play"].classList.toggle("is-on", name === "play");
    if (name === "play") {
      requestAnimationFrame(resizeFx);
    }
  }

  function fmt(n) { return (n | 0).toLocaleString("ko-KR"); }

  function updateHome() {
    el["st-coins"].textContent = fmt(save.coins);
    el["st-best"].textContent = fmt(Math.max(save.best.revenue, save.best.rush));
    el["st-served"].textContent = fmt(save.served);
    if (save.day > T.days) {
      el["day-label"].textContent = "30일 완주! · 무한 러시에 도전";
    } else {
      el["day-label"].textContent = "DAY " + save.day + " · 목표 " + fmt(C.dayTarget(save.day)) + "원";
    }
    el["rush-best"].textContent = "최고 " + fmt(save.best.rush) + "원";
    var done = 0;
    for (var k in save.up) done += save.up[k];
    el["up-count"].textContent = done + " / 8 완료";
    el["dex-count"].textContent = C.dexCount(save) + " / " + C.SIGNATURES.length + " 수집";
    el["btn-sound"].classList.toggle("is-muted", save.muted);
  }

  /* ------------------------------ 판 시작 ------------------------------- */
  function startRun(mode, day) {
    var seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    run = C.newRun({mode: mode, day: day || save.day, seed: seed, up: save.up});
    paused = false;
    acc = 0;
    customKey = "";
    cupKey = "";
    barRefs = {};
    el["customers"].innerHTML = "";
    el["cup-fill"].innerHTML = "";
    el["floats"].innerHTML = "";
    el["cup-svg"].classList.remove("is-shaking", "is-serving");
    el["screen-play"].classList.remove("is-fever");
    setScreen("play");
    closePanel();
    Sfx.unlock();
    updateIngredients();
    renderCustomers();
    renderCup();
    updateAction();
    updateStatus();
    updateHud();
    showToast(mode === "rush" ? "무한 러시! 손님이 떠나면 하트 -1" : "DAY " + run.day + " 영업 시작!");
  }

  /* ------------------------------ 손님 렌더 ----------------------------- */
  function renderCustomers() {
    if (!run) return;
    var key = run.customers.map(function (c) { return c.id + c.phase; }).join("|");
    if (key === customKey) return;
    customKey = key;
    var html = "";
    barRefs = {};
    for (var i = 0; i < run.customers.length; i++) {
      var c = run.customers[i];
      var chips = "";
      for (var j = 0; j < c.ids.length; j++) {
        var ing = C.ingredient(c.ids[j]);
        if (!ing) continue;
        chips += '<li><i style="background:' + ing.color + ';border:1px solid ' + ing.deep + '"></i>' + ing.short + "</li>";
      }
      html += '<div class="cust' + (c.phase === "angry" ? " is-angry" : "") +
        (c.phase === "happy" ? " is-happy" : "") + '" data-id="' + c.id + '">' +
        '<div class="bubble">' + (c.sig ? '<span class="sig">★</span>' : "") +
        '<ul class="chips">' + chips + "</ul></div>" +
        '<div class="who"><div class="pet">' + petSvg(c.look) + "</div>" +
        '<div class="pbar"><i></i></div></div></div>';
    }
    el["customers"].innerHTML = html;
    var cards = el["customers"].querySelectorAll(".cust");
    for (var k = 0; k < cards.length; k++) {
      var id = parseInt(cards[k].getAttribute("data-id"), 10);
      barRefs[id] = cards[k].querySelector(".pbar i");
    }
  }

  function updateCustomers() {
    if (!run) return;
    var match = C.cupMatchesCustomer(run);
    for (var i = 0; i < run.customers.length; i++) {
      var c = run.customers[i];
      var bar = barRefs[c.id];
      var card = el["customers"].querySelector('.cust[data-id="' + c.id + '"]');
      if (bar) {
        var pct = Math.max(0, Math.min(100, (c.patience / c.max) * 100));
        bar.style.width = pct.toFixed(1) + "%";
        bar.classList.toggle("is-mid", pct <= 55 && pct > 26);
        bar.classList.toggle("is-low", pct <= 26);
      }
      if (card) {
        card.classList.toggle("is-match", c.phase === "wait" && match === c);
        card.classList.toggle("is-angry", c.phase === "angry");
        card.classList.toggle("is-happy", c.phase === "happy");
      }
    }
  }

  /* ------------------------------ 컵 그리기 ----------------------------- */
  var CUP_BOTTOM = 178, CUP_TOP = 40;

  function kindOf(id) {
    var ing = C.ingredient(id);
    return ing ? ing.kind : "";
  }

  function renderCup() {
    if (!run) return;
    var key = run.cup.join(",");
    if (key === cupKey) return;
    cupKey = key;
    var ids = run.cup;
    var html = "";
    var tea = null, top = null, ice = false, foam = false, warm = false;
    for (var i = 0; i < ids.length; i++) {
      var kd = kindOf(ids[i]);
      if (kd === "tea" && !tea) tea = ids[i];
      if (kd === "topping" && !top) top = ids[i];
      if (ids[i] === "ice") ice = true;
      if (ids[i] === "warm") warm = true;
      if (ids[i] === "cheese") foam = true;
    }
    if (ids.length) {
      var fillH = Math.min(126, 26 + ids.length * 22);
      var topY = CUP_BOTTOM - fillH;
      var teaColor = tea ? C.ingredient(tea).color : "#f0e0cc";
      var teaDeep = tea ? C.ingredient(tea).deep : "#d8c2aa";
      html += '<rect x="20" y="' + topY + '" width="100" height="' + fillH + '" fill="' + teaColor + '"/>';
      html += '<rect x="20" y="' + (CUP_BOTTOM - 18) + '" width="100" height="18" fill="' + teaDeep + '" opacity="0.28"/>';
      if (foam) {
        html += '<rect x="20" y="' + topY + '" width="100" height="20" fill="#fff1c4"/>' +
          '<circle cx="38" cy="' + (topY + 1) + '" r="9" fill="#fff6dc"/>' +
          '<circle cx="68" cy="' + (topY - 3) + '" r="10" fill="#fff1c4"/>' +
          '<circle cx="98" cy="' + (topY + 1) + '" r="9" fill="#fff6dc"/>';
      }
      if (ice) {
        html += '<g fill="#eff9fd" opacity="0.92" stroke="#cfeaf4" stroke-width="1">' +
          '<rect x="34" y="' + (topY + 30) + '" width="17" height="17" rx="4" transform="rotate(-14 42 ' + (topY + 38) + ')"/>' +
          '<rect x="62" y="' + (topY + 42) + '" width="16" height="16" rx="4" transform="rotate(11 70 ' + (topY + 50) + ')"/>' +
          '<rect x="88" y="' + (topY + 30) + '" width="15" height="15" rx="4" transform="rotate(-7 95 ' + (topY + 37) + ')"/>' +
          "</g>";
      }
      if (top === "pearl") {
        html += '<g fill="#5f3c23">';
        for (var p = 0; p < 9; p++) {
          var px = 34 + (p % 5) * 14 + (p > 4 ? 7 : 0);
          var py = CUP_BOTTOM - 10 - Math.floor(p / 5) * 11;
          html += '<circle cx="' + px + '" cy="' + py + '" r="4.6"/>';
        }
        html += "</g>";
      } else if (top === "coconut") {
        html += '<g fill="#fdf6e7" stroke="#e7d5b6" stroke-width="0.8">';
        for (var q = 0; q < 8; q++) {
          var qx = 36 + (q % 4) * 18;
          var qy = CUP_BOTTOM - 11 - Math.floor(q / 4) * 12;
          html += '<rect x="' + qx + '" y="' + qy + '" width="11" height="8" rx="3" transform="rotate(' + (q % 2 ? 12 : -10) + ' ' + (qx + 5) + ' ' + (qy + 4) + ')"/>';
        }
        html += "</g>";
      } else if (top === "aloe") {
        html += '<g fill="#d8efbd" stroke="#a9d183" stroke-width="0.8">';
        for (var r = 0; r < 8; r++) {
          var rx = 36 + (r % 4) * 18;
          var ry = CUP_BOTTOM - 11 - Math.floor(r / 4) * 12;
          html += '<rect x="' + rx + '" y="' + ry + '" width="10" height="9" rx="4" transform="rotate(' + (r % 2 ? -14 : 9) + ' ' + (rx + 5) + ' ' + (ry + 4) + ')"/>';
        }
        html += "</g>";
      }
      if (warm) {
        html += '<g fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity="0.7">' +
          '<path d="M52 ' + (CUP_TOP - 4) + 'c-4-7 4-10 0-16"/>' +
          '<path d="M70 ' + (CUP_TOP - 6) + 'c-5-8 5-11 0-18"/>' +
          '<path d="M88 ' + (CUP_TOP - 4) + 'c-4-7 4-10 0-16"/></g>';
      }
    }
    el["cup-fill"].innerHTML = html;
    updateStatus();
  }

  /* ------------------------------ 상태 표시 ----------------------------- */
  function viable() {
    if (!run || !run.cup.length) return false;
    for (var i = 0; i < run.customers.length; i++) {
      var c = run.customers[i];
      if (c.phase !== "wait") continue;
      var ok = true;
      for (var j = 0; j < run.cup.length; j++) {
        if (c.ids.indexOf(run.cup[j]) < 0) { ok = false; break; }
      }
      if (ok) return true;
    }
    return false;
  }

  function updateStatus() {
    if (!run) return;
    var st = el["cup-status"];
    st.classList.remove("is-bad", "is-good");
    if (!run.cup.length) {
      st.textContent = "손님 주문을 보고 재료를 담아 보세요";
      return;
    }
    var match = C.cupMatchesCustomer(run);
    if (match) {
      st.textContent = run.shaken ? "완성! 서빙 버튼을 눌러요" : "딱 맞았어요! 쉐이크!";
      st.classList.add("is-good");
    } else if (viable()) {
      st.textContent = "재료를 더 담아요 (" + run.cup.length + "개 담김)";
    } else {
      st.textContent = "주문에 없는 재료가 있어요 — 비우기";
      st.classList.add("is-bad");
    }
  }

  function updateAction() {
    if (!run) return;
    var btn = el["btn-shake"];
    var ids = run.cup;
    var match = C.cupMatchesCustomer(run);
    btn.classList.remove("is-ready", "is-serve");
    if (!ids.length) {
      btn.textContent = "재료를 담아요";
      btn.disabled = true;
    } else if (!match) {
      btn.textContent = viable() ? "재료를 더 담아요" : "레시피를 맞춰요";
      btn.disabled = true;
    } else if (run.shaken && run.shakeLeft <= 0) {
      btn.textContent = "서빙!";
      btn.disabled = false;
      btn.classList.add("is-serve");
    } else if (run.shaken) {
      btn.textContent = "쉐이크 중…";
      btn.disabled = true;
      btn.classList.add("is-ready");
    } else {
      btn.textContent = "쉐이크!";
      btn.disabled = false;
      btn.classList.add("is-ready");
    }
  }

  function updateHud() {
    if (!run) return;
    el["hud-coins"].textContent = fmt(run.revenue);
    el["combo-x"].textContent = "x" + run.combo;
    el["combo-chip"].classList.toggle("is-hot", run.combo >= 3);
    var feverOn = run.fever > 0;
    el["fever-chip"].classList.toggle("is-on", feverOn);
    el["fever-left"].textContent = run.fever.toFixed(1);
    el["screen-play"].classList.toggle("is-fever", feverOn);
    if (run.mode === "day") {
      el["hud-mode"].textContent = "DAY " + run.day;
      el["target-text"].textContent = fmt(run.revenue) + " / " + fmt(run.target) + "원";
      el["hud-clock"].textContent = Math.max(0, Math.ceil(run.duration - run.time));
      el["hud-meter"].style.width = Math.min(100, (run.revenue / run.target) * 100).toFixed(1) + "%";
      el["hud-meter"].parentNode.classList.remove("is-rush");
      el["hud-hearts"].classList.remove("is-on");
    } else {
      el["hud-mode"].textContent = "무한 러시";
      el["target-text"].textContent = "매출 " + fmt(run.revenue) + "원";
      el["hud-clock"].textContent = "+" + Math.floor(run.time) + "s";
      el["hud-meter"].style.width = Math.min(100, (run.combo / T.feverAt) * 100).toFixed(1) + "%";
      el["hud-meter"].parentNode.classList.add("is-rush");
      el["hud-hearts"].classList.add("is-on");
    }
    renderHearts();
  }

  var heartSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.6-4.7-7.6-10A4.4 4.4 0 0 1 12 8.2 4.4 4.4 0 0 1 19.6 11c0 5.3-7.6 10-7.6 10z" fill="#f4879f" stroke="#e06a86" stroke-width="1.2"/></svg>';

  function renderHearts() {
    var want = T.rushHearts;
    var box = el["hud-hearts"];
    if (box.children.length !== want) {
      var h = "";
      for (var i = 0; i < want; i++) h += '<i class="on">' + heartSvg + "</i>";
      box.innerHTML = h;
    }
    for (var j = 0; j < box.children.length; j++) {
      box.children[j].classList.toggle("off", j >= run.hearts);
    }
  }

  /* ------------------------------ 토스트 -------------------------------- */
  var toastTimer = null;
  function showToast(msg) {
    var t = el["toast"];
    t.textContent = msg;
    t.classList.add("is-on");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("is-on"); }, 1400);
  }

  function floatText(text, gold) {
    var d = document.createElement("div");
    d.className = "float-txt" + (gold ? " is-gold" : "");
    d.textContent = text;
    d.style.left = "50%";
    d.style.top = "62%";
    el["floats"].appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 950);
  }

  /* ------------------------------ 재료 버튼 ----------------------------- */
  var ING_ORDER = ["pearl", "coconut", "aloe", "cheese", "brown", "matcha", "strawberry",
    "taro", "ice", "warm", "less", "sweet"];
  var KIND_LABEL = {"tea": "차", "topping": "토핑", "foam": "폼", "sugar": "당도", "temp": "온도"};

  function buildIngredients() {
    var html = "";
    for (var i = 0; i < ING_ORDER.length; i++) {
      var ing = C.ingredient(ING_ORDER[i]);
      html += '<button class="ing" data-id="' + ing.id + '" aria-label="' + ing.name + '">' +
        '<span class="dot" style="--c:' + ing.color + ';--d:' + ing.deep + '"></span>' +
        "<b>" + ing.short + "</b><em>" + KIND_LABEL[ing.kind] + "</em></button>";
    }
    el["ingredients"].innerHTML = html;
  }

  function updateIngredients() {
    if (!run) return;
    var allow = C.allowedIds(C.unlocks(run.mode === "rush" ? T.days : run.day));
    var btns = el["ingredients"].querySelectorAll(".ing");
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle("is-locked", allow.indexOf(btns[i].getAttribute("data-id")) < 0);
    }
  }

  function onIngredient(btn) {
    if (screen !== "play" || !run || paused || run.phase !== "play") return;
    var id = btn.getAttribute("data-id");
    var res = C.tapIngredient(run, id);
    if (res === "add" || res === "extra") {
      btn.classList.remove("is-pop");
      void btn.offsetWidth;
      btn.classList.add("is-pop");
      var kd = kindOf(id);
      Sfx.play(kd === "tea" ? "pour" : id === "ice" ? "ice" :
        (id === "pearl" || id === "coconut" || id === "aloe") ? "pearl" :
          id === "cheese" ? "foam" : "sugar");
      if (res === "extra") {
        Sfx.play("miss");
        showToast("주문에 없는 재료예요 · 비우기로 다시!");
      }
      renderCup();
      updateAction();
      updateStatus();
      burst(0.5, 0.55, id === "cheese" ? "#fff0bf" : "#ffd7e0", 5);
    } else if (res === "already") {
      Sfx.play("tap");
      showToast("이미 담았어요");
    } else if (res === "locked") {
      Sfx.play("miss");
      showToast("아직 해금되지 않은 재료예요");
    }
  }

  /* ------------------------------ 버튼 동작 ----------------------------- */
  function doAction() {
    if (!run || paused || run.phase !== "play") return;
    if (!run.shaken) {
      var r = C.tapShake(run);
      if (r === "shake") {
        Sfx.play("shake");
        el["cup-svg"].classList.add("is-shaking");
        var ms = Math.max(120, T.shakeTiers[run.up.shaker] * 1000);
        setTimeout(function () {
          el["cup-svg"].classList.remove("is-shaking");
          if (run) { updateAction(); }
        }, ms);
        updateAction();
        updateStatus();
      } else if (r === "notready") {
        showToast("레시피와 달라요 — 재료를 확인해요");
        Sfx.play("miss");
      }
      return;
    }
    if (run.shakeLeft > 0) { showToast("아직 쉐이크 중!"); return; }
    var res = C.tapServe(run);
    if (res.indexOf("serve:") === 0 || res.indexOf("sig:") === 0) {
      var parts = res.split(":");
      var gain = parseInt(parts[1], 10) || 0;
      var sig = parts[2] || "";
      if (sig && C.unlockDex(save, sig)) {
        persist();
        showToast("새 시그니처 등록! ★");
        Sfx.play("levelup");
      }
      onServed(gain);
    } else if (res === "nomatch") {
      showToast("이 주문이 없어요");
      Sfx.play("miss");
    } else if (res === "shaking") {
      showToast("아직 쉐이크 중!");
    }
    updateAction();
    renderCup();
    updateStatus();
    updateHome();
  }

  function onServed(gain) {
    floatText("+" + fmt(gain) + "원", run.fever > 0);
    Sfx.play("serve");
    Sfx.play("combo", run.combo);
    Sfx.play("coin");
    el["cup-svg"].classList.remove("is-served");
    void el["cup-svg"].offsetWidth;
    el["cup-svg"].classList.add("is-served");
    burst(0.5, 0.42, "#ffc9d6", 16, true);
    if (run.fever > 0) {
      Sfx.play("fever");
      showToast("FEVER! 골든 보너스 ×2");
      burst(0.5, 0.3, "#ffd977", 14);
    }
    renderCustomers();
    updateCustomers();
    updateHud();
  }

  function clearCupTap() {
    if (!run || paused) return;
    if (!run.cup.length) { showToast("컵이 비어 있어요"); return; }
    C.clearCup(run);
    cupKey = "__reset__";
    renderCup();
    updateAction();
    updateStatus();
    showToast("컵을 비웠어요");
    Sfx.play("pour");
  }

  /* ------------------------------ 결과 ---------------------------------- */
  function finishRun() {
    if (!run || run.phase === "play") return;
    lastResult = C.settle(save, run);
    persist();
    updateHome();
    openResult();
    Sfx.play(lastResult && lastResult.clear ? "levelup" : "coin");
  }

  function openResult() {
    var r = lastResult;
    if (!r) return;
    var title = r.mode === "rush" ? "러시 종료!" : (r.clear ? "영업 성공!" : "영업 종료");
    var hero = r.revenue;
    var html = '<h2>' + title + "</h2>" +
      '<div class="result-hero"><div class="big">' + fmt(hero) + '원</div>' +
      '<div class="cap">' + (r.mode === "rush" ? "이번 판 매출" : "목표 " + fmt(r.target) + "원") + "</div></div>" +
      '<div class="result-grid">' +
      "<div><b>" + r.served + "</b><span>서빙한 잔</span></div>" +
      "<div><b>x" + r.bestCombo + "</b><span>최고 콤보</span></div>" +
      "<div><b>" + r.missed + "</b><span>떠난 손님</span></div></div>";
    if (r.mode === "day") {
      html += r.clear
        ? '<p class="result-clear">목표 달성! +' + fmt(r.gained) + '원 · 보너스 +' + fmt(r.bonus) + "원</p>"
        : '<p class="result-ready">목표까지 ' + fmt(Math.max(0, r.target - r.revenue)) + "원 남았어요</p>";
    } else {
      html += '<p class="result-clear">최고 매출 ' + fmt(save.best.rush) + "원</p>";
    }
    if (r.allClear) {
      html += '<p class="result-clear">🎉 30일 영업 완주! 이제 무한 러시로 최고 기록에 도전해요</p>';
    }
    html += '<div class="close-row">';
    if (r.mode === "day") {
      html += r.clear
        ? '<button class="btn-primary" data-act="next" data-day="' + (r.day + 1) + '">다음 날 시작</button>'
        : '<button class="btn-primary" data-act="retry" data-day="' + r.day + '">다시 도전</button>';
    } else {
      html += '<button class="btn-primary" data-act="rush-again">한 판 더</button>';
    }
    html += '<button class="btn-ghost" data-act="home">홈으로</button></div>';
    openPanel(html);
    paused = true;
  }

  /* ------------------------------ 패널 ---------------------------------- */
  function openPanel(html) {
    el["panel"].innerHTML = html;
    el["overlay"].classList.remove("is-off");
  }

  function closePanel() {
    el["overlay"].classList.add("is-off");
    el["panel"].innerHTML = "";
  }

  function panelOpen() { return !el["overlay"].classList.contains("is-off"); }

  function openHelp() {
    var legend = C.INGREDIENTS.map(function (i) {
      return '<span style="border-color:' + i.deep + '55">' + i.name + "</span>";
    }).join("");
    openPanel('<h2>이렇게 해요</h2>' +
      '<ul class="help-list">' +
      "<li>손님 말풍선의 <b>재료를 모두</b> 탭해서 컵에 담아요. 순서는 상관없어요.</li>" +
      "<li>딱 맞으면 <b>쉐이크!</b> → <b>서빙!</b> 두 번 탭으로 완성.</li>" +
      "<li>주문에 없는 재료를 담으면 컵이 빨개져요. <b>비우기</b>로 다시 만들 수 있어요.</li>" +
      "<li>빠르게 서빙하면 <b>콤보</b>가 쌓이고, 5콤보마다 <b>피버 타임 ×2</b>!</li>" +
      "<li>★ 표시는 <b>시그니처 메뉴</b> — 처음 서빙하면 도감에 등록돼요.</li>" +
      "<li>번 코인으로 <b>카페 업그레이드</b> 4종을 올려 보세요.</li>" +
      "</ul>" +
      '<div class="legend">' + legend + "</div>" +
      '<div class="close-row"><button class="btn-primary" data-act="close">알겠어요</button></div>');
  }

  function openUpgrades() {
    var icons = {
      "cup": '<svg viewBox="0 0 24 24"><path d="M7 4h10l-1.2 14a2 2 0 0 1-2 1.8h-3.6a2 2 0 0 1-2-1.8z" fill="#fff6e7" stroke="#c9946a" stroke-width="1.6"/><path d="M9 8h6" stroke="#c9946a" stroke-width="1.6"/><path d="M14.5 4l1.6-3" stroke="#f79fb3" stroke-width="2"/></svg>',
      "patience": '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.4" fill="#fff6e7" stroke="#c9946a" stroke-width="1.6"/><path d="M12 7.4V12l3 2" fill="none" stroke="#c9946a" stroke-width="1.7" stroke-linecap="round"/></svg>',
      "shaker": '<svg viewBox="0 0 24 24"><path d="M8 6h8l-1.4 13a2 2 0 0 1-2 1.8h-1.2a2 2 0 0 1-2-1.8z" fill="#fff6e7" stroke="#c9946a" stroke-width="1.6"/><path d="M9 3.4h6" stroke="#c9946a" stroke-width="1.8" stroke-linecap="round"/><path d="M6.5 11c2 1.4 4-1.4 6 0s4-1.4 6 0" fill="none" stroke="#f79fb3" stroke-width="1.6"/></svg>',
      "sign": '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="9" rx="2" fill="#fff6e7" stroke="#c9946a" stroke-width="1.6"/><path d="M12 15v6M8 21h8" stroke="#c9946a" stroke-width="1.6" stroke-linecap="round"/></svg>'
    };
    var html = '<h2>카페 업그레이드</h2><p>번 코인 ' + fmt(save.coins) + "원으로 가게를 키워요.</p><div class=\"up-list\">";
    for (var k in C.UPGRADES) {
      var info = C.upgradeInfo(save, k);
      var label = info.maxed ? "MAX" : fmt(info.cost) + "원";
      html += '<div class="up-row"><div class="up-ico">' + icons[k] + "</div>" +
        '<div class="up-body"><b>' + info.name + "  Lv." + info.tier + "/" + info.max + "</b>" +
        "<span>" + info.desc + "</span></div>" +
        '<button class="up-buy' + (info.maxed ? " is-max" : "") + '" data-buy="' + k + '"' +
        (info.maxed || !info.affordable ? " disabled" : "") + ">" + label + "</button></div>";
    }
    html += '</div><div class="close-row"><button class="btn-primary" data-act="close">닫기</button></div>';
    openPanel(html);
  }

  function buyUpgrade(key) {
    if (!C.buy(save, key)) { Sfx.play("miss"); return; }
    persist();
    Sfx.play("levelup");
    updateHome();
    openUpgrades();
    showToast("업그레이드 완료!");
  }

  function openDex() {
    var html = '<h2>시그니처 메뉴 도감</h2><p>' + C.dexCount(save) + " / " + C.SIGNATURES.length +
      " 수집 · ★ 주문을 서빙하면 등록돼요.</p><div class=\"dex-list\">";
    for (var i = 0; i < C.SIGNATURES.length; i++) {
      var sg = C.SIGNATURES[i];
      var got = !!save.dex[sg.key];
      html += '<div class="dex-item' + (got ? "" : " is-off") + '"><b>' + (got ? sg.name : "???") + "</b>" +
        '<ul class="chips">' + sg.ids.map(function (id) {
          var ing = C.ingredient(id);
          return "<li><i style=\"background:" + ing.color + ";border:1px solid " + ing.deep + "\"></i>" +
            (got ? ing.short : "?") + "</li>";
        }).join("") + "</ul></div>";
    }
    html += '</div><div class="close-row"><button class="btn-primary" data-act="close">닫기</button></div>';
    openPanel(html);
  }

  function openPause() {
    paused = true;
    openPanel('<h2>잠시 멈춤</h2><p>손님이 기다리고 있어요. 준비되면 이어서 해요.</p>' +
      '<div class="close-row"><button class="btn-primary" data-act="resume">이어하기</button>' +
      '<button class="btn-ghost" data-act="home">홈으로</button></div>');
  }

  function goHome() {
    paused = false;
    run = null;
    closePanel();
    setScreen("home");
    updateHome();
  }

  /* ------------------------------ 파티클 -------------------------------- */
  var fx = {ctx: null, w: 0, h: 0, parts: [], bubbles: [], lastBubble: 0, t: 0};

  function resizeFx() {
    if (!el["fx"]) return;
    var r = el["fx"].getBoundingClientRect();
    if (!r.width || !r.height) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    el["fx"].width = Math.round(r.width * dpr);
    el["fx"].height = Math.round(r.height * dpr);
    fx.w = r.width; fx.h = r.height;
    fx.ctx = el["fx"].getContext("2d");
    if (fx.ctx) fx.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function burst(rx, ry, color, n, star) {
    if (reduce || !fx.ctx) return;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = 40 + Math.random() * 120;
      fx.parts.push({
        x: fx.w * rx, y: fx.h * ry,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
        r: 2 + Math.random() * 4, life: 0.55 + Math.random() * 0.5, max: 1,
        color: color, star: !!star
      });
    }
  }

  function drawFx(dt) {
    if (!fx.ctx || screen !== "play") return;
    var c = fx.ctx;
    c.clearRect(0, 0, fx.w, fx.h);

    if (!reduce) {
      fx.lastBubble -= dt;
      if (fx.lastBubble <= 0) {
        fx.lastBubble = 0.42 + Math.random() * 0.5;
        fx.bubbles.push({
          x: 18 + Math.random() * Math.max(10, fx.w - 36),
          y: fx.h + 10, r: 3 + Math.random() * 7,
          vy: 18 + Math.random() * 26, drift: (Math.random() - 0.5) * 12,
          a: 0.28 + Math.random() * 0.2, ph: Math.random() * 6.28
        });
      }
      for (var b = fx.bubbles.length - 1; b >= 0; b--) {
        var bb = fx.bubbles[b];
        bb.y -= bb.vy * dt;
        bb.ph += dt * 2;
        bb.x += Math.sin(bb.ph) * bb.drift * dt;
        if (bb.y < -14) { fx.bubbles.splice(b, 1); continue; }
        c.beginPath();
        c.arc(bb.x, bb.y, bb.r, 0, Math.PI * 2);
        c.fillStyle = "rgba(255,255,255," + bb.a + ")";
        c.fill();
        c.strokeStyle = "rgba(244,180,196," + (bb.a + 0.15) + ")";
        c.lineWidth = 1;
        c.stroke();
      }
    }

    for (var i = fx.parts.length - 1; i >= 0; i--) {
      var p = fx.parts[i];
      p.life -= dt;
      if (p.life <= 0) { fx.parts.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 240 * dt;
      var alpha = Math.max(0, Math.min(1, p.life * 1.8));
      c.globalAlpha = alpha;
      c.fillStyle = p.color;
      if (p.star) {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.life * 3);
        c.fillRect(-p.r, -p.r * 0.4, p.r * 2, p.r * 0.8);
        c.fillRect(-p.r * 0.4, -p.r, p.r * 0.8, p.r * 2);
        c.restore();
      } else {
        c.beginPath();
        c.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
    }
  }

  /* ------------------------------ 게임 루프 ----------------------------- */
  function handleEvents(evs) {
    if (!run) return;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e === "new" || e.indexOf("leave:") === 0) {
        renderCustomers();
      } else if (e.indexOf("angry:") === 0) {
        Sfx.play("angry");
        showToast("손님이 화나서 떠났어요 😢");
        renderCustomers();
      } else if (e === "feverend") {
        showToast("피버 종료 — 콤보를 이어가요!");
      } else if (e === "shaken") {
        updateAction();
        updateStatus();
      } else if (e === "dayend" || e === "rushend") {
        finishRun();
      }
    }
  }

  function frame(ts) {
    var dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 16 / 1000;
    lastTs = ts;
    if (screen === "play" && run && !paused && !panelOpen() && run.phase === "play") {
      acc += dt;
      var guard = 0;
      while (acc >= T.step && guard < 12) {
        var evs = C.step(run, T.step);
        acc -= T.step;
        guard++;
        handleEvents(evs);
        if (!run || run.phase !== "play") break;
      }
      updateCustomers();
      updateHud();
      updateAction();
      updateStatus();
    }
    drawFx(dt);
    requestAnimationFrame(frame);
  }

  /* ------------------------------ 이벤트 연결 --------------------------- */
  function bind() {
    el["btn-day"].addEventListener("click", function () {
      Sfx.unlock();
      if (save.day > T.days) {
        showToast("30일 완주! 무한 러시에 도전해요");
        startRun("rush");
        return;
      }
      startRun("day", save.day);
    });
    el["btn-rush"].addEventListener("click", function () { Sfx.unlock(); startRun("rush"); });
    el["btn-upgrade"].addEventListener("click", function () { Sfx.play("tap"); openUpgrades(); });
    el["btn-dex"].addEventListener("click", function () { Sfx.play("tap"); openDex(); });
    el["btn-help"].addEventListener("click", function () { Sfx.play("tap"); openHelp(); });
    el["btn-sound"].addEventListener("click", function () {
      save.muted = !save.muted;
      persist();
      el["btn-sound"].classList.toggle("is-muted", save.muted);
      if (!save.muted) { Sfx.unlock(); Sfx.play("tap"); }
    });
    el["btn-pause"].addEventListener("click", function () { if (run && run.phase === "play") openPause(); });
    el["btn-clear"].addEventListener("click", clearCupTap);
    el["btn-shake"].addEventListener("click", doAction);
    el["ingredients"].addEventListener("click", function (e) {
      var btn = e.target.closest(".ing");
      if (btn) onIngredient(btn);
    });
    el["overlay"].addEventListener("click", function (e) {
      if (e.target === el["overlay"] && !paused) closePanel();
    });
    el["panel"].addEventListener("click", function (e) {
      var buy = e.target.closest("[data-buy]");
      if (buy) { buyUpgrade(buy.getAttribute("data-buy")); return; }
      var t = e.target.closest("[data-act]");
      if (!t) return;
      var act = t.getAttribute("data-act");
      if (act === "close") { closePanel(); if (run && run.phase === "play") paused = false; }
      else if (act === "home") goHome();
      else if (act === "resume") { closePanel(); paused = false; }
      else if (act === "next") { startRun("day", parseInt(t.getAttribute("data-day"), 10) || save.day); }
      else if (act === "retry") { startRun("day", parseInt(t.getAttribute("data-day"), 10) || save.day); }
      else if (act === "rush-again") { startRun("rush"); }
    });
    window.addEventListener("resize", function () {
      resizeFx();
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden && run && run.phase === "play" && screen === "play" && !paused) openPause();
    });
  }

  /* ============================== 테스트 훅 ============================= */
  function testApi() {
    window.BOBA_TEST = {
      state: function () { return run; },
      saveState: function () { return save; },
      screen: function () { return screen; },
      paused: function () { return paused; },
      cups: function () { return run ? run.cup.slice() : []; },
      startDay: function (d) { startRun("day", d || save.day); },
      startRush: function () { startRun("rush"); },
      spawnOrder: function (ids, sig) {
        if (!run) return null;
        return C.spawnCustomer(run, {ids: ids.slice(), sig: sig || ""});
      },
      advance: function (sec) {
        if (!run) return null;
        var n = Math.round(sec / T.step);
        for (var i = 0; i < n; i++) {
          var evs = C.step(run, T.step);
          handleEvents(evs);
          if (run.phase !== "play") break;
        }
        updateCustomers();
        updateHud();
        updateAction();
        updateStatus();
        renderCup();
        return run;
      },
      tapIng: function (id) { var r = C.tapIngredient(run, id); renderCup(); updateAction(); updateStatus(); return r; },
      shake: function () { return C.tapShake(run); },
      serve: function () {
        var r = C.tapServe(run);
        if (r.indexOf("serve:") === 0 || r.indexOf("sig:") === 0) {
          var p = r.split(":");
          if (p[2]) { C.unlockDex(save, p[2]); persist(); }
          onServed(parseInt(p[1], 10) || 0);
        }
        renderCup(); updateAction(); updateStatus();
        return r;
      },
      clear: function () { return C.clearCup(run); },
      buy: function (k) { var ok = C.buy(save, k); if (ok) persist(); updateHome(); return ok; },
      openUpgrades: openUpgrades,
      openDex: openDex,
      openHelp: openHelp,
      openResult: openResult,
      render: function () { renderCustomers(); renderCup(); updateHud(); updateAction(); updateStatus(); },
      layout: function () {
        var cup = document.getElementById("cup-svg").getBoundingClientRect();
        var btns = Array.prototype.map.call(document.querySelectorAll(".ing"), function (b) {
          var r = b.getBoundingClientRect();
          return {x: r.x, y: r.y, w: r.width, h: r.height};
        });
        var cards = Array.prototype.map.call(document.querySelectorAll(".cust"), function (b) {
          var r = b.getBoundingClientRect();
          return {x: r.x, y: r.y, w: r.width, h: r.height};
        });
        return {cup: {x: cup.x, y: cup.y, w: cup.width, h: cup.height},
                ings: btns, cards: cards, vw: innerWidth, vh: innerHeight};
      },
      reset: function () {
        save = C.newSave();
        persist();
        run = null;
        paused = false;
        closePanel();
        setScreen("home");
        updateHome();
      },
      sim: function (cfg) {
        var s = C.newRun({mode: cfg.mode, day: cfg.day, seed: cfg.seed, up: cfg.up});
        var snaps = {}, evs = {}, i;
        for (i = 0; i < cfg.events.length; i++) {
          var e = cfg.events[i];
          (evs[e[0]] = evs[e[0]] || []).push(e);
        }
        var log = [];
        for (var k = 0; k < cfg.endStep; k++) {
          var ev = C.step(s, C.TUNING.step);
          var list = evs[k] || [];
          for (i = 0; i < list.length; i++) {
            var a = list[i];
            if (a[1] === "ing") ev.push("do:" + C.tapIngredient(s, a[2]));
            else if (a[1] === "shake") ev.push("do:" + C.tapShake(s));
            else if (a[1] === "serve") ev.push("do:" + C.tapServe(s));
            else if (a[1] === "clear") ev.push("do:" + C.clearCup(s));
            else if (a[1] === "order") C.spawnCustomer(s, {ids: a[2], sig: a[3] || ""});
          }
          log = log.concat(ev);
          if (cfg.snapSteps.indexOf(k) >= 0) snaps[String(k)] = C.snapshot(s);
        }
        return {snaps: snaps, log: log, state: C.snapshot(s)};
      },
      selfCheck: function () {
        var out = [];
        function ck(name, ok, detail) { out.push({name: name, ok: !!ok, detail: detail || ""}); }
        ck("TUNING 로드", !!T && T.daySeconds === 50, String(T.daySeconds));
        ck("외부 리소스 0건",
          document.querySelectorAll('link[href^="http"],script[src^="http"],img[src^="http"]').length === 0);
        var r = C.newRun({mode: "day", day: 1, seed: 11, up: {cup: 0, patience: 0, shaker: 0, sign: 0}});
        C.spawnCustomer(r, {ids: ["brown", "ice"], sig: ""});
        ck("재료 담기", C.tapIngredient(r, "brown") === "add");
        ck("컵에 담김", r.cup.length === 1, String(r.cup.length));
        ck("중복 방지", C.tapIngredient(r, "brown") === "already");
        ck("완성 전 서빙 불가", C.tapServe(r) === "nomatch");
        C.tapIngredient(r, "ice");
        ck("레시피 완성", !!C.cupMatchesCustomer(r));
        ck("쉐이크 시작", C.tapShake(r) === "shake");
        ck("쉐이크 중 서빙 막힘", C.tapServe(r) === "shaking");
        for (var i = 0; i < 20; i++) C.step(r, T.step);
        var res = C.tapServe(r);
        ck("서빙 성공", res.indexOf("serve:") === 0, res);
        ck("매출 기록", r.revenue > 0, String(r.revenue));
        ck("컵 비워짐", r.cup.length === 0);
        ck("업그레이드 가격", C.upgradeInfo(save, "cup").cost === 900);
        ck("저장소 동작", (function () {
          try {
            window.localStorage.setItem(KEY + ".probe", "1");
            window.localStorage.removeItem(KEY + ".probe");
            return true;
          } catch (e) { return false; }
        })());
        var L = this.layout();
        ck("레이아웃 · 재료 버튼 12개", L.ings.length === 12, String(L.ings.length));
        ck("레이아웃 · 컵 표시", L.cup.w > 40 && L.cup.h > 60, L.cup.w + "x" + L.cup.h);
        return out;
      }
    };
  }

  /* ------------------------------ 부팅 ---------------------------------- */
  cacheEls();
  save = loadSave();
  buildIngredients();
  bind();
  testApi();
  updateHome();
  setScreen("home");
  requestAnimationFrame(frame);
  window.addEventListener("load", function () { resizeFx(); });
})();
