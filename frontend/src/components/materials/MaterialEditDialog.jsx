import { useState, useEffect } from "react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SubjectSelect } from "@/components/FormSelects";
import { TagSelect, LinkDashSelect } from "@/components/materials/MaterialSelects";

export const MaterialEditDialog = ({ m, onClose, dashes, subjects, onSaved }) => {
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (m) setForm({ title: m.title, description: m.description, tag: m.tag, subject_id: m.subject_id,
      dashboard_id: dashes.some((d) => d.id === m.dashboard_id) ? m.dashboard_id : "" });
  }, [m, dashes]);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const moved = form && m && form.subject_id !== m.subject_id;

  const save = async () => {
    setBusy(true);
    try {
      await api.patch(`/materials/${m.id}`, { ...form, title: form.title.trim(), dashboard_id: moved ? "" : form.dashboard_id });
      toast.success("Materiale aggiornato");
      onSaved(); onClose();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={!!m} onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-testid="material-edit-dialog" className="max-w-lg">
        <DialogHeader><DialogTitle className="font-display text-2xl">Modifica materiale</DialogTitle></DialogHeader>
        {form && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="mtitle">Titolo</Label>
              <Input id="mtitle" data-testid="input-edit-material-title" value={form.title} onChange={(e) => set("title")(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mdesc">Descrizione</Label>
              <Textarea id="mdesc" data-testid="input-edit-material-description" rows={2} value={form.description} onChange={(e) => set("description")(e.target.value)} />
            </div>
            <TagSelect value={form.tag} onChange={set("tag")} />
            <SubjectSelect subjects={subjects} value={form.subject_id} onChange={set("subject_id")} />
            {moved ? <p className="text-xs text-slate-500">Spostandolo in un'altra materia il collegamento alla dashboard viene tolto.</p>
              : <LinkDashSelect dashes={dashes} value={form.dashboard_id} onChange={set("dashboard_id")} />}
          </div>
        )}
        <DialogFooter>
          <Button data-testid="btn-save-material" className="rounded-full" disabled={busy || !form?.title.trim()} onClick={save}>{busy ? "Salvo…" : "Salva"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
