import { createElement, type ComponentType } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

export type LucidePanelIconComponent = ComponentType<{
  size?: number;
  strokeWidth?: number;
  className?: string;
}>;

/**
 * Renders Lucide icon components once into static `<svg>` markup strings so
 * RedDokia caches and clones them synchronously instead of recreating React portals
 * on every layout sync or sash resize.
 */
export function renderLucideIconsToSvgMap<K extends string>(
  icons: Record<K, LucidePanelIconComponent>
): Record<K, string | LucidePanelIconComponent> {
  const result = {} as Record<K, string | LucidePanelIconComponent>;
  const keys = Object.keys(icons) as K[];

  if (typeof document === 'undefined') {
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      result[key] = icons[key];
    }
    return result;
  }

  const host = document.createElement('div');
  const root = createRoot(host);

  try {
    flushSync(() => {
      root.render(
        createElement(
          'div',
          null,
          keys.map((key) =>
            createElement(
              'span',
              { key, 'data-icon-key': key },
              createElement(icons[key], { size: 24, strokeWidth: 2 })
            )
          )
        )
      );
    });

    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      const svg = host.querySelector(`[data-icon-key="${key}"] > svg`);
      result[key] = svg ? svg.outerHTML : icons[key];
    }
  } finally {
    root.unmount();
  }

  return result;
}
