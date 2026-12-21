import { CatalogItem, CollectionTemplate, ItemStatus } from '../types/collection';
import { base64ToUint8Array, bytesToUtf8, uint8ArrayToBase64, utf8ToBytes } from './binary';

export const TEMPLATE_SHARE_PREFIX = 'KATALOGO-TPL-v1:';
export const ITEM_SHARE_PREFIX = 'KATALOGO-ITEM-v1:';

const VALID_STATUSES: ItemStatus[] = ['in_collection', 'wishlist', 'duplicate_trade'];

/**
 * Codifica um `CollectionTemplate` em uma string compacta UTF-8 Base64 segura para Hermes/WhatsApp.
 */
export function encodeTemplateShareCode(template: CollectionTemplate): string {
  const payload = {
    v: 1,
    kind: 'template',
    template: {
      ...template,
      isNativePreset: false,
    },
  };
  const bytes = utf8ToBytes(JSON.stringify(payload));
  return `${TEMPLATE_SHARE_PREFIX}${uint8ArrayToBase64(bytes)}`;
}

/**
 * Decodifica e valida um código `KATALOGO-TPL-v1:...`, atribuindo um novo ID único de template customizado.
 */
export function decodeTemplateShareCode(rawCode: string): CollectionTemplate {
  const trimmed = String(rawCode || '').trim();
  if (!trimmed.startsWith(TEMPLATE_SHARE_PREFIX)) {
    throw new Error(`Código inválido. Deve começar com "${TEMPLATE_SHARE_PREFIX}".`);
  }
  const b64 = trimmed.slice(TEMPLATE_SHARE_PREFIX.length).replace(/\s+/g, '');
  let parsed: any;
  try {
    parsed = JSON.parse(bytesToUtf8(base64ToUint8Array(b64)));
  } catch {
    throw new Error('Código de template corrompido ou truncado.');
  }

  const tpl = parsed?.template;
  if (
    parsed?.kind !== 'template' ||
    !tpl ||
    typeof tpl.name !== 'string' ||
    !Array.isArray(tpl.fields) ||
    tpl.fields.length === 0
  ) {
    throw new Error('Estrutura de template inválida no código compartilhado.');
  }

  return {
    ...tpl,
    id: `tpl_shared_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: tpl.name.trim(),
    shortLabel: typeof tpl.shortLabel === 'string' && tpl.shortLabel.trim()
      ? tpl.shortLabel.trim()
      : tpl.name.trim().slice(0, 18),
    icon: typeof tpl.icon === 'string' && tpl.icon.trim() ? tpl.icon : 'layers-outline',
    accentColor:
      typeof tpl.accentColor === 'string' && tpl.accentColor.trim()
        ? tpl.accentColor
        : '#10B981',
    isNativePreset: false,
    quickFacetKeys: Array.isArray(tpl.quickFacetKeys) ? tpl.quickFacetKeys : [],
    titleFieldKeys: Array.isArray(tpl.titleFieldKeys)
      ? tpl.titleFieldKeys
      : [tpl.fields[0]?.key].filter(Boolean),
    subtitleFieldKeys: Array.isArray(tpl.subtitleFieldKeys) ? tpl.subtitleFieldKeys : [],
    duplicateKeyWeights:
      tpl.duplicateKeyWeights && typeof tpl.duplicateKeyWeights === 'object'
        ? tpl.duplicateKeyWeights
        : {},
    aiSystemPromptInstructions:
      typeof tpl.aiSystemPromptInstructions === 'string'
        ? tpl.aiSystemPromptInstructions
        : '',
  };
}

/**
 * Codifica metadados de um `CatalogItem` (sem fotos pesadas) em código compartilhável `KATALOGO-ITEM-v1:`.
 */
export function encodeItemShareCode(item: CatalogItem): string {
  const payload = {
    v: 1,
    kind: 'item',
    item: {
      templateId: item.templateId,
      displayTitle: item.displayTitle,
      status: item.status,
      codigoBarras: item.codigoBarras,
      tags: item.tags || [],
      customFields: item.customFields || {},
    },
  };
  const bytes = utf8ToBytes(JSON.stringify(payload));
  return `${ITEM_SHARE_PREFIX}${uint8ArrayToBase64(bytes)}`;
}

/**
 * Decodifica um código `KATALOGO-ITEM-v1:...` em rascunho pronto para inserção em uma coleção.
 */
export function decodeItemShareCode(rawCode: string): Pick<
  CatalogItem,
  'templateId' | 'displayTitle' | 'status' | 'codigoBarras' | 'tags' | 'customFields'
> {
  const trimmed = String(rawCode || '').trim();
  if (!trimmed.startsWith(ITEM_SHARE_PREFIX)) {
    throw new Error(`Código inválido. Deve começar com "${ITEM_SHARE_PREFIX}".`);
  }
  const b64 = trimmed.slice(ITEM_SHARE_PREFIX.length).replace(/\s+/g, '');
  let parsed: any;
  try {
    parsed = JSON.parse(bytesToUtf8(base64ToUint8Array(b64)));
  } catch {
    throw new Error('Código de item corrompido ou truncado.');
  }

  const it = parsed?.item;
  if (
    parsed?.kind !== 'item' ||
    !it ||
    typeof it.displayTitle !== 'string' ||
    !it.customFields ||
    typeof it.customFields !== 'object'
  ) {
    throw new Error('Estrutura de item inválida no código compartilhado.');
  }

  const status: ItemStatus = VALID_STATUSES.includes(it.status) ? it.status : 'in_collection';
  return {
    templateId: typeof it.templateId === 'string' ? it.templateId : 'preset_beverage_cans',
    displayTitle: it.displayTitle.trim(),
    status,
    codigoBarras: typeof it.codigoBarras === 'string' ? it.codigoBarras : undefined,
    tags: Array.isArray(it.tags) ? it.tags.map(String) : [],
    customFields: it.customFields,
  };
}
