import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@collabflow/shared', '@collabflow/validation', '@collabflow/config'],
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'api.dicebear.com' },
      { protocol: 'http', hostname: 'localhost' },
    ],
  },
};

export default nextConfig;
