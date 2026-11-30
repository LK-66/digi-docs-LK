import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { Plus, X, Paperclip } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { TAGS } from "@/lib/materials";
import { MaterialCard } from "@/components/materials/MaterialCard";
import { MaterialViewer } from "@/components/materials/MaterialViewer";
import { MaterialUploadDialog } from "@/components/materials/MaterialUploadDialog";
import { MaterialEditDialog } from "@/components/materials/MaterialEditDialog";
import { ConfirmDialog } from "@/components/ConfirmDialog";

const Chip = ({ active, onClick, testid, children }) => (
  <button data-testid={testid} onClick={onClick}
    className={`rounded-full px-4 py-1.5 text-sm font-bold border transition-colors ${active ? "bg-slate-900 text-white border-slate-900" : "bg-white border-slate-900/15 hover:bg-slate-50"}`}>
    {children}
  </button>
);

export const MaterialsSection = ({ subjectId, materials, dashes, subjects, isAdmin, dashFilter, setDashFilter, openId, onChanged }) => {
  const [tag, setTag] = useState("");
  const [viewing, setViewing] = useState(null);
  const [upload, setUpload] = useState(false);
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);

  const openedRef = useRef(null);
  useEffect(() => {
    const m = openId && openedRef.current !== openId && materials?.find((x) => x.id === openId);
    if (m) { openedRef.current = openId; setViewing(m); }
  }, [openId, materials]);

  const dashTitle = (id) => dashes?.find((d) => d.id === id)?.title;
  const shown = (materials || []).filter((m) => (!tag || m.tag === tag) && (!dashFilter || m.dashboard_id === dashFilter));
  const remove = async () => {
    try { await api.delete(`/materials/${del.id}`); toast.success("Materiale eliminato"); onChanged(); }
    catch (e) { toast.error(errMsg(e)); }
    setDel(null);
  };

  return (
    <section id="materiali" data-testid="materials-section" className="mt-16 scroll-mt-20">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5">
        <div>
          <h2 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight">Materiali</h2>
          <p className="text-sm text-slate-600 mt-1">Riassunti, mappe ed esercizi in PDF o immagine.</p>
        </div>
        {isAdmin && (
          <button data-testid="btn-upload-materials" onClick={() => setUpload(true)}
            className="self-start inline-flex items-center gap-2 rounded-full bg-slate-900 text-white px-5 py-2.5 text-sm font-bold transition-transform hover:-translate-y-0.5">
            <Plus size={16} /> Carica materiali
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 mb-6" data-testid="material-filters">
        <Chip testid="filter-tag-all" active={!tag} onClick={() => setTag("")}>Tutti</Chip>
        {Object.entries(TAGS).map(([k, t]) => <Chip key={k} testid={`filter-tag-${k}`} active={tag === k} onClick={() => setTag(k)}>{t.label}</Chip>)}
        {dashFilter && (
          <span data-testid="filter-dashboard" className="inline-flex items-center gap-1.5 rounded-full bg-[#FDE68A] pl-3 pr-1 py-1 text-sm font-bold">
            <Paperclip size={13} /> {dashTitle(dashFilter)}
            <button aria-label="Togli filtro" data-testid="btn-clear-dashboard-filter" onClick={() => setDashFilter("")} className="w-6 h-6 grid place-items-center rounded-full hover:bg-black/10"><X size={13} /></button>
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4" data-testid="materials-grid">
        {materials === null && [0, 1, 2, 3].map((i) => <div key={i} className="h-56 rounded-2xl bg-white/60 animate-pulse" />)}
        {shown.map((m, i) => (
          <MaterialCard key={m.id} m={m} index={i} dashTitle={dashTitle(m.dashboard_id)} isAdmin={isAdmin} onOpen={setViewing} onEdit={setEdit} onDelete={setDel} />
        ))}
      </div>
      {materials && !shown.length && (
        <div data-testid="materials-empty" className="rounded-2xl border-2 border-dashed border-slate-300 p-10 text-center text-slate-600">
          {materials.length ? "Nessun materiale con questo filtro." : `Nessun materiale per ora${isAdmin ? ": carica PDF o immagini." : "."}`}
        </div>
      )}
      <MaterialViewer m={viewing} onClose={() => setViewing(null)} />
      {isAdmin && (
        <>
          <MaterialUploadDialog open={upload} onOpenChange={setUpload} subjectId={subjectId} dashes={dashes || []} defaultDashId={dashFilter} onSaved={onChanged} />
          <MaterialEditDialog m={edit} onClose={() => setEdit(null)} dashes={dashes || []} subjects={subjects} onSaved={onChanged} />
          <ConfirmDialog open={!!del} onOpenChange={(o) => !o && setDel(null)} onConfirm={remove}
            title={`Eliminare «${del?.title}»?`} description="Il materiale non sarà più visibile agli studenti." />
        </>
      )}
    </section>
  );
};
