import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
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
