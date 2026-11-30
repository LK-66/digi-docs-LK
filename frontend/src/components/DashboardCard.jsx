import { Link } from "react-router-dom";
import { Play, Pencil, Trash2, Copy, Sparkles, CheckCircle2, RefreshCw, FlaskConical, Paperclip } from "lucide-react";

const KIND = {
  pronta: { label: "Pronta", cls: "bg-emerald-50 text-emerald-700 border-emerald-200", Icon: CheckCircle2 },
  generatore: { label: "Generatore AI", cls: "bg-violet-50 text-violet-700 border-violet-200", Icon: Sparkles },
};

const IconBtn = ({ testid, onClick, label, danger, children }) => (
  <button data-testid={testid} onClick={onClick} aria-label={label} title={label}
    className={`w-9 h-9 grid place-items-center rounded-full border border-slate-900/10 transition-colors ${danger ? "hover:bg-rose-50 text-rose-600" : "hover:bg-slate-100"}`}>
    {children}
  </button>
);

export const DashboardCard = ({ dash, index, accent, isAdmin, onEdit, onDelete, onDuplicate, onReplace, attachments = 0, onShowAttachments }) => {
  const k = KIND[dash.kind] || KIND.pronta;
  return (
    <article data-testid={`dashboard-card-${dash.id}`} className="rise rounded-2xl bg-white border border-slate-900/10 overflow-hidden flex flex-col transition-shadow duration-300 hover:shadow-[0_18px_40px_-20px_rgba(15,23,42,0.35)]"
      style={{ animationDelay: `${index * 60}ms` }}>
      <div className="h-2" style={{ background: accent }} />
      <div className="p-6 flex-1 flex flex-col">
        <span className={`self-start inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border ${k.cls}`} data-testid={`dashboard-kind-${dash.id}`}>
          <k.Icon size={13} /> {k.label}
        </span>
        <h3 className="font-display font-bold text-xl tracking-tight mt-4">{dash.title}</h3>
        <p className="text-sm text-slate-600 mt-1.5 flex-1">{dash.description}</p>
        {attachments > 0 && (
          <button data-testid={`btn-attachments-${dash.id}`} onClick={() => onShowAttachments(dash)}
            className="self-start mt-3 inline-flex items-center gap-1.5 text-xs font-bold rounded-full bg-[#FEF3C7] text-amber-900 px-2.5 py-1 hover:bg-[#FDE68A] transition-colors">
            <Paperclip size={12} /> {attachments} {attachments === 1 ? "allegato" : "allegati"}
          </button>
        )}
        <div className="mt-6 flex items-center justify-between gap-2">
          <Link to={`/dashboard/${dash.id}`} data-testid={`btn-open-dashboard-${dash.id}`}
            className="inline-flex items-center gap-2 rounded-full bg-slate-900 text-white pl-4 pr-5 py-2 text-sm font-bold transition-transform duration-200 hover:-translate-y-0.5">
            <Play size={14} fill="currentColor" /> Apri
          </Link>
          {isAdmin && (
            <div className="flex gap-1.5">
              {dash.lab_editable && (
                <Link to={`/docente/laboratorio?modifica=${dash.id}`} data-testid={`btn-edit-in-lab-${dash.id}`} aria-label="Modifica nel Laboratorio" title="Modifica nel Laboratorio"
                  className="w-9 h-9 grid place-items-center rounded-full border border-slate-900/10 hover:bg-[#FEF3C7] transition-colors"><FlaskConical size={15} /></Link>
              )}
              <IconBtn testid={`btn-replace-html-${dash.id}`} label="Aggiorna versione" onClick={() => onReplace(dash)}><RefreshCw size={15} /></IconBtn>
              <IconBtn testid={`btn-duplicate-${dash.id}`} label="Duplica" onClick={() => onDuplicate(dash)}><Copy size={15} /></IconBtn>
              <IconBtn testid={`btn-edit-dashboard-${dash.id}`} label="Modifica" onClick={() => onEdit(dash)}><Pencil size={15} /></IconBtn>
              <IconBtn testid={`btn-delete-dashboard-${dash.id}`} label="Elimina" danger onClick={() => onDelete(dash)}><Trash2 size={15} /></IconBtn>
            </div>
          )}
        </div>
      </div>
    </article>
  );
};
