# ADR 0002 — Catálogo de capacidades e descoberta antes da resposta do assistente

- Status: Accepted
- Data: 2026-12-26
- Escopo: assistente conversacional (apps/api) e contratos de tools

## Contexto e problema

O assistente responde apenas com as ferramentas declaradas em `DEFINICOES_TOOLS` e com a persona do system prompt. Quando o usuário pergunta por dados que o sistema já possui, mas para os quais não existe ferramenta exposta — por exemplo o acumulado do IGP-M nos últimos 12 meses, disponível na área de investimentos — o modelo afirma não ter acesso. Além disso, não há um mapa explícito das áreas cobertas pelo sistema nem uma regra de escopo que recuse pedidos fora do domínio financeiro familiar.

## Decisão

1. Criar um catálogo estático de capacidades em TypeScript puro na camada de aplicação (`CatalogoCapacidades`), descrevendo todas as tool de leitura e escrita do assistente por área, com título, descrição, palavras-chave/sinônimos e resumo dos argumentos.
2. Antes de chamar o LLM, o assistente consulta o catálogo de forma determinística com a mensagem do usuário e injeta no system prompt o bloco "Capacidades do sistema relacionadas a este pedido", além de um mapa compacto de áreas e capacidades gerado a partir do catálogo.
3. Expor uma meta-tool de leitura `buscar_capacidades` para o modelo refinar a busca por capacidades quando necessário.
4. Fechar as lacunas de cobertura com ferramentas de leitura: `consultar_carteira_investimentos`, `consultar_risco_carteira`, `consultar_indicadores_mercado`, `consultar_graficos` e `consultar_extrato_conta`.
5. Reutilizar uma única regra pura de domínio para consolidação mensal e acumulação composta de séries (usada pelo IGP-M 12m e pelos indicadores de mercado).
6. Incluir no system prompt a regra explícita de escopo: atender somente pedidos relacionados ao sistema financeiro/familiar e recusar educadamente assuntos externos (piadas, conhecimento geral, conversa genérica), sem chamar ferramentas nem inventar dados.
7. Não usar introspecção de OpenAPI nem mapear rotas de escrita/auth como capacidades do chat; a allowlist de tools continua restrita ao catálogo.

## Alternativas consideradas

- Introspecção automática de OpenAPI/controllers: exporia superfície de escrita e autenticação, além de acoplar o assistente a rotas HTTP em vez de casos de uso.
- Apenas ampliar o prompt com uma lista manual de áreas: divergiria do catálogo real de tools e ficaria desatualizada quando novas tools fossem criadas.
- Bloqueio determinístico por palavras-chave para assuntos fora do escopo: geraria falsos positivos em perguntas financeiras legítimas.

## Consequências

### Positivas

- O assistente descobre capacidades antes de responder e deixa de negar acesso a dados cobertos pelo sistema.
- O catálogo é verificável por teste de consistência contra os schemas Zod, as definições de tools e o roteamento de execução.
- A regra de escopo fica explícita e coberta por teste.

### Negativas / trade-offs

- Toda nova tool do assistente precisa ser registrada no catálogo e nos contratos, sob pena de falha no teste de consistência.
- O bloco de capacidades adiciona tokens ao system prompt; o mapa compacto deve permanecer conciso.
- A recusa de assuntos externos depende de instrução no prompt e de teste comportamental, não de bloqueio rígido.
