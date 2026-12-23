# 📜 Histórico de Releases Publicadas — Katalogo

Arquivo histórico contendo o registro imutável de cada versão lançada.

---

## 🚀 Release v0.6.1 (2026-12-23)

### Resumo de Usuário (GitHub Release Notes)
* **Corrigido o fundo em gradiente no Android APK**: substituídos os círculos translúcidos sobrepostos por shaders nativos reais (`backgroundImage` com `radial-gradient` + `linear-gradient` do React Native 0.88+), eliminando os círculos claros no celular e mantendo o modo *E-Ink Contraste Puro* totalmente sólido.

---

## 🚀 Release v0.6.0 (2026-12-23)

### Resumo de Usuário (GitHub Release Notes)
- Novo sistema de **10 Estilos de Interface Gráfica** (inspirado no Ordo Companion), combináveis livremente com os 7 temas de cor e modos Claro/Escuro (**140 combinações visuais**): *Vitrine de Vidro*, *Galeria & Museu*, *Neo-Brutalismo Pop*, *Terminal Arcade CRT*, *Diário de Colecionador*, *Gôndola Industrial*, *Alumínio Escovado*, *Álbum Polaroid*, *Soft Craft* e *E-Ink Contraste Puro*.
- Novo fundo atmosférico reativo ao tema e estilo, barra inferior customizável (incluindo modo cápsula flutuante) e **botão de paleta na Prateleira** abrindo o seletor rápido de Aparência & Estilos.
- Corrigida a exportação de **Catálogo em PDF no Android** (`KAT-SR4JU`): agora todas as fotos (inclusive coleções com mais de 120 itens, como 185+) são compactadas e embutidas corretamente no PDF em vez de exibir o ícone de imagem quebrada.
- Adicionado indicador de progresso (`Preparando fotos (X/Y)...`) durante a geração do PDF com imagens.

### Detalhamento Técnico Consolidado
### ✨ Novas Funcionalidades (Features)
- **Sistema de 10 Estilos de Interface Gráfica (3 eixos ortogonais)**:
  - `src/theme/typography.ts`: resolução offline-first de famílias tipográficas (`display`, `serif`, `mono`, `sans`) via `Platform.select`.
  - `src/theme/visualStyles.ts`: contratos, `VISUAL_STYLE_DEFINITIONS` (10 estilos), `normalizeVisualStyleId`, `getContrastingTextColor`, `resolveStyledThemeColors`, `resolveVisualStyleTokens`, `buildVisualTokensForTheme` e `getVisualSurfaceStyle` (Hermes + Web).
  - `src/theme/ThemeContext.tsx` e `src/theme/index.ts`: persistência independente `VISUAL_STYLE_STORAGE_KEY`, `visualStyle`, `setVisualStyleId`, `cycleVisualStyle` e `useThemedStyles`.
  - `src/components/AtmosphericBackground.tsx`: gradiente atmosférico multiplataforma com padrões Web (`grain`, `scanlines`, `grid`, `dots`, `stripes`) e orbes concêntricos leves no nativo.
  - `src/components/CustomBottomTabBar.tsx` e `src/app/(tabs)/_layout.tsx`: barra inferior adaptativa (cápsula flutuante, neo-brutal, tracejada CRT, traço de curadoria, E-Ink, etc.).
  - `src/components/ThemeAppearanceSelector.tsx` e `src/components/ThemeAppearanceModal.tsx`: grade 2 colunas para Cores do Tema (7) + Estilo da Interface (10) com miniaturas vivas, `useWebEscapeClose` e `BackHandler` Android.
  - Aplicação de superfícies, fundo atmosférico e tipografia em `src/app/_layout.tsx` (`NavThemeProvider` eliminando faixa cinza `#f2f2f2`), `src/app/(tabs)/index.tsx` (botão de paleta, header responsivo 2 linhas em `< 480px` e rótulo `Compartilhar`), `src/app/(tabs)/settings.tsx`, `src/app/(tabs)/collections.tsx`, `src/app/(tabs)/check-add.tsx`, `src/app/item/[id].tsx`, `src/components/CatalogItemCard.tsx`, `src/components/CollectorShareCard.tsx` (priorizando cor do tema ativo) e `src/components/DuplicateAlertBanner.tsx`.
  - Correções pós-inspeção visual no Chrome: navegação da `CustomBottomTabBar` compatível com `navigateToTab`/`emitter` do Expo Router 58, limpeza CSS `backgroundImage: 'none'` em `e_ink` (OLED `#000000` e papel `#FAF9F5`) e badge `Ativo` sobreposto no preview de `ThemeAppearanceSelector` evitando truncamento em `375px`.
  - `src/theme/README.md`: documentação atualizada dos 3 eixos e tabela dos 10 estilos.

