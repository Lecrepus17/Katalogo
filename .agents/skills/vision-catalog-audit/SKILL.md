---
name: vision-catalog-audit
description: >-
  Audita prompts multimodais JSON estritos, parser resiliente da IA Vision, fila de importação em lote (BatchImportQueue) para 170+ fotos, sanitização de chaves e fallback offline/OpenFoodFacts.
---

# Skill: Engenheiro de Visão Computacional & Lote (`vision-catalog-engineer`)

## Responsabilidades Obrigatórias
1. **Prompts Estruturados Dinâmicos (`src/services/ai/VisionPromptBuilder.ts`)**:
   - Construir instruções dinâmicas baseadas no `CollectionTemplate` ativo.
   - Injetar o vocabulário já existente na coleção (marcas/linhas) para evitar fragmentação de nomes ao catalogar centenas de fotos.
2. **Parser JSON Estrito (`src/services/ai/VisionJsonParser.ts`)**:
   - Extrair JSON mesmo quando envolvido em blocos markdown ou texto auxiliar do LLM.
   - Normalizar todos os campos usando `normalization.ts` e garantir `confiancaIa` limitado entre `0` e `1`.
3. **Fila em Lote (`src/services/ai/BatchImportQueue.ts`)**:
   - Suportar 170+ fotos com geração de thumbnails + SHA-256, pausa/retomada, delay de rate-limit configurável, retry automático em erros `429`/`503`/rede e deduplicação intra-lote.
4. **Provedores & Fallback (`VisionCatalogService.ts`, `BarcodeLookupService.ts`)**:
   - Suportar `gemini`, `openrouter`, `groq`, `ollama` e `offline`.
   - Lookup por código de barras 100% offline primeiro, com fallback opcional online em `OpenFoodFacts`.

## Verificação
Execute sempre:
```bash
npm run typecheck
npm run test:vision
```
