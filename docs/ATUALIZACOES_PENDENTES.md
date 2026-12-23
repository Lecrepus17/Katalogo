# 📋 Atualizações Pendentes para o Próximo Release

> **Versão Atual Publicada**: `0.5.0` (Android `versionCode: 5`)  
> **Versão Sugerida**: `0.6.0` (Motivo: **Minor** — Novo sistema de 10 Estilos de Interface Gráfica combináveis com os 7 temas × 2 modos = 140 combinações + correção `KAT-SR4JU`)  
> **Última Atualização**: 2026-12-22 22:05

> [!IMPORTANT]
> **Isolamento Estrito de Ciclo**: Este arquivo acumula **exclusivamente** o que for desenvolvido a partir de agora para a futura versão (`0.6.0`). Tudo o que pertenceu à `v0.5.0` e versões anteriores já foi exportado para `docs/RELEASE_NOTES.md` e arquivado em `docs/HISTORICO_RELEASES.md`.

---

## 🚀 Resumo do Próximo Release v0.6.0 (Changelog de Usuário)
- Novo sistema de **10 Estilos de Interface Gráfica** (inspirado no Ordo Companion), combináveis livremente com os 7 temas de cor e modos Claro/Escuro (**140 combinações visuais**): *Vitrine de Vidro*, *Galeria & Museu*, *Neo-Brutalismo Pop*, *Terminal Arcade CRT*, *Diário de Colecionador*, *Gôndola Industrial*, *Alumínio Escovado*, *Álbum Polaroid*, *Soft Craft* e *E-Ink Contraste Puro*.
- Novo fundo atmosférico reativo ao tema e estilo, barra inferior customizável (incluindo modo cápsula flutuante) e **botão de paleta na Prateleira** abrindo o seletor rápido de Aparência & Estilos.
- Corrigida a exportação de **Catálogo em PDF no Android** (`KAT-SR4JU`): agora todas as fotos (inclusive coleções com mais de 120 itens, como 185+) são compactadas e embutidas corretamente no PDF em vez de exibir o ícone de imagem quebrada.
- Adicionado indicador de progresso (`Preparando fotos (X/Y)...`) durante a geração do PDF com imagens.

---

## 📦 Detalhamento Técnico das Modificações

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

## 🛠️ Comando para Gerar o Próximo Release
```bash
npm run release 0.6.0
```
