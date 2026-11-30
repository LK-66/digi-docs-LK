import { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, Sparkles, BookOpenCheck } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { SiteHeader } from "@/components/SiteHeader";
import { SubjectCard } from "@/components/SubjectCard";
import { SubjectDialog } from "@/components/SubjectDialog";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ClassTabs } from "@/components/ClassTabs";
import { DashboardSearch } from "@/components/DashboardSearch";

export default function HomePage() {
  const { isAdmin } = useAuth();
  const [subjects, setSubjects] = useState(null);
  const [dlg, setDlg] = useState({ open: false, subject: null });
  const [toDelete, setToDelete] = useState(null);
  const [classes, setClasses] = useState([]);
  const [params, setParams] = useSearchParams();
  const classId = params.get("classe") || classes[0]?.id;
  const current = classes.find((c) => c.id === classId);

  const loadClasses = useCallback(() => api.get("/classes").then((r) => setClasses(r.data)), []);
  const load = useCallback(() => {
    if (!classId) return;
    loadClasses();
    api.get("/subjects", { params: { class_id: classId } }).then((r) => setSubjects(r.data));
  }, [classId, loadClasses]);
  useEffect(() => { loadClasses(); }, [loadClasses]);
  useEffect(() => { setSubjects(null); load(); }, [load]);

  const remove = async () => {
    try {
      await api.delete(`/subjects/${toDelete.id}`);
      toast.success("Materia eliminata");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
    setToDelete(null);
  };

  const total = (subjects || []).reduce((a, s) => a + s.dashboard_count, 0);

  return (
    <div className="min-h-screen paper-grid">
      <SiteHeader />
      <main className="max-w-7xl mx-auto px-5 sm:px-8 pb-24">
        <section className="pt-14 sm:pt-20 pb-12 grid lg:grid-cols-[1.4fr_1fr] gap-10 items-end">
          <div className="rise">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-slate-500">Scuola media · materiali di studio</p>
            <h1 className="font-display font-extrabold tracking-tight text-4xl sm:text-5xl lg:text-6xl mt-4 leading-[1.02]">
              Le tue dashboard,<br />
              <span className="relative inline-block">
                <span className="relative z-10">ordinate per materia.</span>
                <span className="absolute left-0 right-0 bottom-1 h-4 bg-[#FDE68A] -z-0 -rotate-1" />
              </span>
            </h1>
            <p className="mt-6 text-base sm:text-lg text-slate-600 max-w-xl">
              Scegli una materia e apri la dashboard per esercitarti: verbi, vocaboli, schede di lettura, quiz e flashcard.
            </p>
          </div>
          <div className="rise grid grid-cols-2 gap-3" style={{ animationDelay: "120ms" }}>
            <div className="rounded-2xl bg-slate-900 text-white p-5">
              <BookOpenCheck className="text-[#FDE68A]" />
              <div className="font-display font-extrabold text-4xl mt-4" data-testid="stat-subjects">{subjects ? subjects.length : "–"}</div>
              <div className="text-sm text-slate-300">{current?.is_tools ? "materie negli strumenti" : `materie in ${current?.name || "…"}`}</div>
            </div>
            <div className="rounded-2xl bg-white border border-slate-900/10 p-5">
              <Sparkles className="text-violet-600" />
              <div className="font-display font-extrabold text-4xl mt-4" data-testid="stat-dashboards">{subjects ? total : "–"}</div>
              <div className="text-sm text-slate-600">dashboard</div>
            </div>
          </div>
        </section>

        <div className="rise mb-10 max-w-3xl" style={{ animationDelay: "180ms" }}>
          <DashboardSearch classes={classes} />
        </div>

        <div className="mb-8">
          <h2 className="font-display font-bold text-base md:text-lg uppercase tracking-wider mb-4">Classe o strumenti</h2>
          <ClassTabs classes={classes} value={classId} onChange={(id) => setParams({ classe: id })} />
        </div>

        <div className="flex items-center justify-between mb-6">
          <h2 className="font-display font-bold text-base md:text-lg uppercase tracking-wider" data-testid="subjects-heading">
            {current?.is_tools ? "Strumenti per tutte le classi" : `Materie · ${current?.name || ""}`}
          </h2>
          {isAdmin && (
            <button data-testid="btn-add-subject" onClick={() => setDlg({ open: true, subject: null })}
              className="inline-flex items-center gap-2 rounded-full bg-slate-900 text-white px-5 py-2.5 text-sm font-bold transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0">
              <Plus size={16} /> Aggiungi materia
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5" data-testid="subjects-grid">
          {subjects === null && [0, 1, 2].map((i) => <div key={i} className="h-60 rounded-2xl bg-white/60 animate-pulse" />)}
          {subjects?.map((s, i) => (
            <SubjectCard key={s.id} subject={s} index={i} isAdmin={isAdmin}
              onEdit={(subject) => setDlg({ open: true, subject })} onDelete={setToDelete} />
          ))}
          {subjects?.length === 0 && <p className="text-slate-500" data-testid="subjects-empty">Nessuna materia in questa classe{isAdmin ? ": aggiungine una." : "."}</p>}
        </div>
      </main>

      <SubjectDialog classes={classes} defaultClassId={classId} open={dlg.open} subject={dlg.subject} onOpenChange={(open) => setDlg((d) => ({ ...d, open }))} onSaved={load} />
      <ConfirmDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)} onConfirm={remove}
        title={`Eliminare «${toDelete?.name}»?`} description="Puoi eliminare solo materie senza dashboard." />
    </div>
  );
}
