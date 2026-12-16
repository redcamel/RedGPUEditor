import { ICON_SIZE } from '../../../iconSizes';
import { ArrowUpRight, GitCommitHorizontal, Hexagon, Square } from 'lucide-react';
import type { GltfJointInspectionInfo } from '../../../../editor/core/RuntimeSimulationTypes';
import { CollapsibleSection } from '../../../components/inputs/CollapsibleSection';
import styles from '../InspectorPanel.module.css';

export interface InspectorJointSectionProps {
  jointInfo: GltfJointInspectionInfo;
  onSelectNode: (nodeId: string) => void;
  onStopAnimation: () => void;
}

function formatCoord(value: number): string {
  const fixed = value.toFixed(2);
  return fixed === '-0.00' ? '0.00' : fixed;
}

export function InspectorJointSection({
  jointInfo,
  onSelectNode,
  onStopAnimation,
}: InspectorJointSectionProps) {
  const indexLabel =
    jointInfo.jointIndex >= 0 && jointInfo.totalJoints > 0
      ? `Joint #${jointInfo.jointIndex} / ${jointInfo.totalJoints}`
      : 'Skeleton Joint';
  const parentJoint = jointInfo.parentJoint;
  const boneLenText =
    jointInfo.boneLength !== null ? `${jointInfo.boneLength.toFixed(2)} m` : null;
  const [wx, wy, wz] = jointInfo.worldPosition;

  return (
    <CollapsibleSection title="Skeleton Joint" defaultOpen={true}>
      <div className={styles.gltfSummaryBar} data-testid="joint-summary-bar">
        <span className={styles.gltfSummaryMetric}>
          {indexLabel} · {jointInfo.isWeighted ? 'Weighted' : 'No Weights'}
        </span>
        {boneLenText ? (
          <span className={styles.gltfSummaryDim} data-testid="joint-bone-length">
            Len {boneLenText}
          </span>
        ) : null}
      </div>

      <div className={styles.infoItemRow} data-testid="joint-world-pos">
        <span className={styles.infoMeta}>World Position</span>
        <span className={styles.gltfMatMeta}>
          X {formatCoord(wx)} · Y {formatCoord(wy)} · Z {formatCoord(wz)}
        </span>
      </div>

      {jointInfo.activeAnimationName ? (
        <div className={styles.infoItemRow} data-testid="joint-anim-warning">
          <span className={styles.infoMeta}>
            Playing &ldquo;{jointInfo.activeAnimationName}&rdquo;
          </span>
          <button
            type="button"
            className={`${styles.inlineMiniBtn} ${styles.inlineMiniBtnActive}`}
            data-testid="joint-stop-anim-btn"
            onClick={onStopAnimation}
          >
            <Square size={ICON_SIZE.XS} />
            <span>Stop</span>
          </button>
        </div>
      ) : null}

      <div className={styles.subGroup}>
        <div className={styles.subGroupTitle}>Parent Joint</div>
        <div className={styles.infoList}>
          {parentJoint ? (
            <button
              type="button"
              className={styles.infoItemButton}
              data-testid="joint-parent-btn"
              onClick={() => onSelectNode(parentJoint.id)}
            >
              <span className={styles.gltfMatRowMain}>
                <GitCommitHorizontal size={12} />
                <span className={styles.gltfSubmeshName}>{parentJoint.name}</span>
              </span>
              <ArrowUpRight size={12} />
            </button>
          ) : (
            <div className={styles.infoMeta}>Root Joint (no parent joint)</div>
          )}
        </div>
      </div>

      {jointInfo.childJoints.length > 0 ? (
        <div className={styles.subGroup}>
          <div className={styles.subGroupTitle}>
            Child Joints ({jointInfo.childJoints.length})
          </div>
          <div className={styles.infoList} data-testid="joint-children-list">
            {jointInfo.childJoints.map((child) => (
              <button
                key={child.id}
                type="button"
                className={styles.infoItemButton}
                onClick={() => onSelectNode(child.id)}
              >
                <span className={styles.gltfMatRowMain}>
                  <GitCommitHorizontal size={12} />
                  <span className={styles.gltfSubmeshName}>{child.name}</span>
                </span>
                <ArrowUpRight size={12} />
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {jointInfo.skinnedMeshes.length > 0 ? (
        <div className={styles.subGroup}>
          <div className={styles.subGroupTitle}>
            Skinned Meshes ({jointInfo.skinnedMeshes.length})
          </div>
          <div className={styles.infoList} data-testid="joint-skinned-meshes-list">
            {jointInfo.skinnedMeshes.map((sm) => (
              <button
                key={sm.id}
                type="button"
                className={styles.infoItemButton}
                onClick={() => onSelectNode(sm.id)}
              >
                <span className={styles.gltfMatRowMain}>
                  <Hexagon size={12} />
                  <span className={styles.gltfSubmeshName}>{sm.name}</span>
                </span>
                <ArrowUpRight size={12} />
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </CollapsibleSection>
  );
}
