import * as RedGPU from 'redgpu';
import { applyParticleEmitterProps } from '../../runtime/appliers/ParticleAndTextApplier';
import type { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import {
  cloneParticleEmitterSnapshot,
  createDefaultParticleEmitterSnapshot,
  type ParticleEmitterSnapshot,
} from '../core/ParticleTypes';
import { NODE_KIND, type EditorNodeMetadata } from '../core/PrimitiveTypes';
import { GIZMO_ICON_KIND, type ViewportGizmoIconManager } from './visualizers/ViewportGizmoIconManager';
import type { ViewportTextureCache } from './material/ViewportTextureCache';

export type ParticlePlaybackAction = 'play' | 'pause' | 'stop' | 'clear' | 'reset';

export interface CreateParticleNodeOptions {
  id?: string;
  name?: string;
  visible?: boolean;
  locked?: boolean;
  scaleLocked?: boolean;
  particleState?: ParticleEmitterSnapshot;
}

export interface ViewportParticleNodeHelperDeps {
  idMap: EditorObjectIdMap;
  nodeMetaMap: WeakMap<object, EditorNodeMetadata>;
  textureCache: ViewportTextureCache;
  gizmoIcons: ViewportGizmoIconManager;
  getRedGPUContext: () => RedGPU.Context.RedGPUContext | null;
  attachClickPicking: (mesh: RedGPU.Display.Mesh, id: string, lockTarget?: object) => void;
  applyInitialFlags: (node: object, options?: CreateParticleNodeOptions) => void;
}

export class ViewportParticleNodeHelper {
  #deps: ViewportParticleNodeHelperDeps;

  constructor(deps: ViewportParticleNodeHelperDeps) {
    this.#deps = deps;
  }

  createParticleEmitterNode(
    ctx: RedGPU.Context.RedGPUContext,
    options?: CreateParticleNodeOptions
  ): { node: RedGPU.Display.Mesh; id: string; metadata: EditorNodeMetadata } {
    const particleState = options?.particleState
      ? cloneParticleEmitterSnapshot(options.particleState)
      : createDefaultParticleEmitterSnapshot();

    const emitter = new RedGPU.Display.ParticleEmitter(ctx, {
      maxParticles: particleState.maxParticles,
      simulationSpace: particleState.simulationSpace,
    });
    emitter.name = options?.name ?? `ParticleEmitter_${this.#deps.idMap.size + 1}`;
    applyParticleEmitterProps(ctx, emitter, particleState, null, (id) =>
      this.#deps.textureCache.acquire(id)
    );

    const id = this.#deps.idMap.register(emitter, options?.id);
    const metadata: EditorNodeMetadata = {
      nodeKind: NODE_KIND.PARTICLE_EMITTER,
      particleState,
    };
    this.#deps.nodeMetaMap.set(emitter, metadata);
    this.#deps.attachClickPicking(emitter, id);
    this.#deps.gizmoIcons.attachIcon(
      ctx,
      emitter,
      id,
      GIZMO_ICON_KIND.PARTICLE,
      this.#deps.attachClickPicking
    );

    this.#deps.applyInitialFlags(emitter, options);
    return { node: emitter, id, metadata };
  }

  getParticleEmitterState(mesh: RedGPU.Display.Mesh): ParticleEmitterSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (meta?.nodeKind !== NODE_KIND.PARTICLE_EMITTER) return null;
    if (meta.particleState) {
      return cloneParticleEmitterSnapshot(meta.particleState);
    }
    return createDefaultParticleEmitterSnapshot();
  }

  applyParticleEmitterState(
    mesh: RedGPU.Display.Mesh,
    nextState: ParticleEmitterSnapshot
  ): boolean {
    const ctx = this.#deps.getRedGPUContext();
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!ctx || meta?.nodeKind !== NODE_KIND.PARTICLE_EMITTER) return false;
    if (!(mesh instanceof RedGPU.Display.ParticleEmitter)) return false;

    const prev = meta.particleState ?? null;
    const normalized = cloneParticleEmitterSnapshot(nextState);
    applyParticleEmitterProps(ctx, mesh, normalized, prev, (id) =>
      this.#deps.textureCache.acquire(id)
    );
    meta.particleState = normalized;
    return true;
  }

  controlParticlePlayback(
    mesh: RedGPU.Display.Mesh,
    action: ParticlePlaybackAction
  ): boolean {
    if (!(mesh instanceof RedGPU.Display.ParticleEmitter)) return false;
    if (action === 'play') {
      mesh.play();
    } else if (action === 'pause') {
      mesh.pause();
    } else if (action === 'stop') {
      mesh.stop(false);
    } else if (action === 'clear') {
      mesh.stop(true);
    } else {
      mesh.reset();
      mesh.play();
    }
    return true;
  }

  burstParticleEmitter(mesh: RedGPU.Display.Mesh, count: number): boolean {
    if (!(mesh instanceof RedGPU.Display.ParticleEmitter)) return false;
    const safeCount = Math.max(1, Math.min(mesh.maxParticles, Math.round(count)));
    mesh.burst(safeCount);
    return true;
  }

  getParticlePlaybackState(mesh: RedGPU.Display.Mesh): boolean | null {
    if (!(mesh instanceof RedGPU.Display.ParticleEmitter)) return null;
    return mesh.isPlaying;
  }

  disposeIfParticleEmitter(mesh: object): void {
    if (mesh instanceof RedGPU.Display.ParticleEmitter) {
      this.#deps.gizmoIcons.detachIcon(mesh);
      mesh.destroy();
    }
  }
}
