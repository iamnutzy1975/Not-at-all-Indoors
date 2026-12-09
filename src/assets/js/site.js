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

// ---- Analytics (Google Analytics 4) ---------------------------------------
// naiTrack(name, params, done) sends a GA4 event when the tag is on the page,
// and is safe to call when it isn't (ad blockers, previews, local builds).
// "done" runs once the hit is sent, or after 1.5 s, so a redirect never waits long.
// Never put names, emails or phone numbers in event parameters.
window.naiTrack = function (name, params, done) {
  params = params || {};
  var finished = false;
  var finish = function () { if (!finished && done) { finished = true; done(); } };
  if (typeof window.gtag !== "function") { finish(); return; }
  if (done) { params.event_callback = finish; params.event_timeout = 1500; setTimeout(finish, 1600); }
  window.gtag("event", name, params);
};

// Clicks: calls, emails, WhatsApp, booking buttons, menu links, slot picks,
// location filters and photos. Outbound links and scrolling are measured by
// GA4's enhanced measurement.
(function () {
  function areaOf(node) {
    if (node.closest(".linkbio")) return "links_page";
    if (node.closest(".site-header")) return "header";
    if (node.closest(".site-footer")) return "footer";
    if (node.closest(".hero, .page-hero")) return "hero";
    if (node.closest(".cta, .cta-band")) return "cta_band";
    if (node.closest("aside")) return "sidebar";
    if (node.closest(".card")) return "card";
    return "content";
  }
  function textOf(node) {
    var heading = node.querySelector("h2, h3");
    return (node.getAttribute("aria-label") || (heading && heading.textContent) || node.textContent || "").replace(/\s+/g, " ").trim().slice(0, 100);
  }
  // A click that leaves the page can unload it before gtag sends the hit, so
  // plain same-tab links wait for the hit (at most 1.6 s) and then navigate.
  function trackLink(e, a, name, params) {
    var leaves = a.tagName === "A" && a.href && !e.defaultPrevented && e.button === 0 &&
      !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) &&
      (!a.target || a.target === "_self") && !a.hasAttribute("download") &&
      a.origin === location.origin && typeof window.gtag === "function";
    if (!leaves) return naiTrack(name, params);
    var url = a.href;
    var here = location.href.split("#")[0];
    if (url.split("#")[0] === here) return naiTrack(name, params);
    e.preventDefault();
    naiTrack(name, params, function () { location.href = url; });
  }

  document.addEventListener("click", function (e) {
    var a = e.target.closest("a, button");
    if (!a) return;
    var href = a.getAttribute("href") || "";
    var area = areaOf(a);

    if (/^tel:/i.test(href)) return naiTrack("contact_click", { method: "phone", link_area: area });
    if (/^mailto:/i.test(href)) return naiTrack("contact_click", { method: "email", link_area: area });
    if (/wa\.me|whatsapp/i.test(href)) return naiTrack("contact_click", { method: "whatsapp", link_area: area });

    if (a.classList.contains("slot-btn") && href) {
      var q = new URL(href, location.href).searchParams;
      return trackLink(e, a, "select_slot", { location: q.get("location"), slot: q.get("slot"), slot_date: q.get("date") });
    }
    if (a.matches("button[data-filter]")) {
      return naiTrack("filter_location", { location: a.dataset.filter, page_type: location.pathname.split("/")[1] || "home" });
    }
    if (a.classList.contains("photo-link")) return naiTrack("view_photo", { photo: href.split("/").pop() });

    var isBook = /^\/book\/?(\?|$)/.test(href);
    if (a.matches(".btn, .link-arrow, .site-nav a, .card, .linkbio a") || isBook) {
      var dest = new URL(href || location.href, location.href);
      trackLink(e, a, isBook ? "book_click" : "cta_click", {
        link_text: textOf(a).slice(0, 60),
        link_url: dest.pathname + dest.search,
        link_area: area,
        location: dest.searchParams.get("location") || undefined,
      });
    }
  });
})();
