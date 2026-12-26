import { Suspense, useEffect, useRef } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { icones } from "@/app/icons";
import { useDate } from "@/composables/useDate";
import { useAssistenteStore } from "@/stores/assistente";
import { useCalculadoraStore } from "@/stores/calculadora";
import { useSessaoStore } from "@/stores/session";
import { AssistenteDrawer } from "@/components/domain/AssistenteDrawer";
import { CalculadoraFlutuante } from "@/components/domain/CalculadoraFlutuante";
import { ToastLive } from "@/components/ui/ToastLive";
import { Button } from "@/components/ui/button";

function tituloDaRota(pathname: string): string {
  if (pathname === "/visao-geral") return "Visão geral";
  if (pathname === "/lancamentos") return "Lançamentos";
  if (pathname === "/contas") return "Contas";
  if (/^\/contas\/[^/]+\/extrato$/.test(pathname)) return "Extrato da conta";
  if (pathname === "/cartoes") return "Cartões";
  if (pathname === "/investimentos") return "Investimentos";
  if (pathname === "/categorias") return "Categorias";
  return "Página não encontrada";
}

const itens = [
  { caminho: "/visao-geral", rotulo: "Visão geral", icone: icones.visaoGeral },
  { caminho: "/lancamentos", rotulo: "Lançamentos", icone: icones.lancamentos },
  { caminho: "/contas", rotulo: "Contas", icone: icones.contas },
  { caminho: "/cartoes", rotulo: "Cartões", icone: icones.cartao },
  { caminho: "/investimentos", rotulo: "Investimentos", icone: icones.investimentos },
  { caminho: "/categorias", rotulo: "Categorias", icone: icones.categorias },
] as const;

/**
 * SPEC-UI §2 — moldura P0: sidebar fixa, header sticky, menu P0, context bar,
 * skip-link, bottom-nav, drawer em <dialog> nativo e banner de sessão expirada.
 */
