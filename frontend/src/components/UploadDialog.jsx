import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { FileCode2, UploadCloud } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { KindSelect } from "@/components/FormSelects";

export const UploadDialog = ({ open, onOpenChange, subjectId, onSaved }) => {
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState("pronta");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef(null);

  useEffect(() => { if (open) { setFile(null); setTitle(""); setDescription(""); setKind("pronta"); } }, [open]);

  const pick = (f) => {
    if (!f) return;
    if (!/\.html?$/i.test(f.name)) return toast.error("Serve un file .html");
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.html?$/i, ""));
  };

  const save = async () => {
    setBusy(true);
    const fd = new FormData();
    fd.append("file", file); fd.append("title", title.trim()); fd.append("description", description.trim()); fd.append("kind", kind);
    try {
      await api.post(`/subjects/${subjectId}/dashboards`, fd);
      toast.success("Dashboard caricata");
      onSaved(); onOpenChange(false);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="upload-dialog" className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Carica dashboard HTML</DialogTitle>
          <DialogDescription>Il file viene salvato e si apre direttamente nella pagina.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <button type="button" data-testid="dropzone-html" onClick={() => input.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }}
            className={`w-full rounded-xl border-2 border-dashed p-6 text-center transition-colors ${drag ? "border-slate-900 bg-[#FEF3C7]" : "border-slate-300 hover:border-slate-500"}`}>
            {file ? <span className="inline-flex items-center gap-2 font-bold"><FileCode2 size={18} /> {file.name}</span>
              : <span className="inline-flex flex-col items-center gap-2 text-slate-600"><UploadCloud /> Trascina qui il file o clicca per sceglierlo</span>}
          </button>
          <input ref={input} type="file" accept=".html,.htm,text/html" hidden data-testid="input-html-file" onChange={(e) => pick(e.target.files[0])} />
          <div className="space-y-1.5">
            <Label htmlFor="utitle">Titolo</Label>
            <Input id="utitle" data-testid="input-dashboard-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="udesc">Descrizione</Label>
            <Textarea id="udesc" data-testid="input-dashboard-description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <KindSelect value={kind} onChange={setKind} />
        </div>
        <DialogFooter>
          <Button data-testid="btn-submit-upload" className="rounded-full" disabled={busy || !file || !title.trim()} onClick={save}>
            {busy ? "Carico…" : "Carica"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
