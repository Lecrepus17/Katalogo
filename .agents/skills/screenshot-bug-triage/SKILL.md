---
name: screenshot-bug-triage
description: >-
  Processa em lote capturas de tela de erros colocadas em docs/imagensDosProblemas/, roteando cada problema para os especialistas, corrigindo, validando testes e limpando a pasta.
---

# Skill: Triagem em Lote de Prints de Problemas (`screenshot-bug-triage`)

## Fluxo Obrigatório
1. Liste os arquivos em `docs/imagensDosProblemas/` (`*.png`, `*.jpg`, `*.jpeg`, `*.webp`).
2. Leia cada imagem (`read_file`) e cruze o nome do arquivo com o componente/tela exibido.
3. Roteie cada correção aos agentes correspondentes (`mobile-ui-expert`, `android-apk-guardian`, `web-desktop-guardian`, `vision-catalog-engineer`, `collection-schema-architect`, `sync-offline-guardian`).
4. Valide `npm run typecheck` e os Smart Testing Gates aplicáveis.
5. Remova apenas os prints já corrigidos da pasta e atualize `docs/ATUALIZACOES_PENDENTES.md` e `docs/COMMITS_PENDENTES.md`.
