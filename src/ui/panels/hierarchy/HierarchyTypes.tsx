import {
  Box,
  Circle,
  Film,
  Flashlight,
  Folder,
  GitCommitHorizontal,
  Hexagon,
  Image,
  Layers,
  Lightbulb,
  Package,
  Square,
  Sun,
  Type,
  Video,
  Waves,
} from 'lucide-react';
import type * as RedGPU from 'redgpu';
import {
  GLTF_SUBNODE_ROLE,
  NODE_KIND,
  type GltfSubnodeRole,
  type NodeKind,
} from '../../../editor/core/PrimitiveTypes';
import { ParticleIcon } from '../../components/ParticleIcon';
import styles from './HierarchyPanel.module.css';

export type HierarchyTrisSort = 'none' | 'desc' | 'asc';

export interface HierarchyColumnsConfig {
  showType: boolean;
  showTris: boolean;
  showMaterial: boolean;
  trisSort: HierarchyTrisSort;
}

export const DEFAULT_HIERARCHY_COLUMNS: HierarchyColumnsConfig = Object.freeze({
  showType: false,
  showTris: false,
  showMaterial: true,
  trisSort: 'none',
});

export interface HierarchyTreeEntry {
  node: RedGPU.Display.Mesh;
  id: string;
  parentId: string | null;
  name: string;
  subLabel: string | null;
  nodeKind: NodeKind;
  triangleCount: number;
  isGltfSubnode: boolean;
  gltfSubnodeRole?: GltfSubnodeRole;
  visible: boolean;
  locked: boolean;
  inheritedHidden: boolean;
  inheritedLocked: boolean;
  children: HierarchyTreeEntry[];
}

export function formatHierarchyTypeLabel(entry: HierarchyTreeEntry): string {
  if (entry.isGltfSubnode) {
    if (entry.gltfSubnodeRole === GLTF_SUBNODE_ROLE.JOINT) return 'Joint';
    if (entry.gltfSubnodeRole === GLTF_SUBNODE_ROLE.MESH) return 'Submesh';
    return 'Node';
  }
  const kind = entry.nodeKind;
  if (kind === NODE_KIND.BOX) return 'Box';
  if (kind === NODE_KIND.SPHERE) return 'Sphere';
  if (kind === NODE_KIND.PLANE) return 'Plane';
  if (kind === NODE_KIND.GROUP) return 'Group';
  if (kind === NODE_KIND.DIRECTIONAL_LIGHT) return 'Dir Light';
  if (kind === NODE_KIND.POINT_LIGHT) return 'Pt Light';
  if (kind === NODE_KIND.SPOT_LIGHT) return 'Spot Light';
  if (kind === NODE_KIND.CAMERA) return 'Camera';
  if (kind === NODE_KIND.WATER_LAKE) return 'Water';
  if (kind === NODE_KIND.SPRITE_3D) return 'Sprite';
  if (kind === NODE_KIND.SPRITE_SHEET_3D) return 'Sheet';
  if (kind === NODE_KIND.TEXT_FIELD_3D) return 'Text 3D';
  if (kind === NODE_KIND.PARTICLE_EMITTER) return 'Particle';
  if (kind === NODE_KIND.GLTF_MODEL) return 'GLTF';
  return 'Object';
}

export function formatCompactTriangles(count: number): string {
  if (count <= 0) return '—';
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 10_000) return `${(count / 1000).toFixed(1)}k`;
  if (count >= 1_000) return `${(count / 1000).toFixed(2)}k`;
  return String(count);
}

export function renderHierarchyNodeIcon(entry: HierarchyTreeEntry) {
  if (entry.isGltfSubnode) {
    if (entry.gltfSubnodeRole === GLTF_SUBNODE_ROLE.JOINT) {
      return <GitCommitHorizontal size={14} className={styles.subnodeIcon} />;
    }
    if (entry.gltfSubnodeRole === GLTF_SUBNODE_ROLE.MESH) {
      return <Hexagon size={14} className={styles.subnodeIcon} />;
    }
    return <Layers size={14} className={styles.subnodeIcon} />;
  }
  const kind = entry.nodeKind;
  if (kind === NODE_KIND.SPHERE) return <Circle size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.PLANE) return <Square size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.GROUP) return <Folder size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.DIRECTIONAL_LIGHT) return <Sun size={14} className={styles.lightIcon} />;
  if (kind === NODE_KIND.POINT_LIGHT) return <Lightbulb size={14} className={styles.lightIcon} />;
  if (kind === NODE_KIND.SPOT_LIGHT) return <Flashlight size={14} className={styles.lightIcon} />;
  if (kind === NODE_KIND.CAMERA) return <Video size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.WATER_LAKE) return <Waves size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.SPRITE_3D) return <Image size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.SPRITE_SHEET_3D) return <Film size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.TEXT_FIELD_3D) return <Type size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.PARTICLE_EMITTER) {
    return <ParticleIcon size={14} className={styles.particleIcon} />;
  }
  if (kind === NODE_KIND.GLTF_MODEL) return <Package size={14} className={styles.gltfRootIcon} />;
  return <Box size={14} className={styles.nodeIcon} />;
}
