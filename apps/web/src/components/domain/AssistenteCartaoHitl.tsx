import { useEffect, useRef, useState } from "react";
import type { AcaoPropostaHitl, PropostaHitl, StatusPropostaHitl } from "orcamento-familiar-contracts";
import { icones } from "@/app/icons";
import { cartoes as apiCartoes, type ItemCartao } from "@/api/modules/cartoes";
import {
  criarRascunhoHitl,
  validarRascunhoHitl,
  type RascunhoHitl,
} from "@/composables/assistenteHitl";
import { useDate } from "@/composables/useDate";
import { catalogosStore, useCatalogosStore } from "@/stores/catalogos";
import { AssistenteHitlCampos } from "@/components/domain/AssistenteHitlCampos";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { Button } from "@/components/ui/button";

const ROTULO_ACAO: Record<AcaoPropostaHitl, string> = {
  criar_lancamento: "Criar lançamento",
  pagar_lancamento: "Pagar lançamento",
  pagar_fatura: "Pagar fatura",
};

const ROTULO_STATUS: Record<StatusPropostaHitl, string> = {
  pendente: "Aguardando confirmação",
  confirmada: "Confirmada",
  cancelada: "Cancelada",
  expirada: "Expirada",
  falhou: "Falhou",
};

export function AssistenteCartaoHitl({
  proposta,
  processando,
  erroServidor = null,
  onConfirmar,
  onCancelar,
}: {
  proposta: PropostaHitl;
  processando: boolean;
  erroServidor?: string | null;
  onConfirmar: (id: number, payload?: Record<string, unknown>) => Promise<boolean>;
  onCancelar: (id: number) => void;
}) {
  const { hojeCalendario } = useDate();
  const [agoraMs, setAgoraMs] = useState(() => Date.now());
  const [rascunho, setRascunho] = useState<RascunhoHitl>(() =>
    criarRascunhoHitl(proposta.acao, proposta.payloadSnapshot, hojeCalendario()),
  );
  const [erros, setErros] = useState<Record<string, string>>({});
  const [modalAberto, setModalAberto] = useState(false);
  const [cartoes, setCartoes] = useState<ItemCartao[]>([]);
  const inlineRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const tentouCatalogosRef = useRef(false);
  const assinaturaProposta = `${proposta.id}:${proposta.payloadHash}`;
  const assinaturaAnteriorRef = useRef(assinaturaProposta);
  const catalogos = useCatalogosStore();

  useEffect(() => {
    const timer = setInterval(() => setAgoraMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (assinaturaAnteriorRef.current === assinaturaProposta) return;
    assinaturaAnteriorRef.current = assinaturaProposta;
    setRascunho(
      criarRascunhoHitl(proposta.acao, proposta.payloadSnapshot, hojeCalendario()),
    );
    setErros({});
  }, [assinaturaProposta, proposta.acao, proposta.payloadSnapshot, hojeCalendario]);

  const hoje = hojeCalendario();
  useEffect(() => {
    setRascunho((atual) => {
      if (atual.acao !== "criar_lancamento" || atual.data === hoje) return atual;
      return { ...atual, data: hoje };
    });
  }, [hoje]);

  const expiraMs = Date.parse(proposta.expiraEm);
  const segundosRestantes = Number.isFinite(expiraMs)
    ? Math.max(0, Math.floor((expiraMs - agoraMs) / 1000))
    : 0;
  const expiradaLocal =
    proposta.status === "expirada" ||
    (proposta.status === "pendente" && segundosRestantes <= 0);
  const contadorFormatado = `${String(Math.floor(segundosRestantes / 60)).padStart(2, "0")}:${String(
    segundosRestantes % 60,
  ).padStart(2, "0")}`;
  const podeAgir = proposta.status === "pendente" && !expiradaLocal;

  useEffect(() => {
    if (!podeAgir || tentouCatalogosRef.current) return;
    const estado = catalogosStore.getState();
    if (!estado.carregado && !estado.carregando) {
      tentouCatalogosRef.current = true;
      void catalogos.carregar();
    }
  }, [podeAgir, catalogos]);

  useEffect(() => {
    if (!podeAgir || proposta.acao !== "pagar_fatura") return;
    let cancelado = false;
    apiCartoes
      .listar({ page: 1, pageSize: 100 })
      .then((resposta) => {
        if (!cancelado) setCartoes(resposta.itens);
      })
      .catch(() => {
        // Mantém fallback com o cartão do snapshot
      });
    return () => {
      cancelado = true;
    };
  }, [podeAgir, proposta.acao]);

  useEffect(() => {
    if (!podeAgir) setModalAberto(false);
  }, [podeAgir]);

  function alterarRascunho(novo: RascunhoHitl) {
    setRascunho(novo);
    if (Object.keys(erros).length > 0) setErros({});
  }

  async function confirmar(origem: "inline" | "modal") {
    const hojeConfirmacao = hojeCalendario();
    const rascunhoAtual =
      rascunho.acao === "criar_lancamento" && rascunho.data !== hojeConfirmacao
        ? { ...rascunho, data: hojeConfirmacao }
        : rascunho;
    if (rascunhoAtual !== rascunho) setRascunho(rascunhoAtual);
    const { payload, erros: encontrados } = validarRascunhoHitl(
      rascunhoAtual,
      hojeConfirmacao,
    );
    setErros(encontrados);
    if (!payload) {
      const container = origem === "modal" ? modalRef.current : inlineRef.current;
      setTimeout(() => {
        container?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
      }, 0);
      return;
    }
    const ok = await onConfirmar(proposta.id, payload);
    if (ok && origem === "modal") setModalAberto(false);
  }

  const idPrefixo = `hitl-${proposta.id}`;

  return (
    <article
      className={`min-w-0 rounded-xl border-2 p-3 shadow-[2px_2px_0_0_#18181b] ${
        proposta.destaqueAtencao ? "border-amber-900 bg-amber-50" : "border-zinc-900 bg-white"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span
            className={`rounded-md border border-zinc-900 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
              proposta.destaqueAtencao
                ? "bg-amber-300 text-zinc-950"
                : "bg-[#e9d5ff] text-purple-950"
            }`}
          >
            {ROTULO_ACAO[proposta.acao]}
          </span>
          {proposta.destaqueAtencao && (
            <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-900">
              <icones.alerta className="h-3 w-3" aria-hidden="true" />
              Atenção reforçada
            </span>
          )}
        </div>

        {podeAgir ? (
          <span
            className={`inline-flex items-center gap-1 font-mono-num text-[11px] font-bold ${
              segundosRestantes <= 60 ? "text-rose-700" : "text-zinc-700"
            }`}
            title="Tempo restante para confirmar"
          >
            <icones.relogio className="h-3.5 w-3.5" aria-hidden="true" />
            {contadorFormatado}
          </span>
        ) : (
          <span
            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
              proposta.status === "confirmada"
                ? "bg-emerald-100 text-emerald-900"
                : proposta.status === "cancelada"
                  ? "bg-zinc-200 text-zinc-700"
                  : "bg-rose-100 text-rose-900"
            }`}
          >
            {expiradaLocal ? "Expirada" : ROTULO_STATUS[proposta.status]}
          </span>
        )}
      </div>

      <p className="mt-2 whitespace-pre-line text-xs font-semibold leading-relaxed text-zinc-900">
        {proposta.resumoLegivel}
      </p>

      {erroServidor && (
        <p
          className="mt-2 rounded-lg border-2 border-rose-800 bg-rose-50 px-2.5 py-2 text-[11px] font-bold text-rose-900"
          role="alert"
        >
          {erroServidor}
        </p>
      )}

      {podeAgir && (
        <div className="mt-2.5 space-y-2" ref={inlineRef}>
          <div className="rounded-lg border border-zinc-900/30 bg-[#faf7f0] p-2.5">
            <AssistenteHitlCampos
              rascunho={rascunho}
              onAlterar={alterarRascunho}
              erros={erros}
              modo="resumido"
              idPrefixo={`${idPrefixo}-resumo`}
              contas={catalogos.contas}
              categorias={catalogos.categorias}
              cartoes={cartoes}
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-[#a7f3d0] px-3 py-1.5 text-xs font-bold text-emerald-950 shadow-[2px_2px_0_0_#18181b] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0"
              disabled={processando}
              onClick={() => void confirmar("inline")}
            >
              <icones.confirmar className="h-3.5 w-3.5" aria-hidden="true" />
              {processando ? "Confirmando..." : "Confirmar"}
            </button>
            <button
              type="button"
              className="inline-flex min-h-11 items-center justify-center rounded-lg border-2 border-zinc-900 bg-white px-3 py-1.5 text-xs font-bold text-zinc-800 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0"
              disabled={processando}
              onClick={() => onCancelar(proposta.id)}
            >
              Cancelar
            </button>
          </div>

          <button
            type="button"
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-white px-3 py-1.5 text-xs font-bold text-zinc-900 transition hover:bg-[#f2ede1] disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0"
            disabled={processando}
            onClick={() => setModalAberto(true)}
          >
            <icones.editar className="h-3.5 w-3.5" aria-hidden="true" />
            Abrir formulário completo
          </button>
        </div>
      )}

      <ModalDialog
        aberto={modalAberto}
        titulo={`Revisar: ${ROTULO_ACAO[proposta.acao]}`}
        eyebrow="Proposta HITL"
        onFechar={() => setModalAberto(false)}
        footer={
          <div className="flex flex-wrap justify-end gap-3">
            <Button variante="light" onClick={() => setModalAberto(false)} disabled={processando}>
              Cancelar
            </Button>
            <Button
              variante="green"
              carregando={processando}
              onClick={() => void confirmar("modal")}
            >
              Confirmar e executar
            </Button>
          </div>
        }
      >
        <div className="space-y-3" ref={modalRef}>
          {erroServidor && (
            <p
              className="rounded-xl border-2 border-rose-800 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
              role="alert"
            >
              {erroServidor}
            </p>
          )}
          <p className="text-xs text-zinc-700">
            Revise e ajuste os campos abaixo. Nada é executado até você clicar em confirmar.
          </p>
          <AssistenteHitlCampos
            rascunho={rascunho}
            onAlterar={alterarRascunho}
            erros={erros}
            modo="completo"
            idPrefixo={`${idPrefixo}-completo`}
            contas={catalogos.contas}
            categorias={catalogos.categorias}
            cartoes={cartoes}
          />
        </div>
      </ModalDialog>
    </article>
  );
}
