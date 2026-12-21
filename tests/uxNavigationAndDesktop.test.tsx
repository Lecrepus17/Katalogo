import { resetAllTestMocks } from './setup';
import React from 'react';
import test, { afterEach, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import { AppManualModal } from '../src/components/AppManualModal';
import { LegalDocumentModal } from '../src/components/LegalDocumentModal';
import { OnboardingModal } from '../src/components/OnboardingModal';
import { QuickSearchModal } from '../src/components/QuickSearchModal';
import { computeHorizontalScrollMetrics } from '../src/utils/horizontalScrollMetrics';
import {
  hasCompletedOnboarding,
  markOnboardingCompleted,
  resetOnboardingStatus,
  shouldAutoShowOnboarding,
} from '../src/utils/onboarding';
import { searchGlobalQuickItems } from '../src/utils/quickSearch';
import { shouldCloseScreenOnPopState } from '../src/utils/webHistoryGuard';
import {
  clearWebEscapeHandlersForTest,
  isEscapeKey,
  isQuickSearchShortcut,
  registerWebEscapeHandler,
  triggerTopWebEscapeHandler,
} from '../src/utils/webKeyboardShortcuts';
import { cleanup, renderWithProviders } from './frontendTestUtils';

describe('UX Desktop, Onboarding, Busca Global, Manual e Atalhos', () => {
  beforeEach(() => {
    resetAllTestMocks();
    clearWebEscapeHandlersForTest();
  });

  afterEach(async () => {
    await cleanup();
  });

  test('atalhos Ctrl+K/Cmd+K, pilha LIFO Esc e webHistoryGuard', () => {
    assert.equal(isQuickSearchShortcut({ key: 'k', ctrlKey: true }), true);
    assert.equal(isQuickSearchShortcut({ key: 'K', metaKey: true }), true);
    assert.equal(isQuickSearchShortcut({ key: 'k', ctrlKey: true, altKey: true }), false);
    assert.equal(isEscapeKey({ key: 'Escape' }), true);

    const closed: string[] = [];
    const u1 = registerWebEscapeHandler(() => closed.push('bottom'));
    const u2 = registerWebEscapeHandler(() => closed.push('top'));
    assert.equal(triggerTopWebEscapeHandler(), true);
    assert.deepEqual(closed, ['top']);
    u2();
    assert.equal(triggerTopWebEscapeHandler(), true);
    assert.deepEqual(closed, ['top', 'bottom']);
    u1();
    assert.equal(triggerTopWebEscapeHandler(), false);

    assert.equal(shouldCloseScreenOnPopState({}, 'item', true), false);
    assert.equal(shouldCloseScreenOnPopState({ screen: 'item' }, 'item', false), false);
    assert.equal(shouldCloseScreenOnPopState({}, 'item', false), true);
  });

  test('horizontalScrollMetrics calcula overflow e thumb corretamente', () => {
    const noOverflow = computeHorizontalScrollMetrics(400, 320, 0);
    assert.equal(noOverflow.canScroll, false);

    const mid = computeHorizontalScrollMetrics(200, 600, 200);
    assert.equal(mid.canScroll, true);
    assert.equal(mid.canScrollLeft, true);
    assert.equal(mid.canScrollRight, true);
    assert.equal(mid.progress, 0.5);
  });

  test('onboarding respeita persistencia e bloqueia rotas legais/oauth', async () => {
    assert.equal(await hasCompletedOnboarding(), false);
    assert.equal(shouldAutoShowOnboarding('/privacy', false), false);
    assert.equal(shouldAutoShowOnboarding('/terms', false), false);
    assert.equal(shouldAutoShowOnboarding('/oauthredirect', false), false);
    assert.equal(shouldAutoShowOnboarding('/', false), true);

    await markOnboardingCompleted(false);
    assert.equal(await hasCompletedOnboarding(), true);
    assert.equal(shouldAutoShowOnboarding('/', true), false);
    await resetOnboardingStatus();
    assert.equal(await hasCompletedOnboarding(), false);
  });

  test('searchGlobalQuickItems busca colecoes e itens sem acento e prioriza EAN exato', () => {
    const collections = [
      {
        id: 'c1',
        name: 'Latinhas Monster',
        templateId: 'preset_beverage_cans',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    ];
    const items = [
      {
        id: 'i1',
        collectionId: 'c1',
        templateId: 'preset_beverage_cans',
        displayTitle: 'Guaraná Antarctica Zero',
        status: 'in_collection' as const,
        codigoBarras: '7891991000833',
        tags: [],
        customFields: { marca: 'Guaraná Antarctica', sabor: 'Zero', volumeMl: 350 },
        media: [],
        searchTokens: ['guarana', 'antarctica', 'zero', '350'],
        createdAt: '2026-01-01',
        updatedAt: '2026-01-02',
      },
    ];

    const byName = searchGlobalQuickItems({ query: 'guarana', collections, items });
    assert.equal(byName[0]?.itemId, 'i1');

    const byEan = searchGlobalQuickItems({ query: '7891991000833', collections, items });
    assert.equal(byEan[0]?.score, 150);

    const byCol = searchGlobalQuickItems({ query: 'monster', collections, items });
    assert.equal(byCol[0]?.kind, 'collection');
  });

  test('renderiza OnboardingModal, AppManualModal, LegalDocumentModal e QuickSearchModal', async () => {
    let finished = false;
    const onb = await renderWithProviders(
      <OnboardingModal visible onFinish={() => { finished = true; }} />,
      { platform: 'web' }
    );
    assert.ok(onb.getByTestId('onboarding-modal'));
    await onb.firePress(onb.getByTestId('onboarding-next-btn'));
    assert.ok(onb.getByText(/Modo Mercado/));
    await onb.firePress(onb.getByTestId('onboarding-skip-btn'));
    assert.equal(finished, true);
    await cleanup();

    const manual = await renderWithProviders(
      <AppManualModal visible onClose={() => {}} />,
      { platform: 'web' }
    );
    await manual.fireChangeText(manual.getByTestId('manual-search-input'), 'ctrl+k');
    assert.ok(manual.getByText(/Atalhos de Teclado/));
    await cleanup();

    let switched = '';
    const legal = await renderWithProviders(
      <LegalDocumentModal
        visible
        docType="privacy"
        onClose={() => {}}
        onChangeDocType={(next) => { switched = next; }}
      />,
      { platform: 'web' }
    );
    assert.ok(legal.getByTestId('legal-document-modal'));
    await legal.firePress(legal.getByTestId('legal-switch-terms-btn'));
    assert.equal(switched, 'terms');
    await cleanup();

    const qs = await renderWithProviders(
      <QuickSearchModal visible onClose={() => {}} />,
      { platform: 'web' }
    );
    assert.ok(qs.getByTestId('quick-search-modal'));
    assert.ok(qs.getByTestId('quick-search-input'));
  });
});
