import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const limit = Math.min(parseInt(searchParams.get("limit") ?? "100"), 500);
  const symbol = searchParams.get("symbol");

  let query = supabaseAdmin()
    .from("detections")
    .select("*")
    .order("detected_at", { ascending: false })
    .limit(limit);

  if (symbol) query = query.eq("symbol", symbol.toUpperCase());

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const secret = req.headers.get("x-scanner-secret");
  if (secret !== process.env.SCANNER_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const b = body as Record<string, unknown>;
  const required = ["symbol", "address", "source"];
  for (const key of required) {
    if (!b[key]) return NextResponse.json({ error: `Missing field: ${key}` }, { status: 400 });
  }

  const address = String(b.address).toLowerCase();

  const { data: existing } = await supabaseAdmin()
    .from("detections")
    .select("id")
    .eq("address", address)
    .maybeSingle();

  if (existing) return NextResponse.json({ skipped: true });

  const symbol = String(b.symbol).toUpperCase();

  const { data: watchEntry } = await supabaseAdmin()
    .from("watchlist")
    .select("id")
    .eq("symbol", symbol)
    .maybeSingle();

  const row = {
    symbol,
    address,
    chain: String(b.chain ?? "avalanche"),
    source: String(b.source),
    block_number: b.block_number != null ? Number(b.block_number) : null,
    tx_hash: b.tx_hash ? String(b.tx_hash) : null,
    liquidity_usd: b.liquidity_usd != null ? Number(b.liquidity_usd) : null,
    dexscreener_url: b.dexscreener_url ? String(b.dexscreener_url) : null,
    watchlisted: !!watchEntry,
  };

  const { data, error } = await supabaseAdmin()
    .from("detections")
    .insert(row)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
