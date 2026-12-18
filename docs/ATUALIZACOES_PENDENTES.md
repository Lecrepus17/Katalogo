# 📋 Atualizações Pendentes para o Próximo Release

> **Versão Atual em Desenvolvimento**: `0.2.0` (Fase 2 — Sync Completo, Backup ZIP, UX, Visuais & Empacotamento)  
> **Versão Sugerida**: `0.3.0` (`minor` — novo sistema extensível de visuais/temas duais Claro & Escuro, além de sincronização, backup `.zip` e UX)  
> **Última Atualização**: 2026-12-18

---

## 🚀 Resumo do Ciclo `v0.2.0`
- **Google Drive OAuth ao vivo + Sessão Persistente + Sync real de fotos**: autenticação via `expo-auth-session` com `access_type=offline` + `refresh_token` persistido no `SecureStore` (Android/iOS PKCE e Web/PC com Client Secret opcional), renovação proativa silenciosa (3 min antes de expirar e em segundo plano ao abrir o app), renovação silenciosa na Web (`prompt=none` + `login_hint`), retry automático em HTTP `401` e upload/download incremental real de fotos SHA-256 na subpasta `Katalogo_Backup/photos`.
- **Backup Completo Offline `.zip` (JSON + Imagens)**: empacotador/desempacotador ZIP puro Hermes-safe (`ZipArchiveUtil` + `BackupArchiveService`) com validação CRC-32, restauração de fotos em IndexedDB/Filesystem e mesclagem sem perda via `SmartMergeEngine`.
- **Sincronização Opcional em Nuvem via Supabase**: suporte completo a snapshot JSONB + Storage Bucket de fotos SHA-256 (`SupabaseSyncService`) e script SQL pronto em `docs/SUPABASE_SETUP.sql`.
- **Melhorias Práticas de UX nas Telas**:
  - **Modo Mercado ("Já Tenho?")**: atalhos 1-toque para *Cadastrar com Foto IA* (com campos pré-preenchidos) ou *+ Salvar na Wishlist*.
  - **Importação em Lote**: edição inline de campos extraídos pela IA, código de barras e status direto na revisão da fila, além de *Retentar Erros* e *Limpar Fila*.
  - **Detalhes do Item**: galeria horizontal de fotos (adicionar câmera/galeria, definir capa principal, remover foto) e scanner de código de barras na edição.
  - **Multi-Coleção**: renomear coleção, editar descrição, adicionar/remover campos em templates customizados e excluir coleções com tombstones.
- **Identidade Visual & Empacotamento**: logo definitivo em vitrine neon glassmorphic (`assets/logo-master.jpg` -> `assets/*.png` e `public/*.png` em `1024×1024`, `512×512`, `192×192`), badge do logo exibido no cabeçalho da Prateleira (`ShelfScreen`) e no card exportável (`CollectorShareCard`), `eas.json` configurado para build APK Android (`preview`) / AAB (`production`) e Service Worker atualizado para `katalogo-pwa-v3`.
- **Proxy Seguro de IA Vision no Supabase + Cadeia de Fallback (Padrão OrdoCompanion)**: nova Edge Function `supabase/functions/vision-catalog-proxy/index.ts` + `src/utils/secretObfuscator.ts` mantendo chaves secretas (`GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`) exclusivamente nos Secrets do Supabase (sem `.env` no APK!), suporte a chaves `AIza...` (AI Studio) e `AQ....` (Vertex AI Express), fallback automático multi-modelo e multi-provedor (Gemini → Groq Vision → OpenRouter → Heurística Offline), botão *Testar Conexão IA Vision* em Ajustes e roteiro completo salvo em `docs/ROTEIRO_PENDENTE.md`.
- **Esteira Automatizada de Release, APK & Web/PWA (Padrão OrdoCompanion)**: adicionados `scripts/create_release.js` (`npm run release`), `scripts/build_and_upload_apk.js` (`npm run build:apk` com monitoramento EAS + upload automático do `Katalogo.apk` na GitHub Release), `scripts/build_web_pc.js` (`npm run build:pc` / `npm run deploy:web`), `.github/workflows/release-apk.yml`, callback estático `public/oauthredirect.html` + `public/oauthredirect/index.html` e `eas.json` com perfil `production` gerando `.apk` + variáveis públicas do Supabase.
- **Sistema Extensível de Visuais (Temas Duais Claro & Escuro)**: arquitetura modular baseada em `defineThemePreset` com 7 visuais prontos (`Vitrine Esmeralda`, `Neon Arcade`, `Roxo Neon`, `Âmbar Retrô`, `Oceano Cobalto`, `Veludo Ametista`, `Galeria Minimal`), garantindo modo claro e escuro em todos os temas, tokens visuais (`cardRadius`, `boxRadius`, `buttonRadius`, `chipRadius`, `inputRadius`, `borderWidth`), persistência separada de preset/modo e galeria interativa em **Ajustes → Aparência & Visuais** (`ThemeAppearanceSelector`).

