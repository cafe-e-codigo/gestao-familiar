import { lazy, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { decidirNaTransicao, type CacheGuarda } from "@/app/guardaRotas";
import { catalogos } from "@/stores/catalogos";
import { useInvalidacaoStore } from "@/stores/invalidacao";
import { registrarTratamento401, useSessaoStore } from "@/stores/session";
import { AuthLayout } from "@/layouts/AuthLayout";
import { AppShell } from "@/layouts/AppShell";

const Login = lazy(() => import("@/pages/Login").then((modulo) => ({ default: modulo.Login })));
const VisaoGeral = lazy(() =>
  import("@/pages/VisaoGeral").then((modulo) => ({ default: modulo.VisaoGeral })),
);
const Lancamentos = lazy(() =>
  import("@/pages/Lancamentos").then((modulo) => ({ default: modulo.Lancamentos })),
);
const Contas = lazy(() => import("@/pages/Contas").then((modulo) => ({ default: modulo.Contas })));
const ExtratoConta = lazy(() =>
  import("@/pages/ExtratoConta").then((modulo) => ({ default: modulo.ExtratoConta })),
);
const Cartoes = lazy(() =>
  import("@/pages/Cartoes").then((modulo) => ({ default: modulo.Cartoes })),
);
const Investimentos = lazy(() =>
  import("@/pages/Investimentos").then((modulo) => ({ default: modulo.Investimentos })),
);
const Categorias = lazy(() =>
  import("@/pages/Categorias").then((modulo) => ({ default: modulo.Categorias })),
);
const NotFound = lazy(() =>
  import("@/pages/NotFound").then((modulo) => ({ default: modulo.NotFound })),
);

/**
 * Raiz da SPA: boot de sessão, guarda de rotas (só em transição de rota),
 * tratamento único de 401, reset de scroll e re-consulta dos catálogos a
 * cada invalidação (INV-UI-1).
 */
export function App() {
  const sessao = useSessaoStore();
  const { token } = useInvalidacaoStore();
  const location = useLocation();
  const navigate = useNavigate();
  const [cacheGuarda, setCacheGuarda] = useState<CacheGuarda | null>(null);
  const { pathname, search } = location;

  useEffect(() => {
    if (sessao.status === "desconhecido") {
      void sessao.iniciar();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const cancelar = registrarTratamento401(
      (destino) => {
        const search = new URLSearchParams(destino.query).toString();
        void navigate(`${destino.path}${search ? `?${search}` : ""}`);
      },
      () => ({
        path: pathname,
        fullPath: `${pathname}${search}`,
      }),
    );
    return cancelar;
  }, [navigate, pathname, search]);

  useEffect(() => {
    if (token > 0 && sessao.autenticado) void catalogos.carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, sessao.autenticado]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.key]);

  if (sessao.inicializando) {
    return (
      <div className="paper-grid flex min-h-screen items-center justify-center bg-background">
        <div className="w-full max-w-md space-y-3 px-6">
          <span className="sr-only" role="status">
            Carregando…
          </span>
          <div aria-hidden="true" className="skeleton h-6 w-44" />
          <div aria-hidden="true" className="skeleton h-40 w-full" />
        </div>
      </div>
    );
  }

  const decisao = decidirNaTransicao(cacheGuarda, {
    chave: location.key,
    rota: { pathname: location.pathname, search: location.search },
    sessao: { status: sessao.status, inicializando: sessao.inicializando },
  });
  if (decisao.cache !== cacheGuarda) {
    setCacheGuarda(decisao.cache);
  }

  if (decisao.destino) {
    return <Navigate to={decisao.destino} replace />;
  }

  return (
    <>
      {/* Filtro SVG global com seed fixo para ornamentos Hand-Drawn Sketch */}
      <svg width="0" height="0" className="sr-only" aria-hidden="true" focusable="false">
        <filter id="sketch-wobble">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.025"
            numOctaves="2"
            seed="7"
            result="n"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="n"
            scale="2.2"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </svg>

      <Routes>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<Login />} />
        </Route>
        <Route element={<AppShell />}>
          <Route path="/" element={<Navigate to="/visao-geral" replace />} />
          <Route path="/visao-geral" element={<VisaoGeral />} />
          <Route path="/lancamentos" element={<Lancamentos />} />
          <Route path="/contas" element={<Contas />} />
          <Route path="/contas/:id/extrato" element={<ExtratoConta />} />
          <Route path="/cartoes" element={<Cartoes />} />
          <Route path="/investimentos" element={<Investimentos />} />
          <Route path="/categorias" element={<Categorias />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </>
  );
}
