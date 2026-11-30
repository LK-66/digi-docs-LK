import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const KindSelect = ({ value, onChange }) => (
  <div className="space-y-1.5">
    <Label>Tipo</Label>
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger data-testid="select-dashboard-kind"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="pronta" data-testid="kind-pronta">Pronta (già funzionante)</SelectItem>
        <SelectItem value="generatore" data-testid="kind-generatore">Generatore AI (carico materiale)</SelectItem>
      </SelectContent>
    </Select>
  </div>
);

export const SubjectSelect = ({ subjects, value, onChange }) => (
  <div className="space-y-1.5">
    <Label>Materia</Label>
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger data-testid="select-dashboard-subject"><SelectValue placeholder="Scegli…" /></SelectTrigger>
      <SelectContent>
        {subjects.map((s) => <SelectItem key={s.id} value={s.id} data-testid={`subject-option-${s.id}`}>{s.label || s.name}</SelectItem>)}
      </SelectContent>
    </Select>
  </div>
);
