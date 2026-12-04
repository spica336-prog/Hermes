"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api";
import { ThemeToggle } from "@/components/ThemeToggle";

export function TopBar() {
  const pathname = usePathname();
  if (pathname === "/login") return null;
  return (
    <header className="topbar">
      <span className="row" style={{ gap: 14 }}>
        <Link href="/" className="brand">赫密斯占星工作台</Link>
        <Link href="/rules" className="small">條目庫</Link>
      </span>
      <span className="row" style={{ gap: 8 }}>
      <ThemeToggle />
      <button
        onClick={async () => {
          await api.logout();
          window.location.href = "/login";
        }}
      >
        登出
      </button>
      </span>
    </header>
  );
}
