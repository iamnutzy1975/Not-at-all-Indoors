// Timeless articles about species, waters and trip planning. Each guide lives at
// /guides/<file-name>/ and is written answer-first so search engines and AI
// answer engines can quote it. Front matter:
//   title, heading, description   SEO title, on-page H1, meta description
//   summary                       The short, direct answer shown at the top
//   category                      "species" | "waters" | "planning"
//   places                        Location ids it covers, e.g. ["nipigon"] (not "locations", which is site data)
//   species                       Species slugs it covers, e.g. ["brook-trout"]
//   keyFacts                      [{ label, value }] for the side panel
//   faqs                          [{ q, a }] shown at the end and marked up as FAQPage
//   date / updated                First published / last reviewed (YYYY-MM-DD)
module.exports = {
  layout: "layouts/guide.njk",
  ogType: "guide",
  eleventyComputed: {
    permalink: (data) => `/guides/${data.page.fileSlug}/`,
    lastReviewed: (data) => data.updated || data.page.date,
    ogImage: (data) => (data.photo ? `/assets/photos/${data.photo}.webp` : data.ogImage),
    preloadImage: (data) => (data.photo ? `/assets/photos/${data.photo}.webp` : undefined),
  },
};
