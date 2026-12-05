import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createDefaultPBRMaterialSnapshot,
  type PBRMaterialSnapshot,
} from '../../../../editor/core/LookDevTypes';
import { PBR_PRESETS, buildPbrPresetPatch } from '../../../../editor/core/PbrPresets';

let cachedRevision: string | number | null = null;
const cachedThumbnails = new Map<string, string>();
let activeRunToken = 0;

function snapshotFromCache(): Record<string, string> {
  const out: Record<string, string> = {};
  cachedThumbnails.forEach((url, id) => {
    out[id] = url;
  });
  return out;
}

export function usePresetThumbnails(
  renderPresetPreview: ((pbr: PBRMaterialSnapshot) => Promise<string | null>) | undefined,
  envRevision: string | number
): {
  thumbnails: Record<string, string>;
  ensureLoaded: () => void;
} {
  const [thumbnails, setThumbnails] = useState<Record<string, string>>(() =>
    cachedRevision === envRevision ? snapshotFromCache() : {}
  );
  const renderRef = useRef(renderPresetPreview);
  renderRef.current = renderPresetPreview;
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (cachedRevision !== envRevision) {
      cachedRevision = envRevision;
      cachedThumbnails.clear();
      activeRunToken += 1;
      setThumbnails({});
    }
  }, [envRevision]);

  const ensureLoaded = useCallback(() => {
    const renderer = renderRef.current;
    if (!renderer) return;
    if (cachedRevision === envRevision && cachedThumbnails.size >= PBR_PRESETS.length) {
      setThumbnails(snapshotFromCache());
      return;
    }

    cachedRevision = envRevision;
    const token = ++activeRunToken;

    void (async () => {
      for (let i = 0; i < PBR_PRESETS.length; i += 1) {
        if (token !== activeRunToken || !mountedRef.current) return;
        const preset = PBR_PRESETS[i];
        if (cachedThumbnails.has(preset.id)) continue;

        const patch = buildPbrPresetPatch(preset.id);
        if (!patch) continue;
        const snapshot: PBRMaterialSnapshot = {
          ...createDefaultPBRMaterialSnapshot(patch.baseColorHex),
          ...patch,
        };

        const dataUrl = await renderer(snapshot);
        if (token !== activeRunToken || !mountedRef.current) return;
        if (dataUrl) {
          cachedThumbnails.set(preset.id, dataUrl);
          setThumbnails((prev) =>
            prev[preset.id] === dataUrl ? prev : { ...prev, [preset.id]: dataUrl }
          );
        }
      }
    })();
  }, [envRevision]);

  return { thumbnails, ensureLoaded };
}
