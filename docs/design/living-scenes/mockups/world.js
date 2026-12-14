/* Living scenes – the drawing (mockup; the product ports it shape by shape into the scene kit of package 1).
   One world: every picture is a crop ("spot") of the weather landscape, drawn by the weather mockup itself
   (../../weather-scenes-2/mockups/scene.js + palette.js, loaded before this file), under the same sky. A module adds
   its own things through the scene's `front` hook; their colours pass through the scene's light (X.C.lit), so a bed of
   flowers is dark at night and warm at dusk without a rule of its own.
   window.Living = { scene(spot, sky, data, opts), tile(sky, opts), panorama(sky, data, opts), SPOTS, count(svg), growth(n), FLOWERS }
     spot  'garden' (habits), 'lake' (todos), 'way' (planner), 'camp' (packing lists), 'party' (people), 'wire' (calendar) – more spots arrive with their module pages; opts.box [w, h] = the picture's size in px
     sky   a weather scene state (phase, cond, season, moon, theme …) – the shared environment, never module data
     data  the module's variables, see each spot
   Colours: palette.js plus the block P below (the only new hex values; product: --scene-* tokens).
   Blooms take only a third of the sky's darkening, so today's state stays readable at night (a bloom is the datum).
   Nothing here moves. Randomness: none – the same data is the same picture. */
