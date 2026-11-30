import { useState, useEffect } from "react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SubjectSelect } from "@/components/FormSelects";

// Creates a copy of an existing dashboard (same HTML, empty saved data) in any subject.
export const DuplicateDialog = ({ open, onOpenChange, source, subjects, allDashboards, defaultSubjectId, onSaved }) => {
  const [srcId, setSrcId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSrcId(source?.id || "");
    setSubjectId(defaultSubjectId || "");
    setTitle(source ? `${source.title} (copia)` : "");
    setDescription(source?.description || "");
  }, [open, source, defaultSubjectId]);

  const chooseSrc = (id) => {
    setSrcId(id);
    const d = allDashboards.find((x) => x.id === id);
    if (d) { setTitle(`${d.title} (copia)`); setDescription(d.description); }
  };

  const save = async () => {
    setBusy(true);
    try {
      await api.post(`/dashboards/${srcId}/duplicate`, { subject_id: subjectId, title: title.trim(), description: description.trim() });
      toast.success("Dashboard creata dal modello");
      onSaved(); onOpenChange(false);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  const subjName = (id) => subjects.find((s) => s.id === id)?.label || "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="duplicate-dialog" className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Nuova dashboard da modello</DialogTitle>
          <DialogDescription>Copia una dashboard (es. il Laboratorio Schede) in una materia: la copia parte vuota, con il suo archivio separato.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Modello</Label>
            <Select value={srcId} onValueChange={chooseSrc}>
              <SelectTrigger data-testid="select-duplicate-source"><SelectValue placeholder="Scegli un modello…" /></SelectTrigger>
              <SelectContent>
                {[...allDashboards].sort((a, b) => (a.kind === "generatore" ? -1 : 1) - (b.kind === "generatore" ? -1 : 1)).map((d) => (
                  <SelectItem key={d.id} value={d.id} data-testid={`source-option-${d.id}`}>
                    {d.title} · {subjName(d.subject_id)}{d.kind === "generatore" ? " · AI" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <SubjectSelect subjects={subjects} value={subjectId} onChange={setSubjectId} />
          <div className="space-y-1.5">
            <Label htmlFor="dtitle">Titolo</Label>
            <Input id="dtitle" data-testid="input-duplicate-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ddesc">Descrizione</Label>
            <Textarea id="ddesc" data-testid="input-duplicate-description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button data-testid="btn-submit-duplicate" className="rounded-full" disabled={busy || !srcId || !subjectId || !title.trim()} onClick={save}>
            {busy ? "Creo…" : "Crea"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
