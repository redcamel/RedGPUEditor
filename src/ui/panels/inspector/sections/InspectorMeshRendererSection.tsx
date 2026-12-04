import {
  MESH_CULL_MODE,
  type MeshCullMode,
  type MeshRenderStateSnapshot,
} from '../../../../editor/core/PrimitiveTypes';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { PropertyRow } from '../../../components/PropertyRow';
import { SelectInput, type SelectOption } from '../../../components/SelectInput';
import { ToggleInput } from '../../../components/ToggleInput';

const MESH_CULL_MODE_OPTIONS: SelectOption<MeshCullMode>[] = [
  { value: MESH_CULL_MODE.BACK, label: 'Back' },
  { value: MESH_CULL_MODE.FRONT, label: 'Front' },
  { value: MESH_CULL_MODE.NONE, label: 'None (Double-Sided)' },
];

interface InspectorMeshRendererSectionProps {
  meshRenderState: MeshRenderStateSnapshot;
  hasMeshMaterial: boolean;
  isLocked: boolean;
  onUpdateMeshRender: (patch: Partial<MeshRenderStateSnapshot>) => void;
}

export function InspectorMeshRendererSection({
  meshRenderState,
  hasMeshMaterial,
  isLocked,
  onUpdateMeshRender,
}: InspectorMeshRendererSectionProps) {
  return (
    <CollapsibleSection title="Mesh Renderer" defaultOpen={true}>
      {hasMeshMaterial ? (
        <>
          <PropertyRow label="Transparent">
            <ToggleInput
              checked={meshRenderState.transparent}
              disabled={isLocked}
              label={meshRenderState.transparent ? 'Enabled' : 'Opaque'}
              onChange={(checked) => onUpdateMeshRender({ transparent: checked })}
            />
          </PropertyRow>
          <PropertyRow label="Cull Mode">
            <SelectInput
              value={meshRenderState.cullMode}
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
          disabled={isLocked}
          label={meshRenderState.castShadow ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdateMeshRender({ castShadow: checked })}
        />
      </PropertyRow>
      <PropertyRow label="Receive Shadow">
        <ToggleInput
          checked={meshRenderState.receiveShadow}
          disabled={isLocked}
          label={meshRenderState.receiveShadow ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdateMeshRender({ receiveShadow: checked })}
        />
      </PropertyRow>
      <PropertyRow label="Frustum Cull">
        <ToggleInput
          checked={meshRenderState.ignoreFrustumCulling}
          disabled={isLocked}
          label="Ignore Culling"
          onChange={(checked) => onUpdateMeshRender({ ignoreFrustumCulling: checked })}
        />
      </PropertyRow>
    </CollapsibleSection>
  );
}
