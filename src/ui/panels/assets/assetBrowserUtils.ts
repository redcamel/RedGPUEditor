import { ASSET_KIND, type AssetEntry } from '../../../editor/core/AssetRegistry';

export const ASSET_SORT_BY = Object.freeze({
  NAME: 'name',
  RECENT: 'recent',
  SIZE: 'size',
  USAGE: 'usage',
} as const);

export type AssetSortBy = (typeof ASSET_SORT_BY)[keyof typeof ASSET_SORT_BY];

export const ASSET_SORT_DIR = Object.freeze({
  ASC: 'asc',
  DESC: 'desc',
} as const);

export type AssetSortDir = (typeof ASSET_SORT_DIR)[keyof typeof ASSET_SORT_DIR];

export const ASSET_VIEW_MODE = Object.freeze({
  GRID: 'grid',
  LIST: 'list',
} as const);

export type AssetViewMode = (typeof ASSET_VIEW_MODE)[keyof typeof ASSET_VIEW_MODE];

export interface AssetBrowserPrefs {
  viewMode: AssetViewMode;
  sortBy: AssetSortBy;
  sortDir: AssetSortDir;
  cardSize: number;
}

export const ASSET_CARD_SIZE_MIN = 80;
export const ASSET_CARD_SIZE_MAX = 152;
export const ASSET_CARD_SIZE_DEFAULT = 100;

const PREFS_STORAGE_KEY = 'redgpu-editor-asset-browser-prefs-v1';

const VALID_SORT_BY = new Set<string>(Object.values(ASSET_SORT_BY));
const VALID_SORT_DIR = new Set<string>(Object.values(ASSET_SORT_DIR));
const VALID_VIEW_MODE = new Set<string>(Object.values(ASSET_VIEW_MODE));

export function createDefaultAssetBrowserPrefs(): AssetBrowserPrefs {
  return {
    viewMode: ASSET_VIEW_MODE.GRID,
    sortBy: ASSET_SORT_BY.NAME,
    sortDir: ASSET_SORT_DIR.ASC,
    cardSize: ASSET_CARD_SIZE_DEFAULT,
  };
}

export function loadAssetBrowserPrefs(storageKey: string = PREFS_STORAGE_KEY): AssetBrowserPrefs {
  const defaults = createDefaultAssetBrowserPrefs();
  if (typeof localStorage === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AssetBrowserPrefs>;
    if (!parsed || typeof parsed !== 'object') return defaults;
    return {
      viewMode:
        typeof parsed.viewMode === 'string' && VALID_VIEW_MODE.has(parsed.viewMode)
          ? (parsed.viewMode as AssetViewMode)
          : defaults.viewMode,
      sortBy:
        typeof parsed.sortBy === 'string' && VALID_SORT_BY.has(parsed.sortBy)
          ? (parsed.sortBy as AssetSortBy)
          : defaults.sortBy,
      sortDir:
        typeof parsed.sortDir === 'string' && VALID_SORT_DIR.has(parsed.sortDir)
          ? (parsed.sortDir as AssetSortDir)
          : defaults.sortDir,
      cardSize:
        typeof parsed.cardSize === 'number' && Number.isFinite(parsed.cardSize)
          ? Math.max(ASSET_CARD_SIZE_MIN, Math.min(ASSET_CARD_SIZE_MAX, Math.round(parsed.cardSize)))
          : defaults.cardSize,
    };
  } catch {
    return defaults;
  }
}

export function saveAssetBrowserPrefs(
  prefs: AssetBrowserPrefs,
  storageKey: string = PREFS_STORAGE_KEY
): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

export function getAssetKindBadgeLabel(entry: AssetEntry): string {
  const ext = typeof entry.metadata?.extension === 'string' ? entry.metadata.extension : '';
  if (ext) return ext.toUpperCase();
  if (entry.kind === ASSET_KIND.GLTF) return 'GLTF';
  if (entry.kind === ASSET_KIND.TEXTURE) return 'TEX';
  if (entry.kind === ASSET_KIND.HDR) return 'HDR';
  if (entry.kind === ASSET_KIND.MATERIAL) {
    const matType = entry.metadata?.materialType;
    if (matType === 'phong') return 'PHONG';
    if (matType === 'color') return 'COLOR';
    if (matType === 'bitmap') return 'BMP';
    return 'PBR';
  }
  return entry.kind.toUpperCase();
}

export function formatAssetByteSize(byteLength: unknown): string {
  if (typeof byteLength !== 'number' || !Number.isFinite(byteLength) || byteLength <= 0) {
    return '—';
  }
  if (byteLength < 1024) {
    return `${Math.round(byteLength)} B`;
  }
  if (byteLength < 1024 * 1024) {
    return `${(byteLength / 1024).toFixed(1)} KB`;
  }
  return `${(byteLength / (1024 * 1024)).toFixed(2)} MB`;
}

