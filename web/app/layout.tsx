import type { Metadata } from "next";
import "./globals.css";
import { TopBar } from "@/components/TopBar";
import { RuleEditsGate } from "@/components/RuleEditsGate";

export const metadata: Metadata = {
  title: "赫密斯占星工作台",
  description: "給占星師替客戶解盤用的赫密斯占星工具",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant">
      <body>
        <TopBar />
        <main className="page"><RuleEditsGate>{children}</RuleEditsGate></main>
      </body>
    </html>
  );
}
