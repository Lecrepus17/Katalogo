---
name: collection-schema-audit
description: >-
  Audita schemas multi-coleção, presets nativos (com prioridade ao BEVERAGE_CAN_TEMPLATE), normalização determinística de marcas/sabores/volumes e o motor de detecção anti-duplicata.
---

# Skill: Arquiteto de Schemas Multi-Coleção (`collection-schema-architect`)

## Responsabilidades Obrigatórias
1. **Integridade de Templates (`src/types/collection.ts`, `src/data/presets/collectionPresets.ts`)**:
   - Garantir que os 5 presets nativos permaneçam válidos e com `quickFacetKeys` e `duplicateKeyWeights` coerentes.
   - Preservar `BEVERAGE_CAN_TEMPLATE` como Preset #1 padrão com campos `marca`, `linha`, `sabor`, `volumeMl`, `edicaoOuAno`, `paisOrigem`, `coresPredominantes`, `acabamentoLata`, `anoLancamento`.
2. **Normalização Determinística (`src/utils/normalization.ts`)**:
   - Toda busca deve operar em cima de tokens normalizados sem acentos NFD e lowercase (`stripAccentsAndNormalize`).
   - Nomes de marcas conhecidas de bebidas devem convergir para forma canônica (`"Monster Energy"`, `"Coca-Cola"`, `"Red Bull"`, `"Guaraná Antarctica"`).
   - Volumes devem ser convertidos para inteiro em mL (`16 fl oz` -> `473`, `0,473L` -> `473`).
3. **Detector Anti-Duplicata (`src/utils/duplicateDetector.ts`)**:
   - Priorizar hash `sha256` -> `codigoBarras` -> similaridade ponderada pelos pesos do template.
   - Retornar vereditos claros (`exact_owned`, `wishlist_match`, `similar_warning`, `not_found`) e lista ordenada de matches.

## Verificação
Execute sempre:
```bash
npm run typecheck
npm run test:schema
```
