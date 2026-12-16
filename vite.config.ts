import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

function srcAlias(subPath: string): string {
  return decodeURIComponent(new URL(`./src/${subPath}`, import.meta.url).pathname).replace(
    /^\/([A-Za-z]:)/,
    '$1'
  );
}

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@core': srcAlias('editor/core'),
      '@editor': srcAlias('editor'),
      '@ui': srcAlias('ui'),
      '@runtime': srcAlias('runtime'),
    },
  },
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
        codeSplitting: {
          groups: [
            {
              name: 'vendor-redgpu',
              test: /[\\/](?:node_modules[\\/])?redgpu[\\/]/i,
              priority: 30,
            },
            {
              name: 'vendor-react',
              test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor-ui',
              test: /node_modules[\\/](?:reddokia|radix-ui|@radix-ui|lucide-react)[\\/]/,
              priority: 10,
            },
          ],
        },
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
