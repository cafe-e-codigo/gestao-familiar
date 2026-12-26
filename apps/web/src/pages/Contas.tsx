import { useState, type FormEvent } from "react";
import { ErroApi } from "@/api/http";
import { icones } from "@/app/icons";
import type { EntradaConta, ItemConta } from "@/api/modules/contas";
import { useContas } from "@/composables/useContas";
import {
  calcularSaldoAtualParaSaldoInicial,
  calcularSaldoInicialParaSaldoAtual,
} from "@/composables/useSaldoConta";
import { toast } from "@/stores/toast";
import { ContaCard } from "@/components/domain/ContaCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErroEstado } from "@/components/ui/ErroEstado";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { MoneyValue } from "@/components/ui/MoneyValue";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { Button } from "@/components/ui/button";
import { UiField } from "@/components/ui/UiField";
import { UiInput } from "@/components/ui/UiInput";
import { UiMoneyInput } from "@/components/ui/UiMoneyInput";
import { UiRadioGroup } from "@/components/ui/UiRadioGroup";
import { UiSelect } from "@/components/ui/UiSelect";
import { UiSwitch } from "@/components/ui/UiSwitch";

type TipoConta = EntradaConta["tipo"];
const TIPOS: TipoConta[] = ["corrente", "poupanca", "cartao", "dinheiro"];
const ROTULOS: Record<string, string> = {
  corrente: "Conta corrente",
  poupanca: "Poupança",
  cartao: "Cartão",
  dinheiro: "Dinheiro físico",
};
const TONS: Array<"coral" | "lilac" | "mint"> = ["coral", "lilac", "mint"];
const opcoesTipo = TIPOS.map((valor) => ({ valor, rotulo: ROTULOS[valor] ?? valor }));

type ModoSaldo = "inicial" | "atual";
const opcoesModoSaldo = [
  { valor: "inicial", rotulo: "Editar saldo inicial", tom: "amber" as const },
  { valor: "atual", rotulo: "Definir novo saldo atual", tom: "mint" as const },
];

/**
 * SPEC-UI §4.2-6 — /contas (imune a `?m=`):
 *  - saldo total = soma de CENTAVOS INTEIROS do `GET /contas`;
 *  - CRUD completo com edição de saldo inicial (direta ou via novo saldo atual);
 *  - erro de exclusão (conta com lançamentos) vira painel inline com `detail`.
 */
