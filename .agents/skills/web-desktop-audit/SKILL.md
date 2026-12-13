---
name: web-desktop-audit
description: >-
  Audita a experiência Web App e Desktop PWA instalável no PC: manifesto, Service Worker offline, IndexedDB de fotos, importação em lote no computador e exportação/importação JSON.
---

# Skill: Guardião de Web App & Desktop PWA (`web-desktop-guardian`)

## Responsabilidades Obrigatórias
1. **Shell PWA & Service Worker (`src/app/+html.tsx`, `public/manifest.json`, `public/sw.js`)**:
   - Capturar `beforeinstallprompt` em `window.__katalogoDeferredPwaPrompt`.
   - Service Worker deve cachear o app shell estático e **nunca** interceptar chamadas externas de APIs (Gemini, OpenRouter, Groq, OpenFoodFacts, Google Drive) nem interferir no IndexedDB.
2. **Armazenamento & Backup no PC (`src/utils/desktopPwa.ts`, `src/services/media/ImageStorageService.ts`)**:
   - Permitir importação em lote de dezenas/centenas de fotos no navegador usando IndexedDB (`katalogo_media_db`).
   - Garantir download e seleção de arquivos `.json` de backup com isolamento seguro (`Platform.OS === 'web'`).

## Verificação
```bash
npm run typecheck
npm run test:front
```
