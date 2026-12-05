// Present mode for posts with `slides: true`, plus spectrogram audio players.
// Shift+F (or the "▶ Present" button) toggles present mode; #slide-N opens it (windowed) at slide N.
// Keys (present mode): → / Space / PgDn / click background next · ← / PgUp back · Home / End
//   A play/pause clip or timelapse · N notes · S speaker window · F fullscreen on/off · T light theme · P print · Esc exit
// On-screen toolbar (top right, fades when idle): ‹ › prev/next · ⛶ fullscreen · ✕ exit.
// Leaving fullscreen (e.g. the browser's own Esc) keeps presenting in the window; Esc again or ✕ exits.
(function () {
  "use strict";

  // ---------- audio clips: <figure class="clip" data-audio="..."> ----------
  var current = null;
  function setupClip(fig) {
    var spec = fig.querySelector(".spec");
    var src = fig.getAttribute("data-audio");
    if (!spec || !src) { fig.classList.add("no-audio"); return; }
    var head = document.createElement("span"); head.className = "head"; spec.appendChild(head);
    var btn = document.createElement("button"); btn.className = "play"; btn.type = "button";
    btn.setAttribute("aria-label", "Play clip"); btn.textContent = "▶"; spec.appendChild(btn);
    var audio = new Audio(); audio.preload = "metadata"; audio.src = src;
    fig._audio = audio;
    audio.addEventListener("error", function () {
      // field recordings ship only with the talk build; fall back to the image
      fig.classList.add("no-audio");
      var note = fig.getAttribute("data-missing");
      if (note) { var cap = fig.querySelector("figcaption"); if (cap) cap.insertAdjacentHTML("beforeend", " <em>" + note + "</em>"); }
    });
    function tick() {
      if (!audio.duration) return;
      head.style.left = (audio.currentTime / audio.duration * 100) + "%";
      if (!audio.paused) requestAnimationFrame(tick);
    }
    audio.addEventListener("play", function () {
      if (current && current !== audio) current.pause();
      current = audio; fig.classList.add("playing"); btn.textContent = "❚❚"; btn.setAttribute("aria-label", "Pause clip"); tick();
    });
    audio.addEventListener("pause", function () { btn.textContent = "▶"; btn.setAttribute("aria-label", "Play clip"); });
    audio.addEventListener("ended", function () { fig.classList.remove("playing"); audio.currentTime = 0; head.style.left = "0"; });
    function toggle(e) {
      if (fig.classList.contains("no-audio")) return;
      e.stopPropagation();
      if (audio.paused) audio.play(); else audio.pause();
    }
    btn.addEventListener("click", toggle);
    spec.addEventListener("click", function (e) {
      if (e.target === btn || fig.classList.contains("no-audio")) return;
      // click on the spectrogram = seek there and play
      var r = spec.getBoundingClientRect();
      var frac = (e.clientX - r.left) / r.width;
      if (audio.duration) audio.currentTime = Math.max(0, Math.min(1, frac)) * audio.duration;
      if (audio.paused) audio.play();
      tick();
    });
  }
  document.querySelectorAll("figure.clip").forEach(setupClip);

  // ---------- present mode ----------
  var prose = document.querySelector(".prose");
  if (!prose) return;
  var slides = Array.prototype.slice.call(prose.querySelectorAll(":scope > section.slide"));
  if (!slides.length) return;

  var idx = 0, step = 0, presenting = false, notesWin = null, startTime = null, idleTimer = null;
  var HELP = "← → / Space / click: move · A audio · N notes · S speaker · F full screen · T theme · P print · Esc exit";
  var ui = document.createElement("div"); ui.className = "slide-ui";
  ui.innerHTML = '<div class="slide-progress"></div><div class="slide-count"></div>' +
    '<div class="slide-toolbar" role="toolbar" aria-label="Presentation controls">' +
      '<button type="button" data-act="prev" aria-label="Previous slide" title="Previous (←)">‹</button>' +
      '<button type="button" data-act="next" aria-label="Next slide" title="Next (→)">›</button>' +
      '<button type="button" data-act="fs" aria-label="Enter full screen" title="Full screen (F)">⛶</button>' +
      '<button type="button" data-act="exit" aria-label="Exit presentation" title="Exit presentation (Esc)">✕</button>' +
    '</div>' +
    '<div class="slide-help">' + HELP + '</div>' +
    '<div class="slide-notes" hidden></div>';
  document.body.appendChild(ui);
  var bar = ui.querySelector(".slide-progress"), count = ui.querySelector(".slide-count"), notesEl = ui.querySelector(".slide-notes");
  var toolbar = ui.querySelector(".slide-toolbar"), fsBtn = toolbar.querySelector('[data-act="fs"]');

  // fullscreen helpers (standard + old WebKit)
  var root = document.documentElement;
  function fsEl() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  var fsSupported = !!(root.requestFullscreen || root.webkitRequestFullscreen);
  function requestFs() {
    try {
      var r = root.requestFullscreen ? root.requestFullscreen() : root.webkitRequestFullscreen();
      if (r && r.catch) r.catch(function () { showUi(); }); // blocked (no user gesture): leave the button visible
    } catch (err) { showUi(); }
  }
  function exitFs() {
    try {
      var r = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen && document.webkitExitFullscreen();
      if (r && r.catch) r.catch(function () {});
    } catch (err) {}
  }
  function toggleFs() { if (fsEl()) exitFs(); else requestFs(); }
  function syncFs() {
    var on = !!fsEl();
    document.body.classList.toggle("slides-fullscreen", on);
    fsBtn.setAttribute("aria-label", on ? "Exit full screen" : "Enter full screen");
    fsBtn.setAttribute("aria-pressed", on ? "true" : "false");
    fsBtn.title = on ? "Exit full screen (F)" : "Full screen (F)";
  }
  if (!fsSupported) fsBtn.hidden = true;

  // toolbar: visible on pointer activity or keyboard focus, fades after ~2 s idle
  function showUi() {
    if (!presenting) return;
    document.body.classList.remove("slides-idle");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(function () {
      if (!toolbar.contains(document.activeElement)) document.body.classList.add("slides-idle");
    }, 2200);
  }
  ["mousemove", "pointerdown", "touchstart"].forEach(function (ev) {
    document.addEventListener(ev, showUi, { passive: true });
  });
  toolbar.addEventListener("focusin", showUi);
  toolbar.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-act]"); if (!b) return;
    var act = b.getAttribute("data-act");
    if (act === "prev") prev();
    else if (act === "next") next();
    else if (act === "fs") toggleFs();
    else if (act === "exit") exit();
    // mouse clicks shouldn't leave focus on the button (Space/arrows keep driving slides)
    if (e.detail > 0 && act !== "exit") b.blur();
    showUi();
  });

  // button under the title (toggle; Shift+F does the same)
  var title = prose.querySelector(".page-title");
  var wrap = document.createElement("p"); wrap.className = "present-bar";
  wrap.innerHTML = '<button type="button" class="present-btn" aria-pressed="false">▶ Present</button><span class="present-hint">full screen, one section per slide · Shift+F · arrow keys to move · Esc to leave</span>';
  (prose.querySelector(".tags") || title || prose.firstChild).insertAdjacentElement("afterend", wrap);
  var presentBtn = wrap.querySelector("button");
  presentBtn.addEventListener("click", function () { togglePresent(); });
  function togglePresent() { if (presenting) exit(); else enter(firstVisible(), true); }
  // start from the slide nearest the top of the viewport, so the button/shortcut picks up where you're reading
  function firstVisible() {
    for (var i = 0; i < slides.length; i++) { if (slides[i].getBoundingClientRect().bottom > 80) return i; }
    return 0;
  }

  function steps(s) { return Array.prototype.slice.call(s.querySelectorAll("[data-step]")); }
  function scale() {
    var s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    document.documentElement.style.setProperty("--s", s);
  }
  function notesHtml(s) { var n = s.querySelector(".notes"); return n ? n.innerHTML : "<em>No notes.</em>"; }
  function render() {
    slides.forEach(function (s, i) { s.classList.toggle("current", i === idx); });
    var s = slides[idx];
    steps(s).forEach(function (el) { el.classList.toggle("hidden-step", +el.getAttribute("data-step") > step); });
    bar.style.width = ((idx + 1) / slides.length * 100) + "%";
    count.textContent = (idx + 1) + " / " + slides.length;
    notesEl.innerHTML = notesHtml(s);
    if (history.replaceState) history.replaceState(null, "", "#slide-" + (idx + 1));
    updateSpeaker();
  }
  function maxStep(s) { return steps(s).reduce(function (m, el) { return Math.max(m, +el.getAttribute("data-step")); }, 0); }
  function go(i, atEnd) {
    if (current) current.pause();
    idx = Math.max(0, Math.min(slides.length - 1, i));
    step = atEnd ? maxStep(slides[idx]) : 0;
    render();
  }
  function next() { if (step < maxStep(slides[idx])) { step++; render(); } else if (idx < slides.length - 1) go(idx + 1); }
  function prev() { if (step > 0) { step--; render(); } else if (idx > 0) go(idx - 1, true); }
  function enter(i, wantFs) {
    presenting = true; document.body.classList.add("presenting"); scale();
    presentBtn.setAttribute("aria-pressed", "true");
    if (!startTime) startTime = Date.now();
    // only ask for fullscreen from a user gesture; a #slide-N deep link starts windowed with the ⛶ button showing
    if (wantFs && fsSupported && !fsEl()) requestFs();
    syncFs();
    go(i || 0);
    showUi();
  }
  function exit() {
    if (!presenting) return;
    presenting = false; document.body.classList.remove("presenting", "slides-idle");
    presentBtn.setAttribute("aria-pressed", "false");
    clearTimeout(idleTimer);
    notesEl.hidden = true;
    if (current) current.pause();
    if (fsEl()) exitFs();
    if (history.replaceState) history.replaceState(null, "", location.pathname + location.search);
    slides[idx].scrollIntoView();
    presentBtn.focus({ preventScroll: true });
  }
  function playFirst() {
    var tv = slides[idx].querySelector("figure.trainviz");
    if (tv && tv._trainviz) { tv._trainviz.toggle(); return; }
    var tl = slides[idx].querySelector("figure.timelapse");
    if (tl && tl._timelapse) { tl._timelapse.toggle(); return; }
    var fig = Array.prototype.slice.call(slides[idx].querySelectorAll("figure.clip:not(.no-audio)"))
      .filter(function (f) { return !f.closest(".hidden-step"); }).pop() || slides[idx].querySelector("figure.clip:not(.no-audio)");
    // A plays the most recently revealed clip on this slide; press again to pause
    if (fig && fig._audio) { if (fig._audio.paused) fig._audio.play(); else fig._audio.pause(); }
  }

  // speaker window: current notes, next slide, timer (opener writes into it, works from file://)
  function openSpeaker() {
    notesWin = window.open("", "slide-notes", "width=760,height=560");
    if (!notesWin) return;
    notesWin.document.open();
    notesWin.document.write('<!doctype html><title>Speaker notes</title><meta charset="utf-8">' +
      '<style>body{font:20px/1.5 system-ui,sans-serif;margin:24px;background:#121311;color:#e8e6df}' +
      'h1{font-size:15px;color:#aaa69b;margin:0 0 4px;font-weight:600}h2{font-size:28px;margin:0 0 12px}' +
      '#timer{position:fixed;top:16px;right:24px;font-size:28px;font-variant-numeric:tabular-nums;color:#4fd1ae}' +
      '#next{margin-top:24px;color:#aaa69b;font-size:16px}ul{padding-left:22px}li+li{margin-top:6px}</style>' +
      '<div id="timer"></div><h1 id="pos"></h1><h2 id="ttl"></h2><div id="notes"></div><div id="next"></div>');
    notesWin.document.close();
    updateSpeaker();
  }
  function updateSpeaker() {
    if (!notesWin || notesWin.closed) return;
    var d = notesWin.document, s = slides[idx], h = s.querySelector("h2");
    d.getElementById("pos").textContent = "Slide " + (idx + 1) + " / " + slides.length + (maxStep(s) ? " · step " + step + "/" + maxStep(s) : "");
    d.getElementById("ttl").textContent = h ? h.textContent : "";
    d.getElementById("notes").innerHTML = notesHtml(s);
    var n = slides[idx + 1], nh = n && n.querySelector("h2");
    d.getElementById("next").textContent = n ? "Next: " + (nh ? nh.textContent : "") : "Last slide";
  }
  setInterval(function () {
    if (!notesWin || notesWin.closed || !startTime) return;
    var t = Math.floor((Date.now() - startTime) / 1000);
    notesWin.document.getElementById("timer").textContent = Math.floor(t / 60) + ":" + ("0" + t % 60).slice(-2);
  }, 500);

  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target, tag = t && t.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (t && t.isContentEditable)) return;
    var k = e.key;
    if (k === "F" && e.shiftKey) { e.preventDefault(); togglePresent(); return; }
    if (!presenting) return;
    // a focused button (toolbar, clip ▶, timelapse) keeps its own Space/Enter
    if ((k === " " || k === "Enter") && tag === "BUTTON") return;
    if (k === "ArrowRight" || k === "PageDown" || k === " " || k === "ArrowDown") { e.preventDefault(); next(); }
    else if (k === "ArrowLeft" || k === "PageUp" || k === "ArrowUp") { e.preventDefault(); prev(); }
    else if (k === "Home") go(0);
    else if (k === "End") go(slides.length - 1);
    // in fullscreen the browser usually eats Esc to leave fullscreen (we stay presenting, windowed);
    // when it does reach us, Esc leaves the presentation
    else if (k === "Escape") exit();
    else if (k === "a" || k === "A") playFirst();
    else if (k === "n" || k === "N") notesEl.hidden = !notesEl.hidden;
    else if (k === "s" || k === "S") openSpeaker();
    else if (k === "t" || k === "T") {
      if (root.getAttribute("data-theme") === "light") root.removeAttribute("data-theme"); else root.setAttribute("data-theme", "light");
    }
    else if (k === "f") { if (fsSupported) toggleFs(); }
    else if (k === "p" || k === "P") printSlides();
  });

  // click empty slide background (or the letterbox around it) = next
  document.addEventListener("click", function (e) {
    if (!presenting || e.button !== 0 || e.defaultPrevented) return;
    if (e.target.closest("a, button, input, select, textarea, label, summary, audio, video, [contenteditable], [role=button], [role=slider], " +
      ".clip, .timelapse, .trainviz, [data-noadvance], .slide-toolbar, .slide-notes")) return;
    var sel = window.getSelection && window.getSelection();
    if (sel && !sel.isCollapsed) return; // selecting text, not advancing
    next();
  });

  window.addEventListener("resize", scale);
  function onFsChange() { scale(); syncFs(); showUi(); }
  document.addEventListener("fullscreenchange", onFsChange);
  document.addEventListener("webkitfullscreenchange", onFsChange);

  function printSlides() {
    var was = presenting;
    if (was) document.body.classList.remove("presenting");
    document.body.classList.add("print-slides");
    steps(document).forEach(function (el) { el.classList.remove("hidden-step"); });
    // keep the slide layout until the browser says printing is done
    // (Safari and some print dialogs return from window.print() before the PDF is made)
    window.addEventListener("afterprint", function restore() {
      window.removeEventListener("afterprint", restore);
      document.body.classList.remove("print-slides");
      if (was) { document.body.classList.add("presenting"); render(); }
    });
    setTimeout(function () { window.print(); }, 100);
  }

  var m = location.hash.match(/^#slide-(\d+)$/);
  if (m) enter(+m[1] - 1, false);
  if (/[?&]print\b/.test(location.search)) printSlides();
})();
