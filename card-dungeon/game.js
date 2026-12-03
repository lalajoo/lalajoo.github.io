/* =========================================================================
   한 손 카드 던전 · CARD DUNGEON — 화면 · 일러스트 · 사운드 · 저장
   규칙은 core.js, 여기서는 그리기와 입력만 담당한다.
   ========================================================================= */
(function () {
  'use strict';

  var C = window.CORE;
  var LS_KEY = 'carddungeon.v1';
  var $ = function (id) { return document.getElementById(id); };

  var S = {
    run: null,
    home: true,
    screen: 'home',
    modal: null,
    save: { v: 1, best: 0, wins: 0, asc: 0, muted: false, run: null }
  };

  /* =====================================================================
     1. 아이콘 · 일러스트
     ===================================================================== */
  var I = {
    sword: '<path d="M6 3h2v11H6z"/><path d="M4 14h6"/><path d="M7 17v4"/><path d="M12 3l6 6-3 3-6-6z" fill="currentColor" opacity=".25"/>',
    shield: '<path d="M12 2.5 20 5.5v6c0 5-3.6 8.6-8 10-4.4-1.4-8-5-8-10v-6z"/><path d="M12 7v8M8.5 10.5h7"/>',
    venom: '<path d="M12 2.5c3 4 5.5 6.8 5.5 10a5.5 5.5 0 0 1-11 0c0-3.2 2.5-6 5.5-10z"/><circle cx="10" cy="13" r="1.2" fill="currentColor"/><circle cx="14" cy="15" r=".9" fill="currentColor"/>',
    twin: '<path d="M5 4l4 4-1.5 1.5L3.5 5.5z"/><path d="M19 4l-4 4 1.5 1.5 3.5-3.5z"/><path d="M4.5 16.5 16 5"/><path d="M19.5 16.5 8 5"/><path d="M10 19h4"/>',
    axe: '<path d="M14 3c3 1 5 3 6 6l-4 1.5-3.5-4z"/><path d="M13 8 5 20"/><path d="M11 10l4 1.5"/>',
    riposte: '<path d="M9 2.5 15 4v4.5c0 3.2-2.4 5.6-6 7-3.6-1.4-6-4.8-6-8V4z"/><path d="M20 3v12"/><path d="M17 15h6"/><path d="M20 18v3"/>',
    dagger: '<path d="M12 2.5 15 6l-2 8h-2L9 6z"/><path d="M9.5 14h5"/><path d="M12 16v5"/>',
    whirl: '<path d="M4 12a8 8 0 0 1 8-8"/><path d="M20 12a8 8 0 0 1-8 8"/><path d="M20 6v4h-4"/><path d="M4 18v-4h4"/>',
    fangs: '<path d="M5 4c2 0 4 1 7 1s5-1 7-1c-1 6-3 9-7 9S6 10 5 4z"/><path d="M9 13v5"/><path d="M15 13v5"/>',
    judge: '<path d="M12 3v16"/><path d="M6 19h12"/><path d="M4 8h16"/><path d="M4 8l-2 4h4z"/><path d="M20 8l-2 4h4z"/>',
    wall: '<path d="M3 5h18v14H3z"/><path d="M3 9h18M3 14h18"/><path d="M8 5v4M16 5v4M6 9v5M12 9v5M18 9v5M9 14v5M15 14v5"/>',
    guard: '<path d="M12 2.5 19 5v6c0 4.4-3.1 7.7-7 9-3.9-1.3-7-4.6-7-9V5z"/><circle cx="12" cy="10.5" r="2.6"/><path d="M12 13.1v3"/>',
    fist: '<path d="M5 10V7a1.5 1.5 0 0 1 3 0v2"/><path d="M8 9V5.5a1.5 1.5 0 0 1 3 0V9"/><path d="M11 9V6a1.5 1.5 0 0 1 3 0v3"/><path d="M14 9V7a1.5 1.5 0 0 1 3 0v6c0 4-2.6 7-6.5 7S5 17 5 13v-3a1.5 1.5 0 0 1 3 0"/>',
    eye: '<path d="M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M12 2v2M12 20v2M2.5 12h2M19.5 12h2"/>',
    pray: '<path d="M12 2.5 14 8l5.5 2-5.5 2-2 5.5-2-5.5L4.5 10 10 8z"/><path d="M12 16v5"/>',
    curse: '<path d="M12 2.5a7 7 0 0 1 7 7v2.5l-2 2V17h-2v2.5H9V17H7v-3l-2-2V9.5a7 7 0 0 1 7-7z"/><circle cx="9.5" cy="10" r="1.3" fill="currentColor"/><circle cx="14.5" cy="10" r="1.3" fill="currentColor"/><path d="M10.5 16.5h3"/>',
    mist: '<path d="M4 10c0-2.5 2-4.5 4.5-4.5S13 7 13 9"/><path d="M9 15c0-2 1.6-3.5 3.5-3.5S16 13 16 15"/><path d="M3 19h10M15 19h6"/><path d="M17 8h4"/>',
    heal: '<path d="M12 3v18M3 12h18"/><path d="M12 3l2.5 3H9.5z"/>',
    smoke: '<path d="M5 16c-2 0-3-1.5-3-3.2C2 11 3.5 9.6 5.2 9.6c.3-2.3 2.2-4 4.6-4 2.1 0 3.9 1.4 4.5 3.3.5-.2 1-.3 1.7-.3 2.4 0 4.3 1.9 4.3 4.2 0 2.3-1.9 4.2-4.3 4.2z"/><path d="M4 19h12"/>',
    book: '<path d="M3 5c3-1 6-1 9 1 3-2 6-2 9-1v13c-3-1-6-1-9 1-3-2-6-2-9-1z"/><path d="M12 6v13"/>',
    hex: '<path d="M12 2 15 6l5 1-1 5 1 5-5 1-3 4-3-4-5-1 1-5-1-5 5-1z"/><path d="M9 10h.01M15 10h.01"/><path d="M9.5 15c1.4-1 3.6-1 5 0"/>',
    /* 유물 */
    rune: '<path d="M12 3l7 5v8l-7 5-7-5V8z"/><path d="M12 7v10M9 10h6M9 14h6"/>',
    chalice: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M12 14v5M8 20h8"/><path d="M9 7h6"/>',
    fang: '<path d="M8 3c2 1 6 1 8 0-1 7-2 12-4 18-2-6-3-11-4-18z"/><path d="M8 3l-2 3M16 3l2 3"/>',
    pouch: '<path d="M8 6h8l3 5v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7z"/><path d="M8 6l4-3 4 3"/><path d="M9 13h6"/>',
    heart: '<path d="M12 20S4 15 4 9.5A4.5 4.5 0 0 1 12 6a4.5 4.5 0 0 1 8 3.5C20 15 12 20 12 20z"/>',
    glove: '<path d="M7 9V6a1.6 1.6 0 0 1 3.2 0v3M10.2 9V5a1.6 1.6 0 0 1 3.2 0v4M13.4 9V6.2a1.6 1.6 0 0 1 3.2 0V14c0 4-2.7 7-6.3 7S6 18 6 14v-3a1.6 1.6 0 0 1 3.2 0"/>',
    crystal: '<path d="M12 2l6 6-6 14L6 8z"/><path d="M6 8h12M12 2v20"/>',
    banner: '<path d="M6 3h12v10l-6 4-6-4z"/><path d="M6 21V3"/>',
    lantern: '<path d="M9 4h6v2H9z"/><path d="M7 6h10v10a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4z"/><path d="M10 21h4"/><path d="M12 10v4"/>',
    mirror: '<path d="M12 3a6 6 0 0 1 6 6c0 3-2 5-3 7h-6c-1-2-3-4-3-7a6 6 0 0 1 6-6z"/><path d="M9 19h6M10 21h4"/>',
    key: '<circle cx="8" cy="8" r="4"/><path d="M11 11l9 9M17 17l2-2M14 14l2-2"/>',
    ring: '<circle cx="12" cy="14" r="6"/><path d="M9 8l3-5 3 5"/>',
    hourglass: '<path d="M6 3h12M6 21h12"/><path d="M7 3v4l5 5 5-5V3M7 21v-4l5-5 5 5v4"/>',
    /* 방 */
    fire: '<path d="M12 2c1 4 6 5 6 10a6 6 0 0 1-12 0c0-3 2-5 3-6 0 3 2 4 3 3-1-3 0-5 0-7z"/><path d="M12 20v1"/>',
    chest: '<path d="M3 9h18v11H3z"/><path d="M3 9l2-4h14l2 4"/><path d="M3 13h18"/><path d="M10 13h4v4h-4z"/><path d="M12 13v4"/>',
    skull: '<path d="M12 2a7 7 0 0 1 7 7v3l-2 2v4h-2v3h-6v-3H7v-4l-2-2V9a7 7 0 0 1 7-7z"/><circle cx="9" cy="10" r="1.3" fill="currentColor"/><circle cx="15" cy="10" r="1.3" fill="currentColor"/><path d="M10 17h4"/>',
    dragon: '<path d="M4 6l5 3 3-3 3 3 5-3-2 6 2 4-4 1-2 4-2-4-4-1 2-4z"/><circle cx="9.5" cy="11" r="1" fill="currentColor"/><circle cx="14.5" cy="11" r="1" fill="currentColor"/>',
    /* 상태 */
    atk: '<path d="M4 20 18 6l2-2-1 4-12 12z"/><path d="M3 21l3-1"/>',
    block: '<path d="M12 3 19 5v5c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V5z"/>',
    poison: '<path d="M12 3c2.5 3.6 5 6 5 8.5a5 5 0 0 1-10 0C7 9 9.5 6.6 12 3z"/>',
    buff: '<path d="M12 20V5"/><path d="M6 11l6-6 6 6"/>',
    debuff: '<path d="M12 4v15"/><path d="M6 13l6 6 6-6"/>',
    energy: '<path d="M13 2 5 14h5l-1 8 8-12h-5z"/>',
    hp: '<path d="M12 20S4 15 4 9.5A4.5 4.5 0 0 1 12 6a4.5 4.5 0 0 1 8 3.5C20 15 12 20 12 20z"/>',
    turn: '<path d="M4 12a8 8 0 1 1 3 6.2"/><path d="M4 6v6h6"/>'
  };

  function icon(name, extra) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round" stroke-linejoin="round" ' + (extra || '') + '>' + (I[name] || '') + '</svg>';
  }

  /* ---------------------------------------------------------------- 몬스터 */
  function monsterArt(kind) {
    var open = '<svg viewBox="0 0 120 130" xmlns="http://www.w3.org/2000/svg">';
    var close = '</svg>';
    var shadow = '<ellipse cx="60" cy="118" rx="34" ry="7" fill="#000" opacity="0.45"/>';

    if (kind === 'slime') {
      return open + '<defs><radialGradient id="g-sl" cx=".34" cy=".22" r=".85">' +
        '<stop offset="0" stop-color="#a8e29a"/><stop offset=".5" stop-color="#4f9c5c"/><stop offset="1" stop-color="#1d452c"/>' +
        '</radialGradient></defs>' + shadow +
        '<path d="M16 94C16 62 33 42 60 42s44 20 44 52c0 12-16 18-44 18s-44-6-44-18z" fill="url(#g-sl)" stroke="#14361f" stroke-width="2"/>' +
        '<path d="M32 64c6-12 18-16 28-15" stroke="#d8f7c4" stroke-width="5" fill="none" opacity=".45" stroke-linecap="round"/>' +
        '<ellipse cx="45" cy="80" rx="7.5" ry="9.5" fill="#10240f"/><ellipse cx="75" cy="80" rx="7.5" ry="9.5" fill="#10240f"/>' +
        '<circle cx="43" cy="77" r="2.4" fill="#eaf8d6" opacity=".9"/><circle cx="73" cy="77" r="2.4" fill="#eaf8d6" opacity=".9"/>' +
        '<path d="M50 95q10 8 20 0" stroke="#10240f" stroke-width="3" fill="none" stroke-linecap="round"/>' +
        '<path d="M28 100q-2 10 3 14" stroke="#4f9c5c" stroke-width="4" fill="none" stroke-linecap="round" opacity=".9"/>' +
        '<path d="M92 98q3 8 0 12" stroke="#4f9c5c" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/>' +
        close;
    }

    if (kind === 'bat') {
      return open + '<defs><linearGradient id="g-bat" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#5d4a68"/><stop offset="1" stop-color="#241a2c"/></linearGradient></defs>' + shadow +
        '<path d="M58 62C46 46 20 38 8 48c12 6 14 20 10 32 12-5 25-3 34 6z" fill="url(#g-bat)" stroke="#160f1c" stroke-width="2"/>' +
        '<path d="M62 62c12-16 38-24 50-14-12 6-14 20-10 32-12-5-25-3-34 6z" fill="url(#g-bat)" stroke="#160f1c" stroke-width="2"/>' +
        '<path d="M46 44 40 30l12 6zM74 44l6-14-12 6z" fill="#3a2c44" stroke="#160f1c" stroke-width="1.5"/>' +
        '<ellipse cx="60" cy="72" rx="14" ry="18" fill="#3a2c44" stroke="#160f1c" stroke-width="2"/>' +
        '<ellipse cx="54" cy="68" rx="3" ry="3.4" fill="#ff7a5c"/><ellipse cx="66" cy="68" rx="3" ry="3.4" fill="#ff7a5c"/>' +
        '<path d="M54 84l3 6 3-6 3 6 3-6" stroke="#e8dcc8" stroke-width="2" fill="none" stroke-linejoin="round"/>' +
        close;
    }

    if (kind === 'goblin') {
      return open + '<defs><radialGradient id="g-gb" cx=".38" cy=".28" r=".8">' +
        '<stop offset="0" stop-color="#8fae5c"/><stop offset=".6" stop-color="#5d7d3c"/><stop offset="1" stop-color="#334a22"/>' +
        '</radialGradient></defs>' + shadow +
        '<path d="M34 58 12 46c-2 12 6 22 16 24zM86 58l22-12c2 12-6 22-16 24z" fill="#6f8f48" stroke="#2a3d1c" stroke-width="2"/>' +
        '<path d="M36 52c4-18 16-28 24-28s20 10 24 28c3 16-8 32-24 32S33 68 36 52z" fill="url(#g-gb)" stroke="#2a3d1c" stroke-width="2"/>' +
        '<path d="M38 46c6-14 12-20 22-20s16 6 22 20c-4-2-10-4-22-4s-18 2-22 4z" fill="#3c2a1a" opacity=".85"/>' +
        '<path d="M42 60c4-4 12-4 15 1-5 3-11 3-15-1zM78 60c-4-4-12-4-15 1 5 3 11 3 15-1z" fill="#f3d569"/>' +
        '<ellipse cx="49" cy="61" rx="2.4" ry="3.6" fill="#1d2a10"/><ellipse cx="71" cy="61" rx="2.4" ry="3.6" fill="#1d2a10"/>' +
        '<path d="M60 62v10l-6 3h12z" fill="#4f6a32" stroke="#2a3d1c" stroke-width="1.2"/>' +
        '<path d="M46 82c8 5 20 5 28 0-4 8-10 11-14 11s-10-3-14-11z" fill="#26170f"/>' +
        '<path d="M48 83l3 8 3-8zM72 83l-3 8-3-8z" fill="#efe6c8"/>' +
        '<circle cx="38" cy="70" r="4" fill="#a83232" opacity=".5"/><circle cx="82" cy="70" r="4" fill="#a83232" opacity=".5"/>' +
        close;
    }

    if (kind === 'skeleton') {
      return open + '<defs><linearGradient id="g-sk" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#f2e7c9"/><stop offset=".6" stop-color="#c9b894"/><stop offset="1" stop-color="#8e7c5c"/>' +
        '</linearGradient><linearGradient id="g-st" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#7d838b"/><stop offset="1" stop-color="#33383e"/></linearGradient></defs>' + shadow +
        /* 검 */
        '<path d="M96 44l6-24 4 24-4 66h-6z" fill="#b8bcc2" stroke="#4a4f55" stroke-width="1.5"/>' +
        '<path d="M88 108h36" stroke="#8a6f2e" stroke-width="5" stroke-linecap="round"/>' +
        /* 어깨 갑옷 · 몸통 */
        '<path d="M34 108c2-12 10-18 20-18 8 0 14 4 18 10 4-6 10-10 18-10 10 0 18 6 20 18l4 12H30z" fill="url(#g-st)" stroke="#1f2327" stroke-width="2"/>' +
        '<path d="M46 118v8M74 118v8" stroke="#5a6068" stroke-width="4" stroke-linecap="round"/>' +
        /* 투구 */
        '<path d="M32 50c6-12 16-18 28-18s22 6 28 18l2 8H30z" fill="#6b7178" stroke="#22262a" stroke-width="2"/>' +
        '<path d="M60 32v34" stroke="#2a2f34" stroke-width="4"/>' +
        '<path d="M34 52h52" stroke="#2a2f34" stroke-width="3"/>' +
        '<path d="M60 24l0-10" stroke="#8a2f27" stroke-width="4" stroke-linecap="round"/>' +
        /* 해골 */
        '<path d="M60 44c16 0 26 11 26 25 0 9-3 15-7 20v12c0 6-8 9-19 9s-19-3-19-9V89c-4-5-7-11-7-20 0-14 10-25 26-25z" fill="url(#g-sk)" stroke="#4c4130" stroke-width="2"/>' +
        '<ellipse cx="48" cy="66" rx="8" ry="9" fill="#16110b"/><ellipse cx="72" cy="66" rx="8" ry="9" fill="#16110b"/>' +
        '<circle cx="48" cy="66" r="3" fill="#e2523a"/><circle cx="72" cy="66" r="3" fill="#e2523a"/>' +
        '<path d="M60 74l-4 10h8z" fill="#3a3126"/>' +
        '<path d="M48 96c8-3 16-3 24 0" stroke="#4c4130" stroke-width="2.2" fill="none"/>' +
        '<path d="M50 96v7M56 96v7M60 96v8M64 96v7M70 96v7" stroke="#4c4130" stroke-width="1.8"/>' +
        close;
    }

    if (kind === 'wraith') {
      return open + '<defs><linearGradient id="g-wr" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#8a6fb4"/><stop offset=".45" stop-color="#4a3470"/><stop offset="1" stop-color="#1c1230" stop-opacity=".15"/>' +
        '</linearGradient><radialGradient id="g-wr2" cx=".5" cy=".5" r=".5">' +
        '<stop offset="0" stop-color="#c9a6ff" stop-opacity=".9"/><stop offset="1" stop-color="#7a55a8" stop-opacity="0"/></radialGradient></defs>' +
        '<ellipse cx="60" cy="60" rx="46" ry="50" fill="url(#g-wr2)" opacity=".55"/>' +
        '<path d="M60 10c20 0 32 16 32 38 0 20-6 38-10 54-4 12-8 22-10 22-3 0-6-14-6-24 0-6-2-8-6-8s-6 2-6 8c0 10-3 24-6 24-2 0-6-10-10-22-4-16-10-34-10-54 0-22 12-38 32-38z" fill="url(#g-wr)" stroke="#2a1a44" stroke-width="1.6"/>' +
        '<path d="M60 20c13 0 22 12 22 28 0 6-1 12-3 17-8-8-11-18-19-18s-11 10-19 18c-2-5-3-11-3-17 0-16 9-28 22-28z" fill="#150d26"/>' +
        '<ellipse cx="51" cy="48" rx="4.4" ry="3" fill="#c9a6ff"/><ellipse cx="69" cy="48" rx="4.4" ry="3" fill="#c9a6ff"/>' +
        '<circle cx="51" cy="48" r="2" fill="#fff2ff"/><circle cx="69" cy="48" r="2" fill="#fff2ff"/>' +
        close;
    }

    if (kind === 'gargoyle') {
      return open + '<defs><linearGradient id="g-gg" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#96938c"/><stop offset=".55" stop-color="#5c5953"/><stop offset="1" stop-color="#2b2926"/>' +
        '</linearGradient></defs>' + shadow +
        /* 날개 */
        '<path d="M48 74C36 52 14 40-4 44c16 12 22 30 20 52 10-10 22-14 34-8z" fill="#3c3935" stroke="#1c1b19" stroke-width="2"/>' +
        '<path d="M72 74c12-22 34-34 52-30-16 12-22 30-20 52-10-10-22-14-34-8z" fill="#3c3935" stroke="#1c1b19" stroke-width="2"/>' +
        '<path d="M44 78C36 62 22 50 8 48c12 12 16 26 14 42 8-8 14-10 22-6zM76 78c8-16 22-28 36-30-12 12-16 26-14 42-8-8-14-10-22-6z" fill="#57534d" opacity=".8"/>' +
        /* 몸통 */
        '<path d="M60 56c15 0 24 11 24 26 0 12-4 20-9 27l3 9H42l3-9c-5-7-9-15-9-27 0-15 9-26 24-26z" fill="url(#g-gg)" stroke="#1c1b19" stroke-width="2"/>' +
        /* 팔 · 발톱 */
        '<path d="M40 84c-7 9-10 19-8 30 5-1 9-5 11-11z" fill="#4a4743" stroke="#1c1b19" stroke-width="1.6"/>' +
        '<path d="M80 84c7 9 10 19 8 30-5-1-9-5-11-11z" fill="#4a4743" stroke="#1c1b19" stroke-width="1.6"/>' +
        '<path d="M42 112l-4 8M50 112l-1 8M70 112l1 8M78 112l4 8" stroke="#c9c2b2" stroke-width="2.4" stroke-linecap="round"/>' +
        /* 뿔 */
        '<path d="M44 58 34 34l16 12zM76 58 86 34 70 46z" fill="#8d887f" stroke="#1c1b19" stroke-width="1.4"/>' +
        /* 얼굴 */
        '<path d="M42 66c4-6 10-10 18-10s14 4 18 10c-4 3-9 4-18 4s-14-1-18-4z" fill="#35322e"/>' +
        '<path d="M46 68l7-3v5zM74 68l-7-3v5z" fill="#ffb347"/>' +
        '<path d="M60 74v9l-6 4h12z" fill="#35322e"/>' +
        '<path d="M46 90c9 5 19 5 28 0-3 7-8 12-14 12s-11-5-14-12z" fill="#171513"/>' +
        '<path d="M46 90l4 8 4-8zM74 90l-4 8-4-8z" fill="#d8d0be"/>' +
        /* 돌 균열 */
        '<path d="M48 78l6 8-4 6M72 82l-5 7" stroke="#1c1b19" stroke-width="1.4" fill="none" opacity=".55"/>' +
        close;
    }

    if (kind === 'knight') {
      return open + '<defs><linearGradient id="g-kn" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#9aa0a8"/><stop offset=".5" stop-color="#5a6068"/><stop offset="1" stop-color="#2c3036"/>' +
        '</linearGradient></defs>' + shadow +
        '<path d="M34 120c0-18 10-28 26-28s26 10 26 28z" fill="#3b4048"/>' +
        '<path d="M60 30c14 0 23 10 23 24v14l-6 10c-5 5-10 7-17 7s-12-2-17-7l-6-10V54c0-14 9-24 23-24z" fill="url(#g-kn)" stroke="#1c2024" stroke-width="2"/>' +
        '<path d="M60 34c6 0 11 2 15 6-8 3-22 3-30 0 4-4 9-6 15-6z" fill="#c8ccd2" opacity=".6"/>' +
        '<path d="M40 52h40v10H40z" fill="#15181c"/>' +
        '<path d="M46 52h10v10H46zM64 52h10v10H64z" fill="#ffb347" opacity=".85"/>' +
        '<path d="M60 62v16M52 78h16" stroke="#1c2024" stroke-width="2.4"/>' +
        '<path d="M60 30v-16l8 4-8 4" fill="#8d2b2b" stroke="#5a1919" stroke-width="1.4"/>' +
        '<path d="M30 96c4-10 10-16 16-18M90 96c-4-10-10-16-16-18" stroke="#7d858f" stroke-width="6" stroke-linecap="round"/>' +
        '<path d="M14 70v58M10 128h12M14 118h8" stroke="#9aa0a8" stroke-width="3" stroke-linecap="round"/>' +
        close;
    }

    /* dragon (boss) */
    return '<svg viewBox="0 0 240 240" xmlns="http://www.w3.org/2000/svg">' + dragonInner() + '</svg>';
  }

  /* 고대 드래곤 — 3/4 측면 두상 (히어로 카드와 보스가 함께 사용) */
  function dragonInner() {
    return '<defs>' +
      '<linearGradient id="dSkin" x1=".1" y1="0" x2=".9" y2="1">' +
      '<stop offset="0" stop-color="#a9573c"/><stop offset=".45" stop-color="#6a2a1e"/><stop offset="1" stop-color="#2c100c"/></linearGradient>' +
      '<linearGradient id="dJaw" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#54221a"/><stop offset="1" stop-color="#1e0907"/></linearGradient>' +
      '<linearGradient id="dHorn" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#f4e2ba"/><stop offset=".55" stop-color="#c3a478"/><stop offset="1" stop-color="#6d5634"/></linearGradient>' +
      '<radialGradient id="dEye" cx=".5" cy=".5" r=".5">' +
      '<stop offset="0" stop-color="#fff6d4"/><stop offset=".35" stop-color="#ffc052"/><stop offset=".78" stop-color="#c05a0c"/><stop offset="1" stop-color="#7a2c00" stop-opacity="0"/></radialGradient>' +
      '<filter id="dGlow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="8"/></filter>' +
      '</defs>' +
      '<ellipse cx="128" cy="126" rx="96" ry="92" fill="#ff8a30" opacity=".08" filter="url(#dGlow)"/>' +
      /* 어깨 · 목 */
      '<path d="M80 240c-6-30 0-54 20-72 20 14 50 20 76 16 6 18 12 38 14 56z" fill="url(#dSkin)"/>' +
      '<path d="M80 240c-6-30 0-54 20-72 6 20 10 44 10 72z" fill="#7a3324" opacity=".5"/>' +
      '<g fill="#220c09" opacity=".5">' +
      '<path d="M94 202c18-8 44-6 64 0-12 10-50 10-64 0z"/>' +
      '<path d="M90 220c20-8 48-6 70 0-14 10-54 10-70 0z"/>' +
      '<path d="M88 236c20-8 48-6 72 0-14 9-56 9-72 0z"/>' +
      '</g>' +
      /* 등 날개 그림자 */
      '<path d="M104 158C84 132 54 116 20 118c22 12 36 32 42 56 6-14 12-22 20-24 4 12 10 22 18 28 2-14 4-24 8-30 6 8 10 16 12 26z" fill="#1e0a07" opacity=".92"/>' +
      '<path d="M100 158C84 140 62 130 40 130c16 14 26 30 30 48 6-10 14-16 22-16 2 10 6 18 12 22 0-12 2-20 6-26z" fill="#3c1710" opacity=".5"/>' +
      /* 머리 */
      '<path d="M88 138c-10-28 4-54 32-64 26-9 52-1 64 20l30 20c9 6 10 14 1 20l-22 8 3 10c3 14-8 26-28 30l-46 6c-22-2-38-18-34-50z" fill="url(#dSkin)" stroke="#250d09" stroke-width="2.4"/>' +
      /* 콧등 하이라이트 · 콧구멍 */
      '<path d="M186 96c14 8 26 16 34 22" stroke="#d89a6a" stroke-width="2" opacity=".35" fill="none"/>' +
      '<path d="M200 120c6-3 12-2 14 2-4 4-12 4-16 0z" fill="#190604"/>' +
      /* 볼 비늘 */
      '<g stroke="#2a0f0b" stroke-width="1.6" opacity=".55" fill="none">' +
      '<path d="M118 128c10 6 22 8 34 6"/><path d="M116 142c12 6 26 8 40 4"/><path d="M120 156c12 6 26 7 38 3"/>' +
      '</g>' +
      /* 눈두덩 · 눈 */
      '<path d="M142 98c12-10 34-10 46 2l-4 6c-12-8-26-8-38 0z" fill="#1e0907"/>' +
      '<ellipse cx="168" cy="108" rx="20" ry="13" fill="#ff9f2e" opacity=".45" filter="url(#dGlow)"/>' +
      '<path d="M150 108c8-9 26-9 34 0-8 9-26 9-34 0z" fill="url(#dEye)"/>' +
      '<path d="M166 99l3.4 9-3.4 9-3.4-9z" fill="#1a0503"/>' +
      /* 이마 뿔 · 뺨 뿔 */
      '<path d="M112 78C98 62 78 52 54 52c18 10 30 24 34 40z" fill="url(#dHorn)" opacity=".75"/>' +
      '<path d="M110 98C94 82 72 74 46 78c20 8 34 20 42 36z" fill="url(#dHorn)"/>' +
      '<path d="M104 92c-14-12-30-18-46-18 14 8 24 18 30 28z" fill="#c9b083" opacity=".4"/>' +
      '<path d="M97 152l-21 7 18 9z" fill="#5a241b"/>' +
      '<path d="M107 168l-19 11 20 5z" fill="#4a1c15"/>' +
      '<path d="M104 94C112 76 130 66 150 70" stroke="#e0a172" stroke-width="1.8" fill="none" opacity=".4"/>' +
      /* 입 · 아래턱 */
      '<path d="M138 168c24-2 48-10 68-22-2 18-14 32-34 38l-30 4z" fill="url(#dJaw)"/>' +
      '<path d="M150 166c20-2 40-8 56-18" stroke="#120403" stroke-width="2.4" fill="none"/>' +
      '<g fill="#f2e4c4">' +
      '<path d="M156 162l3 12 5-13z"/><path d="M170 159l3 12 5-14z"/><path d="M184 155l2 12 6-14z"/><path d="M198 149l1 12 7-16z"/>' +
      '<path d="M162 178l4-10 5 9z"/><path d="M178 174l4-10 5 8z"/><path d="M192 168l5-10 4 8z"/>' +
      '</g>' +
      '<path d="M196 172c6 4 8 10 6 16" stroke="#7a1a10" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
      /* 목덜미 가시 */
      '<g fill="#3a1410">' +
      '<path d="M104 112l-12-18 4 22z"/><path d="M96 132l-14-14 2 22z"/><path d="M94 156l-14-10 0 20z"/>' +
      '</g>';
  }

  function campfireSVG() {
    return '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">' +
      '<ellipse cx="60" cy="112" rx="40" ry="7" fill="#000" opacity=".45"/>' +
      '<ellipse cx="60" cy="84" rx="46" ry="30" fill="#ff9636" opacity=".16" filter="blur(6px)"/>' +
      '<path d="M30 96l60-12" stroke="#4a3320" stroke-width="10" stroke-linecap="round"/>' +
      '<path d="M34 84l56 14" stroke="#5c4027" stroke-width="9" stroke-linecap="round"/>' +
      '<path d="M60 26c7 16 20 20 20 38a20 20 0 0 1-40 0c0-10 7-14 10-22 0 8 4 11 7 10-2-12-1-18 3-26z" fill="#e8701f"/>' +
      '<path d="M60 42c4 10 12 13 12 24a12 12 0 0 1-24 0c0-7 4-9 6-14 0 5 2 7 4 6-1-7 0-11 2-16z" fill="#ffb43a"/>' +
      '<path d="M60 58c2 5 6 7 6 12a6 6 0 0 1-12 0c0-4 2-5 3-8 0 3 1 4 2 3 0-3 0-5 1-7z" fill="#ffe6ae"/>' +
      '<g fill="#ffcf6a"><circle cx="40" cy="46" r="2" opacity=".8"/><circle cx="82" cy="38" r="1.6" opacity=".7"/><circle cx="74" cy="60" r="1.3" opacity=".6"/></g>' +
      '</svg>';
  }

  function heroCardSVG() {
    return '<svg viewBox="0 0 300 430" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="고대 드래곤 타로 카드">' +
      '<defs>' +
      '<linearGradient id="hBg" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#2b1d15"/><stop offset=".55" stop-color="#18100e"/><stop offset="1" stop-color="#0b0706"/></linearGradient>' +
      '<radialGradient id="hGlow" cx=".5" cy=".62" r=".55">' +
      '<stop offset="0" stop-color="#e0a03c" stop-opacity=".30"/><stop offset=".6" stop-color="#7a3c18" stop-opacity=".14"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>' +
      '</defs>' +
      '<rect width="300" height="430" fill="url(#hBg)"/>' +
      '<rect width="300" height="430" fill="url(#hGlow)"/>' +
      '<g fill="#e8d5a8" opacity=".7">' +
      '<circle cx="42" cy="58" r="1.4"/><circle cx="78" cy="34" r="1"/><circle cx="256" cy="50" r="1.5"/>' +
      '<circle cx="226" cy="28" r=".9"/><circle cx="30" cy="150" r="1.1"/><circle cx="272" cy="172" r="1.2"/>' +
      '<circle cx="56" cy="330" r="1"/><circle cx="250" cy="348" r="1.3"/><circle cx="150" cy="24" r="1.1"/>' +
      '</g>' +
      '<circle cx="150" cy="112" r="46" fill="#e8d3a3" opacity=".07"/>' +
      '<circle cx="150" cy="112" r="34" fill="none" stroke="#c9a227" stroke-width="1" opacity=".45"/>' +
      '<path d="M150 80a32 32 0 1 0 0 64 26 26 0 1 1 0-64z" fill="#e8d3a3" opacity=".5"/>' +
      '<path d="M50 430V250a100 100 0 0 1 200 0v180" fill="none" stroke="#5c4524" stroke-width="2" opacity=".75"/>' +
      '<path d="M62 430V254a88 88 0 0 1 176 0v176" fill="none" stroke="#33210f" stroke-width="9" opacity=".8"/>' +
      '<circle cx="150" cy="244" r="96" fill="none" stroke="#8a6a2c" stroke-width=".8" opacity=".35"/>' +
      '<circle cx="150" cy="244" r="84" fill="none" stroke="#8a6a2c" stroke-width=".6" opacity=".25"/>' +
      '<g stroke="#c9a227" stroke-width="1.4" opacity=".5" fill="none">' +
      '<path d="M74 226l7-14 7 14M81 218v20"/><path d="M226 226l-7-14-7 14M219 218v20"/>' +
      '<path d="M76 330h14M83 323v14"/><path d="M224 330h-14M217 323v14"/>' +
      '</g>' +
      '<svg x="16" y="112" width="268" height="268" viewBox="0 0 240 240">' + dragonInner() + '</svg>' +
      '<text x="150" y="38" text-anchor="middle" font-family="Georgia,serif" font-size="13" fill="#c9a227" opacity=".95" letter-spacing="4">XIII</text>' +
      '<rect x="72" y="382" width="156" height="30" fill="#0b0706" opacity=".82"/>' +
      '<path d="M112 388h76" stroke="#6b4f2a" stroke-width="1"/>' +
      '<text x="150" y="407" text-anchor="middle" font-family="Georgia,serif" font-size="11" fill="#c9a227" opacity=".85" letter-spacing="6">DUNGEON</text>' +
      '</svg>';
  }

  /* =====================================================================
     2. 사운드
     ===================================================================== */
  var Snd = {
    ctx: null,
    on: true,
    ensure: function () {
      if (this.ctx) return this.ctx;
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = AC ? new AC() : null;
      } catch (e) { this.ctx = null; }
      return this.ctx;
    },
    blip: function (freq, dur, type, vol, to) {
      if (!this.on) return;
      var ctx = this.ensure();
      if (!ctx) return;
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
      try {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, ctx.currentTime);
        if (to) o.frequency.exponentialRampToValueAtTime(Math.max(40, to), ctx.currentTime + dur);
        g.gain.setValueAtTime(0.0001, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(vol || 0.09, ctx.currentTime + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
        o.connect(g); g.connect(ctx.destination);
        o.start(); o.stop(ctx.currentTime + dur + 0.03);
      } catch (e) {}
    },
    card: function (type) {
      if (type === 'attack') this.blip(300, 0.1, 'sawtooth', 0.05, 140);
      else if (type === 'defense') this.blip(420, 0.16, 'triangle', 0.06, 620);
      else this.blip(680, 0.18, 'sine', 0.05, 940);
    },
    hit: function () { this.blip(160, 0.13, 'square', 0.06, 70); },
    block: function () { this.blip(720, 0.1, 'triangle', 0.05, 980); },
    poison: function () { this.blip(340, 0.2, 'sine', 0.05, 220); },
    heal: function () { this.blip(520, 0.25, 'sine', 0.07, 880); },
    coin: function () { this.blip(980, 0.08, 'square', 0.05, 1320); },
    deny: function () { this.blip(150, 0.14, 'square', 0.05, 90); },
    turn: function () { this.blip(240, 0.12, 'triangle', 0.05, 200); },
    win: function () {
      var self = this;
      [523, 659, 784, 1046].forEach(function (f, i) {
        setTimeout(function () { self.blip(f, 0.24, 'triangle', 0.07); }, i * 110);
      });
    },
    lose: function () {
      var self = this;
      [392, 330, 262, 196].forEach(function (f, i) {
        setTimeout(function () { self.blip(f, 0.32, 'sine', 0.07); }, i * 150);
      });
    }
  };

  /* =====================================================================
     3. 저장
     ===================================================================== */
  function readSave() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      var s = JSON.parse(raw);
      if (!s || s.v !== 1) return;
      S.save.best = s.best | 0;
      S.save.wins = s.wins | 0;
      S.save.asc = s.asc | 0;
      S.save.muted = !!s.muted;
      S.save.run = s.run || null;
      Snd.on = !S.save.muted;
    } catch (e) {}
  }

  function writeSave() {
    try {
      var run = S.run && (S.run.phase !== 'dead' && S.run.phase !== 'victory') ? S.run : null;
      S.save.run = run;
      localStorage.setItem(LS_KEY, JSON.stringify({
        v: 1, best: S.save.best, wins: S.save.wins, asc: S.save.asc,
        muted: S.save.muted, run: run
      }));
    } catch (e) {}
  }

  /* =====================================================================
     4. 화면 전환
     ===================================================================== */
  function showScreen(name) {
    S.screen = name;
    ['home', 'map', 'battle'].forEach(function (n) {
      var el = $('screen-' + n);
      if (el) el.classList.toggle('is-on', n === name);
    });
  }

  function renderHome() {
    showScreen('home');
    var st = $('home-stats');
    if (st) {
      st.textContent = '최고 ' + (S.save.best || 0) + '층 · 보스 격파 ' + (S.save.wins || 0) + '회' +
        (S.save.asc ? ' · 승천 ' + S.save.asc + '단계' : '');
    }
    var cont = $('btn-continue');
    if (cont) cont.hidden = !(S.save.run && S.save.run.phase);
    var snd = $('btn-sound');
    if (snd) { snd.classList.toggle('is-off', !Snd.on); snd.textContent = Snd.on ? '♪' : '×'; }
  }

  function goHome() {
    S.home = true;
    S.modal = null;
    closePanel();
    renderHome();
    writeSave();
  }

  function startNewRun() {
    var seed = ((Date.now() & 0xffffffff) ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    S.run = C.newRun(seed, S.save.asc || 0);
    S.home = false;
    S.modal = null;
    Snd.turn();
    sync();
  }

  function continueRun() {
    if (!S.run) {
      if (!S.save.run) return;
      S.run = S.save.run;
      if (!S.run.stats) S.run.stats = { battles: 0, kills: 0, played: 0, dmg: 0, turns: 0 };
    }
    S.home = false;
    S.modal = null;
    sync();
  }

  /* =====================================================================
     5. 지도
     ===================================================================== */
  function mapRows() {
    var run = S.run;
    var out = [];
    var from = 1, to = C.T.floors;
    if (run.endless) { from = Math.max(1, run.floor - 2); to = run.floor + 4; }
    for (var f = from; f <= to; f++) {
      var types = f > C.T.floors ? (f % 10 === 0 ? ['boss'] : ['battle']) : (C.PLAN[f] || ['battle']);
      var main = types[0];
      var info = C.ROOM_INFO[main];
      var cls = f < run.floor ? 'done' : (f === run.floor ? 'now' : 'future');
      var tag = f < run.floor ? '완료' : (f === run.floor ? '지금' : '—');
      var nm = info.name;
      if (types.length > 1 && f === run.floor) nm = types.map(function (t) { return C.ROOM_INFO[t].name; }).join(' · ');
      out.push('<li class="map-row ' + cls + '">' +
        '<span class="map-num">' + f + '층</span>' +
        '<span class="map-ic">' + icon(info.art) + '</span>' +
        '<span class="map-name">' + nm + (f === C.T.floors ? ' — 고대 드래곤' : '') + '</span>' +
        '<span class="map-tag">' + tag + '</span></li>');
    }
    return out.join('');
  }

  function renderMap() {
    showScreen('map');
    var run = S.run;
    $('map-hp').textContent = run.hp + '/' + run.maxHp;
    $('map-hpbar').style.width = Math.max(0, Math.round(run.hp / run.maxHp * 100)) + '%';
    $('map-floor').textContent = run.floor + '층';
    $('map-gold').textContent = run.gold + ' G';
    $('map-list').innerHTML = mapRows();
    var now = $('map-list').querySelector('.now');
    if (now && now.scrollIntoView) {
      try { now.scrollIntoView({ block: 'center' }); } catch (e) {}
    }
    var box = $('room-choice');
    var html = '';
    (run.rooms || []).forEach(function (t) {
      var info = C.ROOM_INFO[t];
      html += '<button type="button" class="room-btn' + (t === 'boss' ? ' is-boss' : t === 'elite' ? ' is-elite' : '') +
        '" data-room="' + t + '"><span class="r-ic">' + icon(info.art) + '</span>' +
        '<span class="r-name">' + info.name + '</span><span class="r-sub">' + info.sub + '</span></button>';
    });
    box.innerHTML = html;
  }

  /* =====================================================================
     6. 전투
     ===================================================================== */
  function normalizeTarget() {
    var b = S.run.battle;
    if (!b) return;
    var cur = C.enemyByUid(b, b.target);
    if (!cur || cur.hp <= 0) {
      var alive = C.aliveEnemies(b);
      b.target = alive.length ? alive[0].uid : 0;
    }
  }

  function enemyHTML(e, idx) {
    var parts = C.intentParts(e.intent);
    var chips = parts.map(function (p) {
      var cls = 'it-' + (p.k === 'atk' ? 'atk' : p.k);
      var ic = p.k === 'atk' ? 'atk' : p.k;
      var label = p.k === 'atk' ? (p.hits ? p.v + '×' + p.hits : p.v) : p.v;
      return '<span class="it-chip ' + cls + '">' + icon(ic) + '<b>' + label + '</b></span>';
    }).join('');
    var stats = '';
    if (e.block > 0) stats += '<span class="estat s-block">' + icon('block') + e.block + '</span>';
    if (e.poison > 0) stats += '<span class="estat s-poison">' + icon('poison') + e.poison + '</span>';
    if (e.weak > 0) stats += '<span class="estat s-weak">' + icon('debuff') + e.weak + '</span>';
    if (e.vuln > 0) stats += '<span class="estat s-vuln">' + icon('debuff') + e.vuln + '</span>';
    if (e.strength > 0) stats += '<span class="estat">' + icon('buff') + e.strength + '</span>';
    var hpPct = Math.max(0, Math.round(e.hp / e.maxHp * 100));
    return '<div class="enemy size-' + e.size + (e.hp <= 0 ? ' is-dead' : '') + (e.uid === S.run.battle.target ? ' is-target' : '') +
      '" data-uid="' + e.uid + '" id="enemy-' + idx + '">' +
      '<div class="intent">' + chips + '</div>' +
      '<div class="enemy-art">' + monsterArt(e.art) + '</div>' +
      '<div class="enemy-hpbar"><i style="width:' + hpPct + '%"></i></div>' +
      '<div class="enemy-hptext">' + e.hp + ' / ' + e.maxHp + '</div>' +
      '<div class="enemy-name">' + e.name + '</div>' +
      '<div class="enemy-stats">' + stats + '</div></div>';
  }

  function cardHTML(id, opts) {
    opts = opts || {};
    var d = C.cardDef(id);
    if (!d) return '';
    var dim = opts.dim ? ' is-dim' : '';
    return '<button type="button" class="card t-' + d.type + dim + '" ' + (opts.attrs || '') +
      (opts.dim ? ' aria-disabled="true"' : '') + '>' +
      '<span class="cost">' + d.cost + '</span>' +
      (d.plus ? '<span class="up-mark">+</span>' : '') +
      '<span class="cname">' + d.name + '</span>' +
      '<span class="cart">' + icon(d.art) + '</span>' +
      '<span class="ctext">' + C.cardText(id) + '</span></button>';
  }

  function renderBattle() {
    showScreen('battle');
    var run = S.run, b = run.battle;
    if (!b) return;
    normalizeTarget();
    $('battle-hp').textContent = run.hp + '/' + run.maxHp;
    $('battle-hpbar').style.width = Math.max(0, Math.round(run.hp / run.maxHp * 100)) + '%';
    $('battle-floor').textContent = run.floor + '층';
    $('battle-gold').textContent = run.gold + ' G';

    $('enemies').innerHTML = b.enemies.map(enemyHTML).join('');

    var log = b.log.length ? b.log[b.log.length - 1] : '';
    $('battle-log').textContent = log;

    var orbs = '';
    for (var i = 0; i < run.maxEnergy; i++) orbs += '<span class="orb' + (i < b.energy ? ' on' : '') + '"></span>';
    $('energy').innerHTML = orbs;

    var st = '';
    if (b.block > 0) st += '<span class="estat s-block">' + icon('block') + b.block + '</span>';
    if (b.strength > 0) st += '<span class="estat">' + icon('buff') + b.strength + '</span>';
    if (b.weak > 0) st += '<span class="estat s-weak">' + icon('debuff') + '약화 ' + b.weak + '</span>';
    if (b.poison > 0) st += '<span class="estat s-poison">' + icon('poison') + b.poison + '</span>';
    $('statuses').innerHTML = st;
    $('pile-draw').textContent = '▤ ' + b.drawPile.length;
    $('pile-discard').textContent = '▥ ' + b.discard.length;

    $('hand').innerHTML = b.hand.map(function (c, idx) {
      var d = C.cardDef(c.id);
      return cardHTML(c.id, { dim: d.cost > b.energy, attrs: 'data-i="' + idx + '" id="card-' + idx + '"' });
    }).join('');

    var tgt = C.enemyByUid(b, b.target);
    $('target-hint').textContent = tgt ? '대상 ▸ ' + tgt.name + (b.enemies.length > 1 ? ' (적을 탭해 변경)' : '') : '';
    var end = $('btn-end');
    end.disabled = !!b.over;
    end.style.opacity = b.over ? '.5' : '1';
  }

  /* =====================================================================
     7. 오버레이 · 패널
     ===================================================================== */
  function openPanel(html, modal) {
    $('panel').innerHTML = html;
    $('overlay').hidden = false;
    S.modal = modal || 'phase';
  }
  function closePanel() {
    $('overlay').hidden = true;
    $('panel').innerHTML = '';
    S.modal = null;
  }

  function rewardPanel() {
    var run = S.run;
    var cards = (run.reward || []).map(function (id) {
      return cardHTML(id, { attrs: 'data-act="pick" data-id="' + id + '"' });
    }).join('');
    openPanel(
      '<div class="panel-head"><div class="panel-kicker">CARD REWARD</div>' +
      '<h3 class="panel-title">카드 보상</h3>' +
      '<p class="panel-sub">한 장을 골라 덱에 넣으세요 · +' + (run.battle ? run.battle.gold : 0) + ' 골드 획득</p></div>' +
      '<div class="reward-row">' + cards + '</div>' +
      '<div class="btn-row"><button type="button" class="btn btn-ghost" data-act="skip">건너뛰기</button></div>'
    );
  }

  function campfirePanel() {
    var run = S.run;
    var heal = Math.round(run.maxHp * C.T.campHeal * (C.hasRelic(run, 'lantern') ? 1.5 : 1));
    openPanel(
      '<div class="panel-head"><div class="panel-kicker">CAMPFIRE</div>' +
      '<h3 class="panel-title">모닥불</h3>' +
      '<p class="panel-sub">불꽃이 지글거린다. 잠시 쉬거나, 카드를 단련하자.</p></div>' +
      '<div class="camp-art">' + campfireSVG() + '</div>' +
      '<div class="camp-btns">' +
      '<button type="button" class="btn btn-primary" data-act="camp-heal">쉬어가기 · 체력 +' + heal + '</button>' +
      '<button type="button" class="btn" data-act="camp-up">카드 강화하기</button>' +
      '<button type="button" class="btn btn-ghost" data-act="camp-leave">그냥 떠나기</button>' +
      '</div>'
    );
  }

  function upgradePanel() {
    var run = S.run;
    var items = run.deck.map(function (id, i) {
      var d = C.cardDef(id);
      var cant = C.isPlus(id);
      return '<button type="button" class="deck-item t-' + d.type + '" data-act="upgrade" data-i="' + i + '"' +
        (cant ? ' disabled' : '') + '>' +
        '<span class="di-cost">' + d.cost + '</span>' +
        '<span class="di-name">' + d.name + '</span>' +
        '<span class="di-text">' + (cant ? '완료' : C.cardText(id + '+')) + '</span></button>';
    }).join('');
    openPanel(
      '<div class="panel-head"><div class="panel-kicker">UPGRADE</div>' +
      '<h3 class="panel-title">카드 강화</h3>' +
      '<p class="panel-sub">한 장을 골라 더 강하게 만듭니다.</p></div>' +
      '<div class="deck-grid">' + items + '</div>' +
      '<div class="btn-row"><button type="button" class="btn btn-ghost" data-act="campfire">돌아가기</button></div>'
    );
  }

  function relicButton(id, idx) {
    var r = C.RELICS[id];
    return '<button type="button" class="relic" data-act="relic" data-i="' + idx + '">' +
      '<span class="r-art">' + icon(r.art) + '</span>' +
      '<span><span class="r-name">' + r.name + '</span><span class="r-desc">' + r.desc + '</span></span></button>';
  }

  function treasurePanel() {
    var run = S.run;
    var list = (run.treasure || []).map(relicButton).join('');
    var extra = (40 + (run.treasureGold || 0));
    openPanel(
      '<div class="panel-head"><div class="panel-kicker">TREASURE</div>' +
      '<h3 class="panel-title">보물상자</h3>' +
      '<p class="panel-sub">유물 하나를 가질 수 있다. 유물은 이번 원정 내내 힘을 준다.</p></div>' +
      (list ? '<div class="relic-row">' + list + '</div>'
        : '<p class="panel-sub" style="text-align:center">남은 유물이 없다.</p>') +
      '<div class="btn-row"><button type="button" class="btn btn-ghost" data-act="treasure-gold">골드만 챙기기 +' + extra + '</button></div>'
    );
  }

  function victoryPanel() {
    var run = S.run;
    openPanel(
      '<div class="panel-head"><div class="panel-kicker">THE DRAGON FALLS</div></div>' +
      '<div class="result-big">승 리</div>' +
      '<p class="panel-sub" style="text-align:center">10층의 고대 드래곤이 쓰러졌다.<br>던전의 심연이 열린다.</p>' +
      '<div class="result-rows">' +
      '<div class="result-row"><span>도달 층</span><b>' + run.floor + '층</b></div>' +
      '<div class="result-row"><span>골드</span><b>' + run.gold + ' G</b></div>' +
      '<div class="result-row"><span>처치한 몬스터</span><b>' + run.stats.kills + '</b></div>' +
      '<div class="result-row"><span>사용한 카드</span><b>' + run.stats.played + '</b></div>' +
      '<div class="result-row"><span>승천</span><b>' + (run.asc + 1) + '단계 해금</b></div>' +
      '</div>' +
      '<div class="camp-btns">' +
      '<button type="button" class="btn btn-primary" data-act="abyss">무한 심연으로</button>' +
      '<button type="button" class="btn btn-ghost" data-act="home">홈으로</button>' +
      '</div>'
    );
  }

  function defeatPanel() {
    var run = S.run;
    openPanel(
      '<div class="panel-head"><div class="panel-kicker">THE DUNGEON CLAIMS YOU</div></div>' +
      '<div class="result-big is-dead">쓰러졌다</div>' +
      '<p class="panel-sub" style="text-align:center">' + run.floor + '층에서 원정이 끝났다.<br>카드를 바꾸면 더 깊이 갈 수 있다.</p>' +
      '<div class="result-rows">' +
      '<div class="result-row"><span>도달 층</span><b>' + run.floor + '층</b></div>' +
      '<div class="result-row"><span>골드</span><b>' + run.gold + ' G</b></div>' +
      '<div class="result-row"><span>처치한 몬스터</span><b>' + run.stats.kills + '</b></div>' +
      '<div class="result-row"><span>최고 기록</span><b>' + S.save.best + '층</b></div>' +
      '</div>' +
      '<div class="camp-btns">' +
      '<button type="button" class="btn btn-primary" data-act="restart">다시 도전</button>' +
      '<button type="button" class="btn btn-ghost" data-act="home">홈으로</button>' +
      '</div>'
    );
  }

  function helpPanel() {
    openPanel(
      '<div class="panel-head"><div class="panel-kicker">HOW TO PLAY</div>' +
      '<h3 class="panel-title">한 손 카드 던전</h3></div>' +
      '<ul class="help-list">' +
      '<li>몬스터 위의 <b>의도</b>를 먼저 보세요. ⚔ 공격 수치만큼 다음 턴에 피해가 옵니다.</li>' +
      '<li>아래 손패의 카드를 <b>탭하면 즉시 발동</b>. 숫자는 필요한 에너지입니다.</li>' +
      '<li>매 턴 에너지 <b>3</b>과 카드 <b>5장</b>을 받습니다. 남은 에너지는 사라져요.</li>' +
      '<li>방어도는 <b>다음 턴 시작</b>까지 피해를 막아 줍니다. 공격 예고를 보고 쌓으세요.</li>' +
      '<li>적 여럿이면 <b>적을 탭해 대상</b>을 바꿀 수 있습니다.</li>' +
      '<li>턴 종료를 누르면 적이 행동합니다. 처치하면 <b>카드 3장 중 1장</b>을 고릅니다.</li>' +
      '<li>10층 고대 드래곤을 잡으면 <b>승천</b>과 <b>무한 심연</b>이 열립니다.</li>' +
      '</ul>' +
      '<div class="help-legend">' +
      '<span class="legend-chip"><i style="background:#a83232"></i>공격 카드</span>' +
      '<span class="legend-chip"><i style="background:#3f6f9e"></i>방어 카드</span>' +
      '<span class="legend-chip"><i style="background:#7a55a8"></i>스킬 카드</span>' +
      '<span class="legend-chip">독 = 턴마다 체력 감소</span>' +
      '<span class="legend-chip">약화 = 주는 피해 −25%</span>' +
      '<span class="legend-chip">힘 = 공격마다 +피해</span>' +
      '</div>' +
      '<div class="btn-row"><button type="button" class="btn" data-act="close">알겠어요</button></div>',
      'help'
    );
  }

  function deckPanel() {
    var run = S.run || S.save.run;
    if (!run) return;
    var groups = { attack: '공격', defense: '방어', skill: '스킬' };
    var html = '<div class="panel-head"><div class="panel-kicker">DECK</div>' +
      '<h3 class="panel-title">덱 ' + run.deck.length + '장</h3>' +
      '<p class="panel-sub">' + run.hp + '/' + run.maxHp + ' 체력 · ' + run.gold + ' G</p></div>';
    ['attack', 'defense', 'skill'].forEach(function (t) {
      var ids = run.deck.filter(function (id) { return C.cardDef(id).type === t; });
      if (!ids.length) return;
      html += '<div class="panel-kicker" style="margin:8px 0 4px">' + groups[t] + ' · ' + ids.length + '</div><div class="deck-grid">';
      ids.forEach(function (id) {
        var d = C.cardDef(id);
        html += '<span class="deck-item t-' + d.type + '"><span class="di-cost">' + d.cost + '</span>' +
          '<span class="di-name">' + d.name + '</span><span class="di-text">' + C.cardText(id) + '</span></span>';
      });
      html += '</div>';
    });
    if (run.relics.length) {
      html += '<div class="panel-kicker" style="margin:8px 0 4px">유물 · ' + run.relics.length + '</div><div class="relic-row">';
      run.relics.forEach(function (id) {
        var r = C.RELICS[id];
        html += '<span class="relic"><span class="r-art">' + icon(r.art) + '</span>' +
          '<span><span class="r-name">' + r.name + '</span><span class="r-desc">' + r.desc + '</span></span></span>';
      });
      html += '</div>';
    }
    html += '<div class="btn-row"><button type="button" class="btn" data-act="close">닫기</button></div>';
    openPanel(html, 'deck');
  }

  function recordsPanel() {
    var hasRun = !!(S.run && S.run.phase !== 'dead' && S.run.phase !== 'victory');
    openPanel(
      '<div class="panel-head"><div class="panel-kicker">RECORDS</div>' +
      '<h3 class="panel-title">기록</h3>' +
      '<p class="panel-sub">이 기기에 저장된 원정 기록입니다.</p></div>' +
      '<div class="result-rows">' +
      '<div class="result-row"><span>최고 도달 층</span><b>' + (S.save.best || 0) + '층</b></div>' +
      '<div class="result-row"><span>보스 격파</span><b>' + (S.save.wins || 0) + '회</b></div>' +
      '<div class="result-row"><span>승천 단계</span><b>' + (S.save.asc || 0) + '</b></div>' +
      '<div class="result-row"><span>진행 중인 원정</span><b>' + (hasRun ? S.run.floor + '층' : '없음') + '</b></div>' +
      '</div>' +
      '<div class="btn-row">' +
      (hasRun ? '<button type="button" class="btn" data-act="deck">덱 보기</button>' : '') +
      '<button type="button" class="btn btn-ghost" data-act="close">닫기</button></div>',
      'records'
    );
  }

  function confirmPanel() {
    openPanel(
      '<div class="panel-head"><div class="panel-kicker">NEW EXPEDITION</div>' +
      '<h3 class="panel-title">새 원정</h3>' +
      '<p class="panel-sub">진행 중인 원정을 버리고 처음부터 시작합니다.</p></div>' +
      '<div class="result-rows">' +
      '<div class="result-row"><span>현재</span><b>' + (S.run ? S.run.floor + '층' : '기록 없음') + '</b></div>' +
      '<div class="result-row"><span>승천 단계</span><b>' + (S.save.asc || 0) + '</b></div>' +
      '</div>' +
      '<div class="btn-row"><button type="button" class="btn btn-ghost" data-act="close">돌아가기</button>' +
      '<button type="button" class="btn btn-primary" data-act="new">시작</button></div>',
      'confirm'
    );
  }

  /* =====================================================================
     8. 상태 동기화
     ===================================================================== */
  function sync(force) {
    if (!S.run || S.home) { renderHome(); writeSave(); return; }
    var run = S.run;
    var ph = run.phase;

    /* 기록 */
    if (ph === 'dead') {
      S.save.best = Math.max(S.save.best, run.floor);
    }
    if (ph === 'victory' && !run.counted) {
      run.counted = true;
      S.save.best = Math.max(S.save.best, run.floor);
      S.save.wins += 1;
      S.save.asc = Math.max(S.save.asc, run.asc + 1);
      Snd.win();
    }
    if (ph === 'dead' && !run.counted) { run.counted = true; Snd.lose(); }

    if (ph === 'battle') {
      if (!S.modal || force) { closePanel(); }
      renderBattle();
    } else {
      renderMap();
      if (!S.modal || force) closePanel();
      if (ph === 'reward') rewardPanel();
      else if (ph === 'campfire') campfirePanel();
      else if (ph === 'treasure') treasurePanel();
      else if (ph === 'victory') victoryPanel();
      else if (ph === 'dead') defeatPanel();
    }
    writeSave();
  }

  /* =====================================================================
     9. 연출
     ===================================================================== */
  function floatAt(el, text, cls) {
    if (!el) return;
    var app = $('app').getBoundingClientRect();
    var r = el.getBoundingClientRect();
    var d = document.createElement('div');
    d.className = 'floater' + (cls ? ' ' + cls : '');
    d.textContent = text;
    d.style.left = (r.left - app.left + r.width / 2) + 'px';
    d.style.top = (r.top - app.top + r.height * 0.35) + 'px';
    $('floaters').appendChild(d);
    setTimeout(function () { d.remove(); }, 1000);
  }

  function flash() {
    var f = document.createElement('div');
    f.className = 'hitflash';
    $('app').appendChild(f);
    setTimeout(function () { f.remove(); }, 450);
  }

  function snapshot() {
    var run = S.run, b = run && run.battle;
    if (!b) return null;
    return {
      hp: run.hp, block: b.block,
      hps: b.enemies.map(function (e) { return e.hp; }),
      eblock: b.enemies.map(function (e) { return e.block; })
    };
  }

  function showDiff(before) {
    var run = S.run, b = run && run.battle;
    if (!before || !b) return;
    if (run.hp < before.hp) { floatAt($('battle-hp'), '-' + (before.hp - run.hp), ''); flash(); Snd.hit(); }
    if (b.block > before.block) { floatAt($('energy'), '+' + (b.block - before.block) + ' 방어', 'is-block'); Snd.block(); }
    b.enemies.forEach(function (e, i) {
      if (before.hps[i] != null && e.hp < before.hps[i]) {
        floatAt($('enemy-' + i), '-' + (before.hps[i] - e.hp), '');
      }
      if (before.eblock[i] != null && e.block > before.eblock[i]) {
        floatAt($('enemy-' + i), '+' + (e.block - before.eblock[i]), 'is-block');
      }
    });
  }

  /* =====================================================================
     10. 입력
     ===================================================================== */
  function onHandClick(ev) {
    var el = ev.target.closest ? ev.target.closest('.card') : null;
    if (!el) return;
    var idx = parseInt(el.dataset.i, 10);
    var run = S.run, b = run && run.battle;
    if (!b || run.phase !== 'battle' || b.over) return;
    var card = b.hand[idx];
    if (!card) return;
    var def = C.cardDef(card.id);
    if (def.cost > b.energy) {
      el.classList.add('is-deny');
      Snd.deny();
      setTimeout(function () { el.classList.remove('is-deny'); }, 340);
      return;
    }
    var before = snapshot();
    el.classList.add('is-playing');
    Snd.card(def.type);
    setTimeout(function () {
      var res = C.playCard(run, idx, b.target);
      if (!res.ok) { renderBattle(); return; }
      renderBattle();
      showDiff(before);
      if (run.phase !== 'battle') {
        setTimeout(function () { sync(); }, 260);
      } else {
        writeSave();
      }
    }, 110);
  }

  function onEnemyClick(ev) {
    var el = ev.target.closest ? ev.target.closest('.enemy') : null;
    if (!el) return;
    var b = S.run && S.run.battle;
    if (!b) return;
    var uid = parseInt(el.dataset.uid, 10);
    var e = C.enemyByUid(b, uid);
    if (!e || e.hp <= 0) return;
    b.target = uid;
    renderBattle();
    Snd.blip(560, 0.06, 'triangle', 0.03);
  }

  function endTurn() {
    var run = S.run, b = run && run.battle;
    if (!b || run.phase !== 'battle' || b.over) return;
    var btn = $('btn-end');
    btn.disabled = true;
    Snd.turn();
    var before = snapshot();
    setTimeout(function () {
      C.endTurn(run);
      showDiff(before);
      if (run.phase === 'battle') {
        renderBattle();
        writeSave();
      } else {
        setTimeout(function () { sync(); }, 380);
      }
    }, 140);
  }

  /* 패널 · 지도 클릭 위임 */
  function bind() {
    $('btn-start').addEventListener('click', function () {
      Snd.ensure();
      if (S.run && S.run.phase !== 'dead' && S.run.phase !== 'victory') confirmPanel();
      else startNewRun();
    });
    $('btn-continue').addEventListener('click', function () { Snd.ensure(); continueRun(); });
    $('btn-help').addEventListener('click', helpPanel);
    $('btn-records').addEventListener('click', recordsPanel);
    $('btn-sound').addEventListener('click', function () {
      Snd.on = !Snd.on;
      S.save.muted = !Snd.on;
      $('btn-sound').classList.toggle('is-off', !Snd.on);
      $('btn-sound').textContent = Snd.on ? '♪' : '×';
      if (Snd.on) Snd.blip(760, 0.1, 'triangle', 0.06);
      writeSave();
    });

    $('btn-map-help').addEventListener('click', helpPanel);
    $('btn-map-home').addEventListener('click', goHome);
    $('btn-map-deck').addEventListener('click', deckPanel);
    $('btn-battle-help').addEventListener('click', helpPanel);

    $('room-choice').addEventListener('click', function (ev) {
      var el = ev.target.closest ? ev.target.closest('[data-room]') : null;
      if (!el) return;
      var t = el.dataset.room;
      Snd.ensure();
      Snd.turn();
      if (C.enterRoom(S.run, t)) sync();
    });

    $('hand').addEventListener('click', onHandClick);
    $('enemies').addEventListener('click', onEnemyClick);
    $('btn-end').addEventListener('click', endTurn);

    $('panel').addEventListener('click', function (ev) {
      var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
      if (!el) return;
      var act = el.dataset.act;
      var run = S.run;
      Snd.ensure();
      if (act === 'close') { closePanel(); if (!S.modal) sync(true); return; }
      if (act === 'help') { helpPanel(); return; }
      if (act === 'deck') { deckPanel(); return; }
      if (act === 'new') { startNewRun(); return; }
      if (act === 'home') { goHome(); return; }
      if (!run) return;

      if (act === 'pick') { C.pickReward(run, el.dataset.id); Snd.coin(); closePanel(); sync(); }
      else if (act === 'skip') { C.skipReward(run); closePanel(); sync(); }
      else if (act === 'camp-heal') { C.campHeal(run); Snd.heal(); closePanel(); sync(); }
      else if (act === 'camp-up') { upgradePanel(); }
      else if (act === 'campfire') { campfirePanel(); }
      else if (act === 'camp-leave') { C.campLeave(run); closePanel(); sync(); }
      else if (act === 'upgrade') {
        if (C.campUpgrade(run, parseInt(el.dataset.i, 10))) { Snd.blip(880, 0.2, 'triangle', 0.06, 1200); closePanel(); sync(); }
      }
      else if (act === 'relic') {
        if (C.takeRelic(run, parseInt(el.dataset.i, 10))) { Snd.coin(); closePanel(); sync(); }
      }
      else if (act === 'treasure-gold') { C.leaveTreasure(run); Snd.coin(); closePanel(); sync(); }
      else if (act === 'abyss') { C.enterAbyss(run); closePanel(); Snd.turn(); sync(); }
      else if (act === 'restart') { startNewRun(); }
    });

    document.addEventListener('pointerdown', function () { Snd.ensure(); }, { once: true });
  }

  /* =====================================================================
     11. 시작
     ===================================================================== */
  readSave();
  var heroFrame = $('hero-frame');
  if (heroFrame) heroFrame.insertAdjacentHTML('afterbegin', heroCardSVG());
  if (S.save.run && S.save.run.phase && S.save.run.phase !== 'dead' && S.save.run.phase !== 'victory') {
    S.run = S.save.run;
    if (!S.run.stats) S.run.stats = { battles: 0, kills: 0, played: 0, dmg: 0, turns: 0 };
  }
  bind();
  renderHome();

  /* =====================================================================
     12. 테스트 훅 (자동 검증용 · UI에는 영향 없음)
     ===================================================================== */
  window.CARD_DUNGEON_TEST = {
    start: function (seed, asc) {
      S.run = C.newRun(seed == null ? 12345 : seed, asc || 0);
      S.home = false;
      S.modal = null;
      closePanel();
      sync();
      return S.run;
    },
    startBattle: function (kind, floor) {
      if (!S.run) this.start(12345, 0);
      S.run.floor = floor || 1;
      S.run.phase = 'map';
      S.run.rooms = [kind];
      S.home = false;
      S.modal = null;
      C.enterRoom(S.run, kind);
      sync();
      return S.run.battle;
    },
    setRun: function (run) { S.run = run; S.home = false; S.modal = null; sync(); },
    run: function () { return S.run; },
    state: function () {
      var r = S.run;
      if (!r) return null;
      var b = r.battle;
      return {
        phase: r.phase, floor: r.floor, hp: r.hp, maxHp: r.maxHp, gold: r.gold,
        deck: r.deck.slice(), relics: r.relics.slice(), rooms: (r.rooms || []).slice(),
        endless: r.endless, asc: r.asc,
        battle: b ? {
          turn: b.turn, energy: b.energy, block: b.block, strength: b.strength,
          weak: b.weak, poison: b.poison, over: b.over, won: b.won, gold: b.gold,
          hand: b.hand.map(function (c) { return c.id; }),
          drawPile: b.drawPile.slice(), discard: b.discard.slice(),
          enemies: b.enemies.map(function (e) {
            return { uid: e.uid, name: e.name, hp: e.hp, maxHp: e.maxHp, block: e.block,
              poison: e.poison, weak: e.weak, vuln: e.vuln, intent: e.intent, art: e.art };
          })
        } : null
      };
    },
    play: function (i, uid) {
      var before = snapshot();
      var res = C.playCard(S.run, i, uid);
      if (S.run.phase === 'battle') renderBattle(); else sync();
      showDiff(before);
      return res;
    },
    endTurn: function (force) {
      var before = snapshot();
      C.endTurn(S.run);
      if (S.run.phase === 'battle') renderBattle(); else sync();
      showDiff(before);
      return true;
    },
    enter: function (type) {
      var ok = C.enterRoom(S.run, type);
      sync();
      return ok;
    },
    screen: function () { return S.screen; },
    panelOpen: function () { return !$('overlay').hidden; },
    panelText: function () { return $('panel').innerText || ''; },
    cardRects: function () {
      var out = [];
      document.querySelectorAll('#hand .card').forEach(function (el) {
        var r = el.getBoundingClientRect();
        out.push({ x: r.x, y: r.y, w: r.width, h: r.height, id: el.id });
      });
      return out;
    },
    enemyRects: function () {
      var out = [];
      document.querySelectorAll('.enemy').forEach(function (el) {
        var r = el.getBoundingClientRect();
        out.push({ x: r.x, y: r.y, w: r.width, h: r.height, uid: el.dataset.uid });
      });
      return out;
    },
    win: function () {
      if (S.run && S.run.battle) C.winBattle(S.run, S.run.battle);
      sync();
      return S.run.phase;
    },
    room: function (type, floor) {
      if (!S.run) this.start(12345, 0);
      S.run.floor = floor || 3;
      S.run.phase = 'map';
      S.run.rooms = [type];
      S.home = false;
      S.modal = null;
      C.enterRoom(S.run, type);
      sync();
      return S.run.phase;
    },
    forceWin: function () {
      var b = S.run.battle;
      b.enemies.forEach(function (e) { e.hp = 0; });
      b.over = true;
      return true;
    }
  };
})();
