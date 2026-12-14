/* Finance & saving – builders for the mock pieces (card A, card B, "Geht das?", Bedenkzeit, Sparen, the formula).
   Every amount comes from the fixed sample data below (today Do., 12. Nov. 2026); every UI text is the briefed copy.
   window.M = { cardA(state), cardB(state), neighbour(title, icon), check(variant), wait(), save*(), formula(), intake*() } */
(function () {
  var I = window.Icons.icon;
  var DOTS = '<span class="dots" aria-hidden="true">••••</span>';
  // € amounts as formatMoney prints them; `hide` = "Werte ausblenden" on
  function eur(v, hide) { return hide ? DOTS : '<span class="num">' + v + ' €</span>'; }
  function btn(text, kind, extra) { return '<button type="button" class="btn ' + (kind || 'secondary') + '"' + (extra || '') + '>' + text + '</button>'; }
  function head(hide) {
    return '<div class="head"><span class="plate">' + I('wallet', 16) + '</span><h3 class="title">Geld</h3>' +
      '<button type="button" class="btn ghost icon" aria-label="Werte ausblenden"' + (hide ? ' aria-pressed="true"' : '') + '>' + I(hide ? 'eyeOff' : 'eye', 20) + '</button></div>';
  }
  function mask() {
    return '<button type="button" class="mask" aria-label="Ausgeblendet. Zum Einblenden tippen">' + I('eyeOff', 16) + '<span aria-hidden="true">••••</span><span class="hint">Zum Einblenden tippen</span></button>';
  }
  // with `hide` the bar is an empty neutral track: a picture must not tell more than the masked text
  function bar(used, tone, thick, hide) { return '<div class="bar' + (thick ? ' thick' : '') + '">' + (hide ? '' : '<i class="' + (tone || '') + '" style="width:' + used + '%"></i>') + '</div>'; }
  var PHONE = window.innerWidth < 900; // the phone gets the number pad, the desktop the free-text line
  function money(v) { return '<input inputmode="decimal" value="' + v + '" aria-label="Betrag"><span class="suffix">€</span>'; }
  // the input row of A (also the inline form of B)
  function capture(value, withCheck) {
    return '<div class="capture"><label class="control">' +
      (value ? money(value) : (PHONE ? '<input inputmode="decimal" placeholder="Betrag"' : '<input inputmode="text" placeholder="Betrag, z. B. 12,90 Bäcker"') + ' aria-label="Betrag"><span class="suffix">€</span>') +
      '</label>' + btn('Erfassen', 'primary') + (withCheck ? btn('Geht das?', 'ghost') : '') + '</div>';
  }
  // the confirmation row after recording: with a word (category known) or without (pick one in one tap)
  function done(kind, hide) {
    var ok = I('check', 16).replace('<svg', '<svg class="okIcon"');
    if (kind === 'pick')
      return '<div class="done pick" role="status"><strong>' + ok + '<span>' + eur('12,90', hide) + ' erfasst</span></strong>' + btn('Rückgängig', 'ghost sm') +
        '<div class="chips" role="group">' + ['Lebensmittel', 'Freizeit', 'Unterwegs'].map(function (c) { return '<button type="button" class="chip">' + c + '</button>'; }).join('') + '</div></div>';
    return '<div class="done" role="status"><strong>' + ok + '<span>' + eur('12,90', hide) + ' erfasst · Lebensmittel</span></strong>' +
      '<span class="acts">' + btn('Ändern', 'ghost sm') + btn('Rückgängig', 'ghost sm') + '</span></div>';
  }
  // `over`: the 60 € of "heute alles ausgegeben" went to Freizeit – calm warning ink, bar full, no red
  function quietRows(food, hide, over) {
    var row = function (name, right, b) { return '<div class="qrow"><div><span class="name">' + name + '</span><span class="meta">· ' + right + '</span></div>' + b + '</div>'; };
    return '<div class="quiet">' +
      row('Lebensmittel', 'noch ' + eur(food[0], hide), bar(food[1], '', false, hide)) +
      (over ? row('Freizeit', '<span class="warnText"><span class="num">36,50 €</span> über dem Budget</span>', bar(100, 'warn', false, hide))
        : row('Freizeit', 'noch ' + eur('23,50', hide) + (hide ? '' : ' · <span class="warnText">fast aufgebraucht</span>'), bar(80, 'warn', false, hide))) +
      row(I('target', 16) + 'Urlaub', hide ? DOTS : '<span class="num">790 von 1.200 €</span>', bar(66, 'goal', false, hide)) + '</div>';
  }

  /* Direction A – "Eine Zahl, ein Feld". states: normal | erfasst | ohneWort | aus | leer | alles | gehalt */
  function cardA(st) {
    var hide = st === 'aus', pay = st === 'gehalt';
    if (st === 'leer')
      return '<section class="card" data-hue="teal">' + head() + '<p>Noch kein Konto. Ein Kontostand reicht für die erste Zahl.</p><div>' + btn('Konto anlegen', 'primary') + '</div></section>';
    var after = st === 'erfasst' || st === 'ohneWort'; // "aus" shows the normal layout (with the input row)
    var fig = st === 'alles' ? '0,00' : pay ? '20,00' : after ? '23,52' : '36,42';
    var line = st === 'alles'
      ? 'Heute ist nichts mehr frei · diese Woche noch ' + eur('85,68')
      : pay ? 'Bis es gebucht ist, zählt nur, was da ist.'
      : 'Gehalt kommt am 1. Dez. · ' + eur(after ? '679,12' : '692,02', hide) + ' für 19 Tage';
    var foodAfter = st === 'erfasst';
    // salary day, salary not booked yet: one quiet line above the figure block
    var payLine = pay ? '<div class="payNote" role="status">' + I('info', 16) + '<span>Gehalt von heute ist noch nicht gebucht.</span>' +
      '<span class="acts">' + btn('Ist da', 'secondary sm') + btn('Kommt noch', 'ghost sm') + '</span></div>' : '';
    return '<section class="card" data-hue="teal">' + head(hide) + payLine +
      // while the salary waits there is no split into today / week / horizon: one figure, "Noch da"
      (pay ? '<div class="freeHead"><span class="kpiLabel">Noch da</span></div>'
        : '<div class="freeHead"><span class="kpiLabel">Noch frei</span><div class="seg" role="group" aria-label="Noch frei"><button aria-pressed="true">Heute</button><button aria-pressed="false">Woche</button><button aria-pressed="false">bis 30. Nov.</button></div></div>') +
      (hide ? mask() : '<p class="figure num">' + fig + ' €</p>') +
      '<p class="meta">' + line + '</p>' +
      '<p><a href="#">So entsteht die Zahl</a></p><hr class="hair">' +
      (st === 'erfasst' ? done('word') : st === 'ohneWort' ? done('pick') : capture(null, true)) +
      quietRows(foodAfter ? ['188,90', 46] : ['201,80', 42], hide, st === 'alles') + '</section>';
  }

  /* Direction B – "Umschläge". states: normal | erfasst | aus */
  function cardB(st) {
    var hide = st === 'aus', after = st === 'erfasst';
    var free = after ? '679,12' : '692,02', fv = after ? 679.12 : 692.02, total = 297.28 + 80 + fv;
    var pct = function (v) { return (v / total * 100).toFixed(2) + '%'; };
    var tile = function (t, v, s, open) {
      return '<button type="button" class="tile"' + (open ? ' aria-expanded="true"' : '') + '><span class="t">' + t + '</span><span class="v">' + v + '</span>' + (s ? '<span class="s">' + s + '</span>' : '') + '</button>';
    };
    return '<section class="card" data-hue="teal">' + head(hide) +
      '<div class="bline"><span class="lab">Noch frei bis 30. Nov.</span>' + (hide ? mask() : '<span class="figure m num">' + free + ' €</span>') +
      '<span class="meta right">heute ' + eur(after ? '23,52' : '36,42', hide) + '</span></div>' +
      (hide ? '<div class="stack" aria-hidden="true"><i class="track"></i></div>'
        : '<div class="stack" aria-hidden="true"><i class="sw-going" style="width:' + pct(297.28) + '"></i><i class="sw-goal" style="width:' + pct(80) + '"></i><i class="sw-free" style="width:' + pct(fv) + '"></i></div>') +
      '<div class="legend"><span><i class="sw-going"></i>Geht noch ab ' + eur('297,28', hide) + '</span><span><i class="sw-goal"></i>Zurückgelegt ' + eur('80,00', hide) + '</span><span><i class="sw-free"></i>Frei ' + eur(free, hide) + '</span></div>' +
      '<div class="tiles">' + tile('Lebensmittel', 'noch ' + eur(after ? '188,90' : '201,80', hide), '', after) +
      tile('Freizeit', 'noch ' + eur('23,50', hide), hide ? '' : '<span class="warnText">fast aufgebraucht</span>') +
      tile(I('target', 16) + 'Urlaub', hide ? DOTS : '<span class="num">790 / 1.200 €</span>') + '</div>' +
      (after ? '<div class="inlineForm">' + capture('12,90') + done('word') + '</div>' : '<p class="meta">Umschlag antippen, Betrag eingeben.</p>') +
      '<div class="bfoot"><span></span>' + btn('Geht das?', 'ghost') + '</div></section>';
  }

  function neighbour(title, icon) {
    var ph = function (w) { return '<div class="ph" style="width:' + w + '%"></div>'; };
    return '<section class="card ghostCard" data-hue="slate"><div class="head"><span class="plate">' + I(icon, 16) + '</span><h3 class="title">' + title + '</h3></div>' +
      ph(70) + ph(90) + ph(55) + ph(80) + ph(40) + '</section>';
  }

  // the order picture: Kontostand next to Geld, its figure in the smaller secondary KPI size
  function balance() {
    return '<section class="card" data-hue="teal"><div class="head"><span class="plate">' + I('wallet', 16) + '</span><h3 class="title">Kontostand</h3></div>' +
      '<p class="figure s num">3.819,30 €</p><p class="meta">Vermögen · 3 Konten</p></section>';
  }

  /* "Geht das?" – variants geht | woche | mehr */
  var CHECK = {
    geht: { amount: '12,90', what: '', chip: 'Lebensmittel', verdict: 'Geht. Danach sind heute noch <span class="num">23,52 €</span> frei.', rows: ['23,52 €', '132,78 €', '679,12 €'], budget: ['Budget Lebensmittel danach', '188,90 €'] },
    woche: { amount: '60,00', what: 'Kopfhörer', chip: 'Freizeit', verdict: 'Mehr als heute frei ist. Die Woche trägt es: danach bleiben <span class="num">85,68 €</span>.', rows: ['0,00 €', '85,68 €', '632,02 €'], budget: ['Budget Freizeit danach', '<span class="warnText">36,50 € darüber</span>'] },
    mehr: { amount: '750,00', what: 'Fahrrad', chip: '', verdict: 'Das ist mehr, als bis zum 30. Nov. frei ist. Es fehlen <span class="num">57,98 €</span>.', rows: [null, null, '−57,98 €'], wait: true },
  };
  function check(k) {
    var c = CHECK[k], r = function (l, v) { return '<div><span>' + l + '</span><span class="v num">' + v + '</span></div>'; };
    return '<div class="stage"><div class="dialog" role="dialog" aria-label="Geht das?"><span class="handle"></span>' +
      '<div class="dhead"><h3>Geht das?</h3></div>' +
      '<label class="control big">' + money(c.amount) + '</label>' +
      '<div class="field"><label>Wofür? (optional)</label><div class="control"><input value="' + c.what + '"></div></div>' +
      (c.chip ? '<div class="chips"><button type="button" class="chip" aria-pressed="true">' + c.chip + I('chevronDown', 16) + '</button></div>' : '') +
      '<p class="verdict">' + c.verdict + '</p><div class="res">' +
      (c.rows[0] ? r('Heute frei danach', c.rows[0]) : '') + (c.rows[1] ? r('Diese Woche frei danach', c.rows[1]) : '') + r('Bis 30. Nov. frei danach', c.rows[2]) + (c.budget ? r(c.budget[0], c.budget[1]) : '') + '</div>' +
      // the same order and emphasis in every variant
      '<div class="dfoot">' + btn('Ausgeben und buchen', (k === 'geht' ? 'primary' : 'secondary') + ' full') /* primary only when it fits today */ + btn('Auf die Bedenkzeit-Liste', 'secondary full') + btn('Schließen', 'ghost full') +
      (c.wait ? '<a class="or" href="#">Oder als Sparziel anlegen</a>' : '') + '</div></div></div>';
  }

  /* Bedenkzeit in the Merkliste */
  function wait() {
    var more = '<button type="button" class="btn ghost icon" aria-label="Mehr">' + I('more', 20) + '</button>';
    var row = function (t, meta, open) {
      return '<li class="item"' + (open ? ' data-expanded' : '') + '><div class="irow">' + I('hourglass', 20) + '<div class="main"><span class="ttl">' + t + '</span><span class="meta">' + meta + '</span></div>' + more + '</div>' +
        (open ? '<div class="expand"><p>Noch wichtig?</p>' + btn('Geht das?', 'secondary sm') + btn('Doch nicht', 'ghost sm') + btn('Länger überlegen', 'ghost sm') + '</div>' : '') + '</li>';
    };
    return '<div class="pageCol" data-hue="indigo"><h2 class="pageTitle"><span class="plate">' + I('bookmark', 20) + '</span>Merkliste</h2>' +
      '<form class="addForm" onsubmit="return false"><div class="field"><label>Was?</label><div class="control"><input></div></div>' +
      '<div class="field"><label>Preis (optional)</label><label class="control"><input inputmode="decimal"><span class="suffix">€</span></label></div>' +
      '<div class="field"><label>Bedenkzeit</label><label class="control"><select><option>1 Tag</option><option selected>1 Woche</option><option>1 Monat</option><option>keine</option></select>' + I('chevronDown', 16) + '</label></div>' +
      btn('Merken', 'primary') + '</form>' +
      '<div><div class="ghead">Bedenkzeit <span class="count">3</span></div><ul class="surface" style="list-style:none;margin:0">' +
      row('Kopfhörer', '<span class="num">60,00 €</span> · Bedenkzeit bis Do., 19. Nov.') +
      row('Fahrrad', '<span class="num">750,00 €</span> · Bedenkzeit bis Sa., 12. Dez.') +
      row('Winterstiefel', '<span class="num">120,00 €</span> · Bedenkzeit vorbei', true) + '</ul></div>' +
      '<p class="quietLine"><span class="muted">Zuletzt nicht gekauft: Regenjacke · <span class="num">89,00 €</span> behalten</span><a href="#">In ein Sparziel legen</a></p></div>';
  }

  /* Sparen */
  function saveAsk(doneState) {
    return '<section class="card" data-hue="lime"><div class="ask"><span class="plate">' + I('piggy', 16) + '</span><div>' +
      (doneState ? '<p style="display:flex;flex-wrap:wrap;align-items:center;gap:0 8px"><span><span class="num">150,00 €</span> für Urlaub zurückgelegt.</span><span class="muted">·</span>' + btn('Rückgängig', 'ghost sm') + '</p>'
        : '<p>Gehalt ist da. <span class="num">150,00 €</span> für Urlaub zurücklegen?</p><div class="actions">' + btn('Zurücklegen', 'secondary') + btn('Anderer Betrag') + btn('Diesen Monat nicht', 'ghost') + '</div>') +
      '</div></div></section>';
  }
  function goal(name, fig, used, plan, where) {
    return '<section class="card" data-hue="lime"><div class="head"><span class="plate">' + I('target', 16) + '</span><h3 class="title">' + name + '</h3>' +
      '<button type="button" class="btn ghost icon" aria-label="Mehr">' + I('more', 20) + '</button></div>' +
      '<p class="figure m num">' + fig + '</p>' + bar(used, 'goal', true) + '<p class="meta">' + plan + '</p><p class="meta">' + where + '</p>' +
      '<div>' + btn('Etwas dazulegen') + '</div></section>';
  }
  function saveGoals() {
    return '<div class="goals">' + goal('Urlaub', '790 von 1.200 €', 66, '150 € im Monat · im Februar erreicht', 'Liegt auf: Sparkonto') +
      goal('Neues Rad', '80 von 750 €', 11, 'ohne festen Betrag', 'Liegt auf: Girokonto (zählt nicht als frei)') + '</div>';
  }
  function saveLeft() {
    return '<section class="card" data-hue="lime"><div class="ask"><span class="plate">' + I('piggy', 16) + '</span><div><p>Seit dem letzten Geldeingang sind <span class="num">38,00 €</span> übrig. In ein Ziel legen?</p>' +
      '<div class="actions">' + btn('Für Urlaub') + btn('Für Neues Rad') + btn('Lassen', 'ghost') + '</div></div></div></section>';
  }
  function saveEmpty() {
    return '<section class="card" data-hue="lime"><div class="head"><span class="plate">' + I('target', 16) + '</span><h3 class="title">Sparziele</h3></div><p>Noch kein Sparziel. Ein Ziel reicht.</p><div>' + btn('Ziel anlegen', 'primary') + '</div></section>';
  }

  /* Intake: suggestions from payment notifications (a GroupedList group) and the import result row */
  function intakeSuggest() {
    var row = function (t, v, when) {
      return '<li class="item"><div class="irow wrap">' + I('receipt', 20) + '<div class="main"><span class="ttl">' + t + '</span><span class="meta"><span class="num">' + v + ' €</span> · ' + when + '</span></div>' +
        '<span class="acts">' + btn('Buchen', 'secondary sm') + btn('Verwerfen', 'ghost sm') + '</span></div></li>';
    };
    return '<div><div class="ghead">Vorschläge <span class="count">2</span></div><ul class="surface" style="list-style:none;margin:0">' +
      row('Bäckerei Beispiel', '12,90', 'heute') + row('Buchladen Seitenweise', '16,99', 'gestern') + '</ul>' +
      '<p class="meta" style="margin-top:var(--space-2)">Aus Benachrichtigungen von Google Wallet und PayPal. Nichts wird von selbst gebucht.</p></div>';
  }
  function intakeImport(doneState) {
    if (doneState)
      return '<div class="surface"><div class="irow">' + I('check', 20).replace('<svg', '<svg class="okIcon"') +
        '<p style="display:flex;flex-wrap:wrap;align-items:center;gap:0 8px"><span>14 Buchungen übernommen.</span><span class="muted">·</span>' + btn('Rückgängig', 'ghost sm') + '</p></div></div>';
    return '<div class="surface"><div class="irow wrap">' + I('file', 20) + '<div class="main"><span class="ttl">Sparkasse-Export erkannt</span>' +
      '<span class="meta">14 neue Buchungen · 3 kannte ich schon · 2 mit eigenen Einträgen zusammengeführt</span></div>' +
      '<span class="acts">' + btn('Übernehmen', 'primary sm') + btn('Ansehen', 'ghost sm') + '</span></div></div>';
  }

  /* "So entsteht die Zahl" */
  function formula() {
    var g = function (open, l, v, subs) {
      return '<div class="grp"><div class="r"><button type="button" class="g l" aria-expanded="' + open + '">' + I(open ? 'chevronDown' : 'chevronRight', 16) + l + '</button><span class="v num">' + v + '</span></div>' +
        (open ? subs.map(function (s) { return '<div class="r sub"><span class="l">' + s[0] + '</span><span class="v num">' + (s[1] || '') + '</span></div>'; }).join('') : '') + '</div>';
    };
    return '<div class="stage"><div class="dialog wide" role="dialog" aria-label="So entsteht die Zahl"><span class="handle"></span>' +
      '<div class="dhead"><h3>So entsteht die Zahl</h3><button type="button" class="btn ghost icon" aria-label="Schließen">' + I('close', 20) + '</button></div><div class="fx">' +
      g(true, 'Zum Ausgeben', '1.069,30 €', [['Girokonto', '1.034,30 €'], ['Bargeld', '35,00 €'], ['<span class="muted">Sparkonto zählt nicht mit</span> · <a href="#">Konten wählen</a>']]) +
      g(true, 'Geht sicher noch ab bis 30. Nov.', '− 297,28 €', [['Abos: Streamly 15. · Fitwerk 20. · Wolkenplatz 28.', '45,88 €'],
        ['Rechnungen: Radladen Kette &amp; Co (<span class="overdue">Frist war am 10. Nov.</span>) · Stadtwerke Musterstadt 17. · Zahnarzt Dr. Beispiel 24.', '251,40 €']]) +
      g(false, 'Zurückgelegt', '− 80,00 €', [['Neues Rad (liegt auf dem Girokonto)', '80,00 €']]) +
      '<div class="total"><div class="r tot"><span class="l" style="font-weight:600">Noch frei bis 30. Nov.</span><span class="v num">692,02 €</span></div>' +
      '<div class="r sub"><span class="l">geteilt durch 19 Tage → heute</span><span class="v num">36,42 €</span></div>' +
      '<div class="r sub"><span class="l">bis Sonntag (4 Tage) → diese Woche</span><span class="v num">145,68 €</span></div></div></div>' +
      '<p class="meta">Gehalt am 1. Dez. zählt erst, wenn es da ist.</p></div></div>';
  }

  // phase-3 pages (cards3.js) build on the same pieces
  window.M = { _: { I: I, DOTS: DOTS, eur: eur, btn: btn, head: head, mask: mask, bar: bar, money: money, capture: capture, done: done, quietRows: quietRows, PHONE: PHONE }, cardA: cardA, cardB: cardB, neighbour: neighbour, balance: balance, check: check, wait: wait, saveAsk: saveAsk, saveGoals: saveGoals, saveLeft: saveLeft, saveEmpty: saveEmpty, formula: formula, intakeSuggest: intakeSuggest, intakeImport: intakeImport };
})();
