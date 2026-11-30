import { BACKEND } from "@/lib/api";

export const TAGS = {
  riassunto: { label: "Riassunto", cls: "bg-sky-50 text-sky-700 border-sky-200" },
  mappa: { label: "Mappa", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  esercizi: { label: "Esercizi", cls: "bg-orange-50 text-orange-700 border-orange-200" },
  altro: { label: "Altro", cls: "bg-slate-50 text-slate-700 border-slate-200" },
};

export const fileUrl = (id, download = false) => `${BACKEND}/api/materials/${id}/file${download ? "?download=1" : ""}`;
export const isImage = (m) => m.content_type.startsWith("image/");
export const fmtSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
export const ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp";
