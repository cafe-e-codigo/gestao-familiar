import { useEffect, useId, useRef, type ReactNode } from "react";
import { icones } from "@/app/icons";
import { sessao } from "@/stores/session";

interface Props {
  aberto: boolean;
  titulo: string;
  eyebrow?: string;
  rotuloDescricoes?: string;
  onFechar: () => void;
  children?: ReactNode;
  footer?: ReactNode;
}

export function ModalDialog({
  aberto,
  titulo,
  eyebrow,
  rotuloDescricoes,
  onFechar,
  children,
  footer,
}: Props) {
  const dialogo = useRef<HTMLDialogElement | null>(null);
  const cabecalho = useRef<HTMLHeadingElement | null>(null);
  const tituloId = `ui-dialogo-titulo-${useId()}`;
  const focoAnterior = useRef<HTMLElement | null>(null);
  const contabilizado = useRef(false);
  const abertoRef = useRef(aberto);
  abertoRef.current = aberto;

  function abrir() {
    const elemento = dialogo.current;
    if (!elemento) return;
    if (elemento.open) {
      if (!contabilizado.current) {
        sessao.abrirForm();
        contabilizado.current = true;
      }
      return;
    }
    focoAnterior.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!contabilizado.current) {
      sessao.abrirForm();
      contabilizado.current = true;
    }
    elemento.showModal();
    requestAnimationFrame(() => cabecalho.current?.focus());
  }

  function fechar() {
    const elemento = dialogo.current;
    if (elemento?.open) elemento.close();
  }

  function aoFechar() {
    if (contabilizado.current) {
      sessao.fecharForm();
      contabilizado.current = false;
    }
    focoAnterior.current?.focus();
    focoAnterior.current = null;
    if (abertoRef.current) onFechar();
  }

  useEffect(() => {
    if (aberto) abrir();
    else fechar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto]);

  useEffect(
    () => () => {
      if (contabilizado.current) {
        sessao.fecharForm();
        contabilizado.current = false;
      }
    },
    [],
  );

  return (
    <dialog
      ref={dialogo}
      className="ui-dialog"
      aria-labelledby={tituloId}
      onClose={aoFechar}
      onCancel={(evento) => {
        evento.preventDefault();
        fechar();
      }}
      onClick={(evento) => {
        if (evento.target === dialogo.current) fechar();
      }}
    >
      <div className="nb-panel flex max-h-[85dvh] flex-col overflow-hidden bg-background">
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-zinc-200 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[.16em] text-zinc-600">
              {eyebrow ?? "Ação rápida"}
            </p>
            <h2
              id={tituloId}
              ref={cabecalho}
              tabIndex={-1}
              className="mt-1 font-display text-2xl font-bold outline-none"
            >
              {titulo}
            </h2>
            {rotuloDescricoes && <p className="sr-only">{rotuloDescricoes}</p>}
          </div>
          <button
            type="button"
            className="nb-button shrink-0 rounded-lg bg-white p-2"
            aria-label="Fechar"
            onClick={fechar}
          >
            <icones.fechar className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="ui-dialog-body min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          {children}
        </div>

        {footer && (
          <div className="shrink-0 border-t border-zinc-200 bg-background px-5 py-4 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </dialog>
  );
}
