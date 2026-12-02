import type { RedDokiaCustomThemeDefinition } from 'reddokia/react';

export const EDITOR_THEME_ID = Object.freeze({
  DARK: 'dark',
  LIGHT: 'light',
} as const);

export type EditorThemeId = (typeof EDITOR_THEME_ID)[keyof typeof EDITOR_THEME_ID];

export const EDITOR_THEME_STORAGE_KEY = 'redgpu-editor-theme';

const FONT_SANS_STACK = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
const FONT_MONO_STACK =
  "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, monospace";

export const REDDOKIA_EDITOR_THEMES: Record<EditorThemeId, RedDokiaCustomThemeDefinition> = {
  dark: {
    base: 'dark',
    shellBg: '#0e1117',
    topBarBg: '#12151c',
    edgeBarBg: '#12151c',
    groupHeaderBg: '#181c26',
    contentsBg: '#0e1117',
    panelBg: '#12151c',
    border: 'rgba(255, 255, 255, 0.08)',
    accent: '#e03e52',
    accentSecondary: '#38bdf8',
    textMain: '#e6eaf2',
    textMuted: '#64748b',
    tabActiveBg: '#222836',
    warning: '#f59e0b',
    danger: '#ef4444',
    fontSans: FONT_SANS_STACK,
    fontMono: FONT_MONO_STACK,
  },
  light: {
    base: 'light',
    shellBg: '#e2e8f0',
    topBarBg: '#f8fafc',
    edgeBarBg: '#f1f5f9',
    groupHeaderBg: '#e9eef5',
    contentsBg: '#e2e8f0',
    panelBg: '#f8fafc',
    border: 'rgba(15, 23, 42, 0.12)',
    accent: '#d63348',
    accentSecondary: '#0284c7',
    textMain: '#0f172a',
    textMuted: '#64748b',
    tabActiveBg: '#ffffff',
    warning: '#d97706',
    danger: '#dc2626',
    fontSans: FONT_SANS_STACK,
    fontMono: FONT_MONO_STACK,
  },
};

export const EDITOR_VIEWPORT_BG: Record<EditorThemeId, [number, number, number]> = {
  dark: [18, 21, 28],
  light: [43, 49, 62],
};

export function loadSavedEditorTheme(): EditorThemeId {
  if (typeof window === 'undefined') {
    return EDITOR_THEME_ID.DARK;
  }
  try {
    const stored = window.localStorage.getItem(EDITOR_THEME_STORAGE_KEY);
    return stored === EDITOR_THEME_ID.LIGHT ? EDITOR_THEME_ID.LIGHT : EDITOR_THEME_ID.DARK;
  } catch {
    return EDITOR_THEME_ID.DARK;
  }
}

export function applyEditorTheme(themeId: EditorThemeId): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = themeId;
    document.documentElement.style.colorScheme = themeId;
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(EDITOR_THEME_STORAGE_KEY, themeId);
    } catch {
      // Ignore storage quota/security errors.
    }
  }
}
