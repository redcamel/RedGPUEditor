import {
  Box,
  Circle,
  Film,
  Flashlight,
  Folder,
  Image,
  Lightbulb,
  Square,
  Sun,
  Type,
  Video,
  Waves,
} from 'lucide-react';
import { NODE_KIND, type NodeKind } from '../editor/core/PrimitiveTypes';
import { ParticleIcon } from './components/ParticleIcon';
import type { LucidePanelIconComponent } from './utils/renderLucideIconSvg';

export interface CreateNodeItemSpec {
  id: string;
  kind: NodeKind;
  label: string;
  icon: LucidePanelIconComponent;
}

export interface CreateNodeGroupSpec {
  id: string;
  label: string;
  items: CreateNodeItemSpec[];
}

export const CREATE_NODE_GROUPS: CreateNodeGroupSpec[] = [
  {
    id: 'primitives',
    label: 'Primitives',
    items: [
      { id: 'create-box', kind: NODE_KIND.BOX, label: 'Box', icon: Box },
      { id: 'create-sphere', kind: NODE_KIND.SPHERE, label: 'Sphere', icon: Circle },
      { id: 'create-plane', kind: NODE_KIND.PLANE, label: 'Plane', icon: Square },
      { id: 'create-group', kind: NODE_KIND.GROUP, label: 'Empty Group', icon: Folder },
    ],
  },
  {
    id: 'display-vfx',
    label: 'Display & VFX',
    items: [
      { id: 'create-sprite-3d', kind: NODE_KIND.SPRITE_3D, label: 'Sprite 3D', icon: Image },
      {
        id: 'create-sprite-sheet-3d',
        kind: NODE_KIND.SPRITE_SHEET_3D,
        label: 'Sprite Sheet 3D',
        icon: Film,
      },
      { id: 'create-text-field-3d', kind: NODE_KIND.TEXT_FIELD_3D, label: 'Text 3D', icon: Type },
      {
        id: 'create-particle-emitter',
        kind: NODE_KIND.PARTICLE_EMITTER,
        label: 'Particle Emitter',
        icon: ParticleIcon,
      },
    ],
  },
  {
    id: 'environment',
    label: 'Environment',
    items: [
      { id: 'create-water', kind: NODE_KIND.WATER_LAKE, label: 'Water (Lake)', icon: Waves },
    ],
  },
  {
    id: 'lights-camera',
    label: 'Lights & Camera',
    items: [
      {
        id: 'create-point-light',
        kind: NODE_KIND.POINT_LIGHT,
        label: 'Point Light',
        icon: Lightbulb,
      },
      {
        id: 'create-spot-light',
        kind: NODE_KIND.SPOT_LIGHT,
        label: 'Spot Light',
        icon: Flashlight,
      },
      {
        id: 'create-dir-light',
        kind: NODE_KIND.DIRECTIONAL_LIGHT,
        label: 'Directional Light',
        icon: Sun,
      },
      { id: 'create-camera', kind: NODE_KIND.CAMERA, label: 'Camera', icon: Video },
    ],
  },
];
