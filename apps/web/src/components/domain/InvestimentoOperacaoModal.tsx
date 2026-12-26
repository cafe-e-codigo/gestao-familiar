import { useEffect, useState, type FormEvent } from "react";
import type {
  ClasseAtivoContrato,
  CriarOperacao,
  TipoOperacaoInvestimentoContrato,
} from "orcamento-familiar-contracts";
import type { ErroApi } from "@/api/http";
import { useDate } from "@/composables/useDate";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { MoneyValue } from "@/components/ui/MoneyValue";
import { Button } from "@/components/ui/button";
import { UiField } from "@/components/ui/UiField";
import { UiInput } from "@/components/ui/UiInput";
import { UiMoneyInput } from "@/components/ui/UiMoneyInput";
import { UiSelect, type OpcaoSelect } from "@/components/ui/UiSelect";

export interface AtivoOpcao {
  id: number;
  codigo: string;
  nome: string;
  classe: ClasseAtivoContrato;
}

const TIPOS_OPCOES: OpcaoSelect[] = [
  { valor: "compra", rotulo: "Compra (Ações / FIIs / Tesouro)" },
  { valor: "aporte", rotulo: "Aporte (Renda Fixa / Fundos)" },
  { valor: "venda", rotulo: "Venda" },
  { valor: "resgate", rotulo: "Resgate" },
  { valor: "provento", rotulo: "Provento (Dividendo / JCP / Cupom)" },
];

interface Props {
  aberto: boolean;
  ativos: AtivoOpcao[];
  ativoInicialId?: number | null;
  salvando?: boolean;
  erro?: ErroApi | null;
  onFechar: () => void;
  onSalvar: (payload: CriarOperacao) => void;
}

