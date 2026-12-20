# 🥫 Katalogo v0.4.0

## 🚀 Principais Novidades da v0.4.0

- **Fotos maiores e sem corte + zoom**: imagens salvas em alta resolução (até `2048px`) com moldura vertical `3:4` (`contain`), visualizador em tela cheia com zoom (`1×/2×/3×` e duplo toque) e thumbnails reais geradas ao restaurar backups.
- **Performance e armazenamento para 170+ fotos**: Prateleira virtualizada (`FlatList` + `React.memo`), ordenação offline (Mais recentes, A–Z, Marca, Volume, Melhor Nota), codificação Base64 em chunks Hermes-safe, limpeza de temporários e fotos órfãs e persistência da fila em lote sem reter `visionBase64` na RAM.
- **Acabamento nativo Android APK**: Tab Bar Edge-to-Edge (`useSafeAreaInsets`) para Android 15+, remoção da permissão `RECORD_AUDIO`, ProGuard/Shrink Resources via `expo-build-properties`, ícone leve (`assets/favicon.png`) em runtime, contraste dinâmico da barra de navegação (`expo-navigation-bar`), atalho **Abrir Configurações** para permissões bloqueadas e `KeyboardAvoidingView` + `keyboardShouldPersistTaps="handled"`.
- **Scanner, detalhes e atualizações**: lanterna (`enableTorch`) + mira visual + feedback tátil (`expo-haptics`) no leitor de código de barras, alerta de alterações não salvas, duplicação de item e troca de coleção na tela do item, botão **Limpar fotos não utilizadas**, seção **Sobre o Aplicativo** com **Verificar Atualizações** e **Abrir Última Release** em Ajustes, pop-up modal global automático de atualização (padrão OrdoCompanion com comparativo de versões, changelog, modo obrigatório, dispensa por 24h e fallback resiliente para `releases/latest`) e nota de segurança em `docs/SUPABASE_SETUP.sql`.
- **"Já Tenho?" por Foto IA + Prateleira avançada**: consulta relâmpago por foto (reaproveitando foto/campos ao cadastrar), alternador **Grade ↔ Lista compacta**, filtros **Sem foto** / **Sem código**, **Seleção Múltipla** com ações em lote (status, mover coleção, excluir), compartilhamento de listas (Wishlist / Repetidas / Acervo) e barras visuais clicáveis em **Coleções**.
- **Resiliência, Backup & Produtividade**: `AppErrorBoundary` global com exportação JSON de emergência, rotas `oauthredirect.tsx` e `+not-found.tsx`, `useKeepScreenAwake` no Lote e Backup/Sync, indicador de **Saúde do Backup**, exportação de planilha **`.csv`** (UTF-8 com BOM para Excel/Sheets) e opção de **Sync automático Google Drive ao abrir o app**.
- **IA Vision mais confiável e clara**: correção dos modelos multimodais do Groq na Edge Function (`vision-catalog-proxy`), eliminação de nomes genéricos de câmera virando sabor falso no fallback offline e mensagens claras de conclusão ("✓ Análise concluída" com precisão real) e falha ("⚠️ IA indisponível" com botão "Tentar IA novamente").
- **Usabilidade e Importação em Lote**: aba renomeada para **Catalogar**, fluxo guiado em **3 passos** (1. Selecionar fotos → 2. Analisar com IA → 3. Salvar na coleção), barra de progresso real da fila, status em português, botão **Remover** em cada card e **Reanalisar** individual.
- **Ajustes limpos no APK + Guia de Configuração**: configurações técnicas (chaves de IA, Ollama, Supabase e credenciais manuais Google) recolhidas em **Opções Avançadas**; guia passo a passo completo criado em `docs/ROTEIRO_CONFIGURACAO_CONTA.md`.

---

## 📲 Instalação e Atualização (Android APK)
1. Baixe o arquivo **`Katalogo.apk`** anexado abaixo na seção **Assets**.
2. Abra o arquivo no seu smartphone ou tablet Android para instalar ou atualizar mantendo todas as suas coleções e fotos locais preservadas.

## 💻 Instalação e Uso no PC (Windows, macOS e Linux)
1. Acesse a versão Web do **Katalogo** no **Google Chrome** ou **Microsoft Edge** (ou gere localmente com `npm run build:pc`).
2. Clique no ícone de **Instalar Aplicativo** na barra de endereços (ou em **Ajustes ➔ Instalar Katalogo no PC**) para usar em janela standalone e offline (PWA).
3. Sincronize suas coleções e fotos entre o celular e o PC pelo **Google Drive**, **Supabase** ou exportando/importando o **Backup `.zip` completo** na aba **Ajustes**.
