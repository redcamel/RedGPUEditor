import { Play, Square } from 'lucide-react';
import { useMemo } from 'react';
import type { GltfInspectionInfo } from '../../../../editor/core/RuntimeSimulationTypes';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { EditorTooltip } from '../../../components/EditorTooltip';
import { PropertyRow } from '../../../components/PropertyRow';
import { SelectInput } from '../../../components/SelectInput';
import styles from '../InspectorPanel.module.css';

interface InspectorGltfRootSectionProps {
  gltfInfo: GltfInspectionInfo;
  onApplyVariant: (variant: string | null) => void;
  onPlayAnimation: (clipIndex: number | null) => void;
  onSelectSubnode: (nodeId: string) => void;
  onSelectSubnodes: (nodeIds: string[]) => void;
}

function formatDim(value: number): string {
  return value >= 10 ? value.toFixed(1) : value.toFixed(2);
}

export function InspectorGltfRootSection({
  gltfInfo,
  onApplyVariant,
  onPlayAnimation,
  onSelectSubnode,
  onSelectSubnodes,
}: InspectorGltfRootSectionProps) {
  const submeshDisplayLabels = useMemo(() => {
    const nameCounts = new Map<string, number>();
    for (let i = 0; i < gltfInfo.submeshes.length; i += 1) {
      const name = gltfInfo.submeshes[i].name;
      nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
    }
    const seenCounts = new Map<string, number>();
    return gltfInfo.submeshes.map((sub) => {
      const total = nameCounts.get(sub.name) ?? 1;
      const seen = seenCounts.get(sub.name) ?? 0;
      seenCounts.set(sub.name, seen + 1);
      if (typeof sub.primitiveIndex === 'number') {
        return `${sub.name} #${sub.primitiveIndex}`;
      }
      if (total > 1) {
        return `${sub.name} #${seen}`;
      }
      return sub.name;
    });
  }, [gltfInfo.submeshes]);

  const dimsText = gltfInfo.boundsSize
    ? `${formatDim(gltfInfo.boundsSize[0])} × ${formatDim(gltfInfo.boundsSize[1])} × ${formatDim(gltfInfo.boundsSize[2])} m`
    : null;

  return (
    <CollapsibleSection title="GLTF Inspector" defaultOpen={true}>
      <div className={styles.gltfSummaryBar} data-testid="gltf-summary-bar">
        <span className={styles.gltfSummaryMetric}>
          {gltfInfo.totalTriangles.toLocaleString()} tris · {gltfInfo.submeshes.length} meshes ·{' '}
          {gltfInfo.materials.length} mats
        </span>
        {dimsText ? <span className={styles.gltfSummaryDim}>{dimsText}</span> : null}
      </div>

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
                  <span className={styles.gltfSubmeshName}>{clip.name}</span>
                  <button
                    type="button"
                    className={
                      isPlaying
                        ? `${styles.inlineMiniBtn} ${styles.inlineMiniBtnActive}`
                        : styles.inlineMiniBtn
                    }
                    onClick={() => onPlayAnimation(isPlaying ? null : clip.index)}
                  >
                    {isPlaying ? <Square size={10} /> : <Play size={10} />}
                    <span>{isPlaying ? 'Stop' : 'Play'}</span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {gltfInfo.materials.length > 0 ? (
        <div className={styles.subGroup}>
          <div className={styles.subGroupTitle}>Materials ({gltfInfo.materials.length})</div>
          <div className={styles.infoList} data-testid="gltf-materials-list">
            {gltfInfo.materials.slice(0, 32).map((mat) => {
              const selectable = mat.submeshNodeIds.length > 0;
              const content = (
                <>
                  <span className={styles.gltfMatRowMain}>
                    <span
                      className={styles.gltfSwatch}
                      style={{ backgroundColor: mat.baseColorHex }}
                    />
                    <span className={styles.gltfMatName}>{mat.name}</span>
                  </span>
                  <span className={styles.gltfMatMeta}>
                    M {mat.metallic.toFixed(1)} · R {mat.roughness.toFixed(1)}
                    {selectable ? ` · ×${mat.submeshNodeIds.length}` : ''}
                  </span>
                </>
              );

              return selectable ? (
                <EditorTooltip
                  key={`${mat.index}-${mat.name}`}
                  content={`Select ${mat.submeshNodeIds.length} submesh(es) using "${mat.name}"`}
                >
                  <button
                    type="button"
                    className={styles.infoItemButton}
                    onClick={() => onSelectSubnodes(mat.submeshNodeIds)}
                  >
                    {content}
                  </button>
                </EditorTooltip>
              ) : (
                <div key={`${mat.index}-${mat.name}`} className={styles.infoItemRow}>
                  {content}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className={styles.subGroup}>
        <div className={styles.subGroupTitle}>Submeshes ({gltfInfo.submeshes.length})</div>
        <div className={styles.infoList} data-testid="gltf-submeshes-list">
          {gltfInfo.submeshes.slice(0, 48).map((sub, idx) => {
            const label = submeshDisplayLabels[idx] ?? sub.name;
            const rowContent = (
              <>
                <EditorTooltip content={label}>
                  <span className={styles.gltfSubmeshName}>{label}</span>
                </EditorTooltip>
                <span className={styles.gltfSubmeshRight}>
                  {sub.materialName ? (
                    <EditorTooltip content={sub.materialName}>
                      <span className={styles.gltfMatTag}>{sub.materialName}</span>
                    </EditorTooltip>
                  ) : null}
                  <span className={styles.infoMeta}>{sub.triangleCount.toLocaleString()} tri</span>
                </span>
              </>
            );
            return sub.nodeId ? (
              <button
                key={`${sub.nodeId}-${idx}`}
                type="button"
                className={styles.infoItemButton}
                onClick={() => onSelectSubnode(sub.nodeId as string)}
              >
                {rowContent}
              </button>
            ) : (
              <div key={`${sub.name}-${idx}`} className={styles.infoItemRow}>
                {rowContent}
              </div>
            );
          })}
        </div>
      </div>
    </CollapsibleSection>
  );
}
