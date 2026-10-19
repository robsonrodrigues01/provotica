import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // O servidor de teste usa outra pasta de build (NEXT_DIST_DIR) para conviver com o servidor de desenvolvimento.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  allowedDevOrigins: ['*.trycloudflare.com', '*.ngrok-free.app', '*.loca.lt'],
  transpilePackages: [
    '@provotica/shared',
    '@provotica/themes',
    '@provotica/db',
    '@provotica/billing',
    '@provotica/tryon',
    '@provotica/storage',
  ],
  turbopack: {},
  typescript: {
    ignoreBuildErrors: true,
  },
  webpack: (config) => {
    config.resolve = config.resolve || {};
    config.resolve.extensionAlias = {
      '.js': ['.ts', '.tsx', '.js'],
      '.mjs': ['.mts', '.mjs'],
    };
    return config;
  },
};

export default nextConfig;
