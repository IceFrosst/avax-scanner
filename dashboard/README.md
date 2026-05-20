# AVAX Token Scanner Dashboard

A real-time web dashboard for monitoring new token launches on the Avalanche C-Chain. Pairs with the [avax-token-scanner](https://github.com/IceFrosst/avax-token-scanner) Node.js scanner — detections appear in the feed the moment they hit the chain.

---

## Features

- **Live detection feed** — Supabase Realtime pushes every new detection instantly, no refresh needed
- **Watchlist** — add/remove token symbols; scanner and cron only alert on watchlisted tokens
- **Liquidity enrichment** — DexScreener API fills in USD liquidity for each detected token
- **Vercel Cron** — `/api/cron/scan` runs every minute, polling DexScreener's latest token profiles
- **Scanner webhook** — the Node.js scanner POSTs detections directly via `/api/detections`
- **Stats bar** — total detections, today's count, unique symbols at a glance
- **Dark UI** — zero-config dark theme, green accent, works on mobile

---

## Architecture

```
Avalanche C-Chain
       │
       ▼
avax-token-scanner (Node.js)        DexScreener API
  • watches every block               • /token-profiles/latest/v1
  • Deploy + Mint detection           │
  • DexScreener liquidity lookup      │
       │                              │
       │ POST /api/detections         │ GET /api/cron/scan (every 1 min)
       ▼                              ▼
┌─────────────────────────────────────────────┐
│          Next.js API Routes (Vercel)         │
│  /api/detections   /api/watchlist            │
│  /api/cron/scan                              │
└───────────────┬─────────────────────────────┘
                │ insert / select
                ▼
          Supabase (PostgreSQL)
            detections table
            watchlist table
                │
                │ Realtime subscription
                ▼
          Browser (React)
            Live feed updates
```

---

## Setup

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com)
2. Open **SQL Editor** and run `supabase/schema.sql`
3. Note your **Project URL**, **anon key**, and **service_role key**

### 2. Environment Variables

Copy `.env.local.example` → `.env.local` and fill in:

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
CRON_SECRET=any-long-random-string
SCANNER_SECRET=any-long-random-string
DISCORD_WEBHOOK=https://discord.com/api/webhooks/...
IFTTT_KEY=your-ifttt-key
IFTTT_EVENT=token_launched
```

### 3. Deploy to Vercel

```bash
npx vercel --prod
```

Set the same env vars in **Vercel → Project → Settings → Environment Variables**.

The `vercel.json` already configures a cron job at `* * * * *` (every minute).

### 4. Connect the Node.js Scanner

In `avax-token-scanner/.env`:

```
SCANNER_WEBHOOK_URL=https://your-vercel-app.vercel.app/api/detections
SCANNER_SECRET=same-secret-as-above
```

The scanner will POST every new detection to the dashboard, which stores it in Supabase and triggers the realtime feed.

---

## Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## API Reference

### `GET /api/detections`
Returns latest detections (default 100, max 500).

| Param | Type | Description |
|---|---|---|
| `limit` | number | Max results |
| `symbol` | string | Filter by symbol |

### `POST /api/detections`
Ingest a detection from the scanner.

Header: `x-scanner-secret: <SCANNER_SECRET>`

Body:
```json
{
  "symbol": "PEPE",
  "address": "0xabc...",
  "source": "Deploy",
  "block_number": 12345678,
  "tx_hash": "0xdef...",
  "liquidity_usd": 42000
}
```

### `GET /api/cron/scan`
Polls DexScreener for new tokens matching the watchlist. Called by Vercel Cron every minute.

Header: `Authorization: Bearer <CRON_SECRET>`
