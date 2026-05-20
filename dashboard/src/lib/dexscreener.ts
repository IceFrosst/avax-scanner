export interface DexToken {
  chainId: string;
  tokenAddress: string;
  description: string;
  url: string;
  icon?: string;
}

export async function fetchLatestProfiles(): Promise<DexToken[]> {
  const res = await fetch("https://api.dexscreener.com/token-profiles/latest/v1", {
    next: { revalidate: 0 },
  });
  if (!res.ok) return [];
  return res.json();
}

export async function fetchLiquidity(address: string): Promise<number | null> {
  try {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${address}`, {
      next: { revalidate: 0 },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const usd = data?.pairs?.[0]?.liquidity?.usd;
    return usd ? Math.round(usd) : null;
  } catch {
    return null;
  }
}
