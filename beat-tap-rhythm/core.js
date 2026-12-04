/* ==========================================================================
   비트 탭 리듬 · BEAT TAP RHYTHM — 게임 코어
   DOM 을 전혀 모르는 순수 리듬 판정 엔진. game.js 가 그리고 소리를 낸다.
   같은 규칙을 tools/model.py 가 그대로 재현해 자동 검증한다 (교차 검증).
   ========================================================================== */
(function (global) {
  "use strict";

  /* ---------------- 튜닝 ---------------- */
  var T = {
    leadBars: 2,          // 곡 시작 전 카운트인 (마디)
    perfect: 0.090,       // PERFECT 판정 ±90ms
    good: 0.165,          // GOOD 판정 ±165ms (이후는 자동 MISS)
    holdTail: 0.180,      // 롱노트 꼬리를 놓아도 되는 여유
    holdBonus: 40,        // 롱노트 완주 보너스
    scorePerfect: 100,
    scoreGood: 55,
    comboCap: 50,         // 콤보 보너스 상한
    comboStep: 2,         // 콤보 1당 +2점
    feverNeed: 24,        // 피버 게이지 (PERFECT +2 / GOOD +1)
    feverTime: 8,         // 피버 지속 초
    feverMult: 2,         // 피버 점수 배수
    endlessLives: 5,      // 무한 모드 미스 허용
    clearAcc: 0.60,       // 클리어 기준 정확도
    travel: 2.2           // 노트가 떨어지는 데 걸리는 시간(초) — game.js 표시용
  };

  /* ---------------- 레인 / 키 ---------------- */
  var LANE_KEYS = { 3: ["D", "F", "J"], 4: ["D", "F", "J", "K"] };
  var CHORDS = { A: [0, 3], B: [1, 2], C: [0, 2], D: [1, 3] };

  /* ---------------- 곡 ---------------- */
  /* 패턴 문자열: 16칸(16분음표) · '0'~'3' 레인 · '.' 쉼표
     A~D 는 동시 타격(더블노트)  ·  holds: [[스텝, 길이(박)]] 롱노트 */
  var SONGS = [
    {
      id: "breeze", title: "솔솔 바람", en: "BREEZE STEP", tag: "입문",
      bpm: 96, lanes: 3, bars: 16, seed: 1001, stars: 1, accent: "#43b6ea", soft: "#e5f6ff",
      desc: "한 손으로도 즐기는 첫 곡 · 3레인",
      patterns: [
        { p: "0...2...0...2...", minBar: 0 },
        { p: "0...1...2...1...", minBar: 0 },
        { p: "0...0...2...2...", minBar: 2 },
        { p: "0.1.2...0.1.2...", minBar: 3 },
        { p: "1...2...1...0...", minBar: 4 },
        { p: "0.1.2.1.0...2...", minBar: 6, holds: [[12, 1]] },
        { p: "0...2...0.1.2...", minBar: 8 },
        { p: "0...2...1...2...", minBar: 12, holds: [[4, 1], [12, 1]] }
      ]
    },
    {
      id: "mint", title: "민트 팝", en: "MINT POP", tag: "경쾌",
      bpm: 112, lanes: 4, bars: 20, seed: 2002, stars: 2, accent: "#2ec4a6", soft: "#e3fbf4",
      desc: "양손 네 레인 · 통통 튀는 8분음",
      patterns: [
        { p: "0...2...1...3...", minBar: 0 },
        { p: "0...2...0...2...", minBar: 0 },
        { p: "0.2.1.3.0.1.2.3.", minBar: 2 },
        { p: "0...1...2...1...", minBar: 2 },
        { p: "0.2.1.3.2.1.0...", minBar: 4 },
        { p: "0.1.2.3.2.1.2.3.", minBar: 6, holds: [[12, 1]] },
        { p: "3...1...2...0...", minBar: 8 },
        { p: "0.2.1.3.0...2...", minBar: 10, holds: [[8, 1]] },
        { p: "0.2.0.3.1.3.2.0.", minBar: 12 }
      ]
    },
    {
      id: "lemon", title: "레몬 댄스", en: "LEMON DANCE", tag: "댄스",
      bpm: 128, lanes: 4, bars: 24, seed: 3003, stars: 2, accent: "#eaa51d", soft: "#fff6d9",
      desc: "더블노트 등장 · 신나는 댄스 비트",
      patterns: [
        { p: "0.2.1.3.0.2.1.3.", minBar: 0 },
        { p: "0...2...1...3...", minBar: 0 },
        { p: "0.1.2.1.0.1.3.1.", minBar: 3 },
        { p: "0..2..1..3..2...", minBar: 5 },
        { p: "A...2...B...1...", minBar: 8 },
        { p: "C...2.1.3.0.2.1.", minBar: 10 },
        { p: "0.2.1.3.0.2.1.3.", minBar: 12, holds: [[8, 1]] },
        { p: "A...2.1.3.C...3.", minBar: 14, holds: [[6, 1]] },
        { p: "D...2.1.0.2.1.3.", minBar: 16 },
        { p: "0.1.2.3.2.1.2.3.", minBar: 18, holds: [[0, 2]] }
      ]
    },
    {
      id: "coral", title: "코랄 러시", en: "CORAL RUSH", tag: "하이템포",
      bpm: 148, lanes: 4, bars: 26, seed: 4004, stars: 3, accent: "#f2685a", soft: "#ffe9e4",
      desc: "빠른 손놀림 · 마지막 실력 시험",
      patterns: [
        { p: "0.2.1.3.0.2.1.3.", minBar: 0 },
        { p: "0.1.2.3.2.1.2.3.", minBar: 0 },
        { p: "0.2.1.3.2.1.3.2.", minBar: 2 },
        { p: "0..2..1..3..2...", minBar: 3 },
        { p: "A...2.1...C...3.", minBar: 6 },
        { p: "0.2.1.3.0.1.2.3.", minBar: 8, holds: [[12, 1]] },
        { p: "0.1.2.1.3.1.2.1.", minBar: 10 },
        { p: "B...1.2.3.2.1...", minBar: 12 },
        { p: "0.2.1.3.A...B...", minBar: 16, holds: [[4, 1]] },
        { p: "0.1.2.3.0.1.2.3.", minBar: 18, holds: [[8, 2]] },
        { p: "0.2.1.3.2.1.0.1.", minBar: 20 }
      ]
    },
    {
      id: "mix", title: "파스텔 믹스", en: "PASTEL MIX ∞", tag: "무한",
      bpm: 136, lanes: 4, bars: 160, seed: 5005, stars: 3, accent: "#8f7bf0", soft: "#f1ecff",
      desc: "랜덤 패턴이 끝없이 이어지는 무한 모드",
      endless: true,
      patterns: [
        { p: "0...2...1...3...", minBar: 0 },
        { p: "0.2.1.3.0.2.1.3.", minBar: 0 },
        { p: "0.1.2.3.2.1.2.3.", minBar: 2 },
        { p: "0..2..1..3..2...", minBar: 4 },
        { p: "0.2.1.3.2.1.3.2.", minBar: 6 },
        { p: "A...2...B...1...", minBar: 8 },
        { p: "0.2.1.3.0.1.2.3.", minBar: 10, holds: [[12, 1]] },
        { p: "0.1.2.3.2.1.2.3.", minBar: 12, holds: [[0, 1]] },
        { p: "0.2.1.3.2.1.0.1.", minBar: 14 },
        { p: "C...2.1.3.0.2.1.", minBar: 16 },
        { p: "0.2.1.3.A...B...", minBar: 20, holds: [[4, 1]] }
      ]
    }
  ];

  /* ---------------- 결정적 난수 (mulberry32) ---------------- */
  function nextRng(s) {
    var a = (s.a + 0x6D2B79F5) >>> 0;
    s.a = a;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function songById(id) {
    for (var i = 0; i < SONGS.length; i++) if (SONGS[i].id === id) return SONGS[i];
    return SONGS[0];
  }

  /* ---------------- 채보 생성 (결정적) ---------------- */
  function buildChart(id, seedOverride) {
    var song = songById(id);
    var seed = (seedOverride === undefined || seedOverride === null) ? song.seed : (seedOverride >>> 0);
    var st = { a: seed >>> 0 };
    var stepDur = 60 / song.bpm / 4;
    var barDur = stepDur * 16;
    var lead = T.leadBars * barDur;
    var notes = [];
    var prev = -1;

    for (var bar = 0; bar < song.bars; bar++) {
      var pool = [];
      for (var i = 0; i < song.patterns.length; i++) {
        if ((song.patterns[i].minBar || 0) <= bar) pool.push(i);
      }
      var r = nextRng(st);
      var at = Math.min(pool.length - 1, Math.floor(r * pool.length));
      var pick = pool[at];
      if (pick === prev && pool.length > 1) pick = pool[(at + 1) % pool.length];
      prev = pick;

      var pat = song.patterns[pick];
      for (var s = 0; s < 16; s++) {
        var ch = pat.p.charAt(s);
        if (!ch || ch === ".") continue;
        var lanes = CHORDS[ch] ? CHORDS[ch] : [parseInt(ch, 10)];
        var holdLen = 0;
        if (pat.holds) {
          for (var h = 0; h < pat.holds.length; h++) {
            if (pat.holds[h][0] === s) holdLen = pat.holds[h][1] * (60 / song.bpm);
          }
        }
        var t = lead + bar * barDur + s * stepDur;
        for (var k = 0; k < lanes.length; k++) {
          notes.push({ t: t, lane: lanes[k], len: holdLen, type: holdLen > 0 ? "hold" : "tap" });
        }
      }
    }

    notes.sort(function (a, b) {
      if (a.t !== b.t) return a.t - b.t;
      return a.lane - b.lane;
    });
    for (var n = 0; n < notes.length; n++) notes[n].i = n;

    return {
      songId: song.id, bpm: song.bpm, lanes: song.lanes, stars: song.stars,
      stepDur: stepDur, barDur: barDur, lead: lead, bars: song.bars,
      duration: lead + song.bars * barDur + 2,
      notes: notes, total: notes.length, seed: seed, endless: !!song.endless
    };
  }

  /* ---------------- 판정 런 ---------------- */
  function createRun(id, opts) {
    opts = opts || {};
    var chart = buildChart(id, opts.seed);
    var song = songById(id);
    var notes = chart.notes.map(function (n) {
      return { i: n.i, t: n.t, lane: n.lane, len: n.len, type: n.type,
               hit: null, holding: false, tail: false, hitAt: 0 };
    });
    return {
      chart: chart, song: song, notes: notes, total: notes.length,
      scan: 0, score: 0, combo: 0, maxCombo: 0,
      perfect: 0, good: 0, miss: 0,
      holdComplete: 0, holdBreak: 0, tailBonus: 0,
      feverMeter: 0, feverActive: false, feverEnd: 0, feverCount: 0,
      endless: !!song.endless, lives: song.endless ? T.endlessLives : 0,
      ended: false, last: null, misses: 0, judgements: 0,
      feverJustStarted: false
    };
  }

  function scoreOf(run, base) {
    var mult = run.feverActive ? T.feverMult : 1;
    return (base + T.comboStep * Math.min(run.combo, T.comboCap)) * mult;
  }

  function applyHit(run, note, now, d, kind) {
    note.hit = kind;
    note.hitAt = now;
    run.combo += 1;
    if (run.combo > run.maxCombo) run.maxCombo = run.combo;
    if (kind === "perfect") { run.perfect += 1; run.feverMeter += 2; }
    else { run.good += 1; run.feverMeter += 1; }
    run.judgements += 1;

    if (!run.feverActive && run.feverMeter >= T.feverNeed) {
      run.feverActive = true;
      run.feverEnd = now + T.feverTime;
      run.feverMeter = 0;
      run.feverCount += 1;
      run.feverJustStarted = true;
    }
    var gain = scoreOf(run, kind === "perfect" ? T.scorePerfect : T.scoreGood);
    run.score += gain;
    if (note.len > 0) { note.holding = true; }
    run.last = { kind: kind, lane: note.lane, t: note.t, delta: d, gain: gain,
                 mult: run.feverActive ? T.feverMult : 1, at: now, fever: run.feverActive };
    return run.last;
  }

  /** 레인을 눌렀을 때. 너무 이른 입력은 조용히 무시한다. */
  function press(run, lane, now) {
    if (run.ended) return null;
    var best = null, bestD = Infinity;
    for (var i = run.scan; i < run.notes.length; i++) {
      var n = run.notes[i];
      if (n.t > now + T.good) break;
      if (n.lane !== lane || n.hit) continue;
      var d = Math.abs(n.t - now);
      if (d <= T.good && d < bestD) { best = n; bestD = d; }
    }
    if (!best) return null;
    return applyHit(run, best, now, Math.round((now - best.t) * 1000) / 1000,
                    bestD <= T.perfect ? "perfect" : "good");
  }

  /** 레인에서 손을 뗄 때 — 롱노트 꼬리 처리 */
  function release(run, lane, now) {
    if (run.ended) return null;
    for (var i = 0; i < run.notes.length; i++) {
      var n = run.notes[i];
      if (!n.holding || n.lane !== lane) continue;
      n.holding = false;
      var end = n.t + n.len;
      if (now >= end - T.holdTail) {
        n.tail = true;
        run.holdComplete += 1;
        var bonus = T.holdBonus * (run.feverActive ? T.feverMult : 1);
        run.tailBonus += bonus;
        run.score += bonus;
        return { kind: "hold", lane: lane, bonus: bonus, t: n.t };
      }
      run.holdBreak += 1;
      return { kind: "holdbreak", lane: lane, t: n.t };
    }
    return null;
  }

  function missNote(run, n, now) {
    n.hit = "miss";
    run.miss += 1;
    run.misses += 1;
    run.judgements += 1;
    run.combo = 0;
    run.last = { kind: "miss", lane: n.lane, t: n.t, delta: null, gain: 0, at: now, fever: run.feverActive };
    if (run.endless && run.miss >= T.endlessLives) run.ended = true;
    return run.last;
  }

  /** 시간 진행 — 지나간 노트는 MISS, 유지 중인 롱노트는 완주, 피버는 만료 */
  function update(run, now) {
    run.feverJustStarted = false;
    while (run.scan < run.notes.length && run.notes[run.scan].t + T.good < now) {
      var n = run.notes[run.scan];
      if (!n.hit) missNote(run, n, now);
      run.scan += 1;
    }
    for (var i = 0; i < run.notes.length; i++) {
      var h = run.notes[i];
      if (h.holding && now >= h.t + h.len - 0.0001) {
        h.holding = false;
        h.tail = true;
        run.holdComplete += 1;
        var bonus = T.holdBonus * (run.feverActive ? T.feverMult : 1);
        run.tailBonus += bonus;
        run.score += bonus;
      }
    }
    if (run.feverActive && now >= run.feverEnd) run.feverActive = false;
    return run;
  }

  function accuracy(run) {
    var denom = run.endless ? Math.max(1, run.judgements) : run.total;
    if (!denom) return 0;
    return (run.perfect + run.good * 0.6) / denom;
  }

  function gradeFor(acc) {
    if (acc >= 0.95) return "S";
    if (acc >= 0.87) return "A";
    if (acc >= 0.75) return "B";
    if (acc >= 0.62) return "C";
    return "D";
  }

  function summary(run) {
    var acc = accuracy(run);
    return {
      songId: run.chart.songId, total: run.total, score: run.score,
      combo: run.combo, maxCombo: run.maxCombo,
      perfect: run.perfect, good: run.good, miss: run.miss,
      holdComplete: run.holdComplete, holdBreak: run.holdBreak,
      tailBonus: run.tailBonus, feverCount: run.feverCount,
      feverActive: run.feverActive, feverMeter: run.feverMeter,
      accuracy: acc, grade: gradeFor(acc), cleared: acc >= T.clearAcc,
      ended: run.ended, judgements: run.judgements, last: run.last
    };
  }

  function finish(run) {
    update(run, run.chart.duration);
    return summary(run);
  }

  /** 스크립트 입력으로 한 판을 시뮬레이션 (검증 · 데모용) */
  function simulate(id, events, opts) {
    var run = createRun(id, opts);
    var list = events.slice().sort(function (a, b) {
      if (a.t !== b.t) return a.t - b.t;
      var pa = a.type === "up" ? 1 : 0, pb = b.type === "up" ? 1 : 0;
      return pa - pb;
    });
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (run.ended) break;
      update(run, e.t);
      if (e.type === "up") release(run, e.lane, e.t);
      else press(run, e.lane, e.t);
    }
    update(run, run.chart.duration);
    return summary(run);
  }

  /** 다음에 칠 노트 (테스트 · 자동 조준) */
  function aim(run, now) {
    for (var i = run.scan; i < run.notes.length; i++) {
      var n = run.notes[i];
      if (n.hit) continue;
      if (n.t + T.good < now) continue;
      return { lane: n.lane, t: n.t, dt: n.t - now, len: n.len, index: n.i };
    }
    return null;
  }

  /** 곡별 최고 기록 (game.js 가 localStorage 에 저장) */
  function gradeRank(g) { return { S: 5, A: 4, B: 3, C: 2, D: 1 }[g] || 0; }

  global.BEAT = {
    T: T, SONGS: SONGS, CHORDS: CHORDS, LANE_KEYS: LANE_KEYS,
    songById: songById, buildChart: buildChart, createRun: createRun,
    press: press, release: release, update: update, finish: finish,
    summary: summary, simulate: simulate, aim: aim,
    accuracy: accuracy, gradeFor: gradeFor, gradeRank: gradeRank,
    nextRng: nextRng
  };
})(typeof window !== "undefined" ? window : this);
