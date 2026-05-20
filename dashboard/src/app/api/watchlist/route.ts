import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET() {
  const { data, error } = await supabaseAdmin()
    .from("watchlist")
    .select("*")
    .order("created_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const symbol = String((body as Record<string, unknown>).symbol ?? "").toUpperCase().trim();
  if (!symbol) return NextResponse.json({ error: "symbol is required" }, { status: 400 });

  const { data: existing } = await supabaseAdmin()
    .from("watchlist")
    .select("id")
    .eq("symbol", symbol)
    .maybeSingle();

  if (existing) return NextResponse.json({ error: "Already in watchlist" }, { status: 409 });

  const { data, error } = await supabaseAdmin()
    .from("watchlist")
    .insert({ symbol })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const symbol = searchParams.get("symbol")?.toUpperCase();
  if (!symbol) return NextResponse.json({ error: "symbol param required" }, { status: 400 });

  const { error } = await supabaseAdmin()
    .from("watchlist")
    .delete()
    .eq("symbol", symbol);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ deleted: symbol });
}
