import type { NextConfig } from 'next';

/** MEDIA_HOSTS: extra image hosts (only needed with STORAGE_DRIVER=s3 and a CDN domain); bare hosts assume https. */
const mediaOrigins = (process.env.MEDIA_HOSTS ?? '')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean)
  .map((h) => new URL(h.includes('://') ? h : `https://${h}`));

const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
];

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  trailingSlash: false,
  compress: true,
  // Native / Node-only server dependencies stay as regular node_modules in the serverless bundle.
  serverExternalPackages: ['argon2', 'sharp', 'mongoose', 'pino', 'pino-http', 'nodemailer', 'file-type', 'multer', 'express'],
  // Vercel runs on glibc Linux: leave the musl builds of native modules out of the function bundles.
  outputFileTracingExcludes: {
    '*': ['**/@img/sharp-libvips-linuxmusl-*/**', '**/@img/sharp-linuxmusl-*/**', '**/argon2/prebuilds/*/argon2.musl.node'],
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: mediaOrigins.map((u) => ({
      protocol: u.protocol === 'http:' ? ('http' as const) : ('https' as const),
      hostname: u.hostname,
      port: u.port,
    })),
    minimumCacheTTL: 86400,
  },
  async rewrites() {
    // Uploaded images are served by the API from GridFS (or an S3 bucket) under the same origin.
    return {
      beforeFiles: [{ source: '/media/:path*', destination: '/api/v1/files/media/:path*' }],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      {
        source: '/admin/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
          { key: 'Cache-Control', value: 'no-store' },
        ],
      },
      {
        source: '/placeholders/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      },
      {
        source: '/brand/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=2592000' }],
      },
    ];
  },
};

export default config;
