# 🗺️ Roteiro de Configuração Manual — Katalogo (Retomar Depois)

> [!TIP]
> **Novo guia completo e simplificado disponível:** consulte [`docs/ROTEIRO_CONFIGURACAO_CONTA.md`](./ROTEIRO_CONFIGURACAO_CONTA.md) para o passo a passo atualizado do Google Cloud (Android + Web SHA-1), deploy da Edge Function corrigida no Supabase e a lista exata de dados públicos para passar ao build do APK.

Este guia reúne tudo o que depende de contas externas, segredos de servidor ou dispositivo físico. Marque cada `[ ]` conforme for concluindo.

> [!CAUTION]
> **Regra de Segurança (Padrão OrdoCompanion):**
> - **Nunca** coloque `GEMINI_API_KEY`, `GROQ_API_KEY` ou `OPENROUTER_API_KEY` em código-fonte, GitHub ou `.env` do APK.
> - Todas as chaves de IA ficam **exclusivamente nos Secrets do Supabase**, acessadas pela Edge Function [`supabase/functions/vision-catalog-proxy/index.ts`](../supabase/functions/vision-catalog-proxy/index.ts).
> - No APK, entram apenas a URL pública e a `anon key` pública do Supabase (ou você cola uma vez em **Ajustes → Supabase**).

---

## ✅ Etapa 1 — Obter as Chaves de Fallback (Groq Vision e OpenRouter)

Você já tem a chave do **Gemini Flash (`AQ....`)** como provedor principal. Para ter a cadeia completa de fallback automático (**Gemini → Groq Vision → OpenRouter → Heurística Offline**):

