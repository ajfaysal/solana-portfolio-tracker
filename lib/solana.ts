/**
 * lib/solana.ts — read-only Solana helpers.
 *
 * Public mainnet-beta RPC only (https://api.mainnet-beta.solana.com,
 * overridable with NEXT_PUBLIC_SOLANA_RPC_URL). Nothing here signs,
 * sends, or pays for a transaction.
 */
import { Connection, PublicKey, clusterApiUrl } from "@solana/web3.js";

/** SPL Token program id (TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA). */
export const TOKEN_PROGRAM_ID = new PublicKey(
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
);
/** Token-2022 program id (TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb). */
export const TOKEN_2022_PROGRAM_ID = new PublicKey(
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
);

export const DEFAULT_RPC_URL =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? clusterApiUrl("mainnet-beta");

export class SolanaError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = "SolanaError";
    this.status = status;
  }
}

let connectionCache: Connection | null = null;

export function getConnection(rpcUrl: string = DEFAULT_RPC_URL): Connection {
  if (!connectionCache || connectionCache.rpcEndpoint !== rpcUrl) {
    connectionCache = new Connection(rpcUrl, "confirmed");
  }
  return connectionCache;
}

/** True only if the string decodes to a 32-byte public key and round-trips. */
export function isValidSolanaAddress(address: string): boolean {
  if (!address || typeof address !== "string") return false;
  try {
    const key = new PublicKey(address.trim());
    return key.toBase58() === address.trim();
  } catch {
    return false;
  }
}

export interface OnChainHolding {
  mint: string;
  /** UI (human-readable) balance, e.g. 1.5 SOL worth of a token. */
  amount: number;
  decimals: number;
  tokenAccount: string;
}

export interface OnChainPortfolio {
  address: string;
  solBalance: number; // in SOL
  holdings: OnChainHolding[]; // SPL + Token-2022, balance > 0 only
  tokenAccountCount: number; // raw accounts found (incl. zero-balance)
}

/**
 * Fetch a wallet's native SOL balance and all non-zero SPL / Token-2022
 * token accounts. Throws SolanaError on RPC failure / rate limit so the
 * API route can return a clear message instead of invented data.
 */
export async function getOnChainPortfolio(
  address: string,
  rpcUrl: string = DEFAULT_RPC_URL,
): Promise<OnChainPortfolio> {
  if (!isValidSolanaAddress(address)) {
    throw new SolanaError(
      `"${address}" is not a valid Solana wallet address. A Solana address is a 44-character base58 string — check for typos or a missing character and try again.`,
      400,
    );
  }
  const connection = getConnection(rpcUrl);
  const pubkey = new PublicKey(address.trim());

  let lamports: number;
  let parsedAccounts: Awaited<
    ReturnType<Connection["getParsedTokenAccountsByOwner"]>
  >["value"] = [];
  try {
    lamports = await connection.getBalance(pubkey);
    for (const programId of [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID]) {
      const res = await connection.getParsedTokenAccountsByOwner(pubkey, {
        programId,
      });
      parsedAccounts = parsedAccounts.concat(res.value);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "RPC error";
    if (/429|too many requests|rate limit/i.test(msg)) {
      throw new SolanaError(
        "Solana public RPC rate limit reached (HTTP 429). The free public endpoint allows only a few calls per minute — please wait a minute and try again, or set NEXT_PUBLIC_SOLANA_RPC_URL to a dedicated RPC provider.",
        429,
      );
    }
    throw new SolanaError(
      `Solana RPC is unreachable (${msg}). Check your connection and try again.`,
      502,
    );
  }

  const holdings: OnChainHolding[] = [];
  for (const account of parsedAccounts) {
    const parsed = account.account.data.parsed as {
      info?: {
        mint?: string;
        tokenAmount?: { uiAmount?: number | null; decimals?: number };
      };
    };
    const info = parsed.info;
    const mint = info?.mint;
    const uiAmount = info?.tokenAmount?.uiAmount;
    const decimals = info?.tokenAmount?.decimals ?? 0;
    if (!mint || uiAmount == null || uiAmount <= 0) continue;
    holdings.push({
      mint,
      amount: uiAmount,
      decimals,
      tokenAccount: account.pubkey.toBase58(),
    });
  }
  // Largest balance first (best-effort ordering; value ordering happens
  // after prices are known, in lib/portfolio.ts).
  holdings.sort((a, b) => b.amount - a.amount);

  return {
    address: address.trim(),
    solBalance: lamports / 1_000_000_000,
    holdings,
    tokenAccountCount: parsedAccounts.length,
  };
}

/** Shorten a mint/address for display, e.g. EPjFWd…wyTDt1v */
export function shortAddress(address: string, head = 6, tail = 6): string {
  if (address.length <= head + tail + 3) return address;
  return `${address.slice(0, head)}…${address.slice(-tail)}`;
}
