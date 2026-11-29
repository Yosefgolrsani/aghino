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

function cleanText(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

async function verifiedUser(request, env) {
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return { error: "unauthorized", status: 401 };
  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) {
    return { error: "auth_configuration_missing", status: 503 };
  }

  const response = await fetch(env.SUPABASE_URL.replace(/\/$/, "") + "/auth/v1/user", {
    headers: {
      apikey: env.SUPABASE_PUBLISHABLE_KEY,
      Authorization: "Bearer " + match[1],
    },
  });
  if (!response.ok) return { error: "invalid_session", status: 401 };

  const user = await response.json();
  if (!user.id || !user.email || !(user.email_confirmed_at || user.confirmed_at)) {
    return { error: "email_not_confirmed", status: 403 };
  }
  return { user };
}

async function ensureProfile(db, authUser) {
  const email = cleanText(authUser.email, 254).toLowerCase();
  const metaName = authUser.user_metadata && (
    authUser.user_metadata.full_name || authUser.user_metadata.name
  );
  const displayName = cleanText(metaName, 80) || email.split("@")[0].slice(0, 80) || "کاربر آگهینو";

  await db.prepare(
    `INSERT OR IGNORE INTO users (id, email, display_name)
     VALUES (?, ?, ?)`
  ).bind(authUser.id, email, displayName).run();

  const profile = await db.prepare(
    "SELECT id, email, phone, display_name, avatar_url, role, status, created_at FROM users WHERE id = ?"
  ).bind(authUser.id).first();

  if (!profile) throw new Error("profile_create_failed");
  if (profile.status !== "active") return { suspended: true };
  return profile;
}

async function authenticatedProfile(request, env) {
  const auth = await verifiedUser(request, env);
  if (auth.error) return auth;
  const profile = await ensureProfile(env.DB, auth.user);
  if (profile.suspended) return { error: "account_suspended", status: 403 };
  return { profile };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      if (!env.DB) {
        return json({ ok: false, error: "database_binding_missing" }, 503);
      }

      try {
        if (url.pathname === "/api/health" && request.method === "GET") {
          await env.DB.prepare("SELECT 1 AS ok").first();
          return json({ ok: true, app: "Aghino", database: "connected" });
        }

        if (url.pathname === "/api/listings" && request.method === "GET") {
          const limit = boundedInt(url.searchParams.get("limit"), 24, 1, 60);
          const offset = boundedInt(url.searchParams.get("offset"), 0, 0, 10000);
          const category = cleanText(url.searchParams.get("category"), 60);
          const city = cleanText(url.searchParams.get("city"), 80);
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

        if (url.pathname === "/api/domains" && request.method === "GET") {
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

        if (url.pathname === "/api/me" && request.method === "GET") {
          const auth = await authenticatedProfile(request, env);
          if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
          const counts = await env.DB.prepare(
            "SELECT COUNT(*) AS total FROM listings WHERE seller_id = ?"
          ).bind(auth.profile.id).first();
          return json({ ok: true, user: auth.profile, listing_count: counts?.total || 0 });
        }

        if (url.pathname === "/api/me/listings" && request.method === "GET") {
          const auth = await authenticatedProfile(request, env);
          if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
          const rows = await env.DB.prepare(
            `SELECT id, category, title, description, price, price_type, province, city,
                    status, created_at, updated_at
             FROM listings WHERE seller_id = ?
             ORDER BY created_at DESC LIMIT 100`
          ).bind(auth.profile.id).all();
          return json({ ok: true, items: rows.results || [] });
        }

        if (url.pathname === "/api/listings" && request.method === "POST") {
          const auth = await authenticatedProfile(request, env);
          if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
          const contentType = request.headers.get("Content-Type") || "";
          if (!contentType.toLowerCase().includes("application/json")) {
            return json({ ok: false, error: "json_required" }, 415);
          }
          const raw = await request.text();
          if (raw.length > 12000) return json({ ok: false, error: "request_too_large" }, 413);
          let body;
          try { body = JSON.parse(raw); } catch { return json({ ok: false, error: "invalid_json" }, 400); }

          const category = cleanText(body.category, 60);
          const title = cleanText(body.title, 100);
          const description = cleanText(body.description, 3000);
          const province = cleanText(body.province, 80);
          const city = cleanText(body.city, 80);
          const priceType = cleanText(body.price_type, 20) || "fixed";
          const allowedPriceTypes = ["fixed", "negotiable", "free", "contact"];
          let price = body.price === "" || body.price === null || body.price === undefined
            ? null : Number(body.price);

          if (!category || title.length < 4 || description.length < 10) {
            return json({ ok: false, error: "required_fields_invalid" }, 400);
          }
          if (!allowedPriceTypes.includes(priceType)) {
            return json({ ok: false, error: "price_type_invalid" }, 400);
          }
          if (price !== null && (!Number.isSafeInteger(price) || price < 0 || price > 9000000000000000)) {
            return json({ ok: false, error: "price_invalid" }, 400);
          }
          if (["fixed", "negotiable"].includes(priceType) && price === null) {
            return json({ ok: false, error: "price_required" }, 400);
          }
          if (["free", "contact"].includes(priceType)) price = null;

          const id = crypto.randomUUID();
          await env.DB.prepare(
            `INSERT INTO listings
              (id, seller_id, category, title, description, price, price_type, province, city, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
          ).bind(
            id, auth.profile.id, category, title, description, price, priceType,
            province || null, city || null
          ).run();

          const item = await env.DB.prepare(
            "SELECT id, category, title, status, created_at FROM listings WHERE id = ? AND seller_id = ?"
          ).bind(id, auth.profile.id).first();
          return json({ ok: true, item, message: "listing_submitted_for_review" }, 201);
        }

        return json({ ok: false, error: "not_found" }, 404);
      } catch (error) {
        return json({ ok: false, error: "database_error" }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