### 1A. Tutorial — Chave Gratuita do Groq Vision (Fallback #1 — ultra rápido)
- [ ] Acesse [console.groq.com](https://console.groq.com/) e entre com sua conta Google ou GitHub.
- [ ] No menu lateral esquerdo, clique em **API Keys** (ou acesse direto [console.groq.com/keys](https://console.groq.com/keys)).
- [ ] Clique em **Create API Key**, dê o nome `Katalogo Vision` e clique em **Submit**.
- [ ] Copie a chave gerada (começa com `gsk_...`) e guarde em local seguro (ela só aparece uma vez).
- *Modelos Vision usados automaticamente pelo Katalogo*: `meta-llama/llama-4-scout-17b-16e-instruct` → fallback `meta-llama/llama-4-maverick-17b-128e-instruct`.

### 1B. Tutorial — Chave Gratuita do OpenRouter (Fallback #2 — catálogo amplo)
- [ ] Acesse [openrouter.ai](https://openrouter.ai/) e faça login com Google ou GitHub.
- [ ] Clique no seu avatar (canto superior direito) → **Keys** (ou acesse direto [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys)).
- [ ] Clique em **Create API Key**, nomeie como `Katalogo Vision`, deixe o limite opcional em branco (ou defina um teto) e clique em **Create**.
- [ ] Copie a chave gerada (começa com `sk-or-v1-...`).
- [ ] *(Recomendado para modelos `:free`)* Em **Settings → Privacy**, habilite o consentimento exigido pelos modelos gratuitos caso o OpenRouter solicite.
- *Modelos Vision usados automaticamente pelo Katalogo*: `google/gemini-2.5-flash` → `google/gemini-2.0-flash-exp:free` → `meta-llama/llama-3.2-11b-vision-instruct:free`.

---

## ☁️ Etapa 2 — Subir o Proxy Seguro de IA no Supabase (para funcionar direto no APK!)

### 2A. Criar o projeto e habilitar tabela + fotos
- [ ] Crie um projeto gratuito em [supabase.com](https://supabase.com/) (ex.: `katalogo`).
- [ ] No menu **SQL Editor**, cole e execute o conteúdo de [`docs/SUPABASE_SETUP.sql`](./SUPABASE_SETUP.sql) (cria a tabela `katalogo_backups`).
- [ ] No menu **Storage**, clique em **New bucket**, crie o bucket `katalogo-photos` e adicione políticas de leitura/escrita se for usar sync de fotos pelo Supabase.
- [ ] Em **Project Settings → API**, anote:
  - **Project URL** (`https://xxxxxxxx.supabase.co`)
  - **anon / publishable key** (somente a pública — **nunca** use `service_role` no app!)
  - **Project Ref** (o `xxxxxxxx` da URL)

### 2B. Salvar as chaves de IA nos Secrets do Supabase e publicar a Edge Function
No terminal da pasta do projeto (`Katalogo`):

- [ ] Faça login na CLI do Supabase e vincule seu projeto:
  ```powershell
  npx supabase login
  npx supabase link --project-ref <SEU_PROJECT_REF>
  ```
- [ ] Salve as chaves secretas **no servidor do Supabase** (substitua pelos seus valores reais):
  ```powershell
  npx supabase secrets set GEMINI_API_KEY="<SUA_CHAVE_GEMINI_AQ_OU_AIza>" GROQ_API_KEY="<SUA_CHAVE_GROQ_gsk>" OPENROUTER_API_KEY="<SUA_CHAVE_OPENROUTER_sk_or>"
  ```
  *(Dica: você também pode colar esses 3 secrets direto pela interface web em **Supabase Dashboard → Edge Functions → Secrets**.)*
- [ ] Faça o deploy da Edge Function `vision-catalog-proxy`:
  ```powershell
  npx supabase functions deploy vision-catalog-proxy --no-verify-jwt
  ```
  *(Usamos `--no-verify-jwt` porque o Katalogo é Offline-First sem login de usuário no Supabase e autentica o cliente via header `X-Katalogo-Signature` + `apikey`.)*
- [ ] Teste rápido no navegador abrindo `https://<SEU_PROJECT_REF>.supabase.co/functions/v1/vision-catalog-proxy`:
  - Deve retornar `{"ok":true,"configured":{"gemini":true,"groq":true,"openrouter":true}}`.

### 2C. Conectar o APK padrão ao seu Supabase (sem `.env` local de segredos!)
Para que qualquer APK instalado já venha apontando para o seu Proxy Supabase de fábrica:
- [ ] Cadastre as 2 variáveis **públicas** no Expo EAS (uma única vez):
  ```powershell
  npx eas env:create --name EXPO_PUBLIC_SUPABASE_URL --value "https://<SEU_PROJECT_REF>.supabase.co" --environment preview --visibility plaintext
  npx eas env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "<SUA_ANON_KEY_PUBLICA>" --environment preview --visibility plaintext
  ```
- [ ] No app, abra **Ajustes → Motor de IA Vision** e clique em **Testar Conexão IA Vision** — deve confirmar `Proxy Supabase validado!`.

---

## 🔐 Etapa 3 — Google Drive OAuth de Longa Duração (sem relogar toda semana)

- [ ] Acesse o [Google Cloud Console](https://console.cloud.google.com/), crie o projeto `Katalogo` e ative a **Google Drive API** em *APIs e serviços → Biblioteca*.
- [ ] Em **Google Auth Platform → Público-alvo (Audience)** (ou *Tela de permissão OAuth*):
  - Tipo: **Externo (External)**.
  - Escopos: `https://www.googleapis.com/auth/drive.file`, `openid`, `email`, `profile`.
  - **IMPORTANTE**: clique em **Publicar aplicativo (Publish App)** para mudar de *Em teste* para **Em produção (In Production)** — isso evita que o Google revogue o `refresh_token` a cada 7 dias!
- [ ] Em **APIs e serviços → Credenciais → Criar credenciais → ID do cliente OAuth**:
  - **Cliente Web (PC/PWA)**:
    - Origens JS autorizadas: `http://localhost:8081` (e sua URL `https://...` se hospedar o PWA).
    - Redirect URI autorizado: `http://localhost:8081/oauthredirect` (e `https://seu-dominio/oauthredirect`).
    - Copie o **Client ID** (e o **Client Secret** opcional no PC para ter `refresh_token` permanente).
  - **Cliente Android (APK)**:
    - Nome do pacote: `com.katalogo.app`.
    - Impressão digital SHA-1: obtenha após o Passo 4 com `npx eas credentials -p android`.
    - No Android, informe apenas o **Client ID** (PKCE já gera `refresh_token` permanente sem Client Secret).
- [ ] No Katalogo (**Ajustes → Google Drive OAuth**), cole o Client ID e clique em **Conectar com Google (OAuth)**.
  - Na 1ª vez (enquanto app pessoal), se aparecer tela de aviso do Google, clique em **Avançado → Acessar Katalogo**.

---

## 📱 Etapa 4 — Gerar e Instalar o APK no Celular Android

- [ ] Crie/entre na sua conta em [expo.dev](https://expo.dev/).
- [ ] No terminal da pasta do projeto:
  ```powershell
  npx eas login
  npx eas build:configure
  npm run build:apk
  ```
- [ ] Baixe o `.apk` pelo link/QR Code do EAS no celular, permita *Instalar apps desconhecidos* e instale.
- [ ] No 1º uso, conceda permissões de **Câmera** e **Galeria/Fotos**.

---

## 💻 Etapa 5 — Instalar no PC como App Desktop (PWA)

- [ ] **Uso local**: rode `npm run web`, abra `http://localhost:8081` no Chrome/Edge e clique no ícone de instalação na barra de endereços (ou em **Ajustes → Instalar Katalogo no PC**).
- [ ] **Uso online (HTTPS gratuito)**: rode `npm run build:web` e publique a pasta `dist/` na **Vercel**, **Netlify** ou **Cloudflare Pages** (build command: `npm run build:web`, output directory: `dist`).

---

## 🧪 Etapa 6 — Validações Finais no Mundo Real & GitHub

- [ ] Fazer os commits pendentes listados em [`docs/COMMITS_PENDENTES.md`](./COMMITS_PENDENTES.md) e enviar para o GitHub (`git push origin main`).
- [ ] Fotografar 1 lata real no celular e validar a extração automática via Proxy Supabase (Gemini Flash).
- [ ] Testar o leitor de código de barras no Modo **"Já Tenho?"** + atalho 1-toque para Wishlist/Foto IA.
- [ ] Exportar e compartilhar 1 **Card PNG** no WhatsApp/Instagram pela tela de detalhes do item.
- [ ] No PC, importar primeiro 5–10 fotos na aba **Lote** para validar a revisão inline antes de processar as 170+ fotos completas.
- [ ] Fazer 1 **Exportar Backup .zip** de segurança e 1 **Sincronizar Metadados & Fotos no Drive** para validar o ciclo PC ⇄ Celular.
