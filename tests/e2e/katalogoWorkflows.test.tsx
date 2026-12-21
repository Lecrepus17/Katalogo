import { resetAllTestMocks } from '../setup';
import React from 'react';
import test, { afterEach, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import CollectionsAndStatsScreen from '../../src/app/(tabs)/collections';
import SettingsScreen from '../../src/app/(tabs)/settings';
import { BEVERAGE_CAN_TEMPLATE } from '../../src/data/presets/collectionPresets';
import { encodeTemplateShareCode } from '../../src/utils/compactSharing';
import { cleanup, renderWithProviders } from '../frontendTestUtils';

describe('E2E — Fluxos Integrados do Katalogo (OrdoCompanion Parity)', () => {
  beforeEach(() => {
    resetAllTestMocks();
  });

  afterEach(async () => {
    await cleanup();
  });

  test('fluxo completo: importar template por codigo na aba Colecoes e abrir novos controles em Ajustes', async () => {
    const sharedCode = encodeTemplateShareCode({
      ...BEVERAGE_CAN_TEMPLATE,
      name: 'Latinhas Importadas E2E',
    });

    const cols = await renderWithProviders(<CollectionsAndStatsScreen />, { platform: 'android' });
    await cols.fireChangeText(cols.getByTestId('import-template-code-input'), sharedCode);
    await cols.firePress(cols.getByTestId('import-template-code-btn'));
    assert.ok(cols.getByText('Latinhas Importadas E2E'));
    assert.ok(cols.getByTestId('collections-export-pdf-btn'));
    assert.ok(cols.getByTestId('collections-share-template-code-btn'));
    await cleanup();

    const settings = await renderWithProviders(<SettingsScreen />, { platform: 'android' });
    assert.ok(settings.getByTestId('settings-export-pdf-btn'));
    assert.ok(settings.getByTestId('settings-open-manual-btn'));
    assert.ok(settings.getByTestId('settings-open-support-btn'));
    assert.ok(settings.getByTestId('settings-open-onboarding-btn'));
    assert.ok(settings.getByTestId('settings-open-privacy-btn'));
    assert.ok(settings.getByTestId('settings-open-terms-btn'));
  });
});
