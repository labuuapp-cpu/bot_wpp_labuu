# Bot de boas-vindas para Comunidade do WhatsApp

Data: 2026-08-11

## Objetivo

Quando um número entra no grupo principal de uma Comunidade específica do
WhatsApp, o bot envia automaticamente, no privado (DM) desse número, uma
mensagem de boas-vindas contendo um vídeo com legenda de texto.

## Escopo

- Monitora **uma única comunidade** (identificada pelo ID do grupo
  principal/anúncios dessa comunidade).
- Dispara **apenas** quando alguém entra no grupo principal da comunidade —
  entradas em subgrupos vinculados são ignoradas.
- Mensagem enviada é sempre a mesma: um vídeo fixo + um texto fixo (legenda),
  configuráveis via variáveis de ambiente.
- Envio é feito no **privado da pessoa** que entrou, não no grupo.
- Fora de escopo: múltiplas comunidades, mensagens personalizadas por pessoa,
  painel de administração, histórico/analytics de envios.

## Conexão com o WhatsApp

Usa **Baileys** (`@whiskeysockets/baileys`), biblioteca não-oficial que
conecta via QR Code (simula o WhatsApp Web). Não requer aprovação da Meta.
Risco conhecido e aceito pelo usuário: uso indevido/excessivo pode levar a
banimento do número pelo WhatsApp.

A sessão autenticada é persistida em disco (`./auth/`) usando
`useMultiFileAuthState`, então o QR Code só precisa ser escaneado uma vez,
salvo se o WhatsApp invalidar a sessão (logout remoto, etc.).

## Arquitetura

```
WhatsApp → Baileys socket → evento group-participants.update
   → welcomeHandler filtra (grupo == TARGET_GROUP_ID && action == 'add')
   → para cada novo JID: aguarda delay aleatório (anti-padrão-de-bot)
   → sendWelcome envia vídeo + texto no privado do JID
   → log no console (sucesso/erro)
```

## Componentes

- **`src/index.js`** — ponto de entrada. Abre a conexão Baileys, gerencia
  reconexão automática, registra os listeners de eventos.
- **`src/config.js`** — carrega e valida variáveis de ambiente (`.env`).
- **`src/welcomeHandler.js`** — função pura: recebe o payload do evento
  `group-participants.update` e retorna a lista de JIDs a notificar,
  aplicando os filtros de grupo-alvo e ação `add`. Não depende do socket do
  WhatsApp — testável isoladamente.
- **`src/sendWelcome.js`** — para cada JID retornado pelo handler, aguarda um
  delay aleatório e envia a mensagem (vídeo + legenda) via
  `sock.sendMessage(jid, { video, caption })`.
- **`scripts/list-groups.js`** — utilitário standalone: conecta, lista todos
  os grupos/comunidades em que o número logado participa (nome + ID), para o
  usuário descobrir o `TARGET_GROUP_ID` correto.
- **`.env`** — configuração:
  - `TARGET_GROUP_ID` — ID do grupo principal da comunidade a monitorar.
  - `WELCOME_TEXT` — texto da legenda enviada junto com o vídeo.
  - `WELCOME_VIDEO_PATH` — caminho local do arquivo de vídeo a enviar.
  - `MIN_DELAY_MS` / `MAX_DELAY_MS` — janela do atraso aleatório antes do
    envio (padrão: 30000–90000, ou seja, 30–90s).

## Tratamento de erros

- **Reconexão:** se a conexão cair por qualquer motivo que não seja logout
  explícito, o bot tenta reconectar automaticamente. Em caso de logout
  explícito (sessão invalidada pelo WhatsApp), avisa no console que é
  necessário escanear o QR Code novamente.
- **Falha de envio individual:** envio embrulhado em `try/catch`; se falhar
  para um JID específico (ex: número sem WhatsApp, bloqueou o bot), o erro é
  logado e o processo segue para o próximo participante, sem derrubar o bot.
- **Configuração inválida:** ao iniciar, se `TARGET_GROUP_ID` não corresponder
  a nenhum grupo do qual o número logado participa, o bot loga um aviso
  explícito (evita "escutar" silenciosamente um grupo errado).

## Mitigação de risco de banimento

Para reduzir (não eliminar) o padrão de comportamento identificável como
automação em massa:

- Delay aleatório de 30–90s entre a entrada da pessoa no grupo e o envio da
  DM (em vez de envio instantâneo).

## Deploy

- Ambiente: VPS Ubuntu/Debian já existente do usuário.
- Node.js instalado no VPS; processo mantido rodando 24/7 via **pm2**
  (reinício automático em caso de crash).
- Primeira execução requer escanear o QR Code impresso no terminal — feito
  uma vez via SSH interativo.

## Testes

- **`welcomeHandler.js`** é lógica pura e recebe testes unitários cobrindo:
  - ignora eventos de grupos diferentes do `TARGET_GROUP_ID`;
  - ignora ações diferentes de `add` (ex: `remove`, `promote`);
  - retorna corretamente os JIDs quando um ou mais participantes entram no
    grupo-alvo.
- Conexão real, QR Code e envio efetivo da mensagem **não são testáveis
  automaticamente** (dependem de uma conta real do WhatsApp) — validados
  manualmente: usuário entra em um grupo de teste e confere se a mensagem
  chega no privado.
