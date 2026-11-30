/* Pictures round 2 – card and page builders for the mockups (invented data only).
   Needs, in this order: ../../weather-scenes-2/mockups/palette.js, scene.js, ../../living-scenes/mockups/world.js, icons.js,
   signs.js, cards.js, shell.js, then upright.js (this folder).
   window.R2 = {
     todoCard(o)      THE ToDo card (direction B, „Tagesbild mit Zahl“): a 248 px picture band at the right edge, the day's number on
                      its sky. o = { sky, done, state: 'main' | 'leer' | 'wenig' | 'noPlan' | 'onlyNext' | 'evening', big, narrow,
                      bilder: 'aufgeraeumt' | 'dezent' (no picture), still: 0..1 (the third boat sailing in) }
     calCard(o)       Kalender „Heute & Morgen“ (o = { sky, noPic }): the strip at the card's foot, or no picture (grey mark)
     peopleCard(o)    Nächste Geburtstage (380) with the round-2 party strip (o = { sky, soon, days, count })
     pic(cls, spec)   a picture slot drawn by paint(): spec = { spot, sky, data, label, text (true: the .bandNum beside it is its text box), still }
     layout(root)     narrow switch (< 600 px card → narrow form) + band padding, then paint(root)
     paint(root)      draws every [data-up] at its measured size with Upright.scene; with a text box: textBox passed, then culled in
                      the DOM (stars and cloud shapes meeting the box). Sets data-els (after the cull), data-els0, data-kb, data-form,
                      data-body, data-textbox, data-culled
     side(active)     the sidebar of a module page (Planen open), as in the screenshots
     cell(label, html, cls, small, id), ground(sky, html), I(name, size)
   } */
