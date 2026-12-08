const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

module.exports = function (eleventyConfig) {
  // Static files copied as-is to _site
  eleventyConfig.addPassthroughCopy("src/assets");
  eleventyConfig.addPassthroughCopy({ "src/_redirects": "_redirects" });
  eleventyConfig.addPassthroughCopy({ "src/_headers": "_headers" });

  // ---- Filters -------------------------------------------------------------
  eleventyConfig.addFilter("readableDate", (date) =>
    new Date(date).toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })
  );
  eleventyConfig.addFilter("isoDate", (date) => new Date(date).toISOString().slice(0, 10));
  eleventyConfig.addFilter("monthDay", (date) =>
    new Date(date).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "UTC" })
  );
  eleventyConfig.addFilter("yearOf", (date) => new Date(date).getUTCFullYear());
  eleventyConfig.addFilter("year", () => new Date().getFullYear());
  eleventyConfig.addFilter("monthName", (n) => MONTHS[n - 1]);
  eleventyConfig.addFilter("absoluteUrl", (path, base) => new URL(path, base).href);
  eleventyConfig.addFilter("telHref", (phone) => phone.replace(/[^\d+]/g, ""));
  eleventyConfig.addFilter("json", (value) => JSON.stringify(value));

  // "06-20" -> "June 20"
  eleventyConfig.addFilter("seasonDate", (md) => {
    const [m, d] = md.split("-").map(Number);
    return `${MONTHS_LONG[m - 1]} ${d}`;
  });

  // Look up records by id
  eleventyConfig.addFilter("byId", (list, id) => list.find((x) => x.id === id));
  eleventyConfig.addFilter("whereIncludes", (list, key, value) => list.filter((x) => (x[key] || []).includes(value)));
  eleventyConfig.addFilter("whereLocation", (items, loc) => items.filter((x) => x.data.location === loc));
  eleventyConfig.addFilter("whereEq", (list, key, value) => list.filter((x) => x[key] === value));
  eleventyConfig.addFilter("head", (list, n) => list.slice(0, n));

  // Price for a trip: hourly rate x hours + extra guests
  eleventyConfig.addFilter("tripPrice", (hours, booking, guests = 1) =>
    booking.hourlyRate * Math.max(hours, booking.minimumHours) + booking.extraGuest * (guests - 1)
  );

  // ---- Collections ---------------------------------------------------------
  eleventyConfig.addCollection("species", (api) =>
    api.getFilteredByGlob("src/species/*.md").sort((a, b) => (a.data.order || 99) - (b.data.order || 99))
  );
  eleventyConfig.addCollection("reports", (api) =>
    api.getFilteredByGlob("src/reports/*.md").sort((a, b) => b.date - a.date)
  );

  // Every photo attached to a report, newest report first, linked back to it
  eleventyConfig.addCollection("reportPhotos", (api) =>
    api
      .getFilteredByGlob("src/reports/*.md")
      .sort((a, b) => b.date - a.date)
      .flatMap((r) =>
        (r.data.photos || []).map((p) => ({
          ...p,
          caption: r.data.title,
          location: r.data.location,
          href: r.url,
        }))
      )
  );

  return {
    dir: { input: "src", output: "_site", includes: "_includes", data: "_data" },
    templateFormats: ["md", "njk"],
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
  };
};
