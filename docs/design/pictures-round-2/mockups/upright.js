/* Pictures round 2 – the upright form of a scene (mockup; the product ports it shape by shape into ui/scene).
   Loads after ../../living-scenes/mockups/world.js (and the weather round's scene.js + palette.js): one world, one drawing.
   window.Upright = { scene(spot, sky, data, opts), viewUp(spot, box), UP, count }
     spot  'lake' (ToDos) | 'party' (people) – drawn here; 'wire' (calendar) and the other spots of world.js – their built drawing, upright crop only
     opts  { box: [w, h] px, body: 0..1 (where the body stands across the picture's width, default 0.5), textBox: [w, h] px | absent (the box of the day's figure at the picture's top left) }
   The rule (viewUp): a picture box at least 1.6 times as high as wide shows the landscape's whole height (sky, summit, forest, shore),
   anchored at the spot's right edge UP[spot].x1; the things use the spot's upright places (UP[spot].slots), which all lie inside
   UP[spot].w units from that edge. A box so tall that less than UP[spot].w would show keeps that width and shows more sky above. A lower box is the wide form of the living-scenes round, unchanged (Living.scene; it caps the crop at 0.8 high to 1 wide and slices).
   Nothing here moves; the same data is the same picture. Colours: world.js P (copied values, no new hex). */
