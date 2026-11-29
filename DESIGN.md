# VoiceShop design

VoiceShop is a counter tool for an Indian kirana owner handling spoken WhatsApp orders between other shop tasks. The owner needs a bill and a reply quickly, with obvious ways to correct a misheard item.

## Information architecture

Two destinations: **New bill** for capture, clarification, correction, and reply; **Orders** for packing, delivery, and payment. The bill stays on the same screen as its transcript. No dashboard or marketing screen.

## Primary journeys

1. Dictate through Wispr Flow into the order field, use the browser mic, or select a sample; check the transcript and make a bill.
2. Resolve unclear products, adjust quantities or speak/type a correction, then copy or send the calculated reply.
3. Move an order from new to packed, delivered, and paid.

## Visual system

The screen resembles a practical counter ledger: warm off-white canvas, dark charcoal text, deep bottle green for primary actions, and ochre for questions. Flat ruled sections replace floating cards. System UI type supports Devanagari and stays legible on inexpensive phones. Use an 8 px spacing rhythm, clear 1 px rules, compact groups, and minimum 44 px controls. Color communicates action and warnings, not decoration. No ambient animation; the recording state and a short button press provide purposeful feedback.

## Layout and states

Desktop: narrow order workspace with a concise header and two navigation tabs. Mobile: full-width input and bill with a persistent, thumb-sized primary action. Loading disables only the current action. Empty orders explain how to start. Clarifications are placed before the item list. Errors explain a recovery route. Status and totals use text as well as color. Focus rings remain visible. Reduced-motion preferences are respected.

## Implementation

Keep the dependency-free Node server, parser, catalogue, arithmetic, and order API. Refactor only where a workflow is broken. The frontend remains plain HTML, CSS, and JavaScript to keep Docker startup and offline demo simple. Wispr Flow works through its system-wide dictation into the editable transcript field; the app does not claim a Wispr API integration.

The original prototype was imported in commit `ac2d333` and is not represented as new hackathon code.
