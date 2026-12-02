import { describe, expect, it } from 'vitest';
import {
  EDITOR_THEME_ID,
  EDITOR_VIEWPORT_BG,
  REDDOKIA_EDITOR_THEMES,
  loadSavedEditorTheme,
} from '../../../src/ui/themes';

describe('EditorThemes', () => {
  it('defines complete dark and light RedDokia theme tokens and viewport backgrounds', () => {
    for (const id of [EDITOR_THEME_ID.DARK, EDITOR_THEME_ID.LIGHT]) {
      const def = REDDOKIA_EDITOR_THEMES[id];
      expect(def.base).toBe(id);
      expect(typeof def.shellBg).toBe('string');
      expect(typeof def.panelBg).toBe('string');
      expect(typeof def.accent).toBe('string');
      expect(typeof def.textMain).toBe('string');

      const bg = EDITOR_VIEWPORT_BG[id];
      expect(bg).toHaveLength(3);
    }
  });

  it('defaults safely to dark theme when window/localStorage is unavailable in Node', () => {
    expect(loadSavedEditorTheme()).toBe(EDITOR_THEME_ID.DARK);
  });
});
