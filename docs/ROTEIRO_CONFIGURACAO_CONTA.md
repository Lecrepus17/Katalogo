# Roteiro Passo a Passo — Configuração de Contas (Google Drive & IA Vision)

Este guia foi feito para você configurar tudo **uma única vez**, de forma simples e segura, e depois me passar apenas os identificadores públicos para eu embutir no próximo APK e na versão Web/PC.

> [!CAUTION]
> **Regra de Ouro de Segurança**
> - **NUNCA** me envie chaves secretas de IA (`GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`) para colocar no APK ou no GitHub.
> - Todas as chaves secretas ficam **somente nos Secrets do Supabase**.
> - No final deste guia há uma lista exata dos únicos dados públicos que você precisa me passar.

---

## Parte 1 — Google Cloud Console (Google Drive OAuth para Android e PC)

Objetivo: permitir que o app conecte na sua conta Google Drive com **1 clique** e mantenha a sessão conectada por tempo indeterminado (sem pedir login a cada 7 dias).

### 1.1 Criar projeto e ativar a API do Google Drive
1. Acesse [console.cloud.google.com](https://console.cloud.google.com/) e faça login com sua conta Google.
2. No topo da tela, clique no seletor de projetos → **Novo projeto** → nomeie como `Katalogo` → clique em **Criar**.
3. Certifique-se de que o projeto `Katalogo` está selecionado no topo.
4. No menu lateral esquerdo, vá em **APIs e serviços → Biblioteca**.
5. Pesquise por **`Google Drive API`**, clique nela e depois em **Ativar**.

### 1.2 Configurar a Tela de Permissão OAuth e Publicar
1. No menu lateral, vá em **Google Auth Platform → Visão geral** (ou *APIs e serviços → Tela de permissão OAuth*).
2. Clique em **Começar** (se for a primeira vez):
   - **Nome do app**: `Katalogo`
   - **E-mail de suporte**: seu e-mail do Google
   - **Público-alvo (Audience)**: selecione **Externo (External)**
   - **Dados de contato do desenvolvedor**: seu e-mail do Google
   - Conclua a criação.
3. Em **Acesso a dados (Scopes)**, clique em **Adicionar ou remover escopos** e marque:
   - `https://www.googleapis.com/auth/drive.file` *(permite que o app gerencie apenas os próprios arquivos de backup)*
   - `openid`
   - `email` (`.../auth/userinfo.email`)
   - `profile` (`.../auth/userinfo.profile`)
   - Clique em **Atualizar** e **Salvar e continuar**.
4. **Passo mais importante (para não expirar em 7 dias)**:
   - Vá em **Público-alvo (Audience)**.
   - Clique em **Publicar aplicativo (Publish App)** e confirme para mudar o status de *Em teste* para **Em produção (In Production)**.
   - *Observação*: para uso pessoal não precisa enviar para verificação oficial do Google; na primeira vez que logar aparecerá uma tela de aviso onde basta clicar em **Avançado → Acessar Katalogo**.

### 1.3 Descobrir a impressão digital SHA-1 do APK Android
1. Abra o terminal na pasta do projeto (`Katalogo`) e rode:
   ```powershell
   npx eas credentials -p android
   ```
2. Se pedir login, entre com sua conta do Expo (`expo.dev`).
3. Escolha o perfil **`production`** (e repita depois se quiser conferir **`preview`** — geralmente usam a mesma keystore do EAS).
4. Selecione **Keystore: Manage everything needed to build your project**.
5. Copie o valor exibido em **`SHA1 Fingerprint`** (formato `AA:BB:CC:DD:...`).

### 1.4 Criar o Client ID do Android (APK)
1. No Google Cloud Console, vá em **APIs e serviços → Credenciais** (ou *Google Auth Platform → Clientes*).
2. Clique em **+ Criar credenciais → ID do cliente OAuth**.
3. Configure assim:
   - **Tipo de aplicativo**: `Android`
   - **Nome**: `Katalogo Android`
   - **Nome do pacote**: `com.katalogo.app`
   - **Impressão digital do certificado SHA-1**: cole o `SHA1 Fingerprint` do passo 1.3
4. Clique em **Criar** e copie o **`Client ID`** gerado (termina em `.apps.googleusercontent.com`).
   - *Esse é o valor de `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`.*

### 1.5 Criar o Client ID da Web (PC / PWA)
1. Ainda em **Credenciais → + Criar credenciais → ID do cliente OAuth**:
   - **Tipo de aplicativo**: `Aplicativo da Web`
   - **Nome**: `Katalogo Web PC`
   - **Origens JavaScript autorizadas**:
     - `http://localhost:8081`
     - *(opcional)* URL pública se você hospedar o PWA (ex.: `https://katalogo.vercel.app`)
   - **URIs de redirecionamento autorizados**:
     - `http://localhost:8081/oauthredirect`
     - *(opcional)* `https://SEU-DOMINIO/oauthredirect`
2. Clique em **Criar** e copie o **`Client ID`** gerado (termina em `.apps.googleusercontent.com`).
   - *Esse é o valor de `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.*
   - *(Opcional no PC)*: se quiser sessão permanente também no navegador do PC, você pode copiar o `Client Secret` e colar uma vez diretamente no app Web em **Ajustes → Opções Avançadas** (não envie esse segredo para mim).

---

## Parte 2 — IA Vision no Supabase (Chaves Seguras + Deploy da Correção)

O `eas.json` do projeto já está apontando para o seu Supabase:
- **Project URL**: `https://mgtgvrttvdprbudowhef.supabase.co`
- **Project Ref**: `mgtgvrttvdprbudowhef`
- **Edge Function**: `vision-catalog-proxy`

### 2.1 Obter ou conferir as 3 chaves de IA gratuitas
1. **Gemini Flash (Principal)**:
   - Use sua chave atual (`AIza...` do [aistudio.google.com/apikey](https://aistudio.google.com/apikey) ou `AQ....` do Vertex AI).
2. **Groq Vision (Fallback #1 — ultra rápido)**:
   - Acesse [console.groq.com/keys](https://console.groq.com/keys) → **Create API Key** → nome `Katalogo Vision` → copie a chave `gsk_...`.
3. **OpenRouter (Fallback #2 — modelos gratuitos)**:
   - Acesse [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys) → **Create API Key** → nome `Katalogo Vision` → copie a chave `sk-or-v1-...`.
   - Em **Settings → Privacy**, confirme que os modelos gratuitos (`:free`) estão permitidos caso apareça algum aviso.

### 2.2 Salvar as chaves nos Secrets do Supabase
Você pode fazer pelo **Dashboard Web** (mais fácil):
1. Acesse [supabase.com/dashboard](https://supabase.com/dashboard) e abra o projeto `mgtgvrttvdprbudowhef`.
2. Vá em **Edge Functions → Secrets** (ou *Project Settings → Edge Functions*).
3. Cadastre/confira exatamente estes 3 nomes:
   - `GEMINI_API_KEY` → sua chave Gemini
   - `GROQ_API_KEY` → sua chave `gsk_...`
   - `OPENROUTER_API_KEY` → sua chave `sk-or-v1-...`

*(Ou pelo terminal)*:
```powershell
npx supabase login
npx supabase link --project-ref mgtgvrttvdprbudowhef
npx supabase secrets set GEMINI_API_KEY="SUA_CHAVE" GROQ_API_KEY="SUA_CHAVE" OPENROUTER_API_KEY="SUA_CHAVE"
```

### 2.3 Publicar a nova versão da Edge Function (IMPORTANTE!)
Nós corrigimos os modelos Vision do Groq (`llama-4-scout-17b-16e-instruct` e `llama-4-maverick-17b-128e-instruct`) e aumentamos o timeout para `25s` no arquivo `supabase/functions/vision-catalog-proxy/index.ts`.

Para ativar essas correções no servidor, rode uma vez no terminal da pasta `Katalogo`:
```powershell
npx supabase functions deploy vision-catalog-proxy --no-verify-jwt
```

### 2.4 Testar se o proxy está ativo e com as chaves configuradas
Abra este link no navegador:
- `https://mgtgvrttvdprbudowhef.supabase.co/functions/v1/vision-catalog-proxy`

O retorno esperado deve ser:
```json
{
  "ok": true,
  "configured": {
    "gemini": true,
    "groq": true,
    "openrouter": true
  }
}
```

---

## Parte 3 — Dados que você precisa me passar

Depois de concluir as Partes 1 e 2, me responda preenchendo **apenas** estes dados públicos:

```text
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID = xxxxxxxxxxxx-xxxxxxxxxxxxxxxx.apps.googleusercontent.com
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID     = xxxxxxxxxxxx-xxxxxxxxxxxxxxxx.apps.googleusercontent.com
URL pública do PWA Web (opcional)    = (ex.: https://katalogo.vercel.app ou "só localhost")
```

E me confirme também:
- [ ] A **Google Drive API** foi ativada e o app OAuth foi marcado como **Em produção**.
- [ ] O link do Supabase retornou `"ok": true` com as chaves configuradas (`true`).
- [ ] O comando `npx supabase functions deploy vision-catalog-proxy --no-verify-jwt` rodou sem erro.

Assim que você me mandar esses dados, eu configuro no `eas.json` (e no build Web/PC) para que o próximo APK já venha **pronto para uso**, sem precisar digitar nada em Ajustes!
