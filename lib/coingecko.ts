/**
 * lib/coingecko.ts — public CoinGecko REST client (no key required).
 *
 * - Base: https://api.coingecko.com/api/v3
 * - Optional key: env COINGECKO_API_KEY, sent as `x-cg-demo-api-key`
 *   only when set. Never hardcoded, never logged.
 * - Rate limits (HTTP 429) surface as CoinGeckoError — the caller turns
 *   that into a clear message for the user.
 * - No prices are ever invented: a missing field comes back as null.
 */

export class CoinGeckoError extends Error {
  status: number;
  retryAfterSeconds: number | null;
  constructor(message: string, status: number, retryAfterSeconds: number | null = null) {
    super(message);
    this.name = "CoinGeckoError";
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const COINGECKO_BASE = "https://api.coingecko.com/api/v3";

function apiKeyHeader(): Record<string, string> {
  const key = process.env.COINGECKO_API_KEY;
  return key ? { "x-cg-demo-api-key": key } : {};
}

async function fetchJson(url: string, source: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: "application/json", ...apiKeyHeader() },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    throw new CoinGeckoError(
      `${source} is unreachable (${err instanceof Error ? err.message : "network error"}). Check your connection and try again.`,
      0,
    );
  }
  if (res.status === 429) {
    const retryAfter = res.headers.get("retry-after");
    throw new CoinGeckoError(
      "CoinGecko rate limit reached (HTTP 429). The free public API allows only a few calls per minute — please wait a minute and try again.",
      429,
      retryAfter ? Number(retryAfter) : null,
    );
  }
  if (!res.ok) {
    throw new CoinGeckoError(
      `${source} returned HTTP ${res.status}. The upstream API may be down.`,
      res.status,
    );
  }
  return res.json() as Promise<unknown>;
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export interface TokenPrice {
  priceUsd: number | null;
  change24hPct: number | null;
}

/**
 * Single-mint price lookup (CoinGecko free tier allows only 1 contract
 * address per /simple/token_price request — error 10012 — so this is a
 * fallback for a few mints only, not the bulk path. Bulk SPL pricing
 * lives in lib/geckoterminal.ts). Returns nulls when unknown.
 */
export async function getTokenPriceSingle(
  mint: string,
): Promise<TokenPrice | null> {
  const url =
    `${COINGECKO_BASE}/simple/token_price/solana` +
    `?contract_addresses=${encodeURIComponent(mint)}` +
    `&vs_currencies=usd&include_24hr_change=true`;
  try {
    const data = (await fetchJson(url, "CoinGecko")) as Record<
      string,
      { usd?: unknown; usd_24h_change?: unknown }
    >;
    const v = data[mint];
    if (!v) return null;
    return { priceUsd: num(v.usd), change24hPct: num(v.usd_24h_change) };
  } catch {
    return null;
  }
}

/** SOL price + 24h change via /simple/price?ids=solana. */
export async function getSolPrice(): Promise<TokenPrice> {
  const url =
    `${COINGECKO_BASE}/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true`;
  const data = (await fetchJson(url, "CoinGecko")) as {
    solana?: { usd?: unknown; usd_24h_change?: unknown };
  };
  return {
    priceUsd: num(data.solana?.usd),
    change24hPct: num(data.solana?.usd_24h_change),
  };
}

export interface TokenMeta {
  name: string | null;
  symbol: string | null;
  /** 24h price change in percent, when CoinGecko reports it. */
  change24hPct: number | null;
}

/**
 * Name/symbol (+ 24h change) for a Solana mint via
 * /coins/solana/contract/{mint}. Returns nulls (not an error) when
 * CoinGecko does not know the mint. Throws only on rate-limit /
 * upstream failure, so the caller can decide whether to fail the
 * whole request or fall back to mint-only display.
 */
export async function getTokenMeta(mint: string): Promise<TokenMeta> {
  const url = `${COINGECKO_BASE}/coins/solana/contract/${encodeURIComponent(mint)}`;
  const data = (await fetchJson(url, "CoinGecko")) as {
    name?: unknown;
    symbol?: unknown;
    market_data?: { price_change_percentage_24h?: unknown };
  };
  return {
    name: typeof data.name === "string" ? data.name : null,
    symbol:
      typeof data.symbol === "string" ? data.symbol.toUpperCase() : null,
    change24hPct: num(data.market_data?.price_change_percentage_24h),
  };
}

/**
 * Names/symbols for several mints, with a small concurrency limit and a
 * pause between batches to respect the free tier. A single mint failing
 * (404 / unknown) never fails the batch — it just stays unknown.
 * If the whole batch hits a rate limit, the error propagates so the
 * caller can show the rate-limit message instead of silently dropping
 * every name.
 */
export async function getTokenMetas(
  mints: string[],
  concurrency = 3,
): Promise<Record<string, TokenMeta>> {
  const out: Record<string, TokenMeta> = {};
  for (let i = 0; i < mints.length; i += concurrency) {
    const chunk = mints.slice(i, i + concurrency);
    const results = await Promise.all(
      chunk.map(async (mint) => {
        try {
          return { mint, meta: await getTokenMeta(mint) };
        } catch (err) {
          if (err instanceof CoinGeckoError && err.status === 429) throw err;
          return { mint, meta: { name: null, symbol: null, change24hPct: null } };
        }
      }),
    );
    for (const { mint, meta } of results) out[mint] = meta;
    if (i + concurrency < mints.length) {
      await new Promise((r) => setTimeout(r, 350));
    }
  }
  return out;
}

export function coinPageUrl(id: string): string {
  return `https://www.coingecko.com/en/coins/${encodeURIComponent(id)}`;
}
