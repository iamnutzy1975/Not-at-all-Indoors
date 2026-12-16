// Availability calendar (/availability/) and booking form (/book/).
// Data comes from /api/availability (Google Calendar aware). If that's not
// reachable, the season schedule embedded in the page is used and every slot
// shows as "ask" so nobody is told a slot is free when we don't know.
(function () {
  var dataEl = document.getElementById("booking-data");
  if (!dataEl) return;
  var DATA = JSON.parse(dataEl.textContent);
  var LOCS = {};
  DATA.locations.forEach(function (l) { LOCS[l.id] = l; });
  var SLOTS = DATA.booking.slots;
  var params = new URLSearchParams(location.search);

  // ---------- helpers ----------
  function fmt(date, opts) {
    return new Date(date + "T12:00:00Z").toLocaleDateString("en-CA", Object.assign({ timeZone: "UTC" }, opts));
  }
  function addDays(date, n) {
    return new Date(Date.parse(date + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  }
  function todayIso() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function el(tag, attrs, children) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") e.textContent = attrs[k];
      else if (k === "html") e.innerHTML = attrs[k];
      else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) e.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  // GA4 events through site.js's helper; does nothing if analytics isn't loaded
  function track(name, params, done) {
    if (typeof window.naiTrack === "function") window.naiTrack(name, params, done);
    else if (done) done();
  }

  function price(hours, guests) {
    var b = DATA.booking;
    return b.hourlyRate * Math.max(hours, b.minimumHours) + b.extraGuest * (guests - 1);
  }
  var STATUS_LABEL = { open: "Open", booked: "Booked", unknown: "Ask", past: "Past" };

  // One entry per season: { id, start, end } in "MM-DD"
  var SEASONS = [];
  DATA.locations.forEach(function (l) { (l.seasons || []).forEach(function (s) { SEASONS.push({ id: l.id, start: s.start, end: s.end }); }); });

  function seasonRange() {
    var y = DATA.booking.seasonYear;
    var starts = SEASONS.map(function (s) { return y + "-" + s.start; }).sort();
    var ends = SEASONS.map(function (s) { return y + "-" + s.end; }).sort();
    return { from: starts[0], to: ends[ends.length - 1] };
  }

  function fallbackDays() {
    var r = seasonRange(), y = DATA.booking.seasonYear, today = todayIso(), days = [];
    for (var d = r.from; d <= r.to; d = addDays(d, 1)) {
      var loc = SEASONS.find(function (s) { return d >= y + "-" + s.start && d <= y + "-" + s.end; });
      var slots = {};
      if (loc) SLOTS.forEach(function (s) { slots[s.id] = d <= today ? "past" : "unknown"; });
      days.push({ date: d, location: loc ? loc.id : null, slots: slots });
    }
    return { live: false, fallback: true, days: days };
  }

  function load() {
    var r = seasonRange();
    return fetch("/api/availability?from=" + r.from + "&to=" + r.to, { headers: { Accept: "application/json" } })
      .then(function (res) {
        if (!res.ok || !(res.headers.get("content-type") || "").includes("json")) throw new Error("no api");
        return res.json();
      })
      .catch(function () { return fallbackDays(); });
  }

  function statusNote(data) {
    if (data.live) return "Live from my calendar. Updated every few minutes.";
    if (data.error || data.fallback) return "Live availability is temporarily unavailable. Pick a date and slot and I'll confirm it personally.";
    return "Showing my season schedule. Send a request for any open slot and I'll confirm it personally.";
  }

  // ---------- availability calendar ----------
  function initCalendar(root, data) {
    var filter = LOCS[params.get("location")] ? params.get("location") : "all";
    var byDate = {};
    data.days.forEach(function (d) { byDate[d.date] = d; });
    var months = [];
    data.days.forEach(function (d) { var m = d.date.slice(0, 7); if (months.indexOf(m) < 0) months.push(m); });
    var monthIdx = 0;
    var selected = null;

    var note = root.querySelector(".avail-status");
    note.textContent = statusNote(data);
    note.classList.toggle("is-live", !!data.live);

    var filterBar = root.querySelector(".loc-filter");
    var monthTitle = root.querySelector(".cal-month");
    var grid = root.querySelector(".cal-grid");
    var panel = root.querySelector(".day-panel");

    function inFilter(d) { return filter === "all" || d.location === filter; }
    function hasOpen(d) { return d && d.location && inFilter(d) && SLOTS.some(function (s) { return d.slots[s.id] === "open" || d.slots[s.id] === "unknown"; }); }

    function firstUsefulMonth() {
      for (var i = 0; i < months.length; i++) {
        if (data.days.some(function (d) { return d.date.slice(0, 7) === months[i] && hasOpen(d); })) return i;
      }
      return 0;
    }

    function syncFilterButtons() {
      filterBar.querySelectorAll("button").forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.dataset.filter === filter));
      });
    }

    function render() {
      var m = months[monthIdx];
      monthTitle.textContent = fmt(m + "-01", { month: "long", year: "numeric" });
      root.querySelector(".cal-prev").disabled = monthIdx === 0;
      root.querySelector(".cal-next").disabled = monthIdx === months.length - 1;

      grid.innerHTML = "";
      ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach(function (w) {
        grid.appendChild(el("div", { class: "cal-head", "aria-hidden": "true", text: w }));
      });
      var first = m + "-01";
      var offset = new Date(first + "T12:00:00Z").getUTCDay();
      for (var i = 0; i < offset; i++) grid.appendChild(el("div", { class: "cal-cell is-empty" }));
      for (var d = first; d.slice(0, 7) === m; d = addDays(d, 1)) {
        var day = byDate[d] || { date: d, location: null, slots: {} };
        var dots = SLOTS.map(function (s) {
          var st = day.slots[s.id];
          return st ? el("span", { class: "dot st-" + st, title: s.label + ": " + STATUS_LABEL[st] }) : null;
        });
        var label = fmt(d, { weekday: "long", month: "long", day: "numeric" }) +
          (day.location ? ", " + LOCS[day.location].name : ", no trips");
        var cell = el("button", {
          type: "button",
          class: "cal-cell" + (day.location ? "" : " is-off") + (day.location && !inFilter(day) ? " is-other" : "") + (hasOpen(day) ? " has-open" : "") + (selected === d ? " is-selected" : ""),
          "data-loc": day.location,
          "data-date": d,
          "aria-label": label,
          "aria-pressed": selected === d ? "true" : "false",
        }, [
          el("span", { class: "cal-num", text: String(Number(d.slice(8))) }),
          day.location ? el("span", { class: "cal-dots" }, dots) : null,
        ]);
        grid.appendChild(cell);
      }
      renderPanel();
    }

    function renderPanel() {
      panel.innerHTML = "";
      if (!selected) {
        panel.appendChild(el("p", { class: "day-panel-hint", text: "Select a day to see its time slots." }));
        return;
      }
      var day = byDate[selected];
      var title = fmt(selected, { weekday: "long", month: "long", day: "numeric" });
      if (!day || !day.location) {
        panel.appendChild(el("h3", { text: title }));
        panel.appendChild(el("p", { text: "No trips this day: I'm travelling between locations or the season is closed." }));
        return;
      }
      var loc = LOCS[day.location];
      panel.setAttribute("data-loc", loc.id);
      panel.appendChild(el("h3", {}, [el("span", { class: "loc-dot", "aria-hidden": "true" }), document.createTextNode(title + " · " + loc.name + ", " + loc.regionCode)]));
      if (!inFilter(day)) {
        panel.appendChild(el("p", { class: "day-panel-other", text: "Gord is in " + loc.name + " this day." }));
      }
      var list = el("ul", { class: "slot-list" });
      SLOTS.forEach(function (s) {
        var st = day.slots[s.id];
        var item;
        if (st === "open" || st === "unknown") {
          item = el("a", { class: "slot-btn st-" + st, href: "/book/?location=" + loc.id + "&date=" + selected + "&slot=" + s.id }, [
            el("strong", { text: s.label }), el("span", { text: s.display }), el("em", { text: st === "open" ? "Open · Request" : "Ask about it" }),
          ]);
        } else {
          item = el("span", { class: "slot-btn st-" + st, "aria-disabled": "true" }, [
            el("strong", { text: s.label }), el("span", { text: s.display }), el("em", { text: STATUS_LABEL[st] }),
          ]);
        }
        list.appendChild(el("li", {}, [item]));
      });
      panel.appendChild(list);
      panel.appendChild(el("p", { class: "fine-print", text: "Full days use the morning and afternoon slots together." }));
    }

    filterBar.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-filter]");
      if (!b) return;
      filter = b.dataset.filter;
      var url = new URL(location.href);
      if (filter === "all") url.searchParams.delete("location"); else url.searchParams.set("location", filter);
      history.replaceState(null, "", url);
      syncFilterButtons();
      monthIdx = firstUsefulMonth();
      selected = null;
      render();
    });
    root.querySelector(".cal-prev").addEventListener("click", function () { monthIdx--; render(); });
    root.querySelector(".cal-next").addEventListener("click", function () { monthIdx++; render(); });
    grid.addEventListener("click", function (e) {
      var c = e.target.closest(".cal-cell[data-date]");
      if (!c) return;
      selected = c.dataset.date;
      render();
      if (window.matchMedia("(max-width: 860px)").matches) panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });

    syncFilterButtons();
    monthIdx = firstUsefulMonth();
    render();
    root.classList.add("is-ready");
  }

  // ---------- booking form ----------
  function initBooking(form, data) {
    var byDate = {};
    data.days.forEach(function (d) { byDate[d.date] = d; });
    var f = form.elements;
    var out = {
      price: form.querySelector(".price-total"),
      breakdown: form.querySelector(".price-breakdown"),
      note: form.querySelector(".avail-status"),
    };
    out.note.textContent = statusNote(data);
    out.note.classList.toggle("is-live", !!data.live);

    function trip() { return DATA.trips.find(function (t) { return t.id === f.trip.value; }); }
    function duration() {
      var id = (form.querySelector("input[name=duration]:checked") || {}).value;
      return DATA.booking.durations.find(function (d) { return d.id === id; }) || DATA.booking.durations[0];
    }
    function slotsFor(day) {
      // Which slot choices are possible on this day for the chosen trip + duration
      var t = trip(), dur = duration(), choices = [];
      if (!day || !day.location) return choices;
      function ok(id) { return day.slots[id] === "open" || day.slots[id] === "unknown"; }
      if (dur.uses) {
        if (dur.uses.every(ok)) choices.push({ id: dur.uses.join("+"), label: dur.uses.map(function (u) { return SLOTS.find(function (s) { return s.id === u; }).label; }).join(" + ") + " (7 am – 4 pm)", ask: dur.uses.some(function (u) { return day.slots[u] === "unknown"; }) });
      } else {
        SLOTS.forEach(function (s) {
          if (t.onlySlots && t.onlySlots.indexOf(s.id) < 0) return;
          if (ok(s.id)) choices.push({ id: s.id, label: s.label + " (" + s.display + ")", ask: day.slots[s.id] === "unknown" });
        });
      }
      return choices;
    }

    function fillTrips() {
      var loc = f.location.value, keep = f.trip.value;
      f.trip.innerHTML = "";
      DATA.trips.filter(function (t) { return t.locations.indexOf(loc) >= 0; }).forEach(function (t) {
        f.trip.appendChild(el("option", { value: t.id, text: t.name }));
      });
      if ([].some.call(f.trip.options, function (o) { return o.value === keep; })) f.trip.value = keep;
    }
    function fillDurations() {
      var t = trip();
      form.querySelectorAll("input[name=duration]").forEach(function (r) {
        var allowed = t.durations.indexOf(r.value) >= 0;
        r.disabled = !allowed;
        r.closest("label").hidden = !allowed;
      });
      var checked = form.querySelector("input[name=duration]:checked");
      if (!checked || checked.disabled) {
        var firstOk = form.querySelector("input[name=duration]:not([disabled])");
        if (firstOk) firstOk.checked = true;
      }
    }
    function fillGuests() {
      var t = trip(), keep = Number(f.guests.value) || 2;
      f.guests.innerHTML = "";
      for (var g = 1; g <= t.maxGuests; g++) f.guests.appendChild(el("option", { value: g, text: g + (g === 1 ? " guest" : " guests") }));
      f.guests.value = Math.min(keep, t.maxGuests);
    }
    function fillDates() {
      var loc = f.location.value, keep = f.date.value;
      f.date.innerHTML = "";
      var count = 0;
      data.days.forEach(function (d) {
        if (d.location !== loc) return;
        var choices = slotsFor(d);
        if (!choices.length) return;
        count++;
        f.date.appendChild(el("option", { value: d.date, text: fmt(d.date, { weekday: "short", month: "short", day: "numeric" }) + (choices.length < SLOTS.length && !duration().uses ? "  (" + choices.length + " slot" + (choices.length > 1 ? "s" : "") + " left)" : "") }));
      });
      if (!count) f.date.appendChild(el("option", { value: "", text: "No open dates for this trip. Contact me." }));
      if ([].some.call(f.date.options, function (o) { return o.value === keep; })) f.date.value = keep;
    }
    function fillSlots() {
      var keep = f.slot.value;
      f.slot.innerHTML = "";
      slotsFor(byDate[f.date.value]).forEach(function (c) {
        f.slot.appendChild(el("option", { value: c.id, text: c.label + (c.ask ? " (to be confirmed)" : "") }));
      });
      if ([].some.call(f.slot.options, function (o) { return o.value === keep; })) f.slot.value = keep;
    }
    function updatePrice() {
      var dur = duration(), g = Number(f.guests.value) || 1;
      out.price.textContent = "$" + price(dur.hours, g) + " " + DATA.booking.currency;
      out.breakdown.textContent = dur.hours + " hrs × $" + DATA.booking.hourlyRate + (g > 1 ? " + " + (g - 1) + " extra guest" + (g > 2 ? "s" : "") + " × $" + DATA.booking.extraGuest : "");
      var loc = LOCS[f.location.value];
      form.setAttribute("data-loc", loc.id);
    }
    function refresh(from) {
      if (from === "location") fillTrips();
      if (from === "location" || from === "trip") { fillDurations(); fillGuests(); }
      if (from !== "date" && from !== "slot" && from !== "guests") fillDates();
      if (from !== "slot" && from !== "guests") fillSlots();
      updatePrice();
    }

    // Prefill from the URL (?location=&trip=&date=&slot=)
    var startLoc = params.get("location");
    if (!LOCS[startLoc]) {
      var t0 = DATA.trips.find(function (t) { return t.id === params.get("trip"); });
      startLoc = t0 ? t0.locations[0] : DATA.locations[0].id;
    }
    form.querySelector("input[name=location][value=" + startLoc + "]").checked = true;
    fillTrips();
    if (params.get("trip")) f.trip.value = params.get("trip");
    fillDurations(); fillGuests();
    if (params.get("slot") && params.get("slot") !== "morning" && params.get("slot") !== "afternoon") {
      var half = form.querySelector("input[name=duration][value=half]");
      if (half && !half.disabled) half.checked = true;
    }
    fillDates();
    if (params.get("date")) f.date.value = params.get("date");
    fillSlots();
    if (params.get("slot")) f.slot.value = params.get("slot");
    updatePrice();

    form.addEventListener("change", function (e) {
      var n = e.target.name;
      refresh(n === "duration" ? "trip" : n);
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!f.date.value || !f.slot.value) { f.date.focus(); return; }
      if (!form.reportValidity()) return;
      var loc = LOCS[f.location.value], t = trip(), dur = duration(), g = Number(f.guests.value);
      var dateText = fmt(f.date.value, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
      var slotText = f.slot.options[f.slot.selectedIndex].text;
      var lines = [
        "Trip request",
        "",
        "Location: " + loc.name + ", " + loc.regionCode,
        "Trip: " + t.name + " (" + dur.label + ", " + dur.hours + " hrs)",
        "Date: " + dateText,
        "Time: " + slotText,
        "Guests: " + g,
        "Quoted price: $" + price(dur.hours, g) + " " + DATA.booking.currency,
        "",
        "Name: " + f.name.value,
        "Email: " + f.email.value,
        f.phone.value ? "Phone: " + f.phone.value : null,
        f.experience.value ? "Experience: " + f.experience.value : null,
        f.message.value ? "\n" + f.message.value : null,
      ].filter(function (l) { return l !== null; });
      var subject = "Trip request: " + t.name + ", " + loc.name + ", " + fmt(f.date.value, { month: "short", day: "numeric" }) + " " + slotText.split(" (")[0];
      if (f.gift.checked) { lines.unshift("GIFT REQUEST" + (f.giftFor.value ? " for " + f.giftFor.value : "")); subject = "Gift request: " + subject.slice(14); }
      function openMail() {
        window.location.href = "mailto:" + form.dataset.to + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(lines.join("\n"));
        form.querySelector(".form-sent").hidden = false;
      }

      var payload = {};
      ["location", "trip", "date", "slot", "guests", "name", "email", "phone", "experience", "message", "source", "giftFor", "website"].forEach(function (k) {
        if (f[k]) payload[k] = f[k].value;
      });
      payload.duration = dur.id;
      payload.gift = f.gift.checked ? "yes" : "";
      payload.elapsed = Date.now() - opened;
      try {
        var utm = JSON.parse(sessionStorage.getItem("utm") || "{}");
        Object.keys(utm).forEach(function (k) { payload[k] = utm[k]; });
      } catch (err) { /* storage blocked */ }

      // Analytics: trip details only, never the visitor's name, email or phone
      var ev = {
        location: loc.id,
        trip: t.id,
        trip_length: dur.id,
        guests: g,
        gift: f.gift.checked ? "yes" : "no",
        lead_source: f.source && f.source.value ? f.source.value : "(not set)",
        value: price(dur.hours, g),
        currency: DATA.booking.currency,
      };
      track("booking_submit", ev);

      var btn = form.querySelector("button[type=submit]");
      var errBox = form.querySelector(".form-error");
      errBox.hidden = true;
      btn.disabled = true;
      fetch(form.action, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) })
        .then(function (r) { return r.json().catch(function () { return { ok: false, fallback: true }; }).then(function (j) { j.status = r.status; return j; }); })
        .then(function (j) {
          if (j.ok) {
            var go = function () { window.location.href = "/book/thanks/?location=" + encodeURIComponent(loc.id) + (f.gift.checked ? "&gift=1" : ""); };
            track("generate_lead", Object.assign({ lead_method: "form" }, ev), go);
            return;
          }
          btn.disabled = false;
          if (j.fallback) { track("booking_email_fallback", ev); openMail(); return; }
          track("booking_error", { location: loc.id, error_message: (j.error || "unknown").slice(0, 100) });
          errBox.textContent = j.error || "Something went wrong. Please check the form.";
          errBox.hidden = false;
          errBox.scrollIntoView({ behavior: "smooth", block: "center" });
        })
        .catch(function () { btn.disabled = false; track("booking_email_fallback", ev); openMail(); });
    });

    var opened = Date.now();
    // First touch of the form counts as a booking start (once per page view)
    var started = false;
    form.addEventListener("input", function () {
      if (started) return;
      started = true;
      track("booking_start", { location: f.location.value || "(not set)" });
    });
    var giftFor = form.querySelector(".gift-for");
    f.gift.addEventListener("change", function () { giftFor.hidden = !f.gift.checked; });

    form.classList.add("is-ready");
  }

  var cal = document.getElementById("availability");
  var form = document.getElementById("booking-form");
  if (!cal && !form) return;
  load().then(function (data) {
    if (cal) initCalendar(cal, data);
    if (form) initBooking(form, data);
  });
})();
