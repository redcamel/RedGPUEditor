import { useState } from 'react';
import {
  DEFAULT_HIERARCHY_COLUMNS,
  type HierarchyColumnsConfig,
} from './HierarchyTypes';

const HIERARCHY_COLUMNS_STORAGE_KEY = 'redgpu-editor-hierarchy-columns';

function loadSavedHierarchyColumns(): HierarchyColumnsConfig {
  if (typeof localStorage === 'undefined') return DEFAULT_HIERARCHY_COLUMNS;
  try {
    const raw = localStorage.getItem(HIERARCHY_COLUMNS_STORAGE_KEY);
    if (!raw) return DEFAULT_HIERARCHY_COLUMNS;
    const parsed = JSON.parse(raw) as Partial<HierarchyColumnsConfig>;
    return {
      showType: typeof parsed.showType === 'boolean' ? parsed.showType : false,
      showTris: typeof parsed.showTris === 'boolean' ? parsed.showTris : false,
      showMaterial: typeof parsed.showMaterial === 'boolean' ? parsed.showMaterial : true,
      trisSort:
        parsed.trisSort === 'desc' || parsed.trisSort === 'asc' || parsed.trisSort === 'none'
          ? parsed.trisSort
          : 'none',
    };
  } catch {
    return DEFAULT_HIERARCHY_COLUMNS;
  }
}

function persistColumns(next: HierarchyColumnsConfig): void {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(HIERARCHY_COLUMNS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
}

export function useHierarchyColumnConfig() {
  const [columns, setColumns] = useState<HierarchyColumnsConfig>(() =>
    loadSavedHierarchyColumns()
  );
  const [columnsOpen, setColumnsOpen] = useState(false);

  const toggleColumn = (key: 'showType' | 'showTris' | 'showMaterial') => {
    setColumns((prev) => {
      const next: HierarchyColumnsConfig = {
        ...prev,
        [key]: !prev[key],
      };
      persistColumns(next);
      return next;
    });
  };

  const cycleTrisSort = () => {
    setColumns((prev) => {
      const nextSort =
        prev.trisSort === 'none' ? 'desc' : prev.trisSort === 'desc' ? 'asc' : 'none';
      const next: HierarchyColumnsConfig = {
        ...prev,
        trisSort: nextSort,
        showTris: nextSort !== 'none' ? true : prev.showTris,
      };
      persistColumns(next);
      return next;
    });
  };

  return {
    columns,
    columnsOpen,
    setColumnsOpen,
    toggleColumn,
    cycleTrisSort,
  };
}
