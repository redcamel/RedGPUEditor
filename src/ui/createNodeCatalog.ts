import { NODE_KIND, type NodeKind } from '../editor/core/PrimitiveTypes';
import { NODE_KIND_UI_META } from './nodeKindMeta';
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

function createItem(id: string, kind: NodeKind): CreateNodeItemSpec {
  const meta = NODE_KIND_UI_META[kind];
  return {
    id,
    kind,
    label: meta.createLabel ?? meta.label,
    icon: meta.icon,
  };
}

export const CREATE_NODE_GROUPS: CreateNodeGroupSpec[] = [
  {
    id: 'primitives',
    label: 'Primitives',
    items: [
      createItem('create-box', NODE_KIND.BOX),
      createItem('create-rounded-box', NODE_KIND.ROUNDED_BOX),
      createItem('create-sphere', NODE_KIND.SPHERE),
      createItem('create-cylinder', NODE_KIND.CYLINDER),
      createItem('create-cone', NODE_KIND.CONE),
      createItem('create-capsule', NODE_KIND.CAPSULE),
      createItem('create-torus', NODE_KIND.TORUS),
      createItem('create-plane', NODE_KIND.PLANE),
      createItem('create-ground', NODE_KIND.GROUND),
      createItem('create-group', NODE_KIND.GROUP),
    ],
  },
  {
    id: 'display-vfx',
    label: 'Display & VFX',
    items: [
      createItem('create-sprite-3d', NODE_KIND.SPRITE_3D),
      createItem('create-sprite-sheet-3d', NODE_KIND.SPRITE_SHEET_3D),
      createItem('create-text-field-3d', NODE_KIND.TEXT_FIELD_3D),
      createItem('create-particle-emitter', NODE_KIND.PARTICLE_EMITTER),
    ],
  },
  {
    id: 'ui-2d',
    label: '2D UI (View2D)',
    items: [
      createItem('create-group-2d', NODE_KIND.GROUP_2D),
      createItem('create-sprite-2d', NODE_KIND.SPRITE_2D),
      createItem('create-sprite-sheet-2d', NODE_KIND.SPRITE_SHEET_2D),
      createItem('create-text-field-2d', NODE_KIND.TEXT_FIELD_2D),
    ],
  },
  {
    id: 'lights-camera',
    label: 'Lights & Camera',
    items: [
      createItem('create-point-light', NODE_KIND.POINT_LIGHT),
      createItem('create-spot-light', NODE_KIND.SPOT_LIGHT),
      createItem('create-dir-light', NODE_KIND.DIRECTIONAL_LIGHT),
      createItem('create-camera', NODE_KIND.CAMERA),
    ],
  },
];

export const CREATE_3D_NODE_GROUPS: CreateNodeGroupSpec[] = CREATE_NODE_GROUPS.filter(
  (group) => group.id !== 'ui-2d'
);
