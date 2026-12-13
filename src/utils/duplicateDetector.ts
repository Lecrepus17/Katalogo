import {
  CatalogItem,
  CollectionTemplate,
  CustomFieldValue,
  DuplicateCandidateMatch,
  DuplicateDetectionResult,
} from '../types/collection';
import {
  computeJaccardSimilarity,
  normalizeBarcode,
  normalizeCustomFieldsForTemplate,
  stripAccentsAndNormalize,
  tokenizeForSimilarity,
} from './normalization';

export interface DuplicateCandidateInput {
  id?: string;
  codigoBarras?: string;
  sha256List?: string[];
  customFields: Record<string, CustomFieldValue>;
}

function compareFieldValues(
  candidateVal: CustomFieldValue,
  existingVal: CustomFieldValue,
  mode: 'exact_normalized' | 'token_similarity' | 'numeric_exact'
): number {
  if (
    candidateVal === undefined ||
    candidateVal === null ||
    candidateVal === '' ||
    existingVal === undefined ||
    existingVal === null ||
    existingVal === ''
  ) {
    return -1; // Campo ausente em um dos lados: ignorar do denominador ativo
  }

  if (mode === 'numeric_exact') {
    const a = Number(candidateVal);
    const b = Number(existingVal);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return -1;
    return a === b ? 1 : 0;
  }

  const normA = stripAccentsAndNormalize(
    Array.isArray(candidateVal) ? candidateVal.join(' ') : String(candidateVal)
  );
  const normB = stripAccentsAndNormalize(
    Array.isArray(existingVal) ? existingVal.join(' ') : String(existingVal)
  );

  if (!normA || !normB) return -1;
  if (normA === normB) return 1;

  if (mode === 'exact_normalized') {
    if (normA.includes(normB) || normB.includes(normA)) {
      return 0.75;
    }
    return 0;
  }

  // token_similarity
  const tokensA = tokenizeForSimilarity(normA);
  const tokensB = tokenizeForSimilarity(normB);
  const jaccard = computeJaccardSimilarity(tokensA, tokensB);
  if (jaccard > 0) return jaccard;
  if (normA.includes(normB) || normB.includes(normA)) return 0.65;
  return 0;
}

/**
 * Detecta duplicatas exatas e itens similares dentro de uma coleção antes de salvar ou no Modo "Já Tenho?".
 * Camadas:
 * 1. Hash SHA-256 idêntico de mídia (1.0)
 * 2. Código de barras EAN/UPC idêntico (>= 0.92)
 * 3. Similaridade ponderada pelas duplicateKeyWeights do template
 */