---

## 📦 Detalhamento Técnico das Modificações

### ✨ Novas Funcionalidades (Features)
- `src/utils/binary.ts`, `src/services/sync/ZipArchiveUtil.ts`, `src/services/sync/BackupArchiveService.ts`
- `src/services/sync/GoogleAuthService.ts`, `src/services/sync/GoogleDriveSyncService.ts` (upload/download incremental de fotos SHA-256)
- `src/services/sync/SupabaseSyncService.ts`, `docs/SUPABASE_SETUP.sql`
- `src/services/media/ImageStorageService.ts` (`storeRestoredMediaBase64`, `hasLocalMedia`), `src/utils/desktopPwa.ts` (`downloadBinaryFileOnWeb`)
- `src/context/AppContext.tsx` (OAuth Drive, Sync Drive com fotos, Sync Supabase, Backup ZIP, CRUD de coleções e templates)
- `src/app/(tabs)/index.tsx`, `src/app/(tabs)/settings.tsx`, `src/app/(tabs)/check-add.tsx`, `src/app/item/[id].tsx`, `src/app/(tabs)/collections.tsx`, `src/components/CollectorShareCard.tsx`
- `scripts/generate_brand_assets.js`, `assets/logo-master.jpg`, `assets/*.png`, `public/*.png`, `public/sw.js`, `eas.json`, `app.json`, `package.json`, `version.json`, `README.md`
- `src/theme/types.ts`, `src/theme/createThemePreset.ts`, `src/theme/presets/*`, `src/theme/themes.ts`, `src/theme/ThemeContext.tsx`, `src/theme/index.ts`, `src/theme/README.md`
- `src/utils/secretObfuscator.ts`, `supabase/functions/vision-catalog-proxy/index.ts`, `src/types/ai.ts`, `src/services/ai/VisionCatalogService.ts`, `docs/ROTEIRO_PENDENTE.md`
- `scripts/create_release.js`, `scripts/build_and_upload_apk.js`, `scripts/build_web_pc.js`, `.github/workflows/release-apk.yml`, `public/oauthredirect.html`, `public/oauthredirect/index.html`, `eas.json`, `package.json`
- `src/components/ThemeAppearanceSelector.tsx`, `src/components/CatalogItemCard.tsx`, `src/components/CollectorShareCard.tsx`, `src/components/DuplicateAlertBanner.tsx`, `src/app/(tabs)/settings.tsx`, `src/app/(tabs)/index.tsx`

### 🧪 Testes Automatizados
- `tests/zipBackup.test.ts` (ZIP CRC-32 + exportação/restauração completa Android -> Web)
- `tests/driveAndSupabaseSync.test.ts` (Google OAuth `access_type=offline`, `refresh_token`, renovação proativa/silenciosa Web+Android, upload/download real de fotos Drive e Supabase Sync)
- `tests/imageStorage.test.ts` (cobertura de `storeRestoredMediaBase64` e `hasLocalMedia`)
- `tests/frontendScreens.test.tsx` (atalho 1-toque Wishlist, edição de coleção, controles Fase 2 em Settings e auditoria estática Hermes Android)
- `tests/visionCatalog.test.ts` (validação `AIza`/`AQ.`/ofuscada, Proxy Seguro Supabase com `X-Katalogo-Signature`, fallback offline automático e fallback server-side Gemini 429 → Groq Vision 200)
- `tests/themeSystem.test.tsx` (validação estrutural dos 7 presets com modos claro/escuro obrigatórios, factory `defineThemePreset`, persistência no `AsyncStorage` e troca de visual na `SettingsScreen`)
