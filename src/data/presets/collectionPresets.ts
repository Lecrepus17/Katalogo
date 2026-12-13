import {
  CollectionPresetId,
  CollectionTemplate,
  TemplateFieldDefinition,
} from '../../types/collection';

/**
 * Preset #1 (Prioritário): Coleção de Latinhas & Bebidas.
 */
export const BEVERAGE_CAN_TEMPLATE: CollectionTemplate = {
  id: 'preset_beverage_cans',
  presetId: 'preset_beverage_cans',
  name: 'Latinhas & Bebidas',
  shortLabel: 'Latinhas',
  description:
    'Catálogo especializado para energéticos, refrigerantes, cervejas, chás e edições limitadas ou importadas.',
  icon: 'beer-outline',
  accentColor: '#10B981',
  titleFieldKeys: ['marca', 'linha', 'sabor'],
  subtitleFieldKeys: ['volumeMl', 'edicaoOuAno', 'paisOrigem'],
  quickFacetKeys: ['marca', 'sabor', 'volumeMl'],
  isNativePreset: true,
  fields: [
    {
      key: 'marca',
      label: 'Marca',
      type: 'text',
      required: true,
      isFacet: true,
      placeholder: 'Ex: Monster Energy, Coca-Cola, Red Bull',
      aiHint:
        'Nome canônico da marca principal no rótulo (ex: "Monster Energy", "Coca-Cola", "Red Bull", "Guaraná Antarctica").',
    },
    {
      key: 'linha',
      label: 'Linha / Série',
      type: 'text',
      isFacet: false,
      placeholder: 'Ex: Ultra, Zero Açúcar, Juice, Reserve',
      aiHint:
        'Sublinha ou família do produto impressa na lata (ex: "Ultra", "Juice", "Zero Açúcar", "Creations", "Summer Edition").',
    },
    {
      key: 'sabor',
      label: 'Sabor / Variante',
      type: 'text',
      required: true,
      isFacet: true,
      placeholder: 'Ex: Melancia, Original, Manga Loco',
      aiHint:
        'Sabor específico ou variante da bebida (ex: "Paradise", "Manga Loco", "Original", "Cereja").',
    },
    {
      key: 'volumeMl',
      label: 'Volume (mL)',
      type: 'number',
      unit: 'mL',
      isFacet: true,
      placeholder: 'Ex: 269, 310, 350, 473, 500',
      aiHint:
        'Volume líquido convertido para número inteiro em mililitros (ex: 269, 310, 350, 355, 473, 500).',
    },
    {
      key: 'edicaoOuAno',
      label: 'Edição / Ano',
      type: 'text',
      placeholder: 'Ex: Edição Limitada Copa 2022, Importada Japão',
      aiHint:
        'Selo especial, collab, edição sazonal ou ano comemorativo visível na lata (se houver).',
    },
    {
      key: 'paisOrigem',
      label: 'País de Origem',
      type: 'text',
      placeholder: 'Ex: Brasil, EUA, Japão, Polônia',
      aiHint:
        'País de origem ou fabricação inferido pelo idioma do rótulo, tabela nutricional ou selo.',
    },
    {
      key: 'coresPredominantes',
      label: 'Cores Predominantes',
      type: 'multiselect',
      placeholder: 'Ex: Preto, Verde Neon, Dourado',
      aiHint: 'Lista de 1 a 3 cores dominantes da arte da lata em português.',
    },
    {
      key: 'acabamentoLata',
      label: 'Acabamento',
      type: 'select',
      options: ['Fosca / Texturizada', 'Brilhante', 'Metálica', 'Sleek / Slim'],
      aiHint: 'Tipo de acabamento visual da superfície da lata.',
    },
    {
      key: 'anoLancamento',
      label: 'Ano do Rótulo',
      type: 'number',
      placeholder: 'Ex: 2024',
      aiHint: 'Ano impresso no rótulo ou copyright da embalagem, se legível.',
    },
  ],
  duplicateKeyWeights: [
    { fieldKey: 'marca', weight: 0.3, matchMode: 'exact_normalized' },
    { fieldKey: 'linha', weight: 0.18, matchMode: 'token_similarity' },
    { fieldKey: 'sabor', weight: 0.28, matchMode: 'token_similarity' },
    { fieldKey: 'volumeMl', weight: 0.14, matchMode: 'numeric_exact' },
    { fieldKey: 'edicaoOuAno', weight: 0.1, matchMode: 'token_similarity' },
  ],
  aiSystemPromptInstructions:
    'Especialista em catalogação de latinhas de bebidas colecionáveis. Diferencie cuidadosamente marca, linha/família (ex: Ultra vs Juice) e sabor. Converta fl oz para mL (12 fl oz = 355, 16 fl oz = 473). Se houver texto em japonês/coreano/alemão, indique provável origem em paisOrigem.',
};

