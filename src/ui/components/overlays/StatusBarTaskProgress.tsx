import { Loader2 } from 'lucide-react';
import { useBackgroundTasks } from '../../hooks/useEditorState';
import styles from './StatusBarTaskProgress.module.css';

export function StatusBarTaskProgress() {
  const tasks = useBackgroundTasks();
  if (tasks.length === 0) return null;

  const active = tasks[tasks.length - 1];
  const extraCount = tasks.length - 1;
  const hasDeterminate = active.total !== null && active.total > 0;
  const percent = hasDeterminate
    ? Math.max(0, Math.min(100, Math.round((active.completed / (active.total ?? 1)) * 100)))
    : null;

  return (
    <div
      className={styles.container}
      role="status"
      aria-live="polite"
      data-testid="status-task-progress"
    >
      <Loader2 size={12} className={styles.spinner} aria-hidden="true" />
      <span className={styles.label}>{active.label}</span>
      {hasDeterminate ? (
        <span className={styles.count}>
          ({active.completed}/{active.total})
        </span>
      ) : null}
      {active.detail ? (
        <span className={styles.detail} title={active.detail}>
          {active.detail}
        </span>
      ) : null}
      <div className={styles.barTrack} aria-hidden="true">
        {percent !== null ? (
          <div className={styles.barFill} style={{ width: `${percent}%` }} />
        ) : (
          <div className={styles.barIndeterminate} />
        )}
      </div>
      {extraCount > 0 ? <span className={styles.extraBadge}>+{extraCount}</span> : null}
    </div>
  );
}
