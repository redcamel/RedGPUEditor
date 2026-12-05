import {
  MESH_CULL_MODE,
  type MeshCullMode,
  type MeshRenderStateSnapshot,
} from '../../../../editor/core/PrimitiveTypes';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { PropertyRow } from '../../../components/PropertyRow';
import { SelectInput, type SelectOption } from '../../../components/SelectInput';
import { ToggleInput } from '../../../components/ToggleInput';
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
  onUpdateMeshRender: (patch: Partial<MeshRenderStateSnapshot>) => void;
}

export function InspectorMeshRendererSection({
  meshRenderState,
  mixedFields,
  hasMeshMaterial,
  isLocked,
  scopeBadge,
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
          <PropertyRow label="Transparent">
            <ToggleInput
              checked={meshRenderState.transparent}
              mixed={Boolean(mixedFields?.transparent)}
              disabled={isLocked}
              label={meshRenderState.transparent ? 'Enabled' : 'Opaque'}
              onChange={(checked) => onUpdateMeshRender({ transparent: checked })}
            />
          </PropertyRow>
          <PropertyRow label="Cull Mode">
            <SelectInput
              value={meshRenderState.cullMode}
              mixed={Boolean(mixedFields?.cullMode)}
              options={MESH_CULL_MODE_OPTIONS}
              disabled={isLocked}
              ariaLabel="Mesh Renderer Cull Mode"
              onChange={(cullMode) => onUpdateMeshRender({ cullMode })}
            />
          </PropertyRow>
        </>
      ) : null}
      <PropertyRow label="Cast Shadow">
        <ToggleInput
          checked={meshRenderState.castShadow}
          mixed={Boolean(mixedFields?.castShadow)}
          disabled={isLocked}
          label={meshRenderState.castShadow ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdateMeshRender({ castShadow: checked })}
        />
      </PropertyRow>
      <PropertyRow label="Receive Shadow">
        <ToggleInput
          checked={meshRenderState.receiveShadow}
          mixed={Boolean(mixedFields?.receiveShadow)}
          disabled={isLocked}
          label={meshRenderState.receiveShadow ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdateMeshRender({ receiveShadow: checked })}
        />
      </PropertyRow>
      <PropertyRow label="Frustum Cull">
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
