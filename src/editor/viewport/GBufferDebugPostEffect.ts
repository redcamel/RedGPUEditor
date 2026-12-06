import * as RedGPU from 'redgpu';
import { SHADING_MODE, type ShadingMode } from '../core/RenderDiagnosticsTypes';

export const GBUFFER_DEBUG_CHANNEL = Object.freeze({
  NORMAL: 0,
  DEPTH: 1,
  MOTION: 2,
} as const);

export type GBufferDebugChannel =
  (typeof GBUFFER_DEBUG_CHANNEL)[keyof typeof GBUFFER_DEBUG_CHANNEL];

export function resolveGBufferDebugChannel(mode: ShadingMode): GBufferDebugChannel | null {
  if (mode === SHADING_MODE.GBUFFER_NORMAL) return GBUFFER_DEBUG_CHANNEL.NORMAL;
  if (mode === SHADING_MODE.GBUFFER_DEPTH) return GBUFFER_DEBUG_CHANNEL.DEPTH;
  if (mode === SHADING_MODE.GBUFFER_MOTION) return GBUFFER_DEBUG_CHANNEL.MOTION;
  return null;
}

const GBUFFER_DEBUG_WGSL = `
struct VSOutput {
  @builtin(position) position: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vertexIndex: u32) -> VSOutput {
  let uv = vec2<f32>(
    f32((vertexIndex << 1u) & 2u),
    f32(vertexIndex & 2u)
  );
  var out: VSOutput;
  out.position = vec4<f32>(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.0, 1.0);
  out.uv = uv;
  return out;
}

struct Uniforms {
  mode: u32,
};

struct SystemUniform {
  dummy: vec4<f32>,
};

@group(1) @binding(0) var<uniform> uniforms: Uniforms;
@group(2) @binding(0) var depthTexture: texture_depth_2d;
@group(2) @binding(1) var gBufferNormalTexture: texture_2d<f32>;
@group(2) @binding(2) var gBufferMotionVector: texture_2d<f32>;
@group(2) @binding(4) var<uniform> systemUniforms: SystemUniform;

@fragment
fn fs_main(in: VSOutput) -> @location(0) vec4<f32> {
  if (uniforms.mode == 0u) {
    let dims = vec2<i32>(textureDimensions(gBufferNormalTexture));
    let coord = clamp(vec2<i32>(in.position.xy), vec2<i32>(0), max(dims - vec2<i32>(1), vec2<i32>(0)));
    let normalEncoded = textureLoad(gBufferNormalTexture, coord, 0);
    return vec4<f32>(normalEncoded.rgb, 1.0);
  }

  if (uniforms.mode == 1u) {
    let dims = vec2<i32>(textureDimensions(depthTexture));
    let coord = clamp(vec2<i32>(in.position.xy), vec2<i32>(0), max(dims - vec2<i32>(1), vec2<i32>(0)));
    let rawDepth = clamp(textureLoad(depthTexture, coord, 0), 0.0, 1.0);
    let visualized = clamp(1.0 - pow(rawDepth, 24.0), 0.0, 1.0);
    return vec4<f32>(vec3<f32>(visualized), 1.0);
  }

  let dims = vec2<i32>(textureDimensions(gBufferMotionVector));
  let coord = clamp(vec2<i32>(in.position.xy), vec2<i32>(0), max(dims - vec2<i32>(1), vec2<i32>(0)));
  let mv = textureLoad(gBufferMotionVector, coord, 0).rg;
  let mag = clamp(length(mv) * 10.0, 0.0, 1.0);
  let vis = clamp(vec3<f32>(abs(mv.x) * 20.0, abs(mv.y) * 20.0, mag), vec3<f32>(0.0), vec3<f32>(1.0));
  return vec4<f32>(vis, 1.0);
}
`;

export class GBufferDebugPostEffect extends RedGPU.PostEffect.Core.ASingleRenderPassPostEffect {
  #channel: GBufferDebugChannel = GBUFFER_DEBUG_CHANNEL.NORMAL;

  constructor(redGPUContext: RedGPU.Context.RedGPUContext) {
    super(redGPUContext, { isLdr: true });
    this.init(redGPUContext, 'EDITOR_GBUFFER_DEBUG_POST_EFFECT', GBUFFER_DEBUG_WGSL);
    this.updateUniform('mode', this.#channel);
  }

  get channel(): GBufferDebugChannel {
    return this.#channel;
  }

  set channel(value: GBufferDebugChannel) {
    if (this.#channel === value) return;
    this.#channel = value;
    this.updateUniform('mode', value);
  }
}
