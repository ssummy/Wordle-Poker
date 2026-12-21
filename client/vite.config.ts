import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wordFiles = ['answers.txt', 'guesses.txt'];

/** Serves the project-root word lists in dev, and emits them into the build. */
function answersPlugin(): Plugin {
  return {
    name: 'serve-word-lists',
    configureServer(server) {
      for (const f of wordFiles) {
        server.middlewares.use('/' + f, (_req, res) => {
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end(readFileSync(path.join(rootDir, f), 'utf8'));
        });
      }
    },
    generateBundle() {
      for (const f of wordFiles) {
        this.emitFile({ type: 'asset', fileName: f, source: readFileSync(path.join(rootDir, f), 'utf8') });
      }
    },
  };
}
export default defineConfig({
  plugins: [react(), answersPlugin()],
  server: { proxy: { '/ws': { target: 'ws://localhost:3000', ws: true } } },
});
