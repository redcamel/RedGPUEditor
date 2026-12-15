export const EXPORT_LANGUAGE = Object.freeze({
  JS: 'js',
  TS: 'ts',
} as const);

export type ExportLanguage = (typeof EXPORT_LANGUAGE)[keyof typeof EXPORT_LANGUAGE];

export interface CodeSnippetOptions {
  language: ExportLanguage;
  sceneFilePath?: string;
  assetBaseUrl?: string;
  autoPlayAnimation?: boolean;
}

export function generateRuntimeCodeSnippet(options: CodeSnippetOptions): string {
  const scenePath = options.sceneFilePath ?? './scene.redgpu.json';
  const assetBase = options.assetBaseUrl ?? './assets/';
  const autoPlay = options.autoPlayAnimation ?? true;

  if (options.language === EXPORT_LANGUAGE.TS) {
    return `import * as RedGPU from 'redgpu';
import { loadRedGPUScene } from './redgpu-scene-loader.js';

const canvas = document.getElementById('redgpu-canvas') as HTMLCanvasElement | null;
if (!canvas) {
  throw new Error('Missing <canvas id="redgpu-canvas"> element.');
}

RedGPU.init(
  canvas,
  async (redGPUContext) => {
    const handle = await loadRedGPUScene(redGPUContext, '${scenePath}', {
      assetBaseUrl: '${assetBase}',
      autoPlayAnimation: ${autoPlay},
    });

    const renderer = new RedGPU.Renderer();
    let lastTime = performance.now();
    renderer.start(redGPUContext, (now: number) => {
      const dt = (now - lastTime) * 0.001;
      lastTime = now;
      handle.animation.tick(dt);
    });
  },
  (failReason: string) => {
    console.error('RedGPU initialization failed:', failReason);
  }
);
`;
  }

  return `import * as RedGPU from 'redgpu';
import { loadRedGPUScene } from './redgpu-scene-loader.js';

const canvas = document.getElementById('redgpu-canvas');
if (!canvas) {
  throw new Error('Missing <canvas id="redgpu-canvas"> element.');
}

RedGPU.init(
  canvas,
  async (redGPUContext) => {
    const handle = await loadRedGPUScene(redGPUContext, '${scenePath}', {
      assetBaseUrl: '${assetBase}',
      autoPlayAnimation: ${autoPlay},
    });

    const renderer = new RedGPU.Renderer();
    let lastTime = performance.now();
    renderer.start(redGPUContext, (now) => {
      const dt = (now - lastTime) * 0.001;
      lastTime = now;
      handle.animation.tick(dt);
    });
  },
  (failReason) => {
    console.error('RedGPU initialization failed:', failReason);
  }
);
`;
}
