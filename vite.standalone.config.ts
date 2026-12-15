import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  build: {
    target: 'es2022',
    outDir: 'public/runtime',
    emptyOutDir: false,
    sourcemap: false,
    lib: {
      entry: 'src/runtime/standalone.ts',
      formats: ['es'],
      fileName: () => 'redgpu-standalone-bundle.js',
    },
    rolldownOptions: {
      output: {
        keepNames: true,
        minify: {
          compress: {
            keepNames: { class: true, function: true },
          },
          mangle: {
            keepNames: { class: true, function: true },
          },
        },
      },
    },
  },
});
