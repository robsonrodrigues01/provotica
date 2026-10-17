import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: [
    '@provotica/shared',
    '@provotica/themes',
    '@provotica/db',
    '@provotica/billing',
    '@provotica/tryon',
    '@provotica/storage',
  ],
  // O sufixo .nosync impede o iCloud Drive de sincronizar a pasta de build (evita corrupcao e recarga em loop).
  distDir: '.next.nosync',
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
