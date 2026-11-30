import { Wrench } from "lucide-react";

export const ClassTabs = ({ classes, value, onChange }) => (
  <div className="flex flex-wrap gap-2" role="tablist" data-testid="class-tabs">
    {classes.map((c) => {
      const active = c.id === value;
      return (
        <button key={c.id} role="tab" aria-selected={active} data-testid={c.is_tools ? "class-tab-strumenti" : `class-tab-${c.order + 1}`} onClick={() => onChange(c.id)}
          className={`group flex items-baseline gap-2 rounded-2xl px-5 py-3 border transition-[background-color,color,transform] duration-200 hover:-translate-y-0.5 ${c.is_tools ? "sm:ml-4 border-dashed" : ""} ${active ? "bg-slate-900 text-white border-slate-900" : "bg-white border-slate-900/15 text-slate-900"}`}>
          {c.is_tools ? (
            <span className="font-display font-extrabold text-2xl leading-none inline-flex items-center gap-2">
              <Wrench size={18} className={active ? "text-[#FDE68A]" : "text-slate-500"} /> Strumenti
            </span>
          ) : (
            <>
              <span className="font-display font-extrabold text-2xl leading-none">{c.name.split(" ")[0]}</span>
              <span className={`text-sm ${active ? "text-slate-300" : "text-slate-500"}`}>media</span>
            </>
          )}
          <span className={`ml-1 font-mono text-xs px-1.5 py-0.5 rounded ${active ? "bg-[#FDE68A] text-slate-900" : "bg-slate-100 text-slate-600"}`}>{c.subject_count}</span>
        </button>
      );
    })}
  </div>
);
