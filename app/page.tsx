"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { formatAmount, formatPct, formatPrice, formatTime, formatUsd } from "@/lib/format";
import type { Portfolio } from "@/lib/portfolio";
import { shortAddress } from "@/lib/solana";

type Status = "idle" | "loading" | "error" | "success";

/** Well-known public wallets used as one-click examples (see README). */
const EXAMPLES: Array<{ label: string; address: string; note: string }> = [
  {
    label: "Large holder · 72 SOL, 85 tokens",
    address: "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU",
    note: "Well-known large public holder wallet",
  },
  {
    label: "Exchange wallet · 13 tokens",
    address: "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin",
    note: "Public exchange-associated wallet",
  },
];

function changeClass(v: number | null | undefined): string {
  if (v == null) return "text-slate-400";
  return v >= 0 ? "text-emerald-400" : "text-red-400";
}

function LoadingSkeleton() {
  return (
    <div aria-label="Loading portfolio" className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-2xl bg-ink-800/60" />
        ))}
      </div>
      <div className="h-96 animate-pulse rounded-2xl bg-ink-800/60" />
      <p className="text-center text-sm text-slate-400">
        Fetching on-chain balances and live CoinGecko prices…
      </p>
    </div>
  );
}

export default function Home() {
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Portfolio | null>(null);
  const [showAll, setShowAll] = useState(false);

  async function lookup(value: string) {
    const address = value.trim();
    if (!address) {
      setStatus("error");
      setError("Enter a Solana wallet address — a 44-character base58 string.");
      return;
    }
    setStatus("loading");
    setError(null);
    setResult(null);
    setShowAll(false);
    try {
      const res = await fetch("/api/portfolio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address }),
      });
      let data: Portfolio & { error?: string };
      try {
        data = (await res.json()) as Portfolio & { error?: string };
      } catch {
        data = { error: "The server returned an unreadable response." } as never;
      }
      if (!res.ok) {
        setStatus("error");
        setError(
          data?.error ||
            `Portfolio lookup failed (HTTP ${res.status}). Please try again.`,
        );
        return;
      }
      setResult(data);
      setStatus("success");
    } catch {
      setStatus("error");
      setError(
        "Could not reach the portfolio API. Check your connection and that the app server is running, then try again.",
      );
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void lookup(input);
  }

  const visibleHoldings =
    result == null
      ? []
      : showAll
        ? result.holdings
        : result.holdings.slice(0, 20);

  return (
    <div className="space-y-6">
      <section className="max-w-3xl">
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Any Solana wallet, priced live
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400 sm:text-base">
          Paste a Solana wallet address. The tracker reads its real token
          accounts from the Solana public RPC, prices them live (SOL via
          CoinGecko, SPL tokens via GeckoTerminal), and shows total value,
          24h change and top movers. Tokens no price source knows are
          shown as{" "}
          <span className="text-slate-200">price unknown</span> — never
          guessed.
        </p>
      </section>

      <section aria-label="Wallet lookup">
        <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row">
          <label htmlFor="wallet-input" className="sr-only">
            Solana wallet address
          </label>
          <input
            id="wallet-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Solana wallet address, e.g. 7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU"
            autoComplete="off"
            spellCheck={false}
            disabled={status === "loading"}
            className="h-12 flex-1 rounded-xl border border-ink-600 bg-ink-900 px-4 font-mono text-sm text-white placeholder:text-slate-500 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={status === "loading"}
            className="h-12 rounded-xl bg-accent px-6 text-sm font-bold text-ink-950 transition hover:bg-accent-dim hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {status === "loading" ? "Loading…" : "Track wallet"}
          </button>
        </form>
        <div className="mt-3 space-y-2">
          <p className="text-xs text-slate-400">Try a public wallet:</p>
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => (
              <button
                key={ex.address}
                type="button"
                title={`${ex.note} — ${ex.address}`}
                onClick={() => {
                  setInput(ex.address);
                  void lookup(ex.address);
                }}
                disabled={status === "loading"}
                className="rounded-full border border-ink-600 bg-ink-800 px-3 py-1.5 font-mono text-xs font-medium text-slate-200 transition hover:border-accent hover:text-accent disabled:opacity-60"
              >
                {ex.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {status === "error" && error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/30 bg-red-500/10 px-5 py-4"
        >
          <p className="text-sm font-semibold text-red-300">
            Couldn&apos;t load this wallet
          </p>
          <p className="mt-1 text-sm leading-relaxed text-red-100/90">{error}</p>
          <p className="mt-2 text-xs text-red-200/70">
            No prices or totals are shown here — nothing is guessed when the
            data is missing.
          </p>
        </div>
      )}

      {status === "loading" && <LoadingSkeleton />}

      {status === "success" && result && (
        <div className="space-y-4">
          {/* Summary cards */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-ink-700 bg-ink-900 px-5 py-4">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Total portfolio value
              </p>
              <p className="mt-2 text-2xl font-bold text-white sm:text-3xl">
                {formatUsd(result.totalValueUsd)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {result.pricedHoldings} priced holding
                {result.pricedHoldings === 1 ? "" : "s"}
                {result.unpricedHoldings > 0 &&
                  ` · ${result.unpricedHoldings} unpriced (excluded from total)`}
              </p>
            </div>
            <div className="rounded-2xl border border-ink-700 bg-ink-900 px-5 py-4">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                24h change (value-weighted)
              </p>
              <p
                className={`mt-2 text-2xl font-bold sm:text-3xl ${changeClass(result.change24hPct)}`}
              >
                {formatPct(result.change24hPct)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Priced holdings only — unpriced tokens don&apos;t move the
                figure.
              </p>
            </div>
            <div className="rounded-2xl border border-ink-700 bg-ink-900 px-5 py-4">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                SOL balance
              </p>
              <p className="mt-2 text-2xl font-bold text-white sm:text-3xl">
                {formatAmount(result.solBalance)} SOL
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {result.solPriceUsd != null
                  ? `${formatPrice(result.solPriceUsd)} / SOL (${formatPct(result.solChange24hPct)} 24h) · ${formatUsd(result.solValueUsd)}`
                  : "SOL price unknown right now"}
              </p>
            </div>
          </div>

          {/* Top movers */}
          {(result.topGainers.length > 0 || result.topLosers.length > 0) && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-ink-700 bg-ink-900 px-5 py-4">
                <p className="text-sm font-semibold text-white">
                  Top gainers (24h)
                </p>
                <ul className="mt-3 space-y-2">
                  {result.topGainers.map((m) => (
                    <li key={m.mint} className="flex items-center justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate text-slate-200">
                        {m.symbol ?? shortAddress(m.mint)}
                        <span className="ml-2 text-xs text-slate-500">
                          {formatUsd(m.valueUsd)}
                        </span>
                      </span>
                      <span className={`font-mono font-semibold ${changeClass(m.change24hPct)}`}>
                        {formatPct(m.change24hPct)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-ink-700 bg-ink-900 px-5 py-4">
                <p className="text-sm font-semibold text-white">
                  Top losers (24h)
                </p>
                <ul className="mt-3 space-y-2">
                  {result.topLosers.map((m) => (
                    <li key={m.mint} className="flex items-center justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate text-slate-200">
                        {m.symbol ?? shortAddress(m.mint)}
                        <span className="ml-2 text-xs text-slate-500">
                          {formatUsd(m.valueUsd)}
                        </span>
                      </span>
                      <span className={`font-mono font-semibold ${changeClass(m.change24hPct)}`}>
                        {formatPct(m.change24hPct)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Holdings table */}
          <section className="overflow-hidden rounded-2xl border border-ink-700 bg-ink-900">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-700 px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Holdings — {result.holdings.length} token
                  {result.holdings.length === 1 ? "" : "s"} (+ SOL)
                </h2>
                <p className="mt-0.5 break-all font-mono text-xs text-slate-400">
                  {result.address}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void lookup(result.address)}
                className="rounded-lg border border-ink-600 bg-ink-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-accent hover:text-accent disabled:opacity-60"
              >
                Refresh prices
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-ink-700 text-xs uppercase tracking-wide text-slate-400">
                    <th scope="col" className="px-5 py-3 font-medium">Token</th>
                    <th scope="col" className="px-5 py-3 text-right font-medium">Balance</th>
                    <th scope="col" className="px-5 py-3 text-right font-medium">Price</th>
                    <th scope="col" className="px-5 py-3 text-right font-medium">24h</th>
                    <th scope="col" className="px-5 py-3 text-right font-medium">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {/* SOL row first */}
                  <tr className="border-b border-ink-700/60">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-white">SOL</p>
                      <p className="text-xs text-slate-400">Solana · native</p>
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-slate-200">
                      {formatAmount(result.solBalance)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-slate-200">
                      {result.solPriceUsd != null
                        ? formatPrice(result.solPriceUsd)
                        : "Price unknown"}
                    </td>
                    <td className={`px-5 py-3 text-right font-mono ${changeClass(result.solChange24hPct)}`}>
                      {formatPct(result.solChange24hPct)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-semibold text-white">
                      {result.solValueUsd != null ? formatUsd(result.solValueUsd) : "—"}
                    </td>
                  </tr>
                  {visibleHoldings.map((h) => (
                    <tr key={h.mint} className="border-b border-ink-700/60 last:border-0">
                      <td className="px-5 py-3">
                        <p className="font-semibold text-white">
                          {h.symbol ?? "Unknown token"}
                        </p>
                        <p className="font-mono text-xs text-slate-400" title={h.mint}>
                          {h.name ?? shortAddress(h.mint)}
                          {h.symbol == null && (
                            <span className="ml-2 rounded bg-ink-800 px-1.5 py-0.5 text-[10px] text-amber-300">
                              unidentified
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-slate-200">
                        {formatAmount(h.amount)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-slate-200">
                        {h.priceUsd != null ? formatPrice(h.priceUsd) : "Price unknown"}
                      </td>
                      <td className={`px-5 py-3 text-right font-mono ${changeClass(h.change24hPct)}`}>
                        {formatPct(h.change24hPct)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono font-semibold text-white">
                        {h.valueUsd != null ? formatUsd(h.valueUsd) : "—"}
                      </td>
                    </tr>
                  ))}
                  {result.holdings.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-5 py-6 text-center text-sm text-slate-400">
                        This wallet holds no SPL tokens — only SOL (above).
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {result.holdings.length > 20 && (
              <div className="border-t border-ink-700 px-5 py-3 text-center">
                <button
                  type="button"
                  onClick={() => setShowAll((v) => !v)}
                  className="text-xs font-medium text-accent hover:underline"
                >
                  {showAll
                    ? "Show fewer holdings"
                    : `Show all ${result.holdings.length} holdings`}
                </button>
              </div>
            )}
          </section>

          <p className="text-xs leading-relaxed text-slate-500">
            Fetched {formatTime(result.fetchedAt)} · {result.tokenAccountCount}{" "}
            token accounts found on chain. Sources:{" "}
            {result.sources.join(" · ")}. Prices are live market data, not
            financial advice. Unpriced tokens are excluded from the total —
            the total is a lower bound when a wallet holds tokens CoinGecko
            doesn&apos;t price.
          </p>
        </div>
      )}

      {status === "idle" && (
        <p className="rounded-2xl border border-dashed border-ink-600 bg-ink-900/40 px-5 py-6 text-center text-sm text-slate-500">
          Paste a wallet address above, or try one of the public example
          wallets, to see a live portfolio.
        </p>
      )}
    </div>
  );
}
