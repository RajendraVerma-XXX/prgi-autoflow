const fs = require('node:fs');
const path = require('node:path');

const targets = [
  'dist',
  'release',
  'playwright-report',
  'artifacts/test-results'
];

for (const target of targets) {
  const resolved = path.resolve(process.cwd(), target);
  fs.rmSync(resolved, { recursive: true, force: true });
}

process.stdout.write('Clean completed.\n');
