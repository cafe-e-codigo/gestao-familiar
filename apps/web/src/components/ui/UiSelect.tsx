import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { icones } from "@/app/icons";

export interface OpcaoSelect {
  valor: string | number;
  rotulo: string;
  descricao?: string;
  disabled?: boolean;
}

interface Props {
  value: string | number | null;
  onChange: (valor: string | number) => void;
  opcoes: OpcaoSelect[];
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  erro?: string;
  erroId?: string;
  searchable?: boolean;
  compacto?: boolean;
  ariaLabel?: string;
}

export function UiSelect({
  value,
  onChange,
  opcoes,
  id,
  placeholder = "Selecione…",
  disabled = false,
  erro,
  erroId,
  searchable = false,
  compacto = false,
  ariaLabel,
}: Props) {
  const listboxId = `ui-select-list-${useId()}`;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const buscaRef = useRef<HTMLInputElement | null>(null);

  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [indiceAtivo, setIndiceAtivo] = useState(-1);
  const [destinoTeleport, setDestinoTeleport] = useState<Element | null>(null);
  const [estiloPopover, setEstiloPopover] = useState<CSSProperties>({});

  const mostrarBusca = searchable || opcoes.length > 7;

  const opcoesFiltradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return opcoes;
    return opcoes.filter(
      (o) =>
        o.rotulo.toLowerCase().includes(termo) ||
        (o.descricao?.toLowerCase().includes(termo) ?? false),
    );
  }, [opcoes, busca]);

  const opcaoSelecionada = useMemo(
    () => opcoes.find((o) => o.valor === value) ?? null,
    [opcoes, value],
  );

  const atualizarPosicao = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const espacoAbaixo = window.innerHeight - rect.bottom;
    const alturaEstimada =
      popoverRef.current?.offsetHeight ||
      Math.min(280, Math.max(120, opcoesFiltradas.length * 40 + 48));
    const abrirAcima = espacoAbaixo < alturaEstimada && rect.top > espacoAbaixo;

    const largura = Math.min(Math.max(rect.width, 180), window.innerWidth - 24);
    const left = Math.min(Math.max(12, rect.left), window.innerWidth - largura - 12);
    setEstiloPopover({
      position: "fixed",
      left: `${left}px`,
      width: `${largura}px`,
      maxWidth: "calc(100vw - 24px)",
      zIndex: 70,
      ...(abrirAcima
        ? { bottom: `${window.innerHeight - rect.top + 6}px` }
        : { top: `${rect.bottom + 6}px` }),
    });
  }, [opcoesFiltradas.length]);

  function abrir() {
    if (disabled || aberto) return;
    setDestinoTeleport(triggerRef.current?.closest("dialog") ?? document.body);
    setBusca("");
    atualizarPosicao();
    setAberto(true);
    const idxAtual = opcoes.findIndex((o) => o.valor === value && !o.disabled);
    setIndiceAtivo(idxAtual >= 0 ? idxAtual : opcoes.findIndex((o) => !o.disabled));
  }

  function fechar(devolverFoco = false) {
    if (!aberto) return;
    setAberto(false);
    setBusca("");
    if (devolverFoco) triggerRef.current?.focus();
  }

  function alternar() {
    if (aberto) fechar(true);
    else abrir();
  }

  function selecionar(opcao: OpcaoSelect) {
    if (opcao.disabled) return;
    onChange(opcao.valor);
    fechar(true);
  }

  function moverAtivo(delta: number) {
    const lista = opcoesFiltradas;
    if (lista.length === 0) return;
    let proximo = indiceAtivo;
    for (let i = 0; i < lista.length; i += 1) {
      proximo = (proximo + delta + lista.length) % lista.length;
      if (!lista[proximo]?.disabled) {
        setIndiceAtivo(proximo);
        return;
      }
    }
  }

  function aoTeclar(evento: KeyboardEvent) {
    if (disabled) return;
    if (evento.key === "Escape") {
      if (aberto) {
        evento.preventDefault();
        evento.stopPropagation();
        fechar(true);
      }
      return;
    }
    if (!aberto) {
      if (
        evento.key === "ArrowDown" ||
        evento.key === "ArrowUp" ||
        evento.key === "Enter" ||
        evento.key === " "
      ) {
        evento.preventDefault();
        abrir();
      }
      return;
    }
    if (evento.key === "ArrowDown") {
      evento.preventDefault();
      moverAtivo(1);
    } else if (evento.key === "ArrowUp") {
      evento.preventDefault();
      moverAtivo(-1);
    } else if (evento.key === "Enter") {
      evento.preventDefault();
      const alvo = opcoesFiltradas[indiceAtivo];
      if (alvo) selecionar(alvo);
    }
  }

  useEffect(() => {
    if (!aberto) return;
    const aoClicarFora = (evento: MouseEvent) => {
      const alvo = evento.target as Node | null;
      if (!alvo) return;
      if (triggerRef.current?.contains(alvo) || popoverRef.current?.contains(alvo)) return;
      fechar(false);
    };
    document.addEventListener("mousedown", aoClicarFora, true);
    window.addEventListener("resize", atualizarPosicao);
    window.addEventListener("scroll", atualizarPosicao, true);
    requestAnimationFrame(() => {
      atualizarPosicao();
      if (mostrarBusca) buscaRef.current?.focus();
    });
    return () => {
      document.removeEventListener("mousedown", aoClicarFora, true);
      window.removeEventListener("resize", atualizarPosicao);
      window.removeEventListener("scroll", atualizarPosicao, true);
    };
  }, [aberto, atualizarPosicao, mostrarBusca]);

  useEffect(() => {
    if (aberto) {
      setIndiceAtivo(opcoesFiltradas.findIndex((o) => !o.disabled));
      requestAnimationFrame(atualizarPosicao);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca]);

  const SetaAbrirLista = icones.abrirLista;

  return (
    <div className="relative">
      <button
        id={id}
        ref={triggerRef}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={aberto}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-invalid={erro ? "true" : undefined}
        aria-describedby={erro && erroId ? erroId : undefined}
        className={`sketch-input flex w-full items-center justify-between gap-2 text-left text-zinc-950 focus:outline-none ${
          compacto ? "min-h-11 px-2.5 py-1.5 text-xs sm:min-h-0" : "px-3 py-2.5 text-sm"
        } ${erro ? "sketch-input-erro" : ""} ${disabled ? "sketch-input-disabled" : ""}`}
        onClick={alternar}
        onKeyDown={aoTeclar}
      >
        <span
          className={`min-w-0 flex-1 truncate ${opcaoSelecionada ? "font-medium" : "text-zinc-500"}`}
        >
          {opcaoSelecionada?.rotulo ?? placeholder}
        </span>
        <SetaAbrirLista
          className={`h-4 w-4 shrink-0 text-zinc-700 transition-transform duration-150 ${
            aberto ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {aberto &&
        destinoTeleport &&
        createPortal(
          <div
            ref={popoverRef}
            style={estiloPopover}
            className="sketch-popover fixed z-[70] overflow-hidden p-1.5"
            onKeyDown={aoTeclar}
          >
            {mostrarBusca && (
              <div className="mb-1.5 px-1 pt-0.5">
                <div className="relative flex items-center">
                  <icones.buscar
                    className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-zinc-500"
                    aria-hidden="true"
                  />
                  <input
                    ref={buscaRef}
                    value={busca}
                    onChange={(evento) => setBusca(evento.target.value)}
                    type="text"
                    placeholder="Filtrar…"
                    className="w-full rounded-lg border-[1.5px] border-zinc-900 bg-[#faf7f0] py-1.5 pl-8 pr-2 text-base text-zinc-950 placeholder:text-zinc-500 focus:outline-none sm:text-xs"
                    aria-label="Filtrar opções"
                  />
                </div>
              </div>
            )}

            <ul
              id={listboxId}
              role="listbox"
              className="max-h-56 space-y-0.5 overflow-y-auto pr-0.5"
            >
              {opcoesFiltradas.length === 0 && (
                <li className="px-3 py-2 text-xs text-zinc-500">Nenhuma opção encontrada.</li>
              )}
              {opcoesFiltradas.map((opcao, idx) => (
                <li
                  key={String(opcao.valor)}
                  role="option"
                  aria-selected={opcao.valor === value}
                  aria-disabled={opcao.disabled ? "true" : undefined}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition sm:text-sm ${
                    opcao.disabled
                      ? "cursor-not-allowed text-zinc-400"
                      : opcao.valor === value
                        ? "border border-zinc-900 bg-[#a7f3d0] font-bold text-zinc-950"
                        : idx === indiceAtivo
                          ? "bg-[#f2ede1] text-zinc-950"
                          : "text-zinc-900 hover:bg-[#faf7f0]"
                  }`}
                  onMouseEnter={() => setIndiceAtivo(idx)}
                  onClick={() => selecionar(opcao)}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate">{opcao.rotulo}</p>
                    {opcao.descricao && (
                      <p className="truncate text-[11px] font-normal text-zinc-600">
                        {opcao.descricao}
                      </p>
                    )}
                  </div>
                  {opcao.valor === value && (
                    <icones.confirmar
                      className="h-4 w-4 shrink-0 text-zinc-950"
                      aria-hidden="true"
                    />
                  )}
                </li>
              ))}
            </ul>
          </div>,
          destinoTeleport,
        )}
    </div>
  );
}
