# Katalogo

Catalogador inteligente de coleções **Offline-First** com **Visão Computacional (IA)**, projetado com arquitetura multi-coleção baseada em templates dinâmicos e caso de uso prioritário para gerenciamento de **Coleções de Latinhas de Bebidas**.

## Principais Recursos
- **Cadastro por Foto (Vision AI)**: Extração automática em JSON estruturado (`marca`, `linha`, `sabor`, `volumeMl`, `edicaoOuAno`, `paisOrigem`, `coresPredominantes`, `codigoBarras`, `tags`, `confiancaIa`) via Gemini Flash Vision, OpenRouter, Groq Vision, Ollama local ou heurística offline.
- **Importação em Lote (`BatchImportQueue`)**: Fila resiliente para processar dezenas ou centenas de fotos com geração automática de thumbnails, deduplicação por hash SHA-256, controle de rate-limit/retry, **edição inline na revisão** e reprocessamento de erros.
- **Modo "Já Tenho?" (100% Offline)**: Busca instantânea sem acentos, **busca por voz (STT)**, chips facetados (`Marca -> Sabor -> Volume -> Status`), scanner de código de barras (`expo-camera` + lanterna + fallback `OpenFoodFacts`), alerta anti-duplicata inteligente e **atalho 1-toque para Foto IA ou Wishlist**.
- **Motor Multi-Coleção & Códigos Compartilháveis**: 5 presets nativos (*Latinhas & Bebidas*, *Miniaturas / Diecast*, *Moedas & Cédulas*, *Livros / Mangás / HQs* e *Coleção Livre Customizada*), edição de campos dinâmicos e compartilhamento/importação por códigos **`KATALOGO-TPL-v1:`** e **`KATALOGO-ITEM-v1:`**.
- **Produtividade Desktop (PWA) & Onboarding**: **Busca Global rápida (`Ctrl+K` / `Cmd+K`)**, fechamento de modais com **`Esc`** em pilha LIFO, `HorizontalScrollView` com setas e indicador de scroll no PC, proteção de histórico Web, **Tour de Boas-Vindas** e **Manual Interativo** embutido.
- **Exportação Profissional**: **Catálogo Visual / Checklist em PDF (`expo-print`)**, **Estúdio de Cards** (`1:1`, `4:5` e `9:16`, estilos visuais, opção de privacidade, PNG + fallback SVG), planilha `.csv`, lista formatada para WhatsApp e backup completo `.zip` (JSON + imagens SHA-256).
- **Segurança, Sync Reativo & Suporte**: Cofre seguro (`SecureStore` / `sessionStorage` / RAM), **Google OAuth Broker** (`google-oauth-broker` AES-256-GCM), `CloudSyncManager` reativo (debounce pós-edição, retorno ao app/online e exclusão do backup na nuvem), páginas legais **`/privacy`** e **`/terms`**, e **Central de Suporte** integrada via proxy seguro Discord (`support-webhook`).

## Documentação
Consulte a [Central de Documentação](docs/README.md):
- [Manual do Usuário](docs/MANUAL_DO_USUARIO.md)
- [Guia de Atualizações e Deploy](docs/GUIA_ATUALIZACOES.md)
- [Guia de Emulador Android Local](docs/GUIA_EMULADOR_E_BUILD_LOCAL.md)

## Comandos
```bash
npm install
npm run typecheck
npm run test:all        # Typecheck + todos os testes (unitários, UI, segurança e E2E)
npm run test:security   # Auditoria de segurança, cofre seguro, OAuth Broker e support-webhook
npm run test:e2e        # Cenários integrados ponta a ponta
npm run web
npm run android:emu:ps  # Inicia emulador Android e o app (Windows PowerShell)
npm run build:web       # Exporta e valida bundle Web/PWA (/manifest, /sw, /oauthredirect, /privacy, /terms)
npm run build:apk       # Gera APK Android via EAS
npm run requests:fetch  # Triagem incremental de solicitações do Discord
npm run assets:brand    # Regenera ícones definitivos (1024px, 512px, 192px)
```
