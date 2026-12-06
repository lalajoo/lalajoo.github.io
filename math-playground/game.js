/* 🐰 깡총 수학 놀이터 — game.js
 * 화면·그림(SVG)·다정한 힌트·소리·스티커 북·저장
 * core.js(MathCore)의 순수 로직 위에서 움직입니다. 외부 라이브러리 없음.
 */
(function () {
  'use strict';

  var MC = window.MathCore;
  var $ = function (id) { return document.getElementById(id); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  // =====================================================================
  // 1. 그림(SVG) — 동화책 파스텔 일러스트
  // =====================================================================
  function svg(inner, vb) {
    return '<svg viewBox="' + (vb || '0 0 100 100') + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' + inner + '</svg>';
  }
  var OUT = 'stroke="#e6c6b1" stroke-width="2.6" stroke-linejoin="round"';

  var ART = {};

  ART.strawberry = function () {
    return svg(
      '<path d="M50 93C29 79 17 61 17 45c0-10 8-17 17-17 6 0 11 3 16 8 5-5 10-8 16-8 9 0 17 7 17 17 0 16-12 34-33 48z" fill="#ff8fa8" ' + OUT + '/>' +
      '<path d="M50 29c-8 0-15-4-19-11 7-2 14-1 19 3 6-4 12-5 19-3-4 7-11 11-19 11z" fill="#7fc98f" ' + OUT + '/>' +
      '<g fill="#fff4cc"><circle cx="38" cy="49" r="2.1"/><circle cx="50" cy="43" r="2.1"/><circle cx="62" cy="49" r="2.1"/><circle cx="44" cy="62" r="2.1"/><circle cx="57" cy="62" r="2.1"/><circle cx="50" cy="75" r="2.1"/><circle cx="33" cy="61" r="2.1"/><circle cx="67" cy="61" r="2.1"/></g>' +
      '<ellipse cx="40" cy="38" rx="5" ry="3" fill="#fff" opacity=".45"/>'
    );
  };

  ART.star = function () {
    return svg(
      '<path d="M50 8l12 27 29 3-22 20 6 29-25-15-25 15 6-29L9 38l29-3z" fill="#ffd166" ' + OUT + '/>' +
      '<path d="M50 22l7 16 17 2-13 11 3 16-14-8-14 8 3-16-13-11 17-2z" fill="#ffe9a8" opacity=".75"/>' +
      '<circle cx="41" cy="52" r="2.4" fill="#7a4c14"/><circle cx="59" cy="52" r="2.4" fill="#7a4c14"/>' +
      '<path d="M45 59c2 2 8 2 10 0" stroke="#7a4c14" stroke-width="2" fill="none" stroke-linecap="round"/>'
    );
  };

  ART.acorn = function () {
    return svg(
      '<path d="M50 92c-12 0-21-10-21-22 0-9 6-16 21-16s21 7 21 16c0 12-9 22-21 22z" fill="#c98b5e" ' + OUT + '/>' +
      '<path d="M27 53c0-13 10-22 23-22s23 9 23 22c0 4-4 6-8 4-5-3-9-4-15-4s-10 1-15 4c-4 2-8 0-8-4z" fill="#9c6a45" ' + OUT + '/>' +
      '<path d="M50 31c0-7 3-12 8-15" stroke="#8a5a3a" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      '<circle cx="42" cy="70" r="2" fill="#f0d2b6" opacity=".8"/><circle cx="58" cy="72" r="1.7" fill="#f0d2b6" opacity=".8"/>'
    );
  };

  ART.apple = function () {
    return svg(
      '<path d="M50 90c-16 0-27-12-27-27 0-13 9-22 20-22 4 0 5 2 7 2s3-2 7-2c11 0 20 9 20 22 0 15-11 27-27 27z" fill="#ff8a7a" ' + OUT + '/>' +
      '<path d="M50 41c0-8 2-14 7-19" stroke="#8a5a3a" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      '<path d="M55 30c8-8 18-8 22-5-2 8-11 13-20 10z" fill="#7fc98f" ' + OUT + '/>' +
      '<ellipse cx="38" cy="52" rx="6" ry="9" fill="#fff" opacity=".35" transform="rotate(-20 38 52)"/>'
    );
  };

  ART.cookie = function () {
    return svg(
      '<circle cx="50" cy="52" r="34" fill="#e0aa6e" ' + OUT + '/>' +
      '<circle cx="50" cy="52" r="26" fill="#eab97f" opacity=".7"/>' +
      '<g fill="#96603c"><circle cx="40" cy="42" r="4.6"/><circle cx="61" cy="40" r="4"/><circle cx="55" cy="60" r="5"/><circle cx="36" cy="62" r="3.8"/><circle cx="66" cy="63" r="3.4"/><circle cx="50" cy="30" r="3"/></g>'
    );
  };

  ART.balloon = function () {
    return svg(
      '<path d="M50 8c16 0 27 13 27 29 0 19-17 33-27 39-10-6-27-20-27-39 0-16 11-29 27-29z" fill="#8fc7f5" ' + OUT + '/>' +
      '<path d="M46 76h8l-4 7z" fill="#6fa9dc"/>' +
      '<path d="M50 83c0 6 6 9 3 15" stroke="#b9ae9f" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="39" cy="30" rx="5" ry="9" fill="#fff" opacity=".45" transform="rotate(-22 39 30)"/>'
    );
  };

  ART.balloonColor = function (fill, dark) {
    return svg(
      '<path d="M50 8c16 0 27 13 27 29 0 19-17 33-27 39-10-6-27-20-27-39 0-16 11-29 27-29z" fill="' + fill + '" ' + OUT + '/>' +
      '<path d="M46 76h8l-4 7z" fill="' + dark + '"/>' +
      '<path d="M50 83c0 6 6 9 3 15" stroke="#b9ae9f" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="39" cy="30" rx="5" ry="9" fill="#fff" opacity=".42" transform="rotate(-22 39 30)"/>'
    );
  };

  ART.jelly = function (fill) {
    return svg(
      '<path d="M22 48c0-13 12-23 28-23s28 10 28 23c0 18-10 32-28 32S22 66 22 48z" fill="' + (fill || '#ffb3c7') + '" ' + OUT + '/>' +
      '<path d="M30 40c4-7 12-10 20-10" stroke="#fff" stroke-width="3" fill="none" opacity=".6" stroke-linecap="round"/>' +
      '<circle cx="41" cy="55" r="2.2" fill="#fff" opacity=".85"/><circle cx="59" cy="55" r="2.2" fill="#fff" opacity=".85"/>'
    );
  };

  ART.cupcake = function () {
    return svg(
      '<path d="M30 52h40l-5 34c-.5 4-4 6-8 6H43c-4 0-7.5-2-8-6z" fill="#ffd7a3" ' + OUT + '/>' +
      '<path d="M34 52l4 38M46 52l2 40M58 52l-2 40M70 52l-4 38" stroke="#e5b87e" stroke-width="2"/>' +
      '<path d="M26 50c0-12 11-20 24-20s24 8 24 20c0 5-4 8-8 8H34c-4 0-8-3-8-8z" fill="#ffb3c7" ' + OUT + '/>' +
      '<path d="M40 34c0-7 4-12 10-12s10 5 10 12" fill="#ffd7e2" ' + OUT + '/>' +
      '<circle cx="50" cy="14" r="5" fill="#ef7e9b"/>'
    );
  };

  ART.rainbow = function () {
    return svg(
      '<path d="M14 74a36 36 0 0 1 72 0" fill="none" stroke="#ff8fa8" stroke-width="11" stroke-linecap="round"/>' +
      '<path d="M24 74a26 26 0 0 1 52 0" fill="none" stroke="#ffd166" stroke-width="11" stroke-linecap="round"/>' +
      '<path d="M34 74a16 16 0 0 1 32 0" fill="none" stroke="#8fdcc0" stroke-width="11" stroke-linecap="round"/>' +
      '<circle cx="16" cy="76" r="8" fill="#e8f6ff" ' + OUT + '/><circle cx="84" cy="76" r="8" fill="#e8f6ff" ' + OUT + '/>'
    );
  };

  // --- 마스코트 토끼 -------------------------------------------------
  var MASCOT = svg(
    '<ellipse cx="60" cy="112" rx="30" ry="6" fill="#f0d0b7" opacity=".5"/>' +
    '<ellipse cx="38" cy="31" rx="11" ry="24" fill="#fffdf9" stroke="#e8c9b4" stroke-width="3" transform="rotate(-11 38 31)"/>' +
    '<ellipse cx="82" cy="31" rx="11" ry="24" fill="#fffdf9" stroke="#e8c9b4" stroke-width="3" transform="rotate(11 82 31)"/>' +
    '<ellipse cx="38" cy="32" rx="4.6" ry="15" fill="#ffd7e2" transform="rotate(-11 38 32)"/>' +
    '<ellipse cx="82" cy="32" rx="4.6" ry="15" fill="#ffd7e2" transform="rotate(11 82 32)"/>' +
    '<circle cx="60" cy="70" r="34" fill="#fffdf9" stroke="#e8c9b4" stroke-width="3"/>' +
    '<ellipse cx="47" cy="66" rx="4.2" ry="5.2" fill="#6b4f3f"/>' +
    '<ellipse cx="73" cy="66" rx="4.2" ry="5.2" fill="#6b4f3f"/>' +
    '<circle cx="48.6" cy="64" r="1.5" fill="#fff"/><circle cx="74.6" cy="64" r="1.5" fill="#fff"/>' +
    '<ellipse cx="60" cy="77" rx="4.2" ry="3" fill="#f2909f"/>' +
    '<path d="M55 83c2 3 8 3 10 0" stroke="#c98b7a" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
    '<ellipse cx="35" cy="79" rx="6" ry="3.8" fill="#ffd0da"/>' +
    '<ellipse cx="85" cy="79" rx="6" ry="3.8" fill="#ffd0da"/>' +
    '<g transform="rotate(18 96 100)"><path d="M88 96l14-9 3 6-13 10z" fill="#ffa95c" stroke="#e08c40" stroke-width="1.6"/>' +
    '<path d="M86 96c-4-3-4-8 0-10 3 3 3 7 0 10z" fill="#7fc98f"/></g>',
    '0 0 120 120'
  );

  // --- 스티커 24종 ---------------------------------------------------
  var STICKER_ART = {
    rabbit: function () {
      return svg('<ellipse cx="32" cy="30" rx="8" ry="19" fill="#fffdf9" stroke="#e8c9b4" stroke-width="3" transform="rotate(-10 32 30)"/>' +
        '<ellipse cx="68" cy="30" rx="8" ry="19" fill="#fffdf9" stroke="#e8c9b4" stroke-width="3" transform="rotate(10 68 30)"/>' +
        '<ellipse cx="32" cy="31" rx="3.4" ry="11" fill="#ffd7e2" transform="rotate(-10 32 31)"/>' +
        '<ellipse cx="68" cy="31" rx="3.4" ry="11" fill="#ffd7e2" transform="rotate(10 68 31)"/>' +
        '<circle cx="50" cy="62" r="27" fill="#fffdf9" stroke="#e8c9b4" stroke-width="3"/>' +
        '<ellipse cx="40" cy="59" rx="3.4" ry="4.2" fill="#6b4f3f"/><ellipse cx="60" cy="59" rx="3.4" ry="4.2" fill="#6b4f3f"/>' +
        '<ellipse cx="50" cy="68" rx="3.4" ry="2.5" fill="#f2909f"/>' +
        '<path d="M46 73c2 2 6 2 8 0" stroke="#c98b7a" stroke-width="2" fill="none" stroke-linecap="round"/>' +
        '<ellipse cx="30" cy="69" rx="4.5" ry="3" fill="#ffd0da"/><ellipse cx="70" cy="69" rx="4.5" ry="3" fill="#ffd0da"/>');
    },
    bear: function () {
      return svg('<circle cx="24" cy="28" r="13" fill="#c98b5e" stroke="#a87044" stroke-width="2.4"/>' +
        '<circle cx="76" cy="28" r="13" fill="#c98b5e" stroke="#a87044" stroke-width="2.4"/>' +
        '<circle cx="50" cy="56" r="32" fill="#dda372" stroke="#b87c4c" stroke-width="2.6"/>' +
        '<circle cx="50" cy="66" r="15" fill="#f7dfc6"/>' +
        '<circle cx="40" cy="50" r="3.6" fill="#5b3a25"/><circle cx="60" cy="50" r="3.6" fill="#5b3a25"/>' +
        '<ellipse cx="50" cy="62" rx="4" ry="3" fill="#5b3a25"/>' +
        '<path d="M45 69c2 3 8 3 10 0" stroke="#5b3a25" stroke-width="2" fill="none" stroke-linecap="round"/>');
    },
    squirrel: function () {
      return svg('<path d="M76 84c16-4 20-24 10-38-8-11-22-10-24 2-2 10 8 14 12 8" fill="#e8a15f" stroke="#c47f3f" stroke-width="2.6" stroke-linecap="round"/>' +
        '<circle cx="46" cy="52" r="26" fill="#f0b273" stroke="#cf8f4f" stroke-width="2.6"/>' +
        '<path d="M30 30l-2-13 13 6zM62 30l2-13-13 6z" fill="#f0b273" stroke="#cf8f4f" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<circle cx="38" cy="49" r="3.4" fill="#5b3a25"/><circle cx="54" cy="49" r="3.4" fill="#5b3a25"/>' +
        '<ellipse cx="46" cy="59" rx="3" ry="2.4" fill="#c46a6a"/>' +
        '<ellipse cx="46" cy="70" rx="10" ry="7" fill="#fff3e0" stroke="#e0bf9b" stroke-width="1.8"/>');
    },
    cat: function () {
      return svg('<path d="M22 30l-2-14 15 7zM78 30l2-14-15 7z" fill="#c9c2d8" stroke="#9d94b3" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<circle cx="50" cy="55" r="30" fill="#dcd6e8" stroke="#a99fbe" stroke-width="2.6"/>' +
        '<ellipse cx="39" cy="51" rx="4" ry="5" fill="#4e4657"/><ellipse cx="61" cy="51" rx="4" ry="5" fill="#4e4657"/>' +
        '<path d="M50 59l-3 3h6z" fill="#e08a9a"/>' +
        '<path d="M50 62v4M50 66c-3 0-5 2-7 1M50 66c3 0 5 2 7 1" stroke="#8a7f99" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
        '<path d="M20 56h10M20 62h10M80 56H70M80 62H70" stroke="#a99fbe" stroke-width="2" stroke-linecap="round"/>');
    },
    chick: function () {
      return svg('<circle cx="50" cy="56" r="31" fill="#ffe08a" stroke="#e8bd4e" stroke-width="2.6"/>' +
        '<path d="M50 22c-4-10 4-14 8-16 1 8-2 13-8 16z" fill="#ffe08a" stroke="#e8bd4e" stroke-width="2.2"/>' +
        '<circle cx="40" cy="51" r="3.4" fill="#5b4a20"/><circle cx="60" cy="51" r="3.4" fill="#5b4a20"/>' +
        '<path d="M50 58l-8 5 8 5 8-5z" fill="#f2a03d" stroke="#d4812a" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<path d="M24 64c-7 4-9 12-4 15 4 2 8-2 8-6" fill="#ffe08a" stroke="#e8bd4e" stroke-width="2.2"/>');
    },
    panda: function () {
      return svg('<circle cx="24" cy="28" r="12" fill="#4e4657"/><circle cx="76" cy="28" r="12" fill="#4e4657"/>' +
        '<circle cx="50" cy="56" r="32" fill="#fffdf9" stroke="#d9d1c8" stroke-width="2.6"/>' +
        '<ellipse cx="38" cy="52" rx="8" ry="10" fill="#4e4657" transform="rotate(-12 38 52)"/>' +
        '<ellipse cx="62" cy="52" rx="8" ry="10" fill="#4e4657" transform="rotate(12 62 52)"/>' +
        '<circle cx="38" cy="52" r="3.4" fill="#fff"/><circle cx="62" cy="52" r="3.4" fill="#fff"/>' +
        '<ellipse cx="50" cy="66" rx="4" ry="3" fill="#4e4657"/>' +
        '<path d="M45 72c2 2 8 2 10 0" stroke="#4e4657" stroke-width="2" fill="none" stroke-linecap="round"/>');
    },
    strawberry: function () { return ART.strawberry(); },
    cookie: function () { return ART.cookie(); },
    icecream: function () {
      return svg('<path d="M34 46l16 46 16-46z" fill="#f0c48d" stroke="#d3a267" stroke-width="2.6" stroke-linejoin="round"/>' +
        '<path d="M38 52l22 22M46 47l20 20M56 47l14 14" stroke="#d3a267" stroke-width="1.8"/>' +
        '<circle cx="50" cy="34" r="20" fill="#ffb3c7" stroke="#e88ba4" stroke-width="2.6"/>' +
        '<circle cx="42" cy="28" r="6" fill="#ffd7e2"/><circle cx="58" cy="40" r="4" fill="#ffd7e2"/>' +
        '<circle cx="50" cy="14" r="6" fill="#ef7e9b"/>');
    },
    cake: function () {
      return svg('<path d="M22 58h56v26c0 4-3 7-7 7H29c-4 0-7-3-7-7z" fill="#ffd7e2" stroke="#e8a6b9" stroke-width="2.6"/>' +
        '<path d="M22 58c0-8 6-14 14-14h28c8 0 14 6 14 14z" fill="#ffb3c7" stroke="#e8a6b9" stroke-width="2.6"/>' +
        '<path d="M26 74h48" stroke="#fff" stroke-width="4" opacity=".7" stroke-linecap="round"/>' +
        '<rect x="38" y="26" width="4" height="16" rx="2" fill="#8fdcc0"/>' +
        '<rect x="58" y="24" width="4" height="18" rx="2" fill="#9ccdf5"/>' +
        '<path d="M40 22c0 4 3 4 3 8M60 20c0 4 3 4 3 8" stroke="#f2a03d" stroke-width="2.4" fill="none" stroke-linecap="round"/>');
    },
    candy: function () {
      return svg('<circle cx="50" cy="54" r="22" fill="#ffb3c7" stroke="#e886a2" stroke-width="2.6"/>' +
        '<path d="M31 42l-16-12 2 18-2 18 16-12zM69 42l16-12-2 18 2 18-16-12z" fill="#ffd7e2" stroke="#e8a6b9" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M40 44c6 6 14 6 20 0" stroke="#fff" stroke-width="3" fill="none" opacity=".7" stroke-linecap="round"/>');
    },
    donut: function () {
      return svg('<circle cx="50" cy="52" r="31" fill="#e0aa6e" stroke="#bd8450" stroke-width="2.6"/>' +
        '<circle cx="50" cy="52" r="10" fill="#fff8ee" stroke="#bd8450" stroke-width="2.4"/>' +
        '<path d="M25 44c6-12 20-18 33-14 10 3 16 11 17 19-9 5-19 2-26-3-7 5-16 7-24-2z" fill="#ffb3c7"/>' +
        '<g fill="#8fdcc0"><circle cx="34" cy="38" r="2.6"/><circle cx="64" cy="36" r="2.4"/><circle cx="44" cy="32" r="2"/></g>' +
        '<g fill="#ffd166"><circle cx="58" cy="42" r="2.2"/><circle cx="30" cy="46" r="2"/></g>');
    },
    rainbow: function () { return ART.rainbow(); },
    flower: function () {
      return svg('<g fill="#ffb3c7" stroke="#e884a2" stroke-width="2"><ellipse cx="50" cy="24" rx="11" ry="14"/><ellipse cx="50" cy="60" rx="11" ry="14"/><ellipse cx="28" cy="42" rx="14" ry="11"/><ellipse cx="72" cy="42" rx="14" ry="11"/></g>' +
        '<circle cx="50" cy="42" r="11" fill="#ffd166" stroke="#e8b23e" stroke-width="2.4"/>' +
        '<circle cx="46" cy="40" r="1.8" fill="#7a4c14"/><circle cx="54" cy="40" r="1.8" fill="#7a4c14"/>' +
        '<path d="M47 45c2 2 4 2 6 0" stroke="#7a4c14" stroke-width="1.8" fill="none" stroke-linecap="round"/>');
    },
    tree: function () {
      return svg('<rect x="45" y="58" width="10" height="26" rx="4" fill="#c98b5e" stroke="#a87044" stroke-width="2.2"/>' +
        '<circle cx="50" cy="42" r="26" fill="#8fdcc0" stroke="#5fbd9b" stroke-width="2.6"/>' +
        '<circle cx="34" cy="52" r="13" fill="#a6e6cd" stroke="#5fbd9b" stroke-width="2.2"/>' +
        '<circle cx="66" cy="52" r="13" fill="#a6e6cd" stroke="#5fbd9b" stroke-width="2.2"/>' +
        '<circle cx="42" cy="34" r="2.4" fill="#ef7e9b"/><circle cx="58" cy="42" r="2.4" fill="#ef7e9b"/>');
    },
    sun: function () {
      var rays = '';
      for (var i = 0; i < 8; i++) {
        var a = (i * Math.PI) / 4;
        var x1 = 50 + Math.cos(a) * 32, y1 = 48 + Math.sin(a) * 32;
        var x2 = 50 + Math.cos(a) * 42, y2 = 48 + Math.sin(a) * 42;
        rays += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="#ffd166" stroke-width="6" stroke-linecap="round"/>';
      }
      return svg(rays + '<circle cx="50" cy="48" r="27" fill="#ffe08a" stroke="#f0bd45" stroke-width="2.6"/>' +
        '<circle cx="41" cy="45" r="3" fill="#7a4c14"/><circle cx="59" cy="45" r="3" fill="#7a4c14"/>' +
        '<path d="M43 55c4 4 10 4 14 0" stroke="#7a4c14" stroke-width="2.2" fill="none" stroke-linecap="round"/>');
    },
    cloud: function () {
      return svg('<path d="M26 68c-10 0-16-7-16-15 0-9 7-15 15-15 2-11 12-19 24-19 13 0 23 9 24 21 9 0 15 6 15 14 0 8-6 14-15 14z" fill="#fffdf9" stroke="#cfe3f2" stroke-width="2.8"/>' +
        '<circle cx="38" cy="56" r="2.6" fill="#9ccdf5"/><circle cx="50" cy="53" r="2.6" fill="#9ccdf5"/><circle cx="62" cy="56" r="2.6" fill="#9ccdf5"/>');
    },
    star: function () { return ART.star(); },
    crown: function () {
      return svg('<path d="M20 70l-4-38 20 13 14-22 14 22 20-13-4 38z" fill="#ffd166" stroke="#e8b23e" stroke-width="2.8" stroke-linejoin="round"/>' +
        '<rect x="20" y="70" width="60" height="12" rx="5" fill="#ffdf8a" stroke="#e8b23e" stroke-width="2.6"/>' +
        '<circle cx="50" cy="76" r="4" fill="#ef7e9b"/><circle cx="30" cy="76" r="3" fill="#9ccdf5"/><circle cx="70" cy="76" r="3" fill="#8fdcc0"/>' +
        '<circle cx="36" cy="38" r="3.4" fill="#ef7e9b"/><circle cx="64" cy="38" r="3.4" fill="#ef7e9b"/>');
    },
    heart: function () {
      return svg('<path d="M50 88C30 72 16 60 16 44c0-11 8-19 18-19 8 0 13 4 16 10 3-6 8-10 16-10 10 0 18 8 18 19 0 16-14 28-34 44z" fill="#ff9db2" stroke="#e8748f" stroke-width="2.8"/>' +
        '<ellipse cx="36" cy="42" rx="5" ry="7" fill="#fff" opacity=".4" transform="rotate(-20 36 42)"/>');
    },
    balloon: function () { return ART.balloonColor('#9ccdf5', '#6fa9dc'); },
    ribbon: function () {
      return svg('<path d="M50 52L24 74c-5 4-11 0-9-6l12-20c6-10 17-10 23 4z" fill="#ffb3c7" stroke="#e884a2" stroke-width="2.6" stroke-linejoin="round"/>' +
        '<path d="M50 52l26 22c5 4 11 0 9-6L73 48c-6-10-17-10-23 4z" fill="#ffb3c7" stroke="#e884a2" stroke-width="2.6" stroke-linejoin="round"/>' +
        '<circle cx="50" cy="52" r="8" fill="#ffd166" stroke="#e8b23e" stroke-width="2.4"/>');
    },
    butterfly: function () {
      return svg('<g fill="#c9b6f0" stroke="#a892e0" stroke-width="2.4"><path d="M48 50C34 26 14 30 16 46c2 14 20 18 32 8z"/><path d="M48 52C30 62 20 82 34 86c12 3 18-16 14-34z"/></g>' +
        '<g fill="#ffc2d6" stroke="#e88ba4" stroke-width="2.4"><path d="M52 50c14-24 34-20 32-4-2 14-20 18-32 8z"/><path d="M52 52c18 10 28 30 14 34-12 3-18-16-14-34z"/></g>' +
        '<ellipse cx="50" cy="52" rx="4" ry="16" fill="#7c6a9c"/>' +
        '<path d="M50 37c-3-6-8-8-11-7M50 37c3-6 8-8 11-7" stroke="#7c6a9c" stroke-width="2" fill="none" stroke-linecap="round"/>');
    },
    rocket: function () {
      return svg('<path d="M50 8c12 10 18 24 18 38 0 10-4 18-8 24H40c-4-6-8-14-8-24 0-14 6-28 18-38z" fill="#fffdf9" stroke="#d9cfc4" stroke-width="2.6"/>' +
        '<path d="M32 52l-14 18 16-2zM68 52l14 18-16-2z" fill="#ff9db2" stroke="#e8748f" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<circle cx="50" cy="38" r="9" fill="#9ccdf5" stroke="#6fa9dc" stroke-width="2.4"/>' +
        '<path d="M42 70h16l-4 12h-8z" fill="#ffd166" stroke="#e8b23e" stroke-width="2.2"/>' +
        '<path d="M50 84c-4 6-4 11 0 14 4-3 4-8 0-14z" fill="#ffb26b"/>');
    }
  };

  function stickerArt(id) {
    var fn = STICKER_ART[id];
    return fn ? fn() : svg('<circle cx="50" cy="50" r="30" fill="#ffd7e2"/>');
  }

  function itemArt(id) {
    return ART[id] ? ART[id]() : ART.star();
  }

  // 놀이 카드 그림
  var MODE_ART = {
    count: function () {
      return svg('<g transform="translate(4 14) scale(.62)">' + ART.strawberry().replace(/<\/?svg[^>]*>/g, '') + '</g>' +
        '<g transform="translate(62 8) scale(.48)">' + ART.star().replace(/<\/?svg[^>]*>/g, '') + '</g>' +
        '<text x="14" y="78" font-size="22" font-weight="900" fill="#e8617f" font-family="sans-serif">1</text>' +
        '<text x="36" y="86" font-size="18" font-weight="900" fill="#ef7e9b" font-family="sans-serif">2</text>',
        '0 0 120 100');
    },
    ten: function () {
      var cells = '';
      for (var i = 0; i < 10; i++) {
        var filled = i < 6;
        cells += '<rect x="' + (6 + (i % 5) * 22) + '" y="' + (18 + Math.floor(i / 5) * 22) + '" width="18" height="18" rx="5" fill="' +
          (filled ? '#8fdcc0' : '#fffdf9') + '" stroke="' + (filled ? '#5fbd9b' : '#e2cdb4') + '" stroke-width="2"/>';
      }
      return svg(cells + '<text x="6" y="92" font-size="15" font-weight="900" fill="#43b28e" font-family="sans-serif">+4 = 10</text>', '0 0 120 100');
    },
    add: function () {
      return svg('<g transform="translate(4 10) scale(.9)">' + ART.cupcake().replace(/<\/?svg[^>]*>/g, '') + '</g>' +
        '<g transform="translate(62 12) scale(.55)">' + ART.cookie().replace(/<\/?svg[^>]*>/g, '') + '</g>' +
        '<text x="70" y="86" font-size="24" font-weight="900" fill="#e8a15f" font-family="sans-serif">+</text>', '0 0 120 100');
    },
    sub: function () {
      return svg('<g transform="translate(4 6) scale(.86)">' + ART.balloon().replace(/<\/?svg[^>]*>/g, '') + '</g>' +
        '<g transform="translate(56 26) scale(.5)" opacity=".55">' + ART.balloonColor('#ffb3c7', '#e884a2').replace(/<\/?svg[^>]*>/g, '') + '</g>' +
        '<text x="66" y="86" font-size="22" font-weight="900" fill="#5a9ed6" font-family="sans-serif">퐁!</text>', '0 0 120 100');
    }
  };

  // =====================================================================
  // 2. 소리 — Web Audio 합성 (외부 파일 없음)
  // =====================================================================
  var Sound = {
    ctx: null,
    muted: false,
    init: function () {
      if (!this.ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) { try { this.ctx = new AC(); } catch (e) { this.ctx = null; } }
      }
      if (this.ctx && this.ctx.state === 'suspended') { this.ctx.resume(); }
    },
    tone: function (freq, dur, type, gain, delay, slideTo) {
      if (this.muted || !this.ctx) return;
      var c = this.ctx;
      var t0 = c.currentTime + (delay || 0);
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain || 0.12, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(c.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.03);
    },
    tick: function (n) {
      this.init();
      var base = 480 + Math.min(12, n || 1) * 26;
      this.tone(base, 0.1, 'triangle', 0.08);
      this.tone(base * 1.5, 0.06, 'sine', 0.03, 0.02);
    },
    tap: function () { this.init(); this.tone(660, 0.07, 'sine', 0.05); },
    correct: function () {
      this.init();
      var seq = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < seq.length; i++) this.tone(seq[i], 0.16, 'triangle', 0.11, i * 0.075);
    },
    soft: function () { this.init(); this.tone(392, 0.16, 'sine', 0.08); this.tone(329.6, 0.22, 'sine', 0.07, 0.13); },
    pop: function () { this.init(); this.tone(700, 0.1, 'sine', 0.09, 0, 240); },
    sticker: function () {
      this.init();
      [659.25, 880, 1174.66].forEach(function (f, i) { Sound.tone(f, 0.2, 'sine', 0.1, i * 0.08); });
    },
    clear: function () {
      this.init();
      var seq = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
      for (var i = 0; i < seq.length; i++) this.tone(seq[i], 0.22, 'triangle', 0.1, i * 0.1);
    },
    star: function () { this.init(); this.tone(1046.5, 0.12, 'sine', 0.07); this.tone(1318.5, 0.16, 'sine', 0.05, 0.07); }
  };

  // =====================================================================
  // 3. 상태
  // =====================================================================
  var S = {
    save: MC.newSave(),
    screen: 'home',
    mode: 'count',
    stage: 1,
    level: 'stage',
    questions: [],
    qi: 0,
    rounds: [],
    firstTry: true,
    answering: false,
    hinting: false,
    streak: 0,
    pending: { stars: 0, carrots: 0 },
    endlessSolved: 0,
    endlessSeedBase: 0,
    seed: (Date.now() & 0x7fffffff) >>> 0,
    speed: 1,
    token: 0,
    tapState: {},
    next: null,
    bookTab: 'draw',
    drag: null
  };

  function delay(ms) {
    var sp = Math.max(0.5, S.speed);
    return new Promise(function (r) { setTimeout(r, Math.max(0, ms / sp)); });
  }

  function persist() {
    try { localStorage.setItem(MC.SAVE_KEY, JSON.stringify(S.save)); } catch (e) { /* 저장 공간 없음 */ }
  }

  function loadSave() {
    var raw = null;
    try { raw = localStorage.getItem(MC.SAVE_KEY); } catch (e) { raw = null; }
    if (!raw) return MC.newSave();
    try { return MC.sanitizeSave(JSON.parse(raw)); } catch (e) { return MC.newSave(); }
  }

  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  function refreshHUD() {
    var st = S.save.stars + (S.screen === 'play' && S.level === 'stage' ? S.pending.stars : 0);
    var ca = S.save.carrots + (S.screen === 'play' && S.level === 'stage' ? S.pending.carrots : 0);
    $('stat-stars').innerHTML = '⭐ <b>' + fmt(st) + '</b>';
    $('stat-carrots').innerHTML = '🥕 <b>' + fmt(ca) + '</b>';
    var locked = MC.STICKERS.length - S.save.stickers.length;
    var can = Math.min(locked, Math.floor(S.save.stars / MC.STICKER_COST));
    var badge = $('book-badge');
    if (S.screen === 'home' && can > 0) { badge.hidden = false; badge.textContent = String(can); }
    else { badge.hidden = true; }
    var sb = $('btn-sound');
    sb.textContent = S.save.muted ? '🔇' : '🔊';
    sb.setAttribute('aria-label', S.save.muted ? '소리 켜기' : '소리 끄기');
    Sound.muted = !!S.save.muted;
  }

  function renderHomeProgress() {
    MC.MODE_ORDER.forEach(function (m) {
      var el = document.querySelector('[data-progress="' + m + '"]');
      if (!el) return;
      var unlocked = S.save.progress[m];
      var any = S.save.stageBest[m].some(function (v) { return v > 0; });
      var done = S.save.stageBest[m].every(function (v) { return v > 0; });
      if (done) el.textContent = '모든 단계 완료 🏆';
      else if (unlocked > 1) el.textContent = unlocked + '단계 도전!';
      else if (any) el.textContent = '2단계 도전!';
      else el.textContent = '1단계부터';
    });
  }

  function renderHome() {
    renderHomeProgress();
    refreshHUD();
  }

  // =====================================================================
  // 4. 화면 전환
  // =====================================================================
  function showScreen(name) {
    S.screen = name;
    ['home', 'play', 'result'].forEach(function (n) {
      var el = $('screen-' + n);
      if (el) el.hidden = (n !== name);
    });
    refreshHUD();
  }

  function goHome() {
    S.token++;
    S.answering = false; S.hinting = false; S.rounds = []; S.pending = { stars: 0, carrots: 0 };
    S.questions = []; S.qi = 0;
    hideHint();
    closeModal('book'); closeModal('stages');
    showScreen('home');
    renderHome();
  }

  // =====================================================================
  // 5. 문제 그리기
  // =====================================================================
  function currentQuestion() { return S.questions[S.qi] || null; }

  function itemSize(n) {
    if (n <= 4) return 76;
    if (n <= 8) return 66;
    if (n <= 12) return 56;
    return 46;
  }

  function plateItemSize(n, base) {
    var b = base || 118;
    var cols = Math.ceil(Math.sqrt(Math.max(1, n)));
    return Math.max(11, Math.min(34, Math.floor(b / cols) - 3));
  }

  function itemsHTML(count, key, itemId, size) {
    var out = '';
    for (var i = 0; i < count; i++) {
      out += '<button class="item" type="button" data-hint="' + key + '" data-countable="1" ' +
        'style="--sz:' + size + 'px" aria-label="' + (i + 1) + '번째 그림">' + itemArt(itemId) + '</button>';
    }
    return out;
  }

  function visualHTML(q) {
    var d = q.data;
    if (q.style === 'items') {
      return '<div class="items" style="--sz:' + itemSize(d.n) + 'px">' + itemsHTML(d.n, 'items', d.item, itemSize(d.n)) + '</div>';
    }
    if (q.style === 'baskets') {
      var sz = d.a + d.b > 12 ? 38 : 48;
      return '<div class="baskets">' +
        '<div class="basket"><span class="basket-label">왼쪽</span><div class="basket-items">' +
        itemsHTML(d.a, 'A', d.item, sz) + '</div><div class="basket-tray"></div></div>' +
        '<div class="basket"><span class="basket-label">오른쪽</span><div class="basket-items">' +
        itemsHTML(d.b, 'B', d.item, sz) + '</div><div class="basket-tray"></div></div>' +
        '</div>';
    }
    if (q.style === 'sequence') {
      var out = '<div class="sequence">';
      for (var i = 0; i < d.nums.length; i++) {
        if (i === d.blank) out += '<div class="seq-chip blank" data-hint="seq" data-countable="0">?</div>';
        else out += '<div class="seq-chip" data-hint="seq" data-countable="0">' + d.nums[i] + '</div>';
      }
      return out + '</div>';
    }
    if (q.style === 'symbol') {
      return '<div class="symbol-wrap">' +
        '<div class="symbol-row">' +
        '<div class="symbol-num">' + d.a + '</div>' +
        '<div class="symbol-box">?</div>' +
        '<div class="symbol-num">' + d.b + '</div>' +
        '</div>' +
        '<div class="dot-rows">' +
        '<div class="dot-col">' + dots(d.a, 'dotsA') + '</div>' +
        '<div class="dot-col">' + dots(d.b, 'dotsB') + '</div>' +
        '</div></div>';
    }
    if (q.style === 'tenframe') {
      var cells = '';
      for (var c = 0; c < 10; c++) {
        if (d.sub === 'split') {
          if (c < d.n) {
            cells += '<div class="ten-cell filled" data-hint="filled" data-countable="1">' + ART.jelly('#ffb3c7') + '</div>';
          } else {
            cells += '<div class="ten-cell filled group-b" data-hint="rest" data-countable="1">' + ART.jelly('#8fdcc0') + '</div>';
          }
        } else if (c < d.n) {
          cells += '<div class="ten-cell filled" data-hint="filled" data-countable="1">' + ART.jelly('#ffb3c7') + '</div>';
        } else {
          cells += '<div class="ten-cell" data-hint="empty" data-countable="1"></div>';
        }
      }
      var eq = '';
      if (d.sub === 'equation') eq = '<div class="ten-eq"><b>' + d.n + '</b> + <b>?</b> = <b>10</b></div>';
      if (d.sub === 'split') eq = '<div class="ten-eq"><b>10</b> = <b>' + d.n + '</b> + <b>?</b></div>';
      return '<div class="tenframe-wrap"><div class="tenframe">' + cells + '</div>' + eq + '</div>';
    }
    if (q.style === 'plates') {
      var sa = plateItemSize(d.a);
      var sb = plateItemSize(d.b);
      return '<div class="plates" id="plates">' +
        '<div class="plate-row">' +
        '<div class="plate-wrap"><div class="plate">' +
        itemsHTML(d.a, 'left', 'cookie', sa) + '</div></div>' +
        '<span class="plate-plus">+</span>' +
        '<div class="plate-wrap"><div class="plate">' +
        itemsHTML(d.b, 'right', 'cookie', sb) + '</div></div>' +
        '</div>' +
        '<div id="merge-slot"></div>' +
        '</div>';
    }
    if (q.style === 'balloons') {
      var n = d.n, k = d.k;
      var sz = n <= 8 ? 54 : (n <= 14 ? 44 : 36);
      var remain = n - k;
      var out2 = '<div class="balloons" style="--sz:' + sz + 'px">';
      for (var b = 0; b < n; b++) {
        var isRemain = b < remain;
        out2 += '<div class="balloon' + (isRemain ? '' : ' gone') + '" data-hint="' + (isRemain ? 'remain' : 'gone') +
          '" data-countable="' + (isRemain ? '1' : '0') + '">' + ART.balloon() + '</div>';
      }
      out2 += '</div>';
      return out2;
    }
    return '';
  }

  function dots(n, key) {
    var out = '';
    for (var i = 0; i < n; i++) {
      out += '<span class="dot" data-hint="' + key + '" data-countable="0"></span>';
    }
    return out;
  }

  function renderQuestion() {
    var q = currentQuestion();
    if (!q) return;
    S.answering = false;
    S.hinting = false;
    S.firstTry = true;
    S.tapState = {};
    hideHint();

    var mode = MC.MODES.filter(function (m) { return m.key === S.mode; })[0];
    $('play-mode').textContent = S.level === 'endless' ? '무한 놀이 🌈' : mode.title;
    $('play-stage').textContent = S.level === 'endless'
      ? (S.endlessSolved + '문제 풀었어요')
      : (S.stage + '단계 · ' + (S.qi + 1) + '/5');
    $('prompt').textContent = q.prompt;

    var dotsEl = $('play-dots');
    dotsEl.innerHTML = '';
    if (S.level === 'endless') {
      dotsEl.innerHTML = '<i class="done"></i><i class="now"></i>';
    } else {
      for (var i = 0; i < MC.Q_PER_STAGE; i++) {
        var d = document.createElement('i');
        if (i < S.qi) d.className = 'done';
        else if (i === S.qi) d.className = 'now';
        dotsEl.appendChild(d);
      }
    }

    var vis = $('visual');
    vis.innerHTML = visualHTML(q);
    renderOptions(q);
    lockOptions(false);
  }

  function renderOptions(q) {
    var box = $('options');
    var cols = q.options.length === 2 ? 2 : (q.options.length === 3 ? 3 : (q.sub === 'basket' ? 3 : 2));
    box.className = 'options cols-' + cols;
    box.innerHTML = '';
    q.options.forEach(function (o, idx) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt' + (o.kind === 'side' ? ' side' : (o.kind === 'symbol' ? ' symbol' : ''));
      b.dataset.value = String(o.v);
      b.dataset.idx = String(idx);
      b.textContent = o.label;
      b.addEventListener('click', function () { choose(b, o); });
      box.appendChild(b);
    });
  }

  function lockOptions(locked) {
    $$('#options .opt').forEach(function (b) { b.classList.toggle('locked', locked); });
  }

  function appendBadge(el, n) {
    var badge = el.querySelector('.cnt');
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'cnt';
      el.appendChild(badge);
    }
    badge.textContent = String(n);
    el.classList.add('counted');
  }

  function clearCounts() {
    $$('#visual .cnt').forEach(function (b) { b.remove(); });
    $$('#visual .counted').forEach(function (e) { e.classList.remove('counted'); });
    $$('#visual [data-counted="1"]').forEach(function (e) { e.dataset.counted = '0'; });
    S.tapState = {};
  }

  function hideHint() {
    var h = $('hint-bubble');
    if (h) h.hidden = true;
  }

  function showHintText(text) {
    var h = $('hint-bubble');
    $('hint-text').textContent = text;
    h.hidden = false;
  }

  // 그림 톡톡 세기
  function onVisualTap(e) {
    if (S.screen !== 'play' || S.hinting) return;
    var el = e.target.closest('[data-hint]');
    if (!el || el.dataset.countable === '0') return;
    if (el.dataset.counted === '1') return;
    var key = el.dataset.hint;
    S.tapState[key] = (S.tapState[key] || 0) + 1;
    appendBadge(el, S.tapState[key]);
    el.dataset.counted = '1';
    Sound.tick(S.tapState[key]);
  }

  // =====================================================================
  // 6. 정답 · 다정한 힌트
  // =====================================================================
  function choose(btn, opt) {
    if (S.answering || S.hinting) return;
    Sound.init();
    var q = currentQuestion();
    if (!q) return;
    if (String(opt.v) === String(q.answer)) onCorrect(btn, q);
    else onWrong(btn, q);
  }

  function onCorrect(btn, q) {
    S.answering = true;
    btn.classList.add('correct');
    lockOptions(true);
    Sound.correct();
    var first = S.firstTry;
    var rewardStars = MC.STAR_PER_CORRECT + (first ? MC.STAR_FIRST_TRY_BONUS : 0);
    var rewardCarrots = MC.CARROT_PER_CORRECT;
    S.streak += 1;

    if (S.level === 'stage') {
      S.rounds.push({ firstTry: first });
      S.pending.stars += rewardStars;
      S.pending.carrots += rewardCarrots;
      refreshHUD();
    } else {
      S.endlessSolved += 1;
      var rw = MC.endlessReward(S.endlessSolved);
      MC.recordEndless(S.save, rw);
      persist();
      refreshHUD();
      if (rw.bonus > 0) toast('보너스 별 ' + rw.bonus + '개! 🌟');
      $('play-stage').textContent = S.endlessSolved + '문제 풀었어요';
    }

    if (S.streak >= 3 && S.streak % 3 === 0) {
      praise();
    } else {
      Sound.star();
      burst(14);
    }

    celebrateVisual(q);

    var waitMs = 950;
    if (q.style === 'tenframe' && (q.data.sub === 'fill' || q.data.sub === 'equation')) {
      waitMs = 1020 + (10 - q.data.n) * 90;
    } else if (q.style === 'tenframe') {
      waitMs = 1250;
    } else if (q.style === 'plates') {
      waitMs = 1450;
    }
    var token = S.token;
    setTimeout(function () {
      if (token !== S.token) return;
      advance();
    }, Math.max(60, waitMs / Math.max(1, S.speed)));
  }

  function onWrong(btn, q) {
    S.answering = true;
    S.firstTry = false;
    S.streak = 0;
    btn.classList.add('wrong');
    lockOptions(true);
    Sound.soft();
    setTimeout(function () {
      if (S.screen !== 'play') return;
      btn.classList.remove('wrong');
    }, Math.max(50, 460 / Math.max(1, S.speed)));
    runHint(q);
  }

  function celebrateVisual(q) {
    if (q.style === 'plates') {
      var plates = $('plates');
      if (plates) {
        plates.classList.add('merge');
        $$('#plates .plate').forEach(function (p) {
          var its = $$('.item', p);
          its.forEach(function (it, i) {
            it.style.transition = 'transform .42s ease ' + (i * 25) + 'ms, opacity .42s ease';
            it.style.transform = 'translateY(-24px) scale(1.08)';
          });
        });
        var slot = $('merge-slot');
        if (slot && !slot.firstChild) {
          setTimeout(function () {
            var wrap = document.createElement('div');
            wrap.className = 'merged-plate';
            wrap.innerHTML = '<div class="plate big">' +
              itemsHTML(q.answer, 'total', 'cookie', plateItemSize(q.answer, 88)) +
              '</div><span class="merge-badge">🍪 모두 ' + q.answer + '개!</span>';
            slot.appendChild(wrap);
            Sound.star();
          }, 260 / Math.max(1, S.speed));
        }
      }
    }
    if (q.style === 'balloons') {
      var gone = $$('#visual .balloon.gone');
      gone.forEach(function (b, i) {
        setTimeout(function () { b.classList.add('popped'); Sound.pop(); }, i * 90 / Math.max(1, S.speed));
      });
    }
    if (q.style === 'tenframe') {
      tenCelebrate(q);
    }
  }

  function tenCelebrate(q) {
    var wrap = document.querySelector('#visual .tenframe-wrap');
    if (!wrap) return;
    if (q.data.sub === 'fill' || q.data.sub === 'equation') {
      var empties = $$('#visual .ten-cell[data-hint="empty"]');
      empties.forEach(function (c, i) {
        setTimeout(function () {
          c.innerHTML = ART.jelly('#8fdcc0');
          c.classList.add('filled', 'group-b');
          c.removeAttribute('data-hint');
          c.classList.add('glow');
          Sound.tap();
          setTimeout(function () { c.classList.remove('glow'); }, 380);
        }, i * 90 / Math.max(1, S.speed));
      });
      setTimeout(function () {
        if (!wrap.querySelector('.ten-done')) {
          var d = document.createElement('div');
          d.className = 'ten-done';
          d.textContent = '10 완성! 🎉';
          wrap.appendChild(d);
          Sound.star();
        }
      }, (empties.length * 90 + 140) / Math.max(1, S.speed));
    } else {
      $$('#visual .ten-cell').forEach(function (c, i) {
        setTimeout(function () {
          c.classList.add('glow');
          setTimeout(function () { c.classList.remove('glow'); }, 380);
        }, i * 45 / Math.max(1, S.speed));
      });
      setTimeout(function () {
        if (!wrap.querySelector('.ten-done')) {
          var d = document.createElement('div');
          d.className = 'ten-done';
          d.textContent = '10 = ' + q.data.n + ' + ' + q.answer;
          wrap.appendChild(d);
          Sound.star();
        }
      }, 520 / Math.max(1, S.speed));
    }
  }

  async function runHint(q) {
    var token = S.token;
    S.hinting = true;
    showHintText(q.hint.text);
    if (q.style === 'symbol') {
      $$('#visual .dot-col').forEach(function (c) { c.classList.add('reveal'); });
    }
    await delay(700);
    if (token !== S.token) return;

    clearCounts();
    var num = 0;
    for (var gi = 0; gi < q.hint.groups.length; gi++) {
      var g = q.hint.groups[gi];
      if (g.restart) num = 0;
      var els = $$('#visual [data-hint="' + g.key + '"]').slice(0, g.count);
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        num += 1;
        if (g.numbers !== false) appendBadge(el, num);
        el.classList.add('glow');
        Sound.tick(g.restart ? num : num);
        await delay(MC.HINT_STEP_MS);
        if (token !== S.token) return;
        el.classList.remove('glow');
      }
    }
    await delay(460);
    if (token !== S.token) return;
    hideHint();
    S.hinting = false;
    S.answering = false;
    lockOptions(false);
  }

  // =====================================================================
  // 7. 진행 · 결과
  // =====================================================================
  function advance() {
    if (S.level === 'endless') {
      S.qi += 1;
      S.questions = [MC.endlessQuestion(S.endlessSolved, (S.endlessSeedBase + S.qi * 7919) >>> 0)];
      S.qi = 0;
      renderQuestion();
      return;
    }
    if (S.qi + 1 < S.questions.length) {
      S.qi += 1;
      renderQuestion();
    } else {
      finishStage();
    }
  }

  function startStage(mode, stage) {
    S.token++;
    S.mode = mode;
    S.stage = Math.max(1, Math.min(MC.STAGES, stage || 1));
    S.level = 'stage';
    S.qi = 0;
    S.rounds = [];
    S.pending = { stars: 0, carrots: 0 };
    S.streak = 0;
    S.endlessSolved = 0;
    S.questions = MC.genStage(mode, S.stage, S.seed).questions;
    closeModal('stages'); closeModal('book');
    showScreen('play');
    renderQuestion();
  }

  function startEndless() {
    S.token++;
    S.level = 'endless';
    S.mode = 'count';
    S.stage = 1;
    S.qi = 0;
    S.rounds = [];
    S.pending = { stars: 0, carrots: 0 };
    S.streak = 0;
    S.endlessSolved = 0;
    S.endlessSeedBase = (S.seed + Date.now()) >>> 0;
    S.questions = [MC.endlessQuestion(0, S.endlessSeedBase)];
    closeModal('stages'); closeModal('book');
    showScreen('play');
    renderQuestion();
  }

  function finishStage() {
    $$('.praise').forEach(function (p) { p.remove(); });
    var res = MC.recordStage(S.save, S.mode, S.stage, S.rounds);
    S.pending = { stars: 0, carrots: 0 };
    persist();
    refreshHUD();
    renderHomeProgress();

    var firsts = S.rounds.filter(function (r) { return r.firstTry; }).length;
    var title, sub;
    if (firsts === 5) { title = '와! 최고야! 🌟'; sub = '다섯 문제를 한 번에 다 맞혔어요'; }
    else if (firsts >= 3) { title = '참 잘했어요! 💛'; sub = '다섯 문제를 끝까지 풀었어요'; }
    else { title = '끝까지 해냈어요! 🐰'; sub = '같이 세어 보며 다 풀었어요'; }
    $('result-title').textContent = title;
    $('result-sub').textContent = sub;

    var starsEl = $('result-stars');
    starsEl.innerHTML = '';
    S.rounds.forEach(function (r) {
      var sp = document.createElement('span');
      sp.textContent = r.firstTry ? '★' : '☆';
      sp.style.color = r.firstTry ? '#f5b93e' : '#e0cbb4';
      sp.style.textShadow = r.firstTry ? '0 1px 0 #e8a11f' : 'none';
      starsEl.appendChild(sp);
    });

    $('gain-stars').textContent = fmt(res.stars);
    $('gain-carrots').textContent = fmt(res.carrots);

    var nextBtn = $('btn-next');
    S.next = res.nextStage;
    if (res.nextStage) {
      nextBtn.textContent = '다음 단계 ▶';
      nextBtn.hidden = false;
    } else {
      nextBtn.textContent = '놀이터로';
      nextBtn.hidden = false;
    }

    S.screen = 'result';
    showScreen('result');
    Sound.clear();
    burst(60);
  }

  function praise() {
    var words = ['와! 최고야! 🌟', '대단해! 💛', '정말 잘했어! 🎉', '반짝반짝! ✨', '멋져요! 🐰'];
    var p = document.createElement('div');
    p.className = 'praise show';
    p.textContent = words[Math.floor(Math.random() * words.length)];
    document.body.appendChild(p);
    Sound.star();
    burst(40);
    setTimeout(function () { p.remove(); }, 1300);
  }

  // =====================================================================
  // 8. 스티커 북
  // =====================================================================
  function openBook(tab) {
    S.bookTab = tab || 'draw';
    renderBook();
    $('modal-book').hidden = false;
  }

  function closeModal(name) {
    var el = $('modal-' + name);
    if (el) el.hidden = true;
  }

  function renderBook() {
    $('book-stars').textContent = fmt(S.save.stars);
    $$('.book-tab').forEach(function (t) { t.classList.toggle('active', t.dataset.tab === S.bookTab); });
    $('tab-draw').hidden = S.bookTab !== 'draw';
    $('tab-board').hidden = S.bookTab !== 'board';
    renderStickerGrid();
    renderBoard();
  }

  function renderStickerGrid() {
    var grid = $('sticker-grid');
    grid.innerHTML = '';
    MC.STICKERS.forEach(function (st) {
      var owned = MC.stickerOwned(S.save, st.id);
      var cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'sticker-cell' + (owned ? '' : ' locked');
      cell.dataset.sticker = st.id;
      cell.setAttribute('aria-label', st.name + (owned ? ' 붙이기' : ' 뽑기 · 별 3개'));
      cell.innerHTML = stickerArt(st.id) +
        '<span class="sc-name">' + st.name + '</span>' +
        (owned ? '' : '<span class="sc-price">⭐' + MC.STICKER_COST + '</span>');
      cell.addEventListener('click', function () { onStickerTap(st, cell); });
      grid.appendChild(cell);
    });
  }

  function onStickerTap(st, cell) {
    Sound.init();
    if (MC.stickerOwned(S.save, st.id)) {
      var spot = freeSpot();
      var entry = MC.placeSticker(S.save, st.id, spot.x, spot.y);
      persist();
      S.bookTab = 'board';
      renderBook();
      setTimeout(function () {
        var el = document.querySelector('.placed[data-uid="' + entry.uid + '"]');
        if (el) el.classList.add('picked');
      }, 30);
      Sound.sticker();
      toast(st.name + ' 스티커를 붙였어요!');
      return;
    }
    var res = MC.unlockSticker(S.save, st.id);
    if (!res.ok) {
      if (res.reason === 'stars') {
        cell.classList.add('no-stars');
        setTimeout(function () { cell.classList.remove('no-stars'); }, 460);
        toast('별이 ' + res.need + '개 더 필요해요. 문제를 풀어 별을 모아 봐요!');
        Sound.soft();
      }
      return;
    }
    persist();
    refreshHUD();
    renderBook();
    Sound.sticker();
    burst(26);
    toast(st.name + ' 스티커를 뽑았어요! 🌟');
  }

  function freeSpot() {
    var spots = [
      [0.28, 0.30], [0.5, 0.26], [0.72, 0.32],
      [0.24, 0.58], [0.5, 0.54], [0.76, 0.58],
      [0.34, 0.78], [0.64, 0.78]
    ];
    for (var i = 0; i < spots.length; i++) {
      var p = spots[i];
      var taken = S.save.board.some(function (b) {
        return Math.abs(b.x - p[0]) < 0.1 && Math.abs(b.y - p[1]) < 0.1;
      });
      if (!taken) return { x: p[0], y: p[1] };
    }
    return { x: 0.2 + Math.random() * 0.6, y: 0.25 + Math.random() * 0.5 };
  }

  function renderBoard() {
    var items = $('board-items');
    items.innerHTML = '';
    S.save.board.forEach(function (b) {
      var el = document.createElement('div');
      el.className = 'placed';
      el.dataset.uid = String(b.uid);
      el.dataset.sticker = b.id;
      el.style.left = (b.x * 100).toFixed(2) + '%';
      el.style.top = (b.y * 100).toFixed(2) + '%';
      el.innerHTML = stickerArt(b.id);
      items.appendChild(el);
    });
    $('board-empty').hidden = S.save.board.length > 0;
  }

  // 스티커 판 끌기
  function bindBoardDrag() {
    var board = $('sticker-board');
    var items = $('board-items');
    items.addEventListener('pointerdown', function (e) {
      var el = e.target.closest('.placed');
      if (!el) return;
      e.preventDefault();
      S.drag = { el: el, uid: Number(el.dataset.uid), moved: false, x: 0, y: 0 };
      el.classList.add('dragging');
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
    });
    items.addEventListener('pointermove', function (e) {
      if (!S.drag) return;
      var r = board.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width;
      var y = (e.clientY - r.top) / r.height;
      if (Math.abs(x - S.drag.x) + Math.abs(y - S.drag.y) > 0.02) S.drag.moved = true;
      S.drag.x = Math.max(0.04, Math.min(0.96, x));
      S.drag.y = Math.max(0.04, Math.min(0.96, y));
      S.drag.el.style.left = (S.drag.x * 100).toFixed(2) + '%';
      S.drag.el.style.top = (S.drag.y * 100).toFixed(2) + '%';
    });
    function endDrag() {
      if (!S.drag) return;
      var d = S.drag;
      d.el.classList.remove('dragging');
      if (d.moved) {
        MC.moveSticker(S.save, d.uid, d.x, d.y);
        persist();
        Sound.tap();
      } else {
        MC.removeSticker(S.save, d.uid);
        persist();
        Sound.pop();
        toast('스티커를 뗐어요');
        renderBoard();
      }
      S.drag = null;
    }
    items.addEventListener('pointerup', endDrag);
    items.addEventListener('pointercancel', endDrag);
  }

  // =====================================================================
  // 9. 단계 고르기
  // =====================================================================
  function openStages(mode) {
    var m = MC.MODES.filter(function (x) { return x.key === mode; })[0];
    $('stage-title').textContent = m.title + ' · 단계';
    var grid = $('stage-grid');
    grid.innerHTML = '';
    for (var st = 1; st <= MC.STAGES; st++) {
      var unlocked = st <= S.save.progress[mode];
      var best = S.save.stageBest[mode][st - 1];
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'stage-btn' + (unlocked ? (best > 0 ? ' cleared' : '') : ' locked');
      b.dataset.stage = String(st);
      b.innerHTML = (unlocked ? String(st) : '🔒') +
        (unlocked ? '<span class="sb-stars">' + (best > 0 ? '⭐' + best : '　') + '</span>' : '');
      b.disabled = !unlocked;
      b.addEventListener('click', function () {
        var stage = Number(this.dataset.stage);
        startStage(mode, stage);
      });
      grid.appendChild(b);
    }
    $('modal-stages').hidden = false;
  }

  // =====================================================================
  // 10. 꽃가루
  // =====================================================================
  var Conf = { cv: null, ctx: null, parts: [], raf: 0, dpr: 1 };

  function initConfetti() {
    Conf.cv = $('confetti');
    Conf.ctx = Conf.cv.getContext('2d');
    resizeConfetti();
    window.addEventListener('resize', resizeConfetti);
  }

  function resizeConfetti() {
    if (!Conf.cv) return;
    Conf.dpr = Math.min(2, window.devicePixelRatio || 1);
    Conf.cv.width = Math.floor(window.innerWidth * Conf.dpr);
    Conf.cv.height = Math.floor(window.innerHeight * Conf.dpr);
    Conf.cv.style.width = window.innerWidth + 'px';
    Conf.cv.style.height = window.innerHeight + 'px';
  }

  var CONF_COLORS = ['#ff9db2', '#ffd166', '#8fdcc0', '#9ccdf5', '#c9b6f0', '#ffb26b'];

  function burst(n) {
    if (!Conf.ctx) return;
    var w = window.innerWidth, h = window.innerHeight;
    for (var i = 0; i < n; i++) {
      Conf.parts.push({
        x: w * (0.2 + Math.random() * 0.6),
        y: h * (0.22 + Math.random() * 0.2),
        vx: (Math.random() - 0.5) * 5.2,
        vy: -2.4 - Math.random() * 3.6,
        g: 0.12 + Math.random() * 0.06,
        s: 4 + Math.random() * 6,
        r: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.25,
        c: CONF_COLORS[Math.floor(Math.random() * CONF_COLORS.length)],
        life: 1
      });
    }
    if (!Conf.raf) Conf.raf = requestAnimationFrame(confTick);
  }

  function confTick() {
    var ctx = Conf.ctx;
    ctx.clearRect(0, 0, Conf.cv.width, Conf.cv.height);
    var alive = 0;
    for (var i = 0; i < Conf.parts.length; i++) {
      var p = Conf.parts[i];
      if (p.life <= 0) continue;
      p.vy += p.g;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      p.life -= 0.008;
      if (p.life <= 0 || p.y > window.innerHeight + 40) continue;
      alive++;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.translate(p.x * Conf.dpr, p.y * Conf.dpr);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.s * Conf.dpr / 2, -p.s * Conf.dpr / 4, p.s * Conf.dpr, p.s * Conf.dpr / 2);
      ctx.restore();
    }
    Conf.parts = Conf.parts.filter(function (p) { return p.life > 0 && p.y <= window.innerHeight + 40; });
    if (alive > 0) Conf.raf = requestAnimationFrame(confTick);
    else { Conf.raf = 0; ctx.clearRect(0, 0, Conf.cv.width, Conf.cv.height); }
  }

  function clearFx() {
    Conf.parts = [];
    if (Conf.raf) { cancelAnimationFrame(Conf.raf); Conf.raf = 0; }
    if (Conf.ctx) Conf.ctx.clearRect(0, 0, Conf.cv.width, Conf.cv.height);
    $$('.praise').forEach(function (p) { p.remove(); });
    var t = $('toast');
    if (t) t.hidden = true;
  }

  // =====================================================================
  // 11. 토스트
  // =====================================================================
  var toastTimer = 0;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2100);
  }

  // =====================================================================
  // 12. 이벤트 연결
  // =====================================================================
  function bindEvents() {
    $$('.mode-card').forEach(function (card) {
      card.addEventListener('click', function () {
        Sound.init();
        openStages(card.dataset.mode);
      });
    });
    $('btn-endless').addEventListener('click', function () { Sound.init(); startEndless(); });
    $('btn-book').addEventListener('click', function () { Sound.init(); openBook('draw'); });
    $('btn-help').addEventListener('click', function () { $('modal-help').hidden = false; });

    $('btn-home').addEventListener('click', function () {
      if (S.screen === 'play') {
        if (S.level === 'endless') {
          S.save.best = Math.max(S.save.best, S.endlessSolved);
          persist();
          var n = S.endlessSolved;
          goHome();
          toast('무한 놀이에서 ' + n + '문제를 풀었어요! 🌈');
          return;
        }
        toast('놀이를 잠시 멈췄어요. 다시 이어서 놀 수 있어요!');
      }
      goHome();
    });
    $('btn-play-back').addEventListener('click', function () {
      if (S.level === 'endless') {
        S.save.best = Math.max(S.save.best, S.endlessSolved);
        persist();
        var n = S.endlessSolved;
        goHome();
        toast('무한 놀이에서 ' + n + '문제를 풀었어요! 🌈');
        return;
      }
      goHome();
      toast('놀이를 잠시 멈췄어요.');
    });

    $('btn-retry').addEventListener('click', function () {
      if (S.level === 'endless') startEndless();
      else startStage(S.mode, S.stage);
    });
    $('btn-next').addEventListener('click', function () {
      if (S.next) startStage(S.mode, S.next);
      else goHome();
    });
    $('btn-to-home').addEventListener('click', function () { goHome(); });

    $('btn-sound').addEventListener('click', function () {
      S.save.muted = !S.save.muted;
      Sound.muted = S.save.muted;
      if (!S.save.muted) { Sound.init(); Sound.tap(); }
      persist();
      refreshHUD();
    });

    $$('.book-tab').forEach(function (t) {
      t.addEventListener('click', function () {
        S.bookTab = t.dataset.tab;
        renderBook();
      });
    });
    $('btn-board-clear').addEventListener('click', function () {
      if (!S.save.board.length) { toast('아직 붙인 스티커가 없어요'); return; }
      var n = MC.clearBoard(S.save);
      persist();
      renderBoard();
      Sound.pop();
      toast(n + '개 스티커를 모두 치웠어요');
    });

    $$('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { closeModal(b.dataset.close); });
    });
    $$('.modal').forEach(function (m) {
      m.addEventListener('click', function (e) {
        if (e.target === m) m.hidden = true;
      });
    });

    $('visual').addEventListener('click', onVisualTap);
    bindBoardDrag();
  }

  // =====================================================================
  // 13. 부팅
  // =====================================================================
  function boot() {
    S.save = loadSave();
    Sound.muted = !!S.save.muted;
    $('mascot').innerHTML = MASCOT;
    $('result-mascot').innerHTML = MASCOT;
    $$('[data-art]').forEach(function (el) {
      var fn = MODE_ART[el.dataset.art];
      if (fn) el.innerHTML = fn();
    });
    initConfetti();
    bindEvents();
    renderHome();
    showScreen('home');
  }

  // =====================================================================
  // 14. 검증용 인터페이스 (MATH_TEST)
  // =====================================================================
  window.MATH_TEST = {
    state: function () {
      return {
        screen: S.screen, mode: S.mode, stage: S.stage, level: S.level,
        qi: S.qi, answering: S.answering, hinting: S.hinting,
        rounds: S.rounds.slice(), pending: { stars: S.pending.stars, carrots: S.pending.carrots },
        streak: S.streak, endlessSolved: S.endlessSolved, firstTry: S.firstTry
      };
    },
    flags: function () {
      return { answering: S.answering, hinting: S.hinting, screen: S.screen, qi: S.qi, level: S.level, streak: S.streak };
    },
    seed: function (n) { S.seed = n >>> 0; },
    speed: function (v) { S.speed = Math.max(1, Number(v) || 1); },
    reset: function () {
      S.save = MC.newSave();
      persist();
      goHome();
      renderHome();
    },
    setSave: function (obj) {
      S.save = MC.sanitizeSave(obj);
      persist();
      renderHome();
    },
    getSave: function () { return JSON.parse(JSON.stringify(S.save)); },
    genStage: function (m, st, seed) { return MC.genStage(m, st, seed); },
    endlessQuestion: function (solved, seed) { return MC.endlessQuestion(solved, seed); },
    validateQuestion: function (q) { return MC.validateQuestion(q); },
    selfCheck: function () { return MC.selfCheck(); },
    question: function () { return currentQuestion(); },
    optionCount: function () { return $$('#options .opt').length; },
    startStage: function (m, st) { startStage(m, st); },
    startEndless: function () { startEndless(); },
    tapIndex: function (i) {
      var b = $$('#options .opt')[i];
      if (b) b.click();
      return !!b;
    },
    answerCorrect: function () {
      var q = currentQuestion();
      if (!q) return -1;
      for (var i = 0; i < q.options.length; i++) {
        if (String(q.options[i].v) === String(q.answer)) { this.tapIndex(i); return i; }
      }
      return -1;
    },
    answerWrong: function () {
      var q = currentQuestion();
      if (!q) return -1;
      for (var i = 0; i < q.options.length; i++) {
        if (String(q.options[i].v) !== String(q.answer)) { this.tapIndex(i); return i; }
      }
      return -1;
    },
    hintVisible: function () { return !$('hint-bubble').hidden; },
    hintText: function () { return $('hint-text').textContent; },
    hintNumbers: function () {
      return $$('#visual .cnt').map(function (e) { return Number(e.textContent); });
    },
    countedCount: function () { return $$('#visual .counted').length; },
    layout: function () {
      var rect = function (el) {
        var r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, right: r.right };
      };
      return {
        hud: rect($('play-hud')),
        prompt: rect($('prompt')),
        visual: rect($('visual')),
        options: rect($('options')),
        opts: $$('#options .opt').map(rect),
        viewport: { w: window.innerWidth, h: window.innerHeight }
      };
    },
    openBook: function (tab) { openBook(tab); },
    closeBook: function () { closeModal('book'); },
    bookTab: function (tab) { S.bookTab = tab; renderBook(); },
    drawSticker: function (id) {
      var cell = document.querySelector('.sticker-cell[data-sticker="' + id + '"]');
      if (cell) cell.click();
      return !!cell;
    },
    stickerCells: function () {
      return $$('.sticker-cell').map(function (c) {
        return { id: c.dataset.sticker, locked: c.classList.contains('locked') };
      });
    },
    boardInfo: function () {
      return {
        emptyHidden: $('board-empty').hidden,
        items: $$('#board-items .placed').map(function (el) {
          return { uid: Number(el.dataset.uid), id: el.dataset.sticker, left: el.style.left, top: el.style.top };
        })
      };
    },
    placeOnBoard: function (id, x, y) {
      var e = MC.placeSticker(S.save, id, x, y);
      persist();
      renderBoard();
      return e;
    },
    moveOnBoard: function (uid, x, y) {
      var e = MC.moveSticker(S.save, uid, x, y);
      persist();
      renderBoard();
      return e;
    },
    boardEls: function () { return $$('#board-items .placed').length; },
    screen: function () { return S.screen; },
    isHidden: function (id) { return !!$(id).hidden; },
    modalOpen: function (name) { return !$('modal-' + name).hidden; },
    openStages: function (m) { openStages(m); },
    stageButtons: function () {
      return $$('#stage-grid .stage-btn').map(function (b) {
        return { stage: Number(b.dataset.stage), locked: b.classList.contains('locked') };
      });
    },
    closeStages: function () { closeModal('stages'); },
    clearFx: clearFx,
    finishNow: function () { if (S.level === 'stage') finishStage(); },
    advanceNow: function () { advance(); }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
