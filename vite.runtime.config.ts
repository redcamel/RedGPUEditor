import { copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  resolve: {
    alias: {
      '@core': resolve(import.meta.dirname, 'src/editor/core'),
      '@editor': resolve(import.meta.dirname, 'src/editor'),
      '@ui': resolve(import.meta.dirname, 'src/ui'),
      '@runtime': resolve(import.meta.dirname, 'src/runtime'),
    },
  },
  plugins: [
    {
      name: 'copy-runtime-loader-dts',
      closeBundle() {
        copyFileSync(
          resolve(import.meta.dirname, 'src/runtime/redgpu-scene-loader.d.ts'),
          resolve(import.meta.dirname, 'public/runtime/redgpu-scene-loader.d.ts')
        );
      },
    },
  ],
  build: {
    target: 'es2022',
    outDir: 'public/runtime',
    emptyOutDir: true,
    sourcemap: false,
    lib: {
      entry: 'src/runtime/index.ts',
      formats: ['es'],
      fileName: () => 'redgpu-scene-loader.js',
    },
    rolldownOptions: {
      external: ['redgpu'],
    },
  },
});
