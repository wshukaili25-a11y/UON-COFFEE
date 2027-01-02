// UON Hub Web Push — subscribe / unsubscribe / test / broadcast / announce.
// Public users are anonymous; a device is identified by its push endpoint and the site session_id.
// VAPID keys live in Supabase Vault (never in env or the repo); this function reads them via a service-role RPC.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.110.8";
import { sendPush, validSubscription, type PushMessage, type PushSubscriptionJSON, type Vapid } from "./webpush.ts";

declare const Deno: any;

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const VAPID_SUBJECT = "https://www.uonhub.space";

const ALLOWED_ORIGIN_PATTERNS = [
  /^https:\/\/(?:www\.)?uonhub\.space$/i,
  /^https:\/\/uon-hub\.vercel\.app$/i,
  /^https:\/\/(?:uon|uon-hub)[a-z0-9-]*\.vercel\.app$/i,
  /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i,
];
function originAllowed(origin: string) {
  return !origin || ALLOWED_ORIGIN_PATTERNS.some((rx) => rx.test(origin));
}
function cors(req: Request) {
  const origin = req.headers.get("origin") || "";
  const allowed = originAllowed(origin);
  return {
    allowed,
    origin,
    headers: {
      "Access-Control-Allow-Origin": allowed && origin ? origin : "https://www.uonhub.space",
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Max-Age": "86400",
      Vary: "Origin",
      "Cache-Control": "no-store",
    },
  };
}
function reply(req: Request, body: unknown, status = 200) {
  const c = cors(req);
  return new Response(JSON.stringify(body), { status, headers: { ...c.headers, "content-type": "application/json; charset=utf-8" } });
}

const clean = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
async function endpointHash(endpoint: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// VAPID + the broadcast secret come from Vault through a service-role-only RPC.
let cachedVapid: Vapid | null = null;
let cachedSecret: string | null = null;
async function loadConfig(): Promise<{ vapid: Vapid | null; secret: string | null }> {
  if (cachedVapid && cachedSecret) return { vapid: cachedVapid, secret: cachedSecret };
  const { data, error } = await db.rpc("uon_web_push_config");
  if (error || !data) return { vapid: null, secret: null };
  try {
    const cfg = typeof data === "string" ? JSON.parse(data) : data;
    if (cfg.public_key && cfg.private_jwk) {
      cachedVapid = { publicKey: cfg.public_key, privateJwk: typeof cfg.private_jwk === "string" ? JSON.parse(cfg.private_jwk) : cfg.private_jwk, subject: VAPID_SUBJECT };
    }
    cachedSecret = cfg.broadcast_secret || null;
  } catch { /* ignore */ }
  return { vapid: cachedVapid, secret: cachedSecret };
}

async function sendTo(rows: any[], m: PushMessage, vapid: Vapid) {
  const out = { sent: 0, removed: 0, failed: 0 };
  for (const row of rows) {
    const sub: PushSubscriptionJSON = { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } };
    if (!validSubscription(sub)) { await db.from("push_subscriptions").delete().eq("endpoint_hash", row.endpoint_hash); out.removed++; continue; }
    const res = await sendPush(sub, m, vapid);
    if (res.gone) { await db.from("push_subscriptions").delete().eq("endpoint_hash", row.endpoint_hash); out.removed++; }
    else if (res.ok) out.sent++;
    else out.failed++;
  }
  return out;
}

