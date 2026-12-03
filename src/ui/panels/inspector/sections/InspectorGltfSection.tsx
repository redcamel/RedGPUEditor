import type {
  GltfInspectionInfo,
  GltfSubnodeInspectionInfo,
} from '../../../../editor/core/RuntimeSimulationTypes';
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

interface InspectorGltfSubnodeSectionProps {
  gltfSubnodeInfo: GltfSubnodeInspectionInfo;
}

export function InspectorGltfSubnodeSection({
  gltfSubnodeInfo,
}: InspectorGltfSubnodeSectionProps) {
  return (
    <CollapsibleSection title="GLTF Subnode" defaultOpen={true}>
      <PropertyRow label="Role">
        <span className={styles.valueMono}>{gltfSubnodeInfo.role}</span>
      </PropertyRow>
      <PropertyRow label="Node Path">
        <span className={styles.valueMono} title={gltfSubnodeInfo.nodePath}>
          {gltfSubnodeInfo.nodePath}
        </span>
      </PropertyRow>
      {gltfSubnodeInfo.vertexCount !== null ? (
        <PropertyRow label="Vertices">
          <span className={styles.valueMono}>{gltfSubnodeInfo.vertexCount.toLocaleString()}</span>
        </PropertyRow>
      ) : null}
      {gltfSubnodeInfo.triangleCount !== null ? (
        <PropertyRow label="Triangles">
          <span className={styles.valueMono}>{gltfSubnodeInfo.triangleCount.toLocaleString()}</span>
        </PropertyRow>
      ) : null}
      {gltfSubnodeInfo.materialName ? (
        <>
          <div className={styles.subGroup}>
            <div className={styles.subGroupTitle}>Material Summary</div>
          </div>
          <PropertyRow label="Material">
            <span className={styles.valueMono}>{gltfSubnodeInfo.materialName}</span>
          </PropertyRow>
          {gltfSubnodeInfo.baseColorHex ? (
            <PropertyRow label="Base Color">
              <span className={styles.swatchValueRow}>
                <span
                  className={styles.swatchInline}
                  style={{ backgroundColor: gltfSubnodeInfo.baseColorHex }}
                />
                <span className={styles.valueMono}>{gltfSubnodeInfo.baseColorHex}</span>
              </span>
            </PropertyRow>
          ) : null}
          {gltfSubnodeInfo.metallic !== null ? (
            <PropertyRow label="Metallic">
              <span className={styles.valueMono}>{gltfSubnodeInfo.metallic.toFixed(2)}</span>
            </PropertyRow>
          ) : null}
          {gltfSubnodeInfo.roughness !== null ? (
            <PropertyRow label="Roughness">
              <span className={styles.valueMono}>{gltfSubnodeInfo.roughness.toFixed(2)}</span>
            </PropertyRow>
          ) : null}
          {gltfSubnodeInfo.textureNames.length > 0 ? (
            <PropertyRow label="Textures">
              <span className={styles.valueMono}>{gltfSubnodeInfo.textureNames.join(', ')}</span>
            </PropertyRow>
          ) : null}
        </>
      ) : null}
    </CollapsibleSection>
  );
}
