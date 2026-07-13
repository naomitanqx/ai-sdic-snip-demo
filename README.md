# Snip — Backend

Tiny URL shortener server built with [Bun](https://bun.sh). Zero npm dependencies.

## Quick start

```bash
bun run server.js
# or
bun start
```

## Environment variables

| Variable                | Default                   | Description                                              |
|-------------------------|---------------------------|----------------------------------------------------------|
| `PORT`                  | `3000`                    | Port to listen on                                        |
| `BASE_URL`              | `http://localhost:<PORT>` | Origin used in `shortUrl` values                         |
| `RAILWAY_PUBLIC_DOMAIN` | —                         | Auto-derives `BASE_URL` as `https://<domain>` when set  |
| `PUBLIC_DIR`            | —                         | When set, serve static files from this folder            |

When `BASE_URL` is not set explicitly, the server checks `RAILWAY_PUBLIC_DOMAIN`
first; if that is also absent it falls back to `http://localhost:<PORT>`.

When `PUBLIC_DIR` is set, `GET /` serves `index.html` from that folder and any
file that matches a request path takes priority over a same-named short code.

## API

### `POST /api/links`
Create a new short link.

**Request body** `application/json`
```json
{ "url": "https://example.com/very/long/path" }
```

**201 Created**
```json
{
  "code": "aB3xZ9",
  "url": "https://example.com/very/long/path",
  "shortUrl": "https://your-domain.com/aB3xZ9",
  "hits": 0,
  "createdAt": "2024-01-01T00:00:00.000Z"
}
```

**400 Bad Request** — invalid JSON or non-http(s) URL.

---

### `GET /api/links`
Return all short links as a JSON array (same shape as above).

---

### `GET /:code`
Redirect to the original URL (`302`), incrementing the hit counter.  
Returns `404` if the code is unknown.
