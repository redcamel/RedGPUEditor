import {
  Box,
  Circle,
  Folder,
  GitCommitHorizontal,
  Hexagon,
  Layers,
  Lightbulb,
  Package,
  Sparkles,
  Square,
  Sun,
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
import styles from './HierarchyPanel.module.css';

export interface HierarchyTreeEntry {
  node: RedGPU.Display.Mesh;
  id: string;
  parentId: string | null;
  name: string;
  subLabel: string | null;
  nodeKind: NodeKind;
  isGltfSubnode: boolean;
  gltfSubnodeRole?: GltfSubnodeRole;
  visible: boolean;
  locked: boolean;
  inheritedHidden: boolean;
  inheritedLocked: boolean;
  children: HierarchyTreeEntry[];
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
  if (kind === NODE_KIND.DIRECTIONAL_LIGHT) return <Sun size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.POINT_LIGHT || kind === NODE_KIND.SPOT_LIGHT) {
    return <Lightbulb size={14} className={styles.nodeIcon} />;
  }
  if (kind === NODE_KIND.CAMERA) return <Video size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.PARTICLE_EMITTER) return <Sparkles size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.WATER_LAKE) return <Waves size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.GLTF_MODEL) return <Package size={14} className={styles.gltfRootIcon} />;
  return <Box size={14} className={styles.nodeIcon} />;
}
