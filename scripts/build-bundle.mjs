#!/usr/bin/env node
// scripts/build-bundle.mjs — assembles the Snip bundle branch
// Usage:  node scripts/build-bundle.mjs [--push]
// Works on Windows, macOS, and Linux; zero npm dependencies.
import { execSync, spawnSync } from 'node:child_process';
import {
  existsSync, mkdirSync, copyFileSync, readdirSync,
  statSync, writeFileSync, rmSync,
} from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT   = join(__dirname, '..');   // superproject root
const BUNDLE = join(ROOT, 'bundle');
const PUSH   = process.argv.includes('--push');

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Run a shell command, inheriting stdio, and throw on failure. */
function run(cmd, opts = {}) {
  console.log(`  $ ${cmd}`);
  execSync(cmd, { stdio: 'inherit', shell: true, ...opts });
}

/** Returns true when git's staged index differs from HEAD (i.e. something to commit). */
function hasStagedChanges(cwd) {
  return spawnSync('git', ['diff', '--cached', '--quiet'], { cwd }).status !== 0;
}

/** Recursively copy src directory → dest directory. */
function copyDir(src, dest) {
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(src)) {
    const s = join(src, entry);
    const d = join(dest, entry);
    statSync(s).isDirectory() ? copyDir(s, d) : copyFileSync(s, d);
  }
}

// ── Step 1: Update source submodules to branch tips ───────────────────────────
console.log('\n[1] Updating backend / frontend / cli to their branch tips...');
run('git submodule update --init --remote backend frontend cli', { cwd: ROOT });

// ── Step 2: Build the Angular frontend ───────────────────────────────────────
console.log('\n[2] Building Angular frontend...');
run('npm install', { cwd: join(ROOT, 'frontend') });
run('npx @angular/cli@19 build', { cwd: join(ROOT, 'frontend') });

const INDEX_HTML = join(ROOT, 'frontend', 'dist', 'snip-frontend', 'browser', 'index.html');
if (!existsSync(INDEX_HTML)) {
  process.stderr.write(
    'ERROR: frontend build succeeded but dist/snip-frontend/browser/index.html is missing.\n'
  );
  process.exit(1);
}
console.log('  ✓ dist/snip-frontend/browser/index.html present');

// ── Step 3: Assemble bundle/ ──────────────────────────────────────────────────
console.log('\n[3] Assembling bundle/...');

// Copy Bun server and CLI
copyFileSync(join(ROOT, 'backend', 'server.js'), join(BUNDLE, 'server.js'));
copyFileSync(join(ROOT, 'cli',     'cli.js'),    join(BUNDLE, 'cli.js'));
console.log('  ✓ server.js + cli.js');

// Copy Angular build output → bundle/public/
const PUBLIC = join(BUNDLE, 'public');
if (existsSync(PUBLIC)) rmSync(PUBLIC, { recursive: true, force: true });
copyDir(join(ROOT, 'frontend', 'dist', 'snip-frontend', 'browser'), PUBLIC);
console.log('  ✓ frontend build → bundle/public/');

// .env — Bun reads this automatically; switches server into also-serve-the-UI mode
writeFileSync(join(BUNDLE, '.env'), 'PUBLIC_DIR=./public\n', 'utf8');
console.log('  ✓ .env  (PUBLIC_DIR=./public)');

// package.json — NO "type" field so cli.js stays CommonJS-compatible under plain node
writeFileSync(
  join(BUNDLE, 'package.json'),
  JSON.stringify(
    {
      name: 'snip-bundle',
      version: '1.0.0',
      description: 'Snip URL shortener — self-contained bundle (backend + frontend)',
      scripts: { start: 'bun server.js' },
    },
    null,
    2
  ) + '\n',
  'utf8'
);
console.log('  ✓ package.json');

// Dockerfile
writeFileSync(
  join(BUNDLE, 'Dockerfile'),
  [
    'FROM oven/bun:1-alpine',
    'WORKDIR /app',
    'COPY . .',
    'ENV PORT=3000',
    'EXPOSE 3000',
    'CMD bun server.js',
    '',
  ].join('\n'),
  'utf8'
);
console.log('  ✓ Dockerfile');

// .dockerignore
writeFileSync(
  join(BUNDLE, '.dockerignore'),
  ['.git', 'node_modules', '*.log', ''].join('\n'),
  'utf8'
);
console.log('  ✓ .dockerignore');

// railway.json — selects the Dockerfile builder
writeFileSync(
  join(BUNDLE, 'railway.json'),
  JSON.stringify(
    {
      $schema: 'https://railway.app/railway.schema.json',
      build: { builder: 'DOCKERFILE' },
      deploy: { startCommand: 'bun server.js' },
    },
    null,
    2
  ) + '\n',
  'utf8'
);
console.log('  ✓ railway.json');

// ── Step 4: Commit inside bundle/ ─────────────────────────────────────────────
console.log('\n[4] Committing inside bundle/...');
run('git add -A', { cwd: BUNDLE });

if (hasStagedChanges(BUNDLE)) {
  run('git commit -m "chore: update generated bundle"', { cwd: BUNDLE });
  console.log('  ✓ bundle/: committed');
} else {
  console.log('  ✓ bundle/: nothing changed — skipping commit');
}

// ── Step 5: Bump submodule pointers in superproject ───────────────────────────
console.log('\n[5] Bumping superproject submodule pointers...');
run('git add backend frontend cli bundle', { cwd: ROOT });

if (hasStagedChanges(ROOT)) {
  run('git commit -m "chore: bump submodule pointers"', { cwd: ROOT });
  console.log('  ✓ superproject: committed pointer bump');
} else {
  console.log('  ✓ superproject: nothing changed — skipping commit');
}

// ── Step 6: Push (only with --push) ───────────────────────────────────────────
if (PUSH) {
  console.log('\n[6] Pushing...');
  // The bundle submodule checkout is a detached HEAD — push explicitly to branch name
  run('git push origin HEAD:bundle', { cwd: BUNDLE });
  console.log('  ✓ bundle branch pushed');
  run('git push origin main', { cwd: ROOT });
  console.log('  ✓ main pushed');
} else {
  console.log('\n[6] Skipping push (re-run with --push to publish)');
}

console.log('\n✓ Build complete!');