(function () {
  var P = {
    stoneLit: '#c9c3b8', soil: '#5b4334', soilLit: '#75573f', stone: '#a9a39a', stem: '#3f7a45', leaf: '#5fa052', leafLit: '#86bf62', bud: '#6f9a55',
    core: '#f6d569', hull: '#6b4a38', path: '#d9c9a3', walker: '#3d4a63', flame: '#f29a4a', tent: '#c96f4a', tentLit: '#e08f62', lamp: '#ffd98a', lampPost: '#3a2e28', can: '#7d98ad', canLit: '#a5bccb', wing: '#f4efe2', sign: '#c9b08a',
  };
  /* bloom colours by the goal's place in the list (1st, 2nd, …): a plant keeps its colour as long as the order stays */
  var FLOWERS = ['#e8807a', '#f2b56b', '#b79be8', '#f3e9a8', '#7fb2e6', '#f29ac0'];
  var SPOTS = {
    /* the meadow in front of the fence, the cabin behind it. Bed: baseline y, first x, step */
    /* the meadow west of the lake (planner): the day as a way from the left (morning) to the right (evening) */
    way: { span: [846, 1010], minH: 40, k: 1.7, line: [[850, 315], [874, 309], [900, 313], [926, 305], [952, 309], [978, 302], [1006, 304]] },
    /* the near shore in front of the lake (packing lists): the camp */
    camp: { span: [1088, 1214], minH: 44 },
    /* the fence in front of the cabin (people): lampions on a line */
    party: { span: [1436, 1596], minH: 60 },
    /* two poles over the meadow west of the lake (calendar): birds on the wire */
    wire: { span: [856, 1004], minH: 88 }, // the strip must reach up to the wire (y 246) and the birds on it
    /* the lake below the massif (ToDos): boats on the water, stars over it */
    lake: { span: [1036, 1300], minH: 44, slots: [[1070, 286], [1112, 277], [1156, 292], [1200, 276], [1242, 288], [1100, 298], [1184, 284]],
      stars: [[1060, 56], [1096, 34], [1132, 50], [1170, 26], [1206, 46], [1242, 22], [1278, 42]] },
    garden: { span: [1470, 1596], minH: 46, bedY: 313, x0: 1486, x1: 1580, rowDy: -9, k: 1.7, max: 12 },
  };
  /* growth step from the number of days a goal was ever done: it only rises, a pause changes nothing */
  function growth(doneDays) { return doneDays >= 30 ? 3 : doneDays >= 10 ? 2 : doneDays >= 3 ? 1 : 0; }

  function plant(X, x, y, g, state, col, k) {
    var f = X.f, L = X.C.lit, o = '', h = [5, 9, 13, 16][g] * k, w = [2.2, 3, 3.6, 4.2][g] * k;
    function p(d, fill, part) { o += X.el('path', { d: d, fill: fill, 'data-part': part }); }
    function leaf(cx, cy, dir, s, lit) { p('M' + f(cx) + ',' + f(cy) + 'q' + f(dir * s * 0.9) + ',' + f(-s * 0.9) + ' ' + f(dir * s * 1.5) + ',' + f(-s * 0.2) + 'q' + f(-dir * s * 0.6) + ',' + f(s * 0.7) + ' ' + f(-dir * s * 1.5) + ',' + f(s * 0.2) + 'Z', L(lit ? P.leafLit : P.leaf, 0.8), 'leaf'); }
    function head(cx, cy, r) {
      if (state === 'done') { // open: five petals and a core
        var d = ''; for (var i = 0; i < 5; i++) { var a = -1.57 + i * 1.2566; d += X.circ(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, r * 0.52); }
        p(d, L(col, 0.34), 'bloom'); p(X.circ(cx, cy, r * 0.36), L(P.core, 0.3), 'core');
      } else if (state === 'part') { // half open: three petals above the cup
        p(X.circ(cx - r * 0.42, cy - r * 0.2, r * 0.42) + X.circ(cx + r * 0.42, cy - r * 0.2, r * 0.42) + X.circ(cx, cy - r * 0.5, r * 0.44), L(col, 0.34), 'bloom');
        p('M' + f(cx - r * 0.7) + ',' + f(cy) + 'q' + f(r * 0.7) + ',' + f(r * 1.1) + ' ' + f(r * 1.4) + ',0Z', L(P.bud), 'cup');
      } else { // closed bud (not yet today, or a rest day): green with a tip of its colour
        p('M' + f(cx) + ',' + f(cy - r * 1.1) + 'q' + f(r * 0.8) + ',' + f(r * 0.9) + ' 0,' + f(r * 1.7) + 'q' + f(-r * 0.8) + ',' + f(-r * 0.8) + ' 0,' + f(-r * 1.7) + 'Z', L(P.bud), 'bud');
        p('M' + f(cx) + ',' + f(cy - r * 1.1) + 'q' + f(r * 0.4) + ',' + f(r * 0.4) + ' 0,' + f(r * 0.8) + 'q' + f(-r * 0.4) + ',' + f(-r * 0.4) + ' 0,' + f(-r * 0.8) + 'Z', L(col, 0.55), 'tip');
      }
    }
    o += X.el('path', { d: 'M' + f(x) + ',' + f(y) + 'q' + f(w * 0.25) + ',' + f(-h * 0.5) + ' 0,' + f(-h), fill: 'none', stroke: L(P.stem), 'stroke-width': f(0.9 * k), 'stroke-linecap': 'round' });
    leaf(x, y - h * 0.22, -1, w, false); leaf(x, y - h * 0.3, 1, w, true);
    if (g >= 1) { leaf(x, y - h * 0.52, 1, w * 0.8, false); leaf(x, y - h * 0.6, -1, w * 0.8, true); }
    if (g >= 2) { leaf(x, y - h * 0.8, -1, w * 0.6, false); }
    if (g === 0) { if (state === 'done') p(X.circ(x, y - h - 0.6 * k, 1.5 * k), L(col, 0.34), 'bloom'); return o; } // a sprout shows its day as one dot of colour
    if (g === 3) { // a bush: two side heads on short stems
      o += X.el('path', { d: 'M' + f(x) + ',' + f(y - h * 0.5) + 'q' + f(-w * 1.1) + ',' + f(-h * 0.1) + ' ' + f(-w * 1.3) + ',' + f(-h * 0.34) + 'M' + f(x) + ',' + f(y - h * 0.42) + 'q' + f(w * 1.1) + ',' + f(-h * 0.1) + ' ' + f(w * 1.4) + ',' + f(-h * 0.28), fill: 'none', stroke: L(P.stem), 'stroke-width': f(0.8 * k), 'stroke-linecap': 'round' });
      head(x - w * 1.3, y - h * 0.86, 2.3 * k); head(x + w * 1.4, y - h * 0.72, 2.1 * k);
    }
    head(x, y - h - 1.2 * k, [0, 2.4, 3, 3.2][g] * k);
    return o;
  }

  /* garden: data = { goals: [{ state: 'open' | 'part' | 'done' | 'rest', doneDays }], allDone } */
  function garden(X, data) {
    var S = SPOTS.garden, f = X.f, L = X.C.lit, o = '', goals = (data.goals || []).slice(0, S.max), n = goals.length, dark = X.s.dark;
    function p(d, fill, part, extra) { var a = { d: d, fill: fill, 'data-part': part }; for (var k in extra || {}) a[k] = extra[k]; o += X.el('path', a); }
    var two = n > 6, front = two ? Math.ceil(n / 2) : n, bx0 = S.x0 - 8, bx1 = S.x1 + 6;
    // the bed: turned soil with a lit edge and a row of stones – there in every state, also without a goal
    p('M' + bx0 + ',' + (S.bedY + 1) + 'q' + f((bx1 - bx0) / 2) + ',' + (two ? -22 : -10) + ' ' + (bx1 - bx0) + ',0q' + f(-(bx1 - bx0) / 2) + ',7 ' + -(bx1 - bx0) + ',0Z', L(P.soil), 'bed');
    p('M' + (bx0 + 6) + ',' + (S.bedY - 1) + 'q' + f((bx1 - bx0) / 2 - 6) + ',' + (two ? -17 : -7) + ' ' + (bx1 - bx0 - 12) + ',0q' + f(-(bx1 - bx0) / 2 + 6) + ',2.5 ' + -(bx1 - bx0 - 12) + ',0Z', L(P.soilLit), 'bed-lit');
    var st = ''; for (var i = 0; i < 9; i++) st += X.circ(bx0 + 5 + i * ((bx1 - bx0 - 10) / 8), S.bedY + 3.2 + Math.sin(i / 8 * 3.14) * 1.6, 1.5);
    p(st, L(P.stone), 'stones');
    if (!n) { // empty: a watering can and a name stick wait in the bed
      p('M1528,300h13l1.5,9h-16ZM1541,302l7,-4l1,1.6l-6.4,5ZM1528,303q-5,-1 -5,3q0,3 4,3l0.3,-1.4q-2.6,0 -2.6,-1.8q0,-1.6 3,-1.4Z', L(P.can), 'can');
      p('M1530,300h9l0.6,3h-10Z', L(P.canLit), 'can-lit');
      p('M1562,309v-9h-4v-5h10v5h-4v9Z', L(P.sign), 'stick');
    }
    function row(list, y, k, xa, xb) {
      var step = list.length > 1 ? (xb - xa) / (list.length - 1) : 0, x = list.length > 1 ? xa : (xa + xb) / 2;
      list.forEach(function (g, i) { o += plant(X, x + step * i, y, growth(g.doneDays || 0), g.state, FLOWERS[g.i % FLOWERS.length], k); });
    }
    goals = goals.map(function (g, i) { return { state: g.state, doneDays: g.doneDays, i: i }; });
    if (two) row(goals.slice(front), S.bedY + S.rowDy, S.k * 0.8, S.x0 + 10, S.x1 - 10);
    row(goals.slice(0, front), S.bedY, S.k, n < 4 ? S.x0 + 24 : S.x0, n < 4 ? S.x1 - 24 : S.x1);
    // everything scheduled for today is done: the lantern on the fence post is lit (night, dawn, dusk) or two butterflies sit over the bed (day)
    p('M1484,281h2v-9h-2Z', L(P.lampPost), 'lamp-post');
    p('M1482.2,266h5.6v6h-5.6ZM1483,265l2,-2l2,2Z', data.allDone && n ? P.lamp : L(P.lampPost, 0.6), 'lamp', { 'data-on': data.allDone && n ? 1 : 0 });
    if (data.allDone && n) {
      if (dark || X.s.phase === 'golden') o += X.el('circle', { cx: 1485, cy: 269, r: 11, fill: X.radial(P.lamp, 0.5, 0), 'data-part': 'lamp-glow' });
      else [[1516, 286, 1], [1560, 281, -1]].forEach(function (b) { p('M' + b[0] + ',' + b[1] + 'q' + 3 * b[2] + ',-4 ' + 4.4 * b[2] + ',-0.6q0,2.6 ' + -4.4 * b[2] + ',0.6q' + 1.6 * b[2] + ',2.6 ' + 3.4 * b[2] + ',2q-1,-2.4 ' + -3.4 * b[2] + ',-2Z', L(P.wing, 0.3), 'butterfly'); });
    }
    return o;
  }

  /* lake: data = { done } – things ticked today. One sailing boat per thing (at most seven; the text names the number).
     By night every boat carries a lantern, and under a sky that shows stars the same number of stars stands over the lake,
     joined to a figure that grows star by star. Nothing is drawn for what is open. A new day starts with the still lake. */
  function lake(X, data) {
    var S = SPOTS.lake, f = X.f, L = X.C.lit, o = '', n = Math.max(0, Math.min(7, data.done || 0)), dark = X.s.dark, i;
    function p(d, fill, part, extra) { var a = { d: d, fill: fill, 'data-part': part }; for (var k in extra || {}) a[k] = extra[k]; o += X.el('path', a); }
    if (dark && X.s.cover < 3 && !X.s.falling && !X.s.fog && n) {
      // the figure stands low over the lake (inside every crop's height) and lies mirrored on the water, so a strip shows it too
      var top = X.view[1] + 10, st = S.stars.slice(0, n).map(function (q) { return [q[0], Math.max(top, q[1] + 150)]; }), mir = S.stars.slice(0, n).map(function (q) { return [q[0], 300 - (q[1] - 22) * 0.36]; }), d = '', dm = '';
      if (n > 1) {
        o += X.el('path', { d: X.pts(st), fill: 'none', stroke: X.PAL.c.star, 'stroke-width': 1.2, opacity: 0.6, 'data-part': 'figure' });
        o += X.el('path', { d: X.pts(mir), fill: 'none', stroke: X.PAL.c.star, 'stroke-width': 0.9, opacity: 0.28, 'data-part': 'figure-mirror' });
      }
      st.forEach(function (q) { d += X.circ(q[0], q[1], 3); o += X.el('circle', { cx: f(q[0]), cy: f(q[1]), r: 8, fill: X.radial(X.PAL.c.star, 0.4, 0), 'data-part': 'star-glow' }); });
      mir.forEach(function (q) { dm += X.circ(q[0], q[1], 1.8); });
      p(d, X.PAL.c.star, 'done-stars'); p(dm, X.PAL.c.star, 'done-stars-mirror', { opacity: 0.5 });
    }
    for (i = 0; i < n; i++) {
      var b = S.slots[i], x = b[0], y = b[1], k = 1.7 * (0.8 + (y - 274) / 60), col = FLOWERS[i % FLOWERS.length];
      p('M' + f(x - 7 * k) + ',' + f(y) + 'h' + f(14 * k) + 'l' + f(-2.6 * k) + ',' + f(3.4 * k) + 'h' + f(-8.8 * k) + 'Z', L(P.hull), 'hull');
      p('M' + f(x + 0.6 * k) + ',' + f(y - 1) + 'v' + f(-12 * k) + 'l' + f(7 * k) + ',' + f(11 * k) + 'Z', L(P.wing, 0.5), 'sail');
      p('M' + f(x - 0.6 * k) + ',' + f(y - 1) + 'v' + f(-9 * k) + 'l' + f(-5 * k) + ',' + f(8.4 * k) + 'Z', L(col, 0.4), 'jib');
      p('M' + f(x - 6 * k) + ',' + f(y + 4.6 * k) + 'h' + f(12 * k) + 'v' + f(0.9) + 'h' + f(-12 * k) + 'Z', X.C.waterHi, 'wake', { opacity: 0.5 });
      if (dark || X.s.phase === 'golden') { // the lantern at the mast and its light on the water
        o += X.el('circle', { cx: f(x), cy: f(y - 3 * k), r: f(8 * k), fill: X.radial(P.lamp, 0.5, 0), 'data-part': 'lantern-glow' });
        p(X.circ(x, y - 3 * k, 1.5 * k), P.lamp, 'lantern');
        p('M' + f(x - 1.2 * k) + ',' + f(y + 5.5 * k) + 'h' + f(2.4 * k) + 'v' + f(5 * k) + 'h' + f(-2.4 * k) + 'Z', P.lamp, 'lantern-mirror', { opacity: 0.35 });
      }
    }
    return o;
  }

  /* way: data = { cairns: [{ at: 0..1, size: 1..4 }], now: 0..1 | null, evening, closed } – the day as a way WITHOUT a goal (the maintainer, 2026-11-29:
     posts for every planned thing and a fire only for "all done" showed a target he often misses).
     The walker goes along the way with the time of day (`now` = where the day stands between its begin and end; null: no walker).
     Every thing done today leaves a cairn beside the way where he stood when it was done (`cairns: [{ at, size }]`, at most twelve;
     the maintainer, 2026-11-29: stones at the wayside, taller for longer tasks - size 1..4 by the thing's minutes).
     Nothing stands for what is open: no post, no gap, no end mark. In the evening (`evening`: the day's window is over, or it is
     golden hour or later) and when the day was closed (`closed`) he sits by the fire, and the fire burns – always, with nothing
     done too; it is a little larger the more cairns stand, with no step that is named or needed.
     Old callers that pass `stations` are read as flags for the done ones (kept so earlier mock pages still draw). */
  function way(X, data) {
    var S = SPOTS.way, f = X.f, L = X.C.lit, o = '', P0 = S.line, dark = X.s.dark, K = S.k;
    function p(d, fill, part, extra) { var a = { d: d, fill: fill, 'data-part': part }; for (var k in extra || {}) a[k] = extra[k]; o += X.el('path', a); }
    function at(t) { var u = Math.max(0, Math.min(1, t)) * (P0.length - 1), i = Math.min(P0.length - 2, Math.floor(u)), r = u - i; return [P0[i][0] + (P0[i + 1][0] - P0[i][0]) * r, P0[i][1] + (P0[i + 1][1] - P0[i][1]) * r]; }
    function thing(x, y, inner) { o += '<g transform="translate(' + f(x) + ',' + f(y) + ') scale(' + K + ')">' + inner + '</g>'; }
    function q(d, fill, part) { return X.el('path', { d: d, fill: fill, 'data-part': part }); }
    // cairns: one little pile of stones beside the way for each thing done; `size` 1..4 = how long the thing was
    // (up to 15 min · up to 30 · up to 60 · longer). Old callers: `flags` (places) and `stations` are read as cairns.
    var cairns = data.cairns || (data.flags || (data.stations || []).filter(function (st) { return st.done; }).map(function (st) { return st.at; })).map(function (t, i) { return { at: t, size: 1 + (i * 3 + 1) % 4 }; });
    cairns = cairns.slice(0, 12).map(function (c) { return { at: Math.min(0.9, c.at), size: Math.max(1, Math.min(4, c.size || 1)) }; });
    var flags = cairns;
    var lit = dark || X.s.phase === 'golden', rest = !!(data.evening || data.closed || (data.allDone && data.now != null && data.now > 0.85)), n = flags.length;
    var up = P0.map(function (w) { return [w[0], w[1] - 2.2]; }), down = P0.slice().reverse().map(function (w) { return [w[0], w[1] + 2.2]; });
    p(X.pts(up.concat(down), true), X.mix(X.C.meadow, L(P.path), 0.6), 'way');
    // the fireplace at the way's end: cold by day, burning when he rests there
    var e = P0[P0.length - 1], fx = e[0] - 9, fy = e[1] - 3, big = 0.8 + 0.14 * Math.min(6, n);
    if (rest && lit) o += X.el('circle', { cx: f(fx), cy: f(fy - 5), r: f(16 + 3 * Math.min(6, n)), fill: X.radial(P.lamp, 0.55, 0), 'data-part': 'fire-glow' });
    p(X.circ(fx - 6, fy + 1, 2.2) + X.circ(fx + 6, fy + 1, 2.2) + X.circ(fx - 2.4, fy + 2.4, 2.2) + X.circ(fx + 2.6, fy + 2.4, 2.2), L(P.stone), 'fire-stones');
    p('M' + f(fx - 6) + ',' + f(fy - 0.6) + 'l11,-3.4l0.8,2l-11,3.4ZM' + f(fx + 6) + ',' + f(fy - 0.6) + 'l-11,-3.4l-0.8,2l11,3.4Z', L(P.hull), 'fire-logs');
    if (rest) {
      o += '<g data-part="fire" transform="translate(' + f(fx) + ',' + f(fy) + ') scale(' + f(big) + ')">' + q('M0,-14q5.4,5.6 3.2,11.4q-1.4,3 -3.2,3q-2.6,0 -3.6,-3q-1.6,-5 3.6,-11.4Z', P.flame, 'flame') + q('M0,-8q2.4,3 1.2,5.6q-0.6,1.4 -1.2,1.4q-1.2,0 -1.6,-1.6q-0.6,-2.6 1.6,-5.4Z', P.lamp, 'flame-core') + '</g>';
      if (!lit) p(X.circ(fx + 2, fy - 20, 2.6) + X.circ(fx + 5, fy - 26, 3.4) + X.circ(fx + 3, fy - 33, 4.2), X.C.smoke, 'fire-smoke', { opacity: 0.7 });
    }
    cairns.forEach(function (c, i) {
      var w = at(c.at), inner = '', y = 0, j, rx;
      for (j = 0; j < c.size; j++) { // stones from the ground up, each a little smaller, lit side and shade
        rx = 3.6 - j * 0.6; var ry = 2 - j * 0.2, cx = (j % 2 ? 0.5 : -0.4) * (i % 2 ? 1 : -1);
        inner += q('M' + f(cx - rx) + ',' + f(y - ry) + 'a' + f(rx) + ',' + f(ry) + ' 0 1,1 ' + f(2 * rx) + ',0a' + f(rx) + ',' + f(ry) + ' 0 1,1 ' + f(-2 * rx) + ',0Z', L(j % 2 ? P.stoneLit : P.stone), 'stone');
        y -= ry * 1.7;
      }
      thing(w[0] + (i % 2 ? 3 : -3), w[1] - 5.2, inner); // beside the way, alternating a step to either side of the line
    });
    if (rest) { // he sits by the fire, the lantern beside him
      thing(fx - 14, fy + 1, (lit ? X.el('circle', { cx: 6, cy: -3, r: 9, fill: X.radial(P.lamp, 0.5, 0), 'data-part': 'lantern-glow' }) : '') +
        q('M-3.4,0q0,-6.4 3.4,-6.4q3.4,0 3.4,6.4Z', L(P.walker), 'walker-sitting') + q(X.circ(0, -8, 2), L(P.wing, 0.5), 'head') + q('M-4.4,-5.6h2.2v4.4h-2.2Z', L(X.PAL.c.flag, 0.5), 'pack') +
        q('M5.2,0v-4.4h1.6v4.4Z', L(P.lampPost), 'lantern-post') + q(X.circ(6, -4.6, 1.4), lit ? P.lamp : L(P.sign), 'lantern'));
    } else if (data.now != null) {
      var w = at(Math.min(0.9, data.now));
      thing(w[0], w[1] - 2, (lit ? X.el('circle', { cx: 4, cy: -5, r: 9, fill: X.radial(P.lamp, 0.5, 0), 'data-part': 'lantern-glow' }) : '') +
        q('M-2.6,0l2.6,-8.4l2.6,8.4Z', L(P.walker), 'walker') + q(X.circ(0, -10, 2), L(P.wing, 0.5), 'head') + q('M-3.6,-7.6h2.2v4.4h-2.2Z', L(X.PAL.c.flag, 0.5), 'pack') + (lit ? q(X.circ(4, -5, 1.4), P.lamp, 'lantern') : ''));
    }
    return o;
  }
  /* camp: data = { packed: 0..1 | null } – the packing list's progress builds a camp on the near shore: a rucksack from the
     start, the tent from a third, a chair and the fire ring from two thirds, and with everything packed the pennant is up and
     the fire burns. null (no list with a trip): nothing. Things appear, none is taken down while the list is open. */
  function camp(X, data) {
    var f = X.f, L = X.C.lit, o = '', q = data.packed, lit = X.s.dark || X.s.phase === 'golden';
    function p(d, fill, part, extra) { var a = { d: d, fill: fill, 'data-part': part }; for (var k in extra || {}) a[k] = extra[k]; o += X.el('path', a); }
    if (q == null) return o;
    p('M1108,316q-1,-12 5,-12q6,0 5,12ZM1110,309h7v3h-7Z', L(X.PAL.c.flag, 0.5), 'rucksack');
    if (q >= 0.34) {
      p('M1128,317l22,-30l22,30Z', L(P.tent), 'tent'); p('M1150,287l22,30h-13Z', L(P.tentLit), 'tent-lit'); p('M1150,297l5,20h-10Z', L(P.hull), 'tent-door');
    }
    if (q >= 0.67) {
      p(X.circ(1186, 316, 2) + X.circ(1198, 316, 2) + X.circ(1190, 317.4, 2) + X.circ(1194, 317.4, 2), L(P.stone), 'fire-stones');
      p('M1185,314l13,-3.4l0.6,1.8l-13,3.4ZM1199,314l-13,-3.4l-0.6,1.8l13,3.4Z', L(P.hull), 'fire-logs');
      p('M1204,317v-8h7v2h-5v6Z', L(P.sign), 'chair');
    }
    if (q >= 1) {
      p('M1150,287v-9l8,2.6l-8,2.8Z', L(FLOWERS[1], 0.4), 'pennant');
      if (lit) o += X.el('circle', { cx: 1192, cy: 309, r: 18, fill: X.radial(P.lamp, 0.55, 0), 'data-part': 'fire-glow' });
      p('M1192,300q4.6,4.8 2.8,9.6q-1.2,2.6 -2.8,2.6q-2.2,0 -3,-2.6q-1.4,-4.2 3,-9.6Z', P.flame, 'flame');
    }
    return o;
  }
  /* party: data = { days: number | null } – days to the next birthday: within a week a line of six lampions hangs over the fence;
     on the day itself they glow. null or further away: nothing (the plain cabin). No name, no age, no count. */
  function party(X, data) {
    var f = X.f, L = X.C.lit, o = '', dd = data.days;
    function p(d, fill, part, extra) { var a = { d: d, fill: fill, 'data-part': part }; for (var k in extra || {}) a[k] = extra[k]; o += X.el('path', a); }
    if (dd == null || dd > 7) return o;
    p('M1456,286v-30h1.6v30ZM1566,286v-30h1.6v30Z', L(P.lampPost), 'poles');
    o += X.el('path', { d: 'M1457,257q55,16 110,0', fill: 'none', stroke: L(P.lampPost), 'stroke-width': 0.8, 'data-part': 'line' });
    for (var i = 0; i < 6; i++) {
      var t = (i + 0.5) / 6, x = 1457 + 110 * t, y = 257 + 32 * t * (1 - t) + 4.4, col = FLOWERS[i % FLOWERS.length];
      if (dd === 0) o += X.el('circle', { cx: f(x), cy: f(y), r: 9, fill: X.radial(P.lamp, 0.45, 0), 'data-part': 'lampion-glow' });
      p('M' + f(x - 3.2) + ',' + f(y) + 'q0,-4.6 3.2,-4.6q3.2,0 3.2,4.6q0,4.6 -3.2,4.6q-3.2,0 -3.2,-4.6Z', dd === 0 ? X.mix(col, P.lamp, 0.35) : L(col, 0.4), 'lampion');
    }
    return o;
  }
  /* wire: data = { sitting: n, flown: m } – today's appointments: one bird on the wire for each that is still to come (at most 8),
     up to three in the air for those that are over. A free day: the empty wire. No titles, no times. */
  function wire(X, data) {
    var f = X.f, L = X.C.lit, o = '', n = Math.max(0, Math.min(8, data.sitting || 0)), m = Math.max(0, Math.min(3, data.flown || 0)), i;
    function p(d, fill, part, extra) { var a = { d: d, fill: fill, 'data-part': part }; for (var k in extra || {}) a[k] = extra[k]; o += X.el('path', a); }
    function wy(x) { var t = (x - 872) / 116; return 246 + 26 * t * (1 - t); }
    p('M871,304v-60h2.2v60ZM987,302v-58h2.2v58ZM866,247h12v1.6h-12ZM982,247h12v1.6h-12Z', L(P.lampPost), 'poles');
    o += X.el('path', { d: 'M872,246q58,13 116,0', fill: 'none', stroke: L(P.lampPost), 'stroke-width': 0.9, 'data-part': 'wire' });
    for (i = 0; i < n; i++) {
      var x = 884 + i * (92 / Math.max(1, n - 1 || 1)) * (n > 1 ? 1 : 0) + (n === 1 ? 46 : 0), y = wy(x);
      p('M' + f(x - 3.4) + ',' + f(y - 1) + 'q0,-6.4 4,-6.4q3.4,0 3.4,3l2.6,0.8l-2.8,0.8q-0.4,3.6 -3.6,3.6q-3.6,0 -3.6,-1.8Z', L(P.walker), 'bird');
      p('M' + f(x - 1.6) + ',' + f(y - 1.4) + 'q0.4,-3.4 2.6,-3.6q1.6,0.4 1,2.4q-0.8,1.6 -3.6,1.2Z', L(P.wing, 0.5), 'bird-belly');
    }
    for (i = 0; i < m; i++) {
      var bx = 900 + i * 34, by = 214 - i * 9;
      o += X.el('path', { d: 'M' + bx + ',' + by + 'q4,-5 8,0q4,-5 8,0', fill: 'none', stroke: L(P.walker), 'stroke-width': 1.3, 'stroke-linecap': 'round', 'data-part': 'bird-flying' });
    }
    return o;
  }
  var DRAW = { garden: garden, lake: lake, way: way, camp: camp, party: party, wire: wire };

  /* the crop of a spot for a picture box [w, h] in px: the width is fixed by the module's things (the bed fills the picture's
     width), the height follows the box, the foot of the picture is the foot of the landscape. A tall box shows more forest,
     summit and sky above the same bed; a low strip shows the bed and the fence. One rule for both forms. */
  var MAX_R = 0.8;
  function viewFor(spot, box) {
    var S = SPOTS[spot], w = S.span[1] - S.span[0], r = Math.min(MAX_R, box ? box[1] / box[0] : 0.8), h = Math.min(320, w * r); // the card caps the picture's shape at MAX_R, so the things stay large
    if (S.minH && h < S.minH) { h = S.minH; w = h / r; } // a low strip widens to the left rather than cut the spot's things
    return [Math.round(S.span[1] - w), Math.round(320 - h), Math.round(w), Math.round(h)];
  }
  function scene(spot, sky, data, opts) {
    var s = {}, k, H = window.Scene.hooks, ev = sky.event && H[sky.event];
    for (k in sky) s[k] = sky[k];
    // the shared sky keeps its event (rainbow, meteors …): the module's layer is added to that event's hooks, not put in its place
    var mine = {}; for (k in ev || {}) mine[k] = ev[k];
    mine.front = function (X) { return (ev && ev.front ? ev.front(X) || '' : '') + '<g data-layer="module" data-spot="' + spot + '">' + DRAW[spot](X, data || {}) + '</g>'; };
    H.living = mine; s.event = 'living';
    var o = { view: viewFor(spot, opts && opts.box), quietX: -2000 }; for (k in opts || {}) if (k !== 'box') o[k] = opts[k];
    return crop(window.Scene.svg(s, o), o.view, 'xMaxYMax slice');
  }
  /* the panorama ("Mein Tag", the overview's head): the whole landscape, every module's things at their spot.
     data = { garden: {...}, lake: {...}, way: {...}, camp: {...}, party: {...}, wire: {...} } – a missing key draws nothing.
     opts as Scene.svg's (view for the phone crop, quietX for the text side). */
  function panorama(sky, data, opts) {
    var s = {}, k, H = window.Scene.hooks; for (k in sky) s[k] = sky[k];
    H.living = { front: function (X) { var o = ''; ['wire', 'way', 'lake', 'camp', 'party', 'garden'].forEach(function (id) { if (data[id]) o += '<g data-layer="module" data-spot="' + id + '">' + DRAW[id](X, data[id]) + '</g>'; }); return o; } };
    s.event = 'living';
    return window.Scene.svg(s, opts || {});
  }
  /* a sky tile (clock, music): sky and body – the weather's own "Schlicht" level – over a low far ridge that gives the body a horizon.
     sky.body.t 0..1 is where the body stands on its way; it always stands whole inside the tile (opts.box [w, h] in px shapes the crop;
     opts.bodyZone [from, to] keeps it to a share of the width). opts.aurora: a colour (the cover's tone, music) – three waving ribbons of it, bright at their lower edge and running out upward in rays, while music plays. */
  var auId = 0;
  function tile(sky, opts) {
    var s = { level: 'plain', cond: 'clear' }, k; for (k in sky) s[k] = sky[k];
    var box = (opts && opts.box) || [72, 80], h = 120, w = Math.max(96, h * box[0] / box[1]), v = [1300 - w / 2, 30, w, h], t = s.body && s.body.t != null ? s.body.t : 0.5, r = 24;
    var z = (opts && opts.bodyZone) || [0, 1], zx = v[0] + w * z[0], zw = w * (z[1] - z[0]); // the body keeps to this share of the width (clock: the right 40 %)
    var at = [zx + r + (zw - 2 * r) * t, v[1] + h * 0.8 - r - (h * 0.8 - 2 * r - 6) * Math.sin(Math.PI * t)];
    var svg = crop(window.Scene.svg(s, { view: v, quietX: -2000, bodyAt: at }), v, 'xMidYMid slice');
    var st = window.Scene.state(s), PAL = window.ScenePalette, stops = PAL.sky[window.Scene.skyKey(st)][st.theme === 'dark' ? 'dark' : 'light'], low = stops[stops.length - 1][1], mix = window.Scene.util.mix;
    var y0 = v[1] + h, x0 = v[0], behind = '', far = mix(low, st.dark ? '#0a1022' : '#3f5468', st.dark ? 0.5 : 0.42), near = mix(low, st.dark ? '#070b18' : '#2c4034', st.dark ? 0.66 : 0.6), extra = '';
    if (opts && opts.aurora) {
      // aurora: three ribbons that wave across the sky; each is bright along its lower edge and runs out upward in rays.
      // Colours: the cover's tone, the same lightened, and the same turned a little toward the green of real aurora.
      var tone = opts.aurora, cols = [mix(tone, '#7fe0a8', 0.38), tone, mix(tone, '#ffffff', 0.4)], uid2 = 'au' + (auId++), strong = st.dark ? 1 : 0.55;
      behind += '<defs><filter id="' + uid2 + 'b" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.6"/></filter></defs>';
      [[0.34, 0.1, 0.9, 0.34, 0.0], [0.5, 0.075, 1.5, 0.3, 2.1], [0.62, 0.06, 2.3, 0.24, 4.0]].forEach(function (c, i) {
        // c = [baseline y share, wave height share, waves across the tile, ribbon height share, phase]
        var n = 28, lo = [], hi = [], rays = '', gid = uid2 + 'g' + i, j, x, yb, hh;
        for (j = 0; j <= n; j++) {
          x = x0 - w * 0.04 + (w * 1.08) * j / n;
          yb = v[1] + h * c[0] + h * c[1] * Math.sin(c[2] * 6.283 * j / n + c[4]) + h * 0.03 * Math.sin(5.1 * j + i);
          hh = h * c[3] * (0.62 + 0.38 * Math.sin(1.7 * j + c[4] * 2 + i));
          lo.push([x, yb]); hi.push([x, yb - hh]);
          if (j % 2 === 0) rays += 'M' + x.toFixed(1) + ',' + yb.toFixed(1) + 'v' + (-hh * (0.9 + 0.5 * ((j * 7 + i * 3) % 5) / 5)).toFixed(1);
        }
        var d = 'M' + lo.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join('L') + 'L' + hi.reverse().map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join('L') + 'Z';
        behind += '<defs><linearGradient id="' + gid + '" gradientUnits="userSpaceOnUse" x1="0" y1="' + (v[1] + h * (c[0] + c[1])) + '" x2="0" y2="' + (v[1] + h * (c[0] - c[1] - c[3])) + '"><stop offset="0" stop-color="' + cols[i] + '" stop-opacity="' + (0.78 * strong).toFixed(2) + '"/><stop offset="0.35" stop-color="' + cols[i] + '" stop-opacity="' + (0.4 * strong).toFixed(2) + '"/><stop offset="1" stop-color="' + cols[i] + '" stop-opacity="0"/></linearGradient></defs>';
        behind += '<g data-part="aurora" filter="url(#' + uid2 + 'b)"><path d="' + d + '" fill="url(#' + gid + ')"/><path d="' + rays + '" fill="none" stroke="url(#' + gid + ')" stroke-width="' + (w * 0.012).toFixed(1) + '" stroke-linecap="round"/></g>';
      });
    }
    extra += '<path data-part="horizon-far" fill="' + far + '" d="M' + x0 + ',' + y0 + 'v-' + h * 0.16 + 'l' + w * 0.12 + ',-' + h * 0.07 + 'l' + w * 0.1 + ',' + h * 0.05 + 'l' + w * 0.14 + ',-' + h * 0.12 + 'l' + w * 0.1 + ',' + h * 0.08 + 'l' + w * 0.12 + ',-' + h * 0.05 + 'l' + w * 0.16 + ',' + h * 0.06 + 'l' + w * 0.12 + ',-' + h * 0.09 + 'l' + w * 0.14 + ',' + h * 0.1 + 'v' + h * 0.2 + 'Z"/>';
    extra += '<path data-part="horizon-near" fill="' + near + '" d="M' + x0 + ',' + y0 + 'v-' + h * 0.07 + 'q' + w * 0.25 + ',-' + h * 0.06 + ' ' + w * 0.5 + ',-' + h * 0.01 + 't' + w * 0.5 + ',-' + h * 0.02 + 'v' + h * 0.12 + 'Z"/>';
    if (behind) { var bi = svg.indexOf('data-layer="body"'), gi = bi < 0 ? -1 : svg.lastIndexOf('<g', bi); svg = gi < 0 ? svg.replace(/<\/svg>\s*$/, behind + '</svg>') : svg.slice(0, gi) + behind + svg.slice(gi); } // the ribbons hang behind sun and moon
    return svg.replace(/<\/svg>\s*$/, extra + '</svg>');
  }
  function crop(svg, v, par) { return svg.replace(/viewBox="[^"]*"/, 'viewBox="' + v.join(' ') + '"').replace(/preserveAspectRatio="[^"]*"/, 'preserveAspectRatio="' + par + '"'); }
  window.Living = { scene: scene, tile: tile, panorama: panorama, viewFor: viewFor, MAX_R: MAX_R, SPOTS: SPOTS, FLOWERS: FLOWERS, growth: growth, count: function (s) { return window.Scene.count(s); }, P: P };
})();
