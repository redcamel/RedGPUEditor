import type * as RedGPU from 'redgpu';
import { EDITOR_EVENT } from '../core/EditorEventBus';
import { createDefaultPBRMaterialSnapshot } from '../core/LookDevTypes';
import {
  NODE_KIND,
  type MeshRenderStateSnapshot,
  type NodeKind,
} from '../core/PrimitiveTypes';
import type { GltfSubnodeOverride } from '../core/RuntimeSimulationTypes';
import type { NewSceneOptions, SceneTemplateDefinition } from '../core/SceneTemplateCatalog';
import type { TransformSnapshot } from '../core/commands/SetTransformCommand';
import type { DeserializedNodeFactory } from '../serialization/SceneDeserializer';
import type { ViewportBridge } from '../viewport/ViewportBridge';
import type { EditorControllerContext } from './EditorControllerContext';

export interface SceneNodeHydratorDeps {
  applyTransformSnapshot: (node: TransformSnapshot, transform: TransformSnapshot) => void;
}

export class SceneNodeHydrator {
  #ctx: EditorControllerContext;
  #deps: SceneNodeHydratorDeps;

  constructor(ctx: EditorControllerContext, deps: SceneNodeHydratorDeps) {
    this.#ctx = ctx;
    this.#deps = deps;
  }

