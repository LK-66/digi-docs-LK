import { Link } from "react-router-dom";
import { ArrowUpRight, Pencil, Trash2 } from "lucide-react";
import { color } from "@/lib/api";

export const SubjectCard = ({ subject, index, isAdmin, onEdit, onDelete }) => {
  const c = color(subject.color);
  return (
    <div data-testid={`subject-card-${subject.id}`} className="rise group relative" style={{ animationDelay: `${index * 60}ms` }}>
      <Link to={`/materia/${subject.id}`} data-testid={`link-subject-${subject.id}`}
        className="block h-full rounded-2xl bg-white border border-slate-900/10 p-6 transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[6px_6px_0_0_rgba(15,23,42,0.9)]">
        <div className="flex items-start justify-between">
          <span className="font-display font-extrabold text-2xl w-14 h-14 rounded-xl grid place-items-center" style={{ background: c.soft, color: c.ink }}>
            {subject.name.slice(0, 2)}
          </span>
          <ArrowUpRight className="text-slate-400 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-900" />
        </div>
        <h3 className="font-display font-bold text-2xl mt-8 tracking-tight">{subject.name}</h3>
        <p className="text-slate-600 text-sm mt-1 min-h-[1.25rem]">{subject.description}</p>
        <div className="mt-6 flex items-center gap-2">
          <span className="h-1.5 w-8 rounded-full" style={{ background: c.main }} />
          <span className="font-mono text-xs text-slate-600" data-testid={`subject-count-${subject.id}`}>
            {subject.dashboard_count} {subject.dashboard_count === 1 ? "dashboard" : "dashboard"}
          </span>
        </div>
      </Link>
      {isAdmin && (
        <div className="absolute bottom-5 right-5 flex gap-1">
          <button data-testid={`btn-edit-subject-${subject.id}`} onClick={() => onEdit(subject)} aria-label="Modifica"
            className="w-8 h-8 grid place-items-center rounded-full hover:bg-slate-100 transition-colors"><Pencil size={15} /></button>
          <button data-testid={`btn-delete-subject-${subject.id}`} onClick={() => onDelete(subject)} aria-label="Elimina"
            className="w-8 h-8 grid place-items-center rounded-full hover:bg-rose-50 text-rose-600 transition-colors"><Trash2 size={15} /></button>
        </div>
      )}
    </div>
  );
};
