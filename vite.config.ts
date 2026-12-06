import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    fs: {
      allow: ['..'],
    },
  },
  build: {
    target: 'es2022',
    sourcemap: true,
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
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/unit/**/*.test.tsx'],
    setupFiles: ['tests/unit/setupPresets.ts'],
    environment: 'node',
  },
});
