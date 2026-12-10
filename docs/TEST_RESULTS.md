# Test results — Solana Portfolio Tracker

Tested **2026-12-10, ~05:19–05:28 UTC** (11:19–11:28 Dhaka), live app
via `npm run dev` on port 3101, public Solana RPC + public CoinGecko
and GeckoTerminal APIs, no API key. All figures below are the real API
responses at that time; prices move constantly — do not quote them as
fixed. Raw JSON responses are saved alongside this file:
`docs/test-walletA.json`, `docs/test-walletB.json`.

## Wallet A — large public holder wallet — success

Address: `7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU`
(well-known large public holder wallet; no ownership claimed beyond
that). Final run `2026-12-10T05:28:17Z`, HTTP 200 in ~5.3s.

- **Total portfolio value: $4,728.14** (priced holdings only)
- **24h change (value-weighted): +2.25%**
- **SOL: 72.043437245 @ $60.88 = $4,386.00** (+2.25% 24h)
- **85 SPL holdings, 91 token accounts found on chain; 18 priced
  (17 SPL + SOL), 68 unpriced** — unpriced holdings excluded from the
  total, so $4,728.14 is a lower bound
- Top priced SPL holdings:
  - Unidentified token, mint `7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU`
    (same string as the wallet address): 1,223,658.39 @ $0.00021767 =
    **$266.35**
  - **USDC** `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`: 44.449402
    @ $1.00127 = **$44.51**
  - Unidentified token, mint `Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB`:
    30.025208 @ $1.00459 = **$30.16** — see the impostor-mint note below
  - Unidentified token, mint `CASHx9KJUStyftLFWGvEVf59SGeG9sh5FfcnZMVPCASH`:
    1 @ $1.00110 = **$1.00**
  - Remaining priced holdings are dust ($0.05 and below each)
- Top movers in this run: **SOL only (+2.25%)**. SPL 24h changes came
  back null because the CoinGecko contract lookups for the top-15
  priced holdings hit CoinGecko's free-tier rate limit in this run, so
  names/24h fell back to unknown/null while prices and the total (from
  GeckoTerminal + CoinGecko SOL price) were unaffected. The wallet B
  run below shows the full movers path working.

Earlier runs of the same wallet, for comparison: 05:19 UTC (before the
pricing fix) total **$4,383.84** — SOL only, all 85 SPL holdings
unpriced; 05:24 UTC total **$4,723.06**, SOL $60.81. SOL price moved
$60.81 → $60.88 between runs.

## Wallet B — public exchange-associated wallet — success

Address: `9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin`
(commonly identified as an exchange hot wallet; no ownership claimed
beyond that). Final run `2026-12-10T05:26:42Z`, HTTP 200 in ~3.4s.

- **Total portfolio value: $99.33**
- **24h change (value-weighted): +0.27%**
- **SOL: 0.168992746 @ $60.84 = $10.28** (+2.30% 24h)
- **13 SPL holdings, 17 token accounts; 4 priced (3 SPL + SOL),
  10 unpriced**
- Priced SPL holdings:
  - **USDC** `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`: 88.089996
    @ $1.00127 = **$88.20** (+0.01% 24h)
  - **GEOD (Geodnet)** `7JA5eZdCzztSfQbJvS8aVVxMFfd81Rs9VvwnocV1mKHu`:
    4 @ $0.18130 = **$0.73** (+1.77% 24h)
  - Unidentified token, mint `DBAg9ut7wgabf4wahzTQGF2UtYHuh6WHVy4UW4MNgHRs`:
    30,100 @ $0.00000406 = **$0.12** (24h unknown)
- Top gainers: SOL +2.30%, GEOD +1.77%, USDC +0.01%. Top losers: the
  same three in reverse (all three priced holdings were up).

## Negative cases — all correct

- `not-an-address` → **HTTP 400**,
  `"not-an-address" is not a valid Solana wallet address. A Solana
  address is a 44-character base58 string — check for typos or a
  missing character and try again.`
- `9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVZRdeM2N` (42 characters — a
  commonly misremembered/truncated address) → **HTTP 400**, same
  message. This address is invalid as a public key; it was not used
  as a test wallet.
- Empty address `{}` → **HTTP 400**, `"Provide a Solana wallet address."`
- `GET /` → **200**, renders the title
  "Solana Portfolio Tracker — Wallet holdings, live prices, 24h change"
  and the "Track wallet" button.
- `GET /api/health` → **200**,
  `{"status":"ok","coingecko":{"mode":"public"},"rpc":"https://api.mainnet-beta.solana.com"}`.

## Bug found and fixed during testing

The first build priced SPL tokens with CoinGecko's
`/simple/token_price` in batches. Both wallets then showed only SOL
priced (wallet A $4,383.84, wallet B $10.28) — including 88 USDC
showing "Price unknown". Direct check of the CoinGecko endpoint
returned error `10012`: *"Number of contract addresses in the request
exceeds the allowed limit of 1 contract address."* The free tier now
allows only **one** contract address per `token_price` request.

Fix: SPL prices now come from GeckoTerminal's multi-token endpoint
(up to 30 mints per call), with CoinGecko single-mint `token_price`
kept only as a fallback for the first 10 holdings if GeckoTerminal is
down. After the fix, wallet B went from $10.28 to $99.33 (USDC $88.20
now priced) and wallet A from $4,383.84 to $4,728.14.

## Other observations recorded during testing

- **GeckoTerminal token endpoints return a price but no 24h change.**
  Verified directly: `GET /networks/solana/tokens/EPjFWdd5…` returns
  `price_usd: 1.0012700625` with no `price_change_percentage` field at
  all. SPL 24h changes are therefore filled in from CoinGecko's
  contract lookup for the top 15 priced holdings; anything else shows
  "—".
- **Rate limits are real and were hit.** A direct GeckoTerminal call
  returned HTTP 429 after several test lookups, and the public Solana
  RPC returned 429 on `getTokenLargestAccounts` during wallet
  discovery. The app surfaces these as clear messages (429/502)
  instead of failing silently; waiting ~60s between test runs was
  enough to proceed.
- **Impostor mint observed.** Wallet A holds 30.03 units of mint
  `Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB`, priced ~$1.00 by
  GeckoTerminal. The real USDT mint ends `…NYb`; this one ends
  `…NYB`. It is **not** labelled USDT anywhere in the app — it shows
  as "Unknown token" with its full mint available on hover. (Its
  CoinGecko contract lookup returns nothing, as expected.)
- **Wallet A's token count grew between probes.** An early RPC probe
  (classic SPL program only) found 73 non-zero token accounts; the app
  (SPL + Token-2022) finds 91 accounts / 85 non-zero holdings. The
  difference is Token-2022 accounts plus normal wallet activity, not
  a counting error.

## Build

- `npm install` — 159 packages, clean.
- `npm run build` — verified passing 2026-12-10 05:27 UTC (Next.js
  14.2.5, 4 routes: `/`, `/_not-found`, `/api/portfolio`,
  `/api/health`). One build failure occurred during development (a
  stale type annotation for the token-metadata map after the 24h-change
  fix) and was fixed before the final build.
- `npm run dev` — verified serving on port 3101 (port 3000 was in use
  in the test environment); `GET /` 200, `GET /api/health` 200.
- `npm run dev` on the default port 3000 is what the README documents;
  the port-3101 runs above were the same server with `PORT=3101`.

## Screenshots

None saved. No headless browser was available in the build
environment. Planned shots are listed in README.md — take them from
the live app, do not fabricate them.
