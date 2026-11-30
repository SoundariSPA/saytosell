# 🎙️ BolReply: speak your reply, send it on WhatsApp

**Theme:** Livelihoods and small business · **Wispr x Scaler "Build for Bharat", Round 2**

Small business owners in India (property agents, shopkeepers, tutors, clinics) get leads from their website and WhatsApp all day.
They are busy on site, driving or with customers, so typing a proper reply on a phone is slow. Many leads go cold.

**BolReply lets the owner reply by voice.** They tap the mic, speak a reply in English, Hindi or Tamil like a voice note,
and BolReply turns it into a short, polite WhatsApp message (in English, Hinglish, Hindi or Tamil) that opens in WhatsApp, ready to send.

## The core flow (works end to end)

1. Open BolReply and pick a new lead from the inbox. Tap **🔊 Read it to me** to hear the lead's question.
2. Tap **🎙️ Tap and speak** and say your reply, e.g. *"umm price is 85 lakh, parking is included, come Sunday 11 am for site visit"*.
3. BolReply cleans it up into a WhatsApp message with a greeting, your words and your sign-off.
4. Tap **📲 Send on WhatsApp**. WhatsApp opens with the message filled in for that lead. The lead is marked *replied*.

## Run it

```bash
docker compose up --build
```

Open http://localhost:3000 in **Chrome or Edge** (they support in-browser speech recognition) and allow the microphone.

**No keys are needed.** Without a key, a built-in offline formatter removes filler words and adds the greeting and sign-off, and the header shows *"AI key not set"*.
To turn on the AI rewrite and translation, copy `.env.example` to `.env` and set `ANTHROPIC_API_KEY`, then run `docker compose up --build` again.

| Variable | Required | What it does |
|---|---|---|
| `ANTHROPIC_API_KEY` | No | Turns on the Claude rewrite and translation. Without it, the offline formatter is used. |
| `BUSINESS_NAME` | No | Name used in the sign-off |
| `OWNER_NAME` | No | Owner name used in the sign-off |

Without Docker: `npm install && npm start`.

## How it works

- **Voice in:** the browser's Web Speech API (`en-IN`, `hi-IN`, `ta-IN`), so there's no server-side speech cost and no key.
- **Voice out:** the browser's speech synthesis reads the lead's question aloud.
- **Rewrite:** a Node.js server (`server.js`). With a key it calls Claude (`claude-opus-5-5`, low effort) to polish and translate the reply without inventing facts. Without a key, or if the AI fails, it falls back to the offline formatter.
- **Send:** a `wa.me` link with the message pre-filled. No WhatsApp API account is needed.
- **Data:** sample leads in `data/leads.json`. In a real product these come from the website popup or WhatsApp.

## Project structure

```
server.js          HTTP server, offline formatter, Claude call
public/            index.html, app.js (speech + UI), style.css
data/leads.json    sample leads
docker-compose.yml one service on port 3000
```

## Limits of this prototype

- Leads are sample data held in memory. Status resets when the app restarts.
- Speech recognition quality depends on the browser and accent. You can fix the text by typing before sending.
- Sending still needs one tap in WhatsApp. Fully automatic sending needs the WhatsApp Business API.
