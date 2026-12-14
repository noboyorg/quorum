# KRYPT TRADER — READ-ONLY PUBLISHED COPY

This is the publication-safe version of the Krypt Trader dashboard.
It is VIEW-ONLY by construction. Nothing in this package can execute a
trade, pause/resume/kill the bot, or change the bot in any way.

## What was removed vs the live build
- Pause / Resume / Kill Switch buttons — replaced with a "READ-ONLY" badge.
- BET WITH WHALE and Signals BUY buttons — disabled, labelled "(read-only)".
- Cancel-order card — replaced with a disabled notice.
- Command API settings card (endpoint + token entry) — removed entirely.
  No credential of any kind can be typed into this copy.
- All copy-paste botctl command fallbacks — removed.
- The botctl client itself refuses every command (throws, never fetches).
- Live 2-second polling — removed. The app loads the bundled snapshot
  ONCE and stamps it visibly: "SNAPSHOT AS OF <generated_at>".
- The botctl token, the Kalshi key, and the VM file paths are NOT in
  this package (verified by scanning the built bundle).

## Environment variables (hosted deploy)
Only the three public values in `.env.example`. Nothing else is needed,
and nothing secret must ever be entered — Vite embeds every VITE_*
variable into the JavaScript bundle, so anything named that way is public.

## Data snapshot
Data snapshot date: 2026-10-24 06:13 UTC (02:13 EDT) — the latest
krypt-data.json at build time. The app shows this date in its
"SNAPSHOT AS OF" badge. To refresh the numbers, rebuild from a newer
krypt-data.json.

## Legal
The full disclaimer is in the app footer + first-visit modal, and in
`legal-disclaimer.md` in the live project. It does not erase risk; it
lowers it. In particular: do not offer signals or follow-my-bot access
to others for money, and do not post performance screenshots publicly
without the past-performance line.

## The live build stays private
The trading-capable version lives only on the operator's VM
(v1-live + server.ts, token injected server-side, API on 127.0.0.1).
Never publish that one.
