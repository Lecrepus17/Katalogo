# 🥫 Katalogo v0.5.0

## 🚀 Principais Novidades da v0.5.0

- **Segurança & Google Drive Permanente no PC**: cofre seguro multiplataforma (`SecureStore` / `sessionStorage` / RAM, sem `localStorage`), **Google OAuth Broker** (`AES-256-GCM`) para sessões duradouras na Web/PWA sem expor `client_secret`, **Sync Reativo** (auto-sync pós-edição, retorno ao app e volta da internet) e botão **Excluir Backup Nuvem**.
- **Páginas Legais & Central de Suporte**: rotas e HTML estáticos `/privacy` e `/terms`, modal legal no app, **Central de Suporte** integrada com diagnóstico opcional, histórico local e encaminhamento seguro via proxy Discord (`support-webhook`) + CLI de triagem (`scripts/discord_requests.js`).
- **UX Desktop/Mobile & Onboarding**: **Tour de Boas-Vindas** (4 passos), **Manual Interativo** pesquisável, **Busca Global (`Ctrl+K` / `Cmd+K`)**, fechamento de modais com **`Esc`** em pilha LIFO, guarda de histórico Web e `HorizontalScrollView` com setas/indicador para mouse no PC.
- **Exportações & Compartilhamento**: **Catálogo Visual / Checklist em PDF (`expo-print`)**, **Estúdio de Cards** (`1:1`, `4:5`, `9:16`, temas, opção de privacidade, PNG + SVG) e códigos compartilháveis **`KATALOGO-TPL-v1:`** / **`KATALOGO-ITEM-v1:`** com clipboard unificado.
- **Busca por Voz no Modo Mercado (STT)**: botão de microfone ao lado da busca offline para falar marca, sabor e volume com normalização em português (`expo-speech-recognition` / Web Speech API).
- **Correção no PWA Web/PC**: o build estático agora injeta corretamente o manifesto (`/manifest.json`), ícones, captura de instalação (`beforeinstallprompt`) e registro do Service Worker (`/sw.js`) no `index.html` mesmo no modo SPA (`output: "single"`).
- **Qualidade, Emulador & Documentação**: scripts `android:emu` / `android:emu:ps`, novos guias em `docs/` e suíte ampliada com **Hardening de Segurança** e **E2E** (`68/68` testes verdes).

---

## 📲 Instalação e Atualização (Android APK)
1. Baixe o arquivo **`Katalogo.apk`** anexado abaixo na seção **Assets**.
2. Abra o arquivo no seu smartphone ou tablet Android para instalar ou atualizar mantendo todas as suas coleções e fotos locais preservadas.

## 💻 Instalação e Uso no PC (Windows, macOS e Linux)
1. Acesse a versão Web do **Katalogo** no **Google Chrome** ou **Microsoft Edge** (ou gere localmente com `npm run build:pc`).
2. Clique no ícone de **Instalar Aplicativo** na barra de endereços (ou em **Ajustes ➔ Instalar Katalogo no PC**) para usar em janela standalone e offline (PWA).
3. Sincronize suas coleções e fotos entre o celular e o PC pelo **Google Drive**, **Supabase** ou exportando/importando o **Backup `.zip` completo** na aba **Ajustes**.
