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
      { source: '/blog', destination: '/', permanent: true },
      { source: '/blog/:path*', destination: '/', permanent: true },
      { source: '/help', destination: '/', permanent: true },
      { source: '/help/:path*', destination: '/', permanent: true },
      { source: '/support/contact', destination: '/contact', permanent: true },
      { source: '/support', destination: '/', permanent: true },
      { source: '/support/:path*', destination: '/', permanent: true },
      { source: '/company/about', destination: '/about', permanent: true },
      { source: '/product/budget-tracker', destination: '/budget', permanent: true },
      { source: '/product/trip-planning', destination: '/plan-trip', permanent: true },
      { source: '/company/press-kit', destination: '/', permanent: false },
      { source: '/company/careers', destination: '/', permanent: false },
      { source: '/company/careers/:path*', destination: '/', permanent: false },
      { source: '/careers', destination: '/', permanent: false },
      { source: '/careers/:path*', destination: '/', permanent: false },
      { source: '/press', destination: '/', permanent: false },
      { source: '/press/:path*', destination: '/', permanent: false },
      { source: '/saved', destination: '/dashboard', permanent: false },
      { source: '/my-trips', destination: '/dashboard', permanent: false },
      { source: '/trips', destination: '/dashboard', permanent: false },
      { source: '/trips/plan', destination: '/dashboard', permanent: false },
      { source: '/trips/select', destination: '/dashboard', permanent: false },
      { source: '/trips/itinerary', destination: '/dashboard', permanent: false },
      { source: '/trip/:id', destination: '/my-trip/:id', permanent: false },
      { source: '/trip-details/:id', destination: '/my-trip/:id', permanent: false },
      { source: '/itinerary-builder/:id', destination: '/my-trip/:id', permanent: false },
    ];
  },
};

export default nextConfig;
