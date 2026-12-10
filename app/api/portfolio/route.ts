import { NextResponse } from "next/server";
import { CoinGeckoError } from "@/lib/coingecko";
import { GeckoTerminalError } from "@/lib/geckoterminal";
import { getPortfolio } from "@/lib/portfolio";
import { SolanaError } from "@/lib/solana";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: { address?: unknown } = {};
  try {
    body = (await req.json()) as { address?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Request body must be JSON with an `address` field." },
      { status: 400 },
    );
  }
  const address = typeof body.address === "string" ? body.address.trim() : "";
  if (!address) {
    return NextResponse.json(
      { error: "Provide a Solana wallet address." },
      { status: 400 },
    );
  }
  try {
    const portfolio = await getPortfolio(address);
    return NextResponse.json(portfolio);
  } catch (err) {
    if (err instanceof SolanaError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof CoinGeckoError) {
      return NextResponse.json({ error: err.message }, { status: 502 });
    }
    if (err instanceof GeckoTerminalError) {
      return NextResponse.json({ error: err.message }, { status: 502 });
    }
    const msg = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: `Portfolio lookup failed (${msg}). Please try again.` },
      { status: 502 },
    );
  }
}
