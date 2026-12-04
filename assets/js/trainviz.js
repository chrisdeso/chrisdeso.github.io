// Training replay: <figure class="trainviz" data-src=".../trainviz.json">
// Replays one real training run epoch by epoch: train vs validation loss and pooled F1
// (one confusion matrix over all window x species pairs), the best-so-far validation F1 epoch, and the top guesses for one validation window.
// Data: an inline <script type="application/json" id="trainviz-data"> if present, else fetch(data-src).
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  // curves panel
  var CW = 600, CH = 390, X0 = 58, X1 = 470;
  var LOSS = { top: 28, bot: 158, lo: -3.1, hi: 0.05 };       // log10 scale
  var AUC = { top: 208, bot: 338, lo: 0, hi: 1.0 };   // now plots F1 (0-1)
  // guesses panel
  var GW = 440, GH = 400, ROW0 = 76, ROWH = 44, BARW = GW - 4;
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function el(tag, attrs, parent, text) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function fmtLoss(v) { return v >= 0.1 ? v.toFixed(2) : v >= 0.01 ? v.toFixed(3) : v.toFixed(4); }
  function lerp(a, b, f) { return a + (b - a) * f; }

  function TrainViz(fig, data) {
    var self = this;
    this.fig = fig; this.d = data; this.t = 0; this.playing = false;
    this.n = data.epochs.length - 1;               // last epoch index (40)
    this.speed = this.n / 6;                        // whole run in ~6 s
    var controls = document.createElement("div"); controls.className = "tv-controls";
    controls.innerHTML = '<button type="button" class="tv-play" aria-label="Play training replay">▶</button>' +
      '<span class="tv-epoch" aria-live="off"></span>' +
      '<input type="range" class="tv-scrub" min="0" max="' + (this.n * 10) + '" value="0" aria-label="Epoch">';
    fig.insertBefore(controls, fig.firstChild);
    this.btn = controls.querySelector(".tv-play");
    this.scrub = controls.querySelector(".tv-scrub");
    this.epochEl = controls.querySelector(".tv-epoch");
    var panels = document.createElement("div"); panels.className = "tv-panels";
    fig.insertBefore(panels, controls.nextSibling);
    this.curves = el("svg", { viewBox: "0 0 " + CW + " " + CH, class: "tv-svg tv-curves", role: "img",
      "aria-label": "Training and validation loss and F1 per epoch" }, panels);
    var gwrap = document.createElement("div"); gwrap.className = "tv-guesswrap"; panels.appendChild(gwrap);
    var tabs = document.createElement("div"); tabs.className = "tv-tabs"; gwrap.appendChild(tabs);
    this.guess = el("svg", { viewBox: "0 0 " + GW + " " + GH, class: "tv-svg tv-guess", role: "img",
      "aria-label": "Top guesses for one validation window" }, gwrap);
    data.examples.forEach(function (ex, i) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = ex.tag + " window"; b.dataset.i = i;
      b.addEventListener("click", function () { self.loadExample(i); });
      tabs.appendChild(b);
    });
    this.btn.addEventListener("click", function () { self.toggle(); });
    this.scrub.addEventListener("input", function () { self.pause(); self.seek(self.scrub.value / 10); });
    // hover on the curves = scrub to that epoch (when not playing)
    this.curves.addEventListener("pointermove", function (e) {
      if (self.playing) return;
      var r = self.curves.getBoundingClientRect();
      var ux = (e.clientX - r.left) / r.width * CW;
      if (ux < X0 - 10 || ux > X1 + 10) return;
      self.seek(Math.round((ux - X0) / (X1 - X0) * self.n));
    });
    this.buildCurves();
    this.loadExample(0);
    this.seek(0);
  }

  TrainViz.prototype.x = function (ep) { return X0 + (X1 - X0) * ep / this.n; };
  TrainViz.prototype.yLoss = function (v) {
    var l = Math.log(Math.max(v, 1e-6)) / Math.LN10;
    return LOSS.bot - (l - LOSS.lo) / (LOSS.hi - LOSS.lo) * (LOSS.bot - LOSS.top);
  };
  TrainViz.prototype.yAuc = function (v) {
    return AUC.bot - (Math.max(v, AUC.lo) - AUC.lo) / (AUC.hi - AUC.lo) * (AUC.bot - AUC.top);
  };

  TrainViz.prototype.buildCurves = function () {
    var svg = this.curves, self = this, d = this.d;
    // titles
    el("text", { x: 0, y: 16, class: "tv-title" }, svg, "Loss");
    el("text", { x: 44, y: 16, class: "tv-dim" }, svg, "how wrong the predictions are · lower is better · log scale");
    el("text", { x: 0, y: 196, class: "tv-title" }, svg, "F1 score");
    el("text", { x: 70, y: 196, class: "tv-dim" }, svg, "precision + recall combined · higher is better");
    // grids + y ticks
    [0.001, 0.01, 0.1, 1].forEach(function (v) {
      var y = self.yLoss(v);
      el("line", { x1: X0, x2: X1, y1: y, y2: y, class: "tv-grid" }, svg);
      el("text", { x: X0 - 6, y: y + 4, class: "tv-tick", "text-anchor": "end" }, svg, String(v));
    });
    [0, 0.2, 0.4, 0.6, 0.8, 1.0].forEach(function (v) {
      var y = self.yAuc(v);
      el("line", { x1: X0, x2: X1, y1: y, y2: y, class: "tv-grid" }, svg);
      el("text", { x: X0 - 6, y: y + 4, class: "tv-tick", "text-anchor": "end" }, svg, v.toFixed(1));
    });
    for (var e = 0; e <= this.n; e += 10) {
      el("text", { x: this.x(e), y: 356, class: "tv-tick", "text-anchor": "middle" }, svg, String(e));
    }
    el("text", { x: (X0 + X1) / 2, y: 380, class: "tv-dim", "text-anchor": "middle" }, svg,
      "epoch (one full pass over the " + d.n_train.toLocaleString("en-US") + " training clips)");
    // gap shading (train AUC above validation AUC)
    this.gap = el("polygon", { class: "tv-gap" }, svg);
    this.gapLab = el("text", { class: "tv-gaplab", "text-anchor": "end" }, svg, "gap");
    // best-so-far marker
    this.bestLine = el("line", { y1: AUC.top - 2, y2: AUC.bot, class: "tv-best" }, svg);
    this.bestDot = el("circle", { r: 5.5, class: "tv-bestdot" }, svg);
    this.bestLab = el("text", { y: this.yAuc(0.95), class: "tv-bestlab" }, svg, "");
    // series
    this.series = [
      { key: "train_loss", y: "yLoss", cls: "tv-train", name: "train", fmt: fmtLoss },
      { key: "val_loss", y: "yLoss", cls: "tv-val", name: "validation", fmt: fmtLoss },
      { key: "train_f1", y: "yAuc", cls: "tv-train", name: "train", fmt: function (v) { return v.toFixed(2); } },
      { key: "val_f1", y: "yAuc", cls: "tv-val", name: "validation", fmt: function (v) { return v.toFixed(2); } }
    ].map(function (s) {
      s.line = el("polyline", { class: "tv-line " + s.cls, fill: "none" }, svg);
      s.dot = el("circle", { r: 4.5, class: "tv-dot " + s.cls }, svg);
      s.lab = el("text", { class: "tv-lab" }, svg, "");
      return s;
    });
    // cursor
    this.cursor = el("line", { y1: LOSS.top - 6, y2: AUC.bot, class: "tv-cursor" }, svg);
  };

  TrainViz.prototype.loadExample = function (i) {
    var svg = this.guess, d = this.d, ex = d.examples[i], self = this;
    this.ex = ex;
    this.fig.querySelectorAll(".tv-tabs button").forEach(function (b) { b.setAttribute("aria-pressed", String(+b.dataset.i === i)); });
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var date = ex.date, time = ex.time;
    var when = (+date.slice(6, 8)) + " " + MONTHS[+date.slice(4, 6) - 1] + " " + date.slice(0, 4) + ", " +
      time.slice(0, 2) + ":" + time.slice(2, 4);
    el("text", { x: 0, y: 16, class: "tv-title" }, svg, "One validation window (5 s)");
    el("text", { x: 0, y: 36, class: "tv-dim" }, svg, "site " + ex.site + " · " + when + " · " +
      ex.present.length + " species really calling");
    el("text", { x: 0, y: 60, class: "tv-sub" }, svg, "The model's top " + d.top_k + " guesses out of " + d.n_classes + " species");
    el("text", { x: GW, y: 16, class: "tv-dim", "text-anchor": "end" }, svg, "bar = predicted probability");
    this.present = {};
    ex.present.forEach(function (c) { self.present[c] = true; });
    // one row per species that ever reaches the top list
    this.rows = {};
    var seen = {};
    ex.top.forEach(function (list) { list.forEach(function (c) { seen[c] = true; }); });
    Object.keys(seen).forEach(function (c) {
      var g = el("g", { class: "tv-row" + (self.present[c] ? " tv-hit" : "") }, svg);
      el("text", { x: 0, y: 14, class: "tv-name" }, g, (self.present[c] ? "✓ " : "") + d.species[c].common);
      var pct = el("text", { x: GW, y: 14, class: "tv-pct", "text-anchor": "end" }, g, "");
      el("rect", { x: 0, y: 20, width: BARW, height: 13, rx: 3, class: "tv-track" }, g);
      var bar = el("rect", { x: 0, y: 20, width: BARW, height: 13, rx: 3, class: "tv-bar" }, g);
      g.style.opacity = 0;
      self.rows[c] = { g: g, pct: pct, bar: bar };
    });
    this.missLab = el("text", { x: 0, y: ROW0 + d.top_k * ROWH + 18, class: "tv-dim" }, svg, "");
    this.missLab2 = el("text", { x: 0, y: ROW0 + d.top_k * ROWH + 36, class: "tv-dim" }, svg, "");
    this.missLab3 = el("text", { x: 0, y: ROW0 + d.top_k * ROWH + 54, class: "tv-dim" }, svg, "");
    this.lastEp = null;
    this.drawGuess(Math.floor(this.t + 1e-9));
  };

  TrainViz.prototype.drawGuess = function (ep) {
    var ex = this.ex, d = this.d, self = this;
    if (ep === this.lastEp) return;
    this.lastEp = ep;
    var top = ex.top[ep], probs = ex.top_p[ep], inTop = {};
    top.forEach(function (c, k) {
      inTop[c] = true;
      var r = self.rows[c];
      r.g.style.transform = "translate(0px," + (ROW0 + k * ROWH) + "px)";
      r.g.style.opacity = 1;
      r.bar.style.transform = "scaleX(" + Math.max(0.004, probs[k]) + ")";
      r.pct.textContent = (probs[k] * 100).toFixed(probs[k] < 0.1 ? 1 : 0) + "%";
    });
    Object.keys(this.rows).forEach(function (c) {
      if (!inTop[c]) { self.rows[c].g.style.opacity = 0; }
    });
    var missing = [];
    ex.present.forEach(function (c, j) {
      if (!inTop[c]) missing.push(d.species[c].common + " (#" + ex.present_rank[j][ep] + ")");
    });
    var nHit = ex.present.length - missing.length;
    this.missLab.textContent = nHit + " of " + ex.present.length + " real species in the top " + d.top_k +
      (missing.length ? ". Also calling, ranked lower:" : ".");
    // wrap the list of lower-ranked species over at most two lines
    var lines = [""], maxc = 58;
    missing.forEach(function (m, k) {
      var piece = m + (k < missing.length - 1 ? ", " : "");
      if (lines[lines.length - 1].length + piece.length > maxc && lines[lines.length - 1]) lines.push("");
      lines[lines.length - 1] += piece;
    });
    if (lines.length > 2) { lines = lines.slice(0, 2); lines[1] = lines[1].replace(/,?\s*$/, "") + " …"; }
    this.missLab2.textContent = lines[0];
    this.missLab3.textContent = lines[1] || "";
  };

  TrainViz.prototype.seek = function (t) {
    var d = this.d, self = this, n = this.n;
    this.t = Math.max(0, Math.min(n, t));
    var tt = this.t, e0 = Math.floor(tt + 1e-9), f = tt - e0, e1 = Math.min(n, e0 + 1);
    this.scrub.value = Math.round(tt * 10);
    this.epochEl.innerHTML = "Epoch <b>" + e0 + "</b> of " + n + (e0 === 0 ? " · untrained (random weights)" : "");
    var xc = this.x(tt);
    this.cursor.setAttribute("x1", xc); this.cursor.setAttribute("x2", xc);
    // lines up to the playhead, with the last segment growing smoothly
    var tips = {};
    this.series.forEach(function (s) {
      var arr = d[s.key], pts = [];
      for (var i = 0; i <= e0; i++) pts.push(self.x(i).toFixed(1) + "," + self[s.y](arr[i]).toFixed(1));
      var v = arr[e0];
      if (f > 0 && e1 > e0) {
        var vi = s.y === "yLoss" ? Math.exp(lerp(Math.log(arr[e0]), Math.log(arr[e1]), f)) : lerp(arr[e0], arr[e1], f);
        pts.push(xc.toFixed(1) + "," + self[s.y](vi).toFixed(1));
        v = vi;
      }
      s.line.setAttribute("points", pts.join(" "));
      var yt = self[s.y](v);
      s.dot.setAttribute("cx", xc); s.dot.setAttribute("cy", yt);
      s.lab.textContent = s.name + " " + s.fmt(arr[e0]);
      s.lab.setAttribute("x", xc + 9);
      tips[s.key] = yt;
    });
    // keep the two direct labels of each chart apart
    [["train_loss", "val_loss"], ["train_f1", "val_f1"]].forEach(function (pair) {
      var a = tips[pair[0]], b = tips[pair[1]], minGap = 17;
      var la = a + 4, lb = b + 4;
      if (Math.abs(la - lb) < minGap) {
        var mid = (la + lb) / 2, up = la <= lb ? -1 : 1;
        la = mid + up * minGap / 2; lb = mid - up * minGap / 2;
      }
      self.series.forEach(function (s) {
        if (s.key === pair[0]) s.lab.setAttribute("y", la);
        if (s.key === pair[1]) s.lab.setAttribute("y", lb);
      });
    });
    // gap between train and validation AUC
    var top = [], bot = [];
    for (var i = 0; i <= e0; i++) {
      top.push(this.x(i).toFixed(1) + "," + this.yAuc(d.train_f1[i]).toFixed(1));
      bot.unshift(this.x(i).toFixed(1) + "," + this.yAuc(d.val_f1[i]).toFixed(1));
    }
    if (f > 0 && e1 > e0) {
      top.push(xc.toFixed(1) + "," + tips.train_f1.toFixed(1));
      bot.unshift(xc.toFixed(1) + "," + tips.val_f1.toFixed(1));
    }
    this.gap.setAttribute("points", top.concat(bot).join(" "));
    var g = d.train_f1[e0] - d.val_f1[e0];
    this.gapLab.setAttribute("x", xc - 8);
    this.gapLab.setAttribute("y", (tips.train_f1 + tips.val_f1) / 2 + 5);
    this.gapLab.textContent = "gap " + g.toFixed(2);
    this.gapLab.style.opacity = (g > 0.1 && tt > 8) ? 1 : 0;
    // best validation F1 so far (epochs >= 1)
    var best = -1;
    for (var j = 1; j <= e0; j++) if (best < 0 || d.val_f1[j] > d.val_f1[best]) best = j;
    var show = best > 0;
    [this.bestLine, this.bestDot, this.bestLab].forEach(function (n2) { n2.style.opacity = show ? 1 : 0; });
    if (show) {
      var bx = this.x(best);
      this.bestLine.setAttribute("x1", bx); this.bestLine.setAttribute("x2", bx);
      this.bestDot.setAttribute("cx", bx); this.bestDot.setAttribute("cy", this.yAuc(d.val_f1[best]));
      var done = e0 >= n;
      this.bestLab.textContent = (done ? "best validation F1: epoch " : "best so far: epoch ") + best + " · " + d.val_f1[best].toFixed(2);
      this.bestLab.classList.toggle("tv-kept", done);
      var right = bx > (X0 + X1) / 2;
      this.bestLab.setAttribute("x", right ? bx - 6 : bx + 6);
      this.bestLab.setAttribute("text-anchor", right ? "end" : "start");
    }
    this.drawGuess(e0);
  };

  TrainViz.prototype.play = function () {
    var self = this;
    if (this.t >= this.n) this.seek(0);
    this.playing = true; this.btn.textContent = "❚❚"; this.btn.setAttribute("aria-label", "Pause training replay");
    var prev = null;
    function frame(now) {
      if (!self.playing) return;
      if (prev != null) self.seek(self.t + (now - prev) / 1000 * self.speed);
      prev = now;
      if (self.t >= self.n) { self.pause(); return; }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };
  TrainViz.prototype.pause = function () {
    this.playing = false;
    if (this.btn) { this.btn.textContent = "▶"; this.btn.setAttribute("aria-label", "Play training replay"); }
  };
  TrainViz.prototype.toggle = function () { if (this.playing) this.pause(); else this.play(); };

  function init() {
    document.querySelectorAll("figure.trainviz").forEach(function (fig) {
      if (fig._trainviz) return;
      var inline = document.getElementById("trainviz-data"); // offline talk build embeds the JSON
      var ready = inline ? Promise.resolve().then(function () { return JSON.parse(inline.textContent); })
        : fetch(fig.getAttribute("data-src")).then(function (r) { return r.json(); });
      ready.then(function (data) {
        fig._trainviz = new TrainViz(fig, data);
        var t = parseFloat(fig.getAttribute("data-epoch"));   // optional start epoch
        if (!isNaN(t)) fig._trainviz.seek(t);
      }).catch(function () { fig.classList.add("tv-error"); });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
