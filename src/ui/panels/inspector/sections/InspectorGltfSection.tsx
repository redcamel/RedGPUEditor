import type { GltfInspectionInfo } from '../../../../editor/core/RuntimeSimulationTypes';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { PropertyRow } from '../../../components/PropertyRow';
import { SelectInput } from '../../../components/SelectInput';
import styles from '../InspectorPanel.module.css';

interface InspectorGltfRootSectionProps {
  gltfInfo: GltfInspectionInfo;
  onApplyVariant: (variant: string | null) => void;
  onPlayAnimation: (clipIndex: number | null) => void;
  onSelectSubnode: (nodeId: string) => void;
}

export function InspectorGltfRootSection({
  gltfInfo,
  onApplyVariant,
  onPlayAnimation,
  onSelectSubnode,
}: InspectorGltfRootSectionProps) {
  return (
    <CollapsibleSection title="GLTF Inspector" defaultOpen={true}>
      {gltfInfo.variants.length > 0 ? (
        <PropertyRow label="Variant">
          <SelectInput
            variant="field"
            value={gltfInfo.activeVariant ?? ''}
            options={[
              { value: '', label: 'Default Material' },
              ...gltfInfo.variants.map((v) => ({ value: v, label: v })),
            ]}
            ariaLabel="GLTF Material Variant"
            onChange={(val) => onApplyVariant(val ? val : null)}
          />
        </PropertyRow>
      ) : null}

      <div className={styles.subGroup}>
        <div className={styles.subGroupTitle}>Animations ({gltfInfo.animations.length})</div>
        <div className={styles.infoList}>
          {gltfInfo.animations.length === 0 ? (
            <div className={styles.infoMeta}>No animation clips</div>
          ) : (
            gltfInfo.animations.map((clip) => {
              const isPlaying = gltfInfo.activeAnimationIndex === clip.index;
              return (
                <div key={clip.index} className={styles.infoItemRow}>
                  <span>{clip.name}</span>
                  <button
                    type="button"
                    className={
                      isPlaying
                        ? `${styles.inlineMiniBtn} ${styles.inlineMiniBtnActive}`
                        : styles.inlineMiniBtn
                    }
                    onClick={() => onPlayAnimation(isPlaying ? null : clip.index)}
                  >
                    {isPlaying ? 'Stop' : 'Play'}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className={styles.subGroup}>
        <div className={styles.subGroupTitle}>
          Submeshes ({gltfInfo.submeshes.length}) · Materials ({gltfInfo.materials.length})
        </div>
        <div className={styles.infoList}>
          {gltfInfo.submeshes.slice(0, 48).map((sub, idx) =>
            sub.nodeId ? (
              <button
                key={`${sub.nodeId}-${idx}`}
                type="button"
                className={styles.infoItemButton}
                onClick={() => onSelectSubnode(sub.nodeId as string)}
              >
                <span>{sub.name}</span>
                <span className={styles.infoMeta}>{sub.triangleCount.toLocaleString()} tri</span>
              </button>
            ) : (
              <div key={`${sub.name}-${idx}`} className={styles.infoItemRow}>
                <span>{sub.name}</span>
                <span className={styles.infoMeta}>{sub.triangleCount.toLocaleString()} tri</span>
              </div>
            )
          )}
        </div>
      </div>
    </CollapsibleSection>
  );
}
