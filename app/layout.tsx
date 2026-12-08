import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Statistical Stock Assessment",
  description: "Past performance and walk-forward-tested statistical signals for US stocks. Educational, not investment advice.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <div className="container topbar-in">
            <Link href="/" className="brand">
              <span className="logo" aria-hidden>σ</span> Statistical Stock Assessment
            </Link>
            <nav>
              <Link href="/">Analyser</Link>
              <Link href="/screener">Screeners</Link>
              <Link href="/crypto">Crypto</Link>
              <Link href="/portfolio">My portfolio</Link>
              <Link href="/learn">Learn</Link>
              <Link href="/guide">Help guide</Link>
            </nav>
          </div>
        </header>
        {children}
        <footer className="footer">
          <div className="container">
            <p>
              <b>Not investment advice.</b> This tool is for education and research. Statistical edges in short-term stock returns are small,
              unstable and often disappear after costs. Past performance does not predict future results. Data comes from free public
              sources (Yahoo Finance or Stooq), may be delayed or contain errors, and is provided without warranty.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
