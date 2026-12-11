import type { NextConfig } from 'next';

const resolvedPublicApiUrl =
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.API_URL
    ? `${process.env.API_URL.replace(/\/$/, '')}/api/v1`
    : 'http://localhost:4000/api/v1');

const nextConfig: NextConfig = {
  transpilePackages: ['@socialpilot/shared'],
  env: {
    NEXT_PUBLIC_API_URL: resolvedPublicApiUrl,
  },
};

export default nextConfig;
