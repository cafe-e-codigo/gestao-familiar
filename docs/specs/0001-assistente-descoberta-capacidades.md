# Spec 0001 — Descoberta de capacidades pelo assistente

- Status: Accepted
- ADRs relacionados: ADR 0002

## Objetivo

O assistente conversacional conhece todas as capacidades do sistema antes de responder: para perguntas como o acumulado do IGP-M nos últimos 12 meses, descobre e chama a ferramenta correta em vez de afirmar que não tem acesso; e recusa educadamente pedidos fora do escopo do sistema financeiro/familiar.

## Não-objetivos

- Alterar o fluxo HITL das ferramentas de escrita (propostas continuam exigindo confirmação humana).
- Expor rotas de autenticação, administração ou escrita fora do catálogo de tools do assistente.
- Implementar bloqueio determinístico por palavras-chave para mensagens fora do escopo.

## Requisitos

- RF-001: Existir um catálogo estático de capacidades em `apps/api/src/application/catalogo-capacidades.ts`, em TypeScript puro, cobrindo todas as tools de leitura e escrita do assistente por área (orçamento/radar, contas, cartões/faturas, lançamentos, categorias, relatórios, investimentos), com id igual ao nome da tool, área, título, descrição, palavras-chave/sinônimos, tipo `leitura|escrita` e resumo de argumentos.
- RF-002: A busca no catálogo normaliza maiúsculas/acentos, pontua por tokens e sinônimos e retorna entradas ordenadas por relevância; consulta sem correspondência retorna lista vazia.
- RF-003: Teste de consistência garante que toda tool em `DEFINICOES_TOOLS`, em `toolSchemasEntrada` e no roteamento de execução de leitura está no catálogo, e que toda entrada do catálogo corresponde a uma tool existente.
- RF-004: Antes da chamada ao LLM, `AssistenteCasos.enviarMensagem` busca o catálogo com a mensagem do usuário e injeta no system prompt o bloco "Capacidades do sistema relacionadas a este pedido" e um mapa compacto das áreas/capacidades do sistema.
- RF-005: Existe a meta-tool de leitura `buscar_capacidades` com argumento `{ consulta: string }`, que consulta o catálogo e retorna as capacidades correspondentes (id, área, título, argumentos), sem dados de negócio.
- RF-006: Existem as ferramentas de leitura:
  - `consultar_carteira_investimentos` (sem argumentos), que reutiliza o resumo da carteira de investimentos;
  - `consultar_risco_carteira` (`janela` opcional `6m|12m|24m`), que reutiliza o relatório de risco da carteira (incluindo IGP-M 12m);
  - `consultar_indicadores_mercado` (`codigo`: `IGP_M|IPCA|CDI|SELIC|IBOV|USD_BRL`; `meses` opcional de 1 a 24), que lê a série de mercado sincronizada, consolida competências mensais e calcula o acumulado composto, retornando `estado: "ok"` com os dados ou `estado: "sem_dados"` com mensagem clara de série não sincronizada;
  - `consultar_graficos` (`mes` opcional, `contaId` opcional), que reutiliza os gráficos dos relatórios;
  - `consultar_extrato_conta` (`contaId`, `mes` opcional), que reutiliza o extrato da conta.
- RF-007: Os contratos Zod de entrada das novas tools ficam em `packages/contracts/src/assistente.ts` e são usados pelo validador de tools; o módulo do assistente importa `InvestimentosModule` e injeta `InvestimentosCasos`.
- RF-008: A consolidação mensal e a acumulação composta das séries usam uma única função pura de domínio, compartilhada entre o cálculo de IGP-M 12m do risco da carteira e `consultar_indicadores_mercado`.
- RF-009: O system prompt contém regra explícita de escopo: atender somente pedidos relacionados ao sistema financeiro/familiar e recusar educadamente pedidos fora do escopo (piadas, conhecimento geral, conversa genérica, conselhos externos), sem chamar tools nem inventar dados, redirecionando ao que o sistema cobre.
- RF-010: O system prompt instrui o assistente a nunca afirmar falta de acesso antes de verificar as capacidades do sistema; quando não houver capacidade, deve informar o que o sistema cobre.
- RF-011: Os novos nomes de tool têm rótulos em português no composable de progresso do frontend (`apps/web/src/composables/assistenteProgresso.ts`).

