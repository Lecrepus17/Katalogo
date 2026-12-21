import { Platform } from 'react-native';

export interface VoiceSearchCallbacks {
  onStart?: () => void;
  onPartial?: (transcript: string) => void;
  onResult: (transcript: string) => void;
  onError?: (message: string) => void;
  onEnd?: () => void;
}

export interface VoiceSearchOptions {
  lang?: string;
}

/**
 * Normaliza transcrições faladas em português para buscas rápidas de coleções/latinhas.
 */
export function normalizeVoiceSearchTranscript(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[.!?]+$/g, '')
    .replace(/\bquatrocentos e setenta e tr[eê]s\b/gi, '473')
    .replace(/\btrezentos e cinquenta\b/gi, '350')
    .replace(/\btrezentos e dez\b/gi, '310')
    .replace(/\bduzentos e cinquenta\b/gi, '250')
    .replace(/\bduzentos e sessenta e nove\b/gi, '269')
    .replace(/\bquinhentos\b/gi, '500')
    .replace(/\bmililitros?\b/gi, 'ml')
    .replace(/\s+/g, ' ')
    .trim();
}

function getWebSpeechRecognitionCtor(): any | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: any;
    webkitSpeechRecognition?: any;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isVoiceSearchSupported(): boolean {
  if (Platform.OS === 'web') {
    return Boolean(getWebSpeechRecognitionCtor());
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('expo-speech-recognition');
    return Boolean(mod?.ExpoSpeechRecognitionModule);
  } catch {
    return false;
  }
}

/**
 * Inicia reconhecimento de voz (Web Speech API na Web ou expo-speech-recognition no Android/iOS).
 * Retorna função `stop()` para encerrar manualmente a escuta.
 */
export async function startVoiceSearch(
  callbacks: VoiceSearchCallbacks,
  options?: VoiceSearchOptions
): Promise<() => void> {
  const lang = options?.lang || 'pt-BR';

  if (Platform.OS === 'web') {
    const Ctor = getWebSpeechRecognitionCtor();
    if (!Ctor) {
      callbacks.onError?.('Busca por voz não é suportada neste navegador.');
      return () => {};
    }

    const recognition = new Ctor();
    recognition.lang = lang;
    recognition.interimResults = true;
    recognition.continuous = false;

    let ended = false;
    const stop = () => {
      if (ended) return;
      ended = true;
      try {
        recognition.stop?.();
      } catch {}
    };

    recognition.onstart = () => {
      callbacks.onStart?.();
    };
    recognition.onresult = (event: any) => {
      try {
        const results = event?.results;
        if (!results || results.length === 0) return;
        const latest = results[results.length - 1];
        const rawText = String(latest?.[0]?.transcript || '');
        const clean = normalizeVoiceSearchTranscript(rawText);
        if (!clean) return;
        if (latest.isFinal) {
          callbacks.onResult(clean);
        } else {
          callbacks.onPartial?.(clean);
        }
      } catch {}
    };
    recognition.onerror = (event: any) => {
      const code = String(event?.error || 'unknown');
      const msg =
        code === 'not-allowed' || code === 'permission-denied'
          ? 'Permissão de microfone negada no navegador.'
          : code === 'no-speech'
          ? 'Nenhuma fala detectada. Tente novamente.'
          : 'Não foi possível transcrever sua voz agora.';
      callbacks.onError?.(msg);
    };
    recognition.onend = () => {
      ended = true;
      callbacks.onEnd?.();
    };

    try {
      recognition.start();
    } catch {
      callbacks.onError?.('Não foi possível iniciar o microfone.');
      return () => {};
    }
    return stop;
  }

  // Runtime Nativo Android/iOS (Hermes-safe com require dinâmico)
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('expo-speech-recognition') as {
      ExpoSpeechRecognitionModule?: {
        requestPermissionsAsync?: () => Promise<{ granted?: boolean }>;
        start?: (opts: Record<string, unknown>) => void;
        stop?: () => void;
        addListener?: (event: string, cb: (payload: any) => void) => { remove?: () => void };
      };
    };
    const speech = mod?.ExpoSpeechRecognitionModule;
    if (!speech || typeof speech.start !== 'function') {
      callbacks.onError?.('Reconhecimento de voz indisponível neste dispositivo.');
      return () => {};
    }

    if (typeof speech.requestPermissionsAsync === 'function') {
      const perm = await speech.requestPermissionsAsync();
      if (!perm?.granted) {
        callbacks.onError?.('Autorize o uso do microfone nas configurações do aparelho.');
        return () => {};
      }
    }

    const subs: Array<{ remove?: () => void }> = [];
    const cleanup = () => {
      while (subs.length > 0) {
        try {
          subs.pop()?.remove?.();
        } catch {}
      }
    };

    if (typeof speech.addListener === 'function') {
      subs.push(
        speech.addListener('start', () => {
          callbacks.onStart?.();
        })
      );
      subs.push(
        speech.addListener('result', (ev: any) => {
          const raw = String(ev?.results?.[0]?.transcript || '');
          const clean = normalizeVoiceSearchTranscript(raw);
          if (!clean) return;
          if (ev?.isFinal) callbacks.onResult(clean);
          else callbacks.onPartial?.(clean);
        })
      );
      subs.push(
        speech.addListener('error', (ev: any) => {
          callbacks.onError?.(
            ev?.message || 'Não foi possível reconhecer sua voz. Tente novamente.'
          );
          cleanup();
        })
      );
      subs.push(
        speech.addListener('end', () => {
          callbacks.onEnd?.();
          cleanup();
        })
      );
    }

    speech.start({
      lang,
      interimResults: true,
      maxAlternatives: 1,
    });

    return () => {
      try {
        speech.stop?.();
      } catch {}
      cleanup();
    };
  } catch {
    callbacks.onError?.('Reconhecimento de voz requer a versão nativa instalada do Katalogo.');
    return () => {};
  }
}
