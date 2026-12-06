import { RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import { ToggleInput } from '../../../components/ToggleInput';
import styles from '../RenderingPanel.module.css';

export interface BuiltInEffectCardProps {
  title: string;
  enabled: boolean;
  isModified: boolean;
  onToggle: (checked: boolean) => void;
  onReset: () => void;
  children: ReactNode;
}

export function BuiltInEffectCard({
  title,
  enabled,
  isModified,
  onToggle,
  onReset,
  children,
}: BuiltInEffectCardProps) {
  return (
    <div className={enabled ? `${styles.card} ${styles.cardActive}` : styles.card}>
      <div
        className={
          enabled ? styles.cardHeader : `${styles.cardHeader} ${styles.cardHeaderCollapsed}`
        }
      >
        <div className={styles.cardHeaderLead}>
          <ToggleInput checked={enabled} ariaLabel={`Toggle ${title}`} onChange={onToggle} />
          <span className={styles.cardTitle}>{title}</span>
        </div>
        {enabled && isModified ? (
          <button
            type="button"
            className={styles.cardResetBtn}
            title={`Reset ${title}`}
            aria-label={`Reset ${title}`}
            onClick={onReset}
          >
            <RotateCcw size={12} />
          </button>
        ) : null}
      </div>
      {enabled ? <div className={styles.cardBody}>{children}</div> : null}
    </div>
  );
}
