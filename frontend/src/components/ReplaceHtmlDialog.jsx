import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { FileCode2, UploadCloud } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export const ReplaceHtmlDialog = ({ open, onOpenChange, dash, onSaved }) => {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  useEffect(() => { if (open) setFile(null); }, [open]);

  const pick = (f) => {
    if (!f) return;
    if (!/\.html?$/i.test(f.name)) return toast.error("Serve un file .html");
    setFile(f);
  };

  const save = async () => {
    setBusy(true);
    const fd = new FormData();
    fd.append("file", file);
    try {
      await api.put(`/dashboards/${dash.id}/html`, fd);
      toast.success("Nuova versione caricata");
      onSaved(); onOpenChange(false);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="replace-html-dialog" className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Aggiorna versione</DialogTitle>
          <DialogDescription>
            Sostituisci il file di «{dash?.title}». Titolo, materia e dati salvati (schede, étapes…) restano invariati.
            {dash?.original_filename && <span className="block mt-1 font-mono text-xs">File attuale: {dash.original_filename}</span>}
          </DialogDescription>
        </DialogHeader>
        <button type="button" data-testid="dropzone-replace-html" onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); }}
          className="w-full rounded-xl border-2 border-dashed border-slate-300 hover:border-slate-500 p-6 text-center transition-colors">
          {file ? <span className="inline-flex items-center gap-2 font-bold"><FileCode2 size={18} /> {file.name}</span>
            : <span className="inline-flex flex-col items-center gap-2 text-slate-600"><UploadCloud /> Trascina qui la nuova versione o clicca</span>}
        </button>
        <input ref={input} type="file" accept=".html,.htm,text/html" hidden data-testid="input-replace-html-file" onChange={(e) => pick(e.target.files[0])} />
        <DialogFooter>
          <Button data-testid="btn-submit-replace" className="rounded-full" disabled={busy || !file} onClick={save}>{busy ? "Carico…" : "Sostituisci"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