### 🐛 Correções de Bugs (Fixes)
- **`KAT-SR4JU` (`SOL-ERR-001`) — Imagens quebradas no PDF Android**:
  - `src/services/media/ImageStorageService.ts`: adiciona `readMediaDataUriForPrint` que converte mídias locais (`file://`), caminhos canônicos pós-sync (`idb://` -> `katalogo_media/thumbs/` ou `full/`) e imagens Web para `data:image/...;base64,...` sanitizado, redimensionando imagens `full` ou > 40 KB para `280px` JPEG `0.68` com limpeza de temporários.
  - `src/utils/catalogPdfPrinter.ts`: adiciona `getPrimaryItemMedia`, `getCatalogMediaPhotoKey` e `prepareCatalogPdfPhotoMap` (sem corte em 120 itens, concorrência controlada `6`), remove `file://` de `isEmbeddableImageUri` (evitando ícone quebrado no WebView do `expo-print`), ajusta `.photo-wrap img` e resolve fotos automaticamente em `exportCatalogPdf` quando `photoDataUriMap` não é informado.
  - `src/components/CatalogPdfExportModal.tsx`: remove `.slice(0, 120)`, usa `prepareCatalogPdfPhotoMap` e exibe progresso `Preparando fotos (done/total)...`.

### 📝 Governança & Backlog
- `docs/SOLICITACOES.md`: registra pendência `SOL-MEL-001` (configuração do leitor Discord no servidor dedicado do Katalogo) e move `SOL-ERR-001` (`KAT-SR4JU`) para o histórico de implementadas.

### 🧪 Testes Automatizados
- `tests/themeSystem.test.tsx`: validação dos 10 estilos gráficos × 7 temas × 2 modos (140 combinações), aliases de `normalizeVisualStyleId`, contraste `getContrastingTextColor`, overrides de superfície, `AtmosphericBackground` (Web/Android), `CustomBottomTabBar`, persistência `VISUAL_STYLE_STORAGE_KEY` em `SettingsScreen` e abertura/troca/fechamento do `ThemeAppearanceModal` em `ShelfScreen`.
- `tests/imageStorage.test.ts`: cobertura de `readMediaDataUriForPrint` no Android (thumb, pós-sync `idb://`, fallback `full`, `maxRawBytes`, limpeza de cache e ausente) e na Web.
- `tests/exportsSharingAndVoice.test.tsx`: teste de regressão `KAT-SR4JU` validando bloqueio de `file://`, incorporação automática `data:image/jpeg;base64,...` em `exportCatalogPdf` no Android e processamento de 130 itens em `prepareCatalogPdfPhotoMap`.

---

## 🚀 Release v0.5.0 (2026-12-21)

### Resumo de Usuário (GitHub Release Notes)
- **Segurança & Google Drive Permanente no PC**: cofre seguro multiplataforma (`SecureStore` / `sessionStorage` / RAM, sem `localStorage`), **Google OAuth Broker** (`AES-256-GCM`) para sessões duradouras na Web/PWA sem expor `client_secret`, **Sync Reativo** (auto-sync pós-edição, retorno ao app e volta da internet) e botão **Excluir Backup Nuvem**.
- **Páginas Legais & Central de Suporte**: rotas e HTML estáticos `/privacy` e `/terms`, modal legal no app, **Central de Suporte** integrada com diagnóstico opcional, histórico local e encaminhamento seguro via proxy Discord (`support-webhook`) + CLI de triagem (`scripts/discord_requests.js`).
- **UX Desktop/Mobile & Onboarding**: **Tour de Boas-Vindas** (4 passos), **Manual Interativo** pesquisável, **Busca Global (`Ctrl+K` / `Cmd+K`)**, fechamento de modais com **`Esc`** em pilha LIFO, guarda de histórico Web e `HorizontalScrollView` com setas/indicador para mouse no PC.
- **Exportações & Compartilhamento**: **Catálogo Visual / Checklist em PDF (`expo-print`)**, **Estúdio de Cards** (`1:1`, `4:5`, `9:16`, temas, opção de privacidade, PNG + SVG) e códigos compartilháveis **`KATALOGO-TPL-v1:`** / **`KATALOGO-ITEM-v1:`** com clipboard unificado.
- **Busca por Voz no Modo Mercado (STT)**: botão de microfone ao lado da busca offline para falar marca, sabor e volume com normalização em português (`expo-speech-recognition` / Web Speech API).
- **Correção no PWA Web/PC**: o build estático agora injeta corretamente o manifesto (`/manifest.json`), ícones, captura de instalação (`beforeinstallprompt`) e registro do Service Worker (`/sw.js`) no `index.html` mesmo no modo SPA (`output: "single"`).
- **Qualidade, Emulador & Documentação**: scripts `android:emu` / `android:emu:ps`, novos guias em `docs/` e suíte ampliada com **Hardening de Segurança** e **E2E** (`68/68` testes verdes).

