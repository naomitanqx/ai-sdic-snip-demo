#!/usr/bin/env node
'use strict';

const { request: httpReq } = require('http');
const { request: httpsReq } = require('https');
const { spawn } = require('child_process');

const BASE = (process.env.SNIP_API ?? 'http://localhost:3000').replace(/\/$/, '');

// ── Utilities ─────────────────────────────────────────────────────────────────

function die(msg) {
  process.stderr.write(msg + '\n');
  process.exit(1);
}

function usage() {
  console.log(
    'Snip CLI — tiny URL shortener\n' +
    '\n' +
    'Usage:\n' +
    '  snip add <url>    Shorten a URL and print the short link\n' +
    '  snip ls           List all short links (code / hits / url)\n' +
    '  snip open <code>  Resolve a short code and open it in the browser\n' +
    '  snip help         Show this message\n' +
    '\n' +
    'Environment:\n' +
    '  SNIP_API          Backend base URL (default: http://localhost:3000)'
  );
}

/**
 * Thin wrapper around global fetch for JSON API calls.
 * Exits with an error message if the network is unreachable.
 */
async function apiFetch(path, options) {
  try {
    return await fetch(`${BASE}${path}`, options);
  } catch (err) {
    die(`Cannot reach backend at ${BASE}: ${err.message}`);
  }
}

/**
 * Manual redirect: makes a raw HTTP/HTTPS request and returns
 * { status, location } without following the redirect.
 * Uses the http/https built-in modules so the Location header
 * remains accessible (fetch's redirect:'manual' returns an opaque
 * response with no headers in Node's undici implementation).
 */
function manualGet(urlStr) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const lib = url.protocol === 'https:' ? httpsReq : httpReq;
    const req = lib(url, { method: 'GET' }, (res) => {
      res.resume(); // drain and discard the body
      resolve({ status: res.statusCode, location: res.headers.location ?? null });
    });
    req.on('error', reject);
    req.end();
  });
}

function openBrowser(url) {
  const map = {
    win32:  ['cmd',      ['/c', 'start', '', url]],
    darwin: ['open',     [url]],
  };
  const [bin, args] = map[process.platform] ?? ['xdg-open', [url]];
  spawn(bin, args, { detached: true, stdio: 'ignore' }).unref();
}

// ── Commands ─────────────────────────────────────────────────────────────────

async function add(url) {
  if (!url) die('Usage: snip add <url>');

  const res = await apiFetch('/api/links', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });

  let data;
  try { data = await res.json(); } catch { data = {}; }

  if (!res.ok) die(`Error ${res.status}: ${data.error ?? res.statusText}`);
  console.log(data.shortUrl);
}

async function ls() {
  const res = await apiFetch('/api/links');

  let data;
  try { data = await res.json(); } catch { data = []; }

  if (!res.ok) die(`Error ${res.status}: ${data.error ?? res.statusText}`);

  if (!Array.isArray(data) || data.length === 0) {
    console.log('No links yet.');
    return;
  }

  // Aligned columns: CODE  HITS  URL
  const cW = Math.max(4, ...data.map((l) => l.code.length));
  const hW = Math.max(4, ...data.map((l) => String(l.hits).length));

  console.log(`${'CODE'.padEnd(cW)}  ${'HITS'.padStart(hW)}  URL`);
  console.log(`${'-'.repeat(cW)}  ${'-'.repeat(hW)}  ${'-'.repeat(20)}`);
  for (const l of data) {
    console.log(`${l.code.padEnd(cW)}  ${String(l.hits).padStart(hW)}  ${l.url}`);
  }
}

async function open(code) {
  if (!code) die('Usage: snip open <code>');

  let result;
  try {
    result = await manualGet(`${BASE}/${code}`);
  } catch (err) {
    die(`Cannot reach backend at ${BASE}: ${err.message}`);
  }

  if (result.status === 404) die(`Unknown code: ${code}`);
  if (result.status !== 302 && result.status !== 301) {
    die(`Unexpected response status ${result.status} for code: ${code}`);
  }
  if (!result.location) die('Redirect response had no Location header');

  openBrowser(result.location);
  console.log(`Opening: ${result.location}`);
}

// ── Main ──────────────────────────────────────────────────────────────────────

const [, , cmd, arg] = process.argv;

switch (cmd) {
  case 'add':
    add(arg).catch((err) => die(err.message));
    break;
  case 'ls':
    ls().catch((err) => die(err.message));
    break;
  case 'open':
    open(arg).catch((err) => die(err.message));
    break;
  case 'help':
  case undefined:
    usage();
    break;
  default:
    process.stderr.write(`Unknown command: ${cmd}\n\n`);
    usage();
    process.exit(1);
}
