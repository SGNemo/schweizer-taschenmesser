/* Finance & saving – builders for the phase-3 pages (p3-*). They reuse the pieces of cards.js (window.M._) and the
   same fixed sample data (today Do., 12. Nov. 2026). window.P3 = { card(o), check(o), toast(), goal(o), deposit(),
   importLine(kind), previewDialog(), drop(), folderRows(), notesStep(n), suggest(o), notesRows(), page(o) } */
(function () {
  var _ = window.M._, I = _.I, eur = _.eur, btn = _.btn, DOTS = _.DOTS;
  // a few more lucide-react 1.69.0 paths (same markup as icons.js)
  var X = {
    search: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
    folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    upload: '<path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
    bell: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
    minus: '<path d="M5 12h14"/>',
  };
  function icon(n, s) {
    if (!X[n]) return I(n, s);
    s = s || 20;
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (s < 20 ? 1.75 : 1.5) +
      '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + X[n] + '</svg>';
  }
  function seg(sel, small) {
    return '<div class="seg' + (small ? ' sm' : '') + '" role="group" aria-label="Noch frei">' + ['Heute', 'Woche', 'bis 30. Nov.'].map(function (l, i) {
      return '<button aria-pressed="' + (i === sel) + '">' + l + '</button>';
    }).join('') + '</div>';
  }
  function check(label, on, neutral) { return '<label class="check' + (neutral ? ' neutral' : '') + '"><input type="checkbox"' + (on ? ' checked' : '') + '><span>' + label + '</span></label>'; }
  function radios(name, list, sel) {
    return '<div class="radioList">' + list.map(function (l, i) { return '<label class="radio"><input type="radio" name="' + name + '"' + (i === sel ? ' checked' : '') + '><span>' + l + '</span></label>'; }).join('') + '</div>';
  }
  function sw(on, label) { return '<button type="button" class="track" role="switch" aria-checked="' + !!on + '" aria-label="' + label + '"></button>'; }

  /* ---- card rows: a budget (name truncates, amount never) and a goal ---- */
  function brow(name, right, used, tone, hide) {
    return '<div class="qrow trunc"><div><span class="name"><span class="nm">' + name + '</span></span><span class="meta">· ' + right + '</span></div>' + _.bar(used, tone, false, hide) + '</div>';
  }
  function grow(name, cur, target, used, hide) {
    return '<div class="qrow trunc"><div><span class="name">' + I('target', 16) + '<span class="nm">' + name + '</span></span><span class="meta">' + (hide ? DOTS : '<span class="num">' + cur + ' von ' + target + ' €</span>') + '</span></div>' + _.bar(used, 'goal', false, hide) + '</div>';
  }
  function budgetNoch(v, hide) { return 'noch ' + eur(v, hide); }

  /* ---- the card "Geld" (direction A) in the states of phase 3.
     o: { st, hide, size: 's'|'m'|'l', tab, fig, line, capture, note, rows } ---- */
  function card(o) {
    var hide = !!o.hide;
    var s = '<section class="card' + (o.size === 'l' ? ' sizeL' : '') + '" data-hue="teal">' + _.head(hide) +
      '<div class="freeHead"><span class="kpiLabel">Noch frei</span>' + seg(o.tab || 0) + '</div>' +
      (hide ? _.mask() : '<p class="figure num">' + o.fig + ' €</p>') +
      '<p class="meta">' + o.line + '</p><p><a href="#">So entsteht die Zahl</a></p><hr class="hair">' +
      (o.capture || _.capture(null, true)) + (o.note || '') + (o.size === 's' ? '' : (o.rows || '')) + '</section>';
    return s;
  }
  var LINE = 'Gehalt kommt am 1. Dez. · ' + eur('692,02') + ' für 19 Tage';
  var CARD = {
    leer: function () { return window.M.cardA('leer'); },
    wenig: function () { return card({ fig: '36,42', line: eur('692,02') + ' für 19 Tage', rows: '' }); },
    viel: function () {
      var b = [brow('Freizeit', budgetNoch('23,50') + ' · <span class="warnText">fast aufgebraucht</span>', 80, 'warn'),
        brow('Lebensmittel und Drogerie für den ganzen Haushalt', budgetNoch('201,80'), 42),
        brow('Kinder, Schule und Vereinsbeiträge im Herbst', budgetNoch('1.104,50'), 31),
        brow('Haus, Garten und Reparaturen', budgetNoch('12.446,43'), 12)];
      var g = [grow('Urlaub', '790', '1.200', 66), grow('Notgroschen für unerwartete Ausgaben im Haushalt', '12.446', '15.000', 83)];
      return card({ size: 'l', tab: 2, fig: '12.446,43', line: 'Gehalt kommt am 1. Dez. · ' + eur('12.446,43') + ' für 19 Tage',
        rows: '<div class="quiet cols"><div class="col">' + b.join('') + '</div><div class="col">' + g.join('') + '</div></div>' });
    },
    ueber: function () { return card({ fig: '36,42', line: LINE, rows: _.quietRows(['201,80', 42], false, true) }); },
    null: function () {
      return card({ tab: 2, fig: '−57,98', line: 'Bis zum 30. Nov. ist <span class="num">57,98 €</span> mehr verplant, als da ist.', rows: _.quietRows(['201,80', 42], false, false) });
    },
    s: function () { return card({ size: 's', fig: '36,42', line: LINE }); },
    vorschlag: function () {
      var note = '<div class="payNote ask3">' + I('piggy', 16) + '<span>Gehalt ist da. <span class="num">150,00 €</span> für Urlaub zurücklegen?</span>' +
        '<span class="acts">' + btn('Zurücklegen', 'secondary sm') + btn('Anderer Betrag', 'ghost sm') + btn('Diesen Monat nicht', 'ghost sm') + '</span></div>';
      return card({ fig: '36,42', line: LINE, note: note, rows: _.quietRows(['201,80', 42], false, false) });
    },
    zahlungen: function () {
      return card({ fig: '36,42', line: LINE, note: '<a class="cardLink" href="#">' + I('receipt', 16) + '2 Vorschläge aus Zahlungen</a>', rows: _.quietRows(['201,80', 42], false, false) });
    },
    fehler: function () {
      var cap = '<div class="capture"><label class="control"><input inputmode="text" value="abc" aria-invalid="true" aria-label="Betrag"><span class="suffix">€</span></label>' +
        btn('Erfassen', 'primary', ' disabled') + btn('Geht das?', 'ghost') + '</div>' +
        '<p class="fieldNote" role="status">' + I('info', 16) + 'Das habe ich nicht als Betrag gelesen. Ein Betrag wie 12,90 reicht.</p>';
      return card({ fig: '36,42', line: LINE, capture: cap, rows: _.quietRows(['201,80', 42], false, false) });
    },
  };

  /* ---- "Geht das?" with free rows. o: { amount, what, chip, verdict, rows: [[label, value]], list, hide } ---- */
  function checkDlg(o) {
    var r = function (l, v) { return '<div><span>' + l + '</span><span class="v num">' + (o.hide ? DOTS : v) + '</span></div>'; };
    return '<div class="stage"><div class="dialog" role="dialog" aria-label="Geht das?"><span class="handle"></span>' +
      '<div class="dhead"><h3>Geht das?</h3></div>' +
      '<label class="control big">' + _.money(o.amount) + '</label>' +
      '<div class="field"><label>Wofür? (optional)</label><div class="control"><input value="' + (o.what || '') + '"></div></div>' +
      (o.chip ? '<div class="chips"><button type="button" class="chip" aria-pressed="true">' + o.chip + I('chevronDown', 16) + '</button></div>' : '') +
      '<p class="verdict">' + o.verdict + '</p><div class="res">' + o.rows.map(function (x) { return r(x[0], x[1]); }).join('') + '</div>' +
      '<div class="dfoot">' + btn('Ausgeben und buchen', (o.fits ? 'primary' : 'secondary') + ' full') /* primary only when it fits today */ + (o.list === false ? '' : btn('Auf die Bedenkzeit-Liste', 'secondary full')) + btn('Schließen', 'ghost full') + '</div></div></div>';
  }
  var CHECK = {
    traegt: { amount: '200,00', what: 'Winterstiefel', verdict: 'Mehr als heute frei ist. Bis zum 30. Nov. bleiben danach <span class="num">492,02 €</span>.',
      rows: [['Heute frei danach', '0,00 €'], ['Diese Woche frei danach', '0,00 €'], ['Bis 30. Nov. frei danach', '492,02 €']] },
    wartet: { amount: '12,90', what: '', verdict: 'Gehalt ist noch nicht gebucht – gerechnet ist mit dem, was da ist.', rows: [['Danach noch da', '7,10 €']] },
    aus: { amount: '12,90', what: '', chip: 'Lebensmittel', verdict: 'Die Antwort enthält Beträge. Zum Einblenden tippen', hide: true,
      rows: [['Heute frei danach'], ['Diese Woche frei danach'], ['Bis 30. Nov. frei danach'], ['Budget Lebensmittel danach']] },
    ohneListe: { amount: '12,90', what: '', chip: 'Lebensmittel', list: false, fits: true, verdict: 'Geht. Danach sind heute noch <span class="num">23,52 €</span> frei.',
      rows: [['Heute frei danach', '23,52 €'], ['Diese Woche frei danach', '132,78 €'], ['Bis 30. Nov. frei danach', '679,12 €'], ['Budget Lebensmittel danach', '188,90 €']] },
  };
  function toast() {
    var neighbours = window.innerWidth >= 900 ? window.M.neighbour('Heute', 'calendar') + window.M.neighbour('Wetter', 'cloudSun') : '';
    return '<div class="toastStage"><div class="slice">' + window.M.cardA('normal') + neighbours + '</div>' +
      '<div class="toast" role="status"><span class="toastText">Auf der Bedenkzeit-Liste bis <span class="num">Do., 19. Nov.</span></span>' +
      '<span class="toastActs"><button type="button" class="toastAction">Ansehen</button><button type="button" class="toastAction">Rückgängig</button></span></div></div>';
  }

  /* ---- Sparen. o: { name, cur, target, used, plan, where, hide, ask, hist, reached } ---- */
  function goal(o) {
    var hide = !!o.hide;
    var h = '<div class="head"><span class="plate">' + I('target', 16) + '</span><h3 class="title cut">' + o.name + '</h3>' +
      '<button type="button" class="btn ghost icon" aria-label="Mehr">' + I('more', 20) + '</button></div>';
    if (o.reached)
      return '<section class="card" data-hue="lime">' + h + '<p class="reached">Geschafft. <span class="num">1.200 €</span> für Urlaub.</p>' + _.bar(100, 'goal', true) +
        '<p class="meta">Liegt auf: Sparkonto</p></section>';
    return '<section class="card" data-hue="lime">' + h +
      (hide ? _.mask() : '<p class="figure m num">' + o.cur + ' von ' + o.target + ' €</p>') + _.bar(o.used, 'goal', true, hide) +
      '<p class="meta">' + o.plan + '</p>' +
      (o.ask ? '<div class="askBox" role="radiogroup" aria-labelledby="whereQ"><p id="whereQ">Wo liegt das Geld?</p><p class="muted">Bis dahin hält Nemo nichts dafür zurück.</p>' +
        radios('where', ['Girokonto', 'Sparkonto', 'Bargeld', 'Woanders'], -1) + '<div>' + btn('Speichern', 'secondary') + '</div></div>'
        : '<p class="meta">' + (o.where || 'Liegt auf: Sparkonto') + '</p>') +
      (o.hist ? '<p class="hist">' + I('undo', 16) + '<span>Aus dem Topf genommen · ' + eur('100,00', hide) + ' · 3. Nov.</span></p>' : '') +
      '<div>' + btn('Etwas dazulegen') + '</div></section>';
  }
  function deposit() {
    return '<div class="stage"><div class="dialog" role="dialog" aria-label="Etwas dazulegen"><span class="handle"></span>' +
      '<div class="dhead"><h3>Etwas dazulegen</h3><button type="button" class="btn ghost icon" aria-label="Schließen">' + I('close', 20) + '</button></div>' +
      '<p class="dlgNote">Urlaub · <span class="num">790 von 1.200 €</span></p>' +
      '<div class="field"><label>Betrag</label><label class="control big">' + _.money('50,00') + '</label></div>' +
      '<div class="field"><label>Datum</label><label class="control"><input value="Heute"><span class="suffix">' + I('calendar', 20) + '</span></label></div>' +
      check('Auch als Umbuchung buchen (Girokonto → Sparkonto)', true) +
      '<div class="dfoot">' + btn('Dazulegen', 'primary full') + btn('Abbrechen', 'ghost full') + '</div></div></div>';
  }
  function reachedFold() {
    return '<button type="button" class="foldHead" aria-expanded="false">' + I('chevronRight', 16) + 'Erreicht <span class="count">1</span></button>';
  }

  /* ---- Import: the line above the bookings ---- */
  function line(ic, title, meta, acts) {
    return '<div class="surface"><div class="irow wrap">' + icon(ic, 20) + '<div class="main"><span class="ttl">' + title + '</span>' + (meta ? '<span class="meta">' + meta + '</span>' : '') + '</div>' +
      (acts ? '<span class="acts">' + acts + '</span>' : '') + '</div></div>';
  }
  function importLine(k) {
    if (k === 'konto') return line('file', 'Sparkasse-Export erkannt', 'Auf welches Konto?', btn('Girokonto', 'secondary sm') + btn('Bargeld', 'secondary sm'));
    if (k === 'konto4') return '<div class="surface"><div class="irow wrap top">' + icon('file', 20) + '<div class="main"><span class="ttl">Sparkasse-Export erkannt</span><span class="meta" id="accQ">Auf welches Konto?</span>' +
      '<div role="radiogroup" aria-labelledby="accQ">' + radios('acc', ['Girokonto', 'Gemeinschaftskonto', 'Tagesgeld', 'Bargeld'], 0) + '</div><div>' + btn('Weiter', 'secondary sm') + '</div></div></div></div>';
    if (k === 'normal') return window.M.intakeImport();
    if (k === 'geloescht') return line('file', 'Sparkasse-Export erkannt', '14 neue Buchungen · 3 kannte ich schon · 1 hattest du gelöscht · 2 mit eigenen Einträgen zusammengeführt', btn('Übernehmen', 'primary sm') + btn('Ansehen', 'ghost sm'));
    if (k === 'fremd') return line('file', 'Diese Datei kenne ich nicht als Bank-Export.', 'Es gehen CSV, CAMT-XML, OFX und QIF.', btn('Schließen', 'ghost sm'));
    if (k === 'gross') return line('file', 'Die Datei ist größer als 5 MB.', 'Ein kürzerer Zeitraum geht.', btn('Schließen', 'ghost sm'));
    if (k === 'zeilen') return line('file', 'Die Datei hat mehr als 2.000 Zeilen.', 'Ein kürzerer Zeitraum geht.', btn('Schließen', 'ghost sm'));
    if (k === 'doppelt') return line('file', 'Diese Datei ist schon eingelesen.', '', btn('Schließen', 'ghost sm'));
    if (k === 'fertig') return window.M.intakeImport(true);
    if (k === 'gehalt') // one row of the preview
      return '<div class="surface" style="padding:var(--space-2) var(--space-4)"><div class="prev"><div class="prow"><span class="d">2. Dez.</span><span class="p">Musterfirma GmbH · Gehalt</span><span class="a num">+2.180,00 €</span>' +
        '<div class="ask2"><span>Ist das „Gehalt“ vom 1. Dez.?</span>' + btn('Ja', 'secondary sm') + btn('Nein, eigene Buchung', 'ghost sm') + '</div></div></div></div>';
  }
  function bookings(withTop) {
    var row = function (t, meta, a) { return '<div class="brow">' + I('receipt', 20) + '<div class="main"><span class="ttl">' + t + '</span><span class="meta">' + meta + '</span></div><span class="a num">' + a + '</span></div>'; };
    return (withTop || '') + '<div class="toolRow"><label class="control">' + icon('search', 20) + '<input placeholder="Buchungen durchsuchen"></label>' + btn(icon('upload', 20) + 'Datei einlesen', 'ghost muteText') + '</div>' +
      '<div><div class="ghead">Heute</div><div class="surface">' + row('Bäckerei Beispiel', 'Lebensmittel · Girokonto', '−12,90 €') + row('Buchladen Seitenweise', 'Freizeit · Girokonto', '−16,99 €') + '</div></div>' +
      '<div><div class="ghead">Mi., 11. Nov.</div><div class="surface">' + row('Stadtwerke Musterstadt', 'Wohnen · Girokonto', '−86,40 €') + '</div></div>';
  }
  function previewDialog() {
    var p = function (d, pay, a, extra, known) {
      return '<div class="prow' + (known ? ' known' : '') + '"><span class="d">' + d + '</span><span class="p">' + pay + '</span><span class="a num">' + a + '</span>' + (extra || '') + '</div>';
    };
    return '<div class="stage"><div class="dialog wide" role="dialog" aria-label="Sparkasse-Export"><span class="handle"></span>' +
      '<div class="dhead"><h3>Sparkasse-Export</h3><button type="button" class="btn ghost icon" aria-label="Schließen">' + I('close', 20) + '</button></div>' +
      '<p class="dlgNote">14 neue Buchungen · 3 kannte ich schon · 1 hattest du gelöscht · 2 mit eigenen Einträgen zusammengeführt</p><div class="prev">' +
      p('12. Nov.', 'Bäckerei Beispiel', '−12,90 €', check('mit Eintrag vom 12. Nov. zusammengeführt', true, true)) +
      p('11. Nov.', 'Buchladen Seitenweise', '−16,99 €', check('mit Eintrag vom 12. Nov. zusammengeführt', true, true)) +
      p('10. Nov.', 'Stadtwerke Musterstadt', '−86,40 €', check('Als bezahlt markieren', true, true)) +
      p('9. Nov.', 'Bäckerei Beispiel', '−4,20 €') +
      p('6. Nov.', 'Buchladen Seitenweise', '−23,00 €') +
      p('4. Nov.', 'Kiosk am Markt', '−3,50 €', check('<span class="mark">hattest du gelöscht</span>', false, true), true) +
      p('3. Nov.', 'Wolkenplatz', '−2,99 €', '<span class="mark">kannte ich schon</span>', true) + '</div>' +
      '<div class="dfoot">' + btn('Übernehmen', 'primary full') + btn('Schließen', 'ghost full') + '</div></div></div>';
  }
  function folderRows() {
    var r = function (desc, ctl, note) {
      return '<div class="srow"><div class="text"><span class="label">Ordner für Bank-Exporte</span>' + (desc ? '<span class="desc">' + desc + '</span>' : '') + '</div><div class="ctl">' + ctl + '</div>' + (note || '') + '</div>';
    };
    var HINT = 'Neue Dateien darin erscheinen als Import-Zeile. Nemo liest nur und nur, solange die App läuft.';
    return {
      off: '<div class="setCard">' + r(HINT, '<span class="muted">Aus</span>' + btn(icon('folder', 20) + 'Ordner wählen', 'secondary sm')) + '</div>',
      on: '<div class="setCard">' + r('…/Bank-Exporte', btn(icon('folder', 20) + 'Ordner wählen', 'secondary sm') + btn('Ordner nicht mehr beobachten', 'ghost sm'),
        '<p class="note">' + I('info', 16) + 'Dateien, die schon im Ordner liegen, liest Nemo nicht von selbst ein.</p>') + '</div>',
      refused: '<div class="setCard">' + r(HINT, '<span class="muted">Aus</span>' + btn(icon('folder', 20) + 'Ordner wählen', 'secondary sm'),
        '<p class="note" role="status">' + I('info', 16) + 'Bitte einen eigenen Ordner nur für Bank-Exporte wählen.</p>') + '</div>',
    };
  }

  /* ---- Payment notifications ---- */
  function notesStep(n) {
    var body;
    if (n === 1) body = '<div class="stepText"><p>Android gibt Nemo dafür Zugriff auf alle Benachrichtigungen aller Apps – auch darauf, sie wegzuwischen oder darauf zu antworten. Nemo tut das nie.</p>' +
      '<p>Nemo behält nur Betrag, Händler und Tag – und nur von den Apps, die du unten wählst; solange ein Vorschlag wartet, auch, von welcher App er kam. Nichts davon verlässt das Gerät.</p></div>' +
      '<div class="dfoot">' + btn('Weiter', 'primary full') + btn('Nicht jetzt', 'ghost full') + '</div>';
    if (n === 2) body = '<div class="field"><span class="flabel">Von welchen Apps?</span><div class="appList">' + check('Google Wallet', true) + check('PayPal', true) +
      '<p class="muted">Deine Bank-App fehlt? Sie kommt dazu, sobald ihre Texte bekannt sind.</p></div></div>' +
      '<div class="dfoot">' + btn('Weiter', 'primary full') + btn('Nicht jetzt', 'ghost full') + '</div>';
    if (n === 3) body = '<div class="dfoot">' + btn('Zugriff erlauben', 'primary full') + '</div>' +
      '<div class="fold"><p>Android blockiert das zuerst bei Apps, die nicht aus dem Play Store kommen. So geht es:</p>' +
      '<ol><li>Einstellungen → Apps → Nemo öffnen.</li><li>Oben rechts das Menü (drei Punkte) → „Eingeschränkte Einstellungen zulassen“.</li><li>Zurück zu Nemo, noch einmal „Zugriff erlauben“.</li></ol></div>' +
      '<div class="dfoot">' + btn('Nicht jetzt', 'ghost full') + '</div>';
    if (n === 4) body = '<p class="doneLine">' + I('check', 20) + '<span>Eingeschaltet. Vorschläge erscheinen bei den Buchungen.</span></p>' +
      '<div class="dfoot">' + btn('Fertig', 'primary full') + '</div>';
    return '<div class="stage"><div class="dialog" role="dialog" aria-label="Zahlungen aus Benachrichtigungen"><span class="handle"></span>' +
      '<div class="dhead"><h3>Zahlungen aus Benachrichtigungen</h3><button type="button" class="btn ghost icon" aria-label="Schließen">' + I('close', 20) + '</button></div>' + body + '</div></div>';
  }
  function suggest(o) {
    var hide = o && o.hide;
    var row = function (t, v, when, maybe) {
      return '<li class="item"><div class="irow wrap">' + I('receipt', 20) + '<div class="main"><span class="ttl">' + t + '</span><span class="meta">' + eur(v, hide) + ' · ' + when +
        (maybe ? ' · vielleicht dieselbe Zahlung' : '') + '</span></div>' +
        '<span class="acts">' + btn('Buchen', 'secondary sm') + btn('Verwerfen', 'ghost sm') + '</span></div></li>';
    };
    return '<div data-hue="teal"><div class="ghead">Vorschläge <span class="count">3</span></div><ul class="surface" style="list-style:none;margin:0">' +
      row('Bäckerei Beispiel', '12,90', 'heute') + row('Bäckerei Beispiel', '12,90', 'heute', true) + row('Buchladen Seitenweise', '16,99', 'gestern') + '</ul>' +
      '<p class="meta" style="margin-top:var(--space-2)">Aus Benachrichtigungen von Google Wallet und PayPal. Nichts wird von selbst gebucht.</p></div>';
  }
  function notesRows() {
    var r = function (on, note) {
      return '<div class="setCard"><div class="srow"><div class="text"><span class="label">Zahlungen aus Benachrichtigungen</span><span class="desc">' +
        (on ? 'Google Wallet, PayPal' : 'Aus') + '</span></div><div class="ctl">' + sw(on, 'Zahlungen aus Benachrichtigungen') + '</div>' + (note || '') + '</div></div>';
    };
    // just switched off while Android still grants the access
    var offNote = '<div class="note offNote">' + I('info', 16) + '<div><p>Ausgeschaltet. Wartende Vorschläge sind gelöscht. Nemo liest keine Benachrichtigungen mehr.</p>' +
      '<p>Den Zugriff selbst nimmst du in den Android-Einstellungen zurück.</p>' + btn('Android-Einstellungen öffnen', 'secondary sm') + '</div></div>';
    return { off: r(false), on: r(true), switchedOff: r(false, offNote) };
  }

  /* ---- the finance page in the app's frame. o: { tab: 'monat'|'buchungen'|'konten', st, drop } ---- */
  var UP = [['Streamly', '12,99', '15. Nov. · Abo'], ['Stadtwerke Musterstadt', '86,40', '17. Nov. · Rechnung'], ['Fitwerk', '29,90', '20. Nov. · Abo'],
    ['Zahnarzt Dr. Beispiel', '120,00', '24. Nov. · Rechnung'], ['Wolkenplatz', '2,99', '28. Nov. · Abo']];
  function upRow(t, v, meta) {
    return '<a class="urow" href="#"><div class="main"><span class="ttl">' + t + '</span><span class="meta">' + meta + '</span></div><span class="a num">' + v + ' €</span>' + I('chevronRight', 16) + '</a>';
  }
  function upcoming(many) {
    return '<section class="blk"><h2 class="blockH">Was noch kommt</h2><div class="surface">' +
      upRow('Radladen Kette &amp; Co', '45,00', '<span class="overdue">Frist war am 10. Nov.</span> · Rechnung') +
      UP.map(function (u) { return upRow(u[0], u[1], u[2]); }).join('') +
      (many ? '<a class="moreLink" href="#">Alle 12 anzeigen</a>' : '') + '</div>' +
      '<div class="sumLine"><span>Zusammen</span><span class="num">' + (many ? '511,65' : '297,28') + ' €</span></div></section>';
  }
  function freeBlock(o) {
    return '<section class="card" data-hue="teal"><div class="freeHead"><span class="kpiLabel">Noch frei</span>' + seg(0) + '</div>' +
      '<p class="figure num">36,42 €</p><p class="meta">' + (o.wenig ? eur('692,02') + ' für 19 Tage' : LINE) + '</p>' +
      _.capture(null, true) + '</section>';
  }
  function moneyRows(o) {
    if (o.wenig) return '';
    return '<section class="blk"><h2 class="blockH">Budgets</h2><div class="card" data-hue="teal">' + _.quietRows(['201,80', 42], false, o.st === 'ueber') + '</div></section>';
  }
  function placeholders() {
    return ['Einnahmen · Ausgaben · Ergebnis', 'Verlauf im Monat', 'Wohin das Geld ging'].map(function (t) { return '<div class="phBlock">' + t + '</div>'; }).join('');
  }
  function frame(tab, body, noFigure) {
    var T = ['Monat', 'Buchungen', 'Verlauf', 'Konten'], cur = { monat: 0, buchungen: 1, konten: 3 }[tab];
    return '<div class="app" data-hue="teal"><header class="appHead"><div class="inner"><div class="titleRow"><span class="plate">' + I('wallet', 20) + '</span><h1>Finanzen</h1>' +
      (noFigure ? '' : '<div class="hfig">' + seg(0, true) + '<div class="fv"><span class="v num">36,42 €</span><span class="dt">Noch frei</span></div></div>') + '</div>' +
      (noFigure ? '' : '<div class="subRow">' + seg(0, true) + '</div>') +
      '<nav class="appTabs" aria-label="Ansichten">' + T.map(function (l, i) { return '<a class="tab" href="#"' + (i === cur ? ' aria-current="page"' : '') + '>' + l + '</a>'; }).join('') + '</nav></div></header>' +
      '<main class="appBody">' + body + '</main></div>';
  }
  function page(o) {
    if (o.tab === 'buchungen')
      return frame('buchungen', window.M.intakeSuggest() + window.M.intakeImport() + bookings());
    if (o.tab === 'konten') {
      var acc = function (t, kind, v, off) {
        return '<div class="brow">' + I('wallet', 20) + '<div class="main"><span class="ttl">' + t + '</span><span class="meta">' + kind + (off ? '<span class="notCount">zählt nicht mit</span>' : '') + '</span></div><span class="a num">' + v + ' €</span>' +
          '<button type="button" class="btn ghost icon" aria-label="Mehr">' + I('more', 20) + '</button></div>';
      };
      return frame('konten', '<div class="surface">' + acc('Girokonto', 'Girokonto', '1.034,30') + acc('Bargeld', 'Bargeld', '35,00') + acc('Sparkonto', 'Sparkonto', '2.750,00', true) + '</div>');
    }
    if (o.st === 'leer')
      return frame('monat', '<section class="card" data-hue="teal"><p>Noch kein Konto. Ein Kontostand reicht für die erste Zahl.</p><div>' + btn('Konto anlegen', 'primary') + '</div></section>', true);
    var wenig = o.st === 'wenig';
    return frame('monat', freeBlock({ wenig: wenig }) +
      '<button type="button" class="foldBlock" aria-expanded="false">' + I('chevronRight', 16) + 'So entsteht die Zahl</button>' +
      (wenig ? '' : upcoming(o.st === 'viel')) + moneyRows({ wenig: wenig, st: o.st }) +
      (wenig ? '' : '') + placeholders());
  }
  function accountEditor() {
    return '<div class="stage"><div class="dialog" role="dialog" aria-label="Konto bearbeiten"><span class="handle"></span>' +
      '<div class="dhead"><h3>Konto bearbeiten</h3><button type="button" class="btn ghost icon" aria-label="Schließen">' + I('close', 20) + '</button></div>' +
      '<div class="field"><label>Kontoname</label><div class="control"><input value="Sparkonto"></div></div>' +
      '<div class="field"><label>Art des Kontos</label><label class="control"><select><option>Sparkonto</option></select>' + I('chevronDown', 16) + '</label></div>' +
      '<div class="switchRow"><span class="text"><span style="font-weight:500">Zählt zum Ausgeben</span></span>' + sw(false, 'Zählt zum Ausgeben') + '</div>' +
      '<div class="dfoot">' + btn('Speichern', 'primary full') + btn('Abbrechen', 'ghost full') + '</div></div></div>';
  }
  function drop() {
    return '<div class="dropWrap">' + frame('buchungen', window.M.intakeSuggest() + bookings()) +
      '<div class="dropLayer"><div class="dropZone">' + icon('upload', 32) + '<span>Zum Einlesen loslassen</span></div></div></div>';
  }

  window.P3 = { card: function (st) { return CARD[st](); }, check: function (k) { return checkDlg(CHECK[k]); }, toast: toast, goal: goal, deposit: deposit, reachedFold: reachedFold,
    importLine: importLine, bookings: bookings, previewDialog: previewDialog, drop: drop, folderRows: folderRows, notesStep: notesStep, suggest: suggest, notesRows: notesRows,
    page: page, accountEditor: accountEditor };
})();
