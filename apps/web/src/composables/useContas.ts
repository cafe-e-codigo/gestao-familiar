import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ErroApi } from "@/api/http";
import { contas, type EdicaoConta, type EntradaConta, type ItemConta } from "@/api/modules/contas";
import { useInvalidacaoStore, invalidacao } from "@/stores/invalidacao";
import { toast } from "@/stores/toast";

/**
 * SPEC-UI §2.5 `/contas` — imune a `?m=` (saldo é sempre-agora).
 */
export function useContas() {
  const { token } = useInvalidacaoStore();
  const [itens, setItens] = useState<ItemConta[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const sequencia = useRef(0);

  const carregar = useCallback(async () => {
    const minhaVez = ++sequencia.current;
    setCarregando(true);
    setErro(null);
    try {
      const resposta = await contas.listar();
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

  const criar = useCallback(async (entrada: EntradaConta): Promise<ItemConta> => {
    const criada = await contas.criar(entrada);
    invalidacao.invalidar();
    return criada;
  }, []);

  const editar = useCallback(async (id: number, entrada: EdicaoConta): Promise<ItemConta> => {
    const atualizada = await contas.atualizar(id, entrada);
    invalidacao.invalidar();
    return atualizada;
  }, []);

  const excluir = useCallback(async (id: number): Promise<void> => {
    await contas.excluir(id);
    invalidacao.invalidar();
    toast.mostrar("Conta excluída.", "sucesso");
  }, []);

  const totalDisponivel = useMemo(
    () => itens.reduce((soma, conta) => soma + conta.saldoDisponivelCents, 0),
    [itens],
  );
  const totalProjetado = useMemo(
    () => itens.reduce((soma, conta) => soma + conta.saldoProjetadoCents, 0),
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
    totalDisponivel,
    totalProjetado,
  };
}
