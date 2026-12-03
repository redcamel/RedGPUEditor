import * as RedGPU from 'redgpu';

const DEBUGGER_COLOR_WGSL = `#redgpu_include SYSTEM_UNIFORM
struct InputData {
  @builtin(position) position: vec4<f32>,
  @location(0) vertexPosition: vec3<f32>,
  @location(9) @interpolate(flat) globalFragmentSlotIndex: u32,
  @location(11) combinedOpacity: f32,
}
@fragment
fn main(inputData: InputData) -> @location(0) vec4<f32> {
  let globalFragmentData = globalFragmentSSBO_BuiltIn[inputData.globalFragmentSlotIndex];
  let finalColor = vec4<f32>(
    globalFragmentData.color.r,
    globalFragmentData.color.g,
    globalFragmentData.color.b,
    globalFragmentData.opacity * inputData.combinedOpacity
  );
  if (finalColor.a == 0.0) {
    discard;
  }
  return finalColor;
}`;

export class EditorDebuggerColorMaterial extends RedGPU.Material.Core.ABaseMaterial {
  declare color: RedGPU.Color.ColorRGB;

  constructor(redGPUContext: RedGPU.Context.RedGPUContext, colorHex: string = '#ffffff') {
    super(redGPUContext, 'EDITOR_DEBUGGER_COLOR_MATERIAL', DEBUGGER_COLOR_WGSL, 2);
    this.initGPURenderInfos();
    this.color.setColorByHEX(colorHex);
  }

  getFragmentRenderState(entryPoint: string = 'main') {
    return {
      module: this.gpuRenderInfo.fragmentShaderModule,
      entryPoint,
      targets: [
        {
          format: 'rgba8unorm' as GPUTextureFormat,
          blend: {
            color: this.blendColorState.state,
            alpha: this.blendAlphaState.state,
          },
          writeMask: this.writeMaskState,
        },
      ],
    };
  }
}

Object.defineProperty(EditorDebuggerColorMaterial.prototype, 'isBuiltInMaterial', {
  value: true,
  writable: false,
});
Object.defineProperty(EditorDebuggerColorMaterial.prototype, 'isDebuggerMaterial', {
  value: true,
  writable: false,
});

const builtInColorDescriptor = Object.getOwnPropertyDescriptor(
  RedGPU.Material.ColorMaterial.prototype,
  'color'
);
if (builtInColorDescriptor) {
  Object.defineProperty(EditorDebuggerColorMaterial.prototype, 'color', builtInColorDescriptor);
}
