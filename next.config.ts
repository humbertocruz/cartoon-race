import type { NextConfig } from 'next';
const config: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: '/models/:file*', headers: [{ key: 'cache-control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] },
      { source: '/:path*', headers: [{ key: 'x-content-type-options', value: 'nosniff' }, { key: 'referrer-policy', value: 'strict-origin-when-cross-origin' }] },
    ];
  },
};
export default config;