### Detalhamento Técnico Consolidado
### ✨ Novas Funcionalidades (Features)
- **Segurança & OAuth Broker**: `src/utils/secureStorage.ts`, `supabase/functions/google-oauth-broker/index.ts`, atualização de `src/services/sync/GoogleAuthService.ts`, `eas.json` e migração silenciosa em `src/context/AppContext.tsx`.
- **Sync Reativo & Exclusão Remota**: `src/services/sync/CloudSyncManager.ts` e `GoogleDriveSyncService.deleteCloudBackup()`, integrados em `src/context/AppContext.tsx` e `src/app/(tabs)/settings.tsx`.
- **Páginas Legais (`/privacy` e `/terms`)**: `src/data/legalDocs.ts`, `src/components/LegalDocumentView.tsx`, `src/components/LegalDocumentModal.tsx`, `src/app/privacy.tsx`, `src/app/terms.tsx`, `public/privacy/index.html`, `public/terms/index.html` e validação em `scripts/build_web_pc.js`.
- **Central de Suporte & Discord CLI**: `supabase/migrations/20261221_support_rate_limits.sql`, `supabase/functions/support-webhook/index.ts`, helpers em `src/utils/secretObfuscator.ts`, `src/services/support/{types,SupportService}.ts`, `src/components/SupportCenterModal.tsx` e `scripts/discord_requests.js` (`requests:fetch`, `requests:ack`, `requests:test`, `requests:questions`).
- **UX Desktop, Onboarding & Manual**: `src/utils/webKeyboardShortcuts.ts`, `src/utils/webHistoryGuard.ts`, `src/utils/onboarding.ts`, `src/components/OnboardingModal.tsx`, `src/data/manualData.ts`, `src/components/AppManualModal.tsx`, `src/utils/quickSearch.ts`, `src/components/QuickSearchModal.tsx`, `src/utils/horizontalScrollMetrics.ts`, `src/components/HorizontalScrollView.tsx`, integração em `src/app/_layout.tsx`, `src/app/(tabs)/index.tsx` e `useWebEscapeClose` em `ImageViewerModal`, `BarcodeScannerModal` e `UpdateNotificationModal`.
- **PDF, Estúdio de Cards & Códigos Compactos**: `expo-print@~58.0.9`, `src/utils/clipboard.ts`, `src/utils/compactSharing.ts`, `src/utils/catalogPdfPrinter.ts`, `src/components/CatalogPdfExportModal.tsx`, `src/services/cardImage/svgCardRenderer.ts`, `src/components/CollectorShareCard.tsx`, `src/components/CardShareStudioModal.tsx`, integrados em `src/app/item/[id].tsx`, `src/app/(tabs)/collections.tsx` e `src/app/(tabs)/settings.tsx`.
- **Busca por Voz (STT)**: `expo-speech-recognition@^58.0.1`, `app.json` (`RECORD_AUDIO` + plugin), `src/services/voice/VoiceSearchService.ts` e botão `market-voice-search-btn` em `src/app/(tabs)/check-add.tsx`.
- **Scripts de Emulador & Documentação**: `scripts/iniciar_emulador_e_app.ps1`, `scripts/iniciar_emulador_e_app.bat`, `docs/MANUAL_DO_USUARIO.md`, `docs/GUIA_ATUALIZACOES.md`, `docs/GUIA_EMULADOR_E_BUILD_LOCAL.md`, `docs/README.md` e `README.md`.

### 🐛 Correções de Bugs (Fixes)
- `scripts/build_web_pc.js`: adiciona `injectPwaHtmlEnhancements(distDir)` antes de `verifyWebDistArtifacts(distDir)` para injetar metadados PWA, título, ícones, listener `beforeinstallprompt`/`appinstalled`, registro de `/sw.js` e fundo `#0B0F17` no `dist/index.html` gerado pelo Expo em modo `output: "single"`.

