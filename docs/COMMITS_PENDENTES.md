# 🎯 Commits Pendentes

Registro das alterações prontas para commit no padrão **Conventional Commits**, respeitando **isolamento estrito de arquivos** (proibido `git add .`).

---

## ⏳ Fila de Commits Pendentes

*(Nenhum commit pendente no momento.)*

---

## 📜 Histórico de Commits Recentes

### ✅ Preparação da Release v0.6.1 (versionCode 7):
```bash
git add package.json app.json version.json docs/RELEASE_NOTES.md docs/HISTORICO_RELEASES.md docs/ATUALIZACOES_PENDENTES.md docs/COMMITS_PENDENTES.md
git commit -m "chore(release): prepara versao v0.6.1 (versionCode 7)"
git tag v0.6.1
```
### ✅ 13. Correção do gradiente atmosférico nativo no Android APK (padrão OrdoCompanion `68c2e2d`):
- **Título**: `fix(theme,android,tests,docs): substitui circulos sobrepostos por gradiente nativo real no APK`
- **Comando isolado**:
```bash
git add src/theme/visualStyles.ts src/components/AtmosphericBackground.tsx tests/themeSystem.test.tsx docs/ATUALIZACOES_PENDENTES.md docs/COMMITS_PENDENTES.md
git commit -m "fix(theme,android,tests,docs): substitui circulos sobrepostos por gradiente nativo real no APK"
```
- **Descrição**:
  - Adiciona `hexToRgbaCss()` em `src/theme/visualStyles.ts` sem espaços internos e 3 stops radiais explícitos terminando em `rgba(r,g,b,0)` (sem `transparent`)
  - Remove os 5 `<View>` circulares sobrepostos em `src/components/AtmosphericBackground.tsx` e aplica `backgroundImage` nativo do RN 0.88+ (limpando para `undefined` no `e_ink`)
  - Expande `tests/themeSystem.test.tsx` validando renderização nativa sem círculos, stops RGBA e modo `e_ink` (`npm run test:all` verde, 74/74)

### ✅ Preparação da Release v0.6.0 (versionCode 6):
```bash
git add package.json app.json version.json docs/RELEASE_NOTES.md docs/HISTORICO_RELEASES.md docs/ATUALIZACOES_PENDENTES.md docs/COMMITS_PENDENTES.md
git commit -m "chore(release): prepara versao v0.6.0 (versionCode 6)"
git tag v0.6.0
```
### ✅ 12. Sistema de 10 Estilos de Interface Gráfica (inspirado no OrdoCompanion):
- **Título**: `feat(theme,ui,tests,docs): implementa 10 estilos de interface grafica combinaveis com temas e modos`
- **Descrição**:
  - Arquitetura em 3 eixos ortogonais (Modo × 7 Temas × 10 Estilos Gráficos = 140 combinações), com `typography.ts`, `visualStyles.ts`, `ThemeContext.tsx`, `AtmosphericBackground`, `CustomBottomTabBar`, `ThemeAppearanceSelector` e `ThemeAppearanceModal`
  - Aplicação em todas as telas e cards + correções pós-inspeção visual no Chrome (navegação `navigateToTab`/`emitter`, `backgroundImage: 'none'` em `e_ink`, `NavThemeProvider` eliminando faixa `#f2f2f2`, header responsivo `< 480px`, `CollectorShareCard` seguindo tema ativo, rótulo `Compartilhar` e badge `Ativo` sobreposto)
  - Validação completa: `npm run test:all` verde (`74/74`, `tsc --noEmit` limpo) e `5/5 PASS` na re-verificação visual no Chrome

### ✅ 11. Correção de imagens quebradas no PDF Android (`KAT-SR4JU`) + pendência Discord:
- **Título**: `fix(export,media,android,tests,docs): corrige imagens quebradas no PDF Android embutindo base64`
- **Descrição**:
  - Converte fotos locais/pós-sync/Web para `data:image/...;base64,...` compactado (`readMediaDataUriForPrint`), bloqueia `file://` no WebView do `expo-print`, remove corte de 120 fotos e exibe progresso em `CatalogPdfExportModal`
  - Registra `SOL-MEL-001` e move `SOL-ERR-001` (`KAT-SR4JU`) para implementadas em `docs/SOLICITACOES.md`

