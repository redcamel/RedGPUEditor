import {
  Box,
  Circle,
  Cone,
  Cylinder,
  Film,
  Flashlight,
  Folder,
  Grid2x2,
  Image,
  Lightbulb,
  Package,
  Pill,
  Square,
  Squircle,
  Sun,
  Torus,
  Type,
  Video,
} from 'lucide-react';
import { NODE_KIND, type NodeKind } from '../editor/core/PrimitiveTypes';
import { ParticleIcon } from './components/previews/ParticleIcon';
import type { LucidePanelIconComponent } from './utils/renderLucideIconSvg';

export const NODE_KIND_FILTER_CATEGORY = Object.freeze({
  MESH: 'mesh',
  LIGHT: 'light',
  CAMERA: 'camera',
  GROUP: 'group',
  UI: 'ui',
} as const);

export type NodeKindFilterCategory =
  (typeof NODE_KIND_FILTER_CATEGORY)[keyof typeof NODE_KIND_FILTER_CATEGORY];

export const NODE_KIND_ICON_TONE = Object.freeze({
  DEFAULT: 'default',
  LIGHT: 'light',
  PARTICLE: 'particle',
  CAMERA: 'camera',
  DISPLAY: 'display',
  TEXT: 'text',
  GLTF: 'gltf',
} as const);

export type NodeKindIconTone =
  (typeof NODE_KIND_ICON_TONE)[keyof typeof NODE_KIND_ICON_TONE];

export interface NodeKindUiMeta {
  label: string;
  createLabel?: string;
  shortLabel: string;
  icon: LucidePanelIconComponent;
  iconTone: NodeKindIconTone;
  filterCategory: NodeKindFilterCategory;
}

