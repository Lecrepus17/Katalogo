# 🎯 Commits Pendentes

Registro das alterações prontas para commit no padrão **Conventional Commits**, respeitando **isolamento estrito de arquivos** (proibido `git add .`).

---

## ⏳ Fila de Commits Pendentes

*(Nenhum commit pendente na fila atual.)*

---

## 📜 Histórico de Commits Recentes

### ✅ 3. Identidade Visual da Marca na Prateleira e Card Exportável:
- **Título**: `feat(ui,pwa): atualiza identidade visual da marca e aplica logo na prateleira e card`
- **Descrição**:
  - Atualiza os ícones definitivos (`assets/*.png`, `public/*.png`), inclui `assets/logo-master.jpg` e gerador `scripts/generate_brand_assets.js`
  - Exibe a logo oficial do Katalogo no cabeçalho da Prateleira (`src/app/(tabs)/index.tsx`) e no `CollectorShareCard` (`src/components/CollectorShareCard.tsx`)

### ✅ 2. Fase 2 — Sync OAuth Drive/Fotos, Backup ZIP, Supabase, UX e Empacotamento (`v0.2.0`):
- **Título**: `feat(sync,media,ui,android,tests): implementa Fase 2 com OAuth Drive, ZIP, Supabase e UX`
- **Descrição**:
  - Implementa utilitários binários Hermes-safe, restauração de mídia SHA-256 (`storeRestoredMediaBase64`, `hasLocalMedia`) e backup completo `.zip` (JSON + imagens) com `SmartMergeEngine`
  - Implementa fluxo Google Drive OAuth ao vivo (`expo-auth-session`), upload/download incremental real de fotos na pasta `Katalogo_Backup/photos` e sincronização opcional via Supabase (`docs/SUPABASE_SETUP.sql`)
  - Adiciona edição inline na fila de importação em lote, atalho 1-toque no Modo Mercado (Foto IA / Wishlist), gestão completa de fotos no detalhe do item e edição/exclusão de coleções e templates customizados
  - Configura `eas.json` para APK Android, atualiza SW para `katalogo-pwa-v3`, eleva versão para `0.2.0` e expande suíte para 26 testes verdes

### ✅ 1. Fundação Completa do Katalogo (Fase 1 / v0.1.0):
- **Título**: `feat(core,schema,vision,sync,ui): cria fundacao completa Offline-First e Multi-Colecao do Katalogo`
- **Descrição**:
  - Configura projeto Expo SDK 58 + React 19 + TypeScript estrito, assets PWA/mobile e governança completa (`GEMINI.md` + 11 skills em `.agents/skills/`)
  - Implementa camada Multi-Coleção com 5 presets nativos (prioridade `BEVERAGE_CAN_TEMPLATE`), normalização determinística e detector anti-duplicata multi-camadas
  - Implementa `ImageStorageService` (SHA-256 no Filesystem nativo e IndexedDB Web), `OfflineCollectionRepository`, `SmartMergeEngine` e `GoogleDriveSyncService`
  - Implementa `VisionCatalogService` multi-provider, `BarcodeLookupService` (`OpenFoodFacts`) e `BatchImportQueue` para lotes de 170+ fotos
  - Cria telas Expo Router (Prateleira, Modo "Já Tenho?" / Foto IA / Lote, Estatísticas & Coleções, Ajustes & Backup, Detalhes + Card exportável) e suíte com 20 testes verdes
