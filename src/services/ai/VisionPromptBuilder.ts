import { CatalogItem, CollectionTemplate } from '../../types/collection';

export interface VisionPromptContext {
  template: CollectionTemplate;
  existingItems?: CatalogItem[];
  fileNameHint?: string;
}

function isDescriptiveFilename(rawName?: string): boolean {
  if (!rawName || typeof rawName !== 'string') return false;
  const withoutExt = rawName.replace(/\.[a-z0-9]{2,5}$/i, '').trim();
  if (!withoutExt) return false;
  const normalized = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  if (!normalized) return false;
  const exactGeneric = new Set([
    'camera',
    'galeria',
    'gallery',
    'photo',
    'foto',
    'image',
    'imagem',
    'lote',
    'capture',
    'captura',
    'screenshot',
    'untitled',
    'temp',
    'tmp',
    'file',
    'arquivo',
    'download',
  ]);
  if (exactGeneric.has(normalized)) return false;
  if (/^[0-9a-f]{8} [0-9a-f]{4} [0-9a-f]{4} [0-9a-f]{4} [0-9a-f]{12}$/.test(normalized)) {
    return false;
  }
  if (/^[\d\s]+$/.test(normalized)) return false;
  if (
    /^(?:img|pxl|dcim|dsc|vid|mvimg|lote|foto|photo|image|imagem|screenshot|capture|whatsapp image|received|wa)(?:\s+(?:wa|\d+))*$/.test(
      normalized
    )
  ) {
    return false;
  }
  if (/^(?:img|dsc|pxl)\s+[a-z0-9]{1,3}\d+$/.test(normalized)) return false;
  return true;
}

/**
 * Constrói o prompt multimodal JSON estrito guiado pelo CollectionTemplate ativo
 * e pelo vocabulário de marcas/linhas já existente na coleção para manter consistência em +170 itens.
 */
export function buildVisionCatalogPrompt(context: VisionPromptContext): {
  systemInstruction: string;
  userPrompt: string;
} {
  const { template, existingItems = [], fileNameHint } = context;

  const schemaLines = template.fields.map((field) => {
    const typeLabel =
      field.type === 'number'
        ? 'number | null'
        : field.type === 'boolean'
        ? 'boolean | null'
        : field.type === 'multiselect'
        ? 'string[]'
        : 'string | null';
    const optionsHint = field.options?.length
      ? ` Opções válidas: [${field.options.join(', ')}].`
      : '';
    return `  - "${field.key}" (${typeLabel}): ${field.aiHint || field.label}.${optionsHint}`;
  });

  // Coleta até 20 valores mais frequentes do campo primário (ex: marcas já usadas na coleção)
  const primaryKey = template.quickFacetKeys[0] || template.titleFieldKeys[0];
  const vocabCounts = new Map<string, number>();
  if (primaryKey) {
    for (const item of existingItems) {
      const val = item.customFields[primaryKey];
      if (typeof val === 'string' && val.trim()) {
        vocabCounts.set(val, (vocabCounts.get(val) || 0) + 1);
      }
    }
  }
  const topVocabulary = Array.from(vocabCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([label]) => label);

  const systemInstruction = [
    `Você é um catalogador especialista para o aplicativo Katalogo (Coleção: ${template.name}).`,
    template.aiSystemPromptInstructions,
    'Responda EXCLUSIVAMENTE com um objeto JSON válido (sem markdown, sem comentários e sem texto fora do JSON).',
    'Nunca invente códigos de barras ou dados ilegíveis: use null quando não tiver certeza e reduza confiancaIa.',
  ].join('\n');

  const jsonShapeHint = [
    '{',
    '  "customFields": {',
    ...template.fields.map((f) => {
      const ex =
        f.type === 'number'
          ? '473'
          : f.type === 'boolean'
          ? 'false'
          : f.type === 'multiselect'
          ? '["Preto", "Verde"]'
          : `"${f.placeholder || f.label}"`;
      return `    "${f.key}": ${ex},`;
    }),
    '  },',
    '  "codigoBarras": "string | null (apenas dígitos se legível)",',
    '  "tags": ["palavra-chave-1", "palavra-chave-2"],',
    '  "confiancaIa": 0.92,',
    '  "notes": "breve observação visual se edição especial ou importada"',
    '}',
  ].join('\n');

  const userLines = [
    'Analise a imagem enviada e extraia os metadados estruturados seguindo exatamente o schema abaixo:',
    ...schemaLines,
  ];

  if (topVocabulary.length > 0) {
    userLines.push(
      `Padronize o campo "${primaryKey}" usando preferencialmente um destes nomes já existentes na coleção quando aplicável: ${topVocabulary.join(', ')}.`
    );
  }

  if (fileNameHint && isDescriptiveFilename(fileNameHint)) {
    userLines.push(`Pista opcional do nome do arquivo original: "${fileNameHint}".`);
  }

  userLines.push('Formato JSON esperado:\n' + jsonShapeHint);

  return {
    systemInstruction,
    userPrompt: userLines.join('\n\n'),
  };
}
