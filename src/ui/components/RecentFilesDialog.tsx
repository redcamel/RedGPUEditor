import { ICON_SIZE } from '../iconSizes';
import { Clock, FileArchive, FileJson, Trash2, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useState } from 'react';
import type { RecentFileRecord } from '../../editor/serialization/AutoSaveStore';
import {
  isFileSystemAccessSupported,
  isLocalFileHandleLike,
  isRedgpuPackageFilename,
  type LocalFileHandleLike,
} from '../../editor/serialization/LocalSceneFileBridge';
import { useEditorApp } from '../EditorAppContext';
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
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.content} data-testid="recent-files-dialog">
          <div className={styles.header}>
            <div>
              <div className={styles.titleRow}>
                <Clock size={16} className={styles.icon} aria-hidden="true" />
                <Dialog.Title className={styles.title}>Recent Files</Dialog.Title>
              </div>
              <Dialog.Description className={styles.description}>
                Re-open recently saved or opened local project files.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button type="button" className={styles.closeBtn} aria-label="Close dialog">
                <X size={14} />
              </button>
            </Dialog.Close>
          </div>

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
                        {isPkg ? <FileArchive size={14} /> : <FileJson size={14} />}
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

          <div className={styles.footer}>
            {entries.length > 0 ? (
              <button
                type="button"
                className={styles.clearBtn}
                onClick={() => {
                  void app.clearRecentFiles().then(() => setEntries([]));
                }}
              >
                Clear List
              </button>
            ) : (
              <span />
            )}
            <button type="button" className={styles.closeFooterBtn} onClick={onClose}>
              Close
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
