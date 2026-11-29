/* Builders for the "Dieser PC" mockups (pc-optimize): app frame, the Optimieren tab, the preview dialog, the journal,
   the guided step card. Invented data only. window.PC.* return HTML strings. */
(function () {
  var I = window.Icons.icon;
  var TABS = ['Laufwerke', 'Aufräumen', 'Optimieren', 'System', 'Verlauf'];

  function btn(label, cls, icon, after) {
    return '<button type="button" class="btn ' + (cls || 'secondary') + '">' + (icon && !after ? I(icon, 16) : '') + label + (icon && after ? I(icon, 16) : '') + '</button>';
  }
  function ext(label, cls) { return btn(label, cls || 'secondary sm', 'external', true); }
  function link(label, icon) { return '<button type="button" class="linkBtn">' + label + (icon ? I(icon, 16) : '') + '</button>'; }
  function sw(on) {
    return '<label class="sw"><button type="button" role="switch" class="track" aria-checked="' + on + '"></button><span class="word">' + (on ? 'Ein' : 'Aus') + '</span></label>';
  }
  function sHead(eyebrow, title, meta) {
    return '<div class="sHead"><div class="tt">' + (eyebrow ? '<span class="eyebrow">' + eyebrow + '</span>' : '') + '<h2>' + title + '</h2></div>' +
      (meta ? '<div class="sMeta">' + meta + '</div>' : '') + '</div>';
  }

  function frame(cur, body) {
    return '<div class="app" data-hue="slate"><header class="appHead"><div class="inner"><div class="titleRow"><span class="plate">' + I('gauges', 20) + '</span><h1>Dieser PC</h1></div>' +
      '<nav class="appTabs" aria-label="Ansichten">' + TABS.map(function (l, i) { return '<a class="tab" href="#"' + (i === cur ? ' aria-current="page"' : '') + '>' + l + '</a>'; }).join('') + '</nav></div></header>' +
      '<main class="appBody">' + body + '</main></div>';
  }

  /* ---------- Optimieren ---------- */
  function befund() {
    var rows = [
      ['rocket', '13 Programme starten mit Windows.', 'Weniger Programme beim Start heißt: schneller bereit, mehr Speicher frei.', btn('Ansehen', 'secondary sm')],
      ['hardDrive', 'Laufwerk C ist zu 91 % voll.', 'Ab etwa 85 % wird eine SSD spürbar langsamer.', btn('Aufräumen öffnen', 'secondary sm')],
      ['gamepad', 'Die Hintergrundaufnahme ist an.', 'Laut Windows-Einstellung an. Sie zeichnet beim Spielen ständig auf, damit du die letzten Minuten speichern kannst. Das kostet etwas Leistung.', ext('In Windows öffnen')],
      ['power', 'Aktiver Energiesparplan: Energiesparmodus.', 'Er spart Strom und bremst dafür den Prozessor.', btn('Ausbalanciert wählen', 'secondary sm')],
      ['monitor', 'Dein Bildschirm läuft mit 60 Hz, kann aber 144 Hz.', 'Mit 144 Hz wirken Bewegungen in Spielen und beim Scrollen flüssiger.', ext('In Windows öffnen')],
    ];
    return '<section class="sect" data-shot="befund">' +
      sHead('Befund', 'Was Nemo auf diesem PC sieht', '<span>gelesen um <span class="num">18:04</span></span><span aria-hidden="true">·</span>' + link('Neu lesen')) +
      '<ul class="surface">' + rows.map(function (r) {
        return '<li class="irow"><span class="ic">' + I(r[0], 20) + '</span><div class="main"><span class="ttl">' + r[1] + '</span><span class="sub">' + r[2] + '</span></div><span class="acts">' + r[3] + '</span></li>';
      }).join('') + '</ul>' +
      '<p class="sNote">Alles andere sieht gut aus: Spielmodus an, Laufwerke gesund, Arbeitsspeicher mit voller Geschwindigkeit.</p></section>';
  }

  function profileCard(icon, name, desc, meta, extra) {
    return '<article class="card"><div class="head"><span class="plate">' + I(icon, 20) + '</span><h3>' + name + '</h3></div><p class="desc">' + desc + '</p>' +
      '<div class="foot"><span class="meta">' + meta + '</span>' + btn('Vorschau', 'secondary sm') + '</div>' + (extra || '') + '</article>';
  }
  function profiles(o) {
    o = o || {};
    var applied = '<p class="quiet">' + I('check', 16) + '<span>Zuletzt übernommen: heute, <span class="num">18:06</span></span><span aria-hidden="true">·</span>' + link('Alle zurücknehmen') + '</p>';
    return '<section class="sect" data-shot="profile">' +
      sHead('Profile', 'Mit einem Klick vorbereiten') +
      '<p class="sNote" style="margin-top:calc(-1 * var(--space-2))">Ein Profil stellt mehrere Dinge auf einmal um und lässt sich mit einem Klick zurücknehmen. Nichts wechselt von selbst.</p>' +
      '<div class="cards two">' +
      profileCard('gamepad', 'Spielen', 'Volle Leistung, Aufnahme und Störungen aus, Spiele im Fenster flüssiger.', '1 Änderung · 3 Hinweise', o.noApplied ? '' : applied) +
      '<article class="card off" aria-disabled="true"><div class="head"><span class="plate">' + I('leaf', 20) + '</span><h3>Akku</h3></div><p class="desc">Nur an Laptops. Dieser PC hat keinen Akku.</p></article>' +
      '</div></section>';
  }

  function vergleich() {
    var rows = [['Programme beim Start', '13', '9'], ['Energiesparplan', 'Energiesparmodus', 'Höchstleistung'], ['Freier Platz auf C', '9 %', '17 %']];
    var sr = '<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)">Wert</span>';
    return '<section class="sect" data-shot="vergleich">' +
      sHead('', 'Seit deiner ersten Änderung', '<span>Aus dem Verlauf – Nemo speichert dafür nichts extra.</span>') +
      '<div class="surface cmpWrap"><table class="cmp"><thead><tr><th scope="col">' + sr + '</th><th scope="col">Vorher</th><th scope="col">Jetzt</th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr><th scope="row">' + r[0] + '</th><td class="num" data-l="Vorher">' + r[1] + '</td><td class="num now" data-l="Jetzt">' + r[2] + '</td></tr>'; }).join('') +
      '</tbody></table></div>' +
      '<p class="sNote">Ob Windows dadurch schneller startet, kann Nemo ohne Administratorrechte nicht messen.</p></section>';
  }

  function mrow(o) {
    var t = '<div class="text"><span class="name">' + o.name + '</span>' +
      (o.gain ? '<span class="line"><b>Bringt:</b> ' + o.gain + '</span>' : '') +
      (o.cost ? '<span class="line cost"><b>Kostet:</b> ' + o.cost + '</span>' : '') +
      (o.plain ? '<span class="plain">' + o.plain + '</span>' : '') +
      (o.for || o.tag ? '<span class="for">' + (o.for ? '<span class="tag">Für: ' + o.for + '</span>' : '') + (o.tag ? '<span class="tag">' + I('undo', 16) + o.tag + '</span>' : '') + '</span>' : '') + '</div>';
    return '<li class="mrow' + (o.icon ? ' look' : '') + '">' + (o.icon ? '<span class="ic">' + I(o.icon, 20) + '</span>' : '') + t +
      (o.ctl ? '<div class="control">' + o.ctl + '</div>' : '') + (o.after || '') + '</li>';
  }
  function grp(title, note, rows) {
    return '<div class="grp"><div class="gh"><h3>' + title + '</h3>' + (note ? '<p>' + note + '</p>' : '') + '</div><ul class="surface">' + rows.join('') + '</ul></div>';
  }
  function state(word, good) { return '<span class="state' + (good ? ' good' : '') + '">' + (good ? I('check', 16) : '') + word + '</span>'; }
  function liste() {
    var openWin = ext('In Windows öffnen');
    return '<section class="sect" data-shot="liste">' + sHead('', 'Alle Maßnahmen') + '<div class="groups">' +
      grp('Start', '', [mrow({ name: 'Autostart-Programme', gain: 'Schneller bereit nach dem Anmelden, mehr Speicher frei.', cost: 'Ausgeschaltete Programme starten erst, wenn du sie öffnest.', for: 'alle',
        ctl: '<button type="button" class="btn secondary sm" aria-expanded="false">13 Programme ansehen' + I('chevronDown', 16) + '</button>' })]) +
      grp('Spielen', '', [
        mrow({ name: 'Mausbeschleunigung', gain: 'Gleiche Handbewegung, gleicher Weg des Zeigers.', cost: 'Ungewohnt, wenn du sie lange benutzt hast.', for: 'Geschmackssache – kein Tempo', ctl: sw(true) }),
        mrow({ name: 'Hintergrundaufnahme', gain: 'Mehr Leistung beim Spielen, vor allem mit Grafik im Prozessor.', cost: 'Du kannst die letzten Minuten nicht mehr nachträglich speichern.', for: 'wer spielt, vor allem mit Grafik im Prozessor', ctl: state('Laut Windows: an') + openWin }),
        mrow({ name: 'Spielmodus', for: 'wer spielt', ctl: state('An · gut so', true) + link('In Windows ansehen', 'external') }),
        mrow({ name: 'Optimierungen für Spiele im Fenster', gain: 'Weniger Verzögerung bei älteren Spielen im randlosen Fenster.', cost: 'Selten Probleme mit einzelnen Spielen.', for: 'ältere Spiele im randlosen Fenster', ctl: state('Aus') + openWin }),
        mrow({ name: 'Bildwiederholrate', gain: 'Flüssigere Bewegung.', cost: 'Etwas mehr Strom.', for: 'wer spielt oder viel scrollt', ctl: state('60 Hz von 144 Hz') + openWin }),
      ]) +
      grp('Energie', '', [mrow({ name: 'Energiesparplan', gain: 'Mehr Leistung am Netzteil; am Laptop mehr Akku mit dem sparsamen Plan.', cost: 'Mehr Leistung heißt mehr Strom und Wärme.', for: 'alle; am Laptop mit Bedacht',
        ctl: '<label class="control2"><span style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)">Energiesparplan</span><select><option>Ausbalanciert</option><option>Höchstleistung</option><option selected>Energiesparmodus</option></select>' + I('chevronDown', 16) + '</label>' })]) +
      grp('Ruhiger und privater', 'Macht den PC nicht schneller, aber ruhiger.', [
        mrow({ name: 'Animationen in Fenstern', for: 'wer es ruhiger mag', ctl: sw(true) }),
        mrow({ name: 'Werbe-ID für Apps', tag: 'von Nemo geändert', ctl: sw(false) }),
      ]) +
      grp('Macht Windows selbst', 'Diese Dinge ändert nur Windows. Nemo öffnet die richtige Stelle und sieht danach nach.', [
        mrow({ name: 'Speicheroptimierung', ctl: state('Aus') + openWin }),
        mrow({ name: 'Nicht stören beim Spielen', ctl: state('Unbekannt') + openWin }),
        mrow({ name: 'Autostart für alle Konten (4 Programme)', plain: '<span style="display:inline-flex;align-items:center;gap:var(--space-2)">' + I('users', 16) + 'Braucht ein Administratorkonto.</span>', ctl: openWin }),
      ]) +
      grp('Nur zum Ansehen', '', [
        mrow({ icon: 'shield', name: 'Speicherintegrität', plain: 'An. Schützt Windows vor bösartigen Treibern. Nemo schlägt nicht vor, sie auszuschalten.' }),
        mrow({ icon: 'memory', name: 'Arbeitsspeicher', plain: 'Läuft mit <span class="num">3200</span> von <span class="num">3200</span> MT/s.' }),
        mrow({ icon: 'cpu', name: 'Grafiktreiber', plain: 'Version <span class="num">32.0.15.6614</span> vom 12. Oktober 2026.' }),
      ]) +
      '</div><div class="sectFoot">' + btn('Alle zurücksetzen', 'secondary', 'undo') + '<p>Setzt alles zurück, was Nemo hier je geändert hat.</p></div></section>';
  }

  function optimize() {
    return frame(2, '<p class="lead">Was auf diesem PC nachweislich hilft. Jede Änderung siehst du vorher und kannst sie zurücknehmen.</p>' + befund() + profiles() + vergleich() + liste());
  }

  /* ---------- preview dialog ---------- */
  function preview(fallback) {
    var chk = function (t, s) { return '<label class="drow check"><input type="checkbox" checked><span class="main"><span class="ttl">' + t + '</span><span class="sub">' + s + '</span></span></label>'; };
    var hint = function (n, t, s) { return '<div class="drow"><span class="stepNo">' + n + '</span><span class="main"><span class="ttl">' + t + '</span><span class="sub">' + s + '</span></span>' + ext('Öffnen') + '</div>'; };
    var nemo = fallback
      ? '<div class="dgrp"><span class="eyebrow">Energie</span><div class="drow"><span class="ic muted">' + I('info', 20) + '</span><span class="main"><span class="ttl">Dieser PC hat keinen Plan „Höchstleistung“. Stell in Windows den Energiemodus auf „Beste Leistung“.</span></span>' + ext('Öffnen') + '</div></div>'
      : '<div class="dgrp"><span class="eyebrow">Nemo stellt um</span>' + chk('Energiesparplan', 'Energiesparmodus → Höchstleistung') + '<p class="dnote" style="padding-left:calc(1.5rem + var(--space-3))">Gilt für alle Konten dieses PCs.</p></div>';
    return '<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="pvT"><span class="handle" aria-hidden="true"></span>' +
      '<div class="dhead"><h2 id="pvT">Profil „Spielen“ – Vorschau</h2><button type="button" class="btn ghost icon" aria-label="Schließen">' + I('close', 20) + '</button></div>' +
      '<p class="muted">Das ändert sich. Du kannst einzelne Punkte abwählen.</p>' + nemo +
      '<div class="dgrp"><span class="eyebrow">Machst du in Windows</span>' + hint(1, 'Hintergrundaufnahme ausschalten', 'jetzt: laut Windows an') +
        hint(2, 'Optimierungen für Spiele im Fenster einschalten', 'jetzt: laut Windows aus') + hint(3, 'Nicht stören beim Spielen einschalten', 'Nemo kann das nicht nachsehen') + '</div>' +
      '<div class="dgrp"><span class="eyebrow">Schon so</span><div class="drow done">' + I('check', 20) + '<span class="main">Spielmodus ist an.</span></div></div>' +
      (fallback ? '' : '<p class="dnote">Danach steht es im Verlauf und lässt sich zurücknehmen.</p>') +
      '<div class="dfoot">' + (fallback ? btn('Fertig', 'primary') : btn('1 Änderung übernehmen', 'primary') + btn('Abbrechen', 'secondary')) + '</div></div>';
  }
  function previewStage(fallback) {
    return '<div class="stageWrap"><div class="behind" aria-hidden="true">' + optimize() + '</div><div class="dim">' + preview(fallback) + '</div></div>';
  }
  function doneStage() {
    return '<div class="toastStage">' + frame(2, profiles()) +
      '<div class="toast" role="status"><span class="toastText">Profil „Spielen“ übernommen: 1 Änderung.</span><button type="button" class="toastAction">Rückgängig</button></div></div>';
  }

  /* ---------- journal ---------- */
  function jrow(time, title, sub, acts, quiet) {
    return '<div class="jrow' + (quiet ? ' quiet' : '') + '"><span class="time num">' + time + '</span><div class="main"><span class="ttl">' + title + '</span>' + (sub ? '<span class="sub">' + sub + '</span>' : '') + '</div>' +
      (acts ? '<span class="acts">' + acts + '</span>' : '') + '</div>';
  }
  var undo = function (l) { return btn(l || 'Rückgängig', 'secondary sm', 'undo'); };
  function journal() {
    var kid = function (t) { return '<div class="jrow"><div class="main"><span class="ttl">' + t + '</span></div><span class="acts">' + undo() + '</span></div>'; };
    var today = '<section class="day"><h2>Heute</h2><ul class="surface">' +
      '<li class="jitem">' + jrow('18:06', 'Profil „Spielen“ übernommen', '1 Änderung', undo('Alle zurücknehmen')) +
      '<div class="jkids">' + kid('Energiesparplan: Energiesparmodus → Höchstleistung') + '</div></li>' +
      '<li class="jitem">' + jrow('18:01', 'Discord startet nicht mehr mit Windows', '', undo()) + '</li>' +
      '<li class="jitem">' + jrow('17:59', 'Steam startet nicht mehr mit Windows', '', undo()) + '</li>' +
      '</ul></section>';
    var gestern = '<section class="day"><h2>Gestern</h2><ul class="surface">' +
      '<li class="jitem">' + jrow('21:14', 'Werbe-ID für Apps: An → Aus', '', '<span class="stateWord">' + I('undo', 16) + 'zurückgenommen</span>', true) + '</li>' +
      '<li class="jitem">' + jrow('20:40', 'Aufgeräumt: 2,4 GB in den Papierkorb', '', btn('Papierkorb öffnen', 'secondary sm', 'trash')) + '</li>' +
      '<li class="jitem">' + jrow('19:02', 'Animationen in Fenstern: Ein → Aus', I('info', 16) + '<span>Inzwischen in Windows geändert – Nemo lässt es so.</span>') + '</li>' +
      '</ul></section>';
    return frame(4, '<p class="lead">Was Nemo auf diesem PC verändert hat, mit dem Weg zurück.</p>' + today + gestern);
  }

  /* ---------- guided step card ---------- */
  function guided(st) {
    var steps = '<ol class="steps">' + ['Öffne die Autostart-Seite in Windows.', 'Schalte aus, was du beim Start nicht brauchst.', 'Komm zurück und tippe auf „Nachsehen“.']
      .map(function (s, i) { return '<li><span class="stepNo">' + (i + 1) + '</span><span>' + s + '</span></li>'; }).join('') + '</ol>';
    var acts = '<div class="gActs">' + btn('In Windows öffnen', st === 'done' ? 'secondary' : 'primary', 'external', true) +
      (st === 'checking' ? '<button type="button" class="btn secondary" aria-disabled="true">Nachsehen</button>' : btn('Nachsehen', 'secondary')) + '</div>';
    var body;
    if (st === 'done') {
      var apps = [['Druckerhilfe', false], ['Update-Dienst Grafik', true], ['Cloud-Speicher', false], ['Audio-Steuerung', true]];
      body = '<p class="doneLine" role="status">' + I('ok', 20) + '<span>Jetzt starten 2 von 4 Programmen für alle Konten.</span></p>' +
        '<ul class="appList">' + apps.map(function (a) { return '<li><span>' + a[0] + '</span><span class="stateWord' + (a[1] ? ' on' : '') + '">' + (a[1] ? 'startet' : 'aus') + '</span></li>'; }).join('') + '</ul>' + acts;
    } else {
      body = steps + (st === 'checking' ? '<p class="status" role="status">' + I('loader', 20) + 'Nemo sieht nach …</p>' : '') + acts;
    }
    return '<article class="card" data-hue="slate"><div class="head"><span class="plate">' + I('users', 20) + '</span><h3>Autostart für alle Konten</h3></div>' +
      '<p class="muted">Diese 4 Programme starten für jedes Konto. Ändern kann sie nur ein Administratorkonto – Windows fragt dann selbst nach.</p>' + body + '</article>';
  }

  window.PC = { frame: frame, optimize: optimize, previewStage: previewStage, doneStage: doneStage, journal: journal, guided: guided };
  // phone: the tab row scrolls; keep the current tab in view
  window.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('.appTabs').forEach(function (n) {
      var c = n.querySelector('[aria-current]');
      if (c && n.scrollWidth > n.clientWidth) n.scrollLeft = Math.max(0, c.offsetLeft - n.offsetLeft - 24);
    });
  });
})();
