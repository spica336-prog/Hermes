"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api";

export function TopBar() {
  const pathname = usePathname();
  if (pathname === "/login") return null;
  return (
    <header className="topbar">
      <Link href="/" className="brand">赫密斯占星工作台</Link>
      <button
        onClick={async () => {
          await api.logout();
          window.location.href = "/login";
        }}
      >
        登出
      </button>
    </header>
  );
}
