import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Avax Token Scanner",
  description: "Real-time Avalanche token launch detector",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen" style={{ background: "var(--bg)" }}>
        <nav style={{ borderBottom: "1px solid var(--border)", background: "rgba(9,9,11,0.9)", backdropFilter: "blur(12px)" }}
          className="fixed top-0 left-0 right-0 z-50 h-12 flex items-center px-6 gap-6">
          <span className="font-bold text-sm tracking-tight" style={{ color: "var(--green)" }}>⬡ AVAX SCANNER</span>
          <a href="/" className="text-xs no-underline" style={{ color: "var(--muted)" }}>Feed</a>
          <a href="/watchlist" className="text-xs no-underline" style={{ color: "var(--muted)" }}>Watchlist</a>
          <div className="ml-auto flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: "var(--green)" }} />
            <span className="text-xs" style={{ color: "var(--green)" }}>Live</span>
          </div>
        </nav>
        <main className="pt-12">{children}</main>
      </body>
    </html>
  );
}
