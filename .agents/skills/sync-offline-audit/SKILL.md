---
name: sync-offline-audit
description: >-
  Audita persistência Offline-First, repositório desacoplado, armazenamento SHA-256 de imagens (Filesystem + IndexedDB), SmartMergeEngine com tombstones e sincronização Google Drive.
---

# Skill: Guardião de Sync & Offline-First (`sync-offline-guardian`)

## Responsabilidades Obrigatórias
1. **Zero Perda de Dados & Tombstones**:
   - Toda exclusão de coleção ou item deve registrar seu ID em `deletedCollectionIds` / `deletedItemIds` para impedir ressurreição após merge com backup antigo.
   - `SmartMergeEngine.merge` deve resolver conflitos por `updatedAt` (Last-Write-Wins) e mesclar o manifesto de mídia por `sha256`.
2. **Separação Metadados vs. Mídia Pesada**:
   - `AsyncStorage` armazena apenas metadados JSON leves (nunca centenas de fotos em Base64 dentro do estado principal).
   - Imagens otimizadas e thumbnails são deduplicadas por `sha256` via `ImageStorageService` (Filesystem nativo no mobile, IndexedDB `katalogo_media_db` no Web PWA).

## Verificação
Execute sempre:
```bash
npm run typecheck
npm run test:sync
```
