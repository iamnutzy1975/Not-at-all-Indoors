// Turns the season dates in locations.json into a dated, ordered schedule
// for the season year in booking.json. Used by the timeline and llms.txt.
const locations = require("./locations.json");
const booking = require("./booking.json");

const DAY = 86400000;
const toDate = (year, md) => new Date(`${year}-${md}T00:00:00Z`);

module.exports = () => {
  const year = booking.seasonYear;
  const blocks = locations
    .flatMap((l) => (l.seasons || []).map((season) => {
      const start = toDate(year, season.start);
      const end = toDate(year, season.end);
      return { ...l, season, start, end, days: Math.round((end - start) / DAY) + 1 };
    }))
    .sort((a, b) => a.start - b.start);

  blocks.forEach((b, i) => {
    const next = blocks[i + 1];
    b.gapAfter = next ? Math.round((next.start - b.end) / DAY) - 1 : 0;
  });

  return {
    year,
    blocks,
    start: blocks[0].start,
    end: blocks[blocks.length - 1].end,
  };
};
