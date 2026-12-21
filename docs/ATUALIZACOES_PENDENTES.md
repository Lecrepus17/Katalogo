# 📋 Atualizações Pendentes para o Próximo Release

> **Versão Atual Publicada**: `0.4.0` (Android `versionCode: 4`)  
> **Versão Sugerida**: `0.5.0` (Motivo: Conjunto de 14 melhorias de paridade com o OrdoCompanion — OAuth Broker AES-256-GCM, Sync Reativo, Páginas Legais `/privacy` e `/terms`, Central de Suporte + Discord CLI, Onboarding + Manual, Busca Global `Ctrl+K` + Atalhos + `HorizontalScrollView`, Catálogo PDF, Estúdio de Cards, Códigos `KATALOGO-TPL/ITEM-v1`, Busca por Voz STT, Hardening de Segurança e Suíte E2E)  
> **Última Atualização**: 2026-12-21 00:56

> [!IMPORTANT]
> **Isolamento Estrito de Ciclo**: Este arquivo acumula **exclusivamente** o que foi desenvolvido a partir da `v0.4.0` para a futura versão (`0.5.0`). Tudo o que pertenceu à `v0.4.0` e versões anteriores já foi exportado para `docs/RELEASE_NOTES.md` e arquivado em `docs/HISTORICO_RELEASES.md`.

---

## 🚀 Resumo do Próximo Release v0.5.0 (Changelog de Usuário)
- **Segurança & Google Drive Permanente no PC**: cofre seguro multiplataforma (`SecureStore` / `sessionStorage` / RAM, sem `localStorage`), **Google OAuth Broker** (`AES-256-GCM`) para sessões duradouras na Web/PWA sem expor `client_secret`, **Sync Reativo** (auto-sync pós-edição, retorno ao app e volta da internet) e botão **Excluir Backup Nuvem**.
- **Páginas Legais & Central de Suporte**: rotas e HTML estáticos `/privacy` e `/terms`, modal legal no app, **Central de Suporte** integrada com diagnóstico opcional, histórico local e encaminhamento seguro via proxy Discord (`support-webhook`) + CLI de triagem (`scripts/discord_requests.js`).
- **UX Desktop/Mobile & Onboarding**: **Tour de Boas-Vindas** (4 passos), **Manual Interativo** pesquisável, **Busca Global (`Ctrl+K` / `Cmd+K`)**, fechamento de modais com **`Esc`** em pilha LIFO, guarda de histórico Web e `HorizontalScrollView` com setas/indicador para mouse no PC.
- **Exportações & Compartilhamento**: **Catálogo Visual / Checklist em PDF (`expo-print`)**, **Estúdio de Cards** (`1:1`, `4:5`, `9:16`, temas, opção de privacidade, PNG + SVG) e códigos compartilháveis **`KATALOGO-TPL-v1:`** / **`KATALOGO-ITEM-v1:`** com clipboard unificado.
- **Busca por Voz no Modo Mercado (STT)**: botão de microfone ao lado da busca offline para falar marca, sabor e volume com normalização em português (`expo-speech-recognition` / Web Speech API).
- **Correção no PWA Web/PC**: o build estático agora injeta corretamente o manifesto (`/manifest.json`), ícones, captura de instalação (`beforeinstallprompt`) e registro do Service Worker (`/sw.js`) no `index.html` mesmo no modo SPA (`output: "single"`).
- **Qualidade, Emulador & Documentação**: scripts `android:emu` / `android:emu:ps`, novos guias em `docs/` e suíte ampliada com **Hardening de Segurança** e **E2E** (`68/68` testes verdes).

---

## 📦 Detalhamento Técnico das Modificações

