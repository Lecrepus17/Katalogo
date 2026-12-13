# 📋 Atualizações Pendentes para o Próximo Release

> **Versão Atual em Desenvolvimento**: `0.1.0` (Fundação / MVP Base)  
> **Versão Sugerida**: `0.1.0` (Commit inicial da Fase 1 validado em `npm run test:all`)  
> **Última Atualização**: 2026-12-13 22:05

---

## 🚀 Resumo do Ciclo `v0.1.0`
- Scaffolding completo do **Katalogo** em Expo SDK `^58.0.25`, React `19.3.0`, React Native `0.88.0`, Expo Router `~58.0.26` e TypeScript estrito.
- Governança completa com `GEMINI.md`, Smart Testing Gates (`typecheck`, `test:schema`, `test:vision`, `test:sync`, `test:front`, `test:all`), 11 skills em `.agents/skills/`, `data/request_triage_questions.json` e `docs/SOLICITACOES.md`.
- Motor Multi-Coleção (`Collection`, `CollectionTemplate`, `CatalogItem`) com 5 presets nativos e prioridade ao `BEVERAGE_CAN_TEMPLATE`, normalização determinística (`normalization.ts`) e detector anti-duplicata multi-camadas (`duplicateDetector.ts`).
- Armazenamento de mídia por SHA-256 (`ImageStorageService`: Filesystem no mobile / IndexedDB no Web PWA), repositório local (`OfflineCollectionRepository`), `SmartMergeEngine` com tombstones e `GoogleDriveSyncService`.
- Serviço Multimodal de IA Vision (`Gemini Flash`, `OpenRouter`, `Groq`, `Ollama`, `Offline`), lookup de código de barras (`BarcodeLookupService` + `OpenFoodFacts`) e fila resiliente de importação em lote (`BatchImportQueue`).
- Interface Expo Router com temas *Escuro Vitrine* / *Claro Mercado*, Prateleira facetada, Modo "Já Tenho?" + Foto IA + Lote, Estatísticas/Multi-Coleção, Ajustes/Backup/PWA e Detalhes com Card PNG compartilhável.

---

## 📦 Detalhamento Técnico das Modificações

### ✨ Novas Funcionalidades (Features)
- `src/types/collection.ts`, `src/data/presets/collectionPresets.ts`, `src/utils/normalization.ts`, `src/utils/duplicateDetector.ts`
- `src/services/media/ImageStorageService.ts`, `src/repositories/IDataRepository.ts`, `src/repositories/OfflineCollectionRepository.ts`
- `src/services/sync/types.ts`, `src/services/sync/SmartMergeEngine.ts`, `src/services/sync/GoogleDriveSyncService.ts`
- `src/types/ai.ts`, `src/services/ai/VisionPromptBuilder.ts`, `src/services/ai/VisionJsonParser.ts`, `src/services/ai/BarcodeLookupService.ts`, `src/services/ai/VisionCatalogService.ts`, `src/services/ai/BatchImportQueue.ts`
- `src/theme/*`, `src/context/AppContext.tsx`, `src/utils/*`, `src/components/*`, `src/app/**/*`, `public/*`

### 🧪 Testes Automatizados (20/20 aprovados)
- `tests/collectionSchema.test.ts` & `tests/duplicateDetector.test.ts` (`npm run test:schema`: 8/8)
- `tests/visionCatalog.test.ts` & `tests/batchImportQueue.test.ts` (`npm run test:vision`: 4/4)
- `tests/smartMerge.test.ts`, `tests/repository.test.ts` & `tests/imageStorage.test.ts` (`npm run test:sync`: 4/4)
- `tests/frontendScreens.test.tsx` (`npm run test:front`: 4/4, incluindo auditoria estática Hermes Android)
