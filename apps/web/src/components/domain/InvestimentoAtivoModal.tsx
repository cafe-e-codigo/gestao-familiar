import { useEffect, useState, type FormEvent } from "react";
import type {
  AtivoCarteiraDTO,
  AtualizarAtivo,
  ClasseAtivoContrato,
  CriarAtivo,
  IndexadorAtivoContrato,
  MoedaAtivoContrato,
  PosicaoAtivoDTO,
} from "orcamento-familiar-contracts";
import type { ErroApi } from "@/api/http";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { Button } from "@/components/ui/button";
import { UiCheckbox } from "@/components/ui/UiCheckbox";
import { UiField } from "@/components/ui/UiField";
import { UiInput } from "@/components/ui/UiInput";
import { UiMoneyInput } from "@/components/ui/UiMoneyInput";
import { UiSelect, type OpcaoSelect } from "@/components/ui/UiSelect";

const CLASSES_OPCOES: OpcaoSelect[] = [
  { valor: "renda_fixa", rotulo: "Renda Fixa (CDB / LCI / LCA / Debênture)" },
  { valor: "tesouro_direto", rotulo: "Tesouro Direto" },
  { valor: "acao", rotulo: "Ação B3" },
  { valor: "fii", rotulo: "Fundo Imobiliário (FII)" },
  { valor: "etf", rotulo: "ETF" },
  { valor: "bdr", rotulo: "BDR" },
  { valor: "fundo", rotulo: "Fundo de Investimento" },
  { valor: "cripto", rotulo: "Criptoativo" },
  { valor: "exterior", rotulo: "Exterior" },
];

const INDEXADORES_OPCOES: OpcaoSelect[] = [
  { valor: "CDI", rotulo: "CDI (% do CDI)" },
  { valor: "SELIC", rotulo: "Selic" },
  { valor: "IPCA", rotulo: "IPCA + taxa (% a.a.)" },
  { valor: "PRE", rotulo: "Prefixado (% a.a.)" },
  { valor: "RV", rotulo: "Renda Variável (preço de mercado)" },
  { valor: "USD", rotulo: "Dólar (USD / PTAX)" },
];

const MOEDAS_OPCOES: OpcaoSelect[] = [
  { valor: "BRL", rotulo: "BRL (R$)" },
  { valor: "USD", rotulo: "USD (US$)" },
];

interface PresetAtivo {
  rotulo: string;
  codigo: string;
  nome: string;
  classe: ClasseAtivoContrato;
  indexador: IndexadorAtivoContrato;
  taxaPct: string;
  liquidezDias: string;
  cobertoFgc: boolean;
  moeda: MoedaAtivoContrato;
}

const PRESETS: PresetAtivo[] = [
  {
    rotulo: "CDB Liquidez Diária (% CDI)",
    codigo: "CDB-LIQ",
    nome: "CDB Liquidez Diária 100% CDI",
    classe: "renda_fixa",
    indexador: "CDI",
    taxaPct: "100",
    liquidezDias: "0",
    cobertoFgc: true,
    moeda: "BRL",
  },
  {
    rotulo: "LCI/LCA Isenta",
    codigo: "LCI-95CDI",
    nome: "LCI / LCA 95% CDI",
    classe: "renda_fixa",
    indexador: "CDI",
    taxaPct: "95",
    liquidezDias: "90",
    cobertoFgc: true,
    moeda: "BRL",
  },
  {
    rotulo: "Tesouro Selic",
    codigo: "LFT-2029",
    nome: "Tesouro Selic 2029",
    classe: "tesouro_direto",
    indexador: "SELIC",
    taxaPct: "0.10",
    liquidezDias: "1",
    cobertoFgc: false,
    moeda: "BRL",
  },
  {
    rotulo: "Tesouro IPCA+",
    codigo: "NTNB-2035",
    nome: "Tesouro IPCA+ 2035",
    classe: "tesouro_direto",
    indexador: "IPCA",
    taxaPct: "6.50",
    liquidezDias: "1",
    cobertoFgc: false,
    moeda: "BRL",
  },
  {
    rotulo: "Ação / FII / ETF B3",
    codigo: "",
    nome: "",
    classe: "acao",
    indexador: "RV",
    taxaPct: "0",
    liquidezDias: "2",
    cobertoFgc: false,
    moeda: "BRL",
  },
];

