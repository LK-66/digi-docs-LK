import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, DownloadCloud, CheckCircle2, AlertTriangle } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";

// Pagina riservata al docente: copia classi, materie, dashboard (con i dati salvati) e materiali
// dal vecchio sito Emergent a questo sito. Raggiungibile da /docente/importa.
export default function ImportPage() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [url, setUrl] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [log, setLog] = useState([]);
  const [done, setDone] = useState(false);

  useEffect(() => { if (user === false) nav("/docente"); }, [user, nav]);

  const check = async (e) => {
    e.preventDefault();
    setBusy(true); setError(""); setPlan(null);
    try { setPlan((await api.post("/import/plan", { url, email, password })).data); }
    catch (err) { setError(errMsg(err)); }
    finally { setBusy(false); }
  };

  const run = async () => {
    setBusy(true); setError(""); setLog([]);
    const add = (line) => setLog((l) => [...l, line]);
    try {
      await api.post("/import/step", { import_id: plan.import_id, type: "start" });
      add({ ok: true, text: `${plan.counts.classes} classi e ${plan.counts.subjects} materie copiate` });
      for (const it of plan.items) {
        try {
          await api.post("/import/step", { import_id: plan.import_id, type: it.type, id: it.id });
          add({ ok: true, text: `${it.type === "dashboard" ? "Dashboard" : "Materiale"}: ${it.title}` });
        } catch (err) {
          add({ ok: false, text: `${it.title}: ${errMsg(err)}` });
        }
      }
      await api.post("/import/step", { import_id: plan.import_id, type: "finish" });
      setDone(true);
    } catch (err) { setError(errMsg(err)); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen paper-grid">
      <SiteHeader />
      <main className="max-w-2xl mx-auto px-5 sm:px-8 py-12 space-y-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 hover:text-slate-900"><ArrowLeft size={16} /> Torna alle materie</Link>
        <h1 className="font-display font-extrabold text-4xl tracking-tight">Importa dal vecchio sito</h1>
        <p className="text-slate-600">
          Copia qui tutto il contenuto del sito creato con Emergent: classi, materie, dashboard con i loro dati e materiali.
          <b> Il contenuto attuale di questo sito viene sostituito.</b>
        </p>
        <form onSubmit={check} className="rounded-2xl bg-white border border-slate-900/10 p-6 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="oldurl">Indirizzo del vecchio sito</Label>
            <Input id="oldurl" type="url" required placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="oldemail">Email docente (vecchio sito)</Label>
              <Input id="oldemail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="oldpw">Password (vecchio sito)</Label>
              <Input id="oldpw" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
          </div>
          {error && <p className="text-sm text-rose-600">{error}</p>}
          <Button type="submit" disabled={busy} variant="outline" className="rounded-full">{busy && !plan ? "Controllo…" : "Controlla"}</Button>
        </form>

        {plan && (
          <div className="rounded-2xl bg-white border border-slate-900/10 p-6 space-y-4">
            <p>
              Trovati: <b>{plan.counts.classes}</b> classi, <b>{plan.counts.subjects}</b> materie,
              <b> {plan.counts.dashboards}</b> dashboard e <b>{plan.counts.materials}</b> materiali.
            </p>
            {!done && (
              <Button onClick={run} disabled={busy} className="rounded-full"><DownloadCloud size={16} /> {busy ? "Importo…" : "Importa tutto"}</Button>
            )}
            {log.length > 0 && (
              <ul className="space-y-1 text-sm max-h-80 overflow-y-auto">
                {log.map((l, i) => (
                  <li key={i} className="flex items-start gap-2">
                    {l.ok ? <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" /> : <AlertTriangle size={16} className="text-rose-600 shrink-0 mt-0.5" />}
                    <span>{l.text}</span>
                  </li>
                ))}
              </ul>
            )}
            {done && <p className="font-bold text-emerald-700">Importazione completata. <Link to="/" className="underline">Vai alle materie</Link></p>}
          </div>
        )}
      </main>
    </div>
  );
}
