---
name: android-apk-audit
description: >-
  Blinda o aplicativo contra falhas de runtime no Android APK (Hermes): vazamento de APIs DOM/Browser, permissões de câmera/galeria, BackHandler em modais e compartilhamento via expo-sharing.
---

# Skill: Guardião de Android APK / Hermes (`android-apk-guardian`)

## Regras Inegociáveis
1. **Zero Vazamento de Globais de Browser**:
   - Nunca chamar `window`, `document`, `navigator`, `localStorage`, `indexedDB`, `Blob` ou `URL.createObjectURL` sem guarda explícita `Platform.OS === 'web' && typeof ... !== 'undefined'` (exceto em `src/app/+html.tsx`, exclusivo de build Web).
2. **Hardware Back Button & Teclado**:
   - Modais nativos (como `BarcodeScannerModal`) devem escutar `BackHandler` no Android.
   - `app.json` deve manter `softwareKeyboardLayoutMode: "pan"` e permissões declaradas (`INTERNET`, `CAMERA`, `READ_MEDIA_IMAGES`).
3. **Compartilhamento & Arquivos**:
   - Usar `expo-file-system`, `react-native-view-shot` e `expo-sharing` com tratamento seguro quando o dispositivo não suportar compartilhamento.

## Verificação
Execute `npm run test:front` (inclui auditoria estática de vazamento DOM em `src/`).
