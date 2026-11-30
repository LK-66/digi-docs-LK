import { FileText, Pencil, Trash2, Paperclip } from "lucide-react";
import { TAGS, fileUrl, isImage, fmtSize } from "@/lib/materials";

export const MaterialCard = ({ m, index, dashTitle, isAdmin, onOpen, onEdit, onDelete }) => {
  const tag = TAGS[m.tag] || TAGS.altro;
  return (
    <article data-testid={`material-card-${m.id}`} className="rise group rounded-2xl bg-white border border-slate-900/10 overflow-hidden flex flex-col transition-shadow duration-300 hover:shadow-[0_18px_40px_-20px_rgba(15,23,42,0.35)]"
      style={{ animationDelay: `${index * 40}ms` }}>
      <button data-testid={`btn-open-material-${m.id}`} onClick={() => onOpen(m)} className="relative h-36 bg-slate-100 overflow-hidden text-left">
        {isImage(m) ? (
          <img src={fileUrl(m.id)} alt={m.title} loading="lazy" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <span className="absolute inset-0 grid place-items-center bg-rose-50">
            <span className="flex flex-col items-center gap-1 text-rose-700"><FileText size={38} /><span className="font-mono text-xs font-bold">PDF</span></span>
          </span>
        )}
      </button>
      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-center gap-2">
          <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${tag.cls}`} data-testid={`material-tag-${m.id}`}>{tag.label}</span>
          <span className="font-mono text-[11px] text-slate-500">{fmtSize(m.size)}</span>
        </div>
        <h4 className="font-display font-bold text-base mt-2 leading-snug">{m.title}</h4>
        {m.description && <p className="text-xs text-slate-600 mt-1 line-clamp-2">{m.description}</p>}
        {dashTitle && (
          <p className="mt-2 text-xs text-slate-500 inline-flex items-center gap-1 truncate" data-testid={`material-linked-${m.id}`}><Paperclip size={12} /> {dashTitle}</p>
        )}
        {isAdmin && (
          <div className="mt-auto pt-3 flex justify-end gap-1">
            <button data-testid={`btn-edit-material-${m.id}`} onClick={() => onEdit(m)} aria-label="Modifica"
              className="w-8 h-8 grid place-items-center rounded-full hover:bg-slate-100 transition-colors"><Pencil size={14} /></button>
            <button data-testid={`btn-delete-material-${m.id}`} onClick={() => onDelete(m)} aria-label="Elimina"
              className="w-8 h-8 grid place-items-center rounded-full hover:bg-rose-50 text-rose-600 transition-colors"><Trash2 size={14} /></button>
          </div>
        )}
      </div>
    </article>
  );
};