### 🧪 Testes Automatizados
- `tests/setup.ts`: mocks de `localStorage`, `getMockSecureStoreSnapshot()`, `expo-print` e `expo-speech-recognition`.
- `tests/securityHardening.test.ts`: validação de `secureStorage`, `google-oauth-broker`, `support-webhook` e auditoria estática de ausência de segredos em `src/` e `eas.json`.
- `tests/syncAndSupport.test.ts`: testes de `CloudSyncManager`, `deleteCloudBackup`, refresh via broker handle e `SupportService`.
- `tests/uxNavigationAndDesktop.test.tsx`: testes de atalhos `Ctrl+K`/pilha `Esc`, `webHistoryGuard`, `horizontalScrollMetrics`, `onboarding`, `quickSearch` e modais.
- `tests/exportsSharingAndVoice.test.tsx`: testes de PDF sanitizado, SVG `1:1`/`4:5`/`9:16` + privacidade, roundtrip `KATALOGO-TPL/ITEM-v1`, `clipboard`, `VoiceSearchService` e UI.
- `tests/e2e/katalogoWorkflows.test.tsx`: fluxo ponta a ponta de importação de template por código e acesso aos novos controles em Ajustes.
- Validação final: `npm run test:all` verde (`tsc --noEmit` limpo, **68/68** testes passando, 0 falhas).

---

## 🚀 Release v0.4.0 (2026-12-20)

### Resumo de Usuário (GitHub Release Notes)
- **Fotos maiores e sem corte + zoom**: imagens salvas em alta resolução (até `2048px`) com moldura vertical `3:4` (`contain`), visualizador em tela cheia com zoom (`1×/2×/3×` e duplo toque) e thumbnails reais geradas ao restaurar backups.
- **Performance e armazenamento para 170+ fotos**: Prateleira virtualizada (`FlatList` + `React.memo`), ordenação offline (Mais recentes, A–Z, Marca, Volume, Melhor Nota), codificação Base64 em chunks Hermes-safe, limpeza de temporários e fotos órfãs e persistência da fila em lote sem reter `visionBase64` na RAM.
- **Acabamento nativo Android APK**: Tab Bar Edge-to-Edge (`useSafeAreaInsets`) para Android 15+, remoção da permissão `RECORD_AUDIO`, ProGuard/Shrink Resources via `expo-build-properties`, ícone leve (`assets/favicon.png`) em runtime, contraste dinâmico da barra de navegação (`expo-navigation-bar`), atalho **Abrir Configurações** para permissões bloqueadas e `KeyboardAvoidingView` + `keyboardShouldPersistTaps="handled"`.
- **Scanner, detalhes e atualizações**: lanterna (`enableTorch`) + mira visual + feedback tátil (`expo-haptics`) no leitor de código de barras, alerta de alterações não salvas, duplicação de item e troca de coleção na tela do item, botão **Limpar fotos não utilizadas**, seção **Sobre o Aplicativo** com **Verificar Atualizações** e **Abrir Última Release** em Ajustes, pop-up modal global automático de atualização (padrão OrdoCompanion com comparativo de versões, changelog, modo obrigatório, dispensa por 24h e fallback resiliente para `releases/latest`) e nota de segurança em `docs/SUPABASE_SETUP.sql`.
- **"Já Tenho?" por Foto IA + Prateleira avançada**: consulta relâmpago por foto (reaproveitando foto/campos ao cadastrar), alternador **Grade ↔ Lista compacta**, filtros **Sem foto** / **Sem código**, **Seleção Múltipla** com ações em lote (status, mover coleção, excluir), compartilhamento de listas (Wishlist / Repetidas / Acervo) e barras visuais clicáveis em **Coleções**.
- **Resiliência, Backup & Produtividade**: `AppErrorBoundary` global com exportação JSON de emergência, rotas `oauthredirect.tsx` e `+not-found.tsx`, `useKeepScreenAwake` no Lote e Backup/Sync, indicador de **Saúde do Backup**, exportação de planilha **`.csv`** (UTF-8 com BOM para Excel/Sheets) e opção de **Sync automático Google Drive ao abrir o app**.
- **IA Vision mais confiável e clara**: correção dos modelos multimodais do Groq na Edge Function (`vision-catalog-proxy`), eliminação de nomes genéricos de câmera virando sabor falso no fallback offline e mensagens claras de conclusão ("✓ Análise concluída" com precisão real) e falha ("⚠️ IA indisponível" com botão "Tentar IA novamente").
- **Usabilidade e Importação em Lote**: aba renomeada para **Catalogar**, fluxo guiado em **3 passos** (1. Selecionar fotos → 2. Analisar com IA → 3. Salvar na coleção), barra de progresso real da fila, status em português, botão **Remover** em cada card e **Reanalisar** individual.
- **Ajustes limpos no APK + Guia de Configuração**: configurações técnicas (chaves de IA, Ollama, Supabase e credenciais manuais Google) recolhidas em **Opções Avançadas**; guia passo a passo completo criado em `docs/ROTEIRO_CONFIGURACAO_CONTA.md`.

