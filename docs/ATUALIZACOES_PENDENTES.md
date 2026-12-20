# 📋 Atualizações Pendentes para o Próximo Release

> **Versão Atual Publicada**: `0.4.0` (Android `versionCode: 4`)  
> **Versão Sugerida**: `0.4.1` (Motivo: Correção de injeção de metadados PWA e registro do Service Worker no build Web/PC em modo `single`)  
> **Última Atualização**: 2026-12-20 17:15

> [!IMPORTANT]
> **Isolamento Estrito de Ciclo**: Este arquivo acumula **exclusivamente** o que for desenvolvido a partir de agora para a futura versão (`0.4.1`). Tudo o que pertenceu à `v0.4.0` e versões anteriores já foi exportado para `docs/RELEASE_NOTES.md` e arquivado em `docs/HISTORICO_RELEASES.md`.

---

## 🚀 Resumo do Próximo Release v0.4.1 (Changelog de Usuário)
- **Correção no PWA Web/PC**: o build estático agora injeta corretamente o manifesto (`/manifest.json`), ícones, captura de instalação (`beforeinstallprompt`) e registro do Service Worker (`/sw.js`) no `index.html` mesmo no modo SPA (`output: "single"`).

---

## 📦 Detalhamento Técnico das Modificações

### ✨ Novas Funcionalidades (Features)
- *(Nenhuma modificação técnica registrada neste ciclo ainda)*

### 🐛 Correções de Bugs (Fixes)
- `scripts/build_web_pc.js`: adiciona `injectPwaHtmlEnhancements(distDir)` antes de `verifyWebDistArtifacts(distDir)` para injetar metadados PWA, título, ícones, listener `beforeinstallprompt`/`appinstalled`, registro de `/sw.js` e fundo `#0B0F17` no `dist/index.html` gerado pelo Expo em modo `output: "single"`.

### 🧪 Testes Automatizados
- *(Aguardando novos testes do ciclo)*

---

## 🛠️ Comando para Gerar o Próximo Release
```bash
npm run release 0.4.1
```
