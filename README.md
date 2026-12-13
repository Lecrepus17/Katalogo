# Katalogo

Catalogador inteligente de coleções **Offline-First** com **Visão Computacional (IA)**, projetado com arquitetura multi-coleção baseada em templates dinâmicos e caso de uso prioritário para gerenciamento de **Coleções de Latinhas de Bebidas**.

## Principais Recursos
- **Cadastro por Foto (Vision AI)**: Extração automática em JSON estruturado (`marca`, `linha`, `sabor`, `volumeMl`, `edicaoOuAno`, `paisOrigem`, `coresPredominantes`, `codigoBarras`, `tags`, `confiancaIa`) via Gemini Flash Vision, OpenRouter, Groq Vision, Ollama local ou heurística offline.
- **Importação em Lote (`BatchImportQueue`)**: Fila resiliente para processar dezenas ou centenas de fotos com geração automática de thumbnails, deduplicação por hash SHA-256, controle de rate-limit/retry e tela de revisão rápida.
- **Modo "Já Tenho?" (100% Offline)**: Busca instantânea sem acentos, chips facetados (`Marca -> Sabor -> Volume -> Status`), scanner de código de barras (`expo-camera` + fallback `OpenFoodFacts`) e alerta anti-duplicata inteligente.
- **Motor Multi-Coleção**: 5 presets nativos (*Latinhas & Bebidas*, *Miniaturas / Diecast*, *Moedas & Cédulas*, *Livros / Mangás / HQs* e *Coleção Livre Customizada*).
- **Sync & Offline-First**: Armazenamento nativo por hash SHA-256 (Filesystem no mobile / IndexedDB no Web PWA), mesclagem `SmartMergeEngine` com tombstones e sincronização incremental com Google Drive.

## Comandos
```bash
npm install
npm run typecheck
npm run test:all
npm run web
```
