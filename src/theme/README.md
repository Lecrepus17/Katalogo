# Sistema Extensível de Visuais (Temas) — Katalogo

O Katalogo utiliza uma arquitetura modular onde **todo visual (preset)** é obrigado em tempo de compilação (`ThemePresetInput`) e em runtime (`defineThemePreset`) a fornecer **modo escuro (`dark`) e modo claro (`light`)**.

## Visuais Incluídos

| ID | Nome | Estilo |
| :--- | :--- | :--- |
| `vitrine_emerald` | **Vitrine Esmeralda** (Padrão) | Escuro Vitrine / Claro Mercado |
| `cyber_neon` | **Neon Arcade** | Ciano elétrico & magenta inspirados na logo |
| `purple_neon` | **Roxo Neon** | Roxo neon elétrico com brilho ultravioleta |
| `sunset_amber` | **Âmbar Retrô** | Tons quentes de coleção clássica |
| `ocean_cobalt` | **Oceano Cobalto** | Azul técnico cristalino |
| `berry_velvet` | **Veludo Ametista** | Editorial roxo & framboesa com cantos suaves |
| `monochrome_gallery` | **Galeria Minimal** | Monocromático neutro para destacar fotos |

---

## Como Criar um Novo Visual em 2 Passos

### Passo 1: Criar o arquivo do tema em `src/theme/presets/`

Crie, por exemplo, `src/theme/presets/forestCopper.ts`:

```ts
import { defineThemePreset } from '../createThemePreset';

export const forestCopperPreset = defineThemePreset({
  id: 'forest_copper',
  name: 'Floresta Cobre',
  shortLabel: 'Floresta',
  description: 'Verde musgo profundo com detalhes metálicos em cobre.',
  icon: 'compass-outline', // Qualquer ícone válido do Ionicons
  // Opcional: personalize raios e espessura de borda
  tokens: {
    cardRadius: 14,
    boxRadius: 14,
    buttonRadius: 10,
    chipRadius: 999,
    inputRadius: 10,
    borderWidth: 1,
  },
  // Obrigatório definir dark e light:
  modes: {
    dark: {
      background: '#0B130F',
      surface: '#122019',
      surfaceElevated: '#1A2D23',
      surfaceMuted: '#0E1813',
      border: '#2B4738',
      text: '#F3FAF6',
      textSecondary: '#C8E1D3',
      textMuted: '#8BB09C',
      primary: '#E07A5F',
      primaryText: '#1D0A05',
      accent: '#81B29A',
    },
    light: {
      background: '#F4F8F5',
      surface: '#FFFFFF',
      surfaceElevated: '#E8F0EA',
      surfaceMuted: '#DAE6DD',
      border: '#BDD1C3',
      text: '#102016',
      textSecondary: '#2C4636',
      textMuted: '#587564',
      primary: '#B84A2E',
      primaryText: '#FFFFFF',
      accent: '#2D6A4F',
    },
  },
});
```

> **Automaticamente calculados**: se você omitir `primarySoft`, `accentSoft`, `success`, `warning`, `danger`, `info` (e seus `*Soft`), a factory `defineThemePreset` gera todas as variações translúcidas (`rgba`) e cores semânticas padrão com contraste adequado para claro e escuro.

### Passo 2: Registrar em `src/theme/presets/index.ts`

1. Importe `forestCopperPreset` em `src/theme/presets/index.ts`.
2. Adicione `forestCopperPreset` ao array `THEME_PRESETS` (e opcionalmente à union `BuiltInThemePresetId`).

Pronto! O novo visual aparecerá automaticamente na tela **Ajustes → Aparência & Visuais**, funcionará em **Modo Escuro** e **Modo Claro**, persistirá em `AsyncStorage` e será validado automaticamente pelos testes.

## Verificação

Após adicionar um tema, execute:

```bash
npm run typecheck
npm run test:front
```
