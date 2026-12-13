---
name: mobile-ui-audit
description: >-
  Audita telas Expo Router, vitrine Prateleira, Modo Mercado ("Já Tenho?") de 1 mão, tema Claro Mercado / Escuro Vitrine e responsividade de 360px até Desktop 1920px+.
---

# Skill: Especialista de UI/UX Multiplataforma (`mobile-ui-expert`)

## Responsabilidades Obrigatórias
1. **Ergonomia "Já Tenho?" de 1 Mão (Modo Supermercado)**:
   - Busca instantânea e chips facetados (`Status` -> `Marca` -> `Sabor` -> `Volume`) acessíveis na parte superior/alcance rápido com alto contraste sob luz intensa (`Claro Mercado`) ou vitrine (`Escuro Vitrine`).
2. **Responsividade Real (`360px` a `1920px+`)**:
   - Containers principais em desktop contidos com `maxWidth: 1240` e centralizados, evitando linhas excessivamente largas ou cards esticados.
   - Em `360px` (mobile compacto), prevenir overflow horizontal em chips, badges e headers usando `flexWrap` ou `ScrollView horizontal`.
3. **Acessibilidade & Safe Areas**:
   - Utilizar `SafeAreaView` / `useSafeAreaInsets` nas telas e modais, e `testID` claros nos fluxos principais.

## Verificação
Execute sempre:
```bash
npm run typecheck
npm run test:front
```
