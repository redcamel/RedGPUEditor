import type * as RedGPU from 'redgpu';
import type { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import { linearRgb01ToSrgbHex } from '../core/LookDevTypes';
import {
  GLTF_SUBNODE_ROLE,
  isGltfSubnodeMetadata,
  type EditorNodeMetadata,
} from '../core/PrimitiveTypes';
import type {
  GltfInspectionInfo,
  GltfJointInspectionInfo,
  GltfSubnodeBreadcrumbItem,
  GltfSubnodeInspectionInfo,
} from '../core/RuntimeSimulationTypes';
import { asGltfSubnodeCandidate } from './redgpuInternalTypes';
import { resolveNodeWorldBounds } from './ViewportMarqueeSelector';

const gltfBoundsScratch = new Float32Array(6);

export function inspectGltfRoot(
  mesh: RedGPU.Display.Mesh,
  loader: RedGPU.GLTFLoader,
  nodeMetaMap: WeakMap<object, EditorNodeMetadata>,
  idMap: EditorObjectIdMap
): GltfInspectionInfo {
  const parsedMats = loader.parsingResult?.materials ?? [];
  const matRefToIndex = new Map<object, number>();
  const matNameToIndex = new Map<string, number>();
  const materialNodeIds: string[][] = parsedMats.map((mat, index) => {
    matRefToIndex.set(mat as unknown as object, index);
    if (mat.name && !matNameToIndex.has(mat.name)) {
      matNameToIndex.set(mat.name, index);
    }
    return [];
  });

  const submeshes: GltfInspectionInfo['submeshes'] = [];
  let totalTriangles = 0;

  const walk = (node: object) => {
    const m = node as {
      name?: string;
      geometry?: {
        indexBuffer?: { indexCount?: number };
        vertexBuffer?: { vertexCount?: number };
      };
      material?: { name?: string };
      children?: object[];
    };
    if (node !== mesh && m.geometry) {
      const indices = m.geometry.indexBuffer?.indexCount ?? 0;
      const verts = m.geometry.vertexBuffer?.vertexCount ?? 0;
      const tri = indices > 0 ? Math.round(indices / 3) : Math.round(verts / 3);
      totalTriangles += tri;
      const subMeta = nodeMetaMap.get(node);
      const materialName = subMeta?.gltfMaterialName || m.material?.name || 'DefaultPBR';
      const nodeId = idMap.getId(node) ?? undefined;
      submeshes.push({
        name: m.name || `Submesh_${submeshes.length + 1}`,
        triangleCount: tri,
        materialName,
        primitiveIndex: subMeta?.gltfPrimitiveIndex ?? null,
        nodeId,
        nodePath: subMeta?.gltfNodePath,
      });

      if (nodeId) {
        let matIndex = m.material ? matRefToIndex.get(m.material as unknown as object) : undefined;
        if (matIndex === undefined) {
          matIndex = matNameToIndex.get(materialName);
        }
        if (matIndex !== undefined) {
          materialNodeIds[matIndex].push(nodeId);
        }
      }
    }
    if (Array.isArray(m.children)) {
      for (let i = 0; i < m.children.length; i += 1) {
        walk(m.children[i]);
      }
    }
  };
  walk(mesh);

  let boundsSize: [number, number, number] | null = null;
  if (resolveNodeWorldBounds(mesh, gltfBoundsScratch)) {
    const w = Math.max(0, gltfBoundsScratch[3] - gltfBoundsScratch[0]);
    const h = Math.max(0, gltfBoundsScratch[4] - gltfBoundsScratch[1]);
    const d = Math.max(0, gltfBoundsScratch[5] - gltfBoundsScratch[2]);
    if (w > 1e-4 || h > 1e-4 || d > 1e-4) {
      boundsSize = [w, h, d];
    }
  }

  const materials = parsedMats.map((mat, index) => ({
    index,
    name: mat.name || `Material_${index + 1}`,
    baseColorHex: linearRgb01ToSrgbHex(mat.baseColorFactor ?? [1, 1, 1, 1]),
    metallic: mat.metallicFactor ?? 1,
    roughness: mat.roughnessFactor ?? 1,
    submeshNodeIds: materialNodeIds[index],
  }));

  const variants = [...(loader.materialVariants ?? [])];
  const activeVariant = loader.activeMaterialVariant ?? null;

  const parsedAnims = loader.parsingResult?.animations ?? [];
  const animations = parsedAnims.map((clip, index) => ({
    index,
    name:
      (clip as unknown as { name?: string }).name ||
      (clip as unknown as { clipName?: string }).clipName ||
      `Clip_${index + 1}`,
  }));

  const activeClip = loader.activeAnimations?.[0]?.targetGLTFParsedSingleClip;
  const activeAnimationIndex = activeClip
    ? parsedAnims.findIndex((c) => c === activeClip)
    : -1;

  return {
    totalTriangles,
    boundsSize,
    submeshes,
    materials,
    variants,
    activeVariant,
    animations,
    activeAnimationIndex: activeAnimationIndex >= 0 ? activeAnimationIndex : null,
  };
}

export function inspectGltfSubnode(
  mesh: RedGPU.Display.Mesh,
  nodeMetaMap: WeakMap<object, EditorNodeMetadata>,
  idMap: EditorObjectIdMap,
  findParentContainer: (target: object) => object | null,
  loader?: RedGPU.GLTFLoader
): GltfSubnodeInspectionInfo | null {
  const meta = nodeMetaMap.get(mesh);
  if (!isGltfSubnodeMetadata(meta)) return null;

  const rootNode = idMap.getObject<RedGPU.Display.Mesh>(meta.gltfRootId);
  const rootName = rootNode?.name || 'GLTFModel';
  const breadcrumbs: GltfSubnodeBreadcrumbItem[] = [];
  let current: object | null = mesh;
  let guard = 0;
  while (current && guard < 128) {
    const cid = idMap.getId(current);
    const cname = (current as { name?: string }).name || (cid ? cid.slice(0, 8) : 'Node');
    if (cid) {
      breadcrumbs.push({ id: cid, name: cname });
    }
    if (current === rootNode) break;
    current = findParentContainer(current);
    guard += 1;
  }
  breadcrumbs.reverse();

  let jointInfo: GltfJointInspectionInfo | undefined;
  if (meta.gltfSubnodeRole === GLTF_SUBNODE_ROLE.JOINT) {
    let jointIndex = -1;
    let totalJoints = 0;
    let sawUsedJointsList = false;
    let isWeighted = false;
    const skinnedMeshes: GltfSubnodeBreadcrumbItem[] = [];

    if (rootNode) {
      const walkSkins = (node: object) => {
        const skinInfo = asGltfSubnodeCandidate(node).animationInfo?.skinInfo;
        const joints = skinInfo?.joints;
        if (Array.isArray(joints) && joints.length > 0) {
          const idx = joints.indexOf(mesh);
          if (idx >= 0) {
            if (jointIndex < 0) {
              jointIndex = idx;
              totalJoints = joints.length;
            }
            const used = skinInfo?.usedJoints;
            if (Array.isArray(used)) {
              sawUsedJointsList = true;
              if (used.includes(idx)) {
                isWeighted = true;
              }
            }
            const mid = idMap.getId(node);
            if (mid) {
              const mname = (node as { name?: string }).name || mid.slice(0, 8);
              skinnedMeshes.push({ id: mid, name: mname });
            }
          }
        }
        const children = (node as { children?: object[] }).children;
        if (Array.isArray(children)) {
          for (let i = 0; i < children.length; i += 1) {
            walkSkins(children[i]);
          }
        }
      };
      walkSkins(rootNode);
    }

    if (!sawUsedJointsList) {
      isWeighted = true;
    }

    const readWorldPos = (target: object): [number, number, number] => {
      const mat = asGltfSubnodeCandidate(target).modelMatrix;
      if (mat && mat.length >= 15) {
        const x = Number.isFinite(mat[12]) ? mat[12] : 0;
        const y = Number.isFinite(mat[13]) ? mat[13] : 0;
        const z = Number.isFinite(mat[14]) ? mat[14] : 0;
        return [x, y, z];
      }
      const pos = target as { x?: number; y?: number; z?: number };
      return [
        typeof pos.x === 'number' && Number.isFinite(pos.x) ? pos.x : 0,
        typeof pos.y === 'number' && Number.isFinite(pos.y) ? pos.y : 0,
        typeof pos.z === 'number' && Number.isFinite(pos.z) ? pos.z : 0,
      ];
    };
    const worldPosition = readWorldPos(mesh);

    let parentJoint: GltfSubnodeBreadcrumbItem | null = null;
    const parentObj = findParentContainer(mesh);
    if (parentObj) {
      const parentMeta = nodeMetaMap.get(parentObj);
      if (
        isGltfSubnodeMetadata(parentMeta) &&
        parentMeta.gltfSubnodeRole === GLTF_SUBNODE_ROLE.JOINT
      ) {
        const pid = idMap.getId(parentObj);
        if (pid) {
          parentJoint = {
            id: pid,
            name: (parentObj as { name?: string }).name || pid.slice(0, 8),
          };
        }
      }
    }

    const childJoints: GltfSubnodeBreadcrumbItem[] = [];
    let firstChildJointObj: object | null = null;
    const directChildren = (mesh as { children?: object[] }).children;
    if (Array.isArray(directChildren)) {
      for (let i = 0; i < directChildren.length; i += 1) {
        const child = directChildren[i];
        const childMeta = nodeMetaMap.get(child);
        if (
          isGltfSubnodeMetadata(childMeta) &&
          childMeta.gltfSubnodeRole === GLTF_SUBNODE_ROLE.JOINT
        ) {
          const cid = idMap.getId(child);
          if (cid) {
            if (!firstChildJointObj) firstChildJointObj = child;
            childJoints.push({
              id: cid,
              name: (child as { name?: string }).name || cid.slice(0, 8),
            });
          }
        }
      }
    }

    let boneLength: number | null = null;
    if (firstChildJointObj) {
      const childPos = readWorldPos(firstChildJointObj);
      const dx = childPos[0] - worldPosition[0];
      const dy = childPos[1] - worldPosition[1];
      const dz = childPos[2] - worldPosition[2];
      const dist = Math.hypot(dx, dy, dz);
      if (Number.isFinite(dist)) {
        boneLength = dist;
      }
    }

    const activeClip = loader?.activeAnimations?.[0]?.targetGLTFParsedSingleClip as
      | { name?: string }
      | undefined;
    const activeAnimationName = activeClip ? activeClip.name || 'Animation' : null;

    jointInfo = {
      jointIndex,
      totalJoints,
      isWeighted,
      worldPosition,
      boneLength,
      parentJoint,
      childJoints,
      skinnedMeshes,
      activeAnimationName,
    };
  }

  return {
    rootId: meta.gltfRootId,
    rootName,
    nodePath: meta.gltfNodePath,
    role: meta.gltfSubnodeRole,
    breadcrumbs,
    ...(jointInfo ? { jointInfo } : {}),
  };
}