export function InvestimentoOperacaoModal({
  aberto,
  ativos,
  ativoInicialId = null,
  salvando = false,
  erro = null,
  onFechar,
  onSalvar,
}: Props) {
  const { hojeCalendario } = useDate();

  const [ativoId, setAtivoId] = useState<string | number>("");
  const [tipo, setTipo] = useState<TipoOperacaoInvestimentoContrato>("compra");
  const [data, setData] = useState(hojeCalendario());
  const [quantidadeTexto, setQuantidadeTexto] = useState("1");
  const [precoUnitarioCentavos, setPrecoUnitarioCentavos] = useState<number | null>(null);
  const [taxasCentavos, setTaxasCentavos] = useState<number | null>(0);
  const [erroLocal, setErroLocal] = useState<{
    ativoId?: string;
    quantidade?: string;
    preco?: string;
  }>({});

  useEffect(() => {
    if (!aberto) return;
    setErroLocal({});
    setAtivoId(ativoInicialId ?? ativos[0]?.id ?? "");
    setTipo("compra");
    setData(hojeCalendario());
    setQuantidadeTexto("1");
    setPrecoUnitarioCentavos(null);
    setTaxasCentavos(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, ativoInicialId]);

  const opcoesAtivos: OpcaoSelect[] = ativos.map((a) => ({
    valor: a.id,
    rotulo: `${a.codigo} — ${a.nome}`,
    descricao: a.classe,
  }));

  const quantidadeMicroCalculada = (() => {
    const num = Number(String(quantidadeTexto).replace(",", "."));
    if (!Number.isFinite(num) || num <= 0) return 0;
    return Math.round(num * 1_000_000);
  })();

  const valorTotalEstimadoCentavos = (() => {
    const preco = precoUnitarioCentavos ?? 0;
    const taxas = taxasCentavos ?? 0;
    const bruto = Math.round((quantidadeMicroCalculada / 1_000_000) * preco);
    return Math.max(0, bruto + taxas);
  })();

  function aoEnviar(evento: FormEvent) {
    evento.preventDefault();
    setErroLocal({});

    const encontrados: { ativoId?: string; quantidade?: string; preco?: string } = {};
    const ativoNum = Number(ativoId);
    if (!Number.isInteger(ativoNum) || ativoNum <= 0) {
      encontrados.ativoId = "Selecione um ativo.";
    }

    const quantidadeMicro = quantidadeMicroCalculada;
    if (quantidadeMicro <= 0) {
      encontrados.quantidade = "Informe uma quantidade maior que zero.";
    }

    const preco = precoUnitarioCentavos ?? 0;
    if (preco <= 0 && tipo !== "provento") {
      encontrados.preco = "Informe o preço unitário.";
    }

    if (encontrados.ativoId || encontrados.quantidade || encontrados.preco) {
      setErroLocal(encontrados);
      return;
    }

    const payload: CriarOperacao = {
      ativoId: ativoNum,
      tipo,
      data,
      quantidadeMicro,
      precoUnitarioCentavos: preco,
      taxasCentavos: taxasCentavos ?? 0,
      ...(valorTotalEstimadoCentavos > 0
        ? { valorTotalCentavos: valorTotalEstimadoCentavos }
        : {}),
    };

    onSalvar(payload);
  }

  const footer = (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Button variante="light" className="w-full sm:w-auto" onClick={onFechar}>
        Cancelar
      </Button>
      <Button
        tipo="submit"
        form="form-investimento-operacao"
        variante="dark"
        className="w-full sm:w-auto"
        carregando={salvando}
        bloqueado={ativos.length === 0}
      >
        Registrar operação
      </Button>
    </div>
  );

  return (
    <ModalDialog
      aberto={aberto}
      titulo="Registrar operação"
      eyebrow="Movimentação da carteira"
      onFechar={onFechar}
      footer={footer}
    >
      <form id="form-investimento-operacao" className="space-y-4" onSubmit={aoEnviar}>
        {erro && !erro.ehValidacao && (
          <div
            className="rounded-xl border-2 border-rose-400 bg-rose-100 px-3 py-2 text-xs font-bold text-rose-950"
            role="alert"
          >
            {erro.detail ?? "Não foi possível registrar a operação."}
          </div>
        )}

        <UiField id="op-ativo" label="Ativo" erro={erroLocal.ativoId}>
          <UiSelect
            id="op-ativo"
            value={ativoId}
            opcoes={opcoesAtivos}
            searchable
            placeholder="Selecione o ativo…"
            onChange={(v) => setAtivoId(v)}
          />
        </UiField>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <UiField id="op-tipo" label="Tipo de operação">
            <UiSelect
              id="op-tipo"
              value={tipo}
              opcoes={TIPOS_OPCOES}
              onChange={(v) => setTipo(v as TipoOperacaoInvestimentoContrato)}
            />
          </UiField>
          <UiField id="op-data" label="Data">
            <UiInput
              id="op-data"
              value={data}
              onChange={(v) => setData(String(v))}
              type="date"
              required
            />
          </UiField>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <UiField
            id="op-qtd"
            label="Quantidade"
            hint="Cotas, ações ou R$ 1,00 = 1"
            erro={erroLocal.quantidade}
          >
            <UiInput
              id="op-qtd"
              value={quantidadeTexto}
              onChange={(v) => setQuantidadeTexto(String(v))}
              inputMode="decimal"
              mono
              placeholder="10"
            />
          </UiField>
          <UiField id="op-preco" label="Preço unitário" erro={erroLocal.preco}>
            <UiMoneyInput
              id="op-preco"
              value={precoUnitarioCentavos}
              onChange={setPrecoUnitarioCentavos}
            />
          </UiField>
          <UiField id="op-taxas" label="Taxas / Corretagem" opcional>
            <UiMoneyInput id="op-taxas" value={taxasCentavos} onChange={setTaxasCentavos} />
          </UiField>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-zinc-900 bg-amber-100 px-3.5 py-3 sm:px-4">
          <span className="text-xs font-bold uppercase tracking-[.12em] text-zinc-700">
            Valor total calculado
          </span>
          <span className="text-base font-bold">
            <MoneyValue centavos={valorTotalEstimadoCentavos} />
          </span>
        </div>
      </form>
    </ModalDialog>
  );
}
