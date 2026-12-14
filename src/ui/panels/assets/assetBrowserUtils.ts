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
  listRowHeight: number;
}

export const ASSET_CARD_SIZE_MIN = 80;
export const ASSET_CARD_SIZE_MAX = 152;
export const ASSET_CARD_SIZE_DEFAULT = 100;
export const ASSET_LIST_ROW_HEIGHT = 32;
export const ASSET_LIST_ROW_HEIGHT_MIN = 28;
export const ASSET_LIST_ROW_HEIGHT_MAX = 56;
export const ASSET_LIST_ROW_HEIGHT_DEFAULT = ASSET_LIST_ROW_HEIGHT_MAX;
export const ASSET_LIST_ROW_HEIGHT_STEP = 4;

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
    listRowHeight: ASSET_LIST_ROW_HEIGHT_DEFAULT,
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
      listRowHeight:
        typeof parsed.listRowHeight === 'number' && Number.isFinite(parsed.listRowHeight)
          ? Math.max(
              ASSET_LIST_ROW_HEIGHT_MIN,
              Math.min(ASSET_LIST_ROW_HEIGHT_MAX, Math.round(parsed.listRowHeight))
            )
          : defaults.listRowHeight,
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
    if (matType === 'shader') return 'WGSL';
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
  candidates: AssetDeleteCandidate[]
): AssetDeleteConfirmContent {
  const count = candidates.length;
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

export const ASSET_LIST_COL_GAP = 12;
export const ASSET_LIST_MIN_COL_WIDTH = 320;
export const ASSET_LIST_MAX_COL_WIDTH = 520;
export const ASSET_GRID_GAP = 8;
export const ASSET_GRID_PADDING_X = 16;
export const ASSET_CARD_META_HEIGHT = 48;

export interface VirtualGridMetrics {
  columns: number;
  rowCount: number;
  rowHeight: number;
}

export function computeVirtualListMetrics(
  containerWidth: number,
  itemCount: number,
  rowHeight: number = ASSET_LIST_ROW_HEIGHT,
  colGap: number = ASSET_LIST_COL_GAP,
  paddingX: number = ASSET_GRID_PADDING_X
): VirtualGridMetrics {
  const safeRowHeight = Math.max(
    ASSET_LIST_ROW_HEIGHT_MIN,
    Math.min(ASSET_LIST_ROW_HEIGHT_MAX, Math.round(rowHeight))
  );
  const scaleRatio =
    (safeRowHeight - ASSET_LIST_ROW_HEIGHT_MIN) /
    (ASSET_LIST_ROW_HEIGHT_MAX - ASSET_LIST_ROW_HEIGHT_MIN);
  const minColWidth = Math.round(
    ASSET_LIST_MIN_COL_WIDTH + scaleRatio * (ASSET_LIST_MAX_COL_WIDTH - ASSET_LIST_MIN_COL_WIDTH)
  );
  const innerWidth = Math.max(1, containerWidth - paddingX);
  const columns = Math.max(1, Math.floor((innerWidth + colGap) / (minColWidth + colGap)));
  const rowCount = itemCount > 0 ? Math.ceil(itemCount / columns) : 0;
  return { columns, rowCount, rowHeight: safeRowHeight };
}

export function computeVirtualGridMetrics(
  containerWidth: number,
  itemCount: number,
  minCardSize: number,
  gap: number = ASSET_GRID_GAP,
  paddingX: number = ASSET_GRID_PADDING_X,
  cardMetaHeight: number = ASSET_CARD_META_HEIGHT
): VirtualGridMetrics {
  const safeMin = Math.max(48, minCardSize);
  const innerWidth = Math.max(safeMin, containerWidth - paddingX);
  const columns = Math.max(1, Math.floor((innerWidth + gap) / (safeMin + gap)));
  const cardWidth = (innerWidth - gap * (columns - 1)) / columns;
  const rowHeight = Math.max(64, Math.round(cardWidth + cardMetaHeight + gap));
  const rowCount = itemCount > 0 ? Math.ceil(itemCount / columns) : 0;
  return { columns, rowCount, rowHeight };
}

export const MODEL_SUB_FILTER_ALL = 'all' as const;

export type ModelSubFilterKey =
  | typeof MODEL_SUB_FILTER_ALL
  | `ext:${string}`
  | `badge:${string}`;

export interface ModelSubFilterOption {
  key: ModelSubFilterKey;
  label: string;
  count: number;
}

export interface ModelSubFilterGroups {
  totalCount: number;
  formatOptions: ModelSubFilterOption[];
  badgeOptions: ModelSubFilterOption[];
}

function getNormalizedModelExt(entry: AssetEntry): string {
  const ext =
    typeof entry.metadata?.extension === 'string'
      ? entry.metadata.extension.trim().toLowerCase()
      : '';
  return ext;
}

function getModelBadgeLabels(entry: AssetEntry): string[] {
  const raw = entry.metadata?.compressionBadges;
  if (!Array.isArray(raw)) return [];
  const labels: string[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const badge = raw[i] as { label?: unknown } | null;
    if (badge && typeof badge.label === 'string') {
      const normalized = badge.label.trim().toUpperCase();
      if (normalized && normalized !== 'GLTF' && !labels.includes(normalized)) {
        labels.push(normalized);
      }
    }
  }
  return labels;
}

export function getModelSubFilterDisplayLabel(key: ModelSubFilterKey): string {
  if (key === MODEL_SUB_FILTER_ALL) return 'All Models';
  if (key.startsWith('ext:')) {
    return key.slice(4).toUpperCase();
  }
  if (key.startsWith('badge:')) {
    const raw = key.slice(6).toUpperCase();
    if (raw === 'EMBED') return 'Embedded';
    return raw;
  }
  return key;
}

export function matchesModelSubFilter(entry: AssetEntry, key: ModelSubFilterKey): boolean {
  if (entry.kind !== ASSET_KIND.GLTF) return false;
  if (key === MODEL_SUB_FILTER_ALL) return true;
  if (key.startsWith('ext:')) {
    return getNormalizedModelExt(entry) === key.slice(4).toLowerCase();
  }
  if (key.startsWith('badge:')) {
    const targetBadge = key.slice(6).toUpperCase();
    return getModelBadgeLabels(entry).includes(targetBadge);
  }
  return true;
}

export function collectModelSubFilterGroups(entries: AssetEntry[]): ModelSubFilterGroups {
  let totalCount = 0;
  const extCounts = new Map<string, number>();
  const badgeCounts = new Map<string, number>();

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (entry.kind !== ASSET_KIND.GLTF) continue;
    totalCount += 1;

    const ext = getNormalizedModelExt(entry);
    if (ext) {
      extCounts.set(ext, (extCounts.get(ext) ?? 0) + 1);
    }

    const badges = getModelBadgeLabels(entry);
    for (let j = 0; j < badges.length; j += 1) {
      const badge = badges[j];
      badgeCounts.set(badge, (badgeCounts.get(badge) ?? 0) + 1);
    }
  }

  const formatOptions: ModelSubFilterOption[] = Array.from(extCounts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ext, count]) => {
      const key: ModelSubFilterKey = `ext:${ext}`;
      return {
        key,
        label: getModelSubFilterDisplayLabel(key),
        count,
      };
    });

  const badgeOptions: ModelSubFilterOption[] = Array.from(badgeCounts.entries())
    .sort(([a], [b]) => {
      if (a === 'EMBED' && b !== 'EMBED') return -1;
      if (b === 'EMBED' && a !== 'EMBED') return 1;
      return a.localeCompare(b);
    })
    .map(([badge, count]) => {
      const key: ModelSubFilterKey = `badge:${badge}`;
      return {
        key,
        label: getModelSubFilterDisplayLabel(key),
        count,
      };
    });

  return { totalCount, formatOptions, badgeOptions };
}

