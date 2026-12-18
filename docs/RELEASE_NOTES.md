# 🥫 Katalogo v0.3.0

## 🚀 Principais Novidades da v0.3.0

- **Google Drive OAuth ao vivo + Sessão Persistente + Sync real de fotos**: autenticação via `expo-auth-session` com `access_type=offline` + `refresh_token` persistido no `SecureStore` (Android/iOS PKCE e Web/PC com Client Secret opcional), renovação proativa silenciosa (3 min antes de expirar e em segundo plano ao abrir o app), renovação silenciosa na Web (`prompt=none` + `login_hint`), retry automático em HTTP `401` e upload/download incremental real de fotos SHA-256 na subpasta `Katalogo_Backup/photos`.
- **Backup Completo Offline `.zip` (JSON + Imagens)**: empacotador/desempacotador ZIP puro Hermes-safe (`ZipArchiveUtil` + `BackupArchiveService`) com validação CRC-32, restauração de fotos em IndexedDB/Filesystem e mesclagem sem perda via `SmartMergeEngine`.
- **Sincronização Opcional em Nuvem via Supabase**: suporte completo a snapshot JSONB + Storage Bucket de fotos SHA-256 (`SupabaseSyncService`) e script SQL pronto em `docs/SUPABASE_SETUP.sql`.
- **Melhorias Práticas de UX nas Telas**:
  - **Modo Mercado ("Já Tenho?")**: atalhos 1-toque para *Cadastrar com Foto IA* (com campos pré-preenchidos) ou *+ Salvar na Wishlist*.
  - **Importação em Lote**: edição inline de campos extraídos pela IA, código de barras e status direto na revisão da fila, além de *Retentar Erros* e *Limpar Fila*.
  - **Detalhes do Item**: galeria horizontal de fotos (adicionar câmera/galeria, definir capa principal, remover foto) e scanner de código de barras na edição.
  - **Multi-Coleção**: renomear coleção, editar descrição, adicionar/remover campos em templates customizados e excluir coleções com tombstones.
- **Identidade Visual & Empacotamento**: logo definitivo em vitrine neon glassmorphic (`assets/logo-master.jpg` -> `assets/*.png` e `public/*.png` em `1024×1024`, `512×512`, `192×192`), badge do logo exibido no cabeçalho da Prateleira (`ShelfScreen`) e no card exportável (`CollectorShareCard`), `eas.json` configurado para build APK Android (`preview`) / AAB (`production`) e Service Worker atualizado para `katalogo-pwa-v3`.
- **Proxy Seguro de IA Vision no Supabase + Cadeia de Fallback (Padrão OrdoCompanion)**: nova Edge Function `supabase/functions/vision-catalog-proxy/index.ts` + `src/utils/secretObfuscator.ts` mantendo chaves secretas (`GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`) exclusivamente nos Secrets do Supabase (sem `.env` no APK!), suporte a chaves `AIza...` (AI Studio) e `AQ....` (Vertex AI Express), fallback automático multi-modelo e multi-provedor (Gemini → Groq Vision → OpenRouter → Heurística Offline), botão *Testar Conexão IA Vision* em Ajustes e roteiro completo salvo em `docs/ROTEIRO_PENDENTE.md`.
- **Esteira Automatizada de Release, APK & Web/PWA (Padrão OrdoCompanion)**: adicionados `scripts/create_release.js` (`npm run release`), `scripts/build_and_upload_apk.js` (`npm run build:apk` com monitoramento EAS + upload automático do `Katalogo.apk` na GitHub Release), `scripts/build_web_pc.js` (`npm run build:pc` / `npm run deploy:web`), `.github/workflows/release-apk.yml`, callback estático `public/oauthredirect.html` + `public/oauthredirect/index.html` e `eas.json` com perfil `production` gerando `.apk` + variáveis públicas do Supabase.
- **Sistema Extensível de Visuais (Temas Duais Claro & Escuro)**: arquitetura modular baseada em `defineThemePreset` com 7 visuais prontos (`Vitrine Esmeralda`, `Neon Arcade`, `Roxo Neon`, `Âmbar Retrô`, `Oceano Cobalto`, `Veludo Ametista`, `Galeria Minimal`), garantindo modo claro e escuro em todos os temas, tokens visuais (`cardRadius`, `boxRadius`, `buttonRadius`, `chipRadius`, `inputRadius`, `borderWidth`), persistência separada de preset/modo e galeria interativa em **Ajustes → Aparência & Visuais** (`ThemeAppearanceSelector`).

---

## 📲 Instalação e Atualização (Android APK)
1. Baixe o arquivo **`Katalogo.apk`** anexado abaixo na seção **Assets**.
2. Abra o arquivo no seu smartphone ou tablet Android para instalar ou atualizar mantendo todas as suas coleções e fotos locais preservadas.

## 💻 Instalação e Uso no PC (Windows, macOS e Linux)
1. Acesse a versão Web do **Katalogo** no **Google Chrome** ou **Microsoft Edge** (ou gere localmente com `npm run build:pc`).
2. Clique no ícone de **Instalar Aplicativo** na barra de endereços (ou em **Ajustes ➔ Instalar Katalogo no PC**) para usar em janela standalone e offline (PWA).
3. Sincronize suas coleções e fotos entre o celular e o PC pelo **Google Drive**, **Supabase** ou exportando/importando o **Backup `.zip` completo** na aba **Ajustes**.
