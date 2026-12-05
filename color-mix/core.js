/* ============================================================
   🎨 컬러 믹스 공방 · COLOR MIX STUDIO
   core.js — 색 혼합 엔진 + 게임 상태 (DOM 비의존)
   실제 물감처럼 직관적인 RYB(감산) 혼합.
   빨강+노랑=주황 · 노랑+파랑=초록 · 빨강+파랑=보라 · 빨강+하양=분홍
   ============================================================ */
(function (root) {
  'use strict';

  var TUNING = {
    stages: 36,
    passScore: 88,
    twoStar: 94,
    threeStar: 98,
    perfect: 99.5,
    sigma: 38.0,
    infiniteTime: 60.0,
    infinitePass: 90,
    maxDrops: 24
  };

  var PIGMENTS = [
    { id: 'red', name: '빨강', angle: 90.0, css: '#e8453c' },
    { id: 'yellow', name: '노랑', angle: 210.0, css: '#f5c518' },
    { id: 'blue', name: '파랑', angle: 330.0, css: '#3b6fd4' },
    { id: 'white', name: '하양', css: '#ffffff' },
    { id: 'black', name: '검정', css: '#2b2b33' }
  ];
  var PID = PIGMENTS.map(function (p) { return p.id; });
  var CHROMA = ['red', 'yellow', 'blue'];

  /* 물감 색상환 제어점: (벡터 각도, HSL 색상각) + 지점별 최대 채도 */
  var HUE_STOPS = [
    [30.0, 272.0], [90.0, 358.0], [150.0, 386.0],
    [210.0, 408.0], [270.0, 478.0], [330.0, 582.0], [390.0, 632.0]
  ];
  var SAT_STOPS = [0.74, 0.86, 0.94, 0.92, 0.54, 0.80, 0.74];

  var DEG = Math.PI / 180;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    var c = (1 - Math.abs(2 * l - 1)) * s;
    var x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    var m = l - c / 2;
    var r, g, b;
    if (h < 60) { r = c; g = x; b = 0; }
    else if (h < 120) { r = x; g = c; b = 0; }
    else if (h < 180) { r = 0; g = c; b = x; }
    else if (h < 240) { r = 0; g = x; b = c; }
    else if (h < 300) { r = x; g = 0; b = c; }
    else { r = c; g = 0; b = x; }
    return [r + m, g + m, b + m];
  }

  function stopsFromVector(angle) {
    var a = ((angle % 360) + 360) % 360;
    if (a < HUE_STOPS[0][0]) a += 360;
    for (var i = 0; i < HUE_STOPS.length - 1; i++) {
      var a0 = HUE_STOPS[i][0], h0 = HUE_STOPS[i][1];
      var a1 = HUE_STOPS[i + 1][0], h1 = HUE_STOPS[i + 1][1];
      if (a >= a0 && a <= a1) {
        var t = (a - a0) / (a1 - a0);
        var s0 = SAT_STOPS[i], s1 = SAT_STOPS[i + 1];
        return [(((h0 + (h1 - h0) * t) % 360) + 360) % 360, s0 + (s1 - s0) * t];
      }
    }
    return [272.0, 0.74];
  }

  function emptyCounts() {
    return { red: 0, yellow: 0, blue: 0, white: 0, black: 0 };
  }

  function countsOf(drops) {
    var c = emptyCounts();
    for (var i = 0; i < drops.length; i++) {
      if (c[drops[i]] !== undefined) c[drops[i]] += 1;
    }
    return c;
  }

  function mix(counts) {
    var c = emptyCounts(), k;
    for (k in c) if (counts && counts[k]) c[k] = Number(counts[k]);
    var n = c.red + c.yellow + c.blue + c.white + c.black;
    if (n <= 0) {
      return { rgb: [1, 1, 1], hsl: [0, 0, 1], hex: '#ffffff', empty: true };
    }
    var chroma = c.red + c.yellow + c.blue;
    var white = c.white, black = c.black;
    var hue = 210.0, s0 = 0.0, l0;
    if (chroma > 0) {
      var vx = 0, vy = 0;
      for (var i = 0; i < CHROMA.length; i++) {
        var id = CHROMA[i];
        var ang = 0;
        for (var p = 0; p < PIGMENTS.length; p++) if (PIGMENTS[p].id === id) ang = PIGMENTS[p].angle;
        vx += Math.cos(ang * DEG) * c[id];
        vy += Math.sin(ang * DEG) * c[id];
      }
      var mag = Math.hypot(vx, vy) / chroma;
      var purity = Math.min(1, mag * 2);
      if (mag < 1e-12) { hue = 210.0; s0 = 0; }
      else {
        var st = stopsFromVector(Math.atan2(vy, vx) / DEG);
        hue = st[0];
        s0 = st[1] * purity;
      }
      l0 = 0.5;
    } else {
      l0 = 0.95;
    }

    var wr = (chroma + white) > 0 ? white / (chroma + white) : 0;
    var kr = (chroma + black) > 0 ? black / (chroma + black) : 0;
    var s, l;
    if (chroma > 0) {
      s = s0 * (1 - 0.75 * wr) * (1 - 0.35 * kr);
      l = l0 + (0.86 - l0) * wr - (l0 - 0.12) * kr;
    } else {
      s = 0;
      l = 0.95 * (white / n) + 0.10 * (black / n);
    }
    s = clamp(s, 0, 1);
    l = clamp(l, 0.03, 1);
    var rgb = hslToRgb(hue, s, l);
    return { rgb: rgb, hsl: [hue, s, l], hex: rgbHex(rgb), empty: false };
  }

  function q(v) { return Math.floor(clamp(v, 0, 1) * 255 + 0.5); }

  function rgbHex(rgb) {
    function h2(v) { return (v < 16 ? '0' : '') + v.toString(16); }
    return '#' + h2(q(rgb[0])) + h2(q(rgb[1])) + h2(q(rgb[2]));
  }

  function srgbToLinear(v) {
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function rgbToLab(rgb) {
    var r = srgbToLinear(rgb[0]), g = srgbToLinear(rgb[1]), b = srgbToLinear(rgb[2]);
    var x = r * 0.4124564 + g * 0.3575761 + b * 0.1804375;
    var y = r * 0.2126729 + g * 0.7151522 + b * 0.0721750;
    var z = r * 0.0193339 + g * 0.1191920 + b * 0.9503041;
    x /= 0.95047; z /= 1.08883;
    function f(t) { return t > 0.008856 ? Math.pow(t, 1 / 3) : (7.787 * t + 16 / 116); }
    var fx = f(x), fy = f(y), fz = f(z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }

  function deltaE(c1, c2) {
    var a = rgbToLab(c1), b = rgbToLab(c2);
    return Math.sqrt(Math.pow(a[0] - b[0], 2) + Math.pow(a[1] - b[1], 2) + Math.pow(a[2] - b[2], 2));
  }

  function matchScore(curRgb, targetRgb) {
    var d = deltaE(curRgb, targetRgb);
    return 100 * Math.exp(-Math.pow(d / TUNING.sigma, 2));
  }

  function stars(score) {
    if (score >= TUNING.threeStar) return 3;
    if (score >= TUNING.twoStar) return 2;
    if (score >= TUNING.passScore) return 1;
    return 0;
  }

  function r(red, yellow, blue, white, black) {
    return { red: red || 0, yellow: yellow || 0, blue: blue || 0, white: white || 0, black: black || 0 };
  }

  var STAGE_DEFS = [
    ['오렌지 주스', r(1, 1)], ['새싹 초록', r(0, 1, 1)], ['포도 주스', r(1, 0, 1)],
    ['딸기 우유', r(1, 0, 0, 1)], ['레몬 소다', r(0, 1, 0, 1)], ['모래 해변', r(0, 2, 0, 1)],
    ['청포도', r(0, 1, 1, 1)], ['꿀빛', r(1, 2, 0, 1)], ['하늘 물빛', r(0, 0, 1, 2)],
    ['장미 꽃잎', r(2, 0, 0, 1)], ['라임 그린', r(0, 2, 1)], ['진저 브레드', r(1, 2, 0, 0, 1)],
    ['복숭아 빛', r(1, 1, 0, 2)], ['민트 그린', r(0, 1, 1, 2)], ['코발트', r(0, 0, 2, 1)],
    ['자주 빛', r(2, 0, 1, 0, 2)], ['안개 낀 회색', r(1, 1, 1)], ['깊은 바다', r(0, 0, 1, 1, 1)],
    ['청록', r(0, 1, 2, 2)], ['국화 꽃잎', r(1, 3, 0, 1)], ['군청', r(0, 0, 2, 1, 1)],
    ['산호 빛', r(2, 1, 0, 1)], ['이끼 그린', r(0, 2, 2, 1)], ['등나무 빛', r(1, 0, 2, 2)],
    ['고동색', r(1, 1, 0, 0, 1)], ['테라코타', r(3, 1, 0, 1)], ['수국 빛', r(0, 0, 3, 1)],
    ['살구 우유', r(1, 2, 0, 4)], ['올리브', r(1, 3, 2, 1, 1)], ['카멜 빛', r(2, 2, 0, 2, 1)],
    ['겨자 빛', r(0, 3, 0, 1, 1)], ['이끼 숲', r(0, 2, 2, 2, 1)], ['라일락', r(1, 0, 1, 4)],
    ['주홍', r(3, 2, 0, 0, 1)], ['안개 파랑', r(0, 0, 2, 3, 1)], ['훈제 장미', r(2, 1, 1, 2, 1)]
  ];

  var STAGES = STAGE_DEFS.map(function (d, i) {
    var m = mix(d[1]);
    return {
      no: i + 1, name: d[0], recipe: d[1], drops: sumCounts(d[1]),
      rgb: m.rgb, hex: m.hex, lab: rgbToLab(m.rgb)
    };
  });

  function sumCounts(c) { var n = 0; for (var k in c) n += c[k]; return n; }

  function recipeOf(no) {
    var st = STAGES[clamp(no, 1, STAGES.length) - 1];
    return { red: st.recipe.red, yellow: st.recipe.yellow, blue: st.recipe.blue, white: st.recipe.white, black: st.recipe.black };
  }

  /* -------------------- 게임 상태 -------------------- */
  var SAVE_KEY = 'colormix.v1';

  var S = {
    screen: 'home',
    mode: null,          // 'stage' | 'infinite'
    stage: 1,
    drops: [],
    cleared: {},         // { stageNo: stars }
    dex: {},             // { stageNo: true }
    best: 0,
    muted: false,
    // 무한 챌린지
    infLeft: TUNING.infiniteTime,
    infScore: 0,
    combo: 0,
    roundNo: 0,
    target: null,        // { name, recipe, rgb, hex, stageNo }
    lastGain: 0,
    lastResult: null,
    running: false
  };
  var rng = Math.random;
  var listeners = [];

  function on(fn) { listeners.push(fn); if (listeners.length > 6) listeners.shift(); }
  function emit(evt, data) {
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](evt, data); } catch (e) { /* noop */ }
    }
  }

  function load() {
    try {
      var raw = root.localStorage && root.localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      var d = JSON.parse(raw);
      if (d && typeof d === 'object') {
        S.cleared = d.cleared || {};
        S.dex = d.dex || {};
        S.best = Number(d.best) || 0;
        S.muted = !!d.muted;
      }
    } catch (e) { /* 저장소 없음 */ }
  }

  function save() {
    try {
      root.localStorage && root.localStorage.setItem(SAVE_KEY, JSON.stringify({
        cleared: S.cleared, dex: S.dex, best: S.best, muted: S.muted
      }));
    } catch (e) { /* 저장소 없음 */ }
  }

  function highestUnlocked() {
    var n = 1;
    for (var i = 1; i <= STAGES.length; i++) {
      if (S.cleared[i]) n = Math.min(STAGES.length, i + 1);
    }
    return n;
  }

  function totalStars() {
    var t = 0, k;
    for (k in S.cleared) t += S.cleared[k] || 0;
    return t;
  }

  function dexCount() { var n = 0, k; for (k in S.dex) if (S.dex[k]) n++; return n; }

  function currentCounts() { return countsOf(S.drops); }
  function currentMix() { return mix(currentCounts()); }

  function currentScore() {
    if (!S.target) return 0;
    return matchScore(currentMix().rgb, S.target.rgb);
  }

  function setTarget(obj) {
    S.target = obj;
    S.drops = [];
    emit('target', obj);
  }

  function startStage(no) {
    no = clamp(Number(no) || 1, 1, STAGES.length);
    S.mode = 'stage';
    S.stage = no;
    S.running = true;
    var st = STAGES[no - 1];
    setTarget({ stageNo: no, name: st.name, recipe: st.recipe, rgb: st.rgb, hex: st.hex });
    S.score = 0;
    emit('start', { mode: 'stage', no: no });
  }

  function startInfinite() {
    S.mode = 'infinite';
    S.running = true;
    S.infLeft = TUNING.infiniteTime;
    S.infScore = 0;
    S.combo = 0;
    S.roundNo = 0;
    newInfiniteRound();
    emit('start', { mode: 'infinite' });
  }

  function newInfiniteRound() {
    var pool = STAGES.filter(function (s) { return s.drops >= 2 && s.drops <= 5; });
    var st = pool[Math.floor(rng() * pool.length) % pool.length];
    S.roundNo += 1;
    setTarget({ stageNo: st.no, name: st.name, recipe: st.recipe, rgb: st.rgb, hex: st.hex });
    emit('round', { n: S.roundNo });
  }

  function addPigment(id) {
    if (!S.running || !S.target) return { ok: false, reason: 'idle' };
    if (PID.indexOf(id) < 0) return { ok: false, reason: 'unknown' };
    if (S.drops.length >= TUNING.maxDrops) return { ok: false, reason: 'full' };
    S.drops.push(id);
    var sc = currentScore();
    S.score = sc;
    emit('drop', { id: id, score: sc, mix: currentMix() });
    return { ok: true, score: sc, drops: S.drops.length };
  }

  function undo() {
    if (!S.running || !S.drops.length) return { ok: false };
    var id = S.drops.pop();
    S.score = currentScore();
    emit('undo', { id: id, score: S.score });
    return { ok: true, id: id, score: S.score };
  }

  function clearBowl() {
    if (!S.running) return { ok: false };
    S.drops = [];
    S.score = 0;
    emit('clear', {});
    return { ok: true };
  }

  function submit() {
    if (!S.running || !S.target) return null;
    var m = currentMix();
    var sc = matchScore(m.rgb, S.target.rgb);
    var st = stars(sc);
    var passed = sc >= TUNING.passScore;
    var res = { score: sc, stars: st, passed: passed, hex: m.hex, targetHex: S.target.hex, mode: S.mode, drops: S.drops.slice() };

    if (S.mode === 'stage') {
      var no = S.stage;
      if (passed) {
        if (!S.cleared[no] || S.cleared[no] < st) S.cleared[no] = st;
        S.dex[no] = true;
        res.unlockedNext = highestUnlocked();
      }
      if (S.cleared[no]) res.bestStars = S.cleared[no];
      save();
    } else {
      if (sc >= TUNING.infinitePass) {
        S.combo += 1;
        S.lastGain = Math.round(sc) + S.combo * 20;
        S.infScore += S.lastGain;
        res.gain = S.lastGain;
        res.combo = S.combo;
      } else {
        S.combo = 0;
        S.lastGain = 0;
        res.gain = 0;
        res.combo = 0;
      }
      if (S.infScore > S.best) { S.best = S.infScore; save(); }
      res.total = S.infScore;
    }
    S.lastResult = res;
    emit('result', res);
    return res;
  }

  function nextRoundOrStage() {
    if (S.mode === 'stage') {
      var nxt = S.stage + 1;
      if (nxt > STAGES.length) return { done: true };
      startStage(nxt);
      return { done: false, stage: nxt };
    }
    newInfiniteRound();
    return { done: false };
  }

  function tickInfinite(dt) {
    if (S.mode !== 'infinite' || !S.running) return false;
    S.infLeft = Math.max(0, S.infLeft - dt);
    if (S.infLeft <= 0) {
      S.running = false;
      if (S.infScore > S.best) { S.best = S.infScore; save(); }
      emit('timeup', { score: S.infScore, best: S.best });
      return true;
    }
    return false;
  }

  function leavePlay() {
    S.running = false;
    S.mode = null;
    S.drops = [];
  }

  function resetAll() {
    S.cleared = {}; S.dex = {}; S.best = 0; S.muted = false;
    S.stage = 1; S.drops = []; S.mode = null; S.running = false;
    S.infScore = 0; S.combo = 0; S.infLeft = TUNING.infiniteTime;
    save();
    emit('reset', {});
  }

  function toggleMute() {
    S.muted = !S.muted;
    save();
    emit('mute', { muted: S.muted });
    return S.muted;
  }

  function setRng(fn) { rng = typeof fn === 'function' ? fn : Math.random; }

  var CMS = {
    TUNING: TUNING, PIGMENTS: PIGMENTS, PID: PID, STAGES: STAGES,
    mix: mix, countsOf: countsOf, recipeOf: recipeOf,
    rgbHex: rgbHex, rgbToLab: rgbToLab, deltaE: deltaE, matchScore: matchScore, stars: stars,
    S: S, load: load, save: save, on: on, emit: emit,
    startStage: startStage, startInfinite: startInfinite, newInfiniteRound: newInfiniteRound,
    addPigment: addPigment, undo: undo, clearBowl: clearBowl, submit: submit,
    nextRoundOrStage: nextRoundOrStage, currentMix: currentMix, currentScore: currentScore,
    currentCounts: currentCounts, highestUnlocked: highestUnlocked, totalStars: totalStars,
    dexCount: dexCount, tickInfinite: tickInfinite, leavePlay: leavePlay,
    resetAll: resetAll, toggleMute: toggleMute, setRng: setRng, SAVE_KEY: SAVE_KEY
  };

  root.CMS = CMS;
})(typeof window !== 'undefined' ? window : this);
