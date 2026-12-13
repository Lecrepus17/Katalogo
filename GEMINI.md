# Diretrizes dos Agentes de IA — Katalogo

Bem-vindo ao repositório do **Katalogo**, um catalogador inteligente de coleções **Offline-First** com **Visão Computacional (IA)** e arquitetura **Multi-Coleção baseada em Templates Dinâmicos**, cujo caso de uso prioritário (Preset #1 Nativo) é o gerenciamento de **Coleções de Latinhas de Bebidas** (suportando importação em lote de 170+ fotos e consulta relâmpago no supermercado).

Este arquivo define os padrões arquiteturais, os Smart Testing Gates, as regras de domínio e o roteamento automático de agentes especializados.

---

## 1. Visão Geral da Stack Tecnológica

* **Framework Principal**: React `19.3.0`, React Native `0.88.0`, Expo `^58.0.25`, Expo Router `~58.0.26`
* **Linguagem**: TypeScript com tipagem estrita (`tsc --noEmit`)
* **Câmera, Mídia & Hash**: `expo-camera`, `expo-image-picker`, `expo-image-manipulator`, `expo-file-system`, `expo-crypto` (SHA-256)
* **Armazenamento Offline-First**: `@react-native-async-storage/async-storage` (metadados leves) + `ImageStorageService` (Filesystem nativo Android/iOS por hash SHA-256 / IndexedDB no Web PWA)
* **Motor de IA Multimodal**: Multi-provider em `src/services/ai/` (`Gemini Flash Vision`, `OpenRouter`, `Groq Vision`, `Ollama` local PC, e fallback `Offline` + `OpenFoodFacts` por código de barras)
* **Sincronização Híbrida**: `SmartMergeEngine` (Last-Write-Wins + tombstones `deletedItemIds`/`deletedCollectionIds` + manifesto incremental por `sha256`) + `GoogleDriveSyncService`
* **Testes**: Node.js Test Runner nativo com `tsx` (`tsx --test tests/*.test.ts tests/*.test.tsx`)

---

## 2. Comandos de Verificação & Smart Testing Gates

Execute o gate focado no escopo alterado antes de encerrar qualquer demanda:

```bash
# ⚡ Smart Testing Gates (Execução Rápida por Escopo):
npm run typecheck     # Validação estrita de tipos TypeScript
npm run test:schema   # Templates multi-coleção, normalização de marcas/volumes e detector anti-duplicata
npm run test:vision   # Prompts multimodais, parser JSON estrito, fila em lote e fallbacks
npm run test:sync     # SmartMergeEngine, tombstones, repositório offline e ImageStorage SHA-256
npm run test:front    # Telas Expo Router, componentes React e blindagem Hermes

# 🛡️ Suíte Completa (Obrigatória em Pré-Release ou Refatorações Globais):
npm run test:all      # Executa typecheck + todos os testes unitários e de UI
```

> [!IMPORTANT]
> **Nunca commite alterações que quebrem o `npm run typecheck` ou qualquer Smart Testing Gate do escopo modificado.**

---

## 3. Regras Canônicas do Domínio (Multi-Coleção & Latinhas)

1. **Arquitetura Multi-Coleção via Templates Dinâmicos**:
   * Toda entidade `Collection` é vinculada a um `CollectionTemplate` (`templateId`), que declara `fields`, `quickFacetKeys`, `duplicateKeyWeights` e `aiSystemPromptInstructions`.
   * Os 5 presets nativos obrigatórios são:
     1. `preset_beverage_cans` (**Latinhas & Bebidas** — Padrão)
     2. `preset_diecast` (**Miniaturas / Diecast**)
     3. `preset_coins_banknotes` (**Moedas & Cédulas**)
     4. `preset_books_manga` (**Livros / Mangás / HQs**)
     5. `preset_custom_free` (**Coleção Livre Customizada**)
2. **Normalização Rigorosa para Latinhas**:
   * `marca` sempre normalizada (`"Monster Energy"`, `"Coca-Cola"`, `"Red Bull"`, `"Guaraná Antarctica"`, etc.).
   * `volumeMl` sempre inteiro em mL (`269`, `310`, `350`, `355`, `473`, `500`), convertendo formatos como `"473 ml"`, `"0,473 L"` ou `"16 fl oz"`.
   * `searchTokens` pré-computados sem acentos e em lowercase para busca 100% offline instantânea.
3. **Detector Anti-Duplicata Multi-Camadas**:
   * Camada 1: Hash `sha256` idêntico de arquivo (`1.0`).
   * Camada 2: `codigoBarras` EAN/UPC idêntico (`>= 0.92`, diferenciando edições especiais quando aplicável).
   * Camada 3: Similaridade ponderada pelas `duplicateKeyWeights` do template (`exact_owned`, `wishlist_match`, `similar_warning`, `not_found`).
4. **Offline-First & Escalabilidade de Mídia (170+ Fotos)**:
   * Nunca armazenar blobs/DataURLs pesados dentro do JSON do `AsyncStorage`. Imagens ficam em arquivos no Mobile (`katalogo_media/full/` e `thumbs/`) ou no IndexedDB no Web PWA (`katalogo_media_db`), referenciadas por `sha256`.

---

## 4. Agentes Especializados & Roteamento Automático

> [!IMPORTANT]
> **Acionamento Automático Obrigatório**: O assistente principal deve identificar automaticamente o domínio da alteração e assumir ou delegar ao especialista correspondente (via `invoke_subagent` quando exigir paralelismo ou isolamento).

### 🗺️ Matriz de Roteamento Automático

| Domínio da Alteração | Gatilhos & Arquivos Afetados | Agente Especializado | Skill Vinculada | Ação Obrigatória |
| :--- | :--- | :--- | :--- | :--- |
| **Schemas, Presets & Deduplicação** | Templates multi-coleção, preset de Latinhas, normalização de marcas/volumes, detector de duplicatas.<br>• `src/types/collection.ts`<br>• `src/data/presets/**`<br>• `src/utils/normalization.ts`<br>• `src/utils/duplicateDetector.ts` | 🗂️ `collection-schema-architect` | `collection-schema-audit` | Auditar compatibilidade de schema, normalização determinística e cobertura em `npm run test:schema`. |
| **IA Vision, Barcode & Lote** | Prompts JSON multimodais, parsers resilientes, provedores LLM, `OpenFoodFacts` e `BatchImportQueue`.<br>• `src/services/ai/**`<br>• `src/types/ai.ts` | 👁️ `vision-catalog-engineer` | `vision-catalog-audit` | Garantir JSON estrito, rate-limit com retry/pausa em lotes de 170+ fotos e fallback offline/barcode via `npm run test:vision`. |
| **Interface, Prateleira & Modo Mercado** | Telas Expo Router, vitrine responsiva (360px até 1920px+), Modo "Já Tenho?" 1 mão, cards e tema claro/escuro.<br>• `src/app/**/*.tsx`<br>• `src/components/**`<br>• `src/theme/**` | 📱 `mobile-ui-expert` | `mobile-ui-audit` | Garantir ergonomia de 1 mão, `SafeAreaView`, alto contraste e contenção desktop (`maxWidth`) via `npm run test:front`. |
| **Offline-First, Mídia & Sync** | Repositório offline, IndexedDB/Filesystem SHA-256, `SmartMergeEngine`, tombstones e Google Drive/Supabase.<br>• `src/repositories/**`<br>• `src/services/sync/**`<br>• `src/services/media/**` | 🔄 `sync-offline-guardian` | `sync-offline-audit` | Proteger contra perda de dados, ressurreição de itens apagados e duplicação de mídia via `npm run test:sync`. |
| **Compatibilidade Android APK (Hermes)** | Runtime Hermes, câmera, galeria, `BackHandler`, Scoped Storage e `expo-sharing`.<br>• `app.json`, `src/utils/alert.ts`, `src/utils/cardExport.ts`, `src/components/BarcodeScannerModal.tsx` | 🤖 `android-apk-guardian` | `android-apk-audit` | Bloquear vazamento de `window`/`document`/`localStorage`/`indexedDB` fora de guardas `Platform.OS === 'web'`. |
| **Compatibilidade Web & Desktop PWA** | Manifesto PWA, Service Worker, IndexedDB de imagens, upload em lote no PC e export/import `.json`/`.zip`.<br>• `public/**`, `src/app/+html.tsx`, `src/utils/desktopPwa.ts` | 💻 `web-desktop-guardian` | `web-desktop-audit` | Garantir PWA standalone instalável, cache offline seguro e ergonomia desktop no PC. |
| **Testes & Confiabilidade** | Qualquer alteração de código ou criação de novos fluxos.<br>• `tests/**` | 🧪 `qa-reliability-engineer` | `run-suite` | Executar Smart Testing Gates + `npm run test:all` garantindo `typecheck` limpo. |
| **Triagem de Prints de Bugs** | Imagens em `docs/imagensDosProblemas/*.{png,jpg,jpeg,webp}` | 📸 Orquestrador Multi-Domínio | `screenshot-bug-triage` | Inspecionar cada print, corrigir, validar testes e remover os prints resolvidos. |
| **Triagem Crítica de Solicitações** | Novas ideias/bugs no chat ou backlog.<br>• `data/request_triage_questions.json`<br>• `docs/SOLICITACOES.md` | ⚖️ Orquestrador Crítico | `request-triage` | Avaliar criticamente contra SSOT sem bajulação antes de executar ou registrar em `docs/SOLICITACOES.md`. |
| **Governança de Releases** | Conclusão de entregas e versionamento SemVer.<br>• `docs/ATUALIZACOES_PENDENTES.md`<br>• `version.json` | 📋 `release-manager` | `update-recorder` | Manter `docs/ATUALIZACOES_PENDENTES.md` atualizado com o impacto SemVer do ciclo atual. |
| **Commits Semânticos & Isolados** | Preparação de commits no Git.<br>• `docs/COMMITS_PENDENTES.md` | 🎯 `git-commit-architect` | `commit-generator` | Gerar comando `git add <arquivos-exatos> && git commit ...` respeitando isolamento estrito de arquivos. |

---

## 5. Registro Obrigatório de Atualizações e Isolamento de Commits

> [!CAUTION]
> **Regra de Ouro de Isolamento Estrito de Commits (Ambiente Multi-Agente)**:
> * **É terminantemente proibido usar `git add .` ou `git add -A`** nos comandos gerados ou executados pelos agentes.
> * Em `docs/COMMITS_PENDENTES.md` e em commits executados no terminal, liste **apenas os caminhos exatos dos arquivos modificados ou criados pela sua demanda**, mantendo eventuais alterações paralelas intocadas.
> * Nenhuma interação com alterações de código deve ser encerrada sem atualizar `docs/ATUALIZACOES_PENDENTES.md` e `docs/COMMITS_PENDENTES.md` após validar `npm run typecheck` e os testes do escopo.
