import { useMemo, useState } from 'react';
import {
  CONSOLE_LEVEL,
  type ConsoleLevel,
} from '../../../editor/core/RenderDiagnosticsTypes';
import { EditorTooltip } from '../../components/EditorTooltip';
import { FilterChip } from '../../components/FilterChip';
import { PanelSearchInput } from '../../components/PanelSearchInput';
import { useEditorApp } from '../../EditorAppContext';
import { useConsoleRevision } from '../../hooks/useEditorState';
import styles from './ConsolePanel.module.css';

type FilterLevel = ConsoleLevel | 'all';

function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function ConsolePanel() {
  const app = useEditorApp();
  const revision = useConsoleRevision();
  const [filterLevel, setFilterLevel] = useState<FilterLevel>('all');
  const [searchText, setSearchText] = useState('');

  const { entries, totalCount, infoCount, warnCount, errorCount } = useMemo(() => {
    const allEntries = app.consoleStore.list('all');
    let info = 0;
    let warn = 0;
    let error = 0;
    for (let i = 0; i < allEntries.length; i += 1) {
      const lvl = allEntries[i].level;
      if (lvl === CONSOLE_LEVEL.INFO) info += 1;
      else if (lvl === CONSOLE_LEVEL.WARN) warn += 1;
      else if (lvl === CONSOLE_LEVEL.ERROR) error += 1;
    }

    const q = searchText.trim().toLowerCase();
    const filtered = allEntries.filter((entry) => {
      if (filterLevel !== 'all' && entry.level !== filterLevel) return false;
      if (!q) return true;
      return (
        entry.message.toLowerCase().includes(q) ||
        entry.source.toLowerCase().includes(q)
      );
    });

    return {
      entries: filtered.slice().reverse(),
      totalCount: allEntries.length,
      infoCount: info,
      warnCount: warn,
      errorCount: error,
    };
  }, [app, revision, filterLevel, searchText]);

  return (
    <div className={styles.root} data-testid="console-panel">
      <div className={styles.toolbar}>
        <div className={styles.filterGroup}>
          <FilterChip active={filterLevel === 'all'} onClick={() => setFilterLevel('all')}>
            All ({totalCount})
          </FilterChip>
          <FilterChip
            active={filterLevel === CONSOLE_LEVEL.INFO}
            onClick={() => setFilterLevel(CONSOLE_LEVEL.INFO)}
          >
            Info ({infoCount})
          </FilterChip>
          <FilterChip
            active={filterLevel === CONSOLE_LEVEL.WARN}
            tone="warn"
            onClick={() => setFilterLevel(CONSOLE_LEVEL.WARN)}
          >
            Warn ({warnCount})
          </FilterChip>
          <FilterChip
            active={filterLevel === CONSOLE_LEVEL.ERROR}
            tone="error"
            onClick={() => setFilterLevel(CONSOLE_LEVEL.ERROR)}
          >
            Error ({errorCount})
          </FilterChip>
        </div>
        <PanelSearchInput
          value={searchText}
          onChange={setSearchText}
          placeholder="Filter console..."
          ariaLabel="Filter console"
          clearAriaLabel="Clear console filter"
        />
        <button
          type="button"
          className={styles.clearBtn}
          onClick={() => app.clearConsoleLogs()}
        >
          Clear
        </button>
      </div>

      <div className={styles.list}>
        {entries.length === 0 ? (
          <div className={styles.empty}>No console messages.</div>
        ) : (
          entries.map((entry) => {
            const badgeClass =
              entry.level === CONSOLE_LEVEL.ERROR
                ? styles.badgeError
                : entry.level === CONSOLE_LEVEL.WARN
                  ? styles.badgeWarn
                  : styles.badgeInfo;
            return (
              <div key={entry.id} className={styles.row} data-level={entry.level}>
                <span className={styles.timestamp}>{formatTime(entry.timestamp)}</span>
                <span className={badgeClass}>{entry.level}</span>
                <EditorTooltip content={entry.source}>
                  <span className={styles.source}>{entry.source}</span>
                </EditorTooltip>
                <span className={styles.message}>{entry.message}</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