/**
 * Preset #2: Miniaturas & Diecast (Hot Wheels, Matchbox, Tomica, etc.)
 */
export const DIECAST_MINIATURE_TEMPLATE: CollectionTemplate = {
  id: 'preset_diecast',
  presetId: 'preset_diecast',
  name: 'Miniaturas / Diecast',
  shortLabel: 'Miniaturas',
  description:
    'Para carrinhos, aviões e miniaturas colecionáveis em escala (Hot Wheels, Tomica, Majorette, MiniGT).',
  icon: 'car-sport-outline',
  accentColor: '#3B82F6',
  titleFieldKeys: ['fabricante', 'modelo'],
  subtitleFieldKeys: ['escala', 'serieOuLote', 'anoLancamento'],
  quickFacetKeys: ['fabricante', 'escala', 'corPrincipal'],
  isNativePreset: true,
  fields: [
    {
      key: 'fabricante',
      label: 'Fabricante',
      type: 'text',
      required: true,
      isFacet: true,
      placeholder: 'Ex: Hot Wheels, Tomica, Mini GT',
      aiHint: 'Marca fabricante da miniatura (não o fabricante real do carro).',
    },
    {
      key: 'modelo',
      label: 'Modelo',
      type: 'text',
      required: true,
      isFacet: false,
      placeholder: 'Ex: Nissan Skyline GT-R R34',
      aiHint: 'Nome completo do veículo ou modelo representado.',
    },
    {
      key: 'escala',
      label: 'Escala',
      type: 'text',
      isFacet: true,
      placeholder: 'Ex: 1:64, 1:43, 1:18',
      aiHint: 'Escala da miniatura (ex: "1:64").',
    },
    {
      key: 'serieOuLote',
      label: 'Série / Lote',
      type: 'text',
      placeholder: 'Ex: Mainline, Car Culture, Treasure Hunt',
      aiHint: 'Série ou subcoleção impressa no blister/base.',
    },
    {
      key: 'corPrincipal',
      label: 'Cor Principal',
      type: 'text',
      isFacet: true,
      placeholder: 'Ex: Azul Metálico',
      aiHint: 'Cor predominante da carroceria.',
    },
    {
      key: 'anoLancamento',
      label: 'Ano',
      type: 'number',
      placeholder: 'Ex: 2023',
      aiHint: 'Ano da edição/blister.',
    },
    {
      key: 'lacradoBlister',
      label: 'Lacrado no Blister',
      type: 'boolean',
      aiHint: 'true se a miniatura ainda estiver lacrada na embalagem original.',
    },
  ],
  duplicateKeyWeights: [
    { fieldKey: 'fabricante', weight: 0.25, matchMode: 'exact_normalized' },
    { fieldKey: 'modelo', weight: 0.4, matchMode: 'token_similarity' },
    { fieldKey: 'escala', weight: 0.15, matchMode: 'exact_normalized' },
    { fieldKey: 'corPrincipal', weight: 0.1, matchMode: 'token_similarity' },
    { fieldKey: 'anoLancamento', weight: 0.1, matchMode: 'numeric_exact' },
  ],
  aiSystemPromptInstructions:
    'Especialista em miniaturas diecast. Extraia fabricante da miniatura no campo fabricante e o carro no campo modelo.',
};

