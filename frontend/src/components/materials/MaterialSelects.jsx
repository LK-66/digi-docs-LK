import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TAGS } from "@/lib/materials";

export const TagSelect = ({ value, onChange }) => (
  <div className="space-y-1.5">
    <Label>Tipo</Label>
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger data-testid="select-material-tag"><SelectValue /></SelectTrigger>
      <SelectContent>
        {Object.entries(TAGS).map(([k, t]) => <SelectItem key={k} value={k} data-testid={`tag-option-${k}`}>{t.label}</SelectItem>)}
      </SelectContent>
    </Select>
  </div>
);

export const LinkDashSelect = ({ dashes, value, onChange }) => (
  <div className="space-y-1.5">
    <Label>Collega a una dashboard (facoltativo)</Label>
    <Select value={value || "none"} onValueChange={(v) => onChange(v === "none" ? "" : v)}>
      <SelectTrigger data-testid="select-material-dashboard"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="none" data-testid="dash-link-none">Nessuna</SelectItem>
        {dashes.map((d) => <SelectItem key={d.id} value={d.id} data-testid={`dash-link-${d.id}`}>{d.title}</SelectItem>)}
      </SelectContent>
    </Select>
  </div>
);
