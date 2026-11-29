# VoiceShop product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Indian kirana shop owners and staff working at a counter, often on a phone, processing spoken customer orders while handling other tasks. Hackathon judges need an accessible demo path.

## Product Purpose

Turn a Hindi, Hinglish, or English spoken order into an editable, priced bill and a customer reply. The first success is seeing a corrected order total and a reply ready to send.

## Positioning

VoiceShop accepts messy mixed-language order speech, asks about ambiguous products instead of guessing, and calculates totals in code. Wispr Flow can dictate into the editable order field without a secret API key.

## Operating Context

Orders may arrive as WhatsApp voice notes or be spoken at the shop counter. Owners need to check a transcript, resolve variants, adjust quantities, set their own prices, send a reply, and track packing, delivery, and payment.

## Capabilities and Constraints

The current Node web app uses a built-in Hindi/Hinglish parser, browser speech recognition where supported, optional keyed transcription for uploaded audio, persisted orders and prices, and optional UPI details. Docker must start with no keys. It is a single-shop prototype, with sample products and no account system. The requested onboarding, profile, voice state system, and demo entry are new work. The user chose one shared demo shop for judges and owners; sample material must remain visibly labeled.

## Brand Commitments

Retain the VoiceShop product name and Kirana focus unless the user directs otherwise. Linear, Stripe, Raycast, Apple, and Wispr Flow are craftsmanship references, not interfaces to copy. Voice is central, but manual entry remains accessible.

## Evidence on Hand

The original prototype was imported in commit `ac2d333`. `server/parser.js`, `server/orders.js`, and `server/billing.js` contain working order logic. `server/samples.js` contains illustrative sample transcripts. There are no customer testimonials or live shop prices.

## Product Principles

1. Reach a correct bill quickly.
2. Show what was heard and what action will follow.
3. Ask before guessing or making consequential changes.
4. Make no-key and low-support browser paths useful.
5. Keep demo data visibly distinct from real shop work.

## Accessibility & Inclusion

Support keyboard use, visible focus, reduced motion, legible type on small screens, and Hindi/Devanagari text without clipping.