export const MATERIAL_SUB_FILTER_ALL = 'all' as const;

export type MaterialSubFilterKey = typeof MATERIAL_SUB_FILTER_ALL | `mat:${string}`;

export interface MaterialSubFilterOption {
  key: MaterialSubFilterKey;
  label: string;
  count: number;
}

export interface MaterialSubFilterGroups {
  totalCount: number;
  typeOptions: MaterialSubFilterOption[];
}

function getNormalizedMaterialType(entry: AssetEntry): string {
  const raw =
    typeof entry.metadata?.materialType === 'string'
      ? entry.metadata.materialType.trim().toLowerCase()
      : '';
  return raw || 'pbr';
}

export function getMaterialSubFilterDisplayLabel(key: MaterialSubFilterKey): string {
  if (key === MATERIAL_SUB_FILTER_ALL) return 'All Materials';
  if (key.startsWith('mat:')) {
    const raw = key.slice(4).toLowerCase();
    if (raw === 'pbr') return 'PBR';
    if (raw === 'phong') return 'Phong';
    if (raw === 'color') return 'Color';
    if (raw === 'bitmap') return 'Bitmap';
    return raw.length > 0 ? `${raw[0].toUpperCase()}${raw.slice(1)}` : raw;
  }
  return key;
}

export function matchesMaterialSubFilter(entry: AssetEntry, key: MaterialSubFilterKey): boolean {
  if (entry.kind !== ASSET_KIND.MATERIAL) return false;
  if (key === MATERIAL_SUB_FILTER_ALL) return true;
  if (key.startsWith('mat:')) {
    return getNormalizedMaterialType(entry) === key.slice(4).toLowerCase();
  }
  return true;
}

export function collectMaterialSubFilterGroups(entries: AssetEntry[]): MaterialSubFilterGroups {
  let totalCount = 0;
  const typeCounts = new Map<string, number>();

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (entry.kind !== ASSET_KIND.MATERIAL) continue;
    totalCount += 1;
    const matType = getNormalizedMaterialType(entry);
    typeCounts.set(matType, (typeCounts.get(matType) ?? 0) + 1);
  }

  const typeOptions: MaterialSubFilterOption[] = Array.from(typeCounts.entries())
    .sort(([a], [b]) => {
      if (a === 'pbr' && b !== 'pbr') return -1;
      if (b === 'pbr' && a !== 'pbr') return 1;
      return a.localeCompare(b);
    })
    .map(([matType, count]) => {
      const key: MaterialSubFilterKey = `mat:${matType}`;
      return {
        key,
        label: getMaterialSubFilterDisplayLabel(key),
        count,
      };
    });

  return { totalCount, typeOptions };
}
