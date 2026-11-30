import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { UploadCloud, X } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { ACCEPT, fmtSize } from "@/lib/materials";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TagSelect, LinkDashSelect } from "@/components/materials/MaterialSelects";

const OK = /\.(pdf|png|jpe?g|webp)$/i;

export const MaterialUploadDialog = ({ open, onOpenChange, subjectId, dashes, defaultDashId, onSaved }) => {
  const [items, setItems] = useState([]);
  const [tag, setTag] = useState("riassunto");
  const [dashId, setDashId] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef(null);

  useEffect(() => { if (open) { setItems([]); setTag("riassunto"); setDashId(defaultDashId || ""); } }, [open, defaultDashId]);

  const add = (files) => {
    const list = [...files];
    const bad = list.filter((f) => !OK.test(f.name) || f.size > 20 * 1048576);
    if (bad.length) toast.error(`Ignorati ${bad.length} file: solo PDF/PNG/JPG/WEBP fino a 20 MB`);
    setItems((cur) => [...cur, ...list.filter((f) => !bad.includes(f)).map((f) => ({ file: f, title: f.name.replace(/\.[^.]+$/, "") }))]);
  };

  const save = async () => {
    setBusy(true);
    let ok = 0;
    const failed = [];
    for (const it of items) {
      const fd = new FormData();
      fd.append("file", it.file); fd.append("title", it.title.trim() || it.file.name); fd.append("tag", tag); fd.append("dashboard_id", dashId);
      try { await api.post(`/subjects/${subjectId}/materials`, fd); ok += 1; }
      catch (e) { failed.push(it); toast.error(`${it.file.name}: ${errMsg(e)}`); }
    }
    setBusy(false);
    if (ok) { toast.success(ok === 1 ? "Materiale caricato" : `${ok} materiali caricati`); onSaved(); }
    if (failed.length) setItems(failed);
    else onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="material-upload-dialog" className="max-w-lg max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Carica materiali</DialogTitle>
          <DialogDescription>PDF o immagini (PNG, JPG, WEBP), anche più file insieme. Max 20 MB ciascuno.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <button type="button" data-testid="dropzone-materials" onClick={() => input.current?.click()}
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files); }}
            className="w-full rounded-xl border-2 border-dashed border-slate-300 hover:border-slate-500 p-6 text-center transition-colors">
            <span className="inline-flex flex-col items-center gap-2 text-slate-600"><UploadCloud /> Trascina qui i file o clicca per sceglierli</span>
          </button>
          <input ref={input} type="file" multiple accept={ACCEPT} hidden data-testid="input-material-files" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
          {items.map((it, i) => (
            <div key={i} className="flex items-center gap-2" data-testid={`material-item-${i}`}>
              <Input data-testid={`input-material-title-${i}`} value={it.title} onChange={(e) => setItems((c) => c.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
              <span className="font-mono text-[11px] text-slate-500 shrink-0">{fmtSize(it.file.size)}</span>
              <button aria-label="Rimuovi" data-testid={`btn-remove-material-item-${i}`} onClick={() => setItems((c) => c.filter((_, j) => j !== i))}
                className="w-8 h-8 shrink-0 grid place-items-center rounded-full hover:bg-slate-100"><X size={14} /></button>
            </div>
          ))}
          <TagSelect value={tag} onChange={setTag} />
          <LinkDashSelect dashes={dashes} value={dashId} onChange={setDashId} />
        </div>
        <DialogFooter>
          <Button data-testid="btn-submit-materials" className="rounded-full" disabled={busy || !items.length} onClick={save}>
            {busy ? "Carico…" : `Carica ${items.length || ""}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
