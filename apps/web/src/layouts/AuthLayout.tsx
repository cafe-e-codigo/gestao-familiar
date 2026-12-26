import { Suspense } from "react";
import { Outlet } from "react-router-dom";
import { ToastLive } from "@/components/ui/ToastLive";

/**
 * SPEC-UI §2.5 — moldura de /login: cartão central com `paper-grid`,
 * marca no topo, página em `<Outlet />`.
 */
export function AuthLayout() {
  return (
    <div className="paper-grid flex min-h-screen flex-col bg-background">
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>

      <header className="px-6 py-8">
        <p className="font-display text-2xl leading-tight">Orçamento Familiar</p>
        <p className="mt-1 inline-block rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[.18em] text-zinc-700">
          Caderno · MVP
        </p>
      </header>

      <main id="conteudo" className="flex flex-1 items-center justify-center px-4 pb-20" tabIndex={-1}>
        <div className="w-full max-w-md">
          <Suspense
            fallback={
              <div className="nb-panel space-y-3 bg-white p-6 sm:p-8" role="status" aria-live="polite">
                <span className="sr-only">Carregando…</span>
                <div aria-hidden="true" className="skeleton h-6 w-44" />
                <div aria-hidden="true" className="skeleton h-40 w-full" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </div>
      </main>

      <ToastLive />
    </div>
  );
}
