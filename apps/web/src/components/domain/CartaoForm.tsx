import { useEffect, useState, type FormEvent } from "react";
import { ErroApi } from "@/api/http";
import type { EntradaCartao, ItemCartao } from "@/api/modules/cartoes";
import type { ItemConta } from "@/api/modules/contas";
import { Button } from "@/components/ui/button";
import { UiField } from "@/components/ui/UiField";
import { UiInput } from "@/components/ui/UiInput";
import { UiMoneyInput } from "@/components/ui/UiMoneyInput";
import { UiSelect } from "@/components/ui/UiSelect";

const BANDEIRAS: Array<{ valor: string; rotulo: string }> = [
  { valor: "mastercard", rotulo: "Mastercard" },
  { valor: "visa", rotulo: "Visa" },
  { valor: "elo", rotulo: "Elo" },
  { valor: "amex", rotulo: "American Express" },
  { valor: "hipercard", rotulo: "Hipercard" },
  { valor: "loja", rotulo: "Cartão de loja / Private Label" },
  { valor: "outro", rotulo: "Outro" },
  { valor: "__personalizada__", rotulo: "Outra bandeira (digitar)…" },
];
const PRESETS_BANDEIRA = new Set(
  BANDEIRAS.map((b) => b.valor).filter((v) => v !== "__personalizada__"),
);

function resolverBandeiraInicial(valor?: string | null): { preset: string; personalizada: string } {
  if (!valor) return { preset: "mastercard", personalizada: "" };
  if (PRESETS_BANDEIRA.has(valor)) return { preset: valor, personalizada: "" };
  return { preset: "__personalizada__", personalizada: valor };
}

interface Props {
  modo: "novo" | "editar";
  cartao?: ItemCartao | null;
  contas: ItemConta[];
  falha?: ErroApi | null;
  salvando?: boolean;
  formId?: string;
  ocultarAcoes?: boolean;
  onSalvar: (entrada: EntradaCartao) => void;
  onCancelar: () => void;
}

