import {
  DEFAULT_MESH_RENDER_STATE,
  MESH_CULL_MODE,
  type MeshCullMode,
  type MeshRenderStateSnapshot,
} from '../../../../editor/core/PrimitiveTypes';
import { CollapsibleSection } from '../../../components/inputs/CollapsibleSection';
import { PropertyDivider } from '../../../components/inputs/PropertyDivider';
import { PropertyRow } from '../../../components/inputs/PropertyRow';
import { SelectInput, type SelectOption } from '../../../components/inputs/SelectInput';
import { ToggleInput } from '../../../components/inputs/ToggleInput';
import type { MixedFieldMap } from '../multiSelectUtils';
import styles from '../InspectorPanel.module.css';

const MESH_CULL_MODE_OPTIONS: SelectOption<MeshCullMode>[] = [
  { value: MESH_CULL_MODE.BACK, label: 'Back' },
  { value: MESH_CULL_MODE.FRONT, label: 'Front' },
  { value: MESH_CULL_MODE.NONE, label: 'None (Double-Sided)' },
];

interface InspectorMeshRendererSectionProps {
  meshRenderState: MeshRenderStateSnapshot;
  mixedFields?: MixedFieldMap<MeshRenderStateSnapshot>;
  hasMeshMaterial: boolean;
  isLocked: boolean;
  scopeBadge?: string;
  cullModeOverrideReason?: string | null;
  transparentAutoReason?: string | null;
  onUpdateMeshRender: (patch: Partial<MeshRenderStateSnapshot>) => void;
}

export function InspectorMeshRendererSection({
  meshRenderState,
  mixedFields,
  hasMeshMaterial,
  isLocked,
  scopeBadge,
  cullModeOverrideReason,
  transparentAutoReason,
  onUpdateMeshRender,
}: InspectorMeshRendererSectionProps) {
  return (
    <CollapsibleSection
      title="Mesh Renderer"
      defaultOpen={true}
      headerActions={
        scopeBadge ? <span className={styles.sectionScopeBadge}>{scopeBadge}</span> : undefined
      }
    >
      {hasMeshMaterial ? (
        <>
          <PropertyRow
            label="Transparent"
            isModified={
              Boolean(mixedFields?.transparent) ||
              meshRenderState.transparent !== DEFAULT_MESH_RENDER_STATE.transparent ||
              Boolean(transparentAutoReason)
            }
            resetDisabled={isLocked || Boolean(transparentAutoReason)}
            onReset={() =>
              onUpdateMeshRender({ transparent: DEFAULT_MESH_RENDER_STATE.transparent })
            }
          >
            <ToggleInput
              checked={meshRenderState.transparent || Boolean(transparentAutoReason)}
              mixed={Boolean(mixedFields?.transparent)}
              disabled={isLocked || Boolean(transparentAutoReason)}
              label={
                transparentAutoReason ?? (meshRenderState.transparent ? 'Enabled' : 'Opaque')
              }
              onChange={(checked) => onUpdateMeshRender({ transparent: checked })}
            />
          </PropertyRow>
          <PropertyRow
            label="Cull Mode"
            isModified={
              Boolean(mixedFields?.cullMode) ||
              meshRenderState.cullMode !== DEFAULT_MESH_RENDER_STATE.cullMode
            }
            resetDisabled={isLocked || Boolean(cullModeOverrideReason)}
            disabledReason={cullModeOverrideReason}
            onReset={() => onUpdateMeshRender({ cullMode: DEFAULT_MESH_RENDER_STATE.cullMode })}
          >
            <SelectInput
              value={cullModeOverrideReason ? MESH_CULL_MODE.NONE : meshRenderState.cullMode}
              mixed={Boolean(mixedFields?.cullMode) && !cullModeOverrideReason}
              options={MESH_CULL_MODE_OPTIONS}
              disabled={isLocked || Boolean(cullModeOverrideReason)}
              ariaLabel="Mesh Renderer Cull Mode"
              onChange={(cullMode) => onUpdateMeshRender({ cullMode })}
            />
          </PropertyRow>
          <PropertyDivider />
        </>
      ) : null}
      <PropertyRow
        label="Cast Shadow"
        isModified={
          Boolean(mixedFields?.castShadow) ||
          meshRenderState.castShadow !== DEFAULT_MESH_RENDER_STATE.castShadow
        }
        resetDisabled={isLocked}
        onReset={() => onUpdateMeshRender({ castShadow: DEFAULT_MESH_RENDER_STATE.castShadow })}
      >
        <ToggleInput
          checked={meshRenderState.castShadow}
          mixed={Boolean(mixedFields?.castShadow)}
          disabled={isLocked}
          label={meshRenderState.castShadow ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdateMeshRender({ castShadow: checked })}
        />
      </PropertyRow>
      <PropertyRow
        label="Receive Shadow"
        isModified={
          Boolean(mixedFields?.receiveShadow) ||
          meshRenderState.receiveShadow !== DEFAULT_MESH_RENDER_STATE.receiveShadow
        }
        resetDisabled={isLocked}
        onReset={() =>
          onUpdateMeshRender({ receiveShadow: DEFAULT_MESH_RENDER_STATE.receiveShadow })
        }
      >
        <ToggleInput
          checked={meshRenderState.receiveShadow}
          mixed={Boolean(mixedFields?.receiveShadow)}
          disabled={isLocked}
          label={meshRenderState.receiveShadow ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdateMeshRender({ receiveShadow: checked })}
        />
      </PropertyRow>
      <PropertyDivider />
      <PropertyRow
        label="Frustum Cull"
        isModified={
          Boolean(mixedFields?.ignoreFrustumCulling) ||
          meshRenderState.ignoreFrustumCulling !== DEFAULT_MESH_RENDER_STATE.ignoreFrustumCulling
        }
        resetDisabled={isLocked}
        onReset={() =>
          onUpdateMeshRender({
            ignoreFrustumCulling: DEFAULT_MESH_RENDER_STATE.ignoreFrustumCulling,
          })
        }
      >
        <ToggleInput
          checked={meshRenderState.ignoreFrustumCulling}
          mixed={Boolean(mixedFields?.ignoreFrustumCulling)}
          disabled={isLocked}
          label="Ignore Culling"
          onChange={(checked) => onUpdateMeshRender({ ignoreFrustumCulling: checked })}
        />
      </PropertyRow>
    </CollapsibleSection>
  );
}