export function sortAssets(
  entries: AssetEntry[],
  sortBy: AssetSortBy,
  sortDir: AssetSortDir
): AssetEntry[] {
  const factor = sortDir === ASSET_SORT_DIR.ASC ? 1 : -1;
  return [...entries].sort((a, b) => {
    let cmp = 0;
    if (sortBy === ASSET_SORT_BY.RECENT) {
      const ca = typeof a.metadata?.createdAt === 'number' ? a.metadata.createdAt : 0;
      const cb = typeof b.metadata?.createdAt === 'number' ? b.metadata.createdAt : 0;
      cmp = ca - cb;
    } else if (sortBy === ASSET_SORT_BY.SIZE) {
      const sa = typeof a.metadata?.byteLength === 'number' ? a.metadata.byteLength : 0;
      const sb = typeof b.metadata?.byteLength === 'number' ? b.metadata.byteLength : 0;
      cmp = sa - sb;
    } else if (sortBy === ASSET_SORT_BY.USAGE) {
      cmp = a.refCount - b.refCount;
    } else {
      cmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    }

    if (cmp !== 0) {
      return cmp * factor;
    }
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });
}

export interface AssetDeleteCandidate {
  name: string;
  inUse: boolean;
}

export interface AssetDeleteConfirmContent {
  title: string;
  description: string;
  items: string[];
  overflowCount: number;
  confirmLabel: string;
  secondaryLabel?: string;
}

const MAX_DELETE_PREVIEW_ITEMS = 5;

function formatCandidateItems(candidates: AssetDeleteCandidate[]): {
  items: string[];
  overflowCount: number;
} {
  const sliced = candidates.slice(0, MAX_DELETE_PREVIEW_ITEMS);
  return {
    items: sliced.map((c) => (c.inUse ? `${c.name} (In Use)` : c.name)),
    overflowCount: Math.max(0, candidates.length - sliced.length),
  };
}

export function buildAssetDeleteConfirmContent(
  candidates: AssetDeleteCandidate[],
  mode: 'delete' | 'purge' = 'delete'
): AssetDeleteConfirmContent {
  const count = candidates.length;
  if (mode === 'purge') {
    const { items, overflowCount } = formatCandidateItems(candidates);
    return {
      title: `Purge ${count} unused asset${count === 1 ? '' : 's'}?`,
      description:
        'All unused assets will be permanently removed from the project library and cannot be undone.',
      items,
      overflowCount,
      confirmLabel: `Purge (${count})`,
    };
  }

  let inUseCount = 0;
  for (let i = 0; i < candidates.length; i += 1) {
    if (candidates[i].inUse) inUseCount += 1;
  }
  const unusedCount = count - inUseCount;

  // Case A: All unused
  if (inUseCount === 0) {
    if (count <= 1) {
      const name = candidates[0]?.name ?? 'this asset';
      return {
        title: `Delete "${name}"?`,
        description:
          'This asset will be permanently removed from the project library and cannot be undone.',
        items: [],
        overflowCount: 0,
        confirmLabel: 'Delete',
      };
    }
    const { items, overflowCount } = formatCandidateItems(candidates);
    return {
      title: `Delete ${count} unused assets?`,
      description:
        'These assets will be permanently removed from the project library and cannot be undone.',
      items,
      overflowCount,
      confirmLabel: `Delete (${count})`,
    };
  }

  // Case B: Mixed (both in-use and unused selected)
  if (unusedCount > 0) {
    const { items, overflowCount } = formatCandidateItems(candidates);
    return {
      title: `Delete ${count} selected assets?`,
      description: `${inUseCount} of ${count} selected asset(s) are currently used in the scene. Choose whether to delete only unused assets or detach/remove scene references and delete all.`,
      items,
      overflowCount,
      secondaryLabel: `Delete Unused Only (${unusedCount})`,
      confirmLabel: `Delete All (${count})`,
    };
  }

  // Case C: All in-use
  if (count <= 1) {
    const name = candidates[0]?.name ?? 'this asset';
    return {
      title: `Delete "${name}" (In Use)?`,
      description:
        'This asset is currently referenced in the scene. Force deleting it will detach or remove its scene references and permanently delete the asset.',
      items: [],
      overflowCount: 0,
      confirmLabel: 'Force Delete',
    };
  }
  const { items, overflowCount } = formatCandidateItems(candidates);
  return {
    title: `Delete ${count} assets in use?`,
    description:
      'All selected assets are currently referenced in the scene. Force deleting them will detach or remove their scene references and permanently delete them.',
    items,
    overflowCount,
    confirmLabel: `Force Delete (${count})`,
  };
}
