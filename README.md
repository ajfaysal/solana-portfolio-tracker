# Solana Portfolio Tracker

Paste any Solana wallet address and see its real holdings with live
prices: total portfolio value in USD, value-weighted 24h change, top
movers, and a full holdings table. No invented prices — a token no
price source knows is shown as **price unknown** and excluded from the
total.

Built by **MD Faysal Howlader** ([@ajfaysal](https://github.com/ajfaysal),
Solana / Web3 developer, Bangladesh) as a portfolio showcase project.

## What it does

1. You paste a Solana wallet address (or tap one of the public example
   wallets on the page).
2. The server reads the wallet's native SOL balance and all of its SPL
   and Token-2022 token accounts from the Solana public RPC.
3. It prices SOL with CoinGecko and SPL tokens with GeckoTerminal
   (see "How pricing works" below), looks up names/symbols for the
   top-priced holdings, and returns the portfolio.
4. The dashboard shows:
   - **Total portfolio value (USD)** — priced holdings only
   - **24h change** — value-weighted across priced holdings
   - **SOL balance** with live SOL price and 24h change
   - **Top gainers / top losers (24h)**
   - **Holdings table** — token, balance, price, 24h change, value,
     with unpriced tokens clearly marked "Price unknown"

## Run

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build — verified passing 2026-12-10
npm start          # serve the production build
```

No API key is required — the public CoinGecko, GeckoTerminal and
Solana RPC endpoints work without one. Copy `.env.example` to
`.env.local` only if you have a CoinGecko key (raises rate limits) or
a dedicated RPC endpoint to use.

## Tech stack

- **Next.js 14** (App Router) + **React 18** + **TypeScript**
- **Tailwind CSS 3**
- **@solana/web3.js** — read-only RPC access (balances, parsed token
  accounts). Nothing in this app signs, sends, or pays for a
  transaction.

## How CoinGecko is used

CoinGecko data comes from the public REST API at
`https://api.coingecko.com/api/v3` (optional key via `COINGECKO_API_KEY`,
sent as `x-cg-demo-api-key` only when set, never hardcoded) —
`lib/coingecko.ts`:

- `GET /simple/price?ids=solana` — SOL price + 24h change.
- `GET /coins/solana/contract/{mint}` — name, symbol and 24h change
  for the top-priced holdings (max 15 per lookup, to respect the free
  tier).
- `GET /simple/token_price/solana` — single-mint fallback only. The
  free tier currently allows **one contract address per request**
  (error `10012`), so it cannot be the bulk pricing path — see
  `docs/TEST_RESULTS.md` for how this was found and fixed.

Rate limits (HTTP 429) surface as a clear error message instead of a
blank page or a guessed price.

Data by CoinGecko — https://www.coingecko.com

## How pricing works (GeckoTerminal)

SPL token prices come from the public GeckoTerminal API at
`https://api.geckoterminal.com/api/v2` (`lib/geckoterminal.ts`):

- `GET /networks/solana/tokens/multi/{addr1,addr2,…}` — up to 30
  mints per call, price in USD per mint. Mints GeckoTerminal doesn't
  know are simply absent from the result (price unknown).
- GeckoTerminal's token endpoints return a price but **no 24h change**,
  so SPL 24h changes are filled in from CoinGecko's contract lookup
  above where available. Holdings whose 24h change is still unknown
  show "—" and don't move the weighted 24h figure.

## How Solana is used

`lib/solana.ts` / `lib/portfolio.ts`, public mainnet-beta RPC
`https://api.mainnet-beta.solana.com` (override with
`NEXT_PUBLIC_SOLANA_RPC_URL`):