  createImported3DNode(
    params: Parameters<DeserializedNodeFactory<RedGPU.Display.Mesh>['createNode']>[0],
    scene: RedGPU.Display.Scene,
    pendingGltfRestores: Array<() => Promise<void>>,
    pendingShaderRestores: Array<() => Promise<void>>
  ): RedGPU.Display.Mesh | null {
    const {
      id,
      name,
      nodeKind,
      visible,
      locked,
      scaleLocked,
      transform,
      primitiveKind,
      colorHex,
      pbr,
      sharedMaterialId,
      light,
      camera,
      sprite,
      spriteSheet,
      textField,
      particle,
      customShader,
      meshRenderState,
      modelAssetId,
      gltfSubnodeOverrides,
    } = params;
    const resolvedKind: NodeKind = nodeKind ?? primitiveKind ?? NODE_KIND.BOX;
    if (resolvedKind === NODE_KIND.GLTF_MODEL && modelAssetId) {
      const groupContainer = this.#ctx.viewport.createSceneNode(NODE_KIND.GROUP, {
        id,
        name,
        visible,
        locked,
        scaleLocked,
      });
      if (!groupContainer) return null;
      this.#deps.applyTransformSnapshot(groupContainer.node, transform);
      pendingGltfRestores.push(async () => {
        await this.#replacePlaceholderWithGltfAsync(
          groupContainer.node,
          id,
          name,
          modelAssetId,
          transform,
          visible,
          locked,
          scaleLocked,
          meshRenderState,
          gltfSubnodeOverrides
        );
      });
      return groupContainer.node;
    }

    const created = this.#ctx.viewport.createSceneNode(resolvedKind, {
      id,
      name,
      colorHex,
      visible,
      locked,
      scaleLocked,
      sharedMaterialId,
      pbrState: pbr,
      lightState: light,
      cameraState: camera,
      spriteState: sprite,
      spriteSheetState: spriteSheet,
      textFieldState: textField,
      particleState: particle,
      customShaderState: customShader,
      meshRenderState,
    });
    if (!created) return null;
    this.#deps.applyTransformSnapshot(created.node, transform);
    if (customShader?.enabled) {
      pendingShaderRestores.push(async () => {
        if (this.#ctx.viewport.scene === scene) {
          await this.#ctx.viewport.applyCustomShaderStateAsync(created.node, customShader);
        }
      });
    }
    return created.node;
  }

  populateDefaultScene(options?: { includeBox?: boolean }): void {
    const scene = this.#ctx.viewport.scene;
    if (!scene) return;

    const dirCreated = this.#ctx.viewport.createSceneNode(NODE_KIND.DIRECTIONAL_LIGHT, {
      name: 'Directional Light',
      colorHex: '#ffffff',
    });
    if (dirCreated) {
      dirCreated.node.x = 3;
      dirCreated.node.y = 5;
      dirCreated.node.z = 3;
      scene.addChild(dirCreated.node);
    }

    if (options?.includeBox) {
      const boxCreated = this.#ctx.viewport.createSceneNode(NODE_KIND.BOX, {
        name: 'Box_1',
      });
      if (boxCreated) {
        scene.addChild(boxCreated.node);
        this.#ctx.state.setSelection([boxCreated.id]);
      }
    }

    this.#ctx.syncAssetUsage();
    this.#ctx.eventBus.emit(EDITOR_EVENT.SCENE_CHANGED, { sceneId: this.#ctx.state.sceneId });
    this.#ctx.eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, { reason: 'reset' });
    this.#ctx.eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'reset' });
  }

  populateTemplateSceneNodes(
    scene: RedGPU.Display.Scene,
    template: SceneTemplateDefinition,
    resolved: NewSceneOptions
  ): string | null {
    let starterNodeId: string | null = null;
    const dirCreated = this.#ctx.viewport.createSceneNode(NODE_KIND.DIRECTIONAL_LIGHT, {
      name: 'Directional Light',
      colorHex: '#ffffff',
    });
    if (dirCreated) {
      dirCreated.node.x = 3;
      dirCreated.node.y = 5;
      dirCreated.node.z = 3;
      scene.addChild(dirCreated.node);
    }

    if (template.includeRimLight) {
      const rimCreated = this.#ctx.viewport.createSceneNode(NODE_KIND.POINT_LIGHT, {
        name: 'Rim Light',
        colorHex: '#9ec5ff',
      });
      if (rimCreated) {
        rimCreated.node.x = -3;
        rimCreated.node.y = 3.2;
        rimCreated.node.z = -3;
        scene.addChild(rimCreated.node);
      }
    }

    if (resolved.includeGroundPlane) {
      const groundPbr = {
        ...createDefaultPBRMaterialSnapshot('#3a414d'),
        materialName: 'Ground Matte',
        roughnessFactor: 0.85,
        metallicFactor: 0,
      };
      const groundCreated = this.#ctx.viewport.createSceneNode(NODE_KIND.GROUND, {
        name: 'Ground',
        colorHex: '#3a414d',
        pbrState: groundPbr,
        meshRenderState: {
          castShadow: false,
          receiveShadow: true,
        },
      });
      if (groundCreated) {
        groundCreated.node.x = 0;
        groundCreated.node.y = 0;
        groundCreated.node.z = 0;
        groundCreated.node.scaleX = 1.2;
        groundCreated.node.scaleY = 1;
        groundCreated.node.scaleZ = 1.2;
        scene.addChild(groundCreated.node);
      }
    }

    if (template.includeSampleBox) {
      const boxCreated = this.#ctx.viewport.createSceneNode(NODE_KIND.BOX, {
        name: 'Box_1',
      });
      if (boxCreated) {
        boxCreated.node.y = resolved.includeGroundPlane ? 0.5 : 0;
        scene.addChild(boxCreated.node);
        this.#ctx.state.setSelection([boxCreated.id]);
        starterNodeId = boxCreated.id;
      }
    }
    return starterNodeId;
  }

  async #replacePlaceholderWithGltfAsync(
    placeholder: RedGPU.Display.Mesh,
    id: string,
    name: string,
    modelAssetId: string,
    transform: TransformSnapshot,
    visible: boolean,
    locked: boolean,
    scaleLocked: boolean,
    meshRenderState?: Partial<MeshRenderStateSnapshot>,
    gltfSubnodeOverrides?: Record<string, GltfSubnodeOverride>
  ): Promise<void> {
    const scene = this.#ctx.viewport.scene;
    if (!scene) return;
    const acquired = await this.#ctx.assetImporter.acquireObjectUrlAsync(modelAssetId);
    if (!acquired) return;
    const initialParent = this.#ctx.viewport.findParentContainer(placeholder);
    if (!initialParent) return;

    let created: Awaited<ReturnType<ViewportBridge['instantiateGltfAsset']>> = null;
    try {
      created = await this.#ctx.viewport.instantiateGltfAsset({
        assetId: modelAssetId,
        url: acquired.taggedUrl,
        name,
        id,
        visible,
        locked,
        scaleLocked,
        meshRenderState,
        gltfSubnodeOverrides,
      });
    } catch {
      return;
    }
    if (!created) return;

    const currentParent =
      this.#ctx.viewport.scene === scene ? this.#ctx.viewport.findParentContainer(placeholder) : null;
    if (!currentParent) {
      this.#ctx.viewport.releaseMeshAssets(created.node);
      this.#ctx.idMap.unregisterObject(created.node);
      return;
    }

    const indexInParent = currentParent.children.indexOf(placeholder);
    const existingChildren = this.#ctx.viewport.getUserSceneChildren(placeholder);
    for (let i = 0; i < existingChildren.length; i += 1) {
      placeholder.removeChild(existingChildren[i]);
    }

    this.#ctx.idMap.unregisterObject(placeholder);
    this.#ctx.viewport.releaseMeshAssets(placeholder);
    currentParent.removeChild(placeholder);

    this.#deps.applyTransformSnapshot(created.node, transform);
    if (typeof currentParent.addChildAt === 'function' && indexInParent >= 0) {
      currentParent.addChildAt(created.node, indexInParent);
    } else {
      currentParent.addChild(created.node);
    }

    for (let i = 0; i < existingChildren.length; i += 1) {
      created.node.addChild(existingChildren[i]);
    }
    this.#ctx.syncAssetUsage();
  }
}
