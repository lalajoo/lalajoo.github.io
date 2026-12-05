/* =========================================================================
   한 손 카드 던전 · ONE-HAND CARD DUNGEON — 일러스트 (SVG)
   모든 그림은 코드로 그린다. 외부 이미지·폰트 없음.
   ========================================================================= */
(function (global) {
  'use strict';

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
    turn: '<path d="M4 12a8 8 0 1 1 3 6.2"/><path d="M4 6v6h6"/>',
    /* 추가 카드 · 유물 · 방 */
    orb: '<circle cx="12" cy="12" r="7"/><path d="M12 5v14M5 12h14"/><circle cx="12" cy="12" r="2.4" fill="currentColor"/>',
    bolt: '<path d="M13 2 5 14h5l-1 8 8-12h-5z"/>',
    flame: '<path d="M12 2c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-5 3-7 0 3 2 4 3 4-1-3 0-6 0-8z"/><path d="M12 20v1"/>',
    bash: '<path d="M12 3l8 4v6c0 4.4-3.4 7.7-8 9-4.6-1.3-8-4.6-8-9V7z"/><path d="M8 12h8M12 8v8"/>',
    backstab: '<path d="M19 3 9 13l2 2L21 5l-1-2z"/><path d="M8 14 4 21l7-4"/><path d="M15 3h6v6"/>',
    thorn: '<path d="M12 2v20M4 6l16 12M20 6 4 18"/><path d="M8 4l2 4M16 4l-2 4M8 20l2-4M16 20l-2-4"/>',
    potion: '<path d="M9 3h6M10 3v6L5 18a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3L14 9V3"/><path d="M7 15h10"/>',
    coin: '<circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.5 10h5M9.5 14h5"/>',
    crack: '<path d="M12 2 9 9l5 2-3 4 4 1-3 6"/><path d="M4 6l3 2M20 6l-3 2M4 18l3-2M20 18l-3-2"/>',
    meteor: '<circle cx="16" cy="16" r="6"/><path d="M14 12 4 2M18 14l8-8M12 17 3 26"/><path d="M4 4l2 2M2 8l2 1"/>',
    scythe: '<path d="M4 20 18 4"/><path d="M18 4c-4-2-9 0-12 5 5-2 9-1 12 2z"/><path d="M3 17l3 3"/>',
    shadow: '<path d="M12 3c-4 4-7 8-7 12a7 7 0 0 0 14 0c0-4-3-8-7-12z"/>',
    star: '<path d="M12 2l3 7 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/>',
    emblem: '<path d="M12 2 20 5v6c0 5-3.6 9-8 11-4.4-2-8-6-8-11V5z"/><path d="M8 11l3 3 5-5"/>',
    ember: '<path d="M12 3c2 3 5 4 5 8a5 5 0 0 1-10 0c0-2 1-3 2-5 0 2 1 3 2 3 0-2 0-4 1-6z"/>',
    totem: '<path d="M8 3h8v6l2 4-3 2v6H9v-6L6 13l2-4z"/><path d="M10 8h4"/>',
    crown: '<path d="M4 18 3 7l6 4 3-6 3 6 6-4-1 11z"/><path d="M4 21h16"/>',
    map: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
    shop: '<path d="M3 9h18v11H3z"/><path d="M3 9l3-5h12l3 5"/><path d="M9 20v-6h6v6"/><path d="M7 9c0 2 5 2 5 0 0 2 5 2 5 0"/>',
    event: '<path d="M12 3 3 8v8l9 5 9-5V8z"/><path d="M12 8v5"/><circle cx="12" cy="16.5" r=".9" fill="currentColor"/>',
    level: '<path d="M12 2 15 9l7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15" r="1.4" fill="currentColor"/>'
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

  /* ---------------------------------------------------------------- 새 몬스터 */
  function newMonster(kind) {
    var open = '<svg viewBox="0 0 120 130" xmlns="http://www.w3.org/2000/svg">';
    var close = '</svg>';
    var shadow = '<ellipse cx="60" cy="118" rx="34" ry="7" fill="#000" opacity="0.4"/>';

    if (kind === 'spider') {
      return open + shadow +
        '<g stroke="#3a2233" stroke-width="4" stroke-linecap="round" fill="none">' +
        '<path d="M52 84 30 66 18 74M52 92 26 88 16 100M54 100 32 108 26 120M58 104 44 118"/>' +
        '<path d="M68 84 90 66 102 74M68 92 94 88 104 100M66 100 88 108 94 120M62 104 76 118"/>' +
        '</g>' +
        '<ellipse cx="60" cy="88" rx="26" ry="24" fill="#4b2b45" stroke="#241221" stroke-width="2"/>' +
        '<path d="M60 64c8 0 14 4 16 10-6-2-10-1-16 2-6-3-10-4-16-2 2-6 8-10 16-10z" fill="#6a3d60"/>' +
        '<circle cx="49" cy="82" r="5" fill="#e85b4a"/><circle cx="71" cy="82" r="5" fill="#e85b4a"/>' +
        '<circle cx="49" cy="82" r="2" fill="#ffe9d6"/><circle cx="71" cy="82" r="2" fill="#ffe9d6"/>' +
        '<path d="M48 100l-4 8M56 102l-2 8M64 102l2 8M72 100l4 8" stroke="#efe3cc" stroke-width="2.6" stroke-linecap="round"/>' +
        '<path d="M50 40 60 66 70 40 60 48z" fill="#6a3d60" opacity=".8"/>' +
        '<path d="M60 88c17 0 30 8 30 18s-13 14-30 14-30-4-30-14 13-18 30-18z" fill="none" stroke="#8d5c80" stroke-width="1.4" opacity=".5"/>' +
        close;
    }

    if (kind === 'wolf') {
      return open + '<defs><linearGradient id="g-wf" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#8d8b86"/><stop offset=".55" stop-color="#5b5a57"/><stop offset="1" stop-color="#2f2e2c"/>' +
        '</linearGradient></defs>' + shadow +
        '<path d="M30 58 26 24l22 16 24-2 22-14-2 34z" fill="#3c3b39" stroke="#1d1c1b" stroke-width="2"/>' +
        '<path d="M38 46 34 34l10 8zM82 46l4-12-10 8z" fill="#6f6d68"/>' +
        '<path d="M62 44c20 0 34 14 34 32 0 12-6 22-16 26l-2 12H48l-2-12c-10-4-16-14-16-26 0-18 12-32 32-32z" fill="url(#g-wf)" stroke="#1d1c1b" stroke-width="2"/>' +
        '<path d="M46 72c4-3 10-3 13 1-4 2-9 2-13-1zM78 72c-4-3-10-3-13 1 4 2 9 2 13-1z" fill="#f0c35c"/>' +
        '<ellipse cx="52" cy="73" rx="2.6" ry="3.4" fill="#131211"/><ellipse cx="72" cy="73" rx="2.6" ry="3.4" fill="#131211"/>' +
        '<path d="M61 80l-5 7h10z" fill="#232120"/>' +
        '<path d="M52 94c5 4 12 4 17 0-3 8-7 12-9 12s-6-4-8-12z" fill="#1a1918"/>' +
        '<path d="M53 94l3 8 3-8zM69 94l-3 8-3-8z" fill="#f4efe2"/>' +
        '<path d="M41 60l-8 6M81 60l8 6" stroke="#8d8b86" stroke-width="3" stroke-linecap="round"/>' +
        close;
    }

    if (kind === 'ogre') {
      return open + '<defs><radialGradient id="g-og" cx=".36" cy=".26" r=".85">' +
        '<stop offset="0" stop-color="#b3c47a"/><stop offset=".55" stop-color="#7d8f4c"/><stop offset="1" stop-color="#4a5530"/>' +
        '</radialGradient></defs>' + shadow +
        '<path d="M26 118c-4-22 4-38 18-46l-6-16 16 8 16-4 16 4 14-8-4 18c12 10 16 26 12 44z" fill="#5f7038" stroke="#303a1e" stroke-width="2"/>' +
        '<path d="M44 66c0-24 12-38 26-38s24 14 24 34c0 20-10 34-24 34S44 86 44 66z" fill="url(#g-og)" stroke="#303a1e" stroke-width="2"/>' +
        '<path d="M44 52c6-10 14-14 26-14s20 4 26 14c-8-2-16-3-26-3s-18 1-26 3z" fill="#3d2a18" opacity=".8"/>' +
        '<circle cx="53" cy="64" r="4" fill="#f0d97a"/><circle cx="79" cy="64" r="4" fill="#f0d97a"/>' +
        '<circle cx="53" cy="64" r="1.6" fill="#241b0e"/><circle cx="79" cy="64" r="1.6" fill="#241b0e"/>' +
        '<path d="M60 74v9l-7 4h14z" fill="#4a5530"/>' +
        '<path d="M48 90c8 5 22 5 30 0-4 8-10 12-15 12s-11-4-15-12z" fill="#2b1a10"/>' +
        '<path d="M45 92l5 9 4-9zM81 92l-5 9-4-9z" fill="#efe8d2"/>' +
        '<path d="M28 76c-8 8-10 20-6 30l10-4zM98 76c8 8 10 20 6 30l-10-4z" fill="#6d7c43" stroke="#303a1e" stroke-width="2"/>' +
        '<path d="M96 40l6-22 10 4-6 24-8 20z" fill="#6b4a2a" stroke="#33200f" stroke-width="2"/>' +
        '<path d="M86 30c12-8 26-6 32 4" stroke="#4a3320" stroke-width="3" fill="none"/>' +
        close;
    }

    if (kind === 'cultist') {
      return open + shadow +
        '<path d="M60 20c16 0 28 14 30 34l6 62H24l6-62c2-20 14-34 30-34z" fill="#4a2c3d" stroke="#24131f" stroke-width="2"/>' +
        '<path d="M60 26c11 0 19 10 21 26-6-4-13-6-21-6s-15 2-21 6c2-16 10-26 21-26z" fill="#2b1624"/>' +
        '<path d="M42 62c4-8 10-12 18-12s14 4 18 12c-5 6-10 9-18 9s-13-3-18-9z" fill="#181018"/>' +
        '<circle cx="53" cy="62" r="3" fill="#ff6a4a"/><circle cx="67" cy="62" r="3" fill="#ff6a4a"/>' +
        '<path d="M60 74v14" stroke="#8e5b75" stroke-width="1.6"/>' +
        '<path d="M34 96h52M40 104h40" stroke="#8e5b75" stroke-width="1.4" opacity=".6"/>' +
        '<path d="M92 20v96" stroke="#4a3320" stroke-width="4"/>' +
        '<circle cx="92" cy="18" r="7" fill="#ff8a3c" opacity=".9"/>' +
        '<path d="M92 11c-4-6-2-9 0-11 2 2 4 5 0 11z" fill="#ffcf6a"/>' +
        '<path d="M60 108v10M52 118h16" stroke="#24131f" stroke-width="3"/>' +
        close;
    }

    if (kind === 'lich') {
      return open + '<defs><radialGradient id="g-li" cx=".5" cy=".4" r=".6">' +
        '<stop offset="0" stop-color="#8ff2d6" stop-opacity=".8"/><stop offset="1" stop-color="#3a8f7d" stop-opacity="0"/>' +
        '</radialGradient></defs>' +
        '<ellipse cx="60" cy="58" rx="52" ry="48" fill="url(#g-li)" opacity=".45"/>' +
        '<path d="M40 128c0-30 8-48 20-54 12 6 20 24 20 54z" fill="#2f2a3c" stroke="#181420" stroke-width="2"/>' +
        '<path d="M60 22c18 0 30 13 30 31 0 11-4 19-9 25v14c0 8-9 12-21 12s-21-4-21-12V78c-5-6-9-14-9-25 0-18 12-31 30-31z" fill="#ded3b4" stroke="#5a4f3a" stroke-width="2"/>' +
        '<ellipse cx="49" cy="52" rx="7" ry="8" fill="#191420"/><ellipse cx="71" cy="52" rx="7" ry="8" fill="#191420"/>' +
        '<circle cx="49" cy="52" r="3" fill="#66ffd2"/><circle cx="71" cy="52" r="3" fill="#66ffd2"/>' +
        '<path d="M60 60l-4 10h8z" fill="#4b4333"/>' +
        '<path d="M48 82c8-3 16-3 24 0" stroke="#5a4f3a" stroke-width="2" fill="none"/>' +
        '<path d="M50 82v7M56 82v7M60 82v8M64 82v7M70 82v7" stroke="#5a4f3a" stroke-width="1.6"/>' +
        '<path d="M38 26 44 6l8 12 8-16 8 16 8-12 6 20z" fill="#b9932f" stroke="#6b5215" stroke-width="1.6"/>' +
        '<circle cx="60" cy="20" r="3" fill="#8ff2d6"/>' +
        '<path d="M94 52v70M94 46l4 6-4 6-4-6z" stroke="#6b4a2a" stroke-width="3" fill="#8ff2d6"/>' +
        '<circle cx="94" cy="44" r="6" fill="#8ff2d6" opacity=".9"/>' +
        close;
    }

    return null;
  }

  var origMonster = monsterArt;
  monsterArt = function (kind) {
    var extra = newMonster(kind);
    return extra || origMonster(kind);
  };

  global.ART = {
    icon: icon,
    monster: monsterArt,
    dragon: dragonInner,
    campfire: campfireSVG,
    heroCard: heroCardSVG
  };
})(typeof window !== 'undefined' ? window : globalThis);
