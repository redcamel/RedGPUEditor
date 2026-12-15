import {
  ANIMATION_PROPERTY,
  cloneAnimationClip,
  type AnimationClip,
  type AnimationTrack,
} from '../editor/core/AnimationTypes';
import { evaluateTrackAtTime } from '../editor/core/TimelineEvaluator';

export interface RuntimeShaderTimeTarget {
  getUniform(name: string): unknown;
  setUniform(name: string, value: number): void;
}

export interface RuntimeAnimatedTarget {
  x?: number;
  y?: number;
  z?: number;
  rotationX?: number;
  rotationY?: number;
  rotationZ?: number;
  rotation?: number;
  scaleX?: number;
  scaleY?: number;
  scaleZ?: number;
  opacity?: number;
  intensity?: number;
  lux?: number;
  lumen?: number;
  elevation?: number;
  azimuth?: number;
  fieldOfView?: number;
  material?: {
    opacity?: number;
    transparent?: boolean;
    roughness?: number;
    roughnessFactor?: number;
    metallic?: number;
    metallicFactor?: number;
    emissiveStrength?: number;
  };
}

interface BoundRuntimeTrack {
  track: AnimationTrack;
  target: RuntimeAnimatedTarget;
}

const DEG_TO_RAD = Math.PI / 180;

function assertNeverAnimationProperty(property: never): void {
  throw new Error(`Unhandled AnimationPropertyPath in RuntimeAnimationPlayer: ${String(property)}`);
}

function applyTrackValueDirect(
  target: RuntimeAnimatedTarget,
  property: AnimationTrack['property'],
  value: number
): void {
  switch (property) {
    case ANIMATION_PROPERTY.POS_X:
      target.x = value;
      return;
    case ANIMATION_PROPERTY.POS_Y:
      target.y = value;
      return;
    case ANIMATION_PROPERTY.POS_Z:
      target.z = value;
      return;
    case ANIMATION_PROPERTY.ROT_X:
      target.rotationX = value;
      return;
    case ANIMATION_PROPERTY.ROT_Y:
      target.rotationY = value;
      return;
    case ANIMATION_PROPERTY.ROT_Z:
      target.rotationZ = value;
      return;
    case ANIMATION_PROPERTY.SCALE_X:
      target.scaleX = value;
      return;
    case ANIMATION_PROPERTY.SCALE_Y:
      target.scaleY = value;
      return;
    case ANIMATION_PROPERTY.SCALE_Z:
      target.scaleZ = value;
      return;
    case ANIMATION_PROPERTY.MAT_OPACITY:
      if (target.material) {
        const clamped = Math.max(0, Math.min(1, value));
        target.material.opacity = clamped;
        if (clamped < 0.999 && target.material.transparent === false) {
          target.material.transparent = true;
        }
      }
      return;
    case ANIMATION_PROPERTY.MAT_ROUGHNESS:
      if (target.material) {
        const clamped = Math.max(0, Math.min(1, value));
        if ('roughnessFactor' in target.material) {
          target.material.roughnessFactor = clamped;
        } else {
          target.material.roughness = clamped;
        }
      }
      return;
    case ANIMATION_PROPERTY.MAT_METALLIC:
      if (target.material) {
        const clamped = Math.max(0, Math.min(1, value));
        if ('metallicFactor' in target.material) {
          target.material.metallicFactor = clamped;
        } else {
          target.material.metallic = clamped;
        }
      }
      return;
    case ANIMATION_PROPERTY.MAT_EMISSIVE_STRENGTH:
      if (target.material) target.material.emissiveStrength = Math.max(0, value);
      return;
    case ANIMATION_PROPERTY.LIGHT_INTENSITY: {
      const clamped = Math.max(0, value);
      if ('lux' in target) {
        target.lux = clamped;
      } else if ('lumen' in target) {
        target.lumen = clamped;
      } else {
        target.intensity = clamped;
      }
      return;
    }
    case ANIMATION_PROPERTY.LIGHT_ELEVATION: {
      const clampedElev = Math.max(-89, Math.min(89, value));
      if ('elevation' in target) {
        target.elevation = clampedElev;
        return;
      }
      const elev = clampedElev * DEG_TO_RAD;
      const horiz = Math.cos(elev) * 10;
      target.y = Math.sin(elev) * 10;
      if (typeof target.x === 'number' && typeof target.z === 'number') {
        const az = Math.atan2(target.z, target.x);
        target.x = Math.cos(az) * horiz;
        target.z = Math.sin(az) * horiz;
      }
      return;
    }
    case ANIMATION_PROPERTY.LIGHT_AZIMUTH: {
      if ('azimuth' in target) {
        target.azimuth = value;
        return;
      }
      const az = value * DEG_TO_RAD;
      const curY = typeof target.y === 'number' ? target.y : 5;
      const horiz = Math.hypot(target.x ?? 5, target.z ?? 5) || 5;
      target.x = Math.cos(az) * horiz;
      target.z = Math.sin(az) * horiz;
      target.y = curY;
      return;
    }
    case ANIMATION_PROPERTY.CAMERA_FOV:
      target.fieldOfView = Math.max(10, Math.min(140, value));
      return;
    case ANIMATION_PROPERTY.UI2D_X:
      target.x = value;
      return;
    case ANIMATION_PROPERTY.UI2D_Y:
      target.y = value;
      return;
    case ANIMATION_PROPERTY.UI2D_ROT:
      if ('rotationZ' in target) {
        target.rotationZ = value;
      } else {
        target.rotation = value;
      }
      return;
    case ANIMATION_PROPERTY.UI2D_SCALE_X:
      target.scaleX = value;
      return;
    case ANIMATION_PROPERTY.UI2D_SCALE_Y:
      target.scaleY = value;
      return;
    case ANIMATION_PROPERTY.UI2D_OPACITY: {
      const clamped = Math.max(0, Math.min(1, value));
      if (target.material && typeof target.material.opacity === 'number') {
        target.material.opacity = clamped;
      } else {
        target.opacity = clamped;
      }
      return;
    }
    default:
      assertNeverAnimationProperty(property);
      return;
  }
}

