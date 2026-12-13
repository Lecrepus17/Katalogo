---
name: request-triage
description: >-
  Realiza triagem crítica de solicitações (Erros vs. Melhorias) usando data/request_triage_questions.json como SSOT antes de aprovar implementação ou salvar em docs/SOLICITACOES.md.
---

# Skill: Triagem Crítica de Solicitações (`request-triage`)

## Fluxo Obrigatório
1. Leia `data/request_triage_questions.json` (SSOT das perguntas ativas e especialistas) e `docs/SOLICITACOES.md`.
2. Separe estritamente **🐛 Erros (`SOL-ERR-XXX`)** de **💡 Melhorias (`SOL-MEL-XXX`)**.
3. Inspecione o código real do Katalogo e responda criticamente a todas as perguntas ativas da SSOT sem bajulação, emitindo veredito (`✅ Recomendado`, `⚠️ Com Ressalvas` ou `❌ Não Recomendado`) e nível de alteração.
4. Consulte os especialistas relevantes e só execute ou registre em `docs/SOLICITACOES.md` após decisão do usuário (`ask_question` quando houver múltiplas opções).
