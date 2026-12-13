import './setup';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BEVERAGE_CAN_TEMPLATE,
  NATIVE_COLLECTION_PRESETS,
  createCustomTemplateFromFields,
  resolveTemplateById,
} from '../src/data/presets/collectionPresets';
import {
  buildItemDisplayTitle,
  buildItemSearchTokens,
  normalizeBarcode,
  normalizeBrandName,
  normalizeCustomFieldsForTemplate,
  normalizeVolumeMl,
  stripAccentsAndNormalize,
} from '../src/utils/normalization';

test('contém os 5 presets nativos obrigatórios com Latinhas como Preset #1', () => {
  assert.equal(NATIVE_COLLECTION_PRESETS.length, 5);
  assert.equal(NATIVE_COLLECTION_PRESETS[0].presetId, 'preset_beverage_cans');
  const keys = BEVERAGE_CAN_TEMPLATE.fields.map((f) => f.key);
  for (const required of ['marca', 'linha', 'sabor', 'volumeMl', 'edicaoOuAno', 'paisOrigem']) {
    assert.ok(keys.includes(required), `Campo ausente em BEVERAGE_CAN_TEMPLATE: ${required}`);
  }
  assert.deepEqual(BEVERAGE_CAN_TEMPLATE.quickFacetKeys, ['marca', 'sabor', 'volumeMl']);
});

test('normaliza marcas de bebidas conhecidas e volumes em mL', () => {
  assert.equal(normalizeBrandName('monster'), 'Monster Energy');
  assert.equal(normalizeBrandName('MONSTER ENERGY DRINK'), 'Monster Energy');
  assert.equal(normalizeBrandName('coca cola'), 'Coca-Cola');
  assert.equal(normalizeBrandName('Coke'), 'Coca-Cola');
  assert.equal(normalizeBrandName('guarana antarctica'), 'Guaraná Antarctica');
  assert.equal(normalizeBrandName('redbull'), 'Red Bull');

  assert.equal(normalizeVolumeMl('473 ml'), 473);
  assert.equal(normalizeVolumeMl('0,473 L'), 473);
  assert.equal(normalizeVolumeMl('16 fl oz'), 473);
  assert.equal(normalizeVolumeMl('12 oz'), 355);
  assert.equal(normalizeVolumeMl(350), 350);

  assert.equal(normalizeBarcode('789-4900-01151-7'), '7894900011517');
  assert.equal(stripAccentsAndNormalize('Guaraná Açúcar Zero!'), 'guarana acucar zero');
});

test('normaliza customFields do template, gera displayTitle e searchTokens sem acento', () => {
  const normalized = normalizeCustomFieldsForTemplate(
    {
      marca: 'coca',
      linha: 'Creations',
      sabor: 'Limão Siciliano',
      volumeMl: '310 ml',
      coresPredominantes: 'Prata, Verde',
    },
    BEVERAGE_CAN_TEMPLATE
  );

  assert.equal(normalized.marca, 'Coca-Cola');
  assert.equal(normalized.volumeMl, 310);
  assert.deepEqual(normalized.coresPredominantes, ['Prata', 'Verde']);

  const title = buildItemDisplayTitle(normalized, BEVERAGE_CAN_TEMPLATE);
  assert.equal(title, 'Coca-Cola Creations Limão Siciliano (310mL)');

  const tokens = buildItemSearchTokens(
    {
      displayTitle: title,
      tags: ['importada'],
      customFields: normalized,
    },
    BEVERAGE_CAN_TEMPLATE
  );
  assert.ok(tokens.includes('limao'));
  assert.ok(tokens.includes('310ml'));
  assert.ok(tokens.includes('coca-cola'));
});

test('cria template customizado preservando campos base e adicionando facetas extras', () => {
  const custom = createCustomTemplateFromFields({
    id: 'tpl_vinil_1',
    name: 'Discos de Vinil',
    basePresetId: 'preset_custom_free',
    extraFields: [{ key: 'rotacaoRpm', label: 'Rotação RPM', type: 'number', isFacet: true }],
  });

  assert.equal(custom.isNativePreset, false);
  assert.ok(custom.fields.some((f) => f.key === 'rotacaoRpm'));
  assert.ok(custom.quickFacetKeys.includes('rotacaoRpm'));
  assert.equal(resolveTemplateById('tpl_vinil_1', [custom]).name, 'Discos de Vinil');
});