(function () {
  var I = window.Icons, C = window.Cards, S = window.Signs;
  C.MODS.todos2 = ['ToDos', 'checklist', 'moss', 'plan', 'todayCard'];
  C.MODS.cal2 = ['Heute & Morgen', 'calendar', 'sky', 'plan', 'calendarLeaf'];
  var EXTRA = { // a few lucide paths the living-scenes icon set does not have (same stroke style)
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    ext: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    map: '<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/>',
  };
  function icon(n, size) {
    if (!EXTRA[n]) return I.icon(n, size);
    return '<svg class="ic" width="' + (size || 16) + '" height="' + (size || 16) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + EXTRA[n] + '</svg>';
  }

  /* ---- picture slots ---- */
  var PICS = [];
  function pic(cls, spec) { PICS.push(spec); return '<div class="' + cls + '" data-up="' + (PICS.length - 1) + '" aria-hidden="true"></div>'; }
  /* the ink box of the number block: the union of its two text runs (not the line boxes' padding) */
  function textRect(num) {
    var l = 1e9, t = 1e9, r = -1e9, b = -1e9;
    num.querySelectorAll('b, span').forEach(function (e) { var rg = document.createRange(); rg.selectNodeContents(e); var q = rg.getBoundingClientRect(); l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom); });
    return { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t };
  }
  /* what the product's kit keeps out of a text box: every star sub-shape inside it, and every cloud shape of the cloud layers whose
     bounding box meets it – unless the shape covers the whole box (a closed deck). Stars and the veil's streaks are single paths of
     many sub-shapes: they are split and only the sub-shapes meeting the box are dropped. */
  function cull(el, tb) {
    var svg = el.querySelector('svg'), br = el.getBoundingClientRect(), B = { l: br.left, t: br.top, r: br.left + tb[0], b: br.top + tb[1] };
    var meets = function (q) { return q.width * q.height > 0 && q.right > B.l && q.left < B.r && q.bottom > B.t && q.top < B.b; };
    var covers = function (q) { return q.left <= B.l && q.right >= B.r && q.top <= B.t && q.bottom >= B.b; };
    var out = { stars: 0, clouds: [], decks: 0 };
    function splitCull(p) { // returns how many sub-shapes were dropped
      var subs = (p.getAttribute('d') || '').split(/(?=M)/).filter(Boolean), keep = [], n = 0, tmp = p.cloneNode(false);
      p.parentNode.insertBefore(tmp, p);
      subs.forEach(function (d) { tmp.setAttribute('d', d); if (meets(tmp.getBoundingClientRect())) n++; else keep.push(d); });
      tmp.remove();
      if (!n) return 0;
      if (keep.length) p.setAttribute('d', keep.join('')); else p.remove();
      return n;
    }
    svg.querySelectorAll('[data-layer="stars"] path, [data-layer="stars"] circle').forEach(function (p) {
      if (p.tagName === 'circle') { if (meets(p.getBoundingClientRect())) { p.remove(); out.stars++; } return; }
      out.stars += splitCull(p);
    });
    svg.querySelectorAll('[data-layer="clouds"], [data-layer="cloudsFar"]').forEach(function (layer) {
      var far = layer.getAttribute('data-layer') === 'cloudsFar', units = [];
      Array.prototype.forEach.call(layer.children, function (c) { // a plain group of clouds (cover 3's faint pair) gives its clouds
        if (c.tagName === 'g' && !c.getAttribute('transform') && c.querySelector(':scope > g')) Array.prototype.forEach.call(c.children, function (x) { units.push(x); }); else units.push(c);
      });
      units.forEach(function (u) {
        var q = u.getBoundingClientRect(); if (!meets(q)) return;
        if (covers(q)) { if (far && u.tagName === 'path') { var n = splitCull(u); if (n) out.clouds.push(n + ' veil streak' + (n > 1 ? 's' : '')); } else out.decks++; return; }
        out.clouds.push(u.tagName === 'g' ? 'cumulus' : (u.getAttribute('data-part') || (far ? 'veil' : 'cloud path')));
        u.remove();
      });
    });
    return out;
  }
  /* "Beim Abhaken": the boat of slot 2 (upright.js UP.lake.slots[2] = 1247, 279) sails in from the left: −70 units × (1 − t), opacity 0.3 + 0.7 t */
  function still(el, t) {
    var g = el.querySelector('[data-layer="module"]'); if (!g) return;
    var boats = [], cur = null;
    g.querySelectorAll('[data-part]').forEach(function (e) { if (e.getAttribute('data-part') === 'hull') boats.push(cur = []); if (cur) cur.push(e); });
    var best = null, bd = 1e9;
    boats.forEach(function (b) { var q = b[0].getBBox(), d = Math.hypot(q.x + q.width / 2 - 1245.6, q.y - 279); if (d < bd) { bd = d; best = b; } });
    (best || []).forEach(function (e) { e.style.transform = 'translate(' + (-70 * (1 - t)).toFixed(1) + 'px, 0)'; e.style.opacity = (0.3 + 0.7 * t).toFixed(2); });
  }
  function paint(root) {
    (root || document).querySelectorAll('[data-up]').forEach(function (el) {
      var p = PICS[+el.getAttribute('data-up')], w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      var opts = { box: [w, h] }, num = p.text ? el.parentNode.querySelector('.bandNum') : null, tb = null;
      // a low picture (the wide form: an empty or very short card) carries no figure – the count stands in the text instead:
      // after HEUTE where the day plan shows, else after DANACH (product: the same rule, CONCEPT §2)
      if (num && h < window.Upright.UP_R * w) {
        var card = el.closest('section'), heads = card ? card.querySelectorAll('.secHead') : [], hd = null;
        heads.forEach(function (x) { if (!hd && /Heute/i.test(x.textContent)) hd = x; });
        hd = hd || heads[heads.length - 1];
        if (hd) hd.insertAdjacentHTML('beforeend', '<span class="secRest"> · ' + p.data.done + (/Heute/i.test(hd.textContent) ? ' erledigt' : ' heute erledigt') + '</span>');
        num.remove(); num = null;
      }
      if (num) { var br = el.getBoundingClientRect(), r = textRect(num); tb = [Math.ceil(r.right - br.left + 12), Math.ceil(r.bottom - br.top + 10)]; opts.textBox = tb; el.setAttribute('data-textw', Math.round(r.width)); }
      var svg = window.Upright.scene(p.spot, p.sky, p.data, opts);
      el.innerHTML = svg;
      el.setAttribute('data-els0', window.Upright.count(svg));
      var cu = tb ? cull(el, tb) : null;
      if (p.still != null) still(el, p.still);
      var now = el.innerHTML;
      el.setAttribute('data-els', window.Upright.count(now));
      el.setAttribute('data-kb', (now.length / 1024).toFixed(1));
      el.setAttribute('data-form', h >= window.Upright.UP_R * w ? 'upright' : 'wide');
      el.setAttribute('data-box', w + '×' + h);
      el.setAttribute('data-label', p.label || p.spot);
      el.setAttribute('data-body', el.querySelector('[data-layer="body"]') ? 'yes' : 'no');
      if (tb) el.setAttribute('data-textbox', tb[0] + '×' + tb[1]);
      if (cu) el.setAttribute('data-culled', (cu.stars ? cu.stars + ' stars' : '') + (cu.stars && cu.clouds.length ? ', ' : '') + cu.clouds.join(', ') + (cu.decks ? (cu.stars || cu.clouds.length ? '; ' : '') + cu.decks + ' deck kept' : '') || '–');
    });
  }
  function cell(label, html, cls, small, id) {
    return '<div class="cell ' + (cls || '') + '"' + (id ? ' id="' + id + '"' : '') + '><p class="label">' + label + (small ? '<small>' + small + '</small>' : '') + '</p>' + html + '</div>';
  }
  function ground(sky, html) { return '<div class="ground" data-sky="' + C.toneOf(sky) + '">' + html + '</div>'; }

  /* ---- the one ToDo card ---- */
  function check(t, d) { return '<div class="checkRow"><span class="box"></span><span class="rowTitle">' + t + '</span>' + (d || '') + '</div>'; }
  function due(t) { return '<span class="rowAmount">' + t + '</span>'; }
  var DUE_TODAY = '<span class="state dueToday">' + icon('clock', 14) + 'Heute</span>';
  var S1 = '<p class="when"><b>in 3 Std 30 Min</b> <span class="muted">· 15:30 Zahnarzt Dr. Beispiel</span></p>';
  function s2(title, meta) {
    return '<div class="sec"><p class="eyebrow">Jetzt dran</p><h4 class="nowTitle">' + title + '</h4><p class="sub">' + meta + '</p>' +
      '<div class="act"><span class="btn filled">Anfangen · 25 Min</span><span class="btn quiet">Später</span><span class="btn square" aria-label="Mehr">' + icon('more', 16) + '</span></div></div>';
  }
  function secHead(label, rest) { return '<p class="secHead"><span class="eyebrow">' + label + '</span>' + (rest ? '<span class="secRest">' + rest + '</span>' : '') + '</p>'; }
  var HR = '<hr class="hair">';
  var NEXT3 = [['Zahnarzttermin vereinbaren', due('Do., 24. Sep.')], ['Steuerunterlagen sortieren', due('So., 27. Sep.')], ['Bibliotheksbuch zurückgeben', DUE_TODAY]];
  var BIG2 = [['Winterreifen-Termin buchen', due('Morgen')], ['Fotos vom Urlaub sichern', due('Fr., 2. Okt.')]];
  var ONLY2 = [['Geschenk für Lio besorgen', DUE_TODAY], ['Balkon fegen', DUE_TODAY]];
  function danach(rows, more) { return '<div class="sec">' + secHead('Danach', ' · 14 offen · 2 warten') + rows.map(function (r) { return check(r[0], r[1]); }).join('') + '<p class="sub">+ ' + more + ' weitere</p></div>'; }
  var REG = [];
  function todoCard(o) {
    o = o || {};
    REG.push(o);
    var idx = REG.length - 1, done = o.done || 0, sky = o.sky || C.sky('day'), hasPic = !o.bilder, body, st = o.state || 'main';
    var heuteRest = hasPic ? '' : ' · ' + done + ' erledigt'; // with the picture the number stands on it; without, in the text
    var heute = '<div class="sec">' + secHead('Heute', heuteRest) + check('Balkon fegen', due('15 Min')) + '<p class="sub">Noch Platz für eine Sache. <span class="link">Aus den offenen wählen</span></p></div>';
    var now = S1 + s2('Geschenk für Lio besorgen', 'Privat · etwa 25 Min');
    if (st === 'leer') body = '<p class="muted">Noch nichts eingetragen. Eine Sache reicht.</p><p style="margin-top:8px"><span class="link">Aufgabe eintragen</span></p>';
    else if (o.narrow) body = now + '<p class="sumLine"><span>' + (st === 'wenig' ? '3 offen' : '14 offen · 2 warten') + (done ? ' · ' + done + ' heute erledigt' : '') + '</span><span class="link">Alle ToDos</span></p>';
    else if (st === 'wenig') body = now + HR + '<div class="sec">' + secHead('Heute', heuteRest) + '<p class="sub">Noch Platz für 2. <span class="link">Aus den offenen wählen</span></p></div>' + HR +
      '<div class="sec">' + secHead('Danach', ' · 3 offen') + check('Fenster putzen', due('So., 27. Sep.')) + '<p class="sub">+ 1 weitere</p></div>';
    else if (st === 'noPlan') body = now + HR + danach(NEXT3, 10); // Balkon fegen is no longer planned: one more among the rest
    else if (st === 'onlyNext') body = danach(NEXT3.concat(ONLY2), 9);
    else if (st === 'evening') body = now + HR + heute + HR + danach(NEXT3, 9) + HR +
      '<div class="sec"><h4 class="nowTitle" style="margin-top:0">Tag abschließen</h4><p class="sub">Noch 2 offen von heute.</p><div class="act"><span class="btn">Rest verteilen</span></div></div>';
    else body = now + HR + heute + HR + (o.big ? danach(NEXT3.concat(BIG2), 7) : danach(NEXT3, 9));
    var label = 'lake · ' + (o.narrow ? 'Streifen' : 'Karte') + ' · ' + (o.skyName || 'Tag') + ' · ' + (o.big ? 'groß ' : '') + st + ' ' + done + (o.still != null ? ' · Abhaken ' + o.still : '');
    var html = C.frame('todos2', { size: o.big ? 'l' : 'm', cls: 'tCard' + (o.narrow ? ' narrow' : ''), noMark: hasPic, sign: !hasPic && o.bilder === 'dezent' ? S.todos(done) : null,
      attrs: ' data-t="' + idx + '"' + (hasPic ? ' data-dir="B"' : ''), body: body });
    var extra = '';
    if (hasPic && o.narrow) extra = '<div class="strip">' + pic('bandPic', { spot: 'lake', sky: sky, data: { done: done }, label: label }) + '</div>';
    else if (hasPic) {
      var ink = window.Scene.ink(sky), num = done > 0 ? '<div class="bandNum" data-ink="' + ink + '"><b>' + done + '</b><span>heute erledigt</span></div>' : '';
      extra = '<div class="band" data-ink="' + ink + '">' + pic('bandPic', { spot: 'lake', sky: sky, data: { done: done }, text: done > 0, still: o.still, label: label }) + num + '</div>';
    }
    return html.replace(/<\/section>$/, extra + '</section>');
  }

  /* ---- Kalender „Heute & Morgen“ (long list) with the strip at the card's foot ---- */
  function calCard(o) {
    o = o || {};
    var sky = o.sky || C.sky('day');
    var r = function (t, title, type, cls, under) {
      return '<div class="calRow' + (cls ? ' ' + cls : '') + '"><span class="calT">' + t + '</span><div class="calW"><span class="calTitle">' + title + '</span>' +
        (under ? '<span class="calType under">' + type + '</span>' : ' <span class="calType">' + type + '</span>') + (cls === 'next' ? '<span class="calNext">Als Nächstes</span>' : '') + '</div></div>';
    };
    var body = '<div class="calWrap"><div class="dateBadge"><span>Sep</span><b>29</b></div><div class="calCols"><div class="tl">' +
      r('Ganztägig', 'Anna Beispiel wird 29', 'Geburtstag', '', 1) + r('08:00', 'Medikament nehmen', 'Erinnerung', 'past', 1) + r('10:00', 'Teammeeting', 'Termin') +
      '<div class="nowLine"><span>Jetzt</span><i></i></div>' + r('15:30', 'Zahnarzt Dr. Beispiel', 'Termin', 'next') + r('17:30', 'Paket abholen', 'Erinnerung') + '</div>' +
      '<p class="calDay">Morgen</p><div class="tl">' + r('Ganztägig', 'Müllabfuhr: Biotonne', 'Termin') + r('08:00', 'Medikament nehmen', 'Erinnerung', '', 1) + r('12:15', 'Anna zurückrufen', 'Erinnerung') +
      r('18:00', 'Training: Beine', 'Training') + r('18:30', 'Sport: Schwimmen', 'Termin') + r('19:00', 'Pflanzen gießen', 'Erinnerung') + '</div></div></div>';
    // the picture is a strip at the card's foot (full width − 8 px left / right / below, 112 px); the list keeps the whole width
    var html = C.frame('cal2', { size: 'm', cls: 'calCard', noMark: !o.noPic, body: body });
    if (o.noPic) return html; // the wide card without a picture: the full-width list and the grey head mark
    return html.replace(/<\/section>$/, '<div class="strip">' + pic('bandPic', { spot: 'wire', sky: sky, data: { sitting: 3, flown: 2 }, label: 'wire · Streifen am Kartenfuß · ' + (o.skyName || 'Tag') }) + '</div></section>');
  }

  /* ---- Nächste Geburtstage (380) with the round-2 party strip ---- */
  var PEOPLE_ROWS = {
    0: [['Wenke Ostrau', 'in 35 Tagen'], ['Bodo Lanzinger', 'in 86 Tagen'], ['Edda Kroll', 'in 100 Tagen']],
    2: [['Tamo Reuschel', 'in 19 Tagen'], ['Wenke Ostrau', 'in 26 Tagen'], ['Bodo Lanzinger', 'in 77 Tagen']],
    3: [['Jonte Brask', 'in 5 Tagen'], ['Ilvy Sandner', 'in 6 Tagen'], ['Tamo Reuschel', 'in 18 Tagen']],
    6: [['Mara Feldkamp', 0], ['Jonte Brask', 'in 2 Tagen'], ['Ilvy Sandner', 'in 3 Tagen']],
  };
  function peopleCard(o) {
    var sky = o.sky || C.sky('day'), rows = PEOPLE_ROWS[o.soon] || PEOPLE_ROWS[3];
    var cnt = o.count || o.soon, sum = o.soon ? '<p class="summary">' + cnt + ' Geburtstag' + (cnt === 1 ? '' : 'e') + ' in 30 Tagen</p>' : '';
    var body = sum + '<ul class="rows">' + rows.map(function (r) {
      return '<li class="row"><span class="rowTitle">' + r[0] + '</span>' + (r[1] === 0 ? DUE_TODAY : '<span class="rowAmount">' + r[1] + '</span>') + '</li>';
    }).join('') + '</ul><p class="sub" style="margin-top:6px">+ ' + (o.soon === 6 ? 5 : 3) + ' weitere · 6 Geschenke offen</p>';
    var html = C.frame('people', { size: 's', noMark: true, body: body });
    return html.replace(/<\/section>$/, '<div class="strip">' + pic('bandPic', { spot: 'party', sky: sky, data: { soon: o.soon, days: o.days }, label: 'party · Streifen · ' + (o.skyName || 'Tag') + ' · soon ' + o.soon + ' days ' + o.days }) + '</div></section>');
  }

  /* ---- layout: narrow switch, the band's padding (248 + 8 + card padding), then paint ---- */
  function layout(root) {
    root = root || document;
    root.querySelectorAll('.tCard[data-t]:not(.narrow)').forEach(function (card) {
      if (card.offsetWidth < 600) { var o = Object.assign({}, REG[+card.getAttribute('data-t')], { narrow: true }); card.outerHTML = todoCard(o); }
    });
    root.querySelectorAll('.tCard[data-dir]:not(.narrow)').forEach(function (card) {
      var band = card.querySelector(':scope > .band'); if (!band) return;
      card.style.paddingRight = (248 + 8 + parseFloat(getComputedStyle(card).paddingLeft)) + 'px';
      band.style.width = '248px';
      card.setAttribute('data-band', '248×' + (card.offsetHeight - 16));
    });
    paint(root);
  }

  /* ---- the sidebar of a module page (Planen open, the module active), as in ist/1920-page-*.png ---- */
  function side(active, time) {
    var it = function (n, ic, hue, pin) { return '<div class="sItem' + (n === active ? ' on' : '') + '" data-hue="' + hue + '"><span class="sIc">' + icon(ic, 18) + '</span>' + n + (pin ? '<span class="sPin">' + icon('pin', 14) + '</span>' : '') + '</div>'; };
    var g = function (n) { return '<div class="navGroup"><span class="eyebrow">' + n + '</span>' + I.icon('chevronRight', 16) + '</div>'; };
    return '<aside class="side side2"><div class="brand"><span class="logo"><i></i>NEMO</span><time>' + (time || '12:00') + '</time></div>' +
      '<p class="eyebrow">Favoriten</p><div class="favs"><span data-hue="sky">' + icon('calendar', 18) + '</span><span class="' + (active === 'ToDos' ? 'fOn' : '') + '" data-hue="moss">' + icon('checklist', 18) + '</span><span data-hue="teal">' + icon('wallet', 18) + '</span></div>' +
      '<div class="sItem plain">' + icon('home', 18) + 'Übersicht</div>' +
      '<div class="sGroup"><div class="sGroupHead"><span class="eyebrow">Planen</span>' + I.icon('chevronDown', 16) + '</div>' +
      it('Kalender', 'calendar', 'sky', 1) + it('Planer', 'chartGantt', 'indigo') + it('ToDos', 'checklist', 'moss', 1) + it('Gewohnheiten', 'target', 'violet') + it('Zeiterfassung', 'clock', 'teal') +
      it('Wetter', 'cloudSun', 'cobalt') + it('Uhr', 'globe', 'lime') + it('Karten & Orte', 'map', 'ocean') + it('Personen', 'users', 'orchid') + '</div>' +
      ['Geld', 'Haushalt', 'Wissen', 'Tresor', 'System'].map(g).join('') +
      '<div class="sideFoot"><span>' + I.icon('grid', 16) + 'Modul-Bibliothek</span><span>' + I.icon('settings', 16) + 'Einstellungen</span><span>' + I.icon('collapse', 16) + 'Einklappen</span></div></aside>';
  }

  window.R2 = { todoCard: todoCard, calCard: calCard, peopleCard: peopleCard, pic: pic, paint: paint, layout: layout, side: side, cell: cell, ground: ground, I: icon, PICS: PICS };
})();
