import { BarcodeLookupResult } from '../../types/ai';
import {
  CatalogItem,
  CollectionTemplate,
  CustomFieldValue,
} from '../../types/collection';
import { detectDuplicatesAndSimilars } from '../../utils/duplicateDetector';
import {
  normalizeBarcode,
  normalizeBrandName,
  normalizeVolumeMl,
} from '../../utils/normalization';

export interface OpenFoodFactsProductPayload {
  status?: number;
  product?: {
    product_name?: string;
    product_name_pt?: string;
    brands?: string;
    quantity?: string;
    countries?: string;
    categories?: string;
  };
}

/**
 * Converte resposta JSON da API aberta OpenFoodFacts para campos normalizados de Latinhas/Bebidas.
 */
export function mapOpenFoodFactsToFields(
  payload: OpenFoodFactsProductPayload,
  template: CollectionTemplate
): Record<string, CustomFieldValue> {
  const prod = payload.product;
  if (!prod) return {};

  const rawBrand = (prod.brands || '').split(',')[0]?.trim();
  const brand = normalizeBrandName(rawBrand);
  const productName = (prod.product_name_pt || prod.product_name || '').trim();
  const volumeMl = normalizeVolumeMl(prod.quantity);
  const country = (prod.countries || '').split(',')[0]?.trim();

  if (template.presetId === 'preset_beverage_cans') {
    const cleanedFlavor = brand
      ? productName.replace(new RegExp(brand, 'ig'), '').trim()
      : productName;
    return {
      ...(brand ? { marca: brand } : {}),
      ...(cleanedFlavor ? { sabor: cleanedFlavor } : {}),
      ...(volumeMl ? { volumeMl } : {}),
      ...(country ? { paisOrigem: country } : {}),
    };
  }

  const firstKey = template.titleFieldKeys[0];
  return {
    ...(firstKey && productName ? { [firstKey]: productName } : {}),
  };
}

/**
 * Consulta instantânea 100% offline por código de barras na coleção ativa,
 * com fallback opcional online no OpenFoodFacts quando ativado e sem match local exato.
 */
export async function lookupBarcodeInCollection(params: {
  rawBarcode: string;
  existingItems: CatalogItem[];
  template: CollectionTemplate;
  allowOnlineFallback?: boolean;
  fetchImpl?: typeof fetch;
}): Promise<BarcodeLookupResult> {
  const barcode = normalizeBarcode(params.rawBarcode) || params.rawBarcode.trim();

  const localReport = detectDuplicatesAndSimilars(
    {
      codigoBarras: barcode,
      customFields: {},
    },
    params.existingItems,
    params.template
  );

  const exactMatch = localReport.matches.some((m) => m.matchType === 'barcode');
  if (exactMatch || !params.allowOnlineFallback) {
    return {
      foundLocally: exactMatch,
      foundOnline: false,
      barcode,
      duplicateReport: localReport,
      sourceLabel: exactMatch ? 'Acervo Offline Local' : undefined,
    };
  }

  try {
    const fetcher = params.fetchImpl || fetch;
    const response = await fetcher(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json`
    );
    if (!response.ok) {
      return {
        foundLocally: false,
        foundOnline: false,
        barcode,
        duplicateReport: localReport,
      };
    }

    const payload = (await response.json()) as OpenFoodFactsProductPayload;
    if (payload.status !== 1 || !payload.product) {
      return {
        foundLocally: false,
        foundOnline: false,
        barcode,
        duplicateReport: localReport,
      };
    }

    const suggestedFields = mapOpenFoodFactsToFields(payload, params.template);
    const enrichedReport = detectDuplicatesAndSimilars(
      {
        codigoBarras: barcode,
        customFields: suggestedFields,
      },
      params.existingItems,
      params.template
    );

    return {
      foundLocally: false,
      foundOnline: true,
      barcode,
      duplicateReport: enrichedReport,
      suggestedFields,
      sourceLabel: 'OpenFoodFacts API',
    };
  } catch {
    return {
      foundLocally: false,
      foundOnline: false,
      barcode,
      duplicateReport: localReport,
    };
  }
}
