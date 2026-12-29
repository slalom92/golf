import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    // 홈 화면을 만들면 이 항목을 지우고 src/app/page.tsx를 추가한다
    return [{ source: "/", destination: "/monitor", permanent: false }];
  },
};

export default nextConfig;
