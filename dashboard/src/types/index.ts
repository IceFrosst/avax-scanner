export interface Detection {
  id: string;
  symbol: string;
  address: string;
  chain: string;
  source: "Deploy" | "Mint" | "Proxy" | "DexScreener";
  block_number: number | null;
  tx_hash: string | null;
  liquidity_usd: number | null;
  dexscreener_url: string | null;
  detected_at: string;
}

export interface WatchlistEntry {
  id: string;
  symbol: string;
  created_at: string;
}
