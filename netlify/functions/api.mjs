// Backend di Aula Digitale come Netlify Function (sostituisce FastAPI + MongoDB di Emergent).
// I dati stanno in Netlify Blobs: store "db" (classi, materie, dashboard, materiali),
// "files" (HTML e materiali), "kv" (dati salvati dalle dashboard), "uploads" (caricamenti a pezzi).
import { store } from "../lib/stores.mjs";
import { aiConfig, signToken, tokenFromRequest, tokenSecret, verifyToken } from "../lib/common.mjs";
import SEED from "../lib/seed-data.mjs";

const env = (k) => (typeof Netlify !== "undefined" && Netlify.env ? Netlify.env.get(k) : process.env[k]);
const nowIso = () => new Date().toISOString();
const uuid = () => crypto.randomUUID();
const COLORS = ["amber", "sky", "emerald", "violet", "orange", "cyan", "green", "rose", "indigo", "slate"];
const TAGS = ["riassunto", "mappa", "esercizi", "altro"];
const TYPES = { ".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };
const MAX_HTML = 8 * 1024 * 1024;
const MAX_MATERIAL = 20 * 1024 * 1024;
const LAB_MARKER = "DashRender.mount(document.getElementById('app'), {";

class HttpError extends Error {
  constructor(status, detail) { super(detail); this.status = status; this.detail = detail; }
}
const fail = (status, detail) => { throw new HttpError(status, detail); };

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });

// Risposte grandi (HTML, PDF) in streaming: le Functions bufferizzate si fermano a 6 MB.
const streamed = (bytes, headers) =>
  new Response(new Blob([bytes]).stream(), { status: 200, headers });

// ---------- Collezioni ----------
const DB = () => store("db");
const FILES = () => store("files");
const KV = () => store("kv");
const UPLOADS = () => store("uploads");

async function read(name) {
  return (await DB().get(name, { type: "json" })) || [];
}

async function mutate(name, fn) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const cur = await DB().getWithMetadata(name, { type: "json" });
    const data = cur ? cur.data : [];
    const result = await fn(data);
    const res = await DB().setJSON(name, data, cur ? { onlyIfMatch: cur.etag } : { onlyIfNew: true });
    if (res.modified !== false) return result;
    await new Promise((r) => setTimeout(r, 80 + Math.random() * 200));
  }
  fail(409, "Modifica in conflitto, riprova");
}

// ---------- Dati iniziali ----------
let seeded = false;
const isLabExport = (bytes) => Buffer.from(bytes).includes(LAB_MARKER);

async function putFile(prefix, ext, bytes, contentType) {
  const key = `${prefix}/${uuid()}${ext}`;
  await FILES().set(key, bytes, { metadata: { contentType } });
  return key;
}

async function seed() {
  const classes = [0, 1, 2, 3].map((i) => ({ id: uuid(), name: `${i + 1}ª media`, order: i, is_tools: false }));
  const tools = { id: uuid(), name: "Strumenti", order: 99, is_tools: true };
  classes.push(tools);
  const first = classes[0].id;
  const subj = (name, color, description, order, class_id) => ({ id: uuid(), name, color, description, class_id, order, created_at: nowIso() });
  const subjects = [
    subj("Italiano", "emerald", "Lettura, grammatica e schede di studio", 0, first),
    subj("Francese", "sky", "Verbi, vocaboli ed étapes", 1, first),
    subj("Tedesco", "amber", "Verben und Wortschatz", 2, first),
    subj("Inglese", "violet", "Vocabulary and grammar", 3, first),
    subj("Storia", "orange", "Epoche, eventi e personaggi", 4, first),
    subj("Francese", "sky", "Strumenti per tutte le classi", 0, tools.id),
    subj("Tedesco", "amber", "Strumenti per tutte le classi", 1, tools.id),
  ];
  const byName = (n, cid) => subjects.find((s) => s.name === n && s.class_id === cid).id;
  const list = [
    [byName("Tedesco", tools.id), "verbi_tedeschi.html", "Verbi Tedeschi per Capitolo", "Coniugazioni dei verbi divise per capitolo", "pronta"],
    [byName("Tedesco", first), "wortschatz_a1.html", "Wortschatz A1", "Vocaboli di livello A1 con esercizi", "pronta"],
    [byName("Francese", tools.id), "conjugueur.html", "Conjugueur français", "Coniugatore dei verbi francesi", "pronta"],
    [byName("Francese", first), "francais_etapes.html", "Français Étapes", "Carica i PDF delle étapes: l'AI estrae vocaboli, verbi e grammatica", "generatore"],
    [byName("Italiano", first), "laboratorio_schede.html", "Laboratorio Schede", "Carica una scheda: l'AI crea letture, glossario, flashcard e quiz", "generatore"],
  ];
  const dashboards = [];
  for (let i = 0; i < list.length; i++) {
    const [subject_id, fname, title, description, kind] = list[i];
    const bytes = Buffer.from(SEED[fname], "base64");
    dashboards.push({
      id: uuid(), subject_id, title, description, kind, storage_path: await putFile("dashboards", ".html", bytes, "text/html"),
      original_filename: fname, order: i, is_deleted: false, lab_editable: isLabExport(bytes), created_at: nowIso(),
    });
  }
  const lab = Buffer.from(SEED["laboratorio_docente.html"], "base64");
  dashboards.push({
    id: uuid(), subject_id: "", title: "Laboratorio docente", description: "Crea nuove dashboard dai documenti", kind: "laboratorio",
    storage_path: await putFile("dashboards", ".html", lab, "text/html"), original_filename: "Laboratorio Schede.html",
    order: 0, is_deleted: false, lab_editable: false, created_at: nowIso(),
  });
  await DB().setJSON("classes", classes);
  await DB().setJSON("subjects", subjects);
  await DB().setJSON("dashboards", dashboards);
  await DB().setJSON("materials", []);
  await DB().setJSON("meta", { seeded_at: nowIso(), version: 1 });
}