- `getBalance` — native SOL balance.
- `getParsedTokenAccountsByOwner` with both the SPL Token program
  (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`) and the Token-2022
  program (`TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb`) — all
  non-zero token accounts.
- Address validation is a real `PublicKey` round-trip check: an
  invalid address returns HTTP 400 with a plain-English explanation,
  never a stack trace.

## API contract

`POST /api/portfolio` `{address: string}` →
`{address, solBalance, solPriceUsd, solChange24hPct, solValueUsd,
holdings[], totalValueUsd, pricedValueUsd, change24hPct,
pricedHoldings, unpricedHoldings, tokenAccountCount, topGainers[],
topLosers[], fetchedAt, sources[]}`.

- `holding` = `{mint, symbol, name, amount, decimals, priceUsd,
  change24hPct, valueUsd}` — `priceUsd` / `valueUsd` are `null` when
  unpriced; `symbol` / `name` are `null` when unidentified.
- `400` invalid / empty address, `429` RPC rate limit, `502`
  upstream (CoinGecko / GeckoTerminal / RPC) unavailable.
- `totalValueUsd` is `null` only when nothing is priced at all; with
  unpriced holdings present it is a **lower bound** — the UI says so.

`GET /api/health` → `{status: "ok", coingecko: {mode: "public"|"key"},
rpc: "https://api.mainnet-beta.solana.com"}`.

## Screenshots

Pending — no screenshots are included yet. Planned shots, to be taken
from the live app at 1920×1080 and saved under `public/screenshots/`:

1. `01-dashboard.png` — landing page, address input, example wallets.
2. `02-wallet-a-result.png` — large-holder wallet: $4,728 total, 85
   holdings, SOL + top priced tokens.
3. `03-wallet-b-result.png` — exchange wallet: USDC + GEOD priced,
   top movers with SOL / GEOD / USDC.
4. `04-invalid-address.png` — invalid address error state.
5. `05-mobile.png` — dashboard at mobile width.

Do not fabricate screenshots — take them from the running app.

## Known limitations

- **Unpriced tokens are common.** Large / old wallets hold many
  dust and airdropped tokens no price source tracks. In the live test
  of the 85-token wallet, 68 holdings were unpriced, so the total is a
  lower bound. The app says this on the page.
- **SPL 24h change is partial.** GeckoTerminal gives prices but no
  24h change; CoinGecko fills it in only for the top 15 priced
  holdings, and only when CoinGecko knows the mint. If those lookups
  hit CoinGecko's rate limit, SPL movers fall back to SOL-only —
  prices and totals are unaffected (observed in testing).
- **Free-tier rate limits are real.** The public Solana RPC, CoinGecko
  and GeckoTerminal all rate-limit aggressively. Back-to-back lookups
  of big wallets can return a clear 429 message — wait a minute and
  retry, or set a CoinGecko key / dedicated RPC in `.env.local`.
- **Token identity is best-effort.** Names/symbols come from CoinGecko;
  unknown mints show as "Unknown token" with a truncated mint address.
  Impostor mints exist (a USDT-lookalike mint was observed in testing
  — see `docs/TEST_RESULTS.md`); the app never claims a token is
  something it isn't, it only reports what the sources return.
- **No history / no alerts.** This is a point-in-time snapshot: one
  lookup = one moment's prices. No portfolio history, no price alerts,
  no wallet connection — paste an address, that's all.
- **Not financial advice.** Prices are live market data for
  information only.

## Structure

- `app/page.tsx` — dashboard: lookup form, summary cards, movers,
  holdings table, error / loading states
- `app/layout.tsx` — shell, title, attribution footer
- `app/api/portfolio/route.ts`, `app/api/health/route.ts` — backend routes
- `lib/` — `solana.ts` (RPC + validation), `coingecko.ts` (SOL price,
  token metadata), `geckoterminal.ts` (SPL prices),
  `portfolio.ts` (assembly, totals, movers), `format.ts`
- `docs/TEST_RESULTS.md` — live test results (2 real wallets, invalid
  addresses, raw JSON responses in `docs/test-walletA.json` /
  `docs/test-walletB.json`)
- `DEMO_SCRIPT.md` — ~2-minute demo script

## Suggested GitHub repo

**`solana-portfolio-tracker`** — public repo under
[`github.com/ajfaysal`](https://github.com/ajfaysal), e.g.
`github.com/ajfaysal/solana-portfolio-tracker`. (Not created or pushed
yet — this folder is prepared locally only.)
