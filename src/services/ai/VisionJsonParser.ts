import { AiProviderId, VisionExtractionResult } from '../../types/ai';
import { CollectionTemplate, CustomFieldValue } from '../../types/collection';
import {
  normalizeBarcode,
  normalizeCustomFieldsForTemplate,
} from '../../utils/normalization';

/**
 * Extrai um objeto JSON válido mesmo que o LLM retorne cercado por cercas markdown (```json ... ```)
 * ou texto explicativo antes/depois.
 */
export function extractJsonObjectFromText(rawText: string): Record<string, unknown> | null {
  if (!rawText || typeof rawText !== 'string') return null;

  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidateText = fencedMatch ? fencedMatch[1].trim() : trimmed;

  try {
    const direct = JSON.parse(candidateText);
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return direct as Record<string, unknown>;
    }
  } catch {
    // Tenta localizar o primeiro bloco { ... } balanceado
  }

  const firstBrace = candidateText.indexOf('{');
  const lastBrace = candidateText.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    const slice = candidateText.slice(firstBrace, lastBrace + 1);
    try {
      const parsed = JSON.parse(slice);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Faz o parse resiliente da resposta JSON de IA Vision e normaliza todos os campos
 * segundo o CollectionTemplate ativo.
 */
export function parseVisionCatalogResponse(
  rawText: string,
  template: CollectionTemplate,
  providerUsed: AiProviderId
): VisionExtractionResult {
  const parsed = extractJsonObjectFromText(rawText);
  if (!parsed) {
    return {
      customFields: {},
      tags: [],
      confiancaIa: 0.2,
      providerUsed,
      rawJsonText: rawText,
      notes: 'Não foi possível interpretar JSON estruturado da resposta da IA.',
    };
  }

  // Suporta tanto { customFields: { ... } } quanto resposta plana { marca: ..., sabor: ... }
  const rawFieldsSource: Record<string, unknown> =
    parsed.customFields &&
    typeof parsed.customFields === 'object' &&
    !Array.isArray(parsed.customFields)
      ? (parsed.customFields as Record<string, unknown>)
      : parsed;

  const customFields: Record<string, CustomFieldValue> = normalizeCustomFieldsForTemplate(
    rawFieldsSource,
    template
  );

  const rawBarcode =
    typeof parsed.codigoBarras === 'string'
      ? parsed.codigoBarras
      : typeof parsed.barcode === 'string'
      ? parsed.barcode
      : undefined;

  const rawTags = Array.isArray(parsed.tags)
    ? parsed.tags.map((t) => String(t).trim()).filter(Boolean)
    : [];

  let confidence = Number(parsed.confiancaIa ?? parsed.confidence ?? 0.78);
  if (!Number.isFinite(confidence)) confidence = 0.75;
  confidence = Math.max(0, Math.min(1, Number(confidence.toFixed(2))));

  const notes = typeof parsed.notes === 'string' ? parsed.notes.trim() : undefined;

  return {
    customFields,
    codigoBarras: normalizeBarcode(rawBarcode),
    tags: Array.from(new Set(rawTags)),
    confiancaIa: confidence,
    providerUsed,
    rawJsonText: rawText,
    notes,
  };
}