(function () {
  var L = window.Living, FLOWERS = L.FLOWERS;
  var P = { hull: '#6b4a38', wing: '#f4efe2', lamp: '#ffd98a', lampPost: '#3a2e28' }; // world.js P, same values
  var UP = {
    /* the lake's east end by the jetty: seven places in a zigzag from the near shore outward (the first boat is the nearest and
       largest), seven stars climbing over the far shore in front of the massif, each with its place on the water */
    lake: { x1: 1300, w: 104,
      slots: [[1226, 294], [1284, 276], [1247, 279], [1211, 281], [1266, 269], [1229, 268], [1253, 299]],
      stars: [[1214, 208], [1246, 190], [1280, 200], [1262, 166], [1226, 152], [1254, 128], [1286, 140]],
      mirror: [[1214, 300], [1246, 297], [1280, 298.5], [1262, 293.5], [1226, 291.5], [1254, 288], [1286, 289.5]] },
    /* the cabin behind its fence: the line of lampions as in the wide form (poles at 1456 and 1566) */
    party: { x1: 1600, w: 156 },
    /* the two poles and the wire between them (calendar): the built drawing fits an upright crop as it is */
    wire: { x1: 1004, w: 150 },
  };
  function lakeUp(X, data) {
    var S = UP.lake, f = X.f, Lt = X.C.lit, o = '', n = Math.max(0, Math.min(7, data.done || 0)), dark = X.s.dark, i;
    function p(d, fill, part, extra) { var a = { d: d, fill: fill, 'data-part': part }; for (var k in extra || {}) a[k] = extra[k]; o += X.el('path', a); }
    if (dark && X.s.cover < 3 && !X.s.falling && !X.s.fog && n) {
      var st = S.stars.slice(0, n), mir = S.mirror.slice(0, n), d = '', dm = '';
      if (n > 1) {
        o += X.el('path', { d: X.pts(st), fill: 'none', stroke: X.PAL.c.star, 'stroke-width': 1.2, opacity: 0.6, 'data-part': 'figure' });
        o += X.el('path', { d: X.pts(mir), fill: 'none', stroke: X.PAL.c.star, 'stroke-width': 0.9, opacity: 0.28, 'data-part': 'figure-mirror' });
      }
      st.forEach(function (q) { d += X.circ(q[0], q[1], 3); o += X.el('circle', { cx: f(q[0]), cy: f(q[1]), r: 8, fill: X.radial(X.PAL.c.star, 0.4, 0), 'data-part': 'star-glow' }); });
      mir.forEach(function (q) { dm += X.circ(q[0], q[1], 1.8); });
      p(d, X.PAL.c.star, 'done-stars'); p(dm, X.PAL.c.star, 'done-stars-mirror', { opacity: 0.5 });
    }
    // far boats first, so a nearer sail lies over a farther one
    var order = []; for (i = 0; i < n; i++) order.push(i);
    order.sort(function (a, b) { return S.slots[a][1] - S.slots[b][1]; });
    order.forEach(function (i) {
      var b = S.slots[i], x = b[0], y = b[1], k = 1.7 * (0.8 + (y - 274) / 60), col = FLOWERS[i % FLOWERS.length];
      p('M' + f(x - 7 * k) + ',' + f(y) + 'h' + f(14 * k) + 'l' + f(-2.6 * k) + ',' + f(3.4 * k) + 'h' + f(-8.8 * k) + 'Z', Lt(P.hull), 'hull');
      p('M' + f(x + 0.6 * k) + ',' + f(y - 1) + 'v' + f(-12 * k) + 'l' + f(7 * k) + ',' + f(11 * k) + 'Z', Lt(P.wing, 0.5), 'sail');
      p('M' + f(x - 0.6 * k) + ',' + f(y - 1) + 'v' + f(-9 * k) + 'l' + f(-5 * k) + ',' + f(8.4 * k) + 'Z', Lt(col, 0.4), 'jib');
      p('M' + f(x - 6 * k) + ',' + f(y + 4.6 * k) + 'h' + f(12 * k) + 'v' + f(0.9) + 'h' + f(-12 * k) + 'Z', X.C.waterHi, 'wake', { opacity: 0.5 });
      if (dark || X.s.phase === 'golden') {
        o += X.el('circle', { cx: f(x), cy: f(y - 3 * k), r: f(8 * k), fill: X.radial(P.lamp, 0.5, 0), 'data-part': 'lantern-glow' });
        p(X.circ(x, y - 3 * k, 1.5 * k), P.lamp, 'lantern');
        p('M' + f(x - 1.2 * k) + ',' + f(y + 5.5 * k) + 'h' + f(2.4 * k) + 'v' + f(5 * k) + 'h' + f(-2.4 * k) + 'Z', P.lamp, 'lantern-mirror', { opacity: 0.35 });
      }
    });
    return o;
  }
  /* party, round 2: data = { soon: 0..6, days: number | null } – one lampion per birthday of the next 30 days (at most six, hung from
     the left; none: the plain cabin). `days` to the nearest: > 7 the lampions hang alone · 1..7 pennants join them on the line and
     the first lampion glows (the pennants carry the nearness by day, the glow by night) · 0 pennants, and every lampion glows.
     Whose, how old and which day never reach the picture; the page's line says the same number. */
  function partyUp(X, data) {
    var f = X.f, Lt = X.C.lit, o = '', dd = data.days, n = Math.max(0, Math.min(6, data.soon == null ? (dd == null || dd > 7 ? 0 : 6) : data.soon));
    function p(d, fill, part, extra) { var a = { d: d, fill: fill, 'data-part': part }; for (var k in extra || {}) a[k] = extra[k]; o += X.el('path', a); }
    if (!n) return o;
    p('M1456,286v-30h1.6v30ZM1566,286v-30h1.6v30Z', Lt(P.lampPost), 'poles');
    o += X.el('path', { d: 'M1457,257q55,16 110,0', fill: 'none', stroke: Lt(P.lampPost), 'stroke-width': 0.8, 'data-part': 'line' });
    if (dd != null && dd <= 7) { // five pennants between the six places, on the same line
      for (var j = 1; j < 6; j++) {
        var u = j / 6, px = 1457 + 110 * u, py = 257 + 32 * u * (1 - u);
        p('M' + f(px - 3) + ',' + f(py) + 'h6l-3,7.5Z', Lt(FLOWERS[(j + 2) % FLOWERS.length], 0.4), 'pennant');
      }
    }
    for (var i = 0; i < n; i++) {
      var t = (i + 0.5) / 6, x = 1457 + 110 * t, y = 257 + 32 * t * (1 - t) + 4.4, col = FLOWERS[i % FLOWERS.length];
      var lit = dd === 0 || (i === 0 && dd != null && dd <= 7);
      if (lit) o += X.el('circle', { cx: f(x), cy: f(y + 1.6), r: 12, fill: X.radial(P.lamp, 0.45, 0), 'data-part': 'lampion-glow' });
      p('M' + f(x - 4.3) + ',' + f(y + 1.6) + 'q0,-6.2 4.3,-6.2q4.3,0 4.3,6.2q0,6.2 -4.3,6.2q-4.3,0 -4.3,-6.2Z', lit ? X.mix(col, P.lamp, 0.35) : Lt(col, 0.4), 'lampion');
    }
    return o;
  }
  var DRAW = { lake: lakeUp, party: partyUp };
  var MAX_R = L.MAX_R;
  /* a box is upright from 1.6 high to 1 wide on; a lower box (a short card: the empty state) takes the wide form, sliced to its shape */
  var UP_R = 1.6;
  /* the body beside a text box: its disc with rays (BODY_R) stays 4 units inside the picture's right edge, and its glow reaches GLOW around its centre (scene units; moon 24 × 2.7) */
  var BODY_R = 36, GLOW = 66;
  /* round 2: the party strip reaches higher, so the lampions do not hang at its top edge (product: party.minHeight 76, was 60) */
  L.SPOTS.party.minH = 76;
  /* the upright crop for a box [w, h] px: scale = h / 320 (the whole height), never less wide than UP[spot].w – a box
     taller than that shows more sky above the landscape (the view's top is then above y = 0; the sky fills it) */
  function viewUp(spot, box) {
    var S = UP[spot], k = Math.min(box[1] / 320, box[0] / S.w), vw = box[0] / k, vh = box[1] / k;
    return [Math.round(S.x1 - vw), Math.round(320 - vh), Math.round(vw), Math.round(vh)];
  }
  function scene(spot, sky, data, opts) {
    opts = opts || {};
    var box = opts.box || [128, 400];
    // the round-2 party drawing also serves the wide form (same poles, `soon` lampions); the lake's wide form is the built one
    if (box[1] < UP_R * box[0] && spot === 'lake') return L.scene(spot, sky, data, { box: box });
    var wide = box[1] < UP_R * box[0], view = wide ? L.viewFor(spot, box) : viewUp(spot, box);
    var at = opts.body == null ? 0.5 : opts.body, bodyAt = [Math.round(view[0] + view[2] * at), view[1] + Math.round(Math.min(58, view[3] * 0.17))];
    /* the day's figure on the sky (opts.textBox [w, h] px, from the picture's top left corner, its padding included): the body
       stands clear of it – disc, rays and glow (GLOW units around its centre) – by moving down beside the box; where that would
       bring it below 0.42 of the picture's height, or the body shows only as a pale shine through wet cloud or fog (which is
       wider than any band), it is left out. Stars and cloud edges inside the box are the page's business (cards2.js culls them
       in the DOM; the product: the kit's `textBox`). */
    var noBody = false;
    if (opts.textBox && !wide) {
      var ku = box[0] / view[2], tx = view[0] + opts.textBox[0] / ku, ty = view[1] + opts.textBox[1] / ku, bx = Math.max(view[0] + view[2] * 0.6, view[0] + view[2] - BODY_R - 4), dx = bx - tx, st = window.Scene.state(sky);
      var by = dx >= GLOW ? bodyAt[1] : ty + Math.sqrt(GLOW * GLOW - dx * dx);
      by = Math.max(by, view[1] + 34);
      if (window.Scene.bodyMode(st) === 'schein' || by > view[1] + view[3] * 0.42) noBody = true;
      bodyAt = [Math.round(bx), Math.round(by)];
    }
    if (!DRAW[spot]) return L.scene(spot, sky, data, wide ? { box: box } : { view: view, bodyAt: bodyAt });
    var s = {}, k, H = window.Scene.hooks; for (k in sky) s[k] = sky[k];
    if (noBody) s.body = null;
    H.living = { front: function (X) { return '<g data-layer="module" data-spot="' + spot + '" data-form="upright">' + DRAW[spot](X, data || {}) + '</g>'; } };
    s.event = 'living';
    var o = { view: view, quietX: -2000, bodyAt: bodyAt };
    return window.Scene.svg(s, o).replace(/viewBox="[^"]*"/, 'viewBox="' + view.join(' ') + '"').replace(/preserveAspectRatio="[^"]*"/, 'preserveAspectRatio="xMaxYMax slice"');
  }
  window.Upright = { scene: scene, viewUp: viewUp, UP: UP, UP_R: UP_R, count: L.count };
})();
