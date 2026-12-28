import { resolve, extname } from "node:path";

const internal = process.env.FLENOQ_INTERNAL_URL;
if (!internal) throw new Error("FLENOQ_INTERNAL_URL is required");
const target = new URL(internal);
if (!["http:", "https:"].includes(target.protocol) || target.username || target.password ||
    target.pathname !== "/" || target.search || target.hash) throw new Error("Invalid internal URL");
const root = resolve(import.meta.dir, "dist");
const port = Number(process.env.PORT || 3000);
const security = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
};

Bun.serve({
  hostname: "0.0.0.0", port,
  async fetch(req) {
    const url = new URL(req.url);
    const path = url.pathname;
    if (path === "/mcp" || path.startsWith("/.well-known/oauth-") || path === "/auth" || path.startsWith("/auth/") || path === "/v1" || path.startsWith("/v1/") || path.startsWith("/health/")) {
      const headers = new Headers(req.headers);
      for (const key of [...headers.keys()]) {
        if (["host", "connection", "transfer-encoding", "accept-encoding", "forwarded"].includes(key.toLowerCase()) ||
          key.toLowerCase().startsWith("x-forwarded-")) headers.delete(key);
      }
      try {
        const upstream = await fetch(target.origin + path + url.search, {
          method: req.method, headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : req.body,
          redirect: "manual", signal: req.signal,
        });
        return upstream;
      } catch {
        return new Response("Backend unavailable", { status: 502, headers: { "Cache-Control": "no-store" } });
      }
    }
    if (!["GET", "HEAD"].includes(req.method)) return new Response(null, { status: 405 });
    let decoded: string;
    try { decoded = decodeURIComponent(path); } catch { return new Response(null, { status: 400 }); }
    const file = resolve(root, "." + decoded);
    if (file !== root && !file.startsWith(root + "/")) return new Response(null, { status: 404 });
    const asset = Bun.file(file);
    const exists = file !== root && await asset.exists();
    if (!exists && extname(decoded)) return new Response(null, { status: 404 });
    const body = exists ? asset : Bun.file(resolve(root, "index.html"));
    if (!(await body.exists())) return new Response("Build dashboard first", { status: 503 });
    return new Response(req.method === "HEAD" ? null : body, { headers: {
      ...security, "Content-Type": body.type || "application/octet-stream",
      "Cache-Control": exists && path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
    } });
  },
});
