import type * as RedGPU from 'redgpu';
import type { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import {
  isGltfSubnodeMetadata,
  type EditorNodeMetadata,
} from '../core/PrimitiveTypes';
import type {
  GltfInspectionInfo,
  GltfSubnodeBreadcrumbItem,
  GltfSubnodeInspectionInfo,
} from '../core/RuntimeSimulationTypes';
import { colorFloatArrayToHex } from '../shader/ShaderUniformUtils';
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
    baseColorHex: colorFloatArrayToHex(mat.baseColorFactor ?? [1, 1, 1, 1]),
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
  findParentContainer: (target: object) => object | null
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

  return {
    rootId: meta.gltfRootId,
    rootName,
    nodePath: meta.gltfNodePath,
    role: meta.gltfSubnodeRole,
    breadcrumbs,
  };
}
