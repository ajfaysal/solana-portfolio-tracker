/**
 * lib/portfolio.ts — assemble a portfolio from on-chain balances +
 * live prices. No fabricated data: a holding without a price keeps
 * priceUsd/change24hPct null and valueUsd null, and is excluded from
 * the total and from the weighted 24h change.
 *
 * Price sources: SOL via CoinGecko /simple/price; SPL tokens via
 * GeckoTerminal multi-token endpoint (CoinGecko's free token_price
 * endpoint allows only 1 contract address per request, error 10012).
 */
import {
  getOnChainPortfolio,
  SolanaError,
  shortAddress,
} from "@/lib/solana";
import {
  CoinGeckoError,
  getSolPrice,
  getTokenMetas,
  getTokenPriceSingle,
  type TokenMeta,
} from "@/lib/coingecko";
import {
  GeckoTerminalError,
  getTokenPrices as getGeckoTerminalPrices,
} from "@/lib/geckoterminal";

export interface Holding {
  mint: string;
  symbol: string | null;
  name: string | null;
  amount: number;
  decimals: number;
  priceUsd: number | null;
  change24hPct: number | null;
  valueUsd: number | null;
}

export interface Mover {
  mint: string;
  symbol: string | null;
  name: string | null;
  priceUsd: number | null;
  change24hPct: number;
  valueUsd: number | null;
}

export interface Portfolio {
  address: string;
  solBalance: number;
  solPriceUsd: number | null;
  solChange24hPct: number | null;
  solValueUsd: number | null;
  holdings: Holding[]; // SPL holdings, highest value first (unknown-price last)
  totalValueUsd: number | null;
  pricedValueUsd: number;
  change24hPct: number | null; // value-weighted, priced holdings only
  pricedHoldings: number;
  unpricedHoldings: number;
  tokenAccountCount: number;
  topGainers: Mover[];
  topLosers: Mover[];
  fetchedAt: string;
  sources: string[];
}

/** Well-known mints whose name/symbol are protocol constants, used only
 *  as a display fallback when CoinGecko has no metadata for them. Prices
 *  still always come from CoinGecko. */
const KNOWN_MINTS: Record<string, { symbol: string; name: string }> = {
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: {
    symbol: "USDC",
    name: "USD Coin",
  },
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYb: {
    symbol: "USDT",
    name: "Tether USD",
  },
  So11111111111111111111111111111111111111112: {
    symbol: "WSOL",
    name: "Wrapped SOL",
  },
};

