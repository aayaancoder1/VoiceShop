# VoiceShop

This repository began with an imported prototype. The initial import is commit `ac2d333`; later commits contain the Kirana-focused redesign and subsequent work. See [DESIGN.md](DESIGN.md) for the counter workflow and visual decisions.

**Your customers already order by voice. VoiceShop turns those words into a bill you can check and send.**

Customers of Indian kirana stores send messy WhatsApp voice notes like:

> "Bhaiya do kilo aata, ek Amul Taaza, aur woh wala Surf, chhota wala. Shaam tak bhej dena."

VoiceShop gives the shopkeeper a short, reviewable counter workflow:

1. **Start at the counter.** First launch guides you through language, shop details, microphone setup, a practice order, and a real first bill. The demo uses the same local shop and labels sample orders.
2. **Hear the order.** Dictate with Wispr Flow into the field, use the browser mic, type, or pick a sample. Uploaded audio requires the optional Sarvam key.
3. **Understand it.** Hindi, English, Hinglish and Devanagari input; filler words, "woh wala", self-corrections ("teen Maggi, nahi nahi, char") and items not in the catalogue are handled.
4. **Review before saving.** An editable transcript becomes a receipt preview. Choose an unclear variant such as Taaza or Gold and see the exact quoted total.
5. **Fix it by voice or touch.** "Coke hata do", "aata teen kilo kar do", "ek Maggi aur". Every total is calculated in code.
6. **Reply and track.** Copy a Hindi, Hinglish or English reply, or open WhatsApp with it. Move orders through New → Packed → Delivered → Paid.
7. **Run the shop.** Edit catalogue prices, record and settle Udhaar with confirmation, and save shop and voice preferences. The home screen shows current work and today's bill total.

VoiceShop is focused on **Indian kirana shops** and the Wispr Flow hackathon.

## Run it

```bash
docker compose up --build
```

Open <http://localhost:3000>. No keys or `.env` file are needed. The built-in parser, typed or Wispr Flow dictation, sample orders, and local persistence all work immediately. Browser speech recognition needs Chrome or Edge and microphone permission.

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

With the Docker app running, set `LIVE_BASE_URL=http://127.0.0.1:3000` before `npm run test:e2e` to run live onboarding, order, price, Udhaar, settings, no-key upload, and responsive checks. The live checks create orders in the local Docker volume.

## Optional keys

Copy `.env.example` to `.env` and fill in what you have. Each key is optional.

| Variable | What it adds | Without it |
|---|---|---|
| `GEMINI_API_KEY` | Gemini maps the transcript to catalogue items. It helps with more languages and unusual phrasing. Output is validated against the catalogue and any invalid result falls back to the built-in parser. | Built-in Hindi/Hinglish parser |
| `SARVAM_API_KEY` | Sarvam AI transcribes uploaded voice-note files in Indian languages | Upload shows "key not set"; use the live mic or samples |
| `SHOP_NAME`, `SHOP_UPI_ID` | Shop name on replies; optional UPI payment line | Demo shop name; no payment link |

The **Prices** screen lets the owner replace sample rates. Shop, order, price, and Udhaar data are stored in the Docker data volume. Existing bills keep their displayed totals until an item is edited.

## How it works

```
Wispr Flow / mic / type ──► transcript ──► interpretation preview ──► confirmed bill ──► reply + order board
   (browser STT       (editable)     (Gemini, or      (spoken or    (code    (Hinglish / Hindi /
    or Sarvam)                        built-in rules)   tapped)      only)    English)
```

- `server/parser.js`: built-in understanding. It handles Hindi and English number words ("dedh", "aadha", "दो"), units, regional product names, fuzzy matching, "chhota/bada", size-based variants, self-corrections, and "do" as a verb versus "do" as the number two.
- `server/billing.js`: prices, totals and the reply text. No AI is involved.
- `server/llm.js`: optional Gemini step that returns only catalogue IDs and quantities, then gets validated.
- `server/stt.js`: optional Sarvam speech-to-text for uploaded files.
- `server/orders.js`: questions, spoken corrections and order status.
- `server/prices.js`: local shop price overrides saved in `data/prices.json`.
- `server/shop.js`: owner identity, language, and voice preferences in `data/shop.json`.
- `server/credit.js`: confirmed Udhaar entries and settlements in `data/credit.json`.
- `public/`: a mobile-first web app with no build step.
- `test/`: parser, billing, shop, and credit unit tests; `e2e/`: Playwright browser checks.

The running server has no npm dependencies. Playwright is a development dependency and is not installed in the Docker image.

## Wispr Flow

- **Works with Wispr Flow:** the order box is a normal text field. A shopkeeper with Flow on their phone (via Flow's floating bubble on Android) or on their laptop can tap it and dictate the order. VoiceShop then turns that text into the bill. No integration or API key is needed, because Flow types into any app.
- **The same idea, at the shop counter:** Flow turns messy speech into polished writing. VoiceShop turns a customer's messy, mixed-language voice note into a bill and a reply.

We do not call any Wispr Flow API from the app. Speech-to-text in the app uses the browser's built-in speech recognition, or Sarvam AI when a key is set.

## Limitations (prototype)

- The catalogue and prices are samples (`server/catalogue.js`). A real shop would import its own list.
- The built-in parser covers Hindi, English and Hinglish. Other languages need the Gemini key.
- The sample orders are written transcripts, not recordings.
- Live mic uses the browser's speech recognition, which works in Chrome and Edge.
- The app uses Wispr Flow as system-wide dictation into its fields. It does not have a direct Wispr API connection or receive Flow's internal state.
- This is a single-device local prototype with a fixed sample catalogue. It has no multi-user accounts, stock quantity tracking, or WhatsApp inbox integration.
