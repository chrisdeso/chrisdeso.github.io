// Grid view: one tile per application, grouped by how far it got (or by where it stands now).
// Tile colour = track; tile treatment = outcome (solid = still live, outlined/hatched/faded = closed).
(function () {
  if (!window.JobViz) return;

  var STYLE = [
    '.jv-grid { font-size: 13px; color: var(--text-2); min-width: 0; }',
    '.jv-grid-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin: 0 0 14px; }',
    '.jv-grid-seg { display: inline-flex; border: 1px solid var(--line); border-radius: 6px; overflow: hidden; }',
    '.jv-grid-seg button { font: inherit; font-size: 12px; color: var(--text-2); background: none; border: 0; padding: 3px 10px; cursor: pointer; }',
    '.jv-grid-seg button + button { border-left: 1px solid var(--line); }',
    '.jv-grid-seg button[aria-pressed="true"] { color: var(--accent); background: var(--accent-soft); }',
    '.jv-grid-key { display: flex; flex-wrap: wrap; gap: 4px 14px; list-style: none; margin: 0; padding: 0; font-size: 12px; color: var(--text-3); }',
    '.jv-grid-key li { display: inline-flex; align-items: center; gap: 6px; }',
    '.jv-grid-key .jv-grid-t { width: 12px; height: 12px; border-radius: 3px; cursor: default; }',
    '.jv-grid-rows { display: grid; grid-template-columns: max-content 1fr; gap: 10px 18px; align-items: start;',
    '  background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 16px 18px; }',
    '.jv-grid-lbl { padding-top: 4px; line-height: 1.3; white-space: nowrap; }',
    '.jv-grid-lbl b { color: var(--text); font-weight: 600; font-variant-numeric: tabular-nums; margin-left: 6px; }',
    '.jv-grid-lbl small { color: var(--text-3); font-size: 12px; margin-left: 4px; font-variant-numeric: tabular-nums; }',
    '.jv-grid-tiles { display: flex; flex-wrap: wrap; gap: 4px; min-height: 26px; align-items: center; }',
    '.jv-grid-none { color: var(--text-3); font-size: 12px; }',
    '.jv-grid-t { box-sizing: border-box; width: 26px; height: 26px; border-radius: 5px; display: inline-flex; align-items: center; justify-content: center;',
    '  font: 600 11px/1 var(--font-sans); cursor: pointer; transition: opacity .15s, transform .15s; user-select: none; }',
    '.jv-grid-t.live { background: var(--c); color: var(--surface); border: 1.5px solid var(--c); }',
    '.jv-grid-t.rej { background: transparent; color: var(--c); border: 1.5px solid var(--c); }',
    '.jv-grid-t.auto { color: var(--c); border: 1.5px solid var(--c);',
    '  background: repeating-linear-gradient(135deg, var(--cs) 0 2px, transparent 2px 5px); }',
    '.jv-grid-t.gone { background: var(--cs); color: var(--text-3); border: 1.5px dashed var(--cs2); }',
    '.jv-grid.dense .jv-grid-rows .jv-grid-t { width: 18px; height: 18px; font-size: 0; border-radius: 4px; }',
    '.jv-grid.dense .jv-grid-tiles { gap: 3px; min-height: 18px; }',
    '.jv-grid.dense .jv-grid-lbl { padding-top: 1px; }',
    '.js-chart.focus .jv-grid-rows .jv-grid-t { opacity: .25; }',
    '.js-chart.focus .jv-grid-rows .jv-grid-t.on { opacity: 1; transform: scale(1.18); box-shadow: 0 0 0 2px var(--surface), 0 0 0 3.5px var(--text); }',
    '@media (max-width: 520px) {',
    '  .jv-grid-rows { grid-template-columns: 1fr; gap: 4px; padding: 12px; }',
    '  .jv-grid-tiles { margin-bottom: 8px; }',
    '  .jv-grid-lbl { padding-top: 0; }',
    '}'
  ].join('\n');

  function injectStyle() {
    if (document.getElementById('jv-grid-style')) return;
    var s = document.createElement('style'); s.id = 'jv-grid-style'; s.textContent = STYLE;
    document.head.append(s);
  }

  // Remembered across re-renders (filter, theme, resize).
  var mode = 'stage';

  var STAGES = [
    { label: 'Applied', test: function (d) { return d === 0; } },
    { label: 'Screening', test: function (d) { return d === 1 || d === 2; } },
    { label: 'Technical', test: function (d) { return d === 3 || d === 4; } },
    { label: 'Final round', test: function (d) { return d === 5; } },
    { label: 'Offer', test: function (d) { return d === 6; } }
  ];

  // Outcome -> tile treatment, in the order tiles are laid out within a row.
  function treatment(a) {
    switch (a.outcome) {
      case 'Pending': case 'Accepted': return 'live';
      case 'Rejected': return 'rej';
      case 'Auto-rejected': return 'auto';
      default: return 'gone';
    }
  }
  var T_ORDER = { live: 0, rej: 1, auto: 2, gone: 3 };
  var LANE_ORDER = { Support: 0, SWE: 1, Data: 2 };

  // '#rrggbb' or 'rgb(...)' -> rgba string at alpha; falls back to the colour itself.
  function alpha(c, a) {
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
    if (m) {
      var h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
      return 'rgba(' + [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); }).join(',') + ',' + a + ')';
    }
    m = /^rgba?\(([^)]+)\)$/.exec(c);
    if (m) return 'rgba(' + m[1].split(',').slice(0, 3).join(',') + ',' + a + ')';
    return c;
  }

  function initial(name) {
    var m = /[A-Za-z0-9]/.exec(name || '');
    return m ? m[0].toUpperCase() : '?';
  }

  function render(container, ctx) {
    injectStyle();
    var el = ctx.el, list = ctx.list, total = list.length;
    var colors = {};
    function laneVars(lane) {
      if (!colors[lane]) {
        var c = ctx.css(ctx.LANE_COLOR[lane] || '--st-shipped') || ctx.css('--accent');
        colors[lane] = { c: c, cs: alpha(c, 0.22), cs2: alpha(c, 0.55) };
      }
      return colors[lane];
    }

    function tile(a, withHover) {
      var t = el('span', 'jv-grid-t ' + treatment(a), initial(a.company));
      var v = laneVars(a.lane);
      t.style.setProperty('--c', v.c); t.style.setProperty('--cs', v.cs); t.style.setProperty('--cs2', v.cs2);
      if (withHover) {
        t.dataset.app = a.id;
        t.setAttribute('aria-label', a.company + ', ' + a.role + ': ' + ctx.terminal(a).chip);
        t.addEventListener('mousemove', function (e) { ctx.focus(a.id); ctx.showTip(e, a); });
        t.addEventListener('mouseleave', function () { ctx.focus(null); ctx.hideTip(); });
      }
      return t;
    }

    var root = el('div', 'jv-grid');
    if (total > 60 || (container.clientWidth && container.clientWidth < 440 && total > 40)) root.classList.add('dense');

    // Top bar: grouping toggle + outcome key.
    var bar = el('div', 'jv-grid-bar');
    var seg = el('div', 'jv-grid-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Group tiles by');
    [['stage', 'How far'], ['status', 'Where now']].forEach(function (m) {
      var b = el('button', null, m[1]); b.type = 'button'; b.setAttribute('aria-pressed', mode === m[0]);
      b.addEventListener('click', function () {
        if (mode === m[0]) return;
        mode = m[0];
        container.innerHTML = '';
        render(container, ctx);
      });
      seg.append(b);
    });
    var key = el('ul', 'jv-grid-key');
    // Key swatches are drawn in a neutral ink so they read as "treatment", not as a track.
    var ink = ctx.css('--text-2');
    [['Pending', 'Still live'], ['Rejected', 'Rejected'], ['Auto-rejected', 'Auto-rejected'], ['Ghosted', 'Ghosted / withdrew']].forEach(function (k) {
      var li = el('li'), sw = el('span', 'jv-grid-t ' + treatment({ outcome: k[0] }));
      sw.style.setProperty('--c', ink); sw.style.setProperty('--cs', alpha(ink, 0.22)); sw.style.setProperty('--cs2', alpha(ink, 0.55));
      li.append(sw, k[1]); key.append(li);
    });
    bar.append(seg, key);

    // Rows.
    var groups;
    if (mode === 'stage') {
      groups = STAGES.map(function (s) {
        return { label: s.label, members: list.filter(function (a) { return s.test(ctx.depth(a)); }), keepEmpty: true };
      });
    } else {
      groups = ctx.BUCKETS.map(function (bk) { return { label: bk.label, members: list.filter(bk.test) }; });
    }

    var rows = el('div', 'jv-grid-rows');
    groups.forEach(function (g) {
      if (!g.members.length && !g.keepEmpty) return;
      var lbl = el('div', 'jv-grid-lbl', g.label);
      lbl.append(el('b', null, g.members.length));
      if (g.members.length) lbl.append(el('small', null, ctx.pct(g.members.length, total)));
      var tiles = el('div', 'jv-grid-tiles');
      if (!g.members.length) tiles.append(el('span', 'jv-grid-none', 'none yet'));
      g.members.slice().sort(function (a, b) {
        return T_ORDER[treatment(a)] - T_ORDER[treatment(b)] ||
          (mode === 'status' ? ctx.depth(b) - ctx.depth(a) : 0) ||
          (LANE_ORDER[a.lane] || 0) - (LANE_ORDER[b.lane] || 0) ||
          a.company.localeCompare(b.company);
      }).forEach(function (a) { tiles.append(tile(a, true)); });
      rows.append(lbl, tiles);
    });

    root.append(bar, rows);
    container.append(root);
  }

  JobViz.register({
    id: 'grid',
    label: 'Grid',
    caption: 'Each square is one application, grouped by how far it got or where it stands now. Solid squares are still live; outlined, hatched or faded ones are closed.',
    detail: false,
    legend: true,
    aria: 'Grid of job applications, one square each, grouped by furthest stage reached, coloured by track and styled by outcome',
    render: render
  });
})();
