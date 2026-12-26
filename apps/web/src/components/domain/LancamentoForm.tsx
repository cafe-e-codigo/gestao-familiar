import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ErroApi } from "@/api/http";
import type {
  EdicaoLancamento,
  EntradaLancamento,
  EscopoSerieLancamento,
  ItemLancamento,
} from "@/api/modules/lancamentos";
import type { ItemCategoria } from "@/api/modules/categorias";
import type { ItemConta } from "@/api/modules/contas";
import { useDate } from "@/composables/useDate";
import { Button } from "@/components/ui/button";
import { UiField } from "@/components/ui/UiField";
import { UiInput } from "@/components/ui/UiInput";
import { UiMoneyInput } from "@/components/ui/UiMoneyInput";
import { UiRadioGroup } from "@/components/ui/UiRadioGroup";
import { UiSelect } from "@/components/ui/UiSelect";
import { UiSwitch } from "@/components/ui/UiSwitch";

interface Props {
  modo: "novo" | "editar";
  item?: ItemLancamento | null;
  categorias: ItemCategoria[];
  contas: ItemConta[];
  falha?: ErroApi | null;
  salvando?: boolean;
  formId?: string;
  ocultarAcoes?: boolean;
  onSalvar: (entrada: EntradaLancamento | EdicaoLancamento) => void;
  onCancelar: () => void;
}

