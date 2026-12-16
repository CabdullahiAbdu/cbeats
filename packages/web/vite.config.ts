import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { nodePolyfills } from 'vite-plugin-node-polyfills'; // Neu hinzugefügt

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
        fs: {
          allow: [
            // Erlaube Vite, Dateien aus dem Monorepo (speziell dem Crypto-Package) auszuliefern
            '..',
          ]
        }
      },
      worker: {
        format: 'es',
      },
      plugins: [
        react(),
        // Polyfills fǬr Node.js Core-Module (wie Buffer fǬr bip39)
        nodePolyfills({
          globals: {
            Buffer: true,
            process: true,
          },
        }),
      ],
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, './src'), // Meistens zeigt @ auf ./src
        }
      }
    };
});