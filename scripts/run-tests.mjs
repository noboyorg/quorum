import { readdirSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const IGNORE_DIRS = new Set(['node_modules', 'dist', '.git']);

function collectTestFiles(dir, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!IGNORE_DIRS.has(entry.name)) {
        collectTestFiles(path.join(dir, entry.name), out);
      }
    } else if (entry.isFile() && entry.name.endsWith('.test.ts')) {
      out.push(path.join(dir, entry.name));
    }
  }
}

const files = [];
collectTestFiles(process.cwd(), files);
files.sort();

const tsxBin = path.join(
  process.cwd(),
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'tsx.cmd' : 'tsx'
);

const res = spawnSync(tsxBin, ['--test', ...files], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

process.exit(res.status ?? 1);
