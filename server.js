// SayToSell — speak your reply to a lead, send it on WhatsApp.
// Runs with no API keys: without ANTHROPIC_API_KEY it uses a built-in offline formatter.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const BUSINESS_NAME = process.env.BUSINESS_NAME || "Sri Lakshmi Properties";
const OWNER_NAME = process.env.OWNER_NAME || "Soundari";
const AI_ON = Boolean(process.env.ANTHROPIC_API_KEY);
const client = AI_ON ? new Anthropic() : null;

const leads = JSON.parse(fs.readFileSync(path.join(here, "data", "leads.json"), "utf8"));

const LANGS = {
  "en-IN": "English",
  "hi-IN": "Hindi (Devanagari script)",
  "ta-IN": "Tamil (Tamil script)",
  hinglish: "Hinglish (Hindi words in Roman script)",
  "es-ES": "Spanish",
  "pt-BR": "Brazilian Portuguese",
  "ar-SA": "Arabic",
  "id-ID": "Indonesian",
};

// ---------- Offline formatter (no key needed) ----------
const FILLERS = /\b(umm+|um+|uh+|hmm+|aaa+|matlab|you know|like basically|basically|actually so)\b[,]?\s*/gi;

function offlineReply(lead, spoken) {
  let text = spoken.replace(FILLERS, "").replace(/\s+/g, " ").trim();
  if (!text) text = "Thank you for your enquiry. I will call you shortly.";
  text = text.charAt(0).toUpperCase() + text.slice(1);
  if (!/[.!?।]$/.test(text)) text += ".";
  const first = lead.name.split(" ")[0];
  return `Hi ${first} 🙏\n\nThank you for your interest in ${lead.interest}.\n\n${text}\n\n— ${OWNER_NAME}, ${lead.business || BUSINESS_NAME}`;
}

// ---------- AI formatter (Claude) ----------
async function aiReply(lead, spoken, outLang) {
  const system =
    `You turn a small business owner's spoken, informal voice note into a short, polite WhatsApp reply to a customer lead. ` +
    `Keep every fact, price, date and promise the owner said; never invent new ones. Remove filler words. ` +
    `Write in ${LANGS[outLang] || "English"}. Start with a warm greeting using the customer's first name, keep it under 80 words, ` +
    `use at most one emoji, and end with: "— ${OWNER_NAME}, ${lead.business || BUSINESS_NAME}". Output only the message text.`;
  const user =
    `Industry: ${lead.industry}. Lead: ${lead.name}, asked about "${lead.interest}" via ${lead.source}. Their message: "${lead.message}".\n` +
    `Owner's voice note (speech-to-text, may have errors): "${spoken}"`;

  const response = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low" },
    system,
    messages: [{ role: "user", content: user }],
  });
  if (response.stop_reason === "refusal") throw new Error("AI declined this request");
  const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  if (!text) throw new Error("Empty AI response");
  return text;
}

// ---------- HTTP ----------
function send(res, status, body, type = "application/json") {
  res.writeHead(status, { "Content-Type": type });
  res.end(type === "application/json" ? JSON.stringify(body) : body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => {
      data += c;
      if (data.length > 100_000) reject(new Error("Body too large"));
    });
    req.on("end", () => {
      try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(e); }
    });
  });
}

const STATIC = { "/": "index.html", "/app.js": "app.js", "/style.css": "style.css" };
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css" };

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    if (req.method === "GET" && STATIC[url.pathname]) {
      const file = path.join(here, "public", STATIC[url.pathname]);
      return send(res, 200, fs.readFileSync(file), MIME[path.extname(file)]);
    }
    if (req.method === "GET" && url.pathname === "/api/status") {
      return send(res, 200, { ai: AI_ON, business: BUSINESS_NAME, owner: OWNER_NAME });
    }
    if (req.method === "GET" && url.pathname === "/api/leads") {
      return send(res, 200, leads);
    }
    if (req.method === "POST" && url.pathname === "/api/reply") {
      const { leadId, spoken, outLang } = await readBody(req);
      const lead = leads.find((l) => l.id === leadId);
      if (!lead) return send(res, 404, { error: "Lead not found" });
      if (!spoken || !String(spoken).trim()) return send(res, 400, { error: "Say something first" });
      const said = String(spoken).slice(0, 2000);
      let reply, mode;
      if (AI_ON) {
        try {
          reply = await aiReply(lead, said, outLang);
          mode = "ai";
        } catch (e) {
          console.error("AI failed, using offline formatter:", e.message);
          reply = offlineReply(lead, said);
          mode = "offline (AI error)";
        }
      } else {
        reply = offlineReply(lead, said);
        mode = "offline (key not set)";
      }
      lead.status = "drafted";
      return send(res, 200, { reply, mode });
    }
    if (req.method === "POST" && url.pathname === "/api/sent") {
      const { leadId } = await readBody(req);
      const lead = leads.find((l) => l.id === leadId);
      if (lead) lead.status = "replied";
      return send(res, 200, { ok: true });
    }
    send(res, 404, { error: "Not found" });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: "Server error" });
  }
});

server.listen(PORT, () => {
  console.log(`SayToSell running on http://localhost:${PORT}  (AI: ${AI_ON ? "on" : "key not set, offline mode"})`);
});
