import { beforeEach, describe, expect, it } from 'vitest';
import {
  areAnyPanelCardsOpenByPrefix,
  getPanelCardOpen,
  resetPanelCardStateStoreForTest,
  setPanelCardOpen,
  setPanelCardsOpenByPrefix,
} from '../../../src/ui/components/inputs/panelCardStateStore';

describe('panelCardStateStore', () => {
  beforeEach(() => {
    resetPanelCardStateStoreForTest();
  });

  it('returns defaultOpen when key is not stored and persists updates', () => {
    expect(getPanelCardOpen('env:ibl', true)).toBe(true);
    expect(getPanelCardOpen('env:skybox', false)).toBe(false);

    setPanelCardOpen('env:ibl', false);
    expect(getPanelCardOpen('env:ibl', true)).toBe(false);
  });

  it('collapses and expands cards strictly by namespace prefix', () => {
    expect(getPanelCardOpen('rendering:aa', true)).toBe(true);
    expect(getPanelCardOpen('rendering:bloom', true)).toBe(true);
    expect(getPanelCardOpen('env:ibl', true)).toBe(true);

    expect(areAnyPanelCardsOpenByPrefix('rendering:', true)).toBe(true);
    setPanelCardsOpenByPrefix('rendering:', false);

    expect(getPanelCardOpen('rendering:aa', true)).toBe(false);
    expect(getPanelCardOpen('rendering:bloom', true)).toBe(false);
    expect(areAnyPanelCardsOpenByPrefix('rendering:', true)).toBe(false);

    // Unrelated namespace remains unaffected
    expect(getPanelCardOpen('env:ibl', true)).toBe(true);
    expect(areAnyPanelCardsOpenByPrefix('env:', true)).toBe(true);

    setPanelCardsOpenByPrefix('rendering:', true);
    expect(getPanelCardOpen('rendering:aa', true)).toBe(true);
    expect(getPanelCardOpen('rendering:bloom', true)).toBe(true);
    expect(areAnyPanelCardsOpenByPrefix('rendering:', true)).toBe(true);
  });
});