/**
 * Preset #3: Moedas & Cédulas (Numismática)
 */
export const NUMISMATICS_TEMPLATE: CollectionTemplate = {
  id: 'preset_coins_banknotes',
  presetId: 'preset_coins_banknotes',
  name: 'Moedas & Cédulas',
  shortLabel: 'Numismática',
  description:
    'Organize moedas comemorativas, cédulas antigas e exemplares estrangeiros por país, valor facial e ano.',
  icon: 'cash-outline',
  accentColor: '#F59E0B',
  titleFieldKeys: ['paisEmissor', 'valorFacial', 'moedaNome'],
  subtitleFieldKeys: ['anoCunhagem', 'tipo', 'material'],
  quickFacetKeys: ['tipo', 'paisEmissor', 'anoCunhagem'],
  isNativePreset: true,
  fields: [
    {
      key: 'tipo',
      label: 'Tipo',
      type: 'select',
      required: true,
      isFacet: true,
      options: ['Moeda', 'Cédula', 'Ficha / Medalha'],
      aiHint: 'Classifique como "Moeda", "Cédula" ou "Ficha / Medalha".',
    },
    {
      key: 'paisEmissor',
      label: 'País Emissor',
      type: 'text',
      required: true,
      isFacet: true,
      placeholder: 'Ex: Brasil, Japão, Alemanha',
      aiHint: 'País ou autoridade emissora visível na peça.',
    },
    {
      key: 'valorFacial',
      label: 'Valor Facial',
      type: 'text',
      required: true,
      placeholder: 'Ex: 1, 50, 1000',
      aiHint: 'Número ou valor nominal estampado.',
    },
    {
      key: 'moedaNome',
      label: 'Unidade Monetária',
      type: 'text',
      placeholder: 'Ex: Real, Cruzeiro, Yen, Euro',
      aiHint: 'Nome da moeda (Real, Dollar, Yen, Marco, etc.).',
    },
    {
      key: 'anoCunhagem',
      label: 'Ano',
      type: 'number',
      isFacet: true,
      placeholder: 'Ex: 1994, 2016',
      aiHint: 'Ano de cunhagem ou emissão.',
    },
    {
      key: 'material',
      label: 'Material',
      type: 'text',
      placeholder: 'Ex: Cuproníquel, Polímero, Papel',
      aiHint: 'Material aparente da moeda ou cédula.',
    },
    {
      key: 'comemorativa',
      label: 'Edição Comemorativa',
      type: 'boolean',
      aiHint: 'true se for série comemorativa (ex: Olimpíadas, Banco Central).',
    },
  ],
  duplicateKeyWeights: [
    { fieldKey: 'tipo', weight: 0.15, matchMode: 'exact_normalized' },
    { fieldKey: 'paisEmissor', weight: 0.25, matchMode: 'exact_normalized' },
    { fieldKey: 'valorFacial', weight: 0.25, matchMode: 'exact_normalized' },
    { fieldKey: 'moedaNome', weight: 0.15, matchMode: 'token_similarity' },
    { fieldKey: 'anoCunhagem', weight: 0.2, matchMode: 'numeric_exact' },
  ],
  aiSystemPromptInstructions:
    'Especialista em numismática. Identifique país emissor, valor nominal, unidade monetária e ano de emissão.',
};

/**
 * Preset #4: Livros / Mangás / HQs
 */
