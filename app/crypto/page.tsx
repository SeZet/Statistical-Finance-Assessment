import type { Metadata } from "next";
import CryptoApp from "@/components/crypto";

export const metadata: Metadata = {
  title: "Crypto · Statistical Stock Assessment",
  description: "Bitcoin, Ethereum and Solana analysed statistically: forecast cone, walk-forward tested signals, volatility, regimes, seasonality and machine learning, on a 7-day calendar.",
};

export default function CryptoPage() {
  return <CryptoApp />;
}
