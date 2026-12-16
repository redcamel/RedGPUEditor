import { Pin, PinOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { NodeKind } from '../../../../editor/core/PrimitiveTypes';
import type { GltfSubnodeInspectionInfo } from '../../../../editor/core/RuntimeSimulationTypes';
import { EditorTooltip } from '../../../components/overlays/EditorTooltip';
import { ToggleInput } from '../../../components/inputs/ToggleInput';
import { getNodeKindUiMeta } from '../../../nodeKindMeta';
import styles from '../InspectorPanel.module.css';

export function formatNodeKindLabel(
  nodeKind: NodeKind | undefined,
  gltfSubnodeRole?: string
): string {
  if (gltfSubnodeRole) {
    const cap = gltfSubnodeRole.charAt(0).toUpperCase() + gltfSubnodeRole.slice(1);
    return `GLTF ${cap}`;
  }
  return getNodeKindUiMeta(nodeKind).label;
}

interface InspectorObjectHeaderProps {
  targetId: string;
  selectedCount: number;
  currentName: string;
  revision: number;
  nodeKind: NodeKind | undefined;
  isLocked: boolean;
  isPinned: boolean;
  isVisible: boolean;
  isVisibleMixed?: boolean;
  gltfSubnodeInfo: GltfSubnodeInspectionInfo | null;
  onRename: (name: string) => void;
  onTogglePin: () => void;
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
  isPinned,
  isVisible,
  isVisibleMixed = false,
  gltfSubnodeInfo,
  onRename,
  onTogglePin,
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
                  <span className={styles.breadcrumbCurrent}>{crumb.name}</span>
                ) : (
                  <button
                    type="button"
                    className={styles.breadcrumbItem}
                    onClick={() => onSelectBreadcrumb(crumb.id)}
                  >
                    {crumb.name}
                  </button>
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
              disabled={isLocked}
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
          {!isMultiSelect ? (
            <EditorTooltip content={isPinned ? 'Unpin Inspector' : 'Pin Inspector to this object'}>
              <button
                type="button"
                className={
                  isPinned
                    ? `${styles.sectionActionButton} ${styles.pinButtonActive}`
                    : styles.sectionActionButton
                }
                data-testid="inspector-pin-btn"
                aria-pressed={isPinned}
                aria-label={isPinned ? 'Unpin Inspector' : 'Pin Inspector'}
                onClick={onTogglePin}
              >
                {isPinned ? <PinOff size={12} /> : <Pin size={12} />}
              </button>
            </EditorTooltip>
          ) : null}
          {!isMultiSelect && gltfSubnodeInfo ? (
            <button
              type="button"
              className={styles.sectionActionButton}
              data-testid="gltf-select-root-btn"
              onClick={onSelectGltfRoot}
            >
              <span>Select Root</span>
            </button>
          ) : null}
          {isMultiSelect || gltfSubnodeInfo?.role !== 'joint' ? (
            <ToggleInput
              checked={isVisible}
              mixed={isMultiSelect && isVisibleMixed}
              disabled={isLocked}
              label={isVisible ? 'Visible' : 'Hidden'}
              onChange={onToggleVisibility}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
