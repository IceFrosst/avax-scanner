import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { fetchLatestProfiles, fetchLiquidity } from "@/lib/dexscreener";

export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization");
  if (process.env.CRON_SECRET && auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: watchlist, error: wErr } = await supabaseAdmin()
    .from("watchlist")
    .select("symbol");

  if (wErr) return NextResponse.json({ error: wErr.message }, { status: 500 });
  if (!watchlist || watchlist.length === 0) {
    return NextResponse.json({ message: "Watchlist empty — nothing to scan" });
  }

  const targets = new Set(watchlist.map((r: { symbol: string }) => r.symbol.toUpperCase()));

  const profiles = await fetchLatestProfiles();
  if (!profiles.length) return NextResponse.json({ checked: 0, inserted: 0 });

  let inserted = 0;

  for (const profile of profiles) {
    const symbol = profile.symbol?.toUpperCase();
    if (!symbol || !targets.has(symbol)) continue;

    const address = profile.tokenAddress?.toLowerCase();
    if (!address) continue;

    const { data: existing } = await supabaseAdmin()
      .from("detections")
      .select("id")
      .eq("address", address)
      .maybeSingle();

    if (existing) continue;

    const liquidity = await fetchLiquidity(address);

    const row = {
      symbol,
      address,
      chain: profile.chainId ?? "unknown",
      source: "DexScreener" as const,
      block_number: null,
      tx_hash: null,
      liquidity_usd: liquidity,
      dexscreener_url: `https://dexscreener.com/${profile.chainId ?? ""}/${address}`,
      watchlisted: true,
    };

    const { error } = await supabaseAdmin().from("detections").insert(row);
    if (!error) inserted++;
  }

  return NextResponse.json({ checked: profiles.length, inserted });
}
