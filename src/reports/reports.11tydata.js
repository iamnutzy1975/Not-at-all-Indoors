// Every report uses the report layout. Its first photo becomes the header
// background, so preload it and use it as the social-share image too.
function cover(data) {
  return data.photos && data.photos.length ? `/assets/photos/${data.photos[0].file}.webp` : undefined;
}

module.exports = {
  layout: "layouts/report.njk",
  eleventyComputed: {
    preloadImage: (data) => data.preloadImage || cover(data),
    ogImage: (data) => data.ogImage || cover(data),
  },
};
