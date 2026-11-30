# Habitlog AI

A mobile journaling application built with **React Native (Expo SDK 58)** and **TypeScript**, backed by a lightweight **Node / Express** server that proxies AI requests to Groq. Habitlog AI helps users build a consistent journaling habit, track their moods, and understand emotional patterns over time—storing entries locally in SQLite with optional, consent-gated AI insights.

```
habitlog-phase1/
├── mobile/     Expo app (React Native + SQLite + expo-router)
└── backend/    Express AI proxy (Node + TypeScript + Vitest)
```

---

## Quick start

### Prerequisites

| Tool | Version |
|---|---|
| Node.js | ≥ 20 |
| npm | ≥ 10 |
| Expo Go (iOS / Android) | latest — **see note below about reminders** |

> [!IMPORTANT]
> **Reminders require a development build.**  
> `expo-notifications` scheduled notifications do **not** work in Expo Go on Android (and are unreliable on iOS Expo Go). To use the reminder feature you must create a development build:
> ```bash
> cd mobile
> npx expo install expo-dev-client
> npx expo run:android   # or run:ios
> ```
> All other features (journal, AI mood analysis, ask, insights, export) work fully in Expo Go.

---

## Running the mobile app

```bash
cd mobile
npm install --legacy-peer-deps   # required on Windows due to react-dom peer dep
npx expo start                   # press 'a' for Android emulator / scan QR with Expo Go
npm run typecheck                 # TypeScript check (zero errors expected)
npm test                          # Jest (49 tests, all passing)
```

### Environment variables (mobile)

Create `mobile/.env` (not committed):

```env
# Base URL for the AI backend.
# Android emulator: use 10.0.2.2 instead of localhost
EXPO_PUBLIC_API_URL=http://10.0.2.2:3000
```

If `EXPO_PUBLIC_API_URL` is unset, the app works fully offline — AI features will show a clear network error.

---

## Running the backend

```bash
cd backend
npm install
cp .env.example .env    # then fill in GROQ_API_KEY
npm run dev             # tsx watch — restarts on changes
npm test                # Vitest (15 tests, all passing)
```

### Environment variables (backend)

Copy `.env.example` to `.env` and fill in:

```env
PORT=3000
GROQ_API_KEY=your_groq_api_key_here   # get one free at console.groq.com
GROQ_MODEL=llama-3.3-70b-versatile
AI_BASE_URL=https://api.groq.com/openai/v1
REQUEST_TIMEOUT_MS=15000
```

> [!CAUTION]
> **Never commit `.env`.** It is in `.gitignore` already. The server exits on startup if `GROQ_API_KEY` is missing.

---

## Running both together

Open two terminals:

```bash
# Terminal 1 — backend
cd backend && npm run dev

# Terminal 2 — mobile
cd mobile && npx expo start
```

On an Android emulator, set `EXPO_PUBLIC_API_URL=http://10.0.2.2:3000`.  
On a physical device, use your machine's local IP (e.g. `http://192.168.x.x:3000`).

---

## Project structure

### Mobile (`mobile/`)

```
src/
├── app/
│   ├── (tabs)/
│   │   ├── index.tsx        Dashboard — streaks, mood strip, recent entries
│   │   ├── journal.tsx      Entry list with search, filter, calendar
│   │   ├── insights.tsx     Week/Month trends, AI reflection, compare
│   │   ├── ask.tsx          Chat UI — question answering from journal
│   │   └── settings.tsx     Theme, reminders, AI consent, export, delete
│   ├── entry/
│   │   ├── new.tsx          New entry editor
│   │   └── [id].tsx         Edit / view entry with AI analysis
│   └── privacy.tsx          Privacy & data disclosure screen
├── components/
│   ├── insights/            Charts (mood trend, distribution, themes)
│   ├── journal/             EntryCard, EntryEditor, CalendarView, FilterSheet
│   └── ui/                  Design system: AppText, Button, Card, Chip, Screen, …
├── db/
│   ├── migrations.ts        Schema migrations (v1–v4)
│   ├── entries.ts           All repository functions (CRUD + chat + settings)
│   ├── EntriesContext.tsx   React context + hook (useEntries, useEntry)
│   └── types.ts             TypeScript interfaces for all DB rows
├── theme/                   Tokens (spacing, radius, palette light/dark), ThemeProvider
├── types.ts                 Shared types (Mood, etc.)
└── utils/
    ├── apiClient.ts         Typed HTTP client with timeout + network error handling
    ├── dates.ts             Date helpers (toDateKey, etc.)
    ├── export.ts            JSON + Markdown export via expo-file-system + expo-sharing
    ├── notifications.ts     Scheduled daily reminders via expo-notifications
    ├── retrieval.ts         On-device BM25-style entry retrieval for Ask feature
    ├── stats.ts             currentStreak, longestStreak, mood-per-day, etc.
    └── prompts.ts           Today's journal prompt generator
```

### Backend (`backend/src/`)

```
ai/
├── provider.ts     AIProvider interface + shared types
└── groq.ts         Groq implementation (JSON mode, timeout, retry, error mapping)
app.ts              Express app factory — all routes
config.ts           Env var validation (fails on missing key)
index.ts            Server entry point
__tests__/
└── api.test.ts     15 integration tests (Vitest + supertest)
```

---

## API endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Health check |
| `POST` | `/v1/analyze-entry` | AI mood + summary for one entry |
| `POST` | `/v1/themes` | Theme extraction from a batch of summaries |
| `POST` | `/v1/reflection` | Period reflection (2–3 observations + suggestion) |
| `POST` | `/v1/ask` | Answer a question grounded in provided entries |

All endpoints: rate-limited, 64 KB body cap, Zod input validation, Zod output validation (502 on invalid AI response — never fabricates).

