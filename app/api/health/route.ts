import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    coingecko: { mode: process.env.COINGECKO_API_KEY ? "key" : "public" },
    rpc: "https://api.mainnet-beta.solana.com",
  });
}
