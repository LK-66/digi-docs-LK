import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { errMsg } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export default function LoginPage() {
  const { login, isAdmin } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (isAdmin) nav("/"); }, [isAdmin, nav]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError("");
    try { await login(email, password); nav("/"); }
    catch (err) { setError(errMsg(err)); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between bg-slate-900 text-white p-12 paper-grid">
        <span className="font-display font-extrabold text-xl">Aula Digitale</span>
        <div>
          <h2 className="font-display font-extrabold text-5xl leading-tight">Area<br /><span className="text-[#FDE68A]">docente.</span></h2>
          <p className="mt-4 text-slate-300 max-w-sm">Aggiungi materie, carica dashboard HTML e genera nuove schede con l'intelligenza artificiale.</p>
        </div>
        <span className="font-mono text-xs text-slate-500">Gli studenti vedono solo in lettura</span>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5 rise" data-testid="login-form">
          <Link to="/" data-testid="btn-login-back" className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 hover:text-slate-900"><ArrowLeft size={16} /> Torna alle materie</Link>
          <h1 className="font-display font-extrabold text-4xl tracking-tight">Accedi</h1>
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" required data-testid="input-login-email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pw">Password</Label>
            <Input id="pw" type="password" required data-testid="input-login-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {error && <p className="text-sm text-rose-600" data-testid="login-error">{error}</p>}
          <Button type="submit" data-testid="btn-login-submit" disabled={busy} className="w-full rounded-full h-11">{busy ? "Accesso…" : "Entra"}</Button>
        </form>
      </div>
    </div>
  );
}