const FORMATADOR_BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function LancamentoForm({
  modo,
  item = null,
  categorias,
  contas,
  falha = null,
  salvando = false,
  formId,
  ocultarAcoes = false,
  onSalvar,
  onCancelar,
}: Props) {
  const { hojeCalendario } = useDate();

  const [tipo, setTipo] = useState<"entrada" | "saida">(
    item?.tipo === "entrada" ? "entrada" : "saida",
  );
  const [descricao, setDescricao] = useState(item?.descricao ?? "");
  const [valorCents, setValorCents] = useState<number | null>(item ? item.valorCents : null);
  const [categoriaId, setCategoriaId] = useState<number | null>(item?.categoria?.id ?? null);
  const [contaId, setContaId] = useState<number | null>(item?.conta?.id ?? null);
  const [dataVencimento, setDataVencimento] = useState(
    item?.dataVencimento ?? item?.data ?? hojeCalendario(),
  );
  const [data, setData] = useState(item?.data ?? hojeCalendario());
  const [repeticao, setRepeticao] = useState<"unico" | "recorrente" | "parcelado">("unico");
  const [quantidadeRepeticoesTexto, setQuantidadeRepeticoesTexto] = useState("2");
  const [modoValorParcelado, setModoValorParcelado] = useState<"total" | "parcela">("total");
  const [escopo, setEscopo] = useState<EscopoSerieLancamento>("unico");
  const [jaPago, setJaPago] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const descricaoRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTipo(item?.tipo === "entrada" ? "entrada" : "saida");
    setDescricao(item?.descricao ?? "");
    setValorCents(item ? item.valorCents : null);
    setCategoriaId(item?.categoria?.id ?? null);
    setContaId(item?.conta?.id ?? null);
    setDataVencimento(item?.dataVencimento ?? item?.data ?? hojeCalendario());
    setData(item?.data ?? hojeCalendario());
    setRepeticao("unico");
    setQuantidadeRepeticoesTexto("2");
    setModoValorParcelado("total");
    setEscopo("unico");
    setJaPago(false);
    setErros({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item]);

  useEffect(() => {
    descricaoRef.current?.focus();
  }, []);

  const opcoesTipoLancamento = [
    { valor: "saida", rotulo: "− Saída", tom: "rose" as const },
    { valor: "entrada", rotulo: "+ Entrada", tom: "mint" as const },
  ];
  const opcoesRepeticao = [
    { valor: "unico", rotulo: "Único" },
    { valor: "recorrente", rotulo: "Mensal" },
    { valor: "parcelado", rotulo: "Parcelado" },
  ];
  const opcoesModoParcelado = [
    { valor: "total", rotulo: "Valor total (dividir)" },
    { valor: "parcela", rotulo: "Valor da parcela" },
  ];
  const opcoesEscopoSerie = [
    { valor: "unico", rotulo: "Só este lançamento" },
    { valor: "proximos", rotulo: "Este e os próximos pendentes" },
  ];

  const rotuloJaPago = tipo === "entrada" ? "Já foi recebido" : "Já foi pago";
  const dicaJaPago =
    repeticao === "unico"
      ? tipo === "entrada"
        ? "Soma imediatamente no saldo disponível da conta."
        : "Desconta imediatamente do saldo disponível da conta."
      : tipo === "entrada"
        ? "Marca apenas a 1ª ocorrência como recebida."
        : "Marca apenas a 1ª parcela/ocorrência como paga.";

  const quantidadeRepeticoesNum = (() => {
    const n = Number(quantidadeRepeticoesTexto);
    return Number.isInteger(n) ? n : 0;
  })();

  const resumoParcelamento = useMemo(() => {
    if (modo !== "novo" || repeticao !== "parcelado") return "";
    const centavos = valorCents;
    const qtd = quantidadeRepeticoesNum;
    if (!centavos || centavos <= 0 || qtd < 2 || qtd > 120) return "";
    if (modoValorParcelado === "parcela") {
      return `${qtd}x de ${FORMATADOR_BRL.format(centavos / 100)} · Total: ${FORMATADOR_BRL.format(
        (centavos * qtd) / 100,
      )}`;
    }
    const porParcela = centavos / qtd / 100;
    return `${qtd}x de aprox. ${FORMATADOR_BRL.format(porParcela)} · Total: ${FORMATADOR_BRL.format(
      centavos / 100,
    )}`;
  }, [modo, repeticao, valorCents, quantidadeRepeticoesNum, modoValorParcelado]);

  const opcoesCategorias = categorias.map((c) => ({ valor: c.id, rotulo: c.nome }));
  const opcoesContas = contas.map((c) => ({ valor: c.id, rotulo: c.nome }));

  const errosDeServidor: Record<string, string> = {};
  for (const campo of falha?.errosCampo ?? []) {
    errosDeServidor[campo.field] = campo.message;
  }

  function erroDe(campo: string): string | undefined {
    return errosDeServidor[campo] ?? erros[campo];
  }

  function validar(): boolean {
    const encontrados: Record<string, string> = {};

    if (!descricao.trim()) encontrados.descricao = "Informe uma descrição.";
    else if (descricao.trim().length > 120)
      encontrados.descricao = "Máximo de 120 caracteres.";
    if (!contaId) encontrados.contaId = "Selecione a conta.";
    if (!categoriaId) encontrados.categoriaId = "Selecione a categoria.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataVencimento))
      encontrados.dataVencimento = "Informe a data de vencimento no formato dia/mês/ano.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data))
      encontrados.data = "Informe a data do lançamento no formato dia/mês/ano.";
    if (valorCents === null || valorCents <= 0)
      encontrados.valorCents = "Informe um valor maior que zero (ex.: 486,32).";
    if (modo === "novo" && repeticao !== "unico") {
      const qtd = quantidadeRepeticoesNum;
      if (qtd < 2 || qtd > 120) {
        encontrados.quantidadeRepeticoes = "Informe uma quantidade entre 2 e 120.";
      }
      const centavos = valorCents;
      if (
        repeticao === "parcelado" &&
        modoValorParcelado === "total" &&
        centavos !== null &&
        qtd >= 2 &&
        centavos < qtd
      ) {
        encontrados.valorCents = "O valor total deve ser de pelo menos 1 centavo por parcela.";
      }
    }

    setErros(encontrados);
    return Object.keys(encontrados).length === 0;
  }

  function submeter(evento: FormEvent) {
    evento.preventDefault();
    if (!validar()) {
      setTimeout(() => {
        document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
      }, 0);
      return;
    }

    const conta = contaId;
    const categoria = categoriaId;
    const centavos = valorCents;
    if (conta === null || categoria === null || centavos === null || centavos <= 0) return;

    const base = {
      tipo,
      descricao: descricao.trim(),
      valorCents: centavos,
      data,
      dataVencimento,
      contaId: conta,
      categoriaId: categoria,
    };

    if (modo === "editar") {
      const edicao: EdicaoLancamento = item?.serieId ? { ...base, escopo } : base;
      onSalvar(edicao);
      return;
    }

    const entrada: EntradaLancamento = {
      ...(repeticao === "unico"
        ? base
        : repeticao === "recorrente"
          ? { ...base, repeticao: "recorrente" as const, quantidadeRepeticoes: quantidadeRepeticoesNum }
          : {
              ...base,
              repeticao: "parcelado" as const,
              quantidadeRepeticoes: quantidadeRepeticoesNum,
              modoValorParcelado,
            }),
      ...(jaPago ? { jaPago: true } : {}),
    };

    onSalvar(entrada);
  }

  let mostrarErroGeral = "";
  if (falha) {
    const temErroDeCampo = falha.errosCampo.length > 0 || Object.keys(erros).length > 0;
    if (!temErroDeCampo) {
      if (falha.ehRede || falha.status >= 500)
        mostrarErroGeral = "Falha do servidor. Tente novamente em instantes.";
      else mostrarErroGeral = falha.detail ?? "Não foi possível salvar.";
    }
  }

  return (
    <form id={formId} noValidate className="space-y-4" onSubmit={submeter}>
      <UiRadioGroup
        value={tipo}
        onChange={(v) => setTipo(v as "entrada" | "saida")}
        opcoes={opcoesTipoLancamento}
        variante="pills"
        colunas={2}
        ariaLabel="Tipo do lançamento"
      />

      <UiField
        id="lancamento-descricao"
        label="Descrição"
        erro={erroDe("descricao")}
        erroId="erro-descricao"
      >
        <UiInput
          id="lancamento-descricao"
          inputRef={descricaoRef}
          value={descricao}
          onChange={(v) => setDescricao(String(v))}
          type="text"
          maxLength={120}
          autoComplete="off"
          required
          erro={erroDe("descricao")}
          erroId="erro-descricao"
        />
      </UiField>

      <UiField
        id="lancamento-valor"
        label="Valor"
        erro={erroDe("valorCents")}
        erroId="erro-valor"
      >
        <UiMoneyInput
          id="lancamento-valor"
          value={valorCents}
          onChange={setValorCents}
          required
          erro={erroDe("valorCents")}
          erroId="erro-valor"
        />
      </UiField>

      <div className="grid gap-4 sm:grid-cols-2">
        <UiField
          id="lancamento-categoria"
          label="Categoria"
          erro={erroDe("categoriaId")}
          erroId="erro-categoria"
        >
          <UiSelect
            id="lancamento-categoria"
            value={categoriaId}
            opcoes={opcoesCategorias}
            searchable
            erro={erroDe("categoriaId")}
            erroId="erro-categoria"
            onChange={(v) => setCategoriaId(Number(v))}
          />
        </UiField>

        <div>
          <UiField
            id="lancamento-conta"
            label="Conta"
            erro={erroDe("contaId")}
            erroId="erro-conta"
          >
            <UiSelect
              id="lancamento-conta"
              value={contaId}
              opcoes={opcoesContas}
              searchable
              erro={erroDe("contaId")}
              erroId="erro-conta"
              onChange={(v) => setContaId(Number(v))}
            />
          </UiField>
          {!erroDe("contaId") && contas.length === 0 && (
            <p className="mt-1 text-xs text-zinc-600">
              Nenhuma conta cadastrada.{" "}
              <Link to="/contas" className="font-bold underline underline-offset-2">
                Criar conta
              </Link>
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <UiField
          id="lancamento-vencimento"
          label="Data de vencimento"
          erro={erroDe("dataVencimento")}
          erroId="erro-vencimento"
        >
          <UiInput
            id="lancamento-vencimento"
            value={dataVencimento}
            onChange={(v) => setDataVencimento(String(v))}
            type="date"
            required
            erro={erroDe("dataVencimento")}
            erroId="erro-vencimento"
          />
        </UiField>

        <UiField
          id="lancamento-data"
          label="Data do lançamento"
          erro={erroDe("data")}
          erroId="erro-data"
        >
          <UiInput
            id="lancamento-data"
            value={data}
            onChange={(v) => setData(String(v))}
            type="date"
            required
            erro={erroDe("data")}
            erroId="erro-data"
          />
        </UiField>
      </div>

      {modo === "novo" && (
        <div className="rounded-xl border-2 border-zinc-900 bg-[#faf7f0] px-3.5 py-3">
          <UiSwitch id="lancamento-ja-pago" checked={jaPago} onChange={setJaPago} label={rotuloJaPago} />
          <p className="mt-1 text-[11px] font-medium text-zinc-600">{dicaJaPago}</p>
        </div>
      )}

      {modo === "novo" ? (
        <div className="space-y-3 rounded-xl border-2 border-zinc-200 bg-zinc-50 p-3">
          <UiField id="lancamento-repeticao" label="Repetição">
            <UiRadioGroup
              value={repeticao}
              onChange={(v) => setRepeticao(v as "unico" | "recorrente" | "parcelado")}
              opcoes={opcoesRepeticao}
              variante="pills"
              colunas={3}
              ariaLabel="Repetição do lançamento"
            />
          </UiField>

          {repeticao !== "unico" && (
            <div
              className={`grid gap-3 ${
                repeticao === "parcelado" ? "sm:grid-cols-[8.5rem_1fr]" : "max-w-[11rem]"
              }`}
            >
              <UiField
                id="lancamento-qtd-repeticoes"
                label={repeticao === "recorrente" ? "Repetir por (meses)" : "Qtd. parcelas"}
                erro={erroDe("quantidadeRepeticoes")}
                erroId="erro-qtd-repeticoes"
              >
                <UiInput
                  id="lancamento-qtd-repeticoes"
                  value={quantidadeRepeticoesTexto}
                  onChange={(v) => setQuantidadeRepeticoesTexto(String(v))}
                  type="number"
                  min={2}
                  max={120}
                  mono
                  required
                  erro={erroDe("quantidadeRepeticoes")}
                  erroId="erro-qtd-repeticoes"
                />
              </UiField>

              {repeticao === "parcelado" && (
                <UiField id="lancamento-modo-parcelado" label="Valor informado é">
                  <UiRadioGroup
                    value={modoValorParcelado}
                    onChange={(v) => setModoValorParcelado(v as "total" | "parcela")}
                    opcoes={opcoesModoParcelado}
                    variante="pills"
                    colunas={2}
                    ariaLabel="Modo de cálculo das parcelas"
                  />
                </UiField>
              )}
            </div>
          )}

          {resumoParcelamento && (
            <p className="font-mono-num text-xs font-bold text-zinc-700">{resumoParcelamento}</p>
          )}
        </div>
      ) : item?.serieId ? (
        <div className="space-y-2 rounded-xl border-2 border-zinc-200 bg-zinc-50 p-3">
          <UiField id="lancamento-escopo-serie" label="Aplicar alterações em">
            <UiRadioGroup
              value={escopo}
              onChange={(v) => setEscopo(v as EscopoSerieLancamento)}
              opcoes={opcoesEscopoSerie}
              variante="pills"
              colunas={2}
              ariaLabel="Escopo da alteração na série"
            />
          </UiField>
          <p className="text-[11px] font-medium text-zinc-600">
            Lançamentos já pagos nunca são alterados.
          </p>
        </div>
      ) : null}

      {mostrarErroGeral && (
        <p
          className="rounded-xl border-2 border-rose-500 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
          role="alert"
        >
          {mostrarErroGeral}
        </p>
      )}

      {!ocultarAcoes && (
        <div className="flex flex-wrap justify-end gap-3 pt-1">
          <Button variante="light" tipo="button" onClick={onCancelar}>
            Cancelar
          </Button>
          <Button variante="dark" tipo="submit" carregando={salvando}>
            {modo === "novo" ? "Salvar lançamento" : "Salvar alterações"}
          </Button>
        </div>
      )}
    </form>
  );
}
