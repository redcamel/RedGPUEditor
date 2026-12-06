import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createDefaultPBRMaterialSnapshot,
  type PBRMaterialSnapshot,
} from '../../editor/core/LookDevTypes';
import { PBR_PRESETS, buildPbrPresetPatch } from '../../editor/core/PbrPresets';

export const DEFAULT_PBR_PRESET_THUMB_ID = 'default-pbr';

const cachedThumbnails = new Map<string, string>();
let activeRunToken = 0;

function snapshotFromCache(): Record<string, string> {
  const out: Record<string, string> = {};
  cachedThumbnails.forEach((url, id) => {
    out[id] = url;
  });
  return out;
}

const PRESET_THUMB_TARGETS: Array<{ id: string; buildSnapshot: () => PBRMaterialSnapshot | null }> =
  [
    {
      id: DEFAULT_PBR_PRESET_THUMB_ID,
      buildSnapshot: () => createDefaultPBRMaterialSnapshot(),
    },
    ...PBR_PRESETS.map((preset) => ({
      id: preset.id,
      buildSnapshot: () => {
        const patch = buildPbrPresetPatch(preset.id);
        if (!patch) return null;
        return {
          ...createDefaultPBRMaterialSnapshot(patch.baseColorHex),
          ...patch,
        };
      },
    })),
  ];

export function usePresetThumbnails(
  renderPresetPreview: ((pbr: PBRMaterialSnapshot) => Promise<string | null>) | undefined
): {
  thumbnails: Record<string, string>;
  ensureLoaded: () => void;
} {
  const [thumbnails, setThumbnails] = useState<Record<string, string>>(() => snapshotFromCache());
  const renderRef = useRef(renderPresetPreview);
  renderRef.current = renderPresetPreview;
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const ensureLoaded = useCallback(() => {
    const renderer = renderRef.current;
    if (!renderer) return;
    if (cachedThumbnails.size >= PRESET_THUMB_TARGETS.length) {
      setThumbnails(snapshotFromCache());
      return;
    }

    const token = ++activeRunToken;

    void (async () => {
      for (let i = 0; i < PRESET_THUMB_TARGETS.length; i += 1) {
        if (token !== activeRunToken || !mountedRef.current) return;
        const target = PRESET_THUMB_TARGETS[i];
        if (cachedThumbnails.has(target.id)) continue;

        const snapshot = target.buildSnapshot();
        if (!snapshot) continue;

        const dataUrl = await renderer(snapshot);
        if (token !== activeRunToken || !mountedRef.current) return;
        if (dataUrl) {
          cachedThumbnails.set(target.id, dataUrl);
          setThumbnails((prev) =>
            prev[target.id] === dataUrl ? prev : { ...prev, [target.id]: dataUrl }
          );
        }
      }
    })();
  }, []);

  return { thumbnails, ensureLoaded };
}
