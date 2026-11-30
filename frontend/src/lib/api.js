import axios from "axios";

// Il sito e le API stanno sullo stesso dominio (Netlify): /api/* è servito dalle Netlify Functions.
// REACT_APP_BACKEND_URL resta possibile per puntare a un altro dominio, ma di solito non serve.
export const BACKEND = (process.env.REACT_APP_BACKEND_URL || window.location.origin).replace(/\/$/, "");
export const api = axios.create({ baseURL: `${BACKEND}/api`, withCredentials: true });

// Le Netlify Functions accettano al massimo ~6 MB per richiesta: i file vengono quindi
// caricati a pezzi su /api/uploads e il form riceve solo l'id del caricamento.
const CHUNK = 3 * 1024 * 1024;

async function uploadInChunks(file) {
  const { data } = await api.post("/uploads", { filename: file.name, size: file.size, type: file.type || "" });
  const parts = Math.max(1, Math.ceil(file.size / CHUNK));
  for (let i = 0; i < parts; i++) {
    const blob = file.slice(i * CHUNK, (i + 1) * CHUNK);
    await api.put(`/uploads/${data.id}/${i}`, blob, { headers: { "Content-Type": "application/octet-stream" } });
  }
  return data.id;
}

api.interceptors.request.use(async (config) => {
  const fd = config.data;
  if (typeof FormData !== "undefined" && fd instanceof FormData) {
    const file = fd.get("file");
    if (file && typeof file === "object" && "size" in file) {
      const id = await uploadInChunks(file);
      const out = new FormData();
      for (const [k, v] of fd.entries()) if (k !== "file") out.append(k, v);
      out.append("upload_id", id);
      out.append("filename", file.name || "file");
      config.data = out;
    }
  }
  return config;
});

export function errMsg(e) {
  const d = e?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => x?.msg).filter(Boolean).join(" ");
  return "Qualcosa è andato storto. Riprova.";
}

export const COLORS = {
  amber: { main: "#D97706", soft: "#FEF3C7", ink: "#92400E" },
  sky: { main: "#0284C7", soft: "#E0F2FE", ink: "#075985" },
  emerald: { main: "#059669", soft: "#D1FAE5", ink: "#065F46" },
  violet: { main: "#7C3AED", soft: "#EDE9FE", ink: "#5B21B6" },
  orange: { main: "#EA580C", soft: "#FFEDD5", ink: "#9A3412" },
  cyan: { main: "#0891B2", soft: "#CFFAFE", ink: "#155E75" },
  green: { main: "#16A34A", soft: "#DCFCE7", ink: "#166534" },
  rose: { main: "#E11D48", soft: "#FFE4E6", ink: "#9F1239" },
  indigo: { main: "#4F46E5", soft: "#E0E7FF", ink: "#3730A3" },
  slate: { main: "#475569", soft: "#E2E8F0", ink: "#1E293B" },
};

export const color = (k) => COLORS[k] || COLORS.indigo;
