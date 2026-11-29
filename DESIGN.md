# VoiceShop design

## Direction

VoiceShop is a vivid, practical counter companion for an Indian kirana owner. It should be recognizable without becoming a themed ledger or generic dashboard. The visual world uses a deep indigo shell, a warm marigold action color, crisp chalk white work surfaces, and a light periwinkle voice state. The mark is a custom receipt-and-waveform monogram. Typography uses Anek for strong multilingual headings and a clear system body fallback. Dense work areas keep prices, quantities, and status easy to scan.

The signature move is the **voice ribbon**: an indigo listening surface whose waveform and short status line change from ready → listening → interpreting → ready to review. The bill preview inherits its transcript. Animation communicates these states; routine navigation is immediate.

## Information architecture

First launch is a short conversation: welcome, language, shop, owner preferences, voice setup, interactive example, interpreted bill preview, completion. The demo path uses the same shared local shop and labels sample orders. Onboarding is resumable and skippable.

The application shell has Home, New bill, Orders, Prices, Credit, and Shop. Home leads with the next useful action and a compact view of current work. The new bill flow contains capture, clarification, correction, confirmation, and reply. Orders remain the fulfilment record. Prices are editable sample catalogue rates. Credit is a small, explicit Udhaar ledger. Shop contains preferences and help. No decorative metrics or unrelated business categories.

## Primary journeys

1. Enter the shared demo or set a shop name and preferred language. Complete a guided first order or skip to Home.
2. Dictate through Wispr Flow into the transcript, use browser recognition where supported, type, or use a labeled sample. See listening and interpreting states. Review the editable transcript and priced receipt. Resolve ambiguous variants before saving.
3. Resolve variants, correct items, send a reply, and advance packing, delivery, and payment.
4. Edit a catalogue price before future bills. Record and settle customer credit with an explicit confirmation.

## Layout and components

Desktop first viewport: compact branded navigation at left; generous voice workspace in the center; current work on the right. Tablet stacks the work columns and keeps navigation at the bottom. Mobile stacks the voice workspace first, then current work, with a bottom navigation bar. The welcome's spoken-order-to-receipt scene remains visible on mobile. Preserve 44 px touch targets, visible focus, a 4/8 px spacing rhythm, and clear section headings. Work surfaces are flat with precise borders and occasional soft depth.

Reusable pieces: app shell, navigation item, voice ribbon, status indicator, order row, empty state, primary action, field, confirmation panel, and toast. Iconography uses a consistent 2 px SVG stroke; no emoji controls.

## Color and typography

Indigo `#25295F` is the shell and voice anchor; darker ink `#171B40` carries headings. Marigold `#F2BF45` marks the primary action. Periwinkle `#C8C9FF` indicates voice activity. Chalk `#FBFAF7` and white work surfaces keep long forms legible. Success uses `#13755B`, warning `#A45A16`, and error `#B23A48`. Use color with text labels, never alone. Anek is the expressive heading face; body copy falls back to Segoe UI, Noto Sans Devanagari, and system sans.

## Motion and states

An occasional welcome-to-work transition may take 350–450 ms. Button press feedback is 120–160 ms. Panels and voice-state changes take 180–260 ms with a strong ease-out curve. The listening waveform moves only while recording; processing is a quiet pulse. Keyboard navigation never waits for motion. Reduced-motion mode stops waveform movement and keeps text state changes. Loading, empty, success, permission-denied, unsupported-mic, and server-error states name the next action.

## Engineering and provenance

Keep the dependency-free Node server, parser, catalogue, arithmetic, and order API. The preview route interprets without saving; the confirm route reinterprets and validates selected variant IDs before creating an order. Persist shop preferences and the Udhaar ledger locally alongside orders and prices. No API key is needed to start or complete the core order journey. Wispr Flow is system-wide dictation into the editable field; the app does not claim a Wispr API integration.

The original prototype was imported in commit `ac2d333`. New work remains distinguishable in later commits.
