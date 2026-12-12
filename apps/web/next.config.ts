import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@socialpilot/shared'],
  async rewrites() {
    const internalApiOrigin = process.env.INTERNAL_API_ORIGIN?.replace(/\/$/, '');
    if (!internalApiOrigin) {
      return [];
    }
    return [
      {
        source: '/api/v1/:path*',
        destination: `${internalApiOrigin}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
