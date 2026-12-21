# 📱 Guia de Emulador Android e Build Local — Katalogo

## Iniciar Emulador + App Automaticamente
No Windows (PowerShell):
```powershell
npm run android:emu:ps
```
Ou via CMD / duplo clique:
```bat
npm run android:emu
```
Para escolher um AVD específico:
```powershell
powershell -ExecutionPolicy Bypass -File scripts/iniciar_emulador_e_app.ps1 -AvdName "Pixel_8_API_35"
```

## Pré-requisitos
- Android Studio com um AVD criado
- `ANDROID_HOME` ou `ANDROID_SDK_ROOT` configurado (fallback padrão: `%LOCALAPPDATA%\Android\Sdk`)
- Dependências instaladas (`npm install`)

## Observações para Recursos Nativos
- Recursos como `expo-speech-recognition` (busca por voz nativa) e `expo-secure-store` funcionam plenamente em **Development Build** ou **APK compilado** (`npm run build:apk`).
