# VoiceShop

This repository began with an imported prototype. The initial import is commit `ac2d333`; later commits contain the Kirana-focused redesign and subsequent work. See [DESIGN.md](DESIGN.md) for the counter workflow and visual decisions.

**Your customers already order by voice. VoiceShop turns their voice notes into the bill.**

Customers of Indian kirana stores send messy WhatsApp voice notes like:

> "Bhaiya do kilo aata, ek Amul Taaza, aur woh wala Surf, chhota wala. Shaam tak bhej dena."

Today the shopkeeper replays the note, writes it on paper, works out the total and types a reply.
VoiceShop does it in one step:

1. **Hear the order.** Play the voice note next to the phone, speak it, upload the audio file, or pick a sample.
2. **Understand it.** Hindi, English, Hinglish and Devanagari input; filler words, "woh wala", self-corrections ("teen Maggi, nahi nahi, char") and items not in the catalogue are all handled.
3. **Ask instead of guessing.** "Doodh" → *Which milk: Taaza or Gold?* The shopkeeper answers by voice ("taaza wala", "chhota", "500 gram") or with one tap.
4. **Fix it by voice.** "Coke hata do", "aata teen kilo kar do", "ek Maggi aur".
5. **Bill.** Every total is calculated in code, never by the AI model.
6. **Reply.** A WhatsApp message in Hinglish, Hindi or English, with the items, total, delivery note and a UPI payment link, ready to send.
7. **Track.** Orders move across an orders board: New → Packed → Delivered → Paid.

VoiceShop is focused on **Indian kirana shops** and the Wispr Flow hackathon.

## Run it

```bash
docker compose up --build
```

Open <http://localhost:3000>. No keys or `.env` file are needed: the app starts with the built-in
Hinglish parser, live browser speech recognition (Chrome or Edge) and sample orders.

Without Docker (Node 20+):

```bash
npm start      # http://localhost:3000
npm test       # parser and billing tests
```

Browser checks for the UI use Playwright during development:

```bash
npm install
npx playwright install chromium
npm run test:e2e
```

With the Docker app running, set `LIVE_BASE_URL=http://127.0.0.1:3000` before `npm run test:e2e` to also run the live order, price, correction, and no-key upload checks. The live checks create demo orders in the local data volume.

## Optional keys

Copy `.env.example` to `.env` and fill in what you have. Each key is optional.

| Variable | What it adds | Without it |
|---|---|---|
| `GEMINI_API_KEY` | Gemini maps the transcript to catalogue items. It helps with more languages and unusual phrasing. Output is validated against the catalogue and any invalid result falls back to the built-in parser. | Built-in Hindi/Hinglish parser |
| `SARVAM_API_KEY` | Sarvam AI transcribes uploaded voice-note files in Indian languages | Upload shows "key not set"; use the live mic or samples |
| `SHOP_NAME`, `SHOP_UPI_ID` | Shop name on replies; optional UPI payment line | Demo shop name; no payment link |

The **Prices** screen lets the owner replace sample rates. Changes are saved in the Docker data volume and used for new bills. Existing bills keep their displayed totals until an item is edited.

## How it works

```
voice note / mic ──► transcript ──► understanding ──► questions ──► bill ──► WhatsApp reply + UPI link
   (browser STT       (editable)     (Gemini, or      (spoken or    (code    (Hinglish / Hindi /
    or Sarvam)                        built-in rules)   tapped)      only)    English)
```

- `server/parser.js`: built-in understanding. It handles Hindi and English number words ("dedh", "aadha", "दो"), units, regional product names, fuzzy matching, "chhota/bada", size-based variants, self-corrections, and "do" as a verb versus "do" as the number two.
- `server/billing.js`: prices, totals and the reply text. No AI is involved.
- `server/llm.js`: optional Gemini step that returns only catalogue IDs and quantities, then gets validated.
- `server/stt.js`: optional Sarvam speech-to-text for uploaded files.
- `server/orders.js`: questions, spoken corrections and order status.
- `server/prices.js`: local shop price overrides saved in `data/prices.json`.
- `public/`: a mobile-first web app with no build step.
- `test/`: `npm test`.

The running server has no npm dependencies. Playwright is a development dependency and is not installed in the Docker image.

## Wispr Flow

- **Built with Wispr Flow:** we dictated our prompts to the coding assistant, plus code comments, this README and the pitch deck, using Wispr Flow.
- **Works with Wispr Flow:** the order box is a normal text field. A shopkeeper with Flow on their phone (via Flow's floating bubble on Android) or on their laptop can tap it and dictate the order. VoiceShop then turns that text into the bill. No integration or API key is needed, because Flow types into any app.
- **The same idea, at the shop counter:** Flow turns messy speech into polished writing. VoiceShop turns a customer's messy, mixed-language voice note into a bill and a reply.

We do not call any Wispr Flow API from the app. Speech-to-text in the app uses the browser's built-in speech recognition, or Sarvam AI when a key is set.

## Limitations (prototype)

- The catalogue and prices are samples (`server/catalogue.js`). A real shop would import its own list.
- The built-in parser covers Hindi, English and Hinglish. Other languages need the Gemini key.
- The sample orders are written transcripts, not recordings.
- Live mic uses the browser's speech recognition, which works in Chrome and Edge.