### ✅ Preparação da Release v0.5.0 (versionCode 5):
```bash
git add package.json app.json version.json docs/RELEASE_NOTES.md docs/HISTORICO_RELEASES.md docs/ATUALIZACOES_PENDENTES.md docs/COMMITS_PENDENTES.md
git commit -m "chore(release): prepara versao v0.5.0 (versionCode 5)"
git tag v0.5.0
```
### ✅ 10. Paridade completa de funcionalidades com o OrdoCompanion (Segurança, Sync, Suporte, UX Desktop, PDF, Estúdio de Cards, Voz e Testes):
- **Título**: `feat(sync,security,support,ux,export,voice,tests,docs): adiciona OAuth broker, sync reativo, suporte, onboarding, busca Ctrl+K, PDF, cards e voz`
- **Descrição**:
  - Segurança e nuvem: cofre seguro multiplataforma (`secureStorage.ts`), Edge Function `google-oauth-broker` (handle cifrado AES-256-GCM), `CloudSyncManager` reativo (debounce/lifecycle), `deleteCloudBackup` e páginas legais `/privacy` e `/terms` (rotas + HTML estático + modal)
  - Suporte e triagem: Edge Function `support-webhook` (CORS, assinatura, sanitização e rate-limit Postgres), migration `20261221_support_rate_limits.sql`, `SupportService`, `SupportCenterModal` e CLI `scripts/discord_requests.js`
  - UX Desktop/Mobile: `webKeyboardShortcuts` (`Ctrl+K` / pilha `Esc`), `webHistoryGuard`, `OnboardingModal`, `AppManualModal`, `QuickSearchModal` e `HorizontalScrollView`
  - Exportações e compartilhamento: `expo-print` + `catalogPdfPrinter` / `CatalogPdfExportModal`, `svgCardRenderer` + `CardShareStudioModal` (`1:1`, `4:5`, `9:16`, privacidade), `clipboard.ts` e `compactSharing.ts` (`KATALOGO-TPL-v1:` / `KATALOGO-ITEM-v1:`)
  - Busca por voz no Modo Mercado: `expo-speech-recognition` + `VoiceSearchService` + botão de microfone em `check-add.tsx`
  - Qualidade, emulador e docs: scripts `iniciar_emulador_e_app.{ps1,bat}`, `docs/{MANUAL_DO_USUARIO,GUIA_ATUALIZACOES,GUIA_EMULADOR_E_BUILD_LOCAL,README}.md`, `README.md` e 5 novas suítes de testes (hardening de segurança, sync/suporte, UX/atalhos, exportações/voz e E2E — `68/68` verdes)

### ✅ 9. Correção de injeção PWA no build Web/PC (`output: "single"`):
- **Título**: `fix(pwa): injeta metadados PWA e service worker no dist/index.html no modo single`
- **Descrição**:
  - Adiciona `injectPwaHtmlEnhancements(distDir)` em `scripts/build_web_pc.js` para garantir `/manifest.json`, ícones, `beforeinstallprompt`, registro de `/sw.js` e fundo `#0B0F17` em `dist/index.html`
  - Publicação Web/PWA validada no EAS Hosting (`https://katalogo.expo.app`)

