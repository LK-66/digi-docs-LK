import { useState, useEffect } from "react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { KindSelect, SubjectSelect } from "@/components/FormSelects";

export const EditDashboardDialog = ({ open, onOpenChange, dash, subjects, onSaved }) => {
  const [form, setForm] = useState({ title: "", description: "", kind: "pronta", subject_id: "" });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open && dash) setForm({ title: dash.title, description: dash.description, kind: dash.kind, subject_id: dash.subject_id }); }, [open, dash]);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    setBusy(true);
    try {
      await api.patch(`/dashboards/${dash.id}`, { ...form, title: form.title.trim() });
      toast.success("Dashboard aggiornata");
      onSaved(); onOpenChange(false);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="edit-dashboard-dialog" className="max-w-lg">
        <DialogHeader><DialogTitle className="font-display text-2xl">Modifica dashboard</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="etitle">Titolo</Label>
            <Input id="etitle" data-testid="input-edit-title" value={form.title} onChange={(e) => set("title")(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edesc">Descrizione</Label>
            <Textarea id="edesc" data-testid="input-edit-description" rows={2} value={form.description} onChange={(e) => set("description")(e.target.value)} />
          </div>
          <KindSelect value={form.kind} onChange={set("kind")} />
          <SubjectSelect subjects={subjects} value={form.subject_id} onChange={set("subject_id")} />
        </div>
        <DialogFooter>
          <Button data-testid="btn-save-dashboard" className="rounded-full" disabled={busy || !form.title.trim()} onClick={save}>{busy ? "Salvo…" : "Salva"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