## Critérios de aceite

- CA-001 (RF-001, RF-002): Testes unitários do catálogo cobrem normalização de acento/caixa, sinônimos (ex.: "igpm", "inflação" encontram indicadores/risco), ordenação por relevância e consulta sem resultado.
- CA-002 (RF-003): Teste de consistência falha se uma tool existir em contratos/definições/execução sem entrada no catálogo ou vice-versa.
- CA-003 (RF-004): Teste de pré-recuperação com "acumulado do igpm dos últimos 12 meses" injeta no prompt as capacidades relacionadas (indicadores de mercado / risco da carteira).
- CA-004 (RF-005, RF-006, RF-007, RF-008): Testes de integração/stream com LLM mockado comprovam que a pergunta de IGP-M leva à chamada de ferramenta correta e que série ausente retorna aviso claro de série não sincronizada, sem "sem acesso".
- CA-005 (RF-009): Teste com LLM mockado/instrução comprova que pedido fora do escopo (ex.: piada) recebe recusa educada, sem chamadas de tool e sem invenção de dados; o system prompt contém a regra de escopo.
- CA-006 (RF-010): O system prompt montado contém o bloco de capacidades e a instrução de verificar capacidades antes de negar acesso.
- CA-007 (RF-011): Teste/verificação do mapa de rótulos confirma rótulos pt-BR para as cinco novas tools.
- CA-008: `pnpm --filter api typecheck`, `pnpm --filter api lint`, `pnpm --filter api test`, `pnpm --filter api build`, `pnpm --filter web build` e `.bota/kit/scripts/finish-check.sh` saem com código 0.

## Interfaces e dados

- Novo módulo puro: `apps/api/src/application/catalogo-capacidades.ts` (tipos `CapacidadeSistema`, `ResultadoBuscaCapacidade`, funções de busca normalizada e mapa compacto).
- `packages/contracts/src/assistente.ts`: novos schemas `toolBuscarCapacidadesSchema`, `toolConsultarCarteiraInvestimentosSchema`, `toolConsultarRiscoCarteiraSchema`, `toolConsultarIndicadoresMercadoSchema`, `toolConsultarGraficosSchema`, `toolConsultarExtratoContaSchema` registrados em `toolSchemasEntrada`.
- `apps/api/src/domain/risco-carteira.ts`: helper puro exportado de consolidação mensal/acumulado composto reutilizado por IGP-M e indicadores.
- `apps/api/src/application/investimentos-casos.ts`: novo método de consulta de indicadores de mercado.
- `apps/api/src/application/assistente-casos.ts`: novas definições de tool, roteamento de execução, pré-recuperação e regras de prompt.
- `apps/api/src/infrastructure/assistente.module.ts`: importa `InvestimentosModule` e injeta `InvestimentosCasos`.
- `apps/web/src/composables/assistenteProgresso.ts`: rótulos das novas tools.
- Sem migrações de banco; usa série de mercado já persistida (`SerieMercadoRepositorio`).

## Plano de verificação

- Testes unitários do catálogo e consistência em `apps/api/tests/`.
- Testes de assistente (stream/segurança) cobrindo pré-recuperação de IGP-M, série ausente e recusa de escopo.
- Testes de domínio/investimentos para indicadores de mercado.
- Comandos: `pnpm --filter api typecheck`, `pnpm --filter api lint`, `pnpm --filter api test`, `pnpm --filter api build`, `pnpm --filter web build`; depois `.bota/kit/scripts/finish-check.sh --fix` e `.bota/kit/scripts/finish-check.sh` com saída 0.
- Revisão independente com o agente `project-reviewer`.