### ✅ Preparação da Release v0.4.0 (versionCode 4):
```bash
git add package.json app.json version.json docs/RELEASE_NOTES.md docs/HISTORICO_RELEASES.md docs/ATUALIZACOES_PENDENTES.md docs/COMMITS_PENDENTES.md
git commit -m "chore(release): prepara versao v0.4.0 (versionCode 4)"
git tag v0.4.0
```
### ✅ 8. Blindagem APK Android, performance 170+ fotos, imagens sem corte, IA Vision, Modal de Atualização e UX (pré-v0.4.0):
- **Título**: `feat(android,perf,media,vision,ui,tests,docs): prepara APK Android com modal de atualizacao, foto IA no mercado, CSV, ErrorBoundary e acoes em lote`
- **Descrição**:
  - Salva imagens principais em até `2048px` (`0.9` JPEG), thumbnails em `640px` (inclusive ao restaurar backups no nativo) e cópia compacta `visionBase64` (`1024px`) para IA mantendo deduplicação SHA-256
  - Cria `ImageViewerModal` com zoom `1×/2×/3×` e duplo toque, e aplica moldura vertical `3:4` (`resizeMode="contain"`) sem corte em cards, detalhe e pré-visualizações
  - Performance para 170+ fotos: virtualiza Prateleira (`FlatList` + `React.memo`) com ordenação offline, codifica Base64 em chunks Hermes-safe, remove temporários/fotos órfãs e persiste fila em lote liberando `visionBase64` da RAM
  - Acabamento nativo Android: Tab Bar Edge-to-Edge (`useSafeAreaInsets`), remove `RECORD_AUDIO`, ativa ProGuard/Shrink Resources (`expo-build-properties`), troca ícone em runtime por `assets/favicon.png`, sincroniza `expo-navigation-bar`, adiciona `alertPermissionDenied` (`Linking.openSettings()`) e `KeyboardAvoidingView` + `keyboardShouldPersistTaps="handled"`
  - UX e manutenção: lanterna + mira no `BarcodeScannerModal`, guarda de alterações não salvas e correção de alerta em `item/[id].tsx`, `AppUpdateService` + seção **Sobre o Aplicativo** e limpeza de fotos não utilizadas em Ajustes, e nota de segurança em `docs/SUPABASE_SETUP.sql`
  - Corrige modelos multimodais do Groq (`llama-4-scout`/`maverick`) e timeout de `25s` no proxy Supabase, impede nomes genéricos de câmera/lote de virarem pista de sabor e trata fallback offline vazio como erro no lote
  - Renomeia aba para `Catalogar`, cria fluxo guiado em 3 passos no Lote com barra de progresso real, status em português, botão **Remover** em cada card e **Reanalisar** individual
  - Limpa textos de dev no APK recolhendo opções técnicas em `Opções Avançadas`, adiciona suporte a `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` / `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, configura os Client IDs públicos no `eas.json` / `.env.example`, corrige `getGoogleRedirectUri()` nativo Android (`com.katalogo.app:/oauthredirect`), cria `PRIVACY.md` e documenta passo a passo em `docs/ROTEIRO_CONFIGURACAO_CONTA.md`
  - Evoluções de uso real & resiliência: "Já Tenho?" por Foto IA + `expo-haptics`, `expo-keep-awake` no Lote/ZIP/Sync, `AppErrorBoundary` global com export de emergência, rotas `oauthredirect.tsx` e `+not-found.tsx`, modo **Grade ↔ Lista**, filtros **Sem foto** / **Sem código**, seleção múltipla com ações em lote na Prateleira, duplicar/mover item no detalhe, barras de estatísticas clicáveis e compartilhar Wishlist/Repetidas, saúde do backup, exportação `.csv` e auto-sync Google Drive ao abrir
  - Sistema de atualizações (padrão OrdoCompanion): `AppUpdateCheckerService` (`version.json` + fallback GitHub Releases API, pré-lançamentos SemVer, dispensa 24h, `forceUpdate`/`minVersion`, fallback resiliente para `releases/latest`), pop-up modal global `UpdateNotificationModal` (com `BackHandler`, tema dual e guarda Web/PWA), checagem automática ao abrir o app nativo e seção **Sobre o Aplicativo** em Ajustes com badge `Nova vX.Y.Z` e botão **Abrir Última Release**
  - Validação: `npm run test:all` verde (`tsc --noEmit` limpo, 49/49 testes passando)

### ✅ Preparação da Release v0.3.0 (versionCode 3):
```bash
git add package.json app.json version.json docs/RELEASE_NOTES.md docs/HISTORICO_RELEASES.md docs/ATUALIZACOES_PENDENTES.md docs/COMMITS_PENDENTES.md
git commit -m "chore(release): prepara versao v0.3.0 (versionCode 3)"
git tag v0.3.0
```
### ✅ 7. Automação de Release, Build/Upload de APK e Deploy Web/PWA (Padrão OrdoCompanion):
- **Título**: `feat(release,android,pwa): replica esteira automatica de release, APK GitHub e deploy Web do OrdoCompanion`
- **Descrição**:
  - Cria `scripts/create_release.js` (`npm run release`), `scripts/build_and_upload_apk.js` (`npm run build:apk`) e `scripts/build_web_pc.js` (`npm run build:pc` / `npm run deploy:web`)
  - Cria workflow `.github/workflows/release-apk.yml` e páginas estáticas de callback OAuth Web `public/oauthredirect.html` e `public/oauthredirect/index.html`
  - Atualiza `eas.json` (`production` gerando `.apk` + variáveis públicas do Supabase sem chaves secretas de IA) e scripts do `package.json`

### ✅ 6. Proxy Seguro de IA Vision no Supabase + Cadeia de Fallback & Roteiro Manual (Padrão OrdoCompanion):
- **Título**: `feat(vision,sync,ui,tests,docs): adiciona proxy seguro Supabase de IA Vision com fallback e roteiro`
- **Descrição**:
  - Cria `supabase/functions/vision-catalog-proxy/index.ts` e `src/utils/secretObfuscator.ts` mantendo chaves secretas de IA apenas nos Secrets do Supabase (sem `.env` no APK), com fallback automático multi-modelo e multi-provedor (Gemini `AIza`/`AQ.` → OpenRouter Vision `:free` → Groq)
  - Atualiza `VisionCatalogService`, `src/types/ai.ts`, `AppContext`, `app.json` e `SettingsScreen` com uso padrão do Proxy Supabase, `offlineFallback` automático e botão *Testar Conexão IA Vision*
  - Salva o roteiro completo para retomada posterior em `docs/ROTEIRO_PENDENTE.md` e expande `tests/visionCatalog.test.ts` (32/32 testes verdes)

### ✅ 5. Sessão Persistente de Longa Duração no Google OAuth (`refresh_token` + Renovação Silenciosa):
- **Título**: `feat(sync,ui,tests): garante sessao Google OAuth persistente com refresh_token e renovacao silenciosa`
- **Descrição**:
  - Atualiza `GoogleAuthService` para solicitar `access_type=offline` + `prompt=consent`, persistir `refresh_token`/`expiresAt`/`userEmail`, renovar proativamente 3 min antes de expirar e usar fallback silencioso `prompt=none` + `login_hint` na Web
  - Integra `googleAuthSession`, renovação em background na inicialização e retry automático em HTTP `401` no `AppContext`
  - Expande `tests/setup.ts` e `tests/driveAndSupabaseSync.test.ts`

### ✅ 4. Sistema Extensível de Visuais (Temas Claro & Escuro):
- **Título**: `feat(theme,ui,tests,docs): cria sistema extensivel de visuais com modo claro e escuro`
- **Descrição**:
  - Cria contratos e factory `defineThemePreset` em `src/theme/types.ts` e `src/theme/createThemePreset.ts` garantindo obrigatoriamente modo `dark` e `light` e tokens visuais de borda/raio
  - Adiciona 7 visuais duais em `src/theme/presets/` e guia `src/theme/README.md`
  - Atualiza `ThemeContext`, `themes.ts`, `ThemeAppearanceSelector`, `SettingsScreen`, `ShelfScreen`, `CatalogItemCard`, `CollectorShareCard`, `DuplicateAlertBanner` e adiciona `tests/themeSystem.test.tsx`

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