---

## Features by phase

| Phase | Scope | Status |
|---|---|---|
| 1 | Setup, navigation, design system, screens | ✅ Done |
| 2 | SQLite, journaling CRUD, drafts, search, tags | ✅ Done |
| 3 | Dashboard, streaks, calendar, advanced search | ✅ Done |
| 4 | Backend + AI mood analysis, summaries, consent | ✅ Done |
| 5 | Insights, trends, charts, AI themes + reflection | ✅ Done |
| 6 | Ask Your Journal — chat UI, BM25 retrieval, citations | ✅ Done |
| 7 | Settings (reminders, export, delete all), privacy screen, error boundary, docs | ✅ Done |

---

## Test report

### What is tested (automated)

#### Mobile — Jest / jest-expo (32 tests, 3 suites)

| Suite | Tests | What is covered |
|---|---|---|
| `stats.test.ts` | 13 | `currentStreak` (today / yesterday / gap), `longestStreak`, entries-per-day, mood-per-day; edge cases: empty data, single entry, runs spanning midnight |
| `retrieval.test.ts` | 8 | BM25 keyword ranking, title boost, mood boost, date hints (today / yesterday / last week / named months), character cap trimming, date-filtered retrieval returns candidates even at score 0 |
| `entries.test.ts` | 11 | Migration runner (v1–v4 + idempotency), `createEntry` / `updateEntry` / `deleteEntry`, tag deduplication + transactionality, `listEntries` search (LIKE across title/body/tags), `saveDraft` / `getDraft` / `deleteDraft`, `getSetting` / `setSetting`, `saveChatMessage` / `listChatMessages` / `clearChatHistory` |

#### Backend — Vitest (15 tests, 1 suite)

| Group | Tests | What is covered |
|---|---|---|
| Health | 1 | `GET /health` returns 200 |
| Analyze | 4 | Valid analysis, missing text 400, too-long text 400, malformed AI JSON 502 |
| Themes | 3 | Valid themes, empty batch 400, hallucinated entryId filtered |
| Reflection | 2 | Valid reflection, missing fields 400 |
| Ask | 5 | Valid answer, empty question 400, empty-entries short-circuit (sufficientEvidence=false), hallucinated citation filtered, network timeout mapped to 503 |

### What is NOT tested (manual / integration only)

| Area | Reason |
|---|---|
| Expo push / local notifications | Requires a device or simulator with a real notification stack; cannot run in Jest |
| `expo-file-system` + `expo-sharing` export flow | Native modules — tested manually on device |
| Calendar UI, MoodStrip renders | No React Native testing renderer set up yet |
| Dark-mode visual correctness | Manual: toggle in Settings → all screens adapt via `useTheme()` |
| Touch target sizes | Manual: verified ≥ 44 × 44 pt on all primary actions |
| Android bundle / AAB | See "Android bundle" below |
| Offline AI error state | Manual: disable network → tap "Analyse mood" → clear network error message shown |
| Consent revocation mid-session | Manual: revoke consent in Settings → re-open Ask tab → consent modal reappears |

---

## Android bundle (verify locally)

> [!NOTE]
> Expo Go does not support `expo-notifications` scheduled triggers on Android.
> Use a development build or EAS Build for a full test.

```bash
# Check the JS bundle builds without errors (no EAS account needed)
cd mobile
npx expo export --platform android
```

For a full `.aab`:

```bash
npx eas build --platform android --profile preview --local
```

---

## Known limitations

1. **Reminders in Expo Go** — scheduled notifications require a development build (see top of README).
2. **Android emulator AI calls** — set `EXPO_PUBLIC_API_URL=http://10.0.2.2:3000`; `localhost` does not resolve inside the emulator.
3. **React 19 / react-dom peer conflict** — `npm install` on this project requires `--legacy-peer-deps`. This is caused by expo's transitive dependency on `react-dom@19.3.1` conflicting with the workspace `react@19.3.0`. No user-visible impact.
4. **expo-sqlite in Jest** — the SQLite module is ESM-only and cannot be statically imported in Jest. Tests use a `better-sqlite3`-backed mock that matches the `DatabaseAdapter` interface. Behaviour is equivalent but native SQLite edge cases (e.g. `PRAGMA foreign_keys`) are not exercised.
5. **AI accuracy** — mood and theme analysis quality depends on Groq / LLaMA model behaviour. The app always validates AI output via Zod before storing it; invalid responses return a 502 error and nothing is written.
6. **No end-to-end encryption** — the SQLite database file is not encrypted. On iOS it is protected by the system data-protection class; on Android it is in the app's private storage. For medical or highly sensitive journaling, consider adding SQLCipher.
7. **Export shares only JSON** — the Markdown file is written to the cache directory but only the JSON is shared via the system share sheet. The Markdown can be found in the app cache if accessed via a file manager.

---

## App icon and splash screen

The app ships with a default Expo-generated icon (`assets/icon.png`) and adaptive Android icons. To replace them:

1. Replace `assets/icon.png` (1024 × 1024 px, PNG, no rounded corners — the OS applies the shape).
2. Replace `assets/android-icon-foreground.png` (foreground layer, transparent background, safe zone in centre 66%).
3. Replace `assets/android-icon-background.png` (solid or gradient background layer).
4. Replace `assets/splash-icon.png` for the splash screen.
5. Run `npx expo prebuild` to regenerate native assets.

---

## Contributing

1. Run `npm run typecheck` and `npm test` in both `mobile/` and `backend/` before committing.
2. Never commit `.env`.
3. All AI prompts must include the non-clinical disclaimer.
4. New migrations must increment `PRAGMA user_version` and be added to `migrations.ts` in order.
