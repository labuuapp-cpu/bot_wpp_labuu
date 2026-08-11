# Bot de boas-vindas para Comunidade do WhatsApp

Status: **implementado, testado localmente. Falta descobrir o TARGET_GROUP_ID real e fazer o deploy.**

## O que este bot faz

Quando um número entra no grupo principal de uma Comunidade específica do
WhatsApp, o bot manda automaticamente, no privado (DM) desse número, uma
mensagem de boas-vindas com **vídeo + texto**.

Spec completa (decisões, arquitetura, componentes, tratamento de erro):
[`docs/superpowers/specs/2026-08-11-community-welcome-bot-design.md`](docs/superpowers/specs/2026-08-11-community-welcome-bot-design.md)

## Decisões já tomadas

- **Conexão:** Baileys (`@whiskeysockets/baileys`), via QR Code — não é a API
  oficial da Meta.
- **Escopo:** monitora só **uma comunidade**, só o **grupo principal**
  (entradas em subgrupos vinculados são ignoradas).
- **Destino da mensagem:** DM da pessoa que entrou (não posta no grupo).
- **Conteúdo:** vídeo fixo + texto fixo (configuráveis via `.env`).
- **Anti-ban:** delay aleatório de 30–90s entre a entrada e o envio da DM.
- **Deploy:** VPS Ubuntu/Debian que o usuário já tem, processo mantido rodando
  com `pm2`.
- **Sessão:** autenticação persistida em `./auth/` — só escaneia o QR uma vez.

## Como rodar localmente

1. `npm install`
2. Copie `.env.example` para `.env` e preencha `WELCOME_TEXT` e
   `WELCOME_VIDEO_PATH` (coloque o vídeo em `media/`). Deixe
   `TARGET_GROUP_ID` com um valor qualquer por enquanto.
3. `npm start` — escaneie o QR Code impresso no terminal com o WhatsApp
   (Aparelhos conectados). A sessão fica salva em `./auth/`.
4. Pare o bot (Ctrl+C) e só então rode `npm run list-groups` para listar
   todos os grupos/comunidades do número logado e achar o ID do grupo
   principal da comunidade certa. O script reaproveita a sessão salva em
   `./auth/` (não pede QR de novo). **Não rode o bot e o `list-groups` ao
   mesmo tempo** — os dois usam a mesma sessão em `./auth/`, e dois sockets
   simultâneos fazem o WhatsApp derrubar um deles (conflito de sessão),
   que tenta reconectar e pode entrar em loop de reconexão com o outro
   processo.
5. Atualize `TARGET_GROUP_ID` no `.env` com o ID encontrado e reinicie
   (`npm start`).
6. Peça para alguém entrar no grupo principal da comunidade e confirme que
   a DM com vídeo + texto chega.

## Testes automatizados

`npm test` roda os testes unitários de `src/config.js`,
`src/welcomeHandler.js` e `src/sendWelcome.js`. A conexão real com o
WhatsApp (QR Code, envio efetivo) só é validável manualmente — ver seção
acima.

## Deploy no VPS

1. Instale Node.js 20 ou superior no VPS.
2. Envie os arquivos do projeto (exceto `node_modules/`, `auth/`, `.env` e
   `media/` — todos cobertos pelo `.gitignore`, ou seja, um deploy baseado
   em `git` **não** leva o vídeo de boas-vindas).
3. Copie o arquivo de vídeo para o VPS separadamente (ex.: `scp` do vídeo
   local para o caminho configurado em `WELCOME_VIDEO_PATH` dentro de
   `media/` no VPS) — sem isso, `loadConfig()` falha por não achar o
   arquivo e o bot entra em crash-loop sob o pm2.
4. Rode `npm install --production` no VPS.
5. Crie o `.env` no VPS com o `TARGET_GROUP_ID` já descoberto.
6. Rode `npm start` uma vez via SSH interativo para escanear o QR Code.
7. Depois de conectado, mate o processo e suba com pm2:
   `pm2 start src/index.js --name bot-wpp-labuu` e `pm2 save`.

## Como retomar

Ao voltar, é só continuar a partir da spec commitada — ela tem todo o
contexto de design necessário para gerar o plano de implementação sem
precisar repetir as perguntas de brainstorming.
