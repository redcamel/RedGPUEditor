import * as RedGPU from 'redgpu';
import { EDITOR_EVENT, type EditorEventBus } from '../core/EditorEventBus';
import { isEditorInternal } from '../core/EditorInternalTag';
import type { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import {
  createDefaultPBRMaterialSnapshot,
  type PBRMaterialSnapshot,
} from '../core/LookDevTypes';
import {
  isTextureTargetMetadata,
  type EditorNodeMetadata,
} from '../core/PrimitiveTypes';
import {
  CONSOLE_LEVEL,
  SHADING_MODE,
  type ShadingMode,
} from '../core/RenderDiagnosticsTypes';
import {
  cloneCustomShaderSnapshot,
  createDefaultCustomShaderSnapshot,
  type CustomShaderSnapshot,
} from '../core/RuntimeSimulationTypes';
import type { ConsoleLogStore } from '../diagnostics/ConsoleLogStore';
import { getShaderFragmentModule } from './redgpuInternalTypes';
import {
  buildRedGpuUniformMap,
  formatWgslCompilationMessages,
} from '../shader/ShaderUniformUtils';

export interface ViewportShaderShadingDeps {
  eventBus: EditorEventBus;
  idMap: EditorObjectIdMap;
  nodeMetaMap: WeakMap<object, EditorNodeMetadata>;
  getRedGPUContext: () => RedGPU.Context.RedGPUContext | null;
  getScene: () => RedGPU.Display.Scene | null;
  getConsoleStore: () => ConsoleLogStore | null;
  applyPBRMaterialState: (mesh: RedGPU.Display.Mesh, state: PBRMaterialSnapshot) => boolean;
  syncSelectionHighlight: () => void;
  emitViewportConfig: () => void;
}

export class ViewportShaderShadingBridge {
  #deps: ViewportShaderShadingDeps;
  #shadingMode: ShadingMode = SHADING_MODE.LIT;
  #unlitOverrideMaterial: RedGPU.Material.ColorMaterial | null = null;
  #savedLitMaterials: WeakMap<object, unknown> = new WeakMap();
  #savedWireCastShadow: WeakMap<object, boolean> = new WeakMap();
  #savedPbrBeforeShader: WeakMap<object, RedGPU.Material.PBRMaterial> = new WeakMap();
  #activeShaderMeshes: Set<RedGPU.Display.Mesh> = new Set();
  #shaderElapsedSec: number = 0;

  constructor(deps: ViewportShaderShadingDeps) {
    this.#deps = deps;
  }

  get shadingMode(): ShadingMode {
    return this.#shadingMode;
  }

  get unlitOverrideMaterial(): RedGPU.Material.ColorMaterial | null {
    return this.#unlitOverrideMaterial;
  }

  get savedWireCastShadowMap(): WeakMap<object, boolean> {
    return this.#savedWireCastShadow;
  }

  setShadingMode(mode: ShadingMode): void {
    this.#shadingMode = mode;
    const scene = this.#deps.getScene();
    if (scene) {
      this.applyShadingToSubtree(scene, mode);
    }
    this.#deps.emitViewportConfig();
  }

  hasSavedLitMaterial(mesh: object): boolean {
    return this.#savedLitMaterials.has(mesh);
  }

  getSavedLitMaterial(mesh: object): unknown {
    return this.#savedLitMaterials.get(mesh);
  }

  clearSavedLitMaterial(mesh: object): void {
    this.#savedLitMaterials.delete(mesh);
  }

  setSavedWireCastShadow(mesh: object, castShadow: boolean): void {
    this.#savedWireCastShadow.set(mesh, castShadow);
  }

  hasSavedWireCastShadow(mesh: object): boolean {
    return this.#savedWireCastShadow.has(mesh);
  }

  getSavedWireCastShadow(mesh: object): boolean | undefined {
    return this.#savedWireCastShadow.get(mesh);
  }

  applyShadingToSubtree(root: object, mode: ShadingMode = this.#shadingMode): void {
    const ctx = this.#deps.getRedGPUContext();
    if (!ctx) return;

    const visit = (node: object) => {
      if (isEditorInternal(node)) return;

      const mesh = node as RedGPU.Display.Mesh;
      if (mesh.geometry && mesh.primitiveState && !(mesh instanceof RedGPU.Display.ParticleEmitter)) {
        if (mode === SHADING_MODE.WIREFRAME) {
          if (!this.#savedWireCastShadow.has(mesh)) {
            this.#savedWireCastShadow.set(mesh, Boolean(mesh.castShadow));
          }
          // WebGPU forbids non-zero depthBias with LineList; suspend CSM casting in Wireframe.
          mesh.castShadow = false;
          mesh.primitiveState.topology = 'line-list';
        } else {
          mesh.primitiveState.topology = 'triangle-list';
          if (this.#savedWireCastShadow.has(mesh)) {
            mesh.castShadow = this.#savedWireCastShadow.get(mesh) ?? false;
            this.#savedWireCastShadow.delete(mesh);
          }
        }

        const isFixedMaterialNode =
          mesh instanceof RedGPU.Display.SpriteSheet3D ||
          mesh instanceof RedGPU.Display.Sprite3D ||
          mesh instanceof RedGPU.Display.TextField3D ||
          mesh instanceof RedGPU.Display.ParticleEmitter;
        if (!isFixedMaterialNode) {
          if (mode === SHADING_MODE.UNLIT) {
            if (!this.#unlitOverrideMaterial) {
              this.#unlitOverrideMaterial = new RedGPU.Material.ColorMaterial(ctx, '#cbd5e1');
            }
            if (!this.#savedLitMaterials.has(mesh)) {
              this.#savedLitMaterials.set(mesh, mesh.material);
            }
            mesh.material = this.#unlitOverrideMaterial;
          } else if (this.#savedLitMaterials.has(mesh)) {
            mesh.material = this.#savedLitMaterials.get(mesh) as RedGPU.Material.PBRMaterial;
            this.#savedLitMaterials.delete(mesh);
          }
        }

        if ('enableDebugger' in mesh) {
          if (mode === SHADING_MODE.BOUNDS) {
            mesh.enableDebugger = true;
            if (mesh.drawDebugger) {
              mesh.drawDebugger.debugMode = 'AABB';
            }
          } else {
            mesh.enableDebugger = false;
          }
        }
      }

      const children = (node as { children?: object[] }).children;
      if (Array.isArray(children)) {
        for (let i = 0; i < children.length; i += 1) {
          visit(children[i]);
        }
      }
    };

    visit(root);
    this.#deps.syncSelectionHighlight();
  }

  getCustomShaderState(mesh: RedGPU.Display.Mesh): CustomShaderSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!isTextureTargetMetadata(meta)) return null;
    return meta.customShaderState
      ? cloneCustomShaderSnapshot(meta.customShaderState)
      : createDefaultCustomShaderSnapshot();
  }

  async applyCustomShaderStateAsync(
    mesh: RedGPU.Display.Mesh,
    nextState: CustomShaderSnapshot
  ): Promise<{ ok: boolean; error: string | null }> {
    const ctx = this.#deps.getRedGPUContext();
    const meta = this.#deps.nodeMetaMap.get(mesh);
    const nodeId = this.#deps.idMap.getId(mesh) ?? 'unknown';
    if (!ctx || !isTextureTargetMetadata(meta)) {
      return { ok: false, error: 'ShaderMaterial target is unavailable.' };
    }

    const normalized = cloneCustomShaderSnapshot(nextState);

    if (!normalized.enabled) {
      const prevShader =
        mesh.material instanceof RedGPU.Material.ShaderMaterial ? mesh.material : null;
      const savedPbr = this.#savedPbrBeforeShader.get(mesh);
      if (savedPbr) {
        mesh.material = savedPbr;
        this.#savedPbrBeforeShader.delete(mesh);
      } else {
        this.#deps.applyPBRMaterialState(
          mesh,
          meta.pbrState ?? createDefaultPBRMaterialSnapshot(meta.colorHex ?? '#5b8def')
        );
      }
      this.#activeShaderMeshes.delete(mesh);
      if (prevShader && prevShader !== (mesh.material as unknown)) {
        prevShader.destroy();
      }
      meta.customShaderState = normalized;
      this.#deps.eventBus.emit(EDITOR_EVENT.SHADER_COMPILED, {
        targetId: nodeId,
        ok: true,
        error: null,
      });
      return { ok: true, error: null };
    }

    let candidate: RedGPU.Material.ShaderMaterial | null = null;
    try {
      const uniformMap = buildRedGpuUniformMap(normalized.uniforms, normalized.fragmentBody);
      candidate = new RedGPU.Material.ShaderMaterial(ctx, {
        label: normalized.label || 'CustomShader',
        fragmentBody: normalized.fragmentBody,
        ...(normalized.helpers.trim() ? { helpers: normalized.helpers.trim() } : {}),
        uniforms: uniformMap,
        transparent: normalized.transparent,
      });

      const shaderMod = getShaderFragmentModule(candidate);

      if (shaderMod && typeof shaderMod.getCompilationInfo === 'function') {
        const compInfo = await shaderMod.getCompilationInfo();
        const errText = formatWgslCompilationMessages(compInfo.messages);
        if (errText) {
          candidate.destroy();
          this.#deps.getConsoleStore()?.push(CONSOLE_LEVEL.ERROR, 'WGSL', errText);
          this.#deps.eventBus.emit(EDITOR_EVENT.SHADER_COMPILED, {
            targetId: nodeId,
            ok: false,
            error: errText,
          });
          return { ok: false, error: errText };
        }
      }

      if (
        mesh.material instanceof RedGPU.Material.PBRMaterial &&
        !this.#savedPbrBeforeShader.has(mesh)
      ) {
        this.#savedPbrBeforeShader.set(mesh, mesh.material);
      }
      const prevShader =
        mesh.material instanceof RedGPU.Material.ShaderMaterial ? mesh.material : null;
      mesh.material = candidate;
      this.#savedLitMaterials.delete(mesh);
      this.#activeShaderMeshes.add(mesh);
      if (prevShader && prevShader !== candidate) {
        prevShader.destroy();
      }

      meta.customShaderState = normalized;
      this.#deps.eventBus.emit(EDITOR_EVENT.SHADER_COMPILED, {
        targetId: nodeId,
        ok: true,
        error: null,
      });
      return { ok: true, error: null };
    } catch (err) {
      if (candidate) {
        try {
          candidate.destroy();
        } catch {
          // Ignore partial destruction failure.
        }
      }
      const message = err instanceof Error ? err.message : String(err);
      this.#deps.getConsoleStore()?.push(CONSOLE_LEVEL.ERROR, 'WGSL', message);
      this.#deps.eventBus.emit(EDITOR_EVENT.SHADER_COMPILED, {
        targetId: nodeId,
        ok: false,
        error: message,
      });
      return { ok: false, error: message };
    }
  }

  updateCustomShaderUniform(
    mesh: RedGPU.Display.Mesh,
    name: string,
    value: number | number[]
  ): boolean {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!meta?.customShaderState) return false;
    if (mesh.material instanceof RedGPU.Material.ShaderMaterial) {
      mesh.material.setUniform(name, value);
    }
    const existing = meta.customShaderState.uniforms.find((u) => u.name === name);
    if (existing) {
      existing.value = Array.isArray(value) ? [...value] : value;
    }
    return true;
  }

  advanceActiveShaderTime(dtSec: number): void {
    if (this.#activeShaderMeshes.size === 0) return;
    const clamped = dtSec > 0 ? (dtSec > 0.05 ? 0.05 : dtSec) : 0;
    if (clamped <= 0) return;
    this.#shaderElapsedSec += clamped;
    for (const mesh of this.#activeShaderMeshes) {
      const mat = mesh.material;
      if (
        mat instanceof RedGPU.Material.ShaderMaterial &&
        mat.getUniform('uTime') !== undefined
      ) {
        mat.setUniform('uTime', this.#shaderElapsedSec);
      }
    }
  }

  releaseMeshShaderResources(mesh: RedGPU.Display.Mesh): void {
    this.#activeShaderMeshes.delete(mesh);
    this.#savedLitMaterials.delete(mesh);
    this.#savedWireCastShadow.delete(mesh);
    this.#savedPbrBeforeShader.delete(mesh);
  }

  resetOnUnmount(): void {
    if (this.#unlitOverrideMaterial) {
      this.#unlitOverrideMaterial.destroy();
      this.#unlitOverrideMaterial = null;
    }
    this.#savedLitMaterials = new WeakMap();
    this.#savedWireCastShadow = new WeakMap();
    this.#activeShaderMeshes.clear();
    this.#savedPbrBeforeShader = new WeakMap();
    this.#shaderElapsedSec = 0;
  }
}