Deno.serve(async (req: Request) => {
  const c = cors(req);
  if (req.method === "OPTIONS") return new Response(null, { status: c.allowed ? 204 : 403, headers: c.headers });
  if (req.method !== "POST") return reply(req, { ok: false, error: "method_not_allowed" }, 405);

  let body: any;
  try { body = await req.json(); } catch { return reply(req, { ok: false, error: "invalid_json" }, 400); }
  const action = clean(body.action, 30);

  // Server-to-server routes are authenticated by a shared secret (DB triggers, cron) or the admin password (announce).
  // They do NOT require an allowed browser origin.
  if (action === "broadcast" || action === "announce") {
    const { vapid, secret } = await loadConfig();
    if (!vapid) return reply(req, { ok: false, error: "push_not_configured" }, 503);

    if (action === "broadcast") {
      if (!secret || clean(body.secret, 200) !== secret) return reply(req, { ok: false, error: "unauthorized" }, 401);
    } else {
      const pw = clean(body.password, 200);
      if (!pw) return reply(req, { ok: false, error: "unauthorized" }, 401);
      const { data: ok, error } = await db.rpc("uon_admin_authorized", { p_password: pw });
      if (error) return reply(req, { ok: false, error: "auth_unavailable" }, 503);
      if (ok !== true) return reply(req, { ok: false, error: "unauthorized" }, 401);
    }

    const title = clean(body.title, 120);
    const text = clean(body.body, 300);
    const url = clean(body.url, 400) || "https://www.uonhub.space/";
    const tag = clean(body.tag, 60) || "uon-broadcast";
    const topic = clean(body.topic, 40) || null;
    const college = clean(body.college, 120) || null;
    if (!title) return reply(req, { ok: false, error: "title_required" }, 400);
    if (!/^https:\/\/(?:www\.)?uonhub\.space\//i.test(url)) return reply(req, { ok: false, error: "bad_url" }, 400);

    let q = db.from("push_subscriptions").select("endpoint_hash,endpoint,p256dh,auth,topics,college");
    const { data: all, error } = await q;
    if (error) return reply(req, { ok: false, error: "store_error" }, 500);
    const rows = (all || []).filter((r: any) => {
      if (topic && !(Array.isArray(r.topics) && r.topics.includes(topic))) return false;
      if (college && r.college && r.college !== college) return false;
      return true;
    });
    const result = await sendTo(rows, { title, body: text, url, tag }, vapid);
    return reply(req, { ok: true, ...result });
  }

  // Browser routes must come from an allowed origin (cookies/keys ride along on cross-site POSTs).
  if (!c.allowed) return reply(req, { ok: false, error: "origin_not_allowed" }, 403);
  const sessionId = clean(body.session_id, 64);
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return reply(req, { ok: false, error: "invalid_session" }, 400);

  if (action === "subscribe") {
    if (!validSubscription(body.subscription)) return reply(req, { ok: false, error: "not_a_push_subscription" }, 400);
    const s = body.subscription as PushSubscriptionJSON;
    const hash = await endpointHash(s.endpoint);
    const topics = Array.isArray(body.topics) ? body.topics.slice(0, 12).map((t: unknown) => clean(t, 40)).filter(Boolean) : [];
    const college = clean(body.college, 120) || null;
    const { error } = await db.from("push_subscriptions").upsert({
      endpoint_hash: hash, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth,
      session_id: sessionId, topics, college, last_seen_at: new Date().toISOString(),
    }, { onConflict: "endpoint_hash" });
    if (error) return reply(req, { ok: false, error: "store_error" }, 500);
    return reply(req, { ok: true });
  }

  const endpoint = clean(body.endpoint, 1000);
  if (!endpoint) return reply(req, { ok: false, error: "endpoint_missing" }, 400);
  const hash = await endpointHash(endpoint);
  const { data: rec } = await db.from("push_subscriptions").select("endpoint_hash,endpoint,p256dh,auth,session_id").eq("endpoint_hash", hash).maybeSingle();

  if (action === "unsubscribe") {
    if (rec && rec.session_id === sessionId) await db.from("push_subscriptions").delete().eq("endpoint_hash", hash);
    return reply(req, { ok: true });
  }
  if (action === "test") {
    if (!rec || rec.session_id !== sessionId) return reply(req, { ok: false, error: "device_not_subscribed" }, 404);
    const { vapid } = await loadConfig();
    if (!vapid) return reply(req, { ok: false, error: "push_not_configured" }, 503);
    const res = await sendPush({ endpoint: rec.endpoint, keys: { p256dh: rec.p256dh, auth: rec.auth } }, { title: "UON Hub", body: "الإشعارات تعمل على هذا الجهاز ✅", url: "https://www.uonhub.space/notifications.html", tag: "uon-test" }, vapid);
    if (res.gone) await db.from("push_subscriptions").delete().eq("endpoint_hash", hash);
    return reply(req, { ok: res.ok, status: res.status }, res.ok ? 200 : 502);
  }

  return reply(req, { ok: false, error: "unknown_action" }, 400);
});
