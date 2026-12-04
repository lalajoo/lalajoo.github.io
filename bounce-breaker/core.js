/* ==========================================================================
   볼 팡팡 벽돌깨기 RPG · BOUNCE BREAKER RPG — 게임 코어
   DOM 을 전혀 모르는 순수 상태 머신. game.js 가 그리기/소리만 담당한다.
   같은 규칙을 tools/model.py 가 그대로 재현해 자동 검증한다.
   --------------------------------------------------------------------------
   · 화면을 끌어 조준(벽 반사 1회 예측)하고 손을 떼면 보유한 공이 일렬 연사.
   · 공이 벽과 숫자 블록을 튕기며 숫자를 깎고, 모두 바닥으로 돌아오면
     남은 블록이 한 칸 내려온다.
   · 불꽃 공(피해 2배·분열) / 관통 공 / 폭탄·레이저·+1 공 블록 / 보스 블록.
   · 5개 스테이지 + 무한 챌린지, 골드·보석 영구 강화.
   좌표계는 월드 단위(폭 390 고정). 화면 높이는 기기 비율에 따라 달라진다.
   ========================================================================== */
(function (global) {
  "use strict";

  /* --- 격자 ------------------------------------------------------------- */
  var COLS = 8, BW = 44, BH = 26, GAP = 3;
  var ROWH = BH + GAP;                 /* 29 */
  var TOP = 92;                        /* 첫 줄 y */
  var GRID_W = COLS * BW + (COLS - 1) * GAP;   /* 373 */

  var TUNING = {
    "dt": 1 / 120,
    "W": 390,
    "H": 700,
    "r": 8,
    "speed": 660,
    "subMax": 4,
    "ceil": 64,
    "floorPad": 34,
    "dangerPad": 80,
    "launchX": 195,
    "launchLift": 30,
    "launchGap": 0.055,
    "aimMax": 1.361,
    "maxBalls": 40,
    "baseBalls": 5,
    "maxBallsUp": 15,
    "maxBallCount": 20,
    "critBase": 0.05,
    "critStep": 0.07,
    "comboMax": 40,
    "volleyTimeout": 10.0,
    "blastR": 104,
    "blastDmg": 3,
    "beamDmg": 2,
    "laserPad": 6
  };

  /* --- 스테이지 5종 ----------------------------------------------------- */
  /* '.' 빈칸 / 1~9 숫자 블록 / L 가로 레이저 / V 세로 레이저
     X 폭탄 / '+' 1 공 추가                                            */
  var STAGES = [
    {"id": "candy", "name": "캔디 초원", "theme": "candy", "turns": 10,
     "bossTurn": 0, "bossHp": 0, "hint": "첫 걸음 · 다연발 손맛",
     "rows": ["..2..2..", ".111111.", "..3333..", ".1+11+1.", "..1111.."]},

    {"id": "desert", "name": "오렌지 사막", "theme": "desert", "turns": 12,
     "bossTurn": 0, "bossHp": 0, "hint": "모래성 벽 · 숫자가 두꺼워요",
     "rows": ["..4444..", ".133331.", "1.33.33.", ".133331.", "..4..4..", ".11++11."]},

    {"id": "coral", "name": "아쿠아 산호", "theme": "coral", "turns": 14,
     "bossTurn": 0, "bossHp": 0, "hint": "레이저와 폭탄이 숨어 있어요",
     "rows": [".L1111V.", "12222221", "1.2222.1", "122X2211", ".2111X2.", "..1++1.."]},

    {"id": "factory", "name": "스타 팩토리", "theme": "factory", "turns": 16,
     "bossTurn": 7, "bossHp": 45, "hint": "7번째 턴에 보스 블록 등장!",
     "rows": ["22333322", "2X2222X2", ".233332.", "..3V3...", "..3+3..."]},

    {"id": "castle", "name": "보스 성채", "theme": "castle", "turns": 20,
     "bossTurn": 1, "bossHp": 120, "hint": "성주 보스 · 20턴 대결",
     "rows": ["44444444", "4X4VV4X4", ".444444.", "..4++4.."]}
  ];

  var THEMES = {
    "candy": {"sky": ["#ffe3f1", "#fff6dc"], "hill": "#ffc9e2", "hill2": "#ffdfae",
              "accent": "#ff7bb0", "glow": "#fff0b8"},
    "desert": {"sky": ["#ffe9c4", "#fff7e2"], "hill": "#ffcf94", "hill2": "#ffe4b4",
               "accent": "#ff9040", "glow": "#fff3c0"},
    "coral": {"sky": ["#d9f4ff", "#eefdff"], "hill": "#a9e6f2", "hill2": "#c9f2f7",
              "accent": "#38b6d6", "glow": "#d8fbff"},
    "factory": {"sky": ["#e7e2ff", "#f8f4ff"], "hill": "#c9bcff", "hill2": "#e2d9ff",
                "accent": "#8a6bff", "glow": "#efe6ff"},
    "castle": {"sky": ["#ffe1e2", "#fff4e6"], "hill": "#f7b9c4", "hill2": "#ffd9c4",
               "accent": "#e0556f", "glow": "#ffe6d6"}
  };

  var HP_COLORS = {
    1: "#7ee0b8", 2: "#7cc7ff", 3: "#b79bff", 4: "#ff9f6e", 5: "#ffd166",
    6: "#ff8fc4", 7: "#6ee7d7", 8: "#ffa94d", 9: "#c792ea"
  };

  var KIND_MARK = {"bomb": "X", "laserH": "L", "laserV": "V", "plus": "+", "boss": "B"};

  /* ====================================================================== */
  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }

  function geomX() { return (TUNING.W - GRID_W) / 2; }

  function floorY(s) { return s.H - TUNING.floorPad; }

  function dangerY(s) { return s.H - TUNING.dangerPad; }

  function launchY(s) { return floorY(s) - TUNING.launchLift; }

  function nextRng(s) {
    s.rng = (Math.imul(1664525, s.rng) + 1013904223) >>> 0;
    return s.rng / 4294967296;
  }

  /* ====================================================================== */
  /* 블록                                                                   */
  /* ====================================================================== */
  function kindOf(ch) {
    if (ch === "L") return "laserH";
    if (ch === "V") return "laserV";
    if (ch === "X") return "bomb";
    if (ch === "+") return "plus";
    return "normal";
  }

  function makeBlocks(spec, s) {
    var list = [], x0 = geomX(), id = 1;
    for (var r = 0; r < spec.rows.length; r++) {
      var row = spec.rows[r];
      for (var c = 0; c < COLS && c < row.length; c++) {
        var ch = row.charAt(c);
        if (ch === "." || ch === " ") continue;
        var hp = ch >= "1" && ch <= "9" ? parseInt(ch, 10) : 2;
        var kind = kindOf(ch);
        list.push({
          "id": id++, "x": x0 + c * (BW + GAP), "y": TOP + r * ROWH,
          "w": BW, "h": BH, "hp": hp, "maxHp": hp, "kind": kind,
          "boss": false, "dead": false, "flash": 0
        });
      }
    }
    return list;
  }

  function spawnBoss(s) {
    var drop = 2 * ROWH;
    for (var i = 0; i < s.blocks.length; i++) s.blocks[i].y += drop;
    var x0 = geomX();
    s.blocks.push({
      "id": s.nextId++, "x": x0 + 2 * (BW + GAP), "y": TOP,
      "w": 4 * BW + 3 * GAP, "h": 2 * BH + GAP,
      "hp": s.bossHp, "maxHp": s.bossHp, "kind": "boss",
      "boss": true, "dead": false, "flash": 0
    });
    s.bossSpawned = true;
    s.events.push({"n": "boss", "d": s.bossHp});
    return s.blocks[s.blocks.length - 1];
  }

  function aliveCount(s) {
    var n = 0;
    for (var i = 0; i < s.blocks.length; i++) if (!s.blocks[i].dead) n++;
    return n;
  }

  function blockAtPoint(s, x, y) {
    for (var i = 0; i < s.blocks.length; i++) {
      var b = s.blocks[i];
      if (b.dead) continue;
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
    }
    return null;
  }

  /* ====================================================================== */
  /* 런                                                                     */
  /* ====================================================================== */
  function stageById(id) {
    for (var i = 0; i < STAGES.length; i++) if (STAGES[i].id === id) return STAGES[i];
    return STAGES[0];
  }

  function stageIndex(id) {
    for (var i = 0; i < STAGES.length; i++) if (STAGES[i].id === id) return i;
    return -1;
  }

  function endlessSpec(level, seed) {
    level = Math.max(1, level | 0);
    var rs = {"rng": ((seed | 0) * 7919 + level * 104729 + 12345) >>> 0};
    var rowN = Math.min(8, 4 + Math.floor(level / 2));
    var maxHp = Math.min(9, 1 + Math.floor(level / 2));
    var rows = [], r, c;
    for (r = 0; r < rowN; r++) {
      var line = "";
      for (c = 0; c < COLS; c++) {
        var v = nextRng(rs);
        if (v < 0.18) { line += "."; continue; }
        var hp = 1 + Math.floor(nextRng(rs) * maxHp);
        if (hp > maxHp) hp = maxHp;
        var k = nextRng(rs);
        if (k > 0.94) line += "X";
        else if (k > 0.89) line += (nextRng(rs) < 0.5 ? "L" : "V");
        else if (k > 0.85) line += "+";
        else line += String(hp);
      }
      if (line.replace(/\./g, "") === "") line = "1" + line.slice(1);
      rows.push(line);
    }
    var themes = ["candy", "desert", "coral", "factory", "castle"];
    return {
      "id": "endless", "name": "무한 챌린지 " + level + "탄",
      "theme": themes[level % themes.length],
      "turns": 12 + Math.min(6, Math.floor(level / 3)),
      "bossTurn": level % 4 === 0 ? 1 : 0,
      "bossHp": level % 4 === 0 ? 30 + level * 6 : 0,
      "hint": "끝없이 이어지는 벽",
      "rows": rows
    };
  }

  function newRun(opts) {
    opts = opts || {};
    var mode = opts.mode === "endless" ? "endless" : "stage";
    var spec = mode === "endless"
      ? endlessSpec(opts.level || 1, opts.seed || 1)
      : stageById(opts.stageId || "candy");
    var H = opts.H || TUNING.H;
    var up = (opts.save && opts.save.up) || {"balls": 0, "atk": 0, "crit": 0};
    var s = {
      "mode": mode, "stageId": spec.id, "stageName": spec.name, "theme": spec.theme,
      "W": TUNING.W, "H": H, "level": opts.level || 1,
      "blocks": [], "balls": [], "blasts": [], "beams": [],
      "aim": 0.12, "phase": "aim",
      "queue": 0, "queueT": 0, "flyTime": 0,
      "turn": 0, "turnsLeft": spec.turns, "turnsMax": spec.turns,
      "ballCount": Math.min(TUNING.maxBallsUp, TUNING.baseBalls + (up.balls || 0)),
      "damage": 1 + (up.atk || 0),
      "crit": TUNING.critBase + TUNING.critStep * (up.crit || 0),
      "score": 0, "gold": 0, "gems": 0,
      "combo": 0, "bestCombo": 0, "hits": 0,
      "blocksDestroyed": 0, "totalBlocks": 0, "bossDown": false,
      "bossTurn": spec.bossTurn || 0, "bossHp": spec.bossHp || 0, "bossSpawned": false,
      "launchCount": 0, "rng": (opts.seed === undefined ? 20261204 : opts.seed) >>> 0,
      "time": 0, "events": [], "cleared": false, "failReason": "",
      "hint": spec.hint || "", "nextId": 1, "seed": opts.seed || 0
    };
    s.blocks = makeBlocks(spec, s);
    s.nextId = s.blocks.length + 1;
    s.totalBlocks = s.blocks.length;
    return s;
  }

  /* ====================================================================== */
  /* 조준 · 발사                                                            */
  /* ====================================================================== */
  function setAim(s, a) {
    if (!isFinite(a)) return s.aim;
    s.aim = clamp(a, -TUNING.aimMax, TUNING.aimMax);
    return s.aim;
  }

  function aimAtPoint(s, px, py) {
    var dx = px - TUNING.launchX, dy = py - launchY(s);
    if (dy > -12) dy = -12;
    return setAim(s, Math.atan2(dx, -dy));
  }

  function fire(s) {
    if (s.phase !== "aim" || s.turnsLeft <= 0) return false;
    if (s.bossTurn > 0 && !s.bossSpawned && s.turn + 1 >= s.bossTurn) {
      spawnBoss(s);
      if (s.phase === "failed") return false;
    }
    s.turn += 1;
    s.turnsLeft -= 1;
    s.queue = s.ballCount;
    s.queueT = 0;
    s.flyTime = 0;
    s.combo = 0;
    s.phase = "fly";
    s.events.push({"n": "launch", "d": s.ballCount});
    return true;
  }

  function spawnBall(s) {
    var a = s.aim, T = TUNING;
    var k = s.launchCount++;
    var kind = (k % 5 === 4) ? "fire" : ((k % 7 === 3) ? "pierce" : "normal");
    var idx = s.ballCount - s.queue;
    var back = idx * 2.5;
    var x = T.launchX - Math.sin(a) * back;
    var y = launchY(s) + Math.cos(a) * back;
    s.balls.push({
      "x": x, "y": y, "vx": Math.sin(a), "vy": -Math.cos(a),
      "kind": kind, "pierce": kind === "pierce" ? 1 : 0,
      "split": kind === "fire" ? 1 : 0, "ignore": 0, "ignoreT": 0, "dead": false
    });
    s.events.push({"n": "shot", "d": kind});
  }

  function recall(s) {
    if (s.phase !== "fly") return;
    s.queue = 0;
    for (var i = 0; i < s.balls.length; i++) {
      var b = s.balls[i];
      if (!b.dead) { b.dead = true; s.events.push({"n": "recall", "d": {"x": b.x, "y": b.y}}); }
    }
    s.balls.length = 0;
  }

  /* ====================================================================== */
  /* 피해 · 연쇄                                                            */
  /* ====================================================================== */
  function applyDamage(s, blk, dmg, isFire) {
    if (blk.dead) return;
    blk.hp -= dmg;
    blk.flash = 0.18;
    s.hits += 1;
    s.combo = Math.min(TUNING.comboMax, s.combo + 1);
    if (s.combo > s.bestCombo) s.bestCombo = s.combo;
    s.score += 2 + Math.min(20, s.combo);
    s.events.push({"n": "hit", "d": {
      "c": s.combo, "x": blk.x + blk.w / 2, "y": blk.y + blk.h / 2,
      "fire": !!isFire, "hp": blk.hp
    }});
    if (blk.hp <= 0) destroyBlock(s, blk);
  }

  function destroyBlock(s, blk) {
    if (blk.dead) return;
    blk.dead = true;
    blk.hp = 0;
    s.blocksDestroyed += 1;
    s.score += 40 + blk.maxHp * 12;
    var cx = blk.x + blk.w / 2, cy = blk.y + blk.h / 2;
    if (blk.boss) {
      s.gold += 25;
      s.gems += 2;
      s.bossDown = true;
      s.events.push({"n": "bossdown", "d": {"x": cx, "y": cy}});
    } else {
      s.gold += (blk.kind === "bomb" || blk.kind === "laserH" || blk.kind === "laserV") ? 3 : 1;
    }
    s.events.push({"n": "break", "d": {
      "x": cx, "y": cy, "hp": blk.maxHp, "kind": blk.kind, "w": blk.w, "h": blk.h,
      "color": blk.boss ? "#ff7a9c" : (HP_COLORS[blk.maxHp] || "#7ee0b8")
    }});
    if (blk.kind === "bomb") {
      s.blasts.push({"x": cx, "y": cy, "r": TUNING.blastR, "dmg": TUNING.blastDmg});
    } else if (blk.kind === "laserH") {
      s.beams.push({"h": true, "x": 0, "y": cy, "w": s.W, "hgt": blk.h,
                    "src": {"x": cx, "y": cy}, "dmg": TUNING.beamDmg});
    } else if (blk.kind === "laserV") {
      s.beams.push({"h": false, "x": cx, "y": 0, "w": blk.w, "hgt": s.H,
                    "src": {"x": cx, "y": cy}, "dmg": TUNING.beamDmg});
    } else if (blk.kind === "plus") {
      if (s.ballCount < TUNING.maxBallCount) {
        s.ballCount += 1;
        s.events.push({"n": "ballplus", "d": s.ballCount});
      } else {
        s.score += 120;
        s.gold += 3;
      }
    }
  }

  function resolveChains(s) {
    var guard = 0;
    while ((s.blasts.length > 0 || s.beams.length > 0) && guard++ < 120) {
      if (s.blasts.length > 0) {
        var bl = s.blasts.shift();
        s.events.push({"n": "bomb", "d": {"x": bl.x, "y": bl.y, "r": bl.r}});
        for (var i = 0; i < s.blocks.length; i++) {
          var b = s.blocks[i];
          if (b.dead) continue;
          var dx = (b.x + b.w / 2) - bl.x;
          var dy = (b.y + b.h / 2) - bl.y;
          if (dx * dx + dy * dy <= bl.r * bl.r) applyDamage(s, b, bl.dmg, true);
        }
      } else {
        var bm = s.beams.shift();
        s.events.push({"n": "laser", "d": {
          "h": bm.h, "x": bm.x, "y": bm.y, "w": bm.w, "hgt": bm.hgt
        }});
        for (var j = 0; j < s.blocks.length; j++) {
          var c = s.blocks[j];
          if (c.dead) continue;
          var hit = bm.h
            ? (c.y + c.h > bm.y - bm.hgt / 2 - TUNING.laserPad &&
               c.y < bm.y + bm.hgt / 2 + TUNING.laserPad)
            : (c.x + c.w > bm.x - bm.w / 2 - TUNING.laserPad &&
               c.x < bm.x + bm.w / 2 + TUNING.laserPad);
          if (hit) applyDamage(s, c, bm.dmg, false);
        }
      }
    }
  }

  function cleanup(s) {
    var out = [];
    for (var i = 0; i < s.blocks.length; i++) if (!s.blocks[i].dead) out.push(s.blocks[i]);
    s.blocks = out;
  }

  /* ====================================================================== */
  /* 충돌                                                                   */
  /* ====================================================================== */
  function collideWalls(s, b) {
    var T = TUNING;
    if (b.x - T.r < 0) {
      b.x = T.r; b.vx = Math.abs(b.vx);
      s.events.push({"n": "wall", "d": {"x": 0, "y": b.y}});
    } else if (b.x + T.r > s.W) {
      b.x = s.W - T.r; b.vx = -Math.abs(b.vx);
      s.events.push({"n": "wall", "d": {"x": s.W, "y": b.y}});
    }
    if (b.y - T.r < T.ceil) {
      b.y = T.ceil + T.r; b.vy = Math.abs(b.vy);
      s.events.push({"n": "wall", "d": {"x": b.x, "y": T.ceil}});
    }
    if (b.y + T.r >= floorY(s)) {
      b.dead = true;
      s.events.push({"n": "collect", "d": {"x": b.x, "y": b.y}});
    }
  }

  function collideBlocks(s, b) {
    var T = TUNING;
    for (var i = 0; i < s.blocks.length; i++) {
      var blk = s.blocks[i];
      if (blk.dead) continue;
      if (b.ignore === blk.id && b.ignoreT > 0) continue;
      var cx = clamp(b.x, blk.x, blk.x + blk.w);
      var cy = clamp(b.y, blk.y, blk.y + blk.h);
      var dx = b.x - cx, dy = b.y - cy;
      if (dx * dx + dy * dy > T.r * T.r) continue;
      if (b.pierce > 0) {
        b.pierce -= 1;
        b.ignore = blk.id;
        b.ignoreT = 0.22;
        applyDamage(s, blk, s.damage, false);
        continue;
      }
      var oL = (b.x + T.r) - blk.x;
      var oR = (blk.x + blk.w) - (b.x - T.r);
      var oT = (b.y + T.r) - blk.y;
      var oB = (blk.y + blk.h) - (b.y - T.r);
      var m = Math.min(Math.min(oL, oR), Math.min(oT, oB));
      if (m === oT) { b.y = blk.y - T.r; b.vy = -Math.abs(b.vy); }
      else if (m === oB) { b.y = blk.y + blk.h + T.r; b.vy = Math.abs(b.vy); }
      else if (m === oL) { b.x = blk.x - T.r; b.vx = -Math.abs(b.vx); }
      else { b.x = blk.x + blk.w + T.r; b.vx = Math.abs(b.vx); }

      var dmg = s.damage * (b.kind === "fire" ? 2 : 1);
      var crit = false;
      if (nextRng(s) < s.crit) { dmg *= 2; crit = true; }
      applyDamage(s, blk, dmg, b.kind === "fire");
      if (crit) s.events.push({"n": "crit", "d": {"x": b.x, "y": b.y}});
      if (b.split > 0) {
        b.split = 0;
        splitBall(s, b);
      }
      break;
    }
  }

  function splitBall(s, b) {
    if (s.balls.length >= TUNING.maxBalls) return;
    var base = Math.atan2(b.vy, b.vx);
    var sp = [base + 0.55, base - 0.55];
    for (var i = 0; i < 2; i++) {
      if (s.balls.length >= TUNING.maxBalls) break;
      s.balls.push({
        "x": b.x, "y": b.y,
        "vx": Math.cos(sp[i]), "vy": Math.sin(sp[i]),
        "kind": "normal", "pierce": 0, "split": 0,
        "ignore": b.ignore, "ignoreT": 0.12, "dead": false
      });
      s.events.push({"n": "split", "d": {"x": b.x, "y": b.y}});
    }
  }

  function moveBalls(s, dt) {
    var T = TUNING;
    for (var i = 0; i < s.balls.length; i++) {
      var b = s.balls[i];
      if (b.dead) continue;
      if (b.ignoreT > 0) b.ignoreT -= dt;
      var travel = T.speed * dt;
      while (travel > 1e-9 && !b.dead) {
        var st = travel > T.subMax ? T.subMax : travel;
        b.x += b.vx * st;
        b.y += b.vy * st;
        collideWalls(s, b);
        if (!b.dead) collideBlocks(s, b);
        travel -= st;
      }
    }
    var live = [];
    for (var j = 0; j < s.balls.length; j++) if (!s.balls[j].dead) live.push(s.balls[j]);
    s.balls = live;
  }

  /* ====================================================================== */
  /* 턴                                                                     */
  /* ====================================================================== */
  function endVolley(s) {
    s.events.push({"n": "volley", "d": s.combo});
    s.balls.length = 0;
    s.queue = 0;
    if (aliveCount(s) === 0) {
      s.phase = "cleared";
      s.cleared = true;
      s.events.push({"n": "clear", "d": {"turns": s.turnsLeft}});
      return;
    }
    var drop = ROWH;
    for (var i = 0; i < s.blocks.length; i++) s.blocks[i].y += drop;
    var over = false;
    for (var j = 0; j < s.blocks.length; j++) {
      if (s.blocks[j].y + s.blocks[j].h > dangerY(s)) { over = true; break; }
    }
    s.events.push({"n": "descend", "d": drop});
    if (over) {
      s.phase = "failed";
      s.failReason = "blocks";
      s.events.push({"n": "failed", "d": "blocks"});
      return;
    }
    if (s.turnsLeft <= 0) {
      s.phase = "failed";
      s.failReason = "turns";
      s.events.push({"n": "failed", "d": "turns"});
      return;
    }
    s.phase = "aim";
    s.combo = 0;
  }

  /* ====================================================================== */
  function step(s, dt) {
    dt = dt || TUNING.dt;
    if (s.phase !== "aim" && s.phase !== "fly") return;
    s.time += dt;
    for (var f = 0; f < s.blocks.length; f++) {
      if (s.blocks[f].flash > 0) s.blocks[f].flash -= dt;
    }
    if (s.phase !== "fly") return;

    if (s.queue > 0) {
      s.queueT -= dt;
      var guard = 0;
      while (s.queue > 0 && s.queueT <= 0 && guard++ < 32) {
        spawnBall(s);
        s.queue -= 1;
        s.queueT += TUNING.launchGap;
      }
    }
    moveBalls(s, dt);
    resolveChains(s);
    cleanup(s);
    if (s.phase === "fly" && aliveCount(s) === 0) {
      s.phase = "cleared";
      s.cleared = true;
      s.balls.length = 0;
      s.queue = 0;
      s.events.push({"n": "clear", "d": {"turns": s.turnsLeft}});
      return;
    }
    s.flyTime += dt;
    if (s.queue === 0 && s.balls.length === 0 && s.phase === "fly") {
      endVolley(s);
    } else if (s.flyTime > TUNING.volleyTimeout && s.queue === 0) {
      recall(s);
    }
  }

  /* ====================================================================== */
  /* 궤적 예측 (벽 반사)                                                     */
  /* ====================================================================== */
  function traceAim(s, maxLen, bounces) {
    var T = TUNING;
    var dx = Math.sin(s.aim), dy = -Math.cos(s.aim);
    var x = T.launchX, y = launchY(s);
    var pts = [[x, y]];
    var b = 0, traveled = 0, step = 4, maxB = bounces === undefined ? 1 : bounces;
    var maxL = maxLen || 1400;
    while (traveled < maxL && b <= maxB) {
      x += dx * step; y += dy * step; traveled += step;
      var bounce = false;
      if (x - T.r < 0) { x = T.r; dx = -dx; bounce = true; }
      else if (x + T.r > s.W) { x = s.W - T.r; dx = -dx; bounce = true; }
      if (y - T.r < T.ceil) { y = T.ceil + T.r; dy = -dy; bounce = true; }
      if (bounce) { b += 1; pts.push([x, y]); if (b > maxB) break; }
      if (blockAtPoint(s, x, y)) { pts.push([x, y]); break; }
    }
    pts.push([x, y]);
    return pts;
  }

  function rayScore(s, a) {
    var T = TUNING;
    var dx = Math.sin(a), dy = -Math.cos(a);
    var x = T.launchX, y = launchY(s);
    var seen = {}, sc = 0, b = 0, traveled = 0, step = 4;
    while (traveled < 3200 && b < 8) {
      x += dx * step; y += dy * step; traveled += step;
      if (x - T.r < 0) { x = T.r; dx = -dx; b++; }
      else if (x + T.r > s.W) { x = s.W - T.r; dx = -dx; b++; }
      if (y - T.r < T.ceil) { y = T.ceil + T.r; dy = -dy; b++; }
      var blk = blockAtPoint(s, x, y);
      if (blk && !seen[blk.id]) {
        seen[blk.id] = 1;
        sc += blk.hp <= s.damage ? 3 : 1;
        if (blk.kind === "plus") sc += 2;
        if (blk.boss) sc += 2;
        if (blk.y + blk.h > dangerY(s) - 120) sc += 2;
      }
    }
    return sc;
  }

  function autoAim(s) {
    var best = 0, bestSc = -1, N = 48;
    for (var i = 0; i <= N; i++) {
      var a = -TUNING.aimMax + (2 * TUNING.aimMax) * i / N;
      var sc = rayScore(s, a);
      if (sc > bestSc + 1e-9) { bestSc = sc; best = a; }
    }
    return best;
  }

  function autoRun(s, maxSec) {
    var n = Math.round((maxSec || 180) / TUNING.dt);
    for (var i = 0; i < n; i++) {
      if (s.phase === "cleared" || s.phase === "failed") break;
      if (s.phase === "aim") {
        s.aim = autoAim(s);
        if (!fire(s)) break;
      }
      step(s, TUNING.dt);
    }
    return {
      "phase": s.phase, "cleared": s.cleared, "turnsLeft": s.turnsLeft,
      "turnsMax": s.turnsMax, "score": Math.round(s.score),
      "gold": s.gold, "gems": s.gems, "destroyed": s.blocksDestroyed,
      "total": s.totalBlocks, "combo": s.bestCombo, "ballCount": s.ballCount,
      "sec": Math.round(s.time * 10) / 10
    };
  }

  /* ====================================================================== */
  /* 저장 · 강화                                                            */
  /* ====================================================================== */
  var SAVE_KEY = "bounce.breaker.v1";

  var BALL_COSTS = [60, 110, 170, 240, 320, 410, 520, 640, 780, 930];
  var ATK_COSTS = [120, 220, 340, 480, 640];
  var CRIT_COSTS = [1, 2, 3, 4, 5];

  function newSave() {
    return {
      "v": 1, "gold": 0, "gems": 0,
      "up": {"balls": 0, "atk": 0, "crit": 0},
      "clears": {}, "best": {}, "endlessLevel": 0, "endlessBest": 0,
      "muted": false, "plays": 0, "blocks": 0
    };
  }

  function upgradeCost(save, key) {
    var lv = save.up[key] || 0;
    if (key === "balls") return lv >= BALL_COSTS.length ? -1 : BALL_COSTS[lv];
    if (key === "atk") return lv >= ATK_COSTS.length ? -1 : ATK_COSTS[lv];
    if (key === "crit") return lv >= CRIT_COSTS.length ? -1 : CRIT_COSTS[lv];
    return -1;
  }

  function upgradeCurrency(key) { return key === "crit" ? "gems" : "gold"; }

  function buyUpgrade(save, key) {
    if (key !== "balls" && key !== "atk" && key !== "crit") return false;
    var cost = upgradeCost(save, key);
    if (cost < 0) return false;
    var cur = upgradeCurrency(key);
    if (save[cur] < cost) return false;
    save[cur] -= cost;
    save.up[key] = (save.up[key] || 0) + 1;
    return true;
  }

  function sanitizeSave(o) {
    var s = newSave();
    if (!o || typeof o !== "object") return s;
    if (typeof o.gold === "number" && isFinite(o.gold)) s.gold = Math.max(0, Math.floor(o.gold));
    if (typeof o.gems === "number" && isFinite(o.gems)) s.gems = Math.max(0, Math.floor(o.gems));
    if (o.up && typeof o.up === "object") {
      s.up.balls = clamp(Math.floor(Number(o.up.balls) || 0), 0, BALL_COSTS.length);
      s.up.atk = clamp(Math.floor(Number(o.up.atk) || 0), 0, ATK_COSTS.length);
      s.up.crit = clamp(Math.floor(Number(o.up.crit) || 0), 0, CRIT_COSTS.length);
    }
    if (o.clears && typeof o.clears === "object") {
      for (var i = 0; i < STAGES.length; i++) if (o.clears[STAGES[i].id]) s.clears[STAGES[i].id] = true;
    }
    if (o.best && typeof o.best === "object") {
      for (var j = 0; j < STAGES.length; j++) {
        var b = o.best[STAGES[j].id];
        if (typeof b === "number" && isFinite(b) && b > 0) s.best[STAGES[j].id] = Math.floor(b);
      }
    }
    if (typeof o.endlessLevel === "number" && isFinite(o.endlessLevel)) {
      s.endlessLevel = Math.max(0, Math.floor(o.endlessLevel));
    }
    if (typeof o.endlessBest === "number" && isFinite(o.endlessBest)) {
      s.endlessBest = Math.max(0, Math.floor(o.endlessBest));
    }
    s.muted = !!o.muted;
    if (typeof o.plays === "number" && isFinite(o.plays)) s.plays = Math.max(0, Math.floor(o.plays));
    if (typeof o.blocks === "number" && isFinite(o.blocks)) s.blocks = Math.max(0, Math.floor(o.blocks));
    return s;
  }

  function stageUnlocked(save, idx) {
    if (idx <= 0) return true;
    return !!save.clears[STAGES[idx - 1].id];
  }

  function stageReward(run) {
    var gold = run.gold, gems = run.gems;
    if (run.cleared && run.mode === "stage") {
      var idx = stageIndex(run.stageId);
      gold += 40 + Math.max(0, idx) * 20 + run.turnsLeft * 12;
      gems += 1 + (run.bossDown ? 1 : 0);
    }
    if (run.cleared && run.mode === "endless") {
      gold += 30 + (run.level || 1) * 12;
      gems += (run.level || 1) % 5 === 0 ? 1 : 0;
    }
    return {"gold": gold, "gems": gems, "score": Math.round(run.score), "clear": !!run.cleared};
  }

  function settleStage(save, run) {
    var r = stageReward(run);
    save.gold += r.gold;
    save.gems += r.gems;
    save.plays += 1;
    save.blocks += run.blocksDestroyed;
    if (run.cleared) save.clears[run.stageId] = true;
    var prev = save.best[run.stageId] || 0;
    if (r.score > prev) save.best[run.stageId] = r.score;
    return {
      "gold": r.gold, "gems": r.gems, "score": r.score, "clear": r.clear,
      "best": save.best[run.stageId] || 0, "bestCombo": run.bestCombo
    };
  }

  function settleEndless(save, run) {
    var r = stageReward(run);
    save.gold += r.gold;
    save.gems += r.gems;
    save.plays += 1;
    save.blocks += run.blocksDestroyed;
    var reached = run.cleared ? run.level : Math.max(0, run.level - 1);
    if (reached > save.endlessLevel) save.endlessLevel = reached;
    if (reached > save.endlessBest) save.endlessBest = reached;
    return {
      "gold": r.gold, "gems": r.gems, "score": r.score, "clear": r.clear,
      "reached": reached, "best": save.endlessBest, "bestCombo": run.bestCombo
    };
  }

  /* ====================================================================== */
  function snapshot(s) {
    var blocks = [], balls = [];
    for (var i = 0; i < s.blocks.length; i++) {
      var b = s.blocks[i];
      blocks.push({"id": b.id, "x": b.x, "y": b.y, "hp": b.hp, "dead": b.dead, "kind": b.kind});
    }
    for (var j = 0; j < s.balls.length; j++) {
      var bl = s.balls[j];
      balls.push({"x": bl.x, "y": bl.y, "vx": bl.vx, "vy": bl.vy, "kind": bl.kind,
                  "pierce": bl.pierce, "split": bl.split, "dead": bl.dead});
    }
    return {
      "t": s.time, "phase": s.phase, "aim": s.aim, "turn": s.turn,
      "turnsLeft": s.turnsLeft, "ballCount": s.ballCount, "score": s.score,
      "gold": s.gold, "gems": s.gems, "combo": s.combo, "bestCombo": s.bestCombo,
      "hits": s.hits,
      "destroyed": s.blocksDestroyed, "cleared": s.cleared,
      "queue": s.queue, "blocks": blocks, "balls": balls
    };
  }

  /* ====================================================================== */
  function selfCheck() {
    var out = [];
    function t(name, ok, detail) { out.push({"name": name, "ok": !!ok, "detail": detail || ""}); }

    t("스테이지 5종", STAGES.length === 5, String(STAGES.length));
    var badRows = [];
    for (var i = 0; i < STAGES.length; i++) {
      for (var r = 0; r < STAGES[i].rows.length; r++) {
        if (STAGES[i].rows[r].length !== COLS) badRows.push(STAGES[i].id + ":" + r);
      }
    }
    t("모든 스테이지 줄이 8칸", badRows.length === 0, badRows.join(","));

    var s = newRun({"stageId": "candy", "H": 700});
    t("시작 공 5개", s.ballCount === 5, String(s.ballCount));
    t("블록 배치", s.blocks.length > 10, String(s.blocks.length));
    setAim(s, 0.4);
    t("조준 각도 제한", setAim(s, 9) <= TUNING.aimMax + 1e-9, String(setAim(s, 9)));
    s.aim = 0.35;
    t("발사 성공", fire(s) === true && s.phase === "fly", s.phase);
    t("발사하면 턴이 준다", s.turnsLeft === s.turnsMax - 1, String(s.turnsLeft));
    for (var k = 0; k < 240; k++) step(s, TUNING.dt);
    t("공이 블록을 깬다", s.blocksDestroyed > 0, String(s.blocksDestroyed));

    var aim = traceAim(s, 1400, 1);
    t("조준 예측선 3점 이상", aim.length >= 3, String(aim.length));

    var sv = newSave();
    sv.gold = 1000; sv.gems = 10;
    t("공 강화 구매", buyUpgrade(sv, "balls") === true && sv.up.balls === 1, String(sv.up.balls));
    t("공격 강화 구매", buyUpgrade(sv, "atk") === true && sv.up.atk === 1);
    t("크리티컬은 보석", upgradeCurrency("crit") === "gems");
    t("강화 후 시작 공 6개", newRun({"stageId": "candy", "save": sv}).ballCount === 6,
      String(newRun({"stageId": "candy", "save": sv}).ballCount));
    t("저장 왕복", JSON.stringify(sanitizeSave(JSON.parse(JSON.stringify(sv)))) === JSON.stringify(sv));

    var run = newRun({"stageId": "candy"});
    var res = autoRun(run, 240);
    t("스테이지 1 자동 클리어", res.cleared === true,
      "남은턴 " + res.turnsLeft + " / " + res.destroyed + "블록");

    var boss = newRun({"stageId": "castle"});
    t("보스 스테이지 보스 예약", boss.bossTurn === 1 && boss.bossHp === 120);
    boss.aim = 0;
    fire(boss);
    t("1턴에 보스 등장", boss.bossSpawned === true && aliveCount(boss) > 0, String(boss.blocks.length));

    var e1 = newRun({"mode": "endless", "level": 3, "seed": 7});
    var e2 = newRun({"mode": "endless", "level": 3, "seed": 8});
    t("무한 챌린지 생성", e1.blocks.length > 8, String(e1.blocks.length));
    t("무한 챌린지 매번 다름", e1.totalBlocks !== e2.totalBlocks || e1.blocks[0].x !== e2.blocks[0].x);
    return out;
  }

  /* ====================================================================== */
  var API = {
    "TUNING": TUNING, "STAGES": STAGES, "THEMES": THEMES, "HP_COLORS": HP_COLORS,
    "SAVE_KEY": SAVE_KEY, "COLS": COLS, "BW": BW, "BH": BH, "GAP": GAP, "ROWH": ROWH, "TOP": TOP,
    "BALL_COSTS": BALL_COSTS, "ATK_COSTS": ATK_COSTS, "CRIT_COSTS": CRIT_COSTS,
    "clamp": clamp, "geomX": geomX, "floorY": floorY, "dangerY": dangerY, "launchY": launchY,
    "nextRng": nextRng, "kindOf": kindOf, "makeBlocks": makeBlocks, "spawnBoss": spawnBoss,
    "aliveCount": aliveCount, "blockAtPoint": blockAtPoint,
    "stageById": stageById, "stageIndex": stageIndex, "endlessSpec": endlessSpec,
    "newRun": newRun, "setAim": setAim, "aimAtPoint": aimAtPoint, "fire": fire,
    "spawnBall": spawnBall, "recall": recall, "applyDamage": applyDamage,
    "destroyBlock": destroyBlock, "resolveChains": resolveChains, "cleanup": cleanup,
    "collideWalls": collideWalls, "collideBlocks": collideBlocks, "splitBall": splitBall,
    "moveBalls": moveBalls, "endVolley": endVolley, "step": step,
    "traceAim": traceAim, "rayScore": rayScore, "autoAim": autoAim, "autoRun": autoRun,
    "newSave": newSave, "sanitizeSave": sanitizeSave, "upgradeCost": upgradeCost,
    "upgradeCurrency": upgradeCurrency, "buyUpgrade": buyUpgrade,
    "stageUnlocked": stageUnlocked, "stageReward": stageReward,
    "settleStage": settleStage, "settleEndless": settleEndless,
    "snapshot": snapshot, "selfCheck": selfCheck
  };

  if (typeof module !== "undefined" && module.exports) module.exports = API;
  global.BREAK_CORE = API;
})(typeof window !== "undefined" ? window : globalThis);
