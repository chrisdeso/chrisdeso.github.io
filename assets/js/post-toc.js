(function () {
  var article = document.querySelector(".talk") || document.querySelector("article.prose");
  if (!article) return;

  var headings = Array.prototype.slice.call(article.querySelectorAll(
    ".slide:not(.title-slide) > h2, .post-section > h2, .appendix > h2"
  ));
  if (headings.length < 5) return;

  var usedIds = new Set(Array.prototype.map.call(article.querySelectorAll("[id]"), function (el) {
    return el.id;
  }));
  var toc = document.createElement("nav");
  toc.className = "post-toc";
  toc.setAttribute("aria-label", "Article sections");
  toc.setAttribute("data-only", "post");

  var details = document.createElement("details");
  var summary = document.createElement("summary");
  summary.textContent = "On this page";
  details.appendChild(summary);

  var list = document.createElement("ol");
  headings.forEach(function (heading) {
    var target = heading.id || (heading.parentElement && heading.parentElement.id);
    if (!target) {
      var base = heading.textContent.trim().toLowerCase()
        .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "section";
      target = base;
      var suffix = 2;
      while (usedIds.has(target)) {
        target = base + "-" + suffix;
        suffix += 1;
      }
      heading.id = target;
      usedIds.add(target);
    }

    var item = document.createElement("li");
    var link = document.createElement("a");
    link.href = "#" + target;
    link.textContent = heading.textContent.trim();
    item.appendChild(link);
    list.appendChild(item);
  });

  details.appendChild(list);
  toc.appendChild(details);
  var firstSection = headings[0].closest(".slide, .post-section, .appendix");
  if (firstSection) article.insertBefore(toc, firstSection);
})();
