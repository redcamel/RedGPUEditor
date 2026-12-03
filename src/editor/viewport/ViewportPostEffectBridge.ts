import * as RedGPU from 'redgpu';
import {
  CONVOLUTION_PRESET,
  GENERAL_POST_EFFECT_KIND,
  type GeneralPostEffectEntry,
  type GeneralPostEffectKind,
} from '../core/PostEffectCatalog';
import { AA_MODE, type PostEffectSnapshot } from '../core/RenderDiagnosticsTypes';

type RedGPUGeneralPostEffect =
  | RedGPU.PostEffect.Core.ASingleComputePassPostEffect
  | RedGPU.PostEffect.Core.ASingleRenderPassPostEffect
  | RedGPU.PostEffect.Core.AMultiPassPostEffect;

export class ViewportPostEffectBridge {
  #generalEffectInstances: Map<string, RedGPUGeneralPostEffect> = new Map();
  #activeGeneralEffectSignature: string = '';

  apply(
    ctx: RedGPU.Context.RedGPUContext,
    view: RedGPU.Display.View3D,
    state: PostEffectSnapshot
  ): void {
    const aa = ctx.antialiasingManager;
    if (state.aaMode === AA_MODE.MSAA) {
      aa.useMSAA = true;
    } else {
      if (aa.useMSAA) {
        aa.useMSAA = false;
      }
      if (state.aaMode === AA_MODE.TAA) {
        aa.useTAA = true;
      } else if (state.aaMode === AA_MODE.FXAA) {
        aa.useFXAA = true;
      } else {
        aa.useTAA = false;
        aa.useFXAA = false;
      }
    }

    const bem = view.builtInEffectManager;
    bem.useBloom = state.useBloom;
    if (state.useBloom) {
      const bloom = bem.bloom;
      bloom.threshold = state.bloomThreshold;
      bloom.intensity = state.bloomIntensity;
      bloom.radius = state.bloomRadius;
    }

    bem.useSSAO = state.useSSAO;
    if (state.useSSAO) {
      const ssao = bem.ssao;
      ssao.radius = state.ssaoRadius;
      ssao.intensity = state.ssaoIntensity;
    }

    bem.useSSR = state.useSSR;
    if (state.useSSR) {
      const ssr = bem.ssr;
      ssr.reflectionIntensity = state.ssrIntensity;
      ssr.maxDistance = state.ssrMaxDistance;
    }

    bem.useDOF = state.useDOF;
    if (state.useDOF) {
      const dof = bem.dof;
      dof.focusDistance = state.dofFocusDistance;
      dof.aperture = state.dofAperture;
      dof.focalLength = state.dofFocalLength;
    }

    bem.useFog = state.useFog;
    if (state.useFog) {
      const fog = bem.fog;
      fog.density = state.fogDensity;
      fog.nearDistance = state.fogNear;
      fog.farDistance = Math.max(state.fogNear + 0.1, state.fogFar);
      fog.fogColor.setColorByHEX(state.fogColorHex);
    }

    bem.useHeightFog = state.useHeightFog;
    if (state.useHeightFog) {
      const heightFog = bem.heightFog;
      heightFog.density = state.heightFogDensity;
      heightFog.baseHeight = state.heightFogBaseHeight;
      heightFog.height = Math.max(0.1, state.heightFogHeight);
      heightFog.farDistance = Math.max(0.1, state.heightFogFar);
      heightFog.fogColor.setColorByHEX(state.heightFogColorHex);
    }

    bem.useLensFlare = state.useLensFlare;
    if (state.useLensFlare) {
      const lensFlare = bem.lensFlare;
      lensFlare.intensity = state.lensFlareIntensity;
      lensFlare.threshold = state.lensFlareThreshold;
    }

    bem.useLensDistortion = state.useLensDistortion;
    if (state.useLensDistortion) {
      bem.lensDistortion.distortion = state.lensDistortionStrength;
    }

    bem.useVignetting = state.useVignetting;
    if (state.useVignetting) {
      bem.vignetting.intensity = state.vignettingIntensity;
    }

    bem.useChromaticAberration = state.useChromaticAberration;
    if (state.useChromaticAberration) {
      bem.chromaticAberration.intensity = state.chromaticIntensity;
    }

    bem.useFilmGrain = state.useFilmGrain;
    if (state.useFilmGrain) {
      bem.filmGrain.filmGrainIntensity = state.filmGrainIntensity;
    }

    this.#syncGeneralPostEffects(ctx, view, state.generalEffects);
  }

  reset(): void {
    this.#generalEffectInstances.clear();
    this.#activeGeneralEffectSignature = '';
  }

  #syncGeneralPostEffects(
    ctx: RedGPU.Context.RedGPUContext,
    view: RedGPU.Display.View3D,
    entries: GeneralPostEffectEntry[]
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
    const nextSignature = signatureParts.join('|');

