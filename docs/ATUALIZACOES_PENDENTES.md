# 📋 Atualizações Pendentes para o Próximo Release

> **Versão Atual Publicada**: `0.6.0` (Android `versionCode: 6`)  
> **Versão Sugerida**: `0.6.1` (Motivo: [Aguardando novas entregas] Ciclo limpo iniciado após a release `v0.6.0`)  
> **Última Atualização**: 2026-12-23 22:50

> [!IMPORTANT]
> **Isolamento Estrito de Ciclo**: Este arquivo acumula **exclusivamente** o que for desenvolvido a partir de agora para a futura versão (`0.6.1`). Tudo o que pertenceu à `v0.6.0` e versões anteriores já foi exportado para `docs/RELEASE_NOTES.md` e arquivado em `docs/HISTORICO_RELEASES.md`.

---

## 🚀 Resumo do Próximo Release v0.6.1 (Changelog de Usuário)
* **Corrigido o fundo em gradiente no Android APK**: substituídos os círculos translúcidos sobrepostos por shaders nativos reais (`backgroundImage` com `radial-gradient` + `linear-gradient` do React Native 0.88+), eliminando os círculos claros no celular e mantendo o modo *E-Ink Contraste Puro* totalmente sólido.

---

## 📦 Detalhamento Técnico das Modificações

### ✨ Novas Funcionalidades (Features)
- *(Nenhuma modificação técnica registrada neste ciclo ainda)*

### 🐛 Correções de Bugs (Fixes)
- **`src/components/AtmosphericBackground.tsx`**: remove os 5 `<View>` circulares sobrepostos (`orbOuter`, `orbMid`, `orbCore`, `orbBottomOuter`, `orbBottomCore`) e a prop `experimental_backgroundImage` no Android/iOS, passando a renderizar shaders nativos via `backgroundImage` (com limpeza explícita para `undefined` no estilo `e_ink`).
- **`src/theme/visualStyles.ts`**: adiciona `hexToRgbaCss()` sem espaços internos (`rgba(r,g,b,a)`) e refina `buildAtmosphericGradient()` com 3 stops explícitos terminando em `rgba(r,g,b,0)` (sem a keyword `transparent`), evitando falhas no parser nativo `CSSBackgroundImage.h` e banding escuro (padrão do commit `68c2e2d` do `OrdoCompanion`).

### 🧪 Testes Automatizados
- **`tests/themeSystem.test.tsx`**: expande o teste de `AtmosphericBackground` no Android para garantir `children.length === 0`, presença de `radial-gradient` + `linear-gradient`, ausência de `transparent`, stops terminando em `rgba(r,g,b,0)` sem espaços no token e limpeza de `backgroundImage` no estilo `e_ink`.
- `npm run test:all` validado (`tsc --noEmit` limpo, **74/74** testes passando).

---

## 🛠️ Comando para Gerar o Próximo Release
```bash
npm run release 0.6.1
```
