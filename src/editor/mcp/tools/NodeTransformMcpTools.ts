import type { NodeKind } from '../../core/PrimitiveTypes';
import type { DropPlacement } from '../../core/commands/ReparentCommand';
import type { TransformSnapshot } from '../../core/commands/SetTransformCommand';
import type { McpToolHost, McpToolModule } from '../McpHostTypes';
import type { McpToolDeclaration, McpToolResult } from '../McpTypes';
import {
  CREATABLE_NODE_KINDS,
  asHexColor,
  asString,
  asStringArray,
  asVec3,
  importAssetFromUrl,
  isFiniteNumber,
  isRecord,
  mergePbrSnapshotFromArgs,
  parseSceneLite,
  pickMeshRenderStatePatch,
  type SerializedNodeLite,
} from '../McpValidation';

const VALID_PLACEMENTS: DropPlacement[] = ['inside', 'before', 'after'];
const MAX_BATCH_CREATE_ITEMS = 100;
const MAX_BATCH_UPDATE_ITEMS = 100;

export function createNodeTransformMcpTools(host: McpToolHost): McpToolModule {
  const declarations: McpToolDeclaration[] = [
    {
      name: 'create_node',
      description:
        'Creates a new 3D primitive, light, camera, group, 3D/2D sprite, sprite sheet, 3D/2D text, particle emitter, 2D group, or GLTF asset instance. Primitive defaults: box(1x1x1), roundedBox(1x1x1 r=0.1, uniform scale recommended; use box for large slabs/walls), sphere(r=0.75), cylinder(d=1 h=1 Y-up), cone(d=1 h=1 Y-up), capsule(r=0.35 h=0.8 Y-up), torus(XZ horizontal plane r=0.5 tube=0.18), plane(2x2), ground(10x10).',
      parameters: {
        type: 'object',
        properties: {
          kind: {
            type: 'string',
            description: 'Node kind to create (or "gltfModel" with assetId).',
            enum: [...CREATABLE_NODE_KINDS, 'gltfModel'],
          },
          assetId: {
            type: 'string',
            description: 'Optional GLTF asset ID from list_assets when kind is "gltfModel".',
          },
          name: { type: 'string', description: 'Optional display name for the new node.' },
          parentId: { type: 'string', description: 'Optional parent node ID.' },
          position: {
            type: 'array',
            description: 'Optional [x, y, z] position in meters (3D nodes).',
            items: { type: 'number' },
          },
          rotation: {
            type: 'array',
            description: 'Optional [rx, ry, rz] Euler rotation in degrees (3D nodes).',
            items: { type: 'number' },
          },
          scale: {
            type: 'array',
            description: 'Optional [sx, sy, sz] scale (3D nodes).',
            items: { type: 'number' },
          },
        },
        required: ['kind'],
      },
    },
    {
      name: 'batch_create_nodes',
      description:
        'Creates multiple scene nodes (up to 100) in a single MCP call with optional refId/parentRef hierarchy linking, transform, inline PBR material (including pbrPatch for transmission/clearcoat/doubleSided), and meshRenderState. Primitive defaults: box(1x1x1), roundedBox(1x1x1 r=0.1, uniform scale recommended; use box for large slabs/walls), sphere(r=0.75), cylinder/cone(d=1 h=1 Y-up), capsule(r=0.35 h=0.8 Y-up), torus(XZ horizontal plane r=0.5 tube=0.18).',
      parameters: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            description:
              'Ordered list of node specs (max 100). Each item object may specify refId, parentRef (referencing an earlier item in this batch), parentId, kind, assetId, name, position, rotation, scale, inline PBR fields (baseColorHex, metallic, roughness, opacity, emissiveColorHex, emissiveStrength, baseColorTextureId, baseColorTextureUrl, baseColorTextureName, textureScaleU, textureScaleV, pbrPatch), and meshRenderState ({ castShadow, receiveShadow, cullMode, transparent, ignoreFrustumCulling }).',
            items: { type: 'object' },
          },
        },
        required: ['items'],
      },
    },
    {
      name: 'batch_update_nodes',
      description:
        'Updates heterogeneous properties (name, transform, visibility, PBR material/pbrPatch, meshRenderState, sharedMaterialId) across up to 100 existing scene nodes in a single MCP call (all Undoable).',
      parameters: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            description:
              'List of per-node update specs (max 100). Each item requires nodeId and may include name, position, rotation, scale, visible, sharedMaterialId, inline PBR fields or pbrPatch, and meshRenderState.',
            items: { type: 'object' },
          },
        },
        required: ['items'],
      },
    },
    {
      name: 'delete_nodes',
      description:
        'Deletes one or more scene nodes by ID safely (Undoable; automatically deduplicates descendants).',
      parameters: {
        type: 'object',
        properties: {
          nodeIds: {
            type: 'array',
            description: 'Array of node IDs to delete.',
            items: { type: 'string' },
          },
        },
        required: ['nodeIds'],
      },
    },
    {
      name: 'select_nodes',
      description: 'Updates the current viewport selection to the given node IDs.',
      parameters: {
        type: 'object',
        properties: {
          nodeIds: {
            type: 'array',
            description: 'Array of node IDs to select (empty array clears selection).',
            items: { type: 'string' },
          },
        },
        required: ['nodeIds'],
      },
    },
    {
      name: 'set_transform',
      description: 'Updates position, rotation (degrees), and/or scale of a 3D node (Undoable).',
      parameters: {
        type: 'object',
        properties: {
          nodeId: { type: 'string', description: 'Target node ID.' },
          position: {
            type: 'array',
            description: '[x, y, z] in meters.',
            items: { type: 'number' },
          },
          rotation: {
            type: 'array',
            description: '[rx, ry, rz] in degrees.',
            items: { type: 'number' },
          },
          scale: {
            type: 'array',
            description: '[sx, sy, sz] scale factors.',
            items: { type: 'number' },
          },
        },
        required: ['nodeId'],
      },
    },
    {
      name: 'reparent_node',
      description:
        'Moves a node in the hierarchy relative to targetId (or root when targetId omitted).',
      parameters: {
        type: 'object',
        properties: {
          nodeId: { type: 'string', description: 'Source node ID to move.' },
          targetId: { type: 'string', description: 'Target node ID (omit for scene root).' },
          placement: {
            type: 'string',
            description: 'Placement relative to targetId.',
            enum: VALID_PLACEMENTS,
          },
          keepWorldTransform: {
            type: 'boolean',
            description: 'Preserve world transform during reparenting (default true).',
          },
        },
        required: ['nodeId'],
      },
    },
    {
      name: 'set_node_visibility',
      description:
        'Shows or hides one node (nodeId) or multiple nodes in a single Undo step (nodeIds).',
      parameters: {
        type: 'object',
        properties: {
          nodeId: { type: 'string', description: 'Single target node ID.' },
          nodeIds: {
            type: 'array',
            description: 'Optional multiple node IDs for single-step batch visibility update.',
            items: { type: 'string' },
          },
          visible: { type: 'boolean', description: 'true to show, false to hide.' },
        },
        required: ['visible'],
      },
    },
    {
      name: 'manage_nodes',
      description:
        'Performs node lifecycle operations: rename, duplicate, group, set_locked, set_scale_locked, or reset_transform (all Undoable).',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: [
              'rename',
              'duplicate',
              'group',
              'set_locked',
              'set_scale_locked',
              'reset_transform',
            ],
            description: 'Node operation to execute.',
          },
          nodeId: { type: 'string', description: 'Target node ID (for rename or set_locked).' },
          nodeIds: {
            type: 'array',
            description: 'Target node IDs (for duplicate, group, set_scale_locked, reset_transform).',
            items: { type: 'string' },
          },
          name: { type: 'string', description: 'New display name for rename.' },
          locked: { type: 'boolean', description: 'Lock state for set_locked or set_scale_locked.' },
        },
        required: ['action'],
      },
    },
  ];

  const createSingleNode = async (
    args: Record<string, unknown>,
    resolvedParentId: string | null,
    urlCache?: Map<string, string>
  ): Promise<
    | {
        ok: true;
        id: string;
        kind: string;
        name: string;
        parentId: string | null;
      }
    | { ok: false; error: string }
  > => {
    const assetId = asString(args.assetId);
    const kind = asString(args.kind) as NodeKind | 'gltfModel' | null;
    let createdId: string | null = null;
    let resolvedKind: string = kind ?? 'gltfModel';

    if (kind === 'gltfModel' || assetId) {
      if (!assetId) {
        return { ok: false, error: 'assetId (from list_assets) is required for gltfModel.' };
      }
      createdId = await host.instantiateGltfAsset(assetId);
      resolvedKind = 'gltfModel';
      if (!createdId) {
        return { ok: false, error: `Failed to instantiate GLTF asset "${assetId}".` };
      }
      if (resolvedParentId) {
        host.reparentRelative(createdId, resolvedParentId, 'inside', false);
      }
    } else {
      if (!kind || !CREATABLE_NODE_KINDS.includes(kind)) {
        return {
          ok: false,
          error: `Invalid node kind. Allowed: ${CREATABLE_NODE_KINDS.join(', ')}, gltfModel`,
        };
      }
      createdId = host.addNode(kind, resolvedParentId);
      if (!createdId) {
        return { ok: false, error: `Failed to create node of kind "${kind}".` };
      }
    }

    const name = asString(args.name);
    if (name) {
      host.renameObject(createdId, name);
    }
    const pos = asVec3(args.position);
    const rot = asVec3(args.rotation);
    const scale = asVec3(args.scale);
    const shouldZeroGroupOrigin = resolvedKind === 'group' && !pos;
    if (pos || rot || scale || shouldZeroGroupOrigin) {
      const current = host.getObjectTransform(createdId);
      if (current) {
        const needsGroupReset =
          shouldZeroGroupOrigin && (current.x !== 0 || current.y !== 0 || current.z !== 0);
        if (pos || rot || scale || needsGroupReset) {
          host.setObjectTransform(createdId, {
            x: pos ? pos[0] : needsGroupReset ? 0 : current.x,
            y: pos ? pos[1] : needsGroupReset ? 0 : current.y,
            z: pos ? pos[2] : needsGroupReset ? 0 : current.z,
            rotationX: rot ? rot[0] : current.rotationX,
            rotationY: rot ? rot[1] : current.rotationY,
            rotationZ: rot ? rot[2] : current.rotationZ,
            scaleX: scale ? scale[0] : current.scaleX,
            scaleY: scale ? scale[1] : current.scaleY,
            scaleZ: scale ? scale[2] : current.scaleZ,
          });
        }
      }
    }

    const applyInlinePbr = async (
      nodeId: string,
      spec: Record<string, unknown>,
      cache?: Map<string, string>
    ): Promise<boolean> => {
      const hasInlinePbr =
        isRecord(spec.pbrPatch) ||
        isRecord(spec.patch) ||
        asHexColor(spec.baseColorHex) !== null ||
        asHexColor(spec.emissiveColorHex) !== null ||
        isFiniteNumber(spec.metallic) ||
        isFiniteNumber(spec.roughness) ||
        isFiniteNumber(spec.opacity) ||
        isFiniteNumber(spec.emissiveStrength) ||
        asString(spec.baseColorTextureUrl) !== null ||
        spec.baseColorTextureId === null ||
        asString(spec.baseColorTextureId) !== null ||
        (isFiniteNumber(spec.textureScaleU) && spec.textureScaleU > 0) ||
        (isFiniteNumber(spec.textureScaleV) && spec.textureScaleV > 0);
      if (!hasInlinePbr) return false;
      const currentMat = host.getPBRMaterialState(nodeId);
      if (!currentMat) return false;

      const nextMat = mergePbrSnapshotFromArgs(currentMat, spec);
      const texUrl = asString(spec.baseColorTextureUrl);
      if (texUrl) {
        const cachedId = cache?.get(texUrl);
        if (cachedId) {
          nextMat.baseColorTextureId = cachedId;
        } else {
          const imported = await importAssetFromUrl(
            host,
            texUrl,
            asString(spec.baseColorTextureName)
          );
          if (imported.ok) {
            nextMat.baseColorTextureId = imported.assetId;
            cache?.set(texUrl, imported.assetId);
          }
        }
      }
      return host.setPBRMaterialState(nodeId, nextMat);
    };

    await applyInlinePbr(createdId, args, urlCache);

    if (isRecord(args.meshRenderState) && host.setMeshRenderState) {
      const renderPatch = pickMeshRenderStatePatch(args.meshRenderState);
      if (Object.keys(renderPatch).length > 0) {
        host.setMeshRenderState(createdId, renderPatch);
      }
    }

    return {
      ok: true,
      id: createdId,
      kind: resolvedKind,
      name: name ?? createdId,
      parentId: resolvedParentId,
    };
  };

  const handlers: Record<
    string,
    (args: Record<string, unknown>) => McpToolResult | Promise<McpToolResult>
  > = {
    create_node: async (args) => {
      const result = await createSingleNode(args, asString(args.parentId));
      if (!result.ok) {
        return { ok: false, error: result.error };
      }
      return {
        ok: true,
        data: {
          id: result.id,
          kind: result.kind,
          name: result.name,
          transform: host.getObjectTransform(result.id),
          transform2D: host.getTransform2DState ? host.getTransform2DState(result.id) : null,
        },
      };
    },

    batch_create_nodes: async (args) => {
      if (!Array.isArray(args.items) || args.items.length === 0) {
        return { ok: false, error: 'items (non-empty array) is required.' };
      }
      if (args.items.length > MAX_BATCH_CREATE_ITEMS) {
        return {
          ok: false,
          error: `items length (${args.items.length}) exceeds maximum limit of ${MAX_BATCH_CREATE_ITEMS}.`,
        };
      }

      const refToNodeId = new Map<string, string>();
      const urlCache = new Map<string, string>();
      const created: Array<{
        index: number;
        refId: string | null;
        id: string;
        kind: string;
        name: string;
        parentId: string | null;
      }> = [];
      const errors: Array<{ index: number; refId: string | null; error: string }> = [];

      for (let i = 0; i < args.items.length; i += 1) {
        const rawItem = args.items[i];
        if (!isRecord(rawItem)) {
          errors.push({ index: i, refId: null, error: 'Item must be an object.' });
          continue;
        }
        const refId = asString(rawItem.refId);
        const parentRef = asString(rawItem.parentRef);
        let parentId = asString(rawItem.parentId);
        if (parentRef) {
          const resolvedRef = refToNodeId.get(parentRef);
          if (!resolvedRef) {
            errors.push({
              index: i,
              refId,
              error: `Unknown parentRef "${parentRef}" (must match an earlier created item's refId).`,
            });
            continue;
          }
          parentId = resolvedRef;
        }

        const single = await createSingleNode(rawItem, parentId, urlCache);
        if (!single.ok) {
          errors.push({ index: i, refId, error: single.error });
          continue;
        }
        if (refId) {
          refToNodeId.set(refId, single.id);
        }
        created.push({
          index: i,
          refId,
          id: single.id,
          kind: single.kind,
          name: single.name,
          parentId: single.parentId,
        });
      }

      if (created.length === 0) {
        return {
          ok: false,
          error: errors[0]?.error ?? 'No nodes were created.',
          data: { created, errors, createdCount: 0, errorCount: errors.length },
        };
      }
      return {
        ok: true,
        data: {
          created,
          errors,
          createdCount: created.length,
          errorCount: errors.length,
        },
      };
    },

    batch_update_nodes: async (args) => {
      if (!Array.isArray(args.items) || args.items.length === 0) {
        return { ok: false, error: 'items (non-empty array) is required.' };
      }
      if (args.items.length > MAX_BATCH_UPDATE_ITEMS) {
        return {
          ok: false,
          error: `items length (${args.items.length}) exceeds maximum limit of ${MAX_BATCH_UPDATE_ITEMS}.`,
        };
      }

      const urlCache = new Map<string, string>();
      const updated: Array<{ index: number; nodeId: string; applied: string[] }> = [];
      const errors: Array<{ index: number; nodeId: string | null; error: string }> = [];

      for (let i = 0; i < args.items.length; i += 1) {
        const rawItem = args.items[i];
        if (!isRecord(rawItem)) {
          errors.push({ index: i, nodeId: null, error: 'Item must be an object.' });
          continue;
        }
        const nodeId = asString(rawItem.nodeId);
        if (!nodeId) {
          errors.push({ index: i, nodeId: null, error: 'nodeId is required.' });
          continue;
        }

        const applied: string[] = [];

        const nextName = asString(rawItem.name);
        if (nextName && host.renameObject(nodeId, nextName)) {
          applied.push('name');
        }

        const pos = asVec3(rawItem.position);
        const rot = asVec3(rawItem.rotation);
        const scale = asVec3(rawItem.scale);
        if (pos || rot || scale) {
          const current = host.getObjectTransform(nodeId);
          if (current) {
            const ok = host.setObjectTransform(nodeId, {
              x: pos ? pos[0] : current.x,
              y: pos ? pos[1] : current.y,
              z: pos ? pos[2] : current.z,
              rotationX: rot ? rot[0] : current.rotationX,
              rotationY: rot ? rot[1] : current.rotationY,
              rotationZ: rot ? rot[2] : current.rotationZ,
              scaleX: scale ? scale[0] : current.scaleX,
              scaleY: scale ? scale[1] : current.scaleY,
              scaleZ: scale ? scale[2] : current.scaleZ,
            });
            if (ok) applied.push('transform');
          }
        }

        if (typeof rawItem.visible === 'boolean' && host.setNodeVisibility(nodeId, rawItem.visible)) {
          applied.push('visible');
        }

        if (
          (rawItem.sharedMaterialId === null || typeof rawItem.sharedMaterialId === 'string') &&
          host.assignSharedMaterial
        ) {
          const sharedId = rawItem.sharedMaterialId === null ? null : asString(rawItem.sharedMaterialId);
          if (host.assignSharedMaterial([nodeId], sharedId)) {
            applied.push('sharedMaterial');
          }
        }

        const hasPbr =
          isRecord(rawItem.pbrPatch) ||
          isRecord(rawItem.patch) ||
          asHexColor(rawItem.baseColorHex) !== null ||
          asHexColor(rawItem.emissiveColorHex) !== null ||
          isFiniteNumber(rawItem.metallic) ||
          isFiniteNumber(rawItem.roughness) ||
          isFiniteNumber(rawItem.opacity) ||
          isFiniteNumber(rawItem.emissiveStrength) ||
          asString(rawItem.baseColorTextureUrl) !== null ||
          rawItem.baseColorTextureId === null ||
          asString(rawItem.baseColorTextureId) !== null ||
          (isFiniteNumber(rawItem.textureScaleU) && rawItem.textureScaleU > 0) ||
          (isFiniteNumber(rawItem.textureScaleV) && rawItem.textureScaleV > 0);
        if (hasPbr) {
          const currentMat = host.getPBRMaterialState(nodeId);
          if (currentMat) {
            const nextMat = mergePbrSnapshotFromArgs(currentMat, rawItem);
            const texUrl = asString(rawItem.baseColorTextureUrl);
            if (texUrl) {
              const cachedId = urlCache.get(texUrl);
              if (cachedId) {
                nextMat.baseColorTextureId = cachedId;
              } else {
                const imported = await importAssetFromUrl(
                  host,
                  texUrl,
                  asString(rawItem.baseColorTextureName)
                );
                if (imported.ok) {
                  nextMat.baseColorTextureId = imported.assetId;
                  urlCache.set(texUrl, imported.assetId);
                }
              }
            }
            if (host.setPBRMaterialState(nodeId, nextMat)) {
              applied.push('pbr');
            }
          }
        }

        if (isRecord(rawItem.meshRenderState) && host.setMeshRenderState) {
          const renderPatch = pickMeshRenderStatePatch(rawItem.meshRenderState);
          if (Object.keys(renderPatch).length > 0 && host.setMeshRenderState(nodeId, renderPatch)) {
            applied.push('meshRenderState');
          }
        }

        if (applied.length === 0) {
          errors.push({
            index: i,
            nodeId,
            error: `No valid updates applied to node "${nodeId}" (node not found or no applicable fields).`,
          });
          continue;
        }
        updated.push({ index: i, nodeId, applied });
      }

      if (updated.length === 0) {
        return {
          ok: false,
          error: errors[0]?.error ?? 'No nodes were updated.',
          data: { updated, errors, updatedCount: 0, errorCount: errors.length },
        };
      }
      return {
        ok: true,
        data: {
          updated,
          errors,
          updatedCount: updated.length,
          errorCount: errors.length,
        },
      };
    },

    delete_nodes: (args) => {
      const rawIds = asStringArray(args.nodeIds);
      if (rawIds.length === 0) {
        return { ok: false, error: 'nodeIds (non-empty string array) is required.' };
      }

      const uniqueIds = Array.from(new Set(rawIds));
      const requestedSet = new Set(uniqueIds);
      const parentById = new Map<string, string | null>();
      const parsed = parseSceneLite(host);
      const indexParents = (nodes: SerializedNodeLite[] | undefined, parentId: string | null) => {
        if (!Array.isArray(nodes)) return;
        for (let i = 0; i < nodes.length; i += 1) {
          const n = nodes[i];
          if (n && typeof n.id === 'string') {
            parentById.set(n.id, parentId);
            if (n.children) indexParents(n.children, n.id);
          }
        }
      };
      indexParents(parsed.nodes, null);
      indexParents(parsed.ui2d, null);

      const topLevelIds: string[] = [];
      for (let i = 0; i < uniqueIds.length; i += 1) {
        const id = uniqueIds[i];
        let hasSelectedAncestor = false;
        let cursor = parentById.get(id) ?? null;
        while (cursor !== null) {
          if (requestedSet.has(cursor)) {
            hasSelectedAncestor = true;
            break;
          }
          cursor = parentById.get(cursor) ?? null;
        }
        if (!hasSelectedAncestor) {
          topLevelIds.push(id);
        }
      }

      host.setSelection(topLevelIds);
      host.removeSelectedObjects();
      return { ok: true, data: { deletedIds: topLevelIds } };
    },

    select_nodes: (args) => {
      const ids = asStringArray(args.nodeIds);
      host.setSelection(ids);
      return { ok: true, data: { selectedIds: host.getSelectedIds() } };
    },

    set_transform: (args) => {
      const nodeId = asString(args.nodeId);
      if (!nodeId) return { ok: false, error: 'nodeId is required.' };
      const current = host.getObjectTransform(nodeId);
      if (!current) return { ok: false, error: `Node "${nodeId}" not found.` };

      const pos = asVec3(args.position);
      const rot = asVec3(args.rotation);
      const scale = asVec3(args.scale);
      const next: TransformSnapshot = {
        x: pos ? pos[0] : current.x,
        y: pos ? pos[1] : current.y,
        z: pos ? pos[2] : current.z,
        rotationX: rot ? rot[0] : current.rotationX,
        rotationY: rot ? rot[1] : current.rotationY,
        rotationZ: rot ? rot[2] : current.rotationZ,
        scaleX: scale ? scale[0] : current.scaleX,
        scaleY: scale ? scale[1] : current.scaleY,
        scaleZ: scale ? scale[2] : current.scaleZ,
      };
      const ok = host.setObjectTransform(nodeId, next);
      return ok
        ? { ok: true, data: { nodeId, transform: next } }
        : { ok: false, error: `Failed to update transform for "${nodeId}".` };
    },

    reparent_node: (args) => {
      const nodeId = asString(args.nodeId);
      if (!nodeId) return { ok: false, error: 'nodeId is required.' };
      const targetId = asString(args.targetId);
      const placementRaw = asString(args.placement) as DropPlacement | null;
      const placement: DropPlacement =
        placementRaw && VALID_PLACEMENTS.includes(placementRaw) ? placementRaw : 'inside';
      const keepWorld =
        typeof args.keepWorldTransform === 'boolean' ? args.keepWorldTransform : true;
      const ok = host.reparentRelative(nodeId, targetId, placement, keepWorld);
      return ok
        ? { ok: true, data: { nodeId, targetId, placement } }
        : { ok: false, error: `Failed to reparent "${nodeId}".` };
    },

    set_node_visibility: (args) => {
      if (typeof args.visible !== 'boolean') {
        return { ok: false, error: 'visible (boolean) is required.' };
      }
      const batchIds = asStringArray(args.nodeIds);
      if (batchIds.length > 0) {
        if (host.setBatchNodeVisibility) {
          const ok = host.setBatchNodeVisibility(batchIds, args.visible);
          return ok
            ? { ok: true, data: { nodeIds: batchIds, visible: args.visible } }
            : { ok: false, error: 'Failed to update visibility for nodeIds.' };
        }
        let changed = false;
        for (let i = 0; i < batchIds.length; i += 1) {
          if (host.setNodeVisibility(batchIds[i], args.visible)) changed = true;
        }
        return changed
          ? { ok: true, data: { nodeIds: batchIds, visible: args.visible } }
          : { ok: false, error: 'Failed to update visibility for nodeIds.' };
      }
      const nodeId = asString(args.nodeId);
      if (!nodeId) return { ok: false, error: 'nodeId or nodeIds is required.' };
      const ok = host.setNodeVisibility(nodeId, args.visible);
      return ok
        ? { ok: true, data: { nodeId, visible: args.visible } }
        : { ok: false, error: `Failed to set visibility for "${nodeId}".` };
    },

    manage_nodes: (args) => {
      const action = asString(args.action);
      if (action === 'rename') {
        const nodeId = asString(args.nodeId);
        const name = asString(args.name);
        if (!nodeId || !name) return { ok: false, error: 'nodeId and name are required.' };
        const ok = host.renameObject(nodeId, name);
        return ok
          ? { ok: true, data: { nodeId, name } }
          : { ok: false, error: `Failed to rename "${nodeId}".` };
      }
      if (action === 'set_locked') {
        const nodeId = asString(args.nodeId);
        if (!nodeId || typeof args.locked !== 'boolean') {
          return { ok: false, error: 'nodeId and locked (boolean) are required.' };
        }
        if (!host.setNodeLocked) return { ok: false, error: 'setNodeLocked is not available.' };
        const ok = host.setNodeLocked(nodeId, args.locked);
        return ok
          ? { ok: true, data: { nodeId, locked: args.locked } }
          : { ok: false, error: `Failed to set lock state for "${nodeId}".` };
      }
      if (action === 'set_scale_locked') {
        const ids = asStringArray(args.nodeIds);
        const single = asString(args.nodeId);
        const targets = ids.length > 0 ? ids : single ? [single] : host.getSelectedIds();
        if (targets.length === 0 || typeof args.locked !== 'boolean') {
          return { ok: false, error: 'nodeIds (or selection) and locked (boolean) are required.' };
        }
        if (!host.setNodesScaleLocked) {
          return { ok: false, error: 'setNodesScaleLocked is not available.' };
        }
        host.setNodesScaleLocked(targets, args.locked);
        return { ok: true, data: { nodeIds: targets, scaleLocked: args.locked } };
      }
      if (action === 'duplicate') {
        if (!host.duplicateSelectedObjects) {
          return { ok: false, error: 'duplicateSelectedObjects is not available.' };
        }
        const ids = asStringArray(args.nodeIds);
        if (ids.length > 0) host.setSelection(ids);
        const createdIds = host.duplicateSelectedObjects();
        return createdIds.length > 0
          ? { ok: true, data: { createdIds } }
          : { ok: false, error: 'No nodes duplicated (select or pass nodeIds).' };
      }
      if (action === 'group') {
        if (!host.groupSelectedObjects) {
          return { ok: false, error: 'groupSelectedObjects is not available.' };
        }
        const ids = asStringArray(args.nodeIds);
        if (ids.length > 0) host.setSelection(ids);
        const groupId = host.groupSelectedObjects();
        return groupId
          ? { ok: true, data: { groupId } }
          : { ok: false, error: 'Failed to group nodes (select or pass compatible 3D or 2D nodeIds).' };
      }
      if (action === 'reset_transform') {
        if (!host.resetSelectedTransforms) {
          return { ok: false, error: 'resetSelectedTransforms is not available.' };
        }
        const ids = asStringArray(args.nodeIds);
        if (ids.length > 0) host.setSelection(ids);
        const ok = host.resetSelectedTransforms();
        return ok
          ? { ok: true, data: { resetIds: host.getSelectedIds() } }
          : { ok: false, error: 'No nodes to reset transform.' };
      }
      return {
        ok: false,
        error:
          'action must be one of: rename, duplicate, group, set_locked, set_scale_locked, reset_transform.',
      };
    },
  };

  return { declarations, handlers };
}
