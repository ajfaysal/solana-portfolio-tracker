# Demo script — Solana Portfolio Tracker (~2 minutes)

Record the live app (`npm run dev`, http://localhost:3000) at
1920×1080. No slides — everything below happens in the app.

## 0:00–0:15 — What it is

> "This is Solana Portfolio Tracker. Paste any Solana wallet address
> and it shows you the real holdings, live prices, total value, 24-hour
> change and top movers — no wallet connection, no sign-up."

Show the landing page: title, address input, the two public example
wallets.

## 0:15–0:50 — The big wallet

Click the **"Large holder · 72 SOL, 85 tokens"** example wallet
(`7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU`).

> "This is a well-known large public holder wallet. In a few seconds we
> get its real on-chain balances — 72 SOL — plus 85 token holdings."

Point at the three summary cards as they load: total value (~$4,700),
24h change, SOL balance. Scroll the holdings table: SOL first, then
the biggest priced tokens, then the long tail of unpriced ones.

> "Notice the honest part: most of these small tokens have no price
> anywhere, so the app says 'Price unknown' and leaves them out of the
> total instead of making a number up. The total is a lower bound."

## 0:50–1:20 — The exchange wallet and movers

Go back, click the **"Exchange wallet · 13 tokens"** example
(`9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin`).

> "A second wallet, a public exchange-associated one. Here the pricing
> really shows: 88 USDC at about a dollar, 4 GEOD, plus SOL."

Point at top movers: SOL, GEOD and USDC with their real 24h changes.
> "Movers come from live CoinGecko and GeckoTerminal data — nothing
> here is hard-coded."

## 1:20–1:45 — The invalid address

Clear the input, type `not-an-address`, submit.

> "And if you paste garbage, you get a clear error — not a crash, not
> a fake empty portfolio."

Show the error card, then type the truncated 42-character address
`9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVZRdeM2N` and show it failing the
same way: a Solana address must be 44 characters.

## 1:45–2:00 — Close

> "Solana Portfolio Tracker — Next.js, TypeScript, Tailwind, live
> Solana RPC plus CoinGecko and GeckoTerminal. Source on GitHub at
> github.com/ajfaysal/solana-portfolio-tracker. Built by MD Faysal
> Howlader."

End on the dashboard. Keep the whole video under 2 minutes; if a
lookup hits a free-tier rate limit on camera, say so on screen — it's
a real limitation, documented in the README — wait a minute and retry.
