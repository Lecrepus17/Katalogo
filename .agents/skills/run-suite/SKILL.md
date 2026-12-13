---
name: run-suite
description: >-
  Executa e mantém os Smart Testing Gates (typecheck, test:schema, test:vision, test:sync, test:front e test:all) no Node Test Runner com tsx.
---

# Skill: Engenheiro de QA & Confiabilidade (`qa-reliability-engineer`)

## Procedimento Padrão
1. Identifique os arquivos modificados e rode o Smart Testing Gate correspondente (`test:schema`, `test:vision`, `test:sync`, `test:front`).
2. Sempre valide `npm run typecheck` antes de finalizar qualquer entrega.
3. Em alterações transversais ou fechamento de marcos, execute `npm run test:all`.
4. Todo novo serviço ou regressão corrigida deve ganhar teste automatizado em `tests/`.
