import { useEffect, useState, useRef } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ExternalLink, Maximize2, Sparkles } from "lucide-react";
import { api, BACKEND } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useIframeExport } from "@/lib/useIframeExport";
import { ExportSaveDialog, downloadHtml } from "@/components/ExportSaveDialog";

export default function ViewerPage() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const [dash, setDash] = useState(null);
  const frame = useRef(null);
  const [payload, setPayload] = useIframeExport();
  const src = `${BACKEND}/api/dashboards/${id}/html`;

  useEffect(() => {
    if (payload && !isAdmin) { downloadHtml(payload); setPayload(null); }
  }, [payload, isAdmin, setPayload]);

  useEffect(() => { api.get(`/dashboards/${id}`).then((r) => setDash(r.data)).catch(() => setDash(false)); }, [id]);

  if (dash === false) return <p className="p-10" data-testid="dashboard-not-found">Dashboard non trovata. <Link className="underline" to="/">Torna alle materie</Link></p>;

  return (
    <div className="fixed inset-0 flex flex-col bg-slate-900" data-testid="dashboard-viewer">
      <div className="h-14 shrink-0 flex items-center justify-between gap-3 px-3 sm:px-5 text-white">
        <div className="flex items-center gap-3 min-w-0">
          <Link to={dash ? `/materia/${dash.subject_id}` : "/"} data-testid="btn-iframe-back"
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 px-3 py-1.5 text-sm font-bold transition-colors">
            <ArrowLeft size={16} /> <span className="hidden sm:inline">Indietro</span>
          </Link>
          <h1 data-testid="viewer-title" className="font-display font-bold truncate">{dash?.title || "…"}</h1>
          {dash?.kind === "generatore" && !isAdmin && (
            <span className="hidden md:inline-flex items-center gap-1 text-xs text-violet-200"><Sparkles size={13} /> Generazione AI riservata al docente</span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button data-testid="btn-iframe-fullscreen" onClick={() => frame.current?.requestFullscreen?.()} aria-label="Schermo intero"
            className="w-9 h-9 grid place-items-center rounded-full hover:bg-white/15 transition-colors"><Maximize2 size={16} /></button>
          <a data-testid="btn-iframe-new-tab" href={src} target="_blank" rel="noreferrer" aria-label="Apri in nuova scheda"
            className="w-9 h-9 grid place-items-center rounded-full hover:bg-white/15 transition-colors"><ExternalLink size={16} /></a>
        </div>
      </div>
      <iframe ref={frame} title={dash?.title || "Dashboard"} src={src} data-testid="dashboard-iframe"
        className="flex-1 w-full bg-white rounded-t-xl" allow="fullscreen; clipboard-write; autoplay" />
      {isAdmin && <ExportSaveDialog payload={payload} onClose={() => setPayload(null)} />}
    </div>
  );
}
