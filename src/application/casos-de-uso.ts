/**
 * Casos de uso — classes puras com portas no construtor (nenhuma é
 * `@Injectable` — R4/D5; binding via `useFactory` no composition root).
 * Só casos de uso escrevem estado (ADR-07, seam de mutação).
 */
import {
  AutenticacaoFalhouError,
  CATEGORIAS_PADRAO,
  Categoria,
  Competencia,
  Conta,
  Data,
  Lancamento,
  NOME_USUARIO_PADRAO,
  NaoEncontradoError,
} from "../domain";
import type { Ator } from "./ator";
import type {
  CriarCategoriaCmd,
  AtualizarCategoriaCmd,
  CriarContaCmd,
  AtualizarContaCmd,
  ListarLancamentosCmd,
  LoginCmd,
  PrimeiroAcessoCmd,
  RegistrarLancamentoCmd,
} from "./comandos";
import type {
  AuthGateway,
  CategoriaRepositorio,
  Clock,
  ContaComSaldos,
  ContaRepositorio,
  LancamentoRepositorio,
  LinhaLancamentoLista,
  Paginacao,
  ResumoDoMes,
} from "./portas";

/** Sessão criada — o adaptador HTTP vira cookie `sessao` (HttpOnly, 7 dias). */
export interface SessaoCriada {
  token: string;
  expiraEm: string;
}

export class AuthCasos {
  constructor(
    private readonly gateway: AuthGateway,
    private readonly relogio: Clock,
  ) {}

  async status(): Promise<{ configurado: boolean }> {
    return { configurado: await this.gateway.configurado() };
  }

  /** One-shot INC-7: usuário + 8 categorias na MESMA transação + login automático (SPEC-UI §2.4). */
  async primeiroAcesso(cmd: PrimeiroAcessoCmd): Promise<SessaoCriada> {
    await this.gateway.criarUsuarioComCategorias(
      NOME_USUARIO_PADRAO,
      cmd.senha,
      CATEGORIAS_PADRAO,
    );
    const sessao = await this.gateway.login(NOME_USUARIO_PADRAO, cmd.senha);
    if (sessao === null) {
      throw new AutenticacaoFalhouError();
    }
    return { token: sessao.token, expiraEm: sessao.expiraEm };
  }

  async login(cmd: LoginCmd): Promise<SessaoCriada> {
    const sessao = await this.gateway.login(cmd.usuario, cmd.senha);
    if (sessao === null) {
      throw new AutenticacaoFalhouError();
    }
    return { token: sessao.token, expiraEm: sessao.expiraEm };
  }

  /** Usado pelo guard: 401 genérico quando não há sessão válida. */
  async verificarSessao(token: string): Promise<Ator> {
    const sessao = await this.gateway.sessao(token);
    if (sessao === null) {
      throw new AutenticacaoFalhouError("sessão expirada ou inválida");
    }
    return { usuarioId: sessao.usuarioId };
  }

  async sessao(token: string): Promise<{ autenticado: true }> {
    await this.verificarSessao(token);
    return { autenticado: true };
  }

  async logout(token: string): Promise<void> {
    await this.gateway.logout(token);
  }

  /** Instante "agora" para o adaptador de cookie (`expires`). */
  agora(): string {
    return this.relogio.agora();
  }
}

export class ContasCasos {
  constructor(
    private readonly contas: ContaRepositorio,
    private readonly relogio: Clock,
  ) {}

  async listar(ator: Ator, paginacao: Paginacao): Promise<{ itens: ContaComSaldos[]; total: number }> {
    return this.contas.listar(ator.usuarioId, paginacao);
  }

  async criar(ator: Ator, cmd: CriarContaCmd): Promise<ContaComSaldos> {
    const conta = Conta.criar(
      {
        usuarioId: ator.usuarioId,
        nome: cmd.nome,
        tipo: cmd.tipo,
        saldoInicialCents: cmd.saldoInicialCents,
      },
      this.relogio.agora(),
    );
    const id = await this.contas.inserir(conta);
    const criada = await this.contas.buscar(ator.usuarioId, id);
    if (criada === null) throw new NaoEncontradoError("Conta");
    return criada;
  }

  async atualizar(ator: Ator, cmd: AtualizarContaCmd): Promise<ContaComSaldos> {
    const atual = await this.contas.buscar(ator.usuarioId, cmd.id);
    if (atual === null) throw new NaoEncontradoError("Conta");
    const editada = atual.conta.editar(
      { nome: cmd.nome, tipo: cmd.tipo, saldoInicialCents: cmd.saldoInicialCents },
      this.relogio.agora(),
    );
    await this.contas.atualizar(editada);
    const depois = await this.contas.buscar(ator.usuarioId, cmd.id);
    if (depois === null) throw new NaoEncontradoError("Conta");
    return depois;
  }

  async remover(ator: Ator, id: number): Promise<void> {
    await this.contas.remover(ator.usuarioId, id);
  }
}

