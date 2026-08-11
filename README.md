# Bot de boas-vindas para Comunidade do WhatsApp

Status: **spec aprovada, aguardando plano de implementação.**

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

## Próximos passos

1. Rodar a skill `writing-plans` (superpowers) em cima da spec acima para
   gerar o plano de implementação passo a passo.
2. Implementar o projeto Node.js (`src/index.js`, `src/config.js`,
   `src/welcomeHandler.js`, `src/sendWelcome.js`, `scripts/list-groups.js`,
   `.env.example`).
3. Testar localmente: escanear QR, entrar num grupo de teste, confirmar que a
   DM com vídeo+texto chega.
4. Descobrir o `TARGET_GROUP_ID` real rodando `scripts/list-groups.js` com o
   número/comunidade de verdade.
5. Fazer o deploy no VPS (instalar Node.js, subir os arquivos, configurar
   `.env`, rodar com `pm2`, escanear o QR via SSH).

## Como retomar

Ao voltar, é só continuar a partir da spec commitada — ela tem todo o
contexto de design necessário para gerar o plano de implementação sem
precisar repetir as perguntas de brainstorming.
