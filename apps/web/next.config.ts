import type { NextConfig } from 'next';

const cspDirectives = [
  "default-src 'self'",
  // Scripts de fora so da gstatic (decodificadores Draco/Basis do visualizador 3D)
  // e da barra de comentarios das previas da Vercel.
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://www.gstatic.com https://vercel.live",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https:",
  "font-src 'self' data:",
  "connect-src 'self' blob: data: https: wss:",
  "media-src 'self' blob: data: https:",
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

const nextConfig: NextConfig = {
  experimental: {
    authInterrupts: true,
    // O processo não interativo do Vitest precisa permanecer ativo durante a suíte.
    ...(process.env.VITEST === "true" ? { agentUpgrade: false as const } : {}),
  },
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
    '@provotica/motor',
  ],
  turbopack: {},
  webpack: (config) => {
    config.resolve = config.resolve || {};
    config.resolve.extensionAlias = {
      '.js': ['.ts', '.tsx', '.js'],
      '.mjs': ['.mts', '.mjs'],
    };
    return config;
  },
  // Enderecos da demonstracao estatica antiga, que foi removida.
  async redirects() {
    return [
      { source: '/demo/provador.html', destination: '/demo', permanent: true },
      { source: '/demo/index.html', destination: '/demo', permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(), geolocation=()',
          },
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin',
          },
          {
            key: 'Content-Security-Policy-Report-Only',
            value: cspDirectives,
          },
        ],
      },
    ];
  },
};

export default nextConfig;