export class CategoriasCasos {
  constructor(
    private readonly categorias: CategoriaRepositorio,
    private readonly relogio: Clock,
  ) {}

  async listar(ator: Ator, paginacao: Paginacao): Promise<{ itens: Categoria[]; total: number }> {
    return this.categorias.listar(ator.usuarioId, paginacao);
  }

  async criar(ator: Ator, cmd: CriarCategoriaCmd): Promise<Categoria> {
    const categoria = Categoria.criar(
      { usuarioId: ator.usuarioId, nome: cmd.nome },
      this.relogio.agora(),
    );
    const id = await this.categorias.inserir(categoria);
    const criada = await this.categorias.buscar(ator.usuarioId, id);
    if (criada === null) throw new NaoEncontradoError("Categoria");
    return criada;
  }

  async atualizar(ator: Ator, cmd: AtualizarCategoriaCmd): Promise<Categoria> {
    const atual = await this.categorias.buscar(ator.usuarioId, cmd.id);
    if (atual === null) throw new NaoEncontradoError("Categoria");
    const editada = atual.editar(cmd.nome, this.relogio.agora());
    await this.categorias.atualizar(editada);
    return editada;
  }

  async remover(ator: Ator, id: number): Promise<void> {
    await this.categorias.remover(ator.usuarioId, id);
  }
}

export class LancamentosCasos {
  constructor(
    private readonly lancamentos: LancamentoRepositorio,
    private readonly relogio: Clock,
  ) {}

  async listar(
    ator: Ator,
    cmd: ListarLancamentosCmd,
  ): Promise<{ itens: LinhaLancamentoLista[]; total: number }> {
    return this.lancamentos.listar({
      ownerId: ator.usuarioId,
      page: cmd.page,
      pageSize: cmd.pageSize,
      ordem: cmd.ordem,
      status: cmd.status,
      competencia: cmd.m,
    });
  }

  async criar(ator: Ator, cmd: RegistrarLancamentoCmd): Promise<LinhaLancamentoLista> {
    const lancamento = Lancamento.criar(
      { usuarioId: ator.usuarioId, ...cmd },
      this.relogio.agora(),
    );
    const id = await this.lancamentos.inserir(lancamento);
    return this.buscarParaLista(ator, id);
  }

  async atualizar(
    ator: Ator,
    id: number,
    cmd: RegistrarLancamentoCmd,
  ): Promise<LinhaLancamentoLista> {
    const atual = await this.lancamentos.buscar(ator.usuarioId, id);
    if (atual === null) throw new NaoEncontradoError("Lançamento");
    const editado = atual.editar({ usuarioId: ator.usuarioId, ...cmd }, this.relogio.agora());
    await this.lancamentos.atualizar(editado);
    return this.buscarParaLista(ator, id);
  }

  async remover(ator: Ator, id: number): Promise<void> {
    const atual = await this.lancamentos.buscar(ator.usuarioId, id);
    if (atual === null) throw new NaoEncontradoError("Lançamento");
    atual.garantirExclusivel();
    await this.lancamentos.remover(ator.usuarioId, id);
  }

  async pagar(ator: Ator, id: number): Promise<LinhaLancamentoLista> {
    return this.transicao(ator, id, (l, agora) => l.pagar(agora));
  }

  async desfazerPagamento(ator: Ator, id: number): Promise<LinhaLancamentoLista> {
    return this.transicao(ator, id, (l, agora) => l.desfazerPagamento(agora));
  }

  private async transicao(
    ator: Ator,
    id: number,
    aplicar: (lancamento: Lancamento, agoraIso: string) => Lancamento,
  ): Promise<LinhaLancamentoLista> {
    const atual = await this.lancamentos.buscar(ator.usuarioId, id);
    if (atual === null) throw new NaoEncontradoError("Lançamento");
    const transicionado = aplicar(atual, this.relogio.agora());
    await this.lancamentos.atualizar(transicionado);
    return this.buscarParaLista(ator, id);
  }

  private async buscarParaLista(ator: Ator, id: number): Promise<LinhaLancamentoLista> {
    const linha = await this.lancamentos.buscarParaLista(ator.usuarioId, id);
    if (linha === null) throw new NaoEncontradoError("Lançamento");
    return linha;
  }
}

/** `GET /relatorios/resumo` — leitura pura (§8); sem `m`, o mês vem do Clock. */
export class RelatoriosCasos {
  constructor(
    private readonly lancamentos: LancamentoRepositorio,
    private readonly relogio: Clock,
  ) {}

  async resumo(ator: Ator, m?: string): Promise<ResumoDoMes> {
    const hoje = this.relogio.hoje();
    const competencia = m === undefined ? Data.de(hoje).competencia() : Competencia.de(m);
    return this.lancamentos.resumo(ator.usuarioId, competencia.toString(), hoje);
  }
}