### Detalhamento Técnico Consolidado
### ✨ Novas Funcionalidades (Features)
- `src/services/media/ImageStorageService.ts`: eleva armazenamento principal para até `2048px` (`0.9` JPEG), thumbnail para `640px` (`0.8`) e gera cópia dedicada `visionBase64` (`<= 1024px`) para envio leve à IA mantendo SHA-256 determinístico da foto completa.
- `src/components/ImageViewerModal.tsx`: novo visualizador modal em tela cheia (`resizeMode="contain"`, suporte a navegação entre fotos e `BackHandler` no Android).
- `src/components/CatalogItemCard.tsx`, `src/components/CollectorShareCard.tsx`, `src/app/item/[id].tsx`: moldura vertical `3:4` sem corte (`resizeMode="contain"`), `quality: 1` no seletor de fotos e abertura do visualizador ao tocar nas imagens.
- `src/app/(tabs)/_layout.tsx` & `src/app/(tabs)/check-add.tsx`: aba `Catalogar`, fluxo guiado em 3 passos na Importação em Lote, barra de progresso real, status traduzidos em português, botão **Remover** em todos os cards da fila, **Reanalisar** individual e feedback claro de conclusão/erro na Foto IA.
- `src/app/(tabs)/settings.tsx` & `src/context/AppContext.tsx`: visão padrão limpa no APK (Tema, Google Drive, Backup e PWA Web), seção recolhida **Opções Avançadas**, e suporte a `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` / `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.
- `eas.json` & `.env.example`: configura os Client IDs públicos do Google OAuth (Android APK e Web/PC) em todos os perfis de build (`development`, `preview`, `production`).
- `PRIVACY.md`: adiciona política de privacidade em português referenciada pela tela de Branding do Google OAuth.
- `docs/ROTEIRO_CONFIGURACAO_CONTA.md`: roteiro completo de configuração Google Cloud Console (SHA-1, Android/Web Client ID, status Em produção) e Supabase Secrets/deploy.
- `app.json`, `package.json`, `package-lock.json`, `src/app/(tabs)/_layout.tsx`, `src/theme/ThemeContext.tsx`: remove `RECORD_AUDIO`, adiciona `recordAudioAndroid: false`, ativa ProGuard/Shrink Resources (`expo-build-properties`), corrige Tab Bar Edge-to-Edge (`useSafeAreaInsets`) e sincroniza botões da barra de navegação Android (`expo-navigation-bar` `setStyle`).
- `src/utils/permissions.ts`: utilitário `alertPermissionDenied` com atalho `Linking.openSettings()` quando `canAskAgain === false` (integrado em `BarcodeScannerModal`, `check-add.tsx` e `item/[id].tsx`).
- `src/utils/binary.ts`: codificação `uint8ArrayToBase64` em chunks de `12288` bytes para evitar concatenação `O(n²)` em backups grandes no Hermes.
- `src/services/media/ImageStorageService.ts`: remove arquivos temporários do `ImageManipulator`, gera thumbnail redimensionada (`640px`) no `storeRestoredMediaBase64` nativo, adiciona `getLocalMediaStorageStats` e `cleanupOrphanedMediaFiles`.
- `src/services/ai/BatchImportQueue.ts` & `src/context/AppContext.tsx`: libera `visionBase64` após análise, persiste/hidrata fila em `@katalogo:batch_queue_v1`, executa limpeza automática de órfãs em segundo plano e expõe `getStorageStats` / `cleanupUnusedMedia`.
- `src/app/(tabs)/index.tsx`, `src/components/CatalogItemCard.tsx`, `src/components/CollectorShareCard.tsx`: virtualiza Prateleira com `FlatList`, adiciona ordenação rápida offline, envolve `CatalogItemCard` em `React.memo` e troca `assets/icon.png` (1,43 MB) por `assets/favicon.png` (79 KB) em runtime.
- `src/components/BarcodeScannerModal.tsx` & `src/components/ImageViewerModal.tsx`: lanterna (`enableTorch`), mira visual, botão **Abrir Configurações** quando permissão bloqueada e zoom `1×/2×/3×` com duplo toque e scroll.
- `src/services/sync/AppUpdateService.ts`, `src/components/UpdateNotificationModal.tsx`, `src/context/AppContext.tsx`, `src/app/_layout.tsx`, `src/app/(tabs)/settings.tsx`: sistema completo de atualização no padrão OrdoCompanion (`AppUpdateCheckerService` com consulta `version.json` + fallback GitHub Releases API, suporte a pré-lançamentos SemVer, `normalizeChangelog`, dispensa por 24h, `forceUpdate`/`minVersion`, sonda `HEAD` e redirecionamento automático resiliente para `https://github.com/Lecrepus17/Katalogo/releases/latest`), pop-up modal global temático (`UpdateNotificationModal`, `BackHandler` no Android e guarda Web/PWA), checagem automática após 2,5s no app nativo e botões **Verificar Atualizações** + **Abrir Última Release** com badge `Nova vX.Y.Z` em Ajustes.
- `docs/SUPABASE_SETUP.sql`: orientações de segurança RLS/`sync_key`.
- `src/app/(tabs)/check-add.tsx`, `src/app/(tabs)/collections.tsx`, `src/app/item/[id].tsx`: `edges={['top', 'left', 'right']}`, `KeyboardAvoidingView` + `keyboardShouldPersistTaps="handled"`, guarda de alterações não salvas (`beforeRemove` + `BackHandler`), correção de alerta fora do `setMedia`, **"Já Tenho?" por Foto IA** + `triggerDuplicateVerdictHaptic` + `useKeepScreenAwake` no Lote, **Duplicar item** e **mover coleção** no detalhe, barras de estatísticas clicáveis e botões de compartilhar **Wishlist / Repetidas**.
- `src/utils/haptics.ts`, `src/utils/keepAwake.ts`, `src/utils/csvExport.ts`, `src/utils/listShareExport.ts`: helpers nativos Hermes-safe (`expo-haptics`, `expo-keep-awake`), exportador `.csv` com BOM UTF-8 RFC 4180 e exportador/compartilhamento de listas em texto (WhatsApp/Clipboard).
- `src/components/AppErrorBoundary.tsx`, `src/app/_layout.tsx`, `src/app/oauthredirect.tsx`, `src/app/+not-found.tsx`: proteção global contra crash/tela branca com backup JSON de emergência e rotas seguras de deep link/404.
- `src/context/AppContext.tsx` & `src/app/(tabs)/settings.tsx`: `backupHealth` (`@katalogo:backup_health_v1`), `autoSyncDriveOnOpen` (`@katalogo:auto_sync_drive_v1`), `pendingShelfFilter`, ações em lote (`bulkUpdateItemsStatus`, `bulkMoveItemsToCollection`, `bulkDeleteItems`), banner de Saúde do Backup, botão **Exportar Planilha (.csv)** e `useKeepScreenAwake` em backup/sync.
- `src/components/CatalogItemCard.tsx` & `src/app/(tabs)/index.tsx`: suporte a `layout="list"`, `selectionMode`, `selected`, `onLongPress`, filtros **Sem foto** / **Sem código**, compartilhamento de lista e barra de ações em lote.

