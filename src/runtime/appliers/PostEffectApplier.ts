import * as RedGPU from 'redgpu';
import {
  CONVOLUTION_PRESET,
  GENERAL_POST_EFFECT_KIND,
  type GeneralPostEffectEntry,
  type GeneralPostEffectKind,
} from '../../editor/core/PostEffectCatalog';
import {
  AA_MODE,
  createDefaultPostEffectSnapshot,
  type PostEffectSnapshot,
} from '../../editor/core/RenderDiagnosticsTypes';
import { asRecordHost } from '../../editor/viewport/redgpuInternalTypes';

export type RedGPUGeneralPostEffect =
  | RedGPU.PostEffect.Core.ASingleComputePassPostEffect
  | RedGPU.PostEffect.Core.ASingleRenderPassPostEffect
  | RedGPU.PostEffect.Core.AMultiPassPostEffect;

export interface ApplyBuiltInPostEffectsOptions {
  forceNormalGBuffer?: boolean;
  forceMotionGBuffer?: boolean;
}

function clampRange(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value < min ? min : value > max ? max : value;
}

function assertNeverPostEffectKind(kind: never): null {
  throw new Error(`Unhandled GeneralPostEffectKind: ${String(kind)}`);
}

export function createGeneralPostEffectInstance(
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
      return assertNeverPostEffectKind(kind);
  }
}

