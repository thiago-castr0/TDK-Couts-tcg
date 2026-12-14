# Checkpoint do Projeto — TDK & COUTS TCG (Plataforma de Gestão de Leilões)

**Última Atualização:** 14/12/2026 às 10:12 (UTC-3)  
**Orquestrador:** `@AgenteOrquestrador (Tech Lead)`  
**Workspace:** `d:\Projetos\TDK-Couts-tcg-app`  
**Repositório GitHub:** `https://github.com/thiago-castr0/TDK-Couts-tcg.git` (branch `main`)  
**Produção Online (Vercel):** `https://tdk-couts-tcg.vercel.app` (`projectId`: `prj_CFFTYQVqfnkcj2RR8SWAUepcmdLP` | time `thiiago-cc-s-projects`)  
**Projeto Supabase:** `tdk-card-games` (`project_id`: `lafvgkbxmxwhvgiwnxgp` | URL: `https://lafvgkbxmxwhvgiwnxgp.supabase.co`)  
**Projeto Netlify (alternativo):** `tdk-couts-tcg` (`siteId`: `dd321459-4a29-4b98-897f-1b4fb2078375` | Dashboard: `https://app.netlify.com/projects/tdk-couts-tcg`)

---

## 1. O que já foi implantado e validado

### A. Documentação, Agentes e Skills
- Mantida íntegra toda a pasta `Documentação inicial/` e ativos originais.
- Criados os novos agentes solicitados:
  - `Documentação inicial/Agentes e skills/agente_ux_ui_benchmark.md` (`@AgenteUXBenchmark`)
  - `Documentação inicial/Agentes e skills/agente_market_discovery.md` (`@AgenteMarketDiscovery`)
- Atualizados `Documentação inicial/Agentes e skills/skills_e_habilidades.md` e `Documentação inicial/Agentes e skills/design_system_e_ui.md` com as novas skills (`Web_Pokemon_UX_Benchmark`, `Pokemon_Lucide_Icon_Craft`, `TCG_Market_Intelligence`, `Calculate_Suggested_Bids`, `Generate_Shipping_Labels_PDF`) e suporte a Dark/Light Mode + ícones temáticos compatíveis com Lucide.

### B. Banco de Dados (`@AgenteDBA` + Supabase)
- Criada e aplicada via Supabase MCP (`execute_sql`) a migração `supabase/migrations/20261118000001_tcg_auction_schema.sql`.
- Criadas **7 tabelas isoladas** com prefixo `tcg_` (sem alterar as 12 tabelas PascalCase do e-commerce legado):
  - `public.tcg_profiles`
  - `public.tcg_customers`
  - `public.tcg_purchases`
  - `public.tcg_auctions`
  - `public.tcg_sales`
  - `public.tcg_reconciliations`
  - `public.tcg_upload_logs`
- Todas com **RLS habilitado**, função `private.tcg_current_role()` e índices de busca e chaves estrangeiras.
- **Seed real aplicado:** `supabase/seed_tcg.sql` e `scripts/seed-db.mjs` carregaram as **343 compras reais** do CSV `Controle de Compras - Pokémon TCG - Página1.csv`, somando exatamente **412.376 centavos (`R$ 4.123,76`)**, além de perfis (`Thiago Couto - ADMIN`, `Gabriele Silva - PARTNER`, `Marina - TREASURER`), clientes, leilões e arremates de exemplo.
- **Storage Bucket criado:** `supabase/migrations/20261119000001_tcg_storage_bucket.sql` criou o bucket privado `tcg-uploads` (limite 5 MB, MIME types permitidos para `.csv`, `.xls`, `.xlsx`, `.jpeg`, `.png`, `.pdf`) com políticas RLS (`SELECT`, `INSERT`, `UPDATE`) em `storage.objects`.
- **Supabase Security Advisor:** `get_advisors` (`security`) retornou `lints: []` (zero alertas nas tabelas `tcg_*` e no Storage).

