import { Link } from "react-router-dom";
import { GraduationCap, LogIn, LogOut, PencilRuler, FlaskConical } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";

export const SiteHeader = () => {
  const { isAdmin, logout } = useAuth();
  return (
    <header className="sticky top-0 z-40 w-full backdrop-blur-md bg-[#F6F4EF]/85 border-b border-slate-900/10">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
        <Link to="/" data-testid="nav-brand-logo" className="flex items-center gap-2.5 group">
          <span className="w-9 h-9 rounded-lg bg-slate-900 text-[#FDE68A] grid place-items-center transition-transform duration-300 group-hover:-rotate-6">
            <GraduationCap size={20} />
          </span>
          <span className="font-display font-extrabold text-lg tracking-tight">Aula Digitale</span>
        </Link>
        <div className="flex items-center gap-3">
          {isAdmin ? (
            <>
              <span data-testid="badge-current-role" className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-3 py-1.5 rounded-full bg-[#FDE68A] text-slate-900">
                <PencilRuler size={13} /> Modalità docente
              </span>
              <Button data-testid="btn-open-lab" asChild size="sm" className="rounded-full">
                <Link to="/docente/laboratorio"><FlaskConical size={15} /> Laboratorio</Link>
              </Button>
              <Button data-testid="btn-teacher-logout" variant="outline" size="sm" className="rounded-full" onClick={logout}>
                <LogOut size={15} /> Esci
              </Button>
            </>
          ) : (
            <Button data-testid="btn-teacher-login" asChild variant="outline" size="sm" className="rounded-full">
              <Link to="/docente"><LogIn size={15} /> Area docente</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
};
