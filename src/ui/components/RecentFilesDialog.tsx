import { Clock, FileArchive, FileJson, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { RecentFileRecord } from '../../editor/serialization/AutoSaveStore';
import {
  isFileSystemAccessSupported,
  isLocalFileHandleLike,
  isRedgpuPackageFilename,
  type LocalFileHandleLike,
} from '../../editor/serialization/LocalSceneFileBridge';
import { useEditorApp } from '../EditorAppContext';
import { ICON_SIZE } from '../iconSizes';
import { DIALOG_SIZE, EditorDialogShell, dialogShellStyles } from './EditorDialogShell';
import styles from './RecentFilesDialog.module.css';

function formatOpenedAt(timestamp: number): string {
  const date = new Date(timestamp);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${min}`;
}

export interface RecentFilesDialogProps {
  open: boolean;
  onSelectHandle: (handle: LocalFileHandleLike) => void;
  onClose: () => void;
}

export function RecentFilesDialog({ open, onSelectHandle, onClose }: RecentFilesDialogProps) {
  const app = useEditorApp();
  const [entries, setEntries] = useState<RecentFileRecord[]>([]);
  const supported = isFileSystemAccessSupported();

  useEffect(() => {
    if (!open) return;
    let active = true;
    void app.listRecentFiles().then((list) => {
      if (active) setEntries(list);
    });
    return () => {
      active = false;
    };
  }, [app, open]);

  return (
    <EditorDialogShell
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      title="Recent Files"
      subtitle="Re-open recently saved or opened local project files."
      icon={<Clock size={ICON_SIZE.MD} />}
      size={DIALOG_SIZE.MD}
      dataTestId="recent-files-dialog"
      footerLeft={
        entries.length > 0 ? (
          <button
            type="button"
            className={dialogShellStyles.btnGhost}
            onClick={() => {
              void app.clearRecentFiles().then(() => setEntries([]));
            }}
          >
            Clear List
          </button>
        ) : undefined
      }
      footerRight={
        <button type="button" className={dialogShellStyles.btnSecondary} onClick={onClose}>
          Close
        </button>
      }
    >
      {!supported ? (
        <div className={styles.empty}>
          Recent local file handles require a Chromium-based browser (Chrome / Edge) with File
          System Access API support.
        </div>
      ) : entries.length === 0 ? (
        <div className={styles.empty}>No recent local files yet.</div>
      ) : (
        <div className={styles.list}>
          {entries.map((entry) => {
            const isPkg = isRedgpuPackageFilename(entry.name);
            return (
              <div key={entry.name} className={styles.itemRow}>
                <button
                  type="button"
                  className={styles.itemBtn}
                  onClick={() => {
                    if (!isLocalFileHandleLike(entry.handle)) {
                      app.notify('error', `Invalid file handle for "${entry.name}".`, 'File');
                      return;
                    }
                    onClose();
                    onSelectHandle(entry.handle);
                  }}
                >
                  <span className={styles.itemMain}>
                    {isPkg ? <FileArchive size={ICON_SIZE.SM} /> : <FileJson size={ICON_SIZE.SM} />}
                    <span className={styles.fileName}>{entry.name}</span>
                  </span>
                  <span className={styles.timeLabel}>{formatOpenedAt(entry.openedAt)}</span>
                </button>
                <button
                  type="button"
                  className={styles.removeBtn}
                  title="Remove from recent list"
                  aria-label={`Remove ${entry.name}`}
                  onClick={() => {
                    void app.removeRecentFile(entry.name).then(setEntries);
                  }}
                >
                  <Trash2 size={ICON_SIZE.SM} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </EditorDialogShell>
  );
}
