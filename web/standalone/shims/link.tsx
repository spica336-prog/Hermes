// 獨立網頁版：以網址 # 片段取代 Next.js 的路由
import type { ReactNode } from "react";
import { toHash } from "./router";

export default function Link({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return <a href={toHash(href)} className={className}>{children}</a>;
}