async function ensureSeeded() {
  if (seeded) return;
  if (await DB().get("meta")) { seeded = true; return; }
  const lock = await DB().setJSON("seed-lock", { at: nowIso() }, { onlyIfNew: true });
  if (lock.modified !== false) {
    await seed();
  } else {
    for (let i = 0; i < 40 && !(await DB().get("meta")); i++) await new Promise((r) => setTimeout(r, 250));
  }
  seeded = true;
}

// ---------- Autenticazione ----------
async function currentUser(req) {
  const payload = await verifyToken(tokenFromRequest(req), tokenSecret(env));
  if (!payload) return null;
  return { id: "admin", email: payload.email, name: "Docente", role: "admin" };
}
async function requireAdmin(req) {
  const u = await currentUser(req);
  if (!u) fail(401, "Accesso docente richiesto");
  return u;
}

const cookie = (value, maxAge) =>
  `access_token=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

async function sha(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Buffer.from(d).toString("hex");
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i % x.length] || 0) ^ (y[i % y.length] || 0);
  return diff === 0;
}

async function login(req, body, context) {
  const adminEmail = (env("ADMIN_EMAIL") || "").trim().toLowerCase();
  const adminPw = env("ADMIN_PASSWORD") || "";
  if (!adminEmail || !adminPw) fail(503, "Accesso docente non configurato: imposta ADMIN_EMAIL e ADMIN_PASSWORD nelle variabili d'ambiente di Netlify.");
  const email = String(body.email || "").trim().toLowerCase();
  const ip = context?.ip || (req.headers.get("x-nf-client-connection-ip") || "");
  const key = `attempts/${await sha(`${ip}:${email}`)}`;
  const att = await DB().get(key, { type: "json" });
  if (att && att.count >= 5 && att.locked_until > nowIso()) fail(429, "Troppi tentativi. Riprova tra 15 minuti.");
  if (!(safeEqual(email, adminEmail) && safeEqual(String(body.password || ""), adminPw))) {
    await DB().setJSON(key, { count: (att?.count || 0) + 1, locked_until: new Date(Date.now() + 15 * 60000).toISOString() });
    fail(401, "Email o password non corretti");
  }
  await DB().delete(key);
  const token = await signToken({ sub: "admin", email, type: "access", exp: Math.floor(Date.now() / 1000) + 7 * 86400 }, tokenSecret(env));
  return json({ id: "admin", email, name: "Docente", role: "admin" }, 200, { "set-cookie": cookie(token, 7 * 86400) });
}

// ---------- Utilità ----------
const subjectOut = (s) => ({ id: s.id, name: s.name, color: s.color || "indigo", description: s.description || "", class_id: s.class_id || "", order: s.order || 0, created_at: s.created_at });
const dashOut = (d) => ({ id: d.id, subject_id: d.subject_id, title: d.title, description: d.description || "", kind: d.kind, original_filename: d.original_filename || "", created_at: d.created_at, lab_editable: !!d.lab_editable });
const materialOut = (m) => ({ id: m.id, subject_id: m.subject_id, title: m.title, description: m.description || "", tag: m.tag, dashboard_id: m.dashboard_id || "", filename: m.filename, content_type: m.content_type, size: m.size, created_at: m.created_at });

const str = (v, { min = 0, max, field }) => {
  const s = String(v ?? "");
  if (s.length < min) fail(422, `${field}: campo obbligatorio`);
  if (max && s.length > max) fail(422, `${field}: massimo ${max} caratteri`);
  return s;
};

async function subjectOr404(sid) {
  const s = (await read("subjects")).find((x) => x.id === sid);
  if (!s) fail(404, "Materia non trovata");
  return s;
}

async function dashOr404(did, req) {
  const d = (await read("dashboards")).find((x) => x.id === did && !x.is_deleted);
  if (!d) fail(404, "Dashboard non trovata");
  if (req && d.kind === "laboratorio" && !(await currentUser(req))) fail(404, "Dashboard non trovata");
  return d;
}

async function readBody(req) {
  try { return await req.json(); } catch { fail(422, "Richiesta non valida"); }
}

// Legge un form: il file arriva come upload_id (caricato a pezzi) oppure direttamente.
async function readForm(req) {
  let fd;
  try { fd = await req.formData(); } catch { fail(422, "Richiesta non valida"); }
  const fields = {};
  let file = null;
  for (const [k, v] of fd.entries()) {
    if (typeof v === "string") fields[k] = v;
    else if (k === "file") file = { name: v.name, bytes: Buffer.from(await v.arrayBuffer()) };
  }
  if (!file && fields.upload_id) file = await takeUpload(fields.upload_id, fields.filename);
  if (!file) fail(422, "File mancante");
  return { fields, file };
}

async function takeUpload(id, filename) {
  if (!/^[\w-]{10,64}$/.test(id)) fail(400, "Caricamento non valido");
  const meta = await UPLOADS().get(`${id}/meta`, { type: "json" });
  if (!meta) fail(400, "Caricamento scaduto, riprova");
  const parts = [];
  for (let i = 0; i < meta.parts; i++) {
    const p = await UPLOADS().get(`${id}/${i}`, { type: "arrayBuffer" });
    if (!p) fail(400, "Caricamento incompleto, riprova");
    parts.push(Buffer.from(p));
  }
  const bytes = Buffer.concat(parts);
  if (bytes.length !== meta.size) fail(400, "Caricamento incompleto, riprova");
  await Promise.all([...Array(meta.parts).keys()].map((i) => UPLOADS().delete(`${id}/${i}`)));
  await UPLOADS().delete(`${id}/meta`);
  return { name: filename || meta.filename, bytes };
}

const UPLOAD_CHUNK = 3 * 1024 * 1024;

// ---------- Rotte ----------
const routes = [];
const route = (method, pattern, handler) => {
  const keys = [];
  const re = new RegExp("^" + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return "([^/]+)"; }) + "$");
  routes.push({ method, re, keys, handler });
};

route("POST", "/auth/login", async (req, p, ctx) => login(req, await readBody(req), ctx));
route("POST", "/auth/logout", async () => json({ ok: true }, 200, { "set-cookie": cookie("", 0) }));
route("GET", "/auth/me", async (req) => json(await requireAdmin(req)));

// Classi e materie
route("GET", "/classes", async () => {
  const [classes, subjects] = await Promise.all([read("classes"), read("subjects")]);
  return json(classes.sort((a, b) => a.order - b.order).map((c) => ({
    id: c.id, name: c.name, order: c.order, is_tools: !!c.is_tools, subject_count: subjects.filter((s) => s.class_id === c.id).length,
  })));
});

route("GET", "/subjects", async (req, p, ctx, url) => {
  const classId = url.searchParams.get("class_id");
  const [subjects, dashboards, materials] = await Promise.all([read("subjects"), read("dashboards"), read("materials")]);
  const count = (list, sid) => list.filter((x) => !x.is_deleted && x.subject_id === sid).length;
  return json(subjects.filter((s) => !classId || s.class_id === classId).sort((a, b) => a.order - b.order)
    .map((s) => ({ ...subjectOut(s), dashboard_count: count(dashboards, s.id), material_count: count(materials, s.id) })));
});

route("GET", "/subjects/:sid", async (req, { sid }) => json(subjectOut(await subjectOr404(sid))));

function subjectInput(body, classes) {
  const name = str(body.name, { min: 1, max: 60, field: "Nome" }).trim();
  if (!name) fail(422, "Nome: campo obbligatorio");
  const color = body.color ?? "indigo";
  if (!COLORS.includes(color)) fail(422, "Colore non valido");
  const description = str(body.description ?? "", { max: 200, field: "Descrizione" });
  if (!classes.some((c) => c.id === body.class_id)) fail(400, "Classe non valida");
  return { name: body.name, class_id: body.class_id, color, description };
}

route("POST", "/subjects", async (req) => {
  await requireAdmin(req);
  const input = subjectInput(await readBody(req), await read("classes"));
  const s = await mutate("subjects", (list) => {
    const order = list.length ? Math.max(...list.map((x) => x.order || 0)) + 1 : 0;
    const s = { id: uuid(), ...input, order, created_at: nowIso() };
    list.push(s);
    return s;
  });
  return json({ ...subjectOut(s), dashboard_count: 0 });
});

route("PUT", "/subjects/:sid", async (req, { sid }) => {
  await requireAdmin(req);
  await subjectOr404(sid);
  const input = subjectInput(await readBody(req), await read("classes"));
  const s = await mutate("subjects", (list) => { const s = list.find((x) => x.id === sid); Object.assign(s, input); return s; });
  return json(subjectOut(s));
});

route("DELETE", "/subjects/:sid", async (req, { sid }) => {
  await requireAdmin(req);
  await subjectOr404(sid);
  if ((await read("dashboards")).some((d) => d.subject_id === sid && !d.is_deleted)) fail(400, "Sposta o elimina prima le dashboard di questa materia");
  if ((await read("materials")).some((m) => m.subject_id === sid && !m.is_deleted)) fail(400, "Sposta o elimina prima i materiali di questa materia");
  await mutate("subjects", (list) => { const i = list.findIndex((x) => x.id === sid); if (i >= 0) list.splice(i, 1); });
  return json({ ok: true });
});

// Dashboard
route("GET", "/subjects/:sid/dashboards", async (req, { sid }) =>
  json((await read("dashboards")).filter((d) => d.subject_id === sid && !d.is_deleted).sort((a, b) => a.order - b.order).map(dashOut)));

route("GET", "/dashboards", async () =>
  json((await read("dashboards")).filter((d) => !d.is_deleted && d.kind !== "laboratorio")
    .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0)).map(dashOut)));

route("GET", "/lab", async (req) => {
  await requireAdmin(req);
  const d = (await read("dashboards")).find((x) => x.kind === "laboratorio" && !x.is_deleted);
  if (!d) fail(404, "Laboratorio non disponibile");
  return json(dashOut(d));
});

route("GET", "/dashboards/:did", async (req, { did }) => json(dashOut(await dashOr404(did, req))));

const nextOrder = (list, sid) => {
  const own = list.filter((d) => d.subject_id === sid);
  return own.length ? Math.max(...own.map((d) => d.order || 0)) + 1 : 0;
};

function checkHtml(file) {
  if (!/\.html?$/i.test(file.name || "")) fail(400, "Carica un file .html");
  if (file.bytes.length > MAX_HTML) fail(400, "File troppo grande (max 8 MB)");
}

route("POST", "/subjects/:sid/dashboards", async (req, { sid }) => {
  await requireAdmin(req);
  await subjectOr404(sid);
  const { fields, file } = await readForm(req);
  checkHtml(file);
  const title = (fields.title || "").trim();
  if (!title) fail(400, "Titolo obbligatorio");
  const kind = fields.kind || "pronta";
  if (!["pronta", "generatore"].includes(kind)) fail(422, "Tipo non valido");
  const storage_path = await putFile("dashboards", ".html", file.bytes, "text/html");
  const d = await mutate("dashboards", (list) => {
    const d = { id: uuid(), subject_id: sid, title: title.slice(0, 100), description: (fields.description || "").trim().slice(0, 300), kind,
      storage_path, original_filename: file.name, order: nextOrder(list, sid), is_deleted: false, lab_editable: isLabExport(file.bytes), created_at: nowIso() };
    list.push(d);
    return d;
  });
  return json(dashOut(d));
});

route("POST", "/dashboards/:did/duplicate", async (req, { did }) => {
  await requireAdmin(req);
  const src = await dashOr404(did);
  const body = await readBody(req);
  await subjectOr404(body.subject_id);
  const title = str(body.title, { min: 1, max: 100, field: "Titolo" }).trim();
  const description = str(body.description ?? "", { max: 300, field: "Descrizione" }).trim();
  const d = await mutate("dashboards", (list) => {
    const d = { id: uuid(), subject_id: body.subject_id, title, description, kind: src.kind, storage_path: src.storage_path,
      original_filename: src.original_filename, order: nextOrder(list, body.subject_id), is_deleted: false, lab_editable: !!src.lab_editable, created_at: nowIso() };
    list.push(d);
    return d;
  });
  return json(dashOut(d));
});

route("PUT", "/dashboards/:did/html", async (req, { did }) => {
  await requireAdmin(req);
  await dashOr404(did);
  const { file } = await readForm(req);
  checkHtml(file);
  const storage_path = await putFile("dashboards", ".html", file.bytes, "text/html");
  const d = await mutate("dashboards", (list) => {
    const d = list.find((x) => x.id === did);
    Object.assign(d, { storage_path, original_filename: file.name, updated_at: nowIso(), lab_editable: isLabExport(file.bytes) });
    return d;
  });
  return json(dashOut(d));
});

route("PATCH", "/dashboards/:did", async (req, { did }) => {
  await requireAdmin(req);
  await dashOr404(did);
  const body = await readBody(req);
  const upd = {};
  if (body.title != null) upd.title = str(body.title, { min: 1, max: 100, field: "Titolo" });
  if (body.description != null) upd.description = str(body.description, { max: 300, field: "Descrizione" });
  if (body.kind != null) { if (!["pronta", "generatore"].includes(body.kind)) fail(422, "Tipo non valido"); upd.kind = body.kind; }
  if (body.subject_id != null) { await subjectOr404(body.subject_id); upd.subject_id = body.subject_id; }
  const d = await mutate("dashboards", (list) => { const d = list.find((x) => x.id === did); Object.assign(d, upd); return d; });
  return json(dashOut(d));
});

route("DELETE", "/dashboards/:did", async (req, { did }) => {
  await requireAdmin(req);
  await dashOr404(did);
  await mutate("dashboards", (list) => { list.find((x) => x.id === did).is_deleted = true; });
  await mutate("materials", (list) => { list.forEach((m) => { if (m.dashboard_id === did) m.dashboard_id = ""; }); });
  return json({ ok: true });
});

route("GET", "/dashboards/:did/html", async (req, { did }) => {
  const d = await dashOr404(did, req);
  const buf = await FILES().get(d.storage_path, { type: "arrayBuffer" });
  if (!buf) fail(503, "Archivio file momentaneamente non disponibile. Riprova tra poco.");
  let html = Buffer.from(buf).toString("utf8");
  const tag = `<script src="/edudash-shim.js?d=${did}"></script>`;
  const m = html.match(/<head[^>]*>/i);
  html = m ? html.slice(0, m.index + m[0].length) + tag + html.slice(m.index + m[0].length) : tag + html;
  return streamed(Buffer.from(html, "utf8"), { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
});

// Dati salvati dalle dashboard (usati dallo shim window.claude.db)
const kvPrefix = (did, col) => `${did}/${encodeURIComponent(col)}/`;
const kvKey = (did, col, id) => kvPrefix(did, col) + encodeURIComponent(id);

function getPath(obj, path) {
  return path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
function cmp(a, b) {
  if (a === b) return 0;
  if (a === undefined || a === null) return -1;
  if (b === undefined || b === null) return 1;
  if (typeof a !== typeof b) return String(typeof a) < String(typeof b) ? -1 : 1;
  return a < b ? -1 : 1;
}

route("GET", "/kv/:did", async (req, { did }, ctx, url) => {
  await dashOr404(did, req);
  const c = url.searchParams.get("c");
  if (!c) fail(422, "Collezione mancante");
  const order = url.searchParams.get("order");
  const dir = url.searchParams.get("dir") === "desc" ? -1 : 1;
  const limit = Math.min(1000, Math.max(1, parseInt(url.searchParams.get("limit") || "500", 10) || 500));
  const { blobs } = await KV().list({ prefix: kvPrefix(did, c) });
  let docs = (await Promise.all(blobs.map(async (b) => {
    const x = await KV().get(b.key, { type: "json" });
    return x ? { id: decodeURIComponent(b.key.slice(kvPrefix(did, c).length)), data: x.data, _t: x.created_at || "" } : null;
  }))).filter(Boolean);
  docs.sort((a, b) => cmp(a._t, b._t));
  if (order && /^[\w.]+$/.test(order)) docs.sort((a, b) => dir * cmp(getPath(a.data, order), getPath(b.data, order)));
  docs = docs.slice(0, limit).map(({ id, data }) => ({ id, data }));
  return streamed(Buffer.from(JSON.stringify(docs)), { "content-type": "application/json", "cache-control": "no-store" });
});

route("GET", "/kv/:did/doc", async (req, { did }, ctx, url) => {
  await dashOr404(did, req);
  const x = await KV().get(kvKey(did, url.searchParams.get("c") || "", url.searchParams.get("id") || ""), { type: "json" });
  return streamed(Buffer.from(JSON.stringify({ data: x ? x.data : null })), { "content-type": "application/json", "cache-control": "no-store" });
});

route("PUT", "/kv/:did/doc", async (req, { did }, ctx, url) => {
  await requireAdmin(req);
  await dashOr404(did);
  const body = await readBody(req);
  const key = kvKey(did, url.searchParams.get("c") || "", url.searchParams.get("id") || "");
  const prev = await KV().get(key, { type: "json" });
  await KV().setJSON(key, { data: body.data ?? null, created_at: prev?.created_at || nowIso(), updated_at: nowIso() });
  return json({ ok: true });
});

route("DELETE", "/kv/:did/doc", async (req, { did }, ctx, url) => {
  await requireAdmin(req);
  await KV().delete(kvKey(did, url.searchParams.get("c") || "", url.searchParams.get("id") || ""));
  return json({ ok: true });
});

// AI: la generazione vera passa dalla Edge Function /api/ai/stream
route("GET", "/ai/config", async (req) => {
  await requireAdmin(req);
  const cfg = aiConfig(env);
  if (!cfg) fail(503, "Intelligenza artificiale non configurata: aggiungi GEMINI_API_KEY (gratuita) o ANTHROPIC_API_KEY nelle variabili d'ambiente di Netlify.");
  return json({ provider: cfg.provider, model: cfg.model, max_tokens: cfg.max_tokens });
});

// Caricamenti a pezzi
route("POST", "/uploads", async (req) => {
  await requireAdmin(req);
  const body = await readBody(req);
  const size = Number(body.size);
  if (!Number.isFinite(size) || size < 0 || size > MAX_MATERIAL) fail(400, "File troppo grande (max 20 MB)");
  const id = uuid();
  const parts = Math.max(1, Math.ceil(size / UPLOAD_CHUNK));
  await UPLOADS().setJSON(`${id}/meta`, { filename: String(body.filename || "file").slice(0, 200), size, parts, created_at: nowIso() });
  return json({ id, chunk: UPLOAD_CHUNK, parts });
});

route("PUT", "/uploads/:id/:n", async (req, { id, n }) => {
  await requireAdmin(req);
  const meta = await UPLOADS().get(`${id}/meta`, { type: "json" });
  const i = parseInt(n, 10);
  if (!meta || !(i >= 0 && i < meta.parts)) fail(400, "Caricamento non valido");
  const bytes = Buffer.from(await req.arrayBuffer());
  if (bytes.length > UPLOAD_CHUNK) fail(400, "Pezzo troppo grande");
  await UPLOADS().set(`${id}/${i}`, bytes);
  return json({ ok: true });
});

// Materiali
async function materialOr404(mid) {
  const m = (await read("materials")).find((x) => x.id === mid && !x.is_deleted);
  if (!m) fail(404, "Materiale non trovato");
  return m;
}
async function checkDashboard(did, sid) {
  if (did && (await dashOr404(did)).subject_id !== sid) fail(400, "La dashboard collegata deve essere nella stessa materia");
}

route("GET", "/subjects/:sid/materials", async (req, { sid }) =>
  json((await read("materials")).filter((m) => m.subject_id === sid && !m.is_deleted)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).map(materialOut)));

route("GET", "/materials", async () => json((await read("materials")).filter((m) => !m.is_deleted).map(materialOut)));
route("GET", "/materials/:mid", async (req, { mid }) => json(materialOut(await materialOr404(mid))));

route("POST", "/subjects/:sid/materials", async (req, { sid }) => {
  await requireAdmin(req);
  await subjectOr404(sid);
  const { fields, file } = await readForm(req);
  const tag = fields.tag || "altro";
  if (!TAGS.includes(tag)) fail(422, "Etichetta non valida");
  const dashboard_id = fields.dashboard_id || "";
  await checkDashboard(dashboard_id, sid);
  const ext = ((file.name || "").match(/\.[^.]+$/) || [""])[0].toLowerCase();
  if (!TYPES[ext]) fail(400, "Formato non supportato: usa PDF, PNG, JPG o WEBP");
  if (file.bytes.length > MAX_MATERIAL) fail(400, "File troppo grande (max 20 MB)");
  const title = (fields.title || "").trim();
  if (!title) fail(400, "Titolo obbligatorio");
  const storage_path = await putFile("materials", ext, file.bytes, TYPES[ext]);
  const m = await mutate("materials", (list) => {
    const m = { id: uuid(), subject_id: sid, title: title.slice(0, 120), description: (fields.description || "").trim().slice(0, 300), tag, dashboard_id,
      storage_path, filename: file.name, content_type: TYPES[ext], size: file.bytes.length, is_deleted: false, created_at: nowIso() };
    list.push(m);
    return m;
  });
  return json(materialOut(m));
});

route("PATCH", "/materials/:mid", async (req, { mid }) => {
  await requireAdmin(req);
  const m = await materialOr404(mid);
  const body = await readBody(req);
  const upd = {};
  if (body.title != null) upd.title = str(body.title, { min: 1, max: 120, field: "Titolo" });
  if (body.description != null) upd.description = str(body.description, { max: 300, field: "Descrizione" });
  if (body.tag != null) { if (!TAGS.includes(body.tag)) fail(422, "Etichetta non valida"); upd.tag = body.tag; }
  if (body.subject_id != null) upd.subject_id = body.subject_id;
  if (body.dashboard_id != null) upd.dashboard_id = body.dashboard_id;
  const sid = upd.subject_id ?? m.subject_id;
  if ("subject_id" in upd) {
    await subjectOr404(sid);
    if (sid !== m.subject_id && !("dashboard_id" in upd)) upd.dashboard_id = "";
  }
  if ("dashboard_id" in upd) await checkDashboard(upd.dashboard_id, sid);
  const out = await mutate("materials", (list) => { const x = list.find((y) => y.id === mid); Object.assign(x, upd); return x; });
  return json(materialOut(out));
});

route("DELETE", "/materials/:mid", async (req, { mid }) => {
  await requireAdmin(req);
  await materialOr404(mid);
  await mutate("materials", (list) => { list.find((x) => x.id === mid).is_deleted = true; });
  return json({ ok: true });
});

route("GET", "/materials/:mid/file", async (req, { mid }, ctx, url) => {
  const m = await materialOr404(mid);
  const buf = await FILES().get(m.storage_path, { type: "arrayBuffer" });
  if (!buf) fail(503, "Archivio file momentaneamente non disponibile. Riprova tra poco.");
  const dl = ["1", "true"].includes(url.searchParams.get("download") || "");
  return streamed(Buffer.from(buf), {
    "content-type": m.content_type,
    "content-disposition": `${dl ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(m.filename)}`,
    "cache-control": "private, max-age=3600",
  });
});

// ---------- Importazione dal vecchio sito (Emergent) ----------
const KNOWN_COLLECTIONS = ["dashboards", "images", "data/users/classe"];

async function oldFetch(plan, path, asBytes = false) {
  const r = await fetch(plan.base + "/api" + path, { headers: { authorization: `Bearer ${plan.token}` } });
  if (!r.ok) throw new HttpError(502, `Il vecchio sito ha risposto ${r.status} per ${path}`);
  return asBytes ? Buffer.from(await r.arrayBuffer()) : r.json();
}

route("POST", "/import/plan", async (req) => {
  await requireAdmin(req);
  const body = await readBody(req);
  let base;
  try { base = new URL(String(body.url || "")).origin; } catch { fail(400, "Indirizzo del vecchio sito non valido"); }
  const lr = await fetch(base + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: body.email, password: body.password }) }).catch(() => null);
  if (!lr) fail(502, "Non riesco a raggiungere il vecchio sito");
  if (!lr.ok) fail(400, lr.status === 401 ? "Credenziali del vecchio sito non corrette" : `Accesso al vecchio sito non riuscito (${lr.status})`);
  const setCookie = (lr.headers.getSetCookie ? lr.headers.getSetCookie() : [lr.headers.get("set-cookie") || ""]).join(";");
  const token = (setCookie.match(/access_token=([^;]+)/) || [])[1];
  if (!token) fail(502, "Il vecchio sito non ha restituito una sessione valida");
  const plan = { base, token };
  const [classes, subjects, dashboards, materials] = await Promise.all([
    oldFetch(plan, "/classes"), oldFetch(plan, "/subjects"), oldFetch(plan, "/dashboards"), oldFetch(plan, "/materials"),
  ]);
  let lab = null;
  try { lab = await oldFetch(plan, "/lab"); } catch { /* nessun laboratorio */ }
  const allDash = lab ? [...dashboards, lab] : dashboards;
  // ordine originale delle dashboard nelle materie
  const orders = {};
  for (const s of subjects) {
    (await oldFetch(plan, `/subjects/${s.id}/dashboards`)).forEach((d, i) => { orders[d.id] = i; });
  }
  const id = uuid();
  await UPLOADS().setJSON(`import/${id}`, { ...plan, classes, subjects, dashboards: allDash.map((d) => ({ ...d, order: orders[d.id] ?? 0 })), materials, created_at: nowIso() });
  return json({
    import_id: id,
    counts: { classes: classes.length, subjects: subjects.length, dashboards: allDash.length, materials: materials.length },
    items: [
      ...allDash.map((d) => ({ type: "dashboard", id: d.id, title: d.title })),
      ...materials.map((m) => ({ type: "material", id: m.id, title: m.title })),
    ],
  });
});

route("POST", "/import/step", async (req) => {
  await requireAdmin(req);
  const body = await readBody(req);
  const plan = await UPLOADS().get(`import/${body.import_id}`, { type: "json" });
  if (!plan) fail(400, "Importazione scaduta: ricomincia");

  if (body.type === "start") {
    await DB().setJSON("classes", plan.classes.map((c) => ({ id: c.id, name: c.name, order: c.order, is_tools: !!c.is_tools })));
    await DB().setJSON("subjects", plan.subjects.map((s) => ({ id: s.id, name: s.name, color: s.color, description: s.description || "", class_id: s.class_id, order: s.order, created_at: s.created_at || nowIso() })));
    await DB().setJSON("dashboards", []);
    await DB().setJSON("materials", []);
    return json({ ok: true });
  }

  if (body.type === "dashboard") {
    const d = plan.dashboards.find((x) => x.id === body.id);
    if (!d) fail(404, "Dashboard non trovata nel piano");
    let html = (await oldFetch(plan, `/dashboards/${d.id}/html`, true)).toString("utf8");
    html = html.replace(/<script src="\/(?:api\/shim|edudash-shim)\.js\?d=[^"]*"><\/script>/, "");
    const bytes = Buffer.from(html, "utf8");
    const storage_path = await putFile("dashboards", ".html", bytes, "text/html");
    let docs = 0;
    for (const c of KNOWN_COLLECTIONS) {
      let list = [];
      try { list = await oldFetch(plan, `/kv/${d.id}?${new URLSearchParams({ c, limit: "1000" })}`); } catch { continue; }
      for (const x of list) {
        await KV().setJSON(kvKey(d.id, c, x.id), { data: x.data, created_at: nowIso(), updated_at: nowIso() });
        docs += 1;
      }
    }
    await mutate("dashboards", (list) => {
      const i = list.findIndex((x) => x.id === d.id);
      const rec = { id: d.id, subject_id: d.subject_id, title: d.title, description: d.description || "", kind: d.kind, storage_path,
        original_filename: d.original_filename || "", order: d.order || 0, is_deleted: false, lab_editable: !!d.lab_editable || isLabExport(bytes), created_at: d.created_at || nowIso() };
      if (i >= 0) list[i] = rec; else list.push(rec);
    });
    return json({ ok: true, docs });
  }

  if (body.type === "material") {
    const m = plan.materials.find((x) => x.id === body.id);
    if (!m) fail(404, "Materiale non trovato nel piano");
    const bytes = await oldFetch(plan, `/materials/${m.id}/file`, true);
    const ext = ((m.filename || "").match(/\.[^.]+$/) || [".pdf"])[0].toLowerCase();
    const storage_path = await putFile("materials", ext, bytes, m.content_type);
    await mutate("materials", (list) => {
      const i = list.findIndex((x) => x.id === m.id);
      const rec = { id: m.id, subject_id: m.subject_id, title: m.title, description: m.description || "", tag: m.tag, dashboard_id: m.dashboard_id || "",
        storage_path, filename: m.filename, content_type: m.content_type, size: bytes.length, is_deleted: false, created_at: m.created_at || nowIso() };
      if (i >= 0) list[i] = rec; else list.push(rec);
    });
    return json({ ok: true });
  }

  if (body.type === "finish") {
    await UPLOADS().delete(`import/${body.import_id}`);
    return json({ ok: true });
  }
  fail(400, "Passo non valido");
});

// ---------- Ingresso ----------
export default async (req, context) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, "").replace(/\/$/, "") || "/";
  try {
    await ensureSeeded();
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = path.match(r.re);
      if (!m) continue;
      const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      return await r.handler(req, params, context, url);
    }
    return json({ detail: "Not Found" }, 404);
  } catch (e) {
    if (e instanceof HttpError) return json({ detail: e.detail }, e.status);
    console.error(e);
    return json({ detail: "Errore del server. Riprova tra poco." }, 500);
  }
};

export const config = { path: "/api/*" };
