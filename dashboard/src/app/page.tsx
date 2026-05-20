"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Detection } from "@/types";

const SOURCE_COLOR: Record<string, string> = {
  Deploy: "#60a5fa",
  Mint: "#a78bfa",
  Proxy: "#f59e0b",
  DexScreener: "#22c55e",
};

function fmt(addr: string) { return addr.slice(0, 6) + "…" + addr.slice(-4); }
function fmtTime(ts: string) { return new Date(ts).toLocaleTimeString(); }
function fmtLiq(n: number | null) { return n != null ? `$${n.toLocaleString()}` : "—"; }

export default function FeedPage() {
  const [detections, setDetections] = useState<Detection[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Initial load
    supabase
      .from("detections")
      .select("*")
      .order("detected_at", { ascending: false })
      .limit(100)
      .then(({ data }) => {
        if (data) setDetections(data);
        setLoading(false);
      });

    // Real-time subscription
    const channel = supabase
      .channel("detections-feed")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "detections" }, (payload) => {
        setDetections((prev) => [payload.new as Detection, ...prev.slice(0, 99)]);
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  const stats = {
    total: detections.length,
    today: detections.filter(d => new Date(d.detected_at).toDateString() === new Date().toDateString()).length,
    symbols: new Set(detections.map(d => d.symbol)).size,
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        {[
          { label: "Total Detections", value: stats.total },
          { label: "Today", value: stats.today },
          { label: "Unique Symbols", value: stats.symbols },
        ].map(s => (
          <div key={s.label} className="panel p-4">
            <div className="text-xs mb-1" style={{ color: "var(--muted)" }}>{s.label}</div>
            <div className="text-2xl font-bold mono">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Feed */}
      <div className="panel overflow-hidden">
        <div className="px-4 py-3 flex items-center justify-between" style={{ borderBottom: "1px solid var(--border)" }}>
          <span className="text-sm font-semibold">Live Detection Feed</span>
          {loading && <span className="text-xs" style={{ color: "var(--muted)" }}>Loading…</span>}
        </div>

        {detections.length === 0 && !loading ? (
          <div className="p-12 text-center" style={{ color: "var(--muted)" }}>
            <div className="text-3xl mb-2">📡</div>
            <div className="text-sm">No detections yet. Scanner is watching…</div>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: "var(--border)" }}>
            {detections.map(d => (
              <div key={d.id} className="px-4 py-3 flex items-center gap-4 hover:bg-white/[0.02] transition-colors">
                <div className="w-16 text-xs font-bold mono" style={{ color: "var(--green)" }}>{d.symbol}</div>
                <div className="flex-1 min-w-0">
                  <div className="mono text-xs" style={{ color: "var(--text)" }}>
                    {fmt(d.address)}
                    <button
                      onClick={() => navigator.clipboard.writeText(d.address)}
                      className="ml-2 text-xs opacity-40 hover:opacity-100 cursor-pointer"
                      title="Copy address"
                    >⎘</button>
                  </div>
                  <div className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>{d.chain}</div>
                </div>
                <div className="text-xs px-2 py-0.5 rounded mono" style={{ background: "rgba(255,255,255,0.05)", color: SOURCE_COLOR[d.source] ?? "var(--muted)" }}>
                  {d.source}
                </div>
                <div className="w-24 text-right text-xs mono" style={{ color: d.liquidity_usd ? "var(--amber)" : "var(--muted)" }}>
                  {fmtLiq(d.liquidity_usd)}
                </div>
                {d.dexscreener_url ? (
                  <a href={d.dexscreener_url} target="_blank" rel="noopener noreferrer"
                    className="text-xs no-underline px-2 py-0.5 rounded"
                    style={{ background: "var(--green-soft)", color: "var(--green)" }}>
                    DEX ↗
                  </a>
                ) : <div className="w-12" />}
                <div className="w-16 text-right text-xs mono" style={{ color: "var(--muted)" }}>{fmtTime(d.detected_at)}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
