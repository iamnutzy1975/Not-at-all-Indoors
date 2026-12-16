// POST /api/book
//
// Receives a trip request from the booking form, checks it against the site's
// own data (location, trip, length, season dates, guest limit) and recomputes
// the price server-side, then emails it to Gord through the "booking-mailer"
// Worker.
//
// Cloudflare Pages settings:
//   MAILER               Service binding to the "booking-mailer" Worker
//                        (source and setup notes: workers/booking-mailer/)
//   GOOGLE_CALENDAR_IDS  Variable; the first ID is the Bookings calendar that
//                        the email's "add to calendar" link files the trip in
// Without it the endpoint answers 503 and the form falls back to opening the
// visitor's email app, so a request is never lost.

import locations from "../../src/_data/locations.json";
import booking from "../../src/_data/booking.json";
import trips from "../../src/_data/trips.json";
import site from "../../src/_data/site.json";

const MAX = { name: 100, email: 200, phone: 40, experience: 40, message: 3000, source: 60, giftFor: 100, utm: 100 };
const SOURCES = ["Google search", "Google Maps", "Instagram", "Facebook", "TikTok", "YouTube", "Friend or family", "Returning guest", "FishingBooker or Guidesly", "Tourism site or article", "Other"];

export async function onRequestPost({ request, env }) {
  let body;
  try {
    const type = request.headers.get("content-type") || "";
    body = type.includes("application/json") ? await request.json() : Object.fromEntries(await request.formData());
  } catch {
    return json({ ok: false, error: "Could not read the request." }, 400);
  }

  // Spam traps: a hidden field people never fill, and a minimum time on the page.
  if (str(body.website)) return json({ ok: true }); // pretend success to bots
  const elapsed = Number(body.elapsed) || 0;
  if (elapsed > 0 && elapsed < 3000) return json({ ok: true });

  const err = (msg) => json({ ok: false, error: msg }, 422);

  const loc = locations.find((l) => l.id === str(body.location));
  if (!loc) return err("Please choose a location.");
  const trip = trips.find((t) => t.id === str(body.trip) && t.locations.includes(loc.id));
  if (!trip) return err("That trip isn't offered in " + loc.name + ".");
  const dur = booking.durations.find((d) => d.id === str(body.duration) && trip.durations.includes(d.id));
  if (!dur) return err("Please choose a trip length.");
  // A full day sends "morning+afternoon"; a half day sends one slot id.
  const slotIds = dur.uses ? dur.uses : [str(body.slot)];
  if (dur.uses && str(body.slot) !== dur.uses.join("+")) return err("Please choose a time.");
  const slot = booking.slots.find((s) => s.id === slotIds[0]);
  const lastSlot = booking.slots.find((s) => s.id === slotIds[slotIds.length - 1]);
  if (!slot) return err("Please choose a time.");
  if (trip.onlySlots && !trip.onlySlots.includes(slot.id)) return err("That time isn't available for this trip.");

  const date = str(body.date);
  const year = booking.seasonYear;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(loc.seasons || []).some((s) => date >= `${year}-${s.start}` && date <= `${year}-${s.end}`)) {
    return err(`Please pick a date in the ${loc.name} season.`);
  }

  const guests = Math.trunc(Number(body.guests));
  if (!(guests >= 1 && guests <= trip.maxGuests)) return err(`This trip takes 1 to ${trip.maxGuests} guests.`);

  const name = clip(body.name, MAX.name);
  const email = clip(body.email, MAX.email);
  if (!name) return err("Please enter your name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err("Please enter a valid email address.");
  const phone = clip(body.phone, MAX.phone);
  const experience = clip(body.experience, MAX.experience);
  const message = clip(body.message, MAX.message);
  const source = SOURCES.includes(str(body.source)) ? str(body.source) : "";
  const gift = str(body.gift) === "yes" || body.gift === true;
  const giftFor = gift ? clip(body.giftFor, MAX.giftFor) : "";
  const utm = ["utm_source", "utm_medium", "utm_campaign"].map((k) => clip(body[k], MAX.utm)).filter(Boolean).join(" / ");

  const hours = Math.max(dur.hours, booking.minimumHours);
  const price = booking.hourlyRate * hours + booking.extraGuest * (guests - 1);
  const when = new Date(`${date}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  const slotText = dur.slots === 2 ? "Full day (" + dur.uses.map((id) => booking.slots.find((s) => s.id === id).display).join(" + ") + ")" : `${slot.label} ${slot.display}`;

  const lines = [
    gift ? "GIFT REQUEST" + (giftFor ? ` for ${giftFor}` : "") : null,
    `Location: ${loc.name}, ${loc.regionCode}`,
    `Trip: ${trip.name} (${dur.label}, ${dur.hours} hrs)`,
    `Date: ${when}`,
    `Time: ${slotText}`,
    `Guests: ${guests}`,
    `Quoted price: $${price} ${booking.currency}`,
    "",
    `Name: ${name}`,
    `Email: ${email}`,
    phone ? `Phone: ${phone}` : null,
    experience ? `Experience: ${experience}` : null,
    source ? `Heard about us: ${source}` : null,
    utm ? `Ad/campaign: ${utm}` : null,
    message ? `\nMessage:\n${message}` : null,
    "",
    "Reply to this email to answer them directly.",
    "",
    "Once it's confirmed, add it to the Bookings calendar so the website shows the time as booked:",
    calendarLink({
      title: `${gift ? "GIFT " : ""}${trip.name}: ${name} (${guests})`,
      date,
      start: slot.start,
      end: lastSlot.end,
      timeZone: loc.timeZone,
      details: `${email}${phone ? " / " + phone : ""}\n$${price} ${booking.currency}`,
      where: loc.meetingPoint,
      calendarId: (env.GOOGLE_CALENDAR_IDS || "").split(",")[0].trim(),
    }),
  ].filter((l) => l !== null);

  const subject = `${gift ? "Gift request" : "Trip request"}: ${trip.name}, ${loc.name}, ${new Date(`${date}T12:00:00Z`).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "UTC" })} (${name})`;

  if (!env.MAILER) return json({ ok: false, fallback: true, error: "Online booking isn't set up yet." }, 503);

  try {
    const res = await env.MAILER.fetch("https://booking-mailer/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ subject, text: lines.join("\n"), replyTo: email, replyName: name }),
    });
    const reply = await res.text();
    if (!res.ok || reply !== "sent") throw new Error(`mailer ${res.status}: ${reply.slice(0, 200)}`);
  } catch (e) {
    console.error("booking mail failed", e && e.message);
    return json({ ok: false, fallback: true, error: `Sorry, the request didn't send. Please email ${site.email} or call ${site.phone}.` }, 502);
  }

  return json({ ok: true, location: loc.id, value: price, currency: booking.currency });
}

export function onRequest() {
  return json({ ok: false, error: "Use POST." }, 405);
}

// Google Calendar "create event" link, prefilled. Times are local to the location.
// "src" preselects the Bookings calendar (the first of GOOGLE_CALENDAR_IDS).
function calendarLink({ title, date, start, end, timeZone, details, where, calendarId }) {
  const d = date.replace(/-/g, "");
  const t = (hm) => hm.replace(":", "") + "00";
  const q = new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${d}T${t(start)}/${d}T${t(end)}`, ctz: timeZone, details, location: where || "" });
  if (calendarId) q.set("src", calendarId);
  return "https://calendar.google.com/calendar/render?" + q.toString();
}

function str(v) {
  return typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim();
}
function clip(v, n) {
  return str(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, n);
}
function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
