/* ============================================================================
   플래시 메모리 듀오 · FLASH MEMORY DUO — 화면 · 입력 · 사운드 · 저장
   규칙은 core.js, 여기서는 그리기와 손맛만 담당한다.
   ========================================================================== */
(function () {
  'use strict';

  var C = window.FLASH_CORE;
  var T = C.TUNING;
  var BRAND = '청솔제이';

  /* ---------------- 카드 그림 (SVG) ---------------- */
  var ART = {
    apple: { tint: '#ffe4e0', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 19c-2-6-8-7-12-4" stroke="#8a5f3a" stroke-width="3.2" fill="none" stroke-linecap="round"/><path d="M34 19c4-7 11-5 13-1-5 3-10 3-13 1z" fill="#7cc47a"/><path d="M32 19c9 0 16 8.5 16 19.5S41 54 32 54 16 49.5 16 38.5 23 19 32 19z" fill="#e05a4f"/><path d="M26 24c-4 3-6 7-6 11" stroke="#f59284" stroke-width="3" fill="none" stroke-linecap="round"/></svg>' },
    orange: { tint: '#ffeed6', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="36" r="17" fill="#f7a93c"/><path d="M32 18c1-5 6-8 11-7-2 5-6 8-11 7z" fill="#7cc47a"/><circle cx="26" cy="30" r="1.9" fill="#ffd79a"/><circle cx="37" cy="33" r="1.7" fill="#ffd79a"/><circle cx="30" cy="43" r="1.6" fill="#ffd79a"/></svg>' },
    grape: { tint: '#f1e7fa', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="#9a6ad0"><circle cx="32" cy="20" r="6"/><circle cx="24" cy="27" r="6"/><circle cx="40" cy="27" r="6"/><circle cx="19" cy="35" r="6"/><circle cx="32" cy="34" r="6"/><circle cx="45" cy="35" r="6"/><circle cx="25" cy="42" r="6"/><circle cx="39" cy="42" r="6"/><circle cx="32" cy="49" r="6"/></g><g fill="#c4a4e6"><circle cx="30" cy="18" r="1.8"/><circle cx="22" cy="25" r="1.7"/><circle cx="38" cy="25" r="1.6"/></g><path d="M32 15c1-5 5-8 10-8-1 5-5 8-10 8z" fill="#7cc47a"/></svg>' },
    watermelon: { tint: '#e6f6e0', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M7 25a25 25 0 0 0 50 0z" fill="#4f9d3f"/><path d="M11 25a21 21 0 0 0 42 0z" fill="#f7f2df"/><path d="M13.5 25a18.5 18.5 0 0 0 37 0z" fill="#e8564d"/><circle cx="24" cy="32" r="1.7" fill="#4a3527"/><circle cx="32" cy="37" r="1.7" fill="#4a3527"/><circle cx="40" cy="32" r="1.7" fill="#4a3527"/><circle cx="32" cy="29" r="1.5" fill="#4a3527"/></svg>' },
    strawberry: { tint: '#ffe4e8', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 18c10 0 16 6 16 13 0 10-10 20-16 24-6-4-16-14-16-24 0-7 6-13 16-13z" fill="#e8455a"/><path d="M22 20l-4-7 9 4 5-5 5 5 9-4-4 7z" fill="#6db85c"/><g fill="#ffe9a8"><circle cx="26" cy="30" r="1.3"/><circle cx="34" cy="28" r="1.3"/><circle cx="40" cy="33" r="1.3"/><circle cx="30" cy="38" r="1.3"/><circle cx="37" cy="42" r="1.3"/><circle cx="24" cy="42" r="1.2"/></g></svg>' },
    lemon: { tint: '#fdf6cf', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-16 32 34)"><ellipse cx="32" cy="34" rx="18" ry="13" fill="#f5d33f"/><path d="M14 34c-3-1-5-1-7 1 3 1 5 1 7 0zM50 34c3-1 5-1 7 1-3 1-5 1-7 0z" fill="#e0bb2c"/><path d="M22 28c3-2 7-3 10-3" stroke="#ffe98a" stroke-width="3" fill="none" stroke-linecap="round"/></g></svg>' },
    cherry: { tint: '#ffe3e6', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M30 16c0 8-6 12-10 20M34 16c4 6 6 12 8 18" stroke="#6db85c" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="M30 14c6-4 12-3 16 1-6 2-12 2-16-1z" fill="#7cc47a"/><circle cx="21" cy="42" r="10" fill="#d93a4a"/><circle cx="43" cy="42" r="10" fill="#e8455a"/><circle cx="18" cy="39" r="2.6" fill="#ff9aa4" opacity=".8"/><circle cx="40" cy="39" r="2.4" fill="#ff9aa4" opacity=".8"/></svg>' },
    cat: { tint: '#f4eee6', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M17 26 14 12l13 7zM47 26l3-14-13 7z" fill="#cfc4b6"/><circle cx="32" cy="35" r="16" fill="#e2d8c9"/><path d="M24 31c1-2 4-2 5 0M40 31c-1-2-4-2-5 0" stroke="#4a3527" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M32 39l-2.6 2.4 2.6 2 2.6-2z" fill="#e8735a"/><path d="M8 36h8M8 42h8M56 36h-8M56 42h-8" stroke="#c9bda9" stroke-width="1.8" stroke-linecap="round"/></svg>' },
    bear: { tint: '#f6e9d6', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="18" cy="21" r="7.5" fill="#b98a5a"/><circle cx="46" cy="21" r="7.5" fill="#b98a5a"/><circle cx="32" cy="36" r="16" fill="#c89a6c"/><ellipse cx="32" cy="43" rx="8.5" ry="6.5" fill="#f2e0c5"/><circle cx="32" cy="39.5" r="3" fill="#4a3527"/><path d="M25 31c1-2 4-2 5 0M40 31c-1-2-4-2-5 0" stroke="#4a3527" stroke-width="2.3" fill="none" stroke-linecap="round"/><path d="M32 45v3M32 48c-2 1-3 0-3-1M32 48c2 1 3 0 3-1" stroke="#8a5f3a" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>' },
    rabbit: { tint: '#faf1ea', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="24" cy="20" rx="5" ry="13" fill="#f2e8dc"/><ellipse cx="24" cy="20" rx="2.2" ry="8.5" fill="#f7c9c0"/><ellipse cx="40" cy="20" rx="5" ry="13" fill="#f2e8dc"/><ellipse cx="40" cy="20" rx="2.2" ry="8.5" fill="#f7c9c0"/><circle cx="32" cy="38" r="15" fill="#fdf6ec"/><circle cx="26" cy="36" r="2" fill="#4a3527"/><circle cx="38" cy="36" r="2" fill="#4a3527"/><path d="M32 41l-2 1.8 2 1.6 2-1.6z" fill="#f0907f"/><path d="M32 44v3M32 47c-2 1-3 0-3-1M32 47c2 1 3 0 3-1" stroke="#c9b6a4" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>' },
    panda: { tint: '#f2f2ee', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="17" cy="21" r="7.5" fill="#3f3630"/><circle cx="47" cy="21" r="7.5" fill="#3f3630"/><circle cx="32" cy="36" r="16" fill="#fffdf6"/><ellipse cx="25" cy="34" rx="5" ry="6" fill="#3f3630" transform="rotate(-16 25 34)"/><ellipse cx="39" cy="34" rx="5" ry="6" fill="#3f3630" transform="rotate(16 39 34)"/><circle cx="25" cy="34" r="1.9" fill="#fff"/><circle cx="39" cy="34" r="1.9" fill="#fff"/><ellipse cx="32" cy="42" rx="5" ry="3.6" fill="#3f3630"/><path d="M32 45v2.5" stroke="#3f3630" stroke-width="1.8" stroke-linecap="round"/></svg>' },
    fox: { tint: '#ffeadb', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M15 27 12 12l14 8zM49 27l3-15-14 8z" fill="#e8733c"/><path d="M33 18c4 0 5 2 6 4-3 1-6 0-6-4zM31 18c-4 0-5 2-6 4 3 1 6 0 6-4z" fill="#fff2e6"/><path d="M32 18c11 0 18 9 18 18 0 10-8 17-18 17S14 46 14 36c0-9 7-18 18-18z" fill="#f0913c"/><ellipse cx="32" cy="43" rx="9" ry="7" fill="#fff6ec"/><circle cx="32" cy="40" r="2.6" fill="#4a3527"/><circle cx="25" cy="33" r="2.1" fill="#4a3527"/><circle cx="39" cy="33" r="2.1" fill="#4a3527"/></svg>' },
    frog: { tint: '#e8f7de', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="22" cy="23" r="7.5" fill="#8ccf6b"/><circle cx="42" cy="23" r="7.5" fill="#8ccf6b"/><circle cx="22" cy="23" r="3.8" fill="#fff"/><circle cx="42" cy="23" r="3.8" fill="#fff"/><circle cx="22" cy="23" r="1.9" fill="#3f3630"/><circle cx="42" cy="23" r="1.9" fill="#3f3630"/><circle cx="32" cy="38" r="16" fill="#8ccf6b"/><path d="M23 38q9 9 18 0" stroke="#3f3630" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="26" cy="34" r="1.6" fill="#6cb34f"/><circle cx="38" cy="34" r="1.6" fill="#6cb34f"/></svg>' },
    penguin: { tint: '#eaf2f7', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="34" rx="16" ry="18" fill="#414c5c"/><ellipse cx="32" cy="39" rx="10" ry="12.5" fill="#fffdf6"/><path d="M27 26h10l-5 6z" fill="#f2b544"/><circle cx="26" cy="28" r="1.9" fill="#fff"/><circle cx="38" cy="28" r="1.9" fill="#fff"/><path d="M22 50l-4 5h8zM42 50l4 5h-8z" fill="#f2b544"/></svg>' },
    rocket: { tint: '#e8f1fb', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 7c7 6 10 14 10 22v11H22V29C22 21 25 13 32 7z" fill="#fffdf6" stroke="#c89a68" stroke-width="2"/><path d="M32 7c4 4 7 9 8 14H24c1-5 4-10 8-14z" fill="#e8735a"/><circle cx="32" cy="29" r="5.2" fill="#bfe3f2" stroke="#7fb9d6" stroke-width="1.5"/><path d="M22 31l-9 11 9 2zM42 31l9 11-9 2z" fill="#e8735a"/><path d="M28 42h8l-4 13z" fill="#f2b544"/><path d="M30 58h4l-2 4z" fill="#f7a37a"/></svg>' },
    star: { tint: '#fdf3ce', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 8l7.6 15.2 16.8 2.4-12.2 11.8 2.9 16.7L32 46l-15.1 8.1 2.9-16.7L7.6 25.6l16.8-2.4z" fill="#f2b544" stroke="#e0a028" stroke-width="1.6"/><path d="M32 15l4.4 8.8 9.7 1.4-7 6.8 1.6 9.6L32 37.2l-8.7 4.4 1.6-9.6-7-6.8 9.7-1.4z" fill="#ffd970" opacity=".65"/></svg>' },
    planet: { tint: '#e2f2f7', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="33" r="14.5" fill="#5ab7c7"/><circle cx="26" cy="28" r="3.6" fill="#8fd7e2" opacity=".85"/><circle cx="37" cy="36" r="2.6" fill="#8fd7e2" opacity=".7"/><circle cx="30" cy="40" r="2" fill="#8fd7e2" opacity=".7"/><ellipse cx="32" cy="33" rx="24" ry="6.8" fill="none" stroke="#f2b544" stroke-width="3.4" transform="rotate(-18 32 33)"/></svg>' },
    moon: { tint: '#fdf6da', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M40 9a24 24 0 1 0 14 42A26 26 0 0 1 40 9z" fill="#f7d98a"/><circle cx="26" cy="26" r="3.4" fill="#efc96a"/><circle cx="22" cy="40" r="2.4" fill="#efc96a"/><path d="M46 12l1.8 4.2L52 18l-4.2 1.8L46 24l-1.8-4.2L40 18l4.2-1.8z" fill="#fff3bb"/></svg>' },
    ufo: { tint: '#e6f1fa', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M16 38c0-9 7-16 16-16s16 7 16 16z" fill="#bfe3f2" stroke="#8fb8d8" stroke-width="2"/><ellipse cx="32" cy="39" rx="23" ry="7.5" fill="#8fb8d8"/><ellipse cx="32" cy="37" rx="23" ry="6" fill="#a8cbe3"/><g fill="#f2b544"><circle cx="20" cy="39" r="2.2"/><circle cx="32" cy="41" r="2.2"/><circle cx="44" cy="39" r="2.2"/></g><path d="M20 47l-4 9M44 47l4 9" stroke="#bfe3f2" stroke-width="3" stroke-linecap="round" opacity=".8"/></svg>' },
    comet: { tint: '#ffeadf', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M36 32 10 52M38 24 14 34M42 38 22 58" stroke="#f2b544" stroke-width="3.4" stroke-linecap="round" opacity=".8"/><circle cx="42" cy="24" r="11" fill="#f7a37a"/><circle cx="38" cy="20" r="3.4" fill="#ffd0b8" opacity=".85"/></svg>' },
    icecream: { tint: '#ffe9f1', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M21 31h22L33 57h-2z" fill="#e0b072"/><path d="M24 35h16M26 41h12M28 47h8" stroke="#c99a5e" stroke-width="1.8"/><circle cx="32" cy="24" r="11" fill="#f7a3b8"/><circle cx="24" cy="30" r="8" fill="#fff0d6"/><circle cx="40" cy="30" r="8" fill="#bfe3c9"/><circle cx="32" cy="14" r="3.4" fill="#e8455a"/><circle cx="30" cy="20" r="1.6" fill="#fff" opacity=".9"/></svg>' },
    donut: { tint: '#ffeedd', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="33" r="19" fill="#e0a86a"/><path d="M32 14a19 19 0 0 1 0 38 19 19 0 0 1 0-38zm0 5c-4 0-6 3-6 5s2 4 6 4 6 2 6 4-2 5-6 5c-4 0-6 3-6 5s3 5 6 5a14 14 0 0 0 0-28z" fill="#f7a3b8"/><circle cx="32" cy="33" r="7" fill="#fffdf6"/><g stroke-width="2.4" stroke-linecap="round"><path d="M22 27l4-2" stroke="#7cc7a3"/><path d="M40 26l4 2" stroke="#f2b544"/><path d="M26 43l4 1" stroke="#8fb8d8"/><path d="M39 43l3-2" stroke="#e8735a"/></g></svg>' },
    cake: { tint: '#fff0e6', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 30l15 22H17z" fill="#f7d9a8"/><path d="M20 32h24v-4H20z" fill="#f7a3b8"/><path d="M18 26c0-5 6-8 14-8s14 3 14 8v4H18z" fill="#fff6e6"/><path d="M20 20c1-4 6-7 12-7s11 3 12 7z" fill="#f7a3b8"/><circle cx="32" cy="12" r="3.6" fill="#e8455a"/><circle cx="23" cy="30" r="1.6" fill="#f2b544"/><circle cx="41" cy="30" r="1.6" fill="#f2b544"/></svg>' },
    cookie: { tint: '#f8ecd9', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="33" r="19" fill="#e0b072"/><g fill="#8a5f3a"><circle cx="25" cy="26" r="3"/><circle cx="38" cy="24" r="2.6"/><circle cx="42" cy="36" r="3"/><circle cx="28" cy="40" r="2.8"/><circle cx="34" cy="32" r="2.2"/><circle cx="21" cy="35" r="2"/></g><path d="M20 22c4-5 9-7 14-7" stroke="#f0cf9f" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>' },
    cupcake: { tint: '#ffeaf2', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M20 34h24l-4 20H24z" fill="#f7a3b8"/><path d="M26 34v20M32 34v20M38 34v20" stroke="#e888a3" stroke-width="1.6"/><path d="M17 34h30c0-6-4-9-8-9 1-5-3-9-7-9s-8 4-7 9c-4 0-8 3-8 9z" fill="#fff6e6"/><path d="M24 26c2-3 6-4 8-4s6 1 8 4" stroke="#f7d9a8" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="32" cy="11" r="3.4" fill="#e8455a"/></svg>' },
    macaron: { tint: '#f6ecf7', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M12 26c0-6 9-10 20-10s20 4 20 10c0 3-2 5-5 5H17c-3 0-5-2-5-5z" fill="#c9a3d8"/><rect x="12" y="30" width="40" height="7" rx="3.5" fill="#fff0d6"/><path d="M12 37c0 6 9 10 20 10s20-4 20-10c0-3-2-5-5-5H17c-3 0-5 2-5 5z" fill="#c9a3d8"/><path d="M18 44c0 4 6 7 14 7s14-3 14-7" fill="#b58ac7"/></svg>' },
    tree: { tint: '#e7f5df', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="28" y="38" width="8" height="18" rx="3" fill="#a5713f"/><circle cx="32" cy="24" r="13" fill="#7cc47a"/><circle cx="22" cy="32" r="9" fill="#8ccf6b"/><circle cx="42" cy="32" r="9" fill="#6cb85c"/><circle cx="32" cy="36" r="10" fill="#8ccf6b"/><circle cx="27" cy="20" r="3" fill="#a8de96"/></svg>' },
    flower: { tint: '#ffeaf3', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 34v20M32 44c-5-2-8-6-8-10M32 48c5-1 8-5 8-9" stroke="#6cb85c" stroke-width="3" fill="none" stroke-linecap="round"/><g fill="#f7a3b8"><circle cx="32" cy="18" r="7"/><circle cx="45" cy="27" r="7"/><circle cx="40" cy="41" r="7"/><circle cx="24" cy="41" r="7"/><circle cx="19" cy="27" r="7"/></g><circle cx="32" cy="31" r="7" fill="#f2b544"/><circle cx="30" cy="29" r="1.7" fill="#fff3bb"/></svg>' },
    mushroom: { tint: '#ffe9e4', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M26 32h12v16c0 4-3 6-6 6s-6-2-6-6z" fill="#f2e0c5"/><path d="M32 8c13 0 22 9 22 19 0 3-2 5-5 5H15c-3 0-5-2-5-5C10 17 19 8 32 8z" fill="#e05a4f"/><g fill="#fff6e6"><circle cx="23" cy="22" r="4"/><circle cx="39" cy="19" r="3.2"/><circle cx="30" cy="27" r="2.6"/><circle cx="45" cy="27" r="2.2"/></g><circle cx="32" cy="36" r="1.8" fill="#d9c3a4"/></svg>' },
    rainbow: { tint: '#e8f3fb', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke-width="6" stroke-linecap="round"><path d="M10 44a22 22 0 0 1 44 0" stroke="#e8735a"/><path d="M16 44a16 16 0 0 1 32 0" stroke="#f2b544"/><path d="M22 44a10 10 0 0 1 20 0" stroke="#8ccf6b"/><path d="M28 44a4 4 0 0 1 8 0" stroke="#7cb9e0"/></g><circle cx="12" cy="50" r="4" fill="#dff0e4"/><circle cx="52" cy="50" r="4" fill="#dff0e4"/><circle cx="20" cy="56" r="3" fill="#dff0e4"/><circle cx="44" cy="56" r="3" fill="#dff0e4"/></svg>' },
    cloud: { tint: '#e9f4fb', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M18 44a9 9 0 0 1-1-18 12 12 0 0 1 22-4 10 10 0 0 1 9 22z" fill="#fffdf6" stroke="#bfe3f2" stroke-width="2.4"/><circle cx="24" cy="34" r="2" fill="#8fb8d8"/><circle cx="34" cy="34" r="2" fill="#8fb8d8"/><path d="M26 39q4 4 8 0" stroke="#8fb8d8" stroke-width="2" fill="none" stroke-linecap="round"/></svg>' },
    leaf: { tint: '#e8f5df', svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M48 12C30 12 16 22 16 38c0 6 4 12 10 12 16 0 24-16 22-38z" fill="#7cc47a"/><path d="M44 16C36 26 30 36 24 48" stroke="#4f9d3f" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M36 24c4-1 7-1 10 0M30 34c4-1 6 0 8 1M27 42c3 0 5 1 6 2" stroke="#5aa544" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>' }
  };

  var BACK_ART = '<svg viewBox="0 0 64 64" aria-hidden="true">' +
    '<rect x="9" y="17" width="21" height="31" rx="5" fill="#fffdf6" stroke="#9a6c42" stroke-width="2" transform="rotate(-11 19 32)"/>' +
    '<rect x="33" y="17" width="21" height="31" rx="5" fill="#fffdf6" stroke="#9a6c42" stroke-width="2" transform="rotate(11 44 32)"/>' +
    '<path d="M38 25l2.4 5 5.5.8-4 3.9.9 5.5-4.8-2.6-4.8 2.6.9-5.5-4.1-3.9 5.6-.8z" fill="#f2b544"/></svg>';

  /* ---------------- 사운드 (Web Audio) ---------------- */
  var Sfx = {
    ctx: null, master: null, muted: false, ready: false,
    ensure: function () {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) {} }
        return this.ctx;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.42;
        this.master.connect(this.ctx.destination);
      } catch (e) { this.ctx = null; return null; }
      return this.ctx;
    },
    tone: function (freq, dur, type, vol, delay, slideTo) {
      if (this.muted) return;
      var ctx = this.ensure();
      if (!ctx) return;
      var t0 = ctx.currentTime + (delay || 0);
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.18, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(this.master);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    },
    noise: function (dur, vol, freq, delay) {
      if (this.muted) return;
      var ctx = this.ensure();
      if (!ctx) return;
      var t0 = ctx.currentTime + (delay || 0);
      var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = ctx.createBufferSource(); src.buffer = buf;
      var bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
      bp.frequency.value = freq || 1800; bp.Q.value = 0.9;
      var g = ctx.createGain(); g.gain.value = vol || 0.16;
      src.connect(bp); bp.connect(g); g.connect(this.master);
      src.start(t0);
    },
    flip: function () { this.noise(0.1, 0.16, 2200); this.tone(520, 0.06, 'triangle', 0.07); },
    pick: function () { this.tone(660, 0.07, 'triangle', 0.08); this.noise(0.06, 0.08, 2600); },
    match: function (combo) {
      var base = 660 * Math.pow(1.045, Math.min(combo, 12));
      this.tone(base, 0.1, 'sine', 0.16);
      this.tone(base * 1.5, 0.14, 'sine', 0.13, 0.07);
      if (combo >= T.feverAt) this.tone(base * 2, 0.16, 'triangle', 0.09, 0.13);
    },
    gold: function () {
      this.tone(880, 0.1, 'triangle', 0.15);
      this.tone(1174, 0.1, 'triangle', 0.14, 0.08);
      this.tone(1568, 0.2, 'sine', 0.13, 0.16);
    },
    miss: function () { this.tone(190, 0.12, 'square', 0.09, 0, 120); this.noise(0.09, 0.1, 700); },
    shuffle: function () { this.noise(0.16, 0.13, 1500); this.tone(420, 0.09, 'square', 0.05, 0.02, 300); },
    hint: function () { this.noise(0.18, 0.1, 900); this.tone(1320, 0.12, 'sine', 0.1, 0.04); },
    start: function () { this.tone(523, 0.1, 'triangle', 0.12); this.tone(784, 0.14, 'triangle', 0.12, 0.09); },
    tick: function () { this.tone(880, 0.05, 'square', 0.05); },
    low: function () { this.tone(300, 0.08, 'square', 0.06); },
    roundClear: function () {
      this.tone(659, 0.09, 'triangle', 0.13);
      this.tone(880, 0.09, 'triangle', 0.13, 0.07);
      this.tone(1109, 0.16, 'triangle', 0.12, 0.14);
    },
    fanfare: function () {
      var seq = [523, 659, 784, 1046];
      for (var i = 0; i < seq.length; i++) this.tone(seq[i], 0.22, 'triangle', 0.14, i * 0.1);
      this.tone(1568, 0.4, 'sine', 0.1, 0.42);
    },
    fail: function () { this.tone(392, 0.2, 'sine', 0.12); this.tone(262, 0.32, 'sine', 0.12, 0.16); },
    tap: function () { this.tone(520, 0.05, 'triangle', 0.06); }
  };

  /* ---------------- DOM ---------------- */
  function $(id) { return document.getElementById(id); }
  var el = {
    screenHome: $('screen-home'), screenSelect: $('screen-select'), screenPlay: $('screen-play'),
    grid: $('grid'), boardFrame: $('board-frame'), boardInner: $('board-inner'), boardSlot: $('board-slot'),
    popLayer: $('pop-layer'), flashPill: $('flash-pill'), flashNum: $('flash-num'), flashLabel: $('flash-label'),
    hudStage: $('hud-stage'), hudPairs: $('hud-pairs'), hudTimer: $('hud-timer'), hudScore: $('hud-score'),
    comboBadge: $('combo-badge'), comboMult: $('combo-mult'), feverFlag: $('fever-flag'),
    hintBtn: $('btn-hint'), hintCount: $('hint-count'),
    boardTip: $('board-tip'), overlay: $('overlay'), panel: $('panel'),
    btnStage: $('btn-stage'), btnStageLabel: $('btn-stage-label'), btnStageNote: $('btn-stage-note'),
    homeAttackBest: $('home-attack-best'), homeBest: $('home-best'), homeHints: $('home-hints'),
    homeScore: $('home-score'), homeCombo: $('home-combo'),
    selectGrid: $('select-grid'), selectProgress: $('select-progress'), selectHints: $('select-hints')
  };

  var save = loadSave();
  var run = null;
  var screen = 'home';
  var paused = false;
  var overlayOpen = false;
  var settled = false;
  var lastTs = 0;
  var hudCache = {};
  var lastPhaseSeen = '';
  var lowWarned = false;
  var panelOpenedAt = 0;
  var panelGuardUntil = 0;

  function nowMs() {
    return (window.performance && window.performance.now) ? window.performance.now() : Date.now();
  }

  /* ---------------- 저장 ---------------- */
  function loadSave() {
    try {
      var raw = localStorage.getItem(T.saveKey);
      return C.normalizeSave(raw ? JSON.parse(raw) : null);
    } catch (e) { return C.newSave(); }
  }
  function persist() {
    try { localStorage.setItem(T.saveKey, JSON.stringify(save)); } catch (e) {}
  }
  function applyMute() {
    Sfx.muted = !!save.muted;
    var ic = save.muted ? '🔇' : '🔊';
    Array.prototype.forEach.call(document.querySelectorAll('[data-sound-icon]'), function (n) {
      n.textContent = ic;
    });
  }
  function toggleMute() {
    save.muted = !save.muted;
    persist(); applyMute();
    if (!save.muted) Sfx.tap();
  }

  /* ---------------- 화면 ---------------- */
  function showScreen(name) {
    screen = name;
    el.screenHome.classList.toggle('is-active', name === 'home');
    el.screenSelect.classList.toggle('is-active', name === 'select');
    el.screenPlay.classList.toggle('is-active', name === 'play');
    if (name === 'home') renderHome();
    if (name === 'select') renderSelect();
    if (name === 'play') requestAnimationFrame(positionGrid);
  }

  function fmt(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function renderHome() {
    var next = save.stage;
    var allClear = save.bestStage >= T.stageCount;
    el.btnStageLabel.textContent = save.bestStage >= 1 ? (allClear ? '다시 도전' : '이어서 하기') : '시작하기';
    el.btnStageNote.textContent = 'STAGE ' + next;
    el.homeAttackBest.textContent = '최고 ' + fmt(save.attackBest);
    el.homeBest.textContent = save.bestStage ? ('최고 STAGE ' + save.bestStage) : '아직 기록 없음';
    el.homeHints.textContent = save.hints;
    el.homeScore.textContent = fmt(save.bestScore);
    el.homeCombo.textContent = save.bestCombo;
    el.selectHints.textContent = save.hints;
  }

  function renderSelect() {
    var frag = document.createDocumentFragment();
    for (var n = 1; n <= T.stageCount; n++) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'stage-card';
      var locked = n > save.bestStage + 1;
      if (locked) b.classList.add('locked');
      if (n === save.stage) b.classList.add('current');
      if (save.scores[String(n)]) b.classList.add('done');
      b.disabled = locked;
      b.dataset.stage = String(n);
      var cfg = C.stageConfig(n);
      b.innerHTML = '<span class="num">' + n + '</span>' +
        '<span class="st">' + (save.scores[String(n)] ? fmt(save.scores[String(n)]) : cfg.cols + '×' + cfg.rows) + '</span>' +
        (locked ? '<span class="lock" aria-hidden="true">🔒</span>' : '');
      frag.appendChild(b);
    }
    el.selectGrid.innerHTML = '';
    el.selectGrid.appendChild(frag);
    el.selectProgress.textContent = save.bestStage + ' / ' + T.stageCount;
    el.selectHints.textContent = save.hints;
  }

  /* ---------------- 시작 / 재시작 ---------------- */
  function newSeed() {
    return ((Date.now() & 0x7fffffff) ^ (Math.floor(Math.random() * 0x7fffffff))) >>> 0 || 7;
  }

  function startStage(n) {
    n = Math.max(1, Math.min(T.stageCount, n || 1));
    run = C.newRun({ mode: 'stage', stage: n, seed: newSeed(), hintsLeft: save.hints });
    beginRun();
  }

  function startAttack() {
    run = C.newRun({ mode: 'attack', seed: newSeed(), hintsLeft: save.hints });
    beginRun();
  }

  function beginRun() {
    paused = false; settled = false; lowWarned = false;
    overlayOpen = false; el.overlay.hidden = true;
    lastPhaseSeen = run.phase;
    buildBoard();
    updateHud(true);
    showScreen('play');
    Sfx.start();
  }

  function restartRun() {
    if (!run) { showScreen('home'); return; }
    if (run.mode === 'attack') startAttack(); else startStage(run.stage);
    closePanel();
  }

  function quitToHome() {
    run = null; paused = false;
    closePanel();
    showScreen('home');
  }

  /* ---------------- 보드 ---------------- */
  function buildBoard() {
    if (!run) return;
    var frag = document.createDocumentFragment();
    var rev = revealing();
    for (var pos = 0; pos < run.order.length; pos++) {
      var card = run.cards[run.order[pos]];
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'card';
      b.dataset.pos = String(pos);
      b.setAttribute('aria-label', '카드 ' + (pos + 1));
      var inner = document.createElement('span'); inner.className = 'card-inner';
      var back = document.createElement('span'); back.className = 'face face-back'; back.innerHTML = BACK_ART;
      var front = document.createElement('span'); front.className = 'face face-front';
      var art = ART[card.sym] || { tint: '#ffeccd', svg: '' };
      front.style.setProperty('--tint', art.tint);
      front.innerHTML = art.svg;
      inner.appendChild(back); inner.appendChild(front);
      b.appendChild(inner);
      if (card.golden) b.classList.add('golden');
      if (card.state === 1 || card.state === 2 || rev) b.classList.add('up');
      if (card.state === 2) b.classList.add('matched');
      frag.appendChild(b);
    }
    el.grid.innerHTML = '';
    el.grid.appendChild(frag);
    el.grid.style.setProperty('--cols', String(run.cols));
    syncBoard();
    positionGrid();
  }

  function revealing() {
    return !!run && (run.phase === 'flash' || run.phase === 'peek');
  }

  function syncBoard() {
    if (!run) return;
    var kids = el.grid.children;
    var rev = revealing();
    for (var pos = 0; pos < kids.length; pos++) {
      var node = kids[pos];
      var card = run.cards[run.order[pos]];
      node.classList.toggle('up', card.state === 1 || card.state === 2 || rev);
      node.classList.toggle('matched', card.state === 2);
      node.classList.toggle('golden', !!card.golden);
      node.classList.toggle('wrong', run.phase === 'reveal' && run.picked.indexOf(pos) >= 0);
      node.classList.toggle('picked', card.state === 1 && run.phase === 'play');
    }
  }

  function positionGrid() {
    if (!run) return;
    var slot = el.boardSlot.getBoundingClientRect();
    var pad = 18;
    var tipH = (el.boardTip.offsetHeight || 16) + 6;
    var availW = Math.min(slot.width, 620) - pad - 2;
    var availH = slot.height - tipH - pad - 2;
    if (availW < 24 || availH < 24) return;
    var cols = run.cols, rows = run.rows;
    var gap = cols >= 4 ? 7 : 10;
    var cell = Math.min((availW - gap * (cols - 1)) / cols, (availH - gap * (rows - 1)) / rows);
    cell = Math.floor(Math.min(cell, 122));
    cell = Math.max(cell, 22);
    var gw = cell * cols + gap * (cols - 1);
    var gh = cell * rows + gap * (rows - 1);
    el.grid.style.setProperty('--cell', cell + 'px');
    el.grid.style.setProperty('--gap', gap + 'px');
    el.grid.style.width = gw + 'px';
    el.grid.style.height = gh + 'px';
    el.boardFrame.style.width = (gw + pad) + 'px';
    el.boardFrame.style.height = (gh + pad) + 'px';
  }

  function popText(text, cardEl, cls) {
    var fr = el.boardFrame.getBoundingClientRect();
    var cx = fr.width / 2, cy = fr.height / 2;
    if (cardEl) {
      var r = cardEl.getBoundingClientRect();
      cx = r.left - fr.left + r.width / 2;
      cy = r.top - fr.top + r.height / 2;
    }
    var d = document.createElement('div');
    d.className = 'pop' + (cls ? ' ' + cls : '');
    d.textContent = text;
    d.style.left = cx + 'px';
    d.style.top = cy + 'px';
    el.popLayer.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 950);
  }

  function cardAt(pos) {
    return el.grid.children[pos] || null;
  }

  /* ---------------- HUD ---------------- */
  function updateHud(force) {
    if (!run) return;
    var attack = run.mode === 'attack';
    var stageTxt = attack ? ('ROUND ' + run.round) : ('STAGE ' + run.stage);
    var pairTxt = attack ? ('클리어 ' + run.clears + '판') : ('남은 짝 ' + Math.max(0, run.pairsLeft));
    if (force || hudCache.stage !== stageTxt) { el.hudStage.textContent = stageTxt; hudCache.stage = stageTxt; }
    if (force || hudCache.pairs !== pairTxt) { el.hudPairs.textContent = pairTxt; hudCache.pairs = pairTxt; }

    var timerTxt;
    if (!run.timed) timerTxt = '∞';
    else timerTxt = Math.max(0, Math.ceil(run.time)) + '초';
    if (force || hudCache.timer !== timerTxt) {
      el.hudTimer.textContent = timerTxt;
      hudCache.timer = timerTxt;
      var low = run.timed && run.time <= 10 && !run.done;
      el.hudTimer.classList.toggle('low', low);
    }

    var scoreTxt = fmt(run.score);
    if (force || hudCache.score !== scoreTxt) { el.hudScore.textContent = scoreTxt; hudCache.score = scoreTxt; }

    var comboTxt = '콤보 ' + run.combo;
    if (force || hudCache.combo !== comboTxt) {
      el.comboBadge.textContent = comboTxt;
      el.comboBadge.classList.toggle('on', run.combo >= 2);
      hudCache.combo = comboTxt;
    }
    var multTxt = '×' + C.multOf(Math.max(1, run.combo)).toFixed(2);
    if (force || hudCache.mult !== multTxt) {
      el.comboMult.textContent = multTxt;
      el.comboMult.style.color = run.combo >= T.feverAt ? '#c9543d' : '';
      hudCache.mult = multTxt;
    }
    el.screenPlay.classList.toggle('fever', !!run.fever);
    el.screenPlay.classList.toggle('flashing', run.phase === 'flash' || run.phase === 'peek');

    var hintTxt = String(run.hintsLeft);
    if (force || hudCache.hint !== hintTxt) {
      el.hintCount.textContent = hintTxt;
      el.hintCount.classList.toggle('zero', run.hintsLeft <= 0);
      hudCache.hint = hintTxt;
      el.hintBtn.disabled = run.hintsLeft <= 0;
    }
    var dockable = run.phase === 'play';
    el.hintBtn.disabled = run.hintsLeft <= 0 || !dockable;

    /* 플래시 카운트다운 */
    if (run.phase === 'flash') {
      el.flashPill.hidden = false;
      el.flashPill.classList.remove('peek');
      var num = Math.max(1, Math.min(3, Math.ceil(run.flashLeft)));
      if (el.flashNum.textContent !== String(num)) el.flashNum.textContent = String(num);
      el.flashLabel.textContent = run.round > 1 ? 'ROUND ' + run.round + ' 외워두세요!' : '외워두세요!';
    } else if (run.phase === 'peek') {
      el.flashPill.hidden = false;
      el.flashPill.classList.add('peek');
      if (el.flashNum.textContent !== '👀') el.flashNum.textContent = '👀';
      el.flashLabel.textContent = '미리보기 ' + Math.max(1, Math.ceil(run.peekLeft)) + '초';
    } else {
      el.flashPill.hidden = true;
    }

    var tip = '';
    if (run.phase === 'flash') tip = '잠깐! 카드 위치를 외워두세요';
    else if (run.phase === 'peek') tip = '미리보기 중…';
    else if (run.phase === 'reveal') tip = '다른 그림이에요! 콤보 초기화';
    else if (run.phase === 'play') tip = run.mode === 'attack' ? '시간 안에 최대한 많이 맞혀요!' : '같은 그림 두 장을 탭!';
    else if (run.phase === 'done') tip = run.clear ? '클리어!' : '시간 초과!';
    if (hudCache.tip !== tip) { el.boardTip.textContent = tip; hudCache.tip = tip; }
  }

  /* ---------------- 게임 루프 ---------------- */
  function loop(ts) {
    requestAnimationFrame(loop);
    if (!lastTs) lastTs = ts;
    var dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (dt < 0) dt = 0;
    if (dt > 0.25) dt = 0.25;
    if (!run || paused || overlayOpen) return;
    if (run.done) return;
    var before = run.phase;
    C.step(run, dt);
    afterTick(before);
  }
  requestAnimationFrame(loop);

  function afterTick(before) {
    if (!run) return;
    if (before !== run.phase) {
      if (before === 'flash' && run.phase === 'play') {
        syncBoard();
        Sfx.start();
      } else if (before === 'peek' && run.phase === 'play') {
        syncBoard();
      } else if (before === 'reveal' && run.phase === 'play') {
        syncBoard();
      }
    }
    /* 시간 경고음 */
    if (run.timed && run.phase === 'play' && !run.done) {
      if (run.time <= 10 && !lowWarned) { lowWarned = true; Sfx.low(); }
      if (run.time > 10) lowWarned = false;
    }
    if (run.done && !settled) {
      if (run.clear) showStageClear();
      else showFail();
    }
    updateHud();
  }

  /* ---------------- 입력 ---------------- */
  function onCard(pos) {
    if (!run || paused) return;
    var res = C.tap(run, pos);
    handleResult(res, pos);
  }

  function handleResult(res, pos) {
    if (!run) return;
    if (res === 'pick') {
      Sfx.pick();
      syncBoard();
      updateHud();
      return;
    }
    if (res === 'match' || res === 'match+shuffle') {
      var card = cardAt(pos);
      Sfx.match(run.combo);
      if (run.fever) { Sfx.gold(); }
      popText('+' + fmt(run.lastGain), card, run.combo >= T.feverAt ? 'gold' : '');
      if (run.combo >= 2) popText('콤보 ×' + run.combo, card, 'combo');
      if (card) {
        card.classList.add('card-pop');
        setTimeout(function () { card.classList.remove('card-pop'); }, 380);
      }
      if (run.gotGold && card && run.cards[run.order[pos]].golden) {
        popText('황금 카드 +' + T.goldTime + '초', card, 'gold');
      }
      syncBoard();
      if (res === 'match+shuffle') {
        Sfx.shuffle();
        shakeGrid();
        buildBoard();
        popText('자리 바뀜!', null, 'combo');
      }
      updateHud();
      return;
    }
    if (res === 'miss') {
      Sfx.miss();
      syncBoard();
      updateHud();
      return;
    }
    if (res === 'round') {
      Sfx.roundClear();
      popText('+' + fmt(run.lastBonus) + ' 보너스', null, 'gold');
      buildBoard();
      updateHud(true);
      el.boardTip.textContent = 'ROUND ' + run.round + ' 시작!';
      return;
    }
    if (res === 'clear') {
      Sfx.fanfare();
      syncBoard();
      updateHud();
      showStageClear();
      return;
    }
  }

  function shakeGrid() {
    el.boardFrame.classList.add('shuffling');
    setTimeout(function () { el.boardFrame.classList.remove('shuffling'); }, 520);
  }

  function useHintNow() {
    if (!run || paused) return;
    var res = C.useHint(run);
    if (res === 'peek') {
      Sfx.hint();
      C.spendHint(save);
      persist();
      syncBoard();
      updateHud(true);
    } else if (res === 'none') {
      popText('힌트 없음', null, 'combo');
    }
  }

  el.grid.addEventListener('pointerdown', function (ev) {
    var node = ev.target && ev.target.closest ? ev.target.closest('.card') : null;
    if (!node) return;
    ev.preventDefault();
    Sfx.ensure();
    onCard(parseInt(node.dataset.pos, 10));
  });
  el.grid.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

  /* ---------------- 패널 ---------------- */
  function openPanel(html, cls, guardMs) {
    el.panel.className = 'panel' + (cls ? ' ' + cls : '');
    el.panel.innerHTML = html;
    el.overlay.hidden = false;
    overlayOpen = true;
    panelOpenedAt = nowMs();
    panelGuardUntil = panelOpenedAt + (guardMs || 0);
  }
  function closePanel() {
    el.overlay.hidden = true;
    overlayOpen = false;
    paused = false;
    lastTs = 0;
  }

  function helpHtml() {
    return '<div class="burst"></div>' +
      '<div class="panel-kicker">HOW TO PLAY</div>' +
      '<div class="panel-title">이렇게 놀아요</div>' +
      '<ol class="help-list">' +
      '<li>라운드가 시작되면 모든 카드가 <b>잠깐(2~3초)</b> 공개돼요. 위치를 외워두세요!</li>' +
      '<li>카드가 뒤집히면 <b>같은 그림 두 장</b>을 차례로 탭합니다.</li>' +
      '<li>연속으로 맞히면 <b>콤보 배수</b>가 붙고, <b>3콤보부터 피버</b>로 점수가 더 커져요.</li>' +
      '<li>틀리면 두 장이 잠깐 보였다가 다시 뒤집히고 콤보가 0이 됩니다.</li>' +
      '<li><b>👀 미리보기</b>는 1초 동안 전체 카드를 다시 보여 줘요. 5스테이지마다 +1.</li>' +
      '<li><b>황금 카드</b>는 짝을 맞히면 점수 3배에 시간도 +2초!</li>' +
      '<li>STAGE 12부터는 <b>3짝마다 카드 자리가 섞여요</b>. 당황하지 말고 다시 찾으면 됩니다.</li>' +
      '</ol>' +
      '<div class="help-pic" aria-hidden="true"><svg viewBox="0 0 300 86">' +
      '<rect x="0" y="0" width="300" height="86" rx="13" fill="#fdf3d8"/>' +
      '<g><rect x="18" y="16" width="40" height="54" rx="8" fill="#fffdf6" stroke="#c89a68" stroke-width="3"/>' +
      '<path d="M38 30l3.4 6.8 7.5 1.1-5.4 5.3 1.3 7.5-6.8-3.6-6.8 3.6 1.3-7.5-5.4-5.3 7.5-1.1z" fill="#f2b544"/></g>' +
      '<g><rect x="70" y="16" width="40" height="54" rx="8" fill="#fffdf6" stroke="#c89a68" stroke-width="3"/>' +
      '<circle cx="90" cy="42" r="12" fill="#e05a4f"/><path d="M90 34c1-4 4-5 7-4-2 4-4 5-7 4z" fill="#7cc47a"/></g>' +
      '<text x="122" y="50" font-size="18" font-weight="900" fill="#c89a68">=</text>' +
      '<g><rect x="146" y="16" width="40" height="54" rx="8" fill="#fffdf6" stroke="#7cc7a3" stroke-width="3.5"/>' +
      '<path d="M166 30l3.4 6.8 7.5 1.1-5.4 5.3 1.3 7.5-6.8-3.6-6.8 3.6 1.3-7.5-5.4-5.3 7.5-1.1z" fill="#f2b544"/></g>' +
      '<g><rect x="198" y="16" width="40" height="54" rx="8" fill="#fffdf6" stroke="#7cc7a3" stroke-width="3.5"/>' +
      '<circle cx="218" cy="42" r="12" fill="#e05a4f"/><path d="M218 34c1-4 4-5 7-4-2 4-4 5-7 4z" fill="#7cc47a"/></g>' +
      '<text x="252" y="49" font-size="15" font-weight="900" fill="#e8735a">콤보!</text>' +
      '</svg></div>' +
      '<button class="btn btn-primary" type="button" data-act="close-help">알겠어요</button>' +
      '<p class="panel-sub" style="text-align:center">© 2026 ' + BRAND + '</p>';
  }

  function pauseHtml() {
    var title = run && run.mode === 'attack' ? '타임어택 잠시 멈춤' : 'STAGE ' + (run ? run.stage : 1) + ' 잠시 멈춤';
    return '<div class="burst"></div>' +
      '<div class="panel-kicker">PAUSE</div>' +
      '<div class="panel-title">' + title + '</div>' +
      '<p class="panel-sub">숨 한 번 고르고 이어서 해요</p>' +
      '<div class="panel-rows">' +
      '<div class="p-row"><span>현재 점수</span><b>' + fmt(run ? run.score : 0) + '</b></div>' +
      '<div class="p-row"><span>남은 미리보기</span><b>' + (run ? run.hintsLeft : save.hints) + '회</b></div>' +
      '</div>' +
      '<div class="panel-actions">' +
      '<button class="btn btn-primary" type="button" data-act="resume">계속하기</button>' +
      '<div class="panel-row">' +
      '<button class="btn btn-ghost" type="button" data-act="restart">다시 시작</button>' +
      '<button class="btn btn-ghost" type="button" data-act="home">홈으로</button>' +
      '</div></div>';
  }

  function showStageClear() {
    if (settled) return;
    settled = true;
    var out = C.settle(save, run) || {};
    persist();
    var allClear = run.stage >= T.stageCount;
    var nextStage = Math.min(T.stageCount, run.stage + 1);
    var rows = '' +
      (run.timed ? '<div class="p-row"><span>남은 시간 보너스</span><b>+' + fmt(run.timeBonus) + '</b></div>' : '') +
      '<div class="p-row"><span>퍼펙트 보너스</span><b>+' + fmt(run.perfectBonus) + '</b></div>' +
      '<div class="p-row"><span>최고 콤보</span><b>' + run.maxCombo + '콤보</b></div>' +
      '<div class="p-row"><span>실수</span><b>' + run.misses + '회</b></div>' +
      (out.hint ? '<div class="p-row gold"><span>미리보기 획득</span><b>+1회</b></div>' : '') +
      '<div class="p-row gold"><span>최고 점수</span><b>' + fmt(save.bestScore) + '</b></div>';
    var badge = out.record ? '<div class="badge-new">새 최고 점수!</div>' : '';
    openPanel(
      '<div class="burst"></div>' +
      '<div class="panel-kicker">STAGE ' + run.stage + ' CLEAR</div>' +
      '<div class="panel-title">' + (allClear ? '🏆 모든 스테이지 클리어!' : '짝을 모두 찾았어요!') + '</div>' +
      '<div class="panel-score">' + fmt(run.score) + '<small>점</small></div>' + badge +
      '<div class="panel-rows">' + rows + '</div>' +
      '<div class="panel-actions">' +
      (allClear
        ? '<button class="btn btn-primary" type="button" data-act="home">홈으로</button>'
        : '<button class="btn btn-primary" type="button" data-act="next">STAGE ' + nextStage + ' 도전</button>') +
      '<div class="panel-row">' +
      '<button class="btn btn-ghost" type="button" data-act="replay">다시 하기</button>' +
      '<button class="btn btn-ghost" type="button" data-act="home">홈으로</button>' +
      '</div></div>', 'clear', 260);
  }

  function showFail() {
    if (settled) return;
    settled = true;
    var prevBest = save.attackBest;
    C.settle(save, run);
    persist();
    var attack = run.mode === 'attack';
    openPanel(
      '<div class="burst"></div>' +
      '<div class="panel-kicker">' + (attack ? 'TIME ATTACK OVER' : 'STAGE ' + run.stage + ' FAIL') + '</div>' +
      '<div class="panel-title">' + (attack ? '⏱ 시간 종료!' : '시간 초과!') + '</div>' +
      '<div class="panel-score">' + fmt(run.score) + '<small>점</small></div>' +
      (attack && run.score > prevBest && run.score > 0 ? '<div class="badge-new">최고 기록 달성!</div>' : '') +
      '<div class="panel-rows">' +
      (attack
        ? '<div class="p-row"><span>클리어한 라운드</span><b>' + run.clears + '판</b></div>' +
          '<div class="p-row gold"><span>타임어택 최고</span><b>' + fmt(save.attackBest) + '</b></div>'
        : '<div class="p-row"><span>남은 짝</span><b>' + Math.max(0, run.pairsLeft) + '쌍</b></div>' +
          '<div class="p-row"><span>최고 콤보</span><b>' + run.maxCombo + '콤보</b></div>') +
      '</div>' +
      '<p class="panel-sub">' + (attack ? '시간 보너스는 남은 시간 × 8점!' : '미리보기(👀)를 쓰면 더 수월해요') + '</p>' +
      '<div class="panel-actions">' +
      '<button class="btn btn-primary" type="button" data-act="retry">다시 도전</button>' +
      '<div class="panel-row">' +
      '<button class="btn btn-ghost" type="button" data-act="home">홈으로</button>' +
      '<button class="btn btn-ghost" type="button" data-act="help">게임 방법</button>' +
      '</div></div>', 'fail', 260);
    Sfx.fail();
  }

  /* ---------------- 패널 버튼 ---------------- */
  el.panel.addEventListener('click', function (ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!btn) return;
    /* 패널이 열린 직후의 합성 클릭(카드 탭이 그대로 전달되는 것)은 무시 */
    if (nowMs() < panelGuardUntil) return;
    var act = btn.dataset.act;
    Sfx.tap();
    if (act === 'resume') { closePanel(); }
    else if (act === 'restart' || act === 'retry') { restartRun(); }
    else if (act === 'replay') { startStage(run.stage); }
    else if (act === 'next') { startStage(run.stage + 1); }
    else if (act === 'home') { quitToHome(); }
    else if (act === 'help') { openPanel(helpHtml(), 'help-card'); }
    else if (act === 'close-help') { if (run && !run.done) { paused = false; overlayOpen = false; el.overlay.hidden = true; updateHud(true); } else { quitToHome(); } }
  });

  /* ---------------- 버튼 ---------------- */
  el.btnStage.addEventListener('click', function () { startStage(save.stage); });
  $('btn-attack').addEventListener('click', function () { startAttack(); });
  $('btn-select').addEventListener('click', function () { showScreen('select'); });
  $('btn-select-back').addEventListener('click', function () { showScreen('home'); });
  el.selectGrid.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('.stage-card') : null;
    if (!b || b.disabled) return;
    Sfx.ensure();
    startStage(parseInt(b.dataset.stage, 10));
  });
  $('btn-help').addEventListener('click', function () { openPanel(helpHtml(), 'help-card'); });
  $('btn-quit').addEventListener('click', function () {
    if (!run) { showScreen('home'); return; }
    if (run.done) { quitToHome(); return; }
    paused = true;
    openPanel(pauseHtml());
  });
  $('btn-pause').addEventListener('click', function () {
    if (!run || run.done) return;
    paused = true;
    openPanel(pauseHtml());
  });
  $('btn-restart').addEventListener('click', function () { restartRun(); });
  el.hintBtn.addEventListener('click', function () { useHintNow(); });
  $('btn-sound-home').addEventListener('click', toggleMute);
  $('btn-sound-play').addEventListener('click', toggleMute);

  document.addEventListener('pointerdown', function once() {
    Sfx.ensure();
    document.removeEventListener('pointerdown', once);
  });

  window.addEventListener('resize', function () { requestAnimationFrame(positionGrid); });
  window.addEventListener('orientationchange', function () { setTimeout(positionGrid, 120); });
  if (window.ResizeObserver) {
    try { new ResizeObserver(function () { positionGrid(); }).observe(el.boardSlot); } catch (e) {}
  }

  /* ---------------- 테스트 API ---------------- */
  window.FLASH_TEST = {
    state: function () { return run; },
    snap: function () { return run ? C.snapshot(run) : null; },
    screen: function () { return screen; },
    save: function () { return save; },
    cfg: function (n) { return C.stageConfig(n); },
    acfg: function (n) { return C.attackConfig(n); },
    start: function (n) { startStage(n); return C.snapshot(run); },
    startAttack: function () { startAttack(); return C.snapshot(run); },
    tap: function (pos) { if (!run) return 'norun'; var r = C.tap(run, pos); handleResult(r, pos); return r; },
    hint: function () { if (!run) return 'norun'; var r = C.useHint(run); if (r === 'peek') { C.spendHint(save); persist(); syncBoard(); updateHud(true); } return r; },
    advance: function (sec) {
      if (!run) return null;
      var steps = Math.max(1, Math.round(sec / 0.05));
      for (var i = 0; i < steps; i++) {
        if (run.done) break;
        var before = run.phase;
        C.step(run, 0.05);
        afterTick(before);
        updateHud();
      }
      return C.snapshot(run);
    },
    revealAll: function () { syncBoard(); },
    layout: function () {
      if (!run) return null;
      var ir = el.boardInner.getBoundingClientRect();
      var gr = el.grid.getBoundingClientRect();
      var kids = el.grid.children;
      var first = kids[0] ? kids[0].getBoundingClientRect() : null;
      return {
        cols: run.cols, rows: run.rows, cards: kids.length,
        inner: { x: ir.x, y: ir.y, w: ir.width, h: ir.height },
        grid: { x: gr.x, y: gr.y, w: gr.width, h: gr.height },
        cell: first ? { w: first.width, h: first.height } : null,
        inside: gr.x >= ir.x - 1.5 && gr.y >= ir.y - 1.5 &&
                gr.right <= ir.right + 1.5 && gr.bottom <= ir.bottom + 1.5
      };
    },
    pairs: function () {
      if (!run) return [];
      var byPair = {};
      for (var pos = 0; pos < run.order.length; pos++) {
        var card = run.cards[run.order[pos]];
        if (card.state === 2) continue;
        (byPair[card.pair] = byPair[card.pair] || []).push(pos);
      }
      var out = [];
      for (var k in byPair) if (byPair[k].length === 2) out.push(byPair[k]);
      return out;
    },
    wrongPair: function () {
      if (!run) return null;
      var pairs = this.pairs();
      if (pairs.length < 2) return null;
      return [pairs[0][0], pairs[1][0]];
    },
    setTime: function (t) { if (run) run.time = t; return run ? run.time : null; },
    step: function (dt) { if (run) { var b = run.phase; C.step(run, dt); afterTick(b); updateHud(); } },
    completed: function () {
      var out = { score: save.bestScore, bestStage: save.bestStage, attackBest: save.attackBest,
                  hints: save.hints, played: save.played, stored: null };
      try { out.stored = JSON.parse(localStorage.getItem(T.saveKey) || 'null'); } catch (e) {}
      return out;
    },
    muted: function () { return save.muted; },
    toggleMute: function () { toggleMute(); return save.muted; },
    press: function (act) {
      var btn = el.panel.querySelector('[data-act="' + act + '"]');
      if (btn) { btn.click(); return true; }
      return false;
    },
    sim: function (cfg) {
      var s = C.newRun({ mode: cfg.mode, stage: cfg.stage, seed: cfg.seed, hintsLeft: cfg.hints });
      var snaps = {}; var log = [];
      var byStep = {};
      (cfg.events || []).forEach(function (e) { (byStep[e[0]] = byStep[e[0]] || []).push(e); });
      if (cfg.snapSteps.indexOf(0) >= 0) snaps['0'] = C.snapshot(s);
      for (var k = 1; k <= cfg.endStep; k++) {
        C.step(s, cfg.dt);
        var evs = byStep[k] || [];
        for (var i = 0; i < evs.length; i++) {
          var e = evs[i];
          if (e[1] === 'tap') log.push(C.tap(s, e[2]));
          else if (e[1] === 'hint') log.push('hint:' + C.useHint(s));
        }
        if (cfg.snapSteps.indexOf(k) >= 0) snaps[String(k)] = C.snapshot(s);
      }
      return { snaps: snaps, log: log, state: C.snapshot(s) };
    }
  };

  /* ---------------- 부팅 ---------------- */
  applyMute();
  renderHome();
  updateHud(true);
})();
