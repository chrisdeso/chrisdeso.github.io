// Weekly view for /job-search/: applications sent per calendar week (above the line) and the ones
// that got a reply (below it, in the week of the last contact), one small block per application.
// Roles with no application, such as a recruiter's first contact, are left out.
(function () {
  if (!window.JobViz) return;

  var STYLE_ID = 'jv-wk-style';
  if (!document.getElementById(STYLE_ID)) {
    var st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = [
      // The figures and the key stay in view when a long chart scrolls sideways.
      '.jv-wk-sum, .jv-wk-key { position: sticky; left: 0; }',
      '.jv-wk-sum { display: flex; flex-wrap: wrap; gap: 4px 18px; font-size: 13px; color: var(--text-2); margin: 0 0 10px; }',
      '.jv-wk-sum b { color: var(--text); font-weight: 600; font-variant-numeric: tabular-nums; }',
      '.js-chart text.jv-wk-t { font-size: 11px; fill: var(--text-3); font-variant-numeric: tabular-nums; }',
      '.js-chart text.jv-wk-t.now { fill: var(--text-2); font-weight: 600; }',
      '.js-chart text.jv-wk-c { font-size: 11px; fill: var(--text-2); font-variant-numeric: tabular-nums; }',
      '.js-chart text.jv-wk-side { font-size: 11px; fill: var(--text-3); }',
      '.jv-wk-axis { stroke: var(--line); stroke-width: 1; }',
      '.jv-wk-grid { stroke: var(--line); stroke-width: 1; stroke-dasharray: 2 3; }',
      '.jv-wk-now { fill: var(--accent-soft); opacity: .55; }',
      '.jv-wk-b { cursor: pointer; transition: opacity .15s; }',
      '.jv-wk-b.down { opacity: .7; }',
      '.js-chart.focus .jv-wk-b { opacity: .18; }',
      '.js-chart.focus .jv-wk-b.on { opacity: 1; stroke: var(--text); stroke-width: 1.5; }',
      '.jv-wk-key { list-style: none; padding: 0; margin: 10px 0 0; display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 13px; color: var(--text-2); }',
      '.jv-wk-key i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; }',
      '.jv-wk-key i.hatch { background-image: repeating-linear-gradient(45deg, transparent 0 3px, rgba(255,255,255,.38) 3px 5px); }'
    ].join('\n');
    document.head.appendChild(st);
  }

  // Dates as whole days since the epoch (UTC), so week maths ignores time zones and DST.
  function dayNum(s) { var p = s.split('-'); return Math.floor(Date.UTC(+p[0], p[1] - 1, +p[2]) / 864e5); }
  function localDayNum(d) { return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); }
  function weekOf(day) { return Math.floor((day + 3) / 7); } // Monday-based weeks (1970-01-01 was a Thursday)
  function weekStart(w) { return new Date((w * 7 - 3) * 864e5); }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // A reply is a decision, or any stage that came after the application was sent.
  function replied(a) {
    return ['Rejected', 'Auto-rejected', 'Accepted', 'Declined'].indexOf(a.outcome) >= 0 ||
      a.stages.lastIndexOf('Applied') < a.stages.length - 1;
  }

  function render(container, c) {
    var d3 = c.d3, list = c.list.filter(function (a) { return a.stages.indexOf('Applied') >= 0; });
    if (!list.length) { container.append(c.el('p', 'empty', 'No applications sent in this track.')); return; }
    var buckets = c.BUCKETS;
    var bucketOf = function (a) { for (var i = 0; i < buckets.length; i++) if (buckets[i].test(a)) return i; return buckets.length - 1; };
    var byBucket = function (a, b) { return bucketOf(a) - bucketOf(b) || (a.applied || a.updated).localeCompare(b.applied || b.updated); };

    var dated = list.filter(function (a) { return a.applied; });
    var undated = list.filter(function (a) { return !a.applied; }).sort(byBucket);
    var replies = list.filter(function (a) { return a.updated && replied(a); });

    var today = weekOf(localDayNum(c.today));
    var weeks = dated.map(function (a) { return weekOf(dayNum(a.applied)); })
      .concat(replies.map(function (a) { return weekOf(dayNum(a.updated)); }));
    var w0 = weeks.length ? Math.min.apply(null, weeks) : today;
    var w1 = Math.max(today, weeks.length ? Math.max.apply(null, weeks) : today);
    var nW = w1 - w0 + 1;

    var up = [], down = [];
    for (var i = 0; i < nW; i++) { up.push([]); down.push([]); }
    dated.forEach(function (a) { up[weekOf(dayNum(a.applied)) - w0].push(a); });
    replies.forEach(function (a) { down[weekOf(dayNum(a.updated)) - w0].push(a); });
    up.forEach(function (s) { s.sort(byBucket); });
    down.forEach(function (s) { s.sort(byBucket); });

    // Summary line above the chart.
    // Pace counts weeks from the first application sent through this week.
    var firstSent = dated.length ? d3.min(dated, function (a) { return weekOf(dayNum(a.applied)); }) : today;
    var paceWeeks = Math.max(1, today - firstSent + 1);
    var sum = c.el('div', 'jv-wk-sum');
    var item = function (n, txt) { var s = c.el('span'); s.append(c.el('b', null, n), ' ' + txt); sum.append(s); };
    item(dated.length, 'sent over ' + paceWeeks + (paceWeeks === 1 ? ' week' : ' weeks'));
    item((dated.length / paceWeeks).toFixed(1), 'a week on average');
    item(replies.length, replies.length === 1 ? 'reply so far' : 'replies so far');
    if (undated.length) item(undated.length, 'more undated');
    var root = c.el('div'), boxWidth = container.clientWidth || 560;
    root.append(sum);
    container.append(root);

    // Geometry: one band per week, plus a separate "undated" band at the end.
    var maxUp = Math.max(1, d3.max(up, function (s) { return s.length; }) || 0, undated.length);
    var maxDown = Math.max(1, d3.max(down, function (s) { return s.length; }) || 0);
    var gap = 1.5;
    var unit = Math.max(5, Math.min(14, Math.floor(200 / (maxUp + maxDown))));
    var bh = unit - gap;
    var left = 50, right = 8, top = 20, bottom = 30;
    var cols = nW + (undated.length ? 1 : 0);
    var extraGap = undated.length ? 14 : 0;
    var minBand = 20;
    var width = Math.max(boxWidth, left + right + cols * minBand + extraGap);
    var band = (width - left - right - extraGap) / cols;
    var barW = Math.min(30, Math.max(12, band * 0.62));
    var axisY = top + maxUp * unit + 4;
    var height = axisY + 4 + maxDown * unit + bottom;
    var colX = function (k) { return left + k * band + (k >= nW ? extraGap : 0); };

    root.style.width = width + 'px';
    sum.style.maxWidth = boxWidth + 'px';

    var svg = d3.select(root).append('svg')
      .attr('class', 'jv-wk-svg')
      .attr('viewBox', [0, 0, width, height])
      .style('min-width', width + 'px');

    // Hatch pattern per hatched bucket colour, like the stats bar.
    var defs = svg.append('defs');
    var fillFor = {};
    buckets.forEach(function (bk) {
      var col = c.css(bk.color);
      if (!bk.hatch) { fillFor[bk.key] = col; return; }
      var id = 'jv-wk-hatch-' + bk.key;
      var p = defs.append('pattern').attr('id', id).attr('patternUnits', 'userSpaceOnUse')
        .attr('width', 5).attr('height', 5).attr('patternTransform', 'rotate(45)');
      p.append('rect').attr('width', 5).attr('height', 5).attr('fill', col);
      p.append('rect').attr('x', 3).attr('width', 2).attr('height', 5).attr('fill', 'rgba(255,255,255,.38)');
      fillFor[bk.key] = 'url(#' + id + ')';
    });
    var fill = function (a) { return fillFor[buckets[bucketOf(a)].key]; };

    // This week's band, softly shaded.
    var nowK = today - w0;
    svg.append('rect').attr('class', 'jv-wk-now')
      .attr('x', colX(nowK) + 1).attr('y', top - 16).attr('width', band - 2).attr('height', height - top + 16 - bottom + 18).attr('rx', 4);

    // Baseline and side labels.
    svg.append('line').attr('class', 'jv-wk-axis').attr('x1', left - 4).attr('x2', width - right).attr('y1', axisY).attr('y2', axisY);
    svg.append('text').attr('class', 'jv-wk-side').attr('text-anchor', 'end').attr('x', left - 8).attr('y', axisY - 6).text('sent');
    svg.append('text').attr('class', 'jv-wk-side').attr('text-anchor', 'end').attr('x', left - 8).attr('y', axisY + 14).text('replies');

    var g = svg.append('g');
    function blocks(stack, k, dir) {
      var x = colX(k) + (band - barW) / 2;
      stack.forEach(function (a, j) {
        var y = dir > 0 ? axisY - 2 - (j + 1) * unit + gap : axisY + 3 + j * unit;
        g.append('rect')
          .attr('class', 'jv-wk-b' + (dir < 0 ? ' down' : ''))
          .attr('data-app', a.id)
          .attr('x', x).attr('y', y).attr('width', barW).attr('height', bh).attr('rx', Math.min(2.5, bh / 3))
          .attr('fill', fill(a))
          .on('mousemove', function (e) { c.focus(a.id); c.showTip(e, a); })
          .on('mouseleave', function () { c.focus(null); c.hideTip(); });
      });
      if (dir > 0 && stack.length) {
        svg.append('text').attr('class', 'jv-wk-c').attr('text-anchor', 'middle')
          .attr('x', colX(k) + band / 2).attr('y', axisY - 2 - stack.length * unit - 4).text(stack.length);
      }
    }
    up.forEach(function (s, k) { blocks(s, k, 1); });
    down.forEach(function (s, k) { blocks(s, k, -1); });
    if (undated.length) blocks(undated, nW, 1);

    // Week labels: day of month, with the month name when it changes. Thin out when bands are narrow.
    var every = Math.max(1, Math.ceil(40 / band));
    var lastMonth = -1, labelY = height - 10;
    for (var k = 0; k < nW; k++) {
      var d = weekStart(w0 + k), m = d.getUTCMonth();
      if (k !== nowK && (k % every || (every > 1 && Math.abs(k - nowK) === 1))) continue;
      var txt = (m !== lastMonth ? MON[m] + ' ' : '') + d.getUTCDate();
      lastMonth = m;
      svg.append('text').attr('class', 'jv-wk-t' + (k === nowK ? ' now' : '')).attr('text-anchor', 'middle')
        .attr('x', colX(k) + band / 2).attr('y', labelY).text(k === nowK && band >= 40 ? 'this week' : txt);
    }
    if (undated.length) {
      svg.append('line').attr('class', 'jv-wk-grid').attr('x1', colX(nW) - extraGap / 2 - 1).attr('x2', colX(nW) - extraGap / 2 - 1)
        .attr('y1', top - 10).attr('y2', axisY);
      // Just under the line, where it cannot run into the week labels on a narrow chart.
      svg.append('text').attr('class', 'jv-wk-t').attr('text-anchor', band < 48 ? 'end' : 'middle')
        .attr('x', band < 48 ? width - 2 : colX(nW) + band / 2).attr('y', axisY + 14).text('undated');
    }

    // Own key: status buckets.
    var key = c.el('ul', 'jv-wk-key');
    buckets.forEach(function (bk) {
      if (!list.some(bk.test)) return;
      var li = c.el('li'), sw = c.el('i', bk.hatch ? 'hatch' : null);
      sw.style.backgroundColor = 'var(' + bk.color + ')';
      li.append(sw, bk.label);
      key.append(li);
    });
    key.style.maxWidth = boxWidth + 'px';
    root.append(key);
    container.scrollLeft = container.scrollWidth; // on a phone, start at the latest weeks
  }

  JobViz.register({
    id: 'weekly',
    label: 'Weekly',
    caption: 'Applications I sent each week, above the line. The ones that got a reply are below it, in the week of the last contact.',
    legend: false,
    aria: 'Applications sent per week, and the ones that got a reply by week of last contact',
    render: render
  });
})();
