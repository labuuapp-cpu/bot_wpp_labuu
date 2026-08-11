# Fluxo de qualificação por perguntas após boas-vindas

Data: 2026-08-11

## Objetivo

Depois de mandar o vídeo de boas-vindas para quem entra na Comunidade, o
bot inicia uma conversa automática de qualificação: pergunta se a pessoa é
**Ajudante** (buscando trabalho) ou **Contratante** (buscando ajudantes) e,
conforme a resposta, faz 3 perguntas de múltipla escolha específicas para
aquele perfil. As respostas são salvas para consulta posterior.

## Escopo

- Roda **em sequência** ao welcome já existente: vídeo+texto primeiro,
  depois a pergunta de perfil.
- 4 perguntas no total por pessoa: 1 de perfil (1/2) + 3 específicas do
  perfil escolhido (cada uma com alternativas a-d + "outro" em texto
  livre).
- Progresso de cada conversa **sobrevive a reinício do bot** (salvo em
  disco).
- Respostas completas são salvas num CSV local, uma linha por pessoa.
- Fora de escopo: timeout/expiração de conversas paradas (o bot espera
  indefinidamente), notificações de novas respostas, qualquer painel ou
  dashboard, envio de mensagens fora desse fluxo (o bot não vira um
  assistente de propósito geral — ignora mensagens de quem não está em
  conversa ativa).

## Perguntas

**Pergunta de perfil** (enviada após o vídeo):
```
Você está aqui como:

1️⃣ Ajudante buscando trabalho
2️⃣ Contratante buscando ajudantes
```
Só aceita "1" ou "2"; qualquer outra resposta → bot pede para responder de
novo com 1 ou 2 (repete até validar).

**Se Ajudante (perfil 1):**
```
1. Com o que você trabalha hoje?
a) Ajudante de pedreiro/construção civil
b) Ajudante de pintor
c) Ajudante de elétrica/hidráulica
d) Ajudante de carpintaria/marcenaria
e) Outro: ______

2. Qual região você atende?
a) Guarulhos
b) Zona Norte de SP
c) Grande São Paulo (outras cidades)
d) Atendo em qualquer região, conforme o serviço
e) Outro: ______

3. Qual sua maior dificuldade hoje pra conseguir serviço?
a) Falta de indicação/rede de contatos
b) Não sei onde divulgar meu trabalho
c) Muita concorrência, poucos serviços disponíveis
d) Demora ou calote no pagamento
e) Outro: ______
```

**Se Contratante (perfil 2):**
```
1. Para qual tipo de serviço você costuma contratar ajudantes?
a) Obra/construção civil (alvenaria, reboco, etc.)
b) Pintura
c) Elétrica/hidráulica
d) Carpintaria/marcenaria
e) Outro: ______

2. Em qual região você contrata?
a) Guarulhos
b) Zona Norte de SP
c) Grande São Paulo (outras cidades)
d) Varia conforme a obra
e) Outro: ______

3. Qual sua maior dificuldade hoje pra encontrar ajudante qualificado?
a) Ajudante falta ou não é pontual
b) Não confio na qualidade do serviço sem indicação
c) Demora pra achar alguém disponível
d) Preço/negociação de pagamento
e) Outro: ______
```

Para as perguntas 1-3 de cada perfil: resposta `a`/`b`/`c`/`d`
(case-insensitive) mapeia para o texto fixo da alternativa; **qualquer
outro texto** é aceito como resposta livre de "outro" (não precisa digitar
"e" antes — a pessoa já escreve a resposta dela direto). Não há validação
que rejeite a resposta nessas 3 perguntas — sempre avança.

Ao concluir a pergunta 3, o bot manda uma mensagem de agradecimento
simples (ex: "Obrigado! Suas respostas foram registradas.") e a conversa é
marcada como concluída.

## Arquitetura

```
[já existente] Pessoa entra no grupo → sendWelcome manda vídeo+texto
   → index.js inicia o estado da pessoa como "aguardando_perfil"
     (só se ela ainda não tiver estado salvo) e manda a pergunta de perfil

[novo] Pessoa responde no privado → evento messages.upsert (Baileys)
   → index.js filtra: ignora mensagens do próprio bot (fromMe) e mensagens
     de grupo (remoteJid terminando em @g.us); extrai o texto da mensagem
   → conversationStore.loadState(jid) — se não há estado ativo, ignora a
     mensagem (bot não responde a quem não está em conversa)
   → conversationFlow.processAnswer(state, texto) — função pura, retorna
     { novoEstado, mensagemParaEnviar, registroCompleto? }
   → conversationStore.saveState(jid, novoEstado) — persiste em disco
   → se registroCompleto existe, conversationStore.appendResponse(registro)
     grava linha no CSV
   → index.js manda mensagemParaEnviar via sock.sendMessage
```