    if (nextSignature === this.#activeGeneralEffectSignature) {
      for (let i = 0; i < enabledEntries.length; i += 1) {
        const entry = enabledEntries[i];
        const cached = this.#generalEffectInstances.get(entry.id);
        if (cached) {
          this.#applyGeneralEffectParams(cached, entry);
        }
      }
      return;
    }

    manager.removeAllEffect();
    this.#generalEffectInstances.clear();
    this.#activeGeneralEffectSignature = nextSignature;

    for (let i = 0; i < enabledEntries.length; i += 1) {
      const entry = enabledEntries[i];
      const instance = this.#createGeneralEffectInstance(ctx, entry.kind);
      if (!instance) continue;
      this.#applyGeneralEffectParams(instance, entry);
      this.#generalEffectInstances.set(entry.id, instance);
      manager.addEffect(instance);
    }
  }

  #createGeneralEffectInstance(
    ctx: RedGPU.Context.RedGPUContext,
    kind: GeneralPostEffectKind
  ): RedGPUGeneralPostEffect | null {
    switch (kind) {
      case GENERAL_POST_EFFECT_KIND.BRIGHTNESS_CONTRAST:
        return new RedGPU.PostEffect.BrightnessContrast(ctx);
      case GENERAL_POST_EFFECT_KIND.COLOR_BALANCE:
        return new RedGPU.PostEffect.ColorBalance(ctx);
      case GENERAL_POST_EFFECT_KIND.COLOR_TEMPERATURE_TINT:
        return new RedGPU.PostEffect.ColorTemperatureTint(ctx);
      case GENERAL_POST_EFFECT_KIND.GRAYSCALE:
        return new RedGPU.PostEffect.Grayscale(ctx);
      case GENERAL_POST_EFFECT_KIND.HUE_SATURATION:
        return new RedGPU.PostEffect.HueSaturation(ctx);
      case GENERAL_POST_EFFECT_KIND.INVERT:
        return new RedGPU.PostEffect.Invert(ctx);
      case GENERAL_POST_EFFECT_KIND.THRESHOLD:
        return new RedGPU.PostEffect.Threshold(ctx);
      case GENERAL_POST_EFFECT_KIND.VIBRANCE:
        return new RedGPU.PostEffect.Vibrance(ctx);
      case GENERAL_POST_EFFECT_KIND.BLUR:
        return new RedGPU.PostEffect.Blur(ctx);
      case GENERAL_POST_EFFECT_KIND.GAUSSIAN_BLUR:
        return new RedGPU.PostEffect.GaussianBlur(ctx);
      case GENERAL_POST_EFFECT_KIND.BLUR_X:
        return new RedGPU.PostEffect.BlurX(ctx);
      case GENERAL_POST_EFFECT_KIND.BLUR_Y:
        return new RedGPU.PostEffect.BlurY(ctx);
      case GENERAL_POST_EFFECT_KIND.DIRECTIONAL_BLUR:
        return new RedGPU.PostEffect.DirectionalBlur(ctx);
      case GENERAL_POST_EFFECT_KIND.RADIAL_BLUR:
        return new RedGPU.PostEffect.RadialBlur(ctx);
      case GENERAL_POST_EFFECT_KIND.ZOOM_BLUR:
        return new RedGPU.PostEffect.ZoomBlur(ctx);
      case GENERAL_POST_EFFECT_KIND.SHARPEN:
        return new RedGPU.PostEffect.Sharpen(ctx);
      case GENERAL_POST_EFFECT_KIND.CONVOLUTION:
        return new RedGPU.PostEffect.Convolution(ctx);
      default:
        return null;
    }
  }

  #applyGeneralEffectParams(
    instance: RedGPUGeneralPostEffect,
    entry: GeneralPostEffectEntry
  ): void {
    if (
      entry.kind === GENERAL_POST_EFFECT_KIND.CONVOLUTION &&
      instance instanceof RedGPU.PostEffect.Convolution
    ) {
      const preset = entry.params.preset;
      if (preset === CONVOLUTION_PRESET.NORMAL) {
        instance.kernel = RedGPU.PostEffect.Convolution.NORMAL;
      } else if (preset === CONVOLUTION_PRESET.SHARPEN) {
        instance.kernel = RedGPU.PostEffect.Convolution.SHARPEN;
      } else if (preset === CONVOLUTION_PRESET.BLUR) {
        instance.kernel = RedGPU.PostEffect.Convolution.BLUR;
      } else if (preset === CONVOLUTION_PRESET.EMBOSS) {
        instance.kernel = RedGPU.PostEffect.Convolution.EMBOSS;
      } else {
        instance.kernel = RedGPU.PostEffect.Convolution.EDGE;
      }
      return;
    }

    const target = instance as unknown as Record<string, unknown>;
    const params = entry.params;
    for (const key in params) {
      if (key === 'preset') continue;
      target[key] = params[key];
    }
  }
}
