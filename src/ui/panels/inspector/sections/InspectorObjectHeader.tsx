import { useEffect, useRef, useState } from 'react';
import { NODE_KIND, type NodeKind } from '../../../../editor/core/PrimitiveTypes';
import type { GltfSubnodeInspectionInfo } from '../../../../editor/core/RuntimeSimulationTypes';
import { EditorTooltip } from '../../../components/EditorTooltip';
import { ToggleInput } from '../../../components/ToggleInput';
import styles from '../InspectorPanel.module.css';

const NODE_KIND_LABELS: Record<NodeKind, string> = {
  [NODE_KIND.BOX]: 'Box',
  [NODE_KIND.SPHERE]: 'Sphere',
  [NODE_KIND.PLANE]: 'Plane',
  [NODE_KIND.GROUP]: 'Group',
  [NODE_KIND.POINT_LIGHT]: 'Point Light',
  [NODE_KIND.SPOT_LIGHT]: 'Spot Light',
  [NODE_KIND.DIRECTIONAL_LIGHT]: 'Directional Light',
  [NODE_KIND.CAMERA]: 'Camera',
  [NODE_KIND.GLTF_MODEL]: 'GLTF Model',
  [NODE_KIND.WATER_LAKE]: 'Water Lake',
};

export function formatNodeKindLabel(
  nodeKind: NodeKind | undefined,
  gltfSubnodeRole?: string
): string {
  if (gltfSubnodeRole) {
    const cap = gltfSubnodeRole.charAt(0).toUpperCase() + gltfSubnodeRole.slice(1);
    return `GLTF ${cap}`;
  }
  return NODE_KIND_LABELS[nodeKind ?? NODE_KIND.BOX] ?? 'Object';
}

interface InspectorObjectHeaderProps {
  targetId: string;
  selectedCount: number;
  currentName: string;
  revision: number;
  nodeKind: NodeKind | undefined;
  isLocked: boolean;
  isVisible: boolean;
  isVisibleMixed?: boolean;
  isGltfSubnode: boolean;
  gltfSubnodeInfo: GltfSubnodeInspectionInfo | null;
  onRename: (name: string) => void;
  onToggleVisibility: (visible: boolean) => void;
  onSelectBreadcrumb: (nodeId: string) => void;
  onSelectGltfRoot: () => void;
}

export function InspectorObjectHeader({
  targetId,
  selectedCount,
  currentName,
  revision,
  nodeKind,
  isLocked,
  isVisible,
  isVisibleMixed = false,
  isGltfSubnode,
  gltfSubnodeInfo,
  onRename,
  onToggleVisibility,
  onSelectBreadcrumb,
  onSelectGltfRoot,
}: InspectorObjectHeaderProps) {
  const isMultiSelect = selectedCount > 1;
  const [nameDraft, setNameDraft] = useState(currentName);
  const [isEditingName, setIsEditingName] = useState(false);
  const skipBlurNameRef = useRef(false);

  useEffect(() => {
    if (!isEditingName) {
      setNameDraft(currentName);
    }
  }, [currentName, targetId, revision, isEditingName]);

  const objectBadge = isLocked ? (
    <span className={styles.lockedBadge}>Locked</span>
  ) : !isMultiSelect ? (
    <span className={styles.kindBadge} data-testid="inspector-kind-badge">
      {formatNodeKindLabel(nodeKind, gltfSubnodeInfo?.role)}
    </span>
  ) : null;

  return (
    <div className={styles.objectHeader} data-testid="inspector-object-header">
      {gltfSubnodeInfo && gltfSubnodeInfo.breadcrumbs.length > 0 ? (
        <div
          className={styles.breadcrumbBar}
          data-testid="gltf-subnode-breadcrumb"
        >
          {gltfSubnodeInfo.breadcrumbs.map((crumb, idx) => {
            const isLast = idx === gltfSubnodeInfo.breadcrumbs.length - 1;
            return (
              <span key={crumb.id} className={styles.breadcrumbChunk}>
                {idx > 0 ? <span className={styles.breadcrumbSep}>›</span> : null}
                {isLast ? (
                  <EditorTooltip content={crumb.name}>
                    <span className={styles.breadcrumbCurrent}>{crumb.name}</span>
                  </EditorTooltip>
                ) : (
                  <EditorTooltip content={crumb.name}>
                    <button
                      type="button"
                      className={styles.breadcrumbItem}
                      onClick={() => onSelectBreadcrumb(crumb.id)}
                    >
                      {crumb.name}
                    </button>
                  </EditorTooltip>
                )}
              </span>
            );
          })}
        </div>
      ) : null}

      <div className={styles.objectHeaderRow}>
        {isMultiSelect ? (
          <div className={styles.multiSelectTitle}>Selection ({selectedCount} objects)</div>
        ) : (
          <>
            <input
              type="text"
              className={styles.nameInput}
              disabled={isLocked || isGltfSubnode}
              aria-label="Object Name"
              value={nameDraft}
              onFocus={() => setIsEditingName(true)}
              onChange={(event) => setNameDraft(event.target.value)}
              onBlur={() => {
                setIsEditingName(false);
                if (skipBlurNameRef.current) {
                  skipBlurNameRef.current = false;
                  return;
                }
                onRename(nameDraft);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.currentTarget.blur();
                } else if (event.key === 'Escape') {
                  skipBlurNameRef.current = true;
                  setNameDraft(currentName);
                  event.currentTarget.blur();
                }
              }}
            />
            {objectBadge}
          </>
        )}
      </div>

      <div className={styles.objectMetaRow}>
        {isMultiSelect ? (
          <span className={styles.objectUuid}>{selectedCount} items selected</span>
        ) : (
          <EditorTooltip content={targetId}>
            <span className={styles.objectUuid}>ID {targetId.slice(0, 13)}</span>
          </EditorTooltip>
        )}
        <div className={styles.objectMetaActions}>
          {!isMultiSelect && gltfSubnodeInfo ? (
            <EditorTooltip content={`Select GLTF Root (${gltfSubnodeInfo.rootName})`}>
              <button
                type="button"
                className={styles.sectionActionButton}
                data-testid="gltf-select-root-btn"
                onClick={onSelectGltfRoot}
              >
                <span>Select Root</span>
              </button>
            </EditorTooltip>
          ) : null}
          <ToggleInput
            checked={isVisible}
            mixed={isMultiSelect && isVisibleMixed}
            disabled={isLocked}
            label={isVisible ? 'Visible' : 'Hidden'}
            onChange={onToggleVisibility}
          />
        </div>
      </div>
    </div>
  );
}
