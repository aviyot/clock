import { randomUUID } from 'node:crypto';
import withSerwistInit from '@serwist/next';

const withSerwist = withSerwistInit({
  swSrc: 'src/app/sw.ts',
  swDest: 'public/sw.js',
  additionalPrecacheEntries: [{ url: '/', revision: randomUUID() }],
  disable: process.env.NODE_ENV !== 'production',
});

export default withSerwist({
  output: 'export',
});
