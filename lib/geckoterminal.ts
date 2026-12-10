/**
 * lib/geckoterminal.ts — GeckoTerminal public API (no key required).
 *
 * Used for SPL token prices because CoinGecko's free
 * /simple/token_price endpoint currently allows only ONE contract
 * address per request (error 10012) — batching 50 mints fails, and
 * one call per mint would take a large wallet far past the free
 * rate limit. GeckoTerminal's multi-token endpoint accepts up to 30
 * addresses per call.
 *
 * - Base: https://api.geckoterminal.com/api/v2
 * - No prices are ever invented: a mint GeckoTerminal does not know
 *   is simply absent from the result (price unknown).
 */

export class GeckoTerminalError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "GeckoTerminalError";
    this.status = status;
  }
}

const GT_BASE = "https://api.geckoterminal.com/api/v2";

export interface TokenPrice {
  priceUsd: number | null;
  change24hPct: number | null;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

async function fetchJson(url: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    throw new GeckoTerminalError(
      `GeckoTerminal is unreachable (${err instanceof Error ? err.message : "network error"}). Check your connection and try again.`,
      0,
    );
  }
  if (res.status === 429) {
    throw new GeckoTerminalError(
      "GeckoTerminal rate limit reached (HTTP 429). Please wait a minute and try again.",
      429,
    );
  }
  if (!res.ok) {
    throw new GeckoTerminalError(
      `GeckoTerminal returned HTTP ${res.status}. The upstream API may be down.`,
      res.status,
    );
  }
  return res.json() as Promise<unknown>;
}

/**
 * Batch price lookup for Solana mints (up to 30 per call).
 * GET /networks/solana/tokens/multi/{addr1,addr2,...}
 * Mints GeckoTerminal does not know are absent from the map.
 */
export async function getTokenPrices(
  mints: string[],
): Promise<Record<string, TokenPrice>> {
  const out: Record<string, TokenPrice> = {};
  if (mints.length === 0) return out;
  for (let i = 0; i < mints.length; i += 30) {
    const chunk = mints.slice(i, i + 30);
    const url = `${GT_BASE}/networks/solana/tokens/multi/${chunk
      .map(encodeURIComponent)
      .join(",")}`;
    const data = (await fetchJson(url)) as {
      data?: Array<{
        attributes?: {
          address?: unknown;
          price_usd?: unknown;
          price_change_percentage?: { h24?: unknown };
        };
      }>;
    };
    for (const item of data.data ?? []) {
      const a = item.attributes ?? {};
      const address = typeof a.address === "string" ? a.address : null;
      if (!address) continue;
      out[address] = {
        priceUsd: num(a.price_usd),
        change24hPct: num(a.price_change_percentage?.h24),
      };
    }
  }
  return out;
}