### ✨ Novas Funcionalidades (Features)
- **Segurança & OAuth Broker**: `src/utils/secureStorage.ts`, `supabase/functions/google-oauth-broker/index.ts`, atualização de `src/services/sync/GoogleAuthService.ts`, `eas.json` e migração silenciosa em `src/context/AppContext.tsx`.
- **Sync Reativo & Exclusão Remota**: `src/services/sync/CloudSyncManager.ts` e `GoogleDriveSyncService.deleteCloudBackup()`, integrados em `src/context/AppContext.tsx` e `src/app/(tabs)/settings.tsx`.
- **Páginas Legais (`/privacy` e `/terms`)**: `src/data/legalDocs.ts`, `src/components/LegalDocumentView.tsx`, `src/components/LegalDocumentModal.tsx`, `src/app/privacy.tsx`, `src/app/terms.tsx`, `public/privacy/index.html`, `public/terms/index.html` e validação em `scripts/build_web_pc.js`.
- **Central de Suporte & Discord CLI**: `supabase/migrations/20261221_support_rate_limits.sql`, `supabase/functions/support-webhook/index.ts`, helpers em `src/utils/secretObfuscator.ts`, `src/services/support/{types,SupportService}.ts`, `src/components/SupportCenterModal.tsx` e `scripts/discord_requests.js` (`requests:fetch`, `requests:ack`, `requests:test`, `requests:questions`).
- **UX Desktop, Onboarding & Manual**: `src/utils/webKeyboardShortcuts.ts`, `src/utils/webHistoryGuard.ts`, `src/utils/onboarding.ts`, `src/components/OnboardingModal.tsx`, `src/data/manualData.ts`, `src/components/AppManualModal.tsx`, `src/utils/quickSearch.ts`, `src/components/QuickSearchModal.tsx`, `src/utils/horizontalScrollMetrics.ts`, `src/components/HorizontalScrollView.tsx`, integração em `src/app/_layout.tsx`, `src/app/(tabs)/index.tsx` e `useWebEscapeClose` em `ImageViewerModal`, `BarcodeScannerModal` e `UpdateNotificationModal`.
- **PDF, Estúdio de Cards & Códigos Compactos**: `expo-print@~58.0.9`, `src/utils/clipboard.ts`, `src/utils/compactSharing.ts`, `src/utils/catalogPdfPrinter.ts`, `src/components/CatalogPdfExportModal.tsx`, `src/services/cardImage/svgCardRenderer.ts`, `src/components/CollectorShareCard.tsx`, `src/components/CardShareStudioModal.tsx`, integrados em `src/app/item/[id].tsx`, `src/app/(tabs)/collections.tsx` e `src/app/(tabs)/settings.tsx`.
- **Busca por Voz (STT)**: `expo-speech-recognition@^58.0.1`, `app.json` (`RECORD_AUDIO` + plugin), `src/services/voice/VoiceSearchService.ts` e botão `market-voice-search-btn` em `src/app/(tabs)/check-add.tsx`.
- **Scripts de Emulador & Documentação**: `scripts/iniciar_emulador_e_app.ps1`, `scripts/iniciar_emulador_e_app.bat`, `docs/MANUAL_DO_USUARIO.md`, `docs/GUIA_ATUALIZACOES.md`, `docs/GUIA_EMULADOR_E_BUILD_LOCAL.md`, `docs/README.md` e `README.md`.

### 🐛 Correções de Bugs (Fixes)
- `scripts/build_web_pc.js`: adiciona `injectPwaHtmlEnhancements(distDir)` antes de `verifyWebDistArtifacts(distDir)` para injetar metadados PWA, título, ícones, listener `beforeinstallprompt`/`appinstalled`, registro de `/sw.js` e fundo `#0B0F17` no `dist/index.html` gerado pelo Expo em modo `output: "single"`.

### 🧪 Testes Automatizados
- `tests/setup.ts`: mocks de `localStorage`, `getMockSecureStoreSnapshot()`, `expo-print` e `expo-speech-recognition`.
- `tests/securityHardening.test.ts`: validação de `secureStorage`, `google-oauth-broker`, `support-webhook` e auditoria estática de ausência de segredos em `src/` e `eas.json`.
- `tests/syncAndSupport.test.ts`: testes de `CloudSyncManager`, `deleteCloudBackup`, refresh via broker handle e `SupportService`.
- `tests/uxNavigationAndDesktop.test.tsx`: testes de atalhos `Ctrl+K`/pilha `Esc`, `webHistoryGuard`, `horizontalScrollMetrics`, `onboarding`, `quickSearch` e modais.
- `tests/exportsSharingAndVoice.test.tsx`: testes de PDF sanitizado, SVG `1:1`/`4:5`/`9:16` + privacidade, roundtrip `KATALOGO-TPL/ITEM-v1`, `clipboard`, `VoiceSearchService` e UI.
- `tests/e2e/katalogoWorkflows.test.tsx`: fluxo ponta a ponta de importação de template por código e acesso aos novos controles em Ajustes.
- Validação final: `npm run test:all` verde (`tsc --noEmit` limpo, **68/68** testes passando, 0 falhas).

---

## 🛠️ Comando para Gerar o Próximo Release
```bash
npm run release 0.5.0
```
