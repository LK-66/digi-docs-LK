import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, RefreshCw, FlaskConical, PencilLine, X } from "lucide-react";
import { toast } from "sonner";
import { api, BACKEND } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useIframeExport } from "@/lib/useIframeExport";
import { parseLabExport } from "@/lib/labExport";
import { ExportSaveDialog } from "@/components/ExportSaveDialog";
import { ReplaceHtmlDialog } from "@/components/ReplaceHtmlDialog";

// Loads a saved dashboard (?modifica=<id>) into the Laboratorio once the iframe is ready.
function useEditTarget(editId) {
  const [target, setTarget] = useState(null);
  useEffect(() => {
    setTarget(null);
    if (!editId) return;
    let alive = true;
    let content = null;
    let win = null;
    const origin = new URL(BACKEND).origin;
    const send = () => content && win && win.postMessage({ type: "edudash-open", id: editId, ...content }, origin);
    const onMsg = (e) => {
      if (e.origin !== origin || !alive) return;
      if (e.data?.type === "edudash-ready") { win = e.source; send(); }
      if (e.data?.type === "edudash-open-failed") { setTarget(null); toast.error("Non riesco ad aprire questa dashboard nel Laboratorio"); }
    };
    window.addEventListener("message", onMsg);
    (async () => {
      try {
        const meta = await api.get(`/dashboards/${editId}`);
        if (!meta.data.lab_editable) throw new Error("not-lab");
        const html = await fetch(`${BACKEND}/api/dashboards/${editId}/html`, { credentials: "include" }).then((r) => r.text());
        if (!alive) return;
        content = { ...parseLabExport(html), title: meta.data.title };
        setTarget(meta.data);
        send();
      } catch (err) {
        if (alive) toast.error(err.message === "not-lab" ? "Questa dashboard non è stata creata col Laboratorio" : "Dashboard non trovata");
      }
    })();
    return () => { alive = false; window.removeEventListener("message", onMsg); };
  }, [editId]);
  return target;
}

export default function LabPage() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [lab, setLab] = useState(null);
  const [version, setVersion] = useState(0);
  const [replace, setReplace] = useState(false);
  const [payload, setPayload] = useIframeExport();
  const editId = params.get("modifica");
  const target = useEditTarget(editId);

  useEffect(() => { if (user === false) nav("/docente"); }, [user, nav]);
  useEffect(() => { if (user) api.get("/lab").then((r) => setLab(r.data)).catch(() => setLab(false)); }, [user, version]);

  return (
    <div className="fixed inset-0 flex flex-col bg-slate-900" data-testid="lab-page">
      <div className="h-14 shrink-0 flex items-center justify-between gap-3 px-3 sm:px-5 text-white">
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/" data-testid="btn-lab-back" className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 px-3 py-1.5 text-sm font-bold transition-colors">
            <ArrowLeft size={16} /> <span className="hidden sm:inline">Materie</span>
          </Link>
          <h1 className="font-display font-bold truncate inline-flex items-center gap-2"><FlaskConical size={18} className="text-[#FDE68A]" /> Laboratorio docente</h1>
          {target ? (
            <span data-testid="lab-edit-banner" className="inline-flex items-center gap-1.5 rounded-full bg-[#FDE68A] text-slate-900 pl-3 pr-1 py-1 text-xs font-bold min-w-0">
              <PencilLine size={13} /> <span className="truncate max-w-[14rem]">Modifica: {target.title}</span>
              <button data-testid="btn-lab-stop-edit" aria-label="Smetti di modificare" onClick={() => setParams({})}
                className="w-6 h-6 grid place-items-center rounded-full hover:bg-black/10"><X size={13} /></button>
            </span>
          ) : (
            <span className="hidden lg:inline text-xs text-slate-400">Carica Word, PDF, testo o foto → l'AI crea la dashboard → «Salva in una materia»</span>
          )}
        </div>
        {lab && (
          <button data-testid="btn-lab-replace" onClick={() => setReplace(true)}
            className="inline-flex items-center gap-1.5 rounded-full hover:bg-white/15 px-3 py-1.5 text-sm transition-colors">
            <RefreshCw size={15} /> <span className="hidden sm:inline">Aggiorna versione</span>
          </button>
        )}
      </div>
      {lab === false && <p className="text-white p-8" data-testid="lab-missing">Laboratorio non disponibile.</p>}
      {lab && (
        <iframe key={`${version}-${editId || ""}`} title="Laboratorio docente" src={`${BACKEND}/api/dashboards/${lab.id}/html`} data-testid="lab-iframe"
          className="flex-1 w-full bg-white rounded-t-xl" allow="clipboard-write" />
      )}
      <ExportSaveDialog payload={payload} target={target} onClose={() => setPayload(null)} />
      <ReplaceHtmlDialog open={replace} onOpenChange={setReplace} dash={lab} onSaved={() => setVersion((v) => v + 1)} />
    </div>
  );
}
