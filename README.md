# Bot de boas-vindas para Comunidade do WhatsApp

Status: **implementado e testado localmente (TARGET_GROUP_ID já descoberto e validado). Falta fazer o deploy no EasyPanel.**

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
- **Deploy:** Hostinger VPS via EasyPanel (Docker), usando o `Dockerfile` na
  raiz do projeto — o EasyPanel cuida do restart automático (não precisa de
  pm2).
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

## Deploy no EasyPanel (Hostinger)

O `Dockerfile` na raiz só copia `src/` e `scripts/` — **não** inclui
`auth/`, `data/` nem `media/` (a imagem fica pequena e essas pastas mudam
em runtime ou são pesadas demais pra ir no `git`). Por isso, no EasyPanel:

1. **App** → crie um app apontando pro repositório Git deste projeto,
   build via Dockerfile (é o padrão detectado automaticamente).
2. **Volumes** → monte 3 volumes persistentes no container:
   - `/app/auth` — sessão do WhatsApp (sem isso, todo redeploy pede QR de
     novo).
   - `/app/data` — `conversations.json` e `respostas.csv`.
   - `/app/media` — vídeo de boas-vindas.
3. **Environment** → cadastre as mesmas variáveis do `.env.example`
   (`TARGET_GROUP_ID`, `WELCOME_TEXT`, `WELCOME_VIDEO_PATH=./media/<arquivo>`,
   `MIN_DELAY_MS`, `MAX_DELAY_MS`).
4. **Vídeo**: como `media/` é gitignored, envie o arquivo direto pro volume
   montado (gerenciador de arquivos do EasyPanel ou SFTP no host) antes do
   primeiro deploy — sem ele, `loadConfig()` falha e o container entra em
   crash-loop.
5. **Sessão**: dois caminhos possíveis —
   - **Reaproveitar a sessão já logada localmente (recomendado)**: pare o
     bot local, copie o conteúdo da pasta `./auth/` (já autenticada nesta
     máquina) para o volume `/app/auth` no servidor via SFTP/gerenciador de
     arquivos. Não escaneia QR de novo. Só rode o bot em **um lugar por
     vez** — local e servidor ao mesmo tempo com a mesma sessão conflitam
     (é o mesmo problema de dois sockets simultâneos já visto ao rodar
     `list-groups` com o bot ligado).
   - **Escanear do zero**: suba o app sem nada em `/app/auth`, abra os
     **Logs** do EasyPanel — o QR aparece em ASCII no log — e escaneie com
     o WhatsApp (Aparelhos conectados).
6. Depois de conectado (log `[bot] Conectado ao WhatsApp com sucesso.` sem
   o aviso de `TARGET_GROUP_ID`), o EasyPanel mantém o processo rodando e
   reinicia sozinho em caso de crash — não precisa de pm2.

## Como retomar

Ao voltar, é só continuar a partir da spec commitada — ela tem todo o
contexto de design necessário para gerar o plano de implementação sem
precisar repetir as perguntas de brainstorming.
