// A new value on every build. Added to the CSS and JS links so each deploy
// gets fresh URLs and no browser or Cloudflare edge keeps serving old files.
module.exports = { version: Date.now().toString(36) };
