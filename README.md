# Test Yourself — Real-Exam Photo-to-Test Maker & Strict Answer-Sheet Grader (PWA)

A mobile-first React + TypeScript + Vite + Tailwind CSS v4 + Dexie PWA with a secure Vercel serverless vision proxy (`/api/`).

- **Display Name:** Test Yourself
- **Package / Repo Name:** `test-yourself`
- **Banner / PDF Header:** `TEST YOURSELF`

## Features
- **Authentic Printed Board Layout (`RealPaperSheet`):** Centered `TEST YOURSELF` banner, editable subtitle, Class/Section, Subject, Date, Time, Max Marks, Student Name & Roll No. strip, boxed General Instructions, Section A–E headers, and right-aligned `[Marks]` tags.
- **Photo Upload & Canvas Compression:** Multi-photo gallery/camera capture, page reordering, 90° rotation, grayscale/ink contrast boost, and live `3.8 MB` payload budget bar with Two-Step Notes fallback.
- **Do Test → Done Test → Strict Checker Workflow:**
  - Live wall-clock countdown timer with Play/Pause, Reset, `+5 Min`, synthesized Web Audio chimes, and locked Answer Key.
  - Sticky bottom **Done Test** button + end-of-paper **Done Test** button (and automatic `00:00` trigger).
  - Instant **Test Completed — Choose Next Step** hub with 3 cards: Strict Checker (Upload Answer Photos), Check Grade & Answer Key (Self-Check), and Print Paper / Result Card.
- **Strict Checker Default (`STRICT_BOARD`):** Marks strictly like a real board examiner against marking points, returning earned/missed reasons, Grade Stamp (`14.5 / 20 • 72.5% • Grade B+`), manual per-question overrides, and 1-tap **Retest Weak Topics**.
- **TV Dark Mode:** Obsidian `#05070B` palette, 100%–200% zoom, Focus Card & Board Scroll layouts, Screen Wake Lock, and keyboard/TV remote bindings.
- **Demo Mode Out of the Box:** Ships with 2 realistic sample papers and 1 sample Strict Checker `GradedReport`.

## Local Development

```bash
npm install
npm run dev
```

For full serverless `/api/*` execution locally, install the Vercel CLI (`npm i -g vercel`) and run:

```bash
vercel dev
```

To verify TypeScript strict checking and production build:

```bash
npm run typecheck
npm run build
```

## Vercel Deployment (Including Mobile / Termux + GitHub)

1. Push this repository (`test-yourself`) to GitHub.
2. Import the repo in Vercel (Framework Preset: **Vite**).
3. Add the following **Environment Variables** in Vercel Project Settings (do NOT prefix with `VITE_`):
   - `VISION_PROVIDER` = `gemini` (or `openai-compatible`)
   - `VISION_API_KEY` = your server-side API key
   - `VISION_MODEL` = current vision-capable model ID (e.g., `gemini-2.5-flash`)
   - `APP_PASSCODE` = *(optional)* shared passcode to protect your public link
   - `MAX_IMAGES_PER_REQUEST` = `8`
4. Deploy. `vercel.json` routes `/api/*` to serverless functions and SPA refreshes cleanly to `/index.html`.

## Troubleshooting

- **HTTP 413 (Payload Too Large):** Switch compression preset to `Compact (Many Pages)` or enable **Preview Extracted Topics First** (Two-Step Notes Mode) to split large chapters into smaller batches.
- **HTTP 401 (Invalid Passcode):** Enter the matching `APP_PASSCODE` inside **Settings → Optional Shared App Passcode**.
- **HTTP 429 (Quota / Rate Limit):** Wait ~60 seconds and retry, or reduce pages per request.
- **HTTP 504 (Timeout):** Use Two-Step Notes Mode or fewer photos per batch.
- **No API Key Configured:** The app automatically runs in **DEMO MODE** so you can explore Do Test, Locked Key, Done Test Hub, TV Mode, A4 Print, and Strict Checker report preview immediately.
