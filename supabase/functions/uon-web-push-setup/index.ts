// One-shot setup for UON Hub Web Push: generates a VAPID key pair and a broadcast secret,
// stores the private key + secret in Vault (via a service-role RPC), and returns ONLY the public key.
// The private key never leaves the server. Protected by the admin password.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.110.8";

declare const Deno: any;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });

const b64u = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return out({ error: "method_not_allowed" }, 405);
  const body = await req.json().catch(() => ({}));
  const pw = String(body?.password ?? "").trim().slice(0, 200);
  if (!pw) return out({ error: "unauthorized" }, 401);
  const { data: ok, error: authErr } = await db.rpc("uon_admin_authorized", { p_password: pw });
  if (authErr) return out({ error: "auth_unavailable" }, 503);
  if (ok !== true) return out({ error: "unauthorized" }, 401);

  const rotate = body?.rotate === true;
  if (!rotate) {
    const { data } = await db.rpc("uon_web_push_config");
    const cfg = typeof data === "string" ? (() => { try { return JSON.parse(data); } catch { return null; } })() : data;
    if (cfg?.public_key) return out({ ok: true, public_key: cfg.public_key, existed: true });
  }

  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const publicKey = b64u((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
  const privateJwk = JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey));
  const secretBytes = crypto.getRandomValues(new Uint8Array(32));
  const broadcastSecret = b64u(secretBytes.buffer);

  const { error } = await db.rpc("uon_web_push_store_config", { p_public: publicKey, p_private: privateJwk, p_secret: broadcastSecret });
  if (error) return out({ error: "store_failed", detail: String(error.message || error) }, 500);
  return out({ ok: true, public_key: publicKey, rotated: rotate });
});