### 🐛 Correções de Bugs (Fixes)
- `src/types/ai.ts` & `supabase/functions/vision-catalog-proxy/index.ts`: substitui modelos Groq inválidos/texto por `meta-llama/llama-4-scout-17b-16e-instruct` e `meta-llama/llama-4-maverick-17b-128e-instruct` e amplia timeout do proxy para `25s`.
- `src/services/ai/VisionCatalogService.ts` & `src/services/ai/VisionPromptBuilder.ts`: adiciona `isGenericMediaFilename` para impedir que nomes de câmera/lote (`camera.jpg`, `galeria.jpg`, `IMG_...`, `lote_1.jpg`) vazem para `sabor` ou para o prompt da IA; corrige `confiancaIa` para `0` quando nenhum campo é extraído.
- `src/services/ai/BatchImportQueue.ts`: trata fallback offline vazio como erro (`status: 'error'`) em vez de `ready_for_review` com 30%, adiciona `reanalyzeItem` e protege remoção de itens durante processamento ativo.
- `src/services/sync/GoogleAuthService.ts`: remove termos internos de desenvolvimento dos textos exibidos ao usuário final e ajusta `getGoogleRedirectUri()` no Android para o formato nativo de barra única (`com.katalogo.app:/oauthredirect`).
- `src/app/(tabs)/collections.tsx`: remove termos internos de desenvolvimento dos textos exibidos ao usuário final.

