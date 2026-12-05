# Painel de Manutenção - Parquímetros

Sistema para registro e acompanhamento de ocorrências em parquímetros, com autenticação Supabase e banco de dados PostgreSQL.

## 🚀 Quick Start

### 1. Crie o projeto no Supabase Dashboard

1. Acesse https://supabase.com/dashboard
2. **New Project** → escolha organização, nome (ex: `painel-manutencao`), senha do banco, região
3. Aguarde a criação (2-3 min)
4. Vá em **Settings → API** e copie:
   - **Project URL** (ex: `https://abcdefgh.supabase.co`)
   - **anon public key** (chave longa começando com `eyJ...`)

### 2. Configure o banco de dados

No Supabase Dashboard, vá em **SQL Editor** → **New Query** → cole o conteúdo de `supabase/migrations/20261204_create_relatorios.sql` → **Run**.

Isso cria:
- Tabela `relatorios` com RLS (Row Level Security)
- Políticas: cada usuário vê/gerencia apenas seus próprios relatórios
- Índices de performance
- Função `get_relatorios_stats` para dashboard futuro

### 3. Configure variáveis de ambiente

```bash
# Na pasta do projeto
cp .env.example .env
```

Edite `.env` com suas credenciais:
```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua_chave_anon_publica
```

### 4. Instale dependências e rode

```bash
npm install
npm run dev
```

Abra http://localhost:3000 — deve redirecionar para `login.html`.

### 5. Crie o primeiro usuário

No Supabase Dashboard → **Authentication → Users** → **Add user** → preencha email/senha → **Create user**.

Ou enable **Email signup** em **Authentication → Providers → Email** e cadastre-se pela tela de login.

## 📁 Estrutura do Projeto

```
PAINELTESTESUPA/
├── index.html                 # Painel principal (menu)
├── login.html                 # Tela de login
├── enviar-relatorio.html      # Formulário de novo relatório
├── ver-relatorios.html        # Lista + resposta de relatórios
├── src/
│   └── shared/
│       ├── supabaseClient.js  # Cliente Supabase + helpers de dados
│       ├── authGuard.js       # Guards de autenticação (requireAuth, etc)
│       ├── ui.js              # Toast, Loading, Modal, formatação
│       └── styles.css         # Design system compartilhado
├── supabase/
│   ├── config.toml            # Config local do Supabase CLI
│   └── migrations/
│       └── 20261204_create_relatorios.sql
├── package.json
├── vite.config.js
├── .env.example
└── .gitignore
```

## 🔐 Autenticação e Segurança

- **RLS habilitado** na tabela `relatorios`
- Políticas garantem que usuários só acessam **seus próprios** dados
- `user_id` preenchido automaticamente via `auth.uid()`
- Sessão persistida no `localStorage` (refresh automático de token)
- Logout global via listener `onAuthStateChange`

## 🛠 Scripts Disponíveis

| Comando | Descrição |
|---------|-----------|
| `npm run dev` | Inicia servidor de desenvolvimento (Vite) |
| `npm run build` | Build de produção em `dist/` |
| `npm run preview` | Preview do build de produção |
| `supabase link --project-ref XXX` | Conecta projeto local ao Supabase |
| `supabase db push` | Envia migrações para o banco remoto |
| `supabase gen types typescript --local > src/types/supabase.ts` | Gera types TypeScript |

## 🌐 Deploy

### Vercel (recomendado)
1. Conecte o repo no Vercel
2. Adicione as variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` em **Settings → Environment Variables**
3. Deploy automático

### Netlify
Mesmo processo: build command `npm run build`, publish directory `dist`, variáveis de ambiente.

## 📝 Tipos de Erro Suportados

| Código | Descrição |
|--------|-----------|
| EE | Porta Aberta |
| EC | Bateria Baixa |
| E0 | Problema na Impressora |
| E1 | Falta de Papel |
| E2 | Erro no Relógio |
| E3 | Coleta de Dados |
| E4 | Problema na Devolução de moedas |
| E5 | Problema no Recolhimento de moedas |
| E6 | Capacidade Máxima do Cofre |
| E7 | Cofre Aberto ou Violado |
| E8 | Cassete de Moedas Ausente |
| E9 | Travamento do Sensor de Moedas |
| EA | Travamento no Sensor do Cartão |
| ED | Envio de Dados |

## 🔧 Personalização

### Cores (Design System)
Edite as variáveis CSS em `src/shared/styles.css` na seção `:root`.

### Adicionar campos no relatório
1. Altere a migration SQL (nova coluna)
2. Atualize `insertRelatorio` em `supabaseClient.js`
3. Adicione campo no `enviar-relatorio.html`
4. Exiba no card em `ver-relatorios.html`

## ⚠️ Checklist de Segurança (Produção)

- [ ] **NUNCA** commite `.env` (já no `.gitignore`)
- [ ] Use **chaves diferentes** para dev/staging/prod
- [ ] Habilite **MFA** no Supabase Dashboard
- [ ] Configure **Rate Limiting** no Supabase (Settings → API)
- [ ] Revise políticas RLS se mudar regras de negócio
- [ ] Use **secrets** do provedor de deploy (Vercel/Netlify) para variáveis sensíveis

## 📄 Licença

Uso interno - Painel de Manutenção.