export function detectDuplicatesAndSimilars(
  rawCandidate: DuplicateCandidateInput,
  existingItems: CatalogItem[],
  template: CollectionTemplate
): DuplicateDetectionResult {
  const normalizedFields = normalizeCustomFieldsForTemplate(
    rawCandidate.customFields as Record<string, unknown>,
    template
  );
  const candidateBarcode = normalizeBarcode(rawCandidate.codigoBarras);
  const candidateHashes = new Set((rawCandidate.sha256List || []).filter(Boolean));

  const matches: DuplicateCandidateMatch[] = [];

  for (const item of existingItems) {
    if (rawCandidate.id && item.id === rawCandidate.id) {
      continue;
    }

    const reasons: string[] = [];
    let bestScore = 0;
    let matchType: DuplicateCandidateMatch['matchType'] = 'fields';

    // Camada 1: Hash SHA-256 idêntico
    const hasExactPhotoHash = item.media.some(
      (asset) => asset.sha256 && candidateHashes.has(asset.sha256)
    );
    if (hasExactPhotoHash) {
      bestScore = 1;
      matchType = 'sha256';
      reasons.push('Mesmo arquivo de foto (SHA-256)');
    }

    // Camada 2: Código de barras idêntico
    const existingBarcode = normalizeBarcode(item.codigoBarras);
    if (candidateBarcode && existingBarcode && candidateBarcode === existingBarcode) {
      matchType = bestScore === 1 ? 'sha256' : 'barcode';
      // Diferencia edição comemorativa que reutiliza EAN padrão
      const candEdition = stripAccentsAndNormalize(
        normalizedFields.edicaoOuAno as string | undefined
      );
      const itemEdition = stripAccentsAndNormalize(
        item.customFields.edicaoOuAno as string | undefined
      );
      const editionConflict =
        Boolean(candEdition && itemEdition && candEdition !== itemEdition);
      const barcodeScore = editionConflict ? 0.88 : 0.98;
      if (barcodeScore > bestScore) bestScore = barcodeScore;
      reasons.push(
        editionConflict
          ? `Mesmo código de barras (${candidateBarcode}), mas edição diferente`
          : `Código de barras idêntico (${candidateBarcode})`
      );
    }

    // Camada 3: Similaridade ponderada multi-campo
    let activeWeightSum = 0;
    let weightedMatchSum = 0;
    const matchedLabels: string[] = [];
    let strongCoreMatchCount = 0;

    for (const rule of template.duplicateKeyWeights) {
      const sim = compareFieldValues(
        normalizedFields[rule.fieldKey],
        item.customFields[rule.fieldKey],
        rule.matchMode
      );
      if (sim < 0) continue;

      activeWeightSum += rule.weight;
      weightedMatchSum += rule.weight * sim;
      if (sim >= 0.75) {
        const def = template.fields.find((f) => f.key === rule.fieldKey);
        matchedLabels.push(def?.label || rule.fieldKey);
        strongCoreMatchCount++;
      }
    }

    if (activeWeightSum > 0) {
      const fieldScore = Number((weightedMatchSum / activeWeightSum).toFixed(3));
      // Se só 1 campo pequeno bateu sem o campo primário, evita falso positivo alto
      const primaryKey = template.titleFieldKeys[0];
      const primarySim = primaryKey
        ? compareFieldValues(
            normalizedFields[primaryKey],
            item.customFields[primaryKey],
            'exact_normalized'
          )
        : 1;

      const adjustedFieldScore =
        primarySim === 0 && strongCoreMatchCount < 2
          ? Math.min(fieldScore, 0.52)
          : fieldScore;

      if (adjustedFieldScore > bestScore) {
        bestScore = adjustedFieldScore;
      }
      if (matchedLabels.length > 0 && adjustedFieldScore >= 0.55) {
        reasons.push(`Combina em: ${matchedLabels.join(', ')}`);
      }
    }

    if (bestScore >= 0.55) {
      matches.push({
        item,
        score: Number(bestScore.toFixed(2)),
        matchType,
        reasons,
      });
    }
  }

  matches.sort((a, b) => b.score - a.score);
  const topMatches = matches.slice(0, 5);

  if (topMatches.length === 0) {
    return {
      verdict: 'not_found',
      headline: '🆕 Item inédito na coleção',
      subheadline: 'Nenhuma duplicata ou variante parecida foi encontrada no seu acervo.',
      matches: [],
    };
  }

  const top = topMatches[0];
  const ownedMatches = topMatches.filter((m) => m.item.status !== 'wishlist');
  const wishlistTop = topMatches.find((m) => m.item.status === 'wishlist');

  if (top.score >= 0.9 && top.item.status !== 'wishlist') {
    return {
      verdict: 'exact_owned',
      headline: '✅ Você já possui este item!',
      subheadline: `${top.item.displayTitle} já está registrado (${Math.round(
        top.score * 100
      )}% de correspondência).`,
      matches: topMatches,
    };
  }

  if (top.score >= 0.88 && wishlistTop && ownedMatches.length === 0) {
    return {
      verdict: 'wishlist_match',
      headline: '🎯 Este item está na sua Wishlist!',
      subheadline: `Você marcou "${wishlistTop.item.displayTitle}" como procurando.`,
      matches: topMatches,
    };
  }

  return {
    verdict: 'similar_warning',
    headline: `⚠️ Parecida com ${topMatches.length} ${
      topMatches.length === 1 ? 'item' : 'itens'
    } da sua coleção`,
    subheadline: 'Compare os cards lado a lado para confirmar se é uma edição ou sabor diferente.',
    matches: topMatches,
  };
}