export function CartaoForm({
  modo,
  cartao = null,
  contas,
  falha = null,
  salvando = false,
  formId,
  ocultarAcoes = false,
  onSalvar,
  onCancelar,
}: Props) {
  const inicialBandeira = resolverBandeiraInicial(cartao?.bandeira);
  const [nome, setNome] = useState(cartao?.nome ?? "");
  const [bandeira, setBandeira] = useState<string>(inicialBandeira.preset);
  const [bandeiraPersonalizada, setBandeiraPersonalizada] = useState(inicialBandeira.personalizada);
  const [ultimosDigitos, setUltimosDigitos] = useState(cartao?.ultimosDigitos ?? "");
  const [limiteCents, setLimiteCents] = useState<number | null>(
    cartao ? cartao.limiteCents : null,
  );
  const [diaFechamento, setDiaFechamento] = useState(cartao?.diaFechamento ?? 5);
  const [contaPagamentoId, setContaPagamentoId] = useState<number | null>(
    cartao?.contaPagamentoId ?? contas[0]?.id ?? null,
  );
  const [erros, setErros] = useState<Record<string, string>>({});

  useEffect(() => {
    const b = resolverBandeiraInicial(cartao?.bandeira);
    setNome(cartao?.nome ?? "");
    setBandeira(b.preset);
    setBandeiraPersonalizada(b.personalizada);
    setUltimosDigitos(cartao?.ultimosDigitos ?? "");
    setLimiteCents(cartao ? cartao.limiteCents : null);
    setDiaFechamento(cartao?.diaFechamento ?? 5);
    setContaPagamentoId(cartao?.contaPagamentoId ?? contas[0]?.id ?? null);
    setErros({});
  }, [cartao]);

  const opcoesBandeira = BANDEIRAS.map((b) => ({ valor: b.valor, rotulo: b.rotulo }));
  const opcoesContas = contas.map((c) => ({ valor: c.id, rotulo: c.nome }));

  function erroDe(campo: string): string | undefined {
    const srv = falha?.errosCampo.find((e) => e.field === campo)?.message;
    return srv ?? erros[campo];
  }

  function submeter(evento: FormEvent) {
    evento.preventDefault();
    const encontrados: Record<string, string> = {};
    if (!nome.trim()) encontrados.nome = "Informe o nome do cartão.";
    const bandeiraFinal =
      bandeira === "__personalizada__" ? bandeiraPersonalizada.trim() : bandeira;
    if (!bandeiraFinal) {
      encontrados.bandeira = "Informe o nome da bandeira ou emissor.";
    }
    if (!/^\d{4}$/.test(ultimosDigitos.trim())) {
      encontrados.ultimosDigitos = "Informe exatamente os 4 últimos dígitos.";
    }
    const limite = limiteCents;
    if (limite === null || limite <= 0) {
      encontrados.limiteCents = "Informe um limite maior que zero.";
    }
    if (diaFechamento < 1 || diaFechamento > 31) {
      encontrados.diaFechamento = "Dia entre 1 e 31.";
    }
    if (!contaPagamentoId) encontrados.contaPagamentoId = "Selecione a conta de pagamento.";

    setErros(encontrados);
    if (
      Object.keys(encontrados).length > 0 ||
      limite === null ||
      limite <= 0 ||
      !contaPagamentoId
    ) {
      return;
    }

    onSalvar({
      nome: nome.trim(),
      bandeira: bandeiraFinal,
      ultimosDigitos: ultimosDigitos.trim(),
      limiteCents: limite,
      diaFechamento: Number(diaFechamento),
      contaPagamentoId,
    });
  }

  return (
    <form id={formId} noValidate className="space-y-4" onSubmit={submeter}>
      <UiField
        id="cartao-nome"
        label="Nome do cartão"
        erro={erroDe("nome")}
        erroId="erro-cartao-nome"
      >
        <UiInput
          id="cartao-nome"
          value={nome}
          onChange={(v) => setNome(String(v))}
          type="text"
          placeholder="Ex.: Nubank Ultravioleta"
          erro={erroDe("nome")}
          erroId="erro-cartao-nome"
        />
      </UiField>

      <div className="grid gap-4 sm:grid-cols-2">
        <UiField id="cartao-bandeira" label="Bandeira">
          <UiSelect
            id="cartao-bandeira"
            value={bandeira}
            opcoes={opcoesBandeira}
            onChange={(v) => setBandeira(String(v))}
          />
        </UiField>

        <UiField
          id="cartao-digitos"
          label="Últimos 4 dígitos"
          erro={erroDe("ultimosDigitos")}
          erroId="erro-cartao-digitos"
        >
          <UiInput
            id="cartao-digitos"
            value={ultimosDigitos}
            onChange={(v) => setUltimosDigitos(String(v))}
            type="text"
            inputMode="numeric"
            maxLength={4}
            placeholder="4821"
            mono
            erro={erroDe("ultimosDigitos")}
            erroId="erro-cartao-digitos"
          />
        </UiField>
      </div>

      {bandeira === "__personalizada__" && (
        <UiField
          id="cartao-bandeira-custom"
          label="Nome da bandeira ou emissor"
          erro={erroDe("bandeira")}
          erroId="erro-cartao-bandeira-custom"
        >
          <UiInput
            id="cartao-bandeira-custom"
            value={bandeiraPersonalizada}
            onChange={(v) => setBandeiraPersonalizada(String(v))}
            type="text"
            maxLength={40}
            placeholder="Ex.: Tenda Atacado, VoxCred, Credsystem"
            erro={erroDe("bandeira")}
            erroId="erro-cartao-bandeira-custom"
          />
        </UiField>
      )}

      <UiField
        id="cartao-limite"
        label="Limite total"
        erro={erroDe("limiteCents")}
        erroId="erro-cartao-limite"
      >
        <UiMoneyInput
          id="cartao-limite"
          value={limiteCents}
          onChange={setLimiteCents}
          placeholder="5.000,00"
          required
          erro={erroDe("limiteCents")}
          erroId="erro-cartao-limite"
        />
      </UiField>

      <UiField
        id="cartao-fechamento"
        label="Dia de fechamento da fatura"
        hint="O vencimento exato é lido automaticamente em cada fatura importada."
        erro={erroDe("diaFechamento")}
        erroId="erro-cartao-fechamento"
      >
        <UiInput
          id="cartao-fechamento"
          value={diaFechamento}
          onChange={(v) => setDiaFechamento(Number(v))}
          type="number"
          min={1}
          max={31}
          erro={erroDe("diaFechamento")}
          erroId="erro-cartao-fechamento"
        />
      </UiField>

      <UiField
        id="cartao-conta"
        label="Conta de pagamento da fatura"
        erro={erroDe("contaPagamentoId")}
        erroId="erro-cartao-conta"
      >
        <UiSelect
          id="cartao-conta"
          value={contaPagamentoId}
          opcoes={opcoesContas}
          searchable
          erro={erroDe("contaPagamentoId")}
          erroId="erro-cartao-conta"
          onChange={(v) => setContaPagamentoId(Number(v))}
        />
      </UiField>

      {falha && falha.errosCampo.length === 0 && (
        <p
          className="rounded-xl border-2 border-rose-500 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
          role="alert"
        >
          {falha.detail ?? "Não foi possível salvar o cartão."}
        </p>
      )}

      {!ocultarAcoes && (
        <div className="flex flex-wrap justify-end gap-3 pt-1">
          <Button variante="light" onClick={onCancelar}>
            Cancelar
          </Button>
          <Button variante="dark" tipo="submit" carregando={salvando}>
            {modo === "editar" ? "Salvar alterações" : "Criar cartão"}
          </Button>
        </div>
      )}
    </form>
  );
}