export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const sessao = useSessaoStore();
  const calc = useCalculadoraStore();
  const assistente = useAssistenteStore();
  const { dataPorExtenso } = useDate();
  const menuRef = useRef<HTMLDialogElement | null>(null);
  const tituloRota = tituloDaRota(location.pathname);

  useEffect(() => {
    function atalhosGlobais(e: KeyboardEvent) {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const tag = (document.activeElement?.tagName ?? "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const tecla = e.key.toLowerCase();
      if (tecla === "c") {
        e.preventDefault();
        calc.alternar();
      } else if (tecla === "a") {
        e.preventDefault();
        assistente.alternar();
      }
    }
    window.addEventListener("keydown", atalhosGlobais);
    void assistente.carregarRadar();
    return () => window.removeEventListener("keydown", atalhosGlobais);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function abrirMenu() {
    const elemento = menuRef.current;
    if (!elemento || elemento.open) return;
    elemento.showModal();
  }

  function fecharMenu() {
    const elemento = menuRef.current;
    if (elemento?.open) elemento.close();
  }

  function novoLancamento() {
    void navigate("/lancamentos?novo=1");
  }

  async function sair() {
    fecharMenu();
    await sessao.sair();
    void navigate("/login", { replace: true });
  }

  function entrarNovamente() {
    sessao.dispensarBanner();
    const destino = `${location.pathname}${location.search}` || "/visao-geral";
    void navigate(`/login?redirect=${encodeURIComponent(destino)}`);
  }

  const maisAtivo =
    location.pathname === "/categorias" ||
    location.pathname === "/cartoes" ||
    location.pathname === "/investimentos";

  return (
    <div className="paper-grid min-h-screen overflow-x-clip bg-background lg:pl-64">
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>

      {/* §2.1 — sidebar fixa (lg+) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r-2 border-zinc-900 bg-white lg:flex">
        <div className="border-b-2 border-dashed border-zinc-900/35 px-6 py-5">
          <p className="font-display text-2xl font-normal leading-tight">Orçamento Familiar</p>
          <p className="mt-1 inline-block rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[.18em] text-zinc-700">
            Caderno · MVP
          </p>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-4" aria-label="Navegação principal">
          {itens.map((item) => {
            const Icone = item.icone;
            return (
              <NavLink
                key={item.caminho}
                to={item.caminho}
                end
                className={({ isActive }) =>
                  `link-nav flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${isActive ? "link-nav-active" : ""}`
                }
              >
                <Icone className="nav-icone h-5 w-5" aria-hidden="true" />
                {item.rotulo}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t-2 border-dashed border-zinc-900/35 p-4">
          <p className="truncate text-xs font-bold">{sessao.nomeUsuario}</p>
          <button
            type="button"
            className="mt-2 inline-flex items-center gap-2 rounded-xl px-2 py-2 text-xs font-bold text-zinc-700 transition hover:bg-zinc-100"
            onClick={() => void sair()}
          >
            <icones.sair className="h-4 w-4" aria-hidden="true" />
            Sair
          </button>
        </div>
      </aside>

      {/* §2.2 — header sticky */}
      <header className="sticky top-0 z-30 border-b-2 border-zinc-900 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="truncate font-display text-lg leading-tight sm:text-xl">
              Olá, {sessao.nomeUsuario}.
            </p>
            <p className="truncate text-xs text-zinc-600">{dataPorExtenso()}</p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              className={`relative inline-flex items-center gap-1.5 rounded-xl border-2 border-zinc-900 px-3 py-2 text-xs font-bold text-zinc-900 shadow-[2px_2px_0_0_#18181b] transition hover:bg-[#f2ede1] ${
                assistente.aberta ? "bg-[#fde68a]" : "bg-white"
              }`}
              aria-label="Abrir assistente (Alt+A)"
              aria-pressed={assistente.aberta}
              title="Assistente (Alt+A)"
              onClick={() => assistente.alternar()}
            >
              <icones.assistente className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">Assistente</span>
              {assistente.totalPendenciasRadar > 0 && (
                <span className="inline-flex min-w-[18px] items-center justify-center rounded-full border border-zinc-900 bg-amber-300 px-1 text-[10px] font-bold leading-4 text-zinc-950">
                  {assistente.totalPendenciasRadar}
                </span>
              )}
            </button>

            <button
              type="button"
              className={`inline-flex items-center gap-1.5 rounded-xl border-2 border-zinc-900 px-3 py-2 text-xs font-bold text-zinc-900 shadow-[2px_2px_0_0_#18181b] transition hover:bg-[#f2ede1] ${
                calc.aberta ? "bg-[#fde68a]" : "bg-white"
              }`}
              aria-label="Abrir calculadora (Alt+C)"
              aria-pressed={calc.aberta}
              title="Calculadora (Alt+C)"
              onClick={() => calc.alternar()}
            >
              <icones.calculadora className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">Calculadora</span>
            </button>

            <Button
              variante="dark"
              aria-label="Novo lançamento"
              className="shrink-0"
              onClick={novoLancamento}
            >
              <icones.adicionar className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Novo lançamento</span>
            </Button>
          </div>
        </div>
      </header>

      <main
        id="conteudo"
        className="mx-auto max-w-6xl px-4 pb-28 pt-5 sm:px-6 sm:pt-6 lg:pb-14"
        tabIndex={-1}
      >
        {/* INV-UI-1.4 — 401 com form aberto: banner, sem redirect */}
        {sessao.bannerExpirado && (
          <div
            className="nb-panel mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-100 px-4 py-3"
            role="status"
          >
            <p className="text-sm font-bold text-amber-950">
              Sua sessão expirou. Entre novamente para continuar.
            </p>
            <div className="flex gap-2">
              <Button variante="light" onClick={entrarNovamente}>
                Entrar novamente
              </Button>
              <Button variante="light" onClick={() => sessao.dispensarBanner()}>
                Dispensar
              </Button>
            </div>
          </div>
        )}

        {/* §2.4 — context bar */}
        <p className="text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">
          Caderno <span aria-hidden="true">›</span>{" "}
          <span className="sr-only">página atual:</span> {tituloRota}
        </p>
        <div className="inline-block max-w-full">
          <h1 className="mt-1 font-display text-[clamp(2rem,4.5vw,2.65rem)] leading-[1.08]">
            {tituloRota}
          </h1>
          <svg
            className="sketch-wobble mt-1 h-2 w-full text-emerald-600/80"
            viewBox="0 0 180 8"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M2 5 Q 45 1, 90 4 T 178 4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
        </div>

        <div className="mt-5 sm:mt-6">
          <Suspense
            fallback={
              <div className="space-y-3" role="status" aria-live="polite">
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

      {/* §8-6 — bottom-nav: 4 slots, alvo ≥ 44px, ícone 24px, rótulo ≥ 11px */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t-2 border-zinc-950 bg-white lg:hidden"
        aria-label="Navegação"
      >
        {itens.slice(0, 3).map((item) => {
          const Icone = item.icone;
          return (
            <NavLink
              key={item.caminho}
              to={item.caminho}
              end
              className={({ isActive }) =>
                `link-bottom flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-bold ${
                  isActive ? "link-bottom-active" : ""
                }`
              }
            >
              <Icone className="nav-icone h-6 w-6" aria-hidden="true" />
              {item.rotulo}
            </NavLink>
          );
        })}
        <button
          type="button"
          className={`link-bottom flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-bold ${
            maisAtivo ? "bottom-ativo" : ""
          }`}
          aria-label="Abrir menu com mais páginas"
          onClick={abrirMenu}
        >
          <icones.mais className="nav-icone h-6 w-6" aria-hidden="true" />
          <span aria-hidden="true">Mais</span>
        </button>
      </nav>

      {/* Drawer de navegação (mesmos destinos do P0) */}
      <dialog
        ref={menuRef}
        className="ui-menu"
        aria-label="Menu de páginas"
        onCancel={(evento) => {
          evento.preventDefault();
          fecharMenu();
        }}
        onClick={(evento) => {
          if (evento.target === menuRef.current) fecharMenu();
        }}
        onClose={fecharMenu}
      >
        <div className="flex h-full w-full flex-col border-r-2 border-zinc-950 bg-white">
          <div className="flex items-center justify-between border-b-2 border-zinc-950 px-5 py-4">
            <div>
              <p className="font-display text-base font-bold leading-tight">Orçamento Familiar</p>
              <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">
                Workspace · MVP
              </p>
            </div>
            <button
              type="button"
              className="nb-button rounded-lg bg-white p-2"
              aria-label="Fechar menu"
              onClick={fecharMenu}
            >
              <icones.fechar className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto p-4" aria-label="Navegação">
            {itens.map((item) => {
              const Icone = item.icone;
              return (
                <NavLink
                  key={item.caminho}
                  to={item.caminho}
                  end
                  className={({ isActive }) =>
                    `link-nav flex items-center gap-3 rounded-xl px-3 py-3 text-sm ${
                      isActive ? "link-nav-active" : ""
                    }`
                  }
                  onClick={fecharMenu}
                >
                  <Icone className="nav-icone h-5 w-5" aria-hidden="true" />
                  {item.rotulo}
                </NavLink>
              );
            })}
          </nav>

          <div className="border-t-2 border-dashed border-zinc-900/35 p-4">
            <p className="truncate text-xs font-bold">{sessao.nomeUsuario}</p>
            <button
              type="button"
              className="mt-2 inline-flex items-center gap-2 rounded-xl px-2 py-2 text-xs font-bold text-zinc-700 transition hover:bg-zinc-100"
              onClick={() => void sair()}
            >
              <icones.sair className="h-4 w-4" aria-hidden="true" />
              Sair
            </button>
          </div>
        </div>
      </dialog>

      <AssistenteDrawer />
      <CalculadoraFlutuante />
      <ToastLive />
    </div>
  );
}
