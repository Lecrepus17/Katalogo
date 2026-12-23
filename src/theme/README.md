# Sistema de Aparência em 3 Eixos (Modo, Temas & 10 Estilos Gráficos) — Katalogo

Inspirado na arquitetura do **Ordo Companion**, o Katalogo separa a aparência em **3 eixos ortogonais** persistidos separadamente em `AsyncStorage`:

1. **Modo de cor** (`dark` | `light`) — `@katalogo:theme_mode_v1`
2. **Cor do Tema** (7 presets em `src/theme/presets/`) — `@katalogo:theme_preset_v1`
3. **Estilo da Interface Gráfica** (10 estilos em `src/theme/visualStyles.ts`) — `@katalogo:visual_style_v1`

Total: **7 temas × 2 modos × 10 estilos = 140 combinações visuais**.

---

## Os 10 Estilos de Interface Gráfica

| ID | Nome | Badge | Assinatura Visual |
| :--- | :--- | :--- | :--- |
| `vitrine_vidro` | **Vitrine de Vidro** (Padrão) | `Vidro Fumê` | Vidro fumê translúcido (`backdropFilter` na Web), cantos suaves e barra inferior flutuante em cápsula |
| `museu_galeria` | **Galeria & Museu** | `Curadoria` | Molduras retas de precisão, títulos serifados, grão sutil de papel e barra superior de destaque |
| `neo_brutal` | **Neo-Brutalismo Pop** | `Pop Bold` | Bordas grossas `2.5px`, sombra sólida deslocada sem desfoque e impacto pop de pôster |
| `arcade_crt` | **Terminal Arcade CRT** | `Scanlines` | 100% monoespaçado, cantos `0px`, bordas tracejadas, scanlines sutis e tags `[ 473 mL ]` |
| `caderno_colecionador` | **Diário de Colecionador** | `Milimetrado` | Grade milimetrada no fundo, tons de papel/couro quente e tipografia serif + mono |
| `etiqueta_mercado` | **Gôndola Industrial** | `Mercado` | Densidade compacta para consulta rápida no supermercado, pills em cápsula e mono técnico |
| `metal_escovado` | **Alumínio Escovado** | `Alumínio` | Estrias diagonais metálicas, aresta superior especular e cantos chanfrados técnicos |
| `polaroid_retro` | **Álbum Polaroid** | `Álbum Foto` | Moldura fotográfica destacada em cada card, fundo pontilhado sutil e legendas serifadas |
| `soft_craft` | **Soft Craft** | `Premium` | Camadas foscas macias, cantos generosos (`20px`/`24px`) e barra flutuante leve |
| `e_ink` | **E-Ink Contraste Puro** | `Acessível` | OLED absoluto `#000000` / papel fosco `#FAF9F5`, zero orbes e bordas nítidas `1.5px` |

---

## Como Criar um Novo Preset de Cor em 2 Passos

### Passo 1: Criar o arquivo do tema em `src/theme/presets/`

Crie, por exemplo, `src/theme/presets/forestCopper.ts` usando `defineThemePreset(...)` com `modes.dark` e `modes.light`.

> **Automaticamente calculados**: se você omitir `primarySoft`, `accentSoft`, `success`, `warning`, `danger`, `info` (e seus `*Soft`), a factory `defineThemePreset` gera todas as variações translúcidas (`rgba`) e cores semânticas padrão.

### Passo 2: Registrar em `src/theme/presets/index.ts`

Importe o preset e adicione ao array `THEME_PRESETS`. Ele combinará automaticamente com todos os 10 estilos gráficos.

---

## Arquitetura dos Componentes

- `src/theme/typography.ts` — Conjuntos tipográficos offline-first (`Platform.select`, zero fontes remotas).
- `src/theme/visualStyles.ts` — Tokens de raios, superfícies, gradientes, flags, overrides de paleta (`resolveStyledThemeColors`) e helper multiplataforma `getVisualSurfaceStyle`.
- `src/theme/ThemeContext.tsx` — Provedor reativo dos 3 eixos + hook `useThemedStyles`.
- `src/components/AtmosphericBackground.tsx` — Fundo em gradiente atmosférico (CSS na Web; linear + orbes leves no Android/iOS).
- `src/components/CustomBottomTabBar.tsx` — Barra de abas reativa aos 10 estilos gráficos com suporte a Safe Area e paisagem.
- `src/components/ThemeAppearanceSelector.tsx` — Seletor completo (Modo + Cor do Tema em 2 colunas + 10 Estilos Gráficos em 2 colunas com miniatura viva).
- `src/components/ThemeAppearanceModal.tsx` — Modal acessível a partir do ícone de paleta na **Prateleira**.

## Verificação

```bash
npm run typecheck
npm run test:front
```