export function Contas() {
  const { itens, carregando, erro, carregar, criar, editar, excluir, totalDisponivel, totalProjetado } =
    useContas();

  const [modo, setModo] = useState<"novo" | "editar" | null>(null);
  const [contaEditando, setContaEditando] = useState<ItemConta | null>(null);
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<TipoConta>("corrente");
  const [principal, setPrincipal] = useState(false);
  const [modoSaldo, setModoSaldo] = useState<ModoSaldo>("inicial");
  const [saldoInicialCents, setSaldoInicialCents] = useState<number | null>(null);
  const [saldoAtualDesejadoCents, setSaldoAtualDesejadoCents] = useState<number | null>(null);
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({});
  const [falhaForm, setFalhaForm] = useState<ErroApi | null>(null);
  const [salvando, setSalvando] = useState(false);

  const [confirmandoExclusao, setConfirmandoExclusao] = useState<ItemConta | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [falhaExclusao, setFalhaExclusao] = useState<ErroApi | null>(null);

  const saldoInicialCalculado =
    !contaEditando || modo !== "editar" || saldoAtualDesejadoCents === null
      ? null
      : calcularSaldoInicialParaSaldoAtual(
          contaEditando.saldoInicialCents,
          contaEditando.saldoDisponivelCents,
          saldoAtualDesejadoCents,
        );

  const saldoAtualProjetadoEdicao =
    !contaEditando || modo !== "editar" || saldoInicialCents === null
      ? null
      : calcularSaldoAtualParaSaldoInicial(
          contaEditando.saldoInicialCents,
          contaEditando.saldoDisponivelCents,
          saldoInicialCents,
        );

  function trocarModoSaldo(novoModo: string | number) {
    if (novoModo !== "inicial" && novoModo !== "atual") return;
    if (novoModo === modoSaldo) return;

    if (contaEditando) {
      if (novoModo === "atual" && saldoAtualProjetadoEdicao !== null) {
        setSaldoAtualDesejadoCents(saldoAtualProjetadoEdicao);
      } else if (novoModo === "inicial" && saldoInicialCalculado !== null) {
        setSaldoInicialCents(saldoInicialCalculado);
      }
    }

    setModoSaldo(novoModo);
    if (errosCampo.saldoInicialCents) {
      setErrosCampo((anteriores) => {
        const proximo = { ...anteriores };
        delete proximo.saldoInicialCents;
        return proximo;
      });
    }
  }

  function abrirNovo() {
    setModo("novo");
    setContaEditando(null);
    setNome("");
    setTipo("corrente");
    setPrincipal(false);
    setModoSaldo("inicial");
    setSaldoInicialCents(null);
    setSaldoAtualDesejadoCents(null);
    setErrosCampo({});
    setFalhaForm(null);
    setFalhaExclusao(null);
  }

  function abrirEdicao(conta: ItemConta) {
    setModo("editar");
    setContaEditando(conta);
    setNome(conta.nome);
    setTipo(conta.tipo);
    setPrincipal(conta.principal);
    setModoSaldo("inicial");
    setSaldoInicialCents(conta.saldoInicialCents);
    setSaldoAtualDesejadoCents(conta.saldoDisponivelCents);
    setErrosCampo({});
    setFalhaForm(null);
    setFalhaExclusao(null);
  }

  function fecharModal() {
    setModo(null);
    setContaEditando(null);
    setFalhaForm(null);
    setErrosCampo({});
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (salvando) return;
    setErrosCampo({});
    setFalhaForm(null);

    if (!nome.trim()) {
      setErrosCampo({ nome: "Informe o nome da conta." });
      return;
    }

    let saldoFinalCents = 0;
    if (modo === "novo") {
      saldoFinalCents = saldoInicialCents ?? 0;
    } else if (contaEditando) {
      if (modoSaldo === "inicial") {
        if (saldoInicialCents === null) {
          setErrosCampo({
            saldoInicialCents: "Informe um saldo inicial válido (ex.: 1.200,00 ou -500,00).",
          });
          return;
        }
        saldoFinalCents = saldoInicialCents;
      } else {
        if (saldoAtualDesejadoCents === null) {
          setErrosCampo({
            saldoInicialCents: "Informe um saldo atual válido (ex.: 1.200,00 ou -500,00).",
          });
          return;
        }
        saldoFinalCents = calcularSaldoInicialParaSaldoAtual(
          contaEditando.saldoInicialCents,
          contaEditando.saldoDisponivelCents,
          saldoAtualDesejadoCents,
        );
      }
    }

    const base: EntradaConta = {
      nome: nome.trim(),
      tipo,
      saldoInicialCents: saldoFinalCents,
      principal,
    };

    setSalvando(true);
    try {
      if (modo === "novo") {
        await criar(base);
        toast.mostrar("Conta criada.", "sucesso");
      } else if (contaEditando) {
        await editar(contaEditando.id, base);
        toast.mostrar("Conta atualizada.", "sucesso");
      }
      fecharModal();
    } catch (falha) {
      const erroApi = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
      setFalhaForm(erroApi);
      if (erroApi.ehValidacao) {
        const mapa: Record<string, string> = {};
        for (const campo of erroApi.errosCampo) mapa[campo.field] = campo.message;
        setErrosCampo(mapa);
      }
    } finally {
      setSalvando(false);
    }
  }

  async function confirmarExclusao() {
    const alvo = confirmandoExclusao;
    if (!alvo || excluindo) return;
    setExcluindo(true);
    setFalhaExclusao(null);
    try {
      await excluir(alvo.id);
      setConfirmandoExclusao(null);
    } catch (falha) {
      const erroApi = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
      setConfirmandoExclusao(null);
      setFalhaExclusao(erroApi);
      if (!erroApi.ehValidacao && erroApi.status !== 409 && erroApi.status !== 422) {
        toast.mostrar(
          erroApi.ehRede || erroApi.status >= 500
            ? "Falha do servidor. Tente novamente em instantes."
            : (erroApi.detail ?? "Não foi possível excluir."),
          "erro",
        );
      }
    } finally {
      setExcluindo(false);
    }
  }

  const mensagemFalhaExclusao = (() => {
    const falha = falhaExclusao;
    if (!falha) return "";
    if (falha.ehRede || falha.status >= 500)
      return "Falha do servidor. Tente novamente em instantes.";
    return falha.detail ?? "Não foi possível excluir a conta.";
  })();

  const formFooter = (
    <div className="flex flex-wrap justify-end gap-3">
      <Button variante="light" onClick={fecharModal}>
        Cancelar
      </Button>
      <Button variante="dark" tipo="submit" form="form-conta" carregando={salvando}>
        {modo === "editar" ? "Salvar alterações" : "Criar conta"}
      </Button>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="nb-panel grain flex flex-wrap items-end justify-between gap-6 rounded-2xl bg-white p-5 sm:p-6">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">
            Saldo total disponível (só pago)
          </p>
          <p className="mt-2 font-mono-num text-[clamp(1.5rem,3vw,2.1rem)] font-bold">
            <MoneyValue centavos={totalDisponivel} />
          </p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">
            Projetado (pago + pendente)
          </p>
          <p className="mt-2 font-mono-num text-xl font-bold">
            <MoneyValue centavos={totalProjetado} />
          </p>
        </div>
        <Button variante="dark" onClick={abrirNovo}>
          <icones.adicionar className="h-4 w-4" aria-hidden="true" />
          Nova conta
        </Button>
      </div>

      {falhaExclusao && confirmandoExclusao === null && (
        <div className="nb-panel rounded-xl bg-rose-50 px-4 py-3" role="alert">
          <p className="text-sm font-bold text-rose-950">{mensagemFalhaExclusao}</p>
          <button
            type="button"
            className="mt-1 rounded-md text-xs font-bold underline underline-offset-4"
            onClick={() => setFalhaExclusao(null)}
          >
            Dispensar aviso
          </button>
        </div>
      )}

      <section aria-labelledby="titulo-contas">
        <SectionTitle id="titulo-contas" eyebrow="Suas contas" titulo="Saldo por conta" />

        {carregando && itens.length === 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }, (_, n) => (
              <div key={n} className="nb-panel rounded-2xl bg-white p-5" aria-hidden="true">
                <div className="skeleton mb-5 h-6 w-36" />
                <div className="skeleton h-7 w-40" />
                <div className="skeleton mt-4 h-4 w-32" />
              </div>
            ))}
            <span className="sr-only" role="status">
              Carregando contas…
            </span>
          </div>
        ) : erro && itens.length === 0 ? (
          <ErroEstado
            falha={erro}
            titulo="Não foi possível carregar as contas"
            onTentar={() => void carregar()}
          />
        ) : itens.length === 0 ? (
          <EmptyState
            titulo="Nenhuma conta cadastrada."
            descricao="Crie a primeira conta para começar a registrar lançamentos."
            icone={icones.contas}
          >
            <div className="mt-4">
              <Button variante="dark" onClick={abrirNovo}>
                Nova conta
              </Button>
            </div>
          </EmptyState>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {itens.map((conta, indice) => (
              <ContaCard
                key={conta.id}
                conta={conta}
                tom={TONS[indice % TONS.length]}
                onEditar={() => abrirEdicao(conta)}
                onExcluir={() => setConfirmandoExclusao(conta)}
              />
            ))}
          </div>
        )}
      </section>

      <ModalDialog
        aberto={modo !== null}
        titulo={modo === "editar" ? "Editar conta" : "Nova conta"}
        eyebrow="Ação rápida"
        onFechar={fecharModal}
        footer={formFooter}
      >
        <form id="form-conta" noValidate className="space-y-4" onSubmit={salvar}>
          <UiField id="conta-nome" label="Nome" erro={errosCampo.nome} erroId="erro-nome-conta">
            <UiInput
              id="conta-nome"
              value={nome}
              onChange={(v) => setNome(String(v))}
              type="text"
              autoComplete="off"
              required
              erro={errosCampo.nome}
              erroId="erro-nome-conta"
            />
          </UiField>

          <UiField id="conta-tipo" label="Tipo" erro={errosCampo.tipo} erroId="erro-tipo-conta">
            <UiSelect
              id="conta-tipo"
              value={tipo}
              opcoes={opcoesTipo}
              erro={errosCampo.tipo}
              erroId="erro-tipo-conta"
              onChange={(v) => setTipo(v as TipoConta)}
            />
          </UiField>

          <div className="rounded-xl border-2 border-zinc-900 bg-[#faf7f0] px-3.5 py-2.5">
            <UiSwitch
              id="conta-principal"
              checked={principal}
              onChange={setPrincipal}
              label="Conta principal (padrão na Visão Geral)"
            />
          </div>

          {modo === "novo" ? (
            <UiField
              id="conta-saldo-inicial"
              label="Saldo inicial"
              opcional
              erro={errosCampo.saldoInicialCents}
              erroId="erro-saldo-inicial"
            >
              <UiMoneyInput
                id="conta-saldo-inicial"
                value={saldoInicialCents}
                onChange={setSaldoInicialCents}
                permitirNegativo
                erro={errosCampo.saldoInicialCents}
                erroId="erro-saldo-inicial"
              />
            </UiField>
          ) : modo === "editar" && contaEditando ? (
            <div className="space-y-3 rounded-xl border-2 border-[#1f1f23] bg-[#faf7f0] p-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[.14em] text-zinc-600">
                    Saldo atual (disponível)
                  </p>
                  <p className="mt-0.5 font-mono-num text-lg font-bold">
                    <MoneyValue centavos={contaEditando.saldoDisponivelCents} />
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-bold uppercase tracking-[.14em] text-zinc-600">
                    Saldo inicial atual
                  </p>
                  <p className="mt-0.5 font-mono-num text-sm font-bold">
                    <MoneyValue centavos={contaEditando.saldoInicialCents} />
                  </p>
                </div>
              </div>

              <UiRadioGroup
                value={modoSaldo}
                onChange={trocarModoSaldo}
                opcoes={opcoesModoSaldo}
                variante="pills"
                colunas={2}
                ariaLabel="Como ajustar o saldo da conta"
              />

              {modoSaldo === "inicial" ? (
                <UiField
                  id="conta-saldo-inicial-edicao"
                  label="Saldo inicial"
                  hint="Aceita zero ou valores negativos (ex.: -500,00)."
                  erro={errosCampo.saldoInicialCents}
                  erroId="erro-saldo-inicial"
                >
                  <UiMoneyInput
                    id="conta-saldo-inicial-edicao"
                    value={saldoInicialCents}
                    onChange={setSaldoInicialCents}
                    permitirNegativo
                    erro={errosCampo.saldoInicialCents}
                    erroId="erro-saldo-inicial"
                  />
                </UiField>
              ) : (
                <UiField
                  id="conta-saldo-atual-desejado"
                  label="Novo saldo atual (disponível)"
                  hint="O saldo inicial será ajustado para atingir esse valor sem mexer nos lançamentos passados."
                  erro={errosCampo.saldoInicialCents}
                  erroId="erro-saldo-inicial"
                >
                  <UiMoneyInput
                    id="conta-saldo-atual-desejado"
                    value={saldoAtualDesejadoCents}
                    onChange={setSaldoAtualDesejadoCents}
                    permitirNegativo
                    erro={errosCampo.saldoInicialCents}
                    erroId="erro-saldo-inicial"
                  />
                </UiField>
              )}

              {modoSaldo === "inicial" && saldoAtualProjetadoEdicao !== null ? (
                <p className="text-xs font-medium text-zinc-700">
                  Saldo atual resultante:{" "}
                  <strong className="font-mono-num">
                    <MoneyValue centavos={saldoAtualProjetadoEdicao} />
                  </strong>
                </p>
              ) : modoSaldo === "atual" && saldoInicialCalculado !== null ? (
                <p className="text-xs font-medium text-zinc-700">
                  Novo saldo inicial calculado:{" "}
                  <strong className="font-mono-num">
                    <MoneyValue centavos={saldoInicialCalculado} />
                  </strong>
                </p>
              ) : null}
            </div>
          ) : null}

          {falhaForm && Object.keys(errosCampo).length === 0 && (
            <p
              className="rounded-xl border-2 border-rose-500 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
              role="alert"
            >
              {falhaForm.ehRede || falhaForm.status >= 500
                ? "Falha do servidor. Tente novamente em instantes."
                : (falhaForm.detail ?? "Não foi possível salvar.")}
            </p>
          )}
        </form>
      </ModalDialog>

      <ModalDialog
        aberto={confirmandoExclusao !== null}
        titulo="Excluir conta?"
        eyebrow="Confirmar"
        onFechar={() => setConfirmandoExclusao(null)}
        footer={
          <div className="flex flex-wrap justify-end gap-3">
            <Button variante="light" onClick={() => setConfirmandoExclusao(null)}>
              Cancelar
            </Button>
            <Button variante="dark" carregando={excluindo} onClick={() => void confirmarExclusao()}>
              Excluir conta
            </Button>
          </div>
        }
      >
        <p className="text-sm text-zinc-700">
          A conta <strong>{confirmandoExclusao?.nome}</strong> será removida. Contas que possuem
          lançamentos vinculados não podem ser excluídas antes da remoção desses lançamentos.
        </p>
      </ModalDialog>
    </div>
  );
}
