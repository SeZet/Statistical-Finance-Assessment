import type { Metadata } from "next";
import LearnApp from "@/components/learn";

export const metadata: Metadata = {
  title: "Learn · Statistical Stock Assessment",
  description: "A short beginner course on quantitative finance and on how to use this tool: returns, risk, probability, statistical evidence, and a guided tour of every page.",
};

export default function LearnPage() {
  return <LearnApp />;
}
