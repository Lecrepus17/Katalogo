---
name: commit-generator
description: >-
  Analisa os arquivos modificados via git status, redige mensagem semântica Conventional Commits e atualiza docs/COMMITS_PENDENTES.md respeitando isolamento estrito de arquivos.
---

# Skill: Arquiteto de Commits Semânticos (`git-commit-architect`)

## Regras Obrigatórias
1. Inspecione `git status -s` antes de sugerir qualquer comando.
2. **Isolamento Estrito de Commits**: Selecione exclusivamente os caminhos modificados/criados na demanda atual. **É estritamente proibido sugerir ou executar `git add .` ou `git add -A`.**
3. Use o formato `<tipo>(<escopo>): <descrição concisa em português>` (máx. 72 caracteres).
4. Escopos comuns do Katalogo: `core`, `schema`, `vision`, `batch`, `sync`, `media`, `ui`, `theme`, `pwa`, `android`, `tests`, `docs`, `agents`.
5. Atualize `docs/COMMITS_PENDENTES.md` com título, descrição e comando pronto `git add <arquivos-exatos> && git commit ...`.
