import * as RedGPU from 'redgpu';
import {
  CONVOLUTION_PRESET,
  GENERAL_POST_EFFECT_KIND,
  type GeneralPostEffectEntry,
  type GeneralPostEffectKind,
} from '../core/PostEffectCatalog';
import {
  GBUFFER_DEBUG_CHANNEL,
  GBufferDebugPostEffect,
  type GBufferDebugChannel,
} from './GBufferDebugPostEffect';
import { AA_MODE, type PostEffectSnapshot } from '../core/RenderDiagnosticsTypes';
import { asRecordHost } from './redgpuInternalTypes';

type RedGPUGeneralPostEffect =
  | RedGPU.PostEffect.Core.ASingleComputePassPostEffect
  | RedGPU.PostEffect.Core.ASingleRenderPassPostEffect
  | RedGPU.PostEffect.Core.AMultiPassPostEffect;

function clampRange(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value < min ? min : value > max ? max : value;
}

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

    // AutoExposure is always enabled to keep physical Lux/Luminance exposure stable.
    const camera = view.camera as { useAutoExposure?: boolean } | null;
    if (camera && typeof camera.useAutoExposure === 'boolean') {
      camera.useAutoExposure = true;
    }
    const ae = bem.autoExposure;
    const minEV100 = state.autoExposureMinEV100;
    const maxEV100 = Math.max(minEV100, state.autoExposureMaxEV100);
    ae.exposureCompensation = state.autoExposureCompensation;
    ae.meteringMode = state.autoExposureMeteringMode;
    ae.minEV100 = minEV100;
    ae.maxEV100 = maxEV100;
    ae.adaptationSpeedUp = Math.max(0, state.autoExposureSpeedUp);
    ae.adaptationSpeedDown = Math.max(0, state.autoExposureSpeedDown);
    ae.useDebugOverlay = state.autoExposureDebugOverlay;

    bem.useBloom = state.useBloom;
    if (state.useBloom) {
      const bloom = bem.bloom;
      bloom.threshold = clampRange(state.bloomThreshold, 0, 20);
      bloom.softKnee = clampRange(state.bloomSoftKnee, 0, 1);
      bloom.intensity = clampRange(state.bloomIntensity, 0, 10);
      bloom.radius = clampRange(state.bloomRadius, 0, 1);
      bloom.maxBrightness = clampRange(state.bloomMaxBrightness, 1, 200);
      bloom.tint.setColorByHEX(state.bloomTintHex);
    }

    const forceNormalGBuffer =
      gbufferChannel === GBUFFER_DEBUG_CHANNEL.NORMAL && !state.useSSAO && !state.useSSR;
    bem.useSSAO = state.useSSAO || forceNormalGBuffer;
    if (state.useSSAO) {
      const ssao = bem.ssao;
      ssao.radius = clampRange(state.ssaoRadius, 0.01, 5);
      ssao.intensity = clampRange(state.ssaoIntensity, 0, 10);
      ssao.contrast = clampRange(state.ssaoContrast, 0.5, 4);
      ssao.bias = clampRange(state.ssaoBias, 0, 0.1);
      ssao.biasDistanceScale = clampRange(state.ssaoBiasDistanceScale, 0, 0.5);
      ssao.fadeDistanceStart = clampRange(state.ssaoFadeDistanceStart, 1, 200);
      ssao.fadeDistanceRange = clampRange(state.ssaoFadeDistanceRange, 1, 100);
      ssao.useBlur = state.ssaoUseBlur;
      ssao.useMultiBounce = state.ssaoUseMultiBounce;
    } else if (forceNormalGBuffer) {
      bem.ssao.intensity = 0;
    }

    bem.useSSR = state.useSSR;
    if (state.useSSR) {
      const ssr = bem.ssr;
      ssr.reflectionIntensity = clampRange(state.ssrIntensity, 0, 10);
      ssr.maxDistance = clampRange(state.ssrMaxDistance, 1, 200);
      ssr.maxSteps = Math.round(clampRange(state.ssrMaxSteps, 1, 512));
      ssr.stepSize = clampRange(state.ssrStepSize, 0.001, 5);
      ssr.fadeDistance = clampRange(state.ssrFadeDistance, 1, 100);
      ssr.edgeFade = clampRange(state.ssrEdgeFade, 0, 0.5);
    }

    const forceMotionGBuffer =
      gbufferChannel === GBUFFER_DEBUG_CHANNEL.MOTION &&
      !state.useDOF &&
      state.aaMode !== AA_MODE.TAA;
    bem.useDOF = state.useDOF || forceMotionGBuffer;
    if (state.useDOF) {
      const dof = bem.dof;
      dof.useAutoFocus = state.dofUseAutoFocus;
      dof.focusDistance = clampRange(state.dofFocusDistance, 0.1, 10000);
      dof.aperture = clampRange(state.dofAperture, 0.5, 32);
      dof.focalLength = clampRange(state.dofFocalLength, 12, 300);
      dof.bladeCount = Math.round(clampRange(state.dofBladeCount, 0, 9));
      dof.bokehBrightness = clampRange(state.dofBokehBrightness, 0, 5);
    }

    bem.useFog = state.useFog;
    if (state.useFog) {
      const fog = bem.fog;
      fog.fogType = state.fogType === 1 ? 1 : 0;
      fog.density = clampRange(state.fogDensity, 0, 1);
      fog.nearDistance = Math.max(0, state.fogNear);
      fog.farDistance = Math.max(state.fogNear + 0.1, state.fogFar);
      fog.maxOpacity = clampRange(state.fogMaxOpacity, 0, 1);
      fog.fogColor.setColorByHEX(state.fogColorHex);
    }

    bem.useHeightFog = state.useHeightFog;
    if (state.useHeightFog) {
      const heightFog = bem.heightFog;
      heightFog.fogType = state.heightFogType === 1 ? 1 : 0;
      heightFog.density = clampRange(state.heightFogDensity, 0, 5);
      heightFog.baseHeight = state.heightFogBaseHeight;
      heightFog.height = Math.max(0.1, state.heightFogHeight);
      heightFog.nearDistance = Math.max(0, state.heightFogNear);
      heightFog.farDistance = Math.max(state.heightFogNear + 0.1, state.heightFogFar);
      heightFog.maxOpacity = clampRange(state.heightFogMaxOpacity, 0, 1);
      heightFog.fogColor.setColorByHEX(state.heightFogColorHex);
    }

    bem.useLensFlare = state.useLensFlare;
    if (state.useLensFlare) {
      const lensFlare = bem.lensFlare;
      lensFlare.intensity = clampRange(state.lensFlareIntensity, 0, 10);
      lensFlare.threshold = clampRange(state.lensFlareThreshold, 0.1, 20);
      lensFlare.ghostCount = Math.round(clampRange(state.lensFlareGhostCount, 0, 12));
      lensFlare.ghostSpacing = clampRange(state.lensFlareGhostSpacing, 0.05, 1);
      lensFlare.ghostIntensity = clampRange(state.lensFlareGhostIntensity, 0, 5);
      lensFlare.haloRadius = clampRange(state.lensFlareHaloRadius, 0.1, 0.9);
      lensFlare.haloThickness = clampRange(state.lensFlareHaloThickness, 0.02, 0.5);
      lensFlare.haloIntensity = clampRange(state.lensFlareHaloIntensity, 0, 5);
      lensFlare.chromaticAberration = clampRange(state.lensFlareChromaticAberration, 0, 0.1);
      lensFlare.bladeCount = Math.round(clampRange(state.lensFlareBladeCount, 4, 12));
      lensFlare.starburstIntensity = clampRange(state.lensFlareStarburstIntensity, 0, 5);
      lensFlare.anamorphicIntensity = clampRange(state.lensFlareAnamorphicIntensity, 0, 5);
      lensFlare.lensDirtIntensity = clampRange(state.lensFlareLensDirtIntensity, 0, 2);
      lensFlare.blurSize = clampRange(state.lensFlareBlurSize, 1, 64);
    }

    bem.useLensDistortion = state.useLensDistortion;
    if (state.useLensDistortion) {
      bem.lensDistortion.distortion = state.lensDistortionStrength;
    }

    bem.useVignetting = state.useVignetting;
    if (state.useVignetting) {
      bem.vignetting.intensity = Math.max(0, state.vignettingIntensity);
    }

    bem.useChromaticAberration = state.useChromaticAberration;
    if (state.useChromaticAberration) {
      bem.chromaticAberration.intensity = Math.max(0, state.chromaticIntensity);
      bem.chromaticAberration.startOffset = clampRange(state.chromaticStartOffset, 0, 1);
    }

    bem.useFilmGrain = state.useFilmGrain;
    if (state.useFilmGrain) {
      const grain = bem.filmGrain;
      grain.filmGrainIntensity = Math.max(0, state.filmGrainIntensity);
      grain.filmGrainResponse = Math.max(0, state.filmGrainResponse);
      grain.filmGrainScale = Math.max(0, state.filmGrainScale);
      grain.coloredGrain = clampRange(state.filmGrainColored, 0, 1);
      grain.grainSaturation = Math.max(0, state.filmGrainSaturation);
    }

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
          this.#applyGeneralEffectParams(cached, entry);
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
      const instance = this.#createGeneralEffectInstance(ctx, entry.kind);
      if (!instance) continue;
      this.#applyGeneralEffectParams(instance, entry);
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

    const target = asRecordHost(instance);
    const params = entry.params;
    for (const key in params) {
      if (key === 'preset') continue;
      target[key] = params[key];
    }
  }
}
