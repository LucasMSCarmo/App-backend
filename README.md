# Agendinha API

Backend em Node.js, Express, TypeScript, Prisma e PostgreSQL.

## Desenvolvimento local

1. Copie `.env.example` para `.env` e preencha as variáveis.
2. Instale as dependências:

   ```bash
   npm install
   ```

3. Aplique as migrações e inicie o servidor:

   ```bash
   npm run prisma:deploy
   npm run dev
   ```

A API fica disponível em `http://localhost:3000`. O endpoint
`GET /health` retorna o estado básico do serviço.

## Deploy no Render com PostgreSQL no Neon

1. Crie um projeto PostgreSQL no [Neon](https://console.neon.tech/) e copie a
   connection string com SSL.
2. Envie este repositório para o GitHub, incluindo `prisma/migrations`.
3. No [Render](https://dashboard.render.com/), escolha **New > Blueprint**,
   conecte o repositório e confirme o `render.yaml`.
4. Informe a connection string do Neon na variável `DATABASE_URL`. O Render
   gera `JWT_SECRET` automaticamente.
5. Aguarde o build e teste:

   ```text
   https://SEU-SERVICO.onrender.com/health
   ```

O comando de inicialização executa `prisma migrate deploy` antes de subir a
API, aplicando no PostgreSQL as migrações versionadas.

## Configuração do aplicativo

No APK, a URL base deve ser a URL HTTPS publicada, sem `localhost`:

```text
https://SEU-SERVICO.onrender.com
```

O plano gratuito do Render pode suspender a API após um período sem tráfego,
fazendo a primeira requisição demorar. Para um aplicativo em produção, use uma
instância que não seja suspensa.
