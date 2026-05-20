"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { WatchlistEntry } from "@/types";

export default function WatchlistPage() {
  const [entries, setEntries] = useState<WatchlistEntry[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    const { data } = await supabase.from("watchlist").select("*").order("created_at", { ascending: false });
    if (data) setEntries(data);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function add() {
    const sym = input.trim().toUpperCase();
    if (!sym) return;
    if (entries.some(e => e.symbol === sym)) { setError(`${sym} already in watchlist`); return; }
    const res = await fetch("/api/watchlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ symbol: sym }) });
    if (res.ok) { setInput(""); setError(""); load(); }
    else { setError("Failed to add"); }
  }

  async function remove(symbol: string) {
    await fetch(`/api/watchlist?symbol=${symbol}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-8">
      <h1 className="text-lg font-semibold mb-1">Watchlist</h1>
      <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
        Symbols the scanner watches. New detections fire Discord + IFTTT alerts.
      </p>

      {/* Add form */}
      <div className="panel p-4 mb-4">
        <div className="flex gap-2">
          <input
            value={input}
            onChange={e => { setInput(e.target.value.toUpperCase()); setError(""); }}
            onKeyDown={e => e.key === "Enter" && add()}
            placeholder="TOKEN SYMBOL"
            className="flex-1 mono text-sm px-3 h-9 rounded outline-none"
            style={{ background: "rgba(255,255,255,0.05)", border: `1px solid ${error ? "var(--red)" : "var(--border)"}`, color: "var(--text)" }}
          />
          <button onClick={add}
            className="px-4 h-9 rounded text-sm font-semibold cursor-pointer"
            style={{ background: "var(--green)", color: "#09090b" }}>
            Add
          </button>
        </div>
        {error && <p className="text-xs mt-2" style={{ color: "var(--red)" }}>{error}</p>}
      </div>

      {/* List */}
      <div className="panel overflow-hidden">
        {loading ? (
          <div className="p-6 text-center text-sm" style={{ color: "var(--muted)" }}>Loading…</div>
        ) : entries.length === 0 ? (
          <div className="p-6 text-center text-sm" style={{ color: "var(--muted)" }}>No symbols yet. Add one above.</div>
        ) : (
          <div className="divide-y" style={{ borderColor: "var(--border)" }}>
            {entries.map(e => (
              <div key={e.id} className="px-4 py-3 flex items-center justify-between">
                <span className="mono text-sm font-semibold" style={{ color: "var(--green)" }}>{e.symbol}</span>
                <button onClick={() => remove(e.symbol)}
                  className="text-xs px-2 py-0.5 rounded cursor-pointer hover:opacity-100 opacity-50"
                  style={{ color: "var(--red)", background: "rgba(239,68,68,0.08)" }}>
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
