---
name: update-recorder
description: >-
  Mantém docs/ATUALIZACOES_PENDENTES.md sincronizado com todas as alterações do ciclo atual e recalcula a versão SemVer sugerida para o próximo release.
---

# Skill: Gerente de Releases (`release-manager`)

## Passo a Passo Obrigatório
1. Consolide todas as entregas realizadas após a última tag/versão publicada em `version.json`.
2. Determine o bump SemVer adequado (`patch`, `minor`, `major`) segundo o impacto das entregas.
3. Atualize `docs/ATUALIZACOES_PENDENTES.md` com resumo para usuário e detalhamento técnico (Features, Fixes, Refactor, Testes).