export const NODE_KIND_UI_META: Record<NodeKind, NodeKindUiMeta> = Object.freeze({
  [NODE_KIND.BOX]: {
    label: 'Box',
    shortLabel: 'Box',
    icon: Box,
    iconTone: NODE_KIND_ICON_TONE.DEFAULT,
    filterCategory: NODE_KIND_FILTER_CATEGORY.MESH,
  },
  [NODE_KIND.SPHERE]: {
    label: 'Sphere',
    shortLabel: 'Sphere',
    icon: Circle,
    iconTone: NODE_KIND_ICON_TONE.DEFAULT,
    filterCategory: NODE_KIND_FILTER_CATEGORY.MESH,
  },
  [NODE_KIND.PLANE]: {
    label: 'Plane',
    shortLabel: 'Plane',
    icon: Square,
    iconTone: NODE_KIND_ICON_TONE.DEFAULT,
    filterCategory: NODE_KIND_FILTER_CATEGORY.MESH,
  },
  [NODE_KIND.GROUND]: {
    label: 'Ground',
    shortLabel: 'Ground',
    icon: Grid2x2,
    iconTone: NODE_KIND_ICON_TONE.DEFAULT,
    filterCategory: NODE_KIND_FILTER_CATEGORY.MESH,
  },
  [NODE_KIND.CYLINDER]: {
    label: 'Cylinder',
    shortLabel: 'Cylinder',
    icon: Cylinder,
    iconTone: NODE_KIND_ICON_TONE.DEFAULT,
    filterCategory: NODE_KIND_FILTER_CATEGORY.MESH,
  },
  [NODE_KIND.CONE]: {
    label: 'Cone',
    shortLabel: 'Cone',
    icon: Cone,
    iconTone: NODE_KIND_ICON_TONE.DEFAULT,
    filterCategory: NODE_KIND_FILTER_CATEGORY.MESH,
  },
  [NODE_KIND.CAPSULE]: {
    label: 'Capsule',
    shortLabel: 'Capsule',
    icon: Pill,
    iconTone: NODE_KIND_ICON_TONE.DEFAULT,
    filterCategory: NODE_KIND_FILTER_CATEGORY.MESH,
  },
  [NODE_KIND.TORUS]: {
    label: 'Torus',
    shortLabel: 'Torus',
    icon: Torus,
    iconTone: NODE_KIND_ICON_TONE.DEFAULT,
    filterCategory: NODE_KIND_FILTER_CATEGORY.MESH,
  },
  [NODE_KIND.ROUNDED_BOX]: {
    label: 'Rounded Box',
    shortLabel: 'Rnd Box',
    icon: Squircle,
    iconTone: NODE_KIND_ICON_TONE.DEFAULT,
    filterCategory: NODE_KIND_FILTER_CATEGORY.MESH,
  },
  [NODE_KIND.GROUP]: {
    label: 'Group',
    createLabel: 'Empty Group',
    shortLabel: 'Group',
    icon: Folder,
    iconTone: NODE_KIND_ICON_TONE.DEFAULT,
    filterCategory: NODE_KIND_FILTER_CATEGORY.GROUP,
  },
  [NODE_KIND.POINT_LIGHT]: {
    label: 'Point Light',
    shortLabel: 'Pt Light',
    icon: Lightbulb,
    iconTone: NODE_KIND_ICON_TONE.LIGHT,
    filterCategory: NODE_KIND_FILTER_CATEGORY.LIGHT,
  },
  [NODE_KIND.SPOT_LIGHT]: {
    label: 'Spot Light',
    shortLabel: 'Spot Light',
    icon: Flashlight,
    iconTone: NODE_KIND_ICON_TONE.LIGHT,
    filterCategory: NODE_KIND_FILTER_CATEGORY.LIGHT,
  },
  [NODE_KIND.DIRECTIONAL_LIGHT]: {
    label: 'Directional Light',
    shortLabel: 'Dir Light',
    icon: Sun,
    iconTone: NODE_KIND_ICON_TONE.LIGHT,
    filterCategory: NODE_KIND_FILTER_CATEGORY.LIGHT,
  },
  [NODE_KIND.CAMERA]: {
    label: 'Camera',
    shortLabel: 'Camera',
    icon: Video,
    iconTone: NODE_KIND_ICON_TONE.CAMERA,
    filterCategory: NODE_KIND_FILTER_CATEGORY.CAMERA,
  },
  [NODE_KIND.GLTF_MODEL]: {
    label: 'GLTF Model',
    shortLabel: 'GLTF',
    icon: Package,
    iconTone: NODE_KIND_ICON_TONE.GLTF,
    filterCategory: NODE_KIND_FILTER_CATEGORY.MESH,
  },
  [NODE_KIND.SPRITE_3D]: {
    label: 'Sprite 3D',
    shortLabel: 'Sprite',
    icon: Image,
    iconTone: NODE_KIND_ICON_TONE.DISPLAY,
    filterCategory: NODE_KIND_FILTER_CATEGORY.MESH,
  },
  [NODE_KIND.SPRITE_SHEET_3D]: {
    label: 'Sprite Sheet 3D',
    shortLabel: 'Sheet',
    icon: Film,
    iconTone: NODE_KIND_ICON_TONE.DISPLAY,
    filterCategory: NODE_KIND_FILTER_CATEGORY.MESH,
  },
  [NODE_KIND.TEXT_FIELD_3D]: {
    label: 'Text Field 3D',
    createLabel: 'Text 3D',
    shortLabel: 'Text 3D',
    icon: Type,
    iconTone: NODE_KIND_ICON_TONE.TEXT,
    filterCategory: NODE_KIND_FILTER_CATEGORY.MESH,
  },
  [NODE_KIND.PARTICLE_EMITTER]: {
    label: 'Particle',
    createLabel: 'Particle Emitter',
    shortLabel: 'Particle',
    icon: ParticleIcon,
    iconTone: NODE_KIND_ICON_TONE.PARTICLE,
    filterCategory: NODE_KIND_FILTER_CATEGORY.MESH,
  },
  [NODE_KIND.GROUP_2D]: {
    label: 'Group 2D',
    shortLabel: 'Group 2D',
    icon: Folder,
    iconTone: NODE_KIND_ICON_TONE.DEFAULT,
    filterCategory: NODE_KIND_FILTER_CATEGORY.UI,
  },
  [NODE_KIND.SPRITE_2D]: {
    label: 'Sprite 2D',
    shortLabel: 'Sprite 2D',
    icon: Image,
    iconTone: NODE_KIND_ICON_TONE.DISPLAY,
    filterCategory: NODE_KIND_FILTER_CATEGORY.UI,
  },
  [NODE_KIND.SPRITE_SHEET_2D]: {
    label: 'Sprite Sheet 2D',
    shortLabel: 'Sheet 2D',
    icon: Film,
    iconTone: NODE_KIND_ICON_TONE.DISPLAY,
    filterCategory: NODE_KIND_FILTER_CATEGORY.UI,
  },
  [NODE_KIND.TEXT_FIELD_2D]: {
    label: 'Text Field 2D',
    createLabel: 'Text 2D',
    shortLabel: 'Text 2D',
    icon: Type,
    iconTone: NODE_KIND_ICON_TONE.TEXT,
    filterCategory: NODE_KIND_FILTER_CATEGORY.UI,
  },
});

export function getNodeKindUiMeta(kind: NodeKind | undefined): NodeKindUiMeta {
  if (kind && kind in NODE_KIND_UI_META) {
    return NODE_KIND_UI_META[kind];
  }
  return NODE_KIND_UI_META[NODE_KIND.BOX];
}
