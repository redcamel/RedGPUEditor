import type { ReactNode } from 'react';
import type { AssetEntry } from '../../../../../editor/core/AssetRegistry';
import {
  createDefaultPBRMaterialSnapshot,
  type EmbeddedPbrTextureLabels,
  type PBRMaterialSnapshot,
  type PbrSamplerChannel,
} from '../../../../../editor/core/LookDevTypes';
import { PanelCard } from '../../../../components/inputs/PanelCard';
import type { MixedFieldMap } from '../../multiSelectUtils';
import type { PbrDependencyState } from './pbrDependencyRules';

export const DEFAULT_PBR_EXT = Object.freeze(createDefaultPBRMaterialSnapshot('#ffffff'));

export interface ExtensionGroupCardProps {
  title: string;
  checked: boolean;
  mixed: boolean;
  disabled: boolean;
  disabledReason?: string;
  onToggle: (checked: boolean) => void;
  children?: ReactNode;
}

export function ExtensionGroupCard({
  title,
  checked,
  mixed,
  disabled,
  disabledReason,
  onToggle,
  children,
}: ExtensionGroupCardProps) {
  const storageKey = `inspector-mat:ext-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <PanelCard
      title={title}
      storageKey={storageKey}
      toggleChecked={checked}
      toggleMixed={mixed}
      toggleDisabled={disabled}
      toggleAriaLabel={`Toggle ${title}`}
      onToggle={onToggle}
      hideBodyWhenDisabled={Boolean(children)}
      meta={disabledReason}
    >
      {children}
    </PanelCard>
  );
}

export interface InspectorPbrExtensionGroupProps {
  targetId: string;
  pbrState: PBRMaterialSnapshot;
  mixedFields?: MixedFieldMap<PBRMaterialSnapshot>;
  embeddedTextures?: EmbeddedPbrTextureLabels;
  deps: PbrDependencyState;
  textureAssets: AssetEntry[];
  unlitDisabled: boolean;
  expandedSamplerChannel: PbrSamplerChannel | null;
  toggleSamplerChannel: (channel: PbrSamplerChannel) => void;
  onUpdatePbr: (patch: Partial<PBRMaterialSnapshot>, mergeKey?: string) => void;
}
