import { useState, useEffect } from "react";
import { toast } from "sonner";
import { api, errMsg, COLORS } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const SubjectDialog = ({ open, onOpenChange, subject, onSaved, classes, defaultClassId }) => {
  const [name, setName] = useState("");
  const [classId, setClassId] = useState("");
  const [description, setDescription] = useState("");
  const [colorKey, setColorKey] = useState("indigo");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName(subject?.name || "");
      setDescription(subject?.description || "");
      setColorKey(subject?.color || "indigo");
      setClassId(subject?.class_id || defaultClassId || "");
    }
  }, [open, subject, defaultClassId]);

  const save = async () => {
    setBusy(true);
    try {
      const body = { name: name.trim(), description: description.trim(), color: colorKey, class_id: classId };
      const r = subject ? await api.put(`/subjects/${subject.id}`, body) : await api.post("/subjects", body);
      toast.success(subject ? "Materia aggiornata" : "Materia aggiunta");
      onSaved(r.data);
      onOpenChange(false);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="subject-dialog">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{subject ? "Modifica materia" : "Nuova materia"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="sname">Nome</Label>
            <Input id="sname" data-testid="input-subject-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="es. Geografia" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sdesc">Descrizione breve</Label>
            <Input id="sdesc" data-testid="input-subject-description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="facoltativa" />
          </div>
          <div className="space-y-1.5">
            <Label>Classe</Label>
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger data-testid="select-subject-class"><SelectValue placeholder="Scegli…" /></SelectTrigger>
              <SelectContent>
                {classes.map((c) => <SelectItem key={c.id} value={c.id} data-testid={`class-option-${c.order + 1}`}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Colore</Label>
            <div className="flex flex-wrap gap-2">
              {Object.entries(COLORS).map(([k, c]) => (
                <button key={k} type="button" data-testid={`color-${k}`} onClick={() => setColorKey(k)} aria-label={k}
                  className={`w-9 h-9 rounded-full transition-transform duration-200 hover:scale-110 ${colorKey === k ? "ring-2 ring-offset-2 ring-slate-900" : ""}`}
                  style={{ background: c.main }} />
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button data-testid="btn-save-subject" disabled={busy || !name.trim() || !classId} onClick={save} className="rounded-full">
            {busy ? "Salvo…" : "Salva"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
