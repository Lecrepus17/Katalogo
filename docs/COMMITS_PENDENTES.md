# 🎯 Commits Pendentes

Registro das alterações prontas para commit no padrão **Conventional Commits**, respeitando **isolamento estrito de arquivos** (proibido `git add .`).

---

## ⏳ Fila de Commits Pendentes

*(Nenhum commit pendente na fila atual.)*

---

## 📜 Histórico de Commits Recentes

### ✅ 1. Fundação Completa do Katalogo (Fase 1 / v0.1.0):
- **Título**: `feat(core,schema,vision,sync,ui): cria fundacao completa Offline-First e Multi-Colecao do Katalogo`
- **Descrição**:
  - Configura projeto Expo SDK 58 + React 19 + TypeScript estrito, assets PWA/mobile e governança completa (`GEMINI.md` + 11 skills em `.agents/skills/`)
  - Implementa camada Multi-Coleção com 5 presets nativos (prioridade `BEVERAGE_CAN_TEMPLATE`), normalização determinística e detector anti-duplicata multi-camadas
  - Implementa `ImageStorageService` (SHA-256 no Filesystem nativo e IndexedDB Web), `OfflineCollectionRepository`, `SmartMergeEngine` e `GoogleDriveSyncService`
  - Implementa `VisionCatalogService` multi-provider, `BarcodeLookupService` (`OpenFoodFacts`) e `BatchImportQueue` para lotes de 170+ fotos
  - Cria telas Expo Router (Prateleira, Modo "Já Tenho?" / Foto IA / Lote, Estatísticas & Coleções, Ajustes & Backup, Detalhes + Card exportável) e suíte com 20 testes verdes