export function applyGeneralPostEffectParams(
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

export function applyBuiltInPostEffects(
  ctx: RedGPU.Context.RedGPUContext,
  view: RedGPU.Display.View3D,
  rawState?: Partial<PostEffectSnapshot>,
  options?: ApplyBuiltInPostEffectsOptions
): PostEffectSnapshot {
  const defaults = createDefaultPostEffectSnapshot();
  const state: PostEffectSnapshot = rawState ? { ...defaults, ...rawState } : defaults;

  const aa = ctx.antialiasingManager;
  if (aa) {
    if (state.aaMode === AA_MODE.MSAA) {
      aa.useMSAA = true;
    } else {
      if (aa.useMSAA) aa.useMSAA = false;
      if (state.aaMode === AA_MODE.TAA) {
        aa.useTAA = true;
      } else if (state.aaMode === AA_MODE.FXAA) {
        aa.useFXAA = true;
      } else {
        aa.useTAA = false;
        aa.useFXAA = false;
      }
    }
  }

  const bem = view.builtInEffectManager;
  if (!bem) return state;

  // AutoExposure keeps physical Lux / SkyAtmosphere / IBL exposure consistent with Editor.
  const camera = view.camera as { useAutoExposure?: boolean } | null;
  if (camera && typeof camera.useAutoExposure === 'boolean') {
    camera.useAutoExposure = true;
  }
  const ae = bem.autoExposure;
  if (ae) {
    const minEV100 = state.autoExposureMinEV100;
    const maxEV100 = Math.max(minEV100, state.autoExposureMaxEV100);
    ae.exposureCompensation = state.autoExposureCompensation;
    ae.meteringMode = state.autoExposureMeteringMode;
    ae.minEV100 = minEV100;
    ae.maxEV100 = maxEV100;
    ae.adaptationSpeedUp = Math.max(0, state.autoExposureSpeedUp);
    ae.adaptationSpeedDown = Math.max(0, state.autoExposureSpeedDown);
    ae.useDebugOverlay = state.autoExposureDebugOverlay;
  }

  bem.useBloom = state.useBloom;
  if (state.useBloom && bem.bloom) {
    bem.bloom.threshold = clampRange(state.bloomThreshold, 0, 20);
    bem.bloom.softKnee = clampRange(state.bloomSoftKnee, 0, 1);
    bem.bloom.intensity = clampRange(state.bloomIntensity, 0, 10);
    bem.bloom.radius = clampRange(state.bloomRadius, 0, 1);
    bem.bloom.maxBrightness = clampRange(state.bloomMaxBrightness, 1, 200);
    bem.bloom.tint.setColorByHEX(state.bloomTintHex);
  }

  const forceNormalGBuffer = Boolean(options?.forceNormalGBuffer);
  bem.useSSAO = state.useSSAO || forceNormalGBuffer;
  if (state.useSSAO && bem.ssao) {
    bem.ssao.radius = clampRange(state.ssaoRadius, 0.01, 5);
    bem.ssao.intensity = clampRange(state.ssaoIntensity, 0, 10);
    bem.ssao.contrast = clampRange(state.ssaoContrast, 0.5, 4);
    bem.ssao.bias = clampRange(state.ssaoBias, 0, 0.1);
    bem.ssao.biasDistanceScale = clampRange(state.ssaoBiasDistanceScale, 0, 0.5);
    bem.ssao.fadeDistanceStart = clampRange(state.ssaoFadeDistanceStart, 1, 200);
    bem.ssao.fadeDistanceRange = clampRange(state.ssaoFadeDistanceRange, 1, 100);
    bem.ssao.useBlur = state.ssaoUseBlur;
    bem.ssao.useMultiBounce = state.ssaoUseMultiBounce;
  } else if (forceNormalGBuffer && bem.ssao) {
    bem.ssao.intensity = 0;
  }

  bem.useSSR = state.useSSR;
  if (state.useSSR && bem.ssr) {
    bem.ssr.reflectionIntensity = clampRange(state.ssrIntensity, 0, 10);
    bem.ssr.maxDistance = clampRange(state.ssrMaxDistance, 1, 200);
    bem.ssr.maxSteps = Math.round(clampRange(state.ssrMaxSteps, 1, 512));
    bem.ssr.stepSize = clampRange(state.ssrStepSize, 0.001, 5);
    bem.ssr.fadeDistance = clampRange(state.ssrFadeDistance, 1, 100);
    bem.ssr.edgeFade = clampRange(state.ssrEdgeFade, 0, 0.5);
  }

  const forceMotionGBuffer = Boolean(options?.forceMotionGBuffer);
  bem.useDOF = state.useDOF || forceMotionGBuffer;
  if (state.useDOF && bem.dof) {
    bem.dof.useAutoFocus = state.dofUseAutoFocus;
    bem.dof.focusDistance = clampRange(state.dofFocusDistance, 0.1, 10000);
    bem.dof.aperture = clampRange(state.dofAperture, 0.5, 32);
    bem.dof.focalLength = clampRange(state.dofFocalLength, 12, 300);
    bem.dof.bladeCount = Math.round(clampRange(state.dofBladeCount, 0, 9));
    bem.dof.bokehBrightness = clampRange(state.dofBokehBrightness, 0, 5);
  }

  bem.useFog = state.useFog;
  if (state.useFog && bem.fog) {
    bem.fog.fogType = state.fogType === 1 ? 1 : 0;
    bem.fog.density = clampRange(state.fogDensity, 0, 1);
    bem.fog.nearDistance = Math.max(0, state.fogNear);
    bem.fog.farDistance = Math.max(state.fogNear + 0.1, state.fogFar);
    bem.fog.maxOpacity = clampRange(state.fogMaxOpacity, 0, 1);
    bem.fog.fogColor.setColorByHEX(state.fogColorHex);
  }

  bem.useHeightFog = state.useHeightFog;
  if (state.useHeightFog && bem.heightFog) {
    bem.heightFog.fogType = state.heightFogType === 1 ? 1 : 0;
    bem.heightFog.density = clampRange(state.heightFogDensity, 0, 5);
    bem.heightFog.baseHeight = state.heightFogBaseHeight;
    bem.heightFog.height = Math.max(0.1, state.heightFogHeight);
    bem.heightFog.nearDistance = Math.max(0, state.heightFogNear);
    bem.heightFog.farDistance = Math.max(state.heightFogNear + 0.1, state.heightFogFar);
    bem.heightFog.maxOpacity = clampRange(state.heightFogMaxOpacity, 0, 1);
    bem.heightFog.fogColor.setColorByHEX(state.heightFogColorHex);
  }

  bem.useLensFlare = state.useLensFlare;
  if (state.useLensFlare && bem.lensFlare) {
    bem.lensFlare.intensity = clampRange(state.lensFlareIntensity, 0, 10);
    bem.lensFlare.threshold = clampRange(state.lensFlareThreshold, 0.1, 20);
    bem.lensFlare.ghostCount = Math.round(clampRange(state.lensFlareGhostCount, 0, 12));
    bem.lensFlare.ghostSpacing = clampRange(state.lensFlareGhostSpacing, 0.05, 1);
    bem.lensFlare.ghostIntensity = clampRange(state.lensFlareGhostIntensity, 0, 5);
    bem.lensFlare.haloRadius = clampRange(state.lensFlareHaloRadius, 0.1, 0.9);
    bem.lensFlare.haloThickness = clampRange(state.lensFlareHaloThickness, 0.02, 0.5);
    bem.lensFlare.haloIntensity = clampRange(state.lensFlareHaloIntensity, 0, 5);
    bem.lensFlare.chromaticAberration = clampRange(state.lensFlareChromaticAberration, 0, 0.1);
    bem.lensFlare.bladeCount = Math.round(clampRange(state.lensFlareBladeCount, 4, 12));
    bem.lensFlare.starburstIntensity = clampRange(state.lensFlareStarburstIntensity, 0, 5);
    bem.lensFlare.anamorphicIntensity = clampRange(state.lensFlareAnamorphicIntensity, 0, 5);
    bem.lensFlare.lensDirtIntensity = clampRange(state.lensFlareLensDirtIntensity, 0, 2);
    bem.lensFlare.blurSize = clampRange(state.lensFlareBlurSize, 1, 64);
  }

  bem.useLensDistortion = state.useLensDistortion;
  if (state.useLensDistortion && bem.lensDistortion) {
    bem.lensDistortion.distortion = state.lensDistortionStrength;
  }

  bem.useVignetting = state.useVignetting;
  if (state.useVignetting && bem.vignetting) {
    bem.vignetting.intensity = Math.max(0, state.vignettingIntensity);
  }

  bem.useChromaticAberration = state.useChromaticAberration;
  if (state.useChromaticAberration && bem.chromaticAberration) {
    bem.chromaticAberration.intensity = Math.max(0, state.chromaticIntensity);
    bem.chromaticAberration.startOffset = clampRange(state.chromaticStartOffset, 0, 1);
  }

  bem.useFilmGrain = state.useFilmGrain;
  if (state.useFilmGrain && bem.filmGrain) {
    bem.filmGrain.filmGrainIntensity = Math.max(0, state.filmGrainIntensity);
    bem.filmGrain.filmGrainResponse = Math.max(0, state.filmGrainResponse);
    bem.filmGrain.filmGrainScale = Math.max(0, state.filmGrainScale);
    bem.filmGrain.coloredGrain = clampRange(state.filmGrainColored, 0, 1);
    bem.filmGrain.grainSaturation = Math.max(0, state.filmGrainSaturation);
  }

  return state;
}

export function applyRuntimePostEffects(
  ctx: RedGPU.Context.RedGPUContext,
  view: RedGPU.Display.View3D,
  rawState?: Partial<PostEffectSnapshot>
): void {
  const state = applyBuiltInPostEffects(ctx, view, rawState);
  const manager = view.postEffectManager;
  if (manager && Array.isArray(state.generalEffects)) {
    manager.removeAllEffect();
    for (let i = 0; i < state.generalEffects.length; i += 1) {
      const entry = state.generalEffects[i];
      if (!entry.enabled) continue;
      const instance = createGeneralPostEffectInstance(ctx, entry.kind);
      if (!instance) continue;
      applyGeneralPostEffectParams(instance, entry);
      manager.addEffect(instance);
    }
  }
}
