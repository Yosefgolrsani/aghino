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

async function readJson(request, maxBytes = 12000) {
  const contentType = request.headers.get("Content-Type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return { error: "json_required", status: 415 };
  }
  const raw = await request.text();
  if (raw.length > maxBytes) return { error: "request_too_large", status: 413 };
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return { error: "invalid_json", status: 400 };
    }
    return { value };
  } catch {
    return { error: "invalid_json", status: 400 };
  }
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
  const displayName = cleanText(metaName, 80) ||
    email.split("@")[0].slice(0, 80) || "کاربر آگهینو";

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

async function verifiedAdmin(request, env) {
  const auth = await verifiedUser(request, env);
  if (auth.error) return auth;
  const allowed = (env.ADMIN_EMAILS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  const email = cleanText(auth.user.email, 254).toLowerCase();
  if (!allowed.length || !allowed.includes(email)) return { error: 'admin_forbidden', status: 403 };
  return { user: auth.user };
}

async function authenticatedProfile(request, env) {
  const auth = await verifiedUser(request, env);
  if (auth.error) return auth;
  const profile = await ensureProfile(env.DB, auth.user);
  if (profile.suspended) return { error: "account_suspended", status: 403 };
  return { profile };
}

function validPrice(body, allowedPriceTypes) {
  const priceType = cleanText(body.price_type, 20) || "fixed";
  let price = body.price === "" || body.price === null || body.price === undefined
    ? null : Number(body.price);
  if (!allowedPriceTypes.includes(priceType)) return { error: "price_type_invalid" };
  if (price !== null && (!Number.isSafeInteger(price) || price < 0 || price > 9000000000000000)) {
    return { error: "price_invalid" };
  }
  if (priceType === "fixed" && price === null) {
    return { error: "price_required" };
  }
  if (["free", "contact"].includes(priceType)) price = null;
  return { priceType, price };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Keep the maintenance page until the official opening time.
    // Preview deployments may show the launch page early with ?launch_test=1.
    const isPublicPage = url.pathname === "/" || (url.pathname.endsWith(".html") && url.pathname !== "/market-tv.html");
    const previewLaunchTest = url.hostname.endsWith(".workers.dev") &&
      url.searchParams.get("launch_test") === "1";
    const launchAt = Date.parse("2026-12-01T20:30:00Z"); // 11 Azar 1405, 00:00 Iran time
    if (isPublicPage && env.ASSETS && (previewLaunchTest || Date.now() >= launchAt)) {
      const launchUrl = new URL("/market-tv.html", url);
      return env.ASSETS.fetch(new Request(launchUrl.toString(), request));
    }

    // Public market feed must not depend on the D1 database binding.
    if (url.pathname === "/api/market-prices" && request.method === "GET") {
      try {
        const upstream = await fetch("https://nerkhara.com/api/v1/latest.json", {
          headers: { "accept": "application/json", "user-agent": "AghinoMarketTV/1.0" },
          cf: { cacheTtl: 60, cacheEverything: true }
        });
        if (!upstream.ok) {
          return json({ ok: false, error: "market_source_unavailable", status: upstream.status }, 502);
        }
        const data = await upstream.json();
        const items = Array.isArray(data?.items) ? data.items : [];
        if (!items.length) {
          return json({ ok: false, error: "market_source_format_invalid" }, 502);
        }
        return json({ ok: true, items, source: "NerkhAra", fetched_at: new Date().toISOString() });
      } catch (error) {
        return json({ ok: false, error: "market_source_connection_failed" }, 502);
      }
    }

    if (url.pathname.startsWith("/api/")) {
      if (!env.DB) {
        return json({ ok: false, error: "database_binding_missing" }, 503);
      }

      try {
        if (url.pathname === "/api/health" && request.method === "GET") {
          await env.DB.prepare("SELECT 1 AS ok").first();
          return json({ ok: true, app: "Aghino", database: "connected" });
        }

        await env.DB.prepare("CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, listing_id TEXT REFERENCES listings(id), domain_listing_id TEXT, buyer_id TEXT NOT NULL REFERENCES users(id), seller_id TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE, sender_id TEXT NOT NULL REFERENCES users(id), body TEXT NOT NULL, read_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS listing_contacts (listing_id TEXT PRIMARY KEY REFERENCES listings(id) ON DELETE CASCADE, phone_number TEXT NOT NULL, phone_public INTEGER NOT NULL DEFAULT 0)").run();
        if (url.pathname === "/api/conversations" && request.method === "POST") {
          const auth = await authenticatedProfile(request, env); if (auth.error) return json({ok:false,error:auth.error},auth.status);
          const parsed = await readJson(request); if (parsed.error) return json({ok:false,error:parsed.error},parsed.status);
          const listingId = cleanText(parsed.value.listing_id,80);
          const listing = await env.DB.prepare("SELECT id,seller_id,title FROM listings WHERE id=? AND status='published'").bind(listingId).first();
          if (!listing) return json({ok:false,error:"listing_not_found"},404);
          if (listing.seller_id === auth.profile.id) return json({ok:false,error:"cannot_message_self"},400);
          let conv = await env.DB.prepare("SELECT id FROM conversations WHERE listing_id=? AND buyer_id=? AND seller_id=? ORDER BY created_at DESC LIMIT 1").bind(listingId,auth.profile.id,listing.seller_id).first();
          if (!conv) { const id=crypto.randomUUID(); await env.DB.prepare("INSERT INTO conversations (id,listing_id,buyer_id,seller_id) VALUES (?,?,?,?)").bind(id,listingId,auth.profile.id,listing.seller_id).run(); conv={id}; }
          return json({ok:true,conversation_id:conv.id,listing_title:listing.title});
        }
        if (url.pathname === "/api/conversations" && request.method === "GET") {
          const auth=await authenticatedProfile(request,env); if(auth.error)return json({ok:false,error:auth.error},auth.status);
          const rows=await env.DB.prepare("SELECT c.id,c.listing_id,l.title AS listing_title,(SELECT body FROM messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message FROM conversations c LEFT JOIN listings l ON l.id=c.listing_id WHERE c.buyer_id=? OR c.seller_id=? ORDER BY c.updated_at DESC LIMIT 50").bind(auth.profile.id,auth.profile.id).all();
          return json({ok:true,items:rows.results||[]});
        }
        const chatMatch=url.pathname.match(/^\/api\/conversations\/([a-f0-9-]+)\/messages$/i);
        if(chatMatch && (request.method==="GET" || request.method==="POST")) {
          const auth=await authenticatedProfile(request,env); if(auth.error)return json({ok:false,error:auth.error},auth.status);
          const conv=await env.DB.prepare("SELECT id FROM conversations WHERE id=? AND (buyer_id=? OR seller_id=?)").bind(chatMatch[1],auth.profile.id,auth.profile.id).first();
          if(!conv)return json({ok:false,error:"conversation_not_found"},404);
          if(request.method==="GET"){const rows=await env.DB.prepare("SELECT id,sender_id,body,created_at FROM messages WHERE conversation_id=? ORDER BY created_at ASC LIMIT 200").bind(chatMatch[1]).all();return json({ok:true,items:rows.results||[]});}
          const parsed=await readJson(request,5000);if(parsed.error)return json({ok:false,error:parsed.error},parsed.status);
          const body=cleanText(parsed.value.body,2000);if(!body)return json({ok:false,error:"message_required"},400);
          const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO messages (id,conversation_id,sender_id,body) VALUES (?,?,?,?)").bind(id,chatMatch[1],auth.profile.id,body).run();
          await env.DB.prepare("UPDATE conversations SET updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(chatMatch[1]).run();return json({ok:true,id},201);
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
            `SELECT l.id, l.category, l.title, l.description, l.price, l.price_type,
                    l.province, l.city, l.images_json, l.view_count, l.created_at,
                    CASE WHEN c.phone_public=1 THEN c.phone_number ELSE NULL END AS contact_phone
             FROM listings l LEFT JOIN listing_contacts c ON c.listing_id=l.id
             WHERE ${where.map(x => x.replace("status","l.status").replace("category","l.category").replace("city","l.city")).join(" AND ")}
             ORDER BY l.created_at DESC LIMIT ? OFFSET ?`
          ).bind(...binds).all();
          return json({ ok: true, items: rows.results || [], limit, offset });
        }

        if (url.pathname === "/api/domains" && request.method === "GET") {
          const limit = boundedInt(url.searchParams.get("limit"), 24, 1, 60);
          const offset = boundedInt(url.searchParams.get("offset"), 0, 0, 10000);
          const extension = cleanText(url.searchParams.get("extension"), 20).toLowerCase();
          const where = ["status = 'published'"];
          const binds = [];
          if (extension) { where.push("extension = ?"); binds.push(extension); }
          binds.push(limit, offset);
          const rows = await env.DB.prepare(
            `SELECT id, domain_name, extension, price, price_type, description, created_at
             FROM domain_listings WHERE ${where.join(" AND ")}
             ORDER BY created_at DESC LIMIT ? OFFSET ?`
          ).bind(...binds).all();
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

        const editListingMatch = url.pathname.match(/^\/api\/me\/listings\/([^/]+)$/);
        if (editListingMatch && request.method === "PATCH") {
          const auth = await authenticatedProfile(request, env);
          if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
          const parsed = await readJson(request);
          if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
          const body = parsed.value;
          const category = cleanText(body.category, 60);
          const title = cleanText(body.title, 100);
          const description = cleanText(body.description, 3000);
          const province = cleanText(body.province, 80);
          const city = cleanText(body.city, 80);
          const contactPhone = cleanText(body.contact_phone, 20).replace(/[\s-]/g, "");
          const phonePublic = body.phone_public === true;
          if (contactPhone && !/^09[0-9]{9}$/.test(contactPhone)) {
            return json({ ok: false, error: "contact_phone_invalid" }, 400);
          }
          if (phonePublic && !contactPhone) {
            return json({ ok: false, error: "contact_phone_required" }, 400);
          }
          const pricing = validPrice(body, ["fixed", "negotiable", "free", "contact"]);
          if (!category || title.length < 4 || description.length < 10) {
            return json({ ok: false, error: "required_fields_invalid" }, 400);
          }
          if (pricing.error) return json({ ok: false, error: pricing.error }, 400);
          const result = await env.DB.prepare(
            `UPDATE listings
             SET category = ?, title = ?, description = ?, price = ?, price_type = ?,
                 province = ?, city = ?, status = 'pending',
                 updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
             WHERE id = ? AND seller_id = ?`
          ).bind(category, title, description, pricing.price, pricing.priceType,
            province || null, city || null, editListingMatch[1], auth.profile.id).run();
          if (!result.meta?.changes) return json({ ok: false, error: "listing_not_found" }, 404);
          if (contactPhone) {
            await env.DB.prepare(
              "INSERT INTO listing_contacts (listing_id, phone_number, phone_public) VALUES (?, ?, ?) ON CONFLICT(listing_id) DO UPDATE SET phone_number = excluded.phone_number, phone_public = excluded.phone_public"
            ).bind(editListingMatch[1], contactPhone, phonePublic ? 1 : 0).run();
          } else {
            await env.DB.prepare("DELETE FROM listing_contacts WHERE listing_id = ?").bind(editListingMatch[1]).run();
          }
          const item = await env.DB.prepare(
            "SELECT id, category, title, status, updated_at FROM listings WHERE id = ? AND seller_id = ?"
          ).bind(editListingMatch[1], auth.profile.id).first();
          return json({ ok: true, item, message: "listing_updated_for_review" });
        }

        if (url.pathname === "/api/me/domain-listings" && request.method === "GET") {
          const auth = await authenticatedProfile(request, env);
          if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
          const rows = await env.DB.prepare(
            `SELECT id, domain_name, extension, price, price_type, description,
                    status, created_at, updated_at
             FROM domain_listings WHERE seller_id = ?
             ORDER BY created_at DESC LIMIT 100`
          ).bind(auth.profile.id).all();
          return json({ ok: true, items: rows.results || [] });
        }

        if (url.pathname === "/api/listings" && request.method === "POST") {
          const auth = await authenticatedProfile(request, env);
          if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
          const parsed = await readJson(request);
          if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
          const body = parsed.value;
          const category = cleanText(body.category, 60);
          const title = cleanText(body.title, 100);
          const description = cleanText(body.description, 3000);
          const province = cleanText(body.province, 80);
          const city = cleanText(body.city, 80);
          const contactPhone = cleanText(body.contact_phone, 20).replace(/[\s-]/g, "");
          const phonePublic = body.phone_public === true;
          if (contactPhone && !/^09[0-9]{9}$/.test(contactPhone)) return json({ok:false,error:"contact_phone_invalid"},400);
          if (phonePublic && !contactPhone) return json({ok:false,error:"contact_phone_required"},400);
          const pricing = validPrice(body, ["fixed", "negotiable", "free", "contact"]);

          if (!category || title.length < 4 || description.length < 10) {
            return json({ ok: false, error: "required_fields_invalid" }, 400);
          }
          if (pricing.error) return json({ ok: false, error: pricing.error }, 400);

          const id = crypto.randomUUID();
          await env.DB.prepare(
            `INSERT INTO listings
              (id, seller_id, category, title, description, price, price_type, province, city, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
          ).bind(
            id, auth.profile.id, category, title, description, pricing.price,
            pricing.priceType, province || null, city || null
          ).run();

          if (contactPhone) await env.DB.prepare("INSERT INTO listing_contacts (listing_id,phone_number,phone_public) VALUES (?,?,?)").bind(id,contactPhone,phonePublic?1:0).run();
          const item = await env.DB.prepare(
            "SELECT id, category, title, status, created_at FROM listings WHERE id = ? AND seller_id = ?"
          ).bind(id, auth.profile.id).first();
          return json({ ok: true, item, message: "listing_submitted_for_review" }, 201);
        }

        if (url.pathname.startsWith("/api/sim-listings") || url.pathname === "/api/me/sim-listings") {
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS sim_listings (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL REFERENCES users(id), phone_number TEXT NOT NULL UNIQUE, operator TEXT NOT NULL, sim_type TEXT NOT NULL, price INTEGER, price_type TEXT NOT NULL DEFAULT 'negotiable', description TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          if (url.pathname === "/api/sim-listings" && request.method === "GET") {
            const rows = await env.DB.prepare("SELECT id, operator, sim_type, substr(phone_number, 1, 4) || '***' || substr(phone_number, -2) AS phone_masked, price, price_type, description, created_at FROM sim_listings WHERE status = 'published' ORDER BY created_at DESC LIMIT 60").all();
            return json({ ok: true, items: rows.results || [] });
          }
          if (url.pathname === "/api/me/sim-listings" && request.method === "GET") {
            const auth = await authenticatedProfile(request, env);
            if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
            const rows = await env.DB.prepare("SELECT id, phone_number, operator, sim_type, price, price_type, description, status, created_at, updated_at FROM sim_listings WHERE seller_id = ? ORDER BY created_at DESC LIMIT 100").bind(auth.profile.id).all();
            return json({ ok: true, items: rows.results || [] });
          }
          if (url.pathname === "/api/sim-listings" && request.method === "POST") {
            const auth = await authenticatedProfile(request, env);
            if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
            const parsed = await readJson(request);
            if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
            const body = parsed.value;
            const phone = cleanText(body.phone_number, 11);
            const operator = cleanText(body.operator, 30);
            const simType = cleanText(body.sim_type, 20);
            const description = cleanText(body.description, 1500);
            const pricing = validPrice(body, ["fixed", "negotiable", "contact"]);
            if (!/^09[0-9]{9}$/.test(phone)) return json({ ok: false, error: "sim_number_invalid" }, 400);
            if (!["همراه اول", "ایرانسل", "رایتل"].includes(operator) || !["دائمی", "اعتباری"].includes(simType)) return json({ ok: false, error: "sim_fields_invalid" }, 400);
            if (pricing.error) return json({ ok: false, error: pricing.error }, 400);
            const id = crypto.randomUUID();
            try {
              await env.DB.prepare("INSERT INTO sim_listings (id, seller_id, phone_number, operator, sim_type, price, price_type, description, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')").bind(id, auth.profile.id, phone, operator, simType, pricing.price, pricing.priceType, description || null).run();
            } catch (error) {
              if (String(error && error.message || "").toLowerCase().includes("unique")) return json({ ok: false, error: "sim_duplicate" }, 409);
              throw error;
            }
            const item = await env.DB.prepare("SELECT id, operator, sim_type, status, created_at FROM sim_listings WHERE id = ? AND seller_id = ?").bind(id, auth.profile.id).first();
            return json({ ok: true, item, message: "sim_submitted_for_review" }, 201);
          }
        }
        if (url.pathname === "/api/domain-listings" && request.method === "POST") {
          const auth = await authenticatedProfile(request, env);
          if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
          const parsed = await readJson(request);
          if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
          const body = parsed.value;
          const domainName = cleanText(body.domain_name, 253).toLowerCase();
          const extension = cleanText(body.extension, 20).toLowerCase();
          const description = cleanText(body.description, 2000);
          const pricing = validPrice(body, ["fixed", "negotiable", "contact"]);

          if (!/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domainName)) {
            return json({ ok: false, error: "domain_name_invalid" }, 400);
          }
          if (!extension || !domainName.endsWith(extension) || !/^\.[a-z]{2,63}$/.test(extension)) {
            return json({ ok: false, error: "domain_extension_invalid" }, 400);
          }
          if (pricing.error) return json({ ok: false, error: pricing.error }, 400);

          const id = crypto.randomUUID();
          await env.DB.prepare(
            `INSERT INTO domain_listings
              (id, seller_id, domain_name, extension, price, price_type, description, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`
          ).bind(
            id, auth.profile.id, domainName, extension, pricing.price,
            pricing.priceType, description || null
          ).run();

          const item = await env.DB.prepare(
            "SELECT id, domain_name, extension, status, created_at FROM domain_listings WHERE id = ? AND seller_id = ?"
          ).bind(id, auth.profile.id).first();
          return json({ ok: true, item, message: "domain_submitted_for_review" }, 201);
        }


        if (url.pathname.startsWith('/api/aghino-tv')) {
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS aghino_tv_programs (id TEXT PRIMARY KEY, title TEXT NOT NULL, channel TEXT NOT NULL, video_url TEXT NOT NULL, embed_url TEXT NOT NULL, description TEXT, status TEXT NOT NULL DEFAULT 'draft', sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          if (url.pathname === '/api/aghino-tv' && request.method === 'GET') {
            const rows = await env.DB.prepare("SELECT id,title,channel,video_url,embed_url,description,sort_order,created_at FROM aghino_tv_programs WHERE status='published' ORDER BY sort_order ASC,created_at DESC LIMIT 200").all();
            return json({ok:true,items:rows.results||[]});
          }
          if (url.pathname === '/api/aghino-tv/admin' && request.method === 'GET') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ok:false,error:admin.error},admin.status);
            const rows = await env.DB.prepare("SELECT id,title,channel,video_url,description,status,sort_order,created_at FROM aghino_tv_programs ORDER BY sort_order ASC,created_at DESC LIMIT 300").all();
            return json({ok:true,items:rows.results||[]});
          }
          if (url.pathname === '/api/aghino-tv/admin' && request.method === 'POST') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ok:false,error:admin.error},admin.status);
            const parsed = await readJson(request);
            if (parsed.error) return json({ok:false,error:parsed.error},parsed.status);
            const body = parsed.value;
            const title = cleanText(body.title,120);
            const description = cleanText(body.description,500);
            const channel = cleanText(body.channel,24);
            const videoUrl = cleanText(body.video_url,1000);
            const sortOrder = boundedInt(body.sort_order,0,0,10000);
            const status = body.status === 'published' ? 'published' : 'draft';
            if (title.length < 2 || !['movie','series','documentary'].includes(channel) || !videoUrl) return json({ok:false,error:'required_fields_invalid'},400);
            let parsedUrl;
            try { parsedUrl = new URL(videoUrl); } catch { return json({ok:false,error:'video_url_invalid'},400); }
            if (parsedUrl.protocol !== 'https:') return json({ok:false,error:'video_url_invalid'},400);
            const host = parsedUrl.hostname.toLowerCase();
            let embedUrl = '';
            if (host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com')) {
              const videoId = host === 'youtu.be' ? parsedUrl.pathname.split('/').filter(Boolean)[0] : (parsedUrl.searchParams.get('v') || parsedUrl.pathname.match(/\/(?:embed|shorts)\/([A-Za-z0-9_-]+)/)?.[1]);
              if (!videoId || !/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) return json({ok:false,error:'video_url_invalid'},400);
              embedUrl = 'https://www.youtube-nocookie.com/embed/' + videoId;
            } else if (host === 'aparat.com' || host.endsWith('.aparat.com')) {
              const match = parsedUrl.pathname.match(/\/v\/([A-Za-z0-9_-]+)/);
              if (!match) return json({ok:false,error:'video_url_invalid'},400);
              embedUrl = 'https://www.aparat.com/video/video/embed/videohash/' + match[1] + '/vt/frame';
            } else if (/\.(mp4|webm)(\?|#|$)/i.test(parsedUrl.pathname+parsedUrl.search)) {
              embedUrl = videoUrl;
            } else return json({ok:false,error:'video_provider_not_supported'},400);
            const id = cleanText(body.id,80) || crypto.randomUUID();
            await env.DB.prepare("INSERT INTO aghino_tv_programs (id,title,channel,video_url,embed_url,description,status,sort_order) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,channel=excluded.channel,video_url=excluded.video_url,embed_url=excluded.embed_url,description=excluded.description,status=excluded.status,sort_order=excluded.sort_order,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(id,title,channel,videoUrl,embedUrl,description,status,sortOrder).run();
            return json({ok:true,id,message:'aghino_tv_program_saved'},201);
          }
          if (url.pathname === '/api/aghino-tv/admin' && request.method === 'DELETE') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ok:false,error:admin.error},admin.status);
            const id = cleanText(url.searchParams.get('id'),80);
            if (!id) return json({ok:false,error:'program_id_required'},400);
            await env.DB.prepare("DELETE FROM aghino_tv_programs WHERE id=?").bind(id).run();
            return json({ok:true});
          }
        }

        if (url.pathname.startsWith('/api/market-tv')) {
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS market_tv_videos (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL, video_url TEXT NOT NULL, embed_url TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          if (url.pathname === '/api/market-tv' && request.method === 'GET') {
            const rows = await env.DB.prepare("SELECT id,title,description,category,video_url,embed_url,created_at FROM market_tv_videos WHERE status='published' ORDER BY created_at DESC LIMIT 100").all();
            return json({ok:true,items:rows.results||[]});
          }
          if (url.pathname === '/api/market-tv/admin' && request.method === 'GET') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ok:false,error:admin.error},admin.status);
            const rows = await env.DB.prepare("SELECT id,title,description,category,video_url,status,created_at FROM market_tv_videos ORDER BY created_at DESC LIMIT 200").all();
            return json({ok:true,items:rows.results||[]});
          }
          if (url.pathname === '/api/market-tv/admin' && request.method === 'POST') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ok:false,error:admin.error},admin.status);
            const parsed = await readJson(request);
            if (parsed.error) return json({ok:false,error:parsed.error},parsed.status);
            const body = parsed.value;
            const title = cleanText(body.title,120);
            const description = cleanText(body.description,1200);
            const category = cleanText(body.category,60);
            const videoUrl = cleanText(body.video_url,500);
            const status = body.status === 'published' ? 'published' : 'draft';
            if (title.length < 4 || description.length < 8 || !category || !videoUrl) return json({ok:false,error:'required_fields_invalid'},400);
            let parsedUrl;
            try { parsedUrl = new URL(videoUrl); } catch { return json({ok:false,error:'video_url_invalid'},400); }
            if (parsedUrl.protocol !== 'https:') return json({ok:false,error:'video_url_invalid'},400);
            const host = parsedUrl.hostname.toLowerCase();
            let embedUrl = '';
            if (host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com')) {
              const videoId = host === 'youtu.be' ? parsedUrl.pathname.split('/').filter(Boolean)[0] : (parsedUrl.searchParams.get('v') || parsedUrl.pathname.match(/\/(?:embed|shorts)\/([A-Za-z0-9_-]+)/)?.[1]);
              if (!videoId || !/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) return json({ok:false,error:'video_url_invalid'},400);
              embedUrl = 'https://www.youtube-nocookie.com/embed/' + videoId;
            } else if (host === 'aparat.com' || host.endsWith('.aparat.com')) {
              const match = parsedUrl.pathname.match(/\/v\/([A-Za-z0-9_-]+)/);
              if (!match) return json({ok:false,error:'video_url_invalid'},400);
              embedUrl = 'https://www.aparat.com/video/video/embed/videohash/' + match[1] + '/vt/frame';
            } else return json({ok:false,error:'video_provider_not_supported'},400);
            const id = cleanText(body.id,80) || crypto.randomUUID();
            await env.DB.prepare("INSERT INTO market_tv_videos (id,title,description,category,video_url,embed_url,status) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,description=excluded.description,category=excluded.category,video_url=excluded.video_url,embed_url=excluded.embed_url,status=excluded.status,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(id,title,description,category,videoUrl,embedUrl,status).run();
            return json({ok:true,id,message:'video_published'},201);
          }
          if (url.pathname === '/api/market-tv/admin' && request.method === 'DELETE') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ok:false,error:admin.error},admin.status);
            const id = cleanText(url.searchParams.get('id'),80);
            if (!id) return json({ok:false,error:'video_id_required'},400);
            await env.DB.prepare("DELETE FROM market_tv_videos WHERE id=?").bind(id).run();
            return json({ok:true});
          }
        }

        if (url.pathname.startsWith('/api/playlist')) {
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS playlist_tracks (id TEXT PRIMARY KEY, title TEXT NOT NULL, artist TEXT NOT NULL, audio_url TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'published', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          if (url.pathname === '/api/playlist' && request.method === 'GET') {
            const rows = await env.DB.prepare("SELECT id,title,artist,audio_url,sort_order FROM playlist_tracks WHERE status='published' ORDER BY sort_order ASC, created_at ASC LIMIT 200").all();
            return json({ok:true,items:rows.results||[]});
          }
          if (url.pathname === '/api/playlist/admin' && request.method === 'GET') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ok:false,error:admin.error},admin.status);
            const rows = await env.DB.prepare("SELECT id,title,artist,audio_url,sort_order,status,created_at FROM playlist_tracks ORDER BY sort_order ASC,created_at ASC LIMIT 300").all();
            return json({ok:true,items:rows.results||[]});
          }
          if (url.pathname === '/api/playlist/admin' && request.method === 'POST') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ok:false,error:admin.error},admin.status);
            const parsed = await readJson(request);
            if (parsed.error) return json({ok:false,error:parsed.error},parsed.status);
            const body = parsed.value;
            const title = cleanText(body.title,120);
            const artist = cleanText(body.artist,100);
            const audioUrl = cleanText(body.audio_url,1000);
            const sortOrder = boundedInt(body.sort_order,0,0,10000);
            if (title.length < 2 || artist.length < 2 || !audioUrl) return json({ok:false,error:'required_fields_invalid'},400);
            let audioPath = '';
            if (audioUrl.startsWith('/media/')) {
              audioPath = audioUrl;
            } else {
              let parsedAudio;
              try { parsedAudio = new URL(audioUrl); } catch { return json({ok:false,error:'audio_url_invalid'},400); }
              if (parsedAudio.protocol !== 'https:' || !/\.(mp3|m4a|aac|ogg|wav|mp4)$/i.test(parsedAudio.pathname)) return json({ok:false,error:'audio_url_must_be_direct_media'},400);
              audioPath = parsedAudio.toString();
            }
            if (audioPath.startsWith('/media/') && !/\.(mp3|m4a|aac|ogg|wav|mp4)(\?.*)?$/i.test(audioPath)) return json({ok:false,error:'audio_url_must_be_direct_media'},400);
            const id = cleanText(body.id,80) || crypto.randomUUID();
            await env.DB.prepare("INSERT INTO playlist_tracks (id,title,artist,audio_url,sort_order,status) VALUES (?,?,?,?,?,'published') ON CONFLICT(id) DO UPDATE SET title=excluded.title,artist=excluded.artist,audio_url=excluded.audio_url,sort_order=excluded.sort_order,status='published'").bind(id,title,artist,audioPath,sortOrder).run();
            return json({ok:true,id,message:'playlist_track_saved'},201);
          }
          if (url.pathname === '/api/playlist/admin' && request.method === 'DELETE') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ok:false,error:admin.error},admin.status);
            const id = cleanText(url.searchParams.get('id'),80);
            if (!id) return json({ok:false,error:'track_id_required'},400);
            await env.DB.prepare("DELETE FROM playlist_tracks WHERE id=?").bind(id).run();
            return json({ok:true});
          }
        }

        if (url.pathname === '/api/news' || url.pathname === '/api/admin/news') {
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS news_posts (id TEXT PRIMARY KEY, title TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, summary TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', author_email TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), published_at TEXT)").run();
          if (url.pathname === '/api/news' && request.method === 'GET') {
            const rows = await env.DB.prepare("SELECT id, title, slug, summary, body, published_at FROM news_posts WHERE status = 'published' ORDER BY published_at DESC LIMIT 30").all();
            return json({ ok: true, items: rows.results || [] });
          }
          if (url.pathname === '/api/admin/news' && request.method === 'GET') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ ok: false, error: admin.error }, admin.status);
            const rows = await env.DB.prepare("SELECT id, title, slug, summary, body, status, created_at, published_at FROM news_posts ORDER BY created_at DESC LIMIT 100").all();
            return json({ ok: true, items: rows.results || [] });
          }
          if (url.pathname === '/api/admin/news' && request.method === 'DELETE') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ ok: false, error: admin.error }, admin.status);
            const id = cleanText(url.searchParams.get('id'), 80);
            if (!id) return json({ ok: false, error: 'news_id_required' }, 400);
            const result = await env.DB.prepare("DELETE FROM news_posts WHERE id = ?").bind(id).run();
            if (!result.meta || result.meta.changes !== 1) return json({ ok: false, error: 'news_not_found' }, 404);
            return json({ ok: true, id, deleted: true });
          }
          if (url.pathname === '/api/admin/news' && request.method === 'POST') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ ok: false, error: admin.error }, admin.status);
            const parsed = await readJson(request, 30000);
            if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
            const status = cleanText(parsed.value.status, 20) || 'draft';
            if (!['draft','published'].includes(status)) return json({ ok: false, error: 'news_fields_invalid' }, 400);
            const now = new Date().toISOString();
            const existingId = cleanText(parsed.value.id, 80);
            if (existingId) {
              const existing = await env.DB.prepare("SELECT id FROM news_posts WHERE id = ?").bind(existingId).first();
              if (!existing) return json({ ok: false, error: 'news_not_found' }, 404);
              const hasContent = ['title','slug','summary','body'].some(key => Object.prototype.hasOwnProperty.call(parsed.value, key));
              if (hasContent) {
                const title = cleanText(parsed.value.title, 140);
                const slug = cleanText(parsed.value.slug, 100).toLowerCase();
                const summary = cleanText(parsed.value.summary, 300);
                const body = cleanText(parsed.value.body, 12000);
                if (title.length < 4 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || summary.length < 10 || body.length < 30) return json({ ok: false, error: 'news_fields_invalid' }, 400);
                try {
                  await env.DB.prepare("UPDATE news_posts SET title=?,slug=?,summary=?,body=?,status=?,updated_at=?,published_at=? WHERE id=?").bind(title,slug,summary,body,status,now,status==='published'?now:null,existingId).run();
                } catch (error) {
                  if (String(error && error.message || '').toLowerCase().includes('unique')) return json({ ok: false, error: 'news_slug_exists' }, 409);
                  throw error;
                }
              } else {
                await env.DB.prepare("UPDATE news_posts SET status=?,updated_at=?,published_at=? WHERE id=?").bind(status,now,status==='published'?now:null,existingId).run();
              }
              return json({ ok: true, id: existingId, status });
            }
            const title = cleanText(parsed.value.title, 140);
            const slug = cleanText(parsed.value.slug, 100).toLowerCase();
            const summary = cleanText(parsed.value.summary, 300);
            const body = cleanText(parsed.value.body, 12000);
            if (title.length < 4 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || summary.length < 10 || body.length < 30) return json({ ok: false, error: 'news_fields_invalid' }, 400);
            const id = crypto.randomUUID();
            try {
              await env.DB.prepare("INSERT INTO news_posts (id,title,slug,summary,body,status,author_email,published_at) VALUES (?,?,?,?,?,?,?,?)").bind(id,title,slug,summary,body,status,admin.user.email,status==='published'?now:null).run();
            } catch (error) {
              if (String(error && error.message || '').toLowerCase().includes('unique')) return json({ ok: false, error: 'news_slug_exists' }, 409);
              throw error;
            }
            return json({ ok: true, id, status }, 201);
          }
        }

        if (url.pathname.startsWith('/api/support') || url.pathname.startsWith('/api/me/support') || url.pathname.startsWith('/api/admin/support')) {
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS support_tickets (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), subject TEXT NOT NULL, category TEXT NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS support_messages (id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE, sender_type TEXT NOT NULL CHECK(sender_type IN ('user','admin')), sender_email TEXT, message TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          if (url.pathname === '/api/support' && request.method === 'POST') {
            const auth = await authenticatedProfile(request, env);
            if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
            const parsed = await readJson(request, 10000);
            if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
            const subject = cleanText(parsed.value.subject, 120);
            const category = cleanText(parsed.value.category, 40);
            const message = cleanText(parsed.value.message, 3000);
            if (subject.length < 4 || !['account','listing','report','other'].includes(category) || message.length < 15) return json({ ok: false, error: 'support_fields_invalid' }, 400);
            const id = crypto.randomUUID();
            await env.DB.prepare("INSERT INTO support_tickets (id,user_id,subject,category,message) VALUES (?,?,?,?,?)").bind(id,auth.profile.id,subject,category,message).run();
            return json({ ok: true, id, status: 'open' }, 201);
          }
          if (url.pathname === '/api/me/support' && request.method === 'GET') {
            const auth = await authenticatedProfile(request, env);
            if (auth.error) return json({ ok: false, error: auth.error }, auth.status);
            const rows = await env.DB.prepare("SELECT id,subject,category,message,status,created_at,updated_at FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC LIMIT 50").bind(auth.profile.id).all();
            const items = [];
            for (const ticket of (rows.results || [])) {
              const replies = await env.DB.prepare("SELECT sender_type,message,created_at FROM support_messages WHERE ticket_id = ? ORDER BY created_at ASC").bind(ticket.id).all();
              items.push({ ...ticket, replies: replies.results || [] });
            }
            return json({ ok: true, items });
          }
          if (url.pathname === '/api/admin/support' && request.method === 'GET') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ ok: false, error: admin.error }, admin.status);
            const rows = await env.DB.prepare("SELECT t.id,t.subject,t.category,t.message,t.status,t.created_at,u.email AS user_email,u.display_name AS user_name FROM support_tickets t JOIN users u ON u.id=t.user_id ORDER BY CASE WHEN t.status='open' THEN 0 ELSE 1 END,t.created_at DESC LIMIT 100").all();
            const items = [];
            for (const ticket of (rows.results || [])) {
              const replies = await env.DB.prepare("SELECT sender_type,sender_email,message,created_at FROM support_messages WHERE ticket_id = ? ORDER BY created_at ASC").bind(ticket.id).all();
              items.push({ ...ticket, replies: replies.results || [] });
            }
            return json({ ok: true, items });
          }
          if (url.pathname === '/api/admin/support/reply' && request.method === 'POST') {
            const admin = await verifiedAdmin(request, env);
            if (admin.error) return json({ ok: false, error: admin.error }, admin.status);
            const parsed = await readJson(request, 8000);
            if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
            const id = cleanText(parsed.value.id, 80);
            const message = cleanText(parsed.value.message, 3000);
            const status = cleanText(parsed.value.status, 20) || 'answered';
            if (!id || message.length < 2 || !['open','answered','closed'].includes(status)) return json({ ok: false, error: 'support_reply_invalid' }, 400);
            const ticket = await env.DB.prepare("SELECT id FROM support_tickets WHERE id = ?").bind(id).first();
            if (!ticket) return json({ ok: false, error: 'support_ticket_not_found' }, 404);
            await env.DB.prepare("INSERT INTO support_messages (id,ticket_id,sender_type,sender_email,message) VALUES (?,?, 'admin', ?, ?)").bind(crypto.randomUUID(),id,admin.user.email,message).run();
            await env.DB.prepare("UPDATE support_tickets SET status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(status,id).run();
            return json({ ok: true, id, status });
          }
        }

        if (url.pathname === '/api/admin/review-queue' && request.method === 'GET') {
          const admin = await verifiedAdmin(request, env);
          if (admin.error) return json({ ok: false, error: admin.error }, admin.status);
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS sim_listings (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL REFERENCES users(id), phone_number TEXT NOT NULL UNIQUE, operator TEXT NOT NULL, sim_type TEXT NOT NULL, price INTEGER, price_type TEXT NOT NULL DEFAULT 'negotiable', description TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          const kind = cleanText(url.searchParams.get('kind'), 20) || 'listings';
          const queries = {
            listings: "SELECT l.id, l.title AS label, l.category AS detail, l.description, l.price, l.price_type, l.province, l.city, l.created_at, c.phone_number AS contact_phone, c.phone_public AS phone_public, u.email AS seller_email, u.display_name AS seller_name FROM listings l LEFT JOIN listing_contacts c ON c.listing_id = l.id LEFT JOIN users u ON u.id = l.seller_id WHERE l.status = 'pending' ORDER BY l.created_at ASC LIMIT 100",
            domains: "SELECT d.id, d.domain_name AS label, d.extension AS detail, d.description, d.price, d.price_type, d.created_at, u.email AS seller_email, u.display_name AS seller_name FROM domain_listings d LEFT JOIN users u ON u.id = d.seller_id WHERE d.status = 'pending' ORDER BY d.created_at ASC LIMIT 100",
            sims: "SELECT s.id, substr(s.phone_number,1,4) || '*****' || substr(s.phone_number,-2) AS label, s.operator || ' · ' || s.sim_type AS detail, s.description, s.price, s.price_type, s.created_at, u.email AS seller_email, u.display_name AS seller_name FROM sim_listings s LEFT JOIN users u ON u.id = s.seller_id WHERE s.status = 'pending' ORDER BY s.created_at ASC LIMIT 100"
          };
          if (kind === 'published') queries.published = "SELECT l.id, l.title AS label, l.category AS detail, l.description, l.price, l.price_type, l.province, l.city, l.created_at, c.phone_number AS contact_phone, c.phone_public AS phone_public, u.email AS seller_email, u.display_name AS seller_name FROM listings l LEFT JOIN listing_contacts c ON c.listing_id = l.id LEFT JOIN users u ON u.id = l.seller_id WHERE l.status = 'published' ORDER BY l.created_at DESC LIMIT 100";
          if (!queries[kind]) return json({ ok: false, error: 'review_kind_invalid' }, 400);
          const rows = await env.DB.prepare(queries[kind]).all();
          return json({ ok: true, kind, items: rows.results || [] });
        }

        if (url.pathname === '/api/admin/delete-item' && request.method === 'POST') {
          const admin = await verifiedAdmin(request, env);
          if (admin.error) return json({ ok: false, error: admin.error }, admin.status);
          const parsed = await readJson(request);
          if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
          const kind = cleanText(parsed.value.kind, 20);
          const id = cleanText(parsed.value.id, 80);
          if (kind !== 'listings' || !id) return json({ ok: false, error: 'delete_action_invalid' }, 400);
          const result = await env.DB.prepare("UPDATE listings SET status = 'deleted', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND status IN ('pending','published','rejected')").bind(id).run();
          if (!result.meta || result.meta.changes !== 1) return json({ ok: false, error: 'listing_not_found' }, 404);
          return json({ ok: true, id, status: 'deleted' });
        }

        if (url.pathname === '/api/admin/review' && request.method === 'POST') {
          const admin = await verifiedAdmin(request, env);
          if (admin.error) return json({ ok: false, error: admin.error }, admin.status);
          const parsed = await readJson(request);
          if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
          const kind = cleanText(parsed.value.kind, 20);
          const id = cleanText(parsed.value.id, 80);
          const status = cleanText(parsed.value.status, 20);
          const tables = { listings: 'listings', domains: 'domain_listings', sims: 'sim_listings' };
          if (!tables[kind] || !id || !['published', 'rejected'].includes(status)) return json({ ok: false, error: 'review_action_invalid' }, 400);
          if (kind === 'sims') await env.DB.prepare("CREATE TABLE IF NOT EXISTS sim_listings (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL REFERENCES users(id), phone_number TEXT NOT NULL UNIQUE, operator TEXT NOT NULL, sim_type TEXT NOT NULL, price INTEGER, price_type TEXT NOT NULL DEFAULT 'negotiable', description TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run();
          const result = await env.DB.prepare('UPDATE ' + tables[kind] + " SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND status = 'pending'").bind(status, id).run();
          if (!result.meta || result.meta.changes !== 1) return json({ ok: false, error: 'pending_item_not_found' }, 404);
          return json({ ok: true, id, status });
        }
        return json({ ok: false, error: "not_found" }, 404);
      } catch (error) {
        return json({ ok: false, error: "request_failed" }, 500);
      }
    }

    if (!env.ASSETS) return new Response("Site assets are unavailable", { status: 503 });
    return env.ASSETS.fetch(request);
  },
};
