import { memo } from 'react';
import { ASSET_KIND, type AssetEntry } from '../../../../editor/core/AssetRegistry';
import {
  createDefaultPBRMaterialSnapshot,
  type PBRMaterialSnapshot,
} from '../../../../editor/core/LookDevTypes';
import { AssetSlot } from '../../../components/AssetSlot';
import { NumberScrubber } from '../../../components/NumberScrubber';
import { PropertyRow } from '../../../components/PropertyRow';
import { isNumberModified } from '../../../components/propertyResetUtils';
import styles from '../InspectorPanel.module.css';
import type { MixedFieldMap } from '../multiSelectUtils';
import type { PbrDependencyState } from './pbrDependencyRules';

const DEFAULT_PBR = Object.freeze(createDefaultPBRMaterialSnapshot('#ffffff'));

interface InspectorMaterialMapsTabProps {
  targetId: string;
  pbrState: PBRMaterialSnapshot;
  mixedFields?: MixedFieldMap<PBRMaterialSnapshot>;
  deps: PbrDependencyState;
  textureAssets: AssetEntry[];
  isLocked: boolean;
  onUpdatePbr: (patch: Partial<PBRMaterialSnapshot>, mergeKey?: string) => void;
}

export const InspectorMaterialMapsTab = memo(function InspectorMaterialMapsTab({
  targetId,
  pbrState,
  mixedFields,
  deps,
  textureAssets,
  isLocked,
  onUpdatePbr,
}: InspectorMaterialMapsTabProps) {
  const isUvModified =
    isNumberModified(pbrState.textureOffsetU, DEFAULT_PBR.textureOffsetU) ||
    isNumberModified(pbrState.textureOffsetV, DEFAULT_PBR.textureOffsetV) ||
    isNumberModified(pbrState.textureScaleU, DEFAULT_PBR.textureScaleU) ||
    isNumberModified(pbrState.textureScaleV, DEFAULT_PBR.textureScaleV);

  return (
    <div className={styles.materialTabPanel} role="tabpanel">
      <div className={isUvModified ? `${styles.extCard} ${styles.extCardActive}` : styles.extCard}>
        <div className={styles.extCardHeader}>
          <span className={styles.extCardTitle}>UV Transform</span>
          {deps.uvTransformHint ? (
            <span className={styles.extCardReason}>{deps.uvTransformHint}</span>
          ) : null}
        </div>
        <div className={styles.extCardBody}>
          <PropertyRow
            label="UV Offset"
            isModified={
              Boolean(mixedFields?.textureOffsetU || mixedFields?.textureOffsetV) ||
              isNumberModified(pbrState.textureOffsetU, DEFAULT_PBR.textureOffsetU) ||
              isNumberModified(pbrState.textureOffsetV, DEFAULT_PBR.textureOffsetV)
            }
            resetDisabled={isLocked}
            onReset={() =>
              onUpdatePbr({
                textureOffsetU: DEFAULT_PBR.textureOffsetU,
                textureOffsetV: DEFAULT_PBR.textureOffsetV,
              })
            }
          >
            <div className={styles.uvPairGrid}>
              <NumberScrubber
                label="U"
                value={pbrState.textureOffsetU}
                mixed={Boolean(mixedFields?.textureOffsetU)}
                step={0.05}
                accentColor="var(--ed-axis-x)"
                disabled={isLocked}
                onChange={(val, mk) =>
                  onUpdatePbr(
                    { textureOffsetU: val },
                    mk ? `mat-uv-off-u-${targetId}-${mk}` : undefined
                  )
                }
              />
              <NumberScrubber
                label="V"
                value={pbrState.textureOffsetV}
                mixed={Boolean(mixedFields?.textureOffsetV)}
                step={0.05}
                accentColor="var(--ed-axis-y)"
                disabled={isLocked}
                onChange={(val, mk) =>
                  onUpdatePbr(
                    { textureOffsetV: val },
                    mk ? `mat-uv-off-v-${targetId}-${mk}` : undefined
                  )
                }
              />
            </div>
          </PropertyRow>
          <PropertyRow
            label="UV Scale"
            isModified={
              Boolean(mixedFields?.textureScaleU || mixedFields?.textureScaleV) ||
              isNumberModified(pbrState.textureScaleU, DEFAULT_PBR.textureScaleU) ||
              isNumberModified(pbrState.textureScaleV, DEFAULT_PBR.textureScaleV)
            }
            resetDisabled={isLocked}
            onReset={() =>
              onUpdatePbr({
                textureScaleU: DEFAULT_PBR.textureScaleU,
                textureScaleV: DEFAULT_PBR.textureScaleV,
              })
            }
          >
            <div className={styles.uvPairGrid}>
              <NumberScrubber
                label="U"
                value={pbrState.textureScaleU}
                mixed={Boolean(mixedFields?.textureScaleU)}
                step={0.1}
                accentColor="var(--ed-axis-x)"
                disabled={isLocked}
                onChange={(val, mk) =>
                  onUpdatePbr(
                    { textureScaleU: val },
                    mk ? `mat-uv-scl-u-${targetId}-${mk}` : undefined
                  )
                }
              />
              <NumberScrubber
                label="V"
                value={pbrState.textureScaleV}
                mixed={Boolean(mixedFields?.textureScaleV)}
                step={0.1}
                accentColor="var(--ed-axis-y)"
                disabled={isLocked}
                onChange={(val, mk) =>
                  onUpdatePbr(
                    { textureScaleV: val },
                    mk ? `mat-uv-scl-v-${targetId}-${mk}` : undefined
                  )
                }
              />
            </div>
          </PropertyRow>
        </div>
      </div>

      <PropertyRow
        label="Base Color"
        isModified={
          Boolean(mixedFields?.baseColorTextureId) || pbrState.baseColorTextureId !== null
        }
        resetDisabled={isLocked}
        onReset={() => onUpdatePbr({ baseColorTextureId: null })}
      >
        <AssetSlot
          acceptKind={ASSET_KIND.TEXTURE}
          assetId={pbrState.baseColorTextureId}
          mixed={Boolean(mixedFields?.baseColorTextureId)}
          assets={textureAssets}
          placeholder="None (Drop Texture)"
          disabled={isLocked}
          onChange={(assetId) => onUpdatePbr({ baseColorTextureId: assetId })}
        />
      </PropertyRow>
      <PropertyRow
        label="Normal"
        isModified={Boolean(mixedFields?.normalTextureId) || pbrState.normalTextureId !== null}
        resetDisabled={isLocked}
        onReset={() => onUpdatePbr({ normalTextureId: null })}
      >
        <AssetSlot
          acceptKind={ASSET_KIND.TEXTURE}
          assetId={pbrState.normalTextureId}
          mixed={Boolean(mixedFields?.normalTextureId)}
          assets={textureAssets}
          placeholder="None (Normal)"
          disabled={isLocked}
          onChange={(assetId) => onUpdatePbr({ normalTextureId: assetId })}
        />
      </PropertyRow>
      <PropertyRow
        label="Metal / Rough"
        isModified={
          Boolean(mixedFields?.metallicRoughnessTextureId) ||
          pbrState.metallicRoughnessTextureId !== null
        }
        resetDisabled={isLocked}
        onReset={() => onUpdatePbr({ metallicRoughnessTextureId: null })}
      >
        <AssetSlot
          acceptKind={ASSET_KIND.TEXTURE}
          assetId={pbrState.metallicRoughnessTextureId}
          mixed={Boolean(mixedFields?.metallicRoughnessTextureId)}
          assets={textureAssets}
          placeholder="None (ORM)"
          disabled={isLocked}
          onChange={(assetId) => onUpdatePbr({ metallicRoughnessTextureId: assetId })}
        />
      </PropertyRow>
      <PropertyRow
        label="Occlusion"
        isModified={
          Boolean(mixedFields?.occlusionTextureId) || pbrState.occlusionTextureId !== null
        }
        resetDisabled={isLocked}
        onReset={() => onUpdatePbr({ occlusionTextureId: null })}
      >
        <AssetSlot
          acceptKind={ASSET_KIND.TEXTURE}
          assetId={pbrState.occlusionTextureId}
          mixed={Boolean(mixedFields?.occlusionTextureId)}
          assets={textureAssets}
          placeholder="None (AO)"
          disabled={isLocked}
          onChange={(assetId) => onUpdatePbr({ occlusionTextureId: assetId })}
        />
      </PropertyRow>
      <PropertyRow
        label="Emissive"
        isModified={
          Boolean(mixedFields?.emissiveTextureId) || pbrState.emissiveTextureId !== null
        }
        resetDisabled={isLocked}
        onReset={() => onUpdatePbr({ emissiveTextureId: null })}
      >
        <AssetSlot
          acceptKind={ASSET_KIND.TEXTURE}
          assetId={pbrState.emissiveTextureId}
          mixed={Boolean(mixedFields?.emissiveTextureId)}
          assets={textureAssets}
          placeholder="None (Emissive)"
          disabled={isLocked}
          onChange={(assetId) => onUpdatePbr({ emissiveTextureId: assetId })}
        />
      </PropertyRow>
    </div>
  );
});
