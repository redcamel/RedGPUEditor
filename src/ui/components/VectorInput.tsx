import { NumberScrubber } from './NumberScrubber';
import styles from './VectorInput.module.css';

export interface VectorInputProps {
  x: number;
  y: number;
  z: number;
  step?: number;
  onChange: (axis: 'x' | 'y' | 'z', nextValue: number, mergeKey?: string) => void;
}

export function VectorInput({ x, y, z, step = 0.1, onChange }: VectorInputProps) {
  return (
    <div className={styles.grid}>
      <NumberScrubber
        label="X"
        value={x}
        step={step}
        accentColor="var(--ed-axis-x)"
        onChange={(next, mergeKey) => onChange('x', next, mergeKey)}
      />
      <NumberScrubber
        label="Y"
        value={y}
        step={step}
        accentColor="var(--ed-axis-y)"
        onChange={(next, mergeKey) => onChange('y', next, mergeKey)}
      />
      <NumberScrubber
        label="Z"
        value={z}
        step={step}
        accentColor="var(--ed-axis-z)"
        onChange={(next, mergeKey) => onChange('z', next, mergeKey)}
      />
    </div>
  );
}
