/* 🍱 도시락 쏙쏙 정리 — game.js
 *  드래그 & 탭 회전 · 힌트 · 40스테이지 · 데일리 · 도감 · localStorage 저장
 */
(function () {
  "use strict";

  var Core = window.BentoCore;
  var STAGES = window.BENTO_STAGES || [];
  var KEY = "bentopacking.v1";
  var U = 100, PAD = 18;          // SVG 단위 좌표계
  var $ = function (s) { return document.querySelector(s); };

  // ─────────────────────────────── 반찬 팔레트
  var FOODS = {
    egg:      { name: "계란말이",   light: "#ffe9a8", base: "#f8d97c", dark: "#eec257", edge: "#d9ab48" },
    rice:     { name: "주먹밥",     light: "#fffdf6", base: "#faf2de", dark: "#e8dabc", edge: "#d2c19d" },
    sausage:  { name: "비엔나",     light: "#ffb9a2", base: "#ee927a", dark: "#d9755d", edge: "#c46550" },
    shrimp:   { name: "새우튀김",   light: "#ffc98f", base: "#f3a862", dark: "#d98d4b", edge: "#bd7839" },
    broccoli: { name: "브로콜리",   light: "#b3d998", base: "#8fbe72", dark: "#6f9c52", edge: "#5c8642" },
    tomato:   { name: "방울토마토", light: "#ff9b8e", base: "#e56c61", dark: "#c75046", edge: "#ad4037" },
    cutlet:   { name: "치즈돈까스", light: "#ffd79a", base: "#e4b676", dark: "#c3944f", edge: "#a87d3f" },
    salmon:   { name: "연어",       light: "#ffc4ad", base: "#f4a689", dark: "#d57f63", edge: "#bd6c51" },
    bulgogi:  { name: "불고기",     light: "#c9886b", base: "#ae6d54", dark: "#8b4f39", edge: "#74402e" }
  };

  function foodDefs() {
    var s = "<defs>";
    s += '<linearGradient id="wood" x1="0" y1="0" x2="0" y2="1">' +
         '<stop offset="0" stop-color="#dcb37e"/><stop offset=".55" stop-color="#c99b63"/><stop offset="1" stop-color="#b0803f"/></linearGradient>';
    s += '<linearGradient id="wood2" x1="0" y1="0" x2="0.2" y2="1">' +
         '<stop offset="0" stop-color="#d5a86f"/><stop offset="1" stop-color="#ab7838"/></linearGradient>';
    Object.keys(FOODS).forEach(function (k) {
      var f = FOODS[k];
      s += '<linearGradient id="lb-' + k + '" x1="0.12" y1="0" x2="0.35" y2="1">' +
           '<stop offset="0" stop-color="' + f.light + '"/><stop offset=".5" stop-color="' + f.base + '"/>' +
           '<stop offset="1" stop-color="' + f.dark + '"/></linearGradient>';
    });
    s += "</defs>";
    return s;
  }

  function foodArt(food, x, y, u, seed, first) {
    var s = "", i;
    function px(v) { return (x + v * u).toFixed(1); }
    function py(v) { return (y + v * u).toFixed(1); }
    function sz(v) { return (v * u).toFixed(1); }
    switch (food) {
      case "egg":
        s += '<rect x="' + px(.08) + '" y="' + py(.28) + '" width="' + sz(.84) + '" height="' + sz(.14) + '" rx="' + sz(.07) + '" fill="#e0ad43" opacity=".42"/>';
        s += '<rect x="' + px(.08) + '" y="' + py(.56) + '" width="' + sz(.84) + '" height="' + sz(.14) + '" rx="' + sz(.07) + '" fill="#e0ad43" opacity=".34"/>';
        s += '<ellipse cx="' + px(.30) + '" cy="' + py(.16) + '" rx="' + sz(.18) + '" ry="' + sz(.08) + '" fill="#fffdf0" opacity=".6"/>';
        break;
      case "rice":
        if (first) {
          s += '<rect x="' + px(.16) + '" y="' + py(.62) + '" width="' + sz(.68) + '" height="' + sz(.30) + '" rx="' + sz(.05) + '" fill="#37443d" opacity=".88"/>';
        }
        for (i = 0; i < 7; i++) {
          s += '<ellipse cx="' + px(.16 + ((i * 37 + seed * 13) % 66) / 100) + '" cy="' + py(.12 + ((i * 23 + seed * 7) % 62) / 100) +
               '" rx="' + sz(.032) + '" ry="' + sz(.022) + '" fill="#ddcda8" opacity=".85"/>';
        }
        break;
      case "sausage":
        s += '<ellipse cx="' + px(.5) + '" cy="' + py(.5) + '" rx="' + sz(.32) + '" ry="' + sz(.19) + '" fill="#ffc7b1" opacity=".5"/>';
        s += '<path d="M' + px(.22) + ' ' + py(.36) + 'L' + px(.42) + ' ' + py(.31) + '" stroke="#c8654e" stroke-width="' + sz(.05) + '" stroke-linecap="round" opacity=".45"/>';
        s += '<path d="M' + px(.58) + ' ' + py(.70) + 'L' + px(.78) + ' ' + py(.65) + '" stroke="#c8654e" stroke-width="' + sz(.05) + '" stroke-linecap="round" opacity=".45"/>';
        break;
      case "shrimp":
        for (i = 0; i < 6; i++) {
          s += '<circle cx="' + px(.22 + ((i * 29 + seed * 11) % 56) / 100) + '" cy="' + py(.24 + ((i * 41 + seed * 17) % 52) / 100) +
               '" r="' + sz(.042) + '" fill="#c9793c" opacity=".5"/>';
        }
        s += '<path d="M' + px(.26) + ' ' + py(.70) + 'q' + sz(.24) + ' ' + sz(-.06) + ' ' + sz(.48) + ' ' + sz(-.30) +
             '" stroke="#fff2dd" stroke-width="' + sz(.05) + '" fill="none" opacity=".5" stroke-linecap="round"/>';
        break;
      case "broccoli":
        s += '<circle cx="' + px(.34) + '" cy="' + py(.34) + '" r="' + sz(.18) + '" fill="#679a4d" opacity=".5"/>';
        s += '<circle cx="' + px(.63) + '" cy="' + py(.40) + '" r="' + sz(.16) + '" fill="#679a4d" opacity=".42"/>';
        s += '<circle cx="' + px(.47) + '" cy="' + py(.67) + '" r="' + sz(.17) + '" fill="#679a4d" opacity=".46"/>';
        s += '<circle cx="' + px(.25) + '" cy="' + py(.60) + '" r="' + sz(.075) + '" fill="#c3e5a3" opacity=".6"/>';
        break;
      case "tomato":
        s += '<circle cx="' + px(.5) + '" cy="' + py(.53) + '" r="' + sz(.29) + '" fill="#f08a7f" opacity=".92"/>';
        s += '<ellipse cx="' + px(.38) + '" cy="' + py(.40) + '" rx="' + sz(.09) + '" ry="' + sz(.055) + '" fill="#fff" opacity=".7"/>';
        s += '<path d="M' + px(.5) + ' ' + py(.20) + 'l' + sz(-.07) + ' ' + sz(.08) + 'l' + sz(.14) + ' 0z" fill="#6f9c52" opacity=".85"/>';
        break;
      case "cutlet":
        for (i = 0; i < 7; i++) {
          s += '<circle cx="' + px(.18 + ((i * 31 + seed * 19) % 62) / 100) + '" cy="' + py(.18 + ((i * 47 + seed * 23) % 62) / 100) +
               '" r="' + sz(.026) + '" fill="#b98440" opacity=".45"/>';
        }
        if (seed % 3 === 0) {
          s += '<rect x="' + px(.40) + '" y="' + py(.40) + '" width="' + sz(.20) + '" height="' + sz(.20) + '" rx="' + sz(.04) + '" fill="#ffd977" opacity=".9"/>';
        }
        break;
      case "salmon":
        for (i = 0; i < 3; i++) {
          s += '<path d="M' + px(.12) + ' ' + py(.34 + i * .18) + 'q' + sz(.31) + ' ' + sz(-.11) + ' ' + sz(.64) + ' ' + sz(.02) +
               '" stroke="#ffe6d8" stroke-width="' + sz(.045) + '" fill="none" opacity=".62" stroke-linecap="round"/>';
        }
        break;
      case "bulgogi":
        s += '<path d="M' + px(.16) + ' ' + py(.36) + 'q' + sz(.34) + ' ' + sz(-.10) + ' ' + sz(.66) + ' ' + sz(.06) +
             '" stroke="#7d4331" stroke-width="' + sz(.11) + '" fill="none" stroke-linecap="round" opacity=".55"/>';
        s += '<path d="M' + px(.18) + ' ' + py(.64) + 'q' + sz(.30) + ' ' + sz(.08) + ' ' + sz(.62) + ' ' + sz(-.06) +
             '" stroke="#7d4331" stroke-width="' + sz(.09) + '" fill="none" stroke-linecap="round" opacity=".45"/>';
        break;
    }
    return s;
  }

  function foodCell(food, x, y, size, seed, first) {
    var f = FOODS[food] || FOODS.rice;
    var s = '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + size.toFixed(1) + '" height="' + size.toFixed(1) +
            '" rx="' + (size * 0.22).toFixed(1) + '" fill="url(#lb-' + (FOODS[food] ? food : "rice") + ')" stroke="' + f.edge +
            '" stroke-width="' + (size * 0.035).toFixed(1) + '" stroke-opacity=".5"/>';
    s += '<rect x="' + (x + size * .12).toFixed(1) + '" y="' + (y + size * .09).toFixed(1) + '" width="' + (size * .76).toFixed(1) +
         '" height="' + (size * .17).toFixed(1) + '" rx="' + (size * .08).toFixed(1) + '" fill="#fff" opacity=".2"/>';
    s += foodArt(food, x, y, size, seed, first);
    return s;
  }

  function ors(piece) { return Core.orientations(piece.cells); }

  // ─────────────────────────────── 판 SVG 만들기
  function runsOf(list, key) {
    // 같은 줄에서 이어진 칸들을 묶는다
    var map = {};
    list.forEach(function (p) { (map[p[key]] = map[p[key]] || []).push(p[1 - key]); });
    var out = [];
    Object.keys(map).forEach(function (k) {
      var arr = map[k].sort(function (a, b) { return a - b; });
      var start = arr[0], prev = arr[0];
      for (var i = 1; i <= arr.length; i++) {
        if (i < arr.length && arr[i] === prev + 1) { prev = arr[i]; continue; }
        out.push({ line: +k, from: start, to: prev });
        if (i < arr.length) { start = arr[i]; prev = arr[i]; }
      }
    });
    return out;
  }

  function boardSVG(stage, placed, opts) {
    opts = opts || {};
    var model = Core.boardModel(stage);
    var W = model.cols * U + PAD * 2, H = model.rows * U + PAD * 2;
    var s = "";
    var i, r, c;

    // 나무 상자
    s += '<rect x="1.5" y="1.5" width="' + (W - 3) + '" height="' + (H - 3) + '" rx="30" fill="url(#wood)" stroke="#9c6d38" stroke-width="3"/>';
    s += '<rect x="7" y="7" width="' + (W - 14) + '" height="' + (H - 14) + '" rx="25" fill="none" stroke="#ffffff" stroke-opacity=".22" stroke-width="2"/>';
    // 나뭇결
    for (i = 0; i < 5; i++) {
      var gy = 16 + i * (H - 32) / 4;
      s += '<path d="M14 ' + gy.toFixed(1) + 'q' + (W * .3).toFixed(1) + ' ' + (i % 2 ? 5 : -5) + ' ' + (W - 28).toFixed(1) + ' 0" stroke="#9c6d38" stroke-opacity=".11" stroke-width="2" fill="none"/>';
    }
    // 리넨 안감
    s += '<rect x="' + (PAD - 8) + '" y="' + (PAD - 8) + '" width="' + (W - (PAD - 8) * 2) + '" height="' + (H - (PAD - 8) * 2) +
         '" rx="24" fill="#fdf7ea" stroke="#e7d5b8" stroke-width="1.5"/>';

    // 빈 칸 홈
    model.cells.forEach(function (cell) {
      var x = PAD + cell[1] * U + 5, y = PAD + cell[0] * U + 5;
      s += '<rect class="slot" x="' + x + '" y="' + y + '" width="' + (U - 10) + '" height="' + (U - 10) + '" rx="17"/>';
      s += '<rect x="' + (x + 5) + '" y="' + (y + 5) + '" width="' + (U - 20) + '" height="' + (U - 20) + '" rx="13" fill="none" stroke="#fbf3e2" stroke-width="2" opacity=".85"/>';
    });

    // 소스컵 (못 쓰는 칸)
    (stage.blocked || []).forEach(function (b) {
      var cx = PAD + b[1] * U + U / 2, cy = PAD + b[0] * U + U / 2;
      s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (U * 0.31) + '" fill="#f6ecd9" stroke="#dcc7a5" stroke-width="2"/>';
      s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (U * 0.21) + '" fill="#7c4a33"/>';
      s += '<ellipse cx="' + (cx - U * .07) + '" cy="' + (cy - U * .08) + '" rx="' + (U * .07) + '" ry="' + (U * .04) + '" fill="#a97054" opacity=".8"/>';
    });

    // 놓인 반찬
    Object.keys(placed).forEach(function (pid) {
      var p = placed[pid], piece = stage.pieces[+pid];
      if (!piece) return;
      var shapes = ors(piece), shape = shapes[(p.rot || 0) % shapes.length];
      var cls = "piece" + (opts.pop === +pid ? " pop" : "") + (opts.dragging === +pid ? " dragging" : "");
      s += '<g class="' + cls + '" data-pid="' + pid + '">';
      shape.forEach(function (cl, ci) {
        var x = PAD + (p.c + cl[1]) * U + 3, y = PAD + (p.r + cl[0]) * U + 3;
        s += foodCell(piece.food, x, y, U - 6, (ci * 5 + +pid * 3) % 9, ci === 0);
      });
      s += "</g>";
    });

    // 칸막이 (반찬 위에 올려 실제 도시락 칸처럼)
    runsOf((stage.hwalls || []).map(function (p) { return [p[0], p[1]]; }), 0).forEach(function (run) {
      var x0 = PAD + run.from * U + (run.from === 0 ? 5 : -3);
      var x1 = PAD + (run.to + 1) * U + (run.to === model.cols - 1 ? -5 : 3);
      var x = x0, y = PAD + (run.line + 1) * U - 7;
      var w = x1 - x0;
      s += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="14" rx="6" fill="url(#wood2)" stroke="#94662f" stroke-width="1.2"/>';
      s += '<rect x="' + (x + 3) + '" y="' + (y + 2) + '" width="' + (w - 6) + '" height="4" rx="2" fill="#ffffff" opacity=".28"/>';
    });
    runsOf((stage.vwalls || []).map(function (p) { return [p[0], p[1]]; }), 1).forEach(function (run) {
      // key=1 → 세로: line = 열, from~to = 행
      var x = PAD + (run.line + 1) * U - 7;
      var y0 = PAD + run.from * U + (run.from === 0 ? 5 : -3);
      var y1 = PAD + (run.to + 1) * U + (run.to === model.rows - 1 ? -5 : 3);
      var y = y0;
      var h = y1 - y0;
      s += '<rect x="' + x + '" y="' + y + '" width="14" height="' + h + '" rx="6" fill="url(#wood2)" stroke="#94662f" stroke-width="1.2"/>';
      s += '<rect x="' + (x + 2) + '" y="' + (y + 3) + '" width="4" height="' + (h - 6) + '" rx="2" fill="#ffffff" opacity=".28"/>';
    });

    // 힌트 반짝임
    s += '<g class="g-hint">';
    (opts.hintCells || []).forEach(function (cell) {
      var x = PAD + cell[1] * U + 4, y = PAD + cell[0] * U + 4;
      s += '<rect class="hint-cell" x="' + x + '" y="' + y + '" width="' + (U - 8) + '" height="' + (U - 8) + '" rx="18"/>';
    });
    s += "</g>";
    s += '<g class="g-hl"></g>';
    return { W: W, H: H, svg: s };
  }

  function miniBento(stage, placed) {
    var res = boardSVG(stage, placed, {});
    return '<svg viewBox="0 0 ' + res.W + " " + res.H + '" preserveAspectRatio="xMidYMid meet">' + res.svg + "</svg>";
  }

  function stageSolution(stage) {
    var o = {};
    stage.pieces.forEach(function (p, i) {
      var mr = Infinity, mc = Infinity;
      p.sol.forEach(function (c) { if (c[0] < mr) mr = c[0]; if (c[1] < mc) mc = c[1]; });
      o[i] = { r: mr, c: mc, rot: 0 };
    });
    return o;
  }

  // ─────────────────────────────── 저장
  function loadSave() {
    var d = {};
    try { d = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { d = {}; }
    return {
      stages: d.stages || {},
      daily: d.daily || { dates: {}, lastKey: null, streak: 0 },
      sound: d.sound !== false,
      seenHow: !!d.seenHow
    };
  }
  var save = loadSave();
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {}
  }

  // ─────────────────────────────── 상태
  var S = {
    screen: "home", stage: null, mode: "stage", stageId: 0,
    placed: {}, rots: {}, moves: 0, hintsLeft: 0, hint: null,
    finished: false, t0: 0, drag: null, lastPlaced: null, dailyKey: null
  };

  // ─────────────────────────────── 사운드
  var AC = null;
  function audio() {
    if (!AC) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      try { AC = new C(); } catch (e) { return null; }
    }
    if (AC.state === "suspended") { try { AC.resume(); } catch (e) {} }
    return AC;
  }
  function beep(f0, f1, dur, type, gain, delay) {
    var ac = audio();
    if (!ac) return;
    var t = ac.currentTime + (delay || 0);
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.14, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function knock(delay) {
    var ac = audio();
    if (!ac) return;
    var t = ac.currentTime + (delay || 0);
    var len = Math.floor(ac.sampleRate * 0.05);
    var buf = ac.createBuffer(1, len, ac.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    var src = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = 1400;
    src.buffer = buf; g.gain.value = 0.16;
    src.connect(f); f.connect(g); g.connect(ac.destination);
    src.start(t);
  }
  function sfx(name) {
    if (!save.sound) return;
    switch (name) {
      case "place": beep(300, 150, 0.10, "triangle", 0.16); knock(0); break;
      case "rotate": beep(520, 780, 0.07, "sine", 0.10); break;
      case "bad": beep(150, 110, 0.14, "square", 0.08); break;
      case "hint": beep(880, 1180, 0.09, "sine", 0.09); beep(1320, 1500, 0.10, "sine", 0.06, 0.07); break;
      case "win":
        [523, 659, 784, 1047].forEach(function (f, i) { beep(f, f, 0.20, "sine", 0.12, i * 0.10); });
        beep(1568, 1568, 0.36, "sine", 0.07, 0.42);
        break;
      case "tap": beep(660, 640, 0.05, "sine", 0.05); break;
    }
  }

  // ─────────────────────────────── 화면
  function show(name) {
    ["home", "stages", "play", "dex"].forEach(function (n) {
      var el = document.getElementById("screen-" + n);
      if (el) el.classList.toggle("active", n === name);
    });
    S.screen = name;
    if (name === "home") refreshHome();
    if (name === "stages") renderStages();
    if (name === "dex") renderDex();
  }

  function dateLabel(d) {
    var days = ["일", "월", "화", "수", "목", "금", "토"];
    return (d.getMonth() + 1) + "월 " + d.getDate() + "일 (" + days[d.getDay()] + ")";
  }
  function todayKey(d) {
    d = d || new Date();
    var m = String(d.getMonth() + 1), dd = String(d.getDate());
    return d.getFullYear() + "-" + (m.length < 2 ? "0" + m : m) + "-" + (dd.length < 2 ? "0" + dd : dd);
  }
  function solvedCount() { return Object.keys(save.stages).length; }

  function refreshHome() {
    var n = solvedCount();
    $("#home-progress").textContent = n + " / " + STAGES.length;
    $("#dex-count").textContent = n + " / " + STAGES.length;
    $("#daily-date").textContent = dateLabel(new Date());
    var key = todayKey();
    if (save.daily.dates && save.daily.dates[key]) {
      $("#daily-date").textContent = "오늘 완성 ✓" + (save.daily.streak > 1 ? " · " + save.daily.streak + "일째" : "");
    }
    updateSoundIcons();
  }

  function updateSoundIcons() {
    ["#btn-sound", "#btn-play-sound"].forEach(function (s) {
      var el = $(s);
      if (el) el.textContent = save.sound ? "🔊" : "🔇";
    });
  }

  // ─────────────────────────────── 스테이지 목록
  function starsText(n) {
    var s = "";
    for (var i = 0; i < 3; i++) s += '<i class="' + (i < n ? "on" : "") + '">★</i>';
    return s;
  }

  function renderStages() {
    var groups = [[0, "입문 · 4×4"], [1, "보통 · 5×5"], [2, "어려움 · 2단"], [3, "장인 · 3단"]];
    var html = "";
    groups.forEach(function (g) {
      var items = STAGES.filter(function (s) { return s.diff === g[0]; });
      if (!items.length) return;
      var done = items.filter(function (s) { return save.stages[s.id]; }).length;
      html += '<section class="stage-sec"><h2><span class="chip d' + g[0] + '">' + g[1].split(" · ")[0] +
              '</span>' + g[1].split(" · ")[1] + ' <span class="count">' + done + "/" + items.length + "</span></h2>";
      html += '<div class="stage-grid">';
      items.forEach(function (s) {
        var rec = save.stages[s.id];
        html += '<button class="stage-card' + (rec ? " done" : "") + '" data-id="' + s.id + '">' +
                '<span class="num">' + s.id + "</span>" +
                '<span class="nm">' + s.name + "</span>" +
                '<span class="st">' + starsText(rec ? rec.stars : 0) + "</span></button>";
      });
      html += "</div></section>";
    });
    $("#stage-list").innerHTML = html;
    $("#stages-progress").textContent = solvedCount() + " / " + STAGES.length;
  }

  // ─────────────────────────────── 플레이 시작
  function seedRot(stage, i) {
    var n = ors(stage.pieces[i]).length;
    return (stage.id * 7 + i * 3 + 1) % n;
  }

  function startStage(stageId, mode, dailyKey) {
    var stage = null;
    if (mode === "daily") {
      stage = Core.makeDaily(dailyKey || todayKey());
      if (!stage) { toast("오늘의 도시락을 만들지 못했어요"); return; }
    } else {
      stage = STAGES[stageId - 1];
      if (!stage) return;
    }
    S.stage = stage;
    S.stageId = stage.id;
    S.mode = mode;
    S.dailyKey = mode === "daily" ? (dailyKey || todayKey()) : null;
    S.placed = {};
    S.rots = {};
    S.moves = 0;
    S.hintsLeft = stage.hints || 2;
    S.hint = null;
    S.finished = false;
    S.lastPlaced = null;
    S.lastMovePid = undefined;
    S.t0 = Date.now();
    stage.pieces.forEach(function (p, i) { S.rots[i] = seedRot(stage, i); });

    $("#play-name").textContent = mode === "daily" ? stage.name : stage.name;
    $("#play-diff").textContent = mode === "daily"
      ? "데일리 · " + dateLabel(new Date(S.dailyKey + "T12:00:00"))
      : stage.diffName + " · 반찬 " + stage.pieces.length + "개";
    $("#board-wrap").classList.remove("done");
    $("#board-cap").classList.remove("hide");
    show("play");
    updateHud();
    renderBoard();
    renderTray();
    if (!save.seenHow) {
      save.seenHow = true; persist();
      setTimeout(function () { $("#overlay-how").hidden = false; }, 260);
    }
  }

  function updateHud() {
    $("#play-moves").textContent = S.moves + "수";
    var pct = S.stage ? Math.round(filledCount() / Math.max(1, totalCells()) * 100) : 0;
    $("#pbar-fill").style.width = pct + "%";
    $("#hint-count").textContent = S.hintsLeft;
    $("#btn-hint").classList.toggle("empty", S.hintsLeft <= 0);
  }

  function fitBoard(vbW, vbH) {
    var area = $("#board-area");
    var maxW = Math.min(area.clientWidth - 22, 470);
    var maxH = area.clientHeight - 26;
    if (!(maxW > 10) || !(maxH > 10)) return;
    var ratio = vbW / vbH;
    var w = Math.min(maxW, maxH * ratio);
    var h = w / ratio;
    if (h > maxH) { h = maxH; w = h * ratio; }
    var svg = $("#bento");
    svg.style.width = Math.floor(w) + "px";
    svg.style.height = Math.floor(h) + "px";
  }

  function renderBoard() {
    var stage = S.stage;
    if (!stage) return;
    var hintCells = S.hint ? S.hint.cells : null;
    var res = boardSVG(stage, S.placed, { pop: S.lastPlaced, dragging: S.drag ? S.drag.pid : null, hintCells: hintCells });
    var svg = $("#bento");
    svg.setAttribute("viewBox", "0 0 " + res.W + " " + res.H);
    svg.innerHTML = res.svg;
    fitBoard(res.W, res.H);
    S.lastPlaced = null;
  }

  function traySVG(piece, rot) {
    var shapes = ors(piece), shape = shapes[rot % shapes.length];
    var bb = Core.bbox(shape);
    var cell = 40;
    var s = '<svg viewBox="0 0 ' + (bb.w * cell) + " " + (bb.h * cell) + '" preserveAspectRatio="xMidYMid meet">';
    shape.forEach(function (cl, ci) {
      s += foodCell(piece.food, cl[1] * cell, cl[0] * cell, cell, (ci * 5) % 9, ci === 0);
    });
    return s + "</svg>";
  }

  function renderTray() {
    var stage = S.stage;
    if (!stage) return;
    var remain = [];
    stage.pieces.forEach(function (p, i) { if (!S.placed[i]) remain.push(i); });
    var html = "";
    remain.forEach(function (i) {
      var piece = stage.pieces[i];
      var shapes = ors(piece);
      var rot = S.rots[i] % shapes.length;
      var badge = shapes.length > 1 ? '<span class="rot-badge">↻</span>' : "";
      html += '<div class="tray-card' + (S.hint && S.hint.pid === i ? " hinting" : "") + '" data-pid="' + i + '" role="button" aria-label="' +
              (FOODS[piece.food] ? FOODS[piece.food].name : "반찬") + '">' + traySVG(piece, rot) + badge + "</div>";
    });
    if (!remain.length) html = '<div class="tray-empty">도시락이 가득 찼어요! 🍱</div>';
    $("#tray").innerHTML = html;
    $("#tray-count").textContent = remain.length + "개";
  }

  // ─────────────────────────────── 배치 판정
  function occupiedMap(exceptPid, rotOverride, rOverride, cOverride) {
    var occ = {};
    Object.keys(S.placed).forEach(function (pid) {
      if (+pid === +exceptPid) return;
      var p = S.placed[pid], piece = S.stage.pieces[+pid];
      var shape = ors(piece)[(p.rot || 0) % ors(piece).length];
      shape.forEach(function (cl) {
        occ[(p.r + cl[0]) + "," + (p.c + cl[1])] = +pid;
      });
    });
    if (rotOverride !== undefined && rotOverride !== null) {
      var piece2 = S.stage.pieces[+exceptPid];
      var shape2 = ors(piece2)[rotOverride % ors(piece2).length];
      shape2.forEach(function (cl) {
        occ[(rOverride + cl[0]) + "," + (cOverride + cl[1])] = -2;
      });
    }
    return occ;
  }

  function modelOf() {
    if (!S._model || S._modelStage !== S.stage) {
      S._model = Core.boardModel(S.stage);
      S._modelStage = S.stage;
    }
    return S._model;
  }

  function canPlace(pid, r, c, rot) {
    var stage = S.stage;
    if (!stage) return false;
    var model = modelOf();
    var piece = stage.pieces[pid];
    var shape = ors(piece)[rot % ors(piece).length];
    var bb = Core.bbox(shape);
    if (r < 0 || c < 0 || r + bb.h > stage.rows || c + bb.w > stage.cols) return false;
    if (!Core.fits(model, shape, r, c)) return false;
    var occ = occupiedMap(pid);
    for (var i = 0; i < shape.length; i++) {
      var rr = r + shape[i][0], cc = c + shape[i][1];
      if (occ[rr + "," + cc] !== undefined) return false;
    }
    return true;
  }

  function cellsAt(pid, r, c, rot) {
    var piece = S.stage.pieces[pid];
    var shape = ors(piece)[rot % ors(piece).length];
    return shape.map(function (cl) { return [r + cl[0], c + cl[1]]; });
  }

  function place(pid, r, c) {
    var rot = S.rots[pid];
    if (!canPlace(pid, r, c, rot)) return false;
    var prev = S.placed[pid];
    if (prev && prev.r === r && prev.c === c) return true;
    S.placed[pid] = { r: r, c: c, rot: rot };
    S.moves++;
    S.lastPlaced = pid;
    S.lastMovePid = pid;
    S.hint = null;
    sfx("place");
    vibrate(8);
    $("#board-cap").classList.add("hide");
    updateHud();
    renderBoard();
    renderTray();
    checkComplete();
    return true;
  }

  function vibrate(ms) {
    if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} }
  }

  function removePiece(pid) {
    if (!S.placed[pid]) return;
    delete S.placed[pid];
    S.hint = null;
    updateHud();
    renderBoard();
    renderTray();
    checkComplete();
  }

  function rotateTray(pid) {
    var n = ors(S.stage.pieces[pid]).length;
    if (n < 2) { sfx("bad"); return; }
    S.rots[pid] = (S.rots[pid] + 1) % n;
    S.hint = null;
    sfx("rotate");
    renderTray();
  }

  function rotatePlaced(pid) {
    var p = S.placed[pid];
    if (!p) return;
    var piece = S.stage.pieces[pid];
    var n = ors(piece).length;
    if (n < 2) { sfx("bad"); wiggle(pid); return; }
    var nr = ((p.rot || 0) + 1) % n;
    var tries = [[p.r, p.c]];
    var bb = Core.bbox(ors(piece)[nr]);
    for (var dr = -1; dr <= 1; dr++) {
      for (var dc = -1; dc <= 1; dc++) {
        if (dr || dc) tries.push([p.r + dr, p.c + dc]);
      }
    }
    for (var i = 0; i < tries.length; i++) {
      if (canPlace(pid, tries[i][0], tries[i][1], nr)) {
        S.rots[pid] = nr;
        S.placed[pid] = { r: tries[i][0], c: tries[i][1], rot: nr };
        S.moves++;
        S.hint = null;
        S.lastPlaced = pid;
        sfx("rotate");
        updateHud();
        renderBoard();
        checkComplete();
        return;
      }
    }
    sfx("bad");
    wiggle(pid);
  }

  function wiggle(pid) {
    var g = document.querySelector('#bento .piece[data-pid="' + pid + '"]');
    if (!g) return;
    g.classList.add("wiggle");
    setTimeout(function () { g.classList.remove("wiggle"); }, 320);
  }

  // ─────────────────────────────── 완성
  function filledCount() {
    var n = 0;
    Object.keys(S.placed).forEach(function (pid) {
      n += S.stage.pieces[+pid].cells.length;
    });
    return n;
  }
  function totalCells() { return S.stage ? modelOf().cells.length : 0; }

  function starsFor(moves) {
    if (moves <= S.stage.moves3) return 3;
    if (moves <= S.stage.moves2) return 2;
    return 1;
  }

  function checkComplete() {
    if (!S.stage || S.finished) return;
    if (filledCount() < totalCells()) return;
    finish();
  }

  function finish() {
    S.finished = true;
    var stars = starsFor(S.moves);
    var secs = Math.max(1, Math.round((Date.now() - S.t0) / 1000));
    $("#board-wrap").classList.add("done");
    sfx("win");
    vibrate([12, 40, 18]);

    if (S.mode === "daily") {
      var key = S.dailyKey || todayKey();
      save.daily.dates = save.daily.dates || {};
      save.daily.dates[key] = { stars: stars, moves: S.moves, at: Date.now() };
      var y = new Date(key + "T12:00:00");
      y.setDate(y.getDate() - 1);
      var yKey = todayKey(y);
      if (save.daily.lastKey === yKey) save.daily.streak = (save.daily.streak || 0) + 1;
      else if (save.daily.lastKey !== key) save.daily.streak = 1;
      save.daily.lastKey = key;
    } else {
      var prev = save.stages[S.stage.id];
      save.stages[S.stage.id] = {
        stars: Math.max(stars, prev ? prev.stars : 0),
        moves: prev ? Math.min(S.moves, prev.moves) : S.moves,
        at: Date.now()
      };
    }
    persist();
    S.result = { stars: stars, secs: secs };
    setTimeout(showClear, 1150);
  }

  function showClear() {
    var stars = S.result.stars;
    var html = "";
    for (var i = 0; i < 3; i++) html += '<i class="' + (i < stars ? "on" : "") + '" style="transition-delay:' + (i * 0.14) + 's">★</i>';
    $("#clear-stars").innerHTML = html;
    $("#clear-mini").innerHTML = miniBento(S.stage, S.placed);
    $("#clear-sub").textContent = S.moves + "수 만에 완성했어요 · " + S.result.secs + "초";
    $("#btn-next").textContent = S.mode === "daily" ? "홈으로" : (S.stageId >= 40 ? "도시락 목록" : "다음 도시락");
    $("#overlay-clear").hidden = false;
  }

  // ─────────────────────────────── 힌트
  function giveHint() {
    if (!S.stage || S.finished) return;
    if (S.hintsLeft <= 0) { toast("힌트를 모두 썼어요"); sfx("bad"); return; }
    var sol = Core.solveState(S.stage, S.placed);
    if (!sol || !sol.length) {
      toast("지금 배치로는 다 못 채워요 · 반찬을 빼 볼까요?");
      sfx("bad");
      var pid = S.lastMovePid;
      if (pid !== undefined && S.placed[pid]) {
        wiggle(pid);
      } else {
        Object.keys(S.placed).forEach(function (p, i) {
          setTimeout(function () { wiggle(+p); }, i * 90);
        });
      }
      return;
    }
    // 아직 안 놓은 반찬 하나 고르기
    var pick = null;
    for (var i = 0; i < sol.length; i++) {
      if (!S.placed[sol[i].pieceId]) { pick = sol[i]; break; }
    }
    if (!pick) return;
    S.hintsLeft--;
    var cells = pick.cells.map(function (cl) { return [pick.r + cl[0], pick.c + cl[1]]; });
    S.hint = { pid: pick.pieceId, cells: cells, rot: pick.rot };
    sfx("hint");
    updateHud();
    renderBoard();
    renderTray();
    setTimeout(function () {
      if (S.hint && S.hint.pid === pick.pieceId) {
        S.hint = null;
        renderBoard();
        renderTray();
      }
    }, 3000);
  }

  // ─────────────────────────────── 드래그
  function boardRect() { return $("#bento").getBoundingClientRect(); }

  function vbInfo() {
    var svg = $("#bento");
    var vb = (svg.getAttribute("viewBox") || "0 0 100 100").split(/\s+/).map(Number);
    var rect = svg.getBoundingClientRect();
    return {
      w: vb[2], h: vb[3], rect: rect,
      scale: rect.width / vb[2],
      cell: rect.width / vb[2] * U
    };
  }

  function cellFromPoint(cx, cy) {
    var info = vbInfo();
    var x = (cx - info.rect.left) / info.scale;
    var y = (cy - info.rect.top) / info.scale;
    return {
      r: Math.floor((y - PAD) / U),
      c: Math.floor((x - PAD) / U),
      inside: x >= PAD - 6 && y >= PAD - 6 && x <= info.w - PAD + 6 && y <= info.h - PAD + 6
    };
  }

  function buildGhost(pid, rot, cellPx) {
    var piece = S.stage.pieces[pid];
    var shape = ors(piece)[rot % ors(piece).length];
    var bb = Core.bbox(shape);
    var s = '<svg viewBox="0 0 ' + (bb.w * 100) + " " + (bb.h * 100) + '" width="' + (bb.w * cellPx) + '" height="' + (bb.h * cellPx) + '">';
    shape.forEach(function (cl, ci) {
      s += foodCell(piece.food, cl[1] * 100, cl[0] * 100, 100, (ci * 5 + pid * 3) % 9, ci === 0);
    });
    s += "</svg>";
    var g = $("#ghost");
    g.innerHTML = s;
    g.classList.add("on");
    g.style.width = (bb.w * cellPx) + "px";
    g.style.height = (bb.h * cellPx) + "px";
    return bb;
  }

  function moveGhost(cx, cy, bb, dx, dy) {
    var g = $("#ghost");
    g.style.transform = "translate(" + (cx - (dx + 0.5) * g.cellPx) + "px," + (cy - (dy + 0.5) * g.cellPx - 6) + "px)";
  }

  function beginDrag(pid, cx, cy, from) {
    var piece = S.stage.pieces[pid];
    var rot = S.rots[pid] % ors(piece).length;
    var shape = ors(piece)[rot];
    var bb = Core.bbox(shape);
    var info = vbInfo();
    var pt = cellFromPoint(cx, cy);
    var off;
    if (from === "board") {
      var best = null, bd = 1e9;
      shape.forEach(function (cl) {
        var rr = S.placed[pid].r + cl[0], cc = S.placed[pid].c + cl[1];
        var d = (rr - pt.r) * (rr - pt.r) + (cc - pt.c) * (cc - pt.c);
        if (d < bd) { bd = d; best = [rr - pt.r, cc - pt.c]; }
      });
      off = { r: best[0], c: best[1] };
    } else {
      off = { r: Math.floor(bb.h / 2), c: Math.floor(bb.w / 2) };
    }
    S.drag = {
      pid: pid, from: from, rot: rot, off: off, moved: false,
      sx: cx, sy: cy, t0: performance.now(), target: null, outside: false, bb: bb
    };
    var g = $("#ghost");
    g.cellPx = info.cell;
    buildGhost(pid, rot, info.cell);
    moveGhost(cx, cy, bb, off.c, off.r);
    if (from === "board") {
      var el = document.querySelector('#bento .piece[data-pid="' + pid + '"]');
      if (el) el.classList.add("dragging");
    }
    updateDragTarget(cx, cy);
  }

  function updateDragTarget(cx, cy) {
    var d = S.drag;
    if (!d) return;
    var pt = cellFromPoint(cx, cy);
    var r = pt.r - d.off.r, c = pt.c - d.off.c;
    var info = vbInfo();
    var rect = info.rect;
    d.outside = d.from === "board" && (cx < rect.left - 26 || cx > rect.right + 26 || cy < rect.top - 40 || cy > rect.bottom + 70);
    if (d.outside) {
      setHighlight([], true);
      d.target = null;
      $("#ghost").style.opacity = ".45";
      return;
    }
    $("#ghost").style.opacity = "";
    var ok = canPlace(d.pid, r, c, d.rot);
    d.target = { r: r, c: c, ok: ok };
    setHighlight(cellsAt(d.pid, r, c, d.rot), ok);
  }

  function setHighlight(cells, ok) {
    var g = document.querySelector("#bento .g-hl");
    if (!g) return;
    var s = "";
    cells.forEach(function (cell) {
      var x = PAD + cell[1] * U + 3, y = PAD + cell[0] * U + 3;
      s += '<rect class="hl' + (ok ? "" : " bad") + '" x="' + x + '" y="' + y + '" width="' + (U - 6) + '" height="' + (U - 6) + '" rx="16"/>';
    });
    g.innerHTML = s;
  }

  function endDrag(cx, cy) {
    var d = S.drag;
    if (!d) return;
    S.drag = null;
    var ghost = $("#ghost");
    ghost.classList.remove("on");
    ghost.style.opacity = "";
    setHighlight([], true);
    var el = document.querySelector('#bento .piece[data-pid="' + d.pid + '"]');
    if (el) el.classList.remove("dragging");

    var dist = Math.hypot(cx - d.sx, cy - d.sy);
    var dt = performance.now() - d.t0;

    if (!d.moved && dt < 700) {           // 탭 → 회전
      if (d.from === "tray") rotateTray(d.pid);
      else rotatePlaced(d.pid);
      return;
    }
    if (d.outside) {                       // 판 밖으로 끌어내면 트레이로
      removePiece(d.pid);
      sfx("tap");
      return;
    }
    if (d.target && d.target.ok) {
      if (!place(d.pid, d.target.r, d.target.c)) { sfx("bad"); }
    } else {
      sfx("bad");
      if (d.from === "board") wiggle(d.pid);
    }
  }

  function onPointerDown(e) {
    if (S.screen !== "play" || S.finished) return;
    if (!$("#overlay-clear").hidden || !$("#overlay-how").hidden) return;
    var t = e.target;
    var card = t.closest ? t.closest(".tray-card") : null;
    var pieceEl = t.closest ? t.closest("#bento .piece") : null;
    if (!card && !pieceEl) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    var pid = card ? +card.dataset.pid : +pieceEl.dataset.pid;
    beginDrag(pid, e.clientX, e.clientY, card ? "tray" : "board");
  }

  function onPointerMove(e) {
    var d = S.drag;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) d.moved = true;
    moveGhost(e.clientX, e.clientY, d.bb, d.off.c, d.off.r);
    updateDragTarget(e.clientX, e.clientY);
    e.preventDefault();
  }

  function onPointerUp(e) {
    if (!S.drag) return;
    endDrag(e.clientX, e.clientY);
  }

  // ─────────────────────────────── 토스트
  var toastTimer = null;
  function toast(msg) {
    var el = $("#toast");
    el.textContent = msg;
    el.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("on"); }, 2100);
  }

  // ─────────────────────────────── 도감
  function renderDex() {
    var html = "";
    STAGES.forEach(function (s) {
      var rec = save.stages[s.id];
      html += '<div class="dex-card">';
      if (rec) {
        html += '<div class="mini">' + miniBento(s, stageSolution(s)) + "</div>";
        html += '<div class="dc-name">' + s.name + "</div>";
        html += '<div class="dc-sub">반찬 ' + s.pieces.length + "개 · " + rec.moves + "수</div>";
        html += '<div class="dc-stars">' + "★".repeat(rec.stars) + "☆".repeat(3 - rec.stars) + "</div>";
      } else {
        html += '<div class="mini locked">?</div>';
        html += '<div class="dc-name">??? 도시락</div>';
        html += '<div class="dc-sub">' + s.diffName + " " + s.id + "번</div>";
        html += '<div class="dc-stars">☆☆☆</div>';
      }
      html += "</div>";
    });
    $("#dex-list").innerHTML = html;
    $("#dex-head").textContent = solvedCount() + " / " + STAGES.length;
  }

  // ─────────────────────────────── 검증용 API
  function state() {
    return {
      screen: S.screen, mode: S.mode, stageId: S.stageId, dailyKey: S.dailyKey,
      pieces: S.stage ? S.stage.pieces.length : 0,
      placed: JSON.parse(JSON.stringify(S.placed)),
      rots: JSON.parse(JSON.stringify(S.rots)),
      moves: S.moves, hintsLeft: S.hintsLeft, finished: S.finished,
      filled: S.stage ? filledCount() : 0, total: S.stage ? totalCells() : 0,
      stars: S.result ? S.result.stars : 0,
      hint: S.hint ? { pid: S.hint.pid, cells: S.hint.cells } : null
    };
  }

  function metrics() {
    function rc(sel) {
      var el = $(sel);
      if (!el) return null;
      var r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    }
    var hud = rc(".play-hdr"), board = rc("#bento"), tray = rc(".tray-area");
    var area = rc("#board-area");
    var info = S.drag ? null : vbInfo();
    var vw = window.innerWidth, vh = window.innerHeight;
    var overlaps = {
      hudBoard: hud && board ? hud.bottom > board.top + 0.5 : false,
      boardTray: board && tray ? board.bottom > tray.top + 0.5 : false,
      trayBottom: tray ? tray.bottom > vh + 0.5 : false
    };
    return {
      viewport: { w: vw, h: vh },
      scroll: {
        docH: document.documentElement.scrollHeight,
        bodyH: document.body.scrollHeight,
        docW: document.documentElement.scrollWidth
      },
      hud: hud, board: board, tray: tray, area: area,
      cell: board && S.stage ? { w: board.w / (S.stage.cols + 2 * PAD / U), h: board.h / (S.stage.rows + 2 * PAD / U) } : null,
      units: info ? { w: info.w, h: info.h, scale: info.scale } : null,
      overlaps: overlaps,
      fits: !overlaps.hudBoard && !overlaps.boardTray && !overlaps.trayBottom,
      trayCards: document.querySelectorAll(".tray-card").length,
      boardPieces: document.querySelectorAll("#bento .piece").length,
      boardCells: document.querySelectorAll("#bento .slot").length
    };
  }

  // ─────────────────────────────── 이벤트 연결
  function bind() {
    $("#btn-sound").addEventListener("click", function () {
      save.sound = !save.sound; persist(); updateSoundIcons();
      if (save.sound) sfx("tap");
    });
    $("#btn-play-sound").addEventListener("click", function () {
      save.sound = !save.sound; persist(); updateSoundIcons();
      if (save.sound) sfx("tap");
    });
    $("#btn-play").addEventListener("click", function () { show("stages"); });
    $("#btn-daily").addEventListener("click", function () { startStage(0, "daily", todayKey()); });
    $("#btn-dex").addEventListener("click", function () { show("dex"); });
    $("#btn-how").addEventListener("click", function () { $("#overlay-how").hidden = false; });
    $("#btn-how-close").addEventListener("click", function () { $("#overlay-how").hidden = true; });
    $("#btn-stages-back").addEventListener("click", function () { show("home"); });
    $("#btn-dex-back").addEventListener("click", function () { show("home"); });
    $("#btn-play-back").addEventListener("click", function () {
      if (S.mode === "daily") show("home"); else show("stages");
    });
    $("#stage-list").addEventListener("click", function (e) {
      var card = e.target.closest(".stage-card");
      if (!card) return;
      startStage(+card.dataset.id, "stage");
    });
    $("#btn-hint").addEventListener("click", giveHint);
    $("#btn-retry").addEventListener("click", function () {
      $("#overlay-clear").hidden = true;
      $("#board-wrap").classList.remove("done");
      startStage(S.stageId, S.mode, S.dailyKey);
    });
    $("#btn-home").addEventListener("click", function () {
      $("#overlay-clear").hidden = true;
      show("home");
    });
    $("#btn-next").addEventListener("click", function () {
      $("#overlay-clear").hidden = true;
      $("#board-wrap").classList.remove("done");
      if (S.mode === "daily") { show("home"); return; }
      if (S.stageId >= 40) { show("stages"); return; }
      startStage(S.stageId + 1, "stage");
    });

    document.addEventListener("pointerdown", onPointerDown, { passive: false });
    document.addEventListener("pointermove", onPointerMove, { passive: false });
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", function () {
      if (S.drag) {
        var d = S.drag;
        S.drag = null;
        $("#ghost").classList.remove("on");
        setHighlight([], true);
        var el = document.querySelector('#bento .piece[data-pid="' + d.pid + '"]');
        if (el) el.classList.remove("dragging");
      }
    });
    document.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    window.addEventListener("resize", function () {
      if (S.stage && S.screen === "play") renderBoard();
    });
    window.addEventListener("orientationchange", function () {
      setTimeout(function () { if (S.stage && S.screen === "play") renderBoard(); }, 220);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && S.screen === "play") $("#btn-play-back").click();
    });
  }

  // ─────────────────────────────── 부트
  function boot() {
    $("#gfx-defs").innerHTML = foodDefs();
    bind();
    // 홈 히어로: 20번 도시락의 완성 모습
    var heroStage = STAGES[19] || STAGES[0];
    if (heroStage) $("#home-hero").innerHTML = miniBento(heroStage, stageSolution(heroStage));
    updateSoundIcons();
    refreshHome();
    show("home");

    window.__bento = {
      stages: STAGES,
      core: Core,
      state: state,
      metrics: metrics,
      show: show,
      startStage: function (id) { startStage(id, "stage"); },
      startDaily: function (key) { startStage(0, "daily", key || todayKey()); },
      dailyPuzzle: function (key) { return Core.makeDaily(key); },
      place: function (pid, r, c) { return place(pid, r, c); },
      rotate: function (pid) { return rotateTray(pid); },
      rotatePlaced: rotatePlaced,
      remove: removePiece,
      hint: giveHint,
      toast: toast,
      save: function () { return JSON.parse(JSON.stringify(save)); },
      resetSave: function () { save = loadSave(); },
      solution: stageSolution,
      cellPoint: function (r, c) {
        var info = vbInfo();
        return {
          x: info.rect.left + (PAD + (c + 0.5) * U) * info.scale,
          y: info.rect.top + (PAD + (r + 0.5) * U) * info.scale
        };
      },
      cardPoint: function (pid) {
        var el = document.querySelector('.tray-card[data-pid="' + pid + '"]');
        if (!el) return null;
        var b = el.getBoundingClientRect();
        return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
      },
      autoSolve: function () {
        var guard = 0;
        while (filledCount() < totalCells() && guard++ < 20) {
          var sol = Core.solveState(S.stage, S.placed);
          if (!sol || !sol.length) return false;
          var did = false;
          for (var i = 0; i < sol.length; i++) {
            if (S.placed[sol[i].pieceId]) continue;
            S.rots[sol[i].pieceId] = sol[i].rot;
            if (place(sol[i].pieceId, sol[i].r, sol[i].c)) { did = true; break; }
          }
          if (!did) return false;
        }
        return filledCount() === totalCells();
      }
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
