import { useEffect, useState, useCallback } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, UploadCloud, Copy } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, color } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { SiteHeader } from "@/components/SiteHeader";
import { DashboardCard } from "@/components/DashboardCard";
import { UploadDialog } from "@/components/UploadDialog";
import { DuplicateDialog } from "@/components/DuplicateDialog";
import { EditDashboardDialog } from "@/components/EditDashboardDialog";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ReplaceHtmlDialog } from "@/components/ReplaceHtmlDialog";
import { MaterialsSection } from "@/components/materials/MaterialsSection";

export default function SubjectPage() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const [subject, setSubject] = useState(null);
  const [dashes, setDashes] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [all, setAll] = useState([]);
  const [upload, setUpload] = useState(false);
  const [dup, setDup] = useState({ open: false, source: null });
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [replace, setReplace] = useState(null);
  const [className, setClassName] = useState("");
  const [materials, setMaterials] = useState(null);
  const [dashFilter, setDashFilter] = useState("");
  const [params] = useSearchParams();
  const showAttachments = (d) => {
    setDashFilter(d.id);
    document.getElementById("materiali")?.scrollIntoView({ behavior: "smooth" });
  };
  const attachCount = (did) => (materials || []).filter((m) => m.dashboard_id === did).length;

  useEffect(() => {
    if (!subject?.class_id) return;
    api.get("/classes").then((r) => setClassName(r.data.find((c) => c.id === subject.class_id)?.name || ""));
  }, [subject?.class_id]);

  const load = useCallback(() => {
    api.get(`/subjects/${id}`).then((r) => setSubject(r.data)).catch(() => setSubject(false));
    api.get(`/subjects/${id}/dashboards`).then((r) => setDashes(r.data));
    api.get(`/subjects/${id}/materials`).then((r) => setMaterials(r.data));
  }, [id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!isAdmin) return;
    Promise.all([api.get("/subjects"), api.get("/classes")]).then(([s, c]) => {
      const cls = Object.fromEntries(c.data.map((x) => [x.id, x]));
      const sorted = [...s.data].sort((a, b) => (cls[a.class_id]?.order ?? 0) - (cls[b.class_id]?.order ?? 0));
      setSubjects(sorted.map((x) => ({ ...x, label: `${x.name} · ${cls[x.class_id]?.name || ""}` })));
    });
    api.get("/dashboards").then((r) => setAll(r.data));
  }, [isAdmin, dashes]);

  const remove = async () => {
    try { await api.delete(`/dashboards/${del.id}`); toast.success("Dashboard eliminata"); load(); }
    catch (e) { toast.error(errMsg(e)); }
    setDel(null);
  };

  if (subject === false) return <div className="min-h-screen"><SiteHeader /><p className="p-10" data-testid="subject-not-found">Materia non trovata. <Link className="underline" to="/">Torna alle materie</Link></p></div>;
  const c = color(subject?.color);

  return (
    <div className="min-h-screen paper-grid">
      <SiteHeader />
      <section style={{ background: c.soft }} className="border-b border-slate-900/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 pt-8 pb-12">
          <Link to={subject?.class_id ? `/?classe=${subject.class_id}` : "/"} data-testid="btn-back-home" className="inline-flex items-center gap-1.5 text-sm font-bold hover:gap-2.5 transition-[gap]" style={{ color: c.ink }}>
            <ArrowLeft size={16} /> {className ? (className === "Strumenti" ? "Tutti gli strumenti" : `Materie di ${className}`) : "Tutte le materie"}
          </Link>
          <div className="mt-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="rise">
              {className && <p data-testid="subject-class-label" className="font-mono text-xs uppercase tracking-[0.2em] mb-2" style={{ color: c.ink }}>{className}</p>}
              <h1 data-testid="subject-title" className="font-display font-extrabold tracking-tight text-4xl sm:text-5xl lg:text-6xl" style={{ color: c.ink }}>
                {subject?.name || "…"}
              </h1>
              <p className="mt-3 text-slate-700 text-base md:text-lg">{subject?.description}</p>
            </div>
            {isAdmin && (
              <div className="flex flex-wrap gap-2">
                <button data-testid="btn-duplicate-generator" onClick={() => setDup({ open: true, source: null })}
                  className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-900/15 px-5 py-2.5 text-sm font-bold transition-transform hover:-translate-y-0.5">
                  <Copy size={16} /> Da modello
                </button>
                <button data-testid="btn-upload-dashboard" onClick={() => setUpload(true)}
                  className="inline-flex items-center gap-2 rounded-full bg-slate-900 text-white px-5 py-2.5 text-sm font-bold transition-transform hover:-translate-y-0.5">
                  <UploadCloud size={16} /> Carica HTML
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      <main className="max-w-7xl mx-auto px-5 sm:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" data-testid="dashboards-grid">
          {dashes === null && [0, 1, 2].map((i) => <div key={i} className="h-56 rounded-2xl bg-white/60 animate-pulse" />)}
          {dashes?.map((d, i) => (
            <DashboardCard key={d.id} dash={d} index={i} accent={c.main} isAdmin={isAdmin} attachments={attachCount(d.id)} onShowAttachments={showAttachments}
              onEdit={setEdit} onDelete={setDel} onReplace={setReplace} onDuplicate={(source) => setDup({ open: true, source })} />
          ))}
        </div>
        {dashes?.length === 0 && (
          <div data-testid="dashboards-empty" className="rounded-2xl border-2 border-dashed border-slate-300 p-12 text-center text-slate-600">
            Nessuna dashboard in questa materia{isAdmin ? ": caricane una o creala da un modello." : " per ora."}
          </div>
        )}
        <MaterialsSection subjectId={id} materials={materials} dashes={dashes} subjects={subjects} isAdmin={isAdmin}
          dashFilter={dashFilter} setDashFilter={setDashFilter} openId={params.get("materiale")} onChanged={load} />
      </main>

      {isAdmin && (
        <>
          <UploadDialog open={upload} onOpenChange={setUpload} subjectId={id} onSaved={load} />
          <DuplicateDialog open={dup.open} onOpenChange={(open) => setDup((d) => ({ ...d, open }))} source={dup.source}
            subjects={subjects} allDashboards={all} defaultSubjectId={id} onSaved={load} />
          <ReplaceHtmlDialog open={!!replace} onOpenChange={(o) => !o && setReplace(null)} dash={replace} onSaved={load} />
          <EditDashboardDialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)} dash={edit} subjects={subjects} onSaved={load} />
          <ConfirmDialog open={!!del} onOpenChange={(o) => !o && setDel(null)} onConfirm={remove}
            title={`Eliminare «${del?.title}»?`} description="La dashboard non sarà più visibile agli studenti." />
        </>
      )}
    </div>
  );
}
