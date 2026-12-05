import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  async redirects() {
    return [
      { source: '/explore', destination: '/plan-trip', permanent: true },
      { source: '/explore/:path*', destination: '/plan-trip', permanent: true },
      { source: '/search', destination: '/plan-trip', permanent: true },
      { source: '/search/:path*', destination: '/plan-trip', permanent: true },
      { source: '/ai-travel-agent', destination: '/plan-trip', permanent: true },
      { source: '/ai-travel-agent/:path*', destination: '/plan-trip', permanent: true },
      { source: '/pricing', destination: '/plan-trip', permanent: true },
      { source: '/pricing/:path*', destination: '/plan-trip', permanent: true },
      { source: '/tours', destination: '/walking-tour', permanent: true },
      { source: '/tours/:path*', destination: '/walking-tour', permanent: true },
      { source: '/support/privacy-policy', destination: '/privacy', permanent: true },
      { source: '/support/terms', destination: '/terms', permanent: true },
      { source: '/company/press-kit', destination: '/', permanent: false },
      { source: '/company/careers', destination: '/', permanent: false },
      { source: '/company/careers/:path*', destination: '/', permanent: false },
    ];
  },
};

export default nextConfig;
