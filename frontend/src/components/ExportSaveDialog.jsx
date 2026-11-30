import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Download, FolderInput, RefreshCw } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SubjectSelect } from "@/components/FormSelects";

export function downloadHtml({ filename, html }) {
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const titleOf = (html, fallback) => (html.match(/<title>([^<]*)<\/title>/i)?.[1] || fallback).replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').trim();

// Saves an HTML exported by a generator dashboard as a new dashboard in a class/subject.
export const ExportSaveDialog = ({ payload, onClose, target }) => {
  const nav = useNavigate();
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!payload) return;
    setTitle(titleOf(payload.html, payload.filename.replace(/\.html?$/i, "")));
    setDescription(""); setSubjectId(localStorage.getItem("export-subject") || "");
    Promise.all([api.get("/classes"), api.get("/subjects")]).then(([c, s]) => {
      setClasses(c.data); setSubjects(s.data);
      const last = localStorage.getItem("export-class");
      setClassId((cur) => cur || (c.data.some((x) => x.id === last) ? last : c.data[0]?.id) || "");
    });
  }, [payload]);

  const update = async () => {
    setBusy(true);
    const fd = new FormData();
    fd.append("file", new File([payload.html], target.original_filename || payload.filename, { type: "text/html" }));
    try {
      await api.put(`/dashboards/${target.id}/html`, fd);
      toast.success(`«${target.title}» aggiornata`, { action: { label: "Apri", onClick: () => nav(`/dashboard/${target.id}`) } });
      onClose();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  const save = async () => {
    setBusy(true);
    localStorage.setItem("export-class", classId);
    localStorage.setItem("export-subject", subjectId);
    const fd = new FormData();
    fd.append("file", new File([payload.html], payload.filename, { type: "text/html" }));
    fd.append("title", title.trim()); fd.append("description", description.trim()); fd.append("kind", "pronta");
    try {
      const r = await api.post(`/subjects/${subjectId}/dashboards`, fd);
      toast.success("Dashboard salvata nella materia", { action: { label: "Apri", onClick: () => nav(`/dashboard/${r.data.id}`) } });
      onClose();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={!!payload} onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-testid="export-save-dialog" className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Salva in una materia</DialogTitle>
          <DialogDescription>La dashboard creata diventa visibile agli studenti nella classe e materia che scegli.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {target && (
            <div className="rounded-xl bg-[#FEF3C7] border border-amber-200 p-4" data-testid="export-update-box">
              <p className="text-sm">Stai modificando <b>«{target.title}»</b>. Aggiornala al suo posto (gli studenti vedono subito la nuova versione)…</p>
              <Button data-testid="btn-export-update" className="rounded-full mt-3" disabled={busy} onClick={update}>
                <RefreshCw size={15} /> {busy ? "Aggiorno…" : "Aggiorna questa dashboard"}
              </Button>
              <p className="text-xs text-slate-600 mt-3">…oppure salvala come nuova dashboard qui sotto.</p>
            </div>
          )}
          <div className="space-y-1.5">
            <Label>Classe</Label>
            <Select value={classId} onValueChange={(v) => { setClassId(v); setSubjectId(""); }}>
              <SelectTrigger data-testid="select-export-class"><SelectValue placeholder="Scegli…" /></SelectTrigger>
              <SelectContent>
                {classes.map((c) => <SelectItem key={c.id} value={c.id} data-testid={`export-class-option-${c.order + 1}`}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <SubjectSelect subjects={subjects.filter((s) => s.class_id === classId)} value={subjectId} onChange={setSubjectId} />
          <div className="space-y-1.5">
            <Label htmlFor="xtitle">Titolo</Label>
            <Input id="xtitle" data-testid="input-export-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="xdesc">Descrizione</Label>
            <Textarea id="xdesc" data-testid="input-export-description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="facoltativa" />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="outline" data-testid="btn-export-download" className="rounded-full" onClick={() => downloadHtml(payload)}>
            <Download size={15} /> Scarica file
          </Button>
          <Button data-testid="btn-export-save" className="rounded-full" disabled={busy || !subjects.some((s) => s.id === subjectId && s.class_id === classId) || !title.trim()} onClick={save}>
            <FolderInput size={15} /> {busy ? "Salvo…" : target ? "Salva come nuova" : "Salva"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
