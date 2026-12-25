import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import withSerwistInit from '@serwist/next';

function collectFiles(dirPath) {
  if (!fs.existsSync(dirPath)) {
    return [];
  }

  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(fullPath));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }

  return files.sort();
}

function hashFile(filePath) {
  return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function computeAppRevision(rootDir) {
  const hash = createHash('sha256');
  const inputs = [
    ...collectFiles(path.join(rootDir, 'src')),
    path.join(rootDir, 'public', 'manifest.webmanifest'),
    path.join(rootDir, 'package.json'),
  ].sort();

  for (const filePath of inputs) {
    if (!fs.existsSync(filePath)) {
      continue;
    }
    hash.update(path.relative(rootDir, filePath).replaceAll('\\', '/'));
    hash.update('\0');
    hash.update(fs.readFileSync(filePath));
    hash.update('\0');
  }

  return hash.digest('hex').slice(0, 16);
}

function getPublicPrecacheEntries(rootDir) {
  const publicDir = path.join(rootDir, 'public');
  const files = collectFiles(publicDir);

  return files
    .map((filePath) => {
      const relativePath = path
        .relative(publicDir, filePath)
        .replaceAll('\\', '/');
      const baseName = path.posix.basename(relativePath);
      if (
        baseName.startsWith('.') ||
        relativePath === 'sw.js' ||
        relativePath === 'sw.js.map' ||
        relativePath.startsWith('swe-worker')
      ) {
        return null;
      }

      return {
        url: `/${relativePath}`,
        revision: hashFile(filePath).slice(0, 16),
      };
    })
    .filter(Boolean);
}

const projectRoot = process.cwd();
const withSerwist = withSerwistInit({
  swSrc: 'src/app/sw.ts',
  swDest: 'public/sw.js',
  additionalPrecacheEntries: [
    { url: '/', revision: computeAppRevision(projectRoot) },
    ...getPublicPrecacheEntries(projectRoot),
  ],
  disable: process.env.NODE_ENV !== 'production',
});

export default withSerwist({
  output: 'export',
});
