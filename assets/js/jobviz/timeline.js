// Timeline view for /job-search/: one row per application on a calendar axis.
// Solid bar = applied → last contact; dashed tail = silence since then (to "today" if still open).
(function () {
  if (!window.JobViz) return;
  var DAY = 864e5;

  var style = document.createElement('style');
  style.textContent = [
    '.jv-tl-row { cursor: pointer; transition: opacity .15s; }',
    '.jv-tl-row .jv-tl-band { fill: transparent; }',
    '.jv-tl-row:hover .jv-tl-band, .jv-tl-row.on .jv-tl-band { fill: var(--accent-soft); }',
    '.js-chart.focus .jv-tl-row { opacity: .3; }',
    '.js-chart.focus .jv-tl-row.on { opacity: 1; }',
    '.js-chart text.jv-tl-co { fill: var(--text-2); }',
    '.js-chart .jv-tl-row.on text.jv-tl-co { fill: var(--text); }',
    '.js-chart text.jv-tl-ax { fill: var(--text-3); font-size: 11px; }',
    '.js-chart text.jv-tl-today { fill: var(--accent); font-size: 11px; font-weight: 600; }',
    '.js-chart text.jv-tl-q { font-size: 11px; font-variant-numeric: tabular-nums; }',
    '.jv-tl-grid { stroke: var(--line); }',
    '.jv-tl-key { display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: 12px; color: var(--text-3); margin: 8px 0 0; }',
    '.jv-tl-key svg { display: inline-block !important; min-width: 0 !important; width: 22px !important; height: 10px !important; vertical-align: -1px; margin-right: 5px; }'
  ].join('\n');
  document.head.appendChild(style);

  var ghostDays = 30;
  try { ghostDays = JSON.parse(document.getElementById('js-data').textContent).ghost_days || 30; } catch (e) {}

  function day(s) { return new Date(s + 'T12:00:00'); }
  function short(s, n) { return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  function render(container, c) {
    var d3 = c.d3, css = c.css;
    var today = day(c.generated);
    var col = {
      no: css('--js-no'), wait: css('--js-wait'), gone: css('--text-3'), accent: css('--accent'),
      text3: css('--text-3'), line: css('--line'), bg: css('--bg') || css('--surface')
    };
    function bucketColor(a) {
      var b = c.BUCKETS.filter(function (bk) { return bk.test(a); })[0];
      return b ? css(b.color) : c.nodeColor(c.terminal(a).node);
    }

    // Normalise dates: start = applied (or last contact when unknown); last contact never before start.
    var rows = c.list.map(function (a) {
      var upd = day(a.updated || a.applied || c.generated);
      var start = a.applied ? day(a.applied) : upd;
      if (upd < start) upd = start;
      var open = a.outcome === 'Pending';
      var silentTo = open ? today
        : a.outcome === 'Ghosted' ? new Date(Math.min(+upd + ghostDays * DAY, +today)) : upd;
      return { a: a, start: start, upd: upd, silentTo: silentTo, open: open, known: !!a.applied,
               quiet: Math.max(0, Math.round((today - upd) / DAY)) };
    }).sort(function (p, q) { return p.start - q.start || p.upd - q.upd || p.a.company.localeCompare(q.a.company); });

    var cw = container.clientWidth || 760, narrow = cw < 520;
    var labelW = narrow ? 88 : 128, rightW = narrow ? 34 : 40, top = 30, rowH = rows.length > 60 ? 14 : 17;
    var lo = d3.min(rows, function (r) { return r.start; }), hi = today;
    lo = d3.timeDay.offset(lo, -2); hi = d3.timeDay.offset(hi, 2);
    var spanDays = (hi - lo) / DAY;
    // Fit the box when possible; only very long searches (>~2.5px/day) scroll sideways.
    var width = Math.max(cw, 300, labelW + rightW + Math.min(spanDays * 2.5, 1400));
    var height = top + rows.length * rowH + 8;
    var x = d3.scaleTime().domain([lo, hi]).range([labelW, width - rightW]);
    var pxPerWeek = (width - labelW - rightW) / spanDays * 7;

    var svg = d3.select(container).append('svg')
      .attr('viewBox', [0, 0, width, height]).style('min-width', width + 'px');

    // Grid: week lines when there's room, month lines + labels always.
    var axis = svg.append('g');
    if (pxPerWeek >= 14) {
      axis.selectAll('line.w').data(d3.timeMonday.range(lo, hi)).join('line')
        .attr('class', 'jv-tl-grid').attr('stroke-opacity', .45)
        .attr('x1', x).attr('x2', x).attr('y1', top - 6).attr('y2', height);
    }
    var months = d3.timeMonth.range(d3.timeMonth.ceil(lo), hi);
    axis.selectAll('line.m').data(months).join('line')
      .attr('class', 'jv-tl-grid').attr('x1', x).attr('x2', x).attr('y1', 4).attr('y2', height);
    var mfmt = d3.timeFormat(spanDays > 300 ? '%b %Y' : '%b');
    // Label each month at its start, plus the partial month at the left edge if it has room.
    var tx = x(today), clear = function (d) { var p = x(d); return p < tx - 52 || p > tx + 8; };
    var mlabels = months.slice();
    if (!months.length || x(months[0]) - labelW > 40) mlabels.unshift(lo);
    mlabels = mlabels.filter(clear);
    axis.selectAll('text.m').data(mlabels).join('text')
      .attr('class', 'jv-tl-ax').attr('x', function (d) { return x(d) + 4; }).attr('y', 14)
      .text(function (d) { return mfmt(d); });
    if (pxPerWeek >= 30) {
      axis.selectAll('text.w').data(d3.timeMonday.range(lo, hi).filter(function (d) { return d.getDate() > 6 && clear(d); })).join('text')
        .attr('class', 'jv-tl-ax').attr('x', function (d) { return x(d) + 3; }).attr('y', top - 8)
        .attr('font-size', 10).style('opacity', .8).text(function (d) { return d.getDate(); });
    }

    // Rows.
    var g = svg.append('g').selectAll('g').data(rows).join('g')
      .attr('class', 'jv-tl-row')
      .attr('data-app', function (r) { return r.a.id; })
      .attr('transform', function (r, i) { return 'translate(0,' + (top + i * rowH) + ')'; })
      .on('mousemove', function (e, r) { c.focus(r.a.id); c.showTip(e, r.a); })
      .on('mouseleave', function () { c.focus(null); c.hideTip(); });
    var mid = rowH / 2;

    g.append('rect').attr('class', 'jv-tl-band').attr('x', 0).attr('y', 0).attr('width', width).attr('height', rowH).attr('rx', 3);
    g.append('text').attr('class', 'jv-tl-co').attr('x', 2).attr('y', mid).attr('dy', '0.35em')
      .text(function (r) { return short(r.a.company, narrow ? 12 : 17); });

    // Silent tail: from last contact to today (open) or to the ghost cut-off.
    g.filter(function (r) { return r.silentTo > r.upd; }).each(function (r) {
      var sel = d3.select(this), color = bucketColor(r.a);
      var x0 = x(r.upd), x1 = x(r.silentTo);
      var cut = r.open ? x(new Date(+r.upd + ghostDays * DAY)) : x1;
      sel.append('line').attr('x1', x0).attr('x2', Math.min(x1, cut)).attr('y1', mid).attr('y2', mid)
        .attr('stroke', r.open ? color : col.gone).attr('stroke-width', 2).attr('stroke-dasharray', '2 3')
        .attr('stroke-opacity', r.open ? .9 : .7);
      // Past the ghost threshold an open application fades to grey.
      if (r.open && x1 > cut) {
        sel.append('line').attr('x1', cut).attr('x2', x1).attr('y1', mid).attr('y2', mid)
          .attr('stroke', col.gone).attr('stroke-width', 2).attr('stroke-dasharray', '1 4').attr('stroke-linecap', 'round');
      }
    });

    // Active span: applied → last contact.
    g.filter(function (r) { return r.upd > r.start; }).append('line')
      .attr('x1', function (r) { return x(r.start); }).attr('x2', function (r) { return x(r.upd); })
      .attr('y1', mid).attr('y2', mid).attr('stroke-linecap', 'round')
      .attr('stroke', function (r) { return bucketColor(r.a); })
      .attr('stroke-width', function (r) { return r.a.outcome === 'Auto-rejected' ? 3 : 5; })
      .attr('stroke-opacity', function (r) { return r.a.outcome === 'Auto-rejected' ? .55 : .85; });

    // Unknown application date: a short faint lead-in to the first known date.
    g.filter(function (r) { return !r.known; }).append('line')
      .attr('x1', function (r) { return x(r.start) - 10; }).attr('x2', function (r) { return x(r.start); })
      .attr('y1', mid).attr('y2', mid).attr('stroke', col.text3).attr('stroke-width', 1.5).attr('stroke-dasharray', '1 2');
    // Start marker, coloured by track (hollow when the application date is unknown).
    g.append('circle').attr('cx', function (r) { return x(r.start) - (r.known ? 0 : 10); }).attr('cy', mid).attr('r', 3.5)
      .attr('fill', function (r) { return r.known ? css(c.LANE_COLOR[r.a.lane] || '--st-shipped') : col.bg; })
      .attr('stroke', function (r) { return css(c.LANE_COLOR[r.a.lane] || '--st-shipped'); })
      .attr('stroke-width', function (r) { return r.known ? 0 : 1.5; })
      .attr('stroke-dasharray', function (r) { return r.known ? null : '2 1.5'; });

    // End glyph by outcome.
    g.each(function (r) {
      var sel = d3.select(this), o = r.a.outcome, color = bucketColor(r.a);
      if (o === 'Rejected' || o === 'Auto-rejected') {
        var ex = x(r.upd) + (r.upd > r.start || !r.known ? 0 : 7), s = o === 'Rejected' ? 4 : 3;
        sel.append('path').attr('d', 'M' + (ex - s) + ',' + (mid - s) + 'L' + (ex + s) + ',' + (mid + s) + 'M' + (ex - s) + ',' + (mid + s) + 'L' + (ex + s) + ',' + (mid - s))
          .attr('stroke', color).attr('stroke-width', o === 'Rejected' ? 2 : 1.6).attr('stroke-linecap', 'round')
          .attr('stroke-opacity', o === 'Rejected' ? 1 : .75);
      } else if (o === 'Ghosted' || o === 'Withdrawn' || o === 'Declined') {
        sel.append('circle').attr('cx', x(r.silentTo)).attr('cy', mid).attr('r', 3.5)
          .attr('fill', 'none').attr('stroke', col.gone).attr('stroke-width', 1.5);
      } else if (o === 'Accepted') {
        sel.append('circle').attr('cx', x(r.upd)).attr('cy', mid).attr('r', 5).attr('fill', col.accent);
      } else if (r.upd > r.start) {
        // Pending with a later contact: mark the last contact.
        sel.append('circle').attr('cx', x(r.upd)).attr('cy', mid).attr('r', 2.5).attr('fill', color);
      }
    });

    // Days of silence for open applications, just right of the today line.
    g.filter(function (r) { return r.open; }).append('text').attr('class', 'jv-tl-q')
      .attr('x', x(today) + 8).attr('y', mid).attr('dy', '0.35em')
      .attr('fill', function (r) { return r.quiet >= ghostDays ? col.text3 : col.wait; })
      .text(function (r) { return r.quiet + 'd'; });

    // Today line on top.
    svg.append('line').attr('x1', tx).attr('x2', tx).attr('y1', 20).attr('y2', height)
      .attr('stroke', col.accent).attr('stroke-width', 1.5).attr('stroke-opacity', .8).style('pointer-events', 'none');
    svg.append('text').attr('class', 'jv-tl-today').attr('x', tx).attr('y', 14).attr('text-anchor', 'end')
      .text(d3.timeFormat('%b %-d')(today));

    // Glyph key (HTML, below the chart).
    var key = c.el('div', 'jv-tl-key');
    function item(draw, text) {
      var s = d3.create('svg').attr('viewBox', '0 0 22 10');
      draw(s);
      var span = c.el('span'); span.append(s.node(), text); key.append(span);
    }
    item(function (s) { s.append('line').attr('x1', 3).attr('x2', 19).attr('y1', 5).attr('y2', 5).attr('stroke', col.text3).attr('stroke-width', 4).attr('stroke-linecap', 'round'); }, 'applied → last contact');
    item(function (s) { s.append('line').attr('x1', 1).attr('x2', 21).attr('y1', 5).attr('y2', 5).attr('stroke', col.wait).attr('stroke-width', 2).attr('stroke-dasharray', '2 3'); }, 'silence since, in days');
    item(function (s) { s.append('path').attr('d', 'M7,1L15,9M7,9L15,1').attr('stroke', col.no).attr('stroke-width', 2).attr('stroke-linecap', 'round'); }, 'rejected');
    item(function (s) { s.append('circle').attr('cx', 11).attr('cy', 5).attr('r', 3.5).attr('fill', 'none').attr('stroke', col.gone).attr('stroke-width', 1.5); }, 'ghosted after ' + ghostDays + ' days');
    item(function (s) { s.append('circle').attr('cx', 11).attr('cy', 5).attr('r', 3.5).attr('fill', 'none').attr('stroke', col.text3).attr('stroke-width', 1.5).attr('stroke-dasharray', '2 1.5'); }, 'date applied unknown');
    container.append(key);
  }

  JobViz.register({
    id: 'timeline', label: 'Timeline',
    caption: 'One row per application by date: the bar runs from applying to the last reply, the dashed tail is silence since, and the line on the right is the last update.',
    detail: false, legend: true,
    aria: 'Timeline of job applications by date applied, last contact and outcome',
    render: render
  });
})();
