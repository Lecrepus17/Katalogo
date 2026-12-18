# Katalogo

Catalogador inteligente de coleções **Offline-First** com **Visão Computacional (IA)**, projetado com arquitetura multi-coleção baseada em templates dinâmicos e caso de uso prioritário para gerenciamento de **Coleções de Latinhas de Bebidas**.

## Principais Recursos
- **Cadastro por Foto (Vision AI)**: Extração automática em JSON estruturado (`marca`, `linha`, `sabor`, `volumeMl`, `edicaoOuAno`, `paisOrigem`, `coresPredominantes`, `codigoBarras`, `tags`, `confiancaIa`) via Gemini Flash Vision, OpenRouter, Groq Vision, Ollama local ou heurística offline.
- **Importação em Lote (`BatchImportQueue`)**: Fila resiliente para processar dezenas ou centenas de fotos com geração automática de thumbnails, deduplicação por hash SHA-256, controle de rate-limit/retry, **edição inline na revisão** e reprocessamento de erros.
- **Modo "Já Tenho?" (100% Offline)**: Busca instantânea sem acentos, chips facetados (`Marca -> Sabor -> Volume -> Status`), scanner de código de barras (`expo-camera` + fallback `OpenFoodFacts`), alerta anti-duplicata inteligente e **atalho 1-toque para Foto IA ou Wishlist**.
- **Motor Multi-Coleção**: 5 presets nativos (*Latinhas & Bebidas*, *Miniaturas / Diecast*, *Moedas & Cédulas*, *Livros / Mangás / HQs* e *Coleção Livre Customizada*), com edição de nome/descrição, campos customizados dinâmicos e exclusão com tombstones.
- **Galeria & Card Exportável**: Gestão completa de múltiplas fotos por item (capa principal + fotos extras) e exportação de card PNG compartilhável.
- **Sync Híbrido & Backup Completo `.zip`**:
  - Backup offline completo em `.zip` (JSON + imagens SHA-256) e `.json` leve com `SmartMergeEngine`.
  - **Google Drive OAuth ao vivo** (`expo-auth-session`) com sincronização incremental de metadados e upload/download real de fotos na pasta `Katalogo_Backup/photos`.
  - **Sincronização opcional com Supabase** (Postgres JSONB + Storage Bucket; veja [docs/SUPABASE_SETUP.sql](docs/SUPABASE_SETUP.sql)).

## Comandos
```bash
npm install
npm run typecheck
npm run test:all
npm run web
npm run build:web     # Exporta bundle Web/PWA em dist/
npm run build:apk     # Gera APK Android via EAS (perfil preview em eas.json)
npm run assets:brand  # Regenera ícones definitivos (1024px, 512px, 192px)
```
