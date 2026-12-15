import type * as RedGPU from 'redgpu';
import {
  applyBuiltInPostEffects,
  applyGeneralPostEffectParams,
  createGeneralPostEffectInstance,
  type RedGPUGeneralPostEffect,
} from '../../runtime/appliers/PostEffectApplier';
import type { GeneralPostEffectEntry } from '../core/PostEffectCatalog';
import { AA_MODE, type PostEffectSnapshot } from '../core/RenderDiagnosticsTypes';
import {
  GBUFFER_DEBUG_CHANNEL,
  GBufferDebugPostEffect,
  type GBufferDebugChannel,
} from './GBufferDebugPostEffect';

export class ViewportPostEffectBridge {
  #generalEffectInstances: Map<string, RedGPUGeneralPostEffect> = new Map();
  #activeGeneralEffectSignature: string = '';
  #gbufferDebugEffect: GBufferDebugPostEffect | null = null;
  #gbufferDebugChannel: GBufferDebugChannel | null = null;

  apply(
    ctx: RedGPU.Context.RedGPUContext,
    view: RedGPU.Display.View3D,
    state: PostEffectSnapshot,
    gbufferChannel: GBufferDebugChannel | null = this.#gbufferDebugChannel
  ): void {
    this.#gbufferDebugChannel = gbufferChannel;

    const forceNormalGBuffer =
      gbufferChannel === GBUFFER_DEBUG_CHANNEL.NORMAL && !state.useSSAO && !state.useSSR;
    const forceMotionGBuffer =
      gbufferChannel === GBUFFER_DEBUG_CHANNEL.MOTION &&
      !state.useDOF &&
      state.aaMode !== AA_MODE.TAA;

    applyBuiltInPostEffects(ctx, view, state, {
      forceNormalGBuffer,
      forceMotionGBuffer,
    });

    this.#syncGeneralPostEffects(ctx, view, state.generalEffects, gbufferChannel);
  }

  reset(): void {
    this.#generalEffectInstances.clear();
    this.#activeGeneralEffectSignature = '';
    if (this.#gbufferDebugEffect) {
      this.#gbufferDebugEffect.destroy();
      this.#gbufferDebugEffect = null;
    }
    this.#gbufferDebugChannel = null;
  }

  #syncGeneralPostEffects(
    ctx: RedGPU.Context.RedGPUContext,
    view: RedGPU.Display.View3D,
    entries: GeneralPostEffectEntry[],
    gbufferChannel: GBufferDebugChannel | null
  ): void {
    const manager = view.postEffectManager;
    if (!manager) return;

    const enabledEntries: GeneralPostEffectEntry[] = [];
    const signatureParts: string[] = [];
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      if (!entry.enabled) continue;
      enabledEntries.push(entry);
      signatureParts.push(`${entry.id}:${entry.kind}`);
    }
    if (gbufferChannel !== null) {
      signatureParts.push('__gbuffer_debug__');
    }
    const nextSignature = signatureParts.join('|');

    if (nextSignature === this.#activeGeneralEffectSignature) {
      for (let i = 0; i < enabledEntries.length; i += 1) {
        const entry = enabledEntries[i];
        const cached = this.#generalEffectInstances.get(entry.id);
        if (cached) {
          applyGeneralPostEffectParams(cached, entry);
        }
      }
      if (gbufferChannel !== null && this.#gbufferDebugEffect) {
        this.#gbufferDebugEffect.channel = gbufferChannel;
      }
      return;
    }

    manager.removeAllEffect();
    this.#generalEffectInstances.clear();
    this.#activeGeneralEffectSignature = nextSignature;

    for (let i = 0; i < enabledEntries.length; i += 1) {
      const entry = enabledEntries[i];
      const instance = createGeneralPostEffectInstance(ctx, entry.kind);
      if (!instance) continue;
      applyGeneralPostEffectParams(instance, entry);
      this.#generalEffectInstances.set(entry.id, instance);
      manager.addEffect(instance);
    }

    if (gbufferChannel !== null) {
      if (!this.#gbufferDebugEffect) {
        this.#gbufferDebugEffect = new GBufferDebugPostEffect(ctx);
      }
      this.#gbufferDebugEffect.channel = gbufferChannel;
      manager.addEffect(this.#gbufferDebugEffect);
    }
  }
}
