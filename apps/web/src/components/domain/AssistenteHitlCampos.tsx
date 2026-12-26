import type { ItemCategoria } from "@/api/modules/categorias";
import type { ItemCartao } from "@/api/modules/cartoes";
import type { ItemConta } from "@/api/modules/contas";
import type {
  RascunhoCriarLancamento,
  RascunhoHitl,
  RascunhoPagarFatura,
  RascunhoPagarLancamento,
} from "@/composables/assistenteHitl";
import { UiField } from "@/components/ui/UiField";
import { UiInput } from "@/components/ui/UiInput";
import { UiMoneyInput } from "@/components/ui/UiMoneyInput";
import { UiRadioGroup } from "@/components/ui/UiRadioGroup";
import { UiSelect, type OpcaoSelect } from "@/components/ui/UiSelect";
import { UiSwitch } from "@/components/ui/UiSwitch";
import { useDate } from "@/composables/useDate";

interface Props {
  rascunho: RascunhoHitl;
  onAlterar: (rascunho: RascunhoHitl) => void;
  erros: Record<string, string>;
  modo: "resumido" | "completo";
  idPrefixo: string;
  contas: ItemConta[];
  categorias: ItemCategoria[];
  cartoes: ItemCartao[];
}

function inteiroOuNulo(valor: string | number): number | null {
  if (typeof valor === "number") return Number.isInteger(valor) ? valor : null;
  const limpo = valor.trim();
  if (!limpo || !/^-?\d+$/.test(limpo)) return null;
  const numero = Number(limpo);
  return Number.isInteger(numero) ? numero : null;
}

function opcoesComFallback(
  itens: Array<{ id: number; nome: string }>,
  valorAtual: number | null,
  rotuloFallback: string,
): OpcaoSelect[] {
  const opcoes: OpcaoSelect[] = itens.map((item) => ({ valor: item.id, rotulo: item.nome }));
  if (valorAtual !== null && !opcoes.some((opcao) => opcao.valor === valorAtual)) {
    opcoes.unshift({ valor: valorAtual, rotulo: `${rotuloFallback} #${valorAtual}` });
  }
  return opcoes;
}

