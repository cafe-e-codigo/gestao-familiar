import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ErroApi } from "@/api/http";
import {
  cartoes,
  type EdicaoCartao,
  type EntradaCartao,
  type ItemCartao,
} from "@/api/modules/cartoes";
import { invalidacao, useInvalidacaoStore } from "@/stores/invalidacao";
import { toast } from "@/stores/toast";

export function useCartoes() {
  const { token } = useInvalidacaoStore();
  const [itens, setItens] = useState<ItemCartao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const sequencia = useRef(0);

  const carregar = useCallback(async () => {
    const minhaVez = ++sequencia.current;
    setCarregando(true);
    setErro(null);
    try {
      const resposta = await cartoes.listar();
      if (minhaVez !== sequencia.current) return;
      setItens(resposta.itens);
    } catch (falha) {
      if (minhaVez !== sequencia.current) return;
      setItens([]);
      setErro(falha instanceof ErroApi ? falha : new ErroApi(0, null, true));
    } finally {
      if (minhaVez === sequencia.current) setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar, token]);

  const criar = useCallback(async (entrada: EntradaCartao): Promise<ItemCartao> => {
    const criado = await cartoes.criar(entrada);
    invalidacao.invalidar();
    return criado;
  }, []);

  const editar = useCallback(async (id: number, entrada: EdicaoCartao): Promise<ItemCartao> => {
    const atualizado = await cartoes.atualizar(id, entrada);
    invalidacao.invalidar();
    return atualizado;
  }, []);

  const excluir = useCallback(async (id: number): Promise<void> => {
    await cartoes.excluir(id);
    invalidacao.invalidar();
    toast.mostrar("Cartão excluído.", "sucesso");
  }, []);

  const limiteTotal = useMemo(
    () => itens.reduce((soma, c) => soma + (c.limiteCents ?? 0), 0),
    [itens],
  );
  const limiteDisponivelTotal = useMemo(
    () => itens.reduce((soma, c) => soma + (c.limiteDisponivelCents ?? 0), 0),
    [itens],
  );
  const faturasAtuaisTotal = useMemo(
    () =>
      itens.reduce(
        (soma, c) => soma + (c.faturaAtualPendenteCents ?? c.faturaAtualCents ?? 0),
        0,
      ),
    [itens],
  );

  return {
    itens,
    carregando,
    erro,
    carregar,
    criar,
    editar,
    excluir,
    limiteTotal,
    limiteDisponivelTotal,
    faturasAtuaisTotal,
  };
}
