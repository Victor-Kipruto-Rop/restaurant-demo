import type { NextConfig } from 'next';

const config: NextConfig = {
  // Cloudflare Pages automatically sets CF_PAGES=1 during its builds.
  // Keep the standard Next.js server build for local development and Vercel.
  ...(process.env.CF_PAGES === '1' ? { output: 'export' as const } : {}),
  images: { unoptimized: true },
};
export default config;
