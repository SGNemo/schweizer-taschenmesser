/* Planner day look – builders for the mock pages (invented data only): the day room and its states, the overview
   („Woche“), the pass „Einmal durchgehen“, the sheet „Tag abschließen“ and the „Heute“ card of the overview page.
   Behaviour: ../../planner-day-room/ (CONCEPT §1–§5, COPY, A11Y; decisions/plan-day-room.md). Needs icons.js; pictures need
   ../../weather-scenes-2/mockups/palette.js + scene.js and ../../living-scenes/mockups/world.js (Living.scene('way', …)).
   window.Room = { room(state) → html, STATES, overview(), pass(step), close(variant), card(variant, form), sky(phase), paint(), way } */
(function () {
  var I = window.Icons, ic = function (n, s) { return I.icon(n, s || 16); };
  var dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  function sky(phase) { return { theme: dark ? 'dark' : 'light', phase: phase || 'day', cond: phase === 'dusk' ? 'clear' : 'partly', season: 'autumn', moon: { illum: 0.62, waxing: true } }; }

  /* ---- picture slots: painted at their measured size (Living.scene('way', sky, data, { box })) ---- */
  var PICS = [];
  function pic(data, phase, cls) { PICS.push({ data: data, phase: phase }); return '<div class="pic' + (cls ? ' ' + cls : '') + '" data-pic="' + (PICS.length - 1) + '" aria-hidden="true"></div>'; }
  function paint(root) {
    (root || document).querySelectorAll('[data-pic]').forEach(function (el) {
      var p = PICS[+el.getAttribute('data-pic')], w = el.clientWidth, h = el.clientHeight;
      if (!w || !h || !window.Living) return;
      el.innerHTML = window.Living.scene('way', sky(p.phase), p.data, { box: [w, h] });
    });
  }
  function st(list, done) { return list.map(function (at, i) { return { at: at, done: i < done }; }); }
  /* the sample day: 2 things done in the morning, the next step at 0.2, five more laid end to end; now 10:20 ≈ 0.18 */
  var WAY = { stations: st([0.04, 0.1, 0.2, 0.3, 0.36, 0.42, 0.5, 0.6], 2), now: 0.18, allDone: false, closed: false };

  /* ---- the sample day (Donnerstag, 1. Oktober, now 10:20) ---- */
  var HERO = { t: 'Präsentation proben', icon: 'checklist', meta: 'Arbeit · fest · ~30 Min' };
  var LATER = [
    { t: 'Internet &amp; Telefon Küstennetz bezahlen', meta: 'Rechnung · Frist Do', min: '10 Min', tick: 1 },
    { t: 'Stadtwerke Musterstadt bezahlen', meta: 'Rechnung · Frist Do', min: '10 Min', tick: 1 },
    { t: 'Garantie prüfen', meta: 'Unterlagen · Cloud-Speicher 22', min: '15 Min', glyph: 'fileText' },
    { t: 'Geschenk für Paul Kaltenbach', meta: 'Personen', min: '20 Min', glyph: 'user' },
    { t: 'Bücher aussortieren', meta: 'ToDo', min: '25 Min', tick: 1 },
  ];
  var MORE = [
    { t: 'Fotos sichern', meta: 'ToDo', min: '15 Min', tick: 1 }, { t: 'Rezept abholen', meta: 'ToDo', min: '10 Min', tick: 1 },
    { t: 'Leergut wegbringen', meta: 'ToDo', min: '10 Min', tick: 1 }, { t: 'Hausverwaltung Nord bezahlen', meta: 'Rechnung · Frist Mo', min: '10 Min', tick: 1 },
    { t: 'Paket zurückschicken', meta: 'ToDo', min: '10 Min', tick: 1 }, { t: 'Elternbrief unterschreiben', meta: 'ToDo', min: '5 Min', tick: 1 },
  ];
  var FIXED = [['16:00–18:00', 'Steuerberatung', '2 h'], ['19:00–20:30', 'Elternabend Grundschule', '1 h 30']];
  var ROUT = { members: [{ t: 'Bett machen', done: 1 }, { t: 'Wasser trinken', meta: 'Gewohnheit · 3 von 8 Gläser' }, { t: 'Küche aufräumen' }, { t: 'Müll rausbringen' }], week: [{ t: 'Laufen', chip: '1 von 3' }], open: 3, done: 1 };
  var DONE = [['Formular ausfüllen', 'ToDo', 1], ['Zahnarztpraxis Dr. Beispiel bezahlen', 'Rechnung', 1], ['Bett machen', 'Routine', 0]];
  var OVER = ['13 Min mehr als planbar', 'heute · 6 Dinge'];
  var HINT_OVER = { cls: 'warn', icon: 'alert', text: 'Heute ist mehr geplant, als Zeit ist.', act: 'Rest verteilen' };

  function base() {
    return { date: 'Donnerstag, 1. Oktober', note: 'legt auf Do, 1. Okt.', today: true, figure: OVER, hint: HINT_OVER, hero: { kind: 'next', row: HERO },
      later: LATER, fixed: FIXED, routines: { open: false, data: ROUT }, done: { open: false, items: DONE }, way: WAY, phase: 'day' };
  }
  function mod(o) { var b = base(), k; for (k in o) b[k] = o[k]; return b; }
  var allDoneWay = { stations: st([0.04, 0.1, 0.2, 0.3, 0.36, 0.42, 0.5, 0.6], 8), now: 0.66, allDone: true, closed: false };
  var STATES = {
    viele: [ 'viele', 'die Beispieldaten', function () { return base(); } ],
    elf: [ 'viele · 11 Zeilen', 'Faltung nach sieben: „4 weitere“', function () { return mod({ later: LATER.concat(MORE), figure: ['1 h 40 mehr als planbar', 'heute · 12 Dinge'], way: { stations: st([0.04, 0.1, 0.2, 0.26, 0.3, 0.34, 0.38, 0.42, 0.46, 0.5, 0.54, 0.58, 0.62, 0.66], 2), now: 0.18, allDone: false } }); } ],
    leer: [ 'leer', 'nichts auf dem Tag (R10); der leere Weg', function () { return mod({ figure: null, hint: null, hero: { kind: 'empty', text: 'Noch nichts geplant. Eine Sache reicht.' }, later: [], fixed: [], routines: null, done: null, way: { stations: [], now: 0.18, allDone: false } }); } ],
    termine: [ 'nur Termine und Routinen', 'R10b, der Platz des nächsten Schritts nennt die Gruppe (G2b)', function () { return mod({ figure: null, hint: null, hero: { kind: 'group' }, later: [], done: null, way: { stations: [], now: 0.18, allDone: false } }); } ],
    eins: [ 'ein Ding', 'nur der nächste Schritt', function () { return mod({ figure: null, hint: null, later: [], way: { stations: st([0.04, 0.1, 0.2], 2), now: 0.18, allDone: false } }); } ],
    fertig: [ 'alles erledigt', 'Hinweis „Tag abschließen“, das Feuer brennt', function () { return mod({ figure: null, hint: { icon: 'check', text: 'Alles für heute ist geschafft.', act: 'Tag abschließen' }, hero: { kind: 'text', text: 'Alles erledigt. Zeit für etwas Schönes.' }, later: [],
      routines: { open: false, data: { members: ROUT.members, week: ROUT.week, open: 0, done: 4, all: 1 } },
      done: { open: false, items: DONE.concat([['Präsentation proben', 'ToDo', 1], ['Internet &amp; Telefon Küstennetz bezahlen', 'Rechnung', 1], ['Stadtwerke Musterstadt bezahlen', 'Rechnung', 1], ['Garantie prüfen', 'Unterlagen', 0], ['Geschenk für Paul Kaltenbach', 'Personen', 0], ['Bücher aussortieren', 'ToDo', 1]]) }, way: allDoneWay }); } ],
    frei: [ 'Tag frei', 'Hinweis „Heute ist frei.“ + „Zeitfenster setzen“', function () { return mod({ figure: null, hint: { icon: 'sun', text: 'Heute ist frei.', act: 'Zeitfenster setzen' }, hero: { kind: 'empty', text: 'Noch nichts geplant. Eine Sache reicht.' }, later: [], fixed: [], done: null, way: { stations: [], now: 0.18, allDone: false } }); } ],
    runde: [ 'Runde läuft', 'der nächste Schritt wird die Runde', function () { return mod({ hero: { kind: 'round', row: HERO } }); } ],
    andere: [ 'Runde eines anderen Dings läuft', 'Zeile über dem nächsten Schritt', function () { return mod({ run: { t: 'Bücher aussortieren', time: '12:40' } }); } ],
    spaeter: [ 'späterer Tag', 'Fr, 2. Okt.: ‹ da, kein Bild, kein „Anfangen“', function () { return mod({ date: 'Freitag, 2. Oktober', note: 'legt auf Fr, 2. Okt.', today: false, figure: null, hint: null,
      hero: { kind: 'next', row: { t: 'Reifenwechsel buchen', icon: 'checklist', meta: 'ToDo · 15 Min' } },
      later: [{ t: 'Paket zur Post bringen', meta: 'ToDo', min: '10 Min', tick: 1 }, { t: 'Fotos sichern', meta: 'ToDo', min: '15 Min', tick: 1 }, { t: 'Hausverwaltung Nord bezahlen', meta: 'Rechnung · Frist Mo', min: '10 Min', tick: 1 }],
      fixed: [['11:00–12:00', 'Friseur', '1 h'], ['13:00–15:00', 'Chor-Probe', '2 h']], routines: { open: false, data: { members: ROUT.members.slice(1), week: [], open: 3, done: 0 } }, done: null, way: null }); } ],
    spaeterleer: [ 'späterer Tag, leer', 'R10c', function () { return mod({ date: 'Freitag, 2. Oktober', note: 'legt auf Fr, 2. Okt.', today: false, figure: null, hint: null, hero: { kind: 'empty', text: 'Noch nichts auf diesem Tag.' }, later: [], fixed: [],
      routines: { open: false, data: { members: ROUT.members.slice(1), week: [], open: 3, done: 0 } }, done: null, way: null }); } ],
    zu: [ 'Tag abgeschlossen', '„Wieder aufmachen“; was blieb, steht weiter unter „Heute noch“', function () { return mod({ figure: null, hint: null, hero: { kind: 'closed' }, later: LATER.slice(2), phase: 'golden',
      done: { open: false, items: DONE.concat([['Präsentation proben', 'ToDo', 1], ['Internet &amp; Telefon Küstennetz bezahlen', 'Rechnung', 1], ['Stadtwerke Musterstadt bezahlen', 'Rechnung', 1]]) },
      routines: { open: false, data: { members: ROUT.members, week: ROUT.week, open: 1, done: 3 } },
      way: { stations: st([0.04, 0.1, 0.2, 0.3, 0.36, 0.42, 0.5, 0.6], 5), now: 0.85, allDone: false, closed: true } }); } ],
    abend: [ 'Abend (hinter dem Blatt)', 'Tagesende naht', function () { return mod({ figure: null, phase: 'golden', hint: { icon: 'sunset', text: 'Bald ist Tagesende.', act: 'Tag abschließen' }, hero: { kind: 'next', row: { t: 'Garantie prüfen', icon: 'fileText', meta: 'Unterlagen · Cloud-Speicher 22 · 15 Min' } }, later: LATER.slice(3),
      done: { open: false, items: DONE.concat([['Präsentation proben', 'ToDo', 1], ['Internet &amp; Telefon Küstennetz bezahlen', 'Rechnung', 1], ['Stadtwerke Musterstadt bezahlen', 'Rechnung', 1]]) },
      way: { stations: st([0.04, 0.1, 0.2, 0.3, 0.36, 0.42, 0.5, 0.6], 5), now: 0.85, allDone: false } }); } ],
    routinen: [ 'Routinen offen', 'die Gruppe aufgeklappt', function () { return mod({ routines: { open: true, data: ROUT } }); } ],
    geschafft: [ 'Geschafft offen', '„Wieder öffnen“, wo es erlaubt ist', function () { return mod({ done: { open: true, items: DONE } }); } ],
    fan: [ 'Fächer offen', 'der Fächer des nächsten Schritts, wie heute', function () { return mod({ fan: true }); } ],
    angebot: [ 'Angebot in der Routinen-Gruppe', 'einmalig, ✕ beendet es', function () { return mod({ routines: { open: false, offer: true, data: ROUT } }); } ],
  };

  /* ---- parts ---- */
  function tick(title, o) {
    o = o || {};
    return '<label class="tick' + (o.lg ? ' lg' : '') + (o.done ? ' done' : '') + '"><input type="checkbox" class="sr" aria-label="' + title.replace(/&amp;/g, '&') + ' erledigt"' + (o.done ? ' checked' : '') + '><i></i>' + (o.done ? ic('check', 14) : '') + '</label>';
  }
  function glyph(name) { return name === 'todo' ? '<span class="glyph todo" aria-hidden="true"><i></i></span>' : '<span class="glyph" aria-hidden="true">' + ic(name, 16) + '</span>'; }
  function more(t) { return '<button class="iconBtn" type="button" aria-label="Mehr zu ' + t + '">' + ic('more', 18) + '</button>'; }
  function lock(on, t) { return '<button class="iconBtn lock' + (on ? ' on' : '') + '" type="button" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="Fest an diesem Tag: ' + t + '">' + ic(on ? 'lock' : 'lockOpen', 16) + '</button>'; }
  function row(r) {
    var lead = r.tick ? tick(r.t) : glyph(r.glyph);
    return '<li class="row"><span class="lead">' + lead + '</span><div class="rowText"><p class="rowTitle">' + r.t + '</p><p class="rowMeta">' + r.meta + '<span class="minsPhone"> · ' + r.min + '</span></p></div>' +
      '<span class="mins">' + r.min + '</span><span class="rowEnd">' + lock(r.lock, r.t) + more(r.t) + '</span></li>';
  }
  function caps(id, text) { return '<h3 class="caps" id="' + id + '">' + text + '</h3>'; }

  function roomBar(s) {
    return '<div class="roomBar' + (s.today ? '' : ' withPrev') + '">' + (s.today ? '' : '<button class="iconBtn" type="button" aria-label="Voriger Tag">' + ic('chevronLeft', 20) + '</button>') +
      '<h2 id="roomDay" tabindex="-1">' + s.date + '</h2>' + (s.today ? '<span class="chip">Heute</span>' : '') +
      '<button class="iconBtn" type="button" aria-label="Nächster Tag">' + ic('chevronRight', 20) + '</button><span class="sp"></span>' +
      '<a class="btn ghost deskOnly" href="#">' + ic('weekGrid', 18) + 'Zur Woche</a><a class="iconBtn phoneOnly" href="#" aria-label="Zur Woche">' + ic('weekGrid', 20) + '</a>' +
      '<button class="iconBtn" type="button" aria-label="Mehr zu diesem Tag">' + ic('more', 20) + '</button></div>';
  }
  function hint(h) {
    return '<div class="hint' + (h.cls ? ' ' + h.cls : '') + '">' + ic(h.icon, 18) + '<p class="txt">' + h.text + ' <span class="dotSep">·</span><button class="textBtn" type="button">' + h.act + '</button></p>' +
      '<button class="iconBtn" type="button" aria-label="Hinweis ausblenden">' + ic('x', 18) + '</button></div>';
  }
  function heroActs(s, r, cls) {
    return '<div class="heroAct ' + cls + '">' + (s.today ? '<button class="btn primary" type="button" aria-label="' + r.t + ' anfangen, 5 Minuten">Anfangen · 5 Min</button>' : '') +
      '<button class="btn ghost" type="button" aria-expanded="' + (s.fan ? 'true' : 'false') + '">Mehr' + ic(s.fan ? 'chevronDown' : 'chevronDown', 16) + '</button>' + more(r.t) + '</div>';
  }
  function hero(s) {
    var h = s.hero, r = h.row, o = '<section class="sec" aria-labelledby="secNext">' + caps('secNext', 'Als Nächstes');
    if (s.run) o = '<div class="hint run">' + ic('timer', 18) + '<p class="txt">Läuft: ' + s.run.t + ' · <span class="tab">' + s.run.time + '</span> <span class="dotSep">·</span><a class="textBtn" href="#">Zur Runde</a></p></div>' + o;
    if (h.kind === 'empty' || h.kind === 'text') return o + '<div class="card hero"><p class="heroEmpty">' + h.text + '</p></div></section>';
    if (h.kind === 'closed') return o + '<div class="card hero"><div class="heroLine"><p class="heroEmpty">Tag abgeschlossen.</p><button class="btn ghost" type="button">Wieder aufmachen</button></div></div></section>';
    if (h.kind === 'group') return o + '<div class="card hero"><button class="groupLink" type="button" aria-controls="routinesList" aria-expanded="false">Routinen <span class="n">· 3 offen</span>' + ic('chevronRight', 20) + '</button><p class="heroSub">Heute stehen nur Termine und Routinen.</p></div></section>';
    var round = h.kind === 'round';
    o += '<div class="card hero"><div class="heroRow">' + tick(r.t, { lg: 1 }) + '<div class="heroText"><p class="heroTitle">' + r.t + '</p><p class="heroMeta">' + ic(r.icon, 14) + r.meta + '</p></div>' +
      (round ? '<div class="heroAct">' + more(r.t) + '</div>' : heroActs(s, r, 'atRow')) + '</div>' + (round ? '' : heroActs(s, r, 'under'));
    if (round) o += '<div class="round" role="group" aria-label="Runde"><p class="clock" aria-label="noch 12 Minuten 40">12:40</p><div class="progress" role="progressbar" aria-valuenow="58" aria-valuemin="0" aria-valuemax="100" aria-label="Runde"><i style="width:58%"></i></div>' +
      '<div class="roundAct"><button class="btn primary" type="button">Fertig</button><button class="btn" type="button">Pause</button><button class="btn" type="button" aria-label="5 Minuten mehr">+5</button><button class="btn ghost" type="button">Runde beenden</button></div></div>';
    if (s.fan) o += '<div class="fan"><p class="steps">3 Schritte · Folien durchgehen, Zeit stoppen, Fragen notieren</p><div class="fanLine"><a class="linkChip" href="#">' + ic('fileText', 14) + 'Folien Quartal 3</a><a class="linkChip" href="#">' + ic('checklist', 14) + 'Notiz: Ablauf</a><a class="btn ghost open" href="#">Ganz öffnen</a></div></div>';
    return o + '</div></section>';
  }
  function later(s) {
    if (!s.later.length) return '';
    var n = s.later.length, shown = n > 7 ? s.later.slice(0, 7) : s.later;
    return '<section class="sec" aria-labelledby="secLater">' + caps('secLater', 'Heute noch · ' + n) + '<ul class="card list">' + shown.map(row).join('') +
      (n > 7 ? '<li class="foldLi"><button class="fold" type="button" aria-expanded="false">' + ic('chevronDown', 16) + (n - 7) + ' weitere</button></li>' : '') + '</ul></section>';
  }
  function fixed(s) {
    if (!s.fixed.length) return '';
    return '<section class="sec" aria-labelledby="secFixed">' + caps('secFixed', 'Feste Zeiten') + '<ul class="fixed">' + s.fixed.map(function (f) {
      return '<li class="fixedRow"><time>' + f[0] + '</time><span class="t">' + f[1] + '</span><span class="d">' + f[2] + '</span></li>'; }).join('') + '</ul></section>';
  }
  function routines(s) {
    if (!s.routines) return '';
    var g = s.routines, d = g.data, open = g.open;
    var state = d.all ? 'Alle erledigt' : d.open + ' offen · ' + d.done + ' erledigt';
    var o = '<section class="sec" aria-labelledby="secRout"><div class="card group"><div class="disc"><button class="discBtn" type="button" id="secRout" aria-expanded="' + open + '" aria-controls="routinesList">' + ic('chevronRight', 16).replace('class="ic"', 'class="ic chev"') +
      '<b>Routinen</b><span>' + state + '</span></button>' + '<button class="iconBtn" type="button" aria-label="Mehr zu Routinen">' + ic('more', 18) + '</button></div>';
    if (g.offer) o += '<div class="offer"><p>2 tägliche Routinen stehen nicht im Plan <span class="dotSep muted">·</span><button class="textBtn" type="button">Zeigen</button></p><button class="iconBtn" type="button" aria-label="Angebot ausblenden">' + ic('x', 18) + '</button></div>';
    if (open) {
      o += '<ul class="members" id="routinesList">' + d.members.map(function (m) {
        return '<li class="mRow' + (m.done ? ' isDone' : '') + '"><span class="lead">' + tick(m.t, { done: m.done }) + '</span><div class="rowText"><p class="rowTitle">' + m.t + '</p>' + (m.meta ? '<p class="rowMeta">' + m.meta + '</p>' : '') + '</div>' + more(m.t) + '</li>';
      }).join('') + (d.week.length ? '<li class="subhead">Diese Woche</li>' + d.week.map(function (m) {
        return '<li class="mRow"><span class="lead">' + tick(m.t) + '</span><div class="rowText"><p class="rowTitle">' + m.t + '</p></div><span class="chip grey">' + m.chip + '</span>' + more(m.t) + '</li>';
      }).join('') : '') + '</ul>';
    }
    return o + '</div></section>';
  }
  function done(s) {
    if (!s.done) return '';
    var g = s.done, o = '<section class="sec" aria-labelledby="secDone"><div class="card group"><div class="disc"><button class="discBtn" type="button" id="secDone" aria-expanded="' + g.open + '">' + ic('chevronRight', 16).replace('class="ic"', 'class="ic chev"') +
      '<b>Geschafft</b><span>' + g.items.length + '</span></button></div>';
    if (g.open) o += '<ul class="members">' + g.items.map(function (d) {
      return '<li class="dRow" aria-label="' + d[0] + ', erledigt">' + ic('check', 16) + '<span class="t">' + d[0] + '</span><span class="src">' + d[1] + '</span>' + (d[2] ? '<button class="textBtn" type="button">Wieder öffnen</button>' : '<span class="sp"></span>') + '</li>';
    }).join('') + '</ul>';
    return o + '</div></section>';
  }
  function field(s) {
    return '<div class="fieldBar"><label for="capture">Eintragen oder sagen</label><div class="fieldRow"><span class="note">' + s.note + '</span><input class="input" id="capture" placeholder="Was steht an?"><button class="btn off" type="button">Eintragen</button></div></div>';
  }
  function room(name) {
    var s = (STATES[name] || STATES.viele)[2]();
    var left = (s.hint ? hint(s.hint) : '') + hero(s) + later(s);
    var right = (s.today && s.way ? pic(s.way, s.phase) : '') + fixed(s) + routines(s) + done(s);
    return { html: roomBar(s) + '<div class="room"><div class="col left">' + left + '</div><div class="col right">' + right + '</div>' + field(s) + '</div>', figure: s.figure };
  }

  /* ---- overview („Woche“): today's page with the five changes ---- */
  var TILES = [['Mo 28', '', 0, 0, 4], ['Di 29', '+ 43 Min mehr', 1, 1, 4], ['Mi 30', '+ 4 Min mehr', 1, 1, 4], ['Do 1', '+ 13 Min mehr', 1, 1, 4, 1], ['Fr 2', 'frei', 0, 0.02, 4], ['Sa 3', '4 Min', 0, 0.25, 2], ['So 4', 'frei', 0, 0.02, 2]];
  function ovRow(r) {
    return '<li class="row ovRow"><span class="lead">' + glyph(r.g) + '</span><div class="rowText"><a class="stretch" href="#" aria-label="' + r.t + '. Öffnet den Tag."><p class="rowTitle">' + r.t + '</p></a>' + (r.meta ? '<p class="rowMeta">' + r.meta + '</p>' : '') + '</div>' +
      (r.fest ? '<span class="chip grey deskOnly">fest</span>' : '') + '<span class="mins">' + r.min + '</span><span class="rowEnd">' + lock(r.fest, r.t) + '<span class="iconBtn chev" aria-hidden="true">' + ic('chevronRight', 18) + '</span>' + more(r.t) + '</span></li>';
  }
  function overview() {
    var tiles = TILES.map(function (d) {
      return '<button class="tile' + (d[5] ? ' picked' : '') + '" type="button"' + (d[5] ? ' aria-current="date"' : '') + '><span class="d">' + d[0] + '</span><span class="s' + (d[2] ? ' over' : '') + '">' + (d[1] || '&nbsp;') + '</span>' +
        '<span class="load' + (d[2] ? ' over' : '') + (d[0] === 'Mo 28' ? ' none' : '') + '"><i style="width:' + Math.round(d[3] * 100) + '%"></i></span><span class="r">' + d[4] + ' Routinen</span></button>';
    }).join('');
    var rows1 = [{ t: 'Präsentation proben', g: 'todo', min: '~30 Min', fest: 1 }, { t: 'Internet &amp; Telefon Küstennetz bezahlen', g: 'bill', meta: 'Frist Do', min: '10 Min' }, { t: 'Stadtwerke Musterstadt bezahlen', g: 'bill', meta: 'Frist Do', min: '10 Min' }];
    var rows2 = [{ t: 'Garantie prüfen', g: 'fileText', meta: 'Cloud-Speicher 22 · Frist Do', min: '15 Min' }, { t: 'Geschenk für Paul Kaltenbach', g: 'user', meta: 'Frist Do', min: '20 Min' }, { t: 'Bücher aussortieren', g: 'todo', min: '25 Min' }];
    var blocks = FIXED.map(function (f) { return '<li class="block"><span class="lead">' + ic('clock', 20) + '</span><div class="rowText"><p class="rowTitle">' + f[1] + '</p><p class="meta">' + ic('calendar', 13) + 'Termin · ' + f[0] + '</p></div><span class="mins">' + f[2] + '</span></li>'; }).join('');
    var field = '<div class="ovField"><label for="capture">Eintragen oder sagen</label><div class="fieldRow"><input class="input" id="capture" placeholder="Was steht an?"><button class="btn off" type="button">Eintragen</button></div></div>';
    var late = [['Stadtwerke Musterstadt bezahlen', 'Mahnung · Frist war Do', 'bill'], ['Vertrag kündigen', 'Fitnessstudio · Frist war Do', 'fileText'], ['Zahnarztpraxis Dr. Beispiel bezahlen', 'Frist war Sa', 'bill'], ['Fitnessstudio Aktiv kündigen', 'Frist war Sa', 'repeat']];
    var term = [['Teammeeting', 'Di 10:00 · 1 h'], ['Friseur', 'Di 13:00 · 1 h'], ['Zahnarzt Dr. Beispiel', 'Di 15:30 · 45 Min'], ['Sport: Schwimmen', 'Mi 18:30 · 1 h'], ['Steuerberatung', 'Do 16:00 · 2 h'], ['Elternabend Grundschule', 'Do 19:00 · 1 h 30'], ['Friseur', 'Fr 11:00 · 1 h'], ['Chor-Probe', 'Fr 13:00 · 2 h']];
    var side = '<aside class="ovSide"><section class="card ctx"><h3>' + ic('alert', 18) + 'Frist vorbei <small>4 Dinge</small></h3><p class="line">Liegt auf keinem Tag. Bezahlt ist bezahlt – wann, entscheidest du.</p><ul class="list" style="padding:0">' +
      late.map(function (l) { return '<li class="row"><span class="lead">' + glyph(l[2]) + '</span><div class="rowText"><p class="rowTitle">' + l[0] + '</p><p class="rowMeta">' + l[1] + '</p></div>' + more(l[0]) + '</li>'; }).join('') + '</ul></section>' +
      '<section class="card ctx"><h3>Termine</h3><ul class="list" style="padding:0">' + term.map(function (l) { return '<li class="row"><span class="lead">' + ic('calendar', 18) + '</span><div class="rowText"><p class="rowTitle">' + l[0] + '</p><p class="rowMeta">' + l[1] + '</p></div></li>'; }).join('') + '</ul></section></aside>';
    var main = '<div class="ovMain">' + field +
      '<div class="offerLine">' + ic('checklist', 18) + '<p>Einiges wartet. <span class="muted">·</span><a class="textBtn" href="#">Einmal durchgehen</a></p><button class="iconBtn" type="button" aria-label="Angebot ausblenden">' + ic('x', 18) + '</button></div>' +
      '<div class="kwRow"><span class="kw">KW 40</span><div class="seg" role="group" aria-label="Ansicht"><button class="on" type="button" aria-pressed="true">Woche</button><button type="button" aria-pressed="false">4 Wochen</button></div></div>' +
      '<div class="band"><button class="nav" type="button" aria-label="Woche davor">' + ic('chevronLeft', 18) + '</button>' + tiles + '<button class="nav" type="button" aria-label="Woche danach">' + ic('chevronRight', 18) + '</button></div>' +
      '<a class="lateRow" href="#">' + ic('alert', 18) + 'Frist vorbei · 4 Dinge' + ic('chevronRight', 18) + '</a>' +
      '<section class="card sheet" aria-labelledby="sheetDay"><div class="sheetHead"><h2 id="sheetDay">Heute · Donnerstag, 1. Oktober</h2><a class="capLink" href="#">13 Min mehr als planbar</a><a class="btn ghost" href="#">Tag öffnen</a><button class="iconBtn phoneOnly" type="button" aria-label="Mehr zu Donnerstag">' + ic('more', 18) + '</button></div>' +
      '<p class="overLine">13 Min mehr als planbar <a href="#">Rest verteilen</a></p><ul class="blocks">' + blocks + '</ul>' +
      '<ul class="list ovRows" style="padding:0 0">' + rows1.map(ovRow).join('') + '</ul><p class="groupHead">' + ic('chevronDown', 14) + 'Danach · 3 · 1 h</p><ul class="list ovRows" style="padding:0">' + rows2.map(ovRow).join('') + '</ul>' +
      '<p class="linkTodo"><a class="capLink" href="#">Tage einteilen</a></p><div class="sheetFoot"><span>' + ic('chevronRight', 14).replace('class="ic"', 'class="ic" style="display:inline;vertical-align:-2px"') + ' Noch ohne Tag <span class="badge">14</span><span class="muted">· Nichts davon muss heute sein.</span></span><a class="capLink deskOnly" href="#">Woche vorschlagen</a></div></section></div>';
    return '<div class="ovGrid">' + main + side + '</div>';
  }

  /* ---- the pass ---- */
  function cRow(r) {
    return '<label class="cRow' + (r.on ? ' on' : '') + '"><span class="box"><input type="checkbox" class="sr"' + (r.on ? ' checked' : '') + '><i></i>' + (r.on ? ic('check', 16) : '') + '</span><span class="tx"><span class="t">' + r.t + '</span><span class="w">' + r.w + '</span></span></label>';
  }
  function group(legend, rows, extra) { return '<fieldset><legend class="caps">' + legend + '</legend><div class="card list">' + rows.map(cRow).join('') + (extra || '') + '</div></fieldset>'; }
  function passHead(step) {
    var dots = [1, 2, 3].map(function (i) { return '<i class="' + (i === step ? 'cur' : i < step ? 'past' : '') + '"></i>'; }).join('');
    return '<div class="passHead"><h2>Einmal durchgehen</h2><p class="step"><span>Schritt ' + step + ' von 3</span><span class="dots" aria-hidden="true">' + dots + '</span></p></div>';
  }
  function pass(step) {
    var o = passHead(step), foot;
    if (step === 1) {
      o += '<h3 class="passQ" id="passQ" tabindex="-1">Was davon ist schon erledigt?</h3><div class="passBody">' +
        group('Von vorher', [{ t: 'Mahnung Versandhaus Beispiel bezahlen', w: 'Rechnung · Frist war Sa, 26. Sep.', on: 1 }, { t: 'Fahrrad zur Inspektion bringen', w: 'ToDo · Mo, 28. Sep.' }, { t: 'Rückmeldung an Vermieterin', w: 'ToDo · Mo, 28. Sep.' },
          { t: 'Kfz-Versicherung bezahlen', w: 'Rechnung · Frist war Di, 29. Sep.', on: 1 }, { t: 'Leergut wegbringen', w: 'ToDo · Di, 29. Sep.', on: 1 }, { t: 'Paket zurückschicken', w: 'ToDo · Mi, 30. Sep.', on: 1 }]) +
        group('Neu dazugekommen', [{ t: 'Hausverwaltung Nord bezahlen', w: 'Rechnung · Frist Mo, 5. Okt.', on: 1 }, { t: 'Fotos sichern', w: 'ToDo · Fr, 2. Okt.' }, { t: 'Elternbrief unterschreiben', w: 'ToDo · ohne Tag', on: 1 }, { t: 'Wanderroute Herbst', w: 'Merkliste · ohne Tag', on: 1 }]) +
        '<p><button class="textBtn" type="button" style="padding:0 4px">Alle offenen zeigen</button></p></div>';
      foot = '<button class="btn ghost" type="button">Überspringen</button><button class="btn primary" type="button">7 abhaken</button>';
    } else if (step === 2) {
      o += '<h3 class="passQ" id="passQ" tabindex="-1">Was ist heute dran?</h3><div class="passBody"><section aria-labelledby="already"><h4 class="caps" id="already">Schon auf heute</h4><div class="already">' +
        FIXED.map(function (f) { return '<p class="aRow"><time>' + f[0] + '</time><span>' + f[1] + '</span></p>'; }).join('') + '<p class="aRow"><span class="w" style="margin:0;min-width:92px">~30 Min</span><span>Präsentation proben</span></p></div></section>' +
        group('Von vorher', [{ t: 'Fahrrad zur Inspektion bringen', w: 'ToDo · Mo, 28. Sep.', on: 1 }, { t: 'Rückmeldung an Vermieterin', w: 'ToDo · Mo, 28. Sep.', on: 1 }],
          '<p class="infoRow">' + ic('alert', 16) + 'Frist vorbei · 4 Rechnungen</p>') +
        group('Neu dazugekommen', [{ t: 'Fotos sichern', w: 'ToDo · Fr, 2. Okt.' }, { t: 'E-Mails durchgehen', w: 'E-Mail · 4 warten', on: 1 }, { t: 'Steuerbescheid ablegen', w: 'Unterlagen · ohne Tag' }, { t: 'Geburtstagskarte für Oma', w: 'Personen · ohne Tag' },
          { t: 'Keller entrümpeln', w: 'ToDo · ohne Tag' }, { t: 'Fotobuch gestalten', w: 'ToDo · ohne Tag' }]) +
        '<p class="calm">' + ic('clock', 16) + 'Das ist mehr, als heute Zeit ist. Der Rest kann auf morgen.</p></div>';
      foot = '<button class="btn ghost" type="button">Zurück</button><button class="btn ghost" type="button">Überspringen</button><button class="btn primary" type="button">Auf heute legen</button>';
    } else {
      var D = [['Fr 2', '1 h 10 frei', [['Reifenwechsel buchen', '15 Min'], ['Fotos sichern', '15 Min', 1]]], ['Sa 3', '2 h frei', [['Wocheneinkauf', '1 h'], ['Steuerbescheid ablegen', '20 Min', 1]]],
        ['So 4', '3 h frei', []], ['Mo 5', '40 Min frei', [['Wäsche waschen', '30 Min'], ['Geburtstagskarte für Oma', '10 Min', 1]]], ['Di 6', '1 h frei', [['Zahnreinigung', '45 Min', 0, 1]]]];
      o += '<h3 class="passQ" id="passQ" tabindex="-1">Wohin mit dem Rest?</h3><div class="passBody wide"><div class="days5">' + D.map(function (d) {
        return '<section class="card dayCol" aria-label="' + d[0] + '"><h3>' + d[0] + ' <small>' + d[1] + '</small></h3>' + (d[2].length ? d[2].map(function (r) {
          return '<p class="pRow' + (r[3] ? ' kept' : '') + '"><span class="t">' + r[0] + '</span>' + (r[2] ? '<span class="new"><i></i>neu</span>' : '') + '<span class="m">' + r[1] + '</span></p>'; }).join('') : '<p class="pRow kept"><span class="t">Nichts dazu</span></p>') + '</section>';
      }).join('') + '</div><p class="calm">' + ic('clock', 16) + '2 passen nicht in die nächsten Tage und bleiben, wo sie sind.</p><p class="calm">' + ic('lock', 16) + '2 sind fest und bleiben auf ihrem Tag.</p></div>';
      foot = '<button class="btn ghost" type="button">Zurück</button><button class="btn ghost" type="button">Ohne Tag lassen</button><button class="btn primary" type="button">Übernehmen</button>';
    }
    return o + '<div class="passFoot">' + foot + '</div>';
  }

  /* ---- „Tag abschließen“ (sheet over today's room) ---- */
  var CLOSE_DONE = ['Formular ausfüllen', 'Zahnarztpraxis Dr. Beispiel bezahlen', 'Präsentation proben', 'Internet &amp; Telefon Küstennetz bezahlen', 'Stadtwerke Musterstadt bezahlen'];
  function close(v) {
    var none = v === 'nichts', pick = v === 'verteilen' ? 0 : 2;
    var opts = [['Auf die nächsten Tage verteilen', '3 Dinge: Fr 2 · Mo 5 · Mo 5'], ['Ohne Tag', '3 Dinge kommen unter „Noch ohne Tag“.'], ['So lassen', '3 Dinge bleiben auf heute stehen.']];
    var way = { stations: st([0.04, 0.1, 0.2, 0.3, 0.36, 0.42, 0.5, 0.6], none ? 8 : 5), now: 0.85, evening: true }; // the closing sheet opens in the evening: he sits by the fire
    var o = '<div class="scrim"><div class="sheetDlg" role="dialog" aria-modal="true" aria-labelledby="closeT">' + pic(way, 'golden') + '<div class="sheetIn"><h2 id="closeT">Tag abschließen</h2>' +
      '<h3>Das ist heute geschafft.</h3><ul class="doneList">' + (none ? CLOSE_DONE.concat([]) : CLOSE_DONE).map(function (t) { return '<li>' + ic('check', 16) + t + '</li>'; }).join('') + '<li class="more">' + (none ? '4 weitere' : '2 weitere') + '</li></ul>';
    if (!none) o += '<fieldset><legend><h3>Und das Offene?</h3></legend>' + opts.map(function (r, i) {
      return '<label class="radio' + (i === pick ? ' on' : '') + '"><span class="o"><input type="radio" class="sr" name="open"' + (i === pick ? ' checked' : '') + '><i></i></span>' + r[0] + '</label>' + (i === pick ? '<p class="preview">' + r[1] + '</p>' : '');
    }).join('') + '</fieldset>';
    return o + '</div><div class="sheetAct"><button class="btn ghost" type="button">Abbrechen</button><button class="btn primary" type="button">Tag abschließen</button></div></div></div>';
  }

  /* ---- the „Heute“ card of the overview page ---- */
  var CARD = {
    plan: { when: ['in 3 Std', '16:00 Steuerberatung'], t: 'Präsentation proben', meta: 'Arbeit · fest · ~30 Min', foot: '6 Dinge heute · 3 geschafft', way: WAY, phase: 'day' },
    routine: { when: ['in 3 Std', '16:00 Steuerberatung'], t: 'Küche aufräumen', meta: 'Routine', foot: '6 Dinge heute · 3 geschafft', way: WAY, phase: 'day' },
    invoice: { when: ['in 3 Std', '16:00 Steuerberatung'], t: 'Stadtwerke Musterstadt bezahlen', meta: 'Rechnung · Frist Do', foot: '6 Dinge heute · 3 geschafft', way: WAY, phase: 'day' },
    abend: { when: ['in 25 Min', '19:00 Elternabend Grundschule'], t: 'Bücher aussortieren', meta: 'ToDo · 25 Min', foot: '6 Dinge heute · 5 geschafft', close: 1, way: { stations: st([0.04, 0.1, 0.2, 0.3, 0.36, 0.42, 0.5, 0.6], 7), now: 0.82, allDone: false , evening: true }, phase: 'golden' },
    fertig: { done: 1, foot: '6 Dinge heute · 6 geschafft', close: 1, way: Object.assign({}, allDoneWay, { evening: true }), phase: 'golden' },
  };
  function card(v, form) {
    var c = CARD[v] || CARD.plan;
    var body = c.done ? '<p class="summary">Alles erledigt. Zeit für etwas Schönes.</p>' :
      '<p class="when"><b>' + c.when[0] + '</b> · ' + c.when[1] + '</p><h4>' + c.t + '</h4><p class="cmeta">' + c.meta + '</p>' +
      '<div class="cact"><button class="btn primary" type="button" aria-label="' + c.t + ' anfangen, 5 Minuten">Anfangen · 5 Min</button><button class="btn ghost" type="button">Später</button><button class="iconBtn sq" type="button" aria-label="Mehr zu ' + c.t + '">' + ic('more', 16) + '</button></div>';
    return '<section class="hcard ' + (form || 'wide') + '" data-hue="moss" aria-labelledby="hc-' + v + (form || 'wide') + '"><div class="chead"><span class="plate">' + ic('checklist', 16) + '</span><a class="ctitle" id="hc-' + v + (form || 'wide') + '" href="#">Heute' + ic('chevronRight', 16) + '</a></div>' + body +
      '<div class="cfoot"><span>' + c.foot + '</span>' + (c.close ? '<button class="btn ghost" type="button">Tag abschließen</button>' : '') + '</div>' + pic(c.way, c.phase) + '</section>';
  }

  window.Room = { room: room, STATES: STATES, overview: overview, pass: pass, close: close, card: card, sky: sky, paint: paint, way: WAY };
})();
