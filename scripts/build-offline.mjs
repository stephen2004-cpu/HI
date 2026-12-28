import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const worker = readFileSync('scripts/service-worker.js', 'utf8');
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) =>
    (entry.parentPath + '/' + entry.name).replaceAll('\\', '/').slice(4),
  )
  .filter(
    (path) =>
      path !== '/sw.js' &&
      path !== '/cap-nhat-iphone.html' &&
      !path.endsWith('.map'),
  )
  .sort();
const hash = createHash('sha256').update(worker);
for (const path of files) hash.update(path).update(readFileSync('dist' + path));
writeFileSync(
  'dist/sw.js',
  'const version = "lbd-shell-' +
    hash.digest('hex') +
    '";\nconst files = ' +
    JSON.stringify(files) +
    ';\n' +
    worker,
);