export const BOOKS_MANGA_COMICS_TEMPLATE: CollectionTemplate = {
  id: 'preset_books_manga',
  presetId: 'preset_books_manga',
  name: 'Livros / Mangás / HQs',
  shortLabel: 'Livros & HQs',
  description:
    'Controle de volumes, edições, editoras e ISBNs para não comprar edição repetida na livraria.',
  icon: 'book-outline',
  accentColor: '#8B5CF6',
  titleFieldKeys: ['tituloObra', 'volumeOuEdicao'],
  subtitleFieldKeys: ['editora', 'autor', 'idioma'],
  quickFacetKeys: ['editora', 'autor', 'idioma'],
  isNativePreset: true,
  fields: [
    {
      key: 'tituloObra',
      label: 'Título / Série',
      type: 'text',
      required: true,
      placeholder: 'Ex: Berserk, Duna, Akira',
      aiHint: 'Título principal da obra ou série.',
    },
    {
      key: 'volumeOuEdicao',
      label: 'Volume / Edição',
      type: 'text',
      placeholder: 'Ex: Vol. 12, Edição Definitiva',
      aiHint: 'Número do volume ou tipo de edição visível na capa/lombada.',
    },
    {
      key: 'autor',
      label: 'Autor / Mangaká',
      type: 'text',
      isFacet: true,
      placeholder: 'Ex: Kentaro Miura',
      aiHint: 'Nome do autor ou roteirista.',
    },
    {
      key: 'editora',
      label: 'Editora',
      type: 'text',
      isFacet: true,
      placeholder: 'Ex: Panini, JBC, Aleph',
      aiHint: 'Nome da editora na capa ou lombada.',
    },
    {
      key: 'idioma',
      label: 'Idioma',
      type: 'text',
      isFacet: true,
      placeholder: 'Ex: Português, Inglês, Japonês',
      aiHint: 'Idioma da edição.',
    },
    {
      key: 'isbn',
      label: 'ISBN',
      type: 'text',
      placeholder: 'Ex: 9788542612345',
      aiHint: 'Código ISBN se visível.',
    },
  ],
  duplicateKeyWeights: [
    { fieldKey: 'tituloObra', weight: 0.45, matchMode: 'token_similarity' },
    { fieldKey: 'volumeOuEdicao', weight: 0.3, matchMode: 'exact_normalized' },
    { fieldKey: 'editora', weight: 0.15, matchMode: 'exact_normalized' },
    { fieldKey: 'idioma', weight: 0.1, matchMode: 'exact_normalized' },
  ],
  aiSystemPromptInstructions:
    'Especialista em livros, mangás e quadrinhos. Separe claramente título da série, número do volume e editora.',
};

/**
 * Preset #5: Coleção Livre Customizada
 */
export const CUSTOM_FREE_TEMPLATE: CollectionTemplate = {
  id: 'preset_custom_free',
  presetId: 'preset_custom_free',
  name: 'Coleção Livre Customizada',
  shortLabel: 'Customizada',
  description:
    'Estrutura flexível para qualquer hobby (action figures, vinis, cartas, canecas, pins) com campos personalizáveis.',
  icon: 'sparkles-outline',
  accentColor: '#EC4899',
  titleFieldKeys: ['nomeItem', 'subtitulo'],
  subtitleFieldKeys: ['categoria', 'fabricanteOuOrigem', 'anoOuEdicao'],
  quickFacetKeys: ['categoria', 'fabricanteOuOrigem', 'anoOuEdicao'],
  isNativePreset: true,
  fields: [
    {
      key: 'nomeItem',
      label: 'Nome do Item',
      type: 'text',
      required: true,
      placeholder: 'Ex: Disco Dark Side of the Moon',
      aiHint: 'Nome principal que identifica o item na foto.',
    },
    {
      key: 'categoria',
      label: 'Categoria / Subtipo',
      type: 'text',
      isFacet: true,
      placeholder: 'Ex: LP Vinil, Action Figure, Pin',
      aiHint: 'Categoria ou tipo do objeto.',
    },
    {
      key: 'fabricanteOuOrigem',
      label: 'Marca / Fabricante',
      type: 'text',
      isFacet: true,
      placeholder: 'Ex: Bandai, Apple Records',
      aiHint: 'Marca, estúdio ou fabricante visível.',
    },
    {
      key: 'subtitulo',
      label: 'Variante / Detalhe',
      type: 'text',
      placeholder: 'Ex: Edição Japonesa Obi',
      aiHint: 'Variação, cor ou edição específica.',
    },
    {
      key: 'anoOuEdicao',
      label: 'Ano / Edição',
      type: 'text',
      isFacet: true,
      placeholder: 'Ex: 1973 / Remaster',
      aiHint: 'Ano ou tiragem.',
    },
  ],
  duplicateKeyWeights: [
    { fieldKey: 'nomeItem', weight: 0.45, matchMode: 'token_similarity' },
    { fieldKey: 'fabricanteOuOrigem', weight: 0.25, matchMode: 'exact_normalized' },
    { fieldKey: 'subtitulo', weight: 0.15, matchMode: 'token_similarity' },
    { fieldKey: 'anoOuEdicao', weight: 0.15, matchMode: 'exact_normalized' },
  ],
  aiSystemPromptInstructions:
    'Identifique o objeto colecionável da foto e extraia nome, categoria, marca/fabricante, variante e ano/edição.',
};

