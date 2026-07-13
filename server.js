import { join, resolve, relative } from "node:path";

// ── Configuration ────────────────────────────────────────────────────────────
const PORT = Number(process.env.PORT) || 3000;
const BASE_URL =
  process.env.BASE_URL ??
  (process.env.RAILWAY_PUBLIC_DOMAIN
    ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`
    : `http://localhost:${PORT}`);
const PUBLIC_DIR = process.env.PUBLIC_DIR ?? null;

// ── CORS ─────────────────────────────────────────────────────────────────────
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

// ── In-memory store ───────────────────────────────────────────────────────────
/** @type {Map<string, { code: string; url: string; shortUrl: string; hits: number; createdAt: string }>} */
const store = new Map();

// ── Base62 code generation ────────────────────────────────────────────────────
const B62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

function randomCode() {
  let code = "";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  for (const byte of bytes) code += B62[byte % 62];
  return code;
}

function uniqueCode() {
  let code;
  do {
    code = randomCode();
  } while (store.has(code));
  return code;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

async function tryStatic(pathname) {
  if (!PUBLIC_DIR) return null;

  const root = resolve(PUBLIC_DIR);
  const rel = pathname === "/" ? "index.html" : pathname;
  const absolute = resolve(join(root, rel));

  // Path-traversal guard: resolved path must stay inside PUBLIC_DIR
  if (relative(root, absolute).startsWith("..")) return null;

  const file = Bun.file(absolute);
  return (await file.exists()) ? new Response(file, { headers: CORS_HEADERS }) : null;
}

// ── Server ────────────────────────────────────────────────────────────────────
Bun.serve({
  port: PORT,

  async fetch(req) {
    const { pathname } = new URL(req.url);
    const { method } = req;

    // OPTIONS preflight
    if (method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // POST /api/links — create a short link
    if (method === "POST" && pathname === "/api/links") {
      let body;
      try {
        body = await req.json();
      } catch {
        return jsonResponse({ error: "Invalid JSON" }, 400);
      }

      let parsed;
      try {
        parsed = new URL(body?.url ?? "");
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          throw new Error("Non-http(s) protocol");
        }
      } catch {
        return jsonResponse({ error: "url must be a valid http or https URL" }, 400);
      }

      const code = uniqueCode();
      const link = {
        code,
        url: parsed.href,
        shortUrl: `${BASE_URL}/${code}`,
        hits: 0,
        createdAt: new Date().toISOString(),
      };
      store.set(code, link);
      return jsonResponse(link, 201);
    }

    // GET /api/links — list all links
    if (method === "GET" && pathname === "/api/links") {
      return jsonResponse([...store.values()]);
    }

    // All remaining routes must be GET
    if (method !== "GET") {
      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    // Static files win over short codes (PUBLIC_DIR must be set)
    const staticResponse = await tryStatic(pathname);
    if (staticResponse) return staticResponse;

    // GET /:code — redirect to original URL, incrementing hits
    if (pathname.length > 1) {
      const code = pathname.slice(1);
      const link = store.get(code);
      if (link) {
        link.hits++;
        return new Response(null, {
          status: 302,
          headers: { ...CORS_HEADERS, Location: link.url },
        });
      }
    }

    return jsonResponse({ error: "Not found" }, 404);
  },
});

console.log(`Snip listening on :${PORT}  BASE_URL=${BASE_URL}`);
