# 📖 Manual do Usuário — Katalogo

Guia prático para catalogar, consultar no supermercado, exportar e sincronizar suas coleções no **Android**, **Web** e **Desktop PWA**.

## 1. Primeiros Passos (Tour & Multi-Coleção)
- Na primeira abertura, o **Tour de Boas-Vindas** apresenta as principais áreas (pode ser revisto em **Ajustes → Rever Tour**).
- O Katalogo inclui 5 presets nativos: **Latinhas & Bebidas** (padrão), **Miniaturas / Diecast**, **Moedas & Cédulas**, **Livros / Mangás / HQs** e **Coleção Livre Customizada**.
- Compartilhe ou importe templates inteiros usando códigos **`KATALOGO-TPL-v1:`** na aba **Coleções**.

## 2. Prateleira, Filtros e Ações em Lote
- Busque sem acentos por marca, sabor, volume, país ou código de barras.
- No PC/Web, pressione **`Ctrl+K`** (ou **`Cmd+K`**) em qualquer tela para abrir a **Busca Global** em todas as coleções; pressione **`Esc`** para fechar modais.
- Use as setas laterais `<` e `>` nas barras horizontais de chips para navegar confortavelmente com o mouse.
- Alterne entre **Grade ↔ Lista**, filtre por **Sem foto** / **Sem código** e use o modo **Selecionar** para editar status, mover ou excluir vários itens em lote.

## 3. Modo Mercado (“Já Tenho?”)
- Otimizado para consulta com uma mão no supermercado (100% offline):
  - **Busca por texto** instantânea.
  - **Busca por voz** (botão **Voz** / microfone): diga *"Monster Ultra Rosa quatrocentos e setenta e três mililitros"*.
  - **Scanner de código de barras** com lanterna e consulta opcional ao OpenFoodFacts.
  - **Checar por Foto IA** para comparar uma lata da prateleira e salvar na **Wishlist** em 1 toque.

## 4. Cadastro por Foto IA & Importação em Lote (170+ Fotos)
- Fotos são armazenadas localmente por hash **SHA-256** (evitando duplicatas exatas).
- O **Lote** processa centenas de fotos com fila persistente, retry automático em rate-limit, edição inline e reanálise individual.

## 5. Exportações: Catálogo PDF, Estúdio de Cards, CSV e Backup `.zip`
- **Catálogo Visual / Checklist em PDF**: gere um PDF A4 em **Coleções → Catálogo PDF** ou **Ajustes → Exportar Catálogo (.pdf)** (com opções para fotos, Wishlist em checklist e dados privados).
- **Estúdio de Card**: na tela de detalhes do item, toque em **Exportar / Compartilhar Card** para escolher formato (**1:1**, **4:5**, **9:16**), estilo visual, ocultar valor pago e exportar em **PNG** ou **SVG**.
- **Código do Item (`KATALOGO-ITEM-v1:`)**: copie rapidamente os metadados do item para compartilhar.
- **Backup Completo `.zip`**: empacota JSON + todas as fotos SHA-256.

## 6. Sincronização Google Drive & Privacidade
- Em **Ajustes → Google Drive**, conecte sua conta para sincronizar celular e PC.
- A sincronização usa escopo restrito (`drive.file`), roda com **auto-sync reativo** ao abrir, retomar o app ou voltar a ter internet, e permite **Excluir Backup Nuvem** a qualquer momento.
- Consulte **Privacidade (LGPD)** e **Termos de Serviço** em **Ajustes** ou em `/privacy` e `/terms`.

## 7. Central de Suporte
- Em **Ajustes → Central de Suporte**, envie bugs ou sugestões (com diagnóstico técnico opcional e histórico local de protocolos).
