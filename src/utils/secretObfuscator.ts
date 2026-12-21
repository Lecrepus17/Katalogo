import { base64ToUint8Array, bytesToUtf8, uint8ArrayToBase64, utf8ToBytes } from './binary';

const DEFAULT_OBFUSCATION_KEY = 'Katalogo::Vision::OfflineFirst::2026';
const OBFUSCATION_PREFIX = 'obf:v1:';

/**
 * Ofusca uma string sensível com cifra XOR polialfabética + deslocamento + Base64 (`obf:v1:...`)
 * no mesmo padrão do OrdoCompanion (100% Hermes-safe).
 */
export function obfuscateSecret(
  plainText: string,
  customKey = DEFAULT_OBFUSCATION_KEY
): string {
  const clean = (plainText || '').trim();
  if (!clean) return '';
  if (clean.startsWith(OBFUSCATION_PREFIX)) return clean;

  const inputBytes = utf8ToBytes(clean);
  const keyBytes = utf8ToBytes(customKey || DEFAULT_OBFUSCATION_KEY);
  const outBytes = new Uint8Array(inputBytes.length);

  for (let i = 0; i < inputBytes.length; i++) {
    const k = keyBytes[i % keyBytes.length];
    const shift = (i * 31 + 17) & 0xff;
    outBytes[i] = inputBytes[i] ^ k ^ shift;
  }

  return `${OBFUSCATION_PREFIX}${uint8ArrayToBase64(outBytes)}`;
}

/**
 * Reverte uma string ofuscada (`obf:v1:...`) para o valor original em memória.
 */
export function deobfuscateSecret(
  encodedText: string,
  customKey = DEFAULT_OBFUSCATION_KEY
): string {
  const clean = (encodedText || '').trim();
  if (!clean) return '';
  if (!clean.startsWith(OBFUSCATION_PREFIX)) return clean;

  try {
    const rawB64 = clean.slice(OBFUSCATION_PREFIX.length);
    const encryptedBytes = base64ToUint8Array(rawB64);
    const keyBytes = utf8ToBytes(customKey || DEFAULT_OBFUSCATION_KEY);
    const outBytes = new Uint8Array(encryptedBytes.length);

    for (let i = 0; i < encryptedBytes.length; i++) {
      const k = keyBytes[i % keyBytes.length];
      const shift = (i * 31 + 17) & 0xff;
      outBytes[i] = encryptedBytes[i] ^ k ^ shift;
    }

    return bytesToUtf8(outBytes);
  } catch {
    return '';
  }
}

/**
 * Lê uma variável de ambiente em texto plano ou ofuscada (`obf:v1:...`).
 */
export function resolveEnvSecret(envValue?: string | null): string {
  if (!envValue || typeof envValue !== 'string') return '';
  return deobfuscateSecret(envValue.trim());
}

/**
 * Gera assinatura determinística de integridade (`X-Katalogo-Signature`) para autenticar
 * chamadas do app ao Proxy de IA Vision no Supabase Edge Functions (padrão OrdoCompanion).
 */
export function computeKatalogoProxySignature(
  timestampIso: string,
  provider: string,
  imagePrefix: string
): string {
  const payload = `${timestampIso}|${provider}|${imagePrefix.slice(0, 32)}|${DEFAULT_OBFUSCATION_KEY}`;
  let h1 = 0xdeadbeef ^ payload.length;
  let h2 = 0x41c6ce57 ^ payload.length;

  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }

  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);

  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `katalogo_sig_v1_${part1}${part2}`;
}

/**
 * Gera assinatura determinística (`X-Katalogo-Signature`) para chamados enviados
 * pela Central de Suporte ao proxy `support-webhook` no Supabase.
 */
export function computeSupportTicketSignature(
  timestampIso: string,
  category: string,
  title: string
): string {
  const payload = `${timestampIso}|${category}|${title.slice(0, 64)}|${DEFAULT_OBFUSCATION_KEY}`;
  let h1 = 0xdeadbeef ^ payload.length;
  let h2 = 0x41c6ce57 ^ payload.length;

  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }

  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);

  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `katalogo_sup_v1_${part1}${part2}`;
}

/**
 * Neutraliza menções em massa (@everyone / @here / <@&...>) antes de enviar texto ao Discord.
 */
export function sanitizeDiscordText(input: string, maxLength = 1500): string {
  const cleaned = String(input || '')
    .replace(/@everyone/gi, '@\u200beveryone')
    .replace(/@here/gi, '@\u200bhere')
    .replace(/<@&\d+>/g, '[cargo]')
    .replace(/<@!?\d+>/g, '[menção]')
    .trim();
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 3)}...` : cleaned;
}
