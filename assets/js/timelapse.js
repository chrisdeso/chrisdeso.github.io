// Training timelapse: <figure class="timelapse" data-src=".../timeline.json" data-episode="night">
// Replays a training session from Prometheus metrics + the run log: step lanes, RAM / GPU / CPU,
// and a validation-AUC leaderboard that fills in as each model finishes.
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var W = 1000, H = 430, X0 = 96, X1 = 620, LB = 668;
  var NAMES = { "03_logreg": "LogReg", "04_random_forest": "Random Forest", "04b_xgboost": "XGBoost",
    "05_mlp": "MLP", "05b_lstm": "LSTM", "02_eda_split_baseline": "Class prior" };
  var CHARTS = [
    { key: "ram", extra: "swap", label: "RAM used", unit: "GB", max: 64, y: 140 },
    { key: "gpu_mem", label: "GPU memory", unit: "GB", max: 12.3, y: 228 },
    { key: "cpu", label: "CPU busy", unit: "%", max: 100, y: 316 }
  ];
  var CH = 66;

  function el(tag, attrs, parent, text) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function clock(iso, sec) {
    var d = new Date(iso.replace(" ", "T"));
    d = new Date(d.getTime() + sec * 1000);
    return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
  }

  function Timelapse(fig, data) {
    var self = this;
    this.fig = fig; this.data = data; this.t = 0; this.playing = false;
    var controls = document.createElement("div"); controls.className = "tl-controls";
    controls.innerHTML = '<button type="button" class="tl-play" aria-label="Play timelapse">▶</button>' +
      '<input type="range" class="tl-scrub" min="0" max="1000" value="0" aria-label="Timelapse position">' +
      '<span class="tl-eps"></span>';
    fig.insertBefore(controls, fig.firstChild);
    this.btn = controls.querySelector(".tl-play");
    this.scrub = controls.querySelector(".tl-scrub");
    var eps = controls.querySelector(".tl-eps");
    data.episodes.forEach(function (ep) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = ep.title; b.dataset.ep = ep.id;
      b.addEventListener("click", function () { self.load(ep.id); });
      eps.appendChild(b);
    });
    this.svg = el("svg", { viewBox: "0 0 " + W + " " + H, class: "tl-svg", role: "img" });
    fig.insertBefore(this.svg, controls.nextSibling);
    this.btn.addEventListener("click", function () { self.toggle(); });
    this.scrub.addEventListener("input", function () { self.pause(); self.seek(self.scrub.value / 1000 * self.ep.duration); });
    this.load(fig.getAttribute("data-episode") || data.episodes[0].id);
  }

  Timelapse.prototype.load = function (id) {
    this.pause();
    var ep = this.data.episodes.filter(function (e) { return e.id === id; })[0];
    this.ep = ep;
    this.fig.querySelectorAll(".tl-eps button").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.ep === id); });
    this.speed = 5.2 * ep.duration / (ep.duration > 3600 ? 22 : 12); // real seconds per replay second (5.2x: night ~4.2 s, day 2 ~2.3 s)
    this.build();
    this.seek(0);
  };

  Timelapse.prototype.x = function (sec) { return X0 + (X1 - X0) * sec / this.ep.duration; };

  Timelapse.prototype.build = function () {
    var svg = this.svg, ep = this.ep, self = this;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    this.clockEl = el("text", { x: 0, y: 18, class: "tl-clock" }, svg, "");
    el("text", { x: X1, y: 18, class: "tl-dim", "text-anchor": "end" }, svg, "speed ×" + Math.round(this.speed));
    // lanes
    [["cpu", "CPU lane", 40], ["gpu", "GPU lane", 82]].forEach(function (l) {
      el("text", { x: 0, y: l[2] + 22, class: "tl-lab" }, svg, l[1]);
      el("rect", { x: X0, y: l[2], width: X1 - X0, height: 34, class: "tl-track", rx: 4 }, svg);
    });
    this.bars = ep.steps.map(function (st) {
      var y = st.lane === "gpu" ? 82 : 40;
      var g = el("g", {}, svg);
      var r = el("rect", { x: self.x(st.start), y: y + 3, width: 0, height: 28, rx: 3, class: "tl-bar" + (st.end == null ? " tl-fail" : "") }, g);
      var tx = el("text", { x: self.x(st.start) + 6, y: y + 22, class: "tl-barlab" }, g, st.label);
      return { st: st, r: r, tx: tx };
    });
    // charts
    this.lines = [];
    CHARTS.forEach(function (c) {
      el("text", { x: 0, y: c.y + 14, class: "tl-lab" }, svg, c.label);
      var val = el("text", { x: 0, y: c.y + 34, class: "tl-val" }, svg, "");
      el("rect", { x: X0, y: c.y, width: X1 - X0, height: CH, class: "tl-track", rx: 4 }, svg);
      el("text", { x: X1 + 4, y: c.y + 10, class: "tl-dim" }, svg, c.max.toFixed(0) + " " + c.unit);
      var keys = [c.key].concat(c.extra ? [c.extra] : []);
      keys.forEach(function (k, i) {
        var pts = ep.series[k] || [];
        var p = el("polyline", { class: "tl-line" + (i ? " tl-line2" : ""), fill: "none" }, svg);
        self.lines.push({ c: c, k: k, pts: pts, p: p, val: i ? null : val });
      });
    });
    if (CHARTS[0].extra) el("text", { x: X1 - 4, y: CHARTS[0].y + CH - 6, class: "tl-dim", "text-anchor": "end" }, svg, "dashed = swap");
    // time axis
    var tick = ep.duration > 3600 ? 1800 : 300;
    for (var s = 0; s <= ep.duration; s += tick) {
      el("line", { x1: this.x(s), x2: this.x(s), y1: 40, y2: 386, class: "tl-grid" }, svg);
      el("text", { x: this.x(s), y: 402, class: "tl-dim", "text-anchor": "middle" }, svg, clock(ep.start_iso, s));
    }
    this.head = el("line", { y1: 34, y2: 388, class: "tl-head" }, svg);
    // crash marker
    this.crash = null;
    if (ep.crash != null) {
      var g = el("g", { class: "tl-crash", opacity: 0 }, svg);
      el("rect", { x: this.x(ep.crash), y: 34, width: X1 - this.x(ep.crash), height: 354, class: "tl-crashzone" }, g);
      el("text", { x: this.x(ep.crash) - 6, y: 420, "text-anchor": "end", class: "tl-crashlab" }, g,
        clock(ep.start_iso, ep.crash) + " server froze: RAM full, swap climbing");
      // mushroom cloud when the server dies (plain SVG, no text)
      var cx = (X0 + X1) / 2, gy = 386;
      var defs = el("defs", {}, g);
      function grad(tag, id, attrs, stops) {
        var gr = el(tag, Object.assign({ id: id }, attrs), defs);
        stops.forEach(function (s) { el("stop", { offset: s[0], "stop-color": s[1], "stop-opacity": s[2] }, gr); });
      }
      grad("radialGradient", "tl-cap", { gradientUnits: "userSpaceOnUse", cx: cx, cy: gy - 182, r: 150 },
        [["0%", "#fff1b8", 1], ["18%", "#ffc25a", 1], ["40%", "#e0662c", 1], ["68%", "#8a5a45", 1], ["100%", "#5e5650", 1]]);
      grad("linearGradient", "tl-stem", { x1: 0, y1: 0, x2: 0, y2: 1 },
        [["0%", "#c8642f", 1], ["45%", "#8a5a45", 1], ["100%", "#6b625b", 1]]);
      grad("radialGradient", "tl-skirt", { cx: "50%", cy: "50%", r: "50%" },
        [["0%", "#f39a4a", .95], ["45%", "#8a6a58", .85], ["100%", "#6b625b", 0]]);
      grad("radialGradient", "tl-glow", { cx: "50%", cy: "50%", r: "50%" },
        [["0%", "#fff6cc", .95], ["60%", "#ffb347", .5], ["100%", "#ffb347", 0]]);
      var sm = el("g", { class: "tl-nuke" }, g);
      el("rect", { x: 0, y: 0, width: W, height: H, class: "tl-flash" }, sm);
      el("ellipse", { cx: cx, cy: gy - 8, rx: 150, ry: 26, fill: "url(#tl-skirt)", class: "tl-nuke-skirt" }, sm);
      el("path", { d: "M" + (cx - 24) + " " + (gy - 14) + " C" + (cx - 16) + " " + (gy - 90) + " " + (cx - 26) + " " + (gy - 140) +
        " " + (cx - 46) + " " + (gy - 172) + " L" + (cx + 46) + " " + (gy - 172) + " C" + (cx + 26) + " " + (gy - 140) + " " +
        (cx + 16) + " " + (gy - 90) + " " + (cx + 24) + " " + (gy - 14) + " Z", fill: "url(#tl-stem)", class: "tl-nuke-stem" }, sm);
      el("ellipse", { cx: cx, cy: gy - 112, rx: 58, ry: 10, class: "tl-nuke-ring" }, sm);
      var cap = el("g", { class: "tl-nuke-cap" }, sm);
      [[0, -178, 112, 44], [-62, -196, 50, 0], [62, -196, 50, 0], [0, -222, 60, 0], [-104, -176, 34, 0], [104, -176, 34, 0],
       [-34, -232, 40, 0], [34, -232, 40, 0]].forEach(function (b) {
        if (b[3]) el("ellipse", { cx: cx + b[0], cy: gy + b[1], rx: b[2], ry: b[3], fill: "url(#tl-cap)" }, cap);
        else el("circle", { cx: cx + b[0], cy: gy + b[1], r: b[2], fill: "url(#tl-cap)" }, cap);
      });
      el("ellipse", { cx: cx, cy: gy - 160, rx: 96, ry: 18, class: "tl-nuke-under" }, cap);
      el("circle", { cx: cx, cy: gy - 200, r: 90, fill: "url(#tl-glow)", class: "tl-nuke-glow" }, cap);
      this.crash = g;
    }
    // leaderboard
    el("text", { x: LB, y: 18, class: "tl-lab" }, svg, "Validation macro AUC (best config, dots = grid)");
    var finished = ep.steps.filter(function (st) { return st.best != null; })
      .sort(function (a, b) { return b.best - a.best; });
    var ax = function (v) { return LB + 110 + (v - 0.5) / 0.4 * 190; };
    el("line", { x1: ax(0.5), x2: ax(0.5), y1: 32, y2: 40 + finished.length * 40, class: "tl-grid" }, svg);
    [0.5, 0.7, 0.9].forEach(function (v) { el("text", { x: ax(v), y: 54 + finished.length * 40, class: "tl-dim", "text-anchor": "middle" }, svg, v.toFixed(1)); });
    this.board = finished.map(function (st, i) {
      var y = 36 + i * 40, g = el("g", { opacity: 0 }, svg);
      el("text", { x: LB, y: y + 20, class: "tl-lab" }, g, NAMES[st.id] || st.label);
      el("rect", { x: ax(0.5), y: y + 6, width: ax(st.best) - ax(0.5), height: 20, rx: 3, class: "tl-auc" }, g);
      st.grid.forEach(function (v) { el("circle", { cx: ax(v), cy: y + 16, r: 3.2, class: "tl-dot" }, g); });
      el("text", { x: ax(st.best) + 8, y: y + 21, class: "tl-val" }, g, st.best.toFixed(3));
      return { st: st, g: g };
    });
  };

  Timelapse.prototype.seek = function (t) {
    var ep = this.ep, self = this;
    this.t = Math.max(0, Math.min(ep.duration, t));
    var tt = this.t;
    this.clockEl.textContent = clock(ep.start_iso, tt) + "  ·  " + ep.title;
    this.head.setAttribute("x1", this.x(tt)); this.head.setAttribute("x2", this.x(tt));
    this.scrub.value = Math.round(tt / ep.duration * 1000);
    var crashed = ep.crash != null && tt >= ep.crash;
    this.bars.forEach(function (b) {
      var st = b.st;
      var end = st.end == null ? (ep.crash != null ? Math.min(tt, ep.crash) : tt) : Math.min(tt, st.end);
      var w = Math.max(0, self.x(end) - self.x(st.start));
      b.r.setAttribute("width", tt >= st.start ? w : 0);
      b.r.classList.toggle("tl-done", st.end != null && tt >= st.end);
      if (b.tw == null) { try { b.tw = b.tx.getComputedTextLength(); } catch (e) { b.tw = 60; } }
      b.tx.style.opacity = (tt >= st.start && w > b.tw + 10) ? 1 : 0;
    });
    this.lines.forEach(function (l) {
      var pts = [], last = null;
      for (var i = 0; i < l.pts.length && l.pts[i][0] <= tt; i++) {
        var p = l.pts[i]; last = p;
        pts.push(self.x(p[0]).toFixed(1) + "," + (l.c.y + CH - Math.min(1, p[1] / l.c.max) * (CH - 4) - 2).toFixed(1));
      }
      l.p.setAttribute("points", pts.join(" "));
      if (l.val) l.val.textContent = last ? (l.c.unit === "%" ? Math.round(last[1]) + "%" : last[1].toFixed(1) + " GB") : "";
    });
    if (this.crash) this.crash.setAttribute("opacity", crashed ? 1 : 0);
    this.board.forEach(function (b) { b.g.setAttribute("opacity", tt >= b.st.end ? 1 : 0); });
  };

  Timelapse.prototype.play = function () {
    var self = this;
    if (this.t >= this.ep.duration) this.seek(0);
    this.playing = true; this.btn.textContent = "❚❚"; this.btn.setAttribute("aria-label", "Pause timelapse");
    var prev = null;
    function frame(now) {
      if (!self.playing) return;
      if (prev != null) self.seek(self.t + (now - prev) / 1000 * self.speed);
      prev = now;
      if (self.t >= self.ep.duration) { self.pause(); return; }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };
  Timelapse.prototype.pause = function () { this.playing = false; if (this.btn) { this.btn.textContent = "▶"; this.btn.setAttribute("aria-label", "Play timelapse"); } };
  Timelapse.prototype.toggle = function () { if (this.playing) this.pause(); else this.play(); };

  document.querySelectorAll("figure.timelapse").forEach(function (fig) {
    var src = fig.getAttribute("data-src");
    var inline = document.getElementById("timeline-data"); // offline talk build embeds the JSON
    var ready = inline ? Promise.resolve(JSON.parse(inline.textContent)) : fetch(src).then(function (r) { return r.json(); });
    ready.then(function (data) { fig._timelapse = new Timelapse(fig, data); })
      .catch(function () { fig.classList.add("tl-error"); });
  });
})();