## Componentes

- **`src/questions.js`** — dados puros: texto da pergunta de perfil e, para
  cada perfil (`ajudante`/`contratante`), as 3 perguntas com suas
  alternativas a-d. Sem lógica.
- **`src/conversationFlow.js`** — função pura `processAnswer(state, texto)`
  que decide a transição de estado, a próxima mensagem, e monta o registro
  final quando a conversa é concluída. Não faz I/O — testável isoladamente,
  sem depender de socket ou arquivo.
- **`src/conversationStore.js`** — persistência:
  - `loadState(jid)` / `saveState(jid, state)` — lê/escreve
    `data/conversations.json` (objeto `{ [jid]: state }`).
  - `appendResponse(record)` — acrescenta uma linha em
    `data/respostas.csv`, com escaping correto de vírgula/aspas/quebras de
    linha (respostas "outro" são texto livre).
  - Erros de leitura/escrita (arquivo corrompido, disco cheio, etc.) são
    capturados e logados; nunca derrubam o bot. Um `conversations.json`
    corrompido é tratado como vazio (estado zerado) em vez de travar.
- **`src/index.js`** (modificado):
  - novo listener `sock.ev.on('messages.upsert', ...)` com os filtros e a
    chamada ao `conversationFlow`/`conversationStore` acima.
  - **depois** que a `Promise` de `sendWelcome` resolve (encadeado com
    `.then()`, não disparado em paralelo — garante que a pergunta de
    perfil só é enviada depois da tentativa de vídeo, nunca antes ou
    junto), inicializa o estado da pessoa e manda a pergunta de perfil
    imediatamente (sem novo delay — o delay anti-ban de 30-90s já
    aconteceu antes do vídeo; um segundo delay aqui só atrasaria a
    conversa sem benefício adicional) — só se ainda não existir estado
    salvo para aquele JID. `sendWelcome` nunca rejeita (por contrato,
    definido na Tarefa 4 do plano original — falhas de envio são
    capturadas e logadas internamente), então este passo roda mesmo se o
    envio do vídeo tiver falhado silenciosamente; esse é um comportamento
    aceito, não um bug — manter `sendWelcome` com sua interface atual evita
    mexer num módulo já revisado e testado por causa de um caso raro.
- **`data/conversations.json`** — estado das conversas em andamento
  (arquivo novo, precisa constar no `.gitignore` — contém dados pessoais).
- **`data/respostas.csv`** — respostas coletadas (arquivo novo, também
  gitignored pelo mesmo motivo — dados pessoais dos respondentes não vão
  pro repositório).

## Formato do estado (`data/conversations.json`)

```json
{
  "5511999999999@s.whatsapp.net": {
    "step": "pergunta_2",
    "perfil": "ajudante",
    "respostas": ["Ajudante de pintor"]
  }
}
```

`step` é um de: `aguardando_perfil`, `pergunta_1`, `pergunta_2`,
`pergunta_3`, `concluido`. Entradas com `step: concluido` permanecem no
arquivo (não são apagadas) para impedir reabertura do fluxo caso a pessoa
mande outra mensagem depois.

## Formato do CSV (`data/respostas.csv`)

Colunas: `jid,perfil,resposta_1,resposta_2,resposta_3,data_hora`. Uma linha
por pessoa que completou as 4 perguntas.

## Tratamento de erros

- Mensagens não-texto (áudio, figurinha, imagem) recebidas durante uma
  conversa ativa são ignoradas silenciosamente — o bot não força resposta
  a esse tipo de mensagem, simplesmente espera a próxima mensagem de
  texto.
- Falha ao extrair texto da mensagem (formato inesperado do Baileys) é
  tratada como mensagem não-texto (ignorada).
- Erros de leitura/escrita de `conversations.json` ou `respostas.csv` são
  capturados, logados, e não derrubam o processo — mesma filosofia de
  `sendWelcome.js` (falha isolada não propaga).

## Testes

- **`src/conversationFlow.js`** — testes unitários cobrindo todas as
  transições: perfil 1/2 válido, perfil inválido pede de novo, mapeamento
  a/b/c/d → texto da alternativa, texto livre → resposta "outro", cada uma
  das 3 perguntas por perfil, conclusão gera o registro certo com todos os
  campos.
- **`src/conversationStore.js`** — testes contra arquivo temporário real:
  `loadState`/`saveState` fazem round-trip correto; `appendResponse` grava
  CSV com escaping correto (caso de teste com vírgula e aspas na resposta
  "outro"); `conversations.json` corrompido é tratado como vazio sem
  lançar exceção.
- **`src/index.js`** — não testável automaticamente (requer conexão real);
  verificado com `node --check` e teste manual (mandar mensagens reais e
  conferir o CSV gerado).
