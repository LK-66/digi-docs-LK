// Inoltra le richieste di generazione AI al servizio scelto (Gemini o Claude) aggiungendo
// la chiave segreta lato server, e rimanda al browser la risposta in streaming.
// È una Edge Function perché le generazioni lunghe superano il tempo massimo delle Functions normali.
import { aiConfig, tokenFromRequest, tokenSecret, verifyToken } from "../lib/common.mjs";

const json = (status, detail) =>
  new Response(JSON.stringify({ detail }), { status, headers: { "content-type": "application/json" } });

export default async (req) => {
  if (req.method !== "POST") return json(405, "Metodo non consentito");
  const env = (k) => Netlify.env.get(k);
  const user = await verifyToken(tokenFromRequest(req), tokenSecret(env));
  if (!user) return json(401, "Accesso docente richiesto");
  const cfg = aiConfig(env);
  if (!cfg) return json(503, "Intelligenza artificiale non configurata: aggiungi GEMINI_API_KEY (gratuita) o ANTHROPIC_API_KEY nelle variabili d'ambiente di Netlify.");

  const body = await req.arrayBuffer();
  if (body.byteLength > 25 * 1024 * 1024) return json(413, "Materiale troppo grande");

  let url;
  let headers;
  if (cfg.provider === "anthropic") {
    url = "https://api.anthropic.com/v1/messages";
    headers = { "content-type": "application/json", "x-api-key": cfg.key, "anthropic-version": "2023-06-01" };
  } else {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:streamGenerateContent?alt=sse`;
    headers = { "content-type": "application/json", "x-goog-api-key": cfg.key };
  }
  const upstream = await fetch(url, { method: "POST", headers, body });
  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      "content-type": upstream.headers.get("content-type") || "text/event-stream",
      "cache-control": "no-store",
      "x-ai-provider": cfg.provider,
    },
  });
};

export const config = { path: "/api/ai/stream" };
