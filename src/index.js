const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });

function boundedInt(value, fallback, min, max) {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return json({ ok: false, error: "method_not_allowed" }, 405);
      }

      if (!env.DB) {
        return json({ ok: false, error: "database_binding_missing" }, 503);
      }

      try {
        if (url.pathname === "/api/health") {
          await env.DB.prepare("SELECT 1 AS ok").first();
          return json({ ok: true, app: "Aghino", database: "connected" });
        }

        if (url.pathname === "/api/listings") {
          const limit = boundedInt(url.searchParams.get("limit"), 24, 1, 60);
          const offset = boundedInt(url.searchParams.get("offset"), 0, 0, 10000);
          const category = (url.searchParams.get("category") || "").trim().slice(0, 60);
          const city = (url.searchParams.get("city") || "").trim().slice(0, 80);
          const where = ["status = 'published'"];
          const binds = [];
          if (category) { where.push("category = ?"); binds.push(category); }
          if (city) { where.push("city = ?"); binds.push(city); }
          binds.push(limit, offset);
          const rows = await env.DB.prepare(
            `SELECT id, category, title, description, price, price_type,
                    province, city, images_json, view_count, created_at
             FROM listings WHERE ${where.join(" AND ")}
             ORDER BY created_at DESC LIMIT ? OFFSET ?`
          ).bind(...binds).all();
          return json({ ok: true, items: rows.results || [], limit, offset });
        }

        if (url.pathname === "/api/domains") {
          const limit = boundedInt(url.searchParams.get("limit"), 24, 1, 60);
          const offset = boundedInt(url.searchParams.get("offset"), 0, 0, 10000);
          const rows = await env.DB.prepare(
            `SELECT id, domain_name, extension, price, price_type, description, created_at
             FROM domain_listings
             WHERE status = 'published'
             ORDER BY created_at DESC LIMIT ? OFFSET ?`
          ).bind(limit, offset).all();
          return json({ ok: true, items: rows.results || [], limit, offset });
        }

        return json({ ok: false, error: "not_found" }, 404);
      } catch (error) {
        return json({ ok: false, error: "database_error" }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
