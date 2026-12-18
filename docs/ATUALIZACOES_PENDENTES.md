# 📋 Atualizações Pendentes para o Próximo Release

> **Versão Atual em Desenvolvimento**: `0.2.0` (Fase 2 — Sync Completo, Backup ZIP, UX & Empacotamento)  
> **Versão Sugerida**: `0.2.0` (`minor` — novas funcionalidades de sincronização, backup `.zip`, melhorias de UX nas telas e empacotamento Android/Web)  
> **Última Atualização**: 2026-12-18

---

## 🚀 Resumo do Ciclo `v0.2.0`
- **Google Drive OAuth ao vivo + Sync real de fotos**: autenticação via `expo-auth-session` (Web implicit + Android/iOS PKCE) e upload/download incremental real de fotos SHA-256 na subpasta `Katalogo_Backup/photos` propagando `driveFileId` e URIs restauradas.
- **Backup Completo Offline `.zip` (JSON + Imagens)**: empacotador/desempacotador ZIP puro Hermes-safe (`ZipArchiveUtil` + `BackupArchiveService`) com validação CRC-32, restauração de fotos em IndexedDB/Filesystem e mesclagem sem perda via `SmartMergeEngine`.
- **Sincronização Opcional em Nuvem via Supabase**: suporte completo a snapshot JSONB + Storage Bucket de fotos SHA-256 (`SupabaseSyncService`) e script SQL pronto em `docs/SUPABASE_SETUP.sql`.
- **Melhorias Práticas de UX nas Telas**:
  - **Modo Mercado ("Já Tenho?")**: atalhos 1-toque para *Cadastrar com Foto IA* (com campos pré-preenchidos) ou *+ Salvar na Wishlist*.
  - **Importação em Lote**: edição inline de campos extraídos pela IA, código de barras e status direto na revisão da fila, além de *Retentar Erros* e *Limpar Fila*.
  - **Detalhes do Item**: galeria horizontal de fotos (adicionar câmera/galeria, definir capa principal, remover foto) e scanner de código de barras na edição.
  - **Multi-Coleção**: renomear coleção, editar descrição, adicionar/remover campos em templates customizados e excluir coleções com tombstones.
- **Identidade Visual & Empacotamento**: logo definitivo em vitrine neon glassmorphic (`assets/logo-master.jpg` -> `assets/*.png` e `public/*.png` em `1024×1024`, `512×512`, `192×192`), badge do logo exibido no cabeçalho da Prateleira (`ShelfScreen`) e no card exportável (`CollectorShareCard`), `eas.json` configurado para build APK Android (`preview`) / AAB (`production`) e Service Worker atualizado para `katalogo-pwa-v3`.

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

### 🧪 Testes Automatizados (26/26 aprovados)
- `tests/zipBackup.test.ts` (ZIP CRC-32 + exportação/restauração completa Android -> Web)
- `tests/driveAndSupabaseSync.test.ts` (Google OAuth Web/PKCE, upload/download real de fotos Drive e Supabase Sync)
- `tests/imageStorage.test.ts` (cobertura de `storeRestoredMediaBase64` e `hasLocalMedia`)
- `tests/frontendScreens.test.tsx` (atalho 1-toque Wishlist, edição de coleção, controles Fase 2 em Settings e auditoria estática Hermes Android)
