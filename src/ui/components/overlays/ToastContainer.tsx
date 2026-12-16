import { ICON_SIZE } from '../../iconSizes';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  EDITOR_EVENT,
  type EditorNotificationLevel,
} from '../../../editor/core/EditorEventBus';
import { useEditorApp } from '../../EditorAppContext';
import { pushToastItem, removeToastItem, type ToastItem } from './toastQueueUtils';
import styles from './ToastContainer.module.css';

function getToneClass(level: EditorNotificationLevel): string {
  if (level === 'success') return styles.toneSuccess;
  if (level === 'warn') return styles.toneWarn;
  if (level === 'error') return styles.toneError;
  return styles.toneInfo;
}

function renderLevelIcon(level: EditorNotificationLevel) {
  if (level === 'success') {
    return (
      <span className={`${styles.icon} ${styles.iconSuccess}`}>
        <CheckCircle2 size={14} />
      </span>
    );
  }
  if (level === 'warn') {
    return (
      <span className={`${styles.icon} ${styles.iconWarn}`}>
        <AlertTriangle size={14} />
      </span>
    );
  }
  if (level === 'error') {
    return (
      <span className={`${styles.icon} ${styles.iconError}`}>
        <AlertCircle size={14} />
      </span>
    );
  }
  return (
    <span className={`${styles.icon} ${styles.iconInfo}`}>
      <Info size={14} />
    </span>
  );
}

export function ToastContainer() {
  const app = useEditorApp();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(1);
  const pausedIdsRef = useRef<Set<number>>(new Set());

  const dismiss = useCallback((id: number) => {
    pausedIdsRef.current.delete(id);
    setToasts((prev) => removeToastItem(prev, id));
  }, []);

  useEffect(() => {
    return app.eventBus.on(EDITOR_EVENT.NOTIFICATION, (payload) => {
      const id = nextIdRef.current;
      nextIdRef.current += 1;
      setToasts((prev) => pushToastItem(prev, payload, id));
    });
  }, [app]);

  useEffect(() => {
    if (toasts.length === 0) return;
    const timers: Array<ReturnType<typeof setTimeout>> = [];
    const now = Date.now();

    for (let i = 0; i < toasts.length; i += 1) {
      const item = toasts[i];
      if (pausedIdsRef.current.has(item.id)) continue;
      const elapsed = now - item.updatedAt;
      const remaining = Math.max(250, item.durationMs - elapsed);
      timers.push(
        setTimeout(() => {
          if (!pausedIdsRef.current.has(item.id)) {
            dismiss(item.id);
          }
        }, remaining)
      );
    }

    return () => {
      for (let i = 0; i < timers.length; i += 1) {
        clearTimeout(timers[i]);
      }
    };
  }, [toasts, dismiss]);

  if (toasts.length === 0) return null;

  return (
    <div
      className={styles.container}
      role="status"
      aria-live="polite"
      data-testid="toast-container"
    >
      {toasts.map((item) => (
        <div
          key={item.id}
          className={`${styles.toast} ${getToneClass(item.level)}`}
          data-testid={`toast-item-${item.level}`}
          onMouseEnter={() => {
            pausedIdsRef.current.add(item.id);
          }}
          onMouseLeave={() => {
            pausedIdsRef.current.delete(item.id);
            setToasts((prev) =>
              prev.map((entry) =>
                entry.id === item.id ? { ...entry, updatedAt: Date.now() } : entry
              )
            );
          }}
        >
          {renderLevelIcon(item.level)}
          <div className={styles.body}>
            {item.source || item.count > 1 ? (
              <div className={styles.headerRow}>
                {item.source ? <span className={styles.source}>{item.source}</span> : null}
                {item.count > 1 ? <span className={styles.countBadge}>×{item.count}</span> : null}
              </div>
            ) : null}
            <div className={styles.message}>{item.message}</div>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            aria-label="Dismiss notification"
            data-testid="toast-close-btn"
            onClick={() => dismiss(item.id)}
          >
            <X size={ICON_SIZE.SM} />
          </button>
        </div>
      ))}
    </div>
  );
}
