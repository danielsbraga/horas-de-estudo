# Horas de Estudo

Controle pessoal de horas de estudo, revisão e questões.
Stack: Next.js 15 (App Router) + Supabase (Postgres + Auth) + Vercel. Custo: zero.

## Como funciona

- **O cronômetro vive no banco, não no navegador.** Cada sessão guarda `started_at`, `resumed_at` e `accumulated_seconds`. O tempo exibido é calculado a partir do relógio do banco. Fechar a aba, bloquear o celular ou trocar de dispositivo não perde tempo nenhum.
- **Uma sessão aberta por vez** (índice único parcial no banco).
- **Row Level Security** em todas as tabelas: cada usuário só enxerga as próprias linhas.
- **Estatísticas** vêm da view `daily_summary` (dia local de São Paulo × tipo × matéria).
- **Keepalive:** um cron diário da Vercel chama `/api/keepalive`, para o Supabase Free nunca pausar o projeto por inatividade.

```
supabase/migrations/   schema versionado (toda mudança no banco vira um arquivo novo aqui)
src/app/               páginas: / (cronômetro), /estatisticas, /login, /auth/callback, /api/keepalive
src/components/        Timer, Nav
src/lib/               cliente Supabase, tipos, formatação, agregações
```

## Deploy (uns 15 minutos)

### 1. Supabase
1. Crie uma conta em supabase.com e um projeto novo (região **South America (São Paulo)**).
2. Crie o banco. Escolha um dos dois caminhos:
   - **Simples:** abra o *SQL Editor* e rode, em ordem, cada arquivo de `supabase/migrations/`.
   - **Via CLI (recomendado a médio prazo):**
     ```bash
     npx supabase init          # creates supabase/config.toml, keeps migrations/
     npx supabase login
     npx supabase link --project-ref SEU_PROJECT_REF
     npx supabase db push
     ```
3. Em *Project Settings > API*, copie a **Project URL** e a chave **anon / publishable**.

### 2. GitHub
```bash
git init && git add . && git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/horas-de-estudo.git
git push -u origin main
```

### 3. Vercel
1. *Add New > Project* e importe o repositório.
2. Em *Environment Variables*, adicione:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `CRON_SECRET` (opcional; qualquer texto aleatório, protege o endpoint do keepalive)
3. Em *Settings > Functions*, escolha a região **São Paulo (gru1)**, a mesma do banco. Isso evita ~120 ms de latência por consulta.
4. Clique em *Deploy*. Anote a URL final, por exemplo `https://horas-de-estudo.vercel.app`.

### 4. Ligar o login ao endereço da Vercel
No Supabase, em *Authentication > URL Configuration*:
- **Site URL:** `https://horas-de-estudo.vercel.app`
- **Redirect URLs:** `https://horas-de-estudo.vercel.app/auth/callback` e `http://localhost:3000/auth/callback`

### 5. Primeiro acesso e trancar o app
1. Abra o site, clique em "Primeiro acesso ou esqueceu a senha? Receber link", informe seu e-mail e abra o link **no mesmo navegador** em que pediu (o fluxo PKCE exige isso).
2. Em **Conta**, defina uma senha. Daí em diante o login é por e-mail e senha, sem gastar e-mail (o serviço de e-mail embutido do Supabase envia só 2 por hora).
3. **Depois do seu primeiro login**, no Supabase, desative a criação de novos usuários (*Authentication > Sign In / Providers > Allow new users to sign up*). A partir daí, só você entra, mesmo que alguém descubra a URL.

> O e-mail padrão do Supabase tem limite de poucos envios por hora. Para uso pessoal é suficiente; a sessão dura semanas.

### 6. Instalar no celular
Abra o site no navegador do celular e use "Adicionar à tela inicial".

## Rodar localmente
```bash
cp .env.example .env.local   # fill in the two Supabase values
npm install
npm run dev
```

## Mudanças futuras no banco
Nunca edite a migration inicial depois de aplicada. Crie um arquivo novo:
```bash
npx supabase migration new add_goals
# write the SQL in the generated file, then:
npx supabase db push
```