### 🧪 Testes Automatizados
- `tests/setup.ts`: suporte a `resize.height` e `actions: []` no mock de `expo-image-manipulator` e suporte ao parâmetro `native` no mock de `makeRedirectUri`.
- `tests/driveAndSupabaseSync.test.ts`: valida retorno `com.katalogo.app:/oauthredirect` no Android.
- `tests/imageStorage.test.ts`: valida preservação em alta resolução (`2048px`) separada da cópia leve `visionBase64` (`1024px`).
- `tests/visionCatalog.test.ts`: valida filtro de nomes genéricos no fallback/prompt e modelos Groq Vision válidos.
- `tests/batchImportQueue.test.ts`: valida remoção de item, fallback offline vazio como erro e `reanalyzeItem`.
- `tests/frontendScreens.test.tsx`: valida novos rótulos de `Catalogar`, controles do lote, ordenação na Prateleira (`FlatList`), lanterna/permissão no `BarcodeScannerModal`, zoom no `ImageViewerModal`, `AppUpdateService`, versão/limpeza em `SettingsScreen` e expansão de `Opções Avançadas`.
- `tests/frontendTestUtils.tsx`: busca também em `document.body` para suportar modais via portal do `react-native-web`.
- `tests/zipBackup.test.ts`: valida `uint8ArrayToBase64` / `base64ToUint8Array` em payloads grandes (> 32 KB em múltiplos chunks).
- `tests/utilitiesAndExports.test.tsx`: valida `buildCollectionCsv` (BOM + RFC 4180), `buildShareableItemListText`, `triggerDuplicateVerdictHaptic` e recuperação do `AppErrorBoundary`.
- `tests/setup.ts`: adiciona mocks de `expo-haptics`, `expo-keep-awake`, `expo-constants`, `expo-linking`, `expo-navigation-bar`, `Share.share` e `Linking` (`canOpenURL`, `openURL`, `openSettings`) no `react-native-web`.
- `tests/appUpdate.test.tsx`: valida `compareSemver`/`compareSemVer` (com pré-lançamentos), `normalizeChangelog`, `AppUpdateCheckerService` (opcional, obrigatória, fallback GitHub API, offline, dispensa 24h e bypass `forceCheck`), `openLatestReleasePage`/`openDownloadUrl`/`openResilientApkDownload`, `UpdateNotificationModal` (Android, Web e modo obrigatório) e controles de atualização em `SettingsScreen`.

---

## 🚀 Release v0.3.0 (2026-12-18)

### Resumo de Usuário (GitHub Release Notes)
- **Google Drive OAuth ao vivo + Sessão Persistente + Sync real de fotos**: autenticação via `expo-auth-session` com `access_type=offline` + `refresh_token` persistido no `SecureStore` (Android/iOS PKCE e Web/PC com Client Secret opcional), renovação proativa silenciosa (3 min antes de expirar e em segundo plano ao abrir o app), renovação silenciosa na Web (`prompt=none` + `login_hint`), retry automático em HTTP `401` e upload/download incremental real de fotos SHA-256 na subpasta `Katalogo_Backup/photos`.
- **Backup Completo Offline `.zip` (JSON + Imagens)**: empacotador/desempacotador ZIP puro Hermes-safe (`ZipArchiveUtil` + `BackupArchiveService`) com validação CRC-32, restauração de fotos em IndexedDB/Filesystem e mesclagem sem perda via `SmartMergeEngine`.
- **Sincronização Opcional em Nuvem via Supabase**: suporte completo a snapshot JSONB + Storage Bucket de fotos SHA-256 (`SupabaseSyncService`) e script SQL pronto em `docs/SUPABASE_SETUP.sql`.
- **Melhorias Práticas de UX nas Telas**:
  - **Modo Mercado ("Já Tenho?")**: atalhos 1-toque para *Cadastrar com Foto IA* (com campos pré-preenchidos) ou *+ Salvar na Wishlist*.
  - **Importação em Lote**: edição inline de campos extraídos pela IA, código de barras e status direto na revisão da fila, além de *Retentar Erros* e *Limpar Fila*.
  - **Detalhes do Item**: galeria horizontal de fotos (adicionar câmera/galeria, definir capa principal, remover foto) e scanner de código de barras na edição.
  - **Multi-Coleção**: renomear coleção, editar descrição, adicionar/remover campos em templates customizados e excluir coleções com tombstones.
- **Identidade Visual & Empacotamento**: logo definitivo em vitrine neon glassmorphic (`assets/logo-master.jpg` -> `assets/*.png` e `public/*.png` em `1024×1024`, `512×512`, `192×192`), badge do logo exibido no cabeçalho da Prateleira (`ShelfScreen`) e no card exportável (`CollectorShareCard`), `eas.json` configurado para build APK Android (`preview`) / AAB (`production`) e Service Worker atualizado para `katalogo-pwa-v3`.
- **Proxy Seguro de IA Vision no Supabase + Cadeia de Fallback (Padrão OrdoCompanion)**: nova Edge Function `supabase/functions/vision-catalog-proxy/index.ts` + `src/utils/secretObfuscator.ts` mantendo chaves secretas (`GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`) exclusivamente nos Secrets do Supabase (sem `.env` no APK!), suporte a chaves `AIza...` (AI Studio) e `AQ....` (Vertex AI Express), fallback automático multi-modelo e multi-provedor (Gemini → Groq Vision → OpenRouter → Heurística Offline), botão *Testar Conexão IA Vision* em Ajustes e roteiro completo salvo em `docs/ROTEIRO_PENDENTE.md`.
- **Esteira Automatizada de Release, APK & Web/PWA (Padrão OrdoCompanion)**: adicionados `scripts/create_release.js` (`npm run release`), `scripts/build_and_upload_apk.js` (`npm run build:apk` com monitoramento EAS + upload automático do `Katalogo.apk` na GitHub Release), `scripts/build_web_pc.js` (`npm run build:pc` / `npm run deploy:web`), `.github/workflows/release-apk.yml`, callback estático `public/oauthredirect.html` + `public/oauthredirect/index.html` e `eas.json` com perfil `production` gerando `.apk` + variáveis públicas do Supabase.
- **Sistema Extensível de Visuais (Temas Duais Claro & Escuro)**: arquitetura modular baseada em `defineThemePreset` com 7 visuais prontos (`Vitrine Esmeralda`, `Neon Arcade`, `Roxo Neon`, `Âmbar Retrô`, `Oceano Cobalto`, `Veludo Ametista`, `Galeria Minimal`), garantindo modo claro e escuro em todos os temas, tokens visuais (`cardRadius`, `boxRadius`, `buttonRadius`, `chipRadius`, `inputRadius`, `borderWidth`), persistência separada de preset/modo e galeria interativa em **Ajustes → Aparência & Visuais** (`ThemeAppearanceSelector`).

