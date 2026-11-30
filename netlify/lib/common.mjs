// Codice condiviso tra la Netlify Function (Node) e la Edge Function (Deno).
// Usa solo Web Crypto, quindi funziona in entrambi gli ambienti.

const enc = new TextEncoder();

const b64u = (bytes) => {
  let s = "";
  const arr = new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const b64uStr = (s) => b64u(enc.encode(s));
const fromB64u = (s) => {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

const hmacKey = (secret) =>
  crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

export async function signToken(payload, secret) {
  const h = b64uStr(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const p = b64uStr(JSON.stringify(payload));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(`${h}.${p}`));
  return `${h}.${p}.${b64u(sig)}`;
}

export async function verifyToken(token, secret) {
  if (!token || !secret) return null;
  try {
    const [h, p, s] = token.split(".");
    if (!s) return null;
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), fromB64u(s), enc.encode(`${h}.${p}`));
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromB64u(p)));
    if (payload.type !== "access") return null;
    if (payload.exp && payload.exp * 1000 < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

// La chiave di firma: JWT_SECRET se impostata, altrimenti derivata dalle credenziali del docente
// (cambiando la password si disconnettono tutte le sessioni). Senza password non c'è accesso.
export function tokenSecret(env) {
  const pw = env("ADMIN_PASSWORD");
  if (!pw) return null;
  return env("JWT_SECRET") || `aula-digitale:${(env("ADMIN_EMAIL") || "").toLowerCase()}:${pw}`;
}

export function tokenFromRequest(req) {
  const cookie = req.headers.get("cookie") || "";
  const m = cookie.match(/(?:^|;\s*)access_token=([^;]+)/);
  if (m) return decodeURIComponent(m[1]);
  const h = req.headers.get("authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7) : null;
}

// Quale servizio AI usare. Gemini ha un piano gratuito; Claude (Anthropic) è a pagamento.
export function aiConfig(env) {
  const forced = (env("AI_PROVIDER") || "").toLowerCase();
  const anthropicKey = env("ANTHROPIC_API_KEY");
  const geminiKey = env("GEMINI_API_KEY");
  let provider = null;
  if (forced === "anthropic" && anthropicKey) provider = "anthropic";
  else if (forced === "gemini" && geminiKey) provider = "gemini";
  else if (geminiKey) provider = "gemini";
  else if (anthropicKey) provider = "anthropic";
  if (provider === "anthropic") {
    return { provider, key: anthropicKey, model: env("ANTHROPIC_MODEL") || "claude-sonnet-4-6", max_tokens: 32000 };
  }
  if (provider === "gemini") {
    return { provider, key: geminiKey, model: env("GEMINI_MODEL") || "gemini-flash-latest", max_tokens: 65536 };
  }
  return null;
}
