# 🗂️ Central de Solicitações — Katalogo (Erros & Melhorias)

Este documento centraliza o backlog triado de **🐛 Erros (`SOL-ERR-XXX`)** e **💡 Melhorias (`SOL-MEL-XXX`)** do **Katalogo**.

Toda solicitação enviada diretamente no chat passa pelo crivo crítico da SSOT em [`data/request_triage_questions.json`](../data/request_triage_questions.json) antes de ser aprovada para implementação ou arquivada aqui.

---

## 🐛 Fila 1: Erros Validados Aguardando Correção (`SOL-ERR-XXX`)
*Nenhum erro pendente na fila atual.*

---

## 💡 Fila 2: Melhorias Aprovadas Aguardando Implementação (`SOL-MEL-XXX`)

### `[SOL-MEL-001]` Configurar leitor de solicitações do Discord para o servidor dedicado do Katalogo
* **Origem**: Chat Direto (2026-12-21)
* **Nível de Alteração**: 🟢 Baixo
* **Veredito da IA**: ✅ Recomendado (aguardando credenciais/IDs do servidor do Katalogo)
* **O que fazer**:
  1. Configurar `.env` local com `DISCORD_BOT_TOKEN`, `DISCORD_BUGS_CHANNEL_ID` e `DISCORD_SUGGESTIONS_CHANNEL_ID` do servidor Discord do Katalogo (que é separado do servidor do OrdoCompanion).
  2. Evoluir `scripts/discord_requests.js` e `.agents/skills/request-triage/SKILL.md` para paridade com o OrdoCompanion (desofuscação `obf:v1:...`, leitura de canais de fórum/threads, embeds completos e anexos).

---

## ✅ Histórico de Solicitações Implementadas

### `[SOL-ERR-001]` (`KAT-SR4JU`) — PDF com imagem buga e não aparece no Android
* **Origem**: Discord (`KAT-SR4JU` • `v0.5.0 • android • 1 col / 185 itens`)
* **Severidade**: Low → **Corrigido em `v0.5.1` (pendente release)**
* **Causa-raiz & Solução**:
  * O WebView do `expo-print` no Android bloqueia `file://` em `<img src="file://...">`, exibindo o ícone de imagem quebrada.
  * `CatalogPdfExportModal.tsx` também truncava a resolução de fotos em `.slice(0, 120)`, deixando itens 121–185 caírem em `file://`.
  * Criado `readMediaDataUriForPrint` em `src/services/media/ImageStorageService.ts` (compacta fotos `full` ou > 40 KB para `280px` JPEG `0.68`, limpa temporários, busca caminhos canônicos `katalogo_media/thumbs/` e `full/` e devolve `data:image/...;base64,...`).
  * Atualizados `src/utils/catalogPdfPrinter.ts` (helper `prepareCatalogPdfPhotoMap` sem limite de 120 itens e com concorrência controlada, remoção de `file://` da lista permitida e resolução automática em `exportCatalogPdf`) e `src/components/CatalogPdfExportModal.tsx` (progresso `Preparando fotos (X/Y)...`).