export const NATIVE_COLLECTION_PRESETS: CollectionTemplate[] = [
  BEVERAGE_CAN_TEMPLATE,
  DIECAST_MINIATURE_TEMPLATE,
  NUMISMATICS_TEMPLATE,
  BOOKS_MANGA_COMICS_TEMPLATE,
  CUSTOM_FREE_TEMPLATE,
];

export const NATIVE_PRESET_MAP: Record<CollectionPresetId, CollectionTemplate> = {
  preset_beverage_cans: BEVERAGE_CAN_TEMPLATE,
  preset_diecast: DIECAST_MINIATURE_TEMPLATE,
  preset_coins_banknotes: NUMISMATICS_TEMPLATE,
  preset_books_manga: BOOKS_MANGA_COMICS_TEMPLATE,
  preset_custom_free: CUSTOM_FREE_TEMPLATE,
};

export function resolveTemplateById(
  templateId: string,
  customTemplates: CollectionTemplate[] = []
): CollectionTemplate {
  const custom = customTemplates.find((t) => t.id === templateId);
  if (custom) return custom;
  const native = NATIVE_COLLECTION_PRESETS.find((t) => t.id === templateId);
  return native || BEVERAGE_CAN_TEMPLATE;
}

/**
 * Cria um template customizado derivando de um preset base e incorporando campos adicionais.
 */
export function createCustomTemplateFromFields(params: {
  id: string;
  name: string;
  description?: string;
  basePresetId?: CollectionPresetId;
  extraFields?: TemplateFieldDefinition[];
  accentColor?: string;
}): CollectionTemplate {
  const base =
    NATIVE_PRESET_MAP[params.basePresetId || 'preset_custom_free'] ||
    CUSTOM_FREE_TEMPLATE;

  const existingKeys = new Set(base.fields.map((f) => f.key));
  const sanitizedExtras = (params.extraFields || []).filter(
    (f) => f.key && !existingKeys.has(f.key)
  );
  const mergedFields = [...base.fields, ...sanitizedExtras];
  const facetKeys = mergedFields
    .filter((f) => f.isFacet)
    .map((f) => f.key)
    .slice(0, 4);

  return {
    ...base,
    id: params.id,
    name: params.name.trim() || base.name,
    shortLabel: params.name.trim().slice(0, 18) || base.shortLabel,
    description: params.description?.trim() || base.description,
    accentColor: params.accentColor || base.accentColor,
    fields: mergedFields,
    quickFacetKeys: facetKeys.length > 0 ? facetKeys : base.quickFacetKeys,
    isNativePreset: false,
  };
}
