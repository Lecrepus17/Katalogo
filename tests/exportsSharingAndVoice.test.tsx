import { mockPrintCalls, mockShareCalls, resetAllTestMocks } from './setup';
import React from 'react';
import test, { afterEach, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import CheckAndAddScreen from '../src/app/(tabs)/check-add';
import { CardShareStudioModal } from '../src/components/CardShareStudioModal';
import { CatalogPdfExportModal } from '../src/components/CatalogPdfExportModal';
import { BEVERAGE_CAN_TEMPLATE } from '../src/data/presets/collectionPresets';
import {
  renderItemCardSvg,
  resolveCardDimensions,
} from '../src/services/cardImage/svgCardRenderer';
import {
  normalizeVoiceSearchTranscript,
  startVoiceSearch,
} from '../src/services/voice/VoiceSearchService';
import { CatalogItem, Collection } from '../src/types/collection';
import {
  buildCatalogPrintHtml,
  escapeHtml,
  exportCatalogPdf,
} from '../src/utils/catalogPdfPrinter';
import { copyToClipboard } from '../src/utils/clipboard';
import {
  decodeItemShareCode,
  decodeTemplateShareCode,
  encodeItemShareCode,
  encodeTemplateShareCode,
} from '../src/utils/compactSharing';
import { cleanup, renderWithProviders } from './frontendTestUtils';

const sampleCollection: Collection = {
  id: 'col_1',
  name: 'Latinhas <Teste>',
  templateId: BEVERAGE_CAN_TEMPLATE.id,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
};

const sampleItem: CatalogItem = {
  id: 'item_1',
  collectionId: 'col_1',
  templateId: BEVERAGE_CAN_TEMPLATE.id,
  displayTitle: 'Monster Ultra Rosa',
  status: 'wishlist',
  codigoBarras: '070847811169',
  tags: ['ultra'],
  customFields: { marca: 'Monster Energy', sabor: 'Ultra Rosa', volumeMl: 473 },
  acquisition: { precoPago: 12.5, localCompra: 'Mercado X', notaPessoal: 5 },
  media: [],
  searchTokens: ['monster', 'ultra', 'rosa', '473'],
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
};

describe('Exportacao PDF, Estudio de Cards, Codigos Compactos e Busca por Voz', () => {
  beforeEach(() => {
    resetAllTestMocks();
  });

  afterEach(async () => {
    await cleanup();
  });

  test('catalogPdfPrinter sanitiza HTML, renderiza checklist wishlist e exporta PDF nativo', async () => {
    assert.equal(escapeHtml('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');

    const html = buildCatalogPrintHtml({
      collection: sampleCollection,
      template: BEVERAGE_CAN_TEMPLATE,
      items: [sampleItem],
      filterStatus: 'wishlist',
      includePhotos: false,
      includeAcquisitionDetails: false,
    });

    assert.ok(html.includes('Latinhas &lt;Teste&gt;'));
    assert.ok(html.includes('Checklist Wishlist'));
    assert.ok(html.includes('☐'));
    assert.ok(!html.includes('12,50'));

    const res = await exportCatalogPdf({
      collection: sampleCollection,
      template: BEVERAGE_CAN_TEMPLATE,
      items: [sampleItem],
      filterStatus: 'wishlist',
    });
    // Em setup padrão EXPO_OS = web; força android via renderWithProviders? Aqui testamos via Platform mock:
    const RN = require('react-native-web');
    const prevOs = RN.Platform.OS;
    RN.Platform.OS = 'android';
    try {
      const nativeRes = await exportCatalogPdf({
        collection: sampleCollection,
        template: BEVERAGE_CAN_TEMPLATE,
        items: [sampleItem],
      });
      assert.equal(nativeRes.ok, true);
      assert.equal(mockPrintCalls.length, 1);
      assert.equal(mockShareCalls[0]?.options?.mimeType, 'application/pdf');
    } finally {
      RN.Platform.OS = prevOs;
    }
    assert.equal(res.ok, true);
  });

  test('svgCardRenderer suporta 1:1, 4:5 e 9:16 e respeita privacidade', () => {
    assert.deepEqual(resolveCardDimensions('1:1'), { width: 1080, height: 1080 });
    assert.deepEqual(resolveCardDimensions('4:5'), { width: 1080, height: 1350 });
    assert.deepEqual(resolveCardDimensions('9:16'), { width: 1080, height: 1920 });

    const privateSvg = renderItemCardSvg({
      item: sampleItem,
      collection: sampleCollection,
      template: BEVERAGE_CAN_TEMPLATE,
      aspectRatio: '9:16',
      stylePreset: 'vibrant',
      palette: {
        background: '#000',
        surface: '#111',
        border: '#222',
        text: '#fff',
        muted: '#aaa',
        accent: '#0f0',
      },
      hidePrivateFields: true,
    });
    assert.ok(privateSvg.includes('height="1920"'));
    assert.ok(!privateSvg.includes('12,50'));

    const publicSvg = renderItemCardSvg({
      item: sampleItem,
      collection: sampleCollection,
      template: BEVERAGE_CAN_TEMPLATE,
      aspectRatio: '1:1',
      stylePreset: 'light',
      palette: {
        background: '#000',
        surface: '#111',
        border: '#222',
        text: '#fff',
        muted: '#aaa',
        accent: '#0f0',
      },
      hidePrivateFields: false,
    });
    assert.ok(publicSvg.includes('12,50'));
  });

  test('compactSharing faz roundtrip UTF-8 de templates e itens e rejeita codigos invalidos', async () => {
    const tplCode = encodeTemplateShareCode({
      ...BEVERAGE_CAN_TEMPLATE,
      name: 'Latinhas Edição Especial',
    });
    assert.ok(tplCode.startsWith('KATALOGO-TPL-v1:'));
    const decodedTpl = decodeTemplateShareCode(tplCode);
    assert.equal(decodedTpl.name, 'Latinhas Edição Especial');
    assert.equal(decodedTpl.isNativePreset, false);
    assert.ok(decodedTpl.id.startsWith('tpl_shared_'));

    const itemCode = encodeItemShareCode(sampleItem);
    assert.ok(itemCode.startsWith('KATALOGO-ITEM-v1:'));
    const decodedItem = decodeItemShareCode(itemCode);
    assert.equal(decodedItem.displayTitle, 'Monster Ultra Rosa');
    assert.equal(decodedItem.codigoBarras, '070847811169');

    assert.throws(() => decodeTemplateShareCode('INVALIDO:abc'));
    assert.throws(() => decodeItemShareCode('KATALOGO-ITEM-v1:!!!'));

    const RN = require('react-native-web');
    const prevOs = RN.Platform.OS;
    RN.Platform.OS = 'android';
    try {
      const copied = await copyToClipboard(itemCode, 'Monster Ultra Rosa');
      assert.equal(copied, true);
    } finally {
      RN.Platform.OS = prevOs;
    }
  });

  test('VoiceSearchService normaliza numeros falados e funciona no Android mockado', async () => {
    assert.equal(
      normalizeVoiceSearchTranscript('Monster Ultra Rosa quatrocentos e setenta e três mililitros.'),
      'Monster Ultra Rosa 473 ml'
    );

    const RN = require('react-native-web');
    const prevOs = RN.Platform.OS;
    RN.Platform.OS = 'android';
    try {
      let heard = '';
      await startVoiceSearch({
        onResult: (txt) => {
          heard = txt;
        },
      });
      assert.equal(heard, 'Monster Ultra Rosa 473 ml');
    } finally {
      RN.Platform.OS = prevOs;
    }
  });

  test('renderiza CatalogPdfExportModal, CardShareStudioModal e botao de voz no Modo Mercado', async () => {
    const pdf = await renderWithProviders(
      <CatalogPdfExportModal
        visible
        onClose={() => {}}
        collection={sampleCollection}
        template={BEVERAGE_CAN_TEMPLATE}
        items={[sampleItem]}
      />,
      { platform: 'android' }
    );
    assert.ok(pdf.getByTestId('catalog-pdf-modal'));
    await pdf.firePress(pdf.getByTestId('pdf-filter-wishlist'));
    await cleanup();

    const studio = await renderWithProviders(
      <CardShareStudioModal
        visible
        onClose={() => {}}
        item={sampleItem}
        collection={sampleCollection}
        template={BEVERAGE_CAN_TEMPLATE}
      />,
      { platform: 'web' }
    );
    assert.ok(studio.getByTestId('studio-ratio-1:1'));
    await studio.firePress(studio.getByTestId('studio-style-vibrant'));
    await cleanup();

    const market = await renderWithProviders(<CheckAndAddScreen />, { platform: 'android' });
    assert.ok(market.getByTestId('market-voice-search-btn'));
  });
});
