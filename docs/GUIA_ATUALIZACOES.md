# 🚀 Guia de Distribuição, Releases e Atualizações — Katalogo

## 1. Fluxo de Release
```bash
# 1. Validar tipagem e todos os testes (incluindo segurança e E2E)
npm run test:all

# 2. Preparar nova versão SemVer (ex.: 0.5.0)
npm run release 0.5.0
```

## 2. Build & Publicação Web / Desktop PWA
```bash
# Gerar bundle estático em dist/ e validar artefatos PWA, /oauthredirect, /privacy e /terms
npm run build:web

# Gerar e publicar em produção no EAS Hosting
npm run deploy:web
```

## 3. Build do APK Android
```bash
npm run build:apk
```

## 4. Deploy das Edge Functions do Supabase
As funções abaixo ficam em `supabase/functions/` e nunca devem expor segredos no APK/Web:
```bash
# 1. Proxy seguro de IA Vision
npx supabase functions deploy vision-catalog-proxy --no-verify-jwt

# 2. Google OAuth Broker (sessão duradoura Web/PWA sem Client Secret no cliente)
npx supabase secrets set GOOGLE_CLIENT_SECRET_WEB="<SEU_SECRET_WEB>"
npx supabase functions deploy google-oauth-broker --no-verify-jwt

# 3. Proxy seguro da Central de Suporte -> Discord
npx supabase secrets set DISCORD_SUPPORT_WEBHOOK_URL="..." DISCORD_BUGS_WEBHOOK_URL="..." DISCORD_SUGGESTIONS_WEBHOOK_URL="..."
npx supabase functions deploy support-webhook --no-verify-jwt
```
