<div align="center">
  <img src="public/icon.svg" width="64" height="64" alt="VoiceShop receipt and waveform mark">
  <h1>VoiceShop</h1>
  <p><strong>From a spoken kirana order to a bill the shopkeeper can trust.</strong></p>
  <p>Voice-first order taking for Indian neighbourhood shops · Built for the Wispr Flow hackathon</p>
  <p><a href="#quickstart">Run locally</a> · <a href="#try-an-order">Try an order</a> · <a href="#how-it-works">How it works</a> · <a href="DESIGN.md">Design decisions</a></p>
</div>

![VoiceShop welcome screen showing a spoken order becoming a receipt](docs/images/welcome.png)

Customers often send a voice note instead of a tidy shopping list. VoiceShop lets the shopkeeper dictate those words with **Wispr Flow**, use the browser microphone, or type them. It turns the transcript into an **editable, priced preview**. The owner chooses unclear products and confirms the bill before it is saved.

> **Try it without keys:** `docker compose up --build`, then open [localhost:3000](http://localhost:3000). Choose **Explore the demo shop** for a guided first order.

## What works

| At the counter | In the app |
| --- | --- |
| A customer says “do kilo aata aur ek doodh” | Hindi, Hinglish, English and Devanagari parsing produces a reviewable transcript and receipt. |
| “Doodh” could mean two products | Choose Taaza or Gold in the preview; the quoted total changes before saving. |
| The customer corrects an order | Edit quantities or say a correction such as “ek Maggi aur” or “Coke hata do”. |
| The bill is ready | Copy a Hindi, Hinglish or English reply, or open it in WhatsApp. |
| The shop gets busy | Track New → Packed → Delivered → Paid orders, update prices, and record or settle Udhaar. |

First launch covers language, shop details, voice setup, a practice order, the first interpreted bill, and completion. Onboarding is resumable and skippable. Sample orders are labeled **Demo sample**; the demo and regular flow share the same local shop.

![VoiceShop interpretation preview with a selected milk variant and a ₹117 total](docs/images/receipt-preview.png)

## Quickstart

**Requirement:** Docker with Compose. No secret keys or `.env` file are needed.

```bash
git clone https://github.com/aayaancoder1/VoiceShop.git
cd VoiceShop
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). The app starts with a built-in Hindi/Hinglish parser and a sample catalogue. Orders, shop settings, prices and Udhaar entries persist in the `voiceshop-data` Docker volume. On a fresh install, use the welcome guide or skip straight to the counter.

To stop the app, press `Ctrl+C` in the Compose terminal. `docker compose down` stops its containers while retaining the data volume.

### Run without Docker

Requires Node.js 20 or newer:

```bash
npm start
```

The server uses Node's standard library; `npm install` is needed only for the Playwright development tests. Local data is written to `data/`, which is ignored by Git.

## Try an order

1. Enter the demo shop, or open **New bill**.
2. Dictate into **What we heard** using Wispr Flow, speak with the browser mic, type `do kilo aata aur ek doodh`, or choose a labeled sample.
3. Select **Review interpretation**. The app shows the recognized items and the estimated total without saving anything.
4. Choose **Amul Taaza** or **Amul Gold** for “doodh”. Check the updated total, then select **Confirm and save bill**.
5. Correct the bill if needed, copy or open the prepared reply, and advance its order status.

Totals and prices are calculated by the application, including when optional AI understanding is enabled. The fixed catalogue has illustrative prices; edit them in **Prices** before using the app for your shop.

## Voice and optional services

**Wispr Flow is the primary dictation path.** Focus the transcript field and use Flow's system-wide dictation. VoiceShop receives the resulting text; it does not call a Wispr API or observe Flow's internal listening state. The in-app microphone uses browser speech recognition where available, typically Chrome or Edge, and requires microphone permission. Typing and sample orders remain available when speech recognition is unsupported.

All values in [.env.example](.env.example) are optional. Copy it to `.env` only if you want an integration or deployment default.

| Variable | Adds | Without it |
| --- | --- | --- |
| `GEMINI_API_KEY` | Additional transcript understanding; results are validated against catalogue IDs. | Built-in Hindi/Hinglish parser. |
| `SARVAM_API_KEY` | Uploaded voice-note transcription. | Upload explains that the key is missing; Flow, browser mic, typing and samples still work. |
| `SHOP_NAME` | Initial shop name. | A sample shop name, editable in **Shop**. |
| `SHOP_UPI_ID` | Optional UPI payment line in replies. | Replies omit payment instructions. |

The accompanying `GEMINI_MODEL` and `SARVAM_STT_MODEL` values can be changed in [.env.example](.env.example). Never commit a populated `.env` file.

## How it works

```mermaid
flowchart LR
  A[Wispr Flow, browser mic, or typed text] --> B[Editable transcript]
  B --> C[Built-in parser or optional Gemini]
  C --> D[Priced preview and variant choice]
  D --> E[Confirmed order]
  E --> F[Reply and order board]
  E --> G[Local JSON data volume]
```

| Area | Responsibility |
| --- | --- |
| `public/` | Responsive interface, onboarding, voice states, receipt preview, orders, prices, Udhaar and settings. No front-end framework or build step. |
| `server/parser.js`, `server/llm.js` | Built-in order understanding and optional validated Gemini interpretation. |
| `server/billing.js`, `server/orders.js` | Price arithmetic, replies, clarifications, corrections and order status. |
| `server/store.js`, `server/prices.js`, `server/shop.js`, `server/credit.js` | Persistent local JSON data under `data/` or `/app/data` in Docker. |
| `server/stt.js` | Optional Sarvam transcription for uploaded audio. |

The `/api/preview` route interprets without persisting. Saving reinterprets the transcript, validates the selected product variants, then creates the order. See [DESIGN.md](DESIGN.md) for the information architecture and visual system. The original prototype was imported in commit [`ac2d333`](https://github.com/aayaancoder1/VoiceShop/commit/ac2d333); later commits distinguish the Kirana rebuild.

## Verification

```bash
npm install
npm test
npx playwright install chromium
```

Start the app with Docker, then run the live browser checks:

```bash
# macOS / Linux
LIVE_BASE_URL=http://127.0.0.1:3000 npm run test:e2e
```

```powershell
# PowerShell
$env:LIVE_BASE_URL='http://127.0.0.1:3000'; npm run test:e2e
```

The Playwright suite covers onboarding, preview and confirmation, corrections, prices, Udhaar, preferences, no-key upload behaviour, keyboard navigation, and mobile, tablet and desktop layouts. **Live tests create orders in the local data volume.**

## Scope and limitations

VoiceShop is a **single-device hackathon prototype**, ready to run locally without keys. The catalogue is fixed and its prices are illustrative. There are no accounts, inventory quantities, WhatsApp inbox sync, or direct Wispr Flow API integration. The built-in parser focuses on Hindi, Hinglish and English; broader phrasing may benefit from the optional Gemini key. Uploaded audio requires the optional Sarvam key.

For issues or improvements, open a [GitHub issue](https://github.com/aayaancoder1/VoiceShop/issues) with the command, expected result, actual result, and browser or Docker details. Changes should keep the no-key journey working and include a focused test when behaviour changes.
