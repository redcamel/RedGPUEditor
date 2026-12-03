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

export function inspectGltfRoot(
  mesh: RedGPU.Display.Mesh,
  loader: RedGPU.GLTFLoader,
  nodeMetaMap: WeakMap<object, EditorNodeMetadata>,
  idMap: EditorObjectIdMap
): GltfInspectionInfo {
  const submeshes: GltfInspectionInfo['submeshes'] = [];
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
      const subMeta = nodeMetaMap.get(node);
      submeshes.push({
        name: m.name || `Submesh_${submeshes.length + 1}`,
        triangleCount: tri,
        materialName: subMeta?.gltfMaterialName || m.material?.name || 'DefaultPBR',
        nodeId: idMap.getId(node) ?? undefined,
        nodePath: subMeta?.gltfNodePath,
      });
    }
    if (Array.isArray(m.children)) {
      for (let i = 0; i < m.children.length; i += 1) {
        walk(m.children[i]);
      }
    }
  };
  walk(mesh);

  const parsedMats = loader.parsingResult?.materials ?? [];
  const materials = parsedMats.map((mat, index) => ({
    index,
    name: mat.name || `Material_${index + 1}`,
    baseColorHex: colorFloatArrayToHex(mat.baseColorFactor ?? [1, 1, 1, 1]),
    metallic: mat.metallicFactor ?? 1,
    roughness: mat.roughnessFactor ?? 1,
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
