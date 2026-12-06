import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clonePBRMaterialSnapshot,
  createDefaultPBRMaterialSnapshot,
  type PBRMaterialSnapshot,
} from '../../editor/core/LookDevTypes';
import {
  PBR_PRESETS,
  STANDARD_MATERIAL_PRESETS,
  buildPbrPresetPatch,
  type PbrPresetBackdrop,
} from '../../editor/core/PbrPresets';
import { usePresetRevision } from './usePresetRevision';

const cachedThumbnails = new Map<string, string>();
let activeRunToken = 0;

interface PresetThumbTarget {
  id: string;
  backdrop: PbrPresetBackdrop;
  buildSnapshot: () => PBRMaterialSnapshot | null;
}

function getPresetThumbTargets(): PresetThumbTarget[] {
  const targets: PresetThumbTarget[] = [];
  for (let i = 0; i < STANDARD_MATERIAL_PRESETS.length; i += 1) {
    const std = STANDARD_MATERIAL_PRESETS[i];
    targets.push({
      id: std.id,
      backdrop: std.previewBackdrop,
      buildSnapshot: () => clonePBRMaterialSnapshot(std.values),
    });
  }
  for (let i = 0; i < PBR_PRESETS.length; i += 1) {
    const preset = PBR_PRESETS[i];
    targets.push({
      id: preset.id,
      backdrop: preset.previewBackdrop,
      buildSnapshot: () => {
        const patch = buildPbrPresetPatch(preset.id);
        if (!patch) return null;
        return {
          ...createDefaultPBRMaterialSnapshot(patch.baseColorHex),
          ...patch,
        };
      },
    });
  }
  return targets;
}

function cacheKey(id: string, backdrop: PbrPresetBackdrop): string {
  return `${id}:${backdrop}`;
}

function snapshotFromCache(): Record<string, string> {
  const targets = getPresetThumbTargets();
  const out: Record<string, string> = {};
  for (let i = 0; i < targets.length; i += 1) {
    const target = targets[i];
    const url = cachedThumbnails.get(cacheKey(target.id, target.backdrop));
    if (url) out[target.id] = url;
  }
  return out;
}

export function usePresetThumbnails(
  renderPresetPreview:
    | ((pbr: PBRMaterialSnapshot, backdrop?: PbrPresetBackdrop) => Promise<string | null>)
    | undefined
): {
  thumbnails: Record<string, string>;
  ensureLoaded: () => void;
} {
  const presetRevision = usePresetRevision();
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

  useEffect(() => {
    setThumbnails(snapshotFromCache());
  }, [presetRevision]);

  const ensureLoaded = useCallback(() => {
    const renderer = renderRef.current;
    if (!renderer) return;
    const targets = getPresetThumbTargets();
    if (targets.length === 0) return;

    let allCached = true;
    for (let i = 0; i < targets.length; i += 1) {
      const target = targets[i];
      if (!cachedThumbnails.has(cacheKey(target.id, target.backdrop))) {
        allCached = false;
        break;
      }
    }
    if (allCached) {
      setThumbnails(snapshotFromCache());
      return;
    }

    const token = ++activeRunToken;

    void (async () => {
      for (let i = 0; i < targets.length; i += 1) {
        if (token !== activeRunToken || !mountedRef.current) return;
        const target = targets[i];
        const key = cacheKey(target.id, target.backdrop);
        if (cachedThumbnails.has(key)) continue;

        const snapshot = target.buildSnapshot();
        if (!snapshot) continue;

        const dataUrl = await renderer(snapshot, target.backdrop);
        if (token !== activeRunToken || !mountedRef.current) return;
        if (dataUrl) {
          cachedThumbnails.set(key, dataUrl);
          setThumbnails((prev) =>
            prev[target.id] === dataUrl ? prev : { ...prev, [target.id]: dataUrl }
          );
        }
      }
    })();
  }, []);

  return { thumbnails, ensureLoaded };
}