### C. Backend, Harness & Regras de Negócio (`@AgenteBackend`)
- `src/lib/currency-brl.ts`: Parse e formatação BRL estrita com vírgula (`parseBRLToCentavos`, `formatCentavosToBRL`, `sanitizeBRLInput`).
- `src/lib/users.ts` e `src/lib/auth-server.ts`: Perfis oficiais (**Thiago** `ADMIN`, **Gabrielle** `PARTNER`, **Andressa** `TREASURER`), validação de senha (`admin123` / `TCG_LOGIN_PASSWORD`) com comparação em tempo constante e cookie `HttpOnly` assinado via HMAC-SHA256 (`tcg_session`).
- `src/components/LoginScreen.tsx`: Tela de login temática (Light/Dark Mode, marcas d'água Pokémon, seleção de usuário e campo de senha) + botão **Sair** no `HeaderBar.tsx`.
- `src/lib/rbac.ts`: Controle de acesso RBAC (`verifyRBAC`, `canEditProductDescriptions`) — valida cookie `tcg_session` assinado ou cabeçalhos RBAC, bloqueando `401` sem sessão e `403` quando `TREASURER` tenta editar descrição ou valor de produtos.
- `src/lib/skills/excel-skills.ts`: Geração de templates `.xlsx` e parse resiliente (`.csv`, `.xls`, `.xlsx`, limite 5 MB, Zod linha a linha com degradação graciosa para não perder linhas válidas quando outra falhar).
- `src/lib/skills/accounting-skills.ts`: Sugestões de match De-Para por similaridade (`crossReferenceAccounting`), vínculo N:N (Lotes e Kits) e consolidado da Tesouraria (`calculateTreasuryPayouts`).
- `src/lib/skills/bidding-skills.ts`: Regras de "Padronização de Lances TDK & COUTS TCG" baseadas no valor da Liga Pokémon.
- `src/lib/pokemon-catalog.ts`: Autocomplete Pokémon TCG com catálogo local + consulta à API `pokemontcg.io`.
- `src/lib/supabase-sync.ts`: Módulo dedicado de persistência bidirecional nas 7 tabelas `tcg_*` (`fetchDatabaseFromSupabase` para hidratação no cold-start + sincronização de `tcg_customers`, `tcg_auctions`, `tcg_purchases`, `tcg_sales`, `tcg_reconciliations`, `tcg_upload_logs` e upload real para o bucket privado `tcg-uploads`).
- `src/lib/db-store.ts`: Camada de persistência híbrida (`ensureHydratedDatabase` hidratando do Supabase no cold-start em todas as rotas `GET` + cache local / `/tmp` + sincronização assíncrona via `supabase-sync.ts`).
- `DEPLOY.md`: Guia rápido de publicação na Vercel (opção imediata via GitHub) e retomada no Netlify.
- **9 rotas de API** em `src/app/api/`, todas protegidas por `verifyRBAC`:
  - `/api/purchases`, `/api/sales`, `/api/reconciliation`, `/api/customers`, `/api/treasury`, `/api/spreadsheets/template`, `/api/spreadsheets/parse`, `/api/pokemon-tcg/search`, `/api/auth/session`.

### D. Frontend Temático & Ícones Pokémon-Lucide (`@AgenteFrontend` & `@AgenteUXBenchmark`)
- Ativos copiados de `Documentação inicial/Image/` para `public/brand/` (`tdk-banner.jpeg`, `regras-lances.jpeg`, `foto-carta-leilao.jpeg`, `etiquetas_tdk_couts_tcg_10_por_folha.pdf`).
- Ícones SVG autorais em padrão Lucide (`24x24`, `strokeWidth={2}`) em `src/components/icons/pokemon-lucide.tsx`: `PikachuIcon`, `PokeballIcon`, `MasterballIcon`, `TcgCardStackIcon`, `TdkCrownIcon`, `ThunderboltIcon`.
- Interface completa em Next.js 15 + Tailwind CSS com **Light Mode como padrão** (suporte a Dark Mode via toggle), **marcas d'água de contorno Pokémon nas laterais** (`src/components/PokemonSideWatermarks.tsx`), **navegação superior limpa** (sem caixa roxa, apenas texto e ícone coloridos quando selecionados), **botões no estilo outline** e emblema/ícones de **Pokébola** (`PokeballIcon`) no lugar da coroa:
  - `src/components/PokemonSideWatermarks.tsx` (contornos Pikachu, Pokébola, Carta TCG, Eevee e Raio nas laterais)
  - `src/components/HeaderBar.tsx` (emblema Pokébola outline + navegação limpa + seletor RBAC + toggle tema)
  - `src/components/DashboardTab.tsx` (banner claro sem barra roxa escura, KPIs, gráfico por leilão, alertas PIX e guia de lances)
  - `src/components/PurchasesTab.tsx`, `PurchasesModal.tsx`, `SpreadsheetUploadModal.tsx`
  - `src/components/SalesTab.tsx`
  - `src/components/AccountingTab.tsx`
  - `src/components/CustomersLabelsTab.tsx` (Resumo WhatsApp + Folha A4 com 10 Etiquetas TDK & COUTS TCG)
  - `src/components/TreasuryTab.tsx`

### E. Qualidade e Testes Validados (`@AgenteQA` — 14/12/2026)
- `npm run qa:design` (`scripts/enforce-design-system.mjs`): **Passou** — 37 arquivos validados, 100% das funções `<= 100` linhas, `verifyRBAC` em 100% das rotas, Tailwind CSS + Lucide estritos.
- `npx tsc --noEmit`: **Passou** (exit code 0).
- `npm run build`: **Passou** (Next.js 15.5.29, 13 rotas compiladas).
- `npx playwright test` (`tests/e2e.spec.ts`): **6 passed (7.7s)** no Chromium real (login `admin123` Thiago/Gabrielle/Andressa, estado inicial limpo com Minhas Compras = `R$ 4.123,76` e demais menus zerados, **CRUD completo — Criar, Editar e Excluir — em todos os 5 menus**: Minhas Compras, Arremates, Contabilidade, Clientes & Etiquetas e Tesouraria, upload resiliente e RBAC `401`/`403`).
- Bancos local e remoto verificados após limpeza: **3 perfis**, **343 compras reais (`R$ 4.123,76` / `412376` centavos, 0 alocado)** e **0 registros** em `tcg_sales`, `tcg_auctions`, `tcg_customers` e `tcg_reconciliations`.

---

## 2. Em que passo estamos agora?

- **MVP + Fase 2 + Refinos Visuais + Persistência Bidirecional Supabase ONLINE EM PRODUÇÃO na Vercel (`27/11/2026`).**
- **Produção Vercel (`https://tdk-couts-tcg.vercel.app`):**
  - Projeto `tdk-couts-tcg` (`prj_CFFTYQVqfnkcj2RR8SWAUepcmdLP`, time `thiiago-cc-s-projects`) vinculado ao GitHub `thiago-castr0/TDK-Couts-tcg` (`main`) com deploy contínuo ativo.
  - 4 variáveis de ambiente configuradas (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `TCG_BACKEND_SECRET`).
  - Deploy `dpl_DjWtKpcNMksQbDRDRNS94TLxXiX4` (`READY`, build em 43s) verificado em produção: `GET /` retornando HTTP `200`, `GET /api/purchases` sem credenciais retornando HTTP `401` (RBAC ativo) e `GET /api/purchases?limit=1` autenticado hidratando **343 compras = `R$ 4.123,76`** diretamente do Supabase.
- **Supabase (`lafvgkbxmxwhvgiwnxgp`) em produção:**
  - 7 tabelas isoladas `tcg_*` populadas (343 compras = `R$ 4.123,76`) + bucket privado `tcg-uploads`.
  - Módulo `src/lib/supabase-sync.ts` (`fetchDatabaseFromSupabase` + `sync*ToSupabase` + `recordSpreadsheetUploadToSupabase`) conectado a `ensureHydratedDatabase()` e às rotas de API via ponte SHA-256 (`supabase/migrations/20261119000002_tcg_backend_bridge.sql`).
- **GitHub sincronizado:** Código publicado em `https://github.com/thiago-castr0/TDK-Couts-tcg.git` (branch `main`).
- **Netlify (alternativo mantido em standby):** Projeto `tdk-couts-tcg` (`dd321459-4a29-4b98-897f-1b4fb2078375`) permanece pausado pelo limite de créditos da conta `castro-thiagoux`.

---

## 3. Próximos Passos (Pós-Lançamento do MVP)

1. **Validação Real em Produção (`https://tdk-couts-tcg.vercel.app`):**
   - Navegar por todas as abas online (Dashboard, Minhas Compras, Arremates, Contabilidade De-Para, Cobrança WhatsApp, Etiquetas 10-por-folha e Tesouraria) com Thiago e Gabriele.
2. **Autenticação Real com E-mail/Senha (Supabase Auth — Recomendado para Produção):**
   - Substituir/proteger o seletor rápido de perfil RBAC por tela de login real (`ADMIN`, `PARTNER`, `TREASURER`) vinculada ao Supabase Auth.
3. **Domínio Customizado (Opcional):**
   - Caso queira um domínio próprio (ex.: `leiloes.tdkcoutstcg.com.br`), adicionar no projeto `tdk-couts-tcg` da Vercel.
4. **Pendência de Segurança Legada no Supabase (Decisão do Thiago):**
   - Decidir se quer habilitar RLS e criar políticas nas 12 tabelas antigas do e-commerce (`Produto`, `Pedido`, `Usuario`, etc.) no projeto `lafvgkbxmxwhvgiwnxgp`.

---

## 4. Comandos Úteis para Retomada Rápida

```powershell
# Restaurar banco local limpo (343 compras = R$ 4.123,76)
node scripts/seed-db.mjs

# Rodar auditoria QA (Harness <100 linhas, RBAC, Tailwind + Lucide)
npm run qa:design

# Build de produção (no Windows usar fora do sandbox se SWC der os error 5)
npm run build

# Rodar suíte E2E Playwright (6 testes)
npx playwright test

# Subir servidor em modo dev
npm run dev
```

*(Nota Windows/Node v24: caso precise rodar `npm install` ou `npx playwright install` novamente na máquina, usar `$env:NODE_OPTIONS="--use-system-ca"` por conta da cadeia de certificados SSL do sistema.)*