export class RuntimeAnimationPlayer {
  #clips: AnimationClip[];
  #activeClip: AnimationClip | null = null;
  #nodesById: Map<string, RuntimeAnimatedTarget>;
  #boundTracks: BoundRuntimeTrack[] = [];
  #shaderMaterials: RuntimeShaderTimeTarget[];
  #shaderElapsedSec: number = 0;
  #currentTime: number = 0;
  #isPlaying: boolean = false;

  constructor(
    clips: AnimationClip[],
    nodesById: Map<string, RuntimeAnimatedTarget>,
    activeClipId?: string,
    shaderMaterials?: RuntimeShaderTimeTarget[]
  ) {
    this.#clips = clips.map(cloneAnimationClip);
    this.#nodesById = nodesById;
    this.#shaderMaterials = shaderMaterials ?? [];
    if (this.#clips.length > 0) {
      const found = activeClipId
        ? this.#clips.find((c) => c.id === activeClipId)
        : this.#clips[0];
      this.#setActiveClipInternal(found ?? this.#clips[0]);
    }
  }

  get clips(): AnimationClip[] {
    return this.#clips;
  }

  get activeClip(): AnimationClip | null {
    return this.#activeClip;
  }

  get currentTime(): number {
    return this.#currentTime;
  }

  get isPlaying(): boolean {
    return this.#isPlaying;
  }

  setClip(idOrName: string): boolean {
    const found = this.#clips.find((c) => c.id === idOrName || c.name === idOrName);
    if (!found) return false;
    this.#setActiveClipInternal(found);
    this.#currentTime = 0;
    this.evaluateAt(0);
    return true;
  }

  play(): void {
    if (!this.#activeClip || this.#boundTracks.length === 0) return;
    this.#isPlaying = true;
  }

  pause(): void {
    this.#isPlaying = false;
  }

  stop(): void {
    this.#isPlaying = false;
    this.#currentTime = 0;
    this.evaluateAt(0);
  }

  seek(timeSeconds: number): void {
    const clip = this.#activeClip;
    if (!clip) return;
    const clamped = Math.max(0, Math.min(clip.duration, Number.isFinite(timeSeconds) ? timeSeconds : 0));
    this.#currentTime = clamped;
    this.evaluateAt(clamped);
  }

  /** Zero-GC per-frame tick (advances timeline tracks + custom shader uTime) */
  tick(deltaSeconds: number): void {
    const dt = deltaSeconds > 0.1 ? 0.1 : deltaSeconds < 0 ? 0 : deltaSeconds;
    if (this.#shaderMaterials.length > 0 && dt > 0) {
      this.#shaderElapsedSec += dt > 0.05 ? 0.05 : dt;
      for (let i = 0; i < this.#shaderMaterials.length; i += 1) {
        const mat = this.#shaderMaterials[i];
        if (mat.getUniform('uTime') !== undefined) {
          mat.setUniform('uTime', this.#shaderElapsedSec);
        }
      }
    }
    if (!this.#isPlaying || !this.#activeClip) return;
    const duration = this.#activeClip.duration;
    let nextTime = this.#currentTime + dt;
    if (duration > 0) {
      if (this.#activeClip.loop) {
        if (nextTime >= duration) {
          nextTime = nextTime % duration;
        }
      } else if (nextTime >= duration) {
        nextTime = duration;
        this.#isPlaying = false;
      }
    }
    this.#currentTime = nextTime;
    this.evaluateAt(nextTime);
  }

  /** Zero-GC evaluation across pre-bound tracks */
  evaluateAt(timeSeconds: number): void {
    const tracks = this.#boundTracks;
    for (let i = 0; i < tracks.length; i += 1) {
      const entry = tracks[i];
      const val = evaluateTrackAtTime(entry.track, timeSeconds);
      applyTrackValueDirect(entry.target, entry.track.property, val);
    }
  }

  /** Re-binds tracks after asynchronous scene additions (e.g. GLTF subnodes loaded) */
  rebindNodes(): void {
    if (this.#activeClip) {
      this.#setActiveClipInternal(this.#activeClip);
    }
  }

  dispose(): void {
    this.#isPlaying = false;
    this.#boundTracks.length = 0;
    this.#shaderMaterials.length = 0;
  }

  #setActiveClipInternal(clip: AnimationClip): void {
    this.#activeClip = clip;
    this.#boundTracks.length = 0;
    for (let i = 0; i < clip.tracks.length; i += 1) {
      const track = clip.tracks[i];
      if (!track.enabled || track.keyframes.length === 0) continue;
      const target = this.#nodesById.get(track.nodeId);
      if (target) {
        this.#boundTracks.push({ track, target });
      }
    }
  }
}
