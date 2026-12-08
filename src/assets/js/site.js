// Mobile navigation toggle
(function () {
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("site-nav");
  if (!toggle || !nav) return;
  toggle.addEventListener("click", function () {
    var open = toggle.getAttribute("aria-expanded") === "true";
    toggle.setAttribute("aria-expanded", String(!open));
    document.body.classList.toggle("nav-open", !open);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && document.body.classList.contains("nav-open")) {
      toggle.setAttribute("aria-expanded", "false");
      document.body.classList.remove("nav-open");
      toggle.focus();
    }
  });
})();

// Solid header once the page scrolls past the top (home page hero)
(function () {
  var header = document.querySelector(".site-header");
  if (!header) return;
  var onScroll = function () { header.classList.toggle("scrolled", window.scrollY > 40); };
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
})();

// Location filters on the reports and gallery pages.
// Buttons carry data-filter; items carry data-loc. ?location= preselects.
(function () {
  document.querySelectorAll(".loc-filter[data-filter-target]").forEach(function (bar) {
    var target = document.querySelector(bar.dataset.filterTarget);
    if (!target) return;
    var empty = bar.parentNode.querySelector(".filter-empty");
    function apply(filter) {
      var shown = 0;
      [].forEach.call(target.children, function (item) {
        var show = filter === "all" || item.dataset.loc === filter;
        item.hidden = !show;
        if (show) shown++;
      });
      bar.querySelectorAll("button").forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.dataset.filter === filter));
      });
      if (empty) empty.hidden = shown > 0;
    }
    bar.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-filter]");
      if (!b) return;
      apply(b.dataset.filter);
      var url = new URL(location.href);
      if (b.dataset.filter === "all") url.searchParams.delete("location"); else url.searchParams.set("location", b.dataset.filter);
      history.replaceState(null, "", url);
    });
    var start = new URLSearchParams(location.search).get("location");
    if (start && bar.querySelector('button[data-filter="' + start + '"]')) apply(start);
  });
})();

// Photo lightbox
(function () {
  var box = document.querySelector("dialog.lightbox");
  if (!box || typeof box.showModal !== "function") return;
  var img = box.querySelector("img");
  var cap = box.querySelector(".lightbox-caption");
  document.addEventListener("click", function (e) {
    var link = e.target.closest("a.photo-link");
    if (!link) return;
    e.preventDefault();
    var thumb = link.querySelector("img");
    img.src = link.href;
    img.alt = thumb ? thumb.alt : "";
    cap.textContent = link.dataset.caption || "";
    box.showModal();
  });
  box.addEventListener("click", function (e) {
    if (e.target === box || e.target.closest(".lightbox-close")) box.close();
  });
})();

// "Now in X" / "Next: X from date" under the season timeline
(function () {
  var out = document.getElementById("season-now");
  var blocks = document.querySelectorAll(".timeline-block[data-start]");
  if (!out || !blocks.length) return;
  var d = new Date();
  var today = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  var now = null, next = null;
  blocks.forEach(function (b) {
    if (today >= b.dataset.start && today <= b.dataset.end) now = b;
    else if (today < b.dataset.start && !next) next = b;
  });
  if (now) {
    now.classList.add("is-now");
    out.textContent = "Now fishing: " + now.querySelector("strong").textContent + ", until " + now.dataset.endText + ".";
  } else if (next) {
    out.textContent = "Next up: " + next.querySelector("strong").textContent + " from " + next.dataset.startText + ".";
  } else {
    return;
  }
  out.hidden = false;
})();

// Remember ad campaign tags (utm_*) for this visit, so a booking request can
// say which ad brought the visitor.
(function () {
  try {
    var q = new URLSearchParams(location.search), utm = {}, any = false;
    ["utm_source", "utm_medium", "utm_campaign"].forEach(function (k) {
      if (q.get(k)) { utm[k] = q.get(k).slice(0, 100); any = true; }
    });
    if (any) sessionStorage.setItem("utm", JSON.stringify(utm));
  } catch (e) { /* storage blocked */ }
})();