### Detalhamento Técnico Consolidado
### ✨ Novas Funcionalidades (Features)
- `src/utils/binary.ts`, `src/services/sync/ZipArchiveUtil.ts`, `src/services/sync/BackupArchiveService.ts`
- `src/services/sync/GoogleAuthService.ts`, `src/services/sync/GoogleDriveSyncService.ts` (upload/download incremental de fotos SHA-256)
- `src/services/sync/SupabaseSyncService.ts`, `docs/SUPABASE_SETUP.sql`
- `src/services/media/ImageStorageService.ts` (`storeRestoredMediaBase64`, `hasLocalMedia`), `src/utils/desktopPwa.ts` (`downloadBinaryFileOnWeb`)
- `src/context/AppContext.tsx` (OAuth Drive, Sync Drive com fotos, Sync Supabase, Backup ZIP, CRUD de coleções e templates)
- `src/app/(tabs)/index.tsx`, `src/app/(tabs)/settings.tsx`, `src/app/(tabs)/check-add.tsx`, `src/app/item/[id].tsx`, `src/app/(tabs)/collections.tsx`, `src/components/CollectorShareCard.tsx`
- `scripts/generate_brand_assets.js`, `assets/logo-master.jpg`, `assets/*.png`, `public/*.png`, `public/sw.js`, `eas.json`, `app.json`, `package.json`, `version.json`, `README.md`
- `src/theme/types.ts`, `src/theme/createThemePreset.ts`, `src/theme/presets/*`, `src/theme/themes.ts`, `src/theme/ThemeContext.tsx`, `src/theme/index.ts`, `src/theme/README.md`
- `src/utils/secretObfuscator.ts`, `supabase/functions/vision-catalog-proxy/index.ts`, `src/types/ai.ts`, `src/services/ai/VisionCatalogService.ts`, `docs/ROTEIRO_PENDENTE.md`
- `scripts/create_release.js`, `scripts/build_and_upload_apk.js`, `scripts/build_web_pc.js`, `.github/workflows/release-apk.yml`, `public/oauthredirect.html`, `public/oauthredirect/index.html`, `eas.json`, `package.json`
- `src/components/ThemeAppearanceSelector.tsx`, `src/components/CatalogItemCard.tsx`, `src/components/CollectorShareCard.tsx`, `src/components/DuplicateAlertBanner.tsx`, `src/app/(tabs)/settings.tsx`, `src/app/(tabs)/index.tsx`

### 🧪 Testes Automatizados
- `tests/zipBackup.test.ts` (ZIP CRC-32 + exportação/restauração completa Android -> Web)
- `tests/driveAndSupabaseSync.test.ts` (Google OAuth `access_type=offline`, `refresh_token`, renovação proativa/silenciosa Web+Android, upload/download real de fotos Drive e Supabase Sync)
- `tests/imageStorage.test.ts` (cobertura de `storeRestoredMediaBase64` e `hasLocalMedia`)
- `tests/frontendScreens.test.tsx` (atalho 1-toque Wishlist, edição de coleção, controles Fase 2 em Settings e auditoria estática Hermes Android)
- `tests/visionCatalog.test.ts` (validação `AIza`/`AQ.`/ofuscada, Proxy Seguro Supabase com `X-Katalogo-Signature`, fallback offline automático e fallback server-side Gemini 429 → Groq Vision 200)
- `tests/themeSystem.test.tsx` (validação estrutural dos 7 presets com modos claro/escuro obrigatórios, factory `defineThemePreset`, persistência no `AsyncStorage` e troca de visual na `SettingsScreen`)

---

