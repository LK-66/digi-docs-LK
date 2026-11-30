import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Search, X, ArrowUpRight, FileText } from "lucide-react";
import { api, color } from "@/lib/api";
import { TAGS } from "@/lib/materials";

export const DashboardSearch = ({ classes }) => {
  const [q, setQ] = useState("");
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const refresh = () => Promise.all([api.get("/dashboards"), api.get("/subjects"), api.get("/materials")])
    .then(([d, s, m]) => setData({ dashes: d.data, subjects: s.data, materials: m.data }));
  useEffect(() => { if (q && !data) refresh(); }, [q, data]);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term || !data) return [];
    const subj = Object.fromEntries(data.subjects.map((s) => [s.id, s]));
    const cls = Object.fromEntries(classes.map((c) => [c.id, c.name]));
    const items = [
      ...data.dashes.map((d) => ({ ...d, to: `/dashboard/${d.id}`, kindLabel: "Dashboard" })),
      ...data.materials.map((m) => ({ ...m, to: `/materia/${m.subject_id}?materiale=${m.id}`, kindLabel: TAGS[m.tag]?.label || "Materiale", isMaterial: true })),
    ];
    return items
      .filter((d) => subj[d.subject_id])
      .map((d) => ({ ...d, subject: subj[d.subject_id], className: cls[subj[d.subject_id]?.class_id] || "" }))
      .filter((d) => [d.title, d.description, d.subject?.name, d.className, d.kindLabel].join(" ").toLowerCase().includes(term))
      .slice(0, 25);
  }, [q, data, classes]);

  return (
    <div className="relative" data-testid="dashboard-search" ref={box}>
      <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
      <input data-testid="input-search-dashboards" value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => { setOpen(true); refresh(); }} onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        placeholder="Cerca dashboard e materiali in tutte le classi…"
        className="w-full h-14 rounded-2xl bg-white border border-slate-900/15 pl-12 pr-12 text-base outline-none transition-shadow focus:shadow-[4px_4px_0_0_rgba(15,23,42,0.9)]" />
      {q && (
        <button data-testid="btn-clear-search" onClick={() => setQ("")} aria-label="Cancella"
          className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 grid place-items-center rounded-full hover:bg-slate-100"><X size={16} /></button>
      )}
      {open && q.trim() && (
        <div className="absolute z-30 mt-2 w-full rounded-2xl bg-white border border-slate-900/10 shadow-xl max-h-96 overflow-auto p-2" data-testid="search-results">
          {!data && <p className="p-4 text-sm text-slate-500">Cerco…</p>}
          {data && !results.length && <p className="p-4 text-sm text-slate-500" data-testid="search-empty">Nessun risultato.</p>}
          {results.map((d) => {
            const c = color(d.subject?.color);
            return (
              <Link key={d.id} to={d.to} data-testid={`search-result-${d.id}`}
                className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-slate-50 transition-colors group">
                <span className="w-10 h-10 shrink-0 rounded-lg grid place-items-center font-display font-bold" style={{ background: c.soft, color: c.ink }}>
                  {d.isMaterial ? <FileText size={18} /> : (d.subject?.name || "?").slice(0, 2)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold truncate">{d.title}</span>
                  <span className="block text-xs text-slate-500 truncate">{d.kindLabel} · {d.className} · {d.subject?.name}</span>
                </span>
                <ArrowUpRight size={16} className="text-slate-400 group-hover:text-slate-900" />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};
