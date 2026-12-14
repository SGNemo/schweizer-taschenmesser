/* Planner day look – the app shell around the planner mock: desktop sidebar (group „Planen“ open, „Planer“ current),
   top bar, the standard page head („PLANEN · Planer“ + the head figure, ⋯, gear); phone: top bar, the module pills row,
   bottom bar with the plus. Drawn after web/.screens/planner-day-look/ist/planner-thu-*.png. Adapted (copied, not imported)
   from ../../living-scenes/mockups/shell.js. Real elements (a, button) so the stimulus counts compare with the app's.
   window.Shell = { page(content, o) → html, params() } ; o = { figure: [big, small] | null } */
(function () {
  var I = window.Icons;
  function params() { var q = new URLSearchParams(location.search), o = {}; q.forEach(function (v, k) { o[k] = v; }); return o; }
  function nav(name, icon, hue, o) {
    o = o || {};
    return '<a class="navItem' + (o.on ? ' on' : '') + '" href="#"' + (o.on ? ' aria-current="page"' : '') + ' data-hue="' + hue + '"><span class="navIc">' + I.icon(icon, 18) + '</span>' + name +
      (o.pin ? '<span class="pin">' + I.icon('pin', 14) + '</span>' : '') + '</a>';
  }
  function side() {
    var g = function (n) { return '<button class="navGroup" type="button"><span class="eyebrow">' + n + '</span>' + I.icon('chevronRight', 16) + '</button>'; };
    return '<aside class="side" aria-label="Navigation"><a class="brand" href="#"><span class="logo"><i></i>NEMO</span></a>' +
      '<p class="eyebrow sideLabel">Favoriten</p><div class="favs"><a href="#" aria-label="Kalender" data-hue="sky">' + I.icon('calendar', 18) + '</a><a href="#" aria-label="ToDos" data-hue="moss">' + I.icon('checklist', 18) + '</a><a href="#" aria-label="Geld" data-hue="teal">' + I.icon('wallet', 18) + '</a></div>' +
      '<a class="navHome" href="#">' + I.icon('home', 18) + 'Übersicht</a>' +
      '<div class="navOpen"><button class="navGroup open" type="button" aria-expanded="true"><span class="eyebrow">Planen</span>' + I.icon('chevronDown', 16) + '</button>' +
      nav('Kalender', 'calendar', 'sky', { pin: 1 }) + nav('Planer', 'planner', 'indigo', { on: 1 }) + nav('ToDos', 'checklist', 'moss', { pin: 1 }) + nav('Gewohnheiten', 'target', 'violet') +
      nav('Zeiterfassung', 'clock', 'teal') + nav('Wetter', 'cloudSun', 'cobalt') + nav('Uhr', 'globe', 'lime') + nav('Karten &amp; Orte', 'bookmark', 'ocean') + nav('Personen', 'users', 'orchid') + '</div>' +
      ['Geld', 'Haushalt', 'Wissen', 'Tresor', 'System'].map(g).join('') +
      '<div class="sideFoot"><a href="#">' + I.icon('grid', 16) + 'Modul-Bibliothek</a><a href="#">' + I.icon('settings', 16) + 'Einstellungen <i class="dotMark"></i></a><button type="button">' + I.icon('collapse', 16) + 'Einklappen</button></div></aside>';
  }
  function top() {
    return '<header class="top"><button class="search" type="button">' + I.icon('search', 16) + 'Suchen<kbd>Strg+K</kbd></button><span class="sp"></span><span class="dev">Dev</span>' +
      '<button class="btn" type="button">' + I.icon('plus', 16) + 'Neu</button><button class="btn ghost" type="button">' + I.icon('wrench', 18) + 'Werkzeuge</button><button class="iconBtn bell" type="button" aria-label="Mitteilungen, 8">' + I.icon('bell', 20) + '<b>8</b></button></header>' +
      '<header class="phoneTop"><a class="logoSq" href="#" aria-label="Nemo"><i></i></a><button class="search" type="button">' + I.icon('search', 16) + 'Suchen</button><button class="iconBtn" type="button" aria-label="Werkzeuge">' + I.icon('wrench', 20) + '</button><button class="iconBtn bell" type="button" aria-label="Mitteilungen, 8">' + I.icon('bell', 20) + '<b>8</b></button></header>';
  }
  function pills() {
    return '<nav class="pills" aria-label="Planen">' + ['Kalender', 'Planer', 'ToDos', 'Gewohnheiten', 'Zeiterfassung'].map(function (n) { return '<a href="#"' + (n === 'Planer' ? ' class="on" aria-current="page"' : '') + '>' + n + '</a>'; }).join('') + '</nav>';
  }
  function head(o) {
    var f = o.figure === undefined ? ['13 Min mehr als planbar', 'heute · 6 Dinge'] : o.figure;
    return '<div class="pageHead" data-hue="indigo"><span class="plate">' + I.icon('planner', 18) + '</span><div class="headText"><p class="eyebrow">Planen</p><h1>Planer</h1></div>' +
      (f ? '<p class="figure"><b>' + f[0] + '</b><span>' + f[1] + '</span></p>' : '<span class="sp"></span>') +
      '<button class="iconBtn sq" type="button" aria-label="Mehr zum Planer">' + I.icon('more', 18) + '</button><button class="iconBtn sq" type="button" aria-label="Einstellungen des Planers">' + I.icon('settings', 18) + '</button></div>';
  }
  function bottom() {
    return '<nav class="bottomBar" aria-label="Hauptnavigation"><a href="#">' + I.icon('home', 20) + 'Übersicht</a><a href="#" class="on" aria-current="page">' + I.icon('calendar', 20) + 'Planen</a>' +
      '<button type="button" class="new"><i>' + I.icon('plus', 20) + '</i>Ding</button><a href="#">' + I.icon('wallet', 20) + 'Geld</a><a href="#">' + I.icon('more', 20) + 'Mehr</a></nav>';
  }
  function page(content, o) {
    o = o || {};
    return '<div class="app">' + side() + '<div class="main">' + top() + '<main class="page' + (o.cls ? ' ' + o.cls : '') + '" id="main">' + head(o) + pills() + '<div class="pageBody">' + content + '</div></main></div></div>' + bottom() + (o.after || '');
  }
  window.Shell = { params: params, page: page };
})();
