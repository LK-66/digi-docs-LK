// Archivio dati: Netlify Blobs (gratuito, incluso in ogni sito Netlify).
// Con LOCAL_BLOBS_DIR impostata usa invece una cartella locale (solo per test sul proprio computer).
import { getStore } from "@netlify/blobs";
import { promises as fs } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

function localStore(name) {
  const root = path.join(process.env.LOCAL_BLOBS_DIR, name);
  const file = (key) => path.join(root, encodeURIComponent(key));
  const etagOf = (buf) => crypto.createHash("md5").update(buf).digest("hex");
  const read = async (key) => {
    try { return await fs.readFile(file(key)); } catch { return null; }
  };
  const convert = (buf, type) => {
    if (type === "json") return JSON.parse(buf.toString("utf8"));
    if (type === "arrayBuffer") return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    if (type === "stream") return new Blob([buf]).stream();
    return buf.toString("utf8");
  };
  const set = async (key, value, opts = {}) => {
    const cur = await read(key);
    if (opts.onlyIfNew && cur) return { modified: false };
    if (opts.onlyIfMatch && (!cur || etagOf(cur) !== opts.onlyIfMatch)) return { modified: false };
    const buf = typeof value === "string" ? Buffer.from(value) : value instanceof Blob ? Buffer.from(await value.arrayBuffer()) : Buffer.from(value);
    await fs.mkdir(root, { recursive: true });
    await fs.writeFile(file(key), buf);
    return { modified: true, etag: etagOf(buf) };
  };
  return {
    async get(key, opts = {}) { const b = await read(key); return b ? convert(b, opts.type) : null; },
    async getWithMetadata(key, opts = {}) { const b = await read(key); return b ? { data: convert(b, opts.type), etag: etagOf(b), metadata: {} } : null; },
    set,
    setJSON: (key, value, opts) => set(key, JSON.stringify(value), opts),
    async list({ prefix = "" } = {}) {
      let names = [];
      try { names = await fs.readdir(root); } catch { /* vuoto */ }
      return { blobs: names.map(decodeURIComponent).filter((k) => k.startsWith(prefix)).map((key) => ({ key })), directories: [] };
    },
    async delete(key) { await fs.rm(file(key), { force: true }); },
  };
}

const cache = {};
export function store(name) {
  if (process.env.LOCAL_BLOBS_DIR) return (cache[name] ||= localStore(name));
  return getStore({ name, consistency: "strong" });
}