function CamposCriarLancamento({
  valor,
  onChange,
  erros,
  modo,
  idPrefixo,
  contas,
  categorias,
}: {
  valor: RascunhoCriarLancamento;
  onChange: (valor: RascunhoCriarLancamento) => void;
  erros: Record<string, string>;
  modo: "resumido" | "completo";
  idPrefixo: string;
  contas: ItemConta[];
  categorias: ItemCategoria[];
}) {
  const { formatarBR } = useDate();
  const campoId = (campo: string) => `${idPrefixo}-${campo}`;
  const erroId = (campo: string) => `${idPrefixo}-erro-${campo}`;
  const notaDataHojeId = `${idPrefixo}-nota-data-hoje`;
  const descricaoVencimento = erros.dataVencimento
    ? `${erroId("vencimento")} ${notaDataHojeId}`
    : notaDataHojeId;
  const opcoesTipo = [
    { valor: "saida", rotulo: "Saída", tom: "rose" as const },
    { valor: "entrada", rotulo: "Entrada", tom: "mint" as const },
    { valor: "transferencia", rotulo: "Transferência", tom: "amber" as const },
  ];
  const opcoesRepeticao = [
    { valor: "unico", rotulo: "Único" },
    { valor: "recorrente", rotulo: "Mensal" },
    { valor: "parcelado", rotulo: "Parcelado" },
  ];
  const opcoesModoParcelado = [
    { valor: "total", rotulo: "Valor total" },
    { valor: "parcela", rotulo: "Valor da parcela" },
  ];

  return (
    <div className="space-y-3">
      <UiField id={campoId("tipo")} label="Tipo" erro={erros.tipo} erroId={erroId("tipo")}>
        <UiRadioGroup
          value={valor.tipo}
          onChange={(v) => onChange({ ...valor, tipo: v as RascunhoCriarLancamento["tipo"] })}
          opcoes={opcoesTipo}
          variante="pills"
          colunas={3}
          ariaLabel="Tipo do lançamento"
        />
      </UiField>

      <UiField
        id={campoId("descricao")}
        label="Descrição"
        erro={erros.descricao}
        erroId={erroId("descricao")}
      >
        <UiInput
          id={campoId("descricao")}
          value={valor.descricao}
          onChange={(v) => onChange({ ...valor, descricao: String(v) })}
          type="text"
          maxLength={120}
          autoComplete="off"
          erro={erros.descricao}
          erroId={erroId("descricao")}
        />
      </UiField>

      <div className="grid grid-cols-2 gap-3">
        <UiField
          id={campoId("valor")}
          label="Valor"
          erro={erros.valorCents}
          erroId={erroId("valor")}
        >
          <UiMoneyInput
            id={campoId("valor")}
            value={valor.valorCents}
            onChange={(v) => onChange({ ...valor, valorCents: v })}
            erro={erros.valorCents}
            erroId={erroId("valor")}
          />
        </UiField>

        <UiField
          id={campoId("vencimento")}
          label="Data de vencimento"
          erro={erros.dataVencimento}
          erroId={erroId("vencimento")}
        >
          <UiInput
            id={campoId("vencimento")}
            value={valor.dataVencimento}
            onChange={(v) => onChange({ ...valor, dataVencimento: String(v) })}
            type="date"
            erro={erros.dataVencimento}
            erroId={erroId("vencimento")}
            aria-describedby={descricaoVencimento}
          />
          <p id={notaDataHojeId} className="mt-1 text-[11px] text-zinc-600">
            Lançamento registrado com a data de hoje ({formatarBR(valor.data)})
          </p>
        </UiField>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <UiField
          id={campoId("conta")}
          label="Conta"
          erro={erros.contaId}
          erroId={erroId("conta")}
        >
          <UiSelect
            id={campoId("conta")}
            value={valor.contaId}
            opcoes={opcoesComFallback(contas, valor.contaId, "Conta")}
            searchable
            compacto
            erro={erros.contaId}
            erroId={erroId("conta")}
            onChange={(v) => onChange({ ...valor, contaId: inteiroOuNulo(v) })}
          />
        </UiField>

        <UiField
          id={campoId("categoria")}
          label="Categoria"
          erro={erros.categoriaId}
          erroId={erroId("categoria")}
        >
          <UiSelect
            id={campoId("categoria")}
            value={valor.categoriaId}
            opcoes={opcoesComFallback(categorias, valor.categoriaId, "Categoria")}
            searchable
            compacto
            erro={erros.categoriaId}
            erroId={erroId("categoria")}
            onChange={(v) => onChange({ ...valor, categoriaId: inteiroOuNulo(v) })}
          />
        </UiField>
      </div>

      {valor.tipo === "transferencia" && (
        <UiField
          id={campoId("conta-destino")}
          label="Conta de destino"
          erro={erros.contaDestinoId}
          erroId={erroId("conta-destino")}
        >
          <UiSelect
            id={campoId("conta-destino")}
            value={valor.contaDestinoId}
            opcoes={opcoesComFallback(contas, valor.contaDestinoId, "Conta")}
            searchable
            compacto
            erro={erros.contaDestinoId}
            erroId={erroId("conta-destino")}
            onChange={(v) => onChange({ ...valor, contaDestinoId: inteiroOuNulo(v) })}
          />
        </UiField>
      )}

      <div className="rounded-lg border-2 border-zinc-900/40 bg-[#faf7f0] px-3 py-2">
        <UiSwitch
          id={campoId("ja-pago")}
          checked={valor.jaPago}
          onChange={(v) => onChange({ ...valor, jaPago: v })}
          label={valor.tipo === "entrada" ? "Já foi recebido" : "Já foi pago"}
        />
      </div>

      {modo === "completo" && (
        <div className="space-y-3 rounded-lg border-2 border-dashed border-zinc-400 bg-[#faf7f0] p-3">
          <UiField
            id={campoId("repeticao")}
            label="Repetição"
            erro={erros.repeticao}
            erroId={erroId("repeticao")}
          >
            <UiRadioGroup
              value={valor.repeticao}
              onChange={(v) =>
                onChange({ ...valor, repeticao: v as RascunhoCriarLancamento["repeticao"] })
              }
              opcoes={opcoesRepeticao}
              variante="pills"
              colunas={3}
              ariaLabel="Repetição do lançamento"
            />
          </UiField>

          {valor.repeticao !== "unico" && (
            <div
              className={`grid gap-3 ${
                valor.repeticao === "parcelado" ? "sm:grid-cols-[8.5rem_1fr]" : "max-w-[11rem]"
              }`}
            >
              <UiField
                id={campoId("quantidade")}
                label={valor.repeticao === "recorrente" ? "Repetir por (meses)" : "Qtd. parcelas"}
                erro={erros.quantidadeRepeticoes}
                erroId={erroId("quantidade")}
              >
                <UiInput
                  id={campoId("quantidade")}
                  value={valor.quantidadeRepeticoes ?? ""}
                  onChange={(v) => onChange({ ...valor, quantidadeRepeticoes: inteiroOuNulo(v) })}
                  type="number"
                  min={2}
                  max={120}
                  erro={erros.quantidadeRepeticoes}
                  erroId={erroId("quantidade")}
                />
              </UiField>

              {valor.repeticao === "parcelado" && (
                <UiField id={campoId("modo-parcelado")} label="Valor informado é">
                  <UiRadioGroup
                    value={valor.modoValorParcelado}
                    onChange={(v) =>
                      onChange({
                        ...valor,
                        modoValorParcelado: v as RascunhoCriarLancamento["modoValorParcelado"],
                      })
                    }
                    opcoes={opcoesModoParcelado}
                    variante="pills"
                    colunas={2}
                    ariaLabel="Modo de cálculo das parcelas"
                  />
                </UiField>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CamposPagarLancamento({
  valor,
  onChange,
  erros,
  idPrefixo,
}: {
  valor: RascunhoPagarLancamento;
  onChange: (valor: RascunhoPagarLancamento) => void;
  erros: Record<string, string>;
  idPrefixo: string;
}) {
  const campoId = (campo: string) => `${idPrefixo}-${campo}`;
  const erroId = (campo: string) => `${idPrefixo}-erro-${campo}`;

  return (
    <div className="grid grid-cols-2 gap-3">
      <UiField
        id={campoId("lancamento-id")}
        label="ID do lançamento"
        erro={erros.lancamentoId}
        erroId={erroId("lancamento-id")}
      >
        <UiInput
          id={campoId("lancamento-id")}
          value={valor.lancamentoId ?? ""}
          onChange={(v) => onChange({ ...valor, lancamentoId: inteiroOuNulo(v) })}
          type="number"
          min={1}
          erro={erros.lancamentoId}
          erroId={erroId("lancamento-id")}
        />
      </UiField>

      <UiField
        id={campoId("pago-em")}
        label="Data do pagamento"
        opcional
        erro={erros.pagoEm}
        erroId={erroId("pago-em")}
      >
        <UiInput
          id={campoId("pago-em")}
          value={valor.pagoEm}
          onChange={(v) => onChange({ ...valor, pagoEm: String(v) })}
          type="date"
          erro={erros.pagoEm}
          erroId={erroId("pago-em")}
        />
      </UiField>
    </div>
  );
}

function CamposPagarFatura({
  valor,
  onChange,
  erros,
  idPrefixo,
  cartoes,
  contas,
}: {
  valor: RascunhoPagarFatura;
  onChange: (valor: RascunhoPagarFatura) => void;
  erros: Record<string, string>;
  idPrefixo: string;
  cartoes: ItemCartao[];
  contas: ItemConta[];
}) {
  const campoId = (campo: string) => `${idPrefixo}-${campo}`;
  const erroId = (campo: string) => `${idPrefixo}-erro-${campo}`;
  const opcoesContasPagamento: OpcaoSelect[] = [
    { valor: "", rotulo: "Conta padrão do cartão" },
    ...contas.map((conta) => ({ valor: conta.id, rotulo: conta.nome })),
  ];

  return (
    <div className="space-y-3">
      <UiField
        id={campoId("cartao")}
        label="Cartão"
        erro={erros.cartaoId}
        erroId={erroId("cartao")}
      >
        <UiSelect
          id={campoId("cartao")}
          value={valor.cartaoId}
          opcoes={opcoesComFallback(cartoes, valor.cartaoId, "Cartão")}
          searchable
          compacto
          erro={erros.cartaoId}
          erroId={erroId("cartao")}
          onChange={(v) => onChange({ ...valor, cartaoId: inteiroOuNulo(v) })}
        />
      </UiField>

      <div className="grid grid-cols-2 gap-3">
        <UiField
          id={campoId("competencia")}
          label="Competência"
          erro={erros.competencia}
          erroId={erroId("competencia")}
        >
          <UiInput
            id={campoId("competencia")}
            value={valor.competencia}
            onChange={(v) => onChange({ ...valor, competencia: String(v) })}
            type="month"
            erro={erros.competencia}
            erroId={erroId("competencia")}
          />
        </UiField>

        <UiField
          id={campoId("conta-pagamento")}
          label="Conta de pagamento"
          opcional
          erro={erros.contaPagamentoId}
          erroId={erroId("conta-pagamento")}
        >
          <UiSelect
            id={campoId("conta-pagamento")}
            value={valor.contaPagamentoId ?? ""}
            opcoes={opcoesContasPagamento}
            searchable
            compacto
            onChange={(v) => onChange({ ...valor, contaPagamentoId: inteiroOuNulo(v) })}
          />
        </UiField>
      </div>
    </div>
  );
}

export function AssistenteHitlCampos({
  rascunho,
  onAlterar,
  erros,
  modo,
  idPrefixo,
  contas,
  categorias,
  cartoes,
}: Props) {
  if (rascunho.acao === "criar_lancamento") {
    return (
      <CamposCriarLancamento
        valor={rascunho}
        onChange={onAlterar}
        erros={erros}
        modo={modo}
        idPrefixo={idPrefixo}
        contas={contas}
        categorias={categorias}
      />
    );
  }
  if (rascunho.acao === "pagar_lancamento") {
    return (
      <CamposPagarLancamento
        valor={rascunho}
        onChange={onAlterar}
        erros={erros}
        idPrefixo={idPrefixo}
      />
    );
  }
  return (
    <CamposPagarFatura
      valor={rascunho}
      onChange={onAlterar}
      erros={erros}
      idPrefixo={idPrefixo}
      cartoes={cartoes}
      contas={contas}
    />
  );
}
