// booking-mailer: a tiny Worker that sends booking requests to Gord.
//
// Only the website can reach it: it has no public URL (workers.dev and routes
// are off) and is called through the Pages service binding "MAILER".
// It sends with Cloudflare Email Routing, which only delivers to verified
// destination addresses, so it can't be used to email anyone else.
//
// Bindings (Worker > Settings > Bindings):
//   SEB   Send email binding, destination address = the TO variable
//   TO    Variable: the verified Email Routing destination (Gord's inbox)
import { EmailMessage } from "cloudflare:email";

const FROM = "bookings@not-at-all-indoors.com";
const FROM_NAME = "Not At All Indoors website";
// TO comes from the Worker variable TO (kept out of this public repo).

export default {
  async fetch(request, env) {
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
    let data;
    try {
      data = await request.json();
    } catch {
      return new Response("Bad JSON", { status: 400 });
    }
    const subject = oneLine(data.subject).slice(0, 200);
    const text = String(data.text || "").slice(0, 20000);
    const replyTo = oneLine(data.replyTo);
    if (!subject || !text) return new Response("Missing subject or text", { status: 400 });

    const headers = [
      `From: ${encodeWord(FROM_NAME)} <${FROM}>`,
      `To: <${env.TO}>`,
      /^[^\s@<>,"]+@[^\s@<>,"]+$/.test(replyTo) ? `Reply-To: ${encodeWord(oneLine(data.replyName) || replyTo)} <${replyTo}>` : null,
      `Subject: ${encodeWord(subject)}`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: <${crypto.randomUUID()}@not-at-all-indoors.com>`,
      "MIME-Version: 1.0",
      'Content-Type: text/plain; charset="utf-8"',
      "Content-Transfer-Encoding: base64",
    ].filter(Boolean);
    const raw = headers.join("\r\n") + "\r\n\r\n" + base64Lines(text);

    try {
      await env.SEB.send(new EmailMessage(FROM, env.TO, raw));
    } catch (e) {
      return new Response("Send failed: " + (e && e.message), { status: 502 });
    }
    return new Response("sent");
  },
};

function oneLine(v) {
  return String(v || "").replace(/[\r\n]+/g, " ").trim();
}
function b64(s) {
  let bin = "";
  for (const b of new TextEncoder().encode(s)) bin += String.fromCharCode(b);
  return btoa(bin);
}
// RFC 2047 encoded-word, so names and subjects can hold any characters
function encodeWord(s) {
  return /^[\x20-\x7e]*$/.test(s) && !/[<>"=?]/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`;
}
function base64Lines(s) {
  return b64(s.replace(/\r?\n/g, "\r\n")).replace(/.{76}/g, "$&\r\n");
}
