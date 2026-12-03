import type { NextConfig } from "next";

// 前端只負責顯示；/api/* 轉送到 Python 計算服務（HERMES_API_URL）。
const apiUrl = process.env.HERMES_API_URL ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
