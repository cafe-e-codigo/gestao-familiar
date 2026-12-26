import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ErroApi } from "@/api/http";
import {
  lancamentos,
  type EdicaoLancamento,
  type EntradaLancamento,
  type EscopoSerieLancamento,
  type ItemLancamento,
  type OrdemLista,
  type StatusFiltro,
  type TipoMovimento,
} from "@/api/modules/lancamentos";
import { invalidacao, useInvalidacaoStore } from "@/stores/invalidacao";
import { toast } from "@/stores/toast";

export interface OpcoesLancamentos {
  pageSize?: number;
  status?: StatusFiltro;
  tipo?: TipoMovimento;
  m?: string;
  contaId?: number;
  habilitado?: boolean;
  order?: OrdemLista;
  incluirItensCartao?: boolean;
}

/**
 * SPEC-UI §5.2/§5.5 — lista de lançamentos:
 * - offset `pageSize=100`, ordem `order=data_desc`, "Carregar mais";
 * - INV-UI-1.3: toggle de pagamento otimista com snapshot; erro → rollback +
 *   re-fetch (fonte = servidor).
 */
export function useLancamentos(opcoes: OpcoesLancamentos = {}) {
  const pageSize = opcoes.pageSize ?? 100;
  const status = opcoes.status;
  const tipo = opcoes.tipo;
  const m = opcoes.m;
  const contaId = opcoes.contaId;
  const habilitado = opcoes.habilitado ?? true;
  const order = opcoes.order ?? "data_desc";
  const incluirItensCartao = opcoes.incluirItensCartao;
  const { token } = useInvalidacaoStore();

  const [itens, setItens] = useState<ItemLancamento[]>([]);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [carregando, setCarregando] = useState(habilitado);
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [erro, setErro] = useState<ErroApi | null>(null);

  const sequencia = useRef(0);
  const itensRef = useRef(itens);
  itensRef.current = itens;
  const totalRef = useRef(total);
  totalRef.current = total;
  const paginaRef = useRef(pagina);
  paginaRef.current = pagina;

  const carregar = useCallback(async () => {
    if (!habilitado) return;
    const minhaVez = ++sequencia.current;
    setCarregando(true);
    setErro(null);
    try {
      const resposta = await lancamentos.listar({
        page: 1,
        pageSize,
        status,
        tipo,
        m,
        contaId,
        order,
        incluirItensCartao,
      });
      if (minhaVez !== sequencia.current) return;
      setItens(resposta.itens);
      setTotal(resposta.total);
      setPagina(1);
    } catch (falha) {
      if (minhaVez !== sequencia.current) return;
      setItens([]);
      setErro(falha instanceof ErroApi ? falha : new ErroApi(0, null, true));
    } finally {
      if (minhaVez === sequencia.current) setCarregando(false);
    }
  }, [pageSize, status, tipo, m, contaId, order, incluirItensCartao, habilitado]);

  const carregarMais = useCallback(async () => {
    if (carregandoMais || itensRef.current.length >= totalRef.current) return;
    const minhaVez = sequencia.current;
    const proxima = paginaRef.current + 1;
    setCarregandoMais(true);
    try {
      const resposta = await lancamentos.listar({
        page: proxima,
        pageSize,
        status,
        tipo,
        m,
        contaId,
        order,
        incluirItensCartao,
      });
      if (minhaVez !== sequencia.current) return;
      setItens((atuais) => [...atuais, ...resposta.itens]);
      setTotal(resposta.total);
      setPagina(proxima);
    } catch (falha) {
      if (minhaVez !== sequencia.current) return;
      setErro(falha instanceof ErroApi ? falha : new ErroApi(0, null, true));
    } finally {
      setCarregandoMais(false);
    }
  }, [carregandoMais, pageSize, status, tipo, m, contaId, order, incluirItensCartao]);

  const criar = useCallback(async (entrada: EntradaLancamento): Promise<ItemLancamento> => {
    const criado = await lancamentos.criar(entrada);
    invalidacao.invalidar();
    return criado;
  }, []);

  const editar = useCallback(async (id: number, entrada: EdicaoLancamento): Promise<ItemLancamento> => {
    const atualizado = await lancamentos.atualizar(id, entrada);
    invalidacao.invalidar();
    return atualizado;
  }, []);

  const excluir = useCallback(async (id: number, escopo?: EscopoSerieLancamento): Promise<void> => {
    await lancamentos.excluir(id, escopo);
    invalidacao.invalidar();
    toast.mostrar(
      escopo === "proximos" ? "Lançamentos da série excluídos." : "Lançamento excluído.",
      "sucesso",
    );
  }, []);

  const alternarPagamento = useCallback(
    async (item: ItemLancamento, proximo: "pago" | "pendente") => {
      const anterior = { status: item.status, pagoEm: item.pagoEm };
      setItens((atuais) =>
        atuais.map((atual) =>
          atual.id === item.id ? { ...atual, status: proximo } : atual,
        ),
      );

      try {
        const atualizado =
          proximo === "pago"
            ? await lancamentos.pagar(item.id)
            : await lancamentos.desfazerPagamento(item.id);
        if (atualizado) {
          setItens((atuais) =>
            atuais.map((atual) =>
              atual.id === item.id
                ? { ...atual, status: atualizado.status, pagoEm: atualizado.pagoEm }
                : atual,
            ),
          );
        }
        invalidacao.invalidar();
        const mensagemSucesso =
          item.tipo === "entrada"
            ? proximo === "pago"
              ? "Lançamento marcado como recebido."
              : "Recebimento desfeito."
            : proximo === "pago"
              ? "Lançamento marcado como pago."
              : "Pagamento desfeito.";
        toast.mostrar(mensagemSucesso, "sucesso");
      } catch (falha) {
        setItens((atuais) =>
          atuais.map((atual) =>
            atual.id === item.id
              ? { ...atual, status: anterior.status, pagoEm: anterior.pagoEm }
              : atual,
          ),
        );
        await carregar();
        if (!(falha instanceof ErroApi) || !falha.ehSessaoExpirada) {
          toast.mostrar("Não foi possível atualizar o pagamento.", "erro");
        }
        throw falha;
      }
    },
    [carregar],
  );

  const pagar = useCallback(
    (item: ItemLancamento) => alternarPagamento(item, "pago"),
    [alternarPagamento],
  );
  const desfazerPagamento = useCallback(
    (item: ItemLancamento) => alternarPagamento(item, "pendente"),
    [alternarPagamento],
  );

  useEffect(() => {
    void carregar();
  }, [carregar, token]);

  const temMais = itens.length < total;
  const quantidade = itens.length;

  return useMemo(
    () => ({
      itens,
      total,
      pagina,
      carregando,
      carregandoMais,
      erro,
      temMais,
      quantidade,
      carregar,
      carregarMais,
      criar,
      editar,
      excluir,
      pagar,
      desfazerPagamento,
    }),
    [
      itens,
      total,
      pagina,
      carregando,
      carregandoMais,
      erro,
      temMais,
      quantidade,
      carregar,
      carregarMais,
      criar,
      editar,
      excluir,
      pagar,
      desfazerPagamento,
    ],
  );
}