export async function getPortfolio(address: string): Promise<Portfolio> {
  const onChain = await getOnChainPortfolio(address);
  const fetchedAt = new Date().toISOString();

  // Prices first (one batched call for SPL, one for SOL).
  let solPrice;
  try {
    solPrice = await getSolPrice();
  } catch (err) {
    if (err instanceof CoinGeckoError && err.status === 429) throw err;
    // SOL price failing should not hide the whole wallet: keep null and
    // let the UI say the price is unknown.
    solPrice = { priceUsd: null, change24hPct: null };
  }

  const mints = onChain.holdings.map((h) => h.mint);
  let prices: Record<string, { priceUsd: number | null; change24hPct: number | null }> = {};
  try {
    prices = await getGeckoTerminalPrices(mints);
  } catch (err) {
    if (err instanceof GeckoTerminalError && err.status === 429) throw err;
    // GeckoTerminal down: fall back to CoinGecko single-mint lookups
    // for the first 10 holdings by balance (the free tier allows only
    // 1 address per token_price request, so a full-wallet fallback
    // would take far too long). Anything still unpriced stays unknown.
    prices = {};
    for (const h of onChain.holdings.slice(0, 10)) {
      const p = await getTokenPriceSingle(h.mint);
      if (p) prices[h.mint] = p;
      await new Promise((r) => setTimeout(r, 400));
    }
  }

  // Names/symbols only for holdings that have a price (or the largest
  // unpriced ones), capped so a 70-token wallet does not hammer the
  // free tier. Failures here never fail the portfolio — the mint is
  // shown truncated instead.
  const withPrice = onChain.holdings
    .filter((h) => prices[h.mint]?.priceUsd != null)
    .sort(
      (a, b) =>
        (prices[b.mint]?.priceUsd ?? 0) * b.amount -
        (prices[a.mint]?.priceUsd ?? 0) * a.amount,
    );
  const metaMints = withPrice.slice(0, 15).map((h) => h.mint);
  let metas: Record<string, TokenMeta> = {};
  try {
    if (metaMints.length > 0) metas = await getTokenMetas(metaMints);
  } catch (err) {
    if (err instanceof CoinGeckoError && err.status === 429) {
      // Names are nice-to-have; a 429 here must not wipe out prices we
      // already have. Fall through with known-mint fallbacks only.
      metas = {};
    } else {
      metas = {};
    }
  }

  const holdings: Holding[] = onChain.holdings.map((h) => {
    const p = prices[h.mint];
    const priceUsd = p?.priceUsd ?? null;
    // GeckoTerminal's token endpoints return a price but no 24h change,
    // so fill it from CoinGecko's contract lookup (already fetched for
    // the top priced holdings for name/symbol) where available.
    const meta = metas[h.mint];
    const change24hPct = p?.change24hPct ?? meta?.change24hPct ?? null;
    const known = KNOWN_MINTS[h.mint];
    return {
      mint: h.mint,
      symbol: meta?.symbol ?? known?.symbol ?? null,
      name: meta?.name ?? known?.name ?? null,
      amount: h.amount,
      decimals: h.decimals,
      priceUsd,
      change24hPct,
      valueUsd: priceUsd != null ? priceUsd * h.amount : null,
    };
  });
  // Highest value first; unknown-price holdings last, largest balance first.
  holdings.sort((a, b) => {
    if (a.valueUsd == null && b.valueUsd == null) return b.amount - a.amount;
    if (a.valueUsd == null) return 1;
    if (b.valueUsd == null) return -1;
    return b.valueUsd - a.valueUsd;
  });

  const solValueUsd =
    solPrice.priceUsd != null ? solPrice.priceUsd * onChain.solBalance : null;

  const priced = holdings.filter((h) => h.valueUsd != null);
  const pricedValueUsd = priced.reduce((s, h) => s + (h.valueUsd ?? 0), 0);
  const totalValueUsd =
    solValueUsd != null || priced.length > 0
      ? (solValueUsd ?? 0) + pricedValueUsd
      : null;

  // Value-weighted 24h change over priced holdings (incl. SOL).
  let weightedSum = 0;
  let weightedBase = 0;
  const weightedParts: Array<{ value: number; change: number }> = [];
  if (solValueUsd != null && solPrice.change24hPct != null) {
    weightedParts.push({ value: solValueUsd, change: solPrice.change24hPct });
  }
  for (const h of priced) {
    if (h.change24hPct != null && h.valueUsd != null) {
      weightedParts.push({ value: h.valueUsd, change: h.change24hPct });
    }
  }
  for (const p of weightedParts) {
    weightedSum += p.value * p.change;
    weightedBase += p.value;
  }
  const change24hPct = weightedBase > 0 ? weightedSum / weightedBase : null;

  const movers: Mover[] = priced
    .filter((h) => h.change24hPct != null)
    .map((h) => ({
      mint: h.mint,
      symbol: h.symbol,
      name: h.name,
      priceUsd: h.priceUsd,
      change24hPct: h.change24hPct as number,
      valueUsd: h.valueUsd,
    }));
  // SOL itself is a mover too.
  if (solPrice.change24hPct != null && onChain.solBalance > 0) {
    movers.push({
      mint: "So11111111111111111111111111111111111111112",
      symbol: "SOL",
      name: "Solana",
      priceUsd: solPrice.priceUsd,
      change24hPct: solPrice.change24hPct,
      valueUsd: solValueUsd,
    });
  }
  const sorted = [...movers].sort((a, b) => b.change24hPct - a.change24hPct);
  const topGainers = sorted.slice(0, 3);
  const topLosers = [...sorted].reverse().slice(0, 3);

  return {
    address: onChain.address,
    solBalance: onChain.solBalance,
    solPriceUsd: solPrice.priceUsd,
    solChange24hPct: solPrice.change24hPct,
    solValueUsd,
    holdings,
    totalValueUsd,
    pricedValueUsd: (solValueUsd ?? 0) + pricedValueUsd,
    change24hPct,
    pricedHoldings: priced.length + (solValueUsd != null ? 1 : 0),
    unpricedHoldings: holdings.length - priced.length,
    tokenAccountCount: onChain.tokenAccountCount,
    topGainers,
    topLosers,
    fetchedAt,
    sources: [
      "Solana public RPC (api.mainnet-beta.solana.com) — balances & token accounts",
      "CoinGecko public API (api.coingecko.com) — SOL price & 24h change, token names",
      "GeckoTerminal public API (api.geckoterminal.com) — SPL token prices & 24h change",
    ],
  };
}

export { SolanaError, shortAddress };
