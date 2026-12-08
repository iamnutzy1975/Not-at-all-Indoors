// Builds the FAQ answers from the site's own data, so prices, seasons and
// policies on this page (and in its FAQPage structured data) never drift.
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const md = (s) => {
  const [m, d] = s.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
};
const list = (items) => "<ul>" + items.map((i) => `<li>${i}</li>`).join("") + "</ul>";

module.exports = {
  eleventyComputed: {
    faqs: (data) => {
      const { booking: b, locations, site, trips, schedule } = data;
      const price = (h, g) => b.hourlyRate * Math.max(h, b.minimumHours) + b.extraGuest * (g - 1);
      const byId = (id) => locations.find((l) => l.id === id);
      const trip = (id) => trips.find((t) => t.id === id);
      const seasonLines = locations
        .slice()
        .sort((x, y) => x.season.start.localeCompare(y.season.start))
        .map((l) => `<a href="/${l.id}/">${l.name}, ${l.region}</a>: ${md(l.season.start)} to ${md(l.season.end)}`);

      return [
        {
          id: "cost",
          q: "How much does a guided fishing trip cost?",
          a: `<p>$${b.hourlyRate} ${b.currency} per hour for the first guest, with a ${b.minimumHours}-hour minimum, plus $${b.extraGuest} for each extra guest per trip. A half day (4 hours) is $${price(4, 1)} for one person or $${price(4, 2)} for two. A full day (8 hours) for three is $${price(8, 3)}. The same rate applies in every location. See <a href="/trips/">Trips &amp; rates</a>.</p>`,
        },
        {
          id: "included",
          q: "What's included in the price?",
          a: "<p>Everything you need to fish:</p>" + list(b.included),
        },
        {
          id: "season",
          q: `When is the ${schedule.year} fishing season in each location?`,
          a: "<p>One guide and one boat follow the open-water season across Canada:</p>" + list(seasonLines) +
            `<p>Live open dates are on the <a href="/availability/">availability page</a>. Open water only, no ice fishing.</p>`,
        },
        {
          id: "licence",
          q: "Do I need a fishing licence?",
          a: "<p>Yes. Everyone fishing needs a valid licence for the province, bought online before the trip:</p>" +
            list(locations.map((l) => `${l.name}: <a href="${l.licence.url}" rel="noopener">${l.licence.name}</a>`)) +
            "<p>Rules for children and seniors vary by province, so check the official page. Guests on sightseeing cruises don't need a licence. The <a href=\"/guides/fishing-licences-ontario-alberta-bc/\">fishing licence guide</a> explains how each province works for visitors.</p>",
        },
        {
          id: "guests",
          q: "How many people can come on a trip?",
          a: `<p>Up to ${site.boat.anglers} anglers on fishing charters, so everyone gets attention and room to cast. Family trips and boat cruises take up to ${site.boat.guests} guests. Every trip is private: your group only.</p>`,
        },
        {
          id: "kids",
          q: "Are kids and beginners welcome?",
          a: `<p>Absolutely. The ${trip("family-adventure").name} is built for families: up to ${site.boat.guests} guests (3 casting at a time), plenty of action and safety first. Beginners get coached through every step, from casting to reading the sonar. Life jackets are on board.</p>`,
        },
        {
          id: "bring",
          q: "What should I bring?",
          a: list(b.bring),
        },
        {
          id: "times",
          q: "What times do trips run?",
          a: `<p>Three 4-hour slots, local time: ${b.slots.map((s) => `${s.label.toLowerCase()} ${s.display}`).join(", ")}. A full day is morning plus afternoon (8 hours). Sunset cruises run in the evening slot.</p>`,
        },
        {
          id: "meet",
          q: "Where do we meet?",
          a: list(locations.map((l) => `${l.name}: ${l.meetingPoint}. Nearest airport: ${l.airport}.`)),
        },
        {
          id: "weather",
          q: "What happens if the weather is bad?",
          a: `<p>Safety comes first, especially on Lake Superior, which has to be treated like an inland ocean. ${b.policies[2]}</p>`,
        },
        {
          id: "deposit",
          q: "How do deposits and cancellations work?",
          a: list(b.policies.slice(0, 2)),
        },
        {
          id: "keep-fish",
          q: "Can I keep the fish I catch?",
          a: `<p>Where it's legal, yes, and fish cleaning is included. Near Edmonton it's ${byId("edmonton").note.charAt(0).toLowerCase() + byId("edmonton").note.slice(1)}</p>`,
        },
        {
          id: "fly",
          q: "Can I fly fish?",
          a: `<p>Yes. The ${trip("brook-trout-hunt").name} on the Nipigon River is ideal for 1–2 fly anglers chasing giant Coaster and river Brook Trout, in the home waters of the 14.5 lb world record.</p>`,
        },
        {
          id: "book",
          q: "How do I book?",
          a: `<p>Pick a date on the <a href="/availability/">availability page</a> and send the <a href="/book/">booking form</a>, or call or WhatsApp ${site.phone}. A deposit secures your date.</p>`,
        },
      ];
    },
  },
};