interface FormAtivo {
  codigo: string;
  nome: string;
  classe: ClasseAtivoContrato;
  indexador: IndexadorAtivoContrato;
  taxaPct: string;
  liquidezDias: string;
  dataVencimento: string;
  emissorNome: string;
  emissorCnpj: string;
  cobertoFgc: boolean;
  moeda: MoedaAtivoContrato;
  precoAtualCentavos: number | null;
}

const FORM_INICIAL: FormAtivo = {
  codigo: "",
  nome: "",
  classe: "renda_fixa",
  indexador: "CDI",
  taxaPct: "100",
  liquidezDias: "0",
  dataVencimento: "",
  emissorNome: "",
  emissorCnpj: "",
  cobertoFgc: true,
  moeda: "BRL",
  precoAtualCentavos: null,
};

interface Props {
  aberto: boolean;
  ativoEditando?: AtivoCarteiraDTO | null;
  posicaoFallback?: PosicaoAtivoDTO | null;
  salvando?: boolean;
  erro?: ErroApi | null;
  onFechar: () => void;
  onSalvar: (payload: CriarAtivo | AtualizarAtivo) => void;
}

export function InvestimentoAtivoModal({
  aberto,
  ativoEditando = null,
  posicaoFallback = null,
  salvando = false,
  erro = null,
  onFechar,
  onSalvar,
}: Props) {
  const [form, setForm] = useState<FormAtivo>(FORM_INICIAL);
  const [erroLocal, setErroLocal] = useState<{ codigo?: string; nome?: string }>({});

  const ehEdicao = Boolean(ativoEditando || posicaoFallback);

  function preencherDePreset(preset: PresetAtivo) {
    setForm((atual) => ({
      ...atual,
      codigo: preset.codigo,
      nome: preset.nome,
      classe: preset.classe,
      indexador: preset.indexador,
      taxaPct: preset.taxaPct,
      liquidezDias: preset.liquidezDias,
      cobertoFgc: preset.cobertoFgc,
      moeda: preset.moeda,
    }));
    setErroLocal({});
  }

  useEffect(() => {
    if (!aberto) return;
    setErroLocal({});
    if (ativoEditando) {
      const a = ativoEditando;
      setForm({
        codigo: a.codigo,
        nome: a.nome,
        classe: a.classe,
        indexador: a.indexador,
        taxaPct: (a.taxaContratadaBps / 100).toString(),
        liquidezDias: String(a.liquidezDias),
        dataVencimento: a.dataVencimento ?? "",
        emissorNome: a.emissorNome ?? "",
        emissorCnpj: a.emissorCnpj ?? "",
        cobertoFgc: a.cobertoFgc,
        moeda: a.moeda,
        precoAtualCentavos: a.precoAtualCentavos,
      });
      return;
    }
    if (posicaoFallback) {
      const p = posicaoFallback;
      setForm({
        codigo: p.codigo,
        nome: p.nome,
        classe: p.classe,
        indexador: p.indexador,
        taxaPct: p.indexador === "CDI" ? "100" : "0",
        liquidezDias: p.classe === "acao" || p.classe === "fii" || p.classe === "etf" ? "2" : "0",
        dataVencimento: "",
        emissorNome: "",
        emissorCnpj: "",
        cobertoFgc: p.classe === "renda_fixa",
        moeda: p.moeda,
        precoAtualCentavos: p.precoMedioCents > 0 ? p.precoMedioCents : null,
      });
      return;
    }
    const preset = PRESETS[0]!;
    setForm({
      ...FORM_INICIAL,
      codigo: preset.codigo,
      nome: preset.nome,
      classe: preset.classe,
      indexador: preset.indexador,
      taxaPct: preset.taxaPct,
      liquidezDias: preset.liquidezDias,
      cobertoFgc: preset.cobertoFgc,
      moeda: preset.moeda,
      dataVencimento: "",
      emissorNome: "",
      emissorCnpj: "",
      precoAtualCentavos: null,
    });
  }, [aberto, ativoEditando, posicaoFallback]);

  const labelTaxa = (() => {
    switch (form.indexador) {
      case "CDI":
        return "Percentual do CDI (%)";
      case "SELIC":
        return "Spread / % Selic";
      case "IPCA":
        return "Taxa real acima do IPCA (% a.a.)";
      case "PRE":
        return "Taxa prefixada (% a.a.)";
      default:
        return "Taxa contratada (%)";
    }
  })();

  const hintTaxa = (() => {
    if (form.indexador === "CDI") return "Ex.: 100 para 100% do CDI (10.000 bps).";
    if (form.indexador === "IPCA") return "Ex.: 6.50 para IPCA + 6,50% a.a. (650 bps).";
    if (form.indexador === "PRE") return "Ex.: 12.25 para 12,25% a.a. (1.225 bps).";
    return "Para Renda Variável ou USD, deixe 0.";
  })();

  function erroCampo(nome: "codigo" | "nome"): string | undefined {
    const local = erroLocal[nome];
    if (local) return local;
    return erro?.errosCampo.find((e) => e.field === nome)?.message;
  }

  function aoEnviar(evento: FormEvent) {
    evento.preventDefault();
    setErroLocal({});

    const codigo = form.codigo.trim().toUpperCase();
    const nome = form.nome.trim();
    const encontrados: { codigo?: string; nome?: string } = {};
    if (!codigo) encontrados.codigo = "Informe o código do ativo (ex.: PETR4, CDB-ITAU).";
    if (!nome) encontrados.nome = "Informe o nome do ativo.";
    if (encontrados.codigo || encontrados.nome) {
      setErroLocal(encontrados);
      return;
    }

    const taxaNum = Number(String(form.taxaPct).replace(",", "."));
    const taxaContratadaBps = Number.isFinite(taxaNum) ? Math.round(taxaNum * 100) : 0;
    const liqNum = Number.parseInt(String(form.liquidezDias), 10);
    const liquidezDias = Number.isFinite(liqNum) && liqNum >= 0 ? liqNum : 0;

    const payload: CriarAtivo = {
      codigo,
      nome,
      classe: form.classe,
      indexador: form.indexador,
      taxaContratadaBps,
      liquidezDias,
      dataVencimento: form.dataVencimento.trim() || null,
      emissorNome: form.emissorNome.trim() || null,
      emissorCnpj: form.emissorCnpj.trim() || null,
      cobertoFgc: form.cobertoFgc,
      moeda: form.moeda,
      precoAtualCentavos: form.precoAtualCentavos,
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
        form="form-investimento-ativo"
        variante="dark"
        className="w-full sm:w-auto"
        carregando={salvando}
      >
        {ehEdicao ? "Salvar alterações" : "Cadastrar ativo"}
      </Button>
    </div>
  );

  return (
    <ModalDialog
      aberto={aberto}
      titulo={ehEdicao ? "Editar ativo" : "Novo ativo na carteira"}
      eyebrow="Carteira de investimentos"
      onFechar={onFechar}
      footer={footer}
    >
      <form id="form-investimento-ativo" className="space-y-4" onSubmit={aoEnviar}>
        {!ehEdicao && (
          <div className="rounded-xl border-2 border-zinc-900 bg-amber-100 p-3">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-[.14em] text-zinc-800">
              Presets rápidos
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((preset) => (
                <button
                  key={preset.rotulo}
                  type="button"
                  className="min-h-[34px] rounded-lg border-2 border-zinc-900 bg-white px-2.5 py-1.5 text-left text-xs font-bold text-zinc-900 shadow-[2px_2px_0_0_#18181b] transition hover:bg-[#f2ede1]"
                  onClick={() => preencherDePreset(preset)}
                >
                  {preset.rotulo}
                </button>
              ))}
            </div>
          </div>
        )}

        {erro && !erro.ehValidacao && (
          <div
            className="rounded-xl border-2 border-rose-400 bg-rose-100 px-3 py-2 text-xs font-bold text-rose-950"
            role="alert"
          >
            {erro.detail ?? "Não foi possível salvar o ativo."}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <UiField id="ativo-codigo" label="Código / Ticker" erro={erroCampo("codigo")}>
            <UiInput
              id="ativo-codigo"
              value={form.codigo}
              onChange={(v) => setForm((f) => ({ ...f, codigo: String(v) }))}
              placeholder="Ex.: PETR4, CDB-ITAU"
              mono
              required
            />
          </UiField>
          <div className="sm:col-span-2">
            <UiField id="ativo-nome" label="Nome do ativo" erro={erroCampo("nome")}>
              <UiInput
                id="ativo-nome"
                value={form.nome}
                onChange={(v) => setForm((f) => ({ ...f, nome: String(v) }))}
                placeholder="Ex.: CDB Banco Itaú 100% CDI"
                required
              />
            </UiField>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <UiField id="ativo-classe" label="Classe">
            <UiSelect
              id="ativo-classe"
              value={form.classe}
              opcoes={CLASSES_OPCOES}
              onChange={(v) => setForm((f) => ({ ...f, classe: v as ClasseAtivoContrato }))}
            />
          </UiField>
          <UiField id="ativo-indexador" label="Indexador">
            <UiSelect
              id="ativo-indexador"
              value={form.indexador}
              opcoes={INDEXADORES_OPCOES}
              onChange={(v) =>
                setForm((f) => ({ ...f, indexador: v as IndexadorAtivoContrato }))
              }
            />
          </UiField>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <UiField id="ativo-taxa" label={labelTaxa} hint={hintTaxa}>
            <UiInput
              id="ativo-taxa"
              value={form.taxaPct}
              onChange={(v) => setForm((f) => ({ ...f, taxaPct: String(v) }))}
              inputMode="decimal"
              mono
              placeholder="100"
            />
          </UiField>
          <UiField id="ativo-liquidez" label="Liquidez (dias)" hint="0 = imediata / D+0">
            <UiInput
              id="ativo-liquidez"
              value={form.liquidezDias}
              onChange={(v) => setForm((f) => ({ ...f, liquidezDias: String(v) }))}
              type="number"
              min={0}
            />
          </UiField>
          <UiField id="ativo-moeda" label="Moeda">
            <UiSelect
              id="ativo-moeda"
              value={form.moeda}
              opcoes={MOEDAS_OPCOES}
              onChange={(v) => setForm((f) => ({ ...f, moeda: v as MoedaAtivoContrato }))}
            />
          </UiField>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <UiField id="ativo-vencimento" label="Vencimento" opcional>
            <UiInput
              id="ativo-vencimento"
              value={form.dataVencimento}
              onChange={(v) => setForm((f) => ({ ...f, dataVencimento: String(v) }))}
              type="date"
            />
          </UiField>
          <UiField
            id="ativo-preco-atual"
            label="Preço / PU atual manual"
            opcional
            hint="Opcional; B3/Tesouro atualizam na sincronização."
          >
            <UiMoneyInput
              id="ativo-preco-atual"
              value={form.precoAtualCentavos}
              onChange={(v) => setForm((f) => ({ ...f, precoAtualCentavos: v }))}
            />
          </UiField>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <UiField
            id="ativo-emissor"
            label="Instituição / Emissor"
            opcional
            hint="Usado no controle de FGC (R$ 250k)."
          >
            <UiInput
              id="ativo-emissor"
              value={form.emissorNome}
              onChange={(v) => setForm((f) => ({ ...f, emissorNome: String(v) }))}
              placeholder="Ex.: Banco Itaú, Nubank"
            />
          </UiField>
          <UiField id="ativo-cnpj" label="CNPJ do Emissor" opcional>
            <UiInput
              id="ativo-cnpj"
              value={form.emissorCnpj}
              onChange={(v) => setForm((f) => ({ ...f, emissorCnpj: String(v) }))}
              mono
              placeholder="00.000.000/0001-00"
            />
          </UiField>
        </div>

        <div className="pt-1">
          <UiCheckbox
            id="ativo-fgc"
            checked={form.cobertoFgc}
            onChange={(v) => setForm((f) => ({ ...f, cobertoFgc: v }))}
            label="Ativo coberto pelo FGC (teto R$ 250 mil/emissor e R$ 1 milhão global)"
          />
        </div>
      </form>
    </ModalDialog>
  );
}